"use strict";

var _AR_INLINE_RUN_RE = /([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+(?:\s+[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+)*)/g;

function _isolateInlineArabicHtml(safeHtml) {
  if (!safeHtml) return '';
  return String(safeHtml).split(/(<[^>]+>)/g).map(function (seg, idx) {
    if (idx % 2 !== 0 || !seg) return seg;
    return seg.replace(_AR_INLINE_RUN_RE, '<bdi class="ar-inline" dir="rtl" lang="ar">$1</bdi>');
  }).join('');
}

function _linkifyAyahCitations(text) {
  if (!text) return '';
  if (typeof IqraTafsirRefs !== 'undefined' && typeof IqraTafsirRefs.linkifySafeHtml === 'function') {
    return IqraTafsirRefs.linkifySafeHtml(text, { lang: 'ru' });
  }
  var re = /\b(11[0-4]|10[0-9]|[1-9][0-9]?):([1-9][0-9]{0,2})\b/g;
  return text.replace(re, function (match, sStr, aStr) {
    var s = parseInt(sStr, 10);
    var a = parseInt(aStr, 10);
    if (s < 1 || s > 114 || a < 1 || a > 300) return match;
    var surahId = 'q' + s;
    var ayahIdx = a - 1;
    return '<button type="button" class="tafsir-ayah-link" onclick="event.stopPropagation();if(typeof navigateToAyahFromTafsir===\'function\'){navigateToAyahFromTafsir(' + s + ',' + a + ');}else{openQuran(\'' + surahId + '\',' + ayahIdx + ');}" title="Открыть аят ' + s + ':' + a + ' в Коране">' + match + '</button>';
  });
}

function _formatInlineTafsirSegment(rawParagraph) {
  if (!rawParagraph) return '';
  var hasRefs = (typeof IqraTafsirRefs !== 'undefined' && typeof IqraTafsirRefs.renderTextWithCitations === 'function');
  var parts = String(rawParagraph).split(/(\[\[[\s\S]*?\]\])/g);
  var html = parts.map(function (seg) {
    if (!seg) return '';
    if (seg.indexOf('[[') === 0 && seg.slice(-2) === ']]') {
      var clean = seg.slice(2, -2).trim();
      if (!clean) return '';
      var innerHtml = hasRefs
        ? IqraTafsirRefs.renderTextWithCitations(clean, { lang: 'ru', preserveNewlines: true })
        : _linkifyAyahCitations(escNl(clean));
      return '<span class="tafsir-inline-note">(прим.: ' + innerHtml + ')</span>';
    }
    return hasRefs
      ? IqraTafsirRefs.renderTextWithCitations(seg, { lang: 'ru', preserveNewlines: true })
      : _linkifyAyahCitations(escNl(seg));
  }).join('');
  var out = (typeof IqraScholars !== 'undefined' && typeof IqraScholars.linkifyScholars === 'function')
    ? IqraScholars.linkifyScholars(html)
    : html;
  if (typeof IqraScholars !== 'undefined' && typeof IqraScholars.formatSacredTermsHtml === 'function') {
    out = IqraScholars.formatSacredTermsHtml(out);
  }
  return _isolateInlineArabicHtml(out);
}

function formatTafsirText(text) {
  if (!text) return '';
  var normalized = String(text).replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';

  var introBlocks = [];
  var surahIntroRe = /\[\[((?:Во имя Аллаха|В этой суре|Эта сура|Сура ")[\s\S]*?)\]\]/g;
  var rest = normalized.replace(surahIntroRe, function (_m, inner) {
    var body = String(inner || '').trim();
    if (body) {
      var label = body.indexOf('В этой суре') === 0
        ? 'Историческая справка · Тафсир Ибн Касира'
        : 'Введение к суре · Тафсир Ибн Касира';
      introBlocks.push(
        '<div class="tafsir-surah-intro">' +
          '<div class="tafsir-surah-intro-label">' + label + '</div>' +
          '<div class="tafsir-surah-intro-text">' + _formatInlineTafsirSegment(body) + '</div>' +
        '</div>'
      );
    }
    return ' ';
  }).replace(/\s+([,.;:!?])/g, '$1').replace(/[ \t]{2,}/g, ' ').trim();

  var parasHtml = '';
  if (rest) {
    var paras = rest.split(/\n{2,}/).map(function (p) { return p.trim(); }).filter(Boolean);
    parasHtml = paras.map(function (p) {
      return '<p class="tafsir-para">' + _formatInlineTafsirSegment(p) + '</p>';
    }).join('');
  }
  return introBlocks.join('') + parasHtml;
}

function formatArabicTafsirText(text) {
  if (!text) return '';
  var normalized = String(text).replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';
  var hasRefs = (typeof IqraTafsirRefs !== 'undefined' && typeof IqraTafsirRefs.renderTextWithCitations === 'function');
  var paras = normalized.split(/\n+/).map(function (p) { return p.trim(); }).filter(Boolean);
  return paras.map(function (p) {
    var inner = hasRefs ? IqraTafsirRefs.renderTextWithCitations(p, { lang: 'ar' }) : esc(p);
    return '<p class="tafsir-ar-para">' + inner + '</p>';
  }).join('');
}

function _buildTafsirSourceLine(tafsir) {
  var scholar = (tafsir && tafsir.source && tafsir.source.scholar) ? tafsir.source.scholar : 'Ибн Касир';
  return scholar + ' · Тафсир Ибн Касира';
}

function _buildTafsirPanelHeadHtml(surah, ayah) {
  var sNum = Number(surah) || 0;
  var aNum = Number(ayah) || 0;
  return '<div class="tafsir-panel-head">' +
    '<span class="tafsir-panel-ref">к аяту ' + aNum + '</span>' +
    '<button type="button" class="tafsir-error-btn" data-click=\'["@stop",["openTextErrorReport",' + sNum + ',' + aNum + ',"tafsir"]]\'>Сообщить об ошибке</button>' +
  '</div>';
}

function _formatAbuAdelHtml(rawText) {
  if (!rawText) return '';
  var out = String(rawText).split(/(\[\[[\s\S]*?\]\])/g).map(function (seg) {
    if (!seg) return '';
    if (seg.indexOf('[[') === 0 && seg.slice(-2) === ']]') {
      var clean = seg.slice(2, -2).trim();
      if (!clean) return '';
      return '<span class="tafsir-inline-note">(прим.: ' + escNl(clean) + ')</span>';
    }
    return escNl(seg);
  }).join('');
  return _isolateInlineArabicHtml(out);
}

function _buildAbuAdelBoxHtml(surah, ayah, failed) {
  var sNum = Number(surah) || 0;
  var aNum = Number(ayah) || 0;
  var loaded = (typeof IqraTranslations !== 'undefined' && typeof IqraTranslations.isAbuAdelLoaded === 'function' && IqraTranslations.isAbuAdelLoaded());
  var txt = loaded ? IqraTranslations.getAbuAdelAyah(sNum, aNum) : '';
  if (txt) {
    return '<div class="tafsir-abuadel-box">' +
      '<div class="tafsir-abuadel-head"><strong>Краткое толкование · Абу Адель</strong></div>' +
      '<div class="tafsir-ru-body" lang="ru">' + _formatAbuAdelHtml(txt) + '</div>' +
      '<div class="tafsir-source">' + esc(IqraTranslations.ATTRIBUTION) + '</div>' +
    '</div>';
  }
  if (failed) {
    return '<div class="tafsir-placeholder-box">' +
      '<div class="tafsir-placeholder-desc">Не удалось загрузить толкование Абу Аделя. Проверьте соединение и повторите.</div>' +
      '<div class="spacer-sm"></div>' +
      '<button type="button" class="btn secondary btn-inline" data-click=\'[["loadAndShowAbuAdelTafsir",' + sNum + ',' + aNum + ']]\'>Повторить загрузку</button>' +
    '</div>';
  }
  return '<div class="tafsir-placeholder-box">' +
    '<div class="tafsir-placeholder-desc">Загружаем краткое толкование Абу Аделя…</div>' +
  '</div>';
}

var _abuAdelAutoTimer = null;
function ensureAbuAdelLoadedForDom() {
  if (typeof IqraTranslations === 'undefined' || typeof IqraTranslations.loadAbuAdel !== 'function') return;
  if (typeof document === 'undefined') return;
  if (IqraTranslations.isAbuAdelLoaded()) {
    _hydrateAbuAdelDom(false);
    return;
  }
  if (_abuAdelAutoTimer) return;
  _abuAdelAutoTimer = setTimeout(function () {
    _abuAdelAutoTimer = null;
    IqraTranslations.loadAbuAdel().then(function (doc) {
      _hydrateAbuAdelDom(!doc);
    });
  }, 0);
}

function _hydrateAbuAdelDom(failed) {
  if (typeof document === 'undefined') return;
  var slots = document.querySelectorAll('.tafsir-abuadel-slot[data-abuadel-surah]');
  Array.prototype.forEach.call(slots, function (slot) {
    var s = parseInt(slot.getAttribute('data-abuadel-surah'), 10);
    var a = parseInt(slot.getAttribute('data-abuadel-ayah'), 10);
    if (!s || !a) return;
    slot.innerHTML = _buildAbuAdelBoxHtml(s, a, failed);
    var det = (typeof slot.closest === 'function') ? slot.closest('details.tafsir-placeholder') : null;
    if (det && !failed) {
      var badge = det.querySelector('.tafsir-badge');
      if (badge) badge.textContent = 'Абу Адель';
    }
  });
  if (!failed && typeof IqraTranslations !== 'undefined' && IqraTranslations.getActiveTranslator() === 'abuadel') {
    var trnNodes = document.querySelectorAll('.read-ayah[data-verse-key]');
    Array.prototype.forEach.call(trnNodes, function (blk) {
      var vk = String(blk.getAttribute('data-verse-key') || '').split(':');
      if (vk.length !== 2) return;
      var s = parseInt(vk[0], 10), a = parseInt(vk[1], 10);
      if (!s || !a) return;
      var aa = IqraTranslations.getAbuAdelAyah(s, a);
      var trnEl = blk.querySelector('.read-ayah-trn');
      if (aa && trnEl && !trnEl.querySelector('.ayah-trn-attrib')) {
        trnEl.innerHTML = '<div class="ayah-trn-attrib">Абу Адель · перевод и краткое толкование</div>' + _formatAbuAdelHtml(aa);
      }
    });
  }
}

function _buildTafsirTabbedHtml(tafsir, surah, ayah, mode) {
  var ruHtml = formatTafsirText(tafsir.tafsir_text);
  if (!ruHtml) return '';

  var panelHead = _buildTafsirPanelHeadHtml(surah, ayah);
  var disclaimerHtml = '<div class="tafsir-disclaimer">Текст приведён по открытой публикации перевода; возможны неточности.</div>';

  var tabs = [
    {
      key: 'ru',
      label: 'Ибн Касир (Русский)',
      html: panelHead +
        '<div class="' + (mode === 'modal' ? 'tr-body' : 'tafsir-ru-body') + '" lang="ru">' + ruHtml + '</div>' +
        disclaimerHtml
    }
  ];

  if (tafsir.secondary_arabic_ibn_kathir && tafsir.secondary_arabic_ibn_kathir.text) {
    var ik = tafsir.secondary_arabic_ibn_kathir;
    var ikScholar = ik.scholar || 'Ибн Касир';
    var ikBook = ik.book || 'Тафсир аль-Куран аль-Азим';
    tabs.push({
      key: 'ar',
      label: 'Ибн Касир (Арабский)',
      html: panelHead +
        '<div class="tafsir-original-section">' +
          '<div class="tafsir-original-head">' +
            '<span class="tafsir-original-badge">Ибн Касир (Арабский)</span>' +
            '<span class="tafsir-original-source">' + esc(ikScholar) + ' · ' + esc(ikBook) + '</span>' +
          '</div>' +
          '<div class="tafsir-original-text ar-font" dir="rtl" lang="ar">' +
            formatArabicTafsirText(ik.text) +
          '</div>' +
        '</div>'
    });
  }

  tabs.push({
    key: 'abuadel',
    label: 'Абу Адель',
    html: '<div class="tafsir-abuadel-slot" data-abuadel-surah="' + Number(surah) + '" data-abuadel-ayah="' + Number(ayah) + '">' +
      _buildAbuAdelBoxHtml(surah, ayah, false) +
    '</div>'
  });

  if (typeof IqraTranslations !== 'undefined' && !IqraTranslations.isAbuAdelLoaded()) {
    ensureAbuAdelLoadedForDom();
  }

  if (tabs.length === 1) {
    return tabs[0].html;
  }

  var idPrefix = 'tt_' + mode + '_' + Number(surah) + '_' + Number(ayah) + '_';
  var tabButtons = tabs.map(function (t, i) {
    var active = i === 0;
    return '<button type="button" role="tab" id="' + idPrefix + 'btn_' + t.key + '" ' +
      'aria-selected="' + (active ? 'true' : 'false') + '" ' +
      'aria-controls="' + idPrefix + 'panel_' + t.key + '" ' +
      'data-tab-target="' + t.key + '" ' +
      'class="tafsir-tab' + (active ? ' is-active' : '') + '" ' +
      'data-click=\'[["toggleTafsirTab",{"$":"el"},{"$":"event"}]]\'>' + esc(t.label) + '</button>';
  }).join('');

  var tabPanels = tabs.map(function (t, i) {
    var active = i === 0;
    return '<div role="tabpanel" id="' + idPrefix + 'panel_' + t.key + '" ' +
      'aria-labelledby="' + idPrefix + 'btn_' + t.key + '" ' +
      'data-tab-panel="' + t.key + '" ' +
      'class="tafsir-tabpanel' + (active ? ' is-active' : '') + '"' +
      (active ? '' : ' hidden') + '>' + t.html + '</div>';
  }).join('');

  return '<div class="tafsir-tabbed" data-tafsir-ctx="' + escAttr(idPrefix) + '" data-asbab-verse="' + Number(surah) + ':' + Number(ayah) + '">' +
    '<div class="tafsir-tabs" role="tablist" aria-label="Язык тафсира">' + tabButtons + '</div>' +
    tabPanels +
  '</div>';
}

function tafsirFootHtml(sourceLine, scholarId, surah, ayah) {
  var openReaderBtn = (surah && ayah)
    ? '<button type="button" data-click=\'["@prevent","@stop",["openTafsirReader",' + Number(surah) + ',' + Number(ayah) + ']]\' class="btn secondary tafsir-read-btn">' +
        '<svg class="ico ico-sm"><use href="#i-eye"/></svg> На весь экран' +
      '</button>'
    : '';
  return '<div class="tafsir-foot">' +
    '<div class="tafsir-source">' + esc(sourceLine) + '</div>' +
    '<div class="tafsir-foot-actions">' +
      openReaderBtn +
      '<button type="button" data-click="' + escAttr(JSON.stringify(['@prevent', '@stop', ['openScholarInfo', String(scholarId)]])) + '" class="btn secondary tafsir-info-btn">' +
        '<svg class="ico ico-sm"><use href="#i-info"/></svg> Справка' +
      '</button>' +
    '</div>' +
  '</div>';
}

function getSmartTafsirHtml(item, ayahNum, opts) {
  var cfg = opts || {};
  var ctxPrefix = cfg.ctxPrefix ? String(cfg.ctxPrefix) : 'card';
  var skipEco = !!cfg.skipEco;
  var surah = null, ayah = null;
  if (item.type === 'surah') {
    surah = item.number;
    ayah = ayahNum;
  } else if (item.number) {
    var parts = String(item.number).split(':');
    if (parts.length === 2) {
      surah = parseInt(parts[0], 10);
      var ayahPart = parts[1];
      if (ayahPart.indexOf('-') !== -1) {
        var bounds = ayahPart.split('-').map(Number);
        ayah = bounds[0] + (ayahNum - 1);
        if (ayah > bounds[1]) ayah = bounds[1];
      } else {
        ayah = parseInt(ayahPart, 10);
      }
    }
  }
  if (!surah || !ayah) return '';

  var tafsir = (typeof getTafsirForAyah === 'function') ? getTafsirForAyah(surah, ayah) : null;
  var isPlaceholder = !tafsir || tafsir.status === 'placeholder' || !tafsir.tafsir_text ||
    String(tafsir.tafsir_text).indexOf('Ин ша Аллах, здесь скоро появится тафсир') !== -1;

  if (isPlaceholder) {
    if (typeof IqraTranslations !== 'undefined' && !IqraTranslations.isAbuAdelLoaded()) {
      ensureAbuAdelLoadedForDom();
    }
    var phPrefix = 'tt_' + ctxPrefix + '_' + Number(surah) + '_' + Number(ayah) + '_';
    return '<details class="tafsir-card tafsir-placeholder" data-anchor="tafsir-' + Number(surah) + '-' + Number(ayah) + '">' +
      '<summary class="tafsir-summary" aria-expanded="false" onclick="toggleTafsirDisclosure(this,event)">' +
        '<span class="tafsir-arrow" aria-hidden="true"></span>' +
        '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-book"/></svg>' +
        '<span class="tafsir-summary-label">Тафсир</span>' +
        '<span class="tafsir-badge placeholder">Абу Адель</span>' +
        '<span class="tafsir-state-hint" aria-hidden="true"></span>' +
      '</summary>' +
      '<div class="tafsir-body">' +
        '<div class="tafsir-tabbed" data-tafsir-ctx="' + escAttr(phPrefix) + '" data-asbab-verse="' + Number(surah) + ':' + Number(ayah) + '">' +
          '<div class="tafsir-tabs" role="tablist" aria-label="Разделы тафсира">' +
            '<button type="button" role="tab" id="' + phPrefix + 'btn_abuadel" aria-selected="true" aria-controls="' + phPrefix + 'panel_abuadel" data-tab-target="abuadel" class="tafsir-tab is-active" data-click=\'[["toggleTafsirTab",{"$":"el"},{"$":"event"}]]\'>Абу Адель</button>' +
          '</div>' +
          '<div role="tabpanel" id="' + phPrefix + 'panel_abuadel" aria-labelledby="' + phPrefix + 'btn_abuadel" data-tab-panel="abuadel" class="tafsir-tabpanel is-active">' +
            '<div class="tafsir-abuadel-slot" data-abuadel-surah="' + Number(surah) + '" data-abuadel-ayah="' + Number(ayah) + '">' +
              _buildAbuAdelBoxHtml(surah, ayah, false) +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</details>';
  }

  var summaryHtml =
    '<summary class="tafsir-summary" aria-expanded="false" onclick="toggleTafsirDisclosure(this,event)">' +
      '<span class="tafsir-arrow" aria-hidden="true"></span>' +
      '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-book"/></svg>' +
      '<span class="tafsir-summary-label">Тафсир</span>' +
      '<span class="tafsir-state-hint" aria-hidden="true"></span>' +
    '</summary>';

  var scholarId = (tafsir.source && tafsir.source.scholar_id) ? tafsir.source.scholar_id : 'ibn_kathir';
  var sourceLine = _buildTafsirSourceLine(tafsir);
  var tabbedHtml = _buildTafsirTabbedHtml(tafsir, surah, ayah, ctxPrefix);
  if (!tabbedHtml) return '';

  var surahId = (item && item.id) ? item.id : ('q' + surah);
  var ecoHtml = (!skipEco && typeof renderAyahEcosystemDetails === 'function')
    ? renderAyahEcosystemDetails('ayah:' + surahId + '#' + ayah, { compact: true })
    : '';

  return '<details class="tafsir-card tafsir-full" data-anchor="tafsir-' + Number(surah) + '-' + Number(ayah) + '">' +
    summaryHtml +
    '<div class="tafsir-body">' +
      tabbedHtml +
      ecoHtml +
      tafsirFootHtml(sourceLine, scholarId, surah, ayah) +
    '</div>' +
  '</details>';
}

var _TAFSIR_READER_SCALES = [0.91, 1, 1.14, 1.27];
var _tafsirReaderScale = 1;
var _activeTafsirNav = { prev: null, next: null };
var _tafsirKeyBound = false;

function _findTafsirNeighbors(surah, ayah) {
  var list = (typeof DEFAULT_TAFSIRS !== 'undefined' && Array.isArray(DEFAULT_TAFSIRS)) ? DEFAULT_TAFSIRS : [];
  var valid = list.filter(function (t) {
    return t && t.surah != null && t.ayah != null && t.status !== 'placeholder' && t.tafsir_text;
  }).sort(function (a, b) {
    if (a.surah !== b.surah) return a.surah - b.surah;
    return a.ayah - b.ayah;
  });
  var curIdx = valid.findIndex(function (t) { return t.surah === surah && t.ayah === ayah; });
  return {
    prev: curIdx > 0 ? valid[curIdx - 1] : null,
    next: (curIdx >= 0 && curIdx < valid.length - 1) ? valid[curIdx + 1] : null
  };
}

function _buildTafsirCopyText(surah, ayah) {
  var sNum = parseInt(surah, 10);
  var aNum = parseInt(ayah, 10);
  if (!sNum || !aNum) return '';
  var tafsir = (typeof getTafsirForAyah === 'function') ? getTafsirForAyah(sNum, aNum) : null;
  if (!tafsir || tafsir.status === 'placeholder' || !tafsir.tafsir_text) return '';

  var surahObj = (typeof getQuranById === 'function') ? getQuranById('q' + sNum) : null;
  var surahTitle = surahObj ? surahObj.title : ('Сура ' + sNum);
  var ayahInfo = null;
  if (surahObj && typeof parseAyahs === 'function') {
    var parsed = parseAyahs(surahObj);
    if (parsed[aNum - 1]) ayahInfo = parsed[aNum - 1];
  }

  var activeKey = 'ru';
  if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
    var activePanel = document.querySelector('.modal.tafsir-reader-modal .tafsir-tabpanel.is-active');
    if (activePanel && typeof activePanel.getAttribute === 'function') {
      activeKey = activePanel.getAttribute('data-tab-panel') || 'ru';
    }
  }

  var bodyText = String(tafsir.tafsir_text).trim();
  var sourceLine = _buildTafsirSourceLine(tafsir);
  if (activeKey === 'ar' && tafsir.secondary_arabic_ibn_kathir && tafsir.secondary_arabic_ibn_kathir.text) {
    var ikAr = tafsir.secondary_arabic_ibn_kathir;
    bodyText = String(ikAr.text).trim();
    sourceLine = (ikAr.scholar || 'Ибн Касир') + ' · ' + (ikAr.book || 'Тафсир аль-Куран аль-Азим');
  } else if (activeKey === 'abuadel' && typeof IqraTranslations !== 'undefined' && IqraTranslations.isAbuAdelLoaded()) {
    var aaCopy = IqraTranslations.getAbuAdelAyah(sNum, aNum);
    if (aaCopy) {
      bodyText = String(aaCopy).trim();
      sourceLine = IqraTranslations.ATTRIBUTION;
    }
  }

  var parts = ['Тафсир · ' + surahTitle + ' (' + sNum + ':' + aNum + ')'];
  if (ayahInfo && ayahInfo.ar) parts.push(ayahInfo.ar);
  if (ayahInfo && ayahInfo.trn) parts.push(ayahInfo.trn);
  parts.push(bodyText);
  if (sourceLine) parts.push('Источник: ' + sourceLine);
  parts.push('— Iqra | Читай');
  return parts.join('\n\n');
}

function copyTafsirReader(surah, ayah) {
  var text = _buildTafsirCopyText(surah, ayah);
  if (!text) return false;
  var msg = 'Тафсир скопирован';
  if (typeof copyToClipboard === 'function') {
    copyToClipboard(text, msg);
    if (copyToClipboard.length < 2 && typeof showMarkToast === 'function') {
      showMarkToast(msg);
    }
  } else if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () {
      if (typeof showMarkToast === 'function') showMarkToast(msg);
    }).catch(function () {});
  } else if (typeof showMarkToast === 'function') {
    showMarkToast(msg);
  }
  return true;
}

function _bindTafsirReaderKeys() {
  if (_tafsirKeyBound || typeof document === 'undefined') return;
  _tafsirKeyBound = true;
  document.addEventListener('keydown', function (ev) {
    if (!ev || (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight')) return;
    var bg = document.getElementById('modal-bg');
    var modal = document.getElementById('modal-content');
    if (!bg || !bg.classList.contains('active') || !modal || !modal.classList.contains('tafsir-reader-modal')) return;
    var activeTag = (document.activeElement && document.activeElement.tagName) ? document.activeElement.tagName.toUpperCase() : '';
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
    if (ev.key === 'ArrowLeft' && _activeTafsirNav.prev) {
      ev.preventDefault();
      openTafsirReader(_activeTafsirNav.prev.surah, _activeTafsirNav.prev.ayah);
    } else if (ev.key === 'ArrowRight' && _activeTafsirNav.next) {
      ev.preventDefault();
      openTafsirReader(_activeTafsirNav.next.surah, _activeTafsirNav.next.ayah);
    }
  });
}

function setTafsirReaderScale(delta, surah, ayah) {
  var curIdx = _TAFSIR_READER_SCALES.indexOf(_tafsirReaderScale);
  if (curIdx === -1) curIdx = 1;
  var nextIdx = Math.max(0, Math.min(_TAFSIR_READER_SCALES.length - 1, curIdx + delta));
  _tafsirReaderScale = _TAFSIR_READER_SCALES[nextIdx];
  var modal = document.getElementById('modal-content');
  if (modal && modal.classList.contains('tafsir-reader-modal')) {
    modal.style.setProperty('--tafsir-scale', String(_tafsirReaderScale));
    var lbl = modal.querySelector('.tr-scale-val');
    if (lbl) lbl.textContent = Math.round(_tafsirReaderScale * 100) + '%';
  } else if (surah && ayah) {
    openTafsirReader(surah, ayah);
  }
}

function openTafsirReader(surah, ayah, opts) {
  var sNum = parseInt(surah, 10);
  var aNum = parseInt(ayah, 10);
  if (!sNum || !aNum) return;
  var tafsir = (typeof getTafsirForAyah === 'function') ? getTafsirForAyah(sNum, aNum) : null;
  if (!tafsir || tafsir.status === 'placeholder' || !tafsir.tafsir_text) return;

  var modal = document.getElementById('modal-content');
  var bg = document.getElementById('modal-bg');
  if (!modal || !bg) return;

  var surahObj = (typeof getQuranById === 'function') ? getQuranById('q' + sNum) : null;
  var surahTitle = surahObj ? surahObj.title : ('Сура ' + sNum);
  var ayahInfo = null;
  var surahTotalAyahs = 0;
  if (surahObj && typeof parseAyahs === 'function') {
    var parsed = parseAyahs(surahObj);
    surahTotalAyahs = parsed.length;
    if (parsed[aNum - 1]) ayahInfo = parsed[aNum - 1];
  }

  var scholarId = (tafsir.source && tafsir.source.scholar_id) ? tafsir.source.scholar_id : 'ibn_kathir';
  var sourceLine = _buildTafsirSourceLine(tafsir);
  var tabbedHtml = _buildTafsirTabbedHtml(tafsir, sNum, aNum, 'modal');

  var neighbors = _findTafsirNeighbors(sNum, aNum);
  _activeTafsirNav = neighbors;
  _bindTafsirReaderKeys();

  var surahId = surahObj ? surahObj.id : ('q' + sNum);
  var ecoModalHtml = (typeof renderAyahEcosystemDetails === 'function')
    ? renderAyahEcosystemDetails('ayah:' + surahId + '#' + aNum, { compact: false })
    : '';

  var prevBtn = neighbors.prev
    ? '<button type="button" class="btn secondary tr-nav-btn" data-click=\'[["openTafsirReader",' + neighbors.prev.surah + ',' + neighbors.prev.ayah + ']]\'><svg class="ico ico-sm"><use href="#i-arrow-left"/></svg>Аят ' + neighbors.prev.surah + ':' + neighbors.prev.ayah + '</button>'
    : '<span></span>';
  var nextBtn = neighbors.next
    ? '<button type="button" class="btn secondary tr-nav-btn" data-click=\'[["openTafsirReader",' + neighbors.next.surah + ',' + neighbors.next.ayah + ']]\'>Аят ' + neighbors.next.surah + ':' + neighbors.next.ayah + '<svg class="ico ico-sm"><use href="#i-arrow-right"/></svg></button>'
    : '<span></span>';

  var kickerText = 'Тафсир · ' + sNum + ':' + aNum + (surahTotalAyahs > 0 ? (' · аят ' + aNum + ' из ' + surahTotalAyahs) : '');

  modal.className = 'modal tafsir-reader-modal';
  if (typeof modal.setAttribute === 'function') {
    modal.setAttribute('data-tafsir-surah', String(sNum));
    modal.setAttribute('data-tafsir-ayah', String(aNum));
  }
  modal.style.setProperty('--tafsir-scale', String(_tafsirReaderScale));
  modal.innerHTML =
    '<div class="tr-head">' +
      '<div class="tr-head-title">' +
        '<div class="tr-kicker">' + esc(kickerText) + '</div>' +
        '<h2 class="tr-title">' + esc(surahTitle) + '</h2>' +
      '</div>' +
      '<div class="tr-head-controls">' +
        '<div class="tr-scale-seg" role="group" aria-label="Размер шрифта тафсира">' +
          '<button type="button" class="tr-scale-btn" data-click=\'[["setTafsirReaderScale",-1,' + sNum + ',' + aNum + ']]\' aria-label="Уменьшить шрифт">A-</button>' +
          '<span class="tr-scale-val">' + Math.round(_tafsirReaderScale * 100) + '%</span>' +
          '<button type="button" class="tr-scale-btn" data-click=\'[["setTafsirReaderScale",1,' + sNum + ',' + aNum + ']]\' aria-label="Увеличить шрифт">A+</button>' +
        '</div>' +
        '<button type="button" class="sm-close" aria-label="Закрыть" data-click=\'[["closeModal"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
    '</div>' +
    '<div class="tr-scroll" id="tr-scroll">' +
      (ayahInfo ? (
        '<div class="tr-ayah-quote">' +
          '<div class="tr-ayah-ar ar-font" dir="rtl" lang="ar">' + esc(ayahInfo.ar) + '</div>' +
          (ayahInfo.trn ? '<div class="tr-ayah-trn">' + esc(ayahInfo.trn) + '</div>' : '') +
        '</div>'
      ) : '') +
      tabbedHtml +
      ecoModalHtml +
      '<div class="tr-source-box">' +
        '<div class="tr-source-line">' + esc(sourceLine) + '</div>' +
        '<div class="tr-source-actions">' +
          '<button type="button" class="btn secondary btn-inline tr-scholar-btn" data-click=\'[["openScholarInfo","' + escAttr(scholarId) + '"]]\'><svg class="ico ico-sm"><use href="#i-info"/></svg> Справка об издании</button>' +
          '<button type="button" class="btn secondary btn-inline tr-copy-btn" data-click=\'[["copyTafsirReader",' + sNum + ',' + aNum + ']]\'><svg class="ico ico-sm"><use href="#i-copy"/></svg> Скопировать тафсир</button>' +
          '<button type="button" class="btn secondary btn-inline tr-error-btn" data-click=\'[["openTextErrorReport",' + sNum + ',' + aNum + ',"tafsir"]]\'>Сообщить об ошибке</button>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="tr-nav-row">' +
      prevBtn +
      '<button type="button" class="btn secondary tr-close-btn" data-click=\'[["closeModal"]]\'>Закрыть</button>' +
      nextBtn +
    '</div>';

  bg.style.backgroundColor = '';
  bg.style.backdropFilter = '';
  bg.style.webkitBackdropFilter = '';
  bg.classList.add('active');

  var scrollEl = modal.querySelector('.tr-scroll');
  if (scrollEl) scrollEl.scrollTop = 0;

  var _restoreModalState = function () {
    if (!opts) return;
    if (opts.tab) {
      var tBtn = modal.querySelector('.tafsir-tab[data-tab-target="' + opts.tab + '"]');
      if (tBtn && typeof toggleTafsirTab === 'function') toggleTafsirTab(tBtn);
    }
    if (typeof opts.scrollTop === 'number' && scrollEl) {
      scrollEl.scrollTop = Math.max(0, opts.scrollTop);
    }
  };
  if (opts) {
    _restoreModalState();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(function () {
        _restoreModalState();
        setTimeout(_restoreModalState, 80);
      });
    }
  }
  if (typeof loadAsbabForTafsir === 'function') {
    var asbabP = loadAsbabForTafsir(sNum, aNum);
    if (opts && asbabP && typeof asbabP.then === 'function') {
      asbabP.then(function () {
        _restoreModalState();
      });
    }
  }
}

function toggleTafsirTab(btnEl, ev) {
  if (ev) {
    if (typeof ev.preventDefault === 'function') ev.preventDefault();
    if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
  }
  if (!btnEl) return '';
  var target = btnEl.getAttribute('data-tab-target');
  if (!target) return '';
  var root = (typeof btnEl.closest === 'function') ? btnEl.closest('.tafsir-tabbed') : null;
  if (!root) return target;

  var buttons = root.querySelectorAll('[role="tab"]');
  Array.prototype.forEach.call(buttons, function (b) {
    var active = b.getAttribute('data-tab-target') === target;
    b.setAttribute('aria-selected', active ? 'true' : 'false');
    if (b.classList) b.classList.toggle('is-active', active);
  });

  var panels = root.querySelectorAll('[role="tabpanel"]');
  Array.prototype.forEach.call(panels, function (p) {
    var active = p.getAttribute('data-tab-panel') === target;
    p.hidden = !active;
    if (p.classList) p.classList.toggle('is-active', active);
  });

  return target;
}

function toggleTafsirDisclosure(summaryEl, ev) {
  if (ev) {
    if (typeof ev.preventDefault === 'function') ev.preventDefault();
    if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
  }
  var details = (summaryEl && typeof summaryEl.closest === 'function')
    ? summaryEl.closest('details')
    : (summaryEl && summaryEl.parentNode);
  if (!details || String(details.tagName || '').toUpperCase() !== 'DETAILS') return false;
  var nextOpen = !details.open;
  details.open = nextOpen;
  if (summaryEl && typeof summaryEl.setAttribute === 'function') {
    summaryEl.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
  }
  if (nextOpen) {
    ensureAbuAdelLoadedForDom();
    var anchorAttr = (typeof details.getAttribute === 'function') ? (details.getAttribute('data-anchor') || '') : '';
    var am = /^tafsir-(\d+)-(\d+)$/.exec(anchorAttr);
    if (am && typeof loadAsbabForTafsir === 'function') loadAsbabForTafsir(Number(am[1]), Number(am[2]));
  }
  return nextOpen;
}

var _activeSplitTafsirCtx = { surah: 0, ayah: 0 };

function _syncSplitTafsirToggleBtn(isOpen) {
  if (typeof document === 'undefined') return;
  var btn = document.getElementById('qd-split-tafsir-btn');
  if (btn) btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
}

function closeQuranSplitTafsir() {
  if (typeof document === 'undefined') return false;
  var shell = document.getElementById('quran-split-shell');
  var pane = document.getElementById('quran-split-pane');
  var backdrop = document.getElementById('quran-split-backdrop');
  var body = document.getElementById('quran-split-pane-body');
  if (shell && shell.classList) shell.classList.remove('has-split-tafsir');
  if (pane) pane.hidden = true;
  if (backdrop) backdrop.hidden = true;
  if (body) body.innerHTML = '';
  _activeSplitTafsirCtx = { surah: 0, ayah: 0 };
  _syncSplitTafsirToggleBtn(false);
  return true;
}

function getActiveSplitTafsirState() {
  if (typeof document === 'undefined') {
    return { isOpen: false, surah: 0, ayah: 0, scrollTop: 0, tab: '' };
  }
  var shell = document.getElementById('quran-split-shell');
  var pane = document.getElementById('quran-split-pane');
  var body = document.getElementById('quran-split-pane-body');
  var isOpen = !!(pane && !pane.hidden && shell && shell.classList && shell.classList.contains('has-split-tafsir'));
  var activeTab = '';
  if (isOpen && body && typeof body.querySelector === 'function') {
    var tabBtn = body.querySelector('.tafsir-tab.is-active[data-tab-target]');
    if (tabBtn) activeTab = tabBtn.getAttribute('data-tab-target') || '';
  }
  return {
    isOpen: isOpen,
    surah: isOpen ? (_activeSplitTafsirCtx.surah || 0) : 0,
    ayah: isOpen ? (_activeSplitTafsirCtx.ayah || 0) : 0,
    scrollTop: (isOpen && body && typeof body.scrollTop === 'number') ? body.scrollTop : 0,
    tab: activeTab
  };
}

function openQuranSplitTafsir(surah, ayah, opts) {
  if (typeof document === 'undefined') return false;
  var sNum = parseInt(surah, 10);
  var aNum = parseInt(ayah, 10);
  if (!sNum || !aNum) return false;
  var tafsir = (typeof getTafsirForAyah === 'function') ? getTafsirForAyah(sNum, aNum) : null;
  var isPlaceholderSplit = !tafsir || tafsir.status === 'placeholder' || !tafsir.tafsir_text ||
    String(tafsir.tafsir_text).indexOf('Ин ша Аллах, здесь скоро появится тафсир') !== -1;

  var shell = document.getElementById('quran-split-shell');
  var pane = document.getElementById('quran-split-pane');
  var body = document.getElementById('quran-split-pane-body');
  if (!shell || !pane || !body) return false;

  var surahObj = (typeof getQuranById === 'function') ? getQuranById('q' + sNum) : null;
  var surahTitle = surahObj ? surahObj.title : ('Сура ' + sNum);
  var ayahInfo = null;
  if (surahObj && typeof parseAyahs === 'function') {
    var parsed = parseAyahs(surahObj);
    if (parsed[aNum - 1]) ayahInfo = parsed[aNum - 1];
  }

  var scholarId = isPlaceholderSplit ? 'abu_adel' : ((tafsir.source && tafsir.source.scholar_id) ? tafsir.source.scholar_id : 'ibn_kathir');
  var sourceLine = isPlaceholderSplit
    ? ((typeof IqraTranslations !== 'undefined' && IqraTranslations.ATTRIBUTION) || 'Абу Адель')
    : _buildTafsirSourceLine(tafsir);
  var splitPhPrefix = 'tt_split_' + sNum + '_' + aNum + '_';
  var tabbedHtml = isPlaceholderSplit
    ? ('<div class="tafsir-tabbed" data-tafsir-ctx="' + escAttr(splitPhPrefix) + '" data-asbab-verse="' + sNum + ':' + aNum + '">' +
        '<div class="tafsir-tabs" role="tablist" aria-label="Разделы тафсира">' +
          '<button type="button" role="tab" id="' + splitPhPrefix + 'btn_abuadel" aria-selected="true" aria-controls="' + splitPhPrefix + 'panel_abuadel" data-tab-target="abuadel" class="tafsir-tab is-active" data-click=\'[["toggleTafsirTab",{"$":"el"},{"$":"event"}]]\'>Абу Адель</button>' +
        '</div>' +
        '<div role="tabpanel" id="' + splitPhPrefix + 'panel_abuadel" aria-labelledby="' + splitPhPrefix + 'btn_abuadel" data-tab-panel="abuadel" class="tafsir-tabpanel is-active">' +
          '<div class="tafsir-abuadel-slot" data-abuadel-surah="' + sNum + '" data-abuadel-ayah="' + aNum + '">' + _buildAbuAdelBoxHtml(sNum, aNum, false) + '</div>' +
        '</div>' +
      '</div>')
    : _buildTafsirTabbedHtml(tafsir, sNum, aNum, 'split');
  if (!tabbedHtml) return false;
  if (typeof IqraTranslations !== 'undefined' && !IqraTranslations.isAbuAdelLoaded()) ensureAbuAdelLoadedForDom();

  var surahId = surahObj ? surahObj.id : ('q' + sNum);
  var ecoHtml = (typeof renderAyahEcosystemDetails === 'function')
    ? renderAyahEcosystemDetails('ayah:' + surahId + '#' + aNum, { compact: true })
    : '';

  body.innerHTML =
    '<div class="qsp-head">' +
      '<div>' +
        '<div class="qsp-kicker">Тафсир · ' + sNum + ':' + aNum + '</div>' +
        '<div class="qsp-title">' + esc(surahTitle) + '</div>' +
      '</div>' +
      '<button type="button" class="qsp-close" aria-label="Скрыть панель тафсира" data-click=\'[["closeQuranSplitTafsir"]]\'><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    (ayahInfo ? (
      '<div class="qsp-quote">' +
        '<div class="qsp-quote-ar ar-font" dir="rtl" lang="ar">' + esc(ayahInfo.ar) + '</div>' +
        (ayahInfo.trn ? '<div class="qsp-quote-trn">' + esc(ayahInfo.trn) + '</div>' : '') +
      '</div>'
    ) : '') +
    tabbedHtml +
    ecoHtml +
    '<div class="qsp-foot">' +
      '<span class="tafsir-source">' + esc(sourceLine) + '</span>' +
      '<div class="tafsir-foot-actions">' +
        (isPlaceholderSplit
          ? '<button type="button" class="btn secondary" data-click=\'[["openSourcesTransparencyModal"]]\'><svg class="ico ico-sm"><use href="#i-info"/></svg> Источники</button>'
          : '<button type="button" class="btn secondary" data-click=\'[["openTafsirReader",' + sNum + ',' + aNum + ']]\'><svg class="ico ico-sm"><use href="#i-eye"/></svg> На весь экран</button>' +
            '<button type="button" class="btn secondary" data-click="' + escAttr(JSON.stringify([['openScholarInfo', String(scholarId)]])) + '"><svg class="ico ico-sm"><use href="#i-info"/></svg> Справка</button>') +
      '</div>' +
    '</div>';

  pane.hidden = false;
  var backdrop = document.getElementById('quran-split-backdrop');
  if (backdrop) backdrop.hidden = false;
  if (shell.classList) shell.classList.add('has-split-tafsir');
  body.scrollTop = 0;
  _activeSplitTafsirCtx = { surah: sNum, ayah: aNum };
  _syncSplitTafsirToggleBtn(true);

  var _restoreSplitState = function () {
    if (!opts) return;
    if (opts.tab) {
      var tabBtn = body.querySelector('.tafsir-tab[data-tab-target="' + opts.tab + '"]');
      if (tabBtn && typeof toggleTafsirTab === 'function') toggleTafsirTab(tabBtn);
    }
    if (typeof opts.scrollTop === 'number') {
      body.scrollTop = Math.max(0, opts.scrollTop);
    }
  };
  if (opts) {
    _restoreSplitState();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(function () {
        _restoreSplitState();
        setTimeout(_restoreSplitState, 80);
      });
    }
  }
  if (typeof loadAsbabForTafsir === 'function') {
    var p = loadAsbabForTafsir(sNum, aNum);
    if (opts && p && typeof p.then === 'function') {
      p.then(function () {
        _restoreSplitState();
      });
    }
  }
  return true;
}

function toggleQuranSplitTafsir(surah, ayah) {
  if (typeof document === 'undefined') return false;
  var pane = document.getElementById('quran-split-pane');
  var shell = document.getElementById('quran-split-shell');
  var isOpen = !!(pane && !pane.hidden && shell && shell.classList && shell.classList.contains('has-split-tafsir'));
  var sReq = parseInt(surah, 10) || 0;
  var aReq = parseInt(ayah, 10) || 0;

  if (isOpen && (!sReq || (_activeSplitTafsirCtx.surah === sReq && (!aReq || _activeSplitTafsirCtx.ayah === aReq)))) {
    closeQuranSplitTafsir();
    return false;
  }
  if (sReq && aReq) {
    return openQuranSplitTafsir(sReq, aReq);
  }

  var qId = (typeof activeQuranId === 'string' && activeQuranId) ? activeQuranId : '';
  var m = /^q(\d+)$/.exec(qId);
  var sNum = sReq || (m ? parseInt(m[1], 10) : 0);
  if (!sNum) {
    if (typeof showMarkToast === 'function') showMarkToast('Тафсир доступен для сур Корана');
    return false;
  }

  var prefAyah = aReq || ((typeof activeQuranAyahIdx === 'number' && activeQuranAyahIdx >= 0) ? (activeQuranAyahIdx + 1) : 1);
  if (openQuranSplitTafsir(sNum, prefAyah)) return true;
  for (var n = 1; n <= 40; n++) {
    if (openQuranSplitTafsir(sNum, n)) return true;
  }
  if (typeof showMarkToast === 'function') showMarkToast('Тафсир для этой суры пока не добавлен');
  return false;
}

async function loadAndShowAbuAdelTafsir(surah, ayah) {
  if (typeof IqraTranslations === 'undefined' || typeof IqraTranslations.loadAbuAdel !== 'function') return false;
  var doc = await IqraTranslations.loadAbuAdel();
  _hydrateAbuAdelDom(!doc);
  if (!doc) {
    if (typeof showMarkToast === 'function') showMarkToast('Не удалось загрузить толкование Абу Адель');
    return false;
  }
  var s = Number(surah), a = Number(ayah);
  var txt = IqraTranslations.getAbuAdelAyah(s, a);
  var nodes = document.querySelectorAll('[data-anchor="tafsir-' + s + '-' + a + '"]');
  nodes.forEach(function (det) {
    det.open = true;
  });
  return !!txt;
}

window.ensureAbuAdelLoadedForDom = ensureAbuAdelLoadedForDom;
window.loadAndShowAbuAdelTafsir = loadAndShowAbuAdelTafsir;
window.toggleTafsirTab = toggleTafsirTab;
window.toggleTafsirDisclosure = toggleTafsirDisclosure;
window.openTafsirReader = openTafsirReader;
window.setTafsirReaderScale = setTafsirReaderScale;
window.copyTafsirReader = copyTafsirReader;
window._buildTafsirCopyText = _buildTafsirCopyText;
window.formatTafsirText = formatTafsirText;
window.formatArabicTafsirText = formatArabicTafsirText;
window.openQuranSplitTafsir = openQuranSplitTafsir;
window.closeQuranSplitTafsir = closeQuranSplitTafsir;
window.toggleQuranSplitTafsir = toggleQuranSplitTafsir;
window.getActiveSplitTafsirState = getActiveSplitTafsirState;
