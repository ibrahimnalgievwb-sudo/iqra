"use strict";

/* ============================================================
   NIGHT.JS — Ночное чтение (суры, аяты, тасбих Фатимы, чек-лист, тафсир)
   Проект «Икра» · v460
   ============================================================ */

var _fatimaStageCounts = [0, 0, 0];

function _nightPluralRaz(n) {
  var mod10 = n % 10, mod100 = n % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return n + ' раза';
  return n + ' раз';
}

function _nightLinkify(html, skipRefs) {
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

function _getFatimaTasbihItem() {
  return {
    id: 'fatima_tasbih',
    type: 'nightTasbih',
    title: 'Тасбих перед сном (завет Фатимы)',
    subtitle: 'Субханаллах (33) · Альхамдулиллях (33) · Аллаху Акбар (34)',
    arabic: 'سُبْحَانَ اللَّهِ (٣٣) · الْحَمْدُ لِلَّهِ (٣٣) · اللَّهُ أَكْبَرُ (٣٤)',
    transcription: 'Субханаллах (33) · Альхамдулиллях (33) · Аллаху Акбар (34)',
    translation: 'Пречист Аллах (33 раза), хвала Аллаху (33 раза), Аллах велик (34 раза).',
    note: '3705 – Сообщается, что ‘Али, да будет доволен им Аллах, сказал: «(В своё время) Фатима, да будет доволен ею Аллах, стала жаловаться на то, что ручная мельница (утомляет её), а потом к Пророку, да благословит его Аллах и приветствует, привели пленных. Тогда она пошла (к Пророку, да благословит его Аллах и приветствует,) но не нашла его, однако нашла (жену Пророка) ‘Аишу, и рассказала (об этом) ей. Когда Пророк, да благословит его Аллах и приветствует, вернулся (домой), ‘Аиша рассказала ему о приходе Фатимы, и он, да благословит его Аллах и приветствует, пришёл к нам, когда мы уже лежали в своих постелях. Я хотел подняться, но (Пророк, да благословит его Аллах и приветствует,) сказал: «Оставайтесь на своих местах», а сам сел между нами, так что я даже ощутил прохладу его ступней (кожей) своей груди, (после чего) он сказал: «Не научить ли вас лучшему, чем то, о чём вы просили меня? Когда уляжетесь в постель, произносите слова “Аллах велик /Аллаху акбар/” тридцать четыре раза, а слова “Пречист Аллах /Субхана-Ллах/” и “Хвала Аллаху /Аль-хамду ли-Ллях/” − по тридцать три раза, и это будет для вас лучше, чем слуга». Этот хадис передал аль-Бухари (3705).',
    source: 'Сахих аль-Бухари (№ 3113, № 3705), Сахих Муслим (№ 2727)'
  };
}

function _resolveNightEntry(n) {
  if (!n) return null;
  if (n.quranId) return getQuranById(n.quranId);
  if (n.duaId) return getDuaById(n.duaId);
  if (n.hadithId) return getHadithById(n.hadithId);
  if (n.nightTasbih || n.id === 'fatima_tasbih') return _getFatimaTasbihItem();
  return null;
}

function _getNightChecklist() {
  var today = (typeof todayKey === 'function') ? todayKey() : '';
  if (!state || !state.settings) return { date: today, done: [] };
  var cur = state.settings.nightChecklist;
  if (!cur || typeof cur !== 'object' || cur.date !== today || !Array.isArray(cur.done)) {
    state.settings.nightChecklist = { date: today, done: [] };
  }
  return state.settings.nightChecklist;
}

function _isNightIdxDone(idx) {
  var cl = _getNightChecklist();
  return cl.done.indexOf(idx) !== -1;
}

function _setNightIdxDone(idx, val) {
  var cl = _getNightChecklist();
  var pos = cl.done.indexOf(idx);
  if (val && pos === -1) cl.done.push(idx);
  else if (!val && pos !== -1) cl.done.splice(pos, 1);
  if (typeof save === 'function') save();
}

function toggleNightChecklist(idx, fromDetail) {
  var nextVal = !_isNightIdxDone(idx);
  _setNightIdxDone(idx, nextVal);
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
    IqraPlatform.safeVibrate(nextVal ? [15, 25, 15] : 10);
  }
  if (fromDetail) {
    openNight(idx);
  } else {
    renderNightList();
  }
}

