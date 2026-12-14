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
    className: '',
    hidden: false,
    disabled: false,
    scrollTop: 0,
    style: {
      transform: '',
      backgroundColor: '',
      backdropFilter: '',
      webkitBackdropFilter: '',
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
    querySelector(sel: string) {
      if (sel === '.toast-action' && this.innerHTML.includes('toast-action')) {
        if (!this._actionBtn) {
          this._actionBtn = makeEl('toast-action-btn');
        }
        return this._actionBtn;
      }
      if (sel.includes('.modal-title') || sel.includes('h2')) {
        if (this.innerHTML.includes('modal-title') || this.innerHTML.includes('<h2')) {
          if (!this._titleEl) this._titleEl = makeEl('');
          return this._titleEl;
        }
      }
      if (sel.includes('.modal-sub') || sel.includes('.muted-copy')) {
        if (this.innerHTML.includes('modal-sub') || this.innerHTML.includes('muted-copy')) {
          if (!this._descEl) this._descEl = makeEl('');
          return this._descEl;
        }
      }
      return null;
    },
    querySelectorAll() { return []; },
    appendChild() {},
    addEventListener() {},
    removeEventListener() {},
    focus() { this.focused = true; },
    _actionBtn: null as any,
    _titleEl: null as any,
    _descEl: null as any,
    focused: false,
    onclick: null as any
  };
}

function createSandbox() {
  const els: Record<string, any> = {};
  const getEl = (id: string) => {
    if (!els[id]) els[id] = makeEl(id);
    return els[id];
  };
  const body = makeEl('body');
  const timers: Array<{ fn: Function; ms: number; cleared: boolean }> = [];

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
    location: { search: '', hash: '', pathname: '/', hostname: 'localhost', reload() {} },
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
    requestAnimationFrame(cb: Function) { cb(); return 1; },
    setTimeout(fn: Function, ms: number) {
      const rec = { fn, ms: ms || 0, cleared: false };
      timers.push(rec);
      return timers.length;
    },
    clearTimeout(id: number) {
      if (id > 0 && timers[id - 1]) timers[id - 1].cleared = true;
    },
    document: {
      readyState: 'loading',
      documentElement: makeEl('html'),
      body,
      activeElement: null,
      getElementById: getEl,
      querySelector() { return null; },
      querySelectorAll() { return []; },
      createElement: (tag: string) => makeEl(tag),
      addEventListener() {},
      contains() { return true; }
    },
    escapeHtml: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)),
    esc: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)),
    escAttr: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)),
    escNl: (s: any) => String(s == null ? '' : s),
    state: {
      settings: { seenGuides: {}, syncPrefs: {}, theme: 'dark', arSize: 1 },
      migrations: { onboarded: true },
      bookmarks: [],
      reminders: [],
      history: { '2026-12-14': { total: 33, byId: { t1: 33 } } },
      tasbihs: [{ id: 't1', arabic: 'سبحان الله', transcription: 'Субханаллах', target: 33 }]
    },
    LIMITS: { reminders: 20, textLen: 200, targetMax: 1000000, tasbihs: 50 },
    debounce: (fn: Function) => fn,
    scrollTo() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    MutationObserver: function () { return { observe() {}, disconnect() {} }; },
    save() {},
    saveNow() {},
    renderDashboard() {},
    renderProgress() {},
    checkReminders() {},
    getById: (id: string) => id === 't1' ? { id: 't1', transcription: 'Субханаллах' } : null,
    formatHijri: () => '24 Джумада аль-ахира 1448'
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return { sandbox, els, timers };
}

function loadScript(rel: string, sandbox: any) {
  const code = fs.readFileSync(path.join(IQRA_ROOT, rel), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: rel });
}

