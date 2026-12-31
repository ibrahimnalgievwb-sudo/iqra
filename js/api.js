"use strict";

/* API.JS */
/* BASE_URL */
function getIqraBaseUrl() {
  try {
    var rawUri = (typeof document !== 'undefined' && document.baseURI) ? document.baseURI : (typeof location !== 'undefined' ? location.href : '');
    if (rawUri) {
      var u = new URL(rawUri);
      if (!u.pathname.endsWith('/') && !/\.[a-zA-Z0-9]+$/.test(u.pathname)) {
        u.pathname += '/';
        return u.href;
      }
      return new URL('./', u.href).href;
    }
  } catch (e) {}
  return './';
}

function iqraResolveUrl(relPath) {
  var raw = String(relPath == null ? './' : relPath);
  if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
  var clean = raw.replace(/^\/+/, './');
  var base = getIqraBaseUrl();
  try {
    if (base && base !== './') {
      return new URL(clean, base).href;
    }
  } catch (e) {}
  return clean;
}

var BASE_URL = getIqraBaseUrl();
window.IQRA_BASE_URL = BASE_URL;
window.getIqraBaseUrl = getIqraBaseUrl;
window.iqraResolveUrl = iqraResolveUrl;

var IQRA_SCREEN_MAP = {
  'screen-dashboard': { screen: 'home', path: '/screen/home', title: 'Iqra · Главная' },
  'screen-quran': { screen: 'quran', path: '/screen/quran', title: 'Iqra · Коран' },
  'screen-quran-detail': { screen: 'quran-detail', path: '/screen/quran-detail', title: 'Iqra · Сура' },
  'screen-path': { screen: 'path', path: '/screen/path', title: 'Iqra · Путь (Умная книга)' },
  'screen-library': { screen: 'library', path: '/screen/library', title: 'Iqra · Библиотека' },
  'screen-tasbih': { screen: 'tasbih', path: '/screen/tasbih', title: 'Iqra · Тасбих' },
  'screen-counter': { screen: 'tasbih-counter', path: '/screen/tasbih-counter', title: 'Iqra · Счётчик зикра' },
  'screen-night': { screen: 'night', path: '/screen/night', title: 'Iqra · Ночное чтение' },
  'screen-night-detail': { screen: 'night-detail', path: '/screen/night-detail', title: 'Iqra · Ночной текст' },
  'screen-cal': { screen: 'progress', path: '/screen/progress', title: 'Iqra · Прогресс' },
  'screen-settings': { screen: 'settings', path: '/screen/settings', title: 'Iqra · Настройки' },
  'screen-dua': { screen: 'dua', path: '/screen/dua', title: 'Iqra · Дуа' },
  'screen-dua-detail': { screen: 'dua-detail', path: '/screen/dua-detail', title: 'Iqra · Дуа подробно' },
  'screen-hadith': { screen: 'hadith', path: '/screen/hadith', title: 'Iqra · Хадисы' },
  'screen-hadith-detail': { screen: 'hadith-detail', path: '/screen/hadith-detail', title: 'Iqra · Хадис подробно' },
  'screen-form': { screen: 'tasbih-form', path: '/screen/tasbih-form', title: 'Iqra · Новый тасбих' },
  'read-mode': { screen: 'read', path: '/screen/read', title: 'Iqra · Режим чтения' },
  'memorize-mode': { screen: 'memorize', path: '/screen/memorize', title: 'Iqra · Заучивание' },
  'search-overlay': { screen: 'search', path: '/screen/search', title: 'Iqra · Поиск' },
  'widget-mode': { screen: 'widget', path: '/screen/widget', title: 'Iqra · Виджет' },
  'onboarding': { screen: 'onboarding', path: '/screen/onboarding', title: 'Iqra · Знакомство' }
};

var _umamiQueue = [];
var _UMAMI_QUEUE_MAX = 50;
var _lastScreenTrack = { path: '', ts: 0 };
var _BLOCKED_ANALYTICS_KEYS = /^(query|rawq|note|notes|cloudcode|backup|diary|arabic|text|transcription|translation|email|phone|name|token|password|secret)$/i;

function _isAnalyticsAllowed() {
  try {
    if (typeof navigator !== 'undefined' && navigator.doNotTrack === '1') return false;
    if (typeof window !== 'undefined' && window.doNotTrack === '1') return false;
    if (typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.isAnalyticsExcluded === 'function' && IqraDevAccess.isAnalyticsExcluded()) return false;
    if (typeof state !== 'undefined' && state && state.settings && state.settings.analytics === false) return false;
    return true;
  } catch (e) {
    return false;
  }
}

function _sanitizeAnalyticsData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  var out = {};
  var keys = Object.keys(data);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (_BLOCKED_ANALYTICS_KEYS.test(String(k))) continue;
    var val = data[k];
    if (val === undefined || val === null) continue;
    if (typeof val === 'string') out[k] = val.slice(0, 120);
    else if (typeof val === 'number' && isFinite(val)) out[k] = val;
    else if (typeof val === 'boolean') out[k] = val;
  }
  return out;
}

function _getAnalyticsRuntimeMeta() {
  var ver = (typeof window !== 'undefined' && window.IQRA_VERSION) ? String(window.IQRA_VERSION).slice(0, 40) : 'v543';
  var standalone = false;
  try {
    if (typeof navigator !== 'undefined' && navigator.standalone === true) standalone = true;
    else if (typeof window !== 'undefined' && window.matchMedia &&
      (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches)) {
      standalone = true;
    }
  } catch (e) {}
  return {
    appVersion: ver,
    launchMode: standalone ? 'standalone' : 'browser'
  };
}

function _dispatchUmamiEntry(entry) {
  if (!entry || !_isAnalyticsAllowed()) return false;
  if (typeof window === 'undefined' || !window.umami || typeof window.umami.track !== 'function') return false;
  var meta = _getAnalyticsRuntimeMeta();
  try {
    if (entry.type === 'pageview') {
      window.umami.track(function (props) {
        var base = (props && typeof props === 'object') ? props : {};
        return Object.assign({}, base, {
          url: entry.url,
          title: entry.title
        });
      });
      return true;
    }
    if (entry.type === 'event') {
      var payload = Object.assign({}, entry.data || {}, meta);
      window.umami.track(entry.name, payload);
      return true;
    }
  } catch (e) {}
  return false;
}

