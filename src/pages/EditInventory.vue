<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import { useRoute, useRouter, RouterLink } from "vue-router";
import { supabase } from "../lib/supabase";
import { ambilDaftarNilai, samakanEjaan } from "../lib/kategori";
import { unggahFoto, periksaFoto } from "../lib/foto";
import { beriTahu } from "../lib/pemberitahuan";
import { periksaIsian, fokusKeGalat, galatTerbaru } from "../lib/periksa-form";
import { rupiahLengkap } from "../lib/tampilan";
import TataLetakAplikasi from "../components/TataLetakAplikasi.vue";
import FormInventaris from "../components/FormInventaris.vue";
import { ChevronRight, LoaderCircle } from "lucide-vue-next";

const route = useRoute();
const router = useRouter();

const loading = ref(false);
const memuat = ref(true);
const selectedFile = ref(null);
const previewFoto = ref("");

// Nama & kode saat form dibuka (untuk judul halaman)
const judulBarang = ref({ nama: "", kode: "" });

// ID permanen database
const inventoryId = ref(null);

// Untuk mengetahui apakah kode berubah
const kodeAwal = ref("");

// Untuk pilihan Divisi, supaya tidak ada yang dobel
// (misalnya "Markom" dan "MARKOM")
const daftarDivisi = ref([]);

const form = ref({
  kode: "",
  nama: "",
  divisi: "",
  pic: "",
  lokasi: "",
  tanggal: "",
  qty: 1,
  harga: "",

  // Nilai Residu
  persentaseResidu: "",
  customResidu: "",

  masaManfaat: "",
  status: "Aktif",

  // Data Penjualan
  tanggalPenjualan: "",
  hargaJual: "",

  kelengkapan: "",
  foto: "",

  // Jadwal maintenance (boleh kosong)
  maintenanceInterval: null,
  maintenanceBerikutnya: "",
});

// Jadwal saat form dibuka. Jadwal hanya ikut disimpan kalau diubah,
// supaya tidak menimpa tanggal yang baru saja dimajukan oleh orang
// lain yang mencatat maintenance selagi form ini terbuka.
const jadwalAwal = ref({
  interval: null,
  berikutnya: "",
});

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
// Ambil Data
// ======================
const loadData = async () => {
  const { data, error } = await supabase
    .from("inventory")
    .select("*")
    .eq("kode", route.params.kode)
    .single();

  if (error) {
    console.error("Load data error:", error);
    beriTahu({
      jenis: "galat",
      judul: "Data tidak ditemukan",
      isi: `Barang dengan kode ${route.params.kode} tidak ada atau sudah dihapus.`,
    });
    router.push("/");
    return;
  }

  inventoryId.value = data.id;
  judulBarang.value = { nama: data.nama, kode: data.kode };
  kodeAwal.value = data.kode;

  // ======================
  // Atur Persentase Residu
  // ======================
  const persenResidu = Number(data.persentase_residu);

  let pilihanResidu = "";
  let customResidu = "";

  if ([5, 10, 20].includes(persenResidu)) {
    pilihanResidu = persenResidu;
  } else if (
    data.persentase_residu !== null &&
    data.persentase_residu !== undefined
  ) {
    pilihanResidu = "custom";
    customResidu = persenResidu;
  }

  form.value = {
    kode: data.kode,
    nama: data.nama,
    divisi: data.divisi,
    pic: data.pic,
    lokasi: data.lokasi,
    tanggal: data.tanggal,
    qty: data.qty,
    harga: data.harga,

    persentaseResidu: pilihanResidu,
    customResidu: customResidu,

    masaManfaat: data.masa_manfaat,
    status: data.status,

    // Data Penjualan
    tanggalPenjualan: data.tanggal_penjualan || "",
    hargaJual: data.harga_jual ?? "",

    kelengkapan: data.kelengkapan,
    foto: data.foto,

    maintenanceInterval: data.maintenance_interval_bulan ?? null,
    maintenanceBerikutnya: data.maintenance_berikutnya ?? "",
  };

  jadwalAwal.value = {
    interval: data.maintenance_interval_bulan ?? null,
    berikutnya: data.maintenance_berikutnya ?? "",
  };

  previewFoto.value = data.foto;
  memuat.value = false;
};

// ======================
// Pilih Foto
// ======================
let alamatPratinjau = "";

const lepasPratinjau = () => {
  if (alamatPratinjau) URL.revokeObjectURL(alamatPratinjau);
  alamatPratinjau = "";
};

