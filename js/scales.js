/* ==========================================================================
   METFS NOW & METFS 30 M — ortak tanımlar: parametreler, yağış tipleri,
   alan sınırları ve renk ölçekleri. Sayfa da çizim işçileri de bunu yükler.
   ========================================================================== */

self.METFS_SCALES = (function () {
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

  // METFS 30 M modelinin alanı
  const KOCAELI = { LAT_MIN: 39.55, LAT_MAX: 41.25, LON_MIN: 28.05, LON_MAX: 30.40, CENTER_LAT: 40.765, CENTER_LON: 29.850 };
  // METFS NOW canlı analizinin alanı
  const TURKEY = { LAT_MIN: 35.6, LAT_MAX: 42.3, LON_MIN: 25.7, LON_MAX: 44.9 };

  const PARAMS = {
    TEMPERATURE:    { label: 'Sıcaklık' },
    FEELS_LIKE:     { label: 'Hissedilen' },
    DEWPOINT:       { label: 'Çiğ Noktası' },
    HUMIDITY:       { label: 'Nem' },
    CLOUD_COVER:    { label: 'Bulutluluk' },
    WIND_SPEED:     { label: 'Rüzgar' },
    PRECIPITATION:  { label: 'Yağış' },
    PRECIP_TYPE:    { label: 'Yağış Tipi' },
    SNOW_1H:        { label: 'Kar Yağışı' },
    SNOW_ACCUM:     { label: 'Kar Birikimi' },
    LIGHTNING:      { label: 'Gökgürültüsü' },
    FOG:            { label: 'Sis' },
    RADAR:          { label: 'Radar' },
    WET_BULB:       { label: 'Islak Termometre' },
    CLOUD_BASE:     { label: 'Bulut Tabanı' },
    PRESSURE:       { label: 'Basınç' },
    RAIN_24H:       { label: 'Yağış 24 sa' },
    FREEZING_LEVEL: { label: 'Donma Seviyesi' },
    SST:            { label: 'Deniz Suyu Sıc.' },
    VISIBILITY:     { label: 'Görüş Mesafesi' }
  };

  const METFS_LAYERS = [
    'TEMPERATURE', 'FEELS_LIKE', 'DEWPOINT', 'HUMIDITY', 'CLOUD_COVER', 'WIND_SPEED',
    'PRESSURE', 'PRECIPITATION', 'PRECIP_TYPE', 'SNOW_1H', 'SNOW_ACCUM', 'LIGHTNING', 'FOG'
  ];

  const NOW_LAYERS = [
    'TEMPERATURE', 'FEELS_LIKE', 'WET_BULB', 'DEWPOINT', 'HUMIDITY', 'WIND_SPEED',
    'PRECIP_TYPE', 'RADAR', 'FOG', 'CLOUD_COVER', 'CLOUD_BASE',
    'PRESSURE', 'RAIN_24H', 'VISIBILITY',
    'FREEZING_LEVEL', 'SST'
  ];

  const rgba = (r, g, b, a) => [r, g, b, a];
  const rgbaCss = c => `rgba(${c[0]},${c[1]},${c[2]},${(c[3] / 255).toFixed(3)})`;

  /** Doygunluk 1,22 + kontrast 1,06 (renk tablosuna bir kez işlenir, her karede filtre gerekmez). */
  function boost([r, g, b, a]) {
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const f = x => Math.max(0, Math.min(255, Math.round((lum + (x - lum) * 1.22 - 127.5) * 1.06 + 127.5)));
    return [f(r), f(g), f(b), a];
  }

  const mix = (a, b, f) => a.map((x, i) => Math.round(x + (b[i] - x) * f));

  /** 255 basamaklı renk tablosu; stops eşit aralıklı ya da at[] ile konumlu. */
  function buildLut(stops, at) {
    const pos = at || stops.map((_, i) => i / (stops.length - 1)), out = [];
    for (let i = 0, s = 0; i < 255; i++) {
      const p = i / 254;
      while (s < stops.length - 2 && p > pos[s + 1]) s++;
      out.push(mix(stops[s], stops[s + 1], Math.max(0, Math.min(1, (p - pos[s]) / (pos[s + 1] - pos[s])))));
    }
    return out;
  }

  // Haritada saydam kalan aralıklar: v < FROM veya v >= TO
  const FROM = { PRECIPITATION: 0.04, SNOW_1H: 0.05, SNOW_ACCUM: 0.1, LIGHTNING: 0.01, RADAR: 5, CLOUD_BASE: 0, RAIN_24H: 0.1 };
  const TO = { FOG: 10000, VISIBILITY: 30 };

  function makeSpec({ parameter, minVal, maxVal, unit, ticks, tickLabels = null, logScale = false, stops, at, categories = [], catMap }) {
    const colors = catMap || [null, ...buildLut(stops, at)];
    const palette = new Uint32Array(256); // 0 = saydam; bellekte R,G,B,A sırası
    colors.forEach((c, i) => {
      if (!c) return;
      const [r, g, b, a] = boost(c);
      palette[i] = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
    });

    const lo = logScale ? Math.log(minVal) : minVal, k = 254 / ((logScale ? Math.log(maxVal) : maxVal) - lo);
    const from = FROM[parameter] ?? -Infinity, to = TO[parameter] ?? Infinity;
    const level = q => (q < 1 ? 1 : q > 255 ? 255 : q | 0);

    /** Bir satır değeri palet dizinine çevirir (0 = saydam); görünür piksel varsa sıfırdan farklı döner. */
    function toIndex(v, i0, i1, out, o) {
      let any = 0;
      if (catMap) {
        for (let i = i0; i < i1; i++) any |= out[o + i] = v[i];
      } else if (logScale) {
        for (let i = i0; i < i1; i++) {
          const x = v[i];
          if (x >= from && x < to) any |= out[o + i] = level((Math.log(x > minVal ? x : minVal) - lo) * k + 1.5);
        }
      } else {
        for (let i = i0; i < i1; i++) {
          const x = v[i];
          if (x >= from && x < to) any |= out[o + i] = level((x - lo) * k + 1.5);
        }
      }
      return any;
    }
    return { parameter, unit, ticks, tickLabels, categories, gradientColors: stops, palette, toIndex };
  }

  const TEMPERATURE_STOPS = [
    rgba(76, 29, 149, 242), rgba(49, 54, 149, 242), rgba(59, 130, 246, 240),
    rgba(56, 189, 248, 238), rgba(74, 222, 128, 238), rgba(250, 204, 21, 240),
    rgba(249, 115, 22, 244), rgba(220, 38, 38, 248), rgba(136, 19, 55, 250)
  ];
  const DEWPOINT_STOPS = [
    rgba(92, 64, 153, 240), rgba(69, 117, 180, 240), rgba(56, 189, 248, 240),
    rgba(52, 211, 153, 240), rgba(234, 214, 72, 242), rgba(249, 115, 22, 245), rgba(220, 38, 38, 248)
  ];
  // Yumuşak kenarlı radar paleti (5..14 dBZ arası kademeli saydam)
  const RADAR_STOPS = [
    [5, rgba(96, 215, 255, 42)], [10, rgba(56, 189, 248, 150)], [15, rgba(37, 132, 245, 208)], [19, rgba(29, 78, 216, 226)],
    [23, rgba(34, 211, 102, 236)], [29, rgba(22, 163, 74, 242)], [35, rgba(163, 230, 53, 246)], [40, rgba(250, 204, 21, 249)],
    [45, rgba(249, 115, 22, 251)], [50, rgba(239, 68, 68, 253)], [55, rgba(185, 28, 28, 254)], [60, rgba(217, 70, 239, 255)],
    [68, rgba(168, 85, 247, 255)], [75, rgba(245, 208, 254, 255)]
  ];

  const cache = new Map();

  /** Sabit meteorolojik ölçekler (yakınlaştırma/kaydırma renkleri değiştirmez). */
  function build(parameter) {
    if (!cache.has(parameter)) cache.set(parameter, buildUncached(parameter));
    return cache.get(parameter);
  }

  function buildUncached(parameter) {
    const spec = o => makeSpec({ parameter, ...o });
    const pct = [0, 25, 50, 75, 100];
    switch (parameter) {
      case 'DEWPOINT':
      case 'WET_BULB':
        return spec({ minVal: -16, maxVal: 28, unit: '°C', ticks: [-16, -5, 6, 17, 28], stops: DEWPOINT_STOPS });
      case 'HUMIDITY':
        return spec({ minVal: 0, maxVal: 100, unit: '%', ticks: pct, stops: [rgba(217, 149, 75, 232), rgba(238, 206, 128, 232), rgba(194, 230, 153, 232), rgba(102, 194, 164, 235), rgba(44, 143, 196, 240), rgba(13, 71, 161, 245)] });
      case 'CLOUD_COVER':
        return spec({ minVal: 0, maxVal: 100, unit: '%', ticks: pct, stops: [rgba(235, 243, 252, 12), rgba(206, 220, 236, 80), rgba(173, 191, 212, 150), rgba(132, 150, 173, 210), rgba(82, 97, 118, 245)] });
      case 'WIND_SPEED':
        return spec({ minVal: 0, maxVal: 100, unit: 'km/h', ticks: pct, stops: [rgba(214, 236, 252, 185), rgba(100, 181, 246, 218), rgba(38, 166, 154, 232), rgba(255, 193, 7, 240), rgba(245, 124, 0, 244), rgba(211, 47, 47, 248), rgba(142, 36, 170, 252)] });
      case 'PRECIPITATION':
        return spec({ minVal: 0.05, maxVal: 30, unit: 'mm/s', ticks: [0.1, 1, 5, 15, 30], tickLabels: ['0,1', '1', '5', '15', '30'], logScale: true, stops: [rgba(144, 202, 249, 165), rgba(66, 165, 245, 215), rgba(25, 118, 210, 232), rgba(48, 63, 159, 242), rgba(123, 31, 162, 248), rgba(194, 24, 91, 252)] });
      case 'PRECIP_TYPE': {
        const catMap = [
          null, rgba(30, 136, 229, 236), rgba(101, 31, 255, 245), rgba(229, 57, 53, 245), rgba(171, 71, 188, 242),
          rgba(0, 188, 212, 240), rgba(251, 140, 0, 245), rgba(236, 64, 122, 250), rgba(227, 242, 255, 245)
        ];
        const cat = (code, label) => ({ label, color: catMap[code] });
        return spec({
          unit: 'Yağış Tipi', ticks: [], catMap,
          categories: [cat(8, 'Kar'), cat(5, 'Sulu Kar'), cat(1, 'Yağmur'), cat(2, 'Gökgür. Yağ.'), cat(6, 'Graupel'), cat(4, 'Buz Paleti'), cat(3, 'Donan Yağ.'), cat(7, 'Dolu')]
        });
      }
      case 'SNOW_1H':
        return spec({ minVal: 0, maxVal: 12, unit: 'cm/s', ticks: [0, 3, 6, 9, 12], stops: [rgba(214, 234, 255, 175), rgba(144, 202, 249, 220), rgba(121, 134, 203, 236), rgba(126, 87, 194, 246), rgba(171, 71, 188, 252)] });
      case 'SNOW_ACCUM':
        return spec({ minVal: 0.5, maxVal: 120, unit: 'cm', ticks: [1, 5, 20, 50, 120], tickLabels: ['1', '5', '20', '50', '120'], logScale: true, stops: [rgba(56, 189, 248, 210), rgba(37, 99, 235, 226), rgba(67, 56, 202, 236), rgba(124, 58, 237, 244), rgba(192, 38, 211, 248), rgba(225, 29, 72, 252)] });
      case 'LIGHTNING':
        return spec({ minVal: 0.01, maxVal: 10, unit: 'fl/km²/s', ticks: [0.01, 0.056, 0.32, 1.8, 10], tickLabels: ['0,01', '0,05', '0,3', '2', '10'], logScale: true, stops: [rgba(255, 241, 118, 205), rgba(255, 193, 7, 230), rgba(255, 112, 0, 242), rgba(229, 28, 35, 248), rgba(186, 0, 140, 252), rgba(255, 235, 255, 254)] });
      case 'FOG':
        return spec({ minVal: 50, maxVal: 10000, unit: 'görüş m', ticks: [50, 190, 700, 2700, 10000], tickLabels: ['50', '200', '700', '2,7k', '10k'], logScale: true, stops: [rgba(250, 250, 255, 248), rgba(222, 224, 236, 232), rgba(190, 194, 212, 200), rgba(160, 166, 186, 150), rgba(140, 148, 170, 80)] });
      case 'RADAR': {
        const s = spec({ minVal: 5, maxVal: 75, unit: 'dBZ', ticks: [5, 20, 40, 55, 75], tickLabels: ['5', '20', '40', '55', '75'], stops: RADAR_STOPS.map(x => x[1]), at: RADAR_STOPS.map(x => (x[0] - 5) / 70) });
        s.gradientColors = RADAR_STOPS.map(([, c]) => rgba(c[0], c[1], c[2], Math.max(195, c[3])));
        return s;
      }
      case 'CLOUD_BASE':
        return spec({ minVal: 30, maxVal: 4000, unit: 'taban m', ticks: [30, 100, 300, 1000, 4000], tickLabels: ['30', '100', '300', '1000', '4000'], logScale: true, stops: [rgba(200, 30, 60, 240), rgba(245, 120, 40, 235), rgba(250, 210, 70, 230), rgba(120, 200, 120, 225), rgba(90, 160, 220, 220), rgba(200, 215, 245, 210)] });
      case 'PRESSURE':
        return spec({ minVal: 760, maxVal: 1040, unit: 'hPa', ticks: [760, 830, 900, 970, 1040], stops: [rgba(88, 28, 135, 238), rgba(37, 99, 235, 235), rgba(14, 165, 233, 228), rgba(52, 211, 153, 225), rgba(250, 204, 21, 228), rgba(249, 115, 22, 235), rgba(220, 38, 38, 242)] });
      case 'RAIN_24H':
        return spec({ minVal: 0.1, maxVal: 100, unit: 'mm', ticks: [0.1, 1, 10, 100], tickLabels: ['0,1', '1', '10', '100'], logScale: true, stops: [rgba(160, 215, 250, 175), rgba(66, 165, 245, 215), rgba(25, 118, 210, 234), rgba(48, 63, 159, 242), rgba(123, 31, 162, 248), rgba(210, 30, 90, 252)] });
      case 'FREEZING_LEVEL':
        return spec({ minVal: 0, maxVal: 4500, unit: '0°C m', ticks: [0, 1100, 2200, 3300, 4500], stops: [rgba(120, 60, 190, 232), rgba(60, 110, 220, 232), rgba(60, 180, 210, 228), rgba(120, 200, 110, 225), rgba(240, 200, 60, 230), rgba(230, 110, 50, 238)] });
      case 'SST':
        return spec({ minVal: 4, maxVal: 30, unit: 'deniz °C', ticks: [4, 10, 17, 24, 30], stops: [rgba(40, 60, 170, 236), rgba(40, 130, 220, 236), rgba(60, 200, 200, 232), rgba(140, 220, 120, 232), rgba(245, 200, 60, 236), rgba(230, 90, 50, 242)] });
      case 'VISIBILITY':
        return spec({ minVal: 0.05, maxVal: 30, unit: 'görüş km', ticks: [0.05, 0.2, 1, 5, 30], tickLabels: ['0,05', '0,2', '1', '5', '30'], logScale: true, stops: [rgba(250, 250, 255, 245), rgba(200, 200, 215, 230), rgba(150, 170, 200, 210), rgba(110, 160, 200, 170), rgba(90, 150, 190, 110), rgba(80, 140, 180, 40)] });
      default: // TEMPERATURE, FEELS_LIKE
        return spec({ minVal: -20, maxVal: 44, unit: '°C', ticks: [-20, -4, 12, 28, 44], stops: TEMPERATURE_STOPS });
    }
  }

  return { PARAMS, METFS_LAYERS, NOW_LAYERS, PrecipTypeCode, KOCAELI, TURKEY, build, rgbaCss };
})();
