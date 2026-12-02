(function () {
  'use strict';

  /* ------------------------------------------------------------------
     TESTLABS — the page and its editor.

     This file draws the page from one content object, S, and adds the editor
     that changes S. Nothing here is a build step: open index.html, edit, done.

     WHERE THINGS LIVE
       DEFAULT .......... the content used before site.json is found
       merge() .......... site.json over DEFAULT, so old files keep working
       render() ......... draws the whole page from S. Start here to add a block
       buttonEl(), buildWork(), cardEl() ... the three pieces the page is made of
       applyLayout() .... turns S.layout and S.colors into CSS variables
       panelTabs() ...... what the editor panel offers for each selection
       save() ........... publishes site.json + pictures to GitHub

     PUBLISHING
       The page never talks to a database. Save writes site.json (and any new
       pictures) into the repo through the GitHub API, and GitHub Pages shows
       the result about a minute later. The token stays in localStorage on the
       device that saved it, never in this file.

     OPENING THE EDITOR
       Tap the footer five times, or open index.html#edit.
  ------------------------------------------------------------------ */
  var DEFAULT = {
    v: 3,
    name: 'Testlabs',
    bio: 'What you do, in one short line.',
    logo: '',
    banner: '',
    footer: '© 2026 Your Name',
    show: { banner: true, logo: false, name: true, bio: true },
    fontFile: '',
    buttons: [
      { id: 'b1', type: 'work', label: 'Work with me', url: '', style: 'main', bg: '', fg: '' },
      { id: 'b2', type: 'link', label: 'Portfolio', url: '#', style: 'normal', bg: '', fg: '' },
      { id: 'b3', type: 'link', label: 'Instagram', url: '#', style: 'normal', bg: '', fg: '' },
      { id: 'b4', type: 'link', label: 'YouTube', url: '#', style: 'normal', bg: '', fg: '' },
      { id: 'b5', type: 'link', label: 'Email', url: 'mailto:you@example.com', style: 'normal', bg: '', fg: '' }
    ],
    work: {
      title: "Let's see if we vibe",
      sub: "We're not client and worker here, we're a team. Here's how I rate the energy.",
      items: [
        { id: 'm1', image: '', above: '', below: 'Clear brief, good energy', score: '10/10' },
        { id: 'm2', image: '', above: '', below: '"Make it pop" with no details', score: '5/10' },
        { id: 'm3', image: '', above: '', below: 'Changes everything at the last minute', score: '2/10' }
      ],
      cta: { label: "Let's work together", url: 'mailto:you@example.com?subject=Let%27s%20work%20together', bg: '', fg: '' }
    },
    layout: { width: 'medium', shadowPx: 10, theme: 'auto', bannerSize: 100, workSize: 100, logoSize: 96, headFont: 'sans', bodyFont: 'sans', scalePhone: 100, scaleDesk: 125, slideEase: 'cubic-bezier(.75,0,.2,1)', slideDur: 800, slideMode: 'slide', matchBg: true },
    colors: { bg: '#0e0e0e', card: '', text: '', muted: '', line: '', shadow: '', main: '', mainText: '', head: '', btn: '', btnText: '', placeholder: '' },
    /* The choose screen: two halves, each with its own words, colours and size. */
    choose: {
      brand: 'Testlabs',
      layout: 'cards',
      seam: '',
      bg: '',
      dim: 0,
      hover: '',
      hoverStrength: 6,
      work: { label: 'Work', note: 'Projects, breakdowns, the actual work', bg: '', fg: '', scale: 100, image: '' },
      network: { label: 'Network', note: 'Links, rates, how to reach me', bg: '', fg: '', scale: 100, image: '' }
    },
    /* The landing screen (Cards layout). Every value is editable. */
    landing: {
      brand: 'Testlabs',
      status: 'Open for work',
      showClock: true,
      colors: { bg: '', card: '', ink: '', shadow: '' },
      fonts: { main: 'Edit Undo', caption: 'Silkscreen' },
      cards: [
        { title: 'Work', caption: 'Projects, breakdowns, the actual work', image: '', index: '01' },
        { title: 'Network', caption: 'Links, rates, how to reach us', image: '', index: '02' }
      ],
      effects: {
        hoverGrow: 1.3, hoverShrink: 0.85,
        shadowSize: 12, shadowHover: 18,
        parallax: 16, textHop: 10, hopStaggerMs: 45,
        introMs: 900, slideMs: 800,
        customCursor: true, ticker: true
      },
      customCursor: true,
      cursorLabel: 'HIRE',
      buttons: [],
      cursorCardLabel: '',
      cursorCtaLabel: '',
      ctaCursor: true,
      ticker: true,
      tickerEverywhere: true,
      tickerSpeed: 64,
      tickerReverse: false,
      tickerText: 'Testlabs   ◆   Work   ◆   Network   ◆   Brand   ◆   Visual',
      tickerWords: ['Testlabs', 'Work', 'Network', 'Brand', 'Visual']
    },
    /* The work screen: its own colours and sizes. */
    workPage: {
      kicker: 'Testlabs Work',
      title: 'Selected work',
      intro: '',
      bg: '', fg: '', cardBg: '', line: '', muted: '',
      titleScale: 100,
      cardSize: 280,
      scale: 100,
      dim: 35,
      blur: 0,
      hop: { amount: 10, staggerMs: 40, durationMs: 500, steps: 3 },
      buttons: [],
      cta: { label: '', url: '' }
    }
  };

  var GRAYS = ['#ffffff', '#f2f2f2', '#d9d9d9', '#bfbfbf', '#8f8f8f', '#707070', '#4a4a4a', '#2b2b2b', '#181818', '#0e0e0e', '#000000'];
  var PRESETS = [
    ['Instagram', 'https://instagram.com/'], ['YouTube', 'https://youtube.com/@'], ['TikTok', 'https://tiktok.com/@'],
    ['X', 'https://x.com/'], ['LinkedIn', 'https://linkedin.com/in/'], ['Behance', 'https://behance.net/'],
    ['WhatsApp', 'https://wa.me/'], ['Email', 'mailto:you@example.com']
  ];
  var SYS = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Roboto, Arial, sans-serif';
  var FONTS = {
    sans: { name: 'System', css: SYS },
    tiny5: { name: 'Tiny5 (pixel)', css: '"Tiny5", ' + SYS },
    dmmono: { name: 'DM Mono', css: '"DM Mono", ui-monospace, Menlo, Consolas, monospace' },
    editundo: { name: 'Edit Undo (your font)', css: '"Edit Undo", ui-monospace, Menlo, monospace' },
    inter: { name: 'Inter', css: '"Inter", ' + SYS, g: 'Inter:wght@400;500;600;700' },
    grotesk: { name: 'Space Grotesk', css: '"Space Grotesk", ' + SYS, g: 'Space+Grotesk:wght@400;500;600;700' },
    spacemono: { name: 'Space Mono', css: '"Space Mono", ui-monospace, Menlo, Consolas, monospace', g: 'Space+Mono:wght@400;700' },
    playfair: { name: 'Playfair Display', css: '"Playfair Display", Georgia, serif', g: 'Playfair+Display:wght@400;600;700' },
    dmserif: { name: 'DM Serif Display', css: '"DM Serif Display", Georgia, serif', g: 'DM+Serif+Display' },
    bebas: { name: 'Bebas Neue', css: '"Bebas Neue", Impact, "Arial Narrow", sans-serif', g: 'Bebas+Neue' },
    silkscreen: { name: 'Silkscreen (pixel)', css: '"Silkscreen", ui-monospace, Menlo, monospace', g: 'Silkscreen:wght@400;700' },
    custom: { name: 'My own font', css: '"My Custom Font", ' + SYS }
  };
  var FONT_ORDER = ['sans', 'tiny5', 'dmmono', 'editundo', 'inter', 'grotesk', 'spacemono', 'playfair', 'dmserif', 'bebas', 'silkscreen', 'custom'];
  var ICONS = {
    up: '<path d="M5 15l7-7 7 7"/>',
    down: '<path d="M5 9l7 7 7-7"/>',
    copy: '<rect x="9" y="9" width="11" height="11"/><path d="M5 15V5h10"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="11" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16" cy="11" r="1"/>',
    arrow: '<path d="M7 17L17 7M9 7h8v8"/>'
  };

  var app = document.getElementById('app');
  var ui = document.getElementById('ui');
  var root = document.documentElement;
  var S, saved, pending = {}, editing = false, previewing = false, panelEl = null, themeSet = false, sel = null;
  var tbar = null, saveBtn = null, pageBtn = null, undoBtn = null, redoBtn = null, insp = null, inspHead = null, inspTabs = null, inspBody = null, backBtn = null, ro = null;
  var busy = false, memCfg = null, toastEl = null, toastT = 0, tapCount = 0, tapT = 0, rq = 0, pickInput = null, vswitchEl = null, screenswEl = null, openIdx = -1;
  var hist = [], redoStack = [], histT = 0, tabMemo = {}, slideIdx = 0;

  /* ---------- helpers ---------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid() { return Math.random().toString(36).slice(2, 8); }
  /* Projects live only in site.json, so they may be missing on an old file. */
  function ensureProjects() {
    if (!S.projects || typeof S.projects !== 'object') S.projects = {};
    if (!Array.isArray(S.projects.items)) S.projects.items = [];
    return S.projects;
  }
  function hv(v) { return /^#[0-9a-f]{6}$/i.test(v || ''); }
  /* Accepts #abc, abc, #aabbcc, aabbcc. Returns #aabbcc or '' if unusable. */
  /* make every stored colour a clean #rrggbb so nothing breaks on load */
  function fixColorsAll(o) {
    var COLOUR_KEYS = ['bg', 'fg', 'card', 'line', 'muted', 'ph', 'shade', 'accent', 'page', 'shadow', 'ink'];
    function walk(obj) {
      if (!obj || typeof obj !== 'object') return;
      Object.keys(obj).forEach(function (k) {
        var v = obj[k];
        if (typeof v === 'string' && /color|bg|fg|ink|shadow|shade|muted|line|border/i.test(k)) {
          if (v) {
            var c = normHex(v);
            obj[k] = c || '';
          }
        } else if (Array.isArray(v)) {
          v.forEach(walk);
        } else if (v && typeof v === 'object') {
          walk(v);
        }
      });
    }
    walk(o.colors);
    walk(o.choose && o.choose.colors);
    walk(o.landing && o.landing.colors);
    (o.buttons || []).forEach(function (b) { if (b.bg) b.bg = normHex(b.bg) || ''; if (b.fg) b.fg = normHex(b.fg) || ''; });
    ((o.workPage && o.workPage.buttons) || []).forEach(function (b) { if (b.bg) b.bg = normHex(b.bg) || ''; if (b.fg) b.fg = normHex(b.fg) || ''; });
    ((o.projects && o.projects.items) || []).forEach(function (p) { if (p && p.colors) walk(p.colors); });
  }

  function normHex(v) {
    var t = String(v == null ? '' : v).trim().toLowerCase();
    if (!t) return '';
    if (t.charAt(0) === '#') t = t.slice(1);
    if (/^[0-9a-f]{3}$/.test(t)) t = t[0] + t[0] + t[1] + t[1] + t[2] + t[2];
    if (/^[0-9a-f]{6}$/.test(t)) return '#' + t;
    return '';
  }
  function onColor(hex) {
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#111111' : '#ffffff';
  }
  function merge(d, s) {
    var o = clone(d);
    s = s || {};
    Object.keys(s).forEach(function (k) { if (s[k] !== undefined && s[k] !== null) o[k] = s[k]; });
    o.layout = Object.assign({}, d.layout, s.layout || {});
    var SL = s.layout || {};
    if (SL.shadowPx === undefined && SL.shadow) o.layout.shadowPx = { off: 0, subtle: 6, medium: 10 }[SL.shadow] || 6;
    if (SL.cols === undefined && SL.cards === 'grid') o.layout.cols = 2;
    if (SL.bodyFont === undefined && SL.font) { var mf = { serif: 'playfair', mono: 'spacemono' }[SL.font] || 'sans'; o.layout.bodyFont = mf; o.layout.headFont = mf; }
    o.show = Object.assign({}, d.show, s.show || {});
    o.colors = Object.assign({}, d.colors, s.colors || {});
    o.work = Object.assign({}, d.work, s.work || {});
    o.work.cta = Object.assign({}, d.work.cta, (s.work && s.work.cta) || {});
    o.choose = Object.assign({}, d.choose, s.choose || {});
    o.choose.work = Object.assign({}, d.choose.work, (s.choose && s.choose.work) || {});
    o.choose.network = Object.assign({}, d.choose.network, (s.choose && s.choose.network) || {});
    o.workPage = Object.assign({}, d.workPage, s.workPage || {});
    if (!Array.isArray(o.workPage.buttons)) o.workPage.buttons = [];
    /* the old single call-to-action becomes the first button */
    if (!o.workPage.buttons.length && s.workPage && s.workPage.cta && s.workPage.cta.label) {
      o.workPage.buttons = [Object.assign({ id: 'cta1', style: 'main', bg: '', fg: '', cursorOn: true, cursorText: '' }, s.workPage.cta)];
    }
    o.landing = Object.assign({}, d.landing, s.landing || {});
    if (!Array.isArray(o.landing.buttons)) o.landing.buttons = [];
    o.landing.colors = Object.assign({}, d.landing.colors, (s.landing && s.landing.colors) || {});
    o.landing.effects = Object.assign({}, d.landing.effects, (s.landing && s.landing.effects) || {});
    o.landing.cards = d.landing.cards.map(function (def, k) {
      return Object.assign({}, def, (s.landing && s.landing.cards && s.landing.cards[k]) || {});
    });
    if (!Array.isArray(o.landing.tickerWords)) o.landing.tickerWords = clone(d.landing.tickerWords);
    if (!Array.isArray(o.buttons)) o.buttons = [];
    if (!Array.isArray(o.work.items)) o.work.items = [];
    fixColorsAll(o);
    return o;
  }
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === false || v === null || v === undefined) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) continue;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return el;
  }
  function icon(name, size) {
    var s = h('span', { class: 'ico', 'aria-hidden': 'true' });
    s.innerHTML = '<svg viewBox="0 0 24 24" width="' + (size || 20) + '" height="' + (size || 20) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">' + ICONS[name] + '</svg>';
    return s;
  }
  function safeUrl(u) {
    u = (u || '').trim();
    if (!u) return '#';
    if (/^(https?:|mailto:|tel:|#|\/|\.\/|\.\.\/)/i.test(u)) return u;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u)) return 'mailto:' + u;
    if (/^[a-z][a-z0-9+.\-]*:/i.test(u)) return '#';
    return 'https://' + u;
  }
  function initials(n) {
    var w = (n || '').trim().split(/\s+/).filter(Boolean);
    return (w.slice(0, 2).map(function (x) { return x.charAt(0); }).join('') || '?').toUpperCase();
  }
  function imgSrc(p) { return pending[p] ? pending[p].url : p; }
  function imgEl(p) {
    var i = h('img', { src: imgSrc(p), alt: '' });
    i.addEventListener('error', function () { var par = i.parentNode; i.remove(); if (par) par.classList.remove('has'); });
    return i;
  }
  function isDirty() { return JSON.stringify(S) !== saved || Object.keys(pending).length > 0; }
  function short(t, n) { t = (t || '').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
  function scheduleRender() {
    if (rq) return;
    rq = requestAnimationFrame(function () { rq = 0; render(); });
  }

  /* ---------- history (undo / redo) ---------- */
  function histInit() { hist = [JSON.stringify(S)]; redoStack = []; clearTimeout(histT); histT = 0; }
  function pushHist() {
    histT = 0;
    var cur = JSON.stringify(S);
    if (hist[hist.length - 1] !== cur) {
      hist.push(cur);
      if (hist.length > 80) hist.shift();
      redoStack = [];
    }
    updateBar();
  }
  function flushHist() { if (histT) { clearTimeout(histT); pushHist(); } }
  function changed() { clearTimeout(histT); histT = setTimeout(pushHist, 400); updateBar(); }
  function chg() { changed(); scheduleRender(); }
  function fixSel() {
    if (!sel) return;
    var ok = true;
    if (sel.t === 'btn') ok = !!S.buttons[sel.i];
    else if (sel.t === 'card') ok = !!S.work.items[sel.i];
    else if (sel.t === 'project') ok = !!ensureProjects().items[sel.i];
    else if (sel.t === 'workBtn') ok = !!S.workPage.buttons[sel.i];
    else if (sel.t === 'landBtn') ok = !!(S.landing.buttons || [])[sel.i];
    else if (sel.t === 'banner') ok = S.show.banner;
    else if (sel.t === 'logo') ok = S.show.logo;
    else if (sel.t === 'name') ok = S.show.name;
    else if (sel.t === 'bio') ok = S.show.bio;
    if (!ok) sel = null;
  }
  function undo() {
    flushHist();
    if (hist.length < 2) return;
    redoStack.push(hist.pop());
    S = JSON.parse(hist[hist.length - 1]);
    fixSel(); render(); renderInspector(); updateBar();
  }
  function redo() {
    if (!redoStack.length) return;
    hist.push(redoStack.pop());
    S = JSON.parse(hist[hist.length - 1]);
    fixSel(); render(); renderInspector(); updateBar();
  }

  /* ---------- look: layout, fonts and colors ---------- */
  function applyLayout() {
    var L = S.layout, C = S.colors || {};
    var wd = { narrow: '440px', medium: '560px', wide: '760px', xl: '960px' };
    root.style.setProperty('--col', wd[L.width] || wd.medium);
    root.style.setProperty('--sh', (Number(L.shadowPx) >= 0 ? Math.min(Number(L.shadowPx), 40) : 6) + 'px');
    var bf = FONTS[L.bodyFont] || FONTS.sans, hf = FONTS[L.headFont] || FONTS.sans;
    root.style.setProperty('--font', bf.css);
    root.style.setProperty('--font-head', hf.css);
    root.style.setProperty('--zs', String(Math.max(0.5, Math.min(3, (Number(L.scalePhone) || 100) / 100))));
    root.style.setProperty('--zd', String(Math.max(0.5, Math.min(3, (Number(L.scaleDesk) || 125) / 100))));
    function pct(v) { return Math.max(30, Math.min(200, Number(v) || 100)) / 100; }
    root.style.setProperty('--lsz', Math.max(32, Math.min(300, Number(L.logoSize) || 96)) + 'px');
    root.style.setProperty('--bcol', 'calc(var(--col) * ' + pct(L.bannerSize) + ')');
    root.style.setProperty('--wcol', 'calc(var(--col) * ' + pct(L.workSize) + ')');
    loadFonts();
    if (L.theme === 'light' || L.theme === 'dark') { root.setAttribute('data-theme', L.theme); themeSet = true; }
    else if (themeSet) { root.removeAttribute('data-theme'); themeSet = false; }
    function setv(n, v) { if (hv(v)) root.style.setProperty(n, v); else root.style.removeProperty(n); }
    setv('--bg', C.bg); setv('--card', C.card); setv('--fg', C.text); setv('--muted', C.muted);
    setv('--line', C.line); setv('--shade', C.shadow); setv('--ink', C.main);
    setv('--head', C.head); setv('--btnbg', C.btn); setv('--btnfg', C.btnText); setv('--ph', C.placeholder);
    if (hv(C.mainText)) root.style.setProperty('--ink-fg', C.mainText);
    else if (hv(C.main)) root.style.setProperty('--ink-fg', onColor(C.main));
    else root.style.removeProperty('--ink-fg');

    /* The choose screen and the work screen carry their own settings. */
    var CH = S.choose || DEFAULT.choose, WP = S.workPage || DEFAULT.workPage;
    function sc(v) { return String(Math.max(0.3, Math.min(2.5, (Number(v) || 100) / 100))); }
    setv('--choose-seam', CH.seam);
    setv('--choose-work-bg', CH.work.bg);
    setv('--choose-work-fg', CH.work.fg);
    root.style.setProperty('--choose-work-scale', sc(CH.work.scale));
    setv('--choose-net-bg', CH.network.bg);
    setv('--choose-net-fg', CH.network.fg);
    root.style.setProperty('--choose-net-scale', sc(CH.network.scale));
    [['work', '--choose-work-image'], ['network', '--choose-net-image']].forEach(function (pair) {
      var src = CH[pair[0]].image;
      if (src) root.style.setProperty(pair[1], 'url("' + imgSrc(src) + '")');
      else root.style.removeProperty(pair[1]);
    });
    setv('--choose-hover', CH.hover);
    root.style.setProperty('--choose-hover-strength', String(Math.max(0, Math.min(0.4, (Number(CH.hoverStrength) || 0) / 100))));
    root.style.setProperty('--choose-dim', String(Math.max(0, Math.min(0.8, (Number(CH.dim) || 0) / 100))));

    /* the landing screen takes all of its numbers from here */
    var LD = S.landing || DEFAULT.landing;
    var LE = LD.effects || DEFAULT.landing.effects;
    var LC = LD.colors || DEFAULT.landing.colors;
    setv('--ld-bg', LC.bg);
    setv('--ld-card', LC.card);
    setv('--ld-ink', LC.ink);
    setv('--ld-sh', LC.shadow);
    var LF = LD.fonts || DEFAULT.landing.fonts;
    if (LF.main) root.style.setProperty('--ld-font-main', '"' + LF.main + '", monospace');
    else root.style.removeProperty('--ld-font-main');
    if (LF.caption) root.style.setProperty('--ld-font-caption', '"' + LF.caption + '", "Edit Undo", monospace');
    else root.style.removeProperty('--ld-font-caption');
    if (LE.slideMs) root.style.setProperty('--slide-dur', (Math.max(50, Math.min(3000, Number(LE.slideMs))) / 1000) + 's');
    root.style.setProperty('--ld-grow-fr', Math.max(1, Math.min(3, Number(LE.hoverGrow) || 1.3)) + 'fr');
    root.style.setProperty('--ld-shrink-fr', Math.max(0.3, Math.min(1, Number(LE.hoverShrink) || 0.85)) + 'fr');
    root.style.setProperty('--ld-shadow', Math.max(0, Math.min(60, Number(LE.shadowSize) || 12)) + 'px');
    root.style.setProperty('--ld-shadow-hover', Math.max(0, Math.min(80, Number(LE.shadowHover) || 18)) + 'px');
    root.style.setProperty('--ld-parallax', Math.max(0, Math.min(60, Number(LE.parallax) || 16)) + 'px');
    root.style.setProperty('--ld-hop', Math.max(0, Math.min(40, Number(LE.textHop) || 10)) + 'px');
    root.style.setProperty('--ld-stagger', Math.max(0, Math.min(200, Number(LE.hopStaggerMs) || 45)) + 'ms');
    root.style.setProperty('--ld-intro', (Math.max(0, Math.min(3000, Number(LE.introMs) || 900)) / 1000) + 's');
    if (L.matchBg !== false) {
      root.style.removeProperty('--choose-page-bg');
      setv('--work-bg', C.bg);
    } else {
      setv('--choose-page-bg', CH.bg);
      setv('--work-bg', WP.bg);
    }
    root.style.setProperty('--work-dim', String(Math.max(0, Math.min(0.9, (Number(WP.dim) || 0) / 100))));
    root.style.setProperty('--work-blur', Math.max(0, Math.min(30, Number(WP.blur) || 0)) + 'px');
    var WH = WP.hop || DEFAULT.workPage.hop;
    root.style.setProperty('--wk-hop', Math.max(0, Math.min(40, Number(WH.amount) || 0)) + 'px');
    root.style.setProperty('--wk-stagger', Math.max(0, Math.min(200, Number(WH.staggerMs) || 0)) + 'ms');
    root.style.setProperty('--wk-dur', (Math.max(50, Math.min(2000, Number(WH.durationMs) || 500)) / 1000) + 's');
    root.style.setProperty('--wk-steps', String(Math.max(1, Math.min(9, Number(WH.steps) || 3))));
    setv('--work-fg', WP.fg);
    setv('--work-card-bg', WP.cardBg);
    setv('--work-line', WP.line);
    setv('--work-muted', WP.muted);
    root.style.setProperty('--work-z', String(Math.max(0.6, Math.min(1.8, (Number(WP.scale) || 100) / 100))));
    root.style.setProperty('--slide-ease', L.slideEase || 'cubic-bezier(.22,.61,.36,1)');
    var ldDur = (S.landing && S.landing.effects && Number(S.landing.effects.slideMs)) || L.slideDur;
    root.setAttribute('data-slide', L.slideMode || 'slide');
  }
  function paintBtn(el, bg, fg) {
    if (hv(bg)) {
      el.style.background = bg;
      el.style.borderColor = bg;
      el.style.color = hv(fg) ? fg : onColor(bg);
    } else if (hv(fg)) {
      el.style.color = fg;
    }
  }

  /* ---------- fonts ---------- */
  var fontKey = '';
  function loadFonts() {
    var L = S.layout, want = {};
    if (editing) FONT_ORDER.forEach(function (k) { want[k] = 1; });
    else { want[L.headFont] = 1; want[L.bodyFont] = 1; }
    var fam = [];
    Object.keys(want).forEach(function (k) { if (FONTS[k] && FONTS[k].g) fam.push(FONTS[k].g); });
    fam.sort();
    var key = fam.join('&');
    if (key !== fontKey) {
      fontKey = key;
      var old = document.getElementById('gfont');
      if (old) old.remove();
      if (fam.length) {
        var l = document.createElement('link');
        l.id = 'gfont'; l.rel = 'stylesheet';
        l.href = 'https://fonts.googleapis.com/css2?family=' + fam.join('&family=') + '&display=swap';
        document.head.appendChild(l);
      }
    }
    var st = document.getElementById('cfont');
    var ff = S.fontFile || '';
    var src = ff ? imgSrc(ff) : '';
    if (!src) { if (st) st.remove(); return; }
    if (!st) { st = document.createElement('style'); st.id = 'cfont'; document.head.appendChild(st); }
    var ext = (ff.split('.').pop() || '').toLowerCase();
    var fmt = { ttf: 'truetype', otf: 'opentype', woff: 'woff', woff2: 'woff2' }[ext];
    var css = '@font-face{font-family:"My Custom Font";font-display:swap;src:url("' + src + '")' + (fmt ? ' format("' + fmt + '")' : '') + ';}';
    if (st.textContent !== css) st.textContent = css;
  }

  /* ---------- selection ---------- */
  function isSel(t, i) { return !!sel && sel.t === t && sel.i === (i || 0); }
  function blockBar(t, i) {
    var arr = t === 'btn' ? S.buttons
      : (t === 'workBtn' ? S.workPage.buttons
      : (t === 'landBtn' ? (S.landing.buttons || [])
      : (t === 'project' ? ensureProjects().items : S.work.items)));
    function b(name, label, fn, off) {
      var el = h('button', { class: 'bb', type: 'button', 'aria-label': label, onclick: function (e) { e.stopPropagation(); fn(); } }, icon(name, 16));
      el.disabled = !!off;
      return el;
    }
    return h('div', { class: 'blkbar' },
      t === 'project' ? b('eye', 'Open this project', function () { openProject(i); }) : null,
      b('up', 'Move up', function () { swap(arr, i, -1); }, i <= 0),
      b('down', 'Move down', function () { swap(arr, i, 1); }, i >= arr.length - 1),
      b('copy', 'Duplicate', function () { dup(arr, i); }),
      b('trash', 'Delete', function () { del(arr, i); }));
  }
  function wrap(t, i, label, el, fit) {
    if (!editing) return el;
    var on = isSel(t, i);
    var w = h('div', { class: 'blk t-' + t + (fit ? ' fit' : '') + (on ? ' sel' : ''), 'data-label': label });
    w.appendChild(el);
    if (on && (t === 'btn' || t === 'workBtn' || t === 'card' || t === 'project')) w.appendChild(blockBar(t, i));
    w.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); select(t, i); });
    return w;
  }
  function select(t, i) {
    if (!t && !sel) return;
    sel = t ? { t: t, i: i || 0 } : null;
    if (t === 'card') slideIdx = i || 0;
    /* bring the panel you are editing to the front, so the in-place
       "+ Add button" of that screen is actually on screen */
    if (editing && window.__testlabsGo) {
      if (t === 'screenWork' || t === 'project' || t === 'workBtn') window.__testlabsGo('work');
      else if (t === 'screenChoose' || t === 'landBtn') window.__testlabsGo('choose');
      else window.__testlabsGo('network');
    }
    render();
    renderInspector();
    if (sel) requestAnimationFrame(reveal);
  }
  /* The page scrolls inside its own panel (#view-network), not the window,
     so anything that scrolls has to go through this. */
  function scrollBox() {
    return document.getElementById('view-network') || document.documentElement;
  }
  function reveal() {
    var el = app.querySelector('.blk.sel');
    if (!el) return;
    var box = scrollBox();
    var r = el.getBoundingClientRect();
    var vh = box.clientHeight || window.innerHeight;
    var ph = window.innerWidth >= 900 ? 0 : (insp ? insp.offsetHeight : 0);
    var top = 76, bottom = vh - ph - 16;
    if (r.top < top || r.bottom > bottom) {
      var want = top + Math.max(10, (bottom - top - r.height) / 2);
      box.scrollBy({ top: r.top - want, behavior: 'smooth' });
    }
  }
  function swap(arr, i, d) {
    var j = i + d;
    if (j < 0 || j >= arr.length) return;
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    sel.i = j;
    if (sel.t === 'card') slideIdx = j;
    changed(); render(); renderInspector();
    requestAnimationFrame(reveal);
  }
  function dup(arr, i) {
    var c = clone(arr[i]);
    c.id = uid();
    if (c.label) c.label = c.label + ' copy';
    arr.splice(i + 1, 0, c);
    sel = { t: sel ? sel.t : 'btn', i: i + 1 };
    if (sel.t === 'card') slideIdx = i + 1;
    changed(); render(); renderInspector();
    requestAnimationFrame(reveal);
  }
  function del(arr, i) {
    arr.splice(i, 1);
    if (slideIdx >= S.work.items.length) slideIdx = Math.max(0, S.work.items.length - 1);
    sel = null;
    changed(); render(); renderInspector();
  }

  /* ---------- render the page ---------- */
  /* Keep the head in step with the page: the title tab and the link preview
     shown when someone shares the URL. */
  function syncMeta() {
    var name = (S.name || 'Testlabs').trim();
    var bio = (S.bio || '').trim() || 'Links and ways to work with me.';
    var d = document.querySelector('meta[name="description"]');
    var t = document.querySelector('meta[property="og:title"]');
    var o = document.querySelector('meta[property="og:description"]');
    if (d) d.setAttribute('content', bio);
    if (t) t.setAttribute('content', name);
    if (o) o.setAttribute('content', bio);
  }

  /* ---------- the choose screen ---------- */
  function metalLayers() {
    var box = h('div', { class: 'cl-bg', 'aria-hidden': 'true' });
    [['work', 'l'], ['network', 'r']].forEach(function (p) {
      var c = S.choose[p[0]];
      var layer = h('div', { class: 'cl-metal ' + p[1] });
      if (c.image) layer.style.backgroundImage = 'url("' + imgSrc(c.image) + '")';
      box.appendChild(layer);
    });
    return box;
  }

  function renderChoose() {
    var host = document.querySelector('#view-choose .choose');
    if (!host) return;
    var C = S.choose;
    var layout = (C.layout === 'tiles' || C.layout === 'posters' || C.layout === 'cards') ? C.layout : 'index';
    host.className = 'choose layout-' + layout;
    host.textContent = '';

    function pick(href, cls) {
      var a = h('a', { class: cls, href: href });
      if (editing) {
        a.classList.add('editable');
        if (isSel('screenChoose', 0)) a.classList.add('sel');
        a.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); select('screenChoose', 0); });
      }
      return a;
    }

    var wrap, a;

    if (layout === 'tiles') {
      host.appendChild(metalLayers());
      wrap = h('div', { class: 'cl-tiles' });
      wrap.appendChild(h('p', { class: 'cl-brand', text: C.brand || '' }));
      [['work', '#work'], ['network', '#network']].forEach(function (p) {
        var c = C[p[0]];
        a = pick(p[1], 'cl-tile' + (p[0] === 'network' ? ' r' : ''));
        a.appendChild(h('b', { text: c.label || '' }));
        a.appendChild(h('span', { text: c.note || '' }));
        wrap.appendChild(a);
      });
      host.appendChild(wrap);
      return;
    }

    if (layout === 'cards') {
      host.appendChild(landingEl());
      landingBoot();
      syncCursor();
      syncTicker();
      return;
    }
    syncCursor();
    syncTicker();

    if (layout === 'posters') {
      wrap = h('div', { class: 'cl-posters' });
      [['work', '#work', 'l'], ['network', '#network', 'r']].forEach(function (p) {
        var c = C[p[0]];
        a = pick(p[1], 'cl-poster ' + p[2]);
        if (c.image) a.appendChild(h('img', { src: imgSrc(c.image), alt: '' }));
        a.appendChild(h('b', { text: c.label || '' }));
        a.appendChild(h('i', { text: c.note || '' }));
        wrap.appendChild(a);
      });
      host.appendChild(wrap);
      return;
    }

    host.appendChild(metalLayers());
    wrap = h('div', { class: 'cl-index' });
    wrap.appendChild(h('h1', { class: 'cl-word', text: C.brand || '' }));
    [['work', '#work'], ['network', '#network']].forEach(function (p) {
      var c = C[p[0]];
      a = pick(p[1], 'cl-row' + (p[0] === 'network' ? ' r' : ''));
      a.appendChild(h('b', { text: c.label || '' }));
      a.appendChild(h('span', { text: c.note || '' }));
      wrap.appendChild(a);
    });
    host.appendChild(wrap);
  }

  /* ---------- the landing screen (Cards layout) ---------- */
  /* Phones get no mouse-only effects: no hover resize, no parallax. */
  var TOUCH = !!(window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches);

  function ldFlag(LD, name, dflt) {
    if (LD.effects && typeof LD.effects[name] === 'boolean') return LD.effects[name];
    if (typeof LD[name] === 'boolean') return LD[name];
    return dflt;
  }

  function landingEl() {
    var LD = S.landing || DEFAULT.landing;
    var showTicker = ldFlag(LD, 'ticker', true);
    var box = h('div', { class: 'land' + (showTicker ? '' : ' no-tick') });

    box.appendChild(h('header', { class: 'ld-top' },
      h('span', { class: 'ld-brand', text: LD.brand || 'Testlabs' }),
      h('small', { class: 'ld-meta' },
        h('span', { class: 'ld-status' }, h('i', { class: 'ld-dot' }), LD.status || ''),
        LD.showClock === false ? null : h('span', { class: 'ld-clk', text: '--:--' }))));

    var grid = h('div', { class: 'ld-grid' });
    /* when both cards use the cursor, the whole grid is one zone so moving
       Work -> Network never drops out of the open state */
    var cursorOn = ldFlag(LD, 'customCursor', true);
    var bothOn = (LD.cards || []).every(function (c) { return c.cursorOn !== false; });
    if (cursorOn && bothOn) {
      grid.setAttribute('data-cursor', 'invert');
      grid.setAttribute('data-cursor-label', LD.cursorCardLabel || LD.cursorLabel || 'HIRE');
    }
    (LD.cards || []).forEach(function (c, k) {
      var card = h('a', {
        class: 'ld-card ' + (k === 0 ? 'l' : 'r'),
        href: k === 0 ? '#work' : '#network',
        'aria-label': (c.title || '') + ', ' + (c.caption || '')
      });
      var pic = c.image || (k === 0 ? S.choose.work.image : S.choose.network.image);
      if (pic) {
        var mi = h('img', { class: 'ld-metal', src: imgSrc(pic), alt: '' });
        if (c.imagePosition) mi.style.objectPosition = c.imagePosition;
        card.appendChild(mi);
      }
      if (cursorOn && c.cursorOn !== false && !bothOn) {
        card.setAttribute('data-cursor', c.cursorStyle || 'invert');
        card.setAttribute('data-cursor-label', c.cursorText || LD.cursorLabel || 'HIRE');
      }
      card.appendChild(h('span', { class: 'ld-idx', text: c.index || (k === 0 ? '01' : '02') }));
      card.appendChild(h('span', { class: 'ld-arr', 'aria-hidden': 'true' }, icon('arrow', 24)));

      var ttl = h('span', { class: 'ld-ttl' });
      (c.title || '').split('').forEach(function (ch, j) {
        var i = h('i', { text: ch === ' ' ? '\u00a0' : ch });
        i.style.setProperty('--i', j);
        ttl.appendChild(i);
      });
      card.appendChild(h('span', { class: 'ld-bar' }, ttl, h('span', { class: 'ld-cap', text: c.caption || '' })));

      /* the resize and the parallax are pointer effects: phones get neither */
      if (!TOUCH) {
        card.addEventListener('mouseenter', function () { grid.className = 'ld-grid h' + (k + 1); });
        card.addEventListener('mouseleave', function () {
          grid.className = 'ld-grid';
          card.style.setProperty('--mx', 0);
          card.style.setProperty('--my', 0);
        });
        card.addEventListener('mousemove', function (e) {
          var r = card.getBoundingClientRect();
          card.style.setProperty('--mx', ((e.clientX - r.left) / r.width - 0.5) * 2);
          card.style.setProperty('--my', ((e.clientY - r.top) / r.height - 0.5) * 2);
        });
      }
      card.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          var kids = grid.children;
          var next = kids[(k + (e.key === 'ArrowRight' ? 1 : kids.length - 1)) % kids.length];
          if (next) next.focus();
        }
      });
      card.addEventListener('focus', function () { grid.className = 'ld-grid h' + (k + 1); });
      card.addEventListener('blur', function () { grid.className = 'ld-grid'; });
      card.addEventListener('click', function (e) {
        if (editing) {
          e.preventDefault();
          e.stopPropagation();
          select('screenChoose', 0);
          return;
        }
        e.preventDefault();
        if (window.__testlabsGo) window.__testlabsGo(k === 0 ? 'work' : 'network');
      });
      grid.appendChild(card);
    });
    box.appendChild(h('main', { class: 'ld-main' }, grid));

    /* buttons under the cards; each one animates in from its own direction */
    if ((LD.buttons && LD.buttons.length) || editing) {
      var row = h('div', { class: 'ld-btns' });
      (LD.buttons || []).forEach(function (b, k) {
        if (!b || (!b.label && !editing)) return;
        var a = h('a', { class: 'ld-btn ' + (b.anim || 'up'), href: safeUrl(b.url || '#'), text: b.label || 'New button' });
        a.style.setProperty('--i', k);
        paintBtn(a, b.bg, b.fg);
        if (!editing && ldFlag(LD, 'customCursor', true) && b.cursorOn) {
          a.setAttribute('data-cursor', b.cursorStyle || 'invert');
          a.setAttribute('data-cursor-label', b.cursorText || LD.cursorLabel || 'HIRE');
        }
        row.appendChild(wrap('landBtn', k, 'Button: ' + short(b.label, 16), a));
      });
      if (editing) {
        row.appendChild(h('button', {
          class: 'addb', type: 'button', text: '+ Add button',
          onclick: function () {
            if (!Array.isArray(LD.buttons)) LD.buttons = [];
            LD.buttons.push({ id: uid(), label: 'New button', url: '', anim: 'up', cursorOn: false, cursorText: '', cursorStyle: 'invert' });
            changed();
            select('landBtn', LD.buttons.length - 1);
          }
        }));
      }
      box.appendChild(row);
    }

    return box;
  }

  /* ---------- one cursor and one ticker for the whole site ---------- */
  var gCur = null, gTxt = null;
  /* ---------- cursor styles: edit this object, nothing else ----------
     Every property drives the cursor through CSS variables:
       bg/blend/border/shadow .... the box layer  (.ld-cur)
       text/textBlend ............ the label layer (.ld-cur-txt)

     NOTE on `invert`: the label is a separate layer composited ON TOP of the
     blended box. With mix-blend-mode: difference, black is a no-op, so a #000
     label would be invisible — which is exactly the old bug. White + difference
     reproduces the exact pixels the single-layer cursor had before. */
  var CURSOR_STYLES = {
    invert: { bg: '#fff', blend: 'difference', border: 'none', shadow: 'none', text: '#fff', textBlend: 'difference' },
    solid: { bg: '#fff', blend: 'normal', border: '2px solid #000', shadow: '3px 3px 0 #000', text: '#000', textBlend: 'normal' },
    black: { bg: '#000', blend: 'normal', border: '2px solid #fff', shadow: '3px 3px 0 #fff', text: '#fff', textBlend: 'normal' },
    accent: { bg: '#ff3b3b', blend: 'normal', border: '2px solid #000', shadow: '3px 3px 0 #000', text: '#000', textBlend: 'normal' }
  };
  var CURSOR_DEFAULT = 'invert';

  function cursorStyleOf(name) {
    return CURSOR_STYLES[name] || CURSOR_STYLES[CURSOR_DEFAULT];
  }

  /* data-cursor="solid"        -> style (label from data-cursor-label)
     data-cursor="HIRE"         -> old markup: unknown style, so it is the label
     data-cursor-label="HIRE"   -> label only, default style */
  function cursorTarget(node) {
    while (node && node.nodeType === 1) {
      var style = node.getAttribute('data-cursor');
      var label = node.getAttribute('data-cursor-label');
      if (style != null || label != null) {
        var known = style && CURSOR_STYLES[style] ? style : '';
        var text = label != null ? label : (known ? '' : (style || ''));
        return { style: known || CURSOR_DEFAULT, label: text || '' };
      }
      node = node.parentElement;
    }
    return null;
  }

  function paintCursor(t) {
    if (!gCur) return;
    var st = cursorStyleOf(t && t.style);
    gCur.style.setProperty('--cur-bg', st.bg);
    gCur.style.setProperty('--cur-blend', st.blend || 'normal');
    gCur.style.setProperty('--cur-border', st.border || 'none');
    gCur.style.setProperty('--cur-shadow', st.shadow || 'none');
    if (gTxt) {
      gTxt.style.setProperty('--cur-text', st.text);
      gTxt.style.setProperty('--cur-text-blend', st.textBlend || 'normal');
    }
  }

  function showCursorTarget(t) {
    if (!gCur) return;
    paintCursor(t);
    gCur.classList.toggle('big', !!t);
    if (gTxt) {
      var text = t ? (t.label || '') : '';
      gTxt.textContent = text;
      gTxt.classList.toggle('big', !!t && !!text);
    }
  }

  function syncCursor() {
    var LD = S.landing || DEFAULT.landing;
    var on = ldFlag(LD, 'customCursor', true);
    if (!on) {
      if (gCur) { gCur.remove(); gCur = null; }
      if (gTxt) { gTxt.remove(); gTxt = null; }
      document.documentElement.classList.remove('ld-has-cursor');
      return;
    }
    if (!gCur) {
      gCur = h('div', { class: 'ld-cur', 'aria-hidden': 'true' });
      document.body.appendChild(gCur);
      gTxt = h('div', { class: 'ld-cur-txt', 'aria-hidden': 'true' });
      document.body.appendChild(gTxt);
      paintCursor(null);
    }
    gCur.style.display = editing ? 'none' : '';
    if (gTxt) gTxt.style.display = editing ? 'none' : '';
    document.documentElement.classList.add('ld-has-cursor');
  }

  var gTick = null;
  function syncTicker() {
    var LD = S.landing || DEFAULT.landing;
    var on = ldFlag(LD, 'ticker', true) && ldFlag(LD, 'tickerEverywhere', true);
    if (!on) {
      if (gTick) { gTick.remove(); gTick = null; }
      document.documentElement.classList.remove('has-tick');
      return;
    }
    var words = (LD.tickerWords && LD.tickerWords.length ? LD.tickerWords : DEFAULT.landing.tickerWords);
    var custom = (LD.tickerText || '').trim();
    var unit = (custom || words.join('   \u25C6   ')) + '   \u25C6   ';
    /* each half must be wider than the screen, or a gap appears at the loop */
    var half = '';
    while (half.length < 600) half += unit;
    var line = half + half;
    if (!gTick) {
      gTick = h('div', { class: 'gtick', 'aria-hidden': 'true' }, h('div', { class: 'ld-run' }));
      document.body.appendChild(gTick);
    }
    var run = gTick.firstChild;
    if (run.textContent !== line) run.textContent = line;
    /* speed is in pixels per second, so long text scrolls at the same pace
       as short text: the duration follows the real width of one half */
    var pxs = Math.max(10, Math.min(200, Number(LD.tickerSpeed) || 64));
    run.style.animationDirection = ldFlag(LD, 'tickerReverse', false) ? 'reverse' : 'normal';
    requestAnimationFrame(function () {
      var w = run.scrollWidth / 2;
      run.style.animationDuration = (w > 0 ? Math.max(8, w / pxs) : 28) + 's';
    });
    document.documentElement.classList.add('has-tick');
  }

  /* one clock and one cursor listener for the whole session */
  var ldTimer = null, ldCursorBound = false;
  function landingBoot() {
    if (!ldTimer) {
      ldTimer = setInterval(function () {
        var n = document.querySelector('.ld-clk');
        if (!n) return;
        try { n.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' LOCAL'; } catch (e) {}
      }, 15000);
    }
    if (!ldCursorBound && !TOUCH) {
      ldCursorBound = true;
      function moveCursor(x, y) {
        var tf = 'translate3d(' + x + 'px,' + y + 'px,0)';
        if (gCur) gCur.style.transform = tf;
        if (gTxt) gTxt.style.transform = tf;
      }
      document.addEventListener('pointermove', function (e) {
        moveCursor(e.clientX, e.clientY);
      }, { passive: true });
      /* delegated: works for elements the page creates later */
      document.addEventListener('pointerover', function (e) {
        var t = cursorTarget(e.target);
        moveCursor(e.clientX, e.clientY);
        showCursorTarget(t);
      }, { passive: true });
      document.addEventListener('pointerout', function (e) {
        showCursorTarget(cursorTarget(e.relatedTarget));
      }, { passive: true });
    }
    var n = document.querySelector('.ld-clk');
    if (n) {
      try { n.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' LOCAL'; } catch (e) {}
    }
  }

  /* ---------- the work screen ---------- */
  function renderWork() {
    var head = document.getElementById('work-head');
    var box = document.getElementById('projects');
    var foot = document.getElementById('work-foot');
    if (!head || !box || !foot) return;
    var WP = S.workPage;

    head.textContent = '';
    head.appendChild(wrap('screenWork', 0, 'Work screen: small line', txtEl('p', 'kicker', WP.kicker, 'Testlabs Work')));
    var titleEl = h('h1', { class: 'work-title' });
    if (editing || !WP.title) {
      titleEl.textContent = WP.title || 'Selected work';
      if (!WP.title) titleEl.classList.add('ph');
    } else {
      String(WP.title).split('').forEach(function (ch, k) {
        var gi = h('i', { text: ch === ' ' ? '\u00a0' : ch });
        gi.style.setProperty('--i', k);
        titleEl.appendChild(gi);
      });
    }
    head.appendChild(wrap('screenWork', 0, 'Work screen: title', titleEl));
    head.appendChild(wrap('screenWork', 0, 'Work screen: intro', txtEl('p', 'work-intro', WP.intro, 'A line about the work')));

    box.textContent = '';
    foot.textContent = '';
    var items = ensureProjects().items;
    var style = projectsStyle();
    items.forEach(function (it, i) {
      box.appendChild(projectEl(it, i));
      if (openIdx === i && style === 'inline') box.appendChild(detailEl(it, i));
    });
    if (!items.length && !editing) {
      box.appendChild(h('p', { class: 'projects-empty', text: 'No projects yet.' }));
    }
    if (!document.documentElement.classList.contains('wk-done')) {
      setTimeout(function () { document.documentElement.classList.add('wk-done'); }, 1400);
    }
    var LDw = S.landing || DEFAULT.landing;
    (WP.buttons || []).forEach(function (bt, bi) {
      if (!bt || !bt.label) return;
      var bel = h('a', { class: 'btn' + (bt.style === 'main' ? ' main' : ''), href: safeUrl(bt.url || '#'), text: bt.label });
      paintBtn(bel, bt.bg, bt.fg);
      if (/^https?:/i.test(safeUrl(bt.url || ''))) { bel.target = '_blank'; bel.rel = 'noopener noreferrer'; }
      if (ldFlag(LDw, 'customCursor', true) && bt.cursorOn) {
        bel.setAttribute('data-cursor', bt.cursorStyle || 'invert');
        bel.setAttribute('data-cursor-label', bt.cursorText || LDw.cursorLabel || 'HIRE');
      }
      foot.appendChild(wrap('workBtn', bi, 'Button: ' + short(bt.label, 16), bel));
    });

    if (editing) {
      foot.appendChild(h('button', {
        class: 'addb', type: 'button', text: '+ Add button',
        onclick: function () {
          WP.buttons.push({ id: uid(), label: 'New button', url: '', style: 'normal', bg: '', fg: '', cursorOn: false, cursorText: '' });
          changed();
          select('workBtn', WP.buttons.length - 1);
        }
      }));
    }

    if (!editing) {
      var tap = h('p', { class: 'work-tap', text: S.footer || '' });
      tap.addEventListener('click', function () {
        tapCount++;
        clearTimeout(tapT);
        tapT = setTimeout(function () { tapCount = 0; }, 2000);
        if (tapCount >= 5) { tapCount = 0; enterEdit(); }
      });
      foot.appendChild(tap);
    }
    if (editing) {
      foot.appendChild(h('button', {
        class: 'addb', type: 'button', text: '+ Add project',
        onclick: function () {
          ensureProjects().items.push({ id: uid(), image: '', video: '', title: 'New project', meta: '', url: '' });
          changed();
          select('project', ensureProjects().items.length - 1);
        }
      }));
    }
  }

  /* Every video link shape -> iframe src, without touching the network.
     Used while drawing the page; the editor also has an async version that
     can resolve Vimeo "vanity" links through oEmbed. */
  function embedUrlSync(u) {
    if (!u) return '';
    var s = String(u).trim();
    var tag = s.match(/<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
    if (tag) s = tag[1];
    if (/^https?:\/\/player\.vimeo\.com\/video\/\d+/i.test(s)) return s;

    var yt = s.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
    if (yt) {
      var t = s.match(/[?&](?:t|start)=(\d+)/);
      return 'https://www.youtube.com/embed/' + yt[1] + (t ? '?start=' + t[1] : '');
    }
    var vm = s.match(/vimeo\.com\/(?:[^\/?#]+\/)*?(?:video\/?)?(\d{5,})(?:\/([0-9a-zA-Z]+))?/);
    if (vm) {
      var h2 = (vm[2] || '').match(/^[0-9a-zA-Z]{6,}$/) ? vm[2] : '';
      return 'https://player.vimeo.com/video/' + vm[1] + (h2 ? '?h=' + h2 : '');
    }
    return '';
  }
  function embedSrc(u) { return embedUrlSync(u); }

  /* Async: also resolves links that have no number in them (vimeo.com/user/name/word)
     by asking Vimeo's oEmbed endpoint. Returns null when the link cannot play. */
  async function embedUrl(input) {
    input = String(input || '').trim();
    var m = input.match(/<iframe[^>]+src=["']([^"']+)["']/i);
    if (m) input = m[1];
    var fast = embedUrlSync(input);
    if (fast) return fast;

    var u;
    try { u = new URL(input); } catch (e) { return null; }
    var h = u.hostname.replace(/^www\./, '');

    if (h === 'vimeo.com' || h === 'player.vimeo.com') {
      try {
        var r = await fetch('https://vimeo.com/api/oembed.json?url=' + encodeURIComponent(u.origin + u.pathname) + '&dnt=1');
        var j = await r.json();
        var sm = (j.html || '').match(/src="([^"]+)"/);
        if (sm) return sm[1].replace(/&amp;/g, '&');
      } catch (e) {}
      return null;
    }
    if (h === 'youtu.be') return 'https://www.youtube.com/embed/' + u.pathname.slice(1);
    if (h.endsWith('youtube.com')) {
      var v = u.searchParams.get('v') || (u.pathname.match(/\/(shorts|embed)\/([\w-]+)/) || [])[2];
      return v ? 'https://www.youtube.com/embed/' + v : null;
    }
    return null;
  }

  /* a web address that we already know cannot play (vanity Vimeo links are
     allowed through: they are resolved with oEmbed) */
  function badVideoLink(u) {
    if (!u) return false;
    var v = String(u).trim();
    if (!/^https?:\/\//i.test(v) && !/^\.\.?\//.test(v) && !/^[\w-]+\//.test(v)) return false;
    if (embedUrlSync(v)) return false;
    if (/vimeo\.com\//i.test(v)) return false;
    if (/\.(mp4|webm|ogv|mov|m4v)(\?|#|$)/i.test(v)) return false;
    return true;
  }

  /* the box every embedded player lives in */
  function vidBox(link, aspect) {
    var wrap = h('div', { class: 'vid' });
    if (aspect) wrap.style.setProperty('--vid-ar', String(aspect));
    wrap.appendChild(h('iframe', {
      src: embedSrc(link),
      allow: 'autoplay; fullscreen; picture-in-picture',
      allowfullscreen: 'allowfullscreen',
      loading: 'lazy',
      referrerpolicy: 'strict-origin-when-cross-origin',
      title: 'Video'
    }));
    return wrap;
  }

  function videoEl(src, poster) {
    var v = h('video', { controls: 'controls', playsinline: 'playsinline', preload: 'metadata' });
    v.src = imgSrc(src);
    if (poster) v.setAttribute('poster', imgSrc(poster));
    return v;
  }

  function projectEl(it, i) {
    var media = h('span', { class: 'project-media' });
    if (it.video) {
      if (embedSrc(it.video)) {
        media.appendChild(vidBox(it.video));
      } else if (badVideoLink(it.video)) {
        media.appendChild(h('p', { class: 'vid-bad', text: 'This video link is not supported' }));
      } else {
        media.appendChild(videoEl(it.video, it.image));
      }
    } else if (it.image) {
      media.appendChild(imgEl(it.image));
    } else if (editing) {
      media.appendChild(h('span', { class: 'empty ph', text: 'No picture or video' }));
    }

    var card = h('div', { class: 'project' }, media);
    var pc = it.colors || {};
    if (hv(pc.cardBg)) card.style.setProperty('--p-card-bg', pc.cardBg);
    if (hv(pc.cardTitleFg)) card.style.setProperty('--p-card-title', pc.cardTitleFg);
    if (hv(pc.cardMetaFg)) card.style.setProperty('--p-card-meta', pc.cardMetaFg);
    if (hv(pc.cardBorder)) card.style.setProperty('--p-card-border', pc.cardBorder);
    if (hv(pc.cardShadow)) card.style.setProperty('--p-card-shadow', pc.cardShadow);
    card.setAttribute('data-pi', i);
    if (!editing && openIdx === i) card.classList.add('picked');
    card.style.setProperty('--pi', i);
    if (!editing) {
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.addEventListener('click', function () { openProject(i, card); });
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProject(i, card); }
      });
      if (openIdx === i) card.classList.add('open');
    }
    if (it.title || it.meta) {
      var ttl = h('span', { class: 'project-title' });
      (it.title || '').split('').forEach(function (ch, k) {
        var gi = h('i', { text: ch === ' ' ? '\u00a0' : ch });
        gi.style.setProperty('--i', k);
        ttl.appendChild(gi);
      });
      card.appendChild(h('span', { class: 'project-body' },
        ttl,
        it.meta ? h('span', { class: 'project-meta', text: it.meta }) : null));
    }
    return wrap('project', i, 'Project ' + (i + 1), card);
  }

  /* ---------- opening a project ---------- */
  function projectsStyle() {
    return ensureProjects().openStyle === 'inline' ? 'inline' : 'sheet';
  }

  function ensureMedia(pr) {
    if (!Array.isArray(pr.media)) pr.media = [];
    return pr.media;
  }

  function projectColors(pr) {
    if (!pr.colors || typeof pr.colors !== 'object') pr.colors = {};
    return pr.colors;
  }

  function closeDetail() {
    var sheet = document.querySelector('.pdetail-sheet');
    if (sheet) sheet.remove();
    var inline = document.querySelector('.project-detail.inline');
    if (inline) inline.remove();
    Array.prototype.forEach.call(document.querySelectorAll('.project.picked'), function (c) {
      c.classList.remove('picked');
    });
    var view = document.getElementById('view-work');
    if (view) view.classList.remove('has-open');
    syncProjPrevBtn();
  }

  /* Claude's expanding preview. It grows the real box (left/top/width/height)
     so the text reflows at full size instead of being scaled up. */
  var ptInst = null;
  function ptProjects() {
    return ensureProjects().items.map(function (p, idx) {
      return {
        /* every project needs a unique id or the preview drops it */
        id: p.id || ('proj-' + idx),
        title: p.title || 'Project',
        meta: p.meta || '',
        img: p.image ? imgSrc(p.image) : '',
        video: p.video ? (embedSrc(p.video) || imgSrc(p.video)) : '',
        videoEmbed: p.video ? !!embedSrc(p.video) : false,
        description: p.description || '',
        colors: p.colors || {},
        gallery: (Array.isArray(p.media) ? p.media : []).filter(function (m) {
          return m && (m.src || (m.type === 'video' && (m.embed || m.url)));
        }).map(function (m) {
          var isEmbed = m.type === 'video' ? !!m.embed : !!embedUrlSync(m.src);
          var ar = m.aspect || m.aspectRatio || 0;
          if (typeof ar === 'string' && ar.indexOf(':') > 0) {
            var q = ar.split(':');
            ar = (Number(q[0]) || 0) / (Number(q[1]) || 1);
          }
          return {
            src: isEmbed ? (m.embed || embedSrc(m.src)) : imgSrc(m.src),
            caption: m.caption || '',
            embed: isEmbed,
            aspect: Number(ar) > 0 ? Number(ar) : 0,
            video: !isEmbed && (m.type === 'video' || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(m.src || ''))
          };
        })
      };
    });
  }
  var ptWarned = false;
  function ptApi() {
    if (!window.ProjectTransition) {
      if (!ptWarned) {
        ptWarned = true;
        toast('project-transition.js is missing — upload it for the smooth project transition.');
      }
      return null;
    }
    if (!ptInst) {
      ptInst = window.ProjectTransition.create({
        maxWidth: 760,
        duration: 460,
        /* lets 'Next' find the card for any project, however many there are */
        cardFor: function (n) { return document.querySelector('.project[data-pi="' + n + '"]'); },
        bounds: function () {
          if (!editing) return null;
          var vw = window.innerWidth, vh = window.innerHeight;
          var top = tbar ? tbar.offsetHeight : 56;
          if (vw >= 900) {
            var rw = insp && !insp.hidden ? insp.offsetWidth : 340;
            return { left: 0, top: top, width: Math.max(240, vw - rw), height: Math.max(220, vh - top) };
          }
          var bh = insp && !insp.hidden ? insp.offsetHeight : 0;
          return { left: 0, top: top, width: vw, height: Math.max(220, vh - top - bh) };
        },
        onChange: function (_p, idx) {
          if (editing && sel && sel.t === 'project') {
            sel = { t: 'project', i: idx };
            render();
            renderInspector();
          }
        }
      });
    }
    return ptInst;
  }

  function openProject(i, cardEl) {
    var items = ensureProjects().items;
    if (!items[i]) return;

    var src = cardEl || document.querySelector('.project[data-pi="' + i + '"]');
    var style = projectsStyle();
    var it = items[i];
    var view = document.getElementById('view-work');

    if (style !== 'inline') {
      var api = ptApi();
      if (api) {
        closeDetail();
        openIdx = -1;
        api.setProjects(ptProjects());
        api.open(i, src);
        return;
      }
    }

    if (openIdx === i) return;
    closeDetail();
    openIdx = i;
    if (src && !editing) src.classList.add('picked');

    if (style === 'inline') {
      var d = detailEl(it, i);
      var slot = (src && src.closest && src.closest('.blk')) || src;
      if (slot && slot.parentNode) slot.parentNode.insertBefore(d, slot.nextSibling);
      else if (view) view.appendChild(d);
      if (d.scrollIntoView) d.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (view) view.classList.remove('has-open');
      syncProjPrevBtn();
      return;
    }

    if (!view) return;
    var sheet = detailSheet(it, i);
    view.appendChild(sheet);
    view.classList.add('has-open');
    syncProjPrevBtn();
  }

  function closeProject() {
    var api = ptApi();
    if (api && api.isOpen()) { api.close(); openIdx = -1; return; }
    var sheet = document.querySelector('.pdetail-sheet');
    var card = sheet ? sheet.querySelector('.pdetail') : null;
    var src = openIdx >= 0 ? document.querySelector('.project[data-pi="' + openIdx + '"]') : null;

    /* the inline look has no zoom, so it simply folds away */
    if (!sheet || !card || !src || !card.style) {
      closeDetail();
      openIdx = -1;
      return;
    }

    var from = card.getBoundingClientRect();
    var to = src.getBoundingClientRect();
    if (!from.width || !to.width) {
      closeDetail();
      openIdx = -1;
      return;
    }

    /* the same move as opening, played backwards, in the same time */
    var sx = to.width / from.width;
    var sy = to.height / from.height;
    var scale = Math.max(0.05, Math.min(sx, sy));
    var dx = (to.left + to.width / 2) - (from.left + from.width / 2);
    var dy = (to.top + to.height / 2) - (from.top + from.height / 2);

    sheet.classList.add('closing');
    card.style.transformOrigin = 'center center';
    card.style.willChange = 'transform';
    /* The card stays hidden until the last frame. The sheet is opaque and ends
       exactly on the card's rectangle, so swapping them cannot be seen: no
       empty slot in the grid, and no second card showing through the sheet. */
    card.style.transition = 'transform .5s cubic-bezier(.22, .61, .36, 1)';
    card.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(' + Math.max(0.05, sx) + ',' + Math.max(0.05, sy) + ')';

    var done = false;
    function finish() {
      if (done) return;
      done = true;
      closeDetail();
      openIdx = -1;
    }
    card.addEventListener('transitionend', function (e) {
      if (e.propertyName === 'transform') finish();
    });
    setTimeout(finish, 540);
  }

  function mediaEl(m) {
    if (!m || !m.src) return null;
    var fig = h('figure', { class: 'pmedia' });
    if (embedSrc(m.src)) {
      fig.appendChild(vidBox(m.src));
    } else if (badVideoLink(m.src)) {
      fig.appendChild(h('p', { class: 'vid-bad', text: 'This video link is not supported' }));
    } else if (/\.(mp4|webm|ogv|mov)(\?|#|$)/i.test(m.src)) {
      fig.appendChild(videoEl(m.src, null));
    } else {
      fig.appendChild(imgEl(m.src));
    }
    if (m.caption) fig.appendChild(h('figcaption', { text: m.caption }));
    return fig;
  }

  function detailBody(it, i) {
    var d = h('article', { class: 'pdetail' });
    var pc = it.colors || {};
    var bgContrast = hv(pc.bg) ? onColor(pc.bg) : '';
    if (hv(pc.bg)) d.style.setProperty('--p-bg', pc.bg);
    if (hv(pc.border)) d.style.setProperty('--p-border', pc.border);
    else if (bgContrast === '#111111') d.style.setProperty('--p-border', '#111111');
    if (hv(pc.shadow)) d.style.setProperty('--p-shadow', pc.shadow);
    if (hv(pc.titleFg)) d.style.setProperty('--p-title-fg', pc.titleFg);
    else if (bgContrast === '#111111') d.style.setProperty('--p-title-fg', '#111111');
    if (hv(pc.descFg)) d.style.setProperty('--p-desc-fg', pc.descFg);
    else if (bgContrast === '#111111') d.style.setProperty('--p-desc-fg', '#4a4a4a');
    if (hv(pc.metaFg)) d.style.setProperty('--p-meta-fg', pc.metaFg);
    else if (bgContrast === '#111111') d.style.setProperty('--p-meta-fg', '#555555');
    if (hv(pc.closeBg)) d.style.setProperty('--p-close-bg', pc.closeBg);
    if (hv(pc.closeFg)) d.style.setProperty('--p-close-fg', pc.closeFg);
    else if (hv(pc.closeBg)) d.style.setProperty('--p-close-fg', onColor(pc.closeBg));
    if (hv(pc.closeBorder)) d.style.setProperty('--p-close-bd', pc.closeBorder);
    if (hv(pc.arrowBg)) d.style.setProperty('--p-arrow-bg', pc.arrowBg);
    if (hv(pc.arrowFg)) d.style.setProperty('--p-arrow-fg', pc.arrowFg);
    else if (hv(pc.arrowBg)) d.style.setProperty('--p-arrow-fg', onColor(pc.arrowBg));
    if (hv(pc.arrowBorder)) d.style.setProperty('--p-arrow-bd', pc.arrowBorder);
    var total = ensureProjects().items.length;
    var kicker = [it.meta, total > 1 ? (i + 1) + ' / ' + total : ''].filter(Boolean).join('  ·  ');

    d.appendChild(h('button', { class: 'pdetail-close', type: 'button', 'aria-label': 'Close project', onclick: closeProject }, icon('close', 20)));

    var slider = mediaSlider(it);
    if (slider) d.appendChild(slider);

    /* The name sits under the picture, exactly where it sits on the card, so it
       does not jump from the bottom to the top while the card is growing. */
    d.appendChild(h('div', { class: 'pdetail-cap' },
      h('h2', { class: 'pdetail-title', text: it.title || 'Project' }),
      kicker ? h('p', { class: 'pdetail-kicker', text: kicker }) : null));

    if (it.description) d.appendChild(h('p', { class: 'pdetail-desc', text: it.description }));

    if (it.url) {
      d.appendChild(h('a', {
        class: 'btn main pdetail-link', href: safeUrl(it.url), target: '_blank', rel: 'noopener noreferrer', text: 'Visit'
      }));
    }

    return d;
  }

  function detailEl(it, i) {
    var box = h('div', { class: 'project-detail inline' });
    box.appendChild(detailBody(it, i));
    return box;
  }

  function detailSheet(it, i) {
    var sheet = h('div', { class: 'pdetail-sheet' });
    sheet.appendChild(detailBody(it, i));
    return sheet;
  }

  /* One piece of media at a time, with the same arrows and dots as the cards
     on the network screen. Nothing to scroll through. */
  function mediaSlider(it) {
    var list = ensureMedia(it);
    if (!list.length && it.image) list = [{ src: it.image }];
    if (!list.length) return null;

    var wrapEl = h('div', { class: 'pslider' });
    var slides = [];
    list.forEach(function (m) {
      var e = mediaEl(m);
      if (!e) return;
      e.classList.add('pslide');
      wrapEl.appendChild(e);
      slides.push(e);
    });
    if (!slides.length) return null;

    var n = slides.length;
    var idx = 0;
    var dots = [];
    var count = h('span', { class: 'count' });

    function show(k) {
      idx = k;
      slides.forEach(function (el, j) { el.hidden = j !== k; });
      dots.forEach(function (db, j) { db.classList.toggle('on', j === k); });
      count.textContent = (k + 1) + ' / ' + n;
    }

    if (n > 1) {
      var mid = h('div', { class: 'pslidemid' });
      if (n <= 8) {
        for (var k = 0; k < n; k++) {
          (function (j) {
            var db = h('button', { class: 'dot', type: 'button', 'aria-label': 'Media ' + (j + 1), onclick: function () { show(j); } });
            dots.push(db);
            mid.appendChild(db);
          })(k);
        }
      } else {
        mid.appendChild(count);
      }
      wrapEl.appendChild(h('div', { class: 'pslider-bar' },
        h('button', { class: 'arrow', type: 'button', 'aria-label': 'Previous media', onclick: function () { show((idx - 1 + n) % n); } }, icon('left', 24)),
        mid,
        h('button', { class: 'arrow', type: 'button', 'aria-label': 'Next media', onclick: function () { show((idx + 1) % n); } }, icon('right', 24))));
    }
    show(0);
    return wrapEl;
  }

  /* ---------- gallery editing ---------- */
  function mediaRow(list, m, k) {
    var row = h('div', { class: 'mrow' });
    var th = h('span', { class: 'mthumb' });
    if (/\.(mp4|webm|ogv|mov)(\?|#|$)/i.test(m.src) || embedSrc(m.src)) {
      th.appendChild(h('span', { text: 'VID' }));
    } else {
      var im = h('img', { src: imgSrc(m.src), alt: '' });
      im.addEventListener('error', function () { im.remove(); });
      th.appendChild(im);
    }
    row.appendChild(th);
    row.appendChild(h('span', { class: 'mname', text: short((m.src || '').split('/').pop() || m.src, 26) }));
    row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Move up', onclick: function () {
      if (k > 0) { var t = list[k - 1]; list[k - 1] = list[k]; list[k] = t; chg(); renderInspector(); }
    } }, icon('up', 16)));
    row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Move down', onclick: function () {
      if (k < list.length - 1) { var t = list[k + 1]; list[k + 1] = list[k]; list[k] = t; chg(); renderInspector(); }
    } }, icon('down', 16)));
    row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Remove', onclick: function () {
      list.splice(k, 1); chg(); renderInspector();
    } }, icon('trash', 16)));
    return row;
  }

  function addLinkRow(body, onAdd) {
    var inp = h('input', { type: 'text', placeholder: 'Paste a YouTube, Vimeo or image link', autocomplete: 'off', spellcheck: 'false' });
    body.appendChild(h('div', { class: 'mlink' }, inp,
      h('button', { class: 'sbtn', type: 'button', text: 'Add link', onclick: function () {
        var v = (inp.value || '').trim();
        if (!v) return;
        inp.value = '';
        onAdd(v);
      } })));
  }

  /* Upload ceiling for videos and GIFs. GitHub's contents API refuses files
     over 100 MB and base64 adds ~33%, so 50 MB is the safe practical limit.
     Raise VIDEO_MAX_MB if you accept slower saves. */
  var VIDEO_MAX_MB = 50;
  var VIDEO_MAX = VIDEO_MAX_MB * 1024 * 1024;

  /* GIFs and videos are uploaded untouched, so animation survives. */
  function pickMedia(kind, done) {
    if (pickInput && pickInput.parentNode) pickInput.remove();
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = kind === 'video'
      ? 'video/mp4,video/webm,video/quicktime,video/*'
      : 'image/*,.gif';
    inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      setTimeout(function () { if (inp.parentNode) inp.remove(); }, 0);
      if (!f) return;
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      if (kind === 'video' || ext === 'gif') {
        if (f.size > VIDEO_MAX) {
          toast('That file is ' + Math.round(f.size / 1048576) + ' MB. The limit is ' + VIDEO_MAX_MB + ' MB — paste a YouTube or Vimeo link for anything bigger.');
          return;
        }
        var fr = new FileReader();
        fr.onerror = function () { toast('I could not open that file.'); };
        fr.onload = function () {
          var path = (kind === 'video' ? 'videos/' : 'images/') + Date.now().toString(36) + '.' + (ext || 'bin');
          pending[path] = { b64: String(fr.result).split(',')[1], url: fr.result };
          toast('Added. Tap Save to publish it.');
          done(path);
        };
        fr.readAsDataURL(f);
        return;
      }
      readPicture(f, 'card', done);
    });
    pickInput = inp;
    document.body.appendChild(inp);
    inp.click();
  }

  function txtEl(tag, cls, value, ph, showPh) {
    var el = h(tag, cls ? { class: cls } : null);
    if (value) el.textContent = value;
    else if (editing && showPh !== false) { el.textContent = ph; el.classList.add('ph'); }
    else el.hidden = true;
    return el;
  }

  function render() {
    applyLayout();
    document.title = S.name || 'Testlabs';
    syncMeta();
    root.classList.toggle('editing', editing);
    app.textContent = '';
    panelEl = null;
    var sh = S.show;
    var col = h('main', { class: 'col' });

    if (sh.banner) {
      var banner = h('div', { class: 'banner' + (S.banner ? ' has' : '') });
      if (S.banner) banner.appendChild(imgEl(S.banner));
      else if (editing) banner.appendChild(h('span', { class: 'empty ph', text: 'No banner picture yet' }));
      col.appendChild(wrap('banner', 0, 'Banner', banner));
    }
    if (sh.logo) {
      var logo = h('div', { class: 'logo' + (sh.banner ? ' over' : '') }, h('span', { text: initials(S.name) }));
      if (S.logo) logo.appendChild(imgEl(S.logo));
      col.appendChild(wrap('logo', 0, 'Logo', logo, true));
    }
    if (sh.name || sh.bio) {
      var id = h('div', { class: 'id' });
      if (sh.name) id.appendChild(wrap('name', 0, 'Name', txtEl('h1', '', S.name, 'Your name'), true));
      if (sh.bio) id.appendChild(wrap('bio', 0, 'Bio', txtEl('p', 'bio', S.bio, 'Short line about you'), true));
      col.appendChild(id);
    }

    var links = h('div', { class: 'links' });
    S.buttons.forEach(function (b, i) {
      var be = buttonEl(b, i);
      if (!editing && b.cursorOn) {
        var cst = b.cursorStyle || (/professional/i.test(b.label || '') ? 'solid' : 'invert');
        be.setAttribute('data-cursor', cst);
        be.setAttribute('data-cursor-label', b.cursorText || (S.landing && S.landing.cursorLabel) || 'HIRE');
      }
      links.appendChild(be);
    });
    if (editing) {
      links.appendChild(h('button', {
        class: 'addb', type: 'button', text: '+ Add button',
        onclick: function () {
          S.buttons.push({ id: uid(), type: 'link', label: 'New button', url: 'https://', style: 'normal', bg: '', fg: '' });
          changed();
          select('btn', S.buttons.length - 1);
        }
      }));
    }
    col.appendChild(links);

    var hasWork = S.buttons.some(function (b) { return b.type === 'work'; });
    if (hasWork || editing) {
      panelEl = buildWork(hasWork);
      panelEl.hidden = !editing;
      col.appendChild(panelEl);
    }

    var foot = h('footer');
    var fp = txtEl('p', '', S.footer, 'Footer text');
    if (!editing) {
      fp.hidden = false;
      fp.addEventListener('click', function () {
        tapCount++;
        clearTimeout(tapT);
        tapT = setTimeout(function () { tapCount = 0; }, 2000);
        if (tapCount >= 5) { tapCount = 0; enterEdit(); }
      });
      if (!S.footer) fp.textContent = ' ';
      foot.appendChild(fp);
    } else {
      foot.appendChild(wrap('footer', 0, 'Footer', fp, true));
    }
    col.appendChild(foot);

    app.appendChild(col);
    renderChoose();
    renderWork();
    if (ptInst && ptInst.isOpen()) {
      ptInst.setProjects(ptProjects());
      ptInst.syncLive();
    }
  }

  /* Scroll the newly opened panel into view and keep it there while the page
     settles. Nothing is hard-coded: the target is re-measured against the box
     that is actually on screen, and Lenis is re-measured before every move. */
  function revealPanel(panelEl) {
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var view = panelEl.closest('.view') || document.getElementById('view-network');
    var glide = view && view.__lenis;

    function measure() {
      var vTop = view.getBoundingClientRect().top;
      var want = panelEl.getBoundingClientRect().top - vTop + view.scrollTop - 8;
      var max = Math.max(0, view.scrollHeight - view.clientHeight);
      return Math.max(0, Math.min(max, Math.round(want)));
    }
    function ease(t) { return 1 - Math.pow(1 - t, 3); }

    if (!glide) {
      panelEl.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
      return;
    }

    try { glide.resize(); } catch (e) {}

    requestAnimationFrame(function () {
      glide.scrollTo(measure(), {
        duration: calm ? 0 : 0.9,
        easing: ease,
        force: true
      });

      /* pictures above and inside the panel land at different times, so the
         page keeps changing height: follow the panel until it stops moving.
         Any wheel, key or touch means the visitor took over — stop following. */
      var done = false, ticks = 0;
      function stop() { done = true; clearInterval(timer); }
      function interrupt() { stop(); }
      ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (ev) {
        window.addEventListener(ev, interrupt, { once: true, passive: true });
      });

      var timer = setInterval(function () {
        if (done || panelEl.hidden) { clearInterval(timer); return; }
        if (++ticks > 16) { clearInterval(timer); return; }
        try { glide.resize(); } catch (e) {}
        var now = measure();
        if (Math.abs(view.scrollTop - now) > 6) {
          glide.scrollTo(now, { duration: calm ? 0 : 0.25, easing: ease, force: true });
        }
      }, 120);
    });
  }

  function buttonEl(b, i) {
    var cls = 'btn' + (b.style === 'main' ? ' main' : '');
    var el;
    if (editing) {
      el = h('div', { class: cls, text: b.label || 'Untitled button' });
      paintBtn(el, b.bg, b.fg);
      return wrap('btn', i, 'Button: ' + short(b.label, 16), el);
    }
    if (b.type === 'work') {
      el = h('button', { class: cls, type: 'button', 'aria-expanded': 'false', text: b.label || 'Work with me' });
      paintBtn(el, b.bg, b.fg);
      el.addEventListener('click', function () {
        if (!panelEl) return;
        var open = panelEl.hidden;
        panelEl.hidden = !open;
        el.setAttribute('aria-expanded', open ? 'true' : 'false');
        el.textContent = open ? 'Close' : (b.label || 'Work with me');
        if (open) revealPanel(panelEl);
      });
      return el;
    }
    var url = safeUrl(b.url);
    el = h('a', { class: cls, href: url, text: b.label || 'Link' });
    paintBtn(el, b.bg, b.fg);
    if (/^https?:/i.test(url)) { el.target = '_blank'; el.rel = 'noopener noreferrer'; }
    return el;
  }

  function buildWork(hasWork) {
    var W = S.work;
    var sec = h('section', { class: 'work', id: 'work' });
    if (editing && !hasWork) {
      sec.appendChild(h('p', { class: 'work-note', text: 'Visitors can’t see this section yet. Add a button and set it to open the Work with me section.' }));
    }
    var head = h('div', { class: 'work-head' },
      txtEl('h2', '', W.title, 'Section title'),
      txtEl('p', 'sub', W.sub, 'Short intro'));
    sec.appendChild(wrap('work', 0, 'Work with me section', head));

    var n = W.items.length;
    if (slideIdx >= n) slideIdx = Math.max(0, n - 1);
    var memes = h('div', { class: 'memes' });
    var slides = W.items.map(function (it, i) { var el = cardEl(it, i); memes.appendChild(el); return el; });
    var slider = h('div', { class: 'slider', role: 'group', 'aria-roledescription': 'carousel', 'aria-label': 'Work with me pictures', tabindex: n > 1 ? '0' : null });
    slider.appendChild(memes);
    var dots = [], count = h('span', { class: 'count' });
    function show(k, anim) {
      slideIdx = k;
      slides.forEach(function (el, j) {
        el.hidden = j !== k;
        if (j === k && anim) { el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); }
      });
      dots.forEach(function (d, j) { d.classList.toggle('on', j === k); d.setAttribute('aria-current', j === k ? 'true' : 'false'); });
      count.textContent = (k + 1) + ' / ' + n;
    }
    function go(k) {
      k = (k + n) % n;
      show(k, true);
      if (editing && sel && sel.t === 'card') select('card', k);
    }
    if (n > 1) {
      var mid = h('div', { class: 'slidemid' });
      if (n <= 8) {
        for (var d = 0; d < n; d++) {
          (function (k) {
            var b = h('button', { class: 'dot', type: 'button', 'aria-label': 'Go to card ' + (k + 1), onclick: function () { go(k); } });
            dots.push(b); mid.appendChild(b);
          })(d);
        }
      } else mid.appendChild(count);
      var prev = h('button', { class: 'arrow', type: 'button', 'aria-label': 'Previous card', onclick: function () { go(slideIdx - 1); } }, icon('left', 24));
      var next = h('button', { class: 'arrow', type: 'button', 'aria-label': 'Next card', onclick: function () { go(slideIdx + 1); } }, icon('right', 24));
      slider.appendChild(h('div', { class: 'slidebar' }, prev, mid, next));
      var x0 = null, y0 = 0;
      slider.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
      slider.addEventListener('touchend', function (e) {
        if (x0 === null) return;
        var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
        x0 = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(slideIdx + (dx < 0 ? 1 : -1));
      }, { passive: true });
      slider.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(slideIdx - 1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); go(slideIdx + 1); }
      });
    }
    show(slideIdx, false);
    sec.appendChild(slider);
    if (editing) {
      sec.appendChild(h('button', {
        class: 'addb add-card', type: 'button', text: '+ Add card',
        onclick: function () {
          W.items.push({ id: uid(), image: '', above: '', below: '', score: '' });
          changed();
          select('card', W.items.length - 1);
        }
      }));
    }

    var cta;
    if (editing) {
      var fake = h('div', { class: 'btn main', text: W.cta.label || 'Button' });
      paintBtn(fake, W.cta.bg, W.cta.fg);
      cta = wrap('cta', 0, 'Button: ' + short(W.cta.label, 16), fake);
    } else {
      var url = safeUrl(W.cta.url);
      cta = h('a', { class: 'btn main', href: url, text: W.cta.label || 'Get in touch' });
      paintBtn(cta, W.cta.bg, W.cta.fg);
      if (/^https?:/i.test(url)) { cta.target = '_blank'; cta.rel = 'noopener noreferrer'; }
    }
    sec.appendChild(cta);
    return sec;
  }

  function cardEl(it, i) {
    var card = h('div', { class: 'meme' });
    card.appendChild(txtEl('div', 'above', it.above, 'Comment above the picture', true));
    var pic = h('div', { class: 'pic' + (it.image ? ' has' : '') });
    if (it.image) pic.appendChild(imgEl(it.image));
    else if (editing) pic.appendChild(h('span', { class: 'empty', text: 'No picture yet' }));
    card.appendChild(pic);
    var cap = h('div', { class: 'cap' });
    cap.appendChild(txtEl('span', 'below', it.below, 'Comment below', true));
    cap.appendChild(txtEl('span', 'score', it.score, 'Rating', true));
    if (!editing && !it.below && !it.score) cap.hidden = true;
    card.appendChild(cap);
    return wrap('card', i, 'Card ' + (i + 1), card);
  }

  /* ---------- editor: field builders ---------- */
  function sb(label, fn, cls, ico) { return h('button', { class: 'sbtn' + (cls ? ' ' + cls : ''), type: 'button', onclick: fn }, ico ? icon(ico, 18) : null, label); }
  function section(body, title) { body.appendChild(h('div', { class: 'sec', text: title })); }
  function fText(label, val, on, o) {
    o = o || {};
    var i = h('input', {
      type: 'text', placeholder: o.ph || '', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
      autocapitalize: o.url ? 'none' : null, inputmode: o.url ? 'url' : null
    });
    i.value = val || '';
    i.addEventListener('input', function () { on(i.value); });
    return h('label', { class: 'f' }, h('span', { text: label }), i);
  }
  function fArea(label, val, on, rows) {
    var t = h('textarea', { rows: rows || 2, spellcheck: 'false' });
    t.value = val || '';
    t.addEventListener('input', function () { on(t.value); });
    return h('label', { class: 'f' }, h('span', { text: label }), t);
  }
  function fSeg(label, opts, val, on) {
    var box = h('div', { class: 'f' }, h('span', { text: label }));
    var seg = h('div', { class: 'seg', role: 'group', 'aria-label': label });
    opts.forEach(function (o) {
      var b = h('button', { type: 'button', text: o[1], 'aria-pressed': o[0] === val ? 'true' : 'false' });
      if (o[0] === val) b.classList.add('on');
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(seg.children, function (c) { c.classList.remove('on'); c.setAttribute('aria-pressed', 'false'); });
        b.classList.add('on'); b.setAttribute('aria-pressed', 'true');
        on(o[0]);
      });
      seg.appendChild(b);
    });
    box.appendChild(seg);
    return box;
  }
  function fSwitch(label, val, on) {
    var c = h('input', { type: 'checkbox' });
    c.checked = !!val;
    c.addEventListener('change', function () { on(c.checked); });
    return h('label', { class: 'chk' }, h('span', { text: label }), c);
  }
  function fRange(label, min, max, step, get, set, unit) {
    var val = h('span');
    var r = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), 'aria-label': label });
    function show() { val.textContent = r.value + (unit || ''); }
    r.value = String(get());
    show();
    r.addEventListener('input', function () { set(Number(r.value)); show(); chg(); });
    return h('div', { class: 'rng' }, h('div', { class: 'chead' }, h('span', { text: label }), val), r);
  }
  function fFont(label, get, set) {
    var box = h('div', { class: 'f' }, h('span', { text: label }));
    var list = h('div', { class: 'fontlist', role: 'group', 'aria-label': label });
    FONT_ORDER.forEach(function (k) {
      if (k === 'custom' && !S.fontFile) return;
      var f = FONTS[k];
      var on = get() === k;
      var b = h('button', { class: 'fontbtn' + (on ? ' on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false' },
        h('b', { text: short(S.name || 'Your Name', 16) }), h('small', { text: f.name }));
      b.firstChild.style.fontFamily = f.css;
      b.addEventListener('click', function () {
        set(k);
        Array.prototype.forEach.call(list.children, function (c) { c.classList.remove('on'); c.setAttribute('aria-pressed', 'false'); });
        b.classList.add('on'); b.setAttribute('aria-pressed', 'true');
        chg();
      });
      list.appendChild(b);
    });
    box.appendChild(list);
    return box;
  }
  function fColor(label, get, set) {
    var chip = h('span', { class: 'cchip' });
    var valTxt = h('span');
    var picker = h('input', { type: 'color', 'aria-label': label + ' custom color' });
    var hex = h('input', { type: 'text', maxlength: '7', placeholder: '#000000', autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false', 'aria-label': label + ' hex code' });
    function show(skipHex) {
      var c = get();
      var ok = hv(c);
      chip.style.background = ok ? c : '';
      chip.classList.toggle('none', !ok);
      valTxt.textContent = ok ? c.toUpperCase() : 'Default';
      if (ok) picker.value = c;
      if (!skipHex) hex.value = ok ? c : '';
    }
    function put(c) { set(c); show(false); chg(); }
    var sw = h('div', { class: 'swatches' });
    GRAYS.forEach(function (g) {
      var b = h('button', { class: 'swc', type: 'button', 'aria-label': g });
      b.style.background = g;
      b.addEventListener('click', function () { put(g); });
      sw.appendChild(b);
    });
    picker.addEventListener('input', function () { put(picker.value); });
    function applyHex() {
      var raw = hex.value.trim();
      if (!raw) { put(''); return; }
      var c = normHex(raw);
      if (c) { set(c); show(true); chg(); }
      /* leave the field alone while typing; it is normalised on blur/enter */
    }
    hex.addEventListener('input', applyHex);
    hex.addEventListener('change', function () {
      var c = normHex(hex.value);
      if (c) { set(c); hex.value = c; show(true); chg(); }
      else if (!hex.value.trim()) { put(''); }
      else { hex.value = hv(get()) ? get() : ''; toast('Use a hex colour like #1a1a1a.'); }
    });
    var reset = sb('Default', function () { put(''); });
    show(false);
    return h('div', { class: 'colorf' },
      h('div', { class: 'chead' }, h('span', { text: label }), h('span', { class: 'cright' }, valTxt, chip)),
      sw,
      h('div', { class: 'crow' }, hex, picker, reset));
  }
  function fPicture(kind, get, set, hint) {
    var box = h('div', { class: 'pic-field' });
    var thumb = h('div', { class: 'thumb' });
    var choose, rm;
    function paint() {
      var p = get();
      thumb.textContent = '';
      if (p) thumb.appendChild(imgEl(p)); else thumb.appendChild(h('span', { text: 'No picture yet' }));
      rm.hidden = !p;
      choose.lastChild.textContent = p ? 'Replace picture' : 'Choose picture';
    }
    choose = sb('Choose picture', function () { pickImage(kind, function (p) { set(p); paint(); chg(); }); }, 'primary');
    rm = sb('Remove', function () { set(''); paint(); chg(); });
    box.appendChild(thumb);
    box.appendChild(h('div', { class: 'row' }, choose, rm));
    if (hint) box.appendChild(h('p', { class: 'note', text: hint }));
    paint();
    return box;
  }
  function arrange(body, arr, i, noun) {
    section(body, 'Arrange');
    var up = sb('Up', function () { swap(arr, i, -1); }, '', 'up');
    var dn = sb('Down', function () { swap(arr, i, 1); }, '', 'down');
    var cp = sb('Duplicate', function () { dup(arr, i); }, '', 'copy');
    up.disabled = i <= 0;
    dn.disabled = i >= arr.length - 1;
    body.appendChild(h('div', { class: 'row' }, up, dn, cp));
    body.appendChild(sb('Delete ' + noun, function () { del(arr, i); }, '', 'trash'));
  }

  /* ---------- editor: panel ---------- */
  var KIND = { landBtn: 'Button', banner: 'Banner', logo: 'Logo', name: 'Name', bio: 'Bio', btn: 'Button', work: 'Work with me section', card: 'Card', cta: 'Button', footer: 'Footer', screenChoose: 'Main screen', screenWork: 'Work screen', project: 'Project', overall: 'Everything shared', workBtn: 'Button' };

  function panelTabs(t, i) {
    if (t === 'overall') return [{ n: 'Look', f: tabLook }, { n: 'Type', f: tabPageFonts }, { n: 'Motion', f: tabScreens }, { n: 'Publish', f: tabPagePublish }];
    if (t === 'page') return [{ n: 'Layout', f: tabPageLayout }];
    if (t === 'banner') return [{ n: 'Banner', f: function (body) {
      section(body, 'Picture');
      body.appendChild(fPicture('banner', function () { return S.banner; }, function (p) { S.banner = p; },
        'Best at 2576 × 1351, your banner design size. Pictures are never cropped.'));
      section(body, 'Size');
      body.appendChild(fRange('Banner size', 50, 160, 5, function () { return S.layout.bannerSize; }, function (v) { S.layout.bannerSize = v; }, '%'));
      body.appendChild(sb('Same size as the page', function () { S.layout.bannerSize = 100; chg(); renderInspector(); }));
      section(body, 'Show');
      body.appendChild(sb('Hide the banner', function () { S.show.banner = false; changed(); select(null); }));
    } }];
    if (t === 'logo') return [{ n: 'Logo', f: function (body) {
      section(body, 'Picture');
      body.appendChild(fPicture('logo', function () { return S.logo; }, function (p) { S.logo = p; },
        'Shown whole, never cropped. Without a picture it shows your initials.'));
      section(body, 'Size');
      body.appendChild(fRange('Logo size', 48, 240, 4, function () { return S.layout.logoSize; }, function (v) { S.layout.logoSize = v; }, ' px'));
      section(body, 'Show');
      body.appendChild(sb('Hide the logo', function () { S.show.logo = false; changed(); select(null); }));
    } }];
    if (t === 'name') return [{ n: 'Name', f: function (body) {
      section(body, 'Content');
      body.appendChild(fText('Name', S.name, function (v) { S.name = v; chg(); }, { ph: 'Your name' }));
      section(body, 'Show');
      body.appendChild(sb('Hide the name', function () { S.show.name = false; changed(); select(null); }));
    } }];
    if (t === 'bio') return [{ n: 'Bio', f: function (body) {
      section(body, 'Content');
      body.appendChild(fArea('Short line about you', S.bio, function (v) { S.bio = v; chg(); }, 2));
      section(body, 'Show');
      body.appendChild(sb('Hide the bio', function () { S.show.bio = false; changed(); select(null); }));
    } }];
    if (t === 'footer') return [{ n: 'Footer', f: function (body) {
      section(body, 'Content');
      body.appendChild(fText('Footer text', S.footer, function (v) { S.footer = v; chg(); }));
    } }];
    if (t === 'work') return [{ n: 'Section', f: function (body) {
      var W = S.work;
      section(body, 'Content');
      body.appendChild(fText('Section title', W.title, function (v) { W.title = v; chg(); }));
      body.appendChild(fArea('Short intro', W.sub, function (v) { W.sub = v; chg(); }, 3));
      section(body, 'Slider');
      body.appendChild(fRange('Slider size', 50, 160, 5, function () { return S.layout.workSize; }, function (v) { S.layout.workSize = v; }, '%'));
      body.appendChild(sb('Same size as the page', function () { S.layout.workSize = 100; chg(); renderInspector(); }));
      body.appendChild(h('p', { class: 'note', text: '100% is the same width as your banner. Pictures are never cropped, so each card follows the shape of its own picture. Visitors go through the cards with the arrows, the dots or a swipe. Tap a card on the page to change its picture and comments.' }));
    } }];
    if (t === 'btn') {
      var b = S.buttons[i];
      if (!b) return [];
      return [
        { n: 'Content', f: function (body) { tabButton(body, b, i); } },
        { n: 'Colors', f: function (body) { tabItemColors(body, b, 'button'); } }
      ];
    }
    if (t === 'cta') {
      var c = S.work.cta;
      return [
        { n: 'Content', f: function (body) {
          section(body, 'Content');
          body.appendChild(fText('Name on the button', c.label, function (v) { c.label = v; chg(); }));
          body.appendChild(fText('Link (website, email or phone)', c.url, function (v) { c.url = v; chg(); }, { url: true, ph: 'mailto:you@example.com' }));
        } },
        { n: 'Colors', f: function (body) { tabItemColors(body, c, 'button'); } }
      ];
    }
    if (t === 'card') {
      var it = S.work.items[i];
      if (!it) return [];
      return [
        { n: 'Picture', f: function (body) {
          section(body, 'Picture');
          body.appendChild(fPicture('card', function () { return it.image; }, function (p) { it.image = p; },
            'Best at 2576 × 1351. Each card follows the shape of its own picture, so nothing is cropped.'));
        } },
        { n: 'Text', f: function (body) {
          section(body, 'Comments');
          body.appendChild(fArea('Comment above the picture', it.above, function (v) { it.above = v; chg(); }, 2));
          body.appendChild(fArea('Comment below the picture', it.below, function (v) { it.below = v; chg(); }, 2));
          body.appendChild(fText('Rating (optional)', it.score, function (v) { it.score = v; chg(); }, { ph: '10/10' }));
          arrange(body, S.work.items, i, 'card');
        } }
      ];
    }
    if (t === 'screenChoose') {
      var C = S.choose;
      return [
        { n: 'Content', f: function (body) {
          section(body, 'Main screen');
          body.appendChild(fText('Brand line', C.brand, function (v) { C.brand = v; chg(); }, { ph: 'Testlabs' }));
          body.appendChild(fSeg('Layout', [['cards', 'Cards'], ['index', 'Index'], ['tiles', 'Tiles'], ['posters', 'Posters']], C.layout || 'cards', function (v) {
            C.layout = v; chg();
          }));
          section(body, 'Left side · WORK');
          body.appendChild(fText('Label', C.work.label, function (v) { C.work.label = v; chg(); }, { ph: 'Work' }));
          body.appendChild(fText('Note', C.work.note, function (v) { C.work.note = v; chg(); }));
          section(body, 'Right side · NETWORK');
          body.appendChild(fText('Label', C.network.label, function (v) { C.network.label = v; chg(); }, { ph: 'Network' }));
          body.appendChild(fText('Note', C.network.note, function (v) { C.network.note = v; chg(); }));
        } },
        { n: 'Landing', f: function (body) {
          var L = S.landing;
          section(body, 'Top bar');
          body.appendChild(fText('Brand', L.brand, function (v) { L.brand = v; chg(); }, { ph: 'Testlabs' }));
          body.appendChild(fText('Status line', L.status, function (v) { L.status = v; chg(); }, { ph: 'Open for work' }));
          body.appendChild(fSwitch('Show the clock', L.showClock !== false, function (v) { L.showClock = v; chg(); renderInspector(); }));
          section(body, 'Cards');
          [0, 1].forEach(function (k) {
            var c = L.cards[k];
            body.appendChild(h('p', { class: 'note', text: k === 0 ? 'Left card (opens Work)' : 'Right card (opens Network)' }));
            body.appendChild(fText('Title', c.title, function (v) { c.title = v; chg(); }, { ph: k === 0 ? 'Work' : 'Network' }));
            body.appendChild(fText('Caption', c.caption, function (v) { c.caption = v; chg(); }));
            body.appendChild(fText('Number', c.index, function (v) { c.index = v; chg(); }, { ph: k === 0 ? '01' : '02' }));
            body.appendChild(fPicture('landing', function () { return c.image; }, function (p) { c.image = p; }, 'The metal shape for this card. PNG transparency is kept.'));
            body.appendChild(fSwitch('Custom cursor on this card', c.cursorOn !== false, function (v) { c.cursorOn = v; chg(); renderInspector(); }));
            body.appendChild(fText('Cursor text for this card', c.cursorText, function (v) { c.cursorText = v; chg(); }, { ph: 'HIRE' }));
          });
          section(body, 'Effects');
          body.appendChild(fRange('Hover grow', 100, 250, 5, function () { return L.effects.hoverGrow * 100; }, function (v) { L.effects.hoverGrow = v / 100; }, '%'));
          body.appendChild(fRange('Other card shrink', 40, 100, 5, function () { return L.effects.hoverShrink * 100; }, function (v) { L.effects.hoverShrink = v / 100; }, '%'));
          body.appendChild(fRange('Shadow', 0, 40, 1, function () { return L.effects.shadowSize; }, function (v) { L.effects.shadowSize = v; }, ' px'));
          body.appendChild(fRange('Shadow on hover', 0, 60, 1, function () { return L.effects.shadowHover; }, function (v) { L.effects.shadowHover = v; }, ' px'));
          body.appendChild(fRange('Mouse parallax', 0, 40, 1, function () { return L.effects.parallax; }, function (v) { L.effects.parallax = v; }, ' px'));
          body.appendChild(fRange('Letter hop', 0, 30, 1, function () { return L.effects.textHop; }, function (v) { L.effects.textHop = v; }, ' px'));
          body.appendChild(fRange('Hop delay', 0, 150, 5, function () { return L.effects.hopStaggerMs; }, function (v) { L.effects.hopStaggerMs = v; }, ' ms'));
          body.appendChild(fRange('Intro length', 200, 2500, 50, function () { return L.effects.introMs; }, function (v) { L.effects.introMs = v; }, ' ms'));
          section(body, 'Extras');
          body.appendChild(fSwitch('Custom cursor', L.customCursor !== false, function (v) { L.customCursor = v; chg(); renderInspector(); }));
          body.appendChild(fText('Cursor text (whole site)', L.cursorLabel, function (v) { L.cursorLabel = v; chg(); }, { ph: 'HIRE' }));
          body.appendChild(fSwitch('The bottom button changes the cursor too', L.ctaCursor !== false, function (v) { L.ctaCursor = v; chg(); renderInspector(); }));
          body.appendChild(h('p', { class: 'note', text: 'Each button can turn the cursor on and give its own text, in that button\'s panel.' }));
          body.appendChild(fSwitch('Ticker on every screen', L.tickerEverywhere !== false, function (v) { L.tickerEverywhere = v; chg(); renderInspector(); }));
          body.appendChild(fRange('Ticker speed', 20, 140, 4, function () { return L.tickerSpeed; }, function (v) { L.tickerSpeed = v; }, ' px/s'));
          body.appendChild(fSeg('Ticker direction', [['ltr', 'Left to right'], ['rtl', 'Right to left']], L.tickerReverse ? 'rtl' : 'ltr', function (v) {
            L.tickerReverse = (v === 'rtl'); chg(); renderInspector();
          }));
          body.appendChild(fSwitch('Scrolling ticker', L.ticker !== false, function (v) { L.ticker = v; chg(); renderInspector(); }));
          body.appendChild(fArea('Scrolling text', L.tickerText, function (v) { L.tickerText = v; chg(); }, 3));
          body.appendChild(h('p', { class: 'note', text: 'Whatever you type scrolls at the bottom of every screen. The diamond separator is just text — change or remove it.' }));
          section(body, 'Colours');
          body.appendChild(fColor('Page', function () { return L.colors.bg; }, function (v) { L.colors.bg = v; }));
          body.appendChild(fColor('Card', function () { return L.colors.card; }, function (v) { L.colors.card = v; }));
          body.appendChild(fColor('Text', function () { return L.colors.ink; }, function (v) { L.colors.ink = v; }));
          body.appendChild(fColor('Shadow', function () { return L.colors.shadow; }, function (v) { L.colors.shadow = v; }));
        } },
        { n: 'Sides', f: function (body) {
          [['work', 'Left side · WORK'], ['network', 'Right side · NETWORK']].forEach(function (pair) {
            var half = C[pair[0]];
            section(body, pair[1]);
            body.appendChild(fPicture('choose', function () { return half.image; }, function (p) { half.image = p; },
              'The metal shape for this side. Drawn full size, and kept transparent.'));
            body.appendChild(fColor('Text', function () { return half.fg; }, function (v) { half.fg = v; }));
            body.appendChild(fRange('Label size', 50, 250, 5, function () { return half.scale; }, function (v) { half.scale = v; }, '%'));
          });
        } },
        { n: 'Hover', f: function (body) {
          section(body, 'Hover highlight');
          body.appendChild(h('p', { class: 'note', text: 'The wash that follows the mouse over a side.' }));
          body.appendChild(fColor('Highlight colour', function () { return C.hover; }, function (v) { C.hover = v; }));
          body.appendChild(fRange('Strength', 0, 40, 1, function () { return C.hoverStrength; }, function (v) { C.hoverStrength = v; }, '%'));
          section(body, 'Picture');
          body.appendChild(fRange('Dim the sides', 0, 80, 5, function () { return C.dim; }, function (v) { C.dim = v; }, '%'));
        } }
      ];
    }

    if (t === 'screenWork') {
      var WP = S.workPage;
      return [
        { n: 'Content', f: function (body) {
          section(body, 'Work screen');
          body.appendChild(fText('Small line above the title', WP.kicker, function (v) { WP.kicker = v; chg(); }, { ph: 'Testlabs Work' }));
          body.appendChild(fText('Title', WP.title, function (v) { WP.title = v; chg(); }, { ph: 'Selected work' }));
          body.appendChild(fArea('Intro', WP.intro, function (v) { WP.intro = v; chg(); }, 3));
          section(body, 'Buttons');
          body.appendChild(h('p', { class: 'note', text: 'Buttons are added on the work screen with “+ Add button”, then edited here. Each one has its own text, colour, position and cursor.' }));
        } },
        { n: 'Colours', f: function (body) {
          body.appendChild(h('p', { class: 'note', text: 'The page background comes from Overall when "one background" is ticked.' }));
          body.appendChild(fColor('Text', function () { return WP.fg; }, function (v) { WP.fg = v; }));
          body.appendChild(fColor('Card fill', function () { return WP.cardBg; }, function (v) { WP.cardBg = v; }));
          body.appendChild(fColor('Borders', function () { return WP.line; }, function (v) { WP.line = v; }));
          body.appendChild(fColor('Secondary text', function () { return WP.muted; }, function (v) { WP.muted = v; }));
        } },
        { n: 'Size', f: function (body) {
          body.appendChild(fRange('Screen scale', 60, 180, 5, function () { return WP.scale; }, function (v) { WP.scale = v; }, '%'));
          body.appendChild(h('p', { class: 'note', text: 'Zooms the whole work screen: everything grows together and the grid re-flows.' }));
          section(body, 'Title wobble on hover');
          var WH2 = WP.hop;
          body.appendChild(fRange('Text lift', 0, 30, 1, function () { return WH2.amount; }, function (v) { WH2.amount = v; }, ' px'));
          body.appendChild(fRange('Letter delay', 0, 120, 5, function () { return WH2.staggerMs; }, function (v) { WH2.staggerMs = v; }, ' ms'));
          body.appendChild(fRange('Lift length', 100, 1500, 25, function () { return WH2.durationMs; }, function (v) { WH2.durationMs = v; }, ' ms'));
          body.appendChild(fRange('Steps', 1, 8, 1, function () { return WH2.steps; }, function (v) { WH2.steps = v; }, ''));
          body.appendChild(h('p', { class: 'note', text: 'How the project titles hop, letter by letter, when you hover a card.' }));
          section(body, 'While a project is open');
          body.appendChild(fRange('Dim', 0, 90, 5, function () { return WP.dim; }, function (v) { WP.dim = v; }, '%'));
          body.appendChild(fRange('Blur', 0, 30, 1, function () { return WP.blur; }, function (v) { WP.blur = v; }, ' px'));
          body.appendChild(h('p', { class: 'note', text: 'Both work together: dim darkens the screen behind the project, blur softens it. Set either to 0 to turn it off.' }));
          section(body, 'Opening a project');
          body.appendChild(fSeg('Projects open as', [['sheet', 'Sheet'], ['inline', 'In place']], projectsStyle(), function (v) {
            ensureProjects().openStyle = v; chg();
          }));
        } }
      ];
    }

    if (t === 'landBtn') {
      var lb = (S.landing.buttons || [])[i];
      if (!lb) return [];
      return [{ n: 'Button', f: function (body) {
        section(body, 'Content');
        body.appendChild(fText('Text on the button', lb.label, function (v) { lb.label = v; chg(); }, { ph: 'Get in touch' }));
        body.appendChild(fText('Link (website, email or phone)', lb.url, function (v) { lb.url = v; chg(); }, { url: true, ph: 'https://…' }));
        section(body, 'Animation');
        body.appendChild(fSeg('Comes in from', [['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right']], lb.anim || 'up', function (v) {
          lb.anim = v; chg(); renderInspector();
        }));
        body.appendChild(h('p', { class: 'note', text: 'The button slides in from that side and nudges that way on hover.' }));
        section(body, 'Cursor');
        body.appendChild(fSwitch('Custom cursor on this button', !!lb.cursorOn, function (v) { lb.cursorOn = v; chg(); renderInspector(); }));
        body.appendChild(fText('Cursor text', lb.cursorText, function (v) { lb.cursorText = v; chg(); }, { ph: 'HIRE' }));
        body.appendChild(fSeg('Cursor style', [['invert', 'Invert'], ['solid', 'Solid white'], ['black', 'Solid black'], ['accent', 'Accent']], lb.cursorStyle || 'invert', function (v) {
          lb.cursorStyle = v; chg();
        }));
        tabItemColors(body, lb, 'button');
        arrange(body, S.landing.buttons, i, 'button');
      }}];
    }

    if (t === 'workBtn') {
      var wb = S.workPage.buttons[i];
      if (!wb) return [];
      return [{ n: 'Button', f: function (body) {
        section(body, 'Content');
        body.appendChild(fText('Text on the button', wb.label, function (v) { wb.label = v; chg(); }, { ph: 'Contact me' }));
        body.appendChild(fText('Link (website, email or phone)', wb.url, function (v) { wb.url = v; chg(); }, { url: true, ph: 'https://…' }));
        section(body, 'Cursor');
        body.appendChild(fSwitch('Custom cursor on this button', !!wb.cursorOn, function (v) { wb.cursorOn = v; chg(); renderInspector(); }));
        body.appendChild(fText('Cursor text', wb.cursorText, function (v) { wb.cursorText = v; chg(); }, { ph: 'HIRE' }));
        body.appendChild(fSeg('Cursor style', [['invert', 'Invert'], ['solid', 'Solid white'], ['black', 'Solid black'], ['accent', 'Accent']], wb.cursorStyle || 'invert', function (v) {
          wb.cursorStyle = v; chg();
        }));
        section(body, 'Style');
        body.appendChild(fSeg('Style', [['normal', 'Normal'], ['main', 'Main (filled)']], wb.style || 'normal', function (v) { wb.style = v; chg(); }));
        tabItemColors(body, wb, 'button');
        arrange(body, S.workPage.buttons, i, 'button');
      }}];
    }

    if (t === 'project') {
      var pr = ensureProjects().items[i];
      if (!pr) return [];
      return [
        { n: 'Media', f: function (body) {
          section(body, 'Video');
          body.appendChild(fText('Video link', pr.video, function (v) { pr.video = v; chg(); }, { url: true, ph: 'https://youtu.be/… or a .mp4' }));
          body.appendChild(sb('Choose video file', function () {
            pickVideo(function (p) { pr.video = p; chg(); renderInspector(); });
          }, 'primary'));
          body.appendChild(h('p', { class: 'note', text: 'A YouTube or Vimeo link is embedded and keeps the repository small. A video file is uploaded like a picture, up to ' + VIDEO_MAX_MB + ' MB.' }));
          if (badVideoLink(pr.video)) {
            body.appendChild(h('p', { class: 'note', style: 'color:#ff6b6b', text: 'This video link is not supported. Paste a Vimeo/YouTube page link, an embed code, or a direct .mp4 file.' }));
          }
          if (pr.video) body.appendChild(sb('Remove the video', function () { pr.video = ''; chg(); renderInspector(); }));
          section(body, 'Picture');
          body.appendChild(fPicture('project', function () { return pr.image; }, function (p) { pr.image = p; }, 'Shown when there is no video, and used as the poster before a video plays.'));

          section(body, 'Description');
          body.appendChild(fArea('Description', pr.description, function (v) { pr.description = v; chg(); }, 5));

          section(body, 'Gallery');
          body.appendChild(h('p', { class: 'note', text: 'Images, GIFs, videos and links, shown in this order when the project is open. GIFs are uploaded untouched so they keep moving.' }));
          var list = ensureMedia(pr);
          if (!list.length) body.appendChild(h('p', { class: 'note', text: 'Nothing in the gallery yet.' }));
          list.forEach(function (m, k) { body.appendChild(mediaRow(list, m, k)); });
          body.appendChild(h('div', { class: 'row' },
            sb('Add image or GIF', function () { pickMedia('image', function (p) { list.push({ src: p }); chg(); renderInspector(); }); }),
            sb('Add video', function () { pickMedia('video', function (p) { list.push({ src: p }); chg(); renderInspector(); }); })
          ));
          addLinkRow(body, function (url) { list.push({ src: url }); chg(); renderInspector(); });

          /* ---- video by embed link ---- */
          section(body, 'Video by embed link');
          var vin = h('input', {
            type: 'text',
            placeholder: 'Paste a Vimeo or YouTube link, or the whole embed code',
            autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false'
          });
          vin.className = 'inp';
          var vmsg = h('p', { class: 'note' });
          var vprev = h('div', { class: 'vid-prev' });
          var seq = 0;
          function checkLink() {
            var raw = vin.value.trim();
            var my = ++seq;
            vmsg.textContent = ''; vmsg.style.color = ''; vprev.textContent = '';
            if (!raw) return;
            embedUrl(raw).then(function (res) {
              if (my !== seq) return;
              if (!res) { vmsg.style.color = '#ff6b6b'; vmsg.textContent = 'This video link is not supported'; return; }
              vmsg.textContent = 'Video ready — press Add video to put it in the gallery';
              vprev.appendChild(h('iframe', {
                src: res,
                allow: 'autoplay; fullscreen; picture-in-picture',
                allowfullscreen: 'allowfullscreen'
              }));
            });
          }
          vin.addEventListener('input', checkLink);
          body.appendChild(h('div', { class: 'row' },
            sb('Add video (embed link)', function () {
              var raw = vin.value.trim();
              if (!raw) { vin.focus(); return; }
              embedUrl(raw).then(function (res) {
                if (!res) { vmsg.style.color = '#ff6b6b'; vmsg.textContent = 'This video link is not supported'; return; }
                list.push({ type: 'video', url: raw, embed: res, src: res });
                chg(); renderInspector();
              });
            }, 'primary')
          ));
          body.appendChild(vin);
          body.appendChild(vmsg);
          body.appendChild(vprev);
        } },
        { n: 'Text', f: function (body) {
          section(body, 'Text');
          body.appendChild(fText('Title', pr.title, function (v) { pr.title = v; chg(); }, { ph: 'Project name' }));
          body.appendChild(fText('Small line', pr.meta, function (v) { pr.meta = v; chg(); }, { ph: '2025 · 3D' }));
          body.appendChild(fText('Link (optional)', pr.url, function (v) { pr.url = v; chg(); }, { url: true, ph: 'https://…' }));
          arrange(body, ensureProjects().items, i, 'project');
          body.appendChild(h('p', { class: 'note', text: 'Tap the work screen title to change the card width and the screen colours.' }));
        } },
        { n: 'Colors', f: function (body) {
          var PC = projectColors(pr);
          function isThisOpen() {
            if (projectsStyle() === 'inline') return openIdx === i;
            return !!(ptInst && ptInst.isOpen() && ptInst.currentIndex() === i);
          }
          var prevBtn = sb(isThisOpen() ? 'Close project preview' : 'Preview open project', function () {
            if (isThisOpen()) {
              closeProject();
            } else if (ptInst && ptInst.isOpen()) {
              ptInst.close().then(function () { openProject(i); });
            } else {
              openProject(i);
            }
          }, 'primary', 'eye');
          prevBtn.setAttribute('data-proj-prev', String(i));
          body.appendChild(prevBtn);
          body.appendChild(h('p', { class: 'note', text: 'Open the preview to see your color changes live. Leave any color on Default to follow the site theme.' }));

          section(body, 'Open project · Background');
          body.appendChild(fColor('Background', function () { return PC.bg; }, function (v) { PC.bg = v; }));
          body.appendChild(fColor('Media background', function () { return PC.mediaBg; }, function (v) { PC.mediaBg = v; }));
          body.appendChild(fColor('Backdrop tint', function () { return PC.dimBg; }, function (v) { PC.dimBg = v; }));
          body.appendChild(fColor('Border & divider', function () { return PC.border; }, function (v) { PC.border = v; }));
          body.appendChild(fColor('Shadow', function () { return PC.shadow; }, function (v) { PC.shadow = v; }));

          section(body, 'Open project · Text');
          body.appendChild(fColor('Main title', function () { return PC.titleFg; }, function (v) { PC.titleFg = v; }));
          body.appendChild(fColor('Body text (description)', function () { return PC.descFg; }, function (v) { PC.descFg = v; }));
          body.appendChild(fColor('Small top line', function () { return PC.metaFg; }, function (v) { PC.metaFg = v; }));

          section(body, 'Open project · Close & Next buttons');
          body.appendChild(fColor('Close button fill', function () { return PC.closeBg; }, function (v) { PC.closeBg = v; }));
          body.appendChild(fColor('Close button text', function () { return PC.closeFg; }, function (v) { PC.closeFg = v; }));
          body.appendChild(fColor('Close button border & shadow', function () { return PC.closeBorder; }, function (v) { PC.closeBorder = v; }));
          body.appendChild(fColor('Next button fill', function () { return PC.nextBg; }, function (v) { PC.nextBg = v; }));
          body.appendChild(fColor('Next button text', function () { return PC.nextFg; }, function (v) { PC.nextFg = v; }));
          body.appendChild(fColor('Next button border & shadow', function () { return PC.nextBorder; }, function (v) { PC.nextBorder = v; }));

          section(body, 'Open project · Left & right media buttons');
          body.appendChild(fColor('Media buttons fill', function () { return PC.arrowBg; }, function (v) { PC.arrowBg = v; }));
          body.appendChild(fColor('Media buttons arrow', function () { return PC.arrowFg; }, function (v) { PC.arrowFg = v; }));
          body.appendChild(fColor('Media buttons border & shadow', function () { return PC.arrowBorder; }, function (v) { PC.arrowBorder = v; }));

          section(body, 'Project card (on Work screen)');
          body.appendChild(fColor('Card fill', function () { return PC.cardBg; }, function (v) { PC.cardBg = v; }));
          body.appendChild(fColor('Card title', function () { return PC.cardTitleFg; }, function (v) { PC.cardTitleFg = v; }));
          body.appendChild(fColor('Card small line', function () { return PC.cardMetaFg; }, function (v) { PC.cardMetaFg = v; }));
          body.appendChild(fColor('Card border', function () { return PC.cardBorder; }, function (v) { PC.cardBorder = v; }));
          body.appendChild(fColor('Card shadow', function () { return PC.cardShadow; }, function (v) { PC.cardShadow = v; }));

          section(body, 'Reset');
          body.appendChild(sb('Reset project colors', function () {
            pr.colors = {};
            chg(); renderInspector();
          }));
        } }
      ];
    }
    return [];
  }

  function tabButton(body, b, i) {
    section(body, 'Quick start');
    var chips = h('div', { class: 'chips' });
    PRESETS.forEach(function (p) {
      chips.appendChild(h('button', {
        class: 'chip', type: 'button', text: p[0],
        onclick: function () { b.label = p[0]; b.type = 'link'; b.url = p[1]; changed(); render(); renderInspector(); }
      }));
    });
    body.appendChild(chips);
    section(body, 'Content');
    var linkRow = fText('Link (website, email or phone)', b.url, function (v) { b.url = v; chg(); }, { url: true, ph: 'https://…' });
    linkRow.hidden = b.type === 'work';
    body.appendChild(fText('Name on the button', b.label, function (v) { b.label = v; chg(); }, { ph: 'Instagram' }));
    body.appendChild(fSeg('What it does', [['link', 'Opens a link'], ['work', 'Opens Work with me']], b.type, function (v) {
      b.type = v; linkRow.hidden = v === 'work'; chg();
    }));
    body.appendChild(linkRow);
    section(body, 'Cursor');
    body.appendChild(fSwitch('Custom cursor on this button', !!b.cursorOn, function (v) { b.cursorOn = v; chg(); renderInspector(); }));
    body.appendChild(fText('Cursor text', b.cursorText, function (v) { b.cursorText = v; chg(); }, { ph: 'HIRE' }));
    body.appendChild(fSeg('Cursor style', [['invert', 'Invert'], ['solid', 'Solid white'], ['black', 'Solid black'], ['accent', 'Accent']], b.cursorStyle || 'invert', function (v) {
      b.cursorStyle = v; chg();
    }));
    section(body, 'Style');
    body.appendChild(fSeg('Style', [['normal', 'Normal'], ['main', 'Main (filled)']], b.style, function (v) { b.style = v; chg(); }));
    arrange(body, S.buttons, i, 'button');
  }

  function tabItemColors(body, o, noun) {
    section(body, 'Colors');
    body.appendChild(h('p', { class: 'note', text: 'Solid colors only. Leave a color on Default to follow the page colors.' }));
    body.appendChild(fColor('Fill', function () { return o.bg; }, function (v) { o.bg = v; }));
    body.appendChild(fColor('Text', function () { return o.fg; }, function (v) { o.fg = v; }));
    body.appendChild(sb('Reset ' + noun + ' colors', function () { o.bg = ''; o.fg = ''; chg(); renderInspector(); }));
  }

  function tabPageLayout(body) {
    var L = S.layout;
    body.appendChild(h('p', { class: 'note', text: 'Tap anything on the page to edit it. Blue outlines show what you can select.' }));
    section(body, 'Top of the page');
    body.appendChild(fSwitch('Banner', S.show.banner, function (v) { S.show.banner = v; chg(); }));
    body.appendChild(fSwitch('Logo', S.show.logo, function (v) { S.show.logo = v; chg(); }));
    body.appendChild(fSwitch('Name', S.show.name, function (v) { S.show.name = v; chg(); }));
    body.appendChild(fSwitch('Bio', S.show.bio, function (v) { S.show.bio = v; chg(); }));
    body.appendChild(sb('Banner only', function () {
      S.show.banner = true; S.show.logo = false; S.show.name = false; S.show.bio = false;
      chg(); renderInspector();
    }));
    section(body, 'Size');
    body.appendChild(fRange('Scale on phones', 60, 200, 5, function () { return L.scalePhone; }, function (v) { L.scalePhone = v; }, '%'));
    body.appendChild(fRange('Scale on computers', 60, 250, 5, function () { return L.scaleDesk; }, function (v) { L.scaleDesk = v; }, '%'));
    body.appendChild(h('p', { class: 'note', text: 'Computer scale applies when the screen is wider than 760 pixels. To see it here, open the editor on a computer.' }));
    body.appendChild(fSeg('Column width', [['narrow', 'Narrow'], ['medium', 'Medium'], ['wide', 'Wide'], ['xl', 'Extra wide']], L.width, function (v) { L.width = v; chg(); }));
    section(body, 'Shadow');
    body.appendChild(fRange('Shadow distance', 0, 24, 1, function () { return L.shadowPx; }, function (v) { L.shadowPx = v; }, ' px'));
    body.appendChild(h('p', { class: 'note', text: 'The shadow color is in the Colors tab.' }));
  }

  function tabPageFonts(body) {
    section(body, 'Headings');
    body.appendChild(fFont('Name and section titles', function () { return S.layout.headFont; }, function (k) { S.layout.headFont = k; }));
    section(body, 'Text');
    body.appendChild(fFont('Buttons and everything else', function () { return S.layout.bodyFont; }, function (k) { S.layout.bodyFont = k; }));
    section(body, 'Your own font');
    body.appendChild(h('p', { class: 'note', text: 'Upload a font file (.ttf, .otf, .woff or .woff2, up to 3 MB). Make sure you have the right to use it on a website. It then appears above as My own font.' }));
    body.appendChild(sb(S.fontFile ? 'Replace my font file' : 'Upload font file', function () {
      pickFont(function (p) { S.fontFile = p; chg(); renderInspector(); });
    }, 'primary'));
    if (S.fontFile) {
      body.appendChild(sb('Remove my font', function () {
        S.fontFile = '';
        if (S.layout.headFont === 'custom') S.layout.headFont = 'sans';
        if (S.layout.bodyFont === 'custom') S.layout.bodyFont = 'sans';
        chg(); renderInspector();
      }));
    }
  }

  function tabPageColors(body) {
    var C = S.colors;
    section(body, 'Theme');
    body.appendChild(fSeg('Device theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], S.layout.theme, function (v) { S.layout.theme = v; chg(); }));
    body.appendChild(h('p', { class: 'note', text: 'This only picks which palette the site uses. It is not the background colour — that is above.' }));
    section(body, 'Text');
    body.appendChild(fColor('Name and titles', function () { return C.head; }, function (v) { C.head = v; }));
    body.appendChild(fColor('Text', function () { return C.text; }, function (v) { C.text = v; }));
    body.appendChild(fColor('Secondary text', function () { return C.muted; }, function (v) { C.muted = v; }));
    section(body, 'Boxes');
    body.appendChild(fColor('Cards and boxes', function () { return C.card; }, function (v) { C.card = v; }));
    body.appendChild(fColor('Borders', function () { return C.line; }, function (v) { C.line = v; }));
    section(body, 'Buttons');
    body.appendChild(fColor('Button fill', function () { return C.btn; }, function (v) { C.btn = v; }));
    body.appendChild(fColor('Button text', function () { return C.btnText; }, function (v) { C.btnText = v; }));
    body.appendChild(fColor('Main button fill', function () { return C.main; }, function (v) { C.main = v; }));
    body.appendChild(fColor('Main button text', function () { return C.mainText; }, function (v) { C.mainText = v; }));
    section(body, 'Reset');
    body.appendChild(sb('Back to grayscale', function () {
      Object.keys(C).forEach(function (k) { C[k] = ''; });
      chg(); renderInspector();
    }));
  }

  function tabPagePublish(body) {
    var cfg = getCfg();
    section(body, 'Publishing');
    body.appendChild(h('p', { class: 'note', text: cfg && cfg.token && cfg.owner ? 'Connected to ' + cfg.owner + '/' + cfg.repo + '. Save publishes to your live site.' : 'Not connected yet. Connect once so the Save button can publish your changes.' }));
    body.appendChild(sb('GitHub connection', function () { sheetConnection(function () { renderInspector(); }); }, 'primary'));
    section(body, 'Backup');
    body.appendChild(h('p', { class: 'note', text: 'A backup keeps your words and settings as one file. Pictures are files in the repository, so a backup points at them instead of carrying them.' }));
    body.appendChild(h('div', { class: 'row' },
      sb('Download backup', downloadBackup),
      sb('Load a backup', loadBackup)
    ));
    section(body, 'Changes');
    body.appendChild(sb('Discard unsaved changes', function () {
      S = JSON.parse(saved); pending = {}; sel = null; histInit(); render(); renderInspector(); updateBar();
    }));
  }

  function renderInspector() {
    if (!insp) return;
    var t = sel ? sel.t : 'page';
    var i = sel ? sel.i : 0;
    var tabs = panelTabs(t, i);
    if (!tabs.length && t !== 'page') { sel = null; t = 'page'; i = 0; tabs = panelTabs('page', 0); }
    var title = 'Page settings';
    if (t === 'btn') title = S.buttons[i].label || 'Untitled';
    else if (t === 'card') title = 'Card ' + (i + 1);
    else if (t === 'project') title = (ensureProjects().items[i] || {}).title || 'Project ' + (i + 1);
    else if (t === 'overall') title = 'Everything shared';
    else if (t === 'workBtn') title = (S.workPage.buttons[i] || {}).label || 'Button';
    else if (t === 'screenChoose') title = 'Main screen';
    else if (t === 'screenWork') title = 'Work screen';
    else if (t === 'cta') title = S.work.cta.label || 'Button';
    else if (t === 'name') title = S.name || 'Name';
    else if (t !== 'page') title = KIND[t];

    inspHead.textContent = '';
    inspHead.appendChild(h('div', null,
      h('div', { class: 'insp-kind', text: t === 'page' ? 'Nothing selected' : KIND[t] }),
      h('div', { class: 'insp-title', text: title })));
    var acts = h('div', { class: 'insp-actions' });
    var minBtn = h('button', {
      class: 'ib insp-min', type: 'button', 'aria-label': 'Hide or show the panel',
      onclick: function () { insp.classList.toggle('min'); minBtn.textContent = ''; minBtn.appendChild(icon(insp.classList.contains('min') ? 'up' : 'down')); }
    }, icon(insp.classList.contains('min') ? 'up' : 'down'));
    acts.appendChild(minBtn);
    if (sel) acts.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Done, deselect', onclick: function () { select(null); } }, icon('close')));
    inspHead.appendChild(acts);

    var active = tabMemo[t] || 0;
    if (active >= tabs.length) active = 0;
    inspTabs.textContent = '';
    inspTabs.hidden = tabs.length < 2;
    if (tabs.length > 1) {
      tabs.forEach(function (tab, k) {
        var b = h('button', { type: 'button', text: tab.n, onclick: function () { tabMemo[t] = k; renderInspector(); } });
        if (k === active) b.classList.add('on');
        inspTabs.appendChild(b);
      });
    }
    inspBody.textContent = '';
    inspBody.scrollTop = 0;
    if (pageBtn) pageBtn.classList.toggle('on', !sel);
    var want = sel ? sel.t : 'page';
    Array.prototype.forEach.call(document.querySelectorAll('.screensw button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-screen') === want);
    });
    if (tabs[active]) tabs[active].f(inspBody);
  }

  /* ---------- pop-up sheets (connection, leave) ---------- */
  function sheet(title, build) {
    var back = h('div', { class: 'sheet-back chrome' });
    var box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
    var body = h('div', { class: 'sheet-body' });
    function close() { if (back.parentNode) back.remove(); }
    box.appendChild(h('div', { class: 'sheet-head' },
      h('strong', { text: title }),
      h('button', { class: 'x', type: 'button', text: 'Close', onclick: close })));
    box.appendChild(body);
    back.appendChild(box);
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    ui.appendChild(back);
    build(body, close);
    return close;
  }

  /* ---------- GitHub connection ---------- */
  function getCfg() {
    try { var c = JSON.parse(localStorage.getItem('lib_gh') || 'null'); if (c) return c; } catch (e) {}
    return memCfg;
  }
  function setCfg(c) {
    memCfg = c;
    try { localStorage.setItem('lib_gh', JSON.stringify(c)); } catch (e) {}
  }
  function guessCfg() {
    var c = { owner: '', repo: '', branch: '', token: '' };
    var host = location.hostname || '';
    if (/\.github\.io$/i.test(host)) {
      c.owner = host.split('.')[0];
      c.repo = (location.pathname.split('/')[1] || '').replace(/\.html?$/i, '') || c.owner + '.github.io';
    }
    return c;
  }
  function sheetConnection(then) {
    var c = Object.assign(guessCfg(), getCfg() || {});
    sheet('GitHub connection', function (body, close) {
      body.appendChild(h('p', { class: 'note', text: 'This lets the Save button publish to your repository. Set it up once:' }));
      var steps = h('ol', { class: 'note' });
      [
        'On GitHub open Settings, then Developer settings, then Personal access tokens, then Fine-grained tokens.',
        'Tap Generate new token. Under Repository access choose Only select repositories and pick this site’s repository.',
        'Under Repository permissions set Contents to Read and write. Nothing else is needed.',
        'Generate the token, copy it and paste it below.'
      ].forEach(function (t) { steps.appendChild(h('li', { text: t })); });
      body.appendChild(steps);
      body.appendChild(fText('GitHub username', c.owner, function (v) { c.owner = v.trim(); }, { ph: 'yourname' }));
      body.appendChild(fText('Repository name', c.repo, function (v) { c.repo = v.trim(); }, { ph: 'yourname.github.io' }));
      body.appendChild(fText('Branch (leave empty for the default)', c.branch, function (v) { c.branch = v.trim(); }, { ph: 'main' }));
      var t = h('input', { type: 'password', placeholder: 'github_pat_…', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
      t.value = c.token || '';
      t.addEventListener('input', function () { c.token = t.value.trim(); });
      body.appendChild(h('label', { class: 'f' }, h('span', { text: 'Access token (stays on this device only)' }), t));
      body.appendChild(sb('Save connection', function () {
        if (!c.owner || !c.repo || !c.token) { toast('Fill in username, repository and token.'); return; }
        setCfg(c);
        close();
        toast('Connection saved on this device.');
        if (then) then();
      }, 'primary'));
    });
  }

  async function gh(cfg, method, path, body) {
    return fetch('https://api.github.com' + path, {
      method: method,
      headers: {
        'Authorization': 'Bearer ' + cfg.token,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
      },
      body: body ? JSON.stringify(body) : undefined
    });
  }
  async function apiError(r) {
    if (r.status === 401) return new Error('GitHub did not accept the token. Make a new one and update the connection.');
    if (r.status === 403) return new Error('GitHub refused this. Check the token has Contents: Read and write.');
    if (r.status === 404) return new Error('Repository not found. Check the username, repository name and token access.');
    var m = '';
    try { m = (await r.json()).message || ''; } catch (e) {}
    return new Error('GitHub error ' + r.status + (m ? ': ' + m : ''));
  }
  function utf8b64(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(bin);
  }
  function b64utf8(b64) {
    var bin = atob(b64.replace(/\s/g, ''));
    return new TextDecoder().decode(Uint8Array.from(bin, function (c) { return c.charCodeAt(0); }));
  }
  async function defaultBranch(cfg) {
    var r = await gh(cfg, 'GET', '/repos/' + cfg.owner + '/' + cfg.repo);
    if (!r.ok) throw await apiError(r);
    return (await r.json()).default_branch || 'main';
  }
  async function putFile(cfg, branch, path, b64, msg, isNew) {
    var base = '/repos/' + cfg.owner + '/' + cfg.repo + '/contents/' + encodeURI(path);
    for (var attempt = 0; attempt < 2; attempt++) {
      var sha;
      if (!isNew) {
        var g = await gh(cfg, 'GET', base + '?ref=' + encodeURIComponent(branch));
        if (g.ok) sha = (await g.json()).sha;
        else if (g.status !== 404) throw await apiError(g);
      }
      var body = { message: msg, content: b64, branch: branch };
      if (sha) body.sha = sha;
      var w = await gh(cfg, 'PUT', base, body);
      if (w.ok) return;
      if ((w.status === 409 || w.status === 422) && attempt === 0) { isNew = false; continue; }
      throw await apiError(w);
    }
    throw new Error('GitHub kept refusing the update. Try again in a moment.');
  }
  async function freshFromGitHub(cfg) {
    try {
      var branch = cfg.branch || await defaultBranch(cfg);
      var r = await gh(cfg, 'GET', '/repos/' + cfg.owner + '/' + cfg.repo + '/contents/site.json?ref=' + encodeURIComponent(branch));
      if (!r.ok) return null;
      return JSON.parse(b64utf8((await r.json()).content));
    } catch (e) { return null; }
  }
  function usedPaths() {
    var u = {};
    var list = [S.logo, S.banner, S.fontFile].concat(S.work.items.map(function (x) { return x.image; }));
    /* the Main screen has its own pictures; without these they are never uploaded */
    var CH = S.choose || {};
    list.push(CH.bg, CH.work && CH.work.image, CH.network && CH.network.image);
    ((S.landing && S.landing.cards) || []).forEach(function (c) { list.push(c.image); });
    ensureProjects().items.forEach(function (p) {
      list.push(p.image, p.video);
      (Array.isArray(p.media) ? p.media : []).forEach(function (m) { list.push(m.src); });
    });
    /* Remote links are not files in the repository, so they must not be uploaded. */
    list.forEach(function (p) { if (p && !/^https?:/i.test(p)) u[p] = 1; });
    return u;
  }

  async function save() {
    var payload;
    try {
      payload = JSON.stringify(S, null, 2);
    } catch (e) {
      toast('Could not prepare the file: ' + e.message);
      return;
    }
    if (busy) return;
    var cfg = getCfg();
    if (!cfg || !cfg.token || !cfg.owner || !cfg.repo) { sheetConnection(save); return; }
    flushHist();
    if (!isDirty()) { toast('Nothing new to save.'); return; }
    busy = true; updateBar();
    try {
      var branch = cfg.branch || await defaultBranch(cfg);
      var used = usedPaths();
      var paths = Object.keys(pending).filter(function (p) { return used[p]; });
      for (var i = 0; i < paths.length; i++) {
        toast('Uploading file ' + (i + 1) + ' of ' + paths.length + '…');
        await putFile(cfg, branch, paths[i], pending[paths[i]].b64, 'Add file', true);
      }
      toast('Saving your changes…');
      await putFile(cfg, branch, 'site.json', utf8b64(JSON.stringify(S, null, 2)), 'Update site content', false);
      saved = JSON.stringify(S);
      pending = {};
      toast('Saved. Your site updates in about a minute.');
    } catch (e) {
      var msg = (e && e.message) || '';
      toast(/Failed to fetch|NetworkError|Load failed/i.test(msg) || e instanceof TypeError
        ? 'Could not reach GitHub. Saving works on your live site with internet.'
        : (msg || 'Could not save.'));
    }
    busy = false; updateBar();
  }

  /* ---------- backups: keep a copy without GitHub ---------- */
  function downloadBackup() {
    var blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: 'site-backup.json' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('Backup downloaded. Keep it somewhere safe.');
  }

  function loadBackup() {
    if (pickInput && pickInput.parentNode) pickInput.remove();
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      setTimeout(function () { if (inp.parentNode) inp.remove(); }, 0);
      if (!f) return;
      var fr = new FileReader();
      fr.onerror = function () { toast('I could not open that file.'); };
      fr.onload = function () {
        var data;
        try { data = JSON.parse(String(fr.result)); } catch (e) { data = null; }
        if (!data || typeof data !== 'object') { toast('That file is not a site backup.'); return; }
        flushHist();
        S = merge(DEFAULT, data);
        sel = null;
        histInit();
        render(); renderInspector(); updateBar();
        toast('Backup loaded. Check the page, then Save to publish it.');
      };
      fr.readAsText(f);
    });
    pickInput = inp;
    document.body.appendChild(inp);
    inp.click();
  }

  /* ---------- picking and shrinking pictures ---------- */
  function pickImage(kind, done) {
    if (pickInput && pickInput.parentNode) pickInput.remove();
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      setTimeout(function () { if (inp.parentNode) inp.remove(); }, 0);
      if (f) readPicture(f, kind, done);
    });
    pickInput = inp;
    document.body.appendChild(inp);
    inp.click();
  }
  function pickFont(done) {
    if (pickInput && pickInput.parentNode) pickInput.remove();
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2';
    inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      setTimeout(function () { if (inp.parentNode) inp.remove(); }, 0);
      if (!f) return;
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      if (['ttf', 'otf', 'woff', 'woff2'].indexOf(ext) < 0) { toast('Use a .ttf, .otf, .woff or .woff2 font file.'); return; }
      if (f.size > 3 * 1024 * 1024) { toast('That font file is over 3 MB. Try a smaller one.'); return; }
      var fr = new FileReader();
      fr.onerror = function () { toast('I could not open that file.'); };
      fr.onload = function () {
        var path = 'fonts/custom-' + Date.now().toString(36) + '.' + ext;
        pending[path] = { b64: String(fr.result).split(',')[1], url: fr.result };
        toast('Font added. Tap Save to publish it.');
        done(path);
      };
      fr.readAsDataURL(f);
    });
    pickInput = inp;
    document.body.appendChild(inp);
    inp.click();
  }
  function pickVideo(done) {
    if (pickInput && pickInput.parentNode) pickInput.remove();
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'video/mp4,video/webm,video/quicktime,video/*';
    inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      setTimeout(function () { if (inp.parentNode) inp.remove(); }, 0);
      if (!f) return;
      if (f.size > VIDEO_MAX) {
        toast('That video is ' + Math.round(f.size / 1048576) + ' MB. The limit is ' + VIDEO_MAX_MB + ' MB — paste a YouTube or Vimeo link for anything bigger.');
        return;
      }
      var ext = (f.name.split('.').pop() || 'mp4').toLowerCase();
      var fr = new FileReader();
      fr.onerror = function () { toast('I could not open that video.'); };
      fr.onload = function () {
        var path = 'videos/' + Date.now().toString(36) + '.' + ext;
        pending[path] = { b64: String(fr.result).split(',')[1], url: fr.result };
        toast('Video added. Tap Save to publish it.');
        done(path);
      };
      fr.readAsDataURL(f);
    });
    pickInput = inp;
    document.body.appendChild(inp);
    inp.click();
  }
  function readPicture(f, kind, done) {
    toast('Reading picture…');
    var fr = new FileReader();
    fr.onerror = function () { toast('I could not open that file. Try another picture.'); };
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        try {
          var max = kind === 'banner' ? 2600 : (kind === 'logo' ? 800 : 2200);
          var s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
          var w = Math.max(1, Math.round(img.naturalWidth * s)), hh = Math.max(1, Math.round(img.naturalHeight * s));
          var c = document.createElement('canvas');
          c.width = w; c.height = hh;
          var x = c.getContext('2d');
          x.drawImage(img, 0, 0, w, hh);

          /* Anything that has to sit on top of the page keeps its transparency:
             logos and the metal shapes must never be flattened onto white. */
          if (kind === 'logo' || kind === 'choose' || kind === 'landing') {
            var alphaPath = 'images/' + kind + '-' + Date.now().toString(36) + '.png';
            var alphaData = c.toDataURL('image/png');
            pending[alphaPath] = { b64: alphaData.split(',')[1], url: alphaData };
            toast('Added with transparency kept. Tap Save to publish it.');
            done(alphaPath);
            return;
          }
          var isPng = f.type === 'image/png';
          var pngData = isPng ? c.toDataURL('image/png') : null;
          var jpgData = null;
          if (!(isPng && kind === 'logo')) {
            x.globalCompositeOperation = 'destination-over';
            x.fillStyle = '#ffffff';
            x.fillRect(0, 0, w, hh);
            jpgData = c.toDataURL('image/jpeg', 0.92);
          }
          var data, ext;
          if (isPng && kind === 'logo') { data = pngData; ext = 'png'; }
          else if (isPng && pngData.length <= jpgData.length * 1.25) { data = pngData; ext = 'png'; }
          else { data = jpgData; ext = 'jpg'; }
          var path = 'images/' + kind + '-' + Date.now().toString(36) + '.' + ext;
          pending[path] = { b64: data.split(',')[1], url: data };
          toast('Picture added. Tap Save to publish it.');
          done(path);
        } catch (err) {
          toast('I could not process that picture. Try a JPG or PNG.');
        }
      };
      img.onerror = function () { toast('That picture type can’t be read here. Use a JPG, PNG or WebP.'); };
      img.src = fr.result;
    };
    fr.readAsDataURL(f);
  }

  /* ---------- editor chrome ---------- */
  function toast(msg) {
    if (!toastEl) { toastEl = h('div', { class: 'toast chrome', role: 'status' }); ui.appendChild(toastEl); }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('show'); }, 4500);
  }
  function updateBar() {
    if (!saveBtn) return;
    saveBtn.classList.toggle('dirty', isDirty());
    saveBtn.disabled = busy;
    saveBtn.textContent = busy ? 'Saving…' : 'Save';
    if (undoBtn) undoBtn.disabled = !(hist.length > 1 || histT);
    if (redoBtn) redoBtn.disabled = !redoStack.length;
  }
  function ib(name, label, fn) { return h('button', { class: 'ib', type: 'button', 'aria-label': label, title: label, onclick: fn }, icon(name)); }
  function showChrome() {
    if (tbar) return;
    saveBtn = h('button', { class: 'tb primary', type: 'button', text: 'Save', onclick: save });
    pageBtn = ib('sliders', 'Page settings', function () { select(null); });
    undoBtn = ib('undo', 'Undo', undo);
    redoBtn = ib('redo', 'Redo', redo);
    tbar = h('div', { class: 'tbar chrome' },
      ib('close', 'Exit editing', exitEdit),
      undoBtn, redoBtn,
      h('span', { class: 'sp' }),
      ib('eye', 'Preview the page', previewOn),
      ib('palette', 'Colors', openColors),
      pageBtn, saveBtn);
    ui.appendChild(tbar);
    insp = h('aside', { class: 'insp chrome', 'aria-label': 'Editor panel' });
    inspHead = h('div', { class: 'insp-head' });
    inspTabs = h('div', { class: 'tabs', role: 'tablist' });
    inspBody = h('div', { class: 'insp-body' });
    screenswEl = h('div', { class: 'screensw chrome', role: 'group', 'aria-label': 'Screens' });
    [['Overall', 'overall', null], ['Main', 'screenChoose', 'choose'], ['Work', 'screenWork', 'work'], ['Network', 'page', 'network']].forEach(function (p) {
      var b = h('button', {
        type: 'button', text: p[0],
        onclick: function () {
          if (p[2] && window.__testlabsGo) window.__testlabsGo(p[2]);
          if (p[1] === 'page') select(null); else select(p[1], 0);
        }
      });
      b.setAttribute('data-screen', p[1]);
      screenswEl.appendChild(b);
    });
    insp.appendChild(inspHead);
    insp.appendChild(screenswEl);
    insp.appendChild(inspTabs);
    insp.appendChild(inspBody);
    ui.appendChild(insp);
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () {
        root.style.setProperty('--insp-h', insp.offsetHeight + 'px');
        if (ptInst && ptInst.isOpen()) ptInst.reposition();
      });
      ro.observe(insp);
    }
    updateBar();
  }
  function hideChrome() {
    if (ro) { ro.disconnect(); ro = null; }
    if (tbar) { tbar.remove(); tbar = null; }
    if (insp) { insp.remove(); insp = null; }
    if (vswitchEl) { vswitchEl.remove(); vswitchEl = null; }
    if (screenswEl) { screenswEl.remove(); screenswEl = null; }
    if (backBtn) { backBtn.remove(); backBtn = null; }
    saveBtn = null; pageBtn = null; undoBtn = null; redoBtn = null; inspHead = null; inspTabs = null; inspBody = null;
    root.style.removeProperty('--insp-h');
  }

  function openColors() {
    if (!editing) return;
    sel = null;
    tabMemo.page = 2;
    if (insp) insp.classList.remove('min');
    render();
    renderInspector();
  }

  function previewOn() {
    if (!editing || previewing) return;
    flushHist();
    previewing = true;
    editing = false;
    tbar.hidden = true;
    insp.hidden = true;
    backBtn = h('button', { class: 'backpill chrome', type: 'button', onclick: previewOff }, icon('pencil', 18), 'Back to editing');
    ui.appendChild(backBtn);
    render();
    scrollBox().scrollTo(0, 0);
    if (ptInst && ptInst.isOpen()) ptInst.reposition();
  }
  function previewOff() {
    previewing = false;
    editing = true;
    if (backBtn) { backBtn.remove(); backBtn = null; }
    tbar.hidden = false;
    insp.hidden = false;
    render();
    renderInspector();
    if (ptInst && ptInst.isOpen()) ptInst.reposition();
  }

  function enterEdit() {
    if (editing || previewing) return;
    editing = true;
    sel = null;
    histInit();
    showChrome();
    render();
    renderInspector();
    var cfg = getCfg();
    if (cfg && cfg.token && cfg.owner && cfg.repo) {
      freshFromGitHub(cfg).then(function (d) {
        if (d && editing && !isDirty()) { S = merge(DEFAULT, d); saved = JSON.stringify(S); histInit(); render(); renderInspector(); updateBar(); }
      });
    }
  }
  function leave() {
    if (ptInst && ptInst.isOpen()) closeProject();
    editing = false;
    previewing = false;
    sel = null;
    hideChrome();
    /* Leaving the editor returns to the network panel, not the choose screen. */
    try {
      history.replaceState(null, '', location.pathname + location.search +
        (document.getElementById('view-network') ? '#network' : ''));
    } catch (e) {}
    render();
  }
  function exitEdit() {
    flushHist();
    if (isDirty()) {
      sheet('Leave without saving?', function (body, close) {
        body.appendChild(h('p', { class: 'note', text: 'Your changes are not live yet. Leaving now discards them.' }));
        body.appendChild(h('div', { class: 'row' },
          sb('Keep editing', close, 'primary'),
          sb('Leave and discard', function () { S = JSON.parse(saved); pending = {}; close(); leave(); })
        ));
      });
      return;
    }
    leave();
  }
  /* Keyboard: Cmd/Ctrl+S saves, Cmd/Ctrl+Z undoes, Escape closes or deselects. */
  window.addEventListener('keydown', function (e) {
    if (!editing) return;
    var k = (e.key || '').toLowerCase();
    if ((e.metaKey || e.ctrlKey) && k === 's') { e.preventDefault(); save(); }
    else if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (k === 'escape') {
      var back = document.querySelector('.sheet-back');
      if (back) { back.remove(); return; }
      if (openIdx >= 0) { closeProject(); return; }
      if (sel) select(null);
    }
  });
  /* On the live site, Escape closes an open project with the same animation
     instead of leaving the work screen. */
  document.addEventListener('keydown', function (e) {
    if (editing) return;
    if (e.key === 'Escape' && openIdx >= 0) {
      e.preventDefault();
      e.stopPropagation();
      closeProject();
    }
  }, true);

  function syncProjPrevBtn() {
    var btn = inspBody && inspBody.querySelector('[data-proj-prev]');
    if (!btn) return;
    var idx = Number(btn.getAttribute('data-proj-prev'));
    var open = projectsStyle() === 'inline'
      ? openIdx === idx
      : !!(ptInst && ptInst.isOpen() && ptInst.currentIndex() === idx);
    if (btn.lastChild) btn.lastChild.textContent = open ? 'Close project preview' : 'Preview open project';
  }
  document.addEventListener('pt:opened', syncProjPrevBtn);
  document.addEventListener('pt:closed', syncProjPrevBtn);
  document.addEventListener('pt:change', syncProjPrevBtn);

  window.addEventListener('beforeunload', function (e) {
    if ((editing || previewing) && isDirty()) { e.preventDefault(); e.returnValue = ''; }
  });
  window.addEventListener('hashchange', function () {
    syncSwitch();
    if (location.hash === '#edit') enterEdit();
  });
  app.addEventListener('click', function (e) {
    if (editing && !e.target.closest('.blk, .addb, .slidebar')) select(null);
  });

  /* ---------- start ---------- */
  function loadPublic() {
    var timeout = new Promise(function (res) { setTimeout(function () { res(null); }, 2500); });
    var req = fetch('site.json?v=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    return Promise.race([req, timeout]);
  }
  function revealBoot() {
    /* two frames: the first painted frame is already the real page */
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        document.documentElement.classList.remove('boot');
      });
    });
  }

  /* safety net: never leave the page hidden if something goes wrong */
  setTimeout(revealBoot, 6000);

  loadPublic().then(function (data) {
    S = merge(DEFAULT, data || {});
    saved = JSON.stringify(S);
    render();
    app.classList.remove('loading');
    revealBoot();
    if (location.hash === '#edit') enterEdit();
  });
  /* ---------- restored: motion helpers, Overall and Motion tabs ---------- */
  var EASE_PRESETS = [
    ['linear', 'Linear', 'linear'],
    ['ease', 'Ease', 'ease'],
    ['in', 'In', 'ease-in'],
    ['out', 'Out', 'ease-out'],
    ['inout', 'In out', 'ease-in-out'],
    ['custom', 'Custom', '']
  ];

  function presetOf(v) {
    for (var i = 0; i < EASE_PRESETS.length; i++) {
      if (EASE_PRESETS[i][2] && EASE_PRESETS[i][2] === v) return EASE_PRESETS[i][0];
    }
    return /cubic-bezier/.test(v || '') ? 'custom' : 'ease';
  }

  function bezierParts(v) {
    var m = /cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/.exec(v || '');
    return m ? [+m[1], +m[2], +m[3], +m[4]] : [0.22, 0.61, 0.36, 1];
  }

  function round2(n) { return Math.round(n * 100) / 100; }

  function fBezier() {
    var NS = 'http://www.w3.org/2000/svg';
    var box = h('div', { class: 'bz' });
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 200 200');
    svg.setAttribute('class', 'bzsvg');

    function el(name, attrs) {
      var n = document.createElementNS(NS, name);
      Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
      return n;
    }

    var grid = el('rect', { x: 0, y: 0, width: 200, height: 200, class: 'bz-grid' });
    var mid = el('line', { x1: 0, y1: 100, x2: 200, y2: 100, class: 'bz-grid' });
    var h1 = el('line', { x1: 0, y1: 200, x2: 0, y2: 200, class: 'bz-handle' });
    var h2 = el('line', { x1: 200, y1: 0, x2: 200, y2: 0, class: 'bz-handle' });
    var curve = el('path', { class: 'bz-curve', d: '' });
    var d1 = el('circle', { r: 9, class: 'bz-dot', cx: 0, cy: 200 });
    var d2 = el('circle', { r: 9, class: 'bz-dot', cx: 200, cy: 0 });
    [grid, mid, h1, h2, curve, d1, d2].forEach(function (n) { svg.appendChild(n); });

    var read = h('div', { class: 'bz-read' });
    box.appendChild(svg);
    box.appendChild(read);

    var cur = bezierParts(S.layout.slideEase);

    function paint() {
      var x1 = cur[0] * 200, y1 = 200 - cur[1] * 200;
      var x2 = cur[2] * 200, y2 = 200 - cur[3] * 200;
      h1.setAttribute('x2', x1); h1.setAttribute('y2', y1);
      h2.setAttribute('x2', x2); h2.setAttribute('y2', y2);
      d1.setAttribute('cx', x1); d1.setAttribute('cy', y1);
      d2.setAttribute('cx', x2); d2.setAttribute('cy', y2);
      curve.setAttribute('d', 'M0,200 C' + x1 + ',' + y1 + ' ' + x2 + ',' + y2 + ' 200,0');
      read.textContent = 'cubic-bezier(' + round2(cur[0]) + ', ' + round2(cur[1]) + ', ' +
        round2(cur[2]) + ', ' + round2(cur[3]) + ')';
    }

    function commit() {
      S.layout.slideEase = 'cubic-bezier(' + round2(cur[0]) + ',' + round2(cur[1]) + ',' +
        round2(cur[2]) + ',' + round2(cur[3]) + ')';
      changed();
      render();
      renderInspector();
    }

    function grab(which) {
      return function (e) {
        e.preventDefault();
        var r = svg.getBoundingClientRect();
        function move(ev) {
          var x = (ev.clientX - r.left) / r.width;
          var y = 1 - (ev.clientY - r.top) / r.height;
          x = Math.max(0, Math.min(1, x));
          y = Math.max(0, Math.min(1, y));
          if (which === 1) { cur[0] = x; cur[1] = y; } else { cur[2] = x; cur[3] = y; }
          paint();
        }
        function up() {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          commit();
        }
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      };
    }
    d1.addEventListener('pointerdown', grab(1));
    d2.addEventListener('pointerdown', grab(2));

    paint();
    return box;
  }

  function syncSwitch() {
    var want = sel ? sel.t : 'page';
    Array.prototype.forEach.call(document.querySelectorAll('.screensw button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-screen') === want);
    });
  }

  /* Everything shared by every screen. */
  function tabLook(body) {
    var L = S.layout, C = S.colors;
    section(body, 'Background');
    body.appendChild(fColor('Background colour', function () { return C.bg; }, function (v) { C.bg = v; }));
    body.appendChild(fSwitch('Use one background on every screen', L.matchBg !== false, function (v) {
      L.matchBg = v; chg(); renderInspector();
    }));
    body.appendChild(h('p', { class: 'note', text: 'Ticked: main, work and network share this background. Unticked: each screen can keep its own.' }));
    body.appendChild(fColor('Empty picture area', function () { return C.placeholder; }, function (v) { C.placeholder = v; }));
    section(body, 'Shadow, everywhere');
    body.appendChild(fRange('Shadow distance', 0, 24, 1, function () { return L.shadowPx; }, function (v) { L.shadowPx = v; }, ' px'));
    body.appendChild(fColor('Shadow colour', function () { return C.shadow; }, function (v) { C.shadow = v; }));
    body.appendChild(h('p', { class: 'note', text: 'One distance and one colour for the main, work and network screens.' }));
    tabPageColors(body);
  }

  /* Motion between the three screens. */
  function tabScreens(body) {
    section(body, 'Between screens');
    body.appendChild(fSeg('Style', [['slide', 'Slide'], ['fade', 'Fade'], ['zoom', 'Zoom']], S.layout.slideMode || 'slide', function (v) {
      S.layout.slideMode = v;
      document.documentElement.setAttribute('data-slide', v);
      chg();
      if (window.__testlabsPlace) {
        window.__testlabsPlace(document.documentElement.getAttribute('data-view') || 'choose');
      }
      renderInspector();
    }));
    body.appendChild(h('p', { class: 'note', text: 'Slide pushes the screens sideways. Fade cross-dissolves. Zoom settles in from slightly smaller.' }));
    section(body, 'Curve');
    body.appendChild(fSeg('Easing',
      EASE_PRESETS.map(function (p) { return [p[0], p[1]]; }),
      presetOf(S.layout.slideEase),
      function (v) {
        var p = null, k;
        for (k = 0; k < EASE_PRESETS.length; k++) if (EASE_PRESETS[k][0] === v) p = EASE_PRESETS[k];
        if (p && p[2]) { S.layout.slideEase = p[2]; chg(); renderInspector(); }
      }));
    body.appendChild(fBezier());
    body.appendChild(h('p', { class: 'note', text: 'Drag the two dots to shape the curve.' }));
    body.appendChild(fRange('Duration', 100, 1500, 25, function () { return S.layout.slideDur; }, function (v) { S.layout.slideDur = v; }, ' ms'));
    section(body, 'Reset');
    body.appendChild(sb('Reset the main screen colours', function () {
      ['work', 'network'].forEach(function (k) {
        S.choose[k].bg = '';
        S.choose[k].fg = '';
        S.choose[k].scale = 100;
      });
      S.choose.hover = '';
      S.choose.hoverStrength = 6;
      S.choose.dim = 0;
      chg(); renderInspector();
    }));
    body.appendChild(sb('Reset the work screen', function () {
      S.workPage = clone(DEFAULT.workPage);
      chg(); renderInspector();
    }));
  }


})();