function resetNightChecklistToday() {
  var cl = _getNightChecklist();
  cl.done = [];
  if (typeof save === 'function') save();
  renderNightList();
  if (typeof showMarkToast === 'function') showMarkToast('Вечерний список очищен');
}
window.resetNightChecklistToday = resetNightChecklistToday;

function renderNightList() {
  var el = document.getElementById('night-list');
  if (!el) return;

  var validEntries = [];
  NIGHT_ORDER.forEach(function (n, i) {
    var it = _resolveNightEntry(n);
    if (it) validEntries.push({ idx: i, entry: n, item: it });
  });

  var doneCount = validEntries.filter(function (v) { return _isNightIdxDone(v.idx); }).length;
  var totalCount = validEntries.length;
  var ratio = totalCount ? Math.min(1, Math.max(0, doneCount / totalCount)) : 0;

  var introText =
    '<b>Что читать перед сном по достоверным хадисам</b><br>' +
    'Суры «Аль-Ихлас», «Аль-Фаляк» и «Ан-Нас» по 3 раза с дуновением на ладони и протиранием тела (Сахих аль-Бухари № 5017), ' +
    'Аят аль-Курси (аль-Бухари № 2311), два последних аята суры «Аль-Бакара» (аль-Бухари № 4008, Муслим № 808), ' +
    'суру «Аль-Мульк» (ат-Тирмизи № 2891, Абу Дауд № 1400), суру «Аль-Кафирун» перед сном (Абу Дауд № 5055, ат-Тирмизи № 3403), ' +
    'пророческое дуа перед сном (аль-Бухари № 6320, Муслим № 2714) и тасбих Фатимы — 33 «Субханаллах», 33 «Альхамдулиллях», 34 «Аллаху Акбар» (аль-Бухари № 3113, Муслим № 2727).';

  var html =
    '<div class="night-note">' + _nightLinkify(introText) + '</div>' +
    '<div class="night-progress-card">' +
      '<div class="npc-top">' +
        '<span class="npc-label">Вечерний прогресс сегодня</span>' +
        '<span class="npc-actions">' +
          '<span class="npc-val">' + doneCount + ' из ' + totalCount + '</span>' +
          (doneCount > 0 ? '<button type="button" class="npc-reset-btn" data-click=\'[["resetNightChecklistToday"]]\' aria-label="Сбросить вечерний прогресс">Сбросить</button>' : '') +
        '</span>' +
      '</div>' +
      '<div class="npc-bar"><div class="npc-bar-fill" style="transform:scaleX(' + ratio.toFixed(4) + ')"></div></div>' +
      (doneCount === totalCount && totalCount > 0 ? '<div class="night-done-banner"><svg class="ico ico-sm"><use href="#i-check"/></svg><span>Вечернее чтение полностью завершено сегодня. Да примет Аллах!</span></div>' : '') +
    '</div>';

  validEntries.forEach(function (v) {
    var n = v.entry;
    var it = v.item;
    var i = v.idx;
    var done = _isNightIdxDone(i);
    var sub = '';
    if (n.quranId) {
      var baseSub = (typeof formatSurahSubtitle === 'function') ? formatSurahSubtitle(it) : it.subtitle;
      var numPrefix = it.type === 'surah' && it.number ? ('Сура ' + it.number) : '';
      sub = [numPrefix, baseSub, n.times ? ('Читать ' + _nightPluralRaz(n.times)) : ''].filter(Boolean).join(' · ');
    } else {
      sub = it.subtitle || '';
    }
    var ar = (typeof excerptArabicWords === 'function')
      ? excerptArabicWords(it.arabic, 11, 52)
      : (String(it.arabic || '').split('\n')[0] || '');
    var trn = (typeof excerptTextWords === 'function')
      ? excerptTextWords(it.translation, 120)
      : (String(it.translation || '').split('\n')[0] || '');
    var titleHtml = '<div class="c-title c-title-row">' +
      '<span class="c-title-text">' + esc(it.title) + '</span>' +
      (it.name_ar ? '<span class="c-name-ar ar-font" dir="rtl" lang="ar">' + esc(it.name_ar) + '</span>' : '') +
    '</div>';

    html +=
      '<div class="content-card has-num night-card ' + (done ? 'is-done' : '') + '" data-anchor="night-card-' + i + '" role="button" tabindex="0" data-click=\'[["openNight",' + i + ']]\'>' +
        '<div class="c-num">' + (i + 1) + '</div>' +
        '<button type="button" class="night-check-btn ' + (done ? 'done' : '') + '" aria-label="' + (done ? 'Снять отметку выполнения' : 'Отметить выполненным сегодня') + ': ' + escAttr(it.title) + '" data-click=\'["@stop",["toggleNightChecklist",' + i + ',false]]\'>' +
          '<svg class="ico ico-sm"><use href="#i-check"/></svg>' +
        '</button>' +
        titleHtml +
        (sub ? '<div class="c-sub">' + esc(sub) + '</div>' : '') +
        '<div class="c-ar ar-font" dir="rtl" lang="ar">' + esc(ar) + '</div>' +
        '<div class="c-tr">' + esc(trn) + '</div>' +
      '</div>';
  });

  el.innerHTML = html;
}

