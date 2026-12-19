import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const IqraCryptoVault = require('../js/core/crypto-vault.js');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test('v511 CSS audit: zero undefined var(--gold-tint) or var(--gold-text) tokens', () => {
  const cssFiles = fs.readdirSync(path.join(ROOT, 'css')).filter((f) => f.endsWith('.css'));
  for (const file of cssFiles) {
    const content = read(path.join('css', file));
    assert.equal(
      /var\(--gold-tint\b/.test(content),
      false,
      `${file} must not reference undefined --gold-tint`
    );
    assert.equal(
      /var\(--gold-text\)/.test(content),
      false,
      `${file} must not reference undefined --gold-text`
    );
  }
});

test('v511 Layout audit: desktop filter bars are not double-padded or crushed', () => {
  const layoutCss = read('css/layout.css');
  const polishCss = read('css/polish.css');

  const layoutMediaBlock = layoutCss.slice(layoutCss.indexOf('@media (min-width: 768px)'));
  assert.equal(layoutMediaBlock.includes('.library-controls'), false);
  assert.equal(layoutMediaBlock.includes('.search-filters'), false);

  const sidebarSection = polishCss.slice(
    polishCss.indexOf('@media (min-width: 1024px)'),
    polishCss.indexOf('/* P15: Fine-pointer desktop hover feedback */')
  );
  assert.equal(
    sidebarSection.includes('body.has-sidebar-nav > .screen .search-filters,'),
    false,
    'must not double-pad all .search-filters inside sidebar screens'
  );
  assert.match(polishCss, /#search-overlay > \.search-filters\s*\{[^}]*box-sizing:\s*border-box/s);
});

test('v511 Polish & UI audit: guide buttons, Home hierarchy, Tasbih continue card, Reader 44px hitboxes', () => {
  const polishCss = read('css/polish.css');
  const indexHtml = read('index.html');
  const dashJs = read('js/components/dashboard.js');
  const quranJs = read('js/components/quran.js');
  const tasbihJs = read('js/components/tasbih.js');

  // Guide card keeps clean 1px hairline border without thick left stripe, and compact desktop buttons
  const guideCardRule = polishCss.slice(
    polishCss.indexOf('.screen-guide-card {'),
    polishCss.indexOf('.sgc-head {')
  );
  assert.equal(/border-left:\s*3px/.test(guideCardRule), false);
  assert.match(polishCss, /@media\s*\(min-width:\s*520px\)\s*\{[\s\S]*?\.sgc-foot \.btn[\s\S]*?flex:\s*0 0 auto/);
  const lateGuideDup = polishCss.slice(polishCss.indexOf('.hc-cats .filter-chip.active'));
  assert.equal(lateGuideDup.includes('.sgc-foot .btn'), false, 'duplicate .sgc-foot .btn rule must stay removed');

  // Home keeps calm opening order (#dash-spiritual before .dash-greeting-block) & no sc-ornament clutter
  const homeSection = indexHtml.slice(
    indexHtml.indexOf('id="screen-dashboard"'),
    indexHtml.indexOf('id="screen-tasbih"')
  );
  assert.ok(homeSection.indexOf('id="dash-spiritual"') < homeSection.indexOf('class="dash-greeting-block"'));
  assert.equal(dashJs.includes('sc-ornament'), false);

  // Tasbih continue card scopes cc-sub flex-basis to cc-cta-row and renders cc-top-row + cc-ar
  assert.match(polishCss, /\.continue-card \.cc-sub\s*\{[^}]*flex:\s*0 0 auto/s);
  assert.match(polishCss, /\.continue-card \.cc-cta-row > \.cc-sub\s*\{[^}]*flex:\s*1 1 180px/s);
  assert.ok(tasbihJs.includes("topRow.className = 'cc-top-row'"));
  assert.ok(tasbihJs.includes('formatSurahSubtitle'));

  // Surah Detail primary CTA & Reader 44px toolbar hitboxes
  assert.ok(quranJs.includes('class="btn qd-primary-btn"'));
  assert.match(polishCss, /\.rt-btn\s*\{[^}]*min-height:\s*var\(--tap-min\)/s);
  assert.match(polishCss, /\.rt-step\s*\{[^}]*min-height:\s*var\(--tap-min\)/s);
  assert.match(polishCss, /\.e2ee-input-row\s*\{/);
  assert.match(polishCss, /\.e2ee-eye-btn\s*\{/);
});

test('v511 Data Safety: mergeSnapshots merges tasbih score/cycles, reminders, duas, hadiths losslessly', () => {
  const localSnap = {
    schemaVersion: 1,
    tasbihs: [{ id: 't1', target: 33, total: 99, current: 2, cycles: 3 }],
    history: {},
    settings: {},
    quranProgress: {},
    favorites: [],
    bookmarks: [],
    reminders: [{ id: 'r1', time: '07:00', text: 'Утренние азкары' }],
    duas: [{ id: 'd_local', arabic: 'أَعُوذُ', title: 'Локальное дуа' }],
    hadiths: [{ id: 'h_local', text: 'Локальный хадис' }],
    migrations: {}
  };
  const remoteSnap = {
    schemaVersion: 1,
    tasbihs: [{ id: 't1', target: 33, total: 99, current: 18, cycles: 4 }],
    history: {},
    settings: {},
    quranProgress: {},
    favorites: [],
    bookmarks: [],
    reminders: [
      { id: 'r1', time: '07:00', text: 'Утренние азкары' },
      { id: 'r2', time: '21:00', text: 'Вечерние азкары' }
    ],
    duas: [{ id: 'd_remote', arabic: 'رَبِّ زِدْنِي', title: 'Удалённое дуа' }],
    hadiths: [{ id: 'h_remote', text: 'Удалённый хадис' }],
    migrations: {}
  };

  const merged = IqraCryptoVault.mergeSnapshots(localSnap, remoteSnap);
  assert.equal(merged.tasbihs[0].cycles, 4);
  assert.equal(merged.tasbihs[0].current, 18);
  assert.equal(merged.reminders.length, 2);
  assert.deepEqual(
    merged.duas.map((d: { id: string }) => d.id).sort(),
    ['d_local', 'd_remote']
  );
  assert.deepEqual(
    merged.hadiths.map((h: { id: string }) => h.id).sort(),
    ['h_local', 'h_remote']
  );
});

test('v511 Data Safety: resetAll wipes storage with anti-resurrection guards and E2EE guards empty files & password toggle', () => {
  const storageJs = read('js/storage.js');
  const appJs = read('js/app.js');
  const settingsJs = read('js/components/settings.js');
  const actionsJs = read('js/actions.js');

  assert.ok(storageJs.includes('function markResetInProgress('));
  assert.ok(storageJs.includes('if (_resetInProgress ||'));
  assert.ok(appJs.includes('if (window.__iqraResetInProgress) return;'));
  assert.ok(settingsJs.includes("k.indexOf('iqra_') === 0"));
  assert.ok(settingsJs.includes('markResetInProgress(true)'));
  assert.ok(settingsJs.includes('activeId = null'));
  assert.ok(settingsJs.includes('activeReadId = null'));
  assert.ok(settingsJs.includes('f.size <= 0'));
  assert.ok(settingsJs.includes('reader.onerror = function'));
  assert.ok(settingsJs.includes('r.onerror = function'));
  assert.ok(settingsJs.includes('e2ee-toggle-secret-btn'));
  assert.ok(settingsJs.includes('function toggleE2eeSecretVisibility()'));
  assert.ok(actionsJs.includes("'toggleE2eeSecretVisibility'"));
});
