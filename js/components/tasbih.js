"use strict";

/* ============================================================
   TASBIH.JS — Список тасбихов, счётчик, drag&drop, форма CRUD
   Проект «Икра» · v387 (Этап 3.5)
   D-06: dg-bar через scaleX, top-progress-bar через scaleX.
   ============================================================ */

let dragStartY = 0, dragStartX = 0;
let isMouseDrag = false, hasMoved = false;

var debouncedRenderTasbih = debounce(renderTasbih, 250);

function cardClick(event, id) {
  if (suppressNextClick) { suppressNextClick = false; return; }
  if (dragEl) return;
  openCounter(id);
}

function renderTasbih() {
  const today = state.history[todayKey()];
  const done = today ? today.total : 0;
  const goal = state.settings.dailyGoal;
  const pct = goal > 0 ? Math.min(100, (done/goal)*100) : 0;
  
  const goalSlot = document.getElementById('daily-goal-slot');
  if (goal > 0) {
    /* D-06: dg-bar via transform: scaleX */
    goalSlot.innerHTML = `<div class="daily-goal"><div class="dg-top"><div class="dg-label">Сегодня</div><div class="dg-num">${done} <span>/ ${goal}</span></div></div><div class="dg-bar"><div style="transform: scaleX(${(pct/100).toFixed(4)})"></div></div></div>`;
  } else {
    goalSlot.innerHTML = '';
  }

  const contSlot = document.getElementById('continue-slot');
  if (contSlot) {
    contSlot.innerHTML = '';
    const lr = state.settings.lastRead;
    let lrItem = null, lrLabel = '';
    if (lr && lr.type === 'quran') {
      const q = getQuranById(lr.id);
      if (q) { lrItem = q; lrLabel = 'Продолжить чтение'; }
    }
    if (lrItem) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'continue-card continue-card-btn';
      card.addEventListener('click', () => openRead(lrItem.id));

      const topRow = document.createElement('div');
      topRow.className = 'cc-top-row';

      const lbl = document.createElement('span');
      lbl.className = 'cc-label';
      lbl.textContent = lrLabel;
      topRow.appendChild(lbl);

      if (lrItem.name_ar) {
        const arName = document.createElement('span');
        arName.className = 'cc-ar ar-font';
        arName.setAttribute('dir', 'rtl');
        arName.setAttribute('lang', 'ar');
        arName.textContent = lrItem.name_ar;
        topRow.appendChild(arName);
      }

      const title = document.createElement('div');
      title.className = 'cc-title';
      title.textContent = lrItem.title;

      card.appendChild(topRow);
      card.appendChild(title);
      if (lrItem.subtitle) {
        const sub = document.createElement('div');
        sub.className = 'cc-sub';
        sub.textContent = typeof formatSurahSubtitle === 'function' ? formatSurahSubtitle(lrItem) : lrItem.subtitle;
        card.appendChild(sub);
      }
      contSlot.appendChild(card);
    }
    const adhkarBtn = document.createElement('button');
    adhkarBtn.type = 'button';
    adhkarBtn.className = 'btn secondary adhkar-quick-cta';
    adhkarBtn.setAttribute('data-click', '[["openGuidedAdhkarModal","morning"]]');
    adhkarBtn.textContent = 'Азкары (Утро · Вечер · Намаз)';
    contSlot.appendChild(adhkarBtn);
  }

  const q = (document.getElementById('search').value||'').toLowerCase().trim();
  const sort = document.getElementById('sort').value;
  let items = [...state.tasbihs];
  if (q) items = items.filter(t => (t.arabic||'').toLowerCase().includes(q) || (t.transcription||'').toLowerCase().includes(q) || (t.translation||'').toLowerCase().includes(q));
  if (sort === 'alpha') items.sort((a,b)=>(a.transcription||a.arabic||'').localeCompare(b.transcription||b.arabic||''));
  if (sort === 'freq') items.sort((a,b)=>usageCount(b.id)-usageCount(a.id));
  
  const container = document.getElementById('cards-container');
  container.innerHTML = '';
  
  if (!items.length) { 
    if (typeof renderEmptyStateHtml === 'function') {
      container.innerHTML = renderEmptyStateHtml({
        icon: '#i-misbaha',
        title: state.tasbihs.length ? 'Ничего не найдено' : 'Нет тасбихов',
        subtitle: state.tasbihs.length ? 'Попробуйте другой запрос в поиске.' : 'Нажмите «＋», чтобы создать свой тасбих.'
      });
    } else {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.innerHTML = state.tasbihs.length ? 'Ничего не найдено' : 'Нет тасбихов.<br>Нажмите «＋», чтобы создать свой.';
      container.appendChild(empty);
    }
    return; 
  }

  const R = 22, C = 2*Math.PI*R;
  const fragment = document.createDocumentFragment();

  items.forEach(t => {
    const _tg = Math.max(1, Number(t.target) || 0);
    const p = Math.min(1, Math.max(0, (Number(t.current) || 0) / _tg));
    const off = C*(1-p);
    const tc = todayCountFor(t.id);
    
    const card = document.createElement('div');
    card.className = 'tasbih-card';
    card.dataset.id = t.id;
    card.setAttribute('data-anchor', 'tasbih-card-' + t.id);
    card.tabIndex = 0;
    
    card.addEventListener('click', (e) => cardClick(e, t.id));
    card.addEventListener('pointerdown', cardPointerDown);
    card.addEventListener('pointermove', cardPointerMove);
    card.addEventListener('pointerup', cardPointerUp);
    card.addEventListener('pointercancel', cardPointerUp);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        cardClick(e, t.id);
      }
    });

    if (tc > 0) {
      const badge = document.createElement('div');
      badge.className = 'today-badge';
      badge.textContent = tc;
      card.appendChild(badge);
    }

    const body = document.createElement('div');
    body.className = 'body';

    const ar = document.createElement('div');
    ar.className = 'ar ar-font';
    ar.setAttribute('dir', 'rtl');
    ar.setAttribute('lang', 'ar');
    ar.textContent = t.arabic || '';
    
    const tr = document.createElement('div');
    tr.className = 'tr';
    tr.textContent = t.transcription || '';
    
    const trn = document.createElement('div');
    trn.className = 'trn';
    trn.textContent = t.translation || '';

    const pRow = document.createElement('div');
    pRow.className = 'p-row';
    const span1 = document.createElement('span');
    span1.textContent = `${t.current} / ${t.target}`;
    const span2 = document.createElement('span');
    span2.textContent = `Циклов: ${t.cycles}`;
    pRow.appendChild(span1);
    pRow.appendChild(span2);

    body.appendChild(ar);
    body.appendChild(tr);
    body.appendChild(trn);
    body.appendChild(pRow);
    card.appendChild(body);

    /* SVG mini-ring — stroke-dashoffset, D-06 не трогает */
    const ring = document.createElement('div');
    ring.className = 'mini-ring';
    ring.innerHTML = `<svg width="52" height="52"><circle class="ring-bg" cx="26" cy="26" r="${R}" fill="none" stroke-width="3.5"/><circle class="ring-fg" cx="26" cy="26" r="${R}" fill="none" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${off}"/></svg><div class="ring-num">${Math.round(p*100)}%</div>`;
    
    card.appendChild(ring);
    fragment.appendChild(card);
  });

  container.appendChild(fragment);
}

