<script setup>
import { ref, watch, computed, onMounted, onBeforeUnmount } from "vue";
import { saranMasaManfaat } from "../lib/penyusutan";
import { RouterLink, useRouter } from "vue-router";
import { supabase } from "../lib/supabase";
import { ambilDaftarNilai, samakanEjaan } from "../lib/kategori";
import { unggahFoto, periksaFoto } from "../lib/foto";
import { beriTahu } from "../lib/pemberitahuan";
import { periksaIsian, fokusKeGalat, galatTerbaru } from "../lib/periksa-form";
import TataLetakAplikasi from "../components/TataLetakAplikasi.vue";
import FormInventaris from "../components/FormInventaris.vue";
import { ChevronRight, LoaderCircle } from "lucide-vue-next";

const router = useRouter();

const loading = ref(false);
const selectedFile = ref(null);

const form = ref({
  kode: "",
  nama: "",
  divisi: "",
  pic: "",
  lokasi: "",
  tanggal: "",
  qty: 1,
  harga: "",
  persentaseResidu: "",
  customResidu: "",
  masaManfaat: 4,
  status: "Aktif",
  kelengkapan: "",
  foto: "",

  // Jadwal maintenance (boleh kosong)
  maintenanceInterval: null,
  maintenanceBerikutnya: "",
});

const masaManfaatDisentuh = ref(false);

// ======================
// Daftar Divisi
// ======================
const daftarDivisi = ref([]);

onMounted(async () => {
  daftarDivisi.value =
    (await ambilDaftarNilai("divisi")) ?? [];
});

// ======================
// Saran Masa Manfaat
// ======================
watch(
  () => form.value.harga,
  (hargaBaru) => {
    if (!masaManfaatDisentuh.value) {
      form.value.masaManfaat =
        saranMasaManfaat(hargaBaru);
    }
  }
);

// ======================
// Persentase Residu Aktif
// ======================
const persentaseResiduAktif = computed(() => {
  if (form.value.persentaseResidu === "custom") {
    return Number(form.value.customResidu) || 0;
  }

  return Number(form.value.persentaseResidu) || 0;
});

// ======================
// Hitung Nilai Residu
// ======================
const nilaiResidu = computed(() => {
  const harga = Number(form.value.harga) || 0;

  if (!form.value.persentaseResidu) {
    return 0;
  }

  return Math.round(
    harga * (persentaseResiduAktif.value / 100)
  );
});

// ======================
// Pilih Foto
// ======================
const fotoPratinjau = ref("");

const pilihFoto = (file) => {
  if (fotoPratinjau.value) URL.revokeObjectURL(fotoPratinjau.value);

  selectedFile.value = file;
  fotoPratinjau.value = URL.createObjectURL(file);
};

const batalFoto = () => {
  if (fotoPratinjau.value) URL.revokeObjectURL(fotoPratinjau.value);

  selectedFile.value = null;
  fotoPratinjau.value = "";
};

onBeforeUnmount(batalFoto);

// ======================
// Pemeriksaan Isian
// ======================
// Isian yang salah ditandai merah langsung di bawahnya.
const galat = ref({});

// Kode yang ditolak server karena sudah dipakai barang lain
const kodeDitolak = ref({ kode: "", pesan: "" });

const periksa = () =>
  periksaIsian({
    form: form.value,
    file: selectedFile.value,
    kodeDitolak: kodeDitolak.value,
    periksaFoto,
  });

// Setelah tombol Simpan ditekan sekali, tanda merah ikut hilang
// begitu isiannya dibetulkan
watch(
  [form, selectedFile],
  () => {
    if (!Object.keys(galat.value).length && !kodeDitolak.value.kode) return;

    galat.value = galatTerbaru(periksa(), galat.value, kodeDitolak.value);
  },
  { deep: true }
);

const tolakKode = (kode, nama) => {
  kodeDitolak.value = {
    kode,
    pesan: nama
      ? `Kode ini sudah dipakai "${nama}". Gunakan kode lain.`
      : "Kode ini sudah dipakai barang lain. Gunakan kode lain.",
  };

  galat.value = { ...galat.value, kode: kodeDitolak.value.pesan };
  fokusKeGalat(galat.value);
};

