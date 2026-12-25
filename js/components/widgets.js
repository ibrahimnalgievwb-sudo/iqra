"use strict";

/* ============================================================
   WIDGETS.JS — Виджеты на главном экране + экранные PWA-виджеты
   Проект «Икра» · v479
   ============================================================ */

var WIDGET_CATALOG = [
  { id: 'goal_ring', title: 'Дневная цель', desc: 'Кольцо прогресса зикра на сегодня' },
  { id: 'night_check', title: 'Ночное чтение', desc: 'Прогресс вечерних сур, дуа и тасбиха Фатимы' },
  { id: 'mini_tasbih', title: 'Быстрый тасбих', desc: 'Счётчик тасбиха +1 прямо с главной' },
  { id: 'daily_dhikr', title: 'Аят и зикр дня', desc: 'Быстрый доступ к выбранному зикру дня' }
];

var STANDALONE_WIDGETS = [
  {
    id: 'dhikr',
    shortTitle: 'Тасбих',
    title: 'Виджет «Быстрый тасбих»',
    desc: 'Слова единобожия и быстрый счётчик +1 одним нажатием.',
    url: './?widget=dhikr&autostart=1'
  },
  {
    id: 'night',
    shortTitle: 'Ночь',
    title: 'Виджет «Ночное чтение»',
    desc: 'Ежедневный чек-лист сур и аятов перед сном.',
    url: './?widget=night&autostart=1'
  },
  {
    id: 'stats',
    shortTitle: 'Цель',
    title: 'Виджет «Дневная цель»',
    desc: 'Сводка сегодняшнего прогресса и дней с практикой.',
    url: './?widget=stats&autostart=1'
  },
  {
    id: 'ayah',
    shortTitle: 'Аят',
    title: 'Виджет «Аят дня»',
    desc: 'Чтение аята с переводом и переходом к тафсиру.',
    url: './?widget=ayah&autostart=1'
  }
];

var _selectedInstallOs = '';
var _standalonePinGuideOpen = false;

function getInstallEnvironment() {
  if (typeof window !== 'undefined' && window.IqraInstall && typeof window.IqraInstall.getState === 'function') {
    return window.IqraInstall.getState();
  }
  var ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/i.test(ua);
  var isStandalone = false;
  try {
    isStandalone = !!(typeof navigator !== 'undefined' && navigator.standalone === true) ||
      !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  } catch (e) {}
  return {
    isStandalone: isStandalone,
    canNativePrompt: false,
    platform: isIOS ? 'ios' : (isAndroid ? 'android' : 'desktop')
  };
}

function _resolveWidgetFullUrl(relUrl) {
  try {
    if (typeof iqraResolveUrl === 'function') return iqraResolveUrl(relUrl);
    if (typeof document !== 'undefined' && document.baseURI) return new URL(relUrl, document.baseURI).href;
    if (typeof location !== 'undefined' && location.href) return new URL(relUrl, location.href).href;
  } catch (e) {}
  return relUrl;
}

function _setAppleAppTitle(val) {
  try {
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
    var metaEl = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (metaEl && typeof metaEl.setAttribute === 'function') {
      metaEl.setAttribute('content', val || 'Iqra');
    }
  } catch (e) {}
}

function _getWidgetLiveBadge(id) {
  try {
    if (id === 'dhikr' && typeof getById === 'function' && typeof state !== 'undefined' && state) {
      var t = getById('tawhid') || (state.tasbihs && state.tasbihs[0]);
      if (t) return (t.current || 0) + ' / ' + (t.target || 33);
    }
    if (id === 'night' && typeof state !== 'undefined' && state && state.settings && state.settings.nightChecklist && typeof todayKey === 'function') {
      var cl = state.settings.nightChecklist.date === todayKey() && Array.isArray(state.settings.nightChecklist.done)
        ? state.settings.nightChecklist.done.length
        : 0;
      var total = (typeof NIGHT_ORDER !== 'undefined' && Array.isArray(NIGHT_ORDER) && NIGHT_ORDER.length) ? NIGHT_ORDER.length : 10;
      return cl + ' из ' + total;
    }
    if (id === 'stats' && typeof state !== 'undefined' && state && state.history && typeof todayKey === 'function') {
      var today = todayKey();
      var done = state.history[today] ? Number(state.history[today].total || 0) : 0;
      var goal = Math.max(0, Number((state.settings && state.settings.dailyGoal) || 100));
      return goal > 0 ? (done + ' / ' + goal) : String(done);
    }
    if (id === 'ayah') return 'Аль-Ихлас';
  } catch (e) {}
  return '';
}