function cardPointerDown(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const card = e.currentTarget; 
  dragId = card.dataset.id; 
  dragStartY = e.clientY; 
  dragStartX = e.clientX;
  isMouseDrag = (e.pointerType === 'mouse');
  hasMoved = false;
  
  try { card.setPointerCapture(e.pointerId); } catch(_) {}

  if (isMouseDrag) {
    dragEl = card; 
  } else {
    dragHoldTimer = setTimeout(() => { 
      dragEl = card; 
      card.classList.add('dragging'); 
      if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') IqraPlatform.safeVibrate(15, { ignoreSetting: true });
    }, 450);
  }
}

function cardPointerMove(e) {
  if (!dragEl) {
    if (dragHoldTimer && (Math.abs(e.clientY - dragStartY) > 8 || Math.abs(e.clientX - dragStartX) > 8)) { 
      clearTimeout(dragHoldTimer); 
      dragHoldTimer = null; 
    }
    return;
  }
  
  if (isMouseDrag && !hasMoved) {
    if (Math.abs(e.clientX - dragStartX) > 5 || Math.abs(e.clientY - dragStartY) > 5) {
       hasMoved = true;
       dragEl.classList.add('dragging');
    } else {
       return;
    }
  } else if (!isMouseDrag) {
    hasMoved = true; 
  }

  e.preventDefault();
  const y = e.clientY; 
  const container = document.getElementById('cards-container');
  const cards = [...container.querySelectorAll('.tasbih-card:not(.dragging)')];
  let before = null;
  for (const c of cards) { 
    const r = c.getBoundingClientRect(); 
    if (y < r.top + r.height / 2) { before = c; break; } 
  }
  if (before) container.insertBefore(dragEl, before); else container.appendChild(dragEl);
}

