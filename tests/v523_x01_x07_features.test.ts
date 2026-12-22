import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const readJson = (rel: string) => JSON.parse(read(rel));

const advTools = require('../js/components/advanced-tools.js');

test('X01-X07 datasets: schemas, counts, FSEM exclusion, Sahih/Hasan grades, zero markup/banned copy', () => {
  const mushaf = readJson('data/mushaf_meta.json');
  assert.equal(mushaf.juzs.length, 30, 'mushaf_meta must have 30 juzs');
  assert.equal(mushaf.hizbQuarters.length, 240, 'mushaf_meta must have 240 hizb quarters');
  assert.equal(mushaf.pages.length, 604, 'mushaf_meta must have 604 pages');
  assert.deepEqual(mushaf.pages[0], [1, 1]);
  assert.deepEqual(mushaf.juzs[29], [78, 1]);

  const mut = readJson('data/mutashabihat.json');
  const mutKeys = Object.keys(mut.entries || {});
  assert.ok(mutKeys.length >= 900, `Expected >= 900 mutashabihat keys, got ${mutKeys.length}`);

  const wbw = readJson('data/wbw_roots.json');
  assert.equal(wbw.roots.length, 1651, 'wbw_roots must contain 1651 roots');
  assert.ok(wbw.verses['1:1'] && wbw.verses['1:1'].length === 4, '1:1 must align 4 words');
  assert.ok(wbw.verses['1:2'] && wbw.verses['1:2'].length === 4, '1:2 must align 4 words');
  assert.ok(!/мунтахаб|muntahab|сверено с независимыми/i.test(JSON.stringify(wbw)));

  const hisn = readJson('data/hisn_adhkar.json');
  assert.equal(hisn.chapters.length, 5, 'hisn_adhkar must have 5 chapters');
  let totalItems = 0;
  for (const ch of hisn.chapters) {
    for (const it of ch.items) {
      totalItems += 1;
      assert.ok(it.arabic && it.translation && it.source, `hisn item ${it.id} missing fields`);
      assert.match(String(it.grade || ''), /^(Сахих|Хасан)/, `hisn item ${it.id} must be Sahih or Hasan`);
      assert.ok(!/\\n\/\.\.\./.test(it.translation), `hisn item ${it.id} has uncleaned source markup`);
      if (it.id === 'as_istighfar') {
        assert.ok(!/сивак/i.test(it.translation), 'as_istighfar must not contain mismatched siwak translation');
      }
    }
  }
  assert.equal(totalItems, 30, 'hisn_adhkar must have 30 verified items');

  const asbab = readJson('data/asbab_nuzul.json');
  assert.deepEqual(asbab.excludedSurahs, [3, 4, 5, 6, 7, 8]);
  const asbabKeys = Object.keys(asbab.entries || {});
  assert.equal(asbabKeys.length, 12, 'asbab_nuzul must cover 12 verses');
  for (const vk of asbabKeys) {
    const surahNum = Number(vk.split(':')[0]);
    assert.equal([3, 4, 5, 6, 7, 8].includes(surahNum), false, `FSEM violation: ${vk} belongs to excluded Surah`);
  }
});

test('X01-X07 pure helpers: mushaf coords, khatm udhr, diff, 1-based WBW alignment, weak spots, hisn, sabaq', () => {
  const mushaf = readJson('data/mushaf_meta.json');
  assert.deepEqual(advTools.getJuzStart(mushaf, 30), { juz: 30, surah: 78, ayah: 1 });
  assert.deepEqual(advTools.getHizbStart(mushaf, 2), { hizb: 2, quarterIndex: 4, surah: 2, ayah: 75 });
  assert.deepEqual(advTools.getPageStart(mushaf, 1), { page: 1, surah: 1, ayah: 1 });
  assert.equal(advTools.findPageForAyah(mushaf, 2, 255) >= 40, true);

  const plan = advTools.calcKhatmDailyPlan({ targetDays: 30, currentPage: 10, paused: false, completedPages: [1, 2, 2] });
  assert.equal(plan.completedCount, 2);
  assert.equal(plan.pagesPerDay, Math.ceil(602 / 30));

  const paused = advTools.toggleUdhrState({ targetDays: 30, currentPage: 5, completedPages: [1] }, true, 'Узр', 123456);
  assert.equal(paused.paused, true);
  assert.equal(paused.pausedAt, 123456);
  assert.deepEqual(paused.completedPages, [1]);

  const diff = advTools.computeMutashabihatDiff(
    'ذَٰلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ',
    'ذَٰلِكَ الْكِتَابُ لَا شَكَّ فِيهِ'
  );
  assert.equal(diff.tokensA.some((t: any) => t.diff && /رَيْبَ/.test(t.text)), true);
  assert.equal(diff.tokensB.some((t: any) => t.diff && /شَك/.test(t.text)), true);

  const wbw = readJson('data/wbw_roots.json');
  const w0 = advTools.alignWbwWordAt(wbw, '1:1', 0);
  const w1 = advTools.alignWbwWordAt(wbw, '1:1', 1);
  assert.ok(w0 && w0.root && w0.freq > 0, '1:1 word 0 must resolve non-empty 1-based root');
  assert.ok(w1 && w1.root === 'أ ل ه' || (w1 && w1.freq > 2000), '1:1 word 1 (Allah) must resolve divine root accurately');

  const m1 = advTools.toggleWeakWordInMap({}, 'q1:0', 2, 999);
  assert.equal(m1.added, true);
  assert.deepEqual(m1.words, [2]);
  const m2 = advTools.toggleWeakWordInMap(m1.map, 'q1:0', 2, 1000);
  assert.equal(m2.added, false);
  assert.equal(m2.map['q1:0'], undefined);

  const step1 = advTools.stepHisnCounter(2, 3);
  assert.deepEqual(step1, { nextDone: 3, target: 3, completed: true });

  const share = advTools.buildSabaqSharePayload(112, 'Аль-Ихлас', 0, 'audio/mp4');
  assert.ok(share.filename.endsWith('.m4a'));
  assert.ok(share.title.includes('112'));

  assert.equal(advTools.isSurahFsemExcluded(2), false);
  assert.equal(advTools.isSurahFsemExcluded(3), true);
  assert.equal(advTools.isSurahFsemExcluded(8), true);
  assert.equal(advTools.isSurahFsemExcluded(9), false);
});

