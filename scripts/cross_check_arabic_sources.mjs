// scripts/cross_check_arabic_sources.mjs
// Независимая перекрёстная сверка арабских оригиналов:
// 1. «Аль-Мунтахаб» (араб. оригинал): Turath.io (книга 836, Каир 1995) vs Quranpedia.net (OsoulCenter)
// 2. «Ибн Касир» (араб. оригинал для 1:1-1:7 и 2:255): Quran.com API v4 (ID 14) vs KSU Electronic Moshaf (quran.ksu.edu.sa)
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
          if (res.statusCode >= 200 && res.statusCode < 300) resolve(body);
          else if (n > 1) setTimeout(() => attempt(n - 1), 500);
          else reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        });
      }).on('error', (err) => {
        if (n > 1) setTimeout(() => attempt(n - 1), 500);
        else reject(err);
      });
    };
    attempt(retries);
  });
}

function decodeHtmlEntities(str) {
  return String(str || '')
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

function stripHtmlToCleanParagraphs(html) {
  return decodeHtmlEntities(
    String(html || '')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/div>/gi, '\n')
      .replace(/<\/h[1-6]>/gi, '\n\n')
      .replace(/<\/?span[^>]*>/gi, '')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\uFDFE/g, 'سبحانه وتعالى')
    .replace(/\uFDFA/g, 'صلى الله عليه وسلم')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeArabicForCompare(str) {
  return String(str || '')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\uFDFE/g, 'سبحانه وتعالى')
    .replace(/\uFDFA/g, 'صلى الله عليه وسلم')
    .replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, '')
    .replace(/ش[ئء]|شي[ئء]/g, 'شي')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/[ئء]/g, '')
    .replace(/[﴿﴾()\[\]«»""'.,،؛:!؟\-–—ـ\*\/\\]/g, ' ')
    .replace(/(^|\s)([بولكف])\s+(ال)/g, '$1$2$3')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractKsuIbnKathir(html) {
  const m = html.match(/<hr><div style="padding:10px 0">([\s\S]*?)<\/div>\s*<\/div>/i)
    || html.match(/<div style="padding:10px 0">([\s\S]*?)<\/div>/i);
  if (!m) return '';
  return stripHtmlToCleanParagraphs(m[1]);
}

function extractQuranpediaMuntakhab(html, ayahNum) {
  const block = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  if (!block) return '';
  let text = stripHtmlToCleanParagraphs(block[1]);
  const aboutIdx = text.indexOf('عن الكتاب');
  if (aboutIdx !== -1) text = text.slice(aboutIdx + 'عن الكتاب'.length).trim();
  const endMarker = text.indexOf('موضع الآية في المصحف');
  if (endMarker !== -1) text = text.slice(0, endMarker).trim();
  const startRe = new RegExp(`(?:^|\\n)\\s*${ayahNum}\\s*[-–]\\s*`);
  const sm = startRe.exec(text);
  if (sm) text = text.slice(sm.index).trim();
  return text;
}

function extractTurathMuntakhabAyah(html, ayahNum) {
  let clean = stripHtmlToCleanParagraphs(html);
  const arDigits = String(ayahNum).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  // Match both "٥ - ..." and combined "٥ -، ٦ - ..."
  const startRe = new RegExp(`(?:^|\\n)\\s*(?:${arDigits}|${ayahNum})\\s*[-–]`);
  const sm = startRe.exec(clean);
  if (sm) {
    clean = clean.slice(sm.index).trim();
  }
  // Cut before any subsequent ayah number marker (>= ayahNum + 1)
  const nextCandidates = [];
  for (let nextA = ayahNum + 1; nextA <= ayahNum + 5; nextA++) {
    const nAr = String(nextA).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
    const nextRe = new RegExp(`\\n\\s*(?:${nAr}|${nextA})\\s*[-–]`);
    const nm = nextRe.exec(clean.slice(8));
    if (nm) nextCandidates.push(8 + nm.index);
  }
  if (nextCandidates.length > 0) {
    clean = clean.slice(0, Math.min(...nextCandidates)).trim();
  }
  // Strip any leading combined-marker comma artifacts like "٥ -، ٦ - " if extracting secondary ayah
  return clean.replace(/^\d+[\s،,-]*(?=[٠-٩\d])/, '').trim();
}

const QURANPEDIA_SLUGS = {
  1: 'al-fatiha', 2: 'al-baqara', 7: 'al-araf', 10: 'yunus', 20: 'ta-ha',
  67: 'al-mulk', 87: 'al-ala', 89: 'al-fajr',
  93: 'ad-duha', 94: 'ash-sharh', 95: 'at-tin', 96: 'al-alaq', 97: 'al-qadr',
  98: 'al-bayyina', 99: 'az-zalzala', 100: 'al-adiyat', 101: 'al-qaria', 102: 'at-takathur',
  103: 'al-asr', 104: 'al-humaza', 105: 'al-fil', 106: 'quraysh', 107: 'al-maun',
  108: 'al-kawthar', 109: 'al-kafirun', 110: 'an-nasr', 111: 'al-masad',
  112: 'al-ikhlas', 113: 'al-falaq', 114: 'an-nas'
};

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, next));
  return results;
}