const pilihFoto = (file) => {
  lepasPratinjau();

  selectedFile.value = file;
  alamatPratinjau = URL.createObjectURL(file);
  previewFoto.value = alamatPratinjau;
};

// Kembali ke foto lama
const batalFoto = () => {
  lepasPratinjau();

  selectedFile.value = null;
  previewFoto.value = form.value.foto || "";
};

onBeforeUnmount(lepasPratinjau);

// ======================
// Pemeriksaan Isian
// ======================
const galat = ref({});
const kodeDitolak = ref({ kode: "", pesan: "" });

const periksa = () =>
  periksaIsian({
    form: form.value,
    file: selectedFile.value,
    kodeDitolak: kodeDitolak.value,
    periksaFoto,
  });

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
// Update Data
// ======================
const updateData = async () => {
  galat.value = periksa();

  if (Object.keys(galat.value).length) {
    fokusKeGalat(galat.value);
    return;
  }

  // ======================
  // Rapikan kode barang
  // ======================
  const kodeBersih = form.value.kode
    .trim()
    .toUpperCase();

  loading.value = true;

  try {
    // ======================
    // Cek kode duplikat
    // ======================
    const {
      data: kodeSudahAda,
      error: checkError,
    } = await supabase
      .from("inventory")
      .select("id, kode, nama")
      .ilike("kode", kodeBersih)
      .neq("id", inventoryId.value)
      .limit(1);

    if (checkError) {
      console.error(
        "Gagal mengecek kode:",
        checkError
      );

      beriTahu({
        jenis: "galat",
        judul: "Gagal memeriksa kode barang",
        isi: "Periksa koneksi internet, lalu coba lagi.",
      });
      return;
    }

    if (
      kodeSudahAda &&
      kodeSudahAda.length > 0
    ) {
      tolakKode(kodeBersih, kodeSudahAda[0].nama);
      return;
    }

    form.value.kode = kodeBersih;

    // ======================
    // Samakan Ejaan Divisi
    // ======================
    // Ambil daftar terbaru dulu (bisa jadi tim lain baru
    // menambah divisi saat form ini sedang dibuka)
    const daftarTerbaru =
      (await ambilDaftarNilai("divisi")) ??
      daftarDivisi.value;

    form.value.divisi = samakanEjaan(
      daftarTerbaru,
      form.value.divisi
    );

    // ======================
    // Upload Foto Baru
    // ======================
    let fotoURL = form.value.foto;

    if (selectedFile.value) {
      try {
        fotoURL = await unggahFoto(selectedFile.value);
      } catch (uploadError) {
        console.error("Upload error:", uploadError);

        galat.value = { ...galat.value, foto: `Gagal mengunggah: ${uploadError.message}` };
        fokusKeGalat(galat.value);
        return;
      }
    }

    // ======================
    // Cek apakah kode berubah
    // ======================
    const kodeBerubah =
      kodeBersih !== kodeAwal.value;

    // ======================
    // Jadwal Maintenance
    // ======================
    const jadwalBaru = {
      maintenance_interval_bulan:
        Number(form.value.maintenanceInterval) || null,
      maintenance_berikutnya:
        form.value.maintenanceInterval
          ? form.value.maintenanceBerikutnya
          : null,
    };

    const jadwalBerubah =
      jadwalBaru.maintenance_interval_bulan !==
        (Number(jadwalAwal.value.interval) || null) ||
      (jadwalBaru.maintenance_berikutnya ?? "") !==
        (jadwalAwal.value.berikutnya ?? "");

    // ======================
    // Update Supabase
    // ======================
    const { error } = await supabase
      .from("inventory")
      .update({
        kode: kodeBersih,

        nama: form.value.nama,

        divisi: form.value.divisi,

        pic: form.value.pic,

        lokasi: form.value.lokasi,

        tanggal:
          form.value.tanggal || null,

        qty:
          Number(form.value.qty) || 1,

        harga:
          Number(form.value.harga) || 0,

        // Nilai Residu
        persentase_residu:
          persentaseResiduAktif.value,

        nilai_residu:
          nilaiResidu.value,

        masa_manfaat:
          Number(form.value.masaManfaat) ||
          null,

        status:
          form.value.status,

        // Data Penjualan
        tanggal_penjualan:
          form.value.status === "Terjual"
            ? form.value.tanggalPenjualan
            : null,

        harga_jual:
          form.value.status === "Terjual"
            ? Number(form.value.hargaJual)
            : null,

        kelengkapan:
          form.value.kelengkapan,

        foto:
          fotoURL,

        // Hanya dikirim kalau jadwalnya diubah di form ini
        ...(jadwalBerubah ? jadwalBaru : {}),
      })

      // Update berdasarkan ID
      .eq("id", inventoryId.value);

    if (error) {
      console.error(
        "Update error:",
        error
      );

      if (error.code === "23505") {
        tolakKode(kodeBersih, "");
        return;
      }

      beriTahu({
        jenis: "galat",
        judul: "Gagal menyimpan perubahan",
        isi: error.message,
      });
      return;
    }

    // ======================
    // Pesan berhasil
    // ======================
    if (form.value.status === "Terjual") {
      beriTahu({
        jenis: "sukses",
        judul: "Ditandai terjual",
        isi: `${form.value.nama} · harga jual ${rupiahLengkap(form.value.hargaJual)}`,
        aksi: { teks: "Lihat Barang Terjual", ke: "/sold-inventory" },
        lama: 8000,
      });
    } else if (kodeBerubah) {
      beriTahu({
        jenis: "sukses",
        judul: "Perubahan disimpan — cetak ulang QR",
        isi: `Kode berubah dari ${kodeAwal.value} menjadi ${kodeBersih}. QR lama tidak bisa dipakai lagi.`,
        aksi: {
          teks: "Buka QR yang baru",
          ke: { name: "qr-code", params: { kode: kodeBersih } },
        },
        lama: 15000,
      });
    } else {
      beriTahu({
        jenis: "sukses",
        judul: "Perubahan disimpan",
        isi: `${form.value.nama} (${kodeBersih})`,
      });
    }

    router.push("/");
  } catch (error) {
    console.error(
      "Update inventory error:",
      error
    );

    beriTahu({
      jenis: "galat",
      judul: "Terjadi kesalahan saat menyimpan",
      isi: error.message,
    });
  } finally {
    loading.value = false;
  }
};

