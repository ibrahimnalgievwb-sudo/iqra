"use strict";

/* APP.JS */

/* ---------- XSS: escape helper (D-10) ---------- */
function escapeHtml(s) {
  if (typeof esc === 'function') return esc(s);
  return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
    return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c];
  });
}

function _appSafeVibrate(pattern) {
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
    return IqraPlatform.safeVibrate(pattern);
  }
  return false;
}

function _appSafeStoreGet(key) {
  if (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeStorage) {
    return IqraPlatform.safeStorage.getItem(key);
  }
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null; } catch (e) { return null; }
}

function _appSafeStoreSet(key, val) {
  if (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeStorage) {
    return IqraPlatform.safeStorage.setItem(key, val);
  }
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(key, val); return true; } catch (e) { return false; }
}

/* ---------- iOS DETECTION ---------- */
(function(){
  var ua = navigator.userAgent || '';
  var isIOS = /iPad|iPhone|iPod/.test(ua)
           || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS) document.documentElement.classList.add('is-ios');
})();

/* ---------- VIEWPORT RESIZE & GEOMETRY HELPER ---------- */
(function fixViewportHeight(){
  var supportsDvh = false;
  try {
    supportsDvh = (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') && CSS.supports('height', '100dvh');
  } catch(e) {}
  function syncHeight(){
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.applyViewportGeometry === 'function') {
      IqraPlatform.applyViewportGeometry();
    }
    if (supportsDvh || !document.body) return;
    if (window.visualViewport) {
      document.body.style.height = window.visualViewport.height + 'px';
    } else {
      document.body.style.height = window.innerHeight + 'px';
    }
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncHeight, { passive: true });
  }
  window.addEventListener('resize', syncHeight, { passive: true });
  window.addEventListener('orientationchange', syncHeight, { passive: true });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncHeight);
  } else {
    syncHeight();
  }
})();

/* ---------- GLOBAL STATE ---------- */
let activeId = null, editingId = null;
let activeDuaId = null, activeQuranId = null, activeQuranAyahIdx = null, activeHadithId = null, activeNightId = null;
let quranFilter = 'all';
let activeReadId = null;
let _lastScreenName = null, _lastScreenTs = null;
let _searchShowAll = false;
let searchFilters = { type: 'all', status: 'all', favorite: 'all' };
let obStep = 0; const OB_TOTAL = 4;
let deferredPrompt = null;
let memorizeItem = null, memorizeAyahs = [], memorizeStep = 0;
let memorizePhase = 'learn', memorizeRevealed = false;
let calDate = new Date();
let progTab = 'overview';
let wakeLock = null, nextToastTimer = null;
let dragEl = null, dragId = null, dragHoldTimer = null, suppressNextClick = false;
let activePathTag = null;
let pathMode = 'all';
let pathTypeFilter = 'all';
let pathShowAll = false;
let _dashQuote = null;
var _toastTimer = null;
let _pendingConfirmResolve = null;
let _reminderTimer = null;
let _progFilter = '';

/* ---------- WAKELOCK ---------- */
async function requestWakeLock() {
  try {
    if (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeWakeLock) {
      return await IqraPlatform.safeWakeLock.acquire('tasbih');
    }
    if ('wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch (e) {}
}
function releaseWakeLock() {
  try {
    if (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeWakeLock) {
      IqraPlatform.safeWakeLock.release('tasbih');
    }
    if (wakeLock) { wakeLock.release(); wakeLock = null; }
  } catch (e) {}
}

/* ---------- REMINDERS ---------- */
function checkSmartBrowserNotification() {
  if (typeof IqraSmartReminders === 'undefined' || !state || !state.settings) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  var ctx = (typeof getSmartReminderContext === 'function')
    ? getSmartReminderContext(new Date())
    : {
        now: new Date(),
        prefs: state.settings.smartReminders,
        onboarded: !!(state.migrations && state.migrations.onboarded),
        todayTotal: (state.history[todayKey()] && state.history[todayKey()].total) || 0,
        dailyGoal: state.settings.dailyGoal || 0,
        quranLearned: state.quranProgress || {}
      };
  var scenario = IqraSmartReminders.selectActiveReminder(ctx);
  if (!scenario || !IqraSmartReminders.shouldSendBrowserNotification(scenario, ctx)) return;

  state.settings.smartReminders = IqraSmartReminders.sanitizePrefs(state.settings.smartReminders);
  state.settings.smartReminders.notified[scenario.id] = IqraSmartReminders.formatDateKey(ctx.now);
  save();

  var title = scenario.notifyTitle || scenario.title;
  var body = scenario.notifyBody || scenario.hadithText;
  var actionStr = scenario.action ? (scenario.action.type + ':' + scenario.action.id) : '';
  var iconUrl = (typeof iqraResolveUrl === 'function') ? iqraResolveUrl('./assets/icons/icon-192.png') : './assets/icons/icon-192.png';
  var opts = {
    body: body,
    icon: iconUrl,
    badge: iconUrl,
    tag: 'iqra-smart-' + scenario.id,
    data: { action: actionStr }
  };

  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.ready.then(function (reg) {
      if (reg && typeof reg.showNotification === 'function') {
        return reg.showNotification(title, opts);
      }
      throw new Error('no showNotification');
    }).catch(function () {
      try {
        var n = new Notification(title, opts);
        n.addEventListener('click', function () {
          try { window.focus(); } catch (e) {}
          if (actionStr && typeof executeSmartAction === 'function') {
            var parts = actionStr.split(':');
            executeSmartAction(parts[0], parts[1]);
          }
          n.close();
        });
      } catch (e) {}
    });
  } else {
    try {
      var n = new Notification(title, opts);
      n.addEventListener('click', function () {
        try { window.focus(); } catch (e) {}
        if (actionStr && typeof executeSmartAction === 'function') {
          var parts = actionStr.split(':');
          executeSmartAction(parts[0], parts[1]);
        }
        n.close();
      });
    } catch (e) {}
  }
}

var _inappReminderTimer = null;

function _parseReminderMinutes(hhmm) {
  var m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m) return -1;
  var h = parseInt(m[1], 10);
  var min = parseInt(m[2], 10);
  if (h < 0 || h > 23 || min < 0 || min > 59) return -1;
  return h * 60 + min;
}

function isScheduledReminderDue(r, nowDate, today) {
  if (!r || !r.on) return false;
  var schedMin = _parseReminderMinutes(r.time);
  if (schedMin < 0) return false;
  if (r.lastFired === today) return false;
  var now = nowDate instanceof Date ? nowDate : new Date();
  var nowMin = now.getHours() * 60 + now.getMinutes();
  return nowMin >= schedMin && (nowMin - schedMin) <= 30;
}

window.IqraReminderHelpers = {
  isScheduledReminderDue: isScheduledReminderDue
};

function hideReminderToastBanner() {
  var existing = document.getElementById('inapp-reminder-banner');
  if (existing) existing.remove();
  if (_inappReminderTimer) { clearTimeout(_inappReminderTimer); _inappReminderTimer = null; }
}

function snoozeActiveReminder(ruleId, kind) {
  hideReminderToastBanner();
  if (!ruleId || typeof IqraRetention === 'undefined' || !state || !state.settings) return;
  var rp = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
  rp.snoozed[ruleId] = IqraRetention.computeSnoozeTargetMs(kind || '10m', new Date());
  state.settings.retentionPrefs = rp;
  save();
  var labelMap = { '10m': '10 минут', '1h': '1 час', tomorrow: 'завтра' };
  if (typeof showMarkToast === 'function') {
    showMarkToast('Напоминание отложено на ' + (labelMap[kind] || 'позже'));
  }
}

function muteReminderRule(ruleId) {
  hideReminderToastBanner();
  if (!ruleId || typeof IqraRetention === 'undefined' || !state || !state.settings) return;
  var rp = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
  rp.mutedRules[ruleId] = true;
  if (rp.snoozed && rp.snoozed[ruleId]) delete rp.snoozed[ruleId];
  state.settings.retentionPrefs = rp;
  save();
  if (typeof renderRetentionSettings === 'function') renderRetentionSettings();
  if (typeof showMarkToast === 'function') showMarkToast('Это напоминание больше не будет появляться');
}

function showReminderToastBanner(msg, actionObj) {
  if (actionObj && actionObj.deferWhileReading && typeof _isUserImmersedInReading === 'function' && _isUserImmersedInReading()) {
    return;
  }
  hideReminderToastBanner();
  if (!document.body) return;
  var wrap = document.createElement('div');
  wrap.id = 'inapp-reminder-banner';
  wrap.className = 'inapp-reminder-banner';
  wrap.setAttribute('role', 'status');
  wrap.setAttribute('aria-live', 'polite');

  var mainRow = document.createElement('div');
  mainRow.className = 'irb-main';

  var body = document.createElement('div');
  body.className = 'irb-body';

  var titleEl = document.createElement('div');
  titleEl.className = 'irb-title';
  titleEl.textContent = (actionObj && actionObj.title) ? actionObj.title : 'Напоминание · Iqra';

  var textEl = document.createElement('div');
  textEl.className = 'irb-text';
  textEl.textContent = String(msg || 'Время чтения и поминания');

  body.appendChild(titleEl);
  body.appendChild(textEl);

  var acts = document.createElement('div');
  acts.className = 'irb-actions';

  if (actionObj && actionObj.type) {
    var openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn secondary btn-inline irb-open';
    openBtn.textContent = 'Открыть';
    openBtn.addEventListener('click', function () {
      hideReminderToastBanner();
      if (typeof executeSmartAction === 'function') executeSmartAction(actionObj.type, actionObj.id || '');
    });
    acts.appendChild(openBtn);
  }

  var closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'irb-close';
  closeBtn.setAttribute('aria-label', 'Закрыть напоминание');
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', hideReminderToastBanner);
  acts.appendChild(closeBtn);

  mainRow.appendChild(body);
  mainRow.appendChild(acts);
  wrap.appendChild(mainRow);

  var ruleId = actionObj && actionObj.ruleId;
  if (ruleId) {
    var snoozeRow = document.createElement('div');
    snoozeRow.className = 'irb-snooze-row';
    [
      { kind: '10m', lbl: '+10 мин' },
      { kind: '1h', lbl: '+1 ч' },
      { kind: 'tomorrow', lbl: 'Завтра' }
    ].forEach(function (opt) {
      var sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'irb-chip';
      sb.textContent = opt.lbl;
      sb.addEventListener('click', function () { snoozeActiveReminder(ruleId, opt.kind); });
      snoozeRow.appendChild(sb);
    });
    var muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'irb-chip irb-mute';
    muteBtn.textContent = 'Не напоминать';
    muteBtn.addEventListener('click', function () { muteReminderRule(ruleId); });
    snoozeRow.appendChild(muteBtn);
    wrap.appendChild(snoozeRow);
  }

  document.body.appendChild(wrap);

  _inappReminderTimer = setTimeout(hideReminderToastBanner, 14000);
}

function checkReminders() {
  if (document.visibilityState !== 'visible') return;
  const now = new Date();
  const k = todayKey();
  var fired = false;

  if (typeof IqraRetention !== 'undefined' && state && state.settings) {
    var rp = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
    var prayerDraftOn = typeof IqraAccess !== 'undefined' && typeof IqraAccess.isDraftEnabled === 'function' && IqraAccess.isDraftEnabled('prayerTimes');
    var dueList = IqraRetention.evaluateDueReminders({
      now: now,
      reminders: state.reminders || [],
      retentionPrefs: rp,
      prayerPrefs: state.settings.prayerPrefs || {},
      enableDraftPrayer: prayerDraftOn,
      onboarded: !!(state.migrations && state.migrations.onboarded)
    });
    if (dueList.length) {
      dueList.forEach(function (item) {
        if (typeof item.index === 'number' && state.reminders[item.index]) {
          state.reminders[item.index].lastFired = k;
        }
        rp = IqraRetention.markReminderDelivered(rp, item, now, ('Notification' in window && Notification.permission === 'granted') ? 'system' : 'inapp');
        fired = true;
        showReminderToastBanner(item.body, {
          type: (item.action && item.action.type) || 'tab',
          id: (item.action && item.action.id) || 'tasbih',
          title: item.title,
          ruleId: item.ruleId
        });
        if ('Notification' in window && Notification.permission === 'granted') {
          var sys = IqraRetention.formatLockscreenCopy(item, rp);
          try { new Notification(sys.title, { body: sys.body, tag: 'iqra-' + item.ruleId }); } catch (e) {}
        }
      });
    } else {
      var weekly = IqraRetention.computeWeeklySummary({
        now: now,
        retentionPrefs: rp,
        history: state.history || {},
        quranProgress: state.quranProgress || {}
      });
      if (weekly) {
        rp.weeklySummaryLastSent = k;
        rp = IqraRetention.markReminderDelivered(rp, { dedupKey: 'weekly|' + k, body: weekly.body }, now, 'inapp');
        fired = true;
        showReminderToastBanner(weekly.body, { type: 'tab', id: 'cal', title: weekly.title, deferWhileReading: true });
      }
    }
    state.settings.retentionPrefs = rp;
  } else {
    state.reminders.forEach(r => {
      if (!isScheduledReminderDue(r, now, k)) return;
      r.lastFired = k;
      fired = true;
      const msg = r.message || 'Время зикра и чтения Корана';
      showReminderToastBanner(msg, { type: 'tab', id: 'tasbih' });
      if ('Notification' in window && Notification.permission === 'granted') {
        try { new Notification('Iqra | Читай', { body: msg }); } catch (e) {}
      }
    });
  }

  if (fired) save();
  checkSmartBrowserNotification();
}
function scheduleReminders() {
  if (_reminderTimer) clearTimeout(_reminderTimer);
  _reminderTimer = setTimeout(() => { checkReminders(); scheduleReminders(); }, 60000);
}

/* ---------- TOAST (QUEUE MAX 2 + UNDO) ---------- */
var _toastQueue = [];
var _toastActive = false;

function _renderActiveToast(entry) {
  var el = document.getElementById('toast');
  if (!el || !entry) return;
  _toastActive = true;
  if (_toastTimer) { clearTimeout(_toastTimer); _toastTimer = null; }
  el.classList.toggle('has-action', !!(entry.actionLabel && typeof entry.onAction === 'function'));
  if (entry.actionLabel && typeof entry.onAction === 'function') {
    el.innerHTML =
      '<span class="toast-msg">' + escapeHtml(entry.text) + '</span>' +
      '<button type="button" class="toast-action">' + escapeHtml(entry.actionLabel) + '</button>';
    var btn = el.querySelector('.toast-action');
    if (btn) {
      btn.addEventListener('click', function (e) {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        var cb = entry.onAction;
        entry.onAction = null;
        if (_toastTimer) { clearTimeout(_toastTimer); _toastTimer = null; }
        el.classList.remove('show', 'has-action');
        _toastActive = false;
        try { cb(); } catch (err) {}
        _drainToastQueue();
      });
    }
  } else {
    el.textContent = entry.text;
  }
  el.classList.add('show');
  _toastTimer = setTimeout(function () {
    el.classList.remove('show', 'has-action');
    _toastActive = false;
    _toastTimer = null;
    _drainToastQueue();
  }, entry.duration || 3000);
}

function _drainToastQueue() {
  if (_toastActive || !_toastQueue.length) return;
  var next = _toastQueue.shift();
  if (next) _renderActiveToast(next);
}

function showMarkToast(text, msOrOpts) {
  var el = document.getElementById('toast');
  if (!el) return;
  var o = (msOrOpts && typeof msOrOpts === 'object')
    ? msOrOpts
    : { duration: (typeof msOrOpts === 'number' && msOrOpts > 0) ? msOrOpts : 3000 };
  if (!o.essential && typeof o.onAction !== 'function') {
    try {
      var rm = document.getElementById('read-mode');
      var silence = typeof state !== 'undefined' && state && state.settings && state.settings.adabPrefs && state.settings.adabPrefs.silenceMode;
      if (silence && rm && rm.classList.contains('active')) return;
    } catch (e) {}
  }
  var entry = {
    text: String(text == null ? '' : text),
    duration: o.duration || 3000,
    actionLabel: o.actionLabel || '',
    onAction: typeof o.onAction === 'function' ? o.onAction : null
  };
  if (entry.onAction) {
    _toastQueue.length = 0;
    _renderActiveToast(entry);
    return;
  }
  if (_toastActive) {
    if (el.textContent === entry.text) return;
    if (_toastQueue.length >= 1) _toastQueue.shift();
    _toastQueue.push(entry);
    return;
  }
  _renderActiveToast(entry);
}

/* ---------- UNIFIED STATES (EMPTY / ERROR / SKELETON) ---------- */
function renderEmptyStateHtml(opts) {
  var o = opts || {};
  var icon = o.icon || '#i-search';
  var title = o.title || 'Ничего не найдено';
  var sub = o.subtitle || '';
  var actionHtml = o.actionHtml || '';
  return '<div class="empty-state" role="status">' +
    '<div class="es-icon" aria-hidden="true"><svg class="ico ico-lg"><use href="' + escapeHtml(icon) + '"/></svg></div>' +
    '<div class="es-title">' + escapeHtml(title) + '</div>' +
    (sub ? '<div class="es-sub">' + escNl(sub) + '</div>' : '') +
    (actionHtml ? '<div class="es-actions">' + actionHtml + '</div>' : '') +
  '</div>';
}

function renderErrorStateHtml(opts) {
  var o = opts || {};
  var icon = o.icon || '#i-info';
  var title = o.title || 'Не удалось загрузить';
  var sub = o.subtitle || 'Проверьте соединение и повторите попытку.';
  var retryAction = Array.isArray(o.retryAction) ? JSON.stringify(o.retryAction) : '[["reloadApp"]]';
  var retryLabel = o.retryLabel || 'Повторить';
  return '<div class="error-state" role="alert">' +
    '<div class="es-icon" aria-hidden="true"><svg class="ico ico-lg"><use href="' + escapeHtml(icon) + '"/></svg></div>' +
    '<div class="es-title">' + escapeHtml(title) + '</div>' +
    (sub ? '<div class="es-sub">' + escNl(sub) + '</div>' : '') +
    '<div class="es-actions"><button type="button" class="btn secondary btn-inline" data-click="' + escapeHtml(retryAction) + '">' + escapeHtml(retryLabel) + '</button></div>' +
  '</div>';
}

function renderSkeletonListHtml(count) {
  var n = Math.max(1, Math.min(8, parseInt(count, 10) || 3));
  var cards = [];
  for (var i = 0; i < n; i++) {
    cards.push(
      '<div class="skeleton-card" aria-hidden="true">' +
        '<div class="skeleton-line w-40"></div>' +
        '<div class="skeleton-line w-85"></div>' +
        '<div class="skeleton-line w-70"></div>' +
      '</div>'
    );
  }
  return '<div class="skeleton-list" role="status" aria-label="Загрузка">' + cards.join('') + '</div>';
}

/* ---------- MODAL / CONFIRM ---------- */
var _modalPrevFocus = null;

function _getModalFocusable(container) {
  if (!container || typeof container.querySelectorAll !== 'function') return [];
  var nodes = container.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
  var out = [];
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i];
    if (el && !el.hidden && !(el.style && el.style.display === 'none')) out.push(el);
  }
  return out;
}

function _bindModalFocusTrap() {
  if (typeof document === 'undefined' || !document.addEventListener || document._iqraModalTrapBound) return;
  document._iqraModalTrapBound = true;
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var bg = document.getElementById('modal-bg');
    var mc = document.getElementById('modal-content');
    if (!bg || !mc || !bg.classList.contains('active')) return;
    var focusables = _getModalFocusable(mc);
    if (!focusables.length) {
      e.preventDefault();
      if (typeof mc.focus === 'function') mc.focus();
      return;
    }
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !mc.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
}
_bindModalFocusTrap();

var _modalQueue = [];
var _uninitiatedModalShown = false;

function _lockBodyScroll() {
  if (typeof document !== 'undefined' && document.body && document.body.classList) {
    document.body.classList.add('has-open-modal');
  }
}

function _unlockBodyScroll() {
  if (typeof document !== 'undefined' && document.body && document.body.classList) {
    document.body.classList.remove('has-open-modal');
  }
}

function _bindModalAria(mc) {
  if (!mc || typeof mc.querySelector !== 'function') return;
  var titleEl = mc.querySelector('.modal-title, h2, h1');
  if (titleEl) {
    if (!titleEl.id) titleEl.id = 'iqra-modal-title';
    mc.setAttribute('aria-labelledby', titleEl.id);
  } else {
    mc.removeAttribute('aria-labelledby');
  }
  var descEl = mc.querySelector('.modal-sub, .muted-copy');
  if (descEl) {
    if (!descEl.id) descEl.id = 'iqra-modal-desc';
    mc.setAttribute('aria-describedby', descEl.id);
  } else {
    mc.removeAttribute('aria-describedby');
  }
}

function _resetModalShell() {
  var bg = document.getElementById('modal-bg');
  var mc = document.getElementById('modal-content');
  if (bg) {
    bg.style.backgroundColor = '';
    bg.style.backdropFilter = '';
    bg.style.webkitBackdropFilter = '';
    bg.classList.remove('is-sheet');
    bg.setAttribute('aria-hidden', bg.classList.contains('active') ? 'false' : 'true');
  }
  if (mc) {
    if (typeof IqraTajweed !== 'undefined' && typeof IqraTajweed.clearTajweedHighlights === 'function') {
      IqraTajweed.clearTajweedHighlights(mc);
    }
    mc.className = 'modal';
    mc.setAttribute('role', 'dialog');
    mc.setAttribute('aria-modal', 'true');
    mc.setAttribute('tabindex', '-1');
    mc.removeAttribute('aria-labelledby');
    mc.removeAttribute('aria-describedby');
    mc.style.removeProperty('--tafsir-scale');
    mc.style.transform = '';
    mc.scrollTop = 0;
  }
}