function cardPointerUp(e) {
  if (dragHoldTimer) { clearTimeout(dragHoldTimer); dragHoldTimer = null; }
  
  if (dragEl) {
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch(_) {}
    
    if (hasMoved) {
      dragEl.classList.remove('dragging');
      const ids = [...document.querySelectorAll('#cards-container .tasbih-card')].map(c => c.dataset.id);
      state.tasbihs.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      save(); 
      setTimeout(() => renderTasbih(), 50);
      suppressNextClick = true;
    }
  }
  
  dragEl = null; 
  dragId = null;
  
  setTimeout(() => { suppressNextClick = false; }, 400);
}

function openCounter(id, showOpts) {
  activeId = id;
  const t = getById(id);
  if (!t) return;
  if (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeStorage) IqraPlatform.safeStorage.setItem('iqra_last_tasbih', id);
  else try { localStorage.setItem('iqra_last_tasbih', id); } catch(e) {}
  var safeTrackId = t.custom ? 'custom' : id;
  trackEvent('tasbih/' + safeTrackId, 'Тасбих: ' + safeTrackId);
  document.getElementById('c-ar').textContent = t.arabic;
  document.getElementById('c-tr').textContent = t.transcription;
  document.getElementById('c-trn').textContent = t.translation;
  const targetBtn = document.getElementById('c-target');
  if (targetBtn) {
    targetBtn.textContent = 'из ' + t.target;
    targetBtn.setAttribute('aria-label', 'Цель цикла: ' + t.target + '. Нажмите, чтобы изменить');
  }
  syncCounterVibrateBtn();
  const dalilEl = document.getElementById('c-dalil');
  if (dalilEl) {
    if (t.dalil) {
      var linkifyFn = function (h) {
        var out = h;
        if (typeof IqraTafsirRefs !== 'undefined' && typeof IqraTafsirRefs.linkifySafeHtml === 'function') {
          out = IqraTafsirRefs.linkifySafeHtml(out, { lang: 'ru' });
        }
        if (typeof IqraScholars !== 'undefined' && typeof IqraScholars.linkifyScholars === 'function') {
          out = IqraScholars.linkifyScholars(out);
        }
        return out;
      };
      if (typeof IqraDalil !== 'undefined' && typeof IqraDalil.renderDalilDisclosureHtml === 'function') {
        dalilEl.innerHTML = IqraDalil.renderDalilDisclosureHtml(t.dalil, { linkify: linkifyFn, open: false });
      } else {
        dalilEl.innerHTML = '<details class="dalil-disclosure"><summary class="dalil-summary"><span class="dalil-summary-main"><svg class="ico ico-sm dalil-ico" aria-hidden="true"><use href="#i-lightbulb"/></svg><span class="dalil-title">Далиль (довод из Сунны)</span></span><span class="dalil-summary-meta"><span class="dalil-arrow" aria-hidden="true"></span></span></summary><div class="dalil-body"><div class="dalil-hadith-card"><div class="dalil-hadith-text">' + linkifyFn(escNl(t.dalil)) + '</div></div></div></details>';
      }
    } else {
      dalilEl.innerHTML = '';
    }
  }
  const ecoEl = document.getElementById('counter-ecosystem');
  if (ecoEl) {
    ecoEl.innerHTML = (typeof renderEcosystemSection === 'function')
      ? renderEcosystemSection('tasbih:' + id, { compact: true, title: 'Связи в Умной книге' })
      : '';
  }
  updateCounterUI();
  showScreen('screen-counter', showOpts);
  if (state.settings.wakeLock) requestWakeLock();
}

