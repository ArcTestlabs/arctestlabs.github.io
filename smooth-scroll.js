(function () {
  'use strict';
  if (!window.Lenis) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var made = [];

  function shouldPreventSmooth(node) {
    var cur = node;
    while (cur && cur !== document.body) {
      var tag = cur.tagName;
      if (tag === 'TEXTAREA' && cur.scrollHeight > cur.clientHeight + 2) return true;
      if (tag === 'SELECT') return true;
      if (cur.hasAttribute && cur.hasAttribute('data-lenis-prevent')) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function make(wrapper, content) {
    if (!wrapper) return null;
    if (wrapper.__lenis) return wrapper.__lenis;
    var l;
    try {
      l = new window.Lenis({
        wrapper: wrapper,
        content: content || wrapper,
        lerp: 0.08,
        wheelMultiplier: 0.9,
        smoothWheel: true,
        syncTouch: false,
        prevent: shouldPreventSmooth
      });
    } catch (e) {
      return null;
    }
    function raf(t) {
      if (!wrapper.isConnected) return;
      l.raf(t);
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);
    wrapper.__lenis = l;
    made.push(l);
    watch(wrapper, l);
    return l;
  }

  function watch(wrapper, l) {
    var timer = null;
    function bump() {
      clearTimeout(timer);
      timer = setTimeout(function () {
        try { if (wrapper.isConnected) l.resize(); } catch (e) {}
      }, 80);
    }
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(bump);
      ro.observe(wrapper);
      if (wrapper.firstElementChild) ro.observe(wrapper.firstElementChild);
    }
    if (window.MutationObserver) {
      new MutationObserver(bump).observe(wrapper, {
        childList: true, subtree: true,
        attributes: true, attributeFilter: ['hidden', 'style', 'class', 'src']
      });
    }
    window.addEventListener('resize', bump);
    window.addEventListener('orientationchange', bump);
    wrapper.__resize = bump;
    return bump;
  }

  function cleanup() {
    made = made.filter(function (l) {
      var w = l && l.options && l.options.wrapper;
      if (w && !w.isConnected) {
        try { l.destroy(); } catch (e) {}
        try { delete w.__lenis; } catch (e) { w.__lenis = null; }
        return false;
      }
      return true;
    });
  }

  function viewScrollTarget(view) {
    if (!view) return null;
    return view.querySelector(':scope > .view-scroll') || view;
  }

  /* Every screen is its own scroll box: Work, the landing, Network, Shop, and editor panels. */
  function bindViews() {
    cleanup();
    ['view-work', 'view-choose', 'view-network', 'view-shop'].forEach(function (id) {
      var el = viewScrollTarget(document.getElementById(id));
      if (el) make(el, el);
    });
    Array.prototype.forEach.call(document.querySelectorAll('section.view[id^="view-page-"]'), function (sec) {
      var el = viewScrollTarget(sec);
      if (el) make(el, el);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.insp-body, .sheet-body'), function (el) {
      if (el) make(el, el);
    });
  }

  bindViews();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      bindViews();
      refreshAll();
    }).catch(function () {});
  }

  /* Auto-bind dynamically mounted editor panels & sheet dialogs under #ui. */
  var uiHost = document.getElementById('ui');
  if (uiHost && window.MutationObserver) {
    new MutationObserver(function () {
      bindViews();
    }).observe(uiHost, { childList: true, subtree: true });
  }

  /* The project preview is built on first open, so it is bound then. */
  document.addEventListener('pt:opened', function () {
    var sc = document.querySelector('.pv-scroll');
    if (!sc) return;
    var l = make(sc);
    if (l) {
      l.start();
      l.scrollTo(0, { immediate: true, force: true });
    }
  });

  document.addEventListener('pt:change', function () {
    var sc = document.querySelector('.pv-scroll');
    if (sc && sc.__lenis) sc.__lenis.scrollTo(0, { immediate: true, force: true });
  });

  document.addEventListener('pt:open', function () {
    var sc = document.querySelector('.pv-scroll');
    if (sc && sc.__lenis) sc.__lenis.stop();
  });

  document.addEventListener('pt:closed', function () {
    var sc = document.querySelector('.pv-scroll');
    if (sc && sc.__lenis) sc.__lenis.stop();
  });

  function refreshAll() {
    cleanup();
    made.forEach(function (l) { try { l.resize(); } catch (e) {} });
  }

  window.smoothPage = {
    instances: made,
    bind: function (el) { return el ? make(el, el) : null; },
    refresh: function () { bindViews(); refreshAll(); },
    /* ask every box to re-measure before a scroll is calculated */
    resync: refreshAll
  };
})();
