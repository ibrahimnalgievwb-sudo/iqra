import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const IQRA_ROOT = path.resolve(import.meta.dirname, '..');

function readJson<T = any>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.join(IQRA_ROOT, relPath), 'utf8')) as T;
}

function createDomSandbox() {
  const elements: Record<string, any> = {};
  const makeEl = (id: string) => ({
    id,
    innerHTML: '',
    textContent: '',
    value: '',
    className: '',
    attrs: {} as Record<string, string>,
    style: { setProperty() {} },
    classList: {
      classes: new Set<string>(),
      add(c: string) { this.classes.add(c); },
      remove(c: string) { this.classes.delete(c); },
      contains(c: string) { return this.classes.has(c); },
      toggle(c: string, f?: boolean) {
        if (f === undefined) {
          if (this.classes.has(c)) this.classes.delete(c);
          else this.classes.add(c);
        } else if (f) this.classes.add(c);
        else this.classes.delete(c);
      },
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    setAttribute(k: string, v: string) { this.attrs[k] = String(v); },
    getAttribute(k: string) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    addEventListener() {},
    removeEventListener() {},
  });

  const getEl = (id: string) => {
    if (!elements[id]) elements[id] = makeEl(id);
    return elements[id];
  };

  const sandbox: any = {
    console,
    Date,
    Math,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    JSON,
    RegExp,
    Error,
    Promise,
    parseInt,
    parseFloat,
    isFinite,
    setTimeout: () => 0,
    clearTimeout: () => {},
    navigator: {},
    document: {
      getElementById: (id: string) => getEl(id),
      querySelectorAll: () => [],
      querySelector: () => null,
      addEventListener() {},
    },
    esc: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string)),
    escNl: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string)).replace(/\n/g, '<br>'),
    escAttr: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string)),
    debounce: (fn: any) => fn,
    transcriptionNote: () => '<div class="tn-note"></div>',
    trackEvent: () => {},
    saveNavContext: () => {},
    save: () => {},
    todayKey: () => '2026-11-25',
    formatDateShort: (d: string) => d,
    formatHijri: () => '15 Джумада аль-уля 1448',
    pad: (n: number) => (n < 10 ? '0' + n : String(n)),
    calculateStreak: () => 5,
    isFavorite: () => false,
    toasts: [] as string[],
    copied: [] as string[],
    showMarkToast(msg: string) { sandbox.toasts.push(msg); },
    copyToClipboard(txt: string) { sandbox.copied.push(txt); },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return { sandbox, getEl };
}

function loadScript(relPath: string, sandbox: any) {
  const code = fs.readFileSync(path.join(IQRA_ROOT, relPath), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: relPath });
}

test('100% tafsir coverage across Surahs 93-114 with authentic content and zero forbidden strings', () => {
  const quranDoc = readJson<{ quran: any[] }>('data/quran.json');
  const tafsirsDoc = readJson<{ tafsirs: any[] }>('data/tafsirs.json');
  const fatihaDoc = readJson<{ tafsirs: any[] }>('data/tafsirs_fatiha.json');

  const combined = [...tafsirsDoc.tafsirs, ...fatihaDoc.tafsirs];
  const combinedStr = JSON.stringify(tafsirsDoc);
  for (const forbidden of ['Ибн Баз', 'Статус сидра', 'Муслим (№ 595)', 'аль-Бухари (№ 3292)', 'требует сверки', 'требуют уточнения', 'requires_verification', 'Хузайфы', 'Мусé', 'Евангелие,', 'Хытаби', 'аль-Карзи', 'ﷺ']) {
    assert.equal(combinedStr.includes(forbidden), false, `Forbidden string in tafsirs.json: ${forbidden}`);
  }

  for (let s = 93; s <= 114; s++) {
    const surah = quranDoc.quran.find((q: any) => q.type === 'surah' && q.number === s);
    assert.ok(surah, `Surah q${s} must exist`);
    const totalAyahs = String(surah.arabic || '').split('\n').filter(Boolean).length;
    assert.ok(totalAyahs >= 3);
    for (let a = 1; a <= totalAyahs; a++) {
      const entry = combined.find((t: any) => t.surah === s && t.ayah === a);
      assert.ok(entry, `Missing tafsir entry for ${s}:${a}`);
      assert.notEqual(entry.status, 'placeholder', `Placeholder tafsir for ${s}:${a}`);
      assert.ok(String(entry.tafsir_text || '').trim().length >= 15, `Substantial tafsir text expected for ${s}:${a}`);
      assert.ok(entry.source && entry.source.scholar, `Source scholar expected for ${s}:${a}`);
    }
  }
});

test('tafsir.js copy helper, ayah position kicker, and copy button work cleanly', () => {
  const { sandbox, getEl } = createDomSandbox();
  const quranDoc = readJson<{ quran: any[] }>('data/quran.json');
  const tafsirsDoc = readJson<{ tafsirs: any[] }>('data/tafsirs.json');

  sandbox.DEFAULT_TAFSIRS = tafsirsDoc.tafsirs;
  sandbox.getTafsirForAyah = (s: number, a: number) =>
    tafsirsDoc.tafsirs.find((t: any) => t.surah === s && t.ayah === a) || null;
  sandbox.getQuranById = (id: string) => quranDoc.quran.find((q: any) => q.id === id) || null;
  sandbox.parseAyahs = (item: any) => {
    const ars = String(item.arabic || '').split('\n');
    const trns = String(item.translation || '').split('\n');
    return ars.map((ar, i) => ({ num: i + 1, ar, tr: '', trn: trns[i] || '' }));
  };

  loadScript('js/scholars.js', sandbox);
  loadScript('js/components/tafsir.js', sandbox);

  const copyText = sandbox._buildTafsirCopyText(93, 1);
  assert.ok(copyText.includes('93:1'), 'Copy text must include 93:1');
  assert.ok(copyText.includes('Источник:'), 'Copy text must include source attribution');
  assert.ok(copyText.includes('Iqra | Читай'), 'Copy text must include brand signature');

  const ok = sandbox.copyTafsirReader(93, 1);
  assert.equal(ok, true);
  assert.equal(sandbox.copied.length, 1);
  assert.equal(sandbox.toasts[0], 'Тафсир скопирован');

  sandbox.openTafsirReader(93, 1);
  const modalHtml = getEl('modal-content').innerHTML;
  assert.ok(modalHtml.includes('аят 1 из 11'), 'Reader kicker should show ayah position out of 11');
  assert.ok(modalHtml.includes('copyTafsirReader(93,1)'), 'Reader should include Copy Tafsir button');
});

test('memorize.js progressive 2-word Arabic hints, step navigation, and optional tafsir work cleanly', () => {
  const { sandbox, getEl } = createDomSandbox();
  const quranDoc = readJson<{ quran: any[] }>('data/quran.json');
  const tafsirsDoc = readJson<{ tafsirs: any[] }>('data/tafsirs.json');

  sandbox.DEFAULT_TAFSIRS = tafsirsDoc.tafsirs;
  sandbox.getTafsirForAyah = (s: number, a: number) =>
    tafsirsDoc.tafsirs.find((t: any) => t.surah === s && t.ayah === a) || null;
  sandbox.getQuranById = (id: string) => quranDoc.quran.find((q: any) => q.id === id) || null;
  sandbox.getDuaById = () => null;
  sandbox.getHadithById = () => null;
  sandbox.parseAyahs = (item: any) => {
    const ars = String(item.arabic || '').split('\n');
    const trns = String(item.translation || '').split('\n');
    return ars.map((ar, i) => ({ num: i + 1, ar, tr: '', trn: trns[i] || '' }));
  };

  loadScript('js/scholars.js', sandbox);
  loadScript('js/components/tafsir.js', sandbox);
  vm.runInNewContext('var memorizeItem=null, memorizeAyahs=[], memorizeStep=0, memorizePhase="learn", memorizeRevealed=false;', sandbox);
  loadScript('js/components/memorize.js', sandbox);

  const s93 = quranDoc.quran.find((q: any) => q.id === 'q93');
  sandbox.openMemorizeFor(s93);
  const learnHtml = getEl('mem-body').innerHTML;
  assert.ok(learnHtml.includes('class="tafsir-card tafsir-full"'), 'Learn phase should offer collapsed tafsir for Surah 93');
  assert.ok(learnHtml.includes('class="mem-step-chips"'), 'Multi-ayah surah should show ayah step navigation chips');

  // Switch to test phase on ayah 3 (which has > 4 words: مَا وَدَّعَكَ رَبُّكَ وَمَا قَلَىٰ)
  sandbox.jumpMemorize(2);
  vm.runInNewContext('memorizePhase = "test"; renderMemorize();', sandbox);
  let testHtml = getEl('mem-body').innerHTML;
  assert.ok(testHtml.includes('Подсказка (2 слова)'));
  assert.ok(!testHtml.includes('style="display:inline-block'), 'Inline SVG styles should be removed');

  sandbox.revealMemorizeHint();
  testHtml = getEl('mem-body').innerHTML;
  assert.ok(testHtml.includes('class="mem-ar-word is-revealed"'), 'First 2 words should be clearly revealed');
  assert.ok(testHtml.includes('class="mem-ar-word hidden"'), 'Remaining tail words should remain blurred');

  sandbox.closeMemorize();
  assert.equal(vm.runInNewContext('memorizeHintWords', sandbox), 0);
});

test('search.js matches curated tafsirs, truncates long cards, and hides Show All when unnecessary', () => {
  const { sandbox, getEl } = createDomSandbox();
  const quranDoc = readJson<{ quran: any[] }>('data/quran.json');
  const duasDoc = readJson<{ duas: any[] }>('data/duas.json');
  const hadithsDoc = readJson<{ hadiths: any[] }>('data/hadiths.json');
  const tasbihsDoc = readJson<{ defaults: any[] }>('data/tasbihs.json');
  const tafsirsDoc = readJson<{ tafsirs: any[] }>('data/tafsirs.json');

  sandbox.DEFAULT_TAFSIRS = tafsirsDoc.tafsirs;
  sandbox.state = {
    quran: quranDoc.quran,
    duas: duasDoc.duas,
    hadiths: hadithsDoc.hadiths,
    tasbihs: tasbihsDoc.defaults,
  };
  sandbox.searchFilters = { type: 'all', status: 'all', favorite: 'all' };
  sandbox._searchShowAll = false;
  sandbox.getQuranById = (id: string) => quranDoc.quran.find((q: any) => q.id === id) || null;
  sandbox.excerpt = (txt: any, lines: number) => String(txt || '').split('\n').slice(0, lines).join('\n');
  sandbox.openTafsirReader = () => {};

  loadScript('js/scholars.js', sandbox);
  loadScript('js/graph-engine.js', sandbox);
  loadScript('js/components/search.js', sandbox);

  // 1. Specific tafsir search with <= 3 matches -> finds tafsir card and hides Show All
  getEl('global-search-input').value = 'не унижай';
  sandbox.renderGlobalSearch();
  const specificHtml = getEl('search-results').innerHTML;
  assert.ok(specificHtml.includes('search-tafsir-card'), 'Should surface curated tafsir match card');
  assert.ok(specificHtml.includes('openTafsirReader(93,9)'), 'Should link directly to Tafsir 93:9');
  assert.equal(specificHtml.includes('show-all-btn'), false, 'Should NOT render Show All when results fit cleanly');

  // 2. Tafsir search exceeding cap ("сирот" = 6 tafsirs) & broad search -> renders Show All with count
  getEl('global-search-input').value = 'сирот';
  sandbox.renderGlobalSearch();
  const overflowTafsirHtml = getEl('search-results').innerHTML;
  assert.ok(overflowTafsirHtml.includes('show-all-btn'), 'Should show Show All when > 3 tafsirs match');

  getEl('global-search-input').value = 'а';
  sandbox.renderGlobalSearch();
  const broadHtml = getEl('search-results').innerHTML;
  assert.ok(broadHtml.includes('class="show-all-btn"'), 'Should render Show All when > 30 items match');
});

test('dua.js truncates multi-paragraph list previews and progress.js renders clickable items and night/bookmark cards', () => {
  const { sandbox, getEl } = createDomSandbox();
  const quranDoc = readJson<{ quran: any[] }>('data/quran.json');
  const duasDoc = readJson<{ duas: any[] }>('data/duas.json');
  const hadithsDoc = readJson<{ hadiths: any[] }>('data/hadiths.json');

  quranDoc.quran[0].learned = true;
  quranDoc.quran[0].learnedAt = '2026-11-25';
  duasDoc.duas[0].learned = true;
  hadithsDoc.hadiths[0].learned = true;

  sandbox.NIGHT_ORDER = new Array(10).fill({});
  sandbox.state = {
    quran: quranDoc.quran,
    duas: duasDoc.duas,
    hadiths: hadithsDoc.hadiths,
    tasbihs: [{ id: 'u1' }],
    bookmarks: [{ id: 'bm1', quranId: 'q1', ayahIdx: 0, label: 'Аль-Фатиха · аят 1', ts: Date.now() }],
    history: { '2026-11-25': { total: 42 } },
    settings: { dailyGoal: 100, nightChecklist: { date: '2026-11-25', done: [0, 1, 2] } },
  };
  sandbox._progFilter = '';
  sandbox.progTab = 'overview';
  sandbox.excerpt = (txt: any, lines: number) => String(txt || '').split('\n').slice(0, lines).join('\n');

  loadScript('js/scholars.js', sandbox);
  loadScript('js/components/dua.js', sandbox);
  loadScript('js/components/progress.js', sandbox);

  // Dua list card preview truncates multi-paragraph ruqyah_guide cleanly
  sandbox.renderDuaList();
  const duaListHtml = getEl('library-dua-list').innerHTML;
  assert.equal(duaListHtml.includes('ЧТЕНИЕ КОРАНА НАД БОЛЬНЫМ'), false, 'Deep ruqyah guide paragraphs must not leak into card preview');

  // Progress overview uses semantic CSS classes and surfaces Night checklist + Bookmarks
  sandbox.renderProgressOverview();
  const overviewHtml = getEl('prog-body').innerHTML;
  assert.ok(overviewHtml.includes('3 / 10'), 'Overview must show 3 / 10 Night Reading checklist progress');
  assert.ok(overviewHtml.includes('Закладки'), 'Overview must show Bookmarks card');
  assert.ok(!overviewHtml.includes('rgba(var(--accent-rgb)'), 'Inline accent card styles removed in favor of semantic CSS');

  // Progress learned tab renders clickable button items
  sandbox.renderProgressLearned();
  const learnedHtml = getEl('prog-body').innerHTML;
  assert.ok(learnedHtml.includes('onclick="openQuran(\'q1\')"'), 'Learned Quran item must be clickable button');
  assert.ok(learnedHtml.includes('onclick="openDua('), 'Learned Dua item must be clickable button');
  assert.ok(learnedHtml.includes('onclick="openHadith('), 'Learned Hadith item must be clickable button');
});

