"use strict";

/* ============================================================
   GUIDE.JS — Ненавязчивое контекстное обучение по экранам
   Проект «Икра» · v450
   Показывается один раз при первом посещении экрана (после онбординга)
   или вручную по кнопке «?» в шапке экрана. Без эмодзи и давления.
   ============================================================ */

var _activeManualGuide = {};

function _getGuideConfig(screenKey) {
  if (typeof IqraArchitecture === 'undefined' || !IqraArchitecture.SCREEN_GUIDES) return null;
  return IqraArchitecture.SCREEN_GUIDES[screenKey] || null;
}

function isGuideDismissed(screenKey) {
  return !!(state && state.settings && state.settings.seenGuides && state.settings.seenGuides[screenKey]);
}

function renderScreenGuideSlot(screenKey) {
  var slot = document.getElementById('guide-slot-' + screenKey);
  if (!slot) return;

  var cfg = _getGuideConfig(screenKey);
  if (!cfg) { slot.innerHTML = ''; return; }

  var onboarded = !!(state && state.migrations && state.migrations.onboarded);
  var forced = !!_activeManualGuide[screenKey];
  var dismissed = isGuideDismissed(screenKey);

  var autoCardScreens = (screenKey === 'path');
  if (!forced && (!autoCardScreens || !onboarded || dismissed)) {
    slot.innerHTML = '';
    return;
  }

  if (screenKey === 'path') {
    var steps = cfg.items.slice(0, 3).map(function (line, idx) {
      return '<li class="path-intro-step">' +
        '<span class="pis-badge" aria-hidden="true">' + (idx + 1) + '</span>' +
        '<span class="pis-text">' + esc(line) + '</span>' +
      '</li>';
    }).join('');
    slot.innerHTML =
      '<aside class="screen-guide-card path-intro-card' + (forced ? '' : ' is-compact') + '" aria-label="Как пользоваться разделом Путь">' +
        '<div class="sgc-head">' +
          '<div class="sgc-title-wrap">' +
            '<svg class="ico ico-sm sgc-ico"><use href="#i-compass"/></svg>' +
            '<span class="sgc-kicker">3 шага · Умная книга</span>' +
          '</div>' +
          '<button type="button" class="sgc-close" data-click=\'[["dismissScreenGuide","path"]]\' aria-label="Скрыть подсказку">' +
            '<svg class="ico ico-sm"><use href="#i-x"/></svg>' +
          '</button>' +
        '</div>' +
        '<div class="sgc-title">' + esc(cfg.title) + '</div>' +
        '<details class="path-intro-details"' + (forced ? ' open' : '') + '>' +
          '<summary class="path-intro-summary">Показать 3 шага</summary>' +
          '<ol class="path-intro-steps">' + steps + '</ol>' +
        '</details>' +
        '<div class="sgc-foot">' +
          '<button type="button" class="btn secondary btn-inline" data-click=\'[["openPathIntroSheet"]]\'>Подробнее</button>' +
          '<button type="button" class="btn secondary btn-inline sgc-ok" data-click=\'[["dismissScreenGuide","path"]]\'>Понятно</button>' +
        '</div>' +
      '</aside>';
    return;
  }

  var itemsHtml = cfg.items.map(function (line) {
    return '<li>' + esc(line) + '</li>';
  }).join('');

  slot.innerHTML =
    '<aside class="screen-guide-card" aria-label="Подсказка по разделу">' +
      '<div class="sgc-head">' +
        '<div class="sgc-title-wrap">' +
          '<svg class="ico ico-sm sgc-ico"><use href="#i-info"/></svg>' +
          '<span class="sgc-kicker">Коротко о разделе</span>' +
        '</div>' +
        '<button type="button" class="sgc-close" data-click="' + escAttr(JSON.stringify([['dismissScreenGuide', String(screenKey)]])) + '" aria-label="Скрыть подсказку">' +
          '<svg class="ico ico-sm"><use href="#i-x"/></svg>' +
        '</button>' +
      '</div>' +
      '<div class="sgc-title">' + esc(cfg.title) + '</div>' +
      '<ul class="sgc-list">' + itemsHtml + '</ul>' +
      '<div class="sgc-foot">' +
        '<button type="button" class="btn secondary btn-inline" data-click="' + escAttr(JSON.stringify([['openScreenHelpSheet', String(screenKey)]])) + '">Подробнее</button>' +
        '<button type="button" class="btn secondary btn-inline sgc-ok" data-click="' + escAttr(JSON.stringify([['dismissScreenGuide', String(screenKey)]])) + '">Понятно</button>' +
      '</div>' +
    '</aside>';
}

