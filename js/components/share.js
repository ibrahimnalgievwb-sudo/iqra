"use strict";

/* ============================================================
   SHARE.JS — Звёздочки/избранное, шеринг, премиум-карточка репоста
   Проект «Икра» · v479
   ============================================================ */

function _getCanvasArFont() {
  var f = 'uthmanic';
  try {
    if (typeof state !== 'undefined' && state && state.settings && state.settings.arFont) {
      f = state.settings.arFont;
    } else if (typeof document !== 'undefined' && document.documentElement) {
      f = document.documentElement.getAttribute('data-ar-font') || 'uthmanic';
    }
  } catch (e) {}
  if (f === 'amiri') return '"Amiri Quran", "Noto Naskh Arabic", serif';
  if (f === 'noto') return '"Noto Naskh Arabic", "Amiri Quran", serif';
  return '"UthmanicHafs", "Amiri Quran", "Noto Naskh Arabic", serif';
}
function _fmtCanvasAr(s) {
  return (typeof formatArDisplay === 'function') ? formatArDisplay(s) : s;
}

function _pulseStarEl(el) {
  if (!el || !el.classList) return;
  el.classList.remove('is-popping');
  try { void el.offsetWidth; } catch (e) {}
  el.classList.add('is-popping');
  setTimeout(function () {
    if (el && el.classList) el.classList.remove('is-popping');
  }, 220);
}

function starClick(event, id, list) {
  if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
  toggleFavorite(id);
  if (list === 'quran') renderQuranList();
  else if (list === 'dua') renderDuaList();
  else if (list === 'hadith') renderHadithList();
  else if (list === 'favorites') renderProgressFavorites();
  else if (list === 'mine' && typeof renderLibraryMineList === 'function') renderLibraryMineList();
  if (typeof _activeLibraryTab !== 'undefined' && _activeLibraryTab === 'mine' && list !== 'mine' && typeof renderLibraryMineList === 'function') {
    renderLibraryMineList();
  }
  if (typeof document !== 'undefined') {
    var safeId = String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    var btn = safeId ? document.querySelector('[data-anchor$="-card-' + safeId + '"] .star-btn') : null;
    _pulseStarEl(btn || (event && event.currentTarget));
  }
}

function detailStarClick() {
  var qDet = document.getElementById('screen-quran-detail');
  var dDet = document.getElementById('screen-dua-detail');
  var hDet = document.getElementById('screen-hadith-detail');
  if (qDet && qDet.classList.contains('active') && activeQuranId) {
    toggleFavorite(activeQuranId);
    openQuran(activeQuranId);
    if (typeof quranFilter !== 'undefined' && quranFilter === 'mine' && typeof renderQuranList === 'function') renderQuranList();
    _pulseStarEl(document.getElementById('quran-detail-star'));
  } else if (dDet && dDet.classList.contains('active') && activeDuaId) {
    toggleFavorite(activeDuaId);
    openDua(activeDuaId);
    if (typeof _activeLibraryTab !== 'undefined' && _activeLibraryTab === 'mine' && typeof renderLibraryMineList === 'function') renderLibraryMineList();
    _pulseStarEl(document.getElementById('dua-detail-star'));
  } else if (hDet && hDet.classList.contains('active') && activeHadithId) {
    toggleFavorite(activeHadithId);
    openHadith(activeHadithId);
    if (typeof _activeLibraryTab !== 'undefined' && _activeLibraryTab === 'mine' && typeof renderLibraryMineList === 'function') renderLibraryMineList();
    _pulseStarEl(document.getElementById('hadith-detail-star'));
  }
}

function openFavorites() {
  progTab = 'favorites';
  switchTab('cal');
}

function _shareAppUrl() {
  if (typeof getAppShareUrl === 'function') {
    var dyn = getAppShareUrl();
    if (dyn && dyn !== './') return dyn;
  }
  if (typeof APP_URL === 'string' && APP_URL && APP_URL !== './') return APP_URL;
  if (typeof getIqraBaseUrl === 'function') {
    var b = getIqraBaseUrl();
    if (b && b !== './') return b;
  }
  return '';
}

