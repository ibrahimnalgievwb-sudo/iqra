import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const OUT_FILE = path.join(process.cwd(), 'data', 'hadiths_extra.json');
const RU_URL = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/rus-bukhari.json';
const AR_URL = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/ara-bukhari.json';

// Verified Sahih al-Bukhari numbers checked verbatim against rus-bukhari.json.
const SELECTED = [
  { num: 1, title: 'О делах и намерениях', tags: ['намерение', 'ихлас', 'основы'] },
  { num: 10, title: 'Настоящий мусульманин — мир для людей', tags: ['нрав', 'отношения', 'мир'] },
  { num: 13, title: 'Желать брату того же, что и себе', tags: ['братство', 'вера', 'нрав'] },
  { num: 16, title: 'Три качества, приносящие сладость веры', tags: ['вера', 'любовь', 'сердце'] },
  { num: 33, title: 'Три признака лицемерия: честность и верность слову', tags: ['честность', 'обещание', 'доверие'] },
  { num: 52, title: 'Дозволенное, запретное и забота о сердце', tags: ['сердце', 'богобоязненность', 'основы'] },
  { num: 71, title: 'Понимание религии — признак блага', tags: ['знание', 'мудрость'] },
  { num: 527, title: 'Самые любимые дела перед Аллахом', tags: ['молитва', 'родители', 'основы'] },
  { num: 1283, title: 'Терпение при первом ударе беды', tags: ['терпение', 'утрата', 'испытание'] },
  { num: 2442, title: 'Братство, помощь и скрытие недостатков', tags: ['братство', 'помощь', 'милосердие'] },
  { num: 3559, title: 'Лучшие из вас — лучшие нравом', tags: ['нрав', 'характер'] },
  { num: 5027, title: 'Лучший из вас — изучающий Коран и обучающий ему', tags: ['коран', 'знание', 'основы'] },
  { num: 5641, title: 'Терпение в испытаниях очищает от грехов', tags: ['терпение', 'болезнь', 'испытание'] },
  { num: 5971, title: 'Кто наиболее достоин доброго отношения (родители)', tags: ['родители', 'семья', 'нрав'] },
  { num: 6011, title: 'Верующие в своём милосердии — как единое тело', tags: ['милосердие', 'братство', 'нрав'] },
  { num: 6013, title: 'Не будет помилован тот, кто не проявляет милосердия', tags: ['милосердие', 'нрав'] },
  { num: 6114, title: 'Сильный — тот, кто сдерживает себя в гневе', tags: ['гнев', 'терпение', 'нрав'] },
  { num: 6116, title: 'Совет Пророка ﷺ: «Не гневайся»', tags: ['гнев', 'терпение', 'нрав'] },
  { num: 6406, title: 'Два слова, лёгкие на языке и тяжёлые на Весах', tags: ['зикр', 'награда', 'спокойствие'] },
  { num: 6412, title: 'Две милости, которые многие теряют: здоровье и свободное время', tags: ['время', 'здоровье', 'благодарность'] },
];

async function main() {
  const [ruRes, arRes] = await Promise.all([fetch(RU_URL), fetch(AR_URL)]);
  if (!ruRes.ok) throw new Error(`HTTP ${ruRes.status} for ${RU_URL}`);
  if (!arRes.ok) throw new Error(`HTTP ${arRes.status} for ${AR_URL}`);
  const [ruDoc, arDoc] = await Promise.all([ruRes.json(), arRes.json()]);

  const ruMap = new Map();
  for (const h of ruDoc.hadiths || []) ruMap.set(Number(h.hadithnumber), h);
  const arMap = new Map();
  for (const h of arDoc.hadiths || []) arMap.set(Number(h.hadithnumber), h);

  const hadiths = [];
  for (const item of SELECTED) {
    const ruEntry = ruMap.get(item.num);
    const arEntry = arMap.get(item.num);
    const ruText = String(ruEntry?.text || '').replace(/\\n/g, '\n').trim();
    const arText = String(arEntry?.text || '').trim();
    if (!ruText || ruText.length < 20) {
      throw new Error(`Missing RU text for Sahih al-Bukhari #${item.num}`);
    }
    hadiths.push({
      id: `hb_${item.num}`,
      title: item.title,
      arabic: arText,
      translation: ruText,
      source: `Сахих аль-Бухари (№ ${ruEntry.hadithnumber}). Степень достоверности: сахих.`,
      collection: 'Сахих аль-Бухари',
      hadith_number: ruEntry.hadithnumber,
      arabic_number: ruEntry.arabicnumber || item.num,
      grade: 'сахих',
      source_url: `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/rus-bukhari/${item.num}.json`,
      arabic_source_url: `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/ara-bukhari/${item.num}.json`,
      tags: item.tags,
      extra: true,
      fsem_status: 'canonical_sahih_bukhari',
    });
  }

  const body = JSON.stringify(hadiths);
  const sha256 = crypto.createHash('sha256').update(body, 'utf8').digest('hex');

  const out = {
    schema_version: 1,
    collection: 'Сахих аль-Бухари (избранное дополнение)',
    source_note: 'Дословный текст из открытого архива fawazahmed0/hadith-api (rus-bukhari и ara-bukhari) без правки, сокращения или генерации ИИ.',
    grade_note: 'Все хадисы приведены из сборника «Сахих» имама аль-Бухари (степень достоверности: сахих).',
    count: hadiths.length,
    hadiths_sha256: sha256,
    hadiths,
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(out, null, 2), 'utf8');
  console.log(`OK: saved ${OUT_FILE} (${hadiths.length} hadiths, sha256=${sha256.slice(0, 12)})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
