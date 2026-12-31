/* project-transition.js  (v3: unified settle + contained close)
   Click a project card: the page dims and blurs behind it, and the card itself
   grows (not full screen) into a centered preview box with the details.
   Close (Back, Esc, click outside): inner UI fades inside the clipped shell
   while the box shrinks cleanly back into its card, and the dim fades out.
   Plain JavaScript, no libraries. Creates window.ProjectTransition. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ProjectTransition = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var EASE_MS = 400;
  var EASE_CURVE = 'cubic-bezier(0.16, 1, 0.3, 1)';
  var APPLE_CURVE = 'cubic-bezier(0.32, 0.72, 0, 1)';
  var SETTLE_MS = 440;
  var SETTLE_CURVE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  var SETTLE_TRANS = SETTLE_MS + 'ms ' + SETTLE_CURVE;
  var PHONE_PROJECT_ANIMS = ['scale', 'sheet', 'fade', 'quick', 'morph'];

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function reduced() {
    return !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function rectOf(n) {
    var r = n.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  }

  function rectKf(r) {
    return { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' };
  }

  function wait(a) {
    return a && a.finished ? a.finished.catch(function () {}) : Promise.resolve();
  }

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
    String(text).split('').forEach(function (ch, k) {
      var i = document.createElement('i');
      i.textContent = ch === ' ' ? '\u00a0' : ch;
      i.style.setProperty('--i', k);
      node.appendChild(i);
    });
  }

  /* Pure helpers (exposed for unit tests) */
  function buildMediaList(p, src) {
    var out = [];
    function known(u) {
      if (!u) return true;
      return out.some(function (x) { return x.src === u; });
    }
    if (src) out.push({ src: src, video: false });
    if (p && p.video && !known(p.video)) {
      out.push({ src: p.video, video: !p.videoEmbed, embed: !!p.videoEmbed, aspect: p.videoAspect || 0 });
    }
    ((p && p.gallery) || []).forEach(function (g) {
      if (!g || !g.src || known(g.src)) return;
      out.push({
        src: g.src,
        video: !!g.video,
        embed: !!g.embed,
        file: !!g.file,
        audio: !!g.audio,
        name: g.name || '',
        size: Number(g.size) || 0,
        ext: g.ext || '',
        aspect: g.aspect || 0
      });
    });
    return out;
  }

  function shouldEagerLoadSlide(slideIdx, activeIdx, item) {
    if (!item || !item.src) return false;
    if (!item.video && !item.embed && !item.audio && !item.file) return true;
    return (Number(slideIdx) || 0) === (Number(activeIdx) || 0);
  }

  function normHex(v) {
    var t = String(v == null ? '' : v).trim().toLowerCase();
    if (!t) return '';
    if (t.charAt(0) === '#') t = t.slice(1);
    if (/^[0-9a-f]{3}$/.test(t)) t = t[0] + t[0] + t[1] + t[1] + t[2] + t[2];
    if (/^[0-9a-f]{6}$/.test(t)) return '#' + t;
    return '';
  }

  function isLightHex(hex) {
    var r = parseInt(hex.slice(1, 3), 16);
    var g = parseInt(hex.slice(3, 5), 16);
    var b = parseInt(hex.slice(5, 7), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
  }

  function contrastHex(hex) {
    return isLightHex(hex) ? '#111111' : '#ffffff';
  }

  var THEME_VARS = [
    '--pt-card', '--pt-media-bg', '--pt-line', '--pt-ink', '--pt-sh', '--pt-btn-sh',
    '--pt-title-color', '--pt-desc-color', '--pt-meta-color', '--pt-dot-fg', '--pt-dim-bg',
    '--pt-close-bg', '--pt-close-fg', '--pt-close-border',
    '--pt-next-bg', '--pt-next-fg', '--pt-next-border',
    '--pt-action-bg', '--pt-action-fg', '--pt-action-border',
    '--pt-prev-bg', '--pt-prev-fg', '--pt-prev-border',
    '--pt-next-media-bg', '--pt-next-media-fg', '--pt-next-media-border'
  ];

  function resolveProjectTheme(project) {
    var c = (project && project.colors) || {};
    var vars = {};
    var bg = normHex(c.bg);
    var mediaBg = normHex(c.mediaBg);
    var line = normHex(c.line || c.border);
    var shadow = normHex(c.shadow);
    var title = normHex(c.title || c.titleFg);
    var desc = normHex(c.desc || c.descFg);
    var meta = normHex(c.meta || c.metaFg);
    var dotFg = normHex(c.dot || c.dotFg);
    var dimBg = normHex(c.dimBg);

    var lightBg = !!(bg && isLightHex(bg));
    if (bg) vars['--pt-card'] = bg;
    if (mediaBg) vars['--pt-media-bg'] = mediaBg;
    if (line) {
      vars['--pt-line'] = line;
    } else if (lightBg) {
      vars['--pt-line'] = '#111111';
    }
    if (shadow) {
      vars['--pt-sh'] = shadow;
      vars['--pt-btn-sh'] = shadow;
    }
    if (title) {
      vars['--pt-title-color'] = title;
    } else if (lightBg) {
      vars['--pt-title-color'] = '#111111';
      vars['--pt-ink'] = '#111111';
    }
    if (desc) {
      vars['--pt-desc-color'] = desc;
    } else if (lightBg) {
      vars['--pt-desc-color'] = '#4a4a4a';
    }
    if (meta) {
      vars['--pt-meta-color'] = meta;
    } else if (lightBg) {
      vars['--pt-meta-color'] = '#555555';
    }
    if (dotFg) vars['--pt-dot-fg'] = dotFg;
    if (dimBg) vars['--pt-dim-bg'] = dimBg;

    var closeBg = normHex(c.closeBg);
    var closeFg = normHex(c.closeFg);
    var closeBorder = normHex(c.closeBorder);
    if (closeBg) {
      vars['--pt-close-bg'] = closeBg;
      vars['--pt-close-fg'] = closeFg || contrastHex(closeBg);
    } else if (closeFg) {
      vars['--pt-close-fg'] = closeFg;
    }
    if (closeBorder) vars['--pt-close-border'] = closeBorder;

    var nextBg = normHex(c.nextBg);
    var nextFg = normHex(c.nextFg);
    var nextBorder = normHex(c.nextBorder);
    if (nextBg) {
      vars['--pt-next-bg'] = nextBg;
      vars['--pt-next-fg'] = nextFg || contrastHex(nextBg);
    } else if (nextFg) {
      vars['--pt-next-fg'] = nextFg;
    }
    if (nextBorder) vars['--pt-next-border'] = nextBorder;

    var actionBg = normHex(c.actionBg);
    var actionFg = normHex(c.actionFg);
    var actionBorder = normHex(c.actionBorder);
    if (actionBg) {
      vars['--pt-action-bg'] = actionBg;
      vars['--pt-action-fg'] = actionFg || contrastHex(actionBg);
    } else if (actionFg) {
      vars['--pt-action-fg'] = actionFg;
    }
    if (actionBorder) vars['--pt-action-border'] = actionBorder;

    var arrowBg = normHex(c.arrowBg);
    var arrowFg = normHex(c.arrowFg);
    var arrowBorder = normHex(c.arrowBorder);
    var separate = !!c.separateArrows;

    var prevBg = separate ? (normHex(c.prevBg) || arrowBg) : arrowBg;
    var prevFg = separate ? (normHex(c.prevFg) || (normHex(c.prevBg) ? contrastHex(normHex(c.prevBg)) : (arrowFg || (arrowBg ? contrastHex(arrowBg) : '')))) : (arrowFg || (arrowBg ? contrastHex(arrowBg) : ''));
    var prevBorder = separate ? (normHex(c.prevBorder) || arrowBorder) : arrowBorder;
    if (prevBg) vars['--pt-prev-bg'] = prevBg;
    if (prevFg) vars['--pt-prev-fg'] = prevFg;
    if (prevBorder) vars['--pt-prev-border'] = prevBorder;

    var nextMediaBg = separate ? (normHex(c.nextMediaBg) || arrowBg) : arrowBg;
    var nextMediaFg = separate ? (normHex(c.nextMediaFg) || (normHex(c.nextMediaBg) ? contrastHex(normHex(c.nextMediaBg)) : (arrowFg || (arrowBg ? contrastHex(arrowBg) : '')))) : (arrowFg || (arrowBg ? contrastHex(arrowBg) : ''));
    var nextMediaBorder = separate ? (normHex(c.nextMediaBorder) || arrowBorder) : arrowBorder;
    if (nextMediaBg) vars['--pt-next-media-bg'] = nextMediaBg;
    if (nextMediaFg) vars['--pt-next-media-fg'] = nextMediaFg;
    if (nextMediaBorder) vars['--pt-next-media-border'] = nextMediaBorder;

    return vars;
  }

  function isLandscapeSplitViewport(vw, vh) {
    return !!(vw > 0 && vh > 0 && vw > vh && vh <= 520);
  }

  function shouldSplitLayout(params) {
    var vw = params.vw;
    var vh = params.vh;
    if (isLandscapeSplitViewport(vw, vh)) return true;
    var aspect = params.aspect || 0;
    if (!(vw > 760) || !(aspect > 0)) return false;
    var m = 24;
    var sh = 12;
    var maxH = Math.max(160, vh - m * 2 - sh);
    var bodyH = params.bodyHeight != null ? params.bodyHeight : 210;
    var bh = params.borderHeight != null ? params.borderHeight : 6;
    var bw = params.borderWidth != null ? params.borderWidth : 4;
    var availImgH = Math.max(160, maxH - bodyH - bh);
    var neededW = availImgH * aspect + bw;
    return neededW < 410;
  }

  function computeSplitBoxGeometry(params) {
    var vw = params.vw;
    var vh = params.vh;
    var isMob = vw <= 760;
    var sh = isMob ? 6 : 12;
    var aspect = params.aspect || 0;
    var bw = params.borderWidth != null ? params.borderWidth : 4;
    var sc = Math.max(0.6, Math.min(1.6, Number(params.scale) || 1));
    var isShortLandscape = isLandscapeSplitViewport(vw, vh);
    var baseMaxW = isShortLandscape
      ? Math.max(320, Math.min(860, vw - 24 - sh))
      : Math.max(560, Math.min(840, vw - 48 - sh));
    var baseH = isShortLandscape
      ? Math.max(220, Math.min(440, vh - 20 - sh))
      : Math.max(360, Math.min(600, vh - 48 - sh));
    var maxSplitW = Math.max(isShortLandscape ? 260 : 340, Math.min(vw - (isShortLandscape ? 24 : 48) - sh, Math.round(baseMaxW * sc)));
    var splitH = Math.max(isShortLandscape ? 200 : 240, Math.min(vh - (isShortLandscape ? 20 : 48) - sh, Math.round(baseH * sc)));
    var mediaColW;
    if (aspect > 0) {
      var maxMediaW = Math.round(maxSplitW * 0.52);
      mediaColW = Math.min(maxMediaW, Math.max(140, Math.round((splitH - bw) * aspect)));
      var exactH = Math.round(mediaColW / aspect) + bw;
      if (exactH < splitH) {
        var minPanelH = Math.round((isShortLandscape ? 250 : 360) * Math.min(sc, 1));
        if (exactH >= minPanelH) splitH = exactH;
        else mediaColW = Math.min(maxMediaW, Math.max(140, Math.round((splitH - bw) * aspect)));
      }
    } else {
      mediaColW = Math.round(maxSplitW * 0.48);
    }
    var minTextPaneW = Math.round((isShortLandscape ? 240 : 340) * Math.min(sc, 1.05));
    var splitW = Math.min(maxSplitW, Math.max(mediaColW + minTextPaneW, maxSplitW));
    if (!isShortLandscape && aspect > 0) {
      splitW = Math.min(maxSplitW, mediaColW + Math.round(390 * Math.min(sc, 1.15)));
    }
    return {
      left: Math.round((params.offsetLeft || 0) + (vw - splitW - sh) / 2),
      top: Math.round((params.offsetTop || 0) + (vh - splitH - sh) / 2),
      width: splitW,
      height: splitH,
      maxH: splitH,
      mediaColW: mediaColW,
      scrollable: false,
      split: true
    };
  }

  function computeFinalWidth(vw, maxWidth, scale) {
    var isMob = vw <= 760;
    var m = vw < 560 ? 10 : 24;
    var sh = isMob ? 6 : 12;
    var capW = Math.max(200, vw - m * 2 - sh);
    var base = Math.max(200, Math.min(maxWidth || 720, capW));
    var sc = Math.max(0.6, Math.min(1.6, Number(scale) || 1));
    if (Math.abs(sc - 1) < 0.001) return base;
    return Math.max(200, Math.min(capW, Math.round(base * sc)));
  }

  function computeBodyMaxWidth(vw, maxWidth, borderWidth, scale) {
    var bw = borderWidth != null ? borderWidth : 4;
    return Math.max(180, computeFinalWidth(vw, maxWidth, scale) - bw);
  }

  function parseAspectCss(val) {
    if (!val) return 0;
    var s = String(val).trim();
    if (!s) return 0;
    if (s.indexOf('/') >= 0) {
      var parts = s.split('/');
      var a = parseFloat(parts[0]);
      var b = parseFloat(parts[1]);
      return (a > 0 && b > 0) ? (a / b) : 0;
    }
    var n = parseFloat(s);
    return n > 0 ? n : 0;
  }

  function computeConstrainedSlideHeight(params) {
    var natH = Math.ceil((params && params.naturalHeight) || 0);
    if (!(natH > 0)) return 0;
    var vw = params.vw;
    var vh = params.vh;
    if (isLandscapeSplitViewport(vw, vh)) return natH;
    var sc = Math.max(0.6, Math.min(1.6, Number(params.scale) || 1));
    var isMob = vw <= 760;
    var m = vw < 560 ? 10 : 24;
    var sh = isMob ? 6 : 12;
    var maxH = Math.max(160, vh - m * 2 - sh);
    var ratioCap = Math.round(vh * (isMob ? 0.52 : 0.56) * sc);
    var reserveBody = params.reserveBody != null ? params.reserveBody : (isMob ? 190 : 230);
    var roomCap = maxH - reserveBody;
    var cap = Math.max(160, Math.min(ratioCap, Math.max(160, roomCap)));
    return Math.min(natH, cap);
  }

  function computeFinalWidthForSlide(params) {
    var vw = params.vw;
    var vh = params.vh;
    var aspect = params.aspect || 0;
    var maxWidth = params.maxWidth || 720;
    var sc = Math.max(0.6, Math.min(1.6, Number(params.scale) || 1));
    var isMob = vw <= 760;
    var m = vw < 560 ? 10 : 24;
    var sh = isMob ? 6 : 12;
    var bw = params.borderWidth != null ? params.borderWidth : 4;
    var bh = params.borderHeight != null ? params.borderHeight : 6;
    var bodyH = params.bodyHeight != null ? params.bodyHeight : (isMob ? 185 : 195);

    if (shouldSplitLayout({ vw: vw, vh: vh, aspect: aspect, bodyHeight: bodyH, borderWidth: bw, borderHeight: bh })) {
      return computeSplitBoxGeometry({ vw: vw, vh: vh, aspect: aspect, borderWidth: bw, scale: sc }).width;
    }

    var baseW = computeFinalWidth(vw, maxWidth, sc);
    var availW = Math.max(200, vw - m * 2 - sh);
    var maxH = Math.max(160, vh - m * 2 - sh);
    if (!(aspect > 0)) return baseW;

    var availImgH = Math.max(160, maxH - bodyH - bh);
    var fitW = Math.round(availImgH * aspect + bw);

    if (aspect > 1.02 && availW > baseW && Math.abs(sc - 1) < 0.001) {
      var baseImgH = Math.max(160, baseW - bw);
      var targetImgH = Math.min(baseImgH, availImgH);
      return Math.round(Math.max(baseW, Math.min(availW, targetImgH * aspect + bw)));
    }
    if (aspect > 1.02 && sc > 1 && availW > baseW) {
      var scaledImgH = Math.min(Math.max(160, baseW - bw), availImgH);
      return Math.round(Math.max(baseW, Math.min(availW, scaledImgH * aspect + bw)));
    }

    var minStackedW = isMob ? Math.min(availW, 200) : Math.min(baseW, Math.round(410 * Math.min(sc, 1)));
    return Math.max(minStackedW, Math.min(baseW, fitW));
  }

  function computeBoxGeometry(params) {
    var vw = params.vw;
    var vh = params.vh;
    var isMob = vw <= 760;
    var sh = isMob ? 6 : 12;
    if (params.split || isLandscapeSplitViewport(vw, vh)) {
      return computeSplitBoxGeometry(params);
    }
    var m = vw < 560 ? 10 : 24;
    var w = computeFinalWidth(vw, params.maxWidth, params.scale);
    var maxH = Math.max(160, vh - m * 2 - sh);
    var naturalH = Math.ceil(params.naturalHeight || 0);
    var h = Math.min(naturalH, maxH);
    return {
      left: Math.round((params.offsetLeft || 0) + (vw - w - sh) / 2),
      top: Math.round((params.offsetTop || 0) + (vh - h - sh) / 2),
      width: w,
      height: h,
      maxH: maxH,
      scrollable: naturalH > maxH,
      split: false
    };
  }

  /* Detect effective CSS zoom ratio (e.g. .work-page { zoom: 1.4 }) */
  function elementZoom(node) {
    if (!node || !node.offsetWidth || !node.getBoundingClientRect) return 1;
    var r = node.getBoundingClientRect();
    if (!r || !r.width) return 1;
    var z = r.width / node.offsetWidth;
    return (z > 0.25 && z < 4 && Math.abs(z - 1) > 0.01) ? z : 1;
  }

  /* Pure FLIP delta calculator for seamless text transfer between card and modal */
  function computeTextFlip(params) {
    var cardRect = params.cardRect;
    var modalRect = params.modalRect;
    var cardImgH = params.cardImgH || 0;
    var modalImgH = params.modalImgH || 0;
    var cardTextRect = params.cardTextRect;
    var modalTextRect = params.modalTextRect;
    var cardZoom = params.cardZoom || 1;
    var cardFontSize = (params.cardFontSize || 16) * cardZoom;
    var modalFontSize = params.modalFontSize || 16;
    var cardGlyphOffset = params.cardGlyphOffset || 0;
    var modalGlyphOffset = params.modalGlyphOffset || 0;
    var cardTopInset = params.cardTopInset || 0;
    var modalTopInset = params.modalTopInset || 0;
    var flipTopInset = params.flipTopInset != null ? params.flipTopInset : modalTopInset;
    var modalLeftInset = params.modalLeftInset || 0;
    var flipLeftInset = params.flipLeftInset != null ? params.flipLeftInset : modalLeftInset;
    var modalBodyLeft = params.modalBodyLeft;

    var cardLocalX = cardTextRect.left - cardRect.left;
    var modalPadLeft = modalBodyLeft != null
      ? (modalTextRect.left - modalBodyLeft)
      : (modalTextRect.left - modalRect.left - modalLeftInset);
    var modalLocalX = flipLeftInset + modalPadLeft;
    var scale = modalFontSize > 0 ? cardFontSize / modalFontSize : 1;

    var cardGlyphY = (cardTextRect.top + cardGlyphOffset) - (cardRect.top + cardTopInset + cardImgH);
    var modalBodyY = modalTextRect.top - (modalRect.top + modalTopInset + modalImgH);
    var flipShiftY = flipTopInset - cardTopInset;

    return {
      dx: cardLocalX - modalLocalX,
      dy: cardGlyphY - modalBodyY - modalGlyphOffset * scale - flipShiftY,
      scale: scale
    };
  }

  function normalizeMotionStyle(v) {
    return String(v || '').toLowerCase() === 'normal' ? 'normal' : 'apple';
  }

  function normalizePhoneProjectAnim(v) {
    var s = String(v || '').toLowerCase();
    return PHONE_PROJECT_ANIMS.indexOf(s) >= 0 ? s : 'scale';
  }

  function resolveTransitionConfig(params) {
    params = params || {};
    var vw = params.vw != null ? Number(params.vw) : (typeof window !== 'undefined' ? window.innerWidth : 1024);
    var isMob = vw <= 760;
    var motionStyle = normalizeMotionStyle(params.motionStyle);
    var phoneAnim = normalizePhoneProjectAnim(params.phoneAnim);
    var dir = params.direction === 'close' ? 'close' : 'open';
    return {
      isMob: isMob,
      motionStyle: motionStyle,
      phoneAnim: phoneAnim,
      mode: 'compositor',
      useHeroMorph: false,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      duration: dir === 'close' ? 210 : 240
    };
  }

  function scaleShadowCss(shadowCss, scale) {
    var s = String(shadowCss || '').trim();
    if (!s || s === 'none') return s;
    var z = Number(scale);
    if (!(z > 0) || Math.abs(z - 1) < 0.005) return s;
    return s.replace(/(-?\d+(?:\.\d+)?)px/g, function (_m, num) {
      var val = Math.round(parseFloat(num) * z * 100) / 100;
      return val + 'px';
    });
  }

  function create(opts) {
    opts = opts || {};
    var cfg = {
      root: opts.root || document.body,
      cardFor: opts.cardFor || null,
      render: opts.render || null,
      onBack: opts.onBack || null,
      onChange: opts.onChange || null,
      onAction: opts.onAction || null,
      getMotionStyle: typeof opts.getMotionStyle === 'function' ? opts.getMotionStyle : null,
      getPhoneAnim: typeof opts.getPhoneAnim === 'function' ? opts.getPhoneAnim : null,
      getModalScale: typeof opts.getModalScale === 'function' ? opts.getModalScale : null,
      motionStyle: opts.motionStyle || 'apple',
      phoneAnim: opts.phoneAnim || 'scale',
      maxWidth: opts.maxWidth || 720,
      duration: opts.duration || EASE_MS
    };

    function currentModalScale() {
      var raw = cfg.getModalScale ? Number(cfg.getModalScale()) : 1;
      if (!isFinite(raw) || raw <= 0) return 1;
      return Math.max(0.6, Math.min(1.6, raw));
    }

    function applyModalScaleVars() {
      var sc = currentModalScale();
      var fs = Math.max(0.8, Math.min(1.25, sc));
      pv.style.setProperty('--pv-scale', String(sc));
      pv.style.setProperty('--pv-scale-fs', String(fs));
      return sc;
    }

    var projects = [];
    var cur = null;
    var isOpen = false;
    var busy = false;
    var animating = false;
    var returnFocus = null;
    var settleTimer = null;
    var closeTimer = null;
    var playInTimer = null;
    var playHopTimer = null;
    var arrowHintTimer = null;
    var arrowPeekTimer = null;
    var arrowHintRaf = 0;
    var usedKeyboard = false;
    var activeAnims = [];
    var settleCalls = 0;

    var dim = el('div', 'pv-dim');
    var pv = el('div', 'pv');
    pv.setAttribute('role', 'dialog');
    pv.setAttribute('aria-modal', 'true');
    pv.setAttribute('aria-hidden', 'true');
    pv.tabIndex = -1;

    var sc = el('div', 'pv-scroll');
    var imgBox = el('div', 'pv-img');
    var track = el('div', 'pv-track');
    imgBox.appendChild(track);

    var slides = [];
    var dots = [];
    var countEl = null;
    var index = 0;
    var trackAnim = null;

    function isTouchInteraction() {
      var docEl = typeof document !== 'undefined' ? document.documentElement : null;
      if (docEl && docEl.classList) {
        if (docEl.classList.contains('ptr-touch')) return true;
        if (docEl.classList.contains('ptr-mouse')) return false;
      }
      return !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches);
    }

    var prevBtn = el('button', 'pv-arrow pv-prev');
    prevBtn.type = 'button';
    prevBtn.setAttribute('aria-label', 'Previous picture');
    prevBtn.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
    prevBtn.addEventListener('click', function () {
      if (!animating && !busy) {
        if (isTouchInteraction()) triggerArrowHint();
        else clearArrowHint();
        stepMedia(-1);
      }
    });

    var nextBtn = el('button', 'pv-arrow pv-next');
    nextBtn.type = 'button';
    nextBtn.setAttribute('aria-label', 'Next picture');
    nextBtn.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
    nextBtn.addEventListener('click', function () {
      if (!animating && !busy) {
        if (isTouchInteraction()) triggerArrowHint();
        else clearArrowHint();
        stepMedia(1);
      }
    });

    imgBox.appendChild(prevBtn);
    imgBox.appendChild(nextBtn);

    var bottom = el('div', 'pv-bottom');
    var body = el('div', 'pv-body');
    var ring = el('div', 'pv-ring');
    ring.setAttribute('aria-hidden', 'true');
    var divider = el('div', 'pv-divider');
    divider.setAttribute('aria-hidden', 'true');
    imgBox.appendChild(divider);
    bottom.appendChild(body);
    sc.appendChild(imgBox);
    sc.appendChild(bottom);
    pv.appendChild(sc);
    pv.appendChild(ring);
    cfg.root.appendChild(dim);
    cfg.root.appendChild(pv);

    function viewportBox() {
      var vw = window.innerWidth;
      var vh = window.innerHeight;
      var offsetLeft = 0;
      var offsetTop = 0;
      var docEl = document.documentElement;
      if (docEl && docEl.classList && docEl.classList.contains('editing') && !docEl.classList.contains('editor-float')) {
        offsetTop = 56;
        vh = Math.max(220, vh - 56);
        if (vw >= 900) {
          vw = Math.max(320, vw - 340);
        } else {
          var inspEl = document.querySelector ? document.querySelector('.insp') : null;
          var inspH = inspEl ? (inspEl.offsetHeight || 320) : 320;
          vh = Math.max(220, vh - inspH);
        }
      } else if (docEl && docEl.classList && docEl.classList.contains('editing')) {
        offsetTop = 56;
        vh = Math.max(220, vh - 56);
      }
      return { vw: vw, vh: vh, offsetLeft: offsetLeft, offsetTop: offsetTop };
    }

    function applyProjectTheme(project) {
      var vars = resolveProjectTheme(project);
      THEME_VARS.forEach(function (k) {
        if (vars[k]) pv.style.setProperty(k, vars[k]);
        else pv.style.removeProperty(k);
      });
      if (vars['--pt-dim-bg']) dim.style.setProperty('--pv-dim-bg', vars['--pt-dim-bg']);
      else dim.style.removeProperty('--pv-dim-bg');
    }

    function clearProjectTheme() {
      THEME_VARS.forEach(function (k) {
        pv.style.removeProperty(k);
      });
      dim.style.removeProperty('--pv-dim-bg');
    }

    function dur(ms) { return reduced() ? 0 : ms; }

    function currentMotionStyle() {
      var raw = cfg.getMotionStyle ? cfg.getMotionStyle() : (document.documentElement.getAttribute('data-motion') || cfg.motionStyle);
      return normalizeMotionStyle(raw);
    }

    function currentPhoneAnim() {
      var raw = cfg.getPhoneAnim ? cfg.getPhoneAnim() : (document.documentElement.getAttribute('data-phone-anim') || cfg.phoneAnim);
      return normalizePhoneProjectAnim(raw);
    }

    function morphTiming(direction) {
      var vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
      var resolved = resolveTransitionConfig({
        vw: vw,
        motionStyle: currentMotionStyle(),
        phoneAnim: currentPhoneAnim(),
        direction: direction,
        baseDuration: cfg.duration
      });
      if (reduced()) {
        resolved.duration = 0;
      }
      return resolved;
    }

    function emit(name, extra) {
      var i = cur ? cur.i : -1;
      var detail = { index: i, project: projects[i] || null };
      if (extra) {
        Object.keys(extra).forEach(function (k) { detail[k] = extra[k]; });
      }
      document.dispatchEvent(new CustomEvent(name, { detail: detail }));
    }

    function indexOf(ref) {
      if (typeof ref === 'number') return ref >= 0 && ref < projects.length ? ref : -1;
      for (var k = 0; k < projects.length; k++) if (projects[k].id === ref) return k;
      return -1;
    }

    function requestBack() {
      if (cfg.onBack) cfg.onBack();
      else close();
    }

    function slideMedia(sl) {
      return sl ? sl.querySelector('.pv-embed, video, img, .pv-file') : null;
    }

    function projectRatio() {
      for (var k = 0; k < slides.length; k++) {
        var im = slides[k].querySelector('img');
        if (im && im.naturalWidth && im.naturalHeight) return im.naturalWidth / im.naturalHeight;
        var vid = slides[k].querySelector('video');
        if (vid && vid.videoWidth && vid.videoHeight) return vid.videoWidth / vid.videoHeight;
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

    function formatSlideFileSize(bytes) {
      var n = Number(bytes);
      if (!(n > 0) || !isFinite(n)) return '';
      if (n < 1024) return Math.round(n) + ' B';
      if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
      return (n / 1048576).toFixed(1) + ' MB';
    }

    function ensureSlideLoaded(k) {
      var sl = slides[k];
      if (!sl) return;
      var im = sl.querySelector('img');
      if (im && !im.getAttribute('src')) {
        var imgSrc = im.getAttribute('data-src');
        if (imgSrc) {
          im.decoding = 'async';
          im.src = imgSrc;
          im.removeAttribute('data-src');
        }
      }
      var v = sl.querySelector('video');
      if (v && !v.getAttribute('src')) {
        var vSrc = v.getAttribute('data-src');
        if (vSrc) {
          v.preload = 'metadata';
          v.src = vSrc;
          v.removeAttribute('data-src');
        }
      }
      var au = sl.querySelector('audio');
      if (au && !au.getAttribute('src')) {
        var aSrc = au.getAttribute('data-src');
        if (aSrc) {
          au.preload = 'metadata';
          au.src = aSrc;
          au.removeAttribute('data-src');
        }
      }
    }

    function hydrateAdjacentImages(activeIdx) {
      if (!slides.length) return;
      [activeIdx - 1, activeIdx + 1].forEach(function (k) {
        if (k < 0 || k >= slides.length) return;
        var sl = slides[k];
        var im = sl && sl.querySelector('img');
        if (im && !im.getAttribute('src')) {
          var src = im.getAttribute('data-src');
          if (src) {
            im.decoding = 'async';
            im.src = src;
            im.removeAttribute('data-src');
          }
        }
      });
    }

    function releaseTrackMedia() {
      for (var k = 0; k < slides.length; k++) {
        var f = slides[k].querySelector('iframe');
        if (f) f.setAttribute('src', 'about:blank');
        var v = slides[k].querySelector('video');
        if (v) {
          try { if (!v.paused) v.pause(); } catch (x) {}
          var vSrc = v.getAttribute('src');
          if (vSrc) {
            v.setAttribute('data-src', vSrc);
            v.removeAttribute('src');
            try { v.load(); } catch (x) {}
          }
        }
      }
    }

    function buildSlides(list, activeIdx) {
      releaseTrackMedia();
      track.textContent = '';
      slides = [];
      var act = activeIdx != null ? activeIdx : 0;
      list.forEach(function (item, idx) {
        var eager = shouldEagerLoadSlide(idx, act, item);
        var sl = el('div', 'pv-slide');
        if (item.embed) {
          var wrap = el('div', 'pv-embed');
          if (item.aspect) wrap.style.aspectRatio = String(item.aspect);
          var f = el('iframe');
          f.setAttribute('data-src', item.src);
          f.setAttribute('src', 'about:blank');
          f.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture; encrypted-media');
          f.setAttribute('allowfullscreen', 'allowfullscreen');
          f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
          f.setAttribute('title', (cur && cur.title) || 'Video');
          wrap.appendChild(f);
          sl.appendChild(wrap);
        } else if (item.video) {
          var v = el('video', 'pv-video');
          if (item.aspect > 0) v.style.aspectRatio = String(item.aspect);
          v.controls = true;
          v.playsInline = true;
          if (eager) {
            v.preload = 'metadata';
            v.src = item.src;
          } else {
            v.preload = 'none';
            v.setAttribute('data-src', item.src);
          }
          v.addEventListener('loadedmetadata', function () {
            if (v.videoWidth > 0 && v.videoHeight > 0) {
              v.style.aspectRatio = v.videoWidth + ' / ' + v.videoHeight;
            }
            applyEmbedRatio();
            if (slides[index] === sl && isOpen && !animating) settle(true);
          });
          sl.appendChild(v);
        } else if (item.file || item.audio) {
          var fc = el('div', 'pv-file');
          var fallbackName = (String(item.src || '').split('/').pop() || 'file').split('?')[0];
          var fileName = item.name || fallbackName;
          var extText = (item.ext || (fileName.indexOf('.') > 0 ? fileName.split('.').pop() : '') || (item.audio ? 'AUDIO' : 'FILE')).toUpperCase();
          fc.appendChild(el('span', 'pv-file-badge', extText));
          fc.appendChild(el('p', 'pv-file-name', fileName));
          var szText = formatSlideFileSize(item.size);
          if (szText) fc.appendChild(el('p', 'pv-file-meta', szText));
          if (item.audio && item.src) {
            var au = el('audio');
            au.controls = true;
            if (eager) {
              au.preload = 'metadata';
              au.src = item.src;
            } else {
              au.preload = 'none';
              au.setAttribute('data-src', item.src);
            }
            fc.appendChild(au);
          }
          if (item.src) {
            var dl = el('a', 'btn pv-file-dl', 'Download');
            dl.href = item.src;
            dl.setAttribute('download', fileName);
            fc.appendChild(dl);
          }
          sl.appendChild(fc);
        } else if (item.src) {
          var im = el('img');
          im.decoding = 'async';
          im.alt = '';
          if (eager) {
            im.fetchPriority = idx === act ? 'high' : 'auto';
            im.src = item.src;
          } else {
            im.setAttribute('data-src', item.src);
          }
          im.addEventListener('load', function () {
            applyEmbedRatio();
            /* Never settle while a shell animation is in progress or before width is final */
            if (slides[index] === sl && isOpen && !animating) settle(true);
          });
          sl.appendChild(im);
        }
        track.appendChild(sl);
        slides.push(sl);
      });
      applyEmbedRatio();
      var multi = list.length > 1;
      prevBtn.hidden = !multi;
      nextBtn.hidden = !multi;
    }

    function activateVideo(i) {
      for (var k = 0; k < slides.length; k++) {
        var f = slides[k].querySelector('iframe');
        if (f) {
          var want = k === i ? (f.getAttribute('data-src') || 'about:blank') : 'about:blank';
          if (f.getAttribute('src') !== want) f.setAttribute('src', want);
        }
        var v = slides[k].querySelector('video');
        if (v && k !== i && !v.paused) {
          try { v.pause(); } catch (x) {}
        }
      }
    }

    function blankEmbeds() {
      releaseTrackMedia();
    }

    function pauseVideos() {
      for (var k = 0; k < slides.length; k++) {
        var v = slides[k].querySelector('video');
        if (v && !v.paused) {
          try { v.pause(); } catch (x) {}
        }
      }
    }

    function videoReady(v) {
      if (!v || !v.getAttribute('src')) return Promise.resolve();
      if (v.readyState >= 1 && v.videoWidth > 0) return Promise.resolve();
      return new Promise(function (res) {
        var t = setTimeout(res, 700);
        v.addEventListener('loadedmetadata', function () { clearTimeout(t); res(); }, { once: true });
        v.addEventListener('error', function () { clearTimeout(t); res(); }, { once: true });
      });
    }

    function firstReady() {
      var sl = slides[0];
      var m = sl && sl.querySelector('img');
      if (m) return imageReady(m);
      var v = sl && sl.querySelector('video');
      if (v) return videoReady(v);
      return Promise.resolve();
    }

    function clearSettleTransition() {
      if (settleTimer) {
        clearTimeout(settleTimer);
        settleTimer = null;
      }
      pv.classList.remove('pv-settling');
      pv.style.transition = '';
      imgBox.style.transition = '';
    }

    function slideNaturalHeight(sl, fallbackWidth) {
      if (!sl) return 0;
      var aspect = slideAspectRatio(sl);
      var pvCs = typeof getComputedStyle === 'function' ? getComputedStyle(pv) : null;
      var bw = (parseFloat(pvCs && pvCs.borderLeftWidth) || 2) + (parseFloat(pvCs && pvCs.borderRightWidth) || 2);
      if (aspect > 0 && fallbackWidth > bw) {
        return Math.round((fallbackWidth - bw) / aspect);
      }
      var prevAlign = track.style.alignItems;
      var prevSlH = sl.style.height;
      track.style.alignItems = 'flex-start';
      sl.style.height = 'auto';
      var media = slideMedia(sl);
      var h = 0;
      if (media) {
        h = Math.round(media.getBoundingClientRect().height) || media.offsetHeight || 0;
      }
      if (!h) {
        h = Math.round(sl.getBoundingClientRect().height) || sl.offsetHeight || 0;
      }
      sl.style.height = prevSlH;
      track.style.alignItems = prevAlign;

      if (!h) {
        var r = projectRatio();
        if (r > 0) {
          h = Math.round((imgBox.clientWidth || Math.max(80, fallbackWidth - bw)) / r);
        }
      }
      return h;
    }

    /* Measures the exact settled target rect at final width w without disturbing
       running transitions or leaving pv in an auto-sized state. */
    function measureSettledBox(w, slideH, splitOpt) {
      var vp = viewportBox();
      var aspect = slideAspectRatio(slides[index]);
      var pvCs = typeof getComputedStyle === 'function' ? getComputedStyle(pv) : null;
      var bw = (parseFloat(pvCs && pvCs.borderLeftWidth) || 2) + (parseFloat(pvCs && pvCs.borderRightWidth) || 2);
      var splitMode = splitOpt != null ? !!splitOpt : pv.classList.contains('is-split');
      var modalSc = applyModalScaleVars();
      if (splitMode) {
        var splitGeom = computeBoxGeometry({
          vw: vp.vw,
          vh: vp.vh,
          offsetLeft: vp.offsetLeft,
          offsetTop: vp.offsetTop,
          maxWidth: w || cfg.maxWidth,
          naturalHeight: 0,
          aspect: aspect,
          borderWidth: bw,
          scale: modalSc,
          split: true
        });
        splitGeom.slideH = 0;
        return splitGeom;
      }

      var prevPvW = pv.style.width;
      var prevPvH = pv.style.height;
      var prevImgH = imgBox.style.height;
      var prevScPos = sc.style.position;
      var prevBodyH = body.style.height;

      pv.classList.add('pv-no-trans');
      pv.style.width = w + 'px';
      pv.style.height = 'auto';
      if (slideH > 0) imgBox.style.height = slideH + 'px';
      else imgBox.style.height = '';
      sc.style.position = 'relative';
      body.style.height = '';

      void pv.offsetWidth;
      var natural = Math.ceil(pv.getBoundingClientRect().height || pv.offsetHeight || (sc.offsetHeight + 4));

      pv.style.width = prevPvW;
      pv.style.height = prevPvH;
      imgBox.style.height = prevImgH;
      sc.style.position = prevScPos;
      body.style.height = prevBodyH;
      pv.classList.remove('pv-no-trans');

      var geom = computeBoxGeometry({
        vw: vp.vw,
        vh: vp.vh,
        offsetLeft: vp.offsetLeft,
        offsetTop: vp.offsetTop,
        maxWidth: w || cfg.maxWidth,
        naturalHeight: natural,
        scale: 1,
        split: false
      });
      geom.slideH = slideH;
      return geom;
    }

    function slideAspectRatio(sl) {
      if (!sl) return 0;
      var im = sl.querySelector('img');
      if (im && im.naturalWidth > 0 && im.naturalHeight > 0) {
        return im.naturalWidth / im.naturalHeight;
      }
      var vid = sl.querySelector('video');
      if (vid) {
        if (vid.videoWidth > 0 && vid.videoHeight > 0) return vid.videoWidth / vid.videoHeight;
        var vr = parseAspectCss(vid.style.aspectRatio);
        if (vr > 0) return vr;
      }
      var emb = sl.querySelector('.pv-embed');
      if (emb) {
        var er = parseAspectCss(emb.style.aspectRatio);
        if (er > 0) return er;
      }
      return 0;
    }

    function measureBodyHeightAtWidth(candW) {
      var prevNoTrans = pv.classList.contains('pv-no-trans');
      var prevPvW = pv.style.width;
      var prevBodyH = body.style.height;
      if (!prevNoTrans) pv.classList.add('pv-no-trans');
      pv.style.width = candW + 'px';
      body.style.height = '';
      void pv.offsetWidth;
      var bh = Math.ceil(body.getBoundingClientRect().height || body.offsetHeight || 0);
      pv.style.width = prevPvW;
      body.style.height = prevBodyH;
      if (!prevNoTrans) pv.classList.remove('pv-no-trans');
      return bh;
    }

    function syncBodyMaxWidth(vp, splitOpt) {
      var box = vp || viewportBox();
      var modalSc = applyModalScaleVars();
      if (splitOpt) {
        pv.style.setProperty('--pt-body-max', '100%');
        return 0;
      }
      var pvCs = typeof getComputedStyle === 'function' ? getComputedStyle(pv) : null;
      var bw = (parseFloat(pvCs && pvCs.borderLeftWidth) || 2) + (parseFloat(pvCs && pvCs.borderRightWidth) || 2);
      var bodyMax = computeBodyMaxWidth(box.vw, cfg.maxWidth, bw, modalSc);
      pv.style.setProperty('--pt-body-max', bodyMax + 'px');
      return bodyMax;
    }

    function layoutConfigForSlide(sl, vp) {
      var modalSc = applyModalScaleVars();
      var aspect = slideAspectRatio(sl);
      var pvCs = typeof getComputedStyle === 'function' ? getComputedStyle(pv) : null;
      var imgCs = typeof getComputedStyle === 'function' ? getComputedStyle(imgBox) : null;
      var bw = (parseFloat(pvCs && pvCs.borderLeftWidth) || 2) + (parseFloat(pvCs && pvCs.borderRightWidth) || 2);
      var bhBorder = (parseFloat(pvCs && pvCs.borderTopWidth) || 2) + (parseFloat(pvCs && pvCs.borderBottomWidth) || 2) + (parseFloat(imgCs && imgCs.borderBottomWidth) || 2);
      var baseW = computeFinalWidth(vp.vw, cfg.maxWidth, modalSc);
      var probeW = vp.vw <= 760 ? baseW : Math.min(baseW, 500);
      var bodyH = measureBodyHeightAtWidth(probeW);
      var splitMode = shouldSplitLayout({
        vw: vp.vw,
        vh: vp.vh,
        aspect: aspect,
        bodyHeight: bodyH,
        borderWidth: bw,
        borderHeight: bhBorder
      });
      if (splitMode) {
        var sg = computeSplitBoxGeometry({
          vw: vp.vw,
          vh: vp.vh,
          aspect: aspect,
          borderWidth: bw,
          scale: modalSc
        });
        return { split: true, width: sg.width, mediaColW: sg.mediaColW, aspect: aspect };
      }
      var estW = computeFinalWidthForSlide({
        vw: vp.vw,
        vh: vp.vh,
        maxWidth: cfg.maxWidth,
        scale: modalSc,
        aspect: aspect,
        borderWidth: bw,
        borderHeight: bhBorder,
        bodyHeight: bodyH
      });
      var finalBodyH = Math.round(estW) !== probeW ? measureBodyHeightAtWidth(estW) : bodyH;
      var w = computeFinalWidthForSlide({
        vw: vp.vw,
        vh: vp.vh,
        maxWidth: cfg.maxWidth,
        scale: modalSc,
        aspect: aspect,
        borderWidth: bw,
        borderHeight: bhBorder,
        bodyHeight: finalBodyH
      });
      var splitAfter = shouldSplitLayout({
        vw: vp.vw,
        vh: vp.vh,
        aspect: aspect,
        bodyHeight: finalBodyH,
        borderWidth: bw,
        borderHeight: bhBorder
      });
      if (splitAfter) {
        var sg2 = computeSplitBoxGeometry({ vw: vp.vw, vh: vp.vh, aspect: aspect, borderWidth: bw, scale: modalSc });
        return { split: true, width: sg2.width, mediaColW: sg2.mediaColW, aspect: aspect };
      }
      return { split: false, width: w, mediaColW: 0, aspect: aspect };
    }

    /* Unified settle function: called ONCE after open's shell width is final,
       and called by picture-change (showMedia), project-change (go), late image
       load, and window resize. Never runs while an open/close/go animation is active. */
    function settle(animate) {
      if (animating) return null;
      var sl = slides[index];
      if (!sl) return null;

      settleCalls += 1;
      var modalSc = applyModalScaleVars();
      var vp = viewportBox();
      var lc = layoutConfigForSlide(sl, vp);
      var splitMode = lc.split;
      var anim = animate !== false && !reduced();

      /* Capture current in-flight pixels BEFORE measuring target width so transitions never jump */
      var curRect = rectOf(pv);
      var curImgH = Math.round(imgBox.getBoundingClientRect().height) || imgBox.offsetHeight;

      pv.classList.toggle('is-split', splitMode);
      if (splitMode && lc.mediaColW > 0) pv.style.setProperty('--pv-split-col', lc.mediaColW + 'px');
      else pv.style.removeProperty('--pv-split-col');
      syncBodyMaxWidth(vp, splitMode);

      var w = lc.width;

      /* Measure slide height at final width w */
      if (Math.round(pv.getBoundingClientRect().width) !== w) {
        pv.classList.add('pv-no-trans');
        pv.style.width = w + 'px';
        void pv.offsetWidth;
        pv.classList.remove('pv-no-trans');
      }

      var rawSlideH = splitMode ? 0 : slideNaturalHeight(sl, w);
      var slideH = splitMode ? 0 : rawSlideH;
      if (!splitMode && !(lc.aspect > 0) && rawSlideH > 0) {
        slideH = computeConstrainedSlideHeight({ naturalHeight: rawSlideH, vw: vp.vw, vh: vp.vh, scale: modalSc });
      }
      var to = measureSettledBox(w, slideH, splitMode);
      var splitContain = false;
      if (splitMode && lc.aspect > 0 && to.mediaColW > 0 && to.height > 4) {
        var splitColAr = to.mediaColW / Math.max(80, to.height - 4);
        splitContain = lc.aspect > splitColAr * 1.18;
      }
      pv.classList.toggle('pv-split-contain', splitContain);

      clearSettleTransition();

      if (!anim || to.split) {
        pv.classList.add('pv-no-trans');
        pv.style.left = to.left + 'px';
        pv.style.top = to.top + 'px';
        pv.style.width = to.width + 'px';
        pv.style.height = to.height + 'px';
        if (!to.split && slideH > 0) imgBox.style.height = slideH + 'px';
        else imgBox.style.height = '';
        sc.style.overflowY = to.split ? 'hidden' : (to.scrollable ? 'auto' : 'hidden');
        void pv.offsetWidth;
        pv.classList.remove('pv-no-trans');
        fitSingleLineEyebrow();
        emit('pt:settle', { animate: false, target: to });
        return to;
      }

      /* Park synchronously at current in-flight dimensions, then transition cleanly */
      pv.classList.add('pv-no-trans');
      pv.style.left = Math.round(curRect.left) + 'px';
      pv.style.top = Math.round(curRect.top) + 'px';
      pv.style.width = Math.round(curRect.width) + 'px';
      pv.style.height = Math.round(curRect.height) + 'px';
      if (curImgH > 0) imgBox.style.height = curImgH + 'px';
      void pv.offsetWidth;
      pv.classList.remove('pv-no-trans');

      var settleEase = currentMotionStyle() === 'apple' ? APPLE_CURVE : SETTLE_CURVE;
      var settleRule = SETTLE_MS + 'ms ' + settleEase;
      pv.classList.add('pv-settling');
      pv.style.transition =
        'top ' + settleRule + ', left ' + settleRule +
        ', width ' + settleRule + ', height ' + settleRule;
      imgBox.style.transition = 'height ' + settleRule;
      sc.style.overflowY = to.scrollable ? 'auto' : 'hidden';

      pv.style.left = to.left + 'px';
      pv.style.top = to.top + 'px';
      pv.style.width = to.width + 'px';
      pv.style.height = to.height + 'px';
      if (slideH > 0) imgBox.style.height = slideH + 'px';

      settleTimer = setTimeout(clearSettleTransition, SETTLE_MS + 60);
      fitSingleLineEyebrow();
      emit('pt:settle', { animate: true, target: to });
      return to;
    }

    function resetTrackOrder() {
      for (var k = 0; k < slides.length; k++) {
        slides[k].style.order = '';
      }
    }

    function stopTrackAnim(commitToIndex) {
      if (trackAnim) {
        try { trackAnim.cancel(); } catch (x) {}
        trackAnim = null;
      }
      resetTrackOrder();
      if (typeof commitToIndex === 'number') {
        track.style.transform = 'translateX(' + (-100 * commitToIndex) + '%)';
      }
    }

    function currentTrackPct() {
      var w = imgBox.clientWidth || track.getBoundingClientRect().width || 1;
      var cs = typeof getComputedStyle === 'function' ? getComputedStyle(track) : null;
      var tr = cs && cs.transform;
      if (tr && tr !== 'none') {
        var m = tr.match(/matrix\(([^)]+)\)/);
        if (m) {
          var parts = m[1].split(',');
          var tx = parseFloat(parts[4]) || 0;
          return (tx / w) * 100;
        }
      }
      return -100 * index;
    }

    function syncDots() {
      for (var k = 0; k < dots.length; k++) {
        var on = k === index;
        dots[k].classList.toggle('is-active', on);
        if (on) dots[k].setAttribute('aria-current', 'true');
        else dots[k].removeAttribute('aria-current');
      }
      if (countEl) {
        countEl.textContent = (index + 1) + ' / ' + slides.length;
      }
    }

    function showMedia(i, animate, wrapDir) {
      var n = slides.length;
      if (!n) return;
      i = Math.max(0, Math.min(n - 1, i));
      var prevIndex = index;
      var anim = animate !== false && !reduced();

      var startPct = -100 * prevIndex;
      var endPct = -100 * i;
      var dir = typeof wrapDir === 'number' ? wrapDir : 0;
      var wrappingLeft = anim && n > 1 && dir < 0 && prevIndex === 0 && i === n - 1;
      var wrappingRight = anim && n > 1 && dir > 0 && prevIndex === n - 1 && i === 0;

      if (trackAnim && !wrappingLeft && !wrappingRight) {
        var hadOrder = slides.some(function (sl) { return !!(sl.style && sl.style.order); });
        if (!hadOrder) {
          startPct = currentTrackPct();
        }
      }
      stopTrackAnim();

      index = i;
      if (cur) cur.mi = i;
      ensureSlideLoaded(i);
      syncDots();
      activateVideo(i);
      if (isOpen && !animating) hydrateAdjacentImages(i);

      if (!anim || startPct === endPct) {
        track.style.transition = 'none';
        track.style.transform = 'translateX(' + endPct + '%)';
        void track.offsetWidth;
        track.style.transition = '';
      } else {
        var trackEase = currentMotionStyle() === 'apple' ? APPLE_CURVE : SETTLE_CURVE;
        if (wrappingLeft) {
          slides[n - 1].style.order = '-1';
          startPct = -100;
          endPct = 0;
          track.style.transform = 'translateX(' + (-100 * i) + '%)';
          var waLeft = track.animate(
            [{ transform: 'translateX(' + startPct + '%)' }, { transform: 'translateX(' + endPct + '%)' }],
            { duration: SETTLE_MS, easing: trackEase, fill: 'forwards' }
          );
          trackAnim = waLeft;
          if (waLeft && waLeft.finished) {
            waLeft.finished.then(function () {
              if (trackAnim !== waLeft) return;
              trackAnim = null;
              resetTrackOrder();
              track.style.transform = 'translateX(' + (-100 * i) + '%)';
              try { waLeft.cancel(); } catch (x) {}
            }).catch(function () {});
          }
        } else if (wrappingRight) {
          slides[0].style.order = String(n);
          startPct = -100 * Math.max(0, n - 2);
          endPct = -100 * (n - 1);
          track.style.transform = 'translateX(' + (-100 * i) + '%)';
          var waRight = track.animate(
            [{ transform: 'translateX(' + startPct + '%)' }, { transform: 'translateX(' + endPct + '%)' }],
            { duration: SETTLE_MS, easing: trackEase, fill: 'forwards' }
          );
          trackAnim = waRight;
          if (waRight && waRight.finished) {
            waRight.finished.then(function () {
              if (trackAnim !== waRight) return;
              trackAnim = null;
              resetTrackOrder();
              track.style.transform = 'translateX(' + (-100 * i) + '%)';
              try { waRight.cancel(); } catch (x) {}
            }).catch(function () {});
          }
        } else {
          track.style.transform = 'translateX(' + endPct + '%)';
          var wa = track.animate(
            [{ transform: 'translateX(' + startPct + '%)' }, { transform: 'translateX(' + endPct + '%)' }],
            { duration: SETTLE_MS, easing: trackEase }
          );
          trackAnim = wa;
          if (wa && wa.finished) {
            wa.finished.then(function () {
              if (trackAnim !== wa) return;
              trackAnim = null;
            }).catch(function () {});
          }
        }
      }

      /* Call the unified settle function ONLY when not in a shell animation */
      if (!animating) {
        settle(anim);
      }
    }

    function stepMedia(d) {
      var n = slides.length;
      if (n < 2) return;
      showMedia((index + d + n) % n, true, d);
    }

    /* Swipe left/right or tap on the photo area (phones/touch) */
    var swX = 0, swY = 0, swOn = false, lastTouchSwipeAt = 0;
    function finishImgSwipe(dx, dy, targetEl) {
      if (Date.now() - lastTouchSwipeAt < 250) return;
      if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.15 && !animating && !busy) {
        lastTouchSwipeAt = Date.now();
        triggerArrowHint();
        stepMedia(dx < 0 ? 1 : -1);
      } else if (Math.abs(dx) < 14 && Math.abs(dy) < 14 && !animating && !busy) {
        if (!targetEl || !targetEl.closest || !targetEl.closest('video, iframe, button, a')) {
          triggerArrowHint();
        }
      }
    }
    imgBox.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      if (e.target && e.target.closest && e.target.closest('.pv-arrow, button, a, video, iframe')) { swOn = false; return; }
      swX = e.clientX; swY = e.clientY; swOn = true;
    });
    imgBox.addEventListener('pointerup', function (e) {
      if (!swOn) return;
      swOn = false;
      finishImgSwipe(e.clientX - swX, e.clientY - swY, e.target);
    });
    imgBox.addEventListener('pointercancel', function () { swOn = false; });
    imgBox.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      if (e.target && e.target.closest && e.target.closest('.pv-arrow, button, a, video, iframe')) return;
      swX = e.touches[0].clientX; swY = e.touches[0].clientY; swOn = true;
    }, { passive: true });
    imgBox.addEventListener('touchend', function (e) {
      if (!swOn || !e.changedTouches || !e.changedTouches.length) return;
      swOn = false;
      var t = e.changedTouches[0];
      finishImgSwipe(t.clientX - swX, t.clientY - swY, e.target);
    }, { passive: true });

    function safeBtnUrl(u) {
      var s = String(u || '').trim();
      if (!s) return '';
      if (/^(?:https?:|mailto:|tel:|\/|#)/i.test(s)) return s;
      return '';
    }

    function validModalPos(v) {
      return (v === 'in-nav-mid' || v === 'beside-text' || v === 'above-text' || v === 'top-head' || v === 'below-nav') ? v : 'above-nav';
    }

    function normalizedProjectActions(p) {
      var list = Array.isArray(p && p.buttons) ? p.buttons : [];
      if (!list.length && p && p.url) {
        list = [{
          label: (p.urlLabel || '').trim() || 'Visit',
          action: 'link',
          url: p.url,
          openTarget: p.urlOpenTarget || 'newtab',
          style: p.urlStyle || 'accent',
          modalPos: p.urlModalPos || 'above-nav',
          align: p.urlAlign || 'left',
          scale: (p.urlScale != null && p.urlScale !== '') ? Number(p.urlScale) : 100,
          offsetX: Number(p.urlOffsetX) || 0,
          offsetY: Number(p.urlOffsetY) || 0
        }];
      }
      return list.filter(function (b) {
        return b && (String(b.label || '').trim() || String(b.url || '').trim() || (b.action && b.action !== 'link'));
      });
    }

    function buildActionBtnEl(b, p) {
      var act = b.action || 'link';
      var st = (b.style === 'solid' || b.style === 'outline') ? b.style : 'accent';
      var label = String(b.label || '').trim() || (act === 'link' ? 'Visit' : 'Open');
      var btnEl;
      if (act === 'link' && !cfg.onAction) {
        var href = safeBtnUrl(b.url) || '#';
        btnEl = document.createElement('a');
        btnEl.className = 'pv-btn pv-action-btn is-' + st;
        btnEl.textContent = label;
        btnEl.href = href;
        if (b.openTarget !== 'same' && /^https?:/i.test(href)) {
          btnEl.target = '_blank';
          btnEl.rel = 'noopener noreferrer';
        }
      } else if (act === 'link') {
        var lHref = safeBtnUrl(b.url) || '#';
        btnEl = document.createElement('a');
        btnEl.className = 'pv-btn pv-action-btn is-' + st;
        btnEl.textContent = label;
        btnEl.href = lHref;
        if (b.openTarget !== 'same' && /^https?:/i.test(lHref)) {
          btnEl.target = '_blank';
          btnEl.rel = 'noopener noreferrer';
        }
        btnEl.addEventListener('click', function (e) {
          if (cfg.onAction && cfg.onAction(b, p, e) === false) e.preventDefault();
        });
      } else {
        btnEl = document.createElement('button');
        btnEl.type = 'button';
        btnEl.className = 'pv-btn pv-action-btn is-' + st;
        btnEl.textContent = label;
        btnEl.addEventListener('click', function (e) {
          if (cfg.onAction) cfg.onAction(b, p, e);
        });
      }
      if (b.bg && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(b.bg.trim())) {
        btnEl.style.background = b.bg.trim();
      }
      if (b.fg && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(b.fg.trim())) {
        btnEl.style.color = b.fg.trim();
      }
      if (b.border && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(b.border.trim())) {
        btnEl.style.borderColor = b.border.trim();
      }
      var ox = Math.max(-160, Math.min(160, Number(b.offsetX) || 0));
      var oy = Math.max(-120, Math.min(120, Number(b.offsetY) || 0));
      var scPct = Math.max(50, Math.min(200, Number(b.scale) || 100));
      if (scPct !== 100) btnEl.style.setProperty('--btn-scale', String(scPct / 100));
      if (ox) btnEl.style.setProperty('--btn-ox', ox + 'px');
      if (oy) btnEl.style.setProperty('--btn-oy', oy + 'px');
      if (b.cursorOn) {
        btnEl.setAttribute('data-cursor', b.cursorStyle || 'invert');
        btnEl.setAttribute('data-cursor-label', b.cursorText || label);
      }
      return btnEl;
    }

    function renderActionGroup(items, slot, p, liveShow) {
      if (!items || !items.length) return null;
      var cls = 'pv-actions is-' + slot + ((slot === 'in-nav-mid' || slot === 'top-head') ? '' : (' pv-in' + (liveShow ? ' show' : '')));
      var wrap = el('div', cls);
      var al = items[0] && (items[0].align === 'center' || items[0].align === 'right') ? items[0].align : 'left';
      wrap.setAttribute('data-align', al);
      items.forEach(function (b) { wrap.appendChild(buildActionBtnEl(b, p)); });
      return wrap;
    }

    function renderProjectActionSlots(p, liveShow) {
      var groups = { 'top-head': [], 'above-text': [], 'beside-text': [], 'above-nav': [], 'in-nav-mid': [], 'below-nav': [] };
      normalizedProjectActions(p).forEach(function (b) {
        groups[validModalPos(b.modalPos)].push(b);
      });
      var out = {};
      Object.keys(groups).forEach(function (slot) {
        out[slot] = renderActionGroup(groups[slot], slot, p, liveShow);
      });
      return out;
    }

    function syncBodySideClass() {
      body.classList.toggle('has-side-actions', !!body.querySelector('.pv-actions.is-beside-text'));
    }

    function fill(i) {
      var p = projects[i];
      applyProjectTheme(p);
      var card = cur && cur.card;
      var ci = card && card.querySelector('img');
      var src = p.img || (ci && ci.getAttribute('src')) || '';
      cur.media = buildMediaList(p, src);
      cur.title = p.title || 'Video';
      buildSlides(cur.media);
      index = 0;
      cur.mi = 0;
      dots = [];
      countEl = null;
      showMedia(0, false);
      body.textContent = '';

      if (cfg.render) {
        body.classList.remove('has-side-actions');
        cfg.render(body, p, i, projects.length);
      } else {
        var actionSlots = renderProjectActionSlots(p, false);
        var head = el('div', 'pv-head pv-in');
        head.appendChild(el('div', 'pv-eyebrow', ['PROJECT ' + pad(i + 1) + ' / ' + pad(projects.length), p.meta].filter(Boolean).join('  \u00b7  ')));
        if (actionSlots['top-head']) head.appendChild(actionSlots['top-head']);
        if (cur.media.length > 0) {
          var mediaInd = el('div', 'pv-media-ind');
          if (cur.media.length > 1) {
            countEl = el('span', 'pv-count', '1 / ' + cur.media.length);
            mediaInd.appendChild(countEl);
          }
          var dotsWrap = el('div', 'pv-dots');
          dotsWrap.setAttribute('role', 'group');
          dotsWrap.setAttribute('aria-label', 'Project media');
          cur.media.forEach(function (_m, k) {
            var dot = el('button', 'pv-dot');
            dot.type = 'button';
            dot.setAttribute('aria-label', 'Media ' + (k + 1) + ' of ' + cur.media.length);
            dot.addEventListener('click', function () {
              if (!animating && !busy && k !== index) {
                clearArrowHint();
                showMedia(k, true, 0);
              }
            });
            dotsWrap.appendChild(dot);
            dots.push(dot);
          });
          mediaInd.appendChild(dotsWrap);
          head.appendChild(mediaInd);
        }
        body.appendChild(head);
        syncDots();

        if (actionSlots['above-text']) body.appendChild(actionSlots['above-text']);
        var h = el('h2', 'pv-title pv-in');
        letters(h, p.title || '');
        body.appendChild(h);
        if (p.description) body.appendChild(el('p', 'pv-desc pv-in', p.description));
        if (actionSlots['beside-text']) body.appendChild(actionSlots['beside-text']);
        if ((p.facts || []).length) {
          var fw = el('div', 'pv-facts pv-in');
          p.facts.forEach(function (f) {
            var d = el('div', 'pv-fact');
            d.appendChild(el('b', null, f.label));
            d.appendChild(el('span', null, f.value));
            fw.appendChild(d);
          });
          body.appendChild(fw);
        }
        if (actionSlots['above-nav']) body.appendChild(actionSlots['above-nav']);
        var nav = el('div', 'pv-nav pv-in');
        var closeBtn = el('button', 'pv-btn pv-close', 'Close');
        closeBtn.type = 'button';
        closeBtn.addEventListener('click', requestBack);
        nav.appendChild(closeBtn);
        if (actionSlots['in-nav-mid']) nav.appendChild(actionSlots['in-nav-mid']);
        if (projects.length > 1) {
          var nx = el('button', 'pv-btn pv-next', 'Next');
          nx.type = 'button';
          nx.addEventListener('click', function () { go(1); });
          nav.appendChild(nx);
        }
        body.appendChild(nav);
        if (actionSlots['below-nav']) body.appendChild(actionSlots['below-nav']);
        syncBodySideClass();
      }

      [].forEach.call(body.querySelectorAll('.pv-in'), function (n, k) {
        n.style.setProperty('--n', k);
      });
      pv.setAttribute('aria-label', p.title || 'Project');
    }

    function playIn() {
      body.classList.add('show');
      pv.classList.remove('pv-play');
      void pv.offsetWidth;
      pv.classList.add('pv-play');
      clearTimeout(playInTimer);
      playInTimer = setTimeout(function () {
        pv.classList.remove('pv-play');
      }, 1500);
    }

    function playHop() {
      if (reduced()) return;
      pv.classList.remove('pv-hop');
      void pv.offsetWidth;
      pv.classList.add('pv-hop');
      clearTimeout(playHopTimer);
      playHopTimer = setTimeout(function () {
        pv.classList.remove('pv-hop');
      }, 1400);
    }

    function clearArrowHint() {
      if (arrowHintRaf) {
        cancelAnimationFrame(arrowHintRaf);
        arrowHintRaf = 0;
      }
      if (arrowHintTimer) {
        clearTimeout(arrowHintTimer);
        arrowHintTimer = null;
      }
      if (arrowPeekTimer) {
        clearTimeout(arrowPeekTimer);
        arrowPeekTimer = null;
      }
      pv.classList.remove('pv-arrow-hint', 'pv-arrow-peeking');
    }

    function triggerArrowHint() {
      clearArrowHint();
      if (reduced() || !cur || !cur.media || cur.media.length < 2) return;
      pv.classList.add('pv-arrow-peeking');
      arrowHintRaf = requestAnimationFrame(function () {
        arrowHintRaf = 0;
        if (!isOpen || animating || busy) return;
        pv.classList.add('pv-arrow-hint');
        arrowHintTimer = setTimeout(function () {
          arrowHintTimer = null;
          pv.classList.remove('pv-arrow-hint');
          arrowPeekTimer = setTimeout(function () {
            arrowPeekTimer = null;
            pv.classList.remove('pv-arrow-peeking');
          }, 560);
        }, 1300);
      });
    }

    function hideCard(c, v) {
      if (c) c.style.visibility = v ? 'hidden' : '';
    }

    function cardImageHeight(card, cardRect) {
      if (!card || !cardRect) return 0;
      var pvCs = getComputedStyle(pv);
      var pvBorderY = (parseFloat(pvCs.borderTopWidth) || 0) + (parseFloat(pvCs.borderBottomWidth) || 0);
      var maxInnerH = Math.max(0, cardRect.height - pvBorderY);
      var cardImg = card.querySelector('.project-media, img, video');
      if (cardImg) {
        var h = rectOf(cardImg).height;
        if (h > 0) return Math.min(h, maxInnerH);
      }
      return maxInnerH;
    }

    function findCardTitle(card) {
      if (!card) return null;
      return card.querySelector('[data-pt-title], h1, h2, h3, .card-title, .project-title');
    }

    function findCardMeta(card) {
      if (!card) return null;
      return card.querySelector('[data-pt-meta], .card-meta, .project-meta');
    }

    function cardBorderWidths(card, cardZoom) {
      var z = cardZoom || 1;
      var outer = 1;
      var inner = 1;
      if (card) {
        var cs = getComputedStyle(card);
        outer = (parseFloat(cs.borderTopWidth) || 1) * z;
        var media = card.querySelector('.project-media');
        if (media) {
          inner = (parseFloat(getComputedStyle(media).borderBottomWidth) || 1) * z;
        } else {
          inner = outer;
        }
      }
      return {
        outer: Math.max(0.5, Math.round(outer * 100) / 100) + 'px',
        inner: Math.max(0.5, Math.round(inner * 100) / 100) + 'px'
      };
    }

    function buildCardFooterClone(card, cardZoom) {
      if (!card) return null;
      var cardBody = card.querySelector('.project-body');
      if (!cardBody) return null;
      var z = (cardZoom && Math.abs(cardZoom - 1) > 0.005) ? cardZoom : 1;
      var clone = cardBody.cloneNode(true);
      var wrap = el('div', 'pv-card-footer');
      wrap.setAttribute('aria-hidden', 'true');
      var cw = cardBody.offsetWidth || Math.round(cardBody.getBoundingClientRect().width / z);
      if (cw > 0) wrap.style.width = cw + 'px';
      if (z !== 1) wrap.style.zoom = String(z);
      var cardCs = getComputedStyle(card);
      if (cardCs && cardCs.color) wrap.style.color = cardCs.color;
      wrap.appendChild(clone);
      return wrap;
    }

    function fitSingleLineEyebrow() {
      var ey = body.querySelector('.pv-eyebrow');
      if (!ey) return;
      ey.style.fontSize = '';
      ey.style.letterSpacing = '';
      var vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
      if (vw > 760) return;
      var fs = parseFloat(getComputedStyle(ey).fontSize) || 10.5;
      var ls = 0.10;
      while (ey.scrollWidth > ey.clientWidth + 1 && fs > 7.5) {
        fs = Math.max(7.5, fs - 0.5);
        ls = Math.max(0.03, ls - 0.015);
        ey.style.fontSize = fs + 'px';
        ey.style.letterSpacing = ls.toFixed(3) + 'em';
      }
    }

    function secondaryBodyNodes() {
      var out = [];
      for (var k = 0; k < body.children.length; k++) {
        var ch = body.children[k];
        if (ch.classList.contains('pv-title') || ch.classList.contains('pv-meta-ghost')) continue;
        out.push(ch);
      }
      return out;
    }

    function animateDim(direction, T, easing) {
      var startOp = direction === 'open' ? 0 : 1;
      var endOp = direction === 'open' ? 1 : 0;
      return dim.animate([{ opacity: startOp }, { opacity: endOp }], {
        duration: T,
        easing: easing || APPLE_CURVE,
        fill: 'both'
      });
    }

    function buildTextTransfers(card, cardRect, modalRect, cardImgH, modalImgH, T, direction, insetInfo, easing) {
      var anims = [];
      var lockedNodes = [];
      if (!card || !cardRect || !T) return { anims: anims, lockedNodes: lockedNodes };

      var cardTitle = findCardTitle(card);
      var modalTitle = body.querySelector('.pv-title');
      var cardZoom = elementZoom(card);
      var cardImgNode = card.querySelector('.project-media, img, video');
      var cardImgRect = cardImgNode ? rectOf(cardImgNode) : null;
      var modalImgRect = rectOf(imgBox);
      var cardTopInset = insetInfo && insetInfo.cardTopInset != null
        ? insetInfo.cardTopInset
        : (cardImgRect ? Math.max(0, cardImgRect.top - cardRect.top) : 0);
      var modalTopInset = insetInfo && insetInfo.modalTopInset != null
        ? insetInfo.modalTopInset
        : Math.max(0, modalImgRect.top - modalRect.top);
      var modalLeftInset = insetInfo && insetInfo.modalLeftInset != null
        ? insetInfo.modalLeftInset
        : Math.max(0, modalImgRect.left - modalRect.left);
      var flipTopInset = insetInfo && insetInfo.flipTopInset != null ? insetInfo.flipTopInset : modalTopInset;
      var flipLeftInset = insetInfo && insetInfo.flipLeftInset != null ? insetInfo.flipLeftInset : modalLeftInset;
      var modalBodyLeft = rectOf(body).left;

      function firstGlyphTopOffset(node, boxTop) {
        if (!node || typeof document.createRange !== 'function') return 0;
        function findText(el) {
          if (!el) return null;
          if (el.nodeType === 3 && el.nodeValue && el.nodeValue.trim()) return el;
          var kids = el.childNodes || [];
          for (var k = 0; k < kids.length; k++) {
            var found = findText(kids[k]);
            if (found) return found;
          }
          return null;
        }
        var tn = findText(node);
        if (!tn) return 0;
        try {
          var r = document.createRange();
          r.selectNodeContents(tn);
          var gr = r.getBoundingClientRect();
          if (gr && gr.width > 0 && gr.height > 0) {
            return gr.top - boxTop;
          }
        } catch (x) {}
        return 0;
      }

      function queueFlip(cardNode, modalNode) {
        if (!cardNode || !modalNode) return;
        var cardTextRect = rectOf(cardNode);
        var modalTextRect = rectOf(modalNode);
        if (!cardTextRect.width || !modalTextRect.width) return;

        var cardFs = parseFloat(getComputedStyle(cardNode).fontSize) || 16;
        var modalFs = parseFloat(getComputedStyle(modalNode).fontSize) || 16;
        var cardGlyphOffset = firstGlyphTopOffset(cardNode, cardTextRect.top);
        var modalGlyphOffset = firstGlyphTopOffset(modalNode, modalTextRect.top);
        var flip = computeTextFlip({
          cardRect: cardRect,
          modalRect: modalRect,
          cardImgH: cardImgH,
          modalImgH: modalImgH,
          cardTextRect: cardTextRect,
          modalTextRect: modalTextRect,
          cardZoom: cardZoom,
          cardFontSize: cardFs,
          modalFontSize: modalFs,
          cardGlyphOffset: cardGlyphOffset,
          modalGlyphOffset: modalGlyphOffset,
          cardTopInset: cardTopInset,
          modalTopInset: modalTopInset,
          flipTopInset: flipTopInset,
          modalLeftInset: modalLeftInset,
          flipLeftInset: flipLeftInset,
          modalBodyLeft: modalBodyLeft
        });

        /* Lock width (+2px rounding margin) during morph so flex-wrap text never wraps mid-flight */
        lockedNodes.push({
          node: modalNode,
          width: modalNode.style.width,
          maxWidth: modalNode.style.maxWidth,
          transformOrigin: modalNode.style.transformOrigin
        });
        modalNode.style.width = (Math.ceil(modalTextRect.width) + 2) + 'px';
        modalNode.style.maxWidth = 'none';
        modalNode.style.transformOrigin = 'left top';

        var isBelowFold = modalTextRect.top >= (modalRect.top + modalRect.height - 8);
        var cardCs = getComputedStyle(cardNode);
        var modalCs = getComputedStyle(modalNode);
        var cardCol = cardCs.color;
        var modalCol = modalCs.color;
        var cardShadow = cardCs.textShadow;
        var modalShadow = modalCs.textShadow;
        var kfCard = { transform: 'translate(' + flip.dx + 'px, ' + flip.dy + 'px) scale(' + flip.scale + ')' };
        var kfModal = { transform: 'translate(0px, 0px) scale(1)' };
        if (cardCol && modalCol && cardCol !== modalCol) {
          kfCard.color = cardCol;
          kfModal.color = modalCol;
        }
        if (modalShadow && modalShadow !== 'none' && (!cardShadow || cardShadow === 'none')) {
          kfCard.textShadow = '0px 0px 0px rgba(0, 0, 0, 0)';
          kfModal.textShadow = modalShadow;
        } else if (cardShadow && modalShadow && cardShadow !== modalShadow) {
          kfCard.textShadow = cardShadow;
          kfModal.textShadow = modalShadow;
        }
        if (isBelowFold) {
          kfCard.opacity = 1;
          kfModal.opacity = 0;
        }
        var keyframes = direction === 'open' ? [kfCard, kfModal] : [kfModal, kfCard];
        anims.push(modalNode.animate(keyframes, { duration: T, easing: easing || EASE_CURVE, fill: 'both' }));
      }

      /* Transfer the main title between exact card and modal screen coordinates */
      queueFlip(cardTitle, modalTitle);

      /* Transfer card metadata (e.g. "3D · ARC STORY") at its exact card coordinates in the same single animation */
      var cardMeta = findCardMeta(card);
      var metaGhost = null;
      if (cardMeta && String(cardMeta.textContent || '').trim()) {
        var cardMetaRect = rectOf(cardMeta);
        if (cardMetaRect.width > 0 && cardMetaRect.height > 0) {
          var cardMetaCs = getComputedStyle(cardMeta);
          var cardMetaFs = parseFloat(cardMetaCs.fontSize) || 12;
          var scaledMetaFs = cardMetaFs * cardZoom;
          var cardMetaLh = parseFloat(cardMetaCs.lineHeight);
          metaGhost = el('div', 'pv-meta-ghost', cardMeta.textContent);
          metaGhost.setAttribute('aria-hidden', 'true');
          metaGhost.style.fontFamily = cardMetaCs.fontFamily;
          metaGhost.style.fontWeight = cardMetaCs.fontWeight;
          metaGhost.style.fontSize = scaledMetaFs + 'px';
          metaGhost.style.lineHeight = (cardMetaLh > 0) ? (cardMetaLh * cardZoom) + 'px' : cardMetaCs.lineHeight;
          var cardMetaLs = parseFloat(cardMetaCs.letterSpacing);
          if (!isNaN(cardMetaLs)) metaGhost.style.letterSpacing = (cardMetaLs * cardZoom) + 'px';
          metaGhost.style.textTransform = cardMetaCs.textTransform;
          metaGhost.style.textShadow = cardMetaCs.textShadow;
          metaGhost.style.color = cardMetaCs.color;
          metaGhost.style.width = (Math.ceil(cardMetaRect.width) + 2) + 'px';
          body.appendChild(metaGhost);

          var ghostRect = rectOf(metaGhost);
          var metaFlip = computeTextFlip({
            cardRect: cardRect,
            modalRect: modalRect,
            cardImgH: cardImgH,
            modalImgH: modalImgH,
            cardTextRect: cardMetaRect,
            modalTextRect: ghostRect,
            cardZoom: cardZoom,
            cardFontSize: cardMetaFs,
            modalFontSize: scaledMetaFs,
            cardGlyphOffset: firstGlyphTopOffset(cardMeta, cardMetaRect.top),
            modalGlyphOffset: firstGlyphTopOffset(metaGhost, ghostRect.top),
            cardTopInset: cardTopInset,
            modalTopInset: modalTopInset,
            flipTopInset: flipTopInset,
            modalLeftInset: modalLeftInset,
            flipLeftInset: flipLeftInset,
            modalBodyLeft: modalBodyLeft
          });

          if (direction === 'open') {
            anims.push(metaGhost.animate(
              [
                { transform: 'translate(' + metaFlip.dx + 'px, ' + metaFlip.dy + 'px)', opacity: 1 },
                { transform: 'translate(' + metaFlip.dx + 'px, ' + (metaFlip.dy + 8) + 'px)', opacity: 0 }
              ],
              { duration: Math.max(120, Math.round(T * 0.42)), easing: 'ease-out', fill: 'both' }
            ));
          } else {
            anims.push(metaGhost.animate(
              [
                { transform: 'translate(' + metaFlip.dx + 'px, ' + (metaFlip.dy + 10) + 'px)', opacity: 0 },
                { transform: 'translate(' + metaFlip.dx + 'px, ' + metaFlip.dy + 'px)', opacity: 1 }
              ],
              {
                duration: Math.max(130, Math.round(T * 0.66)),
                delay: Math.round(T * 0.14),
                easing: easing || 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'both'
              }
            ));
          }
        }
      }

      return { anims: anims, lockedNodes: lockedNodes, metaGhost: metaGhost };
    }

    function restoreLockedNodes(lockedNodes, metaGhost) {
      lockedNodes.forEach(function (item) {
        item.node.style.width = item.width;
        item.node.style.maxWidth = item.maxWidth;
        item.node.style.transformOrigin = item.transformOrigin;
      });
      if (metaGhost && metaGhost.parentNode) {
        metaGhost.parentNode.removeChild(metaGhost);
      }
    }

    function blurInsidePv() {
      var active = document.activeElement;
      if (active && pv.contains(active) && active.blur) {
        try { active.blur(); } catch (x) {}
      }
    }

    async function open(ref, srcEl) {
      if (busy || isOpen) return Promise.resolve(false);
      var i = indexOf(ref);
      if (i < 0) return Promise.resolve(false);

      busy = true;
      animating = true;
      clearSettleTransition();

      var card = srcEl || (cfg.cardFor ? cfg.cardFor(i) : null);
      cur = { i: i, card: card, id: projects[i] && projects[i].id };
      returnFocus = document.activeElement;

      fill(i);
      sc.scrollTop = 0;
      body.classList.remove('show');
      await firstReady();

      /* Measure target geometry and modal text positions at final width while hidden from paint */
      var vp = viewportBox();
      pv.classList.add('on', 'pv-no-trans', 'ui-hidden');
      pv.style.opacity = '0';
      var lc = layoutConfigForSlide(slides[index], vp);
      var openSplit = lc.split;
      pv.classList.toggle('is-split', openSplit);
      if (openSplit && lc.mediaColW > 0) pv.style.setProperty('--pv-split-col', lc.mediaColW + 'px');
      else pv.style.removeProperty('--pv-split-col');
      syncBodyMaxWidth(vp, openSplit);
      var w = lc.width;
      pv.style.left = '0px';
      pv.style.top = '0px';
      pv.style.width = w + 'px';
      pv.style.height = 'auto';
      imgBox.style.height = '';
      void pv.offsetWidth;

      var firstRawH = openSplit ? 0 : slideNaturalHeight(slides[index], w);
      var firstSlideH = openSplit ? 0 : firstRawH;
      if (!openSplit && !(lc.aspect > 0) && firstRawH > 0) {
        firstSlideH = computeConstrainedSlideHeight({ naturalHeight: firstRawH, vw: vp.vw, vh: vp.vh });
      }
      var to = measureSettledBox(w, firstSlideH, openSplit);
      var from = card && card.isConnected ? rectOf(card) : null;

      /* Place pv at exact `to` to measure modal text rects & final body height */
      pv.style.left = to.left + 'px';
      pv.style.top = to.top + 'px';
      pv.style.width = to.width + 'px';
      pv.style.height = to.height + 'px';
      if (!to.split && to.slideH > 0) imgBox.style.height = to.slideH + 'px';
      else imgBox.style.height = '';
      void pv.offsetWidth;
      fitSingleLineEyebrow();

      var mt = morphTiming('open');
      var T = mt.duration;
      var ease = mt.easing;
      var useApple = mt.motionStyle === 'apple';
      var useHero = !!(mt.useHeroMorph && from && !to.split);

      var finalBodyH = body.offsetHeight;
      var finalBodyW = Math.ceil(body.getBoundingClientRect().width);

      var cardZoom = from ? elementZoom(card) : 1;
      var cardBorders = cardBorderWidths(card, cardZoom);
      var pvCs = getComputedStyle(pv);
      var imgCs = getComputedStyle(imgBox);
      var fromShadow = card ? scaleShadowCss(getComputedStyle(card).boxShadow, cardZoom) : '';
      var toShadow = pvCs.boxShadow;
      var fromRadius = card ? getComputedStyle(card).borderRadius : '';
      var toRadius = pvCs.borderRadius;
      var cardOuterNum = parseFloat(cardBorders.outer) || 1;
      var toBorderNum = parseFloat(pvCs.borderTopWidth) || 2;
      var extraOuter = from ? Math.max(0, Math.round((toBorderNum - cardOuterNum) * 100) / 100) : 0;
      var cardInnerNum = parseFloat(cardBorders.inner) || 1;
      var toImgBorderNum = parseFloat(imgCs.borderBottomWidth) || 2;
      var extraInner = from ? Math.max(0, Math.round((toImgBorderNum - cardInnerNum) * 100) / 100) : 0;

      var fromImgH = from ? cardImageHeight(card, from) : 0;
      var openHasRing = !!(useHero && extraOuter >= 0.25);
      var openInset = openHasRing ? (cardOuterNum + extraOuter) : toBorderNum;

      var textTransfer = (!useApple && useHero)
        ? buildTextTransfers(card, from, to, fromImgH, to.slideH, T, 'open', {
            modalTopInset: toBorderNum,
            modalLeftInset: parseFloat(pvCs.borderLeftWidth) || toBorderNum,
            flipTopInset: openInset,
            flipLeftInset: openInset
          }, ease)
        : { anims: [], lockedNodes: [], metaGhost: null };
      var hasTextTransfer = textTransfer.anims.length > 0;
      var footerClone = (useApple && useHero) ? buildCardFooterClone(card, cardZoom) : null;

      /* Lock body dimensions to final-width measurements so copy never reflows during morph */
      body.style.width = finalBodyW + 'px';
      body.style.maxWidth = 'none';
      body.style.height = finalBodyH + 'px';

      pv.classList.remove('pv-no-trans');
      if (useHero) {
        pv.classList.add('morphing', 'ui-hidden');
        if (useApple) pv.classList.add('opening-apple');
      } else {
        pv.classList.remove('ui-hidden');
        body.classList.add('show');
      }
      pv.style.opacity = '';
      pv.setAttribute('aria-hidden', 'false');
      dim.classList.add('on', 'pv-anim');
      sc.style.overflowY = 'hidden';

      if (useHero) hideCard(card, true);
      emit('pt:open');

      var openStartKf;
      var openEndKf;
      if (useHero) {
        openStartKf = rectKf(from);
        openEndKf = rectKf(to);
        if (fromShadow && toShadow && fromShadow !== 'none' && toShadow !== 'none') {
          openStartKf.boxShadow = fromShadow;
          openEndKf.boxShadow = toShadow;
        }
        if (fromRadius && toRadius) {
          openStartKf.borderRadius = fromRadius;
          openEndKf.borderRadius = toRadius;
        }
      } else if (mt.mode === 'compositor') {
        openStartKf = { opacity: 0, transform: 'translate3d(0, 14px, 0)' };
        openEndKf = { opacity: 1, transform: 'translate3d(0, 0, 0)' };
      } else if (mt.mode === 'sheet') {
        openStartKf = { opacity: 0, transform: 'translate3d(0, 36px, 0)' };
        openEndKf = { opacity: 1, transform: 'translate3d(0, 0, 0)' };
      } else if (mt.mode === 'fade') {
        openStartKf = { opacity: 0 };
        openEndKf = { opacity: 1 };
      } else if (mt.mode === 'quick') {
        openStartKf = { opacity: 0, transform: 'scale(0.97)' };
        openEndKf = { opacity: 1, transform: 'scale(1)' };
      } else {
        /* default phone 'scale' or fallback without card */
        openStartKf = { opacity: 0, transform: 'scale(0.92)' };
        openEndKf = { opacity: 1, transform: 'scale(1)' };
      }

      var ringAnim = null;
      if (useHero && openHasRing) {
        pv.style.borderWidth = cardOuterNum + 'px';
        ring.style.borderWidth = extraOuter + 'px';
        ringAnim = ring.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T, easing: ease, fill: 'both' });
      } else {
        ring.style.display = 'none';
      }

      var divAnim = null;
      if (useHero && to.slideH > 0 && extraInner >= 0.25) {
        imgBox.style.borderBottomWidth = cardInnerNum + 'px';
        imgBox.style.paddingBottom = extraInner + 'px';
        divider.style.height = extraInner + 'px';
        divAnim = divider.animate(
          [
            { transform: 'scaleY(0)', opacity: 0 },
            { transform: 'scaleY(1)', opacity: 1 }
          ],
          { duration: T, easing: ease, fill: 'both' }
        );
      } else {
        divider.style.display = 'none';
      }

      var a1 = pv.animate([openStartKf, openEndKf], { duration: T, easing: ease, fill: 'both' });
      var aImg = (useHero && to.slideH > 0)
        ? imgBox.animate(
            [{ height: fromImgH + 'px' }, { height: to.slideH + 'px' }],
            { duration: T, easing: ease, fill: 'both' }
          )
        : null;
      var a2 = animateDim('open', T, ease);

      var secAnims = [];
      if (useHero && T > 0) {
        if (useApple) {
          body.classList.add('show');
          if (footerClone) {
            bottom.appendChild(footerClone);
            secAnims.push(footerClone.animate(
              [{ opacity: 1 }, { opacity: 0 }],
              { duration: Math.min(120, Math.max(80, Math.round(T * 0.28))), easing: 'ease-out', fill: 'both' }
            ));
          }
          secAnims.push(body.animate(
            [
              { opacity: 0, transform: 'translate3d(0, 10px, 0)' },
              { opacity: 1, transform: 'translate3d(0, 0, 0)' }
            ],
            { duration: Math.max(140, Math.round(T * 0.65)), delay: Math.round(T * 0.20), easing: ease, fill: 'both' }
          ));
        } else if (!hasTextTransfer) {
          body.classList.remove('show');
        } else {
          body.classList.add('show');
          var secDelay = Math.round(T * 0.14);
          var secDur = Math.max(130, Math.round(T * 0.62));
          secondaryBodyNodes().forEach(function (node) {
            secAnims.push(node.animate(
              [{ opacity: 0 }, { opacity: 1 }],
              { duration: secDur, delay: secDelay, easing: 'ease-out', fill: 'both' }
            ));
          });
        }
      }

      activeAnims = [a1, a2].concat(textTransfer.anims, secAnims);
      if (aImg) activeAnims.push(aImg);
      if (ringAnim) activeAnims.push(ringAnim);
      if (divAnim) activeAnims.push(divAnim);

      var reveal = setTimeout(function () {
        if (!isOpen && !busy) return;
        pv.classList.remove('ui-hidden');
        body.classList.add('show');
      }, Math.round(T * 0.46));

      await wait(a1);
      clearTimeout(reveal);
      pv.classList.remove('morphing', 'opening-apple', 'ui-hidden');
      pv.style.borderWidth = '';
      sc.style.inset = '';
      imgBox.style.borderBottomWidth = '';
      imgBox.style.paddingBottom = '';
      ring.style.display = '';
      ring.style.borderWidth = '';
      divider.style.display = '';
      divider.style.height = '';
      activeAnims.forEach(function (an) { try { an.cancel(); } catch (x) {} });
      activeAnims = [];
      if (footerClone && footerClone.parentNode) footerClone.parentNode.removeChild(footerClone);
      restoreLockedNodes(textTransfer.lockedNodes, textTransfer.metaGhost);

      dim.classList.remove('pv-anim');
      dim.style.opacity = '1';

      body.classList.add('show');
      body.style.width = '';
      body.style.maxWidth = '';
      body.style.height = '';
      fitSingleLineEyebrow();

      animating = false;
      busy = false;
      isOpen = true;

      /* Shell width is now final and animation is done: settle ONCE */
      settle(false);
      hydrateAdjacentImages(index);

      /* Trigger the card-hover letter dance on the opened modal title */
      if (useHero) playHop();
      triggerArrowHint();

      try {
        (pv.querySelector('.pv-back') || pv.querySelector('.pv-close') || pv).focus({ preventScroll: true });
      } catch (x) {}
      emit('pt:opened');
      return true;
    }

    function finalizeImmediateClose() {
      if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
      if (playInTimer) { clearTimeout(playInTimer); playInTimer = null; }
      if (playHopTimer) { clearTimeout(playHopTimer); playHopTimer = null; }
      clearSettleTransition();
      clearArrowHint();
      stopTrackAnim(0);
      activeAnims.forEach(function (an) { try { an.cancel(); } catch (x) {} });
      activeAnims = [];
      blurInsidePv();
      pauseVideos();
      blankEmbeds();
      pv.classList.remove('on', 'is-split', 'pv-split-contain', 'closing', 'closing-apple', 'closing-overlay', 'closing-text-transfer', 'closing-media', 'morphing', 'opening-apple', 'ui-hidden', 'pv-settling', 'pv-no-trans', 'pv-hop', 'pv-play');
      if (cur && cur.card) hideCard(cur.card, false);
      dim.classList.remove('on', 'pv-anim');
      dim.style.opacity = '';
      pv.style.left = '';
      pv.style.top = '';
      pv.style.width = '';
      pv.style.height = '';
      pv.style.borderWidth = '';
      pv.style.transition = '';
      sc.style.inset = '';
      imgBox.style.height = '';
      imgBox.style.borderBottomWidth = '';
      imgBox.style.paddingBottom = '';
      imgBox.style.transition = '';
      ring.style.display = '';
      ring.style.borderWidth = '';
      divider.style.display = '';
      divider.style.height = '';
      body.style.width = '';
      body.style.maxWidth = '';
      body.style.height = '';
      sc.scrollTop = 0;
      sc.style.overflowY = '';
      clearProjectTheme();
      pv.style.removeProperty('--pt-body-max');
      pv.style.removeProperty('--pv-split-col');
      pv.setAttribute('aria-hidden', 'true');
      animating = false;
      busy = false;
      isOpen = false;
      cur = null;
      emit('pt:closed');
    }

    function close(opts) {
      if (opts && opts.immediate) {
        if (!isOpen && !busy && !animating && !pv.classList.contains('on')) return Promise.resolve(false);
        finalizeImmediateClose();
        return Promise.resolve(true);
      }
      if (!isOpen || busy) return Promise.resolve(false);
      busy = true;
      emit('pt:close');
      blurInsidePv();
      pauseVideos();
      clearSettleTransition();
      clearArrowHint();

      var mtClose = morphTiming('close');
      if (mtClose.useHeroMorph && !pv.classList.contains('is-split') && index !== 0 && !reduced()) {
        pv.classList.add('closing-media');
        showMedia(0, true);
        return new Promise(function (r) {
          closeTimer = setTimeout(r, SETTLE_MS + 20);
        }).then(function () {
          closeTimer = null;
          return runClose();
        });
      }

      if (mtClose.useHeroMorph && !pv.classList.contains('is-split') && index !== 0) {
        showMedia(0, false);
      }
      return runClose();
    }

    function runClose() {
      stopTrackAnim(index);
      var from = rectOf(pv);
      var fromImgH = rectOf(imgBox).height || imgBox.offsetHeight;
      animating = true;
      clearSettleTransition();

      var card = cur && cur.card;
      var mt = morphTiming('close');
      var T = mt.duration;
      var ease = mt.easing;
      var useApple = mt.motionStyle === 'apple';
      var to = card && card.isConnected ? rectOf(card) : null;
      var useHero = !!(mt.useHeroMorph && to && !pv.classList.contains('is-split'));

      if (useHero) {
        if (sc.__lenis) {
          try { sc.__lenis.stop(); sc.__lenis.scrollTo(0, { immediate: true, force: true }); } catch (x) {}
        }
        sc.scrollTop = 0;
      } else if (sc.__lenis) {
        try { sc.__lenis.stop(); } catch (x) {}
      }

      var toImgH = useHero ? cardImageHeight(card, to) : 0;

      /* Clear letter-hop/play animations before measuring modal glyph positions */
      pv.classList.remove('closing-media', 'ui-hidden', 'pv-hop', 'pv-play');

      var cardZoom = useHero ? elementZoom(card) : 1;
      var cardBorders = cardBorderWidths(card, cardZoom);
      var pvCs = getComputedStyle(pv);
      var imgCs = getComputedStyle(imgBox);
      var fromShadow = pvCs.boxShadow;
      var toShadow = useHero ? scaleShadowCss(getComputedStyle(card).boxShadow, cardZoom) : '';
      var fromRadius = pvCs.borderRadius;
      var toRadius = useHero ? getComputedStyle(card).borderRadius : '';
      var cardImgEl = useHero ? card.querySelector('.project-media, img, video') : null;
      var cardTopInset = (useHero && cardImgEl) ? Math.max(0, rectOf(cardImgEl).top - to.top) : (parseFloat(cardBorders.outer) || 1);
      var cardOuterNum = cardTopInset || (parseFloat(cardBorders.outer) || 1);
      var fromBorderNum = parseFloat(pvCs.borderTopWidth) || 2;
      var extraOuter = useHero ? Math.max(0, Math.round((fromBorderNum - cardOuterNum) * 100) / 100) : 0;
      var cardInnerNum = parseFloat(cardBorders.inner) || 1;
      var fromImgBorderNum = parseFloat(imgCs.borderBottomWidth) || 2;
      var extraInner = useHero ? Math.max(0, Math.round((fromImgBorderNum - cardInnerNum) * 100) / 100) : 0;

      /* Keep sc flush with card's outer border during close so image/divider/footer land at exact card coordinates */
      var closeTopInset = (useHero && extraOuter >= 0.25) ? cardOuterNum : fromBorderNum;
      var textTransfer = (!useApple && useHero)
        ? buildTextTransfers(card, to, from, toImgH, fromImgH, T, 'close', {
            cardTopInset: cardTopInset,
            modalTopInset: fromBorderNum,
            modalLeftInset: parseFloat(pvCs.borderLeftWidth) || fromBorderNum,
            flipTopInset: closeTopInset,
            flipLeftInset: closeTopInset
          }, ease)
        : { anims: [], lockedNodes: [], metaGhost: null };
      var hasTextTransfer = textTransfer.anims.length > 0;
      var footerClone = (useApple && useHero) ? buildCardFooterClone(card, cardZoom) : null;
      var finalBodyW = Math.ceil(body.getBoundingClientRect().width);
      var finalBodyH = body.offsetHeight;

      pv.classList.add('closing');
      if (useApple && useHero) pv.classList.add('closing-apple');
      else if (hasTextTransfer) pv.classList.add('closing-text-transfer');
      else if (!useHero) pv.classList.add('closing-overlay');
      sc.style.overflowY = 'hidden';

      if (useHero) {
        /* Preserve body dimensions inside overflow:hidden so nothing reflows during close */
        body.style.width = finalBodyW + 'px';
        body.style.maxWidth = 'none';
        body.style.height = finalBodyH + 'px';
      }

      var closeStartKf;
      var closeEndKf;
      if (useHero) {
        closeStartKf = rectKf(from);
        closeEndKf = rectKf(to);
        if (fromShadow && toShadow && fromShadow !== 'none' && toShadow !== 'none') {
          closeStartKf.boxShadow = fromShadow;
          closeEndKf.boxShadow = toShadow;
        }
        if (fromRadius && toRadius) {
          closeStartKf.borderRadius = fromRadius;
          closeEndKf.borderRadius = toRadius;
        }
      } else if (mt.mode === 'compositor') {
        closeStartKf = { opacity: 1, transform: 'translate3d(0, 0, 0)' };
        closeEndKf = { opacity: 0, transform: 'translate3d(0, 14px, 0)' };
      } else if (mt.mode === 'sheet') {
        closeStartKf = { opacity: 1, transform: 'translate3d(0, 0, 0)' };
        closeEndKf = { opacity: 0, transform: 'translate3d(0, 32px, 0)' };
      } else if (mt.mode === 'fade') {
        closeStartKf = { opacity: 1 };
        closeEndKf = { opacity: 0 };
      } else if (mt.mode === 'quick') {
        closeStartKf = { opacity: 1, transform: 'scale(1)' };
        closeEndKf = { opacity: 0, transform: 'scale(0.97)' };
      } else {
        closeStartKf = { opacity: 1, transform: 'scale(1)' };
        closeEndKf = { opacity: 0, transform: 'scale(0.92)' };
      }

      var ringAnim = null;
      if (useHero && extraOuter >= 0.25) {
        pv.style.borderWidth = cardOuterNum + 'px';
        sc.style.inset = '';
        ring.style.borderWidth = extraOuter + 'px';
        ringAnim = ring.animate([{ opacity: 1 }, { opacity: 0 }], { duration: T, easing: ease, fill: 'both' });
      } else {
        ring.style.display = 'none';
      }

      var divAnim = null;
      if (useHero && fromImgH > 0 && extraInner >= 0.25) {
        imgBox.style.borderBottomWidth = cardInnerNum + 'px';
        imgBox.style.paddingBottom = '';
        divider.style.height = extraInner + 'px';
        divAnim = divider.animate(
          [
            { transform: 'scaleY(1)', opacity: 1 },
            { transform: 'scaleY(0)', opacity: 0 }
          ],
          { duration: T, easing: ease, fill: 'both' }
        );
      } else {
        divider.style.display = 'none';
      }

      var a1 = pv.animate([closeStartKf, closeEndKf], { duration: T, easing: ease, fill: 'both' });
      var aImg = (useHero && fromImgH > 0)
        ? imgBox.animate([{ height: fromImgH + 'px' }, { height: toImgH + 'px' }], { duration: T, easing: ease, fill: 'both' })
        : null;
      var a2 = animateDim('close', T, ease);

      var secAnims = [];
      if (useHero && T > 0) {
        if (useApple) {
          secAnims.push(body.animate(
            [{ opacity: 1 }, { opacity: 0 }],
            { duration: Math.min(85, Math.max(55, Math.round(T * 0.22))), easing: 'ease-out', fill: 'both' }
          ));
          if (footerClone) {
            bottom.appendChild(footerClone);
            secAnims.push(footerClone.animate(
              [{ opacity: 0 }, { opacity: 1 }],
              { duration: Math.max(110, Math.round(T * 0.46)), delay: Math.round(T * 0.14), easing: ease, fill: 'both' }
            ));
          }
        } else if (hasTextTransfer) {
          /* Normal mode: fade out eyebrow/description/buttons fast so title glides up cleanly */
          var secFadeMs = Math.min(95, Math.max(60, Math.round(T * 0.24)));
          secondaryBodyNodes().forEach(function (node) {
            secAnims.push(node.animate(
              [{ opacity: 1 }, { opacity: 0 }],
              { duration: secFadeMs, easing: 'ease-out', fill: 'both' }
            ));
          });
        }
      }

      activeAnims = [a1, a2].concat(textTransfer.anims, secAnims);
      if (aImg) activeAnims.push(aImg);
      if (ringAnim) activeAnims.push(ringAnim);
      if (divAnim) activeAnims.push(divAnim);

      return Promise.all([wait(a1), wait(a2), wait(aImg)]).then(function () {
        /* Hide box BEFORE cancelling WAAPI so it never flashes at full size */
        pv.classList.remove('on', 'is-split', 'pv-split-contain', 'closing', 'closing-apple', 'closing-overlay', 'closing-text-transfer', 'closing-media', 'morphing', 'opening-apple', 'ui-hidden', 'pv-settling', 'pv-no-trans');
        hideCard(card, false);
        dim.classList.remove('on', 'pv-anim');
        dim.style.opacity = '';

        pv.style.left = '';
        pv.style.top = '';
        pv.style.width = '';
        pv.style.height = '';
        pv.style.borderWidth = '';
        pv.style.transition = '';
        sc.style.inset = '';
        imgBox.style.height = '';
        imgBox.style.borderBottomWidth = '';
        imgBox.style.paddingBottom = '';
        imgBox.style.transition = '';
        ring.style.display = '';
        ring.style.borderWidth = '';
        divider.style.display = '';
        divider.style.height = '';

        activeAnims.forEach(function (an) { try { an.cancel(); } catch (x) {} });
        activeAnims = [];
        if (footerClone && footerClone.parentNode) footerClone.parentNode.removeChild(footerClone);
        restoreLockedNodes(textTransfer.lockedNodes, textTransfer.metaGhost);

        body.style.width = '';
        body.style.maxWidth = '';
        body.style.height = '';
        sc.scrollTop = 0;
        sc.style.overflowY = '';
        blankEmbeds();
        clearProjectTheme();
        pv.style.removeProperty('--pt-body-max');
        pv.style.removeProperty('--pv-split-col');
        pv.setAttribute('aria-hidden', 'true');

        animating = false;
        busy = false;
        isOpen = false;

        if (usedKeyboard) {
          var fx = card || returnFocus;
          try { if (fx && fx.focus) fx.focus({ preventScroll: true }); } catch (x) {}
        }
        emit('pt:closed');
        cur = null;
        return true;
      });
    }

    /* Next / previous project: same box, crossfade content, smooth settle */
    function go(delta) {
      if (!isOpen || busy || projects.length < 2) return Promise.resolve(false);
      busy = true;
      animating = true;
      clearSettleTransition();
      clearArrowHint();

      var i = (cur.i + delta + projects.length) % projects.length;
      var fo = body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur(110), easing: 'linear', fill: 'forwards' });
      activeAnims = [fo];

      return wait(fo).then(function () {
        activeAnims = [];
        pauseVideos();
        blankEmbeds();
        hideCard(cur.card, false);
        cur.i = i;
        cur.id = projects[i] && projects[i].id;
        cur.card = cfg.cardFor ? cfg.cardFor(i) : null;
        hideCard(cur.card, true);

        body.style.height = body.offsetHeight + 'px';
        body.classList.remove('show');
        fo.cancel();

        fill(i);
        sc.scrollTop = 0;

        return firstReady().then(function () {
          body.style.height = '';
          animating = false;
          busy = false;
          fitSingleLineEyebrow();
          settle(true);
          hydrateAdjacentImages(index);
          playIn();
          triggerArrowHint();
          emit('pt:change');
          if (cfg.onChange) cfg.onChange(projects[i], i);
          try {
            (pv.querySelector('.pv-body .pv-next') || pv.querySelector('.pv-back') || pv.querySelector('.pv-close') || pv).focus({ preventScroll: true });
          } catch (x) {}
          return true;
        });
      });
    }

    function bind(cards, opt) {
      [].forEach.call(cards, function (c, i) {
        if (c._ptClick) {
          c.removeEventListener('click', c._ptClick);
          c.removeEventListener('keydown', c._ptKey);
        }
        c.setAttribute('data-pt-card', '');
        if (!c.hasAttribute('tabindex')) c.setAttribute('tabindex', '0');
        if (!c.hasAttribute('role')) c.setAttribute('role', 'button');
        c._ptClick = function (e) {
          e.preventDefault();
          if (opt && opt.onRequestOpen) opt.onRequestOpen(i, c, e);
          else open(i, c);
        };
        c._ptKey = function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            c.click();
          }
        };
        c.addEventListener('click', c._ptClick);
        c.addEventListener('keydown', c._ptKey);
      });
    }

    function onPointerDown() {
      usedKeyboard = false;
    }

    function onKey(e) {
      usedKeyboard = true;
      if (!isOpen && !busy) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!busy && !animating) requestBack();
      } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && isOpen) {
        var tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.stopImmediatePropagation();
        if (!busy && !animating) stepMedia(e.key === 'ArrowRight' ? 1 : -1);
      } else if (e.key === 'Tab' && isOpen) {
        var f = [].slice.call(pv.querySelectorAll('button:not([hidden]), a[href], [tabindex="0"]'));
        if (!f.length) return;
        var a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          z.focus();
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault();
          a.focus();
        }
      }
    }

    function onResize() {
      if (!isOpen || busy || animating) return;
      settle(false);
    }

    function onDimClick() {
      if (isOpen && !busy && !animating) requestBack();
    }

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKey, true);
    dim.addEventListener('click', onDimClick);
    window.addEventListener('resize', onResize);

    function setProjects(list) {
      projects = (Array.isArray(list) ? list : (list && list.projects) || []).filter(function (p) { return p && p.id; });
    }
    setProjects(opts.projects);

    function refresh(list) {
      if (list) setProjects(list);
      if (!isOpen || !cur || animating || busy) return false;
      var i = cur.i;
      if (cur.id) {
        var byId = indexOf(cur.id);
        if (byId >= 0) i = byId;
      }
      var p = projects[i];
      if (!p) return false;
      cur.i = i;
      cur.id = p.id;
      cur.card = cfg.cardFor ? cfg.cardFor(i) : cur.card;
      applyProjectTheme(p);

      var card = cur.card;
      var ci = card && card.querySelector('img');
      var src = p.img || (ci && ci.getAttribute('src')) || '';
      var nextMedia = buildMediaList(p, src);
      var mediaKey = function (arr) {
        return arr.map(function (m) { return [m.src, m.video ? 1 : 0, m.embed ? 1 : 0].join('|'); }).join(';;');
      };
      var mediaChanged = mediaKey(cur.media || []) !== mediaKey(nextMedia);
      var prevIndex = index;

      if (!cfg.render) {
        var ey = body.querySelector('.pv-eyebrow');
        var eyText = ['PROJECT ' + pad(i + 1) + ' / ' + pad(projects.length), p.meta].filter(Boolean).join('  \u00b7  ');
        if (ey && ey.textContent !== eyText) ey.textContent = eyText;

        var ttl = body.querySelector('.pv-title');
        if (ttl && cur.title !== (p.title || '')) {
          letters(ttl, p.title || '');
          cur.title = p.title || '';
        }

        var descEl = body.querySelector('.pv-desc');
        if (p.description) {
          if (!descEl) {
            descEl = el('p', 'pv-desc pv-in show');
            var afterTtl = (ttl && ttl.nextSibling) || body.querySelector('.pv-facts') || body.querySelector('.pv-nav');
            if (afterTtl) body.insertBefore(descEl, afterTtl);
            else body.appendChild(descEl);
          }
          if (descEl.textContent !== p.description) descEl.textContent = p.description;
        } else if (descEl) {
          descEl.remove();
        }

        Array.prototype.forEach.call(body.querySelectorAll('.pv-actions'), function (node) { node.remove(); });
        var slotsR = renderProjectActionSlots(p, true);
        var headEl = body.querySelector('.pv-head');
        var navEl = body.querySelector('.pv-nav');
        if (headEl && slotsR['top-head']) {
          var mInd = headEl.querySelector('.pv-media-ind');
          if (mInd) headEl.insertBefore(slotsR['top-head'], mInd);
          else headEl.appendChild(slotsR['top-head']);
        }
        if (ttl && slotsR['above-text']) body.insertBefore(slotsR['above-text'], ttl);
        if (slotsR['beside-text']) {
          var anchorDesc = descEl || ttl;
          if (anchorDesc && anchorDesc.nextSibling) body.insertBefore(slotsR['beside-text'], anchorDesc.nextSibling);
          else if (navEl) body.insertBefore(slotsR['beside-text'], navEl);
          else body.appendChild(slotsR['beside-text']);
        }
        if (navEl && slotsR['above-nav']) body.insertBefore(slotsR['above-nav'], navEl);
        if (navEl && slotsR['in-nav-mid']) {
          var nxBtn = navEl.querySelector('.pv-next');
          if (nxBtn) navEl.insertBefore(slotsR['in-nav-mid'], nxBtn);
          else navEl.appendChild(slotsR['in-nav-mid']);
        }
        if (slotsR['below-nav']) body.appendChild(slotsR['below-nav']);
        syncBodySideClass();
      }

      if (mediaChanged) {
        cur.media = nextMedia;
        index = Math.max(0, Math.min(cur.media.length - 1, prevIndex));
        buildSlides(cur.media, index);
        cur.mi = index;
        var head = body.querySelector('.pv-head');
        var oldInd = body.querySelector('.pv-media-ind') || body.querySelector('.pv-dots');
        if (oldInd) oldInd.remove();
        dots = [];
        countEl = null;
        if (head && cur.media.length > 0) {
          var mediaInd = el('div', 'pv-media-ind');
          if (cur.media.length > 1) {
            countEl = el('span', 'pv-count', (index + 1) + ' / ' + cur.media.length);
            mediaInd.appendChild(countEl);
          }
          var dotsWrap = el('div', 'pv-dots');
          dotsWrap.setAttribute('role', 'group');
          dotsWrap.setAttribute('aria-label', 'Project media');
          cur.media.forEach(function (_m, k) {
            var dot = el('button', 'pv-dot');
            dot.type = 'button';
            dot.setAttribute('aria-label', 'Media ' + (k + 1) + ' of ' + cur.media.length);
            dot.addEventListener('click', function () {
              if (!animating && !busy && k !== index) {
                clearArrowHint();
                showMedia(k, true, 0);
              }
            });
            dotsWrap.appendChild(dot);
            dots.push(dot);
          });
          mediaInd.appendChild(dotsWrap);
          head.appendChild(mediaInd);
        }
        showMedia(index, false);
      }

      pv.setAttribute('aria-label', p.title || 'Project');
      syncBodyMaxWidth(viewportBox());
      fitSingleLineEyebrow();
      settle(false);
      return true;
    }

    var ready = Promise.resolve();
    if (opts.url) {
      ready = fetch(opts.url).then(function (r) { return r.json(); }).then(setProjects);
    }

    function destroy() {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKey, true);
      dim.removeEventListener('click', onDimClick);
      window.removeEventListener('resize', onResize);
      clearSettleTransition();
      clearArrowHint();
      stopTrackAnim();
      if (closeTimer) clearTimeout(closeTimer);
      if (playInTimer) clearTimeout(playInTimer);
      if (playHopTimer) clearTimeout(playHopTimer);
      activeAnims.forEach(function (a) { try { a.cancel(); } catch (x) {} });
      activeAnims = [];
      if (cur && cur.card) hideCard(cur.card, false);
      pv.remove();
      dim.remove();
    }

    return {
      ready: ready,
      open: open,
      close: close,
      go: go,
      stepMedia: stepMedia,
      showMedia: showMedia,
      settle: settle,
      bind: bind,
      setProjects: setProjects,
      refresh: refresh,
      getCurrentIndex: function () { return isOpen && cur ? cur.i : -1; },
      list: function () { return projects.slice(); },
      isOpen: function () { return isOpen; },
      isAnimating: function () { return animating; },
      getSettleCount: function () { return settleCalls; },
      getElements: function () { return { dim: dim, pv: pv, scroll: sc, imgBox: imgBox, track: track, body: body, prevBtn: prevBtn, nextBtn: nextBtn }; },
      destroy: destroy
    };
  }

  return {
    create: create,
    _internal: {
      APPLE_CURVE: APPLE_CURVE,
      PHONE_PROJECT_ANIMS: PHONE_PROJECT_ANIMS,
      normalizeMotionStyle: normalizeMotionStyle,
      normalizePhoneProjectAnim: normalizePhoneProjectAnim,
      resolveTransitionConfig: resolveTransitionConfig,
      scaleShadowCss: scaleShadowCss,
      buildMediaList: buildMediaList,
      shouldEagerLoadSlide: shouldEagerLoadSlide,
      parseAspectCss: parseAspectCss,
      isLandscapeSplitViewport: isLandscapeSplitViewport,
      shouldSplitLayout: shouldSplitLayout,
      computeSplitBoxGeometry: computeSplitBoxGeometry,
      computeConstrainedSlideHeight: computeConstrainedSlideHeight,
      computeFinalWidth: computeFinalWidth,
      computeBodyMaxWidth: computeBodyMaxWidth,
      computeFinalWidthForSlide: computeFinalWidthForSlide,
      computeBoxGeometry: computeBoxGeometry,
      computeTextFlip: computeTextFlip,
      elementZoom: elementZoom,
      resolveProjectTheme: resolveProjectTheme
    }
  };
});
