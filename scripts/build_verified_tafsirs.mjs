// scripts/build_verified_tafsirs.mjs
// Механическая сборка проверенных баз data/tafsirs.json и data/tafsirs_fatiha.json
// в соответствии с ТЗ-3 (ред. 2.0, разделы 3, 4.3, 4.4, 8)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function buildEntry({ surah, ayah, ruText, muntahabAr, ibnKathirAr, ibnKathirRu, tanzilSha256, fatihaSnapSha256 }) {
  const entry = {
    id: `muntahab_${surah}_${ayah}`,
    surah,
    ayah,
    ayah_range: `${surah}:${ayah}`,
    author: "Министерство вакуфов Египта / учёные Аль-Азхара",
    work_title: "Аль-Мунтахаб фи тафсир аль-Куран аль-Карим",
    translator: "проф. С. М. Афифи, доц. А. эль-Манси",
    publisher: "Высший совет по исламским делам Египта (Каир) / «Дом печати» (2004)",
    language: "ru",
    source_family: "tanzil_and_falaq",
    source_url: "https://tanzil.net/trans/ru.muntahab",
    cross_check_url: `https://falaq.ru/quran/munt/${surah}`,
    retrieved_at: "2026-12-05T11:57:50Z",
    source_file_sha256: tanzilSha256,
    cross_check_report_id: "CC-MUNTAHAB-2026-12",
    cross_check_families: [
      "Tanzil.net",
      "Falaq.ru",
      "Turath.io (Book 836)",
      "Quranpedia.net"
    ],
    authority_evidence: "A1-A6 passed: Официальное академическое издание Министерства вакуфов Египта и учёных Аль-Азхара",
    edition_check: "NONE (Минюст РФ на 2026-10-30)",
    rights_terms: "Свободное распространение в религиозных и образовательных целях (Tanzil / Falaq)",
    imported_by: "AI Studio Build Pipeline (механический импорт без генерации ИИ)",
    status: "text_verified",
    verification_label: "Сверено с независимыми источниками",
    approved_by: null,
    approved_date: null,
    tafsir_text: ruText,
    text: ruText,
    source: {
      scholar: "Аль-Мунтахаб",
      scholar_id: "muntahab",
      book: "Аль-Мунтахаб фи тафсир аль-Куран аль-Карим",
      translator: "проф. С. М. Афифи, доц. А. эль-Манси",
      publisher: "Министерство вакуфов Египта / «Дом печати»"
    }
  };

  if (muntahabAr && muntahabAr.text_ar) {
    entry.arabic_original = {
      scholar: "Аль-Мунтахаб",
      scholar_id: "muntahab",
      book: "المنتخب في تفسير القرآن الكريم (وزارة الأوقاف المصرية)",
      language: "ar",
      source_url: muntahabAr.turath_url,
      cross_check_url: muntahabAr.quranpedia_url,
      cross_check_families: ["Turath.io (Book 836)", "Quranpedia.net"],
      cross_check_report_id: "CC-ARABIC-ORIGINALS-2026-12",
      edition_check: "NONE (Минюст РФ на 2026-10-30)",
      text: muntahabAr.text_ar
    };
  }

  if (ibnKathirRu && ibnKathirRu.tafsir_text) {
    entry.secondary_russian_ibn_kathir = {
      scholar: "Ибн Касир",
      scholar_id: "ibn_kathir",
      book: "Тафсир аль-Куран аль-Азим (т. 1)",
      translator: "А. Вахитов",
      volume: 1,
      language: "ru",
      snapshot_source: "data/snapshots/tafsirs_fatiha.pre_tz3_v2.bak.json",
      snapshot_sha256: fatihaSnapSha256,
      edition_check: "ADJACENT (том 1 суры аль-Фатиха не входит в ФСЭМ № 5160/5161; возвращено отдельной вкладкой по решению владельца 2026-12-05)",
      note: "Отдельная вкладка с русским тафсиром суры аль-Фатиха (том 1, не входит в ФСЭМ № 5160/5161). Основной верифицированный источник приложения — «Аль-Мунтахаб» (см. первые две вкладки).",
      text: ibnKathirRu.tafsir_text,
      hadiths: Array.isArray(ibnKathirRu.hadiths) ? ibnKathirRu.hadiths : [],
      israiliyat_note: ibnKathirRu.israiliyat_note || null
    };
  }

  if (ibnKathirAr && ibnKathirAr.text_ar) {
    entry.secondary_arabic_ibn_kathir = {
      scholar: "Ибн Касир",
      scholar_id: "ibn_kathir",
      book: "Тафсир аль-Куран аль-Азим (تفسير القرآن العظيم)",
      language: "ar",
      note: (ibnKathirRu && ibnKathirRu.tafsir_text)
        ? "Отдельный классический труд на арабском языке (русский текст тома 1 доступен во вкладке «Ибн Касир (рус.)»)"
        : "Отдельный классический труд на арабском языке (без русского перевода в приложении)",
      source_url: ibnKathirAr.ksu_url,
      cross_check_url: ibnKathirAr.quran_com_url,
      cross_check_families: ["KSU Electronic Moshaf (quran.ksu.edu.sa)", "Quran.com API v4 (ID 14)"],
      cross_check_report_id: "CC-ARABIC-ORIGINALS-2026-12",
      source_file_sha256: ibnKathirAr.ksu_sha256,
      edition_check: "NONE (арабский оригинал, Минюст РФ на 2026-10-30)",
      text: ibnKathirAr.text_ar
    };
  }

  return entry;
}

