#!/usr/bin/env node
/**
 * Architecture & Zero-Regression Contract Audit (v516)
 * Verifies:
 *  1. Every static data-click/data-input/data-change action is allowlisted in js/actions.js
 *  2. Every SVG <use href="#i-..."> exists as a <symbol id="i-..."> in index.html
 *  3. Zero undefined CSS custom properties (var(--...)) across css/*.css
 *  4. Core script load order in index.html (platform, feature-flags, architecture before components)
 *  5. Fiqh & audio safety locks (DRAFT_FLAGS false, playbackRate strictly 1)
 *  6. Module size guardrails so future growth stays modular
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const errors = [];
const warnings = [];

const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function walkJs(dir, out = []) {
  for (const ent of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, ent.name).replace(/\\/g, '/');
    if (ent.isDirectory()) walkJs(rel, out);
    else if (ent.isFile() && ent.name.endsWith('.js')) out.push(rel);
  }
  return out;
}

const indexHtml = read('index.html');
const actionsJs = read('js/actions.js');
const jsFiles = walkJs('js');
const cssFiles = fs.readdirSync(path.join(ROOT, 'css'))
  .filter((f) => f.endsWith('.css'))
  .map((f) => `css/${f}`);

// 1. Check ALLOWED_ACTIONS completeness
const setMatch = actionsJs.match(/var ALLOWED_ACTIONS = new Set\(\[([\s\S]*?)\]\);/);
if (!setMatch) {
  errors.push('js/actions.js: could not parse ALLOWED_ACTIONS Set');
} else {
  const allowed = new Set([...setMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
  const specialPrefixes = ['@'];
  const scanFiles = ['index.html', ...jsFiles];
  const missingActions = new Set();

  for (const file of scanFiles) {
    const src = read(file);
    for (const m of src.matchAll(/data-(?:click|input|change)=['"](\[\[[\s\S]*?\]\])['"]/g)) {
      let parsed;
      try {
        parsed = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'"));
      } catch {
        continue;
      }
      if (!Array.isArray(parsed)) continue;
      for (const step of parsed) {
        if (!Array.isArray(step) || typeof step[0] !== 'string') continue;
        const name = step[0];
        if (specialPrefixes.some((p) => name.startsWith(p))) continue;
        if (!allowed.has(name)) missingActions.add(`${name} (${file})`);
      }
    }
  }
  if (missingActions.size) {
    errors.push(`Unallowlisted data-* actions: ${[...missingActions].join(', ')}`);
  }
}

// 2. Check SVG <use href="#i-..."> references against index.html <symbol id="i-...">
const symbols = new Set([...indexHtml.matchAll(/<symbol\s+[^>]*id="(i-[^"]+)"/g)].map((m) => m[1]));
const missingIcons = new Set();
for (const file of ['index.html', ...jsFiles]) {
  const src = read(file);
  for (const m of src.matchAll(/href="#(i-[a-zA-Z0-9_-]+)"/g)) {
    if (!symbols.has(m[1])) missingIcons.add(`#${m[1]} (${file})`);
  }
}
if (missingIcons.size) {
  errors.push(`Missing SVG symbols in index.html: ${[...missingIcons].join(', ')}`);
}

// 3. Check undefined CSS custom properties across css/*.css
const definedVars = new Set();
const usedVars = new Map();
for (const file of cssFiles) {
  const clean = read(file).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of clean.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) definedVars.add(m[1]);
  for (const m of clean.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)) {
    if (!usedVars.has(m[1])) usedVars.set(m[1], file);
  }
}
// Dynamic JS-injected custom properties allowed
const dynamicVars = new Set(['--safe-top', '--safe-bottom', '--safe-left', '--safe-right', '--vh', '--app-vh', '--kb-height', '--tafsir-reader-scale', '--progress']);
const undefinedVars = [];
for (const [name, file] of usedVars) {
  if (!definedVars.has(name) && !dynamicVars.has(name)) {
    // Allow tokens with fallback value var(--x, fallback)
    const fallbackRe = new RegExp(`var\\(\\s*${name.replace(/[-]/g, '\\-')}\\s*,`);
    const hasFallbackOnly = cssFiles.every((f) => {
      const c = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
      const uses = [...c.matchAll(new RegExp(`var\\(\\s*${name.replace(/[-]/g, '\\-')}(?=[,\\s)])`, 'g'))];
      if (!uses.length) return true;
      const withFb = [...c.matchAll(fallbackRe)];
      return uses.length === withFb.length;
    });
    if (!hasFallbackOnly) undefinedVars.push(`${name} (${file})`);
  }
}
if (undefinedVars.length) {
  errors.push(`Undefined CSS variables: ${undefinedVars.join(', ')}`);
}

// 4. Script load order invariant in index.html
const scripts = [...indexHtml.matchAll(/<script\s+src="\.\/([^"]+)"/g)].map((m) => m[1]);
const pos = (p) => scripts.indexOf(p);
const requiredOrder = [
  ['js/core/platform.js', 'js/core/feature-flags.js'],
  ['js/core/feature-flags.js', 'js/architecture.js'],
  ['js/architecture.js', 'js/components/quran.js'],
  ['js/architecture.js', 'js/components/reader.js'],
  ['js/architecture.js', 'js/actions.js'],
  ['js/actions.js', 'js/app.js']
];
for (const [before, after] of requiredOrder) {
  if (pos(before) === -1 || pos(after) === -1 || pos(before) >= pos(after)) {
    errors.push(`Script order violation: ${before} must load before ${after}`);
  }
}

// 5. Fiqh & Audio safety locks
const flagsJs = read('js/core/feature-flags.js');
if (!/prayerTimes:\s*false/.test(flagsJs) || !/qibla:\s*false/.test(flagsJs)) {
  errors.push('Fiqh lock violation: DRAFT_FLAGS.prayerTimes and DRAFT_FLAGS.qibla must remain false');
}
for (const file of jsFiles) {
  const src = read(file);
  for (const m of src.matchAll(/\.playbackRate\s*=\s*([0-9.]+)/g)) {
    if (Number(m[1]) !== 1) errors.push(`Audio speed lock violation: playbackRate=${m[1]} in ${file}`);
  }
}

// 6. Module growth guardrails (ceilings with clear headroom)
const ceilings = {
  'css/polish.css': 260 * 1024,
  'js/components/settings.js': 130 * 1024,
  'js/components/reader.js': 72 * 1024,
  'js/components/share.js': 64 * 1024
};
for (const [file, maxBytes] of Object.entries(ceilings)) {
  const size = fs.statSync(path.join(ROOT, file)).size;
  if (size > maxBytes) {
    warnings.push(`Growth guardrail exceeded: ${file} is ${(size / 1024).toFixed(1)} KB (ceiling ${(maxBytes / 1024).toFixed(0)} KB) — consider splitting`);
  }
}

console.log('=== Architecture & Contract Audit (v516) ===');
console.log(`Scripts checked:        ${scripts.length} (order OK)`);
console.log(`JS files audited:       ${jsFiles.length}`);
console.log(`CSS files audited:      ${cssFiles.length} (${definedVars.size} tokens defined)`);
console.log(`SVG symbols indexed:    ${symbols.size}`);
console.log(`Errors:                 ${errors.length}`);
console.log(`Growth warnings:        ${warnings.length}`);
for (const w of warnings) console.warn('  WARN:', w);
if (errors.length) {
  for (const e of errors) console.error('  FAIL:', e);
  process.exit(1);
}
console.log('✓ ARCHITECTURE AUDIT PASSED');
