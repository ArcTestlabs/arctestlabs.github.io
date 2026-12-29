(function () {
  'use strict';

  var PRESETS = {
    crisp: {
      preset: 'crisp',
      mode: 'lenis',
      lerp: 0.115,
      wheelMultiplier: 0.95,
      buttonDuration: 0.6
    },
    native: {
      preset: 'native',
      mode: 'native',
      lerp: 1.0,
      wheelMultiplier: 1.0,
      buttonDuration: 0.45
    },
    'quick-glide': {
      preset: 'quick-glide',
      mode: 'lenis',
      lerp: 0.14,
      wheelMultiplier: 1.35,
      buttonDuration: 0.50
    },
    stepped: {
      preset: 'stepped',
      mode: 'lenis',
      lerp: 0.20,
      wheelMultiplier: 0.50,
      buttonDuration: 0.65
    },
    balanced: {
      preset: 'balanced',
      mode: 'lenis',
      lerp: 0.11,
      wheelMultiplier: 1.0,
      buttonDuration: 0.75
    },
    cinematic: {
      preset: 'cinematic',
      mode: 'lenis',
      lerp: 0.065,
      wheelMultiplier: 0.85,
      buttonDuration: 1.10
    }
  };

  var DEFAULT_CONFIG = {
    preset: 'crisp',
    mode: 'lenis',
    lerp: 0.115,
    wheelMultiplier: 0.95,
    buttonDuration: 0.6,
    snapHome: false
  };

  function clamp(num, fallback, min, max) {
    var n = Number(num);
    if (!isFinite(n)) n = fallback;
    return Math.max(min, Math.min(max, n));
  }

  function reducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }

  function detectPreset(cfg) {
    if (!cfg) return 'crisp';
    if (cfg.mode === 'native') return 'native';
    var keys = Object.keys(PRESETS);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var p = PRESETS[k];
      if (p.mode !== cfg.mode) continue;
      if (Math.abs(cfg.lerp - p.lerp) < 0.002 &&
          Math.abs(cfg.wheelMultiplier - p.wheelMultiplier) < 0.01 &&
          Math.abs(cfg.buttonDuration - p.buttonDuration) < 0.01) {
        return k;
      }
    }
    return 'custom';
  }

  function normalizeConfig(raw) {
    if (!raw || typeof raw !== 'object') {
      return {
        preset: DEFAULT_CONFIG.preset,
        mode: DEFAULT_CONFIG.mode,
        lerp: DEFAULT_CONFIG.lerp,
        wheelMultiplier: DEFAULT_CONFIG.wheelMultiplier,
        buttonDuration: DEFAULT_CONFIG.buttonDuration,
        snapHome: DEFAULT_CONFIG.snapHome,
        transition: 'stack-cards',
        transitionDuration: 900,
        transitionColor: '#0066ff',
        transitionCols: 20
      };
    }
    var base = (raw.preset && PRESETS[raw.preset]) ? PRESETS[raw.preset] : DEFAULT_CONFIG;
    var mode = (raw.mode === 'native' || raw.preset === 'native') ? 'native' : 'lenis';
    var out = {
      preset: typeof raw.preset === 'string' && raw.preset ? raw.preset : base.preset,
      mode: mode,
      lerp: mode === 'native' ? 1.0 : clamp(raw.lerp, base.lerp, 0.04, 0.35),
      wheelMultiplier: mode === 'native' ? 1.0 : clamp(raw.wheelMultiplier, base.wheelMultiplier, 0.30, 2.00),
      buttonDuration: clamp(raw.buttonDuration, base.buttonDuration, 0.25, 1.50),
      snapHome: raw.snapHome === true,
      transition: typeof raw.transition === 'string' && raw.transition ? raw.transition : 'stack-cards',
      transitionDuration: Math.round(clamp(raw.transitionDuration, 900, 350, 1800)),
      transitionColor: (typeof raw.transitionColor === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(raw.transitionColor.trim())) ? raw.transitionColor.trim().toLowerCase() : '#0066ff',
      transitionCols: Math.round(clamp(raw.transitionCols, 20, 12, 30))
    };
    out.preset = detectPreset(out);
    return out;
  }

  var activeConfig = normalizeConfig(DEFAULT_CONFIG);
  var made = [];
  var sharedRafId = 0;
  var rafRunning = false;
  var lastActiveAt = 0;
  var IDLE_SLEEP_MS = 380;
  var MAX_FRAME_DELTA_MS = 64;
  var jsAnimRaf = 0;
  var snapTimer = 0;
  var snapBoundEl = null;
  var snapProgrammatic = false;
  var snapProgrammaticTimer = 0;
  var observersBound = false;

  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  function isUiScrollEl(el) {
    return !!(el && el.classList && (el.classList.contains('insp-body') || el.classList.contains('sheet-body')));
  }

  function isInstanceActive(l) {
    if (!l || l.isStopped) return false;
    if (l.animate && l.animate.isRunning) return true;
    if (l.isScrolling) return true;
    if (Math.abs(l.velocity || 0) > 0.01) return true;
    return false;
  }

  function stopSharedRaf() {
    if (sharedRafId) {
      cancelAnimationFrame(sharedRafId);
      sharedRafId = 0;
    }
    rafRunning = false;
  }

  function resetInstanceClocks(t) {
    var stamp = typeof t === 'number' && isFinite(t) ? t : nowMs();
    for (var i = 0; i < made.length; i++) {
      if (made[i]) made[i].time = stamp;
    }
  }

  function tickSharedRaf(t) {
    sharedRafId = 0;
    if (document.hidden || !made.length || activeConfig.mode !== 'lenis' || !window.Lenis || reducedMotion()) {
      rafRunning = false;
      return;
    }
    var anyActive = false;
    var hasDetached = false;
    for (var i = 0; i < made.length; i++) {
      var l = made[i];
      var w = l && l.options && l.options.wrapper;
      if (!w || !w.isConnected) {
        hasDetached = true;
        continue;
      }
      if (l.isStopped) {
        l.time = t;
        continue;
      }
      if (isInstanceActive(l)) {
        anyActive = true;
        /* Clamp large timestamp gaps after idle or tab sleep so Lenis never teleports. */
        if (typeof l.time === 'number' && (t - l.time) > MAX_FRAME_DELTA_MS) {
          l.time = t - 16.67;
        }
        try {
          l.raf(t);
        } catch (e) {}
      } else {
        l.time = t;
      }
    }
    if (hasDetached) {
      cleanup();
    }
    if (anyActive) {
      lastActiveAt = t;
      sharedRafId = requestAnimationFrame(tickSharedRaf);
      return;
    }
    if ((t - lastActiveAt) < IDLE_SLEEP_MS && made.length) {
      sharedRafId = requestAnimationFrame(tickSharedRaf);
      return;
    }
    rafRunning = false;
  }

  function wakeSharedRaf() {
    if (document.hidden) return;
    if (!made.length || activeConfig.mode !== 'lenis' || !window.Lenis || reducedMotion()) return;
    var now = nowMs();
    lastActiveAt = now;
    if (rafRunning) return;
    resetInstanceClocks(now);
    rafRunning = true;
    sharedRafId = requestAnimationFrame(tickSharedRaf);
  }

  function ensureSharedRaf() {
    wakeSharedRaf();
  }

  function shouldPreventSmooth(node) {
    var cur = node;
    while (cur && cur !== document.body) {
      var tag = cur.tagName;
      if (tag === 'TEXTAREA' && cur.scrollHeight > cur.clientHeight + 2) return true;
      if (tag === 'SELECT') return true;
      if (isUiScrollEl(cur)) return true;
      if (cur.hasAttribute && cur.hasAttribute('data-lenis-prevent')) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function removeMadeInstance(inst) {
    for (var i = made.length - 1; i >= 0; i--) {
      if (made[i] === inst) made.splice(i, 1);
    }
  }

  function destroyWrapperLenis(wrapper) {
    if (!wrapper) return;
    if (typeof wrapper.__scrollCleanup === 'function') {
      try { wrapper.__scrollCleanup(); } catch (e) {}
      wrapper.__scrollCleanup = null;
    }
    if (wrapper.__lenis) {
      var inst = wrapper.__lenis;
      try { inst.destroy(); } catch (e) {}
      try { delete wrapper.__lenis; } catch (e) { wrapper.__lenis = null; }
      removeMadeInstance(inst);
    }
    if (wrapper.__resize) {
      try { delete wrapper.__resize; } catch (e) { wrapper.__resize = null; }
    }
  }

  function destroyAllLenis() {
    stopSharedRaf();
    var copy = made.slice();
    made.length = 0;
    for (var i = 0; i < copy.length; i++) {
      var w = copy[i] && copy[i].options && copy[i].options.wrapper;
      if (w) destroyWrapperLenis(w);
      else {
        try { copy[i].destroy(); } catch (e) {}
      }
    }
  }

  function cleanup() {
    for (var i = made.length - 1; i >= 0; i--) {
      var l = made[i];
      var w = l && l.options && l.options.wrapper;
      if (!w || !w.isConnected || isUiScrollEl(w)) {
        if (w) {
          destroyWrapperLenis(w);
        } else {
          try { l.destroy(); } catch (e) {}
          made.splice(i, 1);
        }
      }
    }
    if (!made.length) stopSharedRaf();
  }

  function watch(wrapper, l) {
    var timer = null;
    var ro = null;
    var mo = null;
    function bump() {
      clearTimeout(timer);
      timer = setTimeout(function () {
        try {
          if (wrapper.isConnected && wrapper.__lenis === l) {
            l.resize();
          }
        } catch (e) {}
      }, 80);
    }
    if (window.ResizeObserver) {
      ro = new ResizeObserver(bump);
      ro.observe(wrapper);
      if (wrapper.firstElementChild) ro.observe(wrapper.firstElementChild);
    }
    if (window.MutationObserver) {
      mo = new MutationObserver(bump);
      mo.observe(wrapper, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'style', 'class', 'src']
      });
    }
    window.addEventListener('resize', bump, { passive: true });
    window.addEventListener('orientationchange', bump, { passive: true });
    wrapper.__resize = bump;
    wrapper.__scrollCleanup = function () {
      clearTimeout(timer);
      if (ro) {
        try { ro.disconnect(); } catch (e) {}
      }
      if (mo) {
        try { mo.disconnect(); } catch (e) {}
      }
      window.removeEventListener('resize', bump);
      window.removeEventListener('orientationchange', bump);
    };
    return bump;
  }

  function make(wrapper, content) {
    if (!wrapper) return null;
    /* Editor sidebar panels and sheets use native scrolling so wheel events never fight the preview. */
    if (isUiScrollEl(wrapper)) {
      if (wrapper.__lenis) destroyWrapperLenis(wrapper);
      return null;
    }
    if (activeConfig.mode !== 'lenis' || !window.Lenis || reducedMotion()) return null;
    if (wrapper.__lenis) {
      wrapper.__lenis.options.lerp = activeConfig.lerp;
      wrapper.__lenis.options.wheelMultiplier = activeConfig.wheelMultiplier;
      return wrapper.__lenis;
    }
    var l;
    try {
      l = new window.Lenis({
        wrapper: wrapper,
        content: content || wrapper,
        lerp: activeConfig.lerp,
        wheelMultiplier: activeConfig.wheelMultiplier,
        smoothWheel: true,
        syncTouch: false,
        prevent: shouldPreventSmooth
      });
    } catch (e) {
      return null;
    }
    /* Hook scrollTo so any programmatic move wakes the idle rAF loop immediately. */
    if (typeof l.scrollTo === 'function' && !l.__testlabsWrapped) {
      var origScrollTo = l.scrollTo.bind(l);
      l.scrollTo = function (target, opts) {
        var res = origScrollTo(target, opts);
        if (!opts || !opts.immediate) wakeSharedRaf();
        return res;
      };
      l.__testlabsWrapped = true;
    }
    if (typeof l.start === 'function' && !l.__testlabsStartWrapped) {
      var origStart = l.start.bind(l);
      l.start = function () {
        var res = origStart();
        l.time = nowMs();
        return res;
      };
      l.__testlabsStartWrapped = true;
    }
    if (typeof l.on === 'function') {
      try {
        l.on('virtual-scroll', function () {
          wakeSharedRaf();
        });
      } catch (e) {}
    }
    l.time = nowMs();
    wrapper.__lenis = l;
    made.push(l);
    watch(wrapper, l);
    return l;
  }

  function getHomeScrollEl() {
    var view = document.getElementById('view-choose');
    if (!view) return null;
    if (document.documentElement.classList.contains('editing')) return view;
    return view.querySelector(':scope > .view-scroll') || view;
  }

  function viewScrollTarget(view) {
    if (!view) return null;
    if (view.id === 'view-choose' && document.documentElement.classList.contains('editing')) {
      return view;
    }
    return view.querySelector(':scope > .view-scroll') || view;
  }

  function bindViews() {
    cleanup();
    bindHomeSnapListener();
    if (activeConfig.mode !== 'lenis' || !window.Lenis || reducedMotion()) return;
    var isEditing = document.documentElement.classList.contains('editing');
    ['view-work', 'view-choose', 'view-network', 'view-shop'].forEach(function (id) {
      var view = document.getElementById(id);
      if (!view) return;
      if (id === 'view-choose' && isEditing) {
        var vs = view.querySelector(':scope > .view-scroll');
        if (vs && vs.__lenis) destroyWrapperLenis(vs);
        var vcLenis = make(view, view);
        if (vcLenis && vcLenis.isStopped) {
          try { vcLenis.start(); } catch (e) {}
        }
        return;
      }
      var el = viewScrollTarget(view);
      if (id === 'view-choose' && view.__lenis && el !== view) {
        destroyWrapperLenis(view);
      }
      if (el) {
        var inst = make(el, el);
        if (id === 'view-choose' && !isEditing && inst && inst.isStopped && view.getAttribute('data-screen') !== '3') {
          try { inst.start(); } catch (e) {}
        }
      }
    });
    Array.prototype.forEach.call(document.querySelectorAll('section.view[id^="view-page-"]'), function (sec) {
      var el = viewScrollTarget(sec);
      if (el) make(el, el);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.ld-screen3, .shop-modal-right'), function (el) {
      if (el) make(el, el);
    });
  }

  function cancelJsAnim() {
    if (jsAnimRaf) {
      cancelAnimationFrame(jsAnimRaf);
      jsAnimRaf = 0;
    }
  }

  function markProgrammatic(ms) {
    snapProgrammatic = true;
    clearTimeout(snapProgrammaticTimer);
    snapProgrammaticTimer = setTimeout(function () {
      snapProgrammatic = false;
    }, Math.max(250, ms || 400));
  }

  function scrollToPosition(wrapper, targetY, opts) {
    var scroller = wrapper || getHomeScrollEl();
    if (!scroller) return;
    opts = opts || {};
    var maxY = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    var dest = Math.max(0, Math.min(maxY, Number(targetY) || 0));
    var instant = !!(opts.immediate || reducedMotion());
    var durSec = clamp(opts.duration, activeConfig.buttonDuration, 0.25, 1.50);

    cancelJsAnim();
    if (!instant) markProgrammatic(Math.round(durSec * 1000) + 220);

    if (scroller.__lenis && activeConfig.mode === 'lenis' && !reducedMotion()) {
      try {
        scroller.__lenis.resize();
        if (!instant) wakeSharedRaf();
        scroller.__lenis.scrollTo(dest, instant
          ? { immediate: true, force: true }
          : {
            duration: durSec,
            easing: function (t) { return 1 - Math.pow(1 - t, 3); }
          });
        return;
      } catch (e) {}
    }

    if (instant) {
      scroller.scrollTop = dest;
      return;
    }
    var startY = scroller.scrollTop;
    var delta = dest - startY;
    if (Math.abs(delta) < 1) {
      scroller.scrollTop = dest;
      return;
    }
    var durMs = Math.round(durSec * 1000);
    var t0 = nowMs();
    function step(now) {
      var curT = now || Date.now();
      var p = Math.min(1, (curT - t0) / durMs);
      var eased = 1 - Math.pow(1 - p, 3);
      scroller.scrollTop = startY + delta * eased;
      if (p < 1) {
        jsAnimRaf = requestAnimationFrame(step);
      } else {
        jsAnimRaf = 0;
      }
    }
    jsAnimRaf = requestAnimationFrame(step);
  }

  function onHomeSnapScroll() {
    clearTimeout(snapTimer);
    if (!activeConfig.snapHome || reducedMotion() || snapProgrammatic) return;
    if (activeConfig.transition === 'stack-cards') return;
    if (window.HeroTransitions && typeof window.HeroTransitions.isStageMode === 'function' && window.HeroTransitions.isStageMode()) return;
    if (document.documentElement.classList.contains('editing')) return;
    var view = document.getElementById('view-choose');
    if (!view || view.getAttribute('data-screen') === '3') return;
    if (window.__testlabsCurrentView && window.__testlabsCurrentView() !== 'choose') return;
    snapTimer = setTimeout(function () {
      if (!activeConfig.snapHome || reducedMotion() || snapProgrammatic) return;
      if (activeConfig.transition === 'stack-cards') return;
      if (window.HeroTransitions && typeof window.HeroTransitions.isStageMode === 'function' && window.HeroTransitions.isStageMode()) return;
      if (document.documentElement.classList.contains('editing')) return;
      var v = document.getElementById('view-choose');
      if (!v || v.getAttribute('data-screen') === '3') return;
      var scroller = getHomeScrollEl();
      var s2 = document.querySelector('#view-choose .ld-screen2');
      if (!scroller || !s2) return;
      var s2Top = s2.offsetTop;
      if (s2Top < 120) return;
      var ratio = scroller.scrollTop / s2Top;
      if (ratio > 0.12 && ratio < 0.88) {
        var edge = ratio >= 0.5 ? s2Top : 0;
        scrollToPosition(scroller, edge, {
          duration: Math.min(0.45, activeConfig.buttonDuration)
        });
      }
    }, 180);
  }

  function bindHomeSnapListener() {
    var target = getHomeScrollEl();
    if (snapBoundEl === target) return;
    if (snapBoundEl) {
      snapBoundEl.removeEventListener('scroll', onHomeSnapScroll);
      snapBoundEl = null;
    }
    if (target) {
      target.addEventListener('scroll', onHomeSnapScroll, { passive: true });
      snapBoundEl = target;
    }
  }

  function applyConfig(nextCfg) {
    var prevMode = activeConfig.mode;
    activeConfig = normalizeConfig(nextCfg);
    clearTimeout(snapTimer);

    if (activeConfig.mode === 'native' || reducedMotion() || !window.Lenis) {
      destroyAllLenis();
      bindHomeSnapListener();
      return getConfig();
    }

    if (prevMode !== 'lenis') {
      bindViews();
    } else {
      cleanup();
      for (var i = 0; i < made.length; i++) {
        made[i].options.lerp = activeConfig.lerp;
        made[i].options.wheelMultiplier = activeConfig.wheelMultiplier;
      }
      bindViews();
    }
    return getConfig();
  }

  function getConfig() {
    return {
      preset: activeConfig.preset,
      mode: activeConfig.mode,
      lerp: activeConfig.lerp,
      wheelMultiplier: activeConfig.wheelMultiplier,
      buttonDuration: activeConfig.buttonDuration,
      snapHome: activeConfig.snapHome
    };
  }

  function refreshAll() {
    cleanup();
    bindHomeSnapListener();
    for (var i = 0; i < made.length; i++) {
      try { made[i].resize(); } catch (e) {}
    }
  }

  function syncMode() {
    bindViews();
    refreshAll();
    resetInstanceClocks(nowMs());
  }

  function onVisibilityChange() {
    var hidden = !!document.hidden;
    document.documentElement.classList.toggle('page-hidden', hidden);
    if (hidden) {
      stopSharedRaf();
      cancelJsAnim();
      clearTimeout(snapTimer);
    } else {
      resetInstanceClocks(nowMs());
      for (var i = 0; i < made.length; i++) {
        if (isInstanceActive(made[i])) {
          wakeSharedRaf();
          break;
        }
      }
    }
  }

  function initObservers() {
    if (observersBound) return;
    observersBound = true;
    bindViews();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        bindViews();
        refreshAll();
      }).catch(function () {});
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', stopSharedRaf, { passive: true });
    window.addEventListener('pageshow', function () {
      document.documentElement.classList.toggle('page-hidden', !!document.hidden);
      resetInstanceClocks(nowMs());
    }, { passive: true });

    /* Wake the sleeping rAF loop immediately on scroll-capable user input. */
    document.addEventListener('wheel', wakeSharedRaf, { passive: true, capture: true });
    document.addEventListener('touchstart', wakeSharedRaf, { passive: true, capture: true });
    document.addEventListener('keydown', function (e) {
      if (!e) return;
      var k = e.key;
      if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'PageDown' || k === 'PageUp' || k === 'Home' || k === 'End' || k === ' ') {
        wakeSharedRaf();
      }
    }, { passive: true, capture: true });

    var uiHost = document.getElementById('ui');
    if (uiHost && window.MutationObserver) {
      var uiBindTimer = 0;
      new MutationObserver(function (mutations) {
        var needsBind = false;
        for (var mi = 0; mi < mutations.length; mi++) {
          var m = mutations[mi];
          var lists = [m.addedNodes, m.removedNodes];
          for (var li = 0; li < lists.length && !needsBind; li++) {
            var nl = lists[li];
            for (var ni = 0; ni < nl.length; ni++) {
              var node = nl[ni];
              if (!node || node.nodeType !== 1) continue;
              if (node.matches && (node.matches('.insp, .backpill, .sheet-back') || node.querySelector('.insp'))) {
                needsBind = true;
                break;
              }
            }
          }
          if (needsBind) break;
        }
        if (!needsBind) return;
        clearTimeout(uiBindTimer);
        uiBindTimer = setTimeout(syncMode, 60);
      }).observe(uiHost, { childList: true, subtree: true });
    }
    var stageHost = document.getElementById('stage');
    if (stageHost && window.MutationObserver) {
      var stageBindTimer = 0;
      new MutationObserver(function () {
        clearTimeout(stageBindTimer);
        stageBindTimer = setTimeout(bindViews, 60);
      }).observe(stageHost, { childList: true });
    }

    document.addEventListener('pt:opened', function () {
      var sc = document.querySelector('.pv-scroll');
      if (!sc) return;
      var l = make(sc, sc);
      if (l) {
        l.start();
        l.scrollTo(0, { immediate: true, force: true });
      } else {
        sc.scrollTop = 0;
      }
    });

    document.addEventListener('pt:change', function () {
      var sc = document.querySelector('.pv-scroll');
      if (!sc) return;
      if (sc.__lenis) sc.__lenis.scrollTo(0, { immediate: true, force: true });
      else sc.scrollTop = 0;
    });

    document.addEventListener('pt:open', function () {
      var sc = document.querySelector('.pv-scroll');
      if (sc && sc.__lenis) sc.__lenis.stop();
    });

    document.addEventListener('pt:closed', function () {
      var sc = document.querySelector('.pv-scroll');
      if (sc && sc.__lenis) sc.__lenis.stop();
    });
  }

  window.TestlabsScroll = {
    presets: PRESETS,
    defaults: DEFAULT_CONFIG,
    apply: applyConfig,
    getConfig: getConfig,
    scrollTo: scrollToPosition,
    syncMode: syncMode,
    wake: wakeSharedRaf,
    refresh: function () { bindViews(); refreshAll(); },
    getStats: function () {
      return {
        activeRafLoops: rafRunning ? 1 : 0,
        lenisCount: made.length,
        mode: activeConfig.mode,
        preset: activeConfig.preset,
        lerp: activeConfig.lerp,
        wheelMultiplier: activeConfig.wheelMultiplier,
        buttonDuration: activeConfig.buttonDuration,
        snapHome: activeConfig.snapHome,
        hidden: !!document.hidden
      };
    }
  };

  window.smoothPage = {
    instances: made,
    bind: function (el) { return el ? make(el, el) : null; },
    refresh: function () { bindViews(); refreshAll(); },
    resync: refreshAll
  };

  initObservers();
})();
