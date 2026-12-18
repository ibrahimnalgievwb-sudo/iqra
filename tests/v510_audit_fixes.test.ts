import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const IqraCryptoVault = require('../js/core/crypto-vault.js');

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function createSandbox() {
  const elements: Record<string, any> = {};
  const storageMap = new Map<string, string>();
  const sessionMap = new Map<string, string>();

  const makeStore = (map: Map<string, string>) => ({
    getItem(k: string) { return map.has(k) ? map.get(k)! : null; },
    setItem(k: string, v: string) { map.set(k, String(v)); },
    removeItem(k: string) { map.delete(k); },
    clear() { map.clear(); },
    key(i: number) { return Array.from(map.keys())[i] ?? null; },
    get length() { return map.size; },
  });

  const getEl = (id: string) => {
    if (!elements[id]) {
      const cls = new Set<string>();
      elements[id] = {
        id,
        type: id === 'e2ee-secret-input' ? 'password' : '',
        innerHTML: '',
        textContent: '',
        value: '',
        checked: false,
        attrs: {} as Record<string, string>,
        style: {
          setProperty() {},
          removeProperty() {},
        },
        classList: {
          add(...names: string[]) { names.forEach((n) => cls.add(n)); },
          remove(...names: string[]) { names.forEach((n) => cls.delete(n)); },
          toggle(n: string, force?: boolean) {
            if (force === undefined) {
              if (cls.has(n)) cls.delete(n); else cls.add(n);
            } else if (force) cls.add(n); else cls.delete(n);
          },
          contains(n: string) { return cls.has(n); },
        },
        setAttribute(k: string, v: string) { this.attrs[k] = String(v); },
        getAttribute(k: string) { return this.attrs[k] ?? null; },
        addEventListener() {},
        removeEventListener() {},
        querySelector() { return null; },
        querySelectorAll() { return []; },
      };
    }
    return elements[id];
  };

  const sandbox: any = {
    console,
    Math,
    JSON,
    Number,
    String,
    Array,
    Object,
    RegExp,
    Set,
    Map,
    Date,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout: (fn: any) => { if (typeof fn === 'function') fn.__scheduled = true; return 1; },
    clearTimeout: () => {},
    localStorage: makeStore(storageMap),
    sessionStorage: makeStore(sessionMap),
    document: {
      getElementById: (id: string) => getEl(id),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ setAttribute() {}, style: {}, click() {} }),
      documentElement: { style: { setProperty() {}, removeProperty() {} }, setAttribute() {} },
      body: { style: {}, appendChild() {}, removeChild() {} },
      addEventListener() {},
      removeEventListener() {},
      baseURI: 'https://e-iqra.ru/',
    },
    location: {
      origin: 'https://e-iqra.ru',
      href: 'https://e-iqra.ru/',
      pathname: '/',
      hostname: 'e-iqra.ru',
      reloaded: false,
      reload() { this.reloaded = true; },
    },
    navigator: {},
    IqraPlatform: {
      safeStorage: {
        getItem: (k: string) => (storageMap.has(k) ? storageMap.get(k)! : null),
        setItem: (k: string, v: string) => { storageMap.set(k, String(v)); return true; },
        removeItem: (k: string) => { storageMap.delete(k); },
        keys: () => Array.from(storageMap.keys()),
      },
    },
    IqraIdbMirror: {
      cleared: false,
      async clearMirror() { this.cleared = true; },
      async writeMirror() { throw new Error('mirror_should_not_be_written_during_reset'); },
    },
    confirmAsync: async () => true,
    showMarkToast: (msg: string) => { sandbox.toasts.push(msg); },
    toasts: [] as string[],
    DEFAULT_TASBIHS: [],
    DEFAULT_DUAS: [],
    DEFAULT_HADITHS: [],
    DEFAULT_QURAN: [],
    activeId: 't1',
    activeReadId: 'q1',
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return { sandbox, getEl, storageMap, sessionMap };
}

function loadInto(relPath: string, sandbox: any) {
  vm.runInNewContext(readText(relPath), sandbox, { filename: relPath });
}

