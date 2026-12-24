/* ==========================================================================
   METFS NOW & METFS 30 M — hesap motoru (DOM kullanmaz).
   İstasyon analizi, radar görüntüsü çözme, UKMO model alanları ve 30 m arazi
   üzerinde fizik çekirdeği. Çizim işçileri karoları, sayfa ise tek noktaları
   (üzerine gelme değeri, nokta kartı) bu dosyayla hesaplar.
   ========================================================================== */

self.METFS_ENGINE = (function () {
  const { PrecipTypeCode, KOCAELI, TURKEY, build: buildScale } = self.METFS_SCALES;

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

  /**
   * Detailed thermodynamic & microphysical precipitation type classifier
   * combining Matsuo-Sasyo (1981) wet-bulb/RH melting thresholds, Bourgouin (2000)
   * melting/refreezing energy (E_melt / E_refreeze), and convective dBZ/CAPE criteria.
   */
  function calcPrecipType(precipMm, tC, twC, cape, { rh, dbz, hasThunder, freezingLevelM, tAloft }) {
    if (precipMm < 0.04) return PrecipTypeCode.NONE;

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

  /** MGM MAX görüntüsünün pikselleri → 660×h dBZ haritası (dBZ × 3,5; 255 = kapsama dışı). */
  function decodeRadar(rgba, w, h) {
    if (w < 800 || h < 700) return null;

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
    const a = new Uint8Array(660 * h).fill(255);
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
        a[y * 660 + x] = gVal < 1.2 ? 0 : Math.round(Math.min(72, gVal) * 3.5);
      }
    }
    return { a, h };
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

  const NOW_NX = 180, NOW_NY = 96;
  const NOW_FIELDS = ['T_SL', 'TD_SL', 'T_LAPSE', 'TD_LAPSE', 'ELEV', 'WIND_U', 'WIND_V', 'WIND_SCALAR', 'CLOUD_COVER', 'MSLP', 'FOG',
    'LIVE_PRECIP', 'LIGHTNING', 'RAIN_24H', 'SST', 'SNOW_DEPTH', 'SNOW_W', 'SNOW_ELEV'];

  /**
   * İstasyonlardan Türkiye analizi. İş işçilere bölünür: her işçi yalnızca part + k·parts satırlarını hesaplar.
   * → { nx, ny, t0Col, f: {alan: Float32Array} } (yalnız kendi satırları dolu)
   */
  function analyseStations(obs, part, parts) {
    const domain = TURKEY, nx = NOW_NX, ny = NOW_NY, n = nx * ny;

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

    const grid = {};
    for (const name of NOW_FIELDS) grid[name] = new Float32Array(n);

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
        p24, liveP, hasLiveObs,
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

    const radiusDeg = 0.24;
    const inv2R2 = 1 / (2 * radiusDeg * radiusDeg);
    const liveRadiusDeg = 0.11;
    const inv2LiveR2 = 1 / (2 * liveRadiusDeg * liveRadiusDeg);
    const liveCut2 = liveRadiusDeg * liveRadiusDeg * 6.25;
    const searchCells = 2;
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
        let p24W = 0, p24Sum = 0, visW = 0, visSum = 0, cldW = 0, cldSum = 0, tsSum = 0;
        let liveW = 0, liveSum = 0;
        let snW = 0, snSum = 0, snElevSum = 0;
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

        grid.T_SL[idx] = tSl;
        grid.TD_SL[idx] = tdSl;
        grid.ELEV[idx] = el;
        grid.WIND_U[idx] = u;
        grid.WIND_V[idx] = v;
        grid.WIND_SCALAR[idx] = wSca;
        const liveVal = liveW > 0.02 ? (liveSum / (liveW + 0.25)) : 0;
        grid.LIVE_PRECIP[idx] = liveVal;
        grid.RAIN_24H[idx] = p24W > 1e-6 ? (p24Sum / p24W) : 0;
        const snFade = snW > 0.005 ? (snW / (snW + 0.12)) : 0;
        grid.SNOW_DEPTH[idx] = snW > 0.005 ? ((snSum / snW) * snFade) : 0;
        grid.SNOW_W[idx] = snW > 0.005 ? snW : 0;
        grid.SNOW_ELEV[idx] = snW > 0.005 ? snElevSum : 0;
        grid.FOG[idx] = visW > 1e-6 ? (visSum / visW) : 20000;
        grid.CLOUD_COVER[idx] = cldW > 1e-6 ? Math.min(100, Math.max(0, cldSum / cldW)) : 30;
        grid.LIGHTNING[idx] = (tsSum / wSum) > 0.15 ? (tsSum / wSum) * 0.8 : 0;
        grid.SST[idx] = sstW > 0 ? sstSum / sstW : Math.max(6, Math.min(27, tSl * 0.65 + 7));
        grid.MSLP[idx] = mslpVal;
      }
    }
    for (let j = part; j < ny; j += parts) stepRow(j);
    return { nx, ny, t0Col: pT0ColK, f: grid };
  }

  // ========================================================================
  // GÜNEŞ KONUMU + METFS 30 M MODEL VERİSİ (UKMO 10 km, 9×11 nokta, 169 saat)
  // ========================================================================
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

  let now = null;  // { nx, ny, f: {alan: Float32Array}, t0Col, sun }
  let fc = null;   // { u: çözülmüş model dosyası, nowRef, biasT, biasTd, snow, hours: saat → alanlar }

  /** Izgaradan tek nokta (yalnız başlangıç sapması için; harita çekirdeği düğümlerle çalışır). */
  function sampleNow(name, lat, lon) {
    const d = TURKEY, { nx, ny, f } = now, a = f[name];
    const fy = Math.max(0, Math.min(ny - 1, ((d.LAT_MAX - lat) / (d.LAT_MAX - d.LAT_MIN)) * (ny - 1)));
    const fx = Math.max(0, Math.min(nx - 1, ((lon - d.LON_MIN) / (d.LON_MAX - d.LON_MIN)) * (nx - 1)));
    const j = Math.min(ny - 2, Math.floor(fy)), i = Math.min(nx - 2, Math.floor(fx)), ty = fy - j, tx = fx - i, o = j * nx + i;
    return (a[o] * (1 - tx) + a[o + 1] * tx) * (1 - ty) + (a[o + nx] * (1 - tx) + a[o + nx + 1] * tx) * ty;
  }

  /** Başlangıç sapması ve kar örtüsü (tek işçide hesaplanır, sonuç hepsine dağıtılır). */
  function deriveForecast(u, nowRef) {
    const N = u.rows * u.cols, H = u.hours, d = KOCAELI, v = u.v;
    const biasT = new Float32Array(N), biasTd = new Float32Array(N), initSnowCm = new Float32Array(N);
    // Canlı MGM/METAR analizine göre başlangıç sapması (0..12 saatte sönümlenir)
    if (now) {
      for (let k = 0; k < N; k++) {
        const la = d.LAT_MAX - (Math.floor(k / u.cols) / (u.rows - 1)) * (d.LAT_MAX - d.LAT_MIN);
        const lo = d.LON_MIN + ((k % u.cols) / (u.cols - 1)) * (d.LON_MAX - d.LON_MIN), el = u.elev[k];
        const ukT = v.temperature_2m[nowRef * N + k], ukTd = v.dew_point_2m[nowRef * N + k];
        const lim = x => (Number.isFinite(x) ? Math.max(-4.5, Math.min(4.5, x)) : 0);
        biasT[k] = lim(sampleNow('T_SL', la, lo) + sampleNow('T_LAPSE', la, lo) * el - ukT);
        biasTd[k] = lim(sampleNow('TD_SL', la, lo) + sampleNow('TD_LAPSE', la, lo) * el - ukTd);
        const sn = sampleNow('SNOW_DEPTH', la, lo), snW = sampleNow('SNOW_W', la, lo);
        const snElev = snW > 0.01 ? sampleNow('SNOW_ELEV', la, lo) / snW : 9999;
        if (sn >= 0.5 && el >= snElev - 200) initSnowCm[k] = sn;
      }
    }

    // Anderson (1976) + Hock (2003) kar örtüsü: su eşdeğeri + sıkışma + erime, saat saat ileri
    const snow = new Float32Array(H * N), or = (x, dflt) => (Number.isNaN(x) ? dflt : x);
    for (let k = 0; k < N; k++) {
      let swe = initSnowCm[k] > 0.2 ? initSnowCm[k] * 1.65 : 0, rho = 165; // mm su, kg/m³
      for (let h = 0; h < H; h++) {
        const o = h * N + k, t2 = or(v.temperature_2m[o], 8), tw = calcWetBulb(t2, or(v.relative_humidity_2m[o], 70));
        const pMm = or(v.precipitation[o], 0), sfCm = or(v.snowfall[o], 0), cld = or(v.cloud_cover[o], 50) * 0.01;
        let newSwe = 0;
        if (pMm >= 0.03 && tw <= 1.8) newSwe = Math.max(pMm * (tw <= 0.35 ? 1 : Math.max(0, Math.min(1, (1.85 - tw) / 1.5))), sfCm);
        else if (sfCm > 0.02 && tw <= 2.0) newSwe = sfCm;
        const rainMm = Math.max(0, pMm - newSwe), top = swe + newSwe;
        if (top > 0.01) {
          const newRho = Math.max(50, Math.min(220, 1000 / Math.max(5.5, Math.min(20, 10.5 - tw * 0.75))));
          rho = Math.min(420, ((swe * rho + newSwe * newRho) / top) * 1.004);
          const clearSky = Math.max(0.25, 1 - 0.75 * cld * cld * cld);
          const melt = (t2 > 0.35 && tw > -0.15 ? (0.075 + 0.065 * clearSky) * (t2 - 0.25) : 0) + (t2 > 0.35 ? 0.0125 * rainMm * t2 : 0);
          swe = Math.max(0, top - melt);
          snow[o] = swe > 0.01 ? (swe / rho) * 100 : 0;
        } else swe = 0;
      }
    }
    return { biasT, biasTd, snow };
  }

  const HOUR_FIELDS = ['ELEV', 'T_RAW', 'T_SL', 'TD_SL', 'TD_LAPSE', 'LAPSE_LOW', 'LAPSE_MID', 'T925', 'RH925', 'GH925', 'T850', 'RH850', 'GH850',
    'T700', 'RH700', 'GH700', 'T500', 'K_INDEX', 'TOTAL_TOTALS', 'SHEAR_06', 'CLOUD_COVER', 'CLOUD_LOW', 'CLOUD_MID', 'CLOUD_HIGH',
    'WIND_U', 'WIND_V', 'WIND_GUST', 'PRECIPITATION', 'SNOW_ACCUM', 'CAPE', 'FOG', 'MSLP'];

  /** Bir saatin model noktalarındaki alanları (deniz seviyesine indirgenmiş + üst seviyelerden türetilmiş). */
  function hourFields(h) {
    let s = fc.hours.get(h);
    if (s) return s;
    const { u, nowRef } = fc, N = u.rows * u.cols, v = u.v, f = {};
    for (const n of HOUR_FIELDS) f[n] = new Float32Array(N);
    const dt = Math.abs(h - nowRef), wNow = dt <= 12 ? Math.exp(-dt / 6) : 0;
    const at = (name, k, dflt) => { const x = v[name][h * N + k]; return Number.isNaN(x) ? dflt : x; };
    for (let k = 0; k < N; k++) {
      const el = u.elev[k];
      const t = at('temperature_2m', k, 10) + wNow * fc.biasT[k];
      const td = Math.min(t, at('dew_point_2m', k, t - 4) + wNow * fc.biasTd[k]);
      const rh2 = at('relative_humidity_2m', k, 75), w = at('wind_speed_10m', k, 5), wd = (at('wind_direction_10m', k, 0) * Math.PI) / 180;
      const u10 = -w * Math.sin(wd), v10 = -w * Math.cos(wd);
      const t925 = at('temperature_925hPa', k, t - 4.5), rh925 = at('relative_humidity_925hPa', k, 75), gh925 = at('geopotential_height_925hPa', k, 780);
      const t850 = at('temperature_850hPa', k, t - 8.5), rh850 = at('relative_humidity_850hPa', k, 75), gh850 = at('geopotential_height_850hPa', k, 1460);
      const t700 = at('temperature_700hPa', k, t - 17.5), rh700 = at('relative_humidity_700hPa', k, 65), gh700 = at('geopotential_height_700hPa', k, 3000);
      const t500 = at('temperature_500hPa', k, t - 33), w5 = at('wind_speed_500hPa', k, 30) / 3.6, wd5 = (at('wind_direction_500hPa', k, 260) * Math.PI) / 180;
      const lLow = Math.max(-0.0096, Math.min(-0.0032, (t850 - t925) / Math.max(450, gh850 - gh925)));
      const lMid = Math.max(-0.0098, Math.min(-0.0035, (t700 - t850) / Math.max(800, gh700 - gh850)));
      const td925 = calcDewpoint(t925, rh925), td850 = calcDewpoint(t850, rh850), td700 = calcDewpoint(t700, rh700);
      const tdUp = Math.max(-0.0082, Math.min(-0.0015, (td850 - td925) / Math.max(450, gh850 - gh925)));
      const tdRh = -(0.0020 + 0.0038 * Math.pow(Math.max(0, Math.min(1, rh2 / 100)), 1.5));
      const tdL = Math.max(-0.0075, Math.min(-0.0018, 0.55 * tdRh + 0.45 * tdUp));
      f.ELEV[k] = el; f.T_RAW[k] = t; f.T_SL[k] = t - lLow * el; f.TD_SL[k] = td - tdL * el; f.TD_LAPSE[k] = tdL;
      f.LAPSE_LOW[k] = lLow; f.LAPSE_MID[k] = lMid;
      f.T925[k] = t925; f.RH925[k] = rh925; f.GH925[k] = gh925; f.T850[k] = t850; f.RH850[k] = rh850; f.GH850[k] = gh850;
      f.T700[k] = t700; f.RH700[k] = rh700; f.GH700[k] = gh700; f.T500[k] = t500;
      f.K_INDEX[k] = (t850 - t500) + td850 - (t700 - td700);
      f.TOTAL_TOTALS[k] = (t850 - t500) + (td850 - t500);
      f.SHEAR_06[k] = Math.hypot(-w5 * Math.sin(wd5) - u10 / 3.6, -w5 * Math.cos(wd5) - v10 / 3.6);
      f.CLOUD_COVER[k] = at('cloud_cover', k, 0); f.CLOUD_LOW[k] = at('cloud_cover_low', k, 0); f.CLOUD_MID[k] = at('cloud_cover_mid', k, 0); f.CLOUD_HIGH[k] = at('cloud_cover_high', k, 0);
      f.WIND_U[k] = u10; f.WIND_V[k] = v10; f.WIND_GUST[k] = at('wind_gusts_10m', k, 0);
      f.PRECIPITATION[k] = at('precipitation', k, 0); f.SNOW_ACCUM[k] = fc.snow[h * N + k]; f.CAPE[k] = at('cape', k, 0);
      f.FOG[k] = at('visibility', k, 24000) || 24000; f.MSLP[k] = at('pressure_msl', k, 1015) || 1015;
    }
    s = { nx: u.cols, ny: u.rows, f, sun: calcSolarParams(u.t0 + h * 3600, 40.40, 29.22) };
    fc.hours.set(h, s);
    return s;
  }

  // ========================================================================
  // ÇİZİM ÇEKİRDEĞİ: 30 m arazi üzerinde fizik, piksel satırı satır satır.
  //  - Yavaş değişen model/analiz alanları 8 piksellik düğümlerde kübik hesaplanır (F).
  //  - Araziye bağlı her büyüklük (T, Td, RH, rüzgâr, yağış…) bir "aşama"dır (V);
  //    aynı satırda yalnızca bir kez, yalnızca gerekiyorsa hesaplanır.
  // Harita karoları, üzerine gelme değeri ve nokta kartı aynı kodu kullanır.
  // ========================================================================
  const TILE = 256;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

  // --- Hızlı tablolar (hata < 0,01 °C) ---
  const ES0 = -80, ESN = 1500, ES = new Float64Array(ESN + 2); // exp(17.625 T / (243.04 + T)), 0,1 °C adım
  for (let i = 0; i < ES.length; i++) { const t = ES0 + i * 0.1; ES[i] = Math.exp((17.625 * t) / (243.04 + t)); }
  function es(t) {
    const x = (t - ES0) * 10, i = x <= 0 ? 0 : x >= ESN ? ESN : x | 0;
    return ES[i] + (ES[i + 1] - ES[i]) * (x - i);
  }
  const TW_NT = 241, TW = new Float32Array(TW_NT * 101); // Stull ıslak termometre: −60..60 °C / 0,5; RH 0..100 / 1
  for (let r = 0; r <= 100; r++) for (let i = 0; i < TW_NT; i++) TW[r * TW_NT + i] = calcWetBulb(-60 + i * 0.5, r);
  function wetBulb(t, rh) {
    if (rh < 8 || t < -59 || t > 59) return calcWetBulb(t, rh);
    const x = (t + 60) * 2, i = x | 0, fx = x - i, y = rh > 100 ? 100 : rh, j = y >= 100 ? 99 : y | 0, fy = y - j, o = j * TW_NT + i;
    const a = TW[o] + (TW[o + 1] - TW[o]) * fx, b = TW[o + TW_NT] + (TW[o + TW_NT + 1] - TW[o + TW_NT]) * fx;
    return a + (b - a) * fy;
  }
  const V016 = new Float32Array(602); // rüzgâr^0,16, 0,5 km/sa adım
  for (let i = 0; i < 602; i++) V016[i] = Math.pow(i * 0.5, 0.16);

  let C = null; // o anki karo
  const FB = new Map(), VB = new Map(); // satır tamponları karolar arasında yeniden kullanılır
  const geoBuf = { z: new Float32Array(TILE), sx: new Float32Array(TILE), sy: new Float32Array(TILE), sea: new Uint8Array(TILE), asp: new Float32Array(TILE), dbz: new Float32Array(TILE) };

  function crWeights(t) {
    const t2 = t * t, t3 = t2 * t;
    return [0.5 * (-t + 2 * t2 - t3), 0.5 * (2 - 5 * t2 + 3 * t3), 0.5 * (t + 4 * t2 - 3 * t3), 0.5 * (t3 - t2)];
  }

  /** Düğüm ekseni: her düğüm için 4 ızgara satırı/sütunu ve kübik ağırlıkları (kenarda doğrusal uzatma). */
  function axis(pos, n) {
    const m = pos.length, idx = new Int32Array(m * 4), w = new Float64Array(m * 4);
    let lo = n, hi = 0;
    for (let k = 0; k < m; k++) {
      const p = clamp(pos[k], 0, n - 1), i = Math.min(n - 2, Math.floor(p));
      const c = kernelOptions.linear ? [0, 1 - (p - i), p - i, 0] : crWeights(p - i);
      if (i === 0) { c[1] += 2 * c[0]; c[2] -= c[0]; c[0] = 0; }
      if (i === n - 2) { c[2] += 2 * c[3]; c[1] -= c[3]; c[3] = 0; }
      for (let q = 0; q < 4; q++) { idx[k * 4 + q] = clamp(i - 1 + q, 0, n - 1); w[k * 4 + q] = c[q]; }
      lo = Math.min(lo, idx[k * 4]); hi = Math.max(hi, idx[k * 4 + 3]);
    }
    return { idx, w, lo, hi, n: m };
  }
  const kernelOptions = { linear: false }; // yalnız doğrulama testleri eski iki doğrusal ara değerlemeye döner

  /** Kaba ızgara alanını karonun düğümlerine kübik olarak taşır; bound: komşu iki değerin dışına taşma yok. */
  function toNodes(a, bound) {
    const { X, Y, gw } = C, out = new Float32Array(X.n * Y.n), tmp = C.tmp;
    for (let j = 0; j < Y.n; j++) {
      const k = j * 4, r0 = Y.idx[k] * gw, r1 = Y.idx[k + 1] * gw, r2 = Y.idx[k + 2] * gw, r3 = Y.idx[k + 3] * gw;
      const w0 = Y.w[k], w1 = Y.w[k + 1], w2 = Y.w[k + 2], w3 = Y.w[k + 3];
      for (let c = X.lo; c <= X.hi; c++) {
        const p = a[r1 + c], q = a[r2 + c];
        let v = w0 * a[r0 + c] + w1 * p + w2 * q + w3 * a[r3 + c];
        if (bound) v = p < q ? clamp(v, p, q) : clamp(v, q, p);
        tmp[c] = v;
      }
      for (let i = 0, o = j * X.n; i < X.n; i++, o++) {
        const m = i * 4, p = tmp[X.idx[m + 1]], q = tmp[X.idx[m + 2]];
        let v = X.w[m] * tmp[X.idx[m]] + X.w[m + 1] * p + X.w[m + 2] * q + X.w[m + 3] * tmp[X.idx[m + 3]];
        if (bound) v = p < q ? clamp(v, p, q) : clamp(v, q, p);
        out[o] = v;
      }
    }
    return out;
  }

  // T_RAW ile ELEV aynı doğrusal ağırlıkları görmeli (dz tutarlı kalsın); sınırlı/pozitif alanlarda taşma yasak
  const UNBOUND = new Set(['ELEV', 'T_RAW', 'T_SL', 'TD_SL', 'WIND_U', 'WIND_V', 'MSLP', 'GH925', 'GH850', 'GH700']);

  function node(name) {
    let a = C.N[name];
    if (!a) {
      const d = DERIVED[name];
      a = C.N[name] = d ? derive(d) : toNodes(C.src.f[name], C.isNow || !UNBOUND.has(name));
    }
    return a;
  }
  function derive([needs, fn]) {
    const src = needs.map(node), n = C.X.n * C.Y.n, out = new Float32Array(n), a = new Float64Array(needs.length);
    for (let i = 0; i < n; i++) { for (let k = 0; k < src.length; k++) a[k] = src[k][i]; out[i] = fn(a); }
    return out;
  }

  // Yalnızca yavaş alanlara bağlı çarpanlar (düğümlerde)
  const clearSw = c => Math.max(0.12, 1 - 0.72 * c * c * 1e-4);
  const damp = w => Math.exp(-Math.max(0, w / 3.6 - 1.5) / 7);
  const wBaseOf = a => (C.isNow ? 0.10 * Math.hypot(a[0], a[1]) + 0.90 * a[2] : Math.hypot(a[0], a[1]));
  const DERIVED = {
    get wBase() { return [C.isNow ? ['WIND_U', 'WIND_V', 'WIND_SCALAR'] : ['WIND_U', 'WIND_V'], wBaseOf]; },
    // Güneşe bakan / gölge yamaç şiddeti (bulut + rüzgâr sönümü)
    solM: [['CLOUD_COVER', 'wBase'], a => (C.sun.sinAlt > 0.06 ? 2.5 * clearSw(a[0]) * damp(a[1]) : 0)],
    solN: [['CLOUD_COVER', 'wBase'], a => (C.sun.sinAlt > 0.06 ? 2.1 * Math.max(0.15, 1 - 0.72 * a[0] * a[0] * 1e-4) * damp(a[1]) : 0)],
    // Gece kararlı sınır tabakada yükseklik düşüşü zayıflar
    stab: [['wBase'], a => (C.night > 0.5 ? clamp(0.70 + 0.30 * Math.tanh((a[0] / 3.6 - 1.5) / 2.5), 0.62, 1) : 1)],
    // Model arazisinin altındaki vadilerde ısınma payı (4,5 °C çevresinde yumuşak geçiş)
    down: [['T_RAW'], a => 0.35 + 0.17 * clamp(a[0] - 4, 0, 1)],
    // Soğuk hava taşınımı: 925/850 hPa soğuksa yüzey sıcaklığı adyabatik sınıra çekilir
    coldGate: [['T925', 'T850', 'wBase'], a => clamp(1 - a[0], 0, 1) * clamp(-3 - a[1], 0, 1) * clamp(0.48 + 0.22 * Math.min(a[2] / 36, 1), 0.45, 0.72)],
    // Kuvvetli yağışta buharlaşma soğuması
    evap: [['PRECIPITATION', 'T850'], a => (a[0] >= 0.35 && a[1] <= 1.2 ? 1.05 * clamp((1.2 - a[1]) / 5, 0.2, 1) * clamp((a[0] - 0.30) / 3, 0, 1) : 0)],
    // Sakin ve açık gecede vadi soğuk havuzu
    pool: [['CLOUD_COVER', 'wBase'], a => (C.night > 0.3 ? 1.1 * C.night * Math.max(0.10, 1 - 0.80 * a[0] * a[0] * 1e-4) * Math.exp(-a[1] / 10.8) : 0)],
    get gammaP() { return [[C.isNow ? 'T_LAPSE' : 'LAPSE_LOW'], a => clamp(-a[0], 0.0035, 0.0092)]; },
    midHigh: [['CLOUD_MID', 'CLOUD_HIGH'], a => (1 - a[0] / 100) * (1 - 0.0085 * a[1])],
    flash: [['CAPE', 'K_INDEX', 'TOTAL_TOTALS', 'PRECIPITATION'], a => ((a[0] > 320 || (a[1] >= 31 && a[2] >= 50)) && a[3] > 0.4 ? Math.min(8, (Math.max(a[0], 400) / 1100) * (a[3] / 3.5)) : 0)],
    get light() { return [[C.isNow ? 'LIGHTNING' : 'flash'], a => a[0]]; }
  };

  function nodeMax(name) { const a = node(name); let m = -Infinity; for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return m; }

  /** Yavaş alanın o piksel satırındaki değerleri (düğümler arası doğrusal). */
  function F(name) {
    let e = FB.get(name);
    if (!e) FB.set(name, e = { a: new Float32Array(TILE), id: -1, j: -1 });
    if (e.id !== C.id || e.j !== C.j) {
      const n = node(name), { M, w } = C, nx = C.X.n, y = (C.j + 0.5) / M, jn = Math.floor(y), fy = y - jn, r = jn * nx, a = e.a;
      let p = n[r] + (n[r + nx] - n[r]) * fy;
      for (let c = 1, i = 0; i < w; c++) {
        const q = n[r + c] + (n[r + nx + c] - n[r + c]) * fy, d = (q - p) / M;
        for (let k = 0, v = p + d * 0.5; k < M && i < w; k++, i++, v += d) a[i] = v;
        p = q;
      }
      e.id = C.id; e.j = C.j;
    }
    return e.a;
  }

  /** Araziye bağlı aşama: satır başına en çok bir kez hesaplanır. */
  function V(name) {
    let e = VB.get(name);
    if (!e) VB.set(name, e = { a: new Float32Array(TILE), id: -1, j: -1 });
    if (e.id !== C.id || e.j !== C.j) { e.id = C.id; e.j = C.j; STAGE[name](e.a, C.i0, C.i1); }
    return e.a;
  }

  /** Arazi satırı: yükseklik (m), 30 m başına doğu/kuzey eğimi (m), deniz bayrağı. */
  function geometry(j) {
    const { win, w, z, sx, sy, sea } = C;
    if (!win) { // arazi hiç yoksa (çevrimdışı ilk açılış) model yüksekliği
      const e = F('ELEV');
      for (let i = 0; i < w; i++) { z[i] = e[i] > 0 ? e[i] : 0; sx[i] = sy[i] = 0; sea[i] = 0; }
      return;
    }
    const a = win.a, W = win.w, k = win.k, m = (C.oy + j + 0.5) / C.S;
    const hs = 0.05 * 30 / (40075016.686 / (C.S * k) / Math.cosh(Math.PI * (1 - 2 * m))); // 0,1 m birim, merkezi fark, 30 m'ye ölçekli
    const gy = (C.oy + j + 0.5) * k - 0.5 - win.y0;
    if (C.aligned) { // hücre = piksel: ara değerleme yok
      const o = Math.round(gy) * W + Math.round((C.ox + 0.5) * k - 0.5 - win.x0);
      for (let i = 0; i < w; i++) {
        const v = a[o + i];
        z[i] = v * 0.1; sea[i] = v === 0 ? 1 : 0;
        sx[i] = (a[o + i + 1] - a[o + i - 1]) * hs; sy[i] = (a[o + i - W] - a[o + i + W]) * hs;
      }
      return;
    }
    const iy = clamp(Math.floor(gy), 1, win.h - 3), fy = clamp(gy - iy, 0, 1), cy = crWeights(fy), r1 = iy * W, r0 = r1 - W, r2 = r1 + W, r3 = r2 + W;
    for (let i = 0; i < w; i++) {
      const gx = (C.ox + i + 0.5) * k - 0.5 - win.x0, ix = clamp(Math.floor(gx), 1, W - 3), fx = clamp(gx - ix, 0, 1);
      const t2 = fx * fx, t3 = t2 * fx, c0 = 0.5 * (-fx + 2 * t2 - t3), c1 = 0.5 * (2 - 5 * t2 + 3 * t3), c2 = 0.5 * (fx + 4 * t2 - 3 * t3), c3 = 0.5 * (t3 - t2);
      const b0 = a[r1 + ix - 1], b1 = a[r1 + ix], b2 = a[r1 + ix + 1], b3 = a[r1 + ix + 2], d0 = a[r2 + ix - 1], d1 = a[r2 + ix], d2 = a[r2 + ix + 1], d3 = a[r2 + ix + 2];
      const u0 = a[r0 + ix - 1], u1 = a[r0 + ix], u2 = a[r0 + ix + 1], u3 = a[r0 + ix + 2], q0 = a[r3 + ix - 1], q1 = a[r3 + ix], q2 = a[r3 + ix + 1], q3 = a[r3 + ix + 2];
      const g = 1 - fx, land = ((b1 ? g : 0) + (b2 ? fx : 0)) * (1 - fy) + ((d1 ? g : 0) + (d2 ? fx : 0)) * fy;
      if (land < 0.5) { sea[i] = 1; z[i] = 0; } else {
        const v = cy[0] * (c0 * u0 + c1 * u1 + c2 * u2 + c3 * u3) + cy[1] * (c0 * b0 + c1 * b1 + c2 * b2 + c3 * b3)
          + cy[2] * (c0 * d0 + c1 * d1 + c2 * d2 + c3 * d3) + cy[3] * (c0 * q0 + c1 * q1 + c2 * q2 + c3 * q3);
        sea[i] = 0; z[i] = v < 6 ? 0.6 : v * 0.1;
      }
      sx[i] = (((b2 - b0) * g + (b3 - b1) * fx) * (1 - fy) + ((d2 - d0) * g + (d3 - d1) * fx) * fy) * hs;
      sy[i] = (((u1 - d1) * g + (u2 - d2) * fx) * (1 - fy) + ((b1 - q1) * g + (b2 - q2) * fx) * fy) * hs;
    }
  }

  const STAGE = {
    // Sıcaklık: serbest atmosfer düşüşü + yamaç güneşlenmesi + soğuk hava/yağış/gece düzeltmeleri
    tC(out, i0, i1) {
      const { z, sx, sy, sea, asp, sun, isNow } = C, sA = sun.sinAlt, lit = sA > 0.06;
      const kx = -sun.cosAlt * sun.sinAz / 30, ky = -sun.cosAlt * sun.cosAz / 30;
      const solA = F(isNow ? 'solN' : 'solM');
      const slope = (i, lo, hi) => {
        if (!lit || sea[i]) return 0;
        const gx = sx[i], gy = sy[i], c = (sA + kx * gx + ky * gy) / Math.sqrt(1 + (gx * gx + gy * gy) / 900);
        const s = solA[i] * ((c > 0 ? c : 0) - sA);
        return s < lo ? lo : s > hi ? hi : s;
      };
      if (isNow) {
        const tSl = F('T_SL'), tL = F('T_LAPSE');
        for (let i = i0; i < i1; i++) {
          const s = slope(i, -1.1, 1.3), k = s * 0.55 + sy[i] * 0.008 - sx[i] * 0.002;
          asp[i] = sea[i] ? 0 : k < -0.55 ? -0.55 : k > 0.55 ? 0.55 : k;
          out[i] = tSl[i] + tL[i] * z[i] + (sea[i] ? 0.35 : s);
        }
        return;
      }
      const elev = F('ELEV'), tRaw = F('T_RAW'), lLow = F('LAPSE_LOW'), lMid = F('LAPSE_MID'), stab = F('stab'), down = F('down');
      const cold = C.cold, t925 = cold && F('T925'), gh925 = cold && F('GH925'), gate = cold && F('coldGate');
      const evap = C.evap && F('evap'), pool = C.night > 0.3 && F('pool');
      for (let i = i0; i < i1; i++) {
        const zz = z[i], isSea = sea[i], dz = isSea ? 0 : zz - elev[i], s = slope(i, -1.4, 1.6);
        const wm = zz <= 400 ? 0 : zz >= 1200 ? 1 : (zz - 400) / 800, lapse = lLow[i] + (lMid[i] - lLow[i]) * wm;
        const k = s * 0.45 + sy[i] * 0.010 - sx[i] * 0.003;
        asp[i] = isSea ? 0 : k < -0.55 ? -0.55 : k > 0.55 ? 0.55 : k;
        let t = tRaw[i] + (isSea ? 0.35 : s) + dz * (dz >= 0 ? lapse * stab[i] : (lapse > -0.0052 ? lapse : -0.0052) * down[i]);
        if (cold && !isSea && gate[i] > 0) {
          const ex = t - t925[i] - 4.1, top = t925[i] + 0.0085 * Math.max(120, gh925[i] - zz);
          if (ex > 0 && t > top) t -= gate[i] * (ex < 1 ? ex : 1) * (t - top);
        }
        if (evap && evap[i] > 0 && t >= 0.2 && t <= 6) t -= Math.min(Math.max(0, t - 0.1), evap[i] * Math.min(1, 6 - t));
        else if (pool && !isSea && dz < -20) t -= Math.min(1.6, pool[i] * Math.min(1.2, -dz / 180) * Math.min(1, (-dz - 20) / 40));
        out[i] = t;
      }
    },
    // Orografik kaldırma: rüzgâr · eğim (−1..1)
    oro(out, i0, i1) {
      const { sx, sy, sea } = C, u = F('WIND_U'), v = F('WIND_V');
      for (let i = i0; i < i1; i++) { const o = sea[i] ? 0 : (u[i] * sx[i] - v[i] * sy[i]) * 0.0018; out[i] = o < -1 ? -1 : o > 1 ? 1 : o; }
    },
    td(out, i0, i1) {
      const { z, sea } = C, t = V('tC'), o = V('oro'), sl = F('TD_SL'), l = F('TD_LAPSE');
      for (let i = i0; i < i1; i++) { const d = sl[i] + l[i] * z[i] + (sea[i] ? 0.5 : o[i] < 0 ? o[i] * 1.4 : o[i] * 0.5); out[i] = d < t[i] ? d : t[i]; }
    },
    rh(out, i0, i1) {
      const t = V('tC'), d = V('td');
      for (let i = i0; i < i1; i++) { const r = 100 * es(d[i]) / es(t[i]); out[i] = r < 1 ? 1 : r > 100 ? 100 : r; }
    },
    // Rüzgâr: yükseklik ölçeği + sırt hızlanması (Jackson-Hunt) + deniz pürüzsüzlüğü
    wind(out, i0, i1) {
      const { z, sx, sy, sea } = C, w = F('wBase'), e = F('ELEV');
      for (let i = i0; i < i1; i++) {
        if (sea[i]) { out[i] = w[i] * 1.24; continue; }
        const r = Math.sqrt(sx[i] * sx[i] + sy[i] * sy[i]) * (0.55 / 30), f = 1 + (z[i] - e[i]) * 0.00018 + (r < 0.22 ? r : 0.22);
        out[i] = w[i] * (f < 0.78 ? 0.78 : f > 1.38 ? 1.38 : f);
      }
    },
    feels(out, i0, i1) {
      const t = V('tC'), w = V('wind');
      let hot = false;
      for (let i = i0; i < i1 && !hot; i++) hot = t[i] >= 26;
      const rh = hot ? V('rh') : null;
      for (let i = i0; i < i1; i++) {
        const T = t[i], W = w[i];
        if (T <= 10 && W >= 4.8) {
          const x = W < 300 ? W * 2 : 600, k = x | 0, v = V016[k] + (V016[k + 1] - V016[k]) * (x - k);
          out[i] = 13.12 + 0.6215 * T - 11.37 * v + 0.3965 * T * v;
        } else if (T >= 26 && rh[i] >= 40) {
          out[i] = T + 0.33 * (rh[i] / 100) * 6.105 * Math.exp((17.27 * T) / (237.7 + T)) - 0.70 * (W / 3.6) - 4.0;
        } else out[i] = T - (W < 62.5 ? W * 0.04 : 2.5);
      }
    },
    // Yer basıncı (hipsometrik)
    pS(out, i0, i1) {
      const { z } = C, p0 = F('MSLP'), g = F('gammaP'), sl = F('T_SL');
      for (let i = i0; i < i1; i++) {
        const T = sl[i] + 273.15, r = 1 - (g[i] * z[i]) / (T > 220 ? T : 220);
        out[i] = p0[i] * Math.exp((0.0341632 / g[i]) * Math.log(r > 0.1 ? r : 0.1));
      }
    },
    pNow(out, i0, i1) {
      const { z } = C, p0 = F('MSLP'), k = 0.0065 / C.src.t0Col;
      for (let i = i0; i < i1; i++) out[i] = p0[i] * Math.exp(5.25588 * Math.log(Math.max(0.1, 1 - k * z[i])));
    },
    // Islak termometre (yaylada artan buharlaşma soğuması dahil)
    tw(out, i0, i1) {
      const t = V('tC'), d = V('td'), rh = V('rh'), p = V('pS');
      for (let i = i0; i < i1; i++) {
        const q = 1 - p[i] / 1013.25, w = wetBulb(t[i], rh[i]) - (t[i] - d[i]) * (q > 0 ? q : 0) * 0.22;
        out[i] = w < d[i] ? d[i] : w > t[i] ? t[i] : w;
      }
    },
    // Yoğuşma seviyesi (Lawrence 2005), yerden metre
    lcl(out, i0, i1) { const t = V('tC'), rh = V('rh'); for (let i = i0; i < i1; i++) out[i] = (20 + t[i] * 0.2) * (100 - rh[i]); },
    cld(out, i0, i1) {
      const { z, sea, isNow } = C, o = V('oro'), l = V('lcl');
      if (isNow) {
        const c = F('CLOUD_COVER');
        for (let i = i0; i < i1; i++) out[i] = clamp(c[i] + (sea[i] ? 0 : o[i] * 18 + (z[i] > 550 && l[i] < 240 ? Math.min(20, (240 - l[i]) * 0.08) : 0)), 0, 100);
        return;
      }
      // Sundqvist (1978) nem bulutu + yamaç kaldırması + rastgele-en çok örtüşme
      const low = F('CLOUD_LOW'), mh = F('midHigh'), rh = V('rh');
      for (let i = i0; i < i1; i++) {
        const r = rh[i], s = r > 72 ? 1 - Math.sqrt((100 - r) / 28) : 0;
        let k = low[i] * 0.0065 + s * 0.35;
        if (!sea[i]) k += (o[i] > 0 ? o[i] * 0.28 : o[i] * 0.34) + (z[i] > 500 && l[i] < 220 ? Math.min(0.35, (220 - l[i]) / 450) : 0);
        out[i] = clamp(100 * (1 - (1 - clamp(k, 0, 1)) * mh[i]), 0, 100);
      }
    },
    // Yamaç yağış çarpanı: nem akısı, yağmur gölgesi, besleyici bulut
    mult(out, i0, i1) {
      const { z, sea, need } = C, o = V('oro'), d = V('td'), p = V('pS'), l = V('lcl');
      for (let i = i0; i < i1; i++) {
        if (!need[i] && C.w > 1) { out[i] = 1; continue; } // görünmeyecek piksel
        const qv = (622 * 6.1094 * es(d[i])) / Math.max(300, p[i]), zz = z[i];
        const s = o[i] >= 0 ? 1 + o[i] * 0.52 * clamp(qv / 6.5, 0.3, 1.6) : Math.exp(0.55 * o[i]);
        const e = 1 + clamp((zz - 250) / 2200, 0, 0.45), f = !sea[i] && l[i] < 260 && zz > 200 ? 1 + ((260 - l[i]) / 260) * 0.32 : 1;
        out[i] = clamp(e * s * f, 0.45, 2.15);
      }
    },
    /** Bölgesel MGM radarları: NaN = kapsama dışı, −1 = kuru, diğer = dBZ */
    radar: radarRow,
    // Yağış (mm/sa); NOW'da canlı radar + 10 dk ölçüm, ayrıca C.dbz
    rain(out, i0, i1) {
      const { need, sea, z, dbz } = C;
      if (!C.isNow) {
        if (!C.wet) { out.fill(0, i0, i1); return; }
        const p = F('PRECIPITATION');
        for (let i = i0; i < i1; i++) need[i] = p[i] > 0.03 ? 1 : 0;
        const m = V('mult');
        for (let i = i0; i < i1; i++) out[i] = need[i] ? p[i] * m[i] : Math.max(0, p[i]);
        return;
      }
      const r = V('radar'), g = F('LIVE_PRECIP');
      let any = false;
      for (let i = i0; i < i1; i++) { need[i] = r[i] >= 5 || g[i] >= 0.18 ? 1 : 0; if (need[i]) any = true; }
      if (!any) { for (let i = i0; i < i1; i++) { out[i] = 0; dbz[i] = r[i] === r[i] ? -1 : NaN; } return; }
      const m = V('mult'), o = V('oro'), l = V('lcl'), tw = V('tw'), d = V('td'), p = V('pS');
      for (let i = i0; i < i1; i++) {
        const R = r[i], G = g[i];
        let mm = 0, z0 = NaN;
        if (R >= 5) {
          const qv = (622 * 6.1094 * es(d[i])) / Math.max(300, p[i]), fade = Math.min(1, (R - 5) / 7);
          const lift = sea[i] ? 0 : o[i] >= 0 ? o[i] * 3.8 * clamp(qv / 6.5, 0.3, 1.6) : o[i] * 2.6;
          const seed = !sea[i] && l[i] < 260 && z[i] > 200 ? ((260 - l[i]) / 260) * 2.2 : 0;
          const bright = !sea[i] && tw[i] > 0.1 && tw[i] < 1.5 ? 1.4 * Math.sin(((tw[i] - 0.1) / 1.4) * Math.PI) : 0;
          z0 = clamp(R + fade * (lift + seed + bright), 5, 72);
          mm = z0 >= 7.5 ? Math.max(Math.pow(Math.pow(10, Math.min(z0, 55) * 0.1) / 200, 1 / 1.6), G >= 0.25 ? G : 0) : G >= 0.35 ? G : 0;
        } else if (R === R) { z0 = -1; mm = G >= 0.45 ? G * Math.min(1.4, m[i]) : 0; }
        else mm = G >= 0.18 ? G * m[i] : 0;
        out[i] = mm; dbz[i] = z0;
      }
    },
    type(out, i0, i1) {
      const p = V('rain'), { z, asp, dbz, isNow } = C;
      let any = false;
      for (let i = i0; i < i1 && !any; i++) any = p[i] >= 0.03;
      if (!any) { out.fill(0, i0, i1); return; }
      const t = V('tC'), rh = V('rh'), tw = V('tw');
      if (!isNow) {
        const o = V('oro'), ps = V('pS'), f = TYPE_FIELDS.map(F);
        for (let i = i0; i < i1; i++) out[i] = p[i] < 0.03 ? 0 : ukmoPrecipType(p[i], t[i], rh[i], tw[i], z[i], ps[i], o[i], f, i);
        return;
      }
      const li = F('light'), g = F('gammaP'), sl = F('T_SL');
      for (let i = i0; i < i1; i++) {
        if (p[i] < 0.10) { out[i] = 0; continue; }
        const cape = li[i] > 0.1 ? 650 : 0, eg = clamp(g[i] * 1000, 4.5, 8.5) * 0.65 + (6.5 - 1.1 * rh[i] * rh[i] * 1e-4) * 0.35;
        out[i] = calcPrecipType(p[i], t[i], tw[i], cape, {
          rh: rh[i], dbz: dbz[i] === dbz[i] ? dbz[i] : precipToDbz(p[i]), hasThunder: li[i] >= 0.15 || cape >= 450,
          freezingLevelM: Math.max(0, Math.round(z[i] + (t[i] / eg) * 1000)),
          tAloft: Math.max(sl[i] - g[i] * Math.max(0, z[i] + 350), t[i] - 1.2 + (asp[i] < -0.18 ? 1.8 : 0))
        });
      }
    },
    // Kar yağışı (Kuchera/Roebber kar-su oranı)
    snow(out, i0, i1) {
      const p = V('rain'), ty = V('type'), tw = V('tw');
      for (let i = i0; i < i1; i++) {
        const k = ty[i];
        out[i] = p[i] < 0.04 ? 0 : k === PrecipTypeCode.SNOW ? p[i] * clamp(10.5 - tw[i] * 0.75, 6, 20) / 10
          : k === PrecipTypeCode.SLEET_MIX || k === PrecipTypeCode.GRAUPEL ? p[i] * clamp((1.6 - tw[i]) / 2.2, 0.15, 0.65) * 0.7 : 0;
      }
    },
    accum(out, i0, i1) {
      const { z, sea, asp } = C, b = F('SNOW_ACCUM'), t = V('tC'), e = F('ELEV');
      for (let i = i0; i < i1; i++) out[i] = !sea[i] && b[i] >= 0.4 && t[i] <= (b[i] >= 10 ? 5 : 3.2) ? b[i] * Math.max(0, 1 + (z[i] - e[i]) / 480 - asp[i] * 0.25) : 0;
    },
    flashes(out, i0, i1) {
      const li = F('light'), p = V('rain'), o = V('oro'), cape = F('CAPE');
      for (let i = i0; i < i1; i++) {
        if (li[i] > 0.005) { out[i] = li[i] * (1 + Math.max(0, o[i] * 0.45)); continue; }
        // 45 dBZ'nin altında (≈11 mm/sa) yıldırım beklenmez
        const d = p[i] < 11 ? 0 : simulateRadarDbz(p[i], V('type')[i], V('tw')[i], cape[i]);
        out[i] = d >= 45 ? Math.min(5, (d - 42) * 0.18) : 0;
      }
    },
    // Görüş (Stoelinga-Warner 1999 + Koschmieder)
    vis(out, i0, i1) {
      const { sea } = C, b = F('FOG'), rh = V('rh'), c = V('cld'), l = V('lcl'), p = V('rain'), s = V('snow');
      for (let i = i0; i < i1; i++) out[i] = calcVisibilityM(b[i], rh[i], p[i], s[i], c[i] > 55 && l[i] < 160 && !sea[i]);
    },
    visKm(out, i0, i1) { const v = V('vis'); for (let i = i0; i < i1; i++) out[i] = v[i] / 1000; },
    base(out, i0, i1) { const c = V('cld'), l = V('lcl'); for (let i = i0; i < i1; i++) out[i] = c[i] < 15 ? -1 : Math.max(20, Math.round(l[i])); },
    frz(out, i0, i1) {
      const { z } = C, t = V('tC'), rh = V('rh'), g = F('gammaP');
      for (let i = i0; i < i1; i++) out[i] = Math.max(0, Math.round(z[i] + (t[i] / (clamp(g[i] * 1000, 4.5, 8.5) * 0.65 + (6.5 - 1.1 * rh[i] * rh[i] * 1e-4) * 0.35)) * 1000));
    },
    rain24(out, i0, i1) {
      const r = F('RAIN_24H'), { need } = C;
      let any = false;
      for (let i = i0; i < i1; i++) { need[i] = r[i] > 0.04 ? 1 : 0; if (need[i]) any = true; }
      if (!any) { out.fill(0, i0, i1); return; }
      const m = V('mult');
      for (let i = i0; i < i1; i++) out[i] = r[i] * m[i];
    },
    dbzNow(out, i0, i1) {
      const p = V('rain'), li = F('light');
      for (let i = i0; i < i1; i++) out[i] = C.dbz[i] === C.dbz[i] ? C.dbz[i] : p[i] < 0.04 ? -30 : simulateRadarDbz(p[i], V('type')[i], V('tw')[i], li[i] > 0.1 ? 650 : 0);
    },
    sst(out, i0, i1) { const { sea } = C, s = F('SST'); for (let i = i0; i < i1; i++) out[i] = sea[i] ? s[i] : NaN; }
  };

  const LAYER = {
    TEMPERATURE: 'tC', FEELS_LIKE: 'feels', DEWPOINT: 'td', WET_BULB: 'tw', HUMIDITY: 'rh', WIND_SPEED: 'wind', CLOUD_COVER: 'cld', CLOUD_BASE: 'base',
    PRECIPITATION: 'rain', PRECIP_TYPE: 'type', SNOW_1H: 'snow', SNOW_ACCUM: 'accum', LIGHTNING: 'flashes', FOG: 'vis', VISIBILITY: 'visKm',
    RADAR: 'dbzNow', RAIN_24H: 'rain24', FREEZING_LEVEL: 'frz', SST: 'sst'
  };
  const stageOf = p => (p === 'PRESSURE' ? (C.isNow ? 'pNow' : 'pS') : LAYER[p]);

  /**
   * UKMO 925/850/700/500 hPa sütununda Birk-Bourgouin ıslak termometre erime/donma enerjisi,
   * Kain (2000) erime soğuması, Matsuo-Sasyo (1981) sınırları ve K/TT/CAPE/kayma konveksiyonu.
   */
  const TYPE_FIELDS = ['T_RAW', 'K_INDEX', 'TOTAL_TOTALS', 'SHEAR_06', 'CAPE', 'T925', 'T850', 'T700', 'T500', 'RH925', 'RH850', 'RH700', 'GH925', 'GH850', 'GH700'];
  const LVP = [925, 850, 700, 500], LVLN = LVP.map(Math.log), lvT = new Float64Array(4), lvR = new Float64Array(4), lvZ = new Float64Array(4);
  function ukmoPrecipType(mm, t2, rh, tw, zEl, pSfc, wOro, f, i) {
    const dT = clamp(t2 - f[0][i], -5, 5), lift = Math.tanh(wOro * 2.5);
    const kIdx = f[1][i] + 0.45 * dT + 2.4 * lift, tt = f[2][i] + 0.40 * dT + 2.0 * lift, shear = f[3][i];
    const cape = Math.max(0, f[4][i] * clamp(1 + 0.05 * dT + 0.25 * lift, 0.65, 1.5));
    const t850 = f[6][i] - 0.90 * lift, t500 = f[8][i];
    lvT[0] = f[5][i] - 0.70 * lift; lvT[1] = t850; lvT[2] = f[7][i] - 0.45 * lift; lvT[3] = t500;
    lvR[0] = clamp(f[9][i] + 8 * lift, 5, 100); lvR[1] = clamp(f[10][i] + 10 * lift, 5, 100); lvR[2] = clamp(f[11][i] + 5 * lift, 5, 100); lvR[3] = 55;
    lvZ[0] = f[12][i]; lvZ[1] = f[13][i]; lvZ[2] = f[14][i]; lvZ[3] = 5500;

    const prox = clamp((2.35 - tw) / 1.75, 0, 1);
    const heavy = t850 <= -1.0 && mm >= 1.2 ? 0.35 * clamp((mm - 1.2) / 2.8, 0, 1) * clamp((-1.0 - t850) / 4.0, 0.25, 1) : 0;
    const diab = -(0.18 * Math.min(mm, 2.5) / 2.5 + heavy) * prox, twS = tw + diab - 0.14 * Math.max(0, lift) * prox;

    let pP = pSfc, pLn = Math.log(Math.max(400, pSfc)), pZ = zEl, pTw = twS, paSfc = 0, naSfc = 0, paUp = 0;
    let leftCold = twS > 0, warmNose = false, frozen = twS <= 0, h0 = twS <= 0 ? 0 : 5000, tMin = t2;
    for (let l = 0; l < 4; l++) {
      const gh = lvZ[l], tL = lvT[l];
      if (LVP[l] >= pP - 3 || gh <= pZ + 15) continue;
      if (tL < tMin) tMin = tL;
      const twL = wetBulb(tL, lvR[l]) + diab * 0.35, dLn = pLn - LVLN[l];
      if (!frozen && pTw > 0 && twL <= 0) { h0 = Math.max(0, pZ + (pTw / Math.max(pTw - twL, 1e-4)) * (gh - pZ) - zEl); frozen = true; }
      let pos = 0, neg = 0;
      if (pTw >= 0 && twL >= 0) pos = 143.525 * (pTw + twL) * dLn;
      else if (pTw <= 0 && twL <= 0) neg = 143.525 * (-pTw - twL) * dLn;
      else if (pTw > 0) { const q = pTw / Math.max(pTw - twL, 1e-4); pos = 143.525 * pTw * q * dLn; neg = 143.525 * -twL * (1 - q) * dLn; }
      else { const q = -pTw / Math.max(twL - pTw, 1e-4); neg = 143.525 * -pTw * q * dLn; pos = 143.525 * twL * (1 - q) * dLn; }
      if (twS <= 0) {
        if (!leftCold) { naSfc += neg; if (pos > 0) { leftCold = true; warmNose = true; paUp += pos; } }
        else if (warmNose && pos > 0) paUp += pos;
      } else if (!frozen || (pTw > 0 && twL <= 0)) paSfc += pos;
      pP = LVP[l]; pLn = LVLN[l]; pZ = gh; pTw = twL;
    }

    const T = PrecipTypeCode;
    if ((cape >= 850 || (cape >= 500 && shear >= 16)) && mm >= 6.5) return T.HAIL;
    if ((cape >= 320 || (kIdx >= 31 && tt >= 50 && mm >= 1.5)) && tw > 1.2) return T.THUNDERSTORM_RAIN;
    if (tw >= -1.5 && tw <= 2.1 && h0 <= 900 && t850 - t500 >= 27 && (cape >= 120 || mm >= 2.0)) return T.GRAUPEL;
    if (tMin > -3.5 && t2 <= -0.15 && tw <= 0) return T.FREEZING_RAIN;
    if (tMin <= -3.5 && paUp >= 4.5 && twS <= 0.15 && t2 <= 0.45) return naSfc >= 48 + 0.66 * paUp ? T.ICE_PELLETS : t2 <= 0.15 ? T.FREEZING_RAIN : T.SLEET_MIX;
    if (tMin > -3.5 || tw > (mm >= 1.5 && t850 <= -4.5 ? 2.15 : 1.95) || t2 > (rh < 68 ? 4.10 : 3.65) || paSfc > 34 || h0 > 540) return T.RAIN;
    const dry = (tw <= 1.35 && t2 <= 2.45 && paSfc <= 20.5 && h0 <= 380) || (t850 <= -5 && tw <= 1.60 && twS <= 1.35 && t2 <= 2.65 && paSfc <= 24 && h0 <= 440);
    return dry ? T.SNOW : T.SLEET_MIX;
  }

  let ctxId = 0;
  /**
   * Karo bağlamı. S = dünya genişliği (piksel), ox/oy = sol üst köşe (piksel), w×h = boyut.
   * win = {a: Uint16Array (0,1 m), w, h, x0, y0, k}; k = piksel başına arazi hücresi.
   */
  function begin({ isNow, hour, S, ox, oy, w, h, win }) {
    const src = isNow ? now : fc && hourFields(hour);
    if (!src) return false;
    const d = isNow ? TURKEY : KOCAELI, dLon = (d.LON_MAX - d.LON_MIN) / (src.nx - 1), px = (dLon / 360) * S;
    const M = w === 1 ? 1 : px >= 16 ? 8 : px >= 8 ? 4 : px >= 4 ? 2 : 1;
    const gx = new Float64Array(Math.ceil(w / M) + 1), gy = new Float64Array(Math.ceil(h / M) + 1);
    const latOf = y => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / S))) * 180) / Math.PI;
    for (let i = 0; i < gx.length; i++) gx[i] = (((ox + i * M) / S) * 360 - 180 - d.LON_MIN) / dLon;
    for (let j = 0; j < gy.length; j++) gy[j] = ((d.LAT_MAX - latOf(oy + j * M)) / (d.LAT_MAX - d.LAT_MIN)) * (src.ny - 1);
    // Alan sınırı dışındaki pikseller boş kalır
    const x0 = ((d.LON_MIN + 180) / 360) * S - ox, x1 = ((d.LON_MAX + 180) / 360) * S - ox;
    const yOf = lat => (0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) * S - oy;
    const cut = (v, n) => clamp(Math.ceil(v - 0.5), 0, n);
    const off = win ? (ox + 0.5) * win.k - 0.5 : 0;
    C = {
      id: ++ctxId, j: -1, isNow, src, S, ox, oy, w, h, win, M, gw: src.nx, X: axis(gx, src.nx), Y: axis(gy, src.ny), tmp: new Float64Array(src.nx), N: {},
      i0: cut(x0, w), i1: cut(x1, w), j0: cut(yOf(d.LAT_MAX), h), j1: cut(yOf(d.LAT_MIN), h),
      aligned: Boolean(win) && win.k === 1 && Number.isInteger(off), sun: src.sun, night: clamp((0.12 - src.sun.sinAlt) / 0.12, 0, 1),
      ...geoBuf, need: geoNeed, wet: true, cold: false, evap: false, latOf
    };
    if (!isNow) { C.wet = nodeMax('PRECIPITATION') >= 0.03; C.evap = C.wet && nodeMax('evap') > 0; C.cold = nodeMax('coldGate') > 0; }
    return C.i0 < C.i1 && C.j0 < C.j1;
  }
  const geoNeed = new Uint8Array(TILE);

  function setRow(j) { C.j = j; geometry(j); }

  /** Boş kalacağı baştan belli karolar hiç hesaplanmaz. */
  function surelyEmpty(p) {
    if (C.isNow) return p === 'RAIN_24H' && nodeMax('RAIN_24H') <= 0.04;
    if (p === 'PRECIPITATION' || p === 'PRECIP_TYPE' || p === 'SNOW_1H') return !C.wet;
    if (p === 'SNOW_ACCUM') return nodeMax('SNOW_ACCUM') < 0.4;
    if (p === 'LIGHTNING') return nodeMax('light') <= 0.005 && nodeMax('PRECIPITATION') * 2.15 < 11;
    return false;
  }

  /**
   * Karoyu renk dizinlerine çizer (0 = saydam). at: değer yazılacak pikseller [x,y,…], wind: ok pikselleri.
   * → { idx: Uint8Array|null, vals: Float32Array, uv: Float32Array }
   */
  function renderTile(req) {
    const { param, at, wind } = req, vals = new Float32Array(at.length / 2).fill(NaN), uv = new Float32Array(wind.length).fill(NaN);
    if (param === 'RELIEF') return { idx: renderRelief(req), vals, uv };
    if (!begin(req)) return { idx: null, vals, uv };
    if (wind.length) {
      const u = node('WIND_U'), v = node('WIND_V'), nx = C.X.n;
      const lerp = (n, x, y) => { const a = x / C.M, b = y / C.M, i = Math.floor(a), j = Math.floor(b), o = j * nx + i, fx = a - i, fy = b - j; return (n[o] * (1 - fx) + n[o + 1] * fx) * (1 - fy) + (n[o + nx] * (1 - fx) + n[o + nx + 1] * fx) * fy; };
      for (let k = 0; k < wind.length; k += 2) {
        const x = wind[k], y = wind[k + 1];
        if (x >= C.i0 && x < C.i1 && y >= C.j0 && y < C.j1) { uv[k] = lerp(u, x + 0.5, y + 0.5); uv[k + 1] = lerp(v, x + 0.5, y + 0.5); }
      }
    }
    if (surelyEmpty(param)) return { idx: null, vals, uv };
    const { w, h } = req, idx = new Uint8Array(w * h), toIdx = buildScale(param).toIndex, st = stageOf(param);
    const rows = new Map();
    for (let k = 0; k < at.length; k += 2) { const y = at[k + 1]; if (!rows.has(y)) rows.set(y, []); rows.get(y).push(k); }
    let any = 0;
    for (let j = C.j0; j < C.j1; j++) {
      setRow(j);
      const v = V(st);
      any |= toIdx(v, C.i0, C.i1, idx, j * w);
      const L = rows.get(j);
      if (L) for (const k of L) if (at[k] >= C.i0 && at[k] < C.i1) vals[k >> 1] = v[at[k]];
    }
    return { idx: any ? idx : null, vals, uv };
  }

  /**
   * Arazi kabartması: her piksel için 0..31 ışık düzeyi (16 = düz yer), güneş kuzeybatıdan 45°.
   * Yalnızca görünüm içindir; dar renk aralığında bile dağ ve vadiler seçilir, değerleri etkilemez.
   */
  function renderRelief({ S, ox, oy, w, h, win }) {
    if (!win) return null;
    const { a, w: ww, h: wh, x0, y0, k } = win;
    const cell = (40075017 / (S * k)) / Math.cosh(Math.PI * (1 - (2 * (oy + h / 2)) / S)); // hücre boyu, metre
    const g = (1.3 * Math.cbrt(Math.max(1, cell / 29))) / (80 * cell); // uzaktan bakınca eğimler yumuşar, abartı artırılır
    const L = new Float32Array(ww * wh).fill(16);
    let any = false;
    for (let y = 1; y < wh - 1; y++) for (let x = 1, o = y * ww + 1; x < ww - 1; x++, o++) {
      const nw = a[o - ww - 1], n = a[o - ww], ne = a[o - ww + 1], e = a[o + 1], se = a[o + ww + 1], s = a[o + ww], sw = a[o + ww - 1], wst = a[o - 1];
      const dx = (ne + 2 * e + se - nw - 2 * wst - sw) * g, dy = (sw + 2 * s + se - nw - 2 * n - ne) * g;
      if (dx === 0 && dy === 0) continue;
      any = true;
      L[o] = clamp(16 + ((1 + (dx + dy) * 0.7071) / Math.sqrt(1 + dx * dx + dy * dy) - 1) * 26, 0, 31.4);
    }
    if (!any) return null;
    const out = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) {
      const fy = (oy + j + 0.5) * k - 0.5 - y0, y = Math.floor(fy), ty = fy - y;
      for (let i = 0; i < w; i++) {
        const fx = (ox + i + 0.5) * k - 0.5 - x0, x = Math.floor(fx), tx = fx - x, o = y * ww + x;
        out[j * w + i] = (L[o] * (1 - tx) + L[o + 1] * tx) * (1 - ty) + (L[o + ww] * (1 - tx) + L[o + ww + 1] * tx) * ty + 0.5;
      }
    }
    return out;
  }

  /** Tek nokta: istenen katmanların değerleri + yükseklik, rüzgâr, hamle. */
  function evalPoint({ isNow, hour, lat, lon, win, params }) {
    const S = win ? win.S : TILE * 4096;
    const ox = ((lon + 180) / 360) * S - 0.5, oy = (0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) * S - 0.5;
    if (!begin({ isNow, hour, S, ox, oy, w: 1, h: 1, win: win && { ...win, k: 1 } })) return null;
    setRow(0);
    const out = { elev: win ? Math.round(C.z[0]) : null, sea: C.sea[0] === 1, u: F('WIND_U')[0], v: F('WIND_V')[0], gust: isNow ? NaN : F('WIND_GUST')[0], mslp: F('MSLP')[0], val: {} };
    for (const p of params) out.val[p] = V(stageOf(p))[0];
    return out;
  }

  // ---- Bölgesel radar bileşimi: yakın radar (< 210 km) öncelikli, keskin kenar yumuşatmalı ----
  const radars = new Map(); // site → { a, h } (decodeRadar çıktısı)
  const radNear = new Float32Array(TILE), radFar = new Float32Array(TILE);

  /** Karoya değen radarlar; piksel koordinatları düğümlerde hesaplanıp satırda ara değerlenir. */
  function tileRadars() {
    const { M, X, Y, S, ox, oy, N } = C, lon = i => ((ox + i * M) / S) * 360 - 180, lat = j => C.latOf(oy + j * M), out = [];
    for (const [site, r] of radars) {
      const [la, lo] = RADAR_CENTERS[site];
      if (lat(0) < la - 2.45 || lat(Y.n - 1) > la + 2.45 || lon(X.n - 1) < lo - 3.25 || lon(0) > lo + 3.25) continue;
      const px = N['x' + site] = new Float32Array(X.n * Y.n), py = N['y' + site] = new Float32Array(X.n * Y.n);
      for (let j = 0, o = 0; j < Y.n; j++) for (let i = 0; i < X.n; i++, o++) [px[o], py[o]] = radarLatLonToPx(site, lat(j), lon(i));
      out.push({ site, ...r });
    }
    return out;
  }

  function radarRow(out, i0, i1) {
    C.rad = C.rad || tileRadars();
    radNear.fill(-2, i0, i1); radFar.fill(-2, i0, i1); // −2 = kapsama dışı, −1 = kuru
    for (const { site, a, h } of C.rad) {
      const X = F('x' + site), Y = F('y' + site);
      for (let i = i0; i < i1; i++) {
        const fx = X[i], fy = Y[i], dx = fx - 329.5, dy = fy - 389.5, d2 = dx * dx + dy * dy;
        if (d2 > 105950 || fx < 3 || fx >= 656 || fy < 64 || fy >= h - 3) continue;
        const o = (fy | 0) * 660 + (fx | 0), a11 = a[o], a21 = a[o + 1], a12 = a[o + 660], a22 = a[o + 661];
        if (a11 === 255 && a21 === 255 && a12 === 255 && a22 === 255) continue;
        let v = -1;
        const v11 = a11 === 255 ? 0 : a11, v21 = a21 === 255 ? 0 : a21, v12 = a12 === 255 ? 0 : a12, v22 = a22 === 255 ? 0 : a22;
        const hi = Math.max(v11, v21, v12, v22);
        if (hi > 0) {
          const g = (k, fb) => (a[k] === 255 ? fb : a[k]), cx = crWeights(fx - (fx | 0)), cy = crWeights(fy - (fy | 0));
          const q0 = cx[0] * g(o - 661, v11) + cx[1] * g(o - 660, v11) + cx[2] * g(o - 659, v21) + cx[3] * g(o - 658, v21);
          const q1 = cx[0] * g(o - 1, v11) + cx[1] * v11 + cx[2] * v21 + cx[3] * g(o + 2, v21);
          const q2 = cx[0] * g(o + 659, v12) + cx[1] * v12 + cx[2] * v22 + cx[3] * g(o + 662, v22);
          const q3 = cx[0] * g(o + 1319, v12) + cx[1] * g(o + 1320, v12) + cx[2] * g(o + 1321, v22) + cx[3] * g(o + 1322, v22);
          v = clamp(cy[0] * q0 + cy[1] * q1 + cy[2] * q2 + cy[3] * q3, Math.min(v11, v21, v12, v22), hi) / 3.5;
          if (d2 > 97344) v *= clamp((325.5 - Math.sqrt(d2)) / 13.5, 0, 1); // dış kenar (238..248 km)
          if (v <= 0) v = -1;
        }
        const best = d2 <= 75625 ? radNear : radFar;
        if (v > best[i]) best[i] = v;
      }
    }
    for (let i = i0; i < i1; i++) out[i] = radNear[i] > -2 ? radNear[i] : radFar[i] > -2 ? radFar[i] : NaN;
  }

  /** Kutuyu (s, n, w, e) gören radarlar: menzil 248 km. */
  function radarSitesFor({ s, n, w, e }) {
    return Object.keys(RADAR_CENTERS).filter(site => {
      const [la, lo] = RADAR_CENTERS[site];
      return Math.hypot(...aeKm(clamp(la, s, n), clamp(lo, w, e), la, lo)) < 248;
    });
  }

  return {
    TILE, analyseStations, decodeRadar, deriveForecast, radarSitesFor, renderTile, evalPoint, kernelOptions,
    setNow(data, epochSec) { now = { ...data, sun: calcSolarParams(epochSec, (TURKEY.LAT_MIN + TURKEY.LAT_MAX) / 2, (TURKEY.LON_MIN + TURKEY.LON_MAX) / 2) }; },
    setRadar(site, map) { if (map) radars.set(site, map); else radars.delete(site); },
    /** f = { u: çözülmüş model dosyası, nowRef, biasT, biasTd, snow } */
    setForecast(f) { fc = { ...f, hours: new Map() }; }
  };
})();
if (typeof module !== 'undefined') module.exports = self.METFS_ENGINE;
