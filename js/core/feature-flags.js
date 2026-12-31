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
    'path',
    'themes'
  ]);

  var DRAFT_FLAGS = Object.freeze({
    prayerTimes: false,
    qibla: false
  });

  // Будущие платные/подписочные возможности (никогда не включают религиозное ядро).
  var PAID_FEATURES = Object.freeze([
    'pro_cloud_sync',
    'pro_hifz',
    'pro_planner',
    'pro_academy_basic',
    'pro_diary',
    'pro_custom_audio_packs',
    'pro_voice_coaching',
    'pro_advanced_analytics'
  ]);

  function isDraftEnabled(key) {
    return !!(key && Object.prototype.hasOwnProperty.call(DRAFT_FLAGS, key) && DRAFT_FLAGS[key] === true);
  }

  function isProFeature(key) {
    var k = String(key || '').toLowerCase();
    return PAID_FEATURES.indexOf(k) !== -1 || k.indexOf('pro_') === 0;
  }

  function hasProAccess() {
    try {
      return typeof IqraDevAccess !== 'undefined'
        && typeof IqraDevAccess.hasProAccess === 'function'
        && IqraDevAccess.hasProAccess() === true;
    } catch (e) {
      return false;
    }
  }

  function canUse(key) {
    var k = String(key || '').toLowerCase();
    if (CORE_FREE_ALWAYS.indexOf(k) !== -1) {
      return { allowed: true, mode: 'free_core', status: 'Активно' };
    }
    if (isProFeature(k)) {
      if (hasProAccess()) {
        return { allowed: true, mode: 'dev_pro', status: 'Активно (Dev/Pro)' };
      }
      return { allowed: false, mode: 'pro_locked', status: 'Требуется подписка' };
    }
    return { allowed: true, mode: 'free_core', status: 'Активно' };
  }

  return {
    CORE_FREE_ALWAYS: CORE_FREE_ALWAYS,
    DRAFT_FLAGS: DRAFT_FLAGS,
    PAID_FEATURES: PAID_FEATURES,
    isDraftEnabled: isDraftEnabled,
    isProFeature: isProFeature,
    hasProAccess: hasProAccess,
    canUse: canUse
  };
});
