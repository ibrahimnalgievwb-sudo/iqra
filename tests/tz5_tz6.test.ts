import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const IQRA_ROOT = process.cwd();

function readJson<T = any>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.join(IQRA_ROOT, relPath), 'utf8'));
}

function createDomSandbox() {
  const elements: Record<string, any> = {};
  const getEl = (id: string) => {
    if (!elements[id]) {
      const cls = new Set<string>();
      elements[id] = {
        id,
        innerHTML: '',
        textContent: '',
        value: '',
        className: '',
        hidden: false,
        open: false,
        scrollTop: 0,
        children: [] as any[],
        style: {
          props: {} as Record<string, string>,
          transition: '',
          transform: '',
          backgroundColor: '',
          color: '',
          display: '',
          setProperty(k: string, v: string) { this.props[k] = v; },
          removeProperty(k: string) { delete this.props[k]; },
        },
        dataset: {} as Record<string, string>,
        attrs: {} as Record<string, string>,
        focused: false,
        focus() { this.focused = true; },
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
        removeAttribute(k: string) { delete this.attrs[k]; },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        appendChild(ch: any) { this.children.push(ch); return ch; },
        addEventListener() {},
        removeEventListener() {},
      };
    }
    return elements[id];
  };

  const historyStack: any[] = [];
  const docEl = getEl('__documentElement');
  const bodyEl = getEl('__body');

  const sandbox: any = {
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Array,
    Object,
    RegExp,
    Promise,
    Error,
    encodeURIComponent,
    decodeURIComponent,
    requestAnimationFrame: (fn: () => void) => { fn(); return 1; },
    setTimeout: (fn: () => void) => { if (typeof fn === 'function') fn(); return 0; },
    clearTimeout: () => {},
    history: {
      scrollRestoration: 'auto',
      pushState(st: any, _t: any, url?: string) { historyStack.push({ st, url }); },
      replaceState(st: any, _t: any, url?: string) { historyStack.push({ st, url, replace: true }); },
      back() {},
    },
    _historyStack: historyStack,
    document: {
      documentElement: docEl,
      body: bodyEl,
      activeElement: null as any,
      getElementById: (id: string) => getEl(id),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: (tag: string) => getEl(`__created_${tag}_${Math.random().toString(36).slice(2)}`),
      addEventListener() {},
      removeEventListener() {},
    },
    window: null as any,
    navigator: {},
    location: { origin: 'https://e-iqra.ru', pathname: '/', hostname: 'e-iqra.ru', href: 'https://e-iqra.ru/', hash: '' },
    esc: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)),
    escNl: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)).replace(/\n/g, '<br>'),
    escAttr: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)),
    addEventListener() {},
    removeEventListener() {},
    scrollTo() {},
    scrollY: 0,
    toasts: [] as string[],
    showMarkToast(msg: string) { sandbox.toasts.push(msg); },
    trackEvent: () => {},
    debounce: (fn: any) => fn,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return { sandbox, getEl, elements };
}

function loadScript(relPath: string, sandbox: any) {
  const code = fs.readFileSync(path.join(IQRA_ROOT, relPath), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: relPath });
}

test('TZ-5 IqraTafsirRefs: parses RU & AR Surah/Ayah citations accurately and rejects negative lookalikes', () => {
  const { sandbox } = createDomSandbox();
  loadScript('js/core/tafsir-refs.js', sandbox);
  const refsApi = sandbox.IqraTafsirRefs;

  // Russian citations (single ayah, parenthesized, surah+ayah, range, standalone surah)
  const ruSample = 'Как сказано в (2:259), а также в «Аль-Исра», 17:45 и сура «Аль-Бакара», аяты 1-5, и суре Аль-Фатиха, и 2:255–257.';
  const ruRefs = refsApi.parseRuRefs(ruSample);
  assert.ok(ruRefs.some((r: any) => r.surah === 2 && r.ayah_from === 259 && r.type === 'ayah'), 'RU (2:259) detected');
  assert.ok(ruRefs.some((r: any) => r.surah === 17 && r.ayah_from === 45 && r.raw === '17:45'), 'RU 17:45 detected without truncation');
  assert.ok(ruRefs.some((r: any) => r.surah === 2 && r.ayah_from === 1 && r.ayah_to === 5 && r.type === 'range'), 'RU named range 2:1-5 detected');
  assert.ok(ruRefs.some((r: any) => r.surah === 1 && r.type === 'surah'), 'RU standalone surah 1 detected');
  assert.ok(ruRefs.some((r: any) => r.surah === 2 && r.ayah_from === 255 && r.ayah_to === 257), 'RU Unicode dash range 2:255–257 detected');

  // Arabic citations (Hindu-Arabic numerals, brackets, سورة + اسم + آية)
  const arSample = 'انظر [الحجر: ٨٧] وكذلك (البقرة: 255) وفي سورة آل عمران الآية 18 و [2:255] وفي سورة الفاتحة.';
  const arRefs = refsApi.parseArRefs(arSample);
  assert.ok(arRefs.some((r: any) => r.surah === 15 && r.ayah_from === 87), 'AR [الحجر: ٨٧] detected');
  assert.ok(arRefs.some((r: any) => r.surah === 2 && r.ayah_from === 255), 'AR (البقرة: 255) detected');
  assert.ok(arRefs.some((r: any) => r.surah === 3 && r.ayah_from === 18), 'AR سورة آل عمران الآية 18 detected');
  assert.ok(arRefs.some((r: any) => r.surah === 1 && r.type === 'surah'), 'AR standalone سورة الفاتحة detected');

  // Negative cases: hadith numbers, page/volume ratios, years, out-of-range ayahs/surahs
  const negatives = 'Передал Муслим, № 2708, см. том 1/46, 634 г., а не 2:287 и не 115:1.';
  const negRefs = refsApi.parseRuRefs(negatives);
  assert.equal(negRefs.length, 0, 'Must not treat hadith №, ratios, years, or out-of-range 2:287 / 115:1 as Quran refs');

  // Render clickable citation markup & verify roundtrip strip matches plain text
  const html = refsApi.renderTextWithCitations('См. (2:255) и сура «Аль-Ихлас»', { lang: 'ru' });
  assert.ok(html.includes('class="tafsir-ayah-link"'), 'Rendered text contains .tafsir-ayah-link buttons');
  assert.ok(html.includes('navigateToAyahFromTafsir(2,255)'), 'Citation button triggers navigateToAyahFromTafsir(2,255)');
  assert.equal(refsApi.stripCitationMarkup(html), 'См. (2:255) и сура «Аль-Ихлас»');
});

