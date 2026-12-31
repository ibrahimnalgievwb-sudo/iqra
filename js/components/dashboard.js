"use strict";

/* ============================================================
   DASHBOARD.JS — Главный экран, приветствие, цитата дня
   Проект «Икра» · v387 (Этап 3.5)
   Прогресс-баров нет — патч D-06 не требуется.
   ============================================================ */

var _smartCycleOffset = 0;
var _activeSmartScenario = null;

function getSmartReminderContext(nowDate) {
  var now = nowDate instanceof Date ? nowDate : new Date();
  var today = (typeof todayKey === 'function') ? todayKey() : '';
  var todayEntry = (state && state.history && today) ? state.history[today] : null;
  return {
    now: now,
    prefs: state && state.settings ? state.settings.smartReminders : null,
    onboarded: !!(state && state.migrations && state.migrations.onboarded),
    todayTotal: todayEntry ? Number(todayEntry.total || 0) : 0,
    dailyGoal: state && state.settings ? Number(state.settings.dailyGoal || 0) : 0,
    quranLearned: (state && state.quranProgress) || {},
    cycleOffset: _smartCycleOffset
  };
}

function executeSmartAction(type, id) {
  if (!type) return;
  if (type === 'read' && id && typeof openRead === 'function') openRead(id);
  else if (type === 'counter' && id && typeof openCounter === 'function') openCounter(id);
  else if (type === 'dua' && id && typeof openDua === 'function') openDua(id);
  else if (type === 'hadith' && id && typeof openHadith === 'function') openHadith(id);
  else if (type === 'night' && typeof openNight === 'function') openNight(parseInt(id || '0', 10) || 0);
  else if (type === 'nightList' && typeof goNightList === 'function') goNightList();
  else if (type === 'tab' && id && typeof switchTab === 'function') switchTab(id);
}

function cycleSmartReminder() {
  _smartCycleOffset++;
  renderDashSmartReminder();
}

function dismissSmartReminderToday() {
  if (!state || !state.settings) return;
  if (typeof IqraSmartReminders !== 'undefined') {
    state.settings.smartReminders = IqraSmartReminders.sanitizePrefs(state.settings.smartReminders);
    state.settings.smartReminders.mutedDate = IqraSmartReminders.formatDateKey(new Date());
  }
  save();
  renderDashSmartReminder();
  if (typeof showMarkToast === 'function') showMarkToast('Напоминание скрыто до завтра');
}

