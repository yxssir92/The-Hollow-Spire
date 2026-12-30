const CACHE = 'hollow-spire-9618507001ed';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './style.css?v=9618507001ed',
  './game.js?v=9618507001ed',
  './game-core.mjs?v=9618507001ed',
  './geometry.mjs?v=9618507001ed',
  './renderer.mjs?v=9618507001ed',
  './boy.mjs?v=9618507001ed',
  './arrival.mjs?v=9618507001ed',
  './outdoor.mjs?v=9618507001ed',
  './audio.mjs?v=9618507001ed',
  './hood.png?v=9618507001ed'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('hollow-spire-') && key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then(cache => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }
  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    }))
  );
});
