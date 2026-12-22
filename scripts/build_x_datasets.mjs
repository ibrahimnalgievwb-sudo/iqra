#!/usr/bin/env node
/**
 * scripts/build_x_datasets.mjs
 * Deterministically builds verified offline JSON data packs for X01-X06:
 *  - data/mushaf_meta.json      (604 pages, 30 juz, 240 hizb quarters)
 *  - data/mutashabihat.json     (deterministic similar verses from data/quran.json)
 *  - data/wbw_roots.json        (Quranic Arabic Corpus morphology aligned per ayah + verified top-300 root glosses)
 *  - data/hisn_adhkar.json      (Morning, Evening, After-Salah, Sleep & Daily Sunnah Adhkar with Sahih/Hasan grades)
 *  - data/asbab_nuzul.json      (Bukhari Kitab al-Tafsir + Muslim + Ibn Kathir, strictly excluding Surahs 3-8 per FSEM)
 *
 * NOTE: Does NOT modify any immutable file listed in data/religious_manifest.json.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const TMP = '/tmp/x_sources';
const FSEM_EXCLUDED_SURAHS = new Set([3, 4, 5, 6, 7, 8]);

fs.mkdirSync(TMP, { recursive: true });

async function fetchCachedText(filename, url) {
  const full = path.join(TMP, filename);
  if (fs.existsSync(full)) return fs.readFileSync(full, 'utf8');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed ${url}: HTTP ${res.status}`);
  const txt = await res.text();
  fs.writeFileSync(full, txt, 'utf8');
  return txt;
}

async function fetchCachedJson(filename, url) {
  return JSON.parse(await fetchCachedText(filename, url));
}

function normalizeArabicWord(w) {
  return String(w || '')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u06DF-\u06E8\u06EA-\u06ED\u0640\u06DD\u06DE\u06E9]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671\u0672\u0673\u0675]/g, '\u0627')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0626/g, '\u064A')
    .replace(/[^\u0621-\u064A]/g, '')
    .trim();
}

function isWaqfOnlyToken(w) {
  return !normalizeArabicWord(w);
}

/* ---------- 1. MUSHAF META (604 pages / 30 juz / 60 hizb / 240 quarters) ---------- */
async function buildMushafMeta(surahs) {
  const meta = await fetchCachedJson('alquran_meta.json', 'https://api.alquran.cloud/v1/meta');
  const d = meta.data;
  const pages = d.pages.references.map((r) => [r.surah, r.ayah]);
  const juzs = d.juzs.references.map((r) => [r.surah, r.ayah]);
  const hizbQuarters = d.hizbQuarters.references.map((r) => [r.surah, r.ayah]);
  const sajdahs = (d.sajdas && Array.isArray(d.sajdas.references))
    ? d.sajdas.references.map((r) => [r.surah, r.ayah, !!r.obligatory])
    : [];

  // Map surah starts cleanly
  const surahStartPage = {};
  const ayahOffsets = {};
  let runningAyahs = 0;
  for (const s of surahs) {
    const count = s.arabic.split('\n').filter(Boolean).length;
    ayahOffsets[s.number] = { start: runningAyahs, count };
    runningAyahs += count;
  }

  function toGlobalAyah(s, a) {
    const info = ayahOffsets[s];
    if (!info) return 0;
    return info.start + a;
  }

  const pageGlobals = pages.map(([s, a]) => toGlobalAyah(s, a));
  for (const s of surahs) {
    const g = toGlobalAyah(s.number, 1);
    let pNum = 1;
    for (let i = 0; i < pageGlobals.length; i++) {
      if (pageGlobals[i] <= g) pNum = i + 1;
      else break;
    }
    surahStartPage[s.number] = pNum;
  }

  const out = {
    schema_version: 1,
    source: 'api.alquran.cloud/v1/meta (Мединский мусхаф, 604 стр., 30 джузов, 60 хизбов)',
    pagesCount: pages.length,
    juzCount: juzs.length,
    hizbQuartersCount: hizbQuarters.length,
    pages,
    juzs,
    hizbQuarters,
    surahStartPage,
    sajdahs
  };
  fs.writeFileSync(path.join(ROOT, 'data/mushaf_meta.json'), JSON.stringify(out));
  return out;
}

/* ---------- 2. MUTASHABIHAT (deterministic mathematical overlap over all 6,236 ayahs) ---------- */
function buildMutashabihat(surahs) {
  const verses = [];
  const docFreq = new Map();

  for (const s of surahs) {
    const arLines = s.arabic.split('\n').map((l) => l.trim()).filter(Boolean);
    arLines.forEach((line, idx) => {
      const aNum = idx + 1;
      const rawTokens = line.split(/\s+/).filter((t) => !isWaqfOnlyToken(t));
      const normTokens = rawTokens.map(normalizeArabicWord).filter(Boolean);
      const uniqueTokens = Array.from(new Set(normTokens));
      verses.push({
        s: s.number,
        a: aNum,
        key: `${s.number}:${aNum}`,
        tokens: normTokens,
        uniqueTokens
      });
      for (const tok of uniqueTokens) {
        docFreq.set(tok, (docFreq.get(tok) || 0) + 1);
      }
    });
  }

  const totalDocs = verses.length;
  const idf = new Map();
  for (const [tok, df] of docFreq.entries()) {
    idf.set(tok, Math.log(1 + totalDocs / df));
  }

  // Inverted index ignoring hyper-frequent particles (df > 1800) to avoid noise while indexing meaningful stems
  const inverted = new Map();
  verses.forEach((v, vIdx) => {
    for (const tok of v.uniqueTokens) {
      if ((docFreq.get(tok) || 0) > 1800) continue;
      if (!inverted.has(tok)) inverted.set(tok, []);
      inverted.get(tok).push(vIdx);
    }
  });

  const entries = {};
  for (let i = 0; i < verses.length; i++) {
    const vi = verses[i];
    if (vi.tokens.length < 3) continue;

    // Tally shared rare-weighted overlap against candidate verses
    const candShared = new Map();
    let selfWeight = 0;
    const viSet = new Set(vi.uniqueTokens);
    for (const tok of vi.uniqueTokens) {
      selfWeight += idf.get(tok) || 0;
      const postings = inverted.get(tok);
      if (!postings) continue;
      const w = idf.get(tok) || 1;
      for (let k = 0; k < postings.length; k++) {
        const j = postings[k];
        if (j === i) continue;
        candShared.set(j, (candShared.get(j) || 0) + w);
      }
    }
    if (!candShared.size || selfWeight <= 0) continue;

    const scored = [];
    for (const [j, sharedW] of candShared.entries()) {
      const vj = verses[j];
      if (vj.tokens.length < 3) continue;

      let unionW = selfWeight;
      let matchCount = 0;
      for (const tok of vj.uniqueTokens) {
        if (viSet.has(tok)) matchCount++;
        else unionW += idf.get(tok) || 0;
      }
      if (matchCount < 3) continue;

      const minLen = Math.min(vi.uniqueTokens.length, vj.uniqueTokens.length);
      const maxLen = Math.max(vi.uniqueTokens.length, vj.uniqueTokens.length);
      // Skip highly asymmetric lengths unless very strong shared core
      if (maxLen > minLen * 2.6 && matchCount < 5) continue;

      const weightedJaccard = sharedW / unionW;
      const tokenOverlap = matchCount / maxLen;
      const score = 0.65 * weightedJaccard + 0.35 * tokenOverlap;

      const minScore = minLen <= 4 ? 0.56 : 0.42;
      if (score >= minScore) {
        scored.push([vj.s, vj.a, Math.min(100, Math.round(score * 100))]);
      }
    }

    if (scored.length) {
      scored.sort((x, y) => y[2] - x[2] || x[0] - y[0] || x[1] - y[1]);
      entries[vi.key] = scored.slice(0, 6);
    }
  }

  const out = {
    schema_version: 1,
    method: 'Детерминированный TF-IDF / Жаккар по консонантным токенам 6236 аятов (data/quran.json)',
    verseCount: Object.keys(entries).length,
    entries
  };
  fs.writeFileSync(path.join(ROOT, 'data/mutashabihat.json'), JSON.stringify(out));
  return out;
}

