"use strict";

/* ============================================================
   READER.JS — Полноэкранный режим чтения, таджвид, закладки, быстрый переход
   Проект «Икра» · v450
   ============================================================ */

var READ_AYAH_BATCH = 30;
var _readRenderState = { id: null, ayahs: [], item: null, renderedCount: 0, surahMap: null };
var _READER_AR_SIZES = [0.85, 1, 1.2, 1.45];
var _READER_AR_LABELS = { '0.85': 'S', '1': 'M', '1.2': 'L', '1.45': 'XL' };
var _readOpenSeq = 0;
var _readAbortCtrl = null;
var _readSentinelObs = null;
var _readPrefetchIdleId = 0;
var _readerViewMode = 'surah';
var _activeMushafPage = 1;
var _mushafMetaCache = null;
var _mushafMetaPromise = null;

function _loadMushafMeta() {
  if (_mushafMetaCache) return Promise.resolve(_mushafMetaCache);
  if (_mushafMetaPromise) return _mushafMetaPromise;
  var url = (typeof iqraResolveUrl === 'function') ? iqraResolveUrl('data/mushaf_meta.json') : './data/mushaf_meta.json';
  _mushafMetaPromise = fetch(url)
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (d) { _mushafMetaCache = d; _mushafMetaPromise = null; return d; })
    .catch(function () { _mushafMetaPromise = null; return null; });
  return _mushafMetaPromise;
}

function _disconnectReaderAsync() {
  if (_readSentinelObs) {
    try { _readSentinelObs.disconnect(); } catch (e) {}
    _readSentinelObs = null;
  }
  if (_readAbortCtrl) {
    try { _readAbortCtrl.abort(); } catch (e) {}
    _readAbortCtrl = null;
  }
  if (_readPrefetchIdleId) {
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.cancelSafeIdleCallback === 'function') {
      IqraPlatform.cancelSafeIdleCallback(_readPrefetchIdleId);
    } else {
      try { clearTimeout(_readPrefetchIdleId); } catch (e) {}
    }
    _readPrefetchIdleId = 0;
  }
}

function _bindReadScrollSentinel(container) {
  if (_readSentinelObs) {
    try { _readSentinelObs.disconnect(); } catch (e) {}
    _readSentinelObs = null;
  }
  if (typeof document === 'undefined' || typeof IntersectionObserver !== 'function') return;
  var sentinel = document.getElementById('read-more-sentinel');
  if (!sentinel) return;
  try {
    _readSentinelObs = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          if (_readRenderState && _readRenderState.renderedCount < _readRenderState.ayahs.length) {
            appendReadAyahBatch();
          }
          break;
        }
      }
    }, { root: container || null, rootMargin: '600px 0px' });
    _readSentinelObs.observe(sentinel);
  } catch (e) {
    _readSentinelObs = null;
  }
}

function _getReaderArSize() {
  var raw = (typeof state !== 'undefined' && state && state.settings && typeof state.settings.arSize === 'number')
    ? state.settings.arSize
    : 1;
  var best = 1;
  var bestDiff = Infinity;
  _READER_AR_SIZES.forEach(function (v) {
    var d = Math.abs(v - raw);
    if (d < bestDiff) { bestDiff = d; best = v; }
  });
  return best;
}

function _shouldShowReaderTranscription() {
  if (typeof state === 'undefined' || !state || !state.settings || !state.settings.readerPrefs) return true;
  return state.settings.readerPrefs.showTranscription !== false;
}

function _syncReaderToolbarState() {
  var showTr = _shouldShowReaderTranscription();
  var readBody = document.getElementById('read-body');
  if (readBody) readBody.classList.toggle('is-hide-transcription', !showTr);
  var qDetailBody = document.getElementById('quran-detail-content');
  if (qDetailBody) qDetailBody.classList.toggle('is-hide-transcription', !showTr);

  var trBtn = document.getElementById('read-tr-btn');
  if (trBtn) {
    trBtn.classList.toggle('active', showTr);
    trBtn.setAttribute('aria-pressed', showTr ? 'true' : 'false');
  }

  var curScale = _getReaderArSize();
  var idx = _READER_AR_SIZES.indexOf(curScale);
  var valEl = document.getElementById('read-size-val');
  if (valEl) valEl.textContent = _READER_AR_LABELS[String(curScale)] || 'M';
  var decBtn = document.getElementById('read-size-dec');
  if (decBtn) decBtn.disabled = idx <= 0;
  var incBtn = document.getElementById('read-size-inc');
  if (incBtn) incBtn.disabled = idx >= _READER_AR_SIZES.length - 1;
}

function toggleReaderTranscription() {
  if (typeof state === 'undefined' || !state) return;
  if (!state.settings) state.settings = {};
  if (!state.settings.readerPrefs || typeof state.settings.readerPrefs !== 'object') {
    state.settings.readerPrefs = { showTranscription: true, pageBatch: 40 };
  }
  var next = state.settings.readerPrefs.showTranscription === false;
  state.settings.readerPrefs.showTranscription = next;
  if (typeof save === 'function') save();
  _syncReaderToolbarState();
  if (typeof trackUmamiEvent === 'function') {
    trackUmamiEvent('feature_used', { feature: 'reader_transcription', enabled: !!next });
  }
  if (typeof showMarkToast === 'function') {
    showMarkToast(next ? 'Транскрипция показана' : 'Транскрипция скрыта');
  }
}

function stepReaderArSize(delta) {
  var cur = _getReaderArSize();
  var idx = _READER_AR_SIZES.indexOf(cur);
  if (idx < 0) idx = 1;
  var nextIdx = Math.max(0, Math.min(_READER_AR_SIZES.length - 1, idx + (delta > 0 ? 1 : -1)));
  var nextSize = _READER_AR_SIZES[nextIdx];
  if (typeof setArSize === 'function') {
    setArSize(nextSize);
  } else if (typeof state !== 'undefined' && state && state.settings) {
    state.settings.arSize = nextSize;
    if (document.documentElement) document.documentElement.style.setProperty('--ar-scale', nextSize);
    if (typeof save === 'function') save();
  }
  _syncReaderToolbarState();
}

function readPrevSurah() {
  if (_readerViewMode === 'mushaf') { prevMushafPage(); return; }
  if (!activeReadId) return;
  var idx = state.quran.findIndex(function (q) { return q.id === activeReadId; });
  if (idx > 0) { openRead(state.quran[idx - 1].id, null, 'prev'); }
}
function readNextSurah() {
  if (_readerViewMode === 'mushaf') { nextMushafPage(); return; }
  if (!activeReadId) return;
  var idx = state.quran.findIndex(function (q) { return q.id === activeReadId; });
  if (idx > -1 && idx < state.quran.length - 1) { openRead(state.quran[idx + 1].id, null, 'next'); }
}

const TAJWEED_LEGEND = [
  ['madda_normal', 'Мадд табии — естественное удлинение, 2 счёта'], ['madda_permissible', 'Мадд ‘арид ли-с-сукун — при остановке в конце аята, 2/4/6 счётов'],
  ['madda_munfasil', 'Мадд джаиз мунфасиль — мадд в конце слова и хамза в следующем, 4–5 счётов'],
  ['madda_obligatory', 'Мадд ваджиб муттасиль — мадд и хамза в одном слове, 4–5 счётов'], ['madda_necessary', 'Мадд лязим — необходимое удлинение, 6 счётов'],
  ['qalqalah', 'Калькаля — «отскок» звука на буквах ق ط ب ج د с сукуном'], ['ghunnah', 'Гунна — носовой звук, 2 счёта'],
  ['ikhfa', 'Ихфа — сокрытие нун сакины или танвина перед 15 буквами'], ['ikhfa_shafawi', 'Ихфа шафави — сокрытие мим сакины перед ب'],
  ['idghaam_ghunnah', 'Идгам с гунной — перед буквами ي ن م و'], ['idghaam_no_ghunnah', 'Идгам без гунны — перед буквами ل ر'],
  ['idghaam_shafawi', 'Идгам шафави — слияние мим сакины со следующей мим'], ['idghaam_mutajanisayn', 'Идгам мутаджанисайн — слияние букв одного выхода'],
  ['idghaam_mutaqaribayn', 'Идгам мутакарибайн — слияние букв близких выходов'], ['iqlab', 'Иклаб — нун сакина или танвин перед ب превращаются в мим'],
  ['ham_wasl', 'Хамзат аль-васль — не произносится при слитном чтении'], ['laam_shamsiyah', 'Лям шамсия — сливается со следующей буквой'],
  ['silent', 'Непроизносимая буква — пишется, но не читается']
];
function tajweedLegendHtml() {
  var items = TAJWEED_LEGEND.map(function (r) {
    return '<button type="button" class="tl-item tl-item-btn" data-click="' + escAttr(JSON.stringify([['openTajweedGuide', r[0]]])) + '"><i class="tajweed-' + escAttr(r[0]) + '"></i><span>' + esc(r[1]) + '</span></button>';
  }).join('');
  return '<details class="tajweed-legend">' +
    '<summary><span class="tl-title">Справка по таджвиду</span></summary>' +
    '<div class="tl-actions-row">' +
      '<button type="button" class="btn secondary btn-inline tl-guide-btn" data-click=\'[["openTajweedGuide"]]\'><svg class="ico ico-sm"><use href="#i-book"/></svg>Подробный разбор 18 правил с примерами</button>' +
    '</div>' +
    '<div class="tl-items">' + items + '</div>' +
    '<div class="tl-note">Чтение Хафс ‘ан ‘Асым, расм аль-‘Усмани. Нажмите на правило, чтобы открыть разбор с примером из Корана.</div>' +
  '</details>';
}

function tajweedDescription(rule) {
  for (var i = 0; i < TAJWEED_LEGEND.length; i++) {
    if (TAJWEED_LEGEND[i][0] === rule) return TAJWEED_LEGEND[i][1];
  }
  return '';
}

function openTajweedGuide(initialRule) {
  var modal = document.getElementById('modal-content');
  var bg = document.getElementById('modal-bg');
  if (!modal || !bg) return;
  if (typeof trackUmamiEvent === 'function') {
    trackUmamiEvent('feature_used', { feature: 'tajweed_guide', rule: initialRule ? String(initialRule) : 'all' });
  }

  var groups = (typeof IqraScholars !== 'undefined' && Array.isArray(IqraScholars.TAJWEED_GUIDE_GROUPS))
    ? IqraScholars.TAJWEED_GUIDE_GROUPS
    : [];

  var groupsHtml = groups.map(function (grp) {
    var cards = (grp.rules || []).map(function (r) {
      var activeCls = (initialRule && initialRule === r.id) ? ' is-highlighted' : '';
      return '<div class="tg-rule-card' + activeCls + '" data-rule-id="' + escAttr(r.id) + '">' +
        '<div class="tg-rule-top">' +
          '<div class="tg-rule-name"><i class="tajweed-' + escAttr(r.id) + '"></i><span>' + esc(r.name) + '</span></div>' +
          (r.timing ? '<span class="tg-timing">' + esc(r.timing) + '</span>' : '') +
        '</div>' +
        '<div class="tg-rule-desc">' + esc(r.summary) + '</div>' +
        '<div class="tg-example-box">' +
          '<div class="tajweed-example ar-font" dir="rtl" lang="ar">' + r.exampleHtml + '</div>' +
          (r.exampleRef ? '<div class="tg-example-ref">' + esc(r.exampleRef) + '</div>' : '') +
        '</div>' +
      '</div>';
    }).join('');
    return '<section class="tg-group">' +
      '<div class="tg-group-head">' +
        '<h3 class="tg-group-title">' + esc(grp.title) + '</h3>' +
        (grp.subtitle ? '<div class="tg-group-sub">' + esc(grp.subtitle) + '</div>' : '') +
      '</div>' +
      '<div class="tg-group-list">' + cards + '</div>' +
    '</section>';
  }).join('');

  if (!groupsHtml) {
    groupsHtml = '<div class="tm-list">' + TAJWEED_LEGEND.map(function (r) {
      return '<div class="tm-item"><i class="tajweed-' + escAttr(r[0]) + '"></i><div class="tm-txt"><div class="tm-name">' + esc(r[1]) + '</div></div></div>';
    }).join('') + '</div>';
  }

  modal.className = 'modal tajweed-guide-modal';
  modal.innerHTML =
    '<div class="tm-head">' +
      '<h2 class="tm-title"><svg class="ico ico-sm"><use href="#i-book"/></svg>Справка по таджвиду (18 правил)</h2>' +
      '<button type="button" class="tm-close" aria-label="Закрыть" data-click=\'[["closeModal"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="tg-intro">Чтение по риваяту Хафс ‘ан ‘Асым. Буквы без правил остаются нейтральными, а цвет отмечает место, где действует правило.</div>' +
    '<div class="tg-body">' + groupsHtml + '</div>' +
    '<button type="button" class="btn secondary tg-close-btn" data-click=\'[["closeModal"]]\'>Закрыть</button>';

  if (typeof IqraTajweed !== 'undefined' && typeof IqraTajweed.applyTajweedHighlightsFromSpans === 'function') {
    modal.querySelectorAll('.tajweed-example').forEach(function (exEl) {
      IqraTajweed.applyTajweedHighlightsFromSpans(exEl, { deferRebuild: true });
    });
  }

  bg.style.backgroundColor = '';
  bg.style.backdropFilter = '';
  bg.style.webkitBackdropFilter = '';
  bg.classList.add('active');

  if (typeof IqraTajweed !== 'undefined' && typeof IqraTajweed.rebuildHighlights === 'function') {
    IqraTajweed.rebuildHighlights({ flushPaint: true });
  }

  var safeInitialRule = (initialRule && /^[a-z0-9_]+$/i.test(String(initialRule))) ? String(initialRule) : '';
  if (safeInitialRule) {
    requestAnimationFrame(function () {
      var target = modal.querySelector('[data-rule-id="' + safeInitialRule + '"]');
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    });
  }
}

