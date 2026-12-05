<script setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick, useId } from "vue";
import { X, CalendarCheck } from "lucide-vue-next";
import { supabase } from "../lib/supabase";
import {
  hariIniWIB,
  tambahBulan,
  formatTanggal,
  teksInterval,
} from "../lib/maintenance";

// =======================
// Form Catat Maintenance
// =======================
// Jendela kecil untuk mencatat maintenance yang sudah dikerjakan.
// Menyimpan lewat fungsi catat_maintenance di Supabase, yang sekaligus
// memajukan tanggal maintenance berikutnya (satu paket, tidak bisa
// tersimpan setengah).

const props = defineProps({
  // { id, kode, nama, maintenance_interval_bulan }
  barang: { type: Object, required: true },
});

const emit = defineEmits(["tutup", "tersimpan"]);

const id = useId();

// Nama petugas terakhir diingat di browser ini saja,
// supaya tidak perlu diketik ulang tiap kali
const KUNCI_PETUGAS = "maintenance:petugas-terakhir";

const bacaPetugasTerakhir = () => {
  try {
    return localStorage.getItem(KUNCI_PETUGAS) || "";
  } catch {
    return "";
  }
};

const ingatPetugas = (nama) => {
  try {
    localStorage.setItem(KUNCI_PETUGAS, nama);
  } catch {
    // browser menolak penyimpanan: tidak apa-apa
  }
};

const hariIni = hariIniWIB();

const tanggal = ref(hariIni);
const petugas = ref(bacaPetugasTerakhir());
const catatan = ref("");
const biaya = ref("");

const menyimpan = ref(false);
const pesanGagal = ref("");

const kotakPetugas = ref(null);
const kotakCatatan = ref(null);

const interval = computed(
  () => Number(props.barang.maintenance_interval_bulan) || null
);

// Tanggal berikutnya yang AKAN disimpan database
const jadwalBerikutnya = computed(() =>
  interval.value && tanggal.value
    ? tambahBulan(tanggal.value, interval.value)
    : null
);

const formatRupiah = (angka) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(angka) || 0);

// =======================
// Simpan
// =======================
const simpan = async () => {
  if (menyimpan.value) return;

  pesanGagal.value = "";

  if (!tanggal.value) {
    pesanGagal.value = "Tanggal dikerjakan wajib diisi.";
    return;
  }

  if (tanggal.value > hariIni) {
    pesanGagal.value =
      "Tanggal dikerjakan tidak boleh melewati hari ini.";
    return;
  }

  const namaPetugas = petugas.value.trim();

  if (!namaPetugas) {
    pesanGagal.value = "Nama petugas wajib diisi.";
    kotakPetugas.value?.focus();
    return;
  }

  const angkaBiaya =
    biaya.value === "" || biaya.value === null
      ? null
      : Number(biaya.value);

  if (
    angkaBiaya !== null &&
    (Number.isNaN(angkaBiaya) || angkaBiaya < 0)
  ) {
    pesanGagal.value = "Biaya tidak boleh minus.";
    return;
  }

  menyimpan.value = true;

  const { data, error } = await supabase.rpc("catat_maintenance", {
    p_inventory_id: props.barang.id,
    p_tanggal: tanggal.value,
    p_petugas: namaPetugas,
    p_catatan: catatan.value.trim() || null,
    p_biaya: angkaBiaya,
  });

  menyimpan.value = false;

  if (error) {
    console.error("Gagal mencatat maintenance:", error);
    pesanGagal.value = `Gagal menyimpan: ${error.message}`;
    return;
  }

  ingatPetugas(namaPetugas);

  emit("tersimpan", {
    riwayat: data,
    jadwalBerikutnya: jadwalBerikutnya.value,
  });
};

// =======================
// Tutup dengan tombol Esc
// =======================
const saatTombol = (event) => {
  if (event.key === "Escape" && !menyimpan.value) {
    emit("tutup");
  }
};

onMounted(async () => {
  window.addEventListener("keydown", saatTombol);

  await nextTick();

  // Nama petugas sudah diingat? langsung ke kolom catatan
  (petugas.value ? kotakCatatan.value : kotakPetugas.value)?.focus();
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", saatTombol);
});
</script>