function openPathIntroSheet() {
  if (typeof showModal !== 'function') return;
  var cfg = _getGuideConfig('path');
  var steps = (cfg && Array.isArray(cfg.items) && cfg.items.length)
    ? cfg.items
    : [
        'Ищите по русским словам, арабскому тексту, темам и именам учёных.',
        'Открывайте вкладку «Настроения» или «Темы», чтобы подобрать аяты, хадисы и дуа под текущее состояние.',
        'Нажимайте на имена учёных и перекрёстные связи внутри карточек — они ведут прямо к источникам.'
      ];
  var listHtml = '<ol class="path-intro-steps">' + steps.slice(0, 3).map(function (line, idx) {
    return '<li class="path-intro-step">' +
      '<span class="pis-badge" aria-hidden="true">' + (idx + 1) + '</span>' +
      '<span class="pis-text">' + esc(line) + '</span>' +
    '</li>';
  }).join('') + '</ol>';
  showModal(
    '<div class="modal-head">' +
      '<div>' +
        '<div class="modal-kicker">Умная книга · 3 шага</div>' +
        '<div class="modal-title">' + esc((cfg && cfg.title) ? cfg.title : 'Как устроен раздел «Путь»') + '</div>' +
      '</div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="modal-body-pad">' +
      listHtml +
      '<div class="modal-actions-row">' +
        '<button type="button" class="btn secondary" data-click=\'[["closeModal"],["openHelpArticle","smart-book-path"]]\'>Полная статья</button>' +
        '<button type="button" class="btn" data-click=\'[["dismissScreenGuide","path"],["closeModal"]]\'>Понятно</button>' +
      '</div>' +
    '</div>',
    { variant: 'sheet' }
  );
}
window.openPathIntroSheet = openPathIntroSheet;

function dismissScreenGuide(screenKey) {
  _activeManualGuide[screenKey] = false;
  if (state && state.settings) {
    if (!state.settings.seenGuides || typeof state.settings.seenGuides !== 'object') {
      state.settings.seenGuides = {};
    }
    state.settings.seenGuides[screenKey] = true;
    save();
  }
  renderScreenGuideSlot(screenKey);
}

function skipScreenGuide(screenKey) {
  dismissScreenGuide(screenKey);
}

function toggleScreenGuide(screenKey, mode) {
  if (mode !== 'card' && typeof openScreenHelpSheet === 'function') {
    openScreenHelpSheet(screenKey);
    return;
  }
  var slot = document.getElementById('guide-slot-' + screenKey);
  if (!slot) {
    if (typeof openScreenHelpSheet === 'function') openScreenHelpSheet(screenKey);
    return;
  }
  var currentlyVisible = slot.innerHTML.trim() !== '';
  if (currentlyVisible) {
    dismissScreenGuide(screenKey);
  } else {
    _activeManualGuide[screenKey] = true;
    renderScreenGuideSlot(screenKey);
  }
}

function resetAllScreenGuides() {
  if (state && state.settings) {
    state.settings.seenGuides = {};
    save();
  }
  _activeManualGuide = { settings: true };
  if (typeof showMarkToast === 'function') {
    showMarkToast('Подсказки по разделам снова включены');
  }
  renderScreenGuideSlot('settings');
}
window.skipScreenGuide = skipScreenGuide;
