<script setup>
import { ref, computed, onMounted, watch } from "vue";
import { RouterLink } from "vue-router";
import { supabase } from "../lib/supabase";
import * as XLSX from "xlsx";
import { hitungNilaiSekarang } from "../lib/penyusutan";
import { bolehKelola } from "../lib/role";
import { gabungkanNilai, rapikanTeks } from "../lib/kategori";
import {
  tanggalPanjangWIB,
  singkatRupiah,
  rupiahLengkap,
  useHitungNaik,
  ikonBarang,
} from "../lib/tampilan";
import { beriTahu, tanya } from "../lib/pemberitahuan";
import PilihanDropdown from "../components/PilihanDropdown.vue";
import TataLetakAplikasi from "../components/TataLetakAplikasi.vue";
import {
  Plus,
  Download,
  Search,
  Package,
  Wallet,
  TrendingDown,
  QrCode,
  Pencil,
  Trash2,
  User,
  Building2,
  MapPin,
  ChevronLeft,
  ChevronRight,
  SearchX,
} from "lucide-vue-next";

// Dua tulisan dianggap sama walau beda huruf besar/kecil atau spasi
// ("MARKOM" = "Markom")
const samaTeks = (a, b) =>
  rapikanTeks(a).toLowerCase() === rapikanTeks(b).toLowerCase();

const inventory = ref([]);
const memuat = ref(true);

const search = ref("");
const itemsPerPage = ref(12);
const currentPage = ref(1);

const selectedDivisi = ref("");
const selectedLokasi = ref("");
const selectedStatus = ref("");

const hariIniPanjang = ref(tanggalPanjangWIB());

// =======================
// Ambil Data Inventory
// =======================
const loadInventory = async () => {
  const { data, error } = await supabase
    .from("inventory")
    .select("*")
    .order("id", { ascending: false });

  memuat.value = false;

  if (error) {
    console.error(error);
    beriTahu({
      jenis: "galat",
      judul: "Gagal mengambil data inventaris",
      isi: "Periksa koneksi internet, lalu muat ulang halaman.",
    });
    return;
  }

  inventory.value = data || [];
  hariIniPanjang.value = tanggalPanjangWIB();
};

// =======================
// Inventory Aktif
// Barang Terjual Dipisahkan
// =======================
const activeInventory = computed(() => {
  return inventory.value.filter(
    (item) => item.status !== "Terjual"
  );
});

// =======================
// Daftar Divisi
// =======================
// Divisi yang hanya beda huruf besar/kecil digabung jadi satu pilihan
const daftarDivisi = computed(() =>
  gabungkanNilai(
    activeInventory.value.map((item) => item.divisi)
  )
);

// =======================
// Daftar Lokasi
// =======================
// Lokasi yang hanya beda huruf besar/kecil digabung jadi satu pilihan
const daftarLokasi = computed(() =>
  gabungkanNilai(
    activeInventory.value.map((item) => item.lokasi)
  )
);

// =======================
// Isi Dropdown Filter
// =======================
const opsiDivisi = computed(() => [
  { nilai: "", teks: "Semua Divisi" },
  ...daftarDivisi.value.map((nama) => ({
    nilai: nama,
    teks: nama,
  })),
]);

const opsiLokasi = computed(() => [
  { nilai: "", teks: "Semua Lokasi" },
  ...daftarLokasi.value.map((nama) => ({
    nilai: nama,
    teks: nama,
  })),
]);

const opsiStatus = [
  { nilai: "", teks: "Semua Status" },
  { nilai: "Aktif", teks: "Aktif" },
  { nilai: "Maintenance", teks: "Maintenance" },
  { nilai: "Rusak", teks: "Rusak" },
  { nilai: "Hilang", teks: "Hilang" },
];

// Kelipatan 12 supaya baris kartu selalu penuh (4, 3, atau 2 per baris)
const opsiJumlah = [12, 24, 48].map((jumlah) => ({
  nilai: jumlah,
  teks: `${jumlah} per halaman`,
}));

