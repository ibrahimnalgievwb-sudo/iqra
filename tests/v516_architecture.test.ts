import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

test('v516 architecture: arch-audit.mjs passes with zero contract errors', () => {
  const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts/arch-audit.mjs')], {
    encoding: 'utf8',
    cwd: ROOT
  });
  assert.ok(out.includes('ARCHITECTURE AUDIT PASSED'));
});

test('v516 architecture: IqraSync preserves tadabburNotes, srsCards, errorReports, and quranTranslator losslessly', () => {
  const arch = require(path.join(ROOT, 'js/architecture.js'));
  const local = {
    updatedAt: 1000,
    errorReports: [{ id: 'er_1', date: '2026-12-20', entity: 'Сура 1:1', description: 'локальный черновик с далилем' }],
    srsCards: {
      'q1:0': { interval: 3, ease: 2.5, due: 2000, reps: 1 },
      'q1:1': { interval: 10, ease: 2.6, due: 9000, reps: 4 }
    },
    tadabburNotes: { 'q1:0': 'Размышление локальное' },
    settings: { theme: 'sepia', quranTranslator: 'abuadel', updatedAt: 1000 }
  };
  const remote = {
    updatedAt: 2000,
    errorReports: [
      { id: 'er_1', date: '2026-12-20', entity: 'Сура 1:1', description: 'дубликат' },
      { id: 'er_2', date: '2026-12-20', entity: 'Сура 2:255', description: 'удалённый черновик с далилем' }
    ],
    srsCards: {
      'q1:0': { interval: 6, ease: 2.5, due: 5000, reps: 2 },
      'q1:1': { interval: 1, ease: 2.3, due: 1500, reps: 1 }
    },
    tadabburNotes: { 'q1:2': 'Размышление с другого устройства' },
    settings: { theme: 'dark', quranTranslator: 'kuliev', updatedAt: 900 }
  };
  const snap = arch.IqraSync.extractUserSnapshot(local);
  assert.equal(snap.settings.quranTranslator, 'abuadel');
  assert.equal(snap.tadabburNotes['q1:0'], 'Размышление локальное');

  const merged = arch.IqraSync.mergeUserSnapshots(local, remote);
  assert.equal(merged.errorReports.length, 2, 'errorReports must union by id without duplicates');
  assert.equal(merged.srsCards['q1:0'].due, 5000, 'newer remote SRS card must win');
  assert.equal(merged.srsCards['q1:1'].due, 9000, 'newer local SRS card must never regress');
  assert.equal(merged.tadabburNotes['q1:0'], 'Размышление локальное');
  assert.equal(merged.tadabburNotes['q1:2'], 'Размышление с другого устройства');
  assert.equal(merged.settings.quranTranslator, 'abuadel', 'newer settings updatedAt wins');
});

test('v516 architecture: E2EE mergeSnapshots unions errorReports and merges srsCards by due timestamp', () => {
  const vault = require(path.join(ROOT, 'js/core/crypto-vault.js'));
  const merged = vault.mergeSnapshots(
    {
      schemaVersion: 2,
      tasbihs: [],
      history: {},
      settings: {},
      errorReports: [{ id: 'a', date: '2026-12-20', entity: '1:1' }],
      srsCards: { 'q1:0': { due: 1000, interval: 1 } },
      tadabburNotes: { 'q1:0': 'local' }
    },
    {
      schemaVersion: 2,
      tasbihs: [],
      history: {},
      settings: {},
      errorReports: [{ id: 'b', date: '2026-12-20', entity: '2:255' }],
      srsCards: { 'q1:0': { due: 4000, interval: 6 }, 'q1:1': { due: 2000, interval: 2 } },
      tadabburNotes: { 'q1:1': 'remote' }
    }
  );
  assert.equal(merged.errorReports.length, 2);
  assert.equal(merged.srsCards['q1:0'].due, 4000);
  assert.equal(merged.srsCards['q1:1'].due, 2000);
  assert.equal(merged.tadabburNotes['q1:0'], 'local');
  assert.equal(merged.tadabburNotes['q1:1'], 'remote');
});

test('v516 architecture: IqraBus and IqraLifecycle support decoupled events and safe cleanup', () => {
  const arch = require(path.join(ROOT, 'js/architecture.js'));
  const hits: string[] = [];
  const off = arch.IqraBus.on('test:evt', (p: string) => hits.push(`on:${p}`));
  arch.IqraBus.once('test:evt', (p: string) => hits.push(`once:${p}`));
  arch.IqraBus.emit('test:evt', '1');
  arch.IqraBus.emit('test:evt', '2');
  off();
  arch.IqraBus.emit('test:evt', '3');
  assert.deepEqual(hits, ['on:1', 'once:1', 'on:2']);

  let cleaned = 0;
  arch.IqraLifecycle.register('demo', () => { cleaned += 1; });
  arch.IqraLifecycle.register('demo', () => { throw new Error('boom'); });
  arch.IqraLifecycle.register('demo', () => { cleaned += 10; });
  arch.IqraLifecycle.cleanup('demo');
  arch.IqraLifecycle.cleanup('demo');
  assert.equal(cleaned, 11);
});

test('v516 architecture: package.json wires unified check gate and settings guide lists Sepia', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(pkg.scripts['verify:arch']);
  assert.ok(pkg.scripts.check && pkg.scripts.check.includes('verify:arch') && pkg.scripts.check.includes('css-audit.mjs --strict'));

  const arch = require(path.join(ROOT, 'js/architecture.js'));
  assert.ok(arch.SCREEN_GUIDES.settings.items.some((s: string) => s.includes('Бумага')));
});

test('v516 scholars: Prophet Muhammad (peace and blessings be upon him) is always first and highlighted', () => {
  const graph = require(path.join(ROOT, 'js/graph-engine.js'));
  const catalog = graph.getScholarCatalog({
    quran: [],
    duas: [],
    hadiths: [],
    tasbihs: [],
    tafsirs: [],
    scholars: [
      { id: 'ibn_kathir', name: 'Ибн Касир', type: 'scholar' },
      { id: 'abu_hurayra', name: 'Абу Хурайра', type: 'companion' },
      { id: 'prophet_muhammad', name: 'Пророк Мухаммад (да благословит его Аллах и приветствует)', type: 'prophet' },
      { id: 'ibn_sirin', name: 'Мухаммад ибн Сирин', type: 'tabii' }
    ]
  });
  assert.equal(catalog[0].id, 'prophet_muhammad');
  assert.equal(catalog[0].type, 'prophet');

  const pathSrc = fs.readFileSync(path.join(ROOT, 'js/components/path.js'), 'utf8');
  assert.ok(pathSrc.includes('is-prophet-group'));
  assert.ok(pathSrc.includes('path-scholar-card\' + (isProphet ? \' is-prophet\''));
  assert.ok(pathSrc.includes("prophet: 'Посланник Аллаха и печать пророков'"));
});
