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
    const fineGrid = isNow ? state.nowData?.marmaraGrid : null;
    if (!baseGrid) return null;

    const mapBounds = map.getBounds();
    const dom = baseGrid.domain;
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

    const demZ = Engine.chooseDemZoom(map.getZoom());

    const lons = new Float64Array(cw);
    const lats = new Float64Array(ch);
    const mercN = Math.log(Math.tan(Math.PI / 4 + (n * Math.PI) / 360));
    const mercS = Math.log(Math.tan(Math.PI / 4 + (s * Math.PI) / 360));
    for (let i = 0; i < cw; i++) lons[i] = w + ((i + 0.5) / cw) * (e - w);
    for (let j = 0; j < ch; j++) {
      const m = mercN - ((j + 0.5) / ch) * (mercN - mercS);
      lats[j] = (2 * Math.atan(Math.exp(m)) - Math.PI / 2) * (180 / Math.PI);
    }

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

  function renderViewport1cmProgressive(map, state, gen, onResult) {
    // Pass 1: Fast preview (~8 ms) that also measures live viewport min..max for automatic dynamic legend!
    const fastJob = createViewportJob(map, state, 100000, 1, null);
    if (!fastJob) return;
    processJobRows(fastJob, 0);
    if (gen !== state.renderGen) return;
    const liveScale = fastJob.scale;
    onResult({
      canvas: fastJob.c,
      domain: fastJob.domain,
      scale: liveScale,
      paramId: fastJob.paramId,
      demZ: fastJob.demZ
    });

    // Pass 2: Windy-style HiDPI crisp 1 cm render (sharper on desktop zoom, 8 ms time-sliced -> zero freeze)
    const isDesktop = window.innerWidth > 768;
    const dprBoost = isDesktop ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
    const hdBudget = isDesktop ? 1650000 : 480000;
    const hdJob = createViewportJob(map, state, hdBudget, dprBoost, liveScale);
    if (!hdJob || (hdJob.cw <= fastJob.cw && hdJob.ch <= fastJob.ch)) return;

    function step() {
      if (gen !== state.renderGen) return;
      const done = processJobRows(hdJob, 8);
      if (done) {
        if (gen !== state.renderGen) return;
        onResult({
          canvas: hdJob.c,
          domain: hdJob.domain,
          scale: liveScale,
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

  function drawMapValueLabels(ctx, map, state, w, h) {
    const Engine = window.METFS_ENGINE;
    const paramId = state.selectedParameter;
    const stepPx = window.innerWidth <= 768 ? 60 : 68;
    const startY = 86;
    const startX = 48;

    ctx.save();
    ctx.font = '600 11.5px Poppins, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(8, 12, 20, 0.90)';
    ctx.lineWidth = 3.2;
    ctx.fillStyle = '#FFFFFF';

    // Ventusky-style clean floating numbers positioned cleanly away from wind arrows
    for (let sy = startY; sy < h - 94; sy += stepPx) {
      for (let sx = startX; sx < w - 46; sx += stepPx) {
        const ll = map.containerPointToLatLng([sx, sy]);
        const { val } = Engine.evalAtPointSync(ll.lat, ll.lng, paramId, state);
        const txt = formatParamShort(paramId, val);
        if (!txt) continue;

        ctx.strokeText(txt, sx, sy);
        ctx.fillText(txt, sx, sy);
      }
    }
    ctx.restore();
  }

  // ---- Main Map Overlay Canvas Draw (WeatherMapOverlay.kt 1:1) ----
  function drawMapOverlay(canvas, map, state) {
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth, h = window.innerHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (!state.isReady) return;

    const alpha = Math.max(0, Math.min(1, state.opacity));
    const zoom = map.getZoom();
    const isCat = state.selectedParameter === 'PRECIP_TYPE';

    // Draw razor-sharp 30 m HD viewport bitmap aligned geographically
    if (state.viewportLayer && state.viewportLayer.canvas && alpha > 0) {
      const d = state.viewportLayer.domain;
      const nw = map.latLngToContainerPoint([d.LAT_MAX, d.LON_MIN]);
      const se = map.latLngToContainerPoint([d.LAT_MIN, d.LON_MAX]);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.imageSmoothingEnabled = !isCat;
      if (!isCat) ctx.imageSmoothingQuality = 'high';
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

    // Wind Arrows (WeatherMapOverlay.kt white arrow + dark halo) — all of Türkiye in METFS NOW!
    if (state.showWindArrows) {
      drawWindArrows(ctx, map, state, w, h);
    }

    // Optional: Map value labels at places (controlled by Settings)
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
    const fineGrid = isNow ? state.nowData?.marmaraGrid : null;
    if (!baseGrid) return;

    const spacingPx = window.innerWidth <= 768 ? 44 : 40;
    const valStep = window.innerWidth <= 768 ? 60 : 68;
    const avoidLabels = Boolean(state.showMapValues);
    const dBase = baseGrid.domain;
    const dFine = fineGrid ? fineGrid.domain : null;
    const useFine = Boolean(fineGrid && map.getZoom() >= 8.5);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let sy = 62; sy < h - 90; sy += spacingPx) {
      for (let sx = 34; sx < w - 34; sx += spacingPx) {
        // Avoid colliding with map value numbers when both are visible
        if (avoidLabels) {
          const rx = Math.abs(((sx - 48) % valStep + valStep) % valStep);
          const ry = Math.abs(((sy - 86) % valStep + valStep) % valStep);
          const dx = Math.min(rx, valStep - rx);
          const dy = Math.min(ry, valStep - ry);
          if (dx < 22 && dy < 14) continue;
        }
        const ll = map.containerPointToLatLng([sx, sy]);
        if (ll.lat < dBase.LAT_MIN || ll.lat > dBase.LAT_MAX || ll.lng < dBase.LON_MIN || ll.lng > dBase.LON_MAX) continue;
        const g = (useFine && ll.lat >= dFine.LAT_MIN && ll.lat <= dFine.LAT_MAX && ll.lng >= dFine.LON_MIN && ll.lng <= dFine.LON_MAX)
          ? fineGrid : baseGrid;
        const u = Engine.sampleGrid(g, 'WIND_U', ll.lat, ll.lng);
        const v = Engine.sampleGrid(g, 'WIND_V', ll.lat, ll.lng);
        if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
        const spd = Math.hypot(u, v);
        if (spd < 1.5) continue;

        // Meteorological vector direction (blowing towards u, -v in screen coords)
        const angle = Math.atan2(-v, u);
        const len = Math.max(8, Math.min(18, 7 + spd * 0.22));
        const half = len * 0.5;

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(angle);

        // Dark halo
        ctx.strokeStyle = 'rgba(10, 16, 26, 0.82)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-half, 0);
        ctx.lineTo(half, 0);
        ctx.moveTo(half - 4.5, -3.5);
        ctx.lineTo(half, 0);
        ctx.lineTo(half - 4.5, 3.5);
        ctx.stroke();

        // Crisp white stroke
        ctx.strokeStyle = 'rgba(242, 247, 255, 0.96)';
        ctx.lineWidth = 1.45;
        ctx.stroke();

        ctx.restore();
      }
    }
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

    const showSnow = state.selectedParameter === 'SNOW_1H' || state.selectedParameter === 'SNOW_ACCUM' || pt.snow1hCm >= 0.05 || pt.snowAccumCm >= 0.1;
    const coreParams = ['LIGHTNING', 'FOG', 'RADAR', 'SAT_IR', 'SAT_VIS'];
    const showCore = coreParams.includes(state.selectedParameter) || pt.lightningFlKm2H >= 0.01 || pt.visibilityM < 5000 || pt.radarDbz >= 5;

    let extraHtml = '';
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

    if (state.isNow) {
      const cbText = (pt.cloudBaseM == null || Number.isNaN(pt.cloudBaseM) || pt.cloudBaseM < 0) ? 'Bulut yok' : `${Math.round(pt.cloudBaseM / 10) * 10} m`;
      extraHtml += `
        <div class="metric-row cols-3">
          ${metric('Islak Term.', `${pt.wetBulbC.toFixed(1)}°C`)}
          ${metric('Basınç (DSB)', Number.isFinite(pt.mslpHpa) ? `${pt.mslpHpa.toFixed(1)} hPa` : '—')}
          ${metric('3 sa değişim', Number.isFinite(pt.pTend3h) ? `${pt.pTend3h >= 0 ? '+' : ''}${pt.pTend3h.toFixed(1)} hPa` : '—')}
        </div>
        <div class="metric-row cols-3">
          ${metric('Bulut tabanı', cbText)}
          ${metric('Buzlanma', Number.isFinite(pt.icingPct) ? `%${Math.round(pt.icingPct)}` : '—')}
          ${metric('Hamle', `${Math.round(pt.windGustKmh)} km/h`)}
        </div>
        <div class="metric-row cols-3">
          ${metric('Yağış 1 sa', `${(pt.rain1h || 0).toFixed(1)} mm`)}
          ${metric('Yağış 24 sa', `${(pt.rain24h || 0).toFixed(1)} mm`)}
          ${metric('Donma sev.', Number.isFinite(pt.freezingLevelM) ? `${Math.round(pt.freezingLevelM / 50) * 50} m` : '—')}
        </div>
      `;
    } else {
      extraHtml += `
        <button id="btn-open-detail" class="detail-btn" ${state.isLoadingTable ? 'disabled' : ''}>
          <span class="material-symbols-rounded">table_chart</span>
          <span>${state.isLoadingTable ? 'Yükleniyor...' : 'Konum Detayı'}</span>
        </button>
      `;
    }

    el.innerHTML = `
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
        ${metric('Yağış', `${pt.precipMmH.toFixed(1)} mm/s`)}
        ${metric('Tip', PrecipTypeCode.labelTr(pt.precipTypeCode))}
      </div>
      ${extraHtml}
    `;

    el.querySelector('#btn-dismiss-point').onclick = handlers.onDismiss;
    const detBtn = el.querySelector('#btn-open-detail');
    if (detBtn) detBtn.onclick = handlers.onOpenDetail;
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

  function formatCellHtml(colId, r, dark) {
    switch (colId) {
      case 'T2M': {
        const [bg, fg] = tempBadge(r.tempC, dark);
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:700;">${fmt1(r.tempC)}</span>`;
      }
      case 'HISSEDILEN': {
        const [bg, fg] = tempBadge(r.feelsLikeC, dark);
        return `<span class="cell-badge" style="background:${bg};color:${fg};">${fmt1(r.feelsLikeC)}</span>`;
      }
      case 'TD': {
        const [bg, fg] = tempBadge(r.dewpointC, dark);
        return `<span class="cell-badge" style="background:${bg};color:${fg};">${fmt1(r.dewpointC)}</span>`;
      }
      case 'NEM': {
        const rh = Math.round(r.humidityPct);
        const bg = !dark
          ? (rh >= 85 ? '#D6EAFC' : rh >= 65 ? '#EAF2F8' : '#FAF0E4')
          : (rh >= 85 ? '#183856' : rh >= 65 ? '#1E2C3E' : '#3A3022');
        return `<span class="cell-badge" style="background:${bg};">${rh}</span>`;
      }
      case 'BULUT': {
        const c = r.cloudTotalPct;
        if (c < 12) return `<span>${c}</span>`;
        const bg = !dark
          ? (c >= 85 ? '#B4C0D0' : c >= 55 ? '#CBD5E1' : '#E2E8F0')
          : (c >= 85 ? '#445268' : c >= 55 ? '#344054' : '#263040');
        return `<span class="cell-badge" style="background:${bg};">${c}</span>`;
      }
      case 'RUZGAR': {
        const w = Math.round(r.windSpeedKmh);
        const bg = w >= 45 ? (dark ? '#702822' : '#FECEC8') : w >= 28 ? (dark ? '#5E4616' : '#FEECBA') : '';
        return bg ? `<span class="cell-badge" style="background:${bg};font-weight:700;">${w}</span>` : `<span>${w}</span>`;
      }
      case 'YON': {
        const rot = Math.round((r.windDirDeg + 180) % 360);
        return `<span class="wind-dir-cell"><span style="display:inline-block;transform:rotate(${rot}deg);font-size:13px;">↑</span>${compassTr(r.windDirDeg)}</span>`;
      }
      case 'YAGIS': {
        if (r.precipMm < 0.05) return `<span style="color:var(--tbl-text-muted);">0,0</span>`;
        const bg = !dark ? (r.precipMm >= 2.5 ? '#ACD6FE' : '#DAEEFF') : (r.precipMm >= 2.5 ? '#164A86' : '#18365C');
        const fg = dark ? '#BAE2FF' : '#0C4898';
        return `<span class="cell-badge" style="background:${bg};color:${fg};font-weight:600;">${fmt1(r.precipMm)}</span>`;
      }
      case 'TIP': {
        const p = precipBadge(r.precipTypeCode, dark);
        if (!p) return `<span style="color:var(--tbl-text-muted);">—</span>`;
        return `<span class="cell-badge" style="background:${p[0]};color:${p[1]};font-weight:600;">${r.precipTypeLabel}</span>`;
      }
      case 'KAR': return r.snow1hCm < 0.05 ? `<span style="color:var(--tbl-text-muted);">0,0</span>` : `<strong>${fmt1(r.snow1hCm)}</strong>`;
      case 'KAR_BIRIKIM': return r.snowAccumCm < 0.1 ? `<span style="color:var(--tbl-text-muted);">0,0</span>` : `<strong>${fmt1(r.snowAccumCm)}</strong>`;
      case 'YILDIRIM': return r.lightningFlKm2H < 0.01 ? `<span style="color:var(--tbl-text-muted);">—</span>` : r.lightningFlKm2H.toFixed(2);
      case 'SIS': return r.visibilityM >= 10000 ? '10+ km' : (r.visibilityM >= 1000 ? `${(r.visibilityM / 1000).toFixed(1)} km` : `${Math.round(r.visibilityM)} m`);
      case 'RADAR': return r.radarDbz < 5 ? `<span style="color:var(--tbl-text-muted);">—</span>` : `${Math.round(r.radarDbz)}`;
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

  // ---- Skew-T Log-P Canvas Renderer (SkewTDiagram.kt) ----
  function drawSkewT(canvas, profileJson, hourIdx, isDark, hoverP) {
    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth || 640;
    const cssH = 440;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bg = isDark ? '#121720' : '#FFFFFF';
    const gridCol = isDark ? 'rgba(148,163,184,0.18)' : 'rgba(100,116,139,0.20)';
    const textCol = isDark ? '#CBD5E1' : '#334155';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const padL = 46, padR = 54, padT = 16, padB = 30;
    const plotW = cssW - padL - padR;
    const plotH = cssH - padT - padB;
    const pBot = 1020, pTop = 180;
    const lnBot = Math.log(pBot), lnTop = Math.log(pTop);
    const tMin = -45, tMax = 40;
    const skewFactor = 0.72;

    const pToY = p => padT + ((Math.log(p) - lnTop) / (lnBot - lnTop)) * plotH;
    const tToX = (t, y) => {
      const yNorm = (padT + plotH - y) / plotH; // 0 bottom, 1 top
      const base = ((t - tMin) / (tMax - tMin)) * plotW;
      return padL + base + yNorm * plotW * skewFactor;
    };

    // Clip plot area
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, plotH);
    ctx.clip();

    // Isobars
    const isobars = [1000, 925, 850, 700, 500, 400, 300, 200];
    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 1;
    for (const p of isobars) {
      const y = pToY(p);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    }

    // Skewed Isotherms
    for (let t = -80; t <= 40; t += 10) {
      ctx.beginPath();
      ctx.strokeStyle = t === 0 ? 'rgba(56, 189, 248, 0.75)' : gridCol;
      ctx.lineWidth = t === 0 ? 1.8 : 1;
      ctx.moveTo(tToX(t, padT + plotH), padT + plotH);
      ctx.lineTo(tToX(t, padT), padT);
      ctx.stroke();
    }

    // Extract sounding levels
    const h = profileJson.hourly;
    const levels = [];
    for (const p of SKEWT_LEVELS) {
      const t = h[`temperature_${p}hPa`]?.[hourIdx];
      const rh = h[`relative_humidity_${p}hPa`]?.[hourIdx];
      const ws = h[`wind_speed_${p}hPa`]?.[hourIdx];
      const wd = h[`wind_direction_${p}hPa`]?.[hourIdx];
      const gh = h[`geopotential_height_${p}hPa`]?.[hourIdx];
      if (t != null && rh != null) {
        levels.push({ p, t, td: calcDewpoint(t, rh), rh, ws: ws ?? 0, wd: wd ?? 0, gh: gh ?? 0 });
      }
    }

    // Parcel path (simple dry-to-moist lift from surface)
    if (levels.length >= 2) {
      const sfc = levels[0];
      ctx.beginPath();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      levels.forEach((lv, i) => {
        const y = pToY(lv.p);
        const dzKm = Math.max(0, (lv.gh - sfc.gh) / 1000);
        const tParcel = sfc.t - dzKm * 6.5;
        const x = tToX(tParcel, y);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      // Dewpoint curve (Green)
      ctx.beginPath();
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2.4;
      levels.forEach((lv, i) => {
        const y = pToY(lv.p), x = tToX(lv.td, y);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Temperature curve (Red)
      ctx.beginPath();
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2.6;
      levels.forEach((lv, i) => {
        const y = pToY(lv.p), x = tToX(lv.t, y);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    // Hover crosshair
    if (hoverP != null) {
      const hy = pToY(hoverP);
      ctx.strokeStyle = isDark ? 'rgba(168,199,250,0.6)' : 'rgba(11,87,208,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, hy); ctx.lineTo(padL + plotW, hy); ctx.stroke();
    }
    ctx.restore();

    // Axes & Labels
    ctx.strokeStyle = isDark ? '#334155' : '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.strokeRect(padL, padT, plotW, plotH);

    ctx.fillStyle = textCol;
    ctx.font = '500 10.5px Poppins, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const p of isobars) {
      ctx.fillText(`${p}`, padL - 6, pToY(p));
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let t = -40; t <= 40; t += 10) {
      const x = tToX(t, padT + plotH);
      if (x >= padL && x <= padL + plotW) ctx.fillText(`${t}°`, x, padT + plotH + 6);
    }

    // Right Wind Profile Labels
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const lv of levels) {
      if ([1000, 850, 700, 500, 300, 200].includes(lv.p)) {
        const y = pToY(lv.p);
        ctx.fillText(`${Math.round(lv.ws)} ${compassTr(lv.wd)}`, padL + plotW + 6, y);
      }
    }

    return { levels, padT, plotH, lnBot, lnTop };
  }

  return {
    TABLE_COLUMNS,
    formatTurkishTime, formatNowClock, compassTr, formatParamShort,
    renderViewport1cmProgressive,
    drawMapOverlay, renderLegend, renderPointCard,
    renderForecastTable, drawSkewT
  };
})();