test('E2EE vault merge & sanitizeSettings preserve khatmPlan, adabPrefs, hifzWeakSpots, and eink theme', () => {
  const vault = require('../js/core/crypto-vault.js');
  const a = {
    settings: {
      theme: 'eink',
      khatmPlan: { targetDays: 40, currentPage: 12, paused: true, pausedReason: 'Узр', pausedAt: 500, completedPages: [1, 2] },
      adabPrefs: { silenceMode: true, preEinkTheme: 'dark' }
    },
    hifzWeakSpots: { 'q1:0': { words: [1, 3], updatedAt: 100 } }
  };
  const b = {
    settings: {
      theme: 'light',
      khatmPlan: { targetDays: 30, currentPage: 20, paused: false, pausedReason: '', pausedAt: 0, completedPages: [2, 3] },
      adabPrefs: { silenceMode: false, preEinkTheme: 'light' }
    },
    hifzWeakSpots: { 'q1:0': { words: [2], updatedAt: 200 }, 'q2:1': { words: [0], updatedAt: 150 } }
  };
  const merged = vault.mergeSnapshots(a, b);
  assert.equal(merged.settings.theme, 'eink');
  assert.deepEqual(merged.settings.khatmPlan.completedPages, [1, 2, 3]);
  assert.equal(merged.settings.khatmPlan.currentPage, 20);
  assert.equal(merged.settings.adabPrefs.silenceMode, true);
  assert.deepEqual(merged.hifzWeakSpots['q1:0'].words, [2]);
  assert.deepEqual(merged.hifzWeakSpots['q2:1'].words, [0]);

  const sandbox: any = {
    console,
    Math,
    Date,
    Object,
    Array,
    String,
    Number,
    JSON,
    Set,
    RegExp,
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], documentElement: { setAttribute() {}, style: {} } },
    window: null
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(read('js/architecture.js'), sandbox, { filename: 'js/architecture.js' });
  const helpBox = sandbox;
  vm.runInNewContext(read('js/components/help-center.js'), helpBox, { filename: 'js/components/help-center.js' });
  const cov = helpBox.IqraHelp.validateHelpCoverage(['F01','F02','F03','F04','F05','F06','F07','F08','F09','F10','F11','F12','F13','F14','F15','F16','F17','X01','X02','X03','X04','X05','X06','X07']);
  assert.equal(cov.ok, true, 'Help coverage for F01-F17 + X01-X07 failed: ' + cov.errors.join('; '));
});

test('Zero-regression & contracts: v522 top bars intact, all X01-X07 actions allowlisted, no banned branding', () => {
  const polish = read('css/polish.css');
  assert.match(polish, /\.adab-curtain\s*\{[^}]*z-index:\s*65;/);
  assert.match(polish, /\.screen\s*>\s*\.header,\s*\.screen\s*>\s*\.header\.dash-header,\s*#read-mode\s*>\s*\.fs-header\s*\{[\s\S]*?backdrop-filter:\s*none\s*!important;/);

  const tokens = read('css/tokens.css');
  assert.match(tokens, /\[data-theme="eink"\]/);

  const actions = read('js/actions.js');
  for (const name of [
    'openMushafNavModal', 'switchMushafNavTab', 'jumpToMushafSpot', 'updateKhatmTargetDays',
    'markKhatmPageDone', 'toggleKhatmUdhr', 'openMutashabihatModal', 'toggleReaderWbwMode',
    'openWbwWordInspector', 'addWbwRootToSrs', 'toggleSabaqWeakWord', 'shareSabaqToTeacher',
    'openGuidedAdhkarModal', 'switchHisnCategory', 'tapHisnStep', 'prevHisnStep', 'nextHisnStep',
    'toggleAdabSilence', 'toggleAdabCurtain', 'toggleAdabEink', 'openAdabInfoModal', 'jumpTafsirAsbabTab'
  ]) {
    assert.ok(actions.includes(`'${name}'`), `actions.js missing ${name}`);
  }
});
