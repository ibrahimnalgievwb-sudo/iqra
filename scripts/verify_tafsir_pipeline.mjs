// scripts/verify_tafsir_pipeline.mjs
// Автоматические ворота проверки тафсиров по ТЗ-3 (редакция 2.0, раздел 6 — 8 ворот)
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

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

const HTML_TAG_RE = /<\/?(?:p|span|div|br|b|i|em|strong|a|h[1-6])\b[^>]*>/i;

const REQUIRED_FIELDS = [
  'id', 'surah', 'ayah', 'ayah_range', 'author', 'work_title', 'translator', 'language',
  'source_family', 'source_url', 'cross_check_url', 'retrieved_at', 'source_file_sha256',
  'cross_check_report_id', 'cross_check_families', 'authority_evidence',
  'edition_check', 'rights_terms', 'imported_by', 'status', 'tafsir_text'
];

export function verifyTafsirPipeline() {
  console.log('=== ЗАПУСК 8 АВТОМАТИЧЕСКИХ ВОРОТ CI ТАФСИРОВ (ТЗ-3 РАЗДЕЛ 6) ===');
  const errors = [];

  const tafsirsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tafsirs.json'), 'utf8'));
  const fatihaDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tafsirs_fatiha.json'), 'utf8'));

  const datasets = [
    { name: 'data/tafsirs.json', list: tafsirsDoc.tafsirs || [] },
    { name: 'data/tafsirs_fatiha.json', list: fatihaDoc.tafsirs || [] }
  ];

  // Load raw sources for Gate 7
  const tanzilRawPath = path.join(ROOT, 'data/raw_sources/ru.muntahab.tanzil.txt');
  const rawMap = new Map();
  if (!fs.existsSync(tanzilRawPath)) {
    errors.push('Gate 7 violation: data/raw_sources/ru.muntahab.tanzil.txt missing');
  } else {
    for (const l of fs.readFileSync(tanzilRawPath, 'utf8').split('\n')) {
      const tr = l.trim();
      if (!tr || tr.startsWith('#')) continue;
      const pts = tr.split('|');
      if (pts.length >= 3) rawMap.set(`${pts[0]}:${pts[1]}`, pts.slice(2).join('|').trim());
    }
  }

  const arMuntahabPath = path.join(ROOT, 'data/raw_sources/muntahab_ar_cross_checked.json');
  const arMuntahabMap = fs.existsSync(arMuntahabPath)
    ? JSON.parse(fs.readFileSync(arMuntahabPath, 'utf8'))
    : {};

  const ikArPath = path.join(ROOT, 'data/raw_sources/ibn_kathir_ar_verified.json');
  const ikArMap = fs.existsSync(ikArPath)
    ? JSON.parse(fs.readFileSync(ikArPath, 'utf8'))
    : {};

  const fatihaSnapPath = path.join(ROOT, 'data/snapshots/tafsirs_fatiha.pre_tz3_v2.bak.json');
  const fatihaSnapMap = new Map();
  if (fs.existsSync(fatihaSnapPath)) {
    const snapDoc = JSON.parse(fs.readFileSync(fatihaSnapPath, 'utf8'));
    for (const sItem of (snapDoc.tafsirs || [])) {
      fatihaSnapMap.set(`${sItem.surah}:${sItem.ayah}`, sItem);
    }
  }

  for (const ds of datasets) {
    console.log(`Проверка ${ds.list.length} записей в ${ds.name}...`);
    ds.list.forEach((t, idx) => {
      if (t.status === 'placeholder') return;
      const loc = `${ds.name}[${idx}] (${t.surah}:${t.ayah})`;

      // Gate 1: Схема раздела 8 и независимые семейства
      for (const f of REQUIRED_FIELDS) {
        if (t[f] === undefined || t[f] === null || t[f] === '') {
          errors.push(`Gate 1 violation at ${loc}: missing field '${f}'`);
        }
      }
      if (!Array.isArray(t.cross_check_families) || t.cross_check_families.length < 2) {
        errors.push(`Gate 1 violation at ${loc}: cross_check_families must contain >= 2 independent families`);
      } else if (t.cross_check_families.some(fam => String(fam).includes('Q-Translate'))) {
        errors.push(`Gate 1 violation at ${loc}: mirror Q-Translate cannot be cited as an independent family`);
      }

      // Gate 2: Статус строго text_verified (ИИ не вправе ставить approved)
      if (t.status !== 'text_verified') {
        errors.push(`Gate 2 violation at ${loc}: status must be 'text_verified', got '${t.status}'`);
      }
      if (t.approved_by !== null) {
        errors.push(`Gate 2 violation at ${loc}: approved_by must be null until human review`);
      }

      // Gate 3: Сверка ФСЭМ (NONE обязателен для Аль-Мунтахаб)
      const edCheck = String(t.edition_check || '').toUpperCase();
      if (!edCheck.includes('NONE') || edCheck.includes('EXACT') || edCheck.includes('ADJACENT')) {
        errors.push(`Gate 3 violation at ${loc}: edition_check failed (${t.edition_check})`);
      }

      // Gate 5 & 6: Анти-синтетика ИИ и отсутствие сырого HTML / поломанных лигатур
      const textLower = String(t.tafsir_text || '').toLowerCase();
      for (const phrase of FORBIDDEN_SYNTHETIC_PHRASES) {
        if (textLower.includes(phrase)) {
          errors.push(`Gate 5/6 violation at ${loc}: contains forbidden synthetic phrase '${phrase}'`);
        }
      }
      if (HTML_TAG_RE.test(t.tafsir_text || '')) {
        errors.push(`Gate 6 violation at ${loc}: tafsir_text contains raw HTML tags`);
      }

      // Проверка 1-к-1 соответствия арабского оригинала Аль-Мунтахаб
      const key = `${t.surah}:${t.ayah}`;
      if (!t.arabic_original || !t.arabic_original.text) {
        errors.push(`Gate 7 violation at ${loc}: missing arabic_original (Al-Muntahab AR)`);
      } else {
        if (t.arabic_original.scholar_id !== 'muntahab') {
          errors.push(`Gate 7 violation at ${loc}: arabic_original scholar_id must match Russian ('muntahab'), got '${t.arabic_original.scholar_id}'`);
        }
        if (HTML_TAG_RE.test(t.arabic_original.text)) {
          errors.push(`Gate 6 violation at ${loc}: arabic_original.text contains raw HTML tags`);
        }
        if (t.arabic_original.text.includes('\uFDFE')) {
          errors.push(`Gate 6 violation at ${loc}: arabic_original.text contains raw \\uFDFE ligature`);
        }
        const rawAr = arMuntahabMap[key];
        if (!rawAr || !rawAr.match || rawAr.text_ar !== t.arabic_original.text) {
          errors.push(`Gate 7 violation at ${loc}: arabic_original.text does not match verified Turath/Quranpedia raw source`);
        }
      }

      // Проверка отдельного русского текста тома 1 Ибн Касира для Аль-Фатихи (1:1..7, не входит в ФСЭМ № 5160/5161)
      if (t.secondary_russian_ibn_kathir) {
        const ikRu = t.secondary_russian_ibn_kathir;
        if (Number(t.surah) !== 1 || Number(ikRu.volume) !== 1) {
          errors.push(`Gate 3 violation at ${loc}: secondary_russian_ibn_kathir allowed ONLY for Surah 1 Vol. 1 (not FSEM #5160/#5161)`);
        }
        if (ikRu.scholar_id !== 'ibn_kathir' || !ikRu.translator) {
          errors.push(`Gate 1 violation at ${loc}: secondary_russian_ibn_kathir must declare scholar_id and translator`);
        }
        if (HTML_TAG_RE.test(ikRu.text || '')) {
          errors.push(`Gate 6 violation at ${loc}: secondary_russian_ibn_kathir.text contains raw HTML tags`);
        }
        const snapEntry = fatihaSnapMap.get(key);
        if (!snapEntry || snapEntry.tafsir_text !== ikRu.text) {
          errors.push(`Gate 7 violation at ${loc}: secondary_russian_ibn_kathir.text does not match pre-TZ3 Fatiha snapshot verbatim`);
        }
      }

      // Проверка отдельного классического оригинала Ибн Касира (если есть, 1:1..7 и 2:255)
      if (t.secondary_arabic_ibn_kathir) {
        const ik = t.secondary_arabic_ibn_kathir;
        if (ik.scholar_id !== 'ibn_kathir') {
          errors.push(`Gate 7 violation at ${loc}: secondary_arabic_ibn_kathir scholar_id must be 'ibn_kathir'`);
        }
        if (HTML_TAG_RE.test(ik.text || '')) {
          errors.push(`Gate 6 violation at ${loc}: secondary_arabic_ibn_kathir.text contains raw HTML tags`);
        }
        const rawIk = ikArMap[key];
        if (!rawIk || !rawIk.verified || rawIk.text_ar !== ik.text) {
          errors.push(`Gate 7 violation at ${loc}: secondary_arabic_ibn_kathir.text does not match verified KSU/Quran.com source`);
        }
      }

      // Gate 7: Сверка русского текста с сырым файлом Tanzil
      const rawRu = rawMap.get(key);
      if (!rawRu) {
        errors.push(`Gate 7 violation at ${loc}: ayah ${key} not found in raw Tanzil source`);
      } else if (rawRu.replace(/\s+/g, ' ').trim() !== t.tafsir_text.replace(/\s+/g, ' ').trim()) {
        errors.push(`Gate 7 violation at ${loc}: tafsir_text mismatch against raw Tanzil source`);
      }
    });
  }

  // Gate 4: Манифест целостности SHA-256
  const manifestPath = path.join(ROOT, 'data/religious_manifest.json');
  if (!fs.existsSync(manifestPath)) {
    errors.push('Gate 4 violation: data/religious_manifest.json missing');
  } else {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    for (const [relPath, info] of Object.entries(manifest.files || {})) {
      const full = path.join(ROOT, relPath);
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

  // Gate 8: Снапшоты отката до начала ТЗ-3 (раздел 2.1, условие 8)
  const requiredSnapshots = [
    'data/snapshots/tafsirs.pre_tz3_v2.bak.json',
    'data/snapshots/tafsirs_fatiha.pre_tz3_v2.bak.json'
  ];
  for (const relSnap of requiredSnapshots) {
    const fullSnap = path.join(ROOT, relSnap);
    if (!fs.existsSync(fullSnap)) {
      errors.push(`Gate 8 violation: rollback snapshot ${relSnap} is missing`);
    } else {
      try {
        const parsed = JSON.parse(fs.readFileSync(fullSnap, 'utf8'));
        if (!Array.isArray(parsed.tafsirs) || parsed.tafsirs.length === 0) {
          errors.push(`Gate 8 violation: snapshot ${relSnap} has empty/invalid tafsirs array`);
        }
      } catch {
        errors.push(`Gate 8 violation: snapshot ${relSnap} is corrupted JSON`);
      }
    }
  }

  if (errors.length > 0) {
    console.error('ОШИБКИ ВОРОТ CI:');
    errors.forEach(e => console.error('  - ' + e));
    process.exit(1);
  }

  console.log('ВСЕ 8 ВОРОТ CI ПРОЙДЕНЫ УСПЕШНО: 100% ДОСТОВЕРНОСТЬ, ПЕРЕКРЁСТНАЯ СВЕРКА И ЦЕЛОСТНОСТЬ ДАННЫХ.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  verifyTafsirPipeline();
}