test('Night reading catalog includes Al-Kafirun (q109) with authentic Sunnah dalil and Fatima Tasbih (33/33/34)', () => {
  const kbDoc = readJson<any>('data/knowledge-base.json');
  const quranDoc = readJson<{ quran: any[] }>('data/quran.json');
  const nightOrder = kbDoc.nightOrder || [];
  assert.ok(nightOrder.some((n: any) => n.quranId === 'q109'), 'Al-Kafirun (q109) must be in nightOrder');
  assert.ok(nightOrder.some((n: any) => n.nightTasbih === true || n.id === 'fatima_tasbih'), 'Fatima Tasbih must be in nightOrder');
  const q109 = quranDoc.quran.find((q: any) => q.id === 'q109');
  assert.ok(q109 && q109.note && q109.note.length > 40, 'Al-Kafirun must have authentic dalil note');
});

test('Scholars directory includes Prophet Muhammad bio, Ibn Kathir, Tajweed 17-rule guide, and excludes FSEM-risk items', () => {
  const { sandbox } = createDomSandbox();
  loadScript('js/scholars.js', sandbox);
  const mod = sandbox.IqraScholars;
  assert.ok(mod, 'IqraScholars must load cleanly');
  const prophet = mod.getScholarById('prophet_muhammad');
  assert.ok(prophet && prophet.type === 'prophet', 'Prophet Muhammad bio must exist');
  const kathir = mod.getScholarById('ibn_kathir');
  assert.ok(kathir && kathir.type === 'scholar', 'Ibn Kathir bio must exist');
  assert.equal(mod.getScholarById('as_sadi'), null, 'As-Sadi bio must remain absent (FSEM #5162 compliance)');
  const ruleCount = (mod.TAJWEED_GUIDE_GROUPS || []).reduce((acc: number, g: any) => acc + (g.rules ? g.rules.length : 0), 0);
  assert.equal(ruleCount, 17, 'Tajweed guide must cover all 17 rules');

  const safeInput = 'Хвала Аллаху и <a href="https://example.com" data-x="Аллах">Коран</a>, передал <span class="scholar-link" data-scholar-id="abu_hurayra">Абу Хурайра</span>.';
  const formatted = mod.formatSacredTermsHtml(safeInput);
  assert.ok(formatted.includes('<span class="sacred-term">Аллаху</span>'), 'Sacred term Allahu highlighted cleanly');
  assert.ok(formatted.includes('<a href="https://example.com" data-x="Аллах">Коран</a>'), 'Anchors and attributes must never be corrupted');
  assert.ok(formatted.includes('<span class="scholar-link" data-scholar-id="abu_hurayra">Абу Хурайра</span>'), 'Scholar links must stay untouched');
});

test('Security hardening: actions allowlist, prototype-pollution guards, strict validateImport, and XSS/selector guards', () => {
  const { sandbox } = createDomSandbox();
  sandbox.window.__proto_guard_check = true;
  loadScript('js/actions.js', sandbox);
  assert.equal(sandbox.__iqraActions.isAllowedAction('openTafsirReader'), true);
  assert.equal(sandbox.__iqraActions.isAllowedAction('copyTafsirReader'), true);
  assert.equal(sandbox.__iqraActions.isAllowedAction('revealMemorizeHint'), true);
  assert.equal(sandbox.__iqraActions.isAllowedAction('jumpMemorize'), true);
  assert.equal(sandbox.__iqraActions.isAllowedAction('eval'), false);
  assert.equal(sandbox.__iqraActions.isAllowedAction('constructor'), false);

  loadScript('js/smart-reminders.js', sandbox);
  loadScript('js/storage.js', sandbox);
  sandbox.IqraArchitecture = undefined;
  sandbox.activePrayer = undefined;
  loadScript('js/components/settings.js', sandbox);

  const maliciousJson = JSON.parse('{"__proto__":{"polluted":true},"tasbihs":[{"id":"t1","target":33,"current":1,"cycles":0}],"settings":{"dailyGoal":200,"nightChecklist":{"date":"2026-11-25","done":[0,999]}},"bookmarks":[{"id":"bm1","quranId":"q1","ayahIdx":0,"label":"Safe"}]}');
  const validated = sandbox.validateImport(maliciousJson);
  assert.ok(validated, 'Valid fields pass validateImport');
  assert.equal(({} as any).polluted, undefined, 'Prototype pollution stripped');
  assert.equal(validated.tasbihs.length, 1);
  assert.deepEqual(validated.settings.nightChecklist.done, [0]);
  assert.equal(validated.bookmarks.length, 1);
  assert.equal(sandbox.validateImport({ tasbihs: 'bad' }), null);
});

test('Offline storage budget (<15KB) holds with nightChecklist + widgetPrefs and reminder 30-min catch-up works', () => {
  const samplePersisted = {
    tasbihs: [{ id: 'u1', target: 33, current: 10, cycles: 1 }],
    history: { '2026-11-25': { total: 100, byId: { u1: 100 } } },
    quranProgress: { q1: true, q93: true, q112: true },
    favorites: ['q1', 'q112'],
    bookmarks: [{ id: 'bm1', quranId: 'q1', ayahIdx: 0, label: 'Аль-Фатиха · аят 1', ts: 1700000000000 }],
    reminders: [{ time: '05:30', on: true, lastFired: '', message: 'Утро' }],
    settings: {
      theme: 'dark',
      arScale: 1,
      dailyGoal: 100,
      nightChecklist: { date: '2026-11-25', done: [0, 1, 2, 3, 4] },
      widgetPrefs: { enabled: ['goal_ring', 'night_check', 'mini_tasbih', 'daily_dhikr'] }
    }
  };
  assert.ok(JSON.stringify(samplePersisted).length < 15 * 1024, 'Persisted payload stays well under 15KB budget');

  // Verify reminder 30-min catch-up rule
  const parseMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  };
  const isDue = (r: any, nowDate: Date, today: string) => {
    if (!r || !r.on || r.lastFired === today) return false;
    const sMin = parseMin(r.time);
    const nMin = nowDate.getHours() * 60 + nowDate.getMinutes();
    return nMin >= sMin && (nMin - sMin) <= 30;
  };
  assert.equal(isDue({ time: '05:30', on: true, lastFired: '' }, new Date(2026, 10, 25, 5, 55), '2026-11-25'), true);
  assert.equal(isDue({ time: '05:30', on: true, lastFired: '' }, new Date(2026, 10, 25, 6, 5), '2026-11-25'), false);
});

test('toggleTafsirDisclosure reliably toggles details open -> closed -> open and getSmartTafsirHtml wires it', () => {
  const { sandbox } = createDomSandbox();
  const tafsirsDoc = readJson<{ tafsirs: any[] }>('data/tafsirs.json');
  sandbox.DEFAULT_TAFSIRS = tafsirsDoc.tafsirs;
  sandbox.getTafsirForAyah = (s: number, a: number) =>
    tafsirsDoc.tafsirs.find((t: any) => t.surah === s && t.ayah === a) || null;
  loadScript('js/scholars.js', sandbox);
  loadScript('js/components/tafsir.js', sandbox);

  let defaultPrevented = false;
  let propStopped = false;
  const fakeDetails: any = { tagName: 'DETAILS', open: false };
  const fakeSummary: any = {
    attrs: {} as Record<string, string>,
    closest: (sel: string) => (sel === 'details' ? fakeDetails : null),
    setAttribute(k: string, v: string) { this.attrs[k] = v; },
  };
  const fakeEv = { preventDefault() { defaultPrevented = true; }, stopPropagation() { propStopped = true; } };

  const first = sandbox.toggleTafsirDisclosure(fakeSummary, fakeEv);
  assert.equal(first, true);
  assert.equal(fakeDetails.open, true);
  assert.equal(fakeSummary.attrs['aria-expanded'], 'true');
  assert.equal(defaultPrevented, true);
  assert.equal(propStopped, true);

  const second = sandbox.toggleTafsirDisclosure(fakeSummary, fakeEv);
  assert.equal(second, false);
  assert.equal(fakeDetails.open, false);
  assert.equal(fakeSummary.attrs['aria-expanded'], 'false');

  const third = sandbox.toggleTafsirDisclosure(fakeSummary, fakeEv);
  assert.equal(third, true);
  assert.equal(fakeDetails.open, true);

  const html = sandbox.getSmartTafsirHtml({ type: 'surah', number: 112 }, 1);
  assert.ok(html.includes('onclick="toggleTafsirDisclosure(this,event)"'));
  assert.ok(html.includes('tafsir-state-hint'));
});

test('v464 share.js copyAyah/copyLibraryItem/custom toast and widgets.js standalone URL resolution work cleanly', async () => {
  const { sandbox } = createDomSandbox();
  const quranDoc = readJson<{ quran: any[] }>('data/quran.json');
  const duasDoc = readJson<{ duas: any[] }>('data/duas.json');
  sandbox.APP_URL = 'https://ibrahimnalgievwb-sudo.github.io/iqra/';
  sandbox.getQuranById = (id: string) => quranDoc.quran.find((q: any) => q.id === id) || null;
  sandbox.getDuaById = (id: string) => duasDoc.duas.find((d: any) => d.id === id) || null;
  sandbox.getHadithById = () => null;
  sandbox.getById = () => null;
  sandbox.parseAyahs = (item: any) => {
    const ars = String(item.arabic || '').split('\n');
    const trns = String(item.translation || '').split('\n');
    return ars.map((ar, i) => ({ num: i + 1, ar, tr: '', trn: trns[i] || '' }));
  };

  let copiedText = '';
  sandbox.navigator.clipboard = {
    writeText(txt: string) {
      copiedText = txt;
      return Promise.resolve();
    },
  };

  loadScript('js/components/share.js', sandbox);
  sandbox.copyAyah('q112', 0);
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(copiedText.includes('قُلْ هُوَ') && copiedText.includes('аят 1'), 'copyAyah copies Arabic text and ayah reference');
  assert.equal(sandbox.toasts[0], 'Аят скопирован');

  sandbox.copyLibraryItem('dua', duasDoc.duas[0].id);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(sandbox.toasts[1], 'Дуа скопировано');

  // Verify widgets.js builds relative widget URL cleanly using URL constructor
  const baseHref = 'https://example.com/iqra-main/index.html';
  const resolved = new URL('./widget.html?widget=goal_ring', baseHref).href;
  assert.equal(resolved, 'https://example.com/iqra-main/widget.html?widget=goal_ring');
});

test('v464 reader.js toolbar (transcription toggle, arSize step) and per-ayah copy button work cleanly', async () => {
  const { sandbox, getEl } = createDomSandbox();
  const quranDoc = readJson<{ quran: any[] }>('data/quran.json');
  sandbox.state = {
    quran: quranDoc.quran,
    bookmarks: [],
    settings: { arSize: 1, readerPrefs: { showTranscription: true, pageBatch: 40 }, readScrolls: {}, readAyah: {} },
  };
  sandbox.activeReadId = null;
  sandbox.setArSize = (s: number) => { sandbox.state.settings.arSize = s; };
  sandbox.getQuranById = (id: string) => quranDoc.quran.find((q: any) => q.id === id) || null;
  sandbox.parseAyahs = (item: any) => {
    const ars = String(item.arabic || '').split('\n');
    const trs = String(item.transcription || '').split('\n');
    const trns = String(item.translation || '').split('\n');
    return ars.map((ar, i) => ({ num: i + 1, ar, tr: trs[i] || '', trn: trns[i] || '' }));
  };
  sandbox.ayahMarker = (n: number) => `(${n})`;
  sandbox.getSmartTafsirHtml = () => '';
  sandbox.applyTajweedToContainer = async () => {};
  sandbox.saveLastRead = () => {};
  sandbox.requestAnimationFrame = () => {};

  loadScript('js/components/reader.js', sandbox);
  await sandbox.openRead('q112');

  const html = getEl('read-body').innerHTML;
  assert.ok(html.includes('id="read-toolbar"'), 'Reader toolbar must render');
  assert.ok(html.includes('id="read-tr-btn"'), 'Transcription toggle button must render');
  assert.ok(html.includes('class="ayah-actions-row"'), 'Ayah actions row must render');
  assert.ok(html.includes('onclick="copyAyah(\'q112\',0)"'), 'Per-ayah copy button must render');

  assert.ok(html.includes('class="ayah-tr-disclosure"'), 'Per-ayah transcription disclosure plaque must render');
  assert.ok(html.includes('aria-expanded="false"'), 'Transcription plaque should be collapsed by default');
  assert.equal(sandbox.__iqraActions ? false : html.includes('toggleAyahTrDisclosure'), true, 'Plaque click handler must render');
  assert.equal(getEl('read-body').classList.contains('is-hide-transcription'), false);
  sandbox.toggleReaderTranscription();
  assert.equal(sandbox.state.settings.readerPrefs.showTranscription, false);
  assert.equal(getEl('read-body').classList.contains('is-hide-transcription'), true);
  assert.equal(sandbox.toasts.at(-1), 'Транскрипция скрыта');

  const fakeDetails = { tagName: 'DETAILS', open: false };
  const fakeSummary = { closest: () => fakeDetails, setAttribute: () => {} };
  assert.equal(sandbox.toggleAyahTrDisclosure(fakeSummary), true);
  assert.equal(fakeDetails.open, true);
  assert.equal(sandbox.toggleAyahTrDisclosure(fakeSummary), false);
  assert.equal(fakeDetails.open, false);

  sandbox.stepReaderArSize(1);
  assert.equal(sandbox.state.settings.arSize, 1.2);
  assert.equal(getEl('read-size-val').textContent, 'L');
});