test('CSS integrity: zero undefined var(--...) references across all stylesheets', () => {
  const cssDir = path.join(ROOT, 'css');
  const cssFiles = fs.readdirSync(cssDir).filter((f) => f.endsWith('.css'));
  const defined = new Set<string>();
  const used: Array<{ file: string; name: string }> = [];

  for (const f of cssFiles) {
    const content = fs.readFileSync(path.join(cssDir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of content.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)) {
      defined.add(m[1]);
    }
    for (const m of content.matchAll(/var\(\s*(--[A-Za-z0-9_-]+)/g)) {
      used.push({ file: f, name: m[1] });
    }
  }

  const undefinedVars = used.filter((u) => !defined.has(u.name));
  assert.deepEqual(
    undefinedVars,
    [],
    `Found undefined CSS custom properties: ${undefinedVars.map((u) => `${u.file}:${u.name}`).join(', ')}`
  );
});

test('E2EE mergeSnapshots: lossless cycles/current, reminders dedupe, and custom/learned catalog merge', () => {
  const localSnap = {
    schemaVersion: 2,
    tasbihs: [
      { id: 't1', target: 33, total: 99, current: 5, cycles: 3 },
    ],
    reminders: [
      { id: 'r1', time: '08:00', on: true, days: 'daily', message: 'Утро' },
    ],
    duas: [
      { id: 'dua_1', learned: true, learnedAt: '2026-12-01' },
      { id: 'dua_custom_local', custom: true, arabic: 'اللَّهُمَّ', translation: 'Локальное дуа', learned: false },
    ],
    hadiths: [
      { id: 'hadith_1', learned: false, learnedAt: '' },
    ],
    settings: { lastRead: { type: 'quran', id: 'q1', ts: 2000 } },
  };

  const incomingSnap = {
    schemaVersion: 2,
    tasbihs: [
      { id: 't1', target: 33, total: 99, current: 22, cycles: 3 }, // same cycles, higher current
    ],
    reminders: [
      { id: 'r1', time: '08:00', on: true, days: 'daily', message: 'Утро' }, // duplicate
      { id: 'r2', time: '21:30', on: true, days: 'daily', message: 'Вечер' }, // new
    ],
    duas: [
      { id: 'dua_1', learned: false, learnedAt: '' },
      { id: 'dua_custom_remote', custom: true, arabic: 'رَبَّنَا', translation: 'Удалённое дуа', learned: true, learnedAt: '2026-12-10' },
    ],
    hadiths: [
      { id: 'hadith_1', learned: true, learnedAt: '2026-12-09' },
      { id: 'hadith_custom_remote', custom: true, title: 'Пользовательский хадис', translation: 'Текст' },
    ],
    settings: { lastRead: { type: 'quran', id: 'q1', ts: 1000 } },
  };

  const merged = IqraCryptoVault.mergeSnapshots(localSnap, incomingSnap, { maxSchemaVersion: 2 });

  const t1 = merged.tasbihs.find((x: any) => x.id === 't1');
  assert.equal(t1.cycles, 3);
  assert.equal(t1.current, 22, 'Higher current within same cycle must win');

  assert.equal(merged.reminders.length, 2, 'Reminders should union cleanly without duplicates');
  assert.ok(merged.duas.some((d: any) => d.id === 'dua_custom_local'));
  assert.ok(merged.duas.some((d: any) => d.id === 'dua_custom_remote'));
  assert.equal(merged.duas.find((d: any) => d.id === 'dua_1').learned, true);
  assert.equal(merged.hadiths.find((h: any) => h.id === 'hadith_1').learned, true);
  assert.ok(merged.hadiths.some((h: any) => h.id === 'hadith_custom_remote'));
});

test('Data safety: resetAll wipes rolling/backup/session keys and blocks save()/saveNow() resurrection', async () => {
  const { sandbox, storageMap, sessionMap } = createSandbox();
  loadInto('js/storage.js', sandbox);
  loadInto('js/components/settings.js', sandbox);

  sandbox.state = {
    tasbihs: [{ id: 't1', target: 33, total: 10, current: 10, cycles: 0 }],
    history: {},
    settings: sandbox.defaultSettings(),
    favorites: ['q1'],
    bookmarks: [],
    reminders: [],
    duas: [],
    hadiths: [],
    quran: [],
    migrations: { onboarded: true },
  };

  storageMap.set('iqra_data', '{"v":2}');
  storageMap.set('iqra_data_pre_migration', '{"v":1}');
  storageMap.set('iqra_backup_v1_12345', '{"v":1}');
  storageMap.set('iqra_corrupted_backup', 'bad');
  storageMap.set('iqra_last_tasbih', 't1');
  storageMap.set('iqra_install_dismissed', '1');
  storageMap.set('iqra_tajweed_cache', '{}');
  storageMap.set('iqra_quote_2026-12-18', '{}');
  sessionMap.set('iqra_nav_stacks_v1', '{}');
  sessionMap.set('iqra_sw_reload_ts', '1234');

  await sandbox.resetAll();

  assert.equal(sandbox.location.reloaded, true);
  assert.equal(sandbox.IqraIdbMirror.cleared, true);
  assert.equal(storageMap.size, 0, 'All iqra_* localStorage keys including rolling backups must be removed');
  assert.equal(sessionMap.size, 0, 'Session navigation/reload keys must be removed');
  assert.equal(sandbox.activeId, null);
  assert.equal(sandbox.activeReadId, null);

  // Attempting save() or saveNow() after resetAll() must NOT resurrect storage
  sandbox.save();
  sandbox.saveNow();
  assert.equal(storageMap.has('iqra_data'), false, 'save()/saveNow() must be no-ops while reset is in progress');
});

test('E2EE modal UX & file guards: password visibility toggle and empty import rejection', () => {
  const { sandbox, getEl } = createSandbox();
  loadInto('js/components/settings.js', sandbox);
  sandbox.IqraCryptoVault = IqraCryptoVault;

  const actionsJs = readText('js/actions.js');
  assert.ok(actionsJs.includes('toggleE2eeSecretVisibility'), 'actions.js must allow toggleE2eeSecretVisibility');

  const input = getEl('e2ee-secret-input');
  const btn = getEl('e2ee-toggle-secret-btn');
  assert.equal(input.type, 'password');

  sandbox.toggleE2eeSecretVisibility();
  assert.equal(input.type, 'text');
  assert.equal(btn.getAttribute('aria-pressed'), 'true');

  sandbox.toggleE2eeSecretVisibility();
  assert.equal(input.type, 'password');
  assert.equal(btn.getAttribute('aria-pressed'), 'false');

  // Empty encrypted backup file must be rejected cleanly and reset input value
  const fileEl = getEl('e2ee-import-file');
  fileEl.value = 'chosen.json';
  fileEl.files = [{ size: 0 }];
  getEl('e2ee-secret-input').value = 'StrongPassphrase1234';
  sandbox.importEncryptedBackupFile({ target: fileEl });
  assert.equal(fileEl.value, '');
  assert.ok(getEl('e2ee-vault-status').textContent.includes('пустой'));
});

test('Visual & layout ergonomics regression guards across HTML/CSS/JS', () => {
  const indexHtml = readText('index.html');
  const layoutCss = readText('css/layout.css');
  const polishCss = readText('css/polish.css');
  const quranJs = readText('js/components/quran.js');

  // Greeting sits above Spiritual card in #dashboard-list
  const greetingIdx = indexHtml.indexOf('class="dash-greeting-block"');
  const spiritualIdx = indexHtml.indexOf('id="dash-spiritual"');
  assert.ok(greetingIdx > 0 && spiritualIdx > greetingIdx, '.dash-greeting-block must precede #dash-spiritual');
  assert.ok(indexHtml.includes('class="dash-rub-emblem"'), 'Greeting includes geometric Rub-el-Hizb emblem');

  // Primary CTA in Surah detail actions
  assert.ok(quranJs.includes('class="btn qd-primary-btn"'), 'Surah detail Read button must use primary CTA style');

  // No double horizontal padding on .library-controls / .search-filters in layout.css or polish.css
  const layoutMqMatch = layoutCss.match(/@media \(min-width: 768px\)[\s\S]*$/);
  assert.ok(layoutMqMatch);
  assert.equal(/\.library-controls,\s*\.search-filters\s*\{/.test(layoutMqMatch[0]), false, 'layout.css must not double-pad centered filter bars');

  // Tasbih Continue card scoping: .cc-sub must only flex-grow 180px inside .cc-cta-row
  assert.ok(/\.continue-card \.cc-sub\s*\{[^}]*flex:\s*0 0 auto/.test(polishCss));
  assert.ok(/\.continue-card \.cc-cta-row > \.cc-sub\s*\{[^}]*flex:\s*1 1 180px/.test(polishCss));

  // Primary CTA for Screen Guide Ok button & no late .sgc-foot .btn stretch override
  assert.ok(/\.screen-guide-card \.sgc-foot \.btn\.sgc-ok\s*\{[^}]*background:\s*var\(--gold\)/.test(polishCss));
  const afterGuideSection = polishCss.slice(polishCss.indexOf('/* Быстрый переход по аятам'));
  assert.equal(/\.sgc-foot \.btn\s*\{/.test(afterGuideSection), false, 'Later polish.css sections must not override .sgc-foot .btn desktop sizing');

  // 44px tap height on reader toolbar buttons
  assert.ok(/\.rt-btn\s*\{[^}]*min-height:\s*var\(--tap-min\)/.test(polishCss));
});
