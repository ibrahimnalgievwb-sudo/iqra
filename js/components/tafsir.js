"use strict";

/* ============================================================
   TAFSIR.JS — Единая разметка тафсира + полноэкранный режим чтения
   Проект «Икра» · v497
   Зависимости (глобальные): esc, escNl, escAttr, getTafsirForAyah,
   openScholarInfo (scholar-modal.js), IqraScholars.
   ============================================================ */

/* Пояснения к терминам, которые подсказываются читателю в тексте тафсира */
const TAFSIR_TERMS = {
  'тасмию': '(произнесение «Бисмиллях»)',
  'тасмия': '(произнесение «Бисмиллях»)',
  'тасмии': '(произнесения «Бисмиллях»)',
  'басмаллы': '(фразы «Бисмиллях»)',
  'басмалла': '(фраза «Бисмиллях»)',
  'исраилят': '(предания израильтян)',
  'исраилийят': '(предания израильтян)',
  'иснадом': '(цепочкой передатчиков)',
  'иснад': '(цепочка передатчиков)',
  'кадариты': '(секта, отрицающая предопределение)',
  'джабриты': '(секта, отрицающая свободу воли)'
};

/* Резервный список имён на случай отсутствия IqraScholars */
const TAFSIR_SCHOLARS = [
  { names: ['Ибн ‘Аббас', 'Ибн Аббас', 'Ибн ‘Аббаса', 'Ибн Аббаса'], id: 'ibn_abbas' },
  { names: ['Абу Хурайра', 'Абу Хурайры'], id: 'abu_hurayra' },
  { names: ['Умм Салама', 'Умм Саламы'], id: 'umm_salama' },
  { names: ['‘Аиша', '‘Аиши', 'Аиша', 'Аиши'], id: 'aisha' },
  { names: ['‘Убада ибн Самит', '‘Убады ибн Самита'], id: 'ubada_ibn_samit' },
  { names: ['‘Ади ибн Хатим', '‘Адия ибн Хатима', 'Ади ибн Хатим'], id: 'adi_ibn_hatim' },
  { names: ['Уаиль ибн Хаджар', 'Уаиля ибн Хаджара'], id: 'wail_ibn_hajar' }
];

function tafsirScholarLink(scholarId, label) {
  var safeId = escAttr(scholarId);
  return '<span role="button" tabindex="0" class="scholar-link" data-scholar-id="' + safeId + '" onclick="event.preventDefault();event.stopPropagation();openScholarInfo(\'' + safeId + '\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();event.stopPropagation();openScholarInfo(\'' + safeId + '\')}">' + label + '</span>';
}

function _linkifyTafsirSafeHtml(safeHtml) {
  var out = safeHtml == null ? '' : String(safeHtml);
  if (typeof IqraScholars !== 'undefined' && typeof IqraScholars.linkifyScholars === 'function') {
    out = IqraScholars.linkifyScholars(out);
  } else {
    TAFSIR_SCHOLARS.forEach(function (scholar) {
      scholar.names.forEach(function (name) {
        var safeName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        var regex = new RegExp('(^|\\s|[.,!?()«»"\'])(' + safeName + ')(?=\\s|[.,!?()«»"\']|$)', 'g');
        out = out.split(/(<[^>]+>)/g).map(function (seg, idx) {
          return idx % 2 === 0 ? seg.replace(regex, function (m, pre, nm) { return pre + tafsirScholarLink(scholar.id, nm); }) : seg;
        }).join('');
      });
    });
  }
  if (typeof IqraScholars !== 'undefined' && typeof IqraScholars.formatSacredTermsHtml === 'function') {
    out = IqraScholars.formatSacredTermsHtml(out);
  }
  return out;
}

function _formatInlineTafsirSegment(rawParagraph) {
  if (!rawParagraph) return '';
  var html = escNl(rawParagraph).replace(/\[\[([\s\S]*?)\]\]/g, function (_m, inner) {
    var clean = String(inner || '').trim();
    return clean ? '<span class="tafsir-inline-note">(прим.: ' + clean + ')</span>' : '';
  });

  Object.keys(TAFSIR_TERMS).forEach(function (term) {
    var regex = new RegExp('(^|\\s|[.,!?()«»"\'])(' + term + ')(?=\\s|[.,!?()«»"\']|$)', 'gi');
    html = html.replace(regex, '$1<span class="tafsir-term">$2 ' + TAFSIR_TERMS[term] + '</span>');
  });

  return _linkifyTafsirSafeHtml(html);
}