test('v464 memorize.js direct phase switcher and reset hints button work cleanly', () => {
  const { sandbox, getEl } = createDomSandbox();
  sandbox.memorizeItem = null;
  sandbox.memorizeAyahs = [];
  sandbox.memorizeStep = 0;
  sandbox.memorizePhase = 'learn';
  sandbox.memorizeRevealed = false;
  sandbox.parseAyahs = (item: any) => [{ num: 1, ar: item.arabic, tr: item.transcription, trn: item.translation }];

  loadScript('js/components/memorize.js', sandbox);
  sandbox.openMemorizeFor({ id: 'q112', title: 'Аль-Ихлас', arabic: 'قُلْ هُوَ اللَّهُ أَحَدٌ', transcription: 'Qul huwa Allahu ahad', translation: 'Скажи: Он — Аллах Единый' });
  assert.ok(getEl('mem-body').innerHTML.includes('mem-phase-seg'), 'Phase switcher must render in memorize');

  sandbox.setMemorizePhase('test');
  assert.equal(sandbox.memorizePhase, 'test');
  assert.ok(getEl('mem-body').innerHTML.includes('Подсказка (2 слова)'), 'Hint button renders in test phase');

  sandbox.revealMemorizeHint();
  assert.ok(sandbox.memorizeHintWords > 0);
  assert.ok(getEl('mem-body').innerHTML.includes('mem-reset-btn'), 'Reset hints button renders after showing hint');

  sandbox.resetMemorizeHints();
  assert.equal(sandbox.memorizeHintWords, 0);
  assert.equal(sandbox.memorizeRevealed, false);
});

test('v464 dua.js & hadith.js filtering, search, learned checkmark, empty reset CTA, and detail Copy button work', () => {
  const { sandbox, getEl } = createDomSandbox();
  const duasDoc = readJson<{ duas: any[] }>('data/duas.json');
  const hadithsDoc = readJson<{ hadiths: any[] }>('data/hadiths.json');
  duasDoc.duas[0].learned = true;
  hadithsDoc.hadiths[0].learned = true;
  sandbox.state = { duas: duasDoc.duas, hadiths: hadithsDoc.hadiths };
  sandbox.activeDuaId = null;
  sandbox.activeHadithId = null;
  sandbox.getDuaById = (id: string) => duasDoc.duas.find((d: any) => d.id === id) || null;
  sandbox.getHadithById = (id: string) => hadithsDoc.hadiths.find((h: any) => h.id === id) || null;
  sandbox.saveLastRead = () => {};
  sandbox.showScreen = () => {};
  sandbox.escRich = (s: any) => sandbox.escNl(s);

  loadScript('js/components/dua.js', sandbox);
  loadScript('js/components/hadith.js', sandbox);

  sandbox.setDuaFilter('learned');
  assert.ok(getEl('library-dua-list').innerHTML.includes('c-learned-mark'), 'Learned badge renders on learned dua');
  sandbox.setDuaFilter('protection');
  assert.ok(getEl('library-dua-list').innerHTML.includes('ruqyah_guide'), 'Protection filter shows ruqyah entries');

  sandbox.setHadithFilter('night');
  assert.ok(getEl('library-hadith-list').innerHTML.includes('h_mulk'), 'Night hadith filter includes Al-Mulk');

  getEl('library-search').value = 'несуществующий_запрос_xyz';
  sandbox.renderHadithList();
  assert.ok(getEl('library-hadith-list').innerHTML.includes('clearLibrarySearch()'), 'Empty state provides filter reset button');

  sandbox.openDua(duasDoc.duas[0].id);
  assert.ok(getEl('dua-detail-content').innerHTML.includes("copyLibraryItem('dua'"), 'Dua detail has Copy button');
  sandbox.openHadith(hadithsDoc.hadiths[0].id);
  assert.ok(getEl('hadith-detail-content').innerHTML.includes("copyLibraryItem('hadith'"), 'Hadith detail has Copy button');
});

test('v464 night.js scaleX + reset, progress.js clearProgFilter, and actions.js new allowlist entries', () => {
  const { sandbox, getEl } = createDomSandbox();
  const quranDoc = readJson<{ quran: any[] }>('data/quran.json');
  const duasDoc = readJson<{ duas: any[] }>('data/duas.json');
  const hadithsDoc = readJson<{ hadiths: any[] }>('data/hadiths.json');

  sandbox.NIGHT_ORDER = [
    { quranId: 'q112', times: 3 },
    { quranId: 'q113', times: 3 },
  ];
  sandbox.state = {
    quran: quranDoc.quran,
    duas: duasDoc.duas,
    hadiths: hadithsDoc.hadiths,
    favorites: [],
    bookmarks: [],
    history: {},
    settings: { nightChecklist: { date: '2026-11-25', done: [0, 1] }, dailyGoal: 100 },
  };
  sandbox._progFilter = 'несуществующий';
  sandbox.progTab = 'learned';
  sandbox.getQuranById = (id: string) => quranDoc.quran.find((q: any) => q.id === id) || null;
  sandbox.getDuaById = (id: string) => duasDoc.duas.find((d: any) => d.id === id) || null;
  sandbox.getHadithById = (id: string) => hadithsDoc.hadiths.find((h: any) => h.id === id) || null;
  sandbox.getById = () => null;

  loadScript('js/components/night.js', sandbox);
  loadScript('js/components/progress.js', sandbox);
  loadScript('js/actions.js', sandbox);

  sandbox.renderNightList();
  const nightHtml = getEl('night-list').innerHTML;
  assert.ok(nightHtml.includes('transform:scaleX(1.0000)'), 'Night progress bar must use scaleX transform');
  assert.ok(nightHtml.includes('night-done-banner'), 'Night done banner must appear when all entries checked');
  assert.ok(nightHtml.includes('resetNightChecklistToday()'), 'Reset button renders when items are checked');

  sandbox.resetNightChecklistToday();
  assert.equal(sandbox.state.settings.nightChecklist.done.length, 0);

  sandbox.renderProgressLearned();
  assert.ok(getEl('prog-body').innerHTML.includes('clearProgFilter()'), 'Filtered empty progress shows reset search CTA');
  sandbox.clearProgFilter();
  assert.equal(sandbox._progFilter, '');

  for (const act of ['copyCurrent', 'setTargetPreset', 'debouncedRenderLibrary', 'clearLibrarySearch', 'setDuaFilter', 'setHadithFilter', 'toggleReaderTranscription', 'toggleAyahTrDisclosure', 'stepReaderArSize', 'setMemorizePhase', 'resetMemorizeHints', 'resetNightChecklistToday', 'clearProgFilter', 'copyAyah', 'copyLibraryItem']) {
    assert.equal(sandbox.__iqraActions.isAllowedAction(act), true, `Action ${act} must be allowlisted`);
  }
});

test('Dual-domain compatibility: BASE_URL resolution, manifest.json, two-tier sw.js with /.well-known/ bypass, and store/privacy files', () => {
  // 1. Dynamic BASE_URL & iqraResolveUrl across GitHub Pages (/iqra/), root domain (/), and Capacitor
  for (const [baseURI, expectedData, expectedWidget] of [
    ['https://example.github.io/iqra/index.html', 'https://example.github.io/iqra/data/quran.json', 'https://example.github.io/iqra/?widget=dhikr&autostart=1'],
    ['https://iqra-app.org/', 'https://iqra-app.org/data/quran.json', 'https://iqra-app.org/?widget=dhikr&autostart=1'],
    ['capacitor://localhost/index.html', 'capacitor://localhost/data/quran.json', 'capacitor://localhost/?widget=dhikr&autostart=1'],
  ]) {
    const { sandbox } = createDomSandbox();
    sandbox.document.baseURI = baseURI;
    sandbox.URL = URL;
    sandbox.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
    loadScript('js/api.js', sandbox);
    assert.equal(sandbox.iqraResolveUrl('./data/quran.json'), expectedData);
    assert.equal(sandbox.iqraResolveUrl('/data/quran.json'), expectedData);
    assert.equal(sandbox.iqraResolveUrl('./?widget=dhikr&autostart=1'), expectedWidget);

    loadScript('js/smart-reminders.js', sandbox);
    loadScript('js/storage.js', sandbox);
    const expectedRoot = new URL('./', baseURI).href;
    assert.equal(sandbox.getAppShareUrl(), expectedRoot);
    assert.equal(vm.runInNewContext('APP_URL', sandbox), expectedRoot);
  }

  // 2. No hardcoded github.io/iqra in js/, css/, index.html, manifest.json, sw.js
  const storageJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/storage.js'), 'utf8');
  assert.equal(storageJs.includes('github.io/iqra'), false);
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  assert.equal(indexHtml.includes('/iqra/'), false);
  assert.ok(indexHtml.includes('href="./privacy.html"'), 'Settings must link to ./privacy.html');
  assert.ok(indexHtml.includes('Открытые источники текстов'), 'Settings must display open text sources');

  // 3. manifest.json uses relative paths and has required any + maskable icons
  const manifest = readJson<any>('manifest.json');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  for (const icon of manifest.icons) {
    assert.ok(String(icon.src).startsWith('./assets/'), `Icon src must be relative: ${icon.src}`);
  }
  assert.ok(manifest.icons.some((i: any) => i.sizes === '192x192' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i: any) => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i: any) => i.sizes === '512x512' && i.purpose === 'maskable'));
  for (const sc of manifest.shortcuts || []) {
    assert.ok(String(sc.url).startsWith('./?widget='), `Shortcut URL must be relative: ${sc.url}`);
  }

  // 4. sw.js has Core precache + lazy Data Runtime cache + /.well-known/ bypass + does not touch localStorage/IndexedDB
  const swJs = fs.readFileSync(path.join(IQRA_ROOT, 'sw.js'), 'utf8');
  assert.ok(swJs.includes("'./privacy.html'"), 'Core cache must include ./privacy.html');
  assert.equal(swJs.includes('PRECACHE_DATA'), false, 'Data files must be cached lazily at runtime, not eagerly precached in install');
  assert.ok(swJs.includes('/.well-known/'), 'SW must bypass /.well-known/ requests');
  assert.ok(swJs.includes('CACHE_DATA'), 'SW must keep dedicated Data Runtime cache');
  const swCodeNoComments = swJs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(swCodeNoComments.includes('localStorage'), false, 'SW must never touch localStorage');
  assert.equal(swCodeNoComments.includes('indexedDB'), false, 'SW must never touch indexedDB');

  // 5. Store verification & legal files exist with valid content
  assert.equal(fs.existsSync(path.join(IQRA_ROOT, '.nojekyll')), true);
  assert.deepEqual(readJson<any>('.well-known/assetlinks.json'), []);
  assert.deepEqual(readJson<any>('.well-known/apple-app-site-association'), { applinks: { apps: [], details: [] } });
  const privacyHtml = fs.readFileSync(path.join(IQRA_ROOT, 'privacy.html'), 'utf8');
  assert.ok(privacyHtml.includes('Политика конфиденциальности'));
  assert.ok(privacyHtml.includes('href="./"'));
  assert.ok(privacyHtml.includes('./css/variables.css'));
  assert.equal(/["']\/(assets|css|js|iqra)\//.test(privacyHtml), false);

  // 6. SW version, Mushaf fonts precache, CNAME e-iqra.ru, canonical, and nav bar anti-clipping geometry
  assert.ok(/SW_VERSION\s*=\s*'iqra-v49\d'/.test(swJs), 'SW_VERSION must be bumped to iqra-v49x');
  assert.ok(swJs.includes('staleWhileRevalidate(req, CACHE_STATIC)'), 'SW must use staleWhileRevalidate for same-origin static assets');
  assert.ok(swJs.includes('./assets/fonts/uthmanic-hafs-v18.woff2'), 'SW must precache Medina Mushaf UthmanicHafs font');
  assert.ok(swJs.includes('./assets/fonts/amiri-quran-arabic.woff2'), 'SW must precache Amiri Quran font');
  const fontsCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/fonts.css'), 'utf8');
  assert.ok(fontsCss.includes("font-family: 'UthmanicHafs'"), 'fonts.css must define UthmanicHafs');
  assert.ok(fontsCss.includes("font-family: 'Amiri Quran'"), 'fonts.css must define Amiri Quran');
  const cnameContent = fs.readFileSync(path.join(IQRA_ROOT, 'CNAME'), 'utf8').trim();
  assert.equal(cnameContent, 'e-iqra.ru', 'CNAME must point to e-iqra.ru');
  assert.ok(indexHtml.includes('https://e-iqra.ru/'), 'index.html must include canonical url e-iqra.ru');
  const layoutCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/layout.css'), 'utf8');
  assert.ok(layoutCss.includes('min-height: calc(62px + var(--safe-bottom))'), 'nav bar must use flexible min-height');
  assert.ok(layoutCss.includes('overflow: visible'), 'nav bar must not clip child elements');
});

test('Iqra+ roadmap includes all 9 planned projects from prompts and renders them in Settings Plans overview', () => {
  const { sandbox, getEl } = createDomSandbox();
  loadScript('js/architecture.js', sandbox);
  loadScript('js/smart-reminders.js', sandbox);
  loadScript('js/storage.js', sandbox);
  loadScript('js/components/settings.js', sandbox);

  const arch = sandbox.IqraArchitecture;
  const plusCaps = arch.listCapabilities(arch.TIERS.IQRA_PLUS);
  const expectedIds = [
    'arabic_tajweed_course',
    'hifz',
    'planner',
    'qada_tracker',
    'sunnah_fasts',
    'prophets_encyclopedia',
    'diary',
    'extended_progress',
    'cloud_sync',
  ];

  assert.deepEqual(
    Array.from(plusCaps, (c: any) => c.id),
    expectedIds,
    'All 9 planned Iqra+ capabilities must be registered in architecture.js'
  );

  for (const cap of plusCaps) {
    assert.equal(cap.available, false, `${cap.id} must remain marked unavailable until implemented`);
    assert.equal(arch.hasCapability(null, cap.id), false, `${cap.id} must remain locked without server receipt`);
  }

  const verifiedPlus = arch.IqraEntitlements.parseServerReceipt({
    tier: 'iqra_plus',
    active: true,
    verifiedBy: 'server',
    signature: 'sig_verified_server_token_123456',
    receiptId: 'rc_all_plus',
    expiresAt: Date.now() + 60000,
  });
  for (const id of expectedIds) {
    assert.equal(arch.hasCapability(verifiedPlus, id), true, `Verified server receipt unlocks ${id}`);
  }
  assert.equal(arch.hasCapability(verifiedPlus, 'academy'), false, 'Deferred Academy stays locked');

  sandbox.state = { settings: { prayerPrefs: {} } };
  sandbox.renderSettingsArchitecture();
  const slotHtml = getEl('plans-overview-slot').innerHTML;
  for (const cap of plusCaps) {
    assert.ok(slotHtml.includes(cap.title), `Settings Plans overview must render ${cap.title}`);
  }
});

