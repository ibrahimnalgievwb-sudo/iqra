#!/usr/bin/env node
/**
 * scripts/perf-budget.mjs — Performance & Shell Budget Gate (TZ_MASTER §10)
 * Fails CI if unminified/gzipped shell weights drift upward or precache pulls heavy ./data/.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function walkFiles(relDir, ext) {
  const out = [];
  const fullDir = path.join(ROOT, relDir);
  if (!fs.existsSync(fullDir)) return out;
  for (const ent of fs.readdirSync(fullDir, { withFileTypes: true })) {
    const rel = path.join(relDir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(rel, ext));
    else if (rel.endsWith(ext)) out.push(rel);
  }
  return out;
}

function measureGzipKb(relFiles) {
  let gz = 0;
  let raw = 0;
  for (const rel of relFiles) {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    raw += buf.length;
    gz += zlib.gzipSync(buf, { level: 9 }).length;
  }
  return { rawKb: +(raw / 1024).toFixed(1), gzKb: +(gz / 1024).toFixed(1) };
}

const cssFiles = walkFiles('css', '.css');
const jsFiles = walkFiles('js', '.js');

const htmlStats = measureGzipKb(['index.html']);
const cssStats = measureGzipKb(cssFiles);
const jsStats = measureGzipKb(jsFiles);
const shellStats = measureGzipKb(['index.html', ...cssFiles, ...jsFiles]);

const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const precacheMatch = swSrc.match(/const\s+PRECACHE_STATIC\s*=\s*\[([\s\S]*?)\];/);
const precacheEntries = precacheMatch
  ? Array.from(precacheMatch[1].matchAll(/['"]([^'"]+)['"]/g)).map((m) => m[1])
  : [];

const badPrecacheData = precacheEntries.filter((e) => /^\.\/data\//.test(e));
const manifestSizeKb = +(fs.statSync(path.join(ROOT, 'manifest.json')).size / 1024).toFixed(1);

const BUDGETS = {
  htmlGzMaxKb: 28,
  cssGzMaxKb: 78,
  jsGzMaxKb: 325,
  shellGzMaxKb: 410,
  manifestRawMaxKb: 6,
  precacheMaxCount: 78
};

const failures = [];
if (htmlStats.gzKb > BUDGETS.htmlGzMaxKb) failures.push(`index.html gzip ${htmlStats.gzKb} KB > ${BUDGETS.htmlGzMaxKb} KB`);
if (cssStats.gzKb > BUDGETS.cssGzMaxKb) failures.push(`css/* gzip ${cssStats.gzKb} KB > ${BUDGETS.cssGzMaxKb} KB`);
if (jsStats.gzKb > BUDGETS.jsGzMaxKb) failures.push(`js/* gzip ${jsStats.gzKb} KB > ${BUDGETS.jsGzMaxKb} KB`);
if (shellStats.gzKb > BUDGETS.shellGzMaxKb) failures.push(`shell gzip ${shellStats.gzKb} KB > ${BUDGETS.shellGzMaxKb} KB`);
if (manifestSizeKb > BUDGETS.manifestRawMaxKb) failures.push(`manifest.json ${manifestSizeKb} KB > ${BUDGETS.manifestRawMaxKb} KB`);
if (precacheEntries.length > BUDGETS.precacheMaxCount) failures.push(`PRECACHE_STATIC entries ${precacheEntries.length} > ${BUDGETS.precacheMaxCount}`);
if (badPrecacheData.length > 0) failures.push(`PRECACHE_STATIC must not precache ./data/ JSONs: ${badPrecacheData.join(', ')}`);

console.log(`=== Performance & Shell Budget Check (TZ_MASTER §10) ===`);
console.log(`index.html:     ${htmlStats.gzKb} KB gz (${htmlStats.rawKb} KB raw) [max ${BUDGETS.htmlGzMaxKb} KB gz]`);
console.log(`css (${cssFiles.length} files):  ${cssStats.gzKb} KB gz (${cssStats.rawKb} KB raw) [max ${BUDGETS.cssGzMaxKb} KB gz]`);
console.log(`js  (${jsFiles.length} files): ${jsStats.gzKb} KB gz (${jsStats.rawKb} KB raw) [max ${BUDGETS.jsGzMaxKb} KB gz]`);
console.log(`Core Shell:     ${shellStats.gzKb} KB gz (${shellStats.rawKb} KB raw) [max ${BUDGETS.shellGzMaxKb} KB gz]`);
console.log(`Precache count: ${precacheEntries.length} entries [max ${BUDGETS.precacheMaxCount}]`);

if (failures.length > 0) {
  console.error('FAILED perf-budget:');
  for (const f of failures) console.error(' -', f);
  process.exit(1);
}

console.log('✓ PERF BUDGET PASSED');
