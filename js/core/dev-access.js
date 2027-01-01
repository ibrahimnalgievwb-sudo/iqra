"use strict";

/* dev-access.js: installId, device secret, CSPRNG token gen, durable IDB mirror & in-memory verified session.
 * SECURITY:
 * - Zero plaintext tokens, hashes, or secret passcodes exist in this file.
 * - URL parameters (?debug=1) and localStorage flags (iqra_debug) NEVER grant access.
 * - Runtime Developer & Pro privileges live strictly in closure memory and are only
 *   unlocked after Firebase Auth + Firestore atomic device-slot verification.
 * - Session pointer (SHA-256 hash only) persists across reloads/offline/transient sign-outs
 *   so users never need to re-enter their token on the same device.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IqraDevAccess = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var INSTALL_ID_KEY = 'iqra_install_id';
  var DEVICE_SECRET_KEY = 'iqra_dev_device_secret';
  var SESSION_REF_KEY = 'iqra_dev_session_ref';
  var LEGACY_DEBUG_KEY = 'iqra_debug';
  var MAX_DEVICES = 10;
  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  var UNAMBIGUOUS_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz2-9]{24}$/;
  var SHA256_HEX_RE = /^[a-f0-9]{64}$/;
  var IDB_NAME = 'iqra_device_meta_db';
  var IDB_STORE = 'meta';

  var _verifiedSession = null;

  function _store() {
    if (typeof IqraPlatform !== 'undefined' && IqraPlatform && IqraPlatform.safeStorage) {
      return IqraPlatform.safeStorage;
    }
    return {
      getItem: function (k) { try { return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null; } catch (e) { return null; } },
      setItem: function (k, v) { try { if (typeof localStorage !== 'undefined') { localStorage.setItem(k, v); return true; } } catch (e) {} return false; },
      removeItem: function (k) { try { if (typeof localStorage !== 'undefined') localStorage.removeItem(k); } catch (e) {} }
    };
  }

  function _idbOp(mode, key, val) {
    return new Promise(function (resolve) {
      try {
        if (typeof indexedDB === 'undefined' || !indexedDB || typeof indexedDB.open !== 'function') {
          return resolve(null);
        }
        var req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = function (ev) {
          try {
            var db = ev.target.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
          } catch (e) {}
        };
        req.onsuccess = function () {
          var db = req.result;
          try {
            var tx = db.transaction(IDB_STORE, mode);
            var st = tx.objectStore(IDB_STORE);
            var op = val === undefined ? (mode === 'readwrite' ? st.delete(key) : st.get(key)) : st.put(val, key);
            op.onsuccess = function () { resolve(val === undefined && mode === 'readonly' ? (op.result || null) : true); };
            op.onerror = function () { resolve(null); };
            tx.oncomplete = function () { try { db.close(); } catch (e) {} };
            tx.onerror = function () { try { db.close(); } catch (e) {} resolve(null); };
          } catch (e) {
            try { db.close(); } catch (e2) {}
            resolve(null);
          }
        };
        req.onerror = function () { resolve(null); };
        req.onblocked = function () { resolve(null); };
      } catch (e) {
        resolve(null);
      }
    });
  }

  function _mirrorSet(k, v) { _idbOp('readwrite', k, String(v)); }
  function _mirrorDel(k) { _idbOp('readwrite', k, undefined); }

  function _randomUuidV4() {
    if (typeof crypto !== 'undefined' && crypto) {
      if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
      if (typeof crypto.getRandomValues === 'function') {
        var bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        var hex = Array.from(bytes).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
        return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20, 32);
      }
    }
    return null;
  }

  function _randomHex32() {
    if (typeof crypto !== 'undefined' && crypto && typeof crypto.getRandomValues === 'function') {
      var bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      return Array.from(bytes).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }
    return '';
  }

  function generateAccessCode() {
    if (typeof crypto === 'undefined' || !crypto || typeof crypto.getRandomValues !== 'function') {
      throw new Error('CSPRNG недоступен');
    }
    var len = ALPHABET.length; // 50
    var maxByte = 256 - (256 % len); // 250 — zero modulo bias
    var chars = [];
    var buf = new Uint8Array(32);
    while (chars.length < 24) {
      crypto.getRandomValues(buf);
      for (var i = 0; i < buf.length && chars.length < 24; i++) {
        if (buf[i] < maxByte) chars.push(ALPHABET[buf[i] % len]);
      }
    }
    var compact = chars.join('');
    return {
      compact: compact,
      formatted: (compact.match(/.{1,4}/g) || []).join('-')
    };
  }

  function getInstallId() {
    var st = _store();
    var existing = st.getItem(INSTALL_ID_KEY);
    if (typeof existing === 'string' && /^[a-f0-9-]{16,64}$/i.test(existing)) {
      return existing;
    }
    var fresh = _randomUuidV4();
    if (!fresh) return '';
    st.setItem(INSTALL_ID_KEY, fresh);
    _mirrorSet(INSTALL_ID_KEY, fresh);
    return fresh;
  }

  function rotateInstallId() {
    var st = _store();
    st.removeItem(INSTALL_ID_KEY);
    st.removeItem(DEVICE_SECRET_KEY);
    _mirrorDel(INSTALL_ID_KEY);
    _mirrorDel(DEVICE_SECRET_KEY);
    return getInstallId();
  }

  function getOrCreateDeviceSecret() {
    var st = _store();
    var existing = st.getItem(DEVICE_SECRET_KEY);
    if (typeof existing === 'string' && SHA256_HEX_RE.test(existing)) {
      return existing;
    }
    var fresh = _randomHex32();
    if (!fresh) return '';
    st.setItem(DEVICE_SECRET_KEY, fresh);
    _mirrorSet(DEVICE_SECRET_KEY, fresh);
    return fresh;
  }

  function saveSessionRef(tokenHash, label, extra) {
    if (!SHA256_HEX_RE.test(String(tokenHash || ''))) return false;
    var st = _store();
    var rec = {
      h: String(tokenHash),
      l: String(label || '').trim().slice(0, 80),
      t: Date.now()
    };
    if (extra && extra.scope) rec.s = extra.scope === 'pro' ? 'pro' : 'dev_pro';
    if (extra && extra.uid) rec.u = String(extra.uid).slice(0, 128);
    var json = JSON.stringify(rec);
    _mirrorSet(SESSION_REF_KEY, json);
    return !!st.setItem(SESSION_REF_KEY, json);
  }

  function _parseSessionRef(raw) {
    try {
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.h === 'string' && SHA256_HEX_RE.test(parsed.h)) {
        return {
          tokenHash: parsed.h,
          label: typeof parsed.l === 'string' ? parsed.l.slice(0, 80) : '',
          scope: parsed.s === 'pro' ? 'pro' : 'dev_pro',
          savedAt: Number(parsed.t) || 0,
          uid: typeof parsed.u === 'string' ? parsed.u.slice(0, 128) : ''
        };
      }
    } catch (e) {}
    return null;
  }

  function getSessionRef() {
    return _parseSessionRef(_store().getItem(SESSION_REF_KEY));
  }

  async function hydrateFromMirror() {
    var st = _store();
    var curId = st.getItem(INSTALL_ID_KEY);
    var curSec = st.getItem(DEVICE_SECRET_KEY);
    var curRef = st.getItem(SESSION_REF_KEY);
    if (!curId) {
      var mId = await _idbOp('readonly', INSTALL_ID_KEY);
      if (typeof mId === 'string' && /^[a-f0-9-]{16,64}$/i.test(mId)) st.setItem(INSTALL_ID_KEY, mId);
    } else {
      _mirrorSet(INSTALL_ID_KEY, curId);
    }
    if (!curSec) {
      var mSec = await _idbOp('readonly', DEVICE_SECRET_KEY);
      if (typeof mSec === 'string' && SHA256_HEX_RE.test(mSec)) st.setItem(DEVICE_SECRET_KEY, mSec);
    } else {
      _mirrorSet(DEVICE_SECRET_KEY, curSec);
    }
    if (!curRef) {
      var mRef = await _idbOp('readonly', SESSION_REF_KEY);
      if (typeof mRef === 'string' && _parseSessionRef(mRef)) st.setItem(SESSION_REF_KEY, mRef);
    } else {
      _mirrorSet(SESSION_REF_KEY, curRef);
    }
    return getSessionRef();
  }

  function hasStoredSessionRef() {
    return !!getSessionRef();
  }

  function clearSessionRef() {
    var st = _store();
    st.removeItem(SESSION_REF_KEY);
    st.removeItem(LEGACY_DEBUG_KEY);
    _mirrorDel(SESSION_REF_KEY);
  }

  function _purgeLegacyBypassFlag() {
    try {
      var st = _store();
      if (st.getItem(LEGACY_DEBUG_KEY) !== null) st.removeItem(LEGACY_DEBUG_KEY);
    } catch (e) {}
  }

  function _hideDebugDom() {
    try {
      if (typeof document !== 'undefined') {
        if (document.documentElement) document.documentElement.classList.remove('is-debug');
        var fab = document.getElementById('debug-fab');
        if (fab) fab.classList.remove('visible');
        var ov = document.getElementById('debug-overlay');
        if (ov) ov.classList.remove('active');
      }
    } catch (e) {}
  }

  function setVerifiedSession(payload) {
    if (!payload || payload.active !== true || !SHA256_HEX_RE.test(String(payload.tokenHash || ''))) {
      _verifiedSession = null;
      return false;
    }
    var maxD = Number(payload.maxDevices);
    if (!isFinite(maxD) || maxD < 1 || maxD > MAX_DEVICES) maxD = MAX_DEVICES;
    var cnt = Number(payload.deviceCount);
    if (!isFinite(cnt) || cnt < 0) cnt = 0;
    if (cnt > maxD) cnt = maxD;
    var scope = payload.scope === 'pro' ? 'pro' : 'dev_pro';
    var devAccess = payload.devAccess !== undefined ? !!payload.devAccess : (scope !== 'pro' || payload.isAdmin === true);
    _verifiedSession = Object.freeze({
      active: true,
      proAccess: payload.proAccess !== false,
      devAccess: devAccess,
      scope: scope,
      isAdmin: payload.isAdmin === true,
      tokenHash: String(payload.tokenHash),
      deviceId: String(payload.deviceId || getInstallId()),
      deviceCount: cnt,
      maxDevices: maxD,
      platform: String(payload.platform || getPlatformLabel()),
      label: String(payload.label || '').slice(0, 80),
      verifiedAt: Date.now()
    });
    _purgeLegacyBypassFlag();
    return true;
  }

  function suspendVerifiedSession() {
    _verifiedSession = null;
    _hideDebugDom();
    return true;
  }

  function clearVerifiedSession(keepRef) {
    _verifiedSession = null;
    if (!keepRef) clearSessionRef();
    _hideDebugDom();
    return true;
  }

  function isDeveloperMode() {
    _purgeLegacyBypassFlag();
    return !!(_verifiedSession && _verifiedSession.active === true && _verifiedSession.devAccess === true);
  }

  function hasProAccess() {
    _purgeLegacyBypassFlag();
    return !!(_verifiedSession && _verifiedSession.active === true && _verifiedSession.proAccess === true);
  }

  function isAdminSession() {
    return !!(_verifiedSession && _verifiedSession.active === true && _verifiedSession.isAdmin === true);
  }

  function getAccessStatus() {
    if (!_verifiedSession || _verifiedSession.active !== true) {
      return {
        active: false,
        proAccess: false,
        devAccess: false,
        scope: '',
        isAdmin: false,
        hasStoredRef: hasStoredSessionRef(),
        deviceCount: 0,
        maxDevices: MAX_DEVICES,
        deviceId: getInstallId(),
        platform: getPlatformLabel(),
        label: ''
      };
    }
    return {
      active: true,
      proAccess: _verifiedSession.proAccess,
      devAccess: _verifiedSession.devAccess,
      scope: _verifiedSession.scope,
      isAdmin: _verifiedSession.isAdmin,
      hasStoredRef: hasStoredSessionRef(),
      deviceCount: _verifiedSession.deviceCount,
      maxDevices: _verifiedSession.maxDevices,
      deviceId: _verifiedSession.deviceId,
      platform: _verifiedSession.platform,
      label: _verifiedSession.label
    };
  }

  function disableDeveloperMode() {
    return clearVerifiedSession(false);
  }

  function isAnalyticsExcluded() {
    return isDeveloperMode();
  }

  function normalizeAccessCode(raw) {
    if (typeof raw !== 'string') return '';
    return raw.replace(/[\s-]+/g, '').trim();
  }

  function validateAccessCodeSyntax(raw) {
    var compact = normalizeAccessCode(raw);
    if (!compact) return { valid: false, formatted: '', reason: 'empty' };
    if (!UNAMBIGUOUS_RE.test(compact)) return { valid: false, formatted: '', reason: 'format' };
    var groups = compact.match(/.{1,4}/g) || [];
    return { valid: true, formatted: groups.join('-'), reason: 'ok' };
  }

  function getPlatformLabel() {
    var ua = (typeof navigator !== 'undefined' && navigator && navigator.userAgent) ? String(navigator.userAgent) : '';
    var isIOS = /iPad|iPhone|iPod/.test(ua) || (typeof navigator !== 'undefined' && navigator && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) return 'iOS';
    if (/Android/i.test(ua)) return 'Android';
    return 'Desktop';
  }

  return {
    INSTALL_ID_KEY: INSTALL_ID_KEY,
    DEVICE_SECRET_KEY: DEVICE_SECRET_KEY,
    SESSION_REF_KEY: SESSION_REF_KEY,
    MAX_DEVICES: MAX_DEVICES,
    ALPHABET: ALPHABET,
    getInstallId: getInstallId,
    rotateInstallId: rotateInstallId,
    getOrCreateDeviceSecret: getOrCreateDeviceSecret,
    generateAccessCode: generateAccessCode,
    saveSessionRef: saveSessionRef,
    getSessionRef: getSessionRef,
    hydrateFromMirror: hydrateFromMirror,
    hasStoredSessionRef: hasStoredSessionRef,
    clearSessionRef: clearSessionRef,
    setVerifiedSession: setVerifiedSession,
    suspendVerifiedSession: suspendVerifiedSession,
    clearVerifiedSession: clearVerifiedSession,
    isDeveloperMode: isDeveloperMode,
    hasProAccess: hasProAccess,
    isAdminSession: isAdminSession,
    getAccessStatus: getAccessStatus,
    disableDeveloperMode: disableDeveloperMode,
    isAnalyticsExcluded: isAnalyticsExcluded,
    normalizeAccessCode: normalizeAccessCode,
    validateAccessCodeSyntax: validateAccessCodeSyntax,
    getPlatformLabel: getPlatformLabel
  };
});
