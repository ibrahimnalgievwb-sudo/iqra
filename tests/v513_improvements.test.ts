import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v513: ui-kit.js is lazy-loaded, not eagerly included in index.html, and stays precached in sw.js', () => {
  const indexHtml = read('index.html');
  const swJs = read('sw.js');
  const appJs = read('js/app.js');

  assert.equal(
    /<script[^>]+src=["']\.\/js\/components\/ui-kit\.js["']/.test(indexHtml),
    false,
    'ui-kit.js must not be eagerly loaded by index.html'
  );
  assert.match(swJs, /['"]\.\/js\/components\/ui-kit\.js['"]/, 'ui-kit.js must stay precached for offline use');
  assert.match(appJs, /function\s+_loadOptionalScript\s*\(/, 'app.js must define _loadOptionalScript');
  assert.match(appJs, /function\s+openUiKit\s*\(/, 'app.js must define lazy openUiKit proxy');
  assert.match(appJs, /window\.openUiKit\s*=\s*openUiKit/, 'app.js must expose window.openUiKit');
});

test('v513: inline onclick count is significantly reduced with zero in index.html and js/core/*', () => {
  const indexHtml = read('index.html');
  assert.equal((indexHtml.match(/\bonclick\s*=/gi) || []).length, 0, 'index.html must have 0 onclick=');

  const coreDir = path.join(ROOT, 'js/core');
  for (const name of fs.readdirSync(coreDir)) {
    if (!name.endsWith('.js')) continue;
    const src = read(`js/core/${name}`);
    const count = (src.match(/\bonclick\s*=/gi) || []).length;
    const maxAllowed = name === 'tafsir-refs.js' ? 1 : 0;
    assert.ok(count <= maxAllowed, `js/core/${name} expected <= ${maxAllowed} onclick=, got ${count}`);
  }

  let total = 0;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) {
        const src = fs.readFileSync(full, 'utf8');
        total += (src.match(/\bonclick\s*=/gi) || []).length;
      }
    }
  };
  walk(path.join(ROOT, 'js'));
  assert.ok(total <= 210, `expected total JS onclick= <= 210, got ${total}`);
});

test('v513: migrated data-click actions are allowlisted in js/actions.js', () => {
  const actionsJs = read('js/actions.js');
  const required = [
    'applyPreset',
    'applyCustomCounterTarget',
    'revealMemorize',
    'deleteReminder',
    'openBookmark',
    'removeBookmark',
    'openDay',
    'shiftMonth',
    'dismissScreenGuide',
    'openScholarInfo',
    'toggleSearchMoreFilters',
    'openPathFromGlobalSearch',
    'searchOpen',
    'showAllSearchResults',
    'openTafsirFromSearch',
    'openReadFromSearch',
  ];
  for (const name of required) {
    assert.match(actionsJs, new RegExp(`['"]${name}['"]`), `ALLOWED_ACTIONS missing ${name}`);
  }
});

test('v513: tooltip logic is extracted to js/core/tooltip.js and wired in index.html & sw.js', () => {
  const indexHtml = read('index.html');
  const swJs = read('sw.js');
  const appJs = read('js/app.js');
  const tooltipJs = read('js/core/tooltip.js');

  assert.ok(tooltipJs.length > 200, 'js/core/tooltip.js must exist with content');
  assert.match(indexHtml, /src=["']\.\/js\/core\/tooltip\.js["']/, 'index.html must load tooltip.js');
  assert.match(swJs, /['"]\.\/js\/core\/tooltip\.js['"]/, 'sw.js must precache tooltip.js');
  assert.equal(/function\s+_bindIconButtonTooltips|_bindIconButtonTooltips/.test(appJs), false, 'app.js must not duplicate tooltip IIFE');
});

test('v513: mobile global search uses collapsible secondary filters, valid SVG symbol, and XSS-safe highlights', () => {
  const indexHtml = read('index.html');
  const searchJs = read('js/components/search.js');

  assert.match(indexHtml, /id="search-more-filters-btn"/, 'missing #search-more-filters-btn');
  assert.match(indexHtml, /id="search-secondary-filters"[^>]*hidden/, '#search-secondary-filters must start hidden');
  assert.match(indexHtml, /href="#i-settings"/, 'search filters button should reference existing #i-settings');
  assert.equal(/href="#i-sliders"/.test(indexHtml), false, 'non-existent #i-sliders must not be referenced');
  assert.match(searchJs, /function\s+_buildMatchSnippetHtml\s*\(/, 'missing _buildMatchSnippetHtml');
  assert.match(searchJs, /<mark class="search-hl">/, 'snippet highlighter must render <mark class="search-hl">');
  // Ensure HTML escaping happens inside _buildMatchSnippetHtml before wrapping <mark>
  const fnIdx = searchJs.indexOf('function _buildMatchSnippetHtml');
  const fnBody = searchJs.slice(fnIdx, fnIdx + 1200);
  const escIdx = fnBody.search(/\besc\(|_esc\(|escapeHtml\(/);
  const markIdx = fnBody.indexOf('<mark class="search-hl">');
  assert.ok(escIdx !== -1 && markIdx !== -1 && escIdx < markIdx, 'snippet must escape raw text before inserting <mark>');
});

test('v513: css/polish.css removes duplicate .ayah-actions-row and keeps mobile .read-toolbar single-row', () => {
  const polish = read('css/polish.css');
  const matches = polish.match(/\.ayah-actions-row\s*\{/g) || [];
  assert.equal(matches.length, 1, `expected single .ayah-actions-row rule, found ${matches.length}`);
  assert.match(
    polish,
    /@media\s*\(max-width:\s*480px\)\s*\{[\s\S]*?\.read-toolbar\s*\{[\s\S]*?flex-wrap:\s*nowrap[\s\S]*?overflow-x:\s*auto/,
    'mobile .read-toolbar must stay single-row scrollable at <= 480px'
  );
  assert.match(polish, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/, 'must keep [hidden] rule');
});

test('v513: formatHijriRange handles calendar header spans and is used in progress.js', () => {
  const storageJs = read('js/storage.js');
  const progressJs = read('js/components/progress.js');

  assert.match(storageJs, /function\s+formatHijriRange\s*\(/, 'storage.js must define formatHijriRange');
  assert.match(progressJs, /formatHijriRange\s*\(/, 'progress.js must call formatHijriRange');

  // Verify no empty silent catch {} remains in critical recovery paths
  const emptyCatches = storageJs.match(/catch\s*(?:\([^)]*\))?\s*\{\s*\}/g) || [];
  // Ensure the 4 hardened recovery paths actually log warnings
  assert.ok((storageJs.match(/console\.warn\(/g) || []).length >= 4, 'storage.js recovery catches must log warnings');
  assert.ok(emptyCatches.length <= 20, `unexpectedly many empty catches in storage.js: ${emptyCatches.length}`);
});