function renderDashSmartReminder() {
  var slot = document.getElementById('dash-smart-reminder-slot');
  if (!slot) return;
  if (typeof IqraSmartReminders === 'undefined' || !state) {
    slot.innerHTML = '';
    slot.style.display = 'none';
    _activeSmartScenario = null;
    return;
  }
  var ctx = getSmartReminderContext(new Date());
  var eligible = IqraSmartReminders.listEligibleScenarios(ctx);
  var scenario = IqraSmartReminders.selectActiveReminder(ctx);
  _activeSmartScenario = scenario;
  if (!scenario) {
    slot.innerHTML = '';
    slot.style.display = 'none';
    return;
  }
  slot.style.display = 'block';
  var canCycle = eligible.length > 1;
  var secBtn = (scenario.secondaryLabel && scenario.secondaryAction)
    ? '<button type="button" class="btn secondary btn-inline src-action-btn" data-click="' + escAttr(JSON.stringify([['executeSmartAction', String(scenario.secondaryAction.type), String(scenario.secondaryAction.id)]])) + '">' + esc(scenario.secondaryLabel) + '</button>'
    : '';
  var _dashLinkify = (typeof IqraScholars !== 'undefined' && typeof IqraScholars.linkifyScholars === 'function')
    ? function (h) {
        var linked = IqraScholars.linkifyScholars(h);
        return typeof IqraScholars.formatSacredTermsHtml === 'function'
          ? IqraScholars.formatSacredTermsHtml(linked)
          : linked;
      }
    : function (h) { return h; };
  var _dashHadithHtml = (typeof IqraDalil !== 'undefined' && typeof IqraDalil.renderNoteBlocksHtml === 'function')
    ? IqraDalil.renderNoteBlocksHtml(scenario.hadithText, { linkify: _dashLinkify })
    : _dashLinkify(esc(scenario.hadithText));
  slot.innerHTML =
    '<aside class="smart-reminder-card" aria-label="Умное напоминание">' +
      '<div class="src-head">' +
        '<div class="src-meta">' + esc(scenario.kicker) + '</div>' +
        '<div class="src-head-actions">' +
          (canCycle ? '<button type="button" class="icon-btn ghost src-icon-btn" data-click=\'[["cycleSmartReminder"]]\' aria-label="Следующее напоминание"><svg class="ico ico-sm"><use href="#i-rotate-ccw"/></svg></button>' : '') +
        '</div>' +
      '</div>' +
      '<div class="src-title">' + esc(scenario.title) + '</div>' +
      (scenario.arabic ? '<div class="src-ar ar-font">' + esc(scenario.arabic) + '</div>' : '') +
      '<div class="src-hadith">' + _dashHadithHtml + '</div>' +
      '<div class="src-source">' + _dashLinkify(esc(scenario.source)) + '</div>' +
      '<div class="src-actions">' +
        '<button type="button" class="btn secondary btn-inline src-action-btn src-action-primary" data-click="' + escAttr(JSON.stringify([['executeSmartAction', String(scenario.action.type), String(scenario.action.id)]])) + '">' + esc(scenario.actionLabel) + '<svg class="ico ico-sm"><use href="#i-arrow-right"/></svg></button>' +
        secBtn +
        '<button type="button" class="src-dismiss-btn" data-click=\'[["dismissSmartReminderToday"]]\'>Скрыть на сегодня</button>' +
      '</div>' +
    '</aside>';
}

function getDailyQuote() {
  var key = 'iqra_quote_' + todayKey();
  var store = (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeStorage) ? IqraPlatform.safeStorage : null;
  try {
    var cached = store ? store.getItem(key) : localStorage.getItem(key);
    if (cached && cached !== 'null' && cached !== 'undefined') {
      return JSON.parse(cached);
    }
  } catch(e) {}
  /* чистим цитаты прошлых дней, чтобы ключи не копились */
  try {
    var keys = store && typeof store.keys === 'function' ? store.keys() : Object.keys(localStorage);
    keys.forEach(function (k) {
      if (k.indexOf('iqra_quote_') === 0 && k !== key) {
        if (store) store.removeItem(k);
        else localStorage.removeItem(k);
      }
    });
  } catch (e) {}
  var q = getRandomQuote();
  try {
    var serialized = JSON.stringify(q);
    if (store) store.setItem(key, serialized);
    else localStorage.setItem(key, serialized);
  } catch(e) {}
  return q;
}

function refreshQuote() {
  var key = 'iqra_quote_' + todayKey();
  try {
    if (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeStorage) IqraPlatform.safeStorage.removeItem(key);
    else localStorage.removeItem(key);
  } catch(e) {}
  renderDashboard();
}

