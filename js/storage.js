"use strict";

/* ============================================================
   STORAGE.JS — Состояние, компактное хранение прогресса, миграции
   Проект «Икра» · v450
   Компактность: 114 сур (DEFAULT_QURAN) живут только в памяти,
   в localStorage сохраняются лишь отметки прогресса quranProgress.
   ============================================================ */

const STORAGE_KEY = 'iqra_data';
const PRE_MIGRATION_BACKUP_KEY = 'iqra_data_pre_migration';
const CORRUPTED_BACKUP_KEY = 'iqra_corrupted_backup';
const CORRUPTED_BACKUP_TS_KEY = 'iqra_corrupted_backup_ts';
const DATA_SCHEMA_VERSION = 2;
if (typeof window !== 'undefined') window.DATA_SCHEMA_VERSION = DATA_SCHEMA_VERSION;
const ROLLING_BACKUP_PREFIX = 'iqra_backup_v';
const ROLLING_BACKUP_MAX = 3;
function getAppShareUrl() {
  if (typeof getIqraBaseUrl === 'function') {
    var b = getIqraBaseUrl();
    if (b && b !== './') return b;
  }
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
const APP_URL = getAppShareUrl();
if (typeof window !== 'undefined') window.APP_URL = APP_URL;

const BACKUP_SCHEMA = 3;
const LIMITS = { tasbihs: 1000, history: 10000, historyDays: 365, reminders: 50, textLen: 1000, idLen: 100, targetMax: 100000, cyclesMax: 1000000 };
if (typeof window !== 'undefined') window.LIMITS = LIMITS;
const QURAN_USE_API = false;

var state = null;

function cloneData(obj) {
  if (typeof structuredClone === 'function') {
    try { return structuredClone(obj); } catch (e) {}
  }
  return JSON.parse(JSON.stringify(obj));
}

function defaultSettings() {
  return {
    theme: 'auto',
    arFont: 'uthmanic',
    arFontV533: true,
    arSize: 1,
    dailyGoal: 100,
    autoNext: true,
    wakeLock: true,
    vibrate: true,
    goalNotify: false,
    badgeNotify: false,
    tajweedMode: false,
    audioAutoScroll: true,
    analytics: true,
    lastRead: null,
    lastScreen: null,
    lastScreenContext: null,
    readScrolls: {},
    readAyah: {},
    seenGuides: {},
    readerPrefs: { showTranscription: true, pageBatch: 40, lineSpacing: 'normal' },
    prayerPrefs: { method: 'dum_rf', asrMadhhab: 'shafii', city: '', lat: null, lng: null, timezone: '' },
    syncPrefs: { autoBackupHint: false, lastLocalSyncAt: 0 },
    smartReminders: (typeof IqraSmartReminders !== 'undefined') ? IqraSmartReminders.defaultPrefs() : {
      enabled: true, browserNotify: false, quietStart: '23:00', quietEnd: '05:00',
      categories: { adhkar: true, night: true, friday: true, motivation: true },
      mutedDate: '', dismissed: {}, notified: {}
    },
    retentionPrefs: (typeof IqraRetention !== 'undefined') ? IqraRetention.defaultPrefs() : {
      quietStart: '22:00', quietEnd: '06:00', maxPerDay: 4, hideLockscreenText: true,
      prayerNotify: false, prayerLeadMin: 10, weeklySummaryEnabled: false, weeklySummaryLastSent: '',
      lastVisitDate: '', returnBannerDismissedDate: '',
      habitSuggestionDismissed: false, habitSuggestionAccepted: false,
      activityHours: {}, snoozed: {}, mutedRules: {}, firedCounts: {}, firedKeys: {}, deliveryLog: []
    },
    nightChecklist: { date: '', done: [] },
    widgetPrefs: { enabled: ['goal_ring', 'night_check', 'mini_tasbih', 'daily_dhikr'] },
    khatmPlan: { targetDays: 30, currentPage: 1, paused: false, pausedReason: '', pausedAt: 0, completedPages: [] },
    adabPrefs: { silenceMode: false },
    myDhikrPrefs: (typeof IqraPersonalDhikr !== 'undefined')
      ? IqraPersonalDhikr.defaultMyDhikrPrefs()
      : { touched: false, selectedTasbihIds: [], selectedAdhkarIds: [] },
    seenWhatsNewVersion: ''
  };
}

function buildQuranProgressMap(quranList) {
  var map = {};
  if (!Array.isArray(quranList)) return map;
  quranList.forEach(function (q) {
    if (q && q.id && q.learned) {
      map[q.id] = { learned: true, learnedAt: q.learnedAt || '' };
    }
  });
  return map;
}

function hydrateQuranFromProgress(progressMap) {
  var baseList = (typeof DEFAULT_QURAN !== 'undefined' && Array.isArray(DEFAULT_QURAN)) ? DEFAULT_QURAN : [];
  var map = (progressMap && typeof progressMap === 'object' && !Array.isArray(progressMap)) ? progressMap : {};
  return baseList.map(function (item) {
    var copy = Object.assign({}, item);
    var p = map[item.id];
    copy.learned = !!(p && p.learned);
    copy.learnedAt = (p && p.learned && typeof p.learnedAt === 'string') ? p.learnedAt : '';
    return copy;
  });
}

function _compactCatalogEntries(list, defaults) {
  if (!Array.isArray(list)) return [];
  var defIds = new Set(Array.isArray(defaults) ? defaults.map(function (d) { return d && d.id; }) : []);
  var out = [];
  list.forEach(function (item) {
    if (!item || !item.id) return;
    if (!defIds.has(item.id)) {
      out.push(item);
    } else if (item.learned) {
      out.push({ id: item.id, learned: true });
    }
  });
  return out;
}

function serializeCompactState(appState) {
  var st = (appState && typeof appState === 'object')
    ? appState
    : ((typeof state !== 'undefined' && state) || (typeof window !== 'undefined' && window.state) || {});
  var defDuas = (typeof DEFAULT_DUAS !== 'undefined' && Array.isArray(DEFAULT_DUAS)) ? DEFAULT_DUAS : [];
  var defHadiths = (typeof DEFAULT_HADITHS !== 'undefined' && Array.isArray(DEFAULT_HADITHS)) ? DEFAULT_HADITHS : [];
  var mapFromQuran = buildQuranProgressMap(st.quran && st.quran.length ? st.quran : []);
  var mapFromProg = {};
  if (st.quranProgress && typeof st.quranProgress === 'object' && !Array.isArray(st.quranProgress)) {
    Object.keys(st.quranProgress).forEach(function (id) {
      var val = st.quranProgress[id];
      if (val && val.learned) mapFromProg[id] = { learned: true, learnedAt: val.learnedAt || '' };
    });
  }
  var mergedProgress = Object.assign({}, mapFromProg, mapFromQuran);
  var out = {
    schemaVersion: (typeof st.schemaVersion === 'number' && isFinite(st.schemaVersion)) ? st.schemaVersion : DATA_SCHEMA_VERSION,
    tasbihs: Array.isArray(st.tasbihs) ? st.tasbihs : [],
    history: st.history || {},
    settings: st.settings || defaultSettings(),
    reminders: Array.isArray(st.reminders) ? st.reminders : [],
    draft: st.draft || null,
    duas: _compactCatalogEntries(st.duas, defDuas),
    hadiths: _compactCatalogEntries(st.hadiths, defHadiths),
    quranProgress: mergedProgress,
    favorites: Array.isArray(st.favorites) ? st.favorites : [],
    bookmarks: Array.isArray(st.bookmarks) ? st.bookmarks : [],
    errorReports: Array.isArray(st.errorReports) ? st.errorReports.slice(0, 20) : [],
    srsCards: (st.srsCards && typeof st.srsCards === 'object' && !Array.isArray(st.srsCards)) ? st.srsCards : {},
    tadabburNotes: (st.tadabburNotes && typeof st.tadabburNotes === 'object' && !Array.isArray(st.tadabburNotes)) ? st.tadabburNotes : {},
    hifzWeakSpots: (st.hifzWeakSpots && typeof st.hifzWeakSpots === 'object' && !Array.isArray(st.hifzWeakSpots)) ? st.hifzWeakSpots : {},
    qadaTracker: (st.qadaTracker && typeof st.qadaTracker === 'object' && !Array.isArray(st.qadaTracker)) ? st.qadaTracker : { fastsOwed: 0, fastsDone: 0, updatedAt: 0 },
    courseProgress: (st.courseProgress && typeof st.courseProgress === 'object' && !Array.isArray(st.courseProgress)) ? st.courseProgress : { completedLessons: [], quizScores: {}, updatedAt: 0 },
    spiritualDiary: Array.isArray(st.spiritualDiary) ? st.spiritualDiary.slice(0, 200) : [],
    diaryPinHash: typeof st.diaryPinHash === 'string' ? st.diaryPinHash.slice(0, 140) : '',
    migrations: st.migrations || {},
    updatedAt: Date.now()
  };
  return out;
}

function _stripProtoKeys(val, depth) {
  if (val === null || typeof val !== 'object') return val;
  if ((depth || 0) > 40) return undefined;
  if (Array.isArray(val)) return val.map(function (x) { return _stripProtoKeys(x, (depth || 0) + 1); });
  var out = {};
  Object.keys(val).forEach(function (k) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
    out[k] = _stripProtoKeys(val[k], (depth || 0) + 1);
  });
  return out;
}