// ======================
// Simpan Data Inventaris
// ======================
const simpanData = async () => {
  galat.value = periksa();

  if (Object.keys(galat.value).length) {
    fokusKeGalat(galat.value);
    return;
  }

  loading.value = true;

  try {
    // ======================
    // Normalisasi Kode
    // ======================
    const kodeBersih = form.value.kode
      .trim()
      .toUpperCase();

    // ======================
    // Cek Kode Duplikat
    // ======================
    const {
      data: kodeSudahAda,
      error: checkError,
    } = await supabase
      .from("inventory")
      .select("id, kode, nama")
      .ilike("kode", kodeBersih)
      .limit(1);

    if (checkError) {
      console.error("Gagal cek kode:", checkError);
      beriTahu({
        jenis: "galat",
        judul: "Gagal memeriksa kode barang",
        isi: "Periksa koneksi internet, lalu coba lagi.",
      });
      return;
    }

    if (kodeSudahAda && kodeSudahAda.length > 0) {
      tolakKode(kodeBersih, kodeSudahAda[0].nama);
      return;
    }

    form.value.kode = kodeBersih;

    // ======================
    // Samakan Ejaan Divisi
    // ======================
    const daftarTerbaru =
      (await ambilDaftarNilai("divisi")) ??
      daftarDivisi.value;

    form.value.divisi = samakanEjaan(
      daftarTerbaru,
      form.value.divisi
    );

    // ======================
    // Upload Foto
    // ======================
    let fotoURL = "";

    if (selectedFile.value) {
      try {
        fotoURL = await unggahFoto(selectedFile.value);
      } catch (uploadError) {
        console.error("Upload foto gagal:", uploadError);

        galat.value = { ...galat.value, foto: `Gagal mengunggah: ${uploadError.message}` };
        fokusKeGalat(galat.value);
        return;
      }
    }

    // ======================
    // Insert Inventory
    // ======================
    const { error } = await supabase
      .from("inventory")
      .insert([
        {
          kode: form.value.kode,
          nama: form.value.nama,
          divisi: form.value.divisi,
          pic: form.value.pic,
          lokasi: form.value.lokasi,
          tanggal: form.value.tanggal || null,
          qty: Number(form.value.qty) || 1,
          harga: Number(form.value.harga) || 0,
          persentase_residu:
            persentaseResiduAktif.value,
          nilai_residu: nilaiResidu.value,
          masa_manfaat:
            Number(form.value.masaManfaat) || null,
          status: form.value.status,
          kelengkapan: form.value.kelengkapan,
          foto: fotoURL || null,
          maintenance_interval_bulan:
            Number(form.value.maintenanceInterval) || null,
          maintenance_berikutnya:
            form.value.maintenanceInterval
              ? form.value.maintenanceBerikutnya
              : null,
        },
      ]);

    if (error) {
      console.error("Insert error:", error);

      if (error.code === "23505") {
        tolakKode(form.value.kode, "");
        return;
      }

      beriTahu({
        jenis: "galat",
        judul: "Gagal menyimpan inventaris",
        isi: error.message,
      });

      return;
    }

    beriTahu({
      jenis: "sukses",
      judul: "Inventaris ditambahkan",
      isi: `${form.value.nama} (${form.value.kode})`,
      aksi: {
        teks: "Cetak QR-nya sekarang",
        ke: { name: "qr-code", params: { kode: form.value.kode } },
      },
      lama: 8000,
    });

    router.push("/");
  } catch (error) {
    console.error("Error:", error);

    beriTahu({
      jenis: "galat",
      judul: "Terjadi kesalahan",
      isi: error.message,
    });
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <TataLetakAplikasi>
    <div class="max-w-[1200px] mx-auto px-4 pt-6 sm:px-8 sm:pt-8 flex flex-col gap-6">

      <!-- Judul -->
      <div class="muncul">
        <nav aria-label="Lokasi halaman" class="flex items-center gap-1.5 text-sm text-[#5b6660]">
          <RouterLink to="/" class="hover:text-[#123d2f] hover:underline">Inventaris</RouterLink>
          <ChevronRight class="w-3.5 h-3.5" aria-hidden="true" />
          <span aria-current="page">Tambah</span>
        </nav>

        <h1 class="text-3xl sm:text-[34px] font-bold tracking-tight mt-2">
          Tambah inventaris
        </h1>

        <p class="text-sm text-[#5b6660] mt-1">
          Isian bertanda <span class="text-[#b42318] font-semibold">*</span> wajib diisi.
        </p>
      </div>

      <FormInventaris
        v-model:form="form"
        mode="tambah"
        :daftar-divisi="daftarDivisi"
        :galat="galat"
        :nilai-residu="nilaiResidu"
        :persentase-residu-aktif="persentaseResiduAktif"
        :foto-pratinjau="fotoPratinjau"
        :nama-foto-baru="selectedFile?.name || ''"
        @pilih-foto="pilihFoto"
        @batal-foto="batalFoto"
        @ubah-masa-manfaat="masaManfaatDisentuh = true"
      >
        <template #tombol>
          <RouterLink
            to="/"
            class="tombol-tekan px-5 py-3 rounded-xl border border-[#d5ddd8] bg-white font-semibold text-[#2f3a34]"
          >
            Batal
          </RouterLink>

          <button
            type="button"
            :disabled="loading"
            class="tombol-tekan inline-flex items-center gap-2 bg-[#123d2f] text-white px-6 py-3 rounded-xl font-semibold disabled:opacity-70 disabled:cursor-wait"
            @click="simpanData"
          >
            <LoaderCircle v-if="loading" class="w-4 h-4 animate-spin" aria-hidden="true" />
            {{ loading ? "Menyimpan…" : "Simpan inventaris" }}
          </button>
        </template>
      </FormInventaris>

    </div>
  </TataLetakAplikasi>
</template>
