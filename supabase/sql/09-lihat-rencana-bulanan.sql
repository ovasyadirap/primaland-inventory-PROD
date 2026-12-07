-- =====================================================================
-- 09 · LIHAT RENCANA: semua barang Aktif dijadwalkan tiap 1 bulan
-- =====================================================================
-- HANYA MELIHAT. Tidak ada data yang diubah.
--
-- Aturan rencana:
--   • Yang diubah: SEMUA barang berstatus Aktif (huruf besar/kecil sama saja),
--     termasuk yang sebelumnya terjadwal 3 / 6 bulan
--   • Interval jadi 1 bulan
--   • Tanggal pertama disebar rata dari BESOK sampai 1 bulan ke depan,
--     hanya Senin–Sabtu, dan tidak jatuh di 25 Desember & 1 Januari
--   • Barang di lokasi yang sama ditaruh berurutan, jadi dikerjakan
--     di hari yang sama atau berdekatan
--   • Status lain (Maintenance, Rusak, Terjual, kosong) TIDAK disentuh
--
-- Hasilnya: satu baris per barang, urut dari tanggal paling dekat.
-- =====================================================================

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
    i.kode,
    i.nama,
    i.divisi,
    i.lokasi,
    i.maintenance_interval_bulan as interval_lama,
    i.maintenance_berikutnya     as tanggal_lama,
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
  select t.*, h.tanggal as tanggal_baru
  from target t
  join hari_kerja h
    on h.urutan_hari = floor(
         t.urutan * (select count(*) from hari_kerja)::numeric / t.jumlah
       )
)

select
  kode                                                  as "Kode",
  nama                                                  as "Nama Barang",
  lokasi                                                as "Lokasi",
  divisi                                                as "Divisi",
  case
    when interval_lama is null then 'belum terjadwal'
    else 'tiap ' || interval_lama || ' bulan · ' || coalesce(to_char(tanggal_lama, 'DD-MM-YYYY'), '-')
  end                                                   as "Jadwal Lama",
  to_char(tanggal_baru, 'DD-MM-YYYY')                   as "Maintenance Pertama",
  (array['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'])
    [extract(isodow from tanggal_baru)::int]            as "Hari"
from rencana
order by tanggal_baru, lower(coalesce(lokasi, '')), lower(nama);