function _safeStore() {
  if (typeof IqraPlatform !== 'undefined' && IqraPlatform && IqraPlatform.safeStorage) return IqraPlatform.safeStorage;
  return {
    getItem: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    setItem: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    removeItem: function (k) { try { localStorage.removeItem(k); } catch (e) {} },
    keys: function () {
      var out = [];
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k !== null && k !== undefined) out.push(k);
        }
      } catch (e) {}
      return out;
    }
  };
}

function _saveRollingSnapshot(store, schemaVer, rawPayload) {
  if (!store || !rawPayload) return;
  try { store.setItem(PRE_MIGRATION_BACKUP_KEY, rawPayload); } catch (e) {}
  try {
    var key = ROLLING_BACKUP_PREFIX + String(schemaVer || 0) + '_' + String(Date.now());
    store.setItem(key, rawPayload);
    var allBackupKeys = store.keys()
      .filter(function (k) { return k && k.indexOf(ROLLING_BACKUP_PREFIX) === 0; })
      .sort();
    if (allBackupKeys.length > ROLLING_BACKUP_MAX) {
      var removeCount = allBackupKeys.length - ROLLING_BACKUP_MAX;
      for (var i = 0; i < removeCount; i++) {
        store.removeItem(allBackupKeys[i]);
      }
    }
  } catch (e) {}
}

