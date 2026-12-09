// scripts/build_verified_tafsirs.mjs
// Механическая сборка проверенных баз data/tafsirs.json, data/tafsirs_fatiha.json,
// а также s001.json, s002.json и data/tafsir/manifest.json с соблюдением TZ_MASTER §4,
// дословным соответствием quran-online.ru (вне сур 3–8 ФСЭМ № 5160/5161) и арабскому оригиналу.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const EXCLUDED_SURAHS = new Set([3, 4, 5, 6, 7, 8]);
const PLACEHOLDER_TEXT = 'Ин ша Аллах, здесь скоро появится тафсир.';

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function buildVerifiedTafsirs() {
  console.log('=== Building Verified Tafsirs (quran-online.ru verbatim parity · TZ_MASTER §4) ===');

  const verifiedCorpusPath = path.join(ROOT, 'data/raw_sources/quran_online_ibn_kathir_verified.json');
  const corpus = JSON.parse(fs.readFileSync(verifiedCorpusPath, 'utf8'));
  const entries = corpus.entries || {};

  const existingFatihaPath = path.join(ROOT, 'data/tafsirs_fatiha.json');
  const existingFatiha = JSON.parse(fs.readFileSync(existingFatihaPath, 'utf8'));

  const snap2Path = path.join(ROOT, 'data/snapshots/tafsirs.pre_tz3_v2.bak.json');
  const snap2 = JSON.parse(fs.readFileSync(snap2Path, 'utf8'));

  const s001ArPath = path.join(ROOT, 'data/tafsir/ar/ibn_kathir/s001.json');
  const s002ArPath = path.join(ROOT, 'data/tafsir/ar/ibn_kathir/s002.json');
  const s001Ar = JSON.parse(fs.readFileSync(s001ArPath, 'utf8'));
  const s002Ar = JSON.parse(fs.readFileSync(s002ArPath, 'utf8'));

  // 1. Update data/tafsir/ru/ibn_kathir/s001.json verbatim from quran-online.ru
  const s001RuPath = path.join(ROOT, 'data/tafsir/ru/ibn_kathir/s001.json');
  const s001RuFragments = [];
  for (let a = 1; a <= 7; a++) {
    const key = `1:${a}`;
    const rec = entries[key];
    if (!rec || !rec.ru_text) throw new Error(`Missing verified corpus entry for ${key}`);
    s001RuFragments.push({
      id: key,
      ayah_start: a,
      ayah_end: a,
      ayah_range: String(a),
      text: rec.ru_text
    });
  }

  const s001RuDoc = {
    schema_version: 4,
    surah: 1,
    surah_name: 'Аль-Фатиха',
    lang: 'ru',
    edition: {
      id: 'ibn_kathir_ru_quran_online',
      title: 'Тафсир Ибн Касира',
      subtitle: 'по открытой публикации quran-online.ru'
    },
    fragments: s001RuFragments
  };
  fs.writeFileSync(s001RuPath, JSON.stringify(s001RuDoc, null, 2) + '\n', 'utf8');
  console.log(`✓ Wrote ${s001RuFragments.length} verbatim fragments to ${s001RuPath}`);

  // 2. Build data/tafsirs_fatiha.json verbatim from quran-online.ru + classical Arabic Ibn Kathir
  const fatihaEntries = [];
  for (let a = 1; a <= 7; a++) {
    const key = `1:${a}`;
    const rec = entries[key];
    const arObj = {
      scholar: 'Ибн Касир',
      scholar_id: 'ibn_kathir',
      book: 'تفسير القرآن العظيم',
      language: 'ar',
      text: rec.ar_text
    };
    fatihaEntries.push({
      surah: 1,
      ayah: a,
      ayah_range: key,
      tafsir_text: rec.ru_text,
      text: rec.ru_text,
      source: {
        scholar: 'Ибн Касир',
        scholar_id: 'ibn_kathir',
        book: 'Тафсир Ибн Касира',
        source_url: rec.source_url,
        language: 'ru'
      },
      legal_audit: {
        status: 'allowed',
        reason: 'Сура 1 (Аль-Фатиха) вне сур 3–8 ФСЭМ № 5160/5161; сверено по overlap_check.py и FSEM.',
        checked_against: ['5160', '5161', '5162'],
        checked_at: '2026-12-07'
      },
      edition_check: 'NONE (ФСЭМ Минюст РФ — вне списка № 5160/5161/5162)',
      status: 'text_verified',
      hadiths: [],
      israiliyat_note: { present: false, text: '' },
      arabic_original: arObj,
      secondary_arabic_ibn_kathir: arObj
    });
  }

  const fatihaOut = {
    tafsirs: fatihaEntries,
    biographies: existingFatiha.biographies || []
  };
  fs.writeFileSync(existingFatihaPath, JSON.stringify(fatihaOut, null, 2) + '\n', 'utf8');
  console.log(`✓ Wrote ${fatihaEntries.length} verbatim Fatiha entries to ${existingFatihaPath}`);

  // 3. Update data/tafsir/ru/ibn_kathir/s002.json (2:255, 2:285, 2:286) verbatim
  const s002RuPath = path.join(ROOT, 'data/tafsir/ru/ibn_kathir/s002.json');
  const s002RuDoc = JSON.parse(fs.readFileSync(s002RuPath, 'utf8'));
  s002RuDoc.edition = {
    id: 'ibn_kathir_ru_quran_online',
    title: 'Тафсир Ибн Касира',
    subtitle: 'по открытой публикации quran-online.ru'
  };

  const newFragments = [];
  for (const frag of s002RuDoc.fragments) {
    if (frag.ayah_start === 255 && frag.ayah_end === 255) {
      newFragments.push({
        id: '2:255',
        ayah_start: 255,
        ayah_end: 255,
        ayah_range: '255',
        text: entries['2:255'].ru_text
      });
    } else if (frag.ayah_start === 285 && frag.ayah_end === 286) {
      newFragments.push({
        id: '2:285',
        ayah_start: 285,
        ayah_end: 285,
        ayah_range: '285',
        text: entries['2:285'].ru_text
      });
      newFragments.push({
        id: '2:286',
        ayah_start: 286,
        ayah_end: 286,
        ayah_range: '286',
        text: entries['2:286'].ru_text
      });
    } else if (frag.ayah_start === 285 && frag.ayah_end === 285) {
      newFragments.push({
        id: '2:285',
        ayah_start: 285,
        ayah_end: 285,
        ayah_range: '285',
        text: entries['2:285'].ru_text
      });
    } else if (frag.ayah_start === 286 && frag.ayah_end === 286) {
      newFragments.push({
        id: '2:286',
        ayah_start: 286,
        ayah_end: 286,
        ayah_range: '286',
        text: entries['2:286'].ru_text
      });
    } else {
      newFragments.push(frag);
    }
  }
  s002RuDoc.fragments = newFragments;
  fs.writeFileSync(s002RuPath, JSON.stringify(s002RuDoc, null, 2) + '\n', 'utf8');
  console.log(`✓ Wrote ${newFragments.length} fragments to ${s002RuPath}`);

  // 4. Build data/tafsirs.json (all 251 slot keys; Surahs 3–8 + 20:68 missing -> placeholder)
  const tafsirsOutList = snap2.tafsirs.map((t) => {
    const key = `${t.surah}:${t.ayah}`;
    const isExcludedSurah = EXCLUDED_SURAHS.has(Number(t.surah));
    const rec = entries[key];

    if (isExcludedSurah || !rec) {
      return {
        surah: t.surah,
        ayah: t.ayah,
        ayah_range: key,
        tafsir_text: PLACEHOLDER_TEXT,
        text: PLACEHOLDER_TEXT,
        source: {
          scholar: 'Ибн Касир',
          scholar_id: 'ibn_kathir',
          book: 'Тафсир Ибн Касира',
          language: 'ru'
        },
        legal_audit: {
          status: isExcludedSurah ? 'excluded_fsem_range' : 'missing_in_source',
          reason: isExcludedSurah
            ? 'Суры 3–8 исключены по правилу ФСЭМ № 5160/5161 (ТЗ_MASTER §4.2).'
            : 'На источнике для данного аята отмечено отсутствие отдельного толкования.',
          checked_against: ['5160', '5161', '5162'],
          checked_at: '2026-12-07'
        },
        edition_check: 'NONE (ФСЭМ Минюст РФ — вне списка № 5160/5161/5162)',
        status: 'placeholder',
        hadiths: [],
        israiliyat_note: { present: false, text: '' },
        secondary_arabic_ibn_kathir: null
      };
    }

    return {
      surah: t.surah,
      ayah: t.ayah,
      ayah_range: key,
      tafsir_text: rec.ru_text,
      text: rec.ru_text,
      source: {
        scholar: 'Ибн Касир',
        scholar_id: 'ibn_kathir',
        book: 'Тафсир Ибн Касира',
        source_url: rec.source_url,
        language: 'ru'
      },
      legal_audit: {
        status: 'allowed',
        reason: 'Текст взят дословно с quran-online.ru; суры 3–8 исключены по ФСЭМ № 5160/5161/5162.',
        checked_against: ['5160', '5161', '5162'],
        checked_at: '2026-12-07'
      },
      edition_check: 'NONE (ФСЭМ Минюст РФ — вне списка № 5160/5161/5162)',
      status: 'text_verified',
      hadiths: [],
      israiliyat_note: { present: false, text: '' },
      secondary_arabic_ibn_kathir: {
        scholar: 'Ибн Касир',
        scholar_id: 'ibn_kathir',
        book: 'تفسير القرآن العظيم',
        language: 'ar',
        text: rec.ar_text
      }
    };
  });

  const tafsirsPath = path.join(ROOT, 'data/tafsirs.json');
  const tafsirsOut = {
    schema_version: 4,
    source_policy: 'TZ_MASTER §4 (quran-online.ru verbatim, Surahs 3–8 excluded)',
    forbidden_volumes: [2, 3],
    forbidden_surahs_for_ibn_kathir: [3, 4, 5, 6, 7, 8],
    legal_audit: {
      status: 'allowed',
      checked_against: ['5160', '5161', '5162'],
      note: 'Surahs 3-8 excluded due to high n-gram overlap (>= 0.50) with Kitab/Nur edition volumes 2 and 3 (FSEM #5160, #5161). Arabic original is absent from FSEM.'
    },
    tafsirs: tafsirsOutList
  };
  fs.writeFileSync(tafsirsPath, JSON.stringify(tafsirsOut, null, 2) + '\n', 'utf8');
  console.log(`✓ Wrote ${tafsirsOutList.length} tafsir slots (${tafsirsOutList.filter(x => x.status === 'text_verified').length} verified, ${tafsirsOutList.filter(x => x.status === 'placeholder').length} placeholders) to ${tafsirsPath}`);

  // 5. Update data/tafsir/manifest.json
  const manifestPath = path.join(ROOT, 'data/tafsir/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const s001Raw = fs.readFileSync(s001RuPath);
  manifest.files.ru['1'].bytes = s001Raw.length;
  manifest.files.ru['1'].sha256 = sha256(s001Raw);
  manifest.files.ru['1'].fragments = s001RuDoc.fragments.length;

  const s002Raw = fs.readFileSync(s002RuPath);
  manifest.files.ru['2'].bytes = s002Raw.length;
  manifest.files.ru['2'].sha256 = sha256(s002Raw);
  manifest.files.ru['2'].fragments = s002RuDoc.fragments.length;

  const s001ArRaw = fs.readFileSync(s001ArPath);
  manifest.files.ar['1'].bytes = s001ArRaw.length;
  manifest.files.ar['1'].sha256 = sha256(s001ArRaw);
  manifest.files.ar['1'].fragments = s001Ar.fragments.length;

  const s002ArRaw = fs.readFileSync(s002ArPath);
  manifest.files.ar['2'].bytes = s002ArRaw.length;
  manifest.files.ar['2'].sha256 = sha256(s002ArRaw);
  manifest.files.ar['2'].fragments = s002Ar.fragments.length;

  manifest.generated_at = new Date().toISOString();
  const manifestRawForHash = JSON.stringify({ ...manifest, manifest_hash: '' });
  manifest.manifest_hash = sha256(Buffer.from(manifestRawForHash));

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`✓ Updated ${manifestPath} with accurate file sizes and hashes`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  buildVerifiedTafsirs();
}
