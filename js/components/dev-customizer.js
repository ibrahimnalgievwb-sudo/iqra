"use strict";

/* ============================================================
   DEV-CUSTOMIZER.JS — Ленивый редактор интерфейса (DevMode)
   Строго UI-хром: подписи кнопок, вкладок, заголовки, выравнивание,
   масштаб UI, отступы, видимость служебных блоков по брейкпоинтам.
   СТРОГО ЗАПРЕЩЕНО изменять Священный Текст (docs/SACRED_TEXT_RULES.md).
   ============================================================ */
(function (root) {
  var STORAGE_KEY = 'iqra_dev_ui_overrides_v1';
  var STYLE_ID = 'iqra-dev-ui-style';
  var PANEL_ID = 'dev-cust-panel';
  var PICK_BANNER_ID = 'dev-cust-pick-banner';

  var SACRED_GUARD_SEL = [
    '.read-ayah-ar', '.read-ayah-tr', '.read-ayah-trn', '.read-ayah',
    '.dalil-hadith-text', '.dalil-body', '.dalil-hadith-card',
    '.adhkar-reader-ar', '.adhkar-reader-tr', '.adhkar-reader-trn', '.adhkar-virtue',
    '.hisn-ar-box', '.src-ar', '.src-hadith', '.sc-ar-bismillah', '.sc-ar-alyaq',
    '.sc-tr-bismillah', '.sc-trn-bismillah', '.sc-tr-alyaq', '.sc-trn-alyaq',
    '.dq-ar', '.dq-tr', '.tasbih-card .ar', '.tasbih-card .tr', '.tasbih-card .trn',
    '#c-ar', '#c-tr', '#c-trn', '.sdb-ar', '.tafsir-text', '.tafsir-hadith',
    '[lang^="ar"]', '[dir="rtl"]', '[data-sacred="true"]'
  ].join(',');

  var PROTECTED_HIDE_SEL = '#nav, .screen, #read-mode, #memorize-mode, #screen-settings, #dev-cust-panel';

  var QUICK_TARGETS = [
    { group: 'Нижнее меню', label: 'Главная', selector: '#nav button[data-tab="dashboard"] .nav-label' },
    { group: 'Нижнее меню', label: 'Коран', selector: '#nav button[data-tab="quran"] .nav-label' },
    { group: 'Нижнее меню', label: 'Путь', selector: '#nav button[data-tab="path"] .nav-label' },
    { group: 'Нижнее меню', label: 'Книги', selector: '#nav button[data-tab="library"] .nav-label' },
    { group: 'Нижнее меню', label: 'Тасбих', selector: '#nav button[data-tab="tasbih"] .nav-label' },
    { group: 'Вкладки тасбиха', label: 'Мои зикры', selector: '.tasbih-mode-tab[data-tasbih-tab="zikr"]' },
    { group: 'Вкладки тасбиха', label: 'Утренние', selector: '.tasbih-mode-tab[data-tasbih-tab="morning"]' },
    { group: 'Вкладки тасбиха', label: 'Вечерние', selector: '.tasbih-mode-tab[data-tasbih-tab="evening"]' },
    { group: 'Вкладки тасбиха', label: 'После намаза', selector: '.tasbih-mode-tab[data-tasbih-tab="after_salah"]' },
    { group: 'Вкладки тасбиха', label: 'Перед сном', selector: '.tasbih-mode-tab[data-tasbih-tab="sleep"]' },
    { group: 'Вкладки тасбиха', label: 'Повседневные', selector: '.tasbih-mode-tab[data-tasbih-tab="hisn_daily"]' },
    { group: 'Заголовки экранов', label: 'Тасбих и азкары', selector: '#screen-tasbih > .header h1' },
    { group: 'Заголовки экранов', label: 'Подзаголовок тасбиха', selector: '#screen-tasbih > .header .header-kicker' },
    { group: 'Заголовки экранов', label: 'Коран', selector: '#screen-quran > .header h1' },
    { group: 'Заголовки экранов', label: 'Библиотека', selector: '#screen-library > .header h1' }
  ];

  var _bp = 'all';
  var _selectedSel = QUICK_TARGETS[0].selector;
  var _pickActive = false;
  var _origTexts = Object.create(null);

  function _store() {
    if (root.IqraPlatform && root.IqraPlatform.safeStorage) return root.IqraPlatform.safeStorage;
    return {
      getItem: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
      setItem: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
      removeItem: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
    };
  }

  function _isDevAllowed() {
    return !!(root.IqraDevAccess && typeof root.IqraDevAccess.isDeveloperMode === 'function' && root.IqraDevAccess.isDeveloperMode());
  }

  function _safeCssIdent(sel) {
    var s = String(sel || '').trim();
    if (!s || s.length > 220 || /[{}<>\\]/.test(s)) return '';
    return s;
  }

  function isSacredElement(el) {
    if (!el || el.nodeType !== 1) return false;
    try {
      if (el.matches && el.matches(SACRED_GUARD_SEL)) return true;
      if (el.closest && el.closest(SACRED_GUARD_SEL)) return true;
    } catch (e) { return true; }
    return false;
  }

  function _emptyData() {
    return { version: 1, rules: { all: {}, mobile: {}, tablet: {}, desktop: {} } };
  }

  function _sanitizeRule(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var out = {};
    if (typeof raw.text === 'string' && raw.text.length <= 140) out.text = raw.text;
    if (['left', 'center', 'right'].indexOf(raw.align) !== -1) out.align = raw.align;
    var sc = Number(raw.scale);
    if (isFinite(sc) && sc >= 0.8 && sc <= 1.35) out.scale = Math.round(sc * 100) / 100;
    if (['compact', 'normal', 'spacious'].indexOf(raw.pad) !== -1) out.pad = raw.pad;
    var sy = Number(raw.shiftY);
    if (isFinite(sy) && sy >= -24 && sy <= 24) out.shiftY = Math.round(sy);
    if (raw.hidden === true) out.hidden = true;
    return Object.keys(out).length ? out : null;
  }

  function loadOverrides() {
    var raw = _store().getItem(STORAGE_KEY);
    if (!raw) return _emptyData();
    try {
      var parsed = JSON.parse(raw);
      var out = _emptyData();
      var src = (parsed && parsed.rules && typeof parsed.rules === 'object') ? parsed.rules : {};
      ['all', 'mobile', 'tablet', 'desktop'].forEach(function (bp) {
        var bucket = src[bp];
        if (!bucket || typeof bucket !== 'object') return;
        Object.keys(bucket).slice(0, 80).forEach(function (sel) {
          var cleanSel = _safeCssIdent(sel);
          var cleanRule = cleanSel ? _sanitizeRule(bucket[sel]) : null;
          if (cleanSel && cleanRule) out.rules[bp][cleanSel] = cleanRule;
        });
      });
      return out;
    } catch (e) {
      return _emptyData();
    }
  }

  function saveOverrides(data) {
    _store().setItem(STORAGE_KEY, JSON.stringify(data));
    applyOverrides(data);
  }

  function _ruleToCssDecls(sel, rule) {
    var decls = [];
    if (rule.align) decls.push('text-align:' + rule.align + ' !important');
    if (rule.scale && rule.scale !== 1) decls.push('font-size:calc(' + rule.scale + ' * 1em) !important');
    if (rule.pad === 'compact') decls.push('padding:6px 10px !important');
    else if (rule.pad === 'spacious') decls.push('padding:14px 18px !important');
    if (typeof rule.shiftY === 'number' && rule.shiftY !== 0) decls.push('transform:translateY(' + rule.shiftY + 'px) !important');
    if (rule.hidden) {
      var safeHide = true;
      try {
        var testEl = typeof document !== 'undefined' ? document.querySelector(sel) : null;
        if (testEl && testEl.matches && testEl.matches(PROTECTED_HIDE_SEL)) safeHide = false;
      } catch (e) {}
      if (safeHide) decls.push('display:none !important');
    }
    return decls.length ? (sel + '{' + decls.join(';') + '}') : '';
  }

  function _bpMedia(bp) {
    if (bp === 'mobile') return '@media (max-width:540px)';
    if (bp === 'tablet') return '@media (min-width:541px) and (max-width:1023px)';
    if (bp === 'desktop') return '@media (min-width:1024px)';
    return '';
  }

  function buildOverrideCss(data) {
    var d = data || loadOverrides();
    var out = [];
    ['all', 'mobile', 'tablet', 'desktop'].forEach(function (bp) {
      var bucket = (d.rules && d.rules[bp]) || {};
      var lines = [];
      Object.keys(bucket).forEach(function (sel) {
        var css = _ruleToCssDecls(sel, bucket[sel]);
        if (css) lines.push(css);
      });
      if (!lines.length) return;
      var mq = _bpMedia(bp);
      out.push(mq ? (mq + '{' + lines.join('') + '}') : lines.join(''));
    });
    return out.join('\n');
  }

  function _activeBpKey() {
    var w = typeof window !== 'undefined' ? (window.innerWidth || 1024) : 1024;
    if (w <= 540) return 'mobile';
    if (w <= 1023) return 'tablet';
    return 'desktop';
  }

  function applyTextOverrides(data) {
    if (typeof document === 'undefined') return;
    var d = data || loadOverrides();
    var merged = Object.assign({}, (d.rules && d.rules.all) || {}, (d.rules && d.rules[_activeBpKey()]) || {});
    Object.keys(_origTexts).forEach(function (sel) {
      if (merged[sel] && typeof merged[sel].text === 'string') return;
      try {
        var el = document.querySelector(sel);
        if (el && !isSacredElement(el)) el.textContent = _origTexts[sel];
      } catch (e) {}
    });
    Object.keys(merged).forEach(function (sel) {
      var rule = merged[sel];
      if (!rule || typeof rule.text !== 'string') return;
      try {
        var el = document.querySelector(sel);
        if (!el || isSacredElement(el)) return;
        if (el.children && el.children.length > 0 && el.querySelector('svg, img')) return;
        if (typeof _origTexts[sel] !== 'string') _origTexts[sel] = el.textContent;
        el.textContent = rule.text;
      } catch (e) {}
    });
  }

  function applyOverrides(data) {
    if (typeof document === 'undefined') return;
    var d = data || loadOverrides();
    var styleEl = document.getElementById(STYLE_ID);
    var cssText = buildOverrideCss(d);
    if (!cssText) {
      if (styleEl) styleEl.remove();
    } else {
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = STYLE_ID;
        (document.head || document.documentElement).appendChild(styleEl);
      }
      styleEl.textContent = cssText;
    }
    applyTextOverrides(d);
  }

  function buildSelectorForElement(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + el.id;
    if (el.dataset && el.dataset.tasbihTab) return '.tasbih-mode-tab[data-tasbih-tab="' + el.dataset.tasbihTab + '"]';
    if (el.dataset && el.dataset.tab) return '#nav button[data-tab="' + el.dataset.tab + '"]';
    var parts = [];
    var cur = el;
    for (var depth = 0; cur && cur.nodeType === 1 && depth < 4; depth++) {
      if (cur.id) { parts.unshift('#' + cur.id); break; }
      var tag = cur.tagName.toLowerCase();
      var cls = (typeof cur.className === 'string' ? cur.className : '')
        .split(/\s+/).filter(function (c) { return c && !/^(active|is-|dev-cust)/.test(c); }).slice(0, 2);
      parts.unshift(cls.length ? (tag + '.' + cls.join('.')) : tag);
      cur = cur.parentElement;
    }
    return _safeCssIdent(parts.join(' > '));
  }

  function _esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function _getRule(sel, bp) {
    var d = loadOverrides();
    return (d.rules && d.rules[bp] && d.rules[bp][sel]) || {};
  }

  function _setPickMode(on) {
    _pickActive = !!on;
    var banner = document.getElementById(PICK_BANNER_ID);
    if (_pickActive) {
      if (!banner) {
        banner = document.createElement('div');
        banner.id = PICK_BANNER_ID;
        banner.className = 'dev-cust-pick-banner';
        banner.innerHTML = '<span>Нажмите на любую кнопку, вкладку или заголовок UI</span><button type="button" class="btn secondary btn-inline" id="dev-cust-pick-cancel">Готово</button>';
        document.body.appendChild(banner);
        banner.querySelector('#dev-cust-pick-cancel').addEventListener('click', function () {
          _setPickMode(false);
          _renderPanel();
        });
      }
      document.addEventListener('click', _onPickClick, true);
    } else {
      if (banner) banner.remove();
      document.removeEventListener('click', _onPickClick, true);
    }
  }

  function _onPickClick(e) {
    if (!_pickActive) return;
    var target = e.target;
    if (!target || target.closest('#' + PANEL_ID) || target.closest('#' + PICK_BANNER_ID)) return;
    e.preventDefault();
    e.stopPropagation();
    if (isSacredElement(target)) {
      if (typeof root.showMarkToast === 'function') root.showMarkToast('Священный текст защищён от редактирования', 2600);
      return;
    }
    var editable = target.closest('button, a, h1, h2, h3, .header-kicker, .dg-label, .mdo-subhead, .atc-kicker, .atc-title') || target;
    if (isSacredElement(editable)) {
      if (typeof root.showMarkToast === 'function') root.showMarkToast('Священный текст защищён от редактирования', 2600);
      return;
    }
    var sel = buildSelectorForElement(editable);
    if (!sel) return;
    _selectedSel = sel;
    _setPickMode(false);
    openDevCustomizer();
  }

  function _renderPanel() {
    var host = document.getElementById(PANEL_ID);
    if (!host) return;
    var data = loadOverrides();
    var rule = (data.rules[_bp] && data.rules[_bp][_selectedSel]) || {};
    var curEl = null;
    try { curEl = document.querySelector(_selectedSel); } catch (e) {}
    var curLabel = (typeof rule.text === 'string') ? rule.text : (curEl ? String(curEl.textContent || '').trim().slice(0, 80) : '');
    var totalCount = ['all', 'mobile', 'tablet', 'desktop'].reduce(function (acc, bp) {
      return acc + Object.keys(data.rules[bp] || {}).length;
    }, 0);

    var optsHtml = QUICK_TARGETS.map(function (qt) {
      return '<option value="' + _esc(qt.selector) + '"' + (qt.selector === _selectedSel ? ' selected' : '') + '>' + _esc(qt.group + ' · ' + qt.label) + '</option>';
    }).join('');
    if (!QUICK_TARGETS.some(function (qt) { return qt.selector === _selectedSel; })) {
      optsHtml = '<option value="' + _esc(_selectedSel) + '" selected>Выбранный: ' + _esc(_selectedSel) + '</option>' + optsHtml;
    }

    host.innerHTML =
      '<div class="dev-cust-head">' +
        '<div>' +
          '<div class="dev-cust-kicker">Режим разработчика · только UI</div>' +
          '<div class="dev-cust-title">Редактор интерфейса</div>' +
        '</div>' +
        '<button type="button" class="icon-btn ghost" id="dev-cust-close" aria-label="Закрыть редактор"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
      '<div class="dev-cust-guard">Священные тексты (Коран, хадисы, азкары, дуа, далили) заблокированы от редактирования.</div>' +
      '<div class="dev-cust-bps" role="tablist" aria-label="Экран">' +
        [['all', 'Все'], ['mobile', 'Мобильный'], ['tablet', 'Планшет'], ['desktop', 'Десктоп']].map(function (p) {
          return '<button type="button" class="dev-cust-bp' + (_bp === p[0] ? ' active' : '') + '" data-dc-bp="' + p[0] + '">' + p[1] + '</button>';
        }).join('') +
      '</div>' +
      '<div class="dev-cust-row">' +
        '<label for="dev-cust-sel">Элемент интерфейса</label>' +
        '<div class="dev-cust-pick-row">' +
          '<select id="dev-cust-sel">' + optsHtml + '</select>' +
          '<button type="button" class="btn secondary btn-inline" id="dev-cust-pick">Выбрать</button>' +
        '</div>' +
      '</div>' +
      '<div class="dev-cust-row">' +
        '<label for="dev-cust-text">Текст / название</label>' +
        '<input type="text" id="dev-cust-text" maxlength="140" value="' + _esc(curLabel) + '" placeholder="Новое название">' +
      '</div>' +
      '<div class="dev-cust-grid">' +
        '<div class="dev-cust-row">' +
          '<label for="dev-cust-align">Выравнивание</label>' +
          '<select id="dev-cust-align">' +
            '<option value="">По умолчанию</option>' +
            '<option value="left"' + (rule.align === 'left' ? ' selected' : '') + '>Слева</option>' +
            '<option value="center"' + (rule.align === 'center' ? ' selected' : '') + '>По центру</option>' +
            '<option value="right"' + (rule.align === 'right' ? ' selected' : '') + '>Справа</option>' +
          '</select>' +
        '</div>' +
        '<div class="dev-cust-row">' +
          '<label for="dev-cust-pad">Отступы</label>' +
          '<select id="dev-cust-pad">' +
            '<option value="">По умолчанию</option>' +
            '<option value="compact"' + (rule.pad === 'compact' ? ' selected' : '') + '>Компактные</option>' +
            '<option value="normal"' + (rule.pad === 'normal' ? ' selected' : '') + '>Обычные</option>' +
            '<option value="spacious"' + (rule.pad === 'spacious' ? ' selected' : '') + '>Свободные</option>' +
          '</select>' +
        '</div>' +
      '</div>' +
      '<div class="dev-cust-grid">' +
        '<div class="dev-cust-row">' +
          '<label for="dev-cust-scale">Масштаб шрифта: <strong id="dev-cust-scale-v">' + _esc(rule.scale || 1) + '×</strong></label>' +
          '<input type="range" id="dev-cust-scale" min="0.85" max="1.25" step="0.05" value="' + _esc(rule.scale || 1) + '">' +
        '</div>' +
        '<div class="dev-cust-row">' +
          '<label for="dev-cust-shift">Смещение Y: <strong id="dev-cust-shift-v">' + _esc(rule.shiftY || 0) + 'px</strong></label>' +
          '<input type="range" id="dev-cust-shift" min="-16" max="16" step="2" value="' + _esc(rule.shiftY || 0) + '">' +
        '</div>' +
      '</div>' +
      '<label class="dev-cust-check"><input type="checkbox" id="dev-cust-hide"' + (rule.hidden ? ' checked' : '') + '> <span>Скрыть этот элемент на выбранном экране</span></label>' +
      '<div class="dev-cust-actions">' +
        '<button type="button" class="btn" id="dev-cust-apply">Применить</button>' +
        '<button type="button" class="btn secondary" id="dev-cust-reset-one">Сброс элемента</button>' +
      '</div>' +
      '<div class="dev-cust-foot">' +
        '<span class="dev-cust-count">Правок: ' + totalCount + '</span>' +
        '<div class="dev-cust-foot-btns">' +
          '<button type="button" class="dev-cust-link" id="dev-cust-export">Экспорт</button>' +
          '<button type="button" class="dev-cust-link" id="dev-cust-reset-all">Сбросить всё</button>' +
        '</div>' +
      '</div>';

    host.querySelector('#dev-cust-close').addEventListener('click', closeDevCustomizer);
    host.querySelectorAll('[data-dc-bp]').forEach(function (b) {
      b.addEventListener('click', function () { _bp = b.dataset.dcBp; _renderPanel(); });
    });
    host.querySelector('#dev-cust-sel').addEventListener('change', function (e) {
      _selectedSel = e.target.value;
      _renderPanel();
    });
    host.querySelector('#dev-cust-pick').addEventListener('click', function () {
      closeDevCustomizer();
      _setPickMode(true);
    });
    var scaleInp = host.querySelector('#dev-cust-scale');
    scaleInp.addEventListener('input', function () { host.querySelector('#dev-cust-scale-v').textContent = scaleInp.value + '×'; });
    var shiftInp = host.querySelector('#dev-cust-shift');
    shiftInp.addEventListener('input', function () { host.querySelector('#dev-cust-shift-v').textContent = shiftInp.value + 'px'; });

    host.querySelector('#dev-cust-apply').addEventListener('click', function () {
      var sel = _safeCssIdent(_selectedSel);
      if (!sel) return;
      var targetEl = null;
      try { targetEl = document.querySelector(sel); } catch (e) {}
      if (targetEl && isSacredElement(targetEl)) {
        if (typeof root.showMarkToast === 'function') root.showMarkToast('Священный текст защищён', 2400);
        return;
      }
      var d = loadOverrides();
      var txt = String(host.querySelector('#dev-cust-text').value || '').trim();
      var origVal = targetEl ? String(targetEl.textContent || '').trim() : '';
      var candidate = {
        align: host.querySelector('#dev-cust-align').value || undefined,
        pad: host.querySelector('#dev-cust-pad').value || undefined,
        scale: parseFloat(scaleInp.value) !== 1 ? parseFloat(scaleInp.value) : undefined,
        shiftY: parseInt(shiftInp.value, 10) !== 0 ? parseInt(shiftInp.value, 10) : undefined,
        hidden: host.querySelector('#dev-cust-hide').checked || undefined
      };
      if (txt && (txt !== origVal || (d.rules[_bp][sel] && typeof d.rules[_bp][sel].text === 'string'))) {
        candidate.text = txt;
      }
      var clean = _sanitizeRule(candidate);
      if (clean) d.rules[_bp][sel] = clean;
      else delete d.rules[_bp][sel];
      saveOverrides(d);
      if (typeof root.showMarkToast === 'function') root.showMarkToast('Изменение UI сохранено');
      _renderPanel();
    });

    host.querySelector('#dev-cust-reset-one').addEventListener('click', function () {
      var d = loadOverrides();
      delete d.rules[_bp][_selectedSel];
      saveOverrides(d);
      if (typeof root.showMarkToast === 'function') root.showMarkToast('Элемент сброшен');
      _renderPanel();
    });

    host.querySelector('#dev-cust-reset-all').addEventListener('click', function () {
      _store().removeItem(STORAGE_KEY);
      applyOverrides(_emptyData());
      if (typeof root.showMarkToast === 'function') root.showMarkToast('Все правки UI сброшены');
      _renderPanel();
    });

    host.querySelector('#dev-cust-export').addEventListener('click', function () {
      var json = JSON.stringify(loadOverrides(), null, 2);
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(json).then(function () {
          if (typeof root.showMarkToast === 'function') root.showMarkToast('JSON правок скопирован');
        }).catch(function () {});
      }
    });
  }

  function openDevCustomizer() {
    if (!_isDevAllowed()) {
      if (typeof root.showMarkToast === 'function') root.showMarkToast('Доступно только в режиме разработчика', 2600);
      return false;
    }
    var panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = document.createElement('aside');
      panel.id = PANEL_ID;
      panel.className = 'dev-cust-panel';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', 'Редактор интерфейса');
      document.body.appendChild(panel);
    }
    panel.hidden = false;
    _renderPanel();
    return true;
  }

  function closeDevCustomizer() {
    var panel = document.getElementById(PANEL_ID);
    if (panel) panel.hidden = true;
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    SACRED_GUARD_SEL: SACRED_GUARD_SEL,
    QUICK_TARGETS: QUICK_TARGETS,
    isSacredElement: isSacredElement,
    loadOverrides: loadOverrides,
    saveOverrides: saveOverrides,
    buildOverrideCss: buildOverrideCss,
    applyOverrides: applyOverrides,
    openDevCustomizer: openDevCustomizer,
    closeDevCustomizer: closeDevCustomizer
  };

  root.IqraDevCustomizer = api;
  root.openDevCustomizer = openDevCustomizer;
  root.closeDevCustomizer = closeDevCustomizer;

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', function () { applyTextOverrides(); });
    applyOverrides();
  }
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
