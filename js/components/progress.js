"use strict";

/* ============================================================
   PROGRESS.JS — Раздел «Прогресс»: обзор, календарь, заучено,
                избранное + закладки
   Проект «Икра» · v387 (Этап 3.5)
   D-06: goal-бар через scaleX, bar-chart через scaleY.
   ============================================================ */

const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const DOW = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];

function setProgTab(t) { progTab = t; document.querySelectorAll('.prog-tabs button').forEach(b=>b.classList.toggle('active', b.dataset.pt===t)); renderProgress(); }

function renderProgress() { if (progTab === 'overview') renderProgressOverview(); else if (progTab === 'calendar') renderProgressCalendar(); else if (progTab === 'learned') renderProgressLearned(); else if (progTab === 'favorites') renderProgressFavorites(); }

function setProgFilter(v) {
  var inp = document.getElementById('prog-search-input');
  var pos = inp ? (inp.selectionStart || 0) : 0;
  _progFilter = (v || '').toLowerCase().trim();
  renderProgress();
  var newInp = document.getElementById('prog-search-input');
  if (newInp && typeof newInp.focus === 'function') { newInp.focus(); try { newInp.setSelectionRange(pos, pos); } catch(e){} }
}
var _progNotesOnly = false;

function toggleProgNotesOnly() {
  _progNotesOnly = !_progNotesOnly;
  renderProgress();
}
window.toggleProgNotesOnly = toggleProgNotesOnly;

function _progMatch(title, extra) {
  if (!_progFilter) return true;
  var hay = (String(title || '') + ' ' + String(extra || '')).toLowerCase();
  if (typeof IqraGraph !== 'undefined' && typeof IqraGraph.normalizeSearchText === 'function') {
    return IqraGraph.normalizeSearchText(hay).indexOf(IqraGraph.normalizeSearchText(_progFilter)) >= 0;
  }
  return hay.indexOf(_progFilter) >= 0;
}

function clearProgFilter() {
  _progFilter = '';
  _progNotesOnly = false;
  renderProgress();
  var newInp = document.getElementById('prog-search-input');
  if (newInp && typeof newInp.focus === 'function') newInp.focus();
}
window.clearProgFilter = clearProgFilter;

function _collectTadabburEntries() {
  var out = [];
  var raw = (state && state.settings && state.settings.tadabburNotes && typeof state.settings.tadabburNotes === 'object')
    ? state.settings.tadabburNotes
    : ((state && state.tadabburNotes && typeof state.tadabburNotes === 'object') ? state.tadabburNotes : {});
  Object.keys(raw).forEach(function (k) {
    var val = raw[k];
    var text = (typeof val === 'string') ? val.trim() : ((val && typeof val.text === 'string') ? val.text.trim() : '');
    if (!text) return;
    var parts = String(k).split(':');
    var qId = parts[0] || '';
    var aIdx = parseInt(parts[1], 10);
    if (!isFinite(aIdx) || aIdx < 0) aIdx = 0;
    var qItem = (typeof getQuranById === 'function') ? getQuranById(qId) : null;
    if (!qItem && /^\d+$/.test(qId) && typeof getQuranById === 'function') {
      qId = 'q' + qId;
      qItem = getQuranById(qId);
    }
    var title = qItem ? (qItem.title + ' · аят ' + (aIdx + 1)) : ('Заметка · ' + k);
    out.push({
      key: k,
      quranId: qId,
      ayahIdx: aIdx,
      title: title,
      text: text,
      ts: (val && typeof val.ts === 'number') ? val.ts : 0
    });
  });
  out.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
  return out;
}

