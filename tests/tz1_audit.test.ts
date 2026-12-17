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
    checked: true,
    hidden: false,
    className: '',
    scrollTop: 0,
    style: {
      transform: '',
      backgroundColor: '',
      display: '',
      left: '',
      top: '',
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
    getBoundingClientRect() { return { left: 0, top: 0, width: 320, height: 480 }; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    appendChild() {},
    addEventListener() {},
    removeEventListener() {},
    focus() {},
    remove() {}
  };
}

function loadScript(rel: string, sandbox: any) {
  const code = fs.readFileSync(path.join(IQRA_ROOT, rel), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: rel });
}

test('TZ-1 (1.1): Full surah and ayah citations parse across RU/AR variants, prose, and HTML safely', () => {
  const sandbox: any = {
    console,
    Math,
    parseInt,
    esc: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)),
    escAttr: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)),
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  loadScript('js/core/tafsir-refs.js', sandbox);

  const refs = sandbox.IqraTafsirRefs;
  assert.ok(refs);

  const norm = (v: any) => JSON.parse(JSON.stringify(v));

  // User prompt exact missing examples
  const r1 = refs.parseRuRefs('См. (Сура 59, аяты 22–24), (Сура 7, аят 180) и (Сура 17, аят 110).');
  assert.deepEqual(
    norm(r1.map((x: any) => [x.surah, x.ayah_from, x.ayah_to])),
    [[59, 22, 24], [7, 180, 180], [17, 110, 110]]
  );

  // Surahs 105-109, quoted inline surah name with number, colon spaces, double-colon range
  const r2 = refs.parseRuRefs('Также (Сура 5 «Трапеза», аят 77), (109:6), (9: 101) и (4:77:78).');
  assert.deepEqual(
    norm(r2.map((x: any) => [x.surah, x.ayah_from, x.ayah_to])),
    [[5, 77, 77], [109, 6, 6], [9, 101, 101], [4, 77, 78]]
  );

  // Chained surah lists including parenthetical epithet
  const r3 = refs.parseRuRefs('Читай суры («Аль-Фаляк» и «Ан-Нас»), а также суры “аль-муавизатайн” ("Рассвет" и «Люди»).');
  assert.deepEqual(
    norm(r3.map((x: any) => x.surah)),
    [113, 114, 113, 114]
  );

  // Negative check: quantity modifier without ordinal must NOT parse as ayah 2 of surah 2
  const r4 = refs.parseRuRefs('Последние 2 аята суры «Аль-Бакара» читаются ночью.');
  assert.equal(r4.filter((x: any) => x.type !== 'surah').length, 0);
  assert.equal(r4.length, 1);
  assert.equal(r4[0].surah, 2);

  // Arabic citations including 105-109, ranges, comma lists
  const rAr = refs.parseArRefs('انظر [ الكهف : 46 ] و [ الناس : 1 ، 2 ] و [ الأعراف : 63 : 69 ] و [ الكافرون : 6 ].');
  assert.deepEqual(
    norm(rAr.map((x: any) => [x.surah, x.ayah_from, x.ayah_to])),
    [[18, 46, 46], [114, 1, 2], [7, 63, 69], [109, 6, 6]]
  );

  // linkifySafeHtml skips existing buttons while linking plain prose fragments
  const htmlOut = refs.linkifySafeHtml(
    'Довод: <button class="gold-link">тег</button> и далее (Сура 59, аяты 22–24).',
    { lang: 'ru' }
  );
  assert.ok(htmlOut.includes('<button class="gold-link">тег</button>'));
  assert.ok(htmlOut.includes('navigateToAyahFromTafsir(59,22,24'));
});

