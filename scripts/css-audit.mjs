#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const STRICT = process.argv.includes('--strict');
const JSON_OUT = process.argv.includes('--json');

function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, exts, out);
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

function stripCssCommentsAndStrings(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, '""');
}

function checkBalancedBraces(css) {
  const s = stripCssCommentsAndStrings(css);
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}') depth--;
    if (depth < 0) return false;
  }
  return depth === 0;
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function extractColorHexes(text, isCss) {
  const results = [];
  if (!isCss) return results;
  const clean = stripCssComments(text);
  const re = /(?<![A-Za-z0-9_-])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
  const lines = clean.split('\n');
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (!line.includes(':')) continue;
    const valPart = line.slice(line.indexOf(':') + 1);
    if (/url\(/i.test(valPart)) continue;
    for (const m of valPart.matchAll(re)) {
      results.push({ line: li + 1, value: m[0].toLowerCase() });
    }
  }
  return results;
}

function run() {
  const cssFiles = walk(path.join(ROOT, 'css'), ['.css']);
  const jsFiles = walk(path.join(ROOT, 'js'), ['.js']);
  const htmlFiles = [path.join(ROOT, 'index.html')].filter((p) => fs.existsSync(p));

  const report = {
    cssFilesCount: cssFiles.length,
    unbalancedCss: [],
    commaMediaCss: [],
    fontSizes: new Set(),
    numericFontSizesOutsideTokens: new Set(),
    sub12pxFontSizes: [],
    borderRadii: new Set(),
    boxShadows: new Set(),
    zIndices: new Set(),
    maxZIndex: 0,
    zIndexOver70: [],
    durations: new Set(),
    lineHeights: new Set(),
    fontWeights: new Set(),
    spacingPxValues: new Set(),
    offGridSpacingPx: new Set(),
    mediaWidthBreakpoints: new Set(),
    backdropFilters: [],
    hexOutsideTokens: [],
    inlineStyles: [],
  };

  for (const file of cssFiles) {
    const rel = path.relative(ROOT, file);
    const raw = fs.readFileSync(file, 'utf8');
    const clean = stripCssComments(raw);
    const isTokens = rel === 'css/tokens.css';

    if (!checkBalancedBraces(raw)) report.unbalancedCss.push(rel);
    if (/,\s*@media\b/.test(clean)) report.commaMediaCss.push(rel);

    if (!isTokens) {
      for (const h of extractColorHexes(raw, true)) {
        report.hexOutsideTokens.push({ file: rel, ...h });
      }
    }

    for (const m of clean.matchAll(/@media[^{]+\((?:min|max)-width\s*:\s*(\d+(?:\.\d+)?)px\)/gi)) {
      report.mediaWidthBreakpoints.add(`${m[1]}px`);
    }

    const lines = clean.split('\n');
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];

      for (const m of line.matchAll(/font-size\s*:\s*([^;}{]+)/gi)) {
        const val = m[1].trim().replace(/\s*!important\b/i, '');
        report.fontSizes.add(val);
        const pxMatch = val.match(/^(\d+(?:\.\d+)?)px$/);
        if (pxMatch) {
          if (!isTokens) report.numericFontSizesOutsideTokens.add(val);
          if (parseFloat(pxMatch[1]) < 12) {
            report.sub12pxFontSizes.push({ file: rel, line: li + 1, value: val });
          }
        }
      }

      for (const m of line.matchAll(/line-height\s*:\s*([^;}{]+)/gi)) {
        const val = m[1].trim().replace(/\s*!important\b/i, '');
        if (!/^var\(/i.test(val) && !isTokens) {
          report.lineHeights.add(val);
        }
      }

      for (const m of line.matchAll(/font-weight\s*:\s*([^;}{]+)/gi)) {
        const val = m[1].trim().replace(/\s*!important\b/i, '');
        if (!/^var\(/i.test(val) && !isTokens) {
          report.fontWeights.add(val);
        }
      }

      for (const m of line.matchAll(/(?:padding|margin|gap|row-gap|column-gap)(?:-(?:top|right|bottom|left))?\s*:\s*([^;}{]+)/gi)) {
        const val = m[1].trim();
        if (isTokens) continue;
        for (const pxM of val.matchAll(/(?<![\w.-])(-?\d+(?:\.\d+)?)px\b/g)) {
          const n = Math.abs(parseFloat(pxM[1]));
          if (n > 0) {
            report.spacingPxValues.add(`${n}px`);
            if (n % 4 !== 0) report.offGridSpacingPx.add(`${n}px`);
          }
        }
      }

      for (const m of line.matchAll(/border-radius\s*:\s*([^;}{]+)/gi)) {
        const val = m[1].trim().replace(/\s*!important\b/i, '');
        if (!isTokens) report.borderRadii.add(val);
      }

      for (const m of line.matchAll(/box-shadow\s*:\s*([^;}{]+)/gi)) {
        const v = m[1].trim().replace(/\s*!important\b/i, '');
        if (v !== 'none' && !isTokens) report.boxShadows.add(v);
      }

      for (const m of line.matchAll(/z-index\s*:\s*([^;}{]+)/gi)) {
        const rawZ = m[1].trim().replace(/\s*!important\b/i, '');
        report.zIndices.add(rawZ);
        const numM = rawZ.match(/^(-?\d+)$/);
        if (numM) {
          const z = parseInt(numM[1], 10);
          if (z > report.maxZIndex) report.maxZIndex = z;
          if (z > 70) {
            report.zIndexOver70.push({ file: rel, line: li + 1, value: z });
          }
        }
      }

      for (const m of line.matchAll(/(?:transition(?:-duration)?|animation(?:-duration)?)\s*:\s*([^;}{]+)/gi)) {
        const val = m[1];
        for (const d of val.matchAll(/(\d+(?:\.\d+)?|\.\d+)(m?s)\b/g)) {
          const num = parseFloat(d[1]);
          const ms = d[2] === 's' ? Math.round(num * 1000) : Math.round(num);
          if (ms > 0) report.durations.add(`${ms}ms`);
        }
      }

      if (/(?:-webkit-)?backdrop-filter\s*:\s*(?!none\b)([^;}{]+)/i.test(line)) {
        report.backdropFilters.push({ file: rel, line: li + 1, lineText: line.trim().slice(0, 120) });
      }
    }
  }

  for (const file of [...htmlFiles, ...jsFiles]) {
    const rel = path.relative(ROOT, file);
    const raw = fs.readFileSync(file, 'utf8');
    for (const h of extractColorHexes(raw, false)) {
      report.hexOutsideTokens.push({ file: rel, ...h });
    }
    const lines = raw.split('\n');
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      for (const m of line.matchAll(/style\s*=\s*["']([^"']+)["']/gi)) {
        const st = m[1].trim();
        if (!st || /^display\s*:\s*none;?$/i.test(st)) continue;
        report.inlineStyles.push({ file: rel, line: li + 1, style: st.slice(0, 100) });
      }
      for (const m of line.matchAll(/font-size\s*:\s*(\d+(?:\.\d+)?)px/gi)) {
        if (parseFloat(m[1]) < 12) {
          report.sub12pxFontSizes.push({ file: rel, line: li + 1, value: `${m[1]}px` });
        }
      }
      for (const m of line.matchAll(/z-index\s*:\s*(\d+)/gi)) {
        const z = parseInt(m[1], 10);
        if (z > report.maxZIndex) report.maxZIndex = z;
        if (z > 70) {
          report.zIndexOver70.push({ file: rel, line: li + 1, value: z });
        }
      }
    }
  }

  const summary = {
    cssFiles: report.cssFilesCount,
    unbalancedCss: report.unbalancedCss.length,
    commaMediaErrors: report.commaMediaCss.length,
    distinctFontSizes: report.fontSizes.size,
    numericFontSizesOutsideTokens: report.numericFontSizesOutsideTokens.size,
    sub12pxFontSizes: report.sub12pxFontSizes.length,
    distinctBorderRadii: report.borderRadii.size,
    distinctBoxShadows: report.boxShadows.size,
    distinctZIndices: report.zIndices.size,
    maxZIndex: report.maxZIndex,
    zIndexOver70: report.zIndexOver70.length,
    distinctDurations: report.durations.size,
    durationsList: [...report.durations].sort(),
    distinctLineHeights: report.lineHeights.size,
    distinctFontWeights: report.fontWeights.size,
    fontWeightsList: [...report.fontWeights].sort(),
    distinctSpacingPx: report.spacingPxValues.size,
    offGridSpacingPx: [...report.offGridSpacingPx].sort(),
    mediaWidthBreakpoints: [...report.mediaWidthBreakpoints].sort((a, b) => parseFloat(a) - parseFloat(b)),
    backdropFilterUsages: report.backdropFilters.length,
    hexOutsideTokens: report.hexOutsideTokens.length,
    inlineStyleAttrs: report.inlineStyles.length,
  };

  if (JSON_OUT) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log('=== CSS & Design Token Audit ===');
    console.log(`CSS files scanned:             ${summary.cssFiles}`);
    console.log(`Unbalanced CSS files:          ${summary.unbalancedCss}`);
    console.log(`Comma-@media errors:           ${summary.commaMediaErrors}`);
    console.log(`Distinct font-sizes:           ${summary.distinctFontSizes} (numeric outside tokens: ${summary.numericFontSizesOutsideTokens})`);
    console.log(`Font sizes < 12px:             ${summary.sub12pxFontSizes}`);
    console.log(`Distinct border-radius:        ${summary.distinctBorderRadii}`);
    console.log(`Distinct box-shadow:           ${summary.distinctBoxShadows}`);
    console.log(`Distinct z-index (max ${summary.maxZIndex}):   ${summary.distinctZIndices}`);
    console.log(`z-index > 70:                  ${summary.zIndexOver70}`);
    console.log(`Distinct durations:            ${summary.distinctDurations} (${summary.durationsList.join(', ')})`);
    console.log(`Distinct line-heights:         ${summary.distinctLineHeights}`);
    console.log(`Distinct font-weights:         ${summary.distinctFontWeights} (${summary.fontWeightsList.join(', ')})`);
    console.log(`Distinct spacing px:           ${summary.distinctSpacingPx} (off-4px-grid: ${summary.offGridSpacingPx.length}: ${summary.offGridSpacingPx.join(', ')})`);
    console.log(`@media width breakpoints:      ${summary.mediaWidthBreakpoints.length} (${summary.mediaWidthBreakpoints.join(', ')})`);
    console.log(`backdrop-filter usages:        ${summary.backdropFilterUsages}`);
    console.log(`Hex outside tokens.css:        ${summary.hexOutsideTokens}`);
    console.log(`Inline style= attrs:           ${summary.inlineStyleAttrs}`);
  }

  if (process.argv.includes('--verbose')) {
    if (report.sub12pxFontSizes.length) console.log('\n[font-size < 12px]', report.sub12pxFontSizes.slice(0, 30));
    if (report.zIndexOver70.length) console.log('\n[z-index > 70]', report.zIndexOver70.slice(0, 30));
    if (report.backdropFilters.length) console.log('\n[backdrop-filter]', report.backdropFilters.slice(0, 20));
    if (report.hexOutsideTokens.length) console.log('\n[hex outside tokens.css]', report.hexOutsideTokens.slice(0, 40));
    if (report.inlineStyles.length) console.log('\n[inline styles]', report.inlineStyles.slice(0, 30));
  }

  if (STRICT) {
    const failures = [];
    if (report.unbalancedCss.length) failures.push(`Unbalanced CSS: ${report.unbalancedCss.join(', ')}`);
    if (report.commaMediaCss.length) failures.push(`Comma @media: ${report.commaMediaCss.join(', ')}`);
    if (report.sub12pxFontSizes.length) failures.push(`Found ${report.sub12pxFontSizes.length} font-size < 12px`);
    if (report.zIndexOver70.length) failures.push(`Found ${report.zIndexOver70.length} z-index > 70`);
    if (report.hexOutsideTokens.length) failures.push(`Found ${report.hexOutsideTokens.length} raw #hex outside css/tokens.css`);
    if (failures.length) {
      console.error('\nSTRICT AUDIT FAILED:\n - ' + failures.join('\n - '));
      process.exit(1);
    }
    console.log('\nSTRICT AUDIT PASSED');
  }
}

run();
