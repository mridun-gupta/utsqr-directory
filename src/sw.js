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

// Fetches and stores a copy. "stored" settles once the copy is written.
function refresh(cacheName, request, key = request) {
  const response = fetch(request);
  const stored = response.then((result) => {
    if (!result.ok) return undefined;
    const copy = result.clone();
    return caches.open(cacheName).then((cache) => cache.put(key, copy));
  });
  return { response, stored: stored.catch(() => undefined) };
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;

  if (url.pathname.includes("/qr_codes/")) {
    // Show the saved code at once and update it in the background.
    const fresh = refresh(QR, event.request);
    event.respondWith(caches.match(event.request).then((cached) => cached ?? fresh.response));
    event.waitUntil(fresh.stored);
    return;
  }

  // Pages and data: network first, cache when offline or the server fails.
  // The query string is left out of the key, so shared links do not pile up copies.
  const fresh = refresh(SHELL, event.request, url.origin + url.pathname);
  // ignoreVary: module scripts send an Origin header that the precache requests did not.
  const saved = () => caches.match(event.request, { ignoreSearch: true, ignoreVary: true });
  event.respondWith(
    fresh.response.then(
      async (response) => (response.status >= 500 ? ((await saved()) ?? response) : response),
      async () => (await saved()) ?? Response.error(),
    ),
  );
  event.waitUntil(fresh.stored);
});
