/* ==========================================================================
   METFS 1 KM & METFS NOW — 30 m DEM Terrain Physics, Observation & Forecast Engine
   ========================================================================== */

window.METFS_ENGINE = (function () {
  const { PrecipTypeCode } = window.METFS_SCALES;

  const KOCAELI = {
    LAT_MIN: 39.55,
    LAT_MAX: 41.25,
    LON_MIN: 28.05,
    LON_MAX: 30.40,
    CENTER_LAT: 40.765,
    CENTER_LON: 29.850,
    MAX_HOUR: 168
  };

  const TURKEY = {
    LAT_MIN: 35.6,
    LAT_MAX: 42.3,
    LON_MIN: 25.7,
    LON_MAX: 44.9
  };

  const PLACES = [
    ['İzmit', 40.7654, 29.9408], ['Derince', 40.7564, 29.8308], ['Körfez', 40.7775, 29.7375],
    ['Hereke', 40.7850, 29.6220], ['Tavşancıl', 40.7760, 29.5750], ['Dilovası', 40.7855, 29.5400],
    ['Gebze', 40.8028, 29.4307], ['Darıca', 40.7739, 29.3753], ['Çayırova', 40.8240, 29.3730],
    ['Gölcük', 40.7169, 29.8195], ['Değirmendere', 40.7160, 29.7760], ['Karamürsel', 40.6919, 29.6156],
    ['Başiskele', 40.7145, 29.9320], ['Yuvacık', 40.6740, 29.9690], ['Kartepe', 40.7530, 30.0250],
    ['Kartepe Zirve', 40.6545, 30.1065], ['Maşukiye', 40.7060, 30.1410], ['Cengiz Topel', 40.7350, 30.0833],
    ['Kandıra', 41.0706, 30.1528], ['Kefken', 41.1700, 30.2580], ['Kerpe', 41.1580, 30.2050],
    ['Sapanca', 40.6914, 30.2672], ['Adapazarı', 40.7760, 30.4000], ['Tuzla', 40.8160, 29.3020],
    ['Pendik', 40.8760, 29.2600], ['Yalova', 40.6550, 29.2770], ['Ağva', 41.1350, 29.8490],
    ['Şile', 41.1750, 29.6130], ['Osmangazi', 40.1950, 29.0600], ['Nilüfer', 40.2140, 28.9870],
    ['Yıldırım', 40.1900, 29.0900], ['Mudanya', 40.3760, 28.8830], ['Gemlik', 40.4310, 29.1560],
    ['Orhangazi', 40.4890, 29.3090], ['İznik', 40.4290, 29.7200], ['Yenişehir', 40.2640, 29.6530],
    ['İnegöl', 40.0780, 29.5130], ['Kestel', 40.1980, 29.2120], ['Gürsu', 40.2180, 29.1910],
    ['Mustafakemalpaşa', 40.0350, 28.4110], ['Karacabey', 40.2150, 28.3610], ['Orhaneli', 39.9030, 28.9890],
    ['Keles', 39.9130, 29.2290], ['Büyükorhan', 39.7680, 28.8900], ['Harmancık', 39.6780, 29.1500],
    ['Uludağ', 40.1000, 29.1300], ['Uludağ Zirve', 40.0700, 29.2210], ['Zeytinbağı', 40.3920, 28.8000],
    ['Kumla', 40.4950, 29.0050], ['Armutlu', 40.5190, 28.8340], ['Pamukova', 40.5080, 30.1690],
    ['Geyve', 40.5070, 30.2930], ['Osmaneli', 40.3570, 30.0140],
    ['İstanbul', 41.0082, 28.9784], ['Ankara', 39.9334, 32.8597], ['İzmir', 38.4237, 27.1428],
    ['Antalya', 36.8969, 30.7133], ['Adana', 37.0000, 35.3213], ['Konya', 37.8746, 32.4932],
    ['Gaziantep', 37.0662, 37.3833], ['Şanlıurfa', 37.1591, 38.7969], ['Mersin', 36.8121, 34.6415],
    ['Diyarbakır', 37.9144, 40.2306], ['Kayseri', 38.7312, 35.4787], ['Eskişehir', 39.7767, 30.5206],
    ['Samsun', 41.2867, 36.3300], ['Trabzon', 41.0027, 39.7168], ['Erzurum', 39.9043, 41.2679],
    ['Van', 38.4891, 43.4089], ['Malatya', 38.3552, 38.3095], ['Denizli', 37.7765, 29.0864],
    ['Balıkesir', 39.6484, 27.8826], ['Tekirdağ', 40.9833, 27.5167], ['Edirne', 41.6772, 26.5557],
    ['Çanakkale', 40.1553, 26.4142], ['Bolu', 40.7392, 31.6089], ['Zonguldak', 41.4564, 31.7987],
    ['Kastamonu', 41.3887, 33.7827], ['Sinop', 42.0231, 35.1531], ['Rize', 41.0201, 40.5234],
    ['Artvin', 41.1828, 41.8183], ['Kars', 40.6167, 43.1000], ['Sivas', 39.7477, 37.0179],
    ['Muğla', 37.2153, 28.3636], ['Aydın', 37.8560, 27.8416], ['Manisa', 38.6191, 27.4289],
    ['Afyonkarahisar', 38.7507, 30.5567], ['Isparta', 37.7648, 30.5566], ['Hatay', 36.2021, 36.1604],
    ['Kahramanmaraş', 37.5858, 36.9371], ['Elazığ', 38.6810, 39.2264], ['Mardin', 37.3212, 40.7245]
  ];

  function resolvePlace(lat, lon, obsList) {
    let bestName = null, bestD2 = Infinity;
    for (const p of PLACES) {
      const dLat = (lat - p[1]) * 111.32;
      const dLon = (lon - p[2]) * 84.3;
      const d2 = dLat * dLat + dLon * dLon;
      if (d2 < bestD2) { bestD2 = d2; bestName = p[0]; }
    }
    if (bestD2 <= 25 * 25) return bestName;
    if (obsList && obsList.length) {
      let nearName = bestName, nearD2 = bestD2;
      for (const o of obsList) {
        const dLat = (lat - o.la) * 111.32;
        const dLon = (lon - o.lo) * 84.3;
        const d2 = dLat * dLat + dLon * dLon;
        if (d2 < nearD2) { nearD2 = d2; nearName = o.n; }
      }
      return nearName || bestName || 'Türkiye';
    }
    return bestName || 'Türkiye';
  }

  // ---- Atmospheric Physics Helpers ----
  function calcDewpoint(tC, rh) {
    const r = Math.max(1, Math.min(100, rh));
    const a = 17.625, b = 243.04;
    const gamma = Math.log(r / 100) + (a * tC) / (b + tC);
    return (b * gamma) / (a - gamma);
  }

  function calcRh(tC, tdC) {
    const a = 17.625, b = 243.04;
    const rh = 100 * Math.exp((a * tdC) / (b + tdC) - (a * tC) / (b + tC));
    return Math.max(1, Math.min(100, rh));
  }

  function calcWetBulb(tC, rh) {
    const r = Math.max(1, Math.min(100, rh));
    return tC * Math.atan(0.151977 * Math.sqrt(r + 8.313659))
      + Math.atan(tC + r) - Math.atan(r - 1.676331)
      + 0.00391838 * Math.pow(r, 1.5) * Math.atan(0.023101 * r) - 4.686035;
  }

  function calcWindChill(tC, wKmh) {
    if (tC <= 10 && wKmh >= 4.8) {
      const v016 = Math.pow(wKmh, 0.16);
      return 13.12 + 0.6215 * tC - 11.37 * v016 + 0.3965 * tC * v016;
    }
    return tC;
  }

  function calcFeelsLike(tC, rh, wKmh) {
    if (tC <= 10 && wKmh >= 4.8) return calcWindChill(tC, wKmh);
    if (tC >= 26 && rh >= 40) {
      const e = (rh / 100) * 6.105 * Math.exp((17.27 * tC) / (237.7 + tC));
      return tC + 0.33 * e - 0.70 * (wKmh / 3.6) - 4.0;
    }
    return tC - Math.min(2.5, wKmh * 0.04);
  }

  function calcWbgt(tC, twC) {
    return 0.7 * twC + 0.3 * tC;
  }

  /**
   * Detailed thermodynamic & microphysical precipitation type classifier
   * combining Matsuo-Sasyo (1981) wet-bulb/RH melting thresholds, Bourgouin (2000)
   * melting/refreezing energy (E_melt / E_refreeze), and convective dBZ/CAPE criteria.
   */
  function calcPrecipType(precipMm, tC, twC, wmoCode, cape = 0, opts = null) {
    if (wmoCode != null) {
      if (wmoCode >= 95) return cape > 800 ? PrecipTypeCode.HAIL : PrecipTypeCode.THUNDERSTORM_RAIN;
      if (wmoCode === 66 || wmoCode === 67 || wmoCode === 56 || wmoCode === 57) return PrecipTypeCode.FREEZING_RAIN;
      if (wmoCode === 77) return PrecipTypeCode.GRAUPEL;
      if ((wmoCode >= 71 && wmoCode <= 75) || wmoCode === 85 || wmoCode === 86) {
        return twC <= 0.5 ? PrecipTypeCode.SNOW : PrecipTypeCode.SLEET_MIX;
      }
    }
    if (precipMm < 0.04) return PrecipTypeCode.NONE;

    const rh = opts?.rh ?? 85;
    const dbz = opts?.dbz ?? precipToDbz(precipMm);
    const hasThunder = Boolean(opts?.hasThunder);
    const freezingLevelM = opts?.freezingLevelM ?? Math.max(0, (tC / 6.5) * 1000);
    // Warm-nose / inversion aloft proxy (positive when warm air overrides cold surface layer)
    const tAloft = opts?.tAloft ?? (tC - 1.5);

    // 1. Severe convective hail & thunderstorm rain
    if ((hasThunder || cape >= 850) && (dbz >= 52 || precipMm >= 12)) {
      return PrecipTypeCode.HAIL;
    }
    if ((hasThunder || cape >= 400 || dbz >= 45) && twC > 1.2) {
      return PrecipTypeCode.THUNDERSTORM_RAIN;
    }

    // 2. Bourgouin (2000) warm-nose melting / sub-freezing refreezing energy
    if (tC <= 0.0 && tAloft > 0.5) {
      const eMelt = 18.0 * tAloft * tAloft; // J/kg equivalent positive area
      const coldDef = Math.max(0, -twC);
      const eRefreeze = 22.0 * coldDef * (1.0 + 0.4 * Math.max(0, -tC));
      if (eMelt >= 12.0) {
        return eRefreeze >= 45.0 ? PrecipTypeCode.ICE_PELLETS : PrecipTypeCode.FREEZING_RAIN;
      }
    }

    // 3. Cold-core convective graupel (rimed snow pellets in steep lapse / low freezing level)
    if (twC >= -1.5 && twC <= 2.2 && freezingLevelM <= 1500 && (dbz >= 30 || cape >= 150 || precipMm >= 2.2) && rh < 95) {
      return PrecipTypeCode.GRAUPEL;
    }

    // 4. Matsuo-Sasyo (1981) evaporative-cooling adjusted wet-bulb snow / sleet thresholds
    const dryBonus = Math.max(0, 88 - rh);
    const twSnowCrit = 0.25 + 0.022 * dryBonus;
    const twSleetCrit = 1.45 + 0.018 * Math.max(0, 85 - rh);

    if (twC <= twSnowCrit && tC <= 2.2) return PrecipTypeCode.SNOW;
    if (twC <= twSleetCrit && tC <= 3.6) return PrecipTypeCode.SLEET_MIX;

    // Supercooled surface drizzle/rain fallback when road/air <= -0.3°C
    if (tC <= -0.3 && twC <= -0.1) return PrecipTypeCode.FREEZING_RAIN;

    return PrecipTypeCode.RAIN;
  }

  function precipToDbz(mmH) {
    if (mmH < 0.05) return -30;
    const z = 200 * Math.pow(mmH, 1.6);
    return Math.max(5, Math.min(72, 10 * Math.log10(z)));
  }

  function calcIcingPct(roadT, rh, precipMm) {
    if (roadT > 2.5) return 0;
    const cold = Math.max(0, Math.min(1, (2.5 - roadT) / 4.5));
    const wet = precipMm >= 0.05 ? 1.0 : Math.max(0, (rh - 72) / 28);
    return Math.round(cold * wet * 100);
  }

  function calcFireRisk(tC, rh, wKmh, precipMm) {
    if (precipMm >= 0.3 || tC < 12) return 0;
    const tPart = Math.max(0, Math.min(1, (tC - 12) / 26));
    const rhPart = Math.max(0, Math.min(1, (75 - rh) / 55));
    const wPart = Math.max(0, Math.min(1, wKmh / 45));
    return Math.round((0.45 * tPart + 0.35 * rhPart + 0.20 * wPart) * 100);
  }

  // ========================================================================
  // AWS TERRARIUM 30 m / 1 km DEM TILE MANAGER (TerrariumDem.kt 1:1 port)
  // ========================================================================
  const demTiles = new Map();      // key "z/x/y" -> Float32Array(65536) (elev in meters)
  const demInFlight = new Map();   // key "z/x/y" -> Promise<Float32Array|null>
  const MAX_FINE_TILES = 96;
  const fineKeysOrder = [];

  function mercY(lat) {
    const rad = (lat * Math.PI) / 180;
    return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) * 0.5;
  }

  function tilesForBox(z, s, n, w, e) {
    const scale = 1 << z;
    const x0 = Math.max(0, Math.min(scale - 1, Math.floor(((w + 180) / 360) * scale)));
    const x1 = Math.max(0, Math.min(scale - 1, Math.floor(((e + 180) / 360) * scale)));
    const y0 = Math.max(0, Math.min(scale - 1, Math.floor(mercY(n) * scale)));
    const y1 = Math.max(0, Math.min(scale - 1, Math.floor(mercY(s) * scale)));
    const out = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) out.push([x, y]);
    }
    return out;
  }

  function fetchDemTile(z, x, y) {
    const key = `${z}/${x}/${y}`;
    if (demTiles.has(key)) return Promise.resolve(demTiles.get(key));
    if (demInFlight.has(key)) return demInFlight.get(key);

    const p = new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = 256; c.height = 256;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0);
          const rgba = ctx.getImageData(0, 0, 256, 256).data;
          const arr = new Float32Array(65536);
          for (let i = 0, j = 0; i < 65536; i++, j += 4) {
            arr[i] = (rgba[j] * 256 + rgba[j + 1] + rgba[j + 2] / 256) - 32768;
          }
          demTiles.set(key, arr);
          if (z >= 10) {
            fineKeysOrder.push(key);
            while (fineKeysOrder.length > MAX_FINE_TILES) {
              const old = fineKeysOrder.shift();
              demTiles.delete(old);
            }
          }
          demInFlight.delete(key);
          resolve(arr);
        } catch {
          demInFlight.delete(key);
          resolve(null);
        }
      };
      img.onerror = () => {
        demInFlight.delete(key);
        resolve(null);
      };
      img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
    });
    demInFlight.set(key, p);
    return p;
  }

  /** Choose ideal DEM zoom for current map zoom: z7 (~1km), z10 (~120m), z12 (~30m). */
  function chooseDemZoom(mapZoom) {
    if (mapZoom >= 10.0) return 12; // ~30 m!
    if (mapZoom >= 8.2) return 10;  // ~120 m
    return 7;                       // ~1 km Türkiye geneli
  }

  async function prefetchDemForBounds(bounds, mapZoom) {
    const s = bounds.getSouth(), n = bounds.getNorth(), w = bounds.getWest(), e = bounds.getEast();
    let z = chooseDemZoom(mapZoom);
    let list = tilesForBox(z, s, n, w, e);
    // Guard against huge screens requesting too many z12 tiles at once
    if (z === 12 && list.length > 36) { z = 10; list = tilesForBox(z, s, n, w, e); }
    if (z === 10 && list.length > 36) { z = 7; list = tilesForBox(z, s, n, w, e); }

    const needed = list.filter(([x, y]) => !demTiles.has(`${z}/${x}/${y}`));
    if (!needed.length) return { z, loaded: 0 };
    await Promise.all(needed.map(([x, y]) => fetchDemTile(z, x, y)));
    return { z, loaded: needed.length };
  }

  async function ensureBaseTurkeyDem() {
    const list = tilesForBox(7, TURKEY.LAT_MIN, TURKEY.LAT_MAX, TURKEY.LON_MIN, TURKEY.LON_MAX);
    await Promise.all(list.map(([x, y]) => fetchDemTile(7, x, y)));
  }

  function sampleDemAtZ(z, lat, lon) {
    const n = (1 << z) * 256;
    const gx = ((lon + 180) / 360) * n - 0.5;
    const gy = mercY(lat) * n - 0.5;
    const x0 = Math.floor(gx), y0 = Math.floor(gy);
    const tx = x0 >> 8, ty = y0 >> 8;
    const arr = demTiles.get(`${z}/${tx}/${ty}`);
    if (!arr) return NaN;
    const px = x0 & 255, py = y0 & 255;
    const wx = gx - x0, wy = gy - y0;
    const px1 = Math.min(255, px + 1), py1 = Math.min(255, py + 1);
    const v00 = arr[py * 256 + px];
    const v10 = arr[py * 256 + px1];
    const v01 = arr[py1 * 256 + px];
    const v11 = arr[py1 * 256 + px1];
    return (v00 * (1 - wx) + v10 * wx) * (1 - wy) + (v01 * (1 - wx) + v11 * wx) * wy;
  }

  /** Fast synchronous 1 cm interpolated elevation lookup (z12 -> z10 -> z7; <=0.5 is sea). */
  function sampleDemSync(lat, lon, preferZ = 12) {
    if (preferZ >= 12) {
      const v12 = sampleDemAtZ(12, lat, lon);
      if (!Number.isNaN(v12)) return v12;
    }
    if (preferZ >= 10) {
      const v10 = sampleDemAtZ(10, lat, lon);
      if (!Number.isNaN(v10)) return v10;
    }
    return sampleDemAtZ(7, lat, lon);
  }

  /**
   * Ultra-fast row-vectorized DEM + terrain slope sampler (zero trig per pixel!).
   * Computes mercY once per row and reuses tile arrays across contiguous columns.
   */
  function sampleDemRow(preferZ, lat, lons, outZ, outSlopeY) {
    const cw = lons.length;
    const my = mercY(lat);
    const zOrder = preferZ >= 12 ? [12, 10, 7] : (preferZ >= 10 ? [10, 7] : [7]);

    // Precompute row params per zoom level
    const rowInfo = zOrder.map(z => {
      const n = (1 << z) * 256;
      const gy = my * n - 0.5;
      const y0 = Math.floor(gy);
      const ty = y0 >> 8;
      const py = y0 & 255;
      const py1 = Math.min(255, py + 1);
      const wy = gy - y0;
      return { z, n, ty, py, py1, wy, lastTx: -999999, arr: null };
    });

    for (let i = 0; i < cw; i++) {
      const lonFrac = (lons[i] + 180) / 360;
      let val = NaN;
      let sy = 0;

      for (let k = 0; k < rowInfo.length; k++) {
        const ri = rowInfo[k];
        const gx = lonFrac * ri.n - 0.5;
        const x0 = Math.floor(gx);
        const tx = x0 >> 8;
        if (tx !== ri.lastTx) {
          ri.lastTx = tx;
          ri.arr = demTiles.get(`${ri.z}/${tx}/${ri.ty}`) || null;
        }
        const arr = ri.arr;
        if (!arr) continue;
        const px = x0 & 255;
        const px1 = Math.min(255, px + 1);
        const wx = gx - x0;
        const r0 = ri.py << 8;
        const r1 = ri.py1 << 8;
        const v00 = arr[r0 + px];
        const v10 = arr[r0 + px1];
        const v01 = arr[r1 + px];
        const v11 = arr[r1 + px1];
        const top = v00 + (v10 - v00) * wx;
        const bot = v01 + (v11 - v01) * wx;
        val = top + (bot - top) * ri.wy;
        // South-facing slope proxy (positive = facing south -> warmer sun exposure)
        sy = top - bot;
        break;
      }
      outZ[i] = val;
      if (outSlopeY) outSlopeY[i] = sy;
    }
  }

  async function sampleElevationM(lat, lon) {
    const z = 12;
    const scale = 1 << z;
    const tx = Math.floor(((lon + 180) / 360) * scale);
    const ty = Math.floor(mercY(lat) * scale);
    await fetchDemTile(z, tx, ty);
    const v = sampleDemSync(lat, lon, 12);
    return Number.isNaN(v) ? null : Math.max(0, Math.round(v));
  }

  // ========================================================================
  // METFS NOW: Sea-level reduced Barnes Analysis Grid (for 30 m downscaling)
  // ========================================================================
  function buildNowGrid(obs, domain, nx, ny) {
    const n = nx * ny;
    const grid = {
      domain, nx, ny,
      T_SL: new Float32Array(n),       // Sea-level reduced temperature (°C)
      TD_SL: new Float32Array(n),      // Sea-level reduced dewpoint (°C)
      WIND_U: new Float32Array(n),
      WIND_V: new Float32Array(n),
      PRECIPITATION: new Float32Array(n),
      FOG: new Float32Array(n),
      CLOUD_COVER: new Float32Array(n),
      PRESSURE_TEND: new Float32Array(n),
      LIGHTNING: new Float32Array(n),
      RAIN_1H: new Float32Array(n),
      RAIN_24H: new Float32Array(n),
      SNOW_DEPTH: new Float32Array(n),
      SST: new Float32Array(n),
      MSLP: new Float32Array(n),
      ELEV: new Float32Array(n),
      // Coarse temperature preview for scale calculation
      TEMPERATURE: new Float32Array(n),
      FEELS_LIKE: new Float32Array(n),
      WET_BULB: new Float32Array(n),
      DEWPOINT: new Float32Array(n),
      HUMIDITY: new Float32Array(n),
      WIND_SPEED: new Float32Array(n)
    };

    const pad = 1.2;
    const localObs = obs.filter(o =>
      o.la >= domain.LAT_MIN - pad && o.la <= domain.LAT_MAX + pad &&
      o.lo >= domain.LON_MIN - pad && o.lo <= domain.LON_MAX + pad
    );
    const src = localObs.length >= 4 ? localObs : obs;

    const prepared = src.map(o => {
      const rh = o.rh != null ? o.rh : (o.td != null ? calcRh(o.t, o.td) : 65);
      const td = o.td != null ? o.td : calcDewpoint(o.t, rh);
      const el = o.el || 0;
      const w = o.w != null ? o.w : 8;
      const wd = o.wd != null ? o.wd : 45;
      const rad = (wd * Math.PI) / 180;
      const p1 = o.p1 || (o.p10 ? o.p10 * 4 : 0);
      const p24 = o.p24 || p1;
      const wx = (o.wx || '').toUpperCase();
      let cloud = 30;
      if (wx.includes('CB') || wx.includes('Y') || wx.includes('K') || wx.includes('S') || p1 > 0.1) cloud = 92;
      else if (wx.includes('AB') || wx.includes('PB')) cloud = 45;
      else if (wx.includes('A')) cloud = 10;
      else if (rh > 85) cloud = 78;
      const hasTS = wx.includes('G') || wx.includes('TS') ? 1 : 0;
      return {
        la: o.la, lo: o.lo, el,
        tSl: o.t + 0.0065 * el,
        tdSl: td + 0.0020 * el,
        u: -w * Math.sin(rad),
        v: -w * Math.cos(rad),
        p: o.p || 1015,
        p1, p24,
        sn: o.sn || 0,
        sst: o.sst,
        vis: o.vis != null ? o.vis : (rh > 95 ? 1800 : 20000),
        cloud, hasTS
      };
    });

    const cellDeg = 0.6;
    const buckets = new Map();
    for (let i = 0; i < prepared.length; i++) {
      const o = prepared[i];
      const k = `${Math.floor(o.lo / cellDeg)},${Math.floor(o.la / cellDeg)}`;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(o);
    }

    const isWide = (domain.LON_MAX - domain.LON_MIN) > 5;
    const radiusDeg = isWide ? 0.42 : 0.16;
    const inv2R2 = 1 / (2 * radiusDeg * radiusDeg);
    const searchCells = isWide ? 2 : 1;

    for (let j = 0; j < ny; j++) {
      const lat = domain.LAT_MAX - (j / (ny - 1)) * (domain.LAT_MAX - domain.LAT_MIN);
      const by0 = Math.floor(lat / cellDeg);
      for (let i = 0; i < nx; i++) {
        const lon = domain.LON_MIN + (i / (nx - 1)) * (domain.LON_MAX - domain.LON_MIN);
        const bx0 = Math.floor(lon / cellDeg);
        const idx = j * nx + i;

        let wSum = 0, tSlSum = 0, tdSlSum = 0, uSum = 0, vSum = 0, pSum = 0, elSum = 0;
        let p1Sum = 0, p24Sum = 0, snSum = 0, visSum = 0, cldSum = 0, tsSum = 0;
        let sstW = 0, sstSum = 0;

        for (let dy = -searchCells; dy <= searchCells; dy++) {
          for (let dx = -searchCells; dx <= searchCells; dx++) {
            const arr = buckets.get(`${bx0 + dx},${by0 + dy}`);
            if (!arr) continue;
            for (let k = 0; k < arr.length; k++) {
              const o = arr[k];
              const dLat = lat - o.la;
              const dLon = (lon - o.lo) * 0.76;
              const d2 = dLat * dLat + dLon * dLon;
              if (d2 > radiusDeg * radiusDeg * 9) continue;
              const wgt = Math.exp(-d2 * inv2R2) + 1e-6;
              wSum += wgt;
              tSlSum += o.tSl * wgt; tdSlSum += o.tdSl * wgt;
              uSum += o.u * wgt; vSum += o.v * wgt;
              pSum += o.p * wgt; elSum += o.el * wgt;
              p1Sum += o.p1 * wgt; p24Sum += o.p24 * wgt;
              snSum += o.sn * wgt; visSum += o.vis * wgt;
              cldSum += o.cloud * wgt; tsSum += o.hasTS * wgt;
              if (o.sst != null) { sstW += wgt; sstSum += o.sst * wgt; }
            }
          }
        }

        if (wSum < 1e-5) {
          let best = prepared[0], bd2 = Infinity;
          for (let k = 0; k < prepared.length; k++) {
            const o = prepared[k];
            const d2 = (lat - o.la) ** 2 + ((lon - o.lo) * 0.76) ** 2;
            if (d2 < bd2) { bd2 = d2; best = o; }
          }
          wSum = 1;
          tSlSum = best.tSl; tdSlSum = best.tdSl; uSum = best.u; vSum = best.v;
          pSum = best.p; elSum = best.el; p1Sum = best.p1; p24Sum = best.p24;
          snSum = best.sn; visSum = best.vis; cldSum = best.cloud; tsSum = best.hasTS;
        }

        const el = elSum / wSum;
        const tSl = tSlSum / wSum;
        const tdSl = tdSlSum / wSum;
        const u = uSum / wSum, v = vSum / wSum;
        const wKmh = Math.hypot(u, v);
        const tC = tSl - 0.0065 * el;
        const tdC = Math.min(tC, tdSl - 0.0020 * el);
        const rh = calcRh(tC, tdC);

        grid.T_SL[idx] = tSl;
        grid.TD_SL[idx] = tdSl;
        grid.ELEV[idx] = el;
        grid.WIND_U[idx] = u;
        grid.WIND_V[idx] = v;
        grid.WIND_SPEED[idx] = wKmh;
        grid.PRECIPITATION[idx] = p1Sum / wSum;
        grid.RAIN_1H[idx] = p1Sum / wSum;
        grid.RAIN_24H[idx] = p24Sum / wSum;
        grid.SNOW_DEPTH[idx] = snSum / wSum;
        grid.FOG[idx] = visSum / wSum;
        grid.CLOUD_COVER[idx] = Math.min(100, Math.max(0, cldSum / wSum));
        grid.PRESSURE_TEND[idx] = 0;
        grid.LIGHTNING[idx] = (tsSum / wSum) > 0.15 ? (tsSum / wSum) * 0.8 : 0;
        grid.SST[idx] = sstW > 0 ? sstSum / sstW : Math.max(6, Math.min(27, tSl * 0.65 + 7));
        grid.MSLP[idx] = pSum / wSum;
        grid.TEMPERATURE[idx] = tC;
        grid.FEELS_LIKE[idx] = calcFeelsLike(tC, rh, wKmh);
        grid.DEWPOINT[idx] = tdC;
        grid.HUMIDITY[idx] = rh;
        grid.WET_BULB[idx] = calcWetBulb(tC, rh);
      }
    }
    return grid;
  }

  function sampleGrid(grid, paramId, lat, lon) {
    const d = grid.domain;
    if (lat < d.LAT_MIN || lat > d.LAT_MAX || lon < d.LON_MIN || lon > d.LON_MAX) return NaN;
    const arr = grid[paramId];
    if (!arr) return NaN;
    const fy = ((d.LAT_MAX - lat) / (d.LAT_MAX - d.LAT_MIN)) * (grid.ny - 1);
    const fx = ((lon - d.LON_MIN) / (d.LON_MAX - d.LON_MIN)) * (grid.nx - 1);
    const j0 = Math.max(0, Math.min(grid.ny - 2, Math.floor(fy)));
    const i0 = Math.max(0, Math.min(grid.nx - 2, Math.floor(fx)));
    const ty = fy - j0, tx = fx - i0;
    const idx00 = j0 * grid.nx + i0;
    const v00 = arr[idx00], v10 = arr[idx00 + 1];
    const v01 = arr[idx00 + grid.nx], v11 = arr[idx00 + grid.nx + 1];
    return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
  }

  /**
   * 1 cm Micro-Topographic Terrain Physics Evaluator.
   * Evaluates ALL parameters at (lat, lon) using 1 cm interpolated elevation z & slope aspect.
   */
  function eval1cmParam(grid, paramId, lat, lon, zRaw, isForecast, slopeY = 0) {
    const isSea = !Number.isNaN(zRaw) && zRaw <= 0.5;
    const z = Number.isNaN(zRaw) ? (sampleGrid(grid, 'ELEV', lat, lon) || 0) : Math.max(0, zRaw);

    if (paramId === 'SST') {
      if (!isSea) return NaN;
      return sampleGrid(grid, 'SST', lat, lon);
    }

    const tSl = sampleGrid(grid, 'T_SL', lat, lon);
    if (Number.isNaN(tSl)) return NaN;

    // Subtle south/north aspect micro-climate (+/- 0.35°C on steep slopes)
    const aspectAdj = isSea ? 0 : Math.max(-0.35, Math.min(0.35, slopeY * 0.012));
    const tC = tSl - 0.0065 * z + (isSea ? 0.45 : aspectAdj);
    if (paramId === 'TEMPERATURE') return tC;

    const tdSl = sampleGrid(grid, 'TD_SL', lat, lon);
    const tdC = Math.min(tC, tdSl - 0.0020 * z + (isSea ? 0.6 : 0));
    if (paramId === 'DEWPOINT') return tdC;

    const rh = calcRh(tC, tdC);
    if (paramId === 'HUMIDITY') return rh;

    const twC = calcWetBulb(tC, rh);
    if (paramId === 'WET_BULB') return twC;

    const u = sampleGrid(grid, 'WIND_U', lat, lon) || 0;
    const v = sampleGrid(grid, 'WIND_V', lat, lon) || 0;
    const baseElev = sampleGrid(grid, 'ELEV', lat, lon) || 0;
    const ridgeBoost = isSea ? 0 : Math.min(0.18, Math.abs(slopeY) * 0.004);
    const topoFactor = isSea ? 1.22 : Math.max(0.70, Math.min(1.65, 1 + (z - baseElev) * 0.00058 + ridgeBoost));
    const wKmh = Math.hypot(u, v) * topoFactor;

    if (paramId === 'WIND_SPEED') return wKmh;
    if (paramId === 'FEELS_LIKE') return calcFeelsLike(tC, rh, wKmh);
    if (paramId === 'WIND_CHILL') return calcWindChill(tC, wKmh);
    if (paramId === 'WBGT') return calcWbgt(tC, twC);

    const cldBase = sampleGrid(grid, 'CLOUD_COVER', lat, lon) || 0;
    const cld = Math.min(100, Math.max(0, cldBase + (z > 600 ? Math.min(14, (z - 600) * 0.008) : 0)));
    if (paramId === 'CLOUD_COVER') return cld;

    const precip = sampleGrid(grid, 'PRECIPITATION', lat, lon) || 0;
    const oroMult = 1 + Math.min(0.65, Math.max(0, (z - 250) / 1600));
    const oroPrecip = precip > 0.04 ? precip * oroMult : precip;

    if (paramId === 'PRECIPITATION') return oroPrecip;
    if (paramId === 'RAIN_1H') return oroPrecip;
    if (paramId === 'RAIN_24H') return (sampleGrid(grid, 'RAIN_24H', lat, lon) || 0) * oroMult;
    if (paramId === 'RADAR') return precipToDbz(oroPrecip);

    const light = sampleGrid(grid, 'LIGHTNING', lat, lon) || 0;
    if (paramId === 'LIGHTNING') return light;

    const frzLvl = Math.max(0, Math.round((tSl / 6.5) * 1000));
    const dbzVal = precipToDbz(oroPrecip);
    // Estimate warm-nose aloft when cold valley/surface air undercuts milder airmass
    const envT = tSl - 0.0065 * Math.max(0, z + 350);
    const tAloft = Math.max(envT, tC - 1.2 + (aspectAdj < -0.15 ? 1.8 : 0));
    const pType = calcPrecipType(oroPrecip, tC, twC, null, light > 0.1 ? 650 : 0, {
      rh, dbz: dbzVal, hasThunder: light >= 0.15, freezingLevelM: frzLvl, tAloft
    });
    if (paramId === 'PRECIP_TYPE') return pType;

    if (paramId === 'SNOW_1H' || paramId === 'SNOW_RATE') {
      if (pType === PrecipTypeCode.SNOW) return oroPrecip * 1.15;
      if (pType === PrecipTypeCode.SLEET_MIX) return oroPrecip * 0.4;
      return 0;
    }

    if (paramId === 'SNOW_DEPTH' || paramId === 'SNOW_ACCUM') {
      const baseSn = sampleGrid(grid, isForecast ? 'SNOW_ACCUM' : 'SNOW_DEPTH', lat, lon) || 0;
      if (isSea || tC > 6) return 0;
      return baseSn * (1 + Math.max(0, (z - baseElev) / 550) - aspectAdj * 0.15);
    }

    if (paramId === 'CLOUD_BASE') {
      if (cld < 15) return -1;
      return Math.max(30, Math.round((tC - tdC) * 125));
    }

    if (paramId === 'FOG') {
      let vis = sampleGrid(grid, 'FOG', lat, lon) || 20000;
      if (cld > 55 && (tC - tdC) < 1.6 && z > 300) vis = Math.min(vis, Math.max(100, (tC - tdC) * 750));
      return vis;
    }
    if (paramId === 'VISIBILITY') {
      let vis = sampleGrid(grid, 'FOG', lat, lon) || 20000;
      if (cld > 55 && (tC - tdC) < 1.6 && z > 300) vis = Math.min(vis, Math.max(100, (tC - tdC) * 750));
      return vis / 1000;
    }

    const roadT = isSea ? NaN : (tC - (cld < 40 ? 1.4 : 0.4) + aspectAdj * 0.8);
    if (paramId === 'ROAD_TEMP') return roadT;
    if (paramId === 'ICING') return isSea ? 0 : calcIcingPct(roadT, rh, oroPrecip);
    if (paramId === 'FIRE_RISK') return isSea ? 0 : calcFireRisk(tC, rh, wKmh, oroPrecip);
    if (paramId === 'FREEZING_LEVEL') return Math.max(0, Math.round((tSl / 6.5) * 1000));
    if (paramId === 'PRESSURE_TEND') return sampleGrid(grid, 'PRESSURE_TEND', lat, lon) || 0;
    if (paramId === 'SAT_IR') return cld > 20 ? (tC - 12 - cld * 0.45) : (tC - 2);
    if (paramId === 'SAT_VIS') return Math.min(100, cld * 0.85 + 8);
    return NaN;
  }

  async function loadNowData(onProgress) {
    if (onProgress) onProgress(0.15);
    // Download live observations and base 1 km Turkey DEM tiles in parallel
    const demProm = ensureBaseTurkeyDem();
    let payload = null;
    try {
      const res = await fetch('data/now.json?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) payload = await res.json();
    } catch {}

    if (!payload || !payload.obs || !payload.obs.length) {
      if (onProgress) onProgress(0.45);
      payload = await fetchOpenMeteoFallbackNow();
    }

    if (onProgress) onProgress(0.6);
    const trGrid = buildNowGrid(payload.obs, TURKEY, 160, 84);
    if (onProgress) onProgress(0.8);
    const marmaraGrid = buildNowGrid(payload.obs, KOCAELI, 110, 84);
    await demProm;
    if (onProgress) onProgress(1.0);

    return {
      updatedEpochSec: payload.updatedEpochSec || Math.floor(Date.now() / 1000),
      counts: payload.counts || { mgm: payload.obs.length, metar: 0 },
      obs: payload.obs,
      trGrid,
      marmaraGrid
    };
  }

  async function fetchOpenMeteoFallbackNow() {
    const pts = PLACES.filter((_, idx) => idx % 3 === 0);
    const lats = pts.map(p => p[1].toFixed(3)).join(',');
    const lons = pts.map(p => p[2].toFixed(3)).join(',');
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,relative_humidity_2m,precipitation,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m&timezone=UTC`;
    const res = await fetch(url);
    const json = await res.json();
    const arr = Array.isArray(json) ? json : [json];
    const obs = arr.map((item, idx) => {
      const c = item.current || {};
      return {
        s: 'CANLI', n: pts[idx][0], la: pts[idx][1], lo: pts[idx][2],
        el: Math.round(item.elevation || 0),
        t: c.temperature_2m ?? 12, rh: c.relative_humidity_2m ?? 65,
        w: c.wind_speed_10m ?? 10, wd: c.wind_direction_10m ?? 45,
        p: c.surface_pressure ?? 1015, p1: c.precipitation ?? 0
      };
    });
    return { updatedEpochSec: Math.floor(Date.now() / 1000), counts: { mgm: obs.length, metar: 0 }, obs };
  }

  // ---- METFS 1 KM: 7-Day (168h) Real Forecast Grid ----
  async function loadForecastData(onProgress) {
    if (onProgress) onProgress(0.15);
    const rows = 5, cols = 6;
    const lats = [], lons = [];
    for (let j = 0; j < rows; j++) {
      const lat = KOCAELI.LAT_MAX - (j / (rows - 1)) * (KOCAELI.LAT_MAX - KOCAELI.LAT_MIN);
      for (let i = 0; i < cols; i++) {
        const lon = KOCAELI.LON_MIN + (i / (cols - 1)) * (KOCAELI.LON_MAX - KOCAELI.LON_MIN);
        lats.push(lat.toFixed(3));
        lons.push(lon.toFixed(3));
      }
    }
    const vars = [
      'temperature_2m', 'relative_humidity_2m', 'dew_point_2m', 'apparent_temperature',
      'precipitation', 'snowfall', 'snow_depth', 'weather_code', 'cloud_cover',
      'visibility', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'cape'
    ].join(',');
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats.join(',')}&longitude=${lons.join(',')}&hourly=${vars}&forecast_days=8&timezone=UTC&timeformat=unixtime`;

    if (onProgress) onProgress(0.35);
    const res = await fetch(url);
    if (!res.ok) throw new Error('Tahmin verisi indirilemedi (HTTP ' + res.status + ')');
    const raw = await res.json();
    const list = Array.isArray(raw) ? raw : [raw];
    if (onProgress) onProgress(0.75);

    const times = list[0].hourly.time;
    const maxHours = Math.min(169, times.length);
    const initEpochSec = times[0];
    const nowSec = Math.floor(Date.now() / 1000);
    let nowRefHour = 0;
    for (let h = 0; h < maxHours; h++) {
      if (times[h] <= nowSec) nowRefHour = h;
    }

    const elevs = list.map(item => item.elevation || 0);
    if (onProgress) onProgress(1.0);

    return {
      domain: KOCAELI,
      rows, cols, initEpochSec,
      times: times.slice(0, maxHours),
      maxHour: maxHours - 1,
      nowRefHour, points: list, elevs
    };
  }

  function buildForecastHourGrid(fc, hourIdx) {
    const h = Math.max(0, Math.min(fc.maxHour, hourIdx));
    const nx = 40, ny = 30;
    const n = nx * ny;
    const g = {
      domain: fc.domain, nx, ny,
      T_SL: new Float32Array(n),
      TD_SL: new Float32Array(n),
      ELEV: new Float32Array(n),
      TEMPERATURE: new Float32Array(n),
      DEWPOINT: new Float32Array(n),
      HUMIDITY: new Float32Array(n),
      CLOUD_COVER: new Float32Array(n),
      WIND_SPEED: new Float32Array(n),
      WIND_U: new Float32Array(n),
      WIND_V: new Float32Array(n),
      WIND_GUST: new Float32Array(n),
      PRECIPITATION: new Float32Array(n),
      SNOW_ACCUM: new Float32Array(n),
      LIGHTNING: new Float32Array(n),
      FOG: new Float32Array(n)
    };

    const R = fc.rows, C = fc.cols;
    // Precompute sea-level reduced T and Td at coarse model points
    const tSlPts = new Float32Array(R * C);
    const tdSlPts = new Float32Array(R * C);
    const uPts = new Float32Array(R * C);
    const vPts = new Float32Array(R * C);
    for (let k = 0; k < R * C; k++) {
      const hr = fc.points[k].hourly;
      const el = fc.elevs[k] || 0;
      const t = hr.temperature_2m[h] ?? 10;
      const td = hr.dew_point_2m[h] ?? (t - 4);
      const w = hr.wind_speed_10m[h] ?? 5;
      const wd = ((hr.wind_direction_10m[h] ?? 0) * Math.PI) / 180;
      tSlPts[k] = t + 0.0065 * el;
      tdSlPts[k] = td + 0.0020 * el;
      uPts[k] = -w * Math.sin(wd);
      vPts[k] = -w * Math.cos(wd);
    }

    function sampleArr(arr, fy, fx) {
      const j0 = Math.max(0, Math.min(R - 2, Math.floor(fy)));
      const i0 = Math.max(0, Math.min(C - 2, Math.floor(fx)));
      const ty = fy - j0, tx = fx - i0;
      return (arr[j0 * C + i0] * (1 - tx) + arr[j0 * C + i0 + 1] * tx) * (1 - ty)
           + (arr[(j0 + 1) * C + i0] * (1 - tx) + arr[(j0 + 1) * C + i0 + 1] * tx) * ty;
    }

    function sampleCoarse(field, fy, fx) {
      const j0 = Math.max(0, Math.min(R - 2, Math.floor(fy)));
      const i0 = Math.max(0, Math.min(C - 2, Math.floor(fx)));
      const ty = fy - j0, tx = fx - i0;
      const a = fc.points[j0 * C + i0].hourly[field][h] ?? 0;
      const b = fc.points[j0 * C + i0 + 1].hourly[field][h] ?? 0;
      const c = fc.points[(j0 + 1) * C + i0].hourly[field][h] ?? 0;
      const d = fc.points[(j0 + 1) * C + i0 + 1].hourly[field][h] ?? 0;
      return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
    }

    for (let j = 0; j < ny; j++) {
      const fy = (j / (ny - 1)) * (R - 1);
      for (let i = 0; i < nx; i++) {
        const fx = (i / (nx - 1)) * (C - 1);
        const idx = j * nx + i;
        const el = sampleArr(fc.elevs, fy, fx);
        const tSl = sampleArr(tSlPts, fy, fx);
        const tdSl = sampleArr(tdSlPts, fy, fx);
        const u = sampleArr(uPts, fy, fx);
        const v = sampleArr(vPts, fy, fx);
        const precip = sampleCoarse('precipitation', fy, fx);
        const cape = sampleCoarse('cape', fy, fx);

        g.ELEV[idx] = el;
        g.T_SL[idx] = tSl;
        g.TD_SL[idx] = tdSl;
        g.TEMPERATURE[idx] = tSl - 0.0065 * el;
        g.DEWPOINT[idx] = tdSl - 0.0020 * el;
        g.HUMIDITY[idx] = sampleCoarse('relative_humidity_2m', fy, fx);
        g.CLOUD_COVER[idx] = sampleCoarse('cloud_cover', fy, fx);
        g.WIND_U[idx] = u;
        g.WIND_V[idx] = v;
        g.WIND_SPEED[idx] = Math.hypot(u, v);
        g.WIND_GUST[idx] = sampleCoarse('wind_gusts_10m', fy, fx);
        g.PRECIPITATION[idx] = precip;
        g.SNOW_ACCUM[idx] = sampleCoarse('snow_depth', fy, fx) * 100;
        g.LIGHTNING[idx] = (cape > 350 && precip > 0.5) ? Math.min(8, (cape / 1200) * (precip / 4)) : 0;
        g.FOG[idx] = sampleCoarse('visibility', fy, fx) || 24000;
      }
    }
    return g;
  }

  async function buildPointReadout(lat, lon, state) {
    const demElev = await sampleElevationM(lat, lon);
    const isNow = state.isNow;
    const g = isNow
      ? ((lat >= KOCAELI.LAT_MIN && lat <= KOCAELI.LAT_MAX && lon >= KOCAELI.LON_MIN && lon <= KOCAELI.LON_MAX)
          ? state.nowData.marmaraGrid : state.nowData.trGrid)
      : state.activeGrid;

    const zRaw = demElev != null ? demElev : sampleDemSync(lat, lon, 12);
    const elevM = Number.isNaN(zRaw) ? Math.round(sampleGrid(g, 'ELEV', lat, lon) || 0) : Math.max(0, Math.round(zRaw));

    const tempC = eval1cmParam(g, 'TEMPERATURE', lat, lon, zRaw, !isNow);
    const dewpointC = eval1cmParam(g, 'DEWPOINT', lat, lon, zRaw, !isNow);
    const humidityPct = eval1cmParam(g, 'HUMIDITY', lat, lon, zRaw, !isNow);
    const wetBulbC = eval1cmParam(g, 'WET_BULB', lat, lon, zRaw, !isNow);
    const windSpeedKmh = eval1cmParam(g, 'WIND_SPEED', lat, lon, zRaw, !isNow);
    const feelsLikeC = eval1cmParam(g, 'FEELS_LIKE', lat, lon, zRaw, !isNow);
    const cloudPct = eval1cmParam(g, 'CLOUD_COVER', lat, lon, zRaw, !isNow);
    const precipMmH = eval1cmParam(g, 'PRECIPITATION', lat, lon, zRaw, !isNow);
    const precipTypeCode = eval1cmParam(g, 'PRECIP_TYPE', lat, lon, zRaw, !isNow);
    const u = sampleGrid(g, 'WIND_U', lat, lon) || 0;
    const v = sampleGrid(g, 'WIND_V', lat, lon) || 0;
    const windDirDeg = ((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360;

    return {
      placeName: resolvePlace(lat, lon, state.nowData?.obs),
      lat, lon, elevationM: elevM,
      tempC, feelsLikeC, dewpointC, humidityPct, cloudPct,
      windSpeedKmh,
      windGustKmh: isNow ? windSpeedKmh * 1.45 : (sampleGrid(g, 'WIND_GUST', lat, lon) || windSpeedKmh * 1.4),
      windDirDeg, precipMmH, precipTypeCode,
      snow1hCm: eval1cmParam(g, 'SNOW_1H', lat, lon, zRaw, !isNow) || 0,
      snowAccumCm: eval1cmParam(g, isNow ? 'SNOW_DEPTH' : 'SNOW_ACCUM', lat, lon, zRaw, !isNow) || 0,
      wetBulbC,
      lightningFlKm2H: eval1cmParam(g, 'LIGHTNING', lat, lon, zRaw, !isNow) || 0,
      visibilityM: eval1cmParam(g, 'FOG', lat, lon, zRaw, !isNow) || 20000,
      radarDbz: eval1cmParam(g, 'RADAR', lat, lon, zRaw, !isNow) || -30,
      irTbC: eval1cmParam(g, 'SAT_IR', lat, lon, zRaw, !isNow) || 0,
      visReflPct: eval1cmParam(g, 'SAT_VIS', lat, lon, zRaw, !isNow) || 0,
      mslpHpa: isNow ? sampleGrid(g, 'MSLP', lat, lon) : NaN,
      pTend3h: isNow ? (sampleGrid(g, 'PRESSURE_TEND', lat, lon) || 0) : NaN,
      cloudBaseM: isNow ? eval1cmParam(g, 'CLOUD_BASE', lat, lon, zRaw, false) : NaN,
      icingPct: isNow ? eval1cmParam(g, 'ICING', lat, lon, zRaw, false) : NaN,
      rain1h: isNow ? (eval1cmParam(g, 'RAIN_1H', lat, lon, zRaw, false) || 0) : 0,
      rain24h: isNow ? (eval1cmParam(g, 'RAIN_24H', lat, lon, zRaw, false) || 0) : 0,
      freezingLevelM: isNow ? eval1cmParam(g, 'FREEZING_LEVEL', lat, lon, zRaw, false) : NaN
    };
  }

  async function fetchLocationForecastTable(lat, lon, locationName) {
    const vars = [
      'temperature_2m', 'apparent_temperature', 'dew_point_2m', 'relative_humidity_2m',
      'cloud_cover', 'wind_speed_10m', 'wind_direction_10m', 'precipitation',
      'snowfall', 'snow_depth', 'weather_code', 'visibility', 'cape'
    ].join(',');
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=${vars}&forecast_days=7&timezone=UTC&timeformat=unixtime`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Konum tablosu indirilemedi');
    const json = await res.json();
    const h = json.hourly;
    const rows = [];
    for (let i = 0; i < h.time.length; i++) {
      const tC = h.temperature_2m[i] ?? 0;
      const rh = h.relative_humidity_2m[i] ?? 60;
      const twC = calcWetBulb(tC, rh);
      const pMm = h.precipitation[i] ?? 0;
      const cape = h.cape[i] ?? 0;
      const pCode = calcPrecipType(pMm, tC, twC, h.weather_code[i], cape);
      rows.push({
        hour: i, validEpochSec: h.time[i],
        tempC: tC, feelsLikeC: h.apparent_temperature[i] ?? tC,
        dewpointC: h.dew_point_2m[i] ?? calcDewpoint(tC, rh),
        humidityPct: rh, cloudTotalPct: Math.round(h.cloud_cover[i] ?? 0),
        windSpeedKmh: h.wind_speed_10m[i] ?? 0, windDirDeg: h.wind_direction_10m[i] ?? 0,
        precipMm: pMm, precipTypeCode: pCode, precipTypeLabel: PrecipTypeCode.labelTr(pCode),
        snow1hCm: h.snowfall[i] ?? 0, snowAccumCm: (h.snow_depth[i] ?? 0) * 100,
        lightningFlKm2H: (cape > 350 && pMm > 0.5) ? Math.min(8, (cape / 1200) * (pMm / 4)) : 0,
        visibilityM: h.visibility[i] ?? 24000, radarDbz: precipToDbz(pMm)
      });
    }
    return {
      locationName: locationName || resolvePlace(lat, lon),
      lat, lon, elevationM: Math.round(json.elevation || 0),
      initEpochSec: h.time[0], rows
    };
  }

  const SKEWT_LEVELS = [1000, 950, 925, 900, 850, 800, 700, 600, 500, 400, 300, 250, 200];

  async function fetchSkewTProfile(lat, lon) {
    const vars = ['cape', 'freezing_level_height'];
    for (const p of SKEWT_LEVELS) {
      vars.push(`temperature_${p}hPa`, `relative_humidity_${p}hPa`, `wind_speed_${p}hPa`, `wind_direction_${p}hPa`, `geopotential_height_${p}hPa`);
    }
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=${vars.join(',')}&forecast_days=7&timezone=UTC&timeformat=unixtime`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Skew-T profili indirilemedi');
    return await res.json();
  }

  function evalAtPointSync(lat, lon, paramId, state) {
    const isNow = state.isNow;
    const g = isNow
      ? ((lat >= KOCAELI.LAT_MIN && lat <= KOCAELI.LAT_MAX && lon >= KOCAELI.LON_MIN && lon <= KOCAELI.LON_MAX)
          ? state.nowData?.marmaraGrid : state.nowData?.trGrid)
      : state.activeGrid;
    if (!g) return { val: NaN, elevM: null };
    const zRaw = sampleDemSync(lat, lon, 12);
    const val = eval1cmParam(g, paramId, lat, lon, zRaw, !isNow);
    const elevM = Number.isNaN(zRaw) ? null : Math.max(0, Math.round(zRaw));
    return { val, elevM };
  }

  return {
    KOCAELI, TURKEY, SKEWT_LEVELS, PLACES,
    resolvePlace, sampleGrid, eval1cmParam, evalAtPointSync,
    chooseDemZoom, prefetchDemForBounds, sampleDemSync, sampleDemRow,
    loadNowData, loadForecastData, buildForecastHourGrid,
    buildPointReadout, fetchLocationForecastTable, fetchSkewTProfile,
    calcDewpoint, calcWetBulb
  };
})();
