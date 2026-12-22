"use strict";

/* ============================================================
   SETTINGS.JS — Настройки, темы (sunrise/sunset), напоминания,
                 экспорт/импорт/сброс, дневная цель
   Проект «Икра» · v438
   ============================================================ */

/* ---------- OPEN SETTINGS ---------- */
function openSettings() {
  document.getElementById('daily-goal-input').value = state.settings.dailyGoal;
  document.getElementById('opt-autonext').checked = state.settings.autoNext;
  document.getElementById('opt-wake').checked = state.settings.wakeLock;
  document.getElementById('opt-vibrate').checked = state.settings.vibrate;
  var hapSub = document.getElementById('haptics-status-sub');
  if (hapSub && typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.getHapticsStatus === 'function') {
    var hs = IqraPlatform.getHapticsStatus();
    hapSub.textContent = hs.label || 'Лёгкий тактильный отклик при нажатии на счётчик';
  }
  document.getElementById('opt-goal-notify').checked = !!state.settings.goalNotify;
  var optBadge = document.getElementById('opt-badge-notify');
  if (optBadge) optBadge.checked = !!state.settings.badgeNotify;
  var optAn = document.getElementById('opt-analytics');
  if (optAn) optAn.checked = state.settings.analytics !== false;
  document.querySelectorAll('#theme-seg button').forEach(b=>b.classList.toggle('active', b.dataset.themeOpt===state.settings.theme));
  document.querySelectorAll('#size-seg button').forEach(b=>b.classList.toggle('active', parseFloat(b.dataset.size)===state.settings.arSize));
  var curTr = state.settings.quranTranslator === 'abuadel' ? 'abuadel' : 'kuliev';
  document.querySelectorAll('#translator-seg button').forEach(b=>b.classList.toggle('active', b.dataset.translatorOpt===curTr));
  renderSettingsArchitecture();
  renderSmartReminderSettings();
  renderReminders();
  if (typeof _syncCloudVaultUI === 'function') _syncCloudVaultUI();
  if (typeof renderCorruptedRecoveryBanner === 'function') renderCorruptedRecoveryBanner();
  var searchInp = document.getElementById('settings-search-input');
  if (searchInp && searchInp.value) {
    searchInp.value = '';
    filterSettingsRows('');
  }
  showScreen('screen-settings');
}

function renderSettingsArchitecture() {
  var methodSel = document.getElementById('prayer-method-select');
  var madhhabSel = document.getElementById('prayer-madhhab-select');
  var citySel = document.getElementById('prayer-city-select');
  var prefs = (state && state.settings && state.settings.prayerPrefs) || {};
  if (typeof IqraArchitecture !== 'undefined' && IqraArchitecture.IqraPrayer) {
    var P = IqraArchitecture.IqraPrayer;
    if (methodSel) {
      methodSel.innerHTML = P.METHODS.map(function (m) {
        return '<option value="' + escAttr(m.id) + '">' + esc(m.title) + '</option>';
      }).join('');
      methodSel.value = P.getMethod(prefs.method).id;
    }
    if (madhhabSel) {
      madhhabSel.innerHTML = P.ASR_MADHHABS.map(function (m) {
        return '<option value="' + escAttr(m.id) + '">' + esc(m.title) + '</option>';
      }).join('');
      madhhabSel.value = P.getAsrMadhhab(prefs.asrMadhhab).id;
    }
  }
  if (citySel && typeof IqraRetention !== 'undefined' && Array.isArray(IqraRetention.CITY_PRESETS)) {
    citySel.innerHTML = '<option value="">Не выбран (только общие напоминания)</option>' +
      IqraRetention.CITY_PRESETS.map(function (c) {
        return '<option value="' + escAttr(c.id) + '">' + esc(c.city) + '</option>';
      }).join('');
    var matchedCity = IqraRetention.CITY_PRESETS.find(function (c) { return c.city === prefs.city; });
    citySel.value = matchedCity ? matchedCity.id : '';
  }
  if (typeof renderRetentionSettings === 'function') renderRetentionSettings();
  var plansSlot = document.getElementById('plans-overview-slot');
  if (plansSlot && typeof IqraArchitecture !== 'undefined') {
    var freeCaps = IqraArchitecture.listCapabilities(IqraArchitecture.TIERS.FREE);
    var plusCaps = IqraArchitecture.listCapabilities(IqraArchitecture.TIERS.IQRA_PLUS);
    var renderCapList = function (list) {
      return '<ul class="plan-cap-list">' + list.map(function (c) {
        return '<li class="plan-cap-item"><div class="pci-title">' + esc(c.title) + '</div><div class="pci-sub">' + esc(c.summary) + '</div></li>';
      }).join('') + '</ul>';
    };
    var modules = (typeof IqraAccess !== 'undefined' && typeof IqraAccess.listModules === 'function')
      ? IqraAccess.listModules()
      : [
          {
            id: 'ACADEMY',
            title: 'Академия Икра',
            status: 'В разработке',
            summary: 'Пошаговый курс арабского алфавита, махраджа букв и практики чтения с нуля.',
            capabilityIds: ['arabic_tajweed_course']
          },
          {
            id: 'HIFZ_PLANNER',
            title: 'Тренажёр Хифза и Планировщик',
            status: 'В разработке',
            summary: 'Интервальное повторение аятов, личный ритм чтения и памятные даты Сунны.',
            capabilityIds: ['hifz', 'planner', 'sunnah_fasts']
          },
          {
            id: 'TAFSIR_JOURNAL',
            title: 'Справочник аятов и Дневник',
            status: 'В разработке',
            summary: 'Тематический обзор историй пророков, личный дневник размышлений и расширенная аналитика.',
            capabilityIds: ['prophets_encyclopedia', 'diary', 'extended_progress']
          },
          {
            id: 'QADA_CLOUD',
            title: 'Трекер Када и Облачный бэкап',
            status: 'В разработке',
            summary: 'Бережный календарь восполнения пропусков и резервное копирование между устройствами.',
            capabilityIds: ['qada_tracker', 'cloud_sync']
          }
        ];
    var capById = {};
    plusCaps.forEach(function (c) { capById[c.id] = c; });
    var renderedCapIds = {};
    var moduleCardsHtml = modules.map(function (mod) {
      var modCaps = (mod.capabilityIds || []).map(function (id) {
        if (capById[id]) renderedCapIds[id] = true;
        return capById[id];
      }).filter(Boolean);
      return '<div class="ipm-card" data-module="' + escAttr(mod.id) + '">' +
        '<div class="ipm-head">' +
          '<div class="ipm-title">' + esc(mod.title) + '</div>' +
          '<span class="ipm-badge">' + esc(mod.status || 'В разработке') + '</span>' +
        '</div>' +
        '<div class="ipm-desc">' + esc(mod.summary) + '</div>' +
        (modCaps.length
          ? '<ul class="ipm-caps">' + modCaps.map(function (c) {
              return '<li class="ipm-cap"><div class="ipm-cap-title">' + esc(c.title) + '</div><div class="ipm-cap-sub">' + esc(c.summary) + '</div></li>';
            }).join('') + '</ul>'
          : '') +
      '</div>';
    }).join('');
    var extraPlusCaps = plusCaps.filter(function (c) { return !renderedCapIds[c.id]; });

    var isDevMode = typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.isDeveloperMode === 'function' && IqraDevAccess.isDeveloperMode();
    var devStatusHtml = isDevMode
      ? '<div class="dev-status-bar" role="status">' +
          '<div><strong>Режим разработчика активен</strong><div class="sub">Счётчики аналитики исключены</div></div>' +
          '<button type="button" class="btn secondary btn-inline settings-inline-btn" data-click=\'[["disableDeveloperMode"]]\'>Выйти</button>' +
        '</div>'
      : '';

    plansSlot.innerHTML =
      '<div class="plan-block">' +
        '<div class="plan-head"><div class="plan-name">Бесплатно навсегда</div><span class="plan-status plan-status--active">Активно</span></div>' +
        '<div class="plan-desc">Священный Коран, таджвид, тафсиры, хадисы, дуа, тасбих и Умная книга остаются полностью бесплатными и работают офлайн.</div>' +
        renderCapList(freeCaps) +
      '</div>' +
      '<div class="plan-block plan-block--future">' +
        '<div class="plan-head"><div class="plan-name">Икра+ (готовится)</div><span class="plan-status">В разработке</span></div>' +
        '<div class="plan-desc">4 опциональных модуля обучения, хифза, дневника, трекера Када и облачного бэкапа. Базовое ядро и чтение Корана с таджвидом навсегда остаются бесплатными.</div>' +
        '<div class="ipm-grid">' + moduleCardsHtml + '</div>' +
        (extraPlusCaps.length ? renderCapList(extraPlusCaps) : '') +
        '<div class="plan-access-bar">' +
          '<button type="button" class="btn secondary btn-inline settings-inline-btn" id="settings-iqra-plus-btn" data-click=\'[["openIqraPlusModal"]]\'>Подробнее об Икра+ и тарифах</button>' +
          '<button type="button" class="btn secondary btn-inline settings-inline-btn" id="settings-access-code-btn" data-click=\'[["openAccessCodeSheet"]]\'>У меня есть код</button>' +
          '<button type="button" class="btn secondary btn-inline settings-inline-btn" id="settings-terms-btn" data-click=\'[["openTermsDraftModal"]]\'>Условия и данные</button>' +
        '</div>' +
        devStatusHtml +
      '</div>';
  }
}

function setPrayerPref(field, val) {
  if (!state || !state.settings) return;
  var cur = Object.assign({}, state.settings.prayerPrefs || {});
  cur[field] = val;
  if (typeof IqraArchitecture !== 'undefined' && IqraArchitecture.IqraPrayer) {
    state.settings.prayerPrefs = IqraArchitecture.IqraPrayer.normalizeLocation(cur);
  } else {
    state.settings.prayerPrefs = cur;
  }
  save();
  if (typeof renderRetentionSettings === 'function') renderRetentionSettings();
  if (typeof renderDashboard === 'function') renderDashboard();
}

function setPrayerCityPreset(presetId) {
  if (!state || !state.settings) return;
  var cur = Object.assign({}, state.settings.prayerPrefs || {});
  var preset = (typeof IqraRetention !== 'undefined' && Array.isArray(IqraRetention.CITY_PRESETS))
    ? IqraRetention.CITY_PRESETS.find(function (c) { return c.id === presetId; })
    : null;
  if (preset) {
    cur.city = preset.city;
    cur.lat = preset.lat;
    cur.lng = preset.lng;
  } else {
    cur.city = '';
    cur.lat = null;
    cur.lng = null;
  }
  if (typeof IqraArchitecture !== 'undefined' && IqraArchitecture.IqraPrayer) {
    state.settings.prayerPrefs = IqraArchitecture.IqraPrayer.normalizeLocation(cur);
  } else {
    state.settings.prayerPrefs = cur;
  }
  save();
  if (typeof renderRetentionSettings === 'function') renderRetentionSettings();
  if (typeof renderDashboard === 'function') renderDashboard();
}

function setDailyGoal(v) { state.settings.dailyGoal = Math.max(0, Math.min(1000000, parseInt(v)||0)); save(); }
function setAnalyticsPref(v) {
  if (!state || !state.settings) return;
  state.settings.analytics = !!v;
  saveNow();
  if (state.settings.analytics) {
    if (typeof window !== 'undefined' && typeof window.__iqraInjectUmami === 'function') {
      window.__iqraInjectUmami();
    }
    if (typeof window !== 'undefined' && typeof window.__iqraFlushAnalytics === 'function') {
      window.__iqraFlushAnalytics();
    }
  }
  if (typeof showMarkToast === 'function') {
    showMarkToast(state.settings.analytics ? 'Обезличенная статистика включена' : 'Обезличенная статистика отключена');
  }
}

/* ---------- SMART REMINDERS SETTINGS ---------- */
function _ensureSmartPrefs() {
  if (!state || !state.settings) return null;
  if (typeof IqraSmartReminders !== 'undefined') {
    state.settings.smartReminders = IqraSmartReminders.sanitizePrefs(state.settings.smartReminders);
  } else if (!state.settings.smartReminders || typeof state.settings.smartReminders !== 'object') {
    state.settings.smartReminders = {
      enabled: true, browserNotify: false, quietStart: '23:00', quietEnd: '05:00',
      categories: { adhkar: true, night: true, friday: true, motivation: true },
      mutedDate: '', dismissed: {}, notified: {}
    };
  }
  return state.settings.smartReminders;
}

function renderSmartReminderSettings() {
  var prefs = _ensureSmartPrefs();
  if (!prefs) return;
  var enEl = document.getElementById('opt-smart-enabled');
  if (enEl) enEl.checked = !!prefs.enabled;

  var nfEl = document.getElementById('opt-smart-notify');
  if (nfEl) nfEl.checked = !!prefs.browserNotify;

  var qsEl = document.getElementById('smart-quiet-start');
  if (qsEl) qsEl.value = prefs.quietStart || '23:00';
  var qeEl = document.getElementById('smart-quiet-end');
  if (qeEl) qeEl.value = prefs.quietEnd || '05:00';

  ['adhkar', 'night', 'friday', 'motivation'].forEach(function (cat) {
    var cb = document.getElementById('opt-smart-cat-' + cat);
    if (cb) cb.checked = !!(prefs.categories && prefs.categories[cat]);
  });

  var wrapEl = document.getElementById('smart-reminders-controls');
  if (wrapEl) {
    wrapEl.style.opacity = prefs.enabled ? '1' : '0.55';
  }

  var statusEl = document.getElementById('smart-notify-status');
  if (statusEl) {
    if (!('Notification' in window)) {
      statusEl.textContent = 'Браузерные уведомления недоступны в этом окружении (тихая карточка на главной продолжит работать).';
    } else if (Notification.permission === 'denied') {
      statusEl.textContent = 'Уведомления заблокированы в настройках браузера или системы.';
    } else if (prefs.browserNotify && Notification.permission === 'granted') {
      statusEl.textContent = 'Разрешено · срабатывает не чаще раза в окно, вне тихих часов.';
    } else {
      statusEl.textContent = 'Ненавязчивое уведомление браузера (по одному на окно времени).';
    }
  }

  var unmuteRow = document.getElementById('smart-unmute-row');
  if (unmuteRow) {
    unmuteRow.hidden = !(prefs.mutedDate && prefs.mutedDate === todayKey());
  }
}