// =======================
// Filter Search, Divisi,
// Lokasi & Status
// =======================
const filteredInventory = computed(() => {
  const keyword = search.value
    .toLowerCase()
    .trim();

  return activeInventory.value.filter((item) => {
    const cocokSearch =
      item.nama
        ?.toLowerCase()
        .includes(keyword) ||
      item.kode
        ?.toLowerCase()
        .includes(keyword) ||
      item.pic
        ?.toLowerCase()
        .includes(keyword);

    // Dicocokkan tanpa membedakan huruf besar/kecil, supaya barang
    // berdivisi "MARKOM" ikut muncul saat memilih "Markom"
    const cocokDivisi =
      selectedDivisi.value === "" ||
      samaTeks(item.divisi, selectedDivisi.value);

    const cocokLokasi =
      selectedLokasi.value === "" ||
      samaTeks(item.lokasi, selectedLokasi.value);

    const cocokStatus =
      selectedStatus.value === "" ||
      item.status === selectedStatus.value;

    return (
      cocokSearch &&
      cocokDivisi &&
      cocokLokasi &&
      cocokStatus
    );
  });
});

// =======================
// Total Nilai Perolehan
// =======================
const totalNilaiAset = computed(() => {
  return filteredInventory.value.reduce(
    (sum, item) =>
      sum + (Number(item.harga) || 0),
    0
  );
});

// =======================
// Total Nilai Buku Saat Ini
// =======================
const totalNilaiSekarang = computed(() => {
  return filteredInventory.value.reduce(
    (sum, item) =>
      sum +
      hitungNilaiSekarang(
        item.harga,
        item.tanggal,
        item.masa_manfaat,
        item.nilai_residu
      ),
    0
  );
});

// =======================
// Kartu Angka
// =======================
const adaFilter = computed(
  () =>
    search.value.trim() !== "" ||
    selectedDivisi.value !== "" ||
    selectedLokasi.value !== "" ||
    selectedStatus.value !== ""
);

// Angka berhitung naik saat data datang / filter berubah
const totalBarangTampil = useHitungNaik(
  () => filteredInventory.value.length
);
const nilaiPerolehanTampil = useHitungNaik(() => totalNilaiAset.value);
const nilaiBukuTampil = useHitungNaik(() => totalNilaiSekarang.value);

// "−33% dari harga beli"
const persenPenyusutan = computed(() =>
  totalNilaiAset.value > 0
    ? Math.round((1 - totalNilaiSekarang.value / totalNilaiAset.value) * 100)
    : 0
);

const hapusFilter = () => {
  search.value = "";
  selectedDivisi.value = "";
  selectedLokasi.value = "";
  selectedStatus.value = "";
};

// =======================
// Tampilan Kartu Barang
// =======================
const gayaStatus = (status) => {
  if (status === "Aktif") return { teks: "text-[#1d6a43]", titik: "bg-[#2f9e62]" };
  if (status === "Maintenance") return { teks: "text-[#1d4fb5]", titik: "bg-[#2f6fe0]" };
  if (status === "Rusak") return { teks: "text-[#b42318]", titik: "bg-[#dc2626]" };
  return { teks: "text-[#3d4943]", titik: "bg-[#8a968f]" };
};

// Kode lama ada yang memakai garis miring (PL2/ME/01/2024): tautan
// dibuat lewat nama rute supaya tetap terbuka dengan benar
const ke = (nama, kode) => ({ name: nama, params: { kode } });

// =======================
// Pagination
// =======================
const totalPages = computed(() =>
  Math.ceil(
    filteredInventory.value.length /
      itemsPerPage.value
  )
);

const paginatedInventory = computed(() => {
  const start =
    (currentPage.value - 1) *
    itemsPerPage.value;

  const end =
    start + Number(itemsPerPage.value);

  return filteredInventory.value.slice(
    start,
    end
  );
});

