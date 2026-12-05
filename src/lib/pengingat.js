import { supabase } from "./supabase";

// =======================
// Pengingat Maintenance (notifikasi browser)
// =======================
// Mengurus izin notifikasi, pendaftaran perangkat, dan notifikasi tes.
// Pengirimnya adalah Edge Function "pengingat-maintenance" di Supabase.
//
// Keadaan yang mungkin:
//   "tidak-didukung"     browser ini tidak bisa menerima notifikasi
//   "perlu-layar-utama"  iPhone/iPad yang belum dibuka dari ikon Layar Utama
//   "ditolak"            izin notifikasi diblokir di browser
//   "mati"               bisa, tapi belum diaktifkan
//   "aktif"              perangkat ini akan menerima pengingat

const NAMA_FUNGSI = "pengingat-maintenance";
const ALAMAT_SW = "/sw.js";

// =======================
// Pemeriksaan perangkat
// =======================
const iPhoneAtauIPad = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  // iPad baru mengaku sebagai Mac
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const dibukaDariLayarUtama = () =>
  window.matchMedia?.("(display-mode: standalone)").matches ||
  navigator.standalone === true;

const adaDukungan = () =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

// "Chrome · Android", "Safari · iPhone", dst. (hanya untuk catatan)
const namaPerangkat = () => {
  const ua = navigator.userAgent;

  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /SamsungBrowser/.test(ua)
      ? "Samsung Internet"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Browser";

  const sistem = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua) || iPhoneAtauIPad()
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X/.test(ua)
            ? "Mac"
            : /Linux/.test(ua)
              ? "Linux"
              : "Lainnya";

  return `${browser} · ${sistem}`;
};

// =======================
// Kunci publik server
// =======================
const dariBase64url = (teks) => {
  const biasa = teks.replace(/-/g, "+").replace(/_/g, "/");
  const lengkap = biasa + "===".slice((biasa.length + 3) % 4);
  return Uint8Array.from(atob(lengkap), (c) => c.charCodeAt(0));
};

const kunciSama = (langganan, kunciPublik) => {
  const dipakai = langganan?.options?.applicationServerKey;

  // Browser yang tidak memberi tahu kunci lamanya: anggap sama
  if (!dipakai) return true;

  const a = new Uint8Array(dipakai);
  const b = dariBase64url(kunciPublik);

  return a.length === b.length && a.every((x, i) => x === b[i]);
};

// Pesan galat dari Edge Function (kalau ada)
const bacaGalatFungsi = async (error, cadangan) => {
  try {
    const isi = await error?.context?.json?.();
    if (isi?.galat) return isi.galat;
  } catch {
    // bukan JSON
  }

  return cadangan;
};

let kunciPublikTersimpan = null;

const ambilKunciPublik = async () => {
  if (kunciPublikTersimpan) return kunciPublikTersimpan;

  const { data, error } = await supabase.functions.invoke(NAMA_FUNGSI, {
    body: { mode: "kunci" },
  });

  if (error || !data?.kunciPublik) {
    throw new Error(
      "Server pengingat belum siap. Pastikan Edge Function pengingat-maintenance sudah dipasang."
    );
  }

  kunciPublikTersimpan = data.kunciPublik;
  return kunciPublikTersimpan;
};

// =======================
// Pendaftaran perangkat di Supabase
// =======================
const simpanKeServer = async (langganan) => {
  const json = langganan.toJSON();

  const { error } = await supabase.rpc("simpan_langganan_push", {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys?.p256dh ?? "",
    p_auth: json.keys?.auth ?? "",
    p_perangkat: namaPerangkat(),
  });

  if (error) {
    console.error("Gagal mendaftarkan perangkat:", error);
    throw new Error(`Gagal mendaftarkan perangkat: ${error.message}`);
  }
};

const ambilLangganan = async () => {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
};

// =======================
// Persiapan (dipanggil saat halaman dibuka)
// =======================
// Memasang service worker & mengambil kunci lebih awal, supaya saat
// tombol Aktifkan ditekan, langganan bisa langsung dibuat (syarat Safari).
export const siapkanPengingat = async () => {
  if (iPhoneAtauIPad() && !dibukaDariLayarUtama()) {
    return { keadaan: "perlu-layar-utama" };
  }

  if (!adaDukungan()) return { keadaan: "tidak-didukung" };

  if (Notification.permission === "denied") return { keadaan: "ditolak" };

  try {
    await navigator.serviceWorker.register(ALAMAT_SW);
  } catch (e) {
    console.error("Service worker gagal dipasang:", e);
    return { keadaan: "tidak-didukung" };
  }

  // Kunci diambil di belakang; kalau gagal, pesannya muncul saat Aktifkan
  ambilKunciPublik().catch(() => {});

  const langganan = await ambilLangganan();

  if (langganan && Notification.permission === "granted") {
    // Pastikan perangkat ini tercatat atas akun yang sedang login
    simpanKeServer(langganan).catch(() => {});
    return { keadaan: "aktif" };
  }

  return { keadaan: "mati" };
};

// =======================
// Aktifkan (harus dari klik tombol)
// =======================
export const aktifkanPengingat = async () => {
  const izin = await Notification.requestPermission();

  if (izin === "denied") return { keadaan: "ditolak" };
  if (izin !== "granted") return { keadaan: "mati" };

  const kunciPublik = await ambilKunciPublik();
  const reg = await navigator.serviceWorker.ready;

  let langganan = await reg.pushManager.getSubscription();

  // Langganan lama dibuat dengan kunci lain: buat ulang
  if (langganan && !kunciSama(langganan, kunciPublik)) {
    await langganan.unsubscribe();
    langganan = null;
  }

  if (!langganan) {
    langganan = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: dariBase64url(kunciPublik),
    });
  }

  await simpanKeServer(langganan);

  return { keadaan: "aktif" };
};

// =======================
// Matikan
// =======================
export const matikanPengingat = async () => {
  const langganan = await ambilLangganan();

  if (langganan) {
    const { error } = await supabase.rpc("hapus_langganan_push", {
      p_endpoint: langganan.endpoint,
    });

    if (error) console.error("Gagal mencabut perangkat di server:", error);

    await langganan.unsubscribe();
  }

  return { keadaan: "mati" };
};

// =======================
// Kirim notifikasi tes ke perangkat ini
// =======================
export const kirimTes = async () => {
  const langganan = await ambilLangganan();

  if (!langganan) {
    throw new Error("Pengingat belum aktif di perangkat ini.");
  }

  await simpanKeServer(langganan);

  const { error } = await supabase.functions.invoke(NAMA_FUNGSI, {
    body: { mode: "uji", endpoint: langganan.endpoint },
  });

  if (error) {
    throw new Error(
      await bacaGalatFungsi(error, "Notifikasi tes gagal dikirim. Coba lagi sebentar.")
    );
  }
};