function renderDashSpiritual() {
  const el = document.getElementById('dash-spiritual');
  if (!el) return;

  const q96 = DEFAULT_QURAN.find(q => q.id === 'q96');
  if (!q96 || !BISMILLAH) return;

  const arLines = (q96.arabic || '').split('\n');
  const trLines = (q96.transcription || '').split('\n');
  const trnLines = (q96.translation || '').split('\n');

  const marker1 = (typeof ayahMarker === 'function') ? ayahMarker(1) : '﴿١﴾';
  const arHtml = arLines.length >= 2
    ? `${esc(arLines[0])}\u00A0<span class="read-ayah-marker">${marker1}</span> ${esc(arLines[1])}`
    : esc(arLines[0] || '');
  const trText = trLines.slice(0, 2).join(' · ');
  const trnText = trnLines.slice(0, 2).join(' ');

  el.innerHTML = `
    <div class="spiritual-card">
      <div class="sc-kicker">Бисмиллях · Аят дня</div>
      <div class="sc-ar-bismillah ar-font" dir="rtl" lang="ar">${esc(BISMILLAH.arabic)}</div>
      <div class="sc-tr-bismillah">${esc(BISMILLAH.transcription)}</div>
      <div class="sc-trn-bismillah">${esc(BISMILLAH.translation)}</div>
      
      <div class="sc-divider"></div>
      
      <div class="sc-ar-alyaq ar-font" dir="rtl" lang="ar">${arHtml}</div>
      <div class="sc-tr-alyaq">${esc(trText)}</div>
      <div class="sc-trn-alyaq">${esc(trnText)}</div>
      
      <button class="btn secondary btn-inline" data-click='[["openRead","q96"]]'>
        <svg class="ico ico-sm"><use href="#i-book"/></svg>
        Читать суру полностью
      </button>
    </div>
  `;
}

function renderDashboard() {
  renderDashSpiritual();
  
  const hh = document.getElementById('dash-hijri-header');
  if (hh) hh.textContent = formatHijri(new Date());

  const contEl = document.getElementById('dash-continue-block');
  if (contEl) {
    const lr = state.settings.lastRead;
    const q1 = (typeof getQuranById === 'function') ? getQuranById('q1') : null;
    var contId = 'q1',
      contLabel = 'Начать с суры 1',
      contTitle = q1 ? q1.title : 'Аль-Фатиха',
      contNameAr = (q1 && q1.name_ar) ? q1.name_ar : 'الفاتحة',
      contSub = q1 ? (typeof formatSurahSubtitle === 'function' ? formatSurahSubtitle(q1) : (q1.subtitle || '')) : '«Открывающая» · Мекканская · 7 аятов';
    if (lr && lr.type === 'quran') {
      const q = getQuranById(lr.id);
      if (q) {
        contId = q.id;
        contLabel = q.type === 'surah' ? ('Продолжить чтение · Сура ' + q.number) : 'Продолжить чтение';
        contTitle = q.title;
        contNameAr = q.name_ar || '';
        contSub = typeof formatSurahSubtitle === 'function' ? formatSurahSubtitle(q) : (q.subtitle || '');
      }
    }
    contEl.innerHTML = `<button type="button" class="continue-card continue-card-btn" data-click="${escAttr(JSON.stringify([['openRead', String(contId)]]))}"><div class="cc-top-row"><span class="cc-label">${esc(contLabel)}</span>${contNameAr ? `<span class="cc-ar ar-font" dir="rtl" lang="ar">${esc(contNameAr)}</span>` : ''}</div><div class="cc-title">${esc(contTitle)}</div><div class="cc-cta-row"><span class="cc-cta-btn"><span>Продолжить</span><svg class="ico ico-sm" aria-hidden="true"><use href="#i-arrow-right"/></svg></span>${contSub ? `<span class="cc-sub">${esc(contSub)}</span>` : ''}</div></button>`;
  }

  renderDashKhatmWirdCard();
  renderDashReturnBanner();
  renderDashTodayCard();
  renderDashHabitSuggestion();
  renderDashSmartReminder();
  if (typeof renderDashboardWidgets === 'function') renderDashboardWidgets();

  _dashQuote = getDailyQuote();
  const qEl = document.getElementById('dash-quote');
  if (qEl && _dashQuote) {
    var quoteTrHtml = esc(_dashQuote.tr);
    if (typeof IqraScholars !== 'undefined' && typeof IqraScholars.formatSacredTermsHtml === 'function') {
      quoteTrHtml = IqraScholars.formatSacredTermsHtml(quoteTrHtml);
    }
    qEl.innerHTML =
      '<div class="dq-head"><span class="dq-badge">' + esc(_dashQuote.badge) + '</span><div class="dq-actions"><button type="button" class="icon-btn ghost dq-refresh-btn" data-click=\'["@stop",["refreshQuote"]]\' aria-label="Другая цитата"><svg class="ico ico-sm"><use href="#i-rotate-ccw"/></svg></button><span class="dq-arrow"><svg class="ico ico-sm"><use href="#i-arrow-right"/></svg></span></div></div>' +
      '<div class="dq-title">' + esc(_dashQuote.title) + '</div>' +
      (_dashQuote.ar ? '<div class="dq-ar ar-font" dir="rtl" lang="ar">' + esc(_dashQuote.ar) + '</div>' : '') +
      (_dashQuote.tr ? '<div class="dq-tr">' + quoteTrHtml + '</div>' : '');
  }
}

