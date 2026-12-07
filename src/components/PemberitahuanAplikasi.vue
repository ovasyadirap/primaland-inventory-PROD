<script setup>
import { ref, watch, nextTick, useId } from "vue";
import { RouterLink } from "vue-router";
import {
  CircleCheck,
  CircleAlert,
  Info,
  X,
  Trash2,
  CircleHelp,
} from "lucide-vue-next";
import { keadaan, tutupPesan } from "../lib/pemberitahuan";

// =======================
// Pemberitahuan Aplikasi
// =======================
// Dipasang sekali di App.vue. Isinya:
// 1. Pesan singkat di pojok (berhasil / gagal / info)
// 2. Jendela konfirmasi (pengganti confirm())

const ikonPesan = { sukses: CircleCheck, galat: CircleAlert, info: Info };

const gayaPesan = {
  sukses: "text-[#2f9e62]",
  galat: "text-[#dc2626]",
  info: "text-[#2f6fe0]",
};

// =======================
// Jendela Konfirmasi
// =======================
const idJudul = useId();
const idIsi = useId();

const panel = ref(null);
const tombolBatal = ref(null);
let fokusSebelumnya = null;

watch(
  () => keadaan.dialog,
  async (dialog, lama) => {
    if (dialog && !lama) {
      fokusSebelumnya = document.activeElement;
      await nextTick();
      // Fokus awal di "Batal": tekan Enter tanpa sengaja tidak menghapus apa-apa
      tombolBatal.value?.focus();
    }

    if (!dialog && lama) {
      fokusSebelumnya?.focus?.();
      fokusSebelumnya = null;
    }
  }
);

const jawab = (hasil) => keadaan.dialog?.jawab(hasil);

// Esc = batal; Tab berputar di dalam jendela saja
const saatTombol = (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    jawab(false);
    return;
  }

  if (event.key !== "Tab") return;

  const tombol = [...panel.value.querySelectorAll("button")];
  const pertama = tombol[0];
  const terakhir = tombol.at(-1);

  if (event.shiftKey && document.activeElement === pertama) {
    event.preventDefault();
    terakhir.focus();
  } else if (!event.shiftKey && document.activeElement === terakhir) {
    event.preventDefault();
    pertama.focus();
  }
};
</script>

