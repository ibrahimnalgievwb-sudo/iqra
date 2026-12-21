"use strict";

/* ============================================================
   DIAGNOSTICS.JS — Безопасная диагностика и отчёт о проблеме
   Проект «Икра» · v518 (ленивая загрузка из Настроек)
   Только чтение. Не собирает личные заметки, запросы, секреты,
   IP или содержимое облачного сейфа.
   ============================================================ */
(function (root) {
  function _esc(s) {
    if (typeof esc === 'function') return esc(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function _scrub(val) {
    if (typeof root !== 'undefined' && typeof root.__iqraDiagScrub === 'function') {
      return root.__iqraDiagScrub(val);
    }
    return String(val == null ? '' : val)
      .replace(/gh[pousr]_[A-Za-z0-9_]{12,}/g, '[REDACTED_TOKEN]')
      .replace(/github_pat_[A-Za-z0-9_]{12,}/g, '[REDACTED_TOKEN]')
      .replace(/Bearer\s+[A-Za-z0-9._\-]{10,}/gi, 'Bearer [REDACTED]')
      .replace(/(token|key|secret|password)=([^&\s]+)/gi, '$1=[REDACTED]')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
      .slice(0, 240);
  }

  function _getBuildVersion() {
    var v = (typeof window !== 'undefined' && window.IQRA_VERSION) ? String(window.IQRA_VERSION) : '';
    var h = (typeof window !== 'undefined' && window.IQRA_BUILD_HASH) ? String(window.IQRA_BUILD_HASH) : '';
    if (v && h) return v + ' (' + h + ')';
    if (v) return v;
    if (h) return h;
    return 'iqra-web';
  }

  function _checkOverflow() {
    if (typeof document === 'undefined' || !document.documentElement) return { status: 'SKIPPED', detail: 'DOM недоступен' };
    var sw = document.documentElement.scrollWidth || 0;
    var cw = document.documentElement.clientWidth || 0;
    var diff = sw - cw;
    if (diff > 1) return { status: 'FAIL', detail: 'Переполнение: ' + sw + 'px > ' + cw + 'px (+' + diff + 'px)' };
    return { status: 'PASS', detail: cw + 'px, горизонтального скролла нет' };
  }

  function _measureStorageBytes() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return { status: 'SKIPPED', detail: 'localStorage недоступен' };
      var bytes = 0;
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i) || '';
        var v = localStorage.getItem(k) || '';
        bytes += (k.length + v.length) * 2;
      }
      var kb = (bytes / 1024).toFixed(1);
      var status = bytes > 4 * 1024 * 1024 ? 'WARN' : 'PASS';
      return { status: status, detail: 'Занято ~' + kb + ' КБ (' + localStorage.length + ' ключей)' };
    } catch (e) {
      return { status: 'WARN', detail: 'Нет доступа к localStorage' };
    }
  }

  function runChecks() {
    var checks = [];
    function add(name, status, detail) {
      checks.push({ name: name, status: status, detail: String(detail || '') });
    }

    var winW = (typeof window !== 'undefined' && window.innerWidth) || 0;
    var winH = (typeof window !== 'undefined' && window.innerHeight) || 0;
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    var isStandalone = false;
    try {
      isStandalone = !!(typeof navigator !== 'undefined' && navigator.standalone === true) ||
        !!(typeof window !== 'undefined' && window.matchMedia &&
          (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches));
    } catch (e) {}

    add('Версия и режим', 'PASS', _getBuildVersion() + ' · ' + (isStandalone ? 'standalone PWA' : 'браузер'));
    add('Экран и DPR', winW >= 320 ? 'PASS' : 'WARN', winW + '×' + winH + ' px · DPR ' + dpr);

    var ov = _checkOverflow();
    add('Горизонтальное переполнение', ov.status, ov.detail);

    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.detectViewportGeometry === 'function') {
      var geo = IqraPlatform.detectViewportGeometry();
      add('Safe-area и геометрия', geo.mode === 'double' ? 'WARN' : 'PASS',
        'режим ' + geo.mode + ' · top ' + geo.envTop + 'px · bottom ' + Math.round((geo.insets && geo.insets.bottom) || 0) + 'px');
    } else {
      add('Safe-area и геометрия', 'SKIPPED', 'IqraPlatform недоступен');
    }

    var theme = (typeof state !== 'undefined' && state && state.settings && state.settings.theme) || 'auto';
    var tr = (typeof state !== 'undefined' && state && state.settings && state.settings.quranTranslator) || 'kuliev';
    add('Тема и перевод Корана', 'PASS', 'тема: ' + theme + ' · перевод: ' + (tr === 'abuadel' ? 'Абу Адель' : 'Э. Кулиев'));

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      add('Service Worker', navigator.serviceWorker.controller ? 'PASS' : 'WARN',
        navigator.serviceWorker.controller ? 'Активен' : 'Не контролирует текущую вкладку');
    } else {
      add('Service Worker', 'SKIPPED', 'Не поддерживается браузером');
    }

    var st = _measureStorageBytes();
    add('Хранилище localStorage', st.status, st.detail);
    add('IndexedDB', (typeof indexedDB !== 'undefined' && indexedDB) ? 'PASS' : 'WARN',
      (typeof indexedDB !== 'undefined' && indexedDB) ? 'Доступно' : 'Недоступно');

    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.getHapticsStatus === 'function') {
      var hs = IqraPlatform.getHapticsStatus();
      add('Виброотклик (Haptics)', hs.supported ? 'PASS' : 'WARN', hs.label);
    } else {
      add('Виброотклик (Haptics)', 'SKIPPED', 'Статус недоступен');
    }

    var feats = (typeof IqraPlatform !== 'undefined' && IqraPlatform.features) ? IqraPlatform.features : {};
    add('Wake Lock / MediaSession / Web Share',
      (feats.wakeLock || feats.mediaSession || feats.webShare) ? 'PASS' : 'WARN',
      'WakeLock: ' + (feats.wakeLock ? 'да' : 'нет') +
      ' · MediaSession: ' + (feats.mediaSession ? 'да' : 'нет') +
      ' · Share: ' + (feats.webShare ? 'да' : 'нет'));

    var surahCount = (typeof state !== 'undefined' && state && Array.isArray(state.quran))
      ? state.quran.filter(function (q) { return q && q.type === 'surah'; }).length : 0;
    add('Корпус Корана в памяти', surahCount === 114 ? 'PASS' : (surahCount > 0 ? 'WARN' : 'FAIL'),
      'Сур загружено: ' + surahCount + ' / 114');

    var hasGraph = typeof IqraGraph !== 'undefined' && !!IqraGraph;
    add('Модуль «Путь» (Graph)', hasGraph ? 'PASS' : 'WARN', hasGraph ? 'Загружен' : 'Не загружен');

    var hasCsp = !!(typeof document !== 'undefined' && document.querySelector('meta[http-equiv="Content-Security-Policy"]'));
    add('CSP политика', hasCsp ? 'PASS' : 'WARN', hasCsp ? 'Мета-тег активен' : 'Мета-тег не обнаружен');

    var errs = (typeof window !== 'undefined' && Array.isArray(window.__iqraDiagErrors)) ? window.__iqraDiagErrors : [];
    add('Ошибки рантайма (текущая сессия)', errs.length === 0 ? 'PASS' : 'WARN',
      errs.length === 0 ? '0 ошибок' : ('Зафиксировано: ' + errs.length + ' (секреты и email вырезаны)'));

    return checks;
  }

  function buildReportObject(userNote) {
    var checks = runChecks();
    var errs = (typeof window !== 'undefined' && Array.isArray(window.__iqraDiagErrors))
      ? window.__iqraDiagErrors.map(function (e) {
          return { t: e.t, kind: e.kind, msg: _scrub(e.msg), src: _scrub(e.src) };
        })
      : [];
    return {
      app: 'Iqra',
      generatedAt: new Date().toISOString(),
      version: _getBuildVersion(),
      privacyNote: 'Без личных данных, заметок, поисковых запросов, IP и содержимого сейфа.',
      note: _scrub(userNote || ''),
      checks: checks,
      errors: errs
    };
  }

  function formatReportMarkdown(rep) {
    var lines = [
      '# Диагностический отчёт «Икра»',
      '- Дата: ' + rep.generatedAt,
      '- Версия: ' + rep.version,
      '- Приватность: ' + rep.privacyNote,
      ''
    ];
    if (rep.note) {
      lines.push('## Описание проблемы от пользователя', rep.note, '');
    }
    lines.push('## Проверки');
    rep.checks.forEach(function (c) {
      lines.push('- **[' + c.status + ']** ' + c.name + ': ' + c.detail);
    });
    if (rep.errors.length > 0) {
      lines.push('', '## Ошибки рантайма');
      rep.errors.forEach(function (e) {
        lines.push('- [' + e.kind + '] ' + e.t + ' — ' + e.msg + (e.src ? (' (' + e.src + ')') : ''));
      });
    }
    return lines.join('\n');
  }

  function _readNote() {
    var ta = (typeof document !== 'undefined') ? document.getElementById('diag-user-note') : null;
    return ta ? ta.value : '';
  }

  function _downloadText(filename, content, mime) {
    try {
      var blob = new Blob([content], { type: mime });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      return true;
    } catch (e) {
      return false;
    }
  }

  function openDiagnosticsModal() {
    if (typeof showModal !== 'function') return false;
    var checks = runChecks();
    var counts = { PASS: 0, WARN: 0, FAIL: 0, SKIPPED: 0 };
    checks.forEach(function (c) { counts[c.status] = (counts[c.status] || 0) + 1; });

    var rowsHtml = checks.map(function (c) {
      var cls = c.status === 'PASS' ? 'is-pass' : (c.status === 'FAIL' ? 'is-fail' : (c.status === 'WARN' ? 'is-warn' : ''));
      return '<div class="diag-row">' +
        '<div class="diag-row-main">' +
          '<div class="diag-row-name">' + _esc(c.name) + '</div>' +
          '<div class="diag-row-detail">' + _esc(c.detail) + '</div>' +
        '</div>' +
        '<span class="diag-badge ' + cls + '">' + _esc(c.status) + '</span>' +
      '</div>';
    }).join('');

    var html =
      '<div class="modal-head">' +
        '<div>' +
          '<div class="modal-kicker">Только чтение · Без личных данных</div>' +
          '<div class="modal-title">Диагностика приложения</div>' +
        '</div>' +
        '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
      '<div class="modal-body-pad">' +
        '<div class="diag-summary">' +
          '<span class="diag-badge is-pass">PASS: ' + counts.PASS + '</span>' +
          '<span class="diag-badge is-warn">WARN: ' + counts.WARN + '</span>' +
          '<span class="diag-badge is-fail">FAIL: ' + counts.FAIL + '</span>' +
          (counts.SKIPPED ? '<span class="diag-badge">SKIPPED: ' + counts.SKIPPED + '</span>' : '') +
        '</div>' +
        '<div class="diag-list">' + rowsHtml + '</div>' +
        '<textarea id="diag-user-note" class="diag-note" maxlength="240" placeholder="Опишите проблему (необязательно). Не указывайте пароли или личные данные."></textarea>' +
        '<div class="diag-actions">' +
          '<button type="button" class="btn secondary btn-inline" id="diag-copy-md">Копировать Markdown</button>' +
          '<button type="button" class="btn secondary btn-inline" id="diag-copy-json">Копировать JSON</button>' +
          '<button type="button" class="btn secondary btn-inline" id="diag-dl-json">Скачать .json</button>' +
          '<button type="button" class="btn secondary btn-inline" id="diag-dl-txt">Скачать .txt</button>' +
        '</div>' +
      '</div>';

    showModal(html, { variant: 'sheet' });

    function bind(id, fn) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    }
    bind('diag-copy-md', function () {
      var text = formatReportMarkdown(buildReportObject(_readNote()));
      if (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeClipboardWrite) {
        IqraPlatform.safeClipboardWrite(text).then(function (r) {
          if (typeof showMarkToast === 'function') showMarkToast(r.ok ? 'Отчёт (Markdown) скопирован' : 'Не удалось скопировать');
        });
      }
    });
    bind('diag-copy-json', function () {
      var text = JSON.stringify(buildReportObject(_readNote()), null, 2);
      if (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeClipboardWrite) {
        IqraPlatform.safeClipboardWrite(text).then(function (r) {
          if (typeof showMarkToast === 'function') showMarkToast(r.ok ? 'Отчёт (JSON) скопирован' : 'Не удалось скопировать');
        });
      }
    });
    bind('diag-dl-json', function () {
      var ok = _downloadText('iqra-diagnostics.json', JSON.stringify(buildReportObject(_readNote()), null, 2), 'application/json');
      if (ok && typeof showMarkToast === 'function') showMarkToast('Файл iqra-diagnostics.json сохранён');
    });
    bind('diag-dl-txt', function () {
      var ok = _downloadText('iqra-diagnostics.txt', formatReportMarkdown(buildReportObject(_readNote())), 'text/plain;charset=utf-8');
      if (ok && typeof showMarkToast === 'function') showMarkToast('Файл iqra-diagnostics.txt сохранён');
    });
    return true;
  }

  var api = {
    scrub: _scrub,
    runChecks: runChecks,
    buildReportObject: buildReportObject,
    formatReportMarkdown: formatReportMarkdown,
    openDiagnosticsModal: openDiagnosticsModal
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.IqraDiagnostics = api;
    root.__iqraOpenDiagnosticsImpl = openDiagnosticsModal;
  }
})(typeof window !== 'undefined' ? window : globalThis);
