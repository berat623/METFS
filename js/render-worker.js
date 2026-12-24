/* METFS 30 M harita işçisi: 30 m arazi indirgemesini ana iş parçacığı dışında hesaplar (sayfa donmaz). */
self.window = self;
self.innerWidth = +new URLSearchParams(self.location.search).get('w') || 1920;
importScripts('scales.js', 'engine.js');

const E = self.METFS_ENGINE;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const scales = new Map();
const sentTiles = new Set();
let latestId = 0;

function scaleFor(paramId) {
  if (!scales.has(paramId)) scales.set(paramId, self.METFS_SCALES.build(paramId));
  return scales.get(paramId);
}

// Yeni çözülen yükseklik karolarını ana sayfaya da ver (etiket/imleç değerleri haritayla aynı olsun, iki kez inmesin)
function shareTiles(z, box) {
  for (const [key, arr] of E.loadedDemTiles(z, box)) {
    if (sentTiles.has(key)) continue;
    sentTiles.add(key);
    self.postMessage({ type: 'tile', key, arr });
  }
}

self.onmessage = async e => {
  const m = e.data;
  latestId = m.id;
  const { id, hd, grid, paramId, lats, lons, demZ, box } = m;
  if (hd) {
    await Promise.race([E.prefetchDemTiles(demZ, box), sleep(15000)]);
    if (id !== latestId) return;
    shareTiles(demZ, box);
  } else {
    // Hızlı geçiş: kaba arazi (z10/z7) hazırsa bekletmez
    await Promise.race([E.prefetchDemTiles(Math.min(demZ, 10), box), sleep(500)]);
    shareTiles(Math.min(demZ, 10), box);
  }

  const cw = lons.length, ch = lats.length;
  const out = new Uint8ClampedArray(cw * ch * 4);
  const rowZ = new Float32Array(cw), rowSy = new Float32Array(cw), rowSx = new Float32Array(cw);
  const scale = scaleFor(paramId);
  const lut = E.createGridLUT(grid, lats, lons);
  let t0 = performance.now();
  for (let j = 0; j < ch; j++) {
    E.sampleDemRow(demZ, lats[j], lons, rowZ, rowSy, rowSx);
    for (let i = 0; i < cw; i++) {
      const val = E.eval1cmAtLUT(lut, j, i, paramId, lats[j], lons[i], rowZ[i], true, rowSy[i], rowSx[i]);
      scale.colorAt(val, out, (j * cw + i) * 4);
    }
    // Yeni istek geldiyse eski HD hesabı bırak
    if (hd && performance.now() - t0 > 25) {
      await sleep(0);
      if (id !== latestId) return;
      t0 = performance.now();
    }
  }
  self.postMessage({ type: 'band', id, band: m.band, buf: out.buffer }, [out.buffer]);
};