function _enqueueOrDispatchUmami(entry) {
  if (!_isAnalyticsAllowed()) return false;
  if (_dispatchUmamiEntry(entry)) return true;
  if (_umamiQueue.length >= _UMAMI_QUEUE_MAX) _umamiQueue.shift();
  _umamiQueue.push(entry);
  return false;
}

function __iqraFlushAnalytics() {
  try {
    if (!_isAnalyticsAllowed()) {
      _umamiQueue.length = 0;
      return 0;
    }
    if (typeof window === 'undefined' || !window.umami || typeof window.umami.track !== 'function') return 0;
    var pending = _umamiQueue.splice(0, _umamiQueue.length);
    var sent = 0;
    for (var i = 0; i < pending.length; i++) {
      if (_dispatchUmamiEntry(pending[i])) sent++;
    }
    return sent;
  } catch (e) {
    return 0;
  }
}

function trackScreenView(screenId, customTitle) {
  try {
    if (!_isAnalyticsAllowed()) return;
    var rawId = String(screenId || 'screen-dashboard').trim();
    var mapped = Object.prototype.hasOwnProperty.call(IQRA_SCREEN_MAP, rawId)
      ? IQRA_SCREEN_MAP[rawId]
      : {
          screen: rawId.replace(/^screen-/, '') || 'home',
          path: '/screen/' + (rawId.replace(/^screen-/, '').replace(/[^a-zA-Z0-9_-]/g, '') || 'home'),
          title: 'Iqra'
        };
    var now = Date.now();
    if (_lastScreenTrack.path === mapped.path && (now - _lastScreenTrack.ts) < 500) return;
    _lastScreenTrack = { path: mapped.path, ts: now };
    var finalTitle = customTitle ? String(customTitle).slice(0, 120) : mapped.title;
    var meta = _getAnalyticsRuntimeMeta();
    _enqueueOrDispatchUmami({ type: 'pageview', url: mapped.path, title: finalTitle });
    _enqueueOrDispatchUmami({
      type: 'event',
      name: 'screen_view',
      data: Object.assign({ screen: mapped.screen, path: mapped.path }, meta)
    });
  } catch (e) {}
}

function trackUmamiEvent(name, data) {
  try {
    if (!_isAnalyticsAllowed()) return;
    var safeName = String(name || '').trim().slice(0, 100);
    if (!safeName) return;
    var safeData = Object.assign(_sanitizeAnalyticsData(data), _getAnalyticsRuntimeMeta());
    _enqueueOrDispatchUmami({ type: 'event', name: safeName, data: safeData });
  } catch (e) {}
}

function trackEvent(name, title) {
  try {
    if (!_isAnalyticsAllowed()) return;
    var safeName = String(name).slice(0, 100);
    var safePayload = Object.assign({ title: String(title || name).slice(0, 200) }, _getAnalyticsRuntimeMeta());
    _enqueueOrDispatchUmami({ type: 'event', name: safeName, data: safePayload });
  } catch (e) {}
}

if (typeof window !== 'undefined') {
  window.IQRA_SCREEN_MAP = IQRA_SCREEN_MAP;
  window.trackScreenView = trackScreenView;
  window.trackUmamiEvent = trackUmamiEvent;
  window.trackEvent = trackEvent;
  window.__iqraFlushAnalytics = __iqraFlushAnalytics;
}

var DEFAULT_TASBIHS = [];
var PRESETS = [];
var TAWHID_TASBIH = null;
var ISTIGHFAR_TASBIH = null;
var DEFAULT_DUAS = [];
var DEFAULT_HADITHS = [];
var DEFAULT_QURAN = [];
var ALL_TAGS = [];
var BISMILLAH = null;
var NIGHT_ORDER = [];
var TAJWEED_TAG_MAP = {};
var TAJWEED_RULE_NAMES = {};
var TAJWEED_RULE_COLORS = {};
var DEFAULT_TAFSIRS = [];
var DEFAULT_BIOGRAPHIES = [];
var GRAPH_EDGES = [];
var GRAPH_THEMES = [];
var GRAPH_SCHOLARS = [];

var _UNSAFE_JSON_KEYS = { '__proto__': true, 'constructor': true, 'prototype': true };

function _stripUnsafeJsonKeys(val, depth) {
  if (val === null || typeof val !== 'object') return val;
  if ((depth || 0) > 40) return undefined;
  if (Array.isArray(val)) {
    return val.map(function (item) { return _stripUnsafeJsonKeys(item, (depth || 0) + 1); });
  }
  var clean = {};
  var keys = Object.keys(val);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (Object.prototype.hasOwnProperty.call(_UNSAFE_JSON_KEYS, k)) continue;
    clean[k] = _stripUnsafeJsonKeys(val[k], (depth || 0) + 1);
  }
  return clean;
}

function safeJsonParseGuarded(text) {
  var parsed = JSON.parse(text);
  return _stripUnsafeJsonKeys(parsed, 0);
}

window.IqraJsonGuard = {
  sanitize: _stripUnsafeJsonKeys,
  parse: safeJsonParseGuarded
};

// Безопасная загрузка JSON, чтобы ошибка в одном файле не ломала всё приложение
async function safeFetchJSON(url, fallback) {
  if (fallback === undefined) fallback = {};
  try {
    var res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var text = await res.text();
    if (!text) return fallback;
    return safeJsonParseGuarded(text);
  } catch (e) {
    console.warn('[API] Ошибка загрузки/парсинга ' + url + ':', e.message);
    return fallback;
  }
}