function runOrderedMigrations(s, rawBefore, store) {
  if (!s || typeof s !== 'object') return s;
  var startVer = (typeof s.schemaVersion === 'number' && isFinite(s.schemaVersion)) ? Math.floor(s.schemaVersion) : 0;
  if (startVer > DATA_SCHEMA_VERSION) return s;

  if (startVer < DATA_SCHEMA_VERSION && rawBefore && store) {
    _saveRollingSnapshot(store, startVer, rawBefore);
  }

  // Step 0 -> 1: ensure containers + boolean migration tracking exist safely
  if (startVer < 1) {
    if (!s.migrations || typeof s.migrations !== 'object') s.migrations = {};
    if (!Array.isArray(s.favorites)) s.favorites = [];
    if (!Array.isArray(s.bookmarks)) s.bookmarks = [];
    if (!s.quranProgress || typeof s.quranProgress !== 'object' || Array.isArray(s.quranProgress)) {
      s.quranProgress = {};
    }
    s.schemaVersion = 1;
  }

  // Step 1 -> 2: compact quranProgress + schemaVersion v2 normalization (idempotent)
  if ((s.schemaVersion || 0) < 2) {
    s.schemaVersion = 2;
  }

  return s;
}

function exportCorruptedBackup() {
  var store = _safeStore();
  var raw = store.getItem(CORRUPTED_BACKUP_KEY);
  if (!raw) return false;
  try {
    var blob = new Blob([raw], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'iqra_corrupted_recovery_' + todayKey() + '.txt';
    a.click();
    setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (e) {} }, 1500);
    return true;
  } catch (e) {
    return false;
  }
}

function dismissCorruptedBackupNotice() {
  var store = _safeStore();
  store.removeItem(CORRUPTED_BACKUP_KEY);
  store.removeItem(CORRUPTED_BACKUP_TS_KEY);
  if (typeof window !== 'undefined') window.__iqraCorruptedRecovery = null;
}

