"use strict";

/* ============================================================
   QURAN.JS — Список 114 сур, быстрый переход по номеру/аяту, разбор суры
   Проект «Икра» · v450
   ============================================================ */

var debouncedRenderQuranList = debounce(renderQuranList, 200);
var QURAN_DETAIL_BATCH = 40;
var _quranDetailLimit = QURAN_DETAIL_BATCH;

function excerpt(text, lines) {
  return String(text || '').split('\n').slice(0, lines).join('\n');
}

function _stripArabicDiacriticsForLen(text) {
  return String(text || '').replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u06DF-\u06E8\u06EA-\u06ED]/g, '');
}

function excerptArabicWords(text, maxWords, maxPlainChars) {
  var rawLines = String(text || '').split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  if (!rawLines.length) return '';
  var line = rawLines[0];
  var words = line.split(' ').filter(Boolean);
  var wLimit = (typeof maxWords === 'number' && maxWords > 0) ? maxWords : 11;
  var cLimit = (typeof maxPlainChars === 'number' && maxPlainChars > 0) ? maxPlainChars : 54;
  if (words.length <= wLimit && _stripArabicDiacriticsForLen(line).length <= cLimit) {
    return rawLines.length > 1 ? line : line;
  }
  var chosen = [];
  var plainCount = 0;
  for (var i = 0; i < words.length && i < wLimit; i++) {
    var wPlain = _stripArabicDiacriticsForLen(words[i]).length;
    if (i >= 3 && (plainCount + wPlain + 1) > cLimit) break;
    chosen.push(words[i]);
    plainCount += wPlain + 1;
  }
  if (!chosen.length && words.length) chosen.push(words[0]);
  var joined = chosen.join(' ');
  return (chosen.length < words.length) ? (joined + ' …') : joined;
}

function excerptTextWords(text, maxChars) {
  var clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  var limit = (typeof maxChars === 'number' && maxChars > 0) ? maxChars : 118;
  if (clean.length <= limit) return clean;
  var slice = clean.slice(0, limit);
  var lastSpace = slice.lastIndexOf(' ');
  if (lastSpace > Math.floor(limit * 0.45)) {
    slice = slice.slice(0, lastSpace);
  }
  slice = slice.replace(/[,;:\-—\s]+$/, '');
  return slice + '…';
}

function formatSurahSubtitle(item) {
  if (!item) return '';
  var sub = String(item.subtitle || '').trim();
  var trn = String(item.name_translation || '').trim();
  if (trn) {
    if (sub && sub.indexOf(trn) === 0) {
      return '«' + trn + '»' + sub.slice(trn.length);
    }
    return '«' + trn + '»' + (sub ? ' · ' + sub : '');
  }
  return sub;
}

function _buildSurahCardPreview(item) {
  var arLines = String(item.arabic || '').split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  var trLines = String(item.translation || '').split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  var arSrc = arLines[0] || '';
  var trSrc = trLines[0] || '';
  if (item.type === 'surah' && arLines.length > 1 && _stripArabicDiacriticsForLen(arSrc).length <= 16) {
    arSrc = arSrc + ' ' + arLines[1];
  }
  if (item.type === 'surah' && trLines.length > 1 && trSrc.length <= 28) {
    trSrc = trSrc + ' ' + trLines[1];
  }
  return {
    ar: excerptArabicWords(arSrc, 14, 60),
    tr: excerptTextWords(trSrc, 116)
  };
}

function parseDirectVerseQuery(raw) {
  var m = String(raw || '').trim().match(/^(\d{1,3})\s*[:\-]\s*(\d{1,3})$/);
  if (!m) return null;
  var sNum = parseInt(m[1], 10);
  var aNum = parseInt(m[2], 10);
  if (sNum < 1 || sNum > 114 || aNum < 1) return null;
  return { surah: sNum, ayah: aNum };
}

