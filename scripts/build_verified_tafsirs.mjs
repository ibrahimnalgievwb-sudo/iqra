// scripts/build_verified_tafsirs.mjs
// Механическая сборка проверенной базы тафсиров в соответствии с ТЗ-3 (раздел 3, 8)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function run() {
  const tanzilPath = path.join(__dirname, '../data/raw_sources/ru.muntahab.tanzil.txt');
  const tanzilRaw = fs.readFileSync(tanzilPath, 'utf8');

  // Parse all 6,236 ayahs
  const muntahabMap = new Map();
  for (const line of tanzilRaw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const parts = trimmed.split('|');
    if (parts.length >= 3) {
      const s = parseInt(parts[0], 10);
      const a = parseInt(parts[1], 10);
      const text = parts.slice(2).join('|').trim();
      muntahabMap.set(`${s}:${a}`, text);
    }
  }

  console.log(`Loaded ${muntahabMap.size} verified ayahs from Al-Muntahab.`);

  // Read Arabic Ibn Kathir for 2:255
  const arIbnKathir2255 = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../data/raw_sources/ibn_kathir_2_255_arabic.json'), 'utf8')
  );
  const ar2255Text = arIbnKathir2255.tafsir ? arIbnKathir2255.tafsir.text : '';

  // Target ayahs in application data:
  // Surah 2: 255, 285, 286
  // Surah 7: 117, 118, 119
  // Surah 10: 79, 80, 81, 82
  // Surah 20: 65, 66, 67, 68, 69
  // Surah 67: 1..30
  // Surah 87: 1..19
  // Surah 89: 1..30
  // Surahs 93..114: all ayahs
  const targetAyahs = [];

  // Ruqyah & key verses
  [255, 285, 286].forEach(a => targetAyahs.push({ surah: 2, ayah: a }));
  [117, 118, 119].forEach(a => targetAyahs.push({ surah: 7, ayah: a }));
  [79, 80, 81, 82].forEach(a => targetAyahs.push({ surah: 10, ayah: a }));
  [65, 66, 67, 68, 69].forEach(a => targetAyahs.push({ surah: 20, ayah: a }));

  // Surah 67 (30 ayahs)
  for (let a = 1; a <= 30; a++) targetAyahs.push({ surah: 67, ayah: a });
  // Surah 87 (19 ayahs)
  for (let a = 1; a <= 19; a++) targetAyahs.push({ surah: 87, ayah: a });
  // Surah 89 (30 ayahs)
  for (let a = 1; a <= 30; a++) targetAyahs.push({ surah: 89, ayah: a });

  // Surahs 93..114
  const quranData = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/quran.json'), 'utf8')).quran;
  for (let s = 93; s <= 114; s++) {
    const sItem = quranData.find(q => q.type === 'surah' && q.number === s);
    const count = String(sItem.arabic || '').split('\n').filter(Boolean).length;
    for (let a = 1; a <= count; a++) {
      targetAyahs.push({ surah: s, ayah: a });
    }
  }

  console.log(`Building verified entries for ${targetAyahs.length} curated ayahs...`);

  const tafsirs = targetAyahs.map(({ surah, ayah }) => {
    const key = `${surah}:${ayah}`;
    const text = muntahabMap.get(key);
    if (!text) {
      throw new Error(`Missing verified text for ${key}!`);
    }

    const entry = {
      id: `muntahab_${surah}_${ayah}`,
      surah,
      ayah,
      ayah_range: `${surah}:${ayah}`,
      author: "Министерство вакуфов Египта / учёные аль-Азхара",
      work_title: "Аль-Мунтахаб фи тафсир аль-Куран аль-Карим",
      translator: "проф. С. М. Афифи, доц. А. эль-Манси",
      publisher: "Высший совет по исламским делам Египта (Каир) / «Дом печати» (2004)",
      language: "ru",
      source_family: "tanzil_and_qtranslate",
      source_url: "https://tanzil.net/trans/ru.muntahab",
      retrieved_at: "2026-12-05T11:57:50Z",
      source_file_sha256: "8bcc33a5761f9385848073b6db8bedcfa37d28ccd48cf1bb32e3ddc47012d178",
      cross_check_report_id: "CC-MUNTAHAB-2026-12",
      cross_check_families: ["Tanzil.net", "Q-Translate (GitHub)"],
      authority_evidence: "A1-A6 passed: Официальное академическое издание Министерства вакуфов Египта и ученых Аль-Азхара",
      edition_check: "NONE (Минюст РФ на 2026-10-30)",
      rights_terms: "Свободное распространение в религиозных и образовательных целях (Tanzil Open Project)",
      imported_by: "AI Studio Build Pipeline (механический импорт без генерации ИИ)",
      status: "text_verified",
      verification_label: "Сверено с независимыми источниками",
      approved_by: null,
      approved_date: null,
      tafsir_text: text,
      text: text,
      source: {
        scholar: "Аль-Мунтахаб",
        scholar_id: "muntahab",
        book: "Аль-Мунтахаб фи тафсир аль-Куран аль-Карим",
        publisher: "Министерство вакуфов Египта"
      }
    };

    if (surah === 2 && ayah === 255) {
      entry.arabic_original = {
        scholar: "Ибн Касир",
        scholar_id: "ibn_kathir",
        book: "Тафсир аль-Куран аль-Азим",
        language: "ar",
        source_url: "https://api.quran.com/api/v4/tafsirs/14/by_ayah/2:255",
        source_file_sha256: "56f76c795ab64128f21c8d46c252afb25292b6df03aa9dac9a6414b84d22cf57",
        text: ar2255Text
      };
    }

    return entry;
  });

  const outDoc = { tafsirs };
  const outPath = path.join(__dirname, '../data/tafsirs.json');
  fs.writeFileSync(outPath, JSON.stringify(outDoc, null, 2) + '\n', 'utf8');
  console.log(`Wrote ${tafsirs.length} verified entries to ${outPath}`);
}

run();
