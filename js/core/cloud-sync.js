"use strict";

/* ============================================================
   CLOUD-SYNC.JS — Нативная облачная синхронизация Икра+ (Firestore)
   Путь документа: /users/{uid}/sync/primary
   Только нативные Maps / Lists / примитивы (без JSON.stringify-блобов).
   ============================================================ */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IqraCloudSync = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  var MAX_STR = 4000;
  var ALLOWED_SYNC_KEYS = [
    'ownerUid', 'schema', 'clientUpdatedAt', 'createdAt', 'updatedAt',
    'quranProgress', 'favorites', 'bookmarks', 'history', 'customTasbihs',
    'srsCards', 'tadabburNotes', 'hifzWeakSpots', 'qadaTracker',
    'courseProgress', 'spiritualDiary', 'diaryPinHash', 'settings'
  ];

  function _stripUndefined(val, depth) {
    if ((depth || 0) > 15) return null;
    if (val === undefined || val === null) return null;
    if (typeof val === 'number') return isFinite(val) ? val : 0;
    if (typeof val === 'boolean') return val;
    if (typeof val === 'string') return val.slice(0, MAX_STR);
    if (Array.isArray(val)) {
      var arr = [];
      for (var i = 0; i < val.length; i++) {
        if (val[i] === undefined) continue;
        arr.push(_stripUndefined(val[i], (depth || 0) + 1));
      }
      return arr;
    }
    if (typeof val === 'object') {
      var out = {};
      Object.keys(val).forEach(function (k) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
        if (val[k] === undefined) return;
        out[k] = _stripUndefined(val[k], (depth || 0) + 1);
      });
      return out;
    }
    return null;
  }

  function _cleanId(s) {
    return (typeof s === 'string' && /^[a-zA-Z0-9_:-]{1,100}$/.test(s)) ? s : '';
  }

  function buildSyncDocumentPayload(appState, uid, opts) {
    var options = opts || {};
    var arch = (typeof IqraArchitecture !== 'undefined') ? IqraArchitecture : (root && root.IqraArchitecture);
    var snap = (arch && arch.IqraSync && typeof arch.IqraSync.extractUserSnapshot === 'function')
      ? arch.IqraSync.extractUserSnapshot(appState || {})
      : Object.assign({}, appState || {});

    var qProg = {};
    if (snap.quranProgress && typeof snap.quranProgress === 'object') {
      Object.keys(snap.quranProgress).slice(0, 120).forEach(function (id) {
        var v = snap.quranProgress[id];
        if (_cleanId(id) && v && v.learned) {
          qProg[id] = { learned: true, learnedAt: String(v.learnedAt || '').slice(0, 20) };
        }
      });
    }

    var favs = Array.isArray(snap.favorites)
      ? snap.favorites.filter(function (id) { return !!_cleanId(id); }).slice(0, 1000)
      : [];

    var bms = Array.isArray(snap.bookmarks)
      ? snap.bookmarks.filter(function (b) { return b && _cleanId(b.id) && _cleanId(b.quranId); }).slice(0, 200).map(function (b) {
          return {
            id: String(b.id),
            quranId: String(b.quranId),
            ayahIdx: Math.max(0, Math.min(300, Math.floor(Number(b.ayahIdx) || 0))),
            label: String(b.label || '').slice(0, 80),
            ts: Math.max(0, Math.floor(Number(b.ts) || 0))
          };
        })
      : [];

    var hist = {};
    if (snap.history && typeof snap.history === 'object') {
      Object.keys(snap.history).sort().slice(-365).forEach(function (day) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
        var entry = snap.history[day];
        if (!entry || typeof entry !== 'object') return;
        var cleanById = {};
        if (entry.byId && typeof entry.byId === 'object') {
          Object.keys(entry.byId).slice(0, 200).forEach(function (tid) {
            if (_cleanId(tid)) cleanById[tid] = Math.max(0, Math.floor(Number(entry.byId[tid]) || 0));
          });
        }
        hist[day] = {
          total: Math.max(0, Math.floor(Number(entry.total) || 0)),
          byId: cleanById
        };
      });
    }

    var customTasbihs = Array.isArray(snap.customTasbihs)
      ? snap.customTasbihs.filter(function (t) { return t && _cleanId(t.id); }).slice(0, 200).map(function (t) {
          return _stripUndefined(t, 0);
        })
      : [];

    var srsCards = (snap.srsCards && typeof snap.srsCards === 'object' && !Array.isArray(snap.srsCards))
      ? _stripUndefined(snap.srsCards, 0)
      : {};

    var tadabburNotes = (snap.tadabburNotes && typeof snap.tadabburNotes === 'object' && !Array.isArray(snap.tadabburNotes))
      ? _stripUndefined(snap.tadabburNotes, 0)
      : {};

    var hifzWeakSpots = (snap.hifzWeakSpots && typeof snap.hifzWeakSpots === 'object' && !Array.isArray(snap.hifzWeakSpots))
      ? _stripUndefined(snap.hifzWeakSpots, 0)
      : {};

    var qt = (snap.qadaTracker && typeof snap.qadaTracker === 'object') ? snap.qadaTracker : {};
    var wp = Math.floor(Number(qt.weeklyPace) || 2);
    var qadaTracker = {
      fastsOwed: Math.max(0, Math.min(5000, Math.floor(Number(qt.fastsOwed) || 0))),
      fastsDone: Math.max(0, Math.min(5000, Math.floor(Number(qt.fastsDone) || 0))),
      weeklyPace: (wp >= 1 && wp <= 3) ? wp : 2,
      updatedAt: Math.max(0, Math.floor(Number(qt.updatedAt) || 0))
    };

    var cp = (snap.courseProgress && typeof snap.courseProgress === 'object') ? snap.courseProgress : {};
    var courseProgress = {
      completedLessons: Array.isArray(cp.completedLessons)
        ? cp.completedLessons.filter(function (x) { return typeof x === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(x); }).slice(0, 100)
        : [],
      quizScores: (cp.quizScores && typeof cp.quizScores === 'object') ? _stripUndefined(cp.quizScores, 0) : {},
      updatedAt: Math.max(0, Math.floor(Number(cp.updatedAt) || 0))
    };

    var spiritualDiary = Array.isArray(snap.spiritualDiary)
      ? snap.spiritualDiary.filter(function (d) { return d && _cleanId(d.id); }).slice(0, 200).map(function (d) {
          return {
            id: String(d.id),
            ts: Math.max(0, Math.floor(Number(d.ts) || Date.now())),
            updatedAt: Math.max(0, Math.floor(Number(d.updatedAt) || 0)),
            category: ['gratitude', 'reflection', 'dua', 'sabr'].indexOf(d.category) >= 0 ? d.category : 'reflection',
            title: String(d.title || '').slice(0, 160),
            text: String(d.text || '').slice(0, MAX_STR)
          };
        })
      : [];

    var diaryPinHash = (typeof snap.diaryPinHash === 'string' && /^v1:[a-f0-9]{16,64}:[a-f0-9]{64}$/.test(snap.diaryPinHash))
      ? snap.diaryPinHash
      : '';

    var settings = (snap.settings && typeof snap.settings === 'object') ? _stripUndefined(snap.settings, 0) : {};

    var payload = {
      ownerUid: String(uid || ''),
      schema: 2,
      clientUpdatedAt: Math.max(1, Math.floor(Number(snap.updatedAt || Date.now()))),
      createdAt: options.createdAt || null,
      updatedAt: options.updatedAt || null,
      quranProgress: qProg,
      favorites: favs,
      bookmarks: bms,
      history: hist,
      customTasbihs: customTasbihs,
      srsCards: srsCards,
      tadabburNotes: tadabburNotes,
      hifzWeakSpots: hifzWeakSpots,
      qadaTracker: qadaTracker,
      courseProgress: courseProgress,
      spiritualDiary: spiritualDiary,
      diaryPinHash: diaryPinHash,
      settings: settings
    };
    return payload;
  }

  function _applyMergedSnapshotToState(merged) {
    if (!merged || typeof root.state === 'undefined' || !root.state) return;
    var st = root.state;
    st.quranProgress = merged.quranProgress || {};
    if (typeof hydrateQuranFromProgress === 'function') {
      st.quran = hydrateQuranFromProgress(st.quranProgress);
    }
    st.favorites = Array.isArray(merged.favorites) ? merged.favorites : [];
    st.bookmarks = Array.isArray(merged.bookmarks) ? merged.bookmarks : [];
    st.history = (typeof sanitizeHistory === 'function') ? sanitizeHistory(merged.history) : (merged.history || {});

    var customs = Array.isArray(merged.customTasbihs) ? merged.customTasbihs : [];
    var baseTasbihs = (Array.isArray(st.tasbihs) ? st.tasbihs : []).filter(function (t) { return t && !t.custom; });
    st.tasbihs = baseTasbihs.concat(customs);

    st.srsCards = merged.srsCards || {};
    st.tadabburNotes = merged.tadabburNotes || {};
    st.hifzWeakSpots = merged.hifzWeakSpots || {};
    st.qadaTracker = merged.qadaTracker || { fastsOwed: 0, fastsDone: 0, updatedAt: 0 };
    st.courseProgress = merged.courseProgress || { completedLessons: [], quizScores: {}, updatedAt: 0 };
    st.spiritualDiary = Array.isArray(merged.spiritualDiary) ? merged.spiritualDiary : [];
    st.diaryPinHash = (typeof merged.diaryPinHash === 'string' && /^v1:[a-f0-9]{16,64}:[a-f0-9]{64}$/.test(merged.diaryPinHash))
      ? merged.diaryPinHash
      : '';

    if (merged.settings && typeof merged.settings === 'object') {
      var nextSet = Object.assign({}, st.settings || {}, merged.settings);
      nextSet.syncPrefs = Object.assign({}, nextSet.syncPrefs || {}, { lastCloudSyncAt: Date.now() });
      st.settings = (typeof sanitizeSettings === 'function') ? sanitizeSettings(nextSet) : nextSet;
    }
    if (typeof saveNow === 'function') saveNow();
    if (typeof applyTheme === 'function') applyTheme();
    if (typeof applyArFont === 'function' && st.settings) applyArFont(st.settings.arFont);
    if (typeof setArSize === 'function' && st.settings) setArSize(st.settings.arSize);
    if (typeof renderDashboard === 'function') renderDashboard();
    if (typeof renderTasbih === 'function') renderTasbih();
    if (typeof renderQuranList === 'function') renderQuranList();
    if (typeof renderProgress === 'function') renderProgress();
  }

  async function _ensureAuthedClient() {
    var hasPro = (typeof IqraAccess !== 'undefined' && typeof IqraAccess.canUse === 'function')
      ? !!(IqraAccess.canUse('pro_cloud_sync') || {}).allowed
      : (typeof IqraDevAccess !== 'undefined' && IqraDevAccess.hasProAccess());
    if (!hasPro) {
      return { ok: false, reason: 'pro_required' };
    }
    if (typeof window !== 'undefined' && typeof window._ensureDevTokenClient === 'function') {
      await window._ensureDevTokenClient();
    }
    var client = root && root.IqraDevTokenClient;
    if (!client || typeof client.getSdkContext !== 'function') {
      return { ok: false, reason: 'sdk_unavailable' };
    }
    var ctx = await client.getSdkContext();
    var user = ctx && ctx.auth ? ctx.auth.currentUser : null;
    if (!user || !user.emailVerified) {
      return { ok: false, reason: 'auth_required', ctx: ctx, client: client };
    }
    return { ok: true, ctx: ctx, user: user, client: client };
  }

  async function syncWithFirestore(opts) {
    var options = opts || {};
    var authRes = await _ensureAuthedClient();
    if (!authRes.ok) return authRes;

    var ctx = authRes.ctx;
    var user = authRes.user;
    var fs = ctx.fbFs;
    var docPath = 'users/' + user.uid + '/sync/primary';
    var ref = fs.doc(ctx.db, 'users', user.uid, 'sync', 'primary');
    var arch = (typeof IqraArchitecture !== 'undefined') ? IqraArchitecture : (root && root.IqraArchitecture);
    var localSnap = (arch && arch.IqraSync)
      ? arch.IqraSync.extractUserSnapshot(root.state || {})
      : {};

    var remoteSnap = null;
    var remoteData = null;
    try {
      remoteSnap = await fs.getDoc(ref);
      if (remoteSnap && remoteSnap.exists()) {
        remoteData = remoteSnap.data();
      }
    } catch (err) {
      if (authRes.client && typeof authRes.client.handleFirestoreError === 'function') {
        authRes.client.handleFirestoreError(err, authRes.client.OperationType.GET, docPath);
      }
      throw err;
    }

    var merged = remoteData && arch && arch.IqraSync
      ? arch.IqraSync.mergeUserSnapshots(localSnap, remoteData)
      : localSnap;

    _applyMergedSnapshotToState(merged);

    if (options.pullOnly && remoteData) {
      return { ok: true, pulled: true, syncedAt: Date.now() };
    }

    var isCreate = !(remoteSnap && remoteSnap.exists());
    var payload = buildSyncDocumentPayload(root.state || {}, user.uid, {
      createdAt: isCreate ? fs.serverTimestamp() : remoteData.createdAt,
      updatedAt: fs.serverTimestamp()
    });

    try {
      await fs.setDoc(ref, payload);
    } catch (err) {
      if (authRes.client && typeof authRes.client.handleFirestoreError === 'function') {
        authRes.client.handleFirestoreError(
          err,
          isCreate ? authRes.client.OperationType.CREATE : authRes.client.OperationType.UPDATE,
          docPath
        );
      }
      throw err;
    }

    return { ok: true, created: isCreate, pulled: !!remoteData, syncedAt: Date.now() };
  }

  return {
    ALLOWED_SYNC_KEYS: ALLOWED_SYNC_KEYS,
    buildSyncDocumentPayload: buildSyncDocumentPayload,
    syncNow: function () { return syncWithFirestore({ pullOnly: false }); },
    pullAndMerge: function () { return syncWithFirestore({ pullOnly: true }); }
  };
});