function _buildDeepShareUrl(routePath) {
  var base = getCanonicalShareAppUrl().replace(/#.*$/, '');
  if (base && base.charAt(base.length - 1) !== '/') base += '/';
  if (!routePath) return base || 'https://e-iqra.ru/';
  var clean = routePath.charAt(0) === '/' ? routePath : ('/' + routePath);
  return (base || 'https://e-iqra.ru/') + '#' + clean;
}

function buildShareText(item) {
  var parts = [];
  if (item.title) parts.push(item.title);
  if (item.subtitle) parts.push(item.subtitle);
  if (item.arabic) parts.push(item.arabic);
  if (item.transcription) parts.push(item.transcription);
  if (item.translation) {
    var trn = String(item.translation).trim().replace(/^[«"“]+|[»"”]+$/g, '');
    parts.push('«' + trn + '»');
  }
  if (item.source) parts.push('Источник: ' + item.source);
  var shareUrl = _shareAppUrl();
  if (shareUrl) {
    parts.push('— Iqra | Читай · Коран и Сунна\n' + shareUrl);
  } else {
    parts.push('— Iqra | Читай · Коран и Сунна');
  }
  return parts.join('\n\n');
}

function buildShareTextSurah(item) {
  var ayahs = parseAyahs(item);
  if (!ayahs.length) return buildShareText(item);
  var parts = [];
  /* Басмала по единогласному мнению ученых пишется только в начале сур (кроме суры 9 Ат-Тауба) */
  if (item.bismillah && item.id !== 'q9' && item.number !== 9) {
    parts.push(item.bismillah.arabic);
  }
  ayahs.forEach(function(a) {
    var block = [];
    if (a.ar) block.push(a.ar);
    if (a.tr) block.push(a.tr);
    if (a.trn) {
      var trn = String(a.trn).trim().replace(/^[«"“]+|[»"”]+$/g, '');
      block.push('«' + trn + '»');
    }
    if (block.length) parts.push(block.join('\n'));
  });
  var label = item.type === 'surah' ? ('Сура «' + item.title + '» · аяты 1–' + ayahs.length) : (item.title || 'Коран') + (item.number ? (' · ' + item.number) : '');
  parts.push(label);
  var shareUrl = _shareAppUrl();
  if (shareUrl) {
    parts.push('— Iqra | Читай · Коран и Сунна\n' + shareUrl);
  } else {
    parts.push('— Iqra | Читай · Коран и Сунна');
  }
  return parts.join('\n\n');
}

function buildShareTextAyah(item, ayahIdx) {
  var ayahs = parseAyahs(item);
  var a = ayahs[ayahIdx];
  if (!a) return buildShareTextSurah(item);
  var parts = [];
  /* Согласно позиции учёных Ахлюс-Сунна, Басмала пишется только в начале сур (кроме суры 9),
     а при чтении отдельного, серединного или конечного аята произносится Истиаза (Ан-Нахль, 16:98). */
  parts.push(
    'أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ\n' +
    'А‘узу би-Лляхи мина-ш-шайтани-р-раджим\n' +
    '«Прибегаю к защите Аллаха от проклятого шайтана»'
  );
  var ayahBlock = [];
  if (a.ar) ayahBlock.push(a.ar);
  if (a.tr) ayahBlock.push(a.tr);
  if (a.trn) {
    var trn = String(a.trn).trim().replace(/^[«"“]+|[»"”]+$/g, '');
    ayahBlock.push('«' + trn + '»');
  }
  if (ayahBlock.length) parts.push(ayahBlock.join('\n'));
  var label = item.type === 'surah'
    ? ('Сура «' + (item.title || 'Коран') + '» · аят ' + a.num)
    : ((item.title || 'Коран') + (item.number ? (' · ' + item.number) : ''));
  parts.push(label);
  var shareUrl = _shareAppUrl();
  if (shareUrl) {
    parts.push('— Iqra | Читай · Коран и Сунна\n' + shareUrl);
  } else {
    parts.push('— Iqra | Читай · Коран и Сунна');
  }
  return parts.join('\n\n');
}

function copyAyah(itemId, ayahIdx) {
  var item = getQuranById(itemId);
  if (!item) return;
  var text = buildShareTextAyah(item, ayahIdx);
  if (typeof trackEvent === 'function') {
    trackEvent('copy_ayah/' + itemId + '/' + ayahIdx, 'Копия аята: ' + item.title);
  }
  if (typeof trackUmamiEvent === 'function') {
    trackUmamiEvent('share_clicked', { target: 'ayah', method: 'copy', itemId: itemId });
  }
  copyToClipboard(text, 'Аят скопирован');
}

function copyLibraryItem(type, id) {
  var item = null;
  var msg = 'Скопировано в буфер';
  if (type === 'quran') { item = getQuranById(id); msg = 'Сура скопирована'; }
  else if (type === 'dua') { item = getDuaById(id); msg = 'Дуа скопировано'; }
  else if (type === 'hadith') { item = getHadithById(id); msg = 'Хадис скопирован'; }
  else if (type === 'tasbih') { item = getById(id); msg = 'Тасбих скопирован'; }
  if (!item) return;
  var text = (type === 'quran') ? buildShareTextSurah(item) : buildShareText(item);
  if (typeof trackEvent === 'function') {
    var safeCopyId = (type === 'tasbih' && item.custom) ? 'custom' : id;
    var safeCopyTitle = (type === 'tasbih' && item.custom) ? 'пользовательский зикр' : (item.title || item.transcription || id);
    trackEvent('copy/' + type + '/' + safeCopyId, 'Копия: ' + safeCopyTitle);
  }
  copyToClipboard(text, msg);
}

function shareAyah(itemId, ayahIdx) {
  var item = getQuranById(itemId);
  if (!item) return;
  var safeIdx = Math.max(0, parseInt(ayahIdx, 10) || 0);
  var ayahNum = safeIdx + 1;
  var text = buildShareTextAyah(item, safeIdx);
  var title = item.title;
  var shareUrl = _buildDeepShareUrl('/quran/' + itemId + '/' + ayahNum);
  if (navigator.share) {
    navigator.share({ title: title, text: text, url: shareUrl })
      .then(function() {
        trackEvent('share_ayah/' + itemId + '/' + safeIdx, 'Репост аята: ' + title);
        if (typeof trackUmamiEvent === 'function') trackUmamiEvent('share_clicked', { target: 'ayah', method: 'native', itemId: itemId });
      })
      .catch(function() {});
    return;
  }
  if (typeof trackUmamiEvent === 'function') trackUmamiEvent('share_clicked', { target: 'ayah', method: 'copy', itemId: itemId });
  copyToClipboard(text + (shareUrl ? ('\n' + shareUrl) : ''), 'Аят и ссылка скопированы');
}

function shareItem(type, id) {
  var item = null;
  if (type === 'quran') item = getQuranById(id);
  else if (type === 'dua') item = getDuaById(id);
  else if (type === 'hadith') item = getHadithById(id);
  else if (type === 'tasbih') item = getById(id);
  if (!item) return;
  var text = (type === 'quran') ? buildShareTextSurah(item) : buildShareText(item);
  var title = item.title || item.transcription || 'Iqra | Читай';
  var safeShareId = (type === 'tasbih' && item.custom) ? 'custom' : id;
  var safeShareTitle = (type === 'tasbih' && item.custom) ? 'пользовательский зикр' : title;
  var shareUrl = (type === 'quran' || type === 'dua' || type === 'hadith')
    ? _buildDeepShareUrl('/' + type + '/' + id)
    : (type === 'tasbih' ? _buildDeepShareUrl('/tasbih') : getCanonicalShareAppUrl());
  if (navigator.share) {
    navigator.share({ title: title, text: text, url: shareUrl }).then(function() {
      trackEvent('share/' + type + '/' + safeShareId, 'Репост: ' + safeShareTitle);
      if (typeof trackUmamiEvent === 'function') trackUmamiEvent('share_clicked', { target: type, method: 'native', itemId: safeShareId });
    }).catch(function() {});
    return;
  }
  if (typeof trackUmamiEvent === 'function') trackUmamiEvent('share_clicked', { target: type, method: 'copy', itemId: safeShareId });
  copyToClipboard(text);
}

function copyToClipboard(text, successMsg) {
  var msg = successMsg || 'Скопировано в буфер';
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function() {
      if (typeof showMarkToast === 'function') showMarkToast(msg);
    }).catch(function() {
      legacyCopy(text, msg);
    });
    return;
  }
  legacyCopy(text, msg);
}

function legacyCopy(text, successMsg) {
  var msg = successMsg || 'Скопировано в буфер';
  try {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    var ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if (typeof showMarkToast === 'function') showMarkToast(ok ? msg : 'Не удалось скопировать');
  } catch (e) {
    if (typeof showMarkToast === 'function') showMarkToast('Не удалось скопировать');
  }
}

function getCanonicalShareAppUrl() {
  try {
    if (typeof location !== 'undefined' && location && location.hostname) {
      var host = String(location.hostname).toLowerCase();
      if (host === 'e-iqra.ru' || host === 'www.e-iqra.ru' || /\.github\.io$/.test(host)) {
        var dyn = _shareAppUrl();
        if (dyn) return dyn;
      }
    }
  } catch (e) {}
  return 'https://e-iqra.ru/';
}

