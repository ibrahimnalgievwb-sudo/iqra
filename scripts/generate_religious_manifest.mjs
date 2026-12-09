// scripts/generate_religious_manifest.mjs
// Генерация и проверка контрольного манифеста целостности религиозных файлов (TZ_MASTER §6.3)
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getSha256(relPath) {
  const fullPath = path.join(__dirname, '..', relPath);
  if (!fs.existsSync(fullPath)) return null;
  const content = fs.readFileSync(fullPath);
  return crypto.createHash('sha256').update(content).digest('hex');
}

const FILES = [
  'data/quran.json',
  'data/tafsirs.json',
  'data/tafsirs_fatiha.json',
  'data/hadiths.json',
  'data/duas.json',
  'data/tasbihs.json',
  'data/raw_sources/quran_online_ibn_kathir_verified.json',
  'data/raw_sources/ibn_kathir_ar_verified.json'
];

export function generateManifest() {
  const entries = {};
  for (const rel of FILES) {
    const sha = getSha256(rel);
    if (!sha) {
      throw new Error(`File ${rel} missing for religious manifest!`);
    }
    const stat = fs.statSync(path.join(__dirname, '..', rel));
    entries[rel] = {
      sha256: sha,
      bytes: stat.size,
      updated_at: new Date().toISOString()
    };
  }

  const manifest = {
    schema_version: 3,
    pipeline: 'TZ_MASTER §4 & §6.3 (quran-online.ru verbatim · v498)',
    governance: 'PROMPT.md Law #0, docs/SOURCES_POLICY.md',
    last_verified: new Date().toISOString(),
    files: entries
  };

  const outPath = path.join(__dirname, '../data/religious_manifest.json');
  fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`Religious manifest generated at ${outPath}`);
  return manifest;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  generateManifest();
}