onMounted(async () => {
  loadData();

  daftarDivisi.value =
    (await ambilDaftarNilai("divisi")) ?? [];
});
</script>

<template>
  <TataLetakAplikasi>
    <div class="max-w-[1200px] mx-auto px-4 pt-6 sm:px-8 sm:pt-8 flex flex-col gap-6">

      <!-- Judul -->
      <div class="muncul">
        <nav aria-label="Lokasi halaman" class="flex items-center gap-1.5 text-sm text-[#5b6660]">
          <RouterLink to="/" class="hover:text-[#123d2f] hover:underline">Inventaris</RouterLink>
          <ChevronRight class="w-3.5 h-3.5" aria-hidden="true" />
          <span aria-current="page">Edit</span>
        </nav>

        <h1 class="text-3xl sm:text-[34px] font-bold tracking-tight mt-2">
          Edit inventaris
        </h1>

        <div v-if="memuat" class="kerangka h-4 w-64 max-w-full rounded-md mt-2"></div>
        <p v-else class="text-sm text-[#5b6660] mt-1 flex flex-wrap items-center gap-x-2">
          <span class="font-semibold text-[#15201b]">{{ judulBarang.nama }}</span>
          <span class="font-angka tracking-normal">{{ judulBarang.kode }}</span>
        </p>
      </div>

      <!-- Kerangka saat memuat -->
      <div
        v-if="memuat"
        class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]"
        aria-hidden="true"
      >
        <div class="flex flex-col gap-5">
          <div v-for="n in 2" :key="n" class="bagian-form flex flex-col gap-4">
            <div class="kerangka h-5 w-40 rounded-md"></div>
            <div class="grid sm:grid-cols-2 gap-4">
              <div v-for="m in 4" :key="m" class="kerangka h-12 rounded-xl"></div>
            </div>
          </div>
        </div>
        <div class="bagian-form">
          <div class="kerangka aspect-[4/3] rounded-2xl"></div>
        </div>
      </div>

      <FormInventaris
        v-else
        v-model:form="form"
        mode="edit"
        :daftar-divisi="daftarDivisi"
        :galat="galat"
        :nilai-residu="nilaiResidu"
        :persentase-residu-aktif="persentaseResiduAktif"
        :foto-pratinjau="previewFoto || ''"
        :nama-foto-baru="selectedFile?.name || ''"
        @pilih-foto="pilihFoto"
        @batal-foto="batalFoto"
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
            @click="updateData"
          >
            <LoaderCircle v-if="loading" class="w-4 h-4 animate-spin" aria-hidden="true" />
            {{ loading ? "Menyimpan…" : "Simpan perubahan" }}
          </button>
        </template>
      </FormInventaris>

    </div>
  </TataLetakAplikasi>
</template>
