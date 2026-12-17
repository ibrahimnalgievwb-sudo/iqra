"use strict";

/* ============================================================
   ENTITLEMENTS.JS — Архитектура «Икра+» (ТЗ-7, этап M1)
   - Религиозное ядро (Коран, тафсир, хадисы, дуа, тасбих, Путь)
     бесплатно навсегда.
   - Продажи на данном этапе не открыты (статус: «В разработке»).
   - Данные пользователя при завершении любого доступа никогда не
     блокируются и не удаляются.
   - Серверные ключи подписи на клиенте не хранятся; клиент не
     выдаёт платные права самостоятельно.
   ============================================================ */

(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IqraEntitlements = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var COPY = Object.freeze({
    title: 'Икра+ — инструменты для вашего личного пути',
    subtitle: 'Коран, тафсир, хадисы и дуа остаются бесплатными навсегда. «Икра+» — это инструменты, которые помогают учить, планировать и записывать',
    trialNote: '14 дней бесплатно. Без карты. Само не продлится',
    expiredNote: 'Ваши записи и данные сохранены. Их можно смотреть и выгружать. Чтобы добавлять новые, продлите «Икра+»',
    grantOffer: 'Если сейчас тяжело оплатить, напишите — мы откроем доступ на 3 месяца без вопросов',
    salesPendingNotice: 'Продажи и оплата на данном этапе ещё не запущены: модуль проходит фикх-аудит и серверную подготовку. Все активные разделы приложения сейчас открыты бесплатно.'
  });

  var PLAN_TIERS = Object.freeze([
    Object.freeze({
      id: 'month',
      title: 'Месяц',
      priceRub: 199,
      priceLabel: '199 ₽',
      periodLabel: 'в месяц',
      recommended: false,
      autoRenewDefault: false,
      status: 'В разработке'
    }),
    Object.freeze({
      id: 'year',
      title: 'Год',
      priceRub: 1490,
      priceLabel: '1 490 ₽',
      periodLabel: 'в год (124 ₽/мес)',
      recommended: true,
      autoRenewDefault: false,
      status: 'В разработке'
    }),
    Object.freeze({
      id: 'family',
      title: 'Семья',
      priceRub: 2490,
      priceLabel: '2 490 ₽',
      periodLabel: 'в год · до 5 человек',
      recommended: false,
      autoRenewDefault: false,
      status: 'В разработке'
    }),
    Object.freeze({
      id: 'lifetime',
      title: 'Навсегда',
      priceRub: 3990,
      priceLabel: '3 990 ₽',
      periodLabel: 'единоразово',
      recommended: false,
      autoRenewDefault: false,
      status: 'В разработке'
    })
  ]);

  var TOOL_ITEMS = Object.freeze([
    Object.freeze({
      id: 'hifz',
      title: 'Хифз',
      description: 'Учите наизусть и повторяйте вовремя. Списки, суточная норма, проверка по памяти, повторения по расписанию',
      status: 'В разработке'
    }),
    Object.freeze({
      id: 'diary',
      title: 'Дневник',
      description: 'Только для вас. Записи шифруются на вашем устройстве — мы не можем их прочитать',
      status: 'В разработке'
    }),
    Object.freeze({
      id: 'planner',
      title: 'Планировщик',
      description: 'Календарь по Григорианскому и Хиджри, учёт када, планы чтения Корана',
      status: 'В разработке'
    }),
    Object.freeze({
      id: 'progress',
      title: 'Прогресс',
      description: 'Видите свой путь: аяты, страницы, время. Без очков, серий и сравнения с другими',
      status: 'В разработке'
    }),
    Object.freeze({
      id: 'reminders',
      title: 'Напоминания',
      description: 'Свои расписания для повторений, дневника и чтения. Тихие часы и откладывание',
      status: 'В разработке'
    }),
    Object.freeze({
      id: 'cloud',
      title: 'Облако',
      description: 'Копия данных, синхронизация между устройствами и точки восстановления за 30 дней',
      status: 'В разработке'
    })
  ]);

  var FAQ_ITEMS = Object.freeze([
    Object.freeze({
      q: 'Что остаётся бесплатным навсегда?',
      a: 'Священный Коран (114 сур, усманийская графика, таджвид и переводы), тафсир Ибн Касира, сборники хадисов, дуа, тасбих, ночное чтение и Умная книга («Путь») полностью бесплатны без ограничений.'
    }),
    Object.freeze({
      q: 'Что даёт подписка «Икра+»?',
      a: 'Дополнительные программные инструменты для личной практики: расширенный тренажёр Хифза, зашифрованный дневник, планировщик, спокойную статистику, гибкие расписания и собственное облачное резервирование. Сейчас все они в подготовке.'
    }),
    Object.freeze({
      q: 'Как работает пробный период?',
      a: 'Планируется 14 дней бесплатно после подтверждения электронной почты без привязки банковской карты. По завершении пробного периода платный доступ закрывается автоматически — без неожиданных списаний.'
    }),
    Object.freeze({
      q: 'Как отключить продление?',
      a: 'Автопродление по умолчанию всегда выключено (галочка снята до оплаты, в соответствии с 376-ФЗ). Если вы включите его вручную, отключить можно в один тап в разделе «Мой план».'
    }),
    Object.freeze({
      q: 'Что будет с моими данными после окончания тарифа?',
      a: 'Все закладки, дневник, записи и статистика сохраняются. Их можно свободно просматривать и экспортировать в файл в любой момент — данные никогда не удаляются и не блокируются.'
    }),
    Object.freeze({
      q: 'Как вернуть деньги?',
      a: 'Правила возврата через платёжного провайдера и чеки «Мой налог» / онлайн-кассы публикуются в разделе условий до открытия приёма платежей.'
    }),
    Object.freeze({
      q: 'Безопасно ли хранятся записи?',
      a: 'Личные записи и настройки хранятся локально в вашем браузере и IndexedDB. Для будущего облака предусмотрено сквозное шифрование на устройстве перед отправкой.'
    }),
    Object.freeze({
      q: 'Можно ли пользоваться на нескольких устройствах?',
      a: 'Синхронизация через собственный сервер войдёт в модуль облачного бэкапа. Сейчас перенос доступен через локальный файл копии JSON или Облачный сейф с предупреждением о безопасности.'
    }),
    Object.freeze({
      q: 'Как работает семейный тариф?',
      a: 'Владелец сможет пригласить до 4 близких по ссылке (итого до 5 человек). У каждого участника будет собственный аккаунт, ключ и приватные данные — владелец не видит чужие записи.'
    }),
    Object.freeze({
      q: 'Есть ли скидки или помощь с оплатой?',
      a: 'Помимо годового тарифа со скидкой, после запуска биллинга предусмотрена программа «доступ по просьбе» на 3 месяца без документов и лишних вопросов.'
    })
  ]);

  var LIFECYCLE_STATES = Object.freeze([
    'none', 'trial_14d', 'active', 'expiring', 'grace_7d',
    'expired', 'canceled', 'refunded', 'gift', 'grant', 'family_member'
  ]);

  var FORBIDDEN_COPY = Object.freeze([
    'последний шанс',
    'осталось',
    'только сегодня',
    'получите награду',
    'не упустите',
    'все умные люди'
  ]);

  var ALLOWED_EVENTS = Object.freeze([
    'premium_view',
    'premium_tool_open',
    'premium_faq_open',
    'grant_info_view',
    'trial_start',
    'checkout_start',
    'purchase_success',
    'autorenew_on',
    'autorenew_off',
    'cancel',
    'refund_request',
    'grant_request',
    'promo_applied'
  ]);

  function hasForbiddenCopy(text) {
    var lower = String(text || '').toLowerCase();
    for (var i = 0; i < FORBIDDEN_COPY.length; i++) {
      if (lower.indexOf(FORBIDDEN_COPY[i]) !== -1) {
        return FORBIDDEN_COPY[i];
      }
    }
    return null;
  }

  function isSalesOpen() {
    return false;
  }

  function parseEntitlementTokenShape(token, nowSec) {
    if (!token || typeof token !== 'object') {
      return { valid: false, reason: 'missing', offlineValid: false, expired: false, payload: null };
    }
    var sub = typeof token.sub === 'string' ? token.sub.trim() : '';
    var plan = typeof token.plan === 'string' ? token.plan.trim() : '';
    var jti = typeof token.jti === 'string' ? token.jti.trim() : '';
    var sig = typeof token.sig === 'string' ? token.sig.trim() : '';
    var features = Array.isArray(token.features) ? token.features.filter(function (x) { return typeof x === 'string' && x; }) : [];
    var exp = Number(token.exp);
    var iat = Number(token.iat);

    if (!sub || !plan || !jti || !sig || !Number.isFinite(exp) || !Number.isFinite(iat)) {
      return { valid: false, reason: 'malformed', offlineValid: false, expired: false, payload: null };
    }
    if (exp - iat > 14 * 86400) {
      return { valid: false, reason: 'ttl_exceeded', offlineValid: false, expired: false, payload: null };
    }

    var ts = typeof nowSec === 'number' && Number.isFinite(nowSec) ? nowSec : Math.floor(Date.now() / 1000);
    var isExpired = ts >= exp;
    return {
      valid: !isExpired,
      reason: isExpired ? 'expired' : 'shape_ok',
      offlineValid: !isExpired,
      expired: isExpired,
      payload: Object.freeze({
        sub: sub,
        plan: plan,
        features: Object.freeze(features),
        exp: exp,
        iat: iat,
        jti: jti,
        dev: !!token.dev
      })
    };
  }

  function getPlanSummary(token) {
    var parsed = token ? parseEntitlementTokenShape(token) : null;
    if (parsed && parsed.valid && parsed.payload) {
      return {
        tierLabel: parsed.payload.dev ? 'Разработчик (сервер)' : 'Икра+',
        state: 'active',
        salesOpen: isSalesOpen(),
        dev: parsed.payload.dev,
        dataLocked: false
      };
    }
    if (parsed && parsed.expired) {
      return {
        tierLabel: 'Бесплатно навсегда',
        state: 'expired',
        salesOpen: isSalesOpen(),
        dev: false,
        dataLocked: false,
        message: COPY.expiredNote
      };
    }
    return {
      tierLabel: 'Бесплатно навсегда',
      state: 'none',
      salesOpen: isSalesOpen(),
      dev: false,
      dataLocked: false
    };
  }

  function canExportOrReadUserData() {
    return true;
  }

  function trackMonetizationEvent(eventName, props) {
    if (ALLOWED_EVENTS.indexOf(eventName) === -1) return false;
    if (typeof navigator !== 'undefined' && (navigator.doNotTrack === '1' || navigator.doNotTrack === 'yes')) {
      return false;
    }
    if (typeof IqraDevAccess !== 'undefined' && typeof IqraDevAccess.isAnalyticsExcluded === 'function' && IqraDevAccess.isAnalyticsExcluded()) {
      return false;
    }
    if (typeof trackUmamiEvent === 'function') {
      var safeProps = {};
      if (props && typeof props === 'object') {
        if (typeof props.tier === 'string') safeProps.tier = props.tier;
        if (typeof props.tool === 'string') safeProps.tool = props.tool;
      }
      trackUmamiEvent(eventName, safeProps);
      return true;
    }
    return false;
  }

  return Object.freeze({
    COPY: COPY,
    PLAN_TIERS: PLAN_TIERS,
    TOOL_ITEMS: TOOL_ITEMS,
    FAQ_ITEMS: FAQ_ITEMS,
    LIFECYCLE_STATES: LIFECYCLE_STATES,
    FORBIDDEN_COPY: FORBIDDEN_COPY,
    ALLOWED_EVENTS: ALLOWED_EVENTS,
    hasForbiddenCopy: hasForbiddenCopy,
    isSalesOpen: isSalesOpen,
    parseEntitlementTokenShape: parseEntitlementTokenShape,
    getPlanSummary: getPlanSummary,
    canExportOrReadUserData: canExportOrReadUserData,
    trackMonetizationEvent: trackMonetizationEvent
  });
});
