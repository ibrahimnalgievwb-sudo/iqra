"use strict";

/* ============================================================
   NAV-STACK.JS — Единый стек навигации по вкладкам и снимки состояния
   ТЗ-5 · Правила R1–R12, группы переходов T-01…T-14
   ============================================================ */

(function (global) {
  var STORAGE_KEY = 'iqra_nav_stacks_v1';
  var MAX_PER_TAB = 30;
  var TTL_MS = 24 * 60 * 60 * 1000;
  var KNOWN_TABS = ['dashboard', 'quran', 'path', 'library', 'tasbih'];

  var _activeTab = 'dashboard';
  var _stacks = {
    dashboard: [],
    quran: [],
    path: [],
    library: [],
    tasbih: []
  };
  var _dismissedBannerSeq = 0;
  var _idSeq = 1;

  try {
    if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
      history.scrollRestoration = 'manual';
    }
  } catch (e) {}

  function _now() { return Date.now(); }

  function _normalizeTab(tab) {
    return KNOWN_TABS.indexOf(tab) !== -1 ? tab : _activeTab || 'dashboard';
  }

  function _pruneExpired(arr) {
    if (!Array.isArray(arr)) return [];
    var cutoff = _now() - TTL_MS;
    var out = arr.filter(function (entry) {
      return entry && typeof entry === 'object' && (!entry.ts || entry.ts >= cutoff);
    });
    if (out.length > MAX_PER_TAB) {
      out = out.slice(out.length - MAX_PER_TAB);
    }
    return out;
  }

  function _persist() {
    var payload = {
      activeTab: _activeTab,
      stacks: _stacks,
      ts: _now()
    };
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      }
    } catch (e) {}
    try {
      if (typeof global.IqraIdbMirror !== 'undefined' && typeof global.IqraIdbMirror.saveNavStacks === 'function') {
        global.IqraIdbMirror.saveNavStacks(payload);
      }
    } catch (e) {}
  }

  function _hydrateFromSession() {
    try {
      if (typeof sessionStorage === 'undefined') return;
      var raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      if (parsed.activeTab && KNOWN_TABS.indexOf(parsed.activeTab) !== -1) {
        _activeTab = parsed.activeTab;
      }
      if (parsed.stacks && typeof parsed.stacks === 'object') {
        for (var i = 0; i < KNOWN_TABS.length; i++) {
          var t = KNOWN_TABS[i];
          _stacks[t] = _pruneExpired(parsed.stacks[t]);
        }
      }
    } catch (e) {}
  }

  function captureDomSnapshot(overrides) {
    var o = overrides || {};
    var scrollTop = 0;
    var scrollContainerId = o.scrollContainerId || '';
    var containerEl = null;

    if (typeof document !== 'undefined') {
      if (scrollContainerId) {
        containerEl = document.getElementById(scrollContainerId);
      } else {
        var modalBg = document.getElementById('modal-bg');
        var readMode = document.getElementById('read-mode');
        if (modalBg && modalBg.classList && modalBg.classList.contains('active')) {
          containerEl = document.getElementById('modal-content');
          scrollContainerId = 'modal-content';
        } else if (readMode && readMode.classList && readMode.classList.contains('active')) {
          containerEl = document.getElementById('read-body');
          scrollContainerId = 'read-body';
        }
      }
      if (containerEl && typeof containerEl.scrollTop === 'number') {
        scrollTop = containerEl.scrollTop;
      } else if (typeof window !== 'undefined' && typeof window.scrollY === 'number') {
        scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      }
    }

    // Capture top visible [data-anchor] & pixel offset for exact restoration (R2)
    var anchorId = o.anchorId || '';
    var anchorOffsetPx = typeof o.anchorOffsetPx === 'number' ? o.anchorOffsetPx : 0;
    if (!anchorId && typeof document !== 'undefined') {
      var scope = containerEl || document;
      var anchors = typeof scope.querySelectorAll === 'function' ? scope.querySelectorAll('[data-anchor]') : [];
      var bestEl = null;
      var bestDist = Infinity;
      var containerTop = containerEl && typeof containerEl.getBoundingClientRect === 'function'
        ? containerEl.getBoundingClientRect().top
        : 0;
      for (var i = 0; i < anchors.length; i++) {
        var el = anchors[i];
        if (typeof el.getBoundingClientRect !== 'function') continue;
        var rect = el.getBoundingClientRect();
        var relTop = rect.top - containerTop;
        if (rect.height === 0 && rect.width === 0) continue;
        if (relTop >= -24 && relTop < bestDist) {
          bestDist = relTop;
          bestEl = el;
        }
      }
      if (bestEl) {
        anchorId = bestEl.getAttribute('data-anchor') || '';
        anchorOffsetPx = Math.round(bestDist);
      }
    }

    // Open collapsible <details[data-anchor]> or [data-tafsir-ayah]
    var openDetails = Array.isArray(o.openDetails) ? o.openDetails.slice() : [];
    if (!openDetails.length && typeof document !== 'undefined') {
      var dets = document.querySelectorAll('details[open]');
      for (var d = 0; d < dets.length; d++) {
        var key = dets[d].getAttribute('data-anchor') || dets[d].id || '';
        if (key) openDetails.push(key);
      }
    }

    // Active RU/AR tafsir tab in modal or inline panel
    var tafsirTab = o.tafsirTab || '';
    if (!tafsirTab && typeof document !== 'undefined') {
      var activeTabBtn = document.querySelector('.tafsir-tab.is-active[data-tab-target]');
      if (activeTabBtn) tafsirTab = activeTabBtn.getAttribute('data-tab-target') || '';
    }

    var focusSelector = o.focusSelector || '';
    if (!focusSelector && typeof document !== 'undefined' && document.activeElement) {
      var ae = document.activeElement;
      if (ae.id) focusSelector = '#' + ae.id;
      else if (typeof ae.getAttribute === 'function' && ae.getAttribute('data-anchor')) {
        focusSelector = '[data-anchor="' + ae.getAttribute('data-anchor') + '"]';
      }
    }

    return {
      id: ++_idSeq,
      ts: _now(),
      tab: _normalizeTab(o.tab || _activeTab),
      route: o.route || '',
      screenId: o.screenId || '',
      mode: o.mode || '',
      tafsirTab: tafsirTab || 'ru',
      surah: o.surah || 0,
      ayah: o.ayah || 0,
      quranId: o.quranId || '',
      ayahIdx: typeof o.ayahIdx === 'number' ? o.ayahIdx : -1,
      pathTopicId: o.pathTopicId || '',
      scholarId: o.scholarId || '',
      itemType: o.itemType || '',
      itemId: o.itemId || '',
      scrollContainerId: scrollContainerId,
      scrollTop: scrollTop,
      anchorId: anchorId,
      anchorOffsetPx: anchorOffsetPx,
      openDetails: openDetails,
      focusSelector: focusSelector,
      sourceLabel: o.sourceLabel || 'Назад',
      isModalOrigin: !!o.isModalOrigin,
      extra: o.extra || null
    };
  }

  function pushSnapshot(snapshotOrOverrides, opts) {
    var snap = (snapshotOrOverrides && snapshotOrOverrides.ts && snapshotOrOverrides.id)
      ? snapshotOrOverrides
      : captureDomSnapshot(snapshotOrOverrides);
    var tab = _normalizeTab(snap.tab);
    var stack = _stacks[tab] || (_stacks[tab] = []);
    stack.push(snap);
    _stacks[tab] = _pruneExpired(stack);
    _dismissedBannerSeq = 0;
    _persist();
    if (!(opts && opts.skipHistory)) {
      try {
        if (typeof history !== 'undefined' && typeof history.pushState === 'function') {
          var nextState = {
            iqraNav: true,
            tab: tab,
            snapId: snap.id,
            route: snap.route || ''
          };
          history.pushState(nextState, '', typeof location !== 'undefined' ? location.href : undefined);
        }
      } catch (e) {}
    }
    return snap;
  }

  function peekSnapshot(tab) {
    var t = _normalizeTab(tab || _activeTab);
    _stacks[t] = _pruneExpired(_stacks[t]);
    var st = _stacks[t];
    return st.length ? st[st.length - 1] : null;
  }

  function popSnapshot(tab) {
    var t = _normalizeTab(tab || _activeTab);
    _stacks[t] = _pruneExpired(_stacks[t]);
    var st = _stacks[t];
    if (!st.length) return null;
    var item = st.pop();
    _dismissedBannerSeq = 0;
    _persist();
    return item;
  }

  function clearTab(tab) {
    var t = _normalizeTab(tab || _activeTab);
    _stacks[t] = [];
    _dismissedBannerSeq = 0;
    _persist();
  }

  function setActiveTab(tab) {
    var t = KNOWN_TABS.indexOf(tab) !== -1 ? tab : null;
    if (!t) return _activeTab;
    _activeTab = t;
    _persist();
    return _activeTab;
  }

  function getActiveTab() {
    return _activeTab;
  }

  function getStack(tab) {
    var t = _normalizeTab(tab || _activeTab);
    _stacks[t] = _pruneExpired(_stacks[t]);
    return _stacks[t].slice();
  }

  function peekReturnBanner(tab) {
    var top = peekSnapshot(tab);
    if (!top) return null;
    if (_dismissedBannerSeq && top.id === _dismissedBannerSeq) return null;
    return top;
  }

  function dismissReturnBanner(tab) {
    var top = peekSnapshot(tab);
    if (top) _dismissedBannerSeq = top.id;
  }

  function restoreDomPosition(snap) {
    if (!snap || typeof document === 'undefined') return;
    var apply = function () {
      // 1. Re-open details blocks
      if (Array.isArray(snap.openDetails)) {
        for (var i = 0; i < snap.openDetails.length; i++) {
          var key = snap.openDetails[i];
          var det = document.getElementById(key) || document.querySelector('details[data-anchor="' + key + '"]');
          if (det) det.open = true;
        }
      }

      // 2. Restore Tafsir RU/AR active tab
      if (snap.tafsirTab) {
        var tabBtns = document.querySelectorAll('.tafsir-tab[data-tab-target="' + snap.tafsirTab + '"]');
        for (var t = 0; t < tabBtns.length; t++) {
          if (typeof global.toggleTafsirTab === 'function') {
            global.toggleTafsirTab(tabBtns[t]);
          }
        }
      }

      // 3. Scroll restoration: prefer anchor + offset, fallback to raw scrollTop
      var containerEl = snap.scrollContainerId ? document.getElementById(snap.scrollContainerId) : null;
      var anchorEl = snap.anchorId ? document.querySelector('[data-anchor="' + snap.anchorId + '"]') : null;
      if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
        if (containerEl && typeof containerEl.getBoundingClientRect === 'function') {
          var cTop = containerEl.getBoundingClientRect().top;
          var aTop = anchorEl.getBoundingClientRect().top;
          containerEl.scrollTop += (aTop - cTop) - (snap.anchorOffsetPx || 0);
        } else if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
          var targetY = (window.scrollY || 0) + anchorEl.getBoundingClientRect().top - (snap.anchorOffsetPx || 0);
          window.scrollTo({ top: Math.max(0, targetY), behavior: 'auto' });
        }
      } else if (typeof snap.scrollTop === 'number') {
        if (containerEl) {
          containerEl.scrollTop = snap.scrollTop;
        } else if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
          window.scrollTo({ top: Math.max(0, snap.scrollTop), behavior: 'auto' });
        }
      }

      // 4. Focus restoration
      if (snap.focusSelector) {
        try {
          var fEl = document.querySelector(snap.focusSelector);
          if (fEl && typeof fEl.focus === 'function') {
            fEl.focus({ preventScroll: true });
          }
        } catch (e) {}
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(function () {
        apply();
        setTimeout(apply, 60);
      });
    } else {
      apply();
    }
  }

  _hydrateFromSession();

  var api = {
    KNOWN_TABS: KNOWN_TABS,
    MAX_PER_TAB: MAX_PER_TAB,
    TTL_MS: TTL_MS,
    captureDomSnapshot: captureDomSnapshot,
    pushSnapshot: pushSnapshot,
    peekSnapshot: peekSnapshot,
    popSnapshot: popSnapshot,
    clearTab: clearTab,
    setActiveTab: setActiveTab,
    getActiveTab: getActiveTab,
    getStack: getStack,
    peekReturnBanner: peekReturnBanner,
    dismissReturnBanner: dismissReturnBanner,
    restoreDomPosition: restoreDomPosition
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.IqraNavStack = api;
})(typeof window !== 'undefined' ? window : globalThis);