function load() {
  let s = null;
  var store = _safeStore();
  var maxBytes = (typeof IqraSnapshot !== 'undefined' && IqraSnapshot.MAX_SNAPSHOT_BYTES) ? IqraSnapshot.MAX_SNAPSHOT_BYTES : (5 * 1024 * 1024);
  var rawPrimaryForSnapshot = null;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (raw && raw.length <= maxBytes) {
      rawPrimaryForSnapshot = raw;
      const parsedMain = (typeof safeJsonParseGuarded === 'function') ? safeJsonParseGuarded(raw) : JSON.parse(raw);
      var cleanMain = _stripProtoKeys(parsedMain, 0);
      if (cleanMain && typeof cleanMain === 'object' && !Array.isArray(cleanMain)) {
        s = cleanMain;
        const needsMigrationSnapshot = raw.indexOf('"quran":[') !== -1 ||
          !s.migrations || !s.migrations.compactQuran_v1 || !s.migrations.sanitizeIds_v1 ||
          (typeof s.schemaVersion !== 'number' || s.schemaVersion < DATA_SCHEMA_VERSION);
        if (needsMigrationSnapshot) {
          _saveRollingSnapshot(store, typeof s.schemaVersion === 'number' ? s.schemaVersion : 0, raw);
        }
      } else if (raw) {
        try {
          if (!store.getItem(CORRUPTED_BACKUP_KEY)) {
            store.setItem(CORRUPTED_BACKUP_KEY, raw);
            store.setItem(CORRUPTED_BACKUP_TS_KEY, String(Date.now()));
          }
          if (typeof window !== 'undefined') window.__iqraCorruptedRecovery = { ts: Date.now(), len: raw.length };
        } catch (err) {
          if (typeof console !== 'undefined' && console.warn) console.warn('[Storage] corrupted backup save failed:', err && err.message);
        }
      }
    }
  } catch (e) {
    s = null;
    try {
      var badRaw = store.getItem(STORAGE_KEY);
      if (badRaw && badRaw.length <= maxBytes) {
        if (!store.getItem(CORRUPTED_BACKUP_KEY)) {
          store.setItem(CORRUPTED_BACKUP_KEY, badRaw);
          store.setItem(CORRUPTED_BACKUP_TS_KEY, String(Date.now()));
        }
        if (typeof window !== 'undefined') window.__iqraCorruptedRecovery = { ts: Date.now(), len: badRaw.length };
      }
    } catch (err) {
      if (typeof console !== 'undefined' && console.warn) console.warn('[Storage] parse-error backup save failed:', err && err.message);
    }
  }
  if (!s) {
    try {
      var candidateKeys = [PRE_MIGRATION_BACKUP_KEY];
      var rollingKeys = store.keys()
        .filter(function (k) { return k && k.indexOf(ROLLING_BACKUP_PREFIX) === 0; })
        .sort()
        .reverse();
      candidateKeys = candidateKeys.concat(rollingKeys);
      for (var bi = 0; bi < candidateKeys.length; bi++) {
        var rawBackup = store.getItem(candidateKeys[bi]);
        if (rawBackup && rawBackup.length <= maxBytes) {
          var parsedBackup = (typeof safeJsonParseGuarded === 'function') ? safeJsonParseGuarded(rawBackup) : JSON.parse(rawBackup);
          var cleanBackup = _stripProtoKeys(parsedBackup, 0);
          if (cleanBackup && typeof cleanBackup === 'object' && !Array.isArray(cleanBackup) && Array.isArray(cleanBackup.tasbihs)) {
            s = cleanBackup;
            break;
          }
        }
      }
    } catch (e) {
      if (typeof console !== 'undefined' && console.warn) console.warn('[Storage] rolling snapshot restore failed:', e && e.message);
    }
  }
  if (!s) {
    const legacyKeys = ['tasbih_app_v13', 'tasbih_app_v12', 'tasbih_app_v11', 'tasbih_app_v10', 'tasbih_app_v9'];
    for (const k of legacyKeys) {
      try {
        const raw = store.getItem(k);
        if (raw && raw.length <= maxBytes) {
          const parsedRaw = (typeof safeJsonParseGuarded === 'function') ? safeJsonParseGuarded(raw) : JSON.parse(raw);
          const parsed = _stripProtoKeys(parsedRaw, 0);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            _saveRollingSnapshot(store, 0, raw);
            s = parsed;
            break;
          }
        }
      } catch (e) {
        if (typeof console !== 'undefined' && console.warn) console.warn('[Storage] legacy key migration skipped:', k, e && e.message);
      }
    }
  }
  if (!s) {
    s = {
      schemaVersion: DATA_SCHEMA_VERSION,
      tasbihs: cloneData(DEFAULT_TASBIHS),
      history: {},
      settings: defaultSettings(),
      reminders: [],
      draft: null,
      duas: cloneData(DEFAULT_DUAS),
      hadiths: cloneData(DEFAULT_HADITHS),
      quranProgress: {},
      quran: hydrateQuranFromProgress({}),
      qadaTracker: { fastsOwed: 0, fastsDone: 0, updatedAt: 0 },
      courseProgress: { completedLessons: [], quizScores: {}, updatedAt: 0 },
      spiritualDiary: [],
      diaryPinHash: '',
      migrations: {}
    };
  }
  runOrderedMigrations(s, rawPrimaryForSnapshot, store);

  var defSet = defaultSettings();
  s.settings = Object.assign(defSet, s.settings || {});
  if (typeof s.settings.tajweedMode !== 'boolean') s.settings.tajweedMode = false;
  if (typeof s.settings.badgeNotify !== 'boolean') s.settings.badgeNotify = false;
  if (typeof s.settings.analytics !== 'boolean') s.settings.analytics = true;
  if (s.settings.theme === 'night') s.settings.theme = 'dark';
  if (s.settings.lastRead && !s.settings.lastRead.type && s.settings.lastRead.quranId) {
    s.settings.lastRead = { type: 'quran', id: s.settings.lastRead.quranId, ts: s.settings.lastRead.ts || Date.now() };
  }
  s.settings.readScrolls = (s.settings.readScrolls && typeof s.settings.readScrolls === 'object' && !Array.isArray(s.settings.readScrolls)) ? s.settings.readScrolls : {};
  s.settings.readAyah = (s.settings.readAyah && typeof s.settings.readAyah === 'object' && !Array.isArray(s.settings.readAyah)) ? s.settings.readAyah : {};
  s.settings.seenGuides = (s.settings.seenGuides && typeof s.settings.seenGuides === 'object' && !Array.isArray(s.settings.seenGuides)) ? s.settings.seenGuides : {};
  s.settings.readerPrefs = Object.assign({}, defSet.readerPrefs, (s.settings.readerPrefs && typeof s.settings.readerPrefs === 'object') ? s.settings.readerPrefs : {});
  s.settings.prayerPrefs = Object.assign({}, defSet.prayerPrefs, (s.settings.prayerPrefs && typeof s.settings.prayerPrefs === 'object') ? s.settings.prayerPrefs : {});
  s.settings.syncPrefs = Object.assign({}, defSet.syncPrefs, (s.settings.syncPrefs && typeof s.settings.syncPrefs === 'object') ? s.settings.syncPrefs : {});
  if (typeof IqraSmartReminders !== 'undefined') {
    s.settings.smartReminders = IqraSmartReminders.sanitizePrefs(s.settings.smartReminders);
  } else {
    s.settings.smartReminders = Object.assign({}, defSet.smartReminders, (s.settings.smartReminders && typeof s.settings.smartReminders === 'object') ? s.settings.smartReminders : {});
  }
  var nc = s.settings.nightChecklist;
  s.settings.nightChecklist = (nc && typeof nc === 'object' && !Array.isArray(nc))
    ? {
        date: (typeof nc.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(nc.date)) ? nc.date : '',
        done: Array.isArray(nc.done) ? nc.done.filter(function (x) { return typeof x === 'number' && isFinite(x) && x >= 0 && x < 50; }).slice(0, 50) : []
      }
    : { date: '', done: [] };
  var wp = s.settings.widgetPrefs;
  var allowedWidgets = ['goal_ring', 'night_check', 'mini_tasbih', 'daily_dhikr'];
  s.settings.widgetPrefs = (wp && typeof wp === 'object' && !Array.isArray(wp) && Array.isArray(wp.enabled))
    ? { enabled: wp.enabled.filter(function (w) { return allowedWidgets.indexOf(w) !== -1; }).slice(0, 8) }
    : { enabled: allowedWidgets.slice() };

  s.reminders = (typeof sanitizeReminders === 'function')
    ? sanitizeReminders(s.reminders)
    : (Array.isArray(s.reminders) ? s.reminders : []);
  s.draft = s.draft && typeof s.draft === 'object' ? s.draft : null;
  s.tasbihs = Array.isArray(s.tasbihs) ? s.tasbihs : cloneData(DEFAULT_TASBIHS);
  s.history = (typeof sanitizeHistory === 'function')
    ? sanitizeHistory(s.history)
    : (s.history && typeof s.history === 'object' ? s.history : {});
  if (typeof sanitizeSettings === 'function') {
    s.settings = sanitizeSettings(s.settings);
  }
  s.duas = Array.isArray(s.duas) ? s.duas : [];
  s.hadiths = Array.isArray(s.hadiths) ? s.hadiths : [];
  s.migrations = s.migrations && typeof s.migrations === 'object' ? s.migrations : {};
  s.favorites = Array.isArray(s.favorites) ? s.favorites : [];
  s.bookmarks = Array.isArray(s.bookmarks) ? s.bookmarks : [];
  s.errorReports = Array.isArray(s.errorReports) ? s.errorReports.slice(0, 20) : [];
  s.srsCards = (s.srsCards && typeof s.srsCards === 'object' && !Array.isArray(s.srsCards)) ? s.srsCards : {};
  s.tadabburNotes = (s.tadabburNotes && typeof s.tadabburNotes === 'object' && !Array.isArray(s.tadabburNotes)) ? s.tadabburNotes : {};
  s.hifzWeakSpots = (s.hifzWeakSpots && typeof s.hifzWeakSpots === 'object' && !Array.isArray(s.hifzWeakSpots)) ? s.hifzWeakSpots : {};
  var qt = (s.qadaTracker && typeof s.qadaTracker === 'object' && !Array.isArray(s.qadaTracker)) ? s.qadaTracker : {};
  s.qadaTracker = {
    fastsOwed: Math.max(0, Math.min(5000, Math.floor(Number(qt.fastsOwed) || 0))),
    fastsDone: Math.max(0, Math.min(5000, Math.floor(Number(qt.fastsDone) || 0))),
    updatedAt: (typeof qt.updatedAt === 'number' && isFinite(qt.updatedAt) && qt.updatedAt >= 0) ? Math.floor(qt.updatedAt) : 0
  };
  var cp = (s.courseProgress && typeof s.courseProgress === 'object' && !Array.isArray(s.courseProgress)) ? s.courseProgress : {};
  var cleanLessons = Array.isArray(cp.completedLessons)
    ? Array.from(new Set(cp.completedLessons.filter(function (x) { return typeof x === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(x); }))).slice(0, 100)
    : [];
  var cleanQuiz = {};
  if (cp.quizScores && typeof cp.quizScores === 'object' && !Array.isArray(cp.quizScores)) {
    Object.keys(cp.quizScores).slice(0, 100).forEach(function (k) {
      if (/^[a-zA-Z0-9_-]{1,64}$/.test(k)) {
        var v = Math.floor(Number(cp.quizScores[k]) || 0);
        cleanQuiz[k] = Math.max(0, Math.min(100, v));
      }
    });
  }
  s.courseProgress = {
    completedLessons: cleanLessons,
    quizScores: cleanQuiz,
    updatedAt: (typeof cp.updatedAt === 'number' && isFinite(cp.updatedAt) && cp.updatedAt >= 0) ? Math.floor(cp.updatedAt) : 0
  };
  s.spiritualDiary = Array.isArray(s.spiritualDiary)
    ? s.spiritualDiary.filter(function (d) { return d && typeof d === 'object' && typeof d.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(d.id); }).slice(0, 200).map(function (d) {
        return {
          id: d.id,
          ts: (typeof d.ts === 'number' && isFinite(d.ts) && d.ts > 0) ? Math.floor(d.ts) : Date.now(),
          updatedAt: (typeof d.updatedAt === 'number' && isFinite(d.updatedAt) && d.updatedAt >= 0) ? Math.floor(d.updatedAt) : 0,
          category: (['gratitude', 'reflection', 'dua', 'sabr'].indexOf(d.category) >= 0) ? d.category : 'reflection',
          title: typeof d.title === 'string' ? d.title.slice(0, 160) : '',
          text: typeof d.text === 'string' ? d.text.slice(0, 4000) : ''
        };
      })
    : [];
  s.diaryPinHash = (typeof s.diaryPinHash === 'string' && /^v1:[a-f0-9]{16,64}:[a-f0-9]{64}$/.test(s.diaryPinHash)) ? s.diaryPinHash : '';

  // Миграция устаревшего полного массива s.quran -> компактный quranProgress + свежая гидратация из DEFAULT_QURAN
  var extractedProgress = {};
  if (s.quranProgress && typeof s.quranProgress === 'object' && !Array.isArray(s.quranProgress)) {
    Object.keys(s.quranProgress).forEach(function (id) {
      var val = s.quranProgress[id];
      if (val && val.learned) extractedProgress[id] = { learned: true, learnedAt: val.learnedAt || '' };
    });
  }
  if (Array.isArray(s.quran)) {
    s.quran.forEach(function (q) {
      if (q && q.id && q.learned) {
        extractedProgress[q.id] = { learned: true, learnedAt: q.learnedAt || '' };
      }
    });
  }
  s.quranProgress = extractedProgress;
  s.quran = hydrateQuranFromProgress(extractedProgress);

  if (!s.migrations.sanitizeIds_v1) {
    const validId = (id) => (typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id));
    s.tasbihs = s.tasbihs.filter(t => t && typeof t === 'object' && validId(t.id));
    s.duas = s.duas.filter(d => d && typeof d === 'object' && validId(d.id));
    s.hadiths = s.hadiths.filter(h => h && typeof h === 'object' && validId(h.id));
    s.favorites = s.favorites.filter(id => validId(id));
    s.bookmarks = s.bookmarks.filter(b => b && typeof b === 'object' && validId(b.id) && validId(b.quranId));
    s.migrations.sanitizeIds_v1 = true;
  }

  if (!s.migrations.addedTawhid && TAWHID_TASBIH) { if (!s.tasbihs.some(t => t.id === 'tawhid')) s.tasbihs.unshift(cloneData(TAWHID_TASBIH)); s.migrations.addedTawhid = true; }
  if (!s.migrations.addedIstighfar && ISTIGHFAR_TASBIH) { if (!s.tasbihs.some(t => t.id === 'istighfar')) s.tasbihs.splice(1, 0, cloneData(ISTIGHFAR_TASBIH)); s.migrations.addedIstighfar = true; }
  if (!s.migrations.addedDuas) { const ids = new Set(s.duas.map(d => d.id)); for (const d of DEFAULT_DUAS) if (!ids.has(d.id)) s.duas.push(cloneData(d)); s.migrations.addedDuas = true; }
  if (!s.migrations.addedHadiths) { const ids = new Set(s.hadiths.map(h => h.id)); for (const h of DEFAULT_HADITHS) if (!ids.has(h.id)) s.hadiths.push(cloneData(h)); s.migrations.addedHadiths = true; }

  // Удаление устаревших кэшей таджвида из localStorage (теперь используются офлайн-чанки в RAM)
  if (!s.migrations.tajweedOfflineChunks_v1) {
    try {
      var staleKeys = store.keys().filter(function (lk) { return lk && lk.indexOf('iqra_tajweed') === 0; });
      staleKeys.forEach(function (k) { store.removeItem(k); });
    } catch (e) {}
    s.migrations.tajweedCacheFix_v3 = true;
    s.migrations.tajweedCacheFix_v4 = true;
    s.migrations.tajweedCacheFix_v5 = true;
    s.migrations.tajweedOfflineChunks_v1 = true;
  }

  /* Единый источник контента для дуа и хадисов (прогресс learned сохраняется) */
  (function canonicalizeContent() {
    function sync(list, defaults) {
      var prev = new Map((Array.isArray(list) ? list : [])
        .filter(function (x) { return x && typeof x === 'object' && x.id; })
        .map(function (x) { return [x.id, x]; }));
      var defIds = new Set(defaults.map(function (d) { return d.id; }));
      var out = defaults.map(function (d) {
        var item = cloneData(d);
        var p = prev.get(d.id);
        if (p) item.learned = !!p.learned;
        return item;
      });
      prev.forEach(function (x, id) { if (!defIds.has(id)) out.push(x); });
      return out;
    }
    if (Array.isArray(DEFAULT_DUAS) && DEFAULT_DUAS.length) s.duas = sync(s.duas, DEFAULT_DUAS);
    if (Array.isArray(DEFAULT_HADITHS) && DEFAULT_HADITHS.length) s.hadiths = sync(s.hadiths, DEFAULT_HADITHS);
    if (typeof DEFAULT_TASBIHS !== 'undefined' && Array.isArray(DEFAULT_TASBIHS) && DEFAULT_TASBIHS.length && Array.isArray(s.tasbihs)) {
      var defTasbihById = new Map(DEFAULT_TASBIHS.map(function (t) { return [t.id, t]; }));
      s.tasbihs.forEach(function (t) {
        if (!t || !t.id) return;
        var defT = defTasbihById.get(t.id);
        if (defT && defT.dalil) t.dalil = defT.dalil;
      });
    }
    if (s.settings) delete s.settings.sound;
  })();

  if (typeof IqraPersonalDhikr !== 'undefined' && typeof IqraPersonalDhikr.seedInitialSelectionsIfExistingUser === 'function') {
    IqraPersonalDhikr.seedInitialSelectionsIfExistingUser(s);
  }

  s.migrations.quran_v15 = true;
  s.migrations.quran_v16 = true;
  s.migrations.compactQuran_v1 = true;

  // Перезаписываем в компактном виде, если старый ключ ещё держал полный текст 25/114 сур
  try {
    var existingRaw = store.getItem(STORAGE_KEY);
    if (existingRaw && existingRaw.indexOf('"quran":[') !== -1) {
      store.setItem(STORAGE_KEY, JSON.stringify(serializeCompactState(s)));
    }
  } catch (e) {}

  return s;
}

