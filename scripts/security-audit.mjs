#!/usr/bin/env node
/**
 * scripts/security-audit.mjs — Client Security & CSP Policy Gate (TZ_MASTER §6.5)
 * Verifies strict CSP headers/meta, zero eval/new Function/javascript:, zero leaked secrets,
 * and zero inline event handlers in HTML pages and modular js/core/* modules.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function walkJs(relDir) {
  const out = [];
  const fullDir = path.join(ROOT, relDir);
  if (!fs.existsSync(fullDir)) return out;
  for (const ent of fs.readdirSync(fullDir, { withFileTypes: true })) {
    const rel = path.join(relDir, ent.name);
    if (ent.isDirectory()) out.push(...walkJs(rel));
    else if (rel.endsWith('.js')) out.push(rel);
  }
  return out;
}

const errors = [];

// 1. Check strict CSP & referrer meta in index.html & privacy.html
for (const htmlFile of ['index.html', 'privacy.html']) {
  const html = fs.readFileSync(path.join(ROOT, htmlFile), 'utf8');
  for (const reqCsp of ["object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-src 'none'"]) {
    if (!html.includes(reqCsp)) {
      errors.push(`${htmlFile}: missing strict CSP directive "${reqCsp}"`);
    }
  }
  if (!html.includes('name="referrer" content="no-referrer"')) {
    errors.push(`${htmlFile}: missing no-referrer meta tag`);
  }
  const htmlMarkupOnly = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  if (/\bon(?:click|change|input|load|error|mouseover)\s*=/i.test(htmlMarkupOnly)) {
    errors.push(`${htmlFile}: inline DOM event attribute found (must use delegated data-click/change)`);
  }
  if (/javascript\s*:/i.test(html)) {
    errors.push(`${htmlFile}: forbidden javascript: URI found`);
  }
}

// 2. Scan all JS files for eval, new Function, document.write, javascript:, secrets, insecure http://
const jsFiles = [...walkJs('js'), 'sw.js'];
const secretPatterns = [
  /ghp_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /sk_live_[A-Za-z0-9]{16,}/,
  /AIza[0-9A-Za-z_-]{20,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/
];

const MAX_LEGACY_ONCLICK = 250;
let legacyOnclickCount = 0;
for (const rel of jsFiles) {
  const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  if (/\beval\s*\(/.test(src)) errors.push(`${rel}: forbidden eval() usage`);
  if (/\bnew\s+Function\s*\(/.test(src)) errors.push(`${rel}: forbidden new Function() usage`);
  if (/document\.write\s*\(/.test(src)) errors.push(`${rel}: forbidden document.write() usage`);
  if (/['"]javascript:/i.test(src)) errors.push(`${rel}: forbidden javascript: URI`);

  for (const pat of secretPatterns) {
    if (pat.test(src)) errors.push(`${rel}: potential secret/token pattern matched (${pat})`);
  }

  const onclickMatches = src.match(/onclick\s*=/g);
  const count = onclickMatches ? onclickMatches.length : 0;
  legacyOnclickCount += count;

  // Zero inline onclick allowed in sw.js and all js/core/* (tafsir-refs.js locked at <= 1 legacy ref link)
  if ((rel === 'sw.js' || (rel.startsWith('js/core/') && rel !== 'js/core/tafsir-refs.js')) && count > 0) {
    errors.push(`${rel}: modular core file must not emit inline onclick= attributes`);
  }
  if (rel === 'js/core/tafsir-refs.js' && count > 1) {
    errors.push(`${rel}: inline onclick count regressed (${count} > 1)`);
  }

  // Check for insecure http:// URLs (excluding W3C SVG/XML namespaces)
  const httpUrls = src.match(/http:\/\/[^\s'"`)]+/g) || [];
  for (const u of httpUrls) {
    if (!u.startsWith('http://www.w3.org/') && !u.startsWith('http://localhost')) {
      errors.push(`${rel}: insecure http:// URL detected (${u})`);
    }
  }
}

if (legacyOnclickCount > MAX_LEGACY_ONCLICK) {
  errors.push(`Legacy inline onclick count regressed: ${legacyOnclickCount} > ${MAX_LEGACY_ONCLICK}`);
}

console.log('=== Client Security & CSP Audit (TZ_MASTER §6.5) ===');
console.log(`HTML pages audited:   2 (index.html, privacy.html)`);
console.log(`JS files audited:     ${jsFiles.length}`);
console.log(`Legacy onclick count: ${legacyOnclickCount} / ${MAX_LEGACY_ONCLICK} ceiling (0 in HTML & new js/core/*)`);

if (errors.length > 0) {
  console.error('SECURITY AUDIT FAILED:');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}

console.log('✓ SECURITY AUDIT PASSED');
