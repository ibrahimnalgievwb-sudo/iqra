"use strict";

(function (root) {
  var _lastProbe = null;

  function _esc(s) {
    if (typeof esc === 'function') return esc(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function _scrub(val) {
    if (root && typeof root.__iqraDiagScrub === 'function') return root.__iqraDiagScrub(val);
    return String(val == null ? '' : val)
      .replace(/gh[pousr]_[A-Za-z0-9_]{12,}|github_pat_[A-Za-z0-9_]{12,}/g, '[REDACTED]')
      .replace(/Bearer\s+[A-Za-z0-9._\-]{10,}/gi, 'Bearer [REDACTED]')
      .replace(/(token|key|secret|password)=([^&\s]+)/gi, '$1=[REDACTED]')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
      .slice(0, 280);
  }

  function _ver() {
    var w = typeof window !== 'undefined' ? window : {};
    return (w.IQRA_VERSION && w.IQRA_BUILD_HASH) ? (w.IQRA_VERSION + ' (' + w.IQRA_BUILD_HASH + ')') : (w.IQRA_VERSION || w.IQRA_BUILD_HASH || 'iqra-web');
  }

  function _getErrors() {
    var raw = (typeof window !== 'undefined' && Array.isArray(window.__iqraDiagErrors)) ? window.__iqraDiagErrors : [];
    return raw.map(function (e) {
      return { t: String(e && e.t || ''), kind: String(e && e.kind || 'error'), msg: _scrub(e && e.msg || ''), src: _scrub(e && e.src || ''), count: Number(e && e.count || 1) };
    });
  }

  function _checkOverflow() {
    if (typeof document === 'undefined' || !document.documentElement) return { status: 'SKIPPED', detail: 'нет DOM' };
    var sw = document.documentElement.scrollWidth || 0, cw = document.documentElement.clientWidth || 0, diff = sw - cw;
    return diff > 1 ? { status: 'FAIL', detail: sw + 'px > ' + cw + 'px (+' + diff + 'px)' } : { status: 'PASS', detail: cw + 'px, ок' };
  }

  function _measureStorage() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return { status: 'SKIPPED', detail: 'н/д' };
      var bytes = 0, i = 0, k;
      for (; i < localStorage.length; i++) { k = localStorage.key(i) || ''; bytes += (k.length + (localStorage.getItem(k) || '').length) * 2; }
      return { status: bytes > 4194304 ? 'WARN' : 'PASS', detail: '~' + (bytes / 1024).toFixed(1) + ' КБ (' + localStorage.length + ')' };
    } catch (e) { return { status: 'WARN', detail: 'нет доступа' }; }
  }

  function _inspectTajweedEngine(scopeEl) {
    var cssSupported = typeof CSS !== 'undefined' && !!CSS.highlights && typeof Highlight === 'function', hlKeys = 0, hlRanges = 0;
    if (cssSupported && typeof CSS.highlights.forEach === 'function') {
      CSS.highlights.forEach(function (hl, key) {
        if (typeof key === 'string' && key.indexOf('tajweed-') === 0) { hlKeys++; hlRanges += (hl && typeof hl.size === 'number') ? hl.size : 0; }
      });
    }
    var n = scopeEl || (typeof document !== 'undefined' ? document : null);
    var q = function (s) { return (n && n.querySelectorAll) ? n.querySelectorAll(s).length : 0; };
    return { cssSupported: cssSupported, highlightKeys: hlKeys, highlightRanges: hlRanges, ayahElements: q('.read-ayah-ar'), domSpans: q('span[class*="tajweed-"]'), errors: q('.tajweed-error'), loading: q('.tajweed-loading') };
  }

  function runChecks() {
    var w = typeof window !== 'undefined' ? window : {}, n = typeof navigator !== 'undefined' ? navigator : {};
    var st = typeof state !== 'undefined' ? state : null, pfm = typeof IqraPlatform !== 'undefined' ? IqraPlatform : null;
    var errs = _getErrors(), ov = _checkOverflow(), ls = _measureStorage(), tj = _inspectTajweedEngine();
    var geo = pfm && pfm.detectViewportGeometry ? pfm.detectViewportGeometry() : null;
    var hs = pfm && pfm.getHapticsStatus ? pfm.getHapticsStatus() : null;
    var f = (pfm && pfm.features) || {}, sCfg = (st && st.settings) || {};
    var pwa = !!(n.standalone === true || (w.matchMedia && (w.matchMedia('(display-mode: standalone)').matches || w.matchMedia('(display-mode: fullscreen)').matches)));
    var sc = st && Array.isArray(st.quran) ? st.quran.filter(function (q) { return q && q.type === 'surah'; }).length : 0;
    var hasCsp = !!(typeof document !== 'undefined' && document.querySelector('meta[http-equiv="Content-Security-Policy"]'));
    var hasSw = 'serviceWorker' in n, hasIdb = typeof indexedDB !== 'undefined' && !!indexedDB, hasGr = typeof IqraGraph !== 'undefined' && !!IqraGraph;
    return [
      ['Ошибки рантайма', errs.length ? 'FAIL' : 'PASS', errs.length ? ('Найдено: ' + errs.length) : '0'],
      ['Версия и режим', 'PASS', _ver() + ' · ' + (pwa ? 'PWA' : 'браузер')],
      ['Экран и DPR', (w.innerWidth || 0) >= 320 ? 'PASS' : 'WARN', (w.innerWidth || 0) + '×' + (w.innerHeight || 0) + ' · ' + (w.devicePixelRatio || 1) + 'x'],
      ['Переполнение', ov.status, ov.detail],
      ['Safe-area', geo ? (geo.mode === 'double' ? 'WARN' : 'PASS') : 'SKIPPED', geo ? (geo.mode + ' · top ' + geo.envTop + ' · btm ' + Math.round((geo.insets && geo.insets.bottom) || 0)) : 'н/д'],
      ['Тема и перевод', 'PASS', (sCfg.theme || 'auto') + ' · ' + (sCfg.quranTranslator === 'abuadel' ? 'Абу Адель' : 'Э. Кулиев')],
      ['Таджвид', tj.errors > 0 ? 'FAIL' : (tj.cssSupported || tj.domSpans > 0 ? 'PASS' : 'WARN'), 'HL:' + (tj.cssSupported ? tj.highlightRanges : 'нет') + (tj.domSpans ? (' · span:' + tj.domSpans) : '') + (tj.errors ? (' · err:' + tj.errors) : '')],
      ['Service Worker', hasSw ? (n.serviceWorker.controller ? 'PASS' : 'WARN') : 'SKIPPED', hasSw ? (n.serviceWorker.controller ? 'Активен' : 'Не активен') : 'Нет'],
      ['localStorage', ls.status, ls.detail],
      ['IndexedDB', hasIdb ? 'PASS' : 'WARN', hasIdb ? 'Ок' : 'Нет'],
      ['Виброотклик', hs ? (hs.supported ? 'PASS' : 'WARN') : 'SKIPPED', hs ? hs.label : 'н/д'],
      ['API браузера', (f.wakeLock || f.mediaSession || f.webShare) ? 'PASS' : 'WARN', 'WL:' + (f.wakeLock ? '+' : '-') + ' MS:' + (f.mediaSession ? '+' : '-') + ' Share:' + (f.webShare ? '+' : '-')],
      ['Коран', sc === 114 ? 'PASS' : (sc > 0 ? 'WARN' : 'FAIL'), sc + ' / 114'],
      ['Модуль «Путь»', hasGr ? 'PASS' : 'WARN', hasGr ? 'Ок' : 'Нет'],
      ['CSP политика', hasCsp ? 'PASS' : 'WARN', hasCsp ? 'Активна' : 'Нет']
    ].map(function (r) { return { name: r[0], status: r[1], detail: String(r[2] || '') }; });
  }

  function buildReportObject(userNote) {
    var checks = runChecks(), errs = _getErrors(), cnt = function (s) { return checks.filter(function (c) { return c.status === s; }).length; };
    return {
      app: 'Iqra',
      generatedAt: new Date().toISOString(),
      version: _ver(),
      privacyNote: 'Без личных данных, заметок, поиска, IP и сейфа.',
      note: _scrub(userNote || ''),
      summary: { pass: cnt('PASS'), warn: cnt('WARN'), fail: cnt('FAIL'), runtimeErrors: errs.length },
      checks: checks,
      errors: errs,
      lastProbe: _lastProbe ? { title: _lastProbe.title, status: _lastProbe.status, ts: _lastProbe.ts, lines: _lastProbe.lines.slice(0, 60).map(_scrub) } : null
    };
  }

  function _errLine(e, i) {
    return (i + 1) + '. [' + e.kind + (e.count > 1 ? ' ×' + e.count : '') + '] ' + e.msg + (e.src ? ' @ ' + e.src : '') + ' (' + e.t + ')';
  }

  function _formatReport(rep, md) {
    var s = rep.summary, lines = [
      md ? '# Диагностический отчёт «Икра»' : '=== ОТЧЁТ «ИКРА» ===',
      (md ? '- ' : '') + rep.generatedAt + ' · ' + rep.version,
      (md ? '- ' : '') + 'PASS ' + s.pass + ' · WARN ' + s.warn + ' · FAIL ' + s.fail + ' · ERR ' + s.runtimeErrors,
      (md ? '- ' : '') + rep.privacyNote, ''
    ];
    if (rep.note) lines.push(md ? '## Комментарий' : 'Комментарий:', rep.note, '');
    lines.push((md ? '## Ошибки (' : '--- ОШИБКИ (') + rep.errors.length + (md ? ')' : ') ---'));
    if (!rep.errors.length) lines.push('0 ошибок.');
    else rep.errors.forEach(function (e, i) { lines.push(_errLine(e, i)); });
    if (rep.lastProbe && rep.lastProbe.lines && rep.lastProbe.lines.length) {
      lines.push('', (md ? '## Проба: ' : '--- ПРОБА: ') + rep.lastProbe.title + ' [' + rep.lastProbe.status + ']' + (md ? '' : ' ---'));
      if (md) lines.push('```text');
      rep.lastProbe.lines.forEach(function (l) { lines.push(l); });
      if (md) lines.push('```');
    }
    lines.push('', md ? '## Проверки' : '--- СИСТЕМА ---');
    rep.checks.forEach(function (c) { lines.push(md ? ('- **[' + c.status + ']** ' + c.name + ': ' + c.detail) : ('[' + c.status + '] ' + c.name + ': ' + c.detail)); });
    return lines.join('\n');
  }

  function formatReportMarkdown(rep) { return _formatReport(rep, true); }
  function formatReportText(rep) { return _formatReport(rep, false); }

  function _readNote() {
    if (typeof document === 'undefined') return '';
    var a = document.getElementById('dbg-user-note'), b = document.getElementById('diag-user-note');
    return (a && a.value) || (b && b.value) || '';
  }

  function _payload(fmt) {
    var rep = buildReportObject(_readNote()), d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    var stamp = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
    var map = { json: ['application/json', JSON.stringify(rep, null, 2), 'JSON'], md: ['text/markdown', formatReportMarkdown(rep), 'MD'], txt: ['text/plain', formatReportText(rep), 'TXT'] };
    var e = map[fmt] || map.txt;
    return { filename: 'iqra-report-' + stamp + '.' + (map[fmt] ? fmt : 'txt'), mime: e[0] + ';charset=utf-8', content: e[1], label: e[2] };
  }

  function downloadReport(fmt) {
    var p = _payload(fmt), ok = false;
    try {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([p.content], { type: p.mime }));
      a.download = p.filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) {} }, 1200);
      ok = true;
    } catch (e) {}
    if (typeof showMarkToast === 'function') showMarkToast(ok ? ('Файл ' + p.filename + ' сохранён') : 'Ошибка сохранения файла', 2800);
    return ok;
  }

  function copyReport(fmt) {
    var p = _payload(fmt);
    if (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeClipboardWrite) {
      return IqraPlatform.safeClipboardWrite(p.content).then(function (r) {
        if (typeof showMarkToast === 'function') showMarkToast(r && r.ok ? ('Отчёт (' + p.label + ') скопирован') : 'Ошибка копирования');
        return !!(r && r.ok);
      });
    }
    if (typeof copyToClipboard === 'function') { copyToClipboard(p.content); return Promise.resolve(true); }
    return Promise.resolve(false);
  }

  async function shareReport(fmt) {
    var p = _payload(fmt);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        if (typeof File === 'function' && typeof navigator.canShare === 'function') {
          var f = new File([p.content], p.filename, { type: 'text/plain' });
          if (navigator.canShare({ files: [f] })) { await navigator.share({ title: 'Отчёт «Икра»', text: 'Диагностика Икра', files: [f] }); return true; }
        }
        await navigator.share({ title: 'Отчёт «Икра»', text: p.content.slice(0, 6000) });
        return true;
      } catch (e) { if (e && e.name === 'AbortError') return false; }
    }
    return downloadReport(fmt);
  }

  function _badgeCls(s) {
    return s === 'PASS' ? 'is-pass' : (s === 'FAIL' ? 'is-fail' : (s === 'WARN' ? 'is-warn' : ''));
  }
  function _btn(act, lbl, sec, ico) {
    return '<button type="button" class="btn' + (sec ? ' secondary' : '') + '" data-click=\'' + act + '\'>' + (ico ? '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-' + ico + '"/></svg>' : '') + '<span>' + lbl + '</span></button>';
  }
  function _card(title, inner, right) {
    return '<div class="dbg-card">' + (right ? '<div class="dbg-sec-head"><div class="dbg-sec-title">' + title + '</div>' + right + '</div>' : '<div class="dbg-sec-title">' + title + '</div>') + inner + '</div>';
  }

  function _renderErrorsHtml(errs) {
    if (!errs.length) {
      return '<div class="dbg-err-empty"><svg class="ico ico-sm" aria-hidden="true"><use href="#i-check"/></svg><div><div class="dbg-err-ok-title">Ошибок рантайма нет</div><div class="dbg-err-ok-sub">Консоль, промисы и ресурсы в норме.</div></div></div>';
    }
    return '<div class="dbg-err-list">' + errs.slice().reverse().map(function (e) {
      return '<div class="dbg-err-row"><div class="dbg-err-top"><span class="diag-badge is-fail">' + _esc(e.kind) + (e.count > 1 ? ' ×' + e.count : '') + '</span><span class="dbg-err-time">' + _esc(e.t ? e.t.slice(11, 19) : '') + '</span></div><div class="dbg-err-msg">' + _esc(e.msg) + '</div>' + (e.src ? '<div class="dbg-err-src">' + _esc(e.src) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }

  function _buildSectionsHtml(rep, prefix, busyText) {
    var errs = rep.errors, s = rep.summary;
    var sum = '<div class="diag-summary"><span class="diag-badge ' + (errs.length ? 'is-fail' : 'is-pass') + '">Ошибки: ' + errs.length + '</span><span class="diag-badge is-pass">PASS: ' + s.pass + '</span><span class="diag-badge is-warn">WARN: ' + s.warn + '</span><span class="diag-badge is-fail">FAIL: ' + s.fail + '</span></div>';
    var errCard = _card('Журнал ошибок (' + errs.length + ')', _renderErrorsHtml(errs), errs.length ? '<button type="button" class="btn secondary btn-inline" data-click=\'[["clearDiagErrors"]]\'>Очистить</button>' : '');
    var expCard = _card('Сохранить на телефон или поделиться',
      '<div class="dbg-sec-sub">Без личных данных и токенов.</div>' +
      '<textarea id="' + (prefix === 'dbg' ? 'dbg-user-note' : 'diag-user-note') + '" class="diag-note" maxlength="240" placeholder="Комментарий"></textarea>' +
      '<div class="dbg-export-grid">' + _btn('[["shareDiagReport"]]', 'Поделиться', false, 'share') + _btn('[["downloadDiagReport","txt"]]', 'Файл .txt', true, 'download') +
      _btn('[["downloadDiagReport","md"]]', 'Файл .md', true) + _btn('[["downloadDiagReport","json"]]', 'Файл .json', true) + _btn('[["copyDiagReport","txt"]]', 'Скопировать', true, 'copy') + '</div>');
    var chkCard = _card('Система (' + rep.checks.length + ')', '<div class="diag-list">' + rep.checks.map(function (c) {
      return '<div class="diag-row"><div class="diag-row-main"><div class="diag-row-name">' + _esc(c.name) + '</div><div class="diag-row-detail">' + _esc(c.detail) + '</div></div><span class="diag-badge ' + _badgeCls(c.status) + '">' + _esc(c.status) + '</span></div>';
    }).join('') + '</div>');
    if (prefix !== 'dbg') return sum + errCard + expCard + chkCard;

    var probeCard = busyText ? _card('Тест', '<div class="dbg-probe-busy">' + _esc(busyText) + '</div>')
      : (_lastProbe ? _card(_esc(_lastProbe.title), '<pre class="dbg-probe-pre">' + _esc(_lastProbe.lines.join('\n')) + '</pre>', '<span class="diag-badge ' + _badgeCls(_lastProbe.status) + '">' + _esc(_lastProbe.status) + '</span>') : '');
    var tstCard = _card('Автотесты и пробы', '<div class="dbg-test-grid">' +
      _btn('[["testCurrentScreenDiag"]]', 'Экран', true) + _btn('[["runPwaDiagnostics"]]', 'PWA / Геометрия', true) + _btn('[["runTajweedDiagnostics"]]', 'Таджвид API', true) +
      _btn('[["testScreenTajweed","read"]]', 'Чтение (112)', true) + _btn('[["testScreenTajweed","quran"]]', 'Сура (112)', true) + '</div>');
    return sum + errCard + expCard + probeCard + tstCard + chkCard +
      '<details class="dbg-raw-details"><summary class="dbg-raw-summary">Технический лог</summary><pre id="debug-output">' + _esc(formatReportText(rep)) + '</pre></details>';
  }

  function _renderInspectorBody(busyText) {
    var body = document.getElementById('debug-inspector-body'), ov = document.getElementById('debug-overlay');
    if (!body || !ov) return;
    var prevNote = _readNote(), rep = buildReportObject(prevNote);
    body.innerHTML = _buildSectionsHtml(rep, 'dbg', busyText);
    var ta = document.getElementById('dbg-user-note');
    if (ta && prevNote) ta.value = prevNote;
    ov.classList.add('active');
  }

  function openTestingInspector() { _renderInspectorBody(''); return true; }

  function refreshActiveView() {
    var ov = document.getElementById('debug-overlay');
    if (ov && ov.classList.contains('active')) _renderInspectorBody('');
    var modal = document.getElementById('modal-content');
    if (modal && modal.querySelector('#diag-user-note')) openDiagnosticsModal();
  }

  function _setProbe(title, status, lines) {
    _lastProbe = { title: title, status: status, ts: new Date().toISOString(), lines: lines };
    _renderInspectorBody('');
    return _lastProbe;
  }

  function testCurrentScreen() {
    var active = document.querySelector('#read-mode.active, #memorize-mode.active, .screen.active');
    var screenId = active ? (active.id || active.className) : 'none';
    var ov = _checkOverflow(), tj = _inspectTajweedEngine(active || document), badImg = 0, smallBtn = 0;
    document.querySelectorAll('img').forEach(function (i) { if (i.complete && i.naturalWidth === 0) badImg++; });
    if (active) active.querySelectorAll('button').forEach(function (b) { var r = b.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && (r.width < 42 || r.height < 42)) smallBtn++; });
    var st = (ov.status === 'FAIL' || badImg > 0 || tj.errors > 0) ? 'FAIL' : (smallBtn > 0 ? 'WARN' : 'PASS');
    return _setProbe('Экран: ' + screenId, st, [
      'Экран: ' + screenId + ' | ' + ov.detail,
      'CSS Highlights: ' + tj.highlightRanges + ' (' + tj.highlightKeys + ' правил) | DOM spans: ' + tj.domSpans + ' | аятов: ' + tj.ayahElements,
      'Битые img: ' + badImg + ' | Кнопки <44px: ' + smallBtn + ' | Ошибки: ' + _getErrors().length
    ]);
  }

  function runPwaDiagnostics() {
    var pfm = typeof IqraPlatform !== 'undefined' ? IqraPlatform : null;
    var geo = pfm && pfm.applyViewportGeometry ? pfm.applyViewportGeometry() : { mode: 'unknown', safeTop: '0px', resolvedSafeTopPx: 0, insets: { top: 0, right: 0, bottom: 0, left: 0 } };
    var hdr = document.querySelector('#read-mode.active > .fs-header, .screen.active > .header'), hr = hdr ? hdr.getBoundingClientRect() : null;
    var tc = document.querySelector('meta[name="theme-color"]');
    var lines = [
      'Версия: ' + _ver() + ' | ' + (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches ? 'PWA' : 'browser'),
      'Геометрия: ' + geo.mode + ' | safe-top=' + geo.safeTop + ' (' + geo.resolvedSafeTopPx + 'px)',
      'Insets: ' + [geo.insets.top, geo.insets.right, geo.insets.bottom, geo.insets.left].map(Math.round).join('/'),
      'Окно: ' + window.innerWidth + '×' + window.innerHeight + (window.visualViewport ? (' | VV: ' + Math.round(window.visualViewport.width) + '×' + Math.round(window.visualViewport.height)) : ''),
      'Тема: ' + (document.documentElement.getAttribute('data-theme') || 'none') + ' | color: ' + (tc ? tc.getAttribute('content') : 'none'),
      'Header: ' + (hr ? ('top=' + Math.round(hr.top) + ' h=' + Math.round(hr.height)) : 'none') + ' | SW: ' + (navigator.serviceWorker && navigator.serviceWorker.controller ? 'активен' : 'нет')
    ];
    _setProbe('Геометрия и PWA', geo.mode === 'double' ? 'WARN' : 'PASS', lines);
    return lines.join('\n');
  }

  async function runTajweedDiagnostics() {
    _renderInspectorBody('Проверка таджвида (112)…');
    var lines = [], st = 'PASS', t = '';
    try {
      var t0 = performance.now(), res = await fetch('https://api.alquran.cloud/v1/surah/112/quran-tajweed', { cache: 'no-store' });
      lines.push('API: HTTP ' + res.status + ' (' + Math.round(performance.now() - t0) + ' мс)');
      var j = await res.json(), a = j && j.data && j.data.ayahs;
      t = (a && a[0] && a[0].text) || '';
      lines.push('Аятов: ' + (a ? a.length : 0));
    } catch (e) { st = 'FAIL'; lines.push('API: ' + e.message); }
    if (t && typeof renderTajweedPlain === 'function') {
      try { lines.push('Plain: ' + renderTajweedPlain(t).ranges.length + ' ranges'); } catch (e) { st = 'FAIL'; }
    }
    var tj = _inspectTajweedEngine();
    lines.push('CSS Highlights: ' + (tj.cssSupported ? tj.highlightRanges : 'нет'));
    _setProbe('Таджвид и API', st, lines);
  }

  async function testScreenTajweed(kind) {
    try { if (typeof closeRead === 'function') closeRead(); if (typeof closeMemorize === 'function') closeMemorize(); } catch (e) {}
    var id = 'q112', item = typeof getQuranById === 'function' ? getQuranById(id) : null;
    if (!item) return _setProbe('Тест', 'FAIL', ['q112 не найдена']);
    if (kind === 'read' && typeof openRead === 'function') openRead(id);
    else if (typeof openQuran === 'function') openQuran(id);
    _renderInspectorBody('Ожидание таджвида…');
    var el = document.getElementById(kind === 'read' ? 'read-body' : 'quran-detail-content');
    var t0 = Date.now(), tj = _inspectTajweedEngine(el);
    while (Date.now() - t0 < 10000) {
      await new Promise(function (r) { setTimeout(r, 250); });
      tj = _inspectTajweedEngine(el);
      if (tj.ayahElements > 0 && (tj.highlightRanges > 0 || tj.domSpans > 0 || tj.errors > 0)) break;
    }
    var ov = _checkOverflow(), ok = (tj.ayahElements > 0 && (tj.highlightRanges > 0 || tj.domSpans > 0) && ov.status !== 'FAIL');
    _setProbe((kind === 'read' ? 'openRead' : 'openQuran') + ' (112)', ok ? 'PASS' : (tj.errors > 0 ? 'FAIL' : 'WARN'), [
      'Аятов: ' + tj.ayahElements + ' | ' + ((Date.now() - t0) / 1000).toFixed(1) + ' с',
      'CSS Highlights: ' + tj.highlightRanges + ' (' + tj.highlightKeys + ' правил) | Spans: ' + tj.domSpans,
      'Ширина: ' + ov.detail
    ]);
  }

  function openDiagnosticsModal() {
    if (typeof showModal !== 'function') return false;
    showModal(
      '<div class="modal-head"><div><div class="modal-kicker">Только чтение · Без личных данных</div><h2 class="modal-title">Диагностика и отчёт</h2></div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
      '<div class="modal-body-pad">' + _buildSectionsHtml(buildReportObject(_readNote()), 'modal', '') + '</div>',
      { variant: 'sheet' }
    );
    return true;
  }

  var api = {
    scrub: _scrub,
    runChecks: runChecks,
    buildReportObject: buildReportObject,
    formatReportMarkdown: formatReportMarkdown,
    formatReportText: formatReportText,
    openDiagnosticsModal: openDiagnosticsModal,
    openTestingInspector: openTestingInspector,
    refreshActiveView: refreshActiveView,
    testCurrentScreen: testCurrentScreen,
    runPwaDiagnostics: runPwaDiagnostics,
    runTajweedDiagnostics: runTajweedDiagnostics,
    testScreenTajweed: testScreenTajweed,
    shareReport: shareReport,
    downloadReport: downloadReport,
    copyReport: copyReport,
    inspectTajweedEngine: _inspectTajweedEngine
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.IqraDiagnostics = api;
    root.__iqraOpenDiagnosticsImpl = openDiagnosticsModal;
  }
})(typeof window !== 'undefined' ? window : globalThis);
