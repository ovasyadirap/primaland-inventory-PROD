-- =====================================================================
-- 07 · Pasang Pengingat Maintenance (notifikasi browser)
-- =====================================================================
-- Jalankan di Supabase > SQL Editor. Aman dijalankan ulang.
--
-- Isinya:
--   1. Tabel perangkat yang mengaktifkan pengingat
--   2. Fungsi untuk mendaftar & mencabut perangkat dari aplikasi
--   3. Tempat kunci pengirim notifikasi (diisi otomatis oleh Edge Function)
--   4. Kata sandi rahasia untuk jadwal harian (disimpan di Vault)
--   5. Jadwal: Senin–Sabtu jam 07.30 WIB memanggil Edge Function
--      "pengingat-maintenance"
--
-- Hasil akhir: tabel kecil berisi daftar periksa, semuanya harus OK.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Tabel perangkat
-- ---------------------------------------------------------------------
-- Satu baris = satu browser di satu perangkat yang menekan
-- "Aktifkan Pengingat".
create table if not exists public.push_langganan (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid()
                      references auth.users (id) on delete cascade,
  endpoint          text not null unique,
  p256dh            text not null,
  auth              text not null,
  perangkat         text,
  dibuat_pada       timestamptz not null default now(),
  terakhir_terkirim timestamptz
);

create index if not exists push_langganan_user_idx
  on public.push_langganan (user_id);

alter table public.push_langganan enable row level security;

-- Tiap akun hanya bisa melihat & mencabut perangkatnya sendiri
drop policy if exists "lihat perangkat sendiri" on public.push_langganan;
create policy "lihat perangkat sendiri" on public.push_langganan
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "hapus perangkat sendiri" on public.push_langganan;
create policy "hapus perangkat sendiri" on public.push_langganan
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Tamu (belum login) tidak boleh apa-apa.
-- Menambah / mengubah hanya lewat fungsi di bawah.
revoke all on public.push_langganan from anon;
revoke insert, update on public.push_langganan from authenticated;


-- ---------------------------------------------------------------------
-- 2. Daftar & cabut perangkat (dipanggil dari aplikasi)
-- ---------------------------------------------------------------------
-- Kalau satu browser dipakai bergantian dua akun, barisnya tetap satu
-- dan pindah ke akun yang terakhir mengaktifkan.
create or replace function public.simpan_langganan_push(
  p_endpoint  text,
  p_p256dh    text,
  p_auth      text,
  p_perangkat text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Harus login untuk mengaktifkan pengingat';
  end if;

  if coalesce(p_endpoint, '') !~ '^https://' or length(p_endpoint) > 1000 then
    raise exception 'Alamat perangkat tidak valid';
  end if;

  if coalesce(btrim(p_p256dh), '') = '' or coalesce(btrim(p_auth), '') = '' then
    raise exception 'Kunci perangkat tidak lengkap';
  end if;

  insert into public.push_langganan (user_id, endpoint, p256dh, auth, perangkat)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_perangkat, 120))
  on conflict (endpoint) do update
    set user_id     = excluded.user_id,
        p256dh      = excluded.p256dh,
        auth        = excluded.auth,
        perangkat   = excluded.perangkat,
        dibuat_pada = now();
end;
$$;

-- Hanya bisa mencabut perangkat milik akun sendiri
create or replace function public.hapus_langganan_push(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_langganan
  where endpoint = p_endpoint
    and user_id = auth.uid();
$$;

revoke all on function public.simpan_langganan_push(text, text, text, text) from public, anon;
grant execute on function public.simpan_langganan_push(text, text, text, text) to authenticated;

revoke all on function public.hapus_langganan_push(text) from public, anon;
grant execute on function public.hapus_langganan_push(text) to authenticated;


-- ---------------------------------------------------------------------
-- 3. Kunci pengirim notifikasi
-- ---------------------------------------------------------------------
-- Diisi sendiri oleh Edge Function saat pertama kali dipanggil.
-- Tanpa aturan RLS = tidak bisa dibaca dari aplikasi, hanya dari server.
create table if not exists public.pengingat_kunci (
  id           smallint primary key default 1 check (id = 1),
  jwk_privat   jsonb not null,
  kunci_publik text not null,
  dibuat_pada  timestamptz not null default now()
);

alter table public.pengingat_kunci enable row level security;

revoke all on public.pengingat_kunci from anon, authenticated;


-- ---------------------------------------------------------------------
-- 4. Kata sandi rahasia jadwal harian
-- ---------------------------------------------------------------------
-- Supaya hanya jadwal ini yang bisa menyuruh Edge Function mengirim
-- rangkuman ke semua perangkat.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'pengingat_rahasia') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text, '-', '') ||
        replace(gen_random_uuid()::text, '-', ''),
      'pengingat_rahasia',
      'Dipakai jadwal harian untuk memanggil Edge Function pengingat-maintenance'
    );
  end if;
end;
$$;

create or replace function public.pengingat_rahasia_cocok(p_rahasia text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select s.decrypted_secret = p_rahasia
      from vault.decrypted_secrets s
      where s.name = 'pengingat_rahasia'
      limit 1
    ),
    false
  );
$$;

revoke all on function public.pengingat_rahasia_cocok(text) from public, anon, authenticated;
grant execute on function public.pengingat_rahasia_cocok(text) to service_role;


-- ---------------------------------------------------------------------
-- 5. Jadwal harian
-- ---------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- Jam server Supabase = UTC.  00.30 UTC = 07.30 WIB.  1-6 = Senin–Sabtu.
-- Dijalankan ulang? Jadwal dengan nama sama akan diperbarui, tidak dobel.
select cron.schedule(
  'pengingat-maintenance-harian',
  '30 0 * * 1-6',
  $$
  select net.http_post(
    url := 'https://utiefqkcdkiyzjfybjfw.supabase.co/functions/v1/pengingat-maintenance',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_x818hZmmrbtPK6F_JuD7oQ_mxWTdGO4',
      'x-pengingat-rahasia', (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'pengingat_rahasia'
      )
    ),
    body := '{"mode": "harian"}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);


-- ---------------------------------------------------------------------
-- Daftar periksa
-- ---------------------------------------------------------------------
select 'Tabel perangkat' as bagian,
       case when to_regclass('public.push_langganan') is not null
            then 'OK' else 'BELUM' end as hasil
union all
select 'Tabel kunci pengirim',
       case when to_regclass('public.pengingat_kunci') is not null
            then 'OK' else 'BELUM' end
union all
select 'Fungsi daftar perangkat',
       case when to_regprocedure('public.simpan_langganan_push(text,text,text,text)') is not null
            then 'OK' else 'BELUM' end
union all
select 'Kata sandi rahasia (Vault)',
       case when exists (select 1 from vault.secrets where name = 'pengingat_rahasia')
            then 'OK' else 'BELUM' end
union all
select 'Jadwal 07.30 WIB Senin–Sabtu',
       case when exists (
              select 1 from cron.job
              where jobname = 'pengingat-maintenance-harian'
                and schedule = '30 0 * * 1-6'
                and active
            )
            then 'OK' else 'BELUM' end;