function _buildOsInstallStepsHtml(os, canNativePrompt) {
  if (os === 'ios') {
    return '<ol class="wm-steps">' +
      '<li>Откройте нужный раздел ниже кнопкой <b>«Открыть и закрепить»</b> (или нажмите <b>«Добавить на экран Домой»</b> выше).</li>' +
      '<li>В нижней/верхней панели Safari нажмите кнопку <b>«Поделиться»</b> <svg class="ico ico-sm wm-inline-ico"><use href="#i-upload"/></svg>.</li>' +
      '<li>Выберите <b>«На экран Домой»</b> → <b>«Добавить»</b> — на рабочем столе появится отдельный ярлык быстрого запуска.</li>' +
    '</ol>';
  }
  if (os === 'android') {
    return '<ol class="wm-steps">' +
      (canNativePrompt
        ? '<li>Нажмите кнопку <b>«Установить Iqra и ярлыки на экран «Домой»»</b> выше для мгновенной установки.</li>'
        : '<li>Нажмите меню браузера <b>«⋮»</b> → <b>«Добавить на гл. экран»</b> (или <b>«Установить приложение»</b>).</li>') +
      '<li><b>Отдельный быстрый ярлык:</b> нажмите у карточки ниже <b>«Открыть и закрепить»</b>, а затем в меню браузера выберите <b>«Добавить на гл. экран»</b> → <b>«Создать ярлык»</b>.</li>' +
      '<li><b>Быстрые ярлыки на иконке:</b> удерживайте палец на иконке <b>Iqra</b> на экране телефона, чтобы сразу открыть Тасбих, Ночь, Цель или Коран.</li>' +
    '</ol>';
  }
  return '<ol class="wm-steps">' +
    (canNativePrompt
      ? '<li>Нажмите кнопку <b>«Установить Iqra и ярлыки на экран «Домой»»</b> выше.</li>'
      : '<li>Нажмите значок установки приложения в адресной строке Chrome / Edge (или меню <b>«Поделиться → Добавить в Dock»</b> в Safari).</li>') +
    '<li>Чтобы закрепить конкретный раздел отдельным окном или ярлыком, нажмите <b>«Открыть и закрепить»</b> у нужной карточки ниже.</li>' +
  '</ol>';
}

function _buildInstallCardHtml() {
  var env = getInstallEnvironment();
  var activeOs = _selectedInstallOs || env.platform || 'android';
  var badgeHtml = env.isStandalone
    ? '<span class="wm-status-pill is-ready">PWA установлено</span>'
    : (env.canNativePrompt
      ? '<span class="wm-status-pill is-ready">Готово к установке</span>'
      : '<span class="wm-status-pill">Установка ярлыка</span>');

  var ctaBtnHtml = '';
  if (!env.isStandalone && env.canNativePrompt) {
    ctaBtnHtml =
      '<button type="button" class="btn wm-install-cta" id="wm-native-install-btn" data-click=\'[["installWidgetOrApp"]]\'>' +
        '<svg class="ico ico-sm"><use href="#i-download"/></svg>Установить Iqra и ярлыки на экран «Домой»' +
      '</button>';
  } else if (!env.isStandalone) {
    var guidedLabel = (activeOs === 'ios')
      ? 'Установить на экран «Домой» (iOS)'
      : 'Установить приложение и ярлыки';
    ctaBtnHtml =
      '<button type="button" class="btn wm-install-cta" id="wm-native-install-btn" data-click=\'[["installWidgetOrApp"]]\'>' +
        '<svg class="ico ico-sm"><use href="#i-download"/></svg>' + guidedLabel +
      '</button>' +
      '<div class="wm-cta-row">' +
        '<button type="button" class="btn secondary btn-inline wm-quick-pin-btn" data-click=\'[["openStandaloneWidgetForInstall","dhikr",true]]\'>Быстрый тасбих</button>' +
        '<button type="button" class="btn secondary btn-inline wm-quick-pin-btn" data-click=\'[["openStandaloneWidgetForInstall","night",true]]\'>Ночное чтение</button>' +
      '</div>';
  } else {
    ctaBtnHtml =
      '<div class="wm-installed-note">Приложение установлено. Чтобы вывести отдельный ярлык быстрого запуска на экран телефона, откройте его в браузере (Safari / Chrome) и выберите <b>«На экран Домой»</b>, либо удерживайте иконку <b>Iqra</b> на рабочем столе.</div>' +
      '<div class="wm-cta-row">' +
        '<button type="button" class="btn wm-install-cta" id="wm-native-install-btn" data-click=\'[["shareWidgetForPin","dhikr"]]\'>' +
          '<svg class="ico ico-sm"><use href="#i-share"/></svg>Вывести ярлык на экран' +
        '</button>' +
        '<a class="btn secondary sw-browser-btn" href="' + escAttr(_resolveWidgetFullUrl('./?widget=dhikr&autostart=1')) + '" target="_blank" rel="noopener noreferrer">Открыть в Safari / браузере</a>' +
      '</div>';
  }

  var honestNoteHtml =
    '<div class="wm-honest-note">' +
      '<div class="wm-honest-title">Как работают карточки и ярлыки в Iqra</div>' +
      '<ul class="wm-honest-list">' +
        '<li><b>1. Карточки в приложении</b> — живые мини-блоки прогресса на главной вкладке без ограничений.</li>' +
        '<li><b>2. Ярлыки экрана «Домой»</b> — открываются как быстрые PWA-окна (?widget=...) или через удержание иконки <b>Iqra</b>.</li>' +
        '<li><b>3. Живые системные виджеты ОС (WidgetKit / AppWidget)</b> — системное ограничение iOS и Android: браузерный PWA технически не может размещать нативные системные виджеты рабочего стола без нативного приложения.</li>' +
      '</ul>' +
    '</div>';

  return '<div class="wm-install-card" id="wm-install-card">' +
      '<div class="wm-ic-head">' +
        '<div class="wm-ic-title">Установка на экран телефона</div>' +
        badgeHtml +
      '</div>' +
      ctaBtnHtml +
      '<div class="wm-os-tabs" role="tablist" aria-label="Выбор устройства">' +
        '<button type="button" role="tab" aria-selected="' + (activeOs === 'android' ? 'true' : 'false') + '" class="wm-os-tab' + (activeOs === 'android' ? ' active' : '') + '" data-click=\'[["selectWidgetInstallOs","android"]]\'>Android</button>' +
        '<button type="button" role="tab" aria-selected="' + (activeOs === 'ios' ? 'true' : 'false') + '" class="wm-os-tab' + (activeOs === 'ios' ? ' active' : '') + '" data-click=\'[["selectWidgetInstallOs","ios"]]\'>iPhone / iPad</button>' +
        '<button type="button" role="tab" aria-selected="' + (activeOs === 'desktop' ? 'true' : 'false') + '" class="wm-os-tab' + (activeOs === 'desktop' ? ' active' : '') + '" data-click=\'[["selectWidgetInstallOs","desktop"]]\'>ПК / Mac</button>' +
      '</div>' +
      _buildOsInstallStepsHtml(activeOs, env.canNativePrompt) +
      honestNoteHtml +
    '</div>';
}

