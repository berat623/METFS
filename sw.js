const CACHE = 'metfs-web-v44';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './assets/icon.png',
  './js/scales.js',
  './js/engine.js',
  './js/renderer.js',
  './js/render-worker.js',
  './js/app.js'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  // Canlı veri dosyaları her zaman önce ağdan çekilir; son başarılı kopya çevrimdışı/hata yedeği olarak tutulur
  if (url.origin === location.origin && (url.pathname.startsWith('/data/') || url.pathname.includes('/data/'))) {
    const cleanKey = new Request(url.origin + url.pathname);
    e.respondWith(
      fetch(e.request, { cache: 'no-store' }).then(res => {
        if (res && res.status === 200 && (url.pathname.endsWith('now.json') || url.pathname.endsWith('ukmo_grid.json'))) {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(cleanKey, clone));
        }
        return res;
      }).catch(() => caches.match(cleanKey).then(hit => hit || caches.match(e.request)))
    );
    return;
  }

  // Uygulama dosyaları network-first
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(e.request).then(res => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return res;
      }).catch(() => caches.match(e.request))
    );
  }
});
