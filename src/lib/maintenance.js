// =======================
// Logika Jadwal Maintenance
// =======================
// Semua tanggal di sini berupa TEKS "YYYY-MM-DD", persis seperti yang
// dikirim Supabase untuk kolom bertipe date.
//
// Sengaja TIDAK memakai new Date("2026-12-05"): JavaScript membacanya
// sebagai tengah malam UTC, lalu saat dibandingkan dengan jam WIB
// hitungan "telat berapa hari" bisa meleset satu hari.

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const BULAN_SINGKAT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

// Batas "segera": jatuh tempo dalam 7 hari ke depan
// (sama dengan jangkauan notifikasi pengingat harian)
export const BATAS_SEGERA = 7;

// Pilihan interval di form Tambah / Edit
export const PILIHAN_INTERVAL = [1, 3, 6, 12];

const pecah = (tanggal) => String(tanggal).slice(0, 10).split("-").map(Number);

const gabung = (tahun, bulan, hari) =>
  `${tahun}-${String(bulan).padStart(2, "0")}-${String(hari).padStart(2, "0")}`;

// =======================
// Hari Ini (WIB)
// =======================
// "2026-12-05", menurut jam Jakarta, di komputer mana pun dibuka
export const hariIniWIB = (sekarang = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(sekarang);

// =======================
// Selisih Hari
// =======================
// selisihHari("2026-12-05", "2026-12-16") -> 11
// selisihHari("2026-12-05", "2026-11-02") -> -33
export const selisihHari = (dari, sampai) => {
  const [ya, ma, da] = pecah(dari);
  const [yb, mb, db] = pecah(sampai);

  return Math.round(
    (Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000
  );
};

// =======================
// Tambah Bulan
// =======================
// Sama persis dengan Postgres (date + interval 'N months'):
// tanggal yang tidak ada di bulan tujuan turun ke hari terakhirnya.
//   tambahBulan("2027-01-31", 1) -> "2027-02-28"
//   tambahBulan("2026-12-05", 3) -> "2027-03-05"
export const tambahBulan = (tanggal, jumlahBulan) => {
  const [tahun, bulan, hari] = pecah(tanggal);

  const total = tahun * 12 + (bulan - 1) + jumlahBulan;
  const tahunBaru = Math.floor(total / 12);
  const bulanBaru = total - tahunBaru * 12 + 1;

  // hari terakhir bulan tujuan
  const akhirBulan = new Date(Date.UTC(tahunBaru, bulanBaru, 0)).getUTCDate();

  return gabung(tahunBaru, bulanBaru, Math.min(hari, akhirBulan));
};

// =======================
// Format Tanggal
// =======================
// "2026-12-05" -> "5 Desember 2026"
export const formatTanggal = (tanggal) => {
  if (!tanggal) return "-";

  const [tahun, bulan, hari] = pecah(tanggal);

  return `${hari} ${BULAN[bulan - 1]} ${tahun}`;
};

// "2026-12-05" -> "5 Des 2026"
export const formatTanggalSingkat = (tanggal) => {
  if (!tanggal) return "-";

  const [tahun, bulan, hari] = pecah(tanggal);

  return `${hari} ${BULAN_SINGKAT[bulan - 1]} ${tahun}`;
};

// =======================
// Status Jatuh Tempo
// =======================
// Menghasilkan:
//   null                                     -> barang tidak dijadwalkan
//   { jenis: "telat",  sisa: -33, teks: "Telat 33 hari" }
//   { jenis: "segera", sisa: 0,   teks: "Hari ini" }
//   { jenis: "segera", sisa: 7,   teks: "7 hari lagi" }
//   { jenis: "aman",   sisa: 20,  teks: "20 hari lagi" }
//   { jenis: "aman",   sisa: 98,  teks: "3 bulan lagi" }
export const statusMaintenance = (berikutnya, hariIni = hariIniWIB()) => {
  if (!berikutnya) return null;

  const sisa = selisihHari(hariIni, berikutnya);

  if (sisa < 0) {
    return { jenis: "telat", sisa, teks: `Telat ${-sisa} hari` };
  }

  if (sisa === 0) {
    return { jenis: "segera", sisa, teks: "Hari ini" };
  }

  if (sisa <= BATAS_SEGERA) {
    return { jenis: "segera", sisa, teks: `${sisa} hari lagi` };
  }

  // Kurang dari sebulan: tetap dalam hari, supaya tidak tertulis "0 bulan"
  if (sisa < 30) {
    return { jenis: "aman", sisa, teks: `${sisa} hari lagi` };
  }

  const bulan = Math.round(sisa / 30);

  return {
    jenis: "aman",
    sisa,
    teks: bulan >= 12 && bulan % 12 === 0
      ? `${bulan / 12} tahun lagi`
      : `${bulan} bulan lagi`,
  };
};

// =======================
// Teks Interval
// =======================
// 3 -> "Tiap 3 bulan", 12 -> "Tiap 1 tahun", null -> "Tidak dijadwalkan"
export const teksInterval = (bulan) => {
  if (!bulan) return "Tidak dijadwalkan";

  if (bulan % 12 === 0) return `Tiap ${bulan / 12} tahun`;

  return `Tiap ${bulan} bulan`;
};

// =======================
// Urutkan Jadwal
// =======================
// Yang paling mendesak di atas. Barang tanpa jadwal paling bawah.
export const urutkanJadwal = (daftar) =>
  [...daftar].sort((a, b) => {
    const ta = a.maintenance_berikutnya;
    const tb = b.maintenance_berikutnya;

    if (!ta && !tb) return String(a.nama ?? "").localeCompare(String(b.nama ?? ""), "id");
    if (!ta) return 1;
    if (!tb) return -1;
    if (ta !== tb) return ta < tb ? -1 : 1;

    return String(a.nama ?? "").localeCompare(String(b.nama ?? ""), "id");
  });

// =======================
// Ringkasan
// =======================
// Untuk kartu angka di atas halaman dan badge di Dashboard
export const ringkasanJadwal = (daftar, hariIni = hariIniWIB()) => {
  let telat = 0;
  let segera = 0;
  let terjadwal = 0;

  for (const barang of daftar) {
    const status = statusMaintenance(barang.maintenance_berikutnya, hariIni);

    if (!status) continue;

    terjadwal++;

    if (status.jenis === "telat") telat++;
    if (status.jenis === "segera") segera++;
  }

  return { telat, segera, terjadwal };
};
