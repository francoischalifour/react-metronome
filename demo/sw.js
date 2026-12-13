// The production build supplies the exact files and a digest of their contents.
const prefix = 'react-metronome-';
const cacheName = prefix + VERSION;
const assets = new Set(ASSETS);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(ASSETS)));
});

// Let existing sessions finish playing before replacing their assets.
self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key => key.startsWith(prefix) && key !== cacheName)
            .map(key => caches.delete(key))
        )
      )
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const path = url.pathname === '/index.html' ? '/' : url.pathname;
  if (!assets.has(path)) return;
  event.respondWith(
    caches
      .match(path, { cacheName })
      .then(response => response ?? fetch(request))
  );
});
