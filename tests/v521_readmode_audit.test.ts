import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

test('v521: #read-audio-bar floats above .fs-bottom-nav instead of hiding underneath it', () => {
  const polish = read('css/polish.css');
  const match = polish.match(/\.read-audio-bar\s*\{([^}]*)\}/);
  assert.ok(match, '.read-audio-bar rule must exist');
  assert.match(match[1], /position:\s*absolute;/);
  assert.match(match[1], /z-index:\s*26;/);
  assert.match(match[1], /bottom:\s*calc\(64px \+ var\(--safe-bottom\) \+ 8px\);/);
  assert.match(polish, /#read-mode\.fs-chrome-hidden \.read-audio-bar\s*\{[^}]*bottom:\s*calc\(10px \+ var\(--safe-bottom\)\);/);
});

test('v521: #read-mode and main headers keep zero top blur while preserving iOS status-bar guards', () => {
  const polish = read('css/polish.css');
  const mobileIdx = polish.lastIndexOf('@media (max-width: 1023px)');
  assert.ok(mobileIdx > 0, 'mobile @media (max-width: 1023px) block must exist');
  const mobile = polish.slice(mobileIdx);
  assert.ok(!/\.ios-status-bar-guard[\s\S]*display:\s*none\s*!important/.test(mobile), 'must NEVER hide .ios-status-bar-guard / .ios-blur-suppressor');
  assert.match(mobile, /\.screen\s*>\s*\.header,\s*\.screen\s*>\s*\.header\.dash-header,\s*#read-mode\s*>\s*\.fs-header\s*\{[\s\S]*?background:\s*var\(--bg\)\s*!important;[\s\S]*?backdrop-filter:\s*none\s*!important;/);
  assert.match(mobile, /#read-mode\s*>\s*\.fs-body\s*\{[^}]*padding-bottom:\s*calc\(84px \+ var\(--safe-bottom\)\);/);
});

test('v521: mobile #read-mode ergonomics compact .read-ayah cards, 2-row audio bar, and .fs-scroll-top', () => {
  const polish = read('css/polish.css');
  const mobile = polish.slice(polish.lastIndexOf('@media (max-width: 1023px)'));
  assert.match(mobile, /#read-mode > \.fs-scroll-top\s*\{[^}]*width:\s*40px;[^}]*height:\s*40px;/);
  assert.match(mobile, /#read-mode\.has-audio-bar > \.fs-scroll-top\s*\{[^}]*bottom:\s*calc\(184px \+ var\(--safe-bottom\)\);/);
  assert.match(mobile, /#read-mode \.read-ayah\s*\{[^}]*padding:\s*14px;[^}]*margin-bottom:\s*10px;/);
  assert.match(polish, /\.ayah-actions-row\s*\{[^}]*gap:\s*6px;/);
  assert.match(polish, /\.rab-top\s*\{/);
});

test('v521: audio.js removes proportional phrase guessing and drives progress bar with rAF', () => {
  const audio = read('js/components/audio.js');
  const polish = read('css/polish.css');
  assert.match(audio, /requestAnimationFrame\(tick\)/);
  assert.match(audio, /cancelAnimationFrame\(_progressRaf\)/);
  assert.match(audio, /if \(!Array\.isArray\(tsArr\) \|\| tsArr\.length < 2\) return;/);
  assert.ok(!audio.includes('data-audio-seg-weights'), 'no character-count guessing weights');
  assert.ok(!audio.includes('ориентир по строке'), 'no misleading guessed-highlight label');
  assert.ok(!/\.rab-progress-fill\s*\{[^}]*transition:/.test(polish), 'no laggy CSS transition on rAF-driven progress fill');
});

test('v521: iOS switch haptic fallback avoids off-screen pointer-events:none suppression', () => {
  const platform = read('js/core/platform.js');
  assert.match(platform, /setAttribute\('switch',\s*''\)/);
  assert.ok(!platform.includes('left:-9999px'), 'switch must not sit off-screen at -9999px');
  assert.ok(!/lbl\.style\.cssText[^;]*pointer-events:none/.test(platform), 'switch label must not suppress synthetic tap');
  assert.match(platform, /отключает Web Vibration API/);
  assert.match(platform, /Системные тактильные сигналы/);
});

test('v521: desktop sidebar Iqra logo is vertically centered and aligned with nav axis', () => {
  const polish = read('css/polish.css');
  const match = polish.match(/body\.has-sidebar-nav > #nav::before\s*\{([^}]*)\}/);
  assert.ok(match, 'desktop sidebar brand rule must exist');
  assert.match(match[1], /background-position:\s*10px center;/);
  assert.match(match[1], /background-size:\s*28px 28px;/);
  assert.match(match[1], /padding:\s*var\(--sp-2\) var\(--sp-3\) var\(--sp-2\) 48px;/);
});
