/* ==========================================================================
   Uygulama: harita, katman seçimi, nokta kartı, ayarlar ve
   kendiliğinden güncelleme. Çizim METFS_MAP'te, hesap işçilerdedir.
   ========================================================================== */

(function () {
  const { PARAMS, NOW_LAYERS, KOCAELI } = window.METFS_SCALES;
  const Weather = window.METFS_MAP, R = window.METFS_RENDERER;
  const $ = id => document.getElementById(id);
  const TOUCH = matchMedia('(hover: none), (pointer: coarse)').matches;
  const NOW_URL = 'data/now.bin', RAW_URL = 'data/now.json'; // RAW: ham gözlemler, hazır analiz yoksa
  const CARD_PARAMS = ['TEMPERATURE', 'FEELS_LIKE', 'DEWPOINT', 'HUMIDITY', 'CLOUD_COVER', 'WIND_SPEED', 'FOG', 'PRECIP_TYPE', 'RADAR', 'WET_BULB', 'PRESSURE', 'CLOUD_BASE', 'FREEZING_LEVEL', 'RAIN_24H'];
  // Tarayıcı depolamayı engellemişse ayarlar yalnızca bu oturumda geçerli olur
  const setting = (key, on) => {
    try { if (on === undefined) return localStorage.getItem(key) !== '0'; localStorage.setItem(key, on ? '1' : '0'); } catch { return true; }
  };

  const state = {
    selectedParameter: 'TEMPERATURE',
    now: null,    // { updatedEpochSec, radars }
    ready: false, // ilk harita ekrana geldi mi
    point: null,
    arrows: true, relief: setting('metfs_show_relief'), values: setting('metfs_show_map_values'), hover: setting('metfs_show_hover_value'), opacity: 0.76
  };
  const content = () => ({ mode: 'now', param: state.selectedParameter, hour: 0 });

  // ========================================================================
  // HARİTA
  // ========================================================================
  const map = L.map('map-root', {
    center: [KOCAELI.CENTER_LAT, KOCAELI.CENTER_LON],
    zoom: 10,
    minZoom: innerWidth <= 768 ? 5 : 6,
    maxZoom: 20,
    zoomControl: false,
    attributionControl: false,
    fadeAnimation: !TOUCH,
    maxBounds: [[34.5, 24.5], [44.0, 46.0]],
    maxBoundsViscosity: 0.85
  });
  Weather.create(map, { opacity: state.opacity, arrows: state.arrows, relief: state.relief, values: state.values, format: R.formatParamShort, onCommit, onBusy: on => $('busy-bar').classList.toggle('on', on) });

  let legendParam = null;
  /** Yeni katman ekrana geldiği anda çağrılır. */
  function onCommit({ param }) {
    if (!state.ready) {
      state.ready = true;
      document.body.classList.remove('waiting');
    }
    if (param !== legendParam) R.renderLegend($('legend-card'), legendParam = param);
    syncOverlay();
    showPoint();
  }

  // ========================================================================
  // KATMAN ÇİPLERİ
  // ========================================================================
  const chipScroll = $('chip-scroll'), chipHost = $('layer-chips-host');

  function renderChips() {
    chipHost.innerHTML = NOW_LAYERS.map(id => `<button class="layer-chip${id === state.selectedParameter ? ' selected' : ''}" data-param="${id}">${PARAMS[id].label}</button>`).join('');
    syncChipArrows();
  }
  chipHost.onclick = e => {
    const chip = e.target.closest('.layer-chip');
    if (!chip) return;
    state.selectedParameter = chip.dataset.param;
    for (const c of chipHost.children) c.classList.toggle('selected', c === chip);
    chip.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    Weather.show(content());
  };

  function syncChipArrows() {
    $('chip-arrow-left').classList.toggle('visible', chipScroll.scrollLeft > 4);
    $('chip-arrow-right').classList.toggle('visible', chipScroll.scrollWidth - chipScroll.clientWidth - chipScroll.scrollLeft > 4);
  }
  chipScroll.addEventListener('scroll', syncChipArrows, { passive: true });
  addEventListener('resize', syncChipArrows);
  for (const [id, dir] of [['chip-arrow-left', -1], ['chip-arrow-right', 1]]) {
    $(id).onclick = () => { chipScroll.scrollLeft += dir * Math.max(220, chipScroll.clientWidth * 0.65); };
  }

  // ========================================================================
  // NOKTA KARTI VE FARE GÖSTERGESİ
  // ========================================================================
  const pin = L.marker([0, 0], { icon: L.divIcon({ className: 'map-pin', iconSize: [24, 24] }), interactive: false, keyboard: false });

  /** Kartı o anki katmana göre yeniler; nokta alan dışındaysa kart ve işaret gizlenir. */
  function showPoint() {
    const p = state.point, r = p && Weather.evalPoint(content(), p.lat, p.lon, CARD_PARAMS);
    document.body.classList.toggle('point-open', !!r);
    if (!r) { $('point-card').classList.add('hidden'); pin.remove(); return false; }
    const wind = r.val.WIND_SPEED, gust = wind * 1.45;
    const windDir = ((Math.atan2(-r.u, -r.v) * 180) / Math.PI + 360) % 360, place = R.resolvePlace(p.lat, p.lon, showPoint);
    R.renderPointCard($('point-card'), { ...p, ...r, place, windDir, gust }, state, () => { state.point = null; showPoint(); });
    pin.setLatLng([p.lat, p.lon]).addTo(map);
    return true;
  }

  map.on('click', e => {
    if (!state.ready) return;
    hideHover();
    const { lat, lng: lon } = e.latlng, before = state.point, p = state.point = { lat, lon };
    if (!showPoint()) { state.point = before; showPoint(); return; }
    // Kart eldeki veriyle hemen açılır; o noktanın 30 m arazisi ve radarı gelince kesinleşir
    const again = () => { if (state.point === p) showPoint(); };
    Weather.loadPointTerrain(lat, lon).then(again);
    const box = { s: lat, n: lat, w: lon, e: lon };
    if (!Weather.ensureRadars(box)) Weather.radarsReady(box).then(again);
  });

  const readout = $('hover-readout'), [readoutMain, readoutSub] = readout.children;
  let hoverEvent = null, hoverRaf = 0;
  function hideHover() { readout.classList.add('hidden'); }
  function drawHover() {
    hoverRaf = 0;
    if (!hoverEvent || !state.ready || !state.hover || map.dragging.moving()) return hideHover();
    const { latlng, containerPoint } = hoverEvent, id = state.selectedParameter, r = Weather.evalPoint(content(), latlng.lat, latlng.lng, [id]);
    const text = r && R.formatParamShort(id, r.val[id]);
    if (!text) return hideHover();
    readoutMain.textContent = `${R.resolvePlace(latlng.lat, latlng.lng, drawHover)} • ${text}`;
    readoutSub.textContent = PARAMS[id].label + (r.elev != null ? ` • ${r.elev} m` : '');
    readout.classList.remove('hidden');
    readout.style.transform = `translate(${Math.min(map.getSize().x - 162, Math.max(12, containerPoint.x)) + 12}px, ${Math.max(52, containerPoint.y) - 36}px)`;
  }
  if (!TOUCH) {
    map.on('mousemove', e => { hoverEvent = e; hoverRaf = hoverRaf || requestAnimationFrame(drawHover); });
    map.on('mouseout', () => { hoverEvent = null; hideHover(); });
  }

  // ========================================================================
  // VERİ YÜKLEME VE KENDİLİĞİNDEN GÜNCELLEME
  // ========================================================================
  let job = null, progress = 0.1, error = null;

  /** Perde yalnızca gösterilecek harita yokken durur; arka plandaki güncellemeler görünmez. */
  function syncOverlay() {
    $('loading-overlay').classList.toggle('hidden', state.ready);
    if (state.ready) return;
    $('loading-sub').textContent = error || 'Canlı veriler indiriliyor';
    $('loading-sub').classList.toggle('is-error', !!error);
    $('loading-track').classList.toggle('hidden', !!error);
    $('loading-pct').classList.toggle('hidden', !!error);
    $('loading-retry').classList.toggle('hidden', !error);
    $('loading-fill').style.transform = `scaleX(${progress})`;
    $('loading-pct').textContent = `%${Math.round(progress * 100)}`;
  }

  /** Aynı veri iki kez indirilmez; süren indirme varsa o beklenir. */
  function load(task) {
    if (job) return job;
    error = null;
    const step = p => { progress = p; syncOverlay(); };
    step(0.15);
    return job = task(step).catch(err => { error = `Veriler yüklenemedi (${err.message || err}).`; }).then(() => { job = null; syncOverlay(); });
  }

  const latest = (url, init) => fetch(`${url}?t=${Date.now()}`, { cache: 'no-store', ...init });
  const read = async request => { const r = await request; if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); };

  const loadNow = () => load(async step => {
    const early = window.METFS_BOOT; // index.html, betikler inerken isteği çoktan başlatmıştır
    window.METFS_BOOT = null;
    const open = buf => { step(0.55); return Weather.setNow(buf); };
    state.now = await read(early || latest(NOW_URL)).then(open)
      .catch(() => read(latest(RAW_URL)).then(open))
      .catch(async err => { if (state.now) throw err; return open(await openMeteoNow()); }); // eldeki veri yedekten iyidir
    step(0.85);
    $('now-updated-text').textContent = `Son güncelleme ${R.formatNowClock(state.now.updatedEpochSec)}`;
    Weather.show(content());
  });

  /** Kendi gözlem dosyamıza ulaşılamazsa: yer listesinin üçte biri için Open-Meteo anlık değerleri. */
  async function openMeteoNow() {
    const pts = R.PLACES.filter((_, i) => i % 3 === 0);
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${pts.map(p => p[1].toFixed(3))}&longitude=${pts.map(p => p[2].toFixed(3))}` +
      '&current=temperature_2m,relative_humidity_2m,precipitation,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m&timezone=UTC');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const obs = (await res.json()).map(({ elevation, current: c }, i) => ({
      s: 'CANLI', n: pts[i][0], la: pts[i][1], lo: pts[i][2], el: Math.round(elevation || 0),
      t: c.temperature_2m ?? 12, rh: c.relative_humidity_2m ?? 65, w: c.wind_speed_10m ?? 10, wd: c.wind_direction_10m ?? 45,
      p: c.surface_pressure ?? 1015, p1: c.precipitation ?? 0
    }));
    return new TextEncoder().encode(JSON.stringify({ updatedEpochSec: Math.floor(Date.now() / 1000), radars: [], obs })).buffer;
  }

  /** Yayındaki canlı verinin zamanı (dosyanın yalnızca ilk baytları okunur). */
  async function publishedNow() {
    const first = url => read(latest(url, { headers: { Range: 'bytes=0-63' } }));
    return first(NOW_URL).then(b => new DataView(b).getUint32(4, true), async () => +new TextDecoder().decode(await first(RAW_URL)).match(/"updatedEpochSec":\s*(\d+)/)?.[1]);
  }

  /**
   * Dakikada bir: yeni veri var mı diye dosyanın yalnızca ilk birkaç baytı okunur, dosyanın kendisi
   * ancak gerçekten yenilenmişse iner. Sunucu 5 dakikada bir yayınladığından ekran en geç 1 dk sonra yenilenir.
   */
  async function refresh() {
    if (document.hidden || !state.ready) return;
    try {
      if (await publishedNow() > (state.now?.updatedEpochSec || 0)) loadNow();
    } catch { /* bağlantı yok: bir dakika sonra yeniden denenir */ }
  }
  setInterval(refresh, 60e3);
  document.addEventListener('visibilitychange', refresh);
  addEventListener('online', refresh);

  // ========================================================================
  // AYARLAR
  // ========================================================================
  const dialog = $('settings-dialog'), root = document.documentElement;

  function setOpacity(percent) {
    state.opacity = percent / 100;
    $('settings-opacity-slider').value = percent;
    $('settings-opacity-val').textContent = `%${percent}`;
    Weather.set({ opacity: state.opacity });
  }
  $('settings-opacity-slider').oninput = e => setOpacity(+e.target.value);

  $('fab-settings').onclick = () => {
    $('opt-show-wind').checked = state.arrows;
    $('opt-show-relief').checked = state.relief;
    $('opt-show-map-values').checked = state.values;
    $('opt-show-hover-value').checked = state.hover;
    $('opt-dark-theme').checked = root.classList.contains('dark-theme');
    dialog.classList.remove('hidden');
  };
  dialog.onclick = e => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.classList.add('hidden'); };
  $('opt-show-wind').onchange = e => Weather.set({ arrows: state.arrows = e.target.checked });
  $('opt-show-relief').onchange = e => {
    Weather.set({ relief: state.relief = e.target.checked });
    setting('metfs_show_relief', state.relief);
  };
  $('opt-show-map-values').onchange = e => {
    Weather.set({ values: state.values = e.target.checked });
    setting('metfs_show_map_values', state.values);
  };
  $('opt-show-hover-value').onchange = e => {
    setting('metfs_show_hover_value', state.hover = e.target.checked);
    hideHover();
  };
  $('opt-dark-theme').onchange = e => {
    root.classList.toggle('dark-theme', e.target.checked);
    setting('metfs_dark_theme', e.target.checked);
  };
  $('loading-retry').onclick = loadNow;

  // ========================================================================
  // BAŞLANGIÇ
  // ========================================================================
  renderChips();
  syncOverlay();
  setOpacity(76);
  loadNow();
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