function openTajweedInfo(ayahBlock) {
  if (!ayahBlock) return;
  var rulesEl = ayahBlock.querySelector('.ayah-tajweed-rules');
  if (!rulesEl) return;
  var items = rulesEl.querySelectorAll('.rule-item');
  if (!items.length) return;

  var numEl = ayahBlock.querySelector('.read-ayah-num');
  var ayahNum = numEl ? numEl.textContent.trim() : '';
  var seen = {};
  var rows = '';

  items.forEach(function (item) {
    var i = item.querySelector('i');
    if (!i) return;
    var rule = null;
    for (var k = 0; k < i.classList.length; k++) {
      var c = i.classList[k];
      if (c.indexOf('tajweed-') === 0) { rule = c.slice('tajweed-'.length); break; }
    }
    if (!rule || seen[rule]) return;
    seen[rule] = true;
    var name = item.textContent.trim();
    var desc = tajweedDescription(rule);
    rows += '<button type="button" class="tm-item tm-item-btn" data-click="' + escAttr(JSON.stringify([['openTajweedGuide', String(rule)]])) + '"><i class="tajweed-' + escAttr(rule) + '"></i>' +
      '<div class="tm-txt"><div class="tm-name">' + esc(name) + '</div>' +
      (desc ? '<div class="tm-desc">' + esc(desc) + '</div>' : '') +
      '<div class="tm-more">Пример в полном разборе ›</div>' +
      '</div></button>';
  });

  if (!rows) return;

  var modal = document.getElementById('modal-content');
  var bg = document.getElementById('modal-bg');
  if (!modal || !bg) return;

  modal.className = 'modal tajweed-modal';
  modal.innerHTML =
    '<div class="tm-head">' +
      '<h2 class="tm-title"><svg class="ico ico-sm"><use href="#i-book"/></svg>Таджвид · аят ' + esc(ayahNum) + '</h2>' +
      '<button type="button" class="tm-close" aria-label="Закрыть" data-click=\'[["closeModal"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="tm-body">' +
      '<div class="tm-ayah-label">Правила в этом аяте</div>' +
      '<div class="tm-list">' + rows + '</div>' +
      '<button type="button" class="btn secondary tm-full-guide-btn" data-click=\'[["openTajweedGuide"]]\'>Полный разбор таджвида · 18 правил</button>' +
      '<div class="tm-note">Чтение Хафс ‘ан ‘Асым.</div>' +
    '</div>';

  bg.style.backgroundColor = '';
  bg.style.backdropFilter = '';
  bg.style.webkitBackdropFilter = '';

  bg.classList.add('active');
}

function _readerFormatSacred(safeHtml) {
  if (typeof IqraScholars !== 'undefined' && typeof IqraScholars.formatSacredTermsHtml === 'function') {
    return IqraScholars.formatSacredTermsHtml(safeHtml);
  }
  return safeHtml;
}

function toggleAyahTrDisclosure(summaryEl, ev) {
  if (ev) {
    if (typeof ev.preventDefault === 'function') ev.preventDefault();
    if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
  }
  var details = (summaryEl && typeof summaryEl.closest === 'function')
    ? summaryEl.closest('details')
    : (summaryEl && summaryEl.parentNode);
  if (!details || String(details.tagName || '').toUpperCase() !== 'DETAILS') return false;
  var nextOpen = !details.open;
  details.open = nextOpen;
  if (summaryEl && typeof summaryEl.setAttribute === 'function') {
    summaryEl.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
  }
  return nextOpen;
}

function buildAyahTranscriptionDisclosureHtml(trText) {
  if (!trText) return '';
  return '<details class="ayah-tr-disclosure">' +
    '<summary class="ayah-tr-summary" data-click=\'[["toggleAyahTrDisclosure",{"$":"el"},{"$":"event"}]]\' aria-expanded="false">' +
      '<span class="ayah-tr-arrow" aria-hidden="true"></span>' +
      '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-eye"/></svg>' +
      '<span class="ayah-tr-label">Транскрипция</span>' +
      '<span class="ayah-tr-hint"></span>' +
    '</summary>' +
    '<div class="ayah-tr-body"><div class="read-ayah-tr">' + esc(trText) + '</div></div>' +
  '</details>';
}

function _getTadabburKey(itemId, idx) {
  return String(itemId || '') + ':' + String(idx);
}

function _getTadabburNote(itemId, idx) {
  if (typeof state === 'undefined' || !state || !state.tadabburNotes || typeof state.tadabburNotes !== 'object') return '';
  var v = state.tadabburNotes[_getTadabburKey(itemId, idx)];
  return typeof v === 'string' ? v : '';
}

function _buildReadAyahHtml(item, a, idx, idPrefix) {
  var core = (typeof buildSharedAyahCoreParts === 'function')
    ? buildSharedAyahCoreParts(item, a, idx, { inReader: true })
    : {
        verseKey: item.type === 'surah' ? (item.number + ':' + (idx + 1)) : (/^\d+:\d+$/.test(String(a.num || '')) ? String(a.num) : (item.number && String(item.number).indexOf('-') === -1 ? String(item.number) : '')),
        markerTxt: item.type === 'surah' ? ayahMarker(a.num) : '',
        arHtml: '<div class="read-ayah-ar ar-font" dir="rtl" lang="ar" data-raw="' + escAttr(a.ar) + '"' + (item.type === 'surah' ? ' data-marker="' + escAttr(ayahMarker(a.num)) + '"' : '') + '>' + esc(typeof formatArDisplay === 'function' ? formatArDisplay(a.ar) : a.ar) + (item.type === 'surah' ? '\u00A0<span class="read-ayah-marker">' + ayahMarker(a.num) + '</span>' : '') + '</div>',
        trHtml: buildAyahTranscriptionDisclosureHtml(a.tr),
        trnHtml: '<div class="read-ayah-trn">' + esc(a.trn || '') + '</div>',
        tafsirHtml: getSmartTafsirHtml(item, idx + 1, { skipEco: true, ctxPrefix: 'rm' }),
        ecoHtml: typeof renderAyahEcosystemDetails === 'function' ? renderAyahEcosystemDetails('ayah:' + item.id + '#' + (idx + 1), { inReader: true }) : ''
      };

  var playBtnHtml = item.type === 'surah'
    ? '<button type="button" class="ayah-play-btn" data-click="' + escAttr(JSON.stringify([['playAyahAudio', String(item.id), idx]])) + '" aria-label="Слушать аят ' + escAttr(a.num) + '"><svg class="ico ico-sm"><use href="#i-play"/></svg>Слушать</button>'
    : '';

  var metaBadges = '';
  if (item.type === 'surah' && typeof IqraMushafMeta !== 'undefined') {
    if (IqraMushafMeta.isSajdahAyah(item.number, idx + 1)) {
      metaBadges += '<button type="button" class="sajdah-badge" data-click=\'' + escAttr(JSON.stringify([['openWaqfInfo', item.number, idx + 1, 1]])) + '\'>Саджда</button>';
    }
    var waqfs = IqraMushafMeta.detectWaqfSigns(a.ar);
    if (waqfs.length) {
      metaBadges += '<button type="button" class="waqf-pill" data-click=\'' + escAttr(JSON.stringify([['openWaqfInfo', item.number, idx + 1, 0]])) + '\' aria-label="Знаки остановки вакф">Вакф: <span class="ar-inline" dir="rtl" lang="ar">' + esc(waqfs.map(function (w) { return w.badge || w.mark; }).join(' · ')) + '</span></button>';
    }
  }

  var noteVal = _getTadabburNote(item.id, idx);
  var notePreview = noteVal
    ? '<div class="tadabbur-preview" data-click=\'' + escAttr(JSON.stringify([['openTadabburNote', item.id, idx]])) + '\'><span class="tadabbur-preview-lbl">Личная заметка</span><span>' + esc(noteVal) + '</span></div>'
    : '';

  var trayId = (idPrefix || '') + 'ayah-more-' + idx;
  var hasNoteBadge = noteVal ? '<span class="ayah-more-badge" title="Есть заметка">*</span>' : '';
  var isBm = (typeof IqraPersonalDhikr !== 'undefined') && IqraPersonalDhikr.isAyahBookmarked(state, item.id, idx);
  var blockId = (idPrefix || '') + 'ayah-' + idx;

  return '<div class="read-ayah ' + (item.type === 'ayat' || item.type === 'ruqyah' ? 'ayat-mode' : '') + '" id="' + escAttr(blockId) + '" data-verse-key="' + escAttr(core.verseKey) + '" data-anchor="read-ayah-' + escAttr(core.verseKey || ('idx-' + idx)) + '">' +
    '<div class="read-ayah-head-row">' +
      '<div class="read-ayah-num">' + esc(a.num) + '</div>' +
      (metaBadges ? '<div class="read-ayah-badges">' + metaBadges + '</div>' : '') +
    '</div>' +
    core.arHtml +
    core.trHtml +
    core.trnHtml +
    notePreview +
    core.tafsirHtml +
    core.ecoHtml +
    '<div class="ayah-actions-row">' +
      playBtnHtml +
      '<button type="button" class="ayah-copy-btn ayah-bookmark-btn' + (isBm ? ' is-active' : '') + '" data-bm-key="' + escAttr(item.id + ':' + idx) + '" data-click="' + escAttr(JSON.stringify([['toggleAyahBookmark', String(item.id), idx]])) + '" aria-pressed="' + (isBm ? 'true' : 'false') + '"><svg class="ico ico-sm"><use href="#i-bookmark"/></svg>' + (isBm ? 'В метках' : 'Метка') + '</button>' +
      '<button type="button" class="ayah-copy-btn" data-click="' + escAttr(JSON.stringify([['copyAyah', String(item.id), idx]])) + '" aria-label="Скопировать аят ' + escAttr(a.num) + '">' +
        '<svg class="ico ico-sm"><use href="#i-copy"/></svg>Копия' +
      '</button>' +
      '<button type="button" class="ayah-copy-btn ayah-more-btn" data-click=\'[["toggleAyahMoreActions",{"$":"el"}]]\' aria-expanded="false" aria-controls="' + escAttr(trayId) + '" aria-label="Ещё действия для аята ' + escAttr(a.num) + '">' +
        '<span>Ещё</span>' + hasNoteBadge +
      '</button>' +
      '<div class="ayah-more-actions" id="' + escAttr(trayId) + '" hidden>' +
        '<button class="ayah-tajweed-btn" type="button" data-click=\'[["openTajweedInfoForEl",{"$":"el"}]]\' aria-label="Справка по таджвиду">' +
          '<svg class="ico ico-sm"><use href="#i-info"/></svg>Таджвид' +
        '</button>' +
        '<button type="button" class="ayah-copy-btn" data-click=\'' + escAttr(JSON.stringify([['openTadabburNote', item.id, idx]])) + '\' aria-label="Личная заметка к аяту">' +
          '<svg class="ico ico-sm"><use href="#i-edit"/></svg>' + (noteVal ? 'Заметка*' : 'Заметка') +
        '</button>' +
        '<button type="button" class="ayah-share-btn" data-click=\'' + escAttr(JSON.stringify([['openAyahShareStudio', item.id, idx]])) + '\'><svg class="ico ico-sm"><use href="#i-upload"/></svg>Карточка</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function _syncAyahMoreBadge(ayahBlock) {
  if (!ayahBlock) return;
  var btn = ayahBlock.querySelector('.ayah-more-btn');
  if (!btn) return;
  var oldBadge = btn.querySelector('.ayah-more-badge');
  var hasNote = !!ayahBlock.querySelector('.tadabbur-preview');
  var hasMut = !!ayahBlock.querySelector('.mut-badge-btn');
  var extras = (hasNote ? 1 : 0) + (hasMut ? 1 : 0);
  if (extras <= 0) {
    if (oldBadge && oldBadge.parentNode) oldBadge.parentNode.removeChild(oldBadge);
    return;
  }
  var badge = oldBadge;
  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'ayah-more-badge';
    btn.appendChild(badge);
  }
  badge.textContent = hasMut ? String(extras) : '*';
}

