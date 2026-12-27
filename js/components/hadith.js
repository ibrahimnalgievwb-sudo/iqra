"use strict";

/* ============================================================
   HADITH.JS — Список хадисов, детальный просмотр
   Проект «Икра» · v383 (рефакторинг)
   ============================================================ */

var _hadithFilter = 'all';
var _extraHadithsLoading = false;
var _extraHadithsDone = false;

function ensureExtraHadithsLoaded() {
  if (_extraHadithsDone || _extraHadithsLoading) return Promise.resolve(false);
  if (typeof fetch !== 'function') return Promise.resolve(false);
  _extraHadithsLoading = true;
  var url = (typeof iqraResolveUrl === 'function')
    ? iqraResolveUrl('data/hadiths_extra.json')
    : './data/hadiths_extra.json';
  return fetch(url)
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (doc) {
      _extraHadithsLoading = false;
      _extraHadithsDone = true;
      if (!doc || !Array.isArray(doc.hadiths) || typeof state === 'undefined' || !state) return false;
      if (!Array.isArray(state.hadiths)) state.hadiths = [];
      var seen = {};
      state.hadiths.forEach(function (x) { if (x && x.id) seen[x.id] = true; });
      var added = 0;
      doc.hadiths.forEach(function (h) {
        if (h && h.id && !seen[h.id]) {
          state.hadiths.push(Object.assign({}, h, { learned: false }));
          seen[h.id] = true;
          added++;
        }
      });
      if (added > 0) renderHadithList();
      return added > 0;
    })
    .catch(function (err) {
      _extraHadithsLoading = false;
      if (typeof console !== 'undefined' && console.warn) console.warn('[HadithsExtra]', err && err.message);
      return false;
    });
}

function _hadithPreview(text, isArabic) {
  if (isArabic) {
    return (typeof excerptArabicWords === 'function')
      ? excerptArabicWords(text, 11, 52)
      : String(text || '').split('\n')[0];
  }
  return (typeof excerptTextWords === 'function')
    ? excerptTextWords(text, 125)
    : ((typeof excerpt === 'function') ? excerpt(text, 2) : String(text || '').split('\n').slice(0, 2).join(' '));
}

function setHadithFilter(f) {
  _hadithFilter = f || 'all';
  if (typeof renderLibraryFilterChips === 'function') renderLibraryFilterChips('hadith');
  renderHadithList();
}

function _hadithMatchesFilter(h, filterKey) {
  if (!filterKey || filterKey === 'all') return true;
  if (filterKey === 'learned') return !!h.learned;
  var hay = [h.id, h.title, h.subtitle, h.translation, h.note].filter(Boolean).join(' ').toLowerCase();
  if (filterKey === 'quran') {
    return ['h_ikhlas', 'h_muawwizat', 'h_ayat_kursi', 'h_baqarah', 'h_mulk', 'h_kursi_greatest'].indexOf(h.id) !== -1 || /сур|аят|коран/.test(hay);
  }
  if (filterKey === 'adhkar') {
    return ['h_sayyid', 'h_tawhid', 'h_after_salah', 'h_sleep_dua', 'h_people_of_book'].indexOf(h.id) !== -1 || /тасбих|зикр|истигфар|дуа|намаз/.test(hay);
  }
  if (filterKey === 'night') {
    return ['h_muawwizat', 'h_ayat_kursi', 'h_baqarah', 'h_mulk', 'h_sleep_dua'].indexOf(h.id) !== -1 || /сном|ночь|ночн/.test(hay);
  }
  return true;
}