let _saveTimer = null;
var _resetInProgress = false;
function markResetInProgress(flag) {
  _resetInProgress = !!flag;
  if (_resetInProgress && _saveTimer) {
    clearTimeout(_saveTimer);
    _saveTimer = null;
  }
  if (typeof window !== 'undefined') window.__iqraResetInProgress = _resetInProgress;
}
if (typeof window !== 'undefined') window.markResetInProgress = markResetInProgress;

function saveNow() {
  if (_resetInProgress || (typeof window !== 'undefined' && window.__iqraResetInProgress)) return;
  if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = null; }
  pruneHistory();
  var appState = (typeof state !== 'undefined' && state) || (typeof window !== 'undefined' && window.state);
  var compact = serializeCompactState(appState);
  if (appState && compact && compact.quranProgress) {
    appState.quranProgress = compact.quranProgress;
    if (Array.isArray(appState.quran) && appState.quran.length) {
      appState.quran.forEach(function (q) {
        if (q && q.id && compact.quranProgress[q.id]) {
          q.learned = true;
          if (!q.learnedAt && compact.quranProgress[q.id].learnedAt) q.learnedAt = compact.quranProgress[q.id].learnedAt;
        }
      });
    }
  }
  var store = _safeStore();
  try {
    var payload = JSON.stringify(compact);
    if (typeof IqraPlatform !== 'undefined' && IqraPlatform && IqraPlatform.safeStorage) {
      store.setItem(STORAGE_KEY, payload);
    } else {
      localStorage.setItem(STORAGE_KEY, payload);
    }
    if (typeof IqraIdbMirror !== 'undefined' && IqraIdbMirror && typeof IqraIdbMirror.saveMirror === 'function') {
      IqraIdbMirror.saveMirror(payload);
      if (typeof IqraIdbMirror.requestPersistentStorage === 'function') {
        IqraIdbMirror.requestPersistentStorage();
      }
    }
  } catch (e) {
    if (e && (e.name === 'QuotaExceededError' || e.code === 22)) {
      if (typeof showMarkToast === 'function') {
        showMarkToast('Хранилище заполнено. Сохраните бэкап и очистите старую историю.', 4500);
      }
    }
  }
  const ind = document.getElementById('save-indicator');
  if (ind) ind.classList.remove('active');
}