/* Форматирование русского текста с поддержкой [[Введение к суре]] и [[прим.]] без изменения исходного текста в базе */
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
        ? 'Историческая справка · Аль-Мунтахаб'
        : 'Введение к суре · Аль-Мунтахаб';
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

/* Чистый арабский текст без HTML-тегов: экранирование + абзацы */
function formatArabicTafsirText(text) {
  if (!text) return '';
  var normalized = String(text).replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';
  var paras = normalized.split(/\n+/).map(function (p) { return p.trim(); }).filter(Boolean);
  return paras.map(function (p) {
    return '<p class="tafsir-ar-para">' + esc(p) + '</p>';
  }).join('');
}

function _buildTafsirSourceLine(tafsir) {
  var scholar = tafsir.source && tafsir.source.scholar ? tafsir.source.scholar : 'Аль-Мунтахаб';
  var book = (tafsir.source && tafsir.source.book) ? tafsir.source.book : '';
  var translator = (tafsir.source && tafsir.source.translator) ? tafsir.source.translator : (tafsir.translator || '');
  var volume = (tafsir.source && tafsir.source.volume) ? ('т. ' + tafsir.source.volume) : '';
  var page = (tafsir.source && tafsir.source.page) ? tafsir.source.page : '';
  return [scholar, book, translator ? ('пер. ' + translator) : '', volume, page].filter(Boolean).join(' · ');
}

