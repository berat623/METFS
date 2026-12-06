/* ==========================================================================
   METFS 1 KM & METFS NOW — WeatherParameter, PrecipTypeCode & ColorScaleFactory
   Exact 1:1 port of WeatherModels.kt & ColorScale.kt
   ========================================================================== */

window.METFS_SCALES = (function () {
  const PrecipTypeCode = {
    NONE: 0,
    RAIN: 1,
    THUNDERSTORM_RAIN: 2,
    FREEZING_RAIN: 3,
    ICE_PELLETS: 4,
    SLEET_MIX: 5,
    GRAUPEL: 6,
    HAIL: 7,
    SNOW: 8,
    labelTr(code) {
      switch (code) {
        case 1: return 'Yağmur';
        case 2: return 'Gökgürültülü Yağmur';
        case 3: return 'Donan Yağmur';
        case 4: return 'Buz Paleti';
        case 5: return 'Sulu Kar';
        case 6: return 'Graupel';
        case 7: return 'Dolu';
        case 8: return 'Kar';
        default: return 'Yağış Yok';
      }
    }
  };

  const PARAMS = {
    TEMPERATURE:    { id: 'TEMPERATURE',    label: 'Sıcaklık',          unit: '°C',         decimals: 1 },
    FEELS_LIKE:     { id: 'FEELS_LIKE',     label: 'Hissedilen',        unit: '°C',         decimals: 1 },
    DEWPOINT:       { id: 'DEWPOINT',       label: 'Çiğ Noktası',       unit: '°C',         decimals: 1 },
    HUMIDITY:       { id: 'HUMIDITY',       label: 'Nem',               unit: '%',          decimals: 0 },
    CLOUD_COVER:    { id: 'CLOUD_COVER',    label: 'Bulutluluk',        unit: '%',          decimals: 0 },
    WIND_SPEED:     { id: 'WIND_SPEED',     label: 'Rüzgar',            unit: 'km/h',       decimals: 1 },
    PRECIPITATION:  { id: 'PRECIPITATION',  label: 'Yağış',             unit: 'mm/s',       decimals: 1 },
    PRECIP_TYPE:    { id: 'PRECIP_TYPE',    label: 'Yağış Tipi',        unit: 'tip',        decimals: 0, isCategorical: true },
    SNOW_1H:        { id: 'SNOW_1H',        label: 'Kar Yağışı',        unit: 'cm/s',       decimals: 1 },
    SNOW_ACCUM:     { id: 'SNOW_ACCUM',     label: 'Kar Birikimi',      unit: 'cm',         decimals: 1 },
    LIGHTNING:      { id: 'LIGHTNING',      label: 'Gökgürültüsü',      unit: 'fl/km²/s',   decimals: 2 },
    FOG:            { id: 'FOG',            label: 'Sis',               unit: 'm',          decimals: 0 },
    RADAR:          { id: 'RADAR',          label: 'Radar',             unit: 'dBZ',        decimals: 0 },
    SAT_IR:         { id: 'SAT_IR',         label: 'Uydu IR',           unit: '°C',         decimals: 0 },
    SAT_VIS:        { id: 'SAT_VIS',        label: 'Uydu Görünür',      unit: '%',          decimals: 0 },
    WET_BULB:       { id: 'WET_BULB',       label: 'Islak Termometre',  unit: '°C',         decimals: 1 },
    CLOUD_BASE:     { id: 'CLOUD_BASE',     label: 'Bulut Tabanı',      unit: 'm',          decimals: 0 },
    PRESSURE:       { id: 'PRESSURE',       label: 'Basınç',            unit: 'hPa',        decimals: 1 },
    ICING:          { id: 'ICING',          label: 'Yol Buzlanması',    unit: '%',          decimals: 0 },
    RAIN_1H:        { id: 'RAIN_1H',        label: 'Yağış 1 sa',        unit: 'mm',         decimals: 1 },
    RAIN_24H:       { id: 'RAIN_24H',       label: 'Yağış 24 sa',       unit: 'mm',         decimals: 1 },
    SNOW_DEPTH:     { id: 'SNOW_DEPTH',     label: 'Kar Kalınlığı',     unit: 'cm',         decimals: 0 },
    FREEZING_LEVEL: { id: 'FREEZING_LEVEL', label: 'Donma Seviyesi',    unit: 'm',          decimals: 0 },
    SST:            { id: 'SST',            label: 'Deniz Suyu Sıc.',   unit: '°C',         decimals: 1 },
    ROAD_TEMP:      { id: 'ROAD_TEMP',      label: 'Yol Sıcaklığı',     unit: '°C',         decimals: 1 },
    WIND_CHILL:     { id: 'WIND_CHILL',     label: 'Rüzgâr Soğuması',   unit: '°C',         decimals: 1 },
    WBGT:           { id: 'WBGT',           label: 'Isı Stresi (WBGT)', unit: '°C',         decimals: 1 },
    VISIBILITY:     { id: 'VISIBILITY',     label: 'Görüş Mesafesi',    unit: 'km',         decimals: 1 },
    SNOW_RATE:      { id: 'SNOW_RATE',      label: 'Kar Yoğunluğu',     unit: 'cm/sa',      decimals: 1 },
    FIRE_RISK:      { id: 'FIRE_RISK',      label: 'Yangın Riski',      unit: '%',          decimals: 0 }
  };

  const METFS_LAYERS = [
    'TEMPERATURE', 'FEELS_LIKE', 'DEWPOINT', 'HUMIDITY', 'CLOUD_COVER', 'WIND_SPEED',
    'PRESSURE', 'PRECIPITATION', 'PRECIP_TYPE', 'SNOW_1H', 'SNOW_ACCUM', 'LIGHTNING',
    'FOG', 'RADAR', 'SAT_IR', 'SAT_VIS'
  ];

  const NOW_LAYERS = [
    'TEMPERATURE', 'FEELS_LIKE', 'WET_BULB', 'DEWPOINT', 'HUMIDITY', 'WIND_SPEED',
    'PRECIP_TYPE', 'RADAR', 'PRECIPITATION', 'FOG', 'CLOUD_COVER', 'CLOUD_BASE',
    'PRESSURE', 'LIGHTNING', 'RAIN_1H', 'RAIN_24H', 'SNOW_DEPTH', 'ICING',
    'ROAD_TEMP', 'WIND_CHILL', 'WBGT', 'VISIBILITY', 'SNOW_RATE', 'FIRE_RISK',
    'FREEZING_LEVEL', 'SST'
  ];

  function rgba(r, g, b, a) {
    return [r, g, b, a];
  }

  function rgbaCss(c) {
    return `rgba(${c[0]},${c[1]},${c[2]},${(c[3] / 255).toFixed(3)})`;
  }

  function buildLut(stops) {
    const lut = new Uint8Array(256 * 4);
    const segs = stops.length - 1;
    for (let i = 0; i < 256; i++) {
      const pos = (i / 255) * segs;
      const s0 = Math.min(Math.floor(pos), segs - 1);
      const f = pos - s0;
      const c0 = stops[s0], c1 = stops[s0 + 1];
      lut[i * 4]     = Math.round(c0[0] + (c1[0] - c0[0]) * f);
      lut[i * 4 + 1] = Math.round(c0[1] + (c1[1] - c0[1]) * f);
      lut[i * 4 + 2] = Math.round(c0[2] + (c1[2] - c0[2]) * f);
      lut[i * 4 + 3] = Math.round(c0[3] + (c1[3] - c0[3]) * f);
    }
    return lut;
  }

  function generateTicks(lo, hi, count) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const raw = lo + (hi - lo) * i / (count - 1);
      out.push(hi - lo <= 8 ? Math.round(raw * 10) / 10 : Math.round(raw));
    }
    return out;
  }

  function isClear(paramId, v) {
    if (v == null || Number.isNaN(v)) return true;
    switch (paramId) {
      case 'PRECIPITATION': return v < 0.04;
      case 'SNOW_1H': return v < 0.05;
      case 'SNOW_ACCUM': return v < 0.1;
      case 'LIGHTNING': return v < 0.01;
      case 'FOG': return v >= 10000;
      case 'RADAR': return v < 5;
      case 'CLOUD_BASE': return v < 0;
      case 'ICING': return v < 4;
      case 'RAIN_1H':
      case 'RAIN_24H': return v < 0.1;
      case 'SNOW_DEPTH': return v < 0.5;
      case 'SNOW_RATE': return v < 0.05;
      case 'FIRE_RISK': return v < 3;
      case 'VISIBILITY': return v >= 30;
      default: return false;
    }
  }

  function makeSpec(opts) {
    const spec = Object.assign({ categories: [], logScale: false, tickLabels: null }, opts);
    spec.colorAt = function (v, outRgba, offset) {
      if (spec.parameter === 'PRECIP_TYPE') {
        const c = Math.max(0, Math.min(8, Math.round(v || 0)));
        const col = spec.catMap[c];
        if (!col) { outRgba[offset + 3] = 0; return; }
        outRgba[offset] = col[0]; outRgba[offset + 1] = col[1]; outRgba[offset + 2] = col[2]; outRgba[offset + 3] = col[3];
        return;
      }
      if (isClear(spec.parameter, v)) {
        outRgba[offset + 3] = 0;
        return;
      }
      let frac;
      if (spec.logScale) {
        const mn = Math.max(spec.minVal, 1e-4);
        frac = (Math.log(Math.max(v, mn)) - Math.log(mn)) / Math.max(1e-4, Math.log(spec.maxVal) - Math.log(mn));
      } else {
        frac = (v - spec.minVal) / Math.max(1e-4, spec.maxVal - spec.minVal);
      }
      const idx = Math.max(0, Math.min(255, Math.round(Math.max(0, Math.min(1, frac)) * 255))) * 4;
      outRgba[offset]     = spec.lut[idx];
      outRgba[offset + 1] = spec.lut[idx + 1];
      outRgba[offset + 2] = spec.lut[idx + 2];
      outRgba[offset + 3] = spec.lut[idx + 3];
    };
    return spec;
  }

  function makeDynamicRange(dataMin, dataMax, floorMin, ceilMax, minSpan, stepCandidates) {
    const dMin = Number.isFinite(dataMin) ? dataMin : floorMin;
    const dMax = Number.isFinite(dataMax) ? dataMax : ceilMax;
    const rawLo = Math.max(floorMin, Math.floor(dMin));
    const rawHi = Math.min(ceilMax, Math.ceil(dMax));
    const span = Math.max(minSpan, rawHi - rawLo);
    let step = stepCandidates[stepCandidates.length - 1];
    for (const s of stepCandidates) {
      if (s * 4 >= span) { step = s; break; }
    }
    const lo = Math.max(floorMin, Math.floor(rawLo / step) * step);
    const hi = Math.min(ceilMax, lo + step * 4);
    const actualLo = hi - step * 4;
    const ticks = [actualLo, actualLo + step, actualLo + step * 2, actualLo + step * 3, hi];
    return { lo: actualLo, hi, ticks };
  }

  function buildTemperatureScale(paramId, dataMin, dataMax) {
    const lo = Math.floor(((Number.isFinite(dataMin) ? dataMin : -4) - 0.5) / 2) * 2;
    const rawHi = Math.ceil(((Number.isFinite(dataMax) ? dataMax : 24) + 0.5) / 2) * 2;
    const rawSpan = Math.max(8, rawHi - lo);
    const tickStep = rawSpan <= 8 ? 2 : rawSpan <= 12 ? 3 : rawSpan <= 16 ? 4 : rawSpan <= 20 ? 5 : rawSpan <= 24 ? 6 : rawSpan <= 32 ? 8 : 10;
    const hi = lo + tickStep * 4;
    const ticks = [lo, lo + tickStep, lo + tickStep * 2, lo + tickStep * 3, hi];
    const stops = paramId === 'DEWPOINT' ? [
      rgba(92, 64, 153, 235), rgba(69, 117, 180, 235), rgba(79, 179, 191, 235),
      rgba(102, 194, 130, 235), rgba(214, 214, 92, 235), rgba(244, 143, 66, 235), rgba(215, 48, 39, 235)
    ] : [
      rgba(49, 54, 149, 235), rgba(69, 117, 180, 235), rgba(116, 173, 209, 235),
      rgba(171, 217, 233, 235), rgba(158, 218, 130, 235), rgba(254, 224, 139, 235),
      rgba(253, 174, 97, 235), rgba(244, 109, 67, 235), rgba(215, 48, 39, 235)
    ];
    return makeSpec({ parameter: paramId, minVal: lo, maxVal: hi, unit: '°C', ticks, gradientColors: stops, lut: buildLut(stops) });
  }

  function build(paramId, dataMin = -2, dataMax = 22) {
    switch (paramId) {
      case 'TEMPERATURE':
      case 'FEELS_LIKE':
      case 'DEWPOINT':
      case 'WET_BULB':
        return buildTemperatureScale(paramId, dataMin, dataMax);
      case 'HUMIDITY': {
        const st = [rgba(217, 149, 75, 225), rgba(238, 206, 128, 225), rgba(194, 230, 153, 225), rgba(102, 194, 164, 225), rgba(44, 143, 196, 225), rgba(13, 71, 161, 235)];
        const r = makeDynamicRange(dataMin, dataMax, 0, 100, 20, [5, 10, 15, 20, 25]);
        return makeSpec({ parameter: paramId, minVal: r.lo, maxVal: r.hi, unit: '%', ticks: r.ticks, gradientColors: st, lut: buildLut(st) });
      }
      case 'CLOUD_COVER': {
        const st = [rgba(235, 243, 252, 12), rgba(206, 220, 236, 75), rgba(173, 191, 212, 145), rgba(132, 150, 173, 205), rgba(82, 97, 118, 242)];
        const r = makeDynamicRange(dataMin, dataMax, 0, 100, 20, [5, 10, 15, 20, 25]);
        return makeSpec({ parameter: paramId, minVal: r.lo, maxVal: r.hi, unit: '%', ticks: r.ticks, gradientColors: st, lut: buildLut(st) });
      }
      case 'WIND_SPEED': {
        const hi = !Number.isFinite(dataMax) ? 40 : (dataMax <= 18 ? 20 : dataMax <= 35 ? 40 : dataMax <= 55 ? 60 : dataMax <= 75 ? 80 : 100);
        const st = [rgba(214, 236, 252, 175), rgba(100, 181, 246, 210), rgba(38, 166, 154, 225), rgba(255, 193, 7, 235), rgba(245, 124, 0, 240), rgba(211, 47, 47, 245), rgba(142, 36, 170, 250)];
        return makeSpec({ parameter: paramId, minVal: 0, maxVal: hi, unit: 'km/h', ticks: generateTicks(0, hi, 5), gradientColors: st, lut: buildLut(st) });
      }
      case 'PRECIPITATION': {
        const hi = !Number.isFinite(dataMax) ? 5 : (dataMax <= 2 ? 4 : dataMax <= 5 ? 6 : dataMax <= 10 ? 12 : dataMax <= 20 ? 20 : 32);
        const st = [rgba(144, 202, 249, 150), rgba(66, 165, 245, 205), rgba(25, 118, 210, 225), rgba(48, 63, 159, 235), rgba(123, 31, 162, 245), rgba(194, 24, 91, 250)];
        return makeSpec({ parameter: paramId, minVal: 0, maxVal: hi, unit: 'mm/s', ticks: generateTicks(0, hi, 5), gradientColors: st, lut: buildLut(st) });
      }
      case 'PRECIP_TYPE': {
        const catMap = [
          null,
          rgba(30, 136, 229, 232),
          rgba(101, 31, 255, 242),
          rgba(229, 57, 53, 242),
          rgba(171, 71, 188, 238),
          rgba(0, 188, 212, 236),
          rgba(251, 140, 0, 242),
          rgba(236, 64, 122, 248),
          rgba(227, 242, 255, 242)
        ];
        const categories = [
          { code: 8, label: 'Kar', color: catMap[8] },
          { code: 5, label: 'Sulu Kar', color: catMap[5] },
          { code: 1, label: 'Yağmur', color: catMap[1] },
          { code: 2, label: 'Gökgür. Yağ.', color: catMap[2] },
          { code: 6, label: 'Graupel', color: catMap[6] },
          { code: 4, label: 'Buz Paleti', color: catMap[4] },
          { code: 3, label: 'Donan Yağ.', color: catMap[3] },
          { code: 7, label: 'Dolu', color: catMap[7] }
        ];
        return makeSpec({ parameter: paramId, minVal: 0, maxVal: 8, unit: 'Yağış Tipi', ticks: [], gradientColors: [catMap[1], catMap[8]], lut: null, catMap, categories });
      }
      case 'SNOW_1H': {
        const hi = !Number.isFinite(dataMax) ? 4 : (dataMax <= 2.5 ? 4 : dataMax <= 6 ? 8 : dataMax <= 12 ? 12 : 20);
        const st = [rgba(214, 234, 255, 165), rgba(144, 202, 249, 215), rgba(121, 134, 203, 232), rgba(126, 87, 194, 242), rgba(171, 71, 188, 248)];
        return makeSpec({ parameter: paramId, minVal: 0, maxVal: hi, unit: 'cm/s', ticks: generateTicks(0, hi, 5), gradientColors: st, lut: buildLut(st) });
      }
      case 'SNOW_ACCUM': {
        const hi = !Number.isFinite(dataMax) ? 16 : (dataMax <= 6 ? 8 : dataMax <= 14 ? 16 : dataMax <= 28 ? 32 : dataMax <= 55 ? 60 : 100);
        const st = [rgba(56, 189, 248, 205), rgba(37, 99, 235, 222), rgba(67, 56, 202, 232), rgba(124, 58, 237, 240), rgba(192, 38, 211, 246), rgba(225, 29, 72, 252)];
        return makeSpec({ parameter: paramId, minVal: 0, maxVal: hi, unit: 'cm', ticks: generateTicks(0, hi, 5), gradientColors: st, lut: buildLut(st) });
      }
      case 'LIGHTNING': {
        const st = [rgba(255, 241, 118, 200), rgba(255, 193, 7, 225), rgba(255, 112, 0, 238), rgba(229, 28, 35, 246), rgba(186, 0, 140, 250), rgba(255, 235, 255, 252)];
        return makeSpec({ parameter: paramId, minVal: 0.01, maxVal: 10, unit: 'fl/km²/s', ticks: [0.01, 0.056, 0.32, 1.8, 10], tickLabels: ['0,01', '0,05', '0,3', '2', '10'], logScale: true, gradientColors: st, lut: buildLut(st) });
      }
      case 'FOG': {
        const st = [rgba(250, 250, 255, 248), rgba(222, 224, 236, 232), rgba(190, 194, 212, 200), rgba(160, 166, 186, 150), rgba(140, 148, 170, 80)];
        return makeSpec({ parameter: paramId, minVal: 50, maxVal: 10000, unit: 'görüş m', ticks: [50, 190, 700, 2700, 10000], tickLabels: ['50', '200', '700', '2,7k', '10k'], logScale: true, gradientColors: st, lut: buildLut(st) });
      }
      case 'RADAR': {
        // Smooth continuous HD radar palette (RainViewer/Windy style with soft alpha feathering at 5..14 dBZ)
        const stops = [
          [5,  rgba(96, 215, 255, 42)],
          [10, rgba(56, 189, 248, 150)],
          [15, rgba(37, 132, 245, 208)],
          [19, rgba(29, 78, 216, 226)],
          [23, rgba(34, 211, 102, 236)],
          [29, rgba(22, 163, 74, 242)],
          [35, rgba(163, 230, 53, 246)],
          [40, rgba(250, 204, 21, 249)],
          [45, rgba(249, 115, 22, 251)],
          [50, rgba(239, 68, 68, 253)],
          [55, rgba(185, 28, 28, 254)],
          [60, rgba(217, 70, 239, 255)],
          [68, rgba(168, 85, 247, 255)],
          [75, rgba(245, 208, 254, 255)]
        ];
        const lut = new Uint8Array(256 * 4);
        for (let i = 0; i < 256; i++) {
          const dbz = 5 + (70 * i) / 255;
          let s0 = stops[0], s1 = stops[stops.length - 1];
          for (let k = 0; k < stops.length - 1; k++) {
            if (dbz >= stops[k][0] && dbz <= stops[k + 1][0]) {
              s0 = stops[k]; s1 = stops[k + 1]; break;
            }
          }
          const f = Math.max(0, Math.min(1, (dbz - s0[0]) / Math.max(1e-4, s1[0] - s0[0])));
          const c0 = s0[1], c1 = s1[1];
          lut[i * 4]     = Math.round(c0[0] + (c1[0] - c0[0]) * f);
          lut[i * 4 + 1] = Math.round(c0[1] + (c1[1] - c0[1]) * f);
          lut[i * 4 + 2] = Math.round(c0[2] + (c1[2] - c0[2]) * f);
          lut[i * 4 + 3] = Math.round(c0[3] + (c1[3] - c0[3]) * f);
        }
        const legendColors = stops.map(s => rgba(s[1][0], s[1][1], s[1][2], Math.max(195, s[1][3])));
        return makeSpec({ parameter: paramId, minVal: 5, maxVal: 75, unit: 'dBZ', ticks: [5, 20, 40, 55, 75], tickLabels: ['5', '20', '40', '55', '75'], gradientColors: legendColors, lut });
      }
      case 'SAT_IR': {
        const lo = -70, hi = 30;
        const lut = new Uint8Array(256 * 4);
        for (let i = 0; i < 256; i++) {
          const t = lo + (hi - lo) * i / 255;
          let c;
          if (t > -32) {
            const f = Math.max(0, Math.min(1, (t + 32) / 62));
            const g = Math.round(235 - 205 * f);
            c = rgba(g, g, g, 232);
          } else if (t > -42) c = rgba(120, 220, 255, 240);
          else if (t > -52) c = rgba(30, 110, 235, 244);
          else if (t > -58) c = rgba(40, 200, 70, 246);
          else if (t > -63) c = rgba(250, 230, 30, 248);
          else if (t > -67) c = rgba(240, 60, 30, 250);
          else c = rgba(200, 40, 200, 252);
          lut[i * 4] = c[0]; lut[i * 4 + 1] = c[1]; lut[i * 4 + 2] = c[2]; lut[i * 4 + 3] = c[3];
        }
        const st = [rgba(200, 40, 200, 252), rgba(240, 60, 30, 250), rgba(30, 110, 235, 244), rgba(230, 230, 230, 232), rgba(120, 120, 120, 232), rgba(30, 30, 30, 232)];
        return makeSpec({ parameter: paramId, minVal: lo, maxVal: hi, unit: '°C (Tb)', ticks: [-70, -45, -20, 5, 30], gradientColors: st, lut });
      }
      case 'SAT_VIS': {
        const lut = new Uint8Array(256 * 4);
        for (let i = 0; i < 256; i++) {
          const g = Math.min(255, Math.round(255 * Math.sqrt(i / 255)));
          lut[i * 4] = g; lut[i * 4 + 1] = g; lut[i * 4 + 2] = g; lut[i * 4 + 3] = 240;
        }
        const st = [rgba(0, 0, 0, 240), rgba(128, 128, 128, 240), rgba(180, 180, 180, 240), rgba(220, 220, 220, 240), rgba(255, 255, 255, 240)];
        return makeSpec({ parameter: paramId, minVal: 0, maxVal: 100, unit: '% yansıma', ticks: [0, 25, 50, 75, 100], gradientColors: st, lut });
      }
      case 'CLOUD_BASE': {
        const st = [rgba(200, 30, 60, 240), rgba(245, 120, 40, 235), rgba(250, 210, 70, 230), rgba(120, 200, 120, 225), rgba(90, 160, 220, 220), rgba(200, 215, 245, 210)];
        return makeSpec({ parameter: paramId, minVal: 30, maxVal: 4000, unit: 'taban m', ticks: [30, 100, 300, 1000, 4000], tickLabels: ['30', '100', '300', '1000', '4000'], logScale: true, gradientColors: st, lut: buildLut(st) });
      }
      case 'PRESSURE': {
        const st = [
          rgba(88, 28, 135, 235), rgba(37, 99, 235, 232), rgba(14, 165, 233, 225),
          rgba(52, 211, 153, 220), rgba(250, 204, 21, 225), rgba(249, 115, 22, 232), rgba(220, 38, 38, 238)
        ];
        const r = makeDynamicRange(dataMin, dataMax, 650, 1060, 8, [2, 5, 10, 20, 40, 50, 80]);
        return makeSpec({ parameter: paramId, minVal: r.lo, maxVal: r.hi, unit: 'hPa', ticks: r.ticks, gradientColors: st, lut: buildLut(st) });
      }
      case 'ICING': {
        const st = [rgba(190, 235, 255, 150), rgba(110, 190, 245, 200), rgba(40, 110, 220, 225), rgba(120, 50, 200, 240), rgba(220, 30, 160, 250)];
        return makeSpec({ parameter: paramId, minVal: 0, maxVal: 100, unit: 'buzlanma %', ticks: [0, 25, 50, 75, 100], gradientColors: st, lut: buildLut(st) });
      }
      case 'RAIN_1H':
      case 'RAIN_24H': {
        const st = [rgba(160, 215, 250, 170), rgba(66, 165, 245, 210), rgba(25, 118, 210, 230), rgba(48, 63, 159, 240), rgba(123, 31, 162, 248), rgba(210, 30, 90, 252)];
        const hi = paramId === 'RAIN_1H' ? 30 : 100;
        const ticks = paramId === 'RAIN_1H' ? [0.1, 1, 5, 30] : [0.1, 1, 10, 100];
        return makeSpec({ parameter: paramId, minVal: 0.1, maxVal: hi, unit: 'mm', ticks, tickLabels: ticks.map(v => v < 1 ? '0,1' : String(v)), logScale: true, gradientColors: st, lut: buildLut(st) });
      }
      case 'SNOW_DEPTH': {
        const st = [rgba(220, 235, 250, 170), rgba(160, 200, 245, 205), rgba(100, 150, 230, 225), rgba(120, 90, 210, 240), rgba(190, 60, 190, 250)];
        return makeSpec({ parameter: paramId, minVal: 0.5, maxVal: 200, unit: 'kar cm', ticks: [1, 5, 20, 50, 200], tickLabels: ['1', '5', '20', '50', '200'], logScale: true, gradientColors: st, lut: buildLut(st) });
      }
      case 'FREEZING_LEVEL': {
        const st = [rgba(120, 60, 190, 225), rgba(60, 110, 220, 225), rgba(60, 180, 210, 220), rgba(120, 200, 110, 215), rgba(240, 200, 60, 220), rgba(230, 110, 50, 230)];
        const r = makeDynamicRange(dataMin, dataMax, 0, 5000, 800, [200, 400, 500, 800, 1000]);
        return makeSpec({ parameter: paramId, minVal: r.lo, maxVal: r.hi, unit: '0°C m', ticks: r.ticks, gradientColors: st, lut: buildLut(st) });
      }
      case 'SST': {
        const st = [rgba(40, 60, 170, 230), rgba(40, 130, 220, 230), rgba(60, 200, 200, 225), rgba(140, 220, 120, 225), rgba(245, 200, 60, 230), rgba(230, 90, 50, 235)];
        const r = makeDynamicRange(dataMin, dataMax, 2, 32, 6, [2, 3, 4, 6]);
        return makeSpec({ parameter: paramId, minVal: r.lo, maxVal: r.hi, unit: 'deniz °C', ticks: r.ticks, gradientColors: st, lut: buildLut(st) });
      }
      case 'ROAD_TEMP':
      case 'WIND_CHILL': {
        const st = [rgba(120, 40, 160, 235), rgba(60, 80, 200, 235), rgba(80, 170, 240, 225), rgba(230, 240, 250, 215), rgba(250, 220, 90, 220), rgba(245, 140, 40, 230), rgba(200, 30, 30, 240)];
        const r = makeDynamicRange(dataMin, dataMax, -30, 50, 8, [2, 3, 4, 6, 8, 10]);
        return makeSpec({ parameter: paramId, minVal: r.lo, maxVal: r.hi, unit: '°C', ticks: r.ticks, gradientColors: st, lut: buildLut(st) });
      }
      case 'WBGT': {
        const st = [rgba(120, 200, 140, 150), rgba(230, 220, 80, 200), rgba(245, 150, 40, 225), rgba(220, 50, 40, 240), rgba(140, 20, 110, 250)];
        const r = makeDynamicRange(dataMin, dataMax, 0, 40, 8, [2, 3, 4, 5, 8]);
        return makeSpec({ parameter: paramId, minVal: r.lo, maxVal: r.hi, unit: 'WBGT °C', ticks: r.ticks, gradientColors: st, lut: buildLut(st) });
      }
      case 'VISIBILITY': {
        const st = [rgba(250, 250, 255, 245), rgba(200, 200, 215, 230), rgba(150, 170, 200, 210), rgba(110, 160, 200, 170), rgba(90, 150, 190, 110), rgba(80, 140, 180, 40)];
        return makeSpec({ parameter: paramId, minVal: 0.05, maxVal: 30, unit: 'görüş km', ticks: [0.05, 0.2, 1, 5, 30], tickLabels: ['0,05', '0,2', '1', '5', '30'], logScale: true, gradientColors: st, lut: buildLut(st) });
      }
      case 'SNOW_RATE': {
        const st = [rgba(200, 225, 255, 160), rgba(130, 180, 250, 200), rgba(70, 110, 230, 225), rgba(120, 60, 200, 240), rgba(220, 60, 200, 250)];
        return makeSpec({ parameter: paramId, minVal: 0, maxVal: 5, unit: 'cm/sa', ticks: [0, 1, 2, 3, 4, 5], gradientColors: st, lut: buildLut(st) });
      }
      case 'FIRE_RISK': {
        const st = [rgba(120, 200, 120, 120), rgba(230, 220, 80, 190), rgba(245, 150, 40, 220), rgba(225, 60, 30, 240), rgba(130, 0, 30, 250)];
        return makeSpec({ parameter: paramId, minVal: 0, maxVal: 100, unit: 'yangın %', ticks: [0, 25, 50, 75, 100], gradientColors: st, lut: buildLut(st) });
      }
      default:
        return buildTemperatureScale('TEMPERATURE', dataMin, dataMax);
    }
  }

  return { PARAMS, METFS_LAYERS, NOW_LAYERS, PrecipTypeCode, build, rgbaCss };
})();