<template>
  <div class="font-geist">

    <!-- ===================== -->
    <!-- Pesan singkat -->
    <!-- ===================== -->
    <div
      aria-live="polite"
      class="fixed z-[60] top-3 inset-x-3 sm:inset-x-auto sm:top-5 sm:right-5 sm:w-[380px] flex flex-col gap-2.5 pointer-events-none"
    >
      <TransitionGroup name="pesan">
        <div
          v-for="p in keadaan.pesan"
          :key="p.id"
          :role="p.jenis === 'galat' ? 'alert' : 'status'"
          class="pointer-events-auto bg-white border border-[#e2e7e4] rounded-2xl shadow-[0_14px_34px_rgb(18_61_47/0.16)] pl-4 pr-2 py-3 flex items-start gap-3"
        >
          <component
            :is="ikonPesan[p.jenis] || Info"
            class="w-5 h-5 mt-0.5 shrink-0"
            :class="gayaPesan[p.jenis]"
            aria-hidden="true"
          />

          <div class="flex-1 min-w-0 py-px">
            <p class="text-sm font-semibold text-[#15201b]">
              {{ p.judul }}
            </p>

            <p
              v-if="p.isi"
              class="text-[13px] text-[#5b6660] mt-0.5 whitespace-pre-line break-words"
            >
              {{ p.isi }}
            </p>

            <RouterLink
              v-if="p.aksi"
              :to="p.aksi.ke"
              class="inline-block text-[13px] font-semibold text-[#123d2f] underline underline-offset-2 mt-1.5"
              @click="tutupPesan(p.id)"
            >
              {{ p.aksi.teks }}
            </RouterLink>
          </div>

          <button
            type="button"
            aria-label="Tutup pesan"
            class="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-[#8a968f] hover:bg-[#eef2ef] hover:text-[#3d4943] transition"
            @click="tutupPesan(p.id)"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
      </TransitionGroup>
    </div>

    <!-- ===================== -->
    <!-- Jendela konfirmasi -->
    <!-- ===================== -->
    <Transition name="dialog">
      <div
        v-if="keadaan.dialog"
        class="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-3 sm:p-6"
        @keydown="saatTombol"
      >
        <div
          class="latar-dialog absolute inset-0 bg-[#0b1f17]/45 backdrop-blur-[2px]"
          @click="jawab(false)"
        ></div>

        <div
          ref="panel"
          role="alertdialog"
          aria-modal="true"
          :aria-labelledby="idJudul"
          :aria-describedby="keadaan.dialog.isi ? idIsi : undefined"
          class="panel-dialog relative w-full max-w-[420px] bg-white rounded-[22px] shadow-[0_24px_60px_rgb(11_31_23/0.3)] p-6"
        >
          <span
            class="w-11 h-11 rounded-2xl flex items-center justify-center"
            :class="keadaan.dialog.bahaya ? 'bg-[#fdeceb] text-[#b42318]' : 'bg-[#e5f3eb] text-[#1d6a43]'"
          >
            <Trash2 v-if="keadaan.dialog.bahaya" class="w-5 h-5" />
            <CircleHelp v-else class="w-5 h-5" />
          </span>

          <h2 :id="idJudul" class="text-lg font-bold text-[#15201b] mt-4">
            {{ keadaan.dialog.judul }}
          </h2>

          <p
            v-if="keadaan.dialog.isi"
            :id="idIsi"
            class="text-sm text-[#5b6660] mt-1.5 whitespace-pre-line"
          >
            {{ keadaan.dialog.isi }}
          </p>

          <div class="grid grid-cols-2 gap-2.5 mt-6">
            <button
              ref="tombolBatal"
              type="button"
              class="tombol-tekan py-3 rounded-xl border border-[#d5ddd8] bg-white text-[#2f3a34] font-semibold"
              @click="jawab(false)"
            >
              {{ keadaan.dialog.tidak }}
            </button>

            <button
              type="button"
              class="tombol-tekan py-3 rounded-xl text-white font-semibold"
              :class="keadaan.dialog.bahaya ? 'bg-[#b42318]' : 'bg-[#123d2f]'"
              @click="jawab(true)"
            >
              {{ keadaan.dialog.ya }}
            </button>
          </div>
        </div>
      </div>
    </Transition>

  </div>
</template>

<style scoped>
/* Pesan meluncur masuk dari kanan, keluar memudar */
.pesan-enter-active,
.pesan-leave-active {
  transition: opacity 0.25s ease, transform 0.25s cubic-bezier(0.2, 0.7, 0.2, 1);
}
.pesan-enter-from {
  opacity: 0;
  transform: translateX(24px);
}
.pesan-leave-to {
  opacity: 0;
  transform: scale(0.96);
}
.pesan-move {
  transition: transform 0.25s ease;
}

/* Jendela: latar memudar, panel naik sedikit */
.dialog-enter-active,
.dialog-leave-active {
  transition: opacity 0.2s ease;
}
.dialog-enter-active .panel-dialog,
.dialog-leave-active .panel-dialog {
  transition: transform 0.25s cubic-bezier(0.2, 0.7, 0.2, 1);
}
.dialog-enter-from,
.dialog-leave-to {
  opacity: 0;
}
.dialog-enter-from .panel-dialog,
.dialog-leave-to .panel-dialog {
  transform: translateY(16px) scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .pesan-enter-active,
  .pesan-leave-active,
  .pesan-move,
  .dialog-enter-active,
  .dialog-leave-active,
  .dialog-enter-active .panel-dialog,
  .dialog-leave-active .panel-dialog {
    transition: none;
  }
}
</style>
