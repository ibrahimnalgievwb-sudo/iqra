// scripts/fetch_and_verify_independent_sources.mjs
// Механическая загрузка и перекрёстная проверка:
// 1. Русский «Аль-Мунтахаб»: Tanzil.net vs Falaq.ru (независимые семейства)
// 2. Арабский оригинал «Аль-Мунтахаб»: Turath.io (книга 836) vs Quranpedia.net
// 3. Арабский оригинал Ибн Касира: Quran.com API v4 (ID 14) vs KSU Electronic Moshaf (quran.ksu.edu.sa)
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'data/raw_sources');

function sha256(strOrBuf) {
  return crypto.createHash('sha256').update(strOrBuf).digest('hex');
}

function fetchUrl(url, retries = 3) {
  return new Promise((resolve, reject) => {
    const attempt = (n) => {
      https.get(url, { headers: { 'User-Agent': 'IqraVerificationPipeline/2.0' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const next = res.headers.location.startsWith('http') ? res.headers.location : new URL(res.headers.location, url).href;
          return fetchUrl(next, n).then(resolve, reject);
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(body);
          } else if (n > 1) {
            setTimeout(() => attempt(n - 1), 600);
          } else {
            reject(new Error(`HTTP ${res.statusCode} for ${url}`));
          }
        });
      }).on('error', (err) => {
        if (n > 1) setTimeout(() => attempt(n - 1), 600);
        else reject(err);
      });
    };
    attempt(retries);
  });
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function stripHtmlClean(html) {
  return decodeHtmlEntities(
    String(html || '')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/div>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeRussianForCompare(str) {
  return String(str || '')
    .replace(/\[\[[\s\S]*?\]\]/g, ' ')
    .replace(/ё/g, 'е')
    .replace(/Ё/g, 'Е')
    .replace(/[«»""„‟]/g, '"')
    .replace(/[—–-]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .trim();
}

function normalizeArabicForCompare(str) {
  return String(str || '')
    // Strip Arabic tashkeel / harakat / tatweel
    .replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, '')
    // Normalize alef / yaa / taa marbuta forms for scholarly library comparison
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    // Strip punctuation & brackets & verse symbols
    .replace(/[﴿﴾()\[\]«»""'.,،؛:!؟\-–—ـ\*\/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseFalaqSurahHtml(html) {
  const result = { intro: '', ayahs: new Map() };
  const introMatch = html.match(/<div class="sr_intr">([\s\S]*?)<\/div>/i);
  if (introMatch) {
    result.intro = stripHtmlClean(introMatch[1]).replace(/^\(Мекканская сура\)|^\(Мединская сура\)/i, '').trim();
  }
  const ayahRe = /<p><a href="#(\d+)"[^>]*><img[^>]*><\/a><\/p>\s*<p>([\s\S]*?)<\/p>/gi;
  let m;
  while ((m = ayahRe.exec(html)) !== null) {
    const aNum = parseInt(m[1], 10);
    let text = stripHtmlClean(m[2]);
    // Remove leading "N. " added by falaq.ru
    text = text.replace(new RegExp('^' + aNum + '\\.\\s*'), '').trim();
    result.ayahs.set(aNum, text);
  }
  return result;
}

async function run() {
  fs.mkdirSync(RAW_DIR, { recursive: true });

  // Target surahs: 1 (Al-Fatiha), 2 (Al-Baqara), 7, 10, 20, 67, and ALL of Juz Amma (78..114)
  const targetSurahs = [1, 2, 7, 10, 20, 67];
  for (let s = 78; s <= 114; s++) targetSurahs.push(s);

  // 1. Parse Tanzil raw file
  const tanzilRaw = fs.readFileSync(path.join(RAW_DIR, 'ru.muntahab.tanzil.txt'), 'utf8');
  const tanzilMap = new Map();
  for (const line of tanzilRaw.split('\n')) {
    const tr = line.trim();
    if (!tr || tr.startsWith('#')) continue;
    const pts = tr.split('|');
    if (pts.length >= 3) {
      tanzilMap.set(`${pts[0]}:${pts[1]}`, pts.slice(2).join('|').trim());
    }
  }

  // 2. Fetch Falaq.ru for target surahs & cross-check
  const falaqCachePath = path.join(RAW_DIR, 'ru.muntahab.falaq_surahs.json');
  let falaqStore = {};
  if (fs.existsSync(falaqCachePath)) {
    falaqStore = JSON.parse(fs.readFileSync(falaqCachePath, 'utf8'));
  }

  for (const s of targetSurahs) {
    if (!falaqStore[s]) {
      const url = `https://falaq.ru/quran/munt/${s}`;
      const html = await fetchUrl(url);
      const parsed = parseFalaqSurahHtml(html);
      const obj = { intro: parsed.intro, ayahs: Object.fromEntries(parsed.ayahs), url };
      falaqStore[s] = obj;
      console.log(`Fetched Falaq surah ${s}: ${parsed.ayahs.size} ayahs`);
    }
  }
  fs.writeFileSync(falaqCachePath, JSON.stringify(falaqStore, null, 2) + '\n', 'utf8');

  // Compare target ayahs between Tanzil and Falaq
  const quranDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/quran.json'), 'utf8')).quran;
  const curatedAyahs = [];
  // 1:1..7
  for (let a = 1; a <= 7; a++) curatedAyahs.push({ surah: 1, ayah: a });
  // 2:255, 2:285, 2:286
  [255, 285, 286].forEach(a => curatedAyahs.push({ surah: 2, ayah: a }));
  // 7:117-119, 10:79-82, 20:65-69
  [117, 118, 119].forEach(a => curatedAyahs.push({ surah: 7, ayah: a }));
  [79, 80, 81, 82].forEach(a => curatedAyahs.push({ surah: 10, ayah: a }));
  [65, 66, 67, 68, 69].forEach(a => curatedAyahs.push({ surah: 20, ayah: a }));
  // 67 (30 ayahs)
  for (let a = 1; a <= 30; a++) curatedAyahs.push({ surah: 67, ayah: a });
  // Juz Amma 78..114
  for (let s = 78; s <= 114; s++) {
    const sItem = quranDoc.find(q => q.type === 'surah' && q.number === s);
    const total = String(sItem.arabic || '').split('\n').filter(Boolean).length;
    for (let a = 1; a <= total; a++) curatedAyahs.push({ surah: s, ayah: a });
  }

  let ruMatched = 0;
  const ruDiffs = [];
  for (const { surah, ayah } of curatedAyahs) {
    const tText = tanzilMap.get(`${surah}:${ayah}`);
    const fText = falaqStore[surah]?.ayahs?.[ayah];
    const nt = normalizeRussianForCompare(tText);
    const nf = normalizeRussianForCompare(fText);
    if (nt === nf && nt.length > 0) {
      ruMatched++;
    } else {
      ruDiffs.push({ key: `${surah}:${ayah}`, tanzil: nt, falaq: nf });
    }
  }
  console.log(`\nRussian Muntahab (Tanzil vs Falaq.ru): ${ruMatched}/${curatedAyahs.length} matched (${ruDiffs.length} diffs)`);
  if (ruDiffs.length > 0) {
    console.log('Sample RU diffs:', ruDiffs.slice(0, 5));
  }

  // 3. Fetch & Cross-check Arabic Al-Muntahab (Turath.io book 836 vs Quranpedia.net) for 1:1..7 and 2:255, 2:285-286
  const turathIndexUrl = 'https://api.turath.io/book?id=836&include=indexes&ver=3';
  const turathMeta = JSON.parse(await fetchUrl(turathIndexUrl));
  fs.writeFileSync(path.join(RAW_DIR, 'muntahab_ar_turath_index.json'), JSON.stringify(turathMeta, null, 2) + '\n');

  const headings = turathMeta.indexes.headings;
  function findTurathPage(surahNum, ayahNum) {
    let curSurah = 0;
    for (const h of headings) {
      if (h.level === 1) {
        curSurah++;
        continue;
      }
      if (curSurah === surahNum && h.level === 2) {
        // Arabic-Indic digits to int
        const numStr = h.title.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
        if (parseInt(numStr, 10) === ayahNum) return h.page;
      }
    }
    return null;
  }

  const keyArAyahs = [
    { surah: 1, ayah: 1, slug: 'al-fatiha' },
    { surah: 1, ayah: 2, slug: 'al-fatiha' },
    { surah: 1, ayah: 3, slug: 'al-fatiha' },
    { surah: 1, ayah: 4, slug: 'al-fatiha' },
    { surah: 1, ayah: 5, slug: 'al-fatiha' },
    { surah: 1, ayah: 6, slug: 'al-fatiha' },
    { surah: 1, ayah: 7, slug: 'al-fatiha' },
    { surah: 2, ayah: 255, slug: 'al-baqara' },
    { surah: 2, ayah: 285, slug: 'al-baqara' },
    { surah: 2, ayah: 286, slug: 'al-baqara' }
  ];

  const muntahabArVerified = {};
  for (const item of keyArAyahs) {
    const pg = findTurathPage(item.surah, item.ayah);
    const tPageJson = JSON.parse(await fetchUrl(`https://api.turath.io/page?book_id=836&pg=${pg}&ver=3`));
    // Extract ayah commentary from Turath page
    const rawPageHtml = tPageJson.text || '';
    const cleanedTurathPage = stripHtmlClean(rawPageHtml);
    // Quranpedia
    const qpUrl = `https://quranpedia.net/tafsir/${item.slug}/${item.ayah}/al-muntakhab`;
    const qpHtml = await fetchUrl(qpUrl);
    // Extract main tafsir div from Quranpedia
    const qpBlockMatch = qpHtml.match(/<div[^>]*class="[^"]*leading-loose[^"]*"[^>]*>([\s\S]*?)<\/div>/i)
      || qpHtml.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    const qpTextRaw = qpBlockMatch ? stripHtmlClean(qpBlockMatch[1]) : '';
    muntahabArVerified[`${item.surah}:${item.ayah}`] = {
      turath_page: pg,
      turath_text: cleanedTurathPage,
      quranpedia_url: qpUrl,
      quranpedia_text: qpTextRaw
    };
  }
  fs.writeFileSync(path.join(RAW_DIR, 'muntahab_ar_key_ayahs.json'), JSON.stringify(muntahabArVerified, null, 2) + '\n');
  console.log('Saved Arabic Al-Muntahab key ayahs check.');

  // 4. Fetch & Cross-check Arabic Ibn Kathir (Quran.com API 14 vs KSU quran.ksu.edu.sa) for 1:1..7 and 2:255
  const ibnKathirKeys = [
    { surah: 1, ayah: 1 }, { surah: 1, ayah: 2 }, { surah: 1, ayah: 3 },
    { surah: 1, ayah: 4 }, { surah: 1, ayah: 5 }, { surah: 1, ayah: 6 },
    { surah: 1, ayah: 7 }, { surah: 2, ayah: 255 }
  ];
  const ibnKathirVerified = {};
  for (const { surah, ayah } of ibnKathirKeys) {
    const qUrl = `https://api.quran.com/api/v4/tafsirs/14/by_ayah/${surah}:${ayah}`;
    const qJson = JSON.parse(await fetchUrl(qUrl));
    const qClean = stripHtmlClean(qJson.tafsir?.text || '');

    const ksuUrl = `https://quran.ksu.edu.sa/tafseer/katheer/sura${surah}-aya${ayah}.html`;
    const ksuHtml = await fetchUrl(ksuUrl);
    const ksuMatch = ksuHtml.match(/<div[^>]*id=['"]div_tafseer['"][^>]*>([\s\S]*?)<\/div>/i)
      || ksuHtml.match(/<div[^>]*class=['"][^'"]*tafseer[^'"]*['"][^>]*>([\s\S]*?)<\/div>/i);
    const ksuClean = ksuMatch ? stripHtmlClean(ksuMatch[1]) : '';

    const nq = normalizeArabicForCompare(qClean);
    const nk = normalizeArabicForCompare(ksuClean);
    // Check overlap
    const prefixMatch = nq.slice(0, 120) === nk.slice(0, 120);
    ibnKathirVerified[`${surah}:${ayah}`] = {
      quran_com_url: qUrl,
      ksu_url: ksuUrl,
      quran_com_len: qClean.length,
      ksu_len: ksuClean.length,
      prefix_match: prefixMatch,
      quran_com_clean: qClean,
      ksu_clean: ksuClean
    };
    console.log(`Ibn Kathir AR ${surah}:${ayah}: quran.com=${qClean.length} chars, ksu=${ksuClean.length} chars, prefixMatch=${prefixMatch}`);
  }
  fs.writeFileSync(path.join(RAW_DIR, 'ibn_kathir_ar_cross_check.json'), JSON.stringify(ibnKathirVerified, null, 2) + '\n');
}

run().catch(e => {
  console.error(e);
  process.exit(1);
});
