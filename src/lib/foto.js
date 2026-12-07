import imageCompression from "browser-image-compression";
import { supabase } from "./supabase";

// =======================
// Foto Barang
// =======================
// Dipakai form Tambah dan Edit, supaya dua-duanya sama:
// dicek dulu, dikompres (maks ± 1,5 MB, sisi terpanjang 1600 px),
// lalu diunggah ke Supabase Storage dengan nama acak.

const BATAS_MB = 20;

// Pesan galat kalau file tidak bisa dipakai, null kalau aman
export const periksaFoto = (file) => {
  if (!file) return null;

  if (!file.type.startsWith("image/")) {
    return "File harus berupa gambar (JPG, PNG, HEIC, dll).";
  }

  if (file.size > BATAS_MB * 1024 * 1024) {
    return `Ukuran foto maksimal ${BATAS_MB} MB.`;
  }

  return null;
};

// Hasil: alamat publik foto
export const unggahFoto = async (file) => {
  const masalah = periksaFoto(file);
  if (masalah) throw new Error(masalah);

  const hasilKompres = await imageCompression(file, {
    maxSizeMB: 1.5,
    maxWidthOrHeight: 1600,
    useWebWorker: true,
    fileType: "image/jpeg",
  });

  const namaFile = `${crypto.randomUUID()}.jpg`;

  const { data, error } = await supabase.storage
    .from("inventory")
    .upload(namaFile, hasilKompres, {
      upsert: false,
      cacheControl: "3600",
      contentType: "image/jpeg",
    });

  if (error) {
    console.error("Unggah foto gagal:", error);
    throw error;
  }

  const { data: publik } = supabase.storage
    .from("inventory")
    .getPublicUrl(data.path);

  return publik.publicUrl;
};