function buildAppPromoText(customUrl) {
  var url = customUrl || getCanonicalShareAppUrl();
  return [
    'Ас-саляму ‘алейкум! Рекомендую исламское приложение «Икра» (Iqra | Читай) — путеводитель по Корану и Сунне без рекламы:',
    '• Вкладка «Путь» (Умная книга): темы, состояния души и живые связи аятов, хадисов, дуа и тафсиров\n' +
    '• Все 114 сур Корана (Мединский мусхаф, офлайн-таджвид, перевод Э. Кулиева) и аудио Корана (Мишари аль-Афаси)\n' +
    '• Понятное чтение, тафсир Ибн Касира и интерактивное заучивание по словам\n' +
    '• Утренние и вечерние азкары, ночное чтение, тасбих, достоверные дуа и хадисы\n' +
    '• Работает офлайн с сохранением личного прогресса и облачным сейфом',
    'Открыть и установить: ' + url
  ].join('\n\n');
}

function _buildPosterEmblemSvg(logoId) {
  return '<svg class="sam-poster-crest" viewBox="-12 -12 536 536" width="54" height="54" aria-hidden="true" shape-rendering="geometricPrecision">' +
    '<defs>' +
      '<radialGradient id="' + logoId + '" cx="50%" cy="50%" r="60%">' +
        '<stop offset="0%" stop-color="#FFF3B0"/>' +
        '<stop offset="30%" stop-color="#F2D06B"/>' +
        '<stop offset="65%" stop-color="#D4AF37"/>' +
        '<stop offset="100%" stop-color="#9A7B30"/>' +
      '</radialGradient>' +
    '</defs>' +
    '<rect x="10" y="10" width="492" height="492" rx="110" fill="#0B0A08"/>' +
    '<rect x="5" y="5" width="502" height="502" rx="113" fill="none" stroke="url(#' + logoId + ')" stroke-width="14"/>' +
    '<rect x="14" y="14" width="484" height="484" rx="106" fill="none" stroke="url(#' + logoId + ')" stroke-width="6"/>' +
    '<g transform="translate(0,553) scale(0.1,-0.1)" fill="url(#' + logoId + ')" stroke="none">' +
      '<path d="M2579 4273 c48 -138 154 -259 279 -320 l80 -39 -77 -34 c-106 -48 -194 -137 -250 -252 -23 -46 -41 -92 -41 -101 0 -9 -4 -17 -10 -17 -5 0 -10 7 -10 16 0 9 -16 50 -36 91 -52 109 -144 202 -251 255 l-84 42 45 18 c118 46 224 146 286 270 22 44 40 87 40 94 0 27 16 14 29 -23z"/>' +
      '<path d="M3812 3561 c3 -17 -10 -28 -62 -54 l-65 -32 -3 -55 c-2 -30 -1 -96 3 -146 l7 -92 84 39 c46 21 91 39 98 39 17 0 52 -98 40 -110 -5 -5 -182 -93 -394 -195 -408 -198 -800 -396 -800 -405 0 -3 30 -21 68 -40 37 -20 157 -83 267 -142 110 -58 247 -129 305 -158 58 -29 113 -60 123 -68 36 -31 7 -112 -40 -112 -21 0 -101 40 -539 268 -181 95 -336 172 -342 172 -13 0 -544 -270 -747 -380 -60 -33 -122 -60 -136 -60 -36 0 -61 31 -57 72 3 30 10 37 100 88 53 30 228 123 387 205 160 83 291 153 291 156 0 3 -82 45 -182 94 -101 49 -347 169 -548 268 -201 99 -389 190 -417 203 -29 13 -53 30 -53 37 0 23 31 107 40 107 4 0 39 -14 77 -31 37 -17 78 -35 91 -40 l22 -9 0 149 0 148 -60 27 c-32 15 -62 31 -64 35 -8 13 25 102 39 108 15 5 282 -120 726 -343 267 -133 311 -158 347 -199 71 -80 76 -100 82 -285 l5 -164 27 -16 c25 -13 31 -13 55 0 l28 16 5 159 c6 183 19 224 96 302 44 43 331 193 844 439 l215 104 17 -39 c10 -21 19 -49 20 -60z"/>' +
    '</g>' +
  '</svg>';
}

function _buildPosterOrnamentSvg() {
  return '<svg class="sam-poster-ornament" viewBox="0 0 240 240" aria-hidden="true" shape-rendering="geometricPrecision">' +
    '<g fill="none" stroke="rgba(212,175,55,0.16)" stroke-width="1.2">' +
      '<rect x="44" y="44" width="152" height="152" rx="4"/>' +
      '<rect x="44" y="44" width="152" height="152" rx="4" transform="rotate(45 120 120)"/>' +
      '<circle cx="120" cy="120" r="96"/>' +
      '<circle cx="120" cy="120" r="64" stroke-dasharray="3 5"/>' +
    '</g>' +
  '</svg>';
}

