<script setup>
import { computed, useId } from "vue";
import {
  PILIHAN_INTERVAL,
  hariIniWIB,
  tambahBulan,
  statusMaintenance,
  formatTanggal,
} from "../lib/maintenance";

// =======================
// Isian Jadwal Maintenance
// =======================
// Bagian "Jadwal Maintenance" di form Tambah & Edit Inventaris.
//
// Contoh:
//   <IsianJadwalMaintenance
//     v-model:interval="form.maintenanceInterval"
//     v-model:berikutnya="form.maintenanceBerikutnya"
//   />
//
//   interval   -> angka bulan (1, 3, 6, 12) atau null = tidak dijadwalkan
//   berikutnya -> "YYYY-MM-DD" atau "" (kosong)

const interval = defineModel("interval", { default: null });
const berikutnya = defineModel("berikutnya", { default: "" });

const id = useId();

// Kalau data lama punya interval di luar pilihan standar
// (misalnya 2 bulan), tetap ditampilkan supaya tidak hilang
const pilihan = computed(() => {
  const daftar = [...PILIHAN_INTERVAL];
  const sekarang = Number(interval.value);

  if (sekarang && !daftar.includes(sekarang)) {
    daftar.push(sekarang);
    daftar.sort((a, b) => a - b);
  }

  return daftar;
});

const terjadwal = computed(() => !!interval.value);

const gantiInterval = (event) => {
  const nilai = event.target.value;
  const baru = nilai === "" ? null : Number(nilai);

  interval.value = baru;

  if (!baru) {
    // Tidak dijadwalkan: tanggal ikut dikosongkan
    berikutnya.value = "";
    return;
  }

  // Baru dijadwalkan dan tanggal masih kosong:
  // isi otomatis dari hari ini + interval
  if (!berikutnya.value) {
    berikutnya.value = tambahBulan(hariIniWIB(), baru);
  }
};

const status = computed(() =>
  terjadwal.value ? statusMaintenance(berikutnya.value) : null
);

const warnaStatus = computed(() => {
  if (status.value?.jenis === "telat") return "text-red-700";
  if (status.value?.jenis === "segera") return "text-amber-700";
  return "text-emerald-800";
});
</script>

<template>
  <div class="border border-emerald-200 bg-emerald-50/60 rounded-2xl px-5 py-5">

    <h3 class="text-base font-bold text-emerald-900">
      Jadwal Maintenance
    </h3>

    <p class="text-sm text-emerald-700 mt-1 mb-4">
      Boleh dilewati kalau barang ini tidak perlu maintenance rutin.
    </p>

    <div class="grid sm:grid-cols-2 gap-4">

      <div>
        <label
          :for="`${id}-interval`"
          class="label-isian"
        >
          Diulang Tiap
        </label>

        <select
          :id="`${id}-interval`"
          :value="interval ?? ''"
          class="kotak-isian mt-2"
          @change="gantiInterval"
        >
          <option value="">
            Tidak dijadwalkan
          </option>

          <option
            v-for="bulan in pilihan"
            :key="bulan"
            :value="bulan"
          >
            {{ bulan }} bulan
          </option>
        </select>
      </div>

      <div>
        <label
          :for="`${id}-berikutnya`"
          class="label-isian"
          :class="!terjadwal && 'opacity-50'"
        >
          Maintenance Berikutnya
        </label>

        <input
          :id="`${id}-berikutnya`"
          v-model="berikutnya"
          type="date"
          :disabled="!terjadwal"
          class="kotak-isian mt-2 disabled:bg-slate-100 disabled:text-slate-400"
        />
      </div>

    </div>

    <!-- Keterangan -->
    <div
      v-if="terjadwal"
      class="text-sm bg-emerald-100/70 rounded-xl px-4 py-3 mt-4 leading-relaxed"
      :class="warnaStatus"
    >
      <p v-if="status">
        Jatuh tempo <b>{{ formatTanggal(berikutnya) }}</b>
        ({{ status.teks.toLowerCase() }}).
      </p>

      <p
        v-else
        class="text-red-700 font-medium"
      >
        Isi tanggal maintenance berikutnya.
      </p>

      <p class="text-emerald-800 mt-1">
        Tanggal ini maju sendiri tiap kali maintenance dicatat selesai,
        jadi tidak perlu diubah manual.
      </p>
    </div>

  </div>
</template>
