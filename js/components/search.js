"use strict";

/* ============================================================
   SEARCH.JS — Глобальный поиск по тасбихам/Корану/дуа/хадисам
   Проект «Икра» · v383 (рефакторинг)
   _searchShowAll и searchFilters объявлены в app.js.
   ============================================================ */

var debouncedRenderGlobalSearch = debounce(renderGlobalSearch, 200);

var _lastSearchQuery = '';
var _lastSearchMetricSig = '';
var _lastSearchMetricAt = 0;
function openSearch(){ _searchShowAll = false; _lastSearchQuery = ''; document.getElementById('search-overlay').classList.add('active'); if (typeof trackScreenView === 'function') trackScreenView('search-overlay'); setTimeout(()=>{ const i=document.getElementById('global-search-input'); if (i) i.focus(); }, 120); renderGlobalSearch(); }
function closeSearch(){ _searchShowAll = false; _lastSearchQuery = ''; document.getElementById('search-overlay').classList.remove('active'); const i=document.getElementById('global-search-input'); if (i) i.value=''; }
function showAllSearchResults() { _searchShowAll = true; renderGlobalSearch(); }

function searchOpen(type, id){
  if (typeof closeSearch === 'function') closeSearch({ skipHistoryBack: true });
  var res = document.getElementById('search-results');
  if (res) res.innerHTML = '';
  if (type==='quran') openQuran(id);
  else if (type==='dua') openDua(id);
  else if (type==='hadith') openHadith(id);
  else if (type==='tasbih') openCounter(id);
}

function setSearchFilter(key, value){ _searchShowAll = false; searchFilters[key] = value; document.querySelectorAll('#search-filters .filter-group[data-filter="' + key + '"] .filter-chip').forEach(function(b){ b.classList.toggle('active', b.dataset.value === value); }); _updateSearchMoreFiltersBadge(); renderGlobalSearch(); }

function _updateSearchMoreFiltersBadge() {
  var btn = document.getElementById('search-more-filters-btn');
  if (!btn) return;
  var count = 0;
  if (searchFilters.status && searchFilters.status !== 'all') count++;
  if (searchFilters.favorite && searchFilters.favorite !== 'all') count++;
  var span = btn.querySelector('span');
  if (span) span.textContent = count > 0 ? ('Фильтры · ' + count) : 'Фильтры';
  btn.classList.toggle('active', count > 0);
}

function toggleSearchMoreFilters() {
  var panel = document.getElementById('search-secondary-filters');
  var btn = document.getElementById('search-more-filters-btn');
  if (!panel || !btn) return;
  var willShow = panel.hidden;
  panel.hidden = !willShow;
  btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
}

function openTafsirFromSearch(surah, ayah) {
  if (typeof closeSearch === 'function') closeSearch({ skipHistoryBack: true });
  if (typeof openTafsirReader === 'function') openTafsirReader(surah, ayah);
}

function openReadFromSearch(id, ayahIdx) {
  if (typeof closeSearch === 'function') closeSearch({ skipHistoryBack: true });
  if (typeof openRead === 'function') openRead(id, ayahIdx);
}

function _buildMatchSnippetHtml(rawText, rawQ, fallbackFn) {
  var src = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!src) return '';
  var qTrim = String(rawQ || '').trim();
  if (qTrim.length < 2) return esc(fallbackFn(rawText));
  var lowSrc = src.toLowerCase();
  var lowQ = qTrim.toLowerCase();
  var idx = lowSrc.indexOf(lowQ);
  if (idx === -1) return esc(fallbackFn(rawText));
  var start = Math.max(0, idx - 48);
  var end = Math.min(src.length, idx + lowQ.length + 78);
  var prefix = start > 0 ? '…' : '';
  var suffix = end < src.length ? '…' : '';
  var before = src.slice(start, idx);
  var match = src.slice(idx, idx + lowQ.length);
  var after = src.slice(idx + lowQ.length, end);
  return esc(prefix + before) + '<mark class="search-hl">' + esc(match) + '</mark>' + esc(after + suffix);
}

function openPathFromGlobalSearch(mode, tag) {
  closeSearch({ skipHistoryBack: true });
  if (typeof openPathFilter === 'function') {
    openPathFilter(mode, tag);
  }
}