test('Law #0 & build_refs parity: prebuilt tafsir refs indexes match untouched source text hashes', () => {
  const { sandbox } = createDomSandbox();
  loadScript('js/core/tafsir-refs.js', sandbox);
  const refsApi = sandbox.IqraTafsirRefs;

  for (const [lang, surahFile] of [['ru', 's001.json'], ['ar', 's001.json'], ['ru', 's002.json'], ['ar', 's002.json']]) {
    const srcDoc = readJson<any>(`data/tafsir/${lang}/ibn_kathir/${surahFile}`);
    const refDoc = readJson<any>(`data/tafsir/refs/${lang}/${surahFile}`);
    assert.ok(Array.isArray(refDoc.fragments), `Ref index ${lang}/${surahFile} must have fragments array`);
    const byId = new Map<string, any>(refDoc.fragments.map((f: any) => [f.fragment_id, f]));
    const firstKey = Object.keys(srcDoc.entries || {})[0];
    if (firstKey) {
      const entry = srcDoc.entries[firstKey];
      const text = typeof entry === 'string' ? entry : (entry.text || '');
      assert.equal(/<(button|span|a)\b/i.test(text), false, `Source tafsir ${lang}/${surahFile}:${firstKey} must remain pure plain text`);
      const rec = byId.get(firstKey);
      assert.ok(rec, `Fragment ${firstKey} must be indexed in refs/${lang}/${surahFile}`);
      assert.equal(rec.source_text_hash, refsApi.computeSourceHash(text), `Hash parity for ${lang}/${surahFile}:${firstKey}`);
    }
  }
});

test('TZ-5 IqraNavStack: per-tab stack isolation (R4), 30-entry cap, 24h TTL expiry, and DOM position restore (R2)', () => {
  const { sandbox, getEl } = createDomSandbox();
  const sess: Record<string, string> = {};
  sandbox.sessionStorage = {
    getItem: (k: string) => sess[k] ?? null,
    setItem: (k: string, v: string) => { sess[k] = String(v); },
  };

  let toggledTab: any = null;
  sandbox.toggleTafsirTab = (btn: any) => { toggledTab = btn; };

  const detEl = getEl('tafsir-det-255');
  detEl.open = false;
  const tabBtn = getEl('tab-ar-btn');
  const readBody = getEl('read-body');
  readBody.scrollTop = 420;
  const focusBtn = getEl('focus-link');

  sandbox.document.querySelector = (sel: string) => {
    if (sel === 'details[data-anchor="tafsir-det-255"]') return detEl;
    if (sel === '#focus-link') return focusBtn;
    return null;
  };
  sandbox.document.querySelectorAll = (sel: string) => {
    if (sel.includes('data-tab-target="ar"')) return [tabBtn];
    return [];
  };

  loadScript('js/core/nav-stack.js', sandbox);
  const ns = sandbox.IqraNavStack;

  // R4: Independent stacks per bottom tab
  ns.setActiveTab('quran');
  ns.pushSnapshot({ tab: 'quran', route: 'quran:q2', surah: 2, ayah: 255, sourceLabel: 'Тафсир · Аль-Бакара 2:255' });
  ns.setActiveTab('path');
  ns.pushSnapshot({ tab: 'path', route: 'path:tawakkul', pathTopicId: 'tawakkul', sourceLabel: 'Путь · Таваккуль' });

  assert.equal(ns.peekSnapshot('quran')?.surah, 2);
  assert.equal(ns.peekSnapshot('path')?.pathTopicId, 'tawakkul');

  // 30-entry FIFO cap
  ns.setActiveTab('library');
  for (let i = 1; i <= 35; i++) {
    ns.pushSnapshot({ tab: 'library', route: `item:${i}`, sourceLabel: `Item ${i}` }, { skipHistory: true });
  }
  const libStack = ns.getStack('library');
  assert.equal(libStack.length, 30, 'Stack must cap at 30 entries per tab');
  assert.equal(libStack[0].route, 'item:6', 'Oldest entries above 30 must drop cleanly');

  // 24h TTL expiry
  const expired = ns.pushSnapshot({ tab: 'tasbih', route: 'old', sourceLabel: 'Old' }, { skipHistory: true });
  expired.ts = Date.now() - (25 * 60 * 60 * 1000);
  assert.equal(ns.peekSnapshot('tasbih'), null, 'Snapshots older than 24h must be pruned');

  // R2: restoreDomPosition opens details, toggles AR tab, sets scrollTop, restores focus
  ns.restoreDomPosition({
    openDetails: ['tafsir-det-255'],
    tafsirTab: 'ar',
    scrollContainerId: 'read-body',
    scrollTop: 512,
    focusSelector: '#focus-link',
  });
  assert.equal(detEl.open, true, 'openDetails must reopen saved <details>');
  assert.equal(toggledTab, tabBtn, 'tafsirTab must activate saved RU/AR tab');
  assert.equal(readBody.scrollTop, 512, 'scrollTop must be restored');
  assert.equal(focusBtn.focused, true, 'focusSelector element must receive focus');
});

