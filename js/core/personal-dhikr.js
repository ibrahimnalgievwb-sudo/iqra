(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.IqraPersonalDhikr = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  var SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

  var SOFT_REMINDER_MESSAGES = [
    {
      id: 'rem_zikr_short',
      kicker: 'Напоминание',
      arabic: 'أَلَا بِذِكْرِ ٱللَّهِ تَطْمَئِنُّ ٱلْقُلُوبُ',
      title: 'Поминай Аллаха',
      body: '«Разве не поминанием Аллаха утешаются сердца?»',
      source: 'Коран, 13:28 · Ар-Ра‘д',
      targetTab: 'tasbih'
    },
    {
      id: 'rem_time_dhikr',
      kicker: 'Напоминание сердцу',
      arabic: 'أَلَمْ يَأْنِ لِلَّذِينَ ءَامَنُوٓا۟ أَن تَخْشَعَ قُلُوبُهُمْ لِذِكْرِ ٱللَّهِ وَمَا نَزَلَ مِنَ ٱلْحَقِّ وَلَا يَكُونُوا۟ كَٱلَّذِينَ أُوتُوا۟ ٱلْكِتَـٰبَ مِن قَبْلُ فَطَالَ عَلَيْهِمُ ٱلْأَمَدُ فَقَسَتْ قُلُوبُهُمْ ۖ وَكَثِيرٌ مِّنْهُمْ فَـٰسِقُونَ',
      title: 'Разве не настало время для поминания Аллаха?',
      body: '«Разве не пришло время для того, чтобы сердца верующих смирились при упоминании Аллаха и того, что ниспослано из истины, и чтобы не уподоблялись они тем, которым Писание было даровано прежде, чьи сердца почерствели по прошествии долгого времени и многие из которых являются нечестивцами?»',
      source: 'Коран, 57:16 · Аль-Хадид',
      targetTab: 'tasbih'
    },
    {
      id: 'rem_quran_13_28',
      kicker: 'Коран · Утешение сердец',
      arabic: 'ٱلَّذِينَ ءَامَنُوا۟ وَتَطْمَئِنُّ قُلُوبُهُم بِذِكْرِ ٱللَّهِ ۗ أَلَا بِذِكْرِ ٱللَّهِ تَطْمَئِنُّ ٱلْقُلُوبُ',
      title: 'Сердца утешаются поминанием Аллаха',
      body: '«Они уверовали, и их сердца утешаются поминанием Аллаха. Разве не поминанием Аллаха утешаются сердца?»',
      source: 'Коран, 13:28 · Ар-Ра‘д',
      targetTab: 'tasbih'
    }
  ];

  function _cleanIdList(a, cap) {
    if (!Array.isArray(a)) return [];
    var seen = Object.create(null), out = [], max = cap > 0 ? cap : 200;
    for (var i = 0; i < a.length && out.length < max; i++) {
      var id = typeof a[i] === 'string' ? a[i].trim() : '';
      if (id && SAFE_ID_RE.test(id) && !seen[id]) { seen[id] = true; out.push(id); }
    }
    return out;
  }

  function defaultMyDhikrPrefs() {
    return { touched: false, selectedTasbihIds: [], selectedAdhkarIds: [] };
  }

  function sanitizeMyDhikrPrefs(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaultMyDhikrPrefs();
    return {
      touched: Boolean(raw.touched),
      selectedTasbihIds: _cleanIdList(raw.selectedTasbihIds, 200),
      selectedAdhkarIds: _cleanIdList(raw.selectedAdhkarIds, 200)
    };
  }

  function seedInitialSelectionsIfExistingUser(state) {
    if (!state || typeof state !== 'object') return { prefs: defaultMyDhikrPrefs(), migrated: false };
    if (!state.settings || typeof state.settings !== 'object') state.settings = {};
    var prefs = sanitizeMyDhikrPrefs(state.settings.myDhikrPrefs);
    if (prefs.touched) { state.settings.myDhikrPrefs = prefs; return { prefs: prefs, migrated: false }; }
    var tasbihs = Array.isArray(state.tasbihs) ? state.tasbihs : [];
    var history = (state.history && typeof state.history === 'object') ? state.history : {};
    var favs = Array.isArray(state.favorites) ? state.favorites : [];
    var used = Object.create(null);
    Object.keys(history).forEach(function (dk) {
      var by = history[dk] && history[dk].byId;
      if (by && typeof by === 'object') Object.keys(by).forEach(function (bid) { if (Number(by[bid] || 0) > 0) used[bid] = true; });
    });
    var favT = Object.create(null);
    favs.forEach(function (fv) { if (typeof fv === 'string' && fv.indexOf('tasbih_') === 0) favT[fv.slice(7)] = true; });
    var seeded = [];
    tasbihs.forEach(function (t) {
      if (t && typeof t.id === 'string' && SAFE_ID_RE.test(t.id) && (t.custom || Number(t.current || 0) > 0 || Number(t.cycles || 0) > 0 || used[t.id] || favT[t.id])) seeded.push(t.id);
    });
    if (!seeded.length) { state.settings.myDhikrPrefs = prefs; return { prefs: prefs, migrated: false }; }
    var nextPrefs = sanitizeMyDhikrPrefs({ touched: true, selectedTasbihIds: seeded, selectedAdhkarIds: prefs.selectedAdhkarIds });
    state.settings.myDhikrPrefs = nextPrefs;
    return { prefs: nextPrefs, migrated: true };
  }

  function isSelectedTasbih(prefs, id) {
    return !!(prefs && Array.isArray(prefs.selectedTasbihIds) && prefs.selectedTasbihIds.indexOf(String(id || '')) !== -1);
  }
  function isSelectedAdhkar(prefs, id) {
    return !!(prefs && Array.isArray(prefs.selectedAdhkarIds) && prefs.selectedAdhkarIds.indexOf(String(id || '')) !== -1);
  }

  function _toggleInKey(state, key, rawId) {
    var cleanId = typeof rawId === 'string' ? rawId.trim() : '';
    if (!state || !cleanId || !SAFE_ID_RE.test(cleanId)) return { added: false, selectedIds: [] };
    if (!state.settings || typeof state.settings !== 'object') state.settings = {};
    var prefs = sanitizeMyDhikrPrefs(state.settings.myDhikrPrefs);
    var list = prefs[key];
    var idx = list.indexOf(cleanId);
    var added = idx < 0;
    if (added) list.push(cleanId); else list.splice(idx, 1);
    prefs.touched = true;
    state.settings.myDhikrPrefs = sanitizeMyDhikrPrefs(prefs);
    return { added: added, selectedIds: state.settings.myDhikrPrefs[key].slice() };
  }
  function toggleTasbihSelection(state, id) { return _toggleInKey(state, 'selectedTasbihIds', id); }
  function toggleAdhkarSelection(state, itemOrId) {
    var id = typeof itemOrId === 'string' ? itemOrId : (itemOrId && typeof itemOrId.id === 'string' ? itemOrId.id : '');
    return _toggleInKey(state, 'selectedAdhkarIds', id);
  }

  function toggleAyahBookmarkInState(state, item, ayahIdx) {
    if (!state || !item || !item.id || typeof ayahIdx !== 'number' || !isFinite(ayahIdx) || ayahIdx < 0) return { action: 'invalid' };
    var idxInt = Math.floor(ayahIdx);
    if (!Array.isArray(state.bookmarks)) state.bookmarks = [];
    var existingIdx = state.bookmarks.findIndex(function (b) { return b && b.quranId === item.id && Number(b.ayahIdx) === idxInt; });
    if (existingIdx >= 0) return { action: 'removed', removed: state.bookmarks.splice(existingIdx, 1)[0], index: existingIdx, ayahIdx: idxInt };
    if (state.bookmarks.length >= 50) return { action: 'limit', ayahIdx: idxInt };
    var lbl = item.type === 'surah' ? ((item.title || ('Сура ' + item.number)) + ' · аят ' + (idxInt + 1)) : ((item.title || 'Аят') + ' · №' + (idxInt + 1));
    if (lbl.length > 60) lbl = lbl.slice(0, 57) + '…';
    var bm = { id: 'bm_' + Date.now() + '_' + idxInt, quranId: item.id, ayahIdx: idxInt, label: lbl, ts: Date.now() };
    state.bookmarks.push(bm);
    return { action: 'added', bookmark: bm, ayahIdx: idxInt };
  }

  function isAyahBookmarked(state, quranId, ayahIdx) {
    if (!state || !Array.isArray(state.bookmarks) || !quranId) return false;
    var n = Math.floor(Number(ayahIdx) || 0);
    return state.bookmarks.some(function (b) { return b && b.quranId === quranId && Number(b.ayahIdx) === n; });
  }

  function nextSoftReminder(index) {
    var total = SOFT_REMINDER_MESSAGES.length;
    var safeIdx = ((Number(index) || 0) % total + total) % total;
    return { message: SOFT_REMINDER_MESSAGES[safeIdx], nextIndex: (safeIdx + 1) % total };
  }

  function canShowSoftReminderInUi(opts) {
    var o = opts || {};
    if (o.visibilityState && o.visibilityState !== 'visible') return false;
    if (o.modalOpen || o.onboardingActive || o.readModeOpen || o.memorizeOpen) return false;
    if (o.readingScreenActive || o.audioPlaying || o.activeReading) return false;
    return true;
  }

  var DEFAULT_IDLE_THRESHOLD_MS = 180000;      // 3 min genuine inactivity
  var DEFAULT_ABSENCE_THRESHOLD_MS = 21600000; // 6 h away from app

  function evaluateSoftReminderTrigger(opts) {
    var o = opts || {};
    if (!canShowSoftReminderInUi(o)) {
      return { show: false, reason: 'suppressed_ui' };
    }
    var nowMs = Number(o.nowMs);
    if (!isFinite(nowMs) || nowMs <= 0) nowMs = Date.now();
    var idleThresholdMs = Number(o.idleThresholdMs) >= 10000 ? Number(o.idleThresholdMs) : DEFAULT_IDLE_THRESHOLD_MS;
    var absenceThresholdMs = Number(o.absenceThresholdMs) >= 60000 ? Number(o.absenceThresholdMs) : DEFAULT_ABSENCE_THRESHOLD_MS;

    // 1. Entry / return after genuine long absence
    if (o.isEntryOrResume && isFinite(Number(o.lastSeenMs)) && Number(o.lastSeenMs) > 0) {
      var absenceMs = nowMs - Number(o.lastSeenMs);
      if (absenceMs >= absenceThresholdMs) {
        return { show: true, reason: 'long_absence', absenceMs: absenceMs };
      }
      return { show: false, reason: 'short_absence', absenceMs: absenceMs };
    }

    // 2. Genuine inactivity while NOT actively reading/counting/listening
    if (isFinite(Number(o.lastActivityMs)) && Number(o.lastActivityMs) > 0) {
      var idleMs = nowMs - Number(o.lastActivityMs);
      if (o.alreadyShownThisIdle) {
        return { show: false, reason: 'already_shown_idle', idleMs: idleMs };
      }
      if (idleMs >= idleThresholdMs) {
        return { show: true, reason: 'idle', idleMs: idleMs };
      }
      return { show: false, reason: 'active_user', idleMs: idleMs };
    }

    return { show: false, reason: 'no_trigger' };
  }

  function createGoldenWaveController(opts) {
    var o = opts || {}, durationMs = o.durationMs > 0 ? o.durationMs : 2200, idleMs = o.idleMs >= 1000 ? o.idleMs : 26000;
    var onStart = typeof o.onStart === 'function' ? o.onStart : function () {};
    var onEnd = typeof o.onEnd === 'function' ? o.onEnd : function () {};
    var reducedFn = typeof o.prefersReducedMotion === 'function' ? o.prefersReducedMotion : function () { return !!o.prefersReducedMotion; };
    var disposed = false, onDash = !!o.onDashboard, playing = false, lastReason = '', waveT = null, idleT = null;
    function clearWave() { if (waveT) { clearTimeout(waveT); waveT = null; } }
    function clearIdle() { if (idleT) { clearTimeout(idleT); idleT = null; } }
    function stopWave() { clearWave(); if (playing) { playing = false; onEnd(lastReason); } }
    function scheduleIdle() {
      clearIdle();
      if (!disposed && onDash && !reducedFn()) idleT = setTimeout(function () { idleT = null; if (!disposed && onDash) trigger('idle'); }, idleMs);
    }
    function trigger(reason) {
      if (disposed || !onDash || reducedFn()) return false;
      lastReason = String(reason || 'boot'); clearWave(); playing = true; onStart(lastReason);
      waveT = setTimeout(function () { waveT = null; if (playing) { playing = false; onEnd(lastReason); } scheduleIdle(); }, durationMs);
      return true;
    }
    function setOnDashboard(v) { onDash = !!v; if (!onDash) { clearIdle(); stopWave(); } else scheduleIdle(); }
    function touch() { if (!disposed && onDash) scheduleIdle(); }
    function dispose() { disposed = true; clearIdle(); stopWave(); }
    return { trigger: trigger, setOnDashboard: setOnDashboard, touch: touch, dispose: dispose, isPlaying: function () { return playing; }, getLastReason: function () { return lastReason; } };
  }

  return {
    SOFT_REMINDER_MESSAGES: SOFT_REMINDER_MESSAGES,
    defaultMyDhikrPrefs: defaultMyDhikrPrefs,
    sanitizeMyDhikrPrefs: sanitizeMyDhikrPrefs,
    seedInitialSelectionsIfExistingUser: seedInitialSelectionsIfExistingUser,
    isSelectedTasbih: isSelectedTasbih,
    isSelectedAdhkar: isSelectedAdhkar,
    toggleTasbihSelection: toggleTasbihSelection,
    toggleAdhkarSelection: toggleAdhkarSelection,
    toggleAyahBookmarkInState: toggleAyahBookmarkInState,
    isAyahBookmarked: isAyahBookmarked,
    nextSoftReminder: nextSoftReminder,
    canShowSoftReminderInUi: canShowSoftReminderInUi,
    evaluateSoftReminderTrigger: evaluateSoftReminderTrigger,
    DEFAULT_IDLE_THRESHOLD_MS: DEFAULT_IDLE_THRESHOLD_MS,
    DEFAULT_ABSENCE_THRESHOLD_MS: DEFAULT_ABSENCE_THRESHOLD_MS,
    createGoldenWaveController: createGoldenWaveController
  };
});
