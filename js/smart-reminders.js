"use strict";

/* ============================================================
   SMART-REMINDERS.JS — Умные ненавязчивые напоминания по Сунне
   Чистый UMD-модуль: работает в браузере и в Node.js тестах.
   Все сценарии основаны исключительно на полных достоверных
   хадисах Ахли Сунна без авторских трактовок.
   ============================================================ */

(function (root) {
  var CATEGORIES = ['adhkar', 'night', 'friday', 'motivation'];

  function defaultPrefs() {
    return {
      enabled: true,
      browserNotify: false,
      quietStart: '23:00',
      quietEnd: '05:00',
      categories: {
        adhkar: true,
        night: true,
        friday: true,
        motivation: true
      },
      mutedDate: '',
      dismissed: {},
      notified: {}
    };
  }

  function _pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatDateKey(date) {
    var d = date instanceof Date ? date : new Date();
    return d.getFullYear() + '-' + _pad2(d.getMonth() + 1) + '-' + _pad2(d.getDate());
  }

  function _validTime(val, fallback) {
    var m = /^(\d{2}):(\d{2})$/.exec(String(val || '').trim());
    if (!m) return fallback;
    var hh = parseInt(m[1], 10);
    var mm = parseInt(m[2], 10);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return fallback;
    return _pad2(hh) + ':' + _pad2(mm);
  }

  function _validDateMap(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    var keys = Object.keys(raw).slice(0, 32);
    keys.forEach(function (k) {
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(k)) return;
      var v = String(raw[k] || '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) out[k] = v;
    });
    return out;
  }

  function sanitizePrefs(raw) {
    var base = defaultPrefs();
    var src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    var cats = src.categories && typeof src.categories === 'object' && !Array.isArray(src.categories) ? src.categories : {};
    var outCats = {};
    CATEGORIES.forEach(function (c) {
      outCats[c] = typeof cats[c] === 'boolean' ? cats[c] : base.categories[c];
    });
    var mutedDate = /^\d{4}-\d{2}-\d{2}$/.test(String(src.mutedDate || '')) ? String(src.mutedDate) : '';
    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : base.enabled,
      browserNotify: typeof src.browserNotify === 'boolean' ? src.browserNotify : base.browserNotify,
      quietStart: _validTime(src.quietStart, base.quietStart),
      quietEnd: _validTime(src.quietEnd, base.quietEnd),
      categories: outCats,
      mutedDate: mutedDate,
      dismissed: _validDateMap(src.dismissed),
      notified: _validDateMap(src.notified)
    };
  }

  function _parseMinutes(hhmm) {
    var m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || ''));
    if (!m) return null;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  function isWithinQuietHours(date, quietStart, quietEnd) {
    var sMin = _parseMinutes(quietStart);
    var eMin = _parseMinutes(quietEnd);
    if (sMin === null || eMin === null || sMin === eMin) return false;
    var d = date instanceof Date ? date : new Date();
    var nowMin = d.getHours() * 60 + d.getMinutes();
    if (sMin < eMin) {
      return nowMin >= sMin && nowMin < eMin;
    }
    return nowMin >= sMin || nowMin < eMin;
  }

  function getTimeSlot(date) {
    var d = date instanceof Date ? date : new Date();
    var h = d.getHours();
    if (h >= 5 && h < 12) return 'morning';
    if (h >= 12 && h < 16) return 'day';
    if (h >= 16 && h < 21) return 'evening';
    return 'night';
  }

  var SCENARIOS = [
    {
      id: 'friday_kahf',
      category: 'friday',
      fridayOnly: true,
      slots: ['morning', 'day', 'evening'],
      kicker: 'Пятница · Сунна дня',
      title: 'Чтение суры «Аль-Кахф» в пятницу',
      arabic: 'مَنْ قَرَأَ سُورَةَ الْكَهْفِ فِي يَوْمِ الْجُمُعَةِ، أَضَاءَ لَهُ مِنَ النُّورِ مَا بَيْنَ الْجُمُعَتَيْنِ',
      hadithText: 'Передают со слов Абу Са’ида аль-Худри (да будет доволен им Аллах), что Посланник Аллаха, да благословит его Аллах и приветствует, сказал: «Кто прочитает суру “Пещера” в день пятницы, того будет освещать свет между двух пятниц». Этот хадис передали аль-Хаким (2/399) и аль-Байхакъи (3/249).',
      source: 'аль-Хаким (2/399), аль-Байхакъи (3/249) · сахих (аль-Альбани, «Сахих аль-Джами‘», № 6470)',
      actionLabel: 'Читать суру «Аль-Кахф»',
      action: { type: 'read', id: 'q18' },
      secondaryLabel: null,
      secondaryAction: null,
      notifyTitle: 'Пятница · Сура «Аль-Кахф»',
      notifyBody: '«Кто прочитает суру “Пещера” в день пятницы, того будет освещать свет между двух пятниц» (аль-Хаким, 2/399).'
    },
    {
      id: 'friday_salawat',
      category: 'friday',
      fridayOnly: true,
      slots: ['morning', 'day', 'evening'],
      kicker: 'Пятница · Салават Пророку (да благословит его Аллах и приветствует)',
      title: 'Призывание благословений в пятницу',
      arabic: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ',
      hadithText: '1047 – Сообщается, что Аус ибн Аус (да будет доволен им Аллах) сказал: — Посланник Аллаха, да благословит его Аллах и приветствует, сказал: «Поистине, пятница является одним из наилучших ваших дней. В этот день был сотворён Адам, и в этот день он скончался. В этот день подуют в Рог, и в этот день (творения) будут поражены, так почаще же призывайте на меня благословения в этот день, ибо, поистине, ваши благословения будут представляться мне». (Аус) сказал: «(Люди) спросили: “О Посланник Аллаха, как же наши благословения будут представляться тебе, когда ты уже истлеешь?” – подразумевая (этим): “Ты станешь прахом”, (на что Пророк, да благословит его Аллах и приветствует,) сказал: “Поистине, Всемогущий и Великий Аллах сделал запретными для земли тела Пророков”». Этот хадис передал Абу Дауд (1047).',
      source: 'Сунан Абу Дауда (№ 1047) · сахих (аль-Альбани)',
      actionLabel: 'Открыть тасбих',
      action: { type: 'tab', id: 'tasbih' },
      secondaryLabel: null,
      secondaryAction: null,
      notifyTitle: 'Пятница · Салават Пророку (да благословит его Аллах и приветствует)',
      notifyBody: '«Так почаще же призывайте на меня благословения в этот день, ибо, поистине, ваши благословения будут представляться мне» (Абу Дауд, 1047).'
    },
    {
      id: 'night_sunnah',
      category: 'night',
      fridayOnly: false,
      slots: ['night'],
      kicker: 'Ночь · Перед сном',
      title: 'Ночное чтение по Сунне',
      arabic: 'إِذَا أَوَيْتَ إِلَى فِرَاشِكَ فَاقْرَأْ آيَةَ الْكُرْسِيِّ',
      hadithText: 'Передал аль-Бухари (2311) со слов Абу Хурайры (да будет доволен им Аллах): «Когда ляжешь спать, читай аят аль-Курси: “Аллах – нет божества, достойного поклонения, кроме Него, Живого, Вечносущего …”, – (от начала и) до конца этого аята, (и если ты станешь делать это,) с тобой всегда будет находиться хранитель от Аллаха, а шайтан не (сможет) приблизиться к тебе до самого утра!».\n\nПередают со слов Абу Мас’уда аль-Бадри, да будет доволен им Аллах, что пророк, да благословит его Аллах и приветствует, сказал: «Тому, кто станет читать ночью два последних аята из суры “Корова”, этого будет достаточно» (аль-Бухари 4008, Муслим 808).\n\nПередают со слов Абу Хурайры, да будет доволен им Аллах, что Пророк, да благословит его Аллах и приветствует, сказал: «Поистине, в Коране есть сура (состоящая) из тридцати аятов, которые будут ходатайствовать за человека, пока не простятся ему (грехи его), и это — “Благословен Тот, в руках которого власть … ”» (ат-Тирмизи 2891).',
      source: 'аль-Бухари (№ 2311, 4008), Муслим (№ 808), ат-Тирмизи (№ 2891)',
      actionLabel: 'Открыть ночное чтение',
      action: { type: 'night', id: '0' },
      secondaryLabel: 'Сура «Аль-Мульк»',
      secondaryAction: { type: 'read', id: 'q67' },
      notifyTitle: 'Ночное чтение перед сном',
      notifyBody: 'Аят аль-Курси (аль-Бухари 2311), два последних аята суры «Корова» (аль-Бухари 4008, Муслим 808) и сура «Аль-Мульк» (ат-Тирмизи 2891).'
    },
    {
      id: 'morning_tawhid',
      category: 'adhkar',
      fridayOnly: false,
      slots: ['morning'],
      kicker: 'Утро · Зикр и тасбих',
      title: 'Слова единобожия и защита на весь день',
      arabic: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
      hadithText: 'Передают со слов Абу Хурайры, да будет доволен им Аллах, что Посланник Аллаха, да благословит его Аллах и приветствует, сказал: «Тому, кто сто раз в день скажет: “Нет божества, достойного поклонения, кроме одного лишь Аллаха, у Которого нет сотоварища, Ему принадлежит власть, Ему хвала, и Он всё может /Ля иляха илля-Ллаху вахда-ху ля шарикя ля-ху, ля-ху-ль-мульку, ва ля-ху-ль-хамду ва хува ‘аля кулли шай’ин къадир/”, запишется такая же (награда, какая полагается) за освобождение десяти рабов, и запишется ему (совершение) ста добрых дел, и будут стёрты записи о ста его дурных делах, и послужат они ему защитой от шайтана на этот день до самого вечера, и никто не сможет сделать ничего лучше сделанного им, кроме (такого) человека, который сделает ещё больше». Этот хадис передал аль-Бухари (6403).',
      source: 'Сахих аль-Бухари (№ 6403), Сахих Муслим (№ 2691) · сахих',
      actionLabel: 'Перейти к тасбиху',
      action: { type: 'counter', id: 'tawhid' },
      secondaryLabel: 'К хадису',
      secondaryAction: { type: 'hadith', id: 'h_tawhid' },
      notifyTitle: 'Утреннее поминание · Таухид',
      notifyBody: '«Тому, кто сто раз в день скажет: “Нет божества, достойного поклонения, кроме одного лишь Аллаха, у Которого нет сотоварища, Ему принадлежит власть, Ему хвала, и Он всё может”, запишется такая же (награда, какая полагается) за освобождение десяти рабов» (аль-Бухари, 6403).'
    },
    {
      id: 'morning_sayyid',
      category: 'adhkar',
      fridayOnly: false,
      slots: ['morning'],
      kicker: 'Утро · Дуа и покаяние',
      title: 'Саййидуль-истигфар (Господин истигфара)',
      arabic: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ خَلَقْتَنِي وَأَنَا عَبْدُكَ',
      hadithText: '6306 – Передают со слов Шаддада ибн Ауса, да будет доволен им Аллах, что (однажды) Пророк, да благословит его Аллах и приветствует, (сказал): «Господином обращений к Аллаху с мольбами о прощении являются (такие слова,) когда ты говоришь: “О Аллах, Ты – Господь мой, и нет божества достойного поклонения, кроме Тебя; Ты создал меня, а я – Твой раб, и я буду хранить верность Тебе, пока у меня хватит сил. Прибегаю к Твоей защите от зла того, что я сделал, признаю милость, оказанную Тобой мне, и признаю грех свой, прости же меня, ибо, поистине, никто не прощает грехов, кроме Тебя!”» (Сказав же это, Пророк, да благословит его Аллах и приветствует,) добавил: «Тот, кто станет повторять (эти слова) днём, будучи убеждённым (в том, что он говорит), и умрёт в тот же день до наступления вечера, окажется среди обитателей Рая, и тот, кто станет повторять (эти слова) ночью, будучи убеждённым (в том, что он говорит), и умрёт (в ту же ночь) до наступления утра, окажется среди обитателей Рая». Этот хадис передал аль-Бухари (6306).',
      source: 'Сахих аль-Бухари (№ 6306) · сахих',
      actionLabel: 'Открыть дуа',
      action: { type: 'dua', id: 'dua_sayyidul_istighfar' },
      secondaryLabel: null,
      secondaryAction: null,
      notifyTitle: 'Утреннее дуа · Саййидуль-истигфар',
      notifyBody: '«Тот, кто станет повторять (эти слова) днём, будучи убеждённым (в том, что он говорит), и умрёт в тот же день до наступления вечера, окажется среди обитателей Рая» (аль-Бухари, 6306).'
    },
    {
      id: 'evening_muawwizat',
      category: 'adhkar',
      fridayOnly: false,
      slots: ['evening'],
      kicker: 'Вечер · Защитные суры',
      title: 'Чтение «Аль-Ихлас», «Аль-Фаляк» и «Ан-Нас»',
      arabic: 'قُلْ هُوَ اللَّهُ أَحَدٌ · قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ · قُلْ أَعُوذُ بِرَبِّ النَّاسِ',
      hadithText: '1456 – Передают со слов ‘Абдуллаха бин Хубайба, да будет доволен им Аллах, что (однажды) посланник Аллаха, да благословит его Аллах и приветствует, сказал (ему): «Читай по три раза: “Скажи: “Он, Аллах, Один…””, – а (также) “му’аввазатейн” утром и вечером, и это защитит тебя от всего (дурного)». Этот хадис приводят Абу Дауд (5082), и ат-Тирмизи (3575) который сказал: «Хороший хадис».',
      source: 'Сунан Абу Дауда (№ 5082), ат-Тирмизи (№ 3575) · хасан сахих',
      actionLabel: 'Читать «Аль-Ихлас»',
      action: { type: 'read', id: 'q112' },
      secondaryLabel: '«Аль-Фаляк»',
      secondaryAction: { type: 'read', id: 'q113' },
      notifyTitle: 'Вечернее чтение · Защитные суры',
      notifyBody: '«Читай по три раза: “Скажи: “Он, Аллах, Один…””, – а (также) “му’аввазатейн” утром и вечером, и это защитит тебя от всего (дурного)» (Абу Дауд, 5082).'
    },
    {
      id: 'evening_istighfar',
      category: 'adhkar',
      fridayOnly: false,
      slots: ['evening'],
      kicker: 'Вечер · Зикр и покаяние',
      title: 'Просьба о прощении и восхваление Аллаха',
      arabic: 'أَسْتَغْفِرُ اللَّهَ · سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
      hadithText: 'Сообщается, что Абу Хурайра, да будет доволен им Аллах, сказал: «Я слышал, как посланник Аллаха, да благословит его Аллах и приветствует, сказал: “Клянусь Аллахом, поистине, я прошу Аллаха о прощении и обращаюсь к Нему с покаянием более семидесяти раз в день”». Этот хадис передал аль-Бухари (6307).\n\n29 (2692) – Сообщается, что Абу Хурайра (да будет доволен им Аллах) сказал: – Посланник Аллаха, да благословит его Аллах и приветствует, сказал: «В День воскрешения никто не (сможет) принести с собой ничего лучшего, чем тот, кто по утрам и вечерам будет по сто раз говорить: “Пречист Аллах и хвала Ему!” /Субхана-Ллахи ва би-хамдихи!/, – если не считать (такого человека), который будет говорить нечто подобное или (что-нибудь) добавлять (к этому)». Этот хадис передал Муслим (2692).',
      source: 'Сахих аль-Бухари (№ 6307), Сахих Муслим (№ 2692) · сахих',
      actionLabel: 'Открыть истигфар',
      action: { type: 'counter', id: 'istighfar' },
      secondaryLabel: null,
      secondaryAction: null,
      notifyTitle: 'Вечернее поминание · Истигфар',
      notifyBody: '«Клянусь Аллахом, поистине, я прошу Аллаха о прощении и обращаюсь к Нему с покаянием более семидесяти раз в день» (аль-Бухари, 6307).'
    },
    {
      id: 'quran_reward_letters',
      category: 'motivation',
      fridayOnly: false,
      slots: ['morning', 'day', 'evening', 'night'],
      kicker: 'Хадис · Награда за Коран',
      title: 'Десять наград за каждую букву Корана',
      arabic: 'مَنْ قَرَأَ حَرْفًا مِنْ كِتَابِ اللَّهِ فَلَهُ بِهِ حَسَنَةٌ، وَالْحَسَنَةُ بِعَشْرِ أَمْثَالِهَا',
      hadithText: '2910 — Сообщается, что Ибн Мас’уд (да будет доволен им Аллах) сказал: — Посланник Аллаха, да благословит его Аллах и приветствует, сказал: «Тому, кто прочтёт (хотя бы одну) букву из Книги Аллаха (запишется одно) доброе дело, а за (каждое) доброе дело (воздастся) десятикратно, и я не говорю, что “Алиф, Лям, Мим” это одна буква, нет, “Алиф” – буква, “Лям” – буква и “Мим” – буква». Этот хадис передал ат-Тирмизи (2910).',
      source: 'Сунан ат-Тирмизи (№ 2910) · хасан сахих (аль-Альбани, «ас-Сильсиля ас-сахиха», № 3327)',
      actionLabel: 'Открыть Коран',
      action: { type: 'tab', id: 'quran' },
      secondaryLabel: null,
      secondaryAction: null,
      notifyTitle: 'Награда за чтение Корана',
      notifyBody: '«Тому, кто прочтёт (хотя бы одну) букву из Книги Аллаха (запишется одно) доброе дело, а за (каждое) доброе дело (воздастся) десятикратно» (ат-Тирмизи, 2910).'
    },
    {
      id: 'quran_reward_intercession',
      category: 'motivation',
      fridayOnly: false,
      slots: ['morning', 'day', 'evening'],
      kicker: 'Хадис · Заступничество Корана',
      title: 'Коран заступится за читающего его',
      arabic: 'اقْرَءُوا الْقُرْآنَ فَإِنَّهُ يَأْتِي يَوْمَ الْقِيَامَةِ شَفِيعًا لِأَصْحَابِهِ',
      hadithText: '252 (804) — Сообщается, что Абу Умама аль-Бахили (да будет доволен им Аллах) сказал: — Я слышал, как Посланник Аллаха, да благословит его Аллах и приветствует, говорил: «Читайте Коран, потому что в День воскрешения он придёт и будет заступаться за своих. Читайте две сияющие суры – суры “аль-Бакъара” и “Али ‘Имран”, потому что в День воскрешения они явятся, словно два облака или как два (навеса), или две стаи птиц, выстроившихся рядами, и будут защищать тех, кто (читал эти суры)». Этот хадис передал Муслим (804/252).',
      source: 'Сахих Муслим (№ 804) · сахих',
      actionLabel: 'Читать «Аль-Бакара»',
      action: { type: 'read', id: 'q2' },
      secondaryLabel: '«Али Имран»',
      secondaryAction: { type: 'read', id: 'q3' },
      notifyTitle: 'Читайте Коран',
      notifyBody: '«Читайте Коран, потому что в День воскрешения он придёт и будет заступаться за своих» (Муслим, 804).'
    },
    {
      id: 'dhikr_reward_scales',
      category: 'motivation',
      fridayOnly: false,
      slots: ['morning', 'day', 'evening'],
      kicker: 'Хадис · Награда за зикр',
      title: 'Два слова, тяжёлые на Весах',
      arabic: 'كَلِمَتَانِ خَفِيفَتَانِ عَلَى اللِّسَانِ، ثَقِيلَتَانِ فِي الْمِيزَانِ، حَبِيبَتَانِ إِلَى الرَّحْمَنِ: سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ',
      hadithText: '7563 — Сообщается, что Абу Хурайра, да будет доволен им Аллах, сказал: — Пророк, да благословит его Аллах и приветствует, сказал: «Есть два слова, которые любит Милостивый. Они легки для языка, а на Весах они будут тяжелы. (Это слова) “Пречист Аллах и хвала Ему, пречист Аллах Великий! /Субхана-Ллахи ва бихамдихи, субхана-Ллахиль-‘Азым!/”». Этот хадис передал аль-Бухари (7563).',
      source: 'Сахих аль-Бухари (№ 6406, 7563), Сахих Муслим (№ 2694) · сахих',
      actionLabel: 'Перейти к тасбиху',
      action: { type: 'counter', id: 'u1' },
      secondaryLabel: null,
      secondaryAction: null,
      notifyTitle: 'Два слова, любимые Милостивым',
      notifyBody: '«Есть два слова, которые любит Милостивый. Они легки для языка, а на Весах они будут тяжелы» (аль-Бухари, 7563).'
    }
  ];

  function getScenarioById(id) {
    return SCENARIOS.find(function (s) { return s.id === id; }) || null;
  }

  function _dayOfYear(date) {
    var start = new Date(date.getFullYear(), 0, 0);
    return Math.floor((date - start) / 86400000);
  }

  function listEligibleScenarios(ctx) {
    var c = ctx && typeof ctx === 'object' ? ctx : {};
    var now = c.now instanceof Date ? c.now : new Date();
    var prefs = sanitizePrefs(c.prefs);
    if (!prefs.enabled) return [];
    if (c.onboarded === false) return [];
    var today = formatDateKey(now);
    if (prefs.mutedDate === today) return [];
    if (isWithinQuietHours(now, prefs.quietStart, prefs.quietEnd)) return [];

    var slot = getTimeSlot(now);
    var isFriday = now.getDay() === 5;
    var quranLearned = c.quranLearned && typeof c.quranLearned === 'object' ? c.quranLearned : {};
    var todayTotal = Number(c.todayTotal || 0);
    var dailyGoal = Number(c.dailyGoal || 0);
    var goalCompletedToday = dailyGoal > 0 && todayTotal >= dailyGoal;
    var kahfLearnedToday = !!(quranLearned.q18 && quranLearned.q18.learned && quranLearned.q18.learnedAt === today);

    var candidates = [];
    // 1. Пятница (наивысший приоритет, пока не скрыто / не выполнено)
    if (isFriday && prefs.categories.friday) {
      if (!kahfLearnedToday) candidates.push(getScenarioById('friday_kahf'));
      candidates.push(getScenarioById('friday_salawat'));
    }

    // 2. Время суток: ночь / утро / вечер
    if (slot === 'night' && prefs.categories.night) {
      candidates.push(getScenarioById('night_sunnah'));
    } else if (slot === 'morning' && prefs.categories.adhkar) {
      if (!goalCompletedToday) candidates.push(getScenarioById('morning_tawhid'));
      candidates.push(getScenarioById('morning_sayyid'));
    } else if (slot === 'evening' && prefs.categories.adhkar) {
      candidates.push(getScenarioById('evening_muawwizat'));
      if (!goalCompletedToday) candidates.push(getScenarioById('evening_istighfar'));
    }

    // 3. Мотивационные достоверные хадисы о Коране и зикре (ротация по дню)
    if (prefs.categories.motivation) {
      var motIds = ['quran_reward_letters', 'quran_reward_intercession', 'dhikr_reward_scales'];
      var shift = _dayOfYear(now) % motIds.length;
      for (var i = 0; i < motIds.length; i++) {
        var sc = getScenarioById(motIds[(shift + i) % motIds.length]);
        if (sc && sc.slots.indexOf(slot) !== -1) candidates.push(sc);
      }
      // На случай ночи, если ночные отключены: хотя бы один хадис о Коране
      if (slot === 'night') {
        var qLetters = getScenarioById('quran_reward_letters');
        if (candidates.indexOf(qLetters) === -1) candidates.push(qLetters);
      }
    }

    var seen = new Set();
    return candidates.filter(function (sc) {
      if (!sc || seen.has(sc.id)) return false;
      seen.add(sc.id);
      if (prefs.dismissed && prefs.dismissed[sc.id] === today) return false;
      return true;
    });
  }

  function selectActiveReminder(ctx) {
    var eligible = listEligibleScenarios(ctx);
    if (!eligible.length) return null;
    var offset = Number(ctx && ctx.cycleOffset ? ctx.cycleOffset : 0);
    if (!Number.isFinite(offset) || offset < 0) offset = 0;
    return eligible[offset % eligible.length] || eligible[0];
  }

  function shouldSendBrowserNotification(scenario, ctx) {
    if (!scenario) return false;
    var c = ctx && typeof ctx === 'object' ? ctx : {};
    var now = c.now instanceof Date ? c.now : new Date();
    var prefs = sanitizePrefs(c.prefs);
    if (!prefs.enabled || !prefs.browserNotify) return false;
    if (c.onboarded === false) return false;
    var today = formatDateKey(now);
    if (prefs.mutedDate === today) return false;
    if (isWithinQuietHours(now, prefs.quietStart, prefs.quietEnd)) return false;
    if (prefs.dismissed && prefs.dismissed[scenario.id] === today) return false;
    if (prefs.notified && prefs.notified[scenario.id] === today) return false;
    return true;
  }

  var api = {
    CATEGORIES: CATEGORIES,
    SCENARIOS: SCENARIOS,
    defaultPrefs: defaultPrefs,
    sanitizePrefs: sanitizePrefs,
    formatDateKey: formatDateKey,
    isWithinQuietHours: isWithinQuietHours,
    getTimeSlot: getTimeSlot,
    getScenarioById: getScenarioById,
    listEligibleScenarios: listEligibleScenarios,
    selectActiveReminder: selectActiveReminder,
    shouldSendBrowserNotification: shouldSendBrowserNotification
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.IqraSmartReminders = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