function _buildNotesExportText(format) {
  var isMd = format !== 'txt';
  var lines = [];
  var today = (typeof todayKey === 'function') ? todayKey() : new Date().toISOString().slice(0, 10);
  lines.push(isMd ? '# Икра — Закладки и личные заметки' : 'Икра — Закладки и личные заметки');
  lines.push((isMd ? '_Экспорт от ' : 'Экспорт от ') + today + (isMd ? '_' : ''));
  lines.push('');

  var notes = _collectTadabburEntries();
  if (notes.length) {
    lines.push(isMd ? '## Личные заметки (тадаббур)' : '=== ЛИЧНЫЕ ЗАМЕТКИ (ТАДАББУР) ===');
    lines.push('');
    notes.forEach(function (n) {
      lines.push(isMd ? ('### ' + n.title) : n.title);
      lines.push(n.text);
      lines.push('');
    });
  }

  var bms = (state && Array.isArray(state.bookmarks)) ? state.bookmarks.slice().reverse() : [];
  if (bms.length) {
    lines.push(isMd ? '## Закладки' : '=== ЗАКЛАДКИ ===');
    lines.push('');
    bms.forEach(function (b) {
      var dStr = b.ts ? new Date(b.ts).toLocaleDateString('ru-RU') : '';
      lines.push((isMd ? '- **' : '• ') + (b.label || 'Закладка') + (isMd ? '**' : '') + (dStr ? (' (' + dStr + ')') : ''));
    });
    lines.push('');
  }

  var favTitles = [];
  if (state) {
    (state.quran || []).filter(function (q) { return isFavorite(q.id); }).forEach(function (q) { favTitles.push(q.title); });
    (state.duas || []).filter(function (d) { return isFavorite(d.id); }).forEach(function (d) { favTitles.push('Дуа: ' + d.title); });
    (state.hadiths || []).filter(function (h) { return isFavorite(h.id); }).forEach(function (h) { favTitles.push('Хадис: ' + h.title); });
  }
  if (favTitles.length) {
    lines.push(isMd ? '## Избранное' : '=== ИЗБРАННОЕ ===');
    lines.push('');
    favTitles.forEach(function (t) {
      lines.push((isMd ? '- ' : '• ') + t);
    });
    lines.push('');
  }
  return lines.join('\n');
}

function exportNotesDocument(format) {
  var fmt = format === 'txt' ? 'txt' : 'md';
  var notes = _collectTadabburEntries();
  var bms = (state && Array.isArray(state.bookmarks)) ? state.bookmarks : [];
  var hasFav = state && ((state.quran || []).some(function (q) { return isFavorite(q.id); }) || (state.duas || []).some(function (d) { return isFavorite(d.id); }) || (state.hadiths || []).some(function (h) { return isFavorite(h.id); }));
  if (!notes.length && !bms.length && !hasFav) {
    if (typeof showMarkToast === 'function') showMarkToast('Пока нечего экспортировать');
    return false;
  }
  var content = _buildNotesExportText(fmt);
  var mime = fmt === 'md' ? 'text/markdown;charset=utf-8;' : 'text/plain;charset=utf-8;';
  var blob = new Blob([content], { type: mime });
  var a = document.createElement('a');
  var today = (typeof todayKey === 'function') ? todayKey() : 'export';
  a.href = URL.createObjectURL(blob);
  a.download = 'iqra-notes-' + today + '.' + fmt;
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') IqraPlatform.haptic('success');
  if (typeof showMarkToast === 'function') showMarkToast('Файл заметок сохранён (.' + fmt + ')');
  return true;
}
window.exportNotesDocument = exportNotesDocument;

function _progSearchHtml(showFavTools) {
  var extra = '';
  if (showFavTools) {
    extra = '<div class="prog-fav-toolbar">' +
      '<button type="button" class="filter-chip' + (_progNotesOnly ? ' active' : '') + '" id="prog-notes-only-chip" aria-pressed="' + (_progNotesOnly ? 'true' : 'false') + '" data-click=\'[["toggleProgNotesOnly"]]\'>Только с заметками</button>' +
      '<div class="prog-export-btns">' +
        '<button type="button" class="btn secondary btn-inline prog-export-btn" data-click=\'[["exportNotesDocument","md"]]\'>Экспорт .md</button>' +
        '<button type="button" class="btn secondary btn-inline prog-export-btn" data-click=\'[["exportNotesDocument","txt"]]\'>.txt</button>' +
      '</div>' +
    '</div>';
  }
  return '<div class="prog-search-row"><div class="search-wrap"><input type="text" id="prog-search-input" placeholder="Поиск по закладкам, заметкам и избранному…" value="' + escAttr(_progFilter) + '" data-input=\'[["setProgFilter",{"$":"value"}]]\'></div>' + extra + '</div>';
}