async function loadAllData() {
  var results = await Promise.all([
    safeFetchJSON(iqraResolveUrl('./data/tasbihs.json'), { defaults: [], presets: [] }),
    safeFetchJSON(iqraResolveUrl('./data/duas.json'), { duas: [] }),
    safeFetchJSON(iqraResolveUrl('./data/hadiths.json'), { hadiths: [] }),
    safeFetchJSON(iqraResolveUrl('./data/quran.json'), { quran: [] }),
    safeFetchJSON(iqraResolveUrl('./data/knowledge-base.json'), {}),
    safeFetchJSON(iqraResolveUrl('./data/tafsirs.json'), { tafsirs: [] }),
    safeFetchJSON(iqraResolveUrl('./data/tafsirs_fatiha.json'), { tafsirs: [], biographies: [] }),
    safeFetchJSON(iqraResolveUrl('./data/graph/edges.json'), []),
    safeFetchJSON(iqraResolveUrl('./data/graph/themes.json'), []),
    safeFetchJSON(iqraResolveUrl('./data/graph/scholars.json'), { scholars: [] })
  ]);

  var tasbihsData = results[0];
  var duasData = results[1];
  var hadithsData = results[2];
  var quranData = results[3];
  var knowledgeData = results[4];
  var tafsirsData = results[5];
  var fatihaData = results[6];
  var edgesData = results[7];
  var themesData = results[8];
  var scholarsData = results[9];

  DEFAULT_TASBIHS = tasbihsData.defaults || [];
  PRESETS = tasbihsData.presets || [];
  TAWHID_TASBIH = DEFAULT_TASBIHS.find(function (t) { return t.id === 'tawhid'; }) || DEFAULT_TASBIHS[0] || null;
  ISTIGHFAR_TASBIH = DEFAULT_TASBIHS.find(function (t) { return t.id === 'istighfar'; }) || DEFAULT_TASBIHS[1] || null;
  DEFAULT_DUAS = duasData.duas || [];
  DEFAULT_HADITHS = hadithsData.hadiths || [];
  DEFAULT_QURAN = quranData.quran || [];
  ALL_TAGS = knowledgeData.allTags || [];
  BISMILLAH = knowledgeData.bismillah || null;
  NIGHT_ORDER = knowledgeData.nightOrder || [];
  TAJWEED_TAG_MAP = knowledgeData.tajweedTagMap || {};
  TAJWEED_RULE_NAMES = knowledgeData.tajweedRuleNames || {};
  TAJWEED_RULE_COLORS = knowledgeData.tajweedRuleColors || {};

  // Объединение тафсиров
  var baseTafsirs = tafsirsData.tafsirs || [];
  var fatihaTafsirs = fatihaData.tafsirs || [];
  var fatihaByKey = {};
  fatihaTafsirs.forEach(function (t) {
    if (t && t.surah != null && t.ayah != null) {
      fatihaByKey[t.surah + ':' + t.ayah] = t;
    }
  });
  var mergedTafsirs = baseTafsirs.map(function (t) {
    var key = (t.surah != null && t.ayah != null) ? (t.surah + ':' + t.ayah) : null;
    if (key && fatihaByKey[key]) return fatihaByKey[key];
    return t;
  });
  fatihaTafsirs.forEach(function (t) {
    if (!t || t.surah == null || t.ayah == null) return;
    var key = t.surah + ':' + t.ayah;
    var exists = mergedTafsirs.some(function (x) { return x.surah != null && x.ayah != null && (x.surah + ':' + x.ayah) === key; });
    if (!exists) mergedTafsirs.push(t);
  });
  DEFAULT_TAFSIRS = mergedTafsirs;
  var baseBios = fatihaData.biographies || [];
  GRAPH_EDGES = Array.isArray(edgesData) ? edgesData : (edgesData && edgesData.edges) || [];
  GRAPH_THEMES = Array.isArray(themesData) ? themesData : (themesData && themesData.themes) || [];
  GRAPH_SCHOLARS = Array.isArray(scholarsData) ? scholarsData : (scholarsData && scholarsData.scholars) || [];

  DEFAULT_BIOGRAPHIES = (typeof IqraScholars !== 'undefined' && typeof IqraScholars.mergeBiographies === 'function')
    ? IqraScholars.mergeBiographies(baseBios, GRAPH_SCHOLARS)
    : baseBios;

  window.DEFAULT_QURAN = DEFAULT_QURAN;
  window.DEFAULT_DUAS = DEFAULT_DUAS;
  window.DEFAULT_HADITHS = DEFAULT_HADITHS;
  window.DEFAULT_TASBIHS = DEFAULT_TASBIHS;
  window.DEFAULT_TAFSIRS = DEFAULT_TAFSIRS;
  window.DEFAULT_BIOGRAPHIES = DEFAULT_BIOGRAPHIES;
  window.GRAPH_EDGES = GRAPH_EDGES;
  window.GRAPH_THEMES = GRAPH_THEMES;
  window.GRAPH_SCHOLARS = GRAPH_SCHOLARS;

  return {
    tasbihs: DEFAULT_TASBIHS, presets: PRESETS, duas: DEFAULT_DUAS, hadiths: DEFAULT_HADITHS, quran: DEFAULT_QURAN,
    allTags: ALL_TAGS, bismillah: BISMILLAH, nightOrder: NIGHT_ORDER, tajweedTagMap: TAJWEED_TAG_MAP,
    tajweedRuleNames: TAJWEED_RULE_NAMES, tajweedRuleColors: TAJWEED_RULE_COLORS,
    tafsirs: DEFAULT_TAFSIRS, biographies: DEFAULT_BIOGRAPHIES,
    edges: GRAPH_EDGES, themes: GRAPH_THEMES, scholars: GRAPH_SCHOLARS
  };
}

function getTafsirForAyah(surah, ayah) {
  if (!Array.isArray(DEFAULT_TAFSIRS)) return null;
  return DEFAULT_TAFSIRS.find(function (t) {
    return t && t.surah === surah && t.ayah === ayah;
  }) || null;
}

function getBiographyById(id) {
  if (typeof IqraScholars !== 'undefined' && typeof IqraScholars.getScholarById === 'function') {
    return IqraScholars.getScholarById(id, DEFAULT_BIOGRAPHIES, GRAPH_SCHOLARS);
  }
  if (!Array.isArray(DEFAULT_BIOGRAPHIES)) return null;
  return DEFAULT_BIOGRAPHIES.find(function (b) { return b && b.id === id; }) || null;
}