function migrateData() {
  if (!state || !state.migrations || state.migrations.tagsAdded === true) return;
  let changed = false;
  if (Array.isArray(state.duas)) {
    state.duas.forEach(item => {
      if (!Array.isArray(item.tags)) { item.tags = []; changed = true; }
    });
  }
  if (Array.isArray(state.hadiths)) {
    state.hadiths.forEach(item => {
      if (!Array.isArray(item.tags)) { item.tags = []; changed = true; }
    });
  }
  state.migrations.tagsAdded = true;
  if (changed) saveNow();
}

function save() {
  if (_resetInProgress || (typeof window !== 'undefined' && window.__iqraResetInProgress)) return;
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(saveNow, 500);
  const ind = document.getElementById('save-indicator');
  if (ind) ind.classList.add('active');
}

function pruneHistory() {
  if (!state || !state.history || typeof state.history !== 'object') return;
  const keys = Object.keys(state.history);
  if (keys.length > LIMITS.historyDays || keys.length > LIMITS.history) {
    keys.sort();
    let toRemove = [];
    if (keys.length > LIMITS.historyDays) toRemove = keys.slice(0, keys.length - LIMITS.historyDays);
    const remaining = keys.filter(k => toRemove.indexOf(k) < 0);
    if (remaining.length > LIMITS.history) toRemove = toRemove.concat(remaining.slice(0, remaining.length - LIMITS.history));
    toRemove.forEach(k => { delete state.history[k]; });
  }
  try {
    var quoteKeys = _safeStore().keys().filter(function (qk) { return qk && qk.indexOf('iqra_quote_') === 0; });
    if (quoteKeys.length > 7) {
      quoteKeys.sort();
      quoteKeys.slice(0, quoteKeys.length - 7).forEach(function (k) { _safeStore().removeItem(k); });
    }
  } catch (e) {}
}

