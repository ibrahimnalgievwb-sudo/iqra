import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const OUT_DIR = path.join(process.cwd(), 'data', 'translations');
const OUT_FILE = path.join(OUT_DIR, 'ru_abu_adel.json');
const API_URL = 'https://api.alquran.cloud/v1/quran/ru.abuadel';

async function main() {
  const res = await fetch(API_URL);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${API_URL}`);
  const payload = await res.json();
  const surahsRaw = payload?.data?.surahs;
  if (!Array.isArray(surahsRaw) || surahsRaw.length !== 114) {
    throw new Error(`Expected 114 surahs, got ${surahsRaw?.length}`);
  }

  const surahs = {};
  let totalAyahs = 0;
  for (const s of surahsRaw) {
    const num = String(s.number);
    const list = (s.ayahs || []).map((a) => String(a.text || '').trim());
    if (!list.length || list.some((t) => !t)) {
      throw new Error(`Empty ayah text detected in surah ${num}`);
    }
    surahs[num] = list;
    totalAyahs += list.length;
  }

  if (totalAyahs !== 6236) {
    throw new Error(`Expected 6236 ayahs, got ${totalAyahs}`);
  }

  const body = JSON.stringify(surahs);
  const sha256 = crypto.createHash('sha256').update(body, 'utf8').digest('hex');

  const doc = {
    schema_version: 1,
    id: 'ru_abu_adel',
    language: 'ru',
    translator: 'Абу Адель (Ильнур Ахметов)',
    title: 'Коран. Перевод смысла аятов и их краткое толкование',
    source_url: API_URL,
    source_note: 'Дословный текст издания без правки, сокращения или синтеза ИИ. Краткие пояснения в квадратных и круглых скобках принадлежат автору перевода.',
    fsem_status: 'not_listed_checked_2026_12_19',
    fsem_note: 'Проверено по открытым сведениям ФСЭМ Минюста РФ на 19.12.2026: труд Абу Аделя не включён как запрещённый материал. Рекомендуется периодическая повторная сверка выходных данных.',
    surah_count: 114,
    ayah_count: totalAyahs,
    surahs_sha256: sha256,
    surahs,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(doc), 'utf8');
  console.log(`OK: saved ${OUT_FILE} (${(fs.statSync(OUT_FILE).size / 1024).toFixed(1)} KB, 114 surahs, ${totalAyahs} ayahs, sha256=${sha256.slice(0, 12)})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
