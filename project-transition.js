/* project-transition.js  (v2: expanding preview)
   Click a project card: the page dims and blurs behind it, and the card itself
   grows (not full screen) into a centered preview box with the details.
   Close (Back, Esc, click outside): content fades, the box shrinks back into
   its card, the dim fades out. Plain JavaScript, no libraries.
   Creates window.ProjectTransition. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ProjectTransition = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var EASE = 'cubic-bezier(.2,.8,.2,1)';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function rectOf(n) { var r = n.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; }
  function px(r) { return { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }; }
  function wait(a) { return a && a.finished ? a.finished.catch(function () {}) : Promise.resolve(); }
  function imageReady(im) {
    if (!im || !im.getAttribute('src')) return Promise.resolve();
    var loaded = im.complete && im.naturalWidth
      ? Promise.resolve()
      : new Promise(function (res) {
        var t = setTimeout(res, 1500);
        im.addEventListener('load', function () { clearTimeout(t); res(); }, { once: true });
        im.addEventListener('error', function () { clearTimeout(t); res(); }, { once: true });
      });
    return loaded.then(function () {
      return im.decode ? im.decode().catch(function () {}) : null;
    });
  }
  function letters(node, text) {
    node.textContent = '';
    String(text).split('').forEach(function (ch, k) { var i = document.createElement('i'); i.textContent = ch === ' ' ? ' ' : ch; i.style.setProperty('--i', k); node.appendChild(i); });
  }

  function create(opts) {
    opts = opts || {};
    var cfg = {
      root: opts.root || document.body,
      cardFor: opts.cardFor || null,
      bounds: opts.bounds || null,
      render: opts.render || null,
      onBack: opts.onBack || null,
      onChange: opts.onChange || null,
      maxWidth: opts.maxWidth || 720,
      duration: opts.duration || 460
    };
    var projects = [], cur = null, isOpen = false, busy = false, returnFocus = null;

    var dim = el('div', 'pv-dim');
    var pv = el('div', 'pv');
    pv.setAttribute('role', 'dialog'); pv.setAttribute('aria-modal', 'true'); pv.setAttribute('aria-hidden', 'true'); pv.tabIndex = -1;
    var sc = el('div', 'pv-scroll');
    var imgBox = el('div', 'pv-img');
    var track = el('div', 'pv-track');
    imgBox.appendChild(track);
    var prevBtn = null, nextBtn = null;
    var slides = [], index = 0;
    prevBtn = el('button', 'pv-arrow pv-prev');
    prevBtn.type = 'button';
    prevBtn.setAttribute('aria-label', 'Previous picture');
    prevBtn.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
    prevBtn.addEventListener('click', function () { stepMedia(-1); });
    nextBtn = el('button', 'pv-arrow pv-next');
    nextBtn.type = 'button';
    nextBtn.setAttribute('aria-label', 'Next picture');
    nextBtn.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
    nextBtn.addEventListener('click', function () { stepMedia(1); });
    imgBox.appendChild(prevBtn);
    imgBox.appendChild(nextBtn);
    var body = el('div', 'pv-body');
    sc.appendChild(imgBox); sc.appendChild(body); pv.appendChild(sc);
    cfg.root.appendChild(dim); cfg.root.appendChild(pv);

    function dur(ms) { return reduced() ? 0 : ms; }
    function emit(name) { var i = cur ? cur.i : -1; document.dispatchEvent(new CustomEvent(name, { detail: { index: i, project: projects[i] || null } })); }
    function indexOf(ref) {
      if (typeof ref === 'number') return ref >= 0 && ref < projects.length ? ref : -1;
      for (var k = 0; k < projects.length; k++) if (projects[k].id === ref) return k;
      return -1;
    }
    function requestBack() { if (cfg.onBack) cfg.onBack(); else close(); }

    /* ---- a real carousel: one .pv-slide per photo/video, on a moving track ---- */
    /* The list is ALWAYS [cover, ...everything else], no duplicates:
       the cover is the project picture (the one on the card). If a project has
       no cover we simply start with the first item of its gallery. */
    function mediaList(p, src) {
      var out = [];
      function known(u) {
        if (!u) return true;
        return out.some(function (x) { return x.src === u; });
      }
      if (src) out.push({ src: src, video: false });
      if (p.video && !known(p.video)) {
        out.push({ src: p.video, video: !p.videoEmbed, embed: !!p.videoEmbed });
      }
      (p.gallery || []).forEach(function (g) {
        if (!g || !g.src || known(g.src)) return;
        out.push({ src: g.src, video: !!g.video, embed: !!g.embed });
      });
      return out;
    }

    function slideMedia(sl) { return sl.querySelector('img, video, iframe'); }

    function buildSlides(list) {
      track.textContent = '';
      slides = [];
      list.forEach(function (item) {
        var sl = el('div', 'pv-slide');
        if (item.embed) {
          /* a wrapper with the project's own ratio; the player fills it exactly,
             so there is never a 16:9 letterbox or an empty band */
          var wrap = el('div', 'pv-embed');
          if (item.aspect) wrap.style.aspectRatio = String(item.aspect);
          var f = el('iframe');
          f.setAttribute('data-src', item.src);
          f.setAttribute('src', 'about:blank');
          f.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture');
          f.setAttribute('allowfullscreen', 'allowfullscreen');
          f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
          f.setAttribute('title', (cur && cur.title) || 'Video');
          wrap.appendChild(f);
          sl.appendChild(wrap);
        } else if (item.video) {
          var v = el('video', 'pv-video');
          v.src = item.src; v.controls = true; v.playsInline = true; v.preload = 'metadata';
          sl.appendChild(v);
        } else if (item.src) {
          var im = el('img');
          im.src = item.src;
          im.alt = '';
          im.addEventListener('load', function () {
            applyEmbedRatio();
            /* NEVER measure while the sheet is still opening: the width is
               animating, so offsetHeight returns a transient height and the
               picture area stays too short (that was the caption sitting high
               with dead space under it, until you changed the picture). */
            if (slides[index] === sl && !busy) syncHeight(false);
          });
          sl.appendChild(im);
        }
        track.appendChild(sl);
        slides.push(sl);
      });
      applyEmbedRatio();
      var multi = list.length > 1;
      if (prevBtn) prevBtn.hidden = !multi;
      if (nextBtn) nextBtn.hidden = !multi;
    }

    /* only the slide you can see keeps a loaded player */
    function activateVideo(i) {
      for (var k = 0; k < slides.length; k++) {
        var f = slides[k].querySelector('iframe');
        if (!f) continue;
        var want = k === i ? (f.getAttribute('data-src') || 'about:blank') : 'about:blank';
        if (f.getAttribute('src') !== want) f.setAttribute('src', want);
      }
    }
    function blankEmbeds() {
      for (var k = 0; k < slides.length; k++) {
        var f = slides[k].querySelector('iframe');
        if (f) f.setAttribute('src', 'about:blank');
      }
    }

    /* the media area is exactly as tall as the picture: the box takes the
       picture's shape instead of framing it */
    function fitMedia() {
      imgBox.style.removeProperty('--pv-media-h');
      syncHeight(false);
    }

    function syncHeight(animate) {
      var sl = slides[index];
      if (!sl) return;
      var hh = sl.offsetHeight;
      if (!hh) return;
      var anim = animate !== false && !reduced();
      imgBox.style.transition = anim ? 'height .45s cubic-bezier(.75, 0, .2, 1)' : 'none';
      imgBox.style.height = hh + 'px';
      if (!anim) void imgBox.offsetWidth;
    }

    function showMedia(i, animate) {
      var n = slides.length;
      if (!n) return;
      i = Math.max(0, Math.min(n - 1, i));
      var anim = animate !== false && !reduced();
      track.style.transition = anim ? '' : 'none';
      track.style.transform = 'translateX(' + (-100 * i) + '%)';
      index = i;
      if (cur) cur.mi = i;
      activateVideo(i);
      syncHeight(anim);
      if (!anim) { void track.offsetWidth; track.style.transition = ''; }
    }

    function stepMedia(d) {
      var n = slides.length;
      if (n < 2) return;
      showMedia((index + d + n) % n, true);
    }

    /* the project's own shape: the first picture that has loaded wins */
    function projectRatio() {
      for (var k = 0; k < slides.length; k++) {
        var im = slides[k].querySelector('img');
        if (im && im.naturalWidth && im.naturalHeight) return im.naturalWidth / im.naturalHeight;
      }
      return 0;
    }
    function applyEmbedRatio() {
      var r = projectRatio();
      for (var k = 0; k < slides.length; k++) {
        var w = slides[k].querySelector('.pv-embed');
        if (!w || w.style.aspectRatio) continue;
        w.style.aspectRatio = String(r || 16 / 9);
      }
    }

    function firstReady() {
      var sl = slides[0];
      var m = sl && sl.querySelector('img');
      return m ? imageReady(m) : Promise.resolve();
    }

    /* swipe left/right on the photo area (phones) */
    var swX = 0, swY = 0, swOn = false;
    imgBox.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      swX = e.clientX; swY = e.clientY; swOn = true;
    });
    imgBox.addEventListener('pointerup', function (e) {
      if (!swOn) return;
      swOn = false;
      var dx = e.clientX - swX, dy = e.clientY - swY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) stepMedia(dx < 0 ? 1 : -1);
    });

    function hexRgb(hex) {
      if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return null;
      return parseInt(hex.slice(1, 3), 16) + ', ' + parseInt(hex.slice(3, 5), 16) + ', ' + parseInt(hex.slice(5, 7), 16);
    }
    function contrastInk(hex) {
      if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return '';
      var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#111111' : '#ffffff';
    }
    function setVar(node, name, val) {
      if (val) node.style.setProperty(name, val);
      else node.style.removeProperty(name);
    }
    function applyProjectColors(p) {
      var c = (p && p.colors) || {};
      var bgContrast = contrastInk(c.bg);
      var autoInk = '';
      if (bgContrast === '#111111') autoInk = '#111111';
      else if (bgContrast === '#ffffff') {
        var curInk = '';
        try { curInk = getComputedStyle(pv).getPropertyValue('--pt-ink').trim(); } catch (e) {}
        if (contrastInk(curInk) === '#ffffff') autoInk = '#ffffff';
      }
      setVar(pv, '--pv-bg', c.bg);
      setVar(pv, '--pv-media-bg', c.mediaBg);
      setVar(pv, '--pv-border', c.border || autoInk);
      setVar(pv, '--pv-sh', c.shadow);
      setVar(pv, '--pv-title-fg', c.titleFg || autoInk);
      setVar(pv, '--pv-desc-fg', c.descFg || (bgContrast === '#111111' ? '#4a4a4a' : ''));
      setVar(pv, '--pv-meta-fg', c.metaFg || (bgContrast === '#111111' ? '#555555' : ''));

      var closeAutoFg = !c.closeFg && c.closeBg ? contrastInk(c.closeBg) : '';
      setVar(pv, '--pv-close-bg', c.closeBg);
      setVar(pv, '--pv-close-fg', c.closeFg || closeAutoFg);
      setVar(pv, '--pv-close-bd', c.closeBorder);

      var nextAutoFg = !c.nextFg && c.nextBg ? contrastInk(c.nextBg) : '';
      setVar(pv, '--pv-next-bg', c.nextBg);
      setVar(pv, '--pv-next-fg', c.nextFg || nextAutoFg);
      setVar(pv, '--pv-next-bd', c.nextBorder);

      var arrowAutoFg = !c.arrowFg && c.arrowBg ? contrastInk(c.arrowBg) : '';
      setVar(pv, '--pv-arrow-bg', c.arrowBg);
      setVar(pv, '--pv-arrow-fg', c.arrowFg || arrowAutoFg);
      setVar(pv, '--pv-arrow-bd', c.arrowBorder);

      var dimRgb = hexRgb(c.dimBg);
      setVar(dim, '--pv-dim-bg', dimRgb ? 'rgba(' + dimRgb + ', .72)' : '');
    }
    function mediaKey(list) {
      return (list || []).map(function (m) {
        return [m.src || '', m.video ? 1 : 0, m.embed ? 1 : 0, m.aspect || 0].join('|');
      }).join('\n');
    }

    function fill(i) {
      var p = projects[i], card = cur && cur.card, ci = card && card.querySelector('img');
      var src = p.img || (ci && ci.getAttribute('src')) || '';
      applyProjectColors(p);
      cur.media = mediaList(p, src);
      cur.mediaKey = mediaKey(cur.media);
      cur.title = p.title || 'Video';
      cur.titleText = p.title || '';
      cur.metaText = p.meta || '';
      cur.descText = p.description || '';
      cur.totalCount = projects.length;
      buildSlides(cur.media);
      index = 0; cur.mi = 0;
      showMedia(0, false);
      body.textContent = '';
      if (cfg.render) cfg.render(body, p, i, projects.length);
      else {
        body.appendChild(el('div', 'pv-eyebrow pv-in', ['PROJECT ' + pad(i + 1) + ' / ' + pad(projects.length), p.meta].filter(Boolean).join('  \u00b7  ')));
        var h = el('h2', 'pv-title pv-in'); letters(h, p.title || ''); body.appendChild(h);
        if (p.description) body.appendChild(el('p', 'pv-desc pv-in', p.description));
        if ((p.facts || []).length) {
          var fw = el('div', 'pv-facts pv-in');
          p.facts.forEach(function (f) { var d = el('div', 'pv-fact'); d.appendChild(el('b', null, f.label)); d.appendChild(el('span', null, f.value)); fw.appendChild(d); });
          body.appendChild(fw);
        }
        var nav = el('div', 'pv-nav pv-in');
        var closeBtn = el('button', 'pv-btn pv-close', 'Close');
        closeBtn.type = 'button';
        closeBtn.addEventListener('click', requestBack);
        nav.appendChild(closeBtn);
        if (projects.length > 1) {
          var nx = el('button', 'pv-btn pv-next', 'Next \u2192');
          nx.type = 'button';
          nx.addEventListener('click', function () { go(1); });
          nav.appendChild(nx);
        }
        body.appendChild(nav);
      }
      [].forEach.call(body.querySelectorAll('.pv-in'), function (n, k) { n.style.setProperty('--n', k); });
      pv.setAttribute('aria-label', p.title || 'Project');
    }

    /* final centered box: measured at the final width so the height fits the content */
    function target() {
      var b = cfg.bounds ? cfg.bounds() : null;
      var bx = b ? b.left : 0, by = b ? b.top : 0;
      var bw = b ? b.width : window.innerWidth, bh = b ? b.height : window.innerHeight;
      var m = bw < 560 ? 12 : 24;
      var w = Math.min(cfg.maxWidth, Math.max(220, bw - m * 2 - 12));
      pv.style.left = '0px'; pv.style.top = '0px'; pv.style.width = w + 'px'; pv.style.height = 'auto';
      imgBox.style.transition = 'none';
      /* the media area is the height of the slide you are about to see (not the
         tallest one), measured at the final width — so the box opens at exactly
         the right size and nothing moves when the animation lands */
      var firstSlide = slides[index];
      imgBox.style.height = firstSlide && firstSlide.offsetHeight ? firstSlide.offsetHeight + 'px' : '';
      sc.style.position = 'relative';
      var natural = sc.offsetHeight + 4;
      sc.style.position = '';
      var h = Math.min(natural, Math.max(200, bh - m * 2 - 12));
      return { left: Math.round(bx + (bw - w - 12) / 2), top: Math.round(by + (bh - h - 12) / 2), width: w, height: h };
    }
    function playIn() {
      body.classList.add('show');
      pv.classList.remove('pv-play'); void pv.offsetWidth; pv.classList.add('pv-play');
      clearTimeout(playIn.t); playIn.t = setTimeout(function () { pv.classList.remove('pv-play'); }, 1500);
    }
    function hideCard(c, v) { if (c) c.style.visibility = v ? 'hidden' : ''; }

    /* ---------- open / close ----------
       The shell's own rectangle is interpolated (top/left/width/height) from the
       clicked card's exact border box to the final settled box and back. The
       media inside is never scaled, stretched or re-fitted: it is laid out at
       its true natural ratio, so every frame keeps the real aspect.
       One curve for both directions. */

    var EASE_MS = 400;
    var EASE_CURVE = 'cubic-bezier(0.16, 1, 0.3, 1)';

    /* inner controls (divider, footer, arrows, buttons) are hidden while the
       shell moves and fade in/out on their own 180ms opacity transition */
    function uiHidden(pv, on) {
      pv.classList.toggle('morphing', !!on);
    }

    function rectKf(r) { return { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }; }

    async function open(ref, srcEl) {
      if (busy || isOpen) return Promise.resolve(false);
      var i = indexOf(ref); if (i < 0) return Promise.resolve(false);
      busy = true;
      var card = srcEl || (cfg.cardFor ? cfg.cardFor(i) : null);
      cur = { i: i, card: card, id: projects[i] && projects[i].id };
      returnFocus = document.activeElement;

      /* 1. build the content and settle the layout ONCE, at final size */
      fill(i);
      sc.scrollTop = 0;
      body.classList.remove('show');
      await firstReady();

      var to = target();                        /* the true settled box (Last) */
      var from = card ? rectOf(card) : { left: to.left + to.width / 2, top: to.top + to.height / 2, width: 0, height: 0 };

      /* the footer keeps its natural height for the whole morph */
      body.style.height = body.offsetHeight + 'px';

      pv.classList.add('on');
      uiHidden(pv, true);
      pv.setAttribute('aria-hidden', 'false');
      dim.classList.add('on', 'pv-anim');
      sc.style.overflowY = 'hidden';

      /* park the shell on the card, then run the one and only animation */
      pv.style.left = to.left + 'px';
      pv.style.top = to.top + 'px';
      pv.style.width = to.width + 'px';
      pv.style.height = to.height + 'px';
      hideCard(card, true);
      emit('pt:open');

      var T = dur(EASE_MS);
      var a1 = pv.animate([rectKf(from), rectKf(to)], { duration: T, easing: EASE_CURVE, fill: 'both' });
      var a2 = dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T, easing: 'linear', fill: 'both' });

      /* 2. at ~70% the inner UI is revealed on its own opacity transition */
      var reveal = setTimeout(function () {
        if (!isOpen && !busy) return;
        uiHidden(pv, false);
        body.classList.add('show');
      }, Math.round(T * 0.7));

      await wait(a1);
      clearTimeout(reveal);
      a1.cancel(); a2.cancel();
      dim.classList.remove('pv-anim'); dim.style.opacity = 1;
      pv.style.left = to.left + 'px'; pv.style.top = to.top + 'px';
      pv.style.width = to.width + 'px'; pv.style.height = to.height + 'px';
      sc.style.overflowY = '';
      uiHidden(pv, false);
      body.classList.add('show');
      body.style.height = '';
      busy = false; isOpen = true;
      try { (pv.querySelector('.pv-back') || pv).focus({ preventScroll: true }); } catch (x) {}
      emit('pt:opened');
      return true;
    }

    function close() {
      if (!isOpen || busy) return Promise.resolve(false);
      busy = true; emit('pt:close');

      /* the inner UI fades out over its 180ms transition while the shell is
         still whole, and the footer keeps its height so nothing collapses */
      pv.classList.add('closing');
      /* the caption stays on screen while the sheet shrinks: hiding it first
         left a black band inside the box for half the close */
      body.style.height = body.offsetHeight + 'px';

      if (index !== 0 && !reduced()) {
        showMedia(0, true);
        return new Promise(function (r) { setTimeout(r, 470); }).then(runClose);
      }
      showMedia(0, false);
      return runClose();
    }

    function runClose() {
      sc.style.overflowY = 'hidden';
      var card = cur && cur.card;
      var T = dur(EASE_MS);
      var from = rectOf(pv);                    /* the settled box, right now */
      /* fresh measurement: the page may have scrolled since the open */
      var to = card && card.isConnected ? rectOf(card) : null;

      var a1 = to ? pv.animate([rectKf(from), rectKf(to)], { duration: T, easing: EASE_CURVE, fill: 'both' })
                  : pv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: T, easing: 'linear', fill: 'both' });
      var a2 = dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: T, easing: 'linear', fill: 'both' });

      return Promise.all([wait(a1), wait(a2)]).then(function () {
        /* hide first, then release: cancelling while still visible flashed the
           box back to full size for one frame */
        pv.classList.remove('on', 'closing');
        uiHidden(pv, false);
        /* the card comes back in the same frame the sheet goes, and the dim
           goes with it, so there is no black gap between the two */
        hideCard(card, false);
        dim.classList.remove('on', 'pv-anim');
        dim.style.opacity = 0;
        dim.style.removeProperty('--pv-dim-bg');
        pv.style.left = to ? to.left + 'px' : '';
        pv.style.top = to ? to.top + 'px' : '';
        pv.style.width = to ? to.width + 'px' : '';
        pv.style.height = to ? to.height + 'px' : '';
        a1.cancel(); a2.cancel();
        body.style.height = '';
        sc.scrollTop = 0;
        blankEmbeds();
        sc.style.overflowY = '';
        pv.setAttribute('aria-hidden', 'true');
        busy = false; isOpen = false;
        var fx = card || returnFocus;
        try { if (fx && fx.focus) fx.focus({ preventScroll: true }); } catch (x) {}
        emit('pt:closed');
        cur = null;
        return true;
      });
    }

    /* next / previous project: same box, new content, short crossfade */
    function go(delta) {
      if (!isOpen || busy || projects.length < 2) return Promise.resolve(false);
      busy = true;
      var i = (cur.i + delta + projects.length) % projects.length;
      var fo = body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur(110), easing: 'linear', fill: 'forwards' });
      return wait(fo).then(function () {
        hideCard(cur.card, false);
        cur.i = i;
        cur.card = cfg.cardFor ? cfg.cardFor(i) : null;
        hideCard(cur.card, true);
        body.style.height = body.offsetHeight + 'px';
        body.classList.remove('show');
        fo.cancel();
        fill(i);
        sc.scrollTop = 0;
        return firstReady().then(function () {
          var to = target();
          pv.style.transition = 'none';
          pv.style.left = to.left + 'px';
          pv.style.top = to.top + 'px';
          pv.style.width = to.width + 'px';
          pv.style.height = to.height + 'px';
          void pv.offsetWidth;
          body.style.height = '';
          busy = false;
          playIn();
          emit('pt:change');
          if (cfg.onChange) cfg.onChange(projects[i], i);
          try { (pv.querySelector('.pv-next') || pv.querySelector('.pv-back')).focus({ preventScroll: true }); } catch (x) {}
          return true;
        });
      });
    }

    function bind(cards, opt) {
      [].forEach.call(cards, function (c, i) {
        if (c._ptClick) { c.removeEventListener('click', c._ptClick); c.removeEventListener('keydown', c._ptKey); }
        c.setAttribute('data-pt-card', '');
        if (!c.hasAttribute('tabindex')) c.setAttribute('tabindex', '0');
        if (!c.hasAttribute('role')) c.setAttribute('role', 'button');
        c._ptClick = function (e) { e.preventDefault(); if (opt && opt.onRequestOpen) opt.onRequestOpen(i, c, e); else open(i, c); };
        c._ptKey = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.click(); } };
        c.addEventListener('click', c._ptClick); c.addEventListener('keydown', c._ptKey);
      });
    }
    function onKey(e) {
      if (!isOpen && !busy) return;
      var inUi = e.target && e.target.closest && e.target.closest('.chrome');
      var isField = e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (e.key === 'Escape') {
        if (document.querySelector('.sheet-back')) return;
        e.preventDefault(); e.stopImmediatePropagation(); if (!busy) requestBack();
      }
      else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && isOpen && !inUi && !isField) {
        e.stopImmediatePropagation(); if (!busy) stepMedia(e.key === 'ArrowRight' ? 1 : -1);
      }
      else if (e.key === 'Tab' && isOpen && !inUi) {
        var f = [].slice.call(pv.querySelectorAll('button, a[href], [tabindex="0"]')); if (!f.length) return;
        var a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    }
    function reposition() {
      if (!isOpen || busy) return;
      fitMedia();
      var e = px(target());
      pv.style.left = e.left; pv.style.top = e.top; pv.style.width = e.width; pv.style.height = e.height;
    }
    function syncLive() {
      if (!isOpen || busy || !cur) return;
      cur.card = cfg.cardFor ? cfg.cardFor(cur.i) : null;
      if (cur.card) hideCard(cur.card, true);
      var p = projects[cur.i];
      if (!p) { close(); return; }
      applyProjectColors(p);
      var ci = cur.card && cur.card.querySelector('img');
      var src = p.img || (ci && ci.getAttribute('src')) || '';
      var nextMedia = mediaList(p, src);
      var nextKey = mediaKey(nextMedia);
      var layoutDirty = false;
      if (nextKey !== cur.mediaKey) {
        cur.media = nextMedia;
        cur.mediaKey = nextKey;
        buildSlides(cur.media);
        showMedia(Math.min(index, Math.max(0, cur.media.length - 1)), false);
        layoutDirty = true;
      }
      if (!cfg.render) {
        var eb = body.querySelector('.pv-eyebrow');
        if (eb && ((p.meta || '') !== cur.metaText || projects.length !== cur.totalCount)) {
          cur.metaText = p.meta || '';
          cur.totalCount = projects.length;
          eb.textContent = ['PROJECT ' + pad(cur.i + 1) + ' / ' + pad(projects.length), p.meta].filter(Boolean).join('  \u00b7  ');
        }
        var ttl = body.querySelector('.pv-title');
        if (ttl && (p.title || '') !== cur.titleText) {
          cur.titleText = p.title || '';
          letters(ttl, p.title || '');
          pv.setAttribute('aria-label', p.title || 'Project');
          layoutDirty = true;
        }
        var nextDesc = p.description || '';
        if (nextDesc !== cur.descText) {
          cur.descText = nextDesc;
          var descEl = body.querySelector('.pv-desc');
          if (nextDesc) {
            if (!descEl) {
              descEl = el('p', 'pv-desc pv-in', nextDesc);
              var before = body.querySelector('.pv-facts') || body.querySelector('.pv-nav');
              if (before) body.insertBefore(descEl, before);
              else body.appendChild(descEl);
            } else {
              descEl.textContent = nextDesc;
            }
          } else if (descEl) {
            descEl.remove();
          }
          layoutDirty = true;
        }
        var nav = body.querySelector('.pv-nav');
        if (nav) {
          var nx = nav.querySelector('.pv-next');
          if (projects.length > 1 && !nx) {
            nx = el('button', 'pv-btn pv-next', 'Next \u2192');
            nx.type = 'button';
            nx.addEventListener('click', function () { go(1); });
            nav.appendChild(nx);
          } else if (projects.length <= 1 && nx) {
            nx.remove();
          }
        }
      }
      if (layoutDirty) reposition();
    }
    document.addEventListener('keydown', onKey, true);
    dim.addEventListener('click', function () { if (isOpen && !busy) requestBack(); });
    window.addEventListener('resize', reposition);

    function setProjects(list) { projects = (Array.isArray(list) ? list : (list && list.projects) || []).filter(function (p) { return p && p.id; }); }
    setProjects(opts.projects);
    var ready = Promise.resolve();
    if (opts.url) ready = fetch(opts.url).then(function (r) { return r.json(); }).then(setProjects);

    return {
      ready: ready, open: open, close: close, go: go, bind: bind, setProjects: setProjects,
      reposition: reposition, syncLive: syncLive,
      currentIndex: function () { return isOpen && cur ? cur.i : -1; },
      list: function () { return projects.slice(); }, isOpen: function () { return isOpen; },
      destroy: function () { document.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', reposition); pv.remove(); dim.remove(); }
    };
  }
  return { create: create };
});