function closeModal(opts) { 
  if (typeof window !== 'undefined' && typeof window.__iqraHideTooltip === 'function') window.__iqraHideTooltip();
  var bg = document.getElementById('modal-bg');
  if (bg) {
    bg.classList.remove('active');
    bg.classList.remove('is-sheet');
    bg.setAttribute('aria-hidden', 'true');
  }
  _resetModalShell();
  _unlockBodyScroll();
  if (_modalPrevFocus && typeof _modalPrevFocus.focus === 'function') {
    var toFocus = _modalPrevFocus;
    _modalPrevFocus = null;
    try {
      if (!document.contains || document.contains(toFocus)) toFocus.focus();
    } catch (e) {}
  } else {
    _modalPrevFocus = null;
  }
  if (_pendingConfirmResolve) {
    const r = _pendingConfirmResolve;
    _pendingConfirmResolve = null;
    r(false);
  }
  if (_modalQueue.length && !(opts && opts.skipQueue)) {
    var queued = _modalQueue.shift();
    if (queued) {
      setTimeout(function () { showModal(queued.html, queued.opts); }, 60);
    }
  }
}

function _bindSheetGesture(mc, bg) {
  if (!mc || !bg || mc._iqraSheetGestureBound) return;
  mc._iqraSheetGestureBound = true;
  var startY = 0;
  var currentY = 0;
  var dragging = false;
  var onTouchStart = function (e) {
    if (!bg.classList.contains('is-sheet')) return;
    if (e.touches && e.touches[0]) {
      startY = e.touches[0].clientY;
      currentY = startY;
      dragging = true;
    }
  };
  var onTouchMove = function (e) {
    if (!dragging || !bg.classList.contains('is-sheet') || !e.touches || !e.touches[0]) return;
    currentY = e.touches[0].clientY;
    var delta = currentY - startY;
    if (delta > 0) {
      mc.style.transform = 'translateY(' + delta + 'px)';
    }
  };
  var onTouchEnd = function () {
    if (!dragging) return;
    dragging = false;
    if (!bg.classList.contains('is-sheet')) {
      mc.style.transform = '';
      return;
    }
    var delta = currentY - startY;
    if (delta > 80) {
      closeModal();
    } else {
      mc.style.transform = '';
    }
  };
  mc.addEventListener('touchstart', onTouchStart, { passive: true });
  mc.addEventListener('touchmove', onTouchMove, { passive: true });
  mc.addEventListener('touchend', onTouchEnd, { passive: true });
}

function showModal(html, opts) {
  opts = opts || {};
  var bg = document.getElementById('modal-bg');
  var mc = document.getElementById('modal-content');
  if (!bg || !mc) return false;
  var ob = document.getElementById('onboarding');
  if (opts.uninitiated) {
    if (_uninitiatedModalShown || bg.classList.contains('active') || (ob && ob.classList.contains('active'))) {
      return false;
    }
    _uninitiatedModalShown = true;
  }
  if (opts.queue && bg.classList.contains('active')) {
    if (_modalQueue.length < 3) _modalQueue.push({ html: html, opts: Object.assign({}, opts, { queue: false }) });
    return 'queued';
  }
  try {
    if (!_modalPrevFocus && typeof document !== 'undefined' && document.activeElement && document.activeElement !== document.body) {
      _modalPrevFocus = document.activeElement;
    }
  } catch (e) {}
  _resetModalShell();
  var bodyHtml = String(html || '');
  if (opts.variant === 'sheet') {
    bg.classList.add('is-sheet');
    mc.className = opts.className ? ('modal modal-bottom-sheet ' + opts.className) : 'modal modal-bottom-sheet';
    if (bodyHtml.indexOf('sheet-handle') === -1) {
      bodyHtml = '<div class="sheet-handle" aria-hidden="true"></div>' + bodyHtml;
    }
  } else if (opts.className) {
    mc.className = 'modal ' + opts.className;
  } else {
    mc.className = 'modal';
  }
  mc.innerHTML = bodyHtml;
  mc.setAttribute('role', 'dialog');
  mc.setAttribute('aria-modal', 'true');
  mc.setAttribute('tabindex', '-1');
  _bindModalAria(mc);
  _lockBodyScroll();
  bg.setAttribute('aria-hidden', 'false');
  bg.classList.add('active');
  if (opts.variant === 'sheet') {
    _bindSheetGesture(mc, bg);
  }
  requestAnimationFrame(function () {
    try {
      if (typeof mc.focus === 'function') mc.focus({ preventScroll: true });
    } catch (e) {
      try { if (typeof mc.focus === 'function') mc.focus(); } catch (e2) {}
    }
  });
  return true;
}

function returnToPreviousContext() {
  if (typeof dismissTafsirReturnBanner === 'function') {
    var existingBanner = document.getElementById('tafsir-return-banner');
    if (existingBanner && existingBanner.parentNode) existingBanner.parentNode.removeChild(existingBanner);
  }
  if (typeof IqraNavStack === 'undefined') {
    if (typeof history !== 'undefined' && typeof history.back === 'function') {
      history.back();
    }
    return;
  }
  var activeTab = IqraNavStack.getActiveTab();
  var snap = IqraNavStack.popSnapshot(activeTab);
  if (!snap) {
    var tabs = IqraNavStack.KNOWN_TABS;
    for (var i = 0; i < tabs.length; i++) {
      if (tabs[i] !== activeTab && IqraNavStack.peekSnapshot(tabs[i])) {
        activeTab = tabs[i];
        snap = IqraNavStack.popSnapshot(activeTab);
        break;
      }
    }
  }
  if (!snap) {
    if (typeof history !== 'undefined' && typeof history.back === 'function') {
      history.back();
    }
    return;
  }

  closeModal({ skipHistoryBack: true });

  var _restoreTabOnly = function (t) {
    if (!t) return;
    if (typeof IqraNavStack !== 'undefined') IqraNavStack.setActiveTab(t);
    if (typeof setNav === 'function') setNav(t);
    _currentNavTab = t;
  };

  if (snap.tab && snap.tab !== IqraNavStack.getActiveTab()) {
    _restoreTabOnly(snap.tab);
  }

  if (snap.isModalOrigin && snap.surah && snap.ayah && typeof openTafsirReader === 'function') {
    if (snap.screenId === 'screen-quran-detail' && snap.quranId && typeof openQuran === 'function') {
      if (snap.quranId !== activeQuranId || (snap.extra && snap.extra.hadDifferentTarget)) {
        openQuran(snap.quranId, snap.ayahIdx >= 0 ? snap.ayahIdx : null, false, { restoreScroll: snap });
      } else if (typeof showScreen === 'function') {
        showScreen('screen-quran-detail', { skipScrollReset: true });
      }
    } else if (snap.screenId && typeof showScreen === 'function') {
      showScreen(snap.screenId, { skipScrollReset: true });
    }
    openTafsirReader(snap.surah, snap.ayah, {
      tab: snap.tafsirTab || '',
      scrollTop: (snap.extra && typeof snap.extra.modalScrollTop === 'number') ? snap.extra.modalScrollTop : snap.scrollTop
    });
  } else if (snap.extra && snap.extra.fromReadMode && snap.quranId && typeof openRead === 'function') {
    openRead(snap.quranId, null, null, { skipScrollReset: true });
  } else if (snap.screenId === 'screen-quran-detail' && snap.quranId && typeof openQuran === 'function') {
    if (snap.quranId !== activeQuranId || (snap.extra && snap.extra.hadDifferentTarget)) {
      openQuran(snap.quranId, snap.ayahIdx >= 0 ? snap.ayahIdx : null, false, { restoreScroll: snap });
    } else {
      if (typeof showScreen === 'function') {
        showScreen('screen-quran-detail', { restoreScroll: snap });
      }
      var sameSplit = snap.extra && snap.extra.splitTafsir;
      if (sameSplit && sameSplit.isOpen && sameSplit.surah && sameSplit.ayah && typeof openQuranSplitTafsir === 'function') {
        openQuranSplitTafsir(sameSplit.surah, sameSplit.ayah, {
          tab: sameSplit.tab || '',
          scrollTop: typeof sameSplit.scrollTop === 'number' ? sameSplit.scrollTop : 0
        });
      }
    }
  } else if (snap.screenId && typeof showScreen === 'function') {
    showScreen(snap.screenId, { restoreScroll: snap });
  } else if (snap.quranId && typeof openQuran === 'function') {
    openQuran(snap.quranId, snap.ayahIdx >= 0 ? snap.ayahIdx : 0, false, { restoreScroll: snap });
  }

  if (typeof IqraNavStack.restoreDomPosition === 'function' && !(snap.isModalOrigin && snap.surah && snap.ayah)) {
    IqraNavStack.restoreDomPosition(snap);
  }

  if (typeof renderTafsirReturnBanner === 'function') {
    requestAnimationFrame(renderTafsirReturnBanner);
  }
}

function dismissTafsirReturnBanner() {
  if (typeof IqraNavStack !== 'undefined' && typeof IqraNavStack.dismissReturnBanner === 'function') {
    IqraNavStack.dismissReturnBanner();
  }
  var existing = document.getElementById('tafsir-return-banner');
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
}

function renderTafsirReturnBanner() {
  var existing = document.getElementById('tafsir-return-banner');
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
  if (typeof IqraNavStack === 'undefined' || typeof IqraNavStack.peekReturnBanner !== 'function') return;
  var snap = IqraNavStack.peekReturnBanner();
  if (!snap) return;

  var readActive = document.getElementById('read-mode') && document.getElementById('read-mode').classList.contains('active');
  var qDetailActive = document.getElementById('screen-quran-detail') && document.getElementById('screen-quran-detail').classList.contains('active');
  var host = readActive ? document.getElementById('read-body') : (qDetailActive ? document.getElementById('quran-detail-content') : null);
  if (!host) return;

  var prevBanner = document.getElementById('tafsir-return-banner');
  if (prevBanner && prevBanner.parentNode) prevBanner.parentNode.removeChild(prevBanner);

  var banner = document.createElement('div');
  banner.id = 'tafsir-return-banner';
  banner.className = 'tafsir-return-banner';
  banner.setAttribute('role', 'region');
  banner.setAttribute('aria-label', 'Возврат к предыдущему месту');
  var labelText = String(snap.sourceLabel || '').trim() || 'Вернуться назад';
  if (labelText === 'Назад') labelText = 'Вернуться к предыдущему месту';
  labelText = labelText.replace(/^←\s*/, '');
  labelText = '← ' + labelText;
  banner.innerHTML =
    '<button type="button" class="trb-btn" data-click=\'[["returnToPreviousContext"]]\'>' + escapeHtml(labelText) + '</button>' +
    '<button type="button" class="trb-close" aria-label="Скрыть плашку возврата" data-click=\'[["dismissTafsirReturnBanner"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>';
  host.insertBefore(banner, host.firstChild);
}

function navigateToAyahFromTafsir(surah, ayahFrom, ayahTo) {
  var sNum = parseInt(surah, 10);
  var aNum = parseInt(ayahFrom, 10) || 1;
  if (!sNum || sNum < 1 || sNum > 114) return;
  var targetId = 'q' + sNum;
  var ayahIdx = Math.max(0, aNum - 1);

  var modalBg = document.getElementById('modal-bg');
  var modalEl = document.getElementById('modal-content');
  var isTafsirModal = !!(modalBg && modalBg.classList.contains('active') && modalEl && modalEl.classList.contains('tafsir-reader-modal'));
  var readEl = document.getElementById('read-mode');
  var isReadMode = !!(readEl && readEl.classList.contains('active'));
  var activeScr = document.querySelector('.screen.active');
  var activeScrId = activeScr ? activeScr.id : 'screen-dashboard';

  var splitState = (typeof getActiveSplitTafsirState === 'function')
    ? getActiveSplitTafsirState()
    : { isOpen: false, surah: 0, ayah: 0, scrollTop: 0, tab: '' };

  var srcTargetEl = null;
  try {
    if (typeof window !== 'undefined' && window.event && window.event.target) {
      srcTargetEl = window.event.target;
    } else if (typeof document !== 'undefined' && document.activeElement) {
      srcTargetEl = document.activeElement;
    }
  } catch (e) {}

  var clickedInSplit = !!(splitState && splitState.isOpen && srcTargetEl && typeof srcTargetEl.closest === 'function' && srcTargetEl.closest('#quran-split-pane-body'));
  var inlineDetailsEl = (!clickedInSplit && !isTafsirModal && srcTargetEl && typeof srcTargetEl.closest === 'function')
    ? srcTargetEl.closest('details[data-anchor^="tafsir-"]')
    : null;
  var inlineMatch = inlineDetailsEl ? /^tafsir-(\d+)-(\d+)$/.exec(inlineDetailsEl.getAttribute('data-anchor') || '') : null;
  var inlineSurah = inlineMatch ? parseInt(inlineMatch[1], 10) : 0;
  var inlineAyah = inlineMatch ? parseInt(inlineMatch[2], 10) : 0;

  var activeTabInModal = '';
  if (isTafsirModal && modalEl && typeof modalEl.querySelector === 'function') {
    var mTab = modalEl.querySelector('.tafsir-tab.is-active[data-tab-target]');
    if (mTab) activeTabInModal = mTab.getAttribute('data-tab-target') || '';
  }
  var modalScrollEl = (isTafsirModal && typeof document !== 'undefined') ? document.getElementById('tr-scroll') : null;
  var modalScrollTop = (modalScrollEl && typeof modalScrollEl.scrollTop === 'number') ? modalScrollEl.scrollTop : 0;

  var qDetailScrollEl = (typeof document !== 'undefined') ? document.getElementById('quran-detail-content') : null;
  var qDetailScrollTop = (qDetailScrollEl && typeof qDetailScrollEl.scrollTop === 'number') ? qDetailScrollEl.scrollTop : 0;

  if (typeof IqraNavStack !== 'undefined' && typeof IqraNavStack.pushSnapshot === 'function') {
    var modalSurah = isTafsirModal && modalEl && typeof modalEl.getAttribute === 'function'
      ? (parseInt(modalEl.getAttribute('data-tafsir-surah') || '0', 10) || 0)
      : 0;
    var modalAyah = isTafsirModal && modalEl && typeof modalEl.getAttribute === 'function'
      ? (parseInt(modalEl.getAttribute('data-tafsir-ayah') || '0', 10) || 0)
      : 0;
    var srcSurah = modalSurah
      || (clickedInSplit ? splitState.surah : 0)
      || inlineSurah
      || (typeof activeReadId === 'string' && activeReadId ? parseInt(activeReadId.replace(/^q/, ''), 10) : 0)
      || (typeof activeQuranId === 'string' && activeQuranId ? parseInt(activeQuranId.replace(/^q/, ''), 10) : 0)
      || sNum;
    var srcAyah = modalAyah
      || (clickedInSplit ? splitState.ayah : 0)
      || inlineAyah
      || ((typeof activeQuranAyahIdx === 'number' && activeQuranAyahIdx >= 0) ? (activeQuranAyahIdx + 1) : 0);
    var srcLabel = srcAyah ? ('К аяту ' + srcSurah + ':' + srcAyah) : ('Назад · Сура ' + srcSurah);
    if (isTafsirModal && modalSurah && modalAyah) {
      srcLabel = 'К тафсиру ' + modalSurah + ':' + modalAyah;
    } else if (clickedInSplit && splitState.surah && splitState.ayah) {
      srcLabel = 'К тафсиру ' + splitState.surah + ':' + splitState.ayah;
    } else if (inlineSurah && inlineAyah) {
      srcLabel = 'К тафсиру ' + inlineSurah + ':' + inlineAyah;
    } else if (activeScrId === 'screen-ui-kit') {
      srcLabel = 'UI Kit · Образец тафсира';
    } else if (activeScrId === 'screen-path') {
      srcLabel = 'Назад в «Путь»';
    } else if (activeScrId === 'screen-hadith-detail') {
      srcLabel = 'Назад к хадису';
    } else if (activeScrId === 'screen-dua-detail') {
      srcLabel = 'Назад к дуа';
    } else if (activeScrId === 'screen-night-detail') {
      srcLabel = 'К ночному чтению';
    } else if (isReadMode) {
      srcLabel = 'К чтению · Сура ' + srcSurah;
    }
    var curQuranId = isReadMode ? (activeReadId || '') : (typeof activeQuranId === 'string' ? activeQuranId : '');
    var curAyahIdx = typeof activeQuranAyahIdx === 'number' ? activeQuranAyahIdx : -1;
    var savedLimit = (typeof _quranDetailLimit === 'number' && _quranDetailLimit > 0) ? _quranDetailLimit : 0;
    var origAnchor = (activeScrId === 'screen-quran-detail' && qDetailScrollTop === 0) ? '' : undefined;
    IqraNavStack.pushSnapshot({
      tab: (typeof _currentNavTab === 'string' && _currentNavTab) ? _currentNavTab : IqraNavStack.getActiveTab(),
      screenId: activeScrId,
      surah: modalSurah,
      ayah: modalAyah,
      tafsirTab: isTafsirModal ? activeTabInModal : (clickedInSplit ? splitState.tab : ''),
      quranId: curQuranId,
      ayahIdx: curAyahIdx,
      scrollContainerId: isTafsirModal ? 'tr-scroll' : (isReadMode ? 'read-body' : (activeScrId === 'screen-quran-detail' ? 'quran-detail-content' : '')),
      scrollTop: isTafsirModal ? modalScrollTop : (activeScrId === 'screen-quran-detail' && !isReadMode ? qDetailScrollTop : undefined),
      anchorId: origAnchor,
      isModalOrigin: isTafsirModal,
      sourceLabel: srcLabel,
      extra: {
        fromReadMode: isReadMode,
        toSurah: sNum,
        toAyahFrom: aNum,
        toAyahTo: parseInt(ayahTo, 10) || aNum,
        clickedInSplit: clickedInSplit,
        splitTafsir: (activeScrId === 'screen-quran-detail' && !isReadMode) ? splitState : null,
        modalScrollTop: isTafsirModal ? modalScrollTop : 0,
        quranDetailLimit: savedLimit,
        hadDifferentTarget: (targetId === curQuranId && ayahIdx !== curAyahIdx)
      }
    });
  }

  if (typeof closeModal === 'function' && modalBg && modalBg.classList.contains('active')) {
    closeModal({ skipHistoryBack: true });
  }
  if (typeof openQuran === 'function') {
    openQuran(targetId, ayahIdx);
  }
  if (typeof renderTafsirReturnBanner === 'function') {
    requestAnimationFrame(renderTafsirReturnBanner);
  }
}

function confirmAsync(title, sub, okText, cancelText) {
  return new Promise(function(resolve) {
    okText = okText || 'Подтвердить';
    cancelText = cancelText || 'Отмена';
    try {
      if (!_modalPrevFocus && typeof document !== 'undefined' && document.activeElement && document.activeElement !== document.body) {
        _modalPrevFocus = document.activeElement;
      }
    } catch (e) {}
    _resetModalShell();
    var html = '<h2>' + escapeHtml(title) + '</h2>' +
      (sub ? '<p class="modal-sub">' + escNl(sub) + '</p>' : '') +
      '<div class="modal-actions-row">' +
        '<button type="button" class="btn secondary" id="cf-cancel">' + escapeHtml(cancelText) + '</button>' +
        '<button type="button" class="btn" id="cf-ok">' + escapeHtml(okText) + '</button>' +
      '</div>';
    var modal = document.getElementById('modal-content');
    var bg = document.getElementById('modal-bg');
    modal.innerHTML = html;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('tabindex', '-1');
    _bindModalAria(modal);
    _lockBodyScroll();
    bg.setAttribute('aria-hidden', 'false');
    bg.classList.add('active');
    requestAnimationFrame(function () {
      var cancelBtn = document.getElementById('cf-cancel');
      if (cancelBtn && typeof cancelBtn.focus === 'function') cancelBtn.focus();
    });
    
    function onBgClick(e) { if (e.target === bg) done(false); }
    function onOkClick() { done(true); }
    function onCancelClick() { done(false); }
    function done(v) {
      _appSafeVibrate(10);
      _pendingConfirmResolve = null;
      bg.removeEventListener('click', onBgClick);
      var okEl = document.getElementById('cf-ok');
      var cancelEl = document.getElementById('cf-cancel');
      if (okEl) okEl.removeEventListener('click', onOkClick);
      if (cancelEl) cancelEl.removeEventListener('click', onCancelClick);
      bg.classList.remove('active');
      bg.setAttribute('aria-hidden', 'true');
      _resetModalShell();
      _unlockBodyScroll();
      if (_modalPrevFocus && typeof _modalPrevFocus.focus === 'function') {
        var toFocus = _modalPrevFocus;
        _modalPrevFocus = null;
        try {
          if (!document.contains || document.contains(toFocus)) toFocus.focus();
        } catch (e) {}
      } else {
        _modalPrevFocus = null;
      }
      resolve(v);
    }
    _pendingConfirmResolve = done;
    document.getElementById('cf-ok').addEventListener('click', onOkClick);
    document.getElementById('cf-cancel').addEventListener('click', onCancelClick);
    bg.addEventListener('click', onBgClick);
  });
}