function renderProgressFavorites() {
  const body = document.getElementById('prog-body');
  const notes = _collectTadabburEntries().filter(n => _progMatch(n.title, n.text));
  const noteKeys = {};
  notes.forEach(n => { noteKeys[n.quranId + ':' + n.ayahIdx] = true; });
  const rawBms = Array.isArray(state.bookmarks) ? state.bookmarks.slice().reverse() : [];
  const bms = rawBms.filter(b => {
    const hasNote = !!noteKeys[b.quranId + ':' + b.ayahIdx];
    if (_progNotesOnly && !hasNote) return false;
    return _progMatch(b.label, hasNote ? 'заметка' : '');
  });
  const favQ = _progNotesOnly ? [] : state.quran.filter(q => isFavorite(q.id) && _progMatch(q.title, q.subtitle));
  const favD = _progNotesOnly ? [] : state.duas.filter(d => isFavorite(d.id) && _progMatch(d.title, d.subtitle));
  const favH = _progNotesOnly ? [] : state.hadiths.filter(h => isFavorite(h.id) && _progMatch(h.title, h.subtitle));

  let html = _progSearchHtml(true);
  if (notes.length) {
    html += '<div class="settings-group"><div class="progress-section-title">Личные заметки (тадаббур)</div>';
    notes.forEach(n => {
      const clickPayload = n.quranId ? JSON.stringify([['openRead', String(n.quranId), n.ayahIdx]]) : '';
      const snippet = n.text.length > 140 ? (n.text.slice(0, 140).trim() + '…') : n.text;
      html += '<button type="button" class="learned-item learned-item-fullbtn prog-note-item"' + (clickPayload ? (' data-click="' + escAttr(clickPayload) + '"') : '') + '>' +
        '<div><div class="li-title">' + esc(n.title) + '</div><div class="li-sub">' + esc(snippet) + '</div></div>' +
        '<div class="li-check"><svg class="ico ico-sm"><use href="#i-edit"/></svg></div></button>';
    });
    html += '</div>';
  }
  if (bms.length) {
    html += '<div class="settings-group"><div class="progress-section-title">Закладки</div>';
    bms.forEach(b => {
      html += '<div class="learned-item mark-item"><button type="button" class="learned-item-btn" data-click="' + escAttr(JSON.stringify([['openBookmark', String(b.id)]])) + '"><div class="li-title">' + esc(b.label) + '</div><div class="li-sub">' + new Date(b.ts).toLocaleDateString('ru-RU') + '</div></button><button type="button" class="mi-del" data-click="' + escAttr(JSON.stringify([['removeBookmark', String(b.id)]])) + '" aria-label="Удалить закладку: ' + escAttr(b.label) + '"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>';
    });
    html += '</div>';
  }
  if (favQ.length) { html += `<div class="settings-group"><div class="progress-section-title">Суры и аяты</div>`; favQ.forEach(q => { html += `<button type="button" class="learned-item learned-item-fullbtn" data-click="${escAttr(JSON.stringify([['openQuran', String(q.id)]]))}"><div><div class="li-title">${esc(q.title)}</div><div class="li-sub">${esc(q.subtitle||'')}</div></div><div class="li-check"><svg class="ico ico-sm"><use href="#i-star-filled"/></svg></div></button>`; }); html += `</div>`; }
  if (favD.length) { html += `<div class="settings-group"><div class="progress-section-title">Дуа</div>`; favD.forEach(d => { html += `<button type="button" class="learned-item learned-item-fullbtn" data-click="${escAttr(JSON.stringify([['openDua', String(d.id)]]))}"><div><div class="li-title">${esc(d.title)}</div><div class="li-sub">${esc(d.subtitle||'')}</div></div><div class="li-check"><svg class="ico ico-sm"><use href="#i-star-filled"/></svg></div></button>`; }); html += `</div>`; }
  if (favH.length) { html += `<div class="settings-group"><div class="progress-section-title">Хадисы</div>`; favH.forEach(h => { html += `<button type="button" class="learned-item learned-item-fullbtn" data-click="${escAttr(JSON.stringify([['openHadith', String(h.id)]]))}"><div><div class="li-title">${esc(h.title)}</div><div class="li-sub">${esc(h.subtitle||'')}</div></div><div class="li-check"><svg class="ico ico-sm"><use href="#i-star-filled"/></svg></div></button>`; }); html += `</div>`; }
  if (!notes.length && !bms.length && !favQ.length && !favD.length && !favH.length) {
    html += (_progFilter || _progNotesOnly)
      ? '<div class="empty">По выбранному фильтру ничего не найдено<div class="spacer-sm"></div><button type="button" class="btn secondary btn-inline" data-click=\'[["clearProgFilter"]]\'>Сбросить фильтр</button></div>'
      : '<div class="empty">Пока пусто.<br>Нажимайте на звезду на карточках и добавляйте закладки или заметки в режиме чтения.</div>';
  }
  body.innerHTML = html;
}