function dashQuoteTap() {
  if (!_dashQuote) return;
  if (_dashQuote.type === 'quran') openQuran(_dashQuote.id);
  else if (_dashQuote.type === 'hadith') openHadith(_dashQuote.id);
  else if (_dashQuote.type === 'dua') openDua(_dashQuote.id);
  else if (_dashQuote.type === 'tasbih') openCounter(_dashQuote.id);
}

function getRandomQuote() {
  const sources = [];
  const trimAr = (s) => (typeof excerptArabicWords === 'function' ? excerptArabicWords(s, 14, 72) : String(s || '').split('\n')[0]);
  const trimTr = (s) => (typeof excerptTextWords === 'function' ? excerptTextWords(s, 180) : String(s || '').split('\n')[0]);
  state.quran.forEach(function(q) {
    if (q.arabic && q.translation) {
      sources.push({
        type: 'quran', id: q.id, badge: q.type === 'surah' ? ('Коран · Сура ' + q.number) : 'Коран',
        title: q.title + (q.name_ar ? ' · ' + q.name_ar : ''),
        ar: trimAr(q.arabic),
        tr: trimTr(q.translation)
      });
    }
  });
  state.hadiths.forEach(function(h) {
    if (h.arabic && h.translation) {
      sources.push({
        type: 'hadith', id: h.id, badge: 'Хадис',
        title: h.title,
        ar: h.arabic,
        tr: h.translation
      });
    }
  });
  state.duas.forEach(function(d) {
    if (d.arabic && d.translation) {
      sources.push({
        type: 'dua', id: d.id, badge: 'Дуа',
        title: d.title,
        ar: d.arabic.split('\n')[0],
        tr: d.translation.split('\n')[0]
      });
    }
  });
  state.tasbihs.forEach(function(t) {
    if (t.arabic && t.translation) {
      sources.push({
        type: 'tasbih', id: t.id, badge: 'Тасбих',
        title: t.transcription || t.translation,
        ar: t.arabic,
        tr: t.translation
      });
    }
  });
  if (!sources.length) {
    return {
      type: null, id: null, badge: 'Iqra',
      title: 'Читай!',
      ar: 'ٱقْرَأْ',
      tr: 'Читай во имя твоего Господа, Который сотворил все сущее,'
    };
  }
  return sources[Math.floor(Math.random() * sources.length)];
}

