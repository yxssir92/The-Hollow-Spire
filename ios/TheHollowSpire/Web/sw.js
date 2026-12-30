const CACHE = 'hollow-spire-5c7f8d6ea565';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './style.css?v=5c7f8d6ea565',
  './game.js?v=5c7f8d6ea565',
  './game-core.mjs?v=5c7f8d6ea565',
  './geometry.mjs?v=5c7f8d6ea565',
  './renderer.mjs?v=5c7f8d6ea565',
  './boy.mjs?v=5c7f8d6ea565',
  './arrival.mjs?v=5c7f8d6ea565',
  './outdoor.mjs?v=5c7f8d6ea565',
  './audio.mjs?v=5c7f8d6ea565',
  './hood.png?v=5c7f8d6ea565'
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
