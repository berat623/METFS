/* ==========================================================================
   İşçi: sayfayı hiç bekletmeden yapılan ağır işler (canlı analiz, model ve
   arazi açma, radar görüntüsü çözme, karo çizme). Tarayıcıda Worker yoksa sayfa
   aynı dosyayı yükler ve METFS_HANDLE'ı kendisi çağırır.
   ========================================================================== */
if (typeof importScripts === 'function') {
  importScripts('scales.js' + self.location.search, 'codec.js' + self.location.search, 'engine.js' + self.location.search);
}

self.METFS_HANDLE = (function () {
  const E = self.METFS_ENGINE, C = self.METFS_CODEC;
  const buffers = o => Object.values(o).filter(ArrayBuffer.isView).map(a => a.buffer);

  async function bytes(url, init) {
    const res = await fetch(url, { signal: AbortSignal.timeout?.(25000), ...init });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return new Uint8Array(await res.arrayBuffer());
  }

  /**
   * İçeriği değişmeyen dosyalar (30 m arazi, bir model koşusu) cihazda saklanır ve bir daha indirilmez.
   * GitHub Pages 5 dakikada bir bütün dosyaların kimliğini yenilediği için tarayıcının kendi önbelleği buna yetmez.
   */
  const openStore = async name => (self.caches ? caches.open(name).catch(() => null) : null); // gizli sekmede depo olmayabilir
  async function stored(store, url, unpack) {
    const hit = store && await store.match(url).catch(() => null);
    if (hit) try { return unpack(new Uint8Array(await hit.arrayBuffer())); } catch { store.delete(url); }
    const data = await bytes(url), out = unpack(data);
    if (store) store.put(url, new Response(data)).catch(() => {});
    return out;
  }

  /** Güncel model koşusu: önce 24 baytlık başlık sorulur, dosya yalnızca yeni koşu geldiyse iner. */
  async function modelFile(url) {
    const store = await openStore('metfs-model'), old = store ? await store.keys() : [];
    const head = await commands.modelHead({ url }).then(r => r[0], () => null);
    if (!head) { // çevrimdışı: en son indirilen koşu
      if (!old.length) throw new Error('Model dosyası alınamadı');
      return C.unpackUkmo(new Uint8Array(await (await store.match(old[0])).arrayBuffer()));
    }
    const key = `${url}?v=${head.updatedEpochSec}`, u = await stored(store, key, C.unpackUkmo);
    for (const k of old) if (k.url !== key) store.delete(k);
    return u;
  }

  /** Kendi dosyamıza ulaşılamazsa aynı alanlar 7×9 noktada doğrudan Open-Meteo'dan okunur. */
  async function openMeteoModel() {
    const rows = 7, cols = 9, N = rows * cols, d = self.METFS_SCALES.KOCAELI, pts = [], list = [], v = {};
    for (let k = 0; k < N; k++) {
      pts.push([d.LAT_MAX - (Math.floor(k / cols) / (rows - 1)) * (d.LAT_MAX - d.LAT_MIN), d.LON_MIN + ((k % cols) / (cols - 1)) * (d.LON_MAX - d.LON_MIN)].map(x => x.toFixed(3)));
    }
    for (const part of [pts.slice(0, 32), pts.slice(32)]) {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${part.map(p => p[0])}&longitude=${part.map(p => p[1])}&hourly=${C.UKMO_VARS}` +
        '&models=ukmo_global_deterministic_10km&forecast_days=8&timezone=UTC&timeformat=unixtime';
      list.push(...JSON.parse(new TextDecoder().decode(await bytes(url))));
    }
    const time = list[0].hourly.time, hours = Math.min(169, time.length);
    for (const name of C.UKMO_VARS) {
      const a = v[name] = new Float32Array(hours * N);
      list.forEach((p, n) => { for (let h = 0; h < hours; h++) a[h * N + n] = p.hourly[name][h] ?? NaN; });
    }
    return { rows, cols, hours, t0: time[0], runInitSec: 0, runAvailSec: 0, updatedEpochSec: 0, elev: Float32Array.from(list, p => p.elevation || 0), v };
  }

  const commands = {
    /** Sunucuda hazırlanmış Türkiye analizi (data/now.bin). */
    openNow({ buf }) {
      const r = C.unpackNow(new Uint8Array(buf));
      return [r, buffers(r.f)];
    },
    /** Yedek yol: ham gözlemlerden (data/now.json) analizin bu işçiye düşen satırları. */
    analyse({ buf, part, parts }) {
      const d = JSON.parse(new TextDecoder().decode(buf)), r = E.analyseStations(d.obs, part, parts);
      r.meta = { updatedEpochSec: d.updatedEpochSec, radars: d.radars || [] };
      return [r, buffers(r.f)];
    },
    now({ data, epochSec }) { E.setNow(data, epochSec); },

    /** Model koşusu → alanlar + başlangıç sapması + kar örtüsü. */
    async model({ url, nowSec }) {
      const u = await modelFile(url).catch(openMeteoModel), t = u.v.temperature_2m, N = u.rows * u.cols;
      while (u.hours > 24 && Number.isNaN(t[(u.hours - 1) * N])) u.hours--;
      const nowRef = Math.max(0, Math.min(u.hours - 1, Math.floor((nowSec - u.t0) / 3600)));
      const d = E.deriveForecast(u, nowRef);
      return [{ u, nowRef, ...d }, [...buffers(u), ...buffers(u.v), ...buffers(d)]];
    },
    forecast({ data }) { E.setForecast(data); },
    /** Yalnızca dosya başlığı (24 bayt) okunur: yeni koşu gelmiş mi? */
    async modelHead({ url }) { return [C.ukmoHead(await bytes(`${url}?t=${Date.now()}`, { cache: 'no-store', headers: { Range: 'bytes=0-23' } }))]; },

    async radar({ url, rgba, w, h }) {
      if (!rgba) {
        const blob = new Blob([await bytes(url)], { type: 'image/jpeg' });
        try {
          const img = await createImageBitmap(blob), ctx = new OffscreenCanvas(img.width, img.height).getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0);
          w = img.width; h = img.height;
          rgba = ctx.getImageData(0, 0, w, h).data;
        } catch { return [{ needPixels: true }]; } // eski Safari: pikselleri sayfa çıkarır
      }
      const map = E.decodeRadar(rgba, w, h);
      return [{ map }, map ? [map.a.buffer] : []];
    },
    radarMap({ site, map }) { E.setRadar(site, map); },

    async terrain({ url, drop }) {
      const r = await stored(await openStore('metfs-arazi'), url, b => C.unpackTerrain(b, drop));
      return [r, [r.z.buffer]];
    },
    /** Boş zamanda çağrılır: arazi dosyası cihazda yoksa indirip saklar. */
    async keepTerrain({ url }) {
      const store = await openStore('metfs-arazi');
      if (!store) return [false];
      if (!await store.match(url)) await store.put(url, new Response(await bytes(url, { priority: 'low' })));
      return [true];
    },
    tile({ req }) {
      const r = E.renderTile(req);
      return [r, buffers(r)];
    }
  };

  return async function handle({ id, cmd, ...args }, reply) {
    try {
      const [data, transfer] = await commands[cmd](args) || [];
      if (id) reply({ id, data }, transfer || []);
    } catch (err) {
      if (id) reply({ id, error: String(err && err.message || err) }, []);
    }
  };
})();

if (typeof importScripts === 'function') self.onmessage = e => self.METFS_HANDLE(e.data, (m, t) => self.postMessage(m, t));