function refreshWidgetsInstallUI() {
  if (typeof document === 'undefined') return;
  var slot = document.getElementById('wm-install-slot');
  if (slot) slot.innerHTML = _buildInstallCardHtml();
  var pinCard = document.getElementById('sw-pin-card');
  if (pinCard) {
    var modeAttr = pinCard.getAttribute('data-widget-mode') || 'dhikr';
    pinCard.innerHTML = _buildStandalonePinCardInner(modeAttr);
  }
}

function selectWidgetInstallOs(os) {
  if (os !== 'ios' && os !== 'android' && os !== 'desktop') return;
  _selectedInstallOs = os;
  refreshWidgetsInstallUI();
}

function shareWidgetForPin(mode) {
  var safeMode = (mode === 'night' || mode === 'stats' || mode === 'ayah') ? mode : 'dhikr';
  var meta = STANDALONE_WIDGETS.find(function (w) { return w.id === safeMode; }) || STANDALONE_WIDGETS[0];
  var fullUrl = _resolveWidgetFullUrl(meta.url);
  if (typeof trackUmamiEvent === 'function') trackUmamiEvent('install_help_opened', { source: 'widget_pin', widget: safeMode });
  _standalonePinGuideOpen = true;
  refreshWidgetsInstallUI();

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    navigator.share({
      title: meta.shortTitle + ' · Iqra',
      text: 'Виджет «' + meta.shortTitle + '» — Iqra | Читай',
      url: fullUrl
    }).catch(function (err) {
      if (err && err.name === 'AbortError') return;
      if (typeof copyToClipboard === 'function') {
        copyToClipboard(fullUrl, 'Ссылка виджета скопирована — откройте в браузере и добавьте на экран');
      }
    });
    return true;
  }

  if (typeof copyToClipboard === 'function') {
    copyToClipboard(fullUrl, 'Ссылка виджета скопирована — добавьте страницу на главный экран');
  } else if (typeof showMarkToast === 'function') {
    showMarkToast('Откройте меню браузера → «Добавить на главный экран»');
  }
  return false;
}

async function installWidgetOrApp(mode) {
  var env = getInstallEnvironment();
  if (typeof trackUmamiEvent === 'function') trackUmamiEvent('install_help_opened', { source: 'install_cta', mode: mode || 'app', platform: env.platform });
  if (env.canNativePrompt && typeof window !== 'undefined' && window.IqraInstall && typeof window.IqraInstall.promptNative === 'function') {
    var res = await window.IqraInstall.promptNative();
    if (res && res.ok) return true;
  }
  if (typeof document !== 'undefined' && document.body && document.body.classList.contains('widget-mode')) {
    return shareWidgetForPin(mode || 'dhikr');
  }
  if (mode) {
    openStandaloneWidgetForInstall(mode, true);
    return false;
  }

  var targetOs = _selectedInstallOs || env.platform || 'ios';
  _selectedInstallOs = targetOs;
  refreshWidgetsInstallUI();

  var rootUrl = _resolveWidgetFullUrl('./');
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (targetOs === 'ios' || targetOs === 'android')) {
    try {
      await navigator.share({
        title: 'Iqra | Читай',
        text: 'Установить исламское приложение Iqra | Читай на главный экран',
        url: rootUrl
      });
      return false;
    } catch (e) {}
  }

  if (typeof document !== 'undefined') {
    var cardEl = document.getElementById('wm-install-card');
    if (cardEl && typeof cardEl.scrollIntoView === 'function') {
      try { cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    }
  }
  if (typeof showMarkToast === 'function') {
    showMarkToast(targetOs === 'ios'
      ? 'Нажмите «Поделиться» → «На экран Домой» в Safari'
      : 'Откройте меню браузера (⋮) → «Добавить на гл. экран»');
  }
  return false;
}

