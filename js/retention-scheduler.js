"use strict";

/* ============================================================
   RETENTION-SCHEDULER.JS — ТЗ-12: Единый планировщик напоминаний,
   «Сегодня», откладывание, расчёт времени намаза и экспорт ICS.
   Чистый UMD-модуль: работает в браузере и в Node.js тестах.
   Принципы: без давления, без вины, без «серий», приватность на устройстве.
   ============================================================ */

(function (root) {
  var CITY_PRESETS = [
    { id: 'moscow', city: 'Москва', lat: 55.7558, lng: 37.6173, tz: 3 },
    { id: 'spb', city: 'Санкт-Петербург', lat: 59.9343, lng: 30.3351, tz: 3 },
    { id: 'kazan', city: 'Казань', lat: 55.7961, lng: 49.1064, tz: 3 },
    { id: 'mahachkala', city: 'Махачкала', lat: 42.9849, lng: 47.5047, tz: 3 },
    { id: 'grozny', city: 'Грозный', lat: 43.3180, lng: 45.6986, tz: 3 },
    { id: 'ufa', city: 'Уфа', lat: 54.7388, lng: 55.9721, tz: 5 },
    { id: 'ekb', city: 'Екатеринбург', lat: 56.8389, lng: 60.6057, tz: 5 },
    { id: 'nsk', city: 'Новосибирск', lat: 55.0084, lng: 82.9357, tz: 7 },
    { id: 'tashkent', city: 'Ташкент', lat: 41.2995, lng: 69.2401, tz: 5 },
    { id: 'almaty', city: 'Алматы', lat: 43.2220, lng: 76.8512, tz: 5 },
    { id: 'makkah', city: 'Мекка', lat: 21.4225, lng: 39.8262, tz: 3 },
    { id: 'istanbul', city: 'Стамбул', lat: 41.0082, lng: 28.9784, tz: 3 }
  ];

  var DEFAULT_MAX_PER_DAY = 4;

  function _pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatDateKey(date) {
    var d = date instanceof Date ? date : new Date();
    return d.getFullYear() + '-' + _pad2(d.getMonth() + 1) + '-' + _pad2(d.getDate());
  }

  function _validTime(val, fallback) {
    var m = /^(\d{2}):(\d{2})$/.exec(String(val || '').trim());
    if (!m) return fallback;
    var hh = parseInt(m[1], 10);
    var mm = parseInt(m[2], 10);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return fallback;
    return _pad2(hh) + ':' + _pad2(mm);
  }

  function _parseMinutes(hhmm) {
    var m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || ''));
    if (!m) return null;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  function formatMinutesHHMM(min) {
    var wrapped = ((Math.round(min) % 1440) + 1440) % 1440;
    return _pad2(Math.floor(wrapped / 60)) + ':' + _pad2(wrapped % 60);
  }

  function isWithinQuietHours(date, quietStart, quietEnd) {
    var sMin = _parseMinutes(quietStart);
    var eMin = _parseMinutes(quietEnd);
    if (sMin === null || eMin === null || sMin === eMin) return false;
    var d = date instanceof Date ? date : new Date();
    var nowMin = d.getHours() * 60 + d.getMinutes();
    if (sMin < eMin) return nowMin >= sMin && nowMin < eMin;
    return nowMin >= sMin || nowMin < eMin;
  }

  function defaultPrefs() {
    return {
      quietStart: '22:00',
      quietEnd: '06:00',
      maxPerDay: DEFAULT_MAX_PER_DAY,
      hideLockscreenText: true,
      prayerNotify: false,
      prayerLeadMin: 10,
      weeklySummaryEnabled: false,
      weeklySummaryLastSent: '',
      lastVisitDate: '',
      returnBannerDismissedDate: '',
      habitSuggestionDismissed: false,
      habitSuggestionAccepted: false,
      learningEnabled: true,
      lastTasbihTab: 'zikr',
      preferredCounts: {},
      dismissedHints: {},
      hisnState: { date: '', cat: 'morning', idx: 0, counts: {} },
      activityHours: {},
      snoozed: {},
      mutedRules: {},
      firedCounts: {},
      firedKeys: {},
      deliveryLog: []
    };
  }

  function _sanitizeStringMap(raw, maxEntries, valCheck) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).slice(0, maxEntries).forEach(function (k) {
      if (!/^[a-zA-Z0-9_:|.-]{1,80}$/.test(k)) return;
      var v = raw[k];
      if (valCheck(v)) out[k] = v;
    });
    return out;
  }

  function sanitizePrefs(raw) {
    var base = defaultPrefs();
    var src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    var maxPerDay = Number(src.maxPerDay);
    if (!Number.isFinite(maxPerDay)) maxPerDay = base.maxPerDay;
    maxPerDay = Math.max(1, Math.min(12, Math.floor(maxPerDay)));

    var leadMin = Number(src.prayerLeadMin);
    if (!Number.isFinite(leadMin)) leadMin = base.prayerLeadMin;
    leadMin = Math.max(0, Math.min(45, Math.floor(leadMin)));

    var actHours = {};
    if (src.activityHours && typeof src.activityHours === 'object' && !Array.isArray(src.activityHours)) {
      for (var h = 0; h < 24; h++) {
        var key = String(h);
        var c = Number(src.activityHours[key]);
        if (Number.isFinite(c) && c > 0) actHours[key] = Math.min(10000, Math.floor(c));
      }
    }

    var deliveryLog = [];
    if (Array.isArray(src.deliveryLog)) {
      src.deliveryLog.slice(-40).forEach(function (item) {
        if (!item || typeof item !== 'object') return;
        deliveryLog.push({
          ts: Number(item.ts || 0) || 0,
          key: String(item.key || '').slice(0, 80),
          title: String(item.title || '').slice(0, 120),
          channel: String(item.channel || 'inapp').slice(0, 24),
          status: String(item.status || 'sent').slice(0, 24)
        });
      });
    }

    var allowedTasbihTabs = ['zikr', 'morning', 'evening', 'after_salah', 'sleep', 'hisn_daily'];
    var rawTasbihTab = String(src.lastTasbihTab || 'zikr');
    var lastTasbihTab = allowedTasbihTabs.indexOf(rawTasbihTab) !== -1 ? rawTasbihTab : 'zikr';

    var rawHisn = (src.hisnState && typeof src.hisnState === 'object' && !Array.isArray(src.hisnState)) ? src.hisnState : {};
    var hisnCat = ['morning', 'evening', 'after_salah', 'sleep', 'hisn_daily'].indexOf(String(rawHisn.cat || '')) !== -1 ? String(rawHisn.cat) : 'morning';
    var hisnIdx = Number(rawHisn.idx);
    if (!Number.isFinite(hisnIdx) || hisnIdx < 0) hisnIdx = 0;
    hisnIdx = Math.min(100, Math.floor(hisnIdx));
    var hisnDate = /^\d{4}-\d{2}-\d{2}$/.test(String(rawHisn.date || '')) ? String(rawHisn.date) : '';
    var hisnCounts = _sanitizeStringMap(rawHisn.counts, 120, function (v) { return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10000; });

    var prefCounts = _sanitizeStringMap(src.preferredCounts, 48, function (v) { return typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 100000; });
    var dismissedHints = _sanitizeStringMap(src.dismissedHints, 24, function (v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v); });

    return {
      quietStart: _validTime(src.quietStart, base.quietStart),
      quietEnd: _validTime(src.quietEnd, base.quietEnd),
      maxPerDay: maxPerDay,
      hideLockscreenText: typeof src.hideLockscreenText === 'boolean' ? src.hideLockscreenText : base.hideLockscreenText,
      prayerNotify: typeof src.prayerNotify === 'boolean' ? src.prayerNotify : base.prayerNotify,
      prayerLeadMin: leadMin,
      weeklySummaryEnabled: typeof src.weeklySummaryEnabled === 'boolean' ? src.weeklySummaryEnabled : base.weeklySummaryEnabled,
      weeklySummaryLastSent: /^\d{4}-\d{2}-\d{2}$/.test(String(src.weeklySummaryLastSent || '')) ? String(src.weeklySummaryLastSent) : '',
      lastVisitDate: /^\d{4}-\d{2}-\d{2}$/.test(String(src.lastVisitDate || '')) ? String(src.lastVisitDate) : '',
      returnBannerDismissedDate: /^\d{4}-\d{2}-\d{2}$/.test(String(src.returnBannerDismissedDate || '')) ? String(src.returnBannerDismissedDate) : '',
      habitSuggestionDismissed: !!src.habitSuggestionDismissed,
      habitSuggestionAccepted: !!src.habitSuggestionAccepted,
      learningEnabled: typeof src.learningEnabled === 'boolean' ? src.learningEnabled : true,
      lastTasbihTab: lastTasbihTab,
      preferredCounts: prefCounts,
      dismissedHints: dismissedHints,
      hisnState: { date: hisnDate, cat: hisnCat, idx: hisnIdx, counts: hisnCounts },
      activityHours: actHours,
      snoozed: _sanitizeStringMap(src.snoozed, 32, function (v) { return typeof v === 'number' && Number.isFinite(v) && v > 0; }),
      mutedRules: _sanitizeStringMap(src.mutedRules, 64, function (v) { return v === true; }),
      firedCounts: _sanitizeStringMap(src.firedCounts, 14, function (v) { return typeof v === 'number' && Number.isFinite(v) && v >= 0; }),
      firedKeys: _sanitizeStringMap(src.firedKeys, 120, function (v) { return v === true; }),
      deliveryLog: deliveryLog
    };
  }

  /* ---------- OFFLINE PRAYER TIMES (SOLAR CALCULATION) ---------- */
  function _deg2rad(d) { return (d * Math.PI) / 180; }
  function _rad2deg(r) { return (r * 180) / Math.PI; }
  function _fixAngle(a) { return a - 360 * Math.floor(a / 360); }
  function _fixHour(h) { return h - 24 * Math.floor(h / 24); }

  function _julianDate(year, month, day) {
    if (month <= 2) {
      year -= 1;
      month += 12;
    }
    var A = Math.floor(year / 100);
    var B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + B - 1524.5;
  }

  function _sunPosition(jd) {
    var D = jd - 2451545.0;
    var g = _fixAngle(357.529 + 0.98560028 * D);
    var q = _fixAngle(280.459 + 0.98564736 * D);
    var L = _fixAngle(q + 1.915 * Math.sin(_deg2rad(g)) + 0.020 * Math.sin(_deg2rad(2 * g)));
    var e = 23.439 - 0.00000036 * D;
    var RA = _rad2deg(Math.atan2(Math.cos(_deg2rad(e)) * Math.sin(_deg2rad(L)), Math.cos(_deg2rad(L)))) / 15;
    var eqt = q / 15 - _fixHour(RA);
    var decl = _rad2deg(Math.asin(Math.sin(_deg2rad(e)) * Math.sin(_deg2rad(L))));
    return { decl: decl, eqt: eqt };
  }

  function _hourAngleTime(angleDeg, lat, decl, noonH, ccw) {
    var num = -Math.sin(_deg2rad(angleDeg)) - Math.sin(_deg2rad(lat)) * Math.sin(_deg2rad(decl));
    var den = Math.cos(_deg2rad(lat)) * Math.cos(_deg2rad(decl));
    if (Math.abs(den) < 1e-6) return noonH;
    var cosV = num / den;
    if (cosV < -0.999) cosV = -0.999;
    if (cosV > 0.999) cosV = 0.999;
    var T = _rad2deg(Math.acos(cosV)) / 15;
    return noonH + (ccw ? -T : T);
  }

  function _methodAngles(methodId) {
    var table = {
      dum_rf: { fajr: 18, isha: 15, ishaMin: null, title: 'ДУМ РФ' },
      mwl: { fajr: 18, isha: 17, ishaMin: null, title: 'MWL' },
      umm_al_qura: { fajr: 18.5, isha: null, ishaMin: 90, title: 'Умм аль-Кура' },
      egyptian: { fajr: 19.5, isha: 17.5, ishaMin: null, title: 'Египет' },
      karachi: { fajr: 18, isha: 18, ishaMin: null, title: 'Карачи' },
      isna: { fajr: 15, isha: 15, ishaMin: null, title: 'ISNA' }
    };
    return table[methodId] || table.dum_rf;
  }

  function computePrayerTimes(date, prayerPrefs) {
    var prefs = prayerPrefs && typeof prayerPrefs === 'object' ? prayerPrefs : {};
    var lat = Number(prefs.lat);
    var lng = Number(prefs.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return { hasLocation: false, city: prefs.city || '', prayers: [] };
    }
    var d = date instanceof Date ? date : new Date();
    var presetMatch = CITY_PRESETS.find(function (c) {
      return (prefs.city && c.city === prefs.city) || (Math.abs(c.lat - lat) < 0.01 && Math.abs(c.lng - lng) < 0.01);
    });
    var tzOffset = (typeof prefs.tzOffset === 'number' && Number.isFinite(prefs.tzOffset))
      ? prefs.tzOffset
      : (presetMatch && typeof presetMatch.tz === 'number' ? presetMatch.tz : (-d.getTimezoneOffset() / 60));

    var jd = _julianDate(d.getFullYear(), d.getMonth() + 1, d.getDate()) - lng / 360;
    var sun = _sunPosition(jd + 0.5);
    var noon = _fixHour(12 + tzOffset - lng / 15 - sun.eqt);

    var method = _methodAngles(prefs.method);
    var asrFactor = prefs.asrMadhhab === 'hanafi' ? 2 : 1;

    var fajrH = _hourAngleTime(method.fajr, lat, sun.decl, noon, true);
    var sunriseH = _hourAngleTime(0.833, lat, sun.decl, noon, true);
    var dhuhrH = noon + 1 / 60;
    var asrAngle = -_rad2deg(Math.atan(1 / (asrFactor + Math.tan(Math.abs(_deg2rad(lat - sun.decl))))));
    var asrH = _hourAngleTime(asrAngle, lat, sun.decl, noon, false);
    var maghribH = _hourAngleTime(0.833, lat, sun.decl, noon, false);
    var ishaH = method.ishaMin ? (maghribH + method.ishaMin / 60) : _hourAngleTime(method.isha, lat, sun.decl, noon, false);

    function mkPrayer(id, label, hrs) {
      var mins = Math.round(_fixHour(hrs) * 60);
      return { id: id, label: label, minutes: mins, time: formatMinutesHHMM(mins) };
    }

    return {
      hasLocation: true,
      city: prefs.city || 'Координаты устройства',
      methodTitle: method.title,
      prayers: [
        mkPrayer('fajr', 'Фаджр', fajrH),
        mkPrayer('sunrise', 'Восход', sunriseH),
        mkPrayer('dhuhr', 'Зухр', dhuhrH),
        mkPrayer('asr', 'Аср', asrH),
        mkPrayer('maghrib', 'Магриб', maghribH),
        mkPrayer('isha', 'Иша', ishaH)
      ]
    };
  }

  function getNextPrayer(date, prayerPrefs) {
    var d = date instanceof Date ? date : new Date();
    var res = computePrayerTimes(d, prayerPrefs);
    if (!res.hasLocation) return null;
    var nowMin = d.getHours() * 60 + d.getMinutes();
    var oblig = res.prayers.filter(function (p) { return p.id !== 'sunrise'; });
    for (var i = 0; i < oblig.length; i++) {
      if (oblig[i].minutes >= nowMin) {
        return {
          id: oblig[i].id,
          label: oblig[i].label,
          time: oblig[i].time,
          minutesLeft: oblig[i].minutes - nowMin,
          tomorrow: false,
          city: res.city
        };
      }
    }
    var tom = new Date(d.getTime() + 86400000);
    var tomRes = computePrayerTimes(tom, prayerPrefs);
    var nextFajr = (tomRes.prayers || []).find(function (p) { return p.id === 'fajr'; }) || oblig[0];
    return {
      id: nextFajr.id,
      label: nextFajr.label,
      time: nextFajr.time,
      minutesLeft: (1440 - nowMin) + nextFajr.minutes,
      tomorrow: true,
      city: res.city
    };
  }

  /* ---------- UNIFIED REMINDER SCHEDULER ---------- */
  function _matchesScheduleDays(days, date) {
    if (!days || days === 'daily') return true;
    var dow = date.getDay();
    if (days === 'weekdays') return dow >= 1 && dow <= 5;
    if (days === 'weekends') return dow === 0 || dow === 6;
    if (Array.isArray(days)) return days.indexOf(dow) !== -1;
    return true;
  }

  function formatLockscreenCopy(rule, prefs) {
    var hide = !prefs || prefs.hideLockscreenText !== false;
    if (hide) {
      if (rule && rule.kind === 'prayer') {
        return {
          title: 'Iqra · Время намаза',
          body: 'Наступило время: ' + (rule.prayerLabel || 'молитвы')
        };
      }
      return {
        title: 'Iqra · Напоминание',
        body: 'Время для чтения или поминания'
      };
    }
    return {
      title: (rule && rule.title) || 'Iqra | Читай',
      body: (rule && rule.body) || 'Время зикра и чтения Корана'
    };
  }

  function computeSnoozeTargetMs(kind, nowDate) {
    var d = nowDate instanceof Date ? nowDate : new Date();
    var ts = d.getTime();
    if (kind === '10m') return ts + 10 * 60000;
    if (kind === '1h') return ts + 60 * 60000;
    if (kind === 'tomorrow') {
      var tom = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 9, 0, 0, 0);
      return tom.getTime();
    }
    return ts + 10 * 60000;
  }

  function evaluateDueReminders(ctx) {
    var c = ctx && typeof ctx === 'object' ? ctx : {};
    var now = c.now instanceof Date ? c.now : new Date();
    var prefs = sanitizePrefs(c.retentionPrefs);
    if (c.onboarded === false) return [];
    if (isWithinQuietHours(now, prefs.quietStart, prefs.quietEnd)) return [];

    var today = formatDateKey(now);
    var countToday = Number(prefs.firedCounts[today] || 0);
    if (countToday >= prefs.maxPerDay) return [];

    var nowMs = now.getTime();
    var nowMin = now.getHours() * 60 + now.getMinutes();
    var due = [];
    var reminders = Array.isArray(c.reminders) ? c.reminders : [];

    reminders.forEach(function (r, idx) {
      if (!r || !r.on) return;
      var ruleId = r.id || ('rem_' + idx + '_' + (r.time || '0000'));
      if (prefs.mutedRules[ruleId]) return;

      var snoozeUntil = Number(prefs.snoozed[ruleId] || 0);
      var isSnoozeDue = snoozeUntil > 0 && nowMs >= snoozeUntil && (nowMs - snoozeUntil) <= 30 * 60000;

      if (snoozeUntil > 0 && nowMs < snoozeUntil) return;

      var schedMin = _parseMinutes(r.time);
      var schedMatches = false;
      var dedupKey = '';

      if (isSnoozeDue) {
        schedMatches = true;
        dedupKey = ruleId + '|snooze|' + snoozeUntil;
      } else if (schedMin !== null && _matchesScheduleDays(r.days, now)) {
        if (nowMin >= schedMin && (nowMin - schedMin) <= 30) {
          if (r.lastFired !== today) {
            schedMatches = true;
            dedupKey = ruleId + '|' + today + '|' + r.time;
          }
        }
      }

      if (!schedMatches || !dedupKey || prefs.firedKeys[dedupKey]) return;
      due.push({
        ruleId: ruleId,
        index: idx,
        kind: 'custom',
        dedupKey: dedupKey,
        sortMin: isSnoozeDue ? nowMin : schedMin,
        title: 'Iqra · Напоминание',
        body: (r.message && String(r.message).trim()) || 'Время для чтения и зикра',
        action: { type: 'tab', id: 'tasbih' },
        isSnoozed: isSnoozeDue
      });
    });

    if (c.enableDraftPrayer === true && prefs.prayerNotify && c.prayerPrefs) {
      var pt = computePrayerTimes(now, c.prayerPrefs);
      if (pt.hasLocation) {
        pt.prayers.filter(function (p) { return p.id !== 'sunrise'; }).forEach(function (p) {
          var pRuleId = 'prayer_' + p.id;
          if (prefs.mutedRules[pRuleId]) return;
          var triggerMin = Math.max(0, p.minutes - prefs.prayerLeadMin);
          var snoozeUntil = Number(prefs.snoozed[pRuleId] || 0);
          var isSnoozeDue = snoozeUntil > 0 && nowMs >= snoozeUntil && (nowMs - snoozeUntil) <= 30 * 60000;
          if (snoozeUntil > 0 && nowMs < snoozeUntil) return;
          var isTimeDue = nowMin >= triggerMin && (nowMin - triggerMin) <= 15;
          if (!isSnoozeDue && !isTimeDue) return;
          var dedupKey = isSnoozeDue ? (pRuleId + '|snooze|' + snoozeUntil) : (pRuleId + '|' + today);
          if (prefs.firedKeys[dedupKey]) return;
          due.push({
            ruleId: pRuleId,
            kind: 'prayer',
            prayerLabel: p.label,
            dedupKey: dedupKey,
            sortMin: triggerMin,
            title: 'Iqra · Намаз',
            body: prefs.prayerLeadMin > 0
              ? ('До времени «' + p.label + '» осталось ' + prefs.prayerLeadMin + ' мин (' + p.time + ')')
              : ('Наступило время «' + p.label + '» (' + p.time + ')'),
            action: { type: 'prayerModal', id: p.id },
            isSnoozed: isSnoozeDue
          });
        });
      }
    }

    due.sort(function (a, b) { return a.sortMin - b.sortMin; });
    var remaining = Math.max(0, prefs.maxPerDay - countToday);
    return due.slice(0, remaining);
  }

  function markReminderDelivered(prefs, item, nowDate, channel) {
    var clean = sanitizePrefs(prefs);
    var now = nowDate instanceof Date ? nowDate : new Date();
    var today = formatDateKey(now);
    clean.firedCounts[today] = Number(clean.firedCounts[today] || 0) + 1;
    if (item && item.dedupKey) clean.firedKeys[item.dedupKey] = true;
    if (item && item.ruleId && clean.snoozed[item.ruleId]) delete clean.snoozed[item.ruleId];
    clean.deliveryLog.push({
      ts: now.getTime(),
      key: (item && item.dedupKey) || '',
      title: (item && item.body) || 'Напоминание',
      channel: channel || 'inapp',
      status: 'delivered'
    });
    if (clean.deliveryLog.length > 40) clean.deliveryLog = clean.deliveryLog.slice(-40);
    return clean;
  }

  /* ---------- ON-DEVICE SMART TIME SUGGESTION & HABIT PERSONALIZATION ---------- */
  function recordActivityHour(prefs, nowDate) {
    var clean = sanitizePrefs(prefs);
    if (clean.learningEnabled === false) return clean;
    var d = nowDate instanceof Date ? nowDate : new Date();
    var hKey = String(d.getHours());
    clean.activityHours[hKey] = Math.min(10000, Number(clean.activityHours[hKey] || 0) + 1);
    return clean;
  }

  function recordUserAction(prefs, actionKey, nowDate) {
    var clean = sanitizePrefs(prefs);
    if (clean.learningEnabled === false) return clean;
    var key = String(actionKey || '').replace(/[^a-zA-Z0-9_:|.-]/g, '').slice(0, 64);
    if (key) {
      clean.preferredCounts[key] = Math.min(100000, Number(clean.preferredCounts[key] || 0) + 1);
    }
    var d = nowDate instanceof Date ? nowDate : new Date();
    var hKey = String(d.getHours());
    clean.activityHours[hKey] = Math.min(10000, Number(clean.activityHours[hKey] || 0) + 1);
    return clean;
  }

  function getRecommendedAdhkarCat(nowDate, prefs) {
    var d = nowDate instanceof Date ? nowDate : new Date();
    var h = d.getHours();
    if (h >= 4 && h < 11) return 'morning';
    if (h >= 11 && h < 16) return 'after_salah';
    if (h >= 16 && h < 21) return 'evening';
    return 'sleep';
  }

  var _HABIT_ACTION_LABELS = {
    'adhkar:morning': 'Утренние азкары',
    'adhkar:evening': 'Вечерние азкары',
    'adhkar:after_salah': 'Азкары после намаза',
    'adhkar:sleep': 'Азкары перед сном',
    'adhkar:hisn_daily': 'Повседневные азкары',
    'tab:quran': 'Коран',
    'tab:tasbih': 'Тасбих',
    'tab:path': 'Путь',
    'tab:library': 'Библиотека'
  };

  function getHabitSummary(prefs) {
    var clean = sanitizePrefs(prefs);
    if (clean.learningEnabled === false) {
      return 'Обучение привычкам приостановлено · новые данные не собираются.';
    }
    var totalHours = 0;
    var bestHour = -1;
    var bestCount = 0;
    for (var h = 0; h < 24; h++) {
      var c = Number(clean.activityHours[String(h)] || 0);
      totalHours += c;
      if (c > bestCount) { bestCount = c; bestHour = h; }
    }
    var topKey = '';
    var topVal = 0;
    Object.keys(clean.preferredCounts || {}).forEach(function (k) {
      if (!_HABIT_ACTION_LABELS[k]) return;
      var v = Number(clean.preferredCounts[k] || 0);
      if (v > topVal) { topVal = v; topKey = k; }
    });
    var parts = [];
    if (bestHour >= 0 && totalHours >= 2) {
      parts.push('чаще всего открываете около ' + _pad2(bestHour) + ':00');
    }
    if (topKey && topVal >= 2) {
      parts.push('любимый раздел: ' + _HABIT_ACTION_LABELS[topKey]);
    }
    if (!parts.length) {
      return 'Пока недостаточно наблюдений · всё хранится локально на этом устройстве.';
    }
    return 'Локально запомнено: ' + parts.join(' · ') + '. Без передачи третьим лицам.';
  }

  function resetHabits(prefs) {
    var clean = sanitizePrefs(prefs);
    clean.activityHours = {};
    clean.preferredCounts = {};
    clean.dismissedHints = {};
    clean.habitSuggestionDismissed = false;
    clean.habitSuggestionAccepted = false;
    return clean;
  }

  function computeHabitSuggestion(prefs, reminders, nowDate) {
    var clean = sanitizePrefs(prefs);
    if (clean.learningEnabled === false) return null;
    if (clean.habitSuggestionDismissed || clean.habitSuggestionAccepted) return null;
    var total = 0;
    var bestHour = -1;
    var bestCount = 0;
    for (var h = 0; h < 24; h++) {
      var c = Number(clean.activityHours[String(h)] || 0);
      total += c;
      if (c > bestCount) {
        bestCount = c;
        bestHour = h;
      }
    }
    if (total < 4 || bestCount < 3 || bestHour < 0) return null;
    if (bestCount / total < 0.35) return null;

    var d = nowDate instanceof Date ? nowDate : new Date();
    var probe = new Date(d.getFullYear(), d.getMonth(), d.getDate(), bestHour, 0, 0, 0);
    if (isWithinQuietHours(probe, clean.quietStart, clean.quietEnd)) return null;

    var targetMin = bestHour * 60;
    var list = Array.isArray(reminders) ? reminders : [];
    var alreadyHas = list.some(function (r) {
      if (!r || !r.on) return false;
      var rm = _parseMinutes(r.time);
      return rm !== null && Math.abs(rm - targetMin) <= 45;
    });
    if (alreadyHas) return null;

    var hhmm = _pad2(bestHour) + ':00';
    var partOfDay = bestHour < 12 ? 'утром' : (bestHour < 17 ? 'днём' : 'вечером');
    return {
      kind: 'reminder',
      hour: bestHour,
      hhmm: hhmm,
      text: 'Вы обычно открываете приложение ' + partOfDay + ' около ' + hhmm + '. Напомнить в ' + hhmm + '?'
    };
  }

  function computeContextualHint(prefs, reminders, nowDate) {
    var clean = sanitizePrefs(prefs);
    if (clean.learningEnabled === false) return null;
    var d = nowDate instanceof Date ? nowDate : new Date();
    var today = formatDateKey(d);
    var reminderSug = computeHabitSuggestion(clean, reminders, d);
    if (reminderSug) return reminderSug;

    var recCat = getRecommendedAdhkarCat(d, clean);
    var hintKey = 'adhkar_' + recCat;
    if (clean.dismissedHints && clean.dismissedHints[hintKey] === today) return null;
    var labels = {
      morning: { title: 'Утренние азкары', text: 'Подходящее время для утренних поминаний и защиты на весь день.' },
      after_salah: { title: 'Азкары после намаза', text: 'Удобная пошаговая вкладка с тасбихом 33× и Аятом аль-Курси.' },
      evening: { title: 'Вечерние азкары', text: 'Подходящее время для вечерних поминаний и защитных сур.' },
      sleep: { title: 'Азкары перед сном', text: 'Спокойное чтение последних аятов «Аль-Бакары» и тасбиха Фатимы.' }
    };
    var meta = labels[recCat] || labels.morning;
    return {
      kind: 'adhkar',
      hintKey: hintKey,
      catId: recCat,
      title: meta.title,
      text: meta.text,
      actionLabel: 'Открыть'
    };
  }

  /* ---------- GENTLE RETURN & OPTIONAL WEEKLY SUMMARY ---------- */
  function _daysBetweenKeys(fromKey, toKey) {
    var m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fromKey || ''));
    var m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(toKey || ''));
    if (!m1 || !m2) return 0;
    var d1 = Date.UTC(+m1[1], +m1[2] - 1, +m1[3]);
    var d2 = Date.UTC(+m2[1], +m2[2] - 1, +m2[3]);
    return Math.round((d2 - d1) / 86400000);
  }

  function computeReturnPrompt(ctx) {
    var c = ctx && typeof ctx === 'object' ? ctx : {};
    var prefs = sanitizePrefs(c.retentionPrefs);
    var today = formatDateKey(c.now instanceof Date ? c.now : new Date());
    if (!prefs.lastVisitDate || prefs.lastVisitDate === today) return null;
    if (prefs.returnBannerDismissedDate === today) return null;
    var gap = _daysBetweenKeys(prefs.lastVisitDate, today);
    if (gap < 3) return null;

    var lr = c.lastRead;
    if (!lr || lr.type !== 'quran' || !c.surahTitle) {
      return {
        title: 'С возвращением',
        subtitle: 'Продолжить чтение с удобного места',
        actionType: 'read',
        actionId: 'q1',
        ayahNum: null
      };
    }
    var ayahSuffix = c.ayahNum && c.ayahNum > 1 ? (', аят ' + c.ayahNum) : '';
    return {
      title: 'С возвращением',
      subtitle: 'Продолжить: ' + c.surahTitle + ayahSuffix,
      actionType: 'read',
      actionId: lr.id,
      ayahNum: c.ayahNum || null
    };
  }

  function computeWeeklySummary(ctx) {
    var c = ctx && typeof ctx === 'object' ? ctx : {};
    var prefs = sanitizePrefs(c.retentionPrefs);
    if (!prefs.weeklySummaryEnabled) return null;
    var now = c.now instanceof Date ? c.now : new Date();
    if (isWithinQuietHours(now, prefs.quietStart, prefs.quietEnd)) return null;
    var today = formatDateKey(now);
    if (prefs.weeklySummaryLastSent && _daysBetweenKeys(prefs.weeklySummaryLastSent, today) < 7) {
      return null;
    }
    if (!prefs.weeklySummaryLastSent && now.getDay() !== 0) return null;

    var history = c.history && typeof c.history === 'object' ? c.history : {};
    var dhikrWeek = 0;
    for (var i = 0; i < 7; i++) {
      var dk = formatDateKey(new Date(now.getTime() - i * 86400000));
      if (history[dk] && Number(history[dk].total || 0) > 0) {
        dhikrWeek += Number(history[dk].total || 0);
      }
    }
    var qProg = c.quranProgress && typeof c.quranProgress === 'object' ? c.quranProgress : {};
    var learnedWeek = 0;
    Object.keys(qProg).forEach(function (id) {
      var item = qProg[id];
      if (item && item.learned && item.learnedAt && _daysBetweenKeys(item.learnedAt, today) >= 0 && _daysBetweenKeys(item.learnedAt, today) < 7) {
        learnedWeek++;
      }
    });
    if (dhikrWeek === 0 && learnedWeek === 0) return null;
    var parts = [];
    if (dhikrWeek > 0) parts.push('зикров: ' + dhikrWeek);
    if (learnedWeek > 0) parts.push('выучено сур: ' + learnedWeek);
    return {
      title: 'Итоги за неделю',
      body: 'За неделю — ' + parts.join(', '),
      dhikrWeek: dhikrWeek,
      learnedWeek: learnedWeek
    };
  }

  /* ---------- DASHBOARD "TODAY" SUMMARY BUILDER ---------- */
  function buildTodaySummaryRows(ctx) {
    var c = ctx && typeof ctx === 'object' ? ctx : {};
    var rows = [];

    // 1. Главное действие: Продолжить чтение
    var cont = c.continueInfo || {};
    var ayahLabel = cont.ayahNum && cont.ayahNum > 1 ? (' · аят ' + cont.ayahNum) : '';
    rows.push({
      id: 'continue',
      primary: true,
      icon: 'i-book',
      label: cont.hasLastRead ? 'Продолжить чтение' : 'Начать чтение',
      value: (cont.title || 'Аль-Фатиха') + ayahLabel,
      actionType: 'read',
      actionId: cont.id || 'q1'
    });

    // 2. Ближайший намаз (только если настроено местоположение)
    if (c.nextPrayer && c.nextPrayer.label && c.nextPrayer.time) {
      rows.push({
        id: 'prayer',
        primary: false,
        icon: 'i-calendar',
        label: 'Ближайший намаз',
        value: c.nextPrayer.label + ' · ' + c.nextPrayer.time,
        actionType: 'prayerModal',
        actionId: c.nextPrayer.id || ''
      });
    }

    // 3. Повторения Хифза (только если доступно по тарифу и есть карточки)
    if (c.hifzEnabled && Number(c.hifzDueCount || 0) > 0) {
      rows.push({
        id: 'hifz',
        primary: false,
        icon: 'i-lightbulb',
        label: 'Повторения Хифза',
        value: 'К повторению: ' + Number(c.hifzDueCount),
        actionType: 'tab',
        actionId: 'quran'
      });
    }

    // 4. План на сегодня (только если включён Планировщик и есть задача)
    if (c.plannerEnabled && c.todayPlanLabel) {
      rows.push({
        id: 'plan',
        primary: false,
        icon: 'i-check',
        label: 'План на сегодня',
        value: String(c.todayPlanLabel),
        actionType: 'tab',
        actionId: 'cal'
      });
    }

    // 5. Дневной зикр (только если задана дневная цель)
    var dailyGoal = Number(c.dailyGoal || 0);
    if (dailyGoal > 0) {
      rows.push({
        id: 'dhikr',
        primary: false,
        icon: 'i-misbaha',
        label: 'Дневной зикр',
        value: Number(c.todayTotal || 0) + ' из ' + dailyGoal,
        actionType: 'tab',
        actionId: 'tasbih'
      });
    }

    // 6. Ночное чтение (показывается вечером или если начато сегодня)
    var hour = (c.now instanceof Date ? c.now : new Date()).getHours();
    var nightDone = Number(c.nightDone || 0);
    var nightTotal = Number(c.nightTotal || 0);
    if (nightTotal > 0 && (hour >= 16 || nightDone > 0) && rows.length < 5) {
      rows.push({
        id: 'night',
        primary: false,
        icon: 'i-moon',
        label: 'Ночное чтение',
        value: nightDone + ' из ' + nightTotal,
        actionType: 'nightList',
        actionId: ''
      });
    }

    // 7. Аят дня (если меньше 3 строк, чтобы блок не выглядел пустым)
    if (rows.length < 3) {
      rows.push({
        id: 'ayah',
        primary: false,
        icon: 'i-star',
        label: 'Аят дня',
        value: 'Сура 96 · Аль-‘Аляк',
        actionType: 'read',
        actionId: 'q96'
      });
    }

    return rows.slice(0, 5);
  }

  /* ---------- CALENDAR ICS EXPORT (RFC 5545) ---------- */
  function _icsEscape(str) {
    return String(str || '')
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  function _icsByDay(days) {
    if (days === 'weekdays') return ';BYDAY=MO,TU,WE,TH,FR';
    if (days === 'weekends') return ';BYDAY=SA,SU';
    var map = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    if (Array.isArray(days) && days.length && days.length < 7) {
      var list = days.map(function (d) { return map[d]; }).filter(Boolean);
      if (list.length) return ';BYDAY=' + list.join(',');
    }
    return '';
  }

  function buildRemindersIcs(reminders, prayerTimes, opts) {
    var options = opts && typeof opts === 'object' ? opts : {};
    var now = options.now instanceof Date ? options.now : new Date();
    var ymd = formatDateKey(now).replace(/-/g, '');
    var stamp = ymd + 'T' + _pad2(now.getHours()) + _pad2(now.getMinutes()) + '00';
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Iqra//Chitai Reminders//RU',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH'
    ];

    var list = Array.isArray(reminders) ? reminders : [];
    list.forEach(function (r, idx) {
      if (!r || !r.on || !/^\d{2}:\d{2}$/.test(String(r.time || ''))) return;
      var hhmm = String(r.time).replace(':', '');
      var summary = options.hideText
        ? 'Iqra: время чтения и поминания'
        : ('Iqra: ' + (r.message ? String(r.message).trim() : 'чтение и зикр'));
      var rrule = 'RRULE:FREQ=DAILY' + _icsByDay(r.days);
      lines.push('BEGIN:VEVENT');
      lines.push('UID:iqra-rem-' + idx + '-' + hhmm + '@e-iqra.ru');
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART:' + ymd + 'T' + hhmm + '00');
      lines.push('DURATION:PT10M');
      lines.push(rrule);
      lines.push('SUMMARY:' + _icsEscape(summary));
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push('DESCRIPTION:' + _icsEscape(summary));
      lines.push('TRIGGER:PT0M');
      lines.push('END:VALARM');
      lines.push('END:VEVENT');
    });

    if (prayerTimes && prayerTimes.hasLocation && Array.isArray(prayerTimes.prayers) && options.includePrayers) {
      prayerTimes.prayers.filter(function (p) { return p.id !== 'sunrise'; }).forEach(function (p) {
        var hhmm = String(p.time || '05:00').replace(':', '');
        lines.push('BEGIN:VEVENT');
        lines.push('UID:iqra-prayer-' + p.id + '-' + ymd + '@e-iqra.ru');
        lines.push('DTSTAMP:' + stamp);
        lines.push('DTSTART:' + ymd + 'T' + hhmm + '00');
        lines.push('DURATION:PT15M');
        lines.push('SUMMARY:' + _icsEscape('Намаз · ' + p.label + ' (' + (prayerTimes.city || '') + ')'));
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push('DESCRIPTION:' + _icsEscape('Время намаза: ' + p.label));
        lines.push('TRIGGER:-PT10M');
        lines.push('END:VALARM');
        lines.push('END:VEVENT');
      });
    }

    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  function getPlatformDeliveryInfo(env) {
    var e = env && typeof env === 'object' ? env : {};
    var platform = e.platform || 'desktop';
    return {
      platform: platform,
      supportsLocalNotifications: true,
      requiresStandaloneOnIOS: platform === 'ios',
      note: platform === 'ios'
        ? 'На iPhone системные уведомления работают только после добавления Iqra на экран «Домой» (iOS 16.4+). В браузере работают напоминание при открытии и экспорт в календарь (.ics).'
        : 'Уведомления срабатывают, когда браузер разрешил показ; в качестве надёжной офлайн-подстраховки всегда доступны тихий баннер при открытии и экспорт в календарь (.ics).'
    };
  }

  var api = {
    CITY_PRESETS: CITY_PRESETS,
    DEFAULT_MAX_PER_DAY: DEFAULT_MAX_PER_DAY,
    formatDateKey: formatDateKey,
    formatMinutesHHMM: formatMinutesHHMM,
    isWithinQuietHours: isWithinQuietHours,
    defaultPrefs: defaultPrefs,
    sanitizePrefs: sanitizePrefs,
    computePrayerTimes: computePrayerTimes,
    getNextPrayer: getNextPrayer,
    formatLockscreenCopy: formatLockscreenCopy,
    computeSnoozeTargetMs: computeSnoozeTargetMs,
    evaluateDueReminders: evaluateDueReminders,
    markReminderDelivered: markReminderDelivered,
    recordActivityHour: recordActivityHour,
    recordUserAction: recordUserAction,
    getRecommendedAdhkarCat: getRecommendedAdhkarCat,
    getHabitSummary: getHabitSummary,
    resetHabits: resetHabits,
    computeHabitSuggestion: computeHabitSuggestion,
    computeContextualHint: computeContextualHint,
    computeReturnPrompt: computeReturnPrompt,
    computeWeeklySummary: computeWeeklySummary,
    buildTodaySummaryRows: buildTodaySummaryRows,
    buildRemindersIcs: buildRemindersIcs,
    getPlatformDeliveryInfo: getPlatformDeliveryInfo
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.IqraRetention = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