const awalTampil = computed(() =>
  filteredInventory.value.length === 0
    ? 0
    : (currentPage.value - 1) * itemsPerPage.value + 1
);

const akhirTampil = computed(() =>
  Math.min(
    currentPage.value * itemsPerPage.value,
    filteredInventory.value.length
  )
);

// Nomor halaman yang ditampilkan: 1 … 4 5 6 … 14
const nomorHalaman = computed(() => {
  const total = totalPages.value;
  const kini = currentPage.value;

  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const daftar = [1];
  const mulai = Math.max(2, kini - 1);
  const akhir = Math.min(total - 1, kini + 1);

  if (mulai > 2) daftar.push("…");
  for (let i = mulai; i <= akhir; i++) daftar.push(i);
  if (akhir < total - 1) daftar.push("…");

  daftar.push(total);
  return daftar;
});

const keHalaman = (nomor) => {
  currentPage.value = Math.min(Math.max(1, nomor), totalPages.value || 1);
};

// =======================
// Hapus Data
// =======================
// id barang yang sedang dihapus (tombolnya dikunci supaya tidak dobel)
const sedangDihapus = ref(null);

const hapusBarang = async (barang) => {
  const yakin = await tanya({
    judul: "Hapus inventaris ini?",
    isi: `${barang.nama} (${barang.kode}) akan dihapus permanen dan tidak bisa dikembalikan.`,
    ya: "Hapus",
    bahaya: true,
  });

  if (!yakin) return;

  sedangDihapus.value = barang.id;

  const { data, error } = await supabase
    .from("inventory")
    .delete()
    .eq("id", barang.id)
    .select();

  sedangDihapus.value = null;

  // Kalau diblokir aturan RLS, Supabase tidak kasih error,
  // hanya mengembalikan 0 baris — jadi dicek juga di sini
  if (error || !data || data.length === 0) {
    console.error(
      error || "Penghapusan diblokir: tidak ada baris yang terhapus"
    );
    beriTahu({
      jenis: "galat",
      judul: "Gagal menghapus",
      isi: error
        ? "Periksa koneksi internet, lalu coba lagi."
        : "Akun ini tidak punya izin hapus.",
    });
    return;
  }

  beriTahu({
    jenis: "sukses",
    judul: "Inventaris dihapus",
    isi: `${barang.nama} (${barang.kode})`,
  });

  await loadInventory();
};