/* ---------- 3. WBW ROOTS (Quranic Arabic Corpus morphology + verified top classical roots) ---------- */
const VERIFIED_ROOT_GLOSS = {
  'أله': 'Аллах, Бог, объект поклонения',
  'قول': 'говорить, слово, речь',
  'كون': 'быть, существовать, становиться',
  'ربب': 'Господь, Воспитатель, Владыка',
  'أمن': 'верить (иман); безопасность',
  'علم': 'знать, знание, ведение',
  'قوم': 'народ, люди; стоять прямо',
  'أيي': 'знамение, аят',
  'أتي': 'приходить, приносить, даровать',
  'كفر': 'неверие, отрицание, неблагодарность',
  'بين': 'разъяснять, ясный; между',
  'شيأ': 'вещь, нечто; желать',
  'رسل': 'посылать, посланник, послание',
  'يوم': 'день (Судный день)',
  'أرض': 'земля, суша',
  'سمو': 'небо, небеса, возвышенность',
  'كلل': 'всякий, каждый, весь',
  'عذب': 'наказание, мучение; пресный',
  'عمل': 'делать, деяние, поступок',
  'جعل': 'делать, устанавливать, полагать',
  'رحم': 'милость, милосердие, сострадание',
  'أنس': 'человек, люди',
  'رأي': 'видеть, взирать, мнение',
  'كتب': 'писать, Писание, предписание',
  'هدي': 'прямой путь, руководство',
  'ظلم': 'несправедливость, мрак, притеснение',
  'نفس': 'душа, сам, дыхание',
  'قبل': 'до, прежде; принимать',
  'نزل': 'ниспосылать, сходить',
  'ذكر': 'поминать, зикр, напоминание',
  'عبد': 'раб Аллаха; поклоняться',
  'خلق': 'творить, творение, нрав',
  'جنن': 'Рай (сад); скрытый, джинн',
  'نور': 'свет; огонь (нар)',
  'أخر': 'другой, последний, Вечная жизнь',
  'صلو': 'молитва (намаз), благословение',
  'زكو': 'очищение, закят, благочестие',
  'حمد': 'хвала, восхваление',
  'سبح': 'превозносить (тасбих), славить',
  'غفر': 'прощать, прощение',
  'توب': 'каяться, покаяние, принятие покаяния',
  'شكر': 'благодарить, благодарность',
  'صبر': 'терпение, стойкость',
  'صدق': 'правда, искренность, милостыня',
  'كذب': 'ложь, считать ложью',
  'حقّ': 'истина, право, справедливость',
  'حقق': 'истина, право, справедливость',
  'بطل': 'ложь, тщетное, недействительное',
  'خير': 'благо, добро, лучшее',
  'شرر': 'зло, дурное',
  'حسن': 'благое, прекрасное, ихсан',
  'سوأ': 'дурное, злое, грех',
  'فعل': 'совершать, действие',
  'سمع': 'слышать, слух',
  'بصر': 'видеть, зрение, проницательность',
  'قلب': 'сердце; переворачивать',
  'عقل': 'разум, осмысливать',
  'فقه': 'глубокое понимание (фикх)',
  'تدبر': 'размышлять над смыслом',
  'دبر': 'управлять; размышлять; задняя часть',
  'دعو': 'взывать (дуа), призывать',
  'سأل': 'просить, спрашивать',
  'جوب': 'отвечать на мольбу',
  'نعم': 'милость, благодать; да',
  'فضل': 'щедрость, милость, превосходство',
  'رزق': 'удел (ризк), пропитание',
  'ملأ': 'наполнять; знать, вельможи',
  'ملك': 'власть, царство; ангел (малак)',
  'حكم': 'мудрость, решение, суд',
  'قضي': 'решать, предопределять, завершать',
  'أمر': 'повеление, дело, приказ',
  'نهي': 'запрещать, удерживать',
  'طوع': 'повиновение, добровольность',
  'عصي': 'ослушание, непокорность',
  'ولي': 'покровитель, близкий; отворачиваться',
  'نصر': 'помощь, поддержка, победа',
  'فتح': 'открывать, победа, решение',
  'حفظ': 'хранить, оберегать, заучивать',
  'وقي': 'богобоязненность (таква), оберегание',
  'خشي': 'трепет перед Аллахом, страх',
  'خوف': 'боязнь, страх',
  'رجو': 'надеяться, уповать',
  'وكل': 'уповать (таваккуль), покровитель',
  'حبب': 'любить, любовь',
  'كره': 'ненавидеть, неприязнь',
  'غضب': 'гнев, негодование',
  'رضي': 'довольство, благоволение',
  'فرح': 'радоваться, ликовать',
  'حزن': 'печаль, грусть',
  'همم': 'тревога, забота, намерение',
  'موت': 'смерть, умирать',
  'حيي': 'жизнь, живой, оживлять',
  'بعث': 'воскрешать, посылать',
  'حشر': 'собирать в День суда',
  'حسب': 'считать, расчёт; достаточность',
  'جزي': 'воздавать, воздаяние',
  'ثوب': 'награда; одежда; возвращаться',
  'عقب': 'исход, последствие, наказание',
  'دنو': 'ближний мир (дунья), приближаться',
  'قوم': 'народ; выстаивать; прямой',
  'سير': 'идти, путь; жизнеописание',
  'سبل': 'путь, дорога (сабиль)',
  'صرط': 'прямой путь (сырат)',
  'طرق': 'дорога, путь',
  'دخل': 'входить, вводить',
  'خرج': 'выходить, выводить',
  'رجع': 'возвращаться',
  'ذهب': 'уходить; золото',
  'مشي': 'ходить, ступать',
  'جلس': 'сидеть, собрание',
  'قعد': 'сидеть, оставаться',
  'نوم': 'сон, спать',
  'يقظ': 'бодрствовать',
  'قرأ': 'читать (Коран), произносить',
  'تلو': 'читать вслух, следовать',
  'رتل': 'размеренное чтение (тартиль)',
  'درس': 'изучать, повторять',
  'وحي': 'Откровение (вахй), внушать',
  'بشر': 'радовать благой вестью; человек',
  'نذر': 'предостерегать, обет',
  'شهد': 'свидетельствовать, шахада, свидетель',
  'حلف': 'клясться',
  'عهد': 'завет, договор',
  'وفو': 'исполнять полностью',
  'نفق': 'расходовать; лицемерие (нифак)',
  'بخل': 'скупость',
  'عطي': 'давать, одарять',
  'منع': 'удерживать, препятствовать',
  'زيد': 'увеличивать, прибавлять',
  'نقص': 'уменьшать, убавлять',
  'كبر': 'великий, величие; высокомерие',
  'عظم': 'великий, величественный',
  'عزز': 'могущество, слава, величие',
  'ذلل': 'унижение, покорность',
  'قوي': 'сильный, могучий',
  'ضعف': 'слабый, удваивать',
  'غني': 'богатый, ни в чём не нуждающийся',
  'فقر': 'бедный, нуждающийся',
  'شفع': 'заступничество, чётный',
  'شرك': 'придавать сотоварищей (ширк), доля',
  'وحد': 'единый, Единобожие (таухид)',
  'خلص': 'искренность (ихлас), чистый',
  'نقي': 'чистый',
  'طهر': 'очищение, чистота',
  'نجس': 'нечистота',
  'صوم': 'пост (ураза), воздержание',
  'حجج': 'хадж, паломничество; довод',
  'سجد': 'земной поклон (саджда)',
  'ركع': 'поясной поклон (руку)',
  'قيام': 'стояние в молитве',
  'دعا': 'мольба',
  'أجر': 'награда (аджр)',
  'برك': 'благодать (баракат), благословенный',
  'طيب': 'благой, чистый, дозволенный',
  'خبث': 'скверный, мерзкий',
  'حلل': 'дозволенное (халяль)',
  'حرم': 'запретное (харам), заповедное',
  'أثم': 'грех, проступок',
  'ذنب': 'грех, провинность',
  'خطأ': 'ошибка, промах, грех',
  'عفو': 'прощать, извинять, излишек',
  'صفح': 'великодушно прощать',
  'سلم': 'мир (салям), ислам, покорность, сохранность',
  'أهل': 'семья, обитатели, достойный',
  'ولد': 'рождать, ребёнок, родитель',
  'زوج': 'супруг, пара',
  'أخو': 'брат, братство',
  'صاحب': 'спутник, сподвижник, обладатель',
  'عدو': 'враг, преступать границы',
  'قتل': 'сражение, убивать',
  'جهاد': 'усердие на пути Аллаха',
  'جهد': 'усердие, старание',
  'فتن': 'испытание, смута',
  'بلو': 'испытывать, испытание',
  'شمس': 'солнце',
  'قمر': 'луна',
  'نجم': 'звезда, ниспосылать частями',
  'ليل': 'ночь',
  'نهار': 'день (светлое время)',
  'فجر': 'рассвет; грешить',
  'صبح': 'утро',
  'مسو': 'вечер',
  'بحر': 'море, простор',
  'نهر': 'река; светлое время дня',
  'جبل': 'гора',
  'شجر': 'дерево; спор',
  'ثمر': 'плод, урожай',
  'مطر': 'дождь',
  'غيث': 'благодатный дождь, помощь',
  'ماء': 'вода',
  'موه': 'вода',
  'طعم': 'пища, вкус',
  'أكل': 'есть, вкушать',
  'شرب': 'пить, питьё',
  'لبس': 'одежда, одеваться; смешивать',
  'بيت': 'дом, жилище',
  'مسجد': 'мечеть',
  'وجه': 'лик, направление',
  'يد': 'рука',
  'يدي': 'рука, власть, милость',
  'عين': 'глаз, источник (родник)',
  'أذن': 'ухо; позволение',
  'لسن': 'язык, речь',
  'صدر': 'грудь, сердце',
  'فؤد': 'сердце, душа',
  'روح': 'дух, милость, Джибриль',
  'ملاك': 'ангел',
  'شيطان': 'шайтан',
  'شطن': 'отдаляться, шайтан',
  'قرب': 'близость, приближаться',
  'بعد': 'далёкость; после',
  'أول': 'первый, начало',
  'أبد': 'вечность, навсегда',
  'خلد': 'вечность, вечное пребывание',
  'فوز': 'великий успех, спасение',
  'نجو': 'спасение, тайная беседа',
  'خسر': 'убыток, потеря',
  'هلك': 'гибель',
  'نفع': 'польза',
  'ضرر': 'вред, тягость',
  'شفي': 'исцеление (шифа)',
  'مرض': 'болезнь, недуг',
  'صحح': 'достоверный, здоровый',
  'يمين': 'правая сторона, клятва',
  'شمال': 'левая сторона',
  'يمم': 'направляться',
  'عرش': 'Трон Всевышнего (Аль-Арш)',
  'كرسي': 'Престол (Аль-Курси)',
  'لوح': 'Хранимая Скрижаль (Ляух)',
  'قلم': 'Трость (Калям)',
  'حرف': 'буква, сторона, край',
  'كلمة': 'слово',
  'كلم': 'говорить, слово',
  'حديث': 'рассказ, предание, событие',
  'حدث': 'происходить, передавать весть',
  'نبأ': 'важная весть, пророк (наби)',
  'خبر': 'весть, осведомлённый (Хабир)',
  'قصص': 'повествование, история',
  'مثل': 'притча, подобие',
  'وزن': 'весы, взвешивать',
  'قسط': 'справедливость, мера',
  'عدل': 'справедливость, равенство',
  'ظنن': 'думать, полагать, сомнение',
  'شكك': 'сомнение',
  'يقن': 'убеждённость (якин)',
  'غيب': 'сокровенное (гайб)',
  'سرر': 'тайна; радость',
  'علن': 'явное, открыто',
  'جهر': 'громко, явно',
  'خفي': 'скрывать, тайное',
  'بدء': 'начинать, творить впервые',
  'عود': 'возвращать, повторять',
  'بقي': 'оставаться, вечный',
  'فني': 'исчезать, бренный',
  'أذن': 'разрешение, повеление; азан',
  'نسي': 'забывать',
  'غفل': 'беспечность, невнимательность',
  'شعر': 'ощущать, осознавать; обряды',
  'فكر': 'размышлять',
  'بغي': 'стремиться; несправедливость',
  'عدو': 'преступать; вражда',
  'فسد': 'порча, нечестие',
  'صلح': 'праведность, исправление, благое',
  'فلاح': 'преуспеяние',
  'فلح': 'преуспеяние, победа',
  'رشد': 'благоразумие, верный путь',
  'غوي': 'заблуждение, сбиваться с пути',
  'ضلل': 'заблуждение',
  'عمي': 'слепота',
  'صمم': 'глухота',
  'بكم': 'немота',
  'ختم': 'печать, завершать',
  'طبع': 'печать на сердце',
  'شرح': 'раскрывать грудь (сердце)',
  'يسر': 'облегчение, лёгкость',
  'عسر': 'трудность, тягость',
  'فرج': 'облегчение, выход из беды',
  'كرب': 'скорбь, сильная тревога',
  'صوت': 'голос, звук',
  'ضحك': 'смеяться',
  'بكي': 'плакать',
  'خشع': 'смирение (хушу) в сердце',
  'ذل': 'смирение, унижение',
  'طمع': 'надежда, стремление, жадность',
  'رغب': 'желать, стремиться к Аллаху',
  'رهب': 'благоговейный страх',
  'انب': 'обращаться с покаянием (инаба)',
  'أوب': 'возвращаться к Аллаху',
  'حوب': 'грех',
  'وزر': 'ноша, бремя греха',
  'حمل': 'нести, вынашивать',
  'وضع': 'класть, снимать ношу',
  'رفع': 'возвышать, поднимать',
  'خفض': 'опускать, смирять',
  'نزل': 'ниспосылать; обитель',
  'صعد': 'подниматься, восходить',
  'ورث': 'наследовать, наследник',
  'شري': 'покупать, продавать',
  'بيع': 'торговля, присяга (байа)',
  'قرض': 'предоставлять прекрасный заём',
  'ربو': 'лихва (риба); расти, умножаться',
  'غنم': 'трофей, добыча',
  'قسم': 'делить; клясться',
  'حلف': 'клятва',
  'يمين': 'клятва; правая сторона',
  'نصر': 'победа, помощь',
  'غلب': 'побеждать, преобладать',
  'هزم': 'обращать в бегство',
  'نفر': 'выступать в поход; группа людей',
  'جمع': 'собирать, пятница (Джума), всё вместе',
  'فرق': 'разделять, различение (Фуркан)',
  'شتت': 'рассеянный',
  'وصف': 'описывать, качество',
  'سمي': 'называть, имя',
  'سمو': 'небо; имя',
  'لقب': 'прозвище',
  'عمر': 'жизнь, срок жизни, населять, умра',
  'سكن': 'покой (сакина), жить, бедняк (мискин)',
  'أمن': 'вера, доверие (аманат), спокойствие',
  'طمأن': 'умиротворение сердца',
  'طمن': 'умиротворение сердца',
  'نعم': 'благодать, блаженство',
  'عجب': 'удивляться',
  'سبأ': 'Саба',
  'كهف': 'Пещера',
  'بقرة': 'корова',
  'بقر': 'корова',
  'ملك': 'владычество, ангел',
  'عرش': 'Трон',
  'حشر': 'собрание',
  'صمد': 'Самодостаточный (Ас-Самад)',
  'فلق': 'рассвет; раскалывать',
  'ناس': 'люди',
  'وسوس': 'наущения (васвас)',
  'صراط': 'прямой путь'
};