function pad(n) { return n < 10 ? '0' + n : '' + n; }
function todayKey() { return dateKey(new Date()); }
function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function getById(id) { return state.tasbihs.find(t => t.id === id); }
function getDuaById(id) { return state.duas.find(d => d.id === id); }
function getHadithById(id) { return state.hadiths.find(h => h.id === id); }
function getQuranById(id) { return state.quran.find(q => q.id === id); }

function formatHijri(date) {
  try {
    const MONTHS = ['мухаррам', 'сафар', 'раби аль-авваль', 'раби ас-сани', 'джумада аль-уля', 'джумада ас-сания', 'раджаб', 'шаабан', 'рамадан', 'шавваль', 'зуль-када', 'зуль-хиджа'];
    const parts = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(date);
    let d = 1, m = 1, y = 1;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.type === 'day') d = parseInt(p.value, 10) || 1;
      else if (p.type === 'month') m = parseInt(p.value, 10) || 1;
      else if (p.type === 'year') y = parseInt(p.value, 10) || 1;
    }
    const monthName = MONTHS[m - 1] || '';
    return d + ' ' + monthName + ' ' + y + ' г. х.';
  } catch (e) { return ''; }
}

function formatHijriRange(year, monthIndex) {
  try {
    const start = new Date(year, monthIndex, 1);
    const end = new Date(year, monthIndex + 1, 0);
    const MONTHS = ['мухаррам', 'сафар', 'раби аль-авваль', 'раби ас-сани', 'джумада аль-уля', 'джумада ас-сания', 'раджаб', 'шаабан', 'рамадан', 'шавваль', 'зуль-када', 'зуль-хиджа'];
    const fmt = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
    const parse = (dt) => {
      let d = 1, m = 1, y = 1;
      for (const p of fmt.formatToParts(dt)) {
        if (p.type === 'day') d = parseInt(p.value, 10) || 1;
        else if (p.type === 'month') m = parseInt(p.value, 10) || 1;
        else if (p.type === 'year') y = parseInt(p.value, 10) || 1;
      }
      return { d, m, y, mn: MONTHS[m - 1] || '' };
    };
    const a = parse(start);
    const b = parse(end);
    if (a.y === b.y && a.m === b.m) {
      return a.d + '–' + b.d + ' ' + a.mn + ' ' + a.y + ' г. х.';
    }
    if (a.y === b.y) {
      return a.d + ' ' + a.mn + ' — ' + b.d + ' ' + b.mn + ' ' + b.y + ' г. х.';
    }
    return a.d + ' ' + a.mn + ' ' + a.y + ' — ' + b.d + ' ' + b.mn + ' ' + b.y + ' г. х.';
  } catch (e) {
    return formatHijri(new Date(year, monthIndex, 15));
  }
}

