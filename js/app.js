/* ==========================================================================
   METFS 1 KM & METFS NOW — Main Application Controller
   1:1 behavior match to MainScreen.kt, MapChrome.kt, and Km1ViewModel.kt
   ========================================================================== */

(function () {
  const { PARAMS, METFS_LAYERS, NOW_LAYERS } = window.METFS_SCALES;
  const Engine = window.METFS_ENGINE;
  const R = window.METFS_RENDERER;

  const state = {
    isNow: true, // AŞAMA 4: Uygulama doğrudan METFS NOW ile açılır
    isReady: false,
    isInteracting: false,
    isLoading: true,
    progress: 0.1,
    errorMessage: null,
    selectedParameter: 'TEMPERATURE',
    activeScale: null,
    lockedScales: {},
    showWindArrows: true,
    showMapValues: localStorage.getItem('metfs_show_map_values') !== '0',
    showHoverValue: localStorage.getItem('metfs_show_hover_value') !== '0',
    isDarkAppTheme: document.documentElement.classList.contains('dark-theme'),
    opacity: 0.76,
    tappedPoint: null,

    // NOW state
    nowData: null,
    nowRefreshing: false,
    viewportLayer: null,
    renderGen: 0,

    // METFS 1 KM Forecast state
    forecastData: null,
    forecastLoading: false,
    selectedHour: 0,
    activeGrid: null,
    isPlaying: false,
    playTimer: null,

    // Table & Skew-T state
    isLoadingTable: false,
    detailTable: null,
    stepHours: 1,
    selectedDay: null,
    orderedColumns: R.TABLE_COLUMNS.map(c => c.id),
    visibleColumns: new Set(R.TABLE_COLUMNS.filter(c => c.defaultVisible).map(c => c.id)),
    skewTProfile: null,
    skewTLoc: null,
    skewTHourIdx: 0,
    skewTParcel: 'sb',
    skewTSounding: null,
    skewTSoundingIdx: -1,
    skewTMeta: null,

    // Ensemble 20-member state
    ensData: null,
    ensPrecipMode: 'hourly',
    ensSelectedMember: 'ALL',
    ensHoveredCurve: null,
    ensHoverIdx: -1,
    ensMeta: null
  };

  // ---- DOM Refs ----
  const canvas = document.getElementById('weather-canvas');
  const topChrome = document.getElementById('top-chrome');
  const rightFabs = document.getElementById('right-fabs');
  const legendCard = document.getElementById('legend-card');
  const bottomStack = document.getElementById('bottom-stack');
  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingTitle = document.getElementById('loading-title');
  const loadingSub = document.getElementById('loading-sub');
  const loadingFill = document.getElementById('loading-fill');
  const loadingPct = document.getElementById('loading-pct');
  const loadingRetry = document.getElementById('loading-retry');
  const loadingTrack = document.getElementById('loading-track');

  const modeBtn = document.getElementById('mode-toggle-btn');
  const modeBtnText = document.getElementById('mode-btn-text');
  const chipScroll = document.getElementById('chip-scroll');
  const chipHost = document.getElementById('layer-chips-host');
  const arrowLeft = document.getElementById('chip-arrow-left');
  const arrowRight = document.getElementById('chip-arrow-right');
  const nowPillRow = document.getElementById('now-pill-row');
  const nowUpdatedText = document.getElementById('now-updated-text');

  const fabSettings = document.getElementById('fab-settings');
  const hoverReadout = document.getElementById('hover-readout');
  const settingsDialog = document.getElementById('settings-dialog');
  const optShowWind = document.getElementById('opt-show-wind');
  const optShowMapValues = document.getElementById('opt-show-map-values');
  const optShowHoverValue = document.getElementById('opt-show-hover-value');
  const optDarkTheme = document.getElementById('opt-dark-theme');
  const settingsOpacitySlider = document.getElementById('settings-opacity-slider');
  const settingsOpacityVal = document.getElementById('settings-opacity-val');

  const pointCard = document.getElementById('point-card');
  const nowBottomCard = document.getElementById('now-bottom-card');
  const forecastBottomCard = document.getElementById('forecast-bottom-card');
  const fcOpacitySlider = document.getElementById('fc-opacity-slider');
  const fcOpacityVal = document.getElementById('fc-opacity-val');
  const fcHourSlider = document.getElementById('fc-hour-slider');
  const fcTimeMain = document.getElementById('fc-time-main');
  const fcTimeRel = document.getElementById('fc-time-rel');
  const fcRunInfo = document.getElementById('fc-run-info');
  const fcHourBadge = document.getElementById('fc-hour-badge');
  const btnPlay = document.getElementById('btn-play');
  const btnPlayIcon = document.getElementById('btn-play-icon');

  const isTouchPrimary = window.matchMedia('(hover: none)').matches || window.matchMedia('(pointer: coarse)').matches;

  // ---- Initialize Leaflet Map (MainScreen.kt settings, zoom up to 1 cm scale) ----
  const map = L.map('map-root', {
    center: [Engine.KOCAELI.CENTER_LAT, Engine.KOCAELI.CENTER_LON],
    zoom: 10.2,
    minZoom: 5.5,
    maxZoom: 20,
    zoomControl: false,
    attributionControl: false,
    fadeAnimation: !isTouchPrimary,
    maxBounds: [[34.5, 24.5], [44.0, 46.0]],
    maxBoundsViscosity: 0.85
  });

  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxNativeZoom: 18,
    maxZoom: 20,
    keepBuffer: isTouchPrimary ? 1 : 3,
    updateWhenIdle: isTouchPrimary,
    updateWhenZooming: !isTouchPrimary
  }).addTo(map);

  let redrawQueued = false;
  const scheduleRedraw = () => {
    if (redrawQueued) return;
    redrawQueued = true;
    requestAnimationFrame(() => {
      redrawQueued = false;
      R.drawMapOverlay(canvas, map, state);
    });
  };
  let viewportDebounce = null;
  function scheduleViewportRefresh(delayMs = 90) {
    if (!state.isReady) return;
    if (viewportDebounce) clearTimeout(viewportDebounce);
    viewportDebounce = setTimeout(() => {
      rebuildActiveBitmaps();
    }, delayMs);
  }

  map.on('movestart zoomstart', () => {
    state.isInteracting = true;
    state.renderGen++;
  });
  map.on('move zoom', () => {
    // Cancel any in-flight heavy HD render immediately while user pans/zooms
    state.renderGen++;
    scheduleRedraw();
  });
  map.on('moveend zoomend', () => {
    state.isInteracting = false;
    scheduleViewportRefresh(isTouchPrimary ? 120 : 65);
  });
  window.addEventListener('resize', () => {
    scheduleRedraw();
    updateChipArrows();
    scheduleViewportRefresh(140);
  });

  map.on('click', async e => {
    if (!state.isReady) return;
    hoverReadout.classList.add('hidden');
    const { lat, lng } = e.latlng;
    state.tappedPoint = await Engine.buildPointReadout(lat, lng, state);
    document.body.classList.add('point-open');
    renderPointCardUI();
    scheduleRedraw();
  });

  let hoverRaf = false;
  let lastHoverEvent = null;
  map.on('mousemove', e => {
    if (isTouchPrimary || !state.isReady || !state.showHoverValue) {
      hoverReadout.classList.add('hidden');
      return;
    }
    lastHoverEvent = e;
    if (hoverRaf) return;
    hoverRaf = true;
    requestAnimationFrame(() => {
      hoverRaf = false;
      const ev = lastHoverEvent;
      if (!ev || !state.showHoverValue) return;
      const { lat, lng } = ev.latlng;
      const { val, elevM } = Engine.evalAtPointSync(lat, lng, state.selectedParameter, state);
      const formatted = R.formatParamShort(state.selectedParameter, val);
      if (!formatted) {
        hoverReadout.classList.add('hidden');
        return;
      }
      const pLabel = PARAMS[state.selectedParameter]?.label || '';
      const place = Engine.resolvePlace(lat, lng, state.nowData?.obs);
      hoverReadout.innerHTML = `
        <div>${place} • ${formatted}</div>
        <div class="hover-readout-sub">${pLabel}${elevM != null ? ' • ' + elevM + ' m' : ''}</div>
      `;
      const cx = Math.min(window.innerWidth - 150, Math.max(12, ev.containerPoint.x));
      const cy = Math.max(52, ev.containerPoint.y);
      hoverReadout.style.left = `${cx}px`;
      hoverReadout.style.top = `${cy}px`;
      hoverReadout.classList.remove('hidden');
    });
  });

  map.on('mouseout', () => {
    hoverReadout.classList.add('hidden');
  });

  // ---- UI Sync Helpers ----
  function setLoading(loading, progress, errMsg) {
    state.isLoading = loading;
    state.progress = progress ?? state.progress;
    state.errorMessage = errMsg || null;

    if (loading || errMsg) {
      loadingOverlay.classList.remove('hidden');
      loadingTitle.textContent = state.isNow ? 'METFS NOW' : 'METFS 30 M';
      if (loading) {
        loadingSub.textContent = state.isNow ? 'Canlı veriler indiriliyor' : 'METFS 30 M verileri indiriliyor';
        loadingSub.style.color = 'var(--on-surface-variant)';
        loadingTrack.classList.remove('hidden');
        loadingPct.classList.remove('hidden');
        loadingRetry.classList.add('hidden');
        const pct = Math.round(Math.max(0, Math.min(1, state.progress)) * 100);
        loadingFill.style.width = `${pct}%`;
        loadingPct.textContent = `%${pct}`;
      } else {
        loadingSub.textContent = errMsg;
        loadingSub.style.color = 'var(--error)';
        loadingTrack.classList.add('hidden');
        loadingPct.classList.add('hidden');
        loadingRetry.classList.remove('hidden');
      }
    } else {
      loadingOverlay.classList.add('hidden');
    }
  }

  function showChrome() {
    state.isReady = true;
    topChrome.classList.remove('hidden');
    rightFabs.classList.remove('hidden');
    bottomStack.classList.remove('hidden');
    syncThemeIcons();
    renderLayerChips();
    syncModeUI();
  }

  function syncThemeIcons() {
    const icon = state.isDarkAppTheme ? 'light_mode' : 'dark_mode';
    const tblIcon = document.getElementById('tbl-theme-icon');
    if (tblIcon) tblIcon.textContent = icon;
    const ensIcon = document.getElementById('ens-theme-icon');
    if (ensIcon) ensIcon.textContent = icon;
    if (optDarkTheme) optDarkTheme.checked = state.isDarkAppTheme;
  }

  function toggleTheme() {
    state.isDarkAppTheme = !state.isDarkAppTheme;
    document.documentElement.classList.toggle('dark-theme', state.isDarkAppTheme);
    localStorage.setItem('metfs_dark_theme', state.isDarkAppTheme ? '1' : '0');
    syncThemeIcons();
    if (state.detailTable && !document.getElementById('table-screen').classList.contains('hidden')) {
      renderTableUI();
    }
    if (state.skewTProfile && !document.getElementById('skewt-screen').classList.contains('hidden')) {
      renderSkewTUI();
    }
    if (state.ensData && !document.getElementById('ensemble-screen').classList.contains('hidden')) {
      renderEnsembleUI();
    }
  }

  function renderLayerChips() {
    const list = state.isNow ? NOW_LAYERS : METFS_LAYERS;
    if (!list.includes(state.selectedParameter)) state.selectedParameter = 'TEMPERATURE';
    chipHost.innerHTML = list.map(id => {
      const p = PARAMS[id];
      return `<button class="layer-chip ${id === state.selectedParameter ? 'selected' : ''}" data-param="${id}">${p.label}</button>`;
    }).join('');
    chipHost.querySelectorAll('.layer-chip').forEach(btn => {
      btn.onclick = () => selectParameter(btn.dataset.param);
    });
    updateChipArrows();
  }

  function updateChipArrows() {
    const maxScroll = chipScroll.scrollWidth - chipScroll.clientWidth;
    arrowLeft.classList.toggle('visible', chipScroll.scrollLeft > 4);
    arrowRight.classList.toggle('visible', maxScroll - chipScroll.scrollLeft > 4);
  }
  chipScroll.addEventListener('scroll', updateChipArrows, { passive: true });
  arrowLeft.onclick = () => { chipScroll.scrollLeft -= Math.max(220, chipScroll.clientWidth * 0.65); };
  arrowRight.onclick = () => { chipScroll.scrollLeft += Math.max(220, chipScroll.clientWidth * 0.65); };

  function syncModeUI() {
    modeBtn.classList.toggle('is-now', state.isNow);
    modeBtnText.textContent = state.isNow ? 'METFS NOW' : 'METFS 30 M';
    document.body.classList.toggle('is-forecast-mode', !state.isNow);
    nowPillRow.classList.toggle('hidden', !state.isNow);
    nowBottomCard.classList.add('hidden');
    forecastBottomCard.classList.toggle('hidden', state.isNow);
    if (state.isNow && state.nowData) {
      nowUpdatedText.textContent = `Son güncelleme ${R.formatNowClock(state.nowData.updatedEpochSec)}`;
    }
    if (!state.isNow && state.forecastData) {
      updateForecastTimeLabels();
    }
  }

  function rebuildActiveBitmaps() {
    if (!state.isReady) return;
    if (!state.isNow && state.forecastData) {
      state.activeGrid = Engine.buildForecastHourGrid(state.forecastData, state.selectedHour);
    }
    const gen = ++state.renderGen;

    const applyLayer = layer => {
      state.viewportLayer = layer;
      state.activeScale = layer.scale;
      R.renderLegend(legendCard, state.activeScale);
      scheduleRedraw();
    };

    // 1. Progressive 1 cm render (fast ~8 ms preview -> time-sliced 1:1 HD, zero freeze)
    R.renderViewport1cmProgressive(map, state, gen, applyLayer);

    // 2. Download any missing high-res AWS Terrarium DEM tiles for this viewport & refine!
    //    (METFS 30 M workers fetch their own tiles)
    if (!state.isNow && R.forecastWorkersReady()) return;
    Engine.prefetchDemForBounds(map.getBounds(), map.getZoom(), !state.isNow).then(res => {
      if (res && res.loaded > 0 && gen === state.renderGen && state.isReady) {
        R.renderViewport1cmProgressive(map, state, gen, applyLayer);
      }
    }).catch(() => {});
  }

  function selectParameter(paramId) {
    state.selectedParameter = paramId;
    chipHost.querySelectorAll('.layer-chip').forEach(b => {
      const sel = b.dataset.param === paramId;
      b.classList.toggle('selected', sel);
      if (sel && b.scrollIntoView) b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
    rebuildActiveBitmaps();
    if (state.tappedPoint) renderPointCardUI();
  }

  function renderPointCardUI() {
    R.renderPointCard(pointCard, state.tappedPoint, state, {
      onDismiss: () => {
        state.tappedPoint = null;
        document.body.classList.remove('point-open');
        pointCard.classList.add('hidden');
        scheduleRedraw();
      },
      onOpenDetail: openLocationDetail,
      onOpenEnsemble: () => openEnsembleScreen(state.tappedPoint),
      onOpenSkewT: () => openSkewTScreen(state.tappedPoint)
    });
  }

  function updateForecastTimeLabels() {
    const fc = state.forecastData;
    if (!fc) return;
    const epoch = fc.times[state.selectedHour] || fc.initEpochSec;
    fcTimeMain.textContent = R.formatTurkishTime(epoch);
    const rel = state.selectedHour - fc.nowRefHour;
    if (rel === 0) fcTimeRel.textContent = 'Güncel saat';
    else if (rel > 0) {
      const days = Math.floor(rel / 24), remH = rel % 24;
      fcTimeRel.textContent = days > 0 ? `+${days}g ${remH}s sonrası` : `+${rel} saat sonrası`;
    } else {
      fcTimeRel.textContent = `${-rel} saat öncesi`;
    }
    fcRunInfo.textContent = `30 m arazi indirgeme${fc.runInitSec ? ' · Model koşusu ' + R.formatTurkishTime(fc.runInitSec) : ''}`;
    fcHourBadge.textContent = `+${state.selectedHour}s / ${Math.round((fc.maxHour + 1) / 24)}g`;
    fcHourSlider.max = fc.maxHour;
    fcHourSlider.value = state.selectedHour;
  }

  function setOpacity(val01) {
    state.opacity = Math.max(0, Math.min(1, val01));
    const pct = Math.round(state.opacity * 100);
    if (settingsOpacitySlider) settingsOpacitySlider.value = pct;
    if (settingsOpacityVal) settingsOpacityVal.textContent = `%${pct}`;
    if (fcOpacitySlider) fcOpacitySlider.value = pct;
    if (fcOpacityVal) fcOpacityVal.textContent = `%${pct}`;
    scheduleRedraw();
  }

  // ---- Data Loaders ----
  async function loadNow(showOverlay = false) {
    if (showOverlay) setLoading(true, 0.12);
    state.nowRefreshing = true;
    try {
      const bounds = map.getBounds();
      const [nowRes] = await Promise.all([
        Engine.loadNowData(
          p => { if (showOverlay) setLoading(true, p * 0.88); },
          () => {
            if (state.isReady && state.isNow && ['RADAR', 'PRECIP_TYPE'].includes(state.selectedParameter)) {
              rebuildActiveBitmaps();
            }
          },
          bounds,
          () => {
            if (state.isReady && state.isNow && !state.isInteracting) {
              rebuildActiveBitmaps();
            }
          }
        ),
        Engine.prefetchDemForBounds(bounds, map.getZoom()).catch(() => {})
      ]);
      if (showOverlay) setLoading(true, 1.0);
      state.nowData = nowRes;
      if (!state.isReady) showChrome();
      setLoading(false);
      syncModeUI();
      if (state.isNow) rebuildActiveBitmaps();
      if (state.tappedPoint && state.isNow) {
        state.tappedPoint = await Engine.buildPointReadout(state.tappedPoint.lat, state.tappedPoint.lon, state);
        renderPointCardUI();
      }
    } catch (err) {
      if (showOverlay) setLoading(false, 0, err.message || 'Anlık veriler yüklenemedi.');
    } finally {
      state.nowRefreshing = false;
    }
  }

  let forecastLoadPromise = null;
  let forecastShowOverlay = false;

  async function loadForecast(showOverlay = false) {
    if (showOverlay) {
      forecastShowOverlay = true;
      setLoading(true, Math.max(0.15, state.progress || 0.15));
    }
    if (forecastLoadPromise) {
      try {
        await forecastLoadPromise;
        if (!state.isNow && state.forecastData) {
          setLoading(false);
          rebuildActiveBitmaps();
          updateForecastTimeLabels();
        }
      } catch (err) {
        if (!state.isNow && forecastShowOverlay) {
          setLoading(false, 0, err.message || 'Tahmin verileri yüklenemedi.');
        }
      }
      return;
    }
    state.forecastLoading = true;
    forecastLoadPromise = (async () => {
      const fc = await Engine.loadForecastData(p => {
        if (forecastShowOverlay && !state.isNow) setLoading(true, p);
      }, state.nowData);
      // On a background refresh keep the hour the user is looking at ("now" keeps following the clock)
      const prev = state.forecastData;
      const keep = prev && state.selectedHour !== prev.nowRefHour ? fc.times.indexOf(prev.times[state.selectedHour]) : -1;
      state.forecastData = fc;
      state.selectedHour = keep >= 0 ? keep : fc.nowRefHour;
      const r0 = fc.nowRefHour;
      Engine.prewarmForecastHours(fc, [r0, r0 + 1, r0 + 2, r0 + 3, r0 + 6]);
      if (!state.isReady) showChrome();
      if (!state.isNow) setLoading(false);
      syncModeUI();
      if (!state.isNow) {
        rebuildActiveBitmaps();
        updateForecastTimeLabels();
        if (state.tappedPoint) {
          state.tappedPoint = await Engine.buildPointReadout(state.tappedPoint.lat, state.tappedPoint.lon, state);
          renderPointCardUI();
        }
      }
    })();
    try {
      await forecastLoadPromise;
    } catch (err) {
      if (forecastShowOverlay && !state.isNow) {
        setLoading(false, 0, err.message || 'Tahmin verileri yüklenemedi.');
      }
    } finally {
      state.forecastLoading = false;
      forecastShowOverlay = false;
      forecastLoadPromise = null;
    }
  }

  // METFS 30 M auto-refresh: load a new model run as soon as the server has it, and follow the clock hour.
  let forecastChecking = false;
  async function refreshForecastIfStale() {
    const fc = state.forecastData;
    if (!fc || forecastChecking || state.forecastLoading || state.isPlaying || document.hidden) return;
    forecastChecking = true;
    try {
      const newRun = await Engine.hasNewerForecast();
      if (newRun) await Engine.preloadForecastCache(true);
      const hourPassed = Date.now() / 1000 >= (fc.times[fc.nowRefHour + 1] || Infinity);
      if (newRun || hourPassed) await loadForecast(false);
    } finally {
      forecastChecking = false;
    }
  }

  async function toggleMode() {
    stopPlay();
    state.isNow = !state.isNow;
    if (state.errorMessage) setLoading(false);
    renderLayerChips();
    syncModeUI();

    if (!state.isNow) {
      // Focus Kocaeli/Marmara domain for METFS 30 M only if far away or zoomed far out
      const c = map.getCenter(), z = map.getZoom();
      if (Math.abs(c.lat - Engine.KOCAELI.CENTER_LAT) > 0.35 || Math.abs(c.lng - Engine.KOCAELI.CENTER_LON) > 0.45 || z < 8.0) {
        map.flyTo([Engine.KOCAELI.CENTER_LAT, Engine.KOCAELI.CENTER_LON], 9.2, { duration: isTouchPrimary ? 0.25 : 0.4 });
      }
      if (!state.forecastData) {
        await loadForecast(true);
      } else {
        rebuildActiveBitmaps();
        updateForecastTimeLabels();
        refreshForecastIfStale();
      }
    } else {
      if (!state.nowData) {
        await loadNow(true);
      } else {
        rebuildActiveBitmaps();
        if (!state.nowRefreshing && Date.now() / 1000 - (state.nowData.updatedEpochSec || 0) >= 300) loadNow(false);
      }
    }

    if (state.tappedPoint) {
      state.tappedPoint = await Engine.buildPointReadout(state.tappedPoint.lat, state.tappedPoint.lon, state);
      renderPointCardUI();
    }
  }

  function stopPlay() {
    state.isPlaying = false;
    btnPlayIcon.textContent = 'play_arrow';
    if (state.playTimer) { clearInterval(state.playTimer); state.playTimer = null; }
  }

  function togglePlay() {
    if (state.isPlaying) { stopPlay(); return; }
    if (!state.forecastData) return;
    state.isPlaying = true;
    btnPlayIcon.textContent = 'pause';
    state.playTimer = setInterval(() => {
      let next = state.selectedHour + 3;
      if (next > state.forecastData.maxHour) next = 0;
      state.selectedHour = next;
      updateForecastTimeLabels();
      rebuildActiveBitmaps();
    }, 650);
  }

  // ---- Location Detail Table & Column Config ----
  async function openLocationDetail() {
    if (!state.tappedPoint || state.isLoadingTable) return;
    state.isLoadingTable = true;
    renderPointCardUI();
    try {
      state.detailTable = await Engine.fetchLocationForecastTable(
        state.tappedPoint.lat,
        state.tappedPoint.lon,
        state.tappedPoint.placeName,
        state.tappedPoint.elevationM
      );
      state.selectedDay = null;
      document.getElementById('table-screen').classList.remove('hidden');
      renderTableUI();
    } catch (e) {
      alert('Konum detayı yüklenemedi: ' + (e.message || e));
    } finally {
      state.isLoadingTable = false;
      renderPointCardUI();
    }
  }

  function renderTableUI() {
    if (!state.detailTable) return;
    R.renderForecastTable(state.detailTable, {
      isDarkTheme: state.isDarkAppTheme,
      stepHours: state.stepHours,
      selectedDay: state.selectedDay,
      orderedColumns: state.orderedColumns,
      visibleColumns: state.visibleColumns
    }, {
      onSelectDay: d => { state.selectedDay = d; renderTableUI(); },
      onAction: act => {
        if (act === 'step1') { state.stepHours = 1; renderTableUI(); }
        else if (act === 'step3') { state.stepHours = 3; renderTableUI(); }
        else if (act === 'cols') openColumnDialog();
        else if (act === 'ensemble') openEnsembleScreen(state.detailTable);
        else if (act === 'skewt') openSkewTScreen();
        else if (act === 'print') window.print();
      }
    });
  }

  function openColumnDialog() {
    const dlg = document.getElementById('col-dialog');
    const body = document.getElementById('col-dialog-body');
    dlg.classList.remove('hidden');
    function drawList() {
      body.innerHTML = state.orderedColumns.map((id, idx) => {
        const def = R.TABLE_COLUMNS.find(c => c.id === id);
        const checked = state.visibleColumns.has(id);
        return `
          <div class="col-cfg-row">
            <label class="col-cfg-left">
              <input type="checkbox" data-col="${id}" ${checked ? 'checked' : ''}>
              <span>${def.title}${def.unit ? ' (' + def.unit + ')' : ''}</span>
            </label>
            <div class="col-cfg-arrows">
              <button class="tbl-icon-btn" style="width:28px;height:28px;" data-up="${idx}" ${idx === 0 ? 'disabled' : ''}>
                <span class="material-symbols-rounded" style="font-size:18px;">keyboard_arrow_up</span>
              </button>
              <button class="tbl-icon-btn" style="width:28px;height:28px;" data-dn="${idx}" ${idx === state.orderedColumns.length - 1 ? 'disabled' : ''}>
                <span class="material-symbols-rounded" style="font-size:18px;">keyboard_arrow_down</span>
              </button>
            </div>
          </div>
        `;
      }).join('');
      body.querySelectorAll('input[data-col]').forEach(cb => {
        cb.onchange = () => {
          if (cb.checked) state.visibleColumns.add(cb.dataset.col);
          else if (state.visibleColumns.size > 1) state.visibleColumns.delete(cb.dataset.col);
          else cb.checked = true;
          renderTableUI();
        };
      });
      body.querySelectorAll('[data-up]').forEach(b => {
        b.onclick = () => {
          const i = +b.dataset.up;
          if (i > 0) {
            [state.orderedColumns[i - 1], state.orderedColumns[i]] = [state.orderedColumns[i], state.orderedColumns[i - 1]];
            drawList(); renderTableUI();
          }
        };
      });
      body.querySelectorAll('[data-dn]').forEach(b => {
        b.onclick = () => {
          const i = +b.dataset.dn;
          if (i < state.orderedColumns.length - 1) {
            [state.orderedColumns[i + 1], state.orderedColumns[i]] = [state.orderedColumns[i], state.orderedColumns[i + 1]];
            drawList(); renderTableUI();
          }
        };
      });
    }
    drawList();
  }

  // ---- Rich Skew-T + Hodograph Screen (Accessible directly from METFS NOW & METFS 30 M!) ----
  const skewtCanvas = document.getElementById('skewt-canvas');
  const skewtHodoCanvas = document.getElementById('skewt-hodo-canvas');
  const skewtHourSlider = document.getElementById('skewt-hour-slider');
  const skewtParcelTabs = document.getElementById('skewt-parcel-tabs');
  const skewtDiagEl = document.getElementById('skewt-diag');
  const skewtIndicesEl = document.getElementById('skewt-indices');
  const skewtTableWrapEl = document.getElementById('skewt-level-table-wrap');
  const skewtHoverBar = document.getElementById('skewt-hover-bar');

  async function openSkewTScreen(locOverride = null) {
    const src = locOverride || state.detailTable || state.tappedPoint;
    if (!src) return;
    const loc = {
      locationName: src.placeName || src.locationName || 'Konum',
      lat: src.lat,
      lon: src.lon,
      elevationM: src.elevationM ?? 0
    };
    state.skewTLoc = loc;
    state.skewTSounding = null;
    state.skewTSoundingIdx = -1;
    const scr = document.getElementById('skewt-screen');
    scr.classList.remove('hidden');
    document.getElementById('skewt-title').textContent = `SKEW-T · ${loc.locationName}`;
    document.getElementById('skewt-subtitle').textContent = `METFS 30 M Sonda · ${loc.elevationM} m · ${loc.lat.toFixed(4)}°K, ${loc.lon.toFixed(4)}°D`;
    skewtDiagEl.textContent = '16 basınç seviyesi indiriliyor ve termodinamik profil hesaplanıyor...';
    skewtIndicesEl.innerHTML = '';
    if (skewtTableWrapEl) skewtTableWrapEl.innerHTML = '';

    try {
      state.skewTProfile = await Engine.fetchSkewTProfile(loc.lat, loc.lon);
      const times = state.skewTProfile.hourly.time;
      let startIdx = 0;
      if (state.isNow) {
        const nowSec = Math.floor(Date.now() / 1000);
        for (let i = 0; i < times.length; i++) if (times[i] <= nowSec) startIdx = i;
      } else {
        startIdx = Math.min(state.selectedHour, times.length - 1);
      }
      state.skewTHourIdx = startIdx;
      if (skewtHourSlider) {
        skewtHourSlider.max = Math.max(0, times.length - 1);
        skewtHourSlider.value = startIdx;
      }
      renderSkewTUI(null, true);
    } catch (e) {
      skewtDiagEl.textContent = 'Sonda indirilemedi: ' + (e.message || e);
    }
  }

  function renderSkewTUI(hoverP = null, forceRecompute = false) {
    if (!state.skewTProfile) return;
    const h = state.skewTProfile.hourly;
    const idx = state.skewTHourIdx;
    const epoch = h.time[idx];
    document.getElementById('skewt-hour-main').textContent = R.formatTurkishTime(epoch);
    document.getElementById('skewt-hour-sub').textContent = `+${idx} saat · ${state.skewTLoc?.elevationM ?? 0} m`;
    if (skewtHourSlider && +skewtHourSlider.value !== idx) skewtHourSlider.value = idx;

    const needsFull = forceRecompute || state.skewTSoundingIdx !== idx || !state.skewTSounding;
    if (needsFull) {
      state.skewTSounding = Engine.computeSkewTSounding(state.skewTProfile, idx, state.skewTLoc?.elevationM);
      state.skewTSoundingIdx = idx;
    }
    const sounding = state.skewTSounding;
    if (!sounding) {
      skewtDiagEl.textContent = 'Bu saat için yeterli basınç seviyesi verisi bulunamadı.';
      return;
    }

    state.skewTMeta = R.drawSkewT(skewtCanvas, sounding, state.skewTParcel, state.isDarkAppTheme, hoverP);
    if (needsFull || hoverP === null) {
      R.drawHodograph(skewtHodoCanvas, sounding, state.isDarkAppTheme);
      R.renderSkewTDetails(skewtIndicesEl, skewtTableWrapEl, skewtDiagEl, sounding, state.skewTParcel);
    }
  }

  function handleSkewTHover(clientY) {
    if (!state.skewTMeta || !state.skewTMeta.sounding) return;
    const rect = skewtCanvas.getBoundingClientRect();
    const y = clientY - rect.top;
    const { padT, plotH, lnBot, lnTop, sounding } = state.skewTMeta;
    const frac = Math.max(0, Math.min(1, (y - padT) / plotH));
    const pTarget = Math.exp(lnTop + frac * (lnBot - lnTop));
    let nearI = 0, best = Infinity;
    for (let i = 0; i < sounding.n; i++) {
      const d = Math.abs(sounding.p[i] - pTarget);
      if (d < best) { best = d; nearI = i; }
    }
    const pVal = sounding.p[nearI];
    const zVal = Math.round(sounding.z[nearI]);
    const agl = Math.max(0, Math.round(sounding.z[nearI] - sounding.elev));
    skewtHoverBar.textContent =
      `${Math.round(pVal)} hPa (${zVal} m MSL / ${agl} m AGL) • T: ${sounding.t[nearI].toFixed(1)}°C • Td: ${sounding.td[nearI].toFixed(1)}°C • Tw: ${sounding.tw[nearI].toFixed(1)}°C • Nem: %${Math.round(sounding.rh[nearI])} • θe: ${Math.round(sounding.thetaE[nearI])} K • w: ${sounding.mix[nearI].toFixed(1)} g/kg • Rüzgar: ${Math.round(sounding.wKmh[nearI])} km/h (${Math.round(sounding.wKt[nearI])} kt) ${R.compassTr(sounding.wDir[nearI])}`;
    renderSkewTUI(pVal, false);
  }
  skewtCanvas.addEventListener('mousemove', e => handleSkewTHover(e.clientY));
  skewtCanvas.addEventListener('touchstart', e => { if (e.touches[0]) handleSkewTHover(e.touches[0].clientY); }, { passive: true });
  skewtCanvas.addEventListener('touchmove', e => { if (e.touches[0]) handleSkewTHover(e.touches[0].clientY); }, { passive: true });

  if (skewtParcelTabs) {
    skewtParcelTabs.querySelectorAll('[data-parcel]').forEach(btn => {
      btn.onclick = () => {
        state.skewTParcel = btn.dataset.parcel;
        skewtParcelTabs.querySelectorAll('[data-parcel]').forEach(b => b.classList.toggle('selected', b === btn));
        renderSkewTUI(null, false);
      };
    });
  }
  if (skewtHourSlider) {
    skewtHourSlider.oninput = e => {
      state.skewTHourIdx = +e.target.value;
      renderSkewTUI(null, true);
    };
  }
  // ---- Interactive 20-Member METFS 30 M Ensemble Screen ----
  const ensCanvas = document.getElementById('ens-canvas');
  const ensCanvasWrap = document.getElementById('ens-canvas-wrap');
  const ensTooltip = document.getElementById('ens-tooltip');
  const ensHoverBar = document.getElementById('ens-hover-bar');
  const ensSummaryEl = document.getElementById('ens-summary');
  const ensMemberChipsEl = document.getElementById('ens-member-chips');
  const ensPrecipTabs = document.getElementById('ens-precip-tabs');

  async function openEnsembleScreen(locOverride = null) {
    const src = locOverride || state.detailTable || state.tappedPoint;
    if (!src) return;
    const loc = {
      locationName: src.placeName || src.locationName || 'Konum',
      lat: src.lat, lon: src.lon, elevationM: src.elevationM ?? 0
    };
    const scr = document.getElementById('ensemble-screen');
    scr.classList.remove('hidden');
    document.getElementById('ens-title').textContent = `ENSEMBLE · ${loc.locationName}`;
    document.getElementById('ens-subtitle').textContent = `METFS 30 M ENS (P01–P30) · ${loc.elevationM} m · ${loc.lat.toFixed(4)}°K, ${loc.lon.toFixed(4)}°D`;
    ensHoverBar.textContent = '30 üyeli METFS 30 M Ensemble senaryoları hesaplanıyor...';
    if (ensTooltip) ensTooltip.classList.add('hidden');
    ensSummaryEl.innerHTML = '';
    state.ensHoverIdx = -1;
    state.ensHoveredCurve = null;
    state.ensSelectedMember = 'ALL';

    try {
      // Reuse already-fetched 7-day table if matching coordinates, else fetch METFS 30 M deterministic control
      let tbl = state.detailTable;
      if (!tbl || Math.abs(tbl.lat - loc.lat) > 0.002 || Math.abs(tbl.lon - loc.lon) > 0.002) {
        tbl = await Engine.fetchLocationForecastTable(loc.lat, loc.lon, loc.locationName, loc.elevationM);
        state.detailTable = tbl;
      }
      state.ensData = Engine.buildMetfsEnsemble30(tbl);
      renderEnsembleSummaryAndChips();
      renderEnsembleUI();
      ensHoverBar.textContent = 'Tüm P01–P30 senaryolarının değerlerini görmek için grafik üzerinde gezinin veya dokunun.';
    } catch (e) {
      ensHoverBar.textContent = 'Ensemble hesaplanamadı: ' + (e.message || e);
    }
  }

  function renderEnsembleSummaryAndChips() {
    const ens = state.ensData;
    if (!ens) return;
    const st = ens.stats;
    let minMeanT = Infinity, maxMeanT = -Infinity, maxPop = 0, maxSnowP = 0, sumSpread = 0;
    for (let i = 0; i < ens.hours; i++) {
      if (st.tMean[i] < minMeanT) minMeanT = st.tMean[i];
      if (st.tMean[i] > maxMeanT) maxMeanT = st.tMean[i];
      if (st.popPct[i] > maxPop) maxPop = st.popPct[i];
      if (st.snowProbPct[i] > maxSnowP) maxSnowP = st.snowProbPct[i];
      sumSpread += st.tSpread[i];
    }
    const last = ens.hours - 1;
    const pCumMean = st.pCumMean[last];
    const pCumP10 = st.pCumP10[last], pCumP90 = st.pCumP90[last];
    const avgSpread = sumSpread / Math.max(1, ens.hours);
    const confLbl = avgSpread < 1.5 ? 'Yüksek Güven' : avgSpread < 2.4 ? 'Orta Güven' : 'Yüksek Belirsizlik';

    ensSummaryEl.innerHTML = `
      <div class="ens-kpi">
        <span class="ens-kpi-lbl">7g Ort. Sıcaklık Aralığı</span>
        <span class="ens-kpi-val">${minMeanT.toFixed(1)}° / ${maxMeanT.toFixed(1)}°C</span>
        <span class="ens-kpi-sub">Kontrol + 30 üye (P01–P30)</span>
      </div>
      <div class="ens-kpi">
        <span class="ens-kpi-lbl">7g Toplam Yağış (Ort.)</span>
        <span class="ens-kpi-val">${pCumMean.toFixed(1)} mm</span>
        <span class="ens-kpi-sub">%10–90 aralığı: ${pCumP10.toFixed(1)}–${pCumP90.toFixed(1)} mm</span>
      </div>
      <div class="ens-kpi">
        <span class="ens-kpi-lbl">Maks. Yağış / Kar Olasılığı</span>
        <span class="ens-kpi-val">%${Math.round(maxPop)} / %${Math.round(maxSnowP)}</span>
        <span class="ens-kpi-sub">30 üye içinde eşik aşımı</span>
      </div>
      <div class="ens-kpi">
        <span class="ens-kpi-lbl">Ensemble Yayılımı (σ)</span>
        <span class="ens-kpi-val">±${avgSpread.toFixed(1)}°C</span>
        <span class="ens-kpi-sub">${confLbl}</span>
      </div>
    `;

    const chips = [
      { id: 'ALL', label: 'Tümü (30)', color: '#38BDF8' },
      { id: 'MEAN', label: 'Ortalama', color: '#EF4444' },
      { id: 'CTRL', label: 'Kontrol', color: '#F59E0B' },
      ...ens.members.map(m => ({ id: m.id, label: m.id, color: m.color }))
    ];
    ensMemberChipsEl.innerHTML = chips.map(c => `
      <button class="ens-mchip ${state.ensSelectedMember === c.id ? 'selected' : ''}" data-mid="${c.id}">
        <span class="ens-mchip-dot" style="background:${c.color};"></span>
        <span>${c.label}</span>
      </button>
    `).join('');
    ensMemberChipsEl.querySelectorAll('[data-mid]').forEach(btn => {
      btn.onclick = () => {
        state.ensSelectedMember = btn.dataset.mid;
        ensMemberChipsEl.querySelectorAll('[data-mid]').forEach(b => b.classList.toggle('selected', b === btn));
        renderEnsembleUI();
        if (state.ensHoverIdx >= 0) {
          updateEnsembleHoverText(state.ensHoverIdx);
          if (ensTooltip && !ensTooltip.classList.contains('hidden')) {
            const rect = ensCanvas.getBoundingClientRect();
            renderEnsembleTooltip(state.ensHoverIdx, ensLastClientX - rect.left, ensLastClientY - rect.top);
          }
        }
      };
    });
  }

  function renderEnsembleUI() {
    if (!state.ensData) return;
    state.ensMeta = R.drawEnsemblePlume(ensCanvas, state.ensData, {
      isDark: state.isDarkAppTheme,
      precipMode: state.ensPrecipMode,
      selectedMember: state.ensSelectedMember,
      hoveredMember: state.ensHoveredCurve,
      hoverIdx: state.ensHoverIdx
    });
  }

  function updateEnsembleHoverText(idx) {
    const ens = state.ensData;
    if (!ens || idx < 0 || idx >= ens.hours) return;
    const st = ens.stats;
    const isCum = state.ensPrecipMode === 'cum';
    const pUnit = isCum ? 'mm (toplam)' : 'mm/s';
    const pMeanVal = isCum ? st.pCumMean[idx] : st.pMean[idx];
    const pCtrlVal = isCum ? ens.control.precipCumMm[idx] : ens.control.precipMm[idx];
    const activeId = (state.ensHoveredCurve && state.ensHoveredCurve.startsWith('P'))
      ? state.ensHoveredCurve
      : (state.ensSelectedMember.startsWith('P') ? state.ensSelectedMember : null);
    let extra = '';
    if (activeId) {
      const mem = ens.members.find(m => m.id === activeId);
      if (mem) {
        const mp = isCum ? mem.precipCumMm[idx] : mem.precipMm[idx];
        extra = ` • ${mem.id}: ${mem.tempC[idx].toFixed(1)}°C / ${mp.toFixed(1)} mm`;
      }
    }
    ensHoverBar.textContent =
      `${R.formatTurkishTime(ens.times[idx])} • Ort: ${st.tMean[idx].toFixed(1)}°C (${st.tMin[idx].toFixed(1)}..${st.tMax[idx].toFixed(1)}°, ±${st.tSpread[idx].toFixed(1)}°) • Kontrol: ${ens.control.tempC[idx].toFixed(1)}°C • Yağış Ort: ${pMeanVal.toFixed(1)} ${pUnit} (Knt: ${pCtrlVal.toFixed(1)}) • Yağış Olas.: %${Math.round(st.popPct[idx])} • Kar Olas.: %${Math.round(st.snowProbPct[idx])}${extra}`;
  }

  function renderEnsembleTooltip(idx, relX, relY) {
    const ens = state.ensData;
    const meta = state.ensMeta;
    if (!ensTooltip || !ensCanvasWrap || !ens || !meta || idx < 0 || idx >= ens.hours) return;
    const st = ens.stats;
    const isCum = state.ensPrecipMode === 'cum';
    const pUnit = isCum ? 'mm' : 'mm/s';
    const pMeanVal = isCum ? st.pCumMean[idx] : st.pMean[idx];
    const pCtrlVal = isCum ? ens.control.precipCumMm[idx] : ens.control.precipMm[idx];
    const activeCurve = state.ensHoveredCurve || state.ensSelectedMember;
    const hrOff = Math.round((ens.times[idx] - ens.times[0]) / 3600);

    const cellsHtml = ens.members.map(m => {
      const mp = isCum ? m.precipCumMm[idx] : m.precipMm[idx];
      const hasSnow = m.snow1hCm[idx] >= 0.05;
      const isAct = activeCurve === m.id ? 'is-active' : '';
      return `
        <div class="ens-tt-item ${isAct}">
          <div class="ens-tt-row1">
            <span class="ens-tt-id"><i class="ens-tt-dot" style="background:${m.color};"></i>${m.id}</span>
            <span>${m.tempC[idx].toFixed(1)}°</span>
          </div>
          <div class="ens-tt-row2">${mp.toFixed(1)} ${pUnit}${hasSnow ? ' ❄' : ''}</div>
        </div>
      `;
    }).join('');

    ensTooltip.innerHTML = `
      <div class="ens-tt-head">
        <span class="ens-tt-time">${R.formatTurkishTime(ens.times[idx])} (+${hrOff}s)</span>
        <span class="ens-tt-probs">Yağış %${Math.round(st.popPct[idx])} · Kar %${Math.round(st.snowProbPct[idx])}</span>
      </div>
      <div class="ens-tt-summary">
        <span><i class="ens-tt-dot" style="background:#EF4444;"></i>Ort: <strong>${st.tMean[idx].toFixed(1)}°</strong> / ${pMeanVal.toFixed(1)} ${pUnit}</span>
        <span><i class="ens-tt-dot" style="background:#F59E0B;"></i>Knt: <strong>${ens.control.tempC[idx].toFixed(1)}°</strong> / ${pCtrlVal.toFixed(1)} ${pUnit}</span>
        <span>Yayılım: ${st.tMin[idx].toFixed(1)}..${st.tMax[idx].toFixed(1)}° (±${st.tSpread[idx].toFixed(1)}°)</span>
      </div>
      <div class="ens-tt-grid">${cellsHtml}</div>
    `;
    ensTooltip.classList.remove('hidden');

    const wrapW = ensCanvasWrap.clientWidth || meta.W || 800;
    const wrapH = ensCanvasWrap.clientHeight || meta.H || 530;
    const ttW = ensTooltip.offsetWidth || 380;
    const ttH = ensTooltip.offsetHeight || 220;
    const crossX = meta.padL + (idx / Math.max(1, meta.N - 1)) * meta.plotW;

    let leftPx, topPx;
    if (wrapW < 540) {
      leftPx = Math.max(6, Math.round((wrapW - ttW) * 0.5));
      // Place in opposite vertical panel from user's touch point so crosshair & touched curve remain clear
      topPx = relY < (meta.padT + meta.topH + meta.gap * 0.5)
        ? Math.max(6, Math.min(wrapH - ttH - 6, meta.botY + 6))
        : Math.max(6, meta.padT + 4);
    } else {
      const rightSpace = wrapW - crossX - 16;
      leftPx = rightSpace >= ttW ? (crossX + 14) : (crossX - ttW - 14);
      leftPx = Math.max(6, Math.min(wrapW - ttW - 6, leftPx));
      topPx = Math.max(6, Math.min(wrapH - ttH - 6, Math.round(relY - ttH * 0.35)));
    }
    ensTooltip.style.left = `${Math.round(leftPx)}px`;
    ensTooltip.style.top = `${Math.round(topPx)}px`;
  }

  let ensHoverRaf = false;
  let ensLastClientX = 0, ensLastClientY = 0;

  function applyEnsembleHover() {
    ensHoverRaf = false;
    const meta = state.ensMeta;
    const ens = state.ensData;
    if (!meta || !ens) return;
    const rect = ensCanvas.getBoundingClientRect();
    const x = ensLastClientX - rect.left;
    const y = ensLastClientY - rect.top;
    const { padL, plotW, padT, topH, botY, botH, N, tLo, tHi, pHi } = meta;
    const frac = Math.max(0, Math.min(1, (x - padL) / Math.max(1, plotW)));
    const idx = Math.round(frac * (N - 1));

    // Find closest scenario curve near cursor vertically for instant spaghetti identification
    let nearCurve = null;
    let bestDist = 16;
    const isCum = state.ensPrecipMode === 'cum';
    if (y >= padT - 6 && y <= padT + topH + 6) {
      const yT = v => padT + (1 - (v - tLo) / (tHi - tLo)) * topH;
      const dMean = Math.abs(y - yT(ens.stats.tMean[idx]));
      const dCtrl = Math.abs(y - yT(ens.control.tempC[idx]));
      if (dMean < bestDist) { bestDist = dMean; nearCurve = 'MEAN'; }
      if (dCtrl < bestDist) { bestDist = dCtrl; nearCurve = 'CTRL'; }
      for (let m = 0; m < ens.members.length; m++) {
        const mem = ens.members[m];
        const d = Math.abs(y - yT(mem.tempC[idx]));
        if (d < bestDist) { bestDist = d; nearCurve = mem.id; }
      }
    } else if (y >= botY - 6 && y <= botY + botH + 6) {
      const yP = v => botY + (1 - Math.max(0, v) / pHi) * botH;
      const dMean = Math.abs(y - yP((isCum ? ens.stats.pCumMean : ens.stats.pMean)[idx]));
      const dCtrl = Math.abs(y - yP((isCum ? ens.control.precipCumMm : ens.control.precipMm)[idx]));
      if (dMean < bestDist) { bestDist = dMean; nearCurve = 'MEAN'; }
      if (dCtrl < bestDist) { bestDist = dCtrl; nearCurve = 'CTRL'; }
      for (let m = 0; m < ens.members.length; m++) {
        const mem = ens.members[m];
        const d = Math.abs(y - yP((isCum ? mem.precipCumMm : mem.precipMm)[idx]));
        if (d < bestDist) { bestDist = d; nearCurve = mem.id; }
      }
    }

    const needRedraw = (idx !== state.ensHoverIdx) || (nearCurve !== state.ensHoveredCurve);
    state.ensHoverIdx = idx;
    state.ensHoveredCurve = nearCurve;
    if (needRedraw) {
      updateEnsembleHoverText(idx);
      renderEnsembleUI();
    }
    renderEnsembleTooltip(idx, x, y);
  }

  function handleEnsembleHover(clientX, clientY) {
    ensLastClientX = clientX;
    ensLastClientY = clientY;
    if (!ensHoverRaf) {
      ensHoverRaf = true;
      requestAnimationFrame(applyEnsembleHover);
    }
  }

  function clearEnsembleHover() {
    if (ensTooltip) ensTooltip.classList.add('hidden');
    if (state.ensHoverIdx !== -1 || state.ensHoveredCurve !== null) {
      state.ensHoverIdx = -1;
      state.ensHoveredCurve = null;
      renderEnsembleUI();
    }
  }

  if (ensCanvas) {
    ensCanvas.addEventListener('mousemove', e => handleEnsembleHover(e.clientX, e.clientY));
    ensCanvas.addEventListener('mouseleave', clearEnsembleHover);
    ensCanvas.addEventListener('touchstart', e => { if (e.touches[0]) handleEnsembleHover(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
    ensCanvas.addEventListener('touchmove', e => { if (e.touches[0]) handleEnsembleHover(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
  }
  if (ensHoverBar) {
    ensHoverBar.addEventListener('click', () => {
      if (ensTooltip && !ensTooltip.classList.contains('hidden')) ensTooltip.classList.add('hidden');
    });
  }
  if (ensPrecipTabs) {
    ensPrecipTabs.querySelectorAll('[data-pmode]').forEach(btn => {
      btn.onclick = () => {
        state.ensPrecipMode = btn.dataset.pmode;
        ensPrecipTabs.querySelectorAll('[data-pmode]').forEach(b => b.classList.toggle('selected', b === btn));
        renderEnsembleUI();
        if (state.ensHoverIdx >= 0) {
          updateEnsembleHoverText(state.ensHoverIdx);
          if (ensTooltip && !ensTooltip.classList.contains('hidden')) {
            const rect = ensCanvas.getBoundingClientRect();
            renderEnsembleTooltip(state.ensHoverIdx, ensLastClientX - rect.left, ensLastClientY - rect.top);
          }
        }
      };
    });
  }
  const ensBackBtn = document.getElementById('ens-back-btn');
  if (ensBackBtn) ensBackBtn.onclick = () => {
    clearEnsembleHover();
    document.getElementById('ensemble-screen').classList.add('hidden');
  };
  const ensThemeBtn = document.getElementById('ens-theme-btn');
  if (ensThemeBtn) ensThemeBtn.onclick = toggleTheme;
  const ensExportBtn = document.getElementById('ens-export-btn');
  if (ensExportBtn) ensExportBtn.onclick = () => {
    const a = document.createElement('a');
    a.download = `METFS-Ensemble-${state.ensData?.locationName || 'konum'}.png`;
    a.href = ensCanvas.toDataURL('image/png');
    a.click();
  };

  window.addEventListener('resize', () => {
    if (state.skewTSounding && !document.getElementById('skewt-screen').classList.contains('hidden')) {
      renderSkewTUI(null, false);
    }
    if (state.ensData && !document.getElementById('ensemble-screen').classList.contains('hidden')) {
      renderEnsembleUI();
    }
  });

  // ---- Wire Controls ----
  modeBtn.onclick = toggleMode;
  fabSettings.onclick = () => {
    optShowWind.checked = state.showWindArrows;
    optShowMapValues.checked = state.showMapValues;
    optShowHoverValue.checked = state.showHoverValue;
    optDarkTheme.checked = state.isDarkAppTheme;
    const pct = Math.round(state.opacity * 100);
    settingsOpacitySlider.value = pct;
    settingsOpacityVal.textContent = `%${pct}`;
    settingsDialog.classList.remove('hidden');
  };
  document.getElementById('settings-close-btn').onclick = () => settingsDialog.classList.add('hidden');
  document.getElementById('settings-done-btn').onclick = () => settingsDialog.classList.add('hidden');
  optShowWind.onchange = () => {
    state.showWindArrows = optShowWind.checked;
    scheduleRedraw();
  };
  optShowMapValues.onchange = () => {
    state.showMapValues = optShowMapValues.checked;
    localStorage.setItem('metfs_show_map_values', state.showMapValues ? '1' : '0');
    scheduleRedraw();
  };
  optShowHoverValue.onchange = () => {
    state.showHoverValue = optShowHoverValue.checked;
    localStorage.setItem('metfs_show_hover_value', state.showHoverValue ? '1' : '0');
    if (!state.showHoverValue) hoverReadout.classList.add('hidden');
  };
  optDarkTheme.onchange = () => toggleTheme();
  settingsOpacitySlider.oninput = e => setOpacity(e.target.value / 100);
  loadingRetry.onclick = () => state.isNow ? loadNow(true) : loadForecast(true);

  fcOpacitySlider.oninput = e => setOpacity(e.target.value / 100);
  let hourRaf = 0;
  fcHourSlider.oninput = e => {
    stopPlay();
    state.selectedHour = +e.target.value;
    if (hourRaf) return;
    hourRaf = requestAnimationFrame(() => {
      hourRaf = 0;
      updateForecastTimeLabels();
      rebuildActiveBitmaps();
    });
  };
  btnPlay.onclick = togglePlay;

  document.getElementById('tbl-back-btn').onclick = () => document.getElementById('table-screen').classList.add('hidden');
  document.getElementById('tbl-theme-btn').onclick = toggleTheme;
  document.getElementById('col-dialog-close').onclick = () => document.getElementById('col-dialog').classList.add('hidden');
  document.getElementById('col-done-btn').onclick = () => document.getElementById('col-dialog').classList.add('hidden');
  document.getElementById('col-reset-btn').onclick = () => {
    state.orderedColumns = R.TABLE_COLUMNS.map(c => c.id);
    state.visibleColumns = new Set(R.TABLE_COLUMNS.filter(c => c.defaultVisible).map(c => c.id));
    openColumnDialog();
    renderTableUI();
  };

  document.getElementById('skewt-back-btn').onclick = () => document.getElementById('skewt-screen').classList.add('hidden');
  document.getElementById('skewt-prev-btn').onclick = () => {
    if (state.skewTHourIdx > 0) { state.skewTHourIdx = Math.max(0, state.skewTHourIdx - 1); renderSkewTUI(null, true); }
  };
  document.getElementById('skewt-next-btn').onclick = () => {
    if (state.skewTProfile && state.skewTHourIdx < state.skewTProfile.hourly.time.length - 1) {
      state.skewTHourIdx = Math.min(state.skewTProfile.hourly.time.length - 1, state.skewTHourIdx + 1);
      renderSkewTUI(null, true);
    }
  };
  document.getElementById('skewt-info-btn').onclick = () => document.getElementById('skewt-info-dialog').classList.remove('hidden');
  document.getElementById('skewt-info-close').onclick = () => document.getElementById('skewt-info-dialog').classList.add('hidden');
  document.getElementById('skewt-info-ok').onclick = () => document.getElementById('skewt-info-dialog').classList.add('hidden');
  document.getElementById('skewt-export-btn').onclick = () => {
    const a = document.createElement('a');
    a.download = `METFS-SkewT-${state.skewTLoc?.locationName || 'konum'}.png`;
    a.href = skewtCanvas.toDataURL('image/png');
    a.click();
  };

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Auto-refresh METFS NOW every 5 minutes when tab is visible + immediate check on tab focus
  setInterval(() => {
    if (!document.hidden && state.isNow && !state.nowRefreshing) loadNow(false);
    refreshForecastIfStale();
  }, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    refreshForecastIfStale();
    if (!document.hidden && state.isNow && !state.nowRefreshing && state.nowData) {
      const ageSec = Math.floor(Date.now() / 1000) - (state.nowData.updatedEpochSec || 0);
      if (ageSec >= 240) loadNow(false);
    }
  });

  // ---- Parallel Upfront Boot Sequence: Start BOTH METFS NOW + METFS 30 M preload immediately at t=0! ----
  Engine.preloadForecastCache().catch(() => {});
  loadNow(true).then(() => {
    setTimeout(() => loadForecast(false), 32);
  });
})();