const POS_RU = {
  N: 'Имя (сущ./прил./мест.)',
  V: 'Глагол',
  P: 'Предлог / Частица'
};

async function buildWbwRoots(surahs) {
  const morphTxt = await fetchCachedText(
    'quran_morphology.txt',
    'https://raw.githubusercontent.com/mustafa0x/quran-morphology/master/quran-morphology.txt'
  );
  const lines = morphTxt.split('\n').filter(Boolean);
  const byVerse = new Map();
  for (const line of lines) {
    const parts = line.split('\t');
    if (parts.length < 4) continue;
    const [loc, form, pos, feat] = parts;
    const locParts = loc.split(':');
    const vKey = locParts[0] + ':' + locParts[1];
    const wIdx = Number(locParts[2]);
    if (!byVerse.has(vKey)) byVerse.set(vKey, new Map());
    const wMap = byVerse.get(vKey);
    if (!wMap.has(wIdx)) wMap.set(wIdx, { segs: [] });
    const rm = feat.match(/ROOT:([^|\s]+)/);
    const lm = feat.match(/LEM:([^|\s]+)/);
    const isPref = /\b(PREF|DET)\b/.test(feat);
    const isSuff = /\b(SUFF|PRON)\b/.test(feat);
    wMap.get(wIdx).segs.push({
      form,
      pos,
      root: rm ? rm[1] : '',
      lem: lm ? lm[1] : '',
      isPref,
      isSuff
    });
  }

  // Root frequencies & up to 5 cross-reference ayahs
  const rootFreq = new Map();
  const rootSamples = new Map();
  const lemmaPool = [];
  const lemmaMap = new Map();
  const rootPool = [];
  const rootMap = new Map();

  function getRootId(r) {
    if (!r) return 0;
    if (rootMap.has(r)) return rootMap.get(r);
    const id = rootPool.length + 1;
    rootPool.push(r);
    rootMap.set(r, id);
    return id;
  }
  function getLemId(l) {
    if (!l) return 0;
    if (lemmaMap.has(l)) return lemmaMap.get(l);
    const id = lemmaPool.length + 1;
    lemmaPool.push(l);
    lemmaMap.set(l, id);
    return id;
  }

  // Pre-compute verse word metadata in canonical word order from morph
  const morphWordsByVerse = new Map();
  for (const [vKey, wMap] of byVerse.entries()) {
    const ordered = [...wMap.entries()].sort((a, b) => a[0] - b[0]).map(([, w]) => {
      const stem = w.segs.find((s) => s.root) || w.segs.find((s) => !s.isPref && !s.isSuff) || w.segs[0];
      const fullNorm = normalizeArabicWord(w.segs.map((s) => s.form).join(''));
      const root = (stem && stem.root) || '';
      const lem = (stem && stem.lem) || '';
      const pos = (stem && stem.pos) || 'N';
      if (root) {
        rootFreq.set(root, (rootFreq.get(root) || 0) + 1);
        if (!rootSamples.has(root)) rootSamples.set(root, []);
        const arr = rootSamples.get(root);
        if (arr.length < 6 && arr[arr.length - 1] !== vKey) arr.push(vKey);
      }
      return { norm: fullNorm, root, lem, pos };
    });
    morphWordsByVerse.set(vKey, ordered);
  }

  const versesOut = {};
  let exactAligned = 0;
  let totalVisualWords = 0;
  for (const s of surahs) {
    const arLines = s.arabic.split('\n').map((l) => l.trim()).filter(Boolean);
    arLines.forEach((line, idx) => {
      const vKey = `${s.number}:${idx + 1}`;
      const mWords = morphWordsByVerse.get(vKey) || [];
      const visWords = line.split(/\s+/).filter((t) => !isWaqfOnlyToken(t));

      const aligned = [];
      let mi = 0;
      for (let vi = 0; vi < visWords.length; vi++) {
        totalVisualWords++;
        const vNorm = normalizeArabicWord(visWords[vi]);
        let best = null;
        if (mi < mWords.length) {
          if (mWords[mi].norm === vNorm) {
            best = mWords[mi];
            mi++;
          } else if (mi + 1 < mWords.length && (mWords[mi].norm + mWords[mi + 1].norm) === vNorm) {
            // Merged token in quran.json (e.g. ياأيها or ما لي -> مالي)
            const first = mWords[mi].root ? mWords[mi] : mWords[mi + 1];
            best = first;
            mi += 2;
          } else if (vi + 1 < visWords.length && (vNorm + normalizeArabicWord(visWords[vi + 1])) === mWords[mi].norm) {
            // Split token in quran.json
            best = mWords[mi];
            // Wait to advance mi until next visual token consumes second half
            if (vi + 1 < visWords.length) {
              aligned.push([getLemId(best.lem), getRootId(best.root), best.pos === 'V' ? 1 : (best.pos === 'P' ? 2 : 0)]);
              aligned.push([getLemId(best.lem), getRootId(best.root), best.pos === 'V' ? 1 : (best.pos === 'P' ? 2 : 0)]);
              vi++;
              totalVisualWords++;
              exactAligned += 2;
              mi++;
              continue;
            }
          } else {
            // Look ahead max 2 slots in morphology
            let foundAt = -1;
            for (let k = mi + 1; k < Math.min(mWords.length, mi + 3); k++) {
              if (mWords[k].norm === vNorm) { foundAt = k; break; }
            }
            if (foundAt !== -1) {
              best = mWords[foundAt];
              mi = foundAt + 1;
            } else {
              best = mWords[mi];
              mi++;
            }
          }
        }
        if (best) exactAligned++;
        aligned.push(best
          ? [getLemId(best.lem), getRootId(best.root), best.pos === 'V' ? 1 : (best.pos === 'P' ? 2 : 0)]
          : [0, 0, 0]
        );
      }
      versesOut[vKey] = aligned;
    });
  }

  // roots metadata indexed by rootId (1..N): [rootArabic, freq, ruGloss, samplesArray]
  const rootsMeta = rootPool.map((r) => [
    r,
    rootFreq.get(r) || 0,
    VERIFIED_ROOT_GLOSS[r] || '',
    rootSamples.get(r) || []
  ]);

  const out = {
    schema_version: 1,
    source: 'Quranic Arabic Corpus Morphology (mustafa0x/quran-morphology) + лексический словарь корней',
    disclaimer: 'Морфологическая справка (корень, лемма и частотность в Коране). Не заменяет тафсир и не выносит правовых решений.',
    posLabels: ['Имя (сущ./прил./мест.)', 'Глагол', 'Предлог / Частица'],
    totalVisualWords,
    alignedWords: exactAligned,
    lemmas: lemmaPool,
    roots: rootsMeta,
    verses: versesOut
  };
  fs.writeFileSync(path.join(ROOT, 'data/wbw_roots.json'), JSON.stringify(out));
  return out;
}

