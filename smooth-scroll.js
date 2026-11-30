(function () {
  'use strict';
  if (!window.Lenis) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var made = [];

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
        syncTouch: false
      });
    } catch (e) {
      return null;
    }
    function raf(t) { l.raf(t); requestAnimationFrame(raf); }
    requestAnimationFrame(raf);
    wrapper.__lenis = l;
    made.push(l);
    return l;
  }

  /* Every screen is its own scroll box: Work, the landing, Network. */
  function bindViews() {
    ['view-work', 'view-choose', 'view-network'].forEach(function (id) {
      make(document.getElementById(id));
    });
  }

  bindViews();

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

  window.smoothPage = {
    instances: made,
    refresh: function () { bindViews(); }
  };
})();