function renderHadithList() {
  const el = document.getElementById('library-hadith-list');
  if (!el) return;
  if (!_extraHadithsDone && !_extraHadithsLoading) ensureExtraHadithsLoaded();
  if (!state.hadiths.length) {
    el.innerHTML = (typeof renderEmptyStateHtml === 'function')
      ? renderEmptyStateHtml({ icon: '#i-scroll', title: 'Пока нет хадисов', subtitle: 'Тексты появятся после загрузки базы.' })
      : '<div class="empty">Пока нет хадисов</div>';
    return;
  }

  var qEl = document.getElementById('library-search');
  var rawQ = qEl ? (qEl.value || '').trim() : '';
  var q = rawQ.toLowerCase();
  var qAr = (typeof normalizeArabic === 'function') ? normalizeArabic(q) : '';

  var items = state.hadiths.filter(function (h) {
    if (!_hadithMatchesFilter(h, _hadithFilter)) return false;
    if (!q) return true;
    var hay = [h.title, h.subtitle, h.transcription, h.translation, h.source].filter(Boolean).join(' ').toLowerCase();
    if (hay.indexOf(q) !== -1) return true;
    if (h.arabic && h.arabic.toLowerCase().indexOf(q) !== -1) return true;
    if (qAr && typeof normalizeArabic === 'function' && normalizeArabic([h.title, h.arabic, h.transcription].filter(Boolean).join(' ')).indexOf(qAr) !== -1) return true;
    return false;
  });

  if (!items.length) {
    el.innerHTML = (typeof renderEmptyStateHtml === 'function')
      ? renderEmptyStateHtml({
          icon: '#i-scroll',
          title: 'Ничего не найдено',
          subtitle: 'Измените поисковый запрос или сбросьте выбранный фильтр.',
          actionHtml: '<button type="button" class="btn secondary btn-inline" data-click=\'[["clearLibrarySearch"]]\'>Сбросить фильтр</button>'
        })
      : '<div class="empty">Ничего не найдено<div class="spacer-sm"></div><button type="button" class="btn secondary btn-inline" data-click=\'[["clearLibrarySearch"]]\'>Сбросить фильтр</button></div>';
    return;
  }

  el.innerHTML = items.map(h => {
    const fav = isFavorite(h.id);
    const star = `<button type="button" class="star-btn ${fav?'active':''}" aria-label="${fav?'Убрать из избранного':'Добавить в избранное'}: ${escAttr(h.title)}" data-click="${escAttr(JSON.stringify(['@stop', ['starClick', { $: 'event' }, String(h.id), 'hadith']]))}">${fav?'<svg class="ico"><use href="#i-star-filled"/></svg>':'<svg class="ico"><use href="#i-star"/></svg>'}</button>`;
    const learnedMark = h.learned ? `<span class="c-learned-mark" title="Изучено" aria-label="Изучено"><svg class="ico ico-sm"><use href="#i-check"/></svg></span>` : '';
    const subHtml = h.subtitle ? `<div class="c-sub">${esc(h.subtitle)}</div>` : '';
    const arPrev = _hadithPreview(h.arabic, true);
    const trnPrev = _hadithPreview(h.translation, false);
    const arHtml = arPrev ? `<div class="c-ar ar-font" dir="rtl" lang="ar">${esc(arPrev)}</div>` : '';
    return `<div class="content-card" data-anchor="hadith-card-${escAttr(h.id)}" role="button" tabindex="0" data-click="${escAttr(JSON.stringify([['openHadith', String(h.id)]]))}">${star}${learnedMark}<div class="c-title">${esc(h.title)}</div>${subHtml}${arHtml}<div class="c-tr">${esc(trnPrev)}</div></div>`;
  }).join('');
}

function _hadithLinkify(html, skipRefs) {
  var out = html;
  if (!skipRefs && typeof IqraTafsirRefs !== 'undefined' && typeof IqraTafsirRefs.linkifySafeHtml === 'function') {
    out = IqraTafsirRefs.linkifySafeHtml(out, { lang: 'ru' });
  }
  out = (typeof IqraScholars !== 'undefined' && typeof IqraScholars.linkifyScholars === 'function')
    ? IqraScholars.linkifyScholars(out)
    : out;
  if (typeof IqraScholars !== 'undefined' && typeof IqraScholars.formatSacredTermsHtml === 'function') {
    out = IqraScholars.formatSacredTermsHtml(out);
  }
  return out;
}