function toggleAyahMoreActions(btnEl) {
  if (!btnEl || typeof btnEl.closest !== 'function') return false;
  var row = btnEl.closest('.ayah-actions-row');
  if (!row) return false;
  var tray = row.querySelector('.ayah-more-actions');
  if (!tray) return false;
  var nextOpen = !!tray.hidden;
  tray.hidden = !nextOpen;
  btnEl.classList.toggle('is-open', nextOpen);
  btnEl.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
  return nextOpen;
}

function _refreshTajweedButtons(container) {
  if (!container) return;
  container.querySelectorAll('.read-ayah').forEach(function (ayahBlock) {
    var btn = ayahBlock.querySelector('.ayah-tajweed-btn');
    if (!btn) return;
    var hasRules = ayahBlock.querySelector('.ayah-tajweed-rules .rule-item');
    if (hasRules) btn.classList.add('visible');
    else btn.classList.remove('visible');
  });
}

async function appendReadAyahBatch(nextCount) {
  var st = _readRenderState;
  var listHost = document.getElementById('read-ayahs-host');
  var moreBtn = document.getElementById('read-more-ayahs-btn');
  if (!st.item || !listHost) return;

  var startIdx = st.renderedCount;
  var endIdx = Math.min(st.ayahs.length, startIdx + (nextCount || READ_AYAH_BATCH));
  if (endIdx <= startIdx) return;

  var html = '';
  for (var i = startIdx; i < endIdx; i++) {
    html += _buildReadAyahHtml(st.item, st.ayahs[i], i);
  }
  var temp = document.createElement('div');
  temp.innerHTML = html;
  var appendedNodes = temp.children ? Array.prototype.slice.call(temp.children) : [];
  if (appendedNodes.length) {
    appendedNodes.forEach(function (n) { listHost.appendChild(n); });
  } else if (typeof listHost.insertAdjacentHTML === 'function') {
    listHost.insertAdjacentHTML('beforeend', html);
  } else {
    listHost.innerHTML = (listHost.innerHTML || '') + html;
  }
  st.renderedCount = endIdx;

  if (st.renderedCount >= st.ayahs.length) {
    if (moreBtn) moreBtn.remove();
    var sent = document.getElementById('read-more-sentinel');
    if (sent) sent.remove();
    if (_readSentinelObs) {
      try { _readSentinelObs.disconnect(); } catch (e) {}
      _readSentinelObs = null;
    }
  } else if (moreBtn) {
    moreBtn.textContent = 'Показать следующие аяты (' + st.renderedCount + ' из ' + st.ayahs.length + ')';
  }

  if (st.surahMap && typeof renderTajweedForElement === 'function') {
    appendedNodes.forEach(function (ayahBlock) {
      var arEl = ayahBlock.querySelector('.read-ayah-ar');
      renderTajweedForElement(arEl, ayahBlock, st.surahMap, { deferRebuild: true });
    });
    if (typeof IqraTajweed !== 'undefined' && typeof IqraTajweed.rebuildHighlights === 'function') {
      IqraTajweed.rebuildHighlights({ flushPaint: true });
    }
    _refreshTajweedButtons(listHost);
  }
  if (typeof hydrateAdvancedReaderFeatures === 'function' && st.item) {
    try { hydrateAdvancedReaderFeatures(listHost, st.item); } catch (e) {}
  }
}