// =======================
// Unduh Excel
// =======================
const downloadExcel = () => {
  if (!filteredInventory.value.length) {
    beriTahu({
      jenis: "info",
      judul: "Tidak ada data untuk diunduh",
      isi: "Ubah pencarian atau filter dulu.",
    });
    return;
  }

  // =======================
  // Detail Inventory
  // =======================
  const rows = filteredInventory.value.map(
    (item) => ({
      "Kode Barang": item.kode,
      "Nama Barang": item.nama,
      "Divisi": item.divisi,
      "PIC": item.pic || "-",
      "Lokasi": item.lokasi || "-",

      "Tanggal Pengadaan": item.tanggal
        ? new Date(
            item.tanggal
          ).toLocaleDateString("id-ID")
        : "-",

      "Harga Perolehan":
        Number(item.harga) || 0,

      "Persentase Residu":
        item.persentase_residu !== null &&
        item.persentase_residu !== undefined
          ? `${item.persentase_residu}%`
          : "-",

      "Nilai Residu":
        Number(item.nilai_residu) || 0,

      "Masa Manfaat (Tahun)":
        item.masa_manfaat || "-",

      "Nilai Buku Saat Ini":
        hitungNilaiSekarang(
          item.harga,
          item.tanggal,
          item.masa_manfaat,
          item.nilai_residu
        ),

      "Status": item.status,
    })
  );

  // =======================
  // Worksheet Detail
  // =======================
  const worksheet =
    XLSX.utils.json_to_sheet(rows);

  worksheet["!cols"] = [
    { wch: 24 }, // Kode
    { wch: 30 }, // Nama
    { wch: 18 }, // Divisi
    { wch: 20 }, // PIC
    { wch: 25 }, // Lokasi
    { wch: 20 }, // Tanggal
    { wch: 20 }, // Harga
    { wch: 20 }, // Persentase
    { wch: 20 }, // Residu
    { wch: 22 }, // Masa Manfaat
    { wch: 22 }, // Nilai Buku
    { wch: 15 }, // Status
  ];

  // Format angka nominal
  for (
    let row = 2;
    row <= rows.length + 1;
    row++
  ) {
    // Harga Perolehan
    if (worksheet[`G${row}`]) {
      worksheet[`G${row}`].z = "#,##0";
    }

    // Nilai Residu
    if (worksheet[`I${row}`]) {
      worksheet[`I${row}`].z = "#,##0";
    }

    // Nilai Buku
    if (worksheet[`K${row}`]) {
      worksheet[`K${row}`].z = "#,##0";
    }
  }

  // =======================
  // Hitung Summary
  // =======================
  const totalBarang =
    filteredInventory.value.length;

  const totalNilaiPerolehan =
    filteredInventory.value.reduce(
      (total, item) =>
        total +
        (Number(item.harga) || 0),
      0
    );

  const totalNilaiResidu =
    filteredInventory.value.reduce(
      (total, item) =>
        total +
        (Number(item.nilai_residu) || 0),
      0
    );

  const totalNilaiBuku =
    filteredInventory.value.reduce(
      (total, item) =>
        total +
        hitungNilaiSekarang(
          item.harga,
          item.tanggal,
          item.masa_manfaat,
          item.nilai_residu
        ),
      0
    );

  // =======================
  // Summary Excel
  // =======================
  const summaryData = [
    [
      "RINGKASAN INVENTARIS PRIMALAND 2",
      "",
    ],

    [
      "Tanggal Laporan",
      new Date().toLocaleDateString("id-ID"),
    ],

    [
      "Filter Divisi",
      selectedDivisi.value ||
        "Semua Divisi",
    ],

    [
      "Filter Lokasi",
      selectedLokasi.value ||
        "Semua Lokasi",
    ],

    [
      "Filter Status",
      selectedStatus.value ||
        "Semua Status",
    ],

    [
      "Pencarian",
      search.value || "-",
    ],

    ["", ""],

    [
      "Total Barang",
      totalBarang,
    ],

    [
      "Total Nilai Perolehan",
      totalNilaiPerolehan,
    ],

    [
      "Total Nilai Residu",
      totalNilaiResidu,
    ],

    [
      "Total Nilai Buku Saat Ini",
      totalNilaiBuku,
    ],
  ];

  const summarySheet =
    XLSX.utils.aoa_to_sheet(summaryData);

  summarySheet["!cols"] = [
    { wch: 30 },
    { wch: 30 },
  ];

  // =======================
  // Format Summary
  // =======================
  // B8 = Total Barang
  // B9 = Nilai Perolehan
  // B10 = Nilai Residu
  // B11 = Nilai Buku

  if (summarySheet["B9"]) {
    summarySheet["B9"].z = "#,##0";
  }

  if (summarySheet["B10"]) {
    summarySheet["B10"].z = "#,##0";
  }

  if (summarySheet["B11"]) {
    summarySheet["B11"].z = "#,##0";
  }

  // =======================
  // Workbook
  // =======================
  const workbook =
    XLSX.utils.book_new();

  // Summary sheet pertama
  XLSX.utils.book_append_sheet(
    workbook,
    summarySheet,
    "Summary"
  );

  // Detail sheet kedua
  XLSX.utils.book_append_sheet(
    workbook,
    worksheet,
    "Inventaris Aktif"
  );

  // =======================
  // Nama File
  // =======================
  const tanggal =
    new Date()
      .toLocaleDateString("id-ID")
      .replace(/\//g, "-");

  XLSX.writeFile(
    workbook,
    `Daftar-Inventaris-Primaland2-${tanggal}.xlsx`
  );
};

// =======================
// Saat Halaman Dibuka
// =======================
onMounted(() => {
  loadInventory();
});

// =======================
// Reset Pagination
// =======================
watch(
  [
    search,
    selectedDivisi,
    selectedLokasi,
    selectedStatus,
    itemsPerPage,
  ],
  () => {
    currentPage.value = 1;
  }
);
</script>

<template>
  <TataLetakAplikasi>
    <div class="max-w-[1400px] mx-auto px-4 py-6 sm:px-8 sm:py-8 flex flex-col gap-6">

      <!-- ===================== -->
      <!-- Judul & Tombol -->
      <!-- ===================== -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-3xl sm:text-[34px] font-bold tracking-tight">
            Inventaris
          </h1>

          <p class="flex items-center gap-2 mt-1 text-sm text-[#5b6660]">
            <span
              class="w-2 h-2 rounded-full"
              :class="memuat ? 'bg-[#a4aea8] animate-pulse' : 'bg-[#2f9e62]'"
            ></span>
            {{ memuat ? "Memuat data…" : `Data terbaru · ${hariIniPanjang}` }}
          </p>
        </div>

        <div
          class="grid w-full gap-2.5 sm:flex sm:w-auto"
          :class="bolehKelola ? 'grid-cols-2' : 'grid-cols-1'"
        >
          <button
            type="button"
            class="tombol-tekan inline-flex items-center justify-center gap-2 bg-white text-[#123d2f] border border-[#d5ddd8] px-4 py-3 rounded-2xl font-semibold"
            @click="downloadExcel"
          >
            <Download class="w-[17px] h-[17px]" />
            Unduh Excel
          </button>

          <RouterLink
            v-if="bolehKelola"
            to="/add-inventory"
            class="tombol-tekan inline-flex items-center justify-center gap-2 bg-[#123d2f] text-white px-5 py-3 rounded-2xl font-semibold"
          >
            <Plus class="w-[17px] h-[17px]" stroke-width="2.4" />
            <span>Tambah<span class="hidden sm:inline"> inventaris</span></span>
          </RouterLink>
        </div>
      </div>

      <!-- ===================== -->
      <!-- Kartu Angka -->
      <!-- ===================== -->
      <!-- Tiga kartu hijau, makin ke kanan makin terang -->
      <div class="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">

        <!-- Total Barang -->
        <div class="kartu-ringkas muncul col-span-2 xl:col-span-1 rounded-[20px] px-5 py-[18px] text-white bg-[linear-gradient(135deg,#0f3528,#174a38)]">
          <Package class="ikon-latar" stroke-width="1.4" aria-hidden="true" />

          <div class="flex items-center justify-between text-sm text-[#c6ddd0]">
            {{ adaFilter ? "Barang sesuai filter" : "Total barang" }}
            <Package class="ikon-sudut w-[18px] h-[18px]" aria-hidden="true" />
          </div>

          <div v-if="memuat" class="h-10 w-2/5 rounded-[10px] mt-2.5 mb-[3px] bg-white/15 animate-pulse"></div>
          <div v-else class="font-angka text-[34px] sm:text-[38px] font-semibold mt-1.5">
            {{ Math.round(totalBarangTampil) }}
          </div>

          <div class="text-[13px] mt-1.5 text-[#c6ddd0]">
            belum termasuk yang terjual
          </div>
        </div>

        <!-- Nilai Perolehan -->
        <div class="kartu-ringkas muncul [animation-delay:70ms] rounded-[20px] px-4 sm:px-5 py-[18px] min-w-0 text-white bg-[linear-gradient(135deg,#154634,#1d5a43)]">
          <Wallet class="ikon-latar" stroke-width="1.4" aria-hidden="true" />

          <div class="flex items-center justify-between text-sm text-[#c6ddd0]">
            Nilai perolehan
            <Wallet class="ikon-sudut w-[18px] h-[18px]" aria-hidden="true" />
          </div>

          <div v-if="memuat" class="h-10 w-3/5 rounded-[10px] mt-2.5 mb-[3px] bg-white/15 animate-pulse"></div>
          <div v-else class="font-angka text-[22px] sm:text-[32px] xl:text-[38px] font-semibold mt-1.5 whitespace-nowrap">
            {{ singkatRupiah(nilaiPerolehanTampil) }}
          </div>

          <div class="text-xs sm:text-[13px] mt-1.5 text-[#c6ddd0] truncate">
            {{ rupiahLengkap(totalNilaiAset) }}
          </div>
        </div>

        <!-- Nilai Buku -->
        <div class="kartu-ringkas muncul [animation-delay:140ms] rounded-[20px] px-4 sm:px-5 py-[18px] min-w-0 text-white bg-[linear-gradient(135deg,#1a5340,#216249)]">
          <TrendingDown class="ikon-latar" stroke-width="1.4" aria-hidden="true" />

          <div class="flex items-center justify-between text-sm text-[#c6ddd0]">
            Nilai buku saat ini
            <TrendingDown class="ikon-sudut w-[18px] h-[18px]" aria-hidden="true" />
          </div>

          <div v-if="memuat" class="h-10 w-3/5 rounded-[10px] mt-2.5 mb-[3px] bg-white/15 animate-pulse"></div>
          <div v-else class="font-angka text-[22px] sm:text-[32px] xl:text-[38px] font-semibold mt-1.5 whitespace-nowrap">
            {{ singkatRupiah(nilaiBukuTampil) }}
          </div>

          <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-[13px] mt-1.5 text-[#c6ddd0]">
            <span
              v-if="persenPenyusutan > 0"
              class="bg-white/15 text-white font-semibold px-2 py-0.5 rounded-lg"
            >
              −{{ persenPenyusutan }}%
            </span>
            {{ persenPenyusutan > 0 ? "dari harga beli" : rupiahLengkap(totalNilaiSekarang) }}
          </div>
        </div>

      </div>

      <!-- ===================== -->
      <!-- Cari & Filter -->
      <!-- ===================== -->
      <div class="bg-white border border-[#e2e7e4] rounded-[20px] p-3 flex flex-col xl:flex-row gap-2.5">
        <div class="relative flex-1">
          <Search
            class="w-[17px] h-[17px] absolute left-4 top-1/2 -translate-y-1/2 text-[#5b6660] pointer-events-none"
          />
          <input
            v-model="search"
            type="text"
            aria-label="Cari barang"
            placeholder="Cari nama, kode, atau PIC"
            class="kotak-isian pl-11 bg-[#f8faf9]"
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 xl:w-[560px] xl:shrink-0">
          <PilihanDropdown v-model="selectedDivisi" :opsi="opsiDivisi" />
          <PilihanDropdown v-model="selectedLokasi" :opsi="opsiLokasi" />
          <PilihanDropdown v-model="selectedStatus" :opsi="opsiStatus" />
        </div>
      </div>

      <!-- Keterangan jumlah -->
      <div class="flex flex-wrap items-center justify-between gap-2 -mb-2 text-sm text-[#5b6660]">
        <p v-if="memuat">Memuat data inventaris…</p>
        <p v-else>
          Menampilkan
          <b class="font-semibold text-[#15201b]">{{ awalTampil }}–{{ akhirTampil }}</b>
          dari
          <b class="font-semibold text-[#15201b]">{{ filteredInventory.length }}</b>
          barang
        </p>

        <button
          v-if="adaFilter"
          type="button"
          class="font-semibold text-[#123d2f] hover:underline"
          @click="hapusFilter"
        >
          Hapus filter
        </button>
      </div>

      <!-- ===================== -->
      <!-- Kartu Barang -->
      <!-- ===================== -->
      <div class="grid gap-4 grid-cols-[repeat(auto-fill,minmax(250px,1fr))]">

        <!-- Kerangka saat memuat -->
        <template v-if="memuat">
          <div
            v-for="n in 8"
            :key="`kerangka-${n}`"
            class="bg-white border border-[#e2e7e4] rounded-[20px] overflow-hidden"
            aria-hidden="true"
          >
            <div class="kerangka h-40"></div>
            <div class="p-4 flex flex-col gap-2.5">
              <div class="kerangka h-4 w-4/5 rounded-md"></div>
              <div class="kerangka h-3 w-2/5 rounded-md"></div>
              <div class="kerangka h-3 w-3/5 rounded-md mt-2"></div>
              <div class="kerangka h-3 w-1/2 rounded-md"></div>
              <div class="kerangka h-10 rounded-xl mt-2.5"></div>
            </div>
          </div>
        </template>

        <template v-else>
        <article
          v-for="(barang, i) in paginatedInventory"
          :key="barang.id"
          class="kartu-angkat muncul bg-white border border-[#e2e7e4] rounded-[20px] overflow-hidden flex flex-col"
          :style="{ animationDelay: `${Math.min(i, 11) * 45}ms` }"
        >
          <!-- Foto -->
          <div class="relative h-40 bg-[#eef2ef] overflow-hidden">
            <img
              v-if="barang.foto"
              :src="barang.foto"
              :alt="`Foto ${barang.nama}`"
              loading="lazy"
              class="foto-kartu w-full h-full object-cover"
            />

            <div
              v-else
              class="h-full flex flex-col items-center justify-center gap-2 text-[#5b6660] text-xs font-medium"
            >
              <component :is="ikonBarang(barang.nama)" class="w-[30px] h-[30px]" stroke-width="1.6" />
              Belum ada foto
            </div>

            <!-- Status -->
            <span
              class="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 bg-white text-xs font-semibold px-2.5 py-1 rounded-full shadow-sm"
              :class="gayaStatus(barang.status).teks"
            >
              <span class="w-1.5 h-1.5 rounded-full" :class="gayaStatus(barang.status).titik"></span>
              {{ barang.status || "-" }}
            </span>
          </div>

          <!-- Isi -->
          <div class="px-4 py-3.5 flex flex-col gap-2.5 flex-1">
            <div>
              <h3 class="text-[15px] font-semibold leading-snug">
                {{ barang.nama }}
              </h3>
              <p class="font-angka text-xs text-[#5b6660] mt-0.5 tracking-normal">
                {{ barang.kode }}
              </p>
            </div>

            <ul class="flex flex-col gap-1.5 text-[13px] text-[#3d4943]">
              <li class="flex items-center gap-2 min-w-0">
                <User class="w-[15px] h-[15px] text-[#8a968f] shrink-0" />
                <span class="sr-only">PIC:</span>
                <span class="truncate">{{ barang.pic || "-" }}</span>
              </li>
              <li class="flex items-center gap-2 min-w-0">
                <Building2 class="w-[15px] h-[15px] text-[#8a968f] shrink-0" />
                <span class="sr-only">Divisi:</span>
                <span class="truncate">{{ barang.divisi || "-" }}</span>
              </li>
              <li class="flex items-center gap-2 min-w-0">
                <MapPin class="w-[15px] h-[15px] text-[#8a968f] shrink-0" />
                <span class="sr-only">Lokasi:</span>
                <span class="truncate">{{ barang.lokasi || "-" }}</span>
              </li>
            </ul>
          </div>

          <!-- Tombol -->
          <div class="border-t border-[#edf1ee] p-2 flex items-center gap-1">
            <RouterLink
              :to="ke('inventory-detail', barang.kode)"
              class="tombol-tekan flex-1 text-center text-sm font-semibold text-white bg-[#123d2f] py-[11px] rounded-xl"
            >
              Detail
            </RouterLink>

            <RouterLink
              :to="ke('qr-code', barang.kode)"
              aria-label="QR Code"
              title="QR Code"
              class="tombol-tekan w-11 h-11 rounded-xl flex items-center justify-center text-[#3d4943] hover:bg-[#eef2ef]"
            >
              <QrCode class="w-[18px] h-[18px]" />
            </RouterLink>

            <RouterLink
              v-if="bolehKelola"
              :to="ke('edit-inventory', barang.kode)"
              aria-label="Edit"
              title="Edit"
              class="tombol-tekan w-11 h-11 rounded-xl flex items-center justify-center text-[#3d4943] hover:bg-[#eef2ef]"
            >
              <Pencil class="w-[18px] h-[18px]" />
            </RouterLink>

            <button
              v-if="bolehKelola"
              type="button"
              aria-label="Hapus"
              title="Hapus"
              :disabled="sedangDihapus === barang.id"
              class="tombol-tekan w-11 h-11 rounded-xl flex items-center justify-center text-[#b42318] hover:bg-[#fdeceb] disabled:opacity-40 disabled:cursor-wait"
              @click="hapusBarang(barang)"
            >
              <Trash2 class="w-[18px] h-[18px]" />
            </button>
          </div>
        </article>
        </template>
      </div>

      <!-- Tidak ada yang cocok -->
      <div
        v-if="!memuat && filteredInventory.length === 0"
        class="bg-white border border-[#e2e7e4] rounded-[20px] p-10 text-center"
      >
        <SearchX class="w-8 h-8 mx-auto text-[#8a968f]" />
        <p class="font-semibold mt-3">
          {{ activeInventory.length === 0 ? "Belum ada inventaris" : "Tidak ada barang yang cocok" }}
        </p>
        <p class="text-sm text-[#5b6660] mt-1">
          {{
            activeInventory.length === 0
              ? "Barang yang ditambahkan akan muncul di sini."
              : "Coba kata kunci lain atau hapus filter."
          }}
        </p>
      </div>

      <!-- ===================== -->
      <!-- Halaman -->
      <!-- ===================== -->
      <div
        v-if="!memuat && filteredInventory.length > 0"
        class="flex flex-wrap items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2.5 text-sm text-[#3d4943]">
          Tampilkan
          <PilihanDropdown v-model="itemsPerPage" :opsi="opsiJumlah" class="w-44" />
        </div>

        <nav
          v-if="totalPages > 1"
          aria-label="Halaman"
          class="flex items-center gap-1.5 text-sm"
        >
          <button
            type="button"
            aria-label="Halaman sebelumnya"
            :disabled="currentPage === 1"
            class="tombol-tekan w-10 h-10 rounded-xl border border-[#e2e7e4] bg-white flex items-center justify-center text-[#2f3a34] disabled:text-[#c5ccc8] disabled:cursor-not-allowed"
            @click="keHalaman(currentPage - 1)"
          >
            <ChevronLeft class="w-4 h-4" />
          </button>

          <template v-for="(n, idx) in nomorHalaman" :key="`h-${idx}-${n}`">
            <span v-if="n === '…'" class="px-1 text-[#5b6660]">…</span>
            <button
              v-else
              type="button"
              :aria-current="n === currentPage ? 'page' : undefined"
              class="tombol-tekan w-10 h-10 rounded-xl font-semibold"
              :class="
                n === currentPage
                  ? 'bg-[#123d2f] text-white'
                  : 'border border-[#e2e7e4] bg-white text-[#2f3a34]'
              "
              @click="keHalaman(n)"
            >
              {{ n }}
            </button>
          </template>

          <button
            type="button"
            aria-label="Halaman berikutnya"
            :disabled="currentPage === totalPages"
            class="tombol-tekan w-10 h-10 rounded-xl border border-[#e2e7e4] bg-white flex items-center justify-center text-[#2f3a34] disabled:text-[#c5ccc8] disabled:cursor-not-allowed"
            @click="keHalaman(currentPage + 1)"
          >
            <ChevronRight class="w-4 h-4" />
          </button>
        </nav>
      </div>

      <footer class="text-center text-[13px] text-[#5b6660] pt-4">
        © PRIMALAND 2 Inventory Management
      </footer>

    </div>
  </TataLetakAplikasi>
</template>
