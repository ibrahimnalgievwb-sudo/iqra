"use strict";
/* ============================================================
   AUTHENTICITY.JS — Паспорт достоверности, Политика ФСЭМ
   и форма «Сообщить о неточности» с обязательным далилем.
   Лениво подгружается по запросу (_loadOptionalScript).
   Никакой генерации религиозных текстов; нулевой сбор ПДн.
   ============================================================ */
(function (root) {
  function _esc(s) {
    return typeof esc === 'function'
      ? esc(s)
      : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
  }
  function _escAttr(s) {
    return typeof escAttr === 'function' ? escAttr(s) : _esc(s);
  }
  function _dc(payload) {
    return 'data-click="' + _escAttr(JSON.stringify(payload)) + '"';
  }

  var _lastReportCtx = { entity: '', source: '', kind: 'quran' };

  function _normalizeCtx(ctx) {
    if (!ctx) return { entity: 'Общий раздел приложения', source: 'Реестр источников «Икра»', kind: 'general' };
    if (typeof ctx === 'string') return { entity: ctx, source: 'Реестр источников «Икра»', kind: 'general' };
    return {
      entity: String(ctx.entity || 'Материал приложения').slice(0, 140),
      source: String(ctx.source || 'Реестр источников «Икра»').slice(0, 200),
      kind: String(ctx.kind || 'general').slice(0, 32),
      grade: ctx.grade ? String(ctx.grade).slice(0, 80) : '',
      checkedAt: ctx.checkedAt ? String(ctx.checkedAt).slice(0, 32) : '19.12.2026',
    };
  }

  function openAuthenticityPassport(ctx) {
    var c = _normalizeCtx(ctx);
    _lastReportCtx = c;
    var reportsCount = (typeof state !== 'undefined' && state && Array.isArray(state.errorReports)) ? state.errorReports.length : 0;
    var html =
      '<div class="auth-passport">' +
        '<div class="modal-h"><h3>Паспорт достоверности</h3><button type="button" class="modal-x" ' + _dc([['closeModal']]) + ' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
        '<div class="auth-pass-card">' +
          '<div class="auth-pass-row"><span>Объект</span><strong>' + _esc(c.entity) + '</strong></div>' +
          '<div class="auth-pass-row"><span>Источник</span><strong>' + _esc(c.source) + '</strong></div>' +
          (c.grade ? '<div class="auth-pass-row"><span>Степень</span><strong>' + _esc(c.grade) + '</strong></div>' : '') +
          '<div class="auth-pass-row"><span>Дата сверки</span><strong>' + _esc(c.checkedAt) + '</strong></div>' +
          '<div class="auth-pass-row"><span>Целостность</span><strong>SHA-256 манифест активен</strong></div>' +
        '</div>' +
        '<div class="auth-pass-note">' +
          '<strong>Проверка ФСЭМ Минюста РФ:</strong> отдельные печатные издания, не прошедшие правовую проверку в РФ, строго исключены из приложения. Искусственному интеллекту запрещено генерировать, сокращать или толковать религиозные тексты.' +
        '</div>' +
        '<div class="auth-pass-note muted-copy">' +
          'Расчёт времени намаза и указатель киблы намеренно скрыты до официального подписания методик специалистом.' +
        '</div>' +
        '<div class="auth-pass-actions">' +
          '<button type="button" class="btn primary" ' + _dc([['openErrorReportForm']]) + '>Сообщить о неточности (с далилем)</button>' +
          '<button type="button" class="btn secondary" ' + _dc([['openSourcesPolicyModal']]) + '>Политика источников</button>' +
          (reportsCount > 0 ? '<button type="button" class="btn secondary" ' + _dc([['openErrorReportsList']]) + '>Черновики сообщений (' + reportsCount + ')</button>' : '') +
        '</div>' +
      '</div>';
    if (typeof showModal === 'function') showModal(html, { variant: 'sheet' });
  }

  function openErrorReportForm(ctx) {
    if (ctx) _lastReportCtx = _normalizeCtx(ctx);
    var c = _lastReportCtx;
    var html =
      '<div class="auth-report-form">' +
        '<div class="modal-h"><h3>Сообщить о неточности</h3><button type="button" class="modal-x" ' + _dc([['closeModal']]) + ' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
        '<div class="auth-pass-note">' +
          'Чтобы исключить ложные и голословные жалобы, сообщение нельзя сохранить без <strong>далиля</strong>: точного источника, ссылки (том/страница/номер аята или хадиса) и описания расхождения.' +
        '</div>' +
        '<label class="auth-field"><span>Объект *</span><input id="er-entity" type="text" maxlength="140" value="' + _escAttr(c.entity) + '"></label>' +
        '<label class="auth-field"><span>Тип неточности *</span>' +
          '<select id="er-category">' +
            '<option value="Опечатка в арабском тексте">Опечатка в арабском тексте</option>' +
            '<option value="Огласовка или таджвид">Огласовка или таджвид</option>' +
            '<option value="Перевод смыслов">Перевод смыслов</option>' +
            '<option value="Номер или степень хадиса">Номер или степень хадиса</option>' +
            '<option value="Атрибуция источника">Атрибуция источника</option>' +
            '<option value="Другое">Другое</option>' +
          '</select>' +
        '</label>' +
        '<label class="auth-field"><span>Далиль — источник / издание *</span><input id="er-source" type="text" maxlength="200" placeholder="Например: Мусхаф Медины, Сахих аль-Бухари, издание…"></label>' +
        '<label class="auth-field"><span>Далиль — точная ссылка (том, стр., №) *</span><input id="er-locator" type="text" maxlength="120" placeholder="Например: Сура 2, аят 255 / № 6406, стр. …"></label>' +
        '<label class="auth-field"><span>Суть расхождения (минимум 20 символов) *</span><textarea id="er-desc" rows="3" maxlength="800" placeholder="Укажите фрагмент в приложении и точный вариант по источнику…"></textarea></label>' +
        '<label class="auth-check"><input id="er-confirm" type="checkbox"><span>Подтверждаю, что опираюсь на указанный достоверный источник, а не на личное предположение.</span></label>' +
        '<div id="er-error" class="auth-error" hidden></div>' +
        '<div class="auth-pass-actions">' +
          '<button type="button" class="btn primary" ' + _dc([['submitErrorReport']]) + '>Сохранить отчёт с далилем</button>' +
          '<button type="button" class="btn secondary" ' + _dc([['openAuthenticityPassport']]) + '>Назад</button>' +
        '</div>' +
        '<p class="auth-fine">Отчёт сохраняется локально на вашем устройстве (0 ПДн, без скрытой отправки в сеть). Вы сможете скопировать его и направить редактору.</p>' +
      '</div>';
    if (typeof showModal === 'function') showModal(html, { variant: 'sheet' });
  }

  function _validateReportInput(input) {
    var errs = [];
    if (!input.entity || input.entity.length < 2) errs.push('укажите объект');
    if (!input.dalilSource || input.dalilSource.length < 4) errs.push('укажите источник/издание далиля');
    if (!input.dalilLocator || input.dalilLocator.length < 3) errs.push('укажите точную ссылку (том/стр./№)');
    if (!input.description || input.description.length < 20) errs.push('опишите расхождение (не менее 20 символов)');
    if (!input.confirmed) errs.push('подтвердите опору на проверенный источник');
    return errs;
  }

  function _formatReportText(r) {
    return [
      'Обращение о неточности («Икра | Читай»)',
      'Дата: ' + r.date,
      'Объект: ' + r.entity,
      'Категория: ' + r.category,
      'Далиль (источник): ' + r.dalilSource,
      'Далиль (ссылка): ' + r.dalilLocator,
      'Описание: ' + r.description,
    ].join('\n');
  }

  function submitErrorReport() {
    var g = function (id) { return document.getElementById(id); };
    var payload = {
      id: 'er_' + Date.now(),
      date: new Date().toISOString().slice(0, 10),
      entity: (g('er-entity') ? g('er-entity').value : '').trim(),
      category: (g('er-category') ? g('er-category').value : 'Другое').trim(),
      dalilSource: (g('er-source') ? g('er-source').value : '').trim(),
      dalilLocator: (g('er-locator') ? g('er-locator').value : '').trim(),
      description: (g('er-desc') ? g('er-desc').value : '').trim(),
      confirmed: !!(g('er-confirm') && g('er-confirm').checked),
    };
    var errs = _validateReportInput(payload);
    var errEl = g('er-error');
    if (errs.length) {
      if (errEl) {
        errEl.hidden = false;
        errEl.textContent = 'Не хватает данных: ' + errs.join(', ') + '.';
        if (typeof errEl.scrollIntoView === 'function') errEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      return false;
    }
    if (errEl) errEl.hidden = true;
    delete payload.confirmed;
    if (typeof state !== 'undefined' && state) {
      if (!Array.isArray(state.errorReports)) state.errorReports = [];
      state.errorReports.unshift(payload);
      if (state.errorReports.length > 20) state.errorReports = state.errorReports.slice(0, 20);
      if (typeof save === 'function') save();
    }
    if (typeof showMarkToast === 'function') showMarkToast('Отчёт с далилем сохранён локально');
    openErrorReportsList();
    return true;
  }

  function copyErrorReport(id) {
    var list = (typeof state !== 'undefined' && state && Array.isArray(state.errorReports)) ? state.errorReports : [];
    var r = list.find(function (x) { return x.id === id; });
    if (!r) return;
    var text = _formatReportText(r);
    if (typeof copyToClipboard === 'function') copyToClipboard(text, 'Отчёт скопирован');
    else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        if (typeof showMarkToast === 'function') showMarkToast('Отчёт скопирован');
      }).catch(function () {});
    }
  }

  function deleteErrorReport(id) {
    if (typeof state !== 'undefined' && state && Array.isArray(state.errorReports)) {
      state.errorReports = state.errorReports.filter(function (x) { return x.id !== id; });
      if (typeof save === 'function') save();
    }
    openErrorReportsList();
  }

  function openErrorReportsList() {
    var list = (typeof state !== 'undefined' && state && Array.isArray(state.errorReports)) ? state.errorReports : [];
    var rows = list.length
      ? list.map(function (r) {
          return '<div class="auth-report-item">' +
            '<div class="auth-report-head"><strong>' + _esc(r.entity) + '</strong><span>' + _esc(r.date) + '</span></div>' +
            '<div class="auth-report-meta">' + _esc(r.category) + ' · ' + _esc(r.dalilSource) + ' (' + _esc(r.dalilLocator) + ')</div>' +
            '<div class="auth-report-body">' + _esc(r.description) + '</div>' +
            '<div class="auth-report-btns">' +
              '<button type="button" class="btn secondary btn-inline" ' + _dc([['copyErrorReport', r.id]]) + '>Скопировать</button>' +
              '<button type="button" class="btn danger-soft btn-inline" ' + _dc([['deleteErrorReport', r.id]]) + '>Удалить</button>' +
            '</div>' +
          '</div>';
        }).join('')
      : '<div class="empty">Сохранённых черновиков пока нет.</div>';
    var html =
      '<div class="auth-passport">' +
        '<div class="modal-h"><h3>Черновики отчётов</h3><button type="button" class="modal-x" ' + _dc([['closeModal']]) + ' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
        rows +
        '<div class="auth-pass-actions">' +
          '<button type="button" class="btn primary" ' + _dc([['openErrorReportForm']]) + '>Новое сообщение с далилем</button>' +
        '</div>' +
      '</div>';
    if (typeof showModal === 'function') showModal(html, { variant: 'sheet' });
  }

  function openSourcesPolicyModal() {
    var html =
      '<div class="auth-passport">' +
        '<div class="modal-h"><h3>Политика источников и ФСЭМ</h3><button type="button" class="modal-x" ' + _dc([['closeModal']]) + ' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
        '<div class="auth-pass-card">' +
          '<div class="auth-pass-row"><span>Текст Корана</span><strong>Tanzil / Мединский мусхаф (Усмани, Хафс)</strong></div>' +
          '<div class="auth-pass-row"><span>Таджвид</span><strong>KFGQPC / Hafs ‘an ‘Asim (114 сур офлайн)</strong></div>' +
          '<div class="auth-pass-row"><span>Переводы смыслов</span><strong>Э. Кулиев (базовый) · Абу Адель (по выбору, 114 сур)</strong></div>' +
          '<div class="auth-pass-row"><span>Тафсир</span><strong>Ибн Касир RU (покрытые суры) + AR оригинал; краткое толкование Абу Адель на остальных сурах</strong></div>' +
          '<div class="auth-pass-row"><span>Хадисы</span><strong>Базовая коллекция + дословное дополнение «Сахих аль-Бухари» (только сахих/хасан)</strong></div>' +
          '<div class="auth-pass-row"><span>Аудио чтецов</span><strong>EveryAyah / Islamic Network · некоммерческое просветительское использование, скорость строго 1.0×</strong></div>' +
        '</div>' +
        '<div class="auth-pass-note">' +
          '<strong>Правовая проверка (ФСЭМ Минюста РФ):</strong> отдельные печатные издания, не прошедшие правовую проверку в РФ, полностью исключены из приложения. Запрещены: генерация тафсира ИИ, слабые/выдуманные хадисы, реклама и музыка.' +
        '</div>' +
        '<div class="auth-pass-note muted-copy">' +
          'Раздел утренних/вечерних азкаров из сторонних печатных сборников не добавляется автоматически до полной ручной сверки конкретного издания и степени каждого хадиса.' +
        '</div>' +
        '<div class="auth-pass-actions">' +
          '<button type="button" class="btn primary" ' + _dc([['openErrorReportForm']]) + '>Сообщить о неточности (с далилем)</button>' +
        '</div>' +
      '</div>';
    if (typeof showModal === 'function') showModal(html, { variant: 'sheet' });
  }

  root.openAuthenticityPassport = openAuthenticityPassport;
  root.openErrorReportForm = openErrorReportForm;
  root.submitErrorReport = submitErrorReport;
  root.copyErrorReport = copyErrorReport;
  root.deleteErrorReport = deleteErrorReport;
  root.openErrorReportsList = openErrorReportsList;
  root.openSourcesPolicyModal = openSourcesPolicyModal;
  root.__iqraAuthValidate = _validateReportInput;
})(typeof window !== 'undefined' ? window : globalThis);