function setSmartReminderEnabled(v) {
  var prefs = _ensureSmartPrefs();
  if (!prefs) return;
  prefs.enabled = !!v;
  save();
  renderSmartReminderSettings();
  if (typeof renderDashboard === 'function') renderDashboard();
}

async function requestNotificationWithExplainer() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  if (typeof confirmAsync === 'function') {
    var agreed = await confirmAsync(
      'Включить уведомления браузера?',
      'Приложение сможет присылать тихие напоминания вне активной вкладки. Без разрешения карточка на главной продолжит работать.',
      'Включить',
      'Не сейчас'
    );
    if (!agreed) return 'declined';
  }
  try {
    var perm = await Notification.requestPermission();
    return perm || 'default';
  } catch (e) {
    return 'error';
  }
}

async function setSmartReminderNotify(v) {
  var prefs = _ensureSmartPrefs();
  if (!prefs) return;
  if (!v) {
    prefs.browserNotify = false;
    save();
    renderSmartReminderSettings();
    return;
  }
  if (!('Notification' in window)) {
    prefs.browserNotify = false;
    save();
    renderSmartReminderSettings();
    if (typeof showMarkToast === 'function') showMarkToast('Уведомления браузера не поддерживаются здесь');
    return;
  }
  if (Notification.permission === 'granted') {
    prefs.browserNotify = true;
    save();
    renderSmartReminderSettings();
    if (typeof checkReminders === 'function') checkReminders();
    return;
  }
  if (Notification.permission === 'denied') {
    prefs.browserNotify = false;
    save();
    renderSmartReminderSettings();
    if (typeof showMarkToast === 'function') showMarkToast('Уведомления запрещены. Включите их в настройках браузера.', 3200);
    return;
  }
  var res = await requestNotificationWithExplainer();
  prefs.browserNotify = (res === 'granted');
  save();
  renderSmartReminderSettings();
  if (prefs.browserNotify && typeof checkReminders === 'function') checkReminders();
}

function setSmartReminderCategory(cat, v) {
  var prefs = _ensureSmartPrefs();
  if (!prefs || !prefs.categories) return;
  if (Object.prototype.hasOwnProperty.call(prefs.categories, cat)) {
    prefs.categories[cat] = !!v;
    save();
    if (typeof renderDashboard === 'function') renderDashboard();
  }
}

function setSmartReminderQuiet(field, v) {
  var prefs = _ensureSmartPrefs();
  if (!prefs) return;
  if (!/^\d{2}:\d{2}$/.test(String(v || ''))) return;
  if (field === 'start') prefs.quietStart = v;
  else if (field === 'end') prefs.quietEnd = v;
  save();
  if (typeof renderDashboard === 'function') renderDashboard();
}

function unmuteSmartRemindersToday() {
  var prefs = _ensureSmartPrefs();
  if (!prefs) return;
  prefs.mutedDate = '';
  prefs.dismissed = {};
  save();
  renderSmartReminderSettings();
  if (typeof renderDashboard === 'function') renderDashboard();
  if (typeof showMarkToast === 'function') showMarkToast('Умные напоминания снова активны');
}

/* ---------- REMINDERS & UNIFIED PLANNER (ТЗ-12) ---------- */
function _ensureRetentionPrefs() {
  if (!state || !state.settings) return null;
  if (typeof IqraRetention !== 'undefined') {
    state.settings.retentionPrefs = IqraRetention.sanitizePrefs(state.settings.retentionPrefs);
  } else if (!state.settings.retentionPrefs || typeof state.settings.retentionPrefs !== 'object') {
    state.settings.retentionPrefs = {
      quietStart: '22:00', quietEnd: '06:00', maxPerDay: 4, hideLockscreenText: true,
      prayerNotify: false, prayerLeadMin: 10, weeklySummaryEnabled: false, weeklySummaryLastSent: '',
      lastVisitDate: '', returnBannerDismissedDate: '',
      habitSuggestionDismissed: false, habitSuggestionAccepted: false,
      activityHours: {}, snoozed: {}, mutedRules: {}, firedCounts: {}, firedKeys: {}, deliveryLog: []
    };
  }
  return state.settings.retentionPrefs;
}

function renderRetentionSettings() {
  var rp = _ensureRetentionPrefs();
  if (!rp) return;
  var qs = document.getElementById('ret-quiet-start');
  var qe = document.getElementById('ret-quiet-end');
  var maxSel = document.getElementById('ret-max-per-day');
  var lockCb = document.getElementById('opt-ret-hide-lockscreen');
  var prayerCb = document.getElementById('opt-ret-prayer-notify');
  var weeklyCb = document.getElementById('opt-ret-weekly-summary');
  var platEl = document.getElementById('ret-platform-note');
  var prayerBtn = document.getElementById('open-prayer-times-btn');
  var unmuteWrap = document.getElementById('ret-muted-row');

  if (qs) qs.value = rp.quietStart || '22:00';
  if (qe) qe.value = rp.quietEnd || '06:00';
  if (maxSel) maxSel.value = String(rp.maxPerDay || 4);
  if (lockCb) lockCb.checked = rp.hideLockscreenText !== false;
  if (prayerCb) prayerCb.checked = !!rp.prayerNotify;
  if (weeklyCb) weeklyCb.checked = !!rp.weeklySummaryEnabled;

  var prayerDraftOn = typeof IqraAccess !== 'undefined' && typeof IqraAccess.isDraftEnabled === 'function' && IqraAccess.isDraftEnabled('prayerTimes');
  var pPrefs = (state && state.settings && state.settings.prayerPrefs) || {};
  var hasCity = pPrefs.lat != null && pPrefs.lng != null;
  if (prayerBtn) prayerBtn.hidden = !(prayerDraftOn && hasCity);
  document.querySelectorAll('[data-draft="prayer-times"]').forEach(function (el) { el.hidden = !prayerDraftOn; });

  if (platEl && typeof IqraRetention !== 'undefined') {
    var env = (typeof getInstallEnvironment === 'function') ? getInstallEnvironment() : { platform: 'desktop' };
    platEl.textContent = IqraRetention.getPlatformDeliveryInfo(env).note;
  }
  if (unmuteWrap) {
    var mutedCount = Object.keys(rp.mutedRules || {}).length;
    unmuteWrap.hidden = mutedCount === 0;
  }
}

async function setRetentionPref(field, val) {
  var rp = _ensureRetentionPrefs();
  if (!rp) return;
  if (field === 'quietStart' || field === 'quietEnd') {
    if (!/^\d{2}:\d{2}$/.test(String(val || ''))) return;
    rp[field] = val;
  } else if (field === 'maxPerDay') {
    rp.maxPerDay = Math.max(1, Math.min(12, parseInt(val, 10) || 4));
  } else if (field === 'hideLockscreenText') {
    rp.hideLockscreenText = !!val;
  } else if (field === 'weeklySummaryEnabled') {
    rp.weeklySummaryEnabled = !!val;
  } else if (field === 'prayerNotify') {
    var prayerDraftOn = typeof IqraAccess !== 'undefined' && typeof IqraAccess.isDraftEnabled === 'function' && IqraAccess.isDraftEnabled('prayerTimes');
    if (!prayerDraftOn) {
      rp.prayerNotify = false;
      save();
      renderRetentionSettings();
      return;
    }
    if (val) {
      var pPrefs = (state && state.settings && state.settings.prayerPrefs) || {};
      if (pPrefs.lat == null || pPrefs.lng == null) {
        if (typeof showMarkToast === 'function') showMarkToast('Сначала выберите город расчёта намаза выше', 3200);
        rp.prayerNotify = false;
        save();
        renderRetentionSettings();
        return;
      }
      if ('Notification' in window && Notification.permission === 'default') {
        await requestNotificationWithExplainer();
      }
    }
    rp.prayerNotify = !!val;
  }
  save();
  renderRetentionSettings();
}

function toggleAllReminders(turnOn) {
  if (!state || !Array.isArray(state.reminders)) return;
  var flag = !!turnOn;
  state.reminders.forEach(function (r) { if (r) r.on = flag; });
  if (!flag) {
    var rp = _ensureRetentionPrefs();
    if (rp) rp.prayerNotify = false;
    var sp = _ensureSmartPrefs();
    if (sp) { sp.enabled = false; sp.browserNotify = false; }
  }
  save();
  renderReminders();
  renderSmartReminderSettings();
  renderRetentionSettings();
  if (typeof renderDashboard === 'function') renderDashboard();
  if (typeof showMarkToast === 'function') {
    showMarkToast(flag ? 'Все напоминания по времени включены' : 'Напоминания отключены');
  }
}

function unmuteAllRetentionRules() {
  var rp = _ensureRetentionPrefs();
  if (!rp) return;
  rp.mutedRules = {};
  rp.snoozed = {};
  save();
  renderRetentionSettings();
  if (typeof showMarkToast === 'function') showMarkToast('Скрытые правила напоминаний возвращены');
}

function exportRemindersIcs() {
  if (typeof IqraRetention === 'undefined') return;
  var rp = _ensureRetentionPrefs();
  var prayerDraftOn = typeof IqraAccess !== 'undefined' && typeof IqraAccess.isDraftEnabled === 'function' && IqraAccess.isDraftEnabled('prayerTimes');
  var pPrefs = (state && state.settings && state.settings.prayerPrefs) || {};
  var prayerTimes = prayerDraftOn ? IqraRetention.computePrayerTimes(new Date(), pPrefs) : null;
  var ics = IqraRetention.buildRemindersIcs(state.reminders || [], prayerTimes, {
    now: new Date(),
    hideText: rp ? rp.hideLockscreenText !== false : true,
    includePrayers: !!(prayerDraftOn && prayerTimes && prayerTimes.hasLocation && rp && rp.prayerNotify)
  });
  var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'iqra-reminders.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  if (typeof showMarkToast === 'function') showMarkToast('Файл календаря .ics сохранён');
}

function openPrayerTimesModal() {
  if (typeof IqraRetention === 'undefined' || typeof showModal !== 'function') return;
  var prayerDraftOn = typeof IqraAccess !== 'undefined' && typeof IqraAccess.isDraftEnabled === 'function' && IqraAccess.isDraftEnabled('prayerTimes');
  if (!prayerDraftOn) {
    if (typeof showMarkToast === 'function') showMarkToast('Расчёт времени намаза в черновиках до завершения фикх-аудита');
    return;
  }
  var pPrefs = (state && state.settings && state.settings.prayerPrefs) || {};
  var res = IqraRetention.computePrayerTimes(new Date(), pPrefs);
  if (!res.hasLocation) {
    if (typeof showMarkToast === 'function') showMarkToast('Выберите город в Настройках для расчёта времени');
    return;
  }
  var nextP = IqraRetention.getNextPrayer(new Date(), pPrefs);
  var rows = res.prayers.map(function (p) {
    var isNext = nextP && nextP.id === p.id && !nextP.tomorrow;
    return '<div class="pt-row' + (isNext ? ' is-next' : '') + '">' +
      '<span class="pt-name">' + esc(p.label) + '</span>' +
      '<span class="pt-time">' + esc(p.time) + '</span>' +
    '</div>';
  }).join('');
  showModal(
    '<div class="prayer-sheet">' +
      '<div class="hc-kicker">' + esc(res.city) + ' · ' + esc(res.methodTitle) + '</div>' +
      '<h2>Время намаза на сегодня</h2>' +
      '<div class="pt-list">' + rows + '</div>' +
      '<p class="hc-note">Время ориентировочное (астрономический расчёт без местных поправок). Для точного расчёта ориентируйтесь по местности и расписанию местной мечети.</p>' +
      '<div class="shs-actions">' +
        '<button type="button" class="btn secondary" data-click=\'[["closeModal"],["openSettings"]]\'>Изменить город или метод</button>' +
      '</div>' +
    '</div>',
    { variant: 'sheet' }
  );
}

function openReminderLogModal() {
  var rp = _ensureRetentionPrefs();
  if (!rp || typeof showModal !== 'function') return;
  var list = Array.isArray(rp.deliveryLog) ? rp.deliveryLog.slice().reverse() : [];
  var itemsHtml = list.length
    ? list.slice(0, 12).map(function (it) {
        var dt = it.ts ? new Date(it.ts).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
        return '<div class="pt-row"><div><div class="pt-name">' + esc(it.title || 'Напоминание') + '</div><div class="hc-item-sub">' + esc(dt) + ' · ' + esc(it.channel === 'system' ? 'Уведомление' : 'В приложении') + '</div></div></div>';
      }).join('')
    : '<p class="hc-note">Записей пока нет. Журнал хранится только на этом устройстве и никуда не отправляется.</p>';
  showModal(
    '<div class="prayer-sheet">' +
      '<div class="hc-kicker">Локально на устройстве</div>' +
      '<h2>Журнал напоминаний</h2>' +
      '<div class="pt-list">' + itemsHtml + '</div>' +
      '<button type="button" class="btn secondary" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
    '</div>',
    { variant: 'sheet' }
  );
}

