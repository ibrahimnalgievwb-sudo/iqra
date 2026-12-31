"use strict";

/* ============================================================
   TASBIH.JS — Список тасбихов, счётчик, drag&drop, форма CRUD
   Проект «Икра» · v387 (Этап 3.5)
   D-06: dg-bar через scaleX, top-progress-bar через scaleX.
   ============================================================ */

let dragStartY = 0, dragStartX = 0;
let isMouseDrag = false, hasMoved = false;

var debouncedRenderTasbih = debounce(renderTasbih, 250);

function cardClick(event, id) {
  if (suppressNextClick) { suppressNextClick = false; return; }
  if (dragEl) return;
  openCounter(id);
}

function renderTasbih() {
  const today = state.history[todayKey()];
  const done = today ? today.total : 0;
  const goal = state.settings.dailyGoal;
  const pct = goal > 0 ? Math.min(100, (done/goal)*100) : 0;
  
  const q = (document.getElementById('search').value||'').toLowerCase().trim();
  const goalSlot = document.getElementById('daily-goal-slot');
  if (!q && goal > 0) {
    /* D-06: dg-bar via transform: scaleX */
    goalSlot.innerHTML = `<div class="daily-goal"><div class="dg-top"><div class="dg-label">Сегодня</div><div class="dg-num">${done} <span>/ ${goal}</span></div></div><div class="dg-bar"><div style="transform: scaleX(${(pct/100).toFixed(4)})"></div></div></div>`;
  } else {
    goalSlot.innerHTML = '';
  }

  const contSlot = document.getElementById('continue-slot');
  if (contSlot) {
    contSlot.innerHTML = '';
    const lr = !q && state.settings.lastRead;
    let lrItem = null, lrLabel = '';
    if (!q && lr && lr.type === 'quran') {
      const q = getQuranById(lr.id);
      if (q) { lrItem = q; lrLabel = 'Продолжить чтение'; }
    }
    if (lrItem) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'continue-card continue-card-btn';
      card.addEventListener('click', () => openRead(lrItem.id));

      const topRow = document.createElement('div');
      topRow.className = 'cc-top-row';

      const lbl = document.createElement('span');
      lbl.className = 'cc-label';
      lbl.textContent = lrLabel;
      topRow.appendChild(lbl);

      if (lrItem.name_ar) {
        const arName = document.createElement('span');
        arName.className = 'cc-ar ar-font';
        arName.setAttribute('dir', 'rtl');
        arName.setAttribute('lang', 'ar');
        arName.textContent = lrItem.name_ar;
        topRow.appendChild(arName);
      }

      const title = document.createElement('div');
      title.className = 'cc-title';
      title.textContent = lrItem.title;

      card.appendChild(topRow);
      card.appendChild(title);
      if (lrItem.subtitle) {
        const sub = document.createElement('div');
        sub.className = 'cc-sub';
        sub.textContent = typeof formatSurahSubtitle === 'function' ? formatSurahSubtitle(lrItem) : lrItem.subtitle;
        card.appendChild(sub);
      }
      contSlot.appendChild(card);
    }
    if (!q && typeof IqraRetention !== 'undefined' && typeof IqraRetention.getRecommendedAdhkarCat === 'function') {
      const recCat = IqraRetention.getRecommendedAdhkarCat(new Date(), state.settings && state.settings.retentionPrefs);
      const recLabels = {
        morning: 'Утренние азкары',
        evening: 'Вечерние азкары',
        after_salah: 'После намаза',
        sleep: 'Перед сном'
      };
      const adhkarBtn = document.createElement('button');
      adhkarBtn.type = 'button';
      adhkarBtn.className = 'adhkar-time-chip adhkar-rec-card';
      adhkarBtn.setAttribute('data-click', JSON.stringify([['setTasbihTab', recCat]]));
      adhkarBtn.innerHTML =
        '<span class="atc-main">' +
          '<span class="atc-kicker">Сейчас по времени</span>' +
          '<span class="atc-sep" aria-hidden="true">·</span>' +
          '<span class="atc-title">' + esc(recLabels[recCat] || 'Азкары по Сунне') + '</span>' +
        '</span>' +
        '<svg class="ico ico-sm atc-arrow" aria-hidden="true"><use href="#i-arrow-right"/></svg>';
      contSlot.appendChild(adhkarBtn);
    }
  }

  const sort = document.getElementById('sort').value;
  const prefs = _getMyDhikrPrefs();
  const selectedSet = new Set(prefs.selectedTasbihIds || []);
  const selectedAdhkarIds = Array.isArray(prefs.selectedAdhkarIds) ? prefs.selectedAdhkarIds : [];

  let items = state.tasbihs.filter(function (t) {
    if (!t) return false;
    if (q) return true;
    return selectedSet.has(t.id);
  });
  if (q) items = items.filter(t => (t.arabic||'').toLowerCase().includes(q) || (t.transcription||'').toLowerCase().includes(q) || (t.translation||'').toLowerCase().includes(q));
  if (sort === 'alpha') items.sort((a,b)=>(a.transcription||a.arabic||'').localeCompare(b.transcription||b.arabic||''));
  if (sort === 'freq') items.sort((a,b)=>usageCount(b.id)-usageCount(a.id));

  const container = document.getElementById('cards-container');
  container.innerHTML = '';

  if (!q && selectedAdhkarIds.length) {
    if (_hisnInlineCache && Array.isArray(_hisnInlineCache.chapters)) {
      const adMap = new Map();
      _hisnInlineCache.chapters.forEach(function (ch) {
        (ch.items || []).forEach(function (it) {
          adMap.set(it.id, { item: it, catId: ch.id, catTitle: ch.title });
        });
      });
      const pinnedAdhkar = selectedAdhkarIds.map(function (aid) { return adMap.get(aid); }).filter(Boolean);
      if (pinnedAdhkar.length) {
        const adSection = document.createElement('div');
        adSection.className = 'my-adhkar-grid';
        adSection.innerHTML = '<div class="mdo-subhead">Выбранные азкары по Сунне</div>' +
          pinnedAdhkar.map(function (entry) {
            const it = entry.item;
            return '<div class="my-adhkar-item">' +
              '<button type="button" class="my-adhkar-open" data-click="' + escAttr(JSON.stringify([['openMyAdhkarStep', String(entry.catId), String(it.id)]])) + '">' +
                '<div class="my-adhkar-title">' + esc(it.title) + '</div>' +
                '<div class="my-adhkar-sub">' + esc(entry.catTitle) + ' · ' + esc(it.repeat || 1) + '×</div>' +
              '</button>' +
              '<button type="button" class="tasbih-star-btn active" aria-label="Убрать из «Мои зикры»" data-click="' + escAttr(JSON.stringify(['@stop', ['toggleMyAdhkarStep', String(it.id)]])) + '"><svg class="ico ico-sm"><use href="#i-star-filled"/></svg></button>' +
            '</div>';
          }).join('');
        container.appendChild(adSection);
      }
    } else {
      _loadHisnInlineData().then(function (loaded) {
        if (loaded && _activeTasbihTab === 'zikr') renderTasbih();
      });
    }
  }

  if (q) {
    if (!_hisnInlineCache) {
      _loadHisnInlineData().then(function (loaded) {
        if (loaded && _activeTasbihTab === 'zikr') renderTasbih();
      });
    }
    var adhkarHits = _findAdhkarMatches(q);
    if (!items.length && !adhkarHits.length) {
      const emptyWrap = document.createElement('div');
      emptyWrap.innerHTML = (typeof renderEmptyStateHtml === 'function')
        ? renderEmptyStateHtml({
            icon: '#i-misbaha',
            title: 'Ничего не найдено',
            subtitle: _hisnInlineCache
              ? 'Попробуйте другое слово (арабский текст, транскрипция или перевод).'
              : 'Ищем также во всех разделах азкаров…'
          })
        : '<div class="empty">Ничего не найдено</div>';
      container.appendChild(emptyWrap);
      _syncTasbihTabUi();
      return;
    }
    if (adhkarHits.length) {
      container.appendChild(_buildAdhkarSearchResultsEl(adhkarHits));
    }
    if (items.length) {
      const tHead = document.createElement('div');
      tHead.className = 'mdo-subhead adhkar-search-head';
      tHead.textContent = 'Зикры и тасбихи (' + items.length + ')';
      container.appendChild(tHead);
    }
  } else {
    container.appendChild(_buildAdhkarCatalogEl());
  }

  if (!items.length && !q) {
    container.appendChild(_buildMyDhikrOnboardingEl(prefs, selectedAdhkarIds.length === 0));
    const softTipEmpty = document.createElement('div');
    softTipEmpty.className = 'my-dhikr-soft-tip my-dhikr-soft-tip--quiet';
    softTipEmpty.innerHTML =
      '<div>' +
        '<span class="mdst-text">Звезда на любом зикре или азкаре закрепляет его в «Мои зикры».</span> ' +
        '<span class="mdst-src">Коран, 13:28</span>' +
      '</div>';
    container.appendChild(softTipEmpty);
    _syncTasbihTabUi();
    return;
  }

  const R = 22, C = 2*Math.PI*R;
  const fragment = document.createDocumentFragment();

  items.forEach(t => {
    const _tg = Math.max(1, Number(t.target) || 0);
    const p = Math.min(1, Math.max(0, (Number(t.current) || 0) / _tg));
    const off = C*(1-p);
    const tc = todayCountFor(t.id);
    const inMy = selectedSet.has(t.id);

    const card = document.createElement('div');
    card.className = 'tasbih-card';
    card.dataset.id = t.id;
    card.setAttribute('data-anchor', 'tasbih-card-' + t.id);
    card.tabIndex = 0;

    card.addEventListener('click', (e) => cardClick(e, t.id));
    card.addEventListener('pointerdown', cardPointerDown);
    card.addEventListener('pointermove', cardPointerMove);
    card.addEventListener('pointerup', cardPointerUp);
    card.addEventListener('pointercancel', cardPointerUp);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        cardClick(e, t.id);
      }
    });

    if (tc > 0) {
      const badge = document.createElement('div');
      badge.className = 'today-badge';
      badge.textContent = tc;
      card.appendChild(badge);
    }

    const body = document.createElement('div');
    body.className = 'body';

    const ar = document.createElement('div');
    ar.className = 'ar ar-font';
    ar.setAttribute('dir', 'rtl');
    ar.setAttribute('lang', 'ar');
    ar.textContent = t.arabic || '';

    const tr = document.createElement('div');
    tr.className = 'tr';
    tr.textContent = t.transcription || '';

    const trn = document.createElement('div');
    trn.className = 'trn';
    trn.textContent = t.translation || '';

    const pRow = document.createElement('div');
    pRow.className = 'p-row';
    const span1 = document.createElement('span');
    span1.textContent = `${t.current} / ${t.target}`;
    const span2 = document.createElement('span');
    span2.textContent = `Циклов: ${t.cycles}`;
    pRow.appendChild(span1);
    pRow.appendChild(span2);

    body.appendChild(ar);
    body.appendChild(tr);
    body.appendChild(trn);
    body.appendChild(pRow);
    card.appendChild(body);

    const starBtn = document.createElement('button');
    starBtn.type = 'button';
    starBtn.className = 'tasbih-star-btn' + (inMy ? ' active' : '');
    starBtn.setAttribute('aria-label', inMy ? 'Убрать из «Мои зикры»' : 'Добавить в «Мои зикры»');
    starBtn.setAttribute('data-click', JSON.stringify(['@stop', ['toggleMyTasbih', String(t.id)]]));
    starBtn.innerHTML = inMy
      ? '<svg class="ico ico-sm"><use href="#i-star-filled"/></svg>'
      : '<svg class="ico ico-sm"><use href="#i-star"/></svg>';
    card.appendChild(starBtn);

    /* SVG mini-ring — stroke-dashoffset, D-06 не трогает */
    const ring = document.createElement('div');
    ring.className = 'mini-ring';
    ring.innerHTML = `<svg width="52" height="52"><circle class="ring-bg" cx="26" cy="26" r="${R}" fill="none" stroke-width="3.5"/><circle class="ring-fg" cx="26" cy="26" r="${R}" fill="none" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${off}"/></svg><div class="ring-num">${Math.round(p*100)}%</div>`;

    card.appendChild(ring);
    fragment.appendChild(card);
  });

  container.appendChild(fragment);
  if (!q) {
    const pickerDetails = document.createElement('details');
    pickerDetails.className = 'adhkar-steps-drawer';
    pickerDetails.innerHTML = '<summary class="adhkar-steps-summary"><span>Подобрать ещё зикры из готовых</span><span class="adhkar-steps-pct">' + (Array.isArray(PRESETS) ? PRESETS.length : 0) + '</span></summary>';
    pickerDetails.appendChild(_buildMyDhikrOnboardingEl(prefs, false, true));
    container.appendChild(pickerDetails);

    const softTip = document.createElement('div');
    softTip.className = 'my-dhikr-soft-tip my-dhikr-soft-tip--quiet';
    softTip.innerHTML =
      '<div>' +
        '<span class="mdst-text">Нажмите на звезду, чтобы закрепить или убрать зикр из «Мои зикры».</span> ' +
        '<span class="mdst-src">«Разве не поминанием Аллаха утешаются сердца?» · Коран, 13:28</span>' +
      '</div>';
    container.appendChild(softTip);
  }
  _syncTasbihTabUi();
}

