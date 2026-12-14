"use strict";

/* ============================================================
   UI-KIT.JS — Интерактивная витрина дизайн-токенов и компонентов (#/ui-kit)
   ТЗ-6 · Шаг P1 (Контрольная точка A — доработка P1)
   Все 14 групп компонентов ТЗ-6 на единых токенах Light / Dark / Mono.
   ============================================================ */

(function (global) {
  var _ukState = {
    arSize: 1,
    tafsirTab: 'ru',
    toggleOn: true,
    activeChip: 'all',
    activeNavTab: 'dashboard',
    trOpen: false
  };

  function _esc(s) {
    if (typeof global.esc === 'function') return global.esc(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c;
    });
  }

  function _currentTheme() {
    if (global.state && global.state.settings && global.state.settings.theme) {
      return global.state.settings.theme;
    }
    if (typeof document !== 'undefined') {
      return document.documentElement.getAttribute('data-theme') || 'light';
    }
    return 'light';
  }

  function _ensureUiKitScreen() {
    if (typeof document === 'undefined') return null;
    var el = document.getElementById('screen-ui-kit');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'screen-ui-kit';
    el.className = 'screen uk-screen';
    el.innerHTML =
      '<header class="header uk-header">' +
        '<button type="button" class="icon-btn ghost uk-icon-btn" data-click=\'[["goDetailBack"]]\' aria-label="Назад"><svg class="ico"><use href="#i-arrow-left"/></svg></button>' +
        '<h1 class="uk-head-title">UI Kit · Дизайн-система</h1>' +
        '<button type="button" class="icon-btn ghost uk-icon-btn" data-click=\'[["goHome"]]\' aria-label="На главную"><svg class="ico"><use href="#i-home"/></svg></button>' +
      '</header>' +
      '<main id="ui-kit-body" class="uk-body"></main>';
    var nav = document.getElementById('nav');
    if (nav && nav.parentNode) {
      nav.parentNode.insertBefore(el, nav);
    } else if (document.body) {
      document.body.appendChild(el);
    }
    return el;
  }

  function _renderThemeSection(curTheme) {
    var themes = [
      { id: 'light', label: 'Светлая' },
      { id: 'dark', label: 'Тёмная' },
      { id: 'auto', label: 'Авто' },
      { id: 'mono', label: 'Чёрно-белая' }
    ];
    var swatches = [
      { name: 'Фон', token: '--bg', cls: 'uk-sw-bg' },
      { name: 'Карточка', token: '--surface-1', cls: 'uk-sw-s1' },
      { name: 'Второй слой', token: '--surface-2', cls: 'uk-sw-s2' },
      { name: 'Текст 1', token: '--text-1', cls: 'uk-sw-t1' },
      { name: 'Текст 2', token: '--text-2', cls: 'uk-sw-t2' },
      { name: 'Текст 3', token: '--text-3', cls: 'uk-sw-t3' },
      { name: 'Золото', token: '--gold', cls: 'uk-sw-gold' },
      { name: 'Золото текст', token: '--gold-fg', cls: 'uk-sw-gold-fg' },
      { name: 'Рамка мягкая', token: '--border-subtle', cls: 'uk-sw-bs', borderOnly: true },
      { name: 'Рамка чёткая', token: '--border-strong', cls: 'uk-sw-bst', borderOnly: true },
      { name: 'Успех', token: '--success-text', cls: 'uk-sw-ok' },
      { name: 'Внимание', token: '--danger-text', cls: 'uk-sw-err' }
    ];

    return '<section class="uk-section" aria-labelledby="uk-sec-themes">' +
      '<div class="uk-card uk-hero-strip">' +
        '<div class="uk-hero-top">' +
          '<span class="uk-pill-badge">ТЗ-6 · Эталон P1</span>' +
          '<span class="uk-t-caption uk-tabular">AA контраст · ≥44px касания</span>' +
        '</div>' +
        '<p class="uk-t-body-s uk-muted uk-no-margin">Живая витрина токенов Light, Dark и Mono. Переключите тему ниже, чтобы проверить все поверхности и контролы.</p>' +
      '</div>' +
      '<div class="uk-sec-head">' +
        '<h2 id="uk-sec-themes" class="uk-sec-title">1. Темы и цветовые токены</h2>' +
        '<p class="uk-sec-sub">Авто — как в настройках телефона</p>' +
      '</div>' +
      '<div class="uk-seg uk-seg-4" role="group" aria-label="Выбор темы UI Kit">' +
        themes.map(function (t) {
          var active = curTheme === t.id;
          return '<button type="button" class="uk-seg-btn' + (active ? ' is-active' : '') + '" aria-pressed="' + (active ? 'true' : 'false') + '" data-click=\'[["setUiKitTheme","' + t.id + '"]]\'>' + _esc(t.label) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="uk-swatch-grid">' +
        swatches.map(function (sw) {
          return '<div class="uk-swatch">' +
            '<span class="uk-swatch-chip ' + sw.cls + (sw.borderOnly ? ' is-outline' : '') + '" aria-hidden="true"></span>' +
            '<div class="uk-swatch-name">' + _esc(sw.name) + '</div>' +
            '<div class="uk-swatch-token">' + _esc(sw.token) + '</div>' +
          '</div>';
        }).join('') +
      '</div>' +
    '</section>';
  }

  function _renderTypographySection() {
    var rows = [
      { cls: 'uk-t-display', label: 'Display · 32 / 40', sample: 'Аль-Фатиха' },
      { cls: 'uk-t-headline', label: 'Headline · 24 / 32', sample: 'Коран и Сунна' },
      { cls: 'uk-t-title', label: 'Title · 20 / 28', sample: 'Тафсир Ибн Касира' },
      { cls: 'uk-t-title-s', label: 'Header Title · 17 / 24', sample: 'Сура 2 · Аль-Бакара' },
      { cls: 'uk-t-body-lg', label: 'Ayah Translation · 18 / 28', sample: 'Хвала Аллаху, Господу миров' },
      { cls: 'uk-t-tafsir', label: 'Tafsir RU · 17 / 30 (64ch)', sample: 'В этом аяте содержится указание на милость и величие Творца.' },
      { cls: 'uk-t-body', label: 'Body · 16 / 24', sample: 'Базовый текст списков и карточек интерфейса' },
      { cls: 'uk-t-body-s', label: 'Body S · 14 / 20', sample: 'Вспомогательный текст и описания настроек' },
      { cls: 'uk-t-label', label: 'Label · 13 / 18', sample: 'Подпись метаданных и источника' },
      { cls: 'uk-t-caption', label: 'Caption · 12 / 16 (минимум)', sample: 'Минимальный разрешённый кегль системы' }
    ];
    return '<section class="uk-section" aria-labelledby="uk-sec-type">' +
      '<div class="uk-sec-head">' +
        '<h2 id="uk-sec-type" class="uk-sec-title">2. Типографика и числа</h2>' +
        '<p class="uk-sec-sub">Минимальный кегль 12px · tabular-nums для счётчиков и времени</p>' +
      '</div>' +
      '<div class="uk-card uk-type-card">' +
        rows.map(function (r) {
          return '<div class="uk-type-row">' +
            '<div class="uk-type-meta">' + _esc(r.label) + '</div>' +
            '<div class="' + r.cls + '">' + _esc(r.sample) + '</div>' +
          '</div>';
        }).join('') +
        '<div class="uk-type-row">' +
          '<div class="uk-type-meta">Arabic RTL · line-height 2.1</div>' +
          '<div class="uk-t-ar ar-font" dir="rtl" lang="ar">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>' +
        '</div>' +
        '<div class="uk-num-bar uk-tabular">' +
          '<span>Счёт: <b>1 284</b></span>' +
          '<span>Время: <b>00:45</b></span>' +
          '<span>Ссылка: <b>17:45</b></span>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function _renderChromeSection() {
    var navTabs = [
      { id: 'dashboard', label: 'Главная', ico: '#i-home' },
      { id: 'quran', label: 'Коран', ico: '#i-book' },
      { id: 'path', label: 'Путь', ico: '#i-compass' },
      { id: 'library', label: 'Библиотека', ico: '#i-library' },
      { id: 'tasbih', label: 'Тасбих', ico: '#i-misbaha' }
    ];
    return '<section class="uk-section" aria-labelledby="uk-sec-chrome">' +
      '<div class="uk-sec-head">' +
        '<h2 id="uk-sec-chrome" class="uk-sec-title">3. Шапка 56px и нижняя навигация 64px</h2>' +
        '<p class="uk-sec-sub">Сплошной фон без blur, кнопки 44×44, все подписи видны без обрезки</p>' +
      '</div>' +
      '<div class="uk-card uk-chrome-demo">' +
        '<div class="uk-demo-header">' +
          '<button type="button" class="uk-icon-btn" aria-label="Демо назад" data-click=\'[["showUiKitToastDemo","Кнопка шапки 44×44"]]\'><svg class="ico"><use href="#i-arrow-left"/></svg></button>' +
          '<span class="uk-head-title">Сура 2 · Аль-Бакара</span>' +
          '<button type="button" class="uk-icon-btn" aria-label="Демо поиск" data-click=\'[["showUiKitToastDemo","Поиск шапки 44×44"]]\'><svg class="ico"><use href="#i-search"/></svg></button>' +
        '</div>' +
        '<div class="uk-demo-nav" role="tablist" aria-label="Эталон нижней панели">' +
          navTabs.map(function (tab) {
            var active = _ukState.activeNavTab === tab.id;
            return '<button type="button" role="tab" aria-selected="' + (active ? 'true' : 'false') + '" class="uk-demo-nav-btn' + (active ? ' is-active' : '') + '" data-click=\'[["setUiKitNavDemo","' + tab.id + '"]]\'>' +
              '<span class="uk-nav-indicator" aria-hidden="true"></span>' +
              '<svg class="ico" aria-hidden="true"><use href="' + tab.ico + '"/></svg>' +
              '<span class="uk-nav-label">' + _esc(tab.label) + '</span>' +
            '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function _renderButtonsSection() {
    return '<section class="uk-section" aria-labelledby="uk-sec-btns">' +
      '<div class="uk-sec-head">' +
        '<h2 id="uk-sec-btns" class="uk-sec-title">4. Кнопки и 4 состояния</h2>' +
        '<p class="uk-sec-sub">Primary 52px (r=16), Secondary / Text / Danger ≥44px · Default · Pressed · Loading · Disabled</p>' +
      '</div>' +
      '<div class="uk-card uk-stack">' +
        '<div class="uk-btn-grid-2">' +
          '<button type="button" class="uk-btn uk-btn-primary" data-click=\'[["showUiKitToastDemo","Primary нажата"]]\'>По умолчанию</button>' +
          '<button type="button" class="uk-btn uk-btn-primary is-pressed" data-click=\'[["showUiKitToastDemo","Pressed состояние"]]\'>Pressed</button>' +
          '<button type="button" class="uk-btn uk-btn-primary is-loading" aria-busy="true" data-click=\'[["showUiKitToastDemo","Идёт загрузка…"]]\'><span class="uk-spinner" aria-hidden="true"></span><span>Загрузка…</span></button>' +
          '<button type="button" class="uk-btn uk-btn-primary" disabled>Неактивна</button>' +
        '</div>' +
        '<div class="uk-btn-grid-3">' +
          '<button type="button" class="uk-btn uk-btn-secondary" data-click=\'[["showUiKitToastDemo","Secondary 44px"]]\'>Вторичная</button>' +
          '<button type="button" class="uk-btn uk-btn-text" data-click=\'[["showUiKitToastDemo","Text кнопка"]]\'>Текстовая</button>' +
          '<button type="button" class="uk-btn uk-btn-danger" data-click=\'[["showUiKitToastDemo","Danger действие"]]\'>Опасная</button>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function _renderCardAndListSection() {
    return '<section class="uk-section" aria-labelledby="uk-sec-lists">' +
      '<div class="uk-sec-head">' +
        '<h2 id="uk-sec-lists" class="uk-sec-title">5. Карточка Surface 1 и строки ≥56px</h2>' +
        '<p class="uk-sec-sub">Радиус 16px, тонкая граница border-subtle, переключатель 52×32</p>' +
      '</div>' +
      '<div class="uk-card uk-list-card">' +
        '<button type="button" class="uk-list-row" data-click=\'[["showUiKitToastDemo","Открыта сура 1"]]\'>' +
          '<span class="uk-row-badge uk-tabular">1</span>' +
          '<span class="uk-row-main">' +
            '<span class="uk-t-body uk-fw-med">Аль-Фатиха · Открывающая</span>' +
            '<span class="uk-t-body-s uk-muted">Мекканская · 7 аятов</span>' +
          '</span>' +
          '<span class="uk-row-ar ar-font" dir="rtl" lang="ar">الفاتحة</span>' +
        '</button>' +
        '<div class="uk-row-static">' +
          '<span class="uk-row-main">' +
            '<span class="uk-t-body uk-fw-med">Переключатель (52×32)</span>' +
            '<span class="uk-t-body-s uk-muted">Состояние: ' + (_ukState.toggleOn ? 'Включено' : 'Выключено') + '</span>' +
          '</span>' +
          '<label class="uk-toggle">' +
            '<input type="checkbox"' + (_ukState.toggleOn ? ' checked' : '') + ' aria-label="Демо переключатель ТЗ-6" data-change=\'[["toggleUiKitToggleDemo",{"$":"checked"}]]\'>' +
            '<span class="uk-toggle-track" aria-hidden="true"><span class="uk-toggle-thumb"></span></span>' +
          '</label>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function _renderControlsSection() {
    var sizes = [
      { s: 0.85, label: 'Мелкий' },
      { s: 1, label: 'Обычный' },
      { s: 1.2, label: 'Крупный' },
      { s: 1.45, label: 'Очень крупный' }
    ];
    var chips = [
      { id: 'all', label: 'Все' },
      { id: 'surah', label: 'Суры' },
      { id: 'juz30', label: 'Джуз Амма' },
      { id: 'ruqyah', label: 'Рукья' }
    ];
    var samplePx = Math.round(26 * _ukState.arSize);

    return '<section class="uk-section" aria-labelledby="uk-sec-ctrl">' +
      '<div class="uk-sec-head">' +
        '<h2 id="uk-sec-ctrl" class="uk-sec-title">6. Сегменты, чипсы и модальные листы</h2>' +
        '<p class="uk-sec-sub">Симметричная сетка ≥44px · оверлеи без backdrop-filter</p>' +
      '</div>' +
      '<div class="uk-card uk-stack">' +
        '<div class="uk-t-label uk-muted">Размер арабского текста</div>' +
        '<div class="uk-seg uk-seg-4" role="group" aria-label="Размер арабского шрифта">' +
          sizes.map(function (it) {
            var active = _ukState.arSize === it.s;
            return '<button type="button" class="uk-seg-btn' + (active ? ' is-active' : '') + '" aria-pressed="' + (active ? 'true' : 'false') + '" data-click=\'[["setUiKitArSize",' + it.s + ']]\'>' + _esc(it.label) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="uk-ar-preview ar-font" dir="rtl" lang="ar" style="font-size:' + samplePx + 'px">قُلْ هُوَ اللَّهُ أَحَدٌ</div>' +
        '<div class="uk-t-label uk-muted">Фильтр-чипсы (min-height: 44px)</div>' +
        '<div class="uk-chips" role="group" aria-label="Демо чипсы">' +
          chips.map(function (ch) {
            var active = _ukState.activeChip === ch.id;
            return '<button type="button" class="uk-chip' + (active ? ' is-active' : '') + '" aria-pressed="' + (active ? 'true' : 'false') + '" data-click=\'[["toggleUiKitChipDemo","' + ch.id + '"]]\'>' + _esc(ch.label) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="uk-btn-grid-3">' +
          '<button type="button" class="uk-btn uk-btn-secondary" data-click=\'[["openUiKitSheetDemo"]]\'>Bottom Sheet</button>' +
          '<button type="button" class="uk-btn uk-btn-secondary" data-click=\'[["openUiKitModalDemo"]]\'>Диалог</button>' +
          '<button type="button" class="uk-btn uk-btn-secondary" data-click=\'[["showUiKitToastDemo","Настройка сохранена"]]\'>Toast 44px</button>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function _renderEmptyAndSkeletonSection() {
    return '<section class="uk-section" aria-labelledby="uk-sec-states">' +
      '<div class="uk-sec-head">' +
        '<h2 id="uk-sec-states" class="uk-sec-title">7. Пустое состояние, ошибка и Skeleton</h2>' +
        '<p class="uk-sec-sub">Уважает prefers-reduced-motion</p>' +
      '</div>' +
      '<div class="uk-grid-2">' +
        '<div class="uk-card uk-empty-card">' +
          '<svg class="uk-empty-ico" aria-hidden="true"><use href="#i-book"/></svg>' +
          '<div class="uk-t-body uk-fw-semi">Пока нет закладок</div>' +
          '<p class="uk-t-body-s uk-muted uk-no-margin">Сохраняйте нужные аяты, чтобы быстро возвращаться к чтению.</p>' +
          '<button type="button" class="uk-btn uk-btn-secondary" data-click=\'[["showUiKitToastDemo","Переход к списку сур"]]\'>Открыть Коран</button>' +
        '</div>' +
        '<div class="uk-card uk-skel-card" aria-label="Загрузка карточки">' +
          '<div class="uk-skel-line uk-skel-w50"></div>' +
          '<div class="uk-skel-line uk-skel-w90"></div>' +
          '<div class="uk-skel-line uk-skel-w75"></div>' +
          '<div class="uk-skel-line uk-skel-w40"></div>' +
        '</div>' +
      '</div>' +
      '<div class="error-state" role="alert" style="margin-top:12px;">' +
        '<div class="es-icon" aria-hidden="true"><svg class="ico ico-lg"><use href="#i-info"/></svg></div>' +
        '<div class="es-title">Не удалось загрузить аудио</div>' +
        '<div class="es-sub">Проверьте подключение к сети и попробуйте снова.</div>' +
        '<div class="es-actions"><button type="button" class="btn secondary btn-inline" data-click=\'[["showUiKitToastDemo","Повторная попытка…"]]\'>Повторить</button></div>' +
      '</div>' +
    '</section>';
  }

  function _renderAyahAndTafsirSection() {
    var sampleCitation = 'См. подробнее в аяте (2:255) и (2:259), а также сура «Аль-Исра», 17:45.';
    var renderedCitation = (typeof global.IqraTafsirRefs !== 'undefined' && typeof global.IqraTafsirRefs.renderTextWithCitations === 'function')
      ? global.IqraTafsirRefs.renderTextWithCitations(sampleCitation, { lang: 'ru' })
      : ((typeof global.formatTafsirText === 'function') ? global.formatTafsirText(sampleCitation) : _esc(sampleCitation));

    return '<section class="uk-section" aria-labelledby="uk-sec-quran">' +
      '<div class="uk-sec-head">' +
        '<h2 id="uk-sec-quran" class="uk-sec-title">8. Эталон карточки аята, тафсира и возврата</h2>' +
        '<p class="uk-sec-sub">Кружок 32px · раскрытие транскрипции 48px · 4+1 действий · ссылки R1–R2</p>' +
      '</div>' +
      '<article class="uk-card uk-ayah-card">' +
        '<div class="uk-ayah-top">' +
          '<span class="uk-ayah-badge uk-tabular">1</span>' +
          '<div class="uk-ayah-actions" role="group" aria-label="Действия с аятом">' +
            '<button type="button" class="uk-icon-btn" aria-label="Слушать аят" data-click=\'[["showUiKitToastDemo","Аудио аята"]]\'><svg class="ico"><use href="#i-play"/></svg></button>' +
            '<button type="button" class="uk-icon-btn" aria-label="В закладки" data-click=\'[["showUiKitToastDemo","Аят добавлен в метки"]]\'><svg class="ico"><use href="#i-bookmark"/></svg></button>' +
            '<button type="button" class="uk-icon-btn" aria-label="Копировать аят" data-click=\'[["showUiKitToastDemo","Аят скопирован"]]\'><svg class="ico"><use href="#i-copy"/></svg></button>' +
            '<button type="button" class="uk-icon-btn" aria-label="Поделиться аятом" data-click=\'[["showUiKitToastDemo","Поделиться аятом"]]\'><svg class="ico"><use href="#i-share"/></svg></button>' +
            '<button type="button" class="uk-icon-btn" aria-label="Ещё" data-click=\'[["openUiKitSheetDemo"]]\'><svg class="ico"><use href="#i-info"/></svg></button>' +
          '</div>' +
        '</div>' +
        '<div class="uk-ayah-ar ar-font" dir="rtl" lang="ar">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>' +
        '<details class="uk-tr-disclosure"' + (_ukState.trOpen ? ' open' : '') + '>' +
          '<summary class="uk-tr-summary" data-click=\'[["toggleUiKitTrDemo"]]\'>Транскрипция (для изучающих чтение)</summary>' +
          '<div class="uk-t-body-s uk-muted uk-tr-body">Бисми-Лляхи-р-Рахмани-р-Рахим</div>' +
        '</details>' +
        '<div class="uk-t-body-lg">Во имя Аллаха, Милостивого, Милосердного.</div>' +
        '<div class="uk-tafsir-box">' +
          '<div class="uk-seg uk-seg-2" role="tablist" aria-label="Язык тафсира">' +
            '<button type="button" role="tab" aria-selected="' + (_ukState.tafsirTab === 'ru' ? 'true' : 'false') + '" class="uk-seg-btn' + (_ukState.tafsirTab === 'ru' ? ' is-active' : '') + '" data-click=\'[["setUiKitTafsirTab","ru"]]\'>Ибн Касир (Русский)</button>' +
            '<button type="button" role="tab" aria-selected="' + (_ukState.tafsirTab === 'ar' ? 'true' : 'false') + '" class="uk-seg-btn' + (_ukState.tafsirTab === 'ar' ? ' is-active' : '') + '" data-click=\'[["setUiKitTafsirTab","ar"]]\'>Ибн Касир (Арабский)</button>' +
          '</div>' +
          (_ukState.tafsirTab === 'ru'
            ? '<p class="uk-t-tafsir uk-tafsir-copy">' + renderedCitation + '</p>'
            : '<p class="uk-t-tafsir-ar ar-font" dir="rtl" lang="ar">تفسير ابن كثير رحمه الله: البسملة افتتاح كل أمر ذي بال مع الإشارة إلى آيات الكرسي والإسراء.</p>') +
        '</div>' +
        '<div class="tafsir-return-banner uk-banner-demo">' +
          '<button type="button" class="trb-btn" data-click=\'[["showUiKitToastDemo","Возврат к тафсиру 2:255 на то же место"]]\'>← Тафсир · Аль-Бакара 2:255</button>' +
          '<button type="button" class="trb-close" aria-label="Скрыть плашку возврата" data-click=\'[["showUiKitToastDemo","Плашка скрыта"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
        '</div>' +
      '</article>' +
    '</section>';
  }

  function _renderIconsSection() {
    var icons = [
      { id: 'i-home', label: 'Главная' },
      { id: 'i-book', label: 'Коран / Книга' },
      { id: 'i-compass', label: 'Путь' },
      { id: 'i-library', label: 'Библиотека' },
      { id: 'i-misbaha', label: 'Тасбих' },
      { id: 'i-moon', label: 'Ночь' },
      { id: 'i-dua', label: 'Дуа' },
      { id: 'i-scroll', label: 'Свиток' },
      { id: 'i-flame', label: 'Серия' },
      { id: 'i-chart', label: 'Статистика' },
      { id: 'i-lightbulb', label: 'Подсказка' },
      { id: 'i-info', label: 'Справка' },
      { id: 'i-help', label: 'Помощь' },
      { id: 'i-shield', label: 'Защита' },
      { id: 'i-search', label: 'Поиск' },
      { id: 'i-settings', label: 'Настройки' },
      { id: 'i-star', label: 'Избранное' },
      { id: 'i-star-filled', label: 'В избранном' },
      { id: 'i-bookmark', label: 'Закладка' },
      { id: 'i-plus', label: 'Увеличить' },
      { id: 'i-minus', label: 'Уменьшить' },
      { id: 'i-check', label: 'Готово' },
      { id: 'i-x', label: 'Закрыть' },
      { id: 'i-arrow-left', label: 'Назад' },
      { id: 'i-arrow-right', label: 'Вперёд' },
      { id: 'i-chevron-left', label: 'Пред.' },
      { id: 'i-chevron-right', label: 'След.' },
      { id: 'i-rotate-ccw', label: 'Сброс' },
      { id: 'i-edit', label: 'Править' },
      { id: 'i-download', label: 'Скачать' },
      { id: 'i-upload', label: 'Экспорт' },
      { id: 'i-share', label: 'Поделиться' },
      { id: 'i-eye', label: 'Читать' },
      { id: 'i-copy', label: 'Копировать' },
      { id: 'i-play', label: 'Слушать' },
      { id: 'i-pause', label: 'Пауза' },
      { id: 'i-volume', label: 'Громкость' },
      { id: 'i-repeat', label: 'Повтор' },
      { id: 'i-vibrate', label: 'Вибрация' },
      { id: 'i-scroll-to-top', label: 'Наверх' }
    ];
    return '<section class="uk-section" aria-labelledby="uk-sec-icons">' +
      '<div class="uk-sec-head">' +
        '<h2 id="uk-sec-icons" class="uk-sec-title">9. Все иконки</h2>' +
        '<p class="uk-sec-sub">Единая сетка 24×24 · stroke-width 1.75 · круглые концы · 0 эмодзи</p>' +
      '</div>' +
      '<div class="uk-card">' +
        '<div class="uk-icons-grid" role="list">' +
          icons.map(function (ic) {
            return '<button type="button" class="uk-icon-tile" role="listitem" aria-label="' + _esc(ic.label + ' (' + ic.id + ')') + '" data-click=\'[["showUiKitToastDemo","Иконка #' + ic.id + ' · 24×24 · 1.75px"]]\'>' +
              '<svg class="ico" aria-hidden="true"><use href="#' + _esc(ic.id) + '"/></svg>' +
              '<span class="uk-icon-label">' + _esc(ic.label) + '</span>' +
            '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function renderUiKitScreen() {
    var screen = _ensureUiKitScreen();
    if (!screen) return;
    var body = document.getElementById('ui-kit-body');
    if (!body) return;
    var curTheme = _currentTheme();

    body.innerHTML =
      _renderThemeSection(curTheme) +
      _renderTypographySection() +
      _renderChromeSection() +
      _renderButtonsSection() +
      _renderCardAndListSection() +
      _renderControlsSection() +
      _renderEmptyAndSkeletonSection() +
      _renderAyahAndTafsirSection() +
      _renderIconsSection();
  }

  function setUiKitTheme(theme) {
    if (typeof global.setTheme === 'function') {
      global.setTheme(theme);
    } else if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme === 'auto' ? 'dark' : theme);
    }
    renderUiKitScreen();
  }

  function setUiKitArSize(val) {
    _ukState.arSize = parseFloat(val) || 1;
    renderUiKitScreen();
  }

  function setUiKitTafsirTab(tab) {
    _ukState.tafsirTab = tab === 'ar' ? 'ar' : 'ru';
    renderUiKitScreen();
  }

  function toggleUiKitToggleDemo(checked) {
    _ukState.toggleOn = !!checked;
    renderUiKitScreen();
  }

  function toggleUiKitChipDemo(chipId) {
    _ukState.activeChip = chipId || 'all';
    renderUiKitScreen();
  }

  function setUiKitNavDemo(tabId) {
    _ukState.activeNavTab = tabId || 'dashboard';
    renderUiKitScreen();
  }

  function toggleUiKitTrDemo() {
    _ukState.trOpen = !_ukState.trOpen;
  }

  function showUiKitToastDemo(msg) {
    if (typeof global.showMarkToast === 'function') {
      global.showMarkToast(msg || 'Готово');
    }
  }

  function openUiKitSheetDemo() {
    if (typeof global.showModal !== 'function') return;
    global.showModal(
      '<div class="sheet-handle" aria-hidden="true"></div>' +
      '<div class="modal-head">' +
        '<div>' +
          '<div class="modal-kicker">UI Kit · Bottom Sheet</div>' +
          '<div class="modal-title">Предпросмотр цитаты и перехода</div>' +
        '</div>' +
        '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
      '<div class="modal-body-pad">' +
        '<p class="muted-copy">Единый нижний лист: радиус 24px сверху, ручка свайпа, отступ снизу под safe-area и затемнение 55% без размытия.</p>' +
        '<button type="button" class="uk-btn uk-btn-primary" data-click=\'[["closeModal"]]\'>Понятно</button>' +
      '</div>',
      { variant: 'sheet' }
    );
  }

  function openUiKitModalDemo() {
    if (typeof global.showModal !== 'function') return;
    global.showModal(
      '<div class="modal-head">' +
        '<div>' +
          '<div class="modal-kicker">UI Kit · Dialog</div>' +
          '<div class="modal-title">Подтверждение действия</div>' +
        '</div>' +
        '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
      '<p class="muted-copy">Центрированное окно не шире 420px со скруглением 24px, внутренним полем 24px и чётким контрастом.</p>' +
      '<div class="uk-btn-grid-2">' +
        '<button type="button" class="uk-btn uk-btn-secondary" data-click=\'[["closeModal"]]\'>Отмена</button>' +
        '<button type="button" class="uk-btn uk-btn-primary" data-click=\'[["closeModal"],["showUiKitToastDemo","Подтверждено"]]\'>Подтвердить</button>' +
      '</div>',
      { className: 'uk-centered-modal' }
    );
  }

  function openUiKit() {
    renderUiKitScreen();
    if (typeof global.showScreen === 'function') {
      global.showScreen('screen-ui-kit');
    }
  }

  global.openUiKit = openUiKit;
  global.renderUiKitScreen = renderUiKitScreen;
  global.openUiKitSheetDemo = openUiKitSheetDemo;
  global.openUiKitModalDemo = openUiKitModalDemo;
  global.setUiKitTheme = setUiKitTheme;
  global.setUiKitArSize = setUiKitArSize;
  global.setUiKitTafsirTab = setUiKitTafsirTab;
  global.toggleUiKitToggleDemo = toggleUiKitToggleDemo;
  global.toggleUiKitChipDemo = toggleUiKitChipDemo;
  global.setUiKitNavDemo = setUiKitNavDemo;
  global.toggleUiKitTrDemo = toggleUiKitTrDemo;
  global.showUiKitToastDemo = showUiKitToastDemo;
})(typeof window !== 'undefined' ? window : globalThis);