function openStandaloneWidgetForInstall(mode, showGuide) {
  _standalonePinGuideOpen = showGuide !== false;
  if (typeof closeModal === 'function') closeModal();
  renderStandaloneWidgetMode(mode);
}

function toggleStandalonePinGuide() {
  _standalonePinGuideOpen = !_standalonePinGuideOpen;
  refreshWidgetsInstallUI();
}

function _getEnabledWidgets() {
  var allIds = WIDGET_CATALOG.map(function (w) { return w.id; });
  if (!state || !state.settings || !state.settings.widgetPrefs || !Array.isArray(state.settings.widgetPrefs.enabled)) {
    return allIds;
  }
  return state.settings.widgetPrefs.enabled.filter(function (id) { return allIds.indexOf(id) !== -1; });
}

function _toggleWidgetPref(widgetId) {
  if (!state || !state.settings) return;
  if (!state.settings.widgetPrefs || typeof state.settings.widgetPrefs !== 'object') {
    state.settings.widgetPrefs = { enabled: WIDGET_CATALOG.map(function (w) { return w.id; }) };
  }
  var list = Array.isArray(state.settings.widgetPrefs.enabled) ? state.settings.widgetPrefs.enabled.slice() : [];
  var idx = list.indexOf(widgetId);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(widgetId);
  state.settings.widgetPrefs.enabled = list;
  if (typeof save === 'function') save();
  renderDashboardWidgets();
  openWidgetsModal();
}

function _widgetTapMiniTasbih(tasbihId) {
  var id = tasbihId || 'tawhid';
  var t = (typeof getById === 'function') ? (getById(id) || state.tasbihs[0]) : null;
  if (!t) return;
  t.current = (t.current || 0) + 1;
  if (t.current >= (t.target || 33)) {
    t.current = 0;
    t.cycles = (t.cycles || 0) + 1;
    if (typeof showMarkToast === 'function') showMarkToast('Цикл завершён');
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') IqraPlatform.safeVibrate([20, 40, 20]);
  } else {
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') IqraPlatform.safeVibrate(10);
  }
  if (typeof addToHistory === 'function') addToHistory(t.id, 1);
  if (typeof save === 'function') save();
  renderDashboardWidgets();
  if (typeof document !== 'undefined' && document.body && document.body.classList && document.body.classList.contains('widget-mode')) {
    renderStandaloneWidgetMode('dhikr');
  }
}

function _widgetToggleNightItem(idx) {
  if (!state || !state.settings) return;
  var today = (typeof todayKey === 'function') ? todayKey() : '';
  if (!state.settings.nightChecklist || state.settings.nightChecklist.date !== today) {
    state.settings.nightChecklist = { date: today, done: [] };
  }
  var list = Array.isArray(state.settings.nightChecklist.done) ? state.settings.nightChecklist.done.slice() : [];
  var pos = list.indexOf(idx);
  if (pos >= 0) list.splice(pos, 1);
  else list.push(idx);
  state.settings.nightChecklist.done = list;
  if (typeof save === 'function') save();
  renderDashboardWidgets();
  if (typeof document !== 'undefined' && document.body && document.body.classList && document.body.classList.contains('widget-mode')) {
    renderStandaloneWidgetMode('night');
  }
}