function _getNightProgressSummary() {
  const total = (typeof NIGHT_ORDER !== 'undefined' && Array.isArray(NIGHT_ORDER)) ? NIGHT_ORDER.length : 0;
  const today = (typeof todayKey === 'function') ? todayKey() : '';
  const cl = (state && state.settings && state.settings.nightChecklist && state.settings.nightChecklist.date === today && Array.isArray(state.settings.nightChecklist.done))
    ? state.settings.nightChecklist.done
    : [];
  const validDone = cl.filter(idx => typeof idx === 'number' && idx >= 0 && idx < total);
  return { done: validDone.length, total: total };
}

function renderProgressOverview() {
  const body = document.getElementById('prog-body');
  let totalAll = 0, daysWithDhikr = 0, bestDay = 0, bestDayKey = '';
  for (const k in state.history) { const t = state.history[k].total; totalAll += t; if (t > 0) daysWithDhikr++; if (t > bestDay) { bestDay = t; bestDayKey = k; } }
  const avg = daysWithDhikr > 0 ? Math.round(totalAll / daysWithDhikr) : 0;
  const today = state.history[todayKey()]; const todayTotal = today ? today.total : 0;
  const goal = state.settings.dailyGoal;
  const goalPct = goal > 0 ? Math.min(100, Math.round((todayTotal/goal)*100)) : 0;
  const learnedQuran = state.quran.filter(q => q.learned).length; const totalQuran = state.quran.length;
  const learnedDuas = state.duas.filter(d => d.learned).length; const totalDuas = state.duas.length;
  const learnedHadiths = state.hadiths.filter(h => h.learned).length; const totalHadiths = state.hadiths.length;
  const nightSum = _getNightProgressSummary();
  const bookmarksCount = Array.isArray(state.bookmarks) ? state.bookmarks.length : 0;

  body.innerHTML = `
    <div class="stat-card prog-today-card">
      <div class="sc-label">Сегодня</div>
      <div class="prog-today-row">
        <div class="sc-value prog-today-val">${todayTotal}</div>
        <div class="prog-today-goal">/ ${goal} · ${goalPct}%</div>
      </div>
      <div class="prog-goal-track"><div class="prog-goal-fill" style="transform: scaleX(${(goalPct / 100).toFixed(4)})"></div></div>
    </div>
    <div class="stat-grid">
      <div class="stat-card"><div class="sc-label">Всего зикра</div><div class="sc-value">${totalAll}</div><div class="sc-sub">за всё время</div></div>
      <div class="stat-card"><div class="sc-label">Дней с практикой</div><div class="sc-value">${daysWithDhikr}</div><div class="sc-sub">за всё время</div></div>
      <div class="stat-card"><div class="sc-label">Среднее в день</div><div class="sc-value">${avg}</div><div class="sc-sub">за активный день</div></div>
      <div class="stat-card"><div class="sc-label">Лучший день</div><div class="sc-value">${bestDay}</div><div class="sc-sub">${bestDayKey ? formatDateShort(bestDayKey) : '—'}</div></div>
      <button type="button" class="stat-card stat-card-btn" data-click='[["switchTab","night"]]'><div class="sc-label">Ночное чтение</div><div class="sc-value">${nightSum.done} / ${nightSum.total}</div><div class="sc-sub">чеклист сегодня</div></button>
      <button type="button" class="stat-card stat-card-btn" data-click='[["setProgTab","favorites"]]'><div class="sc-label">Закладки</div><div class="sc-value">${bookmarksCount}</div><div class="sc-sub">сохранено при чтении</div></button>
    </div>
    <div class="settings-group">
      <div class="progress-section-title">Заучивание</div>
      <button type="button" class="learned-item learned-item-fullbtn" data-click='[["setProgTab","learned"]]'><div><div class="li-title">Суры и аяты</div><div class="li-sub">${learnedQuran} из ${totalQuran} выучено</div></div><div class="prog-pct-badge">${totalQuran > 0 ? Math.round((learnedQuran/totalQuran)*100) : 0}%</div></button>
      <button type="button" class="learned-item learned-item-fullbtn" data-click='[["setProgTab","learned"]]'><div><div class="li-title">Дуа</div><div class="li-sub">${learnedDuas} из ${totalDuas} выучено</div></div><div class="prog-pct-badge">${totalDuas > 0 ? Math.round((learnedDuas/totalDuas)*100) : 0}%</div></button>
      <button type="button" class="learned-item learned-item-fullbtn" data-click='[["setProgTab","learned"]]'><div><div class="li-title">Хадисы</div><div class="li-sub">${learnedHadiths} из ${totalHadiths} изучено</div></div><div class="prog-pct-badge">${totalHadiths > 0 ? Math.round((learnedHadiths/totalHadiths)*100) : 0}%</div></button>
    </div>
  `;
}

