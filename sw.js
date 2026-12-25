/* Zwielicht – hält die App auf dem Telefon vor, damit sie auch ohne Netz startet.
 * Nach Änderungen an den Dateien VERSION hochzählen. */
const VERSION = 'zwielicht-1';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/sofia-sans-extra-condensed-latin-wght-normal.woff2', 'fonts/sofia-sans-condensed-latin-wght-normal.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['params', 'dsp', 'voices', 'presets', 'core', 'composer', 'worklet'].map((f) => `engine/${f}.js`), ...['app', 'store', 'audio', 'controls', 'keyboard', 'city'].map((f) => `ui/${f}.js`)];

self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('zwielicht-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
/* Erst das Netz fragen, damit Änderungen gleich ankommen; ohne Netz den Vorrat nehmen */
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
