<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { RouterLink } from "vue-router";
import { Search, CircleCheck, X } from "lucide-vue-next";
import { supabase } from "../lib/supabase";
import { bolehKelola } from "../lib/role";
import { gabungkanNilai, rapikanTeks } from "../lib/kategori";
import {
  BATAS_SEGERA,
  hariIniWIB,
  statusMaintenance,
  teksInterval,
  formatTanggal,
  urutkanJadwal,
  ringkasanJadwal,
} from "../lib/maintenance";
import PilihanDropdown from "../components/PilihanDropdown.vue";
import FormCatatMaintenance from "../components/FormCatatMaintenance.vue";
import PengingatPerangkat from "../components/PengingatPerangkat.vue";

// =======================
// Halaman Jadwal Maintenance
// =======================
// Semua barang yang punya jadwal maintenance, urut dari yang paling
// mendesak. Tim ops bisa langsung mencatat dari sini; akun direktur
// hanya melihat.

const daftarBarang = ref([]);
const memuat = ref(true);
const gagalMemuat = ref("");

const hariIni = ref(hariIniWIB());

const search = ref("");
const selectedDivisi = ref("");
const hanyaPerlu = ref(false);

// Barang yang sedang dicatat (jendela Catat Maintenance terbuka)
const barangDicatat = ref(null);

// Pesan sukses setelah mencatat
const pesanSukses = ref("");
let timerPesan = null;

const samaTeks = (a, b) =>
  rapikanTeks(a).toLowerCase() === rapikanTeks(b).toLowerCase();

// =======================
// Ambil Data
// =======================
const muatJadwal = async () => {
  memuat.value = true;
  gagalMemuat.value = "";

  const { data, error } = await supabase
    .from("inventory")
    .select(
      "id, kode, nama, divisi, lokasi, pic, status, maintenance_interval_bulan, maintenance_berikutnya"
    )
    .not("maintenance_interval_bulan", "is", null);

  memuat.value = false;
  hariIni.value = hariIniWIB();

  if (error) {
    console.error("Gagal memuat jadwal maintenance:", error);
    gagalMemuat.value = "Gagal mengambil jadwal maintenance.";
    return;
  }

  // Barang yang sudah terjual tidak perlu dirawat lagi
  daftarBarang.value = (data || []).filter(
    (barang) => barang.status !== "Terjual"
  );
};

// =======================
// Ringkasan & Saringan
// =======================
const ringkasan = computed(() =>
  ringkasanJadwal(daftarBarang.value, hariIni.value)
);

const opsiDivisi = computed(() => [
  { nilai: "", teks: "Semua Divisi" },
  ...gabungkanNilai(
    daftarBarang.value.map((barang) => barang.divisi)
  ).map((nama) => ({ nilai: nama, teks: nama })),
]);

const daftarTampil = computed(() => {
  const kataKunci = search.value.toLowerCase().trim();

  const hasil = daftarBarang.value
    .map((barang) => ({
      ...barang,
      jatuhTempo: statusMaintenance(
        barang.maintenance_berikutnya,
        hariIni.value
      ),
    }))
    .filter((barang) => {
      const cocokCari =
        !kataKunci ||
        [barang.nama, barang.kode, barang.pic, barang.lokasi].some(
          (isi) => String(isi ?? "").toLowerCase().includes(kataKunci)
        );

      const cocokDivisi =
        selectedDivisi.value === "" ||
        samaTeks(barang.divisi, selectedDivisi.value);

      const cocokPerlu =
        !hanyaPerlu.value ||
        barang.jatuhTempo?.jenis === "telat" ||
        barang.jatuhTempo?.jenis === "segera";

      return cocokCari && cocokDivisi && cocokPerlu;
    });

  return urutkanJadwal(hasil);
});

const kelasLencana = (jenis) => {
  if (jenis === "telat") return "bg-red-50 text-red-700 ring-red-200";
  if (jenis === "segera") return "bg-amber-50 text-amber-700 ring-amber-200";
  return "bg-emerald-50 text-emerald-700 ring-emerald-200";
};

// Kode lama ada yang memakai garis miring (misalnya PL2/ME/01/2024),
// jadi tautan dibuat lewat nama rute supaya tetap terbuka dengan benar
const tautanDetail = (kode) => ({
  name: "inventory-detail",
  params: { kode },
});

// =======================
// Catat Maintenance
// =======================
const bukaCatat = (barang) => {
  barangDicatat.value = barang;
};

const tutupCatat = () => {
  barangDicatat.value = null;
};

const setelahTersimpan = async ({ jadwalBerikutnya }) => {
  const nama = barangDicatat.value?.nama ?? "Barang";

  barangDicatat.value = null;

  pesanSukses.value = jadwalBerikutnya
    ? `Maintenance ${nama} tercatat. Jadwal berikutnya ${formatTanggal(jadwalBerikutnya)}.`
    : `Maintenance ${nama} tercatat.`;

  clearTimeout(timerPesan);
  timerPesan = setTimeout(() => {
    pesanSukses.value = "";
  }, 8000);

  await muatJadwal();
};

