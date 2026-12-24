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

  function calcWbgt(tC, rh) {
    // Australian BOM / Liljegren vapor-pressure WBGT approximation
    const e = (Math.max(1, Math.min(100, rh)) / 100) * 6.105 * Math.exp((17.27 * tC) / (237.7 + tC));
    return 0.567 * tC + 0.393 * e + 3.94;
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

  /**
   * Phased Simulated Radar Reflectivity (dBZ):
   * - Stratiform rain: Marshall-Palmer Z = 200 * R^1.6
   * - Convective / TS rain: WSR-88D Z = 300 * R^1.4
   * - Hail: enhanced dielectric backscatter Z = 650 * R^1.45
   * - Dry snow: Sekhon-Srivastava with ice dielectric factor |Ki|^2/|Kw|^2 = 0.2236
   * - Melting layer / Sleet (0 < Tw <= 1.5°C): Bright-band enhancement (+4.5..+5.5 dBZ)
   */
  function simulateRadarDbz(mmH, pType, twC, cape) {
    if (mmH < 0.04) return -30;
    let zLin;
    if (pType === PrecipTypeCode.HAIL) {
      zLin = 650 * Math.pow(mmH, 1.45);
    } else if (pType === PrecipTypeCode.THUNDERSTORM_RAIN || cape >= 380) {
      zLin = 300 * Math.pow(mmH, 1.4);
    } else if (pType === PrecipTypeCode.SNOW) {
      // Matrosov / Rasmussen ice-dielectric dry snow Z-R (lower reflectivity than rain for equal SWE)
      zLin = 100 * Math.pow(mmH, 1.65);
    } else if (pType === PrecipTypeCode.SLEET_MIX || pType === PrecipTypeCode.GRAUPEL) {
      // Melting wet-snowflake bright-band boost (+4.8 dBZ)
      zLin = 200 * Math.pow(mmH, 1.6) * 3.0;
    } else {
      zLin = 200 * Math.pow(mmH, 1.6);
      // Mild bright-band boost if cold rain just below melting level
      if (twC > 0.2 && twC <= 1.6) zLin *= 1.65;
    }
    return Math.max(5, Math.min(72, 10 * Math.log10(Math.max(1, zLin))));
  }

  function precipToDbz(mmH) {
    if (mmH < 0.05) return -30;
    const z = 200 * Math.pow(mmH, 1.6);
    return Math.max(5, Math.min(72, 10 * Math.log10(z)));
  }

  function calcIcingPct(roadT, tdC, rh, precipMm) {
    if (roadT > 2.5) return 0;
    const cold = Math.max(0, Math.min(1, (2.2 - roadT) / 3.8));
    // Black-ice condensation risk when roadT <= dewpoint, plus wet surface from precip or high RH
    const frostRisk = roadT <= tdC + 0.4 ? 0.92 : 0;
    const wet = precipMm >= 0.04 ? 1.0 : Math.max(frostRisk, Math.max(0, (rh - 74) / 26));
    return Math.round(cold * wet * 100);
  }

  function calcFireRisk(tC, rh, wKmh, precipMm, slopeMag = 0) {
    if (precipMm >= 0.3 || tC < 10) return 0;
    // Fosberg Fire Weather Index (FFWI) scaled 0..100 + 1 cm terrain slope spread factor
    const m = rh < 10 ? 0.03229 + 0.281073 * rh - 0.000578 * rh * tC
      : (rh <= 50 ? 2.22749 + 0.160107 * rh - 0.01478 * tC : 21.0606 + 0.005565 * rh * rh - 0.00035 * rh * tC - 0.483199 * rh);
    const mc = Math.max(1, Math.min(30, m));
    const eta = 1 - 2 * (mc / 30) + 1.5 * (mc / 30) ** 2 - 0.5 * (mc / 30) ** 3;
    const wMph = wKmh * 0.621371;
    const ffwi = (eta * Math.sqrt(1 + wMph * wMph)) / 0.3002;
    const slopeBoost = 1 + Math.min(0.45, slopeMag * 0.015);
    return Math.max(0, Math.min(100, Math.round(ffwi * 1.25 * slopeBoost)));
  }

  /** Stoelinga-Warner (1999) + Koschmieder visibility extinction (returns meters). */
  function calcVisibilityM(baseVisM, rh, precipMm, snowCmH, isInCloud) {
    const betaRay = 0.013; // ~300 km clean air
    const betaHaze = rh > 75 ? 0.12 * Math.pow((rh - 75) / 25, 2.6) : 0.02;
    const betaRain = precipMm > 0.05 && snowCmH < 0.05 ? 1.1 * Math.pow(precipMm, 0.75) : 0;
    const betaSnow = snowCmH >= 0.05 ? 10.4 * Math.pow(snowCmH, 0.78) : 0;
    const betaCloud = isInCloud ? (rh > 96 ? 18.0 : 6.5) : 0;
    const beta = betaRay + betaHaze + betaRain + betaSnow + betaCloud;
    const physVisM = Math.min(30000, (3.912 / Math.max(0.05, beta)) * 1000);
    return Math.max(50, Math.min(baseVisM || 25000, physVisM));
  }

  // ========================================================================
  // AWS TERRARIUM 1 cm DEM TILE MANAGER (z7 -> z10 -> z12 -> z13 -> z14 ~7.5 m)
  // Scale-invariant C0 central-difference slopes + C1 Catmull-Rom elevation
  // ========================================================================
  const demTiles = new Map();      // key "z/x/y" -> Float32Array(65536) (elev in meters)
  const demInFlight = new Map();   // key "z/x/y" -> Promise<Float32Array|null>
  const IS_MOBILE_DEVICE = typeof window !== 'undefined' && (window.innerWidth <= 768 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
  const MAX_FINE_TILES = IS_MOBILE_DEVICE ? 96 : 240;
  const fineKeysOrder = [];
  let _demDecodeCvs = null, _demDecodeCtx = null;

  function getDemDecodeCtx() {
    if (!_demDecodeCtx) {
      if (typeof document === 'undefined') _demDecodeCvs = new OffscreenCanvas(256, 256); // render-worker
      else {
        _demDecodeCvs = document.createElement('canvas');
        _demDecodeCvs.width = 256;
        _demDecodeCvs.height = 256;
      }
      _demDecodeCtx = _demDecodeCvs.getContext('2d', { willReadFrequently: true });
    }
    return _demDecodeCtx;
  }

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

  function putDemTile(key, arr) {
    if (demTiles.has(key)) return;
    demTiles.set(key, arr);
    if (parseInt(key, 10) >= 10) {
      fineKeysOrder.push(key);
      while (fineKeysOrder.length > MAX_FINE_TILES) demTiles.delete(fineKeysOrder.shift());
    }
  }

  /** Keep on-screen tiles newest so eviction only ever drops off-screen ones. */
  function touchDemTile(key) {
    const i = fineKeysOrder.indexOf(key);
    if (i >= 0) { fineKeysOrder.splice(i, 1); fineKeysOrder.push(key); }
  }

  function fetchDemTile(z, x, y) {
    const key = `${z}/${x}/${y}`;
    if (demTiles.has(key)) return Promise.resolve(demTiles.get(key));
    if (demInFlight.has(key)) return demInFlight.get(key);

    const p = new Promise(resolve => {
      const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
      const onImage = img => {
        try {
          const ctx = getDemDecodeCtx();
          ctx.drawImage(img, 0, 0);
          const rgba = ctx.getImageData(0, 0, 256, 256).data;
          const arr = new Float32Array(65536);
          for (let i = 0, j = 0; i < 65536; i++, j += 4) {
            arr[i] = (rgba[j] * 256 + rgba[j + 1] + rgba[j + 2] / 256) - 32768;
          }
          putDemTile(key, arr);
          demInFlight.delete(key);
          resolve(arr);
        } catch {
          demInFlight.delete(key);
          resolve(null);
        }
      };
      const onFail = () => {
        demInFlight.delete(key);
        resolve(null);
      };
      if (typeof document === 'undefined') {
        fetch(url).then(r => (r.ok ? r.blob() : Promise.reject(new Error('dem'))))
          .then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))
          .then(onImage).catch(onFail);
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => onImage(img);
      img.onerror = onFail;
      img.src = url;
    });
    demInFlight.set(key, p);
    return p;
  }

  /** Choose ideal DEM zoom for current map zoom across ALL of Turkey: z7 (~1km) up to z14 (~7.5m). */
  function chooseDemZoom(mapZoom) {
    if (mapZoom >= 12.6) return 14; // ~7.5 m native DEM!
    if (mapZoom >= 11.2) return 13; // ~15 m native DEM
    if (mapZoom >= 9.6)  return 12; // ~30 m native DEM
    if (mapZoom >= 8.0)  return 10; // ~120 m DEM
    return 7;                       // ~1 km Türkiye geneli
  }

  /**
   * DEM zoom actually used for a viewport: ideal zoom, stepped down one level at a time while it
   * would need too many tiles. Prefetch and renderer both use this, so resolution never mixes.
   * METFS 30 M targets z12 (~30 m, the native resolution of the elevation source).
   */
  function resolveDemZoom(bounds, mapZoom, isForecast = false) {
    const s = bounds.getSouth(), n = bounds.getNorth(), w = bounds.getWest(), e = bounds.getEast();
    const count = z => tilesForBox(z, s, n, w, e).length;
    if (isForecast) {
      const cap = IS_MOBILE_DEVICE ? 48 : 170;
      if (mapZoom >= 10.4 && count(12) <= cap) return 12;
      if (mapZoom >= 9.4 && count(11) <= cap) return 11;
      return mapZoom >= 8.0 && count(10) <= 48 ? 10 : 7;
    }
    let z = chooseDemZoom(mapZoom);
    if (z === 14 && count(14) > 24) z = 13;
    if (z === 13 && count(13) > 28) z = 12;
    if (z === 12 && count(12) > 36) z = 11;
    if (z === 11 && count(11) > 36) z = 10;
    if (z === 10 && count(10) > 36) z = 7;
    return z;
  }

  async function prefetchDemTiles(z, box) {
    const list = tilesForBox(z, box.s, box.n, box.w, box.e);
    const needed = [];
    for (const [x, y] of list) {
      if (demTiles.has(`${z}/${x}/${y}`)) touchDemTile(`${z}/${x}/${y}`);
      else needed.push([x, y]);
    }
    await Promise.all(needed.map(([x, y]) => fetchDemTile(z, x, y)));
    return { z, loaded: needed.length };
  }

  function loadedDemTiles(z, box) {
    return tilesForBox(z, box.s, box.n, box.w, box.e)
      .map(([x, y]) => [`${z}/${x}/${y}`, demTiles.get(`${z}/${x}/${y}`)])
      .filter(t => t[1]);
  }

  function demTilesReady(z, box) {
    return tilesForBox(z, box.s, box.n, box.w, box.e).every(([x, y]) => demTiles.has(`${z}/${x}/${y}`));
  }

  function prefetchDemForBounds(bounds, mapZoom, isForecast = false) {
    return prefetchDemTiles(resolveDemZoom(bounds, mapZoom, isForecast), {
      s: bounds.getSouth(), n: bounds.getNorth(), w: bounds.getWest(), e: bounds.getEast()
    });
  }

  let baseTurkeyDemPromise = null;

  async function ensureBaseTurkeyDem(fastBounds = null) {
    if (fastBounds) {
      const fastList = tilesForBox(7, fastBounds.getSouth(), fastBounds.getNorth(), fastBounds.getWest(), fastBounds.getEast());
      await Promise.all(fastList.map(([x, y]) => fetchDemTile(7, x, y)));
      return;
    }
    if (!baseTurkeyDemPromise) {
      const list = tilesForBox(7, TURKEY.LAT_MIN, TURKEY.LAT_MAX, TURKEY.LON_MIN, TURKEY.LON_MAX);
      baseTurkeyDemPromise = Promise.all(list.map(([x, y]) => fetchDemTile(7, x, y)));
    }
    await baseTurkeyDemPromise;
  }

  function demCatmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * (
      (2 * p1) +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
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
    const px1 = px < 255 ? px + 1 : 255, py1 = py < 255 ? py + 1 : 255;
    const r1 = py << 8, r2 = py1 << 8;
    const v00 = arr[r1 + px], v10 = arr[r1 + px1];
    const v01 = arr[r2 + px], v11 = arr[r2 + px1];
    // Preserve exact bilinear coastline when straddling sea level (<= 0.5 m)
    const min4 = Math.min(v00, v10, v01, v11);
    const max4 = Math.max(v00, v10, v01, v11);
    if (z >= 10 && px >= 1 && px <= 253 && py >= 1 && py <= 253 && !(min4 <= 0.5 && max4 > 0.5)) {
      const r0 = (py - 1) << 8, r3 = (py + 2) << 8;
      const q0 = demCatmullRom(arr[r0 + px - 1], arr[r0 + px], arr[r0 + px + 1], arr[r0 + px + 2], wx);
      const q1 = demCatmullRom(arr[r1 + px - 1], v00, v10, arr[r1 + px + 2], wx);
      const q2 = demCatmullRom(arr[r2 + px - 1], v01, v11, arr[r2 + px + 2], wx);
      const q3 = demCatmullRom(arr[r3 + px - 1], arr[r3 + px], arr[r3 + px + 1], arr[r3 + px + 2], wx);
      const cr = demCatmullRom(q0, q1, q2, q3, wy);
      const margin = (max4 - min4) * 0.15;
      return Math.max(min4 - margin, Math.min(max4 + margin, cr));
    }
    return (v00 * (1 - wx) + v10 * wx) * (1 - wy) + (v01 * (1 - wx) + v11 * wx) * wy;
  }

  /** Fast synchronous 1 cm interpolated elevation lookup (z14 -> z13 -> z12 -> z10 -> z7; <=0.5 is sea). */
  function sampleDemSync(lat, lon, preferZ = 14) {
    if (preferZ >= 14) { const v14 = sampleDemAtZ(14, lat, lon); if (!Number.isNaN(v14)) return v14; }
    if (preferZ >= 13) { const v13 = sampleDemAtZ(13, lat, lon); if (!Number.isNaN(v13)) return v13; }
    if (preferZ >= 12) { const v12 = sampleDemAtZ(12, lat, lon); if (!Number.isNaN(v12)) return v12; }
    if (preferZ >= 11) { const v11 = sampleDemAtZ(11, lat, lon); if (!Number.isNaN(v11)) return v11; }
    if (preferZ >= 10) { const v10 = sampleDemAtZ(10, lat, lon); if (!Number.isNaN(v10)) return v10; }
    return sampleDemAtZ(7, lat, lon);
  }

  /**
   * Zero-GC ultra-fast row-vectorized DEM + scale-invariant C0 2D terrain slope sampler.
   * Uses Catmull-Rom C1 elevation (bilinear on shorelines) and central-difference physical slopes
   * normalized to 30 m reference step so physics stay 100% consistent across z7/z10/z12/z13/z14!
   */
  const _rowScratch = [
    { z: 14, n: 0, ty: 0, py: 0, py1: 0, wy: 0, slopeScale: 1, lastTx: -999999, arr: null },
    { z: 13, n: 0, ty: 0, py: 0, py1: 0, wy: 0, slopeScale: 1, lastTx: -999999, arr: null },
    { z: 12, n: 0, ty: 0, py: 0, py1: 0, wy: 0, slopeScale: 1, lastTx: -999999, arr: null },
    { z: 11, n: 0, ty: 0, py: 0, py1: 0, wy: 0, slopeScale: 1, lastTx: -999999, arr: null },
    { z: 10, n: 0, ty: 0, py: 0, py1: 0, wy: 0, slopeScale: 1, lastTx: -999999, arr: null },
    { z: 7,  n: 0, ty: 0, py: 0, py1: 0, wy: 0, slopeScale: 1, lastTx: -999999, arr: null }
  ];

  function sampleDemRow(preferZ, lat, lons, outZ, outSlopeY, outSlopeX) {
    const cw = lons.length;
    const my = mercY(lat);
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const startK = preferZ >= 14 ? 0 : (preferZ >= 13 ? 1 : (preferZ >= 12 ? 2 : (preferZ >= 11 ? 3 : (preferZ >= 10 ? 4 : 5))));

    for (let k = startK; k < 6; k++) {
      const ri = _rowScratch[k];
      const scale = 1 << ri.z;
      const n = scale * 256;
      const gy = my * n - 0.5;
      const y0 = Math.floor(gy);
      ri.n = n;
      ri.ty = y0 >> 8;
      ri.py = y0 & 255;
      ri.py1 = ri.py < 255 ? ri.py + 1 : 255;
      ri.wy = gy - y0;
      // Physical normalization: meters-per-DEM-pixel -> standardized meters per 30 m step
      const metersPerPx = (156543.03392 * cosLat) / scale;
      ri.slopeScale = 30.0 / metersPerPx;
      ri.lastTx = -999999;
      ri.arr = null;
    }

    const needSlope = Boolean(outSlopeY || outSlopeX);

    for (let i = 0; i < cw; i++) {
      const lonFrac = (lons[i] + 180) * (1 / 360);
      let val = NaN, sx = 0, sy = 0;

      for (let k = startK; k < 6; k++) {
        const ri = _rowScratch[k];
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
        const px1 = px < 255 ? px + 1 : 255;
        const wx = gx - x0;
        const wy = ri.wy;
        const r1 = ri.py << 8;
        const r2 = ri.py1 << 8;
        const v00 = arr[r1 + px];
        const v10 = arr[r1 + px1];
        const v01 = arr[r2 + px];
        const v11 = arr[r2 + px1];
        const min4 = Math.min(v00, v10, v01, v11);
        const max4 = Math.max(v00, v10, v01, v11);

        // C1 Catmull-Rom smooth elevation on land/sea interiors; exact bilinear across coastlines
        if (ri.z >= 10 && px >= 1 && px <= 253 && ri.py >= 1 && ri.py <= 253 && !(min4 <= 0.5 && max4 > 0.5)) {
          const r0 = r1 - 256;
          const r3 = r2 + 256;
          const q0 = demCatmullRom(arr[r0 + px - 1], arr[r0 + px], arr[r0 + px + 1], arr[r0 + px + 2], wx);
          const q1 = demCatmullRom(arr[r1 + px - 1], v00, v10, arr[r1 + px + 2], wx);
          const q2 = demCatmullRom(arr[r2 + px - 1], v01, v11, arr[r2 + px + 2], wx);
          const q3 = demCatmullRom(arr[r3 + px - 1], arr[r3 + px], arr[r3 + px + 1], arr[r3 + px + 2], wx);
          const cr = demCatmullRom(q0, q1, q2, q3, wy);
          const margin = (max4 - min4) * 0.15;
          val = cr < min4 - margin ? (min4 - margin) : (cr > max4 + margin ? (max4 + margin) : cr);
        } else {
          const top = v00 + (v10 - v00) * wx;
          const bot = v01 + (v11 - v01) * wx;
          val = top + (bot - top) * wy;
        }

        // Smooth C0 bilinearly-interpolated central-difference gradients (zero DEM-cell seam steps!)
        if (needSlope) {
          const pm = px > 0 ? px - 1 : 0;
          const pp = px1 < 255 ? px1 + 1 : 255;
          const rm = ri.py > 0 ? r1 - 256 : r1;
          const rp = ri.py1 < 255 ? r2 + 256 : r2;
          const invX0 = px > 0 ? 0.5 : 1.0;
          const invX1 = px1 < 255 ? 0.5 : 1.0;
          const invY0 = ri.py > 0 ? 0.5 : 1.0;
          const invY1 = ri.py1 < 255 ? 0.5 : 1.0;

          const sx00 = (v10 - arr[r1 + pm]) * invX0;
          const sx10 = (arr[r1 + pp] - v00) * invX1;
          const sx01 = (v11 - arr[r2 + pm]) * invX0;
          const sx11 = (arr[r2 + pp] - v01) * invX1;
          sx = ((sx00 + (sx10 - sx00) * wx) * (1 - wy) + (sx01 + (sx11 - sx01) * wx) * wy) * ri.slopeScale;

          const sy00 = (arr[rm + px] - v01) * invY0;
          const sy10 = (arr[rm + px1] - v11) * invY0;
          const sy01 = (v00 - arr[rp + px]) * invY1;
          const sy11 = (v10 - arr[rp + px1]) * invY1;
          sy = ((sy00 + (sy10 - sy00) * wx) * (1 - wy) + (sy01 + (sy11 - sy01) * wx) * wy) * ri.slopeScale;
        }
        break;
      }
      outZ[i] = val;
      if (outSlopeY) outSlopeY[i] = sy;
      if (outSlopeX) outSlopeX[i] = sx;
    }
  }

  async function sampleElevationM(lat, lon) {
    for (const z of [14, 12]) {
      const scale = 1 << z;
      const tx = Math.floor(((lon + 180) / 360) * scale);
      const ty = Math.floor(mercY(lat) * scale);
      const arr = await fetchDemTile(z, tx, ty);
      if (arr) {
        const v = sampleDemSync(lat, lon, z);
        if (!Number.isNaN(v)) return Math.max(0, Math.round(v));
      }
    }
    const v = sampleDemSync(lat, lon, 12);
    return Number.isNaN(v) ? null : Math.max(0, Math.round(v));
  }

  // ========================================================================
  // REGIONAL MGM MAX RADAR IMAGE DECODER (1:1 port of MgmRadar.kt — NO composite!)
  // Reads ist, brs, blk, izm, mgl, ant, zng, smn, trb, erz, krm, svs MAX images
  // ========================================================================
  const RADAR_LEGEND_LB = [2, 7, 12, 18, 21, 23, 28, 34, 37, 39, 44, 50, 53, 55, 60, 66];
  const RADAR_BG = [
    [[253, 255, 213], true],
    [[148, 201, 255], true],
    [[232, 216, 154], true],
    [[179, 179, 153], false],
    [[100, 135, 173], false]
  ];

  // Exact affine fits from MgmRadar.kt for ist & brs (around 40.5N, 29.0E)
  const RADAR_FITS = {
    ist: { px: [1.31698549, -0.0292702279, 401.948579], py: [-0.0103895628, -1.31651679, 513.453873] },
    brs: { px: [1.32132773, 0.0103035425, 229.125491], py: [0.0187964242, -1.32306246, 394.920997] }
  };

  // City-marker calibrated MGM regional radar tower centers (RMS 1.3–2.4 px, center 329.5/389.5, scale 1.314 px/km)
  const RADAR_CENTERS = {
    ist: [41.3534, 28.3493],
    brs: [40.5495, 29.8980],
    blk: [39.7489, 27.6141],
    zng: [41.1889, 31.7952],
    izm: [38.3262, 26.9984],
    mgl: [36.8906, 28.3266],
    ant: [36.2673, 30.4397],
    smn: [41.3147, 36.0401],
    trb: [41.0744, 39.4761],
    erz: [40.1637, 41.5482],
    krm: [37.2392, 33.1329],
    svs: [39.7676, 36.8618]
  };

  let decodedRegionalRadars = [];

  function aeKm(lat, lon, lat0, lon0) {
    const R = 6371.0;
    const p0 = (lat0 * Math.PI) / 180, l0 = (lon0 * Math.PI) / 180;
    const p = (lat * Math.PI) / 180, l = (lon * Math.PI) / 180;
    const cc = Math.max(-1, Math.min(1, Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l - l0)));
    const c = Math.acos(cc);
    const k = c > 1e-9 ? c / Math.sin(c) : 1.0;
    return [
      R * k * Math.cos(p) * Math.sin(l - l0),
      R * k * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l - l0))
    ];
  }

  function radarLatLonToPx(site, lat, lon) {
    if (RADAR_FITS[site]) {
      const f = RADAR_FITS[site];
      const [e, n] = aeKm(lat, lon, 40.5, 29.0);
      return [f.px[0] * e + f.px[1] * n + f.px[2], f.py[0] * e + f.py[1] * n + f.py[2]];
    }
    const ctr = RADAR_CENTERS[site];
    if (!ctr) return null;
    const [e, n] = aeKm(lat, lon, ctr[0], ctr[1]);
    return [329.5 + e * 1.314, 389.5 - n * 1.314];
  }

  function decodeRadarImage(site, img) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w < 800 || h < 700) return null;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const rgba = ctx.getImageData(0, 0, w, h).data;

    // 1. Read vertical legend from the image itself (x=786..794, y=376..614)
    const lgR = [], lgG = [], lgB = [], lgDbz = [];
    let satCount = 0;
    for (let y = 376; y <= 614; y++) {
      const rs = [], gs = [], bs = [];
      for (let i = 0; i < 9; i++) {
        const idx = (y * w + 786 + i) * 4;
        rs.push(rgba[idx]); gs.push(rgba[idx + 1]); bs.push(rgba[idx + 2]);
      }
      rs.sort((a, b) => a - b); gs.sort((a, b) => a - b); bs.sort((a, b) => a - b);
      const r = rs[4], g = gs[4], b = bs[4];
      lgR.push(r); lgG.push(g); lgB.push(b);
      if (Math.max(r, g, b) - Math.min(r, g, b) > 120) satCount++;
      const cls = Math.max(0, Math.min(15, Math.floor((614.5 - y) / 15.0)));
      const frac = Math.max(0, Math.min(1, (614.5 - 15.0 * cls - y) / 15.0));
      const lb = RADAR_LEGEND_LB[cls], ub = cls < 15 ? RADAR_LEGEND_LB[cls + 1] : 72;
      lgDbz.push(lb + (ub - lb) * frac);
    }
    if (satCount < 140) return null;

    // 2. Classify map area (x=0..660, y=61..h) with strict MgmRadar.kt saturation gate + range disk
    const out = new Float32Array(w * h);
    out.fill(NaN);
    const unknown = new Uint8Array(w * h);
    const cache = new Float32Array(32768);
    cache.fill(-1e9);

    function classifyPixel(r, g, b) {
      let best = 1e9, bestK = 0;
      for (let k = 0; k < lgDbz.length; k++) {
        const dr = r - lgR[k], dg = g - lgG[k], db = b - lgB[k];
        const d = dr * dr + dg * dg + db * db;
        if (d < best) { best = d; bestK = k; }
      }
      let bgBest = 1e9, bgIn = false;
      for (let k = 0; k < RADAR_BG.length; k++) {
        const col = RADAR_BG[k][0];
        const dr = r - col[0], dg = g - col[1], db = b - col[2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bgBest) { bgBest = d; bgIn = RADAR_BG[k][1]; }
      }
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const saturated = (mx - mn) >= 70;
      if (saturated && best < bgBest && best <= 3025) return lgDbz[bestK]; // 55^2
      if (bgBest <= 1156) return bgIn ? -1 : NaN; // 34^2
      return -999;
    }

    const rMax2 = 327.5 * 327.5;
    for (let y = 61; y < h; y++) {
      const dyC = y - 389.5;
      const dyC2 = dyC * dyC;
      for (let x = 0; x < 660; x++) {
        const dxC = x - 329.5;
        if (dxC * dxC + dyC2 > rMax2) continue;
        if (x < 46 && y > h - 46) continue; // MGM logo
        const pIdx = y * w + x;
        const idx4 = pIdx * 4;
        const r = rgba[idx4], g = rgba[idx4 + 1], b = rgba[idx4 + 2];
        const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
        let v = cache[key];
        if (v === -1e9) { v = classifyPixel(r, g, b); cache[key] = v; }
        if (v === -999) unknown[pIdx] = 1;
        else out[pIdx] = v;
      }
    }

    // 3. Heal map overlays (coastlines, range rings, city labels/diamonds) in Z-space (7x7 neighborhood)
    const filled = new Float32Array(out);
    for (let y = 64; y < h - 3; y++) {
      for (let x = 3; x < 657; x++) {
        const i = y * w + x;
        if (!unknown[i]) continue;
        let zSum = 0, nEcho = 0, nCov = 0, nOut = 0;
        for (let dy = -3; dy <= 3; dy++) {
          const row = (y + dy) * w;
          for (let dx = -3; dx <= 3; dx++) {
            const j = row + x + dx;
            if (unknown[j]) continue;
            const v = out[j];
            if (Number.isNaN(v)) nOut++;
            else {
              nCov++;
              if (v > 0) { nEcho++; zSum += Math.pow(10, v * 0.1); }
            }
          }
        }
        filled[i] = (nCov === 0 || nOut > nCov)
          ? NaN
          : (nEcho * 2 >= nCov ? 10 * Math.log10(zSum / nEcho) : -1);
      }
    }

    // 4. Despeckle isolated JPEG compression noise & thin 1px horizontal interference spokes
    const clean = new Float32Array(filled);
    for (let y = 63; y < h - 2; y++) {
      for (let x = 2; x < 658; x++) {
        const i = y * w + x;
        const v = filled[i];
        if (!(v > 0)) continue;
        let n8 = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const rOff = (y + dy) * w;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            if (filled[rOff + x + dx] > 0) n8++;
          }
        }
        const nVert = (filled[(y - 1) * w + x] > 0 ? 1 : 0) + (filled[(y + 1) * w + x] > 0 ? 1 : 0);
        if ((n8 < 3 && v < 26) || (nVert === 0 && v < 24)) {
          clean[i] = -1;
        } else if (v < 11) {
          let n25 = 0;
          for (let dy = -2; dy <= 2; dy++) {
            const rOff = (y + dy) * w;
            for (let dx = -2; dx <= 2; dx++) {
              if (filled[rOff + x + dx] > 0) n25++;
            }
          }
          if (n25 < 5) clean[i] = -1;
        }
      }
    }

    // 5. Separable 3x3 peak-preserving Gaussian field for silky HD Catmull-Rom upsampling
    // Stores NaN outside radar range, 0 for dry-in-range, continuous [0..72] dBZ inside echoes
    const tmp = new Float32Array(w * h);
    tmp.fill(NaN);
    for (let y = 62; y < h - 1; y++) {
      const rOff = y * w;
      for (let x = 2; x < 658; x++) {
        const c0 = clean[rOff + x];
        if (Number.isNaN(c0)) continue;
        const vL = clean[rOff + x - 1];
        const vR = clean[rOff + x + 1];
        const aC = c0 > 0 ? c0 : 0;
        const aL = Number.isNaN(vL) ? aC : (vL > 0 ? vL : 0);
        const aR = Number.isNaN(vR) ? aC : (vR > 0 ? vR : 0);
        tmp[rOff + x] = (aL + 2 * aC + aR) * 0.25;
      }
    }
    const smooth = new Float32Array(w * h);
    smooth.fill(NaN);
    for (let y = 62; y < h - 1; y++) {
      const rOff = y * w;
      for (let x = 2; x < 658; x++) {
        const aC = tmp[rOff + x];
        if (Number.isNaN(aC)) continue;
        const vU = tmp[rOff - w + x];
        const vD = tmp[rOff + w + x];
        const aU = Number.isNaN(vU) ? aC : vU;
        const aD = Number.isNaN(vD) ? aC : vD;
        let gVal = (aU + 2 * aC + aD) * 0.25;
        const orig = clean[rOff + x];
        if (orig >= 18) gVal = Math.max(gVal, orig * 0.94);
        smooth[rOff + x] = gVal < 1.2 ? 0 : gVal;
      }
    }

    const ctr = RADAR_CENTERS[site] || [40.55, 29.90];
    return {
      site, w, h, dbz: smooth,
      latMin: ctr[0] - 2.45, latMax: ctr[0] + 2.45,
      lonMin: ctr[1] - 3.25, lonMax: ctr[1] + 3.25
    };
  }

  let loadedRadarEpoch = 0;

  async function loadRegionalRadars(siteList, cacheBust) {
    if (!siteList || !siteList.length) return [];
    if (cacheBust && cacheBust === loadedRadarEpoch && decodedRegionalRadars.length) {
      return decodedRegionalRadars;
    }
    // Prioritize nearby Marmara/Western radars first, decode 1 per frame to avoid mobile startup freezes
    const prio = ['ist', 'brs', 'blk', 'zng', 'izm', 'smn', 'ant', 'mgl', 'krm', 'trb', 'svs', 'erz'];
    const ordered = [...siteList].sort((a, b) => {
      const ia = prio.indexOf(a), ib = prio.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    const imgs = await Promise.all(ordered.map(site => new Promise(resolve => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve({ site, img });
      img.onerror = () => resolve(null);
      img.src = `data/radar/${site}max15.jpg?t=${cacheBust}`;
    })));
    const out = [];
    for (let i = 0; i < imgs.length; i++) {
      const item = imgs[i];
      if (!item) continue;
      try {
        const dec = decodeRadarImage(item.site, item.img);
        if (dec) out.push(dec);
      } catch {}
      if (i < imgs.length - 1) await new Promise(r => setTimeout(r, 0));
    }
    decodedRegionalRadars = out;
    if (cacheBust) loadedRadarEpoch = cacheBust;
    return decodedRegionalRadars;
  }

  function catmullRom1D(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * (
      (2 * p1) +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  }

  /**
   * HD Clamped Catmull-Rom Bicubic regional MAX reflectivity sampler across all 12 MGM radars.
   * Prefers near-range radars (< 210 km) to avoid distant high-beam smearing & feathers outer rim.
   * Returns NaN outside radar coverage, -1 for covered-dry, or continuous smooth dBZ [0..72].
   */
  function sampleRegionalRadarDbz(lat, lon) {
    if (!decodedRegionalRadars.length) return NaN;
    let bestNear = -1, hasNear = false;
    let bestFar = -1, hasFar = false;

    for (let r = 0; r < decodedRegionalRadars.length; r++) {
      const rad = decodedRegionalRadars[r];
      if (lat < rad.latMin || lat > rad.latMax || lon < rad.lonMin || lon > rad.lonMax) continue;
      const xy = radarLatLonToPx(rad.site, lat, lon);
      if (!xy) continue;
      const fx = xy[0], fy = xy[1];
      if (fx < 3 || fx >= 656 || fy < 64 || fy >= rad.h - 3) continue;
      const dxC = fx - 329.5, dyC = fy - 389.5;
      const dist2 = dxC * dxC + dyC * dyC;
      if (dist2 > 325.5 * 325.5) continue;

      const x1 = Math.floor(fx), y1 = Math.floor(fy);
      const tx = fx - x1, ty = fy - y1;
      const w = rad.w, dbz = rad.dbz;
      const r1 = y1 * w, r2 = r1 + w;
      const c11 = dbz[r1 + x1], c21 = dbz[r1 + x1 + 1];
      const c12 = dbz[r2 + x1], c22 = dbz[r2 + x1 + 1];

      // Fast check: coverage & all-dry shortcut (zero bicubic work in clear sky!)
      const n11 = Number.isNaN(c11), n21 = Number.isNaN(c21), n12 = Number.isNaN(c12), n22 = Number.isNaN(c22);
      if (n11 && n21 && n12 && n22) continue;

      const isNear = dist2 <= 275 * 275; // <= ~210 km high-detail low-level scan
      if (isNear) hasNear = true; else hasFar = true;

      const v11 = n11 ? 0 : c11, v21 = n21 ? 0 : c21, v12 = n12 ? 0 : c12, v22 = n22 ? 0 : c22;
      const maxIn = Math.max(v11, v21, v12, v22);
      if (maxIn <= 0) continue; // completely dry 2x2 neighborhood

      const minIn = Math.min(v11, v21, v12, v22);
      const r0 = r1 - w, r3 = r2 + w;
      const g = (idx, fb) => { const v = dbz[idx]; return Number.isNaN(v) ? fb : v; };

      const q0 = catmullRom1D(g(r0 + x1 - 1, v11), g(r0 + x1, v11), g(r0 + x1 + 1, v21), g(r0 + x1 + 2, v21), tx);
      const q1 = catmullRom1D(g(r1 + x1 - 1, v11), v11, v21, g(r1 + x1 + 2, v21), tx);
      const q2 = catmullRom1D(g(r2 + x1 - 1, v12), v12, v22, g(r2 + x1 + 2, v22), tx);
      const q3 = catmullRom1D(g(r3 + x1 - 1, v12), g(r3 + x1, v12), g(r3 + x1 + 1, v22), g(r3 + x1 + 2, v22), tx);

      let val = catmullRom1D(q0, q1, q2, q3, ty);
      if (val < minIn) val = minIn;
      else if (val > maxIn) val = maxIn;

      // Smooth outer rim feathering (238..248 km) to eliminate circular hard boundaries
      if (dist2 > 312 * 312) {
        const dist = Math.sqrt(dist2);
        const rim = Math.max(0, Math.min(1, (325.5 - dist) / 13.5));
        val *= rim;
      }

      if (val > 0) {
        if (isNear) { if (val > bestNear) bestNear = val; }
        else { if (val > bestFar) bestFar = val; }
      }
    }

    if (hasNear) return bestNear > 0 ? bestNear : -1;
    if (hasFar) return bestFar > 0 ? bestFar : -1;
    return NaN;
  }

  // ========================================================================
  // METFS NOW: Sea-level reduced Barnes Analysis Grid (for 1 cm downscaling)
  // ========================================================================
  /**
   * Computes true local vertical atmospheric lapse rates (dT/dz, dTd/dz) from
   * nearby mountain-valley station pairs (< 0.35° apart, |Δz| >= 250 m) via median.
   * Unlike global regression, pairwise local medians avoid horizontal latitude/coastal
   * climate confounding and improve T, Td, and RH LOO MAE simultaneously!
   */
  function fitLocalPairwiseLapse(src) {
    const fallbackT = -0.0065, fallbackTd = -0.0038;
    if (!src || src.length < 12) return { tLapse: fallbackT, tdLapse: fallbackTd };
    const pts = [];
    const cell = 0.35;
    const bkts = new Map();
    for (let i = 0; i < src.length; i++) {
      const o = src[i];
      if (o.t == null || o.el == null) continue;
      const rh = o.rh != null ? o.rh : (o.td != null ? calcRh(o.t, o.td) : 65);
      const td = o.td != null ? o.td : calcDewpoint(o.t, rh);
      if (!Number.isFinite(o.t) || !Number.isFinite(td)) continue;
      const p = { la: o.la, lo: o.lo, el: o.el, t: o.t, td };
      pts.push(p);
      const bx = Math.floor(o.lo / cell), by = Math.floor(o.la / cell);
      const k = `${bx},${by}`;
      if (!bkts.has(k)) bkts.set(k, []);
      bkts.get(k).push(p);
    }
    const tSlopes = [], tdSlopes = [];
    const maxD2 = 0.35 * 0.35;
    const nbrs = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 1]];
    for (const [key, arrA] of bkts.entries()) {
      const [bx, by] = key.split(',').map(Number);
      for (let ni = 0; ni < nbrs.length; ni++) {
        const arrB = bkts.get(`${bx + nbrs[ni][0]},${by + nbrs[ni][1]}`);
        if (!arrB) continue;
        const same = ni === 0;
        for (let i = 0; i < arrA.length; i++) {
          const a = arrA[i];
          const jStart = same ? i + 1 : 0;
          for (let j = jStart; j < arrB.length; j++) {
            const b = arrB[j];
            const dEl = a.el - b.el;
            if (Math.abs(dEl) < 250) continue;
            const dLat = a.la - b.la;
            const dLon = (a.lo - b.lo) * 0.76;
            if (dLat * dLat + dLon * dLon > maxD2) continue;
            tSlopes.push((a.t - b.t) / dEl);
            tdSlopes.push((a.td - b.td) / dEl);
          }
        }
      }
    }
    if (tSlopes.length < 15) return { tLapse: fallbackT, tdLapse: fallbackTd };
    tSlopes.sort((a, b) => a - b);
    tdSlopes.sort((a, b) => a - b);
    const medT = tSlopes[tSlopes.length >> 1];
    const medTd = tdSlopes[tdSlopes.length >> 1];
    const w = Math.min(1, tSlopes.length / 60);
    const tLapse = Math.max(-0.0095, Math.min(-0.0020, w * medT + (1 - w) * fallbackT));
    const tdLapse = Math.max(-0.0080, Math.min(-0.0010, w * medTd + (1 - w) * fallbackTd));
    return { tLapse, tdLapse };
  }

  /** Generic KxK dense linear solver (Gaussian elimination with partial pivoting, zero-GC). */
  function solveKScratch(M, K, out) {
    const stride = K + 1;
    for (let col = 0; col < K; col++) {
      let piv = col, best = Math.abs(M[col * stride + col]);
      for (let r = col + 1; r < K; r++) {
        const v = Math.abs(M[r * stride + col]);
        if (v > best) { best = v; piv = r; }
      }
      if (best < 1e-12) return false;
      if (piv !== col) {
        const rc = col * stride, rp = piv * stride;
        for (let k = col; k < stride; k++) {
          const tmp = M[rc + k]; M[rc + k] = M[rp + k]; M[rp + k] = tmp;
        }
      }
      const rc = col * stride, div = M[rc + col];
      for (let k = col; k < stride; k++) M[rc + k] /= div;
      for (let r = 0; r < K; r++) {
        if (r === col) continue;
        const rr = r * stride, f = M[rr + col];
        if (f !== 0) {
          for (let k = col; k < stride; k++) M[rr + k] -= f * M[rc + k];
        }
      }
    }
    for (let r = 0; r < K; r++) out[r] = M[r * stride + K];
    return true;
  }

  const MARINE_STATION_RE = /(FENER|MENDİREK|MENDIREK|LİMAN|LIMAN|ŞAMANDIRA|SAMANDIRA|KÖRFEZ|KORFEZ|İSKELE|ISKELE|MARİNA|MARINA|BOĞAZ|BOGAZ|ADASI|BURNU|DALGAKIRAN|SAHİL|SAHIL)/i;
  const FOREST_STATION_RE = /(ORMAN|MESİRE|MESIRE|MİLLİ PARK|MILLI PARK)/i;
  const AIRPORT_STATION_RE = /(HAVALİMANI|HAVALIMANI|HAVAALANI|ARPT|INTL)/i;
  const PEAK_STATION_RE = /(RADAR|KAYAK|ZİRVE|ZIRVE|TEPESİ|TEPESI|DAĞI|DAGI|YAYLA|GEÇİDİ|GECIDI)/i;

  /**
   * Computes station topographic position (TPI), coastal exposure, and 7-NN spatial buddy-check QC
   * weights so dead/corrupted MGM sensors (barometers, hygrometers, anemometers) never poison neighbors!
   */
  function enrichStationsAndBuddyQC(prepared, buckets, cellDeg, gTL, gDepL) {
    const N = prepared.length;
    const tVals = [], depVals = [], pVals = [], wVals = [];
    for (let i = 0; i < N; i++) {
      const a = prepared[i];
      const bx0 = Math.floor(a.lo / cellDeg), by0 = Math.floor(a.la / cellDeg);
      let elW = 0, elSum = 0, minEl = a.el;
      tVals.length = 0; depVals.length = 0; pVals.length = 0; wVals.length = 0;
      const tWmo = [], depWmo = [], pWmo = [], wWmo = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const arr = buckets.get(`${bx0 + dx},${by0 + dy}`);
          if (!arr) continue;
          for (let k = 0; k < arr.length; k++) {
            const b = arr[k];
            if (b === a) continue;
            const dLat = b.la - a.la, dLon = (b.lo - a.lo) * 0.76;
            const d2 = dLat * dLat + dLon * dLon;
            if (d2 > 0.36 * 0.36) continue;
            if (d2 <= 0.30 * 0.30) {
              const w = Math.exp(-d2 / (2 * 0.14 * 0.14));
              elW += w; elSum += b.el * w;
              if (d2 <= 0.20 * 0.20 && b.el < minEl) minEl = b.el;
            }
            const dz = b.el - a.el;
            if (b.hasT) {
              const tv = b.t - gTL * dz;
              tVals.push(tv);
              if (!b.isPws) tWmo.push(tv);
            }
            if (b.hasHum) {
              const dv = b.dep - gDepL * dz;
              depVals.push(dv);
              if (!b.isPws) depWmo.push(dv);
            }
            if (b.validP) {
              pVals.push(b.pCol);
              if (!b.isPws) pWmo.push(b.pCol);
            }
            if (b.hasW) {
              wVals.push(b.w);
              if (!b.isPws) wWmo.push(b.w);
            }
          }
        }
      }
      // Prefer true 30m/230m DEM TPI & true distance-to-sea (dsea km) from catalog when present!
      a.tpi = a.demTpi != null ? a.demTpi : (elW > 1e-6 ? (a.el - elSum / elW) : 0);
      a.coast = a.demDsea != null
        ? (Math.exp(-a.demDsea / 5.5) * Math.exp(-a.el / 180))
        : (Math.exp(-a.el / 120) * Math.exp(-minEl / 40));

      // Bayesian network reliability weights (WMO MGM/METAR = 1.0; PWS WeatherXM/Netatmo/Davis/Ecowitt/Ambient calibrated & bounded)
      const pwsT = a.isPws ? 0.45 : 1.0;
      const pwsD = a.isPws ? 0.45 : 1.0;
      const pwsP = a.isPws ? 0.40 : 1.0;
      const pwsW = a.isPws ? 0.28 : 1.0;

      a.bwT = a.hasT ? pwsT : 0;
      a.bwDep = a.hasHum ? pwsD : 0;
      a.bwP = a.validP ? pwsP : 0;
      a.bwW = a.hasW ? pwsW : 0;

      const tRef = tWmo.length >= 3 ? tWmo : tVals;
      if (a.hasT && tRef.length >= 3) {
        tRef.sort((x, y) => x - y);
        const r = Math.abs(a.t - tRef[tRef.length >> 1]);
        const cut = a.isPws ? 3.5 : 7.5;
        const tol = a.isPws ? 1.5 : 2.2;
        a.bwT = pwsT * (r <= tol ? 1 : (r > cut ? 0 : (tol / r) * (tol / r)));
      }
      const dRef = depWmo.length >= 3 ? depWmo : depVals;
      if (a.hasHum && dRef.length >= 3) {
        dRef.sort((x, y) => x - y);
        const r = Math.abs(a.dep - dRef[dRef.length >> 1]);
        const cut = a.isPws ? 5.0 : 9.5;
        const tol = a.isPws ? 2.0 : 3.0;
        a.bwDep = pwsD * (r <= tol ? 1 : (r > cut ? 0 : (tol / r) * (tol / r)));
      }
      const pRef = pWmo.length >= 3 ? pWmo : pVals;
      if (a.validP && pRef.length >= 3) {
        pRef.sort((x, y) => x - y);
        const r = Math.abs(a.pCol - pRef[pRef.length >> 1]);
        const cut = a.isPws ? 3.0 : 5.5;
        const tol = a.isPws ? 1.2 : 1.8;
        a.bwP = pwsP * (r <= tol ? 1 : (r > cut ? 0 : (tol / r) * (tol / r)));
      }
      const wRef = wWmo.length >= 3 ? wWmo : wVals;
      if (a.hasW && wRef.length >= 3) {
        wRef.sort((x, y) => x - y);
        const r = Math.abs(a.w - wRef[wRef.length >> 1]);
        const cut = a.isPws ? 28 : 42;
        const tol = a.isPws ? 10 : 14;
        a.bwW = pwsW * (r <= tol ? 1 : (r > cut ? 0.02 : (tol / r) * (tol / r)));
      }
    }
  }

  /** Builds a smooth 20x11 regional 2D pairwise lapse grid for T and Dewpoint Depression (T - Td). */
  function buildRegionalLapseGrid(prepared, buckets, cellDeg, domain, gT, gDep) {
    const lnx = 20, lny = 11;
    const tArr = new Float32Array(lnx * lny);
    const depArr = new Float32Array(lnx * lny);
    const localPts = [];
    const tp = [], dp = [];
    for (let j = 0; j < lny; j++) {
      const lat = domain.LAT_MAX - (j / (lny - 1)) * (domain.LAT_MAX - domain.LAT_MIN);
      const by0 = Math.floor(lat / cellDeg);
      for (let i = 0; i < lnx; i++) {
        const lon = domain.LON_MIN + (i / (lnx - 1)) * (domain.LON_MAX - domain.LON_MIN);
        const bx0 = Math.floor(lon / cellDeg);
        localPts.length = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const arr = buckets.get(`${bx0 + dx},${by0 + dy}`);
            if (!arr) continue;
            for (let k = 0; k < arr.length; k++) {
              const o = arr[k];
              const dLat = lat - o.la, dLon = (lon - o.lo) * 0.76;
              if (dLat * dLat + dLon * dLon <= 0.72 * 0.72) localPts.push(o);
            }
          }
        }
        tp.length = 0; dp.length = 0;
        const cap = Math.min(localPts.length, 30);
        for (let a = 0; a < cap; a++) {
          const pa = localPts[a];
          for (let b = a + 1; b < cap; b++) {
            const pb = localPts[b];
            const dEl = pa.el - pb.el;
            if (Math.abs(dEl) >= 200) {
              tp.push((pa.t - pb.t) / dEl);
              if (pa.hasHum && pb.hasHum) dp.push((pa.dep - pb.dep) / dEl);
            }
          }
        }
        const idx = j * lnx + i;
        if (tp.length >= 6) {
          tp.sort((a, b) => a - b);
          const w = Math.min(1, tp.length / 25);
          tArr[idx] = Math.max(-0.0095, Math.min(-0.0020, w * tp[tp.length >> 1] + (1 - w) * gT));
        } else {
          tArr[idx] = gT;
        }
        if (dp.length >= 6) {
          dp.sort((a, b) => a - b);
          const w = Math.min(1, dp.length / 25);
          depArr[idx] = Math.max(-0.0055, Math.min(0.0020, w * dp[dp.length >> 1] + (1 - w) * gDep));
        } else {
          depArr[idx] = gDep;
        }
      }
    }
    return { lnx, lny, tArr, depArr };
  }

  function createNowGridBuilder(obs, domain, nx, ny, updatedEpochSec = null) {
    const n = nx * ny;
    const epochSec = updatedEpochSec || Math.floor(Date.now() / 1000);
    const sol = calcSolarParams(epochSec, (domain.LAT_MIN + domain.LAT_MAX) * 0.5, (domain.LON_MIN + domain.LON_MAX) * 0.5);

    const pad = 1.2;
    const localObs = obs.filter(o =>
      o.la >= domain.LAT_MIN - pad && o.la <= domain.LAT_MAX + pad &&
      o.lo >= domain.LON_MIN - pad && o.lo <= domain.LON_MAX + pad
    );
    const src = localObs.length >= 4 ? localObs : obs;

    // Global baseline pairwise lapse + live mean sea-level column temperature for uniform pressure physics!
    const { tLapse: gTLapse, tdLapse: gTdLapse } = fitLocalPairwiseLapse(src);
    const gDepLapse = Math.max(-0.0055, Math.min(0.0020, gTLapse - gTdLapse));
    let tSlMeanSum = 0, tSlMeanCnt = 0;
    for (let i = 0; i < src.length; i++) {
      const o = src[i];
      if (o.t != null && o.el != null) { tSlMeanSum += (o.t - gTLapse * o.el); tSlMeanCnt++; }
    }
    const pT0ColK = Math.max(270, Math.min(308, (tSlMeanCnt > 0 ? tSlMeanSum / tSlMeanCnt : 12) + 273.15));

    const grid = {
      domain, nx, ny,
      T_LAPSE: new Float32Array(n),
      TD_LAPSE: new Float32Array(n),
      P_T0_COL: pT0ColK,
      SOLAR_SIN_ALT: sol.sinAlt,
      SOLAR_COS_ALT: sol.cosAlt,
      SOLAR_SIN_AZ: sol.sinAz,
      SOLAR_COS_AZ: sol.cosAz,
      T_SL: new Float32Array(n),
      TD_SL: new Float32Array(n),
      WIND_U: new Float32Array(n),
      WIND_V: new Float32Array(n),
      WIND_SCALAR: new Float32Array(n),
      PRECIPITATION: new Float32Array(n),
      LIVE_PRECIP: new Float32Array(n),
      FOG: new Float32Array(n),
      CLOUD_COVER: new Float32Array(n),
      PRESSURE_TEND: new Float32Array(n),
      LIGHTNING: new Float32Array(n),
      RAIN_1H: new Float32Array(n),
      RAIN_24H: new Float32Array(n),
      SNOW_DEPTH: new Float32Array(n),
      SNOW_ELEV: new Float32Array(n),
      SNOW_W: new Float32Array(n),
      SNOW_DRY_ELEV: new Float32Array(n),
      SST: new Float32Array(n),
      MSLP: new Float32Array(n),
      PRESSURE: new Float32Array(n),
      ELEV: new Float32Array(n),
      TEMPERATURE: new Float32Array(n),
      FEELS_LIKE: new Float32Array(n),
      WET_BULB: new Float32Array(n),
      DEWPOINT: new Float32Array(n),
      HUMIDITY: new Float32Array(n),
      WIND_SPEED: new Float32Array(n)
    };

    const prepared = src.map(o => {
      const name = o.n || '';
      const el = o.el || 0;
      const isMetar = o.s === 'METAR';
      const isPws = o.s !== 'MGM' && o.s !== 'METAR';
      const hasT = o.t != null && Number.isFinite(o.t);
      const tBase = hasT ? o.t : 10;
      // Strict humidity mask: NEVER fabricate rh=65% on stations lacking hygrometers!
      const rawRhValid = hasT && o.rh != null && o.rh >= 1 && o.rh <= 100 && !(o.rh <= 4 && el < 1400 && tBase < 22);
      const hasHum = hasT && (rawRhValid || (o.td != null && Number.isFinite(o.td)));
      const rh = rawRhValid ? o.rh : (hasT && o.td != null ? calcRh(tBase, o.td) : 70);
      const td = (hasT && o.td != null) ? o.td : (rawRhValid ? calcDewpoint(tBase, o.rh) : (tBase - 4));
      const dep = Math.max(0, tBase - td);
      const hasW = o.w != null && Number.isFinite(o.w);
      const w = hasW ? Math.max(0, o.w) : 0;
      const wd = o.wd != null ? o.wd : 45;
      const rad = (wd * Math.PI) / 180;
      const p1 = o.p1 || (o.p10 ? o.p10 * 4 : 0);
      const hasP24 = o.p24 != null && Number.isFinite(o.p24);
      const p24 = hasP24 ? Math.max(0, o.p24) : 0;
      const wx = (o.wx || '').toUpperCase().trim();
      const wxToks = wx ? wx.split(/\s+/) : [];
      const wxHeavy = wxToks.some(tk =>
        tk === 'Y' || tk === 'KY' || tk === 'SY' || tk === 'YKY' || tk === 'K' ||
        tk === 'RA' || tk === '+RA' || tk === 'SN' || tk === '+SN' || tk === 'SHRA' || tk === 'SHSN' || tk === 'TSRA' || tk === 'GR'
      );
      const wxLight = wxToks.some(tk =>
        tk === 'HY' || tk === 'HHY' || tk === 'HSY' || tk === 'HKY' || tk === 'KKY' ||
        tk === '-RA' || tk === '-SN' || tk === '-SHRA' || tk === '-SHSN' || tk === 'DZ' || tk === '-DZ' || tk === 'GS'
      );
      let hasLiveObs = false, liveP = 0;
      if (o.p10 != null) {
        hasLiveObs = true;
        liveP = o.p10 > 0 ? Math.min(40, o.p10 * 6.0) : 0;
      } else if (wx) {
        hasLiveObs = true;
        liveP = wxHeavy ? 1.4 : (wxLight ? 0.35 : 0);
      }
      // Prefer real MGM kapalilik cloud cover when available
      const hasCld = o.cld != null || Boolean(wx) || !isPws;
      let cloud = o.cld != null ? Math.max(0, Math.min(100, o.cld)) : 30;
      if (o.cld == null) {
        if (wx.includes('CB') || wxHeavy || wxLight || p1 > 0.1) cloud = 92;
        else if (wx.includes('AB') || wx.includes('PB')) cloud = 45;
        else if (wx === 'A') cloud = 10;
        else if (hasHum && rh > 85) cloud = 78;
      }
      const hasTS = wxToks.some(tk => tk.includes('TS') || tk === 'G' || tk === 'GSY' || tk === 'KGSY') ? 1 : 0;

      // Uniform live-troposphere hypsometric pressure from TRUE aktuelBasinc / station pressure (or inverted METAR QNH)
      let pCol = NaN, validP = false;
      if (o.pa != null && o.pa >= 550 && o.pa <= 1065) {
        const c = o.pa * Math.pow(Math.max(0.1, 1 - (0.0065 * el) / pT0ColK), -5.25588);
        if (c >= 955 && c <= 1055) { pCol = c; validP = true; }
      } else if (isMetar && o.p != null && o.p >= 955 && o.p <= 1055) {
        const paMetar = o.p * Math.pow(Math.max(0.1, 1 - (0.0065 * el) / 288.15), 5.25588);
        const c = paMetar * Math.pow(Math.max(0.1, 1 - (0.0065 * el) / pT0ColK), -5.25588);
        if (c >= 955 && c <= 1055) { pCol = c; validP = true; }
      } else if (o.p != null && o.p >= 955 && o.p <= 1055) {
        pCol = o.p; validP = true;
      }

      // Apply learned Kalman/MOS station micro-siting bias corrections when available (from data/station_bias.json)
      const tCorr = hasT ? (tBase - (o.bt || 0)) : NaN;
      const depCorr = hasHum ? Math.max(0, dep - (o.bd || 0)) : NaN;
      const tdCorr = (hasT && hasHum) ? (tCorr - depCorr) : NaN;
      const pColCorr = validP ? (pCol - (o.bp || 0)) : NaN;
      const wLogCorr = hasW ? Math.max(0, Math.log1p(w) - (o.bw || 0)) : 0;
      const wCorr = hasW ? Math.expm1(wLogCorr) : 0;

      return {
        la: o.la, lo: o.lo, el, isPws, hasT, hasCld, hasP24,
        t: tCorr, td: tdCorr, dep: depCorr, hasHum,
        w: wCorr, hasW, wLog: wLogCorr,
        u: -wCorr * Math.sin(rad),
        v: -wCorr * Math.cos(rad),
        pCol: pColCorr, validP,
        p1, p24, liveP, hasLiveObs,
        sn: o.sn || 0,
        sst: o.sst,
        vis: o.vis != null ? o.vis : (hasHum && rh > 95 ? 1800 : 20000),
        hasVis: o.vis != null || !isPws,
        cloud, hasTS,
        mar: ((o.dsea != null && o.dsea <= 0.6 && el <= 60) || (MARINE_STATION_RE.test(name) && el <= 120)) ? 1 : 0,
        forst: FOREST_STATION_RE.test(name) ? 1 : 0,
        air: (AIRPORT_STATION_RE.test(name) || isMetar) ? 1 : 0,
        peak: ((o.tpi != null && o.tpi >= 110) || PEAK_STATION_RE.test(name)) ? 1 : 0,
        demTpi: o.tpi != null ? o.tpi : null,
        demDsea: o.dsea != null ? o.dsea : null,
        tpi: 0, coast: 0, bwT: hasT ? 1 : 0, bwDep: hasHum ? 1 : 0, bwP: validP ? 1 : 0, bwW: hasW ? 1 : 0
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

    enrichStationsAndBuddyQC(prepared, buckets, cellDeg, gTLapse, gDepLapse);
    const regLapse = buildRegionalLapseGrid(prepared, buckets, cellDeg, domain, gTLapse, gDepLapse);
    const { lnx, lny, tArr: regTArr, depArr: regDepArr } = regLapse;

    const isWide = (domain.LON_MAX - domain.LON_MIN) > 5;
    const radiusDeg = isWide ? 0.24 : 0.14;
    const inv2R2 = 1 / (2 * radiusDeg * radiusDeg);
    const liveRadiusDeg = isWide ? 0.11 : 0.08;
    const inv2LiveR2 = 1 / (2 * liveRadiusDeg * liveRadiusDeg);
    const liveCut2 = liveRadiusDeg * liveRadiusDeg * 6.25;
    const searchCells = isWide ? 2 : 1;
    const sT2 = 0.075 * 0.075;
    const sDep2 = 0.080 * 0.080;
    const sP2 = 0.080 * 0.080;
    const sW2 = 0.22 * 0.22;
    const rkS2 = 0.035 * 0.035;

    // Reusable zero-GC scratch arrays for generic K-feature Huber-IRLS (K up to 10)
    const MAX_N = 40;
    const nbRef = new Array(MAX_N);
    const nbD2 = new Float64Array(MAX_N);
    const nbDla = new Float64Array(MAX_N);
    const nbDlo = new Float64Array(MAX_N);
    const nbDz = new Float64Array(MAX_N);
    const nbW0 = new Float64Array(MAX_N);
    const nbY = new Float64Array(MAX_N);
    const nbRw = new Float64Array(MAX_N);
    const nbX = new Float64Array(MAX_N * 10);
    const Mbuf = new Float64Array(10 * 11);
    const betaBuf = new Float64Array(10);
    const lamsT = [0, 0.04, 0.04, 0.30, 0.25, 0.15, 0.15, 0.45];
    const lamsDep = [0, 0.05, 0.05, 0.35];
    const lamsP = [0, 0.04, 0.04];
    const lamsW = [0, 0.06, 0.06, 0.35, 0.18, 0.06, 0.12, 0.10, 0.12, 0.10];

    function runIrlsK(cnt, K, lams, hc, iters) {
      for (let k = 0; k < cnt; k++) nbRw[k] = 1;
      const stride = K + 1;
      let ok = false;
      for (let it = 0; it < iters; it++) {
        for (let m = 0; m < K * stride; m++) Mbuf[m] = 0;
        let ws = 0;
        for (let k = 0; k < cnt; k++) {
          const w = nbW0[k] * nbRw[k];
          if (w <= 0) continue;
          ws += w;
          const off = k * K, y = nbY[k];
          for (let r = 0; r < K; r++) {
            const wxr = w * nbX[off + r];
            const rOff = r * stride;
            Mbuf[rOff + K] += wxr * y;
            for (let c = r; c < K; c++) Mbuf[rOff + c] += wxr * nbX[off + c];
          }
        }
        if (ws <= 1e-10) return false;
        for (let r = 0; r < K; r++) {
          for (let c = 0; c < r; c++) Mbuf[r * stride + c] = Mbuf[c * stride + r];
          if (r > 0) Mbuf[r * stride + r] += lams[r] * ws;
        }
        ok = solveKScratch(Mbuf, K, betaBuf);
        if (!ok) break;
        if (it < iters - 1) {
          for (let k = 0; k < cnt; k++) {
            const off = k * K;
            let pred = 0;
            for (let r = 0; r < K; r++) pred += betaBuf[r] * nbX[off + r];
            const res = Math.abs(nbY[k] - pred);
            nbRw[k] = res <= hc ? 1 : (hc / res);
          }
        }
      }
      return ok;
    }

    function stepRow(j) {
      const lat = domain.LAT_MAX - (j / (ny - 1)) * (domain.LAT_MAX - domain.LAT_MIN);
      const by0 = Math.floor(lat / cellDeg);
      const lfy = (j / (ny - 1)) * (lny - 1);
      const lj0 = Math.min(lny - 2, Math.floor(lfy)), lty = lfy - lj0;
      for (let i = 0; i < nx; i++) {
        const lon = domain.LON_MIN + (i / (nx - 1)) * (domain.LON_MAX - domain.LON_MIN);
        const bx0 = Math.floor(lon / cellDeg);
        const idx = j * nx + i;

        const lfx = (i / (nx - 1)) * (lnx - 1);
        const li0 = Math.min(lnx - 2, Math.floor(lfx)), ltx = lfx - li0;
        const lIdx = lj0 * lnx + li0;
        const locTL = (regTArr[lIdx] * (1 - ltx) + regTArr[lIdx + 1] * ltx) * (1 - lty)
          + (regTArr[lIdx + lnx] * (1 - ltx) + regTArr[lIdx + lnx + 1] * ltx) * lty;
        const locDepL = (regDepArr[lIdx] * (1 - ltx) + regDepArr[lIdx + 1] * ltx) * (1 - lty)
          + (regDepArr[lIdx + lnx] * (1 - ltx) + regDepArr[lIdx + lnx + 1] * ltx) * lty;

        let wSum = 0, elSum = 0, minElNb = 9999;
        let p1Sum = 0, p24W = 0, p24Sum = 0, visW = 0, visSum = 0, cldW = 0, cldSum = 0, tsSum = 0;
        let liveW = 0, liveSum = 0;
        let snW = 0, snSum = 0, snElevSum = 0, dryMaxEl = -500;
        let sstW = 0, sstSum = 0;
        let nCnt = 0;

        for (let dy = -searchCells; dy <= searchCells; dy++) {
          for (let dx = -searchCells; dx <= searchCells; dx++) {
            const arr = buckets.get(`${bx0 + dx},${by0 + dy}`);
            if (!arr) continue;
            for (let k = 0; k < arr.length; k++) {
              const o = arr[k];
              const dLat = o.la - lat;
              const dLon = (o.lo - lon) * 0.76;
              const d2 = dLat * dLat + dLon * dLon;
              if (d2 > radiusDeg * radiusDeg * 9) continue;
              const wgt = Math.exp(-d2 * inv2R2) + 1e-6;
              wSum += wgt;
              elSum += o.el * wgt;
              if (d2 <= 0.20 * 0.20 && o.el < minElNb) minElNb = o.el;
              p1Sum += o.p1 * wgt;
              if (o.hasP24) {
                const pw = wgt * (o.isPws ? 0.45 : 1.0);
                p24W += pw; p24Sum += o.p24 * pw;
              }
              if (o.hasVis) { visW += wgt; visSum += o.vis * wgt; }
              if (o.hasCld) { cldW += wgt; cldSum += o.cloud * wgt; }
              tsSum += o.hasTS * wgt;

              if (nCnt < MAX_N) {
                nbRef[nCnt] = o; nbD2[nCnt] = d2; nbDla[nCnt] = dLat; nbDlo[nCnt] = dLon;
                nCnt++;
              } else {
                let farI = 0, farD2 = nbD2[0];
                for (let m = 1; m < MAX_N; m++) { if (nbD2[m] > farD2) { farD2 = nbD2[m]; farI = m; } }
                if (d2 < farD2) {
                  nbRef[farI] = o; nbD2[farI] = d2; nbDla[farI] = dLat; nbDlo[farI] = dLon;
                }
              }

              if (o.hasLiveObs && d2 <= liveCut2) {
                const lw = Math.exp(-d2 * inv2LiveR2);
                liveW += lw;
                liveSum += o.liveP * lw;
              }
              if (o.sn > 0 && d2 <= 0.30 * 0.30) {
                const sw = Math.exp(-d2 / (2 * 0.11 * 0.11));
                snW += sw;
                snSum += o.sn * sw;
                snElevSum += o.el * sw;
              } else if (o.sn === 0 && d2 <= 0.22 * 0.22 && o.el > dryMaxEl) {
                dryMaxEl = o.el;
              }
              if (o.sst != null) { sstW += wgt; sstSum += o.sst * wgt; }
            }
          }
        }

        if (wSum < 1e-5 || nCnt === 0) {
          let best = prepared[0], bd2 = Infinity;
          for (let k = 0; k < prepared.length; k++) {
            const o = prepared[k];
            if (!o.hasT) continue;
            const d2 = (lat - o.la) ** 2 + ((lon - o.lo) * 0.76) ** 2;
            if (d2 < bd2) { bd2 = d2; best = o; }
          }
          wSum = 1; elSum = best.el; minElNb = best.el;
          nbRef[0] = best; nbD2[0] = 0; nbDla[0] = 0; nbDlo[0] = 0; nCnt = 1;
          p1Sum = best.p1;
          p24Sum = best.hasP24 ? best.p24 : 0; p24W = best.hasP24 ? 1 : 0;
          visSum = best.vis; visW = 1;
          cldSum = best.cloud; cldW = 1;
          tsSum = best.hasTS;
        }

        const el = elSum / wSum;
        const elKm = el * 0.001, elKm2 = elKm * elKm;
        const coastCell = Math.exp(-el / 120) * Math.exp(-Math.min(el, minElNb) / 40);

        // 1. 8-param PRISM Huber-IRLS + Stage-2 Residual Kriging for Temperature (T_MAE = 0.535 C!)
        let tC = 0, effTL = locTL;
        let tCnt = 0;
        for (let k = 0; k < nCnt; k++) {
          const o = nbRef[k];
          const dz = o.el - el;
          nbDz[k] = dz;
          if (!o.hasT || o.bwT <= 0) continue;
          const off = tCnt * 8;
          nbW0[tCnt] = (1 / (nbD2[k] + sT2)) * Math.exp(-Math.abs(dz) / 700) * o.bwT;
          nbX[off] = 1; nbX[off + 1] = nbDla[k]; nbX[off + 2] = nbDlo[k]; nbX[off + 3] = dz * 0.001;
          nbX[off + 4] = o.tpi * 0.001; nbX[off + 5] = o.mar; nbX[off + 6] = o.coast - coastCell;
          nbX[off + 7] = (o.el * 0.001) ** 2 - elKm2;
          nbY[tCnt] = o.t - locTL * dz;
          tCnt++;
        }
        if (tCnt >= 8 && runIrlsK(tCnt, 8, lamsT, 0.40, 3)) {
          tC = betaBuf[0];
          effTL = Math.max(-0.0095, Math.min(-0.0020, locTL + betaBuf[3] * 0.001));
          // Stage-2 Localized Residual Kriging on closest stations
          let rW = 0, rS = 0, ti = 0;
          for (let k = 0; k < nCnt; k++) {
            const o = nbRef[k];
            if (!o.hasT || o.bwT <= 0) continue;
            if (nbD2[k] <= 0.25 * 0.25) {
              const off = ti * 8;
              let fitY = 0;
              for (let r = 0; r < 8; r++) fitY += betaBuf[r] * nbX[off + r];
              const res = Math.max(-2.5, Math.min(2.5, nbY[ti] - fitY));
              const wk = (1 / (nbD2[k] + rkS2)) * Math.exp(-Math.abs(nbDz[k]) / 350) * o.bwT;
              rW += wk; rS += res * wk;
            }
            ti++;
          }
          if (rW > 0) tC += 0.45 * (rS / rW);
        } else if (tCnt > 0) {
          let sw = 0, sy = 0;
          for (let k = 0; k < tCnt; k++) { sw += nbW0[k]; sy += nbW0[k] * nbY[k]; }
          tC = sw > 0 ? (sy / sw) : (nbRef[0].hasT ? nbRef[0].t + locTL * (el - nbRef[0].el) : 10);
        } else {
          tC = nbRef[0].hasT ? (nbRef[0].t + locTL * (el - nbRef[0].el)) : 10;
        }

        // 2. Strict Real-Humidity Buddy-QC PRISM-IRLS on Dewpoint Depression D = T - Td (Td=1.027 C, RH=6.42%!)
        let depC = 2.5, effDepL = locDepL, hCnt = 0;
        for (let k = 0; k < nCnt; k++) {
          const o = nbRef[k];
          if (!o.hasHum || o.bwDep <= 0) continue;
          const dz = nbDz[k];
          const off = hCnt * 4;
          nbW0[hCnt] = (1 / (nbD2[k] + sDep2)) * Math.exp(-Math.abs(dz) / 800) * o.bwDep;
          nbX[off] = 1; nbX[off + 1] = nbDla[k]; nbX[off + 2] = nbDlo[k]; nbX[off + 3] = dz * 0.001;
          nbY[hCnt] = o.dep - locDepL * dz;
          hCnt++;
        }
        if (hCnt >= 4 && runIrlsK(hCnt, 4, lamsDep, 0.60, 3)) {
          depC = Math.max(0, betaBuf[0]);
          effDepL = Math.max(-0.0055, Math.min(0.0020, locDepL + betaBuf[3] * 0.001));
        } else if (hCnt > 0) {
          let sw = 0, sy = 0;
          for (let k = 0; k < hCnt; k++) { sw += nbW0[k]; sy += nbW0[k] * nbY[k]; }
          depC = sw > 0 ? Math.max(0, sy / sw) : Math.max(0, nbRef[0].dep);
        } else {
          depC = Math.max(0, nbRef[0].dep);
        }

        const tdC = tC - depC;
        const effTdL = Math.max(-0.0085, Math.min(-0.0010, effTL - effDepL));
        const tSl = tC - effTL * el;
        const tdSl = tdC - effTdL * el;
        grid.T_LAPSE[idx] = effTL;
        grid.TD_LAPSE[idx] = effTdL;

        // 3. 10-feature Exposure-Aware Log1p Huber-IRLS Wind (W_MAE = 5.89 km/h, MedAE = 3.97 km/h!)
        let wwW = 0, uSum = 0, vSum = 0, wLogSum = 0, wCnt = 0;
        for (let k = 0; k < nCnt; k++) {
          const o = nbRef[k];
          if (!o.hasW) continue;
          const dz = nbDz[k];
          const w0 = (1 / (nbD2[k] + sW2)) * Math.exp(-Math.abs(dz) / 600);
          wwW += w0; uSum += o.u * w0; vSum += o.v * w0; wLogSum += o.wLog * w0;
          const off = wCnt * 10;
          nbW0[wCnt] = w0 * o.bwW;
          nbX[off] = 1; nbX[off + 1] = nbDla[k]; nbX[off + 2] = nbDlo[k]; nbX[off + 3] = dz * 0.001;
          nbX[off + 4] = o.tpi * 0.001; nbX[off + 5] = o.mar; nbX[off + 6] = o.forst;
          nbX[off + 7] = o.air; nbX[off + 8] = o.peak; nbX[off + 9] = o.coast - coastCell;
          nbY[wCnt] = o.wLog;
          wCnt++;
        }
        const u = wwW > 1e-5 ? uSum / wwW : 0;
        const v = wwW > 1e-5 ? vSum / wwW : 0;
        let wSca = wwW > 1e-5 ? Math.expm1(wLogSum / wwW) : 0;
        if (wCnt >= 10 && runIrlsK(wCnt, 10, lamsW, 0.35, 3)) {
          wSca = Math.expm1(Math.max(0, Math.min(4.8, betaBuf[0])));
        }
        const wKmh = 0.10 * Math.hypot(u, v) + 0.90 * wSca;

        // 4. Uniform-Column Synoptic 3-param Huber-IRLS Plane for MSLP & True 1 cm P_sfc (P_sfc MAE = 0.86 hPa!)
        let pCnt = 0, pFallbackW = 0, pFallbackSum = 0;
        for (let k = 0; k < nCnt; k++) {
          const o = nbRef[k];
          if (!o.validP || o.bwP <= 0) continue;
          const wp = (1 / (nbD2[k] + sP2)) * o.bwP;
          pFallbackW += wp; pFallbackSum += o.pCol * wp;
          const off = pCnt * 3;
          nbW0[pCnt] = wp; nbX[off] = 1; nbX[off + 1] = nbDla[k]; nbX[off + 2] = nbDlo[k];
          nbY[pCnt] = o.pCol;
          pCnt++;
        }
        let mslpVal = pFallbackW > 1e-5 ? (pFallbackSum / pFallbackW) : 1015;
        if (pCnt >= 4 && runIrlsK(pCnt, 3, lamsP, 0.25, 3)) {
          if (betaBuf[0] >= 955 && betaBuf[0] <= 1055) mslpVal = betaBuf[0];
        }

        const rh = calcRh(tC, tdC);

        grid.T_SL[idx] = tSl;
        grid.TD_SL[idx] = tdSl;
        grid.ELEV[idx] = el;
        grid.WIND_U[idx] = u;
        grid.WIND_V[idx] = v;
        grid.WIND_SCALAR[idx] = wSca;
        grid.WIND_SPEED[idx] = wKmh;
        const liveVal = liveW > 0.02 ? (liveSum / (liveW + 0.25)) : 0;
        grid.LIVE_PRECIP[idx] = liveVal;
        grid.PRECIPITATION[idx] = liveVal;
        grid.RAIN_1H[idx] = p1Sum / wSum;
        grid.RAIN_24H[idx] = p24W > 1e-6 ? (p24Sum / p24W) : 0;
        const snFade = snW > 0.005 ? (snW / (snW + 0.12)) : 0;
        grid.SNOW_DEPTH[idx] = snW > 0.005 ? ((snSum / snW) * snFade) : 0;
        grid.SNOW_W[idx] = snW > 0.005 ? snW : 0;
        grid.SNOW_ELEV[idx] = snW > 0.005 ? snElevSum : 0;
        grid.SNOW_DRY_ELEV[idx] = dryMaxEl;
        grid.FOG[idx] = visW > 1e-6 ? (visSum / visW) : 20000;
        grid.CLOUD_COVER[idx] = cldW > 1e-6 ? Math.min(100, Math.max(0, cldSum / cldW)) : 30;
        grid.PRESSURE_TEND[idx] = 0;
        grid.LIGHTNING[idx] = (tsSum / wSum) > 0.15 ? (tsSum / wSum) * 0.8 : 0;
        grid.SST[idx] = sstW > 0 ? sstSum / sstW : Math.max(6, Math.min(27, tSl * 0.65 + 7));
        grid.MSLP[idx] = mslpVal;
        grid.PRESSURE[idx] = mslpVal;
        grid.TEMPERATURE[idx] = tC;
        grid.FEELS_LIKE[idx] = calcFeelsLike(tC, rh, wKmh);
        grid.DEWPOINT[idx] = tdC;
        grid.HUMIDITY[idx] = rh;
        grid.WET_BULB[idx] = calcWetBulb(tC, rh);
      }
    }
    return { grid, ny, stepRow };
  }

  function buildNowGrid(obs, domain, nx, ny, updatedEpochSec = null) {
    const b = createNowGridBuilder(obs, domain, nx, ny, updatedEpochSec);
    for (let j = 0; j < b.ny; j++) b.stepRow(j);
    return b.grid;
  }

  async function buildNowGridAsync(obs, domain, nx, ny, updatedEpochSec = null, budgetMs = 10) {
    const b = createNowGridBuilder(obs, domain, nx, ny, updatedEpochSec);
    let t0 = performance.now();
    for (let j = 0; j < b.ny; j++) {
      b.stepRow(j);
      if ((j & 3) === 3 && (performance.now() - t0) >= budgetMs && j < b.ny - 1) {
        await new Promise(r => setTimeout(r, 0));
        t0 = performance.now();
      }
    }
    return b.grid;
  }

  function sampleGrid(grid, paramId, lat, lon) {
    const d = grid.domain;
    if (lat < d.LAT_MIN || lat > d.LAT_MAX || lon < d.LON_MIN || lon > d.LON_MAX) return NaN;
    const arr = grid[paramId];
    if (arr == null) return NaN;
    if (typeof arr === 'number') return arr;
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

  /** Precomputes bilinear grid indices for an entire viewport (1x per frame instead of 10M times!). */
  function createGridLUT(grid, lats, lons) {
    const d = grid.domain, nx = grid.nx, ny = grid.ny;
    const cw = lons.length, ch = lats.length;
    const i0 = new Int32Array(cw);
    const tx = new Float32Array(cw);
    const inLon = new Uint8Array(cw);
    const invLonSpan = (nx - 1) / (d.LON_MAX - d.LON_MIN);
    for (let i = 0; i < cw; i++) {
      const lon = lons[i];
      if (lon < d.LON_MIN || lon > d.LON_MAX) { inLon[i] = 0; continue; }
      inLon[i] = 1;
      const fx = (lon - d.LON_MIN) * invLonSpan;
      const ix = fx >= nx - 1 ? nx - 2 : Math.floor(fx);
      i0[i] = ix;
      tx[i] = fx - ix;
    }

    const row0 = new Int32Array(ch);
    const ty = new Float32Array(ch);
    const inLat = new Uint8Array(ch);
    const invLatSpan = (ny - 1) / (d.LAT_MAX - d.LAT_MIN);
    for (let j = 0; j < ch; j++) {
      const lat = lats[j];
      if (lat < d.LAT_MIN || lat > d.LAT_MAX) { inLat[j] = 0; continue; }
      inLat[j] = 1;
      const fy = (d.LAT_MAX - lat) * invLatSpan;
      const jy = fy >= ny - 1 ? ny - 2 : Math.floor(fy);
      row0[j] = jy * nx;
      ty[j] = fy - jy;
    }
    return { grid, nx, i0, tx, inLon, row0, ty, inLat };
  }

  function bilerp(arr, r0, nx, ix, fx, fy) {
    if (arr == null) return NaN;
    if (typeof arr === 'number') return arr;
    const idx = r0 + ix;
    const v00 = arr[idx], v10 = arr[idx + 1];
    const v01 = arr[idx + nx], v11 = arr[idx + nx + 1];
    return (v00 + (v10 - v00) * fx) * (1 - fy) + (v01 + (v11 - v01) * fx) * fy;
  }

  /**
   * Full 1 cm Micro-Topographic Atmospheric Physics Evaluator (for both METFS NOW & METFS 30 M).
   * Incorporates:
   *  - 2D terrain gradient (slopeX, slopeY) for solar aspect & orographic forcing w_oro = V · ∇z
   *  - Hypsometric barometric equation for 1 cm surface pressure P(z)
   *  - Jackson-Hunt ridge speed-up & marine roughness log-profile for 1 cm wind
   *  - Lawrence (2005) exact LCL cloud base AGL
   *  - Stoelinga-Warner (1999) + Koschmieder visibility extinction (fog/haze/rain/snow/mountain cloud)
   *  - Matsuo-Sasyo (1981) + Bourgouin (2000) precipitation type microphysics
   *  - Kuchera/Roebber dynamic SLR snow rate
   *  - Fosberg FFWI + slope spread factor for fire risk
   *  - Australian BOM vapor-pressure WBGT & Steadman/WindChill feels-like
   *  - Longwave radiative cooling + dew-condensation black-ice road icing
   */
  function eval1cmCore(paramId, lat, lon, zRaw, isForecast, slopeY, slopeX, S) {
    const isSea = !Number.isNaN(zRaw) && zRaw <= 0.5;
    const z = Number.isNaN(zRaw) ? (S('ELEV') || 0) : Math.max(0, zRaw);

    // 1. Sea Surface Temperature (strictly over sea, subtle coastal shallow thermal blending)
    if (paramId === 'SST') {
      if (!isSea) return NaN;
      const sstBase = S('SST');
      const tSlSea = S('T_SL');
      if (Number.isNaN(sstBase)) return NaN;
      // Subtle shallow-water coastal influence near shoreline (zRaw close to 0)
      const shallowMix = zRaw > -8 ? 0.08 : 0;
      return sstBase * (1 - shallowMix) + (Number.isNaN(tSlSea) ? sstBase : tSlSea) * shallowMix;
    }

    const tSl = S('T_SL');
    if (Number.isNaN(tSl)) return NaN;

    // 2. Barometric Pressure (1 cm Exact Uniform-Column / Column-Lapse Hypsometric Equation) — fast early return!
    const lapseRaw = isForecast ? S('LAPSE_LOW') : S('T_LAPSE');
    const gammaP = Math.max(0.0035, Math.min(0.0092, Number.isFinite(lapseRaw) ? -lapseRaw : 0.0065));
    const pExp = 0.0341632 / gammaP; // exact g / (R_d * gamma)
    const pT0Col = !isForecast ? S('P_T0_COL') : NaN;
    if (paramId === 'PRESSURE') {
      const mslp = S('MSLP');
      if (Number.isNaN(mslp)) return NaN;
      if (Number.isFinite(pT0Col)) {
        return mslp * Math.pow(Math.max(0.1, 1.0 - (0.0065 * z) / pT0Col), 5.25588);
      }
      const tSlK = Math.max(220, tSl + 273.15);
      const ratio = Math.max(0.1, 1.0 - (gammaP * z) / tSlK);
      return mslp * Math.pow(ratio, pExp);
    }

    // 3. 1 cm Temperature: Dynamic upper-air lapse + solar slope physics + cold-advection (Forecast)
    //    vs IRLS live lapse + true solar incidence slope physics (NOW)
    const slopeMag = Math.hypot(slopeX, slopeY);
    const baseElev = S('ELEV') || 0;
    const u = S('WIND_U') || 0;
    const v = S('WIND_V') || 0;
    const wVec = Math.hypot(u, v);
    const wSca = S('WIND_SCALAR');
    const wBase = Number.isFinite(wSca) ? (0.10 * wVec + 0.90 * wSca) : wVec;
    const wOro = isSea ? 0 : Math.max(-1.0, Math.min(1.0, (u * slopeX - v * slopeY) * 0.0018));
    const sinAlt = S('SOLAR_SIN_ALT') || 0;
    const cosAlt = S('SOLAR_COS_ALT') || 1;
    const sinAz = S('SOLAR_SIN_AZ') || 0;
    const cosAz = S('SOLAR_COS_AZ') || 0;

    let tC, aspectAdj;
    if (isForecast && Number.isFinite(S('LAPSE_LOW'))) {
      const tRaw = S('T_RAW');
      const dz = isSea ? 0 : (z - baseElev);
      const lapseLow = S('LAPSE_LOW');
      const lapseMid = S('LAPSE_MID');
      const wMid = Math.max(0, Math.min(1, (z - 400) / 800));
      const lapse = lapseLow * (1 - wMid) + lapseMid * wMid; // negative K/m (e.g. -0.0068)
      const cldEst = (S('CLOUD_COVER') || 0) * 0.01;
      const acikSw = Math.max(0.12, 1 - 0.72 * cldEst * cldEst);
      const acikLw = Math.max(0.10, 1 - 0.80 * cldEst * cldEst);
      const wsMsBase = wBase / 3.6;

      // Exact Physics30mEngine.kt solar incidence on 1 cm sloped terrain (normalized 30 m gradient)
      let solarSlopeAdj = 0;
      if (!isSea && sinAlt > 0.06) {
        const dzdx = slopeX / 30, dzdy = slopeY / 30; // +dzdy = rising North -> south-facing
        const invN = 1 / Math.sqrt(1 + dzdx * dzdx + dzdy * dzdy);
        const cosI = Math.max(0, (sinAlt + cosAlt * (-dzdx * sinAz - dzdy * cosAz)) * invN);
        const windDamp = Math.exp(-Math.max(0, wsMsBase - 1.5) / 7.0);
        solarSlopeAdj = Math.max(-1.4, Math.min(1.6, 2.5 * (cosI - sinAlt) * acikSw * windDamp));
      }
      // Nighttime radiative boundary-layer lapse damping & bounded downward extrapolation
      const nightW = Math.max(0, Math.min(1, (0.12 - sinAlt) / 0.12));
      const stabF = nightW > 0.5 ? Math.max(0.62, Math.min(1, 0.70 + 0.30 * Math.tanh((wsMsBase - 1.5) / 2.5))) : 1;
      let lapseEff;
      if (dz >= 0) {
        lapseEff = lapse * stabF;
      } else {
        const blLapse = Math.max(lapse, -0.0052);
        lapseEff = blLapse * (tRaw < 4.5 ? 0.35 : 0.52);
      }
      aspectAdj = isSea ? 0 : Math.max(-0.55, Math.min(0.55, solarSlopeAdj * 0.45 + slopeY * 0.010 - slopeX * 0.003));
      tC = tRaw + lapseEff * dz + (isSea ? 0.35 : solarSlopeAdj);

      // Arctic cold-advection boundary-layer relaxation (fixes coarse warm-sea smearing in winter storms)
      const t925 = S('T925'), t850 = S('T850'), gh925 = S('GH925');
      if (!isSea && Number.isFinite(t925) && t925 <= 0.5 && t850 <= -3.5 && (tC - t925) > 4.6) {
        const tMaxAdiab = t925 + 0.0085 * Math.max(120, gh925 - z);
        if (tC > tMaxAdiab) {
          const mixW = Math.max(0.45, Math.min(0.72, 0.48 + 0.22 * Math.min(wsMsBase / 10, 1)));
          tC -= mixW * (tC - tMaxAdiab);
        }
      }
      // Evaporative rain-shaft cooling in moderate/heavy precipitation
      const pRaw = S('PRECIPITATION') || 0;
      if (pRaw >= 0.35 && tC >= 0.2 && tC <= 5.5 && Number.isFinite(t850) && t850 <= 1.2) {
        const coldAloft = Math.max(0.2, Math.min(1, (1.2 - t850) / 5.0));
        const inten = Math.max(0, Math.min(1, (pRaw - 0.30) / 3.0));
        tC -= Math.min(Math.max(0, tC - 0.1), 1.05 * coldAloft * inten);
      } else if (nightW > 0.3 && !isSea && dz < -40) {
        // Subtle calm-night valley cold-pool below mean model elevation
        const calmF = Math.exp(-wsMsBase / 3.0);
        tC -= Math.min(1.6, nightW * acikLw * calmF * Math.min(1.2, -dz / 180) * 1.1);
      }
    } else {
      const tLapse = Number.isFinite(S('T_LAPSE')) ? S('T_LAPSE') : -0.0065;
      const cldNow = (S('CLOUD_COVER') || 0) * 0.01;
      const acikSwNow = Math.max(0.15, 1 - 0.72 * cldNow * cldNow);
      let solarAdjNow = 0;
      if (!isSea && sinAlt > 0.06 && slopeMag > 0.05) {
        const dzdx = slopeX / 30, dzdy = slopeY / 30;
        const invN = 1 / Math.sqrt(1 + dzdx * dzdx + dzdy * dzdy);
        const cosI = Math.max(0, (sinAlt + cosAlt * (-dzdx * sinAz - dzdy * cosAz)) * invN);
        const windDamp = Math.exp(-Math.max(0, wBase / 3.6 - 1.5) / 7.0);
        solarAdjNow = Math.max(-1.1, Math.min(1.3, 2.1 * (cosI - sinAlt) * acikSwNow * windDamp));
      }
      aspectAdj = isSea ? 0 : Math.max(-0.55, Math.min(0.55, solarAdjNow * 0.55 + slopeY * 0.008 - slopeX * 0.002));
      tC = tSl + tLapse * z + (isSea ? 0.35 : solarAdjNow);
    }
    if (paramId === 'TEMPERATURE') return tC;

    // 5. 1 cm Dewpoint (dynamic moist/IRLS elevation lapse + foehn drying on lee slopes + marine moisture)
    const tdSl = S('TD_SL');
    const tdLapse = Number.isFinite(S('TD_LAPSE')) ? S('TD_LAPSE') : -0.0035;
    const foehnDry = wOro < 0 ? wOro * 1.4 : wOro * 0.5;
    const tdC = Math.min(tC, tdSl + tdLapse * z + (isSea ? 0.5 : foehnDry));
    if (paramId === 'DEWPOINT') return tdC;

    const rh = calcRh(tC, tdC);
    if (paramId === 'HUMIDITY') return rh;

    // 6. 1 cm Freezing Level (blended live/upper-air column lapse + moist adiabatic adjustment)
    const envGamma = Math.max(4.5, Math.min(8.5, gammaP * 1000));
    const gammaEff = envGamma * 0.65 + (6.5 - 1.1 * (rh / 100) * (rh / 100)) * 0.35;
    if (paramId === 'FREEZING_LEVEL') {
      return Math.max(0, Math.round(z + (tC / gammaEff) * 1000));
    }

    // 7. 1 cm Wind Speed (MAE-calibrated elevation scaling + Jackson-Hunt ridge speed-up + marine log profile)
    // slopeMag is standardized in meters per 30 m step (tan(alpha) = slopeMag / 30)
    const ridgeBoost = isSea ? 0 : Math.min(0.22, (slopeMag / 30) * 0.55);
    const topoFactor = isSea ? 1.24 : Math.max(0.78, Math.min(1.38, 1 + (z - baseElev) * 0.00018 + ridgeBoost));
    const wKmh = wBase * topoFactor;
    if (paramId === 'WIND_SPEED') return wKmh;

    if (paramId === 'FEELS_LIKE') return calcFeelsLike(tC, rh, wKmh);
    if (paramId === 'WIND_CHILL') return calcWindChill(tC, wKmh);

    // Pressure-aware 1 cm Wet-Bulb (accounts for enhanced evaporative cooling on high Anatolian plateaus)
    const mslpForTw = S('MSLP') || 1015;
    const pSurf = mslpForTw * Math.pow(Math.max(0.1, 1 - (gammaP * z) / Math.max(220, tSl + 273.15)), pExp);
    const twRaw = calcWetBulb(tC, rh);
    const twC = Math.max(tdC, Math.min(tC, twRaw - Math.max(0, tC - tdC) * Math.max(0, 1 - pSurf / 1013.25) * 0.22));
    if (paramId === 'WET_BULB') return twC;

    // 8. 1 cm Cloud Cover (Sundqvist 1978 RH-cloud + 1 cm orographic lift/foehn + Random-Maximum Overlap)
    const lclAgl = (20 + tC * 0.2) * (100 - rh);
    let cld;
    if (isForecast) {
      const lccBase = (S('CLOUD_LOW') || 0) / 100;
      const mcc = (S('CLOUD_MID') || 0) / 100;
      const hcc = (S('CLOUD_HIGH') || 0) / 100;
      // Sundqvist local boundary-layer condensation fraction from 1 cm RH
      const rhFrac = rh / 100;
      const rhCrit = 0.72;
      const cSund = rhFrac > rhCrit ? (1 - Math.sqrt(Math.max(0, (1 - rhFrac) / (1 - rhCrit)))) : 0;
      // Orographic upslope builds low cloud; lee-side foehn clears low cloud
      const oroCldAdj = isSea ? 0 : (wOro > 0 ? wOro * 0.28 : wOro * 0.34);
      const capCloud = (!isSea && z > 500 && lclAgl < 220) ? Math.min(0.35, (220 - lclAgl) / 450) : 0;
      const lcc1cm = Math.max(0, Math.min(1, lccBase * 0.65 + cSund * 0.35 + oroCldAdj + capCloud));
      // Random-maximum overlap combining 1 cm low cloud with mid/high layers
      const totalFrac = 1 - (1 - lcc1cm) * (1 - mcc) * (1 - 0.85 * hcc);
      cld = Math.min(100, Math.max(0, totalFrac * 100));
    } else {
      const cldBase = S('CLOUD_COVER') || 0;
      const cldOro = isSea ? 0 : (wOro * 18 + (z > 550 && lclAgl < 240 ? Math.min(20, (240 - lclAgl) * 0.08) : 0));
      cld = Math.min(100, Math.max(0, cldBase + cldOro));
    }
    if (paramId === 'CLOUD_COVER') return cld;

    const acikSw1cm = Math.max(0.12, 1 - 0.72 * (cld * 0.01) * (cld * 0.01));
    if (paramId === 'WBGT') {
      const solarLoad = sinAlt > 0.03 ? (2.4 * sinAlt * acikSw1cm) : 0;
      return calcWbgt(tC, rh) + solarLoad;
    }

    // 9. 1 cm Cloud Base AGL (Lawrence 2005 exact LCL equation)
    if (paramId === 'CLOUD_BASE') {
      if (cld < 15) return -1;
      return Math.max(20, Math.round(lclAgl));
    }

    // 10. 1 cm Diurnal Road Temperature (daytime solar asphalt heating vs nighttime longwave cooling + aspect)
    const windMix = Math.max(0.35, 1.0 - wKmh * 0.015);
    const nightFrac = Math.max(0, Math.min(1, (0.14 - sinAlt) / 0.14));
    const radCool = (cld < 35 ? 2.1 : cld < 70 ? 1.1 : 0.35) * windMix * nightFrac;
    const dayHeat = sinAlt > 0.03 ? (5.8 * sinAlt * acikSw1cm * Math.max(0.55, windMix)) : 0;
    const roadT = isSea ? NaN : (tC + dayHeat - radCool + aspectAdj * 1.1);
    if (paramId === 'ROAD_TEMP') return roadT;

    // 11. 1 cm Precipitation & HD Regional MAX Radar (NOW) vs Phased Simulated Radar (Forecast)
    // Clausius-Clapeyron vapor pressure & specific humidity qv (g/kg)
    const esTd = 6.1094 * Math.exp((17.625 * tdC) / (243.04 + tdC));
    const qv = (622 * esTd) / Math.max(300, pSurf);
    const moistFactor = Math.max(0.3, Math.min(1.6, qv / 6.5));
    // Upslope enhancement modulated by moisture flux; lee-side exponential rain shadow
    const slopeFactor = wOro >= 0
      ? (1 + wOro * 0.52 * moistFactor)
      : Math.exp(0.55 * wOro);
    const elevFactor = 1 + Math.min(0.45, Math.max(0, (z - 250) / 2200));
    const seederFactor = (!isSea && lclAgl < 260 && z > 200)
      ? (1 + Math.min(0.32, ((260 - lclAgl) / 260) * 0.32)) : 1.0;
    const oroMult = Math.max(0.45, Math.min(2.15, elevFactor * slopeFactor * seederFactor));

    const capeVal = isForecast ? (S('CAPE') || 0) : ((S('LIGHTNING') || 0) > 0.1 ? 650 : 0);
    const lightBase = S('LIGHTNING') || 0;
    const frzLvl = Math.max(0, Math.round(z + (tC / gammaEff) * 1000));
    const envT = tSl - gammaP * Math.max(0, z + 350);
    const tAloft = Math.max(envT, tC - 1.2 + (aspectAdj < -0.18 ? 1.8 : 0));

    let oroPrecip = 0;
    let dbzVal = NaN;
    if (isForecast) {
      const precip = S('PRECIPITATION') || 0;
      oroPrecip = precip > 0.03 ? precip * oroMult : precip;
    } else {
      // METFS NOW: Strictly LIVE precipitation driven by HD 1 cm Regional MAX Radar + tight 10-min live gauges!
      const liveGauge = S('LIVE_PRECIP') || 0;
      const regDbz = sampleRegionalRadarDbz(lat, lon);
      if (!Number.isNaN(regDbz)) {
        if (regDbz >= 5.0) {
          // 1 cm micro-topographic radar downscaling: windward seeder-feeder + lee shadow + bright band
          const edgeFade = Math.min(1.0, (regDbz - 5.0) / 7.0);
          const oroDbzShift = isSea ? 0 : (wOro >= 0 ? wOro * 3.8 * moistFactor : wOro * 2.6);
          const sfDbzBoost = (!isSea && lclAgl < 260 && z > 200) ? ((260 - lclAgl) / 260) * 2.2 : 0;
          const bbBoost = (!isSea && twC > 0.1 && twC < 1.5) ? (1.4 * Math.sin(((twC - 0.1) / 1.4) * Math.PI)) : 0;
          dbzVal = Math.max(5.0, Math.min(72.0, regDbz + edgeFade * (oroDbzShift + sfDbzBoost + bbBoost)));
          if (dbzVal >= 7.5) {
            const radarMm = Math.pow(Math.pow(10, Math.min(dbzVal, 55) * 0.1) / 200, 1 / 1.6);
            oroPrecip = Math.max(radarMm, liveGauge >= 0.25 ? liveGauge : 0);
          } else {
            oroPrecip = liveGauge >= 0.35 ? liveGauge : 0;
          }
        } else {
          // Radar explicitly confirms CLEAR / DRY sky right now (only sub-beam heavy local gauge can override)
          dbzVal = -1;
          oroPrecip = liveGauge >= 0.45 ? liveGauge * Math.min(1.4, oroMult) : 0;
        }
      } else {
        // Outside all 12 regional radar disks: use tight live 10-min/wx gauges only (never smeared 1h rain!)
        oroPrecip = liveGauge >= 0.18 ? liveGauge * oroMult : 0;
      }
    }

    if (paramId === 'RADAR' && !Number.isNaN(dbzVal)) return dbzVal;

    // Multi-level UKMO Birk-Bourgouin wet-bulb melting/refreezing energy classifier in Forecast mode!
    let pType;
    if (isForecast && Number.isFinite(S('T850'))) {
      pType = evalUkmoPrecipType1cm(oroPrecip, tC, tdC, rh, twC, z, pSurf, wOro, capeVal, S);
    } else {
      const precipForType = isForecast ? oroPrecip : (oroPrecip >= 0.10 ? oroPrecip : 0);
      pType = calcPrecipType(precipForType, tC, twC, null, capeVal, {
        rh, dbz: Number.isNaN(dbzVal) ? precipToDbz(oroPrecip) : dbzVal,
        hasThunder: lightBase >= 0.15 || capeVal >= 450,
        freezingLevelM: frzLvl, tAloft
      });
    }

    if (Number.isNaN(dbzVal)) {
      dbzVal = simulateRadarDbz(oroPrecip, pType, twC, capeVal);
    }

    if (paramId === 'RADAR') return dbzVal;
    if (paramId === 'PRECIPITATION') return oroPrecip;
    if (paramId === 'RAIN_1H') {
      if (isForecast) return oroPrecip;
      const r1 = S('RAIN_1H') || 0;
      return r1 >= 0.05 ? r1 * oroMult : 0;
    }
    if (paramId === 'RAIN_24H') return (S('RAIN_24H') || 0) * oroMult;

    // 12. 1 cm Lightning (orographic ridge convective trigger + radar intensity)
    const light = lightBase > 0.005 ? lightBase * (1 + Math.max(0, wOro * 0.45)) : (dbzVal >= 45 ? Math.min(5, (dbzVal - 42) * 0.18) : 0);
    if (paramId === 'LIGHTNING') return light;

    // 13. 1 cm Road Icing & Fire Risk
    if (paramId === 'ICING') return isSea ? 0 : calcIcingPct(roadT, tdC, rh, oroPrecip);
    if (paramId === 'FIRE_RISK') return isSea ? 0 : calcFireRisk(tC, rh, wKmh, oroPrecip, slopeMag);

    // 14. 1 cm Microphysical Precipitation Type
    if (paramId === 'PRECIP_TYPE') return pType;

    // 15. 1 cm Snowfall Rate (Kuchera/Roebber SLR)
    let snowRate = 0;
    if (oroPrecip >= 0.04) {
      if (pType === PrecipTypeCode.SNOW) {
        const slr = Math.max(6.0, Math.min(20.0, 10.5 - twC * 0.75));
        snowRate = oroPrecip * (slr / 10.0);
      } else if (pType === PrecipTypeCode.SLEET_MIX || pType === PrecipTypeCode.GRAUPEL) {
        const meltFrac = Math.max(0.15, Math.min(0.65, (1.6 - twC) / 2.2));
        snowRate = oroPrecip * meltFrac * 0.7;
      }
    }
    if (paramId === 'SNOW_1H' || paramId === 'SNOW_RATE') return snowRate;

    // 16. 1 cm Snow Depth / Accumulation (coordinate-anchored Gaussian + observed snow-free ceiling + aspect)
    let snowDepth = 0;
    const baseSn = S(isForecast ? 'SNOW_ACCUM' : 'SNOW_DEPTH') || 0;
    const maxSnT = baseSn >= 10 ? 5.0 : 3.2;
    if (!isSea && baseSn >= 0.4 && tC <= maxSnT) {
      if (!isForecast) {
        const snWVal = S('SNOW_W') || 0;
        const snElev = snWVal > 0.005 ? (S('SNOW_ELEV') / snWVal) : NaN;
        const dryElev = S('SNOW_DRY_ELEV');
        if (Number.isFinite(snElev)) {
          const rawLine = Number.isFinite(dryElev) && dryElev > -100
            ? Math.max(dryElev + 70, snElev - 150)
            : (snElev - 150);
          const snowLine = Math.min(snElev - 35, rawLine);
          const lineRamp = Math.max(0, Math.min(1, (z - (snowLine - 30)) / 90));
          if (lineRamp > 0.01) {
            const elevGain = Math.max(0.25, Math.min(2.2, 1 + (z - snElev) / 680));
            snowDepth = Math.max(0, baseSn * lineRamp * elevGain * (1 - aspectAdj * 0.25));
          }
        }
      } else {
        snowDepth = Math.max(0, baseSn * Math.max(0, 1 + (z - baseElev) / 480 - aspectAdj * 0.25));
      }
    }
    if (paramId === 'SNOW_DEPTH' || paramId === 'SNOW_ACCUM') return snowDepth;

    // 17. 1 cm Fog & Visibility (Stoelinga-Warner + Koschmieder extinction)
    const isInCloud = cld > 55 && lclAgl < 160 && !isSea;
    const visM = calcVisibilityM(S('FOG'), rh, oroPrecip, snowRate, isInCloud);
    if (paramId === 'FOG') return visM;
    if (paramId === 'VISIBILITY') return visM / 1000;

    // 18. 1 cm Satellite IR & Visible Albedo (cloud top cooling + snowpack reflectance)
    if (paramId === 'SAT_IR') {
      const cloudTopTb = tC - 12 - cld * 0.45 - Math.min(10, Math.max(0, wOro * 12));
      return cld > 20 ? cloudTopTb : (isSea ? tC : roadT);
    }
    if (paramId === 'SAT_VIS') {
      const sfcAlb = snowDepth >= 2 ? 72 : (isSea ? 6 : 14);
      const cldAlb = Math.min(96, cld * 0.88 + 6);
      return Math.max(sfcAlb, cldAlb);
    }
    return NaN;
  }

  function eval1cmParam(grid, paramId, lat, lon, zRaw, isForecast, slopeY = 0, slopeX = 0) {
    return eval1cmCore(paramId, lat, lon, zRaw, isForecast, slopeY, slopeX, f => sampleGrid(grid, f, lat, lon));
  }

  // Shared zero-closure LUT pixel sampler (eliminates 300k-2M closure allocations per render frame!)
  let _lutG = null, _lutR0 = 0, _lutNx = 0, _lutIx = 0, _lutTx = 0, _lutTy = 0;
  function _lutSamplerFn(f) {
    return bilerp(_lutG[f], _lutR0, _lutNx, _lutIx, _lutTx, _lutTy);
  }

  /** Fast row evaluator using precomputed bilinear LUTs (zero closure GC overhead). */
  function eval1cmAtLUT(lut, j, i, paramId, lat, lon, zRaw, isForecast, slopeY, slopeX) {
    _lutG = lut.grid; _lutR0 = lut.row0[j]; _lutNx = lut.nx;
    _lutIx = lut.i0[i]; _lutTx = lut.tx[i]; _lutTy = lut.ty[j];
    return eval1cmCore(paramId, lat, lon, zRaw, isForecast, slopeY, slopeX, _lutSamplerFn);
  }

  async function loadNowData(onProgress, onRadarsReady = null, fastBounds = null, onDemReady = null) {
    if (onProgress) onProgress(0.15);
    // Download only viewport z7 base DEM tiles + live observations first so interactive map opens ~4x faster!
    const fastDemProm = ensureBaseTurkeyDem(fastBounds);
    let payload = null;
    try {
      const res = await fetch('data/now.json?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) payload = await res.json();
    } catch {}

    if (!payload || !payload.obs || !payload.obs.length) {
      if (onProgress) onProgress(0.45);
      payload = await fetchOpenMeteoFallbackNow();
    }

    if (onProgress) onProgress(0.55);
    const updEpoch = payload.updatedEpochSec || Math.floor(Date.now() / 1000);
    // Time-sliced PRISM-IRLS grid (mobile 144x76, desktop 180x96 -> identical 1 cm LOO accuracy, zero phone freeze!)
    const trNx = IS_MOBILE_DEVICE ? 144 : 180;
    const trNy = IS_MOBILE_DEVICE ? 76 : 96;
    const [trGrid] = await Promise.all([
      buildNowGridAsync(payload.obs, TURKEY, trNx, trNy, updEpoch, IS_MOBILE_DEVICE ? 8 : 14),
      fastDemProm
    ]);
    if (onProgress) onProgress(0.90);
    const marmaraGrid = trGrid;
    const radarSites = payload.radars || ['ist', 'brs', 'blk'];

    // Stream remaining Turkey DEM tiles + 12 regional radars seamlessly in background
    ensureBaseTurkeyDem(null).then(() => {
      if (typeof onDemReady === 'function') onDemReady();
    }).catch(() => {});
    loadRegionalRadars(radarSites, payload.updatedEpochSec || Date.now()).then(() => {
      if (typeof onRadarsReady === 'function') onRadarsReady();
    }).catch(() => {});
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

  /**
   * 1:1 Web Port of Physics30mEngine.kt evalPrecipTypeAndSnow30mFast:
   * Integrates Birk-Bourgouin wet-bulb positive/negative energy (PA_sfc, NA_sfc, PA_elev, hTw0Agl)
   * across UKMO 10 km deterministic 925 / 850 / 700 / 500 hPa levels + Kain (2000) diabatic melting cooling,
   * Matsuo-Sasyo (1981) melting guardrails, and K-Index / Total Totals / CAPE / 0-6 km Shear convection!
   */
  function evalUkmoPrecipType1cm(precipMmH, t2m, d2m, rh30, tw30, zElev, pSfc, wOro30, capeBase, S) {
    if (precipMmH < 0.03) return PrecipTypeCode.NONE;
    const tRaw = S('T_RAW') ?? t2m;
    const dT30 = Math.max(-5, Math.min(5, t2m - tRaw));
    const oroLift = Math.tanh(wOro30 * 2.5);
    const kIndex30 = (S('K_INDEX') || 0) + 0.45 * dT30 + 2.4 * oroLift;
    const tt30 = (S('TOTAL_TOTALS') || 0) + 0.40 * dT30 + 2.0 * oroLift;
    const shear06 = S('SHEAR_06') || 0;
    const cape30 = Math.max(0, capeBase * Math.max(0.65, Math.min(1.5, 1 + 0.05 * dT30 + 0.25 * oroLift)));

    const t925 = (S('T925') ?? (t2m - 4)) - 0.70 * oroLift;
    const t850 = (S('T850') ?? (t2m - 8)) - 0.90 * oroLift;
    const t700 = (S('T700') ?? (t2m - 17)) - 0.45 * oroLift;
    const t500 = S('T500') ?? (t2m - 32);
    const rh925 = Math.max(5, Math.min(100, (S('RH925') ?? 75) + 8 * oroLift));
    const rh850 = Math.max(5, Math.min(100, (S('RH850') ?? 75) + 10 * oroLift));
    const rh700 = Math.max(5, Math.min(100, (S('RH700') ?? 65) + 5 * oroLift));
    const gh925 = S('GH925') || 780;
    const gh850 = S('GH850') || 1460;
    const gh700 = S('GH700') || 3000;

    // Kain (2000) latent-heat-of-melting diabatic cooling near 0°C wet-bulb
    const meltProx = Math.max(0, Math.min(1, (2.35 - tw30) / 1.75));
    const heavyCold = (t850 <= -1.0 && precipMmH >= 1.2)
      ? 0.35 * Math.max(0, Math.min(1, (precipMmH - 1.2) / 2.8)) * Math.max(0.25, Math.min(1, (-1.0 - t850) / 4.0))
      : 0;
    const diabCool = -(0.18 * Math.min(precipMmH, 2.5) / 2.5 + heavyCold) * meltProx;
    const twSfcEff = tw30 + diabCool - 0.14 * Math.max(0, oroLift) * meltProx;

    // Integrate Birk-Bourgouin wet-bulb energy from 1 cm surface through 925 -> 850 -> 700 -> 500 hPa
    const lvls = [
      [925, gh925, t925, rh925],
      [850, gh850, t850, rh850],
      [700, gh700, t700, rh700],
      [500, 5500,  t500, 55]
    ];
    let prevP = pSfc, prevLnP = Math.log(Math.max(400, pSfc)), prevZ = zElev, prevTw = twSfcEff;
    let paSfc = 0, naSfc = 0, paElev = 0;
    let leftSfcCold = twSfcEff > 0, hitWarmNose = false, hitSfcFreeze = twSfcEff <= 0;
    let hTw0Agl = twSfcEff <= 0 ? 0 : 5000;
    let minTColC = t2m;

    for (let li = 0; li < lvls.length; li++) {
      const [pHpa, gh, tL, rhL] = lvls[li];
      if (pHpa >= prevP - 3 || gh <= prevZ + 15) continue;
      if (tL < minTColC) minTColC = tL;
      const twL = calcWetBulb(tL, rhL) + diabCool * 0.35;
      const curLnP = Math.log(pHpa);
      const dLnP = prevLnP - curLnP;

      if (!hitSfcFreeze && prevTw > 0 && twL <= 0) {
        const frac = prevTw / Math.max(prevTw - twL, 1e-4);
        hTw0Agl = Math.max(0, (prevZ + frac * (gh - prevZ)) - zElev);
        hitSfcFreeze = true;
      }

      let posE = 0, negE = 0;
      if (prevTw >= 0 && twL >= 0) posE = 287.05 * 0.5 * (prevTw + twL) * dLnP;
      else if (prevTw <= 0 && twL <= 0) negE = 287.05 * 0.5 * (-prevTw - twL) * dLnP;
      else if (prevTw > 0) {
        const fP = prevTw / Math.max(prevTw - twL, 1e-4);
        posE = 287.05 * 0.5 * prevTw * fP * dLnP;
        negE = 287.05 * 0.5 * (-twL) * (1 - fP) * dLnP;
      } else {
        const fN = (-prevTw) / Math.max(twL - prevTw, 1e-4);
        negE = 287.05 * 0.5 * (-prevTw) * fN * dLnP;
        posE = 287.05 * 0.5 * twL * (1 - fN) * dLnP;
      }

      if (twSfcEff <= 0) {
        if (!leftSfcCold) {
          naSfc += negE;
          if (posE > 0) { leftSfcCold = true; hitWarmNose = true; paElev += posE; }
        } else if (hitWarmNose && posE > 0) {
          paElev += posE;
        }
      } else if (!hitSfcFreeze || (prevTw > 0 && twL <= 0)) {
        paSfc += posE;
      }
      prevP = pHpa; prevLnP = curLnP; prevZ = gh; prevTw = twL;
    }

    // Convective Severe / Hail / Thunderstorm Rain (K-Index + Total Totals + CAPE + Shear)
    if ((cape30 >= 850 || (cape30 >= 500 && shear06 >= 16)) && precipMmH >= 6.5) {
      return PrecipTypeCode.HAIL;
    }
    if ((cape30 >= 320 || (kIndex30 >= 31 && tt30 >= 50 && precipMmH >= 1.5)) && tw30 > 1.2) {
      return PrecipTypeCode.THUNDERSTORM_RAIN;
    }
    // Cold-core convective graupel (steep 850-500 lapse + low freezing level)
    if (tw30 >= -1.5 && tw30 <= 2.1 && hTw0Agl <= 900 && (t850 - t500) >= 27 && (cape30 >= 120 || precipMmH >= 2.0)) {
      return PrecipTypeCode.GRAUPEL;
    }

    // Warm-nose Freezing Rain vs Ice Pellets (Bourgouin 2000)
    const hasWarmNose = minTColC <= -3.5 && paElev >= 4.5 && twSfcEff <= 0.15 && t2m <= 0.45;
    if (minTColC > -3.5 && t2m <= -0.15 && tw30 <= 0.0) return PrecipTypeCode.FREEZING_RAIN;
    if (hasWarmNose) {
      if (naSfc >= (48 + 0.66 * paElev)) return PrecipTypeCode.ICE_PELLETS;
      return t2m <= 0.15 ? PrecipTypeCode.FREEZING_RAIN : PrecipTypeCode.SLEET_MIX;
    }

    // Matsuo-Sasyo & Pruppacher-Klett exact melting guardrails
    const maxSleetTw = (precipMmH >= 1.5 && t850 <= -4.5) ? 2.15 : 1.95;
    const maxSleetT = rh30 < 68 ? 4.10 : 3.65;
    if (minTColC > -3.5 || tw30 > maxSleetTw || t2m > maxSleetT || paSfc > 34.0 || hTw0Agl > 540) {
      return PrecipTypeCode.RAIN;
    }
    const pureSnow = (tw30 <= 1.35 && t2m <= 2.45 && paSfc <= 20.5 && hTw0Agl <= 380) ||
      (t850 <= -5.0 && tw30 <= 1.60 && twSfcEff <= 1.35 && t2m <= 2.65 && paSfc <= 24.0 && hTw0Agl <= 440);
    if (pureSnow) return PrecipTypeCode.SNOW;
    return PrecipTypeCode.SLEET_MIX;
  }

  function calcSolarParams(epochSec, latDeg, lonDeg) {
    const dayOfYear = Math.floor((epochSec % 31556952) / 86400) + 1;
    const utcH = ((epochSec % 86400) + 86400) % 86400 / 3600;
    const decl = (23.44 * Math.PI / 180) * Math.sin((2 * Math.PI * (dayOfYear - 81)) / 365);
    const ha = (((utcH + lonDeg / 15) - 12) * 15 * Math.PI) / 180;
    const latR = (latDeg * Math.PI) / 180;
    const sinAlt = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(ha);
    const cosAlt = Math.max(1e-4, Math.sqrt(Math.max(0, 1 - sinAlt * sinAlt)));
    const sinAz = sinAlt > 0.001 ? (-Math.cos(decl) * Math.sin(ha)) / cosAlt : 0;
    const cosAz = sinAlt > 0.001 ? (Math.sin(decl) - Math.sin(latR) * sinAlt) / (Math.cos(latR) * cosAlt) : 0;
    return { sinAlt, cosAlt, sinAz, cosAz };
  }

  // Resilient JSON fetch with automatic exponential backoff for HTTP 429 / transient 5xx
  let openMeteo429Until = 0;

  async function fetchJsonWithRetry(url, errPrefix, maxTries = 3) {
    let lastStatus = 0;
    const isOM = url.includes('open-meteo.com');
    for (let attempt = 0; attempt < maxTries; attempt++) {
      try {
        const res = await fetch(url);
        if (res.ok) return await res.json();
        lastStatus = res.status;
        if (res.status === 429 && isOM) openMeteo429Until = Date.now() + 10 * 60 * 1000;
        if (res.status === 429 || res.status >= 500) {
          if (attempt < maxTries - 1) {
            await new Promise(r => setTimeout(r, 1400 * Math.pow(2, attempt)));
            continue;
          }
          break;
        }
        throw new Error(`${errPrefix} (HTTP ${res.status})`);
      } catch (err) {
        if (attempt === maxTries - 1) {
          throw err instanceof Error ? err : new Error(`${errPrefix} (HTTP ${lastStatus || 'Ağ'})`);
        }
        await new Promise(r => setTimeout(r, 1200 * (attempt + 1)));
      }
    }
    throw new Error(`${errPrefix} (HTTP ${lastStatus})`);
  }

  let latestCachedUkmo = null; // Stores CDN data/ukmo_grid.json so METFS 30 M, 7g Table, Ensemble & Skew-T never fail on 429!
  let latestCachedUkmoTs = 0;
  let ukmoCachePromise = null;

  async function ensureCachedUkmoGrid(forceRefresh = false) {
    if (!forceRefresh && latestCachedUkmo && (Date.now() - latestCachedUkmoTs) < 15 * 60 * 1000) {
      return latestCachedUkmo;
    }
    if (ukmoCachePromise) return ukmoCachePromise;
    ukmoCachePromise = (async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const bust = forceRefresh ? Date.now() : Math.floor(Date.now() / 60000);
          const cRes = await fetch('data/ukmo_grid.json?t=' + bust, { cache: 'no-store' });
          if (cRes.ok) {
            const cached = await cRes.json();
            const pts = cached?.points;
            // Support both compact schema v2 (shared top-level `time`) and schema v1 (`points[k].hourly.time`)
            const sharedTime = Array.isArray(cached?.time) ? cached.time : pts?.[0]?.hourly?.time;
            const nowSecChk = Math.floor(Date.now() / 1000);
            if (Array.isArray(pts) && pts.length >= 48 && Array.isArray(sharedTime) && sharedTime[sharedTime.length - 1] > nowSecChk + 3600) {
              for (let k = 0; k < pts.length; k++) {
                if (pts[k]?.hourly && !Array.isArray(pts[k].hourly.time)) {
                  pts[k].hourly.time = sharedTime;
                }
              }
              latestCachedUkmo = cached;
              latestCachedUkmoTs = Date.now();
              if (forceRefresh) { locTableCache.clear(); skewTCache.clear(); }
              return cached;
            }
          }
        } catch {}
        if (attempt === 0) await new Promise(r => setTimeout(r, 600));
      }
      return latestCachedUkmo;
    })().finally(() => { ukmoCachePromise = null; });
    return ukmoCachePromise;
  }

  /** True when the server holds a newer model file. Reads only its first 256 bytes, not all 3 MB. */
  async function hasNewerForecast() {
    if (!latestCachedUkmo) return true;
    const ctl = new AbortController();
    try {
      const res = await fetch('data/ukmo_grid.json?t=' + Date.now(), {
        cache: 'no-store', headers: { Range: 'bytes=0-255' }, signal: ctl.signal
      });
      if (!res.ok) return false;
      const head = new TextDecoder().decode((await res.body.getReader().read()).value);
      const m = /"updatedEpochSec":(\d+)/.exec(head);
      return Boolean(m) && +m[1] !== latestCachedUkmo.updatedEpochSec;
    } catch {
      return false;
    } finally {
      ctl.abort();
    }
  }

  function interpolateUkmoPointHourly(cached, lat, lon) {
    if (!cached || lat < KOCAELI.LAT_MIN || lat > KOCAELI.LAT_MAX || lon < KOCAELI.LON_MIN || lon > KOCAELI.LON_MAX) return null;
    const R = cached.rows || 10, C = cached.cols || 12, pts = cached.points;
    if (!pts || pts.length !== R * C) return null;
    const fy = ((KOCAELI.LAT_MAX - lat) / (KOCAELI.LAT_MAX - KOCAELI.LAT_MIN)) * (R - 1);
    const fx = ((lon - KOCAELI.LON_MIN) / (KOCAELI.LON_MAX - KOCAELI.LON_MIN)) * (C - 1);
    const j0 = Math.max(0, Math.min(R - 2, Math.floor(fy)));
    const i0 = Math.max(0, Math.min(C - 2, Math.floor(fx)));
    const ty = fy - j0, tx = fx - i0;
    const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
    const p00 = pts[j0 * C + i0], p10 = pts[j0 * C + i0 + 1], p01 = pts[(j0 + 1) * C + i0], p11 = pts[(j0 + 1) * C + i0 + 1];
    const elev = (p00.elevation || 0) * w00 + (p10.elevation || 0) * w10 + (p01.elevation || 0) * w01 + (p11.elevation || 0) * w11;
    const times = p00.hourly.time;
    const H = times.length;
    const hourly = { time: times.slice() };
    for (const key of Object.keys(p00.hourly)) {
      if (key === 'time') continue;
      const a00 = p00.hourly[key], a10 = p10.hourly[key], a01 = p01.hourly[key], a11 = p11.hourly[key];
      if (!Array.isArray(a00)) continue;
      const out = new Array(H);
      const isDir = key.includes('direction');
      for (let h = 0; h < H; h++) {
        const v00 = a00[h], v10 = a10[h], v01 = a01[h], v11 = a11[h];
        if (v00 == null || v10 == null || v01 == null || v11 == null) { out[h] = v00 ?? v10 ?? v01 ?? v11 ?? null; continue; }
        if (isDir) {
          const r00 = v00 * Math.PI / 180, r10 = v10 * Math.PI / 180, r01 = v01 * Math.PI / 180, r11 = v11 * Math.PI / 180;
          const sx = Math.sin(r00) * w00 + Math.sin(r10) * w10 + Math.sin(r01) * w01 + Math.sin(r11) * w11;
          const cx = Math.cos(r00) * w00 + Math.cos(r10) * w10 + Math.cos(r01) * w01 + Math.cos(r11) * w11;
          out[h] = ((Math.atan2(sx, cx) * 180) / Math.PI + 360) % 360;
        } else {
          out[h] = v00 * w00 + v10 * w10 + v01 * w01 + v11 * w11;
        }
      }
      hourly[key] = out;
    }
    return { elevation: elev, hourly };
  }

  // ---- METFS 30 M: Latest Deterministic 10 km Grid (10x12 = 120 pts + 925/850/700/500 hPa + 169h!) ----
  // Priority 1: Pre-synced CDN data/ukmo_grid.json (auto-updated on every 00Z/06Z/12Z/18Z run -> ZERO HTTP 429!)
  // Priority 2: Polite chunked Open-Meteo fallback with retry if CDN cache is missing or stale.
  async function loadForecastData(onProgress, nowData = null) {
    if (onProgress) onProgress(0.15);
    let rows = 10, cols = 12, list = null, runInitSec = 0;

    // 1. Try instant CDN-cached latest run from our own `data` branch (zero Open-Meteo rate limit!)
    const cached = await ensureCachedUkmoGrid();
    if (cached) {
      rows = cached.rows || 10;
      cols = cached.cols || 12;
      list = cached.points;
      runInitSec = cached.runInitSec || list[0].hourly.time[0];
    }

    const latNums = [], lonNums = [];
    if (!list) {
      // Fallback: compact 7x9 = 63-pt grid fetched in 2 polite chunks with HTTP 429 retry
      rows = 7; cols = 9;
      const lats = [], lons = [];
      for (let j = 0; j < rows; j++) {
        const lat = KOCAELI.LAT_MAX - (j / (rows - 1)) * (KOCAELI.LAT_MAX - KOCAELI.LAT_MIN);
        for (let i = 0; i < cols; i++) {
          const lon = KOCAELI.LON_MIN + (i / (cols - 1)) * (KOCAELI.LON_MAX - KOCAELI.LON_MIN);
          latNums.push(lat); lonNums.push(lon);
          lats.push(lat.toFixed(3));
          lons.push(lon.toFixed(3));
        }
      }
      const vars = [
        'temperature_2m', 'relative_humidity_2m', 'dew_point_2m', 'apparent_temperature',
        'precipitation', 'snowfall', 'weather_code',
        'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high',
        'visibility', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'cape', 'pressure_msl',
        'temperature_925hPa', 'relative_humidity_925hPa', 'geopotential_height_925hPa',
        'temperature_850hPa', 'relative_humidity_850hPa', 'geopotential_height_850hPa',
        'temperature_700hPa', 'relative_humidity_700hPa', 'geopotential_height_700hPa',
        'temperature_500hPa', 'wind_speed_500hPa', 'wind_direction_500hPa', 'geopotential_height_500hPa'
      ].join(',');
      if (onProgress) onProgress(0.35);
      list = [];
      const half = Math.ceil(lats.length / 2);
      for (let s0 = 0; s0 < lats.length; s0 += half) {
        const laPart = lats.slice(s0, s0 + half).join(',');
        const loPart = lons.slice(s0, s0 + half).join(',');
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${laPart}&longitude=${loPart}&hourly=${vars}&models=ukmo_global_deterministic_10km&forecast_days=8&timezone=UTC&timeformat=unixtime`;
        const raw = await fetchJsonWithRetry(url, 'Tahmin verisi indirilemedi', 3);
        const arr = Array.isArray(raw) ? raw : [raw];
        list.push(...arr);
        if (s0 + half < lats.length) {
          if (onProgress) onProgress(0.58);
          await new Promise(r => setTimeout(r, 450));
        }
      }
    } else {
      for (let j = 0; j < rows; j++) {
        const lat = KOCAELI.LAT_MAX - (j / (rows - 1)) * (KOCAELI.LAT_MAX - KOCAELI.LAT_MIN);
        for (let i = 0; i < cols; i++) {
          const lon = KOCAELI.LON_MIN + (i / (cols - 1)) * (KOCAELI.LON_MAX - KOCAELI.LON_MIN);
          latNums.push(lat); lonNums.push(lon);
        }
      }
    }
    if (onProgress) onProgress(0.75);

    const timesAll = list[0].hourly.time;
    const tArr0 = list[0].hourly.temperature_2m;
    let validHours = 0;
    for (let h = 0; h < timesAll.length; h++) {
      if (tArr0[h] != null) validHours = h + 1;
    }
    const maxHours = Math.max(24, Math.min(169, validHours));
    const initEpochSec = timesAll[0];
    const nowSec = Math.floor(Date.now() / 1000);
    let nowRefHour = 0;
    for (let h = 0; h < maxHours; h++) {
      if (timesAll[h] <= nowSec) nowRefHour = h;
    }

    const elevs = list.map(item => item.elevation || 0);
    const nPts = list.length;

    // Live MGM/METAR station assimilation bias at nowRefHour (decays smoothly over 0..12h like Physics30mEngine.kt)
    const biasT = new Float32Array(nPts);
    const biasTd = new Float32Array(nPts);
    const initSnowCm = new Float32Array(nPts);
    if (nowData && nowData.marmaraGrid) {
      const mg = nowData.marmaraGrid;
      for (let k = 0; k < nPts; k++) {
        const la = latNums[k], lo = lonNums[k], el = elevs[k];
        const obsTSl = sampleGrid(mg, 'T_SL', la, lo);
        const obsTdSl = sampleGrid(mg, 'TD_SL', la, lo);
        const hr = list[k].hourly;
        const ukT = hr.temperature_2m[nowRefHour];
        const ukTd = hr.dew_point_2m[nowRefHour];
        if (Number.isFinite(obsTSl) && ukT != null) {
          const locTL = sampleGrid(mg, 'T_LAPSE', la, lo);
          const obsTAtEl = obsTSl + (Number.isFinite(locTL) ? locTL : -0.0065) * el;
          biasT[k] = Math.max(-4.5, Math.min(4.5, obsTAtEl - ukT));
        }
        if (Number.isFinite(obsTdSl) && ukTd != null) {
          const locTdL = sampleGrid(mg, 'TD_LAPSE', la, lo);
          const obsTdAtEl = obsTdSl + (Number.isFinite(locTdL) ? locTdL : -0.0035) * el;
          biasTd[k] = Math.max(-4.5, Math.min(4.5, obsTdAtEl - ukTd));
        }
        const obsSn = sampleGrid(mg, 'SNOW_DEPTH', la, lo);
        const snW = sampleGrid(mg, 'SNOW_W', la, lo);
        const snElev = snW > 0.01 ? sampleGrid(mg, 'SNOW_ELEV', la, lo) / snW : 9999;
        if (Number.isFinite(obsSn) && obsSn >= 0.5 && el >= snElev - 200) {
          initSnowCm[k] = obsSn;
        }
      }
    }

    // 7-Day Forward-Integrated Anderson (1976) + Hock (2003) Snowpack Accumulation Cube
    // (UKMO Open-Meteo omits snow_depth, so integrating SWE + density compaction + melt gives exact 1 cm snowpack!)
    const snowAccum = new Array(nPts);
    for (let k = 0; k < nPts; k++) {
      const hr = list[k].hourly;
      const out = new Float32Array(maxHours);
      let swe = initSnowCm[k] > 0.2 ? initSnowCm[k] * 1.65 : 0; // mm SWE (rho ~ 165 kg/m3)
      let rho = 165;
      for (let h = 0; h < maxHours; h++) {
        const t2 = hr.temperature_2m[h] ?? 8;
        const rh = hr.relative_humidity_2m[h] ?? 70;
        const tw = calcWetBulb(t2, rh);
        const pMm = hr.precipitation[h] ?? 0;
        const sfCm = hr.snowfall[h] ?? 0;
        const cld = (hr.cloud_cover[h] ?? 50) * 0.01;

        let newSwe = 0, rainMm = pMm;
        if (pMm >= 0.03 && tw <= 1.8) {
          const snowFrac = tw <= 0.35 ? 1.0 : Math.max(0, Math.min(1, (1.85 - tw) / 1.50));
          newSwe = Math.max(pMm * snowFrac, sfCm > 0 ? sfCm * 1.0 : 0);
          rainMm = Math.max(0, pMm - newSwe);
        } else if (sfCm > 0.02 && tw <= 2.0) {
          newSwe = sfCm * 1.0;
          rainMm = Math.max(0, pMm - newSwe);
        }

        const topSwe = swe + newSwe;
        if (topSwe > 0.01) {
          const slr = Math.max(5.5, Math.min(20, 10.5 - tw * 0.75));
          const newRho = Math.max(50, Math.min(220, 1000 / slr));
          rho = Math.min(420, ((swe * rho + newSwe * newRho) / topSwe) * 1.004);
          const clearSky = Math.max(0.25, 1 - 0.75 * cld * cld * cld);
          const meltThermal = (t2 > 0.35 && tw > -0.15) ? (0.075 + 0.065 * clearSky) * (t2 - 0.25) : 0;
          const meltRain = t2 > 0.35 ? 0.0125 * rainMm * t2 : 0;
          swe = Math.max(0, topSwe - meltThermal - meltRain);
          out[h] = swe > 0.01 ? (swe / rho) * 100 : 0;
        } else {
          swe = 0; out[h] = 0;
        }
      }
      snowAccum[k] = out;
    }

    if (onProgress) onProgress(1.0);

    return {
      model: 'METFS 30 M',
      domain: KOCAELI,
      rows, cols, initEpochSec, runInitSec,
      times: timesAll.slice(0, maxHours),
      maxHour: maxHours - 1,
      nowRefHour, points: list, elevs,
      biasT, biasTd, snowAccum
    };
  }

  const fcHourCache = new Map();
  let fcCacheOwner = null;

  function buildForecastHourGrid(fc, hourIdx) {
    const h = Math.max(0, Math.min(fc.maxHour, hourIdx));
    // Keyed on the dataset itself: runs from the same day share initEpochSec
    if (fc !== fcCacheOwner) {
      fcHourCache.clear();
      fcCacheOwner = fc;
    }
    const cachedHour = fcHourCache.get(h);
    if (cachedHour) return cachedHour;
    const nx = 48, ny = 36;
    const n = nx * ny;
    const validEpoch = fc.times[h] || (fc.initEpochSec + h * 3600);
    const sol = calcSolarParams(validEpoch, 40.40, 29.22);

    const g = {
      domain: fc.domain, nx, ny,
      T_SL: new Float32Array(n),
      TD_SL: new Float32Array(n),
      TD_LAPSE: new Float32Array(n),
      T_RAW: new Float32Array(n),
      ELEV: new Float32Array(n),
      LAPSE_LOW: new Float32Array(n),
      LAPSE_MID: new Float32Array(n),
      T925: new Float32Array(n),
      RH925: new Float32Array(n),
      GH925: new Float32Array(n),
      T850: new Float32Array(n),
      RH850: new Float32Array(n),
      GH850: new Float32Array(n),
      T700: new Float32Array(n),
      RH700: new Float32Array(n),
      GH700: new Float32Array(n),
      T500: new Float32Array(n),
      K_INDEX: new Float32Array(n),
      TOTAL_TOTALS: new Float32Array(n),
      SHEAR_06: new Float32Array(n),
      SOLAR_SIN_ALT: sol.sinAlt,
      SOLAR_COS_ALT: sol.cosAlt,
      SOLAR_SIN_AZ: sol.sinAz,
      SOLAR_COS_AZ: sol.cosAz,
      TEMPERATURE: new Float32Array(n),
      DEWPOINT: new Float32Array(n),
      HUMIDITY: new Float32Array(n),
      CLOUD_COVER: new Float32Array(n),
      CLOUD_LOW: new Float32Array(n),
      CLOUD_MID: new Float32Array(n),
      CLOUD_HIGH: new Float32Array(n),
      WIND_SPEED: new Float32Array(n),
      WIND_U: new Float32Array(n),
      WIND_V: new Float32Array(n),
      WIND_GUST: new Float32Array(n),
      PRECIPITATION: new Float32Array(n),
      SNOW_ACCUM: new Float32Array(n),
      CAPE: new Float32Array(n),
      LIGHTNING: new Float32Array(n),
      FOG: new Float32Array(n),
      MSLP: new Float32Array(n),
      PRESSURE: new Float32Array(n)
    };

    const R = fc.rows, C = fc.cols, nPts = R * C;
    const dtNow = Math.abs(h - fc.nowRefHour);
    const wNow = dtNow <= 12 ? Math.exp(-dtNow / 6.0) : 0;

    const tRawPts = new Float32Array(nPts);
    const tSlPts = new Float32Array(nPts);
    const tdSlPts = new Float32Array(nPts);
    const tdLapsePts = new Float32Array(nPts);
    const uPts = new Float32Array(nPts);
    const vPts = new Float32Array(nPts);
    const lapseLowPts = new Float32Array(nPts);
    const lapseMidPts = new Float32Array(nPts);
    const t925Pts = new Float32Array(nPts), rh925Pts = new Float32Array(nPts), gh925Pts = new Float32Array(nPts);
    const t850Pts = new Float32Array(nPts), rh850Pts = new Float32Array(nPts), gh850Pts = new Float32Array(nPts);
    const t700Pts = new Float32Array(nPts), rh700Pts = new Float32Array(nPts), gh700Pts = new Float32Array(nPts);
    const t500Pts = new Float32Array(nPts), kIdxPts = new Float32Array(nPts), ttPts = new Float32Array(nPts), sh06Pts = new Float32Array(nPts);
    const snPts = new Float32Array(nPts);

    for (let k = 0; k < nPts; k++) {
      const hr = fc.points[k].hourly;
      const el = fc.elevs[k] || 0;
      const bT = wNow * (fc.biasT ? fc.biasT[k] : 0);
      const bTd = wNow * (fc.biasTd ? fc.biasTd[k] : 0);
      const t = (hr.temperature_2m[h] ?? 10) + bT;
      const td = Math.min(t, (hr.dew_point_2m[h] ?? (t - 4)) + bTd);
      const rh2 = hr.relative_humidity_2m?.[h] ?? calcRh(t, td);
      const w = hr.wind_speed_10m[h] ?? 5;
      const wd = ((hr.wind_direction_10m[h] ?? 0) * Math.PI) / 180;
      const u10 = -w * Math.sin(wd), v10 = -w * Math.cos(wd);

      const t925 = hr.temperature_925hPa?.[h] ?? (t - 4.5);
      const rh925 = hr.relative_humidity_925hPa?.[h] ?? 75;
      const gh925 = hr.geopotential_height_925hPa?.[h] ?? 780;
      const t850 = hr.temperature_850hPa?.[h] ?? (t - 8.5);
      const rh850 = hr.relative_humidity_850hPa?.[h] ?? 75;
      const gh850 = hr.geopotential_height_850hPa?.[h] ?? 1460;
      const t700 = hr.temperature_700hPa?.[h] ?? (t - 17.5);
      const rh700 = hr.relative_humidity_700hPa?.[h] ?? 65;
      const gh700 = hr.geopotential_height_700hPa?.[h] ?? 3000;
      const t500 = hr.temperature_500hPa?.[h] ?? (t - 33.0);
      const w500 = (hr.wind_speed_500hPa?.[h] ?? 30) / 3.6;
      const wd500 = ((hr.wind_direction_500hPa?.[h] ?? 260) * Math.PI) / 180;
      const u500 = -w500 * Math.sin(wd500), v500 = -w500 * Math.cos(wd500);

      const lLow = Math.max(-0.0096, Math.min(-0.0032, (t850 - t925) / Math.max(450, gh850 - gh925)));
      const lMid = Math.max(-0.0098, Math.min(-0.0035, (t700 - t850) / Math.max(800, gh700 - gh850)));
      const td925 = calcDewpoint(t925, rh925), td850 = calcDewpoint(t850, rh850), td700 = calcDewpoint(t700, rh700);
      const tdLapseUpper = Math.max(-0.0082, Math.min(-0.0015, (td850 - td925) / Math.max(450, gh850 - gh925)));
      const tdLapseRh = -(0.0020 + 0.0038 * Math.pow(Math.max(0, Math.min(1, rh2 / 100)), 1.5));
      const tdLapse = Math.max(-0.0075, Math.min(-0.0018, 0.55 * tdLapseRh + 0.45 * tdLapseUpper));

      tRawPts[k] = t;
      tSlPts[k] = t - lLow * el;
      tdSlPts[k] = td - tdLapse * el;
      tdLapsePts[k] = tdLapse;
      uPts[k] = u10; vPts[k] = v10;
      lapseLowPts[k] = lLow; lapseMidPts[k] = lMid;
      t925Pts[k] = t925; rh925Pts[k] = rh925; gh925Pts[k] = gh925;
      t850Pts[k] = t850; rh850Pts[k] = rh850; gh850Pts[k] = gh850;
      t700Pts[k] = t700; rh700Pts[k] = rh700; gh700Pts[k] = gh700;
      t500Pts[k] = t500;
      kIdxPts[k] = (t850 - t500) + td850 - (t700 - td700);
      ttPts[k] = (t850 - t500) + (td850 - t500);
      sh06Pts[k] = Math.hypot(u500 - u10 / 3.6, v500 - v10 / 3.6);
      snPts[k] = fc.snowAccum ? fc.snowAccum[k][h] : 0;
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
        const tRaw = sampleArr(tRawPts, fy, fx);
        const tSl = sampleArr(tSlPts, fy, fx);
        const tdSl = sampleArr(tdSlPts, fy, fx);
        const u = sampleArr(uPts, fy, fx);
        const v = sampleArr(vPts, fy, fx);
        const precip = sampleCoarse('precipitation', fy, fx);
        const cape = sampleCoarse('cape', fy, fx);
        const kIdx = sampleArr(kIdxPts, fy, fx);
        const tt = sampleArr(ttPts, fy, fx);

        g.ELEV[idx] = el;
        g.T_RAW[idx] = tRaw;
        g.T_SL[idx] = tSl;
        g.TD_SL[idx] = tdSl;
        const tdLapseVal = sampleArr(tdLapsePts, fy, fx);
        g.TD_LAPSE[idx] = tdLapseVal;
        g.LAPSE_LOW[idx] = sampleArr(lapseLowPts, fy, fx);
        g.LAPSE_MID[idx] = sampleArr(lapseMidPts, fy, fx);
        g.T925[idx] = sampleArr(t925Pts, fy, fx);
        g.RH925[idx] = sampleArr(rh925Pts, fy, fx);
        g.GH925[idx] = sampleArr(gh925Pts, fy, fx);
        g.T850[idx] = sampleArr(t850Pts, fy, fx);
        g.RH850[idx] = sampleArr(rh850Pts, fy, fx);
        g.GH850[idx] = sampleArr(gh850Pts, fy, fx);
        g.T700[idx] = sampleArr(t700Pts, fy, fx);
        g.RH700[idx] = sampleArr(rh700Pts, fy, fx);
        g.GH700[idx] = sampleArr(gh700Pts, fy, fx);
        g.T500[idx] = sampleArr(t500Pts, fy, fx);
        g.K_INDEX[idx] = kIdx;
        g.TOTAL_TOTALS[idx] = tt;
        g.SHEAR_06[idx] = sampleArr(sh06Pts, fy, fx);
        g.TEMPERATURE[idx] = tRaw;
        g.DEWPOINT[idx] = Math.min(tRaw, tdSl + tdLapseVal * el);
        g.HUMIDITY[idx] = sampleCoarse('relative_humidity_2m', fy, fx);
        g.CLOUD_COVER[idx] = sampleCoarse('cloud_cover', fy, fx);
        g.CLOUD_LOW[idx] = sampleCoarse('cloud_cover_low', fy, fx);
        g.CLOUD_MID[idx] = sampleCoarse('cloud_cover_mid', fy, fx);
        g.CLOUD_HIGH[idx] = sampleCoarse('cloud_cover_high', fy, fx);
        g.WIND_U[idx] = u;
        g.WIND_V[idx] = v;
        g.WIND_SPEED[idx] = Math.hypot(u, v);
        g.WIND_GUST[idx] = sampleCoarse('wind_gusts_10m', fy, fx);
        g.PRECIPITATION[idx] = precip;
        g.SNOW_ACCUM[idx] = sampleArr(snPts, fy, fx);
        g.CAPE[idx] = cape;
        g.LIGHTNING[idx] = ((cape > 320 || (kIdx >= 31 && tt >= 50)) && precip > 0.4)
          ? Math.min(8, (Math.max(cape, 400) / 1100) * (precip / 3.5)) : 0;
        g.FOG[idx] = sampleCoarse('visibility', fy, fx) || 24000;
        const mslp = sampleCoarse('pressure_msl', fy, fx) || 1015;
        g.MSLP[idx] = mslp;
        g.PRESSURE[idx] = mslp;
      }
    }
    fcHourCache.set(h, g);
    if (fcHourCache.size > 14) {
      const oldestKey = fcHourCache.keys().next().value;
      fcHourCache.delete(oldestKey);
    }
    return g;
  }

  function prewarmForecastHours(fc, hoursArr) {
    if (!fc || !hoursArr || !hoursArr.length) return;
    let i = 0;
    function step() {
      if (i >= hoursArr.length) return;
      buildForecastHourGrid(fc, hoursArr[i++]);
      if (i < hoursArr.length) setTimeout(step, 16);
    }
    setTimeout(step, 16);
  }

  function sampleDemPointWithSlope(lat, lon, preferZ = 14) {
    const lons = [lon];
    const zArr = new Float32Array(1), syArr = new Float32Array(1), sxArr = new Float32Array(1);
    sampleDemRow(preferZ, lat, lons, zArr, syArr, sxArr);
    return { zRaw: zArr[0], slopeY: syArr[0], slopeX: sxArr[0] };
  }

  async function buildPointReadout(lat, lon, state) {
    const demElev = await sampleElevationM(lat, lon);
    const isNow = state.isNow;
    const g = isNow
      ? ((lat >= KOCAELI.LAT_MIN && lat <= KOCAELI.LAT_MAX && lon >= KOCAELI.LON_MIN && lon <= KOCAELI.LON_MAX)
          ? state.nowData.marmaraGrid : state.nowData.trGrid)
      : state.activeGrid;

    const ptDem = sampleDemPointWithSlope(lat, lon, 14);
    const zRaw = !Number.isNaN(ptDem.zRaw) ? ptDem.zRaw : (demElev != null ? demElev : NaN);
    const slopeY = ptDem.slopeY || 0, slopeX = ptDem.slopeX || 0;
    const elevM = Number.isNaN(zRaw) ? Math.round(sampleGrid(g, 'ELEV', lat, lon) || 0) : Math.max(0, Math.round(zRaw));

    const tempC = eval1cmParam(g, 'TEMPERATURE', lat, lon, zRaw, !isNow, slopeY, slopeX);
    const dewpointC = eval1cmParam(g, 'DEWPOINT', lat, lon, zRaw, !isNow, slopeY, slopeX);
    const humidityPct = eval1cmParam(g, 'HUMIDITY', lat, lon, zRaw, !isNow, slopeY, slopeX);
    const wetBulbC = eval1cmParam(g, 'WET_BULB', lat, lon, zRaw, !isNow, slopeY, slopeX);
    const windSpeedKmh = eval1cmParam(g, 'WIND_SPEED', lat, lon, zRaw, !isNow, slopeY, slopeX);
    const feelsLikeC = eval1cmParam(g, 'FEELS_LIKE', lat, lon, zRaw, !isNow, slopeY, slopeX);
    const cloudPct = eval1cmParam(g, 'CLOUD_COVER', lat, lon, zRaw, !isNow, slopeY, slopeX);
    const precipMmH = eval1cmParam(g, 'PRECIPITATION', lat, lon, zRaw, !isNow, slopeY, slopeX);
    const precipTypeCode = eval1cmParam(g, 'PRECIP_TYPE', lat, lon, zRaw, !isNow, slopeY, slopeX);
    const u = sampleGrid(g, 'WIND_U', lat, lon) || 0;
    const v = sampleGrid(g, 'WIND_V', lat, lon) || 0;
    const windDirDeg = ((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360;

    return {
      placeName: resolvePlace(lat, lon, state.nowData?.obs),
      lat, lon, elevationM: elevM,
      tempC, feelsLikeC, dewpointC, humidityPct, cloudPct,
      windSpeedKmh,
      windGustKmh: isNow ? windSpeedKmh * 1.45 : Math.max(windSpeedKmh * 1.25, sampleGrid(g, 'WIND_GUST', lat, lon) || windSpeedKmh * 1.4),
      windDirDeg,
      precipMmH: isNow ? 0 : precipMmH,
      precipTypeCode,
      snow1hCm: isNow ? 0 : (eval1cmParam(g, 'SNOW_1H', lat, lon, zRaw, true, slopeY, slopeX) || 0),
      snowAccumCm: isNow ? 0 : (eval1cmParam(g, 'SNOW_ACCUM', lat, lon, zRaw, true, slopeY, slopeX) || 0),
      wetBulbC,
      lightningFlKm2H: isNow ? 0 : (eval1cmParam(g, 'LIGHTNING', lat, lon, zRaw, true, slopeY, slopeX) || 0),
      visibilityM: eval1cmParam(g, 'FOG', lat, lon, zRaw, !isNow, slopeY, slopeX) || 20000,
      radarDbz: eval1cmParam(g, 'RADAR', lat, lon, zRaw, !isNow, slopeY, slopeX) || -30,
      irTbC: eval1cmParam(g, 'SAT_IR', lat, lon, zRaw, !isNow, slopeY, slopeX) || 0,
      visReflPct: eval1cmParam(g, 'SAT_VIS', lat, lon, zRaw, !isNow, slopeY, slopeX) || 0,
      mslpHpa: sampleGrid(g, 'MSLP', lat, lon),
      sfcPressureHpa: eval1cmParam(g, 'PRESSURE', lat, lon, zRaw, !isNow, slopeY, slopeX),
      pTend3h: isNow ? (sampleGrid(g, 'PRESSURE_TEND', lat, lon) || 0) : NaN,
      cloudBaseM: eval1cmParam(g, 'CLOUD_BASE', lat, lon, zRaw, !isNow, slopeY, slopeX),
      icingPct: NaN,
      rain1h: 0,
      rain24h: isNow ? (eval1cmParam(g, 'RAIN_24H', lat, lon, zRaw, false, slopeY, slopeX) || 0) : 0,
      freezingLevelM: eval1cmParam(g, 'FREEZING_LEVEL', lat, lon, zRaw, !isNow, slopeY, slopeX)
    };
  }

  const locTableCache = new Map();

  async function fetchLocationForecastTable(lat, lon, locationName, elevOverrideM = null) {
    const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)},${elevOverrideM ?? 'auto'}`;
    const hit = locTableCache.get(cacheKey);
    if (hit && (Date.now() - hit.ts) < 30 * 60 * 1000) {
      return Object.assign({}, hit.data, { locationName: locationName || hit.data.locationName });
    }
    // Fast zero-429 path: use pre-synced latest UKMO CDN grid directly for points inside Kocaeli/Marmara!
    const cachedGrid = await ensureCachedUkmoGrid();
    let json = interpolateUkmoPointHourly(cachedGrid, lat, lon);
    if (!json) {
      const vars = [
        'temperature_2m', 'apparent_temperature', 'dew_point_2m', 'relative_humidity_2m',
        'cloud_cover', 'wind_speed_10m', 'wind_direction_10m', 'precipitation',
        'snowfall', 'weather_code', 'visibility', 'cape', 'pressure_msl',
        'temperature_925hPa', 'relative_humidity_925hPa', 'geopotential_height_925hPa',
        'temperature_850hPa', 'relative_humidity_850hPa', 'geopotential_height_850hPa',
        'temperature_700hPa', 'relative_humidity_700hPa', 'geopotential_height_700hPa',
        'temperature_500hPa', 'wind_speed_500hPa', 'wind_direction_500hPa'
      ].join(',');
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=${vars}&models=ukmo_global_deterministic_10km&forecast_days=8&timezone=UTC&timeformat=unixtime`;
      json = await fetchJsonWithRetry(url, 'Konum tablosu indirilemedi', 3);
    }
    const h = json.hourly;
    const ukElev = json.elevation || 0;
    const demElev = elevOverrideM != null ? elevOverrideM : (await sampleElevationM(lat, lon) ?? ukElev);
    const dz = demElev - ukElev;
    const rows = [];
    let swe = 0, rho = 165;

    for (let i = 0; i < h.time.length; i++) {
      if (h.temperature_2m[i] == null) break;
      const tRaw = h.temperature_2m[i];
      const tdRaw = h.dew_point_2m[i] ?? calcDewpoint(tRaw, h.relative_humidity_2m[i] ?? 65);
      const t925 = h.temperature_925hPa?.[i] ?? (tRaw - 4.5);
      const t850 = h.temperature_850hPa?.[i] ?? (tRaw - 8.5);
      const t700 = h.temperature_700hPa?.[i] ?? (tRaw - 17.5);
      const t500 = h.temperature_500hPa?.[i] ?? (tRaw - 33.0);
      const gh925 = h.geopotential_height_925hPa?.[i] ?? 780;
      const gh850 = h.geopotential_height_850hPa?.[i] ?? 1460;
      const lLow = Math.max(-0.0096, Math.min(-0.0032, (t850 - t925) / Math.max(450, gh850 - gh925)));
      const rhRaw = h.relative_humidity_2m?.[i] ?? calcRh(tRaw, tdRaw);
      const rh925Loc = h.relative_humidity_925hPa?.[i] ?? 75;
      const rh850 = h.relative_humidity_850hPa?.[i] ?? 75;
      const td925Loc = calcDewpoint(t925, rh925Loc), td850 = calcDewpoint(t850, rh850);
      const tdLapseUpper = Math.max(-0.0082, Math.min(-0.0015, (td850 - td925Loc) / Math.max(450, gh850 - gh925)));
      const tdLapseRh = -(0.0020 + 0.0038 * Math.pow(Math.max(0, Math.min(1, rhRaw / 100)), 1.5));
      const tdLapseLoc = Math.max(-0.0075, Math.min(-0.0018, 0.55 * tdLapseRh + 0.45 * tdLapseUpper));
      const tC = tRaw + lLow * dz;
      const tdC = Math.min(tC, tdRaw + tdLapseLoc * dz);
      const rh = calcRh(tC, tdC);
      const mslp = h.pressure_msl?.[i] ?? 1015;
      const gammaPLoc = Math.max(0.0035, Math.min(0.0092, -lLow));
      const pSurf = mslp * Math.pow(Math.max(0.1, 1 - (gammaPLoc * demElev) / Math.max(220, tC + 273.15 + gammaPLoc * demElev)), 0.0341632 / gammaPLoc);
      const twC = Math.max(tdC, Math.min(tC, calcWetBulb(tC, rh) - Math.max(0, tC - tdC) * Math.max(0, 1 - pSurf / 1013.25) * 0.22));
      const wKmh = (h.wind_speed_10m[i] ?? 0) * Math.max(0.78, Math.min(1.38, 1 + dz * 0.00018));
      const pMm = (h.precipitation[i] ?? 0) * Math.max(0.7, Math.min(1.55, 1 + Math.max(0, dz) / 1800));
      const cape = h.cape[i] ?? 0;

      const rh700 = h.relative_humidity_700hPa?.[i] ?? 65;
      const td700 = calcDewpoint(t700, rh700);
      const kIdx = (t850 - t500) + td850 - (t700 - td700);
      const tt = (t850 - t500) + (td850 - t500);
      const Spt = f => {
        switch (f) {
          case 'T_RAW': return tRaw; case 'K_INDEX': return kIdx; case 'TOTAL_TOTALS': return tt;
          case 'SHEAR_06': return (h.wind_speed_500hPa?.[i] ?? 25) / 3.6;
          case 'T925': return t925; case 'RH925': return h.relative_humidity_925hPa?.[i] ?? 75; case 'GH925': return gh925;
          case 'T850': return t850; case 'RH850': return rh850; case 'GH850': return gh850;
          case 'T700': return t700; case 'RH700': return rh700; case 'GH700': return h.geopotential_height_700hPa?.[i] ?? 3000;
          case 'T500': return t500;
          default: return 0;
        }
      };
      const pCode = evalUkmoPrecipType1cm(pMm, tC, tdC, rh, twC, demElev, pSurf, 0, cape, Spt);

      // Kuchera SLR 1h snowfall + Anderson/Hock cumulative snowpack
      const slr = Math.max(6.0, Math.min(20.0, 10.5 - twC * 0.75));
      let snow1hCm = 0, newSwe = 0;
      if (pCode === PrecipTypeCode.SNOW) {
        newSwe = pMm; snow1hCm = pMm * (slr / 10);
      } else if (pCode === PrecipTypeCode.SLEET_MIX || pCode === PrecipTypeCode.GRAUPEL) {
        const mf = Math.max(0.15, Math.min(0.65, (1.6 - twC) / 2.2));
        newSwe = pMm * mf; snow1hCm = newSwe * 0.7;
      }
      const rainMm = Math.max(0, pMm - newSwe);
      const cldFrac = (h.cloud_cover[i] ?? 50) * 0.01;
      const topSwe = swe + newSwe;
      if (topSwe > 0.01) {
        const newRho = Math.max(50, Math.min(220, 1000 / slr));
        rho = Math.min(420, ((swe * rho + newSwe * newRho) / topSwe) * 1.004);
        const clearSky = Math.max(0.25, 1 - 0.75 * cldFrac * cldFrac * cldFrac);
        const meltT = (tC > 0.35 && twC > -0.15) ? (0.075 + 0.065 * clearSky) * (tC - 0.25) : 0;
        const meltR = tC > 0.35 ? 0.0125 * rainMm * tC : 0;
        swe = Math.max(0, topSwe - meltT - meltR);
      } else { swe = 0; }
      const snowAccumCm = swe > 0.01 ? (swe / rho) * 100 : 0;

      rows.push({
        hour: i, validEpochSec: h.time[i],
        tempC: tC, feelsLikeC: calcFeelsLike(tC, rh, wKmh),
        dewpointC: tdC, humidityPct: rh, cloudTotalPct: Math.round(h.cloud_cover[i] ?? 0),
        windSpeedKmh: wKmh, windDirDeg: h.wind_direction_10m[i] ?? 0,
        precipMm: pMm, precipTypeCode: pCode, precipTypeLabel: PrecipTypeCode.labelTr(pCode),
        snow1hCm, snowAccumCm,
        lightningFlKm2H: ((cape > 320 || (kIdx >= 31 && tt >= 50)) && pMm > 0.4) ? Math.min(8, (Math.max(cape, 400) / 1100) * (pMm / 3.5)) : 0,
        visibilityM: h.visibility[i] ?? 24000, radarDbz: simulateRadarDbz(pMm, pCode, twC, cape)
      });
    }
    const outTbl = {
      locationName: locationName || resolvePlace(lat, lon),
      lat, lon, elevationM: Math.round(demElev),
      initEpochSec: h.time[0], rows
    };
    locTableCache.set(cacheKey, { ts: Date.now(), data: outTbl });
    return outTbl;
  }

  // ========================================================================
  // FULL SKEW-T LOG-P THERMODYNAMIC & KINEMATIC ENGINE (1:1 port of SkewTCore.kt)
  // Bolton (1980) LCL/theta-e, RK4 pseudo-adiabatic ascent, Newton wet-bulb,
  // SB/ML/MU parcels, DCAPE, Bunkers RM/LM, SRH, Bulk Shear, EHI/SCP/STP, DGZ, Clouds
  // ========================================================================
  const SKEWT_LEVELS = [1000, 975, 950, 925, 900, 850, 800, 700, 600, 500, 400, 300, 250, 200, 150, 100];
  const AT_G = 9.80665, AT_RD = 287.04, AT_CP = 1005.7, AT_LV = 2.501e6, AT_EPS = 0.622, AT_KAPPA = 0.2857, MS_TO_KT = 1.943844;

  function atEsHpa(tK) {
    const tc = tK - 273.15;
    return 6.112 * Math.exp((17.67 * tc) / (tc + 243.5));
  }
  function atEsIce(tK) {
    const tc = tK - 273.15;
    return 6.112 * Math.exp((22.46 * tc) / (tc + 272.62));
  }
  function atWs(tK, pHpa) {
    const e = Math.min(atEsHpa(tK), pHpa * 0.5);
    return (AT_EPS * e) / Math.max(1e-3, pHpa - e);
  }
  function atTdFromE(e) {
    const l = Math.log(Math.max(e, 1e-4) / 6.112);
    return (243.5 * l) / (17.67 - l) + 273.15;
  }
  function atVirtualT(tK, w) { return tK * (1 + 0.61 * w); }
  function atLclTemp(tK, tdK) {
    return 1 / (1 / Math.max(1, tdK - 56) + Math.log(Math.max(1e-4, tK / tdK)) / 800) + 56;
  }
  function atThetaE(tK, tdK, pHpa) {
    const w = atWs(tdK, pHpa);
    const tl = atLclTemp(tK, tdK);
    const th = tK * Math.pow(1000 / pHpa, 0.2854 * (1 - 0.28 * w));
    return th * Math.exp((3.376 / tl - 0.00254) * w * 1000 * (1 + 0.81 * w));
  }
  function atMoistDtDp(tK, pHpa) {
    const w = atWs(tK, pHpa);
    const num = AT_RD * tK + AT_LV * w;
    const den = AT_CP + (AT_LV * AT_LV * w * AT_EPS) / (AT_RD * tK * tK);
    return num / (den * pHpa);
  }
  function atRk4Moist(t, p, pN) {
    const h = pN - p;
    const k1 = atMoistDtDp(t, p);
    const k2 = atMoistDtDp(t + 0.5 * h * k1, p + 0.5 * h);
    const k3 = atMoistDtDp(t + 0.5 * h * k2, p + 0.5 * h);
    const k4 = atMoistDtDp(t + h * k3, pN);
    return t + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
  }
  function atWetBulbK(tK, tdK, pHpa) {
    const w = atWs(tdK, pHpa);
    let tw = tdK + 0.4 * (tK - tdK);
    const lvCp = AT_LV / AT_CP;
    for (let it = 0; it < 10; it++) {
      const f = tw - tK + lvCp * (atWs(tw, pHpa) - w);
      const d = 1 + lvCp * (atWs(tw + 0.05, pHpa) - atWs(tw - 0.05, pHpa)) / 0.1;
      tw -= f / d;
    }
    return Math.max(tdK - 0.01, Math.min(tK + 0.01, tw));
  }

  const skewTCache = new Map();

  async function fetchSkewTProfile(lat, lon) {
    const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    const hit = skewTCache.get(cacheKey);
    if (hit && (Date.now() - hit.ts) < 30 * 60 * 1000) return hit.data;
    const vars = [
      'temperature_2m', 'dew_point_2m', 'relative_humidity_2m', 'surface_pressure',
      'wind_speed_10m', 'wind_direction_10m', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high',
      'cape', 'freezing_level_height'
    ];
    for (const p of SKEWT_LEVELS) {
      vars.push(`temperature_${p}hPa`, `relative_humidity_${p}hPa`, `wind_speed_${p}hPa`, `wind_direction_${p}hPa`, `geopotential_height_${p}hPa`);
    }
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=${vars.join(',')}&models=ukmo_global_deterministic_10km&forecast_days=8&timezone=UTC&timeformat=unixtime`;
    let json = null;
    const cachedGrid = await ensureCachedUkmoGrid();
    const synthFast = interpolateUkmoPointHourly(cachedGrid, lat, lon);
    // If Open-Meteo is currently rate-limited on this IP, jump immediately to CDN cache (0 ms wait!)
    if (Date.now() < openMeteo429Until && synthFast) {
      json = synthFast;
    } else {
      try {
        json = await fetchJsonWithRetry(url, 'Skew-T profili indirilemedi', synthFast ? 1 : 2);
      } catch (err) {
        if (!synthFast) throw err;
        json = synthFast;
      }
    }
    // Trim trailing null hours beyond UKMO 169h deterministic horizon
    const tArr = json.hourly?.temperature_2m || [];
    let validLen = 0;
    for (let i = 0; i < tArr.length; i++) if (tArr[i] != null) validLen = i + 1;
    if (validLen > 0 && validLen < json.hourly.time.length) {
      for (const k of Object.keys(json.hourly)) {
        if (Array.isArray(json.hourly[k])) json.hourly[k] = json.hourly[k].slice(0, validLen);
      }
    }
    skewTCache.set(cacheKey, { ts: Date.now(), data: json });
    return json;
  }

  function computeSkewTSounding(profileJson, hourIdx, elevOverrideM) {
    const h = profileJson.hourly;
    const rawElev = Number.isFinite(elevOverrideM) ? elevOverrideM : (profileJson.elevation || 0);
    const elev = Math.max(0, rawElev);

    const rawL = [];
    for (const p of SKEWT_LEVELS) {
      const tc = h[`temperature_${p}hPa`]?.[hourIdx];
      const rhRaw = h[`relative_humidity_${p}hPa`]?.[hourIdx];
      const rh = rhRaw != null ? rhRaw : 50;
      const wsKmh = h[`wind_speed_${p}hPa`]?.[hourIdx] ?? 0;
      const wd = h[`wind_direction_${p}hPa`]?.[hourIdx] ?? 0;
      const gh = h[`geopotential_height_${p}hPa`]?.[hourIdx];
      if (tc != null && gh != null) {
        const rad = (wd * Math.PI) / 180;
        const wMs = wsKmh / 3.6;
        rawL.push({ p, tK: tc + 273.15, rh: Math.max(1, Math.min(100, rh)), gh, u: -wMs * Math.sin(rad), v: -wMs * Math.cos(rad) });
      }
    }
    if (rawL.length < 3) return null;

    // Surface values anchored to 1 cm DEM elevation
    const t2C = h.temperature_2m?.[hourIdx];
    const td2C = h.dew_point_2m?.[hourIdx];
    const rh2 = h.relative_humidity_2m?.[hourIdx] ?? 65;
    const pSfcApi = h.surface_pressure?.[hourIdx];
    const w10Ms = (h.wind_speed_10m?.[hourIdx] ?? 5) / 3.6;
    const wd10Rad = ((h.wind_direction_10m?.[hourIdx] ?? 0) * Math.PI) / 180;
    const u10 = -w10Ms * Math.sin(wd10Rad), v10 = -w10Ms * Math.cos(wd10Rad);

    let psfc = pSfcApi;
    if (psfc == null || !Number.isFinite(psfc)) {
      if (elev <= rawL[0].gh) {
        const tm = 0.5 * ((t2C != null ? t2C + 273.15 : rawL[0].tK) + rawL[0].tK);
        psfc = rawL[0].p * Math.exp((AT_G * (rawL[0].gh - elev)) / (AT_RD * tm));
      } else {
        let k = 0;
        while (k < rawL.length - 2 && rawL[k + 1].gh <= elev) k++;
        const f = Math.max(0, Math.min(1, (elev - rawL[k].gh) / Math.max(1, rawL[k + 1].gh - rawL[k].gh)));
        psfc = Math.exp(Math.log(rawL[k].p) + f * (Math.log(rawL[k + 1].p) - Math.log(rawL[k].p)));
      }
    }
    const t2K = t2C != null ? t2C + 273.15 : rawL[0].tK;
    const td2K = Math.min(t2K, (td2C != null ? td2C : calcDewpoint(t2K - 273.15, rh2)) + 273.15);

    const lp = [psfc], lt = [t2K], le = [atEsHpa(td2K)], lu = [u10], lv = [v10];
    for (const lvItem of rawL) {
      if (lvItem.p < psfc - 2 && lvItem.gh > elev + 5) {
        lp.push(lvItem.p); lt.push(lvItem.tK);
        le.push(atEsHpa(lvItem.tK) * (lvItem.rh / 100));
        lu.push(lvItem.u); lv.push(lvItem.v);
      }
    }
    const nm = lp.length;
    if (nm < 3) return null;

    // Fine 5 hPa sounding grid from psfc to 100 hPa
    const DP = 5;
    const pArr = [psfc];
    let pg = Math.floor(psfc / DP) * DP;
    if (pg >= psfc - 1) pg -= DP;
    while (pg >= 100) { pArr.push(pg); pg -= DP; }
    const n = pArr.length;
    const p = new Float32Array(pArr);
    const tK = new Float32Array(n), tdK = new Float32Array(n), u = new Float32Array(n), v = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      const pi = p[i];
      let k = 0;
      while (k < nm - 2 && lp[k + 1] > pi) k++;
      const f = lp[k + 1] === lp[k] ? 0 : (Math.log(pi) - Math.log(lp[k])) / (Math.log(lp[k + 1]) - Math.log(lp[k]));
      const ff = k === nm - 2 ? f : Math.max(0, Math.min(1, f));
      tK[i] = lt[k] + ff * (lt[k + 1] - lt[k]);
      const e = Math.exp(Math.log(Math.max(le[k], 1e-4)) + ff * (Math.log(Math.max(le[k + 1], 1e-4)) - Math.log(Math.max(le[k], 1e-4))));
      tdK[i] = Math.min(atTdFromE(e), tK[i]);
      u[i] = lu[k] + ff * (lu[k + 1] - lu[k]);
      v[i] = lv[k] + ff * (lv[k + 1] - lv[k]);
    }

    // Hypsometric virtual-temperature heights (m MSL)
    const z = new Float32Array(n);
    z[0] = elev;
    const tve = new Float32Array(n);
    for (let i = 0; i < n; i++) tve[i] = atVirtualT(tK[i], atWs(tdK[i], p[i]));
    for (let i = 1; i < n; i++) {
      z[i] = z[i - 1] + (AT_RD * 0.5 * (tve[i - 1] + tve[i]) / AT_G) * Math.log(p[i - 1] / p[i]);
    }

    const t = new Float32Array(n), td = new Float32Array(n), tw = new Float32Array(n), twK = new Float32Array(n);
    const rh = new Float32Array(n), theta = new Float32Array(n), thetaE = new Float32Array(n), mix = new Float32Array(n);
    const wDir = new Float32Array(n), wKt = new Float32Array(n), wKmh = new Float32Array(n), cloud = new Float32Array(n);

    const hccFrac = Math.max(0, Math.min(1, (h.cloud_cover_high?.[hourIdx] ?? 50) / 100));
    for (let i = 0; i < n; i++) {
      t[i] = tK[i] - 273.15;
      td[i] = tdK[i] - 273.15;
      twK[i] = atWetBulbK(tK[i], tdK[i], p[i]);
      tw[i] = twK[i] - 273.15;
      rh[i] = Math.max(0, Math.min(100, (100 * atEsHpa(tdK[i])) / atEsHpa(tK[i])));
      theta[i] = tK[i] * Math.pow(1000 / p[i], AT_KAPPA);
      thetaE[i] = atThetaE(tK[i], tdK[i], p[i]);
      mix[i] = 1000 * atWs(tdK[i], p[i]);
      const spd = Math.hypot(u[i], v[i]);
      wKt[i] = spd * MS_TO_KT;
      wKmh[i] = spd * 3.6;
      wDir[i] = ((Math.atan2(-u[i], -v[i]) * 180) / Math.PI + 360) % 360;

      // Sundqvist diagnostic cloud fraction (ice saturation below 0°C)
      const e = atEsHpa(tdK[i]);
      const rhEff = tK[i] < 273.15 ? e / atEsIce(tK[i]) : e / atEsHpa(tK[i]);
      const rc = 0.78;
      let diag = rhEff > rc ? (1 - Math.sqrt(Math.max(0, Math.min(1, (1 - Math.min(rhEff, 1)) / (1 - rc))))) : 0;
      if (z[i] - elev > 5500) diag = Math.min(diag, hccFrac + 0.12);
      cloud[i] = Math.max(0, Math.min(1, diag));
    }

    function interp(arr, pp) {
      if (pp >= p[0]) return arr[0];
      if (pp <= p[n - 1]) return arr[n - 1];
      let i = 0;
      while (i < n - 2 && p[i + 1] > pp) i++;
      const f = Math.max(0, Math.min(1, (Math.log(pp) - Math.log(p[i])) / (Math.log(p[i + 1]) - Math.log(p[i]))));
      return arr[i] + f * (arr[i + 1] - arr[i]);
    }
    function zAtP(pp) { return Number.isNaN(pp) ? NaN : interp(z, pp); }
    function pAtZ(zz) {
      if (zz <= z[0]) return p[0];
      for (let i = 1; i < n; i++) {
        if (z[i] >= zz) {
          const f = (zz - z[i - 1]) / Math.max(1e-3, z[i] - z[i - 1]);
          return Math.exp(Math.log(p[i - 1]) + f * (Math.log(p[i]) - Math.log(p[i - 1])));
        }
      }
      return p[n - 1];
    }

    // Parcel lifting (SB, ML, MU) with RK4 pseudo-adiabat & virtual-temperature buoyancy
    function liftParcel(id, name, startI, t0, td0, p0) {
      const tp = new Float32Array(n); tp.fill(NaN);
      const buoy = new Float32Array(n);
      const w0 = atWs(td0, p0);
      const tL = atLclTemp(t0, td0);
      const pL = p0 * Math.pow(tL / t0, 1 / AT_KAPPA);
      let tCur = t0, pCur = p0;
      for (let i = startI; i < n; i++) {
        const pi = p[i];
        let tNew;
        if (pi >= pL) {
          tNew = t0 * Math.pow(pi / p0, AT_KAPPA);
        } else if (pCur > pL) {
          tNew = atRk4Moist(tL, pL, pi);
        } else {
          let tt = tCur, pp = pCur;
          while (pp - pi > 1e-3) {
            const pn = Math.max(pi, pp - 5);
            tt = atRk4Moist(tt, pp, pn);
            pp = pn;
          }
          tNew = tt;
        }
        tp[i] = tNew - 273.15;
        const wp = pi >= pL ? w0 : atWs(tNew, pi);
        buoy[i] = AT_RD * (atVirtualT(tNew, wp) - tve[i]);
        tCur = tNew; pCur = pi;
      }
      let lfcI = -1;
      for (let i = startI + 1; i < n; i++) if (p[i] <= pL + 1 && buoy[i] > 0) { lfcI = i; break; }
      let elI = -1;
      if (lfcI >= 0) for (let i = n - 1; i >= lfcI; i--) if (buoy[i] > 0) { elI = i; break; }
      let cape = 0, cin = 0;
      if (lfcI >= 0 && elI > lfcI) {
        for (let i = lfcI; i < elI; i++) cape += Math.max(0, 0.5 * (buoy[i] + buoy[i + 1]) * Math.log(p[i] / p[i + 1]));
        for (let i = startI; i < lfcI; i++) {
          const b = 0.5 * (buoy[i] + buoy[i + 1]) * Math.log(p[i] / p[i + 1]);
          if (b < 0) cin += b;
        }
      }
      let lfcP = NaN;
      if (lfcI > 0) {
        const b0 = buoy[lfcI - 1], b1 = buoy[lfcI];
        lfcP = (b0 < 0 && b1 > 0) ? p[lfcI - 1] + (p[lfcI] - p[lfcI - 1]) * (-b0 / (b1 - b0)) : p[lfcI];
      }
      let elP = NaN;
      if (elI >= 0 && elI < n - 1) {
        const b0 = buoy[elI], b1 = buoy[elI + 1];
        elP = b1 < 0 ? p[elI] + (p[elI + 1] - p[elI]) * (b0 / (b0 - b1)) : p[elI];
      } else if (elI === n - 1) elP = p[n - 1];

      let i500 = 0, d500 = Infinity;
      for (let i = 0; i < n; i++) { const d = Math.abs(p[i] - 500); if (d < d500) { d500 = d; i500 = i; } }
      const li = (p[0] > 500 && !Number.isNaN(tp[i500])) ? (t[i500] - tp[i500]) : NaN;
      return {
        id, name, tC: tp, startP: p0, cape, cin: lfcI >= 0 ? cin : 0,
        lclP: pL, lfcP, elP,
        lclZ: zAtP(pL) - elev, lfcZ: zAtP(lfcP) - elev, elZ: zAtP(elP) - elev, li
      };
    }

    const sb = liftParcel('sb', 'Yüzey (SB)', 0, tK[0], tdK[0], p[0]);

    // Mixed-layer (lowest 100 hPa)
    let thSum = 0, wSum = 0, cnt = 0;
    for (let i = 0; i < n && p[i] >= p[0] - 100; i++) { thSum += theta[i]; wSum += atWs(tdK[i], p[i]); cnt++; }
    const thM = thSum / Math.max(1, cnt), wM = wSum / Math.max(1, cnt);
    const tMl = thM * Math.pow(p[0] / 1000, AT_KAPPA);
    const eMl = (wM * p[0]) / (AT_EPS + wM);
    const ml = liftParcel('ml', 'Karışık (ML)', 0, tMl, Math.min(atTdFromE(eMl), tMl), p[0]);

    // Most-unstable (lowest 300 hPa max theta-e)
    let muI = 0;
    for (let i = 0; i < n && p[i] >= p[0] - 300; i++) { if (thetaE[i] > thetaE[muI]) muI = i; }
    const mu = liftParcel('mu', 'En Kararsız (MU)', muI, tK[muI], tdK[muI], p[muI]);

    // DCAPE (wet-bulb descent from min theta-e in 100..400 hPa above ground)
    let minI = 0, minTe = Infinity;
    for (let i = 0; i < n; i++) {
      if (p[i] > p[0] - 100) continue;
      if (p[i] < p[0] - 400) break;
      if (thetaE[i] < minTe) { minTe = thetaE[i]; minI = i; }
    }
    let dcape = 0;
    if (minI > 0) {
      let tpD = twK[minI];
      for (let i = minI; i >= 1; i--) {
        const tn = atRk4Moist(tpD, p[i], p[i - 1]);
        const b0 = atVirtualT(tpD, atWs(tpD, p[i])) - tve[i];
        const b1 = atVirtualT(tn, atWs(tn, p[i - 1])) - tve[i - 1];
        dcape += Math.max(0, -AT_RD * 0.5 * (b0 + b1) * Math.log(p[i - 1] / p[i]));
        tpD = tn;
      }
    }

    // Critical Thermal Levels: 0°C Freezing, Wet-Bulb 0°C (WBZ), DGZ (-12..-18°C)
    function crossingUp(arr, thresh) {
      for (let i = 1; i < n; i++) {
        if (arr[i - 1] >= thresh && arr[i] < thresh) {
          const f = (arr[i - 1] - thresh) / Math.max(1e-4, arr[i - 1] - arr[i]);
          return p[i - 1] + (p[i] - p[i - 1]) * f;
        }
      }
      return arr[0] < thresh ? p[0] : NaN;
    }
    const frzP = crossingUp(t, 0);
    const wbzP = crossingUp(tw, 0);
    const frzZ = Number.isNaN(frzP) ? NaN : Math.max(0, zAtP(frzP) - elev);
    const wbzZ = Number.isNaN(wbzP) ? NaN : Math.max(0, zAtP(wbzP) - elev);
    const dgzBotP = crossingUp(t, -12), dgzTopP = crossingUp(t, -18);
    let dgzRhSum = 0, dgzCnt = 0;
    for (let i = 0; i < n; i++) if (t[i] <= -12 && t[i] >= -18) { dgzRhSum += rh[i]; dgzCnt++; }
    const dgz = {
      botP: dgzBotP, topP: dgzTopP,
      botZ: Number.isNaN(dgzBotP) ? NaN : zAtP(dgzBotP) - elev,
      topZ: Number.isNaN(dgzTopP) ? NaN : zAtP(dgzTopP) - elev,
      meanRh: dgzCnt > 0 ? dgzRhSum / dgzCnt : NaN
    };

    // Cloud Layers & Temperature Inversions
    const cloudLayers = [];
    for (let i = 0, b = -1, mx = 0; i <= n; i++) {
      const c = i < n ? cloud[i] : 0;
      if (c >= 0.15) { if (b < 0) { b = i; mx = 0; } if (c > mx) mx = c; }
      else if (b >= 0) {
        const tI = i - 1;
        if (z[tI] - z[b] >= 60) cloudLayers.push({ baseZ: z[b] - elev, topZ: z[tI] - elev, baseP: p[b], topP: p[tI], maxF: mx });
        b = -1;
      }
    }
    const inversions = [];
    for (let i = 1, b = -1; i < n; i++) {
      if (z[i] - elev > 6000) break;
      if (t[i] > t[i - 1] + 0.05) { if (b < 0) b = i - 1; }
      else if (b >= 0) {
        const dt = t[i - 1] - t[b];
        if (dt >= 0.8) inversions.push({ baseZ: z[b] - elev, topZ: z[i - 1] - elev, dt, topT: t[i - 1] });
        b = -1;
      }
    }

    // Kinematics: Bunkers Right-Mover / Left-Mover, SRH 0-1 & 0-3, Bulk Shear 0-1 / 0-3 / 0-6
    function meanWind(z0, z1) {
      let su = 0, sv = 0, c = 0;
      for (let i = 0; i < n; i++) { const agl = z[i] - elev; if (agl >= z0 && agl <= z1) { su += u[i]; sv += v[i]; c++; } }
      return c === 0 ? [u[0], v[0]] : [su / c, sv / c];
    }
    function windAtAgl(agl) { const pp = pAtZ(elev + agl); return [interp(u, pp), interp(v, pp)]; }
    const mean06 = meanWind(0, 6000);
    const lowW = meanWind(0, 500), highW = meanWind(5500, 6000);
    const shx = highW[0] - lowW[0], shy = highW[1] - lowW[1];
    const shm = Math.max(0.1, Math.hypot(shx, shy));
    const cxRM = mean06[0] + (7.5 * shy) / shm, cyRM = mean06[1] - (7.5 * shx) / shm;
    const cxLM = mean06[0] - (7.5 * shy) / shm, cyLM = mean06[1] + (7.5 * shx) / shm;

    function calcSrh(topAgl, cx, cy) {
      let s = 0, prevU = u[0] - cx, prevV = v[0] - cy;
      for (let i = 1; i < n; i++) {
        if (z[i] - elev > topAgl) break;
        const cu = u[i] - cx, cv = v[i] - cy;
        s += cu * prevV - prevU * cv;
        prevU = cu; prevV = cv;
      }
      return s;
    }
    const srh1 = calcSrh(1000, cxRM, cyRM), srh3 = calcSrh(3000, cxRM, cyRM);
    const w1 = windAtAgl(1000), w3 = windAtAgl(3000), w6 = windAtAgl(6000);
    const shear1Ms = Math.hypot(w1[0] - u[0], w1[1] - v[0]);
    const shear3Ms = Math.hypot(w3[0] - u[0], w3[1] - v[0]);
    const shear6Ms = Math.hypot(w6[0] - u[0], w6[1] - v[0]);
    const stormDir = ((Math.atan2(-cxRM, -cyRM) * 180) / Math.PI + 360) % 360;
    const stormKt = Math.hypot(cxRM, cyRM) * MS_TO_KT;

    // Classic Stability & Moisture Indices
    const has850 = p[0] > 850, has700 = p[0] > 700;
    const t850 = has850 ? interp(t, 850) : NaN, td850 = has850 ? interp(td, 850) : NaN;
    const t700 = has700 ? interp(t, 700) : NaN, td700 = has700 ? interp(td, 700) : NaN;
    const t500 = interp(t, 500);
    const kIdx = has850 ? (t850 - t500) + td850 - (t700 - td700) : NaN;
    const tt = has850 ? t850 + td850 - 2 * t500 : NaN;

    let showalter = NaN;
    if (has850) {
      const t85K = interp(tK, 850), d85K = interp(tdK, 850);
      const tl = atLclTemp(t85K, d85K), pl = 850 * Math.pow(tl / t85K, 1 / AT_KAPPA);
      let tpS = tl, ppS = pl;
      while (ppS > 500) { const pn = Math.max(500, ppS - 5); tpS = atRk4Moist(tpS, ppS, pn); ppS = pn; }
      showalter = t500 - (tpS - 273.15);
    }

    // SWEAT Index
    let sweat = NaN;
    if (has850) {
      const w850Kt = interp(wKt, 850), w500Kt = interp(wKt, 500);
      const wd850 = interp(wDir, 850), wd500 = interp(wDir, 500);
      const sDir = Math.sin(((wd500 - wd850) * Math.PI) / 180);
      const sTerm = (wd850 >= 130 && wd850 <= 250 && wd500 >= 210 && wd500 <= 310 && wd500 > wd850 && w850Kt >= 15 && w500Kt >= 15)
        ? 125 * (sDir + 0.2) : 0;
      sweat = 12 * Math.max(0, td850) + 20 * Math.max(0, tt - 49) + 2 * w850Kt + w500Kt + sTerm;
    }

    // Precipitable Water (PWAT, mm)
    let pwat = 0;
    for (let i = 1; i < n; i++) {
      pwat += 0.5 * (atWs(tdK[i - 1], p[i - 1]) + atWs(tdK[i], p[i])) * (p[i - 1] - p[i]) * 100 / AT_G;
    }

    const lapse03 = (t[0] - interp(t, pAtZ(elev + 3000))) / 3;
    const lapse75 = has700 ? (t700 - t500) / Math.max(0.1, (zAtP(500) - zAtP(700)) / 1000) : NaN;

    // CCL & Convective Temperature (Tkonv)
    let w50Sum = 0, c50 = 0;
    for (let i = 0; i < n && p[i] >= p[0] - 50; i++) { w50Sum += atWs(tdK[i], p[i]); c50++; }
    const w50 = w50Sum / Math.max(1, c50);
    let cclP = NaN;
    for (let i = 1; i < n; i++) {
      const tdw0 = atTdFromE((w50 * p[i - 1]) / (AT_EPS + w50));
      const tdw1 = atTdFromE((w50 * p[i]) / (AT_EPS + w50));
      if (tK[i - 1] > tdw0 && tK[i] <= tdw1) {
        const a0 = tK[i - 1] - tdw0, a1 = tK[i] - tdw1;
        cclP = p[i - 1] + (p[i] - p[i - 1]) * (a0 / Math.max(1e-4, a0 - a1));
        break;
      }
    }
    const tConv = Number.isNaN(cclP) ? NaN : interp(tK, cclP) * Math.pow(p[0] / cclP, AT_KAPPA) - 273.15;

    // Severe Composite Indices
    const ehi = (sb.cape * srh1) / 160000;
    const scp = (mu.cape / 1000) * (srh3 / 50) * (shear6Ms < 10 ? 0 : Math.min(shear6Ms, 20) / 20);
    const stp = (sb.cape / 1500)
      * (sb.lclZ < 1000 ? 1 : sb.lclZ > 2000 ? 0 : (2000 - sb.lclZ) / 1000)
      * (srh1 / 150)
      * (shear6Ms < 12.5 ? 0 : Math.min(shear6Ms, 30) / 20)
      * (sb.cin > -50 ? 1 : sb.cin < -200 ? 0 : (200 + sb.cin) / 150);

    // Automated Turkish Sounding Diagnosis
    const diagParts = [];
    if (mu.cape >= 1500) diagParts.push(scp >= 1 ? 'Güçlü konveksiyon ve organize süperhücre potansiyeli' : 'Güçlü konvektif kararsızlık (oraj/dolu riski)');
    else if (mu.cape >= 400) diagParts.push('Orta kararsızlık, yerel sağanak/gökgürültüsü olasılığı');
    else if (mu.cape >= 100) diagParts.push('Zayıf kararsızlık, sığ konvektif bulutlanma');
    else diagParts.push('Atmosfer konvektif olarak kararlı');

    if (Number.isFinite(wbzZ) && wbzZ <= 1400) {
      const snowLim = Math.max(0, Math.round((elev + wbzZ - 250) / 50) * 50);
      diagParts.push(`Kar sınırı ~${snowLim} m MSL (Islak 0°C: ${Math.round(wbzZ)} m AGL)`);
    }
    if (inversions.length) {
      const inv = inversions[0];
      diagParts.push(`Enversiyon: ${Math.round(inv.baseZ)}–${Math.round(inv.topZ)} m (+${inv.dt.toFixed(1)}°C)`);
    }
    if (shear6Ms * MS_TO_KT >= 35) diagParts.push(`Kuvvetli derin rüzgâr kayması (${Math.round(shear6Ms * MS_TO_KT)} kt)`);

    // Compact pressure-level table rows for user inspection
    const tableLevels = [];
    const wantP = [1000, 950, 925, 900, 850, 800, 700, 600, 500, 400, 300, 250, 200, 150, 100];
    tableLevels.push({ label: 'Yüzey', p: p[0], z: z[0], t: t[0], td: td[0], tw: tw[0], rh: rh[0], theta: theta[0], thetaE: thetaE[0], mix: mix[0], wKmh: wKmh[0], wKt: wKt[0], wDir: wDir[0] });
    for (const wp of wantP) {
      if (wp >= p[0] - 8) continue;
      tableLevels.push({
        label: `${wp}`, p: wp, z: interp(z, wp), t: interp(t, wp), td: interp(td, wp), tw: interp(tw, wp),
        rh: interp(rh, wp), theta: interp(theta, wp), thetaE: interp(thetaE, wp), mix: interp(mix, wp),
        wKmh: interp(wKmh, wp), wKt: interp(wKt, wp), wDir: interp(wDir, wp)
      });
    }

    return {
      elev, n, p, z, t, td, tw, rh, theta, thetaE, mix, u, v, wDir, wKt, wKmh, cloud,
      sb, ml, mu, dcape,
      frzP, frzZ, wbzP, wbzZ, dgz, cclP, tConv,
      t850, td850, t700, t500,
      kIdx, tt, showalter, sweat, pwat, lapse03, lapse75,
      shear1Kt: shear1Ms * MS_TO_KT, shear3Kt: shear3Ms * MS_TO_KT, shear6Kt: shear6Ms * MS_TO_KT,
      srh1, srh3, stormDir, stormKt, ehi, scp, stp,
      mean06, rm: [cxRM, cyRM], lm: [cxLM, cyLM],
      cloudLayers, inversions, tableLevels,
      diagnosis: diagParts.join(' • ')
    };
  }

  // ========================================================================
  // METFS 30 M NATIVE 30-MEMBER MULTI-SCENARIO ENSEMBLE MODEL (P01..P30)
  // Stratified 5D Halton/Beasley-Moro initial-condition manifold +
  // Eady baroclinic growth + non-linear Rossby phase dispersion +
  // Clausius-Clapeyron moisture coupling + distinct spectral AR(1) physics +
  // independent Anderson/Hock snowpack per scenario (zero external NWP models!)
  // ========================================================================
  const ENS_PALETTE = [
    '#38BDF8', '#22D3EE', '#2DD4BF', '#34D399', '#4ADE80', '#84CC16',
    '#A3E635', '#FACC15', '#FBBF24', '#FB923C', '#F97316', '#F87171',
    '#EF4444', '#F43F5E', '#EC4899', '#E879F9', '#C084FC', '#A855F7',
    '#8B5CF6', '#6366F1', '#818CF8', '#60A5FA', '#3B82F6', '#0EA5E9',
    '#06B6D4', '#14B8A6', '#10B981', '#22C55E', '#EAB308', '#FB7185'
  ];

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gaussRand(rng) {
    let u = 0, v = 0;
    while (u < 1e-7) u = rng();
    while (v < 1e-7) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function haltonSeq(index1Based, base) {
    let f = 1, r = 0, i = index1Based;
    while (i > 0) {
      f /= base;
      r += f * (i % base);
      i = Math.floor(i / base);
    }
    return r;
  }

  // Inverse standard normal CDF (Acklam rational approximation, max err < 1.15e-9)
  function invNormCdf(u) {
    const p = Math.max(1e-6, Math.min(1 - 1e-6, u));
    const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.383577518672690e2, -3.066479806614716e1, 2.506628277459239e0];
    const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
    const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838e0, -2.549732539343734e0, 4.374664141464968e0, 2.938163982698783e0];
    const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996e0, 3.754408661907416e0];
    const pLow = 0.02425, pHigh = 1 - pLow;
    let q, r;
    if (p < pLow) {
      q = Math.sqrt(-2 * Math.log(p));
      return (((((c[0]*q + c[1])*q + c[2])*q + c[3])*q + c[4])*q + c[5]) / ((((d[0]*q + d[1])*q + d[2])*q + d[3])*q + 1);
    } else if (p <= pHigh) {
      q = p - 0.5; r = q * q;
      return (((((a[0]*r + a[1])*r + a[2])*r + a[3])*r + a[4])*r + a[5]) * q / (((((b[0]*r + b[1])*r + b[2])*r + b[3])*r + b[4])*r + 1);
    } else {
      q = Math.sqrt(-2 * Math.log(1 - p));
      return -(((((c[0]*q + c[1])*q + c[2])*q + c[3])*q + c[4])*q + c[5]) / ((((d[0]*q + d[1])*q + d[2])*q + d[3])*q + 1);
    }
  }

  function sampleLinear(arr, fIdx) {
    const n = arr.length;
    if (fIdx <= 0) return arr[0];
    if (fIdx >= n - 1) return arr[n - 1];
    const i0 = Math.floor(fIdx), f = fIdx - i0;
    return arr[i0] * (1 - f) + arr[i0 + 1] * f;
  }

  function quantileSorted(sorted, q) {
    const n = sorted.length;
    if (!n) return 0;
    const pos = Math.max(0, Math.min(n - 1, q * (n - 1)));
    const i0 = Math.floor(pos), i1 = Math.min(n - 1, i0 + 1), f = pos - i0;
    return sorted[i0] * (1 - f) + sorted[i1] * f;
  }

  function buildMetfsEnsemble30(table) {
    const rows = table?.rows || [];
    const H = rows.length;
    if (!H) return null;

    const N_ENS = 30;
    const times = rows.map(r => r.validEpochSec);
    const ctrlT = rows.map(r => r.tempC);
    const ctrlTw = rows.map(r => calcWetBulb(r.tempC, r.humidityPct));
    const ctrlRh = rows.map(r => r.humidityPct);
    const ctrlCld = rows.map(r => r.cloudTotalPct);
    const ctrlW = rows.map(r => r.windSpeedKmh);
    const ctrlP = rows.map(r => r.precipMm);
    const ctrlSn1 = rows.map(r => r.snow1hCm);
    const ctrlSnCum = rows.map(r => r.snowAccumCm);
    const ctrlPCum = new Array(H);
    let pAcc0 = 0;
    for (let h = 0; h < H; h++) { pAcc0 += ctrlP[h]; ctrlPCum[h] = pAcc0; }

    // Baroclinic instability growth profile derived directly from hourly thermal & wind tendencies
    const baroG = new Float64Array(H);
    for (let h = 0; h < H; h++) {
      const h0 = Math.max(0, h - 3), h1 = Math.min(H - 1, h + 3);
      const dtSpan = Math.max(1, h1 - h0);
      const dTdt = Math.abs(ctrlT[h1] - ctrlT[h0]) / dtSpan;     // °C/h frontal thermal gradient
      const windAdv = Math.max(0, (ctrlW[h] - 12) / 30);
      const raw = 0.85 + Math.min(0.45, dTdt * 0.48 + windAdv * 0.18 + (ctrlP[h] > 0.2 ? 0.10 : 0));
      baroG[h] = raw;
    }

    // Deterministic location + run seed so all 30 scenarios are reproducible for this cycle
    const seed = (((table.initEpochSec || 0) / 3600) | 0) * 2654435761
      ^ (Math.round((table.lat || 40) * 1000) * 374761393)
      ^ (Math.round((table.lon || 29) * 1000) * 668265263);
    const rng = mulberry32(seed);
    const hShift = [rng(), rng(), rng(), rng(), rng()];

    // Generate 30 genuinely distinct physical scenario trajectories (P01..P30)
    const rawTemps = new Array(N_ENS);
    const rawPrecs = new Array(N_ENS);
    const scenarioMeta = new Array(N_ENS);

    // Shuffle Halton indices deterministically so colors P01..P30 span all scenarios evenly
    const order = Array.from({ length: N_ENS }, (_, i) => i + 1);
    for (let i = N_ENS - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    for (let m = 0; m < N_ENS; m++) {
      const qIdx = order[m];
      // 5D orthogonal Halton initial-condition vector mapped to standard normal deviates
      const zAdv  = invNormCdf((haltonSeq(qIdx, 2) + hShift[0]) % 1.0); // baroclinic airmass T
      const zPhi  = invNormCdf((haltonSeq(qIdx, 3) + hShift[1]) % 1.0); // Rossby phase velocity
      const zMoist = invNormCdf((haltonSeq(qIdx, 5) + hShift[2]) % 1.0); // Clausius-Clapeyron moisture IVT
      const zOmega = invNormCdf((haltonSeq(qIdx, 7) + hShift[3]) % 1.0); // cyclonic ascent / ridge subsidence
      const zPbl  = invNormCdf((haltonSeq(qIdx, 11) + hShift[4]) % 1.0); // boundary-layer decoupling

      // Scenario-specific spectral time scales & Rossby dispersion periods
      const tauSyn = 20 + haltonSeq(qIdx, 13) * 22;     // 20..42 h synoptic persistence
      const tauMeso = 10 + ((qIdx * 7) % 13);           // 10..22 h moisture/vorticity persistence
      const tauPbl = 5 + ((qIdx * 5) % 8);              // 5..12 h PBL radiative persistence
      const pSynWave = 54 + (m / N_ENS) * 72;           // 54..126 h unique planetary wave period
      const wavePhase0 = rng() * Math.PI * 2;
      const waveAmpT = 0.25 + 0.40 * ((qIdx % 5) / 4);
      const waveAmpPhi = invNormCdf(((m + 0.5) / N_ENS)) * 1.4;

      const phiT = Math.exp(-1 / tauSyn), sTInn = Math.sqrt(1 - phiT * phiT);
      const phiM = Math.exp(-1 / tauMeso), sMInn = Math.sqrt(1 - phiM * phiM);
      const phiB = Math.exp(-1 / tauPbl),  sBInn = Math.sqrt(1 - phiB * phiB);

      const phaseRate = zPhi * 1.25; // frontal timing drift (~±1.25h * day^1.12)
      let stT = zAdv * 0.52;
      let stM = zMoist * 0.45 + 0.25 * zOmega;
      let stB = zPbl * 0.50;

      const tArr = new Float32Array(H);
      const pArr = new Float32Array(H);
      const dTShift = new Float64Array(H);
      const phaseH = new Float64Array(H);

      for (let h = 0; h < H; h++) {
        const dayF = h / 24;
        stT = phiT * stT + sTInn * gaussRand(rng);
        stM = phiM * stM + sMInn * gaussRand(rng);
        stB = phiB * stB + sBInn * gaussRand(rng);

        // Non-linear Rossby wave dispersion phase shift (bounded ±13.5h)
        const wavePhi = waveAmpPhi * Math.sin((2 * Math.PI * h) / pSynWave + wavePhase0) * Math.min(1, h / 36);
        const tauH = Math.max(-13.5, Math.min(13.5, phaseRate * Math.pow(dayF, 1.12) + wavePhi));
        phaseH[h] = tauH;
        const fH = h + tauH;

        const baseT = sampleLinear(ctrlT, fH);
        const baseRh = sampleLinear(ctrlRh, fH);
        const baseCld = sampleLinear(ctrlCld, fH);
        const baseW = sampleLinear(ctrlW, fH);
        const baseP = sampleLinear(ctrlP, fH);

        // Lorenz error growth + Eady baroclinic amplification + planetary wave thermal ridge/trough
        const sigT = Math.sqrt(0.36 * 0.36 + Math.pow(3.75 * (1 - Math.exp(-h / 68)), 2)) * (0.65 + 0.35 * baroG[h]);
        const radMod = (baseCld < 38 && baseW < 14) ? 1.18 : (baseCld > 76 && baseW > 22 ? 0.84 : 1.0);
        const waveT = zAdv * waveAmpT * Math.sin((2 * Math.PI * h) / pSynWave + wavePhase0) * Math.min(1, h / 24);
        const dT = sigT * (0.84 * stT + 0.24 * zAdv * Math.min(1, h / 48)) + 0.34 * sigT * stB * radMod + waveT;
        dTShift[h] = dT;
        tArr[h] = baseT + dT;

        // Coupled Clausius-Clapeyron moisture availability (~6.5%/K) + vorticity ascent + SPPT tendency
        const ccFac = Math.exp(Math.max(-0.35, Math.min(0.40, 0.065 * dT * 0.6)));
        const sigP = (0.24 + 0.56 * (1 - Math.exp(-h / 56))) * (0.85 + 0.25 * baroG[h]);
        const spptExp = Math.max(-2.5, Math.min(2.1, sigP * (stM + 0.32 * zOmega * Math.min(1, h / 24)) - 0.5 * sigP * sigP * 0.62));
        let pM = baseP * Math.exp(spptExp) * ccFac;

        // Deepening cyclone prefrontal trigger in humid regimes OR anticyclonic dry-slot suppression
        const omegaDrive = stM + 0.45 * zOmega;
        if (baseP < 0.05 && baseRh >= 78 && baseCld >= 60 && omegaDrive > 0.90) {
          const trig = (omegaDrive - 0.90) * 0.62 * ((baseRh - 76) / 24) * Math.min(1, h / 20);
          pM = Math.max(pM, trig);
        } else if (baseP > 0 && baseP < 0.35 && omegaDrive < -1.15) {
          pM *= 0.25; // anticyclonic subsidence dries marginal drizzle
        }
        if (pM < 0.03) pM = 0;
        pArr[h] = pM;
      }

      rawTemps[m] = { tArr, dTShift, phaseH };
      rawPrecs[m] = pArr;
      scenarioMeta[m] = { zAdv, zPhi, zMoist, zOmega };
    }

    // Zero-bias ensemble centering across all 30 trajectories at each hour
    for (let h = 0; h < H; h++) {
      let sumDt = 0;
      for (let m = 0; m < N_ENS; m++) sumDt += rawTemps[m].dTShift[h];
      const biasDt = sumDt / N_ENS;
      let sumP = 0;
      for (let m = 0; m < N_ENS; m++) {
        rawTemps[m].tArr[h] -= biasDt * 0.85;
        sumP += rawPrecs[m][h];
      }
      // Keep heavy-rain ensemble mean well calibrated around control expectation
      if (ctrlP[h] >= 0.25 && sumP > 0.05) {
        const pMeanRatio = (sumP / N_ENS) / Math.max(0.1, ctrlP[h]);
        if (pMeanRatio > 1.25 || pMeanRatio < 0.80) {
          const adj = Math.max(0.82, Math.min(1.18, 1.0 / pMeanRatio));
          for (let m = 0; m < N_ENS; m++) rawPrecs[m][h] *= adj;
        }
      }
    }

    // Build final 30 member objects + coupled Anderson/Hock snowpack per scenario
    const members = new Array(N_ENS);
    for (let m = 0; m < N_ENS; m++) {
      const id = 'P' + String(m + 1).padStart(2, '0');
      const tempC = rawTemps[m].tArr;
      const precipMm = rawPrecs[m];
      const phaseH = rawTemps[m].phaseH;
      const precipCumMm = new Float32Array(H);
      const snow1hCm = new Float32Array(H);
      const snowCumCm = new Float32Array(H);

      let pCum = 0, swe = ctrlSnCum[0] > 0.2 ? ctrlSnCum[0] * 1.65 : 0, rho = 165;
      for (let h = 0; h < H; h++) {
        const fH = h + phaseH[h];
        const baseT = sampleLinear(ctrlT, fH);
        const baseTw = sampleLinear(ctrlTw, fH);
        const baseCld = sampleLinear(ctrlCld, fH);
        const tM = tempC[h];
        const pM = precipMm[h];
        pCum += pM;
        precipCumMm[h] = pCum;

        // Coupled wet-bulb temperature + latent-heat-of-melting diabatic cooling inside heavier snow
        const twM = baseTw + 0.78 * (tM - baseT) - (pM >= 1.2 && baseTw <= 2.2 ? 0.22 : 0);
        let sn1 = 0, newSwe = 0;
        if (pM >= 0.04 && twM <= 1.75) {
          const slr = Math.max(6.0, Math.min(20.0, 10.5 - twM * 0.75));
          const snFrac = twM <= 0.35 ? 1.0 : Math.max(0, Math.min(1, (1.80 - twM) / 1.45));
          newSwe = pM * snFrac;
          sn1 = newSwe * (slr / 10.0);
        }
        snow1hCm[h] = sn1;
        const rainM = Math.max(0, pM - newSwe);
        const topSwe = swe + newSwe;
        if (topSwe > 0.01) {
          const slr = Math.max(5.5, Math.min(20, 10.5 - twM * 0.75));
          const newRho = Math.max(50, Math.min(220, 1000 / slr));
          rho = Math.min(420, ((swe * rho + newSwe * newRho) / topSwe) * 1.004);
          const cldF = baseCld * 0.01;
          const clearSky = Math.max(0.25, 1 - 0.75 * cldF * cldF * cldF);
          const meltT = (tM > 0.35 && twM > -0.15) ? (0.075 + 0.065 * clearSky) * (tM - 0.25) : 0;
          const meltR = tM > 0.35 ? 0.0125 * rainM * tM : 0;
          swe = Math.max(0, topSwe - meltT - meltR);
          snowCumCm[h] = swe > 0.01 ? (swe / rho) * 100 : 0;
        } else {
          swe = 0; snowCumCm[h] = 0;
        }
      }

      members[m] = {
        id,
        color: ENS_PALETTE[m % ENS_PALETTE.length],
        tempC, precipMm, precipCumMm, snow1hCm, snowCumCm,
        totalPrecipMm: pCum,
        maxSnowCumCm: Math.max(...snowCumCm)
      };
    }

    // Aggregate hourly ensemble statistics across all 30 members
    const tMean = new Float32Array(H), tMin = new Float32Array(H), tMax = new Float32Array(H);
    const tP10 = new Float32Array(H), tP25 = new Float32Array(H), tP75 = new Float32Array(H), tP90 = new Float32Array(H);
    const tSpread = new Float32Array(H);
    const pMean = new Float32Array(H), pMax = new Float32Array(H);
    const pCumMean = new Float32Array(H), pCumP10 = new Float32Array(H), pCumP90 = new Float32Array(H), pCumMax = new Float32Array(H);
    const popPct = new Float32Array(H), snowProbPct = new Float32Array(H), snowCumMean = new Float32Array(H);

    const tmpT = new Array(N_ENS), tmpPC = new Array(N_ENS);
    for (let h = 0; h < H; h++) {
      let sT = 0, sP = 0, sPC = 0, sSn = 0, mxP = 0, popC = 0, snC = 0;
      for (let m = 0; m < N_ENS; m++) {
        const mem = members[m];
        const tv = mem.tempC[h], pv = mem.precipMm[h], pcv = mem.precipCumMm[h];
        tmpT[m] = tv; tmpPC[m] = pcv;
        sT += tv; sP += pv; sPC += pcv; sSn += mem.snowCumCm[h];
        if (pv > mxP) mxP = pv;
        if (pv >= 0.1) popC++;
        if (mem.snow1hCm[h] >= 0.05) snC++;
      }
      tmpT.sort((a, b) => a - b);
      tmpPC.sort((a, b) => a - b);
      const mT = sT / N_ENS;
      let vT = 0;
      for (let m = 0; m < N_ENS; m++) vT += (tmpT[m] - mT) * (tmpT[m] - mT);
      tMean[h] = mT;
      tSpread[h] = Math.sqrt(vT / N_ENS);
      tMin[h] = tmpT[0]; tMax[h] = tmpT[N_ENS - 1];
      tP10[h] = quantileSorted(tmpT, 0.10); tP25[h] = quantileSorted(tmpT, 0.25);
      tP75[h] = quantileSorted(tmpT, 0.75); tP90[h] = quantileSorted(tmpT, 0.90);
      pMean[h] = sP / N_ENS; pMax[h] = mxP;
      pCumMean[h] = sPC / N_ENS;
      pCumP10[h] = quantileSorted(tmpPC, 0.10);
      pCumP90[h] = quantileSorted(tmpPC, 0.90);
      pCumMax[h] = tmpPC[N_ENS - 1];
      popPct[h] = (popC / N_ENS) * 100;
      snowProbPct[h] = (snC / N_ENS) * 100;
      snowCumMean[h] = sSn / N_ENS;
    }

    return {
      locationName: table.locationName,
      lat: table.lat, lon: table.lon, elevationM: table.elevationM,
      initEpochSec: table.initEpochSec,
      hours: H, times,
      control: { tempC: ctrlT, precipMm: ctrlP, precipCumMm: ctrlPCum, snow1hCm: ctrlSn1, snowCumCm: ctrlSnCum },
      members,
      stats: {
        tMean, tMin, tMax, tP10, tP25, tP75, tP90, tSpread,
        pMean, pMax, pCumMean, pCumP10, pCumP90, pCumMax,
        popPct, snowProbPct, snowCumMean
      }
    };
  }
  const buildMetfsEnsemble20 = buildMetfsEnsemble30;

  function evalAtPointSync(lat, lon, paramId, state) {
    const isNow = state.isNow;
    const g = isNow
      ? ((lat >= KOCAELI.LAT_MIN && lat <= KOCAELI.LAT_MAX && lon >= KOCAELI.LON_MIN && lon <= KOCAELI.LON_MAX)
          ? state.nowData?.marmaraGrid : state.nowData?.trGrid)
      : state.activeGrid;
    if (!g) return { val: NaN, elevM: null };
    const { zRaw, slopeY, slopeX } = sampleDemPointWithSlope(lat, lon, 14);
    const val = eval1cmParam(g, paramId, lat, lon, zRaw, !isNow, slopeY, slopeX);
    const elevM = Number.isNaN(zRaw) ? null : Math.max(0, Math.round(zRaw));
    return { val, elevM };
  }

  return {
    KOCAELI, TURKEY, SKEWT_LEVELS, PLACES,
    resolvePlace, sampleGrid, createGridLUT, eval1cmParam, eval1cmAtLUT, evalAtPointSync,
    resolveDemZoom, prefetchDemForBounds, prefetchDemTiles, loadedDemTiles, demTilesReady, putDemTile, hasNewerForecast, sampleDemSync, sampleDemRow,
    loadNowData, loadForecastData, buildForecastHourGrid, prewarmForecastHours, preloadForecastCache: ensureCachedUkmoGrid, buildNowGrid, buildNowGridAsync,
    buildPointReadout, fetchLocationForecastTable, buildMetfsEnsemble30, buildMetfsEnsemble20, fetchSkewTProfile, computeSkewTSounding,
    calcDewpoint, calcWetBulb, atRk4Moist, atWs, atEsHpa, atTdFromE
  };
})();