function renderProgressCalendar() {
  const body = document.getElementById('prog-body');
  const y = calDate.getFullYear(), m = calDate.getMonth();
  const firstDay = new Date(y, m, 1);
  let startDow = firstDay.getDay()-1; if (startDow<0) startDow=6;
  const daysInMonth = new Date(y, m+1, 0).getDate();
  const todayK = todayKey();
  let html = '';
  DOW.forEach(d=>html += `<div class="cal-dow">${d}</div>`);
  for (let i=0;i<startDow;i++) html += `<div class="cal-day empty"></div>`;
  let monthTotal=0, monthDays=0, best=0;
  const daily = [];
  for (let d=1; d<=daysInMonth; d++) {
    const key = y+'-'+pad(m+1)+'-'+pad(d);
    const entry = state.history[key];
    const count = entry ? entry.total : 0;
    daily.push(count);
    if (count>0) { monthTotal+=count; monthDays++; if (count>best) best=count; }
    const isToday = key===todayK;
    const isFuture = new Date(y,m,d) > new Date();
    let cls='cal-day'; if (count>0) cls+=' has-count'; if (isToday) cls+=' today'; if (isFuture) cls+=' future';
    const cnt = count>0 ? `<div class="cnt">${count>999?'999+':count}</div>` : '';
    html += `<button type="button" class="${cls}" data-click='[["openDay","${key}"]]'><div>${d}</div>${cnt}</button>`;
  }
  const maxV = Math.max(1, ...daily);
  const today = new Date();
  /* D-06: bar-chart via transform: scaleY */
  let bars = daily.map((v,i)=>{ const h=v>0?Math.max(4,(v/maxV)*100):2; const isToday=(today.getFullYear()===y && today.getMonth()===m && today.getDate()===i+1); return `<div class="bar ${isToday?'today':''}" style="transform:scaleY(${(h/100).toFixed(4)})"></div>`; }).join('');
  let labels = '';
  for (let d=1; d<=daily.length; d++) { if (d===1 || d%5===0 || d===daily.length) labels += `<span>${d}</span>`; else labels += `<span></span>`; }
  const hijriSubtitle = (typeof formatHijriRange === 'function') ? formatHijriRange(y, m) : formatHijri(new Date(y, m, 15));
  body.innerHTML = `
    <div class="cal-header"><div><div class="month">${MONTHS[m]} ${y}</div><div class="prog-hijri-sub">${hijriSubtitle}</div></div><div class="cal-nav"><button type="button" data-click='[["shiftMonth",-1]]' aria-label="Предыдущий месяц"><svg class="ico"><use href="#i-chevron-left"/></svg></button><button type="button" data-click='[["shiftMonth",1]]' aria-label="Следующий месяц"><svg class="ico"><use href="#i-chevron-right"/></svg></button></div></div>
    <div class="cal-grid">${html}</div>
     <div class="cal-summary">
      <div class="stat"><div class="label">Всего за месяц</div><div class="value">${monthTotal}</div></div>
      <div class="stat"><div class="label">Дней с зикром</div><div class="value">${monthDays}</div></div>
      <div class="stat"><div class="label">Лучший день</div><div class="value">${best}</div></div>
      <div class="stat"><div class="label">Средн. в день</div><div class="value">${monthDays > 0 ? Math.round(monthTotal / monthDays) : 0}</div></div>
    </div>
    <div class="bar-chart"><div class="bc-title">По дням месяца</div><div class="bars">${bars}</div><div class="x-axis">${labels}</div></div>
  `;
}

