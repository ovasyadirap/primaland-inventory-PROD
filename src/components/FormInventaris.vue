<script setup>
import { computed } from "vue";
import {
  Tag,
  Wallet,
  ListChecks,
  Wrench,
  ImagePlus,
  CircleAlert,
  ReceiptText,
} from "lucide-vue-next";
import PilihanKategori from "./PilihanKategori.vue";
import IsianJadwalMaintenance from "./IsianJadwalMaintenance.vue";
import { hitungNilaiSekarang } from "../lib/penyusutan";
import { rupiahLengkap, ikonBarang } from "../lib/tampilan";

// =======================
// Form Inventaris
// =======================
// Tampilan form yang dipakai halaman Tambah dan Edit.
// Logika simpan tetap di masing-masing halaman; komponen ini hanya
// menampilkan isian, galat per isian, foto, dan ringkasan nilai.
//
// Tombol simpan/batal diisi halaman lewat slot "tombol".

const form = defineModel("form", { type: Object, required: true });

const props = defineProps({
  // "tambah" | "edit"
  mode: { type: String, default: "tambah" },
  daftarDivisi: { type: Array, default: () => [] },

  // { kode: "pesan", nama: "pesan", ... }
  galat: { type: Object, default: () => ({}) },

  nilaiResidu: { type: Number, default: 0 },
  persentaseResiduAktif: { type: Number, default: 0 },

  // Foto yang tampil (foto lama atau pratinjau foto baru)
  fotoPratinjau: { type: String, default: "" },
  // Nama file foto baru yang dipilih (kosong kalau belum)
  namaFotoBaru: { type: String, default: "" },
});

const emit = defineEmits(["pilih-foto", "batal-foto", "ubah-masa-manfaat"]);

const opsiStatus = computed(() => {
  const daftar = ["Aktif", "Maintenance", "Rusak", "Hilang"];
  return props.mode === "edit" ? [...daftar, "Terjual"] : daftar;
});

const titikStatus = {
  Aktif: "bg-[#2f9e62]",
  Maintenance: "bg-[#2f6fe0]",
  Rusak: "bg-[#dc2626]",
  Hilang: "bg-[#8a968f]",
  Terjual: "bg-[#8be0b5]",
};

const opsiResidu = [
  { nilai: 5, teks: "5%" },
  { nilai: 10, teks: "10%" },
  { nilai: 20, teks: "20%" },
  { nilai: "custom", teks: "Lainnya" },
];

// =======================
// Ringkasan Nilai
// =======================
const harga = computed(() => Number(form.value.harga) || 0);
const masa = computed(() => Number(form.value.masaManfaat) || 0);

const penyusutanPerTahun = computed(() =>
  masa.value > 0 && harga.value > 0
    ? Math.round((harga.value - props.nilaiResidu) / masa.value)
    : null
);

const nilaiBukuSekarang = computed(() =>
  harga.value > 0 && form.value.tanggal && masa.value > 0
    ? hitungNilaiSekarang(harga.value, form.value.tanggal, masa.value, props.nilaiResidu)
    : null
);

// =======================
// Foto
// =======================
const saatPilihFoto = (event) => {
  const file = event.target.files?.[0];
  if (file) emit("pilih-foto", file);

  // Dikosongkan supaya memilih file yang sama lagi tetap terbaca
  event.target.value = "";
};

