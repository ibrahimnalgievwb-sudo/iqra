import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const IQRA_ROOT = process.cwd();

function makeEl(id: string) {
  const cls = new Set<string>();
  const attrs: Record<string, string> = {};
  return {
    id,
    innerHTML: '',
    textContent: '',
    value: '',
    checked: false,
    className: '',
    hidden: false,
    disabled: false,
    scrollTop: 0,
    style: {
      transform: '',
      backgroundColor: '',
      display: '',
      removeProperty() {},
      setProperty() {}
    },
    dataset: {} as Record<string, string>,
    classList: {
      add(...names: string[]) { names.forEach((n) => cls.add(n)); },
      remove(...names: string[]) { names.forEach((n) => cls.delete(n)); },
      toggle(n: string, f?: boolean) {
        if (f === undefined) { if (cls.has(n)) cls.delete(n); else cls.add(n); }
        else if (f) cls.add(n); else cls.delete(n);
      },
      contains(n: string) { return cls.has(n); }
    },
    setAttribute(k: string, v: string) { attrs[k] = String(v); },
    getAttribute(k: string) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    removeAttribute(k: string) { delete attrs[k]; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    appendChild() {},
    addEventListener() {},
    removeEventListener() {},
    focus() {}
  };
}

function createSandbox() {
  const els: Record<string, any> = {};
  const getEl = (id: string) => {
    if (!els[id]) els[id] = makeEl(id);
    return els[id];
  };
  const body = makeEl('body');
  const sandbox: any = {
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    Promise,
    Error,
    RegExp,
    parseInt,
    parseFloat,
    isNaN,
    navigator: { userAgent: 'Mozilla/5.0', vibrate: () => true },
    location: { search: '', hash: '', pathname: '/', hostname: 'localhost', href: 'http://localhost:3000/' },
    history: { back() {}, replaceState() {}, pushState() {} },
    innerWidth: 390,
    innerHeight: 844,
    addEventListener() {},
    removeEventListener() {},
    localStorage: {
      _m: {} as Record<string, string>,
      getItem(k: string) { return this._m[k] ?? null; },
      setItem(k: string, v: string) { this._m[k] = String(v); },
      removeItem(k: string) { delete this._m[k]; }
    },
    document: {
      readyState: 'complete',
      baseURI: 'http://localhost:3000/',
      documentElement: makeEl('html'),
      body,
      getElementById: getEl,
      querySelector() { return null; },
      querySelectorAll() { return []; },
      createElement: (tag: string) => makeEl(tag),
      addEventListener() {}
    },
    escapeHtml: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)),
    esc: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)),
    escAttr: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)),
    todayKey: () => '2026-12-14',
    pad: (n: number) => n < 10 ? '0' + n : String(n),
    formatDateShort: (k: string) => k,
    formatHijri: () => '24 Джумада аль-ахира 1448',
    isFavorite: () => false,
    progTab: 'overview',
    _progFilter: '',
    calDate: new Date(2026, 11, 14),
    NIGHT_ORDER: ['q112', 'q113', 'q114', 'q2_255'],
    state: {
      settings: {
        theme: 'dark',
        dailyGoal: 100,
        nightChecklist: { date: '2026-12-14', done: [0, 1] },
        prayerPrefs: { city: 'Москва', lat: 55.7558, lng: 37.6173, method: 'dum_rf', asrMadhhab: 'shafii' },
        retentionPrefs: {}
      },
      migrations: { onboarded: true },
      bookmarks: [],
      reminders: [],
      history: {
        '2026-12-13': { total: 40, byId: { t1: 40 } },
        '2026-12-14': { total: 33, byId: { t1: 33 } }
      },
      quran: [{ id: 'q1', title: 'Аль-Фатиха', name_ar: 'الفاتحة', learned: true }],
      duas: [{ id: 'd1', title: 'Утреннее дуа', learned: false }],
      hadiths: [{ id: 'h1', title: 'О намерении', learned: false }],
      tasbihs: [{ id: 't1', arabic: 'سبحان الله', transcription: 'Субханаллах', current: 10, target: 33 }]
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return { sandbox, els };
}

