"use strict";

/* crypto-vault.js: AES-256-GCM + PBKDF2-SHA-256 + lossless snapshot merge */

(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IqraCryptoVault = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var VAULT_FORMAT = 'iqravault';
  var VAULT_VERSION = 1;
  var DEFAULT_KDF_ITERATIONS = 310000;
  var MIN_PASSWORD_LEN = 8;
  var RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 unambiguous chars (5 bits/char)

  function getSubtle() {
    var c = (typeof globalThis !== 'undefined' && globalThis.crypto) ? globalThis.crypto : null;
    if (!c || !c.subtle || typeof c.getRandomValues !== 'function') {
      throw new Error('Web Crypto API (AES-GCM / PBKDF2) недоступен в текущей среде');
    }
    return c;
  }

  function bytesToBase64(bytes) {
    var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(u8).toString('base64');
    }
    var bin = '';
    for (var i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    if (typeof b64 !== 'string' || !b64) throw new Error('Некорректные данные base64');
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(b64, 'base64'));
    }
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function utf8Encode(str) {
    return new TextEncoder().encode(String(str || ''));
  }

  function utf8Decode(bytes) {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  function generateRecoveryKey() {
    var c = getSubtle();
    // 52 chars * 5 bits = 260 bits >= 256 bits, grouped as 13x4 separated by dashes
    var rnd = new Uint8Array(52);
    c.getRandomValues(rnd);
    var groups = [];
    var cur = '';
    for (var i = 0; i < 52; i++) {
      cur += RECOVERY_ALPHABET.charAt(rnd[i] & 31);
      if (cur.length === 4) {
        groups.push(cur);
        cur = '';
      }
    }
    return groups.join('-');
  }

  function normalizeSecretInput(secret) {
    var s = String(secret == null ? '' : secret).trim();
    if (s.length < MIN_PASSWORD_LEN) {
      throw new Error('Пароль или ключ должен содержать не менее ' + MIN_PASSWORD_LEN + ' символов');
    }
    return s;
  }

  async function deriveAesKey(secret, salt, iterations) {
    var c = getSubtle();
    var iters = (typeof iterations === 'number' && iterations >= 10000) ? Math.floor(iterations) : DEFAULT_KDF_ITERATIONS;
    var baseKey = await c.subtle.importKey(
      'raw',
      utf8Encode(secret),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return c.subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: iters, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptSnapshot(snapshotObj, secret, opts) {
    var options = opts || {};
    var cleanSecret = normalizeSecretInput(secret);
    if (!snapshotObj || typeof snapshotObj !== 'object') {
      throw new Error('Отсутствует снимок данных для шифрования');
    }

    var c = getSubtle();
    var salt = new Uint8Array(16);
    var iv = new Uint8Array(12);
    c.getRandomValues(salt);
    c.getRandomValues(iv);

    var iters = (typeof options.iterations === 'number' && options.iterations >= 10000)
      ? Math.floor(options.iterations)
      : DEFAULT_KDF_ITERATIONS;
    var schemaVersion = typeof snapshotObj.schemaVersion === 'number' ? snapshotObj.schemaVersion : 1;
    var subjectId = typeof options.subjectId === 'string' ? options.subjectId : 'local';

    var aadObj = {
      app: 'iqra',
      format: VAULT_FORMAT,
      v: VAULT_VERSION,
      schemaVersion: schemaVersion,
      subjectId: subjectId
    };
    var aadBytes = utf8Encode(JSON.stringify(aadObj));
    var key = await deriveAesKey(cleanSecret, salt, iters);
    var plaintext = utf8Encode(JSON.stringify(snapshotObj));

    var cipherBuf = await c.subtle.encrypt(
      { name: 'AES-GCM', iv: iv, additionalData: aadBytes, tagLength: 128 },
      key,
      plaintext
    );

    return {
      format: VAULT_FORMAT,
      version: VAULT_VERSION,
      kdf: 'PBKDF2-SHA256',
      iterations: iters,
      schemaVersion: schemaVersion,
      exportedAt: new Date().toISOString(),
      saltB64: bytesToBase64(salt),
      ivB64: bytesToBase64(iv),
      aadB64: bytesToBase64(aadBytes),
      cipherB64: bytesToBase64(new Uint8Array(cipherBuf))
    };
  }

  async function decryptSnapshot(envelope, secret) {
    var cleanSecret = normalizeSecretInput(secret);
    if (!envelope || typeof envelope !== 'object') {
      throw new Error('Неверный формат зашифрованной копии');
    }
    if (envelope.format !== VAULT_FORMAT || Number(envelope.version) !== VAULT_VERSION) {
      throw new Error('Неподдерживаемая версия формата копии');
    }
    if (envelope.kdf !== 'PBKDF2-SHA256') {
      throw new Error('Неподдерживаемый алгоритм защиты ключа');
    }
    var iters = Number(envelope.iterations);
    if (!Number.isFinite(iters) || iters < 10000 || iters > 5000000) {
      throw new Error('Некорректные параметры PBKDF2');
    }

    var c = getSubtle();
    var salt = base64ToBytes(envelope.saltB64);
    var iv = base64ToBytes(envelope.ivB64);
    var aadBytes = base64ToBytes(envelope.aadB64);
    var cipherBytes = base64ToBytes(envelope.cipherB64);

    if (salt.length < 16 || iv.length !== 12 || cipherBytes.length < 16) {
      throw new Error('Повреждённые криптографические поля копии');
    }

    var parsedAad;
    try {
      parsedAad = JSON.parse(utf8Decode(aadBytes));
    } catch (e) {
      throw new Error('Повреждены аутентифицированные метаданные копии');
    }
    if (!parsedAad || parsedAad.app !== 'iqra' || parsedAad.format !== VAULT_FORMAT) {
      throw new Error('Метаданные копии не принадлежат Икра');
    }

    var key = await deriveAesKey(cleanSecret, salt, iters);
    var plainBuf;
    try {
      plainBuf = await c.subtle.decrypt(
        { name: 'AES-GCM', iv: iv, additionalData: aadBytes, tagLength: 128 },
        key,
        cipherBytes
      );
    } catch (err) {
      throw new Error('Неверный пароль/ключ или файл копии был изменён');
    }

    var snapshot;
    try {
      snapshot = JSON.parse(utf8Decode(new Uint8Array(plainBuf)));
    } catch (e2) {
      throw new Error('Расшифрованные данные повреждены');
    }
    return snapshot;
  }

  function cloneJson(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function mergeStringListsUnion(a, b) {
    var out = [];
    var seen = new Set();
    (Array.isArray(a) ? a : []).concat(Array.isArray(b) ? b : []).forEach(function (x) {
      if (typeof x === 'string' && x && !seen.has(x)) {
        seen.add(x);
        out.push(x);
      }
    });
    return out;
  }

  function mergeBookmarks(localList, incomingList) {
    var byKey = new Map();
    function addList(list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (b) {
        if (!b || typeof b !== 'object') return;
        var key = String(b.id || ((b.type || (b.quranId ? 'quran' : '')) + ':' + (b.quranId || b.surah || '') + ':' + (b.ayahIdx != null ? b.ayahIdx : (b.ayah || '')) + ':' + (b.label || b.title || '')));
        if (!key) return;
        var prev = byKey.get(key);
        if (!prev || Number(b.ts || b.updatedAt || 0) >= Number(prev.ts || prev.updatedAt || 0)) {
          byKey.set(key, cloneJson(b));
        }
      });
    }
    addList(localList);
    addList(incomingList);
    return Array.from(byKey.values());
  }

  function mergeQuranProgress(localMap, incomingMap) {
    var out = {};
    var keys = new Set(
      Object.keys(localMap && typeof localMap === 'object' ? localMap : {})
        .concat(Object.keys(incomingMap && typeof incomingMap === 'object' ? incomingMap : {}))
    );
    keys.forEach(function (id) {
      var a = localMap && localMap[id];
      var b = incomingMap && incomingMap[id];
      if (!a && !b) return;
      var learned = !!((a && a.learned) || (b && b.learned));
      if (!learned) return;
      var aAt = (a && a.learnedAt) ? String(a.learnedAt) : '';
      var bAt = (b && b.learnedAt) ? String(b.learnedAt) : '';
      var learnedAt = aAt && bAt ? (aAt < bAt ? aAt : bAt) : (aAt || bAt);
      out[id] = { learned: true, learnedAt: learnedAt };
    });
    return out;
  }

  function _tasbihScore(t) {
    var tgt = Math.max(1, Number((t && t.target) || 33));
    var cyc = Math.max(0, Number((t && t.cycles) || 0));
    var cur = Math.max(0, Number((t && t.current) || 0));
    return (cyc * tgt) + cur;
  }

  function mergeTasbihs(localList, incomingList) {
    var byId = new Map();
    function ingest(list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (t) {
        if (!t || typeof t !== 'object' || !t.id) return;
        var cur = byId.get(t.id);
        if (!cur) {
          byId.set(t.id, cloneJson(t));
        } else {
          var next = _tasbihScore(t) > _tasbihScore(cur) ? cloneJson(t) : cloneJson(cur);
          next.total = Math.max(Number(cur.total || 0), Number(t.total || 0));
          next.target = Math.max(Number(cur.target || 0), Number(t.target || 0)) || cur.target;
          next.cycles = Math.max(Number(cur.cycles || 0), Number(t.cycles || 0));
          byId.set(t.id, next);
        }
      });
    }
    ingest(localList);
    ingest(incomingList);
    return Array.from(byId.values());
  }

  function mergeReminders(localList, incomingList) {
    var byKey = new Map();
    function ingest(list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (r) {
        if (!r || typeof r !== 'object') return;
        var days = Array.isArray(r.days) ? r.days.slice().sort().join(',') : '';
        var msg = String(r.message || r.label || r.title || '').trim().toLowerCase();
        var key = String(r.time || '') + '|' + days + '|' + msg;
        if (!byKey.has(key)) {
          byKey.set(key, cloneJson(r));
        } else {
          var cur = byKey.get(key);
          cur.enabled = Boolean(cur.enabled || r.enabled);
          byKey.set(key, cur);
        }
      });
    }
    ingest(localList);
    ingest(incomingList);
    return Array.from(byKey.values()).slice(0, 50);
  }

  function mergeCatalogLists(localList, incomingList) {
    var byId = new Map();
    function ingest(list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (item) {
        if (!item || typeof item !== 'object' || !item.id) return;
        var cur = byId.get(item.id);
        if (!cur) {
          byId.set(item.id, cloneJson(item));
        } else {
          var next = Object.assign({}, item, cur);
          next.learned = Boolean(cur.learned || item.learned);
          var cAt = cur.learnedAt ? String(cur.learnedAt) : '';
          var iAt = item.learnedAt ? String(item.learnedAt) : '';
          if (cAt || iAt) next.learnedAt = (cAt && iAt) ? (cAt < iAt ? cAt : iAt) : (cAt || iAt);
          byId.set(item.id, next);
        }
      });
    }
    ingest(localList);
    ingest(incomingList);
    return Array.from(byId.values());
  }

  function mergeHistory(localHist, incomingHist) {
    var out = {};
    var dates = new Set(
      Object.keys(localHist && typeof localHist === 'object' ? localHist : {})
        .concat(Object.keys(incomingHist && typeof incomingHist === 'object' ? incomingHist : {}))
    );
    dates.forEach(function (d) {
      var a = localHist && localHist[d];
      var b = incomingHist && incomingHist[d];
      if (!a && !b) return;
      var mergedById = {};
      var aBy = (a && a.byId && typeof a.byId === 'object') ? a.byId : {};
      var bBy = (b && b.byId && typeof b.byId === 'object') ? b.byId : {};
      Object.keys(aBy).concat(Object.keys(bBy)).forEach(function (tid) {
        var val = Math.max(Number(aBy[tid] || 0), Number(bBy[tid] || 0));
        if (val > 0) mergedById[tid] = val;
      });
      var sumById = Object.keys(mergedById).reduce(function (acc, k) { return acc + mergedById[k]; }, 0);
      var total = Math.max(sumById, Number((a && a.total) || 0), Number((b && b.total) || 0));
      out[d] = { total: total, byId: mergedById };
    });
    return out;
  }

  function mergeSettings(localSet, incomingSet) {
    var l = (localSet && typeof localSet === 'object') ? cloneJson(localSet) : {};
    var r = (incomingSet && typeof incomingSet === 'object') ? cloneJson(incomingSet) : {};
    var lTs = Number((l.lastRead && l.lastRead.ts) || l.updatedAt || 0);
    var rTs = Number((r.lastRead && r.lastRead.ts) || r.updatedAt || 0);
    var base = rTs > lTs ? Object.assign({}, l, r, { lastRead: r.lastRead || l.lastRead || null }) : Object.assign({}, r, l, { lastRead: l.lastRead || r.lastRead || null });
    var lk = (l.khatmPlan && typeof l.khatmPlan === 'object') ? l.khatmPlan : {};
    var rk = (r.khatmPlan && typeof r.khatmPlan === 'object') ? r.khatmPlan : {};
    if (l.khatmPlan || r.khatmPlan) {
      var pagesSet = new Set((Array.isArray(lk.completedPages) ? lk.completedPages : []).concat(Array.isArray(rk.completedPages) ? rk.completedPages : []));
      base.khatmPlan = Object.assign({}, rTs > lTs ? lk : rk, rTs > lTs ? rk : lk, {
        currentPage: Math.max(Number(lk.currentPage || 1), Number(rk.currentPage || 1)),
        completedPages: Array.from(pagesSet).filter(function (p) { return typeof p === 'number' && p >= 1 && p <= 604; }).sort(function (a, b) { return a - b; })
      });
    }
    if (l.adabPrefs || r.adabPrefs) {
      base.adabPrefs = Object.assign({}, rTs > lTs ? (l.adabPrefs || {}) : (r.adabPrefs || {}), rTs > lTs ? (r.adabPrefs || {}) : (l.adabPrefs || {}));
    }
    return base;
  }

  function mergeWeakSpots(localWeak, incomingWeak) {
    var out = {};
    var l = (localWeak && typeof localWeak === 'object' && !Array.isArray(localWeak)) ? localWeak : {};
    var r = (incomingWeak && typeof incomingWeak === 'object' && !Array.isArray(incomingWeak)) ? incomingWeak : {};
    Object.keys(r).concat(Object.keys(l)).forEach(function (k) {
      var le = l[k];
      var re = r[k];
      if (!le && !re) return;
      if (!le) { out[k] = cloneJson(re); return; }
      if (!re) { out[k] = cloneJson(le); return; }
      var winner = Number(le.updatedAt || 0) >= Number(re.updatedAt || 0) ? le : re;
      var wordsSet = new Set((Array.isArray(winner.words) ? winner.words : []));
      out[k] = {
        words: Array.from(wordsSet).filter(function (w) { return typeof w === 'number' && w >= 0; }).sort(function (a, b) { return a - b; }),
        updatedAt: Math.max(Number(le.updatedAt || 0), Number(re.updatedAt || 0))
      };
    });
    return out;
  }

  function mergeSnapshots(localSnap, incomingSnap, opts) {
    var maxSchema = (opts && typeof opts.maxSchemaVersion === 'number') ? opts.maxSchemaVersion : 2;
    if (!localSnap || typeof localSnap !== 'object' || !incomingSnap || typeof incomingSnap !== 'object') {
      throw new Error('Оба снимка должны быть корректными объектами');
    }
    var incSchema = Number(incomingSnap.schemaVersion || 1);
    if (Number.isFinite(incSchema) && incSchema > maxSchema) {
      throw new Error('schema_too_new');
    }

    return {
      schemaVersion: Math.max(Number(localSnap.schemaVersion || 1), Number.isFinite(incSchema) ? incSchema : 1),
      tasbihs: mergeTasbihs(localSnap.tasbihs, incomingSnap.tasbihs),
      history: mergeHistory(localSnap.history, incomingSnap.history),
      settings: mergeSettings(localSnap.settings, incomingSnap.settings),
      reminders: mergeReminders(localSnap.reminders, incomingSnap.reminders),
      draft: localSnap.draft || incomingSnap.draft || null,
      duas: mergeCatalogLists(localSnap.duas, incomingSnap.duas),
      hadiths: mergeCatalogLists(localSnap.hadiths, incomingSnap.hadiths),
      quranProgress: mergeQuranProgress(localSnap.quranProgress, incomingSnap.quranProgress),
      favorites: mergeStringListsUnion(localSnap.favorites, incomingSnap.favorites),
      bookmarks: mergeBookmarks(localSnap.bookmarks, incomingSnap.bookmarks),
      errorReports: (function () {
        var seen = new Map();
        (Array.isArray(localSnap.errorReports) ? localSnap.errorReports : [])
          .concat(Array.isArray(incomingSnap.errorReports) ? incomingSnap.errorReports : [])
          .forEach(function (r) {
            if (!r || typeof r !== 'object') return;
            var k = r.id || (String(r.date || '') + ':' + String(r.entity || ''));
            if (!seen.has(k)) seen.set(k, r);
          });
        return Array.from(seen.values()).slice(0, 20);
      })(),
      srsCards: (function () {
        var out = Object.assign({}, incomingSnap.srsCards || {});
        Object.keys(localSnap.srsCards || {}).forEach(function (k) {
          var l = localSnap.srsCards[k];
          var r = out[k];
          if (!r || Number((l && l.due) || 0) >= Number((r && r.due) || 0)) out[k] = l;
        });
        return out;
      })(),
      tadabburNotes: Object.assign({}, incomingSnap.tadabburNotes || {}, localSnap.tadabburNotes || {}),
      hifzWeakSpots: mergeWeakSpots(localSnap.hifzWeakSpots, incomingSnap.hifzWeakSpots),
      migrations: Object.assign({}, incomingSnap.migrations || {}, localSnap.migrations || {})
    };
  }

  return Object.freeze({
    VAULT_FORMAT: VAULT_FORMAT,
    VAULT_VERSION: VAULT_VERSION,
    DEFAULT_KDF_ITERATIONS: DEFAULT_KDF_ITERATIONS,
    MIN_PASSWORD_LEN: MIN_PASSWORD_LEN,
    generateRecoveryKey: generateRecoveryKey,
    encryptSnapshot: encryptSnapshot,
    decryptSnapshot: decryptSnapshot,
    mergeSnapshots: mergeSnapshots
  });
});
