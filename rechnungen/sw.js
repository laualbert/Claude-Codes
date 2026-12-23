// Offline-Cache. Bei jeder Änderung an den Dateien die Version erhöhen, damit Updates ankommen.
const CACHE = 'rechnungen-v1.1.0';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/util.js', './js/money.js', './js/legal.js', './js/calc.js', './js/texts.js', './js/xml.js', './js/epc.js',
  './js/preview.js', './js/store.js', './js/zip.js', './js/viewer.js', './js/ui.js', './js/core.js', './js/views.js', './js/app.js',
  './js/assets.js', './js/pdf.js', './js/labels.js',
  './vendor/pdf-lib.min.js', './vendor/fontkit.umd.min.js', './vendor/qrcode.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('rechnungen-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        return await fetch(req);
      } catch (err) {
        if (req.mode === 'navigate') {
          const page = await cache.match('./index.html');
          if (page) return page;
        }
        throw err;
      }
    })
  );
});
