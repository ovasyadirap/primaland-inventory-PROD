import { nextTick } from "vue";

// =======================
// Pemeriksaan Form Inventaris
// =======================
// Aturan sama dengan versi lama (dulu muncul sebagai alert satu per satu).
// Sekarang semua isian yang salah dikembalikan sekaligus:
//   { kode: "pesan", divisi: "pesan", ... }
// Kunci = nama isian, dipakai FormInventaris untuk menandai merah.

export const periksaIsian = ({ form, file = null, kodeDitolak = null, periksaFoto = null }) => {
  const galat = {};
  const kosong = (nilai) => String(nilai ?? "").trim() === "";

  if (kosong(form.kode)) {
    galat.kode = "Kode barang wajib diisi.";
  } else if (
    kodeDitolak?.kode &&
    String(form.kode).trim().toUpperCase() === kodeDitolak.kode
  ) {
    galat.kode = kodeDitolak.pesan;
  }

  if (kosong(form.nama)) galat.nama = "Nama barang wajib diisi.";
  if (kosong(form.divisi)) galat.divisi = "Divisi wajib diisi.";

  if (!form.persentaseResidu) {
    galat.persentaseResidu = "Pilih nilai residu.";
  } else if (form.persentaseResidu === "custom") {
    const custom = Number(form.customResidu);

    if (form.customResidu === "" || form.customResidu === null || custom < 0 || custom > 100) {
      galat.customResidu = "Isi persentase residu antara 0 sampai 100.";
    }
  }

  // Hanya di form Edit (status Terjual tidak ada di form Tambah)
  if (form.status === "Terjual") {
    if (!form.tanggalPenjualan) {
      galat.tanggalPenjualan = "Tanggal penjualan wajib diisi.";
    }

    if (form.hargaJual === "" || form.hargaJual === null || Number(form.hargaJual) <= 0) {
      galat.hargaJual = "Harga jual wajib diisi dan harus lebih dari Rp 0.";
    }
  }

  if (form.maintenanceInterval && !form.maintenanceBerikutnya) {
    galat.jadwal = 'Isi tanggal maintenance berikutnya, atau pilih "Tidak dijadwalkan".';
  }

  const masalahFoto = file && periksaFoto ? periksaFoto(file) : null;
  if (masalahFoto) galat.foto = masalahFoto;

  return galat;
};

// Urutan sesuai letaknya di layar, dari atas
const URUTAN = [
  "kode",
  "nama",
  "divisi",
  "tanggalPenjualan",
  "hargaJual",
  "persentaseResidu",
  "customResidu",
  "jadwal",
  "foto",
];

// Gulir ke isian salah yang paling atas dan taruh kursor di sana
export const fokusKeGalat = async (galat) => {
  await nextTick();

  const kunci = URUTAN.find((k) => galat[k]);
  if (!kunci) return;

  const wadah = document.getElementById(`isian-${kunci}`);
  if (!wadah) return;

  // Jadwal: yang kurang selalu tanggalnya, jadi kursor langsung ke sana
  const pilihan =
    kunci === "jadwal"
      ? "input[type=date]"
      : "input:not([type=hidden]):not([disabled]), select, textarea";

  const isian = wadah.querySelector(pilihan);

  const kurangiGerak = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  wadah.scrollIntoView({ behavior: kurangiGerak ? "auto" : "smooth", block: "center" });
  isian?.focus({ preventScroll: true });
};

// Dipakai saat isian diubah setelah tombol Simpan pernah ditekan:
// tanda merah yang sudah dibetulkan hilang, yang belum tetap ada.
// Kode yang sudah pernah ditolak server langsung ditandai lagi
// kalau diketik ulang.
export const galatTerbaru = (hasil, lama, kodeDitolak) => {
  const masih = Object.keys(lama);

  return Object.fromEntries(
    Object.entries(hasil).filter(
      ([kunci, pesan]) =>
        masih.includes(kunci) ||
        (kunci === "kode" && kodeDitolak?.kode && pesan === kodeDitolak.pesan)
    )
  );
};
