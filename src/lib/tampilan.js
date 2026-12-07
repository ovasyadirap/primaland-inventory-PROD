import { ref, watch, onBeforeUnmount } from "vue";
import {
  AirVent,
  Printer,
  Droplet,
  Refrigerator,
  Car,
  Bike,
  Laptop,
  Smartphone,
  Monitor,
  Tv,
  Armchair,
  Sofa,
  Camera,
  Projector,
  Fan,
  Router,
  Speaker,
  Lamp,
  Microwave,
  WashingMachine,
  Truck,
  Package,
} from "lucide-vue-next";

// =======================
// Alat bantu tampilan
// =======================

// "Senin, 7 Desember 2026" menurut jam Jakarta
export const tanggalPanjangWIB = (sekarang = new Date()) =>
  new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(sekarang);

// Rupiah ringkas untuk kartu angka:
//   1.423.063.139 -> "Rp 1,42 M"
//     948.380.042 -> "Rp 948 jt"
export const singkatRupiah = (angka) => {
  const n = Number(angka) || 0;
  const mutlak = Math.abs(n);

  const tulis = (x, desimal) =>
    x.toLocaleString("id-ID", {
      minimumFractionDigits: desimal,
      maximumFractionDigits: desimal,
    });

  if (mutlak >= 1e12) return `Rp ${tulis(n / 1e12, 2)} T`;
  if (mutlak >= 1e9) return `Rp ${tulis(n / 1e9, 2)} M`;
  if (mutlak >= 1e6) return `Rp ${tulis(n / 1e6, 0)} jt`;
  if (mutlak >= 1e3) return `Rp ${tulis(n / 1e3, 0)} rb`;

  return `Rp ${tulis(n, 0)}`;
};

// Rupiah lengkap: "Rp 1.423.063.139"
export const rupiahLengkap = (angka) =>
  "Rp " + Math.round(Number(angka) || 0).toLocaleString("id-ID");

// =======================
// Angka yang berhitung naik
// =======================
// Dipakai di kartu angka: saat data datang / filter berubah, angkanya
// bergerak halus dari nilai lama ke nilai baru (± 0,8 detik).
// Kalau pengguna memilih "kurangi gerakan" di sistemnya, langsung loncat.
export const useHitungNaik = (sumber, durasi = 800) => {
  const nilai = ref(0);
  let bingkai = 0;

  const kurangiGerak =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  watch(
    sumber,
    (baru) => {
      cancelAnimationFrame(bingkai);

      const akhir = Number(baru) || 0;
      const awal = nilai.value;

      if (kurangiGerak || awal === akhir) {
        nilai.value = akhir;
        return;
      }

      const mulai = performance.now();

      const jalan = (kini) => {
        const t = Math.min(1, (kini - mulai) / durasi);
        const lembut = 1 - Math.pow(1 - t, 3);

        nilai.value = awal + (akhir - awal) * lembut;

        if (t < 1) bingkai = requestAnimationFrame(jalan);
      };

      bingkai = requestAnimationFrame(jalan);
    },
    { immediate: true }
  );

  onBeforeUnmount(() => cancelAnimationFrame(bingkai));

  return nilai;
};

// =======================
// Ikon jenis barang
// =======================
// Ditebak dari nama barang, untuk barang yang belum punya foto.
// Urutan penting: yang lebih spesifik di atas.
const POLA_IKON = [
  [/\b(ac|air ?con|pendingin ruangan)\b/i, AirVent],
  [/\b(printer|scanner|fotokopi|fotocopy)\b/i, Printer],
  [/\b(dispenser|galon)\b/i, Droplet],
  [/\b(kulkas|lemari es|freezer|showcase)\b/i, Refrigerator],
  [/\b(mobil|innova|avanza|xenia|pickup|pick up)\b/i, Car],
  [/\b(truk|truck)\b/i, Truck],
  [/\b(motor|beat|vario|scoopy|nmax|supra)\b/i, Bike],
  [/\b(laptop|notebook|macbook|chromebook)\b/i, Laptop],
  [/\b(hp|handphone|iphone|smartphone|tablet|ipad)\b/i, Smartphone],
  [/\b(tv|televisi)\b/i, Tv],
  [/\b(monitor|pc|komputer|cpu)\b/i, Monitor],
  [/\b(proyektor|projector)\b/i, Projector],
  [/\b(kamera|camera|cctv)\b/i, Camera],
  [/\b(kipas|fan)\b/i, Fan],
  [/\b(router|modem|wifi|access point)\b/i, Router],
  [/\b(speaker|sound|audio)\b/i, Speaker],
  [/\b(lampu|lamp)\b/i, Lamp],
  [/\b(microwave|oven)\b/i, Microwave],
  [/\b(mesin cuci)\b/i, WashingMachine],
  [/\b(sofa)\b/i, Sofa],
  [/\b(kursi|chair)\b/i, Armchair],
];

export const ikonBarang = (nama = "") => {
  for (const [pola, ikon] of POLA_IKON) {
    if (pola.test(nama)) return ikon;
  }

  return Package;
};