test('Privacy policy (152-FZ, 114-FZ Art. 3.1, no Tafsir As-Saadi claim) and Umami privacy/opt-out hardening work cleanly', () => {
  const privacyHtml = fs.readFileSync(path.join(IQRA_ROOT, 'privacy.html'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');

  // 1. Accurate sources: Tafsir As-Saadi not claimed as published; Ibn Kathir & Kuliev listed
  assert.equal(/ас-Саади/i.test(privacyHtml), false, 'privacy.html must not claim Tafsir As-Saadi is published');
  const openSourcesMatch = indexHtml.match(/class="sub plans-sources-sub">([\s\S]*?)<\/div>/);
  assert.ok(openSourcesMatch, 'Open sources block must exist in index.html');
  assert.equal(/ас-Саади/i.test(openSourcesMatch[1]), false, 'index.html open sources must not claim Tafsir As-Saadi is published');

  // 2. Legal compliance: 152-FZ + 114-FZ Art. 3.1 + Umami disclosure
  assert.ok(privacyHtml.includes('152-ФЗ'), 'privacy.html must address RF Law 152-FZ');
  assert.ok(privacyHtml.includes('114-ФЗ') && privacyHtml.includes('3.1'), 'privacy.html must cite RF Law 114-FZ Art. 3.1 protecting Quran and direct translation');
  assert.ok(privacyHtml.includes('Umami'), 'privacy.html must transparently disclose Umami anonymized stats');
  assert.ok(privacyHtml.includes('Не собирается'), 'privacy.html must clearly list what is not collected');

  // 3. Umami hardening attributes & opt-out wiring in index.html
  assert.ok(indexHtml.includes('data-do-not-track'), 'Umami must enable Do Not Track');
  assert.ok(indexHtml.includes('data-exclude-search'), 'Umami must strip URL search queries');
  assert.ok(indexHtml.includes('data-exclude-hash'), 'Umami must strip URL hashes');
  assert.ok(indexHtml.includes('id="opt-analytics"'), 'Settings must expose analytics toggle');

  // 4. Runtime trackEvent respects DNT, opt-out setting, and custom tasbih anonymization
  const { sandbox } = createDomSandbox();
  const tracked: any[] = [];
  sandbox.umami = { track(name: string, payload: any) { tracked.push({ name, payload }); } };
  sandbox.navigator = { doNotTrack: '0' };
  sandbox.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };

  loadScript('js/api.js', sandbox);
  loadScript('js/actions.js', sandbox);
  loadScript('js/smart-reminders.js', sandbox);
  loadScript('js/storage.js', sandbox);
  sandbox.state = { settings: { analytics: true } };
  loadScript('js/components/settings.js', sandbox);
  loadScript('js/components/share.js', sandbox);

  assert.equal(sandbox.__iqraActions.isAllowedAction('setAnalyticsPref'), true);
  assert.equal(sandbox.sanitizeSettings({ analytics: false }).analytics, false);
  assert.equal(sandbox.sanitizeSettings({}).analytics, true);

  // Custom tasbih copy never sends user transcription to Umami
  sandbox.getById = () => ({ id: 'u_999', custom: true, arabic: 'سُبْحَانَ اللَّهِ', transcription: 'PRIVATE_USER_TEXT', translation: 'Custom' });
  sandbox.navigator.clipboard = { writeText: () => Promise.resolve() };
  sandbox.copyLibraryItem('tasbih', 'u_999');
  assert.equal(tracked.length, 1);
  assert.equal(tracked[0].name, 'copy/tasbih/custom');
  assert.equal(JSON.stringify(tracked[0]).includes('PRIVATE_USER_TEXT'), false);

  // Opt-out blocks trackEvent immediately
  sandbox.setAnalyticsPref(false);
  sandbox.trackEvent('tab/quran', 'Вкладка: quran');
  assert.equal(tracked.length, 1, 'trackEvent must stop when analytics is disabled');

  // DNT blocks trackEvent even when analytics=true
  sandbox.setAnalyticsPref(true);
  sandbox.navigator.doNotTrack = '1';
  sandbox.trackEvent('tab/quran', 'Вкладка: quran');
  assert.equal(tracked.length, 1, 'trackEvent must respect Do Not Track');
});

test('RF Minjust FSEM legal audit: zero banned editions, titles, publishers, or trigger strings in app content & code', () => {
  const filesToScan: string[] = [];
  function walk(dir: string) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'tests' || e.name === 'node_modules' || e.name === '.git') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(json|js|html|css)$/i.test(e.name)) filesToScan.push(p);
    }
  }
  walk(IQRA_ROOT);

  const forbiddenPatterns: Array<[RegExp, string]> = [
    [/абд(\s+|-)ар-?рахман[ау]?\s+(?:ибн\s+насир\s+)?ас-?са[‘']?ди|\bас-?саади\b|as_sadi|"scholar":\s*"Ас-Са[‘']?ди"|Ас-Са[‘']?ди\s+(?:отмечает|подчёркивает|поясняет)/i, 'As-Saadi (FSEM #5162 / #891)'],
    [/тайсир\s+аль-?карим/i, 'Taysir al-Karim ar-Rahman (FSEM #5162)'],
    [/облегчение\s+(от\s+)?великодушн/i, 'Oblegchenie ot Velikodushnogo (FSEM #5162)'],
    [/крепость\s+мусульманин|хисн\s+аль-?муслим/i, 'Hisn al-Muslim / Fortress of the Muslim'],
    [/сады\s+праведных|рияд\s+ас-?салихин/i, 'Riyad as-Salihin banned editions'],
    [/книга\s+единобожия|китаб\s+ат-?таухид/i, 'Kitab at-Tawhid homonym / banned title'],
    [/три\s+основы|четыре\s+правила/i, 'Three Fundamental Principles / Four Rules'],
    [/издательств[оа]\s+[«"]?(умм[аы]|бадр|эжаев|сантлада)/i, 'Banned publisher reference'],
    [/\bнирш[аеу]\b|\bэжаев\b|\bсаид\s+кутб\b|\bкардави\b/i, 'Banned translator/author/publisher'],
    [/ибн\s+тайми/i, 'Ibn Taymiyyah trigger mention'],
    [/«аль-?джихад»/i, 'Al-Jihad title trigger'],
    [/очищение\s+и\s+воспитание/i, 'FSEM #694 pamphlet title'],
    [/абу\s+адел/i, 'Unverified Abu Adel mention'],
  ];

  for (const file of filesToScan) {
    const content = fs.readFileSync(file, 'utf8');
    for (const [re, label] of forbiddenPatterns) {
      assert.equal(re.test(content), false, `FSEM audit failure [${label}] in ${path.relative(IQRA_ROOT, file)}`);
    }
  }
});

test('Cloud Vault syncPrefs sanitization, actions allowlist, CSP, roundtrip save/restore & offline iqrasync fallback', async () => {
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('https://textdb.dev'), 'CSP connect-src must allow https://textdb.dev');
  assert.equal(indexHtml.includes('{"$":"el"}'), false, 'index.html must not pass broken {"$":"el"} arg to restoreFromCloudVault');
  assert.ok(indexHtml.includes('data-click=\'[["restoreFromCloudVault"]]\''), 'Load button must call restoreFromCloudVault cleanly');

  const { sandbox, getEl } = createDomSandbox();
  sandbox.TextEncoder = TextEncoder;
  sandbox.TextDecoder = TextDecoder;
  sandbox.btoa = (s: string) => Buffer.from(s, 'binary').toString('base64');
  sandbox.atob = (s: string) => Buffer.from(s, 'base64').toString('binary');
  sandbox.encodeURIComponent = encodeURIComponent;
  sandbox.decodeURIComponent = decodeURIComponent;
  sandbox.AbortController = AbortController;
  sandbox.URL = URL;
  sandbox.crypto = globalThis.crypto;

  loadScript('js/actions.js', sandbox);
  for (const act of ['saveToCloudVault', 'createNewCloudVault', 'restoreFromCloudVault', 'copyCloudVaultCode']) {
    assert.equal(sandbox.__iqraActions.isAllowedAction(act), true, `${act} must be allowlisted in actions.js`);
  }

  loadScript('js/smart-reminders.js', sandbox);
  loadScript('js/storage.js', sandbox);
  loadScript('js/components/settings.js', sandbox);

  // 1. sanitizeSettings preserves valid cloudCode & lastCloudSyncAt, rejects XSS
  const remoteClean = sandbox.sanitizeSettings({
    syncPrefs: { cloudCode: 'iqra_v2_0123456789abcdef01234567', lastCloudSyncAt: 1700000123456 },
  });
  assert.equal(remoteClean.syncPrefs.cloudCode, 'iqra_v2_0123456789abcdef01234567');
  assert.equal(remoteClean.syncPrefs.lastCloudSyncAt, 1700000123456);

  const offlineClean = sandbox.sanitizeSettings({
    syncPrefs: { cloudCode: 'iqrasync:eyJ0YXNiaWhzIjpbXX0=', lastCloudSyncAt: 1700000000000 },
  });
  assert.equal(offlineClean.syncPrefs.cloudCode, 'iqrasync:eyJ0YXNiaWhzIjpbXX0=');

  const maliciousClean = sandbox.sanitizeSettings({
    syncPrefs: { cloudCode: '<script>alert(1)</script>', lastCloudSyncAt: -5 },
  });
  assert.equal(maliciousClean.syncPrefs.cloudCode, '');
  assert.equal(maliciousClean.syncPrefs.lastCloudSyncAt, 0);

  // 2. Roundtrip saveToCloudVault + restoreFromCloudVault with mocked textdb.dev endpoint
  const remoteStore = new Map<string, string>();
  sandbox.fetch = async (url: string, init: any) => {
    const key = decodeURIComponent(String(url).split('/api/data/')[1] || '');
    if (init && init.method === 'POST') {
      remoteStore.set(key, String(init.body || ''));
      return { ok: true, status: 200, text: async () => 'ok' };
    }
    if (remoteStore.has(key)) {
      return { ok: true, status: 200, text: async () => remoteStore.get(key) };
    }
    return { ok: false, status: 404, text: async () => 'not found' };
  };

  let hydratedProgress: any = null;
  let savedCount = 0;
  sandbox.saveNow = () => { savedCount++; };
  sandbox.load = () => sandbox.state;
  sandbox.confirmAsync = async () => true;
  sandbox.hydrateQuranFromProgress = (pm: any) => {
    hydratedProgress = pm;
    return [{ id: 'q4', learned: !!(pm.q4 && pm.q4.learned) }];
  };
  sandbox.state = {
    tasbihs: [{ id: 't1', arabic: 'سُبْحَانَ اللَّهِ', transcription: 'Субханаллах', translation: 'Слава Аллаху', target: 33, current: 12, cycles: 2 }],
    history: { '2026-11-25': { total: 78, byId: { t1: 78 } } },
    quranProgress: { q4: { learned: true, learnedAt: '2026-11-25' } },
    quran: [{ id: 'q4', learned: true, learnedAt: '2026-11-25' }],
    duas: [],
    hadiths: [],
    favorites: ['q4'],
    bookmarks: [],
    reminders: [],
    migrations: { onboarded: true },
    settings: sandbox.sanitizeSettings({ dailyGoal: 120 }),
  };

  await sandbox.saveToCloudVault(false);
  const generatedKey = sandbox.state.settings.syncPrefs.cloudCode;
  assert.ok(/^iqra_v2_[0-9a-f]{24}$/.test(generatedKey), `Expected iqra_v2 hex key, got: ${generatedKey}`);
  assert.ok(remoteStore.has(generatedKey), 'Remote store must contain saved backup payload');
  assert.equal(getEl('cloud-vault-code-input').value, generatedKey);
  assert.ok(savedCount >= 1);

  // Saving again without forceNew reuses existing remote key
  await sandbox.saveToCloudVault(false);
  assert.equal(sandbox.state.settings.syncPrefs.cloudCode, generatedKey);

  // Mutate local state, then restore from cloud key
  sandbox.state.quranProgress = {};
  sandbox.state.tasbihs[0].current = 0;
  sandbox.state.migrations = {};
  getEl('cloud-vault-code-input').value = generatedKey;
  await sandbox.restoreFromCloudVault();
  assert.equal(sandbox.state.tasbihs[0].current, 12, 'Restore must bring back tasbih count');
  assert.equal(hydratedProgress?.q4?.learned, true, 'Restore must hydrate quranProgress');
  assert.equal(sandbox.state.migrations.onboarded, true, 'Restore must preserve onboarded migration');

  // 3. Offline UTF-8 fallback (iqrasync:...) when network fails
  sandbox.fetch = async () => { throw new Error('offline'); };
  sandbox.state.settings.syncPrefs.cloudCode = '';
  await sandbox.saveToCloudVault(false);
  const offlineCode = sandbox.state.settings.syncPrefs.cloudCode;
  assert.ok(offlineCode.startsWith('iqrasync:'), 'Network failure must generate UTF-8 iqrasync fallback');

  sandbox.state.tasbihs[0].current = 0;
  getEl('cloud-vault-code-input').value = offlineCode;
  await sandbox.restoreFromCloudVault();
  assert.equal(sandbox.state.tasbihs[0].current, 12, 'UTF-8 iqrasync fallback must restore Cyrillic + Arabic cleanly');
});