function renderProgressLearned() {
  const body = document.getElementById('prog-body');
  const learnedQuran = state.quran.filter(q => q.learned && _progMatch(q.title));
  const learnedDuas = state.duas.filter(d => d.learned && _progMatch(d.title));
  const learnedHadiths = state.hadiths.filter(h => h.learned && _progMatch(h.title));
  let html = _progSearchHtml();
  if (learnedQuran.length) {
    html += `<div class="settings-group"><div class="progress-section-title">Выученные суры и аяты</div>`;
    learnedQuran.forEach(q => {
      html += `<button type="button" class="learned-item learned-item-fullbtn" data-click="${escAttr(JSON.stringify([['openQuran', String(q.id)]]))}"><div><div class="li-title">${esc(q.title)}</div><div class="li-sub">${q.learnedAt ? esc(formatDateShort(q.learnedAt)) : esc(q.subtitle||'')}</div></div><div class="li-check"><svg class="ico ico-sm"><use href="#i-check"/></svg></div></button>`;
    });
    html += `</div>`;
  }
  if (learnedDuas.length) {
    html += `<div class="settings-group"><div class="progress-section-title">Выученные дуа</div>`;
    learnedDuas.forEach(d => {
      html += `<button type="button" class="learned-item learned-item-fullbtn" data-click="${escAttr(JSON.stringify([['openDua', String(d.id)]]))}"><div><div class="li-title">${esc(d.title)}</div>${d.subtitle ? `<div class="li-sub">${esc(d.subtitle)}</div>` : ''}</div><div class="li-check"><svg class="ico ico-sm"><use href="#i-check"/></svg></div></button>`;
    });
    html += `</div>`;
  }
  if (learnedHadiths.length) {
    html += `<div class="settings-group"><div class="progress-section-title">Изученные хадисы</div>`;
    learnedHadiths.forEach(h => {
      html += `<button type="button" class="learned-item learned-item-fullbtn" data-click="${escAttr(JSON.stringify([['openHadith', String(h.id)]]))}"><div><div class="li-title">${esc(h.title)}</div>${h.subtitle ? `<div class="li-sub">${esc(h.subtitle)}</div>` : ''}</div><div class="li-check"><svg class="ico ico-sm"><use href="#i-check"/></svg></div></button>`;
    });
    html += `</div>`;
  }
  if (!learnedQuran.length && !learnedDuas.length && !learnedHadiths.length) {
    html += _progFilter
      ? '<div class="empty">По запросу ничего не найдено<div class="spacer-sm"></div><button type="button" class="btn secondary btn-inline" data-click=\'[[\"clearProgFilter\"]]\'>Сбросить поиск</button></div>'
      : '<div class="empty">Пока ничего не выучено.<br>Начните с раздела «Коран» или «Дуа».</div>';
  }
  body.innerHTML = html;
}

function shiftMonth(d) { calDate.setMonth(calDate.getMonth()+d); renderProgress(); }