function syncCounterVibrateBtn() {
  var btn = document.getElementById('c-vibrate-btn');
  var lbl = document.getElementById('c-vibrate-label');
  var on = !(state && state.settings && state.settings.vibrate === false);
  if (btn) {
    btn.classList.toggle('is-off', !on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? 'Виброотклик включён' : 'Виброотклик выключен');
  }
  if (lbl) lbl.textContent = on ? 'Вибро вкл' : 'Вибро выкл';
}

function _tasbihVibrate(pat) {
  if (!state || !state.settings || state.settings.vibrate === false) return false;
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
    return IqraPlatform.safeVibrate(pat);
  }
  return false;
}

if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.setVisualPulseHandler === 'function') {
  IqraPlatform.setVisualPulseHandler(function () {
    if (typeof document === 'undefined') return;
    var numEl = document.getElementById('c-num');
    if (numEl && numEl.offsetParent !== null) {
      numEl.classList.remove('pulse');
      void numEl.offsetWidth;
      numEl.classList.add('pulse');
    }
  });
}

function toggleCounterVibrate() {
  if (!state || !state.settings) return;
  state.settings.vibrate = !(state.settings.vibrate !== false);
  var optVib = document.getElementById('opt-vibrate');
  if (optVib) optVib.checked = !!state.settings.vibrate;
  if (typeof saveNow === 'function') saveNow(); else save();
  syncCounterVibrateBtn();
  var status = (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.getHapticsStatus === 'function')
    ? IqraPlatform.getHapticsStatus()
    : { supported: false, iosWebLimitation: false };
  if (state.settings.vibrate) {
    _tasbihVibrate(20);
  }
  if (typeof showMarkToast === 'function') {
    if (state.settings.vibrate && !status.supported) {
      showMarkToast(status.iosWebLimitation
        ? 'На iOS Safari/PWA вибрация ограничена системой — активен визуальный отклик'
        : 'Вибрация недоступна (на iOS Safari/PWA ограничена системой) — активен визуальный отклик', 3400);
    } else {
      showMarkToast(state.settings.vibrate ? 'Виброотклик включён' : 'Виброотклик выключен');
    }
  }
}

function applyCounterTarget(val) {
  var t = activeId ? getById(activeId) : null;
  if (!t) return;
  var maxTarget = (typeof LIMITS !== 'undefined' && LIMITS.targetMax) ? LIMITS.targetMax : 99999;
  var nextTarget = Math.max(1, Math.min(maxTarget, parseInt(val, 10) || 33));
  t.target = nextTarget;
  if (t.current >= t.target) t.current = 0;
  save();
  var targetBtn = document.getElementById('c-target');
  if (targetBtn) {
    targetBtn.textContent = 'из ' + t.target;
    targetBtn.setAttribute('aria-label', 'Цель цикла: ' + t.target + '. Нажмите, чтобы изменить');
  }
  updateCounterUI();
  if (typeof closeModal === 'function') closeModal();
  if (typeof showMarkToast === 'function') showMarkToast('Цель цикла: ' + t.target);
}