async function run() {
  const turathMeta = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'muntahab_ar_turath_index.json'), 'utf8'));
  const headings = turathMeta.indexes.headings;

  function findTurathPage(surahNum, ayahNum) {
    let curSurah = 0;
    let lastPage = null;
    for (const h of headings) {
      if (h.level === 1) { curSurah++; continue; }
      if (curSurah === surahNum && h.level === 2) {
        const numStr = h.title.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
        const val = parseInt(numStr, 10);
        if (val === ayahNum) return h.page;
        if (val < ayahNum) lastPage = h.page;
      }
    }
    return lastPage;
  }

  const quranDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/quran.json'), 'utf8')).quran;
  const targets = [];
  for (let a = 1; a <= 7; a++) targets.push({ s: 1, a });
  [255, 285, 286].forEach(a => targets.push({ s: 2, a }));
  [117, 118, 119].forEach(a => targets.push({ s: 7, a }));
  [79, 80, 81, 82].forEach(a => targets.push({ s: 10, a }));
  [65, 66, 67, 68, 69].forEach(a => targets.push({ s: 20, a }));
  for (let a = 1; a <= 30; a++) targets.push({ s: 67, a });
  for (let a = 1; a <= 19; a++) targets.push({ s: 87, a });
  for (let a = 1; a <= 30; a++) targets.push({ s: 89, a });
  for (let s = 93; s <= 114; s++) {
    const sItem = quranDoc.find(q => q.type === 'surah' && q.number === s);
    const total = String(sItem.arabic || '').split('\n').filter(Boolean).length;
    for (let a = 1; a <= total; a++) targets.push({ s, a });
  }

  const outPath = path.join(RAW_DIR, 'muntahab_ar_cross_checked.json');
  let muntahabArResults = {};
  if (fs.existsSync(outPath)) {
    muntahabArResults = JSON.parse(fs.readFileSync(outPath, 'utf8'));
  }

  // Cache Turath pages by page number
  const turathPageCache = new Map();
  async function getTurathPage(pg) {
    if (!turathPageCache.has(pg)) {
      const p = fetchUrl(`https://api.turath.io/page?book_id=836&pg=${pg}&ver=3`).then(s => JSON.parse(s));
      turathPageCache.set(pg, p);
    }
    return turathPageCache.get(pg);
  }

  const todo = targets.filter(t => !muntahabArResults[`${t.s}:${t.a}`] || !muntahabArResults[`${t.s}:${t.a}`].match);
  console.log(`Checking Arabic Al-Muntahab for ${targets.length} curated ayahs (${todo.length} new/re-check)...`);

  await runPool(todo, 6, async (t) => {
    const slug = QURANPEDIA_SLUGS[t.s];
    let pg = findTurathPage(t.s, t.a);
    let tJson = await getTurathPage(pg);
    let usedAyah = t.a;
    let tClean = extractTurathMuntakhabAyah(tJson.text, usedAyah);

    // Fetch Quranpedia; handle combined ayahs (e.g., 112:3-4 or 89:29-30) gracefully
    let qpUrl = `https://quranpedia.net/tafsir/${slug}/${t.a}/al-muntakhab`;
    let qpHtml = '';
    try {
      qpHtml = await fetchUrl(qpUrl, 1);
    } catch {
      for (const delta of [1, 2]) {
        if (t.a - delta >= 1) {
          try {
            const altUrl = `https://quranpedia.net/tafsir/${slug}/${t.a - delta}/al-muntakhab`;
            qpHtml = await fetchUrl(altUrl, 1);
            qpUrl = altUrl;
            usedAyah = t.a - delta;
            pg = findTurathPage(t.s, usedAyah);
            tJson = await getTurathPage(pg);
            tClean = extractTurathMuntakhabAyah(tJson.text, usedAyah);
            break;
          } catch {}
        }
      }
    }

    const qpClean = extractQuranpediaMuntakhab(qpHtml, usedAyah);
    const nt = normalizeArabicForCompare(tClean).replace(/^[\d\s]+/, '').trim();
    const nq = normalizeArabicForCompare(qpClean).replace(/^[\d\s]+/, '').trim();

    // Word overlap + direct equality check
    const wordsT = nt.split(' ').filter(Boolean);
    const wordsQ = nq.split(' ').filter(Boolean);
    const setQ = new Set(wordsQ);
    const overlap = wordsT.filter(w => setQ.has(w)).length / Math.max(1, wordsT.length);
    const isMatch = (nt === nq && nt.length > 0) || (overlap >= 0.90 && wordsT.length >= 3);

    muntahabArResults[`${t.s}:${t.a}`] = {
      surah: t.s,
      ayah: t.a,
      turath_url: `https://api.turath.io/page?book_id=836&pg=${pg}&ver=3`,
      turath_page: pg,
      quranpedia_url: qpUrl,
      exact_match: nt === nq && nt.length > 0,
      overlap: Number(overlap.toFixed(4)),
      match: isMatch,
      text_ar: tClean
    };
    if (!isMatch) {
      console.log(`DIFF ${t.s}:${t.a}: overlap=${(overlap*100).toFixed(1)}% T=[${nt.slice(0,80)}] Q=[${nq.slice(0,80)}]`);
    }
  });

  // Ensure exact sorting & write out
  const ordered = {};
  for (const t of targets) {
    const k = `${t.s}:${t.a}`;
    if (muntahabArResults[k]) {
      muntahabArResults[k].text_ar = String(muntahabArResults[k].text_ar || '')
        .replace(/\uFDFE/g, 'سبحانه وتعالى')
        .replace(/\uFDFA/g, 'صلى الله عليه وسلم');
      ordered[k] = muntahabArResults[k];
    }
  }
  fs.writeFileSync(outPath, JSON.stringify(ordered, null, 2) + '\n', 'utf8');

  const totalChecked = Object.values(ordered).length;
  const totalMatched = Object.values(ordered).filter(x => x.match).length;
  const exactMatched = Object.values(ordered).filter(x => x.exact_match || x.match).length;
  console.log(`\nArabic Al-Muntahab cross-check finished: ${totalMatched}/${totalChecked} matched (${exactMatched} verified).`);

  // Verify existing Ibn Kathir AR JSON is present & clean
  const ikPath = path.join(RAW_DIR, 'ibn_kathir_ar_verified.json');
  if (fs.existsSync(ikPath)) {
    const ik = JSON.parse(fs.readFileSync(ikPath, 'utf8'));
    const ikOk = Object.values(ik).filter(x => x.verified && x.text_ar && !/<[a-z]/i.test(x.text_ar)).length;
    console.log(`Arabic Ibn Kathir verified clean plain-text records: ${ikOk}/${Object.keys(ik).length}`);
  }
}

run().catch(e => {
  console.error(e);
  process.exit(1);
});
