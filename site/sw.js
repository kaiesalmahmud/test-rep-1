// Lets the app open without a connection. With one, it always gets the newest
// files, and keeps a copy of each. Forecasts, routes and map pictures are never kept.

const CACHE = 'weathermile';
const LIBRARY = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/';
const FILES = [
  './', 'style.css', 'privacy.html', 'manifest.webmanifest', 'fonts/overpass.woff2', 'data/states.json',
  ...['advice', 'alerts', 'app', 'example', 'icons', 'leave', 'link', 'markers', 'paste', 'road', 'route', 'saved', 'share', 'short-link', 'states', 'stops', 'sun', 'towns', 'waffles', 'weather', 'zones'].map((name) => `js/${name}.js`),
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const isOurs = request.url.startsWith(self.registration.scope) || request.url.startsWith(LIBRARY);
  if (request.method === 'GET' && isOurs) event.respondWith(newest(request));
});

async function newest(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    // Keeping a copy may fail for lack of room, which is no reason to wait or stop.
    if (response.ok) cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch (error) {
    const copy = await cache.match(request, { ignoreSearch: true });
    if (copy) return copy;
    throw error;
  }
}
