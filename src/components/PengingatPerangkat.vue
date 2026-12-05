<script setup>
import { ref, computed, onMounted } from "vue";
import { Bell, BellOff, BellRing, Smartphone } from "lucide-vue-next";
import {
  siapkanPengingat,
  aktifkanPengingat,
  matikanPengingat,
  kirimTes,
} from "../lib/pengingat";

// =======================
// Pengingat di Perangkat Ini
// =======================
// Kartu kecil di halaman Maintenance untuk menyalakan / mematikan
// notifikasi pengingat di browser yang sedang dipakai.

// "memeriksa" | "tidak-didukung" | "perlu-layar-utama" | "ditolak" | "mati" | "aktif"
const keadaan = ref("memeriksa");
const sibuk = ref("");
const pesan = ref({ jenis: "", teks: "" });

const JADWAL = "Senin–Sabtu jam 07.30 WIB";

const kelasKartu = computed(() => {
  if (keadaan.value === "aktif") return "border-emerald-200 bg-emerald-50/70";
  if (keadaan.value === "ditolak") return "border-red-200 bg-red-50/60";
  if (keadaan.value === "perlu-layar-utama") return "border-amber-200 bg-amber-50/70";
  return "border-slate-200 bg-white";
});

const tampilkan = (jenis, teks) => {
  pesan.value = { jenis, teks };
};

const jalankan = async (nama, aksi) => {
  if (sibuk.value) return;

  sibuk.value = nama;
  tampilkan("", "");

  try {
    await aksi();
  } catch (e) {
    console.error(e);
    tampilkan("galat", e?.message || "Terjadi kesalahan. Coba lagi.");
  } finally {
    sibuk.value = "";
  }
};

const aktifkan = () =>
  jalankan("aktifkan", async () => {
    const hasil = await aktifkanPengingat();
    keadaan.value = hasil.keadaan;

    if (hasil.keadaan === "aktif") {
      tampilkan("sukses", "Pengingat aktif. Tekan Kirim Tes untuk memastikan notifikasinya muncul.");
    } else if (hasil.keadaan === "mati") {
      tampilkan("galat", "Izin notifikasi belum diberikan. Tekan Aktifkan lagi lalu pilih Izinkan.");
    }
  });

const matikan = () =>
  jalankan("matikan", async () => {
    keadaan.value = (await matikanPengingat()).keadaan;
    tampilkan("sukses", "Pengingat dimatikan di perangkat ini.");
  });

const tes = () =>
  jalankan("tes", async () => {
    await kirimTes();
    tampilkan("sukses", "Notifikasi tes terkirim. Seharusnya muncul dalam beberapa detik.");
  });

onMounted(async () => {
  try {
    keadaan.value = (await siapkanPengingat()).keadaan;
  } catch (e) {
    console.error(e);
    keadaan.value = "tidak-didukung";
  }
});
</script>

<template>
  <div
    class="rounded-3xl border shadow-sm px-5 py-4 transition"
    :class="kelasKartu"
  >
    <div class="flex flex-col md:flex-row md:items-center gap-4">

      <!-- Ikon + keterangan -->
      <div class="flex items-start gap-3 flex-1 min-w-0">
        <span
          class="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
          :class="
            keadaan === 'aktif'
              ? 'bg-emerald-600 text-white'
              : keadaan === 'ditolak'
                ? 'bg-red-100 text-red-600'
                : keadaan === 'perlu-layar-utama'
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-slate-100 text-slate-500'
          "
        >
          <BellRing v-if="keadaan === 'aktif'" class="w-5 h-5" />
          <BellOff v-else-if="keadaan === 'ditolak' || keadaan === 'tidak-didukung'" class="w-5 h-5" />
          <Smartphone v-else-if="keadaan === 'perlu-layar-utama'" class="w-5 h-5" />
          <Bell v-else class="w-5 h-5" />
        </span>

        <div class="min-w-0">
          <p class="font-semibold text-slate-800">
            <template v-if="keadaan === 'memeriksa'">Memeriksa pengingat...</template>
            <template v-else-if="keadaan === 'aktif'">Pengingat aktif di perangkat ini</template>
            <template v-else-if="keadaan === 'mati'">Pengingat di perangkat ini: mati</template>
            <template v-else-if="keadaan === 'ditolak'">Notifikasi diblokir di browser ini</template>
            <template v-else-if="keadaan === 'perlu-layar-utama'">Di iPhone, pasang ke Layar Utama dulu</template>
            <template v-else>Browser ini belum bisa menerima pengingat</template>
          </p>

          <p
            v-if="keadaan === 'aktif' || keadaan === 'mati'"
            class="text-sm text-slate-600 mt-0.5"
          >
            Rangkuman barang yang telat atau jatuh tempo 7 hari ke depan,
            {{ JADWAL }}. Hari tanpa jadwal tidak dikirimi apa-apa.
          </p>

          <p
            v-else-if="keadaan === 'ditolak'"
            class="text-sm text-red-700 mt-0.5"
          >
            Ketuk ikon di sebelah kiri alamat situs → Izin / Notifikasi →
            Izinkan, lalu muat ulang halaman ini.
          </p>

          <ol
            v-else-if="keadaan === 'perlu-layar-utama'"
            class="text-sm text-amber-900 mt-1 list-decimal pl-5 space-y-0.5"
          >
            <li>Buka halaman ini di <b>Safari</b>, ketuk tombol <b>Bagikan</b>.</li>
            <li>Pilih <b>Tambah ke Layar Utama</b>.</li>
            <li>Buka aplikasi dari ikon <b>Inventaris P2</b>, login, lalu kembali ke halaman ini dan ketuk Aktifkan.</li>
          </ol>

          <p
            v-else-if="keadaan === 'tidak-didukung'"
            class="text-sm text-slate-600 mt-0.5"
          >
            Pakai Chrome (Android atau komputer), Edge, Firefox, atau Safari di Mac.
          </p>
        </div>
      </div>

      <!-- Tombol -->
      <div
        v-if="keadaan === 'mati' || keadaan === 'aktif'"
        class="flex gap-2 shrink-0"
      >
        <button
          v-if="keadaan === 'mati'"
          type="button"
          :disabled="!!sibuk"
          class="w-full md:w-auto bg-green-700 hover:bg-green-800 disabled:bg-slate-400 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition"
          @click="aktifkan"
        >
          {{ sibuk === "aktifkan" ? "Mengaktifkan..." : "Aktifkan Pengingat" }}
        </button>

        <template v-else>
          <button
            type="button"
            :disabled="!!sibuk"
            class="flex-1 md:flex-none bg-white border border-emerald-600 text-emerald-700 hover:bg-emerald-50 disabled:opacity-60 px-4 py-2.5 rounded-xl text-sm font-semibold transition"
            @click="tes"
          >
            {{ sibuk === "tes" ? "Mengirim..." : "Kirim Tes" }}
          </button>

          <button
            type="button"
            :disabled="!!sibuk"
            class="flex-1 md:flex-none bg-white border border-slate-300 text-slate-600 hover:bg-slate-50 disabled:opacity-60 px-4 py-2.5 rounded-xl text-sm font-semibold transition"
            @click="matikan"
          >
            {{ sibuk === "matikan" ? "Mematikan..." : "Matikan" }}
          </button>
        </template>
      </div>
    </div>

    <!-- Pesan -->
    <p
      v-if="pesan.teks"
      :role="pesan.jenis === 'galat' ? 'alert' : 'status'"
      class="text-sm font-medium mt-3 rounded-xl px-3 py-2"
      :class="
        pesan.jenis === 'galat'
          ? 'text-red-700 bg-red-50 border border-red-200'
          : 'text-emerald-800 bg-white/70 border border-emerald-200'
      "
    >
      {{ pesan.teks }}
    </p>
  </div>
</template>
