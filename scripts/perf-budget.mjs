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

const LAZY_JS = new Set([
  path.join('js', 'components', 'ui-kit.js'),
  path.join('js', 'components', 'authenticity.js'),
  path.join('js', 'components', 'diagnostics.js'),
  path.join('js', 'components', 'advanced-tools.js')
]);
const eagerJsFiles = jsFiles.filter((f) => !LAZY_JS.has(f));

const htmlStats = measureGzipKb(['index.html']);
const cssStats = measureGzipKb(cssFiles);
const eagerJsStats = measureGzipKb(eagerJsFiles);
const jsStats = measureGzipKb(jsFiles);
const eagerShellStats = measureGzipKb(['index.html', ...cssFiles, ...eagerJsFiles]);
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
  eagerJsGzMaxKb: 332,
  eagerShellGzMaxKb: 416,
  jsGzMaxKb: 365,
  shellGzMaxKb: 455,
  manifestRawMaxKb: 6,
  precacheMaxCount: 78
};

const failures = [];
if (htmlStats.gzKb > BUDGETS.htmlGzMaxKb) failures.push(`index.html gzip ${htmlStats.gzKb} KB > ${BUDGETS.htmlGzMaxKb} KB`);
if (cssStats.gzKb > BUDGETS.cssGzMaxKb) failures.push(`css/* gzip ${cssStats.gzKb} KB > ${BUDGETS.cssGzMaxKb} KB`);
if (eagerJsStats.gzKb > BUDGETS.eagerJsGzMaxKb) failures.push(`eager js/* gzip ${eagerJsStats.gzKb} KB > ${BUDGETS.eagerJsGzMaxKb} KB`);
if (eagerShellStats.gzKb > BUDGETS.eagerShellGzMaxKb) failures.push(`eager shell gzip ${eagerShellStats.gzKb} KB > ${BUDGETS.eagerShellGzMaxKb} KB`);
if (jsStats.gzKb > BUDGETS.jsGzMaxKb) failures.push(`total js/* gzip ${jsStats.gzKb} KB > ${BUDGETS.jsGzMaxKb} KB`);
if (shellStats.gzKb > BUDGETS.shellGzMaxKb) failures.push(`total shell gzip ${shellStats.gzKb} KB > ${BUDGETS.shellGzMaxKb} KB`);
if (manifestSizeKb > BUDGETS.manifestRawMaxKb) failures.push(`manifest.json ${manifestSizeKb} KB > ${BUDGETS.manifestRawMaxKb} KB`);
if (precacheEntries.length > BUDGETS.precacheMaxCount) failures.push(`PRECACHE_STATIC entries ${precacheEntries.length} > ${BUDGETS.precacheMaxCount}`);
if (badPrecacheData.length > 0) failures.push(`PRECACHE_STATIC must not precache ./data/ JSONs: ${badPrecacheData.join(', ')}`);

console.log(`=== Performance & Shell Budget Check (TZ_MASTER §10) ===`);
console.log(`index.html:     ${htmlStats.gzKb} KB gz (${htmlStats.rawKb} KB raw) [max ${BUDGETS.htmlGzMaxKb} KB gz]`);
console.log(`css (${cssFiles.length} files):  ${cssStats.gzKb} KB gz (${cssStats.rawKb} KB raw) [max ${BUDGETS.cssGzMaxKb} KB gz]`);
console.log(`eager js (${eagerJsFiles.length}):  ${eagerJsStats.gzKb} KB gz (${eagerJsStats.rawKb} KB raw) [max ${BUDGETS.eagerJsGzMaxKb} KB gz]`);
console.log(`total js (${jsFiles.length}):  ${jsStats.gzKb} KB gz (${jsStats.rawKb} KB raw) [max ${BUDGETS.jsGzMaxKb} KB gz]`);
console.log(`Eager Shell:    ${eagerShellStats.gzKb} KB gz (${eagerShellStats.rawKb} KB raw) [max ${BUDGETS.eagerShellGzMaxKb} KB gz]`);
console.log(`Total Shell:    ${shellStats.gzKb} KB gz (${shellStats.rawKb} KB raw) [max ${BUDGETS.shellGzMaxKb} KB gz]`);
console.log(`Precache count: ${precacheEntries.length} entries [max ${BUDGETS.precacheMaxCount}]`);

if (failures.length > 0) {
  console.error('FAILED perf-budget:');
  for (const f of failures) console.error(' -', f);
  process.exit(1);
}

console.log('✓ PERF BUDGET PASSED');
