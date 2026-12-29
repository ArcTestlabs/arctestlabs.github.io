(function () {
  'use strict';

  var TRANSITIONS = [
    { key: 'pixel-morph', label: 'PIXEL MORPH', type: 'canvas' },
    { key: 'text-scatter', label: 'TEXT SCATTER', type: 'dom' },
    { key: 'wireframe-build', label: 'WIREFRAME BUILD', type: 'canvas' },
    { key: 'block-dissolve', label: 'BLOCK DISSOLVE', type: 'canvas' },
    { key: 'blast-doors', label: 'BLAST DOORS', type: 'dom' },
    { key: 'venetian-slices', label: 'VENETIAN SLICES', type: 'dom' },
    { key: 'deck-slam', label: 'DECK SLAM', type: 'dom' },
    { key: 'crt-snap', label: 'CRT SNAP', type: 'dom' },
    { key: 'terminal-decode', label: 'TERMINAL DECODE', type: 'dom' },
    { key: 'noi-blocks', label: 'NOI BLOCKS', type: 'canvas' },
    { key: 'stack-cards', label: 'STACK CARDS', type: 'stack' },
    { key: 'vertical-stack', label: 'VERTICAL STACK', type: 'scroll' }
  ];

  var VALID_KEYS = {};
  for (var i = 0; i < TRANSITIONS.length; i++) VALID_KEYS[TRANSITIONS[i].key] = 1;

  var DEFAULT_TRANSITION = 'stack-cards';
  var DEFAULT_DURATION = 900;
  var DEFAULT_COLOR = '#0066ff';
  var DEFAULT_COLS = 20;
  var GLYPHS = '#=/[]01+*X<>-_|\\';

  var canvas = null;
  var ctx = null;
  var fxLayer = null;
  var activeRaf = 0;
  var activeTimers = [];
  var activeCleanupFns = [];
  var activeRunId = 0;
  var isRunning = false;
  var currentTransition = DEFAULT_TRANSITION;
  var currentDuration = DEFAULT_DURATION;
  var currentColor = DEFAULT_COLOR;
  var currentCols = DEFAULT_COLS;
  var stageWheelBound = false;
  var stageWheelAccum = 0;
  var stageWheelTimer = 0;
  var stageTouchY = null;
  var stageTouchX = null;

  function clamp(v, fallback, min, max) {
    var n = Number(v);
    if (!isFinite(n)) n = fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normKey(k) {
    var s = String(k || '').trim();
    return VALID_KEYS[s] ? s : DEFAULT_TRANSITION;
  }

  function normDur(ms) {
    return Math.round(clamp(ms, DEFAULT_DURATION, 350, 1800));
  }

  function normColor(c) {
    var s = String(c || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(s)) {
      return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
    }
    return DEFAULT_COLOR;
  }

  function normCols(n) {
    return Math.round(clamp(n, DEFAULT_COLS, 12, 30));
  }

  function hexToRgb(hex) {
    var h = normColor(hex).slice(1);
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16)
    };
  }

  function noiHash(a, b, seed) {
    var x = Math.sin((a + 1) * 127.1 + (b + 1) * 311.7 + seed * 74.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function computeResponsiveCols(width, requestedCols) {
    var base = normCols(requestedCols);
    if (width < 600) {
      return Math.max(6, Math.min(12, Math.round(base * 0.4)));
    }
    if (width < 1024) {
      return Math.max(8, Math.min(18, Math.round(base * 0.6)));
    }
    return base;
  }

  function reducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInCubic(t) { return t * t * t; }
  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
  function easeOutQuart(t) { return 1 - Math.pow(1 - t, 4); }
  function easeInOutQuart(t) {
    return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
  }

  function getPreviewBounds() {
    var vw = window.innerWidth || 1280;
    var vh = window.innerHeight || 720;
    var left = 0;
    var top = 0;
    var right = vw;
    var bottom = vh;
    if (document.documentElement.classList.contains('editing')) {
      var bar = document.querySelector('.bar');
      if (bar) {
        var br = bar.getBoundingClientRect();
        if (br.height > 0 && br.bottom < vh * 0.4) top = Math.max(top, Math.round(br.bottom));
      }
      var insp = document.querySelector('.insp');
      if (insp && !insp.classList.contains('min')) {
        var ir = insp.getBoundingClientRect();
        if (ir.width > 120 && ir.left > vw * 0.35 && ir.height > vh * 0.5) {
          right = Math.min(right, Math.round(ir.left));
        } else if (ir.width > vw * 0.5 && ir.top > vh * 0.3) {
          bottom = Math.min(bottom, Math.round(ir.top));
        }
      }
    }
    var w = Math.max(240, right - left);
    var h = Math.max(240, bottom - top);
    return { left: left, top: top, width: w, height: h, right: left + w, bottom: top + h };
  }

  function ensureCanvas() {
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'ht-canvas';
      canvas.className = 'ht-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:900;display:none;';
      document.body.appendChild(canvas);
      ctx = canvas.getContext('2d');
    }
    var bounds = getPreviewBounds();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.style.left = bounds.left + 'px';
    canvas.style.top = bounds.top + 'px';
    canvas.style.width = bounds.width + 'px';
    canvas.style.height = bounds.height + 'px';
    var pw = Math.round(bounds.width * dpr);
    var ph = Math.round(bounds.height * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, bounds.width, bounds.height);
    }
    canvas.style.display = 'block';
    return { canvas: canvas, ctx: ctx, bounds: bounds, dpr: dpr };
  }

  function ensureFxLayer() {
    if (!fxLayer) {
      fxLayer = document.createElement('div');
      fxLayer.id = 'ht-fx-layer';
      fxLayer.className = 'ht-fx-layer';
      fxLayer.setAttribute('aria-hidden', 'true');
      fxLayer.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:900;overflow:hidden;display:none;';
      document.body.appendChild(fxLayer);
    }
    var bounds = getPreviewBounds();
    fxLayer.style.left = bounds.left + 'px';
    fxLayer.style.top = bounds.top + 'px';
    fxLayer.style.width = bounds.width + 'px';
    fxLayer.style.height = bounds.height + 'px';
    fxLayer.textContent = '';
    fxLayer.style.display = 'block';
    return { el: fxLayer, bounds: bounds };
  }

  function addTimer(fn, ms) {
    var id = setTimeout(fn, ms);
    activeTimers.push(id);
    return id;
  }

  function onCleanup(fn) {
    if (typeof fn === 'function') activeCleanupFns.push(fn);
  }

  function cancelActive() {
    activeRunId++;
    if (activeRaf) {
      cancelAnimationFrame(activeRaf);
      activeRaf = 0;
    }
    for (var i = 0; i < activeTimers.length; i++) clearTimeout(activeTimers[i]);
    activeTimers.length = 0;
    for (var j = activeCleanupFns.length - 1; j >= 0; j--) {
      try { activeCleanupFns[j](); } catch (e) {}
    }
    activeCleanupFns.length = 0;
    if (canvas) {
      if (ctx) {
        try { ctx.clearRect(0, 0, canvas.width, canvas.height); } catch (e) {}
      }
      canvas.style.display = 'none';
    }
    if (fxLayer) {
      fxLayer.textContent = '';
      fxLayer.style.display = 'none';
    }
    isRunning = false;
    var view = document.getElementById('view-choose');
    if (view) view.classList.remove('ht-is-transitioning');
  }

  function getRefs() {
    var view = document.getElementById('view-choose');
    var land = document.querySelector('#view-choose .land');
    var s1 = document.querySelector('#view-choose .ld-hero-band');
    var s2 = document.querySelector('#view-choose .ld-screen2');
    var titleEl = document.querySelector('#view-choose .ld-hero-title');
    var doors = s2 ? Array.prototype.slice.call(s2.querySelectorAll('.ld-card')) : [];
    var peek = s2 ? s2.querySelector('.ld-peek-tray') : null;
    return { view: view, land: land, s1: s1, s2: s2, titleEl: titleEl, doors: doors, peek: peek };
  }

  function applyModeToDOM() {
    var refs = getRefs();
    var mode = (currentTransition === 'vertical-stack' || currentTransition === 'stack-cards') ? 'stack' : 'stage';
    if (refs.view) {
      refs.view.setAttribute('data-hero-mode', mode);
      refs.view.setAttribute('data-hero-transition', currentTransition);
    }
    if (refs.land) {
      refs.land.setAttribute('data-hero-mode', mode);
      refs.land.setAttribute('data-hero-transition', currentTransition);
    }
    if (mode === 'stage' && !document.documentElement.classList.contains('editing')) {
      var sc = document.querySelector('#view-choose > .view-scroll');
      if (sc) {
        if (sc.__lenis) {
          try { sc.__lenis.scrollTo(0, { immediate: true, force: true }); } catch (e) {}
        }
        sc.scrollTop = 0;
      }
    }
  }

  function showOnlyScreen(target) {
    var refs = getRefs();
    var t = target === 1 ? 1 : 2;
    if (refs.view) refs.view.setAttribute('data-screen', String(t));
    if (refs.land) refs.land.setAttribute('data-screen', String(t));
  }

  function clearInlineStyles(el, props) {
    if (!el) return;
    for (var i = 0; i < props.length; i++) {
      el.style[props[i]] = '';
    }
  }

  function rectInBounds(el, bounds) {
    if (!el) return null;
    var r = el.getBoundingClientRect();
    if (!r || r.width < 2 || r.height < 2) return null;
    return {
      x: r.left - bounds.left,
      y: r.top - bounds.top,
      w: r.width,
      h: r.height
    };
  }

  function getDoorRects(refs, bounds) {
    var out = [];
    for (var i = 0; i < refs.doors.length; i++) {
      var rr = rectInBounds(refs.doors[i], bounds);
      if (rr && rr.y + rr.h > 8 && rr.y < bounds.height * 0.88) out.push(rr);
    }
    if (refs.peek) {
      var pr = rectInBounds(refs.peek, bounds);
      if (pr && pr.y + pr.h > 8 && pr.y < bounds.height * 0.96) out.push(pr);
    }
    if (!out.length) {
      var padX = Math.round(bounds.width * 0.055);
      var gap = Math.round(Math.min(28, bounds.width * 0.022));
      var usableW = bounds.width - padX * 2;
      var halfW = (usableW - gap) / 2;
      var topY = Math.round(bounds.height * 0.14);
      var topH = Math.round(bounds.height * 0.48);
      var shopY = topY + topH + Math.round(gap * 0.95);
      var shopH = Math.round(bounds.height * 0.16);
      out.push({ x: padX, y: topY, w: halfW, h: topH });
      out.push({ x: padX + halfW + gap, y: topY, w: halfW, h: topH });
      out.push({ x: padX, y: shopY, w: usableW, h: shopH });
    }
    return out;
  }

  function sampleHeroTextPoints(titleEl, bounds, maxPoints) {
    var pts = [];
    if (!titleEl) return pts;
    var r = rectInBounds(titleEl, bounds);
    if (!r) return pts;
    var txt = (titleEl.textContent || 'BUILT IN THE DARK.').replace(/\s+/g, ' ').trim();
    if (!txt) txt = 'BUILT IN THE DARK.';

    var cs;
    try { cs = getComputedStyle(titleEl); } catch (e) { cs = null; }
    var off = document.createElement('canvas');
    var padX = 12;
    var padY = 12;
    var ow = Math.max(80, Math.min(1800, Math.round(r.w + padX * 2)));
    var oh = Math.max(60, Math.min(900, Math.round(r.h + padY * 2)));
    off.width = ow;
    off.height = oh;
    var octx = off.getContext('2d');
    if (!octx) return pts;

    var fontSize = cs ? (parseFloat(cs.fontSize) || 96) : 96;
    var fontFamily = cs ? cs.fontFamily : '"Edit Undo", "Silkscreen", monospace';
    var lineH = cs ? (parseFloat(cs.lineHeight) || fontSize * 0.92) : fontSize * 0.92;
    octx.fillStyle = '#d9d9d9';
    octx.textBaseline = 'top';
    octx.font = '400 ' + fontSize + 'px ' + fontFamily;

    // Wrap words matching rendered width
    var words = txt.split(' ');
    var lines = [];
    var line = '';
    for (var wi = 0; wi < words.length; wi++) {
      var test = line ? (line + ' ' + words[wi]) : words[wi];
      if (octx.measureText(test).width > r.w + 8 && line) {
        lines.push(line);
        line = words[wi];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);

    var yCursor = padY;
    for (var li = 0; li < lines.length; li++) {
      octx.fillText(lines[li], padX, yCursor);
      yCursor += lineH;
    }

    var img;
    try { img = octx.getImageData(0, 0, ow, oh).data; } catch (e) { img = null; }
    if (!img) return pts;

    var step = Math.max(4, Math.round(Math.sqrt((ow * oh) / (maxPoints * 5.6))));
    var candidates = [];
    for (var y = 0; y < oh; y += step) {
      for (var x = 0; x < ow; x += step) {
        var idx = (y * ow + x) * 4 + 3;
        if (img[idx] > 100) {
          candidates.push({ x: r.x + x - padX, y: r.y + y - padY });
        }
      }
    }
    if (!candidates.length) {
      var cols = Math.min(28, Math.max(12, Math.floor(r.w / 18)));
      var rows = Math.min(10, Math.max(4, Math.floor(r.h / 18)));
      for (var ry = 0; ry < rows; ry++) {
        for (var rx = 0; rx < cols; rx++) {
          candidates.push({
            x: r.x + (rx + 0.5) * (r.w / cols),
            y: r.y + (ry + 0.5) * (r.h / rows)
          });
        }
      }
    }
    // Evenly subsample up to maxPoints
    if (candidates.length > maxPoints) {
      var stride = candidates.length / maxPoints;
      for (var ci = 0; ci < maxPoints; ci++) {
        pts.push(candidates[Math.floor(ci * stride)]);
      }
    } else {
      pts = candidates;
    }
    return pts;
  }

  function sampleDoorTargets(doorRects, count) {
    var out = [];
    if (!doorRects.length || count <= 0) return out;
    var totalWeight = 0;
    var weights = doorRects.map(function (r) {
      var perim = (r.w + r.h) * 2;
      var area = r.w * r.h;
      var wt = perim * 0.55 + Math.sqrt(area) * 1.4;
      totalWeight += wt;
      return wt;
    });
    var assigned = 0;
    for (var di = 0; di < doorRects.length; di++) {
      var r = doorRects[di];
      var n = (di === doorRects.length - 1)
        ? Math.max(8, count - assigned)
        : Math.max(8, Math.round((weights[di] / totalWeight) * count));
      assigned += n;
      var edgeN = Math.round(n * 0.62);
      var fillN = n - edgeN;
      for (var ei = 0; ei < edgeN; ei++) {
        var frac = ei / Math.max(1, edgeN);
        var per = frac * (2 * r.w + 2 * r.h);
        var tx, ty;
        if (per < r.w) { tx = r.x + per; ty = r.y; }
        else if (per < r.w + r.h) { tx = r.x + r.w; ty = r.y + (per - r.w); }
        else if (per < 2 * r.w + r.h) { tx = r.x + r.w - (per - r.w - r.h); ty = r.y + r.h; }
        else { tx = r.x; ty = r.y + r.h - (per - 2 * r.w - r.h); }
        out.push({ x: tx, y: ty, edge: true });
      }
      var cols = Math.max(3, Math.round(Math.sqrt(fillN * (r.w / Math.max(1, r.h)))));
      var rows = Math.max(2, Math.ceil(fillN / cols));
      var placed = 0;
      for (var ry = 0; ry < rows && placed < fillN; ry++) {
        for (var rx = 0; rx < cols && placed < fillN; rx++) {
          out.push({
            x: r.x + 12 + (rx + 0.5) * Math.max(1, r.w - 24) / cols,
            y: r.y + 12 + (ry + 0.5) * Math.max(1, r.h - 24) / rows,
            edge: false
          });
          placed++;
        }
      }
    }
    return out.slice(0, count);
  }

  function runRafLoop(runId, duration, onFrame, onDone) {
    var t0 = performance.now ? performance.now() : Date.now();
    function step(now) {
      if (runId !== activeRunId) return;
      var cur = now || Date.now();
      var p = Math.min(1, (cur - t0) / duration);
      onFrame(p);
      if (p < 1) {
        activeRaf = requestAnimationFrame(step);
      } else {
        activeRaf = 0;
        onDone();
      }
    }
    activeRaf = requestAnimationFrame(step);
  }

  function cloneHeaderSnapshot(sourceEl, bounds, bg) {
    var clone = sourceEl.cloneNode(true);
    clone.style.position = 'absolute';
    clone.style.left = '0';
    clone.style.top = '0';
    clone.style.width = bounds.width + 'px';
    clone.style.height = bounds.height + 'px';
    clone.style.margin = '0';
    clone.style.background = bg || '#0e0e0e';
    clone.style.pointerEvents = 'none';
    clone.style.opacity = '1';
    clone.style.visibility = 'visible';
    clone.style.transform = 'none';
    return clone;
  }

  function prepareEditStageMeasure(refs, target) {
    // In edit mode, screens are stacked vertically; we still measure real rects accurately
    // by positioning the fx layer over the visible preview frame.
    if (!document.documentElement.classList.contains('editing')) return function () {};
    if (refs.s2 && target === 2) {
      var prevScroll = refs.view ? refs.view.scrollTop : 0;
      if (refs.view && refs.s1 && refs.s2.getBoundingClientRect().top > window.innerHeight * 0.6) {
        // Leave scroll position alone during visual preview unless completely offscreen
      }
      void prevScroll;
    }
    return function () {};
  }

  // ---------- 1. PIXEL MORPH (Canvas Text-to-Doors Particle Morph) ----------
  function playPixelMorph(runId, refs, from, to, duration, finish) {
    var cv = ensureCanvas();
    var c = cv.ctx;
    var b = cv.bounds;
    var isFwd = to === 2;
    var isEdit = document.documentElement.classList.contains('editing');

    // Measure text & door rects cleanly
    var prevS1Vis = refs.s1 ? refs.s1.style.visibility : '';
    var prevS2Vis = refs.s2 ? refs.s2.style.visibility : '';
    var prevS2Op = refs.s2 ? refs.s2.style.opacity : '';
    var prevS1Op = refs.s1 ? refs.s1.style.opacity : '';

    var heroPts = sampleHeroTextPoints(refs.titleEl, b, 340);
    if (!heroPts.length) {
      heroPts = [];
      for (var fi = 0; fi < 280; fi++) {
        heroPts.push({
          x: b.width * 0.08 + ((fi * 37) % Math.max(100, b.width * 0.84)),
          y: b.height * 0.34 + ((fi * 23) % Math.max(60, b.height * 0.24))
        });
      }
    }
    var doorRects = getDoorRects(refs, b);
    var doorPts = sampleDoorTargets(doorRects, heroPts.length);
    var count = Math.min(heroPts.length, doorPts.length);

    var particles = [];
    for (var i = 0; i < count; i++) {
      var a = isFwd ? heroPts[i] : doorPts[i];
      var z = isFwd ? doorPts[i] : heroPts[i];
      var seed = (Math.sin((i + 1) * 12.9898) * 43758.5453) % 1;
      if (seed < 0) seed += 1;
      var angle = seed * Math.PI * 2;
      var scatterDist = 28 + seed * 84;
      var isAccent = (i % 8 === 0);
      var isDark = !isAccent && (i % 5 === 0);
      particles.push({
        ax: a.x, ay: a.y,
        bx: a.x + Math.cos(angle) * scatterDist,
        by: a.y + Math.sin(angle) * scatterDist * 0.55,
        zx: z.x, zy: z.y,
        sz: isAccent ? 7 : (i % 3 === 0 ? 8 : (i % 2 === 0 ? 6 : 5)),
        delay: (i / Math.max(1, count)) * 0.14,
        color: isAccent ? '#df3649' : (isDark ? '#181818' : '#d9d9d9'),
        stroke: isDark ? '#d9d9d9' : (isAccent ? '#df3649' : '')
      });
    }

    onCleanup(function () {
      if (refs.s1) {
        refs.s1.style.visibility = prevS1Vis;
        refs.s1.style.opacity = prevS1Op;
      }
      if (refs.s2) {
        refs.s2.style.visibility = prevS2Vis;
        refs.s2.style.opacity = prevS2Op;
      }
    });

    if (!isEdit) {
      if (refs.s1) refs.s1.style.opacity = '1';
      if (refs.s2) refs.s2.style.opacity = '1';
      showOnlyScreen(from);
    }

    var swapped = false;
    runRafLoop(runId, duration, function (p) {
      c.clearRect(0, 0, b.width, b.height);
      // Solid stage backdrop during morph so particles pop sharply
      var bgAlpha = p < 0.85 ? 1 : Math.max(0, 1 - (p - 0.85) / 0.15);
      c.fillStyle = 'rgba(14, 14, 14, ' + bgAlpha.toFixed(3) + ')';
      c.fillRect(0, 0, b.width, b.height);

      if (!swapped && p >= 0.84) {
        swapped = true;
        if (!isEdit) showOnlyScreen(to);
      }

      // Crisp corner wireframe hints on doors in both directions
      var guideA = 0;
      if (isFwd && p >= 0.34 && p <= 0.96) {
        guideA = p < 0.78 ? Math.min(0.75, (p - 0.34) * 1.9) : Math.max(0, (0.96 - p) / 0.18 * 0.75);
      } else if (!isFwd && p <= 0.56) {
        guideA = p < 0.18 ? 0.68 : Math.max(0, (0.56 - p) / 0.38 * 0.68);
      }
      if (guideA > 0.01) {
        c.strokeStyle = 'rgba(217, 217, 217, ' + guideA.toFixed(3) + ')';
        c.lineWidth = 1;
        for (var dr = 0; dr < doorRects.length; dr++) {
          var r = doorRects[dr];
          c.strokeRect(Math.round(r.x) + 0.5, Math.round(r.y) + 0.5, Math.round(r.w), Math.round(r.h));
        }
      }

      for (var k = 0; k < particles.length; k++) {
        var pt = particles[k];
        var lp = Math.max(0, Math.min(1, (p - pt.delay * 0.55) / (1 - pt.delay * 0.55)));
        var x, y;
        if (lp < 0.30) {
          var e1 = easeOutCubic(lp / 0.30);
          x = pt.ax + (pt.bx - pt.ax) * e1;
          y = pt.ay + (pt.by - pt.ay) * e1;
        } else if (lp < 0.85) {
          var e2 = easeInOutQuart((lp - 0.30) / 0.55);
          x = pt.bx + (pt.zx - pt.bx) * e2;
          y = pt.by + (pt.zy - pt.by) * e2;
        } else {
          x = pt.zx;
          y = pt.zy;
        }
        var alpha = lp < 0.85 ? 1 : Math.max(0, 1 - (lp - 0.85) / 0.15);
        var half = pt.sz / 2;
        c.globalAlpha = alpha;
        c.fillStyle = pt.color;
        c.fillRect(Math.round(x - half), Math.round(y - half), pt.sz, pt.sz);
        if (pt.stroke) {
          c.strokeStyle = pt.stroke;
          c.lineWidth = 1;
          c.strokeRect(Math.round(x - half) + 0.5, Math.round(y - half) + 0.5, pt.sz - 1, pt.sz - 1);
        }
      }
      c.globalAlpha = 1;
    }, finish);
  }

  // ---------- 2. TEXT SCATTER (DOM Character Split & Drawer Snap) ----------
  function playTextScatter(runId, refs, from, to, duration, finish) {
    var fx = ensureFxLayer();
    var b = fx.bounds;
    var isFwd = to === 2;
    var isEdit = document.documentElement.classList.contains('editing');

    var chars = [];
    if (refs.titleEl) {
      var text = (refs.titleEl.textContent || 'BUILT IN THE DARK.');
      var textNode = refs.titleEl.firstChild;
      var cs = getComputedStyle(refs.titleEl);
      var range = document.createRange();
      var limit = Math.min(text.length, 32);
      for (var ci = 0; ci < limit; ci++) {
        var ch = text[ci];
        if (!ch || ch === ' ' || ch === '\n') continue;
        var rect = null;
        if (textNode && textNode.nodeType === 3) {
          try {
            range.setStart(textNode, ci);
            range.setEnd(textNode, ci + 1);
            var rs = range.getClientRects();
            if (rs && rs.length) rect = rs[0];
          } catch (e) {}
        }
        if (!rect || rect.width < 1) continue;
        var span = document.createElement('span');
        span.textContent = ch;
        var ang = ((ci * 137.5) % 360) * Math.PI / 180;
        var dist = 160 + (ci % 5) * 65;
        span.style.cssText = 'position:absolute;left:' + (rect.left - b.left) + 'px;top:' + (rect.top - b.top) +
          'px;font-family:' + cs.fontFamily + ';font-size:' + cs.fontSize + ';line-height:0.9;color:' +
          (ci % 7 === 0 ? '#df3649' : '#d9d9d9') + ';text-shadow:4px 4px 0 #000;will-change:transform;';
        fx.el.appendChild(span);
        chars.push({
          el: span,
          dx: Math.cos(ang) * dist,
          dy: Math.sin(ang) * dist - 60,
          rot: (ci % 2 === 0 ? 1 : -1) * (14 + (ci % 4) * 9),
          delay: (ci / Math.max(1, limit)) * 0.14
        });
      }
    }

    var bgPlate = document.createElement('div');
    bgPlate.style.cssText = 'position:absolute;inset:0;background:#0e0e0e;';
    fx.el.insertBefore(bgPlate, fx.el.firstChild);

    var doorNodes = [];
    var doorRects = getDoorRects(refs, b);
    var labels = ['01 WORK', '02 NETWORK', 'THE SHOP', 'PREVIEW'];
    for (var di = 0; di < doorRects.length; di++) {
      var dr = doorRects[di];
      var card = document.createElement('div');
      var sx = di === 0 ? -b.width * 0.72 : (di === 1 ? b.width * 0.72 : 0);
      var sy = di >= 2 ? b.height * 0.55 : 0;
      card.style.cssText = 'position:absolute;left:' + dr.x + 'px;top:' + dr.y + 'px;width:' + dr.w + 'px;height:' + dr.h +
        'px;background:#181818;border:1px solid #d9d9d9;box-shadow:8px 8px 0 #000;display:flex;align-items:flex-end;padding:18px;box-sizing:border-box;font-family:"Edit Undo","Silkscreen",monospace;font-size:clamp(18px,2.2vw,30px);color:#d9d9d9;will-change:transform;';
      card.textContent = labels[di] || 'PANEL';
      fx.el.appendChild(card);
      doorNodes.push({ el: card, sx: sx, sy: sy, delay: di * 0.08 });
    }

    if (!isEdit) showOnlyScreen(to);
    runRafLoop(runId, duration, function (p) {
      var fadeOutBg = p < 0.84 ? 1 : Math.max(0, 1 - (p - 0.84) / 0.16);
      bgPlate.style.opacity = String(fadeOutBg);
      for (var i = 0; i < chars.length; i++) {
        var cObj = chars[i];
        var lp = Math.max(0, Math.min(1, (p - cObj.delay) / (1 - cObj.delay)));
        var prog = isFwd ? easeInCubic(Math.min(1, lp * 1.25)) : (1 - easeOutCubic(lp));
        cObj.el.style.transform = 'translate3d(' + (cObj.dx * prog).toFixed(1) + 'px,' + (cObj.dy * prog).toFixed(1) + 'px,0) rotate(' + (cObj.rot * prog).toFixed(1) + 'deg)';
        cObj.el.style.opacity = String(isFwd ? Math.max(0, 1 - lp * 1.4) : Math.min(1, lp * 1.5));
      }
      for (var j = 0; j < doorNodes.length; j++) {
        var dObj = doorNodes[j];
        var dp = Math.max(0, Math.min(1, (p - dObj.delay) / (1 - dObj.delay)));
        var dprog = isFwd ? (1 - easeOutQuart(dp)) : easeInCubic(Math.min(1, dp * 1.2));
        dObj.el.style.transform = 'translate3d(' + (dObj.sx * dprog).toFixed(1) + 'px,' + (dObj.sy * dprog).toFixed(1) + 'px,0)';
        dObj.el.style.opacity = String(p > 0.86 ? Math.max(0, 1 - (p - 0.86) / 0.14) : 1);
      }
    }, finish);
  }

  // ---------- 3. WIREFRAME BUILD (Blueprint Construct) ----------
  function playWireframeBuild(runId, refs, from, to, duration, finish) {
    var cv = ensureCanvas();
    var c = cv.ctx;
    var b = cv.bounds;
    var isFwd = to === 2;
    var isEdit = document.documentElement.classList.contains('editing');
    var doorRects = getDoorRects(refs, b);

    if (!isEdit) showOnlyScreen(from);
    var swapped = false;

    runRafLoop(runId, duration, function (p) {
      var ep = isFwd ? p : (1 - p);
      c.clearRect(0, 0, b.width, b.height);
      var plateA = p < 0.88 ? 1 : Math.max(0, 1 - (p - 0.88) / 0.12);
      c.fillStyle = 'rgba(14,14,14,' + plateA.toFixed(3) + ')';
      c.fillRect(0, 0, b.width, b.height);

      if (!swapped && p >= 0.78) {
        swapped = true;
        if (!isEdit) showOnlyScreen(to);
      }

      // Horizontal scan rules sweeping down
      var scanY = easeInOutCubic(Math.min(1, ep * 1.5)) * b.height;
      c.strokeStyle = 'rgba(217,217,217,0.18)';
      c.lineWidth = 1;
      for (var y = 32; y < b.height; y += 36) {
        if (Math.abs(y - scanY) < 120) {
          c.beginPath();
          c.moveTo(0, y + 0.5);
          c.lineTo(b.width, y + 0.5);
          c.stroke();
        }
      }
      c.strokeStyle = '#df3649';
      c.beginPath();
      c.moveTo(0, Math.round(scanY) + 0.5);
      c.lineTo(b.width, Math.round(scanY) + 0.5);
      c.stroke();

      // Trace blueprint outlines + corner crosshairs + hard fill
      var drawP = Math.max(0, Math.min(1, (ep - 0.10) / 0.55));
      var fillP = Math.max(0, Math.min(1, (ep - 0.58) / 0.28));
      for (var i = 0; i < doorRects.length; i++) {
        var r = doorRects[i];
        var x = Math.round(r.x);
        var y0 = Math.round(r.y);
        var w = Math.round(r.w);
        var h = Math.round(r.h);
        if (fillP > 0) {
          c.fillStyle = 'rgba(0,0,0,' + (fillP * 0.9).toFixed(3) + ')';
          c.fillRect(x + 8, y0 + 8, w, h);
          c.fillStyle = 'rgba(24,24,24,' + fillP.toFixed(3) + ')';
          c.fillRect(x, y0, w, h);
        }
        var perim = (w + h) * 2;
        var len = perim * easeOutCubic(drawP);
        c.strokeStyle = (i === 0 ? '#df3649' : '#d9d9d9');
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x + 0.5, y0 + 0.5);
        var rem = len;
        var seg = Math.min(w, rem); c.lineTo(x + seg + 0.5, y0 + 0.5); rem -= seg;
        if (rem > 0) { seg = Math.min(h, rem); c.lineTo(x + w + 0.5, y0 + seg + 0.5); rem -= seg; }
        if (rem > 0) { seg = Math.min(w, rem); c.lineTo(x + w - seg + 0.5, y0 + h + 0.5); rem -= seg; }
        if (rem > 0) { seg = Math.min(h, rem); c.lineTo(x + 0.5, y0 + h - seg + 0.5); }
        c.stroke();

        // Corner crosshair ticks
        if (drawP > 0.08) {
          c.strokeStyle = '#d9d9d9';
          var tk = 10;
          var corners = [[x, y0], [x + w, y0], [x + w, y0 + h], [x, y0 + h]];
          for (var ci = 0; ci < corners.length; ci++) {
            var cx = corners[ci][0] + 0.5;
            var cy = corners[ci][1] + 0.5;
            c.beginPath();
            c.moveTo(cx - tk, cy); c.lineTo(cx + tk, cy);
            c.moveTo(cx, cy - tk); c.lineTo(cx, cy + tk);
            c.stroke();
          }
        }
      }
    }, finish);
  }

  // ---------- 4. BLOCK DISSOLVE (Diagonal Brutalist Pixel Matrix) ----------
  function playBlockDissolve(runId, refs, from, to, duration, finish) {
    var cv = ensureCanvas();
    var c = cv.ctx;
    var b = cv.bounds;
    var isFwd = to === 2;
    var isEdit = document.documentElement.classList.contains('editing');
    var isMobile = b.width < 700;
    var cols = isMobile ? 8 : 12;
    var rows = isMobile ? 10 : 8;
    var cw = b.width / cols;
    var ch = b.height / rows;
    var swapped = false;

    if (!isEdit) showOnlyScreen(from);

    runRafLoop(runId, duration, function (p) {
      c.clearRect(0, 0, b.width, b.height);
      if (!swapped && p >= 0.50) {
        swapped = true;
        if (!isEdit) showOnlyScreen(to);
      }
      var maxDiag = (cols - 1) + (rows - 1);
      for (var r = 0; r < rows; r++) {
        for (var col = 0; col < cols; col++) {
          var diag = isFwd ? (col + r) / maxDiag : 1 - (col + r) / maxDiag;
          var t = p < 0.5
            ? Math.max(0, Math.min(1, (p * 2 - diag * 0.58) / 0.42))
            : Math.max(0, Math.min(1, (1 - ((p - 0.5) * 2 - diag * 0.58) / 0.42)));
          if (t <= 0.01) continue;
          var scale = t;
          var tw = Math.ceil(cw * scale) + 1;
          var th = Math.ceil(ch * scale) + 1;
          var x = Math.floor(col * cw + (cw - tw) / 2);
          var y = Math.floor(r * ch + (ch - th) / 2);
          var isEdge = t > 0.12 && t < 0.88;
          c.fillStyle = ((r + col) % 3 === 0 && isEdge) ? '#181818' : '#0e0e0e';
          c.fillRect(x, y, tw, th);
          if (isEdge) {
            c.strokeStyle = (r + col) % 2 === 0 ? '#df3649' : '#d9d9d9';
            c.lineWidth = 1;
            c.strokeRect(x + 0.5, y + 0.5, Math.max(1, tw - 1), Math.max(1, th - 1));
          }
        }
      }
    }, finish);
  }

  // ---------- 5. BLAST DOORS (Lab Vault Split Curtain) ----------
  function playBlastDoors(runId, refs, from, to, duration, finish) {
    var fx = ensureFxLayer();
    var b = fx.bounds;
    var isFwd = to === 2;
    var isEdit = document.documentElement.classList.contains('editing');
    var halfW = Math.ceil(b.width / 2);

    var leftHalf = document.createElement('div');
    var rightHalf = document.createElement('div');
    leftHalf.style.cssText = 'position:absolute;left:0;top:0;width:' + halfW + 'px;height:' + b.height + 'px;overflow:hidden;background:#0e0e0e;border-right:1px solid #d9d9d9;box-sizing:border-box;will-change:transform;';
    rightHalf.style.cssText = 'position:absolute;left:' + halfW + 'px;top:0;width:' + (b.width - halfW) + 'px;height:' + b.height + 'px;overflow:hidden;background:#0e0e0e;border-left:1px solid #d9d9d9;box-sizing:border-box;will-change:transform;';

    var src = (from === 1 ? refs.s1 : refs.s2) || refs.s1;
    if (src) {
      var snapL = cloneHeaderSnapshot(src, b, '#0e0e0e');
      var snapR = cloneHeaderSnapshot(src, b, '#0e0e0e');
      snapR.style.left = (-halfW) + 'px';
      leftHalf.appendChild(snapL);
      rightHalf.appendChild(snapR);
    }

    var lockTick = document.createElement('div');
    lockTick.style.cssText = 'position:absolute;left:' + (halfW - 1) + 'px;top:0;width:2px;height:100%;background:#df3649;transform:scaleY(0);transform-origin:center;';
    fx.el.appendChild(leftHalf);
    fx.el.appendChild(rightHalf);
    fx.el.appendChild(lockTick);

    if (!isEdit) showOnlyScreen(to);

    runRafLoop(runId, duration, function (p) {
      if (p < 0.16) {
        var lp = easeOutCubic(p / 0.16);
        lockTick.style.transform = 'scaleY(' + lp.toFixed(3) + ')';
        lockTick.style.opacity = '1';
      } else {
        lockTick.style.opacity = String(Math.max(0, 1 - (p - 0.16) / 0.20));
        var sp = easeInOutQuart(Math.max(0, Math.min(1, (p - 0.14) / 0.86)));
        var shift = (isFwd ? sp : (1 - sp)) * (halfW + 12);
        leftHalf.style.transform = 'translate3d(' + (-shift).toFixed(1) + 'px,0,0)';
        rightHalf.style.transform = 'translate3d(' + shift.toFixed(1) + 'px,0,0)';
      }
    }, finish);
  }

  // ---------- 6. VENETIAN SLICES (8 Horizontal Mechanical Slices) ----------
  function playVenetianSlices(runId, refs, from, to, duration, finish) {
    var fx = ensureFxLayer();
    var b = fx.bounds;
    var isFwd = to === 2;
    var isEdit = document.documentElement.classList.contains('editing');
    var src = (from === 1 ? refs.s1 : refs.s2) || refs.s1;
    var bands = 8;
    var bandH = b.height / bands;
    var slices = [];

    for (var i = 0; i < bands; i++) {
      var topPx = Math.floor(i * bandH);
      var hPx = Math.ceil(bandH) + 1;
      var wrap = document.createElement('div');
      wrap.style.cssText = 'position:absolute;left:0;top:' + topPx + 'px;width:' + b.width + 'px;height:' + hPx +
        'px;overflow:hidden;background:#0e0e0e;border-bottom:1px solid ' + ((i === 2 || i === 5) ? '#df3649' : '#262626') + ';box-sizing:border-box;will-change:transform;';
      if (src) {
        var snap = cloneHeaderSnapshot(src, b, '#0e0e0e');
        snap.style.top = (-topPx) + 'px';
        wrap.appendChild(snap);
      }
      fx.el.appendChild(wrap);
      slices.push({ el: wrap, dir: i % 2 === 0 ? -1 : 1, delay: (i / bands) * 0.24 });
    }

    if (!isEdit) showOnlyScreen(to);

    runRafLoop(runId, duration, function (p) {
      for (var k = 0; k < slices.length; k++) {
        var sl = slices[k];
        var lp = Math.max(0, Math.min(1, (p - sl.delay) / (1 - sl.delay)));
        var prog = isFwd ? easeInCubic(lp) : (1 - easeOutCubic(lp));
        var x = sl.dir * prog * (b.width + 16);
        sl.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';
      }
    }, finish);
  }

  // ---------- 7. DECK SLAM (Heavy Archive Folder Slide-Over, Zero Fade) ----------
  function playDeckSlam(runId, refs, from, to, duration, finish) {
    var fx = ensureFxLayer();
    var b = fx.bounds;
    var isFwd = to === 2;
    var isEdit = document.documentElement.classList.contains('editing');

    var backEl = (from === 1 ? refs.s1 : refs.s2) || refs.s1;
    var frontEl = (to === 2 ? refs.s2 : refs.s1) || refs.s2;

    var backLayer = document.createElement('div');
    backLayer.style.cssText = 'position:absolute;inset:0;background:#0e0e0e;transform-origin:center center;will-change:transform;';
    if (backEl) backLayer.appendChild(cloneHeaderSnapshot(backEl, b, '#0e0e0e'));

    var frontLayer = document.createElement('div');
    frontLayer.style.cssText = 'position:absolute;inset:0;background:#0e0e0e;' +
      (isFwd ? 'border-top:2px solid #d9d9d9;' : 'border-bottom:2px solid #d9d9d9;') +
      'box-shadow:0 -10px 0 #000000;will-change:transform;';
    if (frontEl) frontLayer.appendChild(cloneHeaderSnapshot(frontEl, b, '#0e0e0e'));

    fx.el.appendChild(backLayer);
    fx.el.appendChild(frontLayer);
    if (!isEdit) showOnlyScreen(to);

    runRafLoop(runId, duration, function (p) {
      var ep = easeOutQuart(p);
      var scale = 1 - 0.06 * ep;
      backLayer.style.transform = 'scale(' + scale.toFixed(4) + ')';
      var startY = isFwd ? b.height : -b.height;
      var y = startY * (1 - ep);
      frontLayer.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,0)';
    }, finish);
  }

  // ---------- 8. CRT SNAP (Lab Monitor Beam Collapse) ----------
  function playCrtSnap(runId, refs, from, to, duration, finish) {
    var fx = ensureFxLayer();
    var b = fx.bounds;
    var isEdit = document.documentElement.classList.contains('editing');
    var bg = document.createElement('div');
    bg.style.cssText = 'position:absolute;inset:0;background:#0e0e0e;';
    fx.el.appendChild(bg);

    var outLayer = document.createElement('div');
    outLayer.style.cssText = 'position:absolute;inset:0;background:#0e0e0e;transform-origin:center center;will-change:transform;';
    var inLayer = document.createElement('div');
    inLayer.style.cssText = 'position:absolute;inset:0;background:#0e0e0e;transform-origin:center center;transform:scaleY(0.004);will-change:transform;';

    var srcOut = (from === 1 ? refs.s1 : refs.s2) || refs.s1;
    var srcIn = (to === 2 ? refs.s2 : refs.s1) || refs.s2;
    if (srcOut) outLayer.appendChild(cloneHeaderSnapshot(srcOut, b, '#0e0e0e'));
    if (srcIn) inLayer.appendChild(cloneHeaderSnapshot(srcIn, b, '#0e0e0e'));

    var beam = document.createElement('div');
    beam.style.cssText = 'position:absolute;left:0;right:0;top:50%;height:2px;margin-top:-1px;background:#d9d9d9;transform-origin:center center;transform:scaleX(0);';
    var dot = document.createElement('div');
    dot.style.cssText = 'position:absolute;left:50%;top:50%;width:10px;height:10px;margin:-5px 0 0 -5px;background:#df3649;opacity:0;';

    fx.el.appendChild(outLayer);
    fx.el.appendChild(inLayer);
    fx.el.appendChild(beam);
    fx.el.appendChild(dot);
    if (!isEdit) showOnlyScreen(to);

    runRafLoop(runId, duration, function (p) {
      if (p < 0.34) {
        var ep = easeInCubic(p / 0.34);
        outLayer.style.transform = 'scaleY(' + Math.max(0.004, 1 - ep).toFixed(4) + ')';
        outLayer.style.opacity = '1';
        inLayer.style.opacity = '0';
        beam.style.transform = 'scaleX(' + Math.min(1, ep * 1.1).toFixed(3) + ')';
        beam.style.opacity = String(ep);
        dot.style.opacity = '0';
      } else if (p < 0.54) {
        var mp = (p - 0.34) / 0.20;
        outLayer.style.opacity = '0';
        inLayer.style.opacity = '0';
        beam.style.transform = 'scaleX(' + Math.max(0.02, 1 - mp).toFixed(3) + ')';
        beam.style.opacity = '1';
        dot.style.opacity = '1';
      } else {
        var op = easeOutQuart((p - 0.54) / 0.46);
        outLayer.style.opacity = '0';
        inLayer.style.opacity = '1';
        inLayer.style.transform = 'scaleY(' + Math.max(0.004, op).toFixed(4) + ')';
        beam.style.transform = 'scaleX(' + Math.min(1, op * 1.4).toFixed(3) + ')';
        beam.style.opacity = String(Math.max(0, 1 - op * 1.2));
        dot.style.opacity = String(Math.max(0, 1 - op * 2));
      }
    }, finish);
  }

  // ---------- 9. TERMINAL DECODE (Glyph Scramble Morph) ----------
  function scrambleText(orig, progress, tick) {
    var out = '';
    for (var i = 0; i < orig.length; i++) {
      var ch = orig[i];
      if (ch === ' ' || ch === '\n') {
        out += ch;
        continue;
      }
      var lockAt = (i / Math.max(1, orig.length)) * 0.78 + 0.12;
      if (progress >= lockAt) {
        out += ch;
      } else {
        out += GLYPHS[(i * 7 + tick * 3) % GLYPHS.length];
      }
    }
    return out;
  }

  function playTerminalDecode(runId, refs, from, to, duration, finish) {
    var fx = ensureFxLayer();
    var b = fx.bounds;
    var isEdit = document.documentElement.classList.contains('editing');
    var bg = document.createElement('div');
    bg.style.cssText = 'position:absolute;inset:0;background:#0e0e0e;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:32px;box-sizing:border-box;';
    var display = document.createElement('div');
    display.style.cssText = 'font-family:"Edit Undo","Silkscreen",monospace;font-size:clamp(28px,6vw,76px);line-height:1.05;color:#d9d9d9;text-align:center;text-shadow:5px 5px 0 #000;max-width:92%;';
    var sub = document.createElement('div');
    sub.style.cssText = 'margin-top:20px;font-family:"Silkscreen","Edit Undo",monospace;font-size:12px;letter-spacing:0.18em;color:#df3649;text-transform:uppercase;';
    bg.appendChild(display);
    bg.appendChild(sub);
    fx.el.appendChild(bg);

    var heroText = (refs.titleEl && refs.titleEl.textContent) || 'BUILT IN THE DARK.';
    var doorNames = refs.doors.map(function (d) {
      var t = d.querySelector('.ld-ttl');
      return t ? t.textContent.replace(/\s+/g, ' ').trim() : '';
    }).filter(Boolean);
    var doorText = doorNames.length ? doorNames.join('  /  ') : 'WORK  /  NETWORK  /  THE SHOP';

    var fromText = from === 1 ? heroText : doorText;
    var toText = to === 2 ? doorText : heroText;

    var swapped = false;
    var lastTick = -1;
    var stepMs = 45;

    runRafLoop(runId, duration, function (p) {
      var tick = Math.floor((p * duration) / stepMs);
      if (tick === lastTick && p < 0.99) return;
      lastTick = tick;
      if (!swapped && p >= 0.48) {
        swapped = true;
        if (!isEdit) showOnlyScreen(to);
      }
      if (p < 0.48) {
        var sp = p / 0.48;
        display.textContent = scrambleText(fromText, 1 - sp, tick);
        display.style.color = tick % 3 === 0 ? '#df3649' : '#d9d9d9';
        sub.textContent = 'BUFFER // ' + Math.round(sp * 100) + '%';
      } else {
        var dp = (p - 0.48) / 0.42;
        display.textContent = scrambleText(toText, Math.min(1, dp), tick);
        display.style.color = dp >= 0.9 ? '#d9d9d9' : '#d9d9d9';
        sub.textContent = dp >= 1 ? 'LOCKED // 100%' : ('DECODE // ' + Math.round(Math.min(1, dp) * 100) + '%');
      }
      if (p > 0.88) {
        bg.style.opacity = String(Math.max(0, 1 - (p - 0.88) / 0.12));
      }
    }, finish);
  }

  // ---------- 10. NOI BLOCKS (Square Pixel Fade Wave + Reusable Block Wipe) ----------
  function runNoiBlockWave(runId, opts, onDone) {
    opts = opts || {};
    var duration = normDur(opts.duration || currentDuration);
    var color = normColor(opts.color || currentColor);
    var rgb = hexToRgb(color);
    var requestedCols = normCols(opts.cols || currentCols);
    var onMidpoint = typeof opts.onMidpoint === 'function' ? opts.onMidpoint : null;
    var revealTargets = Array.isArray(opts.revealTargets) ? opts.revealTargets.filter(Boolean) : [];
    var isEdit = document.documentElement.classList.contains('editing');

    var cv = ensureCanvas();
    var c = cv.ctx;
    var b = cv.bounds;
    var cols = computeResponsiveCols(b.width, requestedCols);
    var tileSize = Math.ceil(b.width / cols);
    var rows = Math.ceil(b.height / tileSize);
    var runSeed = (Math.random() * 999) + 1;

    var savedStyles = [];
    for (var si = 0; si < revealTargets.length; si++) {
      var el = revealTargets[si];
      savedStyles.push({
        el: el,
        clipPath: el.style.clipPath || '',
        transform: el.style.transform || '',
        willChange: el.style.willChange || ''
      });
    }

    function restoreRevealTargets() {
      for (var ri = 0; ri < savedStyles.length; ri++) {
        var st = savedStyles[ri];
        if (!st.el) continue;
        st.el.style.clipPath = st.clipPath;
        st.el.style.transform = st.transform;
        st.el.style.willChange = st.willChange;
      }
    }

    onCleanup(restoreRevealTargets);

    var tiles = [];
    var maxRow = Math.max(1, rows - 1);
    for (var r = 0; r < rows; r++) {
      var rowFrac = r / maxRow; // 0 = top, 1 = bottom
      for (var col = 0; col < cols; col++) {
        var h1 = noiHash(col, r, runSeed);
        var h2 = noiHash(col, r, runSeed + 37.3);
        // Phase 1 (0..0.44): upper/middle rows scatter in early with wide lingering gaps,
        // bottom rows tighten into a solid color band sweeping upward by 0.44.
        var inFade = 0.09 + h1 * 0.05;
        var inDelay;
        if (rowFrac >= 0.72) {
          // Bottom band sweeps up briskly and cohesively into a solid bar
          var bFrac = (1 - rowFrac) / 0.28; // 0 at very bottom, 1 at 0.72
          inDelay = 0.06 + bFrac * 0.12 + h1 * 0.04;
        } else {
          // Top and middle scatter early with lingering gaps
          var scatterBias = (0.72 - rowFrac) / 0.72; // 1 at top, 0 at 0.72
          inDelay = h1 * 0.28 + (1 - scatterBias) * 0.04;
        }
        inDelay = Math.max(0, Math.min(0.44 - inFade, inDelay));

        // Phase 3 (0.56..0.94): upper/middle punch out first into scattered gaps,
        // bottom band holds solidly briefly longer before clearing cleanly.
        var outFade = 0.10 + h2 * 0.05;
        var outDelay;
        if (rowFrac >= 0.72) {
          var obFrac = (rowFrac - 0.72) / 0.28; // 0 at 0.72, 1 at very bottom
          outDelay = 0.68 + obFrac * 0.09 + h2 * 0.04;
        } else {
          outDelay = 0.56 + rowFrac * 0.07 + h2 * 0.17;
        }
        outDelay = Math.max(0.56, Math.min(0.94 - outFade, outDelay));

        tiles.push({
          x: col * tileSize,
          y: r * tileSize,
          w: tileSize + 0.5,
          h: tileSize + 0.5,
          inStart: inDelay,
          inDur: inFade,
          outStart: outDelay,
          outDur: outFade
        });
      }
    }

    var midpointDone = false;
    runRafLoop(runId, duration, function (p) {
      c.clearRect(0, 0, b.width, b.height);

      if (!midpointDone && p >= 0.45) {
        midpointDone = true;
        if (onMidpoint) {
          try { onMidpoint(); } catch (e) {}
        }
      }

      if (p >= 0.44 && p <= 0.56) {
        // Phase 2: full-bleed solid hold, zero seams, zero ghosting
        c.fillStyle = color;
        c.fillRect(0, 0, b.width, b.height);
      } else if (p < 0.94) {
        for (var i = 0; i < tiles.length; i++) {
          var t = tiles[i];
          var alpha = 0;
          if (p < 0.44) {
            if (p <= t.inStart) continue;
            var ip = Math.min(1, (p - t.inStart) / t.inDur);
            alpha = easeInOutCubic(ip);
          } else {
            if (p <= t.outStart) alpha = 1;
            else {
              var op = Math.min(1, (p - t.outStart) / t.outDur);
              alpha = 1 - easeInOutCubic(op);
            }
          }
          if (alpha <= 0.005) continue;
          if (alpha >= 0.995) {
            c.fillStyle = color;
          } else {
            c.fillStyle = 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + alpha.toFixed(3) + ')';
          }
          c.fillRect(t.x, t.y, t.w, t.h);
        }
      }

      // Phase 4 (0.80..1.00): Masked arrival slide-up on incoming screen target
      if (!isEdit && savedStyles.length) {
        if (p >= 0.45 && p < 0.80) {
          for (var hi = 0; hi < savedStyles.length; hi++) {
            var he = savedStyles[hi].el;
            if (!he) continue;
            he.style.willChange = 'transform, clip-path';
            he.style.clipPath = 'inset(0 0 100% 0)';
            he.style.transform = 'translate3d(0,28px,0)';
          }
        } else if (p >= 0.80 && p < 1) {
          var rp = easeOutCubic(Math.min(1, (p - 0.80) / 0.20));
          var bottomPct = Math.max(0, (1 - rp) * 100).toFixed(2);
          var ty = Math.max(0, (1 - rp) * 28).toFixed(1);
          for (var vi = 0; vi < savedStyles.length; vi++) {
            var ve = savedStyles[vi].el;
            if (!ve) continue;
            ve.style.clipPath = 'inset(0 0 ' + bottomPct + '% 0)';
            ve.style.transform = 'translate3d(0,' + ty + 'px,0)';
          }
        } else if (p >= 1) {
          restoreRevealTargets();
        }
      }
    }, onDone);
  }

  function playNoiBlocks(runId, refs, from, to, duration, finish) {
    var isEdit = document.documentElement.classList.contains('editing');
    var targets = [];
    if (!isEdit) {
      if (to === 1) {
        if (refs.titleEl) targets.push(refs.titleEl);
      } else {
        var doorsWrap = refs.s2 ? (refs.s2.querySelector('#ld-doors') || refs.s2.querySelector('.ld-grid')) : null;
        if (doorsWrap) targets.push(doorsWrap);
        else if (refs.doors && refs.doors.length) targets = refs.doors.slice();
      }
    }
    runNoiBlockWave(runId, {
      color: currentColor,
      cols: currentCols,
      duration: duration,
      revealTargets: targets,
      onMidpoint: function () {
        if (!isEdit) showOnlyScreen(to);
      }
    }, finish);
  }

  function playBlockWipe(opts) {
    opts = opts || {};
    var onMidpoint = typeof opts.onMidpoint === 'function' ? opts.onMidpoint : null;
    var onComplete = typeof opts.onComplete === 'function' ? opts.onComplete : function () {};

    cancelActive();

    if (reducedMotion()) {
      if (onMidpoint) {
        try { onMidpoint(); } catch (e) {}
      }
      onComplete();
      return;
    }

    var runId = activeRunId;
    isRunning = true;
    var view = document.getElementById('view-choose');
    if (view) view.classList.add('ht-is-transitioning');

    runNoiBlockWave(runId, {
      color: opts.color || currentColor,
      cols: opts.cols || currentCols,
      duration: opts.duration || currentDuration,
      revealTargets: opts.revealTargets || [],
      onMidpoint: onMidpoint
    }, function () {
      if (runId !== activeRunId) return;
      cancelActive();
      onComplete();
    });
  }

  function play(opts) {
    opts = opts || {};
    var key = normKey(opts.transition || currentTransition);
    var duration = normDur(opts.duration || currentDuration);
    var from = opts.from === 2 ? 2 : 1;
    var to = opts.to === 1 ? 1 : 2;
    var onDone = typeof opts.onComplete === 'function' ? opts.onComplete : function () {};

    if (opts.color) currentColor = normColor(opts.color);
    if (opts.cols) currentCols = normCols(opts.cols);

    cancelActive();

    if (key === 'vertical-stack' || key === 'stack-cards' || reducedMotion()) {
      showOnlyScreen(to);
      onDone();
      return;
    }

    var refs = getRefs();
    if (!refs.s1 || !refs.s2) {
      showOnlyScreen(to);
      onDone();
      return;
    }

    var runId = activeRunId;
    isRunning = true;
    if (refs.view) refs.view.classList.add('ht-is-transitioning');
    prepareEditStageMeasure(refs, to);

    function finish() {
      if (runId !== activeRunId) return;
      cancelActive();
      if (!document.documentElement.classList.contains('editing')) {
        showOnlyScreen(to);
      }
      onDone();
    }

    if (key === 'pixel-morph') playPixelMorph(runId, refs, from, to, duration, finish);
    else if (key === 'text-scatter') playTextScatter(runId, refs, from, to, duration, finish);
    else if (key === 'wireframe-build') playWireframeBuild(runId, refs, from, to, duration, finish);
    else if (key === 'block-dissolve') playBlockDissolve(runId, refs, from, to, duration, finish);
    else if (key === 'blast-doors') playBlastDoors(runId, refs, from, to, duration, finish);
    else if (key === 'venetian-slices') playVenetianSlices(runId, refs, from, to, duration, finish);
    else if (key === 'deck-slam') playDeckSlam(runId, refs, from, to, duration, finish);
    else if (key === 'crt-snap') playCrtSnap(runId, refs, from, to, duration, finish);
    else if (key === 'terminal-decode') playTerminalDecode(runId, refs, from, to, duration, finish);
    else if (key === 'noi-blocks') playNoiBlocks(runId, refs, from, to, duration, finish);
    else finish();
  }

  function configure(cfg) {
    cfg = cfg || {};
    var prev = currentTransition;
    currentTransition = normKey(cfg.transition);
    currentDuration = normDur(cfg.transitionDuration);
    if (cfg.transitionColor !== undefined) currentColor = normColor(cfg.transitionColor);
    if (cfg.transitionCols !== undefined) currentCols = normCols(cfg.transitionCols);
    if (prev !== currentTransition) cancelActive();
    applyModeToDOM();
    return {
      transition: currentTransition,
      transitionDuration: currentDuration,
      transitionColor: currentColor,
      transitionCols: currentCols
    };
  }

  function isStageMode() {
    return currentTransition !== 'vertical-stack' && currentTransition !== 'stack-cards';
  }

  function getScreen() {
    if (window.__testlabsHomeScreen) return window.__testlabsHomeScreen();
    var view = document.getElementById('view-choose');
    return view ? (parseInt(view.getAttribute('data-screen'), 10) || 1) : 1;
  }

  function bindStageListeners() {
    if (stageWheelBound) return;
    stageWheelBound = true;

    document.addEventListener('wheel', function (e) {
      if (document.documentElement.classList.contains('editing')) return;
      if (!isStageMode()) return;
      if (!window.__testlabsCurrentView || window.__testlabsCurrentView() !== 'choose') return;
      var curScreen = getScreen();
      if (curScreen === 3) return; // Screen 3 handles its own scroll-up return to Screen 2
      if (document.querySelector('.sheet-back, .pv.on, .shop-modal-back.open:not(.is-closing)')) return;

      var dy = e.deltaY || 0;
      if (e.deltaMode === 1) dy *= 16;
      else if (e.deltaMode === 2) dy *= (window.innerHeight || 800);
      if (Math.abs(dy) < Math.abs(e.deltaX || 0)) return;
      if (Math.abs(dy) < 2) return;

      e.preventDefault();
      if (isRunning) return;

      // STRICT DOWNWARD LOCK on Screen 2: never enter Screen 3 by scrolling
      if (curScreen === 2 && dy > 0) {
        stageWheelAccum = 0;
        return;
      }
      if (curScreen === 1 && dy < 0) {
        stageWheelAccum = 0;
        return;
      }

      stageWheelAccum += dy;
      clearTimeout(stageWheelTimer);
      stageWheelTimer = setTimeout(function () { stageWheelAccum = 0; }, 160);

      if (curScreen === 1 && stageWheelAccum >= 48) {
        stageWheelAccum = 0;
        if (window.__testlabsTriggerHeroTransition) window.__testlabsTriggerHeroTransition(2);
      } else if (curScreen === 2 && stageWheelAccum <= -48) {
        stageWheelAccum = 0;
        if (window.__testlabsTriggerHeroTransition) window.__testlabsTriggerHeroTransition(1);
      }
    }, { passive: false });

    document.addEventListener('touchstart', function (e) {
      if (document.documentElement.classList.contains('editing')) return;
      if (!isStageMode()) { stageTouchY = null; return; }
      if (!window.__testlabsCurrentView || window.__testlabsCurrentView() !== 'choose') { stageTouchY = null; return; }
      if (getScreen() === 3 || e.touches.length !== 1) { stageTouchY = null; return; }
      stageTouchY = e.touches[0].clientY;
      stageTouchX = e.touches[0].clientX;
    }, { passive: true });

    document.addEventListener('touchend', function (e) {
      if (stageTouchY === null || document.documentElement.classList.contains('editing') || !isStageMode() || isRunning) {
        stageTouchY = null;
        return;
      }
      var sy = stageTouchY;
      var sx = stageTouchX;
      stageTouchY = null;
      stageTouchX = null;
      var t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      var dy = sy - t.clientY;
      var dx = sx - t.clientX;
      if (Math.abs(dy) < 42 || Math.abs(dy) < Math.abs(dx) * 1.3) return;
      var curScreen = getScreen();
      if (curScreen === 1 && dy > 42) {
        if (window.__testlabsTriggerHeroTransition) window.__testlabsTriggerHeroTransition(2);
      } else if (curScreen === 2 && dy < -42) {
        if (window.__testlabsTriggerHeroTransition) window.__testlabsTriggerHeroTransition(1);
      }
    }, { passive: true });

    document.addEventListener('touchcancel', function () { stageTouchY = null; }, { passive: true });
    window.addEventListener('resize', function () {
      if (isRunning && canvas && canvas.style.display === 'block') {
        var b = getPreviewBounds();
        canvas.style.left = b.left + 'px';
        canvas.style.top = b.top + 'px';
        canvas.style.width = b.width + 'px';
        canvas.style.height = b.height + 'px';
      }
    });
  }

  bindStageListeners();

  window.HeroTransitions = {
    list: TRANSITIONS,
    defaults: {
      transition: DEFAULT_TRANSITION,
      transitionDuration: DEFAULT_DURATION,
      transitionColor: DEFAULT_COLOR,
      transitionCols: DEFAULT_COLS
    },
    configure: configure,
    applyMode: applyModeToDOM,
    isStageMode: isStageMode,
    isRunning: function () { return isRunning; },
    getConfig: function () {
      return {
        transition: currentTransition,
        transitionDuration: currentDuration,
        transitionColor: currentColor,
        transitionCols: currentCols
      };
    },
    play: play,
    playBlockWipe: playBlockWipe,
    cancel: cancelActive,
    getZIndex: function () { return 900; }
  };

  window.TestlabsTransitions = {
    playBlockWipe: playBlockWipe,
    cancel: cancelActive,
    isRunning: function () { return isRunning; },
    getZIndex: function () { return 900; }
  };
})();