function _generateSharePosterBlob(url) {
  return new Promise(function (resolve) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      resolve(null);
      return;
    }
    var canvas = document.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') {
      resolve(null);
      return;
    }
    var W = 1080;
    var H = 1350;
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    if (!ctx) {
      resolve(null);
      return;
    }

    // 1. Deep obsidian backdrop with warm gold top glow
    ctx.fillStyle = '#080705';
    ctx.fillRect(0, 0, W, H);
    var glow = ctx.createRadialGradient(W / 2, 340, 20, W / 2, 340, 640);
    glow.addColorStop(0, 'rgba(212, 175, 55, 0.22)');
    glow.addColorStop(0.55, 'rgba(180, 140, 42, 0.06)');
    glow.addColorStop(1, 'rgba(8, 7, 5, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // 2. Rub el Hizb geometric watermark centered in upper half
    ctx.save();
    ctx.translate(W / 2, 360);
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 250, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(-170, -170, 340, 340);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-170, -170, 340, 340);
    ctx.restore();

    // 3. Double gold frame
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(44, 44, W - 88, H - 88);
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(60, 60, W - 120, H - 120);

    // 4. Arabic calligraphy header
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F2D06B';
    ctx.font = '400 94px ' + _getCanvasArFont();
    ctx.fillText(_fmtCanvasAr('اقْرَأْ بِاسْمِ رَبِّكَ'), W / 2, 260);

    // 5. Brand title
    ctx.fillStyle = '#F7F4EC';
    ctx.font = '800 84px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('Iqra | Читай', W / 2, 410);

    // 6. Gold hairline rule
    var lineGrad = ctx.createLinearGradient(240, 0, W - 240, 0);
    lineGrad.addColorStop(0, 'rgba(212, 175, 55, 0)');
    lineGrad.addColorStop(0.5, '#D4AF37');
    lineGrad.addColorStop(1, 'rgba(212, 175, 55, 0)');
    ctx.fillStyle = lineGrad;
    ctx.fillRect(240, 456, W - 480, 2.5);

    // 7. Subtitle
    ctx.fillStyle = '#F0CC70';
    ctx.font = '700 38px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('Путеводитель по Корану и Сунне', W / 2, 526);

    ctx.fillStyle = '#C9C1B2';
    ctx.font = '500 28px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('Понятное чтение · Без рекламы', W / 2, 582);

    // 8. Architectural feature rows
    var rows = [
      ['Вкладка «Путь» (Умная книга)', 'Темы, состояния души и живые связи знаний'],
      ['Все 114 сур и аудио Корана', 'Мединский мусхаф, таджвид, тафсир Ибн Касира и чтец аль-Афаси'],
      ['Заучивание, азкары, дуа и тасбих', 'Работает офлайн с сохранением истории и резервным сейфом']
    ];
    var startY = 690;
    for (var i = 0; i < rows.length; i++) {
      var boxY = startY + i * 146;
      ctx.fillStyle = i === 0 ? 'rgba(212, 175, 55, 0.11)' : 'rgba(255, 255, 255, 0.035)';
      ctx.fillRect(110, boxY, W - 220, 118);
      ctx.strokeStyle = i === 0 ? 'rgba(212, 175, 55, 0.56)' : 'rgba(212, 175, 55, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(110, boxY, W - 220, 118);

      ctx.fillStyle = '#F5C542';
      ctx.font = '700 30px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(rows[i][0], W / 2, boxY + 48);

      ctx.fillStyle = '#BEB6A6';
      ctx.font = '500 22px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(rows[i][1], W / 2, boxY + 88);
    }

    // 9. Canonical URL seal
    var cleanDomain = String(url || 'https://e-iqra.ru/').replace(/^https?:\/\//, '').replace(/\/$/, '');
    ctx.fillStyle = '#D4AF37';
    ctx.fillRect(W / 2 - 190, 1168, 380, 74);
    ctx.fillStyle = '#14110B';
    ctx.font = '800 32px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(cleanDomain, W / 2, 1216);

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(function (blob) { resolve(blob || null); }, 'image/png');
    } else {
      resolve(null);
    }
  });
}

function _triggerPngDownload(blob) {
  if (!blob || typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false;
  }
  var objUrl = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = objUrl;
  a.download = 'iqra-poster-e-iqra.png';
  a.click();
  setTimeout(function () {
    try { URL.revokeObjectURL(objUrl); } catch (e) {}
  }, 1500);
  return true;
}

async function downloadSharePosterCard() {
  var url = getCanonicalShareAppUrl();
  var blob = await _generateSharePosterBlob(url);
  if (blob && _triggerPngDownload(blob)) {
    if (typeof trackEvent === 'function') trackEvent('share_app/download_card', 'Скачана карточка репоста');
    if (typeof trackUmamiEvent === 'function') trackUmamiEvent('share_clicked', { target: 'app_card', method: 'download_png' });
    if (typeof showMarkToast === 'function') showMarkToast('Карточка сохранена для репоста');
    return true;
  }
  copyAppInviteText();
  return false;
}

async function shareAppPosterCard() {
  var url = getCanonicalShareAppUrl();
  var text = buildAppPromoText(url);
  var blob = await _generateSharePosterBlob(url);
  if (blob && typeof File === 'function' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      var file = new File([blob], 'iqra-invite.png', { type: 'image/png' });
      var canShareFiles = (typeof navigator.canShare === 'function') ? navigator.canShare({ files: [file] }) : false;
      if (canShareFiles) {
        await navigator.share({
          title: 'Iqra | Читай — Путеводитель по Корану и Сунне',
          text: text,
          files: [file]
        });
        if (typeof trackEvent === 'function') trackEvent('share_app/poster_native', 'Отправлена карточка репоста');
        if (typeof trackUmamiEvent === 'function') trackUmamiEvent('share_clicked', { target: 'app_card', method: 'native_file' });
        return true;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return false;
    }
  }
  if (blob && _triggerPngDownload(blob)) {
    if (typeof trackUmamiEvent === 'function') trackUmamiEvent('share_clicked', { target: 'app_card', method: 'download_png' });
    if (typeof showMarkToast === 'function') showMarkToast('Карточка сохранена! Прикрепите её при публикации');
    return true;
  }
  shareAppInvite();
  return false;
}