function renderReminders() {
  const el = document.getElementById('reminders-list');
  if (!el) return;
  if (!state.reminders.length) {
    el.innerHTML = '<div class="settings-reminders-empty">Пока нет напоминаний</div>';
    return;
  }
  el.innerHTML = state.reminders.map((r, i) => {
    var daysVal = r.days === 'weekdays' ? 'weekdays' : (r.days === 'weekends' ? 'weekends' : 'daily');
    return `<div class="reminder-row"><div class="rr-top"><input type="time" aria-label="Время напоминания" value="${escAttr(r.time)}" onchange="updateReminderField(${i},'time',this.value)"><select class="rr-days" aria-label="Дни недели" onchange="updateReminderField(${i},'days',this.value)"><option value="daily"${daysVal === 'daily' ? ' selected' : ''}>Каждый день</option><option value="weekdays"${daysVal === 'weekdays' ? ' selected' : ''}>В будни</option><option value="weekends"${daysVal === 'weekends' ? ' selected' : ''}>Выходные</option></select><label class="toggle"><input type="checkbox" role="switch" aria-label="Включить напоминание" ${r.on ? 'checked' : ''} onchange="toggleReminder(${i}, this.checked)"><span class="slider"></span></label><button type="button" class="del" data-click='[["deleteReminder",${i}]]' aria-label="Удалить"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div><input type="text" aria-label="Сообщение напоминания" value="${escAttr(r.message || '')}" placeholder="Сообщение (необязательно)" maxlength="200" onchange="updateReminderField(${i},'message',this.value)"></div>`;
  }).join('');
}
function addReminder() {
  if (state.reminders.length >= LIMITS.reminders) { showMarkToast('Максимум ' + LIMITS.reminders + ' напоминаний', 3200); return; }
  const t = document.getElementById('new-reminder-time').value;
  const mi = document.getElementById('new-reminder-msg');
  const daysEl = document.getElementById('new-reminder-days');
  const days = daysEl && ['weekdays', 'weekends'].indexOf(daysEl.value) !== -1 ? daysEl.value : 'daily';
  const msg = (mi ? mi.value : '').trim().slice(0, 200);
  if (!t || !/^\d{2}:\d{2}$/.test(t)) { showMarkToast('Укажите корректное время ЧЧ:ММ', 2600); return; }
  state.reminders.push({ id: 'rem_' + Date.now().toString(36) + '_' + state.reminders.length, time: t, days: days, on: true, lastFired: '', message: msg });
  if (mi) mi.value = '';
  save(); renderReminders(); showMarkToast('Напоминание добавлено');
}
function setReminderPreset(hhmm, msg) {
  if (!/^\d{2}:\d{2}$/.test(String(hhmm || ''))) return;
  var cleanMsg = String(msg || '').trim().slice(0, 200);
  var existing = state.reminders.find(function (r) { return r && r.time === hhmm; });
  if (existing) {
    existing.on = true;
    if (cleanMsg && !existing.message) existing.message = cleanMsg;
    showMarkToast('Напоминание на ' + hhmm + ' включено');
  } else {
    if (state.reminders.length >= LIMITS.reminders) {
      showMarkToast('Максимум ' + LIMITS.reminders + ' напоминаний', 3200);
      return;
    }
    state.reminders.push({ id: 'rem_' + Date.now().toString(36), time: hhmm, days: 'daily', on: true, lastFired: '', message: cleanMsg });
    showMarkToast('Добавлено напоминание на ' + hhmm);
  }
  save();
  renderReminders();
}
async function testReminderNotification() {
  var rp = _ensureRetentionPrefs();
  var rawMsg = 'Время чтения и поминания (тестовое напоминание)';
  var sysMsg = (rp && rp.hideLockscreenText !== false) ? 'Время для чтения или поминания' : rawMsg;
  if (typeof showReminderToastBanner === 'function') {
    showReminderToastBanner(rawMsg, { type: 'tab', id: 'tasbih', ruleId: 'test_rule' });
  } else if (typeof showMarkToast === 'function') {
    showMarkToast(rawMsg, 3500);
  }
  if ('Notification' in window) {
    if (Notification.permission === 'granted') {
      try { new Notification('Iqra · Напоминание', { body: sysMsg }); } catch (e) {}
    } else if (Notification.permission === 'default') {
      var perm = await requestNotificationWithExplainer();
      if (perm === 'granted') {
        try { new Notification('Iqra · Напоминание', { body: sysMsg }); } catch (e) {}
      }
    }
  }
}
function updateReminderField(i, field, v) {
  if (!state.reminders[i]) return;
  if (field === 'time') { if (!/^\d{2}:\d{2}$/.test(v)) return; state.reminders[i].time = v; }
  else if (field === 'days') { state.reminders[i].days = (v === 'weekdays' || v === 'weekends') ? v : 'daily'; }
  else if (field === 'message') { state.reminders[i].message = String(v || '').trim().slice(0, 200); }
  save();
}
function toggleReminder(i, v) { state.reminders[i].on = v; save(); }
function deleteReminder(i) { state.reminders.splice(i, 1); save(); renderReminders(); }

/* ---------- THEME / SUNRISE-SUNSET ---------- */
function _regionForTheme() {
  var off = -new Date().getTimezoneOffset() / 60;
  var table = {
     2: { lat: 54.7, lon:  20.5 },
     3: { lat: 55.75, lon: 37.62 },
     4: { lat: 56.3, lon:  44.0 },
     5: { lat: 55.0, lon:  60.0 },
     6: { lat: 55.0, lon:  73.0 },
     7: { lat: 55.0, lon:  83.0 },
     8: { lat: 52.3, lon: 104.3 },
     9: { lat: 48.5, lon: 135.0 },
    10: { lat: 48.5, lon: 135.0 },
    11: { lat: 48.5, lon: 135.0 },
    12: { lat: 48.5, lon: 135.0 }
  };
  return table[off] || { lat: 45, lon: off * 15 };
}
function getSunTimes(date) {
  const rad = Math.PI / 180;
  var region = _regionForTheme();
  const lat = region.lat * rad;
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = (date - start) + ((start.getTimezoneOffset() - date.getTimezoneOffset()) * 60000);
  const doy = Math.floor(diff / 86400000);
  const B = 360 / 365 * (doy - 81) * rad;
  const eqTime = 9.87 * Math.sin(2*B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const decl = 23.45 * Math.sin(360 * (284 + doy) / 365 * rad) * rad;
  const cosH = -Math.tan(lat) * Math.tan(decl);
  if (cosH > 1 || cosH < -1) return null;
  const H = Math.acos(cosH) / rad;
  const noonUTC = 720 - 4 * region.lon - eqTime;
  const tzMin = -date.getTimezoneOffset();
  return { sunriseMin: noonUTC - 4*H + tzMin, sunsetMin: noonUTC + 4*H + tzMin };
}
function _clearInlinePalette() {
  const s = document.documentElement.style;
  ['--bg','--card','--card2','--accent','--accent2','--text','--muted','--border','--accent-rgb','--ripple'].forEach(v => s.removeProperty(v));
}
function applyTheme() {
  const t = state.settings.theme;
  _clearInlinePalette();
  function setMetaTheme(color, scheme) {
    var el = document.querySelector('meta[name=theme-color]');
    if (el) el.setAttribute('content', color);
    try {
      document.documentElement.style.backgroundColor = color;
      document.documentElement.style.colorScheme = scheme;
      if (document.body) document.body.style.backgroundColor = color;
      var guard = document.querySelector('.ios-status-bar-guard');
      if (guard) guard.style.backgroundColor = color;
      var sup = document.querySelector('.ios-blur-suppressor');
      if (sup) sup.style.backgroundColor = color;
    } catch (e) {}
  }
  if (t === 'mono') {
    document.documentElement.setAttribute('data-theme', 'mono');
    setMetaTheme('#0B0B0B', 'dark');
  } else if (t === 'eink') {
    document.documentElement.setAttribute('data-theme', 'eink');
    setMetaTheme('#FFFFFF', 'light');
  } else if (t === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
    setMetaTheme('#F7F5EF', 'light');
  } else if (t === 'sepia') {
    document.documentElement.setAttribute('data-theme', 'sepia');
    setMetaTheme('#F4ECD8', 'light');
  } else if (t === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
    setMetaTheme('#050505', 'dark');
  } else {
    let isDark;
    let usedMedia = false;
    try {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        if (mq && typeof mq.matches === 'boolean') {
          isDark = !!mq.matches;
          usedMedia = true;
        }
      }
    } catch (e) {}
    if (!usedMedia) {
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const times = getSunTimes(now);
      if (times) {
        isDark = nowMin < times.sunriseMin || nowMin >= times.sunsetMin;
      } else {
        const h = now.getHours();
        isDark = (h >= 19 || h < 6);
      }
    }
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    setMetaTheme(isDark ? '#050505' : '#F7F5EF', isDark ? 'dark' : 'light');
  }
  document.querySelectorAll('#theme-seg button').forEach(b=>b.classList.toggle('active', b.dataset.themeOpt===t));
  if (typeof IqraTajweed !== 'undefined' && typeof IqraTajweed.refreshTajweedHighlightsTheme === 'function') {
    IqraTajweed.refreshTajweedHighlightsTheme();
  }
}
function setTheme(t){ state.settings.theme=t; save(); applyTheme(); }
function setArSize(s) { state.settings.arSize=parseFloat(s); save(); document.documentElement.style.setProperty('--ar-scale',s); document.querySelectorAll('#size-seg button').forEach(b=>b.classList.toggle('active',parseFloat(b.dataset.size)===parseFloat(s))); }
var _autoThemeMediaBound = false;
function _bindAutoThemeMediaListener() {
  if (_autoThemeMediaBound) return;
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (!mq) return;
    var onChange = function () {
      if (typeof state !== 'undefined' && state && state.settings && state.settings.theme === 'auto') {
        applyTheme();
      }
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      _autoThemeMediaBound = true;
    } else if (typeof mq.addListener === 'function') {
      mq.addListener(onChange);
      _autoThemeMediaBound = true;
    }
  } catch (e) {}
}
function scheduleAutoTheme() {
  _bindAutoThemeMediaListener();
  setTimeout(() => {
    if (state.settings.theme === 'auto') applyTheme();
    scheduleAutoTheme();
  }, 300000);
}

function renderCorruptedRecoveryBanner() {
  var slot = document.getElementById('settings-corrupted-recovery-slot');
  if (!slot) return;
  var hasRaw = false;
  try {
    var store = (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeStorage) ? IqraPlatform.safeStorage : localStorage;
    hasRaw = !!store.getItem('iqra_corrupted_backup');
  } catch (e) {}
  if (!hasRaw) {
    slot.innerHTML = '';
    return;
  }
  slot.innerHTML =
    '<div class="recovery-notice-card" role="region" aria-label="Резервная копия после сбоя">' +
      '<div class="recovery-notice-title">Сохранена повреждённая копия данных</div>' +
      '<div class="recovery-notice-sub">При запуске исходные данные не удалось прочитать целиком, поэтому мы сохранили их исходный текст отдельно и не удаляли. Вы можете скачать копию в файл.</div>' +
      '<div class="recovery-notice-actions">' +
        '<button type="button" class="btn secondary btn-inline" data-click=\'[["exportCorruptedBackup"]]\'>Скачать сохранённую копию</button>' +
        '<button type="button" class="btn secondary btn-inline" data-click=\'[["dismissCorruptedBackupNotice"],["renderCorruptedRecoveryBanner"]]\'>Скрыть</button>' +
      '</div>' +
    '</div>';
}

