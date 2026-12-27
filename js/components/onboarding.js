"use strict";

/* ============================================================
   ONBOARDING.JS — Экран знакомства (4 слайда: приветствие, офлайн,
                    тема, размер арабского текста)
   Проект «Икра» · v387 (Этап 3.5)
   obStep / OB_TOTAL объявлены в app.js.
   D-08: иконки — #i-book, #i-star, #i-moon, logo.svg — все
   геометрические. Одушевлённых существ нет.
   ============================================================ */

function startOnboarding() {
  obStep = 0;
  const ob = document.getElementById('onboarding');
  if (!ob) return;
  ob.classList.add('active');
  if (typeof trackScreenView === 'function') trackScreenView('onboarding');
  renderOnboarding();
  const curTheme = (state && state.settings && state.settings.theme) ? state.settings.theme : 'auto';
  const curArFont = (state && state.settings && state.settings.arFont) ? state.settings.arFont : 'uthmanic';
  const curArSize = (state && state.settings && state.settings.arSize) ? state.settings.arSize : 1;
  ob.querySelectorAll('[data-ob-theme]').forEach(function (b) {
    b.classList.toggle('active', b.dataset.obTheme === curTheme);
  });
  ob.querySelectorAll('[data-ob-font]').forEach(function (b) {
    b.classList.toggle('active', b.dataset.obFont === curArFont);
  });
  ob.querySelectorAll('[data-ob-size]').forEach(function (b) {
    b.classList.toggle('active', parseFloat(b.dataset.obSize) === parseFloat(curArSize));
  });
}
function renderOnboarding() {
  document.querySelectorAll('#onboarding .ob-slide').forEach(function(s) {
    s.classList.toggle('active', parseInt(s.dataset.slide) === obStep);
  });
  document.querySelectorAll('#onboarding .ob-dot').forEach(function(d, i) {
    d.classList.toggle('active', i === obStep);
  });
  const prev = document.getElementById('ob-prev');
  const next = document.getElementById('ob-next');
  if (prev) prev.style.display = obStep === 0 ? 'none' : 'flex';
  if (next) next.innerHTML = obStep === OB_TOTAL - 1 ? 'Начать<svg class="ico ico-sm"><use href="#i-check"/></svg>' : 'Далее<svg class="ico ico-sm"><use href="#i-arrow-right"/></svg>';
}
function nextOnboarding() {
  if (obStep < OB_TOTAL - 1) { obStep++; renderOnboarding(); }
  else finishOnboarding();
}
function prevOnboarding() {
  if (obStep > 0) { obStep--; renderOnboarding(); }
}
function setOnboardingTheme(t) {
  setTheme(t);
  document.querySelectorAll('#onboarding [data-ob-theme]').forEach(function(b) {
    b.classList.toggle('active', b.dataset.obTheme === t);
  });
}
function setOnboardingFont(f) {
  var next = (typeof setArFont === 'function') ? setArFont(f) : f;
  document.querySelectorAll('#onboarding [data-ob-font]').forEach(function(b) {
    b.classList.toggle('active', b.dataset.obFont === next);
  });
}
function setOnboardingSize(s) {
  setArSize(s);
  document.querySelectorAll('#onboarding [data-ob-size]').forEach(function(b) {
    b.classList.toggle('active', parseFloat(b.dataset.obSize) === parseFloat(s));
  });
}
function finishOnboarding() {
  const ob = document.getElementById('onboarding');
  if (ob) ob.classList.remove('active');
  if (typeof window !== 'undefined') window.__iqraJustFinishedOnboarding = true;
  if (!state) return;
  if (!state.migrations) state.migrations = {};
  state.migrations.onboarded = true;
  if (state.settings) {
    state.settings.seenWhatsNewVersion = (typeof IqraHelp !== 'undefined' && IqraHelp.WHATS_NEW_VERSION)
      ? IqraHelp.WHATS_NEW_VERSION
      : '__onboarded_current__';
  }
  saveNow();
  if (typeof renderScreenGuideSlot === 'function') renderScreenGuideSlot('dashboard');
  if (typeof renderDashboard === 'function') renderDashboard();
  if (typeof triggerDashboardGoldenWave === 'function') triggerDashboardGoldenWave('boot');
}