function openDay(key) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
  const entry = state.history[key]; const [y,m,d] = key.split('-');
  let html =
    '<div class="modal-head">' +
      '<div>' +
        '<div class="modal-kicker">' + escapeHtml(formatHijri(new Date(+y, +m - 1, +d))) + '</div>' +
        '<h2 class="modal-title">' + escapeHtml(d) + '.' + escapeHtml(m) + '.' + escapeHtml(y) + '</h2>' +
      '</div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="modal-body-pad">';
  if (!entry || !entry.total) {
    html += '<p class="muted-copy" style="text-align:center;padding:12px 0">В этот день счёта не было</p>';
  } else {
    for (const [tid,cnt] of Object.entries(entry.byId)) {
      const t = getById(tid);
      const name = t ? (t.transcription || t.arabic) : 'Удалённый тасбих';
      html += '<div class="modal-row"><span>' + escapeHtml(name) + '</span><span class="num">' + escapeHtml(cnt) + '</span></div>';
    }
    html += '<div class="modal-total"><span>Всего</span><span class="num">' + escapeHtml(entry.total) + '</span></div>';
  }
  html += '<button type="button" class="btn secondary" data-click=\'[["closeModal"]]\'>Закрыть</button></div>';
  showModal(html, { variant: 'sheet' });
}

/* ---------- NAVIGATION (N1, N5, N6) ---------- */
var _BOTTOM_TABS = ['dashboard', 'quran', 'path', 'library', 'tasbih'];
var _TAB_ROOT_SCREEN = {
  dashboard: 'screen-dashboard',
  quran: 'screen-quran',
  path: 'screen-path',
  library: 'screen-library',
  tasbih: 'screen-tasbih'
};
var _currentNavTab = 'dashboard';
var _screenScrollSnapshots = {};
var _tabSession = {
  dashboard: { initialized: true, screenId: 'screen-dashboard', nightId: null, scroll: null },
  quran: { initialized: false, screenId: 'screen-quran', quranId: null, ayahIdx: null, filter: 'all', search: '', scroll: null },
  path: { initialized: false, screenId: 'screen-path', mode: 'all', tag: null, typeFilter: 'all', showAll: false, search: '', scroll: null },
  library: { initialized: false, screenId: 'screen-library', subTab: 'dua', duaFilter: 'all', hadithFilter: 'all', search: '', duaId: null, hadithId: null, scroll: null },
  tasbih: { initialized: false, screenId: 'screen-tasbih', tasbihId: null, search: '', sort: 'manual', scroll: null }
};

function _prefersReducedMotion() {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) { return false; }
}

function iqraRunTransition(fn, opts) {
  if (typeof fn !== 'function') return;
  var o = opts || {};
  if (o.useViewTransition && !_prefersReducedMotion() && typeof document !== 'undefined' && typeof document.startViewTransition === 'function') {
    try {
      document.startViewTransition(fn);
      return;
    } catch (e) {}
  }
  fn();
}

function _ownerTabForScreen(screenId) {
  if (screenId === 'screen-quran' || screenId === 'screen-quran-detail') return 'quran';
  if (screenId === 'screen-path') return 'path';
  if (screenId === 'screen-library' || screenId === 'screen-dua' || screenId === 'screen-dua-detail' || screenId === 'screen-hadith' || screenId === 'screen-hadith-detail') return 'library';
  if (screenId === 'screen-tasbih' || screenId === 'screen-counter' || screenId === 'screen-form') return 'tasbih';
  return 'dashboard';
}

function _captureScreenScroll(screenId) {
  if (!screenId || typeof document === 'undefined') return null;
  var snap = null;
  if (typeof IqraNavStack !== 'undefined' && typeof IqraNavStack.captureDomSnapshot === 'function') {
    snap = IqraNavStack.captureDomSnapshot({ screenId: screenId });
  } else {
    snap = { screenId: screenId, scrollTop: typeof window !== 'undefined' ? (window.scrollY || 0) : 0 };
  }
  _screenScrollSnapshots[screenId] = snap;
  return snap;
}

function _restoreScreenScroll(screenId, explicitSnap) {
  var snap = explicitSnap || _screenScrollSnapshots[screenId];
  if (!snap) return false;
  if (typeof IqraNavStack !== 'undefined' && typeof IqraNavStack.restoreDomPosition === 'function') {
    IqraNavStack.restoreDomPosition(snap);
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo(0, snap.scrollTop || 0);
    return true;
  }
  return false;
}

function _resetScreenScroll(screenId) {
  if (typeof IqraNavStack !== 'undefined' && typeof IqraNavStack.resolveScreenScrollContainer === 'function') {
    var host = IqraNavStack.resolveScreenScrollContainer(screenId);
    if (host && host.el) {
      var prevBehavior = host.el.style ? host.el.style.scrollBehavior : '';
      if (host.el.style) host.el.style.scrollBehavior = 'auto';
      if (typeof host.el.scrollTo === 'function') {
        try { host.el.scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { host.el.scrollTop = 0; }
      } else {
        host.el.scrollTop = 0;
      }
      if (host.el.style) host.el.style.scrollBehavior = prevBehavior;
    }
  }
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); }
  }
}

function _captureTabSessionState(tabName, screenId) {
  var sess = _tabSession[tabName];
  if (!sess) return;
  sess.initialized = true;
  sess.screenId = screenId || _TAB_ROOT_SCREEN[tabName];
  sess.scroll = _captureScreenScroll(sess.screenId);
  if (tabName === 'quran') {
    var qSearchEl = document.getElementById('quran-search');
    sess.filter = typeof quranFilter === 'string' ? quranFilter : 'all';
    sess.search = qSearchEl ? (qSearchEl.value || '') : '';
    sess.quranId = activeQuranId || null;
    sess.ayahIdx = typeof activeQuranAyahIdx === 'number' ? activeQuranAyahIdx : null;
  } else if (tabName === 'path') {
    var pSearchEl = document.getElementById('path-search');
    sess.mode = typeof pathMode === 'string' ? pathMode : 'all';
    sess.tag = activePathTag || null;
    sess.typeFilter = typeof pathTypeFilter === 'string' ? pathTypeFilter : 'all';
    sess.showAll = !!pathShowAll;
    sess.search = pSearchEl ? (pSearchEl.value || '') : '';
  } else if (tabName === 'library') {
    var lSearchEl = document.getElementById('library-search');
    sess.subTab = _activeLibraryTab || 'dua';
    sess.duaFilter = typeof _duaFilter === 'string' ? _duaFilter : 'all';
    sess.hadithFilter = typeof _hadithFilter === 'string' ? _hadithFilter : 'all';
    sess.search = lSearchEl ? (lSearchEl.value || '') : '';
    sess.duaId = activeDuaId || null;
    sess.hadithId = activeHadithId || null;
  } else if (tabName === 'tasbih') {
    var tSearchEl = document.getElementById('search');
    var tSortEl = document.getElementById('sort');
    sess.tasbihId = activeId || null;
    sess.search = tSearchEl ? (tSearchEl.value || '') : '';
    sess.sort = tSortEl ? (tSortEl.value || 'manual') : 'manual';
  } else if (tabName === 'dashboard') {
    sess.nightId = (typeof activeNightId === 'number') ? activeNightId : null;
  }
}

