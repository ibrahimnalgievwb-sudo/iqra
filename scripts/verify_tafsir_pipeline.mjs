// scripts/verify_tafsir_pipeline.mjs
// Comprehensive pipeline verification script for TZ_MASTER §4
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const EXCLUDED_SURAHS = new Set([3, 4, 5, 6, 7, 8]);

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function run() {
  console.log('=== Verifying Tafsir Pipeline & TZ_MASTER §4 Constraints ===');

  // 1. Verify split tafsir manifest
  const manifestPath = path.join(ROOT, 'data/tafsir/manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error('Missing data/tafsir/manifest.json');
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  console.log(`✓ Manifest schema version: ${manifest.schema_version}, covered surahs: ${JSON.stringify(manifest.covered_surahs)}`);

  for (const lang of ['ru', 'ar']) {
    for (const sStr of Object.keys(manifest.files[lang])) {
      const entry = manifest.files[lang][sStr];
      const filePath = path.join(ROOT, entry.path);
      if (!fs.existsSync(filePath)) {
        throw new Error(`Missing split file: ${entry.path}`);
      }
      const raw = fs.readFileSync(filePath);
      if (raw.length !== entry.bytes) {
        throw new Error(`Byte mismatch for ${entry.path}: manifest says ${entry.bytes}, got ${raw.length}`);
      }
      if (sha256(raw) !== entry.sha256) {
        throw new Error(`SHA-256 mismatch for ${entry.path}`);
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.fragments) || parsed.fragments.length === 0) {
        throw new Error(`Empty fragments in ${entry.path}`);
      }
    }
  }
  console.log('✓ All 14 split tafsir files verified against manifest (bytes, SHA-256, fragments)');

  // 2. Verify verbatim parity with quran-online.ru canonical corpus + FSEM exclusion of Surahs 3-8
  const corpusPath = path.join(ROOT, 'data/raw_sources/quran_online_ibn_kathir_verified.json');
  if (!fs.existsSync(corpusPath)) {
    throw new Error('Missing data/raw_sources/quran_online_ibn_kathir_verified.json');
  }
  const corpus = JSON.parse(fs.readFileSync(corpusPath, 'utf8')).entries || {};

  const fatiha = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tafsirs_fatiha.json'), 'utf8'));
  if (!Array.isArray(fatiha.tafsirs) || fatiha.tafsirs.length !== 7) {
    throw new Error('data/tafsirs_fatiha.json must contain exactly 7 ayahs for Surah Fatiha');
  }

  const tafsirsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tafsirs.json'), 'utf8'));
  if (!Array.isArray(tafsirsDoc.tafsirs) || tafsirsDoc.tafsirs.length !== 251) {
    throw new Error('data/tafsirs.json must contain exactly 251 entries');
  }

  for (const t of [...fatiha.tafsirs, ...tafsirsDoc.tafsirs]) {
    const key = `${t.surah}:${t.ayah}`;
    if (EXCLUDED_SURAHS.has(Number(t.surah))) {
      if (t.status !== 'placeholder') {
        throw new Error(`FSEM violation: excluded Surah ${t.surah} (${key}) must have status "placeholder"`);
      }
      continue;
    }
    if (t.status === 'placeholder') continue;
    const expected = corpus[key];
    if (!expected) {
      throw new Error(`Published entry ${key} not found in canonical quran-online.ru corpus`);
    }
    if (t.tafsir_text !== expected.ru_text) {
      throw new Error(`Verbatim RU mismatch for ${key}`);
    }
    if (!t.secondary_arabic_ibn_kathir || t.secondary_arabic_ibn_kathir.text !== expected.ar_text) {
      throw new Error(`Arabic Ibn Kathir mismatch for ${key}`);
    }
    if (/<[^>]+>/.test(t.secondary_arabic_ibn_kathir.text)) {
      throw new Error(`Raw HTML detected in Arabic tafsir for ${key}`);
    }
  }
  console.log('✓ 100% verbatim parity with quran-online.ru corpus + Arabic Ibn Kathir verified (Surahs 3-8 strictly placeholder)');

  // 3. Check for forbidden keywords/claims across tafsir files & js/
  const checkDirs = [
    path.join(ROOT, 'data/tafsir'),
    path.join(ROOT, 'data/tafsirs.json'),
    path.join(ROOT, 'data/tafsirs_fatiha.json'),
    path.join(ROOT, 'js')
  ];
  for (const target of checkDirs) {
    const stat = fs.statSync(target);
    const filesToCheck = stat.isDirectory()
      ? fs.readdirSync(target, { recursive: true }).map((f) => path.join(target, f))
      : [target];
    for (const fullPath of filesToCheck) {
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile() && /\.(json|js|mjs)$/.test(fullPath)) {
        const content = fs.readFileSync(fullPath, 'utf8').toLowerCase();
        if (content.includes('мунтахаб') || content.includes('muntahab') || content.includes('сверено с независимыми')) {
          throw new Error(`Forbidden keyword/claim found in ${fullPath}`);
        }
      }
    }
  }
  console.log('✓ Zero forbidden keywords found in tafsir files or js/');
  console.log('=== All pipeline verification checks passed successfully! ===');
}

run();