/* ---------- DATA: EXPORT / IMPORT / RESET ---------- */
function _csvSafeCell(val) {
  var s = String(val == null ? '' : val);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
function exportCSV() {
  var csv = 'Дата,Всего зикра,Детали (ID:кол-во)\n';
  var keys = Object.keys(state.history).sort();
  keys.forEach(function(k) {
    var data = state.history[k] || {};
    var details = JSON.stringify(data.byId || {}).replace(/"/g, "'");
    csv += _csvSafeCell(k) + ',' + _csvSafeCell(Number(data.total || 0)) + ',' + _csvSafeCell(details) + '\n';
  });
  var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'iqra-stats-' + todayKey() + '.csv';
  a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
  showMarkToast('Статистика сохранена');
  if (typeof trackUmamiEvent === 'function') trackUmamiEvent('backup_exported', { format: 'csv' });
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
    IqraPlatform.safeVibrate(15);
  }
}

function exportData() {
  let payload;
  if (typeof IqraSnapshot !== 'undefined' && typeof IqraSnapshot.exportUserSnapshot === 'function') {
    payload = IqraSnapshot.exportUserSnapshot(state, { legacySchema: BACKUP_SCHEMA });
  } else {
    var base = (typeof serializeCompactState === 'function') ? serializeCompactState(state) : Object.assign({}, state);
    payload = Object.assign({}, base, {
      __schema: BACKUP_SCHEMA,
      __exportedAt: new Date().toISOString()
    });
  }
  const data = JSON.stringify(payload, null, 2);
  const blob = new Blob([data], { type:'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'iqra-backup-' + todayKey() + '.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
  showMarkToast('Бэкап сохранён');
  if (typeof trackUmamiEvent === 'function') trackUmamiEvent('backup_exported', { format: 'json' });
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
    IqraPlatform.safeVibrate(15);
  }
}

/* ---------- IMPORT: ОЧИСТКА ВХОДНЫХ ДАННЫХ (v450) ----------
   Резервная копия — недоверенный ввод. Всё, что попадёт в state и затем в
   разметку, приводится к ожидаемым типам и диапазонам. */
function _impSafeId(id) { return (typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id)) ? id : null; }
function _impNumMap(raw) {
  const out = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    Object.keys(raw).forEach(function (k) {
      const v = raw[k];
      if (_impSafeId(k) && typeof v === 'number' && isFinite(v) && v >= 0) out[k] = Math.min(Math.floor(v), 10000000);
    });
  }
  return out;
}
function _impBoolMap(raw) {
  const out = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    Object.keys(raw).forEach(function (k) {
      if (_impSafeId(k) && raw[k] === true) out[k] = true;
    });
  }
  return out;
}
function sanitizeSettings(raw) {
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const base = defaultSettings();
  const num = function (v, min, max, d) { return (typeof v === 'number' && isFinite(v)) ? Math.min(max, Math.max(min, v)) : d; };
  const bool = function (v, d) { return typeof v === 'boolean' ? v : d; };
  const out = {};
  out.theme = ['auto', 'light', 'sepia', 'dark', 'mono', 'eink'].indexOf(src.theme) >= 0 ? src.theme : base.theme;
  out.quranTranslator = src.quranTranslator === 'abuadel' ? 'abuadel' : 'kuliev';
  out.audioReciter = ['ar.alafasy', 'ar.husary', 'ar.minshawi'].indexOf(src.audioReciter) >= 0 ? src.audioReciter : 'ar.alafasy';
  out.audioPauseSec = [0, 3, 5].indexOf(Number(src.audioPauseSec)) >= 0 ? Number(src.audioPauseSec) : 0;
  out.arSize = num(src.arSize, 0.8, 1.6, base.arSize);
  out.dailyGoal = Math.floor(num(src.dailyGoal, 0, 1000000, base.dailyGoal));
  ['autoNext', 'wakeLock', 'vibrate', 'goalNotify', 'badgeNotify'].forEach(function (k) { out[k] = bool(src[k], base[k]); });
  out.tajweedMode = bool(src.tajweedMode, false);
  out.analytics = bool(src.analytics, true);
  const lr = src.lastRead;
  out.lastRead = (lr && typeof lr === 'object' && ['quran', 'dua', 'hadith'].indexOf(lr.type) >= 0 && _impSafeId(lr.id))
    ? { type: lr.type, id: lr.id, ts: (typeof lr.ts === 'number' && isFinite(lr.ts)) ? lr.ts : Date.now() } : null;
  out.lastScreen = (typeof src.lastScreen === 'string' && /^screen-[a-z0-9-]{1,40}$/.test(src.lastScreen)) ? src.lastScreen : null;
  out.readScrolls = _impNumMap(src.readScrolls);
  out.readAyah = _impNumMap(src.readAyah);
  out.seenGuides = _impBoolMap(src.seenGuides);
  out.seenWhatsNewVersion = (typeof src.seenWhatsNewVersion === 'string' && /^[a-zA-Z0-9._-]{0,24}$/.test(src.seenWhatsNewVersion))
    ? src.seenWhatsNewVersion
    : '';
  const rp = (src.readerPrefs && typeof src.readerPrefs === 'object' && !Array.isArray(src.readerPrefs)) ? src.readerPrefs : {};
  out.readerPrefs = {
    showTranscription: bool(rp.showTranscription, base.readerPrefs.showTranscription),
    pageBatch: Math.floor(num(rp.pageBatch, 10, 200, base.readerPrefs.pageBatch))
  };
  if (typeof IqraArchitecture !== 'undefined' && IqraArchitecture.IqraPrayer) {
    out.prayerPrefs = IqraArchitecture.IqraPrayer.normalizeLocation(src.prayerPrefs);
  } else {
    out.prayerPrefs = Object.assign({}, base.prayerPrefs);
  }
  const sp = (src.syncPrefs && typeof src.syncPrefs === 'object' && !Array.isArray(src.syncPrefs)) ? src.syncPrefs : {};
  const rawCloudCode = typeof sp.cloudCode === 'string' ? sp.cloudCode.trim() : '';
  const safeCloudCode = (_isValidRemoteCloudKey(rawCloudCode) || /^iqrasync:[A-Za-z0-9+/=]{8,}$/.test(rawCloudCode))
    ? rawCloudCode.slice(0, 160000)
    : '';
  out.syncPrefs = {
    autoBackupHint: bool(sp.autoBackupHint, false),
    lastLocalSyncAt: Math.floor(num(sp.lastLocalSyncAt, 0, 9999999999999, 0)),
    cloudCode: safeCloudCode,
    lastCloudSyncAt: Math.floor(num(sp.lastCloudSyncAt, 0, 9999999999999, 0)),
    cloudConsent: bool(sp.cloudConsent, false)
  };
  if (typeof IqraSmartReminders !== 'undefined') {
    out.smartReminders = IqraSmartReminders.sanitizePrefs(src.smartReminders);
  } else {
    out.smartReminders = base.smartReminders;
  }
  if (typeof IqraRetention !== 'undefined') {
    out.retentionPrefs = IqraRetention.sanitizePrefs(src.retentionPrefs);
  } else {
    out.retentionPrefs = base.retentionPrefs;
  }
  const nc = (src.nightChecklist && typeof src.nightChecklist === 'object' && !Array.isArray(src.nightChecklist)) ? src.nightChecklist : {};
  out.nightChecklist = {
    date: (typeof nc.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(nc.date)) ? nc.date : '',
    done: Array.isArray(nc.done) ? nc.done.filter(function (n) { return typeof n === 'number' && isFinite(n) && n >= 0 && n < 50; }).map(Math.floor).slice(0, 50) : []
  };
  const allowedWidgets = ['goal_ring', 'night_check', 'mini_tasbih', 'daily_dhikr'];
  const wp = (src.widgetPrefs && typeof src.widgetPrefs === 'object' && !Array.isArray(src.widgetPrefs)) ? src.widgetPrefs : {};
  out.widgetPrefs = {
    enabled: Array.isArray(wp.enabled) ? wp.enabled.filter(function (w) { return allowedWidgets.indexOf(w) !== -1; }).slice(0, 8) : allowedWidgets.slice()
  };
  const kp = (src.khatmPlan && typeof src.khatmPlan === 'object' && !Array.isArray(src.khatmPlan)) ? src.khatmPlan : {};
  out.khatmPlan = {
    targetDays: Math.floor(num(kp.targetDays, 7, 365, 30)),
    currentPage: Math.floor(num(kp.currentPage, 1, 604, 1)),
    paused: bool(kp.paused, false),
    pausedReason: typeof kp.pausedReason === 'string' ? kp.pausedReason.slice(0, 60) : '',
    pausedAt: Math.floor(num(kp.pausedAt, 0, 9999999999999, 0)),
    completedPages: Array.isArray(kp.completedPages)
      ? Array.from(new Set(kp.completedPages.filter(function (p) { return typeof p === 'number' && isFinite(p) && p >= 1 && p <= 604; }).map(Math.floor))).sort(function (a, b) { return a - b; })
      : []
  };
  const ap = (src.adabPrefs && typeof src.adabPrefs === 'object' && !Array.isArray(src.adabPrefs)) ? src.adabPrefs : {};
  out.adabPrefs = {
    silenceMode: bool(ap.silenceMode, false),
    preEinkTheme: ['auto', 'light', 'sepia', 'dark', 'mono'].indexOf(ap.preEinkTheme) >= 0 ? ap.preEinkTheme : 'light'
  };
  return out;
}
/* История зикра: { 'ГГГГ-ММ-ДД': { total, byId: { id: число } } }.
   Приложение читает entry.total и entry.byId без проверок, поэтому структура приводится к ожидаемой. */
function sanitizeHistory(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const keys = Object.keys(raw).filter(function (k) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
    return m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31;
  }).sort();
  keys.slice(-LIMITS.historyDays).forEach(function (k) {
    const e = raw[k];
    if (!e || typeof e !== 'object' || Array.isArray(e)) return;
    const byId = _impNumMap(e.byId);
    let total = (typeof e.total === 'number' && isFinite(e.total) && e.total >= 0) ? Math.min(Math.floor(e.total), 10000000) : -1;
    if (total < 0) {
      total = 0;
      Object.keys(byId).forEach(function (id) { total += byId[id]; });
    }
    out[k] = { total: total, byId: byId };
  });
  return out;
}
function sanitizeReminders(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  raw.forEach(function (r, idx) {
    if (out.length >= LIMITS.reminders || !r || typeof r !== 'object') return;
    const m = /^(\d{2}):(\d{2})$/.exec(String(r.time || ''));
    if (!m || +m[1] > 23 || +m[2] > 59) return;
    var item = {
      time: m[1] + ':' + m[2],
      on: r.on === true,
      lastFired: (typeof r.lastFired === 'string' && /^[0-9-]{0,10}$/.test(r.lastFired)) ? r.lastFired : '',
      message: String(r.message == null ? '' : r.message).slice(0, 200)
    };
    if (typeof r.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(r.id)) item.id = r.id;
    if (r.days === 'weekdays' || r.days === 'weekends' || r.days === 'daily') item.days = r.days;
    out.push(item);
  });
  return out;
}

function _stripUnsafeImportKeys(val, depth) {
  if (val === null || typeof val !== 'object') return val;
  if ((depth || 0) > 40) return undefined;
  if (Array.isArray(val)) return val.map(function (x) { return _stripUnsafeImportKeys(x, (depth || 0) + 1); });
  const out = {};
  Object.keys(val).forEach(function (k) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
    out[k] = _stripUnsafeImportKeys(val[k], (depth || 0) + 1);
  });
  return out;
}

function _impCleanStr(val, maxLen) {
  return typeof val === 'string' ? val.slice(0, maxLen || 2000) : '';
}

function _impCleanTags(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(function (x) { return typeof x === 'string'; }).map(function (x) { return x.slice(0, 80); }).slice(0, 30);
}

function validateImport(rawInput) {
  let unwrapped = rawInput;
  if (typeof IqraSnapshot !== 'undefined' && typeof IqraSnapshot.unwrapEnvelope === 'function') {
    unwrapped = IqraSnapshot.unwrapEnvelope(rawInput);
    if (!unwrapped) return null;
  } else if (rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput) && (Object.prototype.hasOwnProperty.call(rawInput, 'payload') || (typeof rawInput.schemaVersion === 'number' && !Array.isArray(rawInput.tasbihs)))) {
    if (rawInput.schemaVersion !== 1 || !rawInput.payload || typeof rawInput.payload !== 'object' || Array.isArray(rawInput.payload)) return null;
    unwrapped = rawInput.payload;
  }
  const d = _stripUnsafeImportKeys(unwrapped, 0);
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  if (!Array.isArray(d.tasbihs)) return null;
  const safeId = (id) => (typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id)) ? id : null;
  const safe = {};
  safe.tasbihs = d.tasbihs.slice(0, LIMITS.tasbihs).filter(t => t && typeof t === 'object' && typeof t.target === 'number' && isFinite(t.target) && t.target > 0).map(t => {
    const id = safeId(t.id);
    if (!id) return null;
    const target = Math.min(LIMITS.targetMax, Math.max(1, Math.floor(t.target)));
    return {
      id: id,
      arabic: _impCleanStr(t.arabic, 2000),
      transcription: _impCleanStr(t.transcription, 1000),
      translation: _impCleanStr(t.translation, 2000),
      dalil: _impCleanStr(t.dalil, 4000),
      target: target,
      current: (typeof t.current === 'number' && isFinite(t.current) && t.current >= 0) ? Math.min(LIMITS.targetMax, Math.floor(t.current)) : 0,
      cycles: (typeof t.cycles === 'number' && isFinite(t.cycles) && t.cycles >= 0) ? Math.min(LIMITS.cyclesMax, Math.floor(t.cycles)) : 0,
      custom: t.custom === true
    };
  }).filter(Boolean);
  safe.settings = sanitizeSettings(d.settings);
  safe.history = sanitizeHistory(d.history);
  safe.reminders = sanitizeReminders(d.reminders);
  safe.duas = Array.isArray(d.duas) ? d.duas.slice(0, 500).filter(x => x && typeof x === 'object' && safeId(x.id)).map(x => ({
    id: safeId(x.id),
    title: _impCleanStr(x.title, 300),
    subtitle: _impCleanStr(x.subtitle, 400),
    arabic: _impCleanStr(x.arabic, 4000),
    transcription: _impCleanStr(x.transcription, 4000),
    translation: _impCleanStr(x.translation, 4000),
    note: _impCleanStr(x.note, 6000),
    source: _impCleanStr(x.source, 600),
    tags: _impCleanTags(x.tags),
    learned: x.learned === true
  })) : [];
  safe.hadiths = Array.isArray(d.hadiths) ? d.hadiths.slice(0, 500).filter(x => x && typeof x === 'object' && safeId(x.id)).map(x => ({
    id: safeId(x.id),
    title: _impCleanStr(x.title, 300),
    subtitle: _impCleanStr(x.subtitle, 400),
    arabic: _impCleanStr(x.arabic, 4000),
    transcription: _impCleanStr(x.transcription, 4000),
    translation: _impCleanStr(x.translation, 4000),
    note: _impCleanStr(x.note, 6000),
    source: _impCleanStr(x.source, 600),
    tags: _impCleanTags(x.tags),
    learned: x.learned === true
  })) : [];
  safe.migrations = _impBoolMap(d.migrations);
  safe.draft = (d.draft && typeof d.draft === 'object' && !Array.isArray(d.draft))
    ? {
        arabic: _impCleanStr(d.draft.arabic, 2000),
        transcription: _impCleanStr(d.draft.transcription, 1000),
        translation: _impCleanStr(d.draft.translation, 2000),
        target: (typeof d.draft.target === 'number' && isFinite(d.draft.target) && d.draft.target > 0)
          ? Math.min(LIMITS.targetMax, Math.floor(d.draft.target))
          : 33
      }
    : null;
  safe.favorites = Array.isArray(d.favorites) ? d.favorites.slice(0, 1000).filter(x => safeId(x)) : [];
  safe.bookmarks = Array.isArray(d.bookmarks) ? d.bookmarks.slice(0, 200).filter(function (x) {
    return x && typeof x === 'object' && safeId(x.id) && safeId(x.quranId)
      && typeof x.ayahIdx === 'number' && isFinite(x.ayahIdx) && x.ayahIdx >= 0;
  }).map(function (x) {
    return {
      id: safeId(x.id),
      quranId: safeId(x.quranId),
      ayahIdx: Math.min(300, Math.floor(x.ayahIdx)),
      label: _impCleanStr(x.label, 80),
      ts: (typeof x.ts === 'number' && isFinite(x.ts) && x.ts >= 0) ? Math.floor(x.ts) : Date.now()
    };
  }) : [];
  safe.quranLearned = {};
  if (d.quranProgress && typeof d.quranProgress === 'object' && !Array.isArray(d.quranProgress)) {
    Object.keys(d.quranProgress).forEach(function (id) {
      var val = d.quranProgress[id];
      if (safeId(id) && val && typeof val === 'object' && val.learned === true) {
        safe.quranLearned[id] = /^\d{4}-\d{2}-\d{2}$/.test(String(val.learnedAt || '')) ? val.learnedAt : '';
      }
    });
  }
  if (Array.isArray(d.quran)) {
    d.quran.forEach(function (x) {
      if (x && typeof x === 'object' && safeId(x.id) && x.learned === true) {
        safe.quranLearned[x.id] = /^\d{4}-\d{2}-\d{2}$/.test(String(x.learnedAt || '')) ? x.learnedAt : '';
      }
    });
  }
  safe.hifzWeakSpots = {};
  if (d.hifzWeakSpots && typeof d.hifzWeakSpots === 'object' && !Array.isArray(d.hifzWeakSpots)) {
    Object.keys(d.hifzWeakSpots).slice(0, 2000).forEach(function (k) {
      if (!/^[a-zA-Z0-9_:-]{1,64}$/.test(k)) return;
      var val = d.hifzWeakSpots[k];
      if (!val || typeof val !== 'object' || !Array.isArray(val.words)) return;
      var words = Array.from(new Set(val.words.filter(function (w) { return typeof w === 'number' && isFinite(w) && w >= 0 && w < 300; }).map(Math.floor))).sort(function (a, b) { return a - b; });
      if (words.length) {
        safe.hifzWeakSpots[k] = {
          words: words,
          updatedAt: (typeof val.updatedAt === 'number' && isFinite(val.updatedAt) && val.updatedAt >= 0) ? Math.floor(val.updatedAt) : Date.now()
        };
      }
    });
  }
  return safe;
}