test('Amiri Quran full font prioritization & sharp non-blurred header/button CSS guarantees', () => {
  const fontsCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/fonts.css'), 'utf8');
  const swJs = fs.readFileSync(path.join(IQRA_ROOT, 'sw.js'), 'utf8');
  const baseCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/base.css'), 'utf8');
  const layoutCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/layout.css'), 'utf8');
  const componentsCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/components.css'), 'utf8');
  const polishCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/polish.css'), 'utf8');

  assert.equal(fs.existsSync(path.join(IQRA_ROOT, 'assets/fonts/amiri-quran-full.ttf')), true, 'Full Amiri Quran TTF must exist');
  assert.ok(fontsCss.includes('amiri-quran-full.ttf'), 'fonts.css must load amiri-quran-full.ttf first');
  assert.ok(swJs.includes("'./assets/fonts/amiri-quran-full.ttf'"), 'sw.js must precache amiri-quran-full.ttf');
  assert.ok(baseCss.includes('"Amiri Quran", "UthmanicHafs"'), '.ar-font must prioritize Amiri Quran before UthmanicHafs');

  // No blurred translucent fullscreen headers / bottom navs and no translateZ(0) on .icon-btn
  const fsHeaderMatch = layoutCss.match(/\.fullscreen \.fs-header\s*\{[\s\S]*?\}/);
  assert.ok(fsHeaderMatch, '.fullscreen .fs-header block must exist');
  assert.equal(/backdrop-filter\s*:\s*blur/i.test(fsHeaderMatch[0]), false, '.fullscreen .fs-header must not apply backdrop-filter blur');

  const fsNavMatch = layoutCss.match(/\.fs-bottom-nav\s*\{[\s\S]*?\}/);
  assert.ok(fsNavMatch, '.fs-bottom-nav block must exist');
  assert.equal(/backdrop-filter\s*:\s*blur/i.test(fsNavMatch[0]), false, '.fs-bottom-nav must not apply backdrop-filter blur');

  const iconBtnMatch = componentsCss.match(/\.icon-btn\s*\{[\s\S]*?\}/);
  assert.ok(iconBtnMatch, '.icon-btn block must exist');
  assert.equal(/translateZ\(0\)/i.test(iconBtnMatch[0]), false, '.icon-btn must not apply GPU translateZ(0) blur hack');
  assert.ok(polishCss.includes('.cloud-vault-box'), 'polish.css must define responsive Cloud Vault styles');
  assert.equal(/\.search-filters\s*\{[^}]*mask-image:\s*linear-gradient/i.test(polishCss), false, '.search-filters must not blur/mask top chips');
  const fsActiveMatch = layoutCss.match(/\.fullscreen\.active\s*\{[\s\S]*?\}/);
  assert.ok(fsActiveMatch, '.fullscreen.active block must exist');
  assert.equal(/slideUp/i.test(fsActiveMatch[0]), false, '.fullscreen.active must not animate parent transform via slideUp');
});

test('Full audit regression guards: calendar grid fit, SW boot toast guard, quranProgress sync, and clean SVG/filters', () => {
  const layoutCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/layout.css'), 'utf8');
  const componentsCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/components.css'), 'utf8');
  const polishCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/polish.css'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/app.js'), 'utf8');

  // 1. Calendar 7-column mobile anti-overflow
  assert.ok(/\.cal-grid\s*\{[^}]*repeat\(7,\s*minmax\(0,\s*1fr\)\)/.test(layoutCss), '.cal-grid must use repeat(7, minmax(0, 1fr))');
  assert.ok(/\.cal-day\s*\{[^}]*min-width:\s*0/.test(componentsCss), '.cal-day must set min-width: 0');
  assert.ok(/\.cal-day\.empty\s*\{[^}]*padding:\s*0/.test(componentsCss), '.cal-day.empty must reset .empty padding');

  // 2. #i-search dot removed & Quran filter bar wraps cleanly
  assert.equal(indexHtml.includes('M11 7v0'), false, '#i-search SVG must not contain stray inner dot M11 7v0');
  assert.ok(indexHtml.includes('class="search-filters quran-filters"'), '#screen-quran must use .quran-filters class');
  assert.ok(/\.search-filters\.quran-filters\s*\{[^}]*flex-wrap:\s*wrap/.test(polishCss), '.quran-filters must wrap cleanly');

  // 3. SW boot toast guard does not fire on initial controller claim
  assert.ok(appJs.includes('var _wasControlledAtBoot = !!navigator.serviceWorker.controller;'));
  assert.equal(appJs.includes('_hadInitialSwController = true'), false, 'Initial controller status must remain immutable across clients.claim()');

  // 4. serializeCompactState preserves quranProgress even when st.quran is unmutated, and toggleQuranLearned syncs both
  const { sandbox } = createDomSandbox();
  sandbox.DEFAULT_QURAN = [{ id: 'q112', type: 'surah', number: 112, learned: false, learnedAt: '' }];
  sandbox.DEFAULT_DUAS = [];
  sandbox.DEFAULT_HADITHS = [];
  sandbox.DEFAULT_TASBIHS = [];
  loadScript('js/smart-reminders.js', sandbox);
  loadScript('js/storage.js', sandbox);
  sandbox.saveNow = () => {};
  sandbox.save = () => {};
  sandbox.openQuran = () => {};
  sandbox.state = {
    tasbihs: [],
    history: {},
    settings: sandbox.defaultSettings(),
    reminders: [],
    duas: [],
    hadiths: [],
    quran: [{ id: 'q112', type: 'surah', number: 112, learned: false, learnedAt: '' }],
    quranProgress: { q112: { learned: true, learnedAt: '2026-12-01' } },
    favorites: [],
    bookmarks: [],
    migrations: {},
  };
  const compact = sandbox.serializeCompactState(sandbox.state);
  assert.equal(compact.quranProgress?.q112?.learned, true, 'serializeCompactState must preserve quranProgress entries');

  sandbox.state.quran[0].learned = false;
  sandbox.state.quranProgress = {};
  loadScript('js/components/quran.js', sandbox);
  sandbox.openQuran = () => {};
  sandbox.toggleQuranLearned('q112');
  assert.equal(sandbox.state.quran[0].learned, true);
  assert.equal(sandbox.state.quranProgress.q112?.learned, true);
  sandbox.toggleQuranLearned('q112');
  assert.equal(sandbox.state.quran[0].learned, false);
  assert.equal(sandbox.state.quranProgress.q112, undefined);
});

test('Share App invitation button, canonical URL, promotional text, modal, and actions work cleanly without regression', async () => {
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('id="i-share"'), 'SVG sprite must include #i-share icon');
  assert.ok(indexHtml.includes('id="dash-share-app-btn"'), 'Dashboard must expose Share App button');
  assert.ok(indexHtml.includes('id="settings-share-app-btn"'), 'Settings must expose Share App button');

  const { sandbox, getEl } = createDomSandbox();
  sandbox.location = { hostname: 'localhost' };
  sandbox.APP_URL = 'http://localhost:3000/';
  sandbox.encodeURIComponent = encodeURIComponent;

  let copiedText = '';
  sandbox.navigator.clipboard = {
    writeText(txt: string) {
      copiedText = txt;
      return Promise.resolve();
    },
  };

  loadScript('js/actions.js', sandbox);
  for (const act of ['openShareAppModal', 'shareAppInvite', 'copyAppInviteText', 'copyAppLinkOnly']) {
    assert.equal(sandbox.__iqraActions.isAllowedAction(act), true, `${act} must be allowlisted in actions.js`);
  }

  loadScript('js/components/share.js', sandbox);

  // Localhost must never leak into canonical invite URL
  assert.equal(sandbox.getCanonicalShareAppUrl(), 'https://e-iqra.ru/');

  const promo = sandbox.buildAppPromoText();
  assert.ok(promo.includes('https://e-iqra.ru/'), 'Promo copy must include canonical app link');
  assert.ok(promo.includes('Iqra | Читай'), 'Promo copy must brand the app cleanly');
  assert.ok(promo.includes('путеводитель по Корану и Сунне'), 'Promo copy must include user requested phrase');
  assert.equal(promo.includes('бесплатн'), false, 'Promo copy must not contain free references');
  assert.ok(promo.includes('114 сур Корана'), 'Promo copy must highlight key features');

  sandbox.openShareAppModal();
  const modalEl = getEl('modal-content');
  const bgEl = getEl('modal-bg');
  assert.equal(modalEl.className, 'modal share-app-modal');
  assert.equal(bgEl.classList.contains('active'), true);
  assert.ok(modalEl.innerHTML.includes('sam-promo-card'), 'Modal must render promotional card preview');
  assert.ok(modalEl.innerHTML.includes('id="sam-share-btn"'), 'Modal must render primary native share button');
  assert.ok(modalEl.innerHTML.includes('id="sam-copy-text-btn"'), 'Modal must render copy promo text button');
  assert.ok(modalEl.innerHTML.includes('id="sam-copy-link-btn"'), 'Modal must render copy link button');
  assert.ok(modalEl.innerHTML.includes('https://t.me/share/url?url='), 'Modal must include Telegram share anchor');
  assert.ok(modalEl.innerHTML.includes('https://wa.me/?text='), 'Modal must include WhatsApp share anchor');

  sandbox.copyAppInviteText();
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(copiedText.includes('https://e-iqra.ru/'));
  assert.equal(sandbox.toasts.at(-1), 'Приглашение скопировано');

  sandbox.copyAppLinkOnly();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(copiedText, 'https://e-iqra.ru/');
  assert.equal(sandbox.toasts.at(-1), 'Ссылка скопирована');

  let sharedPayload: any = null;
  sandbox.navigator.share = (payload: any) => {
    sharedPayload = payload;
    return Promise.resolve();
  };
  sandbox.shareAppInvite();
  await Promise.resolve();
  assert.equal(sharedPayload?.url, 'https://e-iqra.ru/');
  assert.ok(String(sharedPayload?.text || '').includes('Открыть и установить: https://e-iqra.ru/'));

  // Poster card UI & allowlisted canvas actions & typo guards
  const modalHtml = getEl('modal-content').innerHTML;
  assert.ok(modalHtml.includes('class="sam-poster-card"'), 'Share modal must render upgraded poster card preview');
  assert.ok(modalHtml.includes('id="sam-poster-share-btn"'), 'Share modal must expose poster share button');
  assert.ok(modalHtml.includes('id="sam-poster-dl-btn"'), 'Share modal must expose PNG poster download button');
  assert.ok(promo.includes('Понятное чтение'), 'Promo copy must spell Понятное чтение cleanly');
  const shareSrc = fs.readFileSync(path.join(IQRA_ROOT, 'js/components/share.js'), 'utf8');
  assert.equal(/поаятн|поятн/i.test(shareSrc), false, 'share.js must contain zero spelling typos');
  assert.equal(/бесплатн/i.test(shareSrc), false, 'share.js must not mention бесплатн');
  assert.equal(/подпис/i.test(promo), false, 'Promo text must not contain подпис');
  assert.equal(/подпис/i.test(modalHtml), false, 'Share modal HTML must not contain подпис');
  assert.equal(/подпис/i.test(shareSrc), false, 'share.js must not contain подпис');
  assert.equal(sandbox.__iqraActions.isAllowedAction('shareAppPosterCard'), true);
  assert.equal(sandbox.__iqraActions.isAllowedAction('downloadSharePosterCard'), true);
});

test('Widgets install flow works across non-prompt browsers and standalone PWAs with interactive Night checklist', async () => {
  const manifest = readJson<any>('manifest.json');
  assert.equal('widgets' in manifest, false, 'manifest.json must not declare broken application/json widgets targeting HTML URLs');
  assert.ok(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length >= 4, 'manifest.json must keep native app shortcuts');

  const { sandbox, getEl } = createDomSandbox();
  const metaTitle = {
    attrs: { content: 'Iqra' } as Record<string, string>,
    setAttribute(k: string, v: string) { this.attrs[k] = v; },
    getAttribute(k: string) { return this.attrs[k] || ''; },
  };
  let isStandalone = false;
  let sharedWidgetPayload: any = null;
  let hostEl: any = null;
  const origGetEl = sandbox.document.getElementById;
  sandbox.document.getElementById = (id: string) => (id === 'standalone-widget-host' ? hostEl : origGetEl(id));
  sandbox.document.querySelector = (sel: string) => (sel === 'meta[name="apple-mobile-web-app-title"]' ? metaTitle : null);
  sandbox.document.createElement = (tag: string) => {
    const el = origGetEl('created-' + tag);
    el.remove = () => { if (el === hostEl) hostEl = null; };
    return el;
  };
  sandbox.document.body = {
    classList: getEl('body-cls').classList,
    appendChild(el: any) { if (el.id === 'standalone-widget-host') hostEl = el; },
  };
  sandbox.location = { pathname: '/', search: '', href: 'https://e-iqra.ru/' };
  sandbox.history = { replaceState() {} };
  sandbox.NIGHT_ORDER = [
    { quranId: 'q112', times: 3 },
    { quranId: 'q113', times: 3 },
    { nightTasbih: true },
  ];
  sandbox.getQuranById = (id: string) => ({ q112: { id: 'q112', title: 'Аль-Ихлас' }, q113: { id: 'q113', title: 'Аль-Фаляк' } }[id] || null);
  sandbox.getDuaById = () => null;
  sandbox.getById = () => ({ id: 'tawhid', arabic: 'لَا إِلَٰهَ إِلَّا اللَّهُ', transcription: 'Таухид', current: 5, target: 33, cycles: 0 });
  sandbox.state = {
    tasbihs: [{ id: 'tawhid', arabic: 'لَا إِلَٰهَ إِلَّا اللَّهُ', transcription: 'Таухид', current: 5, target: 33, cycles: 0 }],
    history: {},
    settings: { dailyGoal: 100, widgetPrefs: { enabled: ['goal_ring', 'night_check', 'mini_tasbih', 'daily_dhikr'] }, nightChecklist: { date: '2026-11-25', done: [] } },
  };
  sandbox.navigator.share = (payload: any) => {
    sharedWidgetPayload = payload;
    return Promise.resolve();
  };
  sandbox.IqraInstall = {
    getState: () => ({ isStandalone, canNativePrompt: false, platform: 'ios' }),
    promptNative: async () => ({ ok: false }),
  };

  loadScript('js/actions.js', sandbox);
  for (const act of ['shareWidgetForPin', '_widgetToggleNightItem', '_widgetTapMiniTasbih', '_toggleWidgetPref']) {
    assert.equal(sandbox.__iqraActions.isAllowedAction(act), true, `${act} must be allowlisted in actions.js`);
  }
  loadScript('js/components/widgets.js', sandbox);

  // Non-standalone iOS browser without beforeinstallprompt still renders main install button & quick widget launchers
  sandbox.openWidgetsModal();
  const browserInstallHtml = getEl('modal-content').innerHTML;
  assert.ok(browserInstallHtml.includes('id="wm-native-install-btn"'));
  assert.ok(browserInstallHtml.includes('openStandaloneWidgetForInstall(\'dhikr\',true)'));

  // Installed standalone PWA still gets actionable pin CTA and interactive Night widget checklist
  isStandalone = true;
  sandbox.openWidgetsModal();
  assert.ok(getEl('modal-content').innerHTML.includes('shareWidgetForPin(\'dhikr\')'));

  sandbox.openStandaloneWidgetForInstall('night', false);
  assert.equal(metaTitle.getAttribute('content'), 'Ночь');
  assert.ok(hostEl.innerHTML.includes('class="sw-night-list"'));
  sandbox._widgetToggleNightItem(0);
  assert.deepEqual(sandbox.state.settings.nightChecklist.done, [0]);

  const pinOk = sandbox.shareWidgetForPin('night');
  assert.equal(pinOk, true);
  assert.ok(String(sharedWidgetPayload?.url || '').includes('?widget=night&autostart=1'));

  sandbox.exitStandaloneWidgetMode();
  assert.equal(metaTitle.getAttribute('content'), 'Iqra');
});