/* ---------- OFFLINE TAJWEED (статические чанки в RAM без localStorage) ---------- */
var TAJWEED_MANIFEST_URL = './data/tajweed/manifest.json';
var _tajweedManifestPromise = null;
var _tajweedChunkCache = {};
var _tajweedSurahCache = {};

function _isValidTajweedText(text) {
  /* Аят без правил (63 аята) тоже валиден: иначе он окрашивался бы иначе, чем соседние. */
  return typeof text === 'string' && text.trim().length > 0;
}

function _loadTajweedManifest() {
  if (!_tajweedManifestPromise) {
    _tajweedManifestPromise = safeFetchJSON(iqraResolveUrl(TAJWEED_MANIFEST_URL), null);
  }
  return _tajweedManifestPromise;
}

async function fetchTajweedSurah(surahNumber) {
  var sKey = String(parseInt(surahNumber, 10));
  if (!sKey || sKey === 'NaN') return null;
  if (_tajweedSurahCache[sKey]) return _tajweedSurahCache[sKey];

  var manifest = await _loadTajweedManifest();
  var chunkFile = manifest && manifest.chunks ? manifest.chunks[sKey] : null;
  if (!chunkFile) return null;

  if (!_tajweedChunkCache[chunkFile]) {
    _tajweedChunkCache[chunkFile] = safeFetchJSON(iqraResolveUrl('./data/tajweed/' + chunkFile), null);
  }
  var chunkData = await _tajweedChunkCache[chunkFile];
  if (!chunkData || !chunkData.surahs) return null;

  var surahMap = chunkData.surahs[sKey] || null;
  if (surahMap) {
    _tajweedSurahCache[sKey] = surahMap;
  }
  return surahMap;
}

async function fetchTajweedText(verseKey) {
  var parts = String(verseKey || '').split(':');
  if (parts.length !== 2) return null;
  var sNum = parseInt(parts[0], 10);
  var aKey = String(parseInt(parts[1], 10));
  if (!Number.isFinite(sNum) || aKey === 'NaN') return null;
  var map = await fetchTajweedSurah(sNum);
  return (map && map[aKey]) ? map[aKey] : null;
}

/* ---------- W3C CSS CUSTOM HIGHLIGHT API (непрерывное арабское письмо без разрыва <span>) ---------- */
var _tajweedHighlightSpecs = [];
var _tajweedMediaQueryBound = false;
var _tajweedRafId = 0;

function _supportsCssHighlights() {
  return (
    typeof CSS !== 'undefined' &&
    !!CSS.highlights &&
    typeof Highlight === 'function' &&
    typeof document !== 'undefined' &&
    typeof document.createTextNode === 'function' &&
    typeof document.createRange === 'function'
  );
}