function showScreen(id, opts) {
  if (typeof window !== 'undefined' && typeof window.__iqraHideTooltip === 'function') window.__iqraHideTooltip();
  var o = opts || {};
  var readModeEl = document.getElementById('read-mode');
  if (readModeEl && readModeEl.classList.contains('active') && typeof closeRead === 'function') {
    closeRead({ skipHistoryBack: true });
  }
  var memModeEl = document.getElementById('memorize-mode');
  if (memModeEl && memModeEl.classList.contains('active')) {
    if (typeof closeMemorize === 'function') closeMemorize({ skipHistoryBack: true });
    else {
      memModeEl.classList.remove('active');
      memorizeItem = null;
    }
  }
  var searchOvEl = document.getElementById('search-overlay');
  if (searchOvEl && searchOvEl.classList.contains('active')) {
    if (typeof closeSearch === 'function') closeSearch({ skipHistoryBack: true });
    else searchOvEl.classList.remove('active');
  }
  var modalBgEl = document.getElementById('modal-bg');
  if (modalBgEl && modalBgEl.classList.contains('active') && !_pendingConfirmResolve) {
    closeModal({ skipHistoryBack: true });
  }
  var prevEl = document.querySelector('.screen.active');
  if (prevEl && prevEl.id && prevEl.id !== id) {
    _captureScreenScroll(prevEl.id);
  }
  if (_lastScreenName && _lastScreenTs) {
    const dur = Math.round((Date.now() - _lastScreenTs) / 1000);
    if (dur >= 2) trackEvent('duration/' + _lastScreenName, 'Экран ' + _lastScreenName + ': ' + dur + ' сек');
  }
  _lastScreenName = id; _lastScreenTs = Date.now();
  if (!o.skipSaveContext) {
    state.settings.lastScreen = id; save();
  }
  const targetEl = document.getElementById(id);
  if (!targetEl) return;
  var shouldAnimateEnter = !!(prevEl && prevEl !== targetEl && !_prefersReducedMotion());
  document.querySelectorAll('.screen').forEach(function (s) {
    if (s !== targetEl && document.activeElement && s.contains(document.activeElement) && typeof document.activeElement.blur === 'function') {
      try { document.activeElement.blur(); } catch (e) {}
    }
    s.classList.remove('active');
    s.classList.remove('is-entering');
  });
  targetEl.classList.add('active');
  if (shouldAnimateEnter) {
    targetEl.classList.add('is-entering');
    var clearEnter = function () {
      targetEl.classList.remove('is-entering');
    };
    if (typeof targetEl.addEventListener === 'function') {
      targetEl.addEventListener('animationend', clearEnter, { once: true });
    }
    setTimeout(clearEnter, 240);
  }
  const nav = document.getElementById('nav');
  const tabs = ['screen-dashboard','screen-tasbih','screen-quran','screen-night','screen-dua','screen-hadith','screen-cal','screen-path','screen-library','screen-ui-kit'];
  const isTabChrome = tabs.includes(id);
  nav.style.display = isTabChrome ? 'flex' : 'none';
  if (typeof document !== 'undefined' && document.body && document.body.classList) {
    document.body.classList.toggle('has-sidebar-nav', isTabChrome);
  }
  if (id==='screen-dashboard') setNav('dashboard');
  if (id==='screen-tasbih') setNav('tasbih');
  if (id==='screen-quran') setNav('quran');
  if (id==='screen-night') setNav('night');
  if (id==='screen-dua') setNav('dua');
  if (id==='screen-hadith') setNav('hadith');
  if (id==='screen-cal') setNav('cal');
  if (id==='screen-path') setNav('path');
  if (id==='screen-library') setNav('library');
  if (typeof IqraNavStack !== 'undefined' && typeof IqraNavStack.setActiveTab === 'function') {
    _currentNavTab = _ownerTabForScreen(id);
    IqraNavStack.setActiveTab(_currentNavTab);
  } else {
    _currentNavTab = _ownerTabForScreen(id);
  }
  var guideMap = {
    'screen-dashboard': 'dashboard',
    'screen-quran': 'quran',
    'screen-path': 'path',
    'screen-library': 'library',
    'screen-tasbih': 'tasbih',
    'screen-cal': 'cal',
    'screen-settings': 'settings'
  };
  if (id === 'screen-settings' && typeof renderSettingsArchitecture === 'function') {
    renderSettingsArchitecture();
  }
  if (guideMap[id] && typeof renderScreenGuideSlot === 'function') {
    renderScreenGuideSlot(guideMap[id]);
  }
  if (typeof trackScreenView === 'function') {
    trackScreenView(id);
  }
  if (o.restoreScroll) {
    _restoreScreenScroll(id, o.restoreScroll);
  } else if (!o.skipScrollReset) {
    _resetScreenScroll(id);
  }
  if (typeof _syncDashboardGoldenWaveOnScreen === 'function') {
    _syncDashboardGoldenWaveOnScreen(id);
  }
  if (!o.skipSaveContext) saveNavContext();
}
function setNav(tab) {
  document.querySelectorAll('.nav button').forEach(function(b) {
    var active = b.dataset.tab === tab;
    b.classList.toggle('active', active);
    if (active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}
var _activeLibraryTab = 'dua';

function renderLibraryFilterChips(tab) {
  var chipsEl = document.getElementById('library-filter-chips');
  if (!chipsEl) return;
  var curTab = tab || _activeLibraryTab || 'dua';
  if (curTab === 'mine') {
    chipsEl.innerHTML = '';
    chipsEl.style.display = 'none';
    return;
  }
  chipsEl.style.display = '';
  if (curTab === 'dua') {
    var dCur = (typeof _duaFilter === 'string' && _duaFilter) ? _duaFilter : 'all';
    var dOpts = [
      ['all', 'Все'],
      ['protection', 'Защита и рукья'],
      ['heart', 'Сердце и покаяние'],
      ['learned', 'Выученные']
    ];
    chipsEl.innerHTML = dOpts.map(function (o) {
      return '<button type="button" class="filter-chip' + (dCur === o[0] ? ' active' : '') + '" data-lib-filter="' + o[0] + '" data-click=\'[["setDuaFilter","' + o[0] + '"]]\'>' + o[1] + '</button>';
    }).join('');
  } else {
    var hCur = (typeof _hadithFilter === 'string' && _hadithFilter) ? _hadithFilter : 'all';
    var hOpts = [
      ['all', 'Все'],
      ['quran', 'О Коране'],
      ['adhkar', 'Зикр и дуа'],
      ['night', 'Перед сном'],
      ['learned', 'Изученные']
    ];
    chipsEl.innerHTML = hOpts.map(function (o) {
      return '<button type="button" class="filter-chip' + (hCur === o[0] ? ' active' : '') + '" data-lib-filter="' + o[0] + '" data-click=\'[["setHadithFilter","' + o[0] + '"]]\'>' + o[1] + '</button>';
    }).join('');
  }
}

function _syncLibraryControls(tab) {
  var inp = document.getElementById('library-search');
  var clr = document.getElementById('library-clear-btn');
  if (inp) {
    inp.placeholder = tab === 'hadith'
      ? 'Поиск по хадисам…'
      : (tab === 'mine' ? 'Поиск в моей библиотеке…' : 'Поиск по дуа…');
    if (clr) clr.style.display = (inp.value && inp.value.trim()) ? 'flex' : 'none';
  }
  renderLibraryFilterChips(tab);
}

var debouncedRenderLibrary = debounce(function () {
  var inp = document.getElementById('library-search');
  var clr = document.getElementById('library-clear-btn');
  if (clr) clr.style.display = (inp && inp.value && inp.value.trim()) ? 'flex' : 'none';
  if (_activeLibraryTab === 'hadith') {
    if (typeof renderHadithList === 'function') renderHadithList();
  } else if (_activeLibraryTab === 'mine') {
    renderLibraryMineList();
  } else {
    if (typeof renderDuaList === 'function') renderDuaList();
  }
}, 180);

function clearLibrarySearch() {
  var inp = document.getElementById('library-search');
  var clr = document.getElementById('library-clear-btn');
  if (inp) inp.value = '';
  if (clr) clr.style.display = 'none';
  if (typeof _duaFilter !== 'undefined') _duaFilter = 'all';
  if (typeof _hadithFilter !== 'undefined') _hadithFilter = 'all';
  renderLibraryFilterChips(_activeLibraryTab);
  if (_activeLibraryTab === 'hadith') {
    if (typeof renderHadithList === 'function') renderHadithList();
  } else if (_activeLibraryTab === 'mine') {
    renderLibraryMineList();
  } else {
    if (typeof renderDuaList === 'function') renderDuaList();
  }
}

function renderLibraryMineList() {
  var el = document.getElementById('library-mine-list');
  if (!el || typeof state === 'undefined' || !state) return;
  if (typeof ensureExtraHadithsLoaded === 'function') ensureExtraHadithsLoaded();
  var qEl = document.getElementById('library-search');
  var rawQ = qEl ? (qEl.value || '').trim() : '';
  var q = rawQ.toLowerCase();
  var qAr = (typeof normalizeArabic === 'function') ? normalizeArabic(q) : '';

  var _matchItem = function (it) {
    if (!it || typeof isFavorite !== 'function' || !isFavorite(it.id)) return false;
    if (!q) return true;
    var hay = [it.title, it.subtitle, it.transcription, it.translation, it.source].filter(Boolean).join(' ').toLowerCase();
    if (hay.indexOf(q) !== -1) return true;
    if (it.arabic && it.arabic.toLowerCase().indexOf(q) !== -1) return true;
    if (qAr && typeof normalizeArabic === 'function' && normalizeArabic([it.title, it.arabic, it.transcription].filter(Boolean).join(' ')).indexOf(qAr) !== -1) return true;
    return false;
  };

  var myDuas = (Array.isArray(state.duas) ? state.duas : []).filter(_matchItem);
  var myHadiths = (Array.isArray(state.hadiths) ? state.hadiths : []).filter(_matchItem);

  if (!myDuas.length && !myHadiths.length) {
    el.innerHTML = renderEmptyStateHtml({
      icon: '#i-star',
      title: q ? 'В «Моей библиотеке» ничего не найдено' : 'В «Моей библиотеке» пока пусто',
      subtitle: q
        ? 'Измените поисковый запрос или сбросьте фильтр.'
        : 'Нажмите на звезду на любом дуа или хадисе — первое нажатие добавляет в «Мою библиотеку», повторное убирает.',
      actionHtml: q
        ? '<button type="button" class="btn secondary btn-inline" data-click=\'[["clearLibrarySearch"]]\'>Сбросить поиск</button>'
        : '<button type="button" class="btn secondary btn-inline" data-click=\'[["setLibraryTab","dua"]]\'>Выбрать дуа</button> <button type="button" class="btn secondary btn-inline" data-click=\'[["setLibraryTab","hadith"]]\'>Выбрать хадисы</button>'
    });
    return;
  }

  var _buildLibCard = function (item, kind) {
    var openFn = kind === 'dua' ? 'openDua' : 'openHadith';
    var arPrev = typeof excerptArabicWords === 'function' ? excerptArabicWords(item.arabic, 11, 52) : String(item.arabic || '').split('\n')[0];
    var trnPrev = typeof excerptTextWords === 'function' ? excerptTextWords(item.translation, 125) : String(item.translation || '').split('\n').slice(0, 2).join(' ');
    var subHtml = item.subtitle ? '<div class="c-sub">' + escapeHtml(item.subtitle) + '</div>' : '';
    var arHtml = arPrev ? '<div class="c-ar ar-font" dir="rtl" lang="ar">' + escapeHtml(arPrev) + '</div>' : '';
    var starBtn = '<button type="button" class="star-btn active" aria-label="Убрать из избранного: ' + escAttr(item.title) + '" data-click="' + escAttr(JSON.stringify(['@stop', ['starClick', { $: 'event' }, String(item.id), 'mine']])) + '"><svg class="ico"><use href="#i-star-filled"/></svg></button>';
    return '<div class="content-card" data-anchor="' + kind + '-card-' + escAttr(item.id) + '" role="button" tabindex="0" data-click="' + escAttr(JSON.stringify([[openFn, String(item.id)]])) + '">' +
      starBtn +
      '<div class="c-title">' + escapeHtml(item.title) + '</div>' +
      subHtml + arHtml +
      '<div class="c-tr">' + escapeHtml(trnPrev) + '</div>' +
    '</div>';
  };

  var html = '';
  if (myDuas.length) {
    html += '<div class="my-personal-section-title">Избранные дуа (' + myDuas.length + ')</div>' +
      myDuas.map(function (d) { return _buildLibCard(d, 'dua'); }).join('');
  }
  if (myHadiths.length) {
    html += '<div class="my-personal-section-title">Избранные хадисы (' + myHadiths.length + ')</div>' +
      myHadiths.map(function (h) { return _buildLibCard(h, 'hadith'); }).join('');
  }
  el.innerHTML = html;
}

function setLibraryTab(tab) {
  _activeLibraryTab = (tab === 'hadith' || tab === 'mine') ? tab : 'dua';
  var dTab = document.getElementById('lib-tab-dua');
  var hTab = document.getElementById('lib-tab-hadith');
  var mTab = document.getElementById('lib-tab-mine');
  var dList = document.getElementById('library-dua-list');
  var hList = document.getElementById('library-hadith-list');
  var mList = document.getElementById('library-mine-list');
  if (dTab) dTab.classList.toggle('active', _activeLibraryTab === 'dua');
  if (hTab) hTab.classList.toggle('active', _activeLibraryTab === 'hadith');
  if (mTab) mTab.classList.toggle('active', _activeLibraryTab === 'mine');
  if (dList) dList.style.display = _activeLibraryTab === 'dua' ? 'flex' : 'none';
  if (hList) hList.style.display = _activeLibraryTab === 'hadith' ? 'flex' : 'none';
  if (mList) mList.style.display = _activeLibraryTab === 'mine' ? 'flex' : 'none';
  _syncLibraryControls(_activeLibraryTab);
  if (_activeLibraryTab === 'dua') renderDuaList();
  else if (_activeLibraryTab === 'hadith') renderHadithList();
  else renderLibraryMineList();
}
async function switchTab(tab, opts) {
  if (typeof window !== 'undefined' && typeof window.__iqraHideTooltip === 'function') window.__iqraHideTooltip();
  var o = opts || {};
  trackEvent('tab/' + tab, 'Вкладка: ' + tab);
  _appSafeVibrate(10);

  if (tab === 'cal') {
    var activeScrCal = document.querySelector('.screen.active');
    if (activeScrCal && activeScrCal.id && _BOTTOM_TABS.indexOf(_ownerTabForScreen(activeScrCal.id)) !== -1) {
      _captureTabSessionState(_ownerTabForScreen(activeScrCal.id), activeScrCal.id);
    }
    calDate = new Date();
    renderProgress();
    showScreen('screen-cal', o);
    return;
  }

  var curEl = document.querySelector('.screen.active');
  var curScreenId = curEl ? curEl.id : 'screen-dashboard';
  var curOwnerTab = _ownerTabForScreen(curScreenId);
  var rootScreen = _TAB_ROOT_SCREEN[tab];
  var isBottomTab = _BOTTOM_TABS.indexOf(tab) !== -1;

  if (isBottomTab && curOwnerTab === tab && !o.forcePreserve) {
    // Re-tap on already active tab: pop back to root screen (preserving list scroll if returning from detail)
    var readEl = document.getElementById('read-mode');
    var memEl = document.getElementById('memorize-mode');
    var hasOverlay = !!((readEl && readEl.classList.contains('active')) || (memEl && memEl.classList.contains('active')));
    if (hasOverlay || curScreenId !== rootScreen) {
      if (tab === 'quran') {
        activeQuranId = null; activeQuranAyahIdx = null;
        if (typeof renderQuranList === 'function') renderQuranList();
      } else if (tab === 'library') {
        activeDuaId = null; activeHadithId = null;
        setLibraryTab(_activeLibraryTab || 'dua');
      } else if (tab === 'tasbih') {
        if (activeId && typeof saveNow === 'function') saveNow();
        activeId = null; releaseWakeLock();
        if (typeof renderTasbih === 'function') renderTasbih();
      } else if (tab === 'dashboard') {
        activeNightId = null;
        if (typeof renderDashboard === 'function') renderDashboard();
      } else if (tab === 'path') {
        if (typeof renderPath === 'function') renderPath();
      }
      _tabSession[tab].screenId = rootScreen;
      showScreen(rootScreen, { restoreScroll: _screenScrollSnapshots[rootScreen] });
      return;
    }
    // Already at root: scroll to top cleanly
    _resetScreenScroll(rootScreen);
    _screenScrollSnapshots[rootScreen] = null;
    if (_tabSession[tab]) _tabSession[tab].scroll = null;
    return;
  }

  if (isBottomTab && curOwnerTab !== tab) {
    _captureTabSessionState(curOwnerTab, curScreenId);
  }

  var sess = _tabSession[tab];
  if (isBottomTab && sess && sess.initialized && !o.resetTab) {
    if (tab === 'dashboard') {
      if (sess.screenId === 'screen-night-detail' && typeof sess.nightId === 'number' && typeof openNight === 'function') {
        openNight(sess.nightId, { restoreScroll: sess.scroll });
      } else if (sess.screenId === 'screen-night' && typeof renderNightList === 'function') {
        renderNightList();
        showScreen('screen-night', { restoreScroll: sess.scroll });
      } else if (sess.screenId === 'screen-settings') {
        showScreen('screen-settings', { restoreScroll: sess.scroll });
      } else if (sess.screenId === 'screen-cal' && typeof renderProgress === 'function') {
        renderProgress();
        showScreen('screen-cal', { restoreScroll: sess.scroll });
      } else {
        renderDashboard();
        showScreen('screen-dashboard', { restoreScroll: sess.scroll });
      }
      return;
    }

    if (tab === 'quran') {
      quranFilter = sess.filter || 'all';
      var qSearchInp = document.getElementById('quran-search');
      if (qSearchInp) qSearchInp.value = sess.search || '';
      document.querySelectorAll('[data-q-filter]').forEach(function (b) {
        b.classList.toggle('active', b.dataset.qFilter === quranFilter);
      });
      if (sess.screenId === 'screen-quran-detail' && sess.quranId && typeof openQuran === 'function') {
        openQuran(sess.quranId, sess.ayahIdx, false, { restoreScroll: sess.scroll });
      } else {
        if (typeof renderQuranList === 'function') renderQuranList();
        showScreen('screen-quran', { restoreScroll: sess.scroll });
      }
      return;
    }

    if (tab === 'path') {
      pathMode = sess.mode || 'all';
      activePathTag = sess.tag || null;
      pathTypeFilter = sess.typeFilter || 'all';
      pathShowAll = !!sess.showAll;
      var pInp = document.getElementById('path-search');
      if (pInp) pInp.value = sess.search || '';
      if (typeof renderPath === 'function') renderPath();
      showScreen('screen-path', { restoreScroll: sess.scroll });
      return;
    }

    if (tab === 'library') {
      if (typeof _duaFilter !== 'undefined') _duaFilter = sess.duaFilter || 'all';
      if (typeof _hadithFilter !== 'undefined') _hadithFilter = sess.hadithFilter || 'all';
      var lInp = document.getElementById('library-search');
      if (lInp) lInp.value = sess.search || '';
      setLibraryTab(sess.subTab || 'dua');
      if (sess.screenId === 'screen-dua-detail' && sess.duaId && typeof openDua === 'function') {
        openDua(sess.duaId, { restoreScroll: sess.scroll });
      } else if (sess.screenId === 'screen-hadith-detail' && sess.hadithId && typeof openHadith === 'function') {
        openHadith(sess.hadithId, { restoreScroll: sess.scroll });
      } else {
        showScreen('screen-library', { restoreScroll: sess.scroll });
      }
      return;
    }

    if (tab === 'tasbih') {
      var tInp = document.getElementById('search');
      var tSort = document.getElementById('sort');
      if (tInp) tInp.value = sess.search || '';
      if (tSort && sess.sort) tSort.value = sess.sort;
      if (sess.screenId === 'screen-counter' && sess.tasbihId && typeof openCounter === 'function') {
        openCounter(sess.tasbihId, { restoreScroll: sess.scroll });
      } else {
        renderTasbih();
        showScreen('screen-tasbih', { restoreScroll: sess.scroll });
      }
      return;
    }
  }

  if (sess) sess.initialized = true;

  if (tab === 'dashboard') {
    renderDashboard();
    showScreen('screen-dashboard', o);
  }
  else if (tab === 'tasbih') {
    renderTasbih();
    showScreen('screen-tasbih', o);
  }
  else if (tab === 'quran') {
    setQuranFilter('all');
    showScreen('screen-quran', o);
  }
  else if (tab === 'path') {
    activePathTag = null;
    pathMode = 'all';
    pathTypeFilter = 'all';
    pathShowAll = false;
    const inp = document.getElementById('path-search');
    if (inp) inp.value = '';
    if (typeof trackUmamiEvent === 'function') {
      trackUmamiEvent('path_opened', { source: 'nav_tab', mode: 'all', hasFilter: false });
    }
    renderPath();
    showScreen('screen-path', o);
  }
  else if (tab === 'library') {
    setLibraryTab('dua');
    showScreen('screen-library', o);
  }
}

function _captureReadingSnapshotInto(ctx) {
  try {
    var rm = (typeof document !== 'undefined') ? document.getElementById('read-mode') : null;
    var readOpen = !!(rm && rm.classList && rm.classList.contains('active'));
    var rb = (typeof document !== 'undefined') ? document.getElementById('read-body') : null;
    if (readOpen && typeof activeReadId === 'string' && activeReadId) {
      var scrollTop = rb ? Math.max(0, Math.round(rb.scrollTop || 0)) : 0;
      var aIdx = (typeof currentAyahIdx === 'function') ? Math.max(0, currentAyahIdx()) : 0;
      var isMushaf = activeReadId.indexOf('mushaf:p') === 0;
      var mushafPage = isMushaf
        ? (parseInt(activeReadId.replace('mushaf:p', ''), 10) || (typeof _activeMushafPage === 'number' ? _activeMushafPage : 1))
        : 0;
      if (state && state.settings) {
        if (!state.settings.readScrolls || typeof state.settings.readScrolls !== 'object') state.settings.readScrolls = {};
        if (!state.settings.readAyah || typeof state.settings.readAyah !== 'object') state.settings.readAyah = {};
        state.settings.readScrolls[activeReadId] = scrollTop;
        if (!isMushaf) state.settings.readAyah[activeReadId] = aIdx;
      }
      ctx.readOpen = true;
      ctx.readId = activeReadId;
      ctx.readAyahIdx = isMushaf ? 0 : aIdx;
      ctx.readScrollTop = scrollTop;
      ctx.readViewMode = isMushaf ? 'mushaf' : 'surah';
      ctx.mushafPage = mushafPage;
    } else {
      ctx.readOpen = false;
      ctx.readId = null;
      ctx.readAyahIdx = 0;
      ctx.readScrollTop = 0;
      ctx.readViewMode = 'surah';
      ctx.mushafPage = 0;
    }
  } catch (e) {}
  return ctx;
}

function saveNavContext(opts) {
  if (!state || !state.settings) return;
  var activeScreenEl = (typeof document !== 'undefined') ? document.querySelector('.screen.active') : null;
  var ctx = _captureReadingSnapshotInto({
    screen: activeScreenEl ? activeScreenEl.id : 'screen-dashboard',
    quranId: (typeof activeQuranId !== 'undefined' && activeQuranId) ? activeQuranId : null,
    duaId: (typeof activeDuaId !== 'undefined' && activeDuaId) ? activeDuaId : null,
    hadithId: (typeof activeHadithId !== 'undefined' && activeHadithId) ? activeHadithId : null,
    tasbihId: (typeof activeId !== 'undefined' && activeId) ? activeId : null,
    nightId: (typeof activeNightId === 'number') ? activeNightId : null,
    memOpen: !!((typeof document !== 'undefined') && document.getElementById('memorize-mode') && document.getElementById('memorize-mode').classList.contains('active')),
    memId: (typeof memorizeItem !== 'undefined' && memorizeItem) ? memorizeItem.id : null,
    memStep: (typeof memorizeStep !== 'undefined' && memorizeStep) ? memorizeStep : 0,
    memPhase: (typeof memorizePhase !== 'undefined' && memorizePhase) ? memorizePhase : 'learn',
    ts: Date.now()
  });
  state.settings.lastScreen = ctx.screen;
  state.settings.lastScreenContext = ctx;
  if (opts && opts.immediate && typeof saveNow === 'function') saveNow();
  else if (typeof save === 'function') save();
}

function _persistActiveReadingSnapshot() {
  if (typeof window !== 'undefined' && window.__iqraResetInProgress) return;
  if (!state || !state.settings) return;
  saveNavContext({ immediate: true });
}
window._persistActiveReadingSnapshot = _persistActiveReadingSnapshot;

function restoreNav() {
  var savedCtx = (typeof state !== 'undefined' && state && state.settings && state.settings.lastScreenContext && typeof state.settings.lastScreenContext === 'object')
    ? Object.assign({}, state.settings.lastScreenContext)
    : null;
  renderDashboard();
  showScreen('screen-dashboard', { skipSaveContext: true });
  try {
    if (typeof window !== 'undefined') {
      var qs = new URLSearchParams(location.search || '');
      if (qs.get('widget') || qs.get('smart_action') || qs.get('continue') === '1' || qs.get('tab') || qs.get('reset') === '1') {
        return;
      }
      if (location.hash && location.hash.indexOf('#/') === 0) return;
    }
    if (!state || !state.migrations || !state.migrations.onboarded) return;
    var ctx = savedCtx;
    if (!ctx || typeof ctx !== 'object') return;
    if (ctx.readOpen && ctx.readId) {
      if ((ctx.readViewMode === 'mushaf' || String(ctx.readId).indexOf('mushaf:p') === 0) && typeof openMushafPage === 'function') {
        var mPage = ctx.mushafPage || parseInt(String(ctx.readId).replace('mushaf:p', ''), 10) || 1;
        setTimeout(function () {
          openMushafPage(mPage, null, { exactScroll: (typeof ctx.readScrollTop === 'number' && ctx.readScrollTop >= 0) ? ctx.readScrollTop : 0 });
        }, 0);
        return;
      }
      if (typeof getQuranById === 'function' && getQuranById(ctx.readId) && typeof openRead === 'function') {
        var targetIdx = (typeof ctx.readAyahIdx === 'number' && ctx.readAyahIdx >= 0)
          ? ctx.readAyahIdx
          : ((state.settings.readAyah && typeof state.settings.readAyah[ctx.readId] === 'number') ? state.settings.readAyah[ctx.readId] : 0);
        var exactScroll = (typeof ctx.readScrollTop === 'number' && ctx.readScrollTop >= 0)
          ? ctx.readScrollTop
          : ((state.settings.readScrolls && typeof state.settings.readScrolls[ctx.readId] === 'number') ? state.settings.readScrolls[ctx.readId] : undefined);
        setTimeout(function () {
          openRead(ctx.readId, targetIdx, null, {
            instant: true,
            exactScroll: (typeof exactScroll === 'number' && exactScroll > 0) ? exactScroll : undefined
          });
        }, 0);
        return;
      }
    }
    if (ctx.screen === 'screen-quran-detail' && ctx.quranId && typeof openQuran === 'function' && typeof getQuranById === 'function' && getQuranById(ctx.quranId)) {
      var savedAyah = (state.settings.readAyah && typeof state.settings.readAyah[ctx.quranId] === 'number') ? state.settings.readAyah[ctx.quranId] : null;
      openQuran(ctx.quranId, savedAyah);
      return;
    }
    if (ctx.screen === 'screen-dua-detail' && ctx.duaId && typeof openDua === 'function' && typeof getDuaById === 'function' && getDuaById(ctx.duaId)) {
      openDua(ctx.duaId);
      return;
    }
    if (ctx.screen === 'screen-hadith-detail' && ctx.hadithId && typeof openHadith === 'function' && typeof getHadithById === 'function' && getHadithById(ctx.hadithId)) {
      openHadith(ctx.hadithId);
      return;
    }
    if (ctx.screen === 'screen-counter' && ctx.tasbihId && typeof openCounter === 'function' && typeof getById === 'function' && getById(ctx.tasbihId)) {
      openCounter(ctx.tasbihId);
      return;
    }
    if (ctx.screen === 'screen-night-detail' && typeof ctx.nightId === 'number' && typeof openNight === 'function') {
      openNight(ctx.nightId);
      return;
    }
    var tabMap = {
      'screen-quran': 'quran',
      'screen-path': 'path',
      'screen-library': 'library',
      'screen-tasbih': 'tasbih',
      'screen-night': 'night',
      'screen-cal': 'cal'
    };
    if (ctx.screen && tabMap[ctx.screen] && typeof switchTab === 'function') {
      switchTab(tabMap[ctx.screen]);
    }
  } catch (e) {}
}

function goHome() { if (activeId) saveNow(); activeId=null; releaseWakeLock(); renderDashboard(); showScreen('screen-dashboard'); }
/* ---------- DEBUG ---------- */
var _debugTapCount = 0;
var _debugTapTimer = null;
var _devTokenClientPromise = null;
function _ensureDevTokenClient() {
  if (typeof window !== 'undefined' && window.IqraDevTokenClient) {
    return Promise.resolve(window.IqraDevTokenClient);
  }
  if (_devTokenClientPromise) return _devTokenClientPromise;
  _devTokenClientPromise = new Promise(function (resolve, reject) {
    var s = document.createElement('script');
    s.type = 'module';
    s.src = './js/core/dev-token-client.js';
    s.async = true;
    s.onload = function () {
      if (window.IqraDevTokenClient) resolve(window.IqraDevTokenClient);
      else reject(new Error('dev-token-client init failed'));
    };
    s.onerror = function () {
      _devTokenClientPromise = null;
      reject(new Error('Failed to load dev-token-client'));
    };
    document.head.appendChild(s);
  });
  return _devTokenClientPromise;
}
window._ensureDevTokenClient = _ensureDevTokenClient;

function initDebugMode() {
  try {
    try { localStorage.removeItem('iqra_debug'); } catch (e) {}
    var active = (typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.isDeveloperMode === 'function')
      ? IqraDevAccess.isDeveloperMode()
      : false;
    document.documentElement.classList.toggle('is-debug', active);
    var fab = document.getElementById('debug-fab');
    if (fab) fab.classList.toggle('visible', active);
    if (typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.hasStoredSessionRef === 'function' && IqraDevAccess.hasStoredSessionRef()) {
      _ensureDevTokenClient().then(function (client) {
        if (client && typeof client.verifyStoredSession === 'function') {
          client.verifyStoredSession();
        }
      }).catch(function () {});
    }
  } catch (e) {}
}

function openDevAccessModal() {
  _ensureDevTokenClient().then(function (client) {
    if (client && typeof client.openModal === 'function') client.openModal();
  }).catch(function () {
    if (typeof showMarkToast === 'function') showMarkToast('Не удалось загрузить модуль проверки токена', 3000);
  });
}
window.openDevAccessModal = openDevAccessModal;

function signInDevAccessGoogle() {
  _ensureDevTokenClient().then(function (c) { c.handleSignIn(); }).catch(function () {});
}
window.signInDevAccessGoogle = signInDevAccessGoogle;

function signOutDevAccessGoogle() {
  _ensureDevTokenClient().then(function (c) { c.handleSignOut(); }).catch(function () {});
}
window.signOutDevAccessGoogle = signOutDevAccessGoogle;

function submitDevTokenForm() {
  _ensureDevTokenClient().then(function (c) { c.handleSubmit(); }).catch(function () {});
}
window.submitDevTokenForm = submitDevTokenForm;

function deactivateDevDevice() {
  _ensureDevTokenClient().then(function (c) { c.handleDeactivateSelf(); }).catch(function () {});
}
window.deactivateDevDevice = deactivateDevDevice;

function revokeDevDeviceSlot(deviceId) {
  _ensureDevTokenClient().then(function (c) { c.handleRevokeDevice(deviceId); }).catch(function () {});
}
window.revokeDevDeviceSlot = revokeDevDeviceSlot;

function toggleDevTokenActive(nextActive) {
  _ensureDevTokenClient().then(function (c) { c.handleToggleTokenActive(!!nextActive); }).catch(function () {});
}
window.toggleDevTokenActive = toggleDevTokenActive;

function toggleDevTokenVisibility() {
  var inp = document.getElementById('dt-token-input');
  if (!inp) return;
  inp.type = inp.type === 'password' ? 'text' : 'password';
}
window.toggleDevTokenVisibility = toggleDevTokenVisibility;

function disableDeveloperMode() {
  if (typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.hasStoredSessionRef === 'function' && IqraDevAccess.hasStoredSessionRef()) {
    _ensureDevTokenClient().then(function (c) {
      return c.releaseDeviceSlot(null);
    }).catch(function () {
      if (typeof IqraDevAccess !== 'undefined') IqraDevAccess.disableDeveloperMode();
    }).finally(function () {
      if (typeof renderSettingsArchitecture === 'function') renderSettingsArchitecture();
      if (typeof showMarkToast === 'function') showMarkToast('Доступ разработчика отключён, слот освобождён', 3000);
    });
    return;
  }
  try {
    if (typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.disableDeveloperMode === 'function') {
      IqraDevAccess.disableDeveloperMode();
    } else {
      localStorage.removeItem('iqra_debug');
    }
  } catch (e) {}
  document.documentElement.classList.remove('is-debug');
  var fab = document.getElementById('debug-fab');
  if (fab) fab.classList.remove('visible');
  if (typeof renderSettingsArchitecture === 'function') renderSettingsArchitecture();
  if (typeof showMarkToast === 'function') showMarkToast('Режим разработчика выключен', 3000);
}
window.disableDeveloperMode = disableDeveloperMode;

function unlockDebugModeTap() {
  _debugTapCount++;
  if (_debugTapTimer) clearTimeout(_debugTapTimer);
  _debugTapTimer = setTimeout(function () { _debugTapCount = 0; }, 3000);
  if (_debugTapCount >= 5) {
    _debugTapCount = 0;
    openDevAccessModal();
  }
}
window.unlockDebugModeTap = unlockDebugModeTap;
function showDebugResult(text) {
  var ov = document.getElementById('debug-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'debug-overlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-label', 'Диагностика таджвида');
    var pre = document.createElement('pre');
    pre.id = 'debug-output';
    ov.appendChild(pre);
    var actions = document.createElement('div');
    actions.id = 'debug-actions';
    actions.innerHTML = '<button class="btn secondary" data-click=\'[["copyDebugOutput"]]\'>Скопировать</button>' +
      '<button class="btn" data-click=\'[["runTajweedDiagnostics"]]\'>Запустить</button>' +
      '<button class="btn secondary" data-click=\'[["@removeClass","debug-overlay","active"]]\'>Закрыть</button>';
    ov.appendChild(actions);
    document.body.appendChild(ov);
  }
  var out = document.getElementById('debug-output');
  if (out) out.textContent = text;
  ov.classList.add('active');
}
function copyDebugOutput() {
  var out = document.getElementById('debug-output');
  if (out) copyToClipboard(out.textContent || '');
}
async function runTajweedDiagnostics() {
  showDebugResult('Идёт проверка...\n\nЗапрос к API. Подождите 5–10 секунд.');
  var out = [];
  out.push('=== TAJWEED DIAGNOSTICS ===');
  out.push('Time: ' + new Date().toISOString());
  out.push('UA: ' + navigator.userAgent);
  out.push('standalone: ' + window.matchMedia('(display-mode: standalone)').matches);
  out.push('SW controller: ' + (navigator.serviceWorker && navigator.serviceWorker.controller ? 'yes' : 'no'));
  out.push('');

  var url = 'https://api.alquran.cloud/v1/surah/112/quran-tajweed';
  out.push('--- 1. FETCH ---');
  out.push('URL: ' + url);
  var t0 = performance.now();
  var text = '';
  try {
    var res = await fetch(url, { cache: 'no-store' });
    var t1 = performance.now();
    out.push('HTTP status: ' + res.status + ' (' + Math.round(t1 - t0) + ' ms)');
    if (!res.ok) {
      out.push('ERROR: non-OK response');
      showDebugResult(out.join('\n'));
      return;
    }
    var json = await res.json();
    var ayahs = json && json.data && json.data.ayahs;
    if (!ayahs || !ayahs.length) {
      out.push('ERROR: no ayahs in response');
      out.push('Raw (first 300): ' + JSON.stringify(json).slice(0, 300));
      showDebugResult(out.join('\n'));
      return;
    }
    text = ayahs[0].text || '';
    out.push('Ayahs received: ' + ayahs.length);
    out.push('First ayah length: ' + text.length);
    out.push('First ayah raw (first 300 chars):');
    out.push(text.slice(0, 300));
    out.push('');
  } catch(e) {
    out.push('FETCH ERROR: ' + (e && e.message ? e.message : String(e)));
    showDebugResult(out.join('\n'));
    return;
  }

  out.push('--- 2. PARSER ---');
  out.push('Contains [code[ pattern: ' + /\[([a-zA-Z])(?::\d+)?\[/.test(text));
  out.push('Contains <tajweed pattern: ' + /<tajweed/i.test(text));
  var result;
  try {
    result = renderTajweedHtml(text);
  } catch(e) {
    out.push('PARSER ERROR: ' + (e && e.message ? e.message : String(e)));
    showDebugResult(out.join('\n'));
    return;
  }
  out.push('Parsed HTML length: ' + result.text.length);
  out.push('Parsed HTML (first 300 chars):');
  out.push(result.text.slice(0, 300));
  out.push('Rules HTML present: ' + (result.rules ? 'yes' : 'no'));
  out.push('');

  out.push('--- 3. DOM/CSS ---');
  var testDiv = document.createElement('div');
  testDiv.className = 'read-ayah-ar ar-font';
  testDiv.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;';
  testDiv.innerHTML = result.text;
  document.body.appendChild(testDiv);
  try {
    var parentCs = getComputedStyle(testDiv);
    out.push('Parent color: ' + parentCs.color);
    out.push('Parent -webkit-text-fill-color: ' + (parentCs.webkitTextFillColor || 'n/a'));
    out.push('Parent -webkit-background-clip: ' + (parentCs.webkitBackgroundClip || 'n/a'));
    out.push('Parent background-image: ' + (parentCs.backgroundImage || 'none').slice(0, 80));
    var spans = testDiv.querySelectorAll('span[class^="tajweed-"]');
    out.push('Tajweed spans found: ' + spans.length);
    if (spans.length) {
      var s = spans[0];
      var cs = getComputedStyle(s);
      out.push('First span class: ' + s.className);
      out.push('First span color: ' + cs.color);
      out.push('First span -webkit-text-fill-color: ' + (cs.webkitTextFillColor || 'n/a'));
    } else {
      out.push('!! NO span[class^="tajweed-"] — парсер не создал теги');
    }
  } catch(e) {
    out.push('DOM ERROR: ' + (e && e.message ? e.message : String(e)));
  } finally {
    testDiv.remove();
  }
  out.push('');
  out.push('=== END ===');
  showDebugResult(out.join('\n'));
}

function runPwaDiagnostics() {
  var geo = (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.applyViewportGeometry === 'function')
    ? IqraPlatform.applyViewportGeometry()
    : { mode: 'unknown', envTop: 0, systemGap: 0, safeTop: '0px', resolvedSafeTopPx: 0, isStandalone: _isStandaloneInstalled(), insets: { top: 0, right: 0, bottom: 0, left: 0 } };
  var vv = window.visualViewport ? {
    width: Math.round(window.visualViewport.width),
    height: Math.round(window.visualViewport.height),
    offsetTop: Math.round(window.visualViewport.offsetTop || 0),
    scale: window.visualViewport.scale || 1
  } : null;
  var metaTc = document.querySelector('meta[name="theme-color"]');
  var activeHeader = document.querySelector('#read-mode.active > .fs-header, .screen.active > .header');
  var bodyRect = document.body ? document.body.getBoundingClientRect() : null;
  var headerRect = activeHeader ? activeHeader.getBoundingClientRect() : null;
  var headerCs = activeHeader ? getComputedStyle(activeHeader) : null;
  var htmlCs = getComputedStyle(document.documentElement);
  var bodyCs = document.body ? getComputedStyle(document.body) : null;
  var displayMode = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    ? 'standalone'
    : ((window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) ? 'fullscreen' : 'browser');
  var persistStatus = (typeof IqraIdbMirror !== 'undefined' && typeof IqraIdbMirror.getPersistStatus === 'function')
    ? IqraIdbMirror.getPersistStatus()
    : 'n/a';
  var hasCorrupted = false;
  try { hasCorrupted = !!_appSafeStoreGet('iqra_corrupted_backup'); } catch (e) {}

  var lines = [
    '=== IQRA PWA DIAGNOSTICS ===',
    'Time: ' + new Date().toISOString(),
    'Version: ' + (window.IQRA_VERSION || 'unknown') + ' (hash: ' + (window.IQRA_BUILD_HASH || 'n/a') + ')',
    'SchemaVersion: ' + (typeof state !== 'undefined' && state ? state.schemaVersion : 'n/a'),
    'Platform: ' + _detectInstallPlatform() + ' | display-mode: ' + displayMode + ' | navigator.standalone: ' + !!(navigator && navigator.standalone === true),
    'Geometry: data-geometry=' + geo.mode + ' | --safe-top=' + geo.safeTop + ' (' + geo.resolvedSafeTopPx + 'px) | systemGap=' + geo.systemGap + 'px',
    'env(safe-area-inset): T=' + Math.round(geo.insets.top) + ' R=' + Math.round(geo.insets.right) + ' B=' + Math.round(geo.insets.bottom) + ' L=' + Math.round(geo.insets.left),
    'Window inner: ' + window.innerWidth + 'x' + window.innerHeight + ' | Screen: ' + screen.width + 'x' + screen.height,
    'visualViewport: ' + (vv ? (vv.width + 'x' + vv.height + ' offsetTop=' + vv.offsetTop + ' scale=' + vv.scale) : 'n/a'),
    'Theme: data-theme=' + (document.documentElement.getAttribute('data-theme') || 'none') + ' | theme-color=' + (metaTc ? metaTc.getAttribute('content') : 'none'),
    'Computed BG: html=' + htmlCs.backgroundColor + ' | body=' + (bodyCs ? bodyCs.backgroundColor : 'n/a'),
    'Body rect: ' + (bodyRect ? ('top=' + Math.round(bodyRect.top) + ' h=' + Math.round(bodyRect.height)) : 'n/a'),
    'Active Header: ' + (headerRect ? ('top=' + Math.round(headerRect.top) + ' h=' + Math.round(headerRect.height) + ' padTop=' + headerCs.paddingTop + ' bg=' + headerCs.backgroundColor + ' blur=' + (headerCs.backdropFilter || headerCs.webkitBackdropFilter || 'none')) : 'none'),
    'SW controller: ' + (navigator.serviceWorker && navigator.serviceWorker.controller ? 'yes' : 'no'),
    'Storage persist: ' + persistStatus + ' | Corrupted backup: ' + (hasCorrupted ? 'present' : 'none'),
    '=== END ==='
  ];
  showDebugResult(lines.join('\n'));
  return lines.join('\n');
}
window.runPwaDiagnostics = runPwaDiagnostics;

async function testScreenTajweed(kind) {
  try { closeRead(); } catch(e) {}
  try { closeMemorize(); } catch(e) {}
  var ov = document.getElementById('debug-overlay');
  if (ov) ov.classList.add('active');

  var id = 'q112';
  var item = getQuranById(id);
  if (!item) { showDebugResult('ERROR: q112 не найден'); return; }

  if (kind === 'read') openRead(id);
  else openQuran(id);

  for (var i = 1; i <= 60; i++) {
    await new Promise(function(r){ setTimeout(r, 1000); });
    var pre = document.getElementById('debug-output');
    if (pre) {
      pre.textContent = '=== SCREEN TEST: ' + kind + ' ===\n\n' +
        'Открыт экран ' + (kind === 'read' ? 'openRead' : 'openQuran') + ' для ' + item.title + '.\n' +
        'Прошло ' + i + ' сек из 60. Ждём загрузки таджвида (API медленный).\n\n' +
        'Не закрывайте приложение.';
    }
    if (ov) ov.classList.add('active');
  }

  var container = kind === 'read' ? document.getElementById('read-body') : document.getElementById('quran-detail-content');
  var out = [];
  out.push('=== SCREEN TEST: ' + kind + ' ===');
  out.push('Time: ' + new Date().toISOString());
  out.push('');
  if (!container) { out.push('ERROR: container not found'); showDebugResult(out.join('\n')); return; }

  var arEls = container.querySelectorAll('.read-ayah-ar');
  out.push('read-ayah-ar elements: ' + arEls.length);

  var totalSpans = 0;
  var withSpans = 0;
  var firstSpanColor = '';
  arEls.forEach(function(el) {
    var spans = el.querySelectorAll('span[class^="tajweed-"]');
    totalSpans += spans.length;
    if (spans.length) {
      withSpans++;
      if (!firstSpanColor && spans[0]) firstSpanColor = getComputedStyle(spans[0]).color;
    }
  });
  out.push('Total tajweed spans: ' + totalSpans);
  out.push('Ayahs with spans: ' + withSpans + ' / ' + arEls.length);
  out.push('First span color: ' + (firstSpanColor || 'n/a'));

  if (arEls[0]) {
    var el0 = arEls[0];
    var cs0 = getComputedStyle(el0);
    out.push('');
    out.push('First ayah-ar:');
    out.push('  textLength: ' + (el0.textContent || '').length);
    out.push('  innerHTML (first 200): ' + el0.innerHTML.slice(0, 200));
    out.push('  color: ' + cs0.color);
    out.push('  -webkit-text-fill-color: ' + (cs0.webkitTextFillColor || 'n/a'));
  }
  out.push('');
  out.push('=== END ===');
  showDebugResult(out.join('\n'));
}

/* ---------- INIT / BOOT ---------- */
function initApp() {
  try {
    migrateData();
    if (typeof IqraRetention !== 'undefined' && state && state.settings) {
      var nowBoot = new Date();
      var rpBoot = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
      var lrBoot = state.settings.lastRead;
      var qBoot = (lrBoot && lrBoot.type === 'quran' && typeof getQuranById === 'function') ? getQuranById(lrBoot.id) : null;
      var aBoot = (qBoot && state.settings.readAyah && typeof state.settings.readAyah[qBoot.id] === 'number') ? state.settings.readAyah[qBoot.id] : 0;
      var retPrompt = IqraRetention.computeReturnPrompt({
        now: nowBoot,
        retentionPrefs: rpBoot,
        lastRead: lrBoot,
        surahTitle: qBoot ? qBoot.title : '',
        ayahNum: aBoot > 0 ? (aBoot + 1) : 1
      });
      if (retPrompt) window.__iqraReturnPrompt = retPrompt;
      rpBoot = IqraRetention.recordActivityHour(rpBoot, nowBoot);
      rpBoot.lastVisitDate = IqraRetention.formatDateKey(nowBoot);
      state.settings.retentionPrefs = rpBoot;
      save();
    }
    applyTheme();
    if (typeof applyArFont === 'function') applyArFont(state.settings.arFont);
    setArSize(state.settings.arSize);
    renderPresets();
    renderDashboard();
    restoreNav();
    initDashboardGoldenWave();
    scheduleAutoTheme();
    scheduleReminders();
  } catch (e) {
    console.error('Ошибка инициализации:', e);
  } finally {
    var splash = document.getElementById('splash-screen');
    if (splash) { 
      splash.classList.add('hidden'); 
      setTimeout(function(){ splash.remove(); }, 400); 
    }
  }
}

function applyPublicHashRoute(rawHash) {
  try {
    var raw = String(rawHash || (typeof location !== 'undefined' ? location.hash : '') || '').trim();
    if (!raw || raw.indexOf('#/') !== 0) return false;
    var qIdx = raw.indexOf('?');
    var routePart = qIdx >= 0 ? raw.slice(2, qIdx) : raw.slice(2);
    var queryPart = qIdx >= 0 ? raw.slice(qIdx + 1) : '';
    var segs = routePart.split('/').map(function (s) { return decodeURIComponent(s).trim(); }).filter(Boolean);
    var head = segs[0] || 'home';
    var arg = segs[1] || '';
    var refSource = '';
    if (queryPart) {
      try { refSource = new URLSearchParams(queryPart).get('ref') || ''; } catch (e) {}
    }
    if (refSource && /^[a-zA-Z0-9_-]{1,24}$/.test(refSource) && typeof trackUmamiEvent === 'function') {
      trackUmamiEvent('opened_via_share', { ref: refSource, route: head });
    }
    if (head === 'home' || head === 'dashboard') { switchTab('dashboard'); return true; }
    if (head === 'path') { switchTab('path'); return true; }
    if (head === 'library') { switchTab('library'); return true; }
    if (head === 'tasbih') { switchTab('tasbih'); return true; }
    if (head === 'night') { if (typeof goNightList === 'function') goNightList(); return true; }
    if (head === 'progress') { switchTab('cal'); return true; }
    if (head === 'settings') { if (typeof openSettings === 'function') openSettings(); return true; }
    if (head === 'quran') {
      var arg2 = segs[2] || '';
      if (arg && /^[a-zA-Z0-9_-]{1,80}$/.test(arg)) {
        var qId = /^\d+$/.test(arg) ? ('q' + arg) : arg;
        if (typeof getQuranById === 'function' && getQuranById(qId)) {
          if (arg2 && /^\d{1,3}$/.test(arg2) && typeof openRead === 'function') {
            var deepAyahIdx = Math.max(0, (parseInt(arg2, 10) || 1) - 1);
            openRead(qId, deepAyahIdx, null, { instant: true });
            return true;
          }
          if (typeof openQuran === 'function') {
            openQuran(qId);
            return true;
          }
        }
      }
      switchTab('quran');
      return true;
    }
    if (head === 'dua' && arg && /^[a-zA-Z0-9_-]{1,80}$/.test(arg) && typeof openDua === 'function') {
      openDua(arg);
      return true;
    }
    if (head === 'hadith' && arg && /^[a-zA-Z0-9_-]{1,80}$/.test(arg) && typeof openHadith === 'function') {
      openHadith(arg);
      return true;
    }
    if (head === 'ui-kit' || head === 'uikit') {
      if (typeof openUiKit === 'function') {
        openUiKit();
        return true;
      }
    }
  } catch (e) {}
  return false;
}
window.applyPublicHashRoute = applyPublicHashRoute;

var _uiKitLoadPromise = null;
function _loadOptionalScript(src) {
  return new Promise(function (resolve, reject) {
    if (typeof document === 'undefined' || !document.createElement) {
      reject(new Error('No document'));
      return;
    }
    var s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = function () { resolve(); };
    s.onerror = function () { reject(new Error('Failed to load ' + src)); };
    (document.body || document.head || document.documentElement).appendChild(s);
  });
}
function openUiKit() {
  if (typeof window !== 'undefined' && typeof window.renderUiKitScreen === 'function') {
    window.renderUiKitScreen();
    if (typeof showScreen === 'function') showScreen('screen-ui-kit');
    return Promise.resolve(true);
  }
  if (_uiKitLoadPromise) return _uiKitLoadPromise;
  _uiKitLoadPromise = _loadOptionalScript('./js/components/ui-kit.js')
    .then(function () {
      _uiKitLoadPromise = null;
      if (typeof window.renderUiKitScreen === 'function') {
        window.renderUiKitScreen();
        if (typeof showScreen === 'function') showScreen('screen-ui-kit');
        return true;
      }
      return false;
    })
    .catch(function (err) {
      _uiKitLoadPromise = null;
      if (typeof showMarkToast === 'function') showMarkToast('Не удалось загрузить витрину UI Kit', 3200);
      if (typeof console !== 'undefined' && console.warn) console.warn('[UI Kit]', err && err.message);
      return false;
    });
  return _uiKitLoadPromise;
}
window.openUiKit = openUiKit;

var _iqraPlusLoadPromise = null;
function ensureIqraPlusLoaded() {
  if (typeof window !== 'undefined' && typeof window.setIqraPlusTab === 'function' && window.IqraPlusAcademy && window.IqraCloudSync) {
    return Promise.resolve(true);
  }
  if (_iqraPlusLoadPromise) return _iqraPlusLoadPromise;
  _iqraPlusLoadPromise = Promise.all([
    _loadOptionalScript('./js/core/iqra-plus-academy.js'),
    _loadOptionalScript('./js/core/cloud-sync.js')
  ]).then(function () {
    return _loadOptionalScript('./js/components/iqra-plus.js');
  }).then(function () {
    _iqraPlusLoadPromise = null;
    return !!(typeof window !== 'undefined' && typeof window.setIqraPlusTab === 'function');
  }).catch(function (err) {
    _iqraPlusLoadPromise = null;
    if (typeof console !== 'undefined' && console.warn) console.warn('[Iqra+]', err && err.message);
    return false;
  });
  return _iqraPlusLoadPromise;
}
window.ensureIqraPlusLoaded = ensureIqraPlusLoaded;

function _openIqraPlusModalStub(initialTab) {
  ensureIqraPlusLoaded().then(function (ok) {
    if (ok && typeof window.openIqraPlusModal === 'function' && window.openIqraPlusModal !== _openIqraPlusModalStub) {
      window.openIqraPlusModal(initialTab);
    } else if (typeof showMarkToast === 'function') {
      showMarkToast('Не удалось загрузить кабинет Икра+', 3000);
    }
  });
}
window.openIqraPlusModal = _openIqraPlusModalStub;

var _devCustLoadPromise = null;
function _ensureDevCustomizerLoaded() {
  if (typeof window !== 'undefined' && window.IqraDevCustomizer) {
    return Promise.resolve(true);
  }
  if (_devCustLoadPromise) return _devCustLoadPromise;
  _devCustLoadPromise = _loadOptionalScript('./js/components/dev-customizer.js')
    .then(function () {
      _devCustLoadPromise = null;
      return !!(typeof window !== 'undefined' && window.IqraDevCustomizer);
    })
    .catch(function () {
      _devCustLoadPromise = null;
      return false;
    });
  return _devCustLoadPromise;
}
function openDevCustomizer() {
  var isDev = typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.isDeveloperMode === 'function' && IqraDevAccess.isDeveloperMode();
  if (!isDev) {
    if (typeof showMarkToast === 'function') showMarkToast('Доступно только в режиме разработчика', 2600);
    return Promise.resolve(false);
  }
  return _ensureDevCustomizerLoaded().then(function (ok) {
    if (ok && window.IqraDevCustomizer && typeof window.IqraDevCustomizer.openDevCustomizer === 'function') {
      return window.IqraDevCustomizer.openDevCustomizer();
    }
    if (typeof showMarkToast === 'function') showMarkToast('Не удалось загрузить редактор UI', 3000);
    return false;
  });
}
window.openDevCustomizer = openDevCustomizer;
(function _maybeApplyDevUiOverrides() {
  try {
    var st = (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeStorage) ? IqraPlatform.safeStorage : localStorage;
    if (st && st.getItem('iqra_dev_ui_overrides_v1')) {
      setTimeout(_ensureDevCustomizerLoaded, 40);
    }
  } catch (e) {}
})();

var _authLoadPromise = null;
function _ensureAuthenticityLoaded() {
  if (typeof window !== 'undefined' && typeof window.__iqraAuthValidate === 'function') {
    return Promise.resolve(true);
  }
  if (_authLoadPromise) return _authLoadPromise;
  _authLoadPromise = _loadOptionalScript('./js/components/authenticity.js')
    .then(function () {
      _authLoadPromise = null;
      return typeof window.__iqraAuthValidate === 'function';
    })
    .catch(function (err) {
      _authLoadPromise = null;
      if (typeof showMarkToast === 'function') showMarkToast('Не удалось загрузить форму проверки', 3000);
      if (typeof console !== 'undefined' && console.warn) console.warn('[Auth]', err && err.message);
      return false;
    });
  return _authLoadPromise;
}
function _lazyAuthCall(fnName, arg) {
  return _ensureAuthenticityLoaded().then(function (ok) {
    if (ok && typeof window[fnName] === 'function') return window[fnName](arg);
    return false;
  });
}
function openAuthenticityPassport(ctx) {
  return typeof window.__iqraAuthValidate === 'function'
    ? window.openAuthenticityPassport(ctx)
    : _lazyAuthCall('openAuthenticityPassport', ctx);
}
function openErrorReportForm(ctx) {
  return typeof window.__iqraAuthValidate === 'function'
    ? window.openErrorReportForm(ctx)
    : _lazyAuthCall('openErrorReportForm', ctx);
}
function openSourcesPolicyModal() {
  return typeof window.__iqraAuthValidate === 'function'
    ? window.openSourcesPolicyModal()
    : _lazyAuthCall('openSourcesPolicyModal');
}
function openErrorReportsList() {
  return typeof window.__iqraAuthValidate === 'function'
    ? window.openErrorReportsList()
    : _lazyAuthCall('openErrorReportsList');
}
window.openAuthenticityPassport = openAuthenticityPassport;
window.openErrorReportForm = openErrorReportForm;
window.openSourcesPolicyModal = openSourcesPolicyModal;
window.openErrorReportsList = openErrorReportsList;

var _advToolsLoadPromise = null;
function _ensureAdvancedToolsLoaded() {
  if (typeof window !== 'undefined' && window.__iqraAdvToolsReady) {
    return Promise.resolve(true);
  }
  if (_advToolsLoadPromise) return _advToolsLoadPromise;
  _advToolsLoadPromise = _loadOptionalScript('./js/components/advanced-tools.js')
    .then(function () {
      _advToolsLoadPromise = null;
      return !!window.__iqraAdvToolsReady;
    })
    .catch(function (err) {
      _advToolsLoadPromise = null;
      if (typeof showMarkToast === 'function') showMarkToast('Не удалось загрузить модуль инструментов', 3000);
      if (typeof console !== 'undefined' && console.warn) console.warn('[AdvTools]', err && err.message);
      return false;
    });
  return _advToolsLoadPromise;
}
function _lazyAdvCall(fnName) {
  var args = Array.prototype.slice.call(arguments, 1);
  return _ensureAdvancedToolsLoaded().then(function (ok) {
    if (ok && typeof window[fnName] === 'function' && window[fnName]._isAdvReal) {
      return window[fnName].apply(null, args);
    }
    return false;
  });
}
[
  'openMushafNavModal', 'switchMushafNavTab', 'jumpToMushafSpot', 'updateKhatmTargetDays',
  'markKhatmPageDone', 'toggleKhatmUdhr', 'openMutashabihatModal', 'toggleSabaqWeakWord', 'shareSabaqToTeacher',
  'openGuidedAdhkarModal', 'switchHisnCategory', 'tapHisnStep', 'prevHisnStep', 'nextHisnStep',
  'toggleAdabSilence', 'toggleAdabCurtain', 'openAdabInfoModal',
  'hydrateAdvancedReaderFeatures', 'loadAsbabForTafsir', 'jumpTafsirAsbabTab'
].forEach(function (name) {
  if (typeof window[name] !== 'function') {
    window[name] = function () {
      var callArgs = [name].concat(Array.prototype.slice.call(arguments));
      return _lazyAdvCall.apply(null, callArgs);
    };
  }
});

/* ---------- DIAGNOSTICS RING BUFFER & LAZY LOADER (v518) ---------- */
(function _initDiagErrorBuffer() {
  if (typeof window === 'undefined') return;
  if (!Array.isArray(window.__iqraDiagErrors)) window.__iqraDiagErrors = [];
  function scrub(val) {
    return String(val == null ? '' : val)
      .replace(/gh[pousr]_[A-Za-z0-9_]{12,}/g, '[REDACTED_TOKEN]')
      .replace(/github_pat_[A-Za-z0-9_]{12,}/g, '[REDACTED_TOKEN]')
      .replace(/Bearer\s+[A-Za-z0-9._\-]{10,}/gi, 'Bearer [REDACTED]')
      .replace(/(token|key|secret|password)=([^&\s]+)/gi, '$1=[REDACTED]')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
      .slice(0, 240);
  }
  function push(kind, msg, src) {
    window.__iqraDiagErrors.push({
      t: new Date().toISOString(),
      kind: kind,
      msg: scrub(msg),
      src: scrub(src || '')
    });
    if (window.__iqraDiagErrors.length > 20) window.__iqraDiagErrors.shift();
  }
  window.__iqraDiagScrub = scrub;
  window.addEventListener('error', function (ev) {
    push('error', (ev && ev.message) || 'Unknown error', ev && ev.filename ? (ev.filename + ':' + (ev.lineno || 0)) : '');
  });
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev && ev.reason;
    push('rejection', (r && r.message) ? r.message : String(r || 'Unhandled rejection'), '');
  });
})();

var _diagLoadPromise = null;
function openAppDiagnostics() {
  if (typeof window !== 'undefined' && typeof window.__iqraOpenDiagnosticsImpl === 'function') {
    return window.__iqraOpenDiagnosticsImpl();
  }
  if (_diagLoadPromise) return _diagLoadPromise;
  _diagLoadPromise = _loadOptionalScript('./js/components/diagnostics.js')
    .then(function () {
      _diagLoadPromise = null;
      if (typeof window.__iqraOpenDiagnosticsImpl === 'function') {
        return window.__iqraOpenDiagnosticsImpl();
      }
      return false;
    })
    .catch(function (err) {
      _diagLoadPromise = null;
      if (typeof showMarkToast === 'function') showMarkToast('Не удалось загрузить модуль диагностики', 3000);
      if (typeof console !== 'undefined' && console.warn) console.warn('[Diag]', err && err.message);
      return false;
    });
  return _diagLoadPromise;
}
window.openAppDiagnostics = openAppDiagnostics;

var _helpCenterLoadPromise = null;
function _ensureHelpCenterLoaded() {
  if (typeof window !== 'undefined' && window.IqraHelp && typeof window.IqraHelp.openHelpCenter === 'function') {
    return Promise.resolve(true);
  }
  if (_helpCenterLoadPromise) return _helpCenterLoadPromise;
  _helpCenterLoadPromise = _loadOptionalScript('./js/components/help-center.js')
    .then(function () {
      _helpCenterLoadPromise = null;
      return !!(window.IqraHelp && typeof window.IqraHelp.openHelpCenter === 'function');
    })
    .catch(function (err) {
      _helpCenterLoadPromise = null;
      if (typeof showMarkToast === 'function') showMarkToast('Не удалось загрузить Экскурсию по Икра', 3000);
      if (typeof console !== 'undefined' && console.warn) console.warn('[HelpCenter]', err && err.message);
      return false;
    });
  return _helpCenterLoadPromise;
}
function openHelpCenter(opts) {
  if (window.IqraHelp && typeof window.IqraHelp.openHelpCenter === 'function') {
    return window.IqraHelp.openHelpCenter(opts);
  }
  return _ensureHelpCenterLoaded().then(function (ok) {
    return ok && window.IqraHelp ? window.IqraHelp.openHelpCenter(opts) : false;
  });
}
function openHelpArticle(articleId) {
  if (window.IqraHelp && typeof window.IqraHelp.openHelpArticle === 'function') {
    return window.IqraHelp.openHelpArticle(articleId);
  }
  return _ensureHelpCenterLoaded().then(function (ok) {
    return ok && window.IqraHelp ? window.IqraHelp.openHelpArticle(articleId) : false;
  });
}
function openScreenHelpSheet(screenKey) {
  if (window.IqraHelp && typeof window.IqraHelp.openScreenHelpSheet === 'function') {
    return window.IqraHelp.openScreenHelpSheet(screenKey);
  }
  return _ensureHelpCenterLoaded().then(function (ok) {
    return ok && window.IqraHelp ? window.IqraHelp.openScreenHelpSheet(screenKey) : false;
  });
}
function openWhatsNewModal(opts) {
  if (window.IqraHelp && typeof window.IqraHelp.openWhatsNewModal === 'function') {
    return window.IqraHelp.openWhatsNewModal(opts);
  }
  return _ensureHelpCenterLoaded().then(function (ok) {
    return ok && window.IqraHelp ? window.IqraHelp.openWhatsNewModal(opts) : false;
  });
}
function selectHelpCategory(cat) {
  if (window.IqraHelp && typeof window.IqraHelp.selectHelpCategory === 'function') {
    return window.IqraHelp.selectHelpCategory(cat);
  }
  return _ensureHelpCenterLoaded().then(function (ok) {
    return ok && window.IqraHelp ? window.IqraHelp.selectHelpCategory(cat) : false;
  });
}
function filterHelpCenter(q) {
  if (window.IqraHelp && typeof window.IqraHelp.filterHelpCenter === 'function') {
    return window.IqraHelp.filterHelpCenter(q);
  }
  return _ensureHelpCenterLoaded().then(function (ok) {
    return ok && window.IqraHelp ? window.IqraHelp.filterHelpCenter(q) : false;
  });
}
function maybeShowWhatsNewOnBoot() {
  if (window.IqraHelp && typeof window.IqraHelp.maybeShowWhatsNewOnBoot === 'function') {
    return window.IqraHelp.maybeShowWhatsNewOnBoot();
  }
  return _ensureHelpCenterLoaded().then(function (ok) {
    return ok && window.IqraHelp ? window.IqraHelp.maybeShowWhatsNewOnBoot() : false;
  });
}
window.openHelpCenter = openHelpCenter;
window.openHelpArticle = openHelpArticle;
window.openScreenHelpSheet = openScreenHelpSheet;
window.openWhatsNewModal = openWhatsNewModal;
window.selectHelpCategory = selectHelpCategory;
window.filterHelpCenter = filterHelpCenter;
window.maybeShowWhatsNewOnBoot = maybeShowWhatsNewOnBoot;

function openMemorizeById(kind, id) {
  var item = null;
  if (kind === 'dua' && typeof getDuaById === 'function') item = getDuaById(id);
  else if (kind === 'hadith' && typeof getHadithById === 'function') item = getHadithById(id);
  if (item && typeof openMemorizeFor === 'function') openMemorizeFor(item);
}
window.openMemorizeById = openMemorizeById;

function _promptCorruptedRecoveryIfNeeded() {
  if (!window.__iqraCorruptedRecovery) return;
  if (typeof showMarkToast === 'function') {
    showMarkToast('Исходная копия данных сохранена в Настройках → Данные', 4500);
  }
  var modal = document.getElementById('modal-content');
  var bg = document.getElementById('modal-bg');
  if (!modal || !bg || bg.classList.contains('active')) return;
  if (typeof _resetModalShell === 'function') _resetModalShell();
  modal.innerHTML =
    '<h2>Восстановление данных</h2>' +
    '<div style="font-size:14px;color:var(--muted);margin-bottom:16px;line-height:1.5">' +
      'При запуске локальную запись не удалось прочитать целиком. Мы сохранили исходный текст копии без удаления и восстановили доступный резерв.' +
    '</div>' +
    '<div style="display:flex;flex-direction:column;gap:8px;">' +
      '<button type="button" class="btn" data-click=\'[["exportCorruptedBackup"],["closeModal"]]\'>Скачать сохранённую копию</button>' +
      '<button type="button" class="btn secondary" data-click=\'[["closeModal"]]\'>Продолжить</button>' +
    '</div>';
  bg.classList.add('active');
}

async function _boot() {
  try {
    await loadAllData();
    var primaryRaw = _appSafeStoreGet('iqra_data');
    var primaryValid = false;
    if (primaryRaw && typeof primaryRaw === 'string') {
      try {
        var parsedPrimary = (typeof safeJsonParseGuarded === 'function') ? safeJsonParseGuarded(primaryRaw) : JSON.parse(primaryRaw);
        primaryValid = !!(parsedPrimary && typeof parsedPrimary === 'object' && !Array.isArray(parsedPrimary));
      } catch (e) {
        primaryValid = false;
      }
      if (!primaryValid) {
        try {
          if (!_appSafeStoreGet('iqra_corrupted_backup')) {
            _appSafeStoreSet('iqra_corrupted_backup', primaryRaw);
            _appSafeStoreSet('iqra_corrupted_backup_ts', String(Date.now()));
          }
          window.__iqraCorruptedRecovery = { ts: Date.now(), len: primaryRaw.length };
        } catch (e) {}
      }
    }
    if ((!primaryRaw || !primaryValid) && typeof IqraIdbMirror !== 'undefined' && typeof IqraIdbMirror.loadMirror === 'function') {
      try {
        var mirrorRaw = await IqraIdbMirror.loadMirror();
        if (mirrorRaw && typeof mirrorRaw === 'string') {
          var parsedMirror = (typeof safeJsonParseGuarded === 'function') ? safeJsonParseGuarded(mirrorRaw) : JSON.parse(mirrorRaw);
          if (parsedMirror && typeof parsedMirror === 'object' && !Array.isArray(parsedMirror)) {
            _appSafeStoreSet('iqra_data', mirrorRaw);
            window.__iqraMirrorRestored = true;
          }
        }
      } catch (e) {}
    }
    state = load();
    try {
      const qs = new URLSearchParams(location.search);
      if (qs.get('reset') === '1') {
        state.migrations.onboarded = false;
        saveNow();
        history.replaceState(null, '', location.pathname);
      }
      if (qs.get('autostart') === '1') {
        state.migrations.onboarded = true;
      }
    } catch (e) {}
    initDebugMode();
    if (typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.getInstallId === 'function') {
      IqraDevAccess.getInstallId();
    }
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.applyViewportGeometry === 'function') {
      IqraPlatform.applyViewportGeometry();
    }
    initApp();
    if (typeof syncAppBadge === 'function') syncAppBadge();
    if (window.__iqraMirrorRestored && state && state.migrations && state.migrations.onboarded && typeof showMarkToast === 'function') {
      showMarkToast('Данные восстановлены из резервного слоя', 3200);
    }
    var widgetParam = '';
    var qsAction = '';
    var continueParam = '';
    var tabParam = '';
    try {
      const qs2 = new URLSearchParams(location.search);
      const rawWidget = qs2.get('widget') || '';
      const allowedWidgets = ['dhikr', 'night', 'stats', 'ayah'];
      widgetParam = allowedWidgets.indexOf(rawWidget) !== -1 ? rawWidget : '';
      qsAction = qs2.get('smart_action') || '';
      continueParam = qs2.get('continue') || '';
      tabParam = qs2.get('tab') || '';
      if (widgetParam && typeof renderStandaloneWidgetMode === 'function') {
        state.migrations.onboarded = true;
        renderStandaloneWidgetMode(widgetParam);
      } else if (continueParam === '1') {
        state.migrations.onboarded = true;
        const lr = state && state.settings && state.settings.lastRead;
        if (lr && lr.type === 'quran' && lr.id && typeof openRead === 'function') {
          setTimeout(function () { openRead(lr.id); }, 100);
        } else if (lr && lr.type === 'dua' && lr.id && typeof openDua === 'function') {
          setTimeout(function () { openDua(lr.id); }, 100);
        } else if (lr && lr.type === 'hadith' && lr.id && typeof openHadith === 'function') {
          setTimeout(function () { openHadith(lr.id); }, 100);
        } else {
          switchTab('quran');
        }
      } else if (tabParam) {
        const allowedTabs = ['dashboard', 'quran', 'path', 'library', 'tasbih', 'cal', 'settings'];
        if (allowedTabs.indexOf(tabParam) !== -1) {
          if (tabParam === 'settings' && typeof openSettings === 'function') openSettings();
          else switchTab(tabParam);
        }
      } else if (qsAction && typeof executeSmartAction === 'function') {
        const parts = qsAction.split(':');
        const allowedTypes = ['read', 'counter', 'dua', 'hadith', 'night', 'tab'];
        if (parts.length === 2 && allowedTypes.indexOf(parts[0]) !== -1 && /^[a-zA-Z0-9_-]{1,80}$/.test(parts[1])) {
          history.replaceState(null, '', location.pathname);
          setTimeout(function () { executeSmartAction(parts[0], parts[1]); }, 120);
        }
      }
    } catch (e) {}
    var isUiKitHash = !!(location.hash && (location.hash.indexOf('#/ui-kit') === 0 || location.hash.indexOf('#/uikit') === 0));
    if (!widgetParam && !qsAction && continueParam !== '1' && !tabParam && location.hash && location.hash.indexOf('#/') === 0) {
      applyPublicHashRoute(location.hash);
    }
    if (!widgetParam) {
      initSoftDhikrScheduler();
      if (window.__iqraCorruptedRecovery) {
        setTimeout(_promptCorruptedRecoveryIfNeeded, 350);
      } else if (!state.migrations.onboarded) {
        if (!isUiKitHash) setTimeout(startOnboarding, 200);
      } else {
        setTimeout(checkSmartBrowserNotification, 1200);
        setTimeout(function () { triggerDashboardGoldenWave('boot'); }, 350);
        if (typeof maybeShowWhatsNewOnBoot === 'function') {
          setTimeout(maybeShowWhatsNewOnBoot, 900);
        }
      }
    }
  } catch (e) {
    console.error('Ошибка загрузки данных:', e);
    var splash = document.getElementById('splash-screen');
    if (splash) { 
      splash.classList.add('hidden'); 
      setTimeout(function(){ splash.remove(); }, 400); 
    }
    showBootFailure();
  }
}

/* Boot failure fallback (textContent only) */
function showBootFailure() {
  if (document.getElementById('boot-failure')) return;
  var wrap = document.createElement('div');
  wrap.id = 'boot-failure';
  wrap.setAttribute('role', 'alert');
  wrap.style.cssText = 'position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--bg,#F5F5F5);color:var(--text,#000);font-family:sans-serif;';
  var box = document.createElement('div');
  box.style.cssText = 'max-width:360px;text-align:center;';
  var title = document.createElement('div');
  title.style.cssText = 'font-size:18px;font-weight:700;margin-bottom:10px;color:var(--gold-standard,#B8860B);';
  title.textContent = 'Не удалось загрузить данные';
  var hint = document.createElement('div');
  hint.style.cssText = 'font-size:14px;line-height:1.5;margin-bottom:20px;opacity:.85;';
  hint.textContent = 'Проверьте соединение и обновите приложение.';
  var btn = document.createElement('button');
  btn.className = 'btn';
  btn.textContent = 'Обновить';
  btn.addEventListener('click', function(){ location.reload(); });
  box.appendChild(title);
  box.appendChild(hint);
  box.appendChild(btn);
  wrap.appendChild(box);
  document.body.appendChild(wrap);
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', _boot);
} else {
  _boot();
}

/* ---------- SETTINGS LISTENERS (opt-*) ---------- */
document.getElementById('opt-autonext').addEventListener('change', e=>{ state.settings.autoNext = e.target.checked; save(); });
document.getElementById('opt-wake').addEventListener('change', e=>{ state.settings.wakeLock = e.target.checked; save(); });
document.getElementById('opt-vibrate').addEventListener('change', e=>{
  state.settings.vibrate = e.target.checked;
  if (typeof saveNow === 'function') saveNow(); else save();
  if (typeof syncCounterVibrateBtn === 'function') syncCounterVibrateBtn();
  if (state.settings.vibrate) _appSafeVibrate(20);
});
document.getElementById('opt-goal-notify').addEventListener('change', e=>{ state.settings.goalNotify = e.target.checked; save(); });

/* ---------- GLOBAL EVENT LISTENERS ---------- */
window.addEventListener('pagehide', _persistActiveReadingSnapshot);
window.addEventListener('beforeunload', _persistActiveReadingSnapshot);
document.addEventListener('visibilitychange', () => {
  if (window.__iqraResetInProgress) return;
  if (document.visibilityState === 'hidden') {
    _persistActiveReadingSnapshot();
  }
});
(function bindReadScrollAutoPersist() {
  var rb = document.getElementById('read-body');
  if (!rb) return;
  var t = null;
  rb.addEventListener('scroll', function () {
    if (!activeReadId) return;
    if (t) clearTimeout(t);
    t = setTimeout(function () {
      t = null;
      if (activeReadId) saveNavContext({ immediate: true });
    }, 350);
  }, { passive: true });
})();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.settings.theme === 'auto') applyTheme(); });
document.addEventListener('visibilitychange', ()=>{ if (document.visibilityState==='visible' && activeId && state.settings.wakeLock) requestWakeLock(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    checkReminders();
    if (typeof syncAppBadge === 'function') syncAppBadge();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const modal = document.getElementById('modal-bg');
  if (modal && modal.classList.contains('active')) {
    if (_pendingConfirmResolve) _pendingConfirmResolve(false);
    else closeModal();
    return;
  }
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  const searchOv = document.getElementById('search-overlay');
  if (searchOv && searchOv.classList.contains('active')) { closeSearch(); return; }
  const read = document.getElementById('read-mode');
  if (read && read.classList.contains('active')) { closeRead(); return; }
  const mem = document.getElementById('memorize-mode');
  if (mem && mem.classList.contains('active')) { closeMemorize(); return; }
});

function _handleDesktopKeydown(e) {
  if (!e || e.defaultPrevented) return;
  var modalBg = document.getElementById('modal-bg');
  var onboarding = document.getElementById('onboarding');
  var readEl = document.getElementById('read-mode');
  var memEl = document.getElementById('memorize-mode');
  var searchOv = document.getElementById('search-overlay');
  if ((modalBg && modalBg.classList && modalBg.classList.contains('active')) ||
      (onboarding && onboarding.classList && onboarding.classList.contains('active')) ||
      (readEl && readEl.classList && readEl.classList.contains('active')) ||
      (memEl && memEl.classList && memEl.classList.contains('active'))) {
    return;
  }
  var ae = document.activeElement;
  var tag = (ae && ae.tagName) ? ae.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!(ae && ae.isContentEditable)) {
    return;
  }
  if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
    var tabByKey = { '1': 'dashboard', '2': 'quran', '3': 'path', '4': 'library', '5': 'tasbih' };
    var targetTab = tabByKey[e.key];
    if (targetTab && typeof switchTab === 'function') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      switchTab(targetTab);
      return;
    }
  }
  if (e.key === '/' && !e.altKey && !e.ctrlKey && !e.metaKey) {
    if (searchOv && searchOv.classList && searchOv.classList.contains('active')) return;
    if (typeof e.preventDefault === 'function') e.preventDefault();
    var activeScr = document.querySelector('.screen.active');
    var activeIdStr = activeScr ? activeScr.id : '';
    var searchInputId = activeIdStr === 'screen-quran' ? 'quran-search'
      : activeIdStr === 'screen-path' ? 'path-search'
      : activeIdStr === 'screen-library' ? 'library-search'
      : activeIdStr === 'screen-tasbih' ? 'search'
      : activeIdStr === 'screen-settings' ? 'settings-search-input'
      : '';
    var inp = searchInputId ? document.getElementById(searchInputId) : null;
    if (inp && typeof inp.focus === 'function') {
      inp.focus();
      if (typeof inp.select === 'function') inp.select();
    } else if (typeof openSearch === 'function') {
      openSearch();
    }
  }
}
document.addEventListener('keydown', _handleDesktopKeydown);
window._handleDesktopKeydown = _handleDesktopKeydown;

