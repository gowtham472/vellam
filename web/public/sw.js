/*
 * Keeps Vellam's pages on the phone so it opens without a network, as floods often take the
 * network down with them. The page itself and its built files are kept; answers from the
 * API are kept by the page in local storage, so the last place checked still shows.
 *
 * Built files have content hashes in their names, so a kept copy is never stale. The page
 * is fetched fresh whenever the network allows, and the kept copy is used only without it.
 */
const CACHE = 'vellam-shell-v2';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['/', '/index.html', '/wiring.html', '/favicon.svg', '/manifest.webmanifest'])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // The API, map tiles and anything else from another origin are left to the network.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Keep downloads and PDF range requests out of the app shell cache.
  if (url.pathname.endsWith('.pdf') || url.pathname.endsWith('.xlsx')) return;
  if (request.mode === 'navigate') {
    // Never replace the offline app shell with the standalone designer.
    const page = url.pathname === '/wiring.html' ? '/wiring.html' : '/index.html';
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const copy = response.clone();
            await caches.open(CACHE).then((cache) => cache.put(page, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match(page)),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(
      (kept) =>
        kept ??
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
