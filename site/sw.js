// Lets the app open without a connection. With one, it always gets the newest
// files, and keeps a copy of each. Forecasts, routes and map pictures are never kept.

const CACHE = 'weathermile';
const LIBRARY = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/';
// The server lets browsers use old files for some minutes, so ask if they changed.
const FRESH = { cache: 'no-cache' };
const FILES = [
  './', 'style.css', 'privacy.html', 'manifest.webmanifest', 'fonts/overpass.woff2', 'data/states.json',
  ...['advice', 'alerts', 'app', 'example', 'icons', 'leave', 'link', 'markers', 'paste', 'plan', 'road', 'route', 'route-form', 'saved', 'scenic', 'share', 'short-link', 'states', 'stops', 'stretches', 'strip', 'sun', 'town-search', 'towns', 'waffles', 'weather', 'zones'].map((name) => `js/${name}.js`),
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, FRESH)))));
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
    // A request for a page cannot be changed, but its address can be asked for.
    const response = await (request.mode === 'navigate' ? fetch(request.url, { ...FRESH, redirect: 'manual' }) : fetch(request, FRESH));
    if (response.type === 'opaqueredirect') return follow(request, response);
    // Keeping a copy may fail for lack of room, which is no reason to wait or stop.
    if (response.ok) cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch (error) {
    const copy = await cache.match(request, { ignoreSearch: true });
    if (copy) return copy;
    throw error;
  }
}

// The page has moved, and the browser has to go there itself. Telling it the new
// address works in more browsers than handing on the answer, which hides it.
async function follow(request, response) {
  try {
    const followed = await fetch(request.url, FRESH);
    // While a move spreads, the page can still be in its old place.
    return followed.redirected ? Response.redirect(followed.url) : followed;
  } catch {
    return response;
  }
}