async function jumpToReadAyah(ayahNumVal) {
  var st = _readRenderState;
  if (!st.item || !st.ayahs.length) return;
  var num = Math.max(1, Math.min(st.ayahs.length, parseInt(ayahNumVal, 10) || 1));
  var targetIdx = num - 1;
  if (targetIdx >= st.renderedCount) {
    await appendReadAyahBatch((targetIdx + 20) - st.renderedCount);
  }
  var host = document.getElementById('read-ayahs-host');
  if (host) {
    host.querySelectorAll('.read-ayah.is-target-ayah').forEach(function (node) {
      node.classList.remove('is-target-ayah');
    });
  }
  var jumpInput = document.getElementById('rm-ayah-jump');
  if (jumpInput) jumpInput.value = String(num);
  var jumpRange = document.getElementById('rm-ayah-slider');
  if (jumpRange) jumpRange.value = String(num);
  var el = document.getElementById('ayah-' + targetIdx);
  if (el) {
    if (typeof window.__iqraSuppressFocusHide === 'function') window.__iqraSuppressFocusHide(1100);
    el.classList.add('is-target-ayah');
    el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}

function _tocArabicSnippet(arText, maxWords) {
  var clean = String(arText || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  var words = clean.split(' ');
  var limit = maxWords || 6;
  if (words.length <= limit) return clean;
  return words.slice(0, limit).join(' ') + ' …';
}

function _tocTextSnippet(txt, maxLen) {
  if (typeof excerptTextWords === 'function') {
    return excerptTextWords(txt, maxLen || 96);
  }
  var clean = String(txt || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  var limit = maxLen || 96;
  if (clean.length <= limit) return clean;
  var slice = clean.slice(0, limit);
  var lastSpace = slice.lastIndexOf(' ');
  if (lastSpace > Math.floor(limit * 0.45)) slice = slice.slice(0, lastSpace);
  return slice.replace(/[,;:\-—\s]+$/, '') + '…';
}

function buildSurahTocData(item, ayahs, opts) {
  var list = Array.isArray(ayahs) ? ayahs : [];
  var total = list.length;
  var options = opts || {};
  var step = options.step || (total >= 120 ? 20 : (total >= 40 ? 10 : 5));
  var currentNum = Math.max(1, Math.min(Math.max(1, total), parseInt(options.currentAyahNum, 10) || 1));

  var bookmarkSet = {};
  if (Array.isArray(options.bookmarks) && item && item.id) {
    options.bookmarks.forEach(function (bm) {
      if (bm && bm.quranId === item.id && typeof bm.ayahIdx === 'number') {
        bookmarkSet[bm.ayahIdx + 1] = true;
      }
    });
  }

  var ranges = [];
  for (var start = 1; start <= total; start += step) {
    var end = Math.min(total, start + step - 1);
    ranges.push({
      start: start,
      end: end,
      label: start === end ? String(start) : (start + '–' + end)
    });
  }

  var tafsirCheck = typeof options.hasTafsir === 'function' ? options.hasTafsir : null;
  var entries = list.map(function (a, idx) {
    var num = idx + 1;
    var displayNum = a && a.num ? String(a.num) : String(num);
    var arRaw = (a && a.ar) ? a.ar : '';
    var trnRaw = (a && a.trn) ? a.trn : '';
    var trRaw = (a && a.tr) ? a.tr : '';
    return {
      idx: idx,
      num: num,
      displayNum: displayNum,
      arSnippet: _tocArabicSnippet(arRaw, 6),
      trnSnippet: _tocTextSnippet(trnRaw || trRaw, 92),
      searchText: (num + ' ' + displayNum + ' ' + trnRaw + ' ' + trRaw + ' ' + arRaw).toLowerCase(),
      isCurrent: num === currentNum,
      bookmarked: !!bookmarkSet[num],
      hasTafsir: !!(tafsirCheck && tafsirCheck(num))
    };
  });

  return {
    id: item ? item.id : '',
    number: (item && item.type === 'surah' && item.number) ? item.number : null,
    title: item ? item.title : 'Сура',
    nameAr: (item && item.name_ar) ? item.name_ar : '',
    nameTranslation: (item && item.name_translation)
      ? item.name_translation
      : (item && item.subtitle ? String(item.subtitle).split(' · ')[0].trim() : ''),
    subtitle: (item && item.subtitle) ? item.subtitle : '',
    total: total,
    step: step,
    currentNum: currentNum,
    ranges: ranges,
    entries: entries
  };
}

function generateSurahTocModalHtml(tocData) {
  var rangesHtml = tocData.ranges.map(function (r, idx) {
    var activeRange = tocData.currentNum >= r.start && tocData.currentNum <= r.end;
    return '<button type="button" class="stoc-range-chip' + (activeRange || (idx === 0 && !tocData.currentNum) ? ' active' : '') + '" ' +
      'data-range-start="' + r.start + '" data-click=\'[["scrollSurahTocSection",' + r.start + ']]\'>' + esc(r.label) + '</button>';
  }).join('');

  var rowsHtml = tocData.entries.map(function (e) {
    var badges = '';
    if (e.isCurrent) badges += '<span class="stoc-badge is-current">Читаете</span>';
    if (e.bookmarked) badges += '<span class="stoc-badge is-bm">Метка</span>';
    if (e.hasTafsir) badges += '<span class="stoc-badge is-tf">Тафсир</span>';
    return '<button type="button" class="stoc-row' + (e.isCurrent ? ' is-current' : '') + '" ' +
      'id="stoc-ayah-' + e.num + '" data-ayah-num="' + e.num + '" data-search="' + escAttr(e.searchText) + '" ' +
      'data-click=\'[["selectSurahTocAyah",' + e.num + ']]\'>' +
        '<div class="stoc-row-top">' +
          '<span class="stoc-num">' + esc(e.displayNum) + '</span>' +
          (badges ? '<span class="stoc-badges">' + badges + '</span>' : '') +
          (e.arSnippet ? '<span class="stoc-ar ar-font" dir="rtl" lang="ar">' + esc(e.arSnippet) + '</span>' : '') +
        '</div>' +
        (e.trnSnippet ? '<div class="stoc-trn">' + esc(e.trnSnippet) + '</div>' : '') +
      '</button>';
  }).join('');

  var surahBarHtml = (tocData.number || tocData.nameAr || tocData.nameTranslation)
    ? '<div class="stoc-surah-bar">' +
        '<div class="stoc-surah-info">' +
          (tocData.number ? '<span class="stoc-surah-num">Сура № ' + esc(tocData.number) + '</span>' : '') +
          (tocData.nameTranslation ? '<span class="stoc-surah-trn">«' + esc(tocData.nameTranslation) + '»</span>' : '') +
        '</div>' +
        (tocData.nameAr ? '<span class="stoc-surah-ar ar-font" dir="rtl" lang="ar">' + esc(tocData.nameAr) + '</span>' : '') +
      '</div>'
    : '';

  return '<div class="tm-head">' +
      '<h2 class="tm-title"><svg class="ico ico-sm"><use href="#i-scroll"/></svg>Оглавление · ' + esc(tocData.title) + '</h2>' +
      '<button type="button" class="tm-close" aria-label="Закрыть" data-click=\'[["closeModal"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="stoc-controls">' +
      surahBarHtml +
      '<div class="stoc-meta-row">' +
        '<span class="stoc-count">Всего аятов: ' + tocData.total + '</span>' +
        '<span class="stoc-hint">Нажмите на аят для быстрого перехода</span>' +
      '</div>' +
      '<div class="stoc-search-wrap">' +
        '<svg class="ico ico-sm stoc-search-ico"><use href="#i-search"/></svg>' +
        '<input type="search" id="surah-toc-search" class="stoc-search-input" placeholder="Номер аята или слово из перевода…" ' +
          'aria-label="Поиск по аятам суры" data-input=\'[["filterSurahToc",{"$":"value"}]]\'>' +
      '</div>' +
      (tocData.ranges.length > 1 ? '<div class="stoc-ranges" id="stoc-ranges">' + rangesHtml + '</div>' : '') +
    '</div>' +
    '<div class="tg-body stoc-body" id="stoc-body">' +
      '<div class="stoc-list" id="stoc-list">' + rowsHtml + '</div>' +
      '<div class="stoc-empty" id="stoc-empty" hidden>Ничего не найдено. Попробуйте другой номер или слово.</div>' +
    '</div>' +
    '<button type="button" class="btn secondary tg-close-btn" data-click=\'[["closeModal"]]\'>Закрыть</button>';
}

function openSurahToc(initialSectionStart) {
  var st = _readRenderState;
  if (!st || !st.item || !Array.isArray(st.ayahs) || !st.ayahs.length) return;
  if (typeof document === 'undefined') return;
  var modal = document.getElementById('modal-content');
  var bg = document.getElementById('modal-bg');
  if (!modal || !bg) return;

  var currentNum = (typeof currentAyahIdx === 'function' ? currentAyahIdx() : 0) + 1;
  var bookmarks = (typeof state !== 'undefined' && state && Array.isArray(state.bookmarks)) ? state.bookmarks : [];
  var surahNum = st.item.type === 'surah' ? st.item.number : null;
  var tafsirsList = (typeof state !== 'undefined' && state && Array.isArray(state.tafsirs)) ? state.tafsirs : null;

  var hasTafsirFn = null;
  if (surahNum && tafsirsList && typeof IqraGraph !== 'undefined' && typeof IqraGraph.resolveTafsirForAyah === 'function') {
    hasTafsirFn = function (n) {
      return !!IqraGraph.resolveTafsirForAyah(tafsirsList, surahNum, n);
    };
  }

  var tocData = buildSurahTocData(st.item, st.ayahs, {
    currentAyahNum: currentNum,
    bookmarks: bookmarks,
    hasTafsir: hasTafsirFn
  });

  modal.className = 'modal tajweed-guide-modal surah-toc-modal';
  modal.innerHTML = generateSurahTocModalHtml(tocData);

  bg.style.backgroundColor = '';
  bg.style.backdropFilter = '';
  bg.style.webkitBackdropFilter = '';
  bg.classList.add('active');

  var scrollTargetNum = parseInt(initialSectionStart, 10) || tocData.currentNum;
  if (scrollTargetNum > 1 && typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(function () {
      var targetRow = document.getElementById('stoc-ayah-' + scrollTargetNum);
      if (targetRow && typeof targetRow.scrollIntoView === 'function') {
        targetRow.scrollIntoView({ block: 'center' });
      }
    });
  }
}

function filterSurahToc(query) {
  if (typeof document === 'undefined') return;
  var listEl = document.getElementById('stoc-list');
  var emptyEl = document.getElementById('stoc-empty');
  if (!listEl) return;

  var q = String(query || '').trim().toLowerCase();
  var isExactNum = /^\d+$/.test(q);
  var rows = listEl.querySelectorAll('.stoc-row');
  var visible = 0;

  rows.forEach(function (row) {
    var numStr = row.getAttribute('data-ayah-num') || '';
    var hay = row.getAttribute('data-search') || '';
    var match = !q || (isExactNum ? (numStr === q || numStr.indexOf(q) === 0) : hay.indexOf(q) !== -1);
    row.hidden = !match;
    if (match) visible++;
  });

  if (emptyEl) emptyEl.hidden = visible > 0;
}

function scrollSurahTocSection(startNum) {
  if (typeof document === 'undefined') return;
  var num = parseInt(startNum, 10) || 1;
  var searchEl = document.getElementById('surah-toc-search');
  if (searchEl && searchEl.value) {
    searchEl.value = '';
    filterSurahToc('');
  }
  var rangesWrap = document.getElementById('stoc-ranges');
  if (rangesWrap) {
    rangesWrap.querySelectorAll('.stoc-range-chip').forEach(function (btn) {
      btn.classList.toggle('active', parseInt(btn.getAttribute('data-range-start'), 10) === num);
    });
  }
  var row = document.getElementById('stoc-ayah-' + num);
  if (row && typeof row.scrollIntoView === 'function') {
    row.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}

function selectSurahTocAyah(ayahNum) {
  if (typeof closeModal === 'function') closeModal();
  return jumpToReadAyah(ayahNum);
}

function _readViewSegHtml(mode) {
  var m = mode === 'mushaf' ? 'mushaf' : 'surah';
  return '<div class="seg read-view-seg" role="group" aria-label="Формат чтения">' +
    '<button type="button" data-read-view="surah" class="' + (m === 'surah' ? 'active' : '') + '" data-click=\'[["setReaderViewMode","surah"]]\'>По аятам</button>' +
    '<button type="button" data-read-view="mushaf" class="' + (m === 'mushaf' ? 'active' : '') + '" data-click=\'[["setReaderViewMode","mushaf"]]\'>Мусхаф (стр. 1–604)</button>' +
  '</div>';
}

function _buildToolbarAndDrawerHtml(audioSurahId, tocCount, allowTranslator) {
  var showTr = _shouldShowReaderTranscription();
  var curScale = _getReaderArSize();
  var curIdx = _READER_AR_SIZES.indexOf(curScale);
  var scaleLabel = _READER_AR_LABELS[String(curScale)] || 'M';
  var audioToolbarBtn = audioSurahId
    ? '<button type="button" class="rt-btn rt-audio" id="read-audio-btn" data-click="' + escAttr(JSON.stringify([['playSurahAudio', audioSurahId]])) + '" aria-label="Слушать суру" aria-pressed="false"><svg class="ico ico-sm"><use href="#i-volume"/></svg>Аудио</button>'
    : '';
  var tocToolbarBtn = tocCount >= 15
    ? '<button type="button" class="rt-btn rt-toc" id="read-toc-btn" data-click=\'[["openSurahToc"]]\' aria-label="Оглавление суры"><svg class="ico ico-sm"><use href="#i-scroll"/></svg>Оглавление</button>'
    : '';
  var activeTr = (typeof IqraTranslations !== 'undefined') ? IqraTranslations.getActiveTranslator() : 'kuliev';
  var lineSpacing = _getReaderLineSpacing();
  var spacingSegHtml =
    '<div class="seg read-spacing-seg" role="group" aria-label="Межстрочный интервал">' +
      '<button type="button" data-spacing-opt="normal" class="' + (lineSpacing === 'normal' ? 'active' : '') + '" data-click=\'[["setReaderLineSpacing","normal"]]\'>Обычный</button>' +
      '<button type="button" data-spacing-opt="relaxed" class="' + (lineSpacing === 'relaxed' ? 'active' : '') + '" data-click=\'[["setReaderLineSpacing","relaxed"]]\'>Свободный</button>' +
    '</div>';
  var adabBtnsHtml =
    '<button type="button" class="rt-btn" id="read-silence-btn" data-click=\'[["toggleAdabSilence"]]\' aria-pressed="false">Тишина</button>' +
    '<button type="button" class="rt-btn" id="read-curtain-btn" data-click=\'[["toggleAdabCurtain"]]\'>Шторка</button>' +
    '<button type="button" class="rt-btn" id="read-adab-info-btn" data-click=\'[["openAdabInfoModal"]]\'>Адаб</button>';
  var translatorBarHtml = allowTranslator
    ? '<div class="read-sub-toolbar">' +
        '<div class="seg read-tr-seg" role="group" aria-label="Выбор перевода смыслов">' +
          '<button type="button" data-translator-opt="kuliev" class="' + (activeTr === 'kuliev' ? 'active' : '') + '" data-click=\'[["setReaderTranslator","kuliev"]]\'>Э. Кулиев</button>' +
          '<button type="button" data-translator-opt="abuadel" class="' + (activeTr === 'abuadel' ? 'active' : '') + '" data-click=\'[["setReaderTranslator","abuadel"]]\'>Абу Адель</button>' +
        '</div>' +
        spacingSegHtml +
        adabBtnsHtml +
        '<button type="button" class="rt-btn rt-zen" id="read-zen-btn" data-click=\'[["toggleZenReader"]]\' aria-pressed="false" aria-label="Скрыть панели для спокойного чтения"><svg class="ico ico-sm"><use href="#i-eye"/></svg>Фокус</button>' +
      '</div>'
    : '<div class="read-sub-toolbar">' + spacingSegHtml + adabBtnsHtml + '<button type="button" class="rt-btn rt-zen" id="read-zen-btn" data-click=\'[["toggleZenReader"]]\' aria-pressed="false" aria-label="Скрыть панели для спокойного чтения"><svg class="ico ico-sm"><use href="#i-eye"/></svg>Фокус</button></div>';
  var toolsOpen = !!_readerToolsExpanded;
  return '<div class="read-toolbar" id="read-toolbar" role="toolbar" aria-label="Настройки чтения">' +
      '<div class="rt-size-group" aria-label="Размер арабского шрифта">' +
        '<button type="button" class="rt-btn rt-step" id="read-size-dec" data-click=\'[["stepReaderArSize",-1]]\' aria-label="Уменьшить арабский шрифт"' + (curIdx <= 0 ? ' disabled' : '') + '>A-</button>' +
        '<span class="rt-size-val" id="read-size-val">' + scaleLabel + '</span>' +
        '<button type="button" class="rt-btn rt-step" id="read-size-inc" data-click=\'[["stepReaderArSize",1]]\' aria-label="Увеличить арабский шрифт"' + (curIdx >= _READER_AR_SIZES.length - 1 ? ' disabled' : '') + '>A+</button>' +
      '</div>' +
      '<button type="button" class="rt-btn rt-toggle' + (showTr ? ' active' : '') + '" id="read-tr-btn" aria-pressed="' + (showTr ? 'true' : 'false') + '" data-click=\'[["toggleReaderTranscription"]]\'>Транскр.</button>' +
      '<button type="button" class="rt-btn rt-guide" data-click=\'[["openTajweedGuide"]]\'><svg class="ico ico-sm"><use href="#i-book"/></svg>Таджвид</button>' +
      tocToolbarBtn +
      audioToolbarBtn +
      '<button type="button" class="rt-btn rt-tools-btn' + (toolsOpen ? ' active' : '') + '" id="read-tools-toggle-btn" data-click=\'[["toggleReaderToolsPanel"]]\' aria-expanded="' + (toolsOpen ? 'true' : 'false') + '" aria-controls="read-tools-drawer">Вид и перевод</button>' +
    '</div>' +
    '<div class="read-tools-drawer" id="read-tools-drawer"' + (toolsOpen ? '' : ' hidden') + '>' + translatorBarHtml + '</div>';
}

var _savedUnderScreenScroll = null;
function _captureUnderScreenScroll() {
  try {
    var rm = document.getElementById('read-mode');
    if (rm && rm.classList && rm.classList.contains('active')) return;
    var activeScr = document.querySelector('.screen.active');
    if (!activeScr) return;
    var scroller = activeScr.querySelector('.list, .content-list, .detail-body, .cal, .settings, .form') || activeScr;
    _savedUnderScreenScroll = { el: scroller, top: scroller.scrollTop || 0 };
  } catch (e) {}
}
function _restoreUnderScreenScroll() {
  try {
    if (!_savedUnderScreenScroll || !_savedUnderScreenScroll.el) return;
    var info = _savedUnderScreenScroll;
    _savedUnderScreenScroll = null;
    if (info.el.isConnected) {
      info.el.scrollTop = info.top;
    }
  } catch (e) {}
}

function _getReaderLineSpacing() {
  var v = (typeof state !== 'undefined' && state && state.settings && state.settings.readerPrefs)
    ? state.settings.readerPrefs.lineSpacing
    : 'normal';
  return v === 'relaxed' ? 'relaxed' : 'normal';
}

function setReaderLineSpacing(mode) {
  var val = mode === 'relaxed' ? 'relaxed' : 'normal';
  if (typeof state !== 'undefined' && state && state.settings) {
    if (!state.settings.readerPrefs || typeof state.settings.readerPrefs !== 'object') {
      state.settings.readerPrefs = { showTranscription: true, pageBatch: 40, lineSpacing: val };
    } else {
      state.settings.readerPrefs.lineSpacing = val;
    }
    if (typeof save === 'function') save();
  }
  if (typeof document !== 'undefined') {
    var body = document.getElementById('read-body');
    if (body) body.classList.toggle('is-spacious-reading', val === 'relaxed');
    document.querySelectorAll('[data-spacing-opt]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-spacing-opt') === val);
    });
  }
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') IqraPlatform.haptic('selection');
  if (typeof showMarkToast === 'function') {
    showMarkToast(val === 'relaxed' ? 'Свободный межстрочный интервал' : 'Обычный межстрочный интервал');
  }
  return val;
}

async function openRead(id, targetAyahIdx, dir, opts) {
  var item = getQuranById(id); if (!item) return;
  var rOpts = (opts && typeof opts === 'object') ? opts : {};
  _captureUnderScreenScroll();
  _readerViewMode = 'surah';
  var seq = ++_readOpenSeq;
  _disconnectReaderAsync();
  if (typeof AbortController === 'function') _readAbortCtrl = new AbortController();

  activeReadId = id;
  trackEvent('read/' + id, 'Чтение: ' + item.title);
  if (typeof trackScreenView === 'function') {
    trackScreenView('read-mode', item.type === 'surah' ? ('Сура ' + item.number + ' · ' + item.title) : item.title);
  }
  if (typeof trackUmamiEvent === 'function') {
    trackUmamiEvent('ayah_opened', {
      surahId: id,
      surahNumber: item.number || 0,
      ayah: (typeof targetAyahIdx === 'number' && targetAyahIdx >= 0) ? (targetAyahIdx + 1) : 1,
      view: 'reader'
    });
  }
  saveLastRead('quran', id);
  document.getElementById('read-title').textContent = item.type === 'surah' ? ('Сура ' + item.number + ' · ' + item.title) : item.title;
  var container = document.getElementById('read-body');
  if (typeof IqraTajweed !== 'undefined' && typeof IqraTajweed.clearTajweedHighlights === 'function') {
    IqraTajweed.clearTajweedHighlights(container);
  }
  var ayahs = parseAyahs(item);
  var initialCount = Math.min(ayahs.length, (typeof targetAyahIdx === 'number' && targetAyahIdx >= READ_AYAH_BATCH) ? (targetAyahIdx + 20) : READ_AYAH_BATCH);

  _readRenderState = {
    id: id,
    item: item,
    ayahs: ayahs,
    renderedCount: initialCount,
    surahMap: null
  };

  var bismillahHtml = '';
  if (item.bismillah) {
    bismillahHtml = '<div class="bismillah-card"><div class="b-ar ar-font" dir="rtl" lang="ar">' + esc(item.bismillah.arabic) + '</div><div class="b-tr">' + esc(item.bismillah.transcription) + '</div><div class="b-trn">' + esc(item.bismillah.translation) + '</div></div>';
  }
  var legendHtml = tajweedLegendHtml();
  var jumpHtml = '';
  if (ayahs.length >= 15) {
    jumpHtml = '<div class="ayah-jumper">' +
      '<label for="rm-ayah-jump" class="aj-label">К аяту (1–' + ayahs.length + ')</label>' +
      '<input id="rm-ayah-jump" class="aj-input" type="number" min="1" max="' + ayahs.length + '" inputmode="numeric" placeholder="№" data-enter=\'[["jumpToReadAyah",{"$":"value"}]]\'>' +
      '<button type="button" class="btn secondary btn-inline aj-btn" data-click=\'[["jumpReadAyahFromInput"]]\'>Перейти</button>' +
      '<div class="aj-slider-row"><input id="rm-ayah-slider" class="aj-slider" type="range" min="1" max="' + ayahs.length + '" value="1" aria-label="Быстрый переход к аяту" data-change=\'' + escAttr('[["jumpToReadAyah",{"$":"value"}]]') + '\'></div>' +
    '</div>';
  }

  var initialAyahsHtml = ayahs.slice(0, initialCount).map(function (a, idx) {
    return _buildReadAyahHtml(item, a, idx);
  }).join('');

  var linkifyFn = function (s, skipRefs) {
    var out = s;
    if (!skipRefs && typeof IqraTafsirRefs !== 'undefined' && typeof IqraTafsirRefs.linkifySafeHtml === 'function') {
      out = IqraTafsirRefs.linkifySafeHtml(out, { lang: 'ru' });
    }
    out = (typeof IqraScholars !== 'undefined' && typeof IqraScholars.linkifyScholars === 'function')
      ? IqraScholars.linkifyScholars(out)
      : out;
    return _readerFormatSacred(out);
  };

  var _rNoteHtml = item.note
    ? ((typeof IqraDalil !== 'undefined' && typeof IqraDalil.renderNoteBlocksHtml === 'function')
        ? IqraDalil.renderNoteBlocksHtml(item.note, { linkify: linkifyFn })
        : linkifyFn(escNl(item.note)))
    : '';

  var showTr = _shouldShowReaderTranscription();
  var toolbarHtml = _buildToolbarAndDrawerHtml(item.type === 'surah' ? item.id : '', ayahs.length, item.type === 'surah');
  var listenCtaHtml = item.type === 'surah'
    ? '<div class="read-hero-cta-row"><button type="button" class="btn secondary btn-inline read-listen-cta" id="read-listen-cta" data-click="' + escAttr(JSON.stringify([['playSurahAudio', item.id]])) + '" aria-pressed="false"><svg class="ico ico-sm"><use href="#i-play"/></svg><span class="rlc-label">Слушать суру</span></button></div>'
    : '';

  var readSub = (typeof formatSurahSubtitle === 'function') ? formatSurahSubtitle(item) : (item.subtitle || '');
  var readKicker = item.type === 'surah' ? ('Сура ' + item.number + ' из 114') : (item.number ? ('Аяты · ' + item.number) : '');
  var readHeroTop = (readKicker || item.name_ar)
    ? '<div class="dh-surah-top">' +
        (readKicker ? '<span class="dh-kicker">' + esc(readKicker) + '</span>' : '') +
        (item.name_ar ? '<span class="dh-ar-name ar-font" dir="rtl" lang="ar">' + esc(item.name_ar) + '</span>' : '') +
      '</div>'
    : '';

  var curQIdx = (typeof state !== 'undefined' && Array.isArray(state.quran))
    ? state.quran.findIndex(function (q) { return q.id === id; })
    : -1;
  var prevSurahItem = curQIdx > 0 ? state.quran[curQIdx - 1] : null;
  var nextSurahItem = (curQIdx > -1 && curQIdx < state.quran.length - 1) ? state.quran[curQIdx + 1] : null;
  var footerSurahNavHtml = (prevSurahItem || nextSurahItem)
    ? '<div class="read-surah-footer-nav">' +
        (prevSurahItem
          ? '<button type="button" class="btn secondary rsfn-btn rsfn-prev" data-click=\'[["readPrevSurah"]]\'><svg class="ico ico-sm"><use href="#i-arrow-left"/></svg><span>' + esc(prevSurahItem.title) + '</span></button>'
          : '<span></span>') +
        (nextSurahItem
          ? '<button type="button" class="btn secondary rsfn-btn rsfn-next" data-click=\'[["readNextSurah"]]\'><span>' + esc(nextSurahItem.title) + '</span><svg class="ico ico-sm"><use href="#i-arrow-right"/></svg></button>'
          : '<span></span>') +
      '</div>'
    : '';

  container.classList.toggle('is-hide-transcription', !showTr);
  container.classList.toggle('is-spacious-reading', _getReaderLineSpacing() === 'relaxed');
  container.innerHTML =
    '<div id="guide-slot-read-mode"></div>' +
    (item.type === 'surah' ? _readViewSegHtml('surah') : '') +
    '<div class="detail-hero read-hero-title">' +
      readHeroTop +
      '<div class="dh-title read-hero-heading">' + esc(item.title) + '</div>' +
      (readSub ? '<div class="dh-sub read-hero-sub">' + esc(readSub) + '</div>' : '') +
      listenCtaHtml +
    '</div>' +
    toolbarHtml +
    legendHtml +
    jumpHtml +
    (item.note ? '<div class="note-box"><svg class="ico ico-sm note-box-ico"><use href="#i-lightbulb"/></svg><div class="note-box-body">' + _rNoteHtml + '</div></div>' : '') +
    bismillahHtml +
    '<div class="spacer-sm"></div>' +
    '<div id="read-ayahs-host">' + initialAyahsHtml + '</div>' +
    (initialCount < ayahs.length
      ? '<div id="read-more-sentinel" class="read-more-sentinel" aria-hidden="true"></div>' +
        '<button type="button" id="read-more-ayahs-btn" class="show-all-btn" data-click=\'[["appendReadAyahBatch"]]\'>Показать следующие аяты (' + initialCount + ' из ' + ayahs.length + ')</button>'
      : '') +
    footerSurahNavHtml +
    (item.source
      ? '<div class="dh-section detail-source-block"><div class="dh-label">Источник</div><div class="dh-text muted detail-source-text">' + linkifyFn(esc(item.source), true) + '</div>' +
        '<button type="button" class="btn secondary btn-inline auth-trigger-btn" data-click=\'' + escAttr(JSON.stringify([['openAuthenticityPassport', { entity: item.type === 'surah' ? ('Сура ' + item.number + ' · ' + item.title) : item.title, source: item.source, kind: 'quran' }]])) + '\'><svg class="ico ico-sm"><use href="#i-shield"/></svg>Источник</button>' +
        '</div>'
      : '') +
    (typeof renderEcosystemSection === 'function' ? renderEcosystemSection('quran:' + item.id, { title: 'Связи в Умной книге', inReader: true }) : '') +
    transcriptionNote();

  if (typeof renderScreenGuideSlot === 'function') renderScreenGuideSlot('read-mode');
  _bindReadScrollSentinel(container);

  if (typeof window.__iqraSuppressFocusHide === 'function') window.__iqraSuppressFocusHide(1200);
  if (typeof targetAyahIdx !== 'number' || targetAyahIdx < 0) {
    try { container.scrollTo({ top: 0, behavior: 'auto' }); } catch (e) { container.scrollTop = 0; }
  }

  var readMode = document.getElementById('read-mode');
  if (readMode) {
    var fsHead = readMode.querySelector('.fs-header');
    var fsNav = readMode.querySelector('.fs-bottom-nav');
    readMode.classList.remove('fs-chrome-hidden');
    if (fsHead) fsHead.classList.remove('fs-header-hidden');
    if (fsNav) fsNav.classList.remove('fs-nav-hidden');
    readMode.classList.remove('read-slide-next', 'read-slide-prev');
    void readMode.offsetWidth;
    if (dir === 'next') readMode.classList.add('read-slide-next');
    if (dir === 'prev') readMode.classList.add('read-slide-prev');
    readMode.classList.add('active');
  }
  document.getElementById('btn-scroll-top').classList.remove('visible');

  if (typeof rOpts.exactScroll === 'number' && isFinite(rOpts.exactScroll) && rOpts.exactScroll >= 0) {
    try { container.scrollTop = rOpts.exactScroll; } catch (e) {}
  } else if (rOpts.instant && typeof targetAyahIdx === 'number' && targetAyahIdx > 0) {
    var _immTargetEl = document.getElementById('ayah-' + targetAyahIdx);
    if (_immTargetEl) {
      _immTargetEl.classList.add('is-target-ayah');
      try { _immTargetEl.scrollIntoView({ block: 'start', behavior: 'auto' }); } catch (e) {}
    }
  } else if (targetAyahIdx !== 0 && state.settings.readScrolls && state.settings.readScrolls[id]) {
    try { container.scrollTop = state.settings.readScrolls[id]; } catch (e) {}
  }

  if (typeof IqraAudio !== 'undefined' && typeof IqraAudio.syncReaderBar === 'function') {
    IqraAudio.syncReaderBar();
  }

  if (item.type === 'surah' && typeof IqraTranslations !== 'undefined' &&
      IqraTranslations.getActiveTranslator() === 'abuadel' && !IqraTranslations.isAbuAdelLoaded()) {
    IqraTranslations.loadAbuAdel().then(function (doc) {
      if (!doc || seq !== _readOpenSeq || activeReadId !== id) return;
      container.querySelectorAll('.read-ayah').forEach(function (blk) {
        var idxAttr = parseInt(String(blk.id || '').replace('ayah-', ''), 10);
        if (!Number.isFinite(idxAttr)) return;
        var aa = IqraTranslations.getAbuAdelAyah(item.number, idxAttr + 1);
        var trnEl = blk.querySelector('.read-ayah-trn');
        if (aa && trnEl) {
          trnEl.innerHTML = '<div class="ayah-trn-attrib">Абу Адель · перевод и краткое толкование</div>' + esc(aa);
        }
      });
    });
  }

  var idx = state.quran.findIndex(function (q) { return q.id === id; });
  var prevBtn = document.getElementById('btn-prev-surah');
  var nextBtn = document.getElementById('btn-next-surah');
  if (prevBtn) { prevBtn.style.opacity = idx === 0 ? '0.3' : '1'; prevBtn.style.pointerEvents = idx === 0 ? 'none' : 'auto'; }
  if (nextBtn) { nextBtn.style.opacity = idx === state.quran.length - 1 ? '0.3' : '1'; nextBtn.style.pointerEvents = idx === state.quran.length - 1 ? 'none' : 'auto'; }

  try {
    await applyTajweedToContainer(container, item);
    if (seq !== _readOpenSeq) return;
    if (item.type === 'surah' && typeof fetchTajweedSurah === 'function') {
      _readRenderState.surahMap = await fetchTajweedSurah(item.number);
      if (seq !== _readOpenSeq) return;
    }
  } catch (e) {}
  if (seq !== _readOpenSeq) return;

  try {
    _refreshTajweedButtons(container);
    if (typeof hydrateAdvancedReaderFeatures === 'function') {
      hydrateAdvancedReaderFeatures(container, item);
    }
  } catch (e) {}

  var _deferredScroll = false;
  if (typeof rOpts.exactScroll === 'number' && isFinite(rOpts.exactScroll) && rOpts.exactScroll >= 0) {
    _deferredScroll = true;
    var exactTop = rOpts.exactScroll;
    var applyExactTop = function () {
      if (seq !== _readOpenSeq) return;
      if (typeof window.__iqraSuppressFocusHide === 'function') window.__iqraSuppressFocusHide(700);
      try { container.scrollTo({ top: exactTop, behavior: 'auto' }); } catch (e) { container.scrollTop = exactTop; }
      if (typeof saveNavContext === 'function') saveNavContext();
    };
    try { container.scrollTop = exactTop; } catch (e) {}
    requestAnimationFrame(applyExactTop);
    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (seq !== _readOpenSeq) return;
        requestAnimationFrame(applyExactTop);
      }).catch(function () {});
    }
  } else if (typeof targetAyahIdx === 'number' && targetAyahIdx > 0) {
    _deferredScroll = true;
    var scrollToTargetAyah = function (beh) {
      if (seq !== _readOpenSeq) return;
      if (typeof window.__iqraSuppressFocusHide === 'function') window.__iqraSuppressFocusHide(1100);
      var targetEl = document.getElementById('ayah-' + targetAyahIdx);
      if (targetEl) {
        targetEl.classList.add('is-target-ayah');
        targetEl.scrollIntoView({ block: 'start', behavior: beh });
      }
      if (typeof saveNavContext === 'function') saveNavContext();
    };
    if (rOpts.instant) scrollToTargetAyah('auto');
    requestAnimationFrame(function () {
      scrollToTargetAyah(rOpts.instant ? 'auto' : 'smooth');
    });
    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (seq !== _readOpenSeq) return;
        requestAnimationFrame(function () { scrollToTargetAyah('auto'); });
      }).catch(function () {});
    }
  } else if (targetAyahIdx !== 0 && state.settings.readScrolls && state.settings.readScrolls[id]) {
    _deferredScroll = true;
    var targetScroll = state.settings.readScrolls[id];
    requestAnimationFrame(function () {
      if (seq !== _readOpenSeq) return;
      if (typeof window.__iqraSuppressFocusHide === 'function') window.__iqraSuppressFocusHide(600);
      try { container.scrollTo({ top: targetScroll, behavior: 'auto' }); } catch (e) { container.scrollTop = targetScroll; }
      if (typeof saveNavContext === 'function') saveNavContext();
    });
  } else {
    if (typeof window.__iqraSuppressFocusHide === 'function') window.__iqraSuppressFocusHide(600);
    try { container.scrollTo({ top: 0, behavior: 'auto' }); } catch (e) { container.scrollTop = 0; }
  }

  var nextItem = (idx > -1 && idx + 1 < state.quran.length) ? state.quran[idx + 1] : null;
  if (nextItem && nextItem.type === 'surah' && typeof fetchTajweedSurah === 'function') {
    var runPrefetch = function () {
      if (seq !== _readOpenSeq) return;
      try { fetchTajweedSurah(nextItem.number).catch(function () {}); } catch (e) {}
    };
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeIdleCallback === 'function') {
      _readPrefetchIdleId = IqraPlatform.safeIdleCallback(runPrefetch, { timeout: 1200 });
    } else {
      _readPrefetchIdleId = setTimeout(runPrefetch, 250);
    }
  }

  if (!_deferredScroll) saveNavContext();
}