function applyCustomCounterTarget() {
  var inp = document.getElementById('c-custom-target');
  if (inp) applyCounterTarget(inp.value);
}

function openCounterTargetSheet() {
  if (typeof showModal !== 'function' || !activeId) return;
  var t = getById(activeId);
  if (!t) return;
  var presets = [33, 99, 100, 1000];
  var maxTarget = (typeof LIMITS !== 'undefined' && LIMITS.targetMax) ? LIMITS.targetMax : 99999;
  var presetsHtml = presets.map(function (n) {
    var activeCls = (Number(t.target) === n) ? ' active' : '';
    return '<button type="button" class="counter-preset-btn' + activeCls + '" data-click=\'[["applyCounterTarget",' + n + ']]\'>' + n + '</button>';
  }).join('');
  showModal(
    '<div class="modal-head">' +
      '<div>' +
        '<div class="modal-kicker">Тасбих · Настройка цикла</div>' +
        '<div class="modal-title">Цель цикла счётчика</div>' +
      '</div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="modal-body-pad">' +
      '<div class="counter-target-presets" role="group" aria-label="Готовые значения цели">' + presetsHtml + '</div>' +
      '<label for="c-custom-target" class="modal-sub" style="display:block;margin-bottom:8px;">Или введите своё число (до ' + maxTarget + '):</label>' +
      '<div class="counter-custom-row">' +
        '<input id="c-custom-target" type="number" min="1" max="' + maxTarget + '" inputmode="numeric" value="' + escAttr(t.target) + '" onkeydown="if(event.key===\'Enter\'){event.preventDefault();applyCounterTarget(this.value);}">' +
        '<button type="button" class="btn" data-click=\'[["applyCustomCounterTarget"]]\'>Сохранить</button>' +
      '</div>' +
    '</div>',
    { variant: 'sheet' }
  );
}

function updateCounterUI() {
  const t=getById(activeId); if (!t) return;
  const numEl=document.getElementById('c-num');
  numEl.textContent=t.current;
  const done=t.current>=t.target;
  numEl.classList.toggle('done', done);
  document.getElementById('c-cycles').textContent='Циклов: '+t.cycles;
  const R=44, C=2*Math.PI*R;
  const _tg=Math.max(1, Number(t.target)||0);
  const p=Math.min(1, Math.max(0, (Number(t.current)||0)/_tg));
  /* SVG ring — stroke-dashoffset (не layout, D-06 разрешает) */
  document.getElementById('c-ring').setAttribute('stroke-dashoffset', C*(1-p));
  /* D-06: top-progress-bar via transform: scaleX */
  var tp = document.getElementById('top-progress-bar');
  if (tp) tp.style.transform = 'scaleX(' + p + ')';
}

