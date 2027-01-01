const CACHE = 'hollow-spire-04c1957ef44d';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './style.css?v=04c1957ef44d',
  './game.js?v=04c1957ef44d',
  './game-core.mjs?v=04c1957ef44d',
  './geometry.mjs?v=04c1957ef44d',
  './renderer.mjs?v=04c1957ef44d',
  './boy.mjs?v=04c1957ef44d',
  './arrival.mjs?v=04c1957ef44d',
  './outdoor.mjs?v=04c1957ef44d',
  './audio.mjs?v=04c1957ef44d',
  './hood.png?v=04c1957ef44d'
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
