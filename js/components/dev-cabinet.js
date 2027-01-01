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

  var TABS = [
    { id: 'overview', label: 'Обзор' },
    { id: 'tokens', label: 'Токены' },
    { id: 'devices', label: 'Устройства' },
    { id: 'system', label: 'Система' }
  ];

  function _esc(s) {
    return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function _client() { return root && root.IqraDevTokenClient ? root.IqraDevTokenClient : null; }
  function _auth() {
    var c = _client();
    return (c && c.getAuthSummary && c.getAuthSummary()) || (root && root.__iqraAuthSummary) || { signedIn: false, isAdmin: false, email: '', displayName: '', initials: 'Г' };
  }
  function _st() {
    return (root && root.IqraDevAccess && root.IqraDevAccess.getAccessStatus) ? root.IqraDevAccess.getAccessStatus() : { active: false, proAccess: false, devAccess: false, hasStoredRef: false, deviceCount: 0, maxDevices: 10, deviceId: '', platform: 'Desktop' };
  }
  function _ver() {
    return (root && root.IQRA_VERSION && root.IQRA_BUILD_HASH) ? (root.IQRA_VERSION + ' (' + root.IQRA_BUILD_HASH + ')') : ((root && root.IQRA_VERSION) || 'iqra');
  }
  function _fmtDate(ms) {
    if (!ms) return '—';
    try { return new Date(ms).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return '—'; }
  }
  function _maskCode(code) {
    var s = String(code || '');
    return s.length >= 4 ? ('•••• •••• •••• ' + s.slice(-4)) : '•••• ••••';
  }
  function _btn(act, lbl, cls, dis, ico) {
    return '<button type="button" class="btn' + (cls ? ' ' + cls : '') + '" data-click=\'' + act + '\'' + (dis ? ' disabled' : '') + '>' +
      (ico ? '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-' + ico + '"/></svg><span>' + lbl + '</span>' : lbl) + '</button>';
  }
  function _card(title, body, sub, right) {
    var h = right ? '<div class="ip-card-head"><div class="ip-card-title">' + title + '</div>' + right + '</div>' : '<div class="ip-card-title">' + title + '</div>';
    return '<div class="ip-card">' + h + (sub ? '<div class="ip-card-sub">' + sub + '</div>' : '') + body + '</div>';
  }
  function _metrics(arr) {
    return '<div class="ip-metric-strip">' + arr.map(function (m) {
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
    var devHtml = _inspectDevices.length
      ? '<div class="ip-list">' + _inspectDevices.map(function (d) {
          var isMe = d.deviceId === _st().deviceId;
          return '<div class="ip-row"><div class="ip-row-copy"><div class="ip-row-title">' + _esc(d.label) + (isMe ? ' <span class="dt-me-tag">Это устройство</span>' : '') + '</div>' +
            '<div class="ip-row-sub">' + _esc(d.platform) + ' · посл. визит ' + _esc(_fmtDate(d.lastSeenMs)) + '</div></div>' +
            _btn(JSON.stringify([['devCabinetRevokeDevice', t.tokenHash, d.deviceId]]), 'Отозвать', 'secondary btn-inline') + '</div>';
        }).join('') + '</div>'
      : '<div class="ip-empty-hint">Нет привязанных устройств.</div>';

    var evNames = { activation: 'Активация', visit: 'Визит', rebind: 'Повторный вход' };
    var visitHtml = _inspectVisits.length
      ? '<div class="ip-list">' + _inspectVisits.map(function (v) {
          return '<div class="ip-row"><div class="ip-row-copy"><div class="ip-row-title">' + _esc(evNames[v.event] || 'Визит') + ' · ' + _esc(v.platform) + '</div>' +
            '<div class="ip-row-sub">' + _esc(v.label) + ' · ' + _esc(_fmtDate(v.createdMs)) + '</div></div>' +
            _btn(JSON.stringify([['devCabinetDeleteVisit', t.tokenHash, v.visitId]]), 'Удалить', 'secondary btn-inline') + '</div>';
        }).join('') + '</div>'
      : '<div class="ip-empty-hint">Записей посещений пока нет.</div>';

    return _card('Устройства и визиты: ' + _esc(t.label),
      '<div class="dc-sub-label">Привязанные устройства (' + _inspectDevices.length + ' / ' + t.maxDevices + ')</div>' + devHtml +
      '<div class="dc-sub-head"><span class="dc-sub-label">Журнал посещений (' + _inspectVisits.length + ')</span>' +
        (_inspectVisits.length ? _btn(JSON.stringify([['devCabinetClearVisits', t.tokenHash]]), 'Очистить журнал', 'secondary btn-inline') : '') + '</div>' +
      visitHtml,
      'Только технические метки устройств — без email, IP и личных данных.',
      _btn('[["devCabinetCloseInspect"]]', 'Скрыть', 'secondary btn-inline'));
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
          '<div class="ip-field"><label for="dc-mint-notes">Заметка (необязательно)</label><input id="dc-mint-notes" class="ip-input" type="text" maxlength="240" placeholder="Кому выдан или для какого устройства"></div>' +
          _btn('[["devCabinetMintSubmit"]]', 'Создать и сохранить в хранилище', '', _busy, 'key'))
      : '';

    var inspectObj = _inspectHash ? _tokens.find(function (x) { return x.tokenHash === _inspectHash; }) : null;
    var inspectHtml = inspectObj ? _renderInspectPanel(inspectObj) : '';

    var emptyCard = (!_tokens.length && _tokensLoaded)
      ? _card('Хранилище токенов пусто',
          '<div class="ip-actions-row">' + _btn('[["devCabinetSeedTen"]]', 'Сгенерировать 10 безлимитных токенов', '', _busy, 'key') + '</div>',
          'Все токены создаются криптографически случайно (CSPRNG, 24 символа) и хранятся строго в приватном разделе Firestore — доступном только вашему подтверждённому Google-аккаунту.')
      : '';

    var listHtml = _tokens.length
      ? '<div class="dc-token-list">' + _tokens.map(function (t) {
          var isRev = !!_revealed[t.tokenHash];
          var isDel = _confirmDeleteHash === t.tokenHash;
          var pct = Math.min(100, Math.round(((t.deviceCount || 0) / Math.max(1, t.maxDevices || 10)) * 100));
          var scopeLbl = t.scope === 'dev_pro' ? 'Dev + Икра+' : 'Икра+ ∞';
          return '<div class="dc-token-card' + (t.active ? '' : ' is-paused') + '">' +
            '<div class="dc-token-top">' +
              '<div class="dc-token-title-wrap"><div class="dc-token-label">' + _esc(t.label) + '</div>' +
                (t.notes ? '<div class="ip-row-sub">' + _esc(t.notes) + '</div>' : '') + '</div>' +
              '<div class="dc-badge-row"><span class="ip-tier-tag' + (t.scope === 'dev_pro' ? ' is-active' : '') + '">' + scopeLbl + '</span>' +
                '<span class="diag-badge ' + (t.active ? 'is-pass' : 'is-warn') + '">' + (t.active ? 'Активен' : 'Пауза') + '</span></div>' +
            '</div>' +
            '<div class="dc-code-bar">' +
              '<code class="dc-code-val">' + _esc(isRev ? t.codeFormatted : _maskCode(t.codeFormatted)) + '</code>' +
              '<button type="button" class="btn secondary btn-inline dc-icon-btn" data-click=\'' + JSON.stringify([['devCabinetToggleReveal', t.tokenHash]]) + '\' aria-label="' + (isRev ? 'Скрыть токен' : 'Показать токен') + '"><svg class="ico ico-sm"><use href="#i-eye"/></svg></button>' +
              '<button type="button" class="btn secondary btn-inline dc-icon-btn" data-click=\'' + JSON.stringify([['devCabinetCopyToken', t.tokenHash]]) + '\' aria-label="Скопировать токен"><svg class="ico ico-sm"><use href="#i-copy"/></svg></button>' +
              '<button type="button" class="btn secondary btn-inline dc-icon-btn" data-click=\'' + JSON.stringify([['devCabinetShareToken', t.tokenHash]]) + '\' aria-label="Поделиться токеном"><svg class="ico ico-sm"><use href="#i-share"/></svg></button>' +
            '</div>' +
            '<div class="dc-slot-meta"><span>Устройств: ' + t.deviceCount + ' / ' + t.maxDevices + '</span><span>Создан: ' + _esc(_fmtDate(t.createdMs)) + '</span></div>' +
            '<progress class="dt-slot-track" value="' + pct + '" max="100"></progress>' +
            '<div class="ip-actions-row">' +
              _btn(JSON.stringify([['devCabinetInspectToken', t.tokenHash]]), 'Визиты и устройства', 'secondary btn-inline') +
              _btn(JSON.stringify([['devCabinetBindThisDevice', t.tokenHash]]), 'На это устройство', 'secondary btn-inline', _busy || !t.active) +
              _btn(JSON.stringify([['devCabinetToggleActive', t.tokenHash, !t.active]]), t.active ? 'Пауза' : 'Включить', 'secondary btn-inline', _busy) +
              (isDel
                ? _btn(JSON.stringify([['devCabinetDeleteConfirm', t.tokenHash]]), 'Удалить навсегда', 'dc-btn-danger btn-inline', _busy) +
                  _btn('[["devCabinetDeleteCancel"]]', 'Отмена', 'secondary btn-inline')
                : _btn(JSON.stringify([['devCabinetDeleteAsk', t.tokenHash]]), 'Удалить', 'secondary btn-inline', _busy)) +
            '</div>' +
          '</div>';
        }).join('') + '</div>'
      : '';

    return _metrics([[_tokens.length, 'Всего'], [activeCnt, 'Активных'], [usedTotal, 'Слотов занято'], [10, 'Слотов / токен']]) +
      headActions + mintForm + inspectHtml + emptyCard + listHtml;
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

    var rows = _myDevices.length
      ? '<div class="ip-list">' + _myDevices.map(function (d) {
          var isMe = d.deviceId === st.deviceId;
          return '<div class="ip-row"><div class="ip-row-copy"><div class="ip-row-title">' + _esc(d.label) + (isMe ? ' <span class="dt-me-tag">Это устройство</span>' : '') + '</div>' +
            '<div class="ip-row-sub">' + _esc(d.platform) + ' · ' + _esc(_fmtDate(d.lastSeenMs)) + '</div></div>' +
            _btn(JSON.stringify([['revokeDevDeviceSlot', d.deviceId]]), 'Отозвать', 'secondary btn-inline') + '</div>';
        }).join('') + '</div>'
      : '<div class="ip-empty-hint">Нет активной привязки или устройств.</div>';

    return myCard + _card('Все устройства активного токена', rows);
  }

  function _renderSystem() {
    var acc = root && root.IqraAccess;
    var core = acc ? acc.CORE_FREE_ALWAYS.join(', ') : 'quran, tajweed, audio, tasbih, dua, hadith, night, path, themes';
    var paid = acc ? acc.PAID_FEATURES.join(', ') : 'pro_*';
    var ovCount = _uiOverridesCount();

    return _card('Инструменты редактирования и диагностики',
      _metrics([[_ver(), 'Сборка'], [ovCount, 'Правок UI'], [_errCount(), 'Ошибок']]) +
      '<div class="ip-actions-row">' +
        _btn('[["closeModal"],["openDevCustomizer"]]', 'Редактор интерфейса', '', false, 'edit') +
        _btn('[["closeModal"],["openTestingInspector"]]', 'Инспектор ошибок', 'secondary', false, 'alert') +
        _btn('[["closeModal"],["openUiKit"]]', 'UI Kit', 'secondary', false, 'library') +
        _btn('[["openSourcesTransparencyModal"]]', 'Паспорт источников', 'secondary', false, 'shield') +
      '</div>',
      'Все правки интерфейса изолированы от священных текстов Корана, хадисов и дуа.') +
      _card('Политика доступа и флаги',
        '<div class="ip-list">' +
          '<div class="ip-row"><div class="ip-row-copy"><div class="ip-row-title">Бесплатное ядро (навсегда)</div><div class="ip-row-sub">' + _esc(core) + '</div></div><span class="diag-badge is-pass">FREE</span></div>' +
          '<div class="ip-row"><div class="ip-row-copy"><div class="ip-row-title">Модули «Икра+»</div><div class="ip-row-sub">' + _esc(paid) + '</div></div><span class="diag-badge is-warn">PRO</span></div>' +
          '<div class="ip-row"><div class="ip-row-copy"><div class="ip-row-title">Время намаза и Кибла</div><div class="ip-row-sub">DRAFT_FLAGS.prayerTimes = false · qibla = false</div></div><span class="diag-badge">OFF</span></div>' +
        '</div>') +
      _card('План реализации «Икра» и «Икра+»',
        '<div class="ip-list">' +
          '<div class="ip-row"><div class="ip-row-copy"><div class="ip-row-title">Ядро Икра (v499–v543)</div><div class="ip-row-sub">114 сур, офлайн-таджвид (CSS.highlights), 604 стр. мусхаф, тафсиры, хадисы, дуа, тасбих, 4 темы, авто-возврат к аяту</div></div><span class="diag-badge is-pass">Готово</span></div>' +
          '<div class="ip-row"><div class="ip-row-copy"><div class="ip-row-title">Икра+ база (v540–v545)</div><div class="ip-row-sub">Облако Firestore, Хифз+ (SM-2 и экзамен), Посты/Када, Академия (28 букв), Дневник с PIN, Офлайн-джузы</div></div><span class="diag-badge is-pass">Готово</span></div>' +
          '<div class="ip-row"><div class="ip-row-copy"><div class="ip-row-title">Управление и однократный вход (v546)</div><div class="ip-row-sub">Запоминание устройства навсегда, кабинет разработчика, хранилище 10+ безлимитных токенов с контролем визитов</div></div><span class="diag-badge is-pass">Готово</span></div>' +
          '<div class="ip-row"><div class="ip-row-copy"><div class="ip-row-title">Следующий этап (по решению владельца)</div><div class="ip-row-sub">Платёжный шлюз (подписка/оплата), авто-бэкапы облака по расписанию, фикх-аудит времени намаза и киблы</div></div><span class="diag-badge is-warn">В плане</span></div>' +
        '</div>');
  }

  function _renderHtml() {
    var a = _auth(), st = _st();
    var tabsHtml = TABS.map(function (t) {
      return '<button type="button" role="tab" aria-selected="' + (_tab === t.id ? 'true' : 'false') + '" class="ip-tab' + (_tab === t.id ? ' active' : '') + '" data-click=\'' + JSON.stringify([['setDevCabinetTab', t.id]]) + '\'>' + t.label + '</button>';
    }).join('');

    var body = '';
    if (!a.signedIn || !a.isAdmin) {
      body = _card('Требуется вход владельца',
        '<div class="ip-actions-row">' + _btn('[["closeModal"],["openDevAccessModal"]]', 'Войти через Google', '', false, 'user') + '</div>',
        'Кабинет разработчика и хранилище токенов доступны только подтверждённому аккаунту владельца.');
    } else {
      var content = _tab === 'tokens' ? _renderTokens() : (_tab === 'devices' ? _renderDevices() : (_tab === 'system' ? _renderSystem() : _renderOverview()));
      body = '<div class="ip-profile-bar"><div class="ip-profile-left"><div class="auth-avatar" aria-hidden="true">' + _esc(a.initials || 'А') + '</div>' +
        '<div class="ip-profile-meta"><div class="ip-profile-top"><span class="ip-profile-name">' + _esc(a.displayName || 'Владелец проекта') + '</span>' +
        '<span class="ip-tier-tag is-active">Администратор</span></div>' +
        '<div class="ip-profile-sub">' + _esc(a.email) + ' · ' + _esc(_ver()) + '</div></div></div>' +
        '<div class="ip-profile-cta">' + _btn('[["closeModal"],["openIqraPlusModal"]]', 'Икра+', 'secondary btn-inline') + '</div></div>' +
        '<div class="ip-tabs" role="tablist" aria-label="Разделы кабинета разработчика">' + tabsHtml + '</div>' +
        _renderStatus() +
        '<div id="dc-tab-panel">' + content + '</div>';
    }

    return '<div class="modal-head"><div><div class="modal-kicker">Панель управления · Владелец</div><h2 class="modal-title" id="dev-cabinet-title">Кабинет разработчика</h2></div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
      '<div class="modal-body-pad ip-body dc-body">' + body + '</div>';
  }

  function _rerender(onlyIfOpen) {
    var modal = typeof document !== 'undefined' ? document.getElementById('modal-content') : null;
    if (modal && modal.querySelector('#dev-cabinet-title')) { modal.innerHTML = _renderHtml(); return; }
    if (!onlyIfOpen && typeof showModal === 'function') showModal(_renderHtml(), { className: 'iqra-plus-modal dev-cabinet-modal', labelId: 'dev-cabinet-title' });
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
    _setMsg('', '');
    _confirmDeleteHash = '';
    if (root && typeof root._ensureDevTokenClient === 'function') {
      await root._ensureDevTokenClient().catch(function () {});
    }
    var c = _client();
    if (c && c.getSdkContext) await c.getSdkContext().catch(function () {});
    _rerender();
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

  function devCabinetRevokeDevice(hash, devId) {
    return _runOp(async function () {
      await _client().releaseDeviceSlot(devId, hash);
      await devCabinetInspectToken(hash);
      await _loadVaultData();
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
    openDevCabinet: openDevCabinet,
    setDevCabinetTab: setDevCabinetTab,
    devCabinetRefreshTokens: devCabinetRefreshTokens,
    devCabinetSeedTen: devCabinetSeedTen,
    devCabinetToggleMintForm: devCabinetToggleMintForm,
    devCabinetMintSubmit: devCabinetMintSubmit,
    devCabinetToggleReveal: devCabinetToggleReveal,
    devCabinetCopyToken: devCabinetCopyToken,
    devCabinetShareToken: devCabinetShareToken,
    devCabinetToggleActive: devCabinetToggleActive,
    devCabinetDeleteAsk: devCabinetDeleteAsk,
    devCabinetDeleteCancel: devCabinetDeleteCancel,
    devCabinetDeleteConfirm: devCabinetDeleteConfirm,
    devCabinetBindThisDevice: devCabinetBindThisDevice,
    devCabinetInspectToken: devCabinetInspectToken,
    devCabinetCloseInspect: devCabinetCloseInspect,
    devCabinetRevokeDevice: devCabinetRevokeDevice,
    devCabinetDeleteVisit: devCabinetDeleteVisit,
    devCabinetClearVisits: devCabinetClearVisits,
    devCabinetVerifyNow: devCabinetVerifyNow
  };

  Object.assign(root, api);
  if (root) root.IqraDevCabinet = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