function openHadith(id, showOpts) {
  activeHadithId = id; const h = getHadithById(id); if (!h) return;
  trackEvent('hadith/' + id, 'Хадис: ' + h.title);
  saveLastRead('hadith', id);
  const st = document.getElementById('hadith-detail-star');
  if (st) { const fav=isFavorite(id); st.innerHTML=fav?'<svg class="ico"><use href="#i-star-filled"/></svg>':'<svg class="ico"><use href="#i-star"/></svg>'; st.classList.toggle('starred', fav); }
  const noteContent = h.note
    ? ((typeof IqraDalil !== 'undefined' && typeof IqraDalil.renderNoteBlocksHtml === 'function')
        ? IqraDalil.renderNoteBlocksHtml(h.note, { linkify: _hadithLinkify })
        : _hadithLinkify(escNl(h.note)))
    : '';
  const el = document.getElementById('hadith-detail-content');
  el.innerHTML = `
    <div class="detail-hero">
      <div class="dh-title">${esc(h.title)}</div>
      ${h.subtitle ? `<div class="dh-sub">${esc(h.subtitle)}</div>` : ''}
      <div class="read-ayah">
        <div class="read-ayah-ar ar-font" dir="rtl" lang="ar">${escNl(h.arabic)}</div>
        <div class="read-ayah-tr">${escNl(h.transcription)}</div>
        <div class="read-ayah-trn">${_hadithLinkify(escNl(h.translation))}</div>
      </div>
    </div>
    ${h.note ? `<div class="note-box"><svg class="ico ico-sm note-box-ico"><use href="#i-lightbulb"/></svg><div class="note-box-body">${noteContent}</div></div>` : ''}
    <div class="detail-actions"><button type="button" class="btn" data-click="${escAttr(JSON.stringify([['openMemorizeById', 'hadith', String(h.id)]]))}"><svg class="ico ico-sm"><use href="#i-lightbulb"/></svg>Заучить</button><button type="button" class="btn secondary" data-click="${escAttr(JSON.stringify([['copyLibraryItem', 'hadith', String(h.id)]]))}"><svg class="ico ico-sm"><use href="#i-copy"/></svg>Копировать</button><button type="button" class="btn secondary" data-click="${escAttr(JSON.stringify([['shareItem', 'hadith', String(h.id)]]))}"><svg class="ico ico-sm"><use href="#i-upload"/></svg>Поделиться</button></div>
    <button type="button" class="learned-toggle ${h.learned?'done':''}" data-click="${escAttr(JSON.stringify([['toggleHadithLearned', String(h.id)]]))}">
      <span class="lt-icon">${h.learned?'<svg class="ico ico-sm"><use href="#i-check"/></svg>':'<svg class="ico ico-sm"><use href="#i-book"/></svg>'}</span>
      <span class="lt-body"><span class="lt-title">${h.learned?'Изучено':'Отметить как изученный'}</span><span class="lt-sub">${h.learned?'Нажми, чтобы снять отметку':'Изучи хадис и отметь'}</span></span>
    </button>
    ${h.source ? `<div class="dh-section detail-source-block"><div class="dh-label">Источник</div><div class="dh-text muted detail-source-text">${_hadithLinkify(esc(h.source), true)}</div></div>` : ''}
    <div class="auth-inline-bar"><button type="button" class="btn secondary btn-inline" data-click="${escAttr(JSON.stringify([['openAuthenticityPassport', { entity: 'Хадис: ' + String(h.title || h.id), source: String(h.source || 'Сахих / Хасан'), grade: String(h.grade || ''), kind: 'hadith' }]]))}"><svg class="ico ico-sm"><use href="#i-shield"/></svg>Источник</button></div>
    ${typeof renderEcosystemSection === 'function' ? renderEcosystemSection('hadith:' + h.id, { title: 'Связи в Умной книге' }) : ''}
    ${transcriptionNote()}
  `;
  showScreen('screen-hadith-detail', showOpts);
}

function toggleHadithLearned(id) {
  const h = getHadithById(id); if (!h) return;
  h.learned = !h.learned; save();
  if (h.learned) {
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') IqraPlatform.safeVibrate([20, 40, 20]);
  }
  openHadith(id);
}
function goHadithList() {
  activeHadithId = null;
  var retTab = (typeof _activeLibraryTab === 'string' && _activeLibraryTab === 'mine') ? 'mine' : 'hadith';
  if (typeof _tabSession !== 'undefined' && _tabSession && _tabSession.library) {
    _tabSession.library.screenId = 'screen-library';
    _tabSession.library.subTab = retTab;
    _tabSession.library.hadithId = null;
  }
  if (typeof setLibraryTab === 'function') setLibraryTab(retTab);
  var snap = typeof _screenScrollSnapshots !== 'undefined' ? _screenScrollSnapshots['screen-library'] : null;
  showScreen('screen-library', snap ? { restoreScroll: snap } : undefined);
}

window.setHadithFilter = setHadithFilter;
window.ensureExtraHadithsLoaded = ensureExtraHadithsLoaded;