function openShareAppModal() {
  var modal = document.getElementById('modal-content');
  var bg = document.getElementById('modal-bg');
  if (!modal || !bg) return;
  if (typeof _resetModalShell === 'function') _resetModalShell();

  var url = getCanonicalShareAppUrl();
  var promoText = buildAppPromoText(url);
  var cleanHost = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  var safeEsc = typeof esc === 'function' ? esc : function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };
  var safeEscAttr = typeof escAttr === 'function' ? escAttr : safeEsc;

  if (typeof trackEvent === 'function') {
    trackEvent('share_app/open_modal', 'Открыто окно приглашения');
  }
  if (typeof trackUmamiEvent === 'function') {
    trackUmamiEvent('share_clicked', { target: 'app_modal', method: 'open' });
  }

  modal.className = 'modal share-app-modal';
  modal.innerHTML =
    '<div class="sm-top">' +
      '<div class="sm-drag" aria-hidden="true"></div>' +
      '<button type="button" class="sm-close" aria-label="Закрыть" data-click=\'[["closeModal"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="sam-scroll">' +
      '<a class="sam-poster-card" id="sam-poster-card" href="' + safeEscAttr(url) + '" target="_blank" rel="noopener noreferrer" aria-label="Открыть Iqra | Читай на ' + safeEscAttr(cleanHost) + '">' +
        _buildPosterOrnamentSvg() +
        '<div class="sam-poster-inner">' +
          '<div class="sam-poster-top">' +
            _buildPosterEmblemSvg('samGoldGrad') +
            '<div class="sam-poster-ar ar-font" dir="rtl" lang="ar">اقْرَأْ بِاسْمِ رَبِّكَ</div>' +
          '</div>' +
          '<h2 class="sam-poster-title">Iqra | Читай</h2>' +
          '<div class="sam-poster-rule" aria-hidden="true"></div>' +
          '<div class="sam-poster-subtitle">Путеводитель по Корану и Сунне</div>' +
          '<div class="sam-poster-lead">Понятное чтение · Без рекламы</div>' +
          '<div class="sam-poster-heart">' +
            '<b>Вкладка «Путь» · Умная книга</b>' +
            '<span>Поиск по темам и состояниям души: живые связи аятов, хадисов, дуа и тафсиров</span>' +
          '</div>' +
          '<div class="sam-poster-stats">' +
            '<div class="sam-poster-stat"><b>114 сур</b><span>Аудио Корана и мусхаф</span></div>' +
            '<div class="sam-poster-stat"><b>Таджвид</b><span>Тафсир и заучивание</span></div>' +
            '<div class="sam-poster-stat"><b>Офлайн</b><span>Дуа, хадисы, зикр</span></div>' +
          '</div>' +
          '<div class="sam-poster-footer">' +
            '<span class="sam-poster-domain">' + safeEsc(cleanHost) + ' ↗</span>' +
          '</div>' +
        '</div>' +
      '</a>' +
      '<a class="sam-link-card" href="' + safeEscAttr(url) + '" target="_blank" rel="noopener noreferrer" aria-label="Открыть приложение в браузере">' +
        '<span class="sam-link-icon" aria-hidden="true"><svg class="ico"><use href="#i-compass"/></svg></span>' +
        '<span class="sam-link-body">' +
          '<span class="sam-link-title">Открыть приложение «Икра»</span>' +
          '<span class="sam-link-url">' + safeEsc(url) + ' ↗</span>' +
        '</span>' +
      '</a>' +
      '<div class="sam-promo-card">' +
        '<div class="sam-promo-head">' +
          '<span class="sam-promo-label">Текст приглашения со ссылкой</span>' +
        '</div>' +
        '<div class="sam-promo-text">' + safeEsc(promoText).replace(/\n/g, '<br>') + '</div>' +
      '</div>' +
      ((typeof IqraQR !== 'undefined' && typeof IqraQR.renderSvg === 'function')
        ? '<div class="sam-qr-box">' +
            IqraQR.renderSvg(url, { size: 128, margin: 3, label: 'QR-код ссылки на приложение Iqra' }) +
            '<div class="sam-qr-meta">' +
              '<strong>QR-код для быстрого перехода</strong>' +
              '<span>Наведите камеру другого телефона — работает офлайн, без интернета.</span>' +
              '<button type="button" class="btn secondary btn-inline sam-install-btn" id="sam-install-guide-btn" data-click=\'[["closeModal"],["openInstallGuideModal"]]\'>Как установить на экран</button>' +
            '</div>' +
          '</div>'
        : '') +
      '<div class="sam-actions">' +
        '<button type="button" class="btn sam-primary-btn" id="sam-share-btn" data-click=\'[["shareAppInvite"]]\'><svg class="ico ico-sm"><use href="#i-share"/></svg><span>Отправить приглашение</span></button>' +
        '<div class="sam-copy-grid">' +
          '<button type="button" class="btn secondary sam-sec-btn" id="sam-poster-share-btn" data-click=\'[["shareAppPosterCard"]]\'><svg class="ico ico-sm"><use href="#i-share"/></svg><span>Отправить карточку</span></button>' +
          '<button type="button" class="btn secondary sam-sec-btn" id="sam-poster-dl-btn" data-click=\'[["downloadSharePosterCard"]]\'><svg class="ico ico-sm"><use href="#i-download"/></svg><span>Скачать PNG</span></button>' +
        '</div>' +
        '<div class="sam-copy-grid">' +
          '<button type="button" class="btn secondary sam-sec-btn" id="sam-copy-text-btn" data-click=\'[["copyAppInviteText"]]\'><svg class="ico ico-sm"><use href="#i-copy"/></svg><span>Копировать текст</span></button>' +
          '<button type="button" class="btn secondary sam-sec-btn" id="sam-copy-link-btn" data-click=\'[["copyAppLinkOnly"]]\'><svg class="ico ico-sm"><use href="#i-copy"/></svg><span>Копировать ссылку</span></button>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="sm-actions">' +
      '<button type="button" class="btn secondary sm-close-btn" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
    '</div>';

  bg.style.backgroundColor = '';
  bg.style.backdropFilter = '';
  bg.style.webkitBackdropFilter = '';
  bg.classList.add('active');
}

function shareAppInvite() {
  var url = getCanonicalShareAppUrl();
  var text = buildAppPromoText(url);
  if (typeof navigator !== 'undefined' && navigator.share) {
    navigator.share({
      title: 'Iqra | Читай — Путеводитель по Корану и Сунне',
      text: text,
      url: url
    }).then(function () {
      if (typeof trackEvent === 'function') trackEvent('share_app/native', 'Приглашение через меню устройства');
      if (typeof trackUmamiEvent === 'function') trackUmamiEvent('share_clicked', { target: 'app', method: 'native' });
    }).catch(function (err) {
      if (err && err.name === 'AbortError') return;
      copyToClipboard(text, 'Приглашение скопировано');
    });
    return;
  }
  if (typeof trackEvent === 'function') trackEvent('share_app/clipboard', 'Копия приглашения');
  if (typeof trackUmamiEvent === 'function') trackUmamiEvent('share_clicked', { target: 'app', method: 'copy_text' });
  copyToClipboard(text, 'Приглашение скопировано');
}

function copyAppInviteText() {
  var text = buildAppPromoText();
  if (typeof trackEvent === 'function') trackEvent('share_app/copy_text', 'Копия текста приглашения');
  if (typeof trackUmamiEvent === 'function') trackUmamiEvent('share_clicked', { target: 'app', method: 'copy_text' });
  copyToClipboard(text, 'Приглашение скопировано');
}

function copyAppLinkOnly() {
  var url = getCanonicalShareAppUrl();
  if (typeof trackEvent === 'function') trackEvent('share_app/copy_link', 'Копия ссылки на приложение');
  if (typeof trackUmamiEvent === 'function') trackUmamiEvent('share_clicked', { target: 'app', method: 'copy_link' });
  copyToClipboard(url, 'Ссылка скопирована');
}

var _activeErrorReportCtx = { surah: 0, ayah: 0, kind: 'tafsir' };

function _buildTextErrorReportPayload() {
  var ctx = _activeErrorReportCtx || { surah: 0, ayah: 0, kind: 'tafsir' };
  var kindEl = (typeof document !== 'undefined') ? document.getElementById('ter-issue-kind') : null;
  var commentEl = (typeof document !== 'undefined') ? document.getElementById('ter-comment') : null;
  var issueType = (kindEl && kindEl.value) ? String(kindEl.value).trim() : 'Неточность текста';
  var comment = (commentEl && commentEl.value) ? String(commentEl.value).trim().slice(0, 600) : '';
  var ref = (ctx.surah && ctx.ayah) ? (ctx.surah + ':' + ctx.ayah) : 'Общий раздел';
  var ver = (typeof window !== 'undefined' && window.IQRA_VERSION) ? String(window.IQRA_VERSION) : 'v543';
  var lines = [
    'Отчёт об ошибке текста · Iqra | Читай (' + ver + ')',
    'Раздел: ' + (ctx.kind === 'tafsir' ? 'Тафсир Ибн Касира' : 'Текст приложения'),
    'Фрагмент: ' + ref,
    'Категория: ' + issueType
  ];
  if (comment) lines.push('Комментарий: ' + comment);
  return lines.join('\n');
}

