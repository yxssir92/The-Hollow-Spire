const CACHE = 'hollow-spire-a7d4ab3b3c38';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './style.css?v=a7d4ab3b3c38',
  './game.js?v=a7d4ab3b3c38',
  './game-core.mjs?v=a7d4ab3b3c38',
  './geometry.mjs?v=a7d4ab3b3c38',
  './renderer.mjs?v=a7d4ab3b3c38',
  './boy.mjs?v=a7d4ab3b3c38',
  './arrival.mjs?v=a7d4ab3b3c38',
  './outdoor.mjs?v=a7d4ab3b3c38',
  './audio.mjs?v=a7d4ab3b3c38',
  './hood.png?v=a7d4ab3b3c38'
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