/* Случайное перелистывание сур свайпом отключено — переход только по кнопкам навигации */

/* ---------- SERVICE WORKER ---------- */
var _lastUserInputTs = 0;
if (typeof document !== 'undefined') {
  ['input', 'keydown', 'pointerdown'].forEach(function (evName) {
    document.addEventListener(evName, function () { _lastUserInputTs = Date.now(); }, { passive: true });
  });
}

function _isSafeToAutoReload() {
  try {
    var ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) {
      return false;
    }
    if (_lastUserInputTs && (Date.now() - _lastUserInputTs) < 2500) {
      return false;
    }
  } catch (e) {}
  return true;
}

if ('serviceWorker' in navigator) {
  var _swRefreshing = false;
  var _swReg = null;
  var _wasControlledAtBoot = !!navigator.serviceWorker.controller;
  var _pendingSwUpgrade = false;
  var _swReloadRetries = 0;

  /* Safe SW reload after saveNow() */
  function swReload() {
    if (!_wasControlledAtBoot || !_pendingSwUpgrade || _swRefreshing) return;
    if (!_isSafeToAutoReload() && _swReloadRetries < 6) {
      _swReloadRetries++;
      setTimeout(swReload, 2500);
      return;
    }
    _pendingSwUpgrade = false;
    _swRefreshing = true;
    try {
      if (typeof saveNow === 'function') saveNow();
    } catch (e) {}
    try {
      var now = Date.now();
      var prev = Number(sessionStorage.getItem('iqra_sw_reload_ts') || 0);
      if (!prev || (now - prev) > 15000) {
        sessionStorage.setItem('iqra_sw_reload_ts', String(now));
        window.location.reload();
        return;
      }
    } catch (e) {}
    showMarkToast('Доступно обновление. Перезагрузите приложение.', 5000);
    setTimeout(function(){ _swRefreshing = false; }, 30000);
  }

  async function checkVersionManifest() {
    try {
      var vUrl = (typeof iqraResolveUrl === 'function') ? iqraResolveUrl('./version.json') : './version.json';
      var res = await fetch(vUrl + '?t=' + Date.now(), { cache: 'no-store' });
      if (!res || !res.ok) return false;
      var manifest = await res.json();
      var localHash = window.IQRA_BUILD_HASH || '';
      if (manifest && manifest.buildHash && localHash && localHash !== 'pending' && manifest.buildHash !== localHash) {
        if (_swReg && typeof _swReg.update === 'function') {
          try { await _swReg.update(); } catch (e) {}
        }
        return true;
      }
    } catch (e) {}
    return false;
  }
  window.checkVersionManifest = checkVersionManifest;

  var _waitingSwWorker = null;
  var _updateBannerDismissed = false;

  function _showSwUpdateBanner(worker) {
    if (worker) _waitingSwWorker = worker;
    if (_updateBannerDismissed || typeof document === 'undefined') return;
    var el = document.getElementById('sw-update-banner');
    if (!el) return;
    el.hidden = false;
    el.classList.add('is-visible');
  }

  function applyPendingSwUpdate() {
    try {
      if (typeof _persistActiveReadingSnapshot === 'function') _persistActiveReadingSnapshot();
      else if (typeof saveNow === 'function') saveNow();
    } catch (e) {}
    _pendingSwUpgrade = true;
    var w = _waitingSwWorker || (_swReg && _swReg.waiting);
    if (w) {
      try { w.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
      setTimeout(function () {
        if (!_swRefreshing) swReload();
      }, 900);
    } else {
      swReload();
    }
  }
  window.applyPendingSwUpdate = applyPendingSwUpdate;

  function dismissSwUpdateBanner() {
    _updateBannerDismissed = true;
    var el = (typeof document !== 'undefined') ? document.getElementById('sw-update-banner') : null;
    if (el) {
      el.classList.remove('is-visible');
      el.hidden = true;
    }
  }
  window.dismissSwUpdateBanner = dismissSwUpdateBanner;

  function activateWaiting(reg) {
    if (!reg) return;
    if (reg.waiting && _wasControlledAtBoot) {
      _showSwUpdateBanner(reg.waiting);
    }
    if (reg.installing) {
      reg.installing.addEventListener('statechange', function() {
        if (this.state === 'installed' && reg.waiting && _wasControlledAtBoot) {
          _showSwUpdateBanner(reg.waiting);
        }
      });
    }
  }

  function handleUpdate(reg) {
    _swReg = reg;
    activateWaiting(reg);
    reg.addEventListener('updatefound', function() {
      var nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', function() {
        if (nw.state === 'installed' && navigator.serviceWorker.controller && _wasControlledAtBoot) {
          _showSwUpdateBanner(nw);
        }
      });
    });
  }

  window.addEventListener('load', function() {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(function(reg) {
      handleUpdate(reg);
      try { reg.update(); } catch(e) {}
      checkVersionManifest();
      setInterval(function() {
        if (document.visibilityState !== 'visible') return;
        try { reg.update(); } catch(e) {}
        checkVersionManifest();
      }, 5 * 60 * 1000);
      document.addEventListener('visibilitychange', function() {
        if (document.visibilityState === 'visible') {
          if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.applyViewportGeometry === 'function') {
            IqraPlatform.applyViewportGeometry();
          }
          try { reg.update(); } catch(e) {}
          checkVersionManifest();
        }
      });
      window.addEventListener('focus', function() {
        try { reg.update(); } catch(e) {}
        checkVersionManifest();
      });
      window.addEventListener('online', function() {
        try { reg.update(); } catch(e) {}
        checkVersionManifest();
      });
    }).catch(function() {});
  });

  navigator.serviceWorker.addEventListener('controllerchange', function() {
    if (_wasControlledAtBoot && _pendingSwUpgrade) {
      swReload();
    }
  });

  navigator.serviceWorker.addEventListener('message', function(e) {
    if (e.data && e.data.type === 'SW_UPDATED') {
      if (_wasControlledAtBoot) {
        if (_pendingSwUpgrade) swReload();
        else _showSwUpdateBanner(_swReg && _swReg.waiting);
      }
    } else if (e.data && e.data.type === 'SMART_REMINDER_ACTION' && e.data.action && typeof executeSmartAction === 'function') {
      var parts = String(e.data.action).split(':');
      executeSmartAction(parts[0], parts[1]);
    }
  });
}

