import { reactive, toRaw } from "vue";

// =======================
// Pemberitahuan & Konfirmasi
// =======================
// Pengganti alert() dan confirm() bawaan browser, dengan gaya aplikasi.
// Tampilannya ada di components/PemberitahuanAplikasi.vue (dipasang
// sekali di App.vue), jadi pesan tetap tampil walau pindah halaman.
//
//   beriTahu({ jenis: "sukses", judul: "Tersimpan" })
//   beriTahu({ jenis: "galat", judul: "Gagal menyimpan", isi: error.message })
//
//   if (await tanya({ judul: "Hapus barang?", ya: "Hapus", bahaya: true })) { ... }

export const keadaan = reactive({
  pesan: [],
  dialog: null,
});

let nomor = 0;
const pengatur = new Map();

export const tutupPesan = (id) => {
  clearTimeout(pengatur.get(id));
  pengatur.delete(id);

  const urutan = keadaan.pesan.findIndex((p) => p.id === id);
  if (urutan >= 0) keadaan.pesan.splice(urutan, 1);
};

// jenis: "sukses" | "galat" | "info"
// aksi (boleh kosong): { teks: "Buka QR", ke: { name: "qr-code", params: {...} } }
export const beriTahu = ({ jenis = "sukses", judul, isi = "", lama, aksi = null }) => {
  const id = ++nomor;
  const durasi = lama ?? (jenis === "galat" ? 8000 : 4500);

  keadaan.pesan.push({ id, jenis, judul, isi, aksi });

  // Paling banyak 3 pesan bertumpuk
  while (keadaan.pesan.length > 3) tutupPesan(keadaan.pesan[0].id);

  if (durasi > 0) pengatur.set(id, setTimeout(() => tutupPesan(id), durasi));

  return id;
};

// Hasil: true kalau "ya", false kalau batal / Esc / klik di luar
export const tanya = ({ judul, isi = "", ya = "Ya", tidak = "Batal", bahaya = false }) =>
  new Promise((selesai) => {
    // Dialog lama yang belum dijawab dianggap batal
    keadaan.dialog?.jawab(false);

    const dialog = {
      judul,
      isi,
      ya,
      tidak,
      bahaya,
      jawab: (hasil) => {
        // keadaan.dialog berisi versi reaktif, jadi dibandingkan versi aslinya
        if (toRaw(keadaan.dialog) === dialog) keadaan.dialog = null;
        selesai(hasil);
      },
    };

    keadaan.dialog = dialog;
  });