function _pluralAdhkar(n) {
  var mod100 = Math.abs(n) % 100;
  var mod10 = mod100 % 10;
  if (mod100 >= 11 && mod100 <= 19) return 'азкаров';
  if (mod10 === 1) return 'азкар';
  if (mod10 >= 2 && mod10 <= 4) return 'азкара';
  return 'азкаров';
}

function _findAdhkarMatches(query) {
  var q = String(query || '').toLowerCase().trim();
  if (!q || !_hisnInlineCache || !Array.isArray(_hisnInlineCache.chapters)) return [];
  var hits = [];
  _hisnInlineCache.chapters.forEach(function (ch) {
    var catTitle = String(ch.title || '');
    (ch.items || []).forEach(function (it) {
      var hay = [
        it.title,
        it.arabic,
        it.transcription,
        it.translation,
        it.source,
        it.virtue,
        catTitle
      ].join(' ').toLowerCase();
      if (hay.indexOf(q) !== -1) {
        hits.push({
          catId: ch.id,
          catTitle: catTitle,
          item: it
        });
      }
    });
  });
  return hits;
}

function _buildAdhkarSearchResultsEl(hits) {
  var wrap = document.createElement('div');
  wrap.className = 'adhkar-search-results';
  var hs = _getOrInitHisnState();
  var html = '<div class="mdo-subhead adhkar-search-head">Азкары по Сунне (' + hits.length + ')</div>' +
    '<div class="adhkar-sr-list">' +
    hits.map(function (entry) {
      var it = entry.item;
      var rep = Math.max(1, Number(it.repeat) || 1);
      var cnt = Math.max(0, Number(hs.counts[it.id] || 0));
      var doneCls = cnt >= rep ? ' is-done' : '';
      var preview = String(it.translation || '').replace(/\s+/g, ' ').trim();
      if (preview.length > 130) preview = preview.slice(0, 127) + '…';
      return '<button type="button" class="adhkar-sr-card' + doneCls + '" data-click="' + escAttr(JSON.stringify([['openMyAdhkarStep', String(entry.catId), String(it.id)]])) + '">' +
        '<div class="adhkar-sr-top">' +
          '<span class="adhkar-sr-title">' + esc(it.title || '') + '</span>' +
          '<span class="adhkar-sr-badge">' + (cnt >= rep ? '✓ ' + rep + '/' + rep : (cnt > 0 ? cnt + '/' + rep : rep + '×')) + '</span>' +
        '</div>' +
        '<div class="adhkar-sr-meta">' + esc(entry.catTitle) + (it.grade ? ' · ' + esc(it.grade) : '') + '</div>' +
        (preview ? '<div class="adhkar-sr-preview">' + esc(preview) + '</div>' : '') +
      '</button>';
    }).join('') +
    '</div>';
  wrap.innerHTML = html;
  return wrap;
}