/* ---------- TZ-12: TODAY BLOCK, RETURN BANNER & ON-DEVICE HABIT SUGGESTION ---------- */
function renderDashTodayCard() {
  var slot = document.getElementById('dash-today-slot');
  if (!slot) return;
  if (typeof IqraRetention === 'undefined' || !state) {
    slot.innerHTML = '';
    slot.hidden = true;
    return;
  }
  var now = new Date();
  var lr = state.settings && state.settings.lastRead;
  var contQ = (lr && lr.type === 'quran' && typeof getQuranById === 'function')
    ? getQuranById(lr.id)
    : (typeof getQuranById === 'function' ? getQuranById('q1') : null);
  var savedIdx = (contQ && state.settings && state.settings.readAyah && typeof state.settings.readAyah[contQ.id] === 'number')
    ? state.settings.readAyah[contQ.id]
    : 0;

  var today = (typeof todayKey === 'function') ? todayKey() : IqraRetention.formatDateKey(now);
  var todayEntry = state.history && state.history[today];
  var nc = state.settings && state.settings.nightChecklist;
  var nightDone = (nc && nc.date === today && Array.isArray(nc.done)) ? nc.done.length : 0;
  var nightTotal = (typeof NIGHT_ORDER !== 'undefined' && Array.isArray(NIGHT_ORDER)) ? NIGHT_ORDER.length : 0;

  var rows = IqraRetention.buildTodaySummaryRows({
    now: now,
    continueInfo: {
      hasLastRead: !!(lr && lr.type === 'quran' && contQ),
      id: contQ ? contQ.id : 'q1',
      title: contQ ? contQ.title : 'Аль-Фатиха',
      ayahNum: savedIdx > 0 ? (savedIdx + 1) : 1
    },
    dailyGoal: Number((state.settings && state.settings.dailyGoal) || 0),
    todayTotal: todayEntry ? Number(todayEntry.total || 0) : 0,
    nightDone: nightDone,
    nightTotal: nightTotal,
    hifzEnabled: false,
    plannerEnabled: false
  });

  var hasHeroContinue = !!(document.getElementById('dash-continue-block') && document.getElementById('dash-continue-block').innerHTML.trim());
  if (hasHeroContinue) {
    rows = rows.filter(function (row) { return row.id !== 'continue'; });
  }
  if (!rows.length) {
    slot.innerHTML = '';
    slot.hidden = true;
    return;
  }
  slot.hidden = false;
  slot.innerHTML =
    '<section class="dash-today-card" aria-label="Сегодня">' +
      '<div class="dt-head">' +
        '<span class="dt-kicker">Сегодня</span>' +
        '<button type="button" class="dt-cfg-btn" data-click=\'[["openSettings"]]\' aria-label="Настроить напоминания">Настроить</button>' +
      '</div>' +
      '<div class="dt-list">' +
        rows.map(function (row) {
          return '<button type="button" class="dt-row' + (row.primary ? ' is-primary' : '') + '" data-click="' + escAttr(JSON.stringify([['executeSmartAction', String(row.actionType), String(row.actionId || '')]])) + '">' +
            '<span class="dt-ico" aria-hidden="true"><svg class="ico ico-sm"><use href="#' + escAttr(row.icon) + '"/></svg></span>' +
            '<span class="dt-body"><span class="dt-lbl">' + esc(row.label) + '</span><span class="dt-val">' + esc(row.value) + '</span></span>' +
            '<span class="dt-arrow" aria-hidden="true"><svg class="ico ico-sm"><use href="#i-chevron-right"/></svg></span>' +
          '</button>';
        }).join('') +
      '</div>' +
    '</section>';
}

function dismissReturnBanner() {
  if (!state || !state.settings || typeof IqraRetention === 'undefined') return;
  state.settings.retentionPrefs = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
  state.settings.retentionPrefs.returnBannerDismissedDate = IqraRetention.formatDateKey(new Date());
  save();
  renderDashReturnBanner();
}