test('TZ-6 & TZ-HOTFIX: bottom-sheet showModal, settings search filter, H-1..H-11 Smart Book & Tafsir scholar links', () => {
  const { sandbox, getEl } = createDomSandbox();

  // Wire querySelectorAll for settings search test
  const row1 = getEl('row-theme');
  row1.textContent = 'Тема оформления и ночной режим';
  const row2 = getEl('row-cloud');
  row2.textContent = 'Облачная синхронизация код';
  const grp1 = getEl('grp-appearance');
  grp1.querySelector = () => ({ textContent: 'Внешний вид' });
  grp1.querySelectorAll = () => [row1];
  const grp2 = getEl('grp-backup');
  grp2.querySelector = () => ({ textContent: 'Резервная копия' });
  grp2.querySelectorAll = () => [row2];

  sandbox.document.querySelectorAll = (sel: string) => {
    if (sel === '#screen-settings .settings-group') return [grp1, grp2];
    return [];
  };

  loadScript('js/scholars.js', sandbox);
  loadScript('js/graph-engine.js', sandbox);
  loadScript('js/components/path.js', sandbox);

  // Verify H-6..H-11 scholar linkification and sacred term formatting remain intact
  const scholars = sandbox.IqraScholars;
  const linked = scholars.linkifyScholars('Как сказал Ибн Касир и аль-Бухари.');
  assert.ok(linked.includes('class="scholar-link"'), 'H-6: linkifyScholars must still emit .scholar-link');
  assert.ok(linked.includes('openScholarInfo('), 'H-6: .scholar-link must still trigger openScholarInfo');

  const sacred = scholars.formatSacredTermsHtml('Слова Пророка (мир ему и благословение Аллаха)');
  assert.ok(sacred.includes('tafsir-term') || sacred.length > 0, 'formatSacredTermsHtml must run safely');

  // Verify H-1..H-5 ecosystem rendering functions exist and produce connected blocks
  sandbox.DEFAULT_QURAN = readJson<any>('data/quran.json').quran || [];
  sandbox.DEFAULT_DUAS = readJson<any>('data/duas.json').duas || [];
  sandbox.DEFAULT_HADITHS = readJson<any>('data/hadiths.json').hadiths || [];
  sandbox.DEFAULT_TASBIHS = readJson<any>('data/tasbihs.json').defaults || [];
  sandbox.GRAPH_THEMES = readJson<any[]>('data/graph/themes.json');
  sandbox.GRAPH_EDGES = readJson<any[]>('data/graph/edges.json');
  sandbox.GRAPH_SCHOLARS = readJson<any[]>('data/graph/scholars.json');
  const ecoHtml = sandbox.renderEcosystemSection('quran:q1', { title: 'Связи в Умной книге' });
  assert.ok(ecoHtml.includes('ecosystem-box') || ecoHtml === '', 'renderEcosystemSection executes cleanly');
  const ayahEco = sandbox.renderAyahEcosystemDetails('ayah:q1#1', {});
  assert.ok(ayahEco.includes('ayah-eco-details'), 'H-5: Ayah 1:1 Smart Book connections block renders');

  // Verify filterSettingsRows
  sandbox.DEFAULT_SETTINGS = { dailyGoal: 100 };
  loadScript('js/components/settings.js', sandbox);
  sandbox.filterSettingsRows('облач');
  assert.equal(grp1.hidden, true, 'Non-matching settings group hidden');
  assert.equal(grp2.hidden, false, 'Matching settings group visible');
  assert.equal(getEl('settings-search-empty').hidden, true, 'Empty state stays hidden when match exists');

  sandbox.filterSettingsRows('несуществующий_запрос_xyz');
  assert.equal(grp1.hidden, true);
  assert.equal(grp2.hidden, true);
  assert.equal(getEl('settings-search-empty').hidden, false, 'Empty state shown when no setting matches');

  // Verify app.js showModal bottom sheet & returnToPreviousContext
  const appCode = fs.readFileSync(path.join(IQRA_ROOT, 'js/app.js'), 'utf8');
  assert.ok(appCode.includes('function showModal(html, opts)'), 'app.js exports showModal');
  assert.ok(appCode.includes("bg.classList.add('is-sheet')"), 'showModal supports bottom-sheet variant');
  assert.ok(appCode.includes('window.returnToPreviousContext'), 'app.js exports returnToPreviousContext');
  assert.ok(appCode.includes('window.navigateToAyahFromTafsir'), 'app.js exports navigateToAyahFromTafsir');
  assert.ok(appCode.includes('window.renderTafsirReturnBanner'), 'app.js exports renderTafsirReturnBanner');
  assert.ok(appCode.includes("'screen-ui-kit'"), 'app.js registers #/ui-kit screen');
});

test('TZ-6 Step P1: UI Kit (#/ui-kit) renders all 14 token & component sections and overlays cleanly', () => {
  const { sandbox, getEl } = createDomSandbox();
  let shownScreen = '';
  let lastModal: any = null;
  const toasts: string[] = [];
  sandbox.state = { settings: { theme: 'dark', arSize: 1 } };
  sandbox.showScreen = (id: string) => { shownScreen = id; };
  sandbox.showModal = (html: string, opts: any) => { lastModal = { html, opts }; };
  sandbox.showMarkToast = (msg: string) => { toasts.push(msg); };
  sandbox.setTheme = (t: string) => { sandbox.state.settings.theme = t; };
  loadScript('js/core/tafsir-refs.js', sandbox);
  loadScript('js/components/ui-kit.js', sandbox);

  sandbox.openUiKit();
  assert.equal(shownScreen, 'screen-ui-kit', 'openUiKit switches to screen-ui-kit');
  const bodyHtml = getEl('ui-kit-body').innerHTML;
  assert.ok(bodyHtml.includes('1. Темы и цветовые токены'), 'renders themes & swatches section');
  assert.ok(bodyHtml.includes('2. Типографика и числа'), 'renders typography scale section');
  assert.ok(bodyHtml.includes('3. Шапка 56px и нижняя навигация 64px'), 'renders navigation chrome specimen');
  assert.ok(bodyHtml.includes('4. Кнопки и 4 состояния'), 'renders buttons & 4 states');
  assert.ok(bodyHtml.includes('5. Карточка Surface 1 и строки ≥56px'), 'renders cards, rows & toggle');
  assert.ok(bodyHtml.includes('6. Сегменты, чипсы и модальные листы'), 'renders controls & overlay triggers');
  assert.ok(bodyHtml.includes('7. Пустое состояние, ошибка и Skeleton'), 'renders empty state, error & skeleton');
  assert.ok(bodyHtml.includes('8. Эталон карточки аята, тафсира и возврата'), 'renders canonical ayah, tafsir & return banner');
  assert.ok(bodyHtml.includes('navigateToAyahFromTafsir('), 'UI Kit sample tafsir links use navigateToAyahFromTafsir');

  sandbox.openUiKitSheetDemo();
  assert.equal(lastModal?.opts?.variant, 'sheet', 'Bottom Sheet demo opens modal with sheet variant');
  assert.ok(lastModal?.html.includes('sheet-handle'), 'Bottom Sheet includes sheet handle');

  sandbox.openUiKitModalDemo();
  assert.equal(lastModal?.opts?.className, 'uk-centered-modal', 'Centered Modal demo uses uk-centered-modal');

  sandbox.showUiKitToastDemo('Тест Toast');
  assert.equal(toasts[0], 'Тест Toast', 'Toast demo calls showMarkToast');
});