function _buildFatimaStepperHtml(idx) {
  var stages = [
    { name: 'Субханаллах', ar: 'سُبْحَانَ اللَّهِ', trn: 'Слава Аллаху', target: 33 },
    { name: 'Альхамдулиллях', ar: 'الْحَمْدُ لِلَّهِ', trn: 'Хвала Аллаху', target: 33 },
    { name: 'Аллаху Акбар', ar: 'اللَّهُ أَكْبَرُ', trn: 'Аллах велик', target: 34 }
  ];
  var activeStage = 0;
  if (_fatimaStageCounts[0] >= 33) activeStage = 1;
  if (_fatimaStageCounts[0] >= 33 && _fatimaStageCounts[1] >= 33) activeStage = 2;
  var totalDone = _fatimaStageCounts[0] + _fatimaStageCounts[1] + _fatimaStageCounts[2];
  var isComplete = totalDone >= 100;
  var cur = stages[activeStage];

  var stagePills = stages.map(function (st, sIdx) {
    var done = _fatimaStageCounts[sIdx] >= st.target;
    var active = !isComplete && sIdx === activeStage;
    return '<div class="fs-stage ' + (active ? 'active' : '') + ' ' + (done ? 'done' : '') + '">' +
      '<div class="fs-stage-name">' + esc(st.name) + '</div>' +
      '<div class="fs-stage-count">' + _fatimaStageCounts[sIdx] + ' / ' + st.target + '</div>' +
    '</div>';
  }).join('');

  return '<div class="fatima-stepper">' +
    '<div class="fs-stages">' + stagePills + '</div>' +
    '<div class="fs-active-box">' +
      '<div class="fs-active-ar ar-font" dir="rtl" lang="ar">' + esc(isComplete ? 'لَا إِلَٰهَ إِلَّا اللَّهُ' : cur.ar) + '</div>' +
      '<div class="fs-active-tr">' + esc(isComplete ? 'Тасбих завершён (100 / 100)' : cur.name) + '</div>' +
      '<div class="fs-active-trn">' + esc(isComplete ? 'Пусть Всевышний Аллах примет ваш ночной зикр.' : cur.trn) + '</div>' +
    '</div>' +
    '<div class="fs-controls">' +
      '<button type="button" class="btn fs-tap-btn" data-click=\'[["tapFatimaNightTasbih",' + idx + ']]\'>' +
        (isComplete ? 'Повторить заново' : ('Произнести (+1) · ' + _fatimaStageCounts[activeStage] + ' / ' + cur.target)) +
      '</button>' +
      '<button type="button" class="btn secondary fs-reset-btn" data-click=\'[["resetFatimaNightTasbih",' + idx + ']]\' aria-label="Сбросить тасбих Фатимы"><svg class="ico ico-sm"><use href="#i-rotate-ccw"/></svg></button>' +
    '</div>' +
  '</div>';
}