<template>
  <div
    class="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
  >
    <div
      role="dialog"
      aria-modal="true"
      :aria-labelledby="`${id}-judul`"
      class="w-full max-w-lg max-h-[92vh] overflow-auto bg-white rounded-3xl shadow-2xl"
    >

      <!-- Judul -->
      <div class="px-6 pt-6 pb-4 border-b border-slate-100 flex items-start justify-between gap-4">
        <div class="min-w-0">
          <h2
            :id="`${id}-judul`"
            class="text-xl font-bold text-slate-800"
          >
            Catat Maintenance
          </h2>

          <p class="text-sm text-slate-500 mt-1 truncate">
            {{ barang.nama }}
            <span class="font-mono text-xs text-slate-400">
              · {{ barang.kode }}
            </span>
          </p>
        </div>

        <button
          type="button"
          aria-label="Tutup"
          :disabled="menyimpan"
          class="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
          @click="emit('tutup')"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- Isian -->
      <!-- novalidate: pakai pesan sendiri (bahasa Indonesia),
           bukan gelembung peringatan bawaan browser -->
      <form
        novalidate
        class="px-6 py-5 space-y-5"
        @submit.prevent="simpan"
      >

        <div>
          <label
            :for="`${id}-tanggal`"
            class="label-isian"
          >
            Tanggal Dikerjakan
          </label>

          <input
            :id="`${id}-tanggal`"
            v-model="tanggal"
            type="date"
            :max="hariIni"
            class="kotak-isian mt-2"
          />
        </div>

        <div>
          <label
            :for="`${id}-petugas`"
            class="label-isian"
          >
            Petugas
          </label>

          <input
            :id="`${id}-petugas`"
            ref="kotakPetugas"
            v-model="petugas"
            type="text"
            autocomplete="off"
            placeholder="Nama yang mengerjakan, atau nama vendor"
            class="kotak-isian mt-2"
          />
        </div>

        <div>
          <label
            :for="`${id}-catatan`"
            class="label-isian"
          >
            Catatan Hasil
          </label>

          <textarea
            :id="`${id}-catatan`"
            ref="kotakCatatan"
            v-model="catatan"
            rows="3"
            placeholder="Contoh: filter dibersihkan, freon ditambah"
            class="kotak-isian mt-2 resize-none"
          ></textarea>
        </div>

        <div>
          <label
            :for="`${id}-biaya`"
            class="label-isian"
          >
            Biaya
          </label>

          <input
            :id="`${id}-biaya`"
            v-model="biaya"
            type="number"
            min="0"
            inputmode="numeric"
            placeholder="Contoh: 350000"
            class="kotak-isian mt-2"
          />

          <p class="text-xs text-slate-500 mt-1.5">
            <template v-if="biaya !== '' && Number(biaya) > 0">
              {{ formatRupiah(biaya) }} ·
            </template>
            Boleh dikosongkan kalau tidak ada biaya.
          </p>
        </div>

        <!-- Akibatnya ke jadwal -->
        <div
          v-if="jadwalBerikutnya"
          class="flex items-start gap-2.5 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm text-emerald-800"
        >
          <CalendarCheck class="w-4 h-4 shrink-0 mt-0.5" />

          <p>
            Setelah disimpan, jadwal berikutnya otomatis maju ke
            <b>{{ formatTanggal(jadwalBerikutnya) }}</b>
            karena barang ini dijadwalkan
            {{ teksInterval(interval).toLowerCase() }}.
          </p>
        </div>

        <div
          v-else
          class="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-600"
        >
          Barang ini tidak punya jadwal rutin, jadi yang dicatat hanya riwayatnya.
        </div>

        <!-- Gagal -->
        <p
          v-if="pesanGagal"
          role="alert"
          class="text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3"
        >
          {{ pesanGagal }}
        </p>

        <!-- Tombol -->
        <div class="flex justify-end gap-3 pt-1">
          <button
            type="button"
            :disabled="menyimpan"
            class="px-5 py-3 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition"
            @click="emit('tutup')"
          >
            Batal
          </button>

          <button
            type="submit"
            :disabled="menyimpan"
            class="bg-green-700 hover:bg-green-800 disabled:bg-slate-400 text-white px-6 py-3 rounded-xl font-semibold transition"
          >
            {{ menyimpan ? "Menyimpan..." : "Simpan" }}
          </button>
        </div>

      </form>
    </div>
  </div>
</template>
