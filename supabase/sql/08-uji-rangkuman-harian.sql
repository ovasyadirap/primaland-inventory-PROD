-- =====================================================================
-- 08 · Uji Rangkuman Harian (tanpa menunggu jam 07.30)
-- =====================================================================
-- Menjalankan jadwal "pengingat-maintenance-harian" sekarang juga.
-- Kalau hari ini ada barang yang telat / jatuh tempo ≤7 hari, SEMUA
-- perangkat yang aktif akan benar-benar menerima notifikasinya.
--
-- Cara pakai di SQL Editor:
--   1. Blok (sorot) BAGIAN 1 saja, lalu klik Run.
--   2. Tunggu ±5 detik.
--   3. Blok BAGIAN 2 saja, lalu klik Run.
-- =====================================================================


-- ---------- BAGIAN 1: panggil sekarang ----------
do $$
begin
  execute (
    select command
    from cron.job
    where jobname = 'pengingat-maintenance-harian'
  );
end;
$$;


-- ---------- BAGIAN 2: lihat jawabannya ----------
-- status_code 200 = berhasil. Kolom "hasil" berisi ringkasan, misalnya:
--   {"barang": 0, ...}          -> hari ini tidak ada yang perlu diingatkan
--   {"barang": 2, "terkirim": 3} -> 3 perangkat menerima notifikasi
-- status_code 401 = rahasia tidak cocok (jalankan ulang file 07)
-- status_code 404 = Edge Function belum dipasang / namanya bukan pengingat-maintenance
select
  id,
  status_code,
  content::jsonb as hasil,
  error_msg,
  created
from net._http_response
order by id desc
limit 3;