function tapFatimaNightTasbih(idx) {
  var totalBefore = _fatimaStageCounts[0] + _fatimaStageCounts[1] + _fatimaStageCounts[2];
  if (totalBefore >= 100) {
    _fatimaStageCounts = [0, 0, 0];
    openNight(idx);
    return;
  }
  if (_fatimaStageCounts[0] < 33) _fatimaStageCounts[0]++;
  else if (_fatimaStageCounts[1] < 33) _fatimaStageCounts[1]++;
  else if (_fatimaStageCounts[2] < 34) _fatimaStageCounts[2]++;

  var totalAfter = _fatimaStageCounts[0] + _fatimaStageCounts[1] + _fatimaStageCounts[2];
  if (typeof addToHistory === 'function') addToHistory('fatima_tasbih', 1);
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
    IqraPlatform.safeVibrate(totalAfter === 100 ? [25, 45, 25] : 10);
  }
  if (totalAfter === 100) {
    _setNightIdxDone(idx, true);
    if (typeof showMarkToast === 'function') showMarkToast('Тасбих перед сном выполнен (100)');
  }
  if (typeof save === 'function') save();
  openNight(idx);
}

function resetFatimaNightTasbih(idx) {
  _fatimaStageCounts = [0, 0, 0];
  openNight(idx);
}