var _SURAH_SEARCH_ALIASES = {
  'фатиха': { surah: 1, ayah: 1 },
  'аль фатиха': { surah: 1, ayah: 1 },
  'открывающая': { surah: 1, ayah: 1 },
  'бакара': { surah: 2, ayah: 1 },
  'аль бакара': { surah: 2, ayah: 1 },
  'корова': { surah: 2, ayah: 1 },
  'аятуль курси': { surah: 2, ayah: 255 },
  'аят аль курси': { surah: 2, ayah: 255 },
  'аль курси': { surah: 2, ayah: 255 },
  'курси': { surah: 2, ayah: 255 },
  'имран': { surah: 3, ayah: 1 },
  'аль имран': { surah: 3, ayah: 1 },
  'ниса': { surah: 4, ayah: 1 },
  'тауба': { surah: 9, ayah: 1 },
  'юсуф': { surah: 12, ayah: 1 },
  'йусуф': { surah: 12, ayah: 1 },
  'ибрахим': { surah: 14, ayah: 1 },
  'кахф': { surah: 18, ayah: 1 },
  'аль кахф': { surah: 18, ayah: 1 },
  'пещера': { surah: 18, ayah: 1 },
  'марям': { surah: 19, ayah: 1 },
  'марьям': { surah: 19, ayah: 1 },
  'таха': { surah: 20, ayah: 1 },
  'та ха': { surah: 20, ayah: 1 },
  'анбия': { surah: 21, ayah: 1 },
  'нур': { surah: 24, ayah: 1 },
  'свет': { surah: 24, ayah: 1 },
  'ясин': { surah: 36, ayah: 1 },
  'йасин': { surah: 36, ayah: 1 },
  'йа син': { surah: 36, ayah: 1 },
  'ясен': { surah: 36, ayah: 1 },
  'духан': { surah: 44, ayah: 1 },
  'фатх': { surah: 48, ayah: 1 },
  'рахман': { surah: 55, ayah: 1 },
  'ар рахман': { surah: 55, ayah: 1 },
  'вакиа': { surah: 56, ayah: 1 },
  'аль вакиа': { surah: 56, ayah: 1 },
  'джума': { surah: 62, ayah: 1 },
  'мульк': { surah: 67, ayah: 1 },
  'аль мульк': { surah: 67, ayah: 1 },
  'табарак': { surah: 67, ayah: 1 },
  'власть': { surah: 67, ayah: 1 },
  'инсан': { surah: 76, ayah: 1 },
  'наба': { surah: 78, ayah: 1 },
  'духа': { surah: 93, ayah: 1 },
  'ад духа': { surah: 93, ayah: 1 },
  'шарх': { surah: 94, ayah: 1 },
  'инширах': { surah: 94, ayah: 1 },
  'кадр': { surah: 97, ayah: 1 },
  'аль кадр': { surah: 97, ayah: 1 },
  'каусар': { surah: 108, ayah: 1 },
  'аль каусар': { surah: 108, ayah: 1 },
  'кафирун': { surah: 109, ayah: 1 },
  'ихляс': { surah: 112, ayah: 1 },
  'ихлас': { surah: 112, ayah: 1 },
  'аль ихляс': { surah: 112, ayah: 1 },
  'аль ихлас': { surah: 112, ayah: 1 },
  'фалак': { surah: 113, ayah: 1 },
  'аль фалак': { surah: 113, ayah: 1 },
  'рассвет': { surah: 113, ayah: 1 },
  'нас': { surah: 114, ayah: 1 },
  'ан нас': { surah: 114, ayah: 1 },
  'люди': { surah: 114, ayah: 1 }
};

function _resolveSearchAlias(normQ) {
  if (!normQ) return null;
  var cleaned = normQ.replace(/^сура\s+/, '').trim();
  return _SURAH_SEARCH_ALIASES[cleaned] || _SURAH_SEARCH_ALIASES[normQ] || null;
}