function renderDashReturnBanner() {
  var slot = document.getElementById('dash-return-slot');
  if (!slot) return;
  if (typeof IqraRetention === 'undefined' || !state || !state.settings || !state.migrations || !state.migrations.onboarded) {
    slot.innerHTML = '';
    slot.hidden = true;
    return;
  }
  var prompt = window.__iqraReturnPrompt;
  if (!prompt) {
    var rp = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
    if (rp.returnBannerDismissedDate === IqraRetention.formatDateKey(new Date())) {
      slot.innerHTML = '';
      slot.hidden = true;
      return;
    }
    var lr = state.settings.lastRead;
    var q = (lr && lr.type === 'quran' && typeof getQuranById === 'function') ? getQuranById(lr.id) : null;
    var ayahIdx = (q && state.settings.readAyah && typeof state.settings.readAyah[q.id] === 'number') ? state.settings.readAyah[q.id] : 0;
    prompt = IqraRetention.computeReturnPrompt({
      now: new Date(),
      retentionPrefs: rp,
      lastRead: lr,
      surahTitle: q ? q.title : '',
      ayahNum: ayahIdx > 0 ? (ayahIdx + 1) : 1
    });
    if (prompt) window.__iqraReturnPrompt = prompt;
  }
  if (!prompt) {
    slot.innerHTML = '';
    slot.hidden = true;
    return;
  }
  var rpNow = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
  if (rpNow.returnBannerDismissedDate === IqraRetention.formatDateKey(new Date())) {
    slot.innerHTML = '';
    slot.hidden = true;
    return;
  }
  slot.hidden = false;
  slot.innerHTML =
    '<aside class="dash-soft-banner" aria-label="Возвращение">' +
      '<div class="dsb-body">' +
        '<div class="dsb-title">' + esc(prompt.title) + '</div>' +
        '<div class="dsb-sub">' + esc(prompt.subtitle) + '</div>' +
      '</div>' +
      '<div class="dsb-actions">' +
        '<button type="button" class="btn secondary btn-inline" data-click="' + escAttr(JSON.stringify([['executeSmartAction', String(prompt.actionType), String(prompt.actionId)]])) + '">Продолжить</button>' +
        '<button type="button" class="icon-btn ghost" data-click=\'[["dismissReturnBanner"]]\' aria-label="Скрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
    '</aside>';
}

function acceptHabitSuggestion(hhmm) {
  if (!state || !state.settings || typeof IqraRetention === 'undefined') return;
  state.settings.retentionPrefs = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
  state.settings.retentionPrefs.habitSuggestionAccepted = true;
  if (/^\d{2}:\d{2}$/.test(String(hhmm || ''))) {
    if (!Array.isArray(state.reminders)) state.reminders = [];
    if (!state.reminders.some(function (r) { return r && r.time === hhmm && r.on; })) {
      state.reminders.push({
        id: 'rem_habit_' + Date.now().toString(36),
        time: hhmm,
        days: 'daily',
        on: true,
        lastFired: '',
        message: 'Ежедневное чтение и зикр'
      });
    }
  }
  save();
  if (typeof renderReminders === 'function') renderReminders();
  renderDashHabitSuggestion();
  if (typeof showMarkToast === 'function') showMarkToast('Напоминание на ' + hhmm + ' добавлено');
}

function dismissHabitSuggestion() {
  if (!state || !state.settings || typeof IqraRetention === 'undefined') return;
  state.settings.retentionPrefs = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
  state.settings.retentionPrefs.habitSuggestionDismissed = true;
  save();
  renderDashHabitSuggestion();
}

function dismissContextualHint(hintKey) {
  if (!state || !state.settings || typeof IqraRetention === 'undefined') return;
  var rp = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
  if (!rp.dismissedHints) rp.dismissedHints = {};
  if (hintKey) rp.dismissedHints[String(hintKey)] = IqraRetention.formatDateKey(new Date());
  state.settings.retentionPrefs = rp;
  save();
  renderDashHabitSuggestion();
}

