/* project-viewer.js  — the ONE project preview. Plain script, creates window.ProjectViewer.
   Rules built in:
   - media is never cropped, never stretched, never scaled (box ratio == media ratio, object-fit: contain)
   - the shell animates left/top/width/height only (no scale), content inside keeps its final size
   - slide order is [cover, ...rest]; opens on the cover; closing slides back to the cover first
   - only the visible video slide has a loaded iframe
   Project shape: { id, title, meta, description, cover, media:[{type:'image',src}|{type:'video',embed,ratio?}] } */
(function (root, factory) { var a = factory(); if (typeof module === 'object' && module.exports) module.exports = a; root.ProjectViewer = a; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var EASE_SHELL = 'cubic-bezier(.16,1,.3,1)', EASE_SLIDE = 'cubic-bezier(.75,0,.2,1)', T_SHELL = 400, T_SLIDE = 450;

  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function dur(ms) { return reduced() ? 0 : ms; }
  function rectOf(n) { var r = n.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; }
  function px(r) { return { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }; }
  function wait(a) { return a && a.finished ? a.finished.catch(function () {}) : Promise.resolve(); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* slide list: cover first, no duplicate of the cover */
  function mediaList(p) {
    var list = [];
    if (p.cover) list.push({ type: 'image', src: p.cover });
    (p.media || []).forEach(function (m) { if (!(m.type !== 'video' && m.src === p.cover)) list.push(m); });
    if (!list.length) list.push({ type: 'image', src: '' });
    return list;
  }

  function create(opts) {
    opts = opts || {};
    var cfg = { root: opts.root || document.body, cardFor: opts.cardFor || null, onClose: opts.onClose || null, maxWidth: opts.maxWidth || 960 };
    var projects = [], cur = null, isOpen = false, busy = false, returnFocus = null;

    var dim = el('div', 'pvw-dim'), shell = el('div', 'pvw');
    shell.setAttribute('role', 'dialog'); shell.setAttribute('aria-modal', 'true'); shell.setAttribute('aria-hidden', 'true'); shell.tabIndex = -1;
    var inner = el('div', 'pvw-in'), stage = el('div', 'pvw-stage'), track = el('div', 'pvw-track');
    stage.appendChild(track);
    var foot = el('div', 'pvw-foot');
    inner.appendChild(stage); inner.appendChild(foot); shell.appendChild(inner);
    cfg.root.appendChild(dim); cfg.root.appendChild(shell);

    var slides = [], ratios = [], idx = 0, W = 0, availH = 0, ui = {};

    function emit(n) { document.dispatchEvent(new CustomEvent(n, { detail: { index: cur ? cur.i : -1, project: cur ? projects[cur.i] : null } })); }
    function ratioOf(i) { return ratios[i] > 0 ? ratios[i] : 16 / 10; }

    /* geometry: stage width W is fixed, stage height follows the current slide's real ratio */
    function measure() {
      var vw = window.innerWidth, vh = window.innerHeight, m = vw < 560 ? 12 : 24;
      W = Math.min(cfg.maxWidth, vw - m * 2 - 14);
      inner.style.width = W + 'px';
      var fh = foot.offsetHeight || 140;
      availH = Math.max(160, vh - m * 2 - 14 - fh - 2);
    }
    function fitSize(i) { var r = ratioOf(i), w = Math.min(W, availH * r); return { w: Math.round(w), h: Math.round(w / r) }; }
    function stageH(i) { return fitSize(i).h; }
    function layoutSlides() {
      slides.forEach(function (s, i) { var f = fitSize(i); s.fit.style.width = f.w + 'px'; s.fit.style.height = f.h + 'px'; });
      stage.style.width = W + 'px';
    }
    function applyStageH(i, animate) {
      stage.style.transition = animate ? 'height ' + dur(T_SLIDE) + 'ms ' + EASE_SLIDE : 'none';
      stage.style.height = stageH(i) + 'px';
    }
    function finalRect(i) {
      measure(); layoutSlides(); stage.style.transition = 'none'; stage.style.height = stageH(i) + 'px';
      inner.style.width = W + 'px';
      var w = W + 4, h = stageH(i) + foot.offsetHeight + 4, vw = window.innerWidth, vh = window.innerHeight;
      return { left: Math.round((vw - w) / 2), top: Math.round((vh - h) / 2), width: w, height: h };
    }

    /* build slides */
    function buildSlides(p) {
      track.textContent = ''; slides = []; ratios = [];
      mediaList(p).forEach(function (m, i) {
        var s = el('div', 'pvw-slide'), fit = el('div', 'pvw-fit'); s.appendChild(fit);
        var item = { m: m, el: s, fit: fit, loaded: false };
        if (m.type === 'video') { ratios[i] = m.ratio > 0 ? m.ratio : 16 / 9; }
        else {
          ratios[i] = 0;
          var im = el('img'); im.alt = ''; im.draggable = false; im.decoding = 'async';
          im.onload = function () {
            if (im.naturalWidth && im.naturalHeight) { ratios[i] = im.naturalWidth / im.naturalHeight; }
            if (isOpen || busy) { layoutSlides(); if (i === idx) { applyStageH(idx, false); } }
          };
          item.img = im; fit.appendChild(im);
          if (m.src) im.src = m.src; else fit.appendChild(el('div', 'pvw-err', 'No picture'));
        }
        track.appendChild(s); slides.push(item);
      });
      track.style.width = (slides.length * 100) + '%';
      slides.forEach(function (it) { it.el.style.flex = '0 0 ' + (100 / slides.length) + '%'; });
    }
    function preload() {
      var first = slides[0]; if (!first || !first.img || !first.img.src) return Promise.resolve();
      return new Promise(function (done) {
        if (first.img.complete && first.img.naturalWidth) { ratios[0] = first.img.naturalWidth / first.img.naturalHeight; return done(); }
        var t = setTimeout(done, 1500);
        first.img.addEventListener('load', function () { clearTimeout(t); ratios[0] = first.img.naturalWidth / first.img.naturalHeight; done(); }, { once: true });
        first.img.addEventListener('error', function () { clearTimeout(t); done(); }, { once: true });
      });
    }
    function setVideo(i, on) {
      var s = slides[i]; if (!s || s.m.type !== 'video') return;
      var f = s.fit.querySelector('iframe');
      if (on) {
        if (!s.m.embed) { if (!s.fit.querySelector('.pvw-err')) s.fit.appendChild(el('div', 'pvw-err', 'This video link is not supported')); return; }
        if (!f) { f = el('iframe'); f.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture'); f.setAttribute('allowfullscreen', ''); f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin'); f.title = 'Video'; s.fit.appendChild(f); }
        if (f.getAttribute('src') !== s.m.embed) f.setAttribute('src', s.m.embed);
      } else if (f) { f.setAttribute('src', 'about:blank'); f.remove(); }
    }
    function activate(i) { slides.forEach(function (s, k) { setVideo(k, k === i); }); }
    function killVideos() { slides.forEach(function (s, k) { setVideo(k, false); }); }

    function updateUI() {
      ui.count.textContent = pad(idx + 1) + ' / ' + pad(slides.length);
      ui.prev.disabled = idx <= 0; ui.nextm.disabled = idx >= slides.length - 1;
    }
    function showMedia(i, animate) {
      i = Math.max(0, Math.min(slides.length - 1, i));
      var a = animate !== false && !reduced();
      track.style.transition = a ? 'transform ' + T_SLIDE + 'ms ' + EASE_SLIDE : 'none';
      track.style.transform = 'translateX(' + (-100 * i / slides.length) + '%)';
      idx = i; applyStageH(i, a); updateUI(); activate(i);
      if (shell.classList.contains('on')) {     // the shell follows the new photo's height, same time + same easing
        var w = W + 4, h = stageH(i) + foot.offsetHeight + 4, vw = window.innerWidth, vh = window.innerHeight;
        shell.style.transition = a ? 'left ' + T_SLIDE + 'ms ' + EASE_SLIDE + ', top ' + T_SLIDE + 'ms ' + EASE_SLIDE + ', width ' + T_SLIDE + 'ms ' + EASE_SLIDE + ', height ' + T_SLIDE + 'ms ' + EASE_SLIDE : 'none';
        shell.style.left = Math.round((vw - w) / 2) + 'px'; shell.style.top = Math.round((vh - h) / 2) + 'px'; shell.style.width = w + 'px'; shell.style.height = h + 'px';
      }
      return new Promise(function (done) { setTimeout(done, a ? T_SLIDE + 30 : 0); });
    }

    function buildFoot(p, n, total) {
      foot.textContent = '';
      var row = el('div', 'pvw-row'), left = el('div');
      var h = el('h2', 'pvw-title', p.title || ''); left.appendChild(h);
      if (p.meta) left.appendChild(el('div', 'pvw-meta', p.meta));
      row.appendChild(left); foot.appendChild(row);
      if (p.description) foot.appendChild(el('p', 'pvw-desc', p.description));
      var ctl = el('div', 'pvw-ctl');
      ui.prev = el('button', 'pvw-btn', '<'); ui.prev.type = 'button'; ui.prev.setAttribute('aria-label', 'Previous photo');
      ui.count = el('span', 'pvw-count');
      ui.nextm = el('button', 'pvw-btn', '>'); ui.nextm.type = 'button'; ui.nextm.setAttribute('aria-label', 'Next photo');
      ui.prev.onclick = function () { step(-1); }; ui.nextm.onclick = function () { step(1); };
      ctl.appendChild(ui.prev); ctl.appendChild(ui.count); ctl.appendChild(ui.nextm); ctl.appendChild(el('span', 'pvw-sp'));
      if (total > 1) { var np = el('button', 'pvw-btn', 'Next'); np.type = 'button'; np.onclick = function () { nextProject(); }; ctl.appendChild(np); }
      var cl = el('button', 'pvw-btn pvw-close', 'Close'); cl.type = 'button'; cl.onclick = function () { close(); }; ctl.appendChild(cl);
      foot.appendChild(ctl);
    }
    function step(d) { if (isOpen && !busy) showMedia(idx + d, true); }

    /* ---------- OPEN ---------- */
    function open(ref, srcEl) {
      if (busy || isOpen) return Promise.resolve(false);
      var i = typeof ref === 'number' ? ref : projects.map(function (p) { return p.id; }).indexOf(ref);
      if (i < 0 || !projects[i]) return Promise.resolve(false);
      busy = true; var p = projects[i], card = srcEl || (cfg.cardFor ? cfg.cardFor(i) : null);
      cur = { i: i, card: card }; returnFocus = document.activeElement;
      buildSlides(p); buildFoot(p, i, projects.length); foot.classList.remove('show');
      return preload().then(function () {
        idx = 0; track.style.transition = 'none'; track.style.transform = 'translateX(0)';
        shell.classList.add('on'); dim.classList.add('on'); shell.setAttribute('aria-hidden', 'false');
        var to = finalRect(0); updateUI();
        var from = card ? rectOf(card) : { left: to.left + to.width / 2, top: to.top + to.height / 2, width: 0, height: 0 };
        var e = px(to); shell.style.left = e.left; shell.style.top = e.top; shell.style.width = e.width; shell.style.height = e.height;
        if (card) card.style.visibility = 'hidden';
        emit('pv:open');
        shell.style.transition = 'none';
        var t = dur(T_SHELL);
        var a1 = shell.animate([px(from), e], { duration: t, easing: EASE_SHELL, fill: 'both' });
        var a2 = dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: t, easing: 'linear', fill: 'both' });
        setTimeout(function () { foot.classList.add('show'); }, t * 0.7);   // footer + divider fade in at ~70%
        return Promise.all([wait(a1), wait(a2)]).then(function () {
          a1.cancel(); a2.cancel(); dim.style.opacity = 1; foot.classList.add('show');
          activate(0); busy = false; isOpen = true;
          try { shell.querySelector('.pvw-close').focus({ preventScroll: true }); } catch (x) {}
          emit('pv:opened'); return true;
        });
      });
    }

    /* ---------- CLOSE ---------- */
    function close(then) {
      if (!isOpen || busy) return Promise.resolve(false);
      busy = true; emit('pv:close');
      var card = cur.card;
      var back = idx === 0 ? Promise.resolve() : showMedia(0, true);           // slide back to the COVER first
      var fade = new Promise(function (d) { foot.classList.remove('show'); setTimeout(d, dur(190)); });   // divider + footer fade out (height stays locked)
      return Promise.all([back, fade]).then(function () {
        killVideos();
        if (card && card.isConnected) { try { card.style.visibility = ''; card.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }); } catch (x) {} }
        shell.style.transition = 'none';
        var from = rectOf(shell), to = (card && card.isConnected) ? rectOf(card) : null;     // FRESH card rect
        if (card) card.style.visibility = 'hidden';
        var t = dur(T_SHELL);
        var a1 = to ? shell.animate([px(from), px(to)], { duration: t, easing: EASE_SHELL, fill: 'both' }) : shell.animate([{ opacity: 1 }, { opacity: 0 }], { duration: t, fill: 'both' });
        var a2 = dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: t, easing: 'linear', fill: 'both' });
        return Promise.all([wait(a1), wait(a2)]).then(function () {
          shell.classList.remove('on'); dim.classList.remove('on'); dim.style.opacity = 0; shell.setAttribute('aria-hidden', 'true');
          a1.cancel(); a2.cancel();
          if (card) card.style.visibility = '';
          busy = false; isOpen = false;
          var f = card || returnFocus; try { if (f && f.focus) f.focus({ preventScroll: true }); } catch (x) {}
          emit('pv:closed'); var n = cur; cur = null; if (cfg.onClose) cfg.onClose(n);
          if (then) then(); return true;
        });
      });
    }
    function nextProject() {
      if (!isOpen || busy || projects.length < 2) return;
      var ni = (cur.i + 1) % projects.length;
      close(function () { open(ni); });
    }

    /* ---------- wiring ---------- */
    function bind(cards) {
      [].forEach.call(cards, function (c, i) {
        if (c._pvClick) { c.removeEventListener('click', c._pvClick); c.removeEventListener('keydown', c._pvKey); }
        c.setAttribute('data-pvw-card', ''); if (!c.hasAttribute('tabindex')) c.setAttribute('tabindex', '0'); if (!c.hasAttribute('role')) c.setAttribute('role', 'button');
        c._pvClick = function (e) { e.preventDefault(); open(i, c); };
        c._pvKey = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.click(); } };
        c.addEventListener('click', c._pvClick); c.addEventListener('keydown', c._pvKey);
      });
    }
    function onKey(e) {
      if (!isOpen && !busy) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!busy) close(); }
      else if (e.key === 'ArrowRight' && isOpen) { e.preventDefault(); e.stopImmediatePropagation(); step(1); }
      else if (e.key === 'ArrowLeft' && isOpen) { e.preventDefault(); e.stopImmediatePropagation(); step(-1); }
      else if (e.key === 'Tab' && isOpen) {
        var f = [].slice.call(shell.querySelectorAll('button:not([disabled])')); if (!f.length) return;
        var a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    }
    document.addEventListener('keydown', onKey, true);
    dim.addEventListener('click', function () { if (isOpen && !busy) close(); });
    var sx = null, sy = null;
    stage.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; });
    stage.addEventListener('pointerup', function (e) {
      if (sx == null || !isOpen || busy) return; var dx = e.clientX - sx, dy = e.clientY - sy; sx = sy = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
    });
    window.addEventListener('resize', function () {
      if (!isOpen || busy) return; shell.style.transition = 'none'; var to = finalRect(idx), e = px(to);
      shell.style.left = e.left; shell.style.top = e.top; shell.style.width = e.width; shell.style.height = e.height;
    });
    function setProjects(list) { projects = (Array.isArray(list) ? list : (list && list.projects) || []).filter(function (p) { return p && p.id; }); }
    setProjects(opts.projects);
    return { open: open, close: close, bind: bind, setProjects: setProjects, isOpen: function () { return isOpen; }, mediaList: mediaList, destroy: function () { document.removeEventListener('keydown', onKey, true); shell.remove(); dim.remove(); } };
  }
  return { create: create, mediaList: mediaList };
});