function _renderWidgetGoalRingHtml() {
  var goal = (state && state.settings) ? Math.max(0, Number(state.settings.dailyGoal || 100)) : 100;
  var today = (typeof todayKey === 'function') ? todayKey() : '';
  var todayEntry = (state && state.history && today) ? state.history[today] : null;
  var done = todayEntry ? Number(todayEntry.total || 0) : 0;
  var ratio = goal > 0 ? Math.min(1, done / goal) : 1;
  var dashTotal = 125.6;
  var dashOffset = (dashTotal * (1 - ratio)).toFixed(1);
  var pct = goal > 0 ? Math.min(100, Math.round(ratio * 100)) : 100;

  return '<div class="widget-card widget-goal" role="button" tabindex="0" data-click=\'[["switchTab","cal"]]\'>' +
    '<div class="wc-top">' +
      '<span class="wc-kicker">Дневная цель</span>' +
      '<span class="wc-badge">' + pct + '%</span>' +
    '</div>' +
    '<div class="wc-ring-row">' +
      '<svg class="widget-ring" viewBox="0 0 48 48" aria-hidden="true">' +
        '<circle class="wr-bg" cx="24" cy="24" r="20" fill="none" stroke-width="4"/>' +
        '<circle class="wr-fg" cx="24" cy="24" r="20" fill="none" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + dashTotal + '" stroke-dashoffset="' + dashOffset + '"/>' +
      '</svg>' +
      '<div class="wc-ring-nums">' +
        '<div class="wc-val">' + done + (goal > 0 ? (' / ' + goal) : '') + '</div>' +
        '<div class="wc-sub">зикров сегодня</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function _renderWidgetNightCheckHtml() {
  var list = (typeof NIGHT_ORDER !== 'undefined' && Array.isArray(NIGHT_ORDER)) ? NIGHT_ORDER : [];
  var cl = (state && state.settings && state.settings.nightChecklist && state.settings.nightChecklist.date === todayKey() && Array.isArray(state.settings.nightChecklist.done))
    ? state.settings.nightChecklist.done
    : [];
  var validTotal = list.length || 10;
  var done = Math.min(validTotal, cl.length);

  return '<button type="button" class="widget-card widget-night" data-click=\'[["goNightList"]]\'>' +
    '<div class="wc-top">' +
      '<span class="wc-kicker">Ночное чтение</span>' +
      '<svg class="ico ico-sm wc-ico"><use href="#i-moon"/></svg>' +
    '</div>' +
    '<div class="wc-val">' + done + ' из ' + validTotal + '</div>' +
    '<div class="wc-sub">' + (done >= validTotal ? 'Всё прочитано сегодня' : 'Суры, дуа и тасбих перед сном') + '</div>' +
  '</button>';
}

function _renderWidgetMiniTasbihHtml() {
  var t = (typeof getById === 'function') ? (getById('tawhid') || (state && state.tasbihs && state.tasbihs[0])) : null;
  if (!t) return '';
  var cur = t.current || 0;
  var target = t.target || 33;
  var shortTitle = t.transcription || 'Тасбих';
  if (shortTitle.length > 28) shortTitle = shortTitle.slice(0, 26) + '…';

  return '<div class="widget-card widget-tasbih" role="button" tabindex="0" data-click="' + escAttr(JSON.stringify([['openCounter', String(t.id)]])) + '">' +
    '<div class="wc-top">' +
      '<span class="wc-kicker">Быстрый тасбих</span>' +
      '<span class="wc-badge">' + cur + ' / ' + target + '</span>' +
    '</div>' +
    '<div class="wc-tasbih-ar ar-font" dir="rtl" lang="ar">' + esc(String(t.arabic || '').split(',')[0]) + '</div>' +
    '<div class="wc-tasbih-row">' +
      '<span class="wc-sub">' + esc(shortTitle) + '</span>' +
      '<button type="button" class="wc-tap-btn" data-click="' + escAttr(JSON.stringify(['@stop', ['_widgetTapMiniTasbih', String(t.id)]])) + '" aria-label="Прибавить 1 к быстрому тасбиху">+1</button>' +
    '</div>' +
  '</div>';
}

function _renderWidgetDailyDhikrHtml() {
  var q112 = (typeof getQuranById === 'function') ? getQuranById('q112') : null;
  var ar = q112 ? String(q112.arabic || '').split('\n')[0] : 'قُلْ هُوَ ٱللَّهُ أَحَدٌ';
  var title = q112 ? q112.title : 'Аль-Ихлас';
  var actionId = q112 ? q112.id : 'q1';

  return '<button type="button" class="widget-card widget-ayah" data-click="' + escAttr(JSON.stringify([['openQuran', String(actionId)]])) + '">' +
    '<div class="wc-top">' +
      '<span class="wc-kicker">Сура для размышления</span>' +
      '<svg class="ico ico-sm wc-ico"><use href="#i-book"/></svg>' +
    '</div>' +
    '<div class="wc-ayah-ar ar-font" dir="rtl" lang="ar">' + esc(ar) + '</div>' +
    '<div class="wc-sub">' + esc(title) + ' · открыть с тафсиром</div>' +
  '</button>';
}

function _renderStandaloneNightInteractiveHtml() {
  var list = (typeof NIGHT_ORDER !== 'undefined' && Array.isArray(NIGHT_ORDER)) ? NIGHT_ORDER : [];
  var today = (typeof todayKey === 'function') ? todayKey() : '';
  var done = (state && state.settings && state.settings.nightChecklist && state.settings.nightChecklist.date === today && Array.isArray(state.settings.nightChecklist.done))
    ? state.settings.nightChecklist.done
    : [];
  if (!list.length) return '';
  var rows = list.slice(0, 10).map(function (entry, idx) {
    var title = 'Пункт ' + (idx + 1);
    if (entry && typeof entry === 'object') {
      if (entry.title) title = entry.title;
      else if (typeof _resolveNightEntry === 'function') {
        var resolved = _resolveNightEntry(entry);
        if (resolved && resolved.title) title = resolved.title + (entry.times ? ' ×' + entry.times : '');
      } else if (entry.quranId && typeof getQuranById === 'function') {
        var q = getQuranById(entry.quranId);
        if (q && q.title) title = q.title + (entry.times ? ' ×' + entry.times : '');
      } else if (entry.duaId && typeof getDuaById === 'function') {
        var d = getDuaById(entry.duaId);
        if (d && d.title) title = d.title;
      } else if (entry.hadithId && typeof getHadithById === 'function') {
        var h = getHadithById(entry.hadithId);
        if (h && h.title) title = h.title;
      } else if (entry.nightTasbih || entry.id === 'fatima_tasbih') {
        title = 'Тасбих Фатимы (33/33/34)';
      }
    }
    var checked = done.indexOf(idx) !== -1;
    return '<button type="button" class="sw-night-item' + (checked ? ' is-done' : '') + '" data-click=\'[["_widgetToggleNightItem",' + idx + ']]\'>' +
      '<span class="sw-night-mark" aria-hidden="true">' + (checked ? '✓' : '') + '</span>' +
      '<span class="sw-night-title">' + esc(title) + '</span>' +
    '</button>';
  }).join('');
  return '<div class="sw-night-list" aria-label="Отметки ночного чтения">' + rows + '</div>';
}