function _buildAdhkarCatalogEl() {
  var wrap = document.createElement('div');
  wrap.className = 'adhkar-catalog-section';
  var fallbackCats = [
    { id: 'morning', title: 'Утренние азкары', subtitle: 'После фаджра до восхода солнца' },
    { id: 'evening', title: 'Вечерние азкары', subtitle: 'После асра до заката' },
    { id: 'after_salah', title: 'После намаза', subtitle: 'Сразу после обязательной молитвы' },
    { id: 'sleep', title: 'Перед сном', subtitle: 'Чтение и поминание перед сном' },
    { id: 'hisn_daily', title: 'Повседневные', subtitle: 'Пробуждение, выход из дома, мечеть и собрание' }
  ];
  var chapters = (_hisnInlineCache && Array.isArray(_hisnInlineCache.chapters) && _hisnInlineCache.chapters.length)
    ? _hisnInlineCache.chapters
    : fallbackCats;
  if (!_hisnInlineCache) {
    _loadHisnInlineData().then(function (loaded) {
      if (loaded && _activeTasbihTab === 'zikr') renderTasbih();
    });
  }
  var hs = _getOrInitHisnState();
  var totalItems = 0;
  var totalDone = 0;
  var cardsHtml = chapters.map(function (ch) {
    var list = Array.isArray(ch.items) ? ch.items : [];
    var count = list.length;
    var done = list.filter(function (it) { return (hs.counts[it.id] || 0) >= Math.max(1, Number(it.repeat) || 1); }).length;
    totalItems += count;
    totalDone += done;
    var pct = count > 0 ? Math.min(100, Math.round((done / count) * 100)) : 0;
    var subText = count > 0
      ? (done > 0 ? done + ' из ' + count + ' выполнено' : count + ' ' + _pluralAdhkar(count))
      : (ch.subtitle || 'Открыть раздел');
    return '<button type="button" class="adhkar-cat-card' + (count > 0 && done >= count ? ' is-done' : '') + '" data-click="' + escAttr(JSON.stringify([['setTasbihTab', String(ch.id)]])) + '">' +
      '<div class="adhkar-cat-top">' +
        '<span class="adhkar-cat-title">' + esc(ch.title || '') + '</span>' +
        '<span class="adhkar-cat-count">' + (count > 0 ? (done >= count ? '✓ ' : '') + done + '/' + count : '→') + '</span>' +
      '</div>' +
      '<div class="adhkar-cat-sub">' + esc(ch.subtitle || subText) + '</div>' +
      '<div class="adhkar-cat-meta">' + esc(subText) + '</div>' +
      (count > 0 ? '<div class="adhkar-cat-bar"><div style="transform:scaleX(' + (pct / 100).toFixed(4) + ')"></div></div>' : '') +
    '</button>';
  }).join('');

  var summaryLabel = totalItems > 0
    ? ('Все разделы азкаров · ' + totalItems + ' ' + _pluralAdhkar(totalItems) + (totalDone > 0 ? ' · сегодня ' + totalDone + '/' + totalItems : ''))
    : 'Все разделы азкаров';

  wrap.innerHTML =
    '<div class="adhkar-catalog-head">' +
      '<div class="mdo-subhead">' + esc(summaryLabel) + '</div>' +
    '</div>' +
    '<div class="adhkar-catalog-grid">' + cardsHtml + '</div>';
  return wrap;
}

function _getMyDhikrPrefs() {
  if (typeof IqraPersonalDhikr !== 'undefined' && state && state.settings) {
    state.settings.myDhikrPrefs = IqraPersonalDhikr.sanitizeMyDhikrPrefs(state.settings.myDhikrPrefs);
    return state.settings.myDhikrPrefs;
  }
  return (state && state.settings && state.settings.myDhikrPrefs) || { touched: false, selectedTasbihIds: [], selectedAdhkarIds: [] };
}

function _findMatchingTasbihForPreset(preset) {
  if (!preset || !state || !Array.isArray(state.tasbihs)) return null;
  var norm = function (s) { return String(s || '').replace(/\s+/g, ' ').trim(); };
  var pAr = norm(preset.ar);
  var pTr = norm(preset.tr).toLowerCase();
  return state.tasbihs.find(function (t) {
    return t && ((pAr && norm(t.arabic) === pAr) || (pTr && norm(t.transcription).toLowerCase() === pTr));
  }) || null;
}

function _buildMyDhikrOnboardingEl(prefs, showFullHeader, compactGridOnly) {
  var wrap = document.createElement('div');
  wrap.className = compactGridOnly ? 'adhkar-drawer-list' : 'my-dhikr-onboarding';
  var selectedSet = new Set((prefs && prefs.selectedTasbihIds) || []);
  var presets = (typeof PRESETS !== 'undefined' && Array.isArray(PRESETS)) ? PRESETS : [];

  var presetsHtml = presets.map(function (p, idx) {
    var existing = _findMatchingTasbihForPreset(p);
    var isSel = !!(existing && selectedSet.has(existing.id));
    return '<button type="button" class="mdo-preset-card' + (isSel ? ' is-selected' : '') + '" data-click="' + escAttr(JSON.stringify([['toggleMyPresetDhikr', idx]])) + '">' +
      '<div class="mdo-preset-top">' +
        '<span class="mdo-preset-tr">' + esc(p.tr || '') + '</span>' +
        '<svg class="ico ico-sm"><use href="' + (isSel ? '#i-star-filled' : '#i-star') + '"/></svg>' +
      '</div>' +
      '<div class="mdo-preset-ar ar-font" dir="rtl" lang="ar">' + esc(p.ar || '') + '</div>' +
      '<div class="mdo-preset-trn">' + esc(p.trn || '') + ' · ' + esc(p.target || 33) + '×</div>' +
    '</button>';
  }).join('');

  if (compactGridOnly) {
    wrap.innerHTML = '<div class="mdo-presets-grid">' + presetsHtml + '</div>';
    return wrap;
  }

  wrap.innerHTML =
    (showFullHeader !== false
      ? '<div class="mdo-head"><div>' +
          '<div class="mdo-title">Выберите зикры для себя</div>' +
          '<div class="mdo-sub">Вы ещё не выбрали личные зикры. Отметьте нужные карточки ниже или откройте готовые азкары по времени — одно нажатие добавляет, повторное убирает.</div>' +
        '</div></div>'
      : '') +
    '<div class="mdo-subhead">Готовые зикры по Сунне</div>' +
    '<div class="mdo-presets-grid">' + presetsHtml + '</div>' +
    '<div class="mdo-subhead">Или перейдите к разделам азкаров</div>' +
    '<div class="mdo-adhkar-cats">' +
      '<button type="button" class="filter-chip" data-click=\'[["setTasbihTab","morning"]]\'>Утренние</button>' +
      '<button type="button" class="filter-chip" data-click=\'[["setTasbihTab","evening"]]\'>Вечерние</button>' +
      '<button type="button" class="filter-chip" data-click=\'[["setTasbihTab","after_salah"]]\'>После намаза</button>' +
      '<button type="button" class="filter-chip" data-click=\'[["setTasbihTab","sleep"]]\'>Перед сном</button>' +
      '<button type="button" class="filter-chip" data-click=\'[["setTasbihTab","hisn_daily"]]\'>Повседневные</button>' +
      '<button type="button" class="filter-chip" data-click=\'[["openForm"]]\'>＋ Свой зикр</button>' +
    '</div>';
  return wrap;
}

function toggleMyTasbih(id) {
  if (!state || typeof IqraPersonalDhikr === 'undefined') return;
  var res = IqraPersonalDhikr.toggleTasbihSelection(state, id);
  save();
  if (typeof showMarkToast === 'function') {
    showMarkToast(res.added ? 'Добавлено в «Мои зикры»' : 'Удалено из «Мои зикры»');
  }
  renderTasbih();
}

function toggleMyPresetDhikr(presetIdx) {
  if (!state || typeof IqraPersonalDhikr === 'undefined') return;
  var presets = (typeof PRESETS !== 'undefined' && Array.isArray(PRESETS)) ? PRESETS : [];
  var p = presets[parseInt(presetIdx, 10)];
  if (!p) return;
  var existing = _findMatchingTasbihForPreset(p);
  var targetId = '';
  if (existing && existing.id) {
    targetId = existing.id;
  } else {
    if (!Array.isArray(state.tasbihs)) state.tasbihs = [];
    targetId = 'preset_' + parseInt(presetIdx, 10) + '_' + Date.now().toString(36);
    state.tasbihs.push({
      id: targetId,
      arabic: p.ar || '',
      transcription: p.tr || '',
      translation: p.trn || '',
      dalil: p.dalil || '',
      target: Math.max(1, parseInt(p.target, 10) || 33),
      current: 0,
      cycles: 0,
      custom: true
    });
  }
  var res = IqraPersonalDhikr.toggleTasbihSelection(state, targetId);
  save();
  if (typeof showMarkToast === 'function') {
    showMarkToast(res.added ? 'Добавлено в «Мои зикры»' : 'Удалено из «Мои зикры»');
  }
  renderTasbih();
}

function toggleMyAdhkarStep(adhkarId) {
  if (!state || typeof IqraPersonalDhikr === 'undefined') return;
  var res = IqraPersonalDhikr.toggleAdhkarSelection(state, adhkarId);
  save();
  if (typeof showMarkToast === 'function') {
    showMarkToast(res.added ? 'Азкар добавлен в «Мои зикры»' : 'Азкар убран из «Мои зикры»');
  }
  if (_activeTasbihTab === 'zikr') renderTasbih();
  else renderInlineAdhkarWorkspace(_activeTasbihTab);
}

