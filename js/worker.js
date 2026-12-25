/* ==========================================================================
   İşçi: sayfayı hiç bekletmeden yapılan ağır işler (canlı analiz,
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
   * İçeriği değişmeyen dosyalar (30 m arazi) cihazda saklanır ve bir daha indirilmez.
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
