/* METFS servis işçisi
   - Kod, stil, yazı tipi, resim: adresinde sürüm taşır, içeriği değişmez → cihazdan anında açılır.
   - Sayfa ve canlı analiz: önce ağ (her zaman güncel), bağlantı yoksa en son görülen kopya.
   - 30 m arazi ve model dosyasını js/worker.js kendi deposunda saklar, buraya uğramazlar.
   Yayında scripts/build-site.sh sürüm adını yerine koyar. */
const CACHE = 'metfs-web-__V__', KEEP = [CACHE, 'metfs-model', 'metfs-arazi'];
const PAGE = './', LIVE = 'data/now.bin';
const SHELL = [
  PAGE, 'styles.css?v=__V__', 'manifest.webmanifest', 'assets/icon.png',
  'js/scales.js?v=__V__', 'js/engine.js?v=__V__', 'js/map.js?v=__V__', 'js/renderer.js?v=__V__', 'js/app.js?v=__V__', 'js/worker.js?v=__V__', 'js/codec.js?v=__V__',
  'assets/lib/leaflet.js?v=1.9.4', 'assets/lib/leaflet.css?v=1.9.4'
];
const VERSIONED = /^(js|styles)-[0-9a-f]+[/.]|^assets\/(lib|serit)\/|^assets\/icon\.png$/;

self.addEventListener('install', e => {
  // Sayfa bu dosyaları az önce indirdi: tarayıcı önbelleğinden alınır, ikinci kez internet harcanmaz
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => !KEEP.includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function stored(request) {
  const cache = await caches.open(CACHE), hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.status === 200) cache.put(request, res.clone());
  return res;
}

/** Ağdaki güncel hali; bağlantı yoksa, sunucu hata verirse ya da `patience` ms içinde yanıtlamazsa eldeki kopya. */
async function latest(url, key, patience) {
  const cache = await caches.open(CACHE);
  const fresh = fetch(url, { cache: 'no-cache' }).then(res => {
    if (res.status >= 500) throw new Error('HTTP ' + res.status);
    if (res.status === 200) cache.put(key, res.clone());
    return res;
  });
  const late = new Promise(resolve => setTimeout(() => cache.match(key).then(hit => hit && resolve(hit)), patience));
  return Promise.race([fresh, late]).catch(async () => (await cache.match(key)) || Response.error());
}

self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url), base = new URL(PAGE, location).pathname;
  if (request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(base) || request.headers.has('range')) return;
  const path = url.pathname.slice(base.length);
  if (request.mode === 'navigate') e.respondWith(latest(url.href, PAGE, 3000));
  else if (path === LIVE) e.respondWith(latest(url.href, LIVE, 8000));
  else if (VERSIONED.test(path)) e.respondWith(stored(request));
});