function openMyAdhkarStep(catId, adhkarId) {
  _loadHisnInlineData().then(function (data) {
    if (!data || !Array.isArray(data.chapters)) return;
    var hs = _getOrInitHisnState();
    var chap = data.chapters.find(function (c) { return c.id === catId; }) || data.chapters[0];
    if (!chap || !Array.isArray(chap.items)) return;
    var idx = chap.items.findIndex(function (it) { return it.id === adhkarId; });
    hs.cat = chap.id;
    hs.idx = idx >= 0 ? idx : 0;
    save();
    setTasbihTab(chap.id);
  });
}

/* ---------- INLINE ADHKAR TABS WORKSPACE (v527) ---------- */
var _hisnInlineCache = null;
var _hisnInlinePromise = null;
var _activeTasbihTab = 'zikr';

function _getHisnTodayKey() {
  if (typeof todayKey === 'function') return todayKey();
  var d = new Date();
  var p = function (n) { return n < 10 ? '0' + n : String(n); };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function _getOrInitHisnState() {
  var today = _getHisnTodayKey();
  if (!state || !state.settings) return { date: today, cat: 'morning', idx: 0, counts: {} };
  if (typeof IqraRetention !== 'undefined') {
    state.settings.retentionPrefs = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
  }
  var rp = state.settings.retentionPrefs;
  if (!rp) return { date: today, cat: 'morning', idx: 0, counts: {} };
  if (!rp.hisnState || typeof rp.hisnState !== 'object') {
    rp.hisnState = { date: today, cat: 'morning', idx: 0, counts: {} };
  }
  if (rp.hisnState.date !== today) {
    rp.hisnState = { date: today, cat: rp.hisnState.cat || 'morning', idx: 0, counts: {} };
  }
  if (!rp.hisnState.counts || typeof rp.hisnState.counts !== 'object') rp.hisnState.counts = {};
  return rp.hisnState;
}

function _loadHisnInlineData() {
  if (_hisnInlineCache) return Promise.resolve(_hisnInlineCache);
  if (_hisnInlinePromise) return _hisnInlinePromise;
  _hisnInlinePromise = fetch('./data/hisn_adhkar.json')
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (data) { _hisnInlineCache = data; return data; })
    .catch(function () { _hisnInlinePromise = null; return null; });
  return _hisnInlinePromise;
}