test('TZ-11 Part A: Help Center covers F01-F17 and all screens cleanly within word/style limits', () => {
  const { sandbox } = createSandbox();
  loadScript('js/architecture.js', sandbox);
  loadScript('js/components/help-center.js', sandbox);

  const help = sandbox.IqraHelp;
  assert.ok(help, 'IqraHelp must be exported');

  const cov = help.validateHelpCoverage();
  assert.equal(cov.ok, true, 'Help coverage failed: ' + cov.errors.join('; '));
  assert.ok(help.HELP_GLOSSARY.length >= 10, 'Glossary should define UI terms cleanly');
  assert.ok(help.WHATS_NEW_ITEMS.length <= 5 && help.WHATS_NEW_ITEMS.length >= 3, 'Whats New card must have <= 5 items');
  assert.ok(help.POPUP_CATALOG.length >= 15, 'POPUP_CATALOG must inventory app popups');

  // Verify zero emojis in Help Center copy
  const blob = JSON.stringify({ articles: help.HELP_ARTICLES, details: help.SCREEN_HELP_DETAILS, glossary: help.HELP_GLOSSARY, whatsNew: help.WHATS_NEW_ITEMS });
  assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(blob), false, 'Help Center must contain zero emojis');

  // Check screen help sheet + center rendering
  let shownHtml = '';
  let shownOpts: any = null;
  sandbox.showModal = (html: string, opts: any) => { shownHtml = html; shownOpts = opts; return true; };

  help.openScreenHelpSheet('memorize');
  assert.equal(shownOpts.variant, 'sheet');
  assert.ok(shownHtml.includes('Заучивание аятов') && shownHtml.includes('Открыть полную статью'), 'Screen help sheet must render title and link to full article');

  help.openHelpCenter({ tab: 'articles', articleId: 'tafsir-article' });
  assert.equal(shownOpts.className, 'help-center-modal');
  assert.ok(shownHtml.includes('Тафсир Ибн Касира') && shownHtml.includes('Бесплатно навсегда'), 'Full help article must render structured fields');

  // Search filtering in Glossary & Articles
  sandbox.document.getElementById('hc-modal-body').innerHTML = '';
  help.selectHelpCategory('tab:glossary');
  help.filterHelpCenter('таджвид');
  assert.ok(sandbox.document.getElementById('hc-modal-body').innerHTML.includes('Таджвид'), 'Glossary search must match term');
});

test('TZ-11 HTML & Actions: no Latin S/M/L in onboarding, ? on memorize-mode, Settings entry, and allowed actions', () => {
  const html = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  assert.equal(/>(?:S|M|L|XL)<\/button>/.test(html), false, 'Onboarding must use Russian size labels instead of S/M/L/XL');
  assert.ok(html.includes('id="settings-help-center-btn"') && html.includes('openHelpCenter'), 'Settings must include Help Center button');
  assert.ok(html.includes('toggleScreenGuide","memorize"') && html.includes('id="guide-slot-memorize"'), 'memorize-mode must have ? help button and guide slot');

  const actionsJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/actions.js'), 'utf8');
  for (const act of ['openHelpCenter', 'openScreenHelpSheet', 'openWhatsNewModal', 'skipScreenGuide', 'selectHelpCategory', 'filterHelpCenter', 'openHelpArticle', 'startOnboarding']) {
    assert.ok(actionsJs.includes(`'${act}'`), `actions.js must allowlist ${act}`);
  }

  // Zero native alert/confirm/prompt across all js/ modules
  const walkJs = (dir: string): string[] => {
    const out: string[] = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walkJs(p));
      else if (ent.name.endsWith('.js')) out.push(p);
    }
    return out;
  };
  for (const file of walkJs(path.join(IQRA_ROOT, 'js'))) {
    const src = fs.readFileSync(file, 'utf8');
    const bad = src.match(/(?:window\.|\b)(?:alert|confirm)\s*\(/g) || src.match(/(?:window\.|[^.\w])prompt\s*\(/g);
    assert.equal(bad, null, `Native dialog forbidden by TZ-11 found in ${path.relative(IQRA_ROOT, file)}: ${bad}`);
  }
});