function openNight(idx, showOpts) {
  activeNightId = idx;
  var n = NIGHT_ORDER[idx];
  if (!n) return;
  var item = _resolveNightEntry(n);
  if (!item) return;

  trackEvent('night/' + idx, 'Ночное чтение: пункт ' + (idx + 1));
  document.getElementById('night-detail-title').textContent = item.title;

  var subParts = [];
  if (item.subtitle) subParts.push(item.subtitle);
  if (n.times > 1 && !n.nightTasbih) subParts.push('Читать ' + _nightPluralRaz(n.times));
  var subStr = subParts.join(' · ');

  var noteContent = item.note
    ? ((typeof IqraDalil !== 'undefined' && typeof IqraDalil.renderNoteBlocksHtml === 'function')
        ? IqraDalil.renderNoteBlocksHtml(item.note, { linkify: _nightLinkify })
        : _nightLinkify(escNl(item.note)))
    : '';

  var isDone = _isNightIdxDone(idx);
  var bodyMainHtml = '';
  if (n.nightTasbih || n.id === 'fatima_tasbih') {
    bodyMainHtml = _buildFatimaStepperHtml(idx);
  } else {
    var ayahs = parseAyahs(item);
    bodyMainHtml = ayahs.map(function (a, aIdx) {
      var tafsirHtml = (typeof getSmartTafsirHtml === 'function' && n.quranId)
        ? getSmartTafsirHtml(item, aIdx + 1, { ctxPrefix: 'nt' })
        : '';
      var trPlaqueHtml = a.tr
        ? ((typeof buildAyahTranscriptionDisclosureHtml === 'function')
            ? buildAyahTranscriptionDisclosureHtml(a.tr)
            : ('<details class="ayah-tr-disclosure">' +
                '<summary class="ayah-tr-summary" onclick="return (typeof toggleAyahTrDisclosure===\'function\')?toggleAyahTrDisclosure(this,event):true" aria-expanded="false">' +
                  '<span class="ayah-tr-arrow" aria-hidden="true"></span>' +
                  '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-eye"/></svg>' +
                  '<span class="ayah-tr-label">Транскрипция</span>' +
                  '<span class="ayah-tr-hint"></span>' +
                '</summary>' +
                '<div class="ayah-tr-body"><div class="read-ayah-tr">' + esc(a.tr) + '</div></div>' +
              '</details>'))
        : '';
      return '<div class="read-ayah ' + (item.type === 'ayat' ? 'ayat-mode' : '') + '" data-anchor="night-ayah-' + idx + '-' + aIdx + '">' +
        '<div class="read-ayah-num">' + esc(a.num) + '</div>' +
        '<div class="read-ayah-ar ar-font" dir="rtl" lang="ar">' + esc(a.ar) + (item.type === 'surah' ? '\u00A0<span class="read-ayah-marker">' + ayahMarker(a.num) + '</span>' : '') + '</div>' +
        trPlaqueHtml +
        '<div class="read-ayah-trn">' + _nightLinkify(esc(a.trn), !!(n && n.quranId)) + '</div>' +
        tafsirHtml +
      '</div>';
    }).join('');
  }

  var ecoNodeId = n.quranId
    ? ('quran:' + n.quranId)
    : (n.duaId ? ('dua:' + n.duaId) : (n.hadithId ? ('hadith:' + n.hadithId) : 'hadith:h_fatima_tasbih'));

  var hasPrev = idx > 0;
  var hasNext = idx < NIGHT_ORDER.length - 1;

  var el = document.getElementById('night-detail-content');
  el.innerHTML =
    '<div class="detail-hero">' +
      '<div class="dh-title">' + esc(item.title) + '</div>' +
      (subStr ? '<div class="dh-sub">' + esc(subStr) + '</div>' : '') +
    '</div>' +
    '<button type="button" class="learned-toggle ' + (isDone ? 'done' : '') + '" data-click=\'[["toggleNightChecklist",' + idx + ',true]]\'>' +
      '<span class="lt-icon"><svg class="ico ico-sm"><use href="' + (isDone ? '#i-check' : '#i-moon') + '"/></svg></span>' +
      '<span class="lt-body">' +
        '<span class="lt-title">' + (isDone ? 'Прочитано сегодня' : 'Отметить как выполненное сегодня') + '</span>' +
        '<span class="lt-sub">' + (isDone ? 'Нажмите, чтобы снять отметку на сегодня' : 'Чек-лист обновляется каждый день') + '</span>' +
      '</span>' +
    '</button>' +
    bodyMainHtml +
    (item.note ? '<div class="note-box"><svg class="ico ico-sm note-box-ico"><use href="#i-lightbulb"/></svg><div class="note-box-body">' + noteContent + '</div></div>' : '') +
    (item.source ? '<div class="dh-section detail-source-block"><div class="dh-label">Источник</div><div class="dh-text muted detail-source-text">' + _nightLinkify(esc(item.source), true) + '</div></div>' : '') +
    (typeof renderEcosystemSection === 'function' ? renderEcosystemSection(ecoNodeId, { title: 'Связи в Умной книге' }) : '') +
    (!n.nightTasbih ? transcriptionNote() : '') +
    '<div class="detail-actions">' +
      (n.quranId ? '<button type="button" class="btn secondary" data-click="' + escAttr(JSON.stringify([['openRead', String(item.id)]])) + '"><svg class="ico ico-sm"><use href="#i-book"/></svg>Читать</button>' : '') +
      (!n.nightTasbih ? '<button type="button" class="btn secondary" data-click=\'[["memorizeFromNight",' + idx + ']]\'><svg class="ico ico-sm"><use href="#i-lightbulb"/></svg>Заучить</button>' : '') +
    '</div>' +
    '<div class="night-detail-nav">' +
      (hasPrev ? '<button type="button" class="btn secondary" data-click=\'[["openNight",' + (idx - 1) + ']]\'><svg class="ico ico-sm"><use href="#i-arrow-left"/></svg>Предыдущее</button>' : '<span></span>') +
      (hasNext ? '<button type="button" class="btn secondary" data-click=\'[["openNight",' + (idx + 1) + ']]\'>Следующее<svg class="ico ico-sm"><use href="#i-arrow-right"/></svg></button>' : '<span></span>') +
    '</div>';

  showScreen('screen-night-detail', showOpts);
}

function memorizeFromNight(idx) {
  var n = NIGHT_ORDER[idx];
  if (!n) return;
  var item = _resolveNightEntry(n);
  if (item && !n.nightTasbih) openMemorizeFor(item);
}

function goNightList() {
  activeNightId = null;
  if (typeof _tabSession !== 'undefined' && _tabSession && _tabSession.dashboard) {
    _tabSession.dashboard.screenId = 'screen-night';
    _tabSession.dashboard.nightId = null;
  }
  renderNightList();
  var snap = typeof _screenScrollSnapshots !== 'undefined' ? _screenScrollSnapshots['screen-night'] : null;
  showScreen('screen-night', snap ? { restoreScroll: snap } : undefined);
}

window.toggleNightChecklist = toggleNightChecklist;
window.tapFatimaNightTasbih = tapFatimaNightTasbih;
window.resetFatimaNightTasbih = resetFatimaNightTasbih;