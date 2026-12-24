/* ==========================================================================
   Uygulama: harita, katman seçimi, saat kaydırıcısı, nokta kartı, ayarlar ve
   kendiliğinden güncelleme. Çizim METFS_MAP'te, hesap işçilerdedir.
   ========================================================================== */

(function () {
  const { PARAMS, METFS_LAYERS, NOW_LAYERS, KOCAELI } = window.METFS_SCALES;
  const Weather = window.METFS_MAP, R = window.METFS_RENDERER;
  const $ = id => document.getElementById(id);
  const TOUCH = matchMedia('(hover: none), (pointer: coarse)').matches;
  const NOW_URL = 'data/now.bin', RAW_URL = 'data/now.json', MODEL_URL = 'data/ukmo.bin'; // RAW: ham gözlemler, hazır analiz yoksa
  const CARD_PARAMS = {
    now: ['TEMPERATURE', 'FEELS_LIKE', 'DEWPOINT', 'HUMIDITY', 'CLOUD_COVER', 'WIND_SPEED', 'FOG', 'PRECIP_TYPE', 'RADAR', 'WET_BULB', 'PRESSURE', 'CLOUD_BASE', 'FREEZING_LEVEL', 'RAIN_24H'],
    model: ['TEMPERATURE', 'FEELS_LIKE', 'DEWPOINT', 'HUMIDITY', 'CLOUD_COVER', 'WIND_SPEED', 'PRECIPITATION', 'PRECIP_TYPE', 'SNOW_1H', 'SNOW_ACCUM', 'LIGHTNING', 'FOG']
  };
  // Tarayıcı depolamayı engellemişse ayarlar yalnızca bu oturumda geçerli olur
  const setting = (key, on) => {
    try { if (on === undefined) return localStorage.getItem(key) !== '0'; localStorage.setItem(key, on ? '1' : '0'); } catch { return true; }
  };

  const state = {
    isNow: true, selectedParameter: 'TEMPERATURE', hour: 0,
    now: null,    // { updatedEpochSec, radars }
    model: null,  // { hours, t0, nowRef, runInitSec, updatedEpochSec }
    ready: false, // ilk harita ekrana geldi mi
    point: null, playTimer: 0,
    arrows: true, relief: setting('metfs_show_relief'), values: setting('metfs_show_map_values'), hover: setting('metfs_show_hover_value'), opacity: 0.76
  };
  const mode = () => (state.isNow ? 'now' : 'model');
  const content = () => ({ mode: mode(), param: state.selectedParameter, hour: state.isNow ? 0 : state.hour });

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
  Weather.create(map, { opacity: state.opacity, arrows: state.arrows, relief: state.relief, values: state.values, format: R.formatParamShort, onCommit, onIdle, onBusy: on => $('busy-bar').classList.toggle('on', on) });

  /** Harita netleşti, bekleyen çizim yok: model arka planda hazırlanır. */
  function onIdle() {
    if (!state.model && !errors.model) loadModel();
  }

  let legendParam = null;
  /** Yeni katman/saat ekrana geldiği anda çağrılır. */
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
  // KATMAN ÇİPLERİ VE MOD
  // ========================================================================
  const chipScroll = $('chip-scroll'), chipHost = $('layer-chips-host');

  function renderChips() {
    const list = state.isNow ? NOW_LAYERS : METFS_LAYERS;
    if (!list.includes(state.selectedParameter)) state.selectedParameter = 'TEMPERATURE';
    chipHost.innerHTML = list.map(id => `<button class="layer-chip${id === state.selectedParameter ? ' selected' : ''}" data-param="${id}">${PARAMS[id].label}</button>`).join('');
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

  function syncMode() {
    $('mode-toggle-btn').classList.toggle('is-now', state.isNow);
    $('mode-btn-text').textContent = state.isNow ? 'METFS NOW' : 'METFS 30 M';
    document.body.classList.toggle('is-forecast-mode', !state.isNow);
    $('now-pill-row').classList.toggle('hidden', !state.isNow);
    $('forecast-bottom-card').classList.toggle('hidden', state.isNow);
    if (state.now) $('now-updated-text').textContent = `Son güncelleme ${R.formatNowClock(state.now.updatedEpochSec)}`;
    syncHour();
    syncOverlay();
  }

  $('mode-toggle-btn').onclick = () => {
    stopPlay();
    hideHover();
    state.isNow = !state.isNow;
    renderChips();
    syncMode();
    // Model alanı ekranda değilse oraya uçulur; varılacak görünüm uçuş sırasında çizilir
    let view;
    const c = map.getCenter(), far = Math.abs(c.lat - KOCAELI.CENTER_LAT) > 0.35 || Math.abs(c.lng - KOCAELI.CENTER_LON) > 0.45 || map.getZoom() < 8;
    if (!state.isNow && far) {
      view = { center: L.latLng(KOCAELI.CENTER_LAT, KOCAELI.CENTER_LON), zoom: 9 };
      map.flyTo(view.center, view.zoom, { duration: TOUCH ? 0.25 : 0.4 });
    }
    if (state[mode()]) { Weather.show(content(), view); refresh(); } else if (state.isNow) loadNow(); else loadModel();
    showPoint();
  };

  // ========================================================================
  // SAAT KAYDIRICISI VE OYNATMA
  // ========================================================================
  function syncHour() {
    const m = state.model;
    if (!m) return;
    const rel = state.hour - m.nowRef;
    $('fc-time-main').textContent = R.formatTurkishTime(m.t0 + state.hour * 3600);
    $('fc-time-rel').textContent = rel === 0 ? 'Güncel saat' : rel < 0 ? `${-rel} saat öncesi` : rel < 24 ? `+${rel} saat sonrası` : `+${Math.floor(rel / 24)}g ${rel % 24}s sonrası`;
    $('fc-run-info').textContent = `30 m arazi indirgeme${m.runInitSec ? ' · Model koşusu ' + R.formatTurkishTime(m.runInitSec) : ''}`;
    $('fc-hour-badge').textContent = `+${state.hour}s / ${Math.round(m.hours / 24)}g`;
    $('fc-hour-slider').max = m.hours - 1;
    $('fc-hour-slider').value = state.hour;
  }

  function setHour(h) {
    state.hour = h;
    syncHour();
    Weather.show(content());
  }
  $('fc-hour-slider').oninput = e => { stopPlay(); if (state.model) setHour(+e.target.value); };

  const playIcon = name => $('btn-play').querySelector('use').setAttribute('href', '#i-' + name);
  function stopPlay() {
    if (!state.playTimer) return;
    clearInterval(state.playTimer);
    state.playTimer = 0;
    playIcon('play');
    Weather.set({ playing: false });
  }
  $('btn-play').onclick = () => {
    if (state.playTimer) { stopPlay(); return; }
    if (!state.model) return;
    playIcon('pause');
    Weather.set({ playing: true });
    state.playTimer = setInterval(() => {
      // Cihaz yetişemiyorsa kare atlanmaz, bir sonraki vuruş beklenir
      if (!document.hidden && !Weather.isBusy()) setHour(state.hour + 3 < state.model.hours ? state.hour + 3 : 0);
    }, 650);
  };

  // ========================================================================
  // NOKTA KARTI VE FARE GÖSTERGESİ
  // ========================================================================
  const pin = L.marker([0, 0], { icon: L.divIcon({ className: 'map-pin', iconSize: [24, 24] }), interactive: false, keyboard: false });

  /** Kartı o anki katman ve saate göre yeniler; nokta alan dışındaysa kart ve işaret gizlenir. */
  function showPoint() {
    const p = state.point, r = p && Weather.evalPoint(content(), p.lat, p.lon, CARD_PARAMS[mode()]);
    document.body.classList.toggle('point-open', !!r);
    if (!r) { $('point-card').classList.add('hidden'); pin.remove(); return false; }
    const wind = r.val.WIND_SPEED, gust = state.isNow ? wind * 1.45 : Math.max(wind * 1.25, r.gust || wind * 1.4);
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
    if (state.isNow && !Weather.ensureRadars(box)) Weather.radarsReady(box).then(again);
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
  const jobs = {}, progress = { now: 0.1, model: 0.1 }, errors = {};

  /** Perde yalnızca gösterilecek harita yokken durur; arka plandaki güncellemeler görünmez. */
  function syncOverlay() {
    const m = mode(), waiting = !state[m] || !state.ready, error = errors[m];
    $('loading-overlay').classList.toggle('hidden', !waiting);
    if (!waiting) return;
    $('loading-title').textContent = state.isNow ? 'METFS NOW' : 'METFS 30 M';
    $('loading-sub').textContent = error || (state.isNow ? 'Canlı veriler indiriliyor' : 'METFS 30 M verileri indiriliyor');
    $('loading-sub').classList.toggle('is-error', !!error);
    $('loading-track').classList.toggle('hidden', !!error);
    $('loading-pct').classList.toggle('hidden', !!error);
    $('loading-retry').classList.toggle('hidden', !error);
    $('loading-fill').style.transform = `scaleX(${progress[m]})`;
    $('loading-pct').textContent = `%${Math.round(progress[m] * 100)}`;
  }

  /** Aynı veri iki kez indirilmez; süren indirme varsa o beklenir. */
  function load(m, task) {
    if (jobs[m]) return jobs[m];
    errors[m] = null;
    const step = p => { progress[m] = p; syncOverlay(); };
    step(0.15);
    return jobs[m] = task(step).catch(err => { errors[m] = `Veriler yüklenemedi (${err.message || err}).`; }).then(() => { delete jobs[m]; syncOverlay(); });
  }

  const latest = (url, init) => fetch(`${url}?t=${Date.now()}`, { cache: 'no-store', ...init });
  const read = async request => { const r = await request; if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); };

  const loadNow = () => load('now', async step => {
    const early = window.METFS_BOOT; // index.html, betikler inerken isteği çoktan başlatmıştır
    window.METFS_BOOT = null;
    const open = buf => { step(0.55); return Weather.setNow(buf); };
    state.now = await read(early || latest(NOW_URL)).then(open)
      .catch(() => read(latest(RAW_URL)).then(open))
      .catch(async err => { if (state.now) throw err; return open(await openMeteoNow()); }); // eldeki veri yedekten iyidir
    step(0.85);
    syncMode();
    if (state.isNow) Weather.show(content());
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

  let modelChecked = 0;
  const loadModel = () => load('model', async step => {
    await jobs.now; // modelin başlangıç sapması canlı analizden hesaplanır
    step(0.35);
    modelChecked = Date.now();
    const old = state.model, info = await Weather.setModel(MODEL_URL);
    // Kullanıcının baktığı saat korunur; güncel saate bakıyorsa saatle birlikte ilerler
    state.hour = old && state.hour !== old.nowRef ? Math.max(0, Math.min(info.hours - 1, state.hour + (old.t0 - info.t0) / 3600)) : info.nowRef;
    state.model = info;
    Weather.set({ hours: info.hours, hourNow: info.nowRef });
    step(0.85);
    syncMode();
    if (!state.isNow) Weather.show(content());
  });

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
      if (state.isNow) {
        if (await publishedNow() > (state.now?.updatedEpochSec || 0)) loadNow();
      } else if (state.model && !state.playTimer) {
        const m = state.model, hourPassed = m.nowRef + 1 < m.hours && Date.now() / 1000 >= m.t0 + (m.nowRef + 1) * 3600;
        const due = Date.now() - modelChecked > 290e3;
        if (due) modelChecked = Date.now();
        if (hourPassed || (due && (await Weather.modelHead(MODEL_URL)).updatedEpochSec > m.updatedEpochSec)) loadModel();
      }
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
    for (const id of ['settings-opacity', 'fc-opacity']) {
      $(id + '-slider').value = percent;
      $(id + '-val').textContent = `%${percent}`;
    }
    Weather.set({ opacity: state.opacity });
  }
  $('settings-opacity-slider').oninput = $('fc-opacity-slider').oninput = e => setOpacity(+e.target.value);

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
  $('loading-retry').onclick = () => (state.isNow ? loadNow() : loadModel());

  // ========================================================================
  // BAŞLANGIÇ: önce canlı harita, hemen ardından arka planda model
  // ========================================================================
  renderChips();
  syncMode();
  setOpacity(76);
  loadNow();
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
