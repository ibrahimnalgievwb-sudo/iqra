"use strict";

/* ============================================================
   FEATURE-FLAGS.JS — Гарантия бесплатного ядра и фикх-замки
   Проект «Икра» · v526
   - Религиозное ядро (Коран, таджвид, тафсир, аудио, тасбих,
     дуа, хадисы, ночное чтение, Умная книга) бесплатно навсегда.
   - DRAFT_FLAGS.prayerTimes и DRAFT_FLAGS.qibla строго false
     до завершения фикх-аудита и расчётной верификации.
   ============================================================ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IqraAccess = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var CORE_FREE_ALWAYS = Object.freeze([
    'quran',
    'tajweed',
    'audio',
    'tasbih',
    'dua',
    'hadith',
    'night',
    'path'
  ]);

  var DRAFT_FLAGS = Object.freeze({
    prayerTimes: false,
    qibla: false
  });

  function isDraftEnabled(key) {
    return !!(key && Object.prototype.hasOwnProperty.call(DRAFT_FLAGS, key) && DRAFT_FLAGS[key] === true);
  }

  function canUse(key) {
    var k = String(key || '').toLowerCase();
    if (CORE_FREE_ALWAYS.indexOf(k) !== -1) {
      return { allowed: true, mode: 'free_core', status: 'Активно' };
    }
    return { allowed: true, mode: 'free_core', status: 'Активно' };
  }

  return {
    CORE_FREE_ALWAYS: CORE_FREE_ALWAYS,
    DRAFT_FLAGS: DRAFT_FLAGS,
    isDraftEnabled: isDraftEnabled,
    canUse: canUse
  };
});