function closeRead() {
  ++_readOpenSeq;
  _disconnectReaderAsync();
  if (activeReadId) {
    var b = document.getElementById('read-body');
    if (b && state.settings.readScrolls) state.settings.readScrolls[activeReadId] = b.scrollTop || 0;
    if (state.settings.readAyah && b) state.settings.readAyah[activeReadId] = currentAyahIdx();
    save();
  }
  var readMode = document.getElementById('read-mode');
  if (readMode) {
    readMode.classList.remove('active', 'fs-chrome-hidden', 'is-zen-reading');
    var zenBtn = document.getElementById('zen-exit-btn');
    if (zenBtn && zenBtn.parentNode) zenBtn.parentNode.removeChild(zenBtn);
    var fsHead = readMode.querySelector('.fs-header');
    var fsNav = readMode.querySelector('.fs-bottom-nav');
    if (fsHead) fsHead.classList.remove('fs-header-hidden');
    if (fsNav) fsNav.classList.remove('fs-nav-hidden');
  }
  var rb = document.getElementById('read-body');
  if (typeof IqraTajweed !== 'undefined' && typeof IqraTajweed.clearTajweedHighlights === 'function') {
    IqraTajweed.clearTajweedHighlights(rb);
  }
  document.getElementById('btn-scroll-top').classList.remove('visible');
  activeReadId = null;
  _restoreUnderScreenScroll();
  if (typeof IqraAudio !== 'undefined' && typeof IqraAudio.syncReaderBar === 'function') {
    IqraAudio.syncReaderBar();
  }
  saveNavContext();
}

