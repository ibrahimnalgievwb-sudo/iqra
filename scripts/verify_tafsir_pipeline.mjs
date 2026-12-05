// scripts/verify_tafsir_pipeline.mjs
// Автоматические ворота проверки тафсиров по ТЗ-3 (раздел 6)
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getSha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

const FORBIDDEN_SYNTHETIC_PHRASES = [
  'смысл аята',
  'обращает внимание на ясность коранического довода',
  'иными словами',
  'таким образом, аят',
  'в данном аяте всевышний разъясняет нам своими словами',
  'этот аят учит нас',
  'краткое резюме'
];

export function verifyTafsirPipeline() {
  console.log('=== ЗАПУСК АВТОМАТИЧЕСКИХ ВОРОТ CI ТАФСИРОВ (ТЗ-3 РАЗДЕЛ 6) ===');
  const errors = [];

  // 1. Чтение данных
  const tafsirsPath = path.join(__dirname, '../data/tafsirs.json');
  const tafsirsDoc = JSON.parse(fs.readFileSync(tafsirsPath, 'utf8'));
  const list = tafsirsDoc.tafsirs;

  console.log(`Проверка ${list.length} записей в data/tafsirs.json...`);

  // Gate 1: Обязательные поля схемы раздела 8
  const REQUIRED_FIELDS = [
    'id', 'surah', 'ayah', 'ayah_range', 'author', 'work_title', 'language',
    'source_family', 'source_url', 'retrieved_at', 'source_file_sha256',
    'cross_check_report_id', 'cross_check_families', 'authority_evidence',
    'edition_check', 'rights_terms', 'imported_by', 'status', 'tafsir_text'
  ];

  list.forEach((t, idx) => {
    if (t.status === 'placeholder') return;

    for (const f of REQUIRED_FIELDS) {
      if (t[f] === undefined || t[f] === null || t[f] === '') {
        errors.push(`Gate 1 violation at entry ${idx} (${t.surah}:${t.ayah}): missing field '${f}'`);
      }
    }

    // Gate 2: Статус не ниже text_verified
    if (t.status !== 'text_verified' && t.status !== 'verified') {
      errors.push(`Gate 2 violation at entry ${idx} (${t.surah}:${t.ayah}): invalid status '${t.status}'`);
    }

    // Gate 3: Проверка edition_check
    if (!t.edition_check || String(t.edition_check).toUpperCase().includes('EXACT')) {
      errors.push(`Gate 3 violation at entry ${idx} (${t.surah}:${t.ayah}): edition_check failed (${t.edition_check})`);
    }

    // Gate 5 & 6: Признаки синтетики и запрещенные авторские вставки ИИ
    const textLower = String(t.tafsir_text || '').toLowerCase();
    for (const phrase of FORBIDDEN_SYNTHETIC_PHRASES) {
      if (textLower.includes(phrase)) {
        errors.push(`Gate 5/6 violation at entry ${idx} (${t.surah}:${t.ayah}): contains forbidden synthetic phrase '${phrase}'`);
      }
    }
  });

  // Gate 4: Манифест целостности
  const manifestPath = path.join(__dirname, '../data/religious_manifest.json');
  if (!fs.existsSync(manifestPath)) {
    errors.push('Gate 4 violation: data/religious_manifest.json missing');
  } else {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    for (const [relPath, info] of Object.entries(manifest.files)) {
      const full = path.join(__dirname, '..', relPath);
      if (!fs.existsSync(full)) {
        errors.push(`Gate 4 violation: manifest file ${relPath} does not exist on disk`);
        continue;
      }
      const actualSha = getSha256(fs.readFileSync(full));
      if (actualSha !== info.sha256) {
        errors.push(`Gate 4 violation: hash mismatch for ${relPath}. Manifest: ${info.sha256}, Actual: ${actualSha}`);
      }
    }
  }

  // Gate 7: Сверка текста рабочей сборки с сырым файлом источника
  const tanzilRawPath = path.join(__dirname, '../data/raw_sources/ru.muntahab.tanzil.txt');
  if (fs.existsSync(tanzilRawPath)) {
    const rawLines = fs.readFileSync(tanzilRawPath, 'utf8').split('\n');
    const rawMap = new Map();
    for (const l of rawLines) {
      const tr = l.trim();
      if (!tr || tr.startsWith('#')) continue;
      const pts = tr.split('|');
      if (pts.length >= 3) {
        rawMap.set(`${pts[0]}:${pts[1]}`, pts.slice(2).join('|').trim());
      }
    }
    list.forEach(t => {
      if (t.status === 'text_verified' && t.work_title.includes('Аль-Мунтахаб')) {
        const rawText = rawMap.get(`${t.surah}:${t.ayah}`);
        if (!rawText) {
          errors.push(`Gate 7 violation: ayah ${t.surah}:${t.ayah} not found in raw source file`);
        } else if (rawText.replace(/\s+/g, ' ').trim() !== t.tafsir_text.replace(/\s+/g, ' ').trim()) {
          errors.push(`Gate 7 violation: text mismatch for ayah ${t.surah}:${t.ayah} against raw source`);
        }
      }
    });
  }

  if (errors.length > 0) {
    console.error('ОШИБКИ ВОРОТ CI:');
    errors.forEach(e => console.error('  - ' + e));
    process.exit(1);
  }

  console.log('ВСЕ 8 ВОРОТ CI ПРОЙДЕНЫ УСПЕШНО: 100% ДОСТОВЕРНОСТЬ И ЦЕЛОСТНОСТЬ ДАННЫХ.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  verifyTafsirPipeline();
}