test('TZ-1 (1.2): Tasbih tap triggers synchronous haptic pulse before saving and respects vibrate toggle & iOS limit', () => {
  const els: Record<string, any> = {};
  const getEl = (id: string) => (els[id] || (els[id] = makeEl(id)));
  const vibrateCalls: any[] = [];
  const toasts: string[] = [];

  const sandbox: any = {
    console,
    Math,
    Date,
    JSON,
    Set,
    Map,
    Promise,
    parseInt,
    debounce: (fn: any) => fn,
    navigator: {
      userAgent: 'Android',
      vibrate: (pat: any) => { vibrateCalls.push(pat); return true; }
    },
    localStorage: {
      _m: {} as Record<string, string>,
      getItem(k: string) { return this._m[k] ?? null; },
      setItem(k: string, v: string) { this._m[k] = String(v); },
      removeItem(k: string) { delete this._m[k]; }
    },
    document: {
      getElementById: getEl,
      querySelectorAll: () => [],
      createElement: (tag: string) => makeEl(tag),
      addEventListener() {}
    },
    CSS: { supports: () => true },
    LIMITS: { targetMax: 99999, tasbihs: 50, textLen: 200 },
    state: {
      settings: { vibrate: true, dailyGoal: 33, goalNotify: true, autoNext: false },
      history: { '2026-12-15': { total: 31, byId: { t1: 31 } } },
      tasbihs: [{ id: 't1', arabic: 'سبحان الله', transcription: 'Субханаллах', translation: 'Слава Аллаху', target: 33, current: 31, cycles: 0 }]
    },
    todayKey: () => '2026-12-15',
    getById: (id: string) => sandbox.state.tasbihs.find((t: any) => t.id === id) || null,
    addToHistory(id: string, delta: number) {
      const k = '2026-12-15';
      sandbox.state.history[k].total += delta;
      sandbox.state.history[k].byId[id] = (sandbox.state.history[k].byId[id] || 0) + delta;
    },
    save() {},
    saveNow() {},
    showMarkToast(msg: string) { toasts.push(msg); },
    trackEvent() {},
    setTimeout,
    clearTimeout,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  loadScript('js/core/platform.js', sandbox);
  loadScript('js/components/tasbih.js', sandbox);

  sandbox.activeId = 't1';
  // Normal tap -> 20ms synchronous vibrate
  sandbox.tap({ clientX: 50, clientY: 60 });
  assert.equal(vibrateCalls.length, 1);
  assert.equal(vibrateCalls[0], 20);

  // Cycle/Goal tap -> multi-pulse pattern
  sandbox.tap(null); // also tests missing clientX fallback without throwing
  assert.equal(vibrateCalls.length, 2);
  assert.ok(Array.isArray(vibrateCalls[1]));

  // Toggle vibrate off -> silent
  sandbox.toggleCounterVibrate();
  assert.equal(sandbox.state.settings.vibrate, false);
  assert.equal(getEl('opt-vibrate').checked, false);
  sandbox.tap({ clientX: 10, clientY: 10 });
  assert.equal(vibrateCalls.length, 2, 'No vibrate pulse when disabled');

  // Toggle back on without navigator.vibrate (iOS WebKit) shows honest system limit toast
  sandbox.navigator.vibrate = undefined;
  sandbox.toggleCounterVibrate();
  assert.equal(sandbox.state.settings.vibrate, true);
  assert.ok(toasts[toasts.length - 1].includes('iOS'));
});

test('TZ-1 (1.3 & 1.4): What\'s New persists across sanitizeSettings / IqraSync and shows only once; Центр помощи replaced with Экскурсия по Икра', () => {
  const els: Record<string, any> = {};
  const getEl = (id: string) => (els[id] || (els[id] = makeEl(id)));
  const shown: string[] = [];

  const sandbox: any = {
    console,
    Math,
    Date,
    JSON,
    Set,
    Map,
    Promise,
    escapeHtml: (s: any) => String(s),
    esc: (s: any) => String(s),
    escAttr: (s: any) => String(s),
    escNl: (s: any) => String(s),
    localStorage: { _m: {}, getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { userAgent: 'Mozilla/5.0' },
    location: { search: '', hash: '', pathname: '/', hostname: 'e-iqra.ru' },
    document: { getElementById: getEl, querySelectorAll: () => [], createElement: (t: string) => makeEl(t), addEventListener() {} },
    DEFAULT_TASBIHS: [],
    DEFAULT_DUAS: [],
    DEFAULT_HADITHS: [],
    DEFAULT_QURAN: [],
    LIMITS: { reminders: 20, textLen: 200, targetMax: 99999, tasbihs: 50, historyDays: 365 },
    showModal: (html: string) => { shown.push(html); return true; },
    save() {},
    saveNow() {},
    state: {
      migrations: { onboarded: true },
      settings: { seenWhatsNewVersion: '' }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  loadScript('js/architecture.js', sandbox);
  loadScript('js/smart-reminders.js', sandbox);
  loadScript('js/storage.js', sandbox);
  loadScript('js/components/help-center.js', sandbox);
  loadScript('js/components/settings.js', sandbox);
  sandbox.state = {
    migrations: { onboarded: true },
    settings: { seenWhatsNewVersion: '' }
  };

  // First boot -> shows What's New once and stores WHATS_NEW_VERSION
  assert.equal(sandbox.maybeShowWhatsNewOnBoot(), true);
  assert.equal(sandbox.state.settings.seenWhatsNewVersion, sandbox.IqraHelp.WHATS_NEW_VERSION);

  // Simulating reload through sanitizeSettings preserves seenWhatsNewVersion
  const sanitized = sandbox.sanitizeSettings({ seenWhatsNewVersion: sandbox.state.settings.seenWhatsNewVersion });
  assert.equal(sanitized.seenWhatsNewVersion, sandbox.IqraHelp.WHATS_NEW_VERSION);
  sandbox.state.settings = sanitized;
  assert.equal(sandbox.maybeShowWhatsNewOnBoot(), false, 'Second boot must NOT show What\'s New again');

  // IqraSync snapshot & merge preserve seenWhatsNewVersion
  const snap = sandbox.IqraArchitecture.IqraSync.extractUserSnapshot({ settings: sanitized });
  assert.equal(snap.settings.seenWhatsNewVersion, sandbox.IqraHelp.WHATS_NEW_VERSION);

  // Help Center UI contains zero "Центр помощи" and displays "Экскурсия по Икра"
  sandbox.openHelpCenter();
  const hcHtml = shown[shown.length - 1];
  assert.ok(hcHtml.includes('Экскурсия по Икра'));
  assert.equal(/центр[ауе]?\s+помощи/i.test(hcHtml), false, 'Rendered tour modal must not reference Центр помощи');

  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  assert.equal(/центр[ауе]?\s+помощи/i.test(indexHtml), false, 'index.html must not contain Центр помощи');
});
