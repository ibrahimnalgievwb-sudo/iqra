#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const isCheck = process.argv.includes('--check');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function parsePreCacheList(swContent) {
  const m = swContent.match(/const\s+PRECACHE_STATIC\s*=\s*\[([\s\S]*?)\];/);
  if (!m) throw new Error('PRECACHE_STATIC array not found in sw.js');
  const entries = [];
  const strRe = /['"]([^'"]+)['"]/g;
  let match;
  while ((match = strRe.exec(m[1])) !== null) {
    entries.push(match[1]);
  }
  return entries;
}

function parseSwVersion(swContent) {
  const m = swContent.match(/const\s+SW_VERSION\s*=\s*['"]([^'"]+)['"]\s*;/);
  if (!m) throw new Error('SW_VERSION not found in sw.js');
  return m[1];
}

function parseSwBuildHash(swContent) {
  const m = swContent.match(/const\s+BUILD_HASH\s*=\s*['"]([^'"]+)['"]\s*;/);
  return m ? m[1] : null;
}

function parseSchemaVersion(storageContent) {
  const m = storageContent.match(/(?:const|let|var)\s+DATA_SCHEMA_VERSION\s*=\s*(\d+)\s*;/);
  return m ? Number(m[1]) : 1;
}

function collectHtmlLocalShellAssets(indexHtml) {
  const assets = [];
  const linkRe = /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](\.\/[^"'?#]+)["']/gi;
  const scriptRe = /<script\b[^>]*src=["'](\.\/[^"'?#]+)["']/gi;
  let m;
  while ((m = linkRe.exec(indexHtml)) !== null) assets.push(m[1]);
  while ((m = scriptRe.exec(indexHtml)) !== null) assets.push(m[1]);
  return Array.from(new Set(assets));
}

function normalizeForHash(relFile, buf) {
  if (relFile === 'index.html') {
    const text = buf.toString('utf8').replace(
      /(window\.IQRA_BUILD_HASH\s*=\s*['"])[^'"]*(['"]\s*;)/,
      '$1__BUILD_HASH__$2'
    );
    return Buffer.from(text, 'utf8');
  }
  return buf;
}

function main() {
  const swContent = readText('sw.js');
  const indexHtml = readText('index.html');
  const storageContent = readText('js/storage.js');

  const swVersion = parseSwVersion(swContent);
  const shortVersion = swVersion.replace(/^iqra-/, '');
  const schemaVersion = parseSchemaVersion(storageContent);
  const precache = parsePreCacheList(swContent);

  if (precache.includes('./version.json') || precache.includes('version.json')) {
    throw new Error('PRECACHE_STATIC must NOT include version.json');
  }

  const resolvedDiskFiles = new Set();
  for (const entry of precache) {
    const cleanRel = entry === './' ? 'index.html' : entry.replace(/^\.\//, '');
    const full = path.join(ROOT, cleanRel);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
      throw new Error(`PRECACHE_STATIC entry missing on disk: ${entry} (${cleanRel})`);
    }
    resolvedDiskFiles.add(cleanRel);
  }

  const htmlLocalAssets = collectHtmlLocalShellAssets(indexHtml);
  for (const asset of htmlLocalAssets) {
    if (!precache.includes(asset)) {
      throw new Error(`Local shell asset referenced in index.html is missing from sw.js PRECACHE_STATIC: ${asset}`);
    }
  }

  const hash = crypto.createHash('sha256');
  const sortedFiles = Array.from(resolvedDiskFiles).sort();
  for (const relFile of sortedFiles) {
    const raw = fs.readFileSync(path.join(ROOT, relFile));
    hash.update(relFile + '\n');
    hash.update(normalizeForHash(relFile, raw));
    hash.update('\n');
  }
  const buildHash = hash.digest('hex').slice(0, 12);

  const expectedManifest = {
    version: shortVersion,
    swVersion,
    buildHash,
    schemaVersion,
  };

  if (isCheck) {
    const currentSwHash = parseSwBuildHash(swContent);
    if (currentSwHash !== buildHash) {
      throw new Error(`sw.js BUILD_HASH mismatch: expected ${buildHash}, got ${currentSwHash}`);
    }
    const verMatch = indexHtml.match(/window\.IQRA_VERSION\s*=\s*['"]([^'"]+)['"]\s*;/);
    const hashMatch = indexHtml.match(/window\.IQRA_BUILD_HASH\s*=\s*['"]([^'"]+)['"]\s*;/);
    if (!verMatch || verMatch[1] !== shortVersion) {
      throw new Error(`index.html window.IQRA_VERSION mismatch: expected ${shortVersion}, got ${verMatch && verMatch[1]}`);
    }
    if (!hashMatch || hashMatch[1] !== buildHash) {
      throw new Error(`index.html window.IQRA_BUILD_HASH mismatch: expected ${buildHash}, got ${hashMatch && hashMatch[1]}`);
    }
    const versionJsonPath = path.join(ROOT, 'version.json');
    if (!fs.existsSync(versionJsonPath)) {
      throw new Error('version.json does not exist');
    }
    const currentJson = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'));
    if (
      currentJson.version !== expectedManifest.version ||
      currentJson.swVersion !== expectedManifest.swVersion ||
      currentJson.buildHash !== expectedManifest.buildHash ||
      currentJson.schemaVersion !== expectedManifest.schemaVersion
    ) {
      throw new Error(`version.json mismatch: expected ${JSON.stringify(expectedManifest)}, got ${JSON.stringify(currentJson)}`);
    }
    console.log(`sync-build-version --check OK: ${swVersion} (${buildHash}), schema v${schemaVersion}, ${precache.length} precache entries verified.`);
    return;
  }

  let nextSw = swContent;
  if (/const\s+BUILD_HASH\s*=/.test(nextSw)) {
    nextSw = nextSw.replace(
      /(const\s+BUILD_HASH\s*=\s*['"])[^'"]*(['"]\s*;)/,
      `$1${buildHash}$2`
    );
  } else {
    nextSw = nextSw.replace(
      /(const\s+SW_VERSION\s*=\s*['"][^'"]+['"]\s*;[^\n]*\n)/,
      `$1const BUILD_HASH   = '${buildHash}';\n`
    );
  }
  if (nextSw !== swContent) {
    fs.writeFileSync(path.join(ROOT, 'sw.js'), nextSw, 'utf8');
  }

  let nextIndex = indexHtml
    .replace(/(window\.IQRA_VERSION\s*=\s*['"])[^'"]*(['"]\s*;)/, `$1${shortVersion}$2`)
    .replace(/(window\.IQRA_BUILD_HASH\s*=\s*['"])[^'"]*(['"]\s*;)/, `$1${buildHash}$2`);
  if (nextIndex !== indexHtml) {
    fs.writeFileSync(path.join(ROOT, 'index.html'), nextIndex, 'utf8');
  }

  const nextJsonStr = JSON.stringify(expectedManifest, null, 2) + '\n';
  fs.writeFileSync(path.join(ROOT, 'version.json'), nextJsonStr, 'utf8');
  console.log(`sync-build-version updated: ${swVersion} (${buildHash}), schema v${schemaVersion}.`);
}

main();