function copyTextErrorReport() {
  var report = _buildTextErrorReportPayload();
  copyToClipboard(report, 'Отчёт об ошибке скопирован');
  return report;
}

function openTextErrorReport(surah, ayah, kind) {
  var sNum = parseInt(surah, 10) || 0;
  var aNum = parseInt(ayah, 10) || 0;
  var kindStr = kind ? String(kind) : 'tafsir';
  _activeErrorReportCtx = { surah: sNum, ayah: aNum, kind: kindStr };

  var modal = (typeof document !== 'undefined') ? document.getElementById('modal-content') : null;
  var bg = (typeof document !== 'undefined') ? document.getElementById('modal-bg') : null;
  if (!modal || !bg) return;
  if (typeof _resetModalShell === 'function') _resetModalShell();

  var refLabel = (sNum && aNum) ? ('Аят ' + sNum + ':' + aNum) : 'Тексты приложения';
  var mailSubject = encodeURIComponent('Ошибка текста Iqra: ' + refLabel);
  var mailBody = encodeURIComponent('Фрагмент: ' + refLabel + '\nОписание неточности:\n');
  var mailHref = 'mailto:support@e-iqra.ru?subject=' + mailSubject + '&body=' + mailBody;
  var safeEsc = typeof esc === 'function' ? esc : function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };

  modal.className = 'modal error-report-modal';
  modal.innerHTML =
    '<div class="sm-top">' +
      '<div class="sm-drag" aria-hidden="true"></div>' +
      '<button type="button" class="sm-close" aria-label="Закрыть" data-click=\'[["closeModal"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="er-scroll">' +
      '<h2 class="er-title">Сообщить об ошибке</h2>' +
      '<p class="er-sub">Фрагмент: <b>' + safeEsc(refLabel) + '</b>. Во избежание ложных сообщений укажите точный <b>далиль</b> (источник, том/страницу или номер). Текст не редактируется автоматически.</p>' +
      '<div class="auth-pass-actions">' +
        '<button type="button" class="btn primary" data-click="' + safeEsc(JSON.stringify([['openErrorReportForm', { entity: refLabel, source: 'Тафсир / текст Корана', kind: kindStr }]])) + '">Указать ошибку с далилем</button>' +
      '</div>' +
      '<div class="er-form">' +
        '<label class="er-label" for="ter-issue-kind">Тип неточности</label>' +
        '<select id="ter-issue-kind" class="er-select">' +
          '<option value="Опечатка или ошибка в русском тексте">Опечатка в русском тексте</option>' +
          '<option value="Расхождение с первоисточником">Расхождение с первоисточником</option>' +
          '<option value="Арабский текст или огласовки">Арабский текст или огласовки</option>' +
          '<option value="Проблема отображения">Проблема отображения на экране</option>' +
        '</select>' +
        '<label class="er-label" for="ter-comment">Далиль и описание расхождения</label>' +
        '<textarea id="ter-comment" class="er-textarea" rows="3" maxlength="600" placeholder="Укажите источник (том, стр., №) и проблемную фразу…"></textarea>' +
      '</div>' +
      '<div class="er-actions">' +
        '<button type="button" class="btn secondary" id="ter-copy-btn" data-click=\'[["copyTextErrorReport"]]\'><svg class="ico ico-sm"><use href="#i-copy"/></svg> Скопировать отчёт</button>' +
        '<a class="btn secondary er-mail-link" href="' + mailHref + '">Отправить по email</a>' +
      '</div>' +
    '</div>' +
    '<div class="sm-actions">' +
      '<button type="button" class="btn secondary sm-close-btn" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
    '</div>';

  bg.style.backgroundColor = '';
  bg.style.backdropFilter = '';
  bg.style.webkitBackdropFilter = '';
  bg.classList.add('active');
}

function openSourcesTransparencyModal() {
  var modal = (typeof document !== 'undefined') ? document.getElementById('modal-content') : null;
  var bg = (typeof document !== 'undefined') ? document.getElementById('modal-bg') : null;
  if (!modal || !bg) return;
  if (typeof _resetModalShell === 'function') _resetModalShell();

  modal.className = 'modal sources-modal';
  modal.innerHTML =
    '<div class="sm-top">' +
      '<div class="sm-drag" aria-hidden="true"></div>' +
      '<button type="button" class="sm-close" aria-label="Закрыть" data-click=\'[["closeModal"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="er-scroll">' +
      '<h2 class="er-title">Источники и проверки</h2>' +
      '<p class="er-sub">Религиозные тексты в приложении «Икра» публикуются дословно из открытых проверенных изданий и проходят автоматическую проверку целостности.</p>' +
      '<div class="sources-modal-list">' +
        '<div class="sources-modal-item"><b>Священный Коран (арабский)</b><span>Мединский мусхаф (Хафс ‘ан ‘Асым / Tanzil Uthmani) и разметка таджвида Hafs V4. Защита по ст. 3.1 ФЗ-114.</span></div>' +
        '<div class="sources-modal-item"><b>Перевод смыслов Корана</b><span>Прямой перевод смыслов Э. Кулиева (базовый) и по выбору перевод с кратким толкованием Абу Адель (114 сур, дословно). Тексты не редактируются ИИ.</span></div>' +
        '<div class="sources-modal-item"><b>Тафсир Ибн Касира</b><span>Две независимые вкладки: русский текст по открытой публикации quran-online.ru (суры 3–8 исключены; 20:68 в подготовке) и арабский оригинал «Тафсир аль-Куран аль-Азим» (Quran.com / KSU). На остальных сурах доступно краткое толкование Абу Адель.</span></div>' +
        '<div class="sources-modal-item"><b>Сборники хадисов и дуа</b><span>Сборники аль-Бухари, Муслима, Абу Дауда, ат-Тирмизи, ан-Насаи, Ибн Маджи с дословным дополнением «Сахих аль-Бухари» и указанием источника у каждого текста.</span></div>' +
        '<div class="sources-modal-item"><b>Аудио-декламация Корана</b><span>Проверенные чтецы Мишари аль-Афаси, Махмуд Халиль аль-Хусари и Мухаммад Сиддик аль-Миншави (риваят Хафс ‘ан ‘Асым). Скорость строго 1.0× для сохранения таджвида.</span></div>' +
      '</div>' +
      '<div class="er-actions">' +
        '<a class="btn secondary er-mail-link" href="./privacy.html">Политика конфиденциальности</a>' +
        '<button type="button" class="btn secondary" data-click=\'[["openErrorReportForm"]]\'>Сообщить с далилем</button>' +
      '</div>' +
    '</div>' +
    '<div class="sm-actions">' +
      '<button type="button" class="btn secondary sm-close-btn" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
    '</div>';
  bg.style.backgroundColor = '';
  bg.style.backdropFilter = '';
  bg.style.webkitBackdropFilter = '';
  bg.classList.add('active');
}