function _buildTafsirTabbedHtml(tafsir, surah, ayah, mode) {
  var ruHtml = formatTafsirText(tafsir.tafsir_text);
  if (!ruHtml) return '';

  var ruAuthorNote = (tafsir.translator || (tafsir.source && tafsir.source.translator))
    ? '<div class="tafsir-panel-meta">Академический перевод: ' + esc(tafsir.translator || tafsir.source.translator) + ' · Министерство вакуфов Египта / Аль-Азхар</div>'
    : '';

  var tabs = [
    {
      key: 'ru',
      label: 'Аль-Мунтахаб (рус.)',
      html: ruAuthorNote + '<div class="' + (mode === 'modal' ? 'tr-body' : 'tafsir-ru-body') + '">' + ruHtml + '</div>'
    }
  ];

  if (tafsir.arabic_original && tafsir.arabic_original.text) {
    var arScholar = tafsir.arabic_original.scholar || 'Аль-Мунтахаб';
    var arBook = tafsir.arabic_original.book || 'المنتخب في تفسير القرآن الكريم';
    tabs.push({
      key: 'ar',
      label: 'Араб. (Аль-Мунтахаб)',
      html: '<div class="tafsir-original-section">' +
        '<div class="tafsir-original-head">' +
          '<span class="tafsir-original-badge">Оригинал (арабский)</span>' +
          '<span class="tafsir-original-source">' + _linkifyTafsirSafeHtml(esc(arScholar)) + ' · ' + esc(arBook) + '</span>' +
        '</div>' +
        '<div class="tafsir-original-text ar-font" dir="rtl" lang="ar">' +
          formatArabicTafsirText(tafsir.arabic_original.text) +
        '</div>' +
      '</div>'
    });
  }

  if (tafsir.secondary_russian_ibn_kathir && tafsir.secondary_russian_ibn_kathir.text) {
    var ikRu = tafsir.secondary_russian_ibn_kathir;
    var ikRuScholar = ikRu.scholar || 'Ибн Касир';
    var ikRuBook = ikRu.book || 'Тафсир аль-Куран аль-Азим (т. 1)';
    var ikRuTranslator = ikRu.translator ? (' · пер. ' + ikRu.translator) : '';
    var ikRuNote = ikRu.note || 'Отдельная вкладка с русским тафсиром (том 1, не входит в ФСЭМ № 5160/5161).';
    var ikRuHadiths = _buildTafsirHadithsHtml(ikRu);
    var ikRuIsrailiyat = (ikRu.israiliyat_note && ikRu.israiliyat_note.present)
      ? '<div class="tafsir-israiliyat"><b>Памятка об исраилят:</b> ' + _linkifyTafsirSafeHtml(esc(ikRu.israiliyat_note.text)) + '</div>'
      : '';
    tabs.push({
      key: 'ibn_kathir_ru',
      label: 'Ибн Касир (рус.)',
      html: '<div class="tafsir-secondary-ru-section">' +
        '<div class="tafsir-original-head">' +
          '<span class="tafsir-original-badge is-secondary">Дополнительно · Русский текст (т. 1)</span>' +
          '<span class="tafsir-original-source">' + _linkifyTafsirSafeHtml(esc(ikRuScholar)) + ' · «' + esc(ikRuBook) + '»' + esc(ikRuTranslator) + '</span>' +
        '</div>' +
        '<div class="tafsir-secondary-note">' + esc(ikRuNote) + '</div>' +
        '<div class="' + (mode === 'modal' ? 'tr-body' : 'tafsir-ru-body') + '">' + formatTafsirText(ikRu.text) + '</div>' +
        ikRuHadiths +
        ikRuIsrailiyat +
      '</div>'
    });
  }

  if (tafsir.secondary_arabic_ibn_kathir && tafsir.secondary_arabic_ibn_kathir.text) {
    var ikScholar = tafsir.secondary_arabic_ibn_kathir.scholar || 'Ибн Касир';
    var ikBook = tafsir.secondary_arabic_ibn_kathir.book || 'Тафсир аль-Куран аль-Азим';
    var ikNote = tafsir.secondary_arabic_ibn_kathir.note || 'Отдельный классический труд на арабском языке (без русского перевода в приложении).';
    tabs.push({
      key: 'ibn_kathir_ar',
      label: 'Ибн Касир (араб.)',
      html: '<div class="tafsir-original-section is-secondary">' +
        '<div class="tafsir-original-head">' +
          '<span class="tafsir-original-badge is-secondary">Дополнительно · Оригинал (арабский)</span>' +
          '<span class="tafsir-original-source">' + _linkifyTafsirSafeHtml(esc(ikScholar)) + ' · «' + esc(ikBook) + '»</span>' +
        '</div>' +
        '<div class="tafsir-secondary-note">' + esc(ikNote) + '</div>' +
        '<div class="tafsir-original-text ar-font" dir="rtl" lang="ar">' +
          formatArabicTafsirText(tafsir.secondary_arabic_ibn_kathir.text) +
        '</div>' +
      '</div>'
    });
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
      'onclick="toggleTafsirTab(this,event)">' + esc(t.label) + '</button>';
  }).join('');

  var tabPanels = tabs.map(function (t, i) {
    var active = i === 0;
    return '<div role="tabpanel" id="' + idPrefix + 'panel_' + t.key + '" ' +
      'aria-labelledby="' + idPrefix + 'btn_' + t.key + '" ' +
      'data-tab-panel="' + t.key + '" ' +
      'class="tafsir-tabpanel' + (active ? ' is-active' : '') + '"' +
      (active ? '' : ' hidden') + '>' + t.html + '</div>';
  }).join('');

  return '<div class="tafsir-tabbed" data-tafsir-ctx="' + escAttr(idPrefix) + '">' +
    '<div class="tafsir-tabs" role="tablist" aria-label="Источники и языки тафсира">' + tabButtons + '</div>' +
    tabPanels +
  '</div>';
}

/* Сводка «Справка» + «Открыть крупно» + источник — нижняя строка карточки тафсира */
function tafsirFootHtml(sourceLine, scholarId, surah, ayah) {
  var openReaderBtn = (surah && ayah)
    ? '<button type="button" onclick="event.preventDefault();event.stopPropagation();openTafsirReader(' + Number(surah) + ',' + Number(ayah) + ')" class="btn secondary tafsir-read-btn">' +
        '<svg class="ico ico-sm"><use href="#i-eye"/></svg> Открыть крупно' +
      '</button>'
    : '';
  return '<div class="tafsir-foot">' +
    '<div class="tafsir-source">' + _linkifyTafsirSafeHtml(esc(sourceLine)) + '</div>' +
    '<div class="tafsir-foot-actions">' +
      openReaderBtn +
      '<button type="button" onclick="event.preventDefault();event.stopPropagation();openScholarInfo(\'' + escAttr(scholarId) + '\')" class="btn secondary tafsir-info-btn">' +
        '<svg class="ico ico-sm"><use href="#i-info"/></svg> Справка' +
      '</button>' +
    '</div>' +
  '</div>';
}

