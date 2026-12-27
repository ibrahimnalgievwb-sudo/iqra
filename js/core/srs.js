"use strict";
/* ============================================================
   SRS.JS — Чистый SM-2 планировщик, ленивый загрузчик
   перевода/толкования Абу Адель (114 сур) и нейтральные
   справочники знаков вакф / мест саджда тилява.
   Проект «Икра» · v514 (0 ИИ, 0 облака, 100% локально).
   ============================================================ */
(function (root) {
  var DAY_MS = 86400000;

  /* ---------- SM-2 Spaced Repetition (pure math, calm UX) ---------- */
  function _getStore() {
    if (typeof state === 'undefined' || !state) return {};
    if (!state.srsCards || typeof state.srsCards !== 'object') state.srsCards = {};
    return state.srsCards;
  }

  function nextReview(card, quality, nowMs) {
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    var q = Number(quality);
    if (q < 1) q = 1;
    if (q > 5) q = 5;
    var reps = card && Number.isFinite(card.reps) ? card.reps : 0;
    var interval = card && Number.isFinite(card.interval) ? card.interval : 0;
    var ease = card && Number.isFinite(card.ease) ? card.ease : 2.5;

    if (q < 3) {
      reps = 0;
      interval = 1;
    } else {
      if (reps === 0) interval = 1;
      else if (reps === 1) interval = 3;
      else interval = Math.max(1, Math.round(interval * ease));
      reps += 1;
    }

    ease = ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    if (ease < 1.3) ease = 1.3;
    ease = Math.round(ease * 100) / 100;

    return {
      reps: reps,
      interval: interval,
      ease: ease,
      dueAt: now + interval * DAY_MS,
      lastQuality: q,
      updatedAt: now,
    };
  }

  function recordReview(cardId, quality) {
    if (!cardId) return null;
    var store = _getStore();
    var updated = nextReview(store[cardId], quality);
    store[cardId] = updated;
    if (typeof save === 'function') save();
    return updated;
  }

  function getCard(cardId) {
    var store = _getStore();
    return store[cardId] || null;
  }

  function getDueCards(nowMs) {
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    var store = _getStore();
    var out = [];
    Object.keys(store).forEach(function (id) {
      var c = store[id];
      if (c && Number.isFinite(c.dueAt) && c.dueAt <= now) {
        out.push({ id: id, card: c });
      }
    });
    out.sort(function (a, b) { return a.card.dueAt - b.card.dueAt; });
    return out;
  }

  /* ---------- Lazy Abu Adel Russian Translation & Brief Commentary ---------- */
  var _abuAdelCache = null;
  var _abuAdelPromise = null;

  function getActiveTranslator() {
    var t = (typeof state !== 'undefined' && state && state.settings && state.settings.quranTranslator) || 'kuliev';
    return t === 'abuadel' ? 'abuadel' : 'kuliev';
  }

  function setActiveTranslator(id) {
    var val = id === 'abuadel' ? 'abuadel' : 'kuliev';
    if (typeof state !== 'undefined' && state) {
      if (!state.settings) state.settings = {};
      state.settings.quranTranslator = val;
      if (typeof save === 'function') save();
    }
    return val;
  }

  function isAbuAdelLoaded() {
    return !!(_abuAdelCache && _abuAdelCache.surahs);
  }

  function loadAbuAdel() {
    if (_abuAdelCache) return Promise.resolve(_abuAdelCache);
    if (_abuAdelPromise) return _abuAdelPromise;
    var url = (typeof iqraResolveUrl === 'function')
      ? iqraResolveUrl('data/translations/ru_abu_adel.json')
      : './data/translations/ru_abu_adel.json';
    _abuAdelPromise = fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (doc) {
        _abuAdelCache = doc;
        _abuAdelPromise = null;
        return doc;
      })
      .catch(function (err) {
        _abuAdelPromise = null;
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('[AbuAdel]', err && err.message);
        }
        return null;
      });
    return _abuAdelPromise;
  }

  function getAbuAdelAyah(surahNum, ayahNum) {
    if (!_abuAdelCache || !_abuAdelCache.surahs) return '';
    var list = _abuAdelCache.surahs[String(surahNum)];
    if (!Array.isArray(list)) return '';
    var idx = Math.max(0, Number(ayahNum) - 1);
    return typeof list[idx] === 'string' ? list[idx] : '';
  }

  /* ---------- Neutral Waqf stop signs & 15 canonical Sajdah locations ---------- */
  var WAQF_SIGNS = {
    '\u06D6': { mark: 'ۖ', badge: 'صلى', name: 'Салля (وصل أولى)', desc: 'Продолжить чтение предпочтительнее, но остановка допустима.' },
    '\u06D7': { mark: 'ۗ', badge: 'قلى', name: 'Киля (وقف أولى)', desc: 'Остановиться предпочтительнее, но продолжение допустимо.' },
    '\u06D8': { mark: 'ۘ', badge: 'م', name: 'Мим (وقف لازم)', desc: 'Обязательная остановка: продолжение может изменить смысл.' },
    '\u06D9': { mark: 'ۙ', badge: 'لا', name: 'Ля (ممنوع الوقف)', desc: 'Останавливаться не следует: смысл не завершён.' },
    '\u06DA': { mark: 'ۚ', badge: 'ج', name: 'Джим (وقف جائز)', desc: 'Равнозначно допустимы и остановка, и продолжение.' },
    '\u06DB': { mark: 'ۛ', badge: '∴', name: 'Му‘анака (∴)', desc: 'Остановитесь на одной из двух парных точек, но не на обеих.' },
  };

  var SAJDAH_AYAHS = {
    '7:206': 1, '13:15': 1, '16:50': 1, '17:109': 1, '19:58': 1,
    '22:18': 1, '22:77': 1, '25:60': 1, '27:26': 1, '32:15': 1,
    '38:24': 1, '41:38': 1, '53:62': 1, '84:21': 1, '96:19': 1,
  };

  function isSajdahAyah(surahNum, ayahNum) {
    return !!SAJDAH_AYAHS[String(surahNum) + ':' + String(ayahNum)];
  }

  function detectWaqfSigns(arabicText) {
    var txt = String(arabicText || '');
    var found = [];
    Object.keys(WAQF_SIGNS).forEach(function (ch) {
      if (txt.indexOf(ch) !== -1) found.push(WAQF_SIGNS[ch]);
    });
    return found;
  }

  root.IqraSRS = {
    nextReview: nextReview,
    recordReview: recordReview,
    getCard: getCard,
    getDueCards: getDueCards,
  };
  root.IqraTranslations = {
    getActiveTranslator: getActiveTranslator,
    setActiveTranslator: setActiveTranslator,
    isAbuAdelLoaded: isAbuAdelLoaded,
    loadAbuAdel: loadAbuAdel,
    getAbuAdelAyah: getAbuAdelAyah,
    ATTRIBUTION: 'Абу Адель (Ильнур Ахметов) · «Коран. Перевод смысла аятов и их краткое толкование»',
  };
  root.IqraMushafMeta = {
    WAQF_SIGNS: WAQF_SIGNS,
    SAJDAH_AYAHS: SAJDAH_AYAHS,
    isSajdahAyah: isSajdahAyah,
    detectWaqfSigns: detectWaqfSigns,
  };
})(typeof window !== 'undefined' ? window : globalThis);
