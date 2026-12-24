/* ==========================================================================
   METFS 1 KM & METFS NOW — Map Overlay, Forecast Table & Skew-T Renderer
   ========================================================================== */

window.METFS_RENDERER = (function () {
  const { PrecipTypeCode, build: buildScale, rgbaCss } = window.METFS_SCALES;
  const { KOCAELI, SKEWT_LEVELS, calcDewpoint } = window.METFS_ENGINE;

  const MONTHS_SHORT_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const MONTHS_FULL_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const DAYS_SHORT_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const DAYS_FULL_TR = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

  function toTrDate(epochSec) {
    return new Date((epochSec + 3 * 3600) * 1000);
  }

  function formatTurkishTime(epochSec) {
    if (!epochSec) return '--:--';
    const d = toTrDate(epochSec);
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const mon = MONTHS_SHORT_TR[d.getUTCMonth()];
    const day = DAYS_SHORT_TR[d.getUTCDay()];
    const hh = String(d.getUTCHours()).padStart(2, '0');
    return `${dd} ${mon} ${day} • ${hh}:00`;
  }

  function formatNowClock(epochSec) {
    if (!epochSec) return '--:--';
    const d = toTrDate(epochSec);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} TSİ`;
  }

  function compassTr(deg) {
    const dirs = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];
    const idx = Math.floor((((deg % 360) + 360) % 360) / 45 + 0.5) & 7;
    return dirs[idx];
  }

  function fmt1(v) {
    return (v == null || Number.isNaN(v)) ? '—' : v.toFixed(1).replace('.', ',');
  }

  // ---- Windy-Style Progressive HiDPI 1 cm Viewport Renderer (Dynamic Auto-Legend) ----
  function createViewportJob(map, state, maxPixels, dprBoost, forcedScale) {
    const Engine = window.METFS_ENGINE;
    const isNow = state.isNow;
    const paramId = state.selectedParameter;
    const baseGrid = isNow ? state.nowData?.trGrid : state.activeGrid;
    const fineGrid = null;
    if (!baseGrid) return null;

    const geo = viewportGeometry(map, baseGrid.domain, maxPixels, dprBoost);
    if (!geo) return null;
    const { s, n, w, e, cw, ch, lats, lons } = geo;
    const demZ = Engine.resolveDemZoom(map.getBounds(), map.getZoom(), !isNow);

    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    const imgData = ctx.createImageData(cw, ch);

    const baseLut = Engine.createGridLUT(baseGrid, lats, lons);
    const useMarmara = Boolean(fineGrid && map.getZoom() >= 8.5);
    const fineLut = useMarmara ? Engine.createGridLUT(fineGrid, lats, lons) : null;

    return {
      isNow, paramId, baseLut, fineLut, useMarmara,
      domain: { LAT_MIN: s, LAT_MAX: n, LON_MIN: w, LON_MAX: e },
      cw, ch, demZ,
      scale: forcedScale || null,
      vals: forcedScale ? null : new Float32Array(cw * ch),
      vMin: Infinity, vMax: -Infinity,
      lons, lats, c, ctx, imgData,
      rowZ: new Float32Array(cw),
      rowSlopeY: new Float32Array(cw),
      rowSlopeX: new Float32Array(cw),
      nextRow: 0
    };
  }

  function viewportGeometry(map, dom, maxPixels, dprBoost) {
    const mapBounds = map.getBounds();
    const s = Math.max(dom.LAT_MIN, mapBounds.getSouth());
    const n = Math.min(dom.LAT_MAX, mapBounds.getNorth());
    const w = Math.max(dom.LON_MIN, mapBounds.getWest());
    const e = Math.min(dom.LON_MAX, mapBounds.getEast());
    if (n <= s || e <= w) return null;

    const nwPx = map.latLngToContainerPoint([n, w]);
    const sePx = map.latLngToContainerPoint([s, e]);
    const spanX = Math.max(16, Math.round((sePx.x - nwPx.x) * dprBoost));
    const spanY = Math.max(16, Math.round((sePx.y - nwPx.y) * dprBoost));

    const scaleDown = Math.sqrt(Math.min(1, maxPixels / Math.max(1, spanX * spanY)));
    const cw = Math.max(48, Math.round(spanX * scaleDown));
    const ch = Math.max(48, Math.round(spanY * scaleDown));

    const lons = new Float64Array(cw);
    const lats = new Float64Array(ch);
    const mercN = Math.log(Math.tan(Math.PI / 4 + (n * Math.PI) / 360));
    const mercS = Math.log(Math.tan(Math.PI / 4 + (s * Math.PI) / 360));
    for (let i = 0; i < cw; i++) lons[i] = w + ((i + 0.5) / cw) * (e - w);
    for (let j = 0; j < ch; j++) {
      const m = mercN - ((j + 0.5) / ch) * (mercN - mercS);
      lats[j] = (2 * Math.atan(Math.exp(m)) - Math.PI / 2) * (180 / Math.PI);
    }
    return { s, n, w, e, cw, ch, lats, lons };
  }

  // ---- METFS 30 M: viewport is computed in Web Workers so the page never blocks ----
  // Fast pass per request (only the newest waiting request is kept), then a cancellable HD pass at 30 m.
  const pool = { workers: null, failed: false, nextId: 0, job: null, pending: null };

  function forecastWorkersReady() {
    if (pool.failed) return false;
    if (pool.workers) return true;
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') { pool.failed = true; return false; }
    try {
      const cores = navigator.hardwareConcurrency || 4;
      const count = Math.max(1, Math.min(window.innerWidth <= 768 || IS_TOUCH_COARSE ? 2 : 4, cores - 1));
      pool.workers = Array.from({ length: count }, () => {
        const wk = new Worker(`js/render-worker.js?w=${window.innerWidth}`);
        wk.onmessage = e => onWorkerMessage(e.data);
        wk.onerror = () => {
          // Fall back to the main-thread renderer for good
          if (pool.failed) return;
          pool.failed = true;
          pool.workers.forEach(x => x.terminate());
          const req = pool.pending || pool.job?.req;
          pool.job = pool.pending = null;
          if (req) renderViewport1cmProgressive(req.map, req.state, req.state.renderGen, req.onResult);
        };
        return wk;
      });
      return true;
    } catch {
      pool.failed = true;
      return false;
    }
  }

  function requestForecastRender(req) {
    if (pool.job && !pool.job.hd) { pool.pending = req; return; }
    startWorkerJob(req, false);
  }

  function startWorkerJob(req, hd, final = false) {
    const { map, state } = req;
    pool.job = null;
    if (state.isNow || !state.activeGrid) return;
    const isDesktop = window.innerWidth > 768 && !IS_TOUCH_COARSE;
    const boost = hd ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
    const budget = hd ? (isDesktop ? 2073600 : 600000) : (isDesktop ? 130000 : 50000);
    const geo = viewportGeometry(map, state.activeGrid.domain, budget, boost);
    if (!geo) return;
    const Engine = window.METFS_ENGINE;
    let demZ = Engine.resolveDemZoom(map.getBounds(), map.getZoom(), true);
    // First visit to an area: show a sharp 60 m pass while the many 30 m tiles are still downloading
    const interim = hd && !final && demZ === 12 && !Engine.demTilesReady(12, geo);
    if (interim) demZ = 11;
    const paramId = state.selectedParameter;
    const id = ++pool.nextId;
    const { cw, ch, lats, lons } = geo;
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const count = pool.workers.length;
    pool.job = { id, hd, interim, req, geo, paramId, demZ, canvas, ctx: canvas.getContext('2d'), left: count };
    pool.workers.forEach((wk, band) => {
      const r0 = Math.floor((band * ch) / count), r1 = Math.floor(((band + 1) * ch) / count);
      const bandLats = lats.slice(r0, r1);
      wk.postMessage({
        id, hd, band, grid: state.activeGrid, paramId, demZ, lons, lats: bandLats,
        box: { s: bandLats[bandLats.length - 1], n: bandLats[0], w: geo.w, e: geo.e }
      });
    });
  }

  function onWorkerMessage(m) {
    if (m.type === 'tile') { window.METFS_ENGINE.putDemTile(m.key, m.arr); return; }
    const job = pool.job;
    if (!job || m.id !== job.id) return;
    const count = pool.workers.length, { cw, ch, s, n, w, e } = job.geo;
    const r0 = Math.floor((m.band * ch) / count), r1 = Math.floor(((m.band + 1) * ch) / count);
    job.ctx.putImageData(new ImageData(new Uint8ClampedArray(m.buf), cw, r1 - r0), 0, r0);
    if (--job.left > 0) return;

    pool.job = null;
    const { state, onResult } = job.req;
    if (!state.isNow) {
      onResult({
        canvas: job.canvas,
        domain: { LAT_MIN: s, LAT_MAX: n, LON_MIN: w, LON_MAX: e },
        scale: buildScale(job.paramId),
        paramId: job.paramId, demZ: job.demZ, id: job.id
      });
    }
    const next = pool.pending;
    pool.pending = null;
    if (next) startWorkerJob(next, false);
    else if ((!job.hd || job.interim) && !state.isInteracting && !state.isPlaying) startWorkerJob(job.req, true, job.interim);
  }

  function processJobRows(job, timeBudgetMs) {
    const Engine = window.METFS_ENGINE;
    const t0 = performance.now();
    const { cw, ch, demZ, lons, lats, rowZ, rowSlopeY, rowSlopeX, useMarmara, baseLut, fineLut, paramId, isNow } = job;
    const data = job.imgData.data;
    const scale = job.scale;
    const vals = job.vals;

    while (job.nextRow < ch) {
      const j = job.nextRow++;
      const lat = lats[j];
      const rowOff = j * cw;
      const inFineLat = useMarmara && fineLut && fineLut.inLat[j];

      // Zero-GC vectorized row DEM + 2D slope (slopeX, slopeY) lookup
      Engine.sampleDemRow(demZ, lat, lons, rowZ, rowSlopeY, rowSlopeX);

      if (scale) {
        for (let i = 0; i < cw; i++) {
          const lut = (inFineLat && fineLut.inLon[i]) ? fineLut : baseLut;
          const val = Engine.eval1cmAtLUT(lut, j, i, paramId, lat, lons[i], rowZ[i], !isNow, rowSlopeY[i], rowSlopeX[i]);
          scale.colorAt(val, data, (rowOff + i) * 4);
        }
      } else {
        for (let i = 0; i < cw; i++) {
          const lut = (inFineLat && fineLut.inLon[i]) ? fineLut : baseLut;
          const val = Engine.eval1cmAtLUT(lut, j, i, paramId, lat, lons[i], rowZ[i], !isNow, rowSlopeY[i], rowSlopeX[i]);
          vals[rowOff + i] = val;
          if (!Number.isNaN(val)) {
            if (val < job.vMin) job.vMin = val;
            if (val > job.vMax) job.vMax = val;
          }
        }
      }

      if (timeBudgetMs > 0 && (j & 3) === 3 && (performance.now() - t0) >= timeBudgetMs) {
        return false;
      }
    }

    if (!job.scale) {
      if (!Number.isFinite(job.vMin)) { job.vMin = 0; job.vMax = 25; }
      job.scale = buildScale(paramId, job.vMin, job.vMax);
      for (let k = 0; k < vals.length; k++) {
        job.scale.colorAt(vals[k], data, k * 4);
      }
    }
    job.ctx.putImageData(job.imgData, 0, 0);
    return true;
  }

  const IS_TOUCH_COARSE = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  function renderViewport1cmProgressive(map, state, gen, onResult) {
    if (!state.isNow && forecastWorkersReady()) {
      requestForecastRender({ map, state, onResult });
      return;
    }
    // Fixed standard meteorological color scale (identical across all zoom levels!)
    const fixedScale = buildScale(state.selectedParameter);

    // Pass 1: Instant crisp preview (~4-6 ms, single-pass directly into fixedScale!)
    const isDesktop = window.innerWidth > 768 && !IS_TOUCH_COARSE;
    const fastBudget = isDesktop ? 110000 : 38000;
    const fastJob = createViewportJob(map, state, fastBudget, 1, fixedScale);
    if (!fastJob) return;
    processJobRows(fastJob, 0);
    if (gen !== state.renderGen) return;
    onResult({
      canvas: fastJob.c,
      domain: fastJob.domain,
      scale: fixedScale,
      paramId: fastJob.paramId,
      demZ: fastJob.demZ
    });

    // Skip heavy Pass 2 while actively dragging/pinching/playing so frame rate stays locked 60 FPS!
    if (state.isInteracting || state.isPlaying) return;

    // Pass 2: Desktop -> FHD (1920x1080 ~2.07M px), Mobile -> crisp responsive HD (~260k px, 1x DPR, zero freeze!)
    const dpr = window.devicePixelRatio || 1;
    const dprBoost = isDesktop ? Math.min(dpr, 1.5) : 1.0;
    const hdBudget = isDesktop ? 2073600 : 260000;
    const hdJob = createViewportJob(map, state, hdBudget, dprBoost, fixedScale);
    if (!hdJob || (hdJob.cw <= fastJob.cw && hdJob.ch <= fastJob.ch)) return;

    function step() {
      if (gen !== state.renderGen || state.isInteracting) return;
      const done = processJobRows(hdJob, isDesktop ? 10 : 5);
      if (done) {
        if (gen !== state.renderGen) return;
        onResult({
          canvas: hdJob.c,
          domain: hdJob.domain,
          scale: fixedScale,
          paramId: hdJob.paramId,
          demZ: hdJob.demZ
        });
      } else {
        requestAnimationFrame(step);
      }
    }
    requestAnimationFrame(step);
  }

  function formatParamShort(paramId, val) {
    if (val == null || Number.isNaN(val)) return null;
    switch (paramId) {
      case 'TEMPERATURE':
      case 'FEELS_LIKE':
      case 'DEWPOINT':
      case 'WET_BULB':
      case 'ROAD_TEMP':
      case 'WIND_CHILL':
      case 'WBGT':
      case 'SST':
      case 'SAT_IR':
        return `${val.toFixed(1)}°`;
      case 'HUMIDITY':
      case 'CLOUD_COVER':
      case 'ICING':
      case 'FIRE_RISK':
      case 'SAT_VIS':
        return `%${Math.round(val)}`;
      case 'WIND_SPEED':
        return `${Math.round(val)} km/h`;
      case 'PRECIPITATION':
      case 'RAIN_1H':
      case 'RAIN_24H':
        return val < 0.05 ? null : `${val.toFixed(1)} mm`;
      case 'SNOW_1H':
      case 'SNOW_RATE':
      case 'SNOW_ACCUM':
      case 'SNOW_DEPTH':
        return val < 0.1 ? null : `${val.toFixed(1)} cm`;
      case 'PRECIP_TYPE':
        return val > 0 ? PrecipTypeCode.labelTr(Math.round(val)) : null;
      case 'RADAR':
        return val < 5 ? null : `${Math.round(val)} dBZ`;
      case 'FOG':
        return val >= 10000 ? null : (val >= 1000 ? `${(val / 1000).toFixed(1)} km` : `${Math.round(val)} m`);
      case 'VISIBILITY':
        return val >= 10 ? null : `${val.toFixed(1)} km`;
      case 'CLOUD_BASE':
        return val < 0 ? null : `${Math.round(val)} m`;
      case 'FREEZING_LEVEL':
        return `${Math.round(val)} m`;
      case 'PRESSURE':
        return `${val.toFixed(1)} hPa`;
      case 'LIGHTNING':
        return val < 0.01 ? null : `${val.toFixed(2)}`;
      default:
        return `${val.toFixed(1)}`;
    }
  }

  let cachedLabels = { key: '', items: [] };

  function drawMapValueLabels(ctx, map, state, w, h) {
    const Engine = window.METFS_ENGINE;
    const paramId = state.selectedParameter;
    const isMobile = w <= 768 || IS_TOUCH_COARSE;
    const stepPx = isMobile ? 76 : 68;
    const startY = isMobile ? 96 : 86;
    const startX = isMobile ? 42 : 48;
    const cacheKey = `${state.renderGen}_${state.isNow ? 1 : 0}_${paramId}_${state.selectedHour}_${state.viewportLayer?.id || 0}`;

    let items = cachedLabels.items;
    if (!state.isInteracting && cachedLabels.key !== cacheKey) {
      items = [];
      for (let sy = startY; sy < h - 94; sy += stepPx) {
        for (let sx = startX; sx < w - 46; sx += stepPx) {
          const ll = map.containerPointToLatLng([sx, sy]);
          const { val } = Engine.evalAtPointSync(ll.lat, ll.lng, paramId, state);
          const txt = formatParamShort(paramId, val);
          if (txt) items.push({ lat: ll.lat, lon: ll.lng, txt });
        }
      }
      cachedLabels = { key: cacheKey, items };
    }
    if (!items.length) return;

    ctx.save();
    ctx.font = isMobile ? '600 11px Poppins, sans-serif' : '600 11.5px Poppins, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(8, 12, 20, 0.90)';
    ctx.lineWidth = 3.0;
    ctx.fillStyle = '#FFFFFF';

    for (let k = 0; k < items.length; k++) {
      const it = items[k];
      const pt = map.latLngToContainerPoint([it.lat, it.lon]);
      if (pt.x < -30 || pt.x > w + 30 || pt.y < 50 || pt.y > h - 60) continue;
      ctx.strokeText(it.txt, pt.x, pt.y);
      ctx.fillText(it.txt, pt.x, pt.y);
    }
    ctx.restore();
  }

  // ---- Main Map Overlay Canvas Draw (WeatherMapOverlay.kt 1:1) ----
  function drawMapOverlay(canvas, map, state) {
    const w = window.innerWidth, h = window.innerHeight;
    const isMobileOverlay = w <= 768 || IS_TOUCH_COARSE;
    const rawDpr = window.devicePixelRatio || 1;
    const dpr = isMobileOverlay ? Math.min(rawDpr, 1.35) : Math.min(rawDpr, 2.0);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (!state.isReady) return;

    const alpha = Math.max(0, Math.min(1, state.opacity));
    const isCat = state.selectedParameter === 'PRECIP_TYPE';

    // Draw razor-sharp 30 m HD viewport bitmap aligned geographically (colors pre-boosted in scales LUT -> 0ms filter!)
    if (state.viewportLayer && state.viewportLayer.canvas && alpha > 0) {
      const d = state.viewportLayer.domain;
      const nw = map.latLngToContainerPoint([d.LAT_MAX, d.LON_MIN]);
      const se = map.latLngToContainerPoint([d.LAT_MIN, d.LON_MAX]);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.imageSmoothingEnabled = !isCat;
      if (!isCat) ctx.imageSmoothingQuality = state.isInteracting ? 'low' : (isMobileOverlay ? 'medium' : 'high');
      ctx.drawImage(state.viewportLayer.canvas, nw.x, nw.y, se.x - nw.x, se.y - nw.y);
      ctx.restore();
    }

    // Subtle Kocaeli domain boundary outline (METFS forecast only)
    if (!state.isNow) {
      const nw = map.latLngToContainerPoint([KOCAELI.LAT_MAX, KOCAELI.LON_MIN]);
      const se = map.latLngToContainerPoint([KOCAELI.LAT_MIN, KOCAELI.LON_MAX]);
      ctx.save();
      ctx.strokeStyle = 'rgba(138, 180, 248, 0.53)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(nw.x, nw.y, se.x - nw.x, se.y - nw.y);
      ctx.restore();
    }

    // Wind Arrows (batched 2-pass vector draw) — all of Türkiye in METFS NOW!
    if (state.showWindArrows) {
      drawWindArrows(ctx, map, state, w, h);
    }

    // Optional: Map value labels at places (cached geo anchors, zero drag recompute!)
    if (state.showMapValues) {
      drawMapValueLabels(ctx, map, state, w, h);
    }

    // Tapped Point Pin (white outer + #0B57D0 inner + translucent ring)
    if (state.tappedPoint) {
      const pt = map.latLngToContainerPoint([state.tappedPoint.lat, state.tappedPoint.lon]);
      ctx.save();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(11, 87, 208, 0.48)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#0B57D0';
      ctx.fill();
      ctx.restore();
    }
  }

  function drawWindArrows(ctx, map, state, w, h) {
    const Engine = window.METFS_ENGINE;
    const isNow = state.isNow;
    const baseGrid = isNow ? state.nowData?.trGrid : state.activeGrid;
    if (!baseGrid) return;

    const isMobile = w <= 768 || IS_TOUCH_COARSE;
    const spacingPx = isMobile ? 54 : 40;
    const valStep = isMobile ? 76 : 68;
    const avoidLabels = Boolean(state.showMapValues);
    const dBase = baseGrid.domain;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();

    for (let sy = 62; sy < h - 90; sy += spacingPx) {
      for (let sx = 34; sx < w - 34; sx += spacingPx) {
        if (avoidLabels) {
          const rx = Math.abs(((sx - (isMobile ? 42 : 48)) % valStep + valStep) % valStep);
          const ry = Math.abs(((sy - (isMobile ? 96 : 86)) % valStep + valStep) % valStep);
          const dx = Math.min(rx, valStep - rx);
          const dy = Math.min(ry, valStep - ry);
          if (dx < 22 && dy < 14) continue;
        }
        const ll = map.containerPointToLatLng([sx, sy]);
        if (ll.lat < dBase.LAT_MIN || ll.lat > dBase.LAT_MAX || ll.lng < dBase.LON_MIN || ll.lng > dBase.LON_MAX) continue;
        const u = Engine.sampleGrid(baseGrid, 'WIND_U', ll.lat, ll.lng);
        const v = Engine.sampleGrid(baseGrid, 'WIND_V', ll.lat, ll.lng);
        if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
        const spd = Math.hypot(u, v);
        if (spd < 1.5) continue;

        const invSpd = 1 / spd;
        const ux = u * invSpd, uy = -v * invSpd; // screen unit direction vector (v north -> -y)
        const len = Math.max(8, Math.min(18, 7 + spd * 0.22));
        const half = len * 0.5;
        const x0 = sx - ux * half, y0 = sy - uy * half;
        const x1 = sx + ux * half, y1 = sy + uy * half;
        const h1x = x1 - ux * 4.5 - uy * 3.5, h1y = y1 - uy * 4.5 + ux * 3.5;
        const h2x = x1 - ux * 4.5 + uy * 3.5, h2y = y1 - uy * 4.5 - ux * 3.5;

        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.moveTo(h1x, h1y);
        ctx.lineTo(x1, y1);
        ctx.lineTo(h2x, h2y);
      }
    }

    // Batched 2-pass stroke across all screen arrows (15x faster than per-arrow save/rotate/restore!)
    ctx.strokeStyle = 'rgba(10, 16, 26, 0.82)';
    ctx.lineWidth = 2.8;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(242, 247, 255, 0.96)';
    ctx.lineWidth = 1.45;
    ctx.stroke();

    ctx.restore();
  }

  // ---- Dynamic Legend Card (MapChrome.kt DynamicLegendCard) ----
  function renderLegend(el, scale) {
    if (!scale) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');

    if (scale.categories && scale.categories.length) {
      el.classList.add('is-categorical');
      el.innerHTML = `
        <div class="legend-unit">${scale.unit}</div>
        <div class="legend-cat-list">
          ${scale.categories.map(it => `
            <div class="legend-cat-item">
              <span class="legend-cat-swatch" style="background:${rgbaCss(it.color)};"></span>
              <span>${it.label}</span>
            </div>
          `).join('')}
        </div>
      `;
      return;
    }

    el.classList.remove('is-categorical');

    const revColors = [...scale.gradientColors].reverse().map(rgbaCss).join(',');
    const revTicks = [...scale.ticks].reverse();
    const revLabels = scale.tickLabels ? [...scale.tickLabels].reverse() : null;
    const ticksHtml = revTicks.map((v, i) => {
      const txt = revLabels ? revLabels[i] : (v % 1 === 0 ? String(Math.round(v)) : v.toFixed(1).replace('.', ','));
      return `<span>${txt}</span>`;
    }).join('');

    el.innerHTML = `
      <div class="legend-unit">${scale.unit}</div>
      <div class="legend-grad-row">
        <div class="legend-bar" style="background:linear-gradient(to bottom, ${revColors});"></div>
        <div class="legend-ticks">${ticksHtml}</div>
      </div>
    `;
  }

  // ---- Point Readout Card (MapChrome.kt PointReadoutCard) ----
  function renderPointCard(el, pt, state, handlers) {
    if (!pt) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');

    const metric = (lbl, val) => `<div class="metric-cell"><span class="metric-label">${lbl}</span><span class="metric-value">${val}</span></div>`;
    const visText = pt.visibilityM >= 10000 ? '10+ km'
      : pt.visibilityM >= 1000 ? `${(pt.visibilityM / 1000).toFixed(1)} km`
      : `${Math.round(pt.visibilityM / 10) * 10} m`;

    let extraHtml = '';
    if (state.isNow) {
      const showRadar = state.selectedParameter === 'RADAR' || pt.radarDbz >= 5;
      if (showRadar) {
        extraHtml += `<div class="metric-row cols-2">${metric('Radar', pt.radarDbz < 5 ? '—' : `${Math.round(pt.radarDbz)} dBZ`)}${metric('Görüş', visText)}</div>`;
      }
      const cbText = (pt.cloudBaseM == null || Number.isNaN(pt.cloudBaseM) || pt.cloudBaseM < 0) ? 'Bulut yok' : `${Math.round(pt.cloudBaseM / 10) * 10} m`;
      const pTxt = Number.isFinite(pt.sfcPressureHpa) ? `${pt.sfcPressureHpa.toFixed(1)} hPa` : (Number.isFinite(pt.mslpHpa) ? `${pt.mslpHpa.toFixed(1)} hPa` : '—');
      extraHtml += `
        <div class="metric-row cols-3">
          ${metric('Islak Term.', `${pt.wetBulbC.toFixed(1)}°C`)}
          ${metric('Basınç', pTxt)}
          ${metric('Hamle', `${Math.round(pt.windGustKmh)} km/h`)}
        </div>
        <div class="metric-row cols-3">
          ${metric('Bulut tabanı', cbText)}
          ${metric('Donma sev.', Number.isFinite(pt.freezingLevelM) ? `${Math.round(pt.freezingLevelM / 50) * 50} m` : '—')}
          ${metric('Yağış 24 sa', `${(pt.rain24h || 0).toFixed(1)} mm`)}
        </div>
      `;
    } else {
      const showSnow = state.selectedParameter === 'SNOW_1H' || state.selectedParameter === 'SNOW_ACCUM' || pt.snow1hCm >= 0.05 || pt.snowAccumCm >= 0.1;
      const coreParams = ['LIGHTNING', 'FOG', 'RADAR', 'SAT_IR', 'SAT_VIS'];
      const showCore = coreParams.includes(state.selectedParameter) || pt.lightningFlKm2H >= 0.01 || pt.visibilityM < 5000 || pt.radarDbz >= 5;
      if (showSnow) {
        extraHtml += `<div class="metric-row cols-2">${metric('Kar Yağışı', `${pt.snow1hCm.toFixed(1)} cm/s`)}${metric('Kar Birikimi', `${pt.snowAccumCm.toFixed(1)} cm`)}</div>`;
      }
      if (showCore) {
        extraHtml += `<div class="metric-row cols-3">
          ${metric('Gökgürültüsü', pt.lightningFlKm2H < 0.01 ? 'Yok' : `${pt.lightningFlKm2H.toFixed(2)} fl/km²/s`)}
          ${metric('Görüş', visText)}
          ${metric('Radar', pt.radarDbz < 5 ? '—' : `${Math.round(pt.radarDbz)} dBZ`)}
        </div>`;
      }
    }

    extraHtml += `
      <div class="point-actions">
        <button id="btn-open-detail" class="detail-btn" ${state.isLoadingTable ? 'disabled' : ''}>
          <span class="material-symbols-rounded">table_chart</span>
          <span>${state.isLoadingTable ? 'Yükleniyor...' : '7g Tahmin'}</span>
        </button>
        <button id="btn-open-ensemble" class="detail-btn ensemble-btn">
          <span class="material-symbols-rounded">multiline_chart</span>
          <span>Ensemble</span>
        </button>
        <button id="btn-open-skewt" class="detail-btn skewt-btn">
          <span class="material-symbols-rounded">show_chart</span>
          <span>Skew-T</span>
        </button>
      </div>
    `;

    el.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="point-head">
        <div class="point-loc">${pt.placeName} • ${pt.lat.toFixed(4)}°K, ${pt.lon.toFixed(4)}°D • ${pt.elevationM} m</div>
        <button id="btn-dismiss-point" class="point-close" aria-label="Kapat">
          <span class="material-symbols-rounded">close</span>
        </button>
      </div>
      <div class="metric-row">
        ${metric('Sıcaklık', `${pt.tempC.toFixed(1)}°C`)}
        ${metric('Hissedilen', `${pt.feelsLikeC.toFixed(1)}°C`)}
        ${metric('Çiğ Nok.', `${pt.dewpointC.toFixed(1)}°C`)}
        ${metric('Nem', `${Math.round(pt.humidityPct)}%`)}
      </div>
      <div class="metric-row">
        ${metric('Bulut', `${Math.round(pt.cloudPct)}%`)}
        ${metric('Rüzgar', `${pt.windSpeedKmh.toFixed(1)} km/h ${compassTr(pt.windDirDeg)}`)}
        ${state.isNow ? metric('Görüş', visText) : metric('Yağış', `${pt.precipMmH.toFixed(1)} mm/s`)}
        ${metric('Tip', PrecipTypeCode.labelTr(pt.precipTypeCode))}
      </div>
      ${extraHtml}
    `;

    el.querySelector('#btn-dismiss-point').onclick = handlers.onDismiss;
    const detBtn = el.querySelector('#btn-open-detail');
    if (detBtn) detBtn.onclick = handlers.onOpenDetail;
    const ensBtn = el.querySelector('#btn-open-ensemble');
    if (ensBtn && handlers.onOpenEnsemble) ensBtn.onclick = handlers.onOpenEnsemble;
    const skBtn = el.querySelector('#btn-open-skewt');
    if (skBtn && handlers.onOpenSkewT) skBtn.onclick = handlers.onOpenSkewT;
  }

  // ---- Forecast Table Screen (TableStyle.kt & ForecastTableScreen.kt 1:1) ----
  const TABLE_COLUMNS = [
    { id: 'T2M',         title: 'Sıcaklık',   unit: '°C',     defaultVisible: true },
    { id: 'HISSEDILEN',  title: 'Hissedilen', unit: '°C',     defaultVisible: true },
    { id: 'TD',          title: 'Çiğ Nok.',   unit: '°C',     defaultVisible: true },
    { id: 'NEM',         title: 'Nem',        unit: '%',      defaultVisible: true },
    { id: 'BULUT',       title: 'Bulut',      unit: '%',      defaultVisible: true },
    { id: 'RUZGAR',      title: 'Rüzgar',     unit: 'km/h',   defaultVisible: true },
    { id: 'YON',         title: 'Yön',        unit: '',       defaultVisible: true },
    { id: 'YAGIS',       title: 'Yağış',      unit: 'mm/s',   defaultVisible: true },
    { id: 'TIP',         title: 'Yağış Tipi', unit: '',       defaultVisible: true },
    { id: 'KAR',         title: 'Kar Yağışı', unit: 'cm/s',   defaultVisible: true },
    { id: 'KAR_BIRIKIM', title: 'Kar Birik.', unit: 'cm',     defaultVisible: true },
    { id: 'YILDIRIM',    title: 'Gökgürült.', unit: 'fl/km²', defaultVisible: true },
    { id: 'SIS',         title: 'Görüş',      unit: 'm',      defaultVisible: true },
    { id: 'RADAR',       title: 'Radar',      unit: 'dBZ',    defaultVisible: false }
  ];

  function tempBadge(t, dark) {
    if (!dark) {
      if (t <= -6) return ['#B6CEFA', '#122A66'];
      if (t <= -2) return ['#9CD6F8', '#0C3660'];
      if (t <= 1) return ['#A8E0F5', '#0C3E5C'];
      if (t <= 4.5) return ['#BAECE8', '#0E484A'];
      if (t <= 10.5) return ['#C6F0C6', '#144A22'];
      if (t <= 16.5) return ['#D9F3B4', '#304E12'];
      if (t <= 22.5) return ['#FCEEA8', '#5C4208'];
      if (t <= 28.5) return ['#FDD4A2', '#70300A'];
      return ['#FCB6B0', '#7A1818'];
    }
    if (t <= -6) return ['#1E3466', '#C4DAFF'];
    if (t <= -2) return ['#164268', '#B0E4FF'];
    if (t <= 1) return ['#144A62', '#B2ECFA'];
    if (t <= 4.5) return ['#145052', '#B2F2EE'];
    if (t <= 10.5) return ['#1C522E', '#C0F5C8'];
    if (t <= 16.5) return ['#36541C', '#DAF6B4'];
    if (t <= 22.5) return ['#624E14', '#FFECA8'];
    if (t <= 28.5) return ['#723A16', '#FFD2A6'];
    return ['#7A2222', '#FFC0BC'];
  }

  function precipBadge(code, dark) {
    const lightMap = {
      1: ['#D8ECFE', '#0E4E9C'], 2: ['#E9D8FE', '#5E20A2'], 3: ['#FED6E0', '#9A183A'],
      4: ['#E0DAFE', '#422898'], 5: ['#D0F2F8', '#0E5C72'], 6: ['#D0F4EC', '#105E52'],
      7: ['#FED4F2', '#94126C'], 8: ['#D4E6FF', '#143E94']
    };
    const darkMap = {
      1: ['#163E6E', '#AEDAFF'], 2: ['#4A2274', '#E0C0FF'], 3: ['#701C34', '#FFC2D2'],
      4: ['#362A6E', '#D0C6FF'], 5: ['#144A5C', '#AEECF8'], 6: ['#144E46', '#B0F2E6'],
      7: ['#701854', '#FFBEEC'], 8: ['#1E3870', '#C6E0FF']
    };
    return (dark ? darkMap : lightMap)[code] || null;
  }

  function dewBadge(td, dark) {
    if (!dark) {
      if (td <= -6) return ['#D8CCF8', '#3B1E78'];
      if (td <= 0)  return ['#C4E2FC', '#0F4278'];
      if (td <= 6)  return ['#B8F0EC', '#0B5254'];
      if (td <= 12) return ['#C8F2CE', '#145828'];
      if (td <= 18) return ['#F5F0B0', '#5C500A'];
      return ['#FDD4B0', '#7C320A'];
    }
    if (td <= -6) return ['#3A2468', '#DCCEFF'];
    if (td <= 0)  return ['#183E68', '#BEE2FF'];
    if (td <= 6)  return ['#124E50', '#B0F4EE'];
    if (td <= 12) return ['#1A5028', '#C4F5CC'];
    if (td <= 18) return ['#5A5012', '#FAF2B4'];
    return ['#6E3614', '#FFD6B4'];
  }

  function rhBadge(rh, dark) {
    if (!dark) {
      if (rh < 35) return ['#FBE5C8', '#7A3E0A'];
      if (rh < 55) return ['#F7F0CE', '#5E4B0C'];
      if (rh < 72) return ['#D4F2D8', '#155428'];
      if (rh < 86) return ['#C4E6FC', '#0E487A'];
      return ['#A8CEFA', '#0B306E'];
    }
    if (rh < 35) return ['#543416', '#FCE0BC'];
    if (rh < 55) return ['#4C4418', '#F8EEBE'];
    if (rh < 72) return ['#184828', '#C6F4CE'];
    if (rh < 86) return ['#143E64', '#BAE2FF'];
    return ['#122E5E', '#A8CEFF'];
  }

  function cloudBadge(c, dark) {
    if (!dark) {
      if (c < 15) return ['#FFF5CC', '#6E5006'];
      if (c < 45) return ['#E6EEF6', '#2B4158'];
      if (c < 75) return ['#CBD8E6', '#1E3044'];
      return ['#AEBCCE', '#101E2E'];
    }
    if (c < 15) return ['#463C14', '#FDEEA6'];
    if (c < 45) return ['#243040', '#C8D8E8'];
    if (c < 75) return ['#334155', '#DCE6F2'];
    return ['#475569', '#F1F5F9'];
  }

  function windBadge(w, dark) {
    if (!dark) {
      if (w < 12) return ['#E2F3FD', '#104A70'];
      if (w < 24) return ['#C4EFE8', '#0D564E'];
      if (w < 38) return ['#FEF0B8', '#6B4806'];
      if (w < 55) return ['#FDD4A2', '#7C3208'];
      if (w < 75) return ['#FBB8B8', '#801616'];
      return ['#E8C2FA', '#5E167E'];
    }
    if (w < 12) return ['#153850', '#BCE2FA'];
    if (w < 24) return ['#124844', '#B2F2E8'];
    if (w < 38) return ['#5C4612', '#FEEDAA'];
    if (w < 55) return ['#6E3412', '#FFD0A0'];
    if (w < 75) return ['#721E1E', '#FFC0C0'];
    return ['#541C6E', '#ECC8FF'];
  }

  function rainBadge(mm, dark) {
    if (mm < 0.05) return dark ? ['#1A2330', '#7D8EA3'] : ['#F1F5F9', '#64748B'];
    if (!dark) {
      if (mm < 0.6) return ['#D6ECFE', '#0D4B8C'];
      if (mm < 2.5) return ['#A8D4FE', '#0A3B7A'];
      if (mm < 6.0) return ['#C6C2FC', '#2E2288'];
      return ['#F5B8E4', '#7C1060'];
    }
    if (mm < 0.6) return ['#16385C', '#B6E0FF'];
    if (mm < 2.5) return ['#144882', '#9ED4FF'];
    if (mm < 6.0) return ['#2E2874', '#CFCBFF'];
    return ['#6C1856', '#FFBCEE'];
  }

  function snowBadge(cm, dark) {
    if (cm < 0.05) return dark ? ['#1A2330', '#7D8EA3'] : ['#F1F5F9', '#64748B'];
    if (!dark) {
      if (cm < 1.0) return ['#DCF0FF', '#12467E'];
      if (cm < 4.0) return ['#C4D8FE', '#22368C'];
      if (cm < 12)  return ['#D8C4FC', '#4A1E92'];
      return ['#F6C0F0', '#7A1270'];
    }
    if (cm < 1.0) return ['#183B64', '#C6E6FF'];
    if (cm < 4.0) return ['#243476', '#CAD8FF'];
    if (cm < 12)  return ['#42227A', '#DEC8FF'];
    return ['#6B1A64', '#FCC6F6'];
  }

  function lightningBadge(fl, dark) {
    if (fl < 0.01) return dark ? ['#1A2330', '#7D8EA3'] : ['#F1F5F9', '#64748B'];
    if (!dark) {
      if (fl < 0.2) return ['#FEF6B8', '#6B5204'];
      if (fl < 1.0) return ['#FDCE9C', '#7C3206'];
      return ['#FBB6C8', '#861230'];
    }
    if (fl < 0.2) return ['#584B10', '#FEF4B2'];
    if (fl < 1.0) return ['#6E3610', '#FFD2A4'];
    return ['#761830', '#FFC0D0'];
  }

  function visBadge(m, dark) {
    if (!dark) {
      if (m < 400)   return ['#FBC0C0', '#7E1414'];
      if (m < 1500)  return ['#FEE4B2', '#6E4206'];
      if (m < 5000)  return ['#E2E8F0', '#334155'];
      return ['#DCF7E6', '#145A32'];
    }
    if (m < 400)   return ['#6E1C1C', '#FFC4C4'];
    if (m < 1500)  return ['#5E3E12', '#FFE4B4'];
    if (m < 5000)  return ['#2E394A', '#CBD5E1'];
    return ['#14442C', '#B8F2CE'];
  }

  function radarBadge(dbz, dark) {
    if (dbz < 5) return dark ? ['#1A2330', '#7D8EA3'] : ['#F1F5F9', '#64748B'];
    if (!dark) {
      if (dbz < 20) return ['#CBEAFE', '#0C4A7E'];
      if (dbz < 35) return ['#C2F2CC', '#125A26'];
      if (dbz < 45) return ['#FEF0A8', '#6A4E06'];
      if (dbz < 55) return ['#FBC2B0', '#841C12'];
      return ['#EFC0FA', '#6A1484'];
    }
    if (dbz < 20) return ['#143E68', '#BAE2FF'];
    if (dbz < 35) return ['#144E26', '#B8F5C6'];
    if (dbz < 45) return ['#5C4C10', '#FEF0A6'];
    if (dbz < 55) return ['#742218', '#FFC6B4'];
    return ['#5E1872', '#F0C4FF'];
  }

  function formatCellHtml(colId, r, dark) {
    switch (colId) {
      case 'T2M': {
        const [bg, fg] = tempBadge(r.tempC, dark);
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:700;">${fmt1(r.tempC)}</span>`;
      }
      case 'HISSEDILEN': {
        const [bg, fg] = tempBadge(r.feelsLikeC, dark);
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:600;">${fmt1(r.feelsLikeC)}</span>`;
      }
      case 'TD': {
        const [bg, fg] = dewBadge(r.dewpointC, dark);
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:600;">${fmt1(r.dewpointC)}</span>`;
      }
      case 'NEM': {
        const rh = Math.round(r.humidityPct);
        const [bg, fg] = rhBadge(rh, dark);
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:600;">${rh}</span>`;
      }
      case 'BULUT': {
        const c = Math.round(r.cloudTotalPct);
        const [bg, fg] = cloudBadge(c, dark);
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:600;">${c}</span>`;
      }
      case 'RUZGAR': {
        const w = Math.round(r.windSpeedKmh);
        const [bg, fg] = windBadge(w, dark);
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:700;">${w}</span>`;
      }
      case 'YON': {
        const rot = Math.round((r.windDirDeg + 180) % 360);
        const q = Math.floor(((r.windDirDeg + 45) % 360) / 90); // 0=N, 1=E, 2=S, 3=W
        const qColors = dark
          ? [['#163452', '#9ED4FF'], ['#144242', '#9EECE6'], ['#4D3616', '#FBD69C'], ['#2E2858', '#C8C2FF']]
          : [['#DCEEFF', '#0E4880'], ['#D4F2EE', '#0E5852'], ['#FCECD4', '#74400A'], ['#E6E2FC', '#382B82']];
        const [bg, fg] = qColors[q] || qColors[0];
        return `<span class="cell-badge wind-dir-cell" style="background:${bg};color:${fg};font-weight:600;"><span style="display:inline-block;transform:rotate(${rot}deg);font-size:13px;">↑</span>${compassTr(r.windDirDeg)}</span>`;
      }
      case 'YAGIS': {
        const [bg, fg] = rainBadge(r.precipMm, dark);
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:${r.precipMm >= 0.05 ? 700 : 500};">${fmt1(r.precipMm)}</span>`;
      }
      case 'TIP': {
        const p = precipBadge(r.precipTypeCode, dark);
        if (!p) return `<span class="cell-badge" style="background:${dark ? '#1A2330' : '#F1F5F9'};color:${dark ? '#7D8EA3' : '#64748B'};">—</span>`;
        return `<span class="cell-badge" style="background:${p[0]};color:${p[1]};font-weight:600;">${r.precipTypeLabel}</span>`;
      }
      case 'KAR': {
        const [bg, fg] = snowBadge(r.snow1hCm, dark);
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:${r.snow1hCm >= 0.05 ? 700 : 500};">${fmt1(r.snow1hCm)}</span>`;
      }
      case 'KAR_BIRIKIM': {
        const [bg, fg] = snowBadge(r.snowAccumCm, dark);
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:${r.snowAccumCm >= 0.1 ? 700 : 500};">${fmt1(r.snowAccumCm)}</span>`;
      }
      case 'YILDIRIM': {
        const [bg, fg] = lightningBadge(r.lightningFlKm2H, dark);
        const txt = r.lightningFlKm2H < 0.01 ? '—' : r.lightningFlKm2H.toFixed(2);
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:${r.lightningFlKm2H >= 0.01 ? 700 : 500};">${txt}</span>`;
      }
      case 'SIS': {
        const [bg, fg] = visBadge(r.visibilityM, dark);
        const txt = r.visibilityM >= 10000 ? '10+ km' : (r.visibilityM >= 1000 ? `${(r.visibilityM / 1000).toFixed(1)} km` : `${Math.round(r.visibilityM)} m`);
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:600;">${txt}</span>`;
      }
      case 'RADAR': {
        const [bg, fg] = radarBadge(r.radarDbz, dark);
        const txt = r.radarDbz < 5 ? '—' : `${Math.round(r.radarDbz)}`;
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:${r.radarDbz >= 5 ? 700 : 500};">${txt}</span>`;
      }
      default: return '—';
    }
  }

  function renderForecastTable(table, opts, handlers) {
    const dark = opts.isDarkTheme;
    const activeCols = opts.orderedColumns.filter(id => opts.visibleColumns.has(id));
    const colDefs = activeCols.map(id => TABLE_COLUMNS.find(c => c.id === id)).filter(Boolean);

    // Day keys in TSİ
    const dayKey = sec => {
      const d = toTrDate(sec);
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    };
    const dayLabelFull = sec => {
      const d = toTrDate(sec);
      return `${d.getUTCDate()} ${MONTHS_FULL_TR[d.getUTCMonth()]}, ${DAYS_FULL_TR[d.getUTCDay()]}`;
    };
    const dayLabelShort = sec => {
      const d = toTrDate(sec);
      return `${d.getUTCDate()} ${MONTHS_SHORT_TR[d.getUTCMonth()]} ${DAYS_SHORT_TR[d.getUTCDay()]}`;
    };

    const uniqueDays = [];
    const seenDays = new Set();
    for (const r of table.rows) {
      const k = dayKey(r.validEpochSec);
      if (!seenDays.has(k)) { seenDays.add(k); uniqueDays.push({ key: k, sec: r.validEpochSec }); }
    }

    const filtered = opts.selectedDay ? table.rows.filter(r => dayKey(r.validEpochSec) === opts.selectedDay) : table.rows;
    const stepped = opts.stepHours === 3 ? filtered.filter((_, idx) => idx % 3 === 0) : filtered;

    const rangeText = uniqueDays.length === 1
      ? dayLabelFull(uniqueDays[0].sec)
      : `${dayLabelShort(uniqueDays[0].sec)} – ${dayLabelShort(uniqueDays[uniqueDays.length - 1].sec)}`;

    document.getElementById('tbl-title').textContent = `${table.locationName} · ${rangeText}`;
    document.getElementById('tbl-subtitle').textContent = `${table.lat.toFixed(4)}°K, ${table.lon.toFixed(4)}°D · Rakım ${table.elevationM} m`;

    const ctrlEl = document.getElementById('tbl-controls');
    ctrlEl.innerHTML = `
      <button class="tbl-chip ${opts.stepHours === 1 ? 'selected' : ''}" data-act="step1">Saatlik (1s)</button>
      <button class="tbl-chip ${opts.stepHours === 3 ? 'selected' : ''}" data-act="step3">3 Saatlik</button>
      <button class="tbl-chip" data-act="cols"><span class="material-symbols-rounded">view_column</span>Sütunlar</button>
      <button class="tbl-chip" data-act="ensemble"><span class="material-symbols-rounded">multiline_chart</span>Ensemble</button>
      <button class="tbl-chip" data-act="skewt"><span class="material-symbols-rounded">show_chart</span>Skew-T</button>
      <button class="tbl-chip" data-act="print"><span class="material-symbols-rounded">print</span>Yazdır / PDF</button>
      <span style="width:1px;height:20px;background:var(--tbl-border);flex-shrink:0;"></span>
      <button class="tbl-chip ${!opts.selectedDay ? 'selected' : ''}" data-day="">Tümü (7g)</button>
      ${uniqueDays.map(d => `<button class="tbl-chip ${opts.selectedDay === d.key ? 'selected' : ''}" data-day="${d.key}">${dayLabelShort(d.sec)}</button>`).join('')}
    `;

    ctrlEl.querySelectorAll('[data-act]').forEach(btn => {
      btn.onclick = () => handlers.onAction(btn.dataset.act);
    });
    ctrlEl.querySelectorAll('[data-day]').forEach(btn => {
      btn.onclick = () => handlers.onSelectDay(btn.dataset.day || null);
    });

    // Build table HTML
    let tbody = '';
    let curDay = null;
    for (const r of stepped) {
      const dk = dayKey(r.validEpochSec);
      if (dk !== curDay) {
        curDay = dk;
        tbody += `<tr class="tbl-day-row"><td colspan="${colDefs.length + 1}"><span class="tbl-day-pill">${dayLabelFull(r.validEpochSec)}</span></td></tr>`;
      }
      const d = toTrDate(r.validEpochSec);
      const hh = `${String(d.getUTCHours()).padStart(2, '0')}:00`;
      tbody += `<tr>
        <td style="font-weight:600;color:var(--tbl-text-primary);">${hh}</td>
        ${colDefs.map(c => `<td>${formatCellHtml(c.id, r, dark)}</td>`).join('')}
      </tr>`;
    }

    document.getElementById('tbl-scroll').innerHTML = `
      <table class="forecast-table">
        <thead>
          <tr>
            <th>Saat</th>
            ${colDefs.map(c => `<th>${c.title}${c.unit ? `<br><span style="font-weight:400;opacity:0.75;">${c.unit}</span>` : ''}</th>`).join('')}
          </tr>
        </thead>
        <tbody>${tbody}</tbody>
      </table>
    `;
  }

  // ---- Detailed Meteorological Wind Barb Helper (5 kt half, 10 kt full, 50 kt pennant) ----
  function drawWindBarb(ctx, cx, cy, dirDeg, speedKt, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (speedKt < 2.5) {
      ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      return;
    }

    // Wind direction FROM dirDeg (meteorological convention: staff points into wind)
    ctx.rotate((dirDeg * Math.PI) / 180);
    const staffLen = 22;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -staffLen);
    ctx.stroke();

    // Small base dot
    ctx.beginPath(); ctx.arc(0, 0, 1.5, 0, Math.PI * 2); ctx.fill();

    let rem = Math.round(speedKt / 5) * 5;
    let pos = -staffLen;
    // 50 kt pennants
    while (rem >= 50) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(9.5, pos + 2.5);
      ctx.lineTo(0, pos + 5.5);
      ctx.closePath();
      ctx.fill();
      pos += 6.5;
      rem -= 50;
    }
    // 10 kt full barbs
    while (rem >= 10) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(9.5, pos - 2.6);
      ctx.stroke();
      pos += 3.8;
      rem -= 10;
    }
    // 5 kt half barb
    if (rem >= 5) {
      if (pos === -staffLen) pos += 3.2;
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(5.2, pos - 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- Professional Skew-T Log-P Canvas Renderer (Dry/Moist Adiabats, ws, CAPE/CIN, DGZ, Cloud Strip, Wind Barbs) ----
  function drawSkewT(canvas, sounding, parcelKey, isDark, hoverP) {
    const Engine = window.METFS_ENGINE;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const isMob = window.innerWidth <= 640;
    const cssW = canvas.clientWidth || 640;
    const cssH = isMob ? 430 : 520;
    canvas.style.height = `${cssH}px`;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bg = isDark ? '#0F1520' : '#FFFFFF';
    const gridCol = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(100,116,139,0.18)';
    const textCol = isDark ? '#CBD5E1' : '#334155';
    const mutedCol = isDark ? '#64748B' : '#94A3B8';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    if (!sounding || !sounding.n) return null;

    const padL = isMob ? 48 : 58;
    const padR = isMob ? 56 : 68;
    const padT = 16;
    const padB = 30;
    const plotW = cssW - padL - padR;
    const plotH = cssH - padT - padB;
    const pBot = 1040, pTop = 100;
    const lnBot = Math.log(pBot), lnTop = Math.log(pTop);
    const tMin = -42, tMax = 42;
    const skewFactor = 0.88;

    const pToY = p => padT + ((Math.log(p) - lnTop) / (lnBot - lnTop)) * plotH;
    const tToX = (t, y) => {
      const yNorm = (padT + plotH - y) / plotH;
      const base = ((t - tMin) / (tMax - tMin)) * plotW;
      return padL + base + yNorm * plotW * skewFactor;
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, plotH);
    ctx.clip();

    // 1. Dendritic Snow Growth Zone (-12°C to -18°C) subtle translucent highlight band
    ctx.beginPath();
    ctx.moveTo(tToX(-18, padT + plotH), padT + plotH);
    ctx.lineTo(tToX(-18, padT), padT);
    ctx.lineTo(tToX(-12, padT), padT);
    ctx.lineTo(tToX(-12, padT + plotH), padT + plotH);
    ctx.closePath();
    ctx.fillStyle = isDark ? 'rgba(139, 92, 246, 0.11)' : 'rgba(124, 58, 237, 0.08)';
    ctx.fill();

    // 2. Dry Adiabats (theta = -30..130°C every 10 K)
    ctx.strokeStyle = isDark ? 'rgba(217, 119, 6, 0.17)' : 'rgba(180, 83, 9, 0.15)';
    ctx.lineWidth = 0.85;
    for (let thC = -30; thC <= 130; thC += 10) {
      const thK = thC + 273.15;
      ctx.beginPath();
      for (let k = 0; k <= 28; k++) {
        const pp = pBot * Math.pow(pTop / pBot, k / 28);
        const tc = thK * Math.pow(pp / 1000, 0.2857) - 273.15;
        const y = pToY(pp), x = tToX(tc, y);
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // 3. Moist Pseudo-Adiabats (RK4 from 1000 hPa upwards every 4°C)
    ctx.strokeStyle = isDark ? 'rgba(20, 184, 166, 0.20)' : 'rgba(13, 148, 136, 0.17)';
    ctx.lineWidth = 0.85;
    ctx.setLineDash([4, 3]);
    for (let ts = -12; ts <= 32; ts += 4) {
      let tk = ts + 273.15, pp = 1000;
      ctx.beginPath();
      ctx.moveTo(tToX(ts, pToY(pp)), pToY(pp));
      while (pp > 160) {
        const pn = Math.max(160, pp - 25);
        tk = Engine.atRk4Moist(tk, pp, pn);
        pp = pn;
        ctx.lineTo(tToX(tk - 273.15, pToY(pp)), pToY(pp));
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 4. Saturation Mixing Ratio Lines (w = 1, 2, 4, 7, 10, 16, 24 g/kg)
    ctx.strokeStyle = isDark ? 'rgba(52, 211, 153, 0.24)' : 'rgba(5, 150, 105, 0.22)';
    ctx.lineWidth = 0.85;
    ctx.setLineDash([2, 3]);
    const wLines = [1, 2, 4, 7, 10, 16, 24];
    for (const wGkg of wLines) {
      const wKg = wGkg / 1000;
      ctx.beginPath();
      for (let k = 0; k <= 14; k++) {
        const pp = 1020 - k * 50; // 1020 down to 320 hPa
        const e = (wKg * pp) / (0.622 + wKg);
        const tdC = Engine.atTdFromE(e) - 273.15;
        const y = pToY(pp), x = tToX(tdC, y);
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 5. Isobars & Skewed Isotherms
    const isobars = [1000, 925, 850, 700, 500, 400, 300, 250, 200, 150, 100];
    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 1;
    for (const p of isobars) {
      const y = pToY(p);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    }
    for (let tc = -100; tc <= 50; tc += 10) {
      ctx.beginPath();
      if (tc === 0) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 1.8;
      } else if (tc === -20 || tc === -10) {
        ctx.strokeStyle = isDark ? 'rgba(167, 139, 250, 0.45)' : 'rgba(124, 58, 237, 0.35)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 3]);
      } else {
        ctx.strokeStyle = gridCol;
        ctx.lineWidth = 0.9;
      }
      ctx.moveTo(tToX(tc, padT + plotH), padT + plotH);
      ctx.lineTo(tToX(tc, padT), padT);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 6. Left Vertical Cloud Cover Strip (inside plot left edge)
    const { n, p, z, t, td, tw, cloud } = sounding;
    for (let i = 1; i < n; i++) {
      const cf = 0.5 * (cloud[i - 1] + cloud[i]);
      if (cf < 0.12) continue;
      const y0 = pToY(p[i - 1]), y1 = pToY(p[i]);
      ctx.fillStyle = isDark
        ? `rgba(186, 210, 242, ${(cf * 0.65).toFixed(2)})`
        : `rgba(100, 116, 139, ${(cf * 0.50).toFixed(2)})`;
      ctx.fillRect(padL, y1, 8, Math.max(1, y0 - y1));
    }

    // 7. CAPE (warm orange-red) & CIN (cool blue) shaded areas for active parcel
    const parcel = sounding[parcelKey] || sounding.sb;
    if (parcel && parcel.tC) {
      const tp = parcel.tC;
      for (let i = 1; i < n; i++) {
        if (Number.isNaN(tp[i - 1]) || Number.isNaN(tp[i])) continue;
        const y0 = pToY(p[i - 1]), y1 = pToY(p[i]);
        const xt0 = tToX(t[i - 1], y0), xt1 = tToX(t[i], y1);
        const xp0 = tToX(tp[i - 1], y0), xp1 = tToX(tp[i], y1);
        const diff = 0.5 * ((tp[i - 1] - t[i - 1]) + (tp[i] - t[i]));
        if (Math.abs(diff) < 0.05) continue;
        const inCape = diff > 0 && Number.isFinite(parcel.lfcP) && p[i] <= parcel.lfcP + 5 && (!Number.isFinite(parcel.elP) || p[i - 1] >= parcel.elP - 5);
        const inCin = diff < 0 && Number.isFinite(parcel.lfcP) && p[i - 1] >= parcel.lfcP - 5;
        if (!inCape && !inCin) continue;
        ctx.beginPath();
        ctx.moveTo(xt0, y0); ctx.lineTo(xp0, y0); ctx.lineTo(xp1, y1); ctx.lineTo(xt1, y1);
        ctx.closePath();
        ctx.fillStyle = inCape
          ? (isDark ? 'rgba(249, 115, 22, 0.28)' : 'rgba(234, 88, 12, 0.22)')
          : (isDark ? 'rgba(59, 130, 246, 0.24)' : 'rgba(37, 99, 235, 0.18)');
        ctx.fill();
      }

      // Parcel curve (Amber dashed)
      ctx.beginPath();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.0;
      let started = false;
      for (let i = 0; i < n; i++) {
        if (Number.isNaN(tp[i])) continue;
        const y = pToY(p[i]), x = tToX(tp[i], y);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 8. Wet-Bulb Curve (Sky-blue dashed)
    ctx.beginPath();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = isDark ? '#38BDF8' : '#0284C7';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < n; i++) {
      const y = pToY(p[i]), x = tToX(tw[i], y);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // 9. Dewpoint Curve (Emerald)
    ctx.beginPath();
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < n; i++) {
      const y = pToY(p[i]), x = tToX(td[i], y);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 10. Temperature Curve (Crimson)
    ctx.beginPath();
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 2.7;
    for (let i = 0; i < n; i++) {
      const y = pToY(p[i]), x = tToX(t[i], y);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 11. Critical Level Tags (LCL, LFC, EL, 0°C, WBZ) with vertical anti-overlap
    const markers = [];
    if (parcel && Number.isFinite(parcel.lclP)) markers.push({ p: parcel.lclP, lbl: `LCL ${Math.round(parcel.lclZ)}m`, col: '#10B981' });
    if (parcel && Number.isFinite(parcel.lfcP)) markers.push({ p: parcel.lfcP, lbl: `LFC ${Math.round(parcel.lfcZ)}m`, col: '#F59E0B' });
    if (parcel && Number.isFinite(parcel.elP))  markers.push({ p: parcel.elP,  lbl: `EL ${(parcel.elZ / 1000).toFixed(1)}km`, col: '#EF4444' });
    if (Number.isFinite(sounding.frzP))         markers.push({ p: sounding.frzP, lbl: `0°C ${Math.round(sounding.frzZ)}m`, col: '#38BDF8' });
    if (Number.isFinite(sounding.wbzP))         markers.push({ p: sounding.wbzP, lbl: `WBZ ${Math.round(sounding.wbzZ)}m`, col: '#818CF8' });
    markers.sort((a, b) => pToY(a.p) - pToY(b.p));
    let lastTagY = -999;
    ctx.font = '600 9.5px Poppins, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const m of markers) {
      const y = pToY(m.p);
      if (y < padT + 8 || y > padT + plotH - 8) continue;
      ctx.strokeStyle = m.col;
      ctx.lineWidth = 1.1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath(); ctx.moveTo(padL + plotW - 64, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
      ctx.setLineDash([]);
      const drawY = Math.max(y, lastTagY + 14);
      if (drawY > padT + plotH - 8) continue;
      lastTagY = drawY;
      const twPx = ctx.measureText(m.lbl).width + 8;
      ctx.fillStyle = isDark ? 'rgba(15,21,32,0.86)' : 'rgba(255,255,255,0.90)';
      ctx.fillRect(padL + plotW - twPx - 2, drawY - 7, twPx, 14);
      ctx.fillStyle = m.col;
      ctx.fillText(m.lbl, padL + plotW - 6, drawY);
    }

    // 12. Interactive Hover Crosshair + Sample Dots
    if (hoverP != null) {
      const hy = pToY(hoverP);
      ctx.strokeStyle = isDark ? 'rgba(168,199,250,0.75)' : 'rgba(11,87,208,0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(padL, hy); ctx.lineTo(padL + plotW, hy); ctx.stroke();
      let nearI = 0, bestD = Infinity;
      for (let i = 0; i < n; i++) { const d = Math.abs(p[i] - hoverP); if (d < bestD) { bestD = d; nearI = i; } }
      for (const [val, col] of [[t[nearI], '#EF4444'], [td[nearI], '#10B981'], [tw[nearI], '#38BDF8']]) {
        const dx = tToX(val, pToY(p[nearI])), dy = pToY(p[nearI]);
        ctx.beginPath(); ctx.arc(dx, dy, 4, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = bg; ctx.lineWidth = 1.4; ctx.stroke();
      }
    }
    ctx.restore();

    // Frame & Axes
    ctx.strokeStyle = isDark ? '#334155' : '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.strokeRect(padL, padT, plotW, plotH);

    // Left Pressure (hPa) + Altitude (km) labels
    ctx.font = '600 10px Poppins, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const pp of isobars) {
      const y = pToY(pp);
      ctx.fillStyle = textCol;
      ctx.fillText(`${pp}`, padL - 6, y);
      // Approximate km label inside left axis
      let nearI = 0, bd = Infinity;
      for (let i = 0; i < n; i++) { const d = Math.abs(p[i] - pp); if (d < bd) { bd = d; nearI = i; } }
      if (Math.abs(p[nearI] - pp) < 35 && !isMob) {
        ctx.save();
        ctx.font = '500 9px Poppins, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = mutedCol;
        ctx.fillText(`${(z[nearI] / 1000).toFixed(1)}k`, padL + 10, y - 5);
        ctx.restore();
      }
    }

    // Bottom Isotherm Labels + Mixing Ratio Labels
    ctx.fillStyle = textCol;
    ctx.font = '500 10px Poppins, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let tc = -40; tc <= 40; tc += 10) {
      const x = tToX(tc, padT + plotH);
      if (x >= padL + 6 && x <= padL + plotW - 6) ctx.fillText(`${tc}°`, x, padT + plotH + 7);
    }

    // Right Meteorological Wind Barb Staff
    const barbX = padL + plotW + (isMob ? 26 : 32);
    ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.22)' : 'rgba(100,116,139,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(barbX, padT); ctx.lineTo(barbX, padT + plotH); ctx.stroke();

    const barbPressures = [1000, 950, 900, 850, 800, 700, 600, 500, 400, 300, 250, 200, 150, 100];
    let lastBarbY = 9999;
    for (const bp of barbPressures) {
      let nearI = 0, bd = Infinity;
      for (let i = 0; i < n; i++) { const d = Math.abs(p[i] - bp); if (d < bd) { bd = d; nearI = i; } }
      if (Math.abs(p[nearI] - bp) > 25) continue;
      const y = pToY(p[nearI]);
      if (Math.abs(y - lastBarbY) < 22) continue;
      lastBarbY = y;
      const agl = z[nearI] - sounding.elev;
      const col = agl <= 1200 ? '#EF4444' : agl <= 3200 ? '#10B981' : agl <= 6200 ? '#3B82F6' : (isDark ? '#A78BFA' : '#7C3AED');
      drawWindBarb(ctx, barbX, y, sounding.wDir[nearI], sounding.wKt[nearI], col);
    }

    return { sounding, padT, plotH, lnBot, lnTop };
  }

  // ---- Companion Hodograph Renderer (0-1, 1-3, 3-6, 6-9 km + Bunkers RM + SRH Fill) ----
  function drawHodograph(canvas, sounding, isDark) {
    if (!canvas || !sounding) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.min(canvas.clientWidth || 260, 320);
    canvas.style.height = `${size}px`;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bg = isDark ? '#0F1520' : '#FFFFFF';
    const gridCol = isDark ? 'rgba(148,163,184,0.20)' : 'rgba(100,116,139,0.22)';
    const textCol = isDark ? '#94A3B8' : '#64748B';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    const { n, z, u, v, elev, rm, lm, mean06 } = sounding;
    const MS_TO_KT = 1.943844;
    let maxKt = 45;
    for (let i = 0; i < n; i++) {
      if (z[i] - elev > 9500) break;
      const kt = Math.hypot(u[i], v[i]) * MS_TO_KT;
      if (kt > maxKt) maxKt = kt;
    }
    const maxRing = Math.ceil(maxKt / 20) * 20;
    const cx = size * 0.5, cy = size * 0.5;
    const radPx = size * 0.41;
    const toPx = (uMs, vMs) => [cx + (uMs * MS_TO_KT / maxRing) * radPx, cy - (vMs * MS_TO_KT / maxRing) * radPx];

    // Concentric Speed Rings
    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 1;
    ctx.font = '500 9px Poppins, sans-serif';
    ctx.fillStyle = textCol;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let r = 20; r <= maxRing; r += 20) {
      const rr = (r / maxRing) * radPx;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
      ctx.fillText(`${r}kt`, cx, cy + rr + 2);
    }
    // Axes + Compass
    ctx.beginPath();
    ctx.moveTo(cx - radPx, cy); ctx.lineTo(cx + radPx, cy);
    ctx.moveTo(cx, cy - radPx); ctx.lineTo(cx, cy + radPx);
    ctx.stroke();
    ctx.font = '700 10px Poppins, sans-serif';
    ctx.fillText('K', cx, cy - radPx - 13);
    ctx.fillText('G', cx, cy + radPx + 12);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('D', cx + radPx + 4, cy);
    ctx.textAlign = 'right'; ctx.fillText('B', cx - radPx - 4, cy);

    // Shaded 0-3 km SRH area relative to Bunkers RM
    const [rmX, rmY] = toPx(rm[0], rm[1]);
    ctx.beginPath();
    ctx.moveTo(rmX, rmY);
    for (let i = 0; i < n; i++) {
      if (z[i] - elev > 3000) break;
      const [px, py] = toPx(u[i], v[i]);
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = isDark ? 'rgba(16, 185, 129, 0.16)' : 'rgba(16, 185, 129, 0.14)';
    ctx.fill();

    // Color-coded altitude trace
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 1; i < n; i++) {
      const agl = z[i] - elev;
      if (agl > 10000) break;
      const [x0, y0] = toPx(u[i - 1], v[i - 1]);
      const [x1, y1] = toPx(u[i], v[i]);
      ctx.strokeStyle = agl <= 1000 ? '#EF4444' : agl <= 3000 ? '#10B981' : agl <= 6000 ? '#3B82F6' : '#A855F7';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }

    // Height Dots (1, 3, 6, 9 km)
    const kmMarks = [1000, 3000, 6000, 9000];
    ctx.font = '700 9.5px Poppins, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    for (const km of kmMarks) {
      let idx = -1;
      for (let i = 0; i < n; i++) if (z[i] - elev >= km) { idx = i; break; }
      if (idx < 0) continue;
      const [px, py] = toPx(u[idx], v[idx]);
      ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isDark ? '#F8FAFC' : '#0F172A'; ctx.fill();
      ctx.fillText(`${km / 1000}`, px + 4, py - 2);
    }

    // 0-6 km Mean Wind + Bunkers RM/LM markers
    const [mX, mY] = toPx(mean06[0], mean06[1]);
    ctx.strokeStyle = textCol; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(mX - 4, mY - 4); ctx.lineTo(mX + 4, mY + 4); ctx.moveTo(mX + 4, mY - 4); ctx.lineTo(mX - 4, mY + 4); ctx.stroke();

    ctx.beginPath(); ctx.arc(rmX, rmY, 4.5, 0, Math.PI * 2);
    ctx.strokeStyle = '#F59E0B'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#F59E0B'; ctx.font = '700 9px Poppins, sans-serif';
    ctx.fillText('RM', rmX + 6, rmY + 3);

    const [lmX, lmY] = toPx(lm[0], lm[1]);
    ctx.beginPath(); ctx.arc(lmX, lmY, 3.2, 0, Math.PI * 2);
    ctx.strokeStyle = '#38BDF8'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  function renderSkewTDetails(containerEl, tableEl, diagEl, sounding, parcelKey) {
    if (!sounding) return;
    if (diagEl) diagEl.textContent = sounding.diagnosis;

    const f0 = v => Number.isFinite(v) ? `${Math.round(v)}` : '—';
    const f1 = v => Number.isFinite(v) ? v.toFixed(1).replace('.', ',') : '—';
    const mAgl = v => Number.isFinite(v) ? `${Math.round(v)} m` : '—';
    const hPa = v => Number.isFinite(v) ? `${Math.round(v)} hPa` : '—';
    const capeTag = c => c >= 2500 ? ['Aşırı', 'sev-high'] : c >= 1000 ? ['Güçlü', 'sev-med'] : c >= 300 ? ['Orta', 'sev-low'] : ['Kararlı', 'sev-calm'];

    const sbT = capeTag(sounding.sb.cape);
    const muT = capeTag(sounding.mu.cape);
    const pSel = sounding[parcelKey] || sounding.sb;

    const card = (lbl, val, hint = '', sev = '') => `
      <div class="skewt-idx-card ${sev}">
        <div class="skewt-idx-lbl">${lbl}</div>
        <div class="skewt-idx-val">${val}</div>
        ${hint ? `<div class="skewt-idx-hint">${hint}</div>` : ''}
      </div>
    `;

    const cloudStr = sounding.cloudLayers.length
      ? sounding.cloudLayers.map(c => `${Math.round(c.baseZ)}–${Math.round(c.topZ)} m (%${Math.round(c.maxF * 100)})`).join(', ')
      : 'Belirgin bulut katmanı yok';
    const invStr = sounding.inversions.length
      ? sounding.inversions.map(iv => `${Math.round(iv.baseZ)}–${Math.round(iv.topZ)} m (+${iv.dt.toFixed(1)}°C)`).join(', ')
      : 'Yok';
    const dgzStr = Number.isFinite(sounding.dgz.botZ) && Number.isFinite(sounding.dgz.topZ)
      ? `${(sounding.dgz.botZ / 1000).toFixed(1)}–${(sounding.dgz.topZ / 1000).toFixed(1)} km`
      : '—';

    containerEl.innerHTML = `
      <div class="skewt-section">
        <div class="skewt-sec-title">Kararsızlık & Konveksiyon</div>
        <div class="skewt-indices">
          ${card('SBCAPE', `${f0(sounding.sb.cape)} J/kg`, sbT[0], sbT[1])}
          ${card('SBCIN', `${f0(sounding.sb.cin)} J/kg`, sounding.sb.cin < -100 ? 'Güçlü kapak' : sounding.sb.cin < -25 ? 'Orta kapak' : 'Zayıf kapak')}
          ${card('MLCAPE', `${f0(sounding.ml.cape)} J/kg`, `MLCIN ${f0(sounding.ml.cin)}`)}
          ${card('MUCAPE', `${f0(sounding.mu.cape)} J/kg`, `${f0(sounding.mu.startP)} hPa • ${muT[0]}`, muT[1])}
          ${card('DCAPE', `${f0(sounding.dcape)} J/kg`, sounding.dcape > 900 ? 'Kuvvetli hamle' : 'Normal hamle')}
          ${card('Lifted (LI)', f1(pSel.li), pSel.li < -4 ? 'Çok kararsız' : pSel.li < -1 ? 'Kararsız' : 'Kararlı')}
          ${card('Showalter', f1(sounding.showalter), sounding.showalter < 0 ? 'Konveksiyon olası' : 'Kararlı')}
          ${card('K İndeksi', f1(sounding.kIdx), sounding.kIdx > 35 ? 'Yaygın oraj' : sounding.kIdx > 25 ? 'Yerel oraj' : 'Düşük')}
          ${card('Total Totals', f1(sounding.tt), sounding.tt > 50 ? 'Oraj riski' : 'Normal')}
          ${card('SWEAT', f0(sounding.sweat), sounding.sweat > 300 ? 'Şiddetli fırtına' : 'Düşük')}
        </div>
      </div>

      <div class="skewt-section">
        <div class="skewt-sec-title">Kritik Seviyeler & Kış Profili</div>
        <div class="skewt-indices">
          ${card(`LCL (${pSel.id.toUpperCase()})`, mAgl(pSel.lclZ), `${hPa(pSel.lclP)} bulut tabanı`)}
          ${card(`LFC (${pSel.id.toUpperCase()})`, mAgl(pSel.lfcZ), hPa(pSel.lfcP))}
          ${card(`EL (${pSel.id.toUpperCase()})`, Number.isFinite(pSel.elZ) ? `${(pSel.elZ / 1000).toFixed(1)} km` : '—', `${hPa(pSel.elP)} bulut tepesi`)}
          ${card('CCL / Tkonv', `${f1(sounding.tConv)}°C`, `${hPa(sounding.cclP)} tetikleme`)}
          ${card('0°C Donma', mAgl(sounding.frzZ), `${hPa(sounding.frzP)} • MSL ${f0(sounding.elev + sounding.frzZ)}m`)}
          ${card('Islak 0°C (WBZ)', mAgl(sounding.wbzZ), `${hPa(sounding.wbzP)} kar/yağmur`)}
          ${card('DGZ (-12/-18°C)', dgzStr, Number.isFinite(sounding.dgz.meanRh) ? `Ort. nem %${Math.round(sounding.dgz.meanRh)}` : 'Kar büyüme zonu')}
          ${card('850 / 500 hPa T', `${f1(sounding.t850)}° / ${f1(sounding.t500)}°`, `700 hPa: ${f1(sounding.t700)}°C`)}
        </div>
      </div>

      <div class="skewt-section">
        <div class="skewt-sec-title">Rüzgâr Kayması (Shear) & Şiddetli Hava</div>
        <div class="skewt-indices">
          ${card('Kayma 0–1 km', `${f0(sounding.shear1Kt)} kt`, `${Math.round(sounding.shear1Kt * 1.852)} km/h`)}
          ${card('Kayma 0–3 km', `${f0(sounding.shear3Kt)} kt`, `${Math.round(sounding.shear3Kt * 1.852)} km/h`)}
          ${card('Kayma 0–6 km', `${f0(sounding.shear6Kt)} kt`, sounding.shear6Kt > 40 ? 'Süperhücre destekli' : sounding.shear6Kt > 25 ? 'Organize hücre' : 'Zayıf', sounding.shear6Kt > 40 ? 'sev-med' : '')}
          ${card('SRH 0–1 km', `${f0(sounding.srh1)} m²/s²`, sounding.srh1 > 150 ? 'Düşük seviye dönme' : 'Normal')}
          ${card('SRH 0–3 km', `${f0(sounding.srh3)} m²/s²`, sounding.srh3 > 250 ? 'Güçlü helisite' : 'Normal')}
          ${card('Fırtına Hareketi', `${f0(sounding.stormDir)}° / ${f0(sounding.stormKt)} kt`, 'Bunkers Sağ (RM)')}
          ${card('EHI / SCP', `${f1(sounding.ehi)} / ${f1(sounding.scp)}`, sounding.scp >= 1 ? 'Süperhücre olası' : 'Normal', sounding.scp >= 1 ? 'sev-high' : '')}
          ${card('STP (Hortum)', f1(sounding.stp), sounding.stp >= 1 ? 'Hortum riski' : 'Düşük', sounding.stp >= 1 ? 'sev-high' : '')}
        </div>
      </div>

      <div class="skewt-section">
        <div class="skewt-sec-title">Nem, Dikey Gradyan (Lapse) & Katmanlar</div>
        <div class="skewt-indices">
          ${card('PWAT (Su Buharı)', `${f1(sounding.pwat)} mm`, sounding.pwat > 30 ? 'Yüksek nem' : sounding.pwat < 12 ? 'Kuru kolon' : 'Orta nem')}
          ${card('Lapse 0–3 km', `${f1(sounding.lapse03)} °C/km`, sounding.lapse03 > 7.5 ? 'Dik gradyan' : 'Normal')}
          ${card('Lapse 700–500', `${f1(sounding.lapse75)} °C/km`, sounding.lapse75 > 7.0 ? 'Dik orta katman' : 'Normal')}
          ${card('Bulut Katmanları', `${sounding.cloudLayers.length} katman`, cloudStr)}
          ${card('Enversiyon', sounding.inversions.length ? `${sounding.inversions.length} tabaka` : 'Yok', invStr)}
        </div>
      </div>
    `;

    if (tableEl) {
      tableEl.innerHTML = `
        <table class="skewt-lvl-table">
          <thead>
            <tr>
              <th>Basınç</th><th>Rakım</th><th>T (°C)</th><th>Td (°C)</th><th>Tw (°C)</th>
              <th>Nem</th><th>θe (K)</th><th>w (g/kg)</th><th>Rüzgar</th>
            </tr>
          </thead>
          <tbody>
            ${sounding.tableLevels.map(r => `
              <tr>
                <td><strong>${r.label}</strong></td>
                <td>${Math.round(r.z)} m</td>
                <td style="color:#EF4444;font-weight:600;">${r.t.toFixed(1)}</td>
                <td style="color:#10B981;">${r.td.toFixed(1)}</td>
                <td style="color:#38BDF8;">${r.tw.toFixed(1)}</td>
                <td>%${Math.round(r.rh)}</td>
                <td>${Math.round(r.thetaE)}</td>
                <td>${r.mix.toFixed(1)}</td>
                <td>${Math.round(r.wKmh)} km/h (${Math.round(r.wKt)}kt) ${compassTr(r.wDir)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }
  }

  // ---- Interactive 30-Member METFS 30 M Ensemble Plume Chart Renderer (GEFS / ECMWF ENS Style) ----
  function drawEnsemblePlume(canvas, ens, opts) {
    if (!canvas || !ens || !ens.hours) return null;
    const isDark = Boolean(opts?.isDark);
    const pMode = opts?.precipMode || 'hourly'; // 'hourly' | 'cum'
    const selectedMember = opts?.selectedMember || 'ALL'; // 'ALL' | 'CTRL' | 'MEAN' | 'P01'..'P30'
    const hoveredMember = opts?.hoveredMember || null;    // dynamic curve closest to cursor
    const hoverIdx = opts?.hoverIdx ?? -1;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const W = Math.max(300, Math.round(rect.width || 800));
    const H = Math.max(400, Math.round(rect.height || 530));
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bg = isDark ? '#0E1520' : '#FFFFFF';
    const gridCol = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.10)';
    const dayCol = isDark ? 'rgba(148,163,184,0.34)' : 'rgba(15,23,42,0.22)';
    const txtCol = isDark ? '#CBD5E1' : '#334155';
    const titleCol = isDark ? '#F1F5F9' : '#0F172A';
    const ctrlCol = isDark ? '#FBBF24' : '#D97706';
    const meanCol = '#EF4444';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const padL = W < 520 ? 40 : 50;
    const padR = W < 520 ? 38 : 48;
    const padT = 28;
    const gap = 56;
    const padB = 26;
    const plotW = W - padL - padR;
    const availH = H - padT - gap - padB;
    const topH = Math.round(availH * 0.56);
    const botY = padT + topH + gap;
    const botH = availH - topH;
    const N = ens.hours;
    const xOf = i => padL + (i / Math.max(1, N - 1)) * plotW;

    // 1. Vertical 00:00 TSİ Day Dividers & Non-Overlapping Date Labels (cleanly below top plot & below bottom plot)
    ctx.save();
    ctx.font = '600 10.5px Poppins, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    let lastLblX = -999;
    for (let i = 0; i < N; i++) {
      const d = toTrDate(ens.times[i]);
      if (d.getUTCHours() === 0 || i === 0) {
        const x = xOf(i);
        ctx.strokeStyle = d.getUTCHours() === 0 ? dayCol : gridCol;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, padT); ctx.lineTo(x, padT + topH);
        ctx.moveTo(x, botY); ctx.lineTo(x, botY + botH);
        ctx.stroke();

        const lblX = i === 0 ? Math.max(padL + 18, x) : x;
        if (lblX - lastLblX >= 46 && lblX <= padL + plotW - 18) {
          ctx.fillStyle = txtCol;
          const lbl = `${d.getUTCDate()} ${MONTHS_SHORT_TR[d.getUTCMonth()]}`;
          ctx.fillText(lbl, lblX, padT + topH + 7);
          ctx.fillText(lbl, lblX, botY + botH + 7);
          lastLblX = lblX;
        }
      }
    }
    ctx.restore();

    // =====================================================
    // TOP PANEL: 2 m TEMPERATURE ENSEMBLE (°C)
    // =====================================================
    let tLo = Infinity, tHi = -Infinity;
    for (let i = 0; i < N; i++) {
      if (ens.stats.tMin[i] < tLo) tLo = ens.stats.tMin[i];
      if (ens.stats.tMax[i] > tHi) tHi = ens.stats.tMax[i];
    }
    const tPad = Math.max(2, (tHi - tLo) * 0.12);
    tLo = Math.floor((tLo - tPad) / 2) * 2;
    tHi = Math.ceil((tHi + tPad) / 2) * 2;
    if (tHi - tLo < 8) { tLo -= 4; tHi += 4; }
    const yT = v => padT + (1 - (v - tLo) / (tHi - tLo)) * topH;

    // Horizontal T grid & 0°C freezing line
    const tStep = (tHi - tLo) <= 16 ? 2 : (tHi - tLo) <= 32 ? 4 : 6;
    ctx.font = '500 10px Poppins, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let v = Math.ceil(tLo / tStep) * tStep; v <= tHi; v += tStep) {
      const y = yT(v);
      ctx.strokeStyle = v === 0 ? (isDark ? 'rgba(56,189,248,0.65)' : 'rgba(2,132,199,0.55)') : gridCol;
      ctx.lineWidth = v === 0 ? 1.4 : 1;
      if (v === 0) ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = v === 0 ? '#38BDF8' : txtCol;
      ctx.fillText(`${v}°`, padL - 6, y);
    }

    // Panel title
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = '700 11.5px Poppins, sans-serif';
    ctx.fillStyle = titleCol;
    ctx.fillText(
      plotW < 360 ? '2 m Sıcaklık Ensemble (°C) — P01..P30' : '2 m Sıcaklık Ensemble (°C) — P01..P30 + Kontrol + Ort.',
      padL, 7
    );

    // P10-P90 & P25-P75 shaded probability bands
    function drawBand(hiArr, loArr, fill) {
      ctx.beginPath();
      for (let i = 0; i < N; i++) {
        const x = xOf(i), y = yT(hiArr[i]);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let i = N - 1; i >= 0; i--) ctx.lineTo(xOf(i), yT(loArr[i]));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    drawBand(ens.stats.tP90, ens.stats.tP10, isDark ? 'rgba(56,189,248,0.12)' : 'rgba(14,165,233,0.11)');
    drawBand(ens.stats.tP75, ens.stats.tP25, isDark ? 'rgba(56,189,248,0.18)' : 'rgba(14,165,233,0.16)');

    const focusMemberId = (hoveredMember && hoveredMember.startsWith('P'))
      ? hoveredMember
      : (selectedMember.startsWith('P') ? selectedMember : null);
    const hasFilterFocus = Boolean(focusMemberId || selectedMember === 'CTRL' || selectedMember === 'MEAN');

    // 30 Member Spaghetti Lines (P01..P30)
    for (let m = 0; m < ens.members.length; m++) {
      const mem = ens.members[m];
      if (focusMemberId === mem.id) continue; // draw focused member last on top!
      ctx.beginPath();
      for (let i = 0; i < N; i++) {
        const x = xOf(i), y = yT(mem.tempC[i]);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = mem.color;
      ctx.globalAlpha = hasFilterFocus ? 0.14 : 0.48;
      ctx.lineWidth = 1.05;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Control Line
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = xOf(i), y = yT(ens.control.tempC[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ctrlCol;
    ctx.globalAlpha = focusMemberId ? 0.38 : 0.95;
    ctx.lineWidth = (selectedMember === 'CTRL' || hoveredMember === 'CTRL') ? 3.0 : 2.0;
    ctx.setLineDash([6, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ensemble Mean Line
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = xOf(i), y = yT(ens.stats.tMean[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = meanCol;
    ctx.globalAlpha = focusMemberId ? 0.44 : 1.0;
    ctx.lineWidth = (selectedMember === 'MEAN' || hoveredMember === 'MEAN') ? 3.2 : 2.5;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Highlighted Member on top (clicked or dynamically hovered)
    if (focusMemberId) {
      const mem = ens.members.find(m => m.id === focusMemberId);
      if (mem) {
        ctx.beginPath();
        for (let i = 0; i < N; i++) {
          const x = xOf(i), y = yT(mem.tempC[i]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = bg;
        ctx.lineWidth = 4.6;
        ctx.stroke();
        ctx.strokeStyle = mem.color;
        ctx.lineWidth = 2.8;
        ctx.stroke();
      }
    }

    // =====================================================
    // BOTTOM PANEL: PRECIPITATION ENSEMBLE & PoP / SNOW PROB
    // =====================================================
    const isCum = pMode === 'cum';
    let pHi = 2;
    for (let i = 0; i < N; i++) {
      const v = isCum ? ens.stats.pCumMax[i] : ens.stats.pMax[i];
      if (v > pHi) pHi = v;
    }
    pHi = isCum
      ? Math.max(5, Math.ceil(pHi / 5) * 5)
      : Math.max(2, Math.ceil(pHi * 1.15));
    const yP = v => botY + (1 - Math.max(0, v) / pHi) * botH;

    // Gridlines for precipitation (left axis) & Probability % (right axis)
    ctx.font = '500 10px Poppins, sans-serif';
    ctx.textBaseline = 'middle';
    for (let k = 0; k <= 4; k++) {
      const frac = k / 4;
      const y = botY + (1 - frac) * botH;
      ctx.strokeStyle = gridCol;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillStyle = txtCol;
      const val = pHi * frac;
      ctx.fillText(val >= 10 ? `${Math.round(val)}` : val.toFixed(1), padL - 6, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = isDark ? '#60A5FA' : '#2563EB';
      ctx.fillText(`%${Math.round(frac * 100)}`, padL + plotW + 5, y);
    }

    // Bottom panel title cleanly below top X-axis date labels (zero overlap!)
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = '700 11.5px Poppins, sans-serif';
    ctx.fillStyle = titleCol;
    const botTitle = plotW < 400
      ? (isCum ? 'Toplam Yağış (mm) • Sağ: Olasılık (%)' : 'Saatlik Yağış (mm/s) • Sağ: Olasılık (%)')
      : (isCum ? 'Toplam Yağış Ensemble (mm) • Sağ Eksen: Yağış / Kar Olasılığı (%)' : 'Saatlik Yağış Ensemble (mm/s) • Sağ Eksen: Yağış / Kar Olasılığı (%)');
    ctx.fillText(botTitle, padL, botY - 20);

    // Subtle background PoP% and SnowProb% bars (right 0..100% scale)
    const barW = Math.max(1.5, plotW / N);
    for (let i = 0; i < N; i++) {
      const pop = ens.stats.popPct[i];
      const snp = ens.stats.snowProbPct[i];
      const x = xOf(i) - barW * 0.5;
      if (pop > 2) {
        const bh = (pop / 100) * botH;
        ctx.fillStyle = isDark ? 'rgba(59,130,246,0.16)' : 'rgba(59,130,246,0.13)';
        ctx.fillRect(x, botY + botH - bh, barW, bh);
      }
      if (snp > 2) {
        const sh = (snp / 100) * botH;
        ctx.fillStyle = isDark ? 'rgba(165,243,252,0.28)' : 'rgba(6,182,212,0.24)';
        ctx.fillRect(x, botY + botH - sh, barW, sh);
      }
    }

    // 30 Member Precipitation Spaghetti Curves
    for (let m = 0; m < ens.members.length; m++) {
      const mem = ens.members[m];
      if (focusMemberId === mem.id) continue;
      const arr = isCum ? mem.precipCumMm : mem.precipMm;
      ctx.beginPath();
      for (let i = 0; i < N; i++) {
        const x = xOf(i), y = yP(arr[i]);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = mem.color;
      ctx.globalAlpha = hasFilterFocus ? 0.13 : 0.42;
      ctx.lineWidth = 0.95;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Control precip
    const ctrlPArr = isCum ? ens.control.precipCumMm : ens.control.precipMm;
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = xOf(i), y = yP(ctrlPArr[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ctrlCol;
    ctx.globalAlpha = focusMemberId ? 0.36 : 0.95;
    ctx.lineWidth = (selectedMember === 'CTRL' || hoveredMember === 'CTRL') ? 2.8 : 1.8;
    ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Mean precip
    const meanPArr = isCum ? ens.stats.pCumMean : ens.stats.pMean;
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = xOf(i), y = yP(meanPArr[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = meanCol;
    ctx.globalAlpha = focusMemberId ? 0.42 : 1.0;
    ctx.lineWidth = (selectedMember === 'MEAN' || hoveredMember === 'MEAN') ? 3.0 : 2.4;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Highlighted Member Precip
    if (focusMemberId) {
      const mem = ens.members.find(m => m.id === focusMemberId);
      if (mem) {
        const arr = isCum ? mem.precipCumMm : mem.precipMm;
        ctx.beginPath();
        for (let i = 0; i < N; i++) {
          const x = xOf(i), y = yP(arr[i]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = bg;
        ctx.lineWidth = 4.4;
        ctx.stroke();
        ctx.strokeStyle = mem.color;
        ctx.lineWidth = 2.8;
        ctx.stroke();
      }
    }

    // Plot frames
    ctx.strokeStyle = dayCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(padL, padT, plotW, topH);
    ctx.strokeRect(padL, botY, plotW, botH);

    // Interactive Vertical Crosshair & scenario dots on hover/touch
    if (hoverIdx >= 0 && hoverIdx < N) {
      const x = xOf(hoverIdx);
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.78)' : 'rgba(15,23,42,0.68)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, padT); ctx.lineTo(x, padT + topH);
      ctx.moveTo(x, botY); ctx.lineTo(x, botY + botH);
      ctx.stroke();
      ctx.setLineDash([]);

      const dot = (yy, col, r = 4) => {
        ctx.beginPath(); ctx.arc(x, yy, r, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = bg; ctx.lineWidth = 1.5; ctx.stroke();
      };
      // Show subtle dots for all 20 members at crosshair, plus prominent dots for Mean/Ctrl/Focused
      for (let m = 0; m < ens.members.length; m++) {
        const mem = ens.members[m];
        if (mem.id === focusMemberId) continue;
        dot(yT(mem.tempC[hoverIdx]), mem.color, 2.3);
      }
      dot(yT(ens.stats.tMean[hoverIdx]), meanCol, 4.5);
      dot(yT(ens.control.tempC[hoverIdx]), ctrlCol, 3.8);
      dot(yP(meanPArr[hoverIdx]), meanCol, 4.2);
      dot(yP(ctrlPArr[hoverIdx]), ctrlCol, 3.6);
      if (focusMemberId) {
        const mem = ens.members.find(m => m.id === focusMemberId);
        if (mem) {
          dot(yT(mem.tempC[hoverIdx]), mem.color, 5.2);
          dot(yP((isCum ? mem.precipCumMm : mem.precipMm)[hoverIdx]), mem.color, 4.8);
        }
      }
      ctx.restore();
    }

    return { padL, padR, padT, topH, botY, botH, gap, plotW, W, H, N, tLo, tHi, pHi };
  }

  return {
    TABLE_COLUMNS,
    formatTurkishTime, formatNowClock, compassTr, formatParamShort,
    renderViewport1cmProgressive,
    drawMapOverlay, forecastWorkersReady, renderLegend, renderPointCard,
    renderForecastTable, drawSkewT, drawHodograph, renderSkewTDetails,
    drawEnsemblePlume
  };
})();
