<script setup>
import { ref, computed, onMounted, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { Package, Wrench, Tag, LogOut, Menu, X } from "lucide-vue-next";
import { supabase } from "../lib/supabase";
import { bolehKelola, isViewer } from "../lib/role";
import { hariIniWIB, ringkasanJadwal } from "../lib/maintenance";

// =======================
// Tata Letak Aplikasi
// =======================
// Kerangka halaman yang butuh login: menu samping hijau di kiri
// (di HP jadi bar atas dengan tombol menu), isi halaman di kanan.
//
// Pemakaian:
//   <TataLetakAplikasi>
//     ...isi halaman...
//   </TataLetakAplikasi>

const route = useRoute();
const router = useRouter();

const menuTerbuka = ref(false);

// Tutup menu HP setiap pindah halaman
watch(
  () => route.fullPath,
  () => {
    menuTerbuka.value = false;
  }
);

const menu = [
  { ke: "/", teks: "Inventaris", ikon: Package },
  { ke: "/maintenance", teks: "Maintenance", ikon: Wrench },
  { ke: "/sold-inventory", teks: "Barang Terjual", ikon: Tag },
];

// Halaman turunan Inventaris (Tambah, Edit, Detail, QR) ikut menyalakan
// menu Inventaris, tapi hanya halaman daftarnya yang "halaman ini"
const TURUNAN_INVENTARIS = ["/add-inventory", "/edit-inventory/", "/inventory/", "/qr/"];

const sedangDiBuka = (ke) =>
  ke === "/"
    ? route.path === "/" || TURUNAN_INVENTARIS.some((awal) => route.path.startsWith(awal))
    : route.path.startsWith(ke);

const halamanIni = (ke) => (ke === "/" ? route.path === "/" : route.path.startsWith(ke));

// =======================
// Angka di menu Maintenance
// =======================
// Telat -> merah. Kalau tidak ada yang telat: yang jatuh tempo
// 7 hari ke depan -> mint. Tidak ada -> angka disembunyikan.
const jadwal = ref([]);

const muatJadwal = async () => {
  const { data, error } = await supabase
    .from("inventory")
    .select("status, maintenance_berikutnya")
    .not("maintenance_interval_bulan", "is", null);

  if (error) {
    console.error("Gagal memuat angka maintenance:", error);
    return;
  }

  jadwal.value = (data || []).filter((b) => b.status !== "Terjual");
};

const lencana = computed(() => {
  const { telat, segera } = ringkasanJadwal(jadwal.value, hariIniWIB());

  if (telat > 0) {
    return {
      jumlah: telat,
      kelas: "bg-red-500 text-white",
      judul: `${telat} maintenance telat`,
    };
  }

  if (segera > 0) {
    return {
      jumlah: segera,
      kelas: "bg-[#8be0b5] text-[#0b3323]",
      judul: `${segera} maintenance jatuh tempo 7 hari ke depan`,
    };
  }

  return null;
});

// =======================
// Akun
// =======================
const akun = computed(() => {
  if (isViewer.value) {
    return { inisial: "DIR", nama: "Direktur", ket: "Mode lihat saja" };
  }

  if (bolehKelola.value) {
    return { inisial: "OPS", nama: "Tim Operasional", ket: "Bisa tambah & edit" };
  }

  return null;
});

const keluar = async () => {
  await supabase.auth.signOut();
  router.push("/login");
};

onMounted(() => {
  muatJadwal();
});
</script>

<template>
  <div class="font-geist min-h-screen bg-[#f4f6f5] text-[#15201b] lg:flex">

    <!-- ===================== -->
    <!-- Menu samping -->
    <!-- ===================== -->
    <aside
      class="bg-[#123d2f] text-[#eef4ef] lg:w-[272px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen flex flex-col z-30"
    >
      <div class="flex items-center justify-between gap-3 px-4 py-3 lg:px-6 lg:pt-7 lg:pb-6">
        <RouterLink
          to="/"
          class="flex items-center gap-3 text-white"
        >
          <span
            class="w-10 h-10 rounded-xl bg-[#8be0b5] text-[#0b3323] flex items-center justify-center font-bold"
          >
            P2
          </span>

          <span>
            <span class="block font-bold text-[17px] leading-tight tracking-tight">
              Primaland 2
            </span>
            <span class="block text-xs text-[#a3c2b2]">
              Inventaris kantor
            </span>
          </span>
        </RouterLink>

        <!-- Tombol menu (HP) -->
        <button
          type="button"
          class="lg:hidden w-11 h-11 rounded-xl flex items-center justify-center text-white hover:bg-white/10 transition"
          :aria-label="menuTerbuka ? 'Tutup menu' : 'Buka menu'"
          :aria-expanded="menuTerbuka"
          aria-controls="menu-utama"
          @click="menuTerbuka = !menuTerbuka"
        >
          <X v-if="menuTerbuka" class="w-6 h-6" />
          <Menu v-else class="w-6 h-6" />
        </button>
      </div>

      <nav
        id="menu-utama"
        aria-label="Menu utama"
        class="flex-col gap-1 px-3 pb-3 lg:flex lg:pb-0"
        :class="menuTerbuka ? 'flex' : 'hidden'"
      >
        <RouterLink
          v-for="m in menu"
          :key="m.ke"
          :to="m.ke"
          :aria-current="halamanIni(m.ke) ? 'page' : undefined"
          class="menu-samping flex items-center gap-3 px-3.5 py-3 rounded-xl text-[15px] transition-colors"
          :class="
            sedangDiBuka(m.ke)
              ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#8be0b5]'
              : 'text-[#d6e4da] font-medium hover:bg-white/8'
          "
        >
          <component :is="m.ikon" class="w-[19px] h-[19px] shrink-0" />

          <span class="flex-1">{{ m.teks }}</span>

          <span
            v-if="m.ke === '/maintenance' && lencana"
            :title="lencana.judul"
            class="text-xs font-bold min-w-6 h-[22px] px-1.5 rounded-full inline-flex items-center justify-center"
            :class="lencana.kelas"
          >
            {{ lencana.jumlah }}
          </span>
        </RouterLink>
      </nav>

      <!-- Akun -->
      <div
        v-if="akun"
        class="mt-auto items-center gap-3 px-5 py-4 border-t border-white/10 lg:flex lg:pb-6"
        :class="menuTerbuka ? 'flex' : 'hidden'"
      >
        <span
          class="w-9 h-9 rounded-full bg-[#eef4ef] text-[#123d2f] flex items-center justify-center text-[11px] font-bold shrink-0"
        >
          {{ akun.inisial }}
        </span>

        <span class="flex-1 min-w-0">
          <span class="block text-sm font-semibold truncate">{{ akun.nama }}</span>
          <span class="block text-xs text-[#a3c2b2] truncate">{{ akun.ket }}</span>
        </span>

        <button
          type="button"
          aria-label="Keluar"
          title="Keluar"
          class="w-11 h-11 rounded-xl flex items-center justify-center text-[#d6e4da] hover:bg-white/10 hover:text-white transition"
          @click="keluar"
        >
          <LogOut class="w-[18px] h-[18px]" />
        </button>
      </div>
    </aside>

    <!-- ===================== -->
    <!-- Isi halaman -->
    <!-- ===================== -->
    <main class="flex-1 min-w-0">
      <slot />
    </main>

  </div>
</template>