function openInstallGuideModal() {
  var modal = (typeof document !== 'undefined') ? document.getElementById('modal-content') : null;
  var bg = (typeof document !== 'undefined') ? document.getElementById('modal-bg') : null;
  if (!modal || !bg) return;
  if (typeof _resetModalShell === 'function') _resetModalShell();
  var url = getCanonicalShareAppUrl();
  var qrHtml = (typeof IqraQR !== 'undefined' && typeof IqraQR.renderSvg === 'function')
    ? '<div class="sam-qr-box">' +
        IqraQR.renderSvg(url, { size: 140, margin: 3, label: 'QR-код установки приложения Iqra' }) +
        '<div class="sam-qr-meta">' +
          '<strong>Открыть на другом устройстве</strong>' +
          '<span>Отсканируйте камерой телефона или скопируйте адрес: ' + url + '</span>' +
          '<button type="button" class="btn secondary btn-inline sam-install-btn" data-click=\'[["copyAppLinkOnly"]]\'>Копировать ссылку</button>' +
        '</div>' +
      '</div>'
    : '';
  modal.className = 'modal sources-modal install-guide-modal';
  modal.innerHTML =
    '<div class="sm-top">' +
      '<div class="sm-drag" aria-hidden="true"></div>' +
      '<button type="button" class="sm-close" aria-label="Закрыть" data-click=\'[["closeModal"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="er-scroll">' +
      '<h2 class="er-title" id="install-guide-title">Как установить «Икра»</h2>' +
      '<p class="er-sub">Приложение работает без магазина приложений прямо с экрана «Домой», запускается во весь экран и хранит Коран, хадисы, дуа и тасбих офлайн.</p>' +
      '<div class="install-guide-steps">' +
        '<div class="sources-modal-item"><b>iPhone и iPad (Safari)</b><span>1. Откройте e-iqra.ru в браузере Safari.<br>2. Нажмите кнопку «Поделиться» (квадрат со стрелкой вверх).<br>3. Выберите «На экран „Домой“» → «Добавить».</span></div>' +
        '<div class="sources-modal-item"><b>Android (Chrome / Samsung Internet / Edge)</b><span>1. Откройте e-iqra.ru в Chrome.<br>2. Откройте меню браузера (⋮) или баннер внизу.<br>3. Выберите «Установить приложение» или «Добавить на гл. экран».</span></div>' +
        '<div class="sources-modal-item"><b>Компьютер (Chrome / Edge)</b><span>Нажмите значок установки справа в адресной строке браузера — «Икра» откроется в отдельном окне и появится в списке программ.</span></div>' +
      '</div>' +
      qrHtml +
    '</div>' +
    '<div class="sm-actions">' +
      '<button type="button" class="btn secondary sm-action-btn" data-click=\'[["closeModal"],["openShareAppModal"]]\'>Поделиться</button>' +
      '<button type="button" class="btn sm-close-btn" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
    '</div>';
  bg.style.backgroundColor = '';
  bg.style.backdropFilter = '';
  bg.style.webkitBackdropFilter = '';
  bg.classList.add('active');
}

var _shareAyahCtx = { itemId: '', ayahIdx: 0, ratio: '9:16' };
var _SHARE_RATIOS = {
  '9:16': { w: 1080, h: 1920, label: '9:16 Stories' },
  '1:1': { w: 1080, h: 1080, label: '1:1 Квадрат' },
  '16:9': { w: 1600, h: 900, label: '16:9 Экран' }
};

