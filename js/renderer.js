/* ==========================================================================
   Yazılar ve kartlar: tarih/değer biçimleri, yer adları, renk göstergesi,
   nokta kartı.
   ========================================================================== */

window.METFS_RENDERER = (function () {
  const { PrecipTypeCode, build: buildScale, rgbaCss } = window.METFS_SCALES;

  const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const pad2 = n => String(n).padStart(2, '0');
  const toTr = epochSec => new Date((epochSec + 3 * 3600) * 1000);

  function formatTurkishTime(epochSec) {
    const d = toTr(epochSec);
    return `${pad2(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${DAYS[d.getUTCDay()]} • ${pad2(d.getUTCHours())}:00`;
  }

  function formatNowClock(epochSec) {
    const d = toTr(epochSec);
    return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} TSİ`;
  }

  const compassTr = deg => ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'][Math.floor((((deg % 360) + 360) % 360) / 45 + 0.5) & 7];

  function formatParamShort(paramId, val) {
    if (val == null || Number.isNaN(val)) return null;
    switch (paramId) {
      case 'HUMIDITY':
      case 'CLOUD_COVER':
        return `%${Math.round(val)}`;
      case 'WIND_SPEED':
        return `${Math.round(val)} km/h`;
      case 'PRECIPITATION':
      case 'RAIN_24H':
        return val < 0.05 ? null : `${val.toFixed(1)} mm`;
      case 'SNOW_1H':
      case 'SNOW_ACCUM':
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
        return val < 0.01 ? null : val.toFixed(2);
      default: // sıcaklıklar
        return `${val.toFixed(1)}°`;
    }
  }

  // ---- Yer adları: 25 km içinde bilinen yer, yoksa en yakın istasyon ----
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

  // 25 km içinde bilinen bir yer yoksa en yakın istasyonun adı kullanılır; istasyon listesi ilk gerektiğinde iner (later: inince çağrılır)
  let stations = null;
  function resolvePlace(lat, lon, later) {
    const nearest = (list, start) => list.reduce((best, p) => {
      const d = ((lat - p[1]) * 111.32) ** 2 + ((lon - p[2]) * 84.3) ** 2;
      return d < best.d ? { d, name: p[0] } : best;
    }, start);
    const known = nearest(PLACES, { d: Infinity, name: 'Türkiye' });
    if (known.d <= 625) return known.name;
    if (!stations) {
      stations = [];
      fetch('data/places.json').then(r => r.json()).then(list => { stations = list; later(); }).catch(() => {});
    }
    return nearest(stations, known).name;
  }

  // ---- Renk göstergesi ----
  function renderLegend(el, paramId) {
    const scale = buildScale(paramId);
    el.classList.remove('hidden');
    el.classList.toggle('is-categorical', scale.categories.length > 0);
    if (scale.categories.length) {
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
    const colors = [...scale.gradientColors].reverse().map(rgbaCss).join(',');
    const ticks = scale.ticks.map((v, i) => `<span>${scale.tickLabels ? scale.tickLabels[i] : v}</span>`).reverse().join('');
    el.innerHTML = `
      <div class="legend-unit">${scale.unit}</div>
      <div class="legend-grad-row">
        <div class="legend-bar" style="background:linear-gradient(to bottom, ${colors});"></div>
        <div class="legend-ticks">${ticks}</div>
      </div>
    `;
  }

  // ---- Nokta kartı ----
  function renderPointCard(el, pt, state, onDismiss) {
    const v = pt.val, metric = (label, value) => `<div class="metric-cell"><span class="metric-label">${label}</span><span class="metric-value">${value}</span></div>`;
    const row = (cells, cls = '') => `<div class="metric-row ${cls}">${cells.join('')}</div>`;
    const visText = v.FOG >= 10000 ? '10+ km' : v.FOG >= 1000 ? `${(v.FOG / 1000).toFixed(1)} km` : `${Math.round(v.FOG / 10) * 10} m`;
    const temp = x => `${x.toFixed(1)}°C`, rows = [
      row([metric('Sıcaklık', temp(v.TEMPERATURE)), metric('Hissedilen', temp(v.FEELS_LIKE)), metric('Çiğ Nok.', temp(v.DEWPOINT)), metric('Nem', `${Math.round(v.HUMIDITY)}%`)]),
      row([
        metric('Bulut', `${Math.round(v.CLOUD_COVER)}%`),
        metric('Rüzgar ' + compassTr(pt.windDir), `${v.WIND_SPEED.toFixed(1)} km/h`),
        state.isNow ? metric('Görüş', visText) : metric('Yağış', `${v.PRECIPITATION.toFixed(1)} mm/s`),
        metric('Tip', PrecipTypeCode.labelTr(v.PRECIP_TYPE))
      ])
    ];
    if (state.isNow) {
      if (state.selectedParameter === 'RADAR' || v.RADAR >= 5) {
        rows.push(row([metric('Radar', v.RADAR >= 5 ? `${Math.round(v.RADAR)} dBZ` : '—'), metric('Görüş', visText)], 'cols-2'));
      }
      rows.push(
        row([metric('Islak Term.', temp(v.WET_BULB)), metric('Basınç', `${v.PRESSURE.toFixed(1)} hPa`), metric('Hamle', `${Math.round(pt.gust)} km/h`)], 'cols-3'),
        row([
          metric('Bulut tabanı', v.CLOUD_BASE < 0 ? 'Bulut yok' : `${Math.round(v.CLOUD_BASE / 10) * 10} m`),
          metric('Donma sev.', `${Math.round(v.FREEZING_LEVEL / 50) * 50} m`),
          metric('Yağış 24 sa', `${v.RAIN_24H.toFixed(1)} mm`)
        ], 'cols-3')
      );
    } else {
      if (['SNOW_1H', 'SNOW_ACCUM'].includes(state.selectedParameter) || v.SNOW_1H >= 0.05 || v.SNOW_ACCUM >= 0.1) {
        rows.push(row([metric('Kar Yağışı', `${v.SNOW_1H.toFixed(1)} cm/s`), metric('Kar Birikimi', `${v.SNOW_ACCUM.toFixed(1)} cm`)], 'cols-2'));
      }
      if (['LIGHTNING', 'FOG'].includes(state.selectedParameter) || v.LIGHTNING >= 0.01 || v.FOG < 5000) {
        rows.push(row([metric('Gökgürültüsü', v.LIGHTNING < 0.01 ? 'Yok' : `${v.LIGHTNING.toFixed(2)} fl/km²/s`), metric('Görüş', visText)], 'cols-2'));
      }
    }

    el.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="point-head">
        <div class="point-loc"></div>
        <button class="point-close" aria-label="Kapat"><svg class="icon"><use href="#i-close"/></svg></button>
      </div>
      ${rows.join('')}
    `;
    // İstasyon adları dış veri kaynağından gelir: HTML değil düz yazı olarak eklenir
    el.querySelector('.point-loc').textContent = `${pt.place} • ${pt.lat.toFixed(4)}°K, ${pt.lon.toFixed(4)}°D${pt.elev != null ? ` • ${pt.elev} m` : ''}`;
    el.querySelector('.point-close').onclick = onDismiss;
    el.classList.remove('hidden');
  }

  return { formatTurkishTime, formatNowClock, formatParamShort, resolvePlace, renderLegend, renderPointCard, PLACES };
})();