function _applyValidatedBackup(validated, opts) {
  const options = opts || {};
  const quranLearned = validated.quranLearned || {};
  const nextState = Object.assign({}, validated);
  delete nextState.quranLearned;

  const currentMigrations = (state && state.migrations) ? state.migrations : {};
  const incomingMigrations = Object.assign({}, nextState.migrations || {});
  delete incomingMigrations.onboarded;
  const mergedMigrations = Object.assign({}, currentMigrations, incomingMigrations);
  mergedMigrations.onboarded = true;
  mergedMigrations.quran_v15 = true;
  mergedMigrations.quran_v16 = true;
  mergedMigrations.compactQuran_v1 = true;
  mergedMigrations.ruqyahGuideFix_v1 = false;
  mergedMigrations.ruqyahGuideFix_v2 = false;
  mergedMigrations.prophetTitleFix_v1 = false;

  state = Object.assign({}, state, nextState);
  var progressMap = {};
  Object.keys(quranLearned).forEach(function (id) {
    progressMap[id] = { learned: true, learnedAt: quranLearned[id] };
  });
  state.quranProgress = progressMap;
  state.quran = (typeof hydrateQuranFromProgress === 'function')
    ? hydrateQuranFromProgress(progressMap)
    : (typeof DEFAULT_QURAN !== 'undefined' ? JSON.parse(JSON.stringify(DEFAULT_QURAN)) : []);
  state.migrations = mergedMigrations;

  if (options.cloudCode) {
    state.settings = Object.assign({}, state.settings || {});
    state.settings.syncPrefs = Object.assign({}, state.settings.syncPrefs || {}, {
      cloudCode: options.cloudCode,
      lastCloudSyncAt: Date.now()
    });
  }
  saveNow();
  if (typeof load === 'function') state = load();
  if (typeof applyTheme === 'function') applyTheme();
  if (typeof setArSize === 'function' && state && state.settings) setArSize(state.settings.arSize);
  if (typeof renderDashboard === 'function') renderDashboard();
  if (typeof renderTasbih === 'function') renderTasbih();
  if (typeof renderDuaList === 'function') renderDuaList();
  if (typeof renderHadithList === 'function') renderHadithList();
  if (typeof renderQuranList === 'function') renderQuranList();
  if (typeof renderNightList === 'function') renderNightList();
  if (typeof renderProgress === 'function') renderProgress();
  if (typeof renderReminders === 'function') renderReminders();
  if (typeof renderSmartReminderSettings === 'function') renderSmartReminderSettings();
  var dg = document.getElementById('daily-goal-input');
  if (dg && state && state.settings) dg.value = state.settings.dailyGoal;
  if (options.navigateHome !== false && typeof showScreen === 'function') {
    showScreen('screen-dashboard');
  }
}

function importData(e) {
  const f = e.target.files[0]; if (!f) return;
  const maxBytes = (typeof IqraSnapshot !== 'undefined' && IqraSnapshot.MAX_SNAPSHOT_BYTES) ? IqraSnapshot.MAX_SNAPSHOT_BYTES : (5 * 1024 * 1024);
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.validateImportFile === 'function') {
    const check = IqraPlatform.validateImportFile(f, maxBytes);
    if (!check.ok) { showMarkToast(check.error || check.reason || 'Неверный файл копии', 3200); e.target.value = ''; return; }
  } else if (f.size > maxBytes) {
    showMarkToast('Файл слишком большой (лимит 5 МБ)', 3200); e.target.value = ''; return;
  }
  const r = new FileReader();
  r.onload = async () => {
    let parsed;
    try {
      parsed = (typeof safeJsonParseGuarded === 'function') ? safeJsonParseGuarded(r.result) : JSON.parse(r.result);
    } catch(err) {
      showMarkToast('Файл повреждён', 3200);
      e.target.value = '';
      return;
    }
    const validated = validateImport(parsed);
    if (!validated) { showMarkToast('Файл не похож на резервную копию', 3200); e.target.value = ''; return; }
    if (!await confirmAsync('Заменить текущие данные?', 'Существующие закладки, история и настройки будут заменены данными из файла.', 'Импортировать', 'Оставить')) { e.target.value = ''; return; }
    _applyValidatedBackup(validated, { navigateHome: true });
    if (typeof trackUmamiEvent === 'function') trackUmamiEvent('backup_imported', { source: 'file' });
    showMarkToast('Импортировано');
    e.target.value = '';
  };
  r.onerror = () => {
    showMarkToast('Не удалось прочитать выбранный файл', 3200);
    if (e && e.target) e.target.value = '';
  };
  r.readAsText(f);
}

async function resetAll() {
  if (!await confirmAsync('Удалить все данные?', 'Закладки, история и настройки сотрутся без восстановления. Сохраните файл заранее.', 'Удалить всё', 'Оставить')) return;
  try {
    if (typeof markResetInProgress === 'function') markResetInProgress(true);
    if (typeof window !== 'undefined') window.__iqraResetInProgress = true;
    var store = (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeStorage) ? IqraPlatform.safeStorage : localStorage;
    var knownKeys = [
      STORAGE_KEY,
      'iqra_data_pre_migration',
      'iqra_corrupted_backup',
      'iqra_last_tasbih',
      'iqra_install_dismissed',
      'iqra_tajweed_cache',
      'iqra_sync_remote_stub'
    ];
    knownKeys.forEach(function (k) { try { store.removeItem(k); } catch (e) {} });
    var allKeys = (typeof store.keys === 'function') ? store.keys() : [];
    if (!allKeys.length && typeof localStorage !== 'undefined') {
      for (var _ri = 0; _ri < localStorage.length; _ri++) {
        var _rk = localStorage.key(_ri);
        if (_rk) allKeys.push(_rk);
      }
    }
    allKeys.forEach(function (k) {
      if (k && k.indexOf('iqra_') === 0) {
        try { store.removeItem(k); } catch (e) {}
      }
    });
    if (typeof sessionStorage !== 'undefined') {
      try { sessionStorage.removeItem('iqra_nav_stacks_v1'); } catch (e) {}
      try { sessionStorage.removeItem('iqra_sw_reload_ts'); } catch (e) {}
    }
    if (typeof IqraIdbMirror !== 'undefined' && IqraIdbMirror && typeof IqraIdbMirror.clearMirror === 'function') {
      await Promise.race([
        IqraIdbMirror.clearMirror().catch(function () {}),
        new Promise(function (resolve) { setTimeout(resolve, 600); })
      ]);
    }
    try { if (typeof activeId !== 'undefined') activeId = null; } catch (e) {}
    try { if (typeof activeReadId !== 'undefined') activeReadId = null; } catch (e) {}
    if (typeof window !== 'undefined') {
      window.activeId = null;
      window.activeReadId = null;
    }
  } catch(e) {}
  location.reload();
}

const CLOUD_VAULT_ENDPOINT = 'https://textdb.dev/api/data/';

function _isValidRemoteCloudKey(val) {
  return typeof val === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(val.trim());
}

function _generateCloudVaultKey() {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('Безопасный генератор случайных чисел недоступен');
  }
  const buf = new Uint8Array(12);
  crypto.getRandomValues(buf);
  let hex = '';
  for (let i = 0; i < buf.length; i++) {
    hex += buf[i].toString(16).padStart(2, '0');
  }
  return 'iqra_v2_' + hex;
}

