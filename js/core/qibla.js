"use strict";

/* ============================================================
   QIBLA.JS — Чистый математический модуль расчёта азимута Киблы
   Проект «Икра» · ТЗ-13 (D5)
   ВНИМАНИЕ (FIQH_AUDIT_PROCESS §5.1): UI-показ и использование
   компасных указателей в интерфейсе закрыты флагом DRAFT_FLAGS.qibla = false
   до завершения фикх-аудита и утверждения специалистом.
   ============================================================ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IqraQibla = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var KAABA_LAT = 21.422487;
  var KAABA_LNG = 39.826206;
  var EARTH_RADIUS_KM = 6371.0088;
  var CARDINALS_RU = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];

  function _toRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function _toDeg(rad) {
    return (rad * 180) / Math.PI;
  }

  function isValidCoords(lat, lng) {
    return typeof lat === 'number' && typeof lng === 'number' &&
      isFinite(lat) && isFinite(lng) &&
      lat >= -90 && lat <= 90 &&
      lng >= -180 && lng <= 180;
  }

  function computeQiblaBearing(lat, lng) {
    if (!isValidCoords(lat, lng)) return null;
    if (Math.abs(lat - KAABA_LAT) < 0.0001 && Math.abs(lng - KAABA_LNG) < 0.0001) {
      return 0;
    }
    var phi1 = _toRad(lat);
    var phi2 = _toRad(KAABA_LAT);
    var dLambda = _toRad(KAABA_LNG - lng);
    var y = Math.sin(dLambda) * Math.cos(phi2);
    var x = Math.cos(phi1) * Math.sin(phi2) -
      Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
    var brng = (_toDeg(Math.atan2(y, x)) + 360) % 360;
    return Math.round(brng * 10) / 10;
  }

  function computeDistanceKm(lat, lng) {
    if (!isValidCoords(lat, lng)) return null;
    var phi1 = _toRad(lat);
    var phi2 = _toRad(KAABA_LAT);
    var dPhi = _toRad(KAABA_LAT - lat);
    var dLambda = _toRad(KAABA_LNG - lng);
    var a = Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) *
      Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(EARTH_RADIUS_KM * c);
  }

  function getCardinalRu(deg) {
    if (typeof deg !== 'number' || !isFinite(deg)) return '';
    var norm = ((deg % 360) + 360) % 360;
    var idx = Math.round(norm / 45) % 8;
    return CARDINALS_RU[idx] || 'С';
  }

  function computeHeadingDelta(qiblaDeg, headingDeg) {
    if (typeof qiblaDeg !== 'number' || !isFinite(qiblaDeg) ||
        typeof headingDeg !== 'number' || !isFinite(headingDeg)) {
      return null;
    }
    var q = ((qiblaDeg % 360) + 360) % 360;
    var h = ((headingDeg % 360) + 360) % 360;
    var cw = Math.round(((q - h + 360) % 360) * 10) / 10;
    var signed = cw > 180 ? Math.round((cw - 360) * 10) / 10 : cw;
    return {
      clockwise: cw,
      signed: signed,
      isAligned: Math.abs(signed) <= 5
    };
  }

  function getCalibrationGuide() {
    return [
      'Плавно опишите смартфоном «восьмёрку» в воздухе для калибровки магнитометра.',
      'Держите устройство ровно и горизонтально вдали от магнитных чехлов и металла.',
      'Сверьте ориентир по местности и расписанию местной мечети — датчики телефона имеют погрешность.'
    ];
  }

  return {
    KAABA_LAT: KAABA_LAT,
    KAABA_LNG: KAABA_LNG,
    isValidCoords: isValidCoords,
    computeQiblaBearing: computeQiblaBearing,
    computeDistanceKm: computeDistanceKm,
    getCardinalRu: getCardinalRu,
    computeHeadingDelta: computeHeadingDelta,
    getCalibrationGuide: getCalibrationGuide
  };
});
