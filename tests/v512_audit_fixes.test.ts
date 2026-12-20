import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v512: secondary screens (night, dua, hadith, cal) have Back buttons via data-click', () => {
  const html = read('index.html');
  for (const id of ['screen-night', 'screen-dua', 'screen-hadith', 'screen-cal']) {
    const start = html.indexOf(`id="${id}"`);
    assert.ok(start >= 0, `Missing #${id}`);
    const headerStart = html.indexOf('<div class="header">', start);
    const headerEnd = html.indexOf('</div>', headerStart);
    const header = html.slice(headerStart, headerEnd);
    assert.ok(
      header.includes('aria-label="Назад"') && header.includes(`data-click='[["switchTab","dashboard"]]'`),
      `#${id} header must contain a Back button wired via data-click to dashboard`
    );
  }
});

test('v512: global search overlay header has no dead 42px right spacer', () => {
  const html = read('index.html');
  const start = html.indexOf('id="search-overlay"');
  assert.ok(start >= 0, 'Missing #search-overlay');
  const headerEnd = html.indexOf('</div>', html.indexOf('<div class="fs-header">', start));
  const header = html.slice(start, headerEnd);
  assert.ok(!header.includes('width:42px'), '#search-overlay header must not keep empty 42px spacer');
});

test('v512: dead action sharePathFocus removed from actions allowlist', () => {
  const actions = read('js/actions.js');
  assert.ok(!actions.includes("'sharePathFocus'"), 'Dead sharePathFocus should be removed from ALLOWED_ACTIONS');
});

test('v512: showModal focuses dialog container instead of close button to avoid instant tooltip popup', () => {
  const app = read('js/app.js');
  const idx = app.indexOf('function showModal(');
  assert.ok(idx >= 0, 'showModal not found');
  const block = app.slice(idx, idx + 2200);
  assert.ok(block.includes("mc.focus({ preventScroll: true })"), 'showModal should focus mc container');
  assert.ok(!block.includes('var first = focusables[0];'), 'showModal should not auto-focus .modal-x on open');
});

test('v512: global :focus-visible does not force border-radius onto circular controls', () => {
  const baseCss = read('css/base.css');
  const match = baseCss.match(/:focus-visible\s*\{[^}]*\}/);
  assert.ok(match, ':focus-visible rule must exist in css/base.css');
  assert.ok(!match[0].includes('border-radius'), 'Global :focus-visible must not override circular button radii');
});

test('v512: dark/mono cards use var(--border-subtle) instead of hardcoded gold border', () => {
  const compCss = read('css/components.css');
  assert.ok(!compCss.includes('rgba(212, 175, 55, 0.15)'), 'Hardcoded gold border must not apply to mono theme cards');
  assert.ok(compCss.includes('border: 1px solid var(--border-subtle);'), 'Dark/mono cards must use --border-subtle');
});

test('v512: calendar desktop cells are capped and future dates have readable contrast token', () => {
  const compCss = read('css/components.css');
  assert.ok(/\.cal-day\s*\{[^}]*max-height:\s*56px/.test(compCss), '.cal-day should cap max-height on wide viewports');
  assert.ok(/\.cal-day\s*\{[^}]*min-width:\s*0/.test(compCss), '.cal-day must preserve min-width: 0');
  assert.ok(/\.cal-day\.future\s*\{[^}]*color:\s*var\(--text-3\)/.test(compCss), '.cal-day.future must use --text-3 for contrast');
  assert.ok(!/\.cal-day\.future\s*\{[^}]*color:\s*var\(--border\)/.test(compCss), '.cal-day.future must not use --border as text color');
});

test('v512: inline onclick ceiling remains <= 250', () => {
  let count = 0;
  const html = read('index.html');
  count += (html.match(/\bonclick\s*=/gi) || []).length;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) {
        count += (fs.readFileSync(full, 'utf8').match(/\bonclick\s*=/gi) || []).length;
      }
    }
  };
  walk(path.join(ROOT, 'js'));
  assert.ok(count <= 250, `Expected onclick= count <= 250, got ${count}`);
});