function loadScript(rel: string, sandbox: any) {
  const code = fs.readFileSync(path.join(IQRA_ROOT, rel), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: rel });
}

test('TZ-12 Prayer times: computes offline solar times for methods & madhhabs', () => {
  const { sandbox } = createSandbox();
  loadScript('js/retention-scheduler.js', sandbox);
  const R = sandbox.IqraRetention;

  const noLoc = R.computePrayerTimes(new Date(2026, 5, 15), {});
  assert.equal(noLoc.hasLocation, false);
  assert.equal(R.getNextPrayer(new Date(2026, 5, 15), {}), null);

  const probe = new Date(2026, 5, 15, 10, 0, 0);
  const shafii = R.computePrayerTimes(probe, { city: 'Москва', lat: 55.7558, lng: 37.6173, tzOffset: 3, method: 'dum_rf', asrMadhhab: 'shafii' });
  const hanafi = R.computePrayerTimes(probe, { city: 'Москва', lat: 55.7558, lng: 37.6173, tzOffset: 3, method: 'umm_al_qura', asrMadhhab: 'hanafi' });

  assert.equal(shafii.hasLocation, true);
  assert.equal(shafii.prayers.length, 6);
  const asrS = shafii.prayers.find((p: any) => p.id === 'asr');
  const asrH = hanafi.prayers.find((p: any) => p.id === 'asr');
  assert.ok(asrH.minutes > asrS.minutes, 'Hanafi Asr must be later than Shafii Asr');

  const nextP = R.getNextPrayer(new Date(2026, 5, 15, 10, 0, 0), { city: 'Москва', lat: 55.7558, lng: 37.6173, tzOffset: 3, method: 'dum_rf' });
  assert.ok(nextP && nextP.id !== 'sunrise' && nextP.time.includes(':'), 'Next prayer skips sunrise');

  // After Isha wraps to tomorrow Fajr
  const late = R.getNextPrayer(new Date(2026, 5, 15, 23, 55, 0), { city: 'Мекка', lat: 21.4225, lng: 39.8262, tzOffset: 3, method: 'umm_al_qura' });
  assert.ok(late && late.id === 'fajr' && late.tomorrow === true);
});

