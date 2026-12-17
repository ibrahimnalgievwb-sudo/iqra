"use strict";

/* ============================================================
   DEV-ACCESS.JS — Идентификатор установки, режим разработчика
   и синтаксическая проверка кода доступа (ТЗ-8 · TZ_DEV_ACCESS.md)
   БЕЗОПАСНОСТЬ:
   - НЕ хранит кодов, ключей, солей или хешей на клиенте.
   - НЕ выдаёт прав «Икра+» (dev: true) на стороне клиента.
   - installId — случайный UUID, а не цифровой отпечаток устройства.
   ============================================================ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IqraDevAccess = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var INSTALL_ID_KEY = 'iqra_install_id';
  var DEBUG_STORAGE_KEY = 'iqra_debug';
  var UNAMBIGUOUS_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz2-9]{24}$/;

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

  function _randomUuidV4() {
    if (typeof crypto !== 'undefined' && crypto) {
      if (typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
      }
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

  function getInstallId() {
    var st = _store();
    var existing = st.getItem(INSTALL_ID_KEY);
    if (typeof existing === 'string' && /^[a-f0-9-]{16,64}$/i.test(existing)) {
      return existing;
    }
    var fresh = _randomUuidV4();
    if (!fresh) return '';
    st.setItem(INSTALL_ID_KEY, fresh);
    return fresh;
  }

  function rotateInstallId() {
    var st = _store();
    st.removeItem(INSTALL_ID_KEY);
    return getInstallId();
  }

  function isDeveloperMode() {
    try {
      var st = _store();
      if (st.getItem(DEBUG_STORAGE_KEY) === '1') return true;
      if (typeof location !== 'undefined' && location && typeof location.search === 'string') {
        if (/[?&]debug=1(?:&|$)/.test(location.search)) return true;
      }
    } catch (e) {}
    return false;
  }

  function disableDeveloperMode() {
    var st = _store();
    st.removeItem(DEBUG_STORAGE_KEY);
    try {
      if (typeof document !== 'undefined') {
        if (document.documentElement) document.documentElement.classList.remove('is-debug');
        var fab = document.getElementById('debug-fab');
        if (fab) fab.classList.remove('visible');
        var ov = document.getElementById('debug-overlay');
        if (ov) ov.classList.remove('active');
      }
    } catch (e) {}
    return true;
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
    if (!compact) {
      return { valid: false, formatted: '', reason: 'empty' };
    }
    if (!UNAMBIGUOUS_RE.test(compact)) {
      return { valid: false, formatted: '', reason: 'format' };
    }
    var groups = compact.match(/.{1,4}/g) || [];
    return {
      valid: true,
      formatted: groups.join('-'),
      reason: 'ok'
    };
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
    getInstallId: getInstallId,
    rotateInstallId: rotateInstallId,
    isDeveloperMode: isDeveloperMode,
    disableDeveloperMode: disableDeveloperMode,
    isAnalyticsExcluded: isAnalyticsExcluded,
    normalizeAccessCode: normalizeAccessCode,
    validateAccessCodeSyntax: validateAccessCodeSyntax,
    getPlatformLabel: getPlatformLabel
  };
});