function renderDashboardWidgets() {
  var slot = document.getElementById('dash-widgets-slot');
  if (!slot) return;
  var enabled = _getEnabledWidgets();
  if (!enabled.length) {
    slot.innerHTML =
      '<div class="widgets-head-bar">' +
        '<span class="whb-title">Виджеты</span>' +
        '<button type="button" class="whb-btn" data-click=\'[["openWidgetsModal"]]\'>Настроить и установить</button>' +
      '</div>';
    return;
  }

  var cards = enabled.map(function (id) {
    if (id === 'goal_ring') return _renderWidgetGoalRingHtml();
    if (id === 'night_check') return _renderWidgetNightCheckHtml();
    if (id === 'mini_tasbih') return _renderWidgetMiniTasbihHtml();
    if (id === 'daily_dhikr') return _renderWidgetDailyDhikrHtml();
    return '';
  }).filter(Boolean).join('');

  slot.innerHTML =
    '<div class="widgets-head-bar">' +
      '<span class="whb-title">Быстрые карточки</span>' +
      '<button type="button" class="whb-btn" data-click=\'[["openWidgetsModal"]]\'>Настроить и закрепить</button>' +
    '</div>' +
    '<div class="dash-widgets-grid">' + cards + '</div>';
}

function openWidgetsModal() {
  var modal = document.getElementById('modal-content');
  var bg = document.getElementById('modal-bg');
  if (!modal || !bg) return;
  if (typeof trackUmamiEvent === 'function') {
    trackUmamiEvent('install_help_opened', { source: 'widgets_modal', platform: getInstallEnvironment().platform });
  }

  var enabled = _getEnabledWidgets();
  var togglesHtml = WIDGET_CATALOG.map(function (w) {
    var checked = enabled.indexOf(w.id) !== -1;
    return '<div class="wm-toggle-row">' +
      '<div class="wm-toggle-txt">' +
        '<div class="wm-toggle-title">' + esc(w.title) + '</div>' +
        '<div class="wm-toggle-desc">' + esc(w.desc) + '</div>' +
      '</div>' +
      '<label class="toggle"><input type="checkbox" ' + (checked ? 'checked' : '') + ' data-change="' + escAttr(JSON.stringify([['_toggleWidgetPref', String(w.id)]])) + '"><span class="slider"></span></label>' +
    '</div>';
  }).join('');

  var standaloneHtml = STANDALONE_WIDGETS.map(function (sw) {
    var fullUrl = _resolveWidgetFullUrl(sw.url);
    var liveVal = _getWidgetLiveBadge(sw.id);
    return '<div class="wm-shortcut-card">' +
      '<div class="wm-sc-head">' +
        '<div class="wm-sc-title">' + esc(sw.title) + '</div>' +
        (liveVal ? '<span class="wm-sc-live">' + esc(liveVal) + '</span>' : '') +
      '</div>' +
      '<div class="wm-sc-desc">' + esc(sw.desc) + '</div>' +
      '<div class="wm-sc-actions">' +
        '<button type="button" class="btn secondary btn-inline wm-sc-pin-btn" data-click="' + escAttr(JSON.stringify([['openStandaloneWidgetForInstall', String(sw.id)]])) + '">Открыть и закрепить</button>' +
        '<button type="button" class="btn secondary btn-inline" data-click="' + escAttr(JSON.stringify([['copyToClipboard', String(fullUrl), 'Ссылка скопирована']])) + '">Копировать URL</button>' +
      '</div>' +
    '</div>';
  }).join('');

  modal.className = 'modal widgets-modal';
  modal.innerHTML =
    '<div class="sm-top">' +
      '<div class="sm-drag" aria-hidden="true"></div>' +
      '<button type="button" class="sm-close" aria-label="Закрыть" data-click=\'[["closeModal"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="wm-head">' +
      '<h2 class="wm-title">Карточки и ярлыки на экран «Домой»</h2>' +
      '<div class="wm-sub">Установите Iqra на главный экран телефона или закрепите отдельный ярлык быстрого запуска</div>' +
    '</div>' +
    '<div class="wm-scroll">' +
      '<div id="wm-install-slot">' + _buildInstallCardHtml() + '</div>' +
      '<div class="wm-sec-label">Отдельные быстрые ярлыки (на экран телефона)</div>' +
      '<div class="wm-shortcuts">' + standaloneHtml + '</div>' +
      '<div class="wm-sec-label wm-sec-gap">Карточки на главном экране в приложении</div>' +
      '<div class="wm-toggles">' + togglesHtml + '</div>' +
    '</div>' +
    '<div class="sm-actions">' +
      '<button type="button" class="btn secondary sm-close-btn" data-click=\'[["closeModal"]]\'>Готово</button>' +
    '</div>';

  bg.style.backgroundColor = '';
  bg.style.backdropFilter = '';
  bg.style.webkitBackdropFilter = '';
  bg.classList.add('active');
}

