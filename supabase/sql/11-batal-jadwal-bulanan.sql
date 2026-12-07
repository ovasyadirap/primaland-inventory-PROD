-- =====================================================================
-- 11 · BATAL: kembalikan jadwal seperti sebelum file 10
-- =====================================================================
-- Mengembalikan interval & tanggal maintenance SEMUA barang ke isi
-- cadangan.jadwal_sebelum_bulanan, lalu menghapus cadangannya.
--
-- PERHATIAN: tanggal yang sudah dimajukan oleh "Catat Maintenance"
-- setelah file 10 ikut kembali ke tanggal lama. Riwayat maintenance
-- yang sudah dicatat TIDAK hilang.
--
-- Barang yang ditambahkan setelah file 10 tidak disentuh.
-- =====================================================================

-- Satu blok: kalau ada yang gagal, tidak ada yang berubah
do $$
begin
  if to_regclass('cadangan.jadwal_sebelum_bulanan') is null then
    raise exception 'Tidak ada cadangan: file 10 belum pernah dijalankan, atau sudah dibatalkan.';
  end if;

  update public.inventory i
  set
    maintenance_interval_bulan = c.maintenance_interval_bulan,
    maintenance_berikutnya     = c.maintenance_berikutnya
  from cadangan.jadwal_sebelum_bulanan c
  where c.id = i.id;

  drop table cadangan.jadwal_sebelum_bulanan;
end;
$$;

select
  count(*) filter (where maintenance_interval_bulan is not null) as "Barang Terjadwal Sekarang",
  count(*) filter (where maintenance_interval_bulan = 1)         as "Yang Tiap 1 Bulan"
from public.inventory;
