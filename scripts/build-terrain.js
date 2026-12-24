/* Arazi dosyalarını üretir: ham yükseklik ızgarası (float32, 0 = deniz) → assets/terrain/<küme>/<x>_<y>.bin
   Kullanım: node scripts/build-terrain.js <ızgara.f32> <genişlik> <yükseklik> <çıktı klasörü> <adım> [ince adım x0 y0 x1 y1]
   Kaynak: d12 = Copernicus GLO-30 (30 m), t10/t8 = AWS Terrain Tiles (model alanı GLO-30 ortalaması). */
const fs = require('fs'), path = require('path');
const { Worker, isMainThread, workerData } = require('worker_threads');
const C = require('../js/codec.js');
const { LV, bandStep, llStep, pred } = C.terrain, B = 1024;

// Kapalı çevrim yok: ortalama alan (a+b)/2 düzeyleri birebir hücre ortalamasıdır
function quantize(z, n, st) {
  let s = n, cur = Float64Array.from(z);
  const bands = [], g = (a, y, x, w, h) => a[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let l = 1; l <= LV; l++) {
    const h = s >> 1, lo = new Float64Array(h * s), hi = new Float64Array(h * s);
    for (let y = 0; y < h; y++) for (let x = 0; x < s; x++) { const a = cur[2 * y * s + x], b = cur[(2 * y + 1) * s + x]; lo[y * s + x] = (a + b) / 2; hi[y * s + x] = b - a; }
    for (let y = 0; y < h; y++) for (let x = 0; x < s; x++) hi[y * s + x] -= pred(g(lo, y - 3, x, s, h), g(lo, y - 2, x, s, h), g(lo, y - 1, x, s, h), g(lo, y + 1, x, s, h), g(lo, y + 2, x, s, h), g(lo, y + 3, x, s, h));
    const split = src => {
      const a = new Float64Array(h * h), d = new Float64Array(h * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < h; x++) { const p = src[y * s + 2 * x], q = src[y * s + 2 * x + 1]; a[y * h + x] = (p + q) / 2; d[y * h + x] = q - p; }
        for (let x = 0; x < h; x++) d[y * h + x] -= pred(g(a, y, x - 3, h, h), g(a, y, x - 2, h, h), g(a, y, x - 1, h, h), g(a, y, x + 1, h, h), g(a, y, x + 2, h, h), g(a, y, x + 3, h, h));
      }
      return [a, d];
    };
    const [LL, HL] = split(lo), [LH, HH] = split(hi);
    bands[l] = [HL, LH, HH].map((c, b) => { const w = bandStep(st, l, b); return Int16Array.from(c, v => Math.sign(v) * Math.floor(Math.abs(v) / w + 0.4)); });
    cur = LL; s = h;
  }
  return { ll: Int32Array.from(cur, v => Math.round(v / llStep(st))), bands };
}

if (!isMainThread) {
  const { src, W, H, out, st, fine, jobs } = workerData, fd = fs.openSync(src, 'r');
  let bytes = 0, se = 0, cnt = 0, mx = 0;
  for (const [bx, by] of jobs) {
    const z = new Float32Array(B * B), row = Buffer.alloc(B * 4);
    for (let y = 0; y < B; y++) { fs.readSync(fd, row, 0, B * 4, ((by * B + y) * W + bx * B) * 4); z.set(new Float32Array(row.buffer, row.byteOffset, B), y * B); }
    const s = fine && bx >= fine[1] && bx <= fine[3] && by >= fine[2] && by <= fine[4] ? fine[0] : st;
    const b = C.packTerrain(z, B, s, quantize), u = C.unpackTerrain(b, 0);
    for (let i = 0; i < z.length; i++) {
      if ((z[i] > 0) !== (u.z[i] > 0)) throw new Error('kıyı çizgisi bozuldu');
      if (z[i] > 0) { const e = u.z[i] / 10 - z[i]; se += e * e; cnt++; if (Math.abs(e) > mx) mx = Math.abs(e); }
    }
    fs.writeFileSync(path.join(out, `${bx}_${by}.bin`), b); bytes += b.length;
  }
  require('worker_threads').parentPort.postMessage({ bytes, se, cnt, mx });
} else {
  const [src, W, H, out, st, ...fine] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const all = [], n = Math.max(1, Math.min(8, require('os').cpus().length - 1));
  for (let y = 0; y < H / B; y++) for (let x = 0; x < W / B; x++) all.push([x, y]);
  Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => {
    const w = new Worker(__filename, { workerData: { src, W: +W, H: +H, out, st: +st, fine: fine.length ? fine.map(Number) : null, jobs: all.filter((_, i) => i % n === k) } });
    w.on('message', ok); w.on('error', no);
  }))).then(r => {
    const t = r.reduce((a, b) => ({ bytes: a.bytes + b.bytes, se: a.se + b.se, cnt: a.cnt + b.cnt, mx: Math.max(a.mx, b.mx) }));
    console.log(path.basename(out), all.length, 'blok', (t.bytes / 1e6).toFixed(2), 'MB, RMS', Math.sqrt(t.se / t.cnt).toFixed(2), 'm, en fazla', t.mx.toFixed(1), 'm');
  });
}