function renderQuranList() {
  var el = document.getElementById('quran-list');
  var qEl = document.getElementById('quran-search');
  if (!el) return;

  var rawQ = qEl ? (qEl.value || '').trim() : '';
  var verseRef = parseDirectVerseQuery(rawQ);
  var q = verseRef ? String(verseRef.surah) : rawQ.toLowerCase();
  var qAr = normalizeArabic(q);

  var items = state.quran;
  if (quranFilter === 'surah') items = items.filter(function (i) { return i.type === 'surah'; });
  else if (quranFilter === 'juz30') items = items.filter(function (i) { return i.type === 'surah' && i.number >= 78 && i.number <= 114; });
  else if (quranFilter === 'ruqyah') items = items.filter(function (i) { return i.type === 'ruqyah' || ['q109', 'q112', 'q113', 'q114'].indexOf(i.id) !== -1; });
  else if (quranFilter === 'mine') items = items.filter(function (i) { return isFavorite(i.id); });

  var _filterByQuery = function (list) {
    if (!q) return list;
    return list.filter(function (item) {
      if (String(item.number || '') === q) return true;
      var numStr = String(item.number || '');
      if (/^\d+$/.test(q) && item.type === 'surah') {
        return numStr === q || numStr.indexOf(q) === 0;
      }
      var hay = [item.title, item.name_translation, item.subtitle, item.transcription, item.translation, numStr].filter(Boolean).join(' ').toLowerCase();
      if (hay.indexOf(q) !== -1) return true;
      if (item.name_ar && item.name_ar.indexOf(rawQ) !== -1) return true;
      if (item.arabic && item.arabic.toLowerCase().indexOf(q) !== -1) return true;
      if (qAr && normalizeArabic([item.title, item.name_ar, item.arabic, item.transcription].filter(Boolean).join(' ')).indexOf(qAr) !== -1) return true;
      return false;
    });
  };
  items = _filterByQuery(items);

  var mineBookmarks = [];
  if (quranFilter === 'mine') {
    mineBookmarks = (Array.isArray(state.bookmarks) ? state.bookmarks.slice().reverse() : []).filter(function (bm) {
      if (!bm || !bm.quranId) return false;
      if (!q) return true;
      var src = getQuranById(bm.quranId);
      var hay = [bm.label, src && src.title, src && src.number ? (src.number + ':' + (Number(bm.ayahIdx || 0) + 1)) : ''].filter(Boolean).join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  if (quranFilter === 'mine' && !mineBookmarks.length && !items.length && !verseRef) {
    el.innerHTML = (typeof renderEmptyStateHtml === 'function')
      ? renderEmptyStateHtml({
          icon: '#i-bookmark',
          title: q ? 'В «Моём Коране» ничего не найдено' : 'В «Моём Коране» пока пусто',
          subtitle: q
            ? 'Измените поисковый запрос или перейдите ко всем сурам.'
            : 'Нажмите на звезду у суры или на метку у любого аята — первое нажатие добавляет в «Мой Коран», повторное убирает.',
          actionHtml: '<button type="button" class="btn secondary btn-inline" data-click=\'[["setQuranFilter","all"]]\'>Выбрать суры</button>'
        })
      : '<div class="empty">В «Моём Коране» пока пусто</div>';
    return;
  }

  if (!items.length && quranFilter !== 'ruqyah' && quranFilter !== 'mine' && !verseRef) {
    el.innerHTML = (typeof renderEmptyStateHtml === 'function')
      ? renderEmptyStateHtml({
          icon: '#i-book',
          title: state.quran.length ? 'Ничего не найдено' : 'Пока нет текстов',
          subtitle: state.quran.length ? 'Попробуйте номер суры, формат 2:255 или другой запрос.' : 'Тексты появятся после загрузки.'
        })
      : (state.quran.length ? '<div class="empty">Ничего не найдено</div>' : '<div class="empty">Пока нет текстов</div>');
    return;
  }

  var html = '';
  if (verseRef) {
    var targetSurah = getQuranById('q' + verseRef.surah);
    if (targetSurah) {
      var targetIdx = Math.max(0, verseRef.ayah - 1);
      html += '<button type="button" class="content-card content-card--feature content-card-btn" data-click="' + escAttr(JSON.stringify([['openRead', String(targetSurah.id), targetIdx]])) + '">' +
        '<div class="c-badge">Прямой переход</div>' +
        '<div class="c-title">Открыть аят ' + verseRef.surah + ':' + verseRef.ayah + ' (' + esc(targetSurah.title) + (targetSurah.name_ar ? ' · ' + esc(targetSurah.name_ar) : '') + ')</div>' +
        '<div class="c-sub">Перейти сразу в режим чтения к нужному аяту</div>' +
      '</button>';
    }
  }

  if (quranFilter === 'mine' && mineBookmarks.length) {
    html += '<div class="my-personal-section-title">Мои закладки на аяты</div>';
    html += mineBookmarks.map(function (bm) {
      var idxInt = Math.floor(Number(bm.ayahIdx) || 0);
      var subDate = bm.ts ? new Date(bm.ts).toLocaleDateString('ru-RU') : 'Открыть аят';
      return '<div class="my-bookmark-card">' +
        '<button type="button" class="my-bookmark-open" data-click="' + escAttr(JSON.stringify([['openBookmark', String(bm.id)]])) + '">' +
          '<div class="my-adhkar-title">' + esc(bm.label || ('Аят ' + (idxInt + 1))) + '</div>' +
          '<div class="my-adhkar-sub">' + esc(subDate) + '</div>' +
        '</button>' +
        '<button type="button" class="tasbih-star-btn active ayah-bookmark-btn" data-bm-key="' + escAttr(bm.quranId + ':' + idxInt) + '" aria-label="Убрать метку: ' + escAttr(bm.label || '') + '" data-click="' + escAttr(JSON.stringify([['toggleAyahBookmark', String(bm.quranId), idxInt]])) + '"><svg class="ico ico-sm"><use href="#i-bookmark"/></svg></button>' +
      '</div>';
    }).join('');
  }

  if (quranFilter === 'mine' && items.length) {
    html += '<div class="my-personal-section-title">Избранные суры и аяты</div>';
  }

  if (quranFilter === 'ruqyah' && !rawQ) {
    html += '<button type="button" class="content-card content-card--feature content-card-btn" data-click=\'[["openDua","ruqyah_guide"]]\'>' +
      '<div class="c-title"><svg class="ico ico-sm ico-inline-gold"><use href="#i-book"/></svg>Руководство по Рукье</div>' +
      '<div class="c-sub">Аль-Му‘аввизат · Аят аль-Курси · Достоверная Сунна</div>' +
      '<div class="c-tr">Аяты Корана и полные тексты хадисов из «Сахихов» аль-Бухари и Муслима</div>' +
    '</button>';
    html += '<button type="button" class="content-card content-card--feature content-card-btn" data-click=\'[["openQuran","ruqyah_araf"]]\'>' +
      '<div class="c-badge">Коран · 7:117–119</div>' +
      '<div class="c-title">Аяты о победе истины над колдовством</div>' +
      '<div class="c-sub">Суры «Аль-А‘раф» (7:117–119), «Юнус» (10:79–82) и «Та Ха» (20:65–69)</div>' +
      '<div class="c-ar ar-font" dir="rtl" lang="ar">۞ وَأَوْحَيْنَآ إِلَىٰ مُوسَىٰٓ أَنْ أَلْقِ عَصَاكَ ۖ فَإِذَا هِىَ تَلْقَفُ مَا يَأْفِكُونَ</div>' +
      '<div class="c-tr">«Мы внушили Мусе: \"Брось свой посох!\". И вот она (змея) стала заглатывать то, что они измыслили»</div>' +
    '</button>';
  }

  html += items.map(function (item) {
    var fav = isFavorite(item.id);
    var numHtml = item.type === 'surah' ? '<div class="c-num">' + item.number + '</div>' : '';
    var hasNum = item.type === 'surah' ? ' has-num' : '';
    var star = '<button type="button" class="star-btn ' + (fav ? 'active' : '') + '" aria-label="' + (fav ? 'Убрать из избранного' : 'Добавить в избранное') + ': ' + escAttr(item.title) + '" data-click="' + escAttr(JSON.stringify([['starClick', {'$':'event'}, String(item.id), 'quran']])) + '">' + (fav ? '<svg class="ico"><use href="#i-star-filled"/></svg>' : '<svg class="ico"><use href="#i-star"/></svg>') + '</button>';
    var readBadge = '';
    if (item.type === 'surah' && state.settings.readAyah && typeof state.settings.readAyah[item.id] === 'number' && state.settings.readAyah[item.id] > 0) {
      readBadge = '<div class="c-badge">С аята ' + (state.settings.readAyah[item.id] + 1) + '</div>';
    }
    var subText = formatSurahSubtitle(item);
    var prev = _buildSurahCardPreview(item);
    var titleHtml = '<div class="c-title c-title-row">' +
      '<span class="c-title-text">' + esc(item.title) + '</span>' +
      (item.name_ar ? '<span class="c-name-ar ar-font" dir="rtl" lang="ar">' + esc(item.name_ar) + '</span>' : '') +
    '</div>';
    return '<div class="content-card' + hasNum + '" data-anchor="quran-card-' + escAttr(item.id) + '" role="button" tabindex="0" data-click="' + escAttr(JSON.stringify([['openQuran', String(item.id)]])) + '">' +
      numHtml + star + readBadge +
      titleHtml +
      (subText ? '<div class="c-sub">' + esc(subText) + '</div>' : '') +
      '<div class="c-ar ar-font" dir="rtl" lang="ar">' + esc(prev.ar) + '</div>' +
      '<div class="c-tr">' + esc(prev.tr) + '</div>' +
    '</div>';
  }).join('');

  el.innerHTML = html;
}

function setQuranFilter(f) {
  quranFilter = f;
  document.querySelectorAll('[data-q-filter]').forEach(function (b) {
    b.classList.toggle('active', b.dataset.qFilter === f);
  });
  if (typeof _tabSession !== 'undefined' && _tabSession && _tabSession.quran) {
    _tabSession.quran.filter = f;
  }
  if (typeof renderQuranList === 'function') renderQuranList();
  var activeScr = typeof document !== 'undefined' ? document.querySelector('.screen.active') : null;
  if (activeScr && activeScr.id === 'screen-quran-detail' && typeof showScreen === 'function') {
    activeQuranId = null;
    if (typeof activeQuranAyahIdx !== 'undefined') activeQuranAyahIdx = null;
    if (typeof closeQuranSplitTafsir === 'function') closeQuranSplitTafsir();
    if (typeof _tabSession !== 'undefined' && _tabSession && _tabSession.quran) {
      _tabSession.quran.screenId = 'screen-quran';
      _tabSession.quran.quranId = null;
      _tabSession.quran.ayahIdx = null;
    }
    showScreen('screen-quran');
  }
}

function _quranFormatSacred(safeHtml) {
  if (typeof IqraScholars !== 'undefined' && typeof IqraScholars.formatSacredTermsHtml === 'function') {
    return IqraScholars.formatSacredTermsHtml(safeHtml);
  }
  return safeHtml;
}

function _resolveAyahVerseKey(item, a, idx) {
  if (item && item.type === 'surah') return item.number + ':' + (idx + 1);
  if (a && /^\d+:\d+$/.test(String(a.num || ''))) return String(a.num);
  if (item && item.number && String(item.number).indexOf('-') === -1) return String(item.number);
  return '';
}

function _resolveAyahTranslation(item, a, idx) {
  var trnText = (a && a.trn) || '';
  var trnMeta = '';
  if (item && item.type === 'surah' && typeof IqraTranslations !== 'undefined' && IqraTranslations.getActiveTranslator() === 'abuadel') {
    var aa = IqraTranslations.getAbuAdelAyah(item.number, idx + 1);
    if (aa) {
      trnText = aa;
      trnMeta = '<div class="ayah-trn-attrib">Абу Адель · перевод и краткое толкование</div>';
    }
  }
  return { trnText: trnText, trnMeta: trnMeta };
}

function buildSharedAyahCoreParts(item, a, idx, opts) {
  opts = opts || {};
  var verseKey = _resolveAyahVerseKey(item, a, idx);
  var markerTxt = item.type === 'surah' ? ayahMarker(a.num) : '';
  var trn = _resolveAyahTranslation(item, a, idx);
  var trHtml = (typeof buildAyahTranscriptionDisclosureHtml === 'function')
    ? buildAyahTranscriptionDisclosureHtml(a.tr)
    : (a.tr
        ? ('<details class="ayah-tr-disclosure">' +
            '<summary class="ayah-tr-summary" data-click=\'[["toggleAyahTrDisclosure",{"$":"el"},{"$":"event"}]]\' aria-expanded="false">' +
              '<span class="ayah-tr-arrow" aria-hidden="true"></span>' +
              '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-eye"/></svg>' +
              '<span class="ayah-tr-label">Транскрипция</span>' +
              '<span class="ayah-tr-hint"></span>' +
            '</summary>' +
            '<div class="ayah-tr-body"><div class="read-ayah-tr">' + esc(a.tr) + '</div></div>' +
          '</details>')
        : '');
  var ecoHtml = (typeof renderAyahEcosystemDetails === 'function')
    ? renderAyahEcosystemDetails('ayah:' + item.id + '#' + (idx + 1), { inReader: !!opts.inReader })
    : '';
  return {
    verseKey: verseKey,
    markerTxt: markerTxt,
    arHtml: '<div class="read-ayah-ar ar-font" dir="rtl" lang="ar" data-raw="' + escAttr(a.ar) + '"' + (markerTxt ? ' data-marker="' + escAttr(markerTxt) + '"' : '') + '>' + esc(typeof formatArDisplay === 'function' ? formatArDisplay(a.ar) : a.ar) + (markerTxt ? '\u00A0<span class="read-ayah-marker">' + markerTxt + '</span>' : '') + '</div>',
    trHtml: trHtml,
    trnHtml: '<div class="read-ayah-trn">' + trn.trnMeta + esc(trn.trnText) + '</div>',
    tafsirHtml: (typeof getSmartTafsirHtml === 'function') ? getSmartTafsirHtml(item, idx + 1, { skipEco: true, ctxPrefix: opts.inReader ? 'rm' : 'qd' }) : '',
    ecoHtml: ecoHtml
  };
}
if (typeof window !== 'undefined') window.buildSharedAyahCoreParts = buildSharedAyahCoreParts;

function _buildQuranDetailAyahHtml(item, a, idx) {
  var core = buildSharedAyahCoreParts(item, a, idx, { inReader: false });
  var isBm = (typeof IqraPersonalDhikr !== 'undefined') && IqraPersonalDhikr.isAyahBookmarked(state, item.id, idx);
  var playBtnHtml = item.type === 'surah'
    ? '<button type="button" class="ayah-play-btn" data-click="' + escAttr(JSON.stringify([['playDetailAyahAudio', String(item.id), idx]])) + '" aria-label="Слушать аят ' + escAttr(a.num) + '"><svg class="ico ico-sm"><use href="#i-play"/></svg>Слушать</button>'
    : '';
  return '<div class="read-ayah ' + (item.type === 'ayat' ? 'ayat-mode' : '') + '" id="q-detail-ayah-' + idx + '" data-verse-key="' + escAttr(core.verseKey) + '" data-anchor="qdetail-ayah-' + escAttr(core.verseKey || ('idx-' + idx)) + '">' +
    '<div class="read-ayah-num">' + esc(a.num) + '</div>' +
    core.arHtml +
    core.trHtml +
    core.trnHtml +
    core.tafsirHtml +
    core.ecoHtml +
    '<div class="ayah-actions-row">' +
      playBtnHtml +
      '<button type="button" class="ayah-copy-btn ayah-bookmark-btn' + (isBm ? ' is-active' : '') + '" data-bm-key="' + escAttr(item.id + ':' + idx) + '" data-click="' + escAttr(JSON.stringify([['toggleAyahBookmark', String(item.id), idx]])) + '" aria-pressed="' + (isBm ? 'true' : 'false') + '" aria-label="' + (isBm ? 'Убрать метку с аята ' : 'Добавить метку на аят ') + escAttr(a.num) + '"><svg class="ico ico-sm"><use href="#i-bookmark"/></svg>' + (isBm ? 'В метках' : 'Метка') + '</button>' +
      '<button type="button" class="ayah-copy-btn" data-click="' + escAttr(JSON.stringify([['copyAyah', String(item.id), idx]])) + '" aria-label="Скопировать аят ' + escAttr(a.num) + '"><svg class="ico ico-sm"><use href="#i-copy"/></svg>Копия</button>' +
      '<button type="button" class="ayah-share-btn" data-click="' + escAttr(JSON.stringify([['shareAyah', String(item.id), idx]])) + '" aria-label="Поделиться аятом ' + escAttr(a.num) + '"><svg class="ico ico-sm"><use href="#i-upload"/></svg>Поделиться</button>' +
    '</div>' +
  '</div>';
}

function showMoreQuranDetailAyahs() {
  var item = getQuranById(activeQuranId);
  if (!item) return;
  _quranDetailLimit += QURAN_DETAIL_BATCH;
  openQuran(activeQuranId, null, true);
}

function jumpQuranDetailAyah(ayahNumVal) {
  var item = getQuranById(activeQuranId);
  if (!item) return;
  var ayahs = parseAyahs(item);
  var num = Math.max(1, Math.min(ayahs.length, parseInt(ayahNumVal, 10) || 1));
  var targetIdx = num - 1;
  if (targetIdx >= _quranDetailLimit) {
    _quranDetailLimit = targetIdx + 20;
    openQuran(activeQuranId, targetIdx, true);
    return;
  }
  var el = document.getElementById('q-detail-ayah-' + targetIdx);
  if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function openQuran(id, targetAyahIdx, keepLimit, showOpts) {
  activeQuranId = id;
  if (typeof activeQuranAyahIdx !== 'undefined') {
    activeQuranAyahIdx = (typeof targetAyahIdx === 'number' && targetAyahIdx >= 0) ? targetAyahIdx : null;
  }
  var item = getQuranById(id); if (!item) return;
  if (!keepLimit) {
    var restoredLimit = (showOpts && showOpts.restoreScroll && showOpts.restoreScroll.extra && typeof showOpts.restoreScroll.extra.quranDetailLimit === 'number')
      ? showOpts.restoreScroll.extra.quranDetailLimit
      : 0;
    if (restoredLimit > 0) {
      _quranDetailLimit = restoredLimit;
    } else {
      _quranDetailLimit = (typeof targetAyahIdx === 'number' && targetAyahIdx >= QURAN_DETAIL_BATCH)
        ? (targetAyahIdx + 20)
        : QURAN_DETAIL_BATCH;
    }
  }
  trackEvent('quran/' + id, 'Сура/аят: ' + item.title);
  if (typeof trackUmamiEvent === 'function' && !keepLimit) {
    trackUmamiEvent('ayah_opened', {
      surahId: id,
      surahNumber: item.number || 0,
      ayah: (typeof targetAyahIdx === 'number' && targetAyahIdx >= 0) ? (targetAyahIdx + 1) : 1,
      view: 'detail'
    });
  }
  saveLastRead('quran', id);
  document.getElementById('quran-detail-title').textContent = item.type === 'surah' ? ('Сура ' + item.number + ' · ' + item.title) : item.title;

  var ayahs = parseAyahs(item);
  var isSurah = item.type === 'surah';
  var hasTargetAyah = (typeof targetAyahIdx === 'number' && targetAyahIdx >= 0 && targetAyahIdx < ayahs.length);
  var PREVIEW_COUNT = 3;
  var visibleEntries = [];
  var previewBannerHtml = '';

  if (!isSurah || keepLimit) {
    var visibleCountAll = Math.min(ayahs.length, _quranDetailLimit);
    visibleEntries = ayahs.slice(0, visibleCountAll).map(function (a, i) { return { a: a, idx: i }; });
  } else if (hasTargetAyah && targetAyahIdx >= PREVIEW_COUNT) {
    visibleEntries = [{ a: ayahs[targetAyahIdx], idx: targetAyahIdx }];
    previewBannerHtml =
      '<div class="qd-preview-bar">' +
        '<span>Показан выбранный аят ' + item.number + ':' + (targetAyahIdx + 1) + ' из ' + ayahs.length + '</span>' +
        '<button type="button" class="btn secondary btn-inline" data-click="' + escAttr(JSON.stringify([['openRead', String(item.id), targetAyahIdx]])) + '">Всю суру в Читателе</button>' +
      '</div>';
  } else {
    var prevSlice = ayahs.slice(0, Math.min(ayahs.length, PREVIEW_COUNT));
    visibleEntries = prevSlice.map(function (a, i) { return { a: a, idx: i }; });
    if (ayahs.length > PREVIEW_COUNT) {
      previewBannerHtml =
        '<div class="qd-preview-bar">' +
          '<span>Первые ' + PREVIEW_COUNT + ' аята для ознакомления · всего ' + ayahs.length + '</span>' +
        '</div>';
    }
  }
  var hasMore = (!isSurah || keepLimit) && ayahs.length > visibleEntries.length;

  var st = document.getElementById('quran-detail-star');
  if (st) {
    var fav = isFavorite(id);
    st.innerHTML = fav ? '<svg class="ico"><use href="#i-star-filled"/></svg>' : '<svg class="ico"><use href="#i-star"/></svg>';
    st.classList.toggle('starred', fav);
  }
  var el = document.getElementById('quran-detail-content');
  var showTr = !(typeof state !== 'undefined' && state && state.settings && state.settings.readerPrefs && state.settings.readerPrefs.showTranscription === false);
  el.classList.toggle('is-hide-transcription', !showTr);
  var bismillahHtml = '';
  if (item.bismillah) {
    bismillahHtml = '<div class="bismillah-card"><div class="b-ar ar-font" dir="rtl" lang="ar">' + esc(item.bismillah.arabic) + '</div><div class="b-tr">' + esc(item.bismillah.transcription) + '</div><div class="b-trn">' + esc(item.bismillah.translation) + '</div></div>';
  }

  var jumpHtml = '';
  if (ayahs.length >= 15 && keepLimit) {
    jumpHtml = '<div class="ayah-jumper">' +
      '<label for="qd-ayah-jump" class="aj-label">К аяту (1–' + ayahs.length + ')</label>' +
      '<input id="qd-ayah-jump" class="aj-input" type="number" min="1" max="' + ayahs.length + '" inputmode="numeric" placeholder="№" data-enter=\'[["jumpQuranDetailAyah",{"$":"value"}]]\'>' +
      '<button type="button" class="btn secondary btn-inline aj-btn" data-click=\'[["jumpQuranDetailAyahFromInput"]]\'>Перейти</button>' +
    '</div>';
  }

  var _qLinkify = function (h, skipRefs) {
    var out = h;
    if (!skipRefs && typeof IqraTafsirRefs !== 'undefined' && typeof IqraTafsirRefs.linkifySafeHtml === 'function') {
      out = IqraTafsirRefs.linkifySafeHtml(out, { lang: 'ru' });
    }
    out = (typeof IqraScholars !== 'undefined' && typeof IqraScholars.linkifyScholars === 'function')
      ? IqraScholars.linkifyScholars(out)
      : out;
    return _quranFormatSacred(out);
  };

  var _qNoteHtml = item.note
    ? ((typeof IqraDalil !== 'undefined' && typeof IqraDalil.renderNoteBlocksHtml === 'function')
        ? IqraDalil.renderNoteBlocksHtml(item.note, { linkify: _qLinkify })
        : _qLinkify(escNl(item.note)))
    : '';

  var formattedSub = formatSurahSubtitle(item);
  var heroKicker = item.type === 'surah' ? ('Сура ' + item.number + ' из 114') : (item.number ? ('Аяты · ' + item.number) : '');
  var heroTopHtml = (heroKicker || item.name_ar)
    ? '<div class="dh-surah-top">' +
        (heroKicker ? '<span class="dh-kicker">' + esc(heroKicker) + '</span>' : '') +
        (item.name_ar ? '<span class="dh-ar-name ar-font" dir="rtl" lang="ar">' + esc(item.name_ar) + '</span>' : '') +
      '</div>'
    : '';

  var activeTr = (typeof IqraTranslations !== 'undefined') ? IqraTranslations.getActiveTranslator() : 'kuliev';
  var translatorBarHtml = item.type === 'surah'
    ? '<div class="read-sub-toolbar">' +
        '<div class="seg read-tr-seg" role="group" aria-label="Выбор перевода смыслов">' +
          '<button type="button" data-translator-opt="kuliev" class="' + (activeTr === 'kuliev' ? 'active' : '') + '" data-click=\'[["setReaderTranslator","kuliev"]]\'>Э. Кулиев</button>' +
          '<button type="button" data-translator-opt="abuadel" class="' + (activeTr === 'abuadel' ? 'active' : '') + '" data-click=\'[["setReaderTranslator","abuadel"]]\'>Абу Адель</button>' +
        '</div>' +
      '</div>'
    : '';
  var readCtaLabel = isSurah ? ('Читать суру полностью (' + ayahs.length + ')') : 'Читать';
  var footerReaderCtaHtml = (isSurah && !keepLimit && ayahs.length > visibleEntries.length)
    ? '<button type="button" class="btn qd-continue-reader-btn" data-click="' + escAttr(JSON.stringify([hasTargetAyah ? ['openRead', String(item.id), targetAyahIdx] : ['openRead', String(item.id)]])) + '"><svg class="ico ico-sm"><use href="#i-book"/></svg>Читать всю суру в Читателе (' + ayahs.length + ' аятов)</button>'
    : '';
  var primaryReadAction = (typeof targetAyahIdx === 'number' && targetAyahIdx >= 0)
    ? ['openRead', String(item.id), targetAyahIdx]
    : ['openRead', String(item.id)];
  el.innerHTML =
    '<div class="detail-hero">' +
      heroTopHtml +
      '<div class="dh-title">' + esc(item.title) + '</div>' +
      (formattedSub ? '<div class="dh-sub">' + esc(formattedSub) + '</div>' : '') +
    '</div>' +
    (item.note ? '<div class="note-box"><svg class="ico ico-sm note-box-ico"><use href="#i-lightbulb"/></svg><div class="note-box-body">' + _qNoteHtml + '</div></div>' : '') +
    '<div class="detail-actions">' +
      '<button type="button" class="btn qd-primary-btn" data-click="' + escAttr(JSON.stringify([primaryReadAction])) + '"><svg class="ico ico-sm"><use href="#i-book"/></svg>' + esc(readCtaLabel) + '</button>' +
      '<button type="button" class="btn secondary" data-click="' + escAttr(JSON.stringify([['openMemorize', String(item.id)]])) + '"><svg class="ico ico-sm"><use href="#i-lightbulb"/></svg>Заучить</button>' +
      '<button type="button" class="btn secondary" data-click=\'[["openTajweedGuide"]]\'><svg class="ico ico-sm"><use href="#i-book"/></svg>Таджвид</button>' +
      '<button type="button" class="btn secondary" data-click="' + escAttr(JSON.stringify([['shareItem', 'quran', String(item.id)]])) + '"><svg class="ico ico-sm"><use href="#i-upload"/></svg>Поделиться</button>' +
      (item.type === 'surah' ? '<button type="button" class="btn secondary qd-split-toggle-btn" id="qd-split-tafsir-btn" aria-expanded="false" data-click=\'[["toggleQuranSplitTafsir"]]\'><svg class="ico ico-sm"><use href="#i-book"/></svg>Тафсир</button>' : '') +
    '</div>' +
    translatorBarHtml +
    '<button type="button" class="learned-toggle ' + (item.learned ? 'done' : '') + '" data-click="' + escAttr(JSON.stringify([['toggleQuranLearned', String(item.id)]])) + '">' +
      '<span class="lt-icon">' + (item.learned ? '<svg class="ico ico-sm"><use href="#i-check"/></svg>' : '<svg class="ico ico-sm"><use href="#i-book"/></svg>') + '</span>' +
      '<span class="lt-body">' +
        '<span class="lt-title">' + (item.learned ? 'Выучено' : 'Отметить как выучено') + '</span>' +
        '<span class="lt-sub">' + (item.learned ? (item.learnedAt ? 'Выучено ' + esc(item.learnedAt) : 'Нажми, чтобы снять отметку') : 'Изучи текст и отметь') + '</span>' +
      '</span>' +
    '</button>' +
    bismillahHtml +
    jumpHtml +
    previewBannerHtml +
    '<div class="spacer-sm"></div>' +
    visibleEntries.map(function (entry) { return _buildQuranDetailAyahHtml(item, entry.a, entry.idx); }).join('') +
    footerReaderCtaHtml +
    (hasMore ? '<button type="button" class="show-all-btn" data-click=\'[["showMoreQuranDetailAyahs"]]\'>Показать ещё аяты (' + visibleEntries.length + ' из ' + ayahs.length + ')</button>' : '') +
    (item.source ? '<div class="dh-section detail-source-block"><div class="dh-label">Источник</div><div class="dh-text muted detail-source-text">' + _qLinkify(esc(item.source), true) + '</div></div>' : '') +
    (typeof renderEcosystemSection === 'function' ? renderEcosystemSection('quran:' + item.id, { title: 'Связи в Умной книге', inReader: false }) : '') +
    transcriptionNote();
  if (item.type === 'surah' && typeof ensureAbuAdelLoadedForDom === 'function') {
    ensureAbuAdelLoadedForDom();
  }

  showScreen('screen-quran-detail', showOpts);
  var restoredSplit = (showOpts && showOpts.restoreScroll && showOpts.restoreScroll.extra && showOpts.restoreScroll.extra.splitTafsir)
    ? showOpts.restoreScroll.extra.splitTafsir
    : null;
  if (restoredSplit && restoredSplit.isOpen && restoredSplit.surah && restoredSplit.ayah && typeof openQuranSplitTafsir === 'function') {
    openQuranSplitTafsir(restoredSplit.surah, restoredSplit.ayah, {
      tab: restoredSplit.tab || '',
      scrollTop: typeof restoredSplit.scrollTop === 'number' ? restoredSplit.scrollTop : 0
    });
  } else if (restoredSplit && restoredSplit.isOpen === false && typeof closeQuranSplitTafsir === 'function') {
    closeQuranSplitTafsir();
  } else if (typeof window !== 'undefined' && window.innerWidth >= 768 && item.type === 'surah' && typeof openQuranSplitTafsir === 'function') {
    var splitAyah = (typeof targetAyahIdx === 'number' && targetAyahIdx >= 0) ? (targetAyahIdx + 1) : 1;
    if (!openQuranSplitTafsir(item.number, splitAyah)) {
      var foundSplit = false;
      for (var sn = 1; sn <= Math.min(ayahs.length, 20); sn++) {
        if (openQuranSplitTafsir(item.number, sn)) { foundSplit = true; break; }
      }
      if (!foundSplit && typeof closeQuranSplitTafsir === 'function') closeQuranSplitTafsir();
    }
  } else if (typeof closeQuranSplitTafsir === 'function') {
    closeQuranSplitTafsir();
  }
  if (!(showOpts && showOpts.restoreScroll) && typeof targetAyahIdx === 'number' && targetAyahIdx >= 0) {
    requestAnimationFrame(function () {
      var targetEl = document.getElementById('q-detail-ayah-' + targetAyahIdx);
      if (targetEl) {
        targetEl.classList.add('is-target-ayah');
        targetEl.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    });
  }
}

function toggleQuranLearned(id) {
  var item = getQuranById(id); if (!item) return;
  item.learned = !item.learned; item.learnedAt = item.learned ? todayKey() : '';
  if (typeof state !== 'undefined' && state) {
    if (!state.quranProgress || typeof state.quranProgress !== 'object' || Array.isArray(state.quranProgress)) {
      state.quranProgress = {};
    }
    if (item.learned) {
      state.quranProgress[id] = { learned: true, learnedAt: item.learnedAt };
    } else {
      delete state.quranProgress[id];
    }
  }
  save();
  if (typeof trackUmamiEvent === 'function') {
    trackUmamiEvent('feature_used', { feature: 'quran_learned_toggle', itemId: id, learned: !!item.learned });
  }
  if (item.learned) {
    if (typeof showMarkToast === 'function') {
      showMarkToast(item.type === 'surah' ? 'Сура завершена' : 'Отмечено изученным');
    }
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
      IqraPlatform.safeVibrate([20, 40, 20]);
    }
  }
  openQuran(id, null, true);
}
function goQuranList() {
  activeQuranId = null;
  if (typeof activeQuranAyahIdx !== 'undefined') activeQuranAyahIdx = null;
  if (typeof closeQuranSplitTafsir === 'function') closeQuranSplitTafsir();
  if (typeof _tabSession !== 'undefined' && _tabSession && _tabSession.quran) {
    _tabSession.quran.screenId = 'screen-quran';
    _tabSession.quran.quranId = null;
    _tabSession.quran.ayahIdx = null;
  }
  renderQuranList();
  var snap = typeof _screenScrollSnapshots !== 'undefined' ? _screenScrollSnapshots['screen-quran'] : null;
  showScreen('screen-quran', snap ? { restoreScroll: snap } : undefined);
}

function toggleAyahBookmark(quranId, ayahIdx) {
  var item = (typeof getQuranById === 'function') ? getQuranById(quranId) : null;
  if (!item || typeof IqraPersonalDhikr === 'undefined') return null;
  var res = IqraPersonalDhikr.toggleAyahBookmarkInState(state, item, Number(ayahIdx));
  if (!res) return null;
  if (res.action === 'limit') {
    if (typeof showMarkToast === 'function') showMarkToast('Максимум 50 меток');
    return res;
  }
  if (res.action !== 'added' && res.action !== 'removed') return res;
  if (res.action === 'added' && typeof trackUmamiEvent === 'function') {
    trackUmamiEvent('bookmark_added', { surahId: item.id, ayah: res.ayahIdx + 1 });
  }
  save();
  if (typeof showMarkToast === 'function') {
    showMarkToast(res.action === 'added' ? ('Метка добавлена (аят ' + (res.ayahIdx + 1) + ')') : 'Метка удалена');
  }
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
    IqraPlatform.safeVibrate(15);
  }
  if (typeof document !== 'undefined') {
    var bmKey = item.id + ':' + res.ayahIdx;
    var active = res.action === 'added';
    document.querySelectorAll('.ayah-bookmark-btn').forEach(function (btn) {
      if (btn.getAttribute('data-bm-key') !== bmKey) return;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (!btn.classList.contains('tasbih-star-btn')) {
        btn.innerHTML = '<svg class="ico ico-sm"><use href="#i-bookmark"/></svg>' + (active ? 'В метках' : 'Метка');
      }
    });
  }
  if (quranFilter === 'mine' && typeof renderQuranList === 'function') {
    renderQuranList();
  }
  if (typeof progTab !== 'undefined' && progTab === 'favorites' && typeof renderProgressFavorites === 'function') {
    renderProgressFavorites();
  }
  return res;
}

function jumpQuranDetailAyahFromInput() {
  var inp = typeof document !== 'undefined' ? document.getElementById('qd-ayah-jump') : null;
  if (inp) jumpQuranDetailAyah(inp.value);
}

function playDetailAyahAudio(id, idx) {
  if (typeof openRead === 'function') openRead(id, idx);
  if (typeof playAyahAudio === 'function') playAyahAudio(id, idx);
}

if (typeof window !== 'undefined') {
  window.toggleAyahBookmark = toggleAyahBookmark;
  window.jumpQuranDetailAyah = jumpQuranDetailAyah;
  window.jumpQuranDetailAyahFromInput = jumpQuranDetailAyahFromInput;
  window.playDetailAyahAudio = playDetailAyahAudio;
  window.showMoreQuranDetailAyahs = showMoreQuranDetailAyahs;
}
