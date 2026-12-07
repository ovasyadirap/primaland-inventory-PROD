-- =====================================================================
-- 10 · TERAPKAN: semua barang Aktif dijadwalkan tiap 1 bulan
-- =====================================================================
-- Jalankan SEKALI, setelah hasil file 09 dicek dan sudah sesuai.
-- Aturannya sama persis dengan file 09.
--
-- Sebelum mengubah, jadwal SEMUA barang dicadangkan ke tabel
-- cadangan.jadwal_sebelum_bulanan, jadi bisa dibatalkan dengan file 11.
--
-- Kalau dijalankan dua kali, file ini menolak (supaya tanggal yang
-- sudah berjalan tidak teracak ulang). Mau mengulang? Jalankan 11 dulu.
--
-- Hasil akhir: jumlah barang per tanggal + lokasinya.
-- =====================================================================

-- Semua langkah di dalam satu blok: kalau ada yang gagal, tidak ada
-- satu pun yang tersimpan (cadangan maupun perubahan jadwal).
do $$
begin
  -- ---------- Penjaga: jangan jalan dua kali ----------
  if to_regclass('cadangan.jadwal_sebelum_bulanan') is not null then
    raise exception
      'File 10 sudah pernah dijalankan (cadangan.jadwal_sebelum_bulanan sudah ada). Kalau memang mau mengulang, jalankan file 11 dulu.';
  end if;

  -- ---------- Cadangan jadwal semua barang ----------
  create schema if not exists cadangan;

  create table cadangan.jadwal_sebelum_bulanan as
  select
    id,
    kode,
    status,
    maintenance_interval_bulan,
    maintenance_berikutnya,
    now() as dicadangkan_pada
  from public.inventory;

  -- Supaya tidak terbaca lewat API aplikasi
  alter table cadangan.jadwal_sebelum_bulanan enable row level security;

  -- ---------- Ubah jadwal ----------
  with hari_kerja as (
    select
      d::date as tanggal,
      row_number() over (order by d) - 1 as urutan_hari
    from generate_series(
      (now() at time zone 'Asia/Jakarta')::date + 1,
      ((now() at time zone 'Asia/Jakarta')::date + interval '1 month')::date,
      interval '1 day'
    ) as d
    where extract(isodow from d) <> 7                               -- bukan Minggu
      and d::date not in (date '2026-12-25', date '2027-01-01')      -- hari libur
  ),

  target as (
    select
      i.id,
      row_number() over (
        order by
          lower(coalesce(btrim(i.lokasi), '')),
          lower(coalesce(btrim(i.divisi), '')),
          lower(i.nama),
          i.id
      ) - 1 as urutan,
      count(*) over () as jumlah
    from public.inventory i
    where lower(btrim(coalesce(i.status, ''))) = 'aktif'
  ),

  rencana as (
    select t.id, h.tanggal as tanggal_baru
    from target t
    join hari_kerja h
      on h.urutan_hari = floor(
           t.urutan * (select count(*) from hari_kerja)::numeric / t.jumlah
         )
  )

  update public.inventory i
  set
    maintenance_interval_bulan = 1,
    maintenance_berikutnya     = r.tanggal_baru
  from rencana r
  where i.id = r.id;
end;
$$;

-- ---------- Hasil: jumlah barang per tanggal ----------
select
  to_char(i.maintenance_berikutnya, 'DD-MM-YYYY')       as "Tanggal",
  (array['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'])
    [extract(isodow from i.maintenance_berikutnya)::int] as "Hari",
  count(*)                                              as "Jumlah Barang",
  string_agg(
    distinct coalesce(nullif(btrim(i.lokasi), ''), '(tanpa lokasi)'),
    ', '
  )                                                     as "Lokasi"
from public.inventory i
where lower(btrim(coalesce(i.status, ''))) = 'aktif'
group by i.maintenance_berikutnya
order by i.maintenance_berikutnya;