function exitStandaloneWidgetMode() {
  _standalonePinGuideOpen = false;
  document.body.classList.remove('widget-mode');
  if (typeof document !== 'undefined') document.title = 'Iqra | Читай';
  _setAppleAppTitle('Iqra');
  var host = document.getElementById('standalone-widget-host');
  if (host) host.remove();
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
  if (typeof goHome === 'function') goHome();
}

function _buildStandalonePinCardInner(safeMode) {
  var env = getInstallEnvironment();
  var meta = STANDALONE_WIDGETS.find(function (w) { return w.id === safeMode; }) || STANDALONE_WIDGETS[0];
  var fullUrl = _resolveWidgetFullUrl(meta.url);

  var osSteps = '';
  if (_standalonePinGuideOpen) {
    if (env.platform === 'ios') {
      osSteps = '<div class="sw-pin-guide" id="sw-pin-guide">' +
        '<b>Чтобы закрепить этот виджет на iPhone / iPad:</b><br>' +
        '1. ' + (env.isStandalone
          ? 'Нажмите кнопку <b>«Открыть в Safari»</b> или скопируйте ссылку и откройте её в браузере Safari.<br>'
          : 'Нажмите <b>«Поделиться»</b> <svg class="ico ico-sm wm-inline-ico"><use href="#i-upload"/></svg> в Safari.<br>') +
        '2. Выберите <b>«На экран Домой»</b> → <b>«Добавить»</b>.<br>' +
        'Иконка «' + esc(meta.shortTitle) + '» откроет сразу этот виджет.' +
      '</div>';
    } else if (env.platform === 'android') {
      osSteps = '<div class="sw-pin-guide" id="sw-pin-guide">' +
        '<b>Чтобы закрепить этот виджет на Android:</b><br>' +
        '1. ' + (env.isStandalone
          ? 'Скопируйте ссылку и откройте её в Chrome (вкладка браузера).<br>'
          : 'Нажмите меню браузера <b>«⋮»</b> → <b>«Добавить на гл. экран»</b>.<br>') +
        '2. Выберите <b>«Создать ярлык»</b> — на рабочем столе появится отдельная иконка «' + esc(meta.shortTitle) + '».' +
      '</div>';
    } else {
      osSteps = '<div class="sw-pin-guide" id="sw-pin-guide">' +
        '<b>Чтобы закрепить виджет на устройстве:</b><br>' +
        'Нажмите значок установки в адресной строке браузера или скопируйте прямую ссылку виджета.' +
      '</div>';
    }
  }

  if (env.isStandalone) {
    return '<div class="sw-pin-ready">Открыто в установленном режиме PWA</div>' +
      '<button type="button" class="btn sw-pin-btn" id="sw-pin-btn" data-click="' + escAttr(JSON.stringify([['shareWidgetForPin', String(safeMode)]])) + '">' +
        '<svg class="ico ico-sm"><use href="#i-share"/></svg>Закрепить отдельный ярлык через браузер' +
      '</button>' +
      '<a class="btn secondary sw-browser-btn" href="' + escAttr(fullUrl) + '" target="_blank" rel="noopener noreferrer">Открыть в Safari / браузере</a>' +
      osSteps +
      '<button type="button" class="btn secondary sw-copy-btn" data-click="' + escAttr(JSON.stringify([['copyToClipboard', String(fullUrl), 'Ссылка на виджет скопирована']])) + '">Копировать ссылку виджета</button>';
  }

  var btnLabel = env.canNativePrompt
    ? 'Добавить на экран «Домой»'
    : 'Закрепить этот виджет на экран «Домой»';

  return '<button type="button" class="btn sw-pin-btn" id="sw-pin-btn" data-click="' +
      escAttr(JSON.stringify([env.canNativePrompt ? ['installWidgetOrApp', String(safeMode)] : ['toggleStandalonePinGuide']])) + '">' +
      '<svg class="ico ico-sm"><use href="#i-download"/></svg>' + btnLabel +
    '</button>' +
    osSteps +
    '<div class="sw-pin-row">' +
      '<button type="button" class="btn secondary sw-copy-btn" data-click="' + escAttr(JSON.stringify([['shareWidgetForPin', String(safeMode)]])) + '">Поделиться (На экран)</button>' +
      '<button type="button" class="btn secondary sw-copy-btn" data-click="' + escAttr(JSON.stringify([['copyToClipboard', String(fullUrl), 'Ссылка на виджет скопирована']])) + '">Копировать ссылку</button>' +
    '</div>';
}