const ikonKosong = computed(() => ikonBarang(form.value.nama));
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px] items-start">

      <!-- ===================== -->
      <!-- Kolom isian -->
      <!-- ===================== -->
      <div class="flex flex-col gap-5 min-w-0">

        <!-- Identitas -->
        <section class="bagian-form" aria-labelledby="judul-identitas">
          <header class="kepala-bagian">
            <span class="ikon-bagian"><Tag class="w-[18px] h-[18px]" /></span>
            <div>
              <h2 id="judul-identitas" class="judul-bagian">Identitas barang</h2>
              <p class="ket-bagian">Kode, nama, dan siapa yang memegang barang ini.</p>
            </div>
          </header>

          <div class="grid sm:grid-cols-2 gap-x-4 gap-y-5">
            <div id="isian-kode" :class="{ 'ada-galat': galat.kode }">
              <label for="f-kode" class="label-isian">
                Kode barang <span class="text-[#b42318]" aria-hidden="true">*</span>
              </label>
              <input
                id="f-kode"
                v-model="form.kode"
                type="text"
                placeholder="PL2-PROYEK-001-2026"
                autocomplete="off"
                spellcheck="false"
                :aria-invalid="!!galat.kode"
                aria-describedby="ket-kode"
                class="kotak-isian mt-2 font-angka tracking-normal uppercase placeholder:normal-case"
              />
              <p v-if="galat.kode" id="ket-kode" class="pesan-galat">
                <CircleAlert class="w-4 h-4 shrink-0 mt-px" /> {{ galat.kode }}
              </p>
              <p v-else id="ket-kode" class="ket-isian">
                {{
                  mode === "edit"
                    ? "Boleh dikoreksi, tapi tidak boleh sama dengan kode barang lain."
                    : "Tidak boleh sama dengan kode barang yang sudah ada."
                }}
              </p>
            </div>

            <div id="isian-nama" :class="{ 'ada-galat': galat.nama }">
              <label for="f-nama" class="label-isian">
                Nama barang <span class="text-[#b42318]" aria-hidden="true">*</span>
              </label>
              <input
                id="f-nama"
                v-model="form.nama"
                type="text"
                placeholder="Laptop ASUS"
                :aria-invalid="!!galat.nama"
                class="kotak-isian mt-2"
              />
              <p v-if="galat.nama" class="pesan-galat">
                <CircleAlert class="w-4 h-4 shrink-0 mt-px" /> {{ galat.nama }}
              </p>
            </div>

            <div id="isian-divisi" :class="{ 'ada-galat': galat.divisi }">
              <span class="label-isian">
                Divisi <span class="text-[#b42318]" aria-hidden="true">*</span>
              </span>
              <PilihanKategori
                v-model="form.divisi"
                :opsi="daftarDivisi"
                label="divisi"
              />
              <p v-if="galat.divisi" class="pesan-galat">
                <CircleAlert class="w-4 h-4 shrink-0 mt-px" /> {{ galat.divisi }}
              </p>
            </div>

            <div>
              <label for="f-pic" class="label-isian">PIC</label>
              <input
                id="f-pic"
                v-model="form.pic"
                type="text"
                placeholder="Nama PIC"
                class="kotak-isian mt-2"
              />
            </div>

            <div>
              <label for="f-lokasi" class="label-isian">Lokasi</label>
              <input
                id="f-lokasi"
                v-model="form.lokasi"
                type="text"
                placeholder="Contoh: Gudang A"
                class="kotak-isian mt-2"
              />
            </div>

            <!-- Status -->
            <fieldset class="sm:col-span-2">
              <legend class="label-isian">Status</legend>

              <div class="flex flex-wrap gap-2 mt-2">
                <label
                  v-for="s in opsiStatus"
                  :key="s"
                  class="pil-pilihan"
                >
                  <input
                    v-model="form.status"
                    type="radio"
                    name="status"
                    :value="s"
                    class="sr-only"
                  />
                  <span class="w-2 h-2 rounded-full" :class="titikStatus[s]"></span>
                  {{ s }}
                </label>
              </div>
            </fieldset>

            <!-- Data penjualan (hanya saat Edit & status Terjual) -->
            <div
              v-if="mode === 'edit' && form.status === 'Terjual'"
              class="sm:col-span-2 grid sm:grid-cols-2 gap-x-4 gap-y-5 bg-[#f4f6f5] border border-[#e2e7e4] rounded-2xl p-4"
            >
              <p class="sm:col-span-2 flex items-center gap-2 text-sm font-semibold text-[#15201b]">
                <ReceiptText class="w-4 h-4 text-[#5b6660]" />
                Data penjualan
              </p>

              <div id="isian-tanggalPenjualan" :class="{ 'ada-galat': galat.tanggalPenjualan }">
                <label for="f-tgl-jual" class="label-isian">
                  Tanggal penjualan <span class="text-[#b42318]" aria-hidden="true">*</span>
                </label>
                <input
                  id="f-tgl-jual"
                  v-model="form.tanggalPenjualan"
                  type="date"
                  :aria-invalid="!!galat.tanggalPenjualan"
                  class="kotak-isian mt-2"
                />
                <p v-if="galat.tanggalPenjualan" class="pesan-galat">
                  <CircleAlert class="w-4 h-4 shrink-0 mt-px" /> {{ galat.tanggalPenjualan }}
                </p>
                <p v-else class="ket-isian">Tanggal aset resmi terjual.</p>
              </div>

              <div id="isian-hargaJual" :class="{ 'ada-galat': galat.hargaJual }">
                <label for="f-harga-jual" class="label-isian">
                  Harga jual <span class="text-[#b42318]" aria-hidden="true">*</span>
                </label>
                <div class="relative mt-2">
                  <span class="awalan-isian">Rp</span>
                  <input
                    id="f-harga-jual"
                    v-model="form.hargaJual"
                    type="number"
                    min="0"
                    inputmode="numeric"
                    placeholder="150000000"
                    :aria-invalid="!!galat.hargaJual"
                    class="kotak-isian pl-11"
                  />
                </div>
                <p v-if="galat.hargaJual" class="pesan-galat">
                  <CircleAlert class="w-4 h-4 shrink-0 mt-px" /> {{ galat.hargaJual }}
                </p>
                <p v-else-if="Number(form.hargaJual) > 0" class="ket-isian font-medium text-[#1d6a43]">
                  = {{ rupiahLengkap(form.hargaJual) }}
                </p>
              </div>
            </div>
          </div>
        </section>

        <!-- Nilai & penyusutan -->
        <section class="bagian-form" aria-labelledby="judul-nilai">
          <header class="kepala-bagian">
            <span class="ikon-bagian"><Wallet class="w-[18px] h-[18px]" /></span>
            <div>
              <h2 id="judul-nilai" class="judul-bagian">Nilai &amp; penyusutan</h2>
              <p class="ket-bagian">Untuk menghitung nilai buku barang dari tahun ke tahun.</p>
            </div>
          </header>

          <div class="grid sm:grid-cols-2 gap-x-4 gap-y-5">
            <div>
              <label for="f-tanggal" class="label-isian">Tanggal pengadaan</label>
              <input
                id="f-tanggal"
                v-model="form.tanggal"
                type="date"
                class="kotak-isian mt-2"
              />
            </div>

            <div>
              <label for="f-qty" class="label-isian">Jumlah (qty)</label>
              <input
                id="f-qty"
                v-model="form.qty"
                type="number"
                min="1"
                inputmode="numeric"
                class="kotak-isian mt-2"
              />
            </div>

            <div>
              <label for="f-harga" class="label-isian">Harga perolehan</label>
              <div class="relative mt-2">
                <span class="awalan-isian">Rp</span>
                <input
                  id="f-harga"
                  v-model="form.harga"
                  type="number"
                  min="0"
                  inputmode="numeric"
                  placeholder="8500000"
                  class="kotak-isian pl-11"
                />
              </div>
              <p v-if="Number(form.harga) > 0" class="ket-isian font-medium text-[#1d6a43]">
                = {{ rupiahLengkap(form.harga) }}
              </p>
            </div>

            <div>
              <label for="f-masa" class="label-isian">Masa manfaat</label>
              <div class="relative mt-2">
                <input
                  id="f-masa"
                  v-model="form.masaManfaat"
                  type="number"
                  min="1"
                  inputmode="numeric"
                  class="kotak-isian pr-16"
                  @input="emit('ubah-masa-manfaat')"
                />
                <span class="akhiran-isian">tahun</span>
              </div>
              <p class="ket-isian">
                {{
                  mode === "edit"
                    ? "Kosongkan kalau belum ingin dihitung penyusutannya."
                    : "Terisi otomatis dari harga (≥ Rp 50 jt → 8 tahun, di bawahnya → 4 tahun). Boleh diubah."
                }}
              </p>
            </div>

            <!-- Persentase residu -->
            <fieldset
              id="isian-persentaseResidu"
              class="sm:col-span-2"
              :class="{ 'ada-galat': galat.persentaseResidu }"
            >
              <legend class="label-isian">
                Nilai residu <span class="text-[#b42318]" aria-hidden="true">*</span>
                <span class="font-normal text-[#5b6660]">— perkiraan nilai sisa di akhir masa manfaat</span>
              </legend>

              <div class="flex flex-wrap items-center gap-2 mt-2">
                <label
                  v-for="o in opsiResidu"
                  :key="o.nilai"
                  class="pil-pilihan"
                >
                  <input
                    v-model="form.persentaseResidu"
                    type="radio"
                    name="residu"
                    :value="o.nilai"
                    class="sr-only"
                  />
                  {{ o.teks }}
                </label>

                <div
                  v-if="form.persentaseResidu === 'custom'"
                  id="isian-customResidu"
                  class="relative w-36"
                  :class="{ 'ada-galat': galat.customResidu }"
                >
                  <input
                    v-model="form.customResidu"
                    type="number"
                    min="0"
                    max="100"
                    inputmode="decimal"
                    placeholder="15"
                    aria-label="Persentase residu lainnya"
                    :aria-invalid="!!galat.customResidu"
                    class="kotak-isian py-2.5 pr-9"
                  />
                  <span class="akhiran-isian">%</span>
                </div>
              </div>

              <p v-if="galat.persentaseResidu || galat.customResidu" class="pesan-galat">
                <CircleAlert class="w-4 h-4 shrink-0 mt-px" />
                {{ galat.persentaseResidu || galat.customResidu }}
              </p>
            </fieldset>
          </div>
        </section>

        <!-- Kelengkapan -->
        <section class="bagian-form" aria-labelledby="judul-kelengkapan">
          <header class="kepala-bagian">
            <span class="ikon-bagian"><ListChecks class="w-[18px] h-[18px]" /></span>
            <div>
              <h2 id="judul-kelengkapan" class="judul-bagian">Kelengkapan</h2>
              <p class="ket-bagian">Barang pendamping yang ikut diserahkan.</p>
            </div>
          </header>

          <textarea
            v-model="form.kelengkapan"
            rows="4"
            aria-labelledby="judul-kelengkapan"
            placeholder="Contoh:
