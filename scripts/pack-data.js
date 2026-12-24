#!/usr/bin/env node
/**
 * Sunucu tarafı paketleyici (metnow-sync.py çağırır): tarayıcının indireceği küçük dosyaları üretir.
 *   node scripts/pack-data.js now                  data/now.json    → data/now.bin (hazır Türkiye analizi) + data/places.json
 *   node scripts/pack-data.js ukmo <model.json>    Open-Meteo yanıtı → data/ukmo.bin (kayıpsız)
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

function packUkmo(file) {
  const src = readJson(file), hourly = {};
  for (const name of codec.UKMO_VARS) hourly[name] = src.points.map(p => p.hourly[name]);
  const bin = codec.packUkmo({ ...src, elevation: src.points.map(p => p.elevation || 0), hourly }), back = codec.unpackUkmo(bin), n = src.points.length;
  for (const name of codec.UKMO_VARS) {
    hourly[name].forEach((row, p) => src.time.forEach((_, h) => {
      const v = row[h], q = back.v[name][h * n + p], same = v === 360 && name.includes('direction') ? q === 0 : Math.abs(v - q) <= 1e-4 + Math.abs(v) * 1e-6;
      check(v == null ? Number.isNaN(q) : same, `${name} nokta ${p} saat ${h}: ${v} → ${q}`);
    }));
  }
  write('ukmo.bin', bin);
}

const [, , what, file] = process.argv;
try {
  if (what === 'now') packNow();
  else if (what === 'ukmo' && file) packUkmo(file);
  else throw new Error('Kullanım: pack-data.js now | ukmo <model.json>');
} catch (err) {
  console.error(String(err.stack || err).split('\n').slice(0, 3).join('\n'));
  process.exit(1);
}
