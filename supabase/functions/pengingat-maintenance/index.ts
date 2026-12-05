// =====================================================================
// Edge Function: pengingat-maintenance
// =====================================================================
// Mengirim notifikasi browser (Web Push) ke perangkat tim yang sudah
// menekan "Aktifkan Pengingat" di halaman Maintenance.
//
// Tiga cara memanggil (POST, isi JSON):
//   { "mode": "kunci" }     -> kunci publik untuk browser (dibuat sekali, otomatis)
//   { "mode": "uji", "endpoint": "..." }
//                           -> kirim notifikasi tes ke perangkat sendiri
//                              (harus login; hanya ke perangkat milik akun itu)
//   { "mode": "harian" }    -> kirim rangkuman ke semua perangkat
//                              (hanya jadwal harian: header x-pengingat-rahasia)
//
// PENTING: matikan "Verify JWT" untuk fungsi ini di Dashboard Supabase.
// Pemeriksaan akses dilakukan sendiri di bawah.
//
// Enkripsi isi notifikasi mengikuti standar Web Push (RFC 8291,
// aes128gcm) dan identitas pengirim VAPID (RFC 8292), memakai Web Crypto
// bawaan, tanpa pustaka tambahan.
// =====================================================================

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";

// Alamat aplikasi: dipakai sebagai kontak pengirim (wajib bagi layanan push)
const ALAMAT_APLIKASI =
  Deno.env.get("ALAMAT_APLIKASI") ??
  "https://primaland-inventory-prod.primaland2.workers.dev";

// Barang yang jatuh tempo dalam sekian hari ke depan ikut diingatkan
const BATAS_HARI = 7;