function tap(e) {
  const t=getById(activeId); if (!t) return;
  let completed = false;
  if (t.current >= t.target) {
    t.cycles += 1;
    t.current = 1;
  } else {
    t.current += 1;
    if (t.current >= t.target) completed = true;
  }
  const _k = todayKey();
  const prevTotal = (state.history[_k] && state.history[_k].total) || 0;
  const nextTotalEst = prevTotal + 1;
  const goal = state.settings.dailyGoal || 0;
  const hitDailyGoal = !!(state.settings.goalNotify && goal > 0 && prevTotal < goal && nextTotalEst >= goal);
  // Call Vibration API synchronously inside the active user gesture before layout/localStorage writes
  if (hitDailyGoal) {
    _tasbihVibrate([45,65,45]);
  } else if (completed) {
    _tasbihVibrate([35,50,35]);
  } else {
    _tasbihVibrate(20);
  }
  const area=document.getElementById('counter-area');
  if (area) {
    const rect=area.getBoundingClientRect();
    const rx = (e && typeof e.clientX === 'number') ? (e.clientX - rect.left) : (rect.width / 2);
    const ry = (e && typeof e.clientY === 'number') ? (e.clientY - rect.top) : (rect.height / 2);
    const r=document.createElement('div'); r.className='ripple'; r.style.left=rx+'px'; r.style.top=ry+'px'; area.appendChild(r); setTimeout(()=>r.remove(),600);
  }
  addToHistory(t.id, 1); updateCounterUI(); save();
  const newTotal = (state.history[_k] && state.history[_k].total) || nextTotalEst;
  if (hitDailyGoal) {
    showMarkToast('Дневная цель достигнута — ' + newTotal);
  }
  const numEl=document.getElementById('c-num');
  if (numEl) { numEl.classList.remove('pulse'); void numEl.offsetWidth; numEl.classList.add('pulse'); }
  if (completed) { trackEvent('complete/' + t.id, 'Цель достигнута: ' + t.id); if (state.settings.autoNext) setTimeout(showNextToast, 800); }
}
function showNextToast() { const idx=state.tasbihs.findIndex(x=>x.id===activeId); const next=state.tasbihs[idx+1]; if (!next) return; const toast=document.getElementById('next-toast'); document.getElementById('nt-name').textContent=next.transcription||next.translation||'—'; document.getElementById('nt-ar').textContent=next.arabic||''; toast.classList.add('show'); clearTimeout(nextToastTimer); nextToastTimer=setTimeout(()=>toast.classList.remove('show'),5000); }
function goNext() { const idx=state.tasbihs.findIndex(x=>x.id===activeId); const next=state.tasbihs[idx+1]; document.getElementById('next-toast').classList.remove('show'); if (next) openCounter(next.id); }
function shareCurrent(e) { if (e) e.stopPropagation(); if (activeId) shareItem('tasbih', activeId); }
function copyCurrent(e) { if (e) e.stopPropagation(); if (activeId && typeof copyLibraryItem === 'function') copyLibraryItem('tasbih', activeId); }

async function resetCurrent(e) {   
  if (e) e.stopPropagation();   
  if (!activeId) return;
  if (!await confirmAsync('Сбросить счёт?', 'Текущий прогресс этого тасбиха обнулится.', 'Сбросить', 'Оставить')) return;   
  const t = getById(activeId); 
  if (t) {
    t.current = 0; save(); updateCounterUI(); 
  }
}

function editCurrent(e) { if (e) e.stopPropagation(); if (activeId) openForm(activeId); }