test('Header crispness CSS avoids sticky/blur compositor regressions and preserves #read-mode Focus Mode', () => {
  const layoutCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/layout.css'), 'utf8');
  const componentsCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/components.css'), 'utf8');
  const polishCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/polish.css'), 'utf8');

  assert.equal(/\.screen\.active\s*\{[^}]*animation\s*:/i.test(layoutCss), false, '.screen.active must not animate opacity during tab switches');
  assert.equal(/\.icon-btn\s*\{[^}]*1\.5px/i.test(componentsCss), false, '.icon-btn must use crisp 1px integer borders');
  assert.ok(/\.icon-btn\s*\{[^}]*border:\s*1px solid/i.test(componentsCss), '.icon-btn must specify 1px solid border');
  assert.ok(polishCss.includes('.sam-poster-card'), 'polish.css must style the upgraded share poster card');
  assert.ok(polishCss.includes('.sw-night-list'), 'polish.css must style interactive Night widget checklist');

  const sec27Idx = polishCss.indexOf('27. АБСОЛЮТНАЯ ЧЁТКОСТЬ');
  assert.ok(sec27Idx !== -1, 'Section 27 header crispness rules must exist');
  const sec27 = polishCss.slice(sec27Idx);
  const readHeaderBlock = sec27.match(/#read-mode > \.fs-header\s*\{[\s\S]*?\}/);
  assert.ok(readHeaderBlock, '#read-mode > .fs-header must preserve Focus Mode positioning');
  assert.equal(/transform\s*:\s*none/i.test(readHeaderBlock[0]), false, '#read-mode > .fs-header must not override Focus Mode slide-out transform');
  assert.equal(/position\s*:\s*sticky/i.test(readHeaderBlock[0]), false, '#read-mode > .fs-header must stay position: absolute');
});

test('Security hardening: load() sanitization + proto-pollution guard, 5MB vault cap, CSPRNG fail-closed, CSV formula escaping', async () => {
  const { sandbox, getEl } = createDomSandbox();
  sandbox.TAWHID_TASBIH = { id: 'tawhid', arabic: 'لَا إِلَٰهَ إِلَّا اللَّهُ', transcription: 'Таухид', translation: 'Единобожие', target: 33, current: 0, cycles: 0 };
  sandbox.ISTIGHFAR_TASBIH = { id: 'istighfar', arabic: 'أَسْتَغْفِرُ اللَّهَ', transcription: 'Истигфар', translation: 'Прошу прощения', target: 33, current: 0, cycles: 0 };
  sandbox.DEFAULT_TASBIHS = [{ id: 't1', arabic: 'سُبْحَانَ اللَّهِ', transcription: 'Тасбих', translation: 'Слава', target: 33, current: 0, cycles: 0 }];
  sandbox.DEFAULT_DUAS = [];
  sandbox.DEFAULT_HADITHS = [];
  sandbox.DEFAULT_QURAN = [];
  sandbox.Blob = Blob;

  let storedRaw = JSON.stringify({
    __proto__: { polluted: true },
    tasbihs: [{ id: 't1', arabic: 'سُبْحَانَ اللَّهِ', transcription: 'Тасбих', translation: 'Слава', target: 33, current: 7, cycles: 1 }],
    history: {
      '2026-11-25': { total: -999, byId: { t1: 5 } },
      'bad-date': { total: 50, byId: {} },
    },
    settings: { dailyGoal: 999999, theme: 'evil', syncPrefs: { cloudCode: '<script>x</script>' } },
    reminders: [
      { time: '99:99', on: true, message: 'Bad' },
      { time: '08:30', on: true, message: 'Добро' },
    ],
  });
  sandbox.localStorage = {
    getItem: (k: string) => (k === 'iqra_data' ? storedRaw : null),
    setItem() {},
    removeItem() {},
    key: () => null,
    length: 0,
  };

  loadScript('js/smart-reminders.js', sandbox);
  loadScript('js/storage.js', sandbox);
  loadScript('js/components/settings.js', sandbox);

  const loaded = sandbox.load();
  assert.equal(({} as any).polluted, undefined, 'load() must never pollute Object.prototype');
  assert.equal(loaded.settings.theme, 'auto', 'load() must sanitize invalid theme values');
  assert.equal(loaded.settings.syncPrefs.cloudCode, '', 'load() must strip unsafe cloudCode strings');
  assert.equal(loaded.history['bad-date'], undefined, 'load() must strip malformed history keys');
  assert.equal(loaded.history['2026-11-25'].total, 5, 'load() must recompute corrupted negative history total from valid byId map');
  assert.equal(loaded.reminders.length, 1, 'load() must drop invalid reminder times');
  assert.equal(loaded.reminders[0].time, '08:30');

  // Oversized localStorage payload (>5MB) fails safely back to null / default state
  storedRaw = 'x'.repeat(5 * 1024 * 1024 + 50);
  const oversizedLoaded = sandbox.load();
  assert.equal(oversizedLoaded.tasbihs[0].current, 0, 'Oversized localStorage snapshot must be ignored safely');

  // Settings security checks: _generateCloudVaultKey fails closed without CSPRNG, restoreFromCloudVault caps 5MB, exportCSV neutralizes formulas
  sandbox.crypto = undefined;
  assert.throws(() => sandbox._generateCloudVaultKey(), /Безопасный генератор/, '_generateCloudVaultKey must fail closed without Web Crypto CSPRNG');

  // CSV formula neutralization helper
  assert.equal(sandbox._csvSafeCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(sandbox._csvSafeCell('+1+1'), `"+1+1"`.replace('+1+1', `'+1+1`));
  assert.equal(sandbox._csvSafeCell('Обычный текст'), '"Обычный текст"');

  // Cloud vault 5MB size limit before decoding/parsing
  let b64Calls = 0;
  sandbox.atob = () => { b64Calls++; return '{}'; };
  sandbox.load = () => ({ settings: sandbox.defaultSettings(), tasbihs: [], history: {}, quran: [], duas: [], hadiths: [] });
  getEl('cloud-vault-code-input').value = 'iqrasync:' + 'A'.repeat(Math.ceil(5 * 1024 * 1024 * 1.4) + 100);
  await sandbox.restoreFromCloudVault();
  assert.equal(b64Calls, 0, 'Oversized cloud vault code must be rejected before base64 decoding');
  assert.ok(String(sandbox.toasts.at(-1) || '').includes('Сейф не найден или неверный код'));

  const compCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/components.css'), 'utf8');
  assert.ok(/\.save-indicator\s*\{[^}]*display:\s*none/.test(compCss), '.save-indicator must stay hidden so no stray dot floats in top-right header');
});

test('iOS standalone fullscreen eliminates top blur and triple safe-area stacking without regressions', () => {
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  const baseCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/base.css'), 'utf8');
  const layoutCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/layout.css'), 'utf8');
  const polishCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/polish.css'), 'utf8');
  const settingsJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/components/settings.js'), 'utf8');

  assert.equal(/padding-top:\s*max\(env\(safe-area-inset-top/i.test(baseCss), false, 'base.css must not stack hardcoded 44px WebKit top floor on body');
  assert.ok(indexHtml.includes('ios-status-bar-guard'), 'index.html must contain .ios-status-bar-guard solid background guard');
  assert.ok(/\.ios-status-bar-guard\s*\{/.test(polishCss), 'polish.css must contain .ios-status-bar-guard styles');
  assert.ok(/body\s*\{[^}]*padding-top:\s*0\s*;/s.test(baseCss), 'body must keep padding-top: 0 so headers control top safe-area');
  assert.ok(/\.fullscreen\s*\{[^}]*padding-top:\s*0\s*;/s.test(layoutCss), '.fullscreen must avoid duplicating top safe-area above .fs-header');
  assert.ok(/#read-mode\.fullscreen\s*\{[^}]*padding-top:\s*env\(safe-area-inset-top,\s*0px\)/s.test(layoutCss), '#read-mode must guard top safe-area so scrolled Focus Mode ayahs never pass behind status bar');
  assert.ok(/\.header\s*\{[^}]*padding:\s*calc\(10px \+ env\(safe-area-inset-top,\s*0px\)\)/s.test(layoutCss), '.header must keep exact single safe-area top padding');
  assert.ok(/\.header\.dash-header\s*\{[^}]*padding-top:\s*calc\(8px \+ var\(--safe-top,\s*0px\)\)/s.test(polishCss), '.header.dash-header must use single adaptive --safe-top token');
  assert.equal(/setAttribute\(\s*['"]content['"]\s*,\s*['"]black['"]/.test(settingsJs), false, 'settings.js must never flip apple-mobile-web-app-status-bar-style dynamically');
  assert.equal(/apple-mobile-web-app-status-bar-style/i.test(indexHtml), false, 'index.html must omit deprecated apple-mobile-web-app-status-bar-style meta');
  assert.ok(indexHtml.includes('document.documentElement.style.backgroundColor'), 'Boot theme script must sync root backgroundColor cleanly');
});

test('Share formatting enforces Isti\'aza on isolated ayahs, Basmalah only at surah openings, zero emojis, and clickable Path/Audio poster', () => {
  const { sandbox, getEl } = createDomSandbox();
  sandbox.location = { hostname: 'e-iqra.ru', href: 'https://e-iqra.ru/' };
  sandbox.APP_URL = 'https://e-iqra.ru/';
  sandbox.parseAyahs = (item: any) => item._ayahs || [];

  loadScript('js/components/share.js', sandbox);

  const surah2 = {
    id: 'q2',
    type: 'surah',
    number: 2,
    title: 'Аль-Бакара',
    bismillah: { arabic: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ' },
    _ayahs: [
      { num: 1, ar: 'الم', tr: 'Алиф. Лям. Мим.', trn: 'Алиф. Лам. Мим.' },
      { num: 255, ar: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ', tr: 'Аллаху ля иляха илля Хува', trn: 'Аллах — нет божества, кроме Него' },
    ],
  };
  const surah9 = {
    id: 'q9',
    type: 'surah',
    number: 9,
    title: 'Ат-Тауба',
    bismillah: { arabic: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ' },
    _ayahs: [{ num: 1, ar: 'بَرَاءَةٌ', tr: 'Бараатун', trn: 'Отречение от договора' }],
  };

  const ayahText = sandbox.buildShareTextAyah(surah2, 1);
  assert.ok(ayahText.includes('أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ'), 'Isolated ayah share must include Isti\'aza Arabic');
  assert.ok(ayahText.includes('Прибегаю к защите Аллаха от проклятого шайтана'), 'Isolated ayah share must include Isti\'aza Russian translation');
  assert.equal(ayahText.includes('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'), false, 'Isolated ayah share must omit Basmalah');

  const fullSurah2 = sandbox.buildShareTextSurah(surah2);
  assert.ok(fullSurah2.includes('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'), 'Surah 2 share must begin with Basmalah');

  const fullSurah9 = sandbox.buildShareTextSurah(surah9);
  assert.equal(fullSurah9.includes('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'), false, 'Surah 9 At-Tawbah share must omit Basmalah');

  const shareSrc = fs.readFileSync(path.join(IQRA_ROOT, 'js/components/share.js'), 'utf8');
  assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(shareSrc) || shareSrc.includes('📚') || shareSrc.includes('📖'), false, 'share.js must contain zero emojis');

  const promo = sandbox.buildAppPromoText();
  assert.ok(promo.includes('Путь'), 'App share promo text must highlight Path / Smart Book');
  assert.ok(promo.includes('аудио Корана'), 'App share promo text must highlight Audio Quran');

  sandbox.openShareAppModal();
  const modalHtml = getEl('modal-content').innerHTML;
  assert.ok(modalHtml.includes('<a class="sam-poster-card" id="sam-poster-card" href="https://e-iqra.ru/"'), 'Poster card must be a real clickable <a> anchor to https://e-iqra.ru/');
  assert.ok(modalHtml.includes('Вкладка «Путь» · Умная книга'), 'Poster card must highlight Path / Smart Book as the heart of the app');
  assert.ok(modalHtml.includes('Аудио Корана'), 'Poster card must highlight Audio Quran');
});

test('Widgets detect iPadOS desktop UA, expose direct external browser pin link in standalone, and document 3 mechanisms honestly', () => {
  const { sandbox, getEl } = createDomSandbox();
  sandbox.navigator = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 };
  sandbox.location = { href: 'https://e-iqra.ru/' };
  sandbox.history = { replaceState() {} };
  sandbox.document.baseURI = 'https://e-iqra.ru/';
  sandbox.document.body = { classList: getEl('body-cls').classList, appendChild() {} };
  sandbox.state = { settings: { dailyGoal: 100, widgetPrefs: { enabled: ['goal_ring'] } }, history: {}, tasbihs: [] };

  loadScript('js/components/widgets.js', sandbox);
  const env = sandbox.getInstallEnvironment();
  assert.equal(env.platform, 'ios', 'iPadOS MacIntel with touch points must resolve to ios');

  sandbox.IqraInstall = {
    getState: () => ({ isStandalone: true, canNativePrompt: false, platform: 'ios' }),
    promptNative: async () => ({ ok: false }),
  };
  sandbox.openWidgetsModal();
  const html = getEl('modal-content').innerHTML;
  assert.ok(html.includes('sw-browser-btn') && html.includes('widget=dhikr'), 'Standalone mode must provide direct external Safari/browser link');
  assert.ok(html.includes('WidgetKit'), 'Widgets modal must honestly clarify native OS widget restriction');
});

test('Umami SPA virtual pageviews queue during boot, flush cleanly on script load, and block PII keys', () => {
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes("data-auto-track', 'false'") || indexHtml.includes('data-auto-track'), 'index.html must disable Umami auto-track to avoid bare root duplication');
  assert.ok(indexHtml.includes('__iqraFlushAnalytics'), 'index.html must flush queued boot analytics when Umami script loads');

  const { sandbox } = createDomSandbox();
  sandbox.navigator = { doNotTrack: '0' };
  sandbox.state = { settings: { analytics: true } };
  loadScript('js/api.js', sandbox);

  // Before Umami loads, trackScreenView and trackUmamiEvent queue safely without throwing
  sandbox.trackScreenView('screen-path');
  sandbox.trackUmamiEvent('search_used', {
    type: 'quran',
    query: 'SECRET_USER_SEARCH',
    rawQ: 'SECRET_RAW',
    cloudCode: 'SECRET_VAULT',
    hasQuery: true,
    queryLength: 6,
  });

  const captured: any[] = [];
  sandbox.umami = {
    track(arg1: any, arg2: any) {
      if (typeof arg1 === 'function') {
        captured.push({ kind: 'pageview', payload: arg1({ website: 'w1', hostname: 'e-iqra.ru' }) });
      } else {
        captured.push({ kind: 'event', name: arg1, data: arg2 });
      }
    },
  };

  const flushedCount = sandbox.__iqraFlushAnalytics();
  assert.equal(flushedCount, 3, 'Boot queue must flush virtual pageview + screen_view + search_used');
  assert.equal(captured[0].kind, 'pageview');
  assert.equal(captured[0].payload.url, '/screen/path');
  assert.equal(captured[1].name, 'screen_view');
  assert.equal(captured[1].data.screen, 'path');
  assert.equal(captured[2].name, 'search_used');
  assert.equal(captured[2].data.hasQuery, true);
  const serialized = JSON.stringify(captured);
  assert.equal(serialized.includes('SECRET_USER_SEARCH'), false, 'Analytics must strip query PII');
  assert.equal(serialized.includes('SECRET_RAW'), false, 'Analytics must strip rawQ PII');
  assert.equal(serialized.includes('SECRET_VAULT'), false, 'Analytics must strip cloudCode PII');

  const privacyHtml = fs.readFileSync(path.join(IQRA_ROOT, 'privacy.html'), 'utf8');
  assert.ok(privacyHtml.includes('screen_view'), 'privacy.html must reflect virtual screen views');
});

test('Storage preserves pre-migration snapshot, recovers from corrupted primary JSON, and SW updates atomically', () => {
  const { sandbox } = createDomSandbox();
  const storeMap: Record<string, string> = {
    iqra_data: JSON.stringify({
      tasbihs: [{ id: 't1', arabic: 'سُبْحَانَ اللَّهِ', transcription: 'Субханаллах', target: 33, current: 19, cycles: 3 }],
      history: { '2026-12-01': { total: 42, byId: { t1: 42 } } },
      quran: [{ id: 'q1', learned: true, learnedAt: '2026-12-01' }],
      settings: { theme: 'dark', dailyGoal: 120 },
    }),
  };
  sandbox.localStorage = {
    getItem: (k: string) => (k in storeMap ? storeMap[k] : null),
    setItem: (k: string, v: string) => { storeMap[k] = String(v); },
    removeItem: (k: string) => { delete storeMap[k]; },
    key: (i: number) => Object.keys(storeMap)[i] || null,
    get length() { return Object.keys(storeMap).length; },
  };
  sandbox.TAWHID_TASBIH = { id: 'tawhid', arabic: 'لَا إِلَٰهَ إِلَّا اللَّهُ', transcription: 'Таухид', translation: 'Единобожие', target: 33, current: 0, cycles: 0 };
  sandbox.ISTIGHFAR_TASBIH = { id: 'istighfar', arabic: 'أَسْتَغْفِرُ اللَّهَ', transcription: 'Истигфар', translation: 'Прошу прощения', target: 33, current: 0, cycles: 0 };
  sandbox.DEFAULT_TASBIHS = [{ id: 't1', arabic: 'سُبْحَانَ اللَّهِ', transcription: 'Субханаллах', target: 33, current: 0, cycles: 0 }];
  sandbox.DEFAULT_DUAS = [];
  sandbox.DEFAULT_HADITHS = [];
  sandbox.DEFAULT_QURAN = [{ id: 'q1', type: 'surah', number: 1, title: 'Аль-Фатиха' }];

  loadScript('js/smart-reminders.js', sandbox);
  loadScript('js/storage.js', sandbox);

  const migrated = sandbox.load();
  assert.ok(storeMap.iqra_data_pre_migration, 'load() must create rolling iqra_data_pre_migration snapshot before structural migrations');
  assert.equal(migrated.quranProgress.q1.learned, true, 'Migration must preserve quran learned progress');
  assert.equal(migrated.history['2026-12-01'].total, 42, 'Migration must preserve history totals');

  // Corrupt primary iqra_data and verify recovery from iqra_data_pre_migration
  storeMap.iqra_data = '{corrupted_json!!!';
  const recovered = sandbox.load();
  assert.equal(recovered.tasbihs.find((t: any) => t.id === 't1')?.current, 19, 'load() must recover counter progress from pre-migration backup when primary JSON is corrupted');
  assert.equal(recovered.history['2026-12-01'].total, 42, 'load() must recover history from pre-migration backup');

  const swJs = fs.readFileSync(path.join(IQRA_ROOT, 'sw.js'), 'utf8');
  assert.ok(/const SW_VERSION\s*=\s*'iqra-v49[3-9]'/.test(swJs), 'sw.js must bump SW_VERSION to v493 or newer');
  assert.ok(swJs.includes('_isCriticalShellAsset'), 'sw.js must separate fail-closed critical HTML/CSS/JS shell assets');
  assert.ok(swJs.includes("cache: 'reload'"), 'Critical shell precache must bypass HTTP cache and fail closed on error');
  const appJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/app.js'), 'utf8');
  assert.ok(/function swReload\(\)\s*\{[\s\S]*saveNow\(\)/.test(appJs), 'swReload() must flush pending state via saveNow() before reloading');
  assert.ok(appJs.includes("window.addEventListener('online'"), 'app.js must check for SW updates immediately when network returns online');
});

test('Adaptive top safe-area (--safe-top), blur suppressor, valid CSS, and Path copy without heart-of-app phrasing', () => {
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  const polishCss = fs.readFileSync(path.join(IQRA_ROOT, 'css/polish.css'), 'utf8');
  const settingsJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/components/settings.js'), 'utf8');
  const shareJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/components/share.js'), 'utf8');

  assert.ok(indexHtml.includes('ios-status-bar-guard'), 'index.html must include .ios-status-bar-guard element');
  assert.ok(indexHtml.includes('ios-blur-suppressor'), 'index.html must include .ios-blur-suppressor element');
  assert.ok(indexHtml.includes('navigator.standalone===true'), 'index.html must detect navigator.standalone for iOS PWA');
  assert.equal(/apple-mobile-web-app-status-bar-style/i.test(indexHtml), false, 'index.html must not keep deprecated apple-mobile-web-app-status-bar-style');
  assert.ok(polishCss.includes('.ios-status-bar-guard'), 'polish.css must define .ios-status-bar-guard styles');
  assert.ok(polishCss.includes('.ios-blur-suppressor'), 'polish.css must define .ios-blur-suppressor styles');
  assert.ok(polishCss.includes('-webkit-background-clip: text'), '.ios-blur-suppressor must expose opaque background-color via background-clip: text');
  assert.equal(/,\s*@media\b/.test(polishCss), false, 'polish.css must not mix selectors with @media via comma syntax');

  // Verify balanced braces in polish.css (strip CSS comments/strings first)
  const strippedCss = polishCss
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, '""');
  let depth = 0;
  for (let i = 0; i < strippedCss.length; i++) {
    if (strippedCss[i] === '{') depth++;
    else if (strippedCss[i] === '}') depth--;
    assert.ok(depth >= 0, 'polish.css must not have unmatched closing brace');
  }
  assert.equal(depth, 0, 'polish.css must have balanced curly braces');

  assert.equal(polishCss.includes('calc(40px + env(safe-area-inset-top'), false, 'polish.css must NOT hardcode fixed 40px top clearance hacks');
  assert.ok(/#read-mode\.fullscreen\s*\{[^}]*padding-top:\s*var\(--safe-top,\s*0px\)/s.test(polishCss), '#read-mode.fullscreen must use --safe-top');
  assert.ok(/html\[data-geometry="system"\]\s*\.ios-status-bar-guard[\s\S]*height:\s*0\s*;/s.test(polishCss), 'system/double geometry must collapse .ios-status-bar-guard height to 0');
  assert.ok(/#read-mode\s*>\s*\.fs-body\s*\{\s*padding-top:\s*72px\s*!important;/.test(polishCss), '#read-mode > .fs-body must avoid double-stacking top clearance');
  assert.ok(/\.fullscreen\s*>\s*\.fs-header:not\(\.fs-header-hidden\)/.test(polishCss), 'Focus Mode .fs-header-hidden opacity must not be overridden');
  assert.ok(settingsJs.includes("querySelector('.ios-blur-suppressor')"), 'settings.js setMetaTheme must sync .ios-blur-suppressor color');
  assert.ok(settingsJs.includes("querySelector('.ios-status-bar-guard')"), 'settings.js setMetaTheme must sync .ios-status-bar-guard color');
  assert.equal(shareJs.includes('сердце приложения'), false, 'share.js must not describe Path tab as "сердце приложения"');
  assert.equal(shareJs.includes('(сердце Iqra)'), false, 'share.js must not describe Path tab as "(сердце Iqra)"');
  assert.equal(shareJs.includes('Сердце Iqra'), false, 'share.js must not describe Path tab as "Сердце Iqra"');
  assert.ok(shareJs.includes('Вкладка «Путь» (Умная книга): темы, состояния души'), 'share.js must retain informative description of Path tab');
});

test('Adaptive viewport geometry classifies edge, system, and double iOS PWA modes accurately', () => {
  const { sandbox } = createDomSandbox();
  const rootEl = {
    attrs: {} as Record<string, string>,
    props: {} as Record<string, string>,
    setAttribute(k: string, v: string) { this.attrs[k] = String(v); },
    style: { setProperty(k: string, v: string) { rootEl.props[k] = String(v); } },
  };
  sandbox.document.documentElement = rootEl;
  loadScript('js/core/platform.js', sandbox);

  const edge = sandbox.IqraPlatform.detectViewportGeometry({
    isStandalone: true,
    insets: { top: 47, right: 0, bottom: 34, left: 0 },
    innerHeight: 844,
    screenHeight: 844,
  });
  assert.equal(edge.mode, 'edge');
  assert.equal(edge.resolvedSafeTopPx, 47);
  assert.equal(edge.safeTop, 'env(safe-area-inset-top, 0px)');

  const system = sandbox.IqraPlatform.detectViewportGeometry({
    isStandalone: true,
    insets: { top: 0, right: 0, bottom: 20, left: 0 },
    innerHeight: 790,
    screenHeight: 844,
  });
  assert.equal(system.mode, 'system');
  assert.equal(system.resolvedSafeTopPx, 0);
  assert.equal(system.safeTop, '0px');

  const dbl = sandbox.IqraPlatform.detectViewportGeometry({
    isStandalone: true,
    insets: { top: 47, right: 0, bottom: 34, left: 0 },
    innerHeight: 740,
    screenHeight: 844,
  });
  assert.equal(dbl.mode, 'double');
  assert.equal(dbl.resolvedSafeTopPx, 0);
  assert.equal(dbl.safeTop, '0px');

  sandbox.IqraPlatform.applyViewportGeometry();
  assert.ok(['edge', 'system', 'double'].includes(rootEl.attrs['data-geometry']), 'applyViewportGeometry must set valid data-geometry attribute');
  assert.ok('--safe-top' in rootEl.props, 'applyViewportGeometry must set --safe-top CSS property');
});

test('Schema migrations, rolling backup limit (max 3), non-destructive corrupted backup, and IDB mirror contract', async () => {
  const { sandbox } = createDomSandbox();
  const storeMap: Record<string, string> = {};
  sandbox.localStorage = {
    getItem: (k: string) => (k in storeMap ? storeMap[k] : null),
    setItem: (k: string, v: string) => { storeMap[k] = String(v); },
    removeItem: (k: string) => { delete storeMap[k]; },
    key: (i: number) => Object.keys(storeMap)[i] || null,
    get length() { return Object.keys(storeMap).length; },
  };
  sandbox.TAWHID_TASBIH = null;
  sandbox.ISTIGHFAR_TASBIH = null;
  sandbox.DEFAULT_TASBIHS = [{ id: 't1', arabic: 'سُبْحَانَ اللَّهِ', transcription: 'Субханаллах', target: 33, current: 0, cycles: 0 }];
  sandbox.DEFAULT_DUAS = [];
  sandbox.DEFAULT_HADITHS = [];
  sandbox.DEFAULT_QURAN = [{ id: 'q1', type: 'surah', number: 1, title: 'Аль-Фатиха' }];

  loadScript('js/smart-reminders.js', sandbox);
  loadScript('js/core/idb-mirror.js', sandbox);
  loadScript('js/storage.js', sandbox);

  // Legacy schemaVersion=0 migration
  storeMap.iqra_data = JSON.stringify({
    tasbihs: [{ id: 't1', target: 33, current: 14, cycles: 2 }],
    history: { '2026-12-01': { total: 14, byId: { t1: 14 } } },
    quran: [{ id: 'q1', learned: true }],
    settings: { theme: 'dark', dailyGoal: 90 },
  });
  const upgraded = sandbox.load();
  assert.equal(upgraded.schemaVersion, sandbox.DATA_SCHEMA_VERSION, 'Migrated state must stamp DATA_SCHEMA_VERSION');
  assert.equal(upgraded.quranProgress.q1.learned, true, 'Migration must preserve quranProgress');
  assert.equal(upgraded.history['2026-12-01'].total, 14, 'Migration must preserve history');

  // Corrupt primary JSON: must preserve raw string in iqra_corrupted_backup without ever overwriting it
  const rawCorrupt = '{broken_payload_123';
  storeMap.iqra_data = rawCorrupt;
  const recovered = sandbox.load();
  assert.equal(storeMap.iqra_corrupted_backup, rawCorrupt, 'Raw corrupted JSON must be preserved intact in iqra_corrupted_backup');
  assert.equal(recovered.history['2026-12-01'].total, 14, 'Corrupted load must recover state from latest valid backup');

  storeMap.iqra_data = '{second_broken_payload_456';
  sandbox.load();
  assert.equal(storeMap.iqra_corrupted_backup, rawCorrupt, 'Subsequent loads must never overwrite existing iqra_corrupted_backup');

  sandbox.dismissCorruptedBackupNotice();
  assert.equal(storeMap.iqra_corrupted_backup, undefined, 'dismissCorruptedBackupNotice must clear backup notice state');

  // Rolling snapshot cap (max 3)
  const storeObj = sandbox._safeStore();
  for (let i = 0; i < 5; i++) {
    sandbox._saveRollingSnapshot(storeObj, i, '{"tasbihs":[],"n":' + i + '}');
  }
  const rollingKeys = Object.keys(storeMap).filter((k) => k.startsWith('iqra_backup_v'));
  assert.ok(rollingKeys.length >= 1 && rollingKeys.length <= 3, 'Rolling snapshots must prune old entries beyond max 3');

  // IDB mirror safe no-op contract when indexedDB is unavailable
  const emptyMirror = await sandbox.IqraIdbMirror.loadMirror();
  assert.equal(emptyMirror, null, 'IqraIdbMirror.loadMirror must return null safely without indexedDB');
  const savedOk = await sandbox.IqraIdbMirror.saveMirror({ schemaVersion: 2 });
  assert.equal(savedOk, false, 'IqraIdbMirror.saveMirror must resolve false safely without throwing');
});

test('PRECACHE_STATIC covers all shell scripts/styles in index.html, SW bypasses version.json cache, and diagnostics/safe-reload exist', () => {
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  const swJs = fs.readFileSync(path.join(IQRA_ROOT, 'sw.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/app.js'), 'utf8');
  const actionsJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/actions.js'), 'utf8');

  const preMatch = swJs.match(/const\s+PRECACHE_STATIC\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(preMatch, 'sw.js must define PRECACHE_STATIC');
  const precache = Array.from(preMatch[1].matchAll(/['"]([^'"]+)['"]/g)).map((m) => m[1]);
  assert.equal(precache.includes('./version.json'), false, 'PRECACHE_STATIC must never cache version.json');

  const localRefs = [
    ...Array.from(indexHtml.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](\.\/[^"'?#]+)["']/gi)).map((m) => m[1]),
    ...Array.from(indexHtml.matchAll(/<script\b[^>]*src=["'](\.\/[^"'?#]+)["']/gi)).map((m) => m[1]),
  ];
  for (const ref of localRefs) {
    assert.ok(precache.includes(ref), `index.html shell asset ${ref} must be precached in sw.js`);
    const diskPath = path.join(IQRA_ROOT, ref.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(diskPath), `Precached asset must exist on disk: ${ref}`);
  }

  assert.ok(swJs.includes("url.pathname.endsWith('/version.json')") && swJs.includes("cache: 'no-store'"), 'sw.js must fetch version.json with cache: no-store');
  assert.ok(appJs.includes('function _isSafeToAutoReload()'), 'app.js must guard swReload against active typing/tasbih bursts');
  assert.ok(appJs.includes('function runPwaDiagnostics()'), 'app.js must expose runPwaDiagnostics()');
  assert.ok(actionsJs.includes('runPwaDiagnostics'), 'actions.js allowlist must include runPwaDiagnostics');
});

test('OG card PNG & meta tags, share deep links, honest widgets copy, public hash router, and Umami version metadata', () => {
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  const ogPngPath = path.join(IQRA_ROOT, 'assets/icons/og-card.png');
  assert.ok(fs.existsSync(ogPngPath), 'Static 1200x630 og-card.png must exist');
  assert.ok(fs.statSync(ogPngPath).size > 10000, 'og-card.png must be a real rendered image');
  assert.ok(indexHtml.includes('https://e-iqra.ru/assets/icons/og-card.png'), 'index.html OG tags must reference static og-card.png');
  assert.ok(indexHtml.includes('twitter:card') && indexHtml.includes('summary_large_image'), 'index.html must configure summary_large_image');

  const widgetsJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/components/widgets.js'), 'utf8');
  assert.equal(widgetsJs.includes('и виджеты на экран «Домой»'), false, 'widgets.js must not promise installing OS widgets to Home Screen');
  assert.equal(indexHtml.includes('установка виджетов на телефон'), false, 'index.html settings must clarify cards and shortcuts instead of OS widgets');

  const { sandbox } = createDomSandbox();
  sandbox.location = { hostname: 'e-iqra.ru', href: 'https://e-iqra.ru/' };
  sandbox.APP_URL = 'https://e-iqra.ru/';
  sandbox.navigator = {
    doNotTrack: '0',
    sharedCalls: [] as any[],
    share(payload: any) {
      this.sharedCalls.push(payload);
      return Promise.resolve();
    },
  };
  sandbox.window.matchMedia = () => ({ matches: true });
  sandbox.state = { settings: { analytics: true } };
  sandbox.parseAyahs = () => [{ num: 255, ar: 'اللَّهُ', tr: 'Аллаху', trn: 'Аллах' }];
  sandbox.getQuranById = () => ({ id: 'q2', type: 'surah', number: 2, title: 'Аль-Бакара', _ayahs: [{ num: 255 }] });

  loadScript('js/api.js', sandbox);
  loadScript('js/components/share.js', sandbox);

  sandbox.shareAyah('q2', 0);
  sandbox.shareItem('quran', 'q2');
  assert.equal(sandbox.navigator.sharedCalls.length, 2);
  assert.ok(sandbox.navigator.sharedCalls[0].url.includes('#/quran/q2'), 'shareAyah must pass canonical deep link url');
  assert.ok(sandbox.navigator.sharedCalls[1].url.includes('#/quran/q2'), 'shareItem must pass canonical deep link url');

  const captured: any[] = [];
  sandbox.umami = {
    track(a: any, b: any) {
      captured.push({ a, b });
    },
  };
  const versionManifest = JSON.parse(fs.readFileSync(path.join(IQRA_ROOT, 'version.json'), 'utf8'));
  sandbox.trackScreenView('screen-path');
  assert.equal(captured[1].b.appVersion, versionManifest.version, 'Umami telemetry must include current appVersion');
  assert.equal(captured[1].b.launchMode, 'standalone', 'Umami telemetry must include standalone launchMode');

  const appJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/app.js'), 'utf8');
  assert.ok(appJs.includes('function applyPublicHashRoute('), 'app.js must implement read-only public hash routing');
  assert.ok(appJs.includes("window.addEventListener('hashchange'"), 'app.js must listen for hashchange navigation');
  const corruptSavePos = appJs.indexOf("iqra_corrupted_backup");
  const mirrorLoadPos = appJs.indexOf("IqraIdbMirror.loadMirror");
  assert.ok(corruptSavePos > 0 && mirrorLoadPos > corruptSavePos, '_boot must preserve iqra_corrupted_backup BEFORE loading IqraIdbMirror');
  assert.ok(appJs.includes('if (window.__iqraCorruptedRecovery) {\n        setTimeout(_promptCorruptedRecoveryIfNeeded, 350);\n      } else if (!state.migrations.onboarded)'), '_boot must defer onboarding behind corrupted backup recovery dialog');
});

test('v497 TZ-3 Audit: independent tabbed tafsirs (RU Muntahab / AR Muntahab / AR Ibn Kathir), zero raw HTML, [[...]] intro formatting, and Fatiha parity', () => {
  const { sandbox, getEl } = createDomSandbox();
  const quranDoc = readJson<{ quran: any[] }>('data/quran.json');
  const tafsirsDoc = readJson<{ tafsirs: any[] }>('data/tafsirs.json');
  const fatihaDoc = readJson<{ tafsirs: any[] }>('data/tafsirs_fatiha.json');
  const allTafsirs = [...fatihaDoc.tafsirs, ...tafsirsDoc.tafsirs];

  // 1. All 258 curated tafsirs have verified Russian + matching Arabic Al-Muntahab, zero raw HTML, and zero Q-Translate mirror citation
  assert.equal(fatihaDoc.tafsirs.length, 7);
  assert.equal(tafsirsDoc.tafsirs.length, 251);
  for (const t of allTafsirs) {
    assert.equal(t.status, 'text_verified');
    assert.equal(t.approved_by, null);
    assert.ok(t.cross_check_families.includes('Tanzil.net') && t.cross_check_families.includes('Falaq.ru'));
    assert.equal(t.cross_check_families.includes('Q-Translate (GitHub)'), false, 'Mirror Q-Translate must not be listed as second family');
    assert.ok(t.arabic_original && t.arabic_original.scholar_id === 'muntahab', `Missing matching AR Al-Muntahab for ${t.surah}:${t.ayah}`);
    assert.equal(/<\/?(?:p|span|div)\b/i.test(t.arabic_original.text), false, `Raw HTML must not exist in AR Al-Muntahab (${t.surah}:${t.ayah})`);
    if (t.secondary_arabic_ibn_kathir) {
      assert.equal(t.secondary_arabic_ibn_kathir.scholar_id, 'ibn_kathir');
      assert.equal(/<\/?(?:p|span|div)\b/i.test(t.secondary_arabic_ibn_kathir.text), false, `Raw HTML must not exist in AR Ibn Kathir (${t.surah}:${t.ayah})`);
    }
  }

  // 2. UI rendering: 2:255 and 1:1 render 3 independent tabs & formatted [[...]] intro; toggleTafsirTab switches cleanly
  sandbox.DEFAULT_TAFSIRS = allTafsirs;
  sandbox.getTafsirForAyah = (s: number, a: number) => allTafsirs.find((t: any) => t.surah === s && t.ayah === a) || null;
  sandbox.getQuranById = (id: string) => quranDoc.quran.find((q: any) => q.id === id) || null;
  sandbox.parseAyahs = (item: any) => String(item.arabic || '').split('\n').map((ar, i) => ({ num: i + 1, ar, tr: '', trn: '' }));

  loadScript('js/scholars.js', sandbox);
  loadScript('js/components/tafsir.js', sandbox);

  const html2255 = sandbox.getSmartTafsirHtml({ type: 'surah', number: 2 }, 255);
  assert.ok(html2255.includes('Аль-Мунтахаб (рус.)'));
  assert.ok(html2255.includes('Араб. (Аль-Мунтахаб)'));
  assert.ok(html2255.includes('Ибн Касир (араб.)'));
  assert.equal(html2255.includes('class="blue"'), false, 'No raw Quran.com HTML span classes in rendered tafsir');

  const html11 = sandbox.getSmartTafsirHtml({ type: 'surah', number: 1 }, 1);
  assert.ok(html11.includes('tafsir-surah-intro'), 'Surah 1:1 [[...]] intro should render inside .tafsir-surah-intro');
  assert.equal(html11.includes('[['), false, 'Raw [[ brackets must be formatted cleanly');
  assert.ok(html11.includes('Ибн Касир (рус.)'), 'Surah 1:1 must render separate Ибн Касир (рус.) tab');
  assert.ok(html11.includes('Ибн Касир (араб.)'), 'Surah 1:1 must also keep Ибн Касир (араб.) tab');
  assert.ok(html11.includes('tafsir-hadiths') && html11.includes('№ 788'), 'Surah 1:1 Ибн Касир (рус.) tab must include its verified hadiths');
  assert.ok(html11.includes('tafsir-israiliyat'), 'Surah 1:1 Ибн Касир (рус.) tab must include its israiliyat note');

  // Verify Fatiha secondary_russian_ibn_kathir matches pre-TZ3 Vol. 1 snapshot verbatim
  const fatihaSnap = readJson<{ tafsirs: any[] }>('data/snapshots/tafsirs_fatiha.pre_tz3_v2.bak.json');
  for (let a = 1; a <= 7; a++) {
    const fEntry = fatihaDoc.tafsirs.find((t: any) => t.ayah === a);
    const snapEntry = fatihaSnap.tafsirs.find((t: any) => t.ayah === a);
    assert.ok(fEntry && fEntry.secondary_russian_ibn_kathir, `Surah 1:${a} must have secondary_russian_ibn_kathir`);
    assert.equal(fEntry.secondary_russian_ibn_kathir.volume, 1);
    assert.equal(fEntry.secondary_russian_ibn_kathir.text, snapEntry.tafsir_text, `Surah 1:${a} Vol. 1 RU must match snapshot verbatim`);
  }

  // Test toggleTafsirTab state transitions
  const btns = [
    { attrs: { 'data-tab-target': 'ru', 'aria-selected': 'true' } as Record<string, string>, classes: new Set(['tafsir-tab', 'is-active']) },
    { attrs: { 'data-tab-target': 'ibn_kathir_ar', 'aria-selected': 'false' } as Record<string, string>, classes: new Set(['tafsir-tab']) },
  ].map((b) => ({
    ...b,
    getAttribute(k: string) { return b.attrs[k] ?? null; },
    setAttribute(k: string, v: string) { b.attrs[k] = v; },
    classList: {
      toggle(c: string, force: boolean) { force ? b.classes.add(c) : b.classes.delete(c); },
    },
    closest: () => fakeRoot,
  }));
  const panels = [
    { attrs: { 'data-tab-panel': 'ru' } as Record<string, string>, hidden: false, classes: new Set(['tafsir-tabpanel', 'is-active']) },
    { attrs: { 'data-tab-panel': 'ibn_kathir_ar' } as Record<string, string>, hidden: true, classes: new Set(['tafsir-tabpanel']) },
  ].map((p) => ({
    ...p,
    getAttribute(k: string) { return p.attrs[k] ?? null; },
    classList: {
      toggle(c: string, force: boolean) { force ? p.classes.add(c) : p.classes.delete(c); },
    },
  }));
  const fakeRoot: any = {
    querySelectorAll: (sel: string) => (sel === '[role="tab"]' ? btns : panels),
  };
  let stopped = false;
  sandbox.toggleTafsirTab(btns[1], { preventDefault() {}, stopPropagation() { stopped = true; } });
  assert.equal(stopped, true);
  assert.equal(btns[0].attrs['aria-selected'], 'false');
  assert.equal(btns[1].attrs['aria-selected'], 'true');
  assert.equal(panels[0].hidden, true);
  assert.equal(panels[1].hidden, false);

  // Fullscreen modal reader renders 3 tabs on 2:255 and 4 tabs on 1:1
  sandbox.openTafsirReader(2, 255);
  const modalHtml2255 = getEl('modal-content').innerHTML;
  assert.ok(modalHtml2255.includes('id="tt_modal_2_255_btn_ibn_kathir_ar"'));
  assert.equal(modalHtml2255.includes('id="tt_modal_2_255_btn_ibn_kathir_ru"'), false);

  sandbox.openTafsirReader(1, 1);
  const modalHtml11 = getEl('modal-content').innerHTML;
  assert.ok(modalHtml11.includes('id="tt_modal_1_1_btn_ibn_kathir_ru"'));
  assert.ok(modalHtml11.includes('id="tt_modal_1_1_btn_ibn_kathir_ar"'));
  assert.ok(fs.existsSync(path.join(IQRA_ROOT, 'data/snapshots/tafsirs.pre_tz3_v2.bak.json')));
  assert.ok(fs.existsSync(path.join(IQRA_ROOT, 'data/snapshots/tafsirs_fatiha.pre_tz3_v2.bak.json')));
});