function renderGlobalSearch() {
  const rawQ = (document.getElementById('global-search-input').value || '').trim();
  if (rawQ !== _lastSearchQuery) {
    _lastSearchQuery = rawQ;
    _searchShowAll = false;
  }
  const q = rawQ.toLowerCase();
  const el = document.getElementById('search-results');
  const hasGraph = typeof IqraGraph !== 'undefined';
  const indexOrCtx = hasGraph ? (typeof getPathGraphIndex === 'function' ? getPathGraphIndex() : (typeof getPathGraphContext === 'function' ? getPathGraphContext() : null)) : null;

  if (!q && searchFilters.type === 'all' && searchFilters.status === 'all' && searchFilters.favorite === 'all') {
    let quickHtml = '';
    if (hasGraph && indexOrCtx) {
      const themes = IqraGraph.getThemeCatalog(indexOrCtx).slice(0, 4);
      const moods = IqraGraph.getMoodCatalog(indexOrCtx).slice(0, 4);
      quickHtml =
        '<div class="search-smart-box">' +
          '<div class="ssb-label">Быстрый переход в Умную книгу</div>' +
          '<div class="ecosystem-pills">' +
            themes.map(th => '<button type="button" class="ecosystem-pill ecosystem-pill-theme" data-click="' + escAttr(JSON.stringify([['openPathFromGlobalSearch', 'theme', String(th.title)]])) + '"><svg class="ico ico-sm"><use href="#i-bookmark"/></svg><span>' + esc(th.title) + '</span></button>').join('') +
            moods.map(m => '<button type="button" class="ecosystem-pill ecosystem-pill-mood" data-click="' + escAttr(JSON.stringify([['openPathFromGlobalSearch', 'mood', String(m.title)]])) + '"><svg class="ico ico-sm"><use href="#i-compass"/></svg><span>' + esc(m.title) + '</span></button>').join('') +
          '</div>' +
        '</div>';
    }
    el.innerHTML = '<div class="empty search-empty-intro">Введите запрос или выберите категорию выше — поиск по тасбихам, Корану (включая «2:255»), тафсирам, дуа и хадисам.</div>' + quickHtml;
    return;
  }

  const rawRef = (typeof parseDirectVerseQuery === 'function') ? parseDirectVerseQuery(rawQ) : null;
  const qRu = hasGraph ? IqraGraph.normalizeSearchText(rawQ) : q.replace(/ё/g, 'е').replace(/['’‘ʻʼ`\-–—]/g, ' ').replace(/\s+/g, ' ').trim();
  const aliasRef = (!rawRef && qRu) ? _resolveSearchAlias(qRu) : null;
  const verseRef = rawRef || aliasRef;
  const qAr = hasGraph ? IqraGraph.normalizeArabicText(rawQ) : '';
  const qArTokens = qAr ? qAr.split(' ').filter(Boolean) : [];

  const textMatches = (rawText) => {
    const src = String(rawText || '');
    if (!src) return false;
    const ruSrc = hasGraph ? IqraGraph.normalizeSearchText(src) : src.toLowerCase();
    if (qRu && ruSrc.indexOf(qRu) !== -1) return true;
    if (qAr) {
      const arSrc = IqraGraph.normalizeArabicText(src);
      if (arSrc.indexOf(qAr) !== -1) return true;
      if (qArTokens.length && qArTokens.every(tk => {
        if (arSrc.indexOf(tk) !== -1) return true;
        if (/^ال[\u0621-\u064A]{3,}$/.test(tk) && arSrc.indexOf(tk.slice(2)) !== -1) return true;
        return false;
      })) return true;
    }
    return false;
  };

  const score = (it) => {
    if (!q) return 1;
    const t = hasGraph ? IqraGraph.normalizeSearchText(it.title || '') : (it.title || '').toLowerCase();
    const num = String(it.number || '').toLowerCase();
    let w = 0;
    if (verseRef && it.type === 'surah' && Number(it.number) === verseRef.surah) w += 20;
    if (qRu && t.startsWith(qRu)) w += 10;
    else if (qRu && t.includes(qRu)) w += 6;
    if (num && num.includes(q)) w += 5;
    if (it.name_ar && it.name_ar.indexOf(rawQ) !== -1) w += 8;
    if (it.name_translation && textMatches(it.name_translation)) w += 5;
    if (textMatches(it.subtitle)) w += 3;
    if (textMatches(it.transcription)) w += 3;
    if (textMatches(it.arabic)) w += 2;
    if (textMatches(it.translation)) w += 2;
    return w;
  };
  
  const statusOk = (it, type) => { 
    if (type === 'tasbih') return true; 
    return searchFilters.status === 'all' || 
           (searchFilters.status === 'learned' && !!it.learned) || 
           (searchFilters.status === 'unlearned' && !it.learned); 
  };
  
  const favOk = (it) => searchFilters.favorite === 'all' || (searchFilters.favorite === 'only' && isFavorite(it.id));
  const showType = (t) => searchFilters.type === 'all' || searchFilters.type === t;

  let truncatedCount = 0;
  const filtered = (arr, type) => {
    const res = arr.map(it => ({ it: it, s: score(it) }))
      .filter(x => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map(x => x.it)
      .filter(it => statusOk(it, type))
      .filter(favOk);
    if (!_searchShowAll && res.length > 30) {
      truncatedCount += (res.length - 30);
      return res.slice(0, 30);
    }
    return res;
  };

  const searchTafsirs = () => {
    if (!qRu || qRu.length < 3) return [];
    if (searchFilters.status !== 'all' || searchFilters.favorite !== 'all') return [];
    if (searchFilters.type !== 'all' && searchFilters.type !== 'quran') return [];
    const list = (typeof DEFAULT_TAFSIRS !== 'undefined' && Array.isArray(DEFAULT_TAFSIRS)) ? DEFAULT_TAFSIRS : [];
    const matched = [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!t || !t.surah || !t.ayah || t.status === 'placeholder' || !t.tafsir_text) continue;
      const themesStr = Array.isArray(t.themes) ? t.themes.join(' ') : '';
      const scholarStr = (t.source && t.source.scholar) ? t.source.scholar : '';
      const hay = hasGraph
        ? IqraGraph.normalizeSearchText([t.tafsir_text, themesStr, scholarStr].join(' '))
        : [t.tafsir_text, themesStr, scholarStr].join(' ').toLowerCase();
      if (hay.indexOf(qRu) !== -1) {
        const refMatch = (t.surah + ':' + t.ayah) === rawQ ? 10 : 0;
        const themeMatch = themesStr && (hasGraph ? IqraGraph.normalizeSearchText(themesStr) : themesStr.toLowerCase()).indexOf(qRu) !== -1 ? 4 : 0;
        matched.push({ item: t, w: 1 + refMatch + themeMatch });
      }
    }
    matched.sort((a, b) => b.w - a.w || (a.item.surah - b.item.surah) || (a.item.ayah - b.item.ayah));
    const cap = _searchShowAll ? 12 : 3;
    if (!_searchShowAll && matched.length > cap) truncatedCount += (matched.length - cap);
    return matched.slice(0, cap).map(m => m.item);
  };

  const shortAr = (txt) => (typeof excerptArabicWords === 'function' ? excerptArabicWords(txt, 11, 52) : String(txt || '').split('\n')[0]);
  const shortTr = (txt) => (typeof excerptTextWords === 'function' ? excerptTextWords(txt, 125) : (typeof excerpt === 'function' ? excerpt(txt, 2) : String(txt || '').split('\n').slice(0, 2).join(' ')));

  const grp = (title, items, type) => {
    if (!items.length) return '';
    return '<div class="progress-section-title">' + title + '</div>' + items.map(it => {
      const baseTitle = it.title || it.transcription || it.arabic || '—';
      const titleStr = (type === 'quran' && it.type === 'surah' && it.number) ? ('Сура ' + it.number + ' · ' + baseTitle) : baseTitle;
      const rawSub = (type === 'quran' && typeof formatSurahSubtitle === 'function') ? formatSurahSubtitle(it) : it.subtitle;
      const sub = rawSub ? '<div class="c-sub">' + esc(rawSub) + '</div>' : '';
      const arSrc = shortAr(it.arabic);
      const trSrc = shortTr(it.translation);
      const ar = arSrc ? '<div class="c-ar ar-font" dir="rtl" lang="ar">' + esc(arSrc) + '</div>' : '';
      const trHtml = it.translation ? _buildMatchSnippetHtml(it.translation, rawQ, shortTr) : '';
      const tr = trHtml ? '<div class="c-tr">' + trHtml + '</div>' : '';
      const titleHtml = '<div class="c-title c-title-row"><span class="c-title-text">' + esc(titleStr) + '</span>' + (it.name_ar ? '<span class="c-name-ar ar-font" dir="rtl" lang="ar">' + esc(it.name_ar) + '</span>' : '') + '</div>';
      return '<div class="content-card" role="button" tabindex="0" data-click="' + escAttr(JSON.stringify([['searchOpen', String(type), String(it.id)]])) + '">' + titleHtml + sub + ar + tr + '</div>';
    }).join('');
  };

  const tafsirGrp = (tafsirItems) => {
    if (!tafsirItems.length || typeof openTafsirReader !== 'function') return '';
    return '<div class="progress-section-title">Тафсиры</div>' + tafsirItems.map(t => {
      const surahObj = (typeof getQuranById === 'function') ? getQuranById('q' + t.surah) : null;
      const surahTitle = surahObj ? surahObj.title : ('Сура ' + t.surah);
      const scholar = (t.source && t.source.scholar) ? t.source.scholar : 'Ибн Касир';
      const previewHtml = _buildMatchSnippetHtml(t.tafsir_text || '', rawQ, (txt) => String(txt || '').replace(/\s+/g, ' ').trim().slice(0, 150) + '…');
      return '<button type="button" class="content-card content-card-btn search-tafsir-card" data-click="' + escAttr(JSON.stringify([['openTafsirFromSearch', Number(t.surah), Number(t.ayah)]])) + '">' +
        '<div class="c-badge">Тафсир · ' + Number(t.surah) + ':' + Number(t.ayah) + '</div>' +
        '<div class="c-title">' + esc(surahTitle) + ' — аят ' + Number(t.ayah) + '</div>' +
        '<div class="c-sub">' + esc(scholar) + '</div>' +
        '<div class="c-tr">' + previewHtml + '</div>' +
      '</button>';
    }).join('');
  };

  let html = '';
  if (verseRef && showType('quran')) {
    const vs = getQuranById('q' + verseRef.surah);
    if (vs) {
      html += '<button type="button" class="content-card content-card--feature content-card-btn" data-click="' + escAttr(JSON.stringify([['openReadFromSearch', String(vs.id), Math.max(0, verseRef.ayah - 1)]])) + '"><div class="c-badge">Прямой переход</div><div class="c-title">Открыть аят ' + verseRef.surah + ':' + verseRef.ayah + ' (' + esc(vs.title) + ')</div><div class="c-sub">Перейти в режим чтения к аяту ' + verseRef.ayah + '</div></button>';
    }
  }

  if (hasGraph && indexOrCtx) {
    const pathRes = IqraGraph.queryPathItems({ query: rawQ, mode: 'all', itemTypeFilter: 'all' }, indexOrCtx);
    const hasTopics = pathRes.matchedTopics && pathRes.matchedTopics.length;
    const hasMoods = pathRes.matchedMoods && pathRes.matchedMoods.length;
    const hasScholars = pathRes.matchedScholars && pathRes.matchedScholars.length;
    if (hasTopics || hasMoods || hasScholars) {
      html += '<div class="search-smart-box"><div class="ssb-label">Разделы Умной книги</div><div class="ecosystem-pills">' +
        (pathRes.matchedScholars || []).slice(0, 3).map(sc => '<button type="button" class="ecosystem-pill ecosystem-pill-scholar" data-click="' + escAttr(JSON.stringify([['openPathFromGlobalSearch', 'scholar', 'scholar:' + String(sc.id)]])) + '"><svg class="ico ico-sm"><use href="#i-info"/></svg><span>Учёный: ' + esc(sc.name) + '</span></button>').join('') +
        (pathRes.matchedTopics || []).slice(0, 4).map(th => '<button type="button" class="ecosystem-pill ecosystem-pill-theme" data-click="' + escAttr(JSON.stringify([['openPathFromGlobalSearch', 'theme', String(th.title)]])) + '"><svg class="ico ico-sm"><use href="#i-bookmark"/></svg><span>Тема: ' + esc(th.title) + '</span></button>').join('') +
        (pathRes.matchedMoods || []).slice(0, 4).map(m => '<button type="button" class="ecosystem-pill ecosystem-pill-mood" data-click="' + escAttr(JSON.stringify([['openPathFromGlobalSearch', 'mood', String(m.title)]])) + '"><svg class="ico ico-sm"><use href="#i-compass"/></svg><span>Настроение: ' + esc(m.title) + '</span></button>').join('') +
        '</div></div>';
    }
  }

  if (showType('tasbih')) html += grp('Тасбихи', filtered(state.tasbihs, 'tasbih'), 'tasbih');
  if (showType('quran')) html += grp('Коран', filtered(state.quran, 'quran'), 'quran');
  if (showType('dua')) html += grp('Дуа', filtered(state.duas, 'dua'), 'dua');
  if (showType('hadith')) html += grp('Хадисы', filtered(state.hadiths, 'hadith'), 'hadith');
  html += tafsirGrp(searchTafsirs());

  if (!_searchShowAll && truncatedCount > 0 && html) {
    html += `<button type="button" class="show-all-btn" data-click='[["showAllSearchResults"]]'>Показать все результаты (+${truncatedCount})</button>`;
  }
  if (typeof trackUmamiEvent === 'function') {
    const metricSig = searchFilters.type + '|' + searchFilters.status + '|' + searchFilters.favorite + '|' + (rawQ ? '1' : '0');
    const nowTs = Date.now();
    if (metricSig !== _lastSearchMetricSig || (nowTs - _lastSearchMetricAt) > 2500) {
      _lastSearchMetricSig = metricSig;
      _lastSearchMetricAt = nowTs;
      trackUmamiEvent('search_used', {
        type: searchFilters.type,
        status: searchFilters.status,
        favorite: searchFilters.favorite,
        hasQuery: !!rawQ,
        queryLength: rawQ.length
      });
    }
  }
  el.innerHTML = html || '<div class="empty">Ничего не найдено</div>'; 
}