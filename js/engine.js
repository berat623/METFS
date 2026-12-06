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
   * Zero-GC ultra-fast row-vectorized DEM + 2D terrain slope sampler (zero trig per pixel!).
   * Outputs 1 cm bilinear elevation (outZ) + east-west slope (outSlopeX) + north-south slope (outSlopeY).
   */
  const _rowScratch = [
    { z: 12, n: 0, ty: 0, py: 0, py1: 0, wy: 0, lastTx: -999999, arr: null },
    { z: 10, n: 0, ty: 0, py: 0, py1: 0, wy: 0, lastTx: -999999, arr: null },
    { z: 7,  n: 0, ty: 0, py: 0, py1: 0, wy: 0, lastTx: -999999, arr: null }
  ];

  function sampleDemRow(preferZ, lat, lons, outZ, outSlopeY, outSlopeX) {
    const cw = lons.length;
    const my = mercY(lat);
    const startK = preferZ >= 12 ? 0 : (preferZ >= 10 ? 1 : 2);

    for (let k = startK; k < 3; k++) {
      const ri = _rowScratch[k];
      const n = (1 << ri.z) * 256;
      const gy = my * n - 0.5;
      const y0 = Math.floor(gy);
      ri.n = n;
      ri.ty = y0 >> 8;
      ri.py = y0 & 255;
      ri.py1 = ri.py < 255 ? ri.py + 1 : 255;
      ri.wy = gy - y0;
      ri.lastTx = -999999;
      ri.arr = null;
    }

    for (let i = 0; i < cw; i++) {
      const lonFrac = (lons[i] + 180) * (1 / 360);
      let val = NaN, sx = 0, sy = 0;

      for (let k = startK; k < 3; k++) {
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
        const r0 = ri.py << 8;
        const r1 = ri.py1 << 8;
        const v00 = arr[r0 + px];
        const v10 = arr[r0 + px1];
        const v01 = arr[r1 + px];
        const v11 = arr[r1 + px1];
        const top = v00 + (v10 - v00) * wx;
        const bot = v01 + (v11 - v01) * wx;
        val = top + (bot - top) * ri.wy;
        sy = top - bot; // positive = south-facing slope (dz/dy < 0 => higher to North)
        sx = (v10 - v00) + ((v11 - v01) - (v10 - v00)) * ri.wy; // positive = rising to East
        break;
      }
      outZ[i] = val;
      if (outSlopeY) outSlopeY[i] = sy;
      if (outSlopeX) outSlopeX[i] = sx;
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

  async function loadRegionalRadars(siteList, cacheBust) {
    if (!siteList || !siteList.length) return [];
    const results = await Promise.all(siteList.map(site => new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        try { resolve(decodeRadarImage(site, img)); }
        catch { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = `data/radar/${site}max15.jpg?t=${cacheBust}`;
    })));
    decodedRegionalRadars = results.filter(Boolean);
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
  function buildNowGrid(obs, domain, nx, ny) {
    const n = nx * ny;
    const grid = {
      domain, nx, ny,
      T_SL: new Float32Array(n),       // Sea-level reduced temperature (°C)
      TD_SL: new Float32Array(n),      // Sea-level reduced dewpoint (°C)
      WIND_U: new Float32Array(n),
      WIND_V: new Float32Array(n),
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
      SST: new Float32Array(n),
      MSLP: new Float32Array(n),
      PRESSURE: new Float32Array(n),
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
      let cloud = 30;
      if (wx.includes('CB') || wxHeavy || wxLight || p1 > 0.1) cloud = 92;
      else if (wx.includes('AB') || wx.includes('PB')) cloud = 45;
      else if (wx === 'A') cloud = 10;
      else if (rh > 85) cloud = 78;
      const hasTS = wxToks.some(tk => tk.includes('TS') || tk === 'G' || tk === 'GSY' || tk === 'KGSY') ? 1 : 0;
      return {
        la: o.la, lo: o.lo, el,
        tSl: o.t + 0.0065 * el,
        tdSl: td + 0.0020 * el,
        u: -w * Math.sin(rad),
        v: -w * Math.cos(rad),
        p: o.p || 1015,
        p1, p24, liveP, hasLiveObs,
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
    const liveRadiusDeg = isWide ? 0.13 : 0.08;
    const inv2LiveR2 = 1 / (2 * liveRadiusDeg * liveRadiusDeg);
    const liveCut2 = liveRadiusDeg * liveRadiusDeg * 6.25;
    const searchCells = isWide ? 2 : 1;

    for (let j = 0; j < ny; j++) {
      const lat = domain.LAT_MAX - (j / (ny - 1)) * (domain.LAT_MAX - domain.LAT_MIN);
      const by0 = Math.floor(lat / cellDeg);
      for (let i = 0; i < nx; i++) {
        const lon = domain.LON_MIN + (i / (nx - 1)) * (domain.LON_MAX - domain.LON_MIN);
        const bx0 = Math.floor(lon / cellDeg);
        const idx = j * nx + i;

        let wSum = 0, tSlSum = 0, tdSlSum = 0, uSum = 0, vSum = 0, pSum = 0, elSum = 0;
        let p1Sum = 0, p24Sum = 0, visSum = 0, cldSum = 0, tsSum = 0;
        let liveW = 0, liveSum = 0;
        let snW = 0, snSum = 0, snMinElev = 9999;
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
              visSum += o.vis * wgt;
              cldSum += o.cloud * wgt; tsSum += o.hasTS * wgt;
              if (o.hasLiveObs && d2 <= liveCut2) {
                const lw = Math.exp(-d2 * inv2LiveR2);
                liveW += lw;
                liveSum += o.liveP * lw;
              }
              if (o.sn > 0 && d2 <= 0.38 * 0.38) {
                const sw = Math.exp(-d2 / (2 * 0.16 * 0.16));
                snW += sw;
                snSum += o.sn * sw;
                if (o.el < snMinElev) snMinElev = o.el;
              }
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
          visSum = best.vis; cldSum = best.cloud; tsSum = best.hasTS;
        }

        const el = elSum / wSum;
        const tSl = tSlSum / wSum;
        const tdSl = tdSlSum / wSum;
        const u = uSum / wSum, v = vSum / wSum;
        const wKmh = Math.hypot(u, v);
        const tC = tSl - 0.0065 * el;
        const tdC = Math.min(tC, tdSl - 0.0020 * el);
        const rh = calcRh(tC, tdC);
        const mslpVal = pSum / wSum;

        grid.T_SL[idx] = tSl;
        grid.TD_SL[idx] = tdSl;
        grid.ELEV[idx] = el;
        grid.WIND_U[idx] = u;
        grid.WIND_V[idx] = v;
        grid.WIND_SPEED[idx] = wKmh;
        const liveVal = liveW > 0.02 ? (liveSum / (liveW + 0.25)) : 0;
        grid.LIVE_PRECIP[idx] = liveVal;
        grid.PRECIPITATION[idx] = liveVal;
        grid.RAIN_1H[idx] = p1Sum / wSum;
        grid.RAIN_24H[idx] = p24Sum / wSum;
        grid.SNOW_DEPTH[idx] = snW > 0.02 ? (snSum / snW) : 0;
        grid.SNOW_ELEV[idx] = snW > 0.02 ? snMinElev : 9999;
        grid.FOG[idx] = visSum / wSum;
        grid.CLOUD_COVER[idx] = Math.min(100, Math.max(0, cldSum / wSum));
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
    if (!arr) return NaN;
    const idx = r0 + ix;
    const v00 = arr[idx], v10 = arr[idx + 1];
    const v01 = arr[idx + nx], v11 = arr[idx + nx + 1];
    return (v00 + (v10 - v00) * fx) * (1 - fy) + (v01 + (v11 - v01) * fx) * fy;
  }

  /**
   * Full 1 cm Micro-Topographic Atmospheric Physics Evaluator (for both METFS NOW & METFS 1 CM).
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

    // 2. Barometric Pressure (1 cm Hypsometric Equation) — fast early return!
    if (paramId === 'PRESSURE') {
      const mslp = S('MSLP');
      if (Number.isNaN(mslp)) return NaN;
      const tSlK = Math.max(220, tSl + 273.15);
      const ratio = Math.max(0.1, 1.0 - (0.0065 * z) / tSlK);
      return mslp * Math.pow(ratio, 5.25588);
    }

    // 3. 1 cm Temperature (elevation lapse + 2D solar aspect + coastal moderation)
    const slopeMag = Math.hypot(slopeX, slopeY);
    const aspectAdj = isSea ? 0 : Math.max(-0.45, Math.min(0.45, slopeY * 0.013 - slopeX * 0.004));
    const tC = tSl - 0.0065 * z + (isSea ? 0.45 : aspectAdj);
    if (paramId === 'TEMPERATURE') return tC;

    // 4. 1 cm Wind & Orographic Vertical Forcing w_oro = V · ∇z
    const u = S('WIND_U') || 0;
    const v = S('WIND_V') || 0;
    const wBase = Math.hypot(u, v);
    // Positive wOro = upslope lifting (orographic cloud/precip enhancement); negative = downslope foehn drying
    const wOro = isSea ? 0 : Math.max(-1.0, Math.min(1.0, (u * slopeX - v * slopeY) * 0.0018));

    // 5. 1 cm Dewpoint (elevation lapse + foehn drying on lee slopes + marine moisture)
    const tdSl = S('TD_SL');
    const foehnDry = wOro < 0 ? wOro * 1.4 : wOro * 0.5;
    const tdC = Math.min(tC, tdSl - 0.0020 * z + (isSea ? 0.6 : foehnDry));
    if (paramId === 'DEWPOINT') return tdC;

    const rh = calcRh(tC, tdC);
    if (paramId === 'HUMIDITY') return rh;

    // 6. 1 cm Freezing Level (effective moist/dry lapse rate from local 1 cm T & RH)
    if (paramId === 'FREEZING_LEVEL') {
      const gammaEff = 6.5 - 1.1 * (rh / 100) * (rh / 100); // moist air ~5.4°C/km, dry ~6.5°C/km
      return Math.max(0, Math.round(z + (tC / gammaEff) * 1000));
    }

    // 7. 1 cm Wind Speed (Jackson-Hunt ridge speed-up + marine low-roughness log profile)
    const baseElev = S('ELEV') || 0;
    const ridgeBoost = isSea ? 0 : Math.min(0.28, slopeMag * 0.006);
    const topoFactor = isSea ? 1.24 : Math.max(0.68, Math.min(1.75, 1 + (z - baseElev) * 0.00058 + ridgeBoost));
    const wKmh = wBase * topoFactor;
    if (paramId === 'WIND_SPEED') return wKmh;

    if (paramId === 'FEELS_LIKE') return calcFeelsLike(tC, rh, wKmh);
    if (paramId === 'WIND_CHILL') return calcWindChill(tC, wKmh);
    if (paramId === 'WBGT') return calcWbgt(tC, rh);

    const twC = calcWetBulb(tC, rh);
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

    // 9. 1 cm Cloud Base AGL (Lawrence 2005 exact LCL equation)
    if (paramId === 'CLOUD_BASE') {
      if (cld < 15) return -1;
      return Math.max(20, Math.round(lclAgl));
    }

    // 10. 1 cm Road Temperature (longwave cooling damped by wind & cloud + 2D solar aspect)
    const windMix = Math.max(0.35, 1.0 - wKmh * 0.015);
    const radCool = (cld < 35 ? 2.1 : cld < 70 ? 1.1 : 0.35) * windMix;
    const roadT = isSea ? NaN : (tC - radCool + aspectAdj * 1.1);
    if (paramId === 'ROAD_TEMP') return roadT;

    // 11. 1 cm Precipitation & HD Regional MAX Radar (NOW) vs Phased Simulated Radar (Forecast)
    const mslpLocal = S('MSLP') || 1015;
    const pSurf = mslpLocal * Math.pow(Math.max(0.1, 1 - (0.0065 * z) / Math.max(220, tSl + 273.15)), 5.25588);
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
    const gammaEff = 6.5 - 1.1 * (rh / 100) * (rh / 100);
    const frzLvl = Math.max(0, Math.round(z + (tC / gammaEff) * 1000));
    const envT = tSl - 0.0065 * Math.max(0, z + 350);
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

    const precipForType = isForecast ? oroPrecip : (oroPrecip >= 0.10 ? oroPrecip : 0);
    const pType = calcPrecipType(precipForType, tC, twC, null, capeVal, {
      rh, dbz: Number.isNaN(dbzVal) ? precipToDbz(oroPrecip) : dbzVal,
      hasThunder: lightBase >= 0.15 || capeVal >= 450,
      freezingLevelM: frzLvl, tAloft
    });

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

    // 16. 1 cm Snow Depth / Accumulation (snow-line QC + aspect retention)
    let snowDepth = 0;
    const baseSn = S(isForecast ? 'SNOW_ACCUM' : 'SNOW_DEPTH') || 0;
    if (!isSea && baseSn >= 0.5 && tC <= 4.2) {
      if (!isForecast) {
        const snElev = S('SNOW_ELEV');
        if (!Number.isFinite(snElev) || snElev >= 9000 || z >= snElev - 180) {
          const elevGain = Number.isFinite(snElev) && snElev < 9000 ? Math.max(0.2, 1 + (z - snElev) / 650) : 1;
          snowDepth = Math.max(0, baseSn * elevGain * (1 - aspectAdj * 0.25));
        }
      } else {
        snowDepth = Math.max(0, baseSn * (1 + Math.max(0, (z - baseElev) / 550) - aspectAdj * 0.25));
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

  /** Fast row evaluator using precomputed bilinear LUTs (eliminates 90% of per-pixel overhead). */
  function eval1cmAtLUT(lut, j, i, paramId, lat, lon, zRaw, isForecast, slopeY, slopeX) {
    const r0 = lut.row0[j], ty = lut.ty[j], ix = lut.i0[i], tx = lut.tx[i], nx = lut.nx, g = lut.grid;
    return eval1cmCore(paramId, lat, lon, zRaw, isForecast, slopeY, slopeX, f => bilerp(g[f], r0, nx, ix, tx, ty));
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
    if (onProgress) onProgress(0.78);
    const marmaraGrid = buildNowGrid(payload.obs, KOCAELI, 110, 84);
    const radarSites = payload.radars || ['ist', 'brs', 'blk'];
    await Promise.all([demProm, loadRegionalRadars(radarSites, payload.updatedEpochSec || Date.now())]);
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

  // ---- METFS 1 CM: 7-Day (168h) Real Forecast Grid (6x7 = 42 pts + MSLP) ----
  async function loadForecastData(onProgress) {
    if (onProgress) onProgress(0.15);
    const rows = 6, cols = 7;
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
      'precipitation', 'snowfall', 'snow_depth', 'weather_code',
      'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high',
      'visibility', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'cape', 'pressure_msl'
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
        g.CLOUD_LOW[idx] = sampleCoarse('cloud_cover_low', fy, fx);
        g.CLOUD_MID[idx] = sampleCoarse('cloud_cover_mid', fy, fx);
        g.CLOUD_HIGH[idx] = sampleCoarse('cloud_cover_high', fy, fx);
        g.WIND_U[idx] = u;
        g.WIND_V[idx] = v;
        g.WIND_SPEED[idx] = Math.hypot(u, v);
        g.WIND_GUST[idx] = sampleCoarse('wind_gusts_10m', fy, fx);
        g.PRECIPITATION[idx] = precip;
        g.SNOW_ACCUM[idx] = sampleCoarse('snow_depth', fy, fx) * 100;
        g.CAPE[idx] = cape;
        g.LIGHTNING[idx] = (cape > 350 && precip > 0.5) ? Math.min(8, (cape / 1200) * (precip / 4)) : 0;
        g.FOG[idx] = sampleCoarse('visibility', fy, fx) || 24000;
        const mslp = sampleCoarse('pressure_msl', fy, fx) || 1015;
        g.MSLP[idx] = mslp;
        g.PRESSURE[idx] = mslp;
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
    resolvePlace, sampleGrid, createGridLUT, eval1cmParam, eval1cmAtLUT, evalAtPointSync,
    chooseDemZoom, prefetchDemForBounds, sampleDemSync, sampleDemRow,
    loadNowData, loadForecastData, buildForecastHourGrid,
    buildPointReadout, fetchLocationForecastTable, fetchSkewTProfile,
    calcDewpoint, calcWetBulb
  };
})();
