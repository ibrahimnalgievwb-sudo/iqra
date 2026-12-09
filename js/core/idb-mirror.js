"use strict";

/* ============================================================
   IDB-MIRROR.JS — Второй слой хранения (IndexedDB) и persist()
   Проект «Икра» · v495 (ТЗ-1 Блок C 5.3 п. 5–6)
   Зеркалирует компактное состояние iqra_data в IndexedDB, чтобы
   восстанавливать историю при частичной очистке localStorage.
   ============================================================ */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IqraIdbMirror = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  var DB_NAME = 'iqra_vault_db';
  var DB_VERSION = 1;
  var STORE_NAME = 'state_snapshots';
  var RECORD_KEY = 'primary_iqra_data';
  var _persistRequested = false;
  var _persistGranted = null;

  function _openDb() {
    return new Promise(function (resolve) {
      try {
        if (typeof indexedDB === 'undefined' || !indexedDB || typeof indexedDB.open !== 'function') {
          resolve(null);
          return;
        }
        var req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (ev) {
          try {
            var db = ev.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
              db.createObjectStore(STORE_NAME);
            }
          } catch (e) {}
        };
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
        req.onblocked = function () { resolve(null); };
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function saveMirror(rawJsonString) {
    if (typeof rawJsonString !== 'string' || !rawJsonString) return false;
    var db = await _openDb();
    if (!db) return false;
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(STORE_NAME, 'readwrite');
        var store = tx.objectStore(STORE_NAME);
        store.put({ raw: rawJsonString, ts: Date.now() }, RECORD_KEY);
        tx.oncomplete = function () {
          try { db.close(); } catch (e) {}
          resolve(true);
        };
        tx.onerror = function () {
          try { db.close(); } catch (e) {}
          resolve(false);
        };
      } catch (e) {
        try { db.close(); } catch (err) {}
        resolve(false);
      }
    });
  }

  async function loadMirror() {
    var db = await _openDb();
    if (!db) return null;
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(STORE_NAME, 'readonly');
        var store = tx.objectStore(STORE_NAME);
        var req = store.get(RECORD_KEY);
        req.onsuccess = function () {
          try { db.close(); } catch (e) {}
          var rec = req.result;
          resolve(rec && typeof rec.raw === 'string' ? rec.raw : null);
        };
        req.onerror = function () {
          try { db.close(); } catch (e) {}
          resolve(null);
        };
      } catch (e) {
        try { db.close(); } catch (err) {}
        resolve(null);
      }
    });
  }

  async function clearMirror() {
    var db = await _openDb();
    if (!db) return false;
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(RECORD_KEY);
        tx.oncomplete = function () {
          try { db.close(); } catch (e) {}
          resolve(true);
        };
        tx.onerror = function () {
          try { db.close(); } catch (e) {}
          resolve(false);
        };
      } catch (e) {
        try { db.close(); } catch (err) {}
        resolve(false);
      }
    });
  }

  async function requestPersistentStorage() {
    if (_persistRequested) return _persistGranted;
    _persistRequested = true;
    try {
      if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persisted === 'function') {
        var already = await navigator.storage.persisted();
        if (already) {
          _persistGranted = true;
          if (root) root.__iqraPersistStatus = 'granted';
          return true;
        }
      }
      if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
        var granted = await navigator.storage.persist();
        _persistGranted = !!granted;
        if (root) root.__iqraPersistStatus = _persistGranted ? 'granted' : 'denied';
        return _persistGranted;
      }
    } catch (e) {}
    _persistGranted = false;
    if (root) root.__iqraPersistStatus = 'unsupported';
    return false;
  }

  function getPersistStatus() {
    if (root && root.__iqraPersistStatus) return root.__iqraPersistStatus;
    if (_persistGranted === true) return 'granted';
    if (_persistGranted === false) return 'denied';
    return 'unknown';
  }

  return {
    DB_NAME: DB_NAME,
    STORE_NAME: STORE_NAME,
    saveMirror: saveMirror,
    loadMirror: loadMirror,
    clearMirror: clearMirror,
    requestPersistentStorage: requestPersistentStorage,
    getPersistStatus: getPersistStatus
  };
});