function _syncTasbihTabUi() {
  var hs = _getOrInitHisnState();
  var activeTab = _activeTasbihTab || 'zikr';
  document.querySelectorAll('.tasbih-mode-tab').forEach(function (btn) {
    var tabId = btn.dataset.tasbihTab;
    var isAct = tabId === activeTab;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    if (isAct && typeof btn.scrollIntoView === 'function') {
      try { btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (e) {}
    }
    var badgeEl = btn.querySelector('.tmt-progress');
    if (tabId !== 'zikr' && _hisnInlineCache && Array.isArray(_hisnInlineCache.chapters)) {
      var ch = _hisnInlineCache.chapters.find(function (c) { return c.id === tabId; });
      if (ch && Array.isArray(ch.items) && ch.items.length) {
        var doneCnt = ch.items.filter(function (it) { return (hs.counts[it.id] || 0) >= Math.max(1, Number(it.repeat) || 1); }).length;
        if (doneCnt > 0) {
          if (!badgeEl) {
            badgeEl = document.createElement('span');
            badgeEl.className = 'tmt-progress';
            btn.appendChild(badgeEl);
          }
          badgeEl.textContent = doneCnt + '/' + ch.items.length;
        } else if (badgeEl) {
          badgeEl.remove();
        }
      }
    }
  });
  var zikrPanel = document.getElementById('tasbih-panel-zikr');
  var adhkarPanel = document.getElementById('tasbih-panel-adhkar');
  var fab = document.getElementById('tasbih-add-fab');
  var scr = document.getElementById('screen-tasbih');
  var isAdhkar = activeTab !== 'zikr';
  if (zikrPanel) zikrPanel.hidden = isAdhkar;
  if (adhkarPanel) adhkarPanel.hidden = !isAdhkar;
  if (fab) fab.hidden = isAdhkar;
  if (scr) scr.classList.toggle('is-adhkar-active', isAdhkar);
}

function renderInlineAdhkarWorkspace(catId) {
  var panel = document.getElementById('tasbih-panel-adhkar');
  if (!panel) return Promise.resolve(false);
  var hs = _getOrInitHisnState();
  var targetCat = catId || hs.cat || 'morning';
  hs.cat = targetCat;

  if (!_hisnInlineCache) {
    panel.innerHTML = '<div class="adhkar-loading iqra-skeleton" aria-busy="true">Загрузка азкаров…</div>';
  }
  return _loadHisnInlineData().then(function (data) {
    if (!data || !Array.isArray(data.chapters) || !data.chapters.length) {
      panel.innerHTML = '<div class="empty">Не удалось загрузить азкары. Проверьте подключение или обновите страницу.</div>';
      return false;
    }
    var chap = data.chapters.find(function (c) { return c.id === targetCat; }) || data.chapters[0];
    if (!chap || !Array.isArray(chap.items) || !chap.items.length) return false;
    hs.cat = chap.id;
    var idx = Math.max(0, Math.min(chap.items.length - 1, Number(hs.idx) || 0));
    hs.idx = idx;
    var item = chap.items[idx];
    var target = Math.max(1, Number(item.repeat) || 1);
    var done = Math.max(0, Number(hs.counts[item.id] || 0));
    var pct = Math.min(100, Math.round((done / target) * 100));
    var isStepDone = done >= target;

    var doneItems = chap.items.filter(function (it) {
      return (hs.counts[it.id] || 0) >= Math.max(1, Number(it.repeat) || 1);
    }).length;
    var chapPct = Math.round((doneItems / chap.items.length) * 100);
    var showTr = !(state && state.settings && state.settings.readerPrefs && state.settings.readerPrefs.showTranscription === false);

    var stepsHtml = chap.items.map(function (it, i) {
      var rep = Math.max(1, Number(it.repeat) || 1);
      var cnt = Number(hs.counts[it.id] || 0);
      var finished = cnt >= rep;
      var activeCls = i === idx ? ' is-active' : '';
      var doneCls = finished ? ' is-done' : '';
      return '<button type="button" class="adhkar-rail-item' + activeCls + doneCls + '" data-click=\'[["selectAdhkarStep",' + i + ']]\'>' +
        '<span class="ari-num">' + (finished ? '✓' : (i + 1)) + '</span>' +
        '<span class="ari-title">' + esc(it.title) + '</span>' +
        '<span class="ari-meta">' + (finished ? (rep + '/' + rep) : (cnt > 0 ? (cnt + '/' + rep) : (rep + '×'))) + '</span>' +
      '</button>';
    }).join('');

    var chapterResetArmed = _adhkarResetArmCat === chap.id;
    var chapterResetBtnHtml = doneItems > 0 || chap.items.some(function (it) { return Number(hs.counts[it.id] || 0) > 0; })
      ? '<button type="button" class="adhkar-chapter-reset-btn' + (chapterResetArmed ? ' is-armed' : '') + '" data-click=\'[["resetInlineHisnChapter","' + escAttr(chap.id) + '"]]\'>' +
          (chapterResetArmed ? 'Нажмите ещё раз для сброса раздела' : 'Сбросить весь раздел за сегодня') +
        '</button>'
      : '';

    var mobileDrawerHtml =
      '<details class="adhkar-steps-drawer">' +
        '<summary class="adhkar-steps-summary">' +
          '<span>' + esc(chap.title) + ' · Шаг ' + (idx + 1) + ' из ' + chap.items.length + '</span>' +
          '<span class="adhkar-steps-pct">' + doneItems + '/' + chap.items.length + '</span>' +
        '</summary>' +
        '<div class="adhkar-drawer-list">' + stepsHtml + '</div>' +
        (chapterResetBtnHtml ? '<div class="adhkar-drawer-foot">' + chapterResetBtnHtml + '</div>' : '') +
      '</details>';

    var virtueHtml = (item.virtue || item.source)
      ? '<details class="adhkar-meta-details">' +
          '<summary>Достоинство и источник</summary>' +
          '<div class="adhkar-meta-body">' +
            (item.virtue ? '<div class="adhkar-virtue">' + esc(item.virtue) + '</div>' : '') +
            (item.source ? '<div class="adhkar-source">Источник: ' + esc(item.source) + '</div>' : '') +
          '</div>' +
        '</details>'
      : '';

    var sunnahNote = data.sunnahCountingNote
      ? '<div class="adhkar-sunnah-note">' + esc(data.sunnahCountingNote) + '</div>'
      : '';

    var totalSteps = chap.items.length;
    var dotStart = 0;
    var dotEnd = totalSteps;
    if (totalSteps > 12) {
      dotStart = Math.max(0, Math.min(totalSteps - 12, idx - 5));
      dotEnd = dotStart + 12;
    }
    var dotsHtml = '<div class="adhkar-step-dots" aria-hidden="true">';
    for (var di = dotStart; di < dotEnd; di++) {
      var dItem = chap.items[di];
      var dDone = (hs.counts[dItem.id] || 0) >= Math.max(1, Number(dItem.repeat) || 1);
      dotsHtml += '<span class="adhkar-dot' + (di === idx ? ' is-current' : '') + (dDone ? ' is-done' : '') + '"></span>';
    }
    dotsHtml += '</div>';

    var slideCls = _adhkarSlideDir === 'next' ? ' adhkar-slide-next' : (_adhkarSlideDir === 'prev' ? ' adhkar-slide-prev' : '');
    _adhkarSlideDir = '';

    var isItemSaved = (typeof IqraPersonalDhikr !== 'undefined') && IqraPersonalDhikr.isSelectedAdhkar(_getMyDhikrPrefs(), item.id);
    panel.innerHTML =
      '<div class="adhkar-workspace">' +
        '<aside class="adhkar-rail" aria-label="Список азкаров">' +
          '<div class="adhkar-rail-head">' +
            '<div class="adhkar-rail-title">' + esc(chap.title) + '</div>' +
            (chap.subtitle ? '<div class="adhkar-rail-sub">' + esc(chap.subtitle) + '</div>' : '') +
            '<div class="adhkar-rail-prog-row"><span>Выполнено</span><strong>' + doneItems + ' из ' + chap.items.length + '</strong></div>' +
            '<div class="adhkar-progress-track"><div class="adhkar-progress-fill" style="transform:scaleX(' + (chapPct / 100).toFixed(4) + ')"></div></div>' +
          '</div>' +
          '<div class="adhkar-rail-list">' + stepsHtml + '</div>' +
          (chapterResetBtnHtml ? '<div class="adhkar-rail-foot">' + chapterResetBtnHtml + '</div>' : '') +
        '</aside>' +
        '<section class="adhkar-reader" aria-label="Чтение азкара">' +
          mobileDrawerHtml +
          '<div class="adhkar-reader-card' + slideCls + '">' +
            '<div class="adhkar-reader-head">' +
              '<div class="adhkar-step-kicker">Шаг ' + (idx + 1) + ' из ' + chap.items.length + '</div>' +
              '<div class="adhkar-head-badges">' +
                '<button type="button" class="adhkar-fav-btn' + (isItemSaved ? ' is-active' : '') + '" aria-pressed="' + (isItemSaved ? 'true' : 'false') + '" data-click="' + escAttr(JSON.stringify([['toggleMyAdhkarStep', String(item.id)]])) + '">' +
                  '<svg class="ico ico-sm"><use href="' + (isItemSaved ? '#i-star-filled' : '#i-star') + '"/></svg>' +
                  '<span>' + (isItemSaved ? 'В моих' : 'В мои зикры') + '</span>' +
                '</button>' +
                '<span class="hisn-grade-badge">' + esc(item.grade || 'Сахих') + '</span>' +
              '</div>' +
            '</div>' +
            dotsHtml +
            '<h2 class="adhkar-reader-title">' + esc(item.title) + '</h2>' +
            '<div class="adhkar-reader-ar ar-font" dir="rtl" lang="ar">' + esc(item.arabic) + '</div>' +
            (showTr && item.transcription ? '<div class="adhkar-reader-tr">' + esc(item.transcription) + '</div>' : '') +
            '<div class="adhkar-reader-trn">' + esc(item.translation) + '</div>' +
            virtueHtml +
            '<div class="adhkar-action-dock">' +
              '<div class="adhkar-progress-track"><div class="adhkar-progress-fill" style="transform:scaleX(' + (pct / 100).toFixed(4) + ')"></div></div>' +
              '<button type="button" class="adhkar-tap-btn' + (isStepDone ? ' is-done' : '') + '" id="adhkar-tap-btn" data-click=\'[["tapInlineHisnStep"]]\'>' +
                '<span class="atb-label">' + (isStepDone ? 'Выполнено — повторить' : 'Нажать') + '</span>' +
                '<span class="atb-count">' + done + ' / ' + target + '</span>' +
              '</button>' +
              '<div class="adhkar-nav-bar">' +
                '<button type="button" class="btn secondary btn-inline" ' + (idx <= 0 ? 'disabled ' : '') + 'data-click=\'[["prevInlineHisnStep"]]\'>← Назад</button>' +
                (done > 0 ? '<button type="button" class="btn secondary btn-inline adhkar-reset-btn" data-click=\'[["resetInlineHisnStep"]]\'>Сбросить</button>' : '<span class="adhkar-space-hint">Свайп или Пробел</span>') +
                '<button type="button" class="btn secondary btn-inline" ' + (idx >= chap.items.length - 1 ? 'disabled ' : '') + 'data-click=\'[["nextInlineHisnStep"]]\'>Далее →</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          sunnahNote +
        '</section>' +
      '</div>';

    _bindAdhkarSwipe(panel);
    _syncTasbihTabUi();
    return true;
  });
}

function setTasbihTab(tabId) {
  var allowed = ['zikr', 'morning', 'evening', 'after_salah', 'sleep', 'hisn_daily'];
  var nextTab = allowed.indexOf(String(tabId || '')) !== -1 ? String(tabId) : 'zikr';
  _activeTasbihTab = nextTab;
  if (state && state.settings && typeof IqraRetention !== 'undefined') {
    var rp = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
    rp.lastTasbihTab = nextTab;
    if (nextTab !== 'zikr') {
      rp = IqraRetention.recordUserAction(rp, 'adhkar:' + nextTab, new Date());
    }
    state.settings.retentionPrefs = rp;
    save();
  }
  if (nextTab !== 'zikr') {
    var hs = _getOrInitHisnState();
    if (hs.cat !== nextTab) {
      hs.cat = nextTab;
      hs.idx = 0;
    }
    renderInlineAdhkarWorkspace(nextTab);
  } else {
    renderTasbih();
  }
  _syncTasbihTabUi();
  var scroller = document.getElementById('home-list');
  if (scroller) scroller.scrollTop = 0;
}

function openAdhkarTab(catId) {
  var targetCat = ['morning', 'evening', 'after_salah', 'sleep', 'hisn_daily'].indexOf(String(catId || '')) !== -1
    ? String(catId)
    : 'morning';
  if (typeof closeModal === 'function') closeModal();
  if (typeof switchTab === 'function') switchTab('tasbih');
  setTasbihTab(targetCat);
}

var _adhkarSlideDir = '';
var _adhkarSwipeBound = false;

function _bindAdhkarSwipe(panel) {
  if (!panel || _adhkarSwipeBound || typeof panel.addEventListener !== 'function') return;
  _adhkarSwipeBound = true;
  var sx = 0;
  var sy = 0;
  var active = false;
  panel.addEventListener('pointerdown', function (ev) {
    if (!ev || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    var t = ev.target;
    if (!t || !t.closest || !t.closest('.adhkar-reader-card')) return;
    if (t.closest('input, textarea, select, summary')) return;
    sx = ev.clientX;
    sy = ev.clientY;
    active = true;
  }, { passive: true });
  panel.addEventListener('pointerup', function (ev) {
    if (!active || !ev) return;
    active = false;
    var dx = ev.clientX - sx;
    var dy = ev.clientY - sy;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0) nextInlineHisnStep();
      else prevInlineHisnStep();
    }
  }, { passive: true });
  panel.addEventListener('pointercancel', function () { active = false; }, { passive: true });
}

function selectAdhkarStep(i) {
  var hs = _getOrInitHisnState();
  var nextI = Math.max(0, parseInt(i, 10) || 0);
  if (nextI > hs.idx) _adhkarSlideDir = 'next';
  else if (nextI < hs.idx) _adhkarSlideDir = 'prev';
  hs.idx = nextI;
  save();
  renderInlineAdhkarWorkspace(hs.cat);
  var scroller = document.getElementById('home-list');
  if (scroller && window.innerWidth < 900) scroller.scrollTop = 0;
}

