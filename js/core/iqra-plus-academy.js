"use strict";

/* ============================================================
   IQRA-PLUS-ACADEMY.JS — Академия чтения (28 букв, махрадж, таджвид),
   календарь Сунна-постов (Умм аль-Кура), калькулятор Када и солёный PIN-хэш
   ============================================================ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IqraPlusAcademy = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {

  var ARABIC_ALPHABET = [
    { id: 'alif', letter: 'ا', name: 'Алиф', forms: { isolated: 'ا', initial: 'ا', medial: 'ـا', final: 'ـا' }, makhraj: 'Аль-Джауф (полость рта)', soundRu: 'Долгий гласный «а» или носитель хамзы', exampleAr: 'أَبٌ', exampleRu: 'абун' },
    { id: 'ba', letter: 'ب', name: 'Ба', forms: { isolated: 'ب', initial: 'بـ', medial: 'ـبـ', final: 'ـب' }, makhraj: 'Аш-Шафатан (обе губы)', soundRu: 'Звонкий губно-губной «б»', exampleAr: 'بَيْتٌ', exampleRu: 'байтун' },
    { id: 'ta', letter: 'ت', name: 'Та', forms: { isolated: 'ت', initial: 'تـ', medial: 'ـتـ', final: 'ـت' }, makhraj: 'Аль-Лисан (кончик языка и корни верхних резцов)', soundRu: 'Мягкий глухой «т»', exampleAr: 'تَمْرٌ', exampleRu: 'тамрун' },
    { id: 'tha', letter: 'ث', name: 'Са', forms: { isolated: 'ث', initial: 'ثـ', medial: 'ـثـ', final: 'ـث' }, makhraj: 'Межзубный (кончик языка касается краёв верхних резцов)', soundRu: 'Межзубный глухой «с» (как англ. th в think)', exampleAr: 'ثَوْبٌ', exampleRu: 'саубун' },
    { id: 'jim', letter: 'ج', name: 'Джим', forms: { isolated: 'ج', initial: 'جـ', medial: 'ـجـ', final: 'ـج' }, makhraj: 'Средина языка и твёрдое нёбо', soundRu: 'Слитный мягкий «дж»', exampleAr: 'جَبَلٌ', exampleRu: 'джабалюн' },
    { id: 'ha', letter: 'ح', name: 'Ха (чистая)', forms: { isolated: 'ح', initial: 'حـ', medial: 'ـحـ', final: 'ـح' }, makhraj: 'Средина глотки (Васат аль-хальк)', soundRu: 'Глухой чистый глоточный придыхательный «х»', exampleAr: 'حَمْدٌ', exampleRu: 'хамдун' },
    { id: 'kha', letter: 'خ', name: 'Ха (твёрдая)', forms: { isolated: 'خ', initial: 'خـ', medial: 'ـخـ', final: 'ـخ' }, makhraj: 'Верхняя часть глотки (Адна аль-хальк)', soundRu: 'Хрипловатый твёрдый «х»', exampleAr: 'خَيْرٌ', exampleRu: 'хайрун' },
    { id: 'dal', letter: 'د', name: 'Даль', forms: { isolated: 'د', initial: 'د', medial: 'ـد', final: 'ـد' }, makhraj: 'Кончик языка и корни верхних резцов', soundRu: 'Мягкий звонкий «д»', exampleAr: 'دِينٌ', exampleRu: 'динун' },
    { id: 'dhal', letter: 'ذ', name: 'Заль', forms: { isolated: 'ذ', initial: 'ذ', medial: 'ـذ', final: 'ـذ' }, makhraj: 'Межзубный (кончик языка у краёв верхних резцов)', soundRu: 'Межзубный звонкий «з» (как англ. th в this)', exampleAr: 'ذِكْرٌ', exampleRu: 'зикрун' },
    { id: 'ra', letter: 'ر', name: 'Ра', forms: { isolated: 'ر', initial: 'ر', medial: 'ـر', final: 'ـر' }, makhraj: 'Спинка кончика языка и верхние дёсны', soundRu: 'Упругий «р» (твёрдый с фатхой/даммой, мягкий с кясрой)', exampleAr: 'رَحْمَةٌ', exampleRu: 'рахматун' },
    { id: 'zay', letter: 'ز', name: 'Зай', forms: { isolated: 'ز', initial: 'ز', medial: 'ـز', final: 'ـز' }, makhraj: 'Кончик языка у нижних резцов (свистящий)', soundRu: 'Обычный звонкий «з»', exampleAr: 'زَيْتٌ', exampleRu: 'зайтун' },
    { id: 'sin', letter: 'س', name: 'Син', forms: { isolated: 'س', initial: 'سـ', medial: 'ـسـ', final: 'ـس' }, makhraj: 'Кончик языка у нижних резцов (свистящий)', soundRu: 'Мягкий свистящий «с»', exampleAr: 'سَلَامٌ', exampleRu: 'салямун' },
    { id: 'shin', letter: 'ش', name: 'Шин', forms: { isolated: 'ش', initial: 'شـ', medial: 'ـشـ', final: 'ـش' }, makhraj: 'Средина языка и твёрдое нёбо', soundRu: 'Мягкий шипящий «ш» (тафашши)', exampleAr: 'شَمْسٌ', exampleRu: 'шамсун' },
    { id: 'sad', letter: 'ص', name: 'Сад', forms: { isolated: 'ص', initial: 'صـ', medial: 'ـصـ', final: 'ـص' }, makhraj: 'Кончик языка у нижних резцов + подъём задней части языка', soundRu: 'Эмфатический (твёрдый) свистящий «с»', exampleAr: 'صَبْرٌ', exampleRu: 'сабрун' },
    { id: 'dad', letter: 'ض', name: 'Дад', forms: { isolated: 'ض', initial: 'ضـ', medial: 'ـضـ', final: 'ـض' }, makhraj: 'Боковой край языка и верхние коренные зубы', soundRu: 'Эмфатический глубокий «д»', exampleAr: 'ضَحًى', exampleRu: 'духан' },
    { id: 'tta', letter: 'ط', name: 'Та (твёрдая)', forms: { isolated: 'ط', initial: 'طـ', medial: 'ـطـ', final: 'ـط' }, makhraj: 'Кончик языка у верхних резцов + подъём корня языка', soundRu: 'Эмфатический твёрдый «т»', exampleAr: 'طَيِّبٌ', exampleRu: 'таййибун' },
    { id: 'zha', letter: 'ظ', name: 'За (твёрдая)', forms: { isolated: 'ظ', initial: 'ظـ', medial: 'ـظـ', final: 'ـظ' }, makhraj: 'Межзубный + подъём задней части языка', soundRu: 'Эмфатический межзубный «з»', exampleAr: 'ظِلٌّ', exampleRu: 'зиллун' },
    { id: 'ayn', letter: 'ع', name: 'Айн', forms: { isolated: 'ع', initial: 'عـ', medial: 'ـعـ', final: 'ـع' }, makhraj: 'Средина глотки (Васат аль-хальк)', soundRu: 'Звонкое сжатие средины глотки', exampleAr: 'عِلْمٌ', exampleRu: '‘ильмун' },
    { id: 'ghayn', letter: 'غ', name: 'Гайн', forms: { isolated: 'غ', initial: 'غـ', medial: 'ـغـ', final: 'ـغ' }, makhraj: 'Верхняя часть глотки (Адна аль-хальк)', soundRu: 'Звонкий гортанный «г» (как французское r)', exampleAr: 'غَفُورٌ', exampleRu: 'гафурун' },
    { id: 'fa', letter: 'ف', name: 'Фа', forms: { isolated: 'ف', initial: 'فـ', medial: 'ـفـ', final: 'ـف' }, makhraj: 'Нижняя губа и края верхних резцов', soundRu: 'Мягкий губно-зубной «ф»', exampleAr: 'فَجْرٌ', exampleRu: 'фаджрун' },
    { id: 'qaf', letter: 'ق', name: 'Каф (глубокая)', forms: { isolated: 'ق', initial: 'قـ', medial: 'ـقـ', final: 'ـق' }, makhraj: 'Корень языка и мягкое нёбо', soundRu: 'Глубокий твёрдый «к» с отдачей', exampleAr: 'قَلْبٌ', exampleRu: 'кальбун' },
    { id: 'kaf', letter: 'ك', name: 'Кяф', forms: { isolated: 'ك', initial: 'كـ', medial: 'ـكـ', final: 'ـك' }, makhraj: 'Задняя часть языка чуть впереди Каф', soundRu: 'Мягкий лёгкий «к» с придыханием', exampleAr: 'كِتَابٌ', exampleRu: 'китабун' },
    { id: 'lam', letter: 'ل', name: 'Лям', forms: { isolated: 'ل', initial: 'لـ', medial: 'ـلـ', final: 'ـل' }, makhraj: 'Передний край языка и дёсны верхних зубов', soundRu: 'Мягкий «л» (в слове Аллах после фатхи/даммы — твёрдый)', exampleAr: 'لَيْلٌ', exampleRu: 'ляйлюн' },
    { id: 'mim', letter: 'م', name: 'Мим', forms: { isolated: 'م', initial: 'مـ', medial: 'ـمـ', final: 'ـم' }, makhraj: 'Аш-Шафатан (обе губы) + Аль-Хайшум (гунна)', soundRu: 'Губно-носовой «м»', exampleAr: 'مَاءٌ', exampleRu: 'маун' },
    { id: 'nun', letter: 'ن', name: 'Нун', forms: { isolated: 'ن', initial: 'نـ', medial: 'ـنـ', final: 'ـن' }, makhraj: 'Кончик языка у дёсен + Аль-Хайшум (гунна)', soundRu: 'Переднеязычный носовой «н»', exampleAr: 'نُورٌ', exampleRu: 'нурун' },
    { id: 'haa', letter: 'ه', name: 'Ха (глубокая)', forms: { isolated: 'ه', initial: 'هـ', medial: 'ـهـ', final: 'ـه' }, makhraj: 'Нижняя часть глотки (Акса аль-хальк)', soundRu: 'Лёгкий грудной выдох (как англ. h)', exampleAr: 'هُدًى', exampleRu: 'худан' },
    { id: 'waw', letter: 'و', name: 'Вав', forms: { isolated: 'و', initial: 'و', medial: 'ـو', final: 'ـو' }, makhraj: 'Округление обеих губ (без смыкания)', soundRu: 'Губной краткий «у» / «в» (как англ. w)', exampleAr: 'وَقْتٌ', exampleRu: 'вактун' },
    { id: 'ya', letter: 'ي', name: 'Йа', forms: { isolated: 'ي', initial: 'يـ', medial: 'ـيـ', final: 'ـي' }, makhraj: 'Средина языка к твёрдому нёбу', soundRu: 'Звонкий среднеязычный «й»', exampleAr: 'يَوْمٌ', exampleRu: 'йаумун' }
  ];

  var MAKHARIJ_REGIONS = [
    { id: 'jawf', name: 'Аль-Джауф (полость рта и горла)', letters: 'ا و ي (буквы мадда)', desc: 'Свободный выход воздуха для долгих гласных [а:], [у:], [и:] без преграды.' },
    { id: 'halq', name: 'Аль-Хальк (горло)', letters: 'ء ه · ع ح · غ خ', desc: 'Три уровня горла: нижнее (ء ه), среднее (ع ح) и верхнее (غ خ).' },
    { id: 'lisan', name: 'Аль-Лисан (язык)', letters: 'ق ك ج ش ي ض ل ن ر ط د ت ص ز س ظ ذ ث', desc: 'Основной орган речи: 10 частных точек от корня до кончика языка.' },
    { id: 'shafatan', name: 'Аш-Шафатан (губы)', letters: 'ف ب م و', desc: 'Нижняя губа с верхними зубами для ف, смыкание губ для ب и م, округление для و.' },
    { id: 'khayshum', name: 'Аль-Хайшум (носовая полость)', letters: 'Гунна у ن и م', desc: 'Носовой резонанс длительностью 2 хараката при идгаме, ихфе и удвоенных نّ/مّ.' }
  ];

  var HARAKAT_LESSONS = [
    { symbol: 'ـَ', name: 'Фатха', sound: 'Краткий открытый звук «а» (после твёрдых — глубокий «а»)', ex: 'كَتَبَ' },
    { symbol: 'ـِ', name: 'Кясра', sound: 'Краткий звук «и», губы не округляются', ex: 'بِسْمِ' },
    { symbol: 'ـُ', name: 'Дамма', sound: 'Краткий звук «у» с чётким округлением губ', ex: 'قُلْ' },
    { symbol: 'ـْ', name: 'Сукун', sound: 'Согласный без огласовки (остановка звука)', ex: 'مِنْ' },
    { symbol: 'ـّ', name: 'Шадда (Ташдид)', sound: 'Удвоение согласной (первая с сукуном, вторая с огласовкой)', ex: 'رَبِّ' },
    { symbol: 'ـً ـٍ ـٌ', name: 'Танвин', sound: 'Невидимая «н» в конце имени (-ан, -ин, -ун)', ex: 'هُدًى' }
  ];

  var ACADEMY_LESSONS = [
    {
      id: 'alphabet-28',
      title: '1. Алфавит (28 букв) и 4 начертания',
      summary: 'Изучите все 28 букв Корана, их начальную, серединную и конечную формы и базовый махрадж.',
      type: 'alphabet',
      quiz: {
        question: 'Какие 6 букв алфавита никогда не соединяются со следующей буквой слева?',
        options: [
          'ا د ذ ر ز و',
          'ب ت ث ج ح خ',
          'س ش ص ض ط ظ'
        ],
        correctIndex: 0,
        explanation: 'Шесть несоединяемых слева букв: алиф (ا), даль (د), заль (ذ), ра (ر), зай (ز), вав (و).'
      }
    },
    {
      id: 'harakat-basics',
      title: '2. Огласовки (харакаты), сукун и шадда',
      summary: 'Точное чтение кратких гласных, удвоения и танвина без растягивания лишних звуков.',
      type: 'harakat',
      quiz: {
        question: 'Что обозначает знак шадда ( ـّ ) над буквой نّ или مّ?',
        options: [
          'Полный пропуск буквы при чтении',
          'Удвоение буквы (сукун + огласовка) с гунной в 2 хараката',
          'Твёрдое произношение любой гласной'
        ],
        correctIndex: 1,
        explanation: 'Над буквами نّ и مّ шадда всегда сопровождается гунной (носовым звучанием) в 2 хараката.'
      }
    },
    {
      id: 'makharij-5',
      title: '3. Пять главных мест образования (Махаридж)',
      summary: 'Полость рта, три уровня горла, язык, губы и носовая полость (Аль-Хайшум).',
      type: 'makharij',
      quiz: {
        question: 'Откуда выходят чистые горловые буквы ع и ح?',
        options: [
          'Из середины глотки (Васат аль-хальк)',
          'От кончика языка и верхних резцов',
          'Из носовой полости при сомкнутых губах'
        ],
        correctIndex: 0,
        explanation: 'Буквы ع и ح образуются в средней части горла без хрипа.'
      }
    },
    {
      id: 'nun-sakinah',
      title: '4. Правила نْ сакин и танвина (4 положения)',
      summary: 'Изхар (ясное чтение), Идгам (слияние в يَرْمَلُون), Икляб (переход в م пред ب) и Ихфа (скрытие).',
      type: 'tajweed',
      notes: [
        'Изхар (ясный ن): перед 6 горловыми буквами ء ه ع ح غ خ (пример: مِنْ خَوْفٍ).',
        'Идгам (слияние): перед ي ر م ل و ن (в 4 с гунной ي ن م و; перед ل и ر без гунны).',
        'Икляб (переворот): перед буквой ب буква نْ превращается в мягкую скрытую م с гунной (مِنْ بَعْدِ).',
        'Ихфа (скрытие): перед остальными 15 буквами звук نْ мягко скрывается перед местом следующей буквы.'
      ],
      quiz: {
        question: 'Какое правило действует в сочетании «مِنْ بَعْدِ» (نْ перед ب)?',
        options: [
          'Изхар (чёткий звук Н)',
          'Икляб (переход Н в мягкую М с гунной)',
          'Калькаля'
        ],
        correctIndex: 1,
        explanation: 'Единственная буква икляба — ب: после نْ или танвина звук переходит в мягкую губно-носовую М.'
      }
    },
    {
      id: 'qalqalah-madd',
      title: '5. Калькаля (قُطْبُ جَدٍّ) и базовый Мадд',
      summary: 'Чёткая отдача 5 букв при сукуне и длительность тянущихся гласных (2, 4–5 или 6 харакатов).',
      type: 'tajweed',
      notes: [
        'Калькаля: буквы ق ط ب ج د при сукуне (или остановке) дают лёгкую упругую отдачу без гласной.',
        'Табии мадд: естественное удлинение на 2 хараката (ا после фатхи, ي после кясры, و после даммы).',
        'Муттасиль / Мунфасиль: мадд перед хамзой удлиняется на 4–5 харакатов.'
      ],
      quiz: {
        question: 'Какие 5 букв относятся к правилу Калькаля?',
        options: [
          'ق ط ب ج د',
          'ص ض ط ظ غ',
          'ل م ن ر و'
        ],
        correctIndex: 0,
        explanation: 'Буквы Калькали собраны в мнемонике «Кутбу джадд» (قُطْبُ جَدٍّ).'
      }
    }
  ];

  var HIJRI_MONTHS_RU = [
    'мухаррам', 'сафар', 'раби аль-авваль', 'раби ас-сани',
    'джумада аль-уля', 'джумада ас-сания', 'раджаб', 'шаабан',
    'рамадан', 'шавваль', 'зуль-када', 'зуль-хиджа'
  ];

  var WEEKDAYS_RU = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

  function _getHijriParts(dt) {
    try {
      var fmt = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric'
      });
      var parts = fmt.formatToParts(dt);
      var day = 1, month = 1, year = 1447;
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].type === 'day') day = parseInt(parts[i].value, 10) || 1;
        else if (parts[i].type === 'month') month = parseInt(parts[i].value, 10) || 1;
        else if (parts[i].type === 'year') year = parseInt(parts[i].value, 10) || 1447;
      }
      return { day: day, month: month, year: year, monthName: HIJRI_MONTHS_RU[month - 1] || '' };
    } catch (e) {
      return null;
    }
  }

  function _pad2(n) { return n < 10 ? ('0' + n) : String(n); }

  function computeSunnahFastsForMonth(year, monthIndex) {
    var y = Number(year);
    var m = Number(monthIndex);
    if (!isFinite(y) || y < 2000 || y > 2100) y = new Date().getFullYear();
    if (!isFinite(m) || m < 0 || m > 11) m = new Date().getMonth();
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var items = [];
    for (var d = 1; d <= daysInMonth; d++) {
      var dt = new Date(y, m, d, 12, 0, 0);
      var wd = dt.getDay();
      var hijri = _getHijriParts(dt);
      var hD = hijri ? hijri.day : 0;
      var hM = hijri ? hijri.month : 0;

      var forbidden = false;
      var reasons = [];
      if (hM === 10 && hD === 1) {
        forbidden = true;
        reasons.push('Ид аль-Фитр (пост запрещён)');
      } else if (hM === 12 && hD >= 10 && hD <= 13) {
        forbidden = true;
        reasons.push(hD === 10 ? 'Ид аль-Адха (пост запрещён)' : 'Дни ат-Ташрик (пост запрещён)');
      }

      if (!forbidden && hM !== 9) {
        if (hM === 1 && hD === 9) reasons.push('День Тасуа (9 мухаррама)');
        if (hM === 1 && hD === 10) reasons.push('День Ашура (10 мухаррама)');
        if (hM === 12 && hD === 9) reasons.push('День Арафа (9 зуль-хиджа)');
        if (hM === 12 && hD >= 1 && hD <= 8) reasons.push('Первые дни Зуль-хиджа');
        if (hM === 10 && hD >= 2) reasons.push('Шавваль (из 6 дней Сунны)');
        if (hD === 13 || hD === 14 || hD === 15) reasons.push('Айям аль-Бид (' + hD + '-е число хиджры)');
        if (wd === 1) reasons.push('Понедельник (Сунна)');
        if (wd === 4) reasons.push('Четверг (Сунна)');
      } else if (!forbidden && hM === 9) {
        reasons.push('Рамадан (обязательный пост)');
      }

      if (forbidden || reasons.length) {
        items.push({
          dateKey: y + '-' + _pad2(m + 1) + '-' + _pad2(d),
          day: d,
          weekday: WEEKDAYS_RU[wd] || '',
          hijriLabel: hijri ? (hijri.day + ' ' + hijri.monthName) : '',
          forbidden: forbidden,
          obligatory: hM === 9,
          reasons: reasons
        });
      }
    }
    return {
      year: y,
      monthIndex: m,
      days: items
    };
  }

  function computeQadaPlan(qadaTracker, fastsPerWeek) {
    var qt = (qadaTracker && typeof qadaTracker === 'object') ? qadaTracker : {};
    var owed = Math.max(0, Math.min(5000, Math.floor(Number(qt.fastsOwed) || 0)));
    var done = Math.max(0, Math.min(5000, Math.floor(Number(qt.fastsDone) || 0)));
    var remaining = Math.max(0, owed - done);
    var perWeek = Math.max(1, Math.min(7, Math.floor(Number(fastsPerWeek) || 2)));
    var pct = owed > 0 ? Math.min(100, Math.round((Math.min(done, owed) / owed) * 100)) : (done > 0 ? 100 : 0);
    var weeksNeeded = remaining > 0 ? Math.ceil(remaining / perWeek) : 0;
    return {
      fastsOwed: owed,
      fastsDone: done,
      remaining: remaining,
      progressPct: pct,
      fastsPerWeek: perWeek,
      estimatedWeeks: weeksNeeded
    };
  }

  function isValidPinFormat(pin) {
    return typeof pin === 'string' && /^\d{4,8}$/.test(pin);
  }

  function _toHex(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i++) {
      out += bytes[i].toString(16).padStart(2, '0');
    }
    return out;
  }

  function _getSubtle() {
    var c = (typeof globalThis !== 'undefined' && globalThis.crypto) || (typeof window !== 'undefined' && window.crypto) || null;
    return (c && c.subtle && typeof c.getRandomValues === 'function') ? c : null;
  }

  async function hashPin(pin) {
    if (!isValidPinFormat(pin)) throw new Error('pin_format');
    var c = _getSubtle();
    if (!c) throw new Error('crypto_unavailable');
    var saltBytes = new Uint8Array(16);
    c.getRandomValues(saltBytes);
    var saltHex = _toHex(saltBytes);
    var encoded = new TextEncoder().encode(saltHex + ':' + pin);
    var digest = await c.subtle.digest('SHA-256', encoded);
    var hashHex = _toHex(new Uint8Array(digest));
    return 'v1:' + saltHex + ':' + hashHex;
  }

  async function verifyPin(pin, storedHash) {
    if (!isValidPinFormat(pin) || typeof storedHash !== 'string') return false;
    var parts = storedHash.split(':');
    if (parts.length !== 3 || parts[0] !== 'v1') return false;
    var saltHex = parts[1];
    var expected = parts[2];
    if (!/^[a-f0-9]{16,64}$/.test(saltHex) || !/^[a-f0-9]{64}$/.test(expected)) return false;
    var c = _getSubtle();
    if (!c) return false;
    var encoded = new TextEncoder().encode(saltHex + ':' + pin);
    var digest = await c.subtle.digest('SHA-256', encoded);
    var actual = _toHex(new Uint8Array(digest));
    if (actual.length !== expected.length) return false;
    var diff = 0;
    for (var i = 0; i < actual.length; i++) {
      diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
    }
    return diff === 0;
  }

  return {
    ARABIC_ALPHABET: ARABIC_ALPHABET,
    MAKHARIJ_REGIONS: MAKHARIJ_REGIONS,
    HARAKAT_LESSONS: HARAKAT_LESSONS,
    ACADEMY_LESSONS: ACADEMY_LESSONS,
    computeSunnahFastsForMonth: computeSunnahFastsForMonth,
    computeQadaPlan: computeQadaPlan,
    isValidPinFormat: isValidPinFormat,
    hashPin: hashPin,
    verifyPin: verifyPin
  };
});
