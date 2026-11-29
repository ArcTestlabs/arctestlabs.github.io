/* ------------------------------------------------------------------
   TESTLABS — which panel is showing, and the slide between them.

   Nothing here draws content: editor.js builds all three screens from
   site.json. This file only decides which panel is in front and moves it.

   Routes (real URLs, so back and forward work):
     (nothing)  the choose screen
     #work      the work screen
     #network   the network screen
     #edit      the network screen, with the editor open
  ------------------------------------------------------------------ */
(function () {
  'use strict';

  var stage = document.getElementById('stage');
  if (!stage) return;

  var back = document.getElementById('to-choose');

  /* Left to right. Must match the section order in index.html. */
  var ORDER = ['work', 'choose', 'network'];
  var views = {
    work: document.getElementById('view-work'),
    choose: document.getElementById('view-choose'),
    network: document.getElementById('view-network')
  };
  var ROUTES = { '#work': 'work', '#network': 'network', '#edit': 'network' };

  function current() { return ROUTES[location.hash] || 'choose'; }

  function place(name) {
    var mode = document.documentElement.getAttribute('data-slide') || 'slide';
    var i = ORDER.indexOf(name);
    ORDER.forEach(function (k) {
      var el = views[k];
      if (!el) return;
      var j = ORDER.indexOf(k);
      if (mode === 'slide') {
        el.style.transform = 'translate3d(' + ((j - i) * 100) + '%, 0, 0)';
        el.style.opacity = '';
      } else {
        el.style.transform = mode === 'zoom' ? (k === name ? 'none' : 'scale(.96)') : 'none';
        el.style.opacity = k === name ? '1' : '0';
      }
      el.style.zIndex = k === name ? '3' : '2';
      if (k === name) {
        el.removeAttribute('inert');
        el.setAttribute('aria-hidden', 'false');
      } else {
        el.setAttribute('inert', '');
        el.setAttribute('aria-hidden', 'true');
      }
    });
    if (back) back.hidden = name === 'choose';
    document.documentElement.setAttribute('data-view', name);
    /* Belt and braces: never let the stage be scrolled by a fragment jump. */
    stage.scrollLeft = 0;
    stage.scrollTop = 0;
  }

  function go(name) {
    if (name === current()) { place(name); return; }
    location.hash = name === 'choose' ? '' : '#' + name;
  }

  /* Lets the editor switch panels without touching the URL itself. */
  window.__testlabsGo = go;
  window.__testlabsPlace = place;

  window.addEventListener('hashchange', function () { place(current()); });

  if (back) {
    back.addEventListener('click', function () { location.hash = ''; });
  }

  /* Arrow keys move between panels — including while editing, so the editor
     is never a dead end. Typing in a field keeps its own arrow keys. */
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !document.documentElement.classList.contains('editing') && current() !== 'choose') {
      e.preventDefault();
      location.hash = '';
      return;
    }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var tag = (document.activeElement && document.activeElement.tagName) || '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
    if (document.querySelector('.sheet-back')) return;
    var i = ORDER.indexOf(current());
    var j = i + (e.key === 'ArrowRight' ? 1 : -1);
    if (j < 0 || j >= ORDER.length) return;
    e.preventDefault();
    go(ORDER[j]);
  });

  /* Swipe between panels, ignoring mostly-vertical drags. */
  var sx = 0, sy = 0, swiping = false;
  stage.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) { swiping = false; return; }
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    swiping = true;
  }, { passive: true });
  stage.addEventListener('touchend', function (e) {
    if (!swiping) return;
    swiping = false;
    var t = e.changedTouches[0];
    var dx = t.clientX - sx;
    var dy = t.clientY - sy;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    var i = ORDER.indexOf(current());
    var j = i + (dx < 0 ? 1 : -1);
    if (j < 0 || j >= ORDER.length) return;
    go(ORDER[j]);
  }, { passive: true });

  place(current());
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { stage.classList.remove('no-anim'); });
  });
})();