// Rangkuman pagi tidak berguna kalau baru sampai keesokan harinya
const UMUR_PESAN_DETIK = 12 * 60 * 60;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-retry-count, x-region, x-pengingat-rahasia",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// =======================
// Kunci server (melewati RLS, hanya ada di server)
// =======================
const KUNCI_SERVER = (() => {
  try {
    const daftar = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const kunci = daftar.default ?? Object.values(daftar)[0];
    if (typeof kunci === "string" && kunci) return kunci;
  } catch {
    // lanjut ke kunci lama
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
})();

const balas = (status: number, isi: unknown) =>
  new Response(JSON.stringify(isi), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

class GalatAkses extends Error {}

// =======================
// Akses database (REST)
// =======================
const db = async (jalur: string, init: RequestInit = {}) => {
  const headers = new Headers(init.headers);
  headers.set("apikey", KUNCI_SERVER);

  // Kunci lama (service_role) berbentuk JWT, kunci baru (sb_secret_) tidak
  if (KUNCI_SERVER.startsWith("eyJ")) {
    headers.set("Authorization", `Bearer ${KUNCI_SERVER}`);
  }

  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${SUPABASE_URL}/rest/v1/${jalur}`, { ...init, headers });
  const teks = await res.text();

  if (!res.ok) {
    throw new Error(`Database ${res.status}: ${teks.slice(0, 300)}`);
  }

  return teks ? JSON.parse(teks) : null;
};

// =======================
// Tanggal (WIB)
// =======================
const hariIniWIB = (sekarang = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(sekarang);

const keUTC = (tanggal: string) => {
  const [y, m, d] = tanggal.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

const selisihHari = (dari: string, sampai: string) =>
  Math.round((keUTC(sampai) - keUTC(dari)) / 86400000);

const tambahHari = (tanggal: string, n: number) =>
  new Date(keUTC(tanggal) + n * 86400000).toISOString().slice(0, 10);

// =======================
// Base64url & byte
// =======================
type Byte = Uint8Array<ArrayBuffer>;

const keBase64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

const dariBase64url = (teks: string): Byte => {
  const biasa = teks.replaceAll("-", "+").replaceAll("_", "/");
  const lengkap = biasa + "===".slice((biasa.length + 3) % 4);
  return Uint8Array.from(atob(lengkap), (c) => c.charCodeAt(0));
};

const gabungByte = (...bagian: Uint8Array[]): Byte => {
  const hasil = new Uint8Array(bagian.reduce((n, b) => n + b.length, 0));
  let posisi = 0;
  for (const b of bagian) {
    hasil.set(b, posisi);
    posisi += b.length;
  }
  return hasil;
};

const teksKeByte = (teks: string): Byte => new Uint8Array(new TextEncoder().encode(teks));

// =======================
// Enkripsi isi notifikasi (RFC 8291, aes128gcm)
// =======================
const hkdf = async (salt: Byte, ikm: Byte, info: Byte, panjang: number): Promise<Byte> => {
  const kunci = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bit = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    kunci,
    panjang * 8,
  );
  return new Uint8Array(bit);
};

const UKURAN_REKAMAN = 4096;

const enkripsiIsi = async (teks: string, p256dh: string, auth: string) => {
  const publikBrowser = dariBase64url(p256dh);
  const rahasiaAuth = dariBase64url(auth);

  if (publikBrowser.length !== 65 || rahasiaAuth.length !== 16) {
    throw new Error("Kunci perangkat tidak valid");
  }

  // Pasangan kunci sekali pakai untuk pesan ini
  const sekaliPakai = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const publikServer = new Uint8Array(
    await crypto.subtle.exportKey("raw", sekaliPakai.publicKey),
  );

  const kunciBrowser = await crypto.subtle.importKey(
    "raw",
    publikBrowser,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );

  const rahasiaBersama = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: kunciBrowser },
      sekaliPakai.privateKey,
      256,
    ),
  );

  const ikm = await hkdf(
    rahasiaAuth,
    rahasiaBersama,
    gabungByte(teksKeByte("WebPush: info\0"), publikBrowser, publikServer),
    32,
  );

  const garam = crypto.getRandomValues(new Uint8Array(16));
  const kunciIsi = await hkdf(garam, ikm, teksKeByte("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(garam, ikm, teksKeByte("Content-Encoding: nonce\0"), 12);

  // Satu rekaman: isi + penanda akhir 0x02
  const polos = gabungByte(teksKeByte(teks), new Uint8Array([2]));

  if (polos.length + 16 > UKURAN_REKAMAN) {
    throw new Error("Isi notifikasi terlalu panjang");
  }

  const kunciAes = await crypto.subtle.importKey("raw", kunciIsi, "AES-GCM", false, ["encrypt"]);
  const sandi = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, kunciAes, polos),
  );

  // Kepala: garam (16) | ukuran rekaman (4) | panjang id (1) | kunci publik server (65)
  const kepala = new Uint8Array(16 + 4 + 1 + 65);
  kepala.set(garam, 0);
  new DataView(kepala.buffer).setUint32(16, UKURAN_REKAMAN);
  kepala[20] = 65;
  kepala.set(publikServer, 21);

  return gabungByte(kepala, sandi);
};

// =======================
// Identitas pengirim (VAPID, RFC 8292)
// =======================
// Satu tanda pengenal dipakai ulang per layanan push selama 1 jam
// (Apple meminta tidak dibuat ulang lebih sering dari itu).
const simpananVapid = new Map<string, { nilai: string; dibuat: number }>();

const buatVapid = async (endpoint: string, kunci: KunciVapid) => {
  const asal = new URL(endpoint).origin;
  const kunciSimpan = `${asal}|${kunci.publik}`;
  const tersimpan = simpananVapid.get(kunciSimpan);

  if (tersimpan && Date.now() - tersimpan.dibuat < 60 * 60 * 1000) {
    return tersimpan.nilai;
  }

  const kepala = keBase64url(teksKeByte(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const isi = keBase64url(
    teksKeByte(
      JSON.stringify({
        aud: asal,
        // tidak boleh lebih dari 24 jam
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: ALAMAT_APLIKASI,
      }),
    ),
  );

  const kunciTanda = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x: kunci.jwk.x, y: kunci.jwk.y, d: kunci.jwk.d },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );

  const tanda = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      kunciTanda,
      teksKeByte(`${kepala}.${isi}`),
    ),
  );

  const nilai = `vapid t=${kepala}.${isi}.${keBase64url(tanda)}, k=${kunci.publik}`;
  simpananVapid.set(kunciSimpan, { nilai, dibuat: Date.now() });

  return nilai;
};

// =======================
// Kunci VAPID (dibuat otomatis sekali, disimpan di tabel pengingat_kunci)
// =======================
type KunciVapid = { jwk: JsonWebKey; publik: string };

const ambilKunciVapid = async (): Promise<KunciVapid> => {
  const baca = async () => {
    const baris = await db("pengingat_kunci?select=jwk_privat,kunci_publik&id=eq.1");
    return baris?.length
      ? { jwk: baris[0].jwk_privat, publik: baris[0].kunci_publik }
      : null;
  };

  const ada = await baca();
  if (ada) return ada;

  const pasangan = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );

  const jwk = await crypto.subtle.exportKey("jwk", pasangan.privateKey);
  const mentah = new Uint8Array(
    await crypto.subtle.exportKey("raw", pasangan.publicKey),
  );

  // Kalau ada dua panggilan bersamaan, yang tersimpan tetap satu
  await db("pengingat_kunci?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ id: 1, jwk_privat: jwk, kunci_publik: keBase64url(mentah) }),
  });

  const tersimpan = await baca();
  if (!tersimpan) throw new Error("Kunci pengirim gagal disimpan");
  return tersimpan;
};

// =======================
// Kirim ke satu perangkat
// =======================
type Langganan = { id: string; endpoint: string; p256dh: string; auth: string };

type Pesan = { judul: string; isi: string; url: string; tag: string };

const kirimSatu = async (lg: Langganan, pesan: Pesan, kunci: KunciVapid) => {
  try {
    const alamat = new URL(lg.endpoint);
    if (alamat.protocol !== "https:") throw new Error("Alamat perangkat harus https");

    const body = await enkripsiIsi(JSON.stringify(pesan), lg.p256dh, lg.auth);

    const res = await fetch(lg.endpoint, {
      method: "POST",
      headers: {
        Authorization: await buatVapid(lg.endpoint, kunci),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(UMUR_PESAN_DETIK),
        Urgency: "normal",
        Topic: pesan.tag,
      },
      body,
    });
    const keterangan = res.ok ? "" : (await res.text()).slice(0, 200);

    return {
      id: lg.id,
      status: res.status,
      berhasil: res.ok,
      // 404/410 = perangkat sudah mencabut izin / berganti browser
      kadaluarsa: res.status === 404 || res.status === 410,
      keterangan,
    };
  } catch (e) {
    return {
      id: lg.id,
      status: 0,
      berhasil: false,
      kadaluarsa: false,
      keterangan: String((e as Error)?.message ?? e).slice(0, 200),
    };
  }
};

const kirimKeBanyak = async (daftar: Langganan[], pesan: Pesan, kunci: KunciVapid) => {
  const hasil = await Promise.all(daftar.map((lg) => kirimSatu(lg, pesan, kunci)));

  const kadaluarsa = hasil.filter((h) => h.kadaluarsa).map((h) => h.id);
  const berhasil = hasil.filter((h) => h.berhasil).map((h) => h.id);

  if (kadaluarsa.length) {
    await db(`push_langganan?id=in.(${kadaluarsa.join(",")})`, { method: "DELETE" });
  }

  if (berhasil.length) {
    await db(`push_langganan?id=in.(${berhasil.join(",")})`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ terakhir_terkirim: new Date().toISOString() }),
    });
  }

  return hasil;
};

// =======================
// Susun rangkuman harian
// =======================
type Barang = {
  kode: string;
  nama: string;
  maintenance_berikutnya: string;
};

const ringkas = (teks: string, maks: number) =>
  teks.length > maks ? teks.slice(0, maks - 1).trimEnd() + "…" : teks;

export const susunRangkuman = (daftar: Barang[], hariIni: string): Pesan => {
  const baris = daftar.map((b) => ({
    ...b,
    sisa: selisihHari(hariIni, b.maintenance_berikutnya),
  }));

  const telat = baris.filter((b) => b.sisa < 0).length;
  const hariIniN = baris.filter((b) => b.sisa === 0).length;
  const dekat = baris.filter((b) => b.sisa > 0).length;

  const bagian: string[] = [];
  if (telat) bagian.push(`${telat} telat`);
  if (hariIniN) bagian.push(`${hariIniN} hari ini`);
  if (dekat) bagian.push(`${dekat} dalam ${BATAS_HARI} hari`);

  const keterangan = (sisa: number) => {
    if (sisa < 0) return `telat ${-sisa} hari`;
    if (sisa === 0) return "hari ini";
    if (sisa === 1) return "besok";
    return `${sisa} hari lagi`;
  };

  const tampil = baris.slice(0, 3).map(
    (b) => `• ${ringkas(b.nama || b.kode, 40)} — ${keterangan(b.sisa)}`,
  );

  if (baris.length > 3) tampil.push(`+${baris.length - 3} barang lainnya`);

  return {
    judul: `Maintenance: ${bagian.join(", ")}`,
    isi: tampil.join("\n"),
    url: "/maintenance",
    tag: "maintenance-harian",
  };
};

// =======================
// Mode: kunci
// =======================
const modeKunci = async () => {
  const kunci = await ambilKunciVapid();
  return balas(200, { kunciPublik: kunci.publik });
};

// =======================
// Mode: uji (kirim tes ke perangkat sendiri)
// =======================
const ambilPengguna = async (req: Request) => {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");

  if (!token) throw new GalatAkses("Harus login");

  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: KUNCI_SERVER, Authorization: `Bearer ${token}` },
  });

  if (!res.ok) throw new GalatAkses("Sesi login tidak valid");

  const pengguna = await res.json();
  if (!pengguna?.id) throw new GalatAkses("Sesi login tidak valid");

  return pengguna as { id: string };
};

const modeUji = async (req: Request, isi: Record<string, unknown>) => {
  const pengguna = await ambilPengguna(req);
  const endpoint = typeof isi.endpoint === "string" ? isi.endpoint : "";

  if (!endpoint) return balas(400, { galat: "Perangkat tidak dikenali" });

  const daftar: Langganan[] = await db(
    `push_langganan?select=id,endpoint,p256dh,auth` +
      `&endpoint=eq.${encodeURIComponent(endpoint)}` +
      `&user_id=eq.${encodeURIComponent(pengguna.id)}`,
  );

  if (!daftar?.length) {
    return balas(404, {
      galat: "Perangkat ini belum terdaftar. Tekan Aktifkan Pengingat dulu.",
    });
  }

  const kunci = await ambilKunciVapid();

  const [hasil] = await kirimKeBanyak(
    daftar,
    {
      judul: "Pengingat aktif",
      isi: "Perangkat ini akan menerima rangkuman maintenance setiap pagi jam 07.30 WIB.",
      url: "/maintenance",
      tag: "pengingat-uji",
    },
    kunci,
  );

  if (!hasil.berhasil) {
    return balas(502, {
      galat: hasil.kadaluarsa
        ? "Izin notifikasi di perangkat ini sudah tidak berlaku. Aktifkan ulang."
        : `Layanan notifikasi menolak (${hasil.status}). ${hasil.keterangan}`.trim(),
    });
  }

  return balas(200, { terkirim: true });
};

// =======================
// Mode: harian (dari jadwal)
// =======================
const modeHarian = async (req: Request) => {
  const rahasia = req.headers.get("x-pengingat-rahasia") ?? "";

  const cocok = rahasia
    ? await db("rpc/pengingat_rahasia_cocok", {
      method: "POST",
      body: JSON.stringify({ p_rahasia: rahasia }),
    })
    : false;

  if (cocok !== true) throw new GalatAkses("Tidak diizinkan");

  const hariIni = hariIniWIB();
  const batas = tambahHari(hariIni, BATAS_HARI);

  const barang: Barang[] = await db(
    "inventory?select=kode,nama,maintenance_berikutnya" +
      "&maintenance_interval_bulan=not.is.null" +
      `&maintenance_berikutnya=lte.${batas}` +
      "&or=(status.is.null,status.neq.Terjual)" +
      "&order=maintenance_berikutnya.asc,nama.asc",
  );

  if (!barang?.length) {
    return balas(200, { hariIni, barang: 0, perangkat: 0, terkirim: 0 });
  }

  const perangkat: Langganan[] = await db("push_langganan?select=id,endpoint,p256dh,auth");

  if (!perangkat?.length) {
    return balas(200, { hariIni, barang: barang.length, perangkat: 0, terkirim: 0 });
  }

  const pesan = susunRangkuman(barang, hariIni);
  const kunci = await ambilKunciVapid();
  const hasil = await kirimKeBanyak(perangkat, pesan, kunci);

  const ringkasan = {
    hariIni,
    barang: barang.length,
    perangkat: perangkat.length,
    terkirim: hasil.filter((h) => h.berhasil).length,
    dihapus: hasil.filter((h) => h.kadaluarsa).length,
    gagal: hasil
      .filter((h) => !h.berhasil && !h.kadaluarsa)
      .map((h) => ({ status: h.status, keterangan: h.keterangan })),
    judul: pesan.judul,
  };

  console.log("Rangkuman harian:", JSON.stringify(ringkasan));

  return balas(200, ringkasan);
};

// =======================
// Pintu masuk
// =======================
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  if (req.method !== "POST") return balas(405, { galat: "Gunakan POST" });

  if (!SUPABASE_URL || !KUNCI_SERVER) {
    return balas(500, { galat: "Kunci server Supabase tidak tersedia" });
  }

  let isi: Record<string, unknown> = {};

  try {
    isi = await req.json();
  } catch {
    // isi kosong / bukan JSON
  }

  try {
    if (isi.mode === "kunci") return await modeKunci();
    if (isi.mode === "uji") return await modeUji(req, isi);
    if (isi.mode === "harian") return await modeHarian(req);

    return balas(400, { galat: "mode harus kunci, uji, atau harian" });
  } catch (e) {
    if (e instanceof GalatAkses) return balas(401, { galat: e.message });

    console.error("pengingat-maintenance:", e);
    return balas(500, { galat: String((e as Error)?.message ?? e) });
  }
});