/* ---------- BACK BUTTON (iOS swipe + Android system back) ---------- */
(function(){
  var going = false;
  var OVERLAY_CLOSERS = {
    'search-overlay': 'closeSearch',
    'read-mode':      'closeRead',
    'memorize-mode':  'closeMemorize',
    'modal-bg':       'closeModal'
  };
  var ALL_OVERLAYS = Object.keys(OVERLAY_CLOSERS);

  function currentScreen() {
    var el = document.querySelector('.screen.active');
    return el ? el.id : null;
  }
  function closeOverlay(name, opts) {
    var fn = OVERLAY_CLOSERS[name];
    if (fn && typeof window[fn] === 'function') {
      try { window[fn](opts); } catch(e) {}
    }
  }
  function snapshotPathState() {
    var inp = document.getElementById('path-search');
    return {
      mode: typeof pathMode === 'string' ? pathMode : 'all',
      tag: activePathTag || null,
      typeFilter: typeof pathTypeFilter === 'string' ? pathTypeFilter : 'all',
      query: inp ? (inp.value || '') : ''
    };
  }
  function restorePathState(ps) {
    if (!ps) return;
    pathMode = ps.mode || 'all';
    activePathTag = ps.tag || null;
    pathTypeFilter = ps.typeFilter || 'all';
    pathShowAll = false;
    var inp = document.getElementById('path-search');
    if (inp) inp.value = ps.query || '';
    if (typeof renderPath === 'function') renderPath();
  }

  function dismissOverlaysForNavigation(opts) {
    var o = opts || {};
    var searchEl = document.getElementById('search-overlay');
    if (searchEl && searchEl.classList.contains('active')) {
      closeOverlay('search-overlay', { skipHistoryBack: true });
    }
    var memEl = document.getElementById('memorize-mode');
    if (memEl && memEl.classList.contains('active')) {
      closeOverlay('memorize-mode', { skipHistoryBack: true });
    }
    var modalEl = document.getElementById('modal-bg');
    if (!o.keepModal && modalEl && modalEl.classList.contains('active') && !_pendingConfirmResolve) {
      closeOverlay('modal-bg', { skipHistoryBack: true });
    }
    var readEl = document.getElementById('read-mode');
    if (!o.keepRead && readEl && readEl.classList.contains('active')) {
      closeOverlay('read-mode', { skipHistoryBack: true });
    }
  }
  window.dismissOverlaysForNavigation = dismissOverlaysForNavigation;

  try {
    var s0 = currentScreen();
    if (s0) history.replaceState({ screen: s0 }, '');
  } catch(e) {}

  function _publicHashForState(st) {
    if (!st || !st.screen) return '#/home';
    var map = {
      'screen-dashboard': '#/home',
      'screen-quran': '#/quran',
      'screen-path': '#/path',
      'screen-library': '#/library',
      'screen-tasbih': '#/tasbih',
      'screen-night': '#/night',
      'screen-cal': '#/progress',
      'screen-settings': '#/settings'
    };
    if (st.screen === 'screen-quran-detail' && st.quranId) return '#/quran/' + encodeURIComponent(st.quranId);
    if (st.screen === 'screen-dua-detail' && st.duaId) return '#/dua/' + encodeURIComponent(st.duaId);
    if (st.screen === 'screen-hadith-detail' && st.hadithId) return '#/hadith/' + encodeURIComponent(st.hadithId);
    return map[st.screen] || '#/home';
  }

  function _historyUrlForHash(hashStr) {
    try {
      if (typeof location !== 'undefined' && location && location.pathname) {
        return location.pathname + (location.search || '') + hashStr;
      }
    } catch (e) {}
    return hashStr;
  }

  var _showScreen = window.showScreen;
  window.showScreen = function(id) {
    if (!going) {
      dismissOverlaysForNavigation();
      var cur = currentScreen();
      if (cur && cur !== id) {
        if (cur === 'screen-path') {
          try {
            var curSt = Object.assign({}, history.state || { screen: cur });
            curSt.screen = cur;
            curSt.pathState = snapshotPathState();
            history.replaceState(curSt, '');
          } catch(e) {}
        }
        var st = { screen: id, fromScreen: cur };
        if (activeId) st.tasbihId = activeId;
        if (activeQuranId) st.quranId = activeQuranId;
        if (typeof activeQuranAyahIdx === 'number' && activeQuranAyahIdx >= 0) st.ayahIdx = activeQuranAyahIdx;
        if (activeDuaId) st.duaId = activeDuaId;
        if (activeHadithId) st.hadithId = activeHadithId;
        if (typeof activeNightId === 'number') st.nightId = activeNightId;
        try {
          var nextHash = _publicHashForState(st);
          history.pushState(st, '', _historyUrlForHash(nextHash));
        } catch(e) {}
      }
    }
    return _showScreen.apply(this, arguments);
  };

  function hookOpener(fnName, ovId) {
    var orig = window[fnName];
    if (typeof orig !== 'function') return;
    window[fnName] = function() {
      if (!going) {
        if (ovId === 'read-mode') dismissOverlaysForNavigation({ keepRead: true });
        else if (ovId === 'search-overlay' || ovId === 'memorize-mode') dismissOverlaysForNavigation({ keepRead: false });
        else if (ovId === 'modal-bg') dismissOverlaysForNavigation({ keepRead: true, keepModal: true });

        var curSt = history.state || {};
        var st = { screen: currentScreen(), overlay: ovId };
        if (curSt.fromScreen) st.fromScreen = curSt.fromScreen;
        if (curSt.quranId) st.quranId = curSt.quranId;
        if (curSt.duaId) st.duaId = curSt.duaId;
        if (curSt.hadithId) st.hadithId = curSt.hadithId;
        if (curSt.tasbihId) st.tasbihId = curSt.tasbihId;
        if (typeof curSt.nightId === 'number') st.nightId = curSt.nightId;

        if (ovId === 'read-mode' && arguments[0]) {
          st.readQuranId = arguments[0];
          if (typeof arguments[1] === 'number' && arguments[1] >= 0) st.ayahIdx = arguments[1];
        } else if (ovId === 'memorize-mode' && arguments[0] && arguments[0].id) {
          st.memId = arguments[0].id;
        } else if (ovId === 'modal-bg' && arguments[0]) {
          st.modalKey = arguments[0];
        }
        try {
          if (curSt.overlay === ovId) history.replaceState(st, '');
          else history.pushState(st, '');
        } catch(e) {}
      }
      return orig.apply(this, arguments);
    };
  }
  hookOpener('openSearch', 'search-overlay');
  hookOpener('openRead', 'read-mode');
  hookOpener('openMemorizeFor', 'memorize-mode');
  hookOpener('openDay', 'modal-bg');

  function hookCloser(fnName, ovId) {
    var orig = window[fnName];
    if (typeof orig !== 'function') return;
    window[fnName] = function(opts) {
      var st = history.state;
      if (!going && st && st.overlay === ovId) {
        if (opts && opts.skipHistoryBack) {
          try {
            var nextSt = Object.assign({}, st);
            delete nextSt.overlay;
            delete nextSt.readQuranId;
            delete nextSt.memId;
            delete nextSt.modalKey;
            history.replaceState(nextSt, '');
          } catch(e) {}
        } else {
          try { history.back(); } catch(e) {}
        }
      }
      return orig.apply(this, arguments);
    };
  }
  hookCloser('closeSearch', 'search-overlay');
  hookCloser('closeRead', 'read-mode');
  hookCloser('closeMemorize', 'memorize-mode');
  hookCloser('closeModal', 'modal-bg');

  var _popstateSuppressHashUntil = 0;

  window.addEventListener('popstate', function(e) {
    var st = e.state || {};
    var isDirectPublicHash = !e.state && typeof location !== 'undefined' && location.hash && location.hash.indexOf('#/') === 0;
    if (!isDirectPublicHash) {
      _popstateSuppressHashUntil = Date.now() + 300;
    }
    if (typeof IqraNavStack !== 'undefined' && typeof IqraNavStack.peekSnapshot === 'function' && typeof returnToPreviousContext === 'function') {
      var navTab = st.tab || IqraNavStack.getActiveTab();
      var navTop = IqraNavStack.peekSnapshot(navTab);
      var isExactNavEntry = !!(st.iqraNav && navTop && navTop.id === st.snapId);
      var curMatch = (typeof activeQuranId === 'string') ? /^q(\d+)$/.exec(activeQuranId) : null;
      var curSurahNow = curMatch ? parseInt(curMatch[1], 10) : 0;
      var isCrossRefBack = !!(navTop && navTop.extra && curSurahNow && Number(navTop.extra.toSurah) === curSurahNow && currentScreen() === 'screen-quran-detail');
      if (isExactNavEntry || isCrossRefBack) {
        going = true;
        try { returnToPreviousContext(); } finally { going = false; }
        return;
      }
    }
    going = true;
    try {
      var targetOverlay = st.overlay || null;
      for (var i = 0; i < ALL_OVERLAYS.length; i++) {
        var ov = ALL_OVERLAYS[i];
        var el = document.getElementById(ov);
        if (!el) continue;
        var isOpen = el.classList.contains('active');
        var shouldBeOpen = (ov === targetOverlay);
        if (isOpen && !shouldBeOpen) closeOverlay(ov, { skipHistoryBack: true });
      }
      if (st.screen === 'screen-quran-detail' && st.quranId) {
        if (activeQuranId !== st.quranId || currentScreen() !== 'screen-quran-detail') {
          openQuran(st.quranId, typeof st.ayahIdx === 'number' ? st.ayahIdx : null);
        }
      } else if (st.screen === 'screen-dua-detail' && st.duaId) {
        if (activeDuaId !== st.duaId || currentScreen() !== 'screen-dua-detail') openDua(st.duaId);
      } else if (st.screen === 'screen-hadith-detail' && st.hadithId) {
        if (activeHadithId !== st.hadithId || currentScreen() !== 'screen-hadith-detail') openHadith(st.hadithId);
      } else if (st.screen === 'screen-night-detail' && typeof st.nightId === 'number') {
        if (activeNightId !== st.nightId || currentScreen() !== 'screen-night-detail') openNight(st.nightId);
      } else if (st.screen === 'screen-counter' && st.tasbihId) {
        if (activeId !== st.tasbihId || currentScreen() !== 'screen-counter') {
          activeId = st.tasbihId;
          openCounter(st.tasbihId);
        }
      } else if (st.screen && currentScreen() !== st.screen) {
        if (st.screen === 'screen-path' && st.pathState) restorePathState(st.pathState);
        else if (st.screen === 'screen-quran' && typeof renderQuranList === 'function') renderQuranList();
        else if (st.screen === 'screen-tasbih' && typeof renderTasbih === 'function') renderTasbih();
        else if (st.screen === 'screen-night' && typeof renderNightList === 'function') renderNightList();
        else if (st.screen === 'screen-library') {
          if (typeof renderDuaList === 'function') renderDuaList();
          if (typeof renderHadithList === 'function') renderHadithList();
        } else if (st.screen === 'screen-cal' && typeof renderProgress === 'function') renderProgress();
        try { _showScreen.call(window, st.screen, { restoreScroll: _screenScrollSnapshots[st.screen] }); } catch(err) {}
      }
      if (targetOverlay) {
        var ovEl = document.getElementById(targetOverlay);
        if (ovEl && !ovEl.classList.contains('active')) {
          if (targetOverlay === 'search-overlay') {
            openSearch();
          } else if (targetOverlay === 'read-mode' && st.readQuranId) {
            openRead(st.readQuranId, typeof st.ayahIdx === 'number' ? st.ayahIdx : null);
          } else if (targetOverlay === 'memorize-mode' && st.memId) {
            var memItem = getQuranById(st.memId) || getDuaById(st.memId) || getHadithById(st.memId);
            if (memItem) openMemorizeFor(memItem);
          } else if (targetOverlay === 'modal-bg' && st.modalKey) {
            openDay(st.modalKey);
          }
        }
      }
    } finally {
      going = false;
    }
  });

  window.goTasbihList = function() {
    if (activeId) saveNow();
    activeId = null;
    releaseWakeLock();
    if (_tabSession && _tabSession.tasbih) _tabSession.tasbih.screenId = 'screen-tasbih';
    if (typeof renderTasbih === 'function') renderTasbih();
    showScreen('screen-tasbih', { restoreScroll: _screenScrollSnapshots['screen-tasbih'] });
  };

  window.goDetailBack = function(fallbackFnName) {
    if (currentScreen() === 'screen-counter') {
      if (activeId) saveNow();
      activeId = null;
      releaseWakeLock();
    }
    if (currentScreen() === 'screen-quran-detail' && typeof IqraNavStack !== 'undefined' && typeof IqraNavStack.peekSnapshot === 'function') {
      var topSnap = IqraNavStack.peekSnapshot(IqraNavStack.getActiveTab());
      var curQMatch = /^q(\d+)$/.exec(String(activeQuranId || ''));
      var curSNum = curQMatch ? parseInt(curQMatch[1], 10) : 0;
      if (topSnap && topSnap.extra && curSNum && Number(topSnap.extra.toSurah) === curSNum && typeof returnToPreviousContext === 'function') {
        returnToPreviousContext();
        return;
      }
    }
    var st = history.state;
    var isColdDeepLink = !st || !st.fromScreen || st.fromScreen === currentScreen();
    if (!isColdDeepLink) {
      try { history.back(); return; } catch(e) {}
    }
    if (fallbackFnName && typeof window[fallbackFnName] === 'function') {
      window[fallbackFnName]();
      return;
    }
    if (typeof goHome === 'function') goHome();
  };

  window.goBack = function() {
    try { history.back(); } catch(e) {}
  };

  window.addEventListener('hashchange', function () {
    if (going || Date.now() < _popstateSuppressHashUntil) return;
    if (location.hash && location.hash.indexOf('#/') === 0) {
      applyPublicHashRoute(location.hash);
    }
  });
})();