test('TZ-12 Unified scheduler: quiet hours, weekday schedule, daily cap, snooze, mute & privacy lockscreen', () => {
  const { sandbox } = createSandbox();
  loadScript('js/retention-scheduler.js', sandbox);
  const R = sandbox.IqraRetention;

  let prefs = R.defaultPrefs();
  assert.equal(prefs.quietStart, '22:00');
  assert.equal(prefs.quietEnd, '06:00');
  assert.equal(prefs.maxPerDay, 4);
  assert.equal(prefs.hideLockscreenText, true);
  assert.equal(prefs.weeklySummaryEnabled, false);

  // Overnight quiet hours check
  assert.equal(R.isWithinQuietHours(new Date(2026, 11, 14, 23, 30), '22:00', '06:00'), true);
  assert.equal(R.isWithinQuietHours(new Date(2026, 11, 14, 5, 45), '22:00', '06:00'), true);
  assert.equal(R.isWithinQuietHours(new Date(2026, 11, 14, 14, 0), '22:00', '06:00'), false);

  const mondayMorning = new Date(2026, 11, 14, 9, 5, 0); // Monday 2026-12-14 09:05
  const sundayMorning = new Date(2026, 11, 13, 9, 5, 0); // Sunday 2026-12-13 09:05
  const reminders = [
    { id: 'r_wk', time: '09:00', days: 'weekdays', on: true, lastFired: '', message: 'Личная заметка о суре Аль-Мульк' },
    { id: 'r_we', time: '09:00', days: 'weekends', on: true, lastFired: '', message: 'Чтение в выходной' },
    { id: 'r_d1', time: '09:00', days: 'daily', on: true, lastFired: '', message: 'Утренний зикр' },
    { id: 'r_d2', time: '09:01', days: 'daily', on: true, lastFired: '', message: 'Четвёртое' },
    { id: 'r_d3', time: '09:02', days: 'daily', on: true, lastFired: '', message: 'Пятое (должно обрезаться капом 4)' },
    { id: 'r_d4', time: '09:03', days: 'daily', on: true, lastFired: '', message: 'Шестое' }
  ];

  // Quiet hours suppress all
  assert.equal(R.evaluateDueReminders({
    now: new Date(2026, 11, 14, 22, 30),
    reminders,
    retentionPrefs: prefs,
    onboarded: true
  }).length, 0);

  // Monday matches weekdays + daily, skips weekends, enforces maxPerDay=4
  const dueMon = R.evaluateDueReminders({
    now: mondayMorning,
    reminders,
    retentionPrefs: prefs,
    onboarded: true
  });
  assert.equal(dueMon.length, 4, 'Daily cap limits to 4 reminders per day');
  assert.ok(dueMon.some((x: any) => x.ruleId === 'r_wk'));
  assert.equal(dueMon.some((x: any) => x.ruleId === 'r_we'), false);

  // Sunday matches weekends + daily
  const dueSun = R.evaluateDueReminders({
    now: sundayMorning,
    reminders,
    retentionPrefs: prefs,
    onboarded: true
  });
  assert.ok(dueSun.some((x: any) => x.ruleId === 'r_we'));
  assert.equal(dueSun.some((x: any) => x.ruleId === 'r_wk'), false);

  // Privacy lockscreen hides private custom text by default
  const hiddenCopy = R.formatLockscreenCopy(dueMon[0], prefs);
  assert.equal(hiddenCopy.body.includes('Личная заметка'), false);
  const shownCopy = R.formatLockscreenCopy(dueMon[0], { hideLockscreenText: false });
  assert.ok(shownCopy.body.includes('Личная заметка'));

  // Deduplication after delivery
  prefs = R.markReminderDelivered(prefs, dueMon[0], mondayMorning, 'inapp');
  const dueAgain = R.evaluateDueReminders({
    now: mondayMorning,
    reminders: [reminders[0]],
    retentionPrefs: prefs,
    onboarded: true
  });
  assert.equal(dueAgain.length, 0, 'Same reminder dedupKey must not fire twice on the same day');

  // Snooze delays firing until snoozeTargetMs, then fires when due
  const snoozeTarget = R.computeSnoozeTargetMs('10m', mondayMorning);
  const freshPrefs = R.defaultPrefs();
  freshPrefs.snoozed['r_single'] = snoozeTarget;
  const single = [{ id: 'r_single', time: '09:00', days: 'daily', on: true, lastFired: '', message: 'Тасбих' }];
  assert.equal(R.evaluateDueReminders({
    now: new Date(snoozeTarget - 60000),
    reminders: single,
    retentionPrefs: freshPrefs,
    onboarded: true
  }).length, 0, 'Snoozed rule stays silent before target time');
  const afterSnooze = R.evaluateDueReminders({
    now: new Date(snoozeTarget + 60000),
    reminders: single,
    retentionPrefs: freshPrefs,
    onboarded: true
  });
  assert.equal(afterSnooze.length, 1);
  assert.equal(afterSnooze[0].isSnoozed, true);

  // Mute suppresses permanently
  freshPrefs.mutedRules['r_single'] = true;
  assert.equal(R.evaluateDueReminders({
    now: new Date(snoozeTarget + 60000),
    reminders: single,
    retentionPrefs: freshPrefs,
    onboarded: true
  }).length, 0, 'Muted rule never fires');
});