function _buildTafsirHadithsHtml(tafsir) {
  if (!tafsir || !Array.isArray(tafsir.hadiths) || !tafsir.hadiths.length) return '';
  return '<div class="tafsir-hadiths"><div class="tafsir-hadiths-title">Хадисы в тафсире</div>' +
    tafsir.hadiths.map(function (h) {
      var hTransmitter = h.transmitter || '';
      var hTransmitterId = h.transmitter_id || '';
      var hSource = h.source || '';
      var hStatus = h.status || '';
      var statusLabels = {
        sahih: 'Достоверный (сахих)',
        hasan: 'Хороший (хасан)',
        daif: 'Слабый (да‘иф)',
        requires_verification: 'Требует уточнения'
      };
      var statusLabel = statusLabels[hStatus] || hStatus;
      var statusClass = hStatus === 'sahih' ? 'is-sahih' : (hStatus === 'hasan' ? 'is-hasan' : 'is-other');
      var transmitterClickable = hTransmitterId
        ? tafsirScholarLink(hTransmitterId, esc(hTransmitter))
        : _linkifyTafsirSafeHtml(esc(hTransmitter));
      var cleanHadithText = String(h.text || '').trim().replace(/^[«»""']+|[«»""']+$/g, '').trim();
      return '<div class="tafsir-hadith">' +
        '<div class="tafsir-hadith-text">«' + _linkifyTafsirSafeHtml(esc(cleanHadithText)) + '»</div>' +
        '<div class="tafsir-hadith-meta">Передал: ' + transmitterClickable + ' · Источник: ' + _linkifyTafsirSafeHtml(esc(hSource)) + ' · <span class="tafsir-status ' + statusClass + '">' + esc(statusLabel) + '</span></div>' +
      '</div>';
    }).join('') +
  '</div>';
}

function getSmartTafsirHtml(item, ayahNum) {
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
  if (!tafsir) return '';

  var isPlaceholder = tafsir.status === 'placeholder' || !tafsir.tafsir_text ||
    String(tafsir.tafsir_text).indexOf('Ин ша Аллах, здесь скоро появится тафсир') !== -1;
  if (isPlaceholder) {
    return '<details class="tafsir-card tafsir-placeholder">' +
      '<summary class="tafsir-summary" aria-expanded="false" onclick="toggleTafsirDisclosure(this,event)">' +
        '<span class="tafsir-arrow" aria-hidden="true"></span>' +
        '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-book"/></svg>' +
        '<span class="tafsir-summary-label">Тафсир</span>' +
        '<span class="tafsir-badge placeholder">В подготовке</span>' +
        '<span class="tafsir-state-hint" aria-hidden="true"></span>' +
      '</summary>' +
      '<div class="tafsir-body">' +
        '<div class="tafsir-placeholder-box">' +
          '<div class="tafsir-placeholder-title">Ин ша Аллах, здесь скоро появится тафсир</div>' +
          '<div class="tafsir-placeholder-desc">Материал готовится по проверенным источникам. В соответствии с Законом № 0 проекта, публикация непроверенных или сгенерированных ИИ толкований категорически запрещена.</div>' +
        '</div>' +
      '</div>' +
    '</details>';
  }

  var badgeHtml = (tafsir.status === 'text_verified' || tafsir.verification_label)
    ? '<span class="tafsir-badge verified">' + esc(tafsir.verification_label || 'Сверено с независимыми источниками') + '</span>'
    : '';

  var summaryHtml =
    '<summary class="tafsir-summary" aria-expanded="false" onclick="toggleTafsirDisclosure(this,event)">' +
      '<span class="tafsir-arrow" aria-hidden="true"></span>' +
      '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-book"/></svg>' +
      '<span class="tafsir-summary-label">Тафсир</span>' +
      badgeHtml +
      '<span class="tafsir-state-hint" aria-hidden="true"></span>' +
    '</summary>';

  var scholarId = (tafsir.source && tafsir.source.scholar_id) ? tafsir.source.scholar_id : 'muntahab';
  var sourceLine = _buildTafsirSourceLine(tafsir);
  var tabbedHtml = _buildTafsirTabbedHtml(tafsir, surah, ayah, 'card');
  if (!tabbedHtml) return '';

  var themesHtml = '';
  if (Array.isArray(tafsir.themes) && tafsir.themes.length) {
    themesHtml = '<div class="tafsir-themes">' +
      tafsir.themes.map(function (th) { return '<span class="tafsir-theme">' + esc(th) + '</span>'; }).join('') +
      '</div>';
  }

  var hadithsHtml = _buildTafsirHadithsHtml(tafsir);

  var israiliyatHtml = '';
  if (tafsir.israiliyat_note && tafsir.israiliyat_note.present) {
    israiliyatHtml = '<div class="tafsir-israiliyat">' +
      '<b>Памятка об исраилят:</b> ' + _linkifyTafsirSafeHtml(esc(tafsir.israiliyat_note.text)) +
      '</div>';
  }

  return '<details class="tafsir-card tafsir-full">' +
    summaryHtml +
    '<div class="tafsir-body">' +
      tabbedHtml +
      themesHtml +
      hadithsHtml +
      israiliyatHtml +
      tafsirFootHtml(sourceLine, scholarId, surah, ayah) +
    '</div>' +
  '</details>';
}