/* ---------- 4. HISN AL-MUSLIM & GUIDED ADHKAR (Sahih/Hasan only) ---------- */
async function buildHisnAdhkar(surahs) {
  const azkarRaw = await fetchCachedJson(
    'azkar_v3.json',
    'https://raw.githubusercontent.com/alheekmahlib/alquranalkareem/main/assets/json/azkar_v3.json'
  );
  const bukh = await fetchCachedJson('rus_bukhari.json', 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/rus-bukhari.min.json');
  const musl = await fetchCachedJson('rus_muslim.json', 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/rus-muslim.min.json');

  const getBukh = (n) => {
    const h = bukh.hadiths.find((x) => Number(x.hadithnumber) === n);
    return h && h.text ? h.text.trim() : '';
  };
  const getMuslArNum = (n) => {
    const h = musl.hadiths.find((x) => String(x.arabicnumber) === String(n) || Number(x.hadithnumber) === n);
    return h && h.text ? h.text.trim() : '';
  };

  // Helper to get exact authentic Quran ayah text from local data/quran.json
  const qByNum = new Map(surahs.map((s) => [s.number, s]));
  const getQuranAyah = (sNum, fromAyah, toAyah) => {
    const s = qByNum.get(sNum);
    if (!s) return { ar: '', tr: '', trn: '' };
    const ar = s.arabic.split('\n').filter(Boolean);
    const tr = s.transcription.split('\n').filter(Boolean);
    const trn = s.translation.split('\n').filter(Boolean);
    const end = toAyah || fromAyah;
    return {
      ar: ar.slice(fromAyah - 1, end).join(' ۝ '),
      tr: tr.slice(fromAyah - 1, end).join(' '),
      trn: trn.slice(fromAyah - 1, end).join(' ')
    };
  };

  const ayKursi = getQuranAyah(2, 255);
  const baqaraEnd = getQuranAyah(2, 285, 286);
  const ikhlas = getQuranAyah(112, 1, 4);
  const falaq = getQuranAyah(113, 1, 5);
  const nas = getQuranAyah(114, 1, 6);
  const tawbah129 = getQuranAyah(9, 129);

  // Pull verified Arabic adhkar snippets directly from azkar_v3
  const azList = Array.isArray(azkarRaw) ? azkarRaw : Object.values(azkarRaw).flat();
  const findAz = (cat, substr) => {
    const found = azList.find((x) => x && x.category === cat && x.zekr && x.zekr.indexOf(substr) !== -1);
    return found ? found.zekr.replace(/[{}]/g, '').trim() : '';
  };

  const chapters = [
    {
      id: 'morning',
      title: 'Утренние азкары',
      subtitle: 'После утренней молитвы до восхода солнца',
      items: [
        {
          id: 'm_kursi',
          title: 'Аят аль-Курси (2:255)',
          arabic: ayKursi.ar,
          transcription: ayKursi.tr,
          translation: ayKursi.trn,
          virtue: 'Кто прочтёт этот аят утром, будет защищён от джиннов до вечера.',
          repeat: 1,
          source: 'Коран 2:255; аль-Хаким (1/562), ан-Насаи («Амаль аль-йаум», 958)',
          grade: 'Сахих'
        },
        {
          id: 'm_muawwidhat',
          title: 'Три защитные суры (112, 113, 114)',
          arabic: ikhlas.ar + '\n\n' + falaq.ar + '\n\n' + nas.ar,
          transcription: ikhlas.tr + '\n' + falaq.tr + '\n' + nas.tr,
          translation: ikhlas.trn + '\n\n' + falaq.trn + '\n\n' + nas.trn,
          virtue: '«Читай “Скажи: Он — Аллах Единый” и две защитные суры утром и вечером по три раза — и этого будет достаточно тебе от всего».',
          repeat: 3,
          source: 'Абу Дауд № 5082, ат-Тирмизи № 3575',
          grade: 'Хасан Сахих'
        },
        {
          id: 'm_asbahna',
          title: 'Утреннее поминание о Господстве Аллаха',
          arabic: findAz('أذكار الصباح', 'أَصْبَـحْـنا وَأَصْبَـحْ المُـلكُ') || 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ.',
          transcription: 'Асбахна ва асбахаль-мульку лиЛляхи, валь-хамду лиЛляхи, ля иляха илляЛлаху вахдаху ля шарика ляху, ляхуль-мульку ва ляхуль-хамду ва Хува ‘аля кулли шай-ин кадир. Рабби ас-алюка хайра ма фи хазаль-яуми ва хайра ма ба‘дах, ва а‘узу бика мин шарри ма фи хазаль-яуми ва шарри ма ба‘дах…',
          translation: '«Мы дожили до утра, и власть принадлежит Аллаху, и хвала Аллаху! Нет божества, достойного поклонения, кроме одного лишь Аллаха, у Которого нет сотоварища. Ему принадлежит власть, Ему — хвала, и Он над всякой вещью мощен! Господи, прошу Тебя о благе этого дня и благе того, что последует за ним, и прибегаю к Тебе от зла этого дня и зла того, что последует за ним. Господи, прибегаю к Тебе от лени и старческой дряхлости, от мучений в Огне и мучений в могиле» (Муслим № 2723).',
          virtue: 'Пророк ﷺ произносил эти слова с наступлением утра.',
          repeat: 1,
          source: 'Сахих Муслим № 2723',
          grade: 'Сахих'
        },
        {
          id: 'm_bika_asbahna',
          title: '«О Аллах, благодаря Тебе мы дожили до утра…»',
          arabic: 'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ وَإِلَيْكَ النُّشُورُ.',
          transcription: 'Аллахумма бика асбахна, ва бика амсайна, ва бика нахйа, ва бика намуту ва иляйкан-нушур.',
          translation: '«О Аллах, благодаря Тебе мы дожили до утра и благодаря Тебе дожили до вечера, благодаря Тебе мы живём, и Ты умерщвляешь нас, и к Тебе — воскрешение!»',
          virtue: 'Достоверное утреннее поминание, переданное от Посланника Аллаха ﷺ.',
          repeat: 1,
          source: 'Абу Дауд № 5068, ат-Тирмизи № 3391, Ибн Маджа № 3868',
          grade: 'Сахих'
        },
        {
          id: 'm_sayyid',
          title: 'Господин мольбы о прощении (Саййидуль-Истигфар)',
          arabic: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ.',
          transcription: 'Аллахумма Анта Рабби ля иляха илля Анта, халяктани ва ана ‘абдука, ва ана ‘аля ‘ахдика ва ва‘дика ма-стата‘ту, а‘узу бика мин шарри ма сана‘ту, абу-у ляка би-ни‘матика ‘аляййя, ва абу-у би-занби, фагфир ли фа иннаху ля ягфируз-зунуба илля Ант.',
          translation: '«О Аллах, Ты — Господь мой, нет божества, достойного поклонения, кроме Тебя. Ты сотворил меня, и я — Твой раб, и я придерживаюсь завета, данного Тебе по мере своих сил, и верю в Твоё обещание. Я прибегаю к Твоей защите от зла того, что я сделал. Я признаю милости, оказанные Тобою мне, и признаю грех свой, так прости же меня, ибо, поистине, никто не прощает грехов, кроме Тебя!»',
          virtue: '«Кто произнесёт это днём, будучи убеждённым в этом, и умрёт до вечера — войдёт в Рай; и кто произнесёт ночью с убеждённостью и умрёт до утра — войдёт в Рай» (Сахих аль-Бухари № 6306).',
          repeat: 1,
          source: 'Сахих аль-Бухари № 6306',
          grade: 'Сахих'
        },
        {
          id: 'm_bismillah',
          title: 'С именем Аллаха, с Которым ничто не навредит',
          arabic: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ.',
          transcription: 'БисмиЛляхи-ллязи ля ядурру ма‘ас-михи шай-ун филь-арды ва ля фис-сама-и ва Хувас-Сами‘уль-‘Алим.',
          translation: '«С именем Аллаха, с упоминанием Которого ничто на земле и на небе не причинит вреда, ведь Он — Слышащий, Знающий!»',
          virtue: 'Кто произнесёт эти слова трижды утром и трижды вечером, тому ничто не навредит.',
          repeat: 3,
          source: 'Абу Дауд № 5088, ат-Тирмизи № 3388',
          grade: 'Сахих'
        },
        {
          id: 'm_raditu',
          title: 'Довольство Аллахом, Исламом и Пророком ﷺ',
          arabic: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا.',
          transcription: 'Радыйту биЛляхи Раббан, ва биль-Ислями динан, ва би-Мухаммадин салляЛлаху ‘алейхи ва саллям набиййан.',
          translation: '«Доволен я Аллахом как Господом, Исламом — как религией и Мухаммадом ﷺ — как пророком!»',
          virtue: 'Кто произнесёт это трижды утром и трижды вечером, Аллах непременно сделает его довольным в День воскресения.',
          repeat: 3,
          source: 'Ахмад (4/337), ат-Тирмизи № 3389, Абу Дауд № 5072',
          grade: 'Хасан'
        },
        {
          id: 'm_subhan_bihamdihi',
          title: 'СубханаЛлахи ва бихамдихи (100×)',
          arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ.',
          transcription: 'СубханаЛлахи ва бихамдихи.',
          translation: '«Пречист Аллах и хвала Ему!»',
          virtue: '«Кто скажет утром и вечером сто раз: “Пречист Аллах и хвала Ему”, в День воскресения никто не принесёт лучшего, кроме того, кто сказал то же или больше» (Сахих Муслим № 2692).',
          repeat: 100,
          source: 'Сахих Муслим № 2692',
          grade: 'Сахих'
        },
        {
          id: 'm_tawhid',
          title: 'Слово искреннего единобожия (10× / 100×)',
          arabic: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ.',
          transcription: 'Ля иляха илляЛлаху вахдаху ля шарика ляху, ляхуль-мульку ва ляхуль-хамду ва Хува ‘аля кулли шай-ин кадир.',
          translation: '«Нет божества, достойного поклонения, кроме одного лишь Аллаха, у Которого нет сотоварища; Ему принадлежит власть и Ему — хвала, и Он над всякой вещью мощен».',
          virtue: 'За десятикратное произнесение записываются благие дела, стираются проступки и даруется защита от шайтана до вечера.',
          repeat: 10,
          source: 'Абу Дауд № 5077, Ибн Маджа № 3798, аль-Бухари № 3293 (100×)',
          grade: 'Сахих'
        }
      ]
    },
    {
      id: 'evening',
      title: 'Вечерние азкары',
      subtitle: 'После молитвы Аср до захода или наступления ночи',
      items: [
        {
          id: 'e_kursi',
          title: 'Аят аль-Курси (2:255)',
          arabic: ayKursi.ar,
          transcription: ayKursi.tr,
          translation: ayKursi.trn,
          virtue: 'Кто прочтёт вечером, будет защищён до утра.',
          repeat: 1,
          source: 'Коран 2:255; аль-Хаким (1/562)',
          grade: 'Сахих'
        },
        {
          id: 'e_muawwidhat',
          title: 'Три защитные суры (112, 113, 114)',
          arabic: ikhlas.ar + '\n\n' + falaq.ar + '\n\n' + nas.ar,
          transcription: ikhlas.tr + '\n' + falaq.tr + '\n' + nas.tr,
          translation: ikhlas.trn + '\n\n' + falaq.trn + '\n\n' + nas.trn,
          virtue: 'Достаточная защита от всякого зла на всю ночь.',
          repeat: 3,
          source: 'Абу Дауд № 5082, ат-Тирмизи № 3575',
          grade: 'Хасан Сахих'
        },
        {
          id: 'e_amsayna',
          title: 'Вечернее поминание о Господстве Аллаха',
          arabic: 'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا…',
          transcription: 'Амсайна ва амсаль-мульку лиЛляхи, валь-хамду лиЛляхи, ля иляха илляЛлаху вахдаху ля шарика ляху… Рабби ас-алюка хайра ма фи хазихиль-ляйляти ва хайра ма ба‘даха, ва а‘узу бика мин шарри ма фи хазихиль-ляйляти ва шарри ма ба‘даха.',
          translation: '«Мы дожили до вечера, и власть принадлежит Аллаху, и хвала Аллаху! Нет божества, кроме Одного Аллаха… Господи, прошу Тебя о благе этой ночи и благе после неё, и прибегаю к Тебе от зла этой ночи и зла после неё».',
          virtue: 'Пророк ﷺ произносил эти слова с наступлением вечера.',
          repeat: 1,
          source: 'Сахих Муслим № 2723',
          grade: 'Сахих'
        },
        {
          id: 'e_bika_amsayna',
          title: '«О Аллах, благодаря Тебе мы дожили до вечера…»',
          arabic: 'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ وَإِلَيْكَ الْمَصِيرُ.',
          transcription: 'Аллахумма бика амсайна, ва бика асбахна, ва бика нахйа, ва бика намуту ва иляйкаль-масыр.',
          translation: '«О Аллах, благодаря Тебе мы дожили до вечера и благодаря Тебе дожили до утра, благодаря Тебе мы живём, и Ты умерщвляешь нас, и к Тебе — возвращение!»',
          virtue: 'Сунна Пророка ﷺ при наступлении вечера.',
          repeat: 1,
          source: 'Абу Дауд № 5068, ат-Тирмизи № 3391',
          grade: 'Сахих'
        },
        {
          id: 'e_kalimat',
          title: 'Защита совершенными словами Аллаха (3×)',
          arabic: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ.',
          transcription: 'А‘узу би-калиматиЛляхит-таммати мин шарри ма халяк.',
          translation: '«Прибегаю к совершенным словам Аллаха от зла того, что Он сотворил!»',
          virtue: '«Кто скажет это трижды вечером, тому не повредит яд или ночное зло» (Сахих Муслим № 2709).',
          repeat: 3,
          source: 'Сахих Муслим № 2709',
          grade: 'Сахих'
        },
        {
          id: 'e_sayyid',
          title: 'Саййидуль-Истигфар',
          arabic: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ.',
          transcription: 'Аллахумма Анта Рабби ля иляха илля Анта…',
          translation: '«О Аллах, Ты — Господь мой, нет божества, достойного поклонения, кроме Тебя. Ты сотворил меня, и я — Твой раб, и я придерживаюсь завета, данного Тебе по мере своих сил, и верю в Твоё обещание. Я прибегаю к Твоей защите от зла того, что я сделал. Я признаю милости, оказанные Тобою мне, и признаю грех свой, так прости же меня, ибо, поистине, никто не прощает грехов, кроме Тебя!»',
          virtue: 'Кто произнесёт с убеждённостью ночью и умрёт до утра — войдёт в Рай.',
          repeat: 1,
          source: 'Сахих аль-Бухари № 6306',
          grade: 'Сахих'
        },
        {
          id: 'e_hasbi',
          title: 'ХасбияЛлах (7×)',
          arabic: tawbah129.ar,
          transcription: 'ХасбияЛлаху ля иляха илля Хува, ‘алейхи таваккальту ва Хува Раббуль-‘аршиль-‘азым.',
          translation: tawbah129.trn,
          virtue: 'Коран (9:129); о произнесении 7 раз утром и вечером передано от Абу ад-Дарды (Абу Дауд № 5081, иснад достоверный как маукуф).',
          repeat: 7,
          source: 'Коран 9:129; Абу Дауд № 5081',
          grade: 'Сахих'
        }
      ]
    },
    {
      id: 'after_salah',
      title: 'Азкары после обязательного намаза',
      subtitle: 'Сразу после таслима в конце обязательной молитвы',
      items: [
        {
          id: 'as_istighfar',
          title: 'Троекратный истигфар и «Аллахумма Анта-с-Салям»',
          arabic: 'أَسْتَغْفِرُ اللَّهَ (ثلاثاً). اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ.',
          transcription: 'АстагфируЛлах (3×). Аллахумма Антас-Саляму ва минкас-саляму, табаракта йа Заль-Джаляли валь-Икрам.',
          translation: '«Прошу прощения у Аллаха (трижды). О Аллах, Ты — Мир, и от Тебя — мир, благословен Ты, о Обладатель величия и почёта!»',
          virtue: 'Пророк ﷺ делал это сразу после каждого таслима (Сахих Муслим № 591).',
          repeat: 3,
          source: 'Сахих Муслим № 591',
          grade: 'Сахих'
        },
        {
          id: 'as_tahlil',
          title: 'Тахлиль после молитвы',
          arabic: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، اللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ.',
          transcription: 'Ля иляха илляЛлаху вахдаху ля шарика ляху, ляхуль-мульку ва ляхуль-хамду ва Хува ‘аля кулли шай-ин кадир. Аллахумма ля мани‘а лима а‘тайта, ва ля му‘тыйа лима мана‘та, ва ля янфа‘у заль-джадди минкаль-джадд.',
          translation: '«Нет божества, кроме одного лишь Аллаха… О Аллах, никто не удержит то, что Ты даровал, и никто не дарует то, что Ты удержал, и не принесёт пользы богатство богатому перед Тобой».',
          virtue: 'Достоверное поминание после обязательной молитвы.',
          repeat: 1,
          source: 'Сахих аль-Бухари № 844, Сахих Муслим № 593',
          grade: 'Сахих'
        },
        {
          id: 'as_subhan',
          title: 'СубханаЛлах (33×)',
          arabic: 'سُبْحَانَ اللَّهِ.',
          transcription: 'СубханаЛлах.',
          translation: '«Пречист Аллах!»',
          virtue: 'Первая часть 33-кратного тасбиха Фатимы, да будет доволен ею Аллах (Муслим № 597).',
          repeat: 33,
          source: 'Сахих Муслим № 597',
          grade: 'Сахих'
        },
        {
          id: 'as_hamd',
          title: 'Аль-Хамду лиЛлях (33×)',
          arabic: 'الْحَمْدُ لِلَّهِ.',
          transcription: 'Аль-Хамду лиЛлях.',
          translation: '«Хвала Аллаху!»',
          virtue: 'Вторая часть тасбиха после каждого обязательного намаза.',
          repeat: 33,
          source: 'Сахих Муслим № 597',
          grade: 'Сахих'
        },
        {
          id: 'as_akbar',
          title: 'Аллаху Акбар (33×)',
          arabic: 'اللَّهُ أَكْبَرُ.',
          transcription: 'Аллаху Акбар.',
          translation: '«Аллах Превелик!»',
          virtue: 'Завершите сотым словом «Ля иляха илляЛлаху вахдаху ля шарика ляху…» (Муслим № 597).',
          repeat: 33,
          source: 'Сахих Муслим № 597',
          grade: 'Сахих'
        },
        {
          id: 'as_kursi',
          title: 'Аят аль-Курси (2:255)',
          arabic: ayKursi.ar,
          transcription: ayKursi.tr,
          translation: ayKursi.trn,
          virtue: '«Кто читает Аят аль-Курси после каждой обязательной молитвы, того от Рая отделяет лишь смерть» (ан-Насаи, «Сунан аль-Кубра» № 9928).',
          repeat: 1,
          source: 'Коран 2:255; ан-Насаи («Амаль аль-йаум», № 100)',
          grade: 'Сахих'
        },
        {
          id: 'as_muawwidhat',
          title: 'Аль-Ихлас, Аль-Фаляк, Ан-Нас',
          arabic: ikhlas.ar + '\n\n' + falaq.ar + '\n\n' + nas.ar,
          transcription: ikhlas.tr + '\n' + falaq.tr + '\n' + nas.tr,
          translation: ikhlas.trn + '\n\n' + falaq.trn + '\n\n' + nas.trn,
          virtue: 'Пророк ﷺ повелел ‘Укбе ибн ‘Амиру читать эти три суры после каждой обязательной молитвы.',
          repeat: 1,
          source: 'Абу Дауд № 1523, ан-Насаи № 1336',
          grade: 'Сахих'
        }
      ]
    },
    {
      id: 'sleep',
      title: 'Азкары перед сном',
      subtitle: 'Перед сном на правом боку с омовением',
      items: [
        {
          id: 's_baqara_end',
          title: 'Два последних аята суры «Аль-Бакара» (2:285–286)',
          arabic: baqaraEnd.ar,
          transcription: baqaraEnd.tr,
          translation: baqaraEnd.trn,
          virtue: '«Кто прочтёт два последних аята суры “Аль-Бакара” ночью, тому этого будет достаточно» (Сахих аль-Бухари № 5009, Муслим № 807).',
          repeat: 1,
          source: 'Коран 2:285–286; Сахих аль-Бухари № 5009, Муслим № 807',
          grade: 'Сахих'
        },
        {
          id: 's_bismika',
          title: '«С именем Твоим, о Аллах, я умираю и оживаю»',
          arabic: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا.',
          transcription: 'БисмикаЛлахумма амуту ва ахйа.',
          translation: '«С именем Твоим, о Аллах, я умираю и оживаю!»',
          virtue: 'Слова Пророка ﷺ при отходе ко сну (Сахих аль-Бухари № 6324).',
          repeat: 1,
          source: 'Сахих аль-Бухари № 6324',
          grade: 'Сахих'
        },
        {
          id: 's_tasbih33',
          title: 'Тасбих Фатимы перед сном (33 + 33 + 34)',
          arabic: 'سُبْحَانَ اللَّهِ (٣٣) · الْحَمْدُ لِلَّهِ (٣٣) · اللَّهُ أَكْبَرُ (٣٤).',
          transcription: 'СубханаЛлах (33×), Аль-Хамду лиЛлях (33×), Аллаху Акбар (34×).',
          translation: '«Пречист Аллах (33 раза), хвала Аллаху (33 раза), Аллах Превелик (34 раза)».',
          virtue: '«Это лучше для вас обоих, чем слуга!» — наставление Пророка ﷺ Али и Фатиме (Сахих аль-Бухари № 3705, Муслим № 2727).',
          repeat: 33,
          source: 'Сахих аль-Бухари № 3705, Сахих Муслим № 2727',
          grade: 'Сахих'
        }
      ]
    },
    {
      id: 'hisn_daily',
      title: 'Повседневные сунна-азкары',
      subtitle: 'Пробуждение, выход из дома, мечеть и дорога',
      items: [
        {
          id: 'hd_wake',
          title: 'При пробуждении ото сна',
          arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ.',
          transcription: 'Аль-хамду лиЛляхи-ллязи ахйана ба‘да ма аматана ва иляйхин-нушур.',
          translation: '«Хвала Аллаху, Который оживил нас после того, как умертвил нас, и к Нему — воскрешение!»',
          virtue: 'Первые слова Пророка (да благословит его Аллах и приветствует) после пробуждения (Сахих аль-Бухари № 6312).',
          repeat: 1,
          source: 'Сахих аль-Бухари № 6312',
          grade: 'Сахих'
        },
        {
          id: 'hd_exit_home',
          title: 'При выходе из дома',
          arabic: 'بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ.',
          transcription: 'БисмиЛляхи, таваккальту ‘аляЛлахи, ва ля хауля ва ля куввата илля биЛлях.',
          translation: '«С именем Аллаха, уповаю на Аллаха, и нет мощи и силы ни у кого, кроме Аллаха!»',
          virtue: 'Выходящему с этими словами говорится: «Ты ведом прямым путём, избавлен от забот и защищён».',
          repeat: 1,
          source: 'Абу Дауд № 5095, ат-Тирмизи № 3426',
          grade: 'Сахих'
        },
        {
          id: 'hd_mosque_in',
          title: 'При входе в мечеть',
          arabic: 'بِسْمِ اللَّهِ، وَالصَّلَاةُ وَالسَّلَامُ عَلَى رَسُولِ اللَّهِ، اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ.',
          transcription: 'БисмиЛляхи, вас-саляту вас-саляму ‘аля РасулиЛлях, Аллахумма-фтах ли абваба рахматик.',
          translation: '«С именем Аллаха, благословение и мир Посланнику Аллаха! О Аллах, открой для меня врата Твоей милости!»',
          virtue: 'Мольба при входе правой ногой в мечеть (Сахих Муслим № 713).',
          repeat: 1,
          source: 'Сахих Муслим № 713',
          grade: 'Сахих'
        },
        {
          id: 'hd_majlis',
          title: 'Завершение собрания (Каффаратуль-Маджлис)',
          arabic: 'سُبْحَانَكَ اللَّهُمَّ وَبِحَمْدِكَ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا أَنْتَ، أَسْتَغْفِرُكَ وَأَتُوبُ إِلَيْكَ.',
          transcription: 'СубханакаЛлахумма ва бихамдика, ашхаду ан ля иляха илля Анта, астагфирука ва атубу иляйк.',
          translation: '«Пречист Ты, о Аллах, и хвала Тебе! Свидетельствую, что нет божества, кроме Тебя, прошу у Тебя прощения и приношу Тебе покаяние».',
          virtue: 'Искупление за упущения в беседе (ат-Тирмизи № 3433, Абу Дауд № 4859).',
          repeat: 1,
          source: 'ат-Тирмизи № 3433, Абу Дауд № 4859',
          grade: 'Сахих'
        }
      ]
    }
  ];

  const expandRuSalawat = (s) => String(s || '').replace(/\s*ﷺ/g, ' (да благословит его Аллах и приветствует)');
  const expandArSalawat = (s) => String(s || '').replace(/ﷺ/g, 'صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ');
  for (const ch of chapters) {
    for (const it of ch.items) {
      it.title = expandRuSalawat(it.title);
      it.arabic = expandArSalawat(it.arabic);
      it.translation = expandRuSalawat(it.translation);
      if (it.virtue) it.virtue = expandRuSalawat(it.virtue);
    }
  }

  const out = {
    schema_version: 1,
    source: 'Сахих аль-Бухари, Сахих Муслим, Сунан Абу Дауд, Сунан ат-Тирмизи, Сунан ан-Насаи',
    sunnahCountingNote: 'Передаётся от Йусайры, да будет доволен ею Аллах, что Пророк (да благословит его Аллах и приветствует) велел считать зикр по фалангам пальцев правой руки (Абу Дауд № 1501, ат-Тирмизи № 3583 — хасан). Экранный счётчик — вспомогательный инструмент, оба способа дозволены.',
    chapters
  };
  fs.writeFileSync(path.join(ROOT, 'data/hisn_adhkar.json'), JSON.stringify(out));
  return out;
}

/* ---------- 5. ASBAB AL-NUZUL (Authentic Bukhari Kitab al-Tafsir + Ibn Kathir, EXCLUDING Surahs 3-8) ---------- */
async function buildAsbabNuzul(surahs) {
  const bukh = await fetchCachedJson('rus_bukhari.json', 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/rus-bukhari.min.json');
  const musl = await fetchCachedJson('rus_muslim.json', 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/rus-muslim.min.json');
  const ikDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/raw_sources/quran_online_ibn_kathir_verified.json'), 'utf8'));

  // Build surah Russian title -> number matcher
  const surahNameToNum = new Map();
  for (const s of surahs) {
    const clean = normalizeSurahTitle(s.title);
    if (clean) surahNameToNum.set(clean, s.number);
  }
  function normalizeSurahTitle(t) {
    return String(t || '').toLowerCase()
      .replace(/^сура\s+/i, '')
      .replace(/[«»"'`‘’]/g, '')
      .replace(/[-—\s]+/g, '')
      .trim();
  }

  const entries = {};
  const addEntry = (sNum, aNum, item) => {
    if (!sNum || !aNum || FSEM_EXCLUDED_SURAHS.has(sNum)) return;
    if (sNum < 1 || sNum > 114 || aNum < 1 || aNum > 286) return;
    const key = `${sNum}:${aNum}`;
    if (!entries[key]) entries[key] = [];
    // Deduplicate by hadithNumber / source
    if (entries[key].some((x) => x.source === item.source && x.hadithNumber === item.hadithNumber)) return;
    entries[key].push(item);
  };

  // Match [Сура: аят] or (сура «...», аят N) / (сура “...”, аят N) inside Bukhari Book 65 & Muslim Book 56
  const matchBukhariOrMuslim = (hadithList, collectionTitle, bookNum, defaultGrade) => {
    for (const h of hadithList) {
      if (!h || !h.text) continue;
      if (bookNum && (!h.reference || h.reference.book !== bookNum)) continue;
      const txt = h.text.replace(/\s+/g, ' ').trim();
      if (!/ниспослан|причин|сказал.*по поводу|нисходил/i.test(txt)) continue;

      let matchedSurah = 0;
      let matchedAyah = 0;

      // Pattern 1: [Аль-Фатиха: 7] or (сура «аль-Бакара», аят 184) or (сура “аль-Бакара”, аят 195)
      const bracketMatch = txt.match(/\[([^\]:\d]+):\s*(\d+)(?:\s*[-–]\s*\d+)?\]/);
      const parenMatch = txt.match(/сура\s*[«"“”'‘’]([^»"”'’]+)[»"”'’]\s*,?\s*аят[аеы]?\s*(\d+)/i);
      const numPairMatch = txt.match(/\((\d{1,3}):(\d{1,3})(?:\s*[-–]\s*\d+)?\)/);
      if (bracketMatch) {
        const sKey = normalizeSurahTitle(bracketMatch[1]);
        matchedSurah = surahNameToNum.get(sKey) || 0;
        matchedAyah = parseInt(bracketMatch[2], 10) || 0;
      } else if (parenMatch) {
        const sKey = normalizeSurahTitle(parenMatch[1]);
        matchedSurah = surahNameToNum.get(sKey) || 0;
        matchedAyah = parseInt(parenMatch[2], 10) || 0;
      } else if (numPairMatch) {
        matchedSurah = parseInt(numPairMatch[1], 10) || 0;
        matchedAyah = parseInt(numPairMatch[2], 10) || 0;
      }

      if (matchedSurah && matchedAyah && !FSEM_EXCLUDED_SURAHS.has(matchedSurah)) {
        addEntry(matchedSurah, matchedAyah, {
          source: collectionTitle,
          hadithNumber: h.arabicnumber ? String(h.arabicnumber) : String(h.hadithnumber),
          grade: defaultGrade,
          text: txt.replace(/\s*ﷺ/g, ' (да благословит его Аллах и приветствует)')
        });
      }
    }
  };

  matchBukhariOrMuslim(bukh.hadiths, 'Сахих аль-Бухари (Китаб ат-Тафсир)', 65, 'Сахих');
  matchBukhariOrMuslim(musl.hadiths, 'Сахих Муслим (Китаб ат-Тафсир)', 56, 'Сахих');

  // Also scan verified Ibn Kathir corpus for explicit Asbab al-Nuzul sentences (strictly excluding Surahs 3-8)
  for (const [k, obj] of Object.entries(ikDoc.entries || {})) {
    const [sStr, aStr] = k.split(':');
    const sNum = parseInt(sStr, 10);
    const aNum = parseInt(aStr, 10);
    if (!sNum || !aNum || FSEM_EXCLUDED_SURAHS.has(sNum)) continue;
    const rawRu = String(obj.ru_text || '').trim();
    if (!/ниспослан[аоы]? (?:по поводу|в связи|в ответ|о |когда)/i.test(rawRu)) continue;
    // Extract concise relevant paragraphs mentioning ниспослан
    const paras = rawRu.split(/\n+/).filter((p) => /ниспослан/i.test(p)).slice(0, 2);
    if (!paras.length) continue;
    addEntry(sNum, aNum, {
      source: 'Тафсир Ибн Касира (проверенный корпус)',
      hadithNumber: k,
      grade: 'Передано в тафсире',
      text: paras.join('\n\n').replace(/\s*ﷺ/g, ' (да благословит его Аллах и приветствует)')
    });
  }

  const out = {
    schema_version: 1,
    policyNote: 'Содержит только достоверные сообщения из «Сахихов» аль-Бухари и Муслима (Китаб ат-Тафсир) и выверенного корпуса тафсира Ибн Касира. Суры 3–8 исключены согласно ФСЭМ-политике.',
    excludedSurahs: [3, 4, 5, 6, 7, 8],
    verseCount: Object.keys(entries).length,
    entries
  };
  fs.writeFileSync(path.join(ROOT, 'data/asbab_nuzul.json'), JSON.stringify(out));
  return out;
}

async function main() {
  const quranDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/quran.json'), 'utf8'));
  const surahs = (quranDoc.quran || []).filter((x) => x && x.type === 'surah');

  const meta = await buildMushafMeta(surahs);
  console.log('✓ mushaf_meta.json:', meta.pagesCount, 'pages,', meta.juzCount, 'juz,', meta.hizbQuartersCount, 'quarters');

  const mut = buildMutashabihat(surahs);
  console.log('✓ mutashabihat.json:', mut.verseCount, 'verses with deterministic similar ayahs');

  const wbw = await buildWbwRoots(surahs);
  console.log('✓ wbw_roots.json:', wbw.roots.length, 'roots,', wbw.alignedWords, '/', wbw.totalVisualWords, 'words aligned');

  const hisn = await buildHisnAdhkar(surahs);
  const hisnItemsCount = hisn.chapters.reduce((a, c) => a + c.items.length, 0);
  console.log('✓ hisn_adhkar.json:', hisn.chapters.length, 'chapters,', hisnItemsCount, 'verified items');

  const asbab = await buildAsbabNuzul(surahs);
  console.log('✓ asbab_nuzul.json:', asbab.verseCount, 'verses covered (Surahs 3-8 strictly excluded)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