function _wrapCanvasText(ctx, text, maxWidth, maxLines) {
  var words = String(text || '').split(/\s+/).filter(Boolean);
  var lines = [];
  var line = '';
  for (var i = 0; i < words.length; i++) {
    var test = line ? (line + ' ' + words[i]) : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = words[i];
      if (maxLines && lines.length >= maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  if (maxLines && lines.length > maxLines) lines.length = maxLines;
  return lines;
}

function _getAyahShareData(itemId, ayahIdx) {
  var item = typeof getQuranById === 'function' ? getQuranById(itemId) : null;
  if (!item) return null;
  var ayahs = typeof parseAyahs === 'function' ? parseAyahs(item) : [];
  var a = ayahs[ayahIdx];
  if (!a) return null;
  var trn = a.trn || '';
  var attrib = 'Перевод смыслов: Э. Кулиев';
  if (item.type === 'surah' && typeof IqraTranslations !== 'undefined' && IqraTranslations.getActiveTranslator() === 'abuadel') {
    var aa = IqraTranslations.getAbuAdelAyah(item.number, ayahIdx + 1);
    if (aa) { trn = aa; attrib = 'Перевод: Абу Адель'; }
  }
  var label = item.type === 'surah'
    ? ('Сура «' + (item.title || 'Коран') + '» · аят ' + (a.num || (ayahIdx + 1)))
    : ((item.title || 'Коран') + (item.number ? (' · ' + item.number) : ''));
  return { item: item, ayah: a, trn: trn, attrib: attrib, label: label };
}

function _generateAyahPosterBlob(itemId, ayahIdx, ratioKey) {
  return new Promise(function (resolve) {
    var d = _getAyahShareData(itemId, ayahIdx);
    if (!d || typeof document === 'undefined') { resolve(null); return; }
    var spec = _SHARE_RATIOS[ratioKey] || _SHARE_RATIOS['9:16'];
    var W = spec.w, H = spec.h;
    var canvas = document.createElement('canvas');
    if (!canvas || !canvas.getContext) { resolve(null); return; }
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    if (!ctx) { resolve(null); return; }

    ctx.fillStyle = '#0B0A08';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(212,175,55,0.48)';
    ctx.lineWidth = 3;
    ctx.strokeRect(42, 42, W - 84, H - 84);
    ctx.textAlign = 'center';

    var padX = Math.round(W * 0.1);
    var maxW = W - padX * 2;
    var y = Math.round(H * 0.14);

    // Правило: для отдельного/серединного аята приводим Истиазу (16:98), не Басмалу
    ctx.fillStyle = '#D4AF37';
    ctx.font = '400 ' + Math.round(Math.min(W, H) * 0.036) + 'px ' + _getCanvasArFont();
    ctx.fillText(_fmtCanvasAr('أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ'), W / 2, y);
    y += Math.round(H * 0.09);

    ctx.fillStyle = '#F7F4EC';
    var arFs = Math.round(Math.min(W, H) * (ratioKey === '16:9' ? 0.056 : 0.054));
    ctx.font = '400 ' + arFs + 'px ' + _getCanvasArFont();
    var arLines = _wrapCanvasText(ctx, _fmtCanvasAr(d.ayah.ar), maxW, ratioKey === '16:9' ? 3 : 6);
    arLines.forEach(function (ln) { ctx.fillText(ln, W / 2, y); y += Math.round(arFs * 1.65); });

    y += Math.round(H * 0.03);
    ctx.fillStyle = '#D8D1C2';
    var trFs = Math.round(Math.min(W, H) * (ratioKey === '16:9' ? 0.031 : 0.032));
    ctx.font = '500 ' + trFs + 'px "Inter", sans-serif';
    var trnClean = String(d.trn || '').trim();
    var trnQuoted = trnClean.indexOf('«') !== -1 ? trnClean : ('«' + trnClean.replace(/^[«"“]+|[»"”]+$/g, '') + '»');
    var trLines = _wrapCanvasText(ctx, trnQuoted, maxW, ratioKey === '16:9' ? 3 : 8);
    trLines.forEach(function (ln) { ctx.fillText(ln, W / 2, y); y += Math.round(trFs * 1.48); });

    var footY = H - Math.round(H * 0.11);
    ctx.fillStyle = '#F2D06B';
    ctx.font = '700 ' + Math.round(Math.min(W, H) * 0.026) + 'px "Inter", sans-serif';
    ctx.fillText(d.label, W / 2, footY - Math.round(H * 0.035));
    ctx.fillStyle = '#B8B1A3';
    ctx.font = '500 ' + Math.round(Math.min(W, H) * 0.02) + 'px "Inter", sans-serif';
    ctx.fillText(d.attrib + ' · Iqra | e-iqra.ru', W / 2, footY);

    if (canvas.toBlob) canvas.toBlob(function (b) { resolve(b || null); }, 'image/png');
    else resolve(null);
  });
}

function setSharePosterRatio(ratioKey) {
  if (!_SHARE_RATIOS[ratioKey]) return;
  _shareAyahCtx.ratio = ratioKey;
  document.querySelectorAll('.share-ratio-btn').forEach(function (b) {
    b.classList.toggle('active', b.getAttribute('data-ratio') === ratioKey);
  });
  var meta = document.getElementById('share-ratio-meta');
  if (meta) meta.textContent = _SHARE_RATIOS[ratioKey].w + ' × ' + _SHARE_RATIOS[ratioKey].h + ' px';
}

function openAyahShareStudio(itemId, ayahIdx) {
  var d = _getAyahShareData(itemId, ayahIdx);
  if (!d) return;
  _shareAyahCtx = { itemId: String(itemId), ayahIdx: parseInt(ayahIdx, 10) || 0, ratio: _shareAyahCtx.ratio || '9:16' };
  var r = _shareAyahCtx.ratio;
  var safeEsc = typeof esc === 'function' ? esc : function (s) { return String(s || ''); };
  var ratioBtns = Object.keys(_SHARE_RATIOS).map(function (k) {
    return '<button type="button" class="filter-chip share-ratio-btn' + (k === r ? ' active' : '') + '" data-ratio="' + k + '" data-click=\'[["setSharePosterRatio","' + k + '"]]\'>' + safeEsc(_SHARE_RATIOS[k].label) + '</button>';
  }).join('');
  var html =
    '<div class="auth-passport">' +
      '<div class="modal-h"><h3>Карточка аята</h3><button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
      '<div class="share-preview-card">' +
        '<div class="share-preview-istiaza ar-font" dir="rtl">أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ</div>' +
        '<div class="share-preview-ar ar-font" dir="rtl">' + safeEsc(d.ayah.ar) + '</div>' +
        '<div class="share-preview-trn">' + safeEsc(String(d.trn || '').trim().indexOf('«') !== -1 ? String(d.trn || '').trim() : ('«' + String(d.trn || '').replace(/^[«"“]+|[»"”]+$/g, '') + '»')) + '</div>' +
        '<div class="share-preview-foot">' + safeEsc(d.label) + ' · ' + safeEsc(d.attrib) + '</div>' +
      '</div>' +
      '<div class="share-ratio-row">' + ratioBtns + '</div>' +
      '<div id="share-ratio-meta" class="auth-fine">' + _SHARE_RATIOS[r].w + ' × ' + _SHARE_RATIOS[r].h + ' px</div>' +
      '<div class="auth-pass-actions">' +
        '<button type="button" class="btn primary" data-click=\'[["shareAyahPosterCard"]]\'>Отправить PNG</button>' +
        '<button type="button" class="btn secondary" data-click=\'[["downloadAyahPosterCard"]]\'>Скачать PNG</button>' +
        '<button type="button" class="btn secondary" data-click=\'[["copyAyah","' + String(itemId).replace(/[^a-zA-Z0-9_-]/g, '') + '",' + _shareAyahCtx.ayahIdx + ']]\'>Скопировать текст</button>' +
      '</div>' +
    '</div>';
  if (typeof showModal === 'function') showModal(html, { variant: 'sheet' });
}

async function downloadAyahPosterCard() {
  var blob = await _generateAyahPosterBlob(_shareAyahCtx.itemId, _shareAyahCtx.ayahIdx, _shareAyahCtx.ratio);
  if (blob && _triggerPngDownload(blob)) {
    if (typeof showMarkToast === 'function') showMarkToast('Карточка аята сохранена');
    return true;
  }
  copyAyah(_shareAyahCtx.itemId, _shareAyahCtx.ayahIdx);
  return false;
}

async function shareAyahPosterCard() {
  var blob = await _generateAyahPosterBlob(_shareAyahCtx.itemId, _shareAyahCtx.ayahIdx, _shareAyahCtx.ratio);
  if (blob && typeof File === 'function' && navigator.share) {
    try {
      var f = new File([blob], 'iqra-ayah.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        await navigator.share({ files: [f], title: 'Iqra | Читай' });
        return true;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return false;
    }
  }
  return downloadAyahPosterCard();
}

window.copyAyah = copyAyah;
window.copyLibraryItem = copyLibraryItem;
window.copyToClipboard = copyToClipboard;
window.getCanonicalShareAppUrl = getCanonicalShareAppUrl;
window.buildAppPromoText = buildAppPromoText;
window.openShareAppModal = openShareAppModal;
window.shareAppInvite = shareAppInvite;
window.copyAppInviteText = copyAppInviteText;
window.copyAppLinkOnly = copyAppLinkOnly;
window.shareAppPosterCard = shareAppPosterCard;
window.downloadSharePosterCard = downloadSharePosterCard;
window.openTextErrorReport = openTextErrorReport;
window.copyTextErrorReport = copyTextErrorReport;
window.openSourcesTransparencyModal = openSourcesTransparencyModal;
window.openInstallGuideModal = openInstallGuideModal;
window.openAyahShareStudio = openAyahShareStudio;
window.setSharePosterRatio = setSharePosterRatio;
window.shareAyahPosterCard = shareAyahPosterCard;
window.downloadAyahPosterCard = downloadAyahPosterCard;