function tapInlineHisnStep() {
  if (!_hisnInlineCache || !Array.isArray(_hisnInlineCache.chapters)) return;
  var hs = _getOrInitHisnState();
  var chap = _hisnInlineCache.chapters.find(function (c) { return c.id === hs.cat; }) || _hisnInlineCache.chapters[0];
  if (!chap || !chap.items || !chap.items.length) return;
  var idx = Math.max(0, Math.min(chap.items.length - 1, Number(hs.idx) || 0));
  var item = chap.items[idx];
  var target = Math.max(1, Number(item.repeat) || 1);
  var prev = Number(hs.counts[item.id] || 0);
  var next = prev + 1;
  hs.counts[item.id] = next;
  var completedNow = prev < target && next >= target;
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
    IqraPlatform.safeVibrate(completedNow ? [25, 45, 25] : 15);
  }
  if (typeof addToHistory === 'function') addToHistory('hisn_' + item.id, 1);
  if (completedNow && idx < chap.items.length - 1) {
    _adhkarSlideDir = 'next';
    hs.idx = idx + 1;
    if (typeof showMarkToast === 'function') showMarkToast('Готово! Переход к следующему азкару', 1600);
  }
  save();
  renderInlineAdhkarWorkspace(chap.id);
}

function resetInlineHisnStep() {
  if (!_hisnInlineCache || !Array.isArray(_hisnInlineCache.chapters)) return;
  var hs = _getOrInitHisnState();
  var chap = _hisnInlineCache.chapters.find(function (c) { return c.id === hs.cat; }) || _hisnInlineCache.chapters[0];
  if (!chap || !chap.items) return;
  var item = chap.items[Math.max(0, Math.min(chap.items.length - 1, Number(hs.idx) || 0))];
  if (!item) return;
  hs.counts[item.id] = 0;
  save();
  renderInlineAdhkarWorkspace(chap.id);
}

var _adhkarResetArmCat = '';
var _adhkarResetArmTimer = null;

function resetInlineHisnChapter(catId) {
  if (!_hisnInlineCache || !Array.isArray(_hisnInlineCache.chapters)) return;
  var hs = _getOrInitHisnState();
  var targetCat = catId ? String(catId) : hs.cat;
  var chap = _hisnInlineCache.chapters.find(function (c) { return c.id === targetCat; });
  if (!chap || !chap.items) return;

  if (_adhkarResetArmCat !== targetCat) {
    _adhkarResetArmCat = targetCat;
    if (_adhkarResetArmTimer) clearTimeout(_adhkarResetArmTimer);
    _adhkarResetArmTimer = setTimeout(function () {
      _adhkarResetArmCat = '';
      _adhkarResetArmTimer = null;
      if (_activeTasbihTab !== 'zikr') renderInlineAdhkarWorkspace(hs.cat);
    }, 4000);
    renderInlineAdhkarWorkspace(chap.id);
    return;
  }

  _adhkarResetArmCat = '';
  if (_adhkarResetArmTimer) { clearTimeout(_adhkarResetArmTimer); _adhkarResetArmTimer = null; }
  chap.items.forEach(function (it) {
    if (it && it.id) hs.counts[it.id] = 0;
  });
  hs.idx = 0;
  save();
  if (typeof showMarkToast === 'function') showMarkToast('Раздел «' + chap.title + '» сброшен за сегодня', 1800);
  renderInlineAdhkarWorkspace(chap.id);
}

function prevInlineHisnStep() {
  var hs = _getOrInitHisnState();
  if (hs.idx > 0) {
    _adhkarSlideDir = 'prev';
    hs.idx -= 1;
    save();
    renderInlineAdhkarWorkspace(hs.cat);
  }
}

function nextInlineHisnStep() {
  if (!_hisnInlineCache || !Array.isArray(_hisnInlineCache.chapters)) return;
  var hs = _getOrInitHisnState();
  var chap = _hisnInlineCache.chapters.find(function (c) { return c.id === hs.cat; }) || _hisnInlineCache.chapters[0];
  var maxIdx = (chap && chap.items) ? (chap.items.length - 1) : 0;
  if (hs.idx < maxIdx) {
    _adhkarSlideDir = 'next';
    hs.idx += 1;
    save();
    renderInlineAdhkarWorkspace(hs.cat);
  }
}

function cardPointerDown(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const card = e.currentTarget; 
  dragId = card.dataset.id; 
  dragStartY = e.clientY; 
  dragStartX = e.clientX;
  isMouseDrag = (e.pointerType === 'mouse');
  hasMoved = false;
  
  try { card.setPointerCapture(e.pointerId); } catch(_) {}

  if (isMouseDrag) {
    dragEl = card; 
  } else {
    dragHoldTimer = setTimeout(() => { 
      dragEl = card; 
      card.classList.add('dragging'); 
      if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') IqraPlatform.safeVibrate(15, { ignoreSetting: true });
    }, 450);
  }
}

function cardPointerMove(e) {
  if (!dragEl) {
    if (dragHoldTimer && (Math.abs(e.clientY - dragStartY) > 8 || Math.abs(e.clientX - dragStartX) > 8)) { 
      clearTimeout(dragHoldTimer); 
      dragHoldTimer = null; 
    }
    return;
  }
  
  if (isMouseDrag && !hasMoved) {
    if (Math.abs(e.clientX - dragStartX) > 5 || Math.abs(e.clientY - dragStartY) > 5) {
       hasMoved = true;
       dragEl.classList.add('dragging');
    } else {
       return;
    }
  } else if (!isMouseDrag) {
    hasMoved = true; 
  }

  e.preventDefault();
  const y = e.clientY; 
  const container = document.getElementById('cards-container');
  const cards = [...container.querySelectorAll('.tasbih-card:not(.dragging)')];
  let before = null;
  for (const c of cards) { 
    const r = c.getBoundingClientRect(); 
    if (y < r.top + r.height / 2) { before = c; break; } 
  }
  if (before) container.insertBefore(dragEl, before); else container.appendChild(dragEl);
}

function cardPointerUp(e) {
  if (dragHoldTimer) { clearTimeout(dragHoldTimer); dragHoldTimer = null; }
  
  if (dragEl) {
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch(_) {}
    
    if (hasMoved) {
      dragEl.classList.remove('dragging');
      const ids = [...document.querySelectorAll('#cards-container .tasbih-card')].map(c => c.dataset.id);
      state.tasbihs.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      save(); 
      setTimeout(() => renderTasbih(), 50);
      suppressNextClick = true;
    }
  }
  
  dragEl = null; 
  dragId = null;
  
  setTimeout(() => { suppressNextClick = false; }, 400);
}

function openCounter(id, showOpts) {
  activeId = id;
  const t = getById(id);
  if (!t) return;
  if (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeStorage) IqraPlatform.safeStorage.setItem('iqra_last_tasbih', id);
  else try { localStorage.setItem('iqra_last_tasbih', id); } catch(e) {}
  var safeTrackId = t.custom ? 'custom' : id;
  trackEvent('tasbih/' + safeTrackId, 'Тасбих: ' + safeTrackId);
  document.getElementById('c-ar').textContent = t.arabic;
  document.getElementById('c-tr').textContent = t.transcription;
  document.getElementById('c-trn').textContent = t.translation;
  const targetBtn = document.getElementById('c-target');
  if (targetBtn) {
    targetBtn.textContent = 'из ' + t.target;
    targetBtn.setAttribute('aria-label', 'Цель цикла: ' + t.target + '. Нажмите, чтобы изменить');
  }
  syncCounterVibrateBtn();
  const dalilEl = document.getElementById('c-dalil');
  if (dalilEl) {
    if (t.dalil) {
      var linkifyFn = function (h) {
        var out = h;
        if (typeof IqraTafsirRefs !== 'undefined' && typeof IqraTafsirRefs.linkifySafeHtml === 'function') {
          out = IqraTafsirRefs.linkifySafeHtml(out, { lang: 'ru' });
        }
        if (typeof IqraScholars !== 'undefined' && typeof IqraScholars.linkifyScholars === 'function') {
          out = IqraScholars.linkifyScholars(out);
        }
        return out;
      };
      if (typeof IqraDalil !== 'undefined' && typeof IqraDalil.renderDalilDisclosureHtml === 'function') {
        dalilEl.innerHTML = IqraDalil.renderDalilDisclosureHtml(t.dalil, { linkify: linkifyFn, open: false });
      } else {
        dalilEl.innerHTML = '<details class="dalil-disclosure"><summary class="dalil-summary"><span class="dalil-summary-main"><svg class="ico ico-sm dalil-ico" aria-hidden="true"><use href="#i-lightbulb"/></svg><span class="dalil-title">Далиль (довод из Сунны)</span></span><span class="dalil-summary-meta"><span class="dalil-arrow" aria-hidden="true"></span></span></summary><div class="dalil-body"><div class="dalil-hadith-card"><div class="dalil-hadith-text">' + linkifyFn(escNl(t.dalil)) + '</div></div></div></details>';
      }
    } else {
      dalilEl.innerHTML = '';
    }
  }
  const ecoEl = document.getElementById('counter-ecosystem');
  if (ecoEl) {
    ecoEl.innerHTML = (typeof renderEcosystemSection === 'function')
      ? renderEcosystemSection('tasbih:' + id, { compact: true, title: 'Связи в Умной книге' })
      : '';
  }
  updateCounterUI();
  showScreen('screen-counter', showOpts);
  if (state.settings.wakeLock) requestWakeLock();
}

