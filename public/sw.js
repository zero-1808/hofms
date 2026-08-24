const CACHE_NAME = 'hofms-v1';
const urlsToCache = [
  '/',
  '/globals.css',
  '/manifest.json',
  '/favicon.ico',
  // Add other static assets
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(urlsToCache))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request)
      .then((response) => {
        // Return cached version if available.
        if (response) return response;

        // Otherwise fetch from network and cache the result for offline use.
        return fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200 && networkResponse.type !== 'opaque') {
              const clonedResponse = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clonedResponse));
            }
            return networkResponse;
          })
          .catch(() => caches.match(event.request));
      }
    )
  );
});