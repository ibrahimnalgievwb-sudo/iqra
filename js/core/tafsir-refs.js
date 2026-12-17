"use strict";

/* ============================================================
   TAFSIR-REFS.JS — Детерминированный парсер и индекс ссылок на суры/аяты (RU + AR)
   ТЗ-5 · Шаги N1–N2 (Закон № 0: исходный текст священных источников не изменяется)
   ============================================================ */

(function (global) {
  var AYAH_COUNTS = [
    0,
    7, 286, 200, 176, 120, 165, 206, 75, 129, 109,
    123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
    112, 78, 118, 64, 77, 227, 93, 88, 69, 60,
    34, 30, 73, 54, 45, 83, 182, 88, 75, 85,
    54, 53, 89, 59, 37, 35, 38, 29, 18, 45,
    60, 49, 62, 55, 78, 96, 29, 22, 24, 13,
    14, 11, 11, 18, 12, 12, 30, 52, 52, 44,
    28, 28, 20, 56, 40, 31, 50, 40, 46, 42,
    29, 19, 36, 25, 22, 17, 19, 26, 30, 20,
    15, 21, 11, 8, 8, 19, 5, 8, 8, 11,
    11, 8, 3, 9, 5, 4, 7, 3, 6, 3,
    5, 4, 5, 6
  ];

  var RU_SURAH_TITLES = [
    '',
    'Аль-Фатиха', 'Аль-Бакара', 'Аль Имран', 'Ан-Ниса', 'Аль-Маида',
    'Аль-Анам', 'Аль-Араф', 'Аль-Анфаль', 'Ат-Тауба', 'Юнус',
    'Худ', 'Юсуф', 'Ар-Рад', 'Ибрахим', 'Аль-Хиджр',
    'Ан-Нахль', 'Аль-Исра', 'Аль-Кахф', 'Марьям', 'Та Ха',
    'Аль-Анбия', 'Аль-Хаджж', 'Аль-Муминун', 'Ан-Нур', 'Аль-Фуркан',
    'Аш-Шуара', 'Ан-Намль', 'Аль-Касас', 'Аль-Анкабут', 'Ар-Рум',
    'Лукман', 'Ас-Саджда', 'Аль-Ахзаб', 'Саба', 'Фатыр',
    'Йа Син', 'Ас-Саффат', 'Сад', 'Аз-Зумар', 'Гафир',
    'Фуссылят', 'Аш-Шура', 'Аз-Зухруф', 'Ад-Духан', 'Аль-Джасия',
    'Аль-Ахкаф', 'Мухаммад', 'Аль-Фатх', 'Аль-Худжурат', 'Каф',
    'Аз-Зарият', 'Ат-Тур', 'Ан-Наджм', 'Аль-Камар', 'Ар-Рахман',
    'Аль-Вакиа', 'Аль-Хадид', 'Аль-Муджадаля', 'Аль-Хашр', 'Аль-Мумтахана',
    'Ас-Сафф', 'Аль-Джумуа', 'Аль-Мунафикун', 'Ат-Тагабун', 'Ат-Талак',
    'Ат-Тахрим', 'Аль-Мульк', 'Аль-Калям', 'Аль-Хакка', 'Аль-Мааридж',
    'Нух', 'Аль-Джинн', 'Аль-Муззаммиль', 'Аль-Муддассир', 'Аль-Кыяма',
    'Аль-Инсан', 'Аль-Мурсалят', 'Ан-Наба', 'Ан-Назиат', 'Абаса',
    'Ат-Таквир', 'Аль-Инфитар', 'Аль-Мутаффифин', 'Аль-Иншикак', 'Аль-Бурудж',
    'Ат-Тарик', 'Аль-Аля', 'Аль-Гашия', 'Аль-Фаджр', 'Аль-Балад',
    'Аш-Шамс', 'Аль-Ляйль', 'Ад-Духа', 'Аш-Шарх', 'Ат-Тин',
    'Аль-Аляк', 'Аль-Кадр', 'Аль-Баййина', 'Аз-Зальзаля', 'Аль-Адият',
    'Аль-Кариа', 'Ат-Такасур', 'Аль-Аср', 'Аль-Хумаза', 'Аль-Филь',
    'Курайш', 'Аль-Маун', 'Аль-Каусар', 'Аль-Кафирун', 'Ан-Наср',
    'Аль-Масад', 'Аль-Ихлас', 'Аль-Фаляк', 'Ан-Нас'
  ];

  var RU_SURAH_NAME_MAP = {
    'фатиха': 1, 'открывающая': 1, 'открывающая книгу': 1,
    'бакара': 2, 'бакары': 2, 'бакаре': 2, 'корова': 2, 'коровы': 2, 'корове': 2,
    'аль имран': 3, 'али имран': 3, 'имран': 3, 'семейство имрана': 3,
    'ниса': 4, 'женщины': 4, 'женщин': 4,
    'маида': 5, 'трапеза': 5, 'трапезы': 5,
    'анам': 6, 'ан‘ам': 6, 'скот': 6,
    'араф': 7, 'а‘раф': 7, 'преграды': 7, 'ограды': 7,
    'анфаль': 8, 'добыча': 8, 'трофеи': 8,
    'тауба': 9, 'покаяние': 9, 'бараа': 9, 'отречение': 9, 'освобождение от договоров': 9,
    'юнус': 10, 'йунус': 10, 'юунус': 10, 'худ': 11, 'юсуф': 12,
    'рад': 13, 'ра‘д': 13, 'гром': 13,
    'ибрахим': 14, 'ибрагим': 14,
    'хиджр': 15,
    'нахль': 16, 'пчелы': 16, 'пчёлы': 16,
    'исра': 17, 'ночной перенос': 17, 'перенос ночью': 17, 'перенесен ночью': 17, 'перенесён ночью': 17, 'сыны исраила': 17, 'бани исраил': 17,
    'кахф': 18, 'пещера': 18,
    'марьям': 19,
    'та ха': 20, 'таха': 20, 'та-ха': 20,
    'анбия': 21, 'пророки': 21,
    'хаджж': 22, 'хадж': 22, 'паломничество': 22,
    'муминун': 23, 'му’минун': 23, 'верующие': 23,
    'нур': 24, 'свет': 24,
    'фуркан': 25, 'различение': 25,
    'шуара': 26, 'поэты': 26,
    'намль': 27, 'муравьи': 27,
    'касас': 28, 'рассказ': 28, 'рассказы': 28, 'повествование': 28,
    'анкабут': 29, 'паук': 29,
    'рум': 30, 'римляне': 30, 'румы': 30,
    'лукман': 31,
    'саджда': 32, 'земной поклон': 32, 'поклон': 32,
    'ахзаб': 33, 'сонмы': 33, 'союзники': 33,
    'саба': 34, 'саба’': 34,
    'фатыр': 35, 'творец': 35, 'ангелы': 35,
    'йа син': 36, 'йа-син': 36, 'ясин': 36, 'я-син': 36,
    'саффат': 37, 'выстроившиеся в ряды': 37, 'стоящие в ряд': 37,
    'сад': 38,
    'зумар': 39, 'толпы': 39,
    'гафир': 40, 'прощающий': 40, 'верующий': 40, 'мумин': 40,
    'фуссылят': 41, 'разъяснены': 41,
    'шура': 42, 'совет': 42,
    'зухруф': 43, 'украшения': 43,
    'духан': 44, 'дым': 44,
    'джасия': 45, 'коленопреклоненная': 45, 'коленопреклонённая': 45, 'коленопреклоненные': 45,
    'ахкаф': 46, 'пески': 46, 'барханы': 46,
    'мухаммад': 47,
    'фатх': 48, 'победа': 48,
    'худжурат': 49, 'комнаты': 49,
    'каф': 50,
    'зарият': 51, 'рассеивающие': 51,
    'тур': 52, 'гора': 52,
    'наджм': 53, 'звезда': 53,
    'камар': 54, 'луна': 54, 'месяц': 54,
    'рахман': 55, 'милостивый': 55,
    'вакиа': 56, 'ваки‘а': 56, 'событие': 56, 'падающее': 56,
    'хадид': 57, 'железо': 57,
    'муджадаля': 58, 'муджадила': 58, 'препирательство': 58, 'препирающаяся': 58,
    'хашр': 59, 'сбор': 59, 'изгнание': 59,
    'мумтахана': 60, 'испытуемая': 60,
    'сафф': 61, 'ряды': 61,
    'джумуа': 62, 'джуму‘а': 62, 'джума': 62, 'собрание': 62, 'пятница': 62,
    'мунафикун': 63, 'лицемеры': 63,
    'тагабун': 64, 'взаимный обман': 64, 'раскрытие самообмана': 64,
    'талак': 65, 'развод': 65,
    'тахрим': 66, 'запрещение': 66,
    'мульк': 67, 'власть': 67,
    'калям': 68, 'письменная трость': 68, 'перо': 68,
    'хакка': 69, 'неизбежное': 69,
    'мааридж': 70, 'ступени': 70,
    'нух': 71,
    'джинн': 72, 'джинны': 72,
    'муззаммиль': 73, 'закутавшийся': 73,
    'муддассир': 74, 'завернувшийся': 74,
    'кыяма': 75, 'кияма': 75, 'воскресение': 75,
    'инсан': 76, 'человек': 76, 'дахр': 76,
    'мурсалят': 77, 'посылаемые': 77,
    'наба': 78, 'весть': 78,
    'назиат': 79, 'нази‘ат': 79, 'вырывающие': 79, 'исторгающие': 79,
    'абаса': 80, 'нахмурился': 80,
    'таквир': 81, 'скручивание': 81,
    'инфитар': 82, 'раскалывание': 82, 'расщепление': 82,
    'мутаффифин': 83, 'обвешивающие': 83,
    'иншикак': 84, 'разверзание': 84,
    'бурудж': 85, 'созвездия': 85,
    'тарик': 86, 'ночной путник': 86, 'утренняя звезда': 86,
    'аля': 87, 'а‘ля': 87, 'высочайший': 87, 'всевышний': 87,
    'гашия': 88, 'покрывающее': 88,
    'фаджр': 89, 'заря': 89,
    'балад': 90, 'город': 90,
    'шамс': 91, 'солнце': 91,
    'ляйль': 92, 'ночь': 92,
    'духа': 93, 'утро': 93,
    'шарх': 94, 'инширах': 94, 'раскрытие': 94,
    'тин': 95, 'смоковница': 95,
    'аляк': 96, 'а‘ляк': 96, 'сгусток': 96,
    'кадр': 97, 'предопределение': 97,
    'баййина': 98, 'ясное знамение': 98,
    'зальзаля': 99, 'зильзаль': 99, 'землетрясение': 99,
    'адият': 100, 'скачущие': 100,
    'кариа': 101, 'великое бедствие': 101, 'поражающее': 101,
    'такасур': 102, 'страсть к приумножению': 102,
    'аср': 103, 'предвечернее время': 103, 'время': 103,
    'хумаза': 104, 'хулитель': 104,
    'филь': 105, 'слон': 105,
    'курайш': 106, 'курайшиты': 106,
    'маун': 107, 'ма‘ун': 107, 'мелочь': 107, 'подаяние': 107,
    'каусар': 108, 'обильный': 108,
    'кафирун': 109, 'неверующие': 109,
    'наср': 110, 'помощь': 110,
    'масад': 111, 'пальмовые волокна': 111, 'таббат': 111, 'ляхаб': 111,
    'ихлас': 112, 'очищение веры': 112, 'очищение': 112, 'искренность': 112,
    'фаляк': 113, 'рассвет': 113,
    'нас': 114, 'люди': 114
  };

  var AR_CANONICAL_NAMES = [
    '',
    'الفاتحة', 'البقرة', 'آل عمران', 'النساء', 'المائدة',
    'الأنعام', 'الأعراف', 'الأنفال', 'التوبة', 'يونس',
    'هود', 'يوسف', 'الرعد', 'إبراهيم', 'الحجر',
    'النحل', 'الإسراء', 'الكهف', 'مريم', 'طه',
    'الأنبياء', 'الحج', 'المؤمنون', 'النور', 'الفرقان',
    'الشعراء', 'النمل', 'القصص', 'العنكبوت', 'الروم',
    'لقمان', 'السجدة', 'الأحزاب', 'سبأ', 'فاطر',
    'يس', 'الصافات', 'ص', 'الزمر', 'غافر',
    'فصلت', 'الشورى', 'الزخرف', 'الدخان', 'الجاثية',
    'الأحقاف', 'محمد', 'الفتح', 'الحجرات', 'ق',
    'الذاريات', 'الطور', 'النجم', 'القمر', 'الرحمن',
    'الواقعة', 'الحديد', 'المجادلة', 'الحشر', 'الممتحنة',
    'الصف', 'الجمعة', 'المنافقون', 'التغابن', 'الطلاق',
    'التحريم', 'الملك', 'القلم', 'الحاقة', 'المعارج',
    'نوح', 'الجن', 'المزمل', 'المدثر', 'القيامة',
    'الإنسان', 'المرسلات', 'النبأ', 'النازعات', 'عبس',
    'التكوير', 'الانفطار', 'المطففين', 'الانشقاق', 'البروج',
    'الطارق', 'الأعلى', 'الغاشية', 'الفجر', 'البلد',
    'الشمس', 'الليل', 'الضحى', 'الشرح', 'التين',
    'العلق', 'القدر', 'البينة', 'الزلزلة', 'العاديات',
    'القارعة', 'التكاثر', 'العصر', 'الهمزة', 'الفيل',
    'قريش', 'الماعون', 'الكوثر', 'الكافرون', 'النصر',
    'المسد', 'الإخلاص', 'الفلق', 'الناس'
  ];

  var AR_EXTRA_ALIASES = {
    'بني اسرائيل': 17,
    'حم السجدة': 41,
    'المؤمن': 40,
    'الشرح': 94,
    'الم نشرح': 94,
    'انشراح': 94,
    'الدهر': 76,
    'تبت': 111,
    'اللهب': 111,
    'براءة': 9,
    'تبارك': 67,
    'عم': 78,
    'اقرأ': 96
  };

  function _normArKey(str) {
    if (!str) return '';
    return String(str)
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/^\s*سوره\s+/, '')
      .replace(/^\s*و\s*(?=ال)/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  var _AR_MAP = null;
  function _getArMap() {
    if (_AR_MAP) return _AR_MAP;
    var map = Object.create(null);
    for (var s = 1; s <= 114; s++) {
      var k = _normArKey(AR_CANONICAL_NAMES[s]);
      if (k) {
        map[k] = s;
        if (k.indexOf('ال') === 0 && k.length > 3) {
          map[k.slice(2)] = s;
        }
      }
    }
    var extras = Object.keys(AR_EXTRA_ALIASES);
    for (var i = 0; i < extras.length; i++) {
      var ek = _normArKey(extras[i]);
      if (ek) map[ek] = AR_EXTRA_ALIASES[extras[i]];
    }
    _AR_MAP = map;
    return map;
  }

  function _normRuKey(name) {
    if (!name) return '';
    var s = String(name).toLowerCase()
      .replace(/[«»"“”„']/g, '')
      .replace(/[‘’`]/g, '')
      .replace(/[!.,:;?]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    s = s.replace(/^(?:аль-|ан-|ат-|ас-|аш-|ар-|аз-|ад-|аль\s+|алю\s+)/i, '');
    return s.trim();
  }

  function resolveRuSurah(name) {
    if (!name) return null;
    var clean = _normRuKey(name);
    if (!clean) return null;
    if (RU_SURAH_NAME_MAP[clean]) return RU_SURAH_NAME_MAP[clean];
    // Try stem normalization for common Russian genitive/prepositional endings (-ы -> -а, -е -> -а, -ах -> -)
    if (clean.length > 4 && /[ыеи]$/.test(clean)) {
      var stemA = clean.slice(0, -1) + 'а';
      if (RU_SURAH_NAME_MAP[stemA]) return RU_SURAH_NAME_MAP[stemA];
      var stemBare = clean.slice(0, -1);
      if (RU_SURAH_NAME_MAP[stemBare]) return RU_SURAH_NAME_MAP[stemBare];
    }
    if (clean.length > 5 && /(?:ой|ом|ем|ую)$/.test(clean)) {
      var stem2 = clean.slice(0, -2) + 'а';
      if (RU_SURAH_NAME_MAP[stem2]) return RU_SURAH_NAME_MAP[stem2];
    }
    return null;
  }

  function resolveArSurah(name) {
    var map = _getArMap();
    var k = _normArKey(name);
    if (!k) return null;
    return map[k] || null;
  }

  function normalizeArabicDigits(str) {
    if (!str) return '';
    return String(str).replace(/[٠-٩]/g, function (ch) {
      return String(ch.charCodeAt(0) - 0x0660);
    });
  }

  function isValidAyah(surah, ayah) {
    var s = parseInt(surah, 10);
    var a = parseInt(ayah, 10);
    if (!s || s < 1 || s > 114) return false;
    var maxA = AYAH_COUNTS[s] || 0;
    return a >= 1 && a <= maxA;
  }

  function clampRefRange(surah, ayahFrom, ayahTo) {
    var s = parseInt(surah, 10);
    if (!s || s < 1 || s > 114) return null;
    var maxA = AYAH_COUNTS[s] || 1;
    var from = parseInt(ayahFrom, 10) || 1;
    if (from < 1 || from > maxA) return null;
    var to = ayahTo ? parseInt(ayahTo, 10) : from;
    if (!to || to < from) to = from;
    if (to > maxA) to = maxA;
    return { surah: s, ayah_from: from, ayah_to: to };
  }

  function computeSourceHash(text) {
    var s = String(text || '');
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0') + '_' + s.length;
  }

  function _addCandidate(list, cand) {
    if (!cand || cand.start < 0 || cand.end <= cand.start) return;
    if (!cand.surah || cand.surah < 1 || cand.surah > 114) return;
    var maxA = AYAH_COUNTS[cand.surah];
    if (!cand.ayah_from || cand.ayah_from < 1 || cand.ayah_from > maxA) return;
    if (!cand.ayah_to || cand.ayah_to < cand.ayah_from) cand.ayah_to = cand.ayah_from;
    if (cand.ayah_to > maxA) return;
    list.push(cand);
  }

  function _resolveOverlaps(candidates) {
    // Prefer earlier start, then longer match (more explicit / range beats sub-match), then higher specificity
    var sorted = candidates.slice().sort(function (a, b) {
      if (a.start !== b.start) return a.start - b.start;
      var lenDiff = (b.end - b.start) - (a.end - a.start);
      if (lenDiff !== 0) return lenDiff;
      return (b.priority || 0) - (a.priority || 0);
    });
    var accepted = [];
    for (var i = 0; i < sorted.length; i++) {
      var cur = sorted[i];
      var collides = false;
      for (var j = accepted.length - 1; j >= 0; j--) {
        var prev = accepted[j];
        if (cur.start < prev.end && cur.end > prev.start) {
          // Replace previous ONLY if cur covers a strictly larger enclosing span AND starts earlier or same
          collides = true;
          break;
        }
      }
      if (!collides) accepted.push(cur);
    }
    return accepted;
  }

  function _isForbiddenRuContext(text, start, end) {
    var before = text.slice(Math.max(0, start - 16), start);
    var after = text.slice(end, Math.min(text.length, end + 14));
    if (/(?:№|том|т\.|стр\.|с\.|хадис|глав[аеы]|ч\.)\s*$/i.test(before)) return true;
    if (/^\s*(?:г\.|г\.х\.|век|лет|мин|сек|км|м\b)/i.test(after)) return true;
    // Avoid matching middle of time/ratio like 12:34:56 or 1/2:3
    if (start > 0 && /[:/\d]/.test(text.charAt(start - 1))) return true;
    if (end < text.length && /[:/\d]/.test(text.charAt(end))) return true;
    return false;
  }

  function parseRuRefs(text) {
    var src = String(text || '');
    if (!src) return [];
    var candidates = [];

    // 1. Сура «Имя», N[-M] аят / аят N[-M]
    var reNamedComma = /(?:сур[аеыу]\s*[«"“]([^»"”\n]{1,42})[»"”],?\s*(?:(?:аяты?|аятах|аяте)\s*)?(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?(?:\s*(?:аят(?:а|е|ы|ов|ах)?))?)/gi;
    var m;
    while ((m = reNamedComma.exec(src)) !== null) {
      if (/^:\d/.test(src.slice(m.index + m[0].length))) continue;
      var s1 = resolveRuSurah(m[1]);
      var a1 = parseInt(m[2], 10);
      var b1 = m[3] ? parseInt(m[3], 10) : a1;
      if (s1 && a1) {
        _addCandidate(candidates, {
          start: m.index,
          end: m.index + m[0].length,
          type: b1 > a1 ? 'range' : 'ayah',
          surah: s1,
          ayah_from: a1,
          ayah_to: b1,
          raw: m[0],
          priority: 10
        });
      }
    }

    // 2. N[-M]-й аят суры «Имя» [(N)] (игнорируем количественные числительные вроде «Последние 2 аята суры...»)
    var reAyahOfSurah = /(?:(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?(?:\s*[-–—]?\s*(?:м|ом|ем|му|ого|го|й|я|е|х|ех))?\s+(?:аяте|аятах|аят|аята|аяты|аятом)\s+сур[аеыу]\s*[«"“]([^»"”\n]{1,42})[»"”](?:\s*\((\d{1,3})\))?)/gi;
    while ((m = reAyahOfSurah.exec(src)) !== null) {
      var pre2 = src.slice(Math.max(0, m.index - 24), m.index);
      var head2 = m[0].slice(0, m[0].search(/\s+(?:аяте|аятах|аят|аята|аяты|аятом)\b/i));
      var hasOrd = /(?:м|ом|ем|му|ого|го|й|я|е|х|ех)$/i.test(head2.trim());
      if (!hasOrd && /(?:последн(?:ий|яя|ее|ие|их|им|ую)|перв(?:ый|ая|ое|ые|ых|ым|ую)|эт(?:от|а|о|и|их)|следующ(?:ий|ая|ее|ие|их)|все|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять)\s+$/i.test(pre2)) {
        continue;
      }
      var a2 = parseInt(m[1], 10);
      var b2 = m[2] ? parseInt(m[2], 10) : a2;
      var s2 = m[4] ? parseInt(m[4], 10) : resolveRuSurah(m[3]);
      if (s2 && a2) {
        _addCandidate(candidates, {
          start: m.index,
          end: m.index + m[0].length,
          type: b2 > a2 ? 'range' : 'ayah',
          surah: s2,
          ayah_from: a2,
          ayah_to: b2,
          raw: m[0],
          priority: 10
        });
      }
    }

    // 3. (сура N, аят M[-K]) или (сура N «Имя», аят M[-K])
    var reNumSurahAyah = /(?:сур[аеыу]\s+(\d{1,3})(?:\s*\(?\s*[«"“][^»"”\n]{1,42}[»"”]\s*\)?)?\s*,?\s+(?:аятах?|аяте|аята|аяты?)\s+(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?)/gi;
    while ((m = reNumSurahAyah.exec(src)) !== null) {
      var s3 = parseInt(m[1], 10);
      var a3 = parseInt(m[2], 10);
      var b3 = m[3] ? parseInt(m[3], 10) : a3;
      _addCandidate(candidates, {
        start: m.index,
        end: m.index + m[0].length,
        type: b3 > a3 ? 'range' : 'ayah',
        surah: s3,
        ayah_from: a3,
        ayah_to: b3,
        raw: m[0],
        priority: 9
      });
    }

    // 4. Standalone Сура «Имя» [(N)] и списки сур: суры («Аль-Фаляк» и «Ан-Нас»), Суры «Аль-Ихлас», «Аль-Фаляк» и «Ан-Нас»
    var reQuotedSurahList = /(сур[аеыу]\s*)(\()?\s*([«"“]([^»"”\n]{1,42})[»"”](?:\s*\((\d{1,3})\))?)/gi;
    while ((m = reQuotedSurahList.exec(src)) !== null) {
      var firstSurah = m[5] ? parseInt(m[5], 10) : resolveRuSurah(m[4]);
      if (firstSurah) {
        var firstStart = m[2] ? (m.index + m[1].length + m[2].length + (m[0].slice(m[1].length + m[2].length).search(/[«"“]/))) : m.index;
        var firstEnd = m.index + m[0].length;
        _addCandidate(candidates, {
          start: firstStart,
          end: firstEnd,
          type: 'surah',
          surah: firstSurah,
          ayah_from: 1,
          ayah_to: 1,
          raw: src.slice(firstStart, firstEnd),
          priority: 6
        });
      }
      var listCursor = m.index + m[0].length;
      if (!firstSurah) {
        var parenHead = /^\s*\(\s*([«"“]([^»"”\n]{1,42})[»"”](?:\s*\((\d{1,3})\))?)/i.exec(src.slice(listCursor));
        if (parenHead) {
          var pSurah = parenHead[3] ? parseInt(parenHead[3], 10) : resolveRuSurah(parenHead[2]);
          if (pSurah) {
            var pOff = parenHead[0].length - parenHead[1].length;
            _addCandidate(candidates, {
              start: listCursor + pOff,
              end: listCursor + parenHead[0].length,
              type: 'surah',
              surah: pSurah,
              ayah_from: 1,
              ayah_to: 1,
              raw: src.slice(listCursor + pOff, listCursor + parenHead[0].length),
              priority: 6
            });
            listCursor = listCursor + parenHead[0].length;
          }
        }
      }
      while (listCursor < src.length) {
        var tail = src.slice(listCursor);
        var nextM = /^\s*(?:,|и|или|а\s+также)\s*([«"“]([^»"”\n]{1,42})[»"”](?:\s*\((\d{1,3})\))?)/i.exec(tail);
        if (!nextM) break;
        var itemOffset = nextM[0].length - nextM[1].length;
        var itemStart = listCursor + itemOffset;
        var itemEnd = listCursor + nextM[0].length;
        var nextSurah = nextM[3] ? parseInt(nextM[3], 10) : resolveRuSurah(nextM[2]);
        if (nextSurah) {
          _addCandidate(candidates, {
            start: itemStart,
            end: itemEnd,
            type: 'surah',
            surah: nextSurah,
            ayah_from: 1,
            ayah_to: 1,
            raw: src.slice(itemStart, itemEnd),
            priority: 6
          });
        }
        listCursor = itemEnd;
      }
    }

    // 5. Unquoted transliterated Surah mention: суре Аль-Бакара / сура аль-Фатиха / суры Та Ха / сура Аль Имран
    var reUnquotedSurah = /(?:сур[аеыу]\s+((?:Аль|Али|Ан|Ат|Ас|Аш|Ар|Аз|Ад)(?:\s+|-)[\u0410-\u044F\u0401\u0451‘'’-]{2,24}|(?:Фатих[аеыу]|Бакар[аеыу]|Юнус[аеу]?|Йунус[аеу]?|Юсуф[аеу]?|Ибрахим[аеу]?|Ибрагим[аеу]?|Марьям|Та\s+Ха|Таха|Йа\s+Син|Ясин|Лукман[аеу]?|Нух[аеу]?|Мухаммад[аеу]?|Курайш)))(?![А-Яа-яЁёA-Za-z«"“])/gi;
    while ((m = reUnquotedSurah.exec(src)) !== null) {
      var s5 = resolveRuSurah(m[1]);
      if (s5) {
        _addCandidate(candidates, {
          start: m.index,
          end: m.index + m[0].length,
          type: 'surah',
          surah: s5,
          ayah_from: 1,
          ayah_to: 1,
          raw: m[0],
          priority: 5
        });
      }
    }

    // 6a. Double-colon range (S:A:B e.g. 4:77:78 in corpus), strictly bounded against HH:MM:SS timestamps
    var reDoubleColon = /(11[0-4]|10[0-9]|[1-9][0-9]?)\s*:\s*([1-9][0-9]{0,2})\s*:\s*([1-9][0-9]{0,2})/g;
    while ((m = reDoubleColon.exec(src)) !== null) {
      var dcStart = m.index;
      var dcEnd = m.index + m[0].length;
      if (_isForbiddenRuContext(src, dcStart, dcEnd)) continue;
      var beforeDc = src.slice(Math.max(0, dcStart - 16), dcStart);
      if (/(?:\bв|\bдо|\bпосле|\bоколо|\bвремя|\bчас\w*)\s*$/i.test(beforeDc)) continue;
      var sdc = parseInt(m[1], 10);
      var adc = parseInt(m[2], 10);
      var bdc = parseInt(m[3], 10);
      if (bdc < adc || bdc - adc > 30 || !isValidAyah(sdc, adc) || !isValidAyah(sdc, bdc)) continue;
      _addCandidate(candidates, {
        start: dcStart,
        end: dcEnd,
        type: bdc > adc ? 'range' : 'ayah',
        surah: sdc,
        ayah_from: adc,
        ayah_to: bdc,
        raw: m[0],
        priority: 9
      });
    }

    // 6b. Numeric S:A or S:A-B (включая суры 105-109 и пробел после двоеточия вроде 9: 101)
    var reColon = /\b(11[0-4]|10[0-9]|[1-9][0-9]?)\s*:\s*([1-9][0-9]{0,2})(?:\s*[-–—]\s*([1-9][0-9]{0,2}))?\b/g;
    while ((m = reColon.exec(src)) !== null) {
      if (_isForbiddenRuContext(src, m.index, m.index + m[0].length)) continue;
      var s6 = parseInt(m[1], 10);
      var a6 = parseInt(m[2], 10);
      var b6 = m[3] ? parseInt(m[3], 10) : a6;
      if (b6 < a6 || !isValidAyah(s6, a6) || !isValidAyah(s6, b6)) continue;
      _addCandidate(candidates, {
        start: m.index,
        end: m.index + m[0].length,
        type: b6 > a6 ? 'range' : 'ayah',
        surah: s6,
        ayah_from: a6,
        ayah_to: b6,
        raw: m[0],
        priority: 8
      });
    }

    return _resolveOverlaps(candidates);
  }

  function parseArRefs(text) {
    var src = String(text || '');
    if (!src) return [];
    var norm = normalizeArabicDigits(src);
    var candidates = [];
    var m;

    // 1. Inside [ ... ] or ( ... ): e.g. [الحجر: ٨٧], [ الكهف : 46 ], [ الناس : 1 ، 2 ], [ الأعراف : 63 : 69 ], [ الانشقاق : 25 ، والتين : 6 ]
    var reArPair = /(?:[\[\(]\s*)?([\u0621-\u064A\u0671\s]{2,28}?)\s*:\s*([1-9][0-9]{0,2})(?:\s*([-–—:]|،)\s*([1-9][0-9]{0,2}))?(?=\s*(?:[\]\)]|،|$))/g;
    while ((m = reArPair.exec(norm)) !== null) {
      var fullMatch = m[0];
      var trimMatch = fullMatch.match(/^(?:[\[\(]\s*|\s+)(?:و(?=(?:سورة\s+)?(?:ال|\u0627\u0644|[\u0621-\u064A]{3})))?(?:في\s+)?/);
      var trimLead = trimMatch ? trimMatch[0].length : 0;
      var rawName = m[1].replace(/^\s*(?:و|في\s+)?(?:سورة\s+)?/, '').trim();
      var s1 = resolveArSurah(rawName);
      if (!s1) continue;
      var a1 = parseInt(m[2], 10);
      var b1 = a1;
      var segEnd = m.index + fullMatch.length;
      if (m[3] && m[4]) {
        var candB = parseInt(m[4], 10);
        var okRange = false;
        if (m[3] === '،') {
          okRange = (candB > a1 && candB - a1 <= 5 && isValidAyah(s1, candB));
        } else if (m[3] === ':') {
          okRange = (candB >= a1 && candB - a1 <= 40 && isValidAyah(s1, candB));
        } else {
          okRange = (candB >= a1 && isValidAyah(s1, candB));
        }
        if (okRange) {
          b1 = candB;
        } else {
          var firstAyahPos = fullMatch.indexOf(m[2], fullMatch.indexOf(':'));
          if (firstAyahPos !== -1) segEnd = m.index + firstAyahPos + m[2].length;
        }
      }
      if (!isValidAyah(s1, a1) || !isValidAyah(s1, b1)) continue;
      var segStart = m.index + trimLead;
      _addCandidate(candidates, {
        start: segStart,
        end: segEnd,
        type: b1 > a1 ? 'range' : 'ayah',
        surah: s1,
        ayah_from: a1,
        ayah_to: b1,
        raw: src.slice(segStart, segEnd),
        priority: 10
      });
    }

    // 2. Numeric [S:A] or (S:A[-B])
    var reArNumColon = /([\[\(])\s*(11[0-4]|10[0-9]|[1-9][0-9]?)\s*:\s*([1-9][0-9]{0,2})(?:\s*[-–—]\s*([1-9][0-9]{0,2}))?\s*([\]\)])/g;
    while ((m = reArNumColon.exec(norm)) !== null) {
      var s2 = parseInt(m[2], 10);
      var a2 = parseInt(m[3], 10);
      var b2 = m[4] ? parseInt(m[4], 10) : a2;
      if (!isValidAyah(s2, a2) || !isValidAyah(s2, b2)) continue;
      _addCandidate(candidates, {
        start: m.index + m[1].length,
        end: m.index + m[0].length - m[5].length,
        type: b2 > a2 ? 'range' : 'ayah',
        surah: s2,
        ayah_from: a2,
        ayah_to: b2,
        raw: src.slice(m.index + m[1].length, m.index + m[0].length - m[5].length),
        priority: 9
      });
    }

    // 3. سورة <اسم> (optional آية N[-M])
    var reArSurahWord = /سورة\s+([\u0621-\u064A\u0671]{2,18}(?:\s+عمران|\s+إسرائيل|\s+السجدة)?)(?:\s*(?:الآية|آية|آيات|:)\s*([1-9][0-9]{0,2})(?:\s*[-–—]\s*([1-9][0-9]{0,2}))?)?/g;
    while ((m = reArSurahWord.exec(norm)) !== null) {
      var s3 = resolveArSurah(m[1]);
      if (!s3) continue;
      var hasAyah = !!m[2];
      var a3 = hasAyah ? parseInt(m[2], 10) : 1;
      var b3 = m[3] ? parseInt(m[3], 10) : a3;
      if (!isValidAyah(s3, a3) || !isValidAyah(s3, b3)) continue;
      _addCandidate(candidates, {
        start: m.index,
        end: m.index + m[0].length,
        type: hasAyah ? (b3 > a3 ? 'range' : 'ayah') : 'surah',
        surah: s3,
        ayah_from: a3,
        ayah_to: b3,
        raw: src.slice(m.index, m.index + m[0].length),
        priority: hasAyah ? 9 : 6
      });
    }

    return _resolveOverlaps(candidates);
  }

  function parseRefs(text, lang) {
    if (lang === 'ar') return parseArRefs(text);
    return parseRuRefs(text);
  }

  // Runtime prebuilt index store keyed by `${lang}:${surah}` -> { fragmentId -> { source_text_hash, refs } }
  var _REFS_STORE = Object.create(null);

  function registerRefsIndex(lang, surah, doc) {
    if (!doc || !Array.isArray(doc.fragments)) return;
    var key = String(lang || 'ru') + ':' + String(surah);
    var map = Object.create(null);
    for (var i = 0; i < doc.fragments.length; i++) {
      var f = doc.fragments[i];
      if (!f || !f.fragment_id) continue;
      map[f.fragment_id] = {
        source_text_hash: f.source_text_hash || '',
        refs: Array.isArray(f.refs) ? f.refs : []
      };
    }
    _REFS_STORE[key] = map;
  }

  function getRefsForText(text, opts) {
    var lang = (opts && opts.lang) || 'ru';
    var surah = opts && opts.surah;
    var fragmentId = opts && opts.fragmentId;
    if (surah && fragmentId) {
      var bucket = _REFS_STORE[lang + ':' + surah];
      var rec = bucket && bucket[fragmentId];
      if (rec && rec.source_text_hash && rec.source_text_hash === computeSourceHash(text)) {
        return rec.refs;
      }
    }
    return parseRefs(text, lang);
  }

  var _FETCHING = Object.create(null);
  function prefetchSurahRefs(lang, surah) {
    var sNum = parseInt(surah, 10);
    if (!sNum || sNum < 1 || sNum > 114) return Promise.resolve(null);
    var l = lang === 'ar' ? 'ar' : 'ru';
    var key = l + ':' + sNum;
    if (_REFS_STORE[key]) return Promise.resolve(_REFS_STORE[key]);
    if (_FETCHING[key]) return _FETCHING[key];
    if (typeof fetch !== 'function') return Promise.resolve(null);
    var pad = String(sNum).padStart(3, '0');
    var url = './data/tafsir/refs/' + l + '/s' + pad + '.json';
    _FETCHING[key] = fetch(url)
      .then(function (r) { return r && r.ok ? r.json() : null; })
      .then(function (doc) {
        if (doc) registerRefsIndex(l, sNum, doc);
        return _REFS_STORE[key] || null;
      })
      .catch(function () { return null; });
    return _FETCHING[key];
  }

  function _escHtml(s) {
    if (typeof global.esc === 'function') return global.esc(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c;
    });
  }

  function _escAttr(s) {
    if (typeof global.escAttr === 'function') return global.escAttr(s);
    return _escHtml(s);
  }

  function renderTextWithCitations(plainText, opts) {
    var raw = String(plainText == null ? '' : plainText);
    if (!raw) return '';
    var lang = (opts && opts.lang) || 'ru';
    var refs = getRefsForText(raw, opts);
    if (!refs || !refs.length) {
      return (opts && opts.preserveNewlines) ? _escHtml(raw).replace(/\n/g, '<br>') : _escHtml(raw);
    }
    var out = '';
    var cursor = 0;
    for (var i = 0; i < refs.length; i++) {
      var r = refs[i];
      if (!r || r.start < cursor || r.end > raw.length || r.end <= r.start) continue;
      if (r.start > cursor) {
        var before = _escHtml(raw.slice(cursor, r.start));
        out += (opts && opts.preserveNewlines) ? before.replace(/\n/g, '<br>') : before;
      }
      var labelRaw = raw.slice(r.start, r.end);
      var labelHtml = _escHtml(labelRaw);
      var titleText = r.type === 'surah'
        ? ('Перейти к суре ' + r.surah + ' в Коране')
        : (r.ayah_to > r.ayah_from
            ? ('Перейти к аятам ' + r.surah + ':' + r.ayah_from + '–' + r.ayah_to + ' в Коране')
            : ('Перейти к аяту ' + r.surah + ':' + r.ayah_from + ' в Коране'));
      var rangeArgs = r.ayah_to > r.ayah_from
        ? (r.surah + ',' + r.ayah_from + ',' + r.ayah_to)
        : (r.surah + ',' + r.ayah_from);
      out += '<button type="button" class="tafsir-ayah-link" data-surah="' + r.surah + '" data-ayah-from="' + r.ayah_from + '" data-ayah-to="' + r.ayah_to + '" data-ref-type="' + r.type + '" onclick="event.stopPropagation();if(typeof navigateToAyahFromTafsir===\'function\'){navigateToAyahFromTafsir(' + rangeArgs + ');}else if(typeof openQuran===\'function\'){openQuran(\'q' + r.surah + '\',' + (r.ayah_from - 1) + ');}" title="' + _escAttr(titleText) + '">' + labelHtml + '</button>';
      cursor = r.end;
    }
    if (cursor < raw.length) {
      var tail = _escHtml(raw.slice(cursor));
      out += (opts && opts.preserveNewlines) ? tail.replace(/\n/g, '<br>') : tail;
    }
    return out;
  }

  function _decodeBasicEntities(s) {
    return String(s || '')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  }

  function linkifySafeHtml(safeHtml, opts) {
    if (!safeHtml) return '';
    var lang = (opts && opts.lang) || 'ru';
    var parts = String(safeHtml).split(/(<[^>]+>)/g);
    var interactiveDepth = 0;
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (!seg) continue;
      if (i % 2 === 1) {
        if (/^<(?:button|a)\b/i.test(seg)) interactiveDepth++;
        else if (/^<\/(?:button|a)\b/i.test(seg) && interactiveDepth > 0) interactiveDepth--;
        continue;
      }
      if (interactiveDepth > 0) continue;
      var plain = _decodeBasicEntities(seg);
      parts[i] = renderTextWithCitations(plain, { lang: lang });
    }
    return parts.join('');
  }

  function stripCitationMarkup(html) {
    if (!html) return '';
    return String(html)
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<button\b[^>]*class="[^"]*tafsir-ayah-link[^"]*"[^>]*>([\s\S]*?)<\/button>/gi, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  }

  var api = {
    AYAH_COUNTS: AYAH_COUNTS,
    RU_SURAH_TITLES: RU_SURAH_TITLES,
    AR_CANONICAL_NAMES: AR_CANONICAL_NAMES,
    normalizeArabicDigits: normalizeArabicDigits,
    isValidAyah: isValidAyah,
    clampRefRange: clampRefRange,
    resolveRuSurah: resolveRuSurah,
    resolveArSurah: resolveArSurah,
    computeSourceHash: computeSourceHash,
    parseRuRefs: parseRuRefs,
    parseArRefs: parseArRefs,
    parseRefs: parseRefs,
    registerRefsIndex: registerRefsIndex,
    prefetchSurahRefs: prefetchSurahRefs,
    getRefsForText: getRefsForText,
    renderTextWithCitations: renderTextWithCitations,
    linkifySafeHtml: linkifySafeHtml,
    stripCitationMarkup: stripCitationMarkup
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.IqraTafsirRefs = api;
})(typeof window !== 'undefined' ? window : globalThis);