function syncCounterVibrateBtn() {
  var btn = document.getElementById('c-vibrate-btn');
  var lbl = document.getElementById('c-vibrate-label');
  var on = !(state && state.settings && state.settings.vibrate === false);
  if (btn) {
    btn.classList.toggle('is-off', !on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? 'Виброотклик включён' : 'Виброотклик выключен');
  }
  if (lbl) lbl.textContent = on ? 'Вибро вкл' : 'Вибро выкл';
}

function _tasbihVibrate(pat) {
  if (!state || !state.settings || state.settings.vibrate === false) return false;
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
    return IqraPlatform.safeVibrate(pat);
  }
  return false;
}

if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.setVisualPulseHandler === 'function') {
  IqraPlatform.setVisualPulseHandler(function () {
    if (typeof document === 'undefined') return;
    var numEl = document.getElementById('c-num');
    if (numEl && numEl.offsetParent !== null) {
      numEl.classList.remove('pulse');
      void numEl.offsetWidth;
      numEl.classList.add('pulse');
    }
  });
}

function toggleCounterVibrate() {
  if (!state || !state.settings) return;
  state.settings.vibrate = !(state.settings.vibrate !== false);
  var optVib = document.getElementById('opt-vibrate');
  if (optVib) optVib.checked = !!state.settings.vibrate;
  if (typeof saveNow === 'function') saveNow(); else save();
  syncCounterVibrateBtn();
  var status = (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.getHapticsStatus === 'function')
    ? IqraPlatform.getHapticsStatus()
    : { supported: false, iosWebLimitation: false };
  if (state.settings.vibrate) {
    _tasbihVibrate(20);
  }
  if (typeof showMarkToast === 'function') {
    if (state.settings.vibrate && !status.supported) {
      showMarkToast('Вибрация недоступна в этом браузере — активен визуальный отклик', 3000);
    } else if (state.settings.vibrate && status.iosSwitchCapable) {
      showMarkToast('Виброотклик (Taptic) включён', 2200);
    } else {
      showMarkToast(state.settings.vibrate ? 'Виброотклик включён' : 'Виброотклик выключен');
    }
  }
}

function applyCounterTarget(val) {
  var t = activeId ? getById(activeId) : null;
  if (!t) return;
  var maxTarget = (typeof LIMITS !== 'undefined' && LIMITS.targetMax) ? LIMITS.targetMax : 99999;
  var nextTarget = Math.max(1, Math.min(maxTarget, parseInt(val, 10) || 33));
  t.target = nextTarget;
  if (t.current >= t.target) t.current = 0;
  save();
  var targetBtn = document.getElementById('c-target');
  if (targetBtn) {
    targetBtn.textContent = 'из ' + t.target;
    targetBtn.setAttribute('aria-label', 'Цель цикла: ' + t.target + '. Нажмите, чтобы изменить');
  }
  updateCounterUI();
  if (typeof closeModal === 'function') closeModal();
  if (typeof showMarkToast === 'function') showMarkToast('Цель цикла: ' + t.target);
}

function applyCustomCounterTarget() {
  var inp = document.getElementById('c-custom-target');
  if (inp) applyCounterTarget(inp.value);
}

function openCounterTargetSheet() {
  if (typeof showModal !== 'function' || !activeId) return;
  var t = getById(activeId);
  if (!t) return;
  var presets = [33, 99, 100, 1000];
  var maxTarget = (typeof LIMITS !== 'undefined' && LIMITS.targetMax) ? LIMITS.targetMax : 99999;
  var presetsHtml = presets.map(function (n) {
    var activeCls = (Number(t.target) === n) ? ' active' : '';
    return '<button type="button" class="counter-preset-btn' + activeCls + '" data-click=\'[["applyCounterTarget",' + n + ']]\'>' + n + '</button>';
  }).join('');
  showModal(
    '<div class="modal-head">' +
      '<div>' +
        '<div class="modal-kicker">Тасбих · Настройка цикла</div>' +
        '<div class="modal-title">Цель цикла счётчика</div>' +
      '</div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="modal-body-pad">' +
      '<div class="counter-target-presets" role="group" aria-label="Готовые значения цели">' + presetsHtml + '</div>' +
      '<label for="c-custom-target" class="modal-sub" style="display:block;margin-bottom:8px;">Или введите своё число (до ' + maxTarget + '):</label>' +
      '<div class="counter-custom-row">' +
        '<input id="c-custom-target" type="number" min="1" max="' + maxTarget + '" inputmode="numeric" value="' + escAttr(t.target) + '" data-enter=\'[["applyCounterTarget",{"$":"value"}]]\'>' +
        '<button type="button" class="btn" data-click=\'[["applyCustomCounterTarget"]]\'>Сохранить</button>' +
      '</div>' +
    '</div>',
    { variant: 'sheet' }
  );
}

function updateCounterUI() {
  const t=getById(activeId); if (!t) return;
  const numEl=document.getElementById('c-num');
  numEl.textContent=t.current;
  const done=t.current>=t.target;
  numEl.classList.toggle('done', done);
  document.getElementById('c-cycles').textContent='Циклов: '+t.cycles;
  const R=44, C=2*Math.PI*R;
  const _tg=Math.max(1, Number(t.target)||0);
  const p=Math.min(1, Math.max(0, (Number(t.current)||0)/_tg));
  /* SVG ring — stroke-dashoffset (не layout, D-06 разрешает) */
  document.getElementById('c-ring').setAttribute('stroke-dashoffset', C*(1-p));
  /* D-06: top-progress-bar via transform: scaleX */
  var tp = document.getElementById('top-progress-bar');
  if (tp) tp.style.transform = 'scaleX(' + p + ')';
}

function tap(e) {
  const t=getById(activeId); if (!t) return;
  let completed = false;
  if (t.current >= t.target) {
    t.cycles += 1;
    t.current = 1;
  } else {
    t.current += 1;
    if (t.current >= t.target) completed = true;
  }
  const _k = todayKey();
  const prevTotal = (state.history[_k] && state.history[_k].total) || 0;
  const nextTotalEst = prevTotal + 1;
  const goal = state.settings.dailyGoal || 0;
  const hitDailyGoal = !!(state.settings.goalNotify && goal > 0 && prevTotal < goal && nextTotalEst >= goal);
  // Call Vibration API synchronously inside the active user gesture before layout/localStorage writes
  if (hitDailyGoal) {
    _tasbihVibrate([45,65,45]);
  } else if (completed) {
    _tasbihVibrate([35,50,35]);
  } else {
    _tasbihVibrate(20);
  }
  const area=document.getElementById('counter-area');
  if (area) {
    const rect=area.getBoundingClientRect();
    const rx = (e && typeof e.clientX === 'number') ? (e.clientX - rect.left) : (rect.width / 2);
    const ry = (e && typeof e.clientY === 'number') ? (e.clientY - rect.top) : (rect.height / 2);
    const r=document.createElement('div'); r.className='ripple'; r.style.left=rx+'px'; r.style.top=ry+'px'; area.appendChild(r); setTimeout(()=>r.remove(),600);
  }
  addToHistory(t.id, 1); updateCounterUI(); save();
  const newTotal = (state.history[_k] && state.history[_k].total) || nextTotalEst;
  if (hitDailyGoal) {
    showMarkToast('Дневная цель достигнута — ' + newTotal);
  }
  const numEl=document.getElementById('c-num');
  if (numEl) { numEl.classList.remove('pulse'); void numEl.offsetWidth; numEl.classList.add('pulse'); }
  if (completed) { trackEvent('complete/' + t.id, 'Цель достигнута: ' + t.id); if (state.settings.autoNext) setTimeout(showNextToast, 800); }
}
function showNextToast() { const idx=state.tasbihs.findIndex(x=>x.id===activeId); const next=state.tasbihs[idx+1]; if (!next) return; const toast=document.getElementById('next-toast'); document.getElementById('nt-name').textContent=next.transcription||next.translation||'—'; document.getElementById('nt-ar').textContent=next.arabic||''; toast.classList.add('show'); clearTimeout(nextToastTimer); nextToastTimer=setTimeout(()=>toast.classList.remove('show'),5000); }
function goNext() { const idx=state.tasbihs.findIndex(x=>x.id===activeId); const next=state.tasbihs[idx+1]; document.getElementById('next-toast').classList.remove('show'); if (next) openCounter(next.id); }
function shareCurrent(e) { if (e) e.stopPropagation(); if (activeId) shareItem('tasbih', activeId); }
function copyCurrent(e) { if (e) e.stopPropagation(); if (activeId && typeof copyLibraryItem === 'function') copyLibraryItem('tasbih', activeId); }