function toggleScrollTop() {
  var body = document.getElementById('read-body'); var btn = document.getElementById('btn-scroll-top');
  if (!body || !btn) return;
  if (body.scrollTop > 480) btn.classList.add('visible'); else btn.classList.remove('visible');
  if (_readRenderState && _readRenderState.renderedCount < _readRenderState.ayahs.length) {
    if (body.scrollTop + body.clientHeight >= body.scrollHeight - 700) {
      appendReadAyahBatch();
    }
  }
}
function scrollToTopRead() { var body = document.getElementById('read-body'); if (body) body.scrollTo({ top: 0, behavior: 'smooth' }); }

function currentAyahIdx() {
  var body = document.getElementById('read-body'); if (!body) return 0;
  var ayahs = body.querySelectorAll('.read-ayah'); if (!ayahs.length) return 0;
  var bodyRect = body.getBoundingClientRect(); var mid = bodyRect.top + bodyRect.height * 0.35; var best = 0;
  for (var i = 0; i < ayahs.length; i++) { var r = ayahs[i].getBoundingClientRect(); if (r.top <= mid) best = i; else break; }
  return best;
}

function addBookmarkFromRead() {
  if (!activeReadId) return;
  if (typeof toggleAyahBookmark === 'function') {
    toggleAyahBookmark(activeReadId, currentAyahIdx());
  }
}

function removeBookmark(bmId) {
  if (!Array.isArray(state.bookmarks)) return;
  var i = state.bookmarks.findIndex(function (b) { return b.id === bmId; });
  if (i < 0) return;
  var removed = state.bookmarks.splice(i, 1)[0];
  save(); renderProgress();
  showMarkToast('Метка удалена', {
    duration: 4200,
    actionLabel: 'Отменить',
    onAction: function () {
      if (!Array.isArray(state.bookmarks)) state.bookmarks = [];
      if (!state.bookmarks.some(function (b) { return b.id === removed.id; })) {
        state.bookmarks.splice(Math.min(i, state.bookmarks.length), 0, removed);
        save();
        if (typeof renderProgress === 'function') renderProgress();
        showMarkToast('Метка возвращена');
      }
    }
  });
}

function openBookmark(bmId) {
  if (!Array.isArray(state.bookmarks)) return;
  var bm = state.bookmarks.find(function (b) { return b.id === bmId; });
  if (!bm) return;
  if (!getQuranById(bm.quranId)) { showMarkToast('Текст недоступен'); return; }
  openRead(bm.quranId, bm.ayahIdx);
}