function renderStandaloneWidgetMode(mode) {
  var safeMode = (mode === 'night' || mode === 'stats' || mode === 'ayah') ? mode : 'dhikr';
  document.body.classList.add('widget-mode');
  var splash = document.getElementById('splash-screen');
  if (splash && splash.parentNode) splash.parentNode.removeChild(splash);

  var meta = STANDALONE_WIDGETS.find(function (w) { return w.id === safeMode; }) || STANDALONE_WIDGETS[0];
  if (typeof trackScreenView === 'function') {
    trackScreenView('widget-mode', 'Виджет · ' + meta.shortTitle);
  }
  try {
    if (typeof document !== 'undefined') document.title = meta.shortTitle + ' · Iqra';
    _setAppleAppTitle(meta.shortTitle);
    if (typeof history !== 'undefined' && typeof history.replaceState === 'function' && typeof location !== 'undefined') {
      var nextSearch = '?widget=' + safeMode + '&autostart=1';
      if (location.search !== nextSearch) {
        history.replaceState(null, '', location.pathname + nextSearch);
      }
    }
  } catch (e) {}

  var host = document.getElementById('standalone-widget-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'standalone-widget-host';
    host.className = 'standalone-widget-host';
    document.body.appendChild(host);
  }

  var cardHtml = '';
  if (safeMode === 'night') {
    cardHtml = _renderWidgetNightCheckHtml() +
      _renderStandaloneNightInteractiveHtml() +
      '<button type="button" class="btn" data-click=\'[["exitStandaloneWidgetMode"],["goNightList"]]\'>Открыть ночное чтение</button>';
  } else if (safeMode === 'stats') {
    var activeDays = state && state.history ? Object.keys(state.history).filter(function (k) { return state.history[k] && Number(state.history[k].total || 0) > 0; }).length : 0;
    cardHtml = _renderWidgetGoalRingHtml() +
      '<div class="sw-stat-line">Дней с практикой: <b>' + activeDays + '</b></div>' +
      '<button type="button" class="btn" data-click=\'[["exitStandaloneWidgetMode"],["switchTab","cal"]]\'>Открыть статистику</button>';
  } else if (safeMode === 'ayah') {
    cardHtml = _renderWidgetDailyDhikrHtml() +
      '<button type="button" class="btn" data-click=\'[["exitStandaloneWidgetMode"],["openQuran","q112"]]\'>Открыть суру с тафсиром</button>';
  } else {
    cardHtml = _renderWidgetMiniTasbihHtml() +
      '<button type="button" class="btn secondary" data-click=\'[["exitStandaloneWidgetMode"],["openCounter","tawhid"]]\'>Открыть полный счётчик</button>';
  }

  var switcherHtml = '<div class="sw-switcher" role="tablist" aria-label="Выбор виджета">' +
    STANDALONE_WIDGETS.map(function (w) {
      var isSel = w.id === safeMode;
      return '<button type="button" role="tab" aria-selected="' + (isSel ? 'true' : 'false') + '" class="sw-switch-chip' + (isSel ? ' active' : '') + '" data-click="' + escAttr(JSON.stringify([['renderStandaloneWidgetMode', String(w.id)]])) + '">' + esc(w.shortTitle) + '</button>';
    }).join('') +
  '</div>';

  host.innerHTML =
    '<div class="sw-shell">' +
      '<div class="sw-brand">Iqra · Виджет «' + esc(meta.shortTitle) + '»</div>' +
      switcherHtml +
      cardHtml +
      '<div class="sw-pin-card" id="sw-pin-card" data-widget-mode="' + escAttr(safeMode) + '">' +
        _buildStandalonePinCardInner(safeMode) +
      '</div>' +
      '<button type="button" class="btn secondary sw-home-btn" data-click=\'[["exitStandaloneWidgetMode"]]\'>Вернуться в полное приложение</button>' +
    '</div>';
}

window.renderDashboardWidgets = renderDashboardWidgets;
window.openWidgetsModal = openWidgetsModal;
window.renderStandaloneWidgetMode = renderStandaloneWidgetMode;
window.exitStandaloneWidgetMode = exitStandaloneWidgetMode;
window.refreshWidgetsInstallUI = refreshWidgetsInstallUI;
window.selectWidgetInstallOs = selectWidgetInstallOs;
window.installWidgetOrApp = installWidgetOrApp;
window.shareWidgetForPin = shareWidgetForPin;
window.openStandaloneWidgetForInstall = openStandaloneWidgetForInstall;
window.toggleStandalonePinGuide = toggleStandalonePinGuide;
window.getInstallEnvironment = getInstallEnvironment;
window._toggleWidgetPref = _toggleWidgetPref;
window._widgetTapMiniTasbih = _widgetTapMiniTasbih;
window._widgetToggleNightItem = _widgetToggleNightItem;