var _lastTasbihReset = null;
function resetCurrent(e) {
  if (e) e.stopPropagation();
  if (!activeId) return;
  const t = getById(activeId);
  if (!t) return;
  const prev = Number(t.current) || 0;
  if (prev === 0) {
    if (typeof showMarkToast === 'function') showMarkToast('Счёт уже равен 0');
    return;
  }
  _lastTasbihReset = { id: t.id, current: prev };
  t.current = 0;
  save();
  updateCounterUI();
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') {
    IqraPlatform.haptic('warning');
  }
  if (typeof showMarkToast === 'function') {
    showMarkToast('Счёт сброшен (было ' + prev + ')', {
      duration: 5000,
      actionLabel: 'Отменить',
      onAction: function () {
        if (!_lastTasbihReset) return;
        var item = getById(_lastTasbihReset.id);
        if (item) {
          item.current = _lastTasbihReset.current;
          save();
          if (activeId === item.id) updateCounterUI();
          if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') {
            IqraPlatform.haptic('success');
          }
        }
        _lastTasbihReset = null;
      }
    });
  }
}

function editCurrent(e) { if (e) e.stopPropagation(); if (activeId) openForm(activeId); }

function renderPresets() { document.getElementById('presets').innerHTML = PRESETS.map((p,i)=>`<button type="button" class="preset-chip" data-click='[["applyPreset",${i}]]'>${esc((p.tr||'').slice(0,30))}</button>`).join(''); }
function applyPreset(i) { const p=PRESETS[i]; document.getElementById('f-ar').value=p.ar; document.getElementById('f-tr').value=p.tr; document.getElementById('f-trn').value=p.trn; document.getElementById('f-target').value=p.target; updatePreview(); }
function updatePreview() { document.getElementById('pv-ar').textContent=document.getElementById('f-ar').value; document.getElementById('pv-tr').textContent=document.getElementById('f-tr').value; document.getElementById('pv-trn').textContent=document.getElementById('f-trn').value; state.draft={ar:document.getElementById('f-ar').value.slice(0,LIMITS.textLen),tr:document.getElementById('f-tr').value.slice(0,LIMITS.textLen),trn:document.getElementById('f-trn').value.slice(0,LIMITS.textLen),target:document.getElementById('f-target').value}; save(); }
function openForm(id) { editingId=id||null; const t=id?getById(id):null; document.getElementById('form-title').textContent=id?'Редактировать':'Новый Тасбих'; let ar='',tr='',trn='',target=33; if (t) { ar=t.arabic; tr=t.transcription; trn=t.translation; target=t.target; } else if (state.draft) { ar=state.draft.ar||''; tr=state.draft.tr||''; trn=state.draft.trn||''; target=state.draft.target||33; } document.getElementById('f-ar').value=ar; document.getElementById('f-tr').value=tr; document.getElementById('f-trn').value=trn; document.getElementById('f-target').value=target; document.querySelectorAll('.target-preset-chip').forEach(function (b) { b.classList.toggle('active', parseInt(b.dataset.targetPreset, 10) === parseInt(target, 10)); }); document.getElementById('btn-delete').style.display=id?'block':'none'; updatePreview(); showScreen('screen-form'); }
function cancelForm() { if (activeId) showScreen('screen-counter'); else { renderTasbih(); showScreen('screen-tasbih'); } }
function stepTarget(d){ const el=document.getElementById('f-target'); el.value=Math.max(1,(parseInt(el.value)||1)+d); updatePreview(); }
function setTargetPreset(n) {
  const el = document.getElementById('f-target');
  const val = Math.max(1, parseInt(n, 10) || 33);
  if (el) { el.value = val; updatePreview(); }
  document.querySelectorAll('.target-preset-chip').forEach(function (b) {
    b.classList.toggle('active', parseInt(b.dataset.targetPreset, 10) === val);
  });
}
function saveForm() { const arabic=document.getElementById('f-ar').value.trim().slice(0,LIMITS.textLen); const transcription=document.getElementById('f-tr').value.trim().slice(0,LIMITS.textLen); const translation=document.getElementById('f-trn').value.trim().slice(0,LIMITS.textLen); const target=Math.max(1,Math.min(LIMITS.targetMax,parseInt(document.getElementById('f-target').value)||33)); if (!arabic && !transcription && !translation) { showMarkToast('Заполните хотя бы одно поле', 3200); return; } if (editingId) { const t=getById(editingId); t.arabic=arabic; t.transcription=transcription; t.translation=translation; t.target=target; if (t.current>target) { t.current=0; t.cycles=0; } } else {
    if (state.tasbihs.length >= LIMITS.tasbihs) { showMarkToast('Максимум ' + LIMITS.tasbihs + ' тасбихов. Удалите старые.', 3200); return; }
    const newId = 'u' + Date.now();
    state.tasbihs.push({id:newId,arabic,transcription,translation,target,current:0,cycles:0,custom:true});
    if (typeof IqraPersonalDhikr !== 'undefined') IqraPersonalDhikr.toggleTasbihSelection(state, newId);
  } state.draft=null; save(); if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') IqraPlatform.safeVibrate(15); showMarkToast('Сохранено'); if (activeId) openCounter(activeId); else { renderTasbih(); showScreen('screen-tasbih'); } }
async function deleteCurrent() {   if (!editingId) return;   if (!await confirmAsync('Удалить тасбих?', 'Запись и текущий счёт этого зикра будут удалены.', 'Удалить', 'Оставить')) return;   state.tasbihs = state.tasbihs.filter(t => t.id !== editingId);   save(); activeId = null; editingId = null; renderTasbih(); showScreen('screen-tasbih'); }

(function _bindTasbihSpaceShortcut() {
  if (typeof document === 'undefined' || !document.addEventListener) return;
  document.addEventListener('keydown', function (e) {
    if (e.code !== 'Space' && e.key !== ' ') return;
    var modalBg = document.getElementById('modal-bg');
    var searchOv = document.getElementById('search-overlay');
    if ((modalBg && modalBg.classList.contains('active')) || (searchOv && searchOv.classList.contains('active'))) return;
    var target = e.target;
    if (target) {
      var tag = target.tagName;
      if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'SUMMARY' || tag === 'DETAILS') return;
      if (target.closest && target.closest('button, a, summary, details, [data-click="@stop"]')) return;
    }
    var tasbihScr = document.getElementById('screen-tasbih');
    if (tasbihScr && tasbihScr.classList.contains('active') && _activeTasbihTab !== 'zikr') {
      e.preventDefault();
      tapInlineHisnStep();
      return;
    }
    var scr = document.getElementById('screen-counter');
    if (!scr || !scr.classList.contains('active')) return;
    var area = document.getElementById('counter-area');
    if (!area || !activeId) return;
    e.preventDefault();
    var rect = area.getBoundingClientRect();
    tap({ clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 });
  });
})();

window.copyCurrent = copyCurrent;
window.setTargetPreset = setTargetPreset;
window.openCounterTargetSheet = openCounterTargetSheet;
window.applyCounterTarget = applyCounterTarget;
window.toggleCounterVibrate = toggleCounterVibrate;
window.syncCounterVibrateBtn = syncCounterVibrateBtn;
window.setTasbihTab = setTasbihTab;
window.openAdhkarTab = openAdhkarTab;
window.selectAdhkarStep = selectAdhkarStep;
window.tapInlineHisnStep = tapInlineHisnStep;
window.resetInlineHisnStep = resetInlineHisnStep;
window.resetInlineHisnChapter = resetInlineHisnChapter;
window.prevInlineHisnStep = prevInlineHisnStep;
window.nextInlineHisnStep = nextInlineHisnStep;
window.toggleMyTasbih = toggleMyTasbih;
window.toggleMyPresetDhikr = toggleMyPresetDhikr;
window.toggleMyAdhkarStep = toggleMyAdhkarStep;
window.openMyAdhkarStep = openMyAdhkarStep;