function run() {
  const tanzilPath = path.join(ROOT, 'data/raw_sources/ru.muntahab.tanzil.txt');
  const tanzilRaw = fs.readFileSync(tanzilPath, 'utf8');
  const tanzilSha256 = sha256File(tanzilPath);

  const muntahabMap = new Map();
  for (const line of tanzilRaw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const parts = trimmed.split('|');
    if (parts.length >= 3) {
      const s = parseInt(parts[0], 10);
      const a = parseInt(parts[1], 10);
      muntahabMap.set(`${s}:${a}`, parts.slice(2).join('|').trim());
    }
  }
  console.log(`Loaded ${muntahabMap.size} verified ayahs from Russian Al-Muntahab (Tanzil).`);

  const muntahabArMap = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'data/raw_sources/muntahab_ar_cross_checked.json'), 'utf8')
  );
  const ibnKathirArMap = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'data/raw_sources/ibn_kathir_ar_verified.json'), 'utf8')
  );

  // 1. Build data/tafsirs_fatiha.json (Surah 1:1..7), preserving verified biographies & pre-TZ3 Vol. 1 Ibn Kathir RU tab
  const fatihaBackupPath = path.join(ROOT, 'data/snapshots/tafsirs_fatiha.pre_tz3_v2.bak.json');
  const fatihaCurrentPath = path.join(ROOT, 'data/tafsirs_fatiha.json');
  const fatihaSourcePath = fs.existsSync(fatihaBackupPath) ? fatihaBackupPath : fatihaCurrentPath;
  const fatihaSnapSha256 = sha256File(fatihaSourcePath);
  const existingFatiha = JSON.parse(fs.readFileSync(fatihaSourcePath, 'utf8'));
  const existingFatihaByAyah = new Map(
    (existingFatiha.tafsirs || []).map(t => [Number(t.ayah), t])
  );
  const fatihaEntries = [];
  for (let a = 1; a <= 7; a++) {
    const key = `1:${a}`;
    const ruText = muntahabMap.get(key);
    const mAr = muntahabArMap[key];
    const ikAr = ibnKathirArMap[key];
    const ikRu = existingFatihaByAyah.get(a);
    if (!ruText || !mAr || !ikAr || !ikRu || !ikRu.tafsir_text) {
      throw new Error(`Missing verified Fatiha source for ${key}`);
    }
    fatihaEntries.push(buildEntry({
      surah: 1,
      ayah: a,
      ruText,
      muntahabAr: mAr,
      ibnKathirAr: ikAr,
      ibnKathirRu: ikRu,
      tanzilSha256,
      fatihaSnapSha256
    }));
  }
  const fatihaOut = {
    tafsirs: fatihaEntries,
    biographies: existingFatiha.biographies || []
  };
  fs.writeFileSync(fatihaCurrentPath, JSON.stringify(fatihaOut, null, 2) + '\n', 'utf8');
  console.log(`Wrote ${fatihaEntries.length} verified Fatiha entries (+ ${fatihaOut.biographies.length} biographies + Vol.1 Ibn Kathir RU tab) to ${fatihaCurrentPath}`);

  // 2. Build data/tafsirs.json (251 curated ayahs)
  const targetAyahs = [];
  [255, 285, 286].forEach(a => targetAyahs.push({ surah: 2, ayah: a }));
  [117, 118, 119].forEach(a => targetAyahs.push({ surah: 7, ayah: a }));
  [79, 80, 81, 82].forEach(a => targetAyahs.push({ surah: 10, ayah: a }));
  [65, 66, 67, 68, 69].forEach(a => targetAyahs.push({ surah: 20, ayah: a }));
  for (let a = 1; a <= 30; a++) targetAyahs.push({ surah: 67, ayah: a });
  for (let a = 1; a <= 19; a++) targetAyahs.push({ surah: 87, ayah: a });
  for (let a = 1; a <= 30; a++) targetAyahs.push({ surah: 89, ayah: a });

  const quranData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/quran.json'), 'utf8')).quran;
  for (let s = 93; s <= 114; s++) {
    const sItem = quranData.find(q => q.type === 'surah' && q.number === s);
    const count = String(sItem.arabic || '').split('\n').filter(Boolean).length;
    for (let a = 1; a <= count; a++) {
      targetAyahs.push({ surah: s, ayah: a });
    }
  }

  const tafsirs = targetAyahs.map(({ surah, ayah }) => {
    const key = `${surah}:${ayah}`;
    const ruText = muntahabMap.get(key);
    if (!ruText) throw new Error(`Missing verified RU text for ${key}`);
    const mAr = muntahabArMap[key];
    if (!mAr || !mAr.match) throw new Error(`Missing verified AR Al-Muntahab text for ${key}`);
    const ikAr = ibnKathirArMap[key] || null;
    return buildEntry({
      surah,
      ayah,
      ruText,
      muntahabAr: mAr,
      ibnKathirAr: ikAr,
      tanzilSha256
    });
  });

  const outPath = path.join(ROOT, 'data/tafsirs.json');
  fs.writeFileSync(outPath, JSON.stringify({ tafsirs }, null, 2) + '\n', 'utf8');
  console.log(`Wrote ${tafsirs.length} verified entries (all with matched Arabic Al-Muntahab) to ${outPath}`);
}

run();
