"use strict";

/* ============================================================
   IQRA-PLUS.JS — Кабинет «Икра+» (v541)
   6 вкладок: Облако, Хифз+, Посты и Када, Академия чтения,
   Духовный дневник + PIN, Офлайн-аудио джузы.
   ============================================================ */
(function (root) {
  var _activeTab = 'sync';
  var _statusMsg = '';
  var _statusKind = ''; // 'ok' | 'error' | ''
  var _activeLessonId = 'alphabet-28';
  var _quizFeedback = null;
  var _diaryFilter = 'all';
  var _diaryUnlocked = false;
  var _examState = null; // { page, items: [{ quranId, surahNum, ayahIdx, ar, trn }], index, revealed, rated }
  var _juzBusy = false;
  var _juzProgressPct = 0;
  var _cachedAudioCount = null;
  var _storageQuotaLabel = '';
  var _mushafMetaCache = null;

  var TABS = [
    { id: 'sync', label: 'Облако' },
    { id: 'hifz', label: 'Хифз+' },
    { id: 'planner', label: 'Посты и Када' },
    { id: 'academy', label: 'Академия' },
    { id: 'diary', label: 'Дневник' },
    { id: 'audio', label: 'Офлайн-джузы' }
  ];

  function _esc(s) {
    return typeof esc === 'function'
      ? esc(s)
      : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
  }

  function _hasPro(featureId) {
    if (typeof IqraAccess !== 'undefined' && typeof IqraAccess.canUse === 'function') {
      var decision = IqraAccess.canUse(featureId || 'pro_cloud_sync');
      return !!(decision && decision.allowed === true);
    }
    return typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.hasProAccess === 'function' && IqraDevAccess.hasProAccess();
  }

  function _requirePro(featureId, featureName) {
    if (_hasPro(featureId)) return true;
    _statusKind = 'error';
    _statusMsg = (featureName || 'Эта возможность') + ' входит в подписку Икра+. Активируйте защищённый токен.';
    if (typeof showMarkToast === 'function') showMarkToast('Активируйте Икра+ для полного доступа', 2600);
    _renderModalBody();
    return false;
  }

  async function _getMushafMeta() {
    if (_mushafMetaCache) return _mushafMetaCache;
    if (typeof loadMushafMeta === 'function') {
      _mushafMetaCache = await loadMushafMeta();
      return _mushafMetaCache;
    }
    var resp = await fetch('./data/mushaf_meta.json');
    if (resp && resp.ok) {
      _mushafMetaCache = await resp.json();
    }
    return _mushafMetaCache;
  }

  async function _refreshAudioCacheCount() {
    if (typeof caches === 'undefined') {
      _cachedAudioCount = 0;
    } else {
      try {
        var cache = await caches.open('iqra-audio-v1');
        var keys = await cache.keys();
        _cachedAudioCount = Array.isArray(keys) ? keys.length : 0;
      } catch (e) {
        _cachedAudioCount = 0;
      }
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
        var est = await navigator.storage.estimate();
        if (est && typeof est.usage === 'number') {
          var used = (est.usage / (1024 * 1024)).toFixed(1);
          var quota = (typeof est.quota === 'number' && est.quota > 0) ? Math.round(est.quota / (1024 * 1024)) : 0;
          _storageQuotaLabel = used + (quota ? (' / ' + quota + ' МБ') : ' МБ');
        }
      }
    } catch (e) {}
    return _cachedAudioCount;
  }

  function _setStatus(msg, kind) {
    _statusMsg = msg || '';
    _statusKind = kind || '';
  }

  function _renderGateBanner() {
    if (_hasPro('pro_cloud_sync')) return '';
    return (
      '<div class="ip-gate-banner" role="region" aria-label="Статус Икра+">' +
        '<div class="ip-gate-copy">' +
          '<div class="ip-gate-title">Ознакомительный режим «Икра+»</div>' +
          '<div class="ip-gate-sub">Коран, переводы, таджвид и тасбих бесплатны всегда. Для облака, Хифз-экзамена, Сунна-календаря, Академии, дневника и джузов офлайн активируйте токен Икра+.</div>' +
        '</div>' +
        '<button type="button" class="btn" data-click=\'[["openDevAccessModal"]]\'>Активировать</button>' +
      '</div>'
    );
  }

  function _renderStatusBox() {
    if (!_statusMsg) return '';
    var cls = _statusKind === 'error' ? ' is-error' : (_statusKind === 'ok' ? ' is-ok' : '');
    return '<div class="ip-status' + cls + '" role="status" aria-live="polite">' + _esc(_statusMsg) + '</div>';
  }

  function _renderSyncTab() {
    var st = (typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.getAccessStatus === 'function')
      ? IqraDevAccess.getAccessStatus()
      : { active: false, deviceCount: 0, maxDevices: 10, platform: 'Browser' };
    var syncPrefs = (typeof state !== 'undefined' && state && state.settings && state.settings.syncPrefs) || {};
    var lastAt = syncPrefs.lastCloudSyncAt
      ? new Date(syncPrefs.lastCloudSyncAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      : 'Ещё не выполнялась';
    var learnedSurahs = (typeof state !== 'undefined' && state && state.quranProgress) ? Object.keys(state.quranProgress).length : 0;
    var bmCount = (typeof state !== 'undefined' && state && Array.isArray(state.bookmarks)) ? state.bookmarks.length : 0;

    return (
      '<div class="ip-card">' +
        '<div class="ip-card-title">Нативная облачная синхронизация (Firestore)</div>' +
        '<div class="ip-card-sub">Хранит прогресс чтения, закладки, SRS-карточки, тадаббур-заметки, трекер Када, курс и духовный дневник в личном защищённом узле аккаунта Google с бережным слиянием без перезаписи локальных достижений.</div>' +
        '<div class="ip-stat-grid">' +
          '<div class="ip-stat-box"><div class="ip-stat-val">' + (st.active ? 'Активно' : 'Закрыто') + '</div><div class="ip-stat-lbl">Подписка Икра+</div></div>' +
          '<div class="ip-stat-box"><div class="ip-stat-val">' + _esc(String(st.deviceCount || 0)) + ' / ' + _esc(String(st.maxDevices || 10)) + '</div><div class="ip-stat-lbl">Устройств</div></div>' +
          '<div class="ip-stat-box"><div class="ip-stat-val">' + _esc(String(learnedSurahs)) + ' / ' + _esc(String(bmCount)) + '</div><div class="ip-stat-lbl">Сур / закладок</div></div>' +
          '<div class="ip-stat-box"><div class="ip-stat-val">' + _esc(lastAt) + '</div><div class="ip-stat-lbl">Последняя сверка</div></div>' +
        '</div>' +
        '<div class="ip-actions-row">' +
          '<button type="button" class="btn" id="ip-sync-now-btn" data-click=\'[["iqraPlusCloudSyncNow"]]\'><svg class="ico ico-sm" aria-hidden="true"><use href="#i-upload"/></svg><span>Синхронизировать сейчас</span></button>' +
          '<button type="button" class="btn secondary" id="ip-sync-pull-btn" data-click=\'[["iqraPlusCloudPull"]]\'><svg class="ico ico-sm" aria-hidden="true"><use href="#i-download"/></svg><span>Загрузить из облака</span></button>' +
          '<button type="button" class="btn secondary" data-click=\'[["openDevAccessModal"]]\'>Аккаунт и устройства</button>' +
        '</div>' +
      '</div>'
    );
  }

  function _renderHifzTab() {
    var weakMap = (typeof state !== 'undefined' && state && state.hifzWeakSpots) || {};
    var weakKeys = Object.keys(weakMap).filter(function (k) {
      return weakMap[k] && Array.isArray(weakMap[k].words) && weakMap[k].words.length > 0;
    });
    var srsCards = (typeof state !== 'undefined' && state && state.srsCards) || {};
    var srsTotal = Object.keys(srsCards).length;
    var srsDue = 0;
    if (typeof IqraSrs !== 'undefined' && typeof IqraSrs.isDue === 'function') {
      Object.keys(srsCards).forEach(function (k) {
        if (IqraSrs.isDue(srsCards[k])) srsDue++;
      });
    }

    var weakHtml = weakKeys.length
      ? '<div class="ip-weak-list">' + weakKeys.slice(0, 12).map(function (k) {
          var parts = k.split(':');
          var qId = parts[0] || 'q1';
          var aIdx = parseInt(parts[1] || '0', 10) || 0;
          var qItem = (typeof getQuranById === 'function') ? getQuranById(qId) : null;
          var label = (qItem ? qItem.title : qId) + ' · аят ' + (aIdx + 1);
          var wCount = weakMap[k].words.length;
          return (
            '<div class="ip-weak-row">' +
              '<div><div class="ip-fast-date">' + _esc(label) + '</div><div class="ip-fast-reason">Отмечено слабых слов: ' + _esc(String(wCount)) + '</div></div>' +
              '<button type="button" class="btn secondary" data-click=\'' + JSON.stringify([['iqraPlusPracticeWeakWord', qId, aIdx]]) + '\'>Повторить</button>' +
            '</div>'
          );
        }).join('') + '</div>'
      : '<div class="ip-card-sub">Слабые слова ещё не отмечены. В режиме заучивания нажмите на трудное слово — оно появится здесь для прицельного повторения.</div>';

    var curPage = (typeof state !== 'undefined' && state && state.settings && state.settings.khatmPlan && state.settings.khatmPlan.currentPage) || 1;
    var examHtml = '';
    if (_examState && Array.isArray(_examState.items) && _examState.items.length) {
      if (_examState.index >= _examState.items.length) {
        examHtml =
          '<div class="ip-status is-ok">Экзамен по стр. ' + _esc(String(_examState.page)) + ' завершён: проверено ' + _esc(String(_examState.items.length)) + ' аятов.</div>' +
          '<button type="button" class="btn secondary" data-click=\'[["iqraPlusStartMushafExam"]]\'>Пройти ещё раз</button>';
      } else {
        var cur = _examState.items[_examState.index];
        var hintWords = String(cur.ar || '').trim().split(/\s+/).slice(0, 2).join(' ');
        examHtml =
          '<div class="ip-card-sub">Страница ' + _esc(String(_examState.page)) + ' · Аят ' + _esc(String(_examState.index + 1)) + ' из ' + _esc(String(_examState.items.length)) + ' (Сура ' + _esc(String(cur.surahNum)) + ':' + _esc(String(cur.ayahIdx + 1)) + ')</div>' +
          '<div class="ip-exam-ar ar-font" dir="rtl" lang="ar">' +
            _esc(_examState.revealed ? cur.ar : (hintWords + ' ...')) +
          '</div>' +
          (_examState.revealed && cur.trn ? '<div class="ip-card-sub">' + _esc(cur.trn) + '</div>' : '') +
          '<div class="ip-actions-row">' +
            (!_examState.revealed
              ? '<button type="button" class="btn" data-click=\'[["iqraPlusRevealExamAyah"]]\'>Показать аят целиком</button>'
              : '<button type="button" class="btn" data-click=\'[["iqraPlusRateExamAyah","good"]]\'>Помню уверенно</button>' +
                '<button type="button" class="btn secondary" data-click=\'[["iqraPlusRateExamAyah","hard"]]\'>Нужно повторить</button>') +
          '</div>';
      }
    } else {
      examHtml =
        '<div class="ip-actions-row">' +
          '<label class="ip-field" style="flex:1 1 150px;"><span>Страница Мусхафа (1–604)</span><input id="ip-exam-page" class="ip-input" type="number" min="1" max="604" value="' + _esc(String(curPage)) + '"></label>' +
          '<button type="button" class="btn" id="ip-start-exam-btn" data-click=\'[["iqraPlusStartMushafExam"]]\'>Начать экзамен по странице</button>' +
        '</div>';
    }

    return (
      '<div class="ip-card">' +
        '<div class="ip-card-title">Интервальное повторение (SM-2) и слабые места</div>' +
        '<div class="ip-stat-grid">' +
          '<div class="ip-stat-box"><div class="ip-stat-val">' + _esc(String(srsTotal)) + '</div><div class="ip-stat-lbl">Карточек в плане</div></div>' +
          '<div class="ip-stat-box"><div class="ip-stat-val">' + _esc(String(srsDue)) + '</div><div class="ip-stat-lbl">К повтору сегодня</div></div>' +
          '<div class="ip-stat-box"><div class="ip-stat-val">' + _esc(String(weakKeys.length)) + '</div><div class="ip-stat-lbl">Аятов со слабыми словами</div></div>' +
        '</div>' +
        weakHtml +
      '</div>' +
      '<div class="ip-card">' +
        '<div class="ip-card-title">Экзамен по странице Мусхафа (604)</div>' +
        '<div class="ip-card-sub">Проверьте память по конкретной странице Мединского мусхафа: видна подсказка первых слов, затем полная сверка и запись в SRS.</div>' +
        examHtml +
      '</div>'
    );
  }

  function _renderPlannerTab() {
    var acad = (typeof IqraPlusAcademy !== 'undefined') ? IqraPlusAcademy : null;
    var qt = (typeof state !== 'undefined' && state && state.qadaTracker) || { fastsOwed: 0, fastsDone: 0 };
    var plan = acad ? acad.computeQadaPlan(qt, 2) : { fastsOwed: qt.fastsOwed || 0, fastsDone: qt.fastsDone || 0, remaining: Math.max(0, (qt.fastsOwed || 0) - (qt.fastsDone || 0)), progressPct: 0, estimatedWeeks: 0 };
    var now = new Date();
    var sunnah = acad ? acad.computeSunnahFastsForMonth(now.getFullYear(), now.getMonth()) : { days: [] };
    var monthTitle = now.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });

    var fastRows = (sunnah.days || []).slice(0, 14).map(function (d) {
      return (
        '<div class="ip-fast-row">' +
          '<div>' +
            '<div class="ip-fast-date">' + _esc(String(d.day) + ' (' + d.weekday + ') · ' + d.hijriLabel) + '</div>' +
            '<div class="ip-fast-reason">' + _esc(d.reasons.join(' · ')) + '</div>' +
          '</div>' +
          '<span class="ip-fast-badge' + (d.forbidden ? ' is-forbidden' : '') + '">' + (d.forbidden ? 'Не поститься' : (d.obligatory ? 'Фард' : 'Сунна')) + '</span>' +
        '</div>'
      );
    }).join('');

    return (
      '<div class="ip-card">' +
        '<div class="ip-card-title">Трекер восполнения постов (Када)</div>' +
        '<div class="ip-stat-grid">' +
          '<div class="ip-stat-box"><div class="ip-stat-val">' + _esc(String(plan.fastsOwed)) + '</div><div class="ip-stat-lbl">Всего дней Када</div></div>' +
          '<div class="ip-stat-box"><div class="ip-stat-val">' + _esc(String(plan.fastsDone)) + '</div><div class="ip-stat-lbl">Восполнено</div></div>' +
          '<div class="ip-stat-box"><div class="ip-stat-val">' + _esc(String(plan.remaining)) + '</div><div class="ip-stat-lbl">Осталось (' + _esc(String(plan.estimatedWeeks)) + ' нед. при Пн/Чт)</div></div>' +
        '</div>' +
        '<div class="ip-qada-controls">' +
          '<button type="button" class="ip-step-btn" data-click=\'[["iqraPlusStepQada","owed",-1]]\'>Долг −1</button>' +
          '<button type="button" class="ip-step-btn" data-click=\'[["iqraPlusStepQada","owed",1]]\'>Долг +1</button>' +
          '<button type="button" class="btn btn-inline" data-click=\'[["iqraPlusStepQada","done",1]]\'>Засчитать +1 восполненный</button>' +
          '<button type="button" class="btn secondary btn-inline" data-click=\'[["iqraPlusStepQada","done",-1]]\'>Отменить −1</button>' +
          '<button type="button" class="btn secondary btn-inline" data-click=\'[["iqraPlusResetQada"]]\'>Сбросить</button>' +
        '</div>' +
      '</div>' +
      '<div class="ip-card">' +
        '<div class="ip-card-title">Календарь Сунна-постов (Умм аль-Кура · ' + _esc(monthTitle) + ')</div>' +
        '<div class="ip-card-sub">Понедельники, четверги, Белые дни (13–15 хиджры), Ашура, Арафа, Шавваль — с автоматическим предупреждением о запретных днях Ида и ат-Ташрика.</div>' +
        '<div class="ip-fast-list">' + (fastRows || '<div class="ip-card-sub">Нет данных календаря.</div>') + '</div>' +
      '</div>'
    );
  }

  function _renderAcademyTab() {
    var acad = (typeof IqraPlusAcademy !== 'undefined') ? IqraPlusAcademy : null;
    if (!acad) return '<div class="ip-card"><div class="ip-card-sub">Модуль академии загружается...</div></div>';
    var cp = (typeof state !== 'undefined' && state && state.courseProgress) || { completedLessons: [], quizScores: {} };
    var completed = Array.isArray(cp.completedLessons) ? cp.completedLessons : [];
    var lesson = acad.ACADEMY_LESSONS.find(function (l) { return l.id === _activeLessonId; }) || acad.ACADEMY_LESSONS[0];

    var lessonBtns = acad.ACADEMY_LESSONS.map(function (l) {
      var act = l.id === lesson.id ? ' active' : '';
      var isDone = completed.indexOf(l.id) >= 0;
      return '<button type="button" class="ip-tab' + act + '" data-click=\'' + JSON.stringify([['iqraPlusSelectCourseLesson', l.id]]) + '\'>' + _esc(l.title) + (isDone ? ' ✓' : '') + '</button>';
    }).join('');

    var bodyHtml = '';
    if (lesson.type === 'alphabet') {
      bodyHtml = '<div class="ip-alpha-grid">' + acad.ARABIC_ALPHABET.map(function (ch) {
        return (
          '<div class="ip-alpha-cell">' +
            '<div class="ip-alpha-main ar-font" dir="rtl" lang="ar">' + _esc(ch.letter) + '</div>' +
            '<div class="ip-alpha-forms ar-font" dir="rtl" lang="ar">' + _esc(ch.forms.initial + ' ' + ch.forms.medial + ' ' + ch.forms.final) + '</div>' +
            '<div class="ip-alpha-name">' + _esc(ch.name) + '</div>' +
            '<div class="ip-alpha-sub">' + _esc(ch.makhraj) + ' · ' + _esc(ch.soundRu) + '</div>' +
            '<div class="ip-alpha-sub"><span class="ar-font" dir="rtl" lang="ar">' + _esc(ch.exampleAr) + '</span> (' + _esc(ch.exampleRu) + ')</div>' +
          '</div>'
        );
      }).join('') + '</div>';
    } else if (lesson.type === 'harakat') {
      bodyHtml = '<div class="ip-fast-list">' + acad.HARAKAT_LESSONS.map(function (h) {
        return (
          '<div class="ip-fast-row">' +
            '<div><div class="ip-fast-date">' + _esc(h.name) + ' (<span class="ar-font" dir="rtl" lang="ar">' + _esc(h.symbol) + '</span>)</div><div class="ip-fast-reason">' + _esc(h.sound) + '</div></div>' +
            '<span class="ip-fast-badge ar-font" dir="rtl" lang="ar">' + _esc(h.ex) + '</span>' +
          '</div>'
        );
      }).join('') + '</div>';
    } else if (lesson.type === 'makharij') {
      bodyHtml = '<div class="ip-fast-list">' + acad.MAKHARIJ_REGIONS.map(function (r) {
        return (
          '<div class="ip-fast-row">' +
            '<div><div class="ip-fast-date">' + _esc(r.name) + '</div><div class="ip-fast-reason">' + _esc(r.desc) + '</div></div>' +
            '<span class="ip-fast-badge ar-font" dir="rtl" lang="ar">' + _esc(r.letters) + '</span>' +
          '</div>'
        );
      }).join('') + '</div>';
    } else {
      bodyHtml = '<div class="ip-fast-list">' + (lesson.notes || []).map(function (n) {
        return '<div class="ip-fast-row"><div class="ip-fast-date">' + _esc(n) + '</div></div>';
      }).join('') + '</div>';
    }

    var quizHtml = '';
    if (lesson.quiz) {
      var optsHtml = lesson.quiz.options.map(function (opt, idx) {
        var cls = (_quizFeedback && _quizFeedback.lessonId === lesson.id && idx === lesson.quiz.correctIndex) ? ' is-correct' : '';
        return '<button type="button" class="ip-quiz-opt' + cls + '" data-click=\'' + JSON.stringify([['iqraPlusAnswerQuiz', lesson.id, idx]]) + '\'>' + _esc(opt) + '</button>';
      }).join('');
      var fbHtml = (_quizFeedback && _quizFeedback.lessonId === lesson.id)
        ? '<div class="ip-status ' + (_quizFeedback.ok ? 'is-ok' : 'is-error') + '">' + _esc(_quizFeedback.message) + '</div>'
        : '';
      quizHtml =
        '<div class="ip-quiz-box">' +
          '<div class="ip-card-title">Проверка знаний</div>' +
          '<div class="ip-card-sub">' + _esc(lesson.quiz.question) + '</div>' +
          '<div class="ip-quiz-opts">' + optsHtml + '</div>' +
          fbHtml +
        '</div>';
    }

    return (
      '<div class="ip-card">' +
        '<div class="ip-card-title">Академия чтения Корана (' + _esc(String(completed.length)) + ' / ' + _esc(String(acad.ACADEMY_LESSONS.length)) + ' пройдено)</div>' +
        '<div class="ip-tabs">' + lessonBtns + '</div>' +
        '<div class="ip-card-sub">' + _esc(lesson.summary) + '</div>' +
        bodyHtml +
        quizHtml +
      '</div>'
    );
  }

  function _renderDiaryTab() {
    var hasPin = !!(typeof state !== 'undefined' && state && state.diaryPinHash);
    if (hasPin && !_diaryUnlocked) {
      return (
        '<div class="ip-card">' +
          '<div class="ip-card-title">Духовный дневник защищён PIN-кодом</div>' +
          '<div class="ip-card-sub">Введите ваш локальный PIN-код (4–8 цифр), чтобы открыть личные записи благодарности и размышлений.</div>' +
          '<div class="ip-field"><label for="ip-diary-unlock-pin">PIN-код</label><input id="ip-diary-unlock-pin" class="ip-input" type="password" inputmode="numeric" maxlength="8" placeholder="••••"></div>' +
          '<div class="ip-actions-row">' +
            '<button type="button" class="btn" data-click=\'[["iqraPlusUnlockDiaryPin"]]\'>Разблокировать</button>' +
          '</div>' +
        '</div>'
      );
    }

    var entries = (typeof state !== 'undefined' && state && Array.isArray(state.spiritualDiary)) ? state.spiritualDiary : [];
    var filtered = _diaryFilter === 'all' ? entries : entries.filter(function (e) { return e && e.category === _diaryFilter; });
    var catNames = { gratitude: 'Благодарность', reflection: 'Размышление', dua: 'Дуа', sabr: 'Сабр' };

    var filterBtns = [
      { id: 'all', lbl: 'Все' },
      { id: 'gratitude', lbl: 'Благодарность' },
      { id: 'reflection', lbl: 'Размышление' },
      { id: 'dua', lbl: 'Дуа' },
      { id: 'sabr', lbl: 'Сабр' }
    ].map(function (c) {
      return '<button type="button" class="ip-tab' + (_diaryFilter === c.id ? ' active' : '') + '" data-click=\'' + JSON.stringify([['iqraPlusFilterDiary', c.id]]) + '\'>' + _esc(c.lbl) + '</button>';
    }).join('');

    var listHtml = filtered.length
      ? '<div class="ip-diary-list">' + filtered.slice(0, 30).map(function (d) {
          var dtStr = new Date(d.ts || Date.now()).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
          return (
            '<div class="ip-diary-item">' +
              '<div style="flex:1 1 220px;">' +
                '<div class="ip-fast-date">' + _esc(d.title || catNames[d.category] || 'Запись') + '</div>' +
                '<div class="ip-fast-reason">' + _esc((catNames[d.category] || '') + ' · ' + dtStr) + '</div>' +
                '<div class="ip-card-sub" style="margin-top:6px;">' + _esc(d.text) + '</div>' +
              '</div>' +
              '<button type="button" class="btn secondary" data-click=\'' + JSON.stringify([['iqraPlusDeleteDiaryEntry', d.id]]) + '\'>Удалить</button>' +
            '</div>'
          );
        }).join('') + '</div>'
      : '<div class="ip-card-sub">Записей пока нет. Фиксируйте личные уроки Корана, благодарность и мольбы.</div>';

    var pinControls = hasPin
      ? '<button type="button" class="btn secondary" data-click=\'[["iqraPlusClearDiaryPin"]]\'>Снять PIN-код</button>'
      : '<div class="ip-actions-row">' +
          '<input id="ip-diary-new-pin" class="ip-input" style="max-width:170px;" type="password" inputmode="numeric" maxlength="8" placeholder="Новый PIN (4-8 цифр)">' +
          '<button type="button" class="btn secondary" data-click=\'[["iqraPlusSetDiaryPin"]]\'>Установить PIN</button>' +
        '</div>';

    return (
      '<div class="ip-card">' +
        '<div class="ip-card-title">Новая запись в дневнике</div>' +
        '<div class="ip-field"><label for="ip-diary-cat">Категория</label><select id="ip-diary-cat" class="ip-select"><option value="gratitude">Благодарность (Шукр)</option><option value="reflection">Размышление над аятом</option><option value="dua">Личная мольба (Дуа)</option><option value="sabr">Терпение и опора (Сабр)</option></select></div>' +
        '<div class="ip-field"><label for="ip-diary-title">Заголовок (необязательно)</label><input id="ip-diary-title" class="ip-input" type="text" maxlength="160" placeholder="Например: Утреннее размышление"></div>' +
        '<div class="ip-field"><label for="ip-diary-text">Текст записи</label><textarea id="ip-diary-text" class="ip-textarea" maxlength="4000" placeholder="Запишите мысль, благодарность или напоминание себе..."></textarea></div>' +
        '<div class="ip-actions-row">' +
          '<button type="button" class="btn" data-click=\'[["iqraPlusAddDiaryEntry"]]\'>Сохранить запись</button>' +
          '<button type="button" class="btn secondary" data-click=\'[["iqraPlusExportDiary"]]\'>Экспорт (.txt)</button>' +
          (hasPin ? pinControls : '') +
        '</div>' +
        (!hasPin ? pinControls : '') +
      '</div>' +
      '<div class="ip-card">' +
        '<div class="ip-card-title">Мои записи (' + _esc(String(filtered.length)) + ')</div>' +
        '<div class="ip-tabs">' + filterBtns + '</div>' +
        listHtml +
      '</div>'
    );
  }

  function _renderAudioTab() {
    var recId = (typeof state !== 'undefined' && state && state.settings && state.settings.reciterId) || 'ar.alafasy';
    var recName = recId === 'ar.husary' ? 'Махмуд аль-Хусари' : (recId === 'ar.minshawi' ? 'Мухаммад аль-Миншави' : 'Мишари аль-Афаси');
    var cacheLabel = _cachedAudioCount === null ? 'Проверка...' : String(_cachedAudioCount) + ' файл(ов)';
    var juzOpts = '';
    for (var j = 1; j <= 30; j++) {
      juzOpts += '<option value="' + j + '"' + (j === 30 ? ' selected' : '') + '>Джуз ' + j + (j === 30 ? ' (Амма)' : '') + '</option>';
    }
    return (
      '<div class="ip-card">' +
        '<div class="ip-card-title">Офлайн-загрузка целых Джузов</div>' +
        '<div class="ip-card-sub">Сохраняйте аудиозаписи выбранного Джуза в постоянный кэш устройства (скорость строго 1.0×, источник EveryAyah / Islamic Network).</div>' +
        '<div class="ip-stat-grid">' +
          '<div class="ip-stat-box"><div class="ip-stat-val">' + _esc(recName) + '</div><div class="ip-stat-lbl">Текущий чтец</div></div>' +
          '<div class="ip-stat-box"><div class="ip-stat-val">' + _esc(cacheLabel) + '</div><div class="ip-stat-lbl">Сохранено офлайн</div></div>' +
          (_storageQuotaLabel ? '<div class="ip-stat-box"><div class="ip-stat-val">' + _esc(_storageQuotaLabel) + '</div><div class="ip-stat-lbl">Память устройства</div></div>' : '') +
        '</div>' +
        (_juzBusy ? '<div class="ip-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + _juzProgressPct + '"><div class="ip-progress-fill" style="width:' + _juzProgressPct + '%"></div></div>' : '') +
        '<div class="ip-field"><label for="ip-juz-select">Выберите Джуз (1–30)</label><select id="ip-juz-select" class="ip-select">' + juzOpts + '</select></div>' +
        '<div class="ip-actions-row">' +
          '<button type="button" class="btn" id="ip-download-juz-btn" data-click=\'[["iqraPlusDownloadJuz"]]\'' + (_juzBusy ? ' disabled' : '') + '>' + (_juzBusy ? ('Загрузка ' + _juzProgressPct + '%...') : 'Скачать выбранный Джуз') + '</button>' +
          '<button type="button" class="btn secondary" data-click=\'[["iqraPlusClearAudioCache"]]\'>Очистить аудио-кэш</button>' +
        '</div>' +
      '</div>'
    );
  }

  function _renderTabContent() {
    switch (_activeTab) {
      case 'hifz': return _renderHifzTab();
      case 'planner': return _renderPlannerTab();
      case 'academy': return _renderAcademyTab();
      case 'diary': return _renderDiaryTab();
      case 'audio': return _renderAudioTab();
      default: return _renderSyncTab();
    }
  }

  function _renderModalHtml() {
    var tabsHtml = TABS.map(function (t) {
      return '<button type="button" class="ip-tab' + (_activeTab === t.id ? ' active' : '') + '" data-click=\'' + JSON.stringify([['setIqraPlusTab', t.id]]) + '\'>' + _esc(t.label) + '</button>';
    }).join('');

    return (
      '<div class="modal-head">' +
        '<div>' +
          '<div class="modal-kicker">Подписка и расширенные инструменты</div>' +
          '<h2 class="modal-title" id="iqra-plus-title">Кабинет «Икра+»</h2>' +
        '</div>' +
        '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
      '<div class="modal-body-pad ip-body">' +
        _renderGateBanner() +
        '<div class="ip-tabs" role="tablist" aria-label="Разделы Икра+">' + tabsHtml + '</div>' +
        _renderStatusBox() +
        '<div id="ip-tab-panel">' + _renderTabContent() + '</div>' +
      '</div>'
    );
  }

  function _renderModalBody() {
    var modal = document.getElementById('modal-content');
    if (modal && modal.querySelector('#iqra-plus-title')) {
      modal.innerHTML = _renderModalHtml();
      return;
    }
    if (typeof showModal === 'function') {
      showModal(_renderModalHtml(), { className: 'iqra-plus-modal', labelId: 'iqra-plus-title' });
    }
  }

  function openIqraPlusModal(initialTab) {
    if (initialTab && TABS.some(function (t) { return t.id === initialTab; })) {
      _activeTab = initialTab;
    }
    _statusMsg = '';
    _statusKind = '';
    if (_activeTab === 'audio') {
      _refreshAudioCacheCount().then(function () { _renderModalBody(); });
    }
    _renderModalBody();
  }

  function setIqraPlusTab(tabId) {
    if (!TABS.some(function (t) { return t.id === tabId; })) return;
    _activeTab = tabId;
    _statusMsg = '';
    _statusKind = '';
    if (tabId === 'audio') {
      _refreshAudioCacheCount().then(function () { _renderModalBody(); });
    }
    _renderModalBody();
  }

  async function iqraPlusCloudSyncNow() {
    if (!_requirePro('pro_cloud_sync', 'Облачная синхронизация')) return;
    if (typeof IqraCloudSync === 'undefined') {
      _setStatus('Модуль синхронизации не загружен.', 'error');
      _renderModalBody();
      return;
    }
    _setStatus('Сверка и отправка данных в защищённое облако...', '');
    _renderModalBody();
    try {
      var res = await IqraCloudSync.syncNow();
      if (res && res.ok) {
        _setStatus('Синхронизация завершена без потерь.', 'ok');
        if (typeof showMarkToast === 'function') showMarkToast('Облако синхронизировано');
      } else if (res && res.reason === 'auth_required') {
        _setStatus('Войдите через Google в меню «Аккаунт и устройства», чтобы синхронизироваться.', 'error');
      } else {
        _setStatus('Синхронизация недоступна в текущем сеансе.', 'error');
      }
    } catch (e) {
      _setStatus('Не удалось завершить облачную синхронизацию. Проверьте сеть.', 'error');
    }
    _renderModalBody();
  }

  async function iqraPlusCloudPull() {
    if (!_requirePro('pro_cloud_sync', 'Загрузка из облака')) return;
    if (typeof IqraCloudSync === 'undefined') return;
    _setStatus('Загрузка и бережное слияние данных из облака...', '');
    _renderModalBody();
    try {
      var res = await IqraCloudSync.pullAndMerge();
      if (res && res.ok) {
        _setStatus(res.pulled ? 'Облачная копия объединена с локальными данными.' : 'В облаке пока нет сохранённой копии.', 'ok');
      } else if (res && res.reason === 'auth_required') {
        _setStatus('Войдите через Google в меню «Аккаунт и устройства».', 'error');
      } else {
        _setStatus('Загрузка не выполнена.', 'error');
      }
    } catch (e) {
      _setStatus('Ошибка загрузки данных из облака.', 'error');
    }
    _renderModalBody();
  }

  function iqraPlusStepQada(field, delta) {
    if (!_requirePro('pro_planner', 'Трекер Када')) return;
    if (typeof state === 'undefined' || !state) return;
    if (!state.qadaTracker || typeof state.qadaTracker !== 'object') {
      state.qadaTracker = { fastsOwed: 0, fastsDone: 0, updatedAt: 0 };
    }
    var d = parseInt(delta, 10) || 0;
    if (field === 'owed') {
      state.qadaTracker.fastsOwed = Math.max(0, Math.min(5000, (state.qadaTracker.fastsOwed || 0) + d));
    } else {
      state.qadaTracker.fastsDone = Math.max(0, Math.min(5000, (state.qadaTracker.fastsDone || 0) + d));
    }
    state.qadaTracker.updatedAt = Date.now();
    if (typeof save === 'function') save();
    _renderModalBody();
  }

  function iqraPlusResetQada() {
    if (!_requirePro('pro_planner', 'Трекер Када')) return;
    if (typeof state === 'undefined' || !state) return;
    state.qadaTracker = { fastsOwed: 0, fastsDone: 0, updatedAt: Date.now() };
    if (typeof save === 'function') save();
    _setStatus('Счётчик Када обнулён.', 'ok');
    _renderModalBody();
  }

  function iqraPlusSelectCourseLesson(lessonId) {
    _activeLessonId = String(lessonId || 'alphabet-28');
    _quizFeedback = null;
    _renderModalBody();
  }

  function iqraPlusAnswerQuiz(lessonId, optIndex) {
    if (!_requirePro('pro_academy_basic', 'Академия чтения')) return;
    if (typeof IqraPlusAcademy === 'undefined' || typeof state === 'undefined' || !state) return;
    var lesson = IqraPlusAcademy.ACADEMY_LESSONS.find(function (l) { return l.id === lessonId; });
    if (!lesson || !lesson.quiz) return;
    var ok = Number(optIndex) === Number(lesson.quiz.correctIndex);
    _quizFeedback = {
      lessonId: lessonId,
      ok: ok,
      message: (ok ? 'Верно! ' : 'Попробуйте снова. ') + lesson.quiz.explanation
    };
    if (ok) {
      if (!state.courseProgress || typeof state.courseProgress !== 'object') {
        state.courseProgress = { completedLessons: [], quizScores: {}, updatedAt: 0 };
      }
      if (!Array.isArray(state.courseProgress.completedLessons)) state.courseProgress.completedLessons = [];
      if (state.courseProgress.completedLessons.indexOf(lessonId) === -1) {
        state.courseProgress.completedLessons.push(lessonId);
      }
      state.courseProgress.quizScores = Object.assign({}, state.courseProgress.quizScores || {});
      state.courseProgress.quizScores[lessonId] = 100;
      state.courseProgress.updatedAt = Date.now();
      if (typeof save === 'function') save();
    }
    _renderModalBody();
  }

  function iqraPlusFilterDiary(cat) {
    _diaryFilter = String(cat || 'all');
    _renderModalBody();
  }

  function iqraPlusAddDiaryEntry() {
    if (!_requirePro('pro_diary', 'Духовный дневник')) return;
    if (typeof state === 'undefined' || !state) return;
    var titleEl = document.getElementById('ip-diary-title');
    var textEl = document.getElementById('ip-diary-text');
    var catEl = document.getElementById('ip-diary-cat');
    var text = textEl ? String(textEl.value || '').trim() : '';
    if (!text) {
      _setStatus('Напишите текст записи перед сохранением.', 'error');
      _renderModalBody();
      return;
    }
    var entry = {
      id: 'd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      ts: Date.now(),
      updatedAt: Date.now(),
      category: (catEl && catEl.value) ? catEl.value : 'reflection',
      title: titleEl ? String(titleEl.value || '').trim().slice(0, 160) : '',
      text: text.slice(0, 4000)
    };
    if (!Array.isArray(state.spiritualDiary)) state.spiritualDiary = [];
    state.spiritualDiary.unshift(entry);
    state.spiritualDiary = state.spiritualDiary.slice(0, 200);
    if (typeof save === 'function') save();
    _setStatus('Запись сохранена в дневник.', 'ok');
    _renderModalBody();
  }

  function iqraPlusDeleteDiaryEntry(entryId) {
    if (!_requirePro('pro_diary', 'Духовный дневник')) return;
    if (typeof state === 'undefined' || !state || !Array.isArray(state.spiritualDiary)) return;
    state.spiritualDiary = state.spiritualDiary.filter(function (d) { return d && d.id !== entryId; });
    if (typeof save === 'function') save();
    _setStatus('Запись удалена.', 'ok');
    _renderModalBody();
  }

  function iqraPlusExportDiary() {
    if (!_requirePro('pro_diary', 'Экспорт дневника')) return;
    var list = (typeof state !== 'undefined' && state && Array.isArray(state.spiritualDiary)) ? state.spiritualDiary : [];
    var txt = list.map(function (d) {
      return '[' + new Date(d.ts || Date.now()).toISOString().slice(0, 10) + '] (' + (d.category || '') + ') ' + (d.title || '') + '\n' + (d.text || '') + '\n';
    }).join('\n---\n\n');
    try {
      var blob = new Blob([txt || 'Дневник пуст'], { type: 'text/plain;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'iqra-diary-' + (typeof todayKey === 'function' ? todayKey() : 'export') + '.txt';
      a.click();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (e) {} }, 1200);
      _setStatus('Дневник сохранён в файл.', 'ok');
    } catch (e) {
      _setStatus('Не удалось экспортировать дневник.', 'error');
    }
    _renderModalBody();
  }

  async function iqraPlusSetDiaryPin() {
    if (!_requirePro('pro_diary', 'Защита дневника')) return;
    if (typeof IqraPlusAcademy === 'undefined' || typeof state === 'undefined' || !state) return;
    var inp = document.getElementById('ip-diary-new-pin');
    var pin = inp ? String(inp.value || '').trim() : '';
    if (!IqraPlusAcademy.isValidPinFormat(pin)) {
      _setStatus('PIN должен состоять из 4–8 цифр.', 'error');
      _renderModalBody();
      return;
    }
    try {
      state.diaryPinHash = await IqraPlusAcademy.hashPin(pin);
      _diaryUnlocked = true;
      if (typeof save === 'function') save();
      _setStatus('PIN-код дневника установлен (SHA-256 с солью).', 'ok');
    } catch (e) {
      _setStatus('Не удалось создать PIN-код в этом браузере.', 'error');
    }
    _renderModalBody();
  }

  async function iqraPlusUnlockDiaryPin() {
    if (typeof IqraPlusAcademy === 'undefined' || typeof state === 'undefined' || !state) return;
    var inp = document.getElementById('ip-diary-unlock-pin');
    var pin = inp ? String(inp.value || '').trim() : '';
    var ok = await IqraPlusAcademy.verifyPin(pin, state.diaryPinHash || '');
    if (ok) {
      _diaryUnlocked = true;
      _setStatus('Дневник разблокирован.', 'ok');
    } else {
      _setStatus('Неверный PIN-код.', 'error');
    }
    _renderModalBody();
  }

  function iqraPlusClearDiaryPin() {
    if (!_requirePro('pro_diary', 'Защита дневника')) return;
    if (typeof state === 'undefined' || !state) return;
    state.diaryPinHash = '';
    _diaryUnlocked = false;
    if (typeof save === 'function') save();
    _setStatus('PIN-защита дневника снята.', 'ok');
    _renderModalBody();
  }

  async function iqraPlusStartMushafExam() {
    if (!_requirePro('pro_hifz', 'Экзамен Хифз+')) return;
    var inp = document.getElementById('ip-exam-page');
    var page = Math.max(1, Math.min(604, parseInt((inp && inp.value) || (_examState && _examState.page) || '1', 10) || 1));
    _setStatus('Загрузка разметки страницы Мусхафа...', '');
    _renderModalBody();
    try {
      var meta = await _getMushafMeta();
      var arch = (typeof IqraArchitecture !== 'undefined') ? IqraArchitecture : null;
      var qArr = (typeof state !== 'undefined' && state && Array.isArray(state.quran)) ? state.quran : [];
      var slice = (arch && typeof arch.computeMushafPageSlice === 'function')
        ? arch.computeMushafPageSlice(meta, qArr, page, typeof parseAyahs === 'function' ? parseAyahs : null)
        : null;
      var items = [];
      if (slice && Array.isArray(slice.sections)) {
        slice.sections.forEach(function (sec) {
          (sec.ayahs || []).forEach(function (a) {
            items.push({
              quranId: sec.quranId,
              surahNum: sec.surahNumber,
              ayahIdx: a.idx,
              ar: a.data && a.data.ar ? a.data.ar : '',
              trn: a.data && a.data.trn ? a.data.trn : ''
            });
          });
        });
      }
      if (!items.length) {
        _setStatus('Для выбранной страницы не найдено аятов.', 'error');
        _examState = null;
      } else {
        _examState = { page: page, items: items.slice(0, 12), index: 0, revealed: false };
        _statusMsg = '';
      }
    } catch (e) {
      _setStatus('Не удалось загрузить страницу для экзамена.', 'error');
    }
    _renderModalBody();
  }

  function iqraPlusRevealExamAyah() {
    if (_examState) _examState.revealed = true;
    _renderModalBody();
  }

  function iqraPlusRateExamAyah(grade) {
    if (!_examState || _examState.index >= _examState.items.length) return;
    var cur = _examState.items[_examState.index];
    if (typeof IqraSrs !== 'undefined' && typeof state !== 'undefined' && state) {
      if (!state.srsCards || typeof state.srsCards !== 'object') state.srsCards = {};
      var key = cur.quranId + ':' + cur.ayahIdx;
      var prev = state.srsCards[key] || IqraSrs.createCard(cur.quranId, cur.ayahIdx);
      state.srsCards[key] = IqraSrs.review(prev, grade === 'good' ? 'good' : 'again');
      if (typeof save === 'function') save();
    }
    _examState.index += 1;
    _examState.revealed = false;
    _renderModalBody();
  }

  function iqraPlusPracticeWeakWord(quranId, ayahIdx) {
    if (typeof closeModal === 'function') closeModal();
    if (typeof openMemorizeById === 'function') {
      openMemorizeById(quranId, ayahIdx);
    }
  }

  async function iqraPlusDownloadJuz() {
    if (!_requirePro('pro_custom_audio_packs', 'Офлайн-загрузка Джузов')) return;
    if (_juzBusy) return;
    var sel = document.getElementById('ip-juz-select');
    var juzNum = Math.max(1, Math.min(30, parseInt((sel && sel.value) || '30', 10) || 30));
    if (typeof caches === 'undefined' || typeof IqraAudio === 'undefined') {
      _setStatus('Кэш аудио недоступен в текущем окружении.', 'error');
      _renderModalBody();
      return;
    }
    _juzBusy = true;
    _juzProgressPct = 0;
    _setStatus('Подготовка списка аятов Джуза ' + juzNum + '...', '');
    _renderModalBody();
    try {
      var meta = await _getMushafMeta();
      if (!meta || !Array.isArray(meta.juzs)) throw new Error('no_meta');
      var startPair = meta.juzs[juzNum - 1] || [78, 1];
      var nextPair = juzNum < 30 ? meta.juzs[juzNum] : [115, 1];
      var sFrom = startPair[0];
      var aFrom = startPair[1];
      var sTo = nextPair[0];
      var aTo = nextPair[1];

      var urls = [];
      for (var s = sFrom; s <= Math.min(114, sTo); s++) {
        var totalA = IqraAudio.SURAH_AYAH_COUNTS[s - 1] || 1;
        var startA = (s === sFrom) ? aFrom : 1;
        var endA = (s === sTo && aTo > 1) ? (aTo - 1) : ((s === sTo && aTo === 1) ? 0 : totalA);
        for (var a = startA; a <= endA; a++) {
          var u = IqraAudio.buildAyahAudioUrl(s, a - 1);
          if (u) urls.push(u);
        }
      }

      var cache = await caches.open('iqra-audio-v1');
      var saved = 0;
      var failed = 0;
      for (var i = 0; i < urls.length; i += 4) {
        var batch = urls.slice(i, i + 4);
        await Promise.all(batch.map(function (u) {
          return cache.match(u).then(function (hit) {
            if (hit) { saved++; return; }
            return fetch(u).then(function (r) {
              if (r && r.ok) {
                saved++;
                return cache.put(u, r);
              }
              failed++;
            }).catch(function () { failed++; });
          });
        }));
        var processed = Math.min(urls.length, i + batch.length);
        _juzProgressPct = urls.length ? Math.round((processed / urls.length) * 100) : 100;
        if (i % 8 === 0 || processed === urls.length) {
          _setStatus('Загрузка Джуза ' + juzNum + ': ' + saved + ' / ' + urls.length + ' (' + _juzProgressPct + '%)...', '');
          _renderModalBody();
        }
      }
      await _refreshAudioCacheCount();
      if (failed > 0) {
        _setStatus('Джуз ' + juzNum + ' загружен частично (' + saved + ' из ' + urls.length + ', пропущено ' + failed + '). Проверьте сеть и повторите.', 'error');
      } else {
        _setStatus('Джуз ' + juzNum + ' подготовлен для офлайна (' + saved + ' из ' + urls.length + ' файлов).', 'ok');
      }
    } catch (e) {
      _setStatus('Не удалось загрузить Джуз. Проверьте подключение к сети.', 'error');
    } finally {
      _juzBusy = false;
      _juzProgressPct = 0;
      _renderModalBody();
    }
  }

  async function iqraPlusClearAudioCache() {
    if (typeof caches === 'undefined') return;
    try {
      await caches.delete('iqra-audio-v1');
      _cachedAudioCount = 0;
      _setStatus('Офлайн-кэш аудио очищен.', 'ok');
    } catch (e) {
      _setStatus('Не удалось очистить кэш.', 'error');
    }
    _renderModalBody();
  }

  root.openIqraPlusModal = openIqraPlusModal;
  root.setIqraPlusTab = setIqraPlusTab;
  root.iqraPlusCloudSyncNow = iqraPlusCloudSyncNow;
  root.iqraPlusCloudPull = iqraPlusCloudPull;
  root.iqraPlusDownloadJuz = iqraPlusDownloadJuz;
  root.iqraPlusClearAudioCache = iqraPlusClearAudioCache;
  root.iqraPlusStepQada = iqraPlusStepQada;
  root.iqraPlusResetQada = iqraPlusResetQada;
  root.iqraPlusSelectCourseLesson = iqraPlusSelectCourseLesson;
  root.iqraPlusAnswerQuiz = iqraPlusAnswerQuiz;
  root.iqraPlusAddDiaryEntry = iqraPlusAddDiaryEntry;
  root.iqraPlusDeleteDiaryEntry = iqraPlusDeleteDiaryEntry;
  root.iqraPlusFilterDiary = iqraPlusFilterDiary;
  root.iqraPlusExportDiary = iqraPlusExportDiary;
  root.iqraPlusSetDiaryPin = iqraPlusSetDiaryPin;
  root.iqraPlusUnlockDiaryPin = iqraPlusUnlockDiaryPin;
  root.iqraPlusClearDiaryPin = iqraPlusClearDiaryPin;
  root.iqraPlusStartMushafExam = iqraPlusStartMushafExam;
  root.iqraPlusRevealExamAyah = iqraPlusRevealExamAyah;
  root.iqraPlusRateExamAyah = iqraPlusRateExamAyah;
  root.iqraPlusPracticeWeakWord = iqraPlusPracticeWeakWord;
})(typeof window !== 'undefined' ? window : globalThis);
