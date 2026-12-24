/* ==========================================================================
   Harita katmanı: işçi havuzu, 30 m arazi blokları, karo çizimi, önceden
   yükleme, rüzgâr okları / değer yazıları ve koyu altlık harita.
   Bütün hesap işçilerdedir; sayfa yalnızca hazır karoları ekrana koyar.
   ========================================================================== */

window.METFS_MAP = (function () {
  const { build: buildScale, KOCAELI, TURKEY, METFS_LAYERS, NOW_LAYERS } = window.METFS_SCALES;
  const Engine = window.METFS_ENGINE, TILE = Engine.TILE;
  const SELF = document.currentScript.src, script = name => new URL(name + new URL(SELF).search, SELF).href; // aynı sürüm klasöründen
  const PHONE = matchMedia('(pointer: coarse)').matches || innerWidth <= 768;
  const CORES = navigator.hardwareConcurrency || 4;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const abs = path => new URL(path, document.baseURI).href;
  const mercY = lat => 0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI);

  // ========================================================================
  // İŞÇİ HAVUZU
  // ========================================================================
  let callId = 0, pageScripts = null;
  const workers = Array.from({ length: PHONE ? clamp(CORES - 1, 1, 3) : clamp(CORES - 2, 2, 6) }, () => {
    const w = { calls: new Map(), tiles: 0, port: null };
    try {
      w.port = new Worker(script('worker.js'));
      w.port.onmessage = e => settle(w, e.data);
      w.port.onerror = () => runOnPage(w);
    } catch { runOnPage(w); }
    return w;
  });

  function settle(w, { id, data, error }) {
    const c = w.calls.get(id);
    if (!c) return;
    w.calls.delete(id);
    if (error) c.reject(new Error(error)); else c.resolve(data);
  }

  /** İşçi açılamazsa aynı kod sayfada, karo karo ve araya boşluk bırakarak çalışır. */
  function runOnPage(w) {
    if (w.onPage) return;
    w.onPage = true;
    pageScripts = pageScripts || ['codec.js', 'worker.js'].reduce((p, name) => p.then(() => new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = script(name); s.onload = ok; s.onerror = no;
      document.head.append(s);
    })), Promise.resolve());
    const run = msg => pageScripts.then(() => setTimeout(() => window.METFS_HANDLE(msg, m => settle(w, m))));
    w.port = { postMessage: run };
    for (const c of w.calls.values()) run(c.msg);
  }

  function call(w, cmd, args) {
    return new Promise((resolve, reject) => {
      const msg = { id: ++callId, cmd, ...args };
      w.calls.set(msg.id, { msg, resolve, reject });
      w.port.postMessage(msg);
    });
  }
  const freest = () => workers.reduce((a, b) => (b.calls.size < a.calls.size ? b : a));
  const broadcast = msg => workers.forEach(w => w.port.postMessage(msg));

  // Arazi blokları tek sırada bekler, boşalan işçi sıradakini alır: işçiler dengeli dolar, araya giren iş uzun beklemez
  const waiting = [];
  function terrainCall(args) {
    return new Promise((resolve, reject) => { waiting.push({ args, resolve, reject }); feedTerrain(); });
  }
  function feedTerrain() {
    for (let w = freest(); waiting.length && w.calls.size < 3; w = freest()) {
      const { args, resolve, reject } = waiting.shift();
      call(w, 'terrain', args).then(resolve, reject).finally(feedTerrain);
    }
  }

  // ========================================================================
  // ARAZİ: önceden sıkıştırılmış yükseklik blokları (1024×1024 hücre)
  // ========================================================================
  const SETS = {
    d12: { z: 12, x: 591 * 1024, y: 382 * 1024, nx: 8, ny: 8 }, // Marmara 30 m (Copernicus GLO-30)
    t10: { z: 10, x: 584 * 256, y: 376 * 256, nx: 14, ny: 8 },  // Türkiye
    t8: { z: 8, x: 146 * 256, y: 94 * 256, nx: 4, ny: 2 }       // Türkiye, uzak görünüm
  };
  const TERRAIN_LIMIT = (PHONE ? 40 : 144) * 1048576;
  const blocks = new Map(); // "d12/3_4/0" → { z: Uint16Array|null, since, failed, ready }
  const terrainUrl = (set, bx, by) => abs(`assets/terrain/${set}/${bx}_${by}.bin?v=1`);

  function loadBlock(set, bx, by, drop) {
    const key = `${set}/${bx}_${by}/${drop}`;
    let b = blocks.get(key);
    if (b) { blocks.delete(key); blocks.set(key, b); return b; }
    b = { z: null, failed: false, since: performance.now() };
    blocks.set(key, b);
    b.ready = terrainCall({ url: terrainUrl(set, bx, by), drop }).then(r => {
      b.z = r.z;
      let total = 0;
      for (const x of blocks.values()) total += x.z ? x.z.byteLength : 0;
      for (const [k, x] of blocks) { if (total <= TERRAIN_LIMIT) break; if (x.z && x !== b) { total -= x.z.byteLength; blocks.delete(k); } }
    }, () => {
      b.failed = true;
      setTimeout(() => { if (blocks.get(key) === b) blocks.delete(key); }, 15000); // sonra yeniden denensin
    }).then(requestUpdate);
    return b;
  }

  /** Karonun ihtiyacı olan hücre penceresi (kübik ara değer ve eğim için 2 hücre pay). */
  function cellRect(set, drop, ox, oy, S) {
    const k = (TILE * 2 ** (SETS[set].z - drop)) / S, lo = o => Math.floor((o + 0.5) * k - 0.5) - 2, hi = o => Math.ceil((o + TILE - 0.5) * k - 0.5) + 3;
    return { k, x0: lo(ox), y0: lo(oy), x1: hi(ox), y1: hi(oy) };
  }

  /** Penceredeki blokları gezer; kapsama dışı bloklar atlanır (deniz sayılır). */
  function blocksOf(set, drop, r) {
    const s = SETS[set], n = 1024 >> drop, X0 = s.x >> drop, Y0 = s.y >> drop, out = [];
    for (let by = Math.max(0, Math.floor((r.y0 - Y0) / n)); by <= Math.min(s.ny - 1, Math.floor((r.y1 - Y0) / n)); by++) {
      for (let bx = Math.max(0, Math.floor((r.x0 - X0) / n)); bx <= Math.min(s.nx - 1, Math.floor((r.x1 - X0) / n)); bx++) {
        out.push({ b: loadBlock(set, bx, by, drop), x: X0 + bx * n, y: Y0 + by * n, n });
      }
    }
    return out;
  }

  function cutWindow(r, list) {
    const w = r.x1 - r.x0 + 1, h = r.y1 - r.y0 + 1, a = new Uint16Array(w * h);
    for (const { b, x, y, n } of list) {
      const xa = Math.max(r.x0, x), xb = Math.min(r.x1 + 1, x + n);
      for (let j = Math.max(r.y0, y); j < Math.min(r.y1 + 1, y + n); j++) {
        const o = (j - y) * n - x;
        a.set(b.z.subarray(o + xa, o + xb), (j - r.y0) * w + xa - r.x0);
      }
    }
    return { a, w, h, x0: r.x0, y0: r.y0, k: r.k };
  }

  /** Karoya uygun arazi düzeyleri: önce ekran pikseline denk gelen (en çok 30 m), sonra kaba yedekler. */
  function levelsFor(ox, oy, S) {
    const want = clamp(Math.ceil(Math.log2(S / TILE) - 1e-6), 5, 12), out = [];
    if (want > 10) {
      const s = SETS.d12, r = cellRect('d12', 0, ox, oy, S);
      if (r.x0 >= s.x && r.y0 >= s.y && r.x1 < s.x + s.nx * 1024 && r.y1 < s.y + s.ny * 1024) out.push(['d12', 12 - want]);
    }
    if (want > 8) out.push(['t10', Math.max(0, 10 - want)]);
    out.push(['t8', Math.max(0, 8 - want)]);
    return out;
  }

  let coarseTimer = 0;
  /** → { level, win() } ya da null (arazi yolda, biraz bekle) */
  function terrainFor(ox, oy, S) {
    let loading = false;
    const levels = levelsFor(ox, oy, S);
    if (!shown && levels[0][0] === 'd12') levels.shift(); // açılışta birkaç kaba blok yeter; 30 m'lik bloklar harita görününce gelir
    for (const [set, drop] of levels) {
      const r = cellRect(set, drop, ox, oy, S), list = blocksOf(set, drop, r);
      if (list.every(e => e.b.z)) return { level: set + drop, win: () => cutWindow(r, list) };
      if (list.some(e => e.b.failed)) continue;
      loading = true;
      // İnce arazi 300 ms içinde gelmezse kaba arazi de istenir ve geçici olarak o gösterilir
      const late = performance.now() - Math.min(...list.filter(e => !e.b.z).map(e => e.b.since));
      if (late < 300) {
        coarseTimer = coarseTimer || setTimeout(() => { coarseTimer = 0; requestUpdate(); }, 320 - late);
        return null;
      }
    }
    return loading ? null : { level: 'yok', win: () => null };
  }

  /** Noktanın çevresinden, bellekteki en ince araziyle küçük pencere. */
  function pointWindow(lat, lon) {
    for (const set of ['d12', 't10', 't8']) {
      const s = SETS[set];
      for (let drop = 0; drop < 4; drop++) {
        const S = TILE * 2 ** (s.z - drop), n = 1024 >> drop, X = ((lon + 180) / 360) * S, Y = mercY(lat) * S;
        const bx = Math.floor((X - (s.x >> drop)) / n), by = Math.floor((Y - (s.y >> drop)) / n), b = blocks.get(`${set}/${bx}_${by}/${drop}`);
        if (!b || !b.z) continue;
        const x0 = Math.floor(X - 0.5) - 2, y0 = Math.floor(Y - 0.5) - 2, a = new Uint16Array(36);
        for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) a[j * 6 + i] = b.z[clamp(y0 + j - (s.y >> drop) - by * n, 0, n - 1) * n + clamp(x0 + i - (s.x >> drop) - bx * n, 0, n - 1)];
        return { a, w: 6, h: 6, x0, y0, S };
      }
    }
    return null;
  }

  /** Nokta kartı için o noktadaki en ince bloğu getirir. */
  function loadPointTerrain(lat, lon) {
    for (const set of ['d12', 't10']) {
      const s = SETS[set], S = TILE * 2 ** s.z, bx = Math.floor((((lon + 180) / 360) * S - s.x) / 1024), by = Math.floor((mercY(lat) * S - s.y) / 1024);
      if (bx >= 0 && by >= 0 && bx < s.nx && by < s.ny) return loadBlock(set, bx, by, 0).ready;
    }
    return Promise.resolve();
  }

  // ========================================================================
  // VERİ: canlı analiz, model, radar
  // ========================================================================
  const RADAR_PARAMS = new Set(['RADAR', 'PRECIP_TYPE', 'FOG', 'VISIBILITY']);
  const version = { now: 0, model: 0, radar: 0 }; // değişince eski karolar kendiliğinden geçersizleşir
  const hasData = { now: false, model: false };
  let radarSites = [], radarEpoch = 0, radarUsed = false;
  const radarState = new Map(); // site → { epoch, done }

  function forget(prefix) { for (const k of cache.keys()) if (k.startsWith(prefix)) cache.delete(k); }

  /** Canlı veri: hazır analiz (now.bin) açılır; ham gözlem dosyasıysa (now.json) iki işçide analiz edilir → { updatedEpochSec, radars } */
  async function setNow(buf) {
    const ready = String.fromCharCode(...new Uint8Array(buf, 0, 4)) === 'NOW1', team = workers.slice(0, ready ? 0 : 2);
    const parts = await Promise.all(ready ? [call(freest(), 'openNow', { buf })] : team.map((w, part) => call(w, 'analyse', { buf, part, parts: team.length })));
    const { nx, ny, t0Col, f, meta } = parts[0];
    for (let p = 1; p < parts.length; p++) {
      for (const name in f) for (let j = p; j < ny; j += parts.length) f[name].set(parts[p].f[name].subarray(j * nx, (j + 1) * nx), j * nx);
    }
    const data = { nx, ny, t0Col, f }, epochSec = meta.updatedEpochSec;
    Engine.setNow(data, epochSec);
    broadcast({ cmd: 'now', data, epochSec });
    radarSites = meta.radars; radarEpoch = epochSec;
    version.now++; hasData.now = true;
    forget('now|');
    requestUpdate();
    return meta;
  }

  /** Güncel model koşusunu yükler → { hours, t0, nowRef, runInitSec, updatedEpochSec } */
  async function setModel(url) {
    const data = await call(freest(), 'model', { url: abs(url), nowSec: Math.floor(Date.now() / 1000) });
    Engine.setForecast(data);
    broadcast({ cmd: 'forecast', data });
    version.model++; hasData.model = true;
    forget('model|');
    const { hours, t0, runInitSec, updatedEpochSec } = data.u;
    return { hours, t0, runInitSec, updatedEpochSec, nowRef: data.nowRef };
  }
  const modelHead = url => call(freest(), 'modelHead', { url: abs(url) });

  /** Eski tarayıcılarda (işçide OffscreenCanvas yok) radar resminin pikselleri sayfada çıkarılır. */
  async function radarPixels(url) {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    return { rgba: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
  }

  /** Kutuyu gören MGM radarlarını getirir; hepsi güncelse true, yoksa gelince yeniden çizilir. */
  function ensureRadars(box) {
    const missing = Engine.radarSitesFor(box).filter(s => radarSites.includes(s) && radarState.get(s)?.epoch !== radarEpoch);
    if (missing.length) {
      const epoch = radarEpoch;
      const jobs = missing.map(site => {
        const st = { epoch, map: null }, url = abs(`data/radar/${site}max15.jpg?t=${epoch}`);
        radarState.set(site, st);
        return st.ready = call(freest(), 'radar', { url })
          .then(async r => (r.needPixels ? call(freest(), 'radar', await radarPixels(url)) : r))
          .then(r => r.map, () => null)
          .then(map => { st.done = true; Engine.setRadar(site, map); broadcast({ cmd: 'radarMap', site, map }); });
      });
      Promise.all(jobs).then(() => {
        version.radar++;
        for (const p of RADAR_PARAMS) forget(`now|${p}|`);
        requestUpdate();
      });
    }
    return Engine.radarSitesFor(box).every(s => !radarSites.includes(s) || radarState.get(s)?.done);
  }
  const radarsReady = box => Promise.all(Engine.radarSitesFor(box).map(s => radarState.get(s)?.ready));

  // ========================================================================
  // KATMAN: iki harita tuvali (biri görünür, öteki hazırlanır) + üstünde ok/yazı tuvali
  // ========================================================================
  const CACHE_LIMIT = PHONE ? 480 : 1100; // karo (64 KB)
  const cache = new Map();   // karo anahtarı → { idx, vals, uv, at, wind }
  const busyKeys = new Set();
  let map, ui, front, back, decor; // görünen tuval, hazırlanan tuval, ok ve yazı tuvali
  let target = null, nextHour = null, pending = null, shown = null, zooming = null;
  let queue = [], idle = [], updateRaf = 0, paintRaf = 0, preloadTimer = 0, busySince = 0, busyShown = false;
  let prepared = '', moving = false; // son hazırlanan görünüm; harita şu an hareket ediyor mu
  const image = new ImageData(TILE, TILE), pixels = new Uint32Array(image.data.buffer);

  const RELIEF = { mode: 'arazi', param: 'RELIEF', hour: 0 }; // katmandan ve saatten bağımsız: konum başına bir kez çizilir
  const contentKey = c => `${c.mode}|${c.param}|${c.hour}|${version[c.mode]}${c.mode === 'now' && RADAR_PARAMS.has(c.param) ? '.' + version.radar : ''}`;
  const tileKey = (content, f, t, level) => `${content}|${f.S}|${t.x},${t.y}|${level}`;

  function makeFrame(content, { center, zoom }) {
    const ratio = Math.min(devicePixelRatio || 1, 2), S = 256 * 2 ** zoom * ratio, size = map.getSize(), c = map.project(center, zoom);
    const vx = (c.x - size.x / 2) * ratio, vy = (c.y - size.y / 2) * ratio, vw = size.x * ratio, vh = size.y * ratio;
    // Görünümün her yanında en az bir karoluk pay: kaydırınca hazır harita gelir
    const nx = Math.ceil(vw / TILE) + 3, ny = Math.ceil(vh / TILE) + 3, x0 = Math.floor(vx / TILE) - 1, y0 = Math.floor(vy / TILE) - 1;
    const d = content.mode === 'now' ? TURKEY : KOCAELI;
    const dx0 = ((d.LON_MIN + 180) / 360) * S, dx1 = ((d.LON_MAX + 180) / 360) * S, dy0 = mercY(d.LAT_MAX) * S, dy1 = mercY(d.LAT_MIN) * S;
    const tiles = [];
    for (let y = y0; y < y0 + ny; y++) for (let x = x0; x < x0 + nx; x++) {
      const X = x * TILE, Y = y * TILE;
      tiles.push({
        x, y, key: null, rkey: null,
        out: X >= dx1 || X + TILE <= dx0 || Y >= dy1 || Y + TILE <= dy0,
        vis: X < vx + vw && X + TILE > vx && Y < vy + vh && Y + TILE > vy,
        d: Math.hypot(X + TILE / 2 - vx - vw / 2, Y + TILE / 2 - vy - vh / 2)
      });
    }
    tiles.sort((a, b) => b.vis - a.vis || a.d - b.d);
    return { content, key: contentKey(content), zoom, ratio, S, x0, y0, nx, ny, tiles, edge: [dx0, dy0, dx1, dy1].map(Math.round) };
  }

  function viewBox(pad = 0) {
    const b = map.getBounds().pad(pad);
    return { s: b.getSouth(), n: b.getNorth(), w: b.getWest(), e: b.getEast() };
  }

  // Ok ve yazılar dünyaya sabit bir ızgarada durur: kaydırınca haritayla birlikte gider
  const LABEL_STEP = PHONE ? 76 : 68, ARROW_STEP = PHONE ? 54 : 40;
  function anchors(t, step) {
    const out = [], X = t.x * TILE, Y = t.y * TILE, first = o => Math.ceil(o / step - 0.5);
    for (let m = first(Y); (m + 0.5) * step < Y + TILE; m++) for (let k = first(X); (k + 0.5) * step < X + TILE; k++) out.push(Math.floor((k + 0.5) * step) - X, Math.floor((m + 0.5) * step) - Y);
    return out.map(v => clamp(v, 0, TILE - 1));
  }

  const cached = key => { const r = cache.get(key); if (r) { cache.delete(key); cache.set(key, r); } return r; };

  /** Karonun ve arazi kabartmasının anahtarlarını belirler; çizilmesi gereken işleri döndürür. */
  function plan(content, f, t) {
    const ox = t.x * TILE, oy = t.y * TILE, name = level => { t.key = tileKey(f.key, f, t, level); t.rkey = ui.relief ? tileKey('arazi', f, t, level) : null; };
    const missing = () => [[t.rkey, RELIEF], [t.key, content]].filter(([key]) => key && !cached(key));
    const [set, drop] = levelsFor(ox, oy, f.S)[0];
    name(set + drop);
    if (!missing().length) return [];
    const g = terrainFor(ox, oy, f.S);
    if (!g) return [];
    name(g.level);
    return missing().filter(([key]) => !busyKeys.has(key)).map(([key, c]) => ({ key, content: c, f, t, win: g.win }));
  }
  const drawn = t => cache.has(t.key) && (!t.rkey || cache.has(t.rkey));

  function requestUpdate() {
    if (!updateRaf && map) updateRaf = requestAnimationFrame(() => { updateRaf = 0; update(); });
  }

  /** Görünüm, içerik ya da veri değişince: eksik karoları sıraya koyar. */
  function update() {
    if (!target || !hasData[target.mode]) return;
    if (target.mode === 'now' && RADAR_PARAMS.has(target.param)) {
      radarUsed = true;
      if (!ensureRadars(viewBox()) && (!shown || shown.key !== contentKey(target))) { setBusy(true); return; } // resimler gelince yeniden çağrılır
    }
    pending = makeFrame(target, zooming || { center: map.getCenter(), zoom: map.getZoom() });
    queue = [];
    if (idle.length) { idle = []; prepared = ''; } // yarım kalan hazırlık sonra sürer
    for (const t of pending.tiles) {
      if (!t.out) queue.push(...plan(target, pending, t));
    }
    pump();
    commit();
  }

  /** Boştaki işçilere iş verir. Harita hareket ederken yalnız ekranın karoları çizilir, hazırlık bekler. */
  function pump() {
    for (;;) {
      while (!queue.length && !moving && typeof idle[0] === 'function') idle.unshift(...idle.shift()());
      const job = queue[0] || (!moving && idle[0]);
      if (!job) { if (!busyKeys.size) afterRender(); return; }
      const w = workers.reduce((a, b) => (b.tiles < a.tiles ? b : a));
      if (w.tiles >= (queue.length ? 2 : 1)) return;
      if (queue.length) queue.shift(); else idle.shift();
      if (busyKeys.has(job.key) || cache.has(job.key)) continue;
      render(w, job);
    }
  }

  function render(w, { key, content, f, t, win }) {
    const labels = content !== RELIEF, at = labels ? anchors(t, LABEL_STEP * f.ratio) : [], wind = labels ? anchors(t, ARROW_STEP * f.ratio) : [];
    w.tiles++;
    busyKeys.add(key);
    call(w, 'tile', { req: { isNow: content.mode === 'now', hour: content.hour, param: content.param, S: f.S, ox: t.x * TILE, oy: t.y * TILE, w: TILE, h: TILE, win: win(), at, wind } }).then(r => {
      cache.set(key, { ...r, at, wind });
      while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
      for (const v of r.vals) { const text = ui.format(content.param, v); if (text) sprite(text, f.ratio); } // yazılar karolar geldikçe hazırlanır, hepsi bir kareye yığılmaz
    }, () => { cache.set(key, { idx: null, vals: [], uv: [], at: [], wind: [] }); }).then(() => { // hata veren karo boş kalır, harita beklemez
      w.tiles--;
      busyKeys.delete(key);
      commit();
      pump();
    });
  }

  const NO_DATA = new Uint8Array(TILE * TILE), shaded = new Map();
  /** Katman paletinin 32 ışık düzeyi: [düzey << 8 | renk dizini]. Verisiz piksellerde yalnız hafif gölge kalır. */
  function shadedPalette(param) {
    let out = shaded.get(param);
    if (out) return out;
    const base = buildScale(param).palette;
    out = new Uint32Array(32 * 256);
    const ch = new Uint8ClampedArray(out.buffer), src = new Uint8ClampedArray(base.buffer);
    for (let level = 0, o = 0; level < 32; level++) {
      const f = (level - 16) / 16, dark = 1 + Math.min(0, f) * 0.38, light = Math.max(0, f) * 0.2;
      for (let i = 0; i < 256; i++, o += 4) {
        if (!src[i * 4 + 3]) { ch[o] = ch[o + 1] = ch[o + 2] = f > 0 ? 255 : 0; ch[o + 3] = Math.abs(f) * (f > 0 ? 34 : 80); continue; }
        for (let c = 0; c < 3; c++) { const v = src[i * 4 + c] * dark; ch[o + c] = v + (255 - v) * light; }
        ch[o + 3] = src[i * 4 + 3];
      }
    }
    shaded.set(param, out);
    return out;
  }

  // Aynı içerik, yakınlık ve boyut: yalnızca konum farklı olabilir
  const sameView = (a, b) => Boolean(a && b) && a.key === b.key && a.zoom === b.zoom && a.ratio === b.ratio && a.nx === b.nx && a.ny === b.ny;

  /**
   * Tuvali kareye hazırlar: aynı görünüm kaydıysa pikseller yerinde ötelenir, değilse temizlenir.
   * buf = { el, ctx, f: üzerindeki kare, done: "x,y" → orada çizili olan }
   */
  function prepare(buf, f) {
    const o = buf.f, w = f.nx * TILE, h = f.ny * TILE;
    if (!sameView(o, f)) {
      if (buf.el.width !== w || buf.el.height !== h) { buf.el.width = w; buf.el.height = h; } else buf.ctx.clearRect(0, 0, w, h);
      buf.el.style.width = `${w / f.ratio}px`; buf.el.style.height = `${h / f.ratio}px`;
      buf.done.clear();
    } else if (o.x0 !== f.x0 || o.y0 !== f.y0) {
      buf.ctx.globalCompositeOperation = 'copy';
      buf.ctx.drawImage(buf.el, (o.x0 - f.x0) * TILE, (o.y0 - f.y0) * TILE);
      buf.ctx.globalCompositeOperation = 'source-over';
      for (const k of buf.done.keys()) { const [x, y] = k.split(','); if (x < f.x0 || y < f.y0 || x >= f.x0 + f.nx || y >= f.y0 + f.ny) buf.done.delete(k); }
    }
    buf.f = f;
  }

  function commit() {
    if (pending && !paintRaf) paintRaf = requestAnimationFrame(paint);
  }

  function paintTile(ctx, f, t, palette) {
    const r = cache.get(t.key), relief = t.rkey ? cache.get(t.rkey).idx : null, X = (t.x - f.x0) * TILE, Y = (t.y - f.y0) * TILE;
    if (!r.idx && !relief) { ctx.clearRect(X, Y, TILE, TILE); return; }
    const idx = r.idx || NO_DATA;
    if (relief) for (let i = 0; i < pixels.length; i++) pixels[i] = palette[relief[i] << 8 | idx[i]];
    else for (let i = 0; i < pixels.length; i++) pixels[i] = palette[4096 | idx[i]]; // 16 = düz yer
    ctx.putImageData(image, X, Y);
    // Alan sınırının dışında kabartma kalmasın
    const [ex0, ey0, ex1, ey1] = f.edge, tx = t.x * TILE, ty = t.y * TILE;
    if (ex0 > tx) ctx.clearRect(X, Y, ex0 - tx, TILE);
    if (ex1 < tx + TILE) ctx.clearRect(X + ex1 - tx, Y, tx + TILE - ex1, TILE);
    if (ey0 > ty) ctx.clearRect(X, Y, TILE, ey0 - ty);
    if (ey1 < ty + TILE) ctx.clearRect(X, Y + ey1 - ty, TILE, ty + TILE - ey1);
  }

  /**
   * Hazır karoları ekrana koyar; kare başına en çok birkaç milisaniye çalışır. Yeni içerik ya da yakınlık arkadaki
   * gizli tuvalde birikir, görünen alan tamamlanınca iki tuval yer değiştirir: harita parça parça değişmez.
   */
  function paint() {
    paintRaf = 0;
    const f = pending;
    if (!f) return;
    const same = sameView(shown, f), buf = same ? front : back, until = performance.now() + (map._animatingZoom ? 4 : 7);
    if (same && map._animatingZoom) return;
    prepare(buf, f);
    if (same) { shown = f; place(); }
    const palette = shadedPalette(f.content.param);
    let more = false, missing = false, changed = false;
    for (const t of f.tiles) { // görünenler önce, ortadan dışa
      const pos = `${t.x},${t.y}`;
      if (t.out) { if (buf.done.delete(pos)) buf.ctx.clearRect((t.x - f.x0) * TILE, (t.y - f.y0) * TILE, TILE, TILE); continue; }
      const look = t.key + (t.rkey ? '+' : '');
      if (buf.done.get(pos) === look) continue;
      if (!drawn(t)) { if (t.vis) missing = true; continue; } // yenisi gelene kadar eldeki kalır
      if (changed && performance.now() > until) { more = true; if (t.vis) missing = true; break; }
      paintTile(buf.ctx, f, t, palette);
      buf.done.set(pos, look);
      changed = true;
    }
    if (more) commit();
    if (same) {
      if (!missing) setBusy(false);
      drawDecorSoon();
      if (!more) pump();
      return;
    }
    if (missing || map._animatingZoom) { setBusy(true); return; }
    const first = !shown;
    [front, back] = [back, front];
    shown = f;
    front.el.style.visibility = 'visible'; back.el.style.visibility = 'hidden';
    place();
    setBusy(false);
    drawDecorSoon();
    ui.onCommit(f.content);
    if (first) requestUpdate(); // ilk harita ekranda: şimdi ince arazi istenir
    if (nextHour !== null) { const h = nextHour; nextHour = null; show({ ...target, hour: h }); }
    if (!more) pump();
  }

  /** Tuvalleri haritadaki yerine koyar (kaydırma, yakınlaştırma canlandırması ve iki parmak hareketi için). */
  function place(center, zoom) {
    if (!shown) return;
    const z = zoom ?? map.getZoom(), origin = center ? map._getNewPixelOrigin(center, z) : map.getPixelOrigin();
    for (const { el, f } of [front, decor]) {
      if (!f) continue;
      const scale = map.getZoomScale(z, f.zoom), p = L.point(f.x0, f.y0).multiplyBy((TILE / f.ratio) * scale).subtract(origin);
      if (scale === 1 && !center) { // piksel sınırına oturt: kesirli ekran ölçeğinde de net
        const pane = map._getMapPanePos(), dpr = devicePixelRatio || 1;
        p.x = Math.round((p.x + pane.x) * dpr) / dpr - pane.x;
        p.y = Math.round((p.y + pane.y) * dpr) / dpr - pane.y;
      }
      L.DomUtil.setTransform(el, p, scale);
    }
  }

  function setBusy(on) {
    if (!on) busySince = 0; else if (!busySince) { busySince = performance.now(); setTimeout(() => { if (busySince) setBusy(true); }, 260); }
    const show = on && performance.now() - busySince > 250;
    if (show !== busyShown) ui.onBusy(busyShown = show);
  }

  // ---- Oklar ve değer yazıları ----
  const sprites = new Map();
  /** Yazılar bir kez çizilip resim olarak saklanır (yüzlerce yazı ~1 ms). */
  function sprite(text, ratio) {
    let s = sprites.get(text);
    if (s) return s;
    if (sprites.size > 1500) sprites.clear();
    s = document.createElement('canvas');
    // İşlemcide çizilir: ekran kartında ilk kez kullanılan harfler bazen eksik çıkıyordu
    const g = s.getContext('2d', { willReadFrequently: true }), font = `600 ${PHONE ? 11 : 11.5}px Poppins, sans-serif`;
    g.font = font;
    s.width = Math.ceil((g.measureText(text).width + 8) * ratio); s.height = Math.ceil(18 * ratio);
    g.scale(ratio, ratio);
    g.font = font; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(8, 12, 20, 0.90)'; g.lineWidth = 3;
    g.strokeText(text, 4, 9.5);
    g.fillStyle = '#FFFFFF';
    g.fillText(text, 4, 9.5);
    sprites.set(text, s);
    return s;
  }

  let decorRaf = 0;
  function drawDecorSoon() { decorRaf = decorRaf || requestAnimationFrame(() => { decorRaf = 0; drawDecor(); }); }

  /** fresh: ayarlar ya da yazı tipi değişti, baştan çiz. Kaydırmada yalnızca yeni açılan karoların ok ve yazıları eklenir. */
  function drawDecor(fresh) {
    const f = shown;
    if (!f || map._animatingZoom) return; // canlandırma bitince yeniden çağrılır
    if (fresh) decor.f = null;
    prepare(decor, f);
    let tiles = f.tiles.filter(t => !t.out && cache.has(t.key));
    // İnce arazi gelince değerler çok az değişir: hepsi hazır olunca bir kez yenilenir
    if (!busyKeys.size && tiles.some(t => (decor.done.get(`${t.x},${t.y}`) ?? t.key) !== t.key)) { decor.f = null; prepare(decor, f); }
    tiles = tiles.filter(t => !decor.done.has(`${t.x},${t.y}`)).map(t => { decor.done.set(`${t.x},${t.y}`, t.key); return [t, cache.get(t.key)]; });
    place();
    const g = decor.ctx, r = f.ratio;
    const half = LABEL_STEP * r * 0.5, near = v => { const m = (((v - half) % (half * 2)) + half * 2) % (half * 2); return Math.min(m, half * 2 - m); };
    if (ui.arrows) {
      g.beginPath();
      for (const [t, c] of tiles) {
        for (let k = 0; k < c.wind.length; k += 2) {
          const u = c.uv[k], v = c.uv[k + 1], spd = Math.hypot(u, v), gx = t.x * TILE + c.wind[k], gy = t.y * TILE + c.wind[k + 1];
          if (!(spd >= 1.5) || (ui.values && near(gx) < 22 * r && near(gy) < 14 * r)) continue; // yazının altına ok konmaz
          const ux = u / spd, uy = -v / spd, len = clamp(7 + spd * 0.22, 8, 18) * 0.5 * r, x = gx - f.x0 * TILE, y = gy - f.y0 * TILE, a = 4.5 * r, b = 3.5 * r;
          const x1 = x + ux * len, y1 = y + uy * len;
          g.moveTo(x - ux * len, y - uy * len); g.lineTo(x1, y1);
          g.moveTo(x1 - ux * a - uy * b, y1 - uy * a + ux * b); g.lineTo(x1, y1); g.lineTo(x1 - ux * a + uy * b, y1 - uy * a - ux * b);
        }
      }
      g.lineCap = g.lineJoin = 'round';
      g.strokeStyle = 'rgba(10, 16, 26, 0.82)'; g.lineWidth = 2.8 * r; g.stroke();
      g.strokeStyle = 'rgba(242, 247, 255, 0.96)'; g.lineWidth = 1.45 * r; g.stroke();
    }
    if (ui.values) {
      for (const [t, c] of tiles) {
        for (let k = 0; k < c.vals.length; k++) {
          const text = ui.format(f.content.param, c.vals[k]);
          if (!text) continue;
          const s = sprite(text, r);
          g.drawImage(s, Math.round((t.x - f.x0) * TILE + c.at[k * 2] - s.width / 2), Math.round((t.y - f.y0) * TILE + c.at[k * 2 + 1] - s.height / 2));
        }
      }
    }
    decor.el.style.opacity = 1;
  }

  // ========================================================================
  // ÖNCEDEN YÜKLEME: harita boştayken komşu saatler ve diğer katmanlar hazırlanır
  // ========================================================================
  function afterRender() {
    if (preloadTimer || !shown || pending !== shown) return;
    ui.onIdle();
    if (shown.tiles.some(t => !t.out && cache.has(t.key) && decor.done.get(`${t.x},${t.y}`) !== t.key)) drawDecorSoon();
    preloadTimer = setTimeout(() => { preloadTimer = 0; if (!moving && !queue.length && !idle.length && !busyKeys.size && !document.hidden) preload(); }, 250);
  }

  function preload() {
    const f = shown, { mode, param, hour } = f.content, sign = `${f.key}|${f.S}|${f.x0},${f.y0}|${hasData.model}|${version.radar}`;
    if (sign === prepared || !f.tiles.some(t => t.vis && !t.out)) return;
    prepared = sign;
    const list = [];
    if (mode === 'model') {
      const other = METFS_LAYERS.filter(p => p !== param);
      const hours = (ui.playing ? [3, 6, 9] : PHONE ? [1, 2, 3, -1] : [1, 2, 3, -1, 4, 5, 6, -2, 9, 12]).map(d => hour + d).filter(h => h >= 0 && h < ui.hours);
      hours.slice(0, 3).forEach(h => list.push({ mode, param, hour: h }));
      if (!ui.playing) other.slice(0, PHONE ? 3 : 99).forEach(p => list.push({ mode, param: p, hour }));
      hours.slice(3).forEach(h => list.push({ mode, param, hour: h }));
    } else {
      // Radar resimleri telefonda yalnız gerekince iner; PC'de bir kez hazırlanır, radar kullanıldıysa güncel tutulur
      const radar = !PHONE && (radarUsed || !radarState.size) && ensureRadars(viewBox());
      NOW_LAYERS.filter(p => p !== param && (radar || !RADAR_PARAMS.has(p))).slice(0, PHONE ? 4 : 99).forEach(p => list.push({ mode, param: p, hour: 0 }));
      if (hasData.model) list.push({ mode: 'model', param: 'TEMPERATURE', hour: ui.hourNow });
    }
    // Ekrandaki haritanın karoları (kabartma ve kenar payı dahil) depoda kalır, artan yere görünen alan kadar harita sığdırılır
    const inside = f.tiles.filter(t => !t.out), room = (CACHE_LIMIT * 0.9 - inside.length * 2) / inside.filter(t => t.vis).length;
    idle = list.slice(0, Math.max(0, Math.floor(room))).flatMap(content => {
      const g = makeFrame(content, { center: map.getCenter(), zoom: map.getZoom() });
      return g.tiles.filter(t => t.vis && !t.out).map(t => () => plan(content, g, t));
    });
    pump();
    prefetchTerrain();
  }

  // 30 m arazi dosyaları da boş zamanda, düşük öncelikle tarayıcı deposuna alınır (yakınlaşınca beklenmez)
  let prefetching = false;
  async function prefetchTerrain() {
    if (prefetching || navigator.connection?.saveData || navigator.connection?.type === 'cellular') return; // mobil veride yalnız bakılan yer iner
    prefetching = true;
    const c = map.getCenter(), s = SETS.d12, S = TILE * 4096, cx = (((c.lng + 180) / 360) * S - s.x) / 1024 - 0.5, cy = (mercY(c.lat) * S - s.y) / 1024 - 0.5, list = [];
    for (let by = 0; by < s.ny; by++) for (let bx = 0; bx < s.nx; bx++) list.push([Math.hypot(bx - cx, by - cy), terrainUrl('d12', bx, by)]);
    list.sort((a, b) => a[0] - b[0]);
    for (const [, url] of list.filter(e => !PHONE || e[0] < 2.3)) {
      while (queue.length || document.hidden) await new Promise(r => setTimeout(r, 1000));
      if (await call(freest(), 'keepTerrain', { url }).catch(() => true) === false) return; // tarayıcı deposu yok
    }
  }

  // ========================================================================
  // KOYU ALTLIK: OSM karolarının renk paleti indirilirken koyulaştırılır.
  // CSS/SVG filtresi olmadığından kaydırırken ekran kartına ek yük bindirmez.
  // ========================================================================
  const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
  const DARK = [[0.5403, -1.3446, -0.1357, 0.9255, 16], [-0.3997, -0.4046, -0.1357, 0.9333, 20], [-0.3997, -1.3446, 0.8043, 0.9569, 27]];

  /** Paletli PNG'nin PLTE bölümünü yerinde koyulaştırır; palet yoksa false. */
  function darkenPng(png) {
    const dv = new DataView(png.buffer);
    for (let p = 8; p + 12 < png.length;) {
      const len = dv.getUint32(p), type = dv.getUint32(p + 4), end = p + 8 + len;
      if (type === 0x49444154) return false; // IDAT: palet yok
      if (type === 0x504C5445) {
        for (let i = p + 8; i < end; i += 3) {
          const r = png[i], g = png[i + 1], b = png[i + 2];
          DARK.forEach((m, k) => { png[i + k] = Math.round(clamp(m[0] * r + m[1] * g + m[2] * b + m[3] * 255, 0, 255) * 0.78 + m[4] * 0.22); });
        }
        let crc = -1;
        for (let i = p + 4; i < end; i++) crc = CRC[(crc ^ png[i]) & 255] ^ (crc >>> 8);
        dv.setUint32(end, ~crc >>> 0);
        return true;
      }
      p = end + 4;
    }
    return false;
  }

  const DarkTiles = L.GridLayer.extend({
    /** Ekranın biraz dışındaki karolar da istenir: kaydırırken kenarda boşluk görünmez. */
    _getTiledPixelBounds(center) {
      const b = L.GridLayer.prototype._getTiledPixelBounds.call(this, center), pad = PHONE ? 64 : 192;
      return L.bounds(b.min.subtract([pad, pad]), b.max.add([pad, pad]));
    },
    createTile({ x, y, z }, done) {
      const img = document.createElement('img'), url = `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, stop = new AbortController();
      img.alt = '';
      img.stop = () => stop.abort();
      const showAs = src => { img.onload = () => { if (src !== url) URL.revokeObjectURL(src); done(null, img); }; img.onerror = () => done(new Error('karo'), img); img.src = src; };
      fetch(url, { signal: stop.signal }).then(r => { if (!r.ok) throw r; return r.arrayBuffer(); }).then(buf => {
        const png = new Uint8Array(buf);
        if (!darkenPng(png)) img.classList.add('needs-filter');
        showAs(URL.createObjectURL(new Blob([png], { type: 'image/png' })));
      }).catch(() => { if (!stop.signal.aborted) { img.classList.add('needs-filter'); showAs(url); } });
      return img;
    }
  });

  // ========================================================================
  // DIŞ ARAYÜZ
  // ========================================================================
  /** İçeriği gösterir; view verilirse (uçuş canlandırması) varılacak görünüm şimdiden çizilir. */
  function show(content, view) {
    // Saat kaydırıcısı hızlı sürüklenirken başlayan kare bitirilir, sonra en son saate atlanır
    const running = pending && shown && pending.key !== shown.key && pending.key === contentKey(pending.content) && pending.content.mode === 'model' && content.mode === 'model' && pending.content.param === content.param;
    if (running && content.hour !== pending.content.hour) { nextHour = content.hour; return; }
    nextHour = null;
    if (view) zooming = view;
    target = { ...content };
    requestUpdate();
  }

  function create(leafletMap, options) {
    map = leafletMap;
    ui = { opacity: 0.76, arrows: true, values: true, relief: true, playing: false, hours: 0, hourNow: 0, ...options };
    new DarkTiles({ maxNativeZoom: 18, maxZoom: 20, keepBuffer: PHONE ? 2 : 3, updateWhenIdle: PHONE, updateWhenZooming: false }).on('tileunload', e => e.tile.stop()).addTo(map);
    L.rectangle([[KOCAELI.LAT_MIN, KOCAELI.LON_MIN], [KOCAELI.LAT_MAX, KOCAELI.LON_MAX]], { className: 'model-outline', interactive: false, fill: false, weight: 1.4, color: '#8AB4F8', opacity: 0.53 }).addTo(map);

    const pane = map.createPane('weather');
    const layer = name => { const el = L.DomUtil.create('canvas', 'leaflet-zoom-animated ' + name, pane); return { el, ctx: el.getContext('2d'), f: null, done: new Map() }; };
    [front, back, decor] = ['weather', 'weather', 'weather-decor'].map(layer);
    front.el.style.opacity = back.el.style.opacity = ui.opacity;

    map.on('movestart', () => { moving = true; });
    map.on('moveend', () => { moving = false; });
    map.on('click', () => { if (zooming && !map._animatingZoom) map.fire('zoomend').fire('moveend'); }); // dokunuşla kesilen uçuşta Leaflet bitiş olayı göndermez
    map.on('zoomstart', () => { decor.el.style.opacity = 0; });
    map.on('zoomanim', e => { zooming = { center: e.center, zoom: e.zoom }; place(e.center, e.zoom); update(); });
    map.on('zoom', () => { if (!map._animatingZoom) place(map.getCenter(), map.getZoom()); });
    map.on('zoomend dragstart', () => { zooming = null; });
    map.on('moveend viewreset', () => { if (map._animatingZoom) return; zooming = null; place(); decor.el.style.opacity = 1; requestUpdate(); });
    map.on('move', () => {
      // Kaydırırken karo sınırı geçildikçe yeni karolar istenir
      if (!shown || map._animatingZoom || map.getZoom() !== shown.zoom) return;
      const o = map.containerPointToLayerPoint([0, 0]).add(map.getPixelOrigin()).multiplyBy(shown.ratio / TILE);
      if (Math.floor(o.x) - 1 !== pending.x0 || Math.floor(o.y) - 1 !== pending.y0) requestUpdate();
    });
    map.on('resize', requestUpdate);
    document.fonts?.ready.then(() => { sprites.clear(); drawDecor(true); });
    // Görünen yerin arazisi, veriler inerken yüklenmeye başlar
    makeFrame({ mode: 'now' }, { center: map.getCenter(), zoom: map.getZoom() }).tiles.forEach(t => { if (t.vis && !t.out) terrainFor(t.x * TILE, t.y * TILE, 256 * 2 ** map.getZoom() * Math.min(devicePixelRatio || 1, 2)); });
  }

  /** Tek noktanın değerleri (sayfada, anında): { elev, sea, u, v, gust, mslp, val: {katman: değer} } */
  const evalPoint = (content, lat, lon, params) => Engine.evalPoint({ isNow: content.mode === 'now', hour: content.hour, lat, lon, win: pointWindow(lat, lon), params });

  return {
    PHONE, create, show, setNow, setModel, modelHead, evalPoint, loadPointTerrain, ensureRadars, radarsReady,
    isBusy: () => pending !== shown,
    set(options) {
      Object.assign(ui, options);
      front.el.style.opacity = back.el.style.opacity = ui.opacity;
      if ('arrows' in options || 'values' in options) drawDecor(true);
      if ('relief' in options) requestUpdate();
    }
  };
})();