function _utf8ToB64(str) {
  if (typeof TextEncoder === 'function') {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  return btoa(unescape(encodeURIComponent(str)));
}

function _b64ToUtf8(b64) {
  const bin = atob(b64);
  if (typeof TextDecoder === 'function') {
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  return decodeURIComponent(escape(bin));
}

function _setCloudVaultStatus(text, tone) {
  const statusEl = document.getElementById('cloud-vault-status');
  if (!statusEl) return;
  statusEl.textContent = text || '';
  statusEl.classList.remove('is-success', 'is-error');
  if (tone === 'success') statusEl.classList.add('is-success');
  else if (tone === 'error') statusEl.classList.add('is-error');
}

function _formatCloudSyncTime(ts) {
  if (!ts || typeof ts !== 'number' || ts <= 0) return '';
  try {
    return new Date(ts).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (e) {
    return '';
  }
}

function _syncCloudVaultUI() {
  const sp = (state && state.settings && state.settings.syncPrefs) || {};
  const inputEl = document.getElementById('cloud-vault-code-input');
  const saveBtn = document.getElementById('cloud-vault-save-btn');
  const code = typeof sp.cloudCode === 'string' ? sp.cloudCode.trim() : '';
  if (inputEl && code) {
    inputEl.value = code;
  }
  if (saveBtn) {
    saveBtn.textContent = _isValidRemoteCloudKey(code) ? 'Обновить в облаке' : 'Сохранить в облако';
  }
  if (code) {
    const when = _formatCloudSyncTime(sp.lastCloudSyncAt);
    const kind = code.indexOf('iqrasync:') === 0 ? 'Автономный sync-код сохранён' : ('Код сейфа активен' + (when ? ' · обновлён ' + when : ''));
    _setCloudVaultStatus(kind, 'success');
  } else {
    _setCloudVaultStatus('', '');
  }
}

function _buildCloudPayload() {
  if (typeof IqraSnapshot !== 'undefined' && typeof IqraSnapshot.exportUserSnapshot === 'function') {
    return IqraSnapshot.exportUserSnapshot(state, { legacySchema: BACKUP_SCHEMA });
  }
  var base = (typeof serializeCompactState === 'function') ? serializeCompactState(state) : Object.assign({}, state);
  return Object.assign({}, base, { __schema: BACKUP_SCHEMA, __exportedAt: new Date().toISOString() });
}

async function _fetchWithCloudTimeout(url, init, timeoutMs) {
  if (typeof AbortController !== 'function') {
    return fetch(url, init);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(function () {
    try { ctrl.abort(); } catch (e) {}
  }, timeoutMs || 10000);
  try {
    return await fetch(url, Object.assign({}, init || {}, { signal: ctrl.signal }));
  } finally {
    clearTimeout(timer);
  }
}

async function saveToCloudVault(forceNew) {
  if (!state || !state.settings) return;
  if (!state.settings.syncPrefs) state.settings.syncPrefs = {};
  if (!state.settings.syncPrefs.cloudConsent && typeof confirmAsync === 'function') {
    var consentOk = await confirmAsync(
      'Облачный сейф и приватность',
      'Файловая копия надёжнее. Снимок отправится без сквозного шифрования на внешний сервис textdb.dev. Кто знает код, сможет открыть копию.',
      'Сохранить',
      'Оставить локально'
    );
    if (!consentOk) return;
    state.settings.syncPrefs.cloudConsent = true;
    saveNow();
  }
  const payload = _buildCloudPayload();
  if (!payload) {
    _setCloudVaultStatus('Не удалось подготовить снимок прогресса.', 'error');
    return;
  }
  const existing = state && state.settings && state.settings.syncPrefs && typeof state.settings.syncPrefs.cloudCode === 'string'
    ? state.settings.syncPrefs.cloudCode.trim()
    : '';
  const reuseExisting = !forceNew && _isValidRemoteCloudKey(existing);
  const vaultId = reuseExisting ? existing : _generateCloudVaultKey();
  const saveBtn = document.getElementById('cloud-vault-save-btn');
  const newBtn = document.getElementById('cloud-vault-new-btn');
  if (saveBtn) saveBtn.disabled = true;
  if (newBtn) newBtn.disabled = true;

  _setCloudVaultStatus(reuseExisting ? 'Обновление облачного сейфа…' : 'Создание облачного сейфа…', '');
  if (typeof showMarkToast === 'function') showMarkToast(reuseExisting ? 'Обновление облачного сейфа…' : 'Сохранение в облако…');

  try {
    const res = await _fetchWithCloudTimeout(CLOUD_VAULT_ENDPOINT + encodeURIComponent(vaultId), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 10000);
    if (!res.ok) throw new Error('HTTP ' + res.status);

    if (!state.settings.syncPrefs) state.settings.syncPrefs = {};
    state.settings.syncPrefs.cloudCode = vaultId;
    state.settings.syncPrefs.lastCloudSyncAt = Date.now();
    saveNow();
    _syncCloudVaultUI();

    if (typeof showMarkToast === 'function') showMarkToast(reuseExisting ? 'Облачный сейф обновлён!' : 'Облачный сейф создан!', 3500);
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') IqraPlatform.safeVibrate(15);
  } catch (e) {
    try {
      const jsonStr = JSON.stringify(payload);
      const syncCode = 'iqrasync:' + _utf8ToB64(jsonStr);
      if (!state.settings.syncPrefs) state.settings.syncPrefs = {};
      state.settings.syncPrefs.cloudCode = syncCode;
      state.settings.syncPrefs.lastCloudSyncAt = Date.now();
      saveNow();

      const inputEl = document.getElementById('cloud-vault-code-input');
      if (inputEl) inputEl.value = syncCode;
      if (saveBtn) saveBtn.textContent = 'Сохранить в облако';
      _setCloudVaultStatus('Облако недоступно — сохранён автономный sync-код. Скопируйте его для переноса.', 'success');
      if (typeof showMarkToast === 'function') showMarkToast('Создан автономный sync-код!', 4000);
    } catch (err2) {
      _setCloudVaultStatus('Не удалось создать резервный код.', 'error');
      if (typeof showMarkToast === 'function') showMarkToast('Ошибка сохранения в облако.', 4000);
    }
  } finally {
    if (saveBtn) saveBtn.disabled = false;
    if (newBtn) newBtn.disabled = false;
  }
}

function createNewCloudVault() {
  return saveToCloudVault(true);
}

async function clearCloudVaultCode() {
  if (typeof confirmAsync === 'function') {
    var ok = await confirmAsync(
      'Отвязать облачный сейф?',
      'Локальный код сейфа будет стёрт. Вы всегда сможете создать новый код или файл копии.',
      'Отвязать',
      'Оставить'
    );
    if (!ok) return;
  }
  var sp = (state && state.settings && state.settings.syncPrefs) || {};
  var oldCode = typeof sp.cloudCode === 'string' ? sp.cloudCode.trim() : '';
  if (_isValidRemoteCloudKey(oldCode)) {
    try {
      await _fetchWithCloudTimeout(CLOUD_VAULT_ENDPOINT + encodeURIComponent(oldCode), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cleared: true, updatedAt: Date.now() })
      }, 5000);
    } catch (e) {}
  }
  if (!state.settings.syncPrefs) state.settings.syncPrefs = {};
  state.settings.syncPrefs.cloudCode = '';
  state.settings.syncPrefs.lastCloudSyncAt = 0;
  state.settings.syncPrefs.cloudConsent = false;
  saveNow();
  _syncCloudVaultUI();
  _setCloudVaultStatus('Код отвязан. Облачный сейф сброшен.', 'success');
  if (typeof showMarkToast === 'function') showMarkToast('Код успешно отвязан', 3000);
}
window.clearCloudVaultCode = clearCloudVaultCode;

async function restoreFromCloudVault(codeArg) {
  const inputEl = document.getElementById('cloud-vault-code-input');
  const rawCode = (typeof codeArg === 'string' ? codeArg : (inputEl ? inputEl.value : '')) || '';
  const vaultId = rawCode.trim();
  if (!vaultId) {
    _setCloudVaultStatus('Введите код облачного сейфа или sync-код.', 'error');
    if (typeof showMarkToast === 'function') showMarkToast('Введите код сейфа или sync-код', 3000);
    return;
  }

  const loadBtn = document.getElementById('cloud-vault-load-btn');
  if (loadBtn) loadBtn.disabled = true;
  _setCloudVaultStatus('Загрузка из облачного сейфа…', '');
  if (typeof showMarkToast === 'function') showMarkToast('Загрузка из облачного сейфа…');

  try {
    const maxBytes = (typeof IqraSnapshot !== 'undefined' && IqraSnapshot.MAX_SNAPSHOT_BYTES) ? IqraSnapshot.MAX_SNAPSHOT_BYTES : (5 * 1024 * 1024);
    let data;
    if (vaultId.indexOf('iqrasync:') === 0) {
      const b64Part = vaultId.slice(9).replace(/\s+/g, '');
      if (b64Part.length > Math.ceil(maxBytes * 1.4)) throw new Error('Превышен допустимый размер sync-кода');
      const jsonStr = _b64ToUtf8(b64Part);
      if (jsonStr.length > maxBytes) throw new Error('Превышен допустимый размер снимка');
      data = (typeof safeJsonParseGuarded === 'function') ? safeJsonParseGuarded(jsonStr) : JSON.parse(jsonStr);
    } else if (_isValidRemoteCloudKey(vaultId)) {
      const res = await _fetchWithCloudTimeout(CLOUD_VAULT_ENDPOINT + encodeURIComponent(vaultId), {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      }, 10000);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const rawText = await res.text();
      if (rawText.length > maxBytes) throw new Error('Превышен допустимый размер облачного снимка');
      data = (typeof safeJsonParseGuarded === 'function') ? safeJsonParseGuarded(rawText) : JSON.parse(rawText);
      if (typeof data === 'string') {
        if (data.length > maxBytes) throw new Error('Превышен допустимый размер облачного снимка');
        data = (typeof safeJsonParseGuarded === 'function') ? safeJsonParseGuarded(data) : JSON.parse(data);
      }
    } else {
      throw new Error('Неверный формат кода сейфа');
    }

    const validated = validateImport(data);
    if (!validated) throw new Error('Некорректный формат резервной копии');

    if (typeof confirmAsync === 'function') {
      const ok = await confirmAsync(
        'Загрузить данные из облака?',
        'Текущие закладки, история и настройки на устройстве будут заменены копией из сейфа.',
        'Загрузить',
        'Оставить'
      );
      if (!ok) {
        _syncCloudVaultUI();
        return;
      }
    }

    _applyValidatedBackup(validated, { cloudCode: vaultId, navigateHome: false });
    if (typeof trackUmamiEvent === 'function') trackUmamiEvent('backup_imported', { source: 'cloud_vault' });
    _syncCloudVaultUI();
    _setCloudVaultStatus('Прогресс успешно загружен из облачного сейфа!', 'success');
    if (typeof showMarkToast === 'function') showMarkToast('Прогресс восстановлен из облака!', 4000);
  } catch (e) {
    _setCloudVaultStatus('Сейф не найден, пуст или введён неверный код.', 'error');
    if (typeof showMarkToast === 'function') showMarkToast('Сейф не найден или неверный код', 4000);
  } finally {
    if (loadBtn) loadBtn.disabled = false;
  }
}

function copyCloudVaultCode() {
  const inputEl = document.getElementById('cloud-vault-code-input');
  const val = inputEl ? inputEl.value.trim() : '';
  if (!val) {
    _setCloudVaultStatus('Сначала сохраните прогресс в облако или введите код.', 'error');
    if (typeof showMarkToast === 'function') showMarkToast('Сначала создайте или введите код сейфа', 3000);
    return;
  }
  const doneToast = function () {
    _setCloudVaultStatus('Код скопирован! Сохраните его в надёжном месте.', 'success');
    if (typeof showMarkToast === 'function') showMarkToast('Код скопирован в буфер обмена!', 3000);
  };
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(val).then(doneToast).catch(function () {
      try {
        inputEl.focus();
        inputEl.select();
        if (document.execCommand && document.execCommand('copy')) { doneToast(); return; }
      } catch (e) {}
      if (typeof showMarkToast === 'function') showMarkToast('Код выделен. Скопируйте его вручную', 3000);
    });
    return;
  }
  try {
    inputEl.focus();
    inputEl.select();
    if (document.execCommand && document.execCommand('copy')) { doneToast(); return; }
  } catch (e) {}
  if (typeof showMarkToast === 'function') showMarkToast('Код выделен. Скопируйте его вручную', 3000);
}

function jumpToSettingsGroup(groupKey) {
  if (typeof document === 'undefined') return;
  var searchEl = document.getElementById('settings-search-input');
  if (searchEl && searchEl.value) {
    searchEl.value = '';
    filterSettingsRows('');
  }
  var nav = document.getElementById('settings-quick-nav');
  if (nav) {
    nav.querySelectorAll('.filter-chip').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-sg-jump') === groupKey);
    });
  }
  var target = document.querySelector('#screen-settings .settings-group[data-sg-key="' + groupKey + '"]');
  if (target && typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
window.jumpToSettingsGroup = jumpToSettingsGroup;

function filterSettingsRows(q) {
  var query = (q || '').trim().toLowerCase();
  var groups = document.querySelectorAll('#screen-settings .settings-group');
  var techDet = (typeof document !== 'undefined') ? document.getElementById('settings-tech-details') : null;
  var matchedCount = 0;
  var matchedTech = false;
  groups.forEach(function (grp) {
    var titleEl = grp.querySelector('.sg-title') || grp.querySelector('.settings-group-title') || grp.querySelector('h3') || grp.querySelector('.sec-title');
    var titleText = titleEl ? String(titleEl.textContent || '') : '';
    var titleMatch = !query || titleText.toLowerCase().indexOf(query) !== -1;
    var filterables = Array.from(grp.querySelectorAll('.setting-row, .cloud-vault-box, .settings-data-actions, .settings-reminder-composer, .plans-overview'));
    if (!filterables.length) {
      var fallbackRows = Array.from(grp.querySelectorAll('.settings-row, .setting-item, li, label, div') || []);
      var groupText = titleText + ' ' + fallbackRows.map(function (r) { return r.textContent || ''; }).join(' ');
      var fallbackMatch = !query || groupText.toLowerCase().indexOf(query) !== -1;
      grp.hidden = !fallbackMatch;
      if (fallbackMatch) matchedCount++;
      return;
    }
    var anyItemMatch = false;
    filterables.forEach(function (item) {
      var draftKind = item.getAttribute ? item.getAttribute('data-draft') : '';
      if (draftKind === 'prayer-times') {
        var prayerDraftOn = typeof IqraAccess !== 'undefined' && typeof IqraAccess.isDraftEnabled === 'function' && IqraAccess.isDraftEnabled('prayerTimes');
        if (!prayerDraftOn) {
          item.hidden = true;
          return;
        }
      }
      if (draftKind === 'qibla') {
        var qiblaDraftOn = typeof IqraAccess !== 'undefined' && typeof IqraAccess.isDraftEnabled === 'function' && IqraAccess.isDraftEnabled('qibla');
        if (!qiblaDraftOn) {
          item.hidden = true;
          return;
        }
      }
      if (titleMatch) {
        item.hidden = false;
        anyItemMatch = true;
      } else {
        var rowMatch = String(item.textContent || '').toLowerCase().indexOf(query) !== -1;
        item.hidden = !rowMatch;
        if (rowMatch) {
          anyItemMatch = true;
          if (techDet && typeof techDet.contains === 'function' && techDet.contains(item)) {
            matchedTech = true;
          }
        }
      }
    });
    grp.hidden = !anyItemMatch;
    if (anyItemMatch) matchedCount++;
  });
  if (techDet) {
    if (query && matchedTech) techDet.open = true;
    else if (!query) techDet.open = false;
  }
  var emptyEl = document.getElementById('settings-search-empty');
  if (emptyEl) {
    emptyEl.hidden = (matchedCount > 0 || !query);
  }
}

async function requestPermissionWithExplainer(kind) {
  if (kind === 'notifications') {
    return requestNotificationWithExplainer();
  }
  if (kind === 'geolocation') {
    if (typeof confirmAsync === 'function') {
      var geoOk = await confirmAsync(
        'Определить город по геолокации?',
        'Координаты запрашиваются один раз и остаются только на вашем устройстве. Вы всегда можете выбрать город вручную.',
        'Определить',
        'Выбрать вручную'
      );
      if (!geoOk) return { ok: false, reason: 'declined' };
    }
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.requestGeolocationOnce === 'function') {
      return IqraPlatform.requestGeolocationOnce();
    }
    return { ok: false, reason: 'unsupported' };
  }
  if (kind === 'compass') {
    if (typeof confirmAsync === 'function') {
      var compOk = await confirmAsync(
        'Доступ к датчику компаса',
        'Данные ориентации устройства обрабатываются только локально и помогают уточнить направление без отправки куда-либо.',
        'Разрешить',
        'Показать азимут'
      );
      if (!compOk) return { ok: false, reason: 'declined' };
    }
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.probeCompass === 'function') {
      return IqraPlatform.probeCompass();
    }
    return { supported: false, permissionRequired: false, permissionState: 'unsupported' };
  }
  return { ok: false, reason: 'unknown' };
}

function syncAppBadge() {
  if (typeof IqraPlatform === 'undefined' || !IqraPlatform.safeBadging) return false;
  var enabled = !!(typeof state !== 'undefined' && state && state.settings && state.settings.badgeNotify);
  if (!enabled) {
    IqraPlatform.safeBadging.clear();
    return false;
  }
  var count = 0;
  try {
    if (typeof state !== 'undefined' && state && Array.isArray(state.reminders)) {
      count = state.reminders.filter(function (r) { return r && r.on; }).length;
    }
  } catch (e) {}
  return IqraPlatform.safeBadging.set(count);
}

async function setBadgeNotifyPref(val) {
  if (!state || !state.settings) return;
  if (val && typeof confirmAsync === 'function') {
    var ok = await confirmAsync(
      'Значок повторений на иконке?',
      'При включении установленное приложение сможет показывать число активных напоминаний на иконке (если платформа поддерживает Badging API).',
      'Включить',
      'Не сейчас'
    );
    if (!ok) {
      state.settings.badgeNotify = false;
      var cb = document.getElementById('opt-badge-notify');
      if (cb) cb.checked = false;
      save();
      syncAppBadge();
      return;
    }
  }
  state.settings.badgeNotify = !!val;
  save();
  syncAppBadge();
  if (typeof showMarkToast === 'function') {
    showMarkToast(state.settings.badgeNotify ? 'Значок повторений на иконке включён' : 'Значок повторений на иконке отключён');
  }
}