function setReaderTranslator(trId) {
  if (typeof IqraTranslations === 'undefined') return Promise.resolve(false);
  var val = IqraTranslations.setActiveTranslator(trId);
  var syncBtns = function (v) {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-translator-opt]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-translator-opt') === v);
    });
  };
  var refreshActiveView = function () {
    var readModeEl = (typeof document !== 'undefined') ? document.getElementById('read-mode') : null;
    if (readModeEl && readModeEl.classList.contains('active') && activeReadId) {
      openRead(activeReadId, typeof currentAyahIdx === 'function' ? currentAyahIdx() : 0);
      return;
    }
    var qdEl = (typeof document !== 'undefined') ? document.getElementById('screen-quran-detail') : null;
    if (qdEl && qdEl.classList.contains('active') && typeof activeQuranId === 'string' && activeQuranId && typeof openQuran === 'function') {
      openQuran(activeQuranId, (typeof activeQuranAyahIdx === 'number' && activeQuranAyahIdx >= 0) ? activeQuranAyahIdx : null, true, { restoreScroll: true });
    }
  };
  syncBtns(val);
  if (val === 'abuadel' && !IqraTranslations.isAbuAdelLoaded()) {
    if (typeof showMarkToast === 'function') showMarkToast('Загрузка перевода Абу Адель…', 1800);
    return IqraTranslations.loadAbuAdel().then(function (doc) {
      if (!doc) {
        IqraTranslations.setActiveTranslator('kuliev');
        syncBtns('kuliev');
        if (typeof showMarkToast === 'function') showMarkToast('Перевод временно недоступен офлайн');
        return false;
      }
      refreshActiveView();
      if (typeof showMarkToast === 'function') showMarkToast('Выбран перевод Абу Адель');
      return true;
    });
  }
  refreshActiveView();
  if (typeof showMarkToast === 'function') {
    showMarkToast(val === 'abuadel' ? 'Выбран перевод Абу Адель' : 'Выбран перевод Э. Кулиева');
  }
  return Promise.resolve(true);
}

var _readerToolsExpanded = false;
function toggleReaderToolsPanel() {
  _readerToolsExpanded = !_readerToolsExpanded;
  var drawer = document.getElementById('read-tools-drawer');
  var btn = document.getElementById('read-tools-toggle-btn');
  if (drawer) drawer.hidden = !_readerToolsExpanded;
  if (btn) {
    btn.classList.toggle('active', _readerToolsExpanded);
    btn.setAttribute('aria-expanded', _readerToolsExpanded ? 'true' : 'false');
  }
  return _readerToolsExpanded;
}