function renderDashHabitSuggestion() {
  var slot = document.getElementById('dash-habit-suggest-slot');
  if (!slot) return;
  if (typeof IqraRetention === 'undefined' || !state || !state.settings || !state.migrations || !state.migrations.onboarded) {
    slot.innerHTML = '';
    slot.hidden = true;
    return;
  }
  var sug = (typeof IqraRetention.computeContextualHint === 'function')
    ? IqraRetention.computeContextualHint(state.settings.retentionPrefs, state.reminders, new Date())
    : IqraRetention.computeHabitSuggestion(state.settings.retentionPrefs, state.reminders, new Date());
  if (!sug) {
    slot.innerHTML = '';
    slot.hidden = true;
    return;
  }
  slot.hidden = false;
  if (sug.kind === 'adhkar') {
    slot.innerHTML =
      '<aside class="dash-soft-banner is-habit" aria-label="Умная подсказка">' +
        '<div class="dsb-body">' +
          '<div class="dsb-title">' + esc(sug.title) + '</div>' +
          '<div class="dsb-sub">' + esc(sug.text) + '</div>' +
        '</div>' +
        '<div class="dsb-actions">' +
          '<button type="button" class="btn secondary btn-inline" data-click="' + escAttr(JSON.stringify([['openAdhkarTab', String(sug.catId)]])) + '">' + esc(sug.actionLabel || 'Открыть') + '</button>' +
          '<button type="button" class="btn secondary btn-inline" data-click="' + escAttr(JSON.stringify([['dismissContextualHint', String(sug.hintKey)]])) + '">Скрыть</button>' +
        '</div>' +
      '</aside>';
    return;
  }
  slot.innerHTML =
    '<aside class="dash-soft-banner is-habit" aria-label="Предложение времени напоминания">' +
      '<div class="dsb-body">' +
        '<div class="dsb-title">Удобное время</div>' +
        '<div class="dsb-sub">' + esc(sug.text) + '</div>' +
      '</div>' +
      '<div class="dsb-actions">' +
        '<button type="button" class="btn secondary btn-inline" data-click="' + escAttr(JSON.stringify([['acceptHabitSuggestion', String(sug.hhmm)]])) + '">Напомнить</button>' +
        '<button type="button" class="btn secondary btn-inline" data-click=\'[["dismissHabitSuggestion"]]\'>Не нужно</button>' +
      '</div>' +
    '</aside>';
}

function renderDashKhatmWirdCard() {
  var slot = document.getElementById('dash-khatm-slot');
  if (!slot) return;
  if (!state || !state.settings || typeof IqraArchitecture === 'undefined' || typeof IqraArchitecture.computeKhatmWirdSummary !== 'function') {
    slot.innerHTML = '';
    slot.hidden = true;
    return;
  }
  var s = IqraArchitecture.computeKhatmWirdSummary(state.settings.khatmPlan);
  var statusTxt = s.paused
    ? ('На паузе (Узр) · стр. ' + s.currentPage + ' из 604')
    : ('Стр. ' + s.currentPage + ' · ~' + s.pagesPerDay + ' стр./день · пройдено ' + s.completedCount + ' из 604');
  slot.hidden = false;
  slot.innerHTML =
    '<section class="dash-khatm-card" aria-label="План чтения Мусхафа (Хатм)">' +
      '<div class="dkw-head">' +
        '<span class="dkw-kicker">Хатм · Мединский мусхаф</span>' +
        '<span class="dkw-pct">' + s.pct + '%</span>' +
      '</div>' +
      '<div class="dkw-meta">' + esc(statusTxt) + '</div>' +
      '<div class="hisn-progress-track"><div class="hisn-progress-fill" style="width:' + s.pct + '%"></div></div>' +
      '<div class="dkw-actions">' +
        '<button type="button" class="btn secondary btn-inline" data-click="' + escAttr(JSON.stringify([['openMushafPage', s.currentPage]])) + '">' +
          '<svg class="ico ico-sm"><use href="#i-book"/></svg>Читать стр. ' + s.currentPage +
        '</button>' +
        '<button type="button" class="btn secondary btn-inline" data-click=\'[["openMushafNavModal","khatm"]]\'>План (' + s.targetDays + ' дн.)</button>' +
      '</div>' +
    '</section>';
}

window.renderDashKhatmWirdCard = renderDashKhatmWirdCard;
window.renderDashTodayCard = renderDashTodayCard;
window.renderDashReturnBanner = renderDashReturnBanner;
window.dismissReturnBanner = dismissReturnBanner;
window.renderDashHabitSuggestion = renderDashHabitSuggestion;
window.acceptHabitSuggestion = acceptHabitSuggestion;
window.dismissHabitSuggestion = dismissHabitSuggestion;
window.dismissContextualHint = dismissContextualHint;

