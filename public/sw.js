// =====================================================================
// Service Worker: Pengingat Maintenance
// =====================================================================
// Tugasnya HANYA menampilkan notifikasi pengingat yang dikirim server,
// dan membuka halaman Maintenance saat notifikasi diketuk.
//
// Sengaja tidak menyimpan cache halaman, jadi aplikasi selalu tampil
// versi terbaru setiap kali di-deploy.
// =====================================================================

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Notifikasi masuk
self.addEventListener("push", (event) => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { isi: event.data ? event.data.text() : "" };
  }

  const judul = data.judul || "Pengingat Maintenance";

  // Label selalu baru: notifikasi dengan label sama bisa menimpa yang
  // lama secara diam-diam (di Mac banner-nya tidak muncul lagi)
  const label = `${data.tag || "maintenance"}-${Date.now()}`;

  // Safari mewajibkan setiap push langsung ditampilkan
  event.waitUntil(
    self.registration.showNotification(judul, {
      body: data.isi || "",
      icon: "/ikon-192.png",
      badge: "/ikon-lencana.png",
      tag: label,
      data: { url: data.url || "/maintenance" },
    })
  );
});

// Notifikasi diketuk: buka (atau fokuskan) aplikasi di halaman tujuan
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const tujuan = new URL(
    event.notification.data?.url || "/maintenance",
    self.location.origin
  ).href;

  event.waitUntil(
    (async () => {
      const jendela = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const klien of jendela) {
        if (new URL(klien.url).origin !== self.location.origin) continue;

        await klien.focus();

        if (klien.url !== tujuan && "navigate" in klien) {
          try {
            await klien.navigate(tujuan);
          } catch {
            // halaman belum dikendalikan service worker: biarkan saja
          }
        }

        return;
      }

      await self.clients.openWindow(tujuan);
    })()
  );
});