function _getActiveTajweedThemeGroup() {
  if (typeof document === 'undefined' || !document.documentElement) return 'light';
  var attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark' || attr === 'emerald') return 'dark';
  if (attr === 'light') return 'light';
  try {
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch (e) {}
  return 'light';
}

function _bindSystemThemeHighlightSync() {
  if (_tajweedMediaQueryBound || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  _tajweedMediaQueryBound = true;
  try {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', function () { refreshTajweedHighlightsTheme(); });
    }
  } catch (e) {}
}

function _rebuildTajweedCssHighlights() {
  if (!_supportsCssHighlights()) return;
  var alive = [];
  var buckets = {};
  var themeGroup = _getActiveTajweedThemeGroup();

  for (var i = 0; i < _tajweedHighlightSpecs.length; i++) {
    var spec = _tajweedHighlightSpecs[i];
    if (!spec || !spec.el || !spec.textNode) continue;
    if (spec.el.isConnected === false) continue;
    alive.push(spec);
    for (var j = 0; j < spec.ranges.length; j++) {
      var rg = spec.ranges[j];
      var key = 'tajweed-' + themeGroup + '-' + rg.rule;
      if (!buckets[key]) buckets[key] = new Highlight();
      buckets[key].add(rg.range);
    }
  }
  _tajweedHighlightSpecs = alive;

  var keysToDelete = [];
  if (typeof CSS.highlights.forEach === 'function') {
    CSS.highlights.forEach(function (_, k) {
      if (typeof k === 'string' && k.indexOf('tajweed-') === 0) keysToDelete.push(k);
    });
  }
  for (var d = 0; d < keysToDelete.length; d++) {
    CSS.highlights.delete(keysToDelete[d]);
  }
  var nextKeys = Object.keys(buckets);
  for (var n = 0; n < nextKeys.length; n++) {
    CSS.highlights.set(nextKeys[n], buckets[nextKeys[n]]);
  }
}

function rebuildTajweedHighlights(opts) {
  if (!_supportsCssHighlights()) return;
  _rebuildTajweedCssHighlights();
  if (opts && opts.flushPaint && _tajweedHighlightSpecs.length && typeof requestAnimationFrame === 'function') {
    if (_tajweedRafId && typeof cancelAnimationFrame === 'function') {
      try { cancelAnimationFrame(_tajweedRafId); } catch (e) {}
    }
    _tajweedRafId = requestAnimationFrame(function () {
      _tajweedRafId = 0;
      _rebuildTajweedCssHighlights();
    });
  }
}

function clearTajweedHighlights(rootEl) {
  if (!_tajweedHighlightSpecs.length) return;
  if (!rootEl) {
    _tajweedHighlightSpecs = [];
  } else {
    _tajweedHighlightSpecs = _tajweedHighlightSpecs.filter(function (spec) {
      if (!spec || !spec.el) return false;
      if (spec.el === rootEl) return false;
      if (typeof rootEl.contains === 'function' && rootEl.contains(spec.el)) return false;
      return spec.el.isConnected !== false;
    });
  }
  _rebuildTajweedCssHighlights();
}

function refreshTajweedHighlightsTheme() {
  if (!_supportsCssHighlights() || !_tajweedHighlightSpecs.length) return;
  rebuildTajweedHighlights({ flushPaint: true });
}

function _registerElementTajweedRanges(el, textNode, plainRanges, opts) {
  _bindSystemThemeHighlightSync();
  var textLen = textNode && textNode.data ? textNode.data.length : 0;
  var built = [];
  for (var i = 0; i < plainRanges.length; i++) {
    var rInfo = plainRanges[i];
    if (!rInfo || !rInfo.rule) continue;
    var s = Math.max(0, Math.min(textLen, rInfo.start));
    var e = Math.max(s, Math.min(textLen, rInfo.end));
    if (e <= s) continue;
    try {
      var rng = document.createRange();
      rng.setStart(textNode, s);
      rng.setEnd(textNode, e);
      built.push({ rule: rInfo.rule, range: rng });
    } catch (err) {}
  }
  _tajweedHighlightSpecs = _tajweedHighlightSpecs.filter(function (spec) {
    return spec && spec.el !== el && spec.el.isConnected !== false;
  });
  if (built.length) {
    _tajweedHighlightSpecs.push({ el: el, textNode: textNode, ranges: built });
  }
  if (!(opts && opts.deferRebuild)) {
    _rebuildTajweedCssHighlights();
  }
}

function _apiEsc(s) {
  if (typeof esc === 'function') return esc(s);
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function _buildTajweedRulesHtml(rulesFound, rNames, escFn) {
  if (!rulesFound || rulesFound.size === 0) return '';
  var fn = escFn || _apiEsc;
  var items = Array.from(rulesFound).map(function (rule) {
    return '<span class="rule-item"><i class="tajweed-' + fn(rule) + '"></i>' + fn(rNames[rule] || rule) + '</span>';
  }).join('');
  return '<div class="ayah-tajweed-rules">' + items + '</div>';
}

function _classifyMaddaO(str, afterIdx, innerTxt) {
  var t = str.slice(afterIdx, afterIdx + 24).replace(/\[[a-zA-Z](?::\d+)?\[|\]/g, '').replace(/^[\u064B-\u065F\u0670]+/, '');
  if (/^[\u0627\u0649\u0648]\u06DF/.test(t)) return 'madda_munfasil';
  if (/^\s/.test(t)) return 'madda_munfasil';
  if (innerTxt && innerTxt.indexOf('\u0640\u0670') !== -1 && /^(\u0623|\u0625|\u0622|\u0624|\u0640\u0654)/.test(t)) return 'madda_munfasil';
  return 'madda_obligatory';
}
function _findTagClose(str, fromIdx) {
  for (var k = fromIdx; k < str.length; k++) if (str[k] === ']') return k;
  return str.length;
}
function _usesFlatHighlightFont() {
  return true;
}
function _isUthmanicFont() {
  return typeof document !== 'undefined' && document.documentElement && document.documentElement.getAttribute('data-ar-font') === 'uthmanic';
}
/* Преобразование канонического Tanzil text_uthmani в кодировку KFGQPC UthmanicHafs v18 (ТОЛЬКО для отображения) */
function toKfgqpcHafsDisplay(s) {
  if (!s) return s;
  return String(s)
    .replace(/\u064E\u0670/g, '\u0670')
    .replace(/\u0649(?=\u0653)/g, '\u064A')
    .replace(/\u064B\u06E2/g, '\u064E\u06E2')
    .replace(/\u064C\u06E2/g, '\u064F\u06E2')
    .replace(/\u064D(\u06E2|\u06ED)/g, '\u0650$1')
    .replace(/\u0652/g, '\u06E1')
    .replace(/\u06DF/g, '\u0652')
    .replace(/\u06E3/g, '\u06DC')
    .replace(/\u06EB/g, '\u06EC')
    .replace(/ ([\u06D6-\u06DB])/g, '\u00A0\u00A0$1');
}
function formatArDisplay(s) { return _isUthmanicFont() ? toKfgqpcHafsDisplay(s) : s; }

var _TJ_LEAD_HARAKAH_CODES = { n: 1, p: 1, o: 1, m: 1, a: 1, u: 1, c: 1, w: 1, f: 1 };
var _TJ_LEAD_HARAKAH_RE = /^[\u064E\u064F\u0650\u0651]+/;

function _splitTajweedLeadingPrefix(rawSlice, code, useQpc) {
  if (!rawSlice || !code) return { prefix: '', body: rawSlice || '' };
  // 1) Over-wide shay'in tags in upstream quran-tajweed (e.g. ش[f:81[َىْءٍ ق]):
  //    ikhfa/idgham starts at tanween on ء, NOT on ش's fatha or ىْ.
  if ((code === 'f' || code === 'a' || code === 'u') && rawSlice.indexOf('\u064E\u0649') === 0) {
    var hamzaIdx = rawSlice.indexOf('\u0621');
    if (hamzaIdx > 0) {
      return { prefix: rawSlice.slice(0, hamzaIdx), body: rawSlice.slice(hamzaIdx) };
    }
  }
  // 2) For iqlab starting with shadda on preceding letter (صُم[i[ٌّۢ ب]), keep shadda with base consonant.
  if (code === 'i' && rawSlice.charAt(0) === '\u0651' && rawSlice.length > 1) {
    return { prefix: '\u0651', body: rawSlice.slice(1) };
  }
  // 3) Trim leading non-tanween harakah belonging to preceding base letter so CSS.highlights / spans
  //    never split a base consonant from its own harakah or clip UthmanicHafs ligatures.
  //    In QPC mode, keep U+064E+U+0670 together so toKfgqpcHafsDisplay collapses it cleanly into U+0670
  //    WITHOUT emitting a colliding fatha or shifting highlight range offsets.
  if (_TJ_LEAD_HARAKAH_CODES[code]) {
    if (useQpc && rawSlice.indexOf('\u064E\u0670') === 0) {
      return { prefix: '', body: rawSlice };
    }
    var hm = rawSlice.match(_TJ_LEAD_HARAKAH_RE);
    if (hm && hm[0].length < rawSlice.length) {
      return { prefix: hm[0], body: rawSlice.slice(hm[0].length) };
    }
  }
  return { prefix: '', body: rawSlice };
}

function renderTajweedPlain(text, tagMap, ruleNames, opts) {
  if (!text) return { plainText: '', ranges: [], rules: '' };
  var tMap = tagMap || (typeof window !== 'undefined' && window.TAJWEED_TAG_MAP) || TAJWEED_TAG_MAP || {};
  var rNames = ruleNames || (typeof window !== 'undefined' && window.TAJWEED_RULE_NAMES) || TAJWEED_RULE_NAMES || {};
  var escFn = (typeof esc === 'function')
    ? esc
    : function (s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
      };

  var rulesFound = new Set();
  var str = String(text);
  var len = str.length;
  var i = 0;
  var plainOut = '';
  var ranges = [];
  var useQpc = (opts && typeof opts.qpcDisplay === 'boolean') ? opts.qpcDisplay : _isUthmanicFont();

  function appendRun(sliceStr, activeRule) {
    if (!sliceStr) return;
    if (useQpc) {
      sliceStr = toKfgqpcHafsDisplay(sliceStr);
      if (plainOut.charAt(plainOut.length - 1) === ' ' && /^[\u06D6-\u06DB]/.test(sliceStr)) {
        plainOut = plainOut.slice(0, -1) + '\u00A0\u00A0';
      }
    }
    var start = plainOut.length;
    plainOut += sliceStr;
    var end = plainOut.length;
    if (activeRule && end > start) {
      var last = ranges.length ? ranges[ranges.length - 1] : null;
      if (last && last.rule === activeRule && last.end === start) {
        last.end = end;
      } else {
        ranges.push({ rule: activeRule, start: start, end: end });
      }
    }
  }

  function parseSegment(stopOnClose, activeRule, activeCode) {
    var plainStart = i;
    var atTagStart = stopOnClose;
    while (i < len) {
      var ch = str[i];
      if (stopOnClose && ch === ']') {
        if (i > plainStart) {
          var segTxt = str.slice(plainStart, i);
          if (atTagStart && activeRule) {
            var sp = _splitTajweedLeadingPrefix(segTxt, activeCode, useQpc);
            if (sp.prefix) appendRun(sp.prefix, null);
            appendRun(sp.body, activeRule);
          } else {
            appendRun(segTxt, activeRule);
          }
        }
        i++; // потребляем закрывающую ']'
        // Absorb trailing maddah wave U+0653 when upstream tag closed before it (e.g. 1:7, 2:6, 2:20)
        if ((activeCode === 'm' || activeCode === 'o') && str[i] === '\u0653') {
          appendRun('\u0653', activeRule);
          i++;
        }
        plainStart = i;
        return;
      }
      if (ch === '[') {
        var rest = str.slice(i);
        var m = rest.match(/^\[([a-zA-Z])(?::\d+)?\[/);
        if (m) {
          if (i > plainStart) {
            var beforeTxt = str.slice(plainStart, i);
            if (atTagStart && activeRule) {
              var spB = _splitTajweedLeadingPrefix(beforeTxt, activeCode, useQpc);
              if (spB.prefix) appendRun(spB.prefix, null);
              appendRun(spB.body, activeRule);
            } else {
              appendRun(beforeTxt, activeRule);
            }
          }
          atTagStart = false;
          var code = m[1].toLowerCase();
          var mappedRule = tMap[code];
          i += m[0].length;
          if (code === 'o' && mappedRule === 'madda_obligatory') {
            var cIdx = _findTagClose(str, i);
            mappedRule = _classifyMaddaO(str, cIdx + 1, str.slice(i, cIdx));
          }
          if (mappedRule) rulesFound.add(mappedRule);
          plainStart = i;
          parseSegment(true, mappedRule || activeRule, code);
          plainStart = i;
          continue;
        }
      }
      i++;
    }
    if (len > plainStart) appendRun(str.slice(plainStart, len), activeRule);
  }

  parseSegment(false, null, null);
  if (useQpc) plainOut = plainOut.replace(/\u0649(?=\u0653)/g, '\u064A').replace(/\u064D(\u06E2|\u06ED)/g, '\u0650$1');

  return {
    plainText: plainOut,
    ranges: ranges,
    rules: _buildTajweedRulesHtml(rulesFound, rNames, escFn)
  };
}

function applyTajweedHighlightsFromSpans(el, opts) {
  if (!el || !_supportsCssHighlights() || typeof el.replaceChildren !== 'function') return false;
  var spans = el.querySelectorAll ? el.querySelectorAll('span[class*="tajweed-"]') : [];
  if (!spans || !spans.length) return false;

  var plainOut = '';
  var ranges = [];
  function walk(node, inheritedRule) {
    if (!node) return;
    if (node.nodeType === 3) {
      var txt = node.nodeValue || '';
      if (!txt) return;
      var s = plainOut.length;
      plainOut += txt;
      var e = plainOut.length;
      if (inheritedRule && e > s) {
        var prev = ranges.length ? ranges[ranges.length - 1] : null;
        if (prev && prev.rule === inheritedRule && prev.end === s) prev.end = e;
        else ranges.push({ rule: inheritedRule, start: s, end: e });
      }
      return;
    }
    if (node.nodeType === 1) {
      var nextRule = inheritedRule;
      var cls = typeof node.className === 'string' ? node.className : '';
      var m = cls.match(/\btajweed-([a-z0-9_]+)\b/i);
      if (m) nextRule = m[1];
      var kids = node.childNodes || [];
      for (var c = 0; c < kids.length; c++) {
        walk(kids[c], nextRule);
      }
    }
  }
  walk(el, null);
  if (!plainOut || !ranges.length) return false;

  var textNode = document.createTextNode(plainOut);
  el.replaceChildren(textNode);
  el.classList.add('has-tajweed');
  _registerElementTajweedRanges(el, textNode, ranges, opts);
  return true;
}

function renderTajweedForElement(el, ayahBlock, surahMap, opts) {
  if (!el || !ayahBlock) return false;
  var verseKey = ayahBlock.dataset.verseKey;
  if (!verseKey) return false;
  var parts = verseKey.split(':');
  var ayahNum = parts.length === 2 ? String(parseInt(parts[1], 10)) : '';
  var tajweedText = surahMap && ayahNum ? surahMap[ayahNum] : null;
  var raw = el.dataset.raw || '';
  var existingMarker = el.querySelector('.read-ayah-marker');
  var markerText = existingMarker
    ? (existingMarker.textContent || '')
    : (el.dataset.marker || '');
  var markerHtml = existingMarker
    ? existingMarker.outerHTML
    : (markerText ? '<span class="read-ayah-marker">' + _apiEsc(markerText) + '</span>' : '');
  var markerSuffix = markerHtml ? '\u00A0' + markerHtml : '';

  if (tajweedText && _isValidTajweedText(tajweedText)) {
    var canHighlightDom = _supportsCssHighlights() && _usesFlatHighlightFont() && typeof el.replaceChildren === 'function' && typeof el.appendChild === 'function';
    var rulesHtml = '';

    if (canHighlightDom) {
      var parsedPlain = renderTajweedPlain(tajweedText);
      var textNode = document.createTextNode(parsedPlain.plainText);
      var nodes = [textNode];
      if (markerText) {
        var nbspNode = document.createTextNode('\u00A0');
        var markerEl = document.createElement('span');
        markerEl.className = 'read-ayah-marker';
        markerEl.textContent = markerText;
        nodes.push(nbspNode, markerEl);
      }
      el.replaceChildren.apply(el, nodes);
      el.classList.add('has-tajweed');
      _registerElementTajweedRanges(el, textNode, parsedPlain.ranges, opts);
      rulesHtml = parsedPlain.rules;
    } else {
      clearTajweedHighlights(el);
      var result = renderTajweedHtml(tajweedText, null, null, { joinSpans: true });
      el.innerHTML = result.text + markerSuffix;
      el.classList.add('has-tajweed');
      rulesHtml = result.rules;
    }

    var existingRules = ayahBlock.querySelector('.ayah-tajweed-rules');
    if (existingRules) existingRules.remove();
    if (rulesHtml) {
      var rulesHolder = document.createElement('div');
      rulesHolder.innerHTML = rulesHtml;
      if (rulesHolder.firstElementChild) {
        el.insertAdjacentElement('afterend', rulesHolder.firstElementChild);
      }
    }
    return true;
  }

  clearTajweedHighlights(el);
  el.innerHTML = _apiEsc(formatArDisplay(raw)) + markerSuffix;
  el.classList.remove('has-tajweed');
  return false;
}

async function applyTajweedToContainer(container, item) {
  if (!container || !item) return;
  var elements = container.querySelectorAll('.read-ayah-ar');
  if (!elements.length) return;

  var loader = document.createElement('div');
  loader.className = 'tajweed-loading';
  loader.textContent = 'Подготовка правил таджвида…';
  container.insertBefore(loader, container.firstChild);

  var success = false;
  var errorMsg = '';
  try {
    if (item.type === 'surah') {
      var surahMap = await fetchTajweedSurah(item.number);
      if (surahMap) {
        success = true;
        Array.prototype.forEach.call(elements, function (el) {
          var ayahBlock = el.closest('.read-ayah');
          renderTajweedForElement(el, ayahBlock, surahMap, { deferRebuild: true });
        });
        rebuildTajweedHighlights({ flushPaint: true });
      } else {
        errorMsg = 'Чанк таджвида недоступен';
      }
    } else {
      var surahMapsByNum = {};
      var arr = Array.prototype.slice.call(elements);
      for (var idx = 0; idx < arr.length; idx++) {
        var el = arr[idx];
        var ayahBlock = el.closest('.read-ayah');
        var vk = ayahBlock ? ayahBlock.dataset.verseKey : '';
        if (!vk) continue;
        var sNum = parseInt(vk.split(':')[0], 10);
        if (!Number.isFinite(sNum)) continue;
        if (!Object.prototype.hasOwnProperty.call(surahMapsByNum, sNum)) {
          surahMapsByNum[sNum] = await fetchTajweedSurah(sNum);
        }
        if (renderTajweedForElement(el, ayahBlock, surahMapsByNum[sNum], { deferRebuild: true })) {
          success = true;
        }
      }
      if (success) rebuildTajweedHighlights({ flushPaint: true });
      else errorMsg = 'Разметка для отрывка не найдена';
    }
  } catch (e) {
    errorMsg = e && e.message ? e.message : 'Ошибка разбора';
  }

  if (loader.parentNode) {
    if (success) {
      loader.parentNode.removeChild(loader);
    } else {
      var retryId = activeReadId || (item && item.id) || '';
      loader.className = 'tajweed-error';
      loader.textContent = 'Таджвид временно недоступен' + (errorMsg ? ' (' + errorMsg + ')' : '') + '. ';
      var retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'tajweed-retry-link';
      retryBtn.textContent = 'Повторить';
      retryBtn.addEventListener('click', function () {
        if (typeof closeRead === 'function') closeRead();
        setTimeout(function () {
          if (typeof openRead === 'function') openRead(retryId);
        }, 100);
      });
      loader.appendChild(retryBtn);
      setTimeout(function () { if (loader.parentNode) loader.parentNode.removeChild(loader); }, 8000);
    }
  }
}

var _AR_TRANSPARENT_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u200D]/;
var _AR_DUAL_JOIN_RE = /^[\u0626\u0628\u062A-\u062E\u0633-\u063A\u0640-\u0647\u064A\u0645\u06CC]$/;
var _AR_RIGHT_JOIN_RE = /^[\u0622-\u0625\u0627\u0629\u062F-\u0632\u0648\u0649\u0671-\u0673\u0675-\u0677]$/;

function _lastArabicBaseChar(str) {
  for (var i = str.length - 1; i >= 0; i--) {
    var ch = str[i];
    if (_AR_TRANSPARENT_RE.test(ch)) continue;
    return ch;
  }
  return '';
}

function _firstArabicBaseChar(str) {
  for (var i = 0; i < str.length; i++) {
    var ch = str[i];
    if (_AR_TRANSPARENT_RE.test(ch)) continue;
    return ch;
  }
  return '';
}

var _AR_COMBINING_START_RE = /^[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/;

function _joinArabicSpanBoundaries(html) {
  if (!html || html.indexOf('<') === -1) return html;
  var tokens = String(html).split(/(<[^>]+>)/g);
  var textIndices = [];
  for (var i = 0; i < tokens.length; i += 2) {
    if (tokens[i]) textIndices.push(i);
  }
  for (var t = 0; t < textIndices.length - 1; t++) {
    var leftIdx = textIndices[t];
    var rightIdx = textIndices[t + 1];
    if (_AR_COMBINING_START_RE.test(tokens[rightIdx])) continue;
    var prevBase = _lastArabicBaseChar(tokens[leftIdx]);
    if (!prevBase || !_AR_DUAL_JOIN_RE.test(prevBase)) continue;
    var nextBase = _firstArabicBaseChar(tokens[rightIdx]);
    if (!nextBase || (!_AR_DUAL_JOIN_RE.test(nextBase) && !_AR_RIGHT_JOIN_RE.test(nextBase))) continue;
    if (tokens[leftIdx].charAt(tokens[leftIdx].length - 1) !== '\u200D') {
      tokens[leftIdx] += '\u200D';
    }
    if (tokens[rightIdx].charAt(0) !== '\u200D') {
      tokens[rightIdx] = '\u200D' + tokens[rightIdx];
    }
  }
  return tokens.join('');
}

/* Рекурсивный стек-парсер разметки таджвида (поддерживает вложенные теги без утечки скобок) */
function renderTajweedHtml(text, tagMap, ruleNames, opts) {
  if (!text) return { text: '', rules: '' };
  var tMap = tagMap || (typeof window !== 'undefined' && window.TAJWEED_TAG_MAP) || TAJWEED_TAG_MAP || {};
  var rNames = ruleNames || (typeof window !== 'undefined' && window.TAJWEED_RULE_NAMES) || TAJWEED_RULE_NAMES || {};
  var rulesFound = new Set();
  var escFn = (typeof esc === 'function')
    ? esc
    : function (s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
      };

  var str = String(text);
  var len = str.length;
  var i = 0;
  var useQpc = (opts && typeof opts.qpcDisplay === 'boolean') ? opts.qpcDisplay : _isUthmanicFont();

  function parseSegment(stopOnClose, activeCode) {
    var out = '';
    var outerPrefix = '';
    var plainStart = i;
    var atTagStart = stopOnClose;

    function flush(endIdx) {
      if (endIdx > plainStart) {
        var sl = str.slice(plainStart, endIdx);
        if (atTagStart && activeCode) {
          var sp = _splitTajweedLeadingPrefix(sl, activeCode, useQpc);
          if (sp.prefix) outerPrefix += escFn(useQpc ? toKfgqpcHafsDisplay(sp.prefix) : sp.prefix);
          sl = sp.body;
          atTagStart = false;
        }
        if (sl) out += escFn(useQpc ? toKfgqpcHafsDisplay(sl) : sl);
      }
    }

    while (i < len) {
      var ch = str[i];
      if (stopOnClose && ch === ']') {
        flush(i);
        i++; // потребляем закрывающую ']'
        if ((activeCode === 'm' || activeCode === 'o') && str[i] === '\u0653') {
          if (useQpc && out.charAt(out.length - 1) === '\u0649') {
            out = out.slice(0, -1) + '\u064A';
          }
          out += escFn('\u0653');
          i++;
        }
        plainStart = i;
        return { prefix: outerPrefix, html: out };
      }
      if (ch === '[') {
        var rest = str.slice(i);
        var m = rest.match(/^\[([a-zA-Z])(?::\d+)?\[/);
        if (m) {
          flush(i);
          atTagStart = false;
          var code = m[1].toLowerCase();
          var rule = tMap[code];
          i += m[0].length;
          if (code === 'o' && rule === 'madda_obligatory') {
            var cIdx2 = _findTagClose(str, i);
            rule = _classifyMaddaO(str, cIdx2 + 1, str.slice(i, cIdx2));
          }
          if (rule) rulesFound.add(rule);
          plainStart = i;
          var innerRes = parseSegment(true, code);
          plainStart = i;
          if (innerRes.prefix) out += innerRes.prefix;
          if (rule) {
            out += '<span class="tajweed-' + escFn(rule) + '">' + innerRes.html + '</span>';
          } else {
            out += innerRes.html;
          }
          continue;
        }
      }
      i++;
    }
    flush(len);
    return { prefix: outerPrefix, html: out };
  }

  var html = parseSegment(false, null).html;
  if (useQpc) html = html.replace(/\u064E((?:<[^>]+>)*)\u0670/g, '$1\u0670').replace(/\u0649((?:<[^>]+>)+)(?=\u0653)/g, '\u064A$1').replace(/\u064D((?:<[^>]+>)+)\u06ED/g, '\u0650$1\u06ED').replace(/ ((?:<[^>]+>)*)([\u06D6-\u06DB])/g, '\u00A0\u00A0$1$2');
  if (opts && opts.joinSpans) {
    html = _joinArabicSpanBoundaries(html);
  }
  return { text: html, rules: _buildTajweedRulesHtml(rulesFound, rNames, escFn) };
}

window.toKfgqpcHafsDisplay = toKfgqpcHafsDisplay;
window.formatArDisplay = formatArDisplay;
window.IqraTajweed = {
  renderTajweedHtml: renderTajweedHtml,
  renderTajweedPlain: renderTajweedPlain,
  applyTajweedHighlightsFromSpans: applyTajweedHighlightsFromSpans,
  rebuildHighlights: rebuildTajweedHighlights,
  clearTajweedHighlights: clearTajweedHighlights,
  refreshTajweedHighlightsTheme: refreshTajweedHighlightsTheme,
  supportsCssHighlights: _supportsCssHighlights,
  isValidTajweedText: _isValidTajweedText,
  fetchTajweedSurah: fetchTajweedSurah,
  toKfgqpcHafsDisplay: toKfgqpcHafsDisplay,
  formatArDisplay: formatArDisplay
};
