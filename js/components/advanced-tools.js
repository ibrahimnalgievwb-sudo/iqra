"use strict";

/* ============================================================
   ADVANCED-TOOLS.JS — Lazy UMD module for X01-X07 features (v523)
   X01: 30 Juz / 60 Hizb / 604 Mushaf Pages & Adaptive Khatm + Udhr
   X02: Deterministic Mutashabihat (Side-by-Side Diff)
   X03: Word-by-Word Root & Lemma Inspector + SRS
   X04: Hifz Sabaq Mistake Heatmap & Teacher Audio Export
   X05: Guided Sunnah Adhkar Stepper (Sahih/Hasan only)
   X06: Authenticated Asbab al-Nuzul Tafsir Tab (FSEM Surahs 3-8 excluded)
   X07: Adab & Mushaf Reader Controls (Silence, Curtain, E-Ink, Fiqh Note)
   ============================================================ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.IqraAdvancedTools = api;
    api._registerGlobals(root);
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var FSEM_EXCLUDED_SURAHS = [3, 4, 5, 6, 7, 8];
  var _caches = {
    mushaf: null,
    mutashabihat: null,
    wbw: null,
    hisn: null,
    asbab: null
  };
  var _promises = {};
  var _uiState = {
    mushafTab: 'juz',
    wbwActive: false,
    hisnCat: 'morning',
    hisnStepIdx: 0,
    hisnCounts: {}
  };

  function _esc(s) {
    if (typeof esc === 'function') return esc(s);
    if (typeof escapeHtml === 'function') return escapeHtml(s);
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _vibrate(pattern) {
    try {
      if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
        IqraPlatform.safeVibrate(pattern);
      }
    } catch (e) {}
  }

  function _toast(msg, opts) {
    if (typeof showMarkToast === 'function') showMarkToast(msg, opts);
  }

  /* ---------- PURE DETERMINISTIC HELPERS ---------- */

  function isSurahFsemExcluded(surahNum) {
    var n = Number(surahNum);
    return FSEM_EXCLUDED_SURAHS.indexOf(n) !== -1;
  }

  function isWaqfOnlyToken(tok) {
    return /^[\u06D6-\u06ED\u06DE\u06E9\u06DD\s]+$/.test(String(tok || '').trim());
  }

  function tokenizeArabicWords(arText) {
    return String(arText || '')
      .trim()
      .split(/\s+/)
      .filter(function (t) { return t && !isWaqfOnlyToken(t); });
  }

  function stripHarakat(text) {
    return String(text || '')
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه');
  }

  function getJuzStart(meta, juzNum) {
    if (!meta || !Array.isArray(meta.juzs)) return null;
    var j = Math.max(1, Math.min(meta.juzs.length, parseInt(juzNum, 10) || 1));
    var pair = meta.juzs[j - 1];
    if (!Array.isArray(pair) || pair.length < 2) return null;
    return { juz: j, surah: Number(pair[0]), ayah: Number(pair[1]) };
  }

  function getHizbStart(meta, hizbNum) {
    if (!meta || !Array.isArray(meta.hizbQuarters)) return null;
    var h = Math.max(1, Math.min(60, parseInt(hizbNum, 10) || 1));
    var qIdx = (h - 1) * 4;
    var pair = meta.hizbQuarters[qIdx];
    if (!Array.isArray(pair) || pair.length < 2) return null;
    return { hizb: h, quarterIndex: qIdx, surah: Number(pair[0]), ayah: Number(pair[1]) };
  }

  function getPageStart(meta, pageNum) {
    if (!meta || !Array.isArray(meta.pages)) return null;
    var p = Math.max(1, Math.min(meta.pages.length, parseInt(pageNum, 10) || 1));
    var pair = meta.pages[p - 1];
    if (!Array.isArray(pair) || pair.length < 2) return null;
    return { page: p, surah: Number(pair[0]), ayah: Number(pair[1]) };
  }

  function findPageForAyah(meta, surah, ayah) {
    if (!meta || !Array.isArray(meta.pages) || !meta.pages.length) return 1;
    var sNum = Number(surah) || 1;
    var aNum = Number(ayah) || 1;
    var target = sNum * 1000 + aNum;
    var lo = 0;
    var hi = meta.pages.length - 1;
    var best = 1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      var pair = meta.pages[mid];
      var code = Number(pair[0]) * 1000 + Number(pair[1]);
      if (code <= target) {
        best = mid + 1;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return best;
  }

  function calcKhatmDailyPlan(khatmPlan) {
    var kp = (khatmPlan && typeof khatmPlan === 'object') ? khatmPlan : {};
    var targetDays = Math.max(7, Math.min(365, Math.floor(Number(kp.targetDays) || 30)));
    var completedArr = Array.isArray(kp.completedPages)
      ? Array.from(new Set(kp.completedPages.filter(function (p) { return typeof p === 'number' && p >= 1 && p <= 604; })))
      : [];
    var currentPage = Math.max(1, Math.min(604, Math.floor(Number(kp.currentPage) || 1)));
    var completedCount = completedArr.length;
    var remainingPages = Math.max(0, 604 - completedCount);
    var pagesPerDay = remainingPages === 0 ? 0 : Math.max(1, Math.ceil(remainingPages / targetDays));
    return {
      targetDays: targetDays,
      currentPage: currentPage,
      completedCount: completedCount,
      remainingPages: remainingPages,
      pagesPerDay: pagesPerDay,
      pct: Math.round((completedCount / 604) * 100),
      paused: !!kp.paused,
      pausedReason: String(kp.pausedReason || '')
    };
  }

  function toggleUdhrState(khatmPlan, paused, reason, nowMs) {
    var kp = (khatmPlan && typeof khatmPlan === 'object') ? Object.assign({}, khatmPlan) : {
      targetDays: 30, currentPage: 1, paused: false, pausedReason: '', pausedAt: 0, completedPages: []
    };
    var nextPaused = typeof paused === 'boolean' ? paused : !kp.paused;
    kp.paused = nextPaused;
    kp.pausedReason = nextPaused ? String(reason || 'Уважительная причина (Узр)').slice(0, 60) : '';
    kp.pausedAt = nextPaused ? (Number(nowMs) || Date.now()) : 0;
    if (!Array.isArray(kp.completedPages)) kp.completedPages = [];
    return kp;
  }

  function computeMutashabihatDiff(arA, arB) {
    var toksA = tokenizeArabicWords(arA);
    var toksB = tokenizeArabicWords(arB);
    var normA = toksA.map(stripHarakat);
    var normB = toksB.map(stripHarakat);
    var setA = new Set(normA);
    var setB = new Set(normB);
    return {
      tokensA: toksA.map(function (text, i) {
        return { text: text, diff: !setB.has(normA[i]) };
      }),
      tokensB: toksB.map(function (text, i) {
        return { text: text, diff: !setA.has(normB[i]) };
      })
    };
  }

  function alignWbwWordAt(wbwData, verseKey, wordIdx) {
    if (!wbwData || !wbwData.verses || !wbwData.verses[verseKey]) return null;
    var row = wbwData.verses[verseKey];
    var idx = parseInt(wordIdx, 10);
    if (!Array.isArray(row) || isNaN(idx) || idx < 0 || idx >= row.length) return null;
    var tup = row[idx];
    if (!Array.isArray(tup) || tup.length < 3) return null;
    var lemId = Number(tup[0]) || 0;
    var rootId = Number(tup[1]) || 0;
    var posIdx = Number(tup[2]) || 0;
    var lemma = (lemId > 0 && Array.isArray(wbwData.lemmas)) ? (wbwData.lemmas[lemId - 1] || '') : '';
    var rootArr = (rootId > 0 && Array.isArray(wbwData.roots)) ? wbwData.roots[rootId - 1] : null;
    var posLabel = (Array.isArray(wbwData.posLabels) && wbwData.posLabels[posIdx]) ? wbwData.posLabels[posIdx] : 'Слово';
    return {
      wordIdx: idx,
      lemma: lemma,
      root: rootArr ? rootArr[0] : '',
      freq: rootArr ? Number(rootArr[1] || 0) : 0,
      gloss: rootArr ? String(rootArr[2] || '') : '',
      samples: (rootArr && Array.isArray(rootArr[3])) ? rootArr[3].slice() : [],
      posLabel: posLabel
    };
  }

  function toggleWeakWordInMap(weakMap, cardKey, wordIdx, nowMs) {
    var out = Object.assign({}, weakMap && typeof weakMap === 'object' ? weakMap : {});
    var key = String(cardKey || '');
    var idx = parseInt(wordIdx, 10);
    if (!key || isNaN(idx) || idx < 0) return out;
    var prev = out[key] && Array.isArray(out[key].words) ? out[key].words.slice() : [];
    var pos = prev.indexOf(idx);
    var added = false;
    if (pos >= 0) {
      prev.splice(pos, 1);
    } else {
      prev.push(idx);
      prev.sort(function (a, b) { return a - b; });
      added = true;
    }
    if (prev.length) {
      out[key] = { words: prev, updatedAt: Number(nowMs) || Date.now() };
    } else {
      delete out[key];
    }
    return { map: out, added: added, words: prev };
  }

  function stepHisnCounter(curDone, targetRepeat) {
    var target = Math.max(1, parseInt(targetRepeat, 10) || 1);
    var cur = Math.max(0, parseInt(curDone, 10) || 0);
    var nextDone = Math.min(target, cur + 1);
    return { nextDone: nextDone, target: target, completed: nextDone >= target };
  }

  function buildSabaqSharePayload(surahNum, surahTitle, stepIdx, mimeType) {
    var s = Number(surahNum) || 0;
    var a = (parseInt(stepIdx, 10) || 0) + 1;
    var ext = /mp4|m4a/i.test(String(mimeType || '')) ? 'm4a' : (/ogg/i.test(String(mimeType || '')) ? 'ogg' : 'webm');
    var label = s ? ('Сура ' + s + ' (' + (surahTitle || '') + '), аят ' + a) : ((surahTitle || 'Сабак') + ', шаг ' + a);
    return {
      title: 'Сабак (чтение наизусть): ' + label,
      text: 'Проверьте, пожалуйста, мой сабак — ' + label + '. Отправлено из приложения «Икра».',
      filename: 'iqra-sabaq-' + (s || 'item') + '-ayah-' + a + '.' + ext
    };
  }

  /* ---------- LAZY DATA LOADERS ---------- */

  function _fetchJsonCached(key, url) {
    if (_caches[key]) return Promise.resolve(_caches[key]);
    if (_promises[key]) return _promises[key];
    if (typeof fetch !== 'function') return Promise.resolve(null);
    _promises[key] = fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        _caches[key] = data;
        _promises[key] = null;
        return data;
      })
      .catch(function (err) {
        _promises[key] = null;
        if (typeof console !== 'undefined' && console.warn) console.warn('[AdvTools:' + key + ']', err && err.message);
        return null;
      });
    return _promises[key];
  }

  function _ensureKhatmPrefs() {
    if (typeof state === 'undefined' || !state) return null;
    if (!state.settings) state.settings = {};
    if (!state.settings.khatmPlan || typeof state.settings.khatmPlan !== 'object') {
      state.settings.khatmPlan = { targetDays: 30, currentPage: 1, paused: false, pausedReason: '', pausedAt: 0, completedPages: [] };
    }
    return state.settings.khatmPlan;
  }

  function _ensureAdabPrefs() {
    if (typeof state === 'undefined' || !state) return null;
    if (!state.settings) state.settings = {};
    if (!state.settings.adabPrefs || typeof state.settings.adabPrefs !== 'object') {
      state.settings.adabPrefs = { silenceMode: false, preEinkTheme: 'light' };
    }
    return state.settings.adabPrefs;
  }

  function _surahTitleByNum(num) {
    if (typeof state !== 'undefined' && state && Array.isArray(state.quran)) {
      var item = state.quran.find(function (q) { return Number(q.number) === Number(num); });
      if (item) return item.title;
    }
    return 'Сура ' + num;
  }

  function _getAyahText(surahNum, ayahNum) {
    if (typeof state === 'undefined' || !state || !Array.isArray(state.quran)) return '';
    var item = state.quran.find(function (q) { return Number(q.number) === Number(surahNum); });
    if (!item || typeof parseAyahs !== 'function') return '';
    var ayahs = parseAyahs(item);
    var idx = Math.max(0, Number(ayahNum) - 1);
    return (ayahs[idx] && ayahs[idx].ar) ? ayahs[idx].ar : '';
  }

  /* ---------- X01: MUSHAF NAVIGATOR & KHATM + UDHR ---------- */

  function _renderMushafNavModal(meta) {
    var mc = document.getElementById('modal-content');
    var bg = document.getElementById('modal-bg');
    if (!mc || !bg || !meta) return;
    var kp = _ensureKhatmPrefs() || { targetDays: 30, currentPage: 1, paused: false, completedPages: [] };
    var plan = calcKhatmDailyPlan(kp);
    var tab = _uiState.mushafTab || 'juz';

    var bodyHtml = '';
    if (tab === 'juz') {
      bodyHtml = '<div class="khatm-grid">' + meta.juzs.map(function (pair, i) {
        var jNum = i + 1;
        return '<button type="button" class="khatm-cell" data-click=\'[["jumpToMushafSpot",' + Number(pair[0]) + ',' + Number(pair[1]) + ',0]]\'>' +
          '<strong>Джуз ' + jNum + '</strong>' +
          '<span>' + _esc(_surahTitleByNum(pair[0])) + ' ' + Number(pair[0]) + ':' + Number(pair[1]) + '</span>' +
        '</button>';
      }).join('') + '</div>';
    } else if (tab === 'hizb') {
      var cells = [];
      for (var h = 1; h <= 60; h++) {
        var st = getHizbStart(meta, h);
        if (!st) continue;
        cells.push(
          '<button type="button" class="khatm-cell" data-click=\'[["jumpToMushafSpot",' + st.surah + ',' + st.ayah + ',0]]\'>' +
            '<strong>Хизб ' + h + '</strong>' +
            '<span>' + st.surah + ':' + st.ayah + '</span>' +
          '</button>'
        );
      }
      bodyHtml = '<div class="khatm-grid">' + cells.join('') + '</div>';
    } else if (tab === 'pages') {
      bodyHtml = '<div class="khatm-grid">' + meta.pages.map(function (pair, i) {
        var pNum = i + 1;
        var done = Array.isArray(kp.completedPages) && kp.completedPages.indexOf(pNum) !== -1;
        return '<button type="button" class="khatm-cell" data-click=\'[["jumpToMushafSpot",' + Number(pair[0]) + ',' + Number(pair[1]) + ',' + pNum + ']]\'>' +
          '<strong>Стр. ' + pNum + (done ? ' ✓' : '') + '</strong>' +
          '<span>' + Number(pair[0]) + ':' + Number(pair[1]) + '</span>' +
        '</button>';
      }).join('') + '</div>';
    } else {
      bodyHtml = '<div class="khatm-card">' +
        '<div class="x-action-row">' +
          '<label for="khatm-days-input">Срок Хатма (дней):</label>' +
          '<input id="khatm-days-input" class="x-input-num" type="number" min="7" max="365" value="' + plan.targetDays + '" data-change=\'[["updateKhatmTargetDays",{"$":"value"}]]\'>' +
          '<span>Темп: <strong>' + (plan.paused ? 'на паузе (Узр)' : ('~' + plan.pagesPerDay + ' стр./день')) + '</strong></span>' +
        '</div>' +
        '<div class="hisn-progress-track"><div class="hisn-progress-fill" style="width:' + plan.pct + '%"></div></div>' +
        '<div class="x-note-muted">Пройдено страниц мусхафа: <strong>' + plan.completedCount + ' из 604</strong> (' + plan.pct + '%). Текущая стр.: ' + plan.currentPage + '.</div>' +
        '<div class="x-action-row">' +
          '<button type="button" class="x-chip-btn" data-click=\'[["markKhatmPageDone"]]\'>Отметить стр. ' + plan.currentPage + ' прочитанной</button>' +
          '<button type="button" class="x-chip-btn" data-click=\'[["toggleKhatmUdhr"]]\'>' + (plan.paused ? 'Возобновить план после Узра' : 'Пауза по причине (Узр)') + '</button>' +
        '</div>' +
        (plan.paused
          ? '<div class="udhr-banner">' +
              '<strong>Пауза по причине (Узр) активна</strong>' +
              '<div class="x-note-muted">График бережно заморожен без сброса прогресса и чувства вины. В этот период можно слушать Коран и читать азкары.</div>' +
              '<div class="x-action-row">' +
                '<button type="button" class="x-chip-btn" data-click=\'[["closeModal"],["openGuidedAdhkarModal","morning"]]\'>Открыть утренние/вечерние азкары</button>' +
              '</div>' +
            '</div>'
          : '') +
        '<div class="x-dalil-box">' +
          'Пророк (да благословит его Аллах и приветствует) предостерегал от поспешного прочтения без размышления (Абу Дауд № 1390, ат-Тирмизи № 2949). ' +
          'О чтении по памяти или с экрана в состоянии малого омовения существуют известные мнения учёных четырёх мазхабов: электронный экран не приравнивается к бумажному мусхафу.' +
        '</div>' +
      '</div>';
    }

    var tabs = [
      ['juz', 'Джузы (30)'],
      ['hizb', 'Хизбы (60)'],
      ['pages', 'Страницы (604)'],
      ['khatm', 'Хатм и Узр']
    ].map(function (t) {
      return '<button type="button" class="x-tab-btn' + (tab === t[0] ? ' is-active' : '') + '" data-click=\'[["switchMushafNavTab","' + t[0] + '"]]\'>' + t[1] + '</button>';
    }).join('');

    var html = '<div class="x-modal-stack">' +
      '<h2>Навигация по мусхафу и Хатм</h2>' +
      '<div class="x-note-muted">Мединский мусхаф: 604 стр., 30 джузов, 60 хизбов.</div>' +
      '<div class="x-tabs-row">' + tabs + '</div>' +
      bodyHtml +
      '<button type="button" class="btn secondary" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
    '</div>';
    if (typeof showModal === 'function') showModal(html);
  }

  function openMushafNavModal(tabName) {
    if (tabName) _uiState.mushafTab = String(tabName);
    return _fetchJsonCached('mushaf', './data/mushaf_meta.json').then(function (meta) {
      if (!meta) {
        _toast('Не удалось загрузить навигацию мусхафа', { essential: true });
        return false;
      }
      _renderMushafNavModal(meta);
      return true;
    });
  }

  function switchMushafNavTab(tabName) {
    _uiState.mushafTab = String(tabName || 'juz');
    if (_caches.mushaf) _renderMushafNavModal(_caches.mushaf);
    else openMushafNavModal(_uiState.mushafTab);
  }

  function jumpToMushafSpot(surahNum, ayahNum, pageNum) {
    var s = Number(surahNum) || 1;
    var a = Math.max(1, Number(ayahNum) || 1);
    var kp = _ensureKhatmPrefs();
    if (kp && Number(pageNum) >= 1 && Number(pageNum) <= 604) {
      kp.currentPage = Number(pageNum);
      if (typeof save === 'function') save();
    } else if (kp && _caches.mushaf) {
      kp.currentPage = findPageForAyah(_caches.mushaf, s, a);
      if (typeof save === 'function') save();
    }
    if (typeof closeModal === 'function') closeModal();
    if (typeof openRead === 'function') openRead('q' + s, a - 1);
  }

  function updateKhatmTargetDays(rawVal) {
    var kp = _ensureKhatmPrefs();
    if (!kp) return;
    var days = Math.max(7, Math.min(365, parseInt(rawVal, 10) || 30));
    kp.targetDays = days;
    if (typeof save === 'function') save();
    if (_caches.mushaf) _renderMushafNavModal(_caches.mushaf);
  }

  function markKhatmPageDone() {
    var kp = _ensureKhatmPrefs();
    if (!kp) return;
    var cur = Math.max(1, Math.min(604, Number(kp.currentPage) || 1));
    if (!Array.isArray(kp.completedPages)) kp.completedPages = [];
    if (kp.completedPages.indexOf(cur) === -1) kp.completedPages.push(cur);
    kp.completedPages.sort(function (a, b) { return a - b; });
    if (cur < 604) kp.currentPage = cur + 1;
    _vibrate(15);
    if (typeof save === 'function') save();
    if (_caches.mushaf) _renderMushafNavModal(_caches.mushaf);
  }

  function toggleKhatmUdhr() {
    var kp = _ensureKhatmPrefs();
    if (!kp) return;
    state.settings.khatmPlan = toggleUdhrState(kp, !kp.paused, 'Уважительная причина (Узр)');
    if (typeof save === 'function') save();
    if (_caches.mushaf) _renderMushafNavModal(_caches.mushaf);
  }

  /* ---------- X02: MUTASHABIHAT COMPARISON ---------- */

  function openMutashabihatModal(surahNum, ayahNum) {
    var s = Number(surahNum);
    var a = Number(ayahNum);
    var key = s + ':' + a;
    return _fetchJsonCached('mutashabihat', './data/mutashabihat.json').then(function (data) {
      var list = (data && data.entries && data.entries[key]) ? data.entries[key] : [];
      if (!list.length) {
        _toast('Схожие аяты для ' + key + ' не найдены', { essential: true });
        return false;
      }
      var baseAr = _getAyahText(s, a);
      var cards = list.map(function (tup) {
        var s2 = Number(tup[0]);
        var a2 = Number(tup[1]);
        var pct = Number(tup[2]) || 0;
        var cmpAr = _getAyahText(s2, a2);
        var diff = computeMutashabihatDiff(baseAr, cmpAr);
        var baseHtml = diff.tokensA.map(function (t) {
          return t.diff ? '<span class="mut-diff-tok">' + _esc(t.text) + '</span>' : _esc(t.text);
        }).join(' ');
        var cmpHtml = diff.tokensB.map(function (t) {
          return t.diff ? '<span class="mut-diff-tok">' + _esc(t.text) + '</span>' : _esc(t.text);
        }).join(' ');
        return '<div class="mut-compare-card">' +
          '<div class="x-action-row">' +
            '<strong>' + _esc(_surahTitleByNum(s2)) + ' (' + s2 + ':' + a2 + ')</strong>' +
            '<span class="hisn-grade-badge">Сходство ' + pct + '%</span>' +
          '</div>' +
          '<div class="x-note-muted">Текущий аят (' + key + '):</div>' +
          '<div class="x-ar-line ar-font" dir="rtl" lang="ar">' + baseHtml + '</div>' +
          '<div class="x-note-muted">Схожий аят (' + s2 + ':' + a2 + '):</div>' +
          '<div class="x-ar-line ar-font" dir="rtl" lang="ar">' + cmpHtml + '</div>' +
          '<button type="button" class="x-chip-btn" data-click=\'[["jumpToMushafSpot",' + s2 + ',' + a2 + ',0]]\'>Перейти к ' + s2 + ':' + a2 + '</button>' +
        '</div>';
      }).join('');
      var html = '<div class="x-modal-stack">' +
        '<h2>Схожие аяты (Муташабихат) · ' + _esc(key) + '</h2>' +
        '<div class="x-note-muted">Подсвечены отличающиеся слова. Коранический текст и огласовки сохранены без изменений.</div>' +
        cards +
        '<button type="button" class="btn secondary" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
      '</div>';
      if (typeof showModal === 'function') showModal(html);
      return true;
    });
  }

  /* ---------- X03: WORD-BY-WORD ROOT & LEMMA INSPECTOR ---------- */

  function _applyWbwToContainer(container, enable) {
    if (!container) return;
    var nodes = container.querySelectorAll('.read-ayah[data-verse-key]');
    Array.prototype.forEach.call(nodes, function (blk) {
      var vk = blk.getAttribute('data-verse-key') || '';
      var arEl = blk.querySelector('.read-ayah-ar');
      if (!arEl) return;
      if (enable) {
        var raw = arEl.getAttribute('data-raw') || arEl.textContent || '';
        if (!arEl.getAttribute('data-raw')) arEl.setAttribute('data-raw', raw);
        var words = tokenizeArabicWords(raw);
        arEl.innerHTML = words.map(function (w, idx) {
          return '<button type="button" class="wbw-word-btn" data-click=\'[["openWbwWordInspector","' + _esc(vk) + '",' + idx + ',"' + _esc(w) + '"]]\'>' + _esc(w) + '</button>';
        }).join(' ');
        blk.classList.add('is-wbw-active');
      } else {
        var origRaw = arEl.getAttribute('data-raw');
        if (origRaw) {
          arEl.textContent = origRaw;
        }
        blk.classList.remove('is-wbw-active');
      }
    });
    if (!enable && typeof IqraTajweed !== 'undefined' && typeof IqraTajweed.applyTajweedToContainer === 'function') {
      IqraTajweed.applyTajweedToContainer(container);
    }
  }

  function toggleReaderWbwMode() {
    var next = !_uiState.wbwActive;
    _uiState.wbwActive = next;
    var btn = document.getElementById('read-wbw-btn');
    if (btn) {
      btn.classList.toggle('active', next);
      btn.setAttribute('aria-pressed', next ? 'true' : 'false');
    }
    var rb = document.getElementById('read-body');
    if (next) {
      return _fetchJsonCached('wbw', './data/wbw_roots.json').then(function (data) {
        if (!data) {
          _uiState.wbwActive = false;
          if (btn) btn.classList.remove('active');
          _toast('Не удалось загрузить словарь корней', { essential: true });
          return false;
        }
        _applyWbwToContainer(rb, true);
        _toast('Режим разбора слов включён — нажмите на любое слово', { essential: true });
        return true;
      });
    }
    _applyWbwToContainer(rb, false);
    _toast('Режим разбора слов выключен', { essential: true });
    return Promise.resolve(false);
  }

  function openWbwWordInspector(verseKey, wordIdx, arabicWord) {
    return _fetchJsonCached('wbw', './data/wbw_roots.json').then(function (data) {
      var info = alignWbwWordAt(data, verseKey, wordIdx);
      if (!info) {
        _toast('Разбор слова для ' + verseKey + ' недоступен', { essential: true });
        return false;
      }
      var samplesHtml = (info.samples || []).map(function (ref) {
        var parts = String(ref).split(':');
        if (parts.length !== 2) return '';
        return '<button type="button" class="x-chip-btn" data-click=\'[["jumpToMushafSpot",' + Number(parts[0]) + ',' + Number(parts[1]) + ',0]]\'>' + _esc(ref) + '</button>';
      }).join('');
      var html = '<div class="x-modal-stack">' +
        '<h2>Разбор слова · ' + _esc(verseKey) + '</h2>' +
        '<div class="hisn-ar-box ar-font">' + _esc(arabicWord || info.lemma || '') + '</div>' +
        '<div class="wbw-card">' +
          '<div class="wbw-root-grid">' +
            '<div class="wbw-kv"><div class="wbw-kv-lbl">Корень (3 буквы)</div><div class="wbw-kv-val ar-font">' + _esc(info.root || 'Служебное слово') + '</div></div>' +
            '<div class="wbw-kv"><div class="wbw-kv-lbl">Лемма</div><div class="wbw-kv-val ar-font">' + _esc(info.lemma || '—') + '</div></div>' +
            '<div class="wbw-kv"><div class="wbw-kv-lbl">Часть речи</div><div class="wbw-kv-val">' + _esc(info.posLabel) + '</div></div>' +
            '<div class="wbw-kv"><div class="wbw-kv-lbl">Частотность в Коране</div><div class="wbw-kv-val">' + (info.freq ? (info.freq + ' раз') : '—') + '</div></div>' +
          '</div>' +
          (info.gloss ? '<div><strong>Значение корня (муфрадат):</strong> ' + _esc(info.gloss) + '</div>' : '') +
          (samplesHtml ? '<div><div class="x-note-muted">Встречается в аятах:</div><div class="x-action-row">' + samplesHtml + '</div></div>' : '') +
          (info.root ? '<button type="button" class="btn" data-click=\'[["addWbwRootToSrs","' + _esc(info.root) + '"]]\'>+ В повторение (SRS)</button>' : '') +
        '</div>' +
        '<div class="x-note-muted">' + _esc((data && data.disclaimer) || 'Словарный разбор корня не заменяет тафсир учёных.') + '</div>' +
        '<button type="button" class="btn secondary" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
      '</div>';
      if (typeof showModal === 'function') showModal(html);
      return true;
    });
  }

  function addWbwRootToSrs(rootStr) {
    var r = String(rootStr || '').trim();
    if (!r) return;
    if (typeof IqraSRS !== 'undefined' && typeof IqraSRS.recordReview === 'function') {
      IqraSRS.recordReview('word:' + r, 3);
      _vibrate(15);
      _toast('Корень «' + r + '» добавлен в повторение SRS', { essential: true });
    }
  }

  /* ---------- X04: HIFZ SABAQ WEAK SPOTS & TEACHER EXPORT ---------- */

  function toggleSabaqWeakWord(cardKey, wordIdx) {
    if (typeof state === 'undefined' || !state) return;
    if (!state.hifzWeakSpots || typeof state.hifzWeakSpots !== 'object') state.hifzWeakSpots = {};
    var res = toggleWeakWordInMap(state.hifzWeakSpots, cardKey, wordIdx);
    state.hifzWeakSpots = res.map;
    if (res.added && typeof IqraSRS !== 'undefined' && typeof IqraSRS.recordReview === 'function') {
      IqraSRS.recordReview(cardKey, 2);
    }
    _vibrate(15);
    if (typeof save === 'function') save();
    if (typeof renderMemorize === 'function') renderMemorize();
  }

  function shareSabaqToTeacher(audioUrl, surahNum, surahTitle, stepIdx) {
    if (!audioUrl) {
      _toast('Сначала запишите чтение в разделе «Проверка»', { essential: true });
      return Promise.resolve(false);
    }
    return fetch(audioUrl)
      .then(function (r) { return r.blob(); })
      .then(function (blob) {
        var payload = buildSabaqSharePayload(surahNum, surahTitle, stepIdx, blob.type);
        var file = (typeof File === 'function') ? new File([blob], payload.filename, { type: blob.type || 'audio/webm' }) : null;
        if (file && typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
          return navigator.share({ title: payload.title, text: payload.text, files: [file] }).then(function () { return true; });
        }
        if (typeof document !== 'undefined') {
          var a = document.createElement('a');
          var objUrl = URL.createObjectURL(blob);
          a.href = objUrl;
          a.download = payload.filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { try { URL.revokeObjectURL(objUrl); } catch (e) {} }, 2500);
          _toast('Аудиозапись сабака сохранена. Отправьте файл учителю (талакки).', { essential: true });
          return true;
        }
        return false;
      })
      .catch(function () {
        _toast('Не удалось подготовить запись сабака', { essential: true });
        return false;
      });
  }

  /* ---------- X05: GUIDED HISN AL-MUSLIM ADHKAR STEPPER ---------- */

  function _renderGuidedAdhkarModal(data) {
    if (!data || !Array.isArray(data.chapters)) return;
    var chap = data.chapters.find(function (c) { return c.id === _uiState.hisnCat; }) || data.chapters[0];
    if (!chap || !Array.isArray(chap.items) || !chap.items.length) return;
    var idx = Math.max(0, Math.min(chap.items.length - 1, _uiState.hisnStepIdx || 0));
    _uiState.hisnStepIdx = idx;
    var item = chap.items[idx];
    var done = _uiState.hisnCounts[item.id] || 0;
    var target = Math.max(1, Number(item.repeat) || 1);
    var pct = Math.min(100, Math.round((done / target) * 100));

    var catTabs = data.chapters.map(function (c) {
      var lbl = String(c.title || '').replace(/^Азкары\s+/, '');
      if (lbl) lbl = lbl.charAt(0).toUpperCase() + lbl.slice(1);
      return '<button type="button" class="x-tab-btn' + (c.id === chap.id ? ' is-active' : '') + '" data-click=\'[["switchHisnCategory","' + _esc(c.id) + '"]]\'>' + _esc(lbl) + '</button>';
    }).join('');

    var html = '<div class="x-modal-stack">' +
      '<h2>Пошаговые азкары (Сунна)</h2>' +
      '<div class="x-tabs-row">' + catTabs + '</div>' +
      '<div class="hisn-stepper">' +
        '<div class="hisn-nav-row">' +
          '<strong>Шаг ' + (idx + 1) + ' из ' + chap.items.length + ': ' + _esc(item.title) + '</strong>' +
          '<span class="hisn-grade-badge">' + _esc(item.grade || 'Сахих') + '</span>' +
        '</div>' +
        '<div class="hisn-ar-box ar-font" dir="rtl" lang="ar">' + _esc(item.arabic) + '</div>' +
        (item.transcription ? '<div class="x-note-muted">' + _esc(item.transcription) + '</div>' : '') +
        '<div>' + _esc(item.translation) + '</div>' +
        (item.virtue ? '<div class="x-dalil-box">' + _esc(item.virtue) + '</div>' : '') +
        '<div class="x-note-muted">Источник: ' + _esc(item.source || '') + '</div>' +
        '<div class="hisn-progress-track"><div class="hisn-progress-fill" style="width:' + pct + '%"></div></div>' +
        '<button type="button" class="hisn-tap-btn" data-click=\'[["tapHisnStep"]]\'>Нажать (' + done + ' / ' + target + ')</button>' +
        '<div class="hisn-nav-row">' +
          '<button type="button" class="x-chip-btn"' + (idx <= 0 ? ' disabled' : '') + ' data-click=\'[["prevHisnStep"]]\'>← Назад</button>' +
          '<button type="button" class="x-chip-btn"' + (idx >= chap.items.length - 1 ? ' disabled' : '') + ' data-click=\'[["nextHisnStep"]]\'>Далее →</button>' +
        '</div>' +
        (data.sunnahCountingNote ? '<div class="x-note-muted">' + _esc(data.sunnahCountingNote) + '</div>' : '') +
      '</div>' +
      '<button type="button" class="btn secondary" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
    '</div>';
    if (typeof showModal === 'function') showModal(html);
  }

  function openGuidedAdhkarModal(catId) {
    if (catId) {
      _uiState.hisnCat = String(catId);
      _uiState.hisnStepIdx = 0;
    }
    return _fetchJsonCached('hisn', './data/hisn_adhkar.json').then(function (data) {
      if (!data) {
        _toast('Не удалось загрузить азкары', { essential: true });
        return false;
      }
      _renderGuidedAdhkarModal(data);
      return true;
    });
  }

  function switchHisnCategory(catId) {
    _uiState.hisnCat = String(catId || 'morning');
    _uiState.hisnStepIdx = 0;
    if (_caches.hisn) _renderGuidedAdhkarModal(_caches.hisn);
    else openGuidedAdhkarModal(_uiState.hisnCat);
  }

  function tapHisnStep() {
    var data = _caches.hisn;
    if (!data || !Array.isArray(data.chapters)) return;
    var chap = data.chapters.find(function (c) { return c.id === _uiState.hisnCat; }) || data.chapters[0];
    if (!chap) return;
    var item = chap.items[_uiState.hisnStepIdx || 0];
    if (!item) return;
    var mc = typeof document !== 'undefined' ? document.getElementById('modal-content') : null;
    var prevScroll = mc ? mc.scrollTop : 0;
    var step = stepHisnCounter(_uiState.hisnCounts[item.id] || 0, item.repeat || 1);
    _uiState.hisnCounts[item.id] = step.nextDone;
    _vibrate(step.completed ? [20, 40, 20] : 15);
    if (typeof addToHistory === 'function') addToHistory('hisn_' + item.id, 1);
    var advanced = false;
    if (step.completed && _uiState.hisnStepIdx < chap.items.length - 1) {
      _uiState.hisnStepIdx += 1;
      advanced = true;
    }
    _renderGuidedAdhkarModal(data);
    if (mc && !advanced) mc.scrollTop = prevScroll;
  }

  function prevHisnStep() {
    if (_uiState.hisnStepIdx > 0) _uiState.hisnStepIdx -= 1;
    if (_caches.hisn) _renderGuidedAdhkarModal(_caches.hisn);
  }

  function nextHisnStep() {
    var data = _caches.hisn;
    var chap = data && data.chapters && data.chapters.find(function (c) { return c.id === _uiState.hisnCat; });
    var maxIdx = chap ? (chap.items.length - 1) : 0;
    if (_uiState.hisnStepIdx < maxIdx) _uiState.hisnStepIdx += 1;
    if (data) _renderGuidedAdhkarModal(data);
  }

  /* ---------- X06: AUTHENTICATED ASBAB AL-NUZUL TAB ---------- */

  function loadAsbabForTafsir(surahNum, ayahNum) {
    var s = Number(surahNum);
    var a = Number(ayahNum);
    if (!s || !a || isSurahFsemExcluded(s)) return Promise.resolve(false);
    return _fetchJsonCached('asbab', './data/asbab_nuzul.json').then(function (data) {
      var list = (data && data.entries && data.entries[s + ':' + a]) ? data.entries[s + ':' + a] : [];
      if (!list.length || typeof document === 'undefined') return false;
      var hosts = document.querySelectorAll('.tafsir-tabbed[data-asbab-verse="' + s + ':' + a + '"]');
      Array.prototype.forEach.call(hosts, function (host) {
        if (host.querySelector('[data-tab-target="asbab"]')) return;
        var ctx = host.getAttribute('data-tafsir-ctx') || ('tt_asbab_' + s + '_' + a + '_');
        var tabsEl = host.querySelector('.tafsir-tabs');
        if (!tabsEl) return;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.role = 'tab';
        btn.id = ctx + 'btn_asbab';
        btn.setAttribute('aria-selected', 'false');
        btn.setAttribute('aria-controls', ctx + 'panel_asbab');
        btn.setAttribute('data-tab-target', 'asbab');
        btn.className = 'tafsir-tab';
        btn.setAttribute('data-click', JSON.stringify([['jumpTafsirAsbabTab', ctx]]));
        btn.textContent = 'Причина ниспослания';
        tabsEl.appendChild(btn);

        var panel = document.createElement('div');
        panel.role = 'tabpanel';
        panel.id = ctx + 'panel_asbab';
        panel.setAttribute('aria-labelledby', btn.id);
        panel.setAttribute('data-tab-panel', 'asbab');
        panel.className = 'tafsir-tabpanel';
        panel.hidden = true;
        panel.innerHTML = '<div class="x-modal-stack">' + list.map(function (entry) {
          return '<div class="asbab-card">' +
            '<div class="x-action-row"><strong>' + _esc(entry.source) + ' · № ' + _esc(entry.hadithNumber) + '</strong><span class="hisn-grade-badge">' + _esc(entry.grade) + '</span></div>' +
            '<div>' + _esc(entry.text) + '</div>' +
          '</div>';
        }).join('') + '<div class="asbab-policy-note">' + _esc(data.policyNote || '') + '</div></div>';
        host.appendChild(panel);
      });
      return true;
    });
  }

  function jumpTafsirAsbabTab(ctx) {
    if (typeof document === 'undefined') return;
    var btn = document.getElementById(ctx + 'btn_asbab');
    if (btn && typeof toggleTafsirTab === 'function') {
      toggleTafsirTab(btn);
    }
  }

  /* ---------- X07: ADAB & MUSHAF READER CONTROLS ---------- */

  function _syncAdabToolbarButtons() {
    if (typeof document === 'undefined') return;
    var ap = _ensureAdabPrefs();
    var silenceBtn = document.getElementById('read-silence-btn');
    if (silenceBtn) {
      var on = !!(ap && ap.silenceMode);
      silenceBtn.classList.toggle('active', on);
      silenceBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var einkBtn = document.getElementById('read-eink-btn');
    if (einkBtn) {
      var isEink = !!(typeof state !== 'undefined' && state && state.settings && state.settings.theme === 'eink');
      einkBtn.classList.toggle('active', isEink);
      einkBtn.setAttribute('aria-pressed', isEink ? 'true' : 'false');
    }
  }

  function toggleAdabSilence() {
    var ap = _ensureAdabPrefs();
    if (!ap) return;
    ap.silenceMode = !ap.silenceMode;
    if (typeof save === 'function') save();
    _syncAdabToolbarButtons();
    _vibrate(15);
    _toast(ap.silenceMode ? 'Режим тишины при чтении включён' : 'Уведомления чтения включены', { essential: true });
  }

  function toggleAdabCurtain() {
    if (typeof document === 'undefined') return;
    var curtain = document.getElementById('adab-curtain');
    if (!curtain) {
      curtain = document.createElement('div');
      curtain.id = 'adab-curtain';
      curtain.className = 'adab-curtain';
      curtain.setAttribute('role', 'dialog');
      curtain.setAttribute('aria-label', 'Шторка сосредоточенного чтения');
      curtain.innerHTML =
        '<div class="adab-curtain-ar ar-font" dir="rtl" lang="ar">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>' +
        '<div class="adab-curtain-sub">Экран скрыт для сохранения концентрации и адаба. Нажмите ниже, чтобы вернуться к аятам.</div>' +
        '<button type="button" class="adab-curtain-btn" data-click=\'[["toggleAdabCurtain"]]\'>Вернуться к чтению</button>';
      document.body.appendChild(curtain);
      _vibrate(15);
      return;
    }
    var nextHidden = !curtain.hidden;
    curtain.hidden = nextHidden;
    _vibrate(15);
  }

  function toggleAdabEink() {
    if (typeof state === 'undefined' || !state || !state.settings) return;
    var ap = _ensureAdabPrefs();
    if (state.settings.theme === 'eink') {
      var prev = (ap && ap.preEinkTheme) ? ap.preEinkTheme : 'light';
      if (typeof setTheme === 'function') setTheme(prev);
    } else {
      if (ap) ap.preEinkTheme = state.settings.theme || 'light';
      if (typeof setTheme === 'function') setTheme('eink');
    }
    _syncAdabToolbarButtons();
  }

  function openAdabInfoModal() {
    var html = '<div class="x-modal-stack">' +
      '<h2>Адаб при чтении и статус экрана</h2>' +
      '<div class="khatm-card">' +
        '<div><strong>Добровольный адаб, а не фард</strong></div>' +
        '<div class="x-note-muted">«Тишина», «Шторка экрана» и тема E-Ink помогают не отвлекаться. Это рекомендуемый этикет (адаб), а не обязательное условие.</div>' +
      '</div>' +
      '<div class="khatm-card">' +
        '<div><strong>Электронный экран и омовение (вуду)</strong></div>' +
        '<div class="x-note-muted">Согласно мнению большинства современных факихов и фетв научных советов, экран смартфона с текстом Корана не является бумажным мусхафом, поэтому прикасаться к экрану без малого омовения (вуду) допустимо, хотя чтение в состоянии чистоты — предпочтительно и лучше по адабу.</div>' +
      '</div>' +
      '<button type="button" class="btn secondary" data-click=\'[["closeModal"]]\'>Понятно</button>' +
    '</div>';
    if (typeof showModal === 'function') showModal(html);
  }

  /* ---------- READER ASYNC HYDRATION (X02 BADGES + X03 WBW) ---------- */

  function hydrateAdvancedReaderFeatures(container, item) {
    _syncAdabToolbarButtons();
    if (!container || !item || item.type !== 'surah') return Promise.resolve(false);
    var pMut = _fetchJsonCached('mutashabihat', './data/mutashabihat.json').then(function (data) {
      if (!data || !data.entries) return false;
      var blocks = container.querySelectorAll('.read-ayah[data-verse-key]');
      Array.prototype.forEach.call(blocks, function (blk) {
        var vk = blk.getAttribute('data-verse-key') || '';
        var matches = data.entries[vk];
        if (!matches || !matches.length) return;
        var row = blk.querySelector('.ayah-actions-row');
        if (!row || row.querySelector('.mut-badge-btn')) return;
        var parts = vk.split(':');
        if (parts.length !== 2) return;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ayah-copy-btn mut-badge-btn';
        btn.setAttribute('data-click', JSON.stringify([['openMutashabihatModal', Number(parts[0]), Number(parts[1])]]));
        btn.textContent = 'Схожие (' + matches.length + ')';
        row.appendChild(btn);
      });
      return true;
    });
    if (_uiState.wbwActive) {
      _fetchJsonCached('wbw', './data/wbw_roots.json').then(function (w) {
        if (w && _uiState.wbwActive) _applyWbwToContainer(container, true);
      });
    }
    return pMut;
  }

  function _registerGlobals(win) {
    var fns = {
      openMushafNavModal: openMushafNavModal,
      switchMushafNavTab: switchMushafNavTab,
      jumpToMushafSpot: jumpToMushafSpot,
      updateKhatmTargetDays: updateKhatmTargetDays,
      markKhatmPageDone: markKhatmPageDone,
      toggleKhatmUdhr: toggleKhatmUdhr,
      openMutashabihatModal: openMutashabihatModal,
      toggleReaderWbwMode: toggleReaderWbwMode,
      openWbwWordInspector: openWbwWordInspector,
      addWbwRootToSrs: addWbwRootToSrs,
      toggleSabaqWeakWord: toggleSabaqWeakWord,
      shareSabaqToTeacher: shareSabaqToTeacher,
      openGuidedAdhkarModal: openGuidedAdhkarModal,
      switchHisnCategory: switchHisnCategory,
      tapHisnStep: tapHisnStep,
      prevHisnStep: prevHisnStep,
      nextHisnStep: nextHisnStep,
      toggleAdabSilence: toggleAdabSilence,
      toggleAdabCurtain: toggleAdabCurtain,
      toggleAdabEink: toggleAdabEink,
      openAdabInfoModal: openAdabInfoModal,
      hydrateAdvancedReaderFeatures: hydrateAdvancedReaderFeatures,
      loadAsbabForTafsir: loadAsbabForTafsir,
      jumpTafsirAsbabTab: jumpTafsirAsbabTab
    };
    Object.keys(fns).forEach(function (k) {
      fns[k]._isAdvReal = true;
      win[k] = fns[k];
    });
    win.__iqraAdvToolsReady = true;
  }

  return Object.freeze({
    FSEM_EXCLUDED_SURAHS: FSEM_EXCLUDED_SURAHS,
    isSurahFsemExcluded: isSurahFsemExcluded,
    isWaqfOnlyToken: isWaqfOnlyToken,
    tokenizeArabicWords: tokenizeArabicWords,
    stripHarakat: stripHarakat,
    getJuzStart: getJuzStart,
    getHizbStart: getHizbStart,
    getPageStart: getPageStart,
    findPageForAyah: findPageForAyah,
    calcKhatmDailyPlan: calcKhatmDailyPlan,
    toggleUdhrState: toggleUdhrState,
    computeMutashabihatDiff: computeMutashabihatDiff,
    alignWbwWordAt: alignWbwWordAt,
    toggleWeakWordInMap: toggleWeakWordInMap,
    stepHisnCounter: stepHisnCounter,
    buildSabaqSharePayload: buildSabaqSharePayload,
    _registerGlobals: _registerGlobals
  });
});