/* ---------- ПОЛНОЭКРАННОЕ ОКНО ЧТЕНИЯ ТАФСИРА ---------- */
var _TAFSIR_READER_SCALES = [0.92, 1, 1.12, 1.26];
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
  if (activeKey === 'ar' && tafsir.arabic_original && tafsir.arabic_original.text) {
    bodyText = String(tafsir.arabic_original.text).trim();
    sourceLine = (tafsir.arabic_original.scholar || 'Аль-Мунтахаб') + ' · ' + (tafsir.arabic_original.book || 'المنتخب في تفسير القرآن الكريم');
  } else if (activeKey === 'ibn_kathir_ru' && tafsir.secondary_russian_ibn_kathir && tafsir.secondary_russian_ibn_kathir.text) {
    var ikRu = tafsir.secondary_russian_ibn_kathir;
    bodyText = String(ikRu.text).trim();
    sourceLine = (ikRu.scholar || 'Ибн Касир') + ' · ' + (ikRu.book || 'Тафсир аль-Куран аль-Азим (т. 1)') + (ikRu.translator ? (' · пер. ' + ikRu.translator) : '');
  } else if (activeKey === 'ibn_kathir_ar' && tafsir.secondary_arabic_ibn_kathir && tafsir.secondary_arabic_ibn_kathir.text) {
    var ikAr = tafsir.secondary_arabic_ibn_kathir;
    bodyText = String(ikAr.text).trim();
    sourceLine = (ikAr.scholar || 'Ибн Касир') + ' · ' + (ikAr.book || 'Тафсир аль-Куран аль-Азим');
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

function openTafsirReader(surah, ayah) {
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

  var scholarId = (tafsir.source && tafsir.source.scholar_id) ? tafsir.source.scholar_id : 'muntahab';
  var sourceLine = _buildTafsirSourceLine(tafsir);
  var tabbedHtml = _buildTafsirTabbedHtml(tafsir, sNum, aNum, 'modal');

  var themesHtml = (Array.isArray(tafsir.themes) && tafsir.themes.length)
    ? '<div class="tafsir-themes">' + tafsir.themes.map(function (th) { return '<span class="tafsir-theme">' + esc(th) + '</span>'; }).join('') + '</div>'
    : '';
  var hadithsHtml = _buildTafsirHadithsHtml(tafsir);
  var israiliyatHtml = (tafsir.israiliyat_note && tafsir.israiliyat_note.present)
    ? '<div class="tafsir-israiliyat"><b>Памятка об исраилят:</b> ' + _linkifyTafsirSafeHtml(esc(tafsir.israiliyat_note.text)) + '</div>'
    : '';

  var badgeHtml = (tafsir.status === 'text_verified' || tafsir.verification_label)
    ? '<div class="tr-badge-row"><span class="tafsir-badge verified">' + esc(tafsir.verification_label || 'Сверено с независимыми источниками') + '</span></div>'
    : '';

  var neighbors = _findTafsirNeighbors(sNum, aNum);
  _activeTafsirNav = neighbors;
  _bindTafsirReaderKeys();

  var prevBtn = neighbors.prev
    ? '<button type="button" class="btn secondary tr-nav-btn" onclick="openTafsirReader(' + neighbors.prev.surah + ',' + neighbors.prev.ayah + ')"><svg class="ico ico-sm"><use href="#i-arrow-left"/></svg>Аят ' + neighbors.prev.surah + ':' + neighbors.prev.ayah + '</button>'
    : '<span></span>';
  var nextBtn = neighbors.next
    ? '<button type="button" class="btn secondary tr-nav-btn" onclick="openTafsirReader(' + neighbors.next.surah + ',' + neighbors.next.ayah + ')">Аят ' + neighbors.next.surah + ':' + neighbors.next.ayah + '<svg class="ico ico-sm"><use href="#i-arrow-right"/></svg></button>'
    : '<span></span>';

  var kickerText = 'Тафсир · ' + sNum + ':' + aNum + (surahTotalAyahs > 0 ? (' · аят ' + aNum + ' из ' + surahTotalAyahs) : '');

  modal.className = 'modal tafsir-reader-modal';
  modal.style.setProperty('--tafsir-scale', String(_tafsirReaderScale));
  modal.innerHTML =
    '<div class="tr-head">' +
      '<div class="tr-head-title">' +
        '<div class="tr-kicker">' + esc(kickerText) + '</div>' +
        '<h2 class="tr-title">' + esc(surahTitle) + '</h2>' +
        badgeHtml +
      '</div>' +
      '<div class="tr-head-controls">' +
        '<div class="tr-scale-seg" role="group" aria-label="Размер шрифта тафсира">' +
          '<button type="button" class="tr-scale-btn" onclick="setTafsirReaderScale(-1,' + sNum + ',' + aNum + ')" aria-label="Уменьшить шрифт">A-</button>' +
          '<span class="tr-scale-val">' + Math.round(_tafsirReaderScale * 100) + '%</span>' +
          '<button type="button" class="tr-scale-btn" onclick="setTafsirReaderScale(1,' + sNum + ',' + aNum + ')" aria-label="Увеличить шрифт">A+</button>' +
        '</div>' +
        '<button type="button" class="sm-close" aria-label="Закрыть" onclick="closeModal()"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
      '</div>' +
    '</div>' +
    '<div class="tr-scroll">' +
      (ayahInfo ? (
        '<div class="tr-ayah-quote">' +
          '<div class="tr-ayah-ar ar-font" dir="rtl" lang="ar">' + esc(ayahInfo.ar) + '</div>' +
          (ayahInfo.trn ? '<div class="tr-ayah-trn">' + _linkifyTafsirSafeHtml(esc(ayahInfo.trn)) + '</div>' : '') +
        '</div>'
      ) : '') +
      tabbedHtml +
      themesHtml +
      hadithsHtml +
      israiliyatHtml +
      '<div class="tr-source-box">' +
        '<div class="tr-source-line">' + _linkifyTafsirSafeHtml(esc(sourceLine)) + '</div>' +
        '<div class="tr-source-actions">' +
          '<button type="button" class="btn secondary btn-inline tr-scholar-btn" onclick="openScholarInfo(\'' + escAttr(scholarId) + '\')"><svg class="ico ico-sm"><use href="#i-info"/></svg> Справка об издании</button>' +
          '<button type="button" class="btn secondary btn-inline tr-copy-btn" onclick="copyTafsirReader(' + sNum + ',' + aNum + ')"><svg class="ico ico-sm"><use href="#i-copy"/></svg> Скопировать тафсир</button>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="tr-nav-row">' +
      prevBtn +
      '<button type="button" class="btn secondary tr-close-btn" onclick="closeModal()">Закрыть</button>' +
      nextBtn +
    '</div>';

  bg.style.backgroundColor = '';
  bg.style.backdropFilter = '';
  bg.style.webkitBackdropFilter = '';
  bg.classList.add('active');

  var scrollEl = modal.querySelector('.tr-scroll');
  if (scrollEl) scrollEl.scrollTop = 0;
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
  return nextOpen;
}

window.toggleTafsirTab = toggleTafsirTab;
window.toggleTafsirDisclosure = toggleTafsirDisclosure;
window.openTafsirReader = openTafsirReader;
window.setTafsirReaderScale = setTafsirReaderScale;
window.copyTafsirReader = copyTafsirReader;
window._buildTafsirCopyText = _buildTafsirCopyText;
window.formatTafsirText = formatTafsirText;
window.formatArabicTafsirText = formatArabicTafsirText;
