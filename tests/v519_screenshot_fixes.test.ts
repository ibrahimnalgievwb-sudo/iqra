import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

test('v519: Path fallback chips and Prophet chip wrap cleanly within viewport bounds', () => {
  const componentsCss = read('css/components.css');
  const polishCss = read('css/polish.css');

  assert.match(componentsCss, /\.path-fallback\s*\{[^}]*max-width:\s*100%/, '.path-fallback must constrain max-width: 100%');
  assert.match(componentsCss, /\.path-fallback\s+\.path-chip\s*\{[^}]*white-space:\s*normal/, '.path-fallback .path-chip must wrap');
  assert.match(componentsCss, /\.path-fallback\s+\.path-chip\.is-prophet\s*\{[^}]*flex:\s*1\s+1\s+100%/, 'Prophet chip in fallback must span full width cleanly');
  assert.match(componentsCss, /\.path-empty-smart\s*\{[^}]*overflow:\s*hidden/, '.path-empty-smart must contain inner overflow');
  assert.match(polishCss, /\.ecosystem-pill\.is-prophet\s*\{[^}]*white-space:\s*normal/, '.ecosystem-pill.is-prophet must wrap cleanly');
  assert.match(componentsCss, /@media\s*\(max-width:\s*430px\)\s*\{[\s\S]*?\.path-type-filters\s+\.filter-chip/, 'narrow phone media query must tighten Path type filters');
});

test('v519: Icon tooltip cannot stick after tapping Back on touch screens', () => {
  const tooltipJs = read('js/core/tooltip.js');
  const appJs = read('js/app.js');

  assert.match(tooltipJs, /window\.__iqraHideTooltip\s*=\s*_hideTip/, 'tooltip.js must expose window.__iqraHideTooltip');
  assert.doesNotMatch(tooltipJs, /touchend/, 'tooltip.js must not schedule delayed touchend hide popups');
  assert.doesNotMatch(tooltipJs, /1600/, 'tooltip.js must not leave tooltip hanging for 1600ms');
  assert.match(tooltipJs, /addEventListener\('pointerdown'/, 'tooltip.js must hide on pointerdown');
  assert.match(tooltipJs, /addEventListener\('click'/, 'tooltip.js must hide on click');
  assert.match(tooltipJs, /addEventListener\('pagehide'/, 'tooltip.js must hide on pagehide');
  assert.match(tooltipJs, /hover:\s*hover/, 'tooltip.js must gate hover tooltips behind fine hover pointer media query');

  const closeModalIdx = appJs.indexOf('function closeModal(');
  const showScreenIdx = appJs.indexOf('function showScreen(');
  const switchTabIdx = appJs.indexOf('async function switchTab(');
  assert.ok(closeModalIdx >= 0 && showScreenIdx >= 0 && switchTabIdx >= 0);
  assert.match(appJs.slice(closeModalIdx, closeModalIdx + 240), /__iqraHideTooltip/, 'closeModal must hide tooltip');
  assert.match(appJs.slice(showScreenIdx, showScreenIdx + 240), /__iqraHideTooltip/, 'showScreen must hide tooltip');
  assert.match(appJs.slice(switchTabIdx, switchTabIdx + 240), /__iqraHideTooltip/, 'switchTab must hide tooltip');
});

test('v519: Tasbih scroll container does not double-stack empty bottom padding', () => {
  const polishCss = read('css/polish.css');

  assert.match(polishCss, /#cards-container\s*\{\s*padding-bottom:\s*0;\s*\}/, '#cards-container must not stack extra 88px bottom padding on top of #home-list');
  assert.match(polishCss, /#home-list\s*\{\s*padding-bottom:\s*72px;\s*\}/, '#home-list must reserve compact clearance only for the floating FAB');
});

test('v519: Path search placeholder is concise and Ayah action row wraps flush without clipping', () => {
  const html = read('index.html');
  const pathJs = read('js/components/path.js');
  const polishCss = read('css/polish.css');

  assert.match(html, /id="path-search" placeholder="Поиск по слову, аяту или теме…"/);
  assert.match(pathJs, /Поиск по слову, аяту или теме…/);
  assert.match(polishCss, /\.ayah-actions-row\s*\{[^}]*display:\s*flex;[^}]*flex-wrap:\s*wrap;/);
  assert.match(polishCss, /\.ayah-actions-row\s+\.ayah-copy-btn\s*\{[^}]*flex:\s*1\s+1\s+auto;[^}]*min-width:\s*max-content;/);
});