test('TZ-12 Today block, Habit suggestion, Gentle return & ICS export', () => {
  const { sandbox } = createSandbox();
  loadScript('js/retention-scheduler.js', sandbox);
  const R = sandbox.IqraRetention;

  // Today block shows 3-5 rows, skips unconfigured Hifz/Planner
  const rows = R.buildTodaySummaryRows({
    now: new Date(2026, 11, 14, 19, 0),
    continueInfo: { hasLastRead: true, id: 'q67', title: 'Аль-Мульк', ayahNum: 5 },
    nextPrayer: { id: 'isha', label: 'Иша', time: '18:30' },
    dailyGoal: 100,
    todayTotal: 33,
    nightDone: 2,
    nightTotal: 10,
    hifzEnabled: false,
    plannerEnabled: false
  });
  assert.ok(rows.length >= 3 && rows.length <= 5, 'Today summary must contain 3 to 5 rows');
  assert.equal(rows[0].primary, true);
  assert.equal(rows[0].label, 'Продолжить чтение');
  assert.ok(rows.some((r: any) => r.id === 'prayer'));
  assert.equal(rows.some((r: any) => r.id === 'hifz' || r.id === 'plan'), false);

  // Minimal case still yields >= 3 rows cleanly
  const minRows = R.buildTodaySummaryRows({
    now: new Date(2026, 11, 14, 10, 0),
    continueInfo: { hasLastRead: false, id: 'q1', title: 'Аль-Фатиха', ayahNum: 1 },
    dailyGoal: 50,
    todayTotal: 0
  });
  assert.ok(minRows.length >= 3 && minRows.length <= 5);

  // Return banner after >= 3 days without guilt wording
  const ret = R.computeReturnPrompt({
    now: new Date(2026, 11, 14, 12, 0),
    retentionPrefs: { lastVisitDate: '2026-12-10' },
    lastRead: { type: 'quran', id: 'q36' },
    surahTitle: 'Йа Син',
    ayahNum: 12
  });
  assert.ok(ret && ret.title === 'С возвращением' && ret.subtitle.includes('Йа Син'));
  assert.equal(/пропущ|серия|потеря|должны/i.test(ret.title + ' ' + ret.subtitle), false);

  // Too short gap (< 3 days) => null
  assert.equal(R.computeReturnPrompt({
    now: new Date(2026, 11, 14, 12, 0),
    retentionPrefs: { lastVisitDate: '2026-12-12' }
  }), null);

  // Habit suggestion triggers once on dominant non-quiet hour without nearby reminder
  let hPrefs = R.defaultPrefs();
  for (let i = 0; i < 4; i++) hPrefs = R.recordActivityHour(hPrefs, new Date(2026, 11, 14, 8, 15));
  hPrefs = R.recordActivityHour(hPrefs, new Date(2026, 11, 14, 15, 0));
  const sug = R.computeHabitSuggestion(hPrefs, [], new Date(2026, 11, 14, 12, 0));
  assert.ok(sug && sug.hhmm === '08:00');
  // Skips if reminder already within +-45m
  assert.equal(R.computeHabitSuggestion(hPrefs, [{ time: '08:30', on: true }], new Date(2026, 11, 14, 12, 0)), null);
  // Skips if dismissed
  hPrefs.habitSuggestionDismissed = true;
  assert.equal(R.computeHabitSuggestion(hPrefs, [], new Date(2026, 11, 14, 12, 0)), null);

  // Optional weekly summary: off by default, works on Sunday when opted in
  assert.equal(R.computeWeeklySummary({
    now: new Date(2026, 11, 13, 14, 0),
    retentionPrefs: { weeklySummaryEnabled: false },
    history: { '2026-12-13': { total: 50 } }
  }), null);
  const wSum = R.computeWeeklySummary({
    now: new Date(2026, 11, 13, 14, 0),
    retentionPrefs: { weeklySummaryEnabled: true },
    history: { '2026-12-13': { total: 50 } }
  });
  assert.ok(wSum && wSum.dhikrWeek === 50);

  // ICS calendar export escaping & RRULE weekdays
  const pt = R.computePrayerTimes(new Date(2026, 11, 14), { city: 'Москва', lat: 55.7558, lng: 37.6173, tzOffset: 3 });
  const ics = R.buildRemindersIcs(
    [{ id: 'r1', time: '08:30', days: 'weekdays', on: true, message: 'Аль-Мульк; чтение, 10 мин' }],
    pt,
    { now: new Date(2026, 11, 14, 8, 0), hideText: false, includePrayers: true }
  );
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.includes('RRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('\\;') && ics.includes('\\,'), 'ICS special characters must be escaped');
  assert.ok(ics.includes('iqra-prayer-fajr'), 'Optional prayer events exported when requested');
});

test('TZ-12 Draft gating & UI audit: prayer calculation dormant until fiqh audit, zero streaks, Help Center passes', () => {
  const { sandbox, els } = createSandbox();
  loadScript('js/core/feature-flags.js', sandbox);
  loadScript('js/retention-scheduler.js', sandbox);
  loadScript('js/components/progress.js', sandbox);
  loadScript('js/components/widgets.js', sandbox);

  assert.equal(sandbox.IqraAccess.isDraftEnabled('prayerTimes'), false, 'Prayer times calculation must remain in draft until fiqh audit');

  // Scheduler suppresses prayer alerts by default (even if prayerNotify is true in stored prefs)
  const prayerDueDefault = sandbox.IqraRetention.evaluateDueReminders({
    now: new Date(2026, 5, 15, 12, 16, 0),
    reminders: [],
    retentionPrefs: { prayerNotify: true, prayerLeadMin: 10 },
    prayerPrefs: { city: 'Москва', lat: 55.7558, lng: 37.6173, method: 'dum_rf' },
    onboarded: true
  });
  assert.equal(prayerDueDefault.length, 0, 'Live scheduler suppresses unverified prayer alerts while draft is off');

  sandbox.renderProgressOverview();
  const progHtml = els['prog-body'].innerHTML;
  assert.ok(progHtml.includes('Дней с практикой'), 'Progress must use calm neutral metric');
  assert.equal(/Серия|дней подряд|i-flame/.test(progHtml), false, 'Progress overview must NOT expose streak/flame UI');

  const widgetsSrc = fs.readFileSync(path.join(IQRA_ROOT, 'js/components/widgets.js'), 'utf8');
  assert.equal(/Серия|дней подряд|i-flame/.test(widgetsSrc), false, 'Widgets must NOT expose streak/flame UI');

  const retSrc = fs.readFileSync(path.join(IQRA_ROOT, 'js/retention-scheduler.js'), 'utf8');
  assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(retSrc), false, 'Zero emojis allowed in retention-scheduler.js');

  // Help Center coverage remains intact without promising unverified prayer calculation
  loadScript('js/architecture.js', sandbox);
  loadScript('js/components/help-center.js', sandbox);
  const cov = sandbox.IqraHelp.validateHelpCoverage();
  assert.equal(cov.ok, true, 'Help coverage errors: ' + cov.errors.join('; '));

  // HTML hides unverified prayer city & notification controls as draft while keeping non-calculating preference controls
  const html = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('<div class="setting-row setting-col" data-draft="prayer-times" hidden>'), 'Prayer city block must be hidden in draft');
  assert.ok(html.includes('<div class="setting-row" data-draft="prayer-times" hidden>'), 'Prayer notification toggle must be hidden in draft');
  for (const id of [
    'dash-return-slot', 'dash-today-slot', 'dash-habit-suggest-slot',
    'prayer-method-select', 'prayer-madhhab-select',
    'ret-quiet-start', 'ret-quiet-end', 'ret-max-per-day',
    'opt-ret-hide-lockscreen', 'opt-ret-weekly-summary'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html missing #${id}`);
  }
  const actionsJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/actions.js'), 'utf8');
  for (const act of ['setPrayerCityPreset', 'setRetentionPref', 'toggleAllReminders', 'unmuteAllRetentionRules', 'exportRemindersIcs', 'openPrayerTimesModal', 'openReminderLogModal']) {
    assert.ok(actionsJs.includes(`'${act}'`), `actions.js must allowlist ${act}`);
  }
  const swJs = fs.readFileSync(path.join(IQRA_ROOT, 'sw.js'), 'utf8');
  assert.ok(swJs.includes('./js/retention-scheduler.js'), 'sw.js must precache ./js/retention-scheduler.js');
});
