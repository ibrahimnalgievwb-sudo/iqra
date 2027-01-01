"use strict";

(function (root) {
  var _activeTab = 'sync';
  var _statusMsg = '';
  var _statusKind = ''; // 'ok' | 'error' | ''
  var _activeLessonId = 'alphabet-28';
  var _quizFeedback = null;
  var _diaryFilter = 'all';
  var _diaryUnlocked = false;
  var _examState = null; // { page, items: [{ quranId, surahNum, ayahIdx, ar, trn }], index, revealed }
  var _juzBusy = false;
  var _juzProgressPct = 0;
  var _syncBusy = false;
  var _authBusy = false;
  var _cachedAudioCount = null;
  var _storageQuotaLabel = '';
  var _mushafMetaCache = null;
  var _juzAbort = null;
  var _recObj = null;
  var _recChunks = [];
  var _recUrl = '';
  var _recBusy = false;
  var _recErr = '';
  var _refAudio = null;
  var _lastDelDiary = null;
  var _lastQadaReset = null;

  var TABS = [
    { id: 'sync', label: 'Облако' },
    { id: 'hifz', label: 'Хифз+' },
    { id: 'planner', label: 'Када' },
    { id: 'academy', label: 'Академия' },
    { id: 'diary', label: 'Дневник' },
    { id: 'audio', label: 'Джузы' }
  ];

  function _pl(n, one, few, many) {
    var a = Math.abs(Number(n) || 0) % 100, b = a % 10;
    return (a > 10 && a < 20) ? many : (b > 1 && b < 5 ? few : (b === 1 ? one : many));
  }
  function _esc(s) {
    return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function _st() { return typeof state !== 'undefined' && state ? state : null; }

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
    _statusMsg = (featureName || 'Эта возможность') + ' входит в доступ «Икра+». Активируйте токен в аккаунте.';
    if (typeof showMarkToast === 'function') showMarkToast('Активируйте Икра+ для полного доступа', 2600);
    _renderModalBody();
    return false;
  }

  function _getAuthInfo() {
    return (typeof window !== 'undefined' && ((window.IqraDevTokenClient && window.IqraDevTokenClient.getAuthSummary && window.IqraDevTokenClient.getAuthSummary()) || window.__iqraAuthSummary))
      || { signedIn: false, email: '', displayName: '', initials: 'Г', isAdmin: false, sdkReady: false };
  }

  function _refreshAuthInBackground() {
    if (typeof window === 'undefined' || typeof window._ensureDevTokenClient !== 'function') return;
    window._ensureDevTokenClient().then(function (client) {
      if (!client || !client.getSdkContext) return;
      return client.getSdkContext().then(function (ctx) {
        if (!ctx || !ctx.fbAuth || !ctx.auth) return;
        if (ctx.auth.currentUser) return _renderModalBody(true);
        var timer = setTimeout(function () { _renderModalBody(true); }, 1800);
        var unsub = ctx.fbAuth.onAuthStateChanged(ctx.auth, function () { clearTimeout(timer); try { unsub(); } catch (e) {} _renderModalBody(true); });
      });
    }).catch(function () {});
  }

  async function _getMushafMeta() {
    if (_mushafMetaCache) return _mushafMetaCache;
    if (typeof loadMushafMeta === 'function') return (_mushafMetaCache = await loadMushafMeta());
    var r = await fetch('./data/mushaf_meta.json');
    if (r && r.ok) _mushafMetaCache = await r.json();
    return _mushafMetaCache;
  }

  async function _refreshAudioCacheCount() {
    if (typeof caches === 'undefined') _cachedAudioCount = 0;
    else {
      try { _cachedAudioCount = (await (await caches.open('iqra-audio-v1')).keys()).length || 0; }
      catch (e) { _cachedAudioCount = 0; }
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
        var est = await navigator.storage.estimate();
        if (est && typeof est.usage === 'number') {
          var q = (typeof est.quota === 'number' && est.quota > 0) ? Math.round(est.quota / 1048576) : 0;
          _storageQuotaLabel = (est.usage / 1048576).toFixed(1) + (q ? (' / ' + q + ' МБ') : ' МБ');
        }
      }
    } catch (e) {}
    return _cachedAudioCount;
  }

  function _setStatus(msg, kind) {
    _statusMsg = msg || '';
    _statusKind = kind || '';
  }

  function _done(msg, kind) {
    _setStatus(msg, kind);
    _renderModalBody();
  }

  function _devSt() {
    return (typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.getAccessStatus === 'function')
      ? IqraDevAccess.getAccessStatus()
      : { active: false, devAccess: false, hasStoredRef: false, deviceCount: 0, maxDevices: 10, platform: 'Browser' };
  }
  function _pillTab(act, lbl, active) {
    return '<button type="button" class="ip-tab' + (active ? ' active' : '') + '" data-click=\'' + act + '\'>' + lbl + '</button>';
  }
  function _playUrl(url) {
    try { if (_refAudio) _refAudio.pause(); _refAudio = new Audio(url); _refAudio.play().catch(function () {}); } catch (e) {}
  }

  function _renderProfileHeader() {
    var auth = _getAuthInfo(), hasPro = _hasPro('pro_cloud_sync'), st = _devSt();
    var title = auth.signedIn ? (auth.displayName || 'Профиль Google') : 'Гость';
    var tier = hasPro ? ('Икра+ · ' + st.deviceCount + '/' + st.maxDevices) : (st.hasStoredRef ? 'Запомнено' : 'Базовый');
    var sub = auth.signedIn ? (auth.email + ' · ' + tier) : tier;
    var devBtn = (auth.isAdmin || st.devAccess) ? _btn('[["closeModal"],["openDevCabinet"]]', 'Кабинет', true, true) : '';
    var hideDupLogin = !auth.signedIn && _activeTab === 'sync';
    var cta = hideDupLogin ? devBtn
      : (!auth.signedIn ? devBtn + _btn('[["iqraPlusSignInGoogle"]]', _authBusy ? 'Вход…' : 'Войти', true, true, _authBusy)
      : devBtn + _btn('[["openDevAccessModal"]]', hasPro ? 'Устройства' : 'Токен', true, true));
    return '<div class="ip-profile-bar"><div class="ip-profile-left"><div class="auth-avatar' + (auth.signedIn ? '' : ' is-guest') + '" aria-hidden="true">' +
      (auth.signedIn ? _esc(auth.initials || 'И') : '<svg class="ico ico-sm"><use href="#i-user"/></svg>') +
      '</div><div class="ip-profile-meta"><div class="ip-profile-name">' + _esc(title) + '</div>' +
      '<div class="ip-profile-sub">' + _esc(sub) + '</div></div></div>' + (cta ? '<div class="ip-profile-cta">' + cta + '</div>' : '') + '</div>';
  }

  function _renderStatusBox() {
    if (!_statusMsg) return '';
    var cls = _statusKind === 'error' ? ' is-error' : (_statusKind === 'ok' ? ' is-ok' : '');
    return '<div class="ip-status' + cls + '" role="status" aria-live="polite">' + _esc(_statusMsg) + '</div>';
  }

  function _metrics(arr, cols) {
    var c = cols || (arr.length === 2 ? 2 : 3);
    return '<div class="ip-metric-strip is-cols-' + c + '">' + arr.map(function (m) {
      return '<div class="ip-metric"><span class="ip-metric-val">' + _esc(String(m[0])) + '</span><span class="ip-metric-lbl">' + _esc(m[1]) + '</span></div>';
    }).join('') + '</div>';
  }

  function _row(title, sub, rightHtml, cls) {
    return '<div class="ip-row' + (cls ? ' ' + cls : '') + '"><div class="ip-row-copy"><div class="ip-row-title">' + _esc(title) + '</div>' +
      (sub ? '<div class="ip-row-sub">' + _esc(sub) + '</div>' : '') + '</div>' + (rightHtml || '') + '</div>';
  }

  function _progress(val) {
    var pct = Math.max(0, Math.min(100, Number(val) || 0));
    return '<progress class="ip-progress ip-progress-track" value="' + pct + '" max="100"></progress>';
  }

  function _btn(actJson, lbl, sec, inline, dis, id, ico) {
    var cls = 'btn' + (sec ? ' secondary' : '') + (inline ? ' btn-inline' : '');
    var i = ico ? '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-' + ico + '"/></svg>' : '';
    return '<button type="button" class="' + cls + '"' + (id ? ' id="' + id + '"' : '') + ' data-click=\'' + actJson + '\'' + (dis ? ' disabled' : '') + '>' + i + (i ? '<span>' + lbl + '</span>' : lbl) + '</button>';
  }

  function _card(title, body, sub, headRight) {
    var hd = headRight ? '<div class="ip-card-head"><div class="ip-card-title">' + title + '</div>' + headRight + '</div>' : '<div class="ip-card-title">' + title + '</div>';
    return '<div class="ip-card">' + hd + (sub ? '<div class="ip-card-sub">' + sub + '</div>' : '') + body + '</div>';
  }

  function _renderLockedCard(title, summary) {
    var auth = _getAuthInfo();
    return '<div class="ip-card ip-locked-card">' +
      '<div class="ip-lock-icon" aria-hidden="true"><svg class="ico"><use href="#i-key"/></svg></div>' +
      '<div class="ip-card-title">' + _esc(title) + '</div>' +
      '<div class="ip-card-sub">' + _esc(summary) + ' Доступно разработчику и владельцам токена «Икра+».</div>' +
      '<div class="ip-actions-row">' +
        _btn('[["openDevAccessModal"]]', 'Активировать токен', false, false, false, '', 'key') +
        (!auth.signedIn ? _btn('[["iqraPlusSignInGoogle"]]', _authBusy ? 'Подключение…' : 'Войти через Google', true, false, _authBusy, '', 'user') : '') +
      '</div></div>';
  }

  function _renderAnalyticsCard() {
    var s = _st();
    if (!s || !_hasPro('pro_advanced_analytics')) return '';
    var hist = s.history || {}, sum7 = 0, streak = 0, broken = false, now = new Date();
    for (var i = 0; i < 30; i++) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      var k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      var t = (hist[k] && Number(hist[k].total)) || 0;
      if (i < 7) sum7 += t;
      if (!broken && t > 0) streak++;
      else if (i > 0) broken = true;
    }
    var cards = Object.keys(s.srsCards || {}), mastered = 0;
    cards.forEach(function (ck) { if ((s.srsCards[ck] && Number(s.srsCards[ck].interval)) >= 21) mastered++; });
    var masteryPct = cards.length ? Math.round((mastered / cards.length) * 100) + '%' : '0%';
    var kp = (s.settings && s.settings.khatmPlan) || {};
    var remPages = Math.max(0, 604 - (Number(kp.currentPage) || 1) + 1);
    var lessonsDone = (s.courseProgress && Array.isArray(s.courseProgress.completedLessons)) ? s.courseProgress.completedLessons.length : 0;
    var diaryCnt = Array.isArray(s.spiritualDiary) ? s.spiritualDiary.length : 0;
    return _card('Расширенная аналитика (локально)',
      _metrics([[sum7, 'За 7 дней'], [streak + ' дн.', 'Серия'], [masteryPct, 'Закреплено SM-2'], [remPages + ' стр.', 'До хатма'], [lessonsDone, 'Уроков'], [diaryCnt, 'Записей']]) +
      '<div class="ip-actions-row">' + _btn('[["openEncryptedBackupModal"]]', 'Зашифр. копия', true, false, false, '', 'shield') + '</div>',
      'Расчёт выполняется только на этом устройстве без передачи телеметрии.');
  }

  function _stopVoiceMedia() {
    if (_recObj && _recObj.state !== 'inactive') { try { _recObj.stop(); } catch (e) {} }
    if (_recObj && _recObj.stream) { try { _recObj.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
    _recObj = null; _recBusy = false;
    if (_refAudio) { try { _refAudio.pause(); } catch (e) {} _refAudio = null; }
  }

  function _clearVoiceClip() {
    _stopVoiceMedia();
    if (_recUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) { try { URL.revokeObjectURL(_recUrl); } catch (e) {} }
    _recUrl = ''; _recChunks = []; _recErr = '';
  }

  function _renderSyncTab() {
    var auth = _getAuthInfo(), hasPro = _hasPro('pro_cloud_sync'), s = _st(), st = _devSt();
    var syncPrefs = (s && s.settings && s.settings.syncPrefs) || {};
    var lastAt = syncPrefs.lastCloudSyncAt ? new Date(syncPrefs.lastCloudSyncAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'Ещё не было';
    var learnedSurahs = (s && s.quranProgress) ? Object.keys(s.quranProgress).length : 0;
    var bmCount = (s && Array.isArray(s.bookmarks)) ? s.bookmarks.length : 0;

    if (!auth.signedIn) {
      return _card('Облачный профиль и синхронизация',
        '<div class="ip-actions-row">' +
          _btn('[["iqraPlusSignInGoogle"]]', _authBusy ? 'Подключение…' : 'Войти через Google', false, false, _authBusy, '', 'user') +
          _btn('[["openDevAccessModal"]]', 'Активировать токен', true, false, false, '', 'key') +
        '</div>',
        'Войдите через Google, чтобы синхронизировать прогресс чтения, закладки, карточки Хифза, Када и дневник между устройствами без потери локальных данных.') +
        _card('Локальные данные на устройстве', _metrics([[learnedSurahs, 'Сур отмечено'], [bmCount, 'Закладок'], [hasPro ? 'Икра+' : 'Базовый', 'Режим']]));
    }

    if (!hasPro) {
      return _card('Аккаунт подключён · Требуется токен Икра+',
        '<div class="ip-actions-row">' + _btn('[["openDevAccessModal"]]', 'Ввести токен доступа', false, false, false, '', 'key') + '</div>',
        'Профиль <strong>' + _esc(auth.email) + '</strong> готов. Для включения облачной синхронизации и кабинета введите 24-значный токен.');
    }

    var qSub = { hifz: 'SM-2 и экзамен', planner: 'Посты и Сунна', academy: '28 букв и махрадж', diary: 'Личные записи', audio: 'Без сети 1.0×' };
    var quickTiles = '<div class="ip-quick-grid">' + TABS.slice(1).map(function (t) {
      return '<button type="button" class="ip-quick-tile" data-click=\'' + JSON.stringify([['setIqraPlusTab', t.id]]) + '\'><span>' + _esc(t.label) + '</span><small>' + _esc(qSub[t.id] || '') + '</small></button>';
    }).join('') + '</div>';
    return _card('Облачный узел синхронизации',
      _metrics([[(st.deviceCount || 0) + '/' + (st.maxDevices || 10), 'Устройств'], [learnedSurahs + '/' + bmCount, 'Сур / закл.'], [lastAt, 'Обновлено']]) +
      '<div class="ip-actions-row">' +
        _btn('[["iqraPlusCloudSyncNow"]]', _syncBusy ? 'Синхронизация…' : 'Синхронизировать', false, false, _syncBusy, 'ip-sync-now-btn', 'upload') +
        _btn('[["iqraPlusCloudPull"]]', 'Загрузить', true, false, _syncBusy, 'ip-sync-pull-btn', 'download') +
        _btn('[["openDevAccessModal"]]', 'Устройства', true) +
      '</div>' + quickTiles,
      'Аккаунт: ' + _esc(auth.email) + ' · бережное слияние') + _renderAnalyticsCard();
  }

  function _renderHifzTab() {
    if (!_hasPro('pro_hifz')) return _renderLockedCard('Хифз+ и экзамен по Мусхафу', 'Интервальное повторение SM-2, слабые слова, экзамен по 604 страницам и локальная самопроверка голосом.');
    var s = _st(), weakMap = (s && s.hifzWeakSpots) || {};
    var weakKeys = Object.keys(weakMap).filter(function (k) { return weakMap[k] && Array.isArray(weakMap[k].words) && weakMap[k].words.length > 0; });
    var srsCards = (s && s.srsCards) || {}, srsTotal = Object.keys(srsCards).length, srsDue = 0;
    if (typeof IqraSrs !== 'undefined' && IqraSrs.isDue) Object.keys(srsCards).forEach(function (k) { if (IqraSrs.isDue(srsCards[k])) srsDue++; });

    var weakHtml = weakKeys.length
      ? '<div class="ip-list">' + weakKeys.slice(0, 12).map(function (k) {
          var parts = k.split(':'), qId = parts[0] || 'q1', aIdx = parseInt(parts[1] || '0', 10) || 0;
          var qItem = (typeof getQuranById === 'function') ? getQuranById(qId) : null;
          return _row((qItem ? qItem.title : qId) + ' · аят ' + (aIdx + 1), 'Слабых слов: ' + weakMap[k].words.length,
            _btn(JSON.stringify([['iqraPlusPracticeWeakWord', qId, aIdx]]), 'Повторить', true, true));
        }).join('') + '</div>'
      : '<div class="ip-empty-hint">Слабые слова не отмечены. В режиме заучивания нажмите на трудное слово — оно появится здесь.</div>';

    var curPage = (s && s.settings && s.settings.khatmPlan && s.settings.khatmPlan.currentPage) || 1;
    var examHtml = '';
    if (_examState && Array.isArray(_examState.items) && _examState.items.length) {
      if (_examState.index >= _examState.items.length) {
        var acc = Math.round(((_examState.goodCount || 0) / _examState.items.length) * 100);
        examHtml = '<div class="ip-status is-ok">Экзамен по стр. ' + _esc(String(_examState.page)) + ' завершён: верно ' + _esc(String(_examState.goodCount || 0)) + ' из ' + _esc(String(_examState.items.length)) + ' (' + acc + '%).</div>' +
          _btn('[["iqraPlusStartMushafExam"]]', 'Пройти ещё раз', true);
      } else {
        var cur = _examState.items[_examState.index];
        var hintWords = String(cur.ar || '').trim().split(/\s+/).slice(0, 2).join(' ');
        var examPct = Math.round(((_examState.index + 1) / _examState.items.length) * 100);
        var voiceHtml = _hasPro('pro_voice_coaching')
          ? '<div class="ip-voice-bar">' +
              _btn('[["iqraPlusVoiceRecordToggle"]]', _recBusy ? 'Остановить запись' : 'Записать чтение', _recBusy ? false : true, true) +
              (_recUrl ? _btn('[["iqraPlusVoicePlayback"]]', 'Мой голос', true, true) : '') +
              _btn('[["iqraPlusVoiceQariRef"]]', 'Эталон чтеца', true, true) +
              (_recUrl ? _btn('[["iqraPlusVoiceClear"]]', 'Удалить запись', true, true) : '') +
            '</div>' + (_recErr ? '<div class="ip-status is-error">' + _esc(_recErr) + '</div>' : '')
          : '';
        examHtml = '<div class="ip-exam-meta"><span>Страница ' + _esc(String(_examState.page)) + ' · Сура ' + _esc(String(cur.surahNum)) + ':' + _esc(String(cur.ayahIdx + 1)) + '</span>' +
          '<span>' + _esc(String(_examState.index + 1)) + ' / ' + _esc(String(_examState.items.length)) + '</span></div>' +
          _progress(examPct) +
          '<div class="ip-exam-ar ar-font" dir="rtl" lang="ar">' + _esc(_examState.revealed ? cur.ar : (hintWords + ' ...')) + '</div>' +
          (_examState.revealed && cur.trn ? '<div class="ip-card-sub">' + _esc(cur.trn) + '</div>' : '') +
          '<div class="ip-actions-row">' +
            (!_examState.revealed
              ? _btn('[["iqraPlusRevealExamAyah"]]', 'Показать аят целиком')
              : (_btn('[["iqraPlusRateExamAyah","good"]]', 'Помню уверенно') + _btn('[["iqraPlusRateExamAyah","hard"]]', 'Нужно повторить', true))) +
          '</div>' + voiceHtml;
      }
    } else {
      examHtml = '<div class="ip-inline-form"><label class="ip-field ip-grow" for="ip-exam-page"><span>Страница Мусхафа (1–604)</span><input id="ip-exam-page" class="ip-input" type="number" min="1" max="604" value="' + _esc(String(curPage)) + '"></label>' +
        _btn('[["iqraPlusStartMushafExam"]]', 'Начать экзамен', false, false, false, 'ip-start-exam-btn') + '</div>';
    }

    return _card('Интервальное повторение (SM-2)', _metrics([[srsTotal, 'Карточек'], [srsDue, 'К повтору'], [weakKeys.length, 'Аятов со словами']]) + weakHtml) +
      _card('Экзамен по странице Мусхафа (604)', examHtml, 'Подсказка, сверка, запись в SM-2 и локальная голосовая самопроверка без отправки аудио в облако.');
  }

  function _renderPlannerTab() {
    if (!_hasPro('pro_planner')) return _renderLockedCard('Трекер постов и Када', 'Планирование восполнения постов с выбором темпа и календарь Сунна-постов по Умм аль-Кура.');
    var acad = (typeof IqraPlusAcademy !== 'undefined') ? IqraPlusAcademy : null, s = _st();
    var qt = (s && s.qadaTracker) || { fastsOwed: 0, fastsDone: 0, weeklyPace: 2 };
    var pace = [1, 2, 3].indexOf(Number(qt.weeklyPace)) >= 0 ? Number(qt.weeklyPace) : 2;
    var plan = acad ? acad.computeQadaPlan(qt, pace) : { fastsOwed: qt.fastsOwed || 0, fastsDone: qt.fastsDone || 0, remaining: Math.max(0, (qt.fastsOwed || 0) - (qt.fastsDone || 0)), progressPct: 0, estimatedWeeks: 0 };
    var now = new Date(), sunnah = acad ? acad.computeSunnahFastsForMonth(now.getFullYear(), now.getMonth()) : { days: [] };
    var monthTitle = now.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
    var paceBtns = [1, 2, 3].map(function (n) { return _pillTab(JSON.stringify([['iqraPlusSetQadaPace', n]]), n + ' / нед.', pace === n); }).join('');

    var fastRows = (sunnah.days || []).slice(0, 14).map(function (d) {
      var kindClass = d.forbidden ? 'is-forbidden' : (d.obligatory ? 'is-obligatory' : 'is-sunnah');
      var kindText = d.forbidden ? 'Не поститься' : (d.obligatory ? 'Фард' : 'Сунна');
      return _row(d.day + ' (' + d.weekday + ') · ' + d.hijriLabel, d.reasons.join(' · '), '<span class="ip-status-tag ' + kindClass + '">' + kindText + '</span>');
    }).join('');

    return _card('Восполнение постов (Када)',
      _progress(plan.progressPct || 0) +
      _metrics([[plan.fastsOwed, 'Всего'], [plan.fastsDone, 'Готово'], [plan.remaining, 'Осталось · ' + plan.estimatedWeeks + ' нед.']]) +
      '<div class="ip-pace-seg" role="group" aria-label="Темп восполнения">' + paceBtns + '</div>' +
      '<div class="ip-stepper-grid">' +
        '<div class="ip-stepper"><span class="ip-stepper-lbl">Долг</span><div class="ip-stepper-btns"><button type="button" class="ip-step-btn" aria-label="Уменьшить долг" data-click=\'[["iqraPlusStepQada","owed",-1]]\'>−</button><button type="button" class="ip-step-btn" aria-label="Увеличить долг" data-click=\'[["iqraPlusStepQada","owed",1]]\'>+</button></div></div>' +
        '<div class="ip-stepper"><span class="ip-stepper-lbl">Выполнено</span><div class="ip-stepper-btns"><button type="button" class="ip-step-btn" aria-label="Отменить день" data-click=\'[["iqraPlusStepQada","done",-1]]\'>−</button><button type="button" class="ip-step-btn is-gold" aria-label="Засчитать день" data-click=\'[["iqraPlusStepQada","done",1]]\'>+</button></div></div>' +
      '</div>' +
      '<div class="ip-card-foot">' + _btn('[["iqraPlusResetQada"]]', 'Сбросить счётчик', true, true) + '</div>',
      '', '<span class="ip-num-chip">' + _esc(String(plan.progressPct || 0)) + '%</span>') +
      _card('Сунна-посты · ' + _esc(monthTitle),
        '<div class="ip-list">' + (fastRows || '<div class="ip-empty-hint">Нет данных календаря.</div>') + '</div>',
        'Умм аль-Кура: понедельник, четверг, Белые дни (13–15), Ашура, Арафа, Шавваль.');
  }

  function _renderAcademyTab() {
    if (!_hasPro('pro_academy_basic')) return _renderLockedCard('Академия чтения Корана', '28 букв с 4 формами написания, огласовки, махрадж и проверка знаний по каждому уроку.');
    var acad = (typeof IqraPlusAcademy !== 'undefined') ? IqraPlusAcademy : null, s = _st();
    if (!acad) return _card('', '', 'Модуль академии загружается…');
    var cp = (s && s.courseProgress) || { completedLessons: [], quizScores: {} };
    var completed = Array.isArray(cp.completedLessons) ? cp.completedLessons : [];
    var lesson = acad.ACADEMY_LESSONS.find(function (l) { return l.id === _activeLessonId; }) || acad.ACADEMY_LESSONS[0];
    var totalLessons = acad.ACADEMY_LESSONS.length || 1, pct = Math.round((completed.length / totalLessons) * 100);

    var lessonBtns = acad.ACADEMY_LESSONS.map(function (l) { return _pillTab(JSON.stringify([['iqraPlusSelectCourseLesson', l.id]]), _esc(l.title) + (completed.indexOf(l.id) >= 0 ? ' ✓' : ''), l.id === lesson.id); }).join('');

    var bodyHtml = '';
    if (lesson.type === 'alphabet') {
      bodyHtml = '<div class="ip-alpha-grid">' + acad.ARABIC_ALPHABET.map(function (ch) {
        return '<div class="ip-alpha-cell"><div class="ip-alpha-main ar-font" dir="rtl" lang="ar">' + _esc(ch.letter) + '</div>' +
          '<div class="ip-alpha-forms ar-font" dir="rtl" lang="ar">' + _esc(ch.forms.initial + ' ' + ch.forms.medial + ' ' + ch.forms.final) + '</div>' +
          '<div class="ip-alpha-name">' + _esc(ch.name) + '</div><div class="ip-alpha-sub">' + _esc(ch.makhraj) + ' · ' + _esc(ch.soundRu) + '</div>' +
          '<div class="ip-alpha-sub"><span class="ar-font" dir="rtl" lang="ar">' + _esc(ch.exampleAr) + '</span> (' + _esc(ch.exampleRu) + ')</div></div>';
      }).join('') + '</div>';
    } else if (lesson.type === 'harakat') {
      bodyHtml = '<div class="ip-list">' + acad.HARAKAT_LESSONS.map(function (h) {
        return '<div class="ip-row"><div class="ip-row-copy"><div class="ip-row-title">' + _esc(h.name) + ' (<span class="ar-font" dir="rtl" lang="ar">' + _esc(h.symbol) + '</span>)</div><div class="ip-row-sub">' + _esc(h.sound) + '</div></div><span class="ip-ar-chip ar-font" dir="rtl" lang="ar">' + _esc(h.ex) + '</span></div>';
      }).join('') + '</div>';
    } else if (lesson.type === 'makharij') {
      bodyHtml = '<div class="ip-list">' + acad.MAKHARIJ_REGIONS.map(function (r) {
        return _row(r.name, r.desc, '<span class="ip-ar-chip ar-font" dir="rtl" lang="ar">' + _esc(r.letters) + '</span>');
      }).join('') + '</div>';
    } else {
      bodyHtml = '<div class="ip-list">' + (lesson.notes || []).map(function (n) { return _row(n); }).join('') + '</div>';
    }

    var quizHtml = '';
    if (lesson.quiz) {
      var optsHtml = lesson.quiz.options.map(function (opt, idx) {
        var cls = (_quizFeedback && _quizFeedback.lessonId === lesson.id && idx === lesson.quiz.correctIndex) ? ' is-correct' : '';
        return '<button type="button" class="ip-quiz-opt' + cls + '" data-click=\'' + JSON.stringify([['iqraPlusAnswerQuiz', lesson.id, idx]]) + '\'>' + _esc(opt) + '</button>';
      }).join('');
      var fbHtml = (_quizFeedback && _quizFeedback.lessonId === lesson.id)
        ? '<div class="ip-status ' + (_quizFeedback.ok ? 'is-ok' : 'is-error') + '">' + _esc(_quizFeedback.message) + '</div>' : '';
      quizHtml = '<div class="ip-quiz-box"><div class="ip-card-title">Проверка знаний</div><div class="ip-card-sub">' + _esc(lesson.quiz.question) + '</div><div class="ip-quiz-opts">' + optsHtml + '</div>' + fbHtml + '</div>';
    }

    return _card('Академия чтения Корана',
      _progress(pct) + '<div class="ip-subtabs">' + lessonBtns + '</div><div class="ip-card-sub">' + _esc(lesson.summary) + '</div>' + bodyHtml + quizHtml,
      '', '<span class="ip-num-chip">' + _esc(String(completed.length)) + ' / ' + _esc(String(totalLessons)) + '</span>');
  }

  function _renderDiaryTab() {
    if (!_hasPro('pro_diary')) return _renderLockedCard('Личный духовный дневник', 'Записи благодарности, размышлений и дуа с защитой PIN-кодом и экспортом в файл.');
    var s = _st(), hasPin = !!(s && s.diaryPinHash);
    if (hasPin && !_diaryUnlocked) {
      return '<div class="ip-card ip-diary-lock"><div class="ip-lock-icon" aria-hidden="true"><svg class="ico"><use href="#i-shield"/></svg></div>' +
        '<div class="ip-card-title">Дневник защищён PIN-кодом</div>' +
        '<div class="ip-card-sub">Введите PIN-код (4–8 цифр), чтобы открыть ваши личные записи благодарности и дуа.</div>' +
        '<div class="ip-field ip-pin-wrap"><label for="ip-diary-unlock-pin">PIN-код</label><input id="ip-diary-unlock-pin" class="ip-input ip-pin-input" type="password" inputmode="numeric" maxlength="8" placeholder="••••"></div>' +
        _btn('[["iqraPlusUnlockDiaryPin"]]', 'Разблокировать') + '</div>';
    }

    var entries = (s && Array.isArray(s.spiritualDiary)) ? s.spiritualDiary : [];
    var filtered = _diaryFilter === 'all' ? entries : entries.filter(function (e) { return e && e.category === _diaryFilter; });
    var catNames = { gratitude: 'Благодарность', reflection: 'Размышление', dua: 'Дуа', sabr: 'Сабр' };

    var filterBtns = [['all', 'Все'], ['gratitude', 'Благодарность'], ['reflection', 'Размышление'], ['dua', 'Дуа'], ['sabr', 'Сабр']].map(function (c) { return _pillTab(JSON.stringify([['iqraPlusFilterDiary', c[0]]]), c[1], _diaryFilter === c[0]); }).join('');

    var listHtml = filtered.length
      ? '<div class="ip-list">' + filtered.slice(0, 30).map(function (d) {
          var dtStr = new Date(d.ts || Date.now()).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
          return '<div class="ip-row is-diary"><div class="ip-row-copy"><div class="ip-row-title">' + _esc(d.title || catNames[d.category] || 'Запись') + '</div><div class="ip-row-sub">' + _esc((catNames[d.category] || '') + ' · ' + dtStr) + '</div><div class="ip-diary-text">' + _esc(d.text) + '</div></div>' +
            _btn(JSON.stringify([['iqraPlusDeleteDiaryEntry', d.id]]), 'Удалить', true, true) + '</div>';
        }).join('') + '</div>'
      : '<div class="ip-empty-hint">Записей пока нет. Фиксируйте уроки Корана, благодарность и личные мольбы.</div>';

    var pinControls = hasPin
      ? (_btn('[["iqraPlusLockDiaryNow"]]', 'Закрыть сейчас', true) + _btn('[["iqraPlusClearDiaryPin"]]', 'Снять PIN-код', true))
      : '<div class="ip-inline-form"><input id="ip-diary-new-pin" class="ip-input ip-pin-short" type="password" inputmode="numeric" maxlength="8" placeholder="PIN (4–8 цифр)">' + _btn('[["iqraPlusSetDiaryPin"]]', 'Установить PIN', true) + '</div>';

    return _card('Новая запись в дневнике',
      '<div class="ip-field"><label for="ip-diary-cat">Категория</label><select id="ip-diary-cat" class="ip-select"><option value="gratitude">Благодарность (Шукр)</option><option value="reflection">Размышление над аятом</option><option value="dua">Личная мольба (Дуа)</option><option value="sabr">Терпение (Сабр)</option></select></div>' +
      '<div class="ip-field"><label for="ip-diary-title">Заголовок</label><input id="ip-diary-title" class="ip-input" type="text" maxlength="160" placeholder="Утреннее размышление"></div>' +
      '<div class="ip-field"><label for="ip-diary-text">Текст записи</label><textarea id="ip-diary-text" class="ip-textarea" maxlength="4000" placeholder="Мысль, благодарность или дуа…"></textarea></div>' +
      '<div class="ip-actions-row">' + _btn('[["iqraPlusAddDiaryEntry"]]', 'Сохранить запись') + _btn('[["iqraPlusExportDiary"]]', 'Экспорт (.txt)', true) + (hasPin ? pinControls : '') + '</div>' +
      (!hasPin ? pinControls : '')) +
      _card('Мои записи (' + _esc(String(filtered.length)) + ')', '<div class="ip-subtabs">' + filterBtns + '</div>' + listHtml);
  }

  function _renderAudioTab() {
    if (!_hasPro('pro_custom_audio_packs')) return _renderLockedCard('Офлайн-загрузка Джузов', 'Загрузка целых Джузов на устройство для прослушивания без сети на скорости 1.0×.');
    var s = _st(), recId = (s && s.settings && s.settings.reciterId) || 'ar.alafasy';
    var recName = recId === 'ar.husary' ? 'Махмуд аль-Хусари' : (recId === 'ar.minshawi' ? 'Мухаммад аль-Миншави' : 'Мишари аль-Афаси');
    var cacheLabel = _cachedAudioCount === null ? 'Проверка…' : (_cachedAudioCount + ' ' + _pl(_cachedAudioCount, 'файл', 'файла', 'файлов'));
    var juzOpts = '';
    for (var j = 1; j <= 30; j++) juzOpts += '<option value="' + j + '"' + (j === 30 ? ' selected' : '') + '>Джуз ' + j + (j === 30 ? ' (Амма)' : '') + '</option>';
    var memShort = _storageQuotaLabel ? (_storageQuotaLabel.split('/')[0].trim().replace(/\s*МБ$/, '') + ' МБ') : '';
    return _card('Офлайн-загрузка Джузов',
      _row(recName, 'Текущий чтец · скорость 1.0×', '') +
      _metrics(memShort ? [[cacheLabel, 'В офлайне'], [memShort, 'Занято']] : [[cacheLabel, 'В офлайне']], memShort ? 2 : 2) +
      (_juzBusy ? _progress(_juzProgressPct) : '') +
      '<div class="ip-field"><label for="ip-juz-select">Выберите Джуз (1–30)</label><select id="ip-juz-select" class="ip-select">' + juzOpts + '</select></div>' +
      '<div class="ip-actions-row">' +
        _btn('[["iqraPlusDownloadJuz"]]', _juzBusy ? ('Загрузка ' + _juzProgressPct + '%…') : 'Скачать Джуз', false, false, _juzBusy, 'ip-download-juz-btn', 'download') +
        (_juzBusy ? _btn('[["iqraPlusCancelJuzDownload"]]', 'Остановить', true) : '') +
        _btn('[["iqraPlusClearAudioCache"]]', 'Очистить кэш', true, false, _cachedAudioCount === 0) +
      '</div>',
      'Аудио сохраняется в память устройства (EveryAyah / Islamic Network).');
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
      return '<button type="button" role="tab" aria-selected="' + (_activeTab === t.id ? 'true' : 'false') + '" class="ip-tab' + (_activeTab === t.id ? ' active' : '') + '" data-click=\'' + JSON.stringify([['setIqraPlusTab', t.id]]) + '\'>' + _esc(t.label) + '</button>';
    }).join('');

    return (
      '<div class="modal-head">' +
        '<div>' +
          '<div class="modal-kicker">Личный кабинет</div>' +
          '<h2 class="modal-title" id="iqra-plus-title">Икра+</h2>' +
        '</div>' +
        '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
      '<div class="modal-body-pad ip-body">' +
        _renderProfileHeader() +
        '<div class="ip-tabs" role="tablist" aria-label="Разделы Икра+">' + tabsHtml + '</div>' +
        _renderStatusBox() +
        '<div id="ip-tab-panel">' + _renderTabContent() + '</div>' +
      '</div>'
    );
  }

  function _renderModalBody(onlyIfOpen) {
    if (!onlyIfOpen && typeof document !== 'undefined') {
      var dbgOv = document.getElementById('debug-overlay');
      if (dbgOv && dbgOv.classList) dbgOv.classList.remove('active');
    }
    var modal = typeof document !== 'undefined' ? document.getElementById('modal-content') : null;
    if (modal && modal.querySelector('#iqra-plus-title')) { modal.innerHTML = _renderModalHtml(); return; }
    if (!onlyIfOpen && typeof showModal === 'function') showModal(_renderModalHtml(), { className: 'iqra-plus-modal', labelId: 'iqra-plus-title' });
  }

  function openIqraPlusModal(initialTab) {
    if (initialTab && TABS.some(function (t) { return t.id === initialTab; })) _activeTab = initialTab;
    _statusMsg = ''; _statusKind = '';
    if (_activeTab === 'audio') _refreshAudioCacheCount().then(function () { _renderModalBody(true); });
    _renderModalBody();
    _refreshAuthInBackground();
  }

  function setIqraPlusTab(tabId) {
    if (!TABS.some(function (t) { return t.id === tabId; })) return;
    if (tabId !== 'hifz') _clearVoiceClip();
    _activeTab = tabId; _statusMsg = ''; _statusKind = '';
    if (tabId === 'audio' && _hasPro('pro_custom_audio_packs')) _refreshAudioCacheCount().then(function () { _renderModalBody(true); });
    _renderModalBody();
  }

  async function iqraPlusSignInGoogle() {
    if (_authBusy) return;
    if (typeof window === 'undefined' || typeof window._ensureDevTokenClient !== 'function') return _done('Модуль авторизации недоступен.', 'error');
    _authBusy = true;
    _done('Открываем окно входа Google…', '');
    try {
      var client = await window._ensureDevTokenClient();
      await client.signInWithGoogle();
      if (client.verifyStoredSession) await client.verifyStoredSession().catch(function () {});
      var auth = _getAuthInfo();
      _setStatus('Аккаунт Google подключён: ' + (auth.email || 'проверен'), 'ok');
    } catch (e) {
      var c = e && e.code ? String(e.code) : '';
      var msg = c === 'auth/popup-blocked' ? 'Разрешите всплывающие окна Google.'
        : (c === 'auth/popup-closed-by-user' ? 'Окно входа закрыто.'
        : (c === 'auth/unauthorized-domain' ? 'Домен не добавлен в Authorized domains Firebase Auth.' : 'Ошибка входа Google. Проверьте сеть.'));
      _setStatus(msg, c === 'auth/popup-closed-by-user' ? '' : 'error');
    } finally { _authBusy = false; }
    _renderModalBody();
  }

  async function _runCloudOp(fn, busyMsg, okMsg, emptyMsg, failMsg) {
    if (!_requirePro('pro_cloud_sync', 'Облачная синхронизация')) return;
    if (typeof IqraCloudSync === 'undefined') return _done('Модуль синхронизации не загружен.', 'error');
    if (_syncBusy) return;
    _syncBusy = true;
    _done(busyMsg, '');
    try {
      var res = await IqraCloudSync[fn]();
      if (res && res.ok) {
        _setStatus(res.pulled === false && emptyMsg ? emptyMsg : okMsg, 'ok');
        if (fn === 'syncNow' && typeof showMarkToast === 'function') showMarkToast('Облако синхронизировано');
      } else {
        _setStatus((res && res.reason === 'auth_required') ? 'Сначала войдите в Google кнопкой выше.' : failMsg, 'error');
      }
    } catch (e) { _setStatus(failMsg, 'error'); }
    finally { _syncBusy = false; }
    _renderModalBody();
  }

  function iqraPlusCloudSyncNow() { return _runCloudOp('syncNow', 'Сверка и отправка в облако…', 'Синхронизация завершена без потерь.', '', 'Синхронизация недоступна.'); }
  function iqraPlusCloudPull() { return _runCloudOp('pullAndMerge', 'Загрузка из облака…', 'Облачная копия объединена с локальными данными.', 'В облаке пока нет сохранённой копии.', 'Загрузка не выполнена.'); }

  function _saveAndDone(msg, kind) {
    if (typeof save === 'function') save();
    if (msg !== undefined) _done(msg, kind);
    else _renderModalBody();
  }

  function iqraPlusStepQada(field, delta) {
    var s = _st();
    if (!_requirePro('pro_planner', 'Трекер Када') || !s) return;
    if (!s.qadaTracker || typeof s.qadaTracker !== 'object') s.qadaTracker = { fastsOwed: 0, fastsDone: 0, updatedAt: 0 };
    var k = field === 'owed' ? 'fastsOwed' : 'fastsDone';
    s.qadaTracker[k] = Math.max(0, Math.min(5000, (s.qadaTracker[k] || 0) + (parseInt(delta, 10) || 0)));
    s.qadaTracker.updatedAt = Date.now();
    _saveAndDone();
  }

  function iqraPlusSetQadaPace(pace) {
    var s = _st();
    if (!_requirePro('pro_planner', 'Трекер Када') || !s) return;
    if (!s.qadaTracker || typeof s.qadaTracker !== 'object') s.qadaTracker = { fastsOwed: 0, fastsDone: 0, weeklyPace: 2, updatedAt: 0 };
    var p = parseInt(pace, 10);
    s.qadaTracker.weeklyPace = (p >= 1 && p <= 3) ? p : 2;
    s.qadaTracker.updatedAt = Date.now();
    _saveAndDone();
  }

  function iqraPlusResetQada() {
    var s = _st();
    if (!_requirePro('pro_planner', 'Трекер Када') || !s) return;
    _lastQadaReset = s.qadaTracker ? Object.assign({}, s.qadaTracker) : null;
    s.qadaTracker = { fastsOwed: 0, fastsDone: 0, weeklyPace: 2, updatedAt: Date.now() };
    if (typeof showMarkToast === 'function') showMarkToast('Счётчик Када обнулён', { duration: 5000, actionLabel: 'Отменить', onAction: iqraPlusUndoQadaReset });
    _saveAndDone('Счётчик Када обнулён.', 'ok');
  }

  function iqraPlusUndoQadaReset() {
    var s = _st();
    if (!s || !_lastQadaReset) return;
    s.qadaTracker = _lastQadaReset; _lastQadaReset = null;
    _saveAndDone('Счётчик Када восстановлен.', 'ok');
  }

  function iqraPlusSelectCourseLesson(lessonId) {
    if (!_requirePro('pro_academy_basic', 'Академия чтения')) return;
    _activeLessonId = String(lessonId || 'alphabet-28'); _quizFeedback = null; _renderModalBody();
  }

  function iqraPlusAnswerQuiz(lessonId, optIndex) {
    var s = _st();
    if (!_requirePro('pro_academy_basic', 'Академия чтения') || typeof IqraPlusAcademy === 'undefined' || !s) return;
    var lesson = IqraPlusAcademy.ACADEMY_LESSONS.find(function (l) { return l.id === lessonId; });
    if (!lesson || !lesson.quiz) return;
    var ok = Number(optIndex) === Number(lesson.quiz.correctIndex);
    _quizFeedback = { lessonId: lessonId, ok: ok, message: (ok ? 'Верно! ' : 'Попробуйте снова. ') + lesson.quiz.explanation };
    if (ok) {
      if (!s.courseProgress || typeof s.courseProgress !== 'object') s.courseProgress = { completedLessons: [], quizScores: {}, updatedAt: 0 };
      if (!Array.isArray(s.courseProgress.completedLessons)) s.courseProgress.completedLessons = [];
      if (s.courseProgress.completedLessons.indexOf(lessonId) === -1) s.courseProgress.completedLessons.push(lessonId);
      s.courseProgress.quizScores = Object.assign({}, s.courseProgress.quizScores || {});
      s.courseProgress.quizScores[lessonId] = 100;
      s.courseProgress.updatedAt = Date.now();
      if (typeof save === 'function') save();
    }
    _renderModalBody();
  }

  function iqraPlusFilterDiary(cat) {
    if (!_requirePro('pro_diary', 'Духовный дневник')) return;
    _diaryFilter = String(cat || 'all'); _renderModalBody();
  }

  function iqraPlusAddDiaryEntry() {
    var s = _st();
    if (!_requirePro('pro_diary', 'Духовный дневник') || !s) return;
    var g = function (id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
    var text = g('ip-diary-text');
    if (!text) return _done('Напишите текст записи перед сохранением.', 'error');
    if (!Array.isArray(s.spiritualDiary)) s.spiritualDiary = [];
    s.spiritualDiary.unshift({ id: 'd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), ts: Date.now(), updatedAt: Date.now(), category: g('ip-diary-cat') || 'reflection', title: g('ip-diary-title').slice(0, 160), text: text.slice(0, 4000) });
    s.spiritualDiary = s.spiritualDiary.slice(0, 200);
    _saveAndDone('Запись сохранена в дневник.', 'ok');
  }

  function iqraPlusDeleteDiaryEntry(entryId) {
    var s = _st();
    if (!_requirePro('pro_diary', 'Духовный дневник') || !s || !Array.isArray(s.spiritualDiary)) return;
    var idx = s.spiritualDiary.findIndex(function (d) { return d && d.id === entryId; });
    if (idx === -1) return;
    _lastDelDiary = { item: s.spiritualDiary[idx], idx: idx };
    s.spiritualDiary = s.spiritualDiary.filter(function (d) { return d && d.id !== entryId; });
    if (typeof showMarkToast === 'function') showMarkToast('Запись удалена', { duration: 5000, actionLabel: 'Отменить', onAction: iqraPlusUndoDiaryDelete });
    _saveAndDone('Запись удалена.', 'ok');
  }

  function iqraPlusUndoDiaryDelete() {
    var s = _st();
    if (!s || !_lastDelDiary || !Array.isArray(s.spiritualDiary)) return;
    s.spiritualDiary.splice(Math.min(_lastDelDiary.idx, s.spiritualDiary.length), 0, _lastDelDiary.item);
    _lastDelDiary = null;
    _saveAndDone('Запись восстановлена.', 'ok');
  }

  function iqraPlusExportDiary() {
    var s = _st();
    if (!_requirePro('pro_diary', 'Экспорт дневника')) return;
    var list = (s && Array.isArray(s.spiritualDiary)) ? s.spiritualDiary : [];
    var txt = list.map(function (d) { return '[' + new Date(d.ts || Date.now()).toISOString().slice(0, 10) + '] (' + (d.category || '') + ') ' + (d.title || '') + '\n' + (d.text || '') + '\n'; }).join('\n---\n\n');
    try {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([txt || 'Дневник пуст'], { type: 'text/plain;charset=utf-8' }));
      a.download = 'iqra-diary-' + (typeof todayKey === 'function' ? todayKey() : 'export') + '.txt';
      a.click();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (e) {} }, 1200);
      _done('Дневник сохранён в файл.', 'ok');
    } catch (e) { _done('Не удалось экспортировать дневник.', 'error'); }
  }

  async function iqraPlusSetDiaryPin() {
    var s = _st();
    if (!_requirePro('pro_diary', 'Защита дневника') || typeof IqraPlusAcademy === 'undefined' || !s) return;
    var inp = document.getElementById('ip-diary-new-pin'), pin = inp ? String(inp.value || '').trim() : '';
    if (!IqraPlusAcademy.isValidPinFormat(pin)) return _done('PIN должен состоять из 4–8 цифр.', 'error');
    try { s.diaryPinHash = await IqraPlusAcademy.hashPin(pin); _diaryUnlocked = true; _saveAndDone('PIN-код дневника установлен.', 'ok'); }
    catch (e) { _done('Не удалось создать PIN-код.', 'error'); }
  }

  async function iqraPlusUnlockDiaryPin() {
    var s = _st();
    if (!_requirePro('pro_diary', 'Духовный дневник') || typeof IqraPlusAcademy === 'undefined' || !s) return;
    var inp = document.getElementById('ip-diary-unlock-pin');
    if (await IqraPlusAcademy.verifyPin(inp ? String(inp.value || '').trim() : '', s.diaryPinHash || '')) { _diaryUnlocked = true; _done('Дневник разблокирован.', 'ok'); }
    else _done('Неверный PIN-код.', 'error');
  }

  function iqraPlusLockDiaryNow() {
    _diaryUnlocked = false;
    _done('Дневник заблокирован.', 'ok');
  }

  function iqraPlusClearDiaryPin() {
    var s = _st();
    if (!_requirePro('pro_diary', 'Защита дневника') || !s) return;
    s.diaryPinHash = ''; _diaryUnlocked = false;
    _saveAndDone('PIN-защита дневника снята.', 'ok');
  }

  async function iqraPlusStartMushafExam() {
    if (!_requirePro('pro_hifz', 'Экзамен Хифз+')) return;
    var s = _st(), inp = document.getElementById('ip-exam-page');
    var page = Math.max(1, Math.min(604, parseInt((inp && inp.value) || (_examState && _examState.page) || '1', 10) || 1));
    _done('Загрузка страницы Мусхафа…', '');
    try {
      var meta = await _getMushafMeta(), arch = (typeof IqraArchitecture !== 'undefined') ? IqraArchitecture : null;
      var qArr = (s && Array.isArray(s.quran)) ? s.quran : [];
      var slice = (arch && arch.computeMushafPageSlice) ? arch.computeMushafPageSlice(meta, qArr, page, typeof parseAyahs === 'function' ? parseAyahs : null) : null;
      var items = [];
      if (slice && Array.isArray(slice.sections)) {
        slice.sections.forEach(function (sec) {
          (sec.ayahs || []).forEach(function (a) { items.push({ quranId: sec.quranId, surahNum: sec.surahNumber, ayahIdx: a.idx, ar: a.data && a.data.ar ? a.data.ar : '', trn: a.data && a.data.trn ? a.data.trn : '' }); });
        });
      }
      if (!items.length) { _setStatus('Для выбранной страницы не найдено аятов.', 'error'); _examState = null; }
      else { _clearVoiceClip(); _examState = { page: page, items: items.slice(0, 12), index: 0, goodCount: 0, revealed: false }; _statusMsg = ''; }
    } catch (e) { _setStatus('Не удалось загрузить страницу.', 'error'); }
    _renderModalBody();
  }

  function iqraPlusRevealExamAyah() {
    if (!_requirePro('pro_hifz', 'Экзамен Хифз+')) return;
    if (_examState) _examState.revealed = true;
    _renderModalBody();
  }

  function iqraPlusRateExamAyah(grade) {
    if (!_requirePro('pro_hifz', 'Экзамен Хифз+') || !_examState || _examState.index >= _examState.items.length) return;
    _clearVoiceClip();
    var cur = _examState.items[_examState.index];
    if (grade === 'good') _examState.goodCount = (_examState.goodCount || 0) + 1;
    if (typeof IqraSrs !== 'undefined' && typeof state !== 'undefined' && state) {
      if (!state.srsCards || typeof state.srsCards !== 'object') state.srsCards = {};
      var key = cur.quranId + ':' + cur.ayahIdx;
      state.srsCards[key] = IqraSrs.review(state.srsCards[key] || IqraSrs.createCard(cur.quranId, cur.ayahIdx), grade === 'good' ? 'good' : 'again');
      if (typeof save === 'function') save();
    }
    _examState.index += 1;
    _examState.revealed = false;
    _renderModalBody();
  }

  async function iqraPlusVoiceRecordToggle() {
    if (!_requirePro('pro_voice_coaching', 'Голосовая самопроверка')) return;
    if (_recBusy) { _stopVoiceMedia(); _renderModalBody(); return; }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      _recErr = 'Запись голоса не поддерживается в этом браузере.'; return _renderModalBody();
    }
    _clearVoiceClip();
    try {
      var stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      var rec = new MediaRecorder(stream);
      _recChunks = [];
      rec.ondataavailable = function (ev) { if (ev && ev.data && ev.data.size > 0) _recChunks.push(ev.data); };
      rec.onstop = function () {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        if (_recChunks.length && typeof URL !== 'undefined' && URL.createObjectURL) {
          _recUrl = URL.createObjectURL(new Blob(_recChunks, { type: rec.mimeType || 'audio/webm' }));
        }
        _recBusy = false; _recObj = null; _renderModalBody(true);
      };
      _recObj = rec; _recBusy = true; _recErr = ''; rec.start();
    } catch (e) { _recBusy = false; _recErr = 'Нет доступа к микрофону. Проверьте разрешения браузера.'; }
    _renderModalBody();
  }

  function iqraPlusVoicePlayback() {
    if (!_requirePro('pro_voice_coaching', 'Голосовая самопроверка') || !_recUrl || typeof Audio === 'undefined') return;
    _playUrl(_recUrl);
  }

  function iqraPlusVoiceQariRef() {
    if (!_requirePro('pro_voice_coaching', 'Голосовая самопроверка') || !_examState || _examState.index >= _examState.items.length) return;
    if (typeof IqraAudio === 'undefined' || !IqraAudio.buildAyahAudioUrl || typeof Audio === 'undefined') return;
    var cur = _examState.items[_examState.index], url = IqraAudio.buildAyahAudioUrl(cur.surahNum, cur.ayahIdx);
    if (url) _playUrl(url);
  }

  function iqraPlusVoiceClear() { _clearVoiceClip(); _renderModalBody(); }

  function iqraPlusPracticeWeakWord(quranId, ayahIdx) {
    if (!_requirePro('pro_hifz', 'Хифз+')) return;
    if (typeof closeModal === 'function') closeModal();
    if (typeof openMemorizeById === 'function') openMemorizeById(quranId, ayahIdx);
  }

  function iqraPlusCancelJuzDownload() {
    if (_juzAbort) { try { _juzAbort.abort(); } catch (e) {} _juzAbort = null; }
  }

  async function iqraPlusDownloadJuz() {
    if (!_requirePro('pro_custom_audio_packs', 'Офлайн-загрузка Джузов') || _juzBusy) return;
    var sel = document.getElementById('ip-juz-select'), juzNum = Math.max(1, Math.min(30, parseInt((sel && sel.value) || '30', 10) || 30));
    if (typeof caches === 'undefined' || typeof IqraAudio === 'undefined') return _done('Кэш аудио недоступен.', 'error');
    _juzBusy = true; _juzProgressPct = 0;
    _juzAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var sig = _juzAbort ? _juzAbort.signal : undefined;
    _done('Подготовка Джуза ' + juzNum + '…', '');
    try {
      var meta = await _getMushafMeta();
      if (!meta || !Array.isArray(meta.juzs)) throw new Error('no_meta');
      var sp = meta.juzs[juzNum - 1] || [78, 1], np = juzNum < 30 ? meta.juzs[juzNum] : [115, 1], urls = [];
      for (var s = sp[0]; s <= Math.min(114, np[0]); s++) {
        var totalA = IqraAudio.SURAH_AYAH_COUNTS[s - 1] || 1, startA = (s === sp[0]) ? sp[1] : 1;
        var endA = (s === np[0] && np[1] > 1) ? (np[1] - 1) : ((s === np[0] && np[1] === 1) ? 0 : totalA);
        for (var a = startA; a <= endA; a++) { var u = IqraAudio.buildAyahAudioUrl(s, a - 1); if (u) urls.push(u); }
      }
      var cache = await caches.open('iqra-audio-v1'), saved = 0, failed = 0, aborted = false;
      for (var i = 0; i < urls.length; i += 4) {
        if (sig && sig.aborted) { aborted = true; break; }
        var batch = urls.slice(i, i + 4);
        await Promise.all(batch.map(function (u) {
          return cache.match(u).then(function (hit) {
            if (hit) { saved++; return; }
            return fetch(u, sig ? { signal: sig } : undefined).then(function (r) { if (r && r.ok) { saved++; return cache.put(u, r); } failed++; }).catch(function (err) { if (err && err.name === 'AbortError') aborted = true; else failed++; });
          });
        }));
        var processed = Math.min(urls.length, i + batch.length);
        _juzProgressPct = urls.length ? Math.round((processed / urls.length) * 100) : 100;
        if (i % 8 === 0 || processed === urls.length) _done('Загрузка Джуза ' + juzNum + ': ' + saved + ' / ' + urls.length + ' (' + _juzProgressPct + '%)…', '');
      }
      await _refreshAudioCacheCount();
      if (aborted) _setStatus('Загрузка Джуза ' + juzNum + ' остановлена (сохранено ' + saved + ' файлов).', '');
      else _setStatus(failed > 0 ? ('Джуз ' + juzNum + ' загружен частично (' + saved + ' из ' + urls.length + ', пропущено ' + failed + ').') : ('Джуз ' + juzNum + ' подготовлен для офлайна (' + saved + ' файлов).'), failed > 0 ? 'error' : 'ok');
    } catch (e) { _setStatus('Не удалось загрузить Джуз. Проверьте сеть.', 'error'); }
    finally { _juzAbort = null; _juzBusy = false; _juzProgressPct = 0; _renderModalBody(); }
  }

  async function iqraPlusClearAudioCache() {
    if (typeof caches === 'undefined') return;
    try { await caches.delete('iqra-audio-v1'); _cachedAudioCount = 0; _done('Офлайн-кэш аудио очищен.', 'ok'); }
    catch (e) { _done('Не удалось очистить кэш.', 'error'); }
  }

  Object.assign(root, {
    openIqraPlusModal: openIqraPlusModal, setIqraPlusTab: setIqraPlusTab, iqraPlusSignInGoogle: iqraPlusSignInGoogle,
    iqraPlusCloudSyncNow: iqraPlusCloudSyncNow, iqraPlusCloudPull: iqraPlusCloudPull, iqraPlusDownloadJuz: iqraPlusDownloadJuz,
    iqraPlusCancelJuzDownload: iqraPlusCancelJuzDownload, iqraPlusClearAudioCache: iqraPlusClearAudioCache,
    iqraPlusStepQada: iqraPlusStepQada, iqraPlusSetQadaPace: iqraPlusSetQadaPace, iqraPlusResetQada: iqraPlusResetQada, iqraPlusUndoQadaReset: iqraPlusUndoQadaReset,
    iqraPlusSelectCourseLesson: iqraPlusSelectCourseLesson, iqraPlusAnswerQuiz: iqraPlusAnswerQuiz, iqraPlusAddDiaryEntry: iqraPlusAddDiaryEntry,
    iqraPlusDeleteDiaryEntry: iqraPlusDeleteDiaryEntry, iqraPlusUndoDiaryDelete: iqraPlusUndoDiaryDelete, iqraPlusFilterDiary: iqraPlusFilterDiary, iqraPlusExportDiary: iqraPlusExportDiary,
    iqraPlusSetDiaryPin: iqraPlusSetDiaryPin, iqraPlusUnlockDiaryPin: iqraPlusUnlockDiaryPin, iqraPlusLockDiaryNow: iqraPlusLockDiaryNow, iqraPlusClearDiaryPin: iqraPlusClearDiaryPin,
    iqraPlusStartMushafExam: iqraPlusStartMushafExam, iqraPlusRevealExamAyah: iqraPlusRevealExamAyah, iqraPlusRateExamAyah: iqraPlusRateExamAyah,
    iqraPlusVoiceRecordToggle: iqraPlusVoiceRecordToggle, iqraPlusVoicePlayback: iqraPlusVoicePlayback, iqraPlusVoiceQariRef: iqraPlusVoiceQariRef, iqraPlusVoiceClear: iqraPlusVoiceClear,
    iqraPlusPracticeWeakWord: iqraPlusPracticeWeakWord
  });
})(typeof window !== 'undefined' ? window : globalThis);