- Charger
- Mouse
- Tas laptop
- Surat garansi"
            class="kotak-isian"
          ></textarea>
        </section>

        <!-- Jadwal maintenance -->
        <section
          id="isian-jadwal"
          class="bagian-form"
          :class="{ 'galat-jadwal': galat.jadwal }"
          aria-labelledby="judul-jadwal"
        >
          <header class="kepala-bagian">
            <span class="ikon-bagian"><Wrench class="w-[18px] h-[18px]" /></span>
            <div>
              <h2 id="judul-jadwal" class="judul-bagian">Jadwal maintenance</h2>
              <p class="ket-bagian">Boleh dilewati kalau barang ini tidak perlu maintenance rutin.</p>
            </div>
          </header>

          <IsianJadwalMaintenance
            v-model:interval="form.maintenanceInterval"
            v-model:berikutnya="form.maintenanceBerikutnya"
          />
        </section>
      </div>

      <!-- ===================== -->
      <!-- Kolom samping: foto & ringkasan -->
      <!-- ===================== -->
      <aside class="flex flex-col gap-5 xl:sticky xl:top-6 min-w-0">

        <!-- Foto -->
        <section id="isian-foto" class="bagian-form" aria-labelledby="judul-foto">
          <h2 id="judul-foto" class="judul-bagian">Foto barang</h2>

          <div class="relative mt-3 aspect-[4/3] rounded-2xl overflow-hidden bg-[#eef2ef]">
            <img
              v-if="fotoPratinjau"
              :src="fotoPratinjau"
              :alt="`Foto ${form.nama || 'barang'}`"
              class="w-full h-full object-cover"
            />
            <div
              v-else
              class="h-full flex flex-col items-center justify-center gap-2 text-[#5b6660] text-xs font-medium"
            >
              <component :is="ikonKosong" class="w-8 h-8" stroke-width="1.6" />
              Belum ada foto
            </div>

            <span
              v-if="namaFotoBaru"
              class="absolute top-2.5 left-2.5 bg-white text-[#1d6a43] text-xs font-semibold px-2.5 py-1 rounded-full shadow-sm"
            >
              Foto baru
            </span>
          </div>

          <input
            id="f-foto"
            type="file"
            accept="image/*"
            class="peer sr-only"
            @change="saatPilihFoto"
          />
          <label
            for="f-foto"
            class="tombol-tekan mt-3 w-full inline-flex items-center justify-center gap-2 border border-[#d5ddd8] bg-white text-[#123d2f] font-semibold py-3 rounded-xl cursor-pointer peer-focus-visible:ring-4 peer-focus-visible:ring-[#2f9e62]/25"
          >
            <ImagePlus class="w-[18px] h-[18px]" />
            {{ fotoPratinjau ? "Ganti foto" : "Pilih foto" }}
          </label>

          <p v-if="namaFotoBaru" class="text-[13px] text-[#3d4943] mt-2.5 flex items-center gap-2 min-w-0">
            <span class="truncate">{{ namaFotoBaru }}</span>
            <button
              type="button"
              class="shrink-0 font-semibold text-[#b42318] hover:underline"
              @click="emit('batal-foto')"
            >
              Batalkan
            </button>
          </p>

          <p v-if="galat.foto" class="pesan-galat">
            <CircleAlert class="w-4 h-4 shrink-0 mt-px" /> {{ galat.foto }}
          </p>
          <p v-else class="ket-isian">
            Maksimal 20 MB. Otomatis dikecilkan sebelum diunggah.
          </p>
        </section>

        <!-- Ringkasan nilai -->
        <section
          class="kartu-ringkas rounded-[20px] p-5 text-white bg-[linear-gradient(135deg,#0f3528,#1a5340)]"
          aria-labelledby="judul-ringkasan"
        >
          <Wallet class="ikon-latar" stroke-width="1.4" aria-hidden="true" />

          <h2 id="judul-ringkasan" class="text-sm text-[#c6ddd0]">
            Ringkasan nilai
          </h2>

          <p class="font-angka text-[28px] font-semibold mt-1 whitespace-nowrap overflow-hidden text-ellipsis">
            {{ harga > 0 ? rupiahLengkap(harga) : "Rp —" }}
          </p>
          <p class="text-xs text-[#c6ddd0]">harga perolehan</p>

          <dl class="mt-4 pt-4 border-t border-white/15 grid gap-2.5 text-[13px]">
            <div class="flex justify-between gap-3">
              <dt class="text-[#c6ddd0]">Nilai residu</dt>
              <dd class="font-semibold text-right">
                {{ form.persentaseResidu ? `${rupiahLengkap(nilaiResidu)} (${persentaseResiduAktif}%)` : "—" }}
              </dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-[#c6ddd0]">Penyusutan / tahun</dt>
              <dd class="font-semibold text-right">
                {{ penyusutanPerTahun !== null ? rupiahLengkap(penyusutanPerTahun) : "—" }}
              </dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-[#c6ddd0]">Nilai buku hari ini</dt>
              <dd class="font-semibold text-right">
                {{ nilaiBukuSekarang !== null ? rupiahLengkap(nilaiBukuSekarang) : "—" }}
              </dd>
            </div>
          </dl>
        </section>
      </aside>
    </div>

    <!-- ===================== -->
    <!-- Tombol (selalu terlihat di bawah layar) -->
    <!-- ===================== -->
    <div
      class="sticky bottom-0 z-20 -mx-4 sm:-mx-8 px-4 sm:px-8 py-3 bg-[#f4f6f5]/90 backdrop-blur border-t border-[#e2e7e4] flex items-center justify-end gap-2.5"
    >
      <slot name="tombol" />
    </div>
  </div>
</template>
