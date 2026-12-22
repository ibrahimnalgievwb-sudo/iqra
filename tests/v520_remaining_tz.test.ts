import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

test('v520: Telegram-style floating bottom nav and crisp zero-blur headers on mobile', () => {
  const polish = read('css/polish.css');

  assert.match(polish, /@media\s*\(max-width:\s*1023px\)\s*\{[\s\S]*?body\s*>\s*\.nav[\s\S]*?position:\s*fixed;[\s\S]*?backdrop-filter:\s*saturate\(180%\)\s*blur\(20px\)\s*!important;/);
  assert.match(polish, /\.screen\s*>\s*\.header,\s*\.screen\s*>\s*\.header\.dash-header,\s*#read-mode\s*>\s*\.fs-header\s*\{[\s\S]*?backdrop-filter:\s*none\s*!important;/);
  assert.match(polish, /#home-list\s*\{[^}]*padding-bottom:\s*calc\(var\(--nav-height\)\s*\+\s*var\(--safe-bottom\)\s*\+\s*64px\);/);
  assert.match(polish, /@supports not \(\(backdrop-filter: blur\(1px\)\)/);
});

test('v520: iOS Taptic Engine switch fallback is honest and keeps navigator.vibrate centralized', () => {
  const platform = read('js/core/platform.js');

  assert.match(platform, /setAttribute\('switch',\s*''\)/);
  assert.match(platform, /mode:\s*'ios-switch-and-visual'/);
  assert.match(platform, /iOS Safari\/PWA (?:ограничивает|отключает) Web Vibration API/);
  assert.match(platform, /Taptic-переключатель \(iOS 17\.4\+/);
  assert.match(platform, /_triggerIosSwitchHaptic\(\)/);
});

test('v520: audio.js uses studio-timestamp-only segment highlight and smooth rAF progress bar at locked 1.0x speed', () => {
  const audio = read('js/components/audio.js');
  const polish = read('css/polish.css');

  assert.match(audio, /function setAyahTimestamps\(/);
  assert.match(audio, /function _startProgressRaf\(/);
  assert.match(audio, /function _syncSegmentHighlight\(/);
  assert.match(audio, /function _restoreArabicSegments\(/);
  assert.ok(!audio.includes('ориентир по строке'), 'must not display misleading guessed-highlight label');
  assert.ok(!audio.includes('data-audio-seg-weights'), 'must not use proportional character-count guessing');
  assert.match(audio, /el\.playbackRate = 1;/);
  assert.match(polish, /\.ayah-audio-seg\.is-seg-active\s*\{/);
  assert.match(polish, /\.ayah-audio-seg\.is-seg-done\s*\{/);
});