function renderPresets() { document.getElementById('presets').innerHTML = PRESETS.map((p,i)=>`<button type="button" class="preset-chip" data-click='[["applyPreset",${i}]]'>${esc((p.tr||'').slice(0,30))}</button>`).join(''); }
function applyPreset(i) { const p=PRESETS[i]; document.getElementById('f-ar').value=p.ar; document.getElementById('f-tr').value=p.tr; document.getElementById('f-trn').value=p.trn; document.getElementById('f-target').value=p.target; updatePreview(); }
function updatePreview() { document.getElementById('pv-ar').textContent=document.getElementById('f-ar').value; document.getElementById('pv-tr').textContent=document.getElementById('f-tr').value; document.getElementById('pv-trn').textContent=document.getElementById('f-trn').value; state.draft={ar:document.getElementById('f-ar').value.slice(0,LIMITS.textLen),tr:document.getElementById('f-tr').value.slice(0,LIMITS.textLen),trn:document.getElementById('f-trn').value.slice(0,LIMITS.textLen),target:document.getElementById('f-target').value}; save(); }
function openForm(id) { editingId=id||null; const t=id?getById(id):null; document.getElementById('form-title').textContent=id?'Редактировать':'Новый Тасбих'; let ar='',tr='',trn='',target=33; if (t) { ar=t.arabic; tr=t.transcription; trn=t.translation; target=t.target; } else if (state.draft) { ar=state.draft.ar||''; tr=state.draft.tr||''; trn=state.draft.trn||''; target=state.draft.target||33; } document.getElementById('f-ar').value=ar; document.getElementById('f-tr').value=tr; document.getElementById('f-trn').value=trn; document.getElementById('f-target').value=target; document.querySelectorAll('.target-preset-chip').forEach(function (b) { b.classList.toggle('active', parseInt(b.dataset.targetPreset, 10) === parseInt(target, 10)); }); document.getElementById('btn-delete').style.display=id?'block':'none'; updatePreview(); showScreen('screen-form'); }
function cancelForm() { if (activeId) showScreen('screen-counter'); else { renderTasbih(); showScreen('screen-tasbih'); } }
function stepTarget(d){ const el=document.getElementById('f-target'); el.value=Math.max(1,(parseInt(el.value)||1)+d); updatePreview(); }
function setTargetPreset(n) {
  const el = document.getElementById('f-target');
  const val = Math.max(1, parseInt(n, 10) || 33);
  if (el) { el.value = val; updatePreview(); }
  document.querySelectorAll('.target-preset-chip').forEach(function (b) {
    b.classList.toggle('active', parseInt(b.dataset.targetPreset, 10) === val);
  });
}
function saveForm() { const arabic=document.getElementById('f-ar').value.trim().slice(0,LIMITS.textLen); const transcription=document.getElementById('f-tr').value.trim().slice(0,LIMITS.textLen); const translation=document.getElementById('f-trn').value.trim().slice(0,LIMITS.textLen); const target=Math.max(1,Math.min(LIMITS.targetMax,parseInt(document.getElementById('f-target').value)||33)); if (!arabic && !transcription && !translation) { showMarkToast('Заполните хотя бы одно поле', 3200); return; } if (editingId) { const t=getById(editingId); t.arabic=arabic; t.transcription=transcription; t.translation=translation; t.target=target; if (t.current>target) { t.current=0; t.cycles=0; } } else {
    if (state.tasbihs.length >= LIMITS.tasbihs) { showMarkToast('Максимум ' + LIMITS.tasbihs + ' тасбихов. Удалите старые.', 3200); return; }
    state.tasbihs.push({id:'u'+Date.now(),arabic,transcription,translation,target,current:0,cycles:0,custom:true}); } state.draft=null; save(); if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') IqraPlatform.safeVibrate(15); showMarkToast('Сохранено'); if (activeId) openCounter(activeId); else { renderTasbih(); showScreen('screen-tasbih'); } }
async function deleteCurrent() {   if (!editingId) return;   if (!await confirmAsync('Удалить тасбих?', 'Запись и текущий счёт этого зикра будут удалены.', 'Удалить', 'Оставить')) return;   state.tasbihs = state.tasbihs.filter(t => t.id !== editingId);   save(); activeId = null; editingId = null; renderTasbih(); showScreen('screen-tasbih'); }

(function _bindTasbihSpaceShortcut() {
  if (typeof document === 'undefined' || !document.addEventListener) return;
  document.addEventListener('keydown', function (e) {
    if (e.code !== 'Space' && e.key !== ' ') return;
    var scr = document.getElementById('screen-counter');
    if (!scr || !scr.classList.contains('active')) return;
    var modalBg = document.getElementById('modal-bg');
    var searchOv = document.getElementById('search-overlay');
    if ((modalBg && modalBg.classList.contains('active')) || (searchOv && searchOv.classList.contains('active'))) return;
    var target = e.target;
    if (target) {
      var tag = target.tagName;
      if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'SUMMARY' || tag === 'DETAILS') return;
      if (target.closest && target.closest('button, a, summary, details, [data-click="@stop"]')) return;
    }
    var area = document.getElementById('counter-area');
    if (!area || !activeId) return;
    e.preventDefault();
    var rect = area.getBoundingClientRect();
    tap({ clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 });
  });
})();

window.copyCurrent = copyCurrent;
window.setTargetPreset = setTargetPreset;
window.openCounterTargetSheet = openCounterTargetSheet;
window.applyCounterTarget = applyCounterTarget;
window.toggleCounterVibrate = toggleCounterVibrate;
window.syncCounterVibrateBtn = syncCounterVibrateBtn;