function openPlatformCapabilitiesModal() {
  if (typeof showModal !== 'function') return;
  var rows = (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.getCapabilityMatrix === 'function')
    ? IqraPlatform.getCapabilityMatrix()
    : [];
  var platLabel = (typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.getPlatformLabel === 'function')
    ? IqraDevAccess.getPlatformLabel()
    : 'Браузер';
  var supportedCount = rows.filter(function (r) { return r.supportedHere; }).length;
  var listHtml = rows.map(function (r) {
    return '<div class="cap-row">' +
      '<div class="cap-row-top">' +
        '<div class="cap-title">' + esc(r.title) + '</div>' +
        '<span class="cap-badge ' + (r.supportedHere ? 'is-on' : 'is-off') + '">' +
          (r.supportedHere ? 'Доступно здесь' : 'Запасной режим') +
        '</span>' +
      '</div>' +
      '<div class="cap-purpose">' + esc(r.purpose) + '</div>' +
      '<div class="cap-meta"><span>iOS: ' + esc(r.iosSupport) + '</span><span>Android: ' + esc(r.androidSupport) + '</span><span>Компьютер: ' + esc(r.desktopSupport) + '</span></div>' +
      '<div class="cap-fallback">Запасной способ: ' + esc(r.fallback) + '</div>' +
    '</div>';
  }).join('');

  showModal(
    '<div class="modal-head">' +
      '<div>' +
        '<div class="modal-kicker">' + esc(platLabel) + ' · доступно ' + supportedCount + ' из ' + rows.length + '</div>' +
        '<h2 class="modal-title">Возможности устройства и браузера</h2>' +
      '</div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="modal-body-pad">' +
      '<p class="hc-note">Все данные датчиков, геолокации и локального счётчика остаются только на вашем устройстве. Для каждой функции предусмотрен запасной способ.</p>' +
      '<div class="cap-matrix-list">' + listHtml + '</div>' +
      '<div class="shs-actions">' +
        '<button type="button" class="btn secondary" data-click=\'[["openHelpArticle","device-capabilities"]]\'>Подробнее в Экскурсии</button>' +
        '<button type="button" class="btn" data-click=\'[["closeModal"]]\'>Понятно</button>' +
      '</div>' +
    '</div>',
    { className: 'help-center-modal' }
  );
}

function openQiblaDraftModal() {
  if (typeof showModal !== 'function') return;
  var qiblaDraftOn = typeof IqraAccess !== 'undefined' && typeof IqraAccess.isDraftEnabled === 'function' && IqraAccess.isDraftEnabled('qibla');
  if (!qiblaDraftOn) {
    showModal(
      '<div class="modal-head">' +
        '<div>' +
          '<div class="modal-kicker">Черновик · ожидает фикх-аудит</div>' +
          '<h2 class="modal-title">Направление Киблы</h2>' +
        '</div>' +
        '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
      '<div class="modal-body-pad">' +
        '<div class="qibla-draft-box">' +
          '<p>Функция расчёта направления Киблы скрыта в черновиках до завершения фикх-аудита и проверки точности датчиков по местности.</p>' +
          '<p class="hc-note">Для точного определения направления ориентируйтесь по местным ориентирам и мечети.</p>' +
        '</div>' +
        '<button type="button" class="btn" data-click=\'[["closeModal"]]\'>Понятно</button>' +
      '</div>',
      { variant: 'sheet' }
    );
    return;
  }
  var prefs = (state && state.settings && state.settings.prayerPrefs) || {};
  var res = (typeof IqraQibla !== 'undefined' && IqraQibla.isValidCoords(prefs.lat, prefs.lng))
    ? {
        bearing: IqraQibla.computeQiblaBearing(prefs.lat, prefs.lng),
        distanceKm: IqraQibla.computeDistanceKm(prefs.lat, prefs.lng),
        guide: IqraQibla.getCalibrationGuide()
      }
    : null;
  showModal(
    '<div class="modal-head">' +
      '<div>' +
        '<div class="modal-kicker">Предварительный расчёт</div>' +
        '<h2 class="modal-title">Азимут Киблы</h2>' +
      '</div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="modal-body-pad">' +
      (res && res.bearing != null
        ? '<p class="qibla-azimuth-val">' + res.bearing + '° (' + esc(IqraQibla.getCardinalRu(res.bearing)) + ') · ' + res.distanceKm + ' км до Мекки</p>'
        : '<p class="hc-note">Выберите город в настройках для расчёта азимута.</p>') +
      '<button type="button" class="btn" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
    '</div>',
    { variant: 'sheet' }
  );
}

function openAccessCodeSheet() {
  if (typeof showModal !== 'function') return;
  var installId = (typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.getInstallId === 'function')
    ? IqraDevAccess.getInstallId()
    : '';
  showModal(
    '<div class="modal-head">' +
      '<div>' +
        '<div class="modal-kicker">Дополнительный доступ</div>' +
        '<h2 class="modal-title">У меня есть код</h2>' +
      '</div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="modal-body-pad access-code-form">' +
      '<p class="hc-note">Введите 24-символьный код формата 6 групп по 4 знака, выданный владельцем проекта. Регулярное чтение Корана и базовый функционал навсегда бесплатны и не требуют кода.</p>' +
      '<div class="field">' +
        '<label for="iqra-access-code-input">Служебный код доступа</label>' +
        '<input id="iqra-access-code-input" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX">' +
      '</div>' +
      (installId
        ? '<div class="hc-note">Локальный код установки (случайный идентификатор без привязки к устройству): <span>' + esc(installId) + '</span></div>'
        : '') +
      '<div id="iqra-access-code-status" class="cloud-vault-status" role="status" aria-live="polite"></div>' +
      '<div class="shs-actions">' +
        '<button type="button" class="btn" id="iqra-access-code-submit" data-click=\'[["submitAccessCode"]]\'>Проверить формат кода</button>' +
        '<button type="button" class="btn secondary" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
      '</div>' +
    '</div>',
    { variant: 'sheet' }
  );
}

function submitAccessCode() {
  var inp = document.getElementById('iqra-access-code-input');
  var statusEl = document.getElementById('iqra-access-code-status');
  var raw = inp ? inp.value : '';
  var check = (typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.validateAccessCodeSyntax === 'function')
    ? IqraDevAccess.validateAccessCodeSyntax(raw)
    : { valid: false, reason: 'unavailable' };
  if (inp && check.formatted) {
    inp.value = check.formatted;
  }
  if (!check.valid) {
    var errMsg = check.reason === 'empty'
      ? 'Введите код доступа из 24 символов.'
      : (check.reason === 'format'
        ? 'Ожидается 24 символа в формате 6 групп по 4 знака (без 0, O, I, l, 1).'
        : 'Модуль проверки недоступен.');
    if (statusEl) {
      statusEl.textContent = errMsg;
      statusEl.classList.remove('is-success');
      statusEl.classList.add('is-error');
    }
    return;
  }
  if (statusEl) {
    statusEl.textContent = 'Формат кода верный. Серверная проверка кодов готовится; локальный доступ без подтверждения сервера не выдаётся.';
    statusEl.classList.remove('is-error');
    statusEl.classList.add('is-success');
  }
}

function openIqraPlusModal() {
  var ent = typeof IqraEntitlements !== 'undefined' ? IqraEntitlements : null;
  var copy = ent ? ent.COPY : {
    title: 'Икра+ — инструменты для вашего личного пути',
    subtitle: 'Коран, тафсир, хадисы и дуа остаются бесплатными навсегда. «Икра+» — это инструменты, которые помогают учить, планировать и записывать',
    trialNote: '14 дней бесплатно. Без карты. Само не продлится',
    grantOffer: 'Если сейчас тяжело оплатить, напишите — мы откроем доступ на 3 месяца без вопросов',
    salesPendingNotice: 'Продажи и оплата на данном этапе ещё не запущены: модуль проходит фикх-аудит и серверную подготовку.'
  };
  var tools = ent ? ent.TOOL_ITEMS : [];
  var tiers = ent ? ent.PLAN_TIERS : [];
  var faqs = ent ? ent.FAQ_ITEMS : [];

  if (ent && typeof ent.trackMonetizationEvent === 'function') {
    ent.trackMonetizationEvent('premium_view');
  }

  var toolsHtml = tools.map(function (t) {
    return '<div class="ip-tool-card">' +
      '<div class="ip-tool-head">' +
        '<strong>' + esc(t.title) + '</strong>' +
        '<span class="ipm-badge">' + esc(t.status) + '</span>' +
      '</div>' +
      '<div class="ip-tool-desc">' + esc(t.description) + '</div>' +
    '</div>';
  }).join('');

  var tiersHtml = tiers.map(function (p) {
    return '<div class="ip-tier-card' + (p.recommended ? ' is-recommended' : '') + '">' +
      '<div class="ip-tier-head">' +
        '<span class="ip-tier-title">' + esc(p.title) + '</span>' +
        (p.recommended ? '<span class="ip-tier-tag">рекомендуем</span>' : '') +
      '</div>' +
      '<div class="ip-tier-price">' + esc(p.priceLabel) + '</div>' +
      '<div class="ip-tier-period">' + esc(p.periodLabel) + '</div>' +
    '</div>';
  }).join('');

  var faqHtml = faqs.map(function (item) {
    return '<details class="ip-faq-item">' +
      '<summary class="ip-faq-q">' + esc(item.q) + '</summary>' +
      '<div class="ip-faq-a">' + esc(item.a) + '</div>' +
    '</details>';
  }).join('');

  var html =
    '<div class="sm-top">' +
      '<div class="sm-drag" aria-hidden="true"></div>' +
      '<button type="button" class="sm-close" aria-label="Закрыть" data-click=\'[["closeModal"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="er-scroll iqra-plus-scroll">' +
      '<div class="ip-banner-badge">В разработке · Продажи не открыты</div>' +
      '<h2 class="er-title" id="iqra-plus-title">' + esc(copy.title) + '</h2>' +
      '<p class="er-sub">' + esc(copy.subtitle) + '</p>' +
      '<div class="ip-notice-box" role="note">' + esc(copy.salesPendingNotice) + '</div>' +
      '<h3 class="ip-sec-heading">Инструменты «Икра+»</h3>' +
      '<div class="ip-tools-list">' + toolsHtml + '</div>' +
      '<h3 class="ip-sec-heading">Планируемые тарифы (информационно)</h3>' +
      '<div class="ip-tiers-grid">' + tiersHtml + '</div>' +
      '<label class="ip-autorenew-preview">' +
        '<input type="checkbox" disabled aria-disabled="true">' +
        '<span>Продлевать автоматически (по умолчанию выключено; отключается в один тап)</span>' +
      '</label>' +
      '<div class="ip-trial-note">' + esc(copy.trialNote) + '</div>' +
      '<div class="ip-grant-box">' +
        '<strong>Помощь с оплатой</strong>' +
        '<div>' + esc(copy.grantOffer) + '</div>' +
      '</div>' +
      '<h3 class="ip-sec-heading">Частые вопросы</h3>' +
      '<div class="ip-faq-list">' + faqHtml + '</div>' +
    '</div>' +
    '<div class="sm-actions">' +
      '<button type="button" class="btn secondary sm-action-btn" id="ip-open-code-btn" data-click=\'[["closeModal"],["openAccessCodeSheet"]]\'>У меня есть код</button>' +
      '<button type="button" class="btn secondary sm-action-btn" id="ip-open-terms-btn" data-click=\'[["closeModal"],["openTermsDraftModal"]]\'>Условия и данные</button>' +
      '<button type="button" class="btn sm-close-btn" id="ip-close-btn" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
    '</div>';

  if (typeof showModal === 'function') {
    showModal(html, { className: 'modal sources-modal iqra-plus-modal', labelId: 'iqra-plus-title' });
  }
}

function openTermsDraftModal() {
  var html =
    '<div class="sm-top">' +
      '<div class="sm-drag" aria-hidden="true"></div>' +
      '<button type="button" class="sm-close" aria-label="Закрыть" data-click=\'[["closeModal"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="er-scroll">' +
      '<div class="ip-banner-badge">Подготовка к запуску · Оферта до первой продажи</div>' +
      '<h2 class="er-title" id="terms-draft-title">Условия, возврат и защита данных</h2>' +
      '<p class="er-sub">До открытия приёма платежей публичная оферта, порядок возвратов и реквизиты владельца находятся в юридической подготовке. Ниже зафиксированы технические гарантии приложения:</p>' +
      '<div class="sources-modal-list">' +
        '<div class="sources-modal-item"><b>Религиозное содержание — бесплатно навсегда</b><span>Текст Корана, переводы смыслов, тафсир Ибн Касира, хадисы, дуа и базовый тасбих не ограничиваются и не требуют оплаты.</span></div>' +
        '<div class="sources-modal-item"><b>Ваши данные принадлежат вам</b><span>Закладки, дневник и история практики после окончания любого тарифа не удаляются и не блокируются; экспорт JSON/CSV открыт всегда.</span></div>' +
        '<div class="sources-modal-item"><b>Прозрачное продление (376-ФЗ)</b><span>Автопродление никогда не предвыбирается по умолчанию; цена и дата продления показываются до оплаты, отмена выполняется в один тап.</span></div>' +
        '<div class="sources-modal-item"><b>Приватность без ПДн</b><span>Текущая версия приложения работает без обязательной регистрации, карт и рекламных трекеров.</span></div>' +
      '</div>' +
      '<div class="settings-sub-actions ip-terms-links">' +
        '<a class="btn secondary btn-inline" href="./privacy.html">Политика конфиденциальности</a>' +
        '<button type="button" class="btn secondary btn-inline" data-click=\'[["closeModal"],["openSourcesTransparencyModal"]]\'>Источники и проверки</button>' +
      '</div>' +
    '</div>' +
    '<div class="sm-actions">' +
      '<button type="button" class="btn secondary sm-action-btn" data-click=\'[["closeModal"],["openIqraPlusModal"]]\'>К «Икра+»</button>' +
      '<button type="button" class="btn sm-close-btn" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
    '</div>';

  if (typeof showModal === 'function') {
    showModal(html, { className: 'modal sources-modal terms-draft-modal', labelId: 'terms-draft-title' });
  }
}

/* ---------- E2EE ENCRYPTED BACKUP & MERGE (TZ-MASTER §7.3–7.4) ---------- */
function _setE2eeStatus(msg, tone) {
  var el = document.getElementById('e2ee-vault-status');
  if (!el) return;
  el.textContent = msg || '';
  el.classList.remove('is-success', 'is-error');
  if (tone === 'success') el.classList.add('is-success');
  else if (tone === 'error') el.classList.add('is-error');
}

