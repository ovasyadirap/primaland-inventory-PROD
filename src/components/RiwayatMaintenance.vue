<script setup>
import { ref, computed, watch } from "vue";
import { supabase } from "../lib/supabase";
import {
  hariIniWIB,
  tambahBulan,
  formatTanggalSingkat,
} from "../lib/maintenance";

// =======================
// Riwayat Maintenance
// =======================
// Daftar maintenance yang pernah dikerjakan untuk satu barang,
// terbaru di atas. Hanya terbaca kalau sudah login (dijaga RLS).

const props = defineProps({
  inventoryId: { type: [Number, String], required: true },

  // Naikkan angka ini dari luar untuk memuat ulang
  // (misalnya setelah mencatat maintenance baru)
  versi: { type: Number, default: 0 },
});

const daftar = ref([]);
const memuat = ref(true);
const gagal = ref("");

const muatRiwayat = async () => {
  memuat.value = true;
  gagal.value = "";

  const { data, error } = await supabase
    .from("maintenance_riwayat")
    .select("id, tanggal, petugas, catatan, biaya")
    .eq("inventory_id", props.inventoryId)
    .order("tanggal", { ascending: false })
    .order("dicatat_pada", { ascending: false });

  memuat.value = false;

  if (error) {
    console.error("Gagal memuat riwayat maintenance:", error);
    gagal.value = "Riwayat maintenance gagal dimuat.";
    return;
  }

  daftar.value = data || [];
};

watch(
  () => [props.inventoryId, props.versi],
  muatRiwayat,
  { immediate: true }
);

const formatRupiah = (angka) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(angka) || 0);

// =======================
// Ringkasan 12 bulan terakhir
// =======================
const ringkasan = computed(() => {
  const batas = tambahBulan(hariIniWIB(), -12);

  const terbaru = daftar.value.filter((r) => r.tanggal > batas);

  return {
    kali: terbaru.length,
    biaya: terbaru.reduce(
      (total, r) => total + (Number(r.biaya) || 0),
      0
    ),
  };
});
</script>

<template>
  <div>

    <!-- Memuat -->
    <p
      v-if="memuat"
      class="text-sm text-slate-400 py-2"
    >
      Memuat riwayat...
    </p>

    <!-- Gagal -->
    <p
      v-else-if="gagal"
      class="text-sm text-red-600 py-2"
    >
      {{ gagal }}
    </p>

    <!-- Kosong -->
    <p
      v-else-if="daftar.length === 0"
      class="text-sm text-slate-500 bg-slate-50 rounded-xl px-4 py-3"
    >
      Belum ada maintenance yang dicatat untuk barang ini.
    </p>

    <!-- Daftar -->
    <template v-else>
      <ul class="divide-y divide-slate-100">
        <li
          v-for="r in daftar"
          :key="r.id"
          class="py-3 text-sm"
        >
          <div class="flex items-baseline justify-between gap-3">
            <p class="font-semibold text-slate-800">
              {{ formatTanggalSingkat(r.tanggal) }}
            </p>

            <p
              v-if="Number(r.biaya) > 0"
              class="shrink-0 font-semibold text-slate-700"
            >
              {{ formatRupiah(r.biaya) }}
            </p>
          </div>

          <p class="text-slate-500 mt-0.5 break-words">
            {{ r.petugas }}
          </p>

          <p
            v-if="r.catatan"
            class="text-slate-700 mt-1 whitespace-pre-line break-words"
          >
            {{ r.catatan }}
          </p>
        </li>
      </ul>

      <p
        class="text-sm text-slate-600 bg-white border border-slate-200 rounded-xl px-4 py-3 mt-2"
      >
        12 bulan terakhir:
        <b class="whitespace-nowrap">{{ ringkasan.kali }} kali</b><template
          v-if="ringkasan.biaya > 0"
        >,
          total <b class="whitespace-nowrap">{{ formatRupiah(ringkasan.biaya) }}</b></template>
      </p>
    </template>

  </div>
</template>