onMounted(() => {
  muatJadwal();
});

onBeforeUnmount(() => {
  clearTimeout(timerPesan);
});
</script>

<template>
  <div
    class="min-h-screen bg-gradient-to-br from-slate-50 via-slate-100 to-emerald-50 p-6"
  >

    <!-- Header -->
    <div
      class="bg-gradient-to-r from-green-700 via-emerald-600 to-teal-500 text-white rounded-3xl p-8 shadow-xl"
    >

      <RouterLink
        to="/"
        class="inline-flex items-center gap-2 bg-white/20 hover:bg-white/30 px-4 py-2 rounded-xl mb-5 transition"
      >
        ← Kembali ke Dashboard
      </RouterLink>

      <h1 class="text-3xl font-bold">
        Jadwal Maintenance
      </h1>

      <p class="text-green-100 mt-2">
        Hari ini {{ formatTanggal(hariIni) }} · urut dari yang paling mendesak
      </p>

    </div>

    <!-- Pengingat di perangkat ini -->
    <PengingatPerangkat class="mt-6" />

    <!-- Summary -->
    <div class="grid md:grid-cols-3 gap-4 mt-6">

      <div
        class="bg-white rounded-3xl shadow-md border border-slate-200 border-t-[5px] border-t-red-500 p-6"
      >
        <p class="text-sm text-slate-500 font-medium">
          Sudah Lewat Jatuh Tempo
        </p>

        <h2
          class="text-3xl font-bold mt-2"
          :class="ringkasan.telat > 0 ? 'text-red-600' : 'text-slate-800'"
        >
          {{ ringkasan.telat }}
        </h2>
      </div>

      <div
        class="bg-white rounded-3xl shadow-md border border-slate-200 border-t-[5px] border-t-amber-500 p-6"
      >
        <p class="text-sm text-slate-500 font-medium">
          Jatuh Tempo {{ BATAS_SEGERA }} Hari ke Depan
        </p>

        <h2
          class="text-3xl font-bold mt-2"
          :class="ringkasan.segera > 0 ? 'text-amber-600' : 'text-slate-800'"
        >
          {{ ringkasan.segera }}
        </h2>
      </div>

      <div
        class="bg-white rounded-3xl shadow-md border border-slate-200 border-t-[5px] border-t-emerald-500 p-6"
      >
        <p class="text-sm text-slate-500 font-medium">
          Total Barang Terjadwal
        </p>

        <h2 class="text-3xl font-bold text-slate-800 mt-2">
          {{ ringkasan.terjadwal }}
        </h2>
      </div>

    </div>

    <!-- Pesan sukses -->
    <div
      v-if="pesanSukses"
      role="status"
      class="mt-6 flex items-start gap-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl px-5 py-4"
    >
      <CircleCheck class="w-5 h-5 shrink-0 mt-0.5" />

      <p class="flex-1 font-medium">
        {{ pesanSukses }}
      </p>

      <button
        type="button"
        aria-label="Tutup pesan"
        class="shrink-0 text-emerald-600 hover:text-emerald-800"
        @click="pesanSukses = ''"
      >
        <X class="w-4 h-4" />
      </button>
    </div>

    <!-- Pencarian & saringan -->
    <div class="mt-6 flex flex-col sm:flex-row gap-3">

      <div class="relative flex-1">
        <Search
          class="w-[18px] h-[18px] absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
        />

        <input
          v-model="search"
          type="text"
          aria-label="Cari barang"
          placeholder="Cari nama, kode, PIC, atau lokasi..."
          class="kotak-isian pl-12"
        />
      </div>

      <PilihanDropdown
        v-model="selectedDivisi"
        :opsi="opsiDivisi"
        class="sm:w-52"
      />

      <button
        type="button"
        :aria-pressed="hanyaPerlu"
        class="rounded-xl border px-5 py-3 font-semibold transition whitespace-nowrap"
        :class="
          hanyaPerlu
            ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
            : 'bg-white border-slate-200 text-slate-700 shadow-sm hover:bg-slate-50'
        "
        @click="hanyaPerlu = !hanyaPerlu"
      >
        Perlu Dikerjakan
      </button>

    </div>

    <!-- Memuat -->
    <div
      v-if="memuat && daftarBarang.length === 0"
      class="bg-white rounded-3xl shadow-md p-10 text-center mt-6"
    >
      <p class="font-semibold text-slate-600">
        Memuat jadwal maintenance...
      </p>
    </div>

    <!-- Gagal -->
    <div
      v-else-if="gagalMemuat"
      class="bg-white rounded-3xl shadow-md p-10 text-center mt-6"
    >
      <p class="font-semibold text-red-600">
        {{ gagalMemuat }}
      </p>

      <button
        type="button"
        class="mt-4 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl font-semibold transition"
        @click="muatJadwal"
      >
        Coba Lagi
      </button>
    </div>

    <!-- Belum ada yang terjadwal -->
    <div
      v-else-if="daftarBarang.length === 0"
      class="bg-white rounded-3xl shadow-md p-10 text-center mt-6"
    >
      <h2 class="text-xl font-bold text-slate-700">
        Belum Ada Barang Terjadwal
      </h2>

      <p class="text-slate-500 mt-2">
        Atur jadwal lewat form Tambah atau Edit Inventaris, bagian
        "Jadwal Maintenance".
      </p>
    </div>

    <!-- Tidak ada yang cocok -->
    <div
      v-else-if="daftarTampil.length === 0"
      class="bg-white rounded-3xl shadow-md p-10 text-center mt-6"
    >
      <h2 class="text-xl font-bold text-slate-700">
        {{ hanyaPerlu ? "Tidak Ada yang Perlu Dikerjakan" : "Tidak Ditemukan" }}
      </h2>

      <p class="text-slate-500 mt-2">
        {{
          hanyaPerlu
            ? `Tidak ada maintenance yang telat atau jatuh tempo dalam ${BATAS_SEGERA} hari ke depan.`
            : "Coba kata kunci atau divisi lain."
        }}
      </p>
    </div>

    <!-- Daftar -->
    <div
      v-else
      class="bg-white rounded-3xl shadow-md border border-slate-200 mt-6 overflow-hidden"
    >
      <ul>
        <li
          v-for="barang in daftarTampil"
          :key="barang.id"
          class="px-5 py-4 border-t border-slate-100 first:border-t-0 flex flex-col md:flex-row md:items-center gap-3 md:gap-6"
        >

          <!-- Barang -->
          <div class="min-w-0 flex-1">
            <RouterLink
              :to="tautanDetail(barang.kode)"
              class="font-semibold text-slate-800 hover:text-emerald-700 transition"
            >
              {{ barang.nama }}
            </RouterLink>

            <p class="text-xs text-slate-500 mt-1 truncate">
              <span class="font-mono">{{ barang.kode }}</span>
              <template v-if="barang.divisi">
                · {{ barang.divisi }}
              </template>
              <template v-if="barang.lokasi">
                · {{ barang.lokasi }}
              </template>
            </p>
          </div>

          <!-- Interval -->
          <p class="text-sm text-slate-500 md:w-32 shrink-0">
            {{ teksInterval(barang.maintenance_interval_bulan) }}
          </p>

          <!-- Jatuh tempo -->
          <div
            class="md:w-44 shrink-0 flex md:flex-col items-center md:items-start gap-2 md:gap-1"
          >
            <p class="text-sm font-semibold text-slate-700">
              {{ formatTanggal(barang.maintenance_berikutnya) }}
            </p>

            <span
              v-if="barang.jatuhTempo"
              class="inline-flex px-2.5 py-0.5 rounded-full ring-1 text-xs font-semibold whitespace-nowrap"
              :class="kelasLencana(barang.jatuhTempo.jenis)"
            >
              {{ barang.jatuhTempo.teks }}
            </span>

            <span
              v-else
              class="inline-flex px-2.5 py-0.5 rounded-full ring-1 ring-slate-200 bg-slate-50 text-slate-600 text-xs font-semibold whitespace-nowrap"
            >
              Tanggal belum diisi
            </span>
          </div>

          <!-- Tombol -->
          <button
            v-if="bolehKelola"
            type="button"
            class="shrink-0 border border-emerald-600 text-emerald-700 bg-white hover:bg-emerald-50 px-4 py-2.5 rounded-xl text-sm font-semibold transition whitespace-nowrap"
            @click="bukaCatat(barang)"
          >
            Catat Maintenance
          </button>

        </li>
      </ul>

      <p
        class="px-5 py-3 text-sm text-slate-500 bg-slate-50 border-t border-slate-100"
      >
        Menampilkan {{ daftarTampil.length }} dari
        {{ daftarBarang.length }} barang terjadwal
      </p>
    </div>

    <p
      v-if="daftarBarang.length > 0"
      class="text-sm text-slate-500 mt-4"
    >
      Barang tanpa jadwal tidak muncul di sini. Jadwalnya diatur lewat
      form Tambah atau Edit Inventaris.
    </p>

    <!-- Footer -->
    <footer class="mt-12 text-center text-sm text-slate-400">
      © PRIMALAND 2 Inventory Management
    </footer>

    <!-- Jendela Catat Maintenance -->
    <FormCatatMaintenance
      v-if="barangDicatat"
      :barang="barangDicatat"
      @tutup="tutupCatat"
      @tersimpan="setelahTersimpan"
    />

  </div>
</template>
