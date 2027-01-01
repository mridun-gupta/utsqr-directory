// VERSION is replaced at build time, so each release installs a new worker.
const SHELL = "utsqr-shell-__VERSION__";
const QR = "utsqr-qr";
const FILES = __FILES__;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== SHELL && key !== QR).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

function refresh(cacheName, request) {
  return fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(cacheName).then((cache) => cache.put(request, copy));
    }
    return response;
  });
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;

  if (url.pathname.includes("/qr_codes/")) {
    // Show the saved code at once and update it in the background.
    const fresh = refresh(QR, event.request);
    event.respondWith(caches.match(event.request).then((cached) => cached ?? fresh));
    event.waitUntil(fresh.catch(() => undefined));
    return;
  }

  // Pages and data: network first, cache when offline. Shared links ignore the query string.
  event.respondWith(
    refresh(SHELL, event.request).catch(() => caches.match(event.request, { ignoreSearch: true })),
  );
});