test('TZ-11 Part B: modal scroll-lock, ARIA, queue, frequency cap, toast queue + Undo bookmark, and notification explainer', async () => {
  const { sandbox, els, timers } = createSandbox();
  // Ensure pre-req elements exist for app.js listeners
  for (const id of ['opt-autonext', 'opt-wake', 'opt-vibrate', 'opt-goal-notify', 'modal-bg', 'modal-content', 'toast']) {
    sandbox.document.getElementById(id);
  }
  loadScript('js/architecture.js', sandbox);
  loadScript('js/components/help-center.js', sandbox);
  loadScript('js/components/guide.js', sandbox);
  loadScript('js/components/reader.js', sandbox);
  loadScript('js/components/settings.js', sandbox);
  loadScript('js/app.js', sandbox);

  // 1. Modal scroll-lock + ARIA + queue + max 1 uninitiated popup
  const res1 = sandbox.showModal('<h2 class="modal-title">Первое окно</h2><p class="modal-sub">Описание</p><button>Кнопка</button>', { uninitiated: true });
  assert.equal(res1, true);
  assert.equal(sandbox.document.body.classList.contains('has-open-modal'), true, 'showModal must lock body scroll');
  assert.equal(els['modal-content'].getAttribute('role'), 'dialog');
  assert.equal(els['modal-content'].getAttribute('aria-modal'), 'true');
  assert.ok(els['modal-content'].getAttribute('aria-labelledby'), 'showModal must set aria-labelledby');
  assert.ok(els['modal-content'].getAttribute('aria-describedby'), 'showModal must set aria-describedby');

  // Second uninitiated modal in same session must be suppressed
  const resUninit = sandbox.showModal('<h2 class="modal-title">Второе авто</h2>', { uninitiated: true });
  assert.equal(resUninit, false, 'Max 1 uninitiated popup per session');

  // Queued modal waits until active closes
  const resQ = sandbox.showModal('<h2 class="modal-title">Из очереди</h2><button>Ок</button>', { queue: true });
  assert.equal(resQ, 'queued', 'Secondary modal with queue:true must wait');

  sandbox.closeModal();
  assert.equal(sandbox.document.body.classList.contains('has-open-modal'), false, 'closeModal must unlock scroll');

  // 2. openDay routes through showModal sheet
  sandbox.openDay('2026-12-14');
  assert.equal(els['modal-bg'].classList.contains('is-sheet'), true, 'openDay must render using unified sheet shell');
  assert.ok(els['modal-content'].innerHTML.includes('Субханаллах'), 'openDay must render tasbih entry');
  sandbox.closeModal({ skipQueue: true });

  // 3. Toast queue max 2 & Undo bookmark deletion
  sandbox.showMarkToast('Первый тост', 1000);
  sandbox.showMarkToast('Второй тост', 1000);
  sandbox.showMarkToast('Третий тост', 1000);
  assert.equal(els['toast'].textContent, 'Первый тост');
  // Trigger active toast timeout -> shows queued (latest replaces older pending beyond max 2)
  const activeTimers = timers.filter((t) => !t.cleared && t.ms === 1000);
  assert.ok(activeTimers.length >= 1);
  activeTimers[0].fn();
  assert.equal(els['toast'].textContent, 'Третий тост', 'Max 2 toast queue drops stale middle toast');

  // Undo bookmark deletion
  sandbox.state.bookmarks = [{ id: 'bm_1', quranId: 'q1', ayahIdx: 0, label: 'Аль-Фатиха · аят 1', ts: 100 }];
  sandbox.removeBookmark('bm_1');
  assert.equal(sandbox.state.bookmarks.length, 0, 'Bookmark removed immediately');
  assert.equal(els['toast'].classList.contains('has-action'), true, 'Toast must expose Undo action');
  assert.ok(els['toast']._actionBtn && typeof els['toast']._actionBtn.onclick === 'function', 'Undo button handler bound');
  els['toast']._actionBtn.onclick({ stopPropagation() {} });
  assert.equal(sandbox.state.bookmarks.length, 1, 'Undo restores deleted bookmark');

  // 4. Pre-permission dialog before Notification.requestPermission
  let nativePromptCalls = 0;
  let explainerShown = false;
  sandbox.Notification = {
    permission: 'default',
    requestPermission: async () => { nativePromptCalls++; return 'granted'; }
  };
  sandbox.confirmAsync = async (title: string) => {
    if (title.includes('уведомления')) explainerShown = true;
    return false;
  };
  const declined = await sandbox.requestNotificationWithExplainer();
  assert.equal(explainerShown, true, 'Must show in-app explanation before Notification.requestPermission');
  assert.equal(nativePromptCalls, 0, 'Must NOT call native requestPermission when user declines explainer');
  assert.equal(declined, 'declined');

  // When denied, never prompt again
  sandbox.Notification.permission = 'denied';
  const denied = await sandbox.requestNotificationWithExplainer();
  assert.equal(denied, 'denied');
  assert.equal(nativePromptCalls, 0);
});
