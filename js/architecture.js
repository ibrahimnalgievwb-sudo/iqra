"use strict";

/* ============================================================
   ARCHITECTURE.JS — Модульная архитектура под развитие «Икра» и «Икра+»
   Чистый UMD-модуль: работает и в браузере, и в Node.js тестах.
   Гарантия: весь базовый Коран (114 сур), таджвид, тафсиры, хадисы,
   дуа, тасбих, Умная книга и базовые календарь/синхронизация — навсегда бесплатны.
   ============================================================ */

(function (root) {
  var TIERS = {
    FREE: 'free',
    IQRA_PLUS: 'iqra_plus',
    ACADEMY: 'academy'
  };

  var CAPABILITIES = [
    {
      id: 'quran_full',
      tier: TIERS.FREE,
      available: true,
      title: 'Весь Священный Коран (114 сур)',
      summary: 'Мединский мусхаф (Усмани) и перевод смыслов Э. Кулиева офлайн и бесплатно.'
    },
    {
      id: 'tajweed_offline',
      tier: TIERS.FREE,
      available: true,
      title: 'Офлайн-таджвид и справка по правилам',
      summary: 'Цветовая разметка правил Хафс ‘ан ‘Асым и разбор каждого аята без сети.'
    },
    {
      id: 'tafsir_hadith',
      tier: TIERS.FREE,
      available: true,
      title: 'Тафсиры, хадисы, дуа и рукия',
      summary: 'Проверенные толкования аятов, достоверные предания, утренние и вечерние азкары.'
    },
    {
      id: 'smart_book',
      tier: TIERS.FREE,
      available: true,
      title: 'Умная книга («Путь»)',
      summary: 'Смысловые связи между аятами, хадисами, дуа, темами и состояниями души.'
    },
    {
      id: 'tasbih_dua',
      tier: TIERS.FREE,
      available: true,
      title: 'Тасбих, закладки и избранное',
      summary: 'Счётчик поминаний, дневные цели, закладки на аятах и прогресс чтения.'
    },
    {
      id: 'prayer_hijri',
      tier: TIERS.FREE,
      available: true,
      title: 'Исламский календарь (Хиджра)',
      summary: 'Исламский календарь, памятные даты и спокойные напоминания с экспортом в .ics.'
    },
    {
      id: 'sync_basic',
      tier: TIERS.FREE,
      available: true,
      title: 'Локальный бэкап и базовая синхронизация',
      summary: 'Экспорт/импорт прогресса в JSON без передачи или дублирования священных текстов.'
    },

    {
      id: 'arabic_tajweed_course',
      tier: TIERS.IQRA_PLUS,
      available: true,
      title: 'Обучение чтению Корана и арабскому языку с нуля',
      summary: 'Пошаговый интерактивный курс с азов: алфавит, соединение букв, огласовки, махаридж и практика таджвида (отдельно от бесплатной подсветки таджвида в Коране).'
    },
    {
      id: 'hifz',
      tier: TIERS.IQRA_PLUS,
      available: true,
      title: 'Тренер заучивания (Хифз)',
      summary: 'Карточки интервального повторения, статистика запоминания аятов и персональные планы по заучиванию.'
    },
    {
      id: 'planner',
      tier: TIERS.IQRA_PLUS,
      available: true,
      title: 'Персональный планировщик (Planner)',
      summary: 'Гибкое расписание чтения Корана по джузам и дням, трекинг привычек чтения и зикров без давления и штрафных серий.'
    },
    {
      id: 'qada_tracker',
      tier: TIERS.IQRA_PLUS,
      available: true,
      title: 'Интеллектуальный календарь и трекер долгов (Када)',
      summary: 'Учёт пропущенных намазов (Фаджр, Зухр, Аср, Магриб, Иша) и дней поста с планом восполнения на месяц и импортом/экспортом.'
    },
    {
      id: 'sunnah_fasts',
      tier: TIERS.IQRA_PLUS,
      available: true,
      title: 'Посты Сунны и исламские памятные даты',
      summary: 'Напоминания и расчёт серединных лунных дней (Айям аль-Бид — 13, 14, 15 числа), постов по понедельникам и четвергам, дней Арафа, Ашура и праздников со справками.'
    },
    {
      id: 'prophets_encyclopedia',
      tier: TIERS.IQRA_PLUS,
      available: false,
      title: 'Энциклопедия пророков и аятов',
      summary: 'Сравнительные таблицы пророков (Ислам и Библия), каталог аятов с тафсирами (классический тафсир Ибн Касира и смысловой перевод Э. Кулиева) и исключительно достоверные хадисы (сахих и хасан) с указанием точного источника.'
    },
    {
      id: 'diary',
      tier: TIERS.IQRA_PLUS,
      available: true,
      title: 'Личный духовный дневник',
      summary: 'Приватные заметки и размышления над аятами и дуа с личным архивом.'
    },
    {
      id: 'extended_progress',
      tier: TIERS.IQRA_PLUS,
      available: true,
      title: 'Расширенный прогресс и аналитика чтения',
      summary: 'Глубокая аналитика, графики активности и детальные срезы по сурам и темам без геймификации.'
    },
    {
      id: 'cloud_sync',
      tier: TIERS.IQRA_PLUS,
      available: true,
      title: 'Облачная синхронизация и расширенный бэкап',
      summary: 'Расширенные опции зашифрованного резервного копирования и синхронизации данных между устройствами (базовая синхронизация остаётся бесплатной).'
    },

    {
      id: 'academy',
      tier: TIERS.ACADEMY,
      available: false,
      title: 'Академия Корана',
      summary: 'Углублённые учебные модули (в проработке).'
    }
  ];

  var CAPABILITY_MAP = {};
  CAPABILITIES.forEach(function (c) { CAPABILITY_MAP[c.id] = c; });

  function getCapability(capId) {
    return CAPABILITY_MAP[capId] || null;
  }

  function listCapabilities(tierFilter) {
    return CAPABILITIES.filter(function (c) {
      return !tierFilter || c.tier === tierFilter;
    }).map(function (c) { return Object.assign({}, c); });
  }

  function hasCapability(entitlement, capId) {
    var cap = getCapability(capId);
    if (!cap) return false;
    if (cap.tier === TIERS.FREE) return true; // Гарантия Free Forever
    if (cap.tier === TIERS.ACADEMY) return false; // Академия отложена
    if (!entitlement || typeof entitlement !== 'object') return false;
    if (entitlement.verifiedBy !== 'server') return false;
    if (entitlement.active !== true) return false;
    if (entitlement.tier !== TIERS.IQRA_PLUS) return false;
    if (entitlement.expiresAt && Number(entitlement.expiresAt) <= Date.now()) return false;
    return true;
  }

  var IqraEntitlements = {
    createFreeEntitlement: function (reason) {
      return {
        tier: TIERS.FREE,
        active: true,
        verifiedBy: 'default',
        source: reason || 'free_forever',
        expiresAt: null
      };
    },
    parseServerReceipt: function (raw, nowMs) {
      var now = typeof nowMs === 'number' ? nowMs : Date.now();
      if (!raw || typeof raw !== 'object') {
        return IqraEntitlements.createFreeEntitlement('invalid_payload');
      }
      if (raw.verifiedBy !== 'server' || typeof raw.signature !== 'string' || raw.signature.trim().length < 16) {
        return IqraEntitlements.createFreeEntitlement('unverified_client_rejected');
      }
      if (raw.active !== true || raw.tier !== TIERS.IQRA_PLUS) {
        return IqraEntitlements.createFreeEntitlement('inactive_or_free');
      }
      var exp = raw.expiresAt != null ? Number(raw.expiresAt) : null;
      if (exp !== null && (!Number.isFinite(exp) || exp <= now)) {
        return IqraEntitlements.createFreeEntitlement('expired_receipt');
      }
      return {
        tier: TIERS.IQRA_PLUS,
        active: true,
        verifiedBy: 'server',
        receiptId: typeof raw.receiptId === 'string' ? raw.receiptId : '',
        expiresAt: exp,
        source: 'server_verified'
      };
    }
  };

  function _pickLatestTimestamped(a, b) {
    var aTs = a && typeof a.ts === 'number' ? a.ts : 0;
    var bTs = b && typeof b.ts === 'number' ? b.ts : 0;
    if (bTs > aTs) return Object.assign({}, b);
    if (aTs > 0 || a) return Object.assign({}, a);
    return null;
  }

  var IqraSync = {
    SNAPSHOT_SCHEMA: 3,
    extractUserSnapshot: function (appState) {
      var st = appState && typeof appState === 'object' ? appState : {};
      var progress = {};
      if (st.quranProgress && typeof st.quranProgress === 'object') {
        Object.keys(st.quranProgress).forEach(function (id) {
          var p = st.quranProgress[id];
          if (p && p.learned) progress[id] = { learned: true, learnedAt: String(p.learnedAt || '') };
        });
      }
      if (Array.isArray(st.quran)) {
        st.quran.forEach(function (q) {
          if (q && q.id && q.learned) {
            progress[q.id] = { learned: true, learnedAt: String(q.learnedAt || '') };
          }
        });
      }
      var s = st.settings && typeof st.settings === 'object' ? st.settings : {};
      var customTasbihMap = new Map();
      if (Array.isArray(st.customTasbihs)) {
        st.customTasbihs.forEach(function (t) {
          if (t && t.id) customTasbihMap.set(t.id, Object.assign({}, t));
        });
      }
      if (Array.isArray(st.tasbihs)) {
        st.tasbihs.forEach(function (t) {
          if (t && t.id && t.custom === true) customTasbihMap.set(t.id, Object.assign({}, t));
        });
      }
      var customTasbihs = Array.from(customTasbihMap.values());
      return {
        schema: IqraSync.SNAPSHOT_SCHEMA,
        updatedAt: Number(st.updatedAt || Date.now()),
        quranProgress: progress,
        favorites: Array.isArray(st.favorites) ? st.favorites.slice() : [],
        bookmarks: Array.isArray(st.bookmarks) ? st.bookmarks.map(function (b) { return Object.assign({}, b); }) : [],
        history: st.history && typeof st.history === 'object' ? JSON.parse(JSON.stringify(st.history)) : {},
        errorReports: Array.isArray(st.errorReports) ? st.errorReports.slice(0, 20).map(function (r) { return Object.assign({}, r); }) : [],
        srsCards: (st.srsCards && typeof st.srsCards === 'object' && !Array.isArray(st.srsCards)) ? Object.assign({}, st.srsCards) : {},
        tadabburNotes: (st.tadabburNotes && typeof st.tadabburNotes === 'object' && !Array.isArray(st.tadabburNotes)) ? Object.assign({}, st.tadabburNotes) : {},
        hifzWeakSpots: (st.hifzWeakSpots && typeof st.hifzWeakSpots === 'object' && !Array.isArray(st.hifzWeakSpots)) ? JSON.parse(JSON.stringify(st.hifzWeakSpots)) : {},
        qadaTracker: (st.qadaTracker && typeof st.qadaTracker === 'object' && !Array.isArray(st.qadaTracker)) ? Object.assign({ fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0, fast: 0, dailyTarget: 5, updatedAt: 0 }, st.qadaTracker) : { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0, fast: 0, dailyTarget: 5, updatedAt: 0 },
        courseProgress: (st.courseProgress && typeof st.courseProgress === 'object' && !Array.isArray(st.courseProgress)) ? JSON.parse(JSON.stringify(st.courseProgress)) : { completedLessons: [], quizScores: {}, updatedAt: 0 },
        spiritualDiary: Array.isArray(st.spiritualDiary) ? st.spiritualDiary.slice(0, 200).map(function (e) { return Object.assign({}, e); }) : [],
        diaryPinHash: typeof st.diaryPinHash === 'string' ? st.diaryPinHash.slice(0, 200) : '',
        customTasbihs: customTasbihs,
        settings: {
          theme: s.theme || 'auto',
          arFont: (s.arFont === 'noto' || s.arFont === 'amiri' || s.arFont === 'uthmanic') ? s.arFont : 'uthmanic',
          quranTranslator: s.quranTranslator === 'abuadel' ? 'abuadel' : 'kuliev',
          arSize: typeof s.arSize === 'number' ? s.arSize : 1,
          dailyGoal: typeof s.dailyGoal === 'number' ? s.dailyGoal : 100,
          autoNext: typeof s.autoNext === 'boolean' ? s.autoNext : true,
          wakeLock: typeof s.wakeLock === 'boolean' ? s.wakeLock : true,
          vibrate: typeof s.vibrate === 'boolean' ? s.vibrate : true,
          goalNotify: typeof s.goalNotify === 'boolean' ? s.goalNotify : false,
          badgeNotify: !!s.badgeNotify,
          tajweedMode: !!s.tajweedMode,
          lastRead: s.lastRead ? Object.assign({}, s.lastRead) : null,
          readScrolls: Object.assign({}, s.readScrolls || {}),
          readAyah: Object.assign({}, s.readAyah || {}),
          seenGuides: Object.assign({}, s.seenGuides || {}),
          seenWhatsNewVersion: (typeof s.seenWhatsNewVersion === 'string' && /^[a-zA-Z0-9._-]{0,24}$/.test(s.seenWhatsNewVersion)) ? s.seenWhatsNewVersion : '',
          prayerPrefs: Object.assign({}, s.prayerPrefs || {}),
          readerPrefs: Object.assign({}, s.readerPrefs || {}),
          syncPrefs: Object.assign({}, s.syncPrefs || {}),
          khatmPlan: (s.khatmPlan && typeof s.khatmPlan === 'object') ? JSON.parse(JSON.stringify(s.khatmPlan)) : null,
          adabPrefs: (s.adabPrefs && typeof s.adabPrefs === 'object') ? Object.assign({}, s.adabPrefs) : null,
          smartReminders: s.smartReminders && typeof s.smartReminders === 'object' ? Object.assign({}, s.smartReminders) : null,
          retentionPrefs: s.retentionPrefs && typeof s.retentionPrefs === 'object' ? Object.assign({}, s.retentionPrefs) : null,
          myDhikrPrefs: s.myDhikrPrefs && typeof s.myDhikrPrefs === 'object' ? Object.assign({}, s.myDhikrPrefs) : null,
          updatedAt: Number(s.updatedAt || st.updatedAt || 0)
        }
      };
    },
    mergeUserSnapshots: function (localSnap, remoteSnap) {
      var a = IqraSync.extractUserSnapshot(localSnap || {});
      var b = IqraSync.extractUserSnapshot(remoteSnap || {});

      var progress = {};
      [a.quranProgress, b.quranProgress].forEach(function (src) {
        Object.keys(src || {}).forEach(function (id) {
          var item = src[id];
          if (!item || !item.learned) return;
          var prev = progress[id];
          if (!prev) {
            progress[id] = { learned: true, learnedAt: String(item.learnedAt || '') };
          } else {
            var nextDate = (item.learnedAt || '') > (prev.learnedAt || '') ? item.learnedAt : prev.learnedAt;
            progress[id] = { learned: true, learnedAt: String(nextDate || '') };
          }
        });
      });

      var favSet = new Set();
      var favorites = [];
      (a.favorites || []).concat(b.favorites || []).forEach(function (id) {
        if (typeof id === 'string' && id && !favSet.has(id)) {
          favSet.add(id);
          favorites.push(id);
        }
      });

      var bmByKey = new Map();
      (a.bookmarks || []).concat(b.bookmarks || []).forEach(function (bm) {
        if (!bm || !bm.quranId) return;
        var idx = Number.isFinite(Number(bm.ayahIdx)) ? Number(bm.ayahIdx) : 0;
        var key = bm.quranId + ':' + idx;
        var prev = bmByKey.get(key);
        if (!prev || Number(bm.ts || 0) >= Number(prev.ts || 0)) {
          bmByKey.set(key, Object.assign({}, bm, { ayahIdx: idx }));
        }
      });
      var bookmarks = Array.from(bmByKey.values()).sort(function (x, y) {
        return Number(y.ts || 0) - Number(x.ts || 0);
      });

      var history = {};
      var allDays = new Set(Object.keys(a.history || {}).concat(Object.keys(b.history || {})));
      allDays.forEach(function (day) {
        var da = a.history[day] || {};
        var db = b.history[day] || {};
        var byId = {};
        var ids = new Set(Object.keys(da.byId || {}).concat(Object.keys(db.byId || {})));
        var sumById = 0;
        ids.forEach(function (tid) {
          var v = Math.max(Number((da.byId && da.byId[tid]) || 0), Number((db.byId && db.byId[tid]) || 0));
          if (v > 0) {
            byId[tid] = v;
            sumById += v;
          }
        });
        var maxTotal = Math.max(Number(da.total || 0), Number(db.total || 0), sumById);
        if (maxTotal > 0 || Object.keys(byId).length > 0) {
          history[day] = { total: maxTotal, byId: byId };
        }
      });

      var customMap = new Map();
      (a.customTasbihs || []).concat(b.customTasbihs || []).forEach(function (t) {
        if (!t || !t.id) return;
        var prev = customMap.get(t.id);
        var curT = Number(t.current != null ? t.current : (t.count || 0));
        var curP = prev ? Number(prev.current != null ? prev.current : (prev.count || 0)) : 0;
        var scoreT = Number(t.cycles || 0) * Math.max(1, Number(t.target || 33)) + curT;
        var scoreP = prev ? (Number(prev.cycles || 0) * Math.max(1, Number(prev.target || 33)) + curP) : -1;
        if (!prev || scoreT >= scoreP) customMap.set(t.id, Object.assign({}, t));
      });

      var sa = a.settings || {};
      var sb = b.settings || {};
      var newer = Number(sb.updatedAt || 0) > Number(sa.updatedAt || 0) ? sb : sa;
      var seenGuides = Object.assign({}, sa.seenGuides || {}, sb.seenGuides || {});
      var readAyah = Object.assign({}, sa.readAyah || {});
      Object.keys(sb.readAyah || {}).forEach(function (k) {
        readAyah[k] = Math.max(Number(readAyah[k] || 0), Number(sb.readAyah[k] || 0));
      });
      var readScrolls = Object.assign({}, sa.readScrolls || {});
      Object.keys(sb.readScrolls || {}).forEach(function (k) {
        readScrolls[k] = Math.max(Number(readScrolls[k] || 0), Number(sb.readScrolls[k] || 0));
      });

      var repMap = new Map();
      (a.errorReports || []).concat(b.errorReports || []).forEach(function (r) {
        if (!r || typeof r !== 'object') return;
        var k = r.id || (String(r.date || '') + ':' + String(r.entity || ''));
        if (!repMap.has(k)) repMap.set(k, Object.assign({}, r));
      });
      var errorReports = Array.from(repMap.values()).slice(0, 20);

      var srsCards = Object.assign({}, a.srsCards || {});
      Object.keys(b.srsCards || {}).forEach(function (k) {
        var next = b.srsCards[k];
        var prev = srsCards[k];
        if (!prev || Number((next && next.due) || 0) >= Number((prev && prev.due) || 0)) {
          srsCards[k] = Object.assign({}, next);
        }
      });

      var tadabburNotes = Number(sb.updatedAt || 0) > Number(sa.updatedAt || 0)
        ? Object.assign({}, a.tadabburNotes || {}, b.tadabburNotes || {})
        : Object.assign({}, b.tadabburNotes || {}, a.tadabburNotes || {});

      var hifzWeakSpots = {};
      Object.keys(a.hifzWeakSpots || {}).concat(Object.keys(b.hifzWeakSpots || {})).forEach(function (k) {
        var wa = a.hifzWeakSpots && a.hifzWeakSpots[k];
        var wb = b.hifzWeakSpots && b.hifzWeakSpots[k];
        if (!wa && !wb) return;
        if (!wa) { hifzWeakSpots[k] = Object.assign({}, wb); return; }
        if (!wb) { hifzWeakSpots[k] = Object.assign({}, wa); return; }
        var win = Number(wb.updatedAt || 0) > Number(wa.updatedAt || 0) ? wb : wa;
        hifzWeakSpots[k] = {
          words: Array.isArray(win.words) ? win.words.slice() : [],
          updatedAt: Math.max(Number(wa.updatedAt || 0), Number(wb.updatedAt || 0))
        };
      });

      var ka = sa.khatmPlan && typeof sa.khatmPlan === 'object' ? sa.khatmPlan : {};
      var kb = sb.khatmPlan && typeof sb.khatmPlan === 'object' ? sb.khatmPlan : {};
      var khatmPages = Array.from(new Set((Array.isArray(ka.completedPages) ? ka.completedPages : []).concat(Array.isArray(kb.completedPages) ? kb.completedPages : [])))
        .filter(function (p) { return typeof p === 'number' && p >= 1 && p <= 604; })
        .sort(function (x, y) { return x - y; });

      var qadaTracker = (Number((b.qadaTracker && b.qadaTracker.updatedAt) || 0) > Number((a.qadaTracker && a.qadaTracker.updatedAt) || 0))
        ? Object.assign({}, b.qadaTracker)
        : Object.assign({}, a.qadaTracker);

      var cpA = a.courseProgress || {};
      var cpB = b.courseProgress || {};
      var courseLessons = Array.from(new Set((Array.isArray(cpA.completedLessons) ? cpA.completedLessons : []).concat(Array.isArray(cpB.completedLessons) ? cpB.completedLessons : [])));
      var courseProgress = {
        completedLessons: courseLessons,
        quizScores: Object.assign({}, cpA.quizScores || {}, cpB.quizScores || {}),
        updatedAt: Math.max(Number(cpA.updatedAt || 0), Number(cpB.updatedAt || 0))
      };

      var diaryMap = new Map();
      (a.spiritualDiary || []).concat(b.spiritualDiary || []).forEach(function (entry) {
        if (!entry || !entry.id) return;
        var prev = diaryMap.get(entry.id);
        var eTs = Number(entry.updatedAt || entry.ts || 0);
        var pTs = prev ? Number(prev.updatedAt || prev.ts || 0) : -1;
        if (!prev || eTs >= pTs) diaryMap.set(entry.id, Object.assign({}, entry));
      });
      var spiritualDiary = Array.from(diaryMap.values()).sort(function (x, y) {
        return Number(y.ts || 0) - Number(x.ts || 0);
      }).slice(0, 200);

      var diaryPinHash = Number(b.updatedAt || 0) > Number(a.updatedAt || 0)
        ? (b.diaryPinHash || a.diaryPinHash || '')
        : (a.diaryPinHash || b.diaryPinHash || '');

      return {
        schema: IqraSync.SNAPSHOT_SCHEMA,
        updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0, Date.now()),
        quranProgress: progress,
        favorites: favorites,
        bookmarks: bookmarks,
        history: history,
        errorReports: errorReports,
        srsCards: srsCards,
        tadabburNotes: tadabburNotes,
        hifzWeakSpots: hifzWeakSpots,
        qadaTracker: qadaTracker,
        courseProgress: courseProgress,
        spiritualDiary: spiritualDiary,
        diaryPinHash: diaryPinHash,
        customTasbihs: Array.from(customMap.values()),
        settings: Object.assign({}, newer, {
          lastRead: _pickLatestTimestamped(sa.lastRead, sb.lastRead),
          seenGuides: seenGuides,
          seenWhatsNewVersion: (sb.seenWhatsNewVersion && (!sa.seenWhatsNewVersion || sb.seenWhatsNewVersion >= sa.seenWhatsNewVersion)) ? sb.seenWhatsNewVersion : (sa.seenWhatsNewVersion || ''),
          readAyah: readAyah,
          readScrolls: readScrolls,
          prayerPrefs: Object.assign({}, sa.prayerPrefs || {}, sb.prayerPrefs || {}),
          readerPrefs: Object.assign({}, sa.readerPrefs || {}, sb.readerPrefs || {}),
          syncPrefs: Object.assign({}, sa.syncPrefs || {}, sb.syncPrefs || {}),
          khatmPlan: (sa.khatmPlan || sb.khatmPlan) ? Object.assign({}, Number(sb.updatedAt || 0) > Number(sa.updatedAt || 0) ? ka : kb, Number(sb.updatedAt || 0) > Number(sa.updatedAt || 0) ? kb : ka, { currentPage: Math.max(Number(ka.currentPage || 1), Number(kb.currentPage || 1)), completedPages: khatmPages }) : null,
          adabPrefs: (sa.adabPrefs || sb.adabPrefs) ? Object.assign({}, sa.adabPrefs || {}, sb.adabPrefs || {}) : null,
          smartReminders: (newer && newer.smartReminders) ? Object.assign({}, newer.smartReminders) : (sa.smartReminders || sb.smartReminders || null),
          retentionPrefs: (newer && newer.retentionPrefs) ? Object.assign({}, newer.retentionPrefs) : (sa.retentionPrefs || sb.retentionPrefs || null),
          myDhikrPrefs: {
            touched: !!((sa.myDhikrPrefs && sa.myDhikrPrefs.touched) || (sb.myDhikrPrefs && sb.myDhikrPrefs.touched)),
            selectedTasbihIds: Array.from(new Set(((sa.myDhikrPrefs && sa.myDhikrPrefs.selectedTasbihIds) || []).concat((sb.myDhikrPrefs && sb.myDhikrPrefs.selectedTasbihIds) || []))),
            selectedAdhkarIds: Array.from(new Set(((sa.myDhikrPrefs && sa.myDhikrPrefs.selectedAdhkarIds) || []).concat((sb.myDhikrPrefs && sb.myDhikrPrefs.selectedAdhkarIds) || [])))
          }
        })
      };
    },
    createLocalAdapter: function (storageApi, storageKey) {
      var key = storageKey || 'iqra_local_sync_snapshot';
      return {
        id: 'local_snapshot',
        available: true,
        push: function (snapshot) {
          var payload = IqraSync.extractUserSnapshot(snapshot);
          if (storageApi && typeof storageApi.setItem === 'function') {
            storageApi.setItem(key, JSON.stringify(payload));
          }
          return Promise.resolve({ ok: true, updatedAt: payload.updatedAt });
        },
        pull: function () {
          if (!storageApi || typeof storageApi.getItem !== 'function') return Promise.resolve(null);
          try {
            var raw = storageApi.getItem(key);
            return Promise.resolve(raw ? JSON.parse(raw) : null);
          } catch (e) {
            return Promise.resolve(null);
          }
        }
      };
    }
  };

  var IqraPrayer = {
    METHODS: [
      { id: 'dum_rf', title: 'ДУМ РФ / Россия (стандарт)', fajrAngle: 18, ishaAngle: 15, summary: 'Адаптированный расчёт для средних широт России и СНГ.' },
      { id: 'mwl', title: 'Всемирная исламская лига (MWL)', fajrAngle: 18, ishaAngle: 17, summary: 'Классический международный стандарт (Фаджр 18°, Иша 17°).' },
      { id: 'umm_al_qura', title: 'Умм аль-Кура (Мекка)', fajrAngle: 18.5, ishaIntervalMin: 90, summary: 'Используется в Королевстве Саудовская Аравия.' },
      { id: 'egyptian', title: 'Египетское управление (Egyptian)', fajrAngle: 19.5, ishaAngle: 17.5, summary: 'Распространён на Ближнем Востоке и в Северной Африке.' },
      { id: 'karachi', title: 'Университет Карачи', fajrAngle: 18, ishaAngle: 18, summary: 'Южноазиатская традиция расчёта сумерков.' },
      { id: 'isna', title: 'ISNA (Северная Америка)', fajrAngle: 15, ishaAngle: 15, summary: 'Умеренные углы 15° для северных городов.' }
    ],
    ASR_MADHHABS: [
      { id: 'shafii', title: 'Джумхур (Шафии / Малики / Ханбали)', factor: 1 },
      { id: 'hanafi', title: 'Ханафитский мазхаб', factor: 2 }
    ],
    getMethod: function (methodId) {
      return IqraPrayer.METHODS.find(function (m) { return m.id === methodId; }) || IqraPrayer.METHODS[0];
    },
    getAsrMadhhab: function (madhhabId) {
      return IqraPrayer.ASR_MADHHABS.find(function (m) { return m.id === madhhabId; }) || IqraPrayer.ASR_MADHHABS[0];
    },
    normalizeLocation: function (raw) {
      var loc = raw && typeof raw === 'object' ? raw : {};
      var lat = Number(loc.lat);
      var lng = Number(loc.lng);
      var validCoords = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
      return {
        city: typeof loc.city === 'string' ? loc.city.trim().slice(0, 80) : '',
        lat: validCoords ? lat : null,
        lng: validCoords ? lng : null,
        timezone: typeof loc.timezone === 'string' ? loc.timezone.trim().slice(0, 64) : '',
        method: IqraPrayer.getMethod(loc.method).id,
        asrMadhhab: IqraPrayer.getAsrMadhhab(loc.asrMadhhab).id
      };
    }
  };

  var SCREEN_GUIDES = {
    dashboard: {
      id: 'dashboard',
      title: 'Главная панель дня',
      items: [
        'Секция «На сегодня» подбирает утренние, вечерние или ночные азкары и чтение по времени суток.',
        'Нажмите «Продолжить чтение», чтобы вернуться ровно к тому месту и аяту, на котором остановились.',
        'Счётчик зикров и отметка выученных сур сохраняются локально и никогда не обнуляются при обновлении.'
      ]
    },
    quran: {
      id: 'quran',
      title: 'Священный Коран (114 сур)',
      items: [
        'В библиотеке доступны все 114 сур (Мединский мусхаф, перевод смыслов Э. Кулиева) и подборки для защиты (рукья).',
        'Поиск понимает не только название или номер суры, но и точную ссылку вроде «2:255» или «18:10».',
        'Нажмите на суру для разбора с тафсиром и перекрёстными связями или перейдите сразу в «Режим чтения».'
      ]
    },
    'read-mode': {
      id: 'read-mode',
      title: 'Режим чтения и таджвид',
      items: [
        'Цветовая подсветка правил таджвида Хафс ‘ан ‘Асым работает полностью офлайн. Нажмите кнопку «Таджвид» под аятом для разбора правил.',
        'Под аятом доступны тафсир Ибн Касира (для суры «Аль-Фатиха») и перекрёстные связи, а в шапке можно добавить закладку.',
        'Для длинных сур используйте быстрый переход к нужному номеру аята в верхней панели.'
      ]
    },
    memorize: {
      id: 'memorize',
      title: 'Заучивание аятов',
      items: [
        'Переключайте режим показа между полным текстом, подсказками и скрытым чтением для проверки памяти.',
        'Открывайте скрытые слова по одному, чтобы постепенно закреплять весь аят.',
        'Отмечайте выученные аяты и сбрасывайте подсказки кнопками на панели.'
      ]
    },
    path: {
      id: 'path',
      title: 'Умная книга («Путь»)',
      items: [
        'Ищите по жизненной ситуации, состоянию сердца (тревога, терпение, благодарность) или ключевому слову.',
        'Каждая карточка показывает проверенные связи между аятами, достоверными хадисами, дуа и тафсиром.',
        'Переключайте вкладки «Все», «Темы», «Состояния» и «По слову» для точного подбора.'
      ]
    },
    library: {
      id: 'library',
      title: 'Дуа, хадисы и рукья',
      items: [
        'Здесь собраны достоверные мольбы, хадисы с указанием сборников и руководство по шариатской рукье на основе Корана и Сунны.',
        'Используйте закладку-флажок вверху, чтобы отфильтровать только сохранённое в избранное.'
      ]
    },
    tasbih: {
      id: 'tasbih',
      title: 'Счётчик тасбиха',
      items: [
        'Касайтесь центрального круга для счёта. Виброотклик и автопереход к следующему зикру настраиваются в Настройках.',
        'Выбирайте готовые формулы зикра в списке или создавайте собственные напоминания через кнопку «+».'
      ]
    },
    cal: {
      id: 'cal',
      title: 'Календарь и регулярность',
      items: [
        'Отслеживайте ежедневный ритм поминания Аллаха без навязчивых штрафов и давления.',
        'Синхронизируйте дневную цель в Настройках и сверяйтесь с датой по хиджре на главной панели.'
      ]
    },
    settings: {
      id: 'settings',
      title: 'Настройки, планы и резервные копии',
      items: [
        'Выбирайте комфортную тему (Светлая, Бумага, Тёмная, Чёрно-белая или Как в системе), размер арабского шрифта и режим таджвида.',
        'Экспортируйте бэкап в JSON в любой момент — хранятся только ваши настройки, история, закладки и выученное.'
      ]
    }
  };

  var _busListeners = new Map();
  var IqraBus = {
    on: function (event, fn) {
      if (!event || typeof fn !== 'function') return function () {};
      var set = _busListeners.get(event);
      if (!set) { set = new Set(); _busListeners.set(event, set); }
      set.add(fn);
      return function () { IqraBus.off(event, fn); };
    },
    off: function (event, fn) {
      var set = _busListeners.get(event);
      if (set) { set.delete(fn); if (!set.size) _busListeners.delete(event); }
    },
    once: function (event, fn) {
      var unsub = IqraBus.on(event, function (payload) { unsub(); fn(payload); });
      return unsub;
    },
    emit: function (event, payload) {
      var set = _busListeners.get(event);
      if (!set) return;
      Array.from(set).forEach(function (fn) { try { fn(payload); } catch (e) {} });
    }
  };

  var _cleanupScopes = new Map();
  var IqraLifecycle = {
    register: function (scope, fn) {
      if (!scope || typeof fn !== 'function') return;
      var list = _cleanupScopes.get(scope);
      if (!list) { list = []; _cleanupScopes.set(scope, list); }
      list.push(fn);
    },
    cleanup: function (scope) {
      var list = _cleanupScopes.get(scope);
      if (!list) return;
      _cleanupScopes.delete(scope);
      list.forEach(function (fn) { try { fn(); } catch (e) {} });
    }
  };

  /* ---------- PURE MUSHAF 604-PAGE SLICER & JUZ RESOLVER ---------- */
  function _defaultParseSurahAyahs(item) {
    if (!item) return [];
    var arL = String(item.arabic || '').split('\n');
    var trL = String(item.transcription || '').split('\n');
    var trnL = String(item.translation || '').split('\n');
    var len = Math.max(arL.length, trnL.length);
    var out = [];
    for (var i = 0; i < len; i++) {
      out.push({ num: i + 1, ar: arL[i] || '', tr: trL[i] || '', trn: trnL[i] || '' });
    }
    return out;
  }

  function getJuzForSurahAyah(juzPairs, surahNum, ayahNum) {
    var list = Array.isArray(juzPairs) ? juzPairs : [];
    var s = Number(surahNum) || 1;
    var a = Number(ayahNum) || 1;
    var target = s * 1000 + a;
    var juz = 1;
    var startSurah = 1;
    var startAyah = 1;
    for (var i = 0; i < list.length; i++) {
      var pair = list[i];
      if (!Array.isArray(pair) || pair.length < 2) continue;
      var code = Number(pair[0]) * 1000 + Number(pair[1]);
      if (code <= target) {
        juz = i + 1;
        startSurah = Number(pair[0]);
        startAyah = Number(pair[1]);
      } else {
        break;
      }
    }
    return { juz: juz, startSurah: startSurah, startAyah: startAyah };
  }

  function computeMushafPageSlice(meta, quranArr, pageNum, parseFn) {
    if (!meta || !Array.isArray(meta.pages) || !meta.pages.length) return null;
    var totalPages = meta.pages.length;
    var page = Math.max(1, Math.min(totalPages, parseInt(pageNum, 10) || 1));
    var startPair = meta.pages[page - 1];
    if (!Array.isArray(startPair) || startPair.length < 2) return null;
    var startSurah = Number(startPair[0]) || 1;
    var startAyah = Math.max(1, Number(startPair[1]) || 1);
    var nextPair = page < totalPages ? meta.pages[page] : null;
    var nextSurah = nextPair ? Number(nextPair[0]) : 115;
    var nextAyah = nextPair ? Math.max(1, Number(nextPair[1]) || 1) : 1;
    var endSurah = nextPair ? (nextAyah === 1 ? Math.max(startSurah, nextSurah - 1) : nextSurah) : 114;

    var byNum = {};
    if (Array.isArray(quranArr)) {
      for (var i = 0; i < quranArr.length; i++) {
        var q = quranArr[i];
        if (q && q.type === 'surah' && q.number) byNum[Number(q.number)] = q;
      }
    }
    var parser = typeof parseFn === 'function' ? parseFn : _defaultParseSurahAyahs;
    var sections = [];
    for (var s = startSurah; s <= endSurah; s++) {
      var item = byNum[s];
      if (!item) continue;
      var allAyahs = parser(item);
      if (!allAyahs.length) continue;
      var fromA = (s === startSurah) ? startAyah : 1;
      var toA = allAyahs.length;
      if (nextPair && s === nextSurah && nextAyah > 1) {
        toA = Math.min(allAyahs.length, nextAyah - 1);
      }
      if (fromA > toA) continue;
      var sliced = [];
      for (var k = fromA - 1; k < toA; k++) {
        sliced.push({ idx: k, ayahNum: k + 1, data: allAyahs[k] });
      }
      sections.push({
        surahNumber: s,
        quranId: item.id || ('q' + s),
        item: item,
        startsOnPage: fromA === 1,
        fromAyah: fromA,
        toAyah: toA,
        ayahs: sliced
      });
    }
    var juzInfo = getJuzForSurahAyah(meta.juzs, startSurah, startAyah);
    return {
      page: page,
      totalPages: totalPages,
      juz: juzInfo.juz,
      startSurah: startSurah,
      startAyah: startAyah,
      firstVerseKey: startSurah + ':' + startAyah,
      sections: sections
    };
  }

  function computeKhatmWirdSummary(khatmPlan) {
    var kp = (khatmPlan && typeof khatmPlan === 'object') ? khatmPlan : {};
    var targetDays = Math.max(7, Math.min(365, Math.floor(Number(kp.targetDays) || 30)));
    var seen = {};
    var completed = [];
    if (Array.isArray(kp.completedPages)) {
      for (var i = 0; i < kp.completedPages.length; i++) {
        var p = Math.floor(Number(kp.completedPages[i]));
        if (p >= 1 && p <= 604 && !seen[p]) {
          seen[p] = true;
          completed.push(p);
        }
      }
    }
    var completedCount = completed.length;
    var currentPage = Math.max(1, Math.min(604, Math.floor(Number(kp.currentPage) || 1)));
    var remainingPages = Math.max(0, 604 - completedCount);
    var pagesPerDay = remainingPages === 0 ? 0 : Math.max(1, Math.ceil(remainingPages / targetDays));
    return {
      targetDays: targetDays,
      currentPage: currentPage,
      completedCount: completedCount,
      remainingPages: remainingPages,
      pagesPerDay: pagesPerDay,
      pct: Math.round((completedCount / 604) * 100),
      paused: !!kp.paused,
      hasStarted: completedCount > 0 || currentPage > 1 || !!kp.paused
    };
  }

  var api = {
    TIERS: TIERS,
    CAPABILITIES: CAPABILITIES,
    getCapability: getCapability,
    listCapabilities: listCapabilities,
    hasCapability: hasCapability,
    IqraEntitlements: IqraEntitlements,
    IqraSync: IqraSync,
    IqraPrayer: IqraPrayer,
    IqraBus: IqraBus,
    IqraLifecycle: IqraLifecycle,
    SCREEN_GUIDES: SCREEN_GUIDES,
    getJuzForSurahAyah: getJuzForSurahAyah,
    computeMushafPageSlice: computeMushafPageSlice,
    computeKhatmWirdSummary: computeKhatmWirdSummary
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.IqraArchitecture = api;
  root.IqraBus = IqraBus;
  root.IqraLifecycle = IqraLifecycle;
})(typeof globalThis !== 'undefined' ? globalThis : this);
