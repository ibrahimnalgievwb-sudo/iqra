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
  assert.ok(bodyHtml.includes('7. Пустое состояние и Skeleton'), 'renders empty state & skeleton');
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