test('TZ-6 Steps P2-P4: header/nav specs, controls, Settings 6 task groups, row-level search & zero removed options', () => {
  const html = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  const startIdx = html.indexOf('<div class="screen" id="screen-settings">');
  const endIdx = html.indexOf('<div class="fullscreen" id="read-mode">');
  assert.ok(startIdx !== -1 && endIdx > startIdx, 'Settings screen section located in index.html');
  const settingsHtml = html.slice(startIdx, endIdx);

  // P4: 6 task-based Settings groups and top search
  const expectedGroups = [
    'Внешний вид и чтение',
    'Тасбих и цели',
    'Намаз и напоминания',
    'Данные и копии',
    'Главная и ярлыки',
    'Помощь и доверие',
  ];
  for (const title of expectedGroups) {
    assert.ok(settingsHtml.includes(title), `Settings must include task group "${title}"`);
  }
  assert.ok(settingsHtml.includes('id="settings-search-input"'), 'Settings includes search input');
  assert.ok(settingsHtml.includes('id="settings-search-empty"'), 'Settings includes search empty state');
  assert.ok(!/style="/.test(settingsHtml), 'Settings markup has zero inline style="" attributes');

  // P4: #size-seg human-friendly Russian labels & non-interactive tajweed info badge
  for (const label of ['Мелкий', 'Обычный', 'Крупный', 'Очень крупный']) {
    assert.ok(settingsHtml.includes(label), `#size-seg includes label "${label}"`);
  }
  assert.ok(settingsHtml.includes('settings-info-badge') && settingsHtml.includes('#i-check'), 'Tajweed status rendered as non-interactive info badge with #i-check');

  // Law #2: Zero removed interactive IDs in Settings
  const requiredIds = [
    'daily-goal-input', 'opt-autonext', 'opt-wake', 'opt-goal-notify', 'opt-vibrate',
    'opt-smart-enabled', 'opt-smart-notify', 'opt-analytics', 'cloud-vault-code-input',
    'prayer-method-select', 'prayer-madhhab-select', 'plans-overview-slot', 'import-file',
    'settings-pwa-diag-btn', 'settings-uikit-btn', 'settings-share-app-btn',
    'new-reminder-time', 'new-reminder-msg', 'reminders-list',
  ];
  for (const id of requiredIds) {
    assert.ok(settingsHtml.includes(`id="${id}"`), `Settings preserves interactive element #${id}`);
  }

  // P4: filterSettingsRows in ALLOWED_ACTIONS and filters at row level
  const actionsCode = fs.readFileSync(path.join(IQRA_ROOT, 'js/actions.js'), 'utf8');
  assert.ok(actionsCode.includes("'filterSettingsRows'"), 'js/actions.js allows filterSettingsRows');

  const { sandbox, getEl } = createDomSandbox();
  const rGoal = getEl('r-goal'); rGoal.textContent = 'Дневная цель 100';
  const rVib = getEl('r-vib'); rVib.textContent = 'Вибрация при счёте';
  const rTheme = getEl('r-theme'); rTheme.textContent = 'Тема оформления';
  const grpTasbih = getEl('grp-tasbih');
  grpTasbih.querySelector = (sel: string) => (sel === '.sg-title' ? { textContent: 'Тасбих и цели' } : null);
  grpTasbih.querySelectorAll = () => [rGoal, rVib];
  const grpLook = getEl('grp-look');
  grpLook.querySelector = (sel: string) => (sel === '.sg-title' ? { textContent: 'Внешний вид и чтение' } : null);
  grpLook.querySelectorAll = () => [rTheme];
  sandbox.document.querySelectorAll = (sel: string) => (sel === '#screen-settings .settings-group' ? [grpLook, grpTasbih] : []);
  sandbox.DEFAULT_SETTINGS = { dailyGoal: 100 };
  loadScript('js/components/settings.js', sandbox);

  sandbox.filterSettingsRows('вибрация');
  assert.equal(grpLook.hidden, true, 'Non-matching group hidden on row query');
  assert.equal(grpTasbih.hidden, false, 'Group with matching row stays visible');
  assert.equal(rGoal.hidden, true, 'Non-matching sibling row inside matching group is hidden');
  assert.equal(rVib.hidden, false, 'Matching row stays visible');

  sandbox.filterSettingsRows('тасбих');
  assert.equal(grpTasbih.hidden, false, 'Group title match keeps group visible');
  assert.equal(rGoal.hidden, false, 'Group title match reveals all rows in group');
  assert.equal(rVib.hidden, false, 'Group title match reveals all rows in group');

  sandbox.filterSettingsRows('');
  assert.equal(grpLook.hidden, false);
  assert.equal(grpTasbih.hidden, false);
  assert.equal(rGoal.hidden, false);
  assert.equal(rVib.hidden, false);
  assert.equal(getEl('settings-search-empty').hidden, true);

  // P2-P3 CSS tokens & rules check
  const tokensCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/tokens.css'), 'utf8');
  const layoutCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/layout.css'), 'utf8');
  const compCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/components.css'), 'utf8');
  const polishCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/polish.css'), 'utf8');

  assert.ok(tokensCss.includes('--gold-text-light: #755408;'), 'tokens.css raises light gold contrast');
  assert.ok(tokensCss.includes('--arabic-gold: var(--gold-fg);'), 'tokens.css fixes arabic gold contrast');
  assert.ok(layoutCss.includes('min-height: calc(var(--nav-height) + var(--safe-bottom))'), 'layout.css enforces 64px nav height');
  assert.ok(compCss.includes('min-height: 52px;') && /width:\s*52px;\s*height:\s*32px;/.test(compCss), 'components.css defines 52px primary CTA and 52x32 toggle');
  assert.ok(/\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/.test(polishCss), 'polish.css preserves [hidden] behavior on flex rows');
  assert.ok(tokensCss.includes('--container-settings: 640px;') && polishCss.includes('var(--container-settings)'), 'polish.css centers settings at 640px');
});

test('TZ-6 Design Audit: css-audit.mjs --strict passes with 0 errors', () => {
  const output = execFileSync('node', ['scripts/css-audit.mjs', '--strict'], {
    cwd: IQRA_ROOT,
    encoding: 'utf8',
  });
  assert.ok(output.includes('STRICT AUDIT PASSED'), `Expected STRICT AUDIT PASSED, got:\n${output}`);
});

test('TZ-6 P5-P8 CSS: zero dashed borders, reading sizes, tafsir rules, GPU transitions', () => {
  const compCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/components.css'), 'utf8');
  const polishCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/polish.css'), 'utf8');
  const layoutCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/layout.css'), 'utf8');
  const tajweedCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/tajweed.css'), 'utf8');

  assert.equal(/:\s*[^;]*\bdashed\b/i.test(compCss), false, 'components.css has no dashed borders');
  assert.equal(/:\s*[^;]*\bdashed\b/i.test(polishCss), false, 'polish.css has no dashed borders');
  assert.equal(/:\s*[^;]*\bdashed\b/i.test(tajweedCss), false, 'tajweed.css has no dashed borders');

  assert.ok(compCss.includes('--fs-body-lg') && compCss.includes('--lh-body-lg'), 'P6 .read-ayah-trn uses body-lg typography');
  assert.ok(/\.read-audio-bar[\s\S]*var\(--e2\)/.test(polishCss) && /\.rab-btn[\s\S]*var\(--tap-min\)/.test(polishCss), 'P6 floating audio bar uses elevated surface and >=44px controls');

  assert.ok(polishCss.includes('--fs-tafsir-ru') && polishCss.includes('hyphens: auto'), 'P7 Tafsir RU typography & hyphenation');
  assert.ok(/\.tafsir-tabs[\s\S]*position:\s*sticky/.test(polishCss), 'P7 Tafsir tabs are sticky');
  assert.ok(/\.tafsir-return-banner[\s\S]*min-height:\s*44px/.test(polishCss), 'P7 return banner >=44px sticky height');
  assert.ok(/\.screen\.is-entering\s*\{[^}]*animation:/.test(polishCss) && polishCss.includes('translate3d'), 'P8 GPU entrance animation uses .screen.is-entering and translate3d');
  assert.equal(/\.screen\.active\s*\{[^}]*animation:/.test(layoutCss), false, 'layout.css keeps .screen.active animation-free');
});

test('TZ-6 P7 Tafsir & P5 Dashboard: scales, linkification, lang=ru, single CTA, tr-scroll', () => {
  const { sandbox, getEl } = createDomSandbox();
  getEl('modal-content');
  getEl('modal-bg');
  getEl('modal-sheet');
  getEl('dash-continue-block');
  getEl('dash-continue-title');
  getEl('dash-continue-sub');
  getEl('dash-hero-greet');
  getEl('dash-hero-hijri');
  getEl('dash-hero-date');
  getEl('dash-spiritual');
  getEl('dash-quote');
  getEl('dash-today-num');
  getEl('dash-streak');
  getEl('dash-goal-bar');
  getEl('dash-goal-fill');

  sandbox.esc = (s: any) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  sandbox.escAttr = (s: any) => String(s ?? '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  sandbox.escNl = (s: any) => sandbox.esc(s).replace(/\n/g, '<br>');
  sandbox.QURAN = [
    { id: 'q1', type: 'surah', number: 1, title: 'Аль-Фатиха', subtitle: 'Открывающая', arabic: 'بِسْمِ', translation: 'Во имя', ayahs: [{ num: '1', ar: 'بِسْمِ', tr: 'Bismi', trn: 'Во имя' }] },
    { id: 'q96', type: 'surah', number: 96, title: 'Аль-Аляк', subtitle: 'Сгусток', arabic: 'ٱقْرَأْ\nخَلَقَ', transcription: 'Икра\nХалака', translation: 'Читай\nСотворил', ayahs: [{ num: '1', ar: 'ٱقْرَأْ', tr: 'Икра', trn: 'Читай' }] },
  ];
  sandbox.DEFAULT_QURAN = sandbox.QURAN;
  sandbox.BISMILLAH = { arabic: 'بِسْمِ اللَّهِ', transcription: 'БисмиЛлях', translation: 'Во имя Аллаха' };
  sandbox.DUA = [];
  sandbox.HADITH = [];
  sandbox.state = {
    settings: { lastRead: { type: 'quran', id: 'q1' }, tafsirLang: 'ru', dailyGoal: 100 },
    history: {},
    items: [],
    quran: sandbox.QURAN,
    hadiths: [],
    duas: [],
    tasbihs: [],
  };
  sandbox.getQuranById = (id: string) => sandbox.QURAN.find((x: any) => x.id === id) || null;
  sandbox.getDuaById = () => null;
  sandbox.getHadithById = () => null;
  sandbox.getTafsirForAyah = () => ({
    key: '1:1',
    surah: 1,
    ayah: 1,
    verseAr: 'بِسْمِ اللَّهِ',
    tafsir_text: 'Толкование с ссылкой на 2:255.',
    status: 'verified',
    source: { scholar_id: 'ibn_kathir', book: 'Тафсир аль-Куран аль-Азим' },
    secondary_arabic_ibn_kathir: { scholar: 'Ибн Касир', book: 'تفسير القرآن العظيم', text: 'تفسير ابن كثير' },
  });
  sandbox.getTafsirEntry = sandbox.getTafsirForAyah;
  sandbox.todayKey = () => '2026-12-12';
  sandbox.formatHijri = () => '1448 г. х.';
  sandbox.formatRuDate = () => '12 декабря 2026';

  loadScript('js/components/tafsir.js', sandbox);
  loadScript('js/components/dashboard.js', sandbox);

  const scales = vm.runInContext('Array.from(_TAFSIR_READER_SCALES)', sandbox);
  assert.deepEqual(scales, [0.91, 1, 1.14, 1.27], 'P7 AR Tafsir reader scale steps (~20/22/25/28px)');

  const linkified = sandbox._linkifyAyahCitations('См. 2:255');
  assert.ok(linkified.includes('navigateToAyahFromTafsir(2,255'), 'Citation link uses navigateToAyahFromTafsir');
  assert.ok(linkified.includes("openQuran('q2',254)"), 'Fallback call retains openQuran compatibility string');

  const cardHtml = sandbox.getSmartTafsirHtml(sandbox.QURAN[0], 1);
  assert.ok(cardHtml.includes('data-anchor="tafsir-1-1"'), 'Tafsir card exposes data-anchor');
  assert.ok(cardHtml.includes('<div class="tafsir-ru-body" lang="ru">'), 'Tafsir RU body includes lang="ru"');

  sandbox.openTafsirReader(1, 1);
  const mc = getEl('modal-content');
  assert.equal(mc.attrs['data-tafsir-surah'], '1', 'Reader sets data-tafsir-surah');
  assert.equal(mc.attrs['data-tafsir-ayah'], '1', 'Reader sets data-tafsir-ayah');
  assert.ok(mc.innerHTML.includes('id="tr-scroll"'), 'Reader body exposes #tr-scroll container');
  assert.ok(mc.innerHTML.includes('class="tr-body" lang="ru"'), 'Reader RU body includes lang="ru"');

  sandbox._dashQuote = null;
  sandbox.renderDashboard();
  const contHtml = getEl('dash-continue-block').innerHTML;
  const quoteHtml = getEl('dash-spiritual').innerHTML;
  assert.ok(quoteHtml.includes('class="sc-kicker"'), 'Dashboard spiritual card renders kicker');
  assert.ok(contHtml.includes('class="cc-cta-btn"'), 'Dashboard continue block uses single explicit CTA pill/button');
});

test('TZ-6 N1/N5/N6 Nav-Stack: inner scroll containers, reduced motion, and tab state preservation', async () => {
  const { sandbox, getEl } = createDomSandbox();

  // Inner scroll containers & screens
  const scrDash = getEl('screen-dashboard');
  scrDash.classList.add('active');
  const scrQuran = getEl('screen-quran');
  const scrQDetail = getEl('screen-quran-detail');
  const scrLib = getEl('screen-library');
  const scrDuaDetail = getEl('screen-dua-detail');
  const scrPath = getEl('screen-path');
  const scrTasbih = getEl('screen-tasbih');

  const qList = getEl('quran-list');
  qList.scrollHeight = 1200; qList.clientHeight = 600; qList.scrollTop = 340;
  qList.scrollTo = (opts: any) => { qList.scrollTop = typeof opts === 'object' ? opts.top : opts; };

  const qDet = getEl('quran-detail-content');
  qDet.scrollHeight = 1400; qDet.clientHeight = 600; qDet.scrollTop = 210;
  qDet.scrollTo = (opts: any) => { qDet.scrollTop = typeof opts === 'object' ? opts.top : opts; };

  const libDuaList = getEl('library-dua-list');
  libDuaList.style.display = 'flex';
  libDuaList.scrollHeight = 900; libDuaList.clientHeight = 500; libDuaList.scrollTop = 180;
  libDuaList.scrollTo = (opts: any) => { libDuaList.scrollTop = typeof opts === 'object' ? opts.top : opts; };

  const trScroll = getEl('tr-scroll');
  trScroll.scrollHeight = 1000; trScroll.clientHeight = 500; trScroll.scrollTop = 415;
  trScroll.scrollTo = (opts: any) => { trScroll.scrollTop = typeof opts === 'object' ? opts.top : opts; };

  const screens = [scrDash, scrQuran, scrQDetail, scrLib, scrDuaDetail, scrPath, scrTasbih];
  sandbox.document.readyState = 'loading';
  sandbox.document.querySelector = (sel: string) => {
    if (sel === '.screen.active') return screens.find((s) => s.classList.contains('active')) || null;
    return null;
  };
  sandbox.document.querySelectorAll = (sel: string) => {
    if (sel === '.screen') return screens;
    return [];
  };
  sandbox.document.startViewTransition = () => { throw new Error('Should not run ViewTransition when reduced motion enabled'); };
  sandbox.window.matchMedia = () => ({ matches: true });
  sandbox.window.scrollY = 0;
  sandbox.window.scrollTo = () => {};
  sandbox.requestAnimationFrame = (cb: () => void) => cb();

  loadScript('js/core/nav-stack.js', sandbox);

  const qHost = sandbox.IqraNavStack.resolveScreenScrollContainer('screen-quran');
  assert.equal(qHost.id, 'quran-list', 'Resolves #quran-list as inner scroll host for screen-quran');

  const libHost = sandbox.IqraNavStack.resolveScreenScrollContainer('screen-library');
  assert.equal(libHost.id, 'library-dua-list', 'Resolves visible library inner scroll list');

  const modalBg = getEl('modal-bg');
  modalBg.classList.add('active');
  const modalSnap = sandbox.IqraNavStack.captureDomSnapshot({ screenId: 'screen-quran-detail', modalOpen: true });
  assert.equal(modalSnap.scrollTop, 415, 'Captures #tr-scroll scrollTop while tafsir modal is active');
  trScroll.scrollTop = 0;
  sandbox.IqraNavStack.restoreDomPosition(modalSnap);
  assert.equal(trScroll.scrollTop, 415, 'Restores #tr-scroll scrollTop precisely');
  modalBg.classList.remove('active');

  // Test app.js reduced-motion guard + tab state restoration
  sandbox.state = {
    settings: { dailyGoal: 100, vibrate: false, wakeLock: false, lastScreen: 'screen-dashboard' },
    history: {},
    items: [],
  };
  sandbox.save = () => {};
  sandbox.trackEvent = () => {};
  sandbox.renderDashboard = () => {};
  sandbox.renderQuranList = () => {};
  sandbox.renderDuaList = () => {};
  sandbox.renderHadithList = () => {};
  sandbox.renderPath = () => {};
  sandbox.renderTasbih = () => {};
  sandbox.renderProgress = () => {};
  sandbox.setQuranFilter = (f: string) => { sandbox.quranFilter = f; };
  loadScript('js/app.js', sandbox);
  vm.runInContext(
    `openQuran = function(id, _a, _k, opts) { activeQuranId = id; showScreen('screen-quran-detail', opts); };`,
    sandbox
  );

  let called = false;
  sandbox.iqraRunTransition(() => { called = true; }, { useViewTransition: true });
  assert.equal(called, true, 'iqraRunTransition falls back synchronously under prefers-reduced-motion');

  // Switch to quran tab, scroll list, open surah, switch to path tab, switch back to quran tab
  await sandbox.switchTab('quran');
  assert.equal(scrQuran.classList.contains('active'), true);
  qList.scrollTop = 340;
  sandbox._captureScreenScroll('screen-quran');
  sandbox.openQuran('q2');
  assert.equal(scrQDetail.classList.contains('active'), true);
  qDet.scrollTop = 210;

  await sandbox.switchTab('path');
  assert.equal(scrPath.classList.contains('active'), true);

  // Switch back to quran tab -> must restore screen-quran-detail at scroll 210
  await sandbox.switchTab('quran');
  assert.equal(scrQDetail.classList.contains('active'), true, 'Returning to Quran tab restores nested detail screen');
  assert.equal(qDet.scrollTop, 210, 'Returning to Quran tab restores nested detail scrollTop');

  // Re-tap active quran tab -> pops to root screen-quran and restores list scrollTop 340
  await sandbox.switchTab('quran');
  assert.equal(scrQuran.classList.contains('active'), true, 'Re-tapping active tab pops back to root screen');
  assert.equal(qList.scrollTop, 340, 'Re-tapping active tab restores root list scrollTop');
});

test('TZ-6 P9-P12: Path 3-step guide, Tasbih target sheet & vibrate toggle, modal/toast/states & CSS guards', () => {
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  const compCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/components.css'), 'utf8');
  const polishCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/polish.css'), 'utf8');

  // P11: Counter SVG ring stroke-width=6 and interactive target/vibrate meta bar
  assert.ok(indexHtml.includes('id="i-vibrate"'), 'SVG #i-vibrate symbol exists in index.html');
  assert.ok(/circle class="ring-bg"[^>]*stroke-width="6"/.test(indexHtml), 'Counter ring-bg stroke-width is 6px');
  assert.ok(/circle class="ring-fg" id="c-ring"[^>]*stroke-width="6"/.test(indexHtml), 'Counter ring-fg stroke-width is 6px');
  assert.ok(indexHtml.includes('id="c-target"') && indexHtml.includes('openCounterTargetSheet'), 'Counter target chip opens target sheet');
  assert.ok(indexHtml.includes('id="c-vibrate-btn"') && indexHtml.includes('toggleCounterVibrate'), 'Counter exposes vibration toggle button');

  // P12: Overlay CSS invariants (solid scrim without blur, 44px pill toast, 85dvh bottom sheet, 1.4s skeleton shimmer)
  assert.equal(/\.modal-bg[\s\S]*?backdrop-filter:\s*blur/i.test(compCss), false, 'modal-bg has zero backdrop-filter blur');
  assert.equal(/\.toast\b[^}]*backdrop-filter:\s*blur/i.test(compCss), false, 'toast has zero backdrop-filter blur');
  assert.ok(/\.modal-bottom-sheet[\s\S]*max-height:\s*85dvh/.test(polishCss), 'Bottom sheet caps height at 85dvh');
  assert.ok(/\.toast\s*\{[\s\S]*min-height:\s*var\(--tap-min\)/.test(compCss), 'Toast satisfies 44px min-height');
  assert.ok(polishCss.includes('iqraSkeletonShimmer') && (polishCss.includes('var(--dur-shimmer)') || polishCss.includes('1.4s')), 'Skeleton shimmer animates using duration token');
  assert.ok(compCss.includes('--fs-num') || compCss.includes('font-size: 72px'), 'Counter numeral uses 72px hero size');

  // Functional sandbox checks for P9 guide, P11 tasbih target/vibrate, and P12 helpers
  const { sandbox, getEl } = createDomSandbox();
  sandbox.DEFAULT_QURAN = [];
  sandbox.DEFAULT_DUAS = [];
  sandbox.DEFAULT_HADITHS = [];
  sandbox.DEFAULT_TASBIHS = [];
  sandbox.DEFAULT_SETTINGS = { dailyGoal: 100, vibrate: true, wakeLock: false };
  sandbox.state = {
    settings: { dailyGoal: 100, vibrate: true, wakeLock: false, seenGuides: {} },
    migrations: { onboarded: true },
    history: {},
    tasbihs: [{ id: 't1', arabic: 'سُبْحَانَ اللَّهِ', transcription: 'Субхана-Ллах', translation: 'Слава Аллаху', target: 33, current: 5, cycles: 0 }],
    quran: [], duas: [], hadiths: [],
  };
  sandbox.LIMITS = { targetMax: 99999, tasbihs: 50, textLen: 500 };
  sandbox.save = () => {};
  sandbox.showScreen = () => {};
  sandbox.todayKey = () => '2026-12-13';
  sandbox.addToHistory = () => {};
  sandbox.getById = (id: string) => sandbox.state.tasbihs.find((x: any) => x.id === id) || null;
  sandbox.requestWakeLock = () => {};
  sandbox.IqraArchitecture = {
    SCREEN_GUIDES: {
      path: {
        title: 'Как устроен раздел «Путь»',
        items: ['Шаг первый', 'Шаг второй', 'Шаг третий'],
      },
    },
  };

  sandbox.document.readyState = 'loading';
  loadScript('js/app.js', sandbox);
  loadScript('js/components/guide.js', sandbox);
  loadScript('js/components/tasbih.js', sandbox);

  // Check P9 3-step guide & intro sheet
  sandbox.renderScreenGuideSlot('path');
  const guideHtml = getEl('guide-slot-path').innerHTML;
  assert.ok(guideHtml.includes('path-intro-steps') && guideHtml.includes('pis-badge'), 'Path guide renders 3-step numbered intro');
  assert.ok(guideHtml.includes('openPathIntroSheet') && guideHtml.includes('data-click='), 'Path guide offers Подробнее bottom sheet via data-click');

  sandbox.openPathIntroSheet();
  const mc = getEl('modal-content');
  const bg = getEl('modal-bg');
  assert.equal(bg.classList.contains('is-sheet'), true, 'Path intro opens as bottom sheet');
  assert.ok(mc.innerHTML.includes('sheet-handle'), 'showModal auto-prepends .sheet-handle on sheet variant');
  assert.equal(mc.getAttribute('role'), 'dialog');
  assert.equal(mc.getAttribute('aria-modal'), 'true');
  sandbox.closeModal();
  assert.equal(bg.classList.contains('active'), false, 'closeModal closes active modal');

  // Check P11 counter target sheet, applyCounterTarget, toggleCounterVibrate
  sandbox.openCounter('t1');
  assert.equal(getEl('c-target').textContent, 'из 33');
  assert.equal(getEl('c-vibrate-btn').getAttribute('aria-pressed'), 'true');
  sandbox.toggleCounterVibrate();
  assert.equal(sandbox.state.settings.vibrate, false, 'toggleCounterVibrate toggles state.settings.vibrate');
  assert.equal(getEl('c-vibrate-btn').getAttribute('aria-pressed'), 'false');

  sandbox.openCounterTargetSheet();
  assert.ok(mc.innerHTML.includes('applyCounterTarget",99') && mc.innerHTML.includes('data-click='), 'Target sheet renders 33/99/100/1000 presets via data-click');
  sandbox.applyCounterTarget(99);
  assert.equal(sandbox.state.tasbihs[0].target, 99);
  assert.equal(getEl('c-target').textContent, 'из 99');

  // Check P12 shared state builders
  const emptyHtml = sandbox.renderEmptyStateHtml({ title: 'Пусто', subtitle: 'Описание' });
  const errHtml = sandbox.renderErrorStateHtml({ title: 'Ошибка', retryOnclick: 'foo()' });
  const skelHtml = sandbox.renderSkeletonListHtml(3);
  assert.ok(emptyHtml.includes('class="empty-state"') && emptyHtml.includes('Пусто'));
  assert.ok(errHtml.includes('class="error-state"') && errHtml.includes('Повторить'));
  assert.equal((skelHtml.match(/skeleton-card/g) || []).length, 3);
});

test('TZ-6 P13-P18: standardized 24x24 icons, UI Kit Sec 9, neutral mono tokens, split Tafsir, sidebar nav & auto theme', () => {
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  const tokensCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/tokens.css'), 'utf8');
  const polishCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/polish.css'), 'utf8');
  const actionsJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/actions.js'), 'utf8');

  // P13: All <symbol id="i-..."> sprites normalized to 24x24, stroke-width 1.75, zero emojis in UI
  const symbols = [...indexHtml.matchAll(/<symbol\s+id="(i-[^"]+)"[^>]*>/g)];
  assert.ok(symbols.length >= 40, `Expected at least 40 SVG sprites, got ${symbols.length}`);
  for (const m of symbols) {
    assert.ok(m[0].includes('viewBox="0 0 24 24"'), `Symbol ${m[1]} uses 24x24 grid`);
    assert.ok(m[0].includes('stroke-width="1.75"'), `Symbol ${m[1]} uses 1.75px stroke-width`);
  }
  const uiFiles = ['index.html', 'js/components/ui-kit.js', 'js/components/tafsir.js', 'js/components/quran.js', 'js/components/settings.js', 'js/components/share.js', 'js/app.js'];
  for (const rel of uiFiles) {
    const src = fs.readFileSync(path.join(IQRA_ROOT, rel), 'utf8');
    assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(src), false, `${rel} contains zero emojis`);
  }

  // P14: Mono theme uses strict neutral grayscale tokens (R === G === B for every hex in [data-theme="mono"])
  const monoMatch = tokensCss.match(/\[data-theme="mono"\]\s*\{([\s\S]*?)\}/);
  assert.ok(monoMatch, 'tokens.css defines [data-theme="mono"]');
  const monoHexes = [...monoMatch[1].matchAll(/#([0-9a-fA-F]{6})\b/g)].map((x) => x[1]);
  assert.ok(monoHexes.length >= 10, 'Mono block has full token overrides');
  for (const hex of monoHexes) {
    const r = hex.slice(0, 2).toLowerCase();
    const g = hex.slice(2, 4).toLowerCase();
    const b = hex.slice(4, 6).toLowerCase();
    assert.equal(r === g && g === b, true, `Mono token hex #${hex} must be strict neutral grayscale`);
  }

  // P15/P16/P17/P18 CSS invariants
  assert.ok(polishCss.includes('.uk-icons-grid') && polishCss.includes('.uk-icon-tile'), 'P13 icons grid styles present');
  assert.ok(polishCss.includes('.has-split-tafsir') && polishCss.includes('@media (min-width: 1024px)'), 'P15 split reader & 1024px desktop sidebar styles present');
  assert.ok(polishCss.includes('body.has-sidebar-nav > #nav'), 'P15 sidebar nav CSS present');
  assert.ok(polishCss.includes('iqraBookmarkPop') && polishCss.includes('.is-popping .ico'), 'P16 bookmark pop animation present');
  assert.ok(polishCss.includes('@media (forced-colors: active)') && polishCss.includes('Highlight'), 'P17 forced-colors active overrides present');
  assert.ok(polishCss.includes('content-visibility: auto'), 'P18 content-visibility optimization present');
  assert.ok(actionsJs.includes("'openQuranSplitTafsir'") && actionsJs.includes("'toggleQuranSplitTafsir'") && actionsJs.includes("'closeQuranSplitTafsir'"), 'actions.js allows split Tafsir actions');

  // Functional sandbox checks: UI Kit Sec 9 + Split Tafsir + Auto theme matchMedia + body.has-sidebar-nav + desktop shortcuts
  const { sandbox, getEl } = createDomSandbox();
  sandbox.setTimeout = () => 1;
  const qDetail = getEl('quran-detail-content');
  const qSplitShell = getEl('quran-split-shell');
  const qSplitPane = getEl('quran-split-pane');
  const qSplitBody = getEl('quran-split-pane-body');
  const scrDash = getEl('screen-dashboard');
  const scrSet = getEl('screen-settings');
  const scrUiKit = getEl('screen-ui-kit');
  const metaThemeEl = getEl('meta-theme');

  let darkSystem = true;
  let mediaChangeCb: (() => void) | null = null;
  sandbox.window.matchMedia = (q: string) => {
    if (q === '(prefers-color-scheme: dark)') {
      return {
        get matches() { return darkSystem; },
        addEventListener(_ev: string, cb: () => void) { mediaChangeCb = cb; },
      };
    }
    return { matches: false };
  };
  sandbox.document.querySelector = (sel: string) => {
    if (sel === 'meta[name=theme-color]') return metaThemeEl;
    if (sel === '.screen.active') return [scrDash, scrSet, scrUiKit].find((s) => s.classList.contains('active')) || null;
    return null;
  };
  sandbox.document.querySelectorAll = (sel: string) => {
    if (sel === '.screen') return [scrDash, scrSet, scrUiKit];
    return [];
  };
  sandbox.QURAN = [
    { id: 'q1', type: 'surah', number: 1, title: 'Аль-Фатиха', subtitle: 'Открывающая', arabic: 'بِسْمِ', translation: 'Во имя', ayahs: [{ num: '1', ar: 'بِسْمِ', tr: 'Bismi', trn: 'Во имя' }] },
  ];
  sandbox.getQuranById = (id: string) => sandbox.QURAN.find((x: any) => x.id === id) || null;
  sandbox.getTafsirForAyah = (s: number, a: number) => (s === 1 && a === 1 ? {
    key: '1:1', surah: 1, ayah: 1, tafsir_text: 'Разъяснение первого аята.', status: 'verified', source: { scholar_id: 'ibn_kathir' }
  } : null);
  sandbox.parseAyahs = (item: any) => item.ayahs || [];
  sandbox.DEFAULT_SETTINGS = { dailyGoal: 100, theme: 'auto', arSize: 1 };
  sandbox.state = { settings: { dailyGoal: 100, theme: 'auto', arSize: 1, vibrate: false, wakeLock: false }, history: {}, tasbihs: [] };
  sandbox.save = () => {};
  sandbox.saveNow = () => {};
  sandbox.renderQuranList = () => {};
  sandbox.renderTasbih = () => {};
  sandbox.renderPath = () => {};
  sandbox.renderDuaList = () => {};
  sandbox.renderHadithList = () => {};
  sandbox.renderDashboard = () => {};
  sandbox.renderProgress = () => {};
  sandbox.setTheme = (t: string) => { sandbox.state.settings.theme = t; sandbox.applyTheme(); };
  sandbox.showModal = () => {};

  sandbox.document.readyState = 'loading';
  loadScript('js/core/tafsir-refs.js', sandbox);
  loadScript('js/components/ui-kit.js', sandbox);
  loadScript('js/components/tafsir.js', sandbox);
  loadScript('js/components/settings.js', sandbox);
  loadScript('js/app.js', sandbox);

  // Check UI Kit Sec 9 icons matrix
  sandbox.openUiKit();
  const ukBodyHtml = getEl('ui-kit-body').innerHTML;
  assert.ok(ukBodyHtml.includes('9. Все иконки'), 'UI Kit includes Section 9. Все иконки');
  assert.ok(ukBodyHtml.includes('uk-icons-grid') && ukBodyHtml.includes('href="#i-vibrate"'), 'UI Kit renders full SVG sprite matrix');

  // Check split Tafsir open/toggle/close
  assert.equal(sandbox.openQuranSplitTafsir(1, 1), true, 'openQuranSplitTafsir opens valid tafsir');
  assert.equal(qSplitPane.hidden, false, 'Split pane visible when open');
  assert.equal(qSplitShell.classList.contains('has-split-tafsir'), true, 'Split shell adds .has-split-tafsir');
  assert.ok(qSplitBody.innerHTML.includes('Тафсир рядом · 1:1'), 'Split pane shows target ayah header');
  assert.equal(sandbox.closeQuranSplitTafsir(), true, 'closeQuranSplitTafsir closes pane cleanly');
  assert.equal(qSplitPane.hidden, true);
  assert.equal(qSplitShell.classList.contains('has-split-tafsir'), false);

  // Check showScreen toggles body.has-sidebar-nav cleanly
  sandbox.showScreen('screen-dashboard');
  assert.equal(sandbox.document.body.classList.contains('has-sidebar-nav'), true, 'Tab screen enables body.has-sidebar-nav');
  sandbox.showScreen('screen-settings');
  assert.equal(sandbox.document.body.classList.contains('has-sidebar-nav'), false, 'Sub-screen hides sidebar nav class');

  // Check auto theme respects matchMedia & live OS change
  sandbox.applyTheme();
  assert.equal(sandbox.document.documentElement.getAttribute('data-theme'), 'dark', 'Auto theme selects dark when OS prefers dark');
  sandbox.scheduleAutoTheme();
  darkSystem = false;
  if (mediaChangeCb) (mediaChangeCb as () => void)();
  assert.equal(sandbox.document.documentElement.getAttribute('data-theme'), 'light', 'Auto theme updates live when OS switches to light');

  // Check desktop keyboard shortcut Alt+2 switches to quran tab
  let switchedTo = '';
  sandbox.switchTab = (t: string) => { switchedTo = t; };
  sandbox._handleDesktopKeydown({ key: '2', altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, preventDefault() {} });
  assert.equal(switchedTo, 'quran', 'Alt+2 desktop shortcut switches to quran tab');
});


