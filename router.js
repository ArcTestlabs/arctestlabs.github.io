/* ------------------------------------------------------------------
   TESTLABS — which panel is showing, and the slide between them.

   The three panels live in one row: WORK, then the chooser, then NETWORK.
   Each one is moved by its distance from the active panel, so choosing a
   side slides the whole row by exactly one panel width.

   Routes (they are real URLs, so back and forward work):
     (nothing)  the choose screen
     #work      the work screen
     #network   the network screen
     #edit      the network screen, with the editor open

   Edit this file to change what the choose screen's panels contain or how
   the work cards are built. Content itself comes from site.json.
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
    var i = ORDER.indexOf(name);
    ORDER.forEach(function (k) {
      var el = views[k];
      if (!el) return;
      var j = ORDER.indexOf(k);
      el.style.transform = 'translate3d(' + ((j - i) * 100) + '%, 0, 0)';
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
    /* remember where each panel was scrolled to */
  }

  function go(name) {
    if (name === current()) { place(name); return; }
    location.hash = name === 'choose' ? '' : '#' + name;
  }

  window.addEventListener('hashchange', function () { place(current()); });

  if (back) {
    back.addEventListener('click', function () { location.hash = ''; });
  }

  /* Arrow keys move between panels, except while typing or editing. */
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var tag = (document.activeElement && document.activeElement.tagName) || '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
    if (document.documentElement.classList.contains('editing')) return;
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

  /* ---------- the work grid ---------- */

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function card(it) {
    var node = document.createElement(it.url ? 'a' : 'div');
    node.className = 'project';
    if (it.url) {
      node.href = it.url;
      node.target = '_blank';
      node.rel = 'noopener noreferrer';
    }

    var media = el('span', 'project-media');
    if (it.image) {
      var img = document.createElement('img');
      img.src = it.image;
      img.alt = it.title || '';
      img.loading = 'lazy';
      media.appendChild(img);
    }
    node.appendChild(media);

    if (it.title || it.meta) {
      var body = el('span', 'project-body');
      if (it.title) body.appendChild(el('span', 'project-title', it.title));
      if (it.meta) body.appendChild(el('span', 'project-meta', it.meta));
      node.appendChild(body);
    }
    return node;
  }

  function render(P) {
    var titleEl = document.querySelector('.work-title');
    var introEl = document.getElementById('work-intro');
    var box = document.getElementById('projects');

    if (titleEl && P && P.title) titleEl.textContent = P.title;
    if (introEl) {
      introEl.textContent = (P && P.intro) || '';
      introEl.hidden = !(P && P.intro);
    }
    if (!box) return;
    box.textContent = '';

    var items = (P && Array.isArray(P.items)) ? P.items : [];
    if (!items.length) {
      box.appendChild(el('p', 'projects-empty', 'No projects yet.'));
      return;
    }
    items.forEach(function (it) { box.appendChild(card(it)); });
  }

  fetch('site.json?v=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { render(d && d.projects); })
    .catch(function () { render(null); });

  /* ---------- start ---------- */
  place(current());
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { stage.classList.remove('no-anim'); });
  });
})();
