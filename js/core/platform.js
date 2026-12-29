"use strict";

/* ============================================================
   PLATFORM.JS — Кросс-девайсные фолбэки и Feature Detection
   Проект «Икра» · v470
   Оборачивает браузерные API (vibrate, MediaSession, IO,
   requestIdleCallback, localStorage, WebAudio, backdrop-filter,
   100dvh), чтобы iOS 15+ Safari/PWA, Android, Desktop и
   тестовые песочницы работали без единой ошибки.
   ============================================================ */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IqraPlatform = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  var _memStorage = new Map();

  function _safeHasNativeStorage() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return false;
      var k = '__iqra_probe__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  }

  function _probeFeatures() {
    var hasNav = typeof navigator !== 'undefined' && navigator !== null;
    var hasCss = typeof CSS !== 'undefined' && CSS && typeof CSS.supports === 'function';
    var hasWin = typeof window !== 'undefined' && window !== null;

    var dvh = false;
    var backdropFilter = false;
    try {
      if (hasCss) {
        dvh = CSS.supports('height', '100dvh');
        backdropFilter = CSS.supports('backdrop-filter', 'blur(1px)') ||
          CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
      }
    } catch (e) {}

    var hasBlob = typeof Blob === 'function';
    var hasUrl = typeof URL !== 'undefined' && URL && typeof URL.createObjectURL === 'function';
    var ua = (hasNav && navigator.userAgent) ? String(navigator.userAgent) : '';

    return {
      vibrate: !!(hasNav && 'vibrate' in navigator && typeof navigator.vibrate === 'function'),
      mediaSession: !!(hasNav && 'mediaSession' in navigator && navigator.mediaSession),
      intersectionObserver: typeof IntersectionObserver === 'function',
      webAudio: !!(hasWin && (typeof window.AudioContext === 'function' || typeof window.webkitAudioContext === 'function')),
      backdropFilter: backdropFilter,
      idleCallback: typeof requestIdleCallback === 'function',
      dvh: dvh,
      nativeStorage: _safeHasNativeStorage(),
      webShare: !!(hasNav && typeof navigator.share === 'function'),
      webShareFiles: !!(hasNav && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && typeof File === 'function'),
      notifications: !!(hasWin && 'Notification' in window),
      icsCalendar: !!(hasBlob && hasUrl),
      geolocation: !!(hasNav && 'geolocation' in navigator && navigator.geolocation && typeof navigator.geolocation.getCurrentPosition === 'function'),
      compass: !!(hasWin && ('DeviceOrientationEvent' in window || 'ondeviceorientationabsolute' in window)),
      wakeLock: !!(hasNav && 'wakeLock' in navigator && navigator.wakeLock && typeof navigator.wakeLock.request === 'function'),
      clipboard: !!(hasNav && navigator.clipboard && typeof navigator.clipboard.writeText === 'function'),
      files: typeof FileReader === 'function',
      badging: !!(hasNav && typeof navigator.setAppBadge === 'function' && typeof navigator.clearAppBadge === 'function'),
      shortcuts: /Android|Windows|Linux|CrOS/i.test(ua),
      passkeys: !!(hasWin && typeof window.PublicKeyCredential === 'function'),
      systemPrefs: !!(hasWin && typeof window.matchMedia === 'function'),
      storagePersist: !!(hasNav && navigator.storage && typeof navigator.storage.persist === 'function')
    };
  }

  var features = _probeFeatures();

  var _visualPulseHandler = null;
  function _isIosDevice() {
    try {
      if (typeof navigator === 'undefined' || !navigator) return false;
      var ua = String(navigator.userAgent || '');
      return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
    } catch (e) {
      return false;
    }
  }

  function isVibrateSupported() {
    try {
      return !!(typeof navigator !== 'undefined' && navigator && 'vibrate' in navigator && typeof navigator.vibrate === 'function');
    } catch (e) {
      return false;
    }
  }

  var _iosHapticLabel = null;
  var _iosHapticInput = null;
  function _supportsIosSwitchHaptic() {
    try {
      return _isIosDevice() && typeof document !== 'undefined' && document && !!document.body;
    } catch (e) {
      return false;
    }
  }
  function _ensureIosHapticControl() {
    if (_iosHapticLabel && _iosHapticInput && _iosHapticLabel.isConnected) return true;
    try {
      var wrap = document.getElementById('__iqra_haptic_wrap');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = '__iqra_haptic_wrap';
        wrap.setAttribute('aria-hidden', 'true');
        wrap.style.cssText = 'position:fixed;bottom:0;right:0;width:1px;height:1px;overflow:hidden;opacity:0.01;';
        var inp = document.createElement('input');
        inp.type = 'checkbox';
        inp.id = '__iqra_haptic_sw';
        inp.setAttribute('switch', '');
        inp.setAttribute('aria-hidden', 'true');
        inp.tabIndex = -1;
        var lbl = document.createElement('label');
        lbl.setAttribute('for', '__iqra_haptic_sw');
        lbl.setAttribute('aria-hidden', 'true');
        lbl.textContent = '.';
        wrap.appendChild(inp);
        wrap.appendChild(lbl);
        document.body.appendChild(wrap);
        _iosHapticInput = inp;
        _iosHapticLabel = lbl;
      } else {
        _iosHapticInput = document.getElementById('__iqra_haptic_sw');
        _iosHapticLabel = wrap.querySelector('label[for="__iqra_haptic_sw"]');
      }
      return !!(_iosHapticLabel && _iosHapticInput);
    } catch (e) {
      return false;
    }
  }
  function _triggerIosSwitchHaptic(pattern) {
    try {
      if (!_supportsIosSwitchHaptic() || !_ensureIosHapticControl()) return false;
      // WebKit iOS 17.4+/18+ fires the Taptic Engine when the <label> pointing to <input type="checkbox" switch> is clicked
      // synchronously inside a user gesture handler.
      _iosHapticLabel.click();
      // For milestone double-pulse patterns (e.g. [35,50,35]), trigger a subtle second tick.
      if (Array.isArray(pattern) && pattern.length >= 3) {
        var gap = Math.max(45, Math.min(140, Number(pattern[1]) || 60));
        setTimeout(function () {
          try { if (_iosHapticLabel) _iosHapticLabel.click(); } catch (e) {}
        }, gap);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function getHapticsStatus() {
    var vib = isVibrateSupported();
    var ios = _isIosDevice();
    if (vib) {
      return {
        supported: true,
        iosWebLimitation: false,
        iosSwitchCapable: false,
        mode: 'vibration',
        label: 'Аппаратный виброотклик активен'
      };
    }
    if (ios) {
      return {
        supported: true,
        iosWebLimitation: false,
        iosSwitchCapable: true,
        mode: 'ios-switch-and-visual',
        label: 'Подключён тактильный Taptic-отклик iOS (17.4+) и визуальный импульс'
      };
    }
    return {
      supported: false,
      iosWebLimitation: false,
      iosSwitchCapable: false,
      mode: 'visual-only',
      label: 'Браузер не предоставляет API вибрации; активен визуальный отклик'
    };
  }

  function setVisualPulseHandler(fn) {
    _visualPulseHandler = (typeof fn === 'function') ? fn : null;
  }

  function safeVibrate(pattern, options) {
    try {
      var respectPref = !options || options.ignoreSetting !== true;
      if (respectPref && typeof state !== 'undefined' && state && state.settings && state.settings.vibrate === false) {
        return false;
      }
      if (isVibrateSupported()) {
        return !!navigator.vibrate(pattern);
      }
      var triggered = _triggerIosSwitchHaptic(pattern);
      if (_visualPulseHandler && (!options || options.noFallback !== true)) {
        try { _visualPulseHandler(pattern); } catch (e) {}
      }
      return triggered;
    } catch (e) {}
    return false;
  }

  function safeIdleCallback(fn, opts) {
    if (typeof fn !== 'function') return 0;
    try {
      if (typeof requestIdleCallback === 'function') {
        return requestIdleCallback(fn, opts || { timeout: 800 });
      }
    } catch (e) {}
    var delay = (opts && typeof opts.fallbackDelay === 'number') ? opts.fallbackDelay : 120;
    return setTimeout(function () {
      try {
        fn({ didTimeout: false, timeRemaining: function () { return 0; } });
      } catch (e) {}
    }, delay);
  }

  function cancelSafeIdleCallback(id) {
    if (!id) return;
    try {
      if (typeof cancelIdleCallback === 'function') {
        cancelIdleCallback(id);
        return;
      }
    } catch (e) {}
    try { clearTimeout(id); } catch (e) {}
  }

  var safeStorage = {
    getItem: function (key) {
      var k = String(key);
      try {
        if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function') {
          var v = localStorage.getItem(k);
          if (v !== null && v !== undefined) return v;
        }
      } catch (e) {}
      return _memStorage.has(k) ? _memStorage.get(k) : null;
    },

    setItem: function (key, value) {
      var k = String(key);
      var v = String(value);
      _memStorage.set(k, v);
      try {
        if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.setItem === 'function') {
          localStorage.setItem(k, v);
          return true;
        }
      } catch (e) {
        if (e && (e.name === 'QuotaExceededError' || e.code === 22)) {
          if (typeof showMarkToast === 'function') {
            showMarkToast('Хранилище заполнено. Сохраните бэкап и очистите старую историю.', 4500);
          }
        }
        return false;
      }
      return true;
    },

    removeItem: function (key) {
      var k = String(key);
      _memStorage.delete(k);
      try {
        if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.removeItem === 'function') {
          localStorage.removeItem(k);
        }
      } catch (e) {}
    },

    keys: function () {
      var out = new Set(_memStorage.keys());
      try {
        if (typeof localStorage !== 'undefined' && localStorage) {
          if (typeof localStorage.length === 'number' && typeof localStorage.key === 'function') {
            for (var i = 0; i < localStorage.length; i++) {
              var k = localStorage.key(i);
              if (k !== null && k !== undefined) out.add(k);
            }
          } else {
            Object.keys(localStorage).forEach(function (k) { out.add(k); });
          }
        }
      } catch (e) {}
      return Array.from(out);
    }
  };

  var safeMediaSession = {
    setMetadata: function (meta) {
      try {
        if (typeof navigator !== 'undefined' && navigator && 'mediaSession' in navigator && navigator.mediaSession && typeof MediaMetadata === 'function') {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: String((meta && meta.title) || 'Iqra'),
            artist: String((meta && meta.artist) || 'Коран'),
            album: String((meta && meta.album) || 'Iqra · e-iqra.ru')
          });
          return true;
        }
      } catch (e) {}
      return false;
    },

    setPlaybackState: function (stateStr) {
      try {
        if (typeof navigator !== 'undefined' && navigator && 'mediaSession' in navigator && navigator.mediaSession) {
          navigator.mediaSession.playbackState = stateStr;
          return true;
        }
      } catch (e) {}
      return false;
    },

    setActionHandler: function (action, handler) {
      try {
        if (typeof navigator !== 'undefined' && navigator && 'mediaSession' in navigator && navigator.mediaSession && typeof navigator.mediaSession.setActionHandler === 'function') {
          navigator.mediaSession.setActionHandler(action, handler);
          return true;
        }
      } catch (e) {}
      return false;
    },

    setPositionState: function (stateObj) {
      try {
        if (typeof navigator !== 'undefined' && navigator && 'mediaSession' in navigator && navigator.mediaSession && typeof navigator.mediaSession.setPositionState === 'function') {
          var dur = Number(stateObj && stateObj.duration);
          var pos = Number((stateObj && stateObj.position) || 0);
          var rate = Number((stateObj && stateObj.playbackRate) || 1);
          if (!isFinite(dur) || dur <= 0) return false;
          var clampedPos = Math.max(0, Math.min(dur, isFinite(pos) ? pos : 0));
          navigator.mediaSession.setPositionState({
            duration: dur,
            playbackRate: (isFinite(rate) && rate > 0) ? rate : 1,
            position: clampedPos
          });
          return true;
        }
      } catch (e) {}
      return false;
    }
  };

  var _wakeSentinel = null;
  var _wakeOwners = new Set();
  var safeWakeLock = {
    isActive: function () {
      return !!(_wakeSentinel && _wakeSentinel.released !== true);
    },
    acquire: async function (owner) {
      var key = owner ? String(owner) : 'default';
      try {
        if (typeof navigator === 'undefined' || !navigator || !('wakeLock' in navigator) || !navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') {
          return false;
        }
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
        _wakeOwners.add(key);
        if (_wakeSentinel && _wakeSentinel.released !== true) return true;
        _wakeSentinel = await navigator.wakeLock.request('screen');
        if (_wakeSentinel && typeof _wakeSentinel.addEventListener === 'function') {
          _wakeSentinel.addEventListener('release', function () {
            _wakeSentinel = null;
            _wakeOwners.clear();
          });
        }
        return true;
      } catch (e) {
        _wakeOwners.delete(key);
        return false;
      }
    },
    release: async function (owner) {
      try {
        if (owner) {
          _wakeOwners.delete(String(owner));
          if (_wakeOwners.size > 0) return false;
        } else {
          _wakeOwners.clear();
        }
        if (_wakeSentinel && typeof _wakeSentinel.release === 'function') {
          var s = _wakeSentinel;
          _wakeSentinel = null;
          await s.release();
          return true;
        }
      } catch (e) {
        _wakeSentinel = null;
        _wakeOwners.clear();
      }
      return false;
    }
  };

  var safeBadging = {
    isSupported: function () {
      try {
        return !!(typeof navigator !== 'undefined' && navigator && typeof navigator.setAppBadge === 'function' && typeof navigator.clearAppBadge === 'function');
      } catch (e) {
        return false;
      }
    },
    set: async function (count) {
      try {
        if (!safeBadging.isSupported()) return false;
        var n = Math.max(0, Math.floor(Number(count) || 0));
        if (n === 0) {
          await navigator.clearAppBadge();
        } else {
          await navigator.setAppBadge(n);
        }
        return true;
      } catch (e) {
        return false;
      }
    },
    clear: async function () {
      try {
        if (typeof navigator !== 'undefined' && navigator && typeof navigator.clearAppBadge === 'function') {
          await navigator.clearAppBadge();
          return true;
        }
      } catch (e) {}
      return false;
    }
  };

  async function safeClipboardWrite(text) {
    var val = String(text == null ? '' : text);
    try {
      if (typeof navigator !== 'undefined' && navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(val);
        return { ok: true, method: 'clipboard' };
      }
    } catch (e) {}
    try {
      if (typeof document !== 'undefined' && typeof document.createElement === 'function' && document.body && typeof document.execCommand === 'function') {
        var ta = document.createElement('textarea');
        ta.value = val;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        var copied = document.execCommand('copy');
        document.body.removeChild(ta);
        if (copied) return { ok: true, method: 'legacy' };
      }
    } catch (e) {}
    return { ok: false, method: 'none' };
  }

  async function safeShare(data) {
    var payload = (data && typeof data === 'object') ? data : {};
    var text = typeof payload.text === 'string' ? payload.text : '';
    var title = typeof payload.title === 'string' ? payload.title : 'Iqra | Читай';
    var url = typeof payload.url === 'string' ? payload.url : '';
    var files = Array.isArray(payload.files) ? payload.files : null;

    if (typeof navigator !== 'undefined' && navigator && typeof navigator.share === 'function') {
      try {
        if (files && files.length && typeof navigator.canShare === 'function' && navigator.canShare({ files: files })) {
          await navigator.share({ title: title, text: text, files: files });
          return { ok: true, method: 'web_share_files' };
        }
        var shareObj = { title: title, text: text };
        if (url) shareObj.url = url;
        await navigator.share(shareObj);
        return { ok: true, method: 'web_share' };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { ok: false, cancelled: true, method: 'web_share' };
        }
      }
    }
    var fallbackText = [title, text, url].filter(Boolean).join('\n');
    var cp = await safeClipboardWrite(fallbackText);
    return { ok: cp.ok, method: cp.ok ? 'clipboard' : 'none' };
  }

  function validateImportFile(file, maxBytes) {
    var limit = (typeof maxBytes === 'number' && maxBytes > 0) ? maxBytes : (5 * 1024 * 1024);
    if (!file || typeof file !== 'object') {
      return { ok: false, reason: 'missing', error: 'Файл не выбран' };
    }
    var name = String(file.name || '').toLowerCase();
    var type = String(file.type || '').toLowerCase();
    var hasJsonExt = /\.json$/i.test(name);
    var hasJsonMime = !type || type === 'application/json' || type === 'text/json' || type === 'text/plain';
    if (!hasJsonExt && type !== 'application/json' && type !== 'text/json') {
      return { ok: false, reason: 'format', error: 'Выберите файл резервной копии в формате .json' };
    }
    if (!hasJsonExt && !hasJsonMime) {
      return { ok: false, reason: 'mime', error: 'Неподдерживаемый тип файла (ожидается JSON)' };
    }
    var size = Number(file.size || 0);
    if (!isFinite(size) || size <= 2) {
      return { ok: false, reason: 'empty', error: 'Файл резервной копии пуст' };
    }
    if (size > limit) {
      return { ok: false, reason: 'size', error: 'Файл слишком большой (лимит 5 МБ)' };
    }
    return { ok: true, reason: 'ok' };
  }

  function requestGeolocationOnce(opts) {
    return new Promise(function (resolve) {
      if (typeof navigator === 'undefined' || !navigator || !('geolocation' in navigator) || !navigator.geolocation || typeof navigator.geolocation.getCurrentPosition !== 'function') {
        resolve({ ok: false, reason: 'unsupported', error: 'Геолокация не поддерживается в этом браузере' });
        return;
      }
      var o = opts && typeof opts === 'object' ? opts : {};
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          var c = pos && pos.coords ? pos.coords : {};
          if (typeof c.latitude !== 'number' || typeof c.longitude !== 'number') {
            resolve({ ok: false, reason: 'invalid', error: 'Не удалось прочитать координаты' });
            return;
          }
          resolve({
            ok: true,
            lat: c.latitude,
            lng: c.longitude,
            accuracy: typeof c.accuracy === 'number' ? Math.round(c.accuracy) : null
          });
        },
        function (err) {
          var code = err && typeof err.code === 'number' ? err.code : 0;
          var reason = code === 1 ? 'denied' : (code === 3 ? 'timeout' : 'unavailable');
          resolve({ ok: false, reason: reason, error: (err && err.message) || 'Не удалось определить местоположение' });
        },
        {
          enableHighAccuracy: !!o.enableHighAccuracy,
          timeout: typeof o.timeout === 'number' ? o.timeout : 10000,
          maximumAge: typeof o.maximumAge === 'number' ? o.maximumAge : 600000
        }
      );
    });
  }

  function probeCompass() {
    var hasWin = typeof window !== 'undefined' && window !== null;
    var supported = !!(hasWin && ('DeviceOrientationEvent' in window || 'ondeviceorientationabsolute' in window));
    var requiresPermissionIOS = !!(hasWin && typeof window.DeviceOrientationEvent !== 'undefined' && typeof window.DeviceOrientationEvent.requestPermission === 'function');
    return {
      supported: supported,
      requiresPermissionIOS: requiresPermissionIOS
    };
  }

  async function probePasskeys() {
    if (typeof window === 'undefined' || typeof window.PublicKeyCredential !== 'function') {
      return { supported: false, platformAuthenticator: false };
    }
    var avail = false;
    try {
      if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
        avail = !!(await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
      }
    } catch (e) {
      avail = false;
    }
    return {
      supported: true,
      platformAuthenticator: avail
    };
  }

  function getCapabilityMatrix() {
    var f = _probeFeatures();
    var p = _detectPlatformKind();
    return [
      { id: 'webShare', title: 'Поделиться (Web Share)', purpose: 'Приглашение, репост аятов и карточки', supportedHere: f.webShare, iosSupport: 'Да', androidSupport: 'Да', desktopSupport: 'Частично', fallback: 'Копирование текста/ссылки и скачивание PNG', fiqhStatus: 'pending', helpArticleId: 'backups-and-cloud' },
      { id: 'notifications', title: 'Локальные уведомления', purpose: 'Напоминания о чтении и зикрах', supportedHere: f.notifications, iosSupport: 'Установленное PWA (iOS 16.4+)', androidSupport: 'Да', desktopSupport: 'Да', fallback: 'Тихий баннер в приложении и календарь (.ics)', fiqhStatus: 'pending', helpArticleId: 'tasbih-and-calendar' },
      { id: 'icsCalendar', title: 'Календарь (.ics)', purpose: 'Экспорт напоминаний в системный календарь', supportedHere: f.icsCalendar, iosSupport: 'Да (файл .ics)', androidSupport: 'Да', desktopSupport: 'Да', fallback: 'Внутренний планировщик приложения', fiqhStatus: 'pending', helpArticleId: 'tasbih-and-calendar' },
      { id: 'geolocation', title: 'Геолокация (одноразовая)', purpose: 'Подготовка расчёта намаза и киблы (черновик)', supportedHere: f.geolocation, iosSupport: 'Да (с разрешения)', androidSupport: 'Да (с разрешения)', desktopSupport: 'Да', fallback: 'Выбор города вручную без передачи координат', fiqhStatus: 'pending', helpArticleId: 'device-capabilities' },
      { id: 'compass', title: 'Компас / ориентация', purpose: 'Указатель киблы (черновик до фикх-аудита)', supportedHere: f.compass, iosSupport: 'Да (с разрешения и жестом)', androidSupport: 'Да', desktopSupport: 'Нет (датчик отсутствует)', fallback: 'Числовой азимут и ручная калибровка', fiqhStatus: 'pending', helpArticleId: 'device-capabilities' },
      { id: 'vibrate', title: 'Тактильный отклик', purpose: 'Отклик в тасбихе и подтверждения', supportedHere: f.vibrate, iosSupport: 'Нет (ограничение Safari/WebKit)', androidSupport: 'Да', desktopSupport: 'Нет', fallback: 'Визуальная анимация и звуковые акценты выключены', fiqhStatus: 'pending', helpArticleId: 'tasbih-and-calendar' },
      { id: 'wakeLock', title: 'Не гасить экран (Wake Lock)', purpose: 'Чтение Корана, аудио и тасбих', supportedHere: f.wakeLock, iosSupport: 'Да (с iOS 16.4)', androidSupport: 'Да', desktopSupport: 'Да', fallback: 'Работает в рамках автоблокировки устройства', fiqhStatus: 'pending', helpArticleId: 'device-capabilities' },
      { id: 'clipboard', title: 'Буфер обмена', purpose: 'Копирование аятов с атрибуцией и отчётов', supportedHere: f.clipboard, iosSupport: 'Да', androidSupport: 'Да', desktopSupport: 'Да', fallback: 'Резервное копирование через выделение', fiqhStatus: 'pending', helpArticleId: 'quran-reading' },
      { id: 'files', title: 'Файлы (экспорт и импорт)', purpose: 'Резервная копия JSON и статистика CSV', supportedHere: f.files, iosSupport: 'Через «Файлы» и выбор документа', androidSupport: 'Да', desktopSupport: 'Да', fallback: 'Облачный сейф и sync-код', fiqhStatus: 'pending', helpArticleId: 'backups-and-cloud' },
      { id: 'mediaSession', title: 'Медиасессия', purpose: 'Управление чтецом на экране блокировки', supportedHere: f.mediaSession, iosSupport: 'Да', androidSupport: 'Да', desktopSupport: 'Да', fallback: 'Плеер внутри экрана чтения', fiqhStatus: 'pending', helpArticleId: 'audio-memorize' },
      { id: 'badging', title: 'Значок на иконке (по выбору)', purpose: 'Непрочитанные напоминания дня', supportedHere: f.badging, iosSupport: 'Для установленного PWA', androidSupport: 'Да', desktopSupport: 'Да', fallback: 'Сводка «Сегодня» на главной', fiqhStatus: 'pending', helpArticleId: 'device-capabilities' },
      { id: 'shortcuts', title: 'Ярлыки иконки', purpose: 'Быстрый вход в «Продолжить», «Тасбих», «Путь»', supportedHere: f.shortcuts || p === 'android', iosSupport: 'Нет (ограничение PWA в iOS)', androidSupport: 'Да (установленное PWA)', desktopSupport: 'Да (Chromium)', fallback: 'Закладка браузера и окно «Виджеты»', fiqhStatus: 'pending', helpArticleId: 'device-capabilities' },
      { id: 'install', title: 'Установка на экран «Домой»', purpose: 'Полноэкранный офлайн-режим PWA', supportedHere: !!(f.systemPrefs), iosSupport: 'Через «Поделиться» → «На экран Домой»', androidSupport: 'Системный запрос установки', desktopSupport: 'Системный запрос установки', fallback: 'Полная работа в браузере', fiqhStatus: 'pending', helpArticleId: 'device-capabilities' },
      { id: 'passkeys', title: 'Ключи доступа (биометрия ОС)', purpose: 'Подготовка защиты Дневника (Икра+)', supportedHere: f.passkeys, iosSupport: 'Да (Face ID / Touch ID)', androidSupport: 'Да (отпечаток / лицо)', desktopSupport: 'Да (Windows Hello)', fallback: 'Локальный резервный ключ', fiqhStatus: 'pending', helpArticleId: 'device-capabilities' },
      { id: 'systemPrefs', title: 'Системная тема и движение', purpose: 'Авто-тема и уважение prefers-reduced-motion', supportedHere: f.systemPrefs, iosSupport: 'Да', androidSupport: 'Да', desktopSupport: 'Да', fallback: 'Ручной выбор темы в Настройках', fiqhStatus: 'pending', helpArticleId: 'device-capabilities' },
      { id: 'storagePersist', title: 'Постоянное хранилище', purpose: 'Защита прогресса и оффлайн-кэша от очистки ОС', supportedHere: f.storagePersist, iosSupport: 'Да (в standalone PWA)', androidSupport: 'Да', desktopSupport: 'Да', fallback: 'Зеркало IndexedDB и экспорт JSON', fiqhStatus: 'pending', helpArticleId: 'backups-and-cloud' }
    ];
  }

  function _detectPlatformKind() {
    var ua = (typeof navigator !== 'undefined' && navigator && navigator.userAgent) ? String(navigator.userAgent) : '';
    var isIOS = /iPad|iPhone|iPod/.test(ua) || (typeof navigator !== 'undefined' && navigator && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'desktop';
  }

  function measureSafeAreaInsets() {
    var zero = { top: 0, right: 0, bottom: 0, left: 0 };
    try {
      if (typeof document === 'undefined' || !document.documentElement || typeof getComputedStyle !== 'function') return zero;
      var probe = document.createElement('div');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
        'padding-top:env(safe-area-inset-top,0px);padding-right:env(safe-area-inset-right,0px);' +
        'padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px);';
      var parent = document.body || document.documentElement;
      parent.appendChild(probe);
      var cs = getComputedStyle(probe);
      var res = {
        top: parseFloat(cs.paddingTop) || 0,
        right: parseFloat(cs.paddingRight) || 0,
        bottom: parseFloat(cs.paddingBottom) || 0,
        left: parseFloat(cs.paddingLeft) || 0
      };
      probe.remove();
      return res;
    } catch (e) {
      return zero;
    }
  }

  function detectViewportGeometry(opts) {
    var o = opts || {};
    var insets = o.insets || measureSafeAreaInsets();
    var winH = (typeof o.innerHeight === 'number') ? o.innerHeight : ((typeof window !== 'undefined' && window.innerHeight) || 0);
    var scrH = (typeof o.screenHeight === 'number') ? o.screenHeight : ((typeof screen !== 'undefined' && screen.height) || 0);
    var isStandalone = (typeof o.isStandalone === 'boolean') ? o.isStandalone : false;
    if (typeof o.isStandalone !== 'boolean') {
      try {
        isStandalone = !!(typeof navigator !== 'undefined' && navigator.standalone === true) ||
          !!(typeof window !== 'undefined' && window.matchMedia &&
            (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches));
      } catch (e) {}
    }

    var systemGap = (isStandalone && scrH > 0 && winH > 0) ? Math.max(0, Math.round(scrH - winH)) : 0;
    var envTop = Math.max(0, Math.round(insets.top || 0));
    var mode = 'edge';
    var resolvedSafeTopPx = envTop;

    if (isStandalone && systemGap >= 20) {
      if (envTop > 0 && systemGap >= envTop + 16) {
        mode = 'double';
        resolvedSafeTopPx = 0;
      } else if (envTop === 0) {
        mode = 'system';
        resolvedSafeTopPx = 0;
      }
    }

    return {
      mode: mode,
      isStandalone: isStandalone,
      insets: insets,
      envTop: envTop,
      systemGap: systemGap,
      innerHeight: winH,
      screenHeight: scrH,
      safeTop: resolvedSafeTopPx > 0 ? 'env(safe-area-inset-top, 0px)' : '0px',
      resolvedSafeTopPx: resolvedSafeTopPx
    };
  }

  function applyViewportGeometry() {
    var info = detectViewportGeometry();
    try {
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.setAttribute('data-geometry', info.mode);
        document.documentElement.style.setProperty('--safe-top', info.safeTop);
        document.documentElement.style.setProperty('--safe-top-px', info.resolvedSafeTopPx + 'px');
      }
    } catch (e) {}
    return info;
  }

  return {
    features: features,
    probeFeatures: _probeFeatures,
    getCapabilityMatrix: getCapabilityMatrix,
    measureSafeAreaInsets: measureSafeAreaInsets,
    detectViewportGeometry: detectViewportGeometry,
    applyViewportGeometry: applyViewportGeometry,
    isVibrateSupported: isVibrateSupported,
    getHapticsStatus: getHapticsStatus,
    setVisualPulseHandler: setVisualPulseHandler,
    safeVibrate: safeVibrate,
    safeIdleCallback: safeIdleCallback,
    cancelSafeIdleCallback: cancelSafeIdleCallback,
    safeStorage: safeStorage,
    safeMediaSession: safeMediaSession,
    safeWakeLock: safeWakeLock,
    safeBadging: safeBadging,
    safeClipboardWrite: safeClipboardWrite,
    safeShare: safeShare,
    validateImportFile: validateImportFile,
    requestGeolocationOnce: requestGeolocationOnce,
    probeCompass: probeCompass,
    probePasskeys: probePasskeys
  };
});
