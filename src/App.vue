<script setup>
import PemberitahuanAplikasi from "./components/PemberitahuanAplikasi.vue";
</script>

<template>
  <router-view />

  <!-- Pesan berhasil/gagal & jendela konfirmasi untuk semua halaman -->
  <PemberitahuanAplikasi />
</template>