/* ---------- PWA INSTALL & WIDGET PINNING ---------- */
function _detectInstallPlatform() {
  var ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}
function _isStandaloneInstalled() {
  try {
    if (typeof navigator !== 'undefined' && navigator.standalone === true) return true;
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  } catch (e) {}
  return false;
}
function _refreshWidgetInstallSurface() {
  if (typeof refreshWidgetsInstallUI === 'function') {
    try { refreshWidgetsInstallUI(); } catch (e) {}
  }
}

window.IqraInstall = {
  getState: function () {
    return {
      isStandalone: _isStandaloneInstalled(),
      canNativePrompt: !!deferredPrompt,
      platform: _detectInstallPlatform()
    };
  },
  promptNative: async function () {
    if (!deferredPrompt) return { ok: false, outcome: 'unavailable' };
    var ev = deferredPrompt;
    try {
      ev.prompt();
      var choice = await ev.userChoice;
      deferredPrompt = null;
      _refreshWidgetInstallSurface();
      if (choice && choice.outcome === 'accepted') {
        trackEvent('pwa_install', 'PWA установлено');
        if (typeof showMarkToast === 'function') showMarkToast('Iqra добавлена на главный экран');
        return { ok: true, outcome: 'accepted' };
      }
      return { ok: false, outcome: (choice && choice.outcome) || 'dismissed' };
    } catch (e) {
      deferredPrompt = null;
      _refreshWidgetInstallSurface();
      return { ok: false, outcome: 'error' };
    }
  }
};

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  _refreshWidgetInstallSurface();
  if (!_appSafeStoreGet('iqra_install_dismissed')) {
    setTimeout(() => {
      const b = document.getElementById('install-banner');
      if (b) b.classList.add('show');
    }, 3000);
  }
});
(function initIOSInstallBanner() {
  const isIOS = _detectInstallPlatform() === 'ios';
  const isStandalone = _isStandaloneInstalled();
  if (isIOS && !isStandalone && !_appSafeStoreGet('iqra_install_dismissed')) {
    setTimeout(() => {
      const b = document.getElementById('install-banner');
      if (!b) return;
      const txt = b.querySelector('.ib-text');
      if (txt) txt.textContent = 'Установить Iqra: «Поделиться» → «На экран Домой»';
      const ins = b.querySelector('.ib-install');
      if (ins) ins.textContent = 'Понятно';
      const later = b.querySelector('.ib-later');
      if (later) later.textContent = 'Скрыть';
      b.classList.add('show');
    }, 5000);
  }
})();
function installPWA() {
  const b = document.getElementById('install-banner');
  if (b) b.classList.remove('show');
  if (!deferredPrompt) {
    _appSafeStoreSet('iqra_install_dismissed', '1');
    return Promise.resolve(false);
  }
  return window.IqraInstall.promptNative().then(function (res) {
    return !!(res && res.ok);
  });
}
function dismissInstall() {
  const b = document.getElementById('install-banner');
  if (b) b.classList.remove('show');
  _appSafeStoreSet('iqra_install_dismissed', '1');
}
window.addEventListener('appinstalled', () => {
  const b = document.getElementById('install-banner');
  if (b) b.classList.remove('show');
  deferredPrompt = null;
  _appSafeStoreSet('iqra_install_dismissed', '1');
  _refreshWidgetInstallSurface();
});