function toggleZenReader() {
  var readMode = document.getElementById('read-mode');
  if (!readMode) return false;
  var on = readMode.classList.toggle('is-zen-reading');
  var zenToggleBtn = document.getElementById('read-zen-btn');
  if (zenToggleBtn) {
    zenToggleBtn.classList.toggle('active', on);
    zenToggleBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  var existing = document.getElementById('zen-exit-btn');
  if (on && !existing) {
    var b = document.createElement('button');
    b.id = 'zen-exit-btn';
    b.type = 'button';
    b.className = 'zen-exit-btn';
    b.textContent = 'Показать панели';
    b.setAttribute('aria-label', 'Вернуть панели чтения');
    b.setAttribute('data-click', '[["toggleZenReader"]]');
    readMode.appendChild(b);
  } else if (!on && existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
  return on;
}

function openWaqfInfo(surahNum, ayahNum, focusSajdah) {
  var st = _readRenderState;
  var a = (st && Array.isArray(st.ayahs)) ? st.ayahs[(parseInt(ayahNum, 10) || 1) - 1] : null;
  var waqfs = (a && typeof IqraMushafMeta !== 'undefined') ? IqraMushafMeta.detectWaqfSigns(a.ar) : [];
  var isSajdah = (typeof IqraMushafMeta !== 'undefined') && IqraMushafMeta.isSajdahAyah(surahNum, ayahNum);
  var rows = '';
  if (isSajdah) {
    rows += '<div class="waqf-card is-sajdah"><strong>Место земного поклона (саджда тилява)</strong>' +
      '<p>Аят ' + esc(surahNum) + ':' + esc(ayahNum) + ' входит в 15 канонических мест саджда тилява в мусхафе. ' +
      'Практический хукм (обязательность, условия и порядок выполнения) уточняйте по вашему мазхабу или у квалифицированного специалиста.</p></div>';
  }
  waqfs.forEach(function (w) {
    rows += '<div class="waqf-card"><div class="waqf-card-head"><span class="waqf-glyph ar-font" dir="rtl">' + esc(w.mark) + '</span><strong>' + esc(w.name) + '</strong></div><p>' + esc(w.desc) + '</p></div>';
  });
  if (!rows) rows = '<div class="empty">В этом аяте нет отмеченных знаков остановки.</div>';
  var html =
    '<div class="auth-passport">' +
      '<div class="modal-h"><h3>' + (focusSajdah ? 'Саджда тилява' : 'Знаки остановки (вакф)') + '</h3><button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
      rows +
      '<p class="auth-fine">Нейтральная справочная заметка по расму аль-‘Усмани. Приложение не выносит правовых решений.</p>' +
    '</div>';
  if (typeof showModal === 'function') showModal(html, { variant: 'sheet' });
}

var _tadabburCtx = { itemId: '', idx: 0 };
function openTadabburNote(itemId, idx) {
  _tadabburCtx = { itemId: String(itemId || ''), idx: parseInt(idx, 10) || 0 };
  var cur = _getTadabburNote(_tadabburCtx.itemId, _tadabburCtx.idx);
  var html =
    '<div class="auth-passport">' +
      '<div class="modal-h"><h3>Личная заметка (тадаббур)</h3><button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
      '<p class="auth-fine">Аят ' + esc(_tadabburCtx.idx + 1) + '. Заметка хранится только локально на устройстве и автоматически попадает в вашу зашифрованную копию (E2EE).</p>' +
      '<label class="auth-field"><span>Ваше личное размышление (не тафсир)</span><textarea id="tadabbur-input" rows="4" maxlength="1000" placeholder="Личная памятка, вопрос к учителю или наблюдение…">' + esc(cur) + '</textarea></label>' +
      '<div class="auth-pass-actions">' +
        '<button type="button" class="btn primary" data-click=\'[["saveTadabburNote"]]\'>Сохранить заметку</button>' +
        (cur ? '<button type="button" class="btn danger-soft" data-click=\'[["deleteTadabburNote"]]\'>Удалить</button>' : '') +
      '</div>' +
    '</div>';
  if (typeof showModal === 'function') showModal(html, { variant: 'sheet' });
}

function saveTadabburNote() {
  var el = document.getElementById('tadabbur-input');
  var val = el ? String(el.value || '').trim().slice(0, 1000) : '';
  if (!state.tadabburNotes || typeof state.tadabburNotes !== 'object') state.tadabburNotes = {};
  var key = _getTadabburKey(_tadabburCtx.itemId, _tadabburCtx.idx);
  if (val) state.tadabburNotes[key] = val;
  else delete state.tadabburNotes[key];
  if (typeof save === 'function') save();
  if (typeof closeModal === 'function') closeModal();
  var block = document.getElementById('ayah-' + _tadabburCtx.idx);
  if (block) {
    var existingPreview = block.querySelector('.tadabbur-preview');
    if (val) {
      if (!existingPreview) {
        existingPreview = document.createElement('div');
        existingPreview.className = 'tadabbur-preview';
        existingPreview.setAttribute('data-click', JSON.stringify([['openTadabburNote', _tadabburCtx.itemId, _tadabburCtx.idx]]));
        var trnAnchor = block.querySelector('.read-ayah-trn');
        if (trnAnchor && trnAnchor.parentNode) trnAnchor.parentNode.insertBefore(existingPreview, trnAnchor.nextSibling);
        else block.appendChild(existingPreview);
      }
      existingPreview.innerHTML = '<span class="tadabbur-preview-lbl">Личная заметка</span><span>' + esc(val) + '</span>';
    } else if (existingPreview && existingPreview.parentNode) {
      existingPreview.parentNode.removeChild(existingPreview);
    }
    var noteBtn = block.querySelector('button[aria-label="Личная заметка к аяту"]');
    if (noteBtn) {
      noteBtn.innerHTML = '<svg class="ico ico-sm"><use href="#i-edit"/></svg>' + (val ? 'Заметка*' : 'Заметка');
    }
    _syncAyahMoreBadge(block);
  }
  if (typeof showMarkToast === 'function') showMarkToast(val ? 'Заметка сохранена локально' : 'Заметка удалена');
}

function deleteTadabburNote() {
  var el = document.getElementById('tadabbur-input');
  if (el) el.value = '';
  saveTadabburNote();
}

function openTajweedInfoForEl(el) {
  var card = el && typeof el.closest === 'function' ? el.closest('.read-ayah') : null;
  if (card && typeof openTajweedInfo === 'function') openTajweedInfo(card);
}

function jumpReadAyahFromInput() {
  var inp = typeof document !== 'undefined' ? document.getElementById('rm-ayah-jump') : null;
  if (inp && typeof jumpToReadAyah === 'function') jumpToReadAyah(inp.value);
}

async function openMushafPage(pageNum, dir, opts) {
  var mOpts = (opts && typeof opts === 'object') ? opts : {};
  var p = Math.max(1, Math.min(604, parseInt(pageNum, 10) || _activeMushafPage || 1));
  var seq = ++_readOpenSeq;
  _disconnectReaderAsync();
  var meta = await _loadMushafMeta();
  if (!meta || seq !== _readOpenSeq) {
    if (!meta && typeof showMarkToast === 'function') showMarkToast('Навигация мусхафа недоступна офлайн');
    return false;
  }
  var slice = (typeof IqraArchitecture !== 'undefined' && typeof IqraArchitecture.computeMushafPageSlice === 'function')
    ? IqraArchitecture.computeMushafPageSlice(meta, state.quran, p, parseAyahs)
    : null;
  if (!slice || !slice.sections.length) return false;
  _readerViewMode = 'mushaf';
  _activeMushafPage = slice.page;
  activeReadId = 'mushaf:p' + slice.page;
  if (state && state.settings) {
    if (!state.settings.khatmPlan || typeof state.settings.khatmPlan !== 'object') {
      state.settings.khatmPlan = { targetDays: 30, currentPage: slice.page, paused: false, pausedReason: '', pausedAt: 0, completedPages: [] };
    } else {
      state.settings.khatmPlan.currentPage = slice.page;
    }
    if (typeof save === 'function') save();
    if (typeof renderDashKhatmWirdCard === 'function') renderDashKhatmWirdCard();
  }
  var firstSec = slice.sections[0];
  _readRenderState = {
    id: activeReadId,
    item: firstSec.item,
    ayahs: parseAyahs(firstSec.item),
    renderedCount: firstSec.ayahs.length,
    surahMap: null,
    mushafPage: slice.page,
    mushafSurahId: firstSec.quranId,
    mushafStartIdx: firstSec.fromAyah - 1
  };

  var titleEl = document.getElementById('read-title');
  if (titleEl) titleEl.textContent = 'Мусхаф · Стр. ' + slice.page + ' / 604';

  var khatm = (typeof IqraArchitecture !== 'undefined' && IqraArchitecture.computeKhatmWirdSummary)
    ? IqraArchitecture.computeKhatmWirdSummary(state && state.settings ? state.settings.khatmPlan : null)
    : { completedCount: 0, pct: 0 };
  var completedArr = (state && state.settings && state.settings.khatmPlan && Array.isArray(state.settings.khatmPlan.completedPages))
    ? state.settings.khatmPlan.completedPages
    : [];
  var isPageDone = completedArr.indexOf(slice.page) !== -1;

  var sectionsHtml = slice.sections.map(function (sec) {
    var banner = sec.startsOnPage
      ? '<div class="mushaf-surah-banner"><span class="msb-title">Сура ' + sec.surahNumber + ' · ' + esc(sec.item.title) + '</span>' +
        (sec.item.name_ar ? '<span class="msb-ar ar-font" dir="rtl" lang="ar">' + esc(sec.item.name_ar) + '</span>' : '') + '</div>' +
        (sec.item.bismillah ? '<div class="bismillah-card"><div class="b-ar ar-font" dir="rtl" lang="ar">' + esc(sec.item.bismillah.arabic) + '</div><div class="b-trn">' + esc(sec.item.bismillah.translation) + '</div></div>' : '')
      : '<div class="mushaf-surah-cont">Сура ' + sec.surahNumber + ' · ' + esc(sec.item.title) + ' (аяты ' + sec.fromAyah + '–' + sec.toAyah + ')</div>';
    var ayahsHtml = sec.ayahs.map(function (aObj) {
      return _buildReadAyahHtml(sec.item, aObj.data, aObj.idx, 'm-' + sec.surahNumber + '-');
    }).join('');
    return '<section class="mushaf-surah-section">' + banner + ayahsHtml + '</section>';
  }).join('');

  var navBar =
    '<div class="mushaf-sheet-bar">' +
      '<div class="mushaf-nav-row">' +
        '<button type="button" class="rt-btn" data-click=\'[["prevMushafPage"]]\'' + (slice.page <= 1 ? ' disabled' : '') + '>← Стр.</button>' +
        '<span class="mushaf-juz-badge">Джуз ' + slice.juz + ' · Стр. ' + slice.page + '/604</span>' +
        '<button type="button" class="rt-btn" data-click=\'[["nextMushafPage"]]\'' + (slice.page >= 604 ? ' disabled' : '') + '>Стр. →</button>' +
      '</div>' +
      '<div class="mushaf-jump-wrap">' +
        '<span class="mushaf-jump-lbl">Перейти к стр.:</span>' +
        '<input id="mushaf-page-jump" class="aj-input" type="number" min="1" max="604" value="' + slice.page + '" inputmode="numeric" aria-label="Страница мусхафа 1-604" data-enter=\'[["jumpMushafPageFromInput"]]\'>' +
        '<button type="button" class="btn secondary btn-inline aj-btn" data-click=\'[["jumpMushafPageFromInput"]]\'>Ок</button>' +
      '</div>' +
    '</div>';

  var doneCard =
    '<div class="mushaf-done-bar">' +
      '<div class="mdb-meta">Хатм: <strong>' + khatm.completedCount + ' / 604</strong> (' + khatm.pct + '%)</div>' +
      '<button type="button" class="btn primary btn-inline" data-click=\'[["markCurrentMushafPageDone"]]\'>' +
        (isPageDone ? ('Страница ' + slice.page + ' отмечена ✓') : ('Отметить стр. ' + slice.page + ' прочитанной')) +
      '</button>' +
    '</div>';

  var container = document.getElementById('read-body');
  if (!container) return false;
  container.classList.toggle('is-hide-transcription', !_shouldShowReaderTranscription());
  container.classList.toggle('is-spacious-reading', _getReaderLineSpacing() === 'relaxed');
  container.innerHTML =
    '<div id="guide-slot-read-mode"></div>' +
    _readViewSegHtml('mushaf') +
    navBar +
    _buildToolbarAndDrawerHtml(firstSec.quranId, 0, true) +
    '<div id="read-ayahs-host" class="mushaf-sheet-host">' + sectionsHtml + '</div>' +
    doneCard;

  var readMode = document.getElementById('read-mode');
  if (readMode) {
    readMode.classList.remove('fs-chrome-hidden', 'read-slide-next', 'read-slide-prev');
    void readMode.offsetWidth;
    if (dir === 'next') readMode.classList.add('read-slide-next');
    if (dir === 'prev') readMode.classList.add('read-slide-prev');
    readMode.classList.add('active');
  }
  var mRestoreTop = (typeof mOpts.exactScroll === 'number' && isFinite(mOpts.exactScroll) && mOpts.exactScroll >= 0) ? mOpts.exactScroll : 0;
  try { container.scrollTo({ top: mRestoreTop, behavior: 'auto' }); } catch (e) { container.scrollTop = mRestoreTop; }
  var prevB = document.getElementById('btn-prev-surah');
  var nextB = document.getElementById('btn-next-surah');
  if (prevB) { prevB.style.opacity = slice.page <= 1 ? '0.3' : '1'; prevB.style.pointerEvents = slice.page <= 1 ? 'none' : 'auto'; }
  if (nextB) { nextB.style.opacity = slice.page >= 604 ? '0.3' : '1'; nextB.style.pointerEvents = slice.page >= 604 ? 'none' : 'auto'; }
  if (typeof IqraAudio !== 'undefined' && typeof IqraAudio.syncReaderBar === 'function') IqraAudio.syncReaderBar();
  try {
    await applyTajweedToContainer(container, { type: 'mushaf', id: activeReadId });
    if (seq === _readOpenSeq) _refreshTajweedButtons(container);
  } catch (e) {}
  if (typeof saveNavContext === 'function') saveNavContext();
  return true;
}

function setReaderViewMode(mode) {
  if (mode === 'mushaf') {
    if (_readRenderState && _readRenderState.item && _readRenderState.item.type === 'surah') {
      var sNum = Number(_readRenderState.item.number) || 1;
      var aNum = (typeof currentAyahIdx === 'function' ? currentAyahIdx() : 0) + 1;
      return _loadMushafMeta().then(function (meta) {
        var page = _activeMushafPage || 1;
        if (meta && typeof IqraAdvancedTools !== 'undefined' && typeof IqraAdvancedTools.findPageForAyah === 'function') {
          page = IqraAdvancedTools.findPageForAyah(meta, sNum, aNum);
        } else if (meta && meta.surahStartPage && meta.surahStartPage[String(sNum)]) {
          page = Number(meta.surahStartPage[String(sNum)]) || 1;
        }
        return openMushafPage(page);
      });
    }
    var savedP = (state && state.settings && state.settings.khatmPlan && state.settings.khatmPlan.currentPage) || _activeMushafPage || 1;
    return openMushafPage(savedP);
  }
  _readerViewMode = 'surah';
  var sid = (_readRenderState && (_readRenderState.mushafSurahId || (_readRenderState.item && _readRenderState.item.id))) || 'q1';
  var sIdx = (_readRenderState && typeof _readRenderState.mushafStartIdx === 'number') ? _readRenderState.mushafStartIdx : 0;
  return openRead(sid, sIdx);
}

function prevMushafPage() { if (_activeMushafPage > 1) openMushafPage(_activeMushafPage - 1, 'prev'); }
function nextMushafPage() { if (_activeMushafPage < 604) openMushafPage(_activeMushafPage + 1, 'next'); }
function jumpMushafPageFromInput() {
  var inp = document.getElementById('mushaf-page-jump');
  if (inp) openMushafPage(parseInt(inp.value, 10) || 1);
}
function markCurrentMushafPageDone() {
  if (!state || !state.settings) return;
  if (!state.settings.khatmPlan || typeof state.settings.khatmPlan !== 'object') {
    state.settings.khatmPlan = { targetDays: 30, currentPage: _activeMushafPage, paused: false, pausedReason: '', pausedAt: 0, completedPages: [] };
  }
  var kp = state.settings.khatmPlan;
  if (!Array.isArray(kp.completedPages)) kp.completedPages = [];
  if (kp.completedPages.indexOf(_activeMushafPage) === -1) kp.completedPages.push(_activeMushafPage);
  kp.completedPages.sort(function (a, b) { return a - b; });
  var nextP = _activeMushafPage < 604 ? (_activeMushafPage + 1) : 604;
  kp.currentPage = nextP;
  if (typeof save === 'function') save();
  if (typeof renderDashKhatmWirdCard === 'function') renderDashKhatmWirdCard();
  if (typeof showMarkToast === 'function') showMarkToast('Стр. ' + _activeMushafPage + ' отмечена ✓');
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') IqraPlatform.haptic('success');
  openMushafPage(nextP, 'next');
}

window.toggleReaderTranscription = toggleReaderTranscription;
window.toggleAyahTrDisclosure = toggleAyahTrDisclosure;
window.buildAyahTranscriptionDisclosureHtml = buildAyahTranscriptionDisclosureHtml;
window.stepReaderArSize = stepReaderArSize;
window.openTajweedGuide = openTajweedGuide;
window.openTajweedInfo = openTajweedInfo;
window.openTajweedInfoForEl = openTajweedInfoForEl;
window.buildSurahTocData = buildSurahTocData;
window.generateSurahTocModalHtml = generateSurahTocModalHtml;
window.openSurahToc = openSurahToc;
window.filterSurahToc = filterSurahToc;
window.scrollSurahTocSection = scrollSurahTocSection;
window.selectSurahTocAyah = selectSurahTocAyah;
window.jumpToReadAyah = jumpToReadAyah;
window.jumpReadAyahFromInput = jumpReadAyahFromInput;
window.setReaderViewMode = setReaderViewMode;
window.openMushafPage = openMushafPage;
window.prevMushafPage = prevMushafPage;
window.nextMushafPage = nextMushafPage;
window.jumpMushafPageFromInput = jumpMushafPageFromInput;
window.markCurrentMushafPageDone = markCurrentMushafPageDone;
window.setReaderTranslator = setReaderTranslator;
window.setReaderLineSpacing = setReaderLineSpacing;
window.toggleReaderToolsPanel = toggleReaderToolsPanel;
window.toggleZenReader = toggleZenReader;
window.toggleAyahMoreActions = toggleAyahMoreActions;
window._syncAyahMoreBadge = _syncAyahMoreBadge;
window.openWaqfInfo = openWaqfInfo;
window.openTadabburNote = openTadabburNote;
window.saveTadabburNote = saveTadabburNote;
window.deleteTadabburNote = deleteTadabburNote;

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && !window.__iqraReaderKeysBound) {
  window.__iqraReaderKeysBound = true;
  document.addEventListener('keydown', function (ev) {
    if (!ev || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    var readMode = document.getElementById('read-mode');
    if (!readMode || !readMode.classList || !readMode.classList.contains('active')) return;
    var modalBg = document.getElementById('modal-bg');
    if (modalBg && modalBg.classList && modalBg.classList.contains('active')) return;
    var t = ev.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (ev.key === 'ArrowLeft') {
      if (_readerViewMode === 'mushaf') {
        ev.preventDefault();
        prevMushafPage();
        return;
      }
      var prevBtn = document.getElementById('btn-prev-surah');
      if (prevBtn && !prevBtn.disabled && typeof readPrevSurah === 'function') {
        ev.preventDefault();
        readPrevSurah();
      }
    } else if (ev.key === 'ArrowRight') {
      if (_readerViewMode === 'mushaf') {
        ev.preventDefault();
        nextMushafPage();
        return;
      }
      var nextBtn = document.getElementById('btn-next-surah');
      if (nextBtn && !nextBtn.disabled && typeof readNextSurah === 'function') {
        ev.preventDefault();
        readNextSurah();
      }
    }
  });
}

(function bindReaderTouchSwipes() {
  if (typeof document === 'undefined' || typeof window === 'undefined' || window.__iqraReaderSwipesBound) return;
  window.__iqraReaderSwipesBound = true;
  var sx = 0, sy = 0, st = 0, tracking = false;
  document.addEventListener('touchstart', function (e) {
    if (!e.touches || e.touches.length !== 1) { tracking = false; return; }
    var rm = document.getElementById('read-mode');
    if (!rm || !rm.classList.contains('active')) { tracking = false; return; }
    var modalBg = document.getElementById('modal-bg');
    if (modalBg && modalBg.classList.contains('active')) { tracking = false; return; }
    var tgt = e.target;
    if (tgt && tgt.closest && tgt.closest('input, textarea, select, .read-toolbar, .read-sub-toolbar, .mushaf-sheet-bar, .read-audio-bar, .seg')) {
      tracking = false;
      return;
    }
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    st = Date.now();
    tracking = true;
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (!tracking || !e.changedTouches || !e.changedTouches.length) return;
    tracking = false;
    var dx = e.changedTouches[0].clientX - sx;
    var dy = e.changedTouches[0].clientY - sy;
    var dt = Date.now() - st;
    if (dt > 600 || Math.abs(dx) < 72 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    // Left-edge swipe back closes reader cleanly
    if (sx <= 28 && dx >= 72) {
      if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') IqraPlatform.haptic('selection');
      closeRead();
      return;
    }
    // Horizontal page swipe in Mushaf mode
    if (_readerViewMode === 'mushaf') {
      if (dx <= -75 && _activeMushafPage < 604) {
        if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') IqraPlatform.haptic('selection');
        nextMushafPage();
      } else if (dx >= 75 && _activeMushafPage > 1) {
        if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') IqraPlatform.haptic('selection');
        prevMushafPage();
      }
    }
  }, { passive: true });
})();
