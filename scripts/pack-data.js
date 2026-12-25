#!/usr/bin/env node
/**
 * Sunucu tarafı paketleyici (metnow-sync.py çağırır): tarayıcının indireceği küçük dosyaları üretir.
 *   node scripts/pack-data.js now                  data/now.json    → data/now.bin (hazır Türkiye analizi) + data/places.json
 * Hesap ve kodlama siteyle aynı dosyalardan gelir (js/engine.js, js/codec.js). Her dosya yazılmadan önce
 * geri açılıp kaynağıyla karşılaştırılır; uyuşmazsa hata kodu döner ve eldeki dosya değişmez.
 */
const fs = require('fs'), path = require('path');
const codec = require('../js/codec.js');

const DATA = path.join(__dirname, '..', 'data');
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
function write(name, bytes) {
  const file = path.join(DATA, name);
  fs.writeFileSync(file + '.tmp', bytes);
  fs.renameSync(file + '.tmp', file);
  console.log(`${name}: ${Buffer.byteLength(bytes)} bayt`);
}
function check(ok, what) { if (!ok) throw new Error('Doğrulama başarısız: ' + what); }

function packNow() {
  globalThis.self = globalThis; // motor tarayıcı işçisi gibi yüklenir
  require('../js/scales.js');
  const engine = require('../js/engine.js');
  const src = readJson(path.join(DATA, 'now.json')), grid = engine.analyseStations(src.obs, 0, 1);
  const bin = codec.packNow(grid, src), back = codec.unpackNow(bin);
  for (const [name, limit] of [['T_SL', 0.03], ['TD_SL', 0.03], ['MSLP', 0.03], ['WIND_SCALAR', 0.06], ['CLOUD_COVER', 0.3]]) {
    check(grid.f[name].every((v, i) => Math.abs(v - back.f[name][i]) <= limit), name);
  }
  write('now.bin', bin);
  const places = new Map(src.obs.filter(o => o.n).map(o => [o.n, [o.n, +o.la.toFixed(3), +o.lo.toFixed(3)]]));
  write('places.json', JSON.stringify([...places.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1))));
}

const [, , what] = process.argv;
try {
  if (what === 'now') packNow();
  else throw new Error('Kullanım: pack-data.js now');
} catch (err) {
  console.error(String(err.stack || err).split('\n').slice(0, 3).join('\n'));
  process.exit(1);
}