/* ---------- STRUCTURE / INLINE CHECKS ---------- */
(function checkStructure(){
  var expected = ['screen-dashboard','screen-tasbih','screen-quran','screen-night','screen-dua','screen-hadith','screen-cal','screen-path','screen-library','screen-quran-detail','screen-night-detail','screen-dua-detail','screen-hadith-detail','screen-form','screen-counter','screen-settings','read-mode','memorize-mode','search-overlay','nav','modal-bg','onboarding','save-indicator'];
  var missing = [];
  expected.forEach(function(id){ if (!document.getElementById(id)) missing.push(id); });
  if (missing.length) console.error('⚠️ Структура — отсутствуют: ' + missing.join(', '));
  else console.log('✓ Структура: все ключевые элементы на месте');
})();
(function checkInlineHandlers(){
  var attrs = ['onclick','oninput','onchange','onsubmit'];
  var problems = [];
  attrs.forEach(function(a){
    document.querySelectorAll('[' + a + ']').forEach(function(el){
      var v = el.getAttribute(a) || '';
      if (/\s[a-z-]+=\s*$/.test(v)) {
        problems.push('<' + el.tagName.toLowerCase() + '> ' + a + '=' + JSON.stringify(v));
      }
      var opens = (v.match(/\(/g) || []).length;
      var closes = (v.match(/\)/g) || []).length;
      if (opens !== closes) problems.push('Скобки (' + opens + '/' + closes + '): ' + a + '=' + JSON.stringify(v));
    });
  });
  if (problems.length) { console.error('⚠️ Inline-обработчики — ' + problems.length + ':'); problems.forEach(function(p){ console.error('  • ' + p); }); }
  else console.log('✓ Inline-обработчики: парность в порядке');
})();

/* ---------- FOCUS MODE ---------- */
(function initFocusMode() {
  var body = document.getElementById('read-body');
  if (!body) return;
  var lastY = 0;
  var suppressUntil = 0;
  window.__iqraSuppressFocusHide = function (ms) {
    suppressUntil = Date.now() + (Number(ms) || 900);
    lastY = body.scrollTop || 0;
    setChromeHidden(false);
  };
  function setChromeHidden(hidden) {
    var rm = document.getElementById('read-mode');
    if (!rm) return;
    var header = rm.querySelector('.fs-header');
    var bnav = rm.querySelector('.fs-bottom-nav');
    rm.classList.toggle('fs-chrome-hidden', !!hidden);
    if (header) header.classList.toggle('fs-header-hidden', !!hidden);
    if (bnav) bnav.classList.toggle('fs-nav-hidden', !!hidden);
  }
  body.addEventListener('scroll', function() {
    var y = body.scrollTop;
    if (Date.now() < suppressUntil) {
      lastY = y;
      return;
    }
    if (y > 60 && y > lastY) setChromeHidden(true);
    else if (y < lastY - 8 || y < 60) setChromeHidden(false);
    lastY = y;
  }, { passive: true });
  body.addEventListener('click', function(e) {
    var rm = document.getElementById('read-mode');
    if (!rm || !rm.classList.contains('active')) return;
    if (window.getSelection && String(window.getSelection()).trim().length > 0) return;
    var t = e.target;
    if (t && t.closest && t.closest('button, a, input, select, textarea, label, summary, details, .ayah-actions-row, .read-toolbar, .read-sub-toolbar, .read-audio-bar, .ayah-jumper, .tajweed-legend, .read-surah-footer-nav')) return;
    var header = rm.querySelector('.fs-header');
    var isHidden = !!(header && header.classList.contains('fs-header-hidden'));
    if (body.scrollTop > 60 || isHidden) {
      setChromeHidden(!isHidden);
    }
  });
})();

/* ---------- HAPTIC ---------- */
(function initHaptic() {
  document.addEventListener('click', function(e) {
    if (!state || !state.settings || !state.settings.vibrate) return;
    if (e.target && e.target.closest && e.target.closest('#counter-area, #c-vibrate-btn, #c-target')) return;
    var el = e.target && e.target.closest && e.target.closest(
      '.btn, .icon-btn, .fab, .ayah-share-btn, .ayah-copy-btn, .ayah-play-btn, .star-btn, ' +
      '.path-chip, .nav button, .filter-chip, .preset-chip, .target-preset-chip, .cal-day, ' +
      '.ob-option, .rt-btn, .show-all-btn, .fs-bottom-nav button, .ip-tab, .seg button'
    );
    if (!el) return;
    var isSelection = el.matches('.path-chip, .nav button, .filter-chip, .preset-chip, .target-preset-chip, .cal-day, .ob-option, .ip-tab, .seg button');
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') {
      IqraPlatform.haptic(isSelection ? 'selection' : 'impact');
    } else {
      _appSafeVibrate(isSelection ? 8 : 16);
    }
  }, { passive: true });
})();

/* ---------- GOLD-LINK (hash-tags) ---------- */
document.addEventListener('click', function(e) {
  if (e.target && e.target.classList.contains('gold-link')) {
    const tag = e.target.getAttribute('data-tag');
    if (tag) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof closeSearch === 'function') closeSearch({ skipHistoryBack: true });
      if (typeof closeRead === 'function') closeRead({ skipHistoryBack: true });
      if (typeof openPathFilter === 'function') {
        openPathFilter(null, tag);
      } else {
        switchTab('path');
        setTimeout(() => setPathTag(tag), 50);
      }
    }
  }
});

/* v413: hero sheen data-t sync */
(function () {
  var SEL = '.spiritual-card .sc-ar-bismillah, .spiritual-card .sc-ar-alyaq, .dash-quote .dq-ar, .bismillah-card .b-ar';
  var queued = false;
  function mark() {
    queued = false;
    try {
      document.querySelectorAll(SEL).forEach(function (el) {
        var t = el.textContent || '';
        if (el.getAttribute('data-t') !== t) el.setAttribute('data-t', t);
      });
    } catch (e) {}
  }
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(mark);
  }
  function start() {
    mark();
    try {
      new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true });
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

/* v418: frame-busting except trusted preview hosts */
(function () {
  var host = '';
  try { host = window.location.hostname || ''; } catch (e) {}
  var isTrustedPreview = /(^|\.)run\.app$|^(localhost|127\.0\.0\.1)$/i.test(host);
  if (isTrustedPreview) return;
  try { if (window.top !== window.self) { document.documentElement.style.display = 'none'; window.top.location = window.self.location; } }
  catch (e) { document.documentElement.style.display = 'none'; }
})();

var _softReminderIdx = 0;
var _softReminderLoopTimer = null;
var _softReminderHideTimer = null;
var _activeSoftReminder = null;
var _lastUserActivityMs = Date.now();
var _softShownThisIdle = false;
var _lastSeenStorageKey = 'iqra_last_seen_ts';
var _entryAbsenceChecked = false;

function _getSafeLastSeenStore() {
  if (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeStorage) return IqraPlatform.safeStorage;
  return {
    getItem: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    setItem: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
}

function _recordLastSeenTs() {
  try { _getSafeLastSeenStore().setItem(_lastSeenStorageKey, String(Date.now())); } catch (e) {}
}

function _readLastSeenTs() {
  try {
    var v = parseInt(_getSafeLastSeenStore().getItem(_lastSeenStorageKey) || '0', 10);
    return isFinite(v) && v > 0 ? v : 0;
  } catch (e) { return 0; }
}

function _isUserImmersedInReading() {
  if (typeof document === 'undefined') return false;
  var readModeOpen = !!(document.getElementById('read-mode') && document.getElementById('read-mode').classList.contains('active'));
  var memOpen = !!(document.getElementById('memorize-mode') && document.getElementById('memorize-mode').classList.contains('active'));
  if (readModeOpen || memOpen) return true;
  var activeScr = document.querySelector('.screen.active');
  var scrId = activeScr ? activeScr.id : '';
  if (['screen-counter', 'screen-quran', 'screen-quran-detail', 'screen-hadith-detail', 'screen-dua-detail', 'screen-night-detail'].indexOf(scrId) !== -1) {
    return true;
  }
  if (scrId === 'screen-tasbih' && activeScr.classList && activeScr.classList.contains('is-adhkar-active')) {
    return true;
  }
  var audioEl = document.getElementById('iqra-audio-el');
  if (audioEl && !audioEl.paused && !audioEl.ended) return true;
  return false;
}

function _isSoftReminderEligibleNow(extraOpts) {
  if (typeof IqraPersonalDhikr === 'undefined') return false;
  var vis = typeof document !== 'undefined' ? document.visibilityState : 'visible';
  var modalOpen = !!(document.getElementById('modal-bg') && document.getElementById('modal-bg').classList.contains('active'));
  var onboardingActive = !!(document.getElementById('onboarding') && document.getElementById('onboarding').classList.contains('active'));
  var readModeOpen = !!(document.getElementById('read-mode') && document.getElementById('read-mode').classList.contains('active'));
  var memorizeOpen = !!(document.getElementById('memorize-mode') && document.getElementById('memorize-mode').classList.contains('active'));
  var toastOpen = !!(document.getElementById('toast') && document.getElementById('toast').classList.contains('show'));
  if (toastOpen) return false;
  var readingScreenActive = _isUserImmersedInReading();
  var audioEl = document.getElementById('iqra-audio-el');
  var audioPlaying = !!(audioEl && !audioEl.paused && !audioEl.ended);
  return IqraPersonalDhikr.canShowSoftReminderInUi(Object.assign({
    visibilityState: vis,
    modalOpen: modalOpen,
    onboardingActive: onboardingActive,
    readModeOpen: readModeOpen,
    memorizeOpen: memorizeOpen,
    readingScreenActive: readingScreenActive,
    audioPlaying: audioPlaying
  }, extraOpts || {}));
}

function dismissSoftReminder() {
  if (_softReminderHideTimer) {
    clearTimeout(_softReminderHideTimer);
    _softReminderHideTimer = null;
  }
  var banner = typeof document !== 'undefined' ? document.getElementById('soft-dhikr-banner') : null;
  if (banner) {
    banner.hidden = true;
    banner.classList.remove('is-visible');
  }
}

function showSoftDhikrReminder(forceShow) {
  if (typeof IqraPersonalDhikr === 'undefined' || typeof document === 'undefined') return false;
  var banner = document.getElementById('soft-dhikr-banner');
  if (!banner) return false;
  if (!forceShow && !_isSoftReminderEligibleNow()) return false;
  var toastEl = document.getElementById('toast');
  if (toastEl && toastEl.classList.contains('show') && !toastEl.classList.contains('has-action')) {
    toastEl.classList.remove('show');
    _toastActive = false;
  }
  var step = IqraPersonalDhikr.nextSoftReminder(_softReminderIdx);
  _softReminderIdx = step.nextIndex;
  _activeSoftReminder = step.message;

  banner.innerHTML =
    '<div class="sdb-body">' +
      '<div class="sdb-kicker">' + escapeHtml(step.message.kicker) + '</div>' +
      '<div class="sdb-title">' + escapeHtml(step.message.title) + '</div>' +
      (step.message.arabic ? '<div class="sdb-ar ar-font" dir="rtl" lang="ar">' + escapeHtml(step.message.arabic) + '</div>' : '') +
      '<div class="sdb-src">' + escapeHtml(step.message.source) + '</div>' +
    '</div>' +
    '<div class="sdb-actions">' +
      '<button type="button" class="btn secondary btn-inline" data-click=\'[["openSoftReminderTarget"]]\'>Зикр</button>' +
      '<button type="button" class="icon-btn ghost" data-click=\'[["dismissSoftReminder"]]\' aria-label="Скрыть напоминание"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>';
  banner.hidden = false;
  banner.classList.add('is-visible');

  if (_softReminderHideTimer) clearTimeout(_softReminderHideTimer);
  _softReminderHideTimer = setTimeout(dismissSoftReminder, 12000);
  return true;
}

function openSoftReminderTarget() {
  var target = (_activeSoftReminder && _activeSoftReminder.targetTab) || 'tasbih';
  dismissSoftReminder();
  if (typeof switchTab === 'function') switchTab(target);
}

function _checkSoftReminderOnEntryOrIdle(isEntryOrResume) {
  if (typeof IqraPersonalDhikr === 'undefined' || typeof IqraPersonalDhikr.evaluateSoftReminderTrigger !== 'function') return;
  var nowMs = Date.now();
  var modalOpen = !!(document.getElementById('modal-bg') && document.getElementById('modal-bg').classList.contains('active'));
  var onboardingActive = !!(document.getElementById('onboarding') && document.getElementById('onboarding').classList.contains('active'));
  var readModeOpen = !!(document.getElementById('read-mode') && document.getElementById('read-mode').classList.contains('active'));
  var memorizeOpen = !!(document.getElementById('memorize-mode') && document.getElementById('memorize-mode').classList.contains('active'));
  var audioEl = document.getElementById('iqra-audio-el');
  var decision = IqraPersonalDhikr.evaluateSoftReminderTrigger({
    visibilityState: typeof document !== 'undefined' ? document.visibilityState : 'visible',
    modalOpen: modalOpen,
    onboardingActive: onboardingActive,
    readModeOpen: readModeOpen,
    memorizeOpen: memorizeOpen,
    readingScreenActive: _isUserImmersedInReading(),
    audioPlaying: !!(audioEl && !audioEl.paused && !audioEl.ended),
    nowMs: nowMs,
    lastSeenMs: _readLastSeenTs(),
    lastActivityMs: _lastUserActivityMs,
    isEntryOrResume: !!isEntryOrResume,
    alreadyShownThisIdle: _softShownThisIdle
  });
  if (decision && decision.show) {
    if (decision.reason === 'idle') _softShownThisIdle = true;
    showSoftDhikrReminder(false);
  }
}

function initSoftDhikrScheduler() {
  if (_softReminderLoopTimer) { clearInterval(_softReminderLoopTimer); _softReminderLoopTimer = null; }
  _lastUserActivityMs = Date.now();
  _softShownThisIdle = false;

  if (!_entryAbsenceChecked) {
    _entryAbsenceChecked = true;
    var prevSeen = _readLastSeenTs();
    if (prevSeen > 0) {
      setTimeout(function () { _checkSoftReminderOnEntryOrIdle(true); }, 1800);
    }
    _recordLastSeenTs();
  }

  if (typeof document !== 'undefined' && !document._iqraActivityBound) {
    document._iqraActivityBound = true;
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(function (evName) {
      document.addEventListener(evName, function () {
        _lastUserActivityMs = Date.now();
        _softShownThisIdle = false;
      }, { passive: true, capture: true });
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        _recordLastSeenTs();
      } else if (document.visibilityState === 'visible') {
        _checkSoftReminderOnEntryOrIdle(true);
        _lastUserActivityMs = Date.now();
        _recordLastSeenTs();
      }
    });
    window.addEventListener('pagehide', _recordLastSeenTs);
  }

  // Check every 60s strictly for genuine idle (>= 3 min inactive on non-reading screen)
  _softReminderLoopTimer = setInterval(function () {
    _checkSoftReminderOnEntryOrIdle(false);
  }, 60000);
}

/* ---------- ЗОЛОТОЙ МЯГКИЙ ШТОРМ НА ГЛАВНОМ ЭКРАНЕ ---------- */
var _dashGoldenWaveCtrl = null;
var _dashGoldenWaveBooted = false;

function ensureDashboardGoldenWave() {
  if (_dashGoldenWaveCtrl) return _dashGoldenWaveCtrl;
  if (typeof IqraPersonalDhikr === 'undefined' || typeof IqraPersonalDhikr.createGoldenWaveController !== 'function') return null;
  var _toggleWaveClass = function (on) {
    if (typeof document === 'undefined') return;
    var dash = document.getElementById('screen-dashboard');
    var nav = document.getElementById('nav');
    if (dash) dash.classList.toggle('is-golden-wave', !!on);
    if (nav) nav.classList.toggle('is-golden-wave', !!on);
  };
  _dashGoldenWaveCtrl = IqraPersonalDhikr.createGoldenWaveController({
    durationMs: 3400,
    idleMs: 26000,
    prefersReducedMotion: _prefersReducedMotion,
    onDashboard: true,
    onStart: function () { _toggleWaveClass(true); },
    onEnd: function () { _toggleWaveClass(false); }
  });
  return _dashGoldenWaveCtrl;
}

function _syncDashboardGoldenWaveOnScreen(screenId) {
  var ctrl = ensureDashboardGoldenWave();
  if (!ctrl) return;
  ctrl.setOnDashboard(screenId === 'screen-dashboard');
}

function triggerDashboardGoldenWave(reason) {
  var ctrl = ensureDashboardGoldenWave();
  if (!ctrl) return false;
  var dashEl = typeof document !== 'undefined' ? document.getElementById('screen-dashboard') : null;
  var obEl = typeof document !== 'undefined' ? document.getElementById('onboarding') : null;
  if (!dashEl || !dashEl.classList.contains('active')) return false;
  if (obEl && obEl.classList.contains('active')) return false;
  if (reason === 'boot') {
    if (_dashGoldenWaveBooted) return false;
    _dashGoldenWaveBooted = true;
  }
  ctrl.setOnDashboard(true);
  return ctrl.trigger(reason || 'boot');
}

function touchDashboardGoldenWave() {
  var ctrl = ensureDashboardGoldenWave();
  if (ctrl) ctrl.touch();
}

function initDashboardGoldenWave() {
  ensureDashboardGoldenWave();
  if (typeof document !== 'undefined' && !document._iqraGoldenTouchBound) {
    document._iqraGoldenTouchBound = true;
    ['pointerdown', 'keydown', 'scroll'].forEach(function (evName) {
      document.addEventListener(evName, function () {
        touchDashboardGoldenWave();
      }, { passive: true, capture: true });
    });
  }
}

window.showModal = showModal;
window.closeModal = closeModal;
window.confirmAsync = confirmAsync;
window.showMarkToast = showMarkToast;
window.openDay = openDay;
window.renderEmptyStateHtml = renderEmptyStateHtml;
window.renderErrorStateHtml = renderErrorStateHtml;
window.renderSkeletonListHtml = renderSkeletonListHtml;
window.iqraRunTransition = iqraRunTransition;
window.returnToPreviousContext = returnToPreviousContext;
window.renderTafsirReturnBanner = renderTafsirReturnBanner;
window.dismissTafsirReturnBanner = dismissTafsirReturnBanner;
window.navigateToAyahFromTafsir = navigateToAyahFromTafsir;
window.snoozeActiveReminder = snoozeActiveReminder;
window.muteReminderRule = muteReminderRule;
window.renderLibraryMineList = renderLibraryMineList;
window.showSoftDhikrReminder = showSoftDhikrReminder;
window.dismissSoftReminder = dismissSoftReminder;
window.openSoftReminderTarget = openSoftReminderTarget;
function reloadApp() {
  if (typeof location !== 'undefined' && typeof location.reload === 'function') location.reload();
}

window.reloadApp = reloadApp;
window.triggerDashboardGoldenWave = triggerDashboardGoldenWave;
window.touchDashboardGoldenWave = touchDashboardGoldenWave;
