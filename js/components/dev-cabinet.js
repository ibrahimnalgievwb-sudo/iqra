"use strict";

(function (root) {
  var _tab = 'overview';
  var _busy = false;
  var _msg = '';
  var _msgKind = '';
  var _tokens = [];
  var _tokensLoaded = false;
  var _revealed = Object.create(null);
  var _confirmDeleteHash = '';
  var _inspectHash = '';
  var _inspectDevices = [];
  var _inspectVisits = [];
  var _showMintForm = false;
  var _myDevices = [];
  var _filter = 'all';
  var _search = '';
  var _loading = false;

  var TABS = [
    { id: 'overview', label: 'Обзор' },
    { id: 'tokens', label: 'Токены' },
    { id: 'devices', label: 'Устройства' },
    { id: 'system', label: 'Система' }
  ];

  var _esc = function (s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
  var _client = function () { return root && root.IqraDevTokenClient || null; };
  var _auth = function () { var c = _client(); return (c && c.getAuthSummary && c.getAuthSummary()) || (root && root.__iqraAuthSummary) || { signedIn: false, isAdmin: false, email: '', displayName: '', initials: 'Г' }; };
  var _st = function () { return (root && root.IqraDevAccess && root.IqraDevAccess.getAccessStatus) ? root.IqraDevAccess.getAccessStatus() : { active: false, proAccess: false, devAccess: false, hasStoredRef: false, deviceCount: 0, maxDevices: 10, deviceId: '', platform: 'Desktop' }; };
  var _ver = function () { return (root && root.IQRA_VERSION && root.IQRA_BUILD_HASH) ? (root.IQRA_VERSION + ' (' + root.IQRA_BUILD_HASH + ')') : ((root && root.IQRA_VERSION) || 'iqra'); };
  var _fmtDate = function (ms) { if (!ms) return '—'; try { return new Date(ms).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return '—'; } };
  function _maskCode(code) {
    var s = String(code || '');
    return s.length >= 4 ? ('•••• •••• •••• ' + s.slice(-4)) : '•••• ••••';
  }
  function _ico(n) { return '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function _btn(act, lbl, cls, dis, ico) {
    return '<button type="button" class="btn' + (cls ? ' ' + cls : '') + '" data-click=\'' + act + '\'' + (dis ? ' disabled' : '') + '>' + (ico ? _ico(ico) + '<span>' + lbl + '</span>' : lbl) + '</button>';
  }
  function _icoBtn(act, lbl, n) {
    return '<button type="button" class="btn secondary btn-inline dc-icon-btn" data-click=\'' + act + '\' aria-label="' + lbl + '">' + _ico(n) + '</button>';
  }
  function _badge(txt, cls) { return '<span class="diag-badge' + (cls ? ' ' + cls : '') + '">' + txt + '</span>'; }
  function _row(title, sub, right) {
    return '<div class="ip-row"><div class="ip-row-copy"><div class="ip-row-title">' + title + '</div>' + (sub ? '<div class="ip-row-sub">' + sub + '</div>' : '') + '</div>' + (right || '') + '</div>';
  }
  function _devList(arr, emptyTxt, actFn) {
    if (!arr.length) return '<div class="ip-empty-hint">' + emptyTxt + '</div>';
    var myId = _st().deviceId;
    return '<div class="ip-list">' + arr.map(function (d) {
      return _row(_esc(d.label) + (d.deviceId === myId ? ' <span class="dt-me-tag">Это устройство</span>' : ''),
        _esc(d.platform) + ' · ' + _esc(_fmtDate(d.lastSeenMs)),
        _btn(JSON.stringify(actFn(d.deviceId)), 'Отозвать', 'secondary btn-inline'));
    }).join('') + '</div>';
  }
  function _card(title, body, sub, right) {
    var h = right ? '<div class="ip-card-head"><div class="ip-card-title">' + title + '</div>' + right + '</div>' : '<div class="ip-card-title">' + title + '</div>';
    return '<div class="ip-card">' + h + (sub ? '<div class="ip-card-sub">' + sub + '</div>' : '') + body + '</div>';
  }
  function _metrics(arr) {
    var c = arr.length === 4 ? 4 : (arr.length === 2 ? 2 : 3);
    return '<div class="ip-metric-strip is-cols-' + c + '">' + arr.map(function (m) {
      return '<div class="ip-metric"><span class="ip-metric-val">' + _esc(String(m[0])) + '</span><span class="ip-metric-lbl">' + _esc(String(m[1])) + '</span></div>';
    }).join('') + '</div>';
  }
  function _setMsg(txt, kind) { _msg = txt || ''; _msgKind = kind || ''; }
  function _renderStatus() {
    if (!_msg) return '';
    return '<div class="ip-status' + (_msgKind === 'error' ? ' is-error' : (_msgKind === 'ok' ? ' is-ok' : '')) + '" role="status">' + _esc(_msg) + '</div>';
  }

  function _errCount() {
    return (root && Array.isArray(root.__iqraDiagErrors)) ? root.__iqraDiagErrors.length : 0;
  }

  function _uiOverridesCount() {
    try {
      var st = (root && root.IqraPlatform && root.IqraPlatform.safeStorage) ? root.IqraPlatform.safeStorage : localStorage;
      var raw = st && st.getItem('iqra_dev_ui_overrides_v1');
      if (!raw) return 0;
      var p = JSON.parse(raw), r = (p && p.rules) || {};
      return ['all', 'mobile', 'tablet', 'desktop'].reduce(function (n, k) { return n + Object.keys(r[k] || {}).length; }, 0);
    } catch (e) { return 0; }
  }

  function _renderOverview() {
    var st = _st(), totalTok = _tokens.length, activeTok = _tokens.filter(function (t) { return t.active; }).length;
    var usedSlots = _tokens.reduce(function (n, t) { return n + (t.deviceCount || 0); }, 0);
    var errs = _errCount();

    var tiles = [
      ['openIqraPlusModal', 'Кабинет «Икра+»', 'Премиум-доступ: облако, Хифз+, Када, Академия, дневник, джузы', 'star', 'Открыть'],
      ['setDevCabinetTab","tokens', 'Токены доступа', _tokensLoaded ? (activeTok + ' актив. из ' + totalTok + ' · контроль визитов') : '10 безлимитных пропусков Икра+', 'key', 'Управлять'],
      ['openDevCustomizer', 'Редактор интерфейса', 'Правки кнопок, вкладок и отступов (защита священных текстов)', 'edit', 'Открыть'],
      ['openTestingInspector', 'Инспектор ошибок', errs ? ('Перехвачено ошибок: ' + errs + ' · экспорт на телефон') : '0 ошибок · проба таджвида и отчёты', 'alert', 'Открыть'],
      ['openUiKit', 'Дизайн-система', 'UI Kit, токены тем и проверка компонентов', 'library', 'Открыть'],
      ['runPwaDiagnostics', 'Геометрия и PWA', 'Проверка safe-area, DPR, темы и Service Worker', 'check', 'Проверить']
    ].map(function (t) {
      var act = t[0].indexOf('","') !== -1 ? '[["' + t[0] + '"]]' : '[["closeModal"],["' + t[0] + '"]]';
      return '<div class="dc-tool-card"><div class="dc-tool-head"><div class="dc-tool-ico" aria-hidden="true"><svg class="ico ico-sm"><use href="#i-' + t[3] + '"/></svg></div>' +
        '<div class="dc-tool-copy"><div class="dc-tool-title">' + t[1] + '</div><div class="dc-tool-sub">' + _esc(t[2]) + '</div></div></div>' +
        _btn(act, t[4], 'secondary btn-inline') + '</div>';
    }).join('');

    return _metrics([
      [_tokensLoaded ? (activeTok + '/' + totalTok) : '—', 'Токены'],
      [_tokensLoaded ? usedSlots : (st.deviceCount || 0), 'Устройств'],
      [errs, 'Ошибок'],
      [st.hasStoredRef ? 'Запомнено' : 'Не прив.', 'Это устройство']
    ]) + '<div class="dc-tools-grid">' + tiles + '</div>';
  }

  function _renderInspectPanel(t) {
    if (!t) return '';
    var evNames = { activation: 'Активация', visit: 'Визит', rebind: 'Повторный вход' };
    var devHtml = _devList(_inspectDevices, 'Нет привязанных устройств.', function (id) { return [['devCabinetRevokeDevice', t.tokenHash, id]]; });
    var visitHtml = _inspectVisits.length
      ? '<div class="ip-list">' + _inspectVisits.map(function (v) {
          return _row(_esc(evNames[v.event] || 'Визит') + ' · ' + _esc(v.platform), _esc(v.label) + ' · ' + _esc(_fmtDate(v.createdMs)),
            _btn(JSON.stringify([['devCabinetDeleteVisit', t.tokenHash, v.visitId]]), 'Удалить', 'secondary btn-inline'));
        }).join('') + '</div>'
      : '<div class="ip-empty-hint">Записей посещений пока нет.</div>';
    return '<div class="dc-inline-inspect"><div class="dc-sub-head"><span class="dc-sub-label">Устройства (' + _inspectDevices.length + ' / ' + t.maxDevices + ')</span>' +
      _btn('[["devCabinetCloseInspect"]]', 'Скрыть', 'secondary btn-inline') + '</div>' + devHtml +
      '<div class="dc-sub-head"><span class="dc-sub-label">Визиты (' + _inspectVisits.length + ')</span>' +
      (_inspectVisits.length ? _btn(JSON.stringify([['devCabinetClearVisits', t.tokenHash]]), 'Очистить', 'secondary btn-inline') : '') + '</div>' + visitHtml + '</div>';
  }

  function _filteredTokens() {
    var q = String(_search || '').trim().toLowerCase();
    return _tokens.filter(function (t) {
      if (_filter === 'active' && !t.active) return false;
      if (_filter === 'paused' && t.active) return false;
      if (_filter === 'pro' && t.scope !== 'pro') return false;
      if (_filter === 'dev_pro' && t.scope !== 'dev_pro') return false;
      if (!q) return true;
      return String(t.label || '').toLowerCase().indexOf(q) !== -1 ||
        String(t.notes || '').toLowerCase().indexOf(q) !== -1 ||
        String(t.codeFormatted || '').toLowerCase().indexOf(q) !== -1;
    });
  }

  function _renderTokenListHtml() {
    if (!_tokens.length && _tokensLoaded) {
      return _card('Хранилище токенов пусто',
        '<div class="ip-actions-row">' + _btn('[["devCabinetSeedTen"]]', 'Сгенерировать 10 безлимитных токенов', '', _busy, 'key') + '</div>',
        'CSPRNG 24 символа · приватный раздел Firestore владельца.');
    }
    var list = _filteredTokens();
    if (!list.length) return '<div class="ip-card"><div class="ip-empty-hint">По выбранному фильтру токенов нет.</div></div>';
    return '<div class="dc-token-list">' + list.map(function (t) {
      var isRev = !!_revealed[t.tokenHash], isDel = _confirmDeleteHash === t.tokenHash, isInsp = _inspectHash === t.tokenHash;
      var used = t.deviceCount || 0, max = Math.max(1, t.maxDevices || 10);
      var pct = Math.min(100, Math.round((used / max) * 100));
      var slotCls = used >= max ? ' is-full' : (used >= max - 1 ? ' is-warn' : '');
      var scopeLbl = t.scope === 'dev_pro' ? 'Dev + Икра+' : 'Икра+ ∞';
      return '<div class="dc-token-card' + (t.active ? '' : ' is-paused') + (isInsp ? ' is-inspected' : '') + '">' +
        '<div class="dc-token-top">' +
          '<div class="dc-token-title-wrap"><div class="dc-token-label">' + _esc(t.label) + '</div>' +
            (t.notes ? '<div class="ip-row-sub">' + _esc(t.notes) + '</div>' : '') + '</div>' +
          '<div class="dc-badge-row"><span class="ip-tier-tag' + (t.scope === 'dev_pro' ? ' is-active' : '') + '">' + scopeLbl + '</span>' + _badge(t.active ? 'Активен' : 'Пауза', t.active ? 'is-pass' : 'is-warn') + '</div>' +
        '</div>' +
        '<div class="dc-code-bar"><code class="dc-code-val">' + _esc(isRev ? t.codeFormatted : _maskCode(t.codeFormatted)) + '</code>' +
          _icoBtn(JSON.stringify([['devCabinetToggleReveal', t.tokenHash]]), isRev ? 'Скрыть токен' : 'Показать токен', 'eye') +
          _icoBtn(JSON.stringify([['devCabinetCopyToken', t.tokenHash]]), 'Скопировать токен', 'copy') +
          _icoBtn(JSON.stringify([['devCabinetShareToken', t.tokenHash]]), 'Поделиться токеном', 'share') +
        '</div>' +
        '<div class="dc-slot-meta"><span>Устройств: ' + used + ' / ' + max + '</span><span>Создан: ' + _esc(_fmtDate(t.createdMs)) + '</span></div>' +
        '<progress class="dt-slot-track' + slotCls + '" value="' + pct + '" max="100"></progress>' +
        '<div class="ip-actions-row">' +
          _btn(JSON.stringify([[isInsp ? 'devCabinetCloseInspect' : 'devCabinetInspectToken', t.tokenHash]]), isInsp ? 'Скрыть визиты' : 'Визиты и устройства', 'secondary btn-inline') +
          _btn(JSON.stringify([['devCabinetBindThisDevice', t.tokenHash]]), 'На это устройство', 'secondary btn-inline', _busy) +
          _btn(JSON.stringify([['devCabinetToggleActive', t.tokenHash, !t.active]]), t.active ? 'Пауза' : 'Включить', 'secondary btn-inline', _busy) +
          (isDel ? _btn(JSON.stringify([['devCabinetDeleteConfirm', t.tokenHash]]), 'Удалить навсегда', 'dc-btn-danger btn-inline', _busy) + _btn('[["devCabinetDeleteCancel"]]', 'Отмена', 'secondary btn-inline')
            : _btn(JSON.stringify([['devCabinetDeleteAsk', t.tokenHash]]), 'Удалить', 'secondary btn-inline', _busy)) +
        '</div>' + (isInsp ? _renderInspectPanel(t) : '') + '</div>';
    }).join('') + '</div>';
  }

  function _renderTokens() {
    var activeCnt = _tokens.filter(function (t) { return t.active; }).length;
    var usedTotal = _tokens.reduce(function (n, t) { return n + (t.deviceCount || 0); }, 0);
    var headActions = '<div class="ip-actions-row">' +
      _btn('[["devCabinetToggleMintForm"]]', _showMintForm ? 'Скрыть форму' : '+ Добавить токен', '', _busy) +
      (_tokens.length < 10 ? _btn('[["devCabinetSeedTen"]]', 'Создать 10 безлимитных', 'secondary', _busy, 'key') : '') +
      _btn('[["devCabinetRefreshTokens"]]', 'Обновить', 'secondary', _busy) +
    '</div>';

    var mintForm = _showMintForm
      ? _card('Новый токен доступа',
          '<div class="ip-field"><label for="dc-mint-label">Название</label><input id="dc-mint-label" class="ip-input" type="text" maxlength="80" placeholder="Икра+ VIP / клиент"></div>' +
          '<div class="dc-form-grid">' +
            '<div class="ip-field"><label for="dc-mint-scope">Тип доступа</label><select id="dc-mint-scope" class="ip-select"><option value="pro">Икра+ (Безлимит)</option><option value="dev_pro">Разработчик + Икра+</option></select></div>' +
            '<div class="ip-field"><label for="dc-mint-count">Количество</label><select id="dc-mint-count" class="ip-select"><option value="1">1 токен</option><option value="5">5 токенов</option><option value="10">10 токенов</option></select></div>' +
          '</div>' +
          '<div class="ip-field"><label for="dc-mint-notes">Заметка (необязательно)</label><input id="dc-mint-notes" class="ip-input" type="text" maxlength="240" placeholder="Кому выдан"></div>' +
          _btn('[["devCabinetMintSubmit"]]', 'Создать и сохранить', '', _busy, 'key'))
      : '';

    var filters = _tokens.length
      ? '<div class="dc-filter-bar"><input id="dc-token-search" class="ip-input" type="search" value="' + _esc(_search) + '" placeholder="Поиск по названию, заметке или коду…">' +
        '<div class="dc-filter-chips">' + [['all', 'Все'], ['active', 'Активные'], ['paused', 'Пауза'], ['pro', 'Икра+'], ['dev_pro', 'Разраб.']].map(function (f) {
          return '<button type="button" class="ip-tab' + (_filter === f[0] ? ' active' : '') + '" data-click=\'' + JSON.stringify([['devCabinetFilterTokens', f[0]]]) + '\'>' + f[1] + '</button>';
        }).join('') + '</div></div>'
      : '';

    return _metrics([[_tokens.length, 'Всего'], [activeCnt, 'Активных'], [usedTotal, 'Слотов занято'], [10, 'Слотов / токен']]) +
      headActions + mintForm + filters + '<div id="dc-token-list-wrap">' + _renderTokenListHtml() + '</div>';
  }

  function _renderDevices() {
    var st = _st();
    var shortId = st.deviceId ? (st.deviceId.slice(0, 8) + '…' + st.deviceId.slice(-4)) : '—';
    var myCard = _card('Это устройство',
      _metrics([
        [st.hasStoredRef ? 'Запомнено' : 'Не запомнено', 'Привязка'],
        [st.platform || 'Desktop', 'Платформа'],
        [st.deviceCount + ' / ' + st.maxDevices, 'Слоты токена']
      ]) +
      '<div class="ip-card-sub">ID установки: <code>' + _esc(shortId) + '</code>. После однократного ввода токена устройство запоминается локально (включая резервное зеркало IndexedDB) и подтверждается в фоне.</div>' +
      '<div class="ip-actions-row">' +
        _btn('[["devCabinetVerifyNow"]]', 'Проверить сессию', '', _busy) +
        (st.active ? _btn('[["deactivateDevDevice"]]', 'Отвязать это устройство', 'secondary') : _btn('[["closeModal"],["openDevAccessModal"]]', 'Привязать токен', 'secondary')) +
      '</div>');

    return myCard + _card('Все устройства активного токена', _devList(_myDevices, 'Нет активной привязки или устройств.', function (id) { return [['revokeDevDeviceSlot', id]]; }));
  }

  function _renderSystem() {
    var acc = root && root.IqraAccess;
    var core = acc ? acc.CORE_FREE_ALWAYS.join(', ') : 'quran, tajweed, audio, tasbih, dua, hadith, night, path, themes';
    var paid = acc ? acc.PAID_FEATURES.join(', ') : 'pro_*';
    return _card('Инструменты редактирования и диагностики',
      _metrics([[_ver(), 'Сборка'], [_uiOverridesCount(), 'Правок UI'], [_errCount(), 'Ошибок']]) +
      '<div class="ip-actions-row">' +
        _btn('[["closeModal"],["openDevCustomizer"]]', 'Редактор интерфейса', '', false, 'edit') +
        _btn('[["closeModal"],["openTestingInspector"]]', 'Инспектор ошибок', 'secondary', false, 'alert') +
        _btn('[["closeModal"],["openUiKit"]]', 'UI Kit', 'secondary', false, 'library') +
        _btn('[["openSourcesTransparencyModal"]]', 'Паспорт источников', 'secondary', false, 'shield') +
      '</div>', 'Все правки интерфейса изолированы от священных текстов Корана, хадисов и дуа.') +
      _card('Политика доступа и флаги', '<div class="ip-list">' + [
        ['Бесплатное ядро (навсегда)', _esc(core), 'FREE', 'is-pass'],
        ['Модули «Икра+»', _esc(paid), 'PRO', 'is-warn'],
        ['Время намаза и Кибла', 'DRAFT_FLAGS.prayerTimes = false · qibla = false', 'OFF', '']
      ].map(function (r) { return _row(r[0], r[1], _badge(r[2], r[3])); }).join('') + '</div>') +
      _card('План реализации «Икра» и «Икра+»', '<div class="ip-list">' + [
        ['Ядро Икра (v499–v543)', '114 сур, офлайн-таджвид (CSS.highlights), 604 стр. мусхаф, тафсиры, хадисы, дуа, тасбих, 4 темы, авто-возврат к аяту', 'Готово', 'is-pass'],
        ['Икра+ база (v540–v545)', 'Облако Firestore, Хифз+ (SM-2 и экзамен), Посты/Када, Академия (28 букв), Дневник с PIN, Офлайн-джузы', 'Готово', 'is-pass'],
        ['Управление и защита (v546–v548)', 'Однократный вход, кабинет с поиском/фильтрами, 8 закрытых функций Икра+, отмена удаления, полноэкранные кабинеты (v552)', 'Готово', 'is-pass'],
        ['Следующий этап (по решению владельца)', 'Платёжный шлюз, авто-бэкапы облака по расписанию, фикх-аудит времени намаза и киблы', 'В плане', 'is-warn']
      ].map(function (r) { return _row(r[0], r[1], _badge(r[2], r[3])); }).join('') + '</div>');
  }

  function _renderHtml() {
    var a = _auth(), st = _st();
    var tabsHtml = TABS.map(function (t) {
      return '<button type="button" role="tab" aria-selected="' + (_tab === t.id ? 'true' : 'false') + '" class="ip-tab' + (_tab === t.id ? ' active' : '') + '" data-click=\'' + JSON.stringify([['setDevCabinetTab', t.id]]) + '\'>' + t.label + '</button>';
    }).join('');

    var body = '';
    if (_loading && !a.signedIn && !st.devAccess) {
      body = '<div class="ip-card"><div class="dc-loading-hint">Подключение кабинета разработчика…</div></div>';
    } else if (!a.isAdmin && !st.devAccess) {
      body = _card('Требуется вход владельца',
        '<div class="ip-actions-row">' + _btn('[["closeModal"],["openDevAccessModal"]]', 'Войти через Google', '', false, 'user') + '</div>',
        'Кабинет разработчика и хранилище токенов доступны подтверждённому аккаунту владельца или по dev-токену.');
    } else {
      var content = (_tab === 'tokens' && !a.isAdmin)
        ? _card('Требуется вход владельца', '<div class="ip-actions-row">' + _btn('[["closeModal"],["openDevAccessModal"]]', 'Войти через Google', '', false, 'user') + '</div>', 'Хранилище токенов доступно только подтверждённому аккаунту владельца.')
        : (_tab === 'tokens' ? _renderTokens() : (_tab === 'devices' ? _renderDevices() : (_tab === 'system' ? _renderSystem() : _renderOverview())));
      var roleLbl = a.isAdmin ? 'Администратор' : 'Разработчик';
      body = '<div class="ip-profile-bar"><div class="ip-profile-left"><div class="auth-avatar" aria-hidden="true">' + _esc(a.initials || 'Р') + '</div>' +
        '<div class="ip-profile-meta"><div class="ip-profile-top"><span class="ip-profile-name">' + _esc(a.displayName || (a.isAdmin ? 'Владелец проекта' : 'Режим разработчика')) + '</span>' +
        '<span class="ip-tier-tag is-active">' + roleLbl + '</span></div>' +
        '<div class="ip-profile-sub">' + _esc((a.email ? (a.email + ' · ') : '') + _ver()) + '</div></div></div>' +
        '<div class="ip-profile-cta">' + _btn('[["closeModal"],["openIqraPlusModal"]]', 'Икра+', 'secondary btn-inline') + '</div></div>' +
        '<div class="ip-tabs" role="tablist" aria-label="Разделы кабинета разработчика">' + tabsHtml + '</div>' +
        _renderStatus() +
        '<div id="dc-tab-panel">' + content + '</div>';
    }

    return '<div class="modal-head"><div><div class="modal-kicker">Панель управления · Владелец</div><h2 class="modal-title" id="dev-cabinet-title">Кабинет разработчика</h2></div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
      '<div class="modal-body-pad ip-body dc-body">' + body + '</div>';
  }

  function _bindSearch() {
    var el = typeof document !== 'undefined' ? document.getElementById('dc-token-search') : null;
    if (!el || el._dcBound) return;
    el._dcBound = true;
    el.addEventListener('input', function () {
      _search = el.value || '';
      var w = document.getElementById('dc-token-list-wrap');
      if (w) w.innerHTML = _renderTokenListHtml();
    });
  }

  function _rerender(onlyIfOpen) {
    var bg = typeof document !== 'undefined' ? document.getElementById('modal-bg') : null;
    var modal = typeof document !== 'undefined' ? document.getElementById('modal-content') : null;
    if (bg && bg.classList.contains('active') && modal && modal.querySelector('#dev-cabinet-title')) { modal.innerHTML = _renderHtml(); _bindSearch(); return; }
    if (!onlyIfOpen && typeof showModal === 'function') { showModal(_renderHtml(), { className: 'iqra-plus-modal dev-cabinet-modal', labelId: 'dev-cabinet-title' }); _bindSearch(); }
  }

  async function _loadVaultData() {
    var c = _client();
    if (!c || !_auth().isAdmin) return;
    try {
      var list = await c.listVaultTokens();
      _tokens = Array.isArray(list) ? list : [];
      _tokensLoaded = true;
      if (_tab === 'devices') _myDevices = await c.listBoundDevices().catch(function () { return []; });
    } catch (e) {
      _setMsg('Не удалось загрузить хранилище токенов. Проверьте сеть и права правил Firestore.', 'error');
    }
    _rerender(true);
  }

  async function openDevCabinet(initialTab) {
    if (initialTab && TABS.some(function (t) { return t.id === initialTab; })) _tab = initialTab;
    _setMsg('', ''); _confirmDeleteHash = ''; _loading = true;
    _rerender();
    if (root && typeof root._ensureDevTokenClient === 'function') await root._ensureDevTokenClient().catch(function () {});
    var c = _client();
    if (c && c.getSdkContext) await c.getSdkContext().catch(function () {});
    _loading = false;
    _rerender(true);
    if (_auth().isAdmin) await _loadVaultData();
  }

  function setDevCabinetTab(tabId) {
    if (!TABS.some(function (t) { return t.id === tabId; })) return;
    _tab = tabId; _setMsg('', ''); _confirmDeleteHash = '';
    _rerender();
    if ((tabId === 'tokens' || tabId === 'devices') && _auth().isAdmin) _loadVaultData();
  }

  async function _runOp(fn, okText, errText) {
    if (_busy) return;
    _busy = true; _rerender(true);
    try {
      var res = await fn();
      _setMsg(typeof okText === 'function' ? okText(res) : okText, 'ok');
    } catch (e) {
      _setMsg(errText || 'Операция не выполнена.', 'error');
    } finally {
      _busy = false;
    }
    _rerender(true);
  }

  function devCabinetRefreshTokens() { return _runOp(_loadVaultData, 'Список токенов обновлён.', 'Ошибка обновления.'); }

  function devCabinetSeedTen() {
    var need = Math.max(1, 10 - _tokens.length);
    return _runOp(async function () {
      await _client().mintVaultTokens({ count: need, scope: 'pro', labelPrefix: 'Икра+ Безлимит', startIndex: _tokens.length + 1 });
      await _loadVaultData();
      return need;
    }, function (n) { return 'Создано ' + n + ' безлимитных токенов доступа и сохранено в вашем хранилище.'; }, 'Не удалось создать токены. Проверьте правила Firestore.');
  }

  function devCabinetToggleMintForm() { _showMintForm = !_showMintForm; _rerender(true); }

  function devCabinetMintSubmit() {
    var g = function (id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
    var label = g('dc-mint-label') || 'Икра+ Безлимит';
    var scope = g('dc-mint-scope') === 'dev_pro' ? 'dev_pro' : 'pro';
    var count = parseInt(g('dc-mint-count') || '1', 10) || 1;
    var notes = g('dc-mint-notes');
    return _runOp(async function () {
      await _client().mintVaultTokens({ count: count, scope: scope, labelPrefix: label, notes: notes, startIndex: _tokens.length + 1 });
      _showMintForm = false;
      await _loadVaultData();
      return count;
    }, function (n) { return 'Добавлено токенов: ' + n + '.'; }, 'Не удалось создать токен.');
  }

  function devCabinetToggleReveal(hash) { _revealed[hash] = !_revealed[hash]; _rerender(true); }

  function _findToken(hash) { return _tokens.find(function (t) { return t.tokenHash === hash; }); }

  function devCabinetCopyToken(hash) {
    var t = _findToken(hash);
    if (!t || !t.codeFormatted) return;
    if (root.IqraPlatform && root.IqraPlatform.safeClipboardWrite) {
      root.IqraPlatform.safeClipboardWrite(t.codeFormatted).then(function (r) {
        if (typeof showMarkToast === 'function') showMarkToast(r && r.ok ? 'Токен скопирован' : 'Ошибка копирования');
      });
    } else if (typeof copyToClipboard === 'function') {
      copyToClipboard(t.codeFormatted);
    }
  }

  async function devCabinetShareToken(hash) {
    var t = _findToken(hash);
    if (!t || !t.codeFormatted) return;
    var text = 'Доступ в «Икра+» (безлимитный):\nСайт: https://e-iqra.ru\nТокен: ' + t.codeFormatted;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try { await navigator.share({ title: 'Доступ «Икра+»', text: text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    devCabinetCopyToken(hash);
  }

  function devCabinetToggleActive(hash, nextActive) {
    return _runOp(async function () {
      await _client().toggleVaultToken(hash, !!nextActive);
      await _loadVaultData();
    }, nextActive ? 'Токен снова активен.' : 'Токен приостановлен.', 'Не удалось обновить статус токена.');
  }

  function devCabinetDeleteAsk(hash) { _confirmDeleteHash = hash; _rerender(true); }
  function devCabinetDeleteCancel() { _confirmDeleteHash = ''; _rerender(true); }

  function devCabinetDeleteConfirm(hash) {
    return _runOp(async function () {
      await _client().deleteVaultToken(hash);
      _confirmDeleteHash = '';
      if (_inspectHash === hash) _inspectHash = '';
      await _loadVaultData();
    }, 'Токен отозван и удалён из хранилища.', 'Не удалось удалить токен.');
  }

  function devCabinetBindThisDevice(hash) {
    var tok = _findToken(hash);
    if (tok && !tok.active) {
      _setMsg('Токен на паузе. Сначала нажмите «Включить».', 'error');
      _rerender(true);
      return;
    }
    return _runOp(async function () {
      var res = await _client().rebindCurrentDeviceToAdminToken(hash);
      if (!res || !res.ok) throw new Error((res && res.reason) || 'bind_failed');
      await _loadVaultData();
      return res;
    }, function (r) { return 'Устройство привязано и запомнено (' + r.count + ' / ' + r.max + ').'; }, 'Не удалось привязать устройство.');
  }

  async function devCabinetInspectToken(hash) {
    _inspectHash = hash; _inspectDevices = []; _inspectVisits = []; _rerender(true);
    try {
      var c = _client();
      var res = await Promise.all([c.listTokenDevices(hash), c.listTokenVisits(hash)]);
      _inspectDevices = res[0] || [];
      _inspectVisits = res[1] || [];
    } catch (e) {
      _setMsg('Не удалось загрузить устройства и визиты.', 'error');
    }
    _rerender(true);
  }

  function devCabinetCloseInspect() { _inspectHash = ''; _inspectDevices = []; _inspectVisits = []; _rerender(true); }

  function devCabinetFilterTokens(f) {
    _filter = ['all', 'active', 'paused', 'pro', 'dev_pro'].indexOf(f) !== -1 ? f : 'all';
    _rerender(true);
  }

  function devCabinetRevokeDevice(hash, devId) {
    return _runOp(async function () {
      var c = _client();
      await c.releaseDeviceSlot(devId, hash);
      var res = await Promise.all([c.listVaultTokens(), c.listTokenDevices(hash), c.listTokenVisits(hash)]);
      _tokens = Array.isArray(res[0]) ? res[0] : [];
      _inspectDevices = res[1] || [];
      _inspectVisits = res[2] || [];
    }, 'Устройство отозвано.', 'Не удалось отозвать устройство.');
  }

  function devCabinetDeleteVisit(hash, visitId) {
    return _runOp(async function () {
      await _client().deleteTokenVisit(hash, visitId);
      _inspectVisits = _inspectVisits.filter(function (v) { return v.visitId !== visitId; });
    }, 'Запись посещения удалена.', 'Не удалось удалить запись.');
  }

  function devCabinetClearVisits(hash) {
    return _runOp(async function () {
      await _client().clearTokenVisits(hash);
      _inspectVisits = [];
    }, 'Журнал посещений очищен.', 'Не удалось очистить журнал.');
  }

  function devCabinetVerifyNow() {
    return _runOp(async function () {
      var r = await _client().verifyStoredSession();
      await _loadVaultData();
      if (!r || !r.ok) throw new Error('not_verified');
      return r;
    }, function (r) { return 'Сессия подтверждена (' + r.count + ' / ' + r.max + ').'; }, 'Нет активной привязки. Выберите токен во вкладке «Токены».');
  }

  var api = {
    openDevCabinet, setDevCabinetTab, devCabinetRefreshTokens, devCabinetSeedTen,
    devCabinetToggleMintForm, devCabinetMintSubmit, devCabinetToggleReveal, devCabinetCopyToken,
    devCabinetShareToken, devCabinetToggleActive, devCabinetDeleteAsk, devCabinetDeleteCancel,
    devCabinetDeleteConfirm, devCabinetBindThisDevice, devCabinetInspectToken, devCabinetCloseInspect,
    devCabinetRevokeDevice, devCabinetDeleteVisit, devCabinetClearVisits, devCabinetVerifyNow, devCabinetFilterTokens
  };
  Object.assign(root, api);
  if (root) root.IqraDevCabinet = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