function _buildCurrentFlatSnapshot() {
  if (typeof IqraSnapshot !== 'undefined' && typeof IqraSnapshot.exportUserSnapshot === 'function') {
    var env = IqraSnapshot.exportUserSnapshot(state, { legacySchema: BACKUP_SCHEMA });
    if (env && env.payload) {
      return Object.assign({
        schemaVersion: env.schemaVersion || 1,
        __schema: env.__schema || BACKUP_SCHEMA,
        app: 'iqra',
        exportedAt: env.exportedAt || new Date().toISOString()
      }, env.payload);
    }
  }
  var base = (typeof serializeCompactState === 'function') ? serializeCompactState(state) : Object.assign({}, state);
  return Object.assign({ schemaVersion: 1, app: 'iqra' }, base);
}

function openEncryptedBackupModal() {
  if (typeof showModal !== 'function') return;
  var hasCrypto = typeof IqraCryptoVault !== 'undefined' && typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle;
  var html =
    '<div class="sm-top">' +
      '<div class="sm-drag" aria-hidden="true"></div>' +
      '<button type="button" class="sm-close" aria-label="Закрыть" data-click=\'[["closeModal"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="er-scroll e2ee-scroll">' +
      '<div class="ip-banner-badge">AES-256-GCM · PBKDF2 310 000 · Локально</div>' +
      '<h2 class="er-title" id="e2ee-vault-title">Зашифрованная копия (E2EE)</h2>' +
      '<p class="er-sub">Данные шифруются на вашем устройстве перед сохранением. Без пароля или 260-битного ключа восстановления расшифровать файл невозможно.</p>' +
      (!hasCrypto
        ? '<div class="e2ee-alert" role="alert">Web Crypto API недоступен в текущем браузере. Используйте локальный экспорт JSON.</div>'
        : '') +
      '<div class="e2ee-section">' +
        '<label class="e2ee-field-lbl" for="e2ee-secret-input">Пароль или ключ восстановления (от 8 символов)</label>' +
        '<div class="e2ee-input-row">' +
          '<input id="e2ee-secret-input" class="e2ee-input" type="password" autocomplete="new-password" spellcheck="false" placeholder="Введите пароль или сгенерируйте ключ">' +
          '<button type="button" class="icon-btn ghost e2ee-eye-btn" id="e2ee-toggle-secret-btn" data-click=\'[["toggleE2eeSecretVisibility"]]\' aria-label="Показать пароль" aria-pressed="false"><svg class="ico ico-sm"><use href="#i-eye"/></svg></button>' +
        '</div>' +
        '<div class="e2ee-key-tools">' +
          '<button type="button" class="btn secondary btn-inline" id="e2ee-gen-key-btn" data-click=\'[["generateVaultRecoveryKeyUI"]]\'>Сгенерировать ключ восстановления</button>' +
          '<button type="button" class="btn secondary btn-inline" id="e2ee-copy-key-btn" data-click=\'[["copyVaultRecoveryKeyUI"]]\' hidden>Копировать ключ</button>' +
        '</div>' +
        '<div id="e2ee-recovery-box" class="e2ee-recovery-box" hidden>' +
          '<div class="e2ee-recovery-caption">Ключ восстановления (сохраните в надёжном месте — на устройстве он не запоминается):</div>' +
          '<code id="e2ee-recovery-value" class="e2ee-recovery-code"></code>' +
        '</div>' +
      '</div>' +
      '<div class="e2ee-section">' +
        '<label class="e2ee-merge-row">' +
          '<input type="checkbox" id="e2ee-merge-checkbox" checked>' +
          '<span>При восстановлении объединять с текущим прогрессом (без потерь закладок и истории)</span>' +
        '</label>' +
      '</div>' +
      '<div id="e2ee-vault-status" class="cloud-vault-status" role="status" aria-live="polite"></div>' +
      '<div class="e2ee-primary-actions">' +
        '<button type="button" class="btn" id="e2ee-export-btn" data-click=\'[["exportEncryptedBackup"]]\'' + (hasCrypto ? '' : ' disabled') + '>Сохранить зашифрованный файл</button>' +
        '<button type="button" class="btn secondary" id="e2ee-import-btn" data-click=\'[["@click","e2ee-import-file"]]\'' + (hasCrypto ? '' : ' disabled') + '>Расшифровать и восстановить</button>' +
      '</div>' +
    '</div>' +
    '<div class="sm-actions">' +
      '<button type="button" class="btn secondary sm-close-btn" id="e2ee-close-btn" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
    '</div>';

  showModal(html, { className: 'sources-modal e2ee-vault-modal', labelId: 'e2ee-vault-title' });
}

function generateVaultRecoveryKeyUI() {
  if (typeof IqraCryptoVault === 'undefined') {
    _setE2eeStatus('Модуль шифрования не загружен.', 'error');
    return;
  }
  try {
    var key = IqraCryptoVault.generateRecoveryKey();
    var inp = document.getElementById('e2ee-secret-input');
    var box = document.getElementById('e2ee-recovery-box');
    var valEl = document.getElementById('e2ee-recovery-value');
    var copyBtn = document.getElementById('e2ee-copy-key-btn');
    if (inp) inp.value = key;
    if (valEl) valEl.textContent = key;
    if (box) box.hidden = false;
    if (copyBtn) copyBtn.hidden = false;
    _setE2eeStatus('260-битный ключ восстановления создан. Сохраните его до экспорта файла.', 'success');
  } catch (err) {
    _setE2eeStatus((err && err.message) || 'Не удалось сгенерировать ключ.', 'error');
  }
}

async function copyVaultRecoveryKeyUI() {
  var valEl = document.getElementById('e2ee-recovery-value');
  var key = valEl ? String(valEl.textContent || '').trim() : '';
  if (!key) return;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(key);
    } else {
      throw new Error('no_clipboard');
    }
    _setE2eeStatus('Ключ восстановления скопирован в буфер обмена.', 'success');
    if (typeof showMarkToast === 'function') showMarkToast('Ключ скопирован');
  } catch (e) {
    _setE2eeStatus('Скопируйте ключ вручную из рамки выше.', 'error');
  }
}

async function exportEncryptedBackup() {
  if (typeof IqraCryptoVault === 'undefined') {
    _setE2eeStatus('Модуль шифрования недоступен.', 'error');
    return;
  }
  var inp = document.getElementById('e2ee-secret-input');
  var secret = inp ? String(inp.value || '').trim() : '';
  if (secret.length < IqraCryptoVault.MIN_PASSWORD_LEN) {
    _setE2eeStatus('Пароль или ключ должен быть не короче ' + IqraCryptoVault.MIN_PASSWORD_LEN + ' символов.', 'error');
    return;
  }
  _setE2eeStatus('Шифрование данных (PBKDF2 + AES-256-GCM)…', '');
  try {
    var snap = _buildCurrentFlatSnapshot();
    var envelope = await IqraCryptoVault.encryptSnapshot(snap, secret);
    var json = JSON.stringify(envelope, null, 2);
    var blob = new Blob([json], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'iqra-e2ee-backup-' + todayKey() + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    _setE2eeStatus('Зашифрованная копия сохранена. Пароль не сохранён на устройстве.', 'success');
    if (typeof showMarkToast === 'function') showMarkToast('Зашифрованная копия сохранена');
    if (typeof trackUmamiEvent === 'function') trackUmamiEvent('backup_exported', { format: 'e2ee_json' });
  } catch (err) {
    _setE2eeStatus((err && err.message) || 'Ошибка шифрования копии.', 'error');
  }
}

function importEncryptedBackupFile(e) {
  var fileInput = e && e.target ? e.target : document.getElementById('e2ee-import-file');
  var f = fileInput && fileInput.files ? fileInput.files[0] : null;
  if (!f) return;
  if (typeof IqraCryptoVault === 'undefined') {
    _setE2eeStatus('Модуль шифрования недоступен.', 'error');
    if (fileInput) fileInput.value = '';
    return;
  }
  var inp = document.getElementById('e2ee-secret-input');
  var secret = inp ? String(inp.value || '').trim() : '';
  if (secret.length < IqraCryptoVault.MIN_PASSWORD_LEN) {
    _setE2eeStatus('Сначала введите пароль или ключ восстановления (от ' + IqraCryptoVault.MIN_PASSWORD_LEN + ' символов), затем выберите файл.', 'error');
    if (fileInput) fileInput.value = '';
    return;
  }
  if (typeof f.size === 'number' && f.size <= 0) {
    _setE2eeStatus('Выбран пустой файл.', 'error');
    if (fileInput) fileInput.value = '';
    return;
  }
  var maxBytes = (typeof IqraSnapshot !== 'undefined' && IqraSnapshot.MAX_SNAPSHOT_BYTES) ? IqraSnapshot.MAX_SNAPSHOT_BYTES : (5 * 1024 * 1024);
  if (f.size > maxBytes * 2) {
    _setE2eeStatus('Файл слишком большой.', 'error');
    if (fileInput) fileInput.value = '';
    return;
  }
  var reader = new FileReader();
  reader.onerror = function () {
    _setE2eeStatus('Не удалось прочитать выбранный файл.', 'error');
    if (fileInput) fileInput.value = '';
  };
  reader.onload = async function () {
    try {
      var parsed = (typeof safeJsonParseGuarded === 'function') ? safeJsonParseGuarded(reader.result) : JSON.parse(reader.result);
      _setE2eeStatus('Проверка целостности и расшифровка…', '');
      var decrypted = await IqraCryptoVault.decryptSnapshot(parsed, secret);
      var incomingPlain = (decrypted && decrypted.payload && typeof decrypted.payload === 'object' && !Array.isArray(decrypted.payload))
        ? Object.assign({ schemaVersion: decrypted.schemaVersion || 1 }, decrypted.payload)
        : decrypted;
      var mergeCb = document.getElementById('e2ee-merge-checkbox');
      var shouldMerge = !mergeCb || mergeCb.checked;
      var candidate = incomingPlain;
      if (shouldMerge) {
        var localPlain = _buildCurrentFlatSnapshot();
        candidate = IqraCryptoVault.mergeSnapshots(localPlain, incomingPlain, { maxSchemaVersion: 2 });
      } else if (incomingPlain && Number(incomingPlain.schemaVersion || 1) > 2) {
        throw new Error('schema_too_new');
      }
      var validated = validateImport(candidate);
      if (!validated) {
        _setE2eeStatus('Расшифрованные данные не соответствуют структуре Икра.', 'error');
        return;
      }
      var title = shouldMerge ? 'Объединить данные из копии?' : 'Заменить текущие данные?';
      var body = shouldMerge
        ? 'Закладки, выученные суры и история зикра будут бережно объединены без потери локального прогресса.'
        : 'Текущие данные на этом устройстве будут полностью заменены расшифрованной копией.';
      if (typeof confirmAsync === 'function') {
        var ok = await confirmAsync(title, body, shouldMerge ? 'Объединить' : 'Заменить', 'Отмена');
        if (!ok) {
          _setE2eeStatus('Восстановление отменено.', '');
          return;
        }
      }
      _applyValidatedBackup(validated, { navigateHome: false });
      _setE2eeStatus(shouldMerge ? 'Данные объединены и сохранены.' : 'Данные восстановлены из копии.', 'success');
      if (typeof showMarkToast === 'function') showMarkToast('Зашифрованная копия применена');
      if (typeof trackUmamiEvent === 'function') trackUmamiEvent('backup_imported', { source: 'e2ee_file' });
    } catch (err) {
      var msg = (err && err.message === 'schema_too_new')
        ? 'Резервная копия создана в более новой версии Икра. Обновите приложение.'
        : ((err && err.message) || 'Не удалось расшифровать копию.');
      _setE2eeStatus(msg, 'error');
    } finally {
      if (fileInput) fileInput.value = '';
    }
  };
  reader.readAsText(f);
}

window.saveToCloudVault = saveToCloudVault;
window.createNewCloudVault = createNewCloudVault;
window.restoreFromCloudVault = restoreFromCloudVault;
window.copyCloudVaultCode = copyCloudVaultCode;
window.filterSettingsRows = filterSettingsRows;
window.setPrayerCityPreset = setPrayerCityPreset;
window.setRetentionPref = setRetentionPref;
window.toggleAllReminders = toggleAllReminders;
window.unmuteAllRetentionRules = unmuteAllRetentionRules;
window.exportRemindersIcs = exportRemindersIcs;
window.openPrayerTimesModal = openPrayerTimesModal;
window.openReminderLogModal = openReminderLogModal;
window.requestPermissionWithExplainer = requestPermissionWithExplainer;
window.syncAppBadge = syncAppBadge;
window.setBadgeNotifyPref = setBadgeNotifyPref;
window.openPlatformCapabilitiesModal = openPlatformCapabilitiesModal;
window.openQiblaDraftModal = openQiblaDraftModal;
window.openAccessCodeSheet = openAccessCodeSheet;
window.submitAccessCode = submitAccessCode;
window.openIqraPlusModal = openIqraPlusModal;
window.openTermsDraftModal = openTermsDraftModal;
function toggleE2eeSecretVisibility() {
  var inp = document.getElementById('e2ee-secret-input');
  var btn = document.getElementById('e2ee-toggle-secret-btn');
  if (!inp || !btn) return;
  var show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  btn.setAttribute('aria-pressed', show ? 'true' : 'false');
  btn.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
}

window.openEncryptedBackupModal = openEncryptedBackupModal;
window.generateVaultRecoveryKeyUI = generateVaultRecoveryKeyUI;
window.copyVaultRecoveryKeyUI = copyVaultRecoveryKeyUI;
window.exportEncryptedBackup = exportEncryptedBackup;
window.importEncryptedBackupFile = importEncryptedBackupFile;
window.toggleE2eeSecretVisibility = toggleE2eeSecretVisibility;