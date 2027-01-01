const CACHE = 'hollow-spire-61098f43fad0';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './style.css?v=61098f43fad0',
  './game.js?v=61098f43fad0',
  './game-core.mjs?v=61098f43fad0',
  './geometry.mjs?v=61098f43fad0',
  './renderer.mjs?v=61098f43fad0',
  './boy.mjs?v=61098f43fad0',
  './arrival.mjs?v=61098f43fad0',
  './outdoor.mjs?v=61098f43fad0',
  './audio.mjs?v=61098f43fad0',
  './hood.png?v=61098f43fad0'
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