function isFavorite(id) { return Array.isArray(state.favorites) && state.favorites.includes(id); }
function toggleFavorite(id) {
  if (!Array.isArray(state.favorites)) state.favorites = [];
  const i = state.favorites.indexOf(id);
  if (i >= 0) {
    state.favorites.splice(i, 1);
    trackEvent('fav_off/' + id, 'Убрано из избранного: ' + id);
    if (typeof showMarkToast === 'function') showMarkToast('Удалено из избранного');
  } else {
    state.favorites.push(id);
    trackEvent('fav_on/' + id, 'В избранное: ' + id);
    if (typeof showMarkToast === 'function') showMarkToast('Сохранено в избранное');
  }
  if (typeof IqraPlatform !== 'undefined' && IqraPlatform && IqraPlatform.safeVibrate) IqraPlatform.safeVibrate(15);
  save();
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function escAttr(s) { return esc(s).replace(/'/g, '&#39;'); }
function escNl(s) { return esc(s).replace(/\n/g, '<br>'); }
function escRich(s) { return esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>'); }

function renderTagLinks(text) {
  if (!text) return '';
  const parts = String(text).split(/(\[\[[^\]]+\]\])/g);
  return parts.map(part => {
    const match = part.match(/^\[\[([^\]]+)\]\]$/);
    if (match) {
      const tag = match[1].trim();
      if (ALL_TAGS.includes(tag)) {
        return `<span class="gold-link" data-tag="${escAttr(tag)}">${esc(tag)}</span>`;
      }
    }
    return esc(part);
  }).join('');
}

function transcriptionNote() {
  return `<div class="transcription-note"><svg class="ico ico-sm tn-icon"><use href="#i-info"/></svg><div>Транскрипция передаёт лишь <b>примерное произношение</b> и не отражает всех тонкостей арабского. Для правильного чтения следует изучить <b>таджвид</b>.</div></div>`;
}

function addToHistory(id, n) {
  const k = todayKey();
  if (!state.history[k]) state.history[k] = { total: 0, byId: {} };
  state.history[k].total += n;
  state.history[k].byId[id] = (state.history[k].byId[id] || 0) + n;
}
function usageCount(id) { let n = 0; for (const k in state.history) n += state.history[k].byId[id] || 0; return n; }
function todayCountFor(id) { const t = state.history[todayKey()]; return t && t.byId[id] ? t.byId[id] : 0; }
function saveLastRead(type, id) { state.settings.lastRead = { type: type, id: id, ts: Date.now() }; save(); }

function normalizeArabic(s) {
  return String(s || '')
    .replace(/[\u064B-\u065F\u0610-\u061A\u0670\u06D6-\u06ED\u0640\u06DD]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0626/g, '\u064A')
    .replace(/\s+/g, ' ')
    .trim();
}
function parseAyahs(item) {
  if (!item) return [];
  const ar = (item.arabic || '').split('\n').map(s => s.trim()).filter(Boolean);
  const tr = (item.transcription || '').split('\n').map(s => s.trim()).filter(Boolean);
  const trn = (item.translation || '').split('\n').map(s => s.trim()).filter(Boolean);
  const isSurah = item.type === 'surah';
  let perLineNum = null;
  if (!isSurah && item.number) {
    const m = String(item.number).match(/^(\d+):(\d+)(?:-(\d+))?$/);
    if (m) {
      const surahN = m[1], start = parseInt(m[2], 10);
      perLineNum = ar.map((_, i) => surahN + ':' + (start + i));
    }
  }
  return ar.map((line, i) => ({
    num: isSurah ? (i + 1) : (perLineNum ? perLineNum[i] : (item.number || '')),
    ar: line.replace(/\s+/g, ' ').trim(), tr: tr[i] || '', trn: trn[i] || ''
  }));
}
function perLineNumbered(item) {
  if (!item || item.type === 'surah' || !item.number) return false;
  return /^\d+:\d+(?:-\d+)?$/.test(String(item.number));
}
function ayahMarker(n) {
  var num = (typeof n === 'number') ? n : parseInt(String(n).replace(/[^\d]/g, ''), 10);
  if (!num || num < 1 || num > 999) return '';
  var ar = '٠١٢٣٤٥٦٧٨٩';
  var s = String(num).split('').map(function (d) { return ar[+d]; }).join('');
  return '\u06DD' + s;
}

function debounce(fn, wait) {
  let t = null;
  return function () {
    const ctx = this;
    const args = arguments;
    if (t) clearTimeout(t);
    t = setTimeout(function () { t = null; fn.apply(ctx, args); }, wait);
  };
}

function calculateStreak() {
  let streak = 0;
  let d = new Date();
  if (!state.history[todayKey()] || state.history[todayKey()].total === 0) {
    d.setDate(d.getDate() - 1);
  }
  while (true) {
    const key = dateKey(d);
    if (state.history[key] && state.history[key].total > 0) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}
function formatDateShort(key) {
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return '';
  const [y, m, d] = key.split('-');
  return `${parseInt(d)} ${['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'][parseInt(m) - 1]} ${y}`;
}
