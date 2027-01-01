const CACHE = 'hollow-spire-abc3d5cf44a5';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './style.css?v=abc3d5cf44a5',
  './game.js?v=abc3d5cf44a5',
  './game-core.mjs?v=abc3d5cf44a5',
  './geometry.mjs?v=abc3d5cf44a5',
  './renderer.mjs?v=abc3d5cf44a5',
  './boy.mjs?v=abc3d5cf44a5',
  './arrival.mjs?v=abc3d5cf44a5',
  './outdoor.mjs?v=abc3d5cf44a5',
  './audio.mjs?v=abc3d5cf44a5',
  './hood.png?v=abc3d5cf44a5'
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
