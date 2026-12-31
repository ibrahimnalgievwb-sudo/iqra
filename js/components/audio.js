"use strict";

/* AUDIO.JS */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IqraAudio = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  /* Количество аятов в каждой из 114 сур Корана (стандарт Медины / Hafs) */
  var SURAH_AYAH_COUNTS = [
    7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128,
    111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73,
    54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60,
    49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52,
    44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19,
    26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3,
    6, 3, 5, 4, 5, 6
  ];

  var AUDIO_CACHE_NAME = 'iqra-audio-v1';
  /* Verified 1.0x reciters (EveryAyah + mirrors + Islamic Network) */
  var RECITERS = [
    { id: 'ar.alafasy', dir: 'Alafasy_128kbps', name: 'Мишари аль-Афаси', note: 'Муратталь · открытый архив EveryAyah / Islamic Network' },
    { id: 'ar.husary', dir: 'Husary_128kbps', name: 'Махмуд аль-Хусари', note: 'Эталонный муратталь · EveryAyah / Islamic Network' },
    { id: 'ar.minshawi', dir: 'Minshawy_Murattal_128kbps', name: 'Мухаммад аль-Миншави', note: 'Классический муратталь · EveryAyah / Islamic Network' }
  ];
  var _mirrorIdx = 0;
  var _currentUrls = [];

  var _audioEl = null;
  var _pauseTimer = null;
  var _sleepTimer = null;
  var _sleepTick = null;
  var _sleepEndsAt = 0;
  var _suppressPauseUntil = 0;
  var _lastPlayedKey = '';
  var _lastScrolledKey = '';
  var _progressRaf = 0;
  var _cachingBusy = false;
  var _state = {
    quranId: null,
    surahNumber: 0,
    surahTitle: '',
    ayahIdx: 0,
    totalAyahs: 0,
    playing: false,
    loading: false,
    loopMode: 'off', // 'off' | 'ayah' | 'surah' | 'range'
    pauseSec: 0, // 0 | 3 | 5
    sleepMode: 0, // 0 | 15 | 30 | 45 | -1 (end of surah)
    rangeStart: 0,
    rangeEnd: 0,
    rangeRepeat: 3, // 3 | 5 | 0 (infinite)
    rangeRemaining: 0,
    error: false
  };

  function _getReciterId() {
    var saved = (typeof state !== 'undefined' && state && state.settings && state.settings.reciterId) || 'ar.alafasy';
    var ok = RECITERS.some(function (r) { return r.id === saved; });
    return ok ? saved : 'ar.alafasy';
  }
  function _getReciterObj() {
    var id = _getReciterId();
    return RECITERS.find(function (r) { return r.id === id; }) || RECITERS[0];
  }
  function _clearPauseTimer() {
    if (_pauseTimer) { clearTimeout(_pauseTimer); _pauseTimer = null; }
  }
  function _clearSleepTimer() {
    if (_sleepTimer) { clearTimeout(_sleepTimer); _sleepTimer = null; }
    if (_sleepTick) { clearInterval(_sleepTick); _sleepTick = null; }
    _sleepEndsAt = 0;
    _state.sleepMode = 0;
  }
  function _sleepLabelShort() {
    if (_state.sleepMode === -1) return 'Сон · конец суры';
    if (_state.sleepMode > 0 && _sleepEndsAt > 0) {
      var remMin = Math.max(1, Math.ceil((_sleepEndsAt - Date.now()) / 60000));
      return 'Сон · ' + remMin + ' мин';
    }
    return '';
  }
  function _fireSleepTimerStop() {
    _clearSleepTimer();
    _clearPauseTimer();
    if (_audioEl) {
      try { _audioEl.pause(); } catch (e) {}
    }
    _state.playing = false;
    _state.loading = false;
    _syncAudioWakeLock(false);
    _syncMediaSession();
    _renderUI();
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') {
      IqraPlatform.haptic('success');
    }
    if (typeof showMarkToast === 'function') {
      showMarkToast('Таймер сна: чтение остановлено', 3500);
    }
  }

  function _esc(s) {
    return typeof esc === 'function'
      ? esc(s)
      : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
  }

  function getGlobalAyahNumber(surahNumber, ayahIdxInSurah) {
    var s = parseInt(surahNumber, 10);
    var a = parseInt(ayahIdxInSurah, 10);
    if (!Number.isFinite(s) || s < 1 || s > 114) return null;
    if (!Number.isFinite(a) || a < 0) a = 0;
    var countInSurah = SURAH_AYAH_COUNTS[s - 1] || 1;
    if (a >= countInSurah) a = countInSurah - 1;
    var offset = 0;
    for (var i = 0; i < s - 1; i++) {
      offset += SURAH_AYAH_COUNTS[i];
    }
    return offset + a + 1;
  }

  function _pad3(n) { var s = String(n); return s.length >= 3 ? s : ('000' + s).slice(-3); }

  function buildAyahAudioUrls(surahNumber, ayahIdxInSurah, reciterOverride) {
    var s = parseInt(surahNumber, 10);
    var a = parseInt(ayahIdxInSurah, 10);
    var g = getGlobalAyahNumber(s, a);
    if (!g) return [];
    var rid = reciterOverride || _getReciterId();
    var rec = RECITERS.find(function (r) { return r.id === rid; }) || RECITERS[0];
    var file = _pad3(s) + _pad3(Math.max(1, Math.min(SURAH_AYAH_COUNTS[s - 1] || 1, (Number.isFinite(a) ? a : 0) + 1))) + '.mp3';
    return [
      'https://everyayah.com/data/' + rec.dir + '/' + file,
      'https://mirrors.quranicaudio.com/everyayah/' + rec.dir + '/' + file,
      'https://cdn.islamic.network/quran/audio/128/' + rec.id + '/' + g + '.mp3'
    ];
  }

  function buildAyahAudioUrl(surahNumber, ayahIdxInSurah, reciterOverride) {
    return buildAyahAudioUrls(surahNumber, ayahIdxInSurah, reciterOverride)[0] || '';
  }

  function _resolveItem(quranId) {
    if (typeof getQuranById === 'function') return getQuranById(quranId);
    if (typeof state !== 'undefined' && state && Array.isArray(state.quran)) {
      return state.quran.find(function (q) { return q.id === quranId; }) || null;
    }
    return null;
  }

  function _getTotalAyahs(item) {
    if (!item) return 0;
    if (typeof parseAyahs === 'function') {
      return parseAyahs(item).length;
    }
    var sNum = parseInt(item.number, 10);
    if (sNum >= 1 && sNum <= 114) return SURAH_AYAH_COUNTS[sNum - 1];
    return 0;
  }

  function _ensureAudioEl() {
    if (_audioEl) return _audioEl;
    if (typeof Audio !== 'function') return null;
    var el = new Audio();
    el.preload = 'auto';
    try { el.playbackRate = 1; el.defaultPlaybackRate = 1; } catch (e) {}

    el.addEventListener('playing', function () {
      _state.playing = true;
      _state.loading = false;
      _state.error = false;
      var pKey = _state.surahNumber + ':' + (_state.ayahIdx + 1);
      if (pKey !== _lastPlayedKey) {
        _lastPlayedKey = pKey;
        if (typeof trackUmamiEvent === 'function') {
          trackUmamiEvent('audio_played', { surah: _state.surahNumber, ayah: _state.ayahIdx + 1 });
        }
      }
      _syncMediaSession();
      _syncAudioWakeLock(true);
      _startProgressRaf();
      _renderUI();
    });
    el.addEventListener('pause', function () {
      var wasPlaying = _state.playing;
      _state.playing = false;
      _stopProgressRaf();
      if (wasPlaying && !el.ended && Date.now() >= _suppressPauseUntil && _state.surahNumber > 0) {
        _lastPlayedKey = '';
        if (typeof trackUmamiEvent === 'function') {
          trackUmamiEvent('audio_paused', { surah: _state.surahNumber, ayah: _state.ayahIdx + 1 });
        }
      }
      _syncMediaSession();
      _syncAudioWakeLock(false);
      _renderUI();
    });
    el.addEventListener('waiting', function () {
      _state.loading = true;
      _renderUI();
    });
    el.addEventListener('stalled', function () {
      _state.loading = false;
      _renderUI();
    });
    el.addEventListener('loadedmetadata', function () {
      _syncMediaPositionState(el);
      _updateAudioProgressBar(el);
    });
    el.addEventListener('timeupdate', function () {
      _syncMediaPositionState(el);
      _updateAudioProgressBar(el);
      _syncSegmentHighlight(el);
    });
    el.addEventListener('canplay', function () {
      _state.loading = false;
      _renderUI();
    });
    el.addEventListener('ended', function () {
      _stopProgressRaf();
      _handleEnded();
    });
    el.addEventListener('error', function () {
      if (_currentUrls.length && _mirrorIdx + 1 < _currentUrls.length && _state.quranId) {
        _mirrorIdx += 1;
        el.src = _currentUrls[_mirrorIdx];
        try {
          var rp = el.play();
          if (rp && typeof rp.catch === 'function') rp.catch(function () {});
        } catch (e) {}
        return;
      }
      _state.playing = false;
      _state.loading = false;
      _state.error = true;
      _stopProgressRaf();
      _syncAudioWakeLock(false);
      _renderUI();
      if (typeof showMarkToast === 'function') {
        var offline = (typeof navigator !== 'undefined' && navigator.onLine === false);
        showMarkToast(offline ? 'Нет подключения к интернету.' : 'Не удалось загрузить аудио. Повторите позже.', 3200);
      }
    });

    _audioEl = el;
    return el;
  }

  function _syncAudioWakeLock(shouldKeep) {
    if (typeof IqraPlatform === 'undefined' || !IqraPlatform.safeWakeLock) return;
    var wakeEnabled = (typeof state !== 'undefined' && state && state.settings) ? state.settings.wakeLock !== false : true;
    if (shouldKeep && wakeEnabled) {
      IqraPlatform.safeWakeLock.acquire();
    } else if (typeof activeId === 'undefined' || !activeId) {
      IqraPlatform.safeWakeLock.release();
    }
  }

  function _syncMediaPositionState(el) {
    if (!el || typeof IqraPlatform === 'undefined' || !IqraPlatform.safeMediaSession || typeof IqraPlatform.safeMediaSession.setPositionState !== 'function') return;
    if (!isFinite(el.duration) || el.duration <= 0) return;
    IqraPlatform.safeMediaSession.setPositionState({
      duration: el.duration,
      playbackRate: el.playbackRate || 1,
      position: el.currentTime || 0
    });
  }

  function _syncMediaSession() {
    if (typeof IqraPlatform === 'undefined' || !IqraPlatform.safeMediaSession) return;
    if (!_state.quranId) {
      IqraPlatform.safeMediaSession.setPlaybackState('none');
      return;
    }
    IqraPlatform.safeMediaSession.setMetadata({
      title: (_state.surahTitle || 'Сура') + ' · аят ' + (_state.ayahIdx + 1),
      artist: _getReciterObj().name,
      album: 'Iqra · Коран'
    });
    IqraPlatform.safeMediaSession.setPlaybackState(_state.playing ? 'playing' : 'paused');
    IqraPlatform.safeMediaSession.setActionHandler('play', function () { toggleAudioPlayPause(); });
    IqraPlatform.safeMediaSession.setActionHandler('pause', function () { toggleAudioPlayPause(); });
    IqraPlatform.safeMediaSession.setActionHandler('previoustrack', function () { prevAudioAyah(); });
    IqraPlatform.safeMediaSession.setActionHandler('nexttrack', function () { nextAudioAyah(); });
    IqraPlatform.safeMediaSession.setActionHandler('stop', function () { stopAudioPlayer(); });
    if (_audioEl) _syncMediaPositionState(_audioEl);
  }

  function _isHighlightEnabled() {
    if (typeof state !== 'undefined' && state && state.settings && state.settings.audioFollowHighlight === false) {
      return false;
    }
    return true;
  }

  function _updateAudioProgressBar(el) {
    if (typeof document === 'undefined') return;
    var fill = document.getElementById('rab-progress-fill');
    if (!fill) return;
    var ratio = 0;
    if (el && isFinite(el.duration) && el.duration > 0) {
      ratio = Math.max(0, Math.min(1, (el.currentTime || 0) / el.duration));
    }
    fill.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
  }

  function _stopProgressRaf() {
    if (_progressRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(_progressRaf);
    }
    _progressRaf = 0;
  }
  function _startProgressRaf() {
    _stopProgressRaf();
    if (typeof requestAnimationFrame !== 'function') return;
    function tick() {
      if (!_state.playing || !_audioEl) { _progressRaf = 0; return; }
      _updateAudioProgressBar(_audioEl);
      _syncSegmentHighlight(_audioEl);
      _progressRaf = requestAnimationFrame(tick);
    }
    _progressRaf = requestAnimationFrame(tick);
  }

  var _customTimestamps = Object.create(null);
  function setAyahTimestamps(key, segments) {
    if (!key || !Array.isArray(segments)) return;
    _customTimestamps[String(key)] = segments.slice();
  }
  function _restoreArabicSegments(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('.read-ayah-ar[data-audio-seg-orig]').forEach(function (ar) {
      var orig = ar.getAttribute('data-audio-seg-orig');
      if (orig !== null) {
        ar.textContent = orig;
        ar.removeAttribute('data-audio-seg-orig');
      }
    });
  }
  function _ensureArabicSegments(cardEl, tsArr) {
    if (!cardEl || !Array.isArray(tsArr) || tsArr.length < 2) return null;
    var ar = cardEl.querySelector('.read-ayah-ar');
    if (!ar) return null;
    if (ar.getAttribute('data-audio-seg-orig') !== null) return ar;
    if (ar.querySelector('[class*="tj-"]')) return null;
    var raw = String(ar.textContent || '').trim();
    var words = raw.split(/\s+/).filter(Boolean);
    if (words.length < tsArr.length) return null;
    var segs = [];
    for (var i = 0; i < tsArr.length; i++) {
      var start = Math.floor((i * words.length) / tsArr.length);
      var end = Math.floor(((i + 1) * words.length) / tsArr.length);
      segs.push(words.slice(start, end).join(' '));
    }
    ar.setAttribute('data-audio-seg-orig', raw);
    ar.innerHTML = segs.map(function (s, idx) {
      return '<span class="ayah-audio-seg" data-seg-idx="' + idx + '">' + _esc(s) + '</span>';
    }).join(' ');
    return ar;
  }
  function _applySegmentsAtTime(ar, ct, tsArr) {
    if (!ar || !Array.isArray(tsArr)) return;
    var nodes = ar.querySelectorAll('.ayah-audio-seg');
    if (!nodes.length || tsArr.length !== nodes.length) return;
    var activeIdx = 0;
    for (var t = 0; t < tsArr.length; t++) {
      if (ct >= tsArr[t]) activeIdx = t;
    }
    nodes.forEach(function (n, idx) {
      n.classList.toggle('is-seg-active', idx === activeIdx);
      n.classList.toggle('is-seg-done', idx < activeIdx);
    });
  }
  function _syncSegmentHighlight(el) {
    if (typeof document === 'undefined' || !_isHighlightEnabled() || !_state.quranId) return;
    var key = _state.surahNumber + ':' + (_state.ayahIdx + 1);
    var tsArr = _customTimestamps[key];
    if (!Array.isArray(tsArr) || tsArr.length < 2) return;
    var ct = (el && isFinite(el.currentTime)) ? el.currentTime : 0;
    ['ayah-' + _state.ayahIdx, 'q-detail-ayah-' + _state.ayahIdx].forEach(function (id) {
      var card = document.getElementById(id);
      if (!card || !card.classList.contains('is-playing')) return;
      var ar = _ensureArabicSegments(card, tsArr);
      if (ar) _applySegmentsAtTime(ar, ct, tsArr);
    });
  }

  function _highlightActiveAyah() {
    if (typeof document === 'undefined') return;
    var hlOn = _isHighlightEnabled();
    var host = document.getElementById('read-ayahs-host');
    var activeVk = (_state.surahNumber && _state.ayahIdx >= 0) ? (_state.surahNumber + ':' + (_state.ayahIdx + 1)) : '';
    if (host) {
      host.querySelectorAll('.read-ayah.is-playing').forEach(function (n) {
        n.classList.remove('is-playing');
      });
      if (!hlOn || !_state.quranId) {
        _restoreArabicSegments(host);
      } else if (typeof activeReadId !== 'undefined' && (activeReadId === _state.quranId || String(activeReadId || '').indexOf('mushaf:') === 0)) {
        var el = (activeReadId === _state.quranId) ? document.getElementById('ayah-' + _state.ayahIdx) : null;
        if (!el && activeVk) el = host.querySelector('.read-ayah[data-verse-key="' + activeVk + '"]');
        host.querySelectorAll('.read-ayah-ar[data-audio-seg-orig]').forEach(function (ar) {
          if (!el || !el.contains(ar)) {
            ar.textContent = ar.getAttribute('data-audio-seg-orig');
            ar.removeAttribute('data-audio-seg-orig');
          }
        });
        if (el) el.classList.add('is-playing');
      }
    }
    var detailHost = document.getElementById('quran-detail-content');
    if (detailHost) {
      detailHost.querySelectorAll('.read-ayah.is-playing').forEach(function (n) {
        n.classList.remove('is-playing');
      });
      if (!hlOn || !_state.quranId) {
        _restoreArabicSegments(detailHost);
      } else if (typeof activeQuranId !== 'undefined' && activeQuranId === _state.quranId) {
        var dEl = document.getElementById('q-detail-ayah-' + _state.ayahIdx);
        detailHost.querySelectorAll('.read-ayah-ar[data-audio-seg-orig]').forEach(function (ar) {
          if (!dEl || !dEl.contains(ar)) {
            ar.textContent = ar.getAttribute('data-audio-seg-orig');
            ar.removeAttribute('data-audio-seg-orig');
          }
        });
        if (dEl) dEl.classList.add('is-playing');
      }
    }
    if (hlOn && _state.playing && _audioEl) _syncSegmentHighlight(_audioEl);
    var barActive = !!(_state.quranId && (_state.playing || _state.loading || _state.error));
    var readBtn = document.getElementById('read-audio-btn');
    var isCur = !!(_state.quranId && typeof activeReadId !== 'undefined' && activeReadId === _state.quranId && barActive);
    if (readBtn) {
      readBtn.classList.toggle('active', isCur);
      readBtn.setAttribute('aria-pressed', isCur ? 'true' : 'false');
    }
    var ctaBtn = document.getElementById('read-listen-cta');
    if (ctaBtn) {
      var ctaPlaying = !!(isCur && _state.playing);
      ctaBtn.classList.toggle('is-playing', ctaPlaying);
      ctaBtn.setAttribute('aria-pressed', ctaPlaying ? 'true' : 'false');
      var ctaLbl = ctaBtn.querySelector('.rlc-label');
      if (ctaLbl) ctaLbl.textContent = ctaPlaying ? 'Пауза' : 'Слушать суру';
      var ctaUse = ctaBtn.querySelector('use');
      if (ctaUse) ctaUse.setAttribute('href', ctaPlaying ? '#i-pause' : '#i-play');
    }
  }

  function _loopLabel() {
    if (_state.loopMode === 'ayah') return 'Повтор аята';
    if (_state.loopMode === 'surah') return 'Повтор суры';
    if (_state.loopMode === 'range') {
      return 'A–B ' + (_state.rangeStart + 1) + '–' + (_state.rangeEnd + 1) + (_state.rangeRepeat > 0 ? (' · ' + _state.rangeRepeat + '×') : ' · ∞');
    }
    return 'Без повтора';
  }

  function _renderMiniAudioBar(showMini) {
    var mini = document.getElementById('global-mini-audio-bar');
    if (!mini) return;
    if (!showMini || !_state.quranId) {
      mini.hidden = true;
      mini.innerHTML = '';
      if (document.body) document.body.classList.remove('has-mini-audio-bar');
      return;
    }
    mini.hidden = false;
    if (document.body) document.body.classList.add('has-mini-audio-bar');
    var playIcon = _state.playing ? '#i-pause' : '#i-play';
    var playLabel = _state.playing ? 'Пауза' : 'Воспроизвести';
    var rec = _getReciterObj();
    var sleepTag = _sleepLabelShort();
    var miniSub = _state.loading ? 'Загрузка…' : (rec.name + (sleepTag ? (' · ' + sleepTag) : ''));
    mini.innerHTML =
      '<div class="gma-row">' +
        '<button type="button" class="gma-btn gma-play" data-click=\'[["toggleAudioPlayPause"]]\' aria-label="' + playLabel + '">' +
          '<svg class="ico ico-sm"><use href="' + playIcon + '"/></svg>' +
        '</button>' +
        '<button type="button" class="gma-meta" data-click=\'[["openReaderFromMiniAudio"]]\'>' +
          '<span class="gma-title">' + _esc(_state.surahTitle) + ' · аят ' + (_state.ayahIdx + 1) + '/' + _state.totalAyahs + '</span>' +
          '<span class="gma-sub">' + _esc(miniSub) + '</span>' +
        '</button>' +
        '<button type="button" class="gma-btn gma-close" data-click=\'[["stopAudioPlayer"]]\' aria-label="Остановить и закрыть">' +
          '<svg class="ico ico-sm"><use href="#i-x"/></svg>' +
        '</button>' +
      '</div>';
  }

  function _renderUI() {
    _highlightActiveAyah();
    if (typeof document === 'undefined') return;
    var bar = document.getElementById('read-audio-bar');
    if (!bar) return;

    var readMode = document.getElementById('read-mode');
    var isReaderOpen = !!(readMode && readMode.classList.contains('active'));
    var isMushafOpen = typeof activeReadId === 'string' && activeReadId.indexOf('mushaf:') === 0;
    var inCurrentReader = !!(isReaderOpen && _state.quranId && (isMushafOpen || (typeof activeReadId !== 'undefined' && activeReadId === _state.quranId)));

    _renderMiniAudioBar(!!(_state.quranId && !isReaderOpen));

    if (!_state.quranId || !inCurrentReader) {
      bar.hidden = true;
      bar.innerHTML = '';
      if (readMode) readMode.classList.remove('has-audio-bar');
      return;
    }

    bar.hidden = false;
    if (readMode) readMode.classList.add('has-audio-bar');

    var playIcon = _state.playing ? '#i-pause' : '#i-play';
    var playLabel = _state.playing ? 'Пауза' : 'Воспроизвести';
    var rec = _getReciterObj();
    var pauseTag = _state.pauseSec > 0 ? (' · пауза ' + _state.pauseSec + ' с') : '';
    var sleepTag = _sleepLabelShort();
    var hlOn = _isHighlightEnabled();
    var subText = _state.error
      ? 'Нет сети · нажмите чтобы повторить'
      : (_state.loading ? 'Загрузка аята…' : (rec.name + ' · ' + _loopLabel() + pauseTag + (sleepTag ? (' · ' + sleepTag) : '')));

    var ratio = (_audioEl && isFinite(_audioEl.duration) && _audioEl.duration > 0)
      ? Math.max(0, Math.min(1, (_audioEl.currentTime || 0) / _audioEl.duration))
      : 0;

    bar.innerHTML =
      '<div class="rab-progress" aria-hidden="true"><div class="rab-progress-fill" id="rab-progress-fill" style="transform:scaleX(' + ratio.toFixed(4) + ')"></div></div>' +
      '<div class="rab-top">' +
        '<div class="rab-meta">' +
          '<div class="rab-title">' + _esc(_state.surahTitle) + ' · аят ' + (_state.ayahIdx + 1) + ' / ' + _state.totalAyahs + '</div>' +
          '<div class="rab-sub">' + _esc(subText) + '</div>' +
        '</div>' +
        '<button type="button" class="rab-btn rab-close" data-click=\'[["stopAudioPlayer"]]\' aria-label="Закрыть плеер">' +
          '<svg class="ico ico-sm"><use href="#i-x"/></svg>' +
        '</button>' +
      '</div>' +
      '<div class="rab-row">' +
        '<div class="rab-controls">' +
          '<button type="button" class="rab-btn" data-click=\'[["prevAudioAyah"]]\' aria-label="Предыдущий аят"' + (_state.ayahIdx <= 0 ? ' disabled' : '') + '>' +
            '<svg class="ico ico-sm"><use href="#i-chevron-left"/></svg>' +
          '</button>' +
          '<button type="button" class="rab-btn rab-play" data-click=\'[["toggleAudioPlayPause"]]\' aria-label="' + playLabel + '">' +
            '<svg class="ico ico-sm"><use href="' + playIcon + '"/></svg>' +
          '</button>' +
          '<button type="button" class="rab-btn" data-click=\'[["nextAudioAyah"]]\' aria-label="Следующий аят"' + (_state.ayahIdx >= _state.totalAyahs - 1 ? ' disabled' : '') + '>' +
            '<svg class="ico ico-sm"><use href="#i-chevron-right"/></svg>' +
          '</button>' +
        '</div>' +
        '<div class="rab-utils">' +
          '<button type="button" class="rab-btn rab-ab-btn' + (_state.loopMode === 'range' ? ' active' : '') + '" data-click=\'[["openAudioRangeShortcut"]]\' aria-label="Повтор диапазона A-B" aria-pressed="' + (_state.loopMode === 'range' ? 'true' : 'false') + '" title="Повтор диапазона A–B">A–B</button>' +
          '<button type="button" class="rab-btn rab-hl-btn' + (hlOn ? ' active' : '') + '" data-click=\'[["toggleAudioHighlight"]]\' aria-label="Подсветка текущего аята" aria-pressed="' + (hlOn ? 'true' : 'false') + '" title="' + (hlOn ? 'Подсветка аята включена' : 'Подсветка аята выключена') + '">' +
            '<svg class="ico ico-sm"><use href="#i-eye"/></svg>' +
          '</button>' +
          '<button type="button" class="rab-btn rab-scroll-btn' + (_isAutoScrollEnabled() ? ' active' : '') + '" data-click=\'[["toggleAudioAutoScroll"]]\' aria-label="Автопрокрутка к активному аяту" aria-pressed="' + (_isAutoScrollEnabled() ? 'true' : 'false') + '" title="' + (_isAutoScrollEnabled() ? 'Автопрокрутка включена' : 'Автопрокрутка на паузе') + '">' +
            '<svg class="ico ico-sm"><use href="#i-scroll"/></svg>' +
          '</button>' +
          '<button type="button" class="rab-btn rab-loop' + (_state.loopMode !== 'off' ? ' active' : '') + '" data-click=\'[["cycleAudioLoop"]]\' aria-label="Повтор: ' + _loopLabel() + '" title="' + _loopLabel() + '">' +
            '<svg class="ico ico-sm"><use href="#i-repeat"/></svg>' +
            (_state.loopMode === 'ayah' ? '<span class="rab-loop-badge">1</span>' : '') +
          '</button>' +
          '<button type="button" class="rab-btn" data-click=\'[["openAudioOptionsSheet"]]\' aria-label="Чтец, A–B и офлайн-аудио" title="Чтец и повтор A–B">' +
            '<svg class="ico ico-sm"><use href="#i-settings"/></svg>' +
          '</button>' +
        '</div>' +
      '</div>';
  }

  function toggleAudioHighlight() {
    if (typeof state === 'undefined' || !state) return;
    if (!state.settings) state.settings = {};
    state.settings.audioFollowHighlight = !_isHighlightEnabled();
    if (typeof save === 'function') save();
    _renderUI();
    if (typeof showMarkToast === 'function') {
      showMarkToast(state.settings.audioFollowHighlight ? 'Подсветка активного аята включена' : 'Подсветка активного аята выключена');
    }
  }

  function _isAutoScrollEnabled() {
    if (typeof state === 'undefined' || !state || !state.settings) return true;
    return state.settings.audioAutoScroll !== false;
  }

  function toggleAudioAutoScroll() {
    if (typeof state === 'undefined' || !state) return false;
    if (!state.settings) state.settings = {};
    state.settings.audioAutoScroll = !_isAutoScrollEnabled();
    if (typeof save === 'function') save();
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') IqraPlatform.haptic('selection');
    _renderUI();
    if (document.getElementById('audio-opts-sheet')) openAudioOptionsSheet();
    if (typeof showMarkToast === 'function') {
      showMarkToast(state.settings.audioAutoScroll ? 'Автопрокрутка к аяту включена' : 'Автопрокрутка на паузе — можно листать свободно');
    }
    return state.settings.audioAutoScroll;
  }

  async function _ensureAyahVisibleInReader(idx) {
    if (typeof document === 'undefined' || !_isHighlightEnabled()) return;
    if (!_isAutoScrollEnabled()) return;
    if (typeof _readRenderState !== 'undefined' && _readRenderState &&
        _readRenderState.id === _state.quranId &&
        idx >= _readRenderState.renderedCount &&
        typeof appendReadAyahBatch === 'function') {
      await appendReadAyahBatch((idx + 10) - _readRenderState.renderedCount);
    }
    var key = _state.quranId + ':' + idx;
    if (key === _lastScrolledKey) return;
    _lastScrolledKey = key;
    var el = document.getElementById('ayah-' + idx);
    if (el && typeof el.scrollIntoView === 'function') {
      if (typeof window !== 'undefined' && typeof window.__iqraSuppressFocusHide === 'function') {
        window.__iqraSuppressFocusHide(1100);
      }
      try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
    }
  }

  function _playIndex(ayahIdx) {
    var idx = Math.max(0, Math.min(Math.max(0, _state.totalAyahs - 1), parseInt(ayahIdx, 10) || 0));
    _state.ayahIdx = idx;
    _state.error = false;
    _state.loading = true;
    var urls = buildAyahAudioUrls(_state.surahNumber, idx);
    if (!urls.length) {
      _state.loading = false;
      _state.playing = false;
      _renderUI();
      return;
    }
    _currentUrls = urls;
    _mirrorIdx = 0;

    _ensureAyahVisibleInReader(idx);

    var el = _ensureAudioEl();
    if (!el) {
      _state.loading = false;
      _state.playing = false;
      _renderUI();
      return;
    }

    _clearPauseTimer();
    if (typeof window !== 'undefined' && typeof window.stopMemorizeVoicePlayback === 'function') {
      try { window.stopMemorizeVoicePlayback(true); } catch (e) {}
    }
    _suppressPauseUntil = Date.now() + 200;
    try { el.pause(); } catch (e) {}
    try { el.currentTime = 0; el.playbackRate = 1; } catch (e) {}
    el.src = urls[0];
    _renderUI();

    try {
      var p = el.play();
      if (p && typeof p.then === 'function') {
        p.catch(function (err) {
          _state.playing = false;
          _state.loading = false;
          if (err && err.name !== 'AbortError') {
            _state.error = true;
            if (typeof showMarkToast === 'function') {
              showMarkToast('Нажмите «Воспроизвести», чтобы начать аудио', 2800);
            }
          }
          _renderUI();
        });
      }
    } catch (e) {
      _state.playing = false;
      _state.loading = false;
      _renderUI();
    }
  }

  function _scheduleNextAyah(targetIdx) {
    _clearPauseTimer();
    if (_state.pauseSec > 0) {
      _pauseTimer = setTimeout(function () {
        _pauseTimer = null;
        if (_state.quranId) _playIndex(targetIdx);
      }, _state.pauseSec * 1000);
      return;
    }
    _playIndex(targetIdx);
  }

  function _handleEnded() {
    if (_state.loopMode === 'ayah') {
      _scheduleNextAyah(_state.ayahIdx);
      return;
    }
    if (_state.loopMode === 'range') {
      var rStart = Math.max(0, Math.min(_state.totalAyahs - 1, _state.rangeStart));
      var rEnd = Math.max(rStart, Math.min(_state.totalAyahs - 1, _state.rangeEnd));
      if (_state.ayahIdx < rEnd) {
        _scheduleNextAyah(_state.ayahIdx + 1);
        return;
      }
      if (_state.rangeRepeat === 0 || _state.rangeRemaining > 1) {
        if (_state.rangeRepeat > 0) _state.rangeRemaining -= 1;
        _scheduleNextAyah(rStart);
        return;
      }
      _state.loopMode = 'off';
      _state.playing = false;
      _state.loading = false;
      _syncMediaSession();
      _renderUI();
      return;
    }
    if (_state.ayahIdx + 1 < _state.totalAyahs) {
      _scheduleNextAyah(_state.ayahIdx + 1);
      return;
    }
    if (_state.sleepMode === -1) {
      _fireSleepTimerStop();
      return;
    }
    if (_state.loopMode === 'surah') {
      _scheduleNextAyah(0);
      return;
    }
    _state.playing = false;
    _state.loading = false;
    _syncMediaSession();
    _renderUI();
  }

  function playAyahAudio(quranId, ayahIdx) {
    var item = _resolveItem(quranId);
    if (!item || item.type !== 'surah') {
      if (typeof showMarkToast === 'function') showMarkToast('Аудио доступно для сур Корана');
      return;
    }
    var sNum = parseInt(item.number, 10);
    if (!Number.isFinite(sNum) || sNum < 1 || sNum > 114) return;
    var total = _getTotalAyahs(item) || SURAH_AYAH_COUNTS[sNum - 1];
    var targetIdx = Math.max(0, Math.min(total - 1, parseInt(ayahIdx, 10) || 0));

    if (_state.quranId === quranId && _state.ayahIdx === targetIdx && _audioEl && _audioEl.src) {
      toggleAudioPlayPause();
      return;
    }

    _state.quranId = quranId;
    _state.surahNumber = sNum;
    _state.surahTitle = item.title || ('Сура ' + sNum);
    _state.totalAyahs = total;
    _playIndex(targetIdx);
  }

  function playSurahAudio(quranId) {
    var id = quranId || (typeof activeReadId !== 'undefined' ? activeReadId : null);
    if (!id) return;
    if (_state.quranId === id && _audioEl && _audioEl.src) {
      toggleAudioPlayPause();
      return;
    }
    var startIdx = 0;
    if (typeof currentAyahIdx === 'function' && typeof activeReadId !== 'undefined' && activeReadId === id) {
      startIdx = currentAyahIdx() || 0;
    }
    playAyahAudio(id, startIdx);
  }

  function toggleAudioPlayPause() {
    if (!_state.quranId) return;
    if (_state.error || !_audioEl || !_audioEl.src) {
      _playIndex(_state.ayahIdx);
      return;
    }
    if (_audioEl.paused) {
      try {
        var p = _audioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function (err) {
            _state.playing = false;
            if (err && err.name !== 'AbortError') _state.error = true;
            _renderUI();
          });
        }
      } catch (e) {}
    } else {
      try { _audioEl.pause(); } catch (e) {}
    }
  }

  function prevAudioAyah() {
    if (!_state.quranId) return;
    if (_state.ayahIdx > 0) _playIndex(_state.ayahIdx - 1);
  }

  function nextAudioAyah() {
    if (!_state.quranId) return;
    if (_state.ayahIdx + 1 < _state.totalAyahs) _playIndex(_state.ayahIdx + 1);
  }

  function cycleAudioLoop() {
    var order = ['off', 'ayah', 'surah'];
    var next = order[(order.indexOf(_state.loopMode) + 1) % order.length];
    _state.loopMode = next;
    _renderUI();
    if (typeof showMarkToast === 'function') showMarkToast(_loopLabel());
  }

  function setAudioReciter(reciterId) {
    if (!RECITERS.some(function (r) { return r.id === reciterId; })) return;
    if (typeof state !== 'undefined' && state) {
      if (!state.settings) state.settings = {};
      state.settings.reciterId = reciterId;
      if (typeof save === 'function') save();
    }
    var rec = _getReciterObj();
    if (_state.quranId && _audioEl && _audioEl.src) {
      var wasPlaying = _state.playing;
      _playIndex(_state.ayahIdx);
      if (!wasPlaying) { try { _audioEl.pause(); } catch (e) {} }
    }
    _renderUI();
    if (typeof showMarkToast === 'function') showMarkToast('Чтец: ' + rec.name);
    if (document.getElementById('audio-opts-sheet')) openAudioOptionsSheet();
  }

  function setAudioPauseSec(sec) {
    var v = [0, 3, 5].indexOf(Number(sec)) !== -1 ? Number(sec) : 0;
    _state.pauseSec = v;
    _renderUI();
    if (document.getElementById('audio-opts-sheet')) openAudioOptionsSheet();
  }

  function setAudioSleepTimer(mode) {
    var v = Number(mode);
    if ([0, 15, 30, 45, -1].indexOf(v) === -1) v = 0;
    _clearSleepTimer();
    _state.sleepMode = v;
    if (v > 0) {
      _sleepEndsAt = Date.now() + v * 60000;
      _sleepTimer = setTimeout(_fireSleepTimerStop, v * 60000);
      _sleepTick = setInterval(function () {
        if (!_sleepEndsAt) return;
        _renderUI();
      }, 30000);
      if (typeof showMarkToast === 'function') showMarkToast('Таймер сна: ' + v + ' мин');
    } else if (v === -1) {
      if (typeof showMarkToast === 'function') showMarkToast('Таймер сна: до конца суры');
    } else {
      if (typeof showMarkToast === 'function') showMarkToast('Таймер сна выключен');
    }
    _renderUI();
    if (document.getElementById('audio-opts-sheet')) openAudioOptionsSheet();
  }

  function applyAudioRangeLoop() {
    var aEl = document.getElementById('aud-range-a');
    var bEl = document.getElementById('aud-range-b');
    var cEl = document.getElementById('aud-range-cnt');
    var max = Math.max(1, _state.totalAyahs || 1);
    var a = Math.max(1, Math.min(max, parseInt(aEl && aEl.value, 10) || 1));
    var b = Math.max(a, Math.min(max, parseInt(bEl && bEl.value, 10) || max));
    var rep = parseInt(cEl && cEl.value, 10);
    if ([0, 3, 5].indexOf(rep) === -1) rep = 3;
    _state.rangeStart = a - 1;
    _state.rangeEnd = b - 1;
    _state.rangeRepeat = rep;
    _state.rangeRemaining = rep;
    _state.loopMode = 'range';
    if (typeof closeModal === 'function') closeModal();
    if (typeof showMarkToast === 'function') showMarkToast('Повтор аятов ' + a + '–' + b);
    _playIndex(_state.rangeStart);
  }

  function clearAudioRangeLoop() {
    _state.loopMode = 'off';
    _renderUI();
    if (document.getElementById('audio-opts-sheet')) openAudioOptionsSheet();
  }

  async function cacheCurrentSurahAudio() {
    if (_cachingBusy || !_state.surahNumber || !_state.totalAyahs) return;
    if (typeof caches === 'undefined') {
      if (typeof showMarkToast === 'function') showMarkToast('Офлайн-кэш аудио недоступен в этом браузере');
      return;
    }
    _cachingBusy = true;
    var rid = _getReciterId();
    var total = _state.totalAyahs;
    var sNum = _state.surahNumber;
    if (typeof showMarkToast === 'function') showMarkToast('Сохраняю суру ' + sNum + ' офлайн (0/' + total + ')…', 3200);
    try {
      var cache = await caches.open(AUDIO_CACHE_NAME);
      var ok = 0;
      for (var i = 0; i < total; i++) {
        var urls = buildAyahAudioUrls(sNum, i, rid);
        if (!urls.length) continue;
        var hit = null;
        for (var m = 0; m < urls.length && !hit; m++) hit = await cache.match(urls[m]);
        if (!hit) {
          for (var u = 0; u < urls.length; u++) {
            try {
              var res = await fetch(urls[u], { mode: 'cors' });
              if (res && res.ok) { await cache.put(urls[u], res.clone()); hit = res; break; }
            } catch (fe) {}
          }
        }
        if (hit) ok++;
      }
      if (typeof showMarkToast === 'function') showMarkToast('Сура сохранена офлайн (' + ok + '/' + total + ' аятов)');
    } catch (e) {
      if (typeof showMarkToast === 'function') showMarkToast('Не удалось сохранить аудио: проверьте сеть');
    } finally {
      _cachingBusy = false;
    }
  }

  async function clearSurahAudioCache() {
    if (typeof caches === 'undefined') return;
    try {
      await caches.delete(AUDIO_CACHE_NAME);
      if (typeof showMarkToast === 'function') showMarkToast('Офлайн-кэш аудио очищен');
    } catch (e) {}
  }

  function openAudioOptionsSheet() {
    if (typeof showModal !== 'function') return;
    var curId = _getReciterId();
    var maxA = Math.max(1, _state.totalAyahs || 1);
    var rA = (_state.rangeStart || _state.ayahIdx || 0) + 1;
    var rB = (_state.rangeEnd >= _state.rangeStart && _state.rangeEnd > 0) ? (_state.rangeEnd + 1) : Math.min(maxA, rA + 2);
    var recHtml = RECITERS.map(function (r) {
      var active = r.id === curId ? ' active' : '';
      return '<button type="button" class="aud-opt-row' + active + '" data-click=\'' + JSON.stringify([['setAudioReciter', r.id]]) + '\'>' +
        '<div><strong>' + _esc(r.name) + '</strong><small>' + _esc(r.note) + '</small></div>' +
        (r.id === curId ? '<svg class="ico ico-sm"><use href="#i-check"/></svg>' : '') +
      '</button>';
    }).join('');
    var pauseBtns = [0, 3, 5].map(function (sec) {
      var act = _state.pauseSec === sec ? ' active' : '';
      return '<button type="button" class="filter-chip' + act + '" data-click=\'' + JSON.stringify([['setAudioPauseSec', sec]]) + '\'>' + (sec === 0 ? 'Без паузы' : (sec + ' с')) + '</button>';
    }).join('');
    var sleepModes = [
      { id: 0, label: 'Выкл' },
      { id: 15, label: '15 мин' },
      { id: 30, label: '30 мин' },
      { id: 45, label: '45 мин' },
      { id: -1, label: 'Конец суры' }
    ];
    var sleepBtns = sleepModes.map(function (sm) {
      var act = _state.sleepMode === sm.id ? ' active' : '';
      return '<button type="button" class="filter-chip' + act + '" data-click=\'' + JSON.stringify([['setAudioSleepTimer', sm.id]]) + '\'>' + sm.label + '</button>';
    }).join('');
    var sleepHint = _sleepLabelShort().replace(/^Сон · /, '');
    var html =
      '<div id="audio-opts-sheet" class="aud-opts">' +
        '<div class="modal-h"><h3>Настройки аудио</h3><button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
        '<div class="aud-opt-label">Чтец (скорость строго 1.0× для чистоты таджвида)</div>' +
        '<div class="aud-opt-list">' + recHtml + '</div>' +
        '<div class="aud-opt-label">Таймер сна' + (sleepHint ? (' · ' + _esc(sleepHint)) : '') + '</div>' +
        '<div class="aud-opt-chips">' + sleepBtns + '</div>' +
        '<div class="aud-opt-label">Пауза после аята (для повторения вслух)</div>' +
        '<div class="aud-opt-chips">' + pauseBtns + '</div>' +
        '<div class="aud-opt-label">Следование за чтецом</div>' +
        '<div class="aud-opt-chips">' +
          '<button type="button" class="filter-chip' + (_isAutoScrollEnabled() ? ' active' : '') + '" aria-pressed="' + (_isAutoScrollEnabled() ? 'true' : 'false') + '" data-click=\'[["toggleAudioAutoScroll"]]\'>' + (_isAutoScrollEnabled() ? 'Автопрокрутка: вкл' : 'Автопрокрутка: пауза') + '</button>' +
        '</div>' +
        '<div class="aud-opt-label">Повтор диапазона A–B</div>' +
        '<div class="aud-range-row">' +
          '<label><span>С</span><input id="aud-range-a" type="number" min="1" max="' + maxA + '" value="' + rA + '"></label>' +
          '<label><span>По</span><input id="aud-range-b" type="number" min="1" max="' + maxA + '" value="' + rB + '"></label>' +
          '<label><span>Циклов</span><select id="aud-range-cnt"><option value="3"' + (_state.rangeRepeat === 3 ? ' selected' : '') + '>3×</option><option value="5"' + (_state.rangeRepeat === 5 ? ' selected' : '') + '>5×</option><option value="0"' + (_state.rangeRepeat === 0 ? ' selected' : '') + '>∞</option></select></label>' +
        '</div>' +
        '<div class="aud-opt-actions">' +
          '<button type="button" class="btn primary" data-click=\'[["applyAudioRangeLoop"]]\'>Повтор A–B</button>' +
          (_state.loopMode === 'range' ? '<button type="button" class="btn secondary" data-click=\'[["clearAudioRangeLoop"]]\'>Снять</button>' : '') +
        '</div>' +
        '<div class="aud-opt-label">Офлайн-загрузка суры</div>' +
        '<div class="aud-opt-actions">' +
          '<button type="button" class="btn secondary" data-click=\'[["cacheCurrentSurahAudio"]]\'>Скачать суру</button>' +
          '<button type="button" class="btn secondary" data-click=\'[["clearSurahAudioCache"]]\'>Очистить кэш</button>' +
        '</div>' +
        '<p class="aud-license-note">Аудиозаписи используются в бесплатном некоммерческом просветительском приложении без рекламы и пейволлов (источник: EveryAyah / Islamic Network). Права принадлежат чтецам и правообладателям.</p>' +
      '</div>';
    showModal(html, { variant: 'sheet' });
  }

  function stopAudioPlayer() {
    _clearPauseTimer();
    _clearSleepTimer();
    _stopProgressRaf();
    _suppressPauseUntil = Date.now() + 200;
    _lastPlayedKey = '';
    _lastScrolledKey = '';
    if (_audioEl) {
      try { _audioEl.pause(); } catch (e) {}
      try { _audioEl.currentTime = 0; } catch (e) {}
      try { _audioEl.removeAttribute('src'); _audioEl.load(); } catch (e) {}
    }
    _state.quranId = null;
    _state.surahNumber = 0;
    _state.playing = false;
    _state.loading = false;
    _state.error = false;
    _syncAudioWakeLock(false);
    _syncMediaSession();
    _renderUI();
  }

  function getState() {
    return Object.assign({}, _state);
  }

  function syncReaderBar() {
    _renderUI();
  }

  function openAudioRangeShortcut() {
    openAudioOptionsSheet();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(function () {
        var inp = document.getElementById('aud-range-a');
        if (inp) {
          try { inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
          try { inp.focus(); inp.select(); } catch (e) {}
        }
      });
    }
  }

  function openReaderFromMiniAudio() {
    if (!_state.quranId) return;
    if (typeof openRead === 'function') {
      openRead(_state.quranId, _state.ayahIdx || 0);
    }
  }

  if (root) {
    root.playSurahAudio = playSurahAudio;
    root.playAyahAudio = playAyahAudio;
    root.toggleAudioPlayPause = toggleAudioPlayPause;
    root.stopAudioPlayer = stopAudioPlayer;
    root.cycleAudioLoop = cycleAudioLoop;
    root.prevAudioAyah = prevAudioAyah;
    root.nextAudioAyah = nextAudioAyah;
    root.openAudioOptionsSheet = openAudioOptionsSheet;
    root.openAudioRangeShortcut = openAudioRangeShortcut;
    root.openReaderFromMiniAudio = openReaderFromMiniAudio;
    root.setAudioReciter = setAudioReciter;
    root.setAudioPauseSec = setAudioPauseSec;
    root.setAudioSleepTimer = setAudioSleepTimer;
    root.applyAudioRangeLoop = applyAudioRangeLoop;
    root.clearAudioRangeLoop = clearAudioRangeLoop;
    root.cacheCurrentSurahAudio = cacheCurrentSurahAudio;
    root.clearSurahAudioCache = clearSurahAudioCache;
    root.toggleAudioHighlight = toggleAudioHighlight;
    root.toggleAudioAutoScroll = toggleAudioAutoScroll;
  }

  return {
    SURAH_AYAH_COUNTS: SURAH_AYAH_COUNTS,
    RECITERS: RECITERS,
    getGlobalAyahNumber: getGlobalAyahNumber,
    buildAyahAudioUrl: buildAyahAudioUrl,
    buildAyahAudioUrls: buildAyahAudioUrls,
    playSurahAudio: playSurahAudio,
    playAyahAudio: playAyahAudio,
    toggleAudioPlayPause: toggleAudioPlayPause,
    stopAudioPlayer: stopAudioPlayer,
    cycleAudioLoop: cycleAudioLoop,
    prevAudioAyah: prevAudioAyah,
    nextAudioAyah: nextAudioAyah,
    openAudioOptionsSheet: openAudioOptionsSheet,
    openAudioRangeShortcut: openAudioRangeShortcut,
    openReaderFromMiniAudio: openReaderFromMiniAudio,
    setAudioReciter: setAudioReciter,
    setAudioPauseSec: setAudioPauseSec,
    setAudioSleepTimer: setAudioSleepTimer,
    applyAudioRangeLoop: applyAudioRangeLoop,
    clearAudioRangeLoop: clearAudioRangeLoop,
    cacheCurrentSurahAudio: cacheCurrentSurahAudio,
    clearSurahAudioCache: clearSurahAudioCache,
    toggleAudioHighlight: toggleAudioHighlight,
    toggleAudioAutoScroll: toggleAudioAutoScroll,
    setAyahTimestamps: setAyahTimestamps,
    syncReaderBar: syncReaderBar,
    getState: getState
  };
});
