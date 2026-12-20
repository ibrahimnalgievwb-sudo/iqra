import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v514 data: ru_abu_adel.json has 114 surahs and 6236 verbatim ayahs', () => {
  const doc = JSON.parse(read('data/translations/ru_abu_adel.json'));
  const keys = Object.keys(doc.surahs || {});
  assert.equal(keys.length, 114);
  let total = 0;
  for (const k of keys) {
    assert.ok(Array.isArray(doc.surahs[k]));
    total += doc.surahs[k].length;
  }
  assert.equal(total, 6236);
  assert.match(String(doc.translator || ''), /Абу Адель/i);
});

test('v514 data: hadiths_extra.json has 20 verified Sahih al-Bukhari RU+AR hadiths', () => {
  const doc = JSON.parse(read('data/hadiths_extra.json'));
  assert.equal(doc.hadiths.length, 20);
  for (const h of doc.hadiths) {
    assert.ok(h.arabic && h.arabic.length > 5);
    assert.ok(h.translation && h.translation.length > 10);
    assert.match(String(h.source || ''), /аль-Бухари/i);
    assert.match(String(h.grade || ''), /сахих/i);
  }
});

test('v514 FSEM compliance: zero banned patterns or numbers in runtime files', () => {
  const banned = [
    /тафсир\s+ас-саади/i,
    /№\s*516[012]/,
    /издание\s+китаб/i,
    /издание\s+нур/i,
    /проверено\s*\(том\s*1\)/i,
    /памятка\s+об\s+исраилят/i,
  ];
  const targets = [
    'index.html',
    'css/tokens.css',
    'css/polish.css',
    'js/components/authenticity.js',
    'js/components/audio.js',
    'js/components/hadith.js',
    'js/components/dua.js',
    'js/components/tafsir.js',
    'js/components/memorize.js',
    'js/components/reader.js',
    'js/components/share.js',
    'js/core/srs.js',
    'data/translations/ru_abu_adel.json',
    'data/hadiths_extra.json',
  ];
  for (const rel of targets) {
    const content = read(rel);
    for (const rx of banned) {
      assert.equal(rx.test(content), false, `Banned pattern ${rx} matched in ${rel}`);
    }
  }
});

test('v514 authenticity.js: Dalil validator rejects empty/short/unconfirmed reports', () => {
  const src = read('js/components/authenticity.js');
  assert.ok(!src.includes('#i-close'), 'must use valid #i-x icon');
  assert.ok(!src.includes('{ sheet: true }'), 'must use variant: sheet');
  const sandbox: any = { window: {}, state: { errorReports: [] } };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(src, sandbox);
  const validate = sandbox.window.__iqraAuthValidate;
  assert.equal(typeof validate, 'function');

  assert.ok(validate({ entity: '2:255', dalilSource: '', dalilLocator: '', description: 'очень коротко', confirmed: false }).length >= 3);
  assert.ok(validate({ entity: '2:255', dalilSource: 'Мусхаф Медины', dalilLocator: '2:255', description: 'достаточно длинное описание расхождения', confirmed: false }).length === 1);
  assert.equal(
    validate({ entity: '2:255', dalilSource: 'Мусхаф Медины', dalilLocator: 'Сура 2, аят 255', description: 'Обнаружено расхождение в огласовке указанного слова.', confirmed: true }).length,
    0
  );
});

test('v514 audio.js: locked strictly at 1.0x speed, 3 verified reciters, A-B loop & offline cache', () => {
  const src = read('js/components/audio.js');
  assert.ok(!src.includes('#i-close'), 'must use valid #i-x icon');
  assert.ok(src.includes('ar.alafasy'));
  assert.ok(src.includes('ar.husary'));
  assert.ok(src.includes('ar.minshawi'));
  assert.ok(!src.includes('ar.husarymuallim'), '403 reciter excluded');
  assert.ok(!src.includes('ar.abdulbasitmurattal'), '403 reciter excluded');
  assert.match(src, /playbackRate\s*=\s*1(\.0)?\b/);
  assert.ok(!/playbackRate\s*=\s*(?!1\b)[\d.]+/.test(src), 'playbackRate must never deviate from 1.0');
  assert.ok(src.includes('iqra-audio-v1'));
});

test('v514 srs.js: SM-2 intervals, ease floor, 15 canonical Sajdah locations, 6 Waqf signs', () => {
  const sandbox: any = { window: {}, state: { srsCards: {}, settings: {} } };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(read('js/core/srs.js'), sandbox);
  const { IqraSRS, IqraMushafMeta } = sandbox.window;

  const t0 = 1_700_000_000_000;
  const c1 = IqraSRS.nextReview(null, 4, t0);
  assert.equal(c1.reps, 1);
  assert.equal(c1.interval, 1);
  const c2 = IqraSRS.nextReview(c1, 4, t0);
  assert.equal(c2.reps, 2);
  assert.equal(c2.interval, 3);
  const c3 = IqraSRS.nextReview(c2, 4, t0);
  assert.equal(c3.reps, 3);
  assert.equal(c3.interval, Math.round(3 * c2.ease));
  const cFail = IqraSRS.nextReview(c3, 1, t0);
  assert.equal(cFail.reps, 0);
  assert.equal(cFail.interval, 1);
  let low = c1;
  for (let i = 0; i < 15; i++) low = IqraSRS.nextReview(low, 1, t0);
  assert.ok(low.ease >= 1.3);

  assert.equal(Object.keys(IqraMushafMeta.SAJDAH_AYAHS).length, 15);
  assert.equal(IqraMushafMeta.isSajdahAyah(96, 19), true);
  assert.equal(IqraMushafMeta.isSajdahAyah(1, 1), false);
  assert.equal(Object.keys(IqraMushafMeta.WAQF_SIGNS).length, 6);
  assert.ok(IqraMushafMeta.detectWaqfSigns('قُلْ هُوَ اللَّهُ أَحَدٌ ۗ').length === 1);
});

test('v514 P3 theme, persistence, share studio, and draft flags safety', () => {
  assert.match(read('css/tokens.css'), /\[data-theme="sepia"\]/);
  assert.match(read('js/components/settings.js'), /'sepia'/);
  assert.match(read('js/storage.js'), /tadabburNotes/);
  assert.match(read('js/core/crypto-vault.js'), /tadabburNotes/);
  assert.match(read('js/components/share.js'), /'9:16'/);
  assert.match(read('js/components/share.js'), /'1:1'/);
  assert.match(read('js/components/share.js'), /'16:9'/);
  assert.match(read('js/components/share.js'), /أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ/);

  const ff = read('js/core/feature-flags.js');
  assert.match(ff, /prayerTimes\s*:\s*false/);
  assert.match(ff, /qibla\s*:\s*false/);
});
