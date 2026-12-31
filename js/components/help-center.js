"use strict";

/* ============================================================
   HELP-CENTER.JS — Экскурсия по Икра, справка экрана, словарь и «Что нового»
   Соответствует ТЗ-11 (TZ_HELP_AND_POPUPS.md) и Законам № 0–4.
   Чистый UMD-модуль: работает в браузере и в Node.js тестах.
   ============================================================ */

(function (root) {
  var WHATS_NEW_VERSION = 'v507';

  var WHATS_NEW_ITEMS = [
    'Добавлена таблица возможностей устройства и браузера в Настройках с указанием запасных способов для iOS, Android и компьютера.',
    'Улучшено аудио чтения сур: восстановление потока при подвисании сети, не гаснущий экран во время воспроизведения и прогресс для экрана блокировки.',
    'Добавлен необязательный счётчик повторений на иконке приложения и предварительная проверка файлов при импорте копии.',
    'Добавлен выбор арабского шрифта («Простой Noto», «Мусхаф Усмани», «Классика Амири») прямо на экране приветствия и в Настройках.',
    'Облегчён интерфейс Читателя Корана: второстепенные действия убраны в компактное меню, а тафсиры и связи читаются в спокойном потоке.'
  ];

  var HELP_ARTICLES = [
    {
      id: 'quran-reading',
      featureIds: ['F01', 'F02'],
      screenKey: 'quran',
      category: 'Чтение',
      title: 'Чтение Корана и правила чтения',
      what: 'Полный текст ста четырнадцати сур на арабском языке, смысловой перевод и цветовое выделение правил чтения.',
      steps: [
        'Откройте вкладку «Коран» в нижней или боковой панели.',
        'Найдите суру по названию, номеру или ссылке вроде 2:255.',
        'Нажмите «На весь экран», чтобы перейти в спокойный режим чтения без лишних кнопок.',
        'Включите подсветку правил чтения или раскройте разбор под нужным аятом.'
      ],
      example: 'Введите 18:10 в строке поиска — список сразу предложит открыть суру «Аль-Кахф» на десятом аяте.',
      tips: [
        'Размер арабского шрифта и показ транскрипции меняются прямо на панели чтения.',
        'Закладку на текущий аят можно поставить одним нажатием на значок флажка вверху.',
        'Кнопка «Продолжить чтение» на главной вернёт вас к последнему открытому аяту.'
      ],
      faq: [
        'Работает ли чтение без интернета? Да, текст Корана и шрифты сохраняются на устройстве.'
      ],
      limits: 'Цветовая подсветка работает в полном режиме чтения и в карточках суры.',
      privacy: 'На устройстве сохраняются только последний аят, закладки и выбранный размер текста.',
      tier: 'Бесплатно навсегда'
    },
    {
      id: 'read-mode-article',
      featureIds: ['F01', 'F02', 'F10'],
      screenKey: 'read-mode',
      category: 'Чтение',
      title: 'Режим чтения, закладки и отметки',
      what: 'Полноэкранное чтение выбранной суры с быстрым переходом к аяту, плеером и закладками.',
      steps: [
        'Откройте любую суру и нажмите кнопку крупного чтения в верхней панели.',
        'Листайте аяты вниз или выберите номер аята через оглавление вверху.',
        'Нажмите на значок закладки, чтобы сохранить аят в свой список.',
        'Случайно удалённую метку можно сразу вернуть кнопкой «Отменить» на нижнем уведомлении.'
      ],
      example: 'Во время чтения длинной суры откройте оглавление и перейдите к аяту 255 за два нажатия.',
      tips: [
        'Транскрипцию можно скрыть, если вам удобнее читать только арабский текст и перевод.',
        'На планшетах и компьютерах можно открыть тафсир прямо рядом с сурой.'
      ],
      faq: [
        'Сколько закладок можно сохранить? До пятидесяти меток с быстрым переходом к каждой.'
      ],
      limits: 'Для прослушивания новых сур без сохранённого кэша требуется подключение к сети.',
      privacy: 'Закладки и позиция чтения хранятся только в памяти вашего устройства.',
      tier: 'Бесплатно навсегда'
    },
    {
      id: 'tafsir-article',
      featureIds: ['F03'],
      screenKey: 'quran',
      category: 'Чтение',
      title: 'Тафсир Ибн Касира и ссылки на аяты',
      what: 'Толкование аятов на русском языке и в арабском оригинале с быстрыми переходами по упомянутым аятам.',
      steps: [
        'Откройте суру и нажмите «Тафсир» под нужным аятом.',
        'Переключайте вкладки между русским переводом и арабским оригиналом в верхней полосе.',
        'Нажмите на выделенную ссылку вида 2:255, чтобы прочитать упомянутый аят.',
        'Вернитесь обратно к прежнему месту через верхнюю плашку возврата.'
      ],
      example: 'Удерживайте ссылку на аят внутри тафсира, чтобы открыть быстрый предпросмотр без потери текущего места.',
      tips: [
        'Кнопка «Тафсир» открывает толкование в нижней панели на телефоне или в соседней колонке на планшете и компьютере.',
        'Размер текста тафсира регулируется в окне «На весь экран».'
      ],
      faq: [
        'Почему некоторые суры отмечены как «В подготовке»? Часть томов исключена до подготовки чистого проверенного текста.'
      ],
      limits: 'Суры с третьей по восьмую временно показывают честную отметку «В подготовке».',
      privacy: 'Кэш уже открытых фрагментов хранится только на вашем устройстве.',
      tier: 'Бесплатно навсегда'
    },
    {
      id: 'audio-memorize',
      featureIds: ['F04', 'F10'],
      screenKey: 'memorize',
      category: 'Чтение',
      title: 'Аудио-чтец и заучивание аятов',
      what: 'Последовательное прослушивание аятов с повтором и режим поэтапного заучивания.',
      steps: [
        'Откройте суру и нажмите «Слушать» или выберите отдельный аят для воспроизведения.',
        'Включите повтор одного аята или всей суры для закрепления на слух.',
        'Откройте экран «Заучивание», чтобы скрывать слова и проверять память по шагам.',
        'Отмечайте выученные аяты и следите за полосой прогресса наверху.'
      ],
      example: 'Поставьте повтор отдельного аята, включите подсказки первого слова и проговорите строку по памяти.',
      tips: [
        'Плеер автоматически подсвечивает текущий звучащий аят на экране.',
        'Все подсказки можно сбросить и пройти карточки заново в любой момент.'
      ],
      faq: [
        'Работает ли аудио без сети? Прослушанные ранее записи сохраняются, для новых нужен интернет.'
      ],
      limits: 'В браузерной версии воспроизведение может приостанавливаться при длительной блокировке экрана.',
      privacy: 'Отметки выученного сохраняются только локально в памяти приложения.',
      tier: 'Бесплатно навсегда'
    },
    {
      id: 'smart-book-path',
      featureIds: ['F05', 'F06'],
      screenKey: 'path',
      category: 'Путь и библиотека',
      title: 'Умная книга («Путь») и общий поиск',
      what: 'Навигатор по темам, состояниям души, именам учёных и смысловым связям между текстами.',
      steps: [
        'Перейдите во вкладку «Путь» через нижнюю или левую панель.',
        'Выберите настроение, жизненную тему или введите слово в строку поиска.',
        'Откройте найденную карточку и перейдите по связанным аятам, хадисам или дуа.',
        'Для глобального поиска по всем разделам нажмите значок лупы вверху или клавишу наклонной черты.'
      ],
      example: 'Выберите состояние «Тревога», чтобы увидеть подборку аятов, мольб и хадисов со ссылками на источники.',
      tips: [
        'Нажмите на имя учёного внутри карточки, чтобы открыть краткую справку и связанные материалы.',
        'Поделиться выбранной темой или аятом можно кнопкой отправки внутри карточки.'
      ],
      faq: [
        'Где искать сразу по всему приложению? Через кнопку лупы в шапке или на главной панели.'
      ],
      limits: 'Связи в графе проходят поэтапную проверку указателей источников.',
      privacy: 'Поисковые запросы обрабатываются прямо на вашем устройстве и никуда не отправляются.',
      tier: 'Бесплатно навсегда'
    },
    {
      id: 'library-collections',
      featureIds: ['F07'],
      screenKey: 'library',
      category: 'Путь и библиотека',
      title: 'Библиотека: дуа, хадисы и рукья',
      what: 'Раздел с мольбами, достоверными преданиями, текстами защиты и избранным.',
      steps: [
        'Откройте вкладку «Библиотека» и выберите нужную категорию наверху.',
        'Отфильтруйте список по теме или включите показ только избранного.',
        'Откройте карточку для полного текста на арабском, перевода и указания сборника.',
        'Нажмите на звёздочку, чтобы быстро находить нужные тексты позже.'
      ],
      example: 'Переключите вкладку на «Дуа» и отфильтруйте утренние и вечерние мольбы в одно касание.',
      tips: [
        'Любой текст карточки можно скопировать в буфер обмена кнопкой копирования.',
        'Кнопка звёздочки в списке дублируется внутри подробного экрана.'
      ],
      faq: [
        'Указаны ли источники хадисов? Да, на каждой карточке приведено название сборника.'
      ],
      limits: 'Часть материалов отмечена для дополнительной сверки источников владельцем.',
      privacy: 'Список избранного хранится локально и попадает только в вашу резервную копию.',
      tier: 'Бесплатно навсегда'
    },
    {
      id: 'tasbih-and-calendar',
      featureIds: ['F08', 'F09', 'F10'],
      screenKey: 'tasbih',
      category: 'Практика',
      title: 'Тасбих, дневные цели и прогресс',
      what: 'Счётчик поминаний с настройкой цели, мягким откликом и календарём.',
      steps: [
        'Откройте вкладку «Тасбих» и выберите готовый зикр или создайте свой через кнопку добавления.',
        'Касайтесь крупного круга для счёта или нажмите на число цели, чтобы выбрать тридцать три или сто.',
        'Переключайте лёгкий виброотклик значком прямо на экране счётчика.',
        'Следите за историей по дням и датой по хиджре в разделе «Прогресс» и на «Главной».'
      ],
      example: 'Нажмите на плашку цели под крупным числом и задайте сотню для утреннего зикра.',
      tips: [
        'На главной панели блок «Сегодня» собирает продолжение чтения и дневной зикр в один вход.',
        'В Настройках можно задать тихие часы, суточный лимит уведомлений и выгрузить расписание в календарь (.ics).'
      ],
      faq: [
        'Потеряется ли счёт при закрытии? Нет, каждое нажатие сохраняется автоматически на устройстве.'
      ],
      limits: 'Системные уведомления зависят от разрешения браузера и на iPhone работают после добавления на экран Домой; календарь (.ics) работает на любом устройстве.',
      privacy: 'История практик, привычки времени и личные цели хранятся и вычисляются только у вас на устройстве.',
      tier: 'Бесплатно навсегда'
    },
    {
      id: 'backups-and-cloud',
      featureIds: ['F11', 'F12'],
      screenKey: 'settings',
      category: 'Настройки и данные',
      title: 'Резервная копия и перенос данных',
      what: 'Сохранение прогресса, закладок и настроек в локальный файл, зашифрованный архив (E2EE) и синхронизацию Икра+.',
      steps: [
        'Откройте Настройки и перейдите к группе «Данные и копии».',
        'Нажмите «Сохранить в файл», чтобы скачать локальную копию, или «Зашифрованная копия (E2EE)» для файла под паролем.',
        'Для переноса на другое устройство выберите «Загрузить из файла» или расшифруйте защищённый архив.',
        'Владельцы доступа Икра+ могут синхронизировать прогресс напрямую между своими устройствами через облако Икра+.'
      ],
      example: 'Перед сменой телефона сохраните зашифрованную копию (E2EE) или обычный файл в свои заметки или на диск.',
      tips: [
        'Также доступен выгружаемый файл статистики таблицей CSV для просмотра истории по дням.',
        'Восстановление из E2EE-копии умеет бережно объединять закладки и историю без затирания локальных данных.'
      ],
      faq: [
        'Как защищены данные? Локальный файл остаётся только у вас, а E2EE-архив шифруется алгоритмом AES-256-GCM на устройстве.'
      ],
      limits: 'Пароль или ключ восстановления E2EE никуда не передаётся и не восстанавливается при утере.',
      privacy: 'Священные тексты в копию не включаются — сохраняются только ваш прогресс, закладки и настройки.',
      tier: 'Бесплатно навсегда'
    },
    {
      id: 'appearance-and-privacy',
      featureIds: ['F13', 'F14', 'F15', 'F16', 'F17'],
      screenKey: 'dashboard',
      category: 'Настройки и данные',
      title: 'Темы, источники, отчёт об ошибке и приватность',
      what: 'Управление оформлением, проверкой источников, приглашением близких и обезличенной статистикой.',
      steps: [
        'Выберите одну из 4 бесплатных тем: Светлую, Тёмную, «Как в системе» или Изумруд в Настройках.',
        'Нажмите «Сообщить об ошибке» в тафсире или «Источники и проверки» в Настройках для проверки сведений.',
        'Используйте «Пригласить близких», чтобы поделиться ссылкой или открыткой приложения.',
        'Отключите обезличенную статистику одним переключателем в группе «Помощь и доверие».'
      ],
      example: 'Если заметили опечатку в переводе, откройте «Источники и проверки» или кнопку ошибки у аята и скопируйте готовый шаблон.',
      tips: [
        'Поиск в верхней части Настроек помогает мгновенно найти нужный переключатель по слову.',
        'Установленное приложение на главный экран открывается полноэкранно и работает даже без сети.'
      ],
      faq: [
        'Собирает ли приложение личные данные? Нет, учёт идёт без куки, адресов устройства и имён.'
      ],
      limits: 'Раздел проверки оформления и техническая диагностика внизу настроек предназначены для отладки.',
      privacy: 'Обезличенная статистика считает только общие переходы и полностью отключается переключателем.',
      tier: 'Бесплатно навсегда'
    },
    {
      id: 'device-capabilities',
      featureIds: ['F13', 'F16', 'F18'],
      screenKey: 'settings',
      category: 'Настройки и данные',
      title: 'Возможности устройства и разрешения',
      what: 'Наглядная таблица совместимости функций на разных устройствах и единые понятные запросы разрешений.',
      steps: [
        'Откройте Настройки и нажмите «Таблица» в строке «Возможности устройства и браузера».',
        'Проверьте статус каждой функции на вашем текущем устройстве и запасной способ.',
        'При включении уведомлений или значка иконки сначала изучите короткое объяснение приложения.',
        'Экспериментальные разделы молитвенных расчётов остаются отключёнными до полного прохождения фикх-аудита.'
      ],
      example: 'Если браузер телефона не поддерживает вибрацию, экран счётчика тасбиха всё равно покажет мягкую визуальную отметку нажатия.',
      tips: [
        'Каждая функция имеет запасной сценарий, чтобы ни один раздел не блокировался на старых устройствах.',
        'В Настройках в разделе «Система» собраны диагностика, статистика памяти и параметры режима разработки.'
      ],
      faq: [
        'Передаются ли данные датчиков и геопозиции на сервер? Нет, любые координаты и датчики используются только на устройстве.'
      ],
      limits: 'Некоторые системные возможности в веб-версии зависят от версии операционной системы и установки на главный экран.',
      privacy: 'Сенсоры, счётчик и случайный идентификатор установки хранятся только локально и не покидают устройство.',
      tier: 'Бесплатно навсегда'
    },
    {
      id: 'mushaf-nav-study',
      featureIds: ['X01', 'X02', 'X04'],
      screenKey: 'quran',
      category: 'Чтение',
      title: 'Джузы, Хатм, похожие аяты и сабак',
      what: 'Навигация по тридцати джузам, плану Хатма, сравнение похожих аятов и работа со слабыми словами при заучивании.',
      steps: [
        'Нажмите «Джузы и Хатм» в разделе Корана для перехода по джузам, хизбам или страницам.',
        'Нажмите «Схожие» под аятом, чтобы увидеть отличия похожих мест в двух колонках.',
        'В режиме «Заучивание» отмечайте трудные слова и отправляйте запись сабака учителю.'
      ],
      example: 'Во время паузы в Хатме включите «Узр» — график бережно заморозится без штрафов.',
      tips: [
        'Сравнение похожих аятов помогает закрепить различия при заучивании.'
      ],
      faq: [
        'Работает ли словарь схожих аятов без сети? Да, пакеты загружаются и кэшируются локально.'
      ],
      limits: 'Проверку произношения и таджвида по аудиозаписи сабака проводит живой учитель.',
      privacy: 'План Хатма и слабые слова сабака хранятся локально и шифруются при копировании.',
      tier: 'Бесплатно навсегда'
    },
    {
      id: 'adhkar-asbab-adab',
      featureIds: ['X05', 'X06', 'X07'],
      screenKey: 'read-mode',
      category: 'Практика',
      title: 'Пошаговые азкары, причины ниспослания и адаб',
      what: 'Проверенные пошаговые азкары со счётчиком, вкладка причин ниспослания в тафсире и инструменты сосредоточенного чтения.',
      steps: [
        'Откройте «Пошаговые азкары» в разделе Дуа или Тасбиха и нажимайте кнопку подсчёта.',
        'В окне тафсира переключитесь на вкладку «Причина ниспослания», если для аята есть достоверное сообщение.',
        'Используйте кнопки «Тишина» и «Шторка» вверху режима чтения.'
      ],
      example: 'Нажмите «Шторка», чтобы бережно скрыть текст Корана на экране, когда отходите от телефона.',
      tips: [
        'В азкары включены только достоверные сообщения с указанием сборника.',
        'Инструменты тишины и темы носят добровольный характер этикета чтения.'
      ],
      faq: [
        'Заменяет ли экран бумажный мусхаф? Нет, современные советы фикха различают экран и бумажный мусхаф.'
      ],
      limits: 'Вкладка причин ниспослания скрыта для сур с третьей по восьмую до завершения сверки.',
      privacy: 'Счётчик азкаров и настройки тишины остаются исключительно на вашем устройстве.',
      tier: 'Бесплатно навсегда'
    }
  ];

  var SCREEN_HELP_DETAILS = {
    dashboard: {
      screenKey: 'dashboard',
      articleId: 'appearance-and-privacy',
      title: 'Главная панель дня',
      steps: [
        'Проверьте блок «На сегодня» — он подбирает чтения и зикры по времени суток.',
        'Нажмите «Продолжить чтение», чтобы вернуться к последнему открытому аяту.',
        'Открывайте быстрый доступ к Корану, тасбиху, библиотеке и поиску сверху.'
      ],
      example: 'Утром главная сразу предложит открыть утренние азкары или продолжить недочитанную суру.',
      tips: [
        'Тихую карточку напоминания можно скрыть до завтра одной кнопкой.',
        'Счётчик дня на главной обновляется сразу после нажатий в тасбихе.'
      ]
    },
    quran: {
      screenKey: 'quran',
      articleId: 'quran-reading',
      title: 'Коран (сто четырнадцать сур)',
      steps: [
        'Выберите суру из списка или введите номер и аят в поиске.',
        'Откройте суру для чтения, прослушивания, заучивания и тафсира.',
        'Включайте и отключайте перевод и подсветку правил чтения по своему вкусу.'
      ],
      example: 'Поиск «2:255» мгновенно открывает суру «Аль-Бакара» прямо на аяте аль-Курси.',
      tips: [
        'Кнопка «Тафсир» открывает толкование в нижней панели на телефоне или в соседней колонке на широком экране.',
        'Выученные суры можно отмечать для учёта прогресса.'
      ]
    },
    'read-mode': {
      screenKey: 'read-mode',
      articleId: 'read-mode-article',
      title: 'Крупный режим чтения',
      steps: [
        'Читайте аяты без лишних элементов интерфейса по всей ширине колонки.',
        'Переходите к нужному аяту через оглавление в верхней панели.',
        'Ставьте закладку на текущий аят нажатием на флажок вверху.'
      ],
      example: 'Используйте кнопки изменения размера шрифта на верхней панели для комфортного чтения вечером.',
      tips: [
        'Транскрипцию можно раскрывать только под нужным аятом или отключить совсем.',
        'При случайном удалении закладки нажмите «Отменить» на нижнем уведомлении.'
      ]
    },
    memorize: {
      screenKey: 'memorize',
      articleId: 'audio-memorize',
      title: 'Заучивание аятов',
      steps: [
        'Переключайте режим показа между полным текстом, подсказками и скрытым чтением.',
        'Открывайте слова по очереди, чтобы проверить память без подглядывания.',
        'Отмечайте аят как выученный и переходите к следующему кнопками внизу.'
      ],
      example: 'Включите режим скрытия слов, откройте только начало аята и произнесите продолжение по памяти.',
      tips: [
        'Полоса сверху показывает долю пройденных аятов в текущей суре.',
        'Кнопка сброса подсказок позволяет повторить связку с самого начала.'
      ]
    },
    path: {
      screenKey: 'path',
      articleId: 'smart-book-path',
      title: 'Умная книга («Путь»)',
      steps: [
        'Выберите настроение сердца, тему или введите слово в строку поиска.',
        'Откройте карточку и изучите связанные аяты, хадисы и дуа.',
        'Нажимайте на имена учёных и перекрёстные ссылки внутри текста.'
      ],
      example: 'Нажмите на состояние «Терпение», чтобы собрать аяты, мольбы и хадисы об этой теме на одном экране.',
      tips: [
        'Переключайте вкладки фильтрации, чтобы оставить только аяты, хадисы или дуа.',
        'Все связи работают полностью без интернета.'
      ]
    },
    library: {
      screenKey: 'library',
      articleId: 'library-collections',
      title: 'Библиотека: дуа, хадисы и рукья',
      steps: [
        'Переключайте верхние вкладки между дуа, хадисами и текстами защиты.',
        'Используйте строку поиска и фильтры, чтобы быстро найти нужный текст.',
        'Нажимайте звёздочку на карточке для быстрого доступа в избранном.'
      ],
      example: 'Включите фильтр «Только избранное», чтобы собрать личный список ежедневных мольб.',
      tips: [
        'Текст любой карточки удобно копировать одной кнопкой.',
        'Каждый хадис содержит указание на сборник.'
      ]
    },
    tasbih: {
      screenKey: 'tasbih',
      articleId: 'tasbih-and-calendar',
      title: 'Счётчик тасбиха',
      steps: [
        'Выберите готовый зикр из списка или добавьте свой кнопкой «+».',
        'Нажимайте в центр круга для подсчёта повторений.',
        'Коснитесь цели под большим числом, чтобы выбрать тридцать три, девяносто девять или сто.'
      ],
      example: 'Включите виброотклик прямо на кнопке под кругом, чтобы считать вслепую.',
      tips: [
        'При завершении круга приложение мягко перейдёт дальше, если включён автопереход.',
        'Дневную цель и вибрацию можно настроить и в Настройках.'
      ]
    },
    cal: {
      screenKey: 'cal',
      articleId: 'tasbih-and-calendar',
      title: 'Календарь и прогресс',
      steps: [
        'Просматривайте активность по дням в календаре месяца.',
        'Нажмите на любой день, чтобы увидеть подробную сводку зикров.',
        'Сверяйте прогресс по выученным сурам и закладкам.'
      ],
      example: 'Нажмите на отмеченный день в календаре — откроется подробная карточка всех поминаний за эту дату.',
      tips: [
        'Дневная цель помогает держать спокойный ритм без штрафов за пропуски.',
        'Историю можно выгрузить в таблицу для личного архива.'
      ]
    },
    settings: {
      screenKey: 'settings',
      articleId: 'backups-and-cloud',
      title: 'Настройки, копии и помощь',
      steps: [
        'Пользуйтесь строкой поиска сверху, чтобы сразу найти нужную настройку.',
        'Выбирайте тему оформления, размер арабского шрифта и параметры напоминаний.',
        'Регулярно сохраняйте локальный файл копии в блоке «Данные и копии».'
      ],
      example: 'Введите слово «тема» или «копия» в поиск вверху — остальные строки временно скроются.',
      tips: [
        'В блоке «Помощь и доверие» всегда можно заново открыть подсказки или знакомство с приложением.',
        'Кнопка «Источники и проверки» показывает все использованные издания и правила проверки.'
      ]
    }
  };

  var HELP_GLOSSARY = [
    {
      term: 'Умная книга («Путь»)',
      meaning: 'Раздел, который связывает аяты Корана, достоверные хадисы, мольбы, темы и имена учёных в единую карту переходов.'
    },
    {
      term: 'Режим чтения',
      meaning: 'Полноэкранный вид чтения суры с крупным шрифтом, быстрым оглавлением и закладками без посторонних блоков.'
    },
    {
      term: 'Таджвид',
      meaning: 'Встроенная цветовая и знаковая подсказка правил произношения при чтении Корана с кратким разбором под аятом.'
    },
    {
      term: 'Тафсир',
      meaning: 'Быстрый просмотр толкования аята: на телефоне открывается выдвижной панелью снизу, на планшетах и компьютерах — второй колонкой рядом с текстом суры.'
    },
    {
      term: 'Закладка',
      meaning: 'Личная отметка конкретного аята в суре для быстрого возврата и сохранения места чтения.'
    },
    {
      term: 'Тасбих',
      meaning: 'Счётчик поминаний с настраиваемой целью круга, дневной нормой и сохранением истории по датам.'
    },
    {
      term: 'Тихие часы',
      meaning: 'Выбранный вами ночной или дневной интервал, в который приложение не показывает карточки и браузерные уведомления.'
    },
    {
      term: 'Резервная копия',
      meaning: 'Файл с вашими настройками, закладками, выученными аятами и историей тасбиха. Священные тексты в файл не включаются.'
    },
    {
      term: 'Зашифрованная копия (E2EE)',
      meaning: 'Резервная копия, зашифрованная прямо на устройстве ключом AES-256-GCM с защитой паролем перед сохранением.'
    },
    {
      term: 'Обезличенная статистика',
      meaning: 'Общие счётчики посещения разделов без куки, адресов устройства и любых персональных сведений. Отключается в Настройках.'
    }
  ];

  var POPUP_CATALOG = [
    { id: 'confirmAsync', kind: 'dialog', title: 'Подтверждение действия (сброс, удаление, импорт, облако, разрешение)', source: 'js/app.js' },
    { id: 'openDay', kind: 'sheet', title: 'Сводка тасбиха за выбранную дату календаря', source: 'js/app.js' },
    { id: 'openScreenHelpSheet', kind: 'sheet', title: 'Кнопка «?» — справка по текущему экрану', source: 'js/components/help-center.js' },
    { id: 'openHelpCenter', kind: 'dialog', title: 'Экскурсия по Икра (статьи, что нового, словарь)', source: 'js/components/help-center.js' },
    { id: 'openWhatsNewModal', kind: 'sheet', title: 'Карточка «Что нового» после обновления', source: 'js/components/help-center.js' },
    { id: 'openPathIntroSheet', kind: 'sheet', title: 'Краткое введение в раздел «Путь»', source: 'js/components/guide.js' },
    { id: 'openCounterTargetSheet', kind: 'sheet', title: 'Выбор цели круга тасбиха', source: 'js/components/tasbih.js' },
    { id: 'openTafsirReader', kind: 'sheet', title: 'Крупное окно чтения тафсира', source: 'js/components/tafsir.js' },
    { id: 'previewAyahCitation', kind: 'sheet', title: 'Предпросмотр аята по ссылке из тафсира', source: 'js/components/tafsir.js' },
    { id: 'openScholarModal', kind: 'sheet', title: 'Карточка учёного и связанные материалы', source: 'js/components/scholar-modal.js' },
    { id: 'openTajweedGuide', kind: 'sheet', title: 'Справочник и разбор правил таджвида', source: 'js/components/reader.js' },
    { id: 'openSourcesTransparencyModal', kind: 'dialog', title: 'Источники и проверки текстов', source: 'js/components/share.js' },
    { id: 'openTextErrorReport', kind: 'dialog', title: 'Сообщить об ошибке в тексте', source: 'js/components/share.js' },
    { id: 'openShareAppModal', kind: 'sheet', title: 'Поделиться приложением и открытка', source: 'js/components/share.js' },
    { id: 'openWidgetsModal', kind: 'sheet', title: 'Карточки на главной и ярлыки на экран Домой', source: 'js/components/widgets.js' },
    { id: 'openPlatformCapabilitiesModal', kind: 'dialog', title: 'Таблица возможностей устройства и браузера', source: 'js/components/settings.js' },
    { id: '_promptCorruptedRecoveryIfNeeded', kind: 'dialog', title: 'Восстановление данных после сбоя хранения', source: 'js/app.js' }
  ];

  var _hcState = {
    tab: 'articles',
    category: 'Все',
    query: '',
    articleId: ''
  };

  function _esc(v) {
    if (typeof escapeHtml === 'function') return escapeHtml(v);
    if (typeof esc === 'function') return esc(v);
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _countWords(text) {
    var s = String(text || '').trim();
    if (!s) return 0;
    return s.split(/\s+/).filter(Boolean).length;
  }

  function getArticleWordCount(article) {
    if (!article) return 0;
    var parts = [
      article.title,
      article.what,
      (article.steps || []).join(' '),
      article.example || '',
      (article.tips || []).join(' '),
      (article.faq || []).join(' '),
      article.limits || '',
      article.privacy || '',
      article.tier || ''
    ];
    return _countWords(parts.join(' '));
  }

  function getArticleForFeature(featureId) {
    var fid = String(featureId || '').trim();
    return HELP_ARTICLES.find(function (a) {
      return Array.isArray(a.featureIds) && a.featureIds.indexOf(fid) !== -1;
    }) || null;
  }

  function getArticleForScreen(screenKey) {
    var key = String(screenKey || '').trim();
    var detail = SCREEN_HELP_DETAILS[key];
    if (detail && detail.articleId) {
      var byId = HELP_ARTICLES.find(function (a) { return a.id === detail.articleId; });
      if (byId) return byId;
    }
    return HELP_ARTICLES.find(function (a) { return a.screenKey === key; }) || HELP_ARTICLES[0];
  }

  function validateHelpCoverage(requiredFeatureIds, requiredScreens) {
    var errors = [];
    var fIds = Array.isArray(requiredFeatureIds) ? requiredFeatureIds : [
      'F01','F02','F03','F04','F05','F06','F07','F08','F09','F10','F11','F12','F13','F14','F15','F16','F17'
    ];
    var sKeys = Array.isArray(requiredScreens) ? requiredScreens : [
      'dashboard','quran','read-mode','memorize','path','library','tasbih','cal','settings'
    ];

    fIds.forEach(function (fid) {
      if (!getArticleForFeature(fid)) {
        errors.push('Missing Help article for feature ' + fid);
      }
    });

    sKeys.forEach(function (sk) {
      if (!SCREEN_HELP_DETAILS[sk]) {
        errors.push('Missing screen help detail for ' + sk);
      }
      if (typeof IqraArchitecture !== 'undefined' && IqraArchitecture.SCREEN_GUIDES && !IqraArchitecture.SCREEN_GUIDES[sk]) {
        errors.push('Missing SCREEN_GUIDES entry for ' + sk);
      }
    });

    HELP_ARTICLES.forEach(function (a) {
      var wc = getArticleWordCount(a);
      if (wc > 300) {
        errors.push('Help article "' + a.id + '" exceeds 300 words (' + wc + ')');
      }
      if (!Array.isArray(a.steps) || a.steps.length < 3 || a.steps.length > 5) {
        errors.push('Help article "' + a.id + '" must have 3-5 steps');
      }
      (a.steps || []).forEach(function (st, i) {
        var sw = _countWords(st);
        if (sw > 25) {
          errors.push('Help article "' + a.id + '" step ' + (i + 1) + ' exceeds 25 words (' + sw + ')');
        }
      });
      var blob = [a.title, a.what, (a.steps || []).join(' '), a.example, (a.tips || []).join(' '), a.limits, a.privacy].join(' ');
      if (/\b(?:S|M|L|XL)\b/.test(blob) || /\bМоно\b/.test(blob)) {
        errors.push('Help article "' + a.id + '" contains forbidden label S/M/L or Моно');
      }
    });

    return { ok: errors.length === 0, errors: errors };
  }

  function _renderArticleDetailHtml(article) {
    if (!article) return '';
    var stepsHtml = (article.steps || []).map(function (st, idx) {
      return '<li class="hc-step"><span class="pis-badge" aria-hidden="true">' + (idx + 1) + '</span><span>' + _esc(st) + '</span></li>';
    }).join('');
    var tipsHtml = (article.tips || []).map(function (tip) {
      return '<li>' + _esc(tip) + '</li>';
    }).join('');
    var faqHtml = (article.faq || []).map(function (q) {
      return '<p class="hc-block-text">' + _esc(q) + '</p>';
    }).join('');
    return '<div class="hc-article-view">' +
      '<button type="button" class="btn secondary btn-inline hc-back-btn" data-click=\'[["openHelpArticle",""]]\'>' +
        '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-arrow-left"/></svg><span>Все статьи</span>' +
      '</button>' +
      '<h3 class="hc-article-title">' + _esc(article.title) + '</h3>' +
      '<div class="hc-block"><div class="hc-block-lbl">Что это</div><p class="hc-block-text">' + _esc(article.what) + '</p></div>' +
      '<div class="hc-block"><div class="hc-block-lbl">Как пользоваться</div><ol class="hc-steps">' + stepsHtml + '</ol></div>' +
      (article.example ? '<div class="hc-block hc-example-box"><div class="hc-block-lbl">Пример</div><p class="hc-block-text">' + _esc(article.example) + '</p></div>' : '') +
      (tipsHtml ? '<div class="hc-block"><div class="hc-block-lbl">Советы</div><ul class="hc-tips-list">' + tipsHtml + '</ul></div>' : '') +
      (faqHtml ? '<div class="hc-block"><div class="hc-block-lbl">Частые вопросы</div>' + faqHtml + '</div>' : '') +
      '<div class="hc-block"><div class="hc-block-lbl">Ограничения</div><p class="hc-block-text">' + _esc(article.limits) + '</p></div>' +
      '<div class="hc-block"><div class="hc-block-lbl">Что хранится и приватность</div><p class="hc-block-text">' + _esc(article.privacy) + '</p></div>' +
      '<div class="hc-tier-pill">Условия доступа: ' + _esc(article.tier) + '</div>' +
    '</div>';
  }

  function _renderHelpBodyHtml() {
    var q = String(_hcState.query || '').trim().toLowerCase();
    var tab = _hcState.tab || 'articles';

    var tabsHtml =
      '<div class="hc-tabs" role="tablist" aria-label="Разделы экскурсии по Икра">' +
        '<button type="button" class="filter-chip' + (tab === 'articles' ? ' active' : '') + '" role="tab" aria-selected="' + (tab === 'articles') + '" data-click=\'[["selectHelpCategory","tab:articles"]]\'>Инструкции</button>' +
        '<button type="button" class="filter-chip' + (tab === 'glossary' ? ' active' : '') + '" role="tab" aria-selected="' + (tab === 'glossary') + '" data-click=\'[["selectHelpCategory","tab:glossary"]]\'>Слова и обозначения</button>' +
        '<button type="button" class="filter-chip' + (tab === 'whatsnew' ? ' active' : '') + '" role="tab" aria-selected="' + (tab === 'whatsnew') + '" data-click=\'[["selectHelpCategory","tab:whatsnew"]]\'>Что нового</button>' +
      '</div>';

    var bodyHtml = '';
    if (tab === 'articles' && _hcState.articleId) {
      var art = HELP_ARTICLES.find(function (a) { return a.id === _hcState.articleId; });
      if (art) {
        return tabsHtml + _renderArticleDetailHtml(art);
      }
    }

    if (tab === 'whatsnew') {
      var itemsHtml = WHATS_NEW_ITEMS.map(function (it, idx) {
        return '<li class="hc-step"><span class="pis-badge" aria-hidden="true">' + (idx + 1) + '</span><span>' + _esc(it) + '</span></li>';
      }).join('');
      bodyHtml =
        '<div class="hc-whatsnew">' +
          '<div class="hc-block-lbl">Обновление приложения</div>' +
          '<ol class="hc-steps">' + itemsHtml + '</ol>' +
          '<div class="hc-footer-actions">' +
            '<button type="button" class="btn secondary btn-inline" data-click=\'[["closeModal"],["startOnboarding"]]\'>Повторить знакомство</button>' +
            '<button type="button" class="btn secondary btn-inline" data-click=\'[["resetAllScreenGuides"]]\'>Включить подсказки</button>' +
          '</div>' +
        '</div>';
      return tabsHtml + bodyHtml;
    }

    if (tab === 'glossary') {
      var filteredTerms = HELP_GLOSSARY.filter(function (g) {
        if (!q) return true;
        return g.term.toLowerCase().indexOf(q) !== -1 || g.meaning.toLowerCase().indexOf(q) !== -1;
      });
      var searchBox =
        '<div class="hc-search-wrap">' +
          '<label class="settings-search-label" for="help-center-search">' +
            '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-search"/></svg>' +
            '<input id="help-center-search" type="search" value="' + _esc(_hcState.query) + '" placeholder="Поиск по словарю…" aria-label="Поиск по словарю" data-input=\'[["filterHelpCenter",{"$":"value"}]]\' autocomplete="off">' +
          '</label>' +
        '</div>';
      var listHtml = filteredTerms.length
        ? '<div class="hc-glossary-list">' + filteredTerms.map(function (g) {
            return '<div class="hc-glossary-item"><div class="hc-glossary-term">' + _esc(g.term) + '</div><div class="hc-glossary-def">' + _esc(g.meaning) + '</div></div>';
          }).join('') + '</div>'
        : (typeof renderEmptyStateHtml === 'function'
            ? renderEmptyStateHtml({ title: 'Термин не найден', subtitle: 'Попробуйте другое слово или очистите строку поиска.' })
            : '<p class="muted-copy">Ничего не найдено.</p>');
      return tabsHtml + searchBox + listHtml;
    }

    // Default: Articles list
    var categories = ['Все', 'Чтение', 'Путь и библиотека', 'Практика', 'Настройки и данные'];
    var catHtml = '<div class="hc-cats">' + categories.map(function (c) {
      var active = (_hcState.category === c) ? ' active' : '';
      return '<button type="button" class="filter-chip' + active + '" data-click=\'[["selectHelpCategory",' + JSON.stringify(c) + ']]\'>' + _esc(c) + '</button>';
    }).join('') + '</div>';

    var searchHtml =
      '<div class="hc-search-wrap">' +
        '<label class="settings-search-label" for="help-center-search">' +
          '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-search"/></svg>' +
          '<input id="help-center-search" type="search" value="' + _esc(_hcState.query) + '" placeholder="Найти инструкцию…" aria-label="Поиск по инструкциям" data-input=\'[["filterHelpCenter",{"$":"value"}]]\' autocomplete="off">' +
        '</label>' +
      '</div>';

    var matched = HELP_ARTICLES.filter(function (a) {
      if (!q && _hcState.category !== 'Все' && a.category !== _hcState.category) return false;
      if (!q) return true;
      var hay = (a.title + ' ' + a.what + ' ' + (a.steps || []).join(' ') + ' ' + (a.tips || []).join(' ')).toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    var cardsHtml = matched.length
      ? '<div class="hc-cards">' + matched.map(function (a) {
          return '<button type="button" class="hc-card" data-click=\'[["openHelpArticle",' + JSON.stringify(a.id) + ']]\'>' +
            '<div class="hc-card-cat">' + _esc(a.category) + '</div>' +
            '<div class="hc-card-title">' + _esc(a.title) + '</div>' +
            '<div class="hc-card-sub">' + _esc(a.what) + '</div>' +
          '</button>';
        }).join('') + '</div>'
      : (typeof renderEmptyStateHtml === 'function'
          ? renderEmptyStateHtml({ title: 'Инструкция не найдена', subtitle: 'Измените запрос или выберите вкладку «Все».' })
          : '<p class="muted-copy">Инструкция не найдена.</p>');

    var actionsHtml =
      '<div class="hc-footer-actions">' +
        '<button type="button" class="btn secondary btn-inline" data-click=\'[["closeModal"],["startOnboarding"]]\'>Как устроено приложение</button>' +
        '<button type="button" class="btn secondary btn-inline" data-click=\'[["resetAllScreenGuides"]]\'>Показать подсказки снова</button>' +
      '</div>';

    return tabsHtml + searchHtml + catHtml + cardsHtml + actionsHtml;
  }

  function _rerenderHelpModalBody() {
    var body = document.getElementById('hc-modal-body');
    if (!body) return;
    var activeIdBefore = (typeof document !== 'undefined' && document.activeElement) ? document.activeElement.id : '';
    var selStart = (activeIdBefore === 'help-center-search' && document.activeElement.selectionStart != null)
      ? document.activeElement.selectionStart
      : null;
    body.innerHTML = _renderHelpBodyHtml();
    if (activeIdBefore === 'help-center-search') {
      var inp = document.getElementById('help-center-search');
      if (inp && typeof inp.focus === 'function') {
        inp.focus();
        if (selStart !== null && typeof inp.setSelectionRange === 'function') {
          try { inp.setSelectionRange(selStart, selStart); } catch (e) {}
        }
      }
    }
  }

  function openHelpCenter(opts) {
    if (typeof showModal !== 'function') return;
    var o = (opts && typeof opts === 'object') ? opts : {};
    _hcState.tab = o.tab || 'articles';
    _hcState.category = o.category || 'Все';
    _hcState.query = typeof o.query === 'string' ? o.query : '';
    _hcState.articleId = typeof o.articleId === 'string' ? o.articleId : '';

    var html =
      '<div class="modal-head">' +
        '<div>' +
          '<div class="modal-kicker">Знакомство с разделами и возможностями</div>' +
          '<h2 class="modal-title">Экскурсия по Икра</h2>' +
        '</div>' +
        '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
      '<div id="hc-modal-body" class="hc-modal-body">' + _renderHelpBodyHtml() + '</div>';

    showModal(html, { className: 'help-center-modal' });
  }

  function selectHelpCategory(val) {
    var v = String(val || 'Все');
    if (v.indexOf('tab:') === 0) {
      _hcState.tab = v.slice(4) || 'articles';
      _hcState.articleId = '';
    } else {
      _hcState.tab = 'articles';
      _hcState.category = v;
      _hcState.articleId = '';
    }
    _rerenderHelpModalBody();
  }

  function filterHelpCenter(val) {
    _hcState.query = String(val || '');
    _hcState.articleId = '';
    _rerenderHelpModalBody();
  }

  function openHelpArticle(articleId) {
    _hcState.tab = 'articles';
    _hcState.articleId = String(articleId || '');
    if (!document.getElementById('hc-modal-body')) {
      openHelpCenter({ tab: 'articles', articleId: _hcState.articleId });
      return;
    }
    _rerenderHelpModalBody();
  }

  function openScreenHelpSheet(screenKey) {
    if (typeof showModal !== 'function') return;
    var key = String(screenKey || 'dashboard');
    var detail = SCREEN_HELP_DETAILS[key] || SCREEN_HELP_DETAILS.dashboard;
    var stepsHtml = (detail.steps || []).slice(0, 5).map(function (st, idx) {
      return '<li class="path-intro-step">' +
        '<span class="pis-badge" aria-hidden="true">' + (idx + 1) + '</span>' +
        '<span class="pis-text">' + _esc(st) + '</span>' +
      '</li>';
    }).join('');
    var tipsHtml = (detail.tips || []).slice(0, 3).map(function (tip) {
      return '<li>' + _esc(tip) + '</li>';
    }).join('');
    var hasSlot = typeof document !== 'undefined' && !!document.getElementById('guide-slot-' + key);
    var articleId = detail.articleId || 'quran-reading';

    var html =
      '<div class="modal-head">' +
        '<div>' +
          '<div class="modal-kicker">Как пользоваться этим экраном</div>' +
          '<h2 class="modal-title">' + _esc(detail.title) + '</h2>' +
        '</div>' +
        '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
      '<div class="modal-body-pad">' +
        '<ol class="path-intro-steps">' + stepsHtml + '</ol>' +
        (detail.example
          ? '<div class="shs-example"><div class="hc-block-lbl">Пример</div><p class="hc-block-text">' + _esc(detail.example) + '</p></div>'
          : '') +
        (tipsHtml
          ? '<div class="shs-tips"><div class="hc-block-lbl">Советы</div><ul class="hc-tips-list">' + tipsHtml + '</ul></div>'
          : '') +
        '<div class="shs-actions">' +
          '<button type="button" class="btn" data-click=\'[["openHelpArticle",' + JSON.stringify(articleId) + ']]\'>Открыть полную статью</button>' +
          (hasSlot
            ? '<button type="button" class="btn secondary" data-click=\'[["closeModal"],["toggleScreenGuide",' + JSON.stringify(key) + ',"card"]]\'>Подсказка на экране</button>'
            : '') +
          '<button type="button" class="btn secondary" data-click=\'[["openHelpCenter"]]\'>Вся Экскурсия по Икра</button>' +
        '</div>' +
      '</div>';

    showModal(html, { variant: 'sheet', className: 'screen-help-sheet' });
  }

  function openWhatsNewModal(opts) {
    if (typeof showModal !== 'function') return;
    var o = (opts && typeof opts === 'object') ? opts : {};
    if (typeof state !== 'undefined' && state && state.settings) {
      state.settings.seenWhatsNewVersion = WHATS_NEW_VERSION;
      if (typeof saveNow === 'function') saveNow();
      else if (typeof save === 'function') save();
    }
    var itemsHtml = WHATS_NEW_ITEMS.map(function (it, idx) {
      return '<li class="path-intro-step">' +
        '<span class="pis-badge" aria-hidden="true">' + (idx + 1) + '</span>' +
        '<span class="pis-text">' + _esc(it) + '</span>' +
      '</li>';
    }).join('');
    var html =
      '<div class="modal-head">' +
        '<div>' +
          '<div class="modal-kicker">Обновление приложения</div>' +
          '<h2 class="modal-title">Что нового</h2>' +
        '</div>' +
        '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
      '<div class="modal-body-pad">' +
        '<ol class="path-intro-steps">' + itemsHtml + '</ol>' +
        '<div class="shs-actions">' +
          '<button type="button" class="btn" data-click=\'[["closeModal"]]\'>Понятно</button>' +
          '<button type="button" class="btn secondary" data-click=\'[["openHelpCenter"]]\'>Открыть Экскурсию по Икра</button>' +
        '</div>' +
      '</div>';
    showModal(html, { variant: 'sheet', className: 'screen-help-sheet whats-new-sheet', uninitiated: !!o.uninitiated });
  }

  function maybeShowWhatsNewOnBoot() {
    if (typeof state === 'undefined' || !state || !state.migrations || !state.migrations.onboarded) return false;
    if (!state.settings) return false;
    if (state.settings.seenWhatsNewVersion === '__onboarded_current__' ||
        (typeof window !== 'undefined' && window.__iqraJustFinishedOnboarding)) {
      state.settings.seenWhatsNewVersion = WHATS_NEW_VERSION;
      if (typeof saveNow === 'function') saveNow();
      else if (typeof save === 'function') save();
      return false;
    }
    if (typeof location !== 'undefined') {
      if (/[?&]autostart=1(?:&|$)/.test(location.search || '')) return false;
      if (location.hash && (location.hash.indexOf('#/ui-kit') === 0 || location.hash.indexOf('#/uikit') === 0)) return false;
    }
    if (state.settings.seenWhatsNewVersion === WHATS_NEW_VERSION) return false;
    if (state.settings.lastScreenContext && state.settings.lastScreenContext.readOpen) return false;
    if (typeof document !== 'undefined') {
      var bg = document.getElementById('modal-bg');
      var ob = document.getElementById('onboarding');
      var rm = document.getElementById('read-mode');
      var mm = document.getElementById('memorize-mode');
      if ((bg && bg.classList.contains('active')) ||
          (ob && ob.classList.contains('active')) ||
          (rm && rm.classList.contains('active')) ||
          (mm && mm.classList.contains('active'))) return false;
    }
    openWhatsNewModal({ uninitiated: true });
    return true;
  }

  var api = {
    WHATS_NEW_VERSION: WHATS_NEW_VERSION,
    WHATS_NEW_ITEMS: WHATS_NEW_ITEMS,
    HELP_ARTICLES: HELP_ARTICLES,
    SCREEN_HELP_DETAILS: SCREEN_HELP_DETAILS,
    HELP_GLOSSARY: HELP_GLOSSARY,
    POPUP_CATALOG: POPUP_CATALOG,
    getArticleWordCount: getArticleWordCount,
    getArticleForFeature: getArticleForFeature,
    getArticleForScreen: getArticleForScreen,
    validateHelpCoverage: validateHelpCoverage,
    openHelpCenter: openHelpCenter,
    selectHelpCategory: selectHelpCategory,
    filterHelpCenter: filterHelpCenter,
    openHelpArticle: openHelpArticle,
    openScreenHelpSheet: openScreenHelpSheet,
    openWhatsNewModal: openWhatsNewModal,
    maybeShowWhatsNewOnBoot: maybeShowWhatsNewOnBoot
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.IqraHelp = api;
  root.openHelpCenter = openHelpCenter;
  root.selectHelpCategory = selectHelpCategory;
  root.filterHelpCenter = filterHelpCenter;
  root.openHelpArticle = openHelpArticle;
  root.openScreenHelpSheet = openScreenHelpSheet;
  root.openWhatsNewModal = openWhatsNewModal;
  root.maybeShowWhatsNewOnBoot = maybeShowWhatsNewOnBoot;
})(typeof globalThis !== 'undefined' ? globalThis : this);
