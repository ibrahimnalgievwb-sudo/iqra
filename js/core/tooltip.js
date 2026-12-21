"use strict";

/* ============================================================
   TOOLTIP.JS — Доступные подсказки для иконочных кнопок (hover / long-press / focus-visible)
   Вынесено из js/app.js для модульности (v512).
   ============================================================ */
(function _bindIconButtonTooltips() {
  if (typeof document === 'undefined' || !document.addEventListener || document._iqraTooltipBound) return;
  document._iqraTooltipBound = true;
  var _tipEl = null;
  var _tipTimer = null;

  function _ensureTip() {
    if (_tipEl) return _tipEl;
    _tipEl = document.createElement('div');
    _tipEl.id = 'iqra-tooltip';
    _tipEl.className = 'iqra-tooltip';
    _tipEl.setAttribute('role', 'tooltip');
    _tipEl.setAttribute('aria-hidden', 'true');
    if (document.body) document.body.appendChild(_tipEl);
    return _tipEl;
  }

  function _hideTip() {
    if (_tipTimer) { clearTimeout(_tipTimer); _tipTimer = null; }
    if (_tipEl) {
      _tipEl.classList.remove('show');
      _tipEl.setAttribute('aria-hidden', 'true');
    }
  }

  function _showTipFor(btn) {
    if (!btn || typeof btn.getAttribute !== 'function' || typeof btn.getBoundingClientRect !== 'function') return;
    var label = btn.getAttribute('aria-label') || btn.getAttribute('title');
    if (!label) return;
    var tip = _ensureTip();
    if (!tip || !document.body) return;
    tip.textContent = label;
    tip.setAttribute('aria-hidden', 'false');
    tip.classList.add('show');
    var rect = btn.getBoundingClientRect();
    var vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    var tipW = tip.offsetWidth || 140;
    var left = Math.max(8, Math.min(vw - tipW - 8, rect.left + rect.width / 2 - tipW / 2));
    var top = (rect.bottom + 8 + 36 > (typeof window !== 'undefined' ? window.innerHeight : 844))
      ? Math.max(8, rect.top - 36)
      : (rect.bottom + 8);
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  function _findIconBtn(t) {
    if (!t || typeof t.closest !== 'function') return null;
    return t.closest('.icon-btn[aria-label], .qsp-close[aria-label], .modal-x[aria-label]');
  }

  window.__iqraHideTooltip = _hideTip;

  var _lastTouchTs = 0;
  document.addEventListener('pointerdown', function (e) {
    if (e && e.pointerType === 'touch') _lastTouchTs = Date.now();
    _hideTip();
  }, { passive: true, capture: true });
  document.addEventListener('click', _hideTip, { passive: true, capture: true });
  document.addEventListener('mouseover', function (e) {
    if (Date.now() - _lastTouchTs < 700) return;
    if (typeof window !== 'undefined' && window.matchMedia && !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    var btn = _findIconBtn(e.target);
    if (!btn) return;
    _hideTip();
    _tipTimer = setTimeout(function () { _showTipFor(btn); }, 350);
  });
  document.addEventListener('mouseout', function (e) {
    if (_findIconBtn(e.target)) _hideTip();
  });
  document.addEventListener('focusin', function (e) {
    if (Date.now() - _lastTouchTs < 700) return;
    var btn = _findIconBtn(e.target);
    if (btn && btn.matches && btn.matches(':focus-visible')) _showTipFor(btn);
  });
  document.addEventListener('focusout', _hideTip);
  document.addEventListener('touchstart', function () {
    _lastTouchTs = Date.now();
    _hideTip();
  }, { passive: true, capture: true });
  document.addEventListener('touchmove', _hideTip, { passive: true });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') _hideTip();
  });
  document.addEventListener('scroll', _hideTip, true);
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('blur', _hideTip);
    window.addEventListener('pagehide', _hideTip);
    window.addEventListener('hashchange', _hideTip);
  }
  document.addEventListener('visibilitychange', _hideTip);
})();
