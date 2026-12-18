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
       Configurable desktop (keyboard & mouse) and phone presets in Editor settings,
       or open index.html#edit.
  ------------------------------------------------------------------ */
  var ET = (typeof window !== 'undefined' && window.TestlabsEditorTrigger) || null;

  function extensionOfFile(name) {
    var base = String(name || '').split('/').pop().split('\\').pop();
    var dot = base.lastIndexOf('.');
    if (dot <= 0 || dot === base.length - 1) return '';
    return base.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  }

  function sanitizeDropBaseName(name) {
    var base = String(name || 'file').split('/').pop().split('\\').pop();
    var dot = base.lastIndexOf('.');
    var stem = dot > 0 ? base.slice(0, dot) : base;
    var clean = stem.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36);
    return clean || 'file';
  }

  function formatFileSize(bytes) {
    var n = Number(bytes);
    if (!(n > 0) || !isFinite(n)) return '';
    if (n < 1024) return Math.round(n) + ' B';
    if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  function classifyDroppedFile(fileName, mimeType) {
    var ext = extensionOfFile(fileName);
    var mime = String(mimeType || '').toLowerCase().split(';')[0].trim();
    if (ext === 'gif' || mime === 'image/gif') return { kind: 'gif', ext: ext || 'gif' };
    if (ext === 'svg' || mime === 'image/svg+xml') return { kind: 'svg', ext: 'svg' };
    if (/^(png|jpe?g|webp|avif|bmp|ico|jfif|heic|heif|tiff?)$/.test(ext) || (/^image\//.test(mime) && mime !== 'image/svg+xml')) {
      return { kind: 'image', ext: ext || 'png' };
    }
    if (/^(mp4|webm|mov|m4v|ogv|mkv|avi)$/.test(ext) || /^video\//.test(mime)) {
      return { kind: 'video', ext: ext || 'mp4' };
    }
    if (/^(mp3|wav|ogg|flac|m4a|aac|opus|aiff|weba)$/.test(ext) || /^audio\//.test(mime)) {
      return { kind: 'audio', ext: ext || 'mp3' };
    }
    return { kind: 'file', ext: ext || 'bin' };
  }

  var FONT_FAMILY_NAMES = {
    tiny5: 'Tiny5',
    dmmono: 'DM Mono',
    editundo: 'Edit Undo',
    inter: 'Inter',
    grotesk: 'Space Grotesk',
    spacemono: 'Space Mono',
    playfair: 'Playfair Display',
    dmserif: 'DM Serif Display',
    bebas: 'Bebas Neue',
    silkscreen: 'Silkscreen',
    custom: 'My Custom Font'
  };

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

  function resolveLandingCaptionFontKey(val) {
    var raw = String(val || '').trim();
    if (!raw) return 'silkscreen';
    var low = raw.toLowerCase();
    if (FONTS[low]) return low;
    var keys = Object.keys(FONT_FAMILY_NAMES);
    for (var i = 0; i < keys.length; i++) {
      if (String(FONT_FAMILY_NAMES[keys[i]]).toLowerCase() === low) return keys[i];
    }
    if (low === 'system') return 'sans';
    return '';
  }

  function resolveLandingCaptionFontCss(val) {
    var key = resolveLandingCaptionFontKey(val);
    if (key && FONTS[key]) return FONTS[key].css;
    var clean = String(val || '').replace(/["']/g, '').trim();
    return clean ? ('"' + clean + '", "Edit Undo", monospace') : FONTS.silkscreen.css;
  }

  function buildFontReadyDescriptors(cfg) {
    var seen = {};
    var out = [];
    function add(family, weight) {
      var clean = String(family || '').replace(/["']/g, '').trim();
      if (!clean || /^system|^sans|^monospace$/i.test(clean)) return;
      var resolved = FONT_FAMILY_NAMES[clean] || clean;
      var spec = (weight || '400') + ' 16px "' + resolved + '"';
      if (!seen[spec]) { seen[spec] = 1; out.push(spec); }
    }
    add('Silkscreen', '400');
    add('Silkscreen', '700');
    add('Edit Undo', '400');
    if (cfg && typeof cfg === 'object') {
      var L = cfg.layout || {};
      add(L.headFont, '400');
      add(L.bodyFont, '400');
      var LD = cfg.landing || {};
      if (LD.cursorFont) add(LD.cursorFont, '400');
      if (LD.fonts) {
        add(LD.fonts.main, '400');
        add(LD.fonts.caption, '400');
        add(LD.fonts.caption, '700');
      }
      if (cfg.shop && cfg.shop.font) add(cfg.shop.font, '400');
      if (Array.isArray(cfg.customPages)) {
        cfg.customPages.forEach(function (pg) {
          if (pg && pg.font) add(pg.font, '400');
        });
      }
      if (cfg.fontFile) add('My Custom Font', '400');
    }
    return out;
  }

  var PHONE_LAYOUT_PRESETS = [
    ['center-duo', 'Duo + Shop Button'],
    ['center-square', 'Square Duo + Shop Button'],
    ['center-stack', 'Centered Stack + Shop Button'],
    ['center-minimal', 'Minimal Centered']
  ];

  var MOTION_STYLES = [
    ['apple', 'Apple'],
    ['normal', 'Normal']
  ];

  var PHONE_PROJECT_ANIMS = [
    ['scale', 'Scale & Fade (Recommended)'],
    ['sheet', 'Slide Up Sheet'],
    ['fade', 'Soft Fade'],
    ['quick', 'Quick Pop'],
    ['morph', 'Hero Morph (Full)']
  ];

  function ldPhonePreset(LD) {
    var val = LD && LD.phonePreset ? String(LD.phonePreset) : 'center-duo';
    return PHONE_LAYOUT_PRESETS.some(function (p) { return p[0] === val; }) ? val : 'center-duo';
  }

  function normTransitionStyle(v) {
    return String(v || '').toLowerCase() === 'normal' ? 'normal' : 'apple';
  }

  function normPhoneProjectAnim(v) {
    var s = String(v || '').toLowerCase();
    return PHONE_PROJECT_ANIMS.some(function (p) { return p[0] === s; }) ? s : 'scale';
  }

  function clampNum(v, dflt, min, max) {
    if (v === '' || v === null || v === undefined) return dflt;
    var n = Number(v);
    if (!isFinite(n)) return dflt;
    if (min != null && n < min) n = min;
    if (max != null && n > max) n = max;
    return n;
  }

  function formatGlobalTime(date) {
    var d = date instanceof Date ? date : new Date();
    if (isNaN(d.getTime())) d = new Date();
    var hh = ('0' + d.getUTCHours()).slice(-2);
    var mm = ('0' + d.getUTCMinutes()).slice(-2);
    return hh + ':' + mm + ' UTC';
  }

  function clampScalePct(v, minP, maxP, dflt) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) n = dflt != null ? dflt : 100;
    return Math.max(minP || 50, Math.min(maxP || 250, n));
  }

  function resolvePageScaleVariables(cfg) {
    cfg = cfg || {};
    var L = cfg.layout || {};
    var LD = cfg.landing || {};
    var WP = cfg.workPage || {};
    var SH = cfg.shop || {};
    function ratio(v, minP, maxP, dflt) {
      return Math.round((clampScalePct(v, minP, maxP, dflt) / 100) * 1000) / 1000;
    }
    return {
      main: {
        desk: ratio(LD.scale, 50, 200, 100),
        tablet: ratio(LD.scaleTablet, 50, 200, 100),
        phone: ratio(LD.scalePhone, 50, 200, 100)
      },
      work: {
        desk: ratio(WP.scale, 60, 200, 100),
        tablet: ratio(WP.scaleTablet, 60, 200, 100),
        phone: ratio(WP.scalePhone, 60, 200, 100)
      },
      network: {
        desk: ratio(L.scaleDesk, 50, 250, 125),
        tablet: ratio(L.scaleTablet, 50, 250, 100),
        phone: ratio(L.scalePhone, 50, 200, 100)
      },
      shop: {
        desk: ratio(SH.scale != null ? SH.scale : WP.scale, 60, 200, 100),
        tablet: ratio(SH.scaleTablet, 60, 200, 100),
        phone: ratio(SH.scalePhone, 60, 200, 100)
      }
    };
  }

  if (typeof document === 'undefined') {
    if (typeof module === 'object' && module.exports) {
      module.exports = {
        extensionOfFile: extensionOfFile,
        sanitizeDropBaseName: sanitizeDropBaseName,
        formatFileSize: formatFileSize,
        classifyDroppedFile: classifyDroppedFile,
        buildFontReadyDescriptors: buildFontReadyDescriptors,
        clampNum: clampNum,
        formatGlobalTime: formatGlobalTime,
        PHONE_LAYOUT_PRESETS: PHONE_LAYOUT_PRESETS,
        ldPhonePreset: ldPhonePreset,
        MOTION_STYLES: MOTION_STYLES,
        PHONE_PROJECT_ANIMS: PHONE_PROJECT_ANIMS,
        normTransitionStyle: normTransitionStyle,
        normPhoneProjectAnim: normPhoneProjectAnim,
        resolvePageScaleVariables: resolvePageScaleVariables,
        resolveLandingCaptionFontKey: resolveLandingCaptionFontKey,
        resolveLandingCaptionFontCss: resolveLandingCaptionFontCss
      };
    }
    return;
  }

  var DEFAULT = {
    v: 3,
    name: 'Testlabs',
    bio: 'What you do, in one short line.',
    logo: '',
    banner: '',
    footer: '© 2026 Your Name',
    show: { banner: true, logo: false, name: true, bio: true },
    fontFile: '',
    fontFileName: '',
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
    layout: { width: 'medium', shadowPx: 10, theme: 'auto', bannerSize: 100, workSize: 100, logoSize: 96, headFont: 'editundo', bodyFont: 'editundo', scalePhone: 100, scaleTablet: 100, scaleDesk: 125, transitionStyle: 'apple', phoneProjectAnim: 'scale', slideEase: 'cubic-bezier(0.32,0.72,0,1)', slideDur: 520, slideMode: 'slide', matchBg: true, backStyle: 'corner', backLabel: 'Back' },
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
      phonePreset: 'center-duo',
      scale: 100,
      scaleTablet: 100,
      scalePhone: 100,
      colors: { bg: '', card: '', ink: '', shadow: '' },
      fonts: { main: 'Edit Undo', caption: 'Silkscreen' },
      cards: [
        { title: 'Work', caption: 'Projects, breakdowns, the actual work', image: '', index: '01', textPos: 'bottom-left' },
        { title: 'Network', caption: 'Links, rates, how to reach us', image: '', index: '02', textPos: 'bottom-left' }
      ],
      effects: {
        hoverGrow: 1.3, hoverShrink: 0.85,
        shadowSize: 12, shadowHover: 18,
        parallax: 16, textHop: 10, hopStaggerMs: 45,
        introMs: 900, slideMs: 520,
        customCursor: true, ticker: true
      },
      customCursor: true,
      cursorLabel: 'HIRE',
      cursorFont: 'editundo',
      buttons: [
        {
          id: 'shop-entry',
          label: 'THE SHOP',
          caption: 'Products, drops',
          index: '03',
          textPos: 'bottom-left',
          action: 'shop',
          pageId: '',
          placement: 'below',
          dir: 'up',
          anim: 'up',
          url: '',
          openTarget: 'panel',
          bg: '',
          fg: '',
          border: '',
          image: '',
          imageOn: false,
          imageOpacity: 100,
          cursorOn: true,
          cursorText: 'SHOP',
          cursorStyle: 'invert'
        }
      ],
      cursorCardLabel: '',
      cursorCtaLabel: '',
      ctaCursor: true,
      ticker: true,
      tickerEverywhere: false,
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
      scaleTablet: 100,
      scalePhone: 100,
      dim: 35,
      blur: 0,
      hop: { amount: 10, staggerMs: 40, durationMs: 500, steps: 3 },
      buttons: [],
      cta: { label: '', url: '' }
    },
    /* Page 2 (The Shop): shares the Work-tab layout & Edit Undo typography. */
    shop: {
      kicker: '',
      title: 'The Shop',
      intro: '',
      backLabel: 'Back',
      font: '',
      scale: 140,
      scaleTablet: 100,
      scalePhone: 100,
      modalScaleDesk: 100,
      modalScalePhone: 100,
      transitionDir: 'up',
      bg: '#0e0e0e',
      fg: '#d9d9d9',
      cardBg: '#181818',
      muted: '#a6a6a6',
      line: '#d9d9d9',
      buttons: [],
      items: [
        {
          id: 'shop-item-1',
          title: 'ENTER THE SHOP',
          tag: '01',
          description: '',
          image: '',
          url: '',
          ctaLabel: '',
          openTarget: 'panel',
          bg: '#181818',
          fg: '#d9d9d9',
          border: '#d9d9d9'
        }
      ]
    },
    customPages: [],
    editorAccess: clone(ET.DEFAULT_ACCESS)
  };

  var GRAYS = ['#ffffff', '#f2f2f2', '#d9d9d9', '#bfbfbf', '#8f8f8f', '#707070', '#4a4a4a', '#2b2b2b', '#181818', '#0e0e0e', '#000000'];
  var BTN_SWATCHES = ['#181818', '#0e0e0e', '#d9d9d9', '#df3649', '#ffffff', '#000000'];
  var PRESETS = [
    ['Instagram', 'https://instagram.com/'], ['YouTube', 'https://youtube.com/@'], ['TikTok', 'https://tiktok.com/@'],
    ['X', 'https://x.com/'], ['LinkedIn', 'https://linkedin.com/in/'], ['Behance', 'https://behance.net/'],
    ['WhatsApp', 'https://wa.me/'], ['Email', 'mailto:you@example.com']
  ];
  var CURSOR_FONTS = {
    sans: { name: 'Clean Sans (sharp)', css: SYS, size: '12px', weight: '700', track: '.06em' },
    dmmono: { name: 'DM Mono (crisp)', css: '"DM Mono", ui-monospace, Menlo, Consolas, monospace', size: '12px', weight: '500', track: '.05em' },
    silkscreen: { name: 'Silkscreen (pixel)', css: '"Silkscreen", ui-monospace, Menlo, monospace', size: '12px', weight: '700', track: '.04em' },
    editundo: { name: 'Edit Undo', css: '"Edit Undo", ui-monospace, Menlo, monospace', size: '15px', weight: '400', track: '.02em' },
    custom: { name: 'My own font', css: '"My Custom Font", ' + SYS, size: '12px', weight: '500', track: '.05em' }
  };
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
  var recordingMode = '', phoneTriggerEl = null, phoneHoldT = 0, brandTapCount = 0, brandTapT = 0;

  /* ---------- helpers ---------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid() { return Math.random().toString(36).slice(2, 8); }
  /* Projects live only in site.json, so they may be missing on an old file. */
  function ensureProjects() {
    if (!S.projects || typeof S.projects !== 'object') S.projects = {};
    if (!Array.isArray(S.projects.items)) S.projects.items = [];
    return S.projects;
  }
  function projectColors(pr) {
    if (!pr.colors || typeof pr.colors !== 'object') pr.colors = {};
    return pr.colors;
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
        if (typeof v === 'string' && /color|bg|fg|ink|shadow|shade|muted|line/i.test(k)) {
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
    function cleanBtnColors(arr) {
      (arr || []).forEach(function (b) {
        if (!b || typeof b !== 'object') return;
        if (b.bg) b.bg = normHex(b.bg) || '';
        if (b.fg) b.fg = normHex(b.fg) || '';
        if (b.border) b.border = normHex(b.border) || '';
      });
    }
    walk(o.colors);
    walk(o.choose && o.choose.colors);
    walk(o.landing && o.landing.colors);
    cleanBtnColors(o.buttons);
    cleanBtnColors(o.landing && o.landing.buttons);
    cleanBtnColors(o.workPage && o.workPage.buttons);
    function cleanSubItemColors(items) {
      cleanBtnColors(items);
      (items || []).forEach(function (it) {
        if (!it || typeof it !== 'object') return;
        cleanBtnColors(it.buttons);
        if (it.modalColors && typeof it.modalColors === 'object') {
          ['bg', 'mediaBg', 'panelBg', 'buyBg', 'fg', 'title', 'desc', 'muted', 'line', 'ctaBg', 'ctaFg', 'ctaBorder', 'linkBg'].forEach(function (k) {
            if (it.modalColors[k]) it.modalColors[k] = normHex(it.modalColors[k]) || '';
          });
        }
      });
    }
    if (o.shop && typeof o.shop === 'object') {
      ['bg', 'fg', 'cardBg', 'muted', 'line'].forEach(function (k) { if (o.shop[k]) o.shop[k] = normHex(o.shop[k]) || ''; });
      cleanBtnColors(o.shop.buttons);
      cleanSubItemColors(o.shop.items);
    }
    if (Array.isArray(o.customPages)) {
      o.customPages.forEach(function (pg) {
        if (!pg || typeof pg !== 'object') return;
        ['bg', 'fg', 'cardBg', 'muted', 'line'].forEach(function (k) { if (pg[k]) pg[k] = normHex(pg[k]) || ''; });
        cleanBtnColors(pg.buttons);
        cleanSubItemColors(pg.items);
      });
    }
    ((o.projects && o.projects.items) || []).forEach(function (p) {
      if (!p || !p.colors || typeof p.colors !== 'object') return;
      Object.keys(p.colors).forEach(function (k) {
        if (k === 'separateArrows') { p.colors[k] = !!p.colors[k]; return; }
        if (typeof p.colors[k] === 'string' && p.colors[k]) {
          p.colors[k] = normHex(p.colors[k]) || '';
        }
      });
    });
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
    o.layout.transitionStyle = normTransitionStyle(o.layout.transitionStyle);
    o.layout.phoneProjectAnim = normPhoneProjectAnim(o.layout.phoneProjectAnim);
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
    if (!PHONE_LAYOUT_PRESETS.some(function (p) { return p[0] === o.landing.phonePreset; })) {
      o.landing.phonePreset = d.landing.phonePreset || 'center-duo';
    }
    if (!Array.isArray(o.landing.buttons)) o.landing.buttons = [];
    o.landing.colors = Object.assign({}, d.landing.colors, (s.landing && s.landing.colors) || {});
    o.landing.effects = Object.assign({}, d.landing.effects, (s.landing && s.landing.effects) || {});
    o.landing.cards = d.landing.cards.map(function (def, k) {
      return Object.assign({}, def, (s.landing && s.landing.cards && s.landing.cards[k]) || {});
    });
    if (!Array.isArray(o.landing.tickerWords)) o.landing.tickerWords = clone(d.landing.tickerWords);
    o.shop = Object.assign({}, d.shop, s.shop || {});
    o.shop.modalScaleDesk = Math.max(60, Math.min(160, Number(o.shop.modalScaleDesk) || 100));
    o.shop.modalScalePhone = Math.max(60, Math.min(140, Number(o.shop.modalScalePhone) || 100));
    if (!Array.isArray(o.shop.buttons)) o.shop.buttons = s.shop && Array.isArray(s.shop.buttons) ? s.shop.buttons : clone(d.shop.buttons);
    if (!Array.isArray(o.shop.items)) o.shop.items = clone(d.shop.items);
    if (!Array.isArray(s.customPages)) o.customPages = [];
    else {
      o.customPages = s.customPages.filter(function (pg) { return pg && typeof pg === 'object'; }).map(function (pg, idx) {
        var pid = String(pg.id || ('page-' + (idx + 1))).trim();
        if (!/^page-/i.test(pid)) pid = 'page-' + pid;
        return {
          id: pid,
          kicker: pg.kicker || '',
          title: pg.title || ('Page ' + (idx + 2)),
          intro: pg.intro || '',
          backLabel: pg.backLabel || 'Back',
          font: pg.font || '',
          scale: pg.scale || 100,
          scaleTablet: pg.scaleTablet || 100,
          scalePhone: pg.scalePhone || 100,
          modalScaleDesk: Math.max(60, Math.min(160, Number(pg.modalScaleDesk) || 100)),
          modalScalePhone: Math.max(60, Math.min(140, Number(pg.modalScalePhone) || 100)),
          bg: pg.bg || '#0e0e0e',
          fg: pg.fg || '#d9d9d9',
          cardBg: pg.cardBg || '#181818',
          muted: pg.muted || '#a6a6a6',
          line: pg.line || '#d9d9d9',
          buttons: Array.isArray(pg.buttons) ? pg.buttons : [],
          items: Array.isArray(pg.items) ? pg.items : []
        };
      });
    }
    /* Seed THE SHOP button on legacy site files that predate Page 2; once saved, respect deletions. */
    if (s.shop === undefined && !o.landing.buttons.some(function (b) { return b && b.action === 'shop'; })) {
      o.landing.buttons.push(clone(d.landing.buttons[0]));
    }
    /* Unify legacy project color aliases so the inspector displays existing repo themes immediately. */
    if (o.projects && Array.isArray(o.projects.items)) {
      o.projects.items.forEach(function (pr) {
        if (!pr || !pr.colors || typeof pr.colors !== 'object') return;
        var pc = pr.colors;
        if (!pc.line && pc.border) pc.line = pc.border;
        if (!pc.title && pc.titleFg) pc.title = pc.titleFg;
        if (!pc.desc && pc.descFg) pc.desc = pc.descFg;
        if (!pc.meta && pc.metaFg) pc.meta = pc.metaFg;
      });
    }
    if (!Array.isArray(o.buttons)) o.buttons = [];
    if (!Array.isArray(o.work.items)) o.work.items = [];
    o.editorAccess = ET.normalizeEditorAccess(s.editorAccess);
    fixColorsAll(o);
    return o;
  }

  function editorAccessCfg() {
    return ET.normalizeEditorAccess(S && S.editorAccess);
  }
  function loadStoredAccess() {
    try {
      var raw = localStorage.getItem(ET.STORAGE_KEY);
      return raw ? ET.normalizeEditorAccess(JSON.parse(raw)) : null;
    } catch (e) { return null; }
  }
  function saveStoredAccess(cfg) {
    try {
      localStorage.setItem(ET.STORAGE_KEY, JSON.stringify(ET.normalizeEditorAccess(cfg)));
    } catch (e) {}
  }
  function hasOnlyAccessDiff() {
    try {
      var a = JSON.parse(saved);
      var b = clone(S);
      a.editorAccess = b.editorAccess;
      return JSON.stringify(a) === JSON.stringify(b) && Object.keys(pending).length === 0;
    } catch (e) { return false; }
  }
  function handleFooterTap() {
    if (!ET.isFooterTapAllowed(editorAccessCfg(), ET.isPhoneContext(window))) return;
    tapCount++;
    clearTimeout(tapT);
    tapT = setTimeout(function () { tapCount = 0; }, 2000);
    if (tapCount >= 5) { tapCount = 0; enterEdit(); }
  }
  function clearPhoneHold() {
    clearTimeout(phoneHoldT);
    phoneHoldT = 0;
    if (phoneTriggerEl) phoneTriggerEl.classList.remove('holding');
  }
  function syncPhoneTriggerUI() {
    if (!ui) return;
    var acc = editorAccessCfg();
    var show = !editing && !previewing && ET.isPhoneContext(window) &&
      (acc.phone.preset === 'longpress-corner' || acc.phone.preset === 'corner-btn');
    if (!show) {
      clearPhoneHold();
      if (phoneTriggerEl) { phoneTriggerEl.remove(); phoneTriggerEl = null; }
      return;
    }
    var wantClass = acc.phone.preset === 'corner-btn' ? 'phone-edit-btn' : 'phone-edit-hotspot';
    if (!phoneTriggerEl || phoneTriggerEl.className.indexOf(wantClass) === -1) {
      clearPhoneHold();
      if (phoneTriggerEl) phoneTriggerEl.remove();
      phoneTriggerEl = h('button', {
        id: 'testlabs-phone-trigger',
        type: 'button',
        class: wantClass,
        'aria-label': acc.phone.preset === 'corner-btn' ? 'Open editor' : 'Hold corner to open editor'
      });
      if (acc.phone.preset === 'corner-btn') {
        phoneTriggerEl.appendChild(icon('pencil', 14));
        phoneTriggerEl.appendChild(h('span', { text: 'Edit' }));
        phoneTriggerEl.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          enterEdit();
        });
      } else {
        var startHold = function (e) {
          if (editing || previewing) return;
          if (e.type === 'pointerdown' && e.button && e.button !== 0) return;
          clearPhoneHold();
          phoneTriggerEl.classList.add('holding');
          var holdMs = editorAccessCfg().phone.holdMs || 750;
          phoneHoldT = setTimeout(function () {
            clearPhoneHold();
            enterEdit();
          }, holdMs);
        };
        phoneTriggerEl.addEventListener('pointerdown', startHold);
        phoneTriggerEl.addEventListener('pointerup', clearPhoneHold);
        phoneTriggerEl.addEventListener('pointercancel', clearPhoneHold);
        phoneTriggerEl.addEventListener('pointerleave', clearPhoneHold);
        phoneTriggerEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      }
      ui.appendChild(phoneTriggerEl);
    }
    phoneTriggerEl.setAttribute('data-corner', acc.phone.corner || 'bottom-right');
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
  function imgEl(p, opts) {
    opts = opts || {};
    var resolved = imgSrc(p);
    var i = h('img', { alt: '' });
    i.decoding = 'async';
    if (opts.defer && resolved) {
      i.setAttribute('data-defer-src', resolved);
      i.loading = 'lazy';
      i.fetchPriority = 'low';
    } else {
      i.src = resolved;
      if (opts.priority) i.fetchPriority = opts.priority;
      if (opts.eager) i.loading = 'eager';
    }
    i.addEventListener('error', function () { var par = i.parentNode; i.remove(); if (par) par.classList.remove('has'); });
    return i;
  }
  function initialActiveViewName() {
    var cur = window.__testlabsCurrentView ? window.__testlabsCurrentView() : '';
    if (cur) return cur;
    var hs = String(location.hash || '').trim().toLowerCase();
    if (hs === '#work') return 'work';
    if (hs === '#network' || hs === '#edit') return 'network';
    if (hs === '#shop') return 'shop';
    if (/^#page-[a-z0-9_-]+$/i.test(hs)) return hs.slice(1);
    return 'choose';
  }
  function shouldDeferViewMedia(viewId) {
    return false;
  }
  function prepareViewMedia(viewId) {
    var el = document.getElementById('view-' + (viewId || ''));
    if (!el) return;
    Array.prototype.forEach.call(el.querySelectorAll('img[data-defer-src]'), function (im) {
      var u = im.getAttribute('data-defer-src');
      im.removeAttribute('data-defer-src');
      if (u && !im.getAttribute('src')) {
        im.loading = 'eager';
        im.fetchPriority = 'high';
        im.src = u;
      }
    });
  }
  function prepareAllViewMedia() {
    Array.prototype.forEach.call(document.querySelectorAll('img[data-defer-src]'), function (im) {
      var u = im.getAttribute('data-defer-src');
      im.removeAttribute('data-defer-src');
      if (u && !im.getAttribute('src')) {
        im.loading = 'eager';
        im.src = u;
      }
    });
  }
  window.__testlabsPrepareView = prepareViewMedia;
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
  function findCustomPage(id) {
    if (!id || !Array.isArray(S && S.customPages)) return null;
    for (var k = 0; k < S.customPages.length; k++) {
      if (S.customPages[k] && S.customPages[k].id === id) return S.customPages[k];
    }
    return null;
  }
  function createCustomPage(title) {
    if (!Array.isArray(S.customPages)) S.customPages = [];
    var n = S.customPages.length + 3;
    var pg = {
      id: 'page-' + uid(),
      kicker: '',
      title: (title || '').trim() || ('Page ' + n),
      intro: '',
      backLabel: 'Back',
      font: '',
      scale: (S && S.workPage && Number(S.workPage.scale)) || 140,
      scaleTablet: 100,
      scalePhone: 100,
      modalScaleDesk: 100,
      modalScalePhone: 100,
      bg: '#0e0e0e',
      fg: '#d9d9d9',
      cardBg: '#181818',
      muted: '#a6a6a6',
      line: '#d9d9d9',
      buttons: [],
      items: [
        {
          id: uid(),
          title: 'ITEM 01',
          tag: '01',
          description: '',
          image: '',
          url: '',
          ctaLabel: '',
          openTarget: 'panel',
          bg: '#181818',
          fg: '#d9d9d9',
          border: '#d9d9d9'
        }
      ]
    };
    S.customPages.push(pg);
    return pg;
  }
  function fixSel() {
    if (!sel) return;
    var ok = true;
    if (sel.t === 'btn') ok = !!S.buttons[sel.i];
    else if (sel.t === 'card') ok = !!S.work.items[sel.i];
    else if (sel.t === 'project') ok = !!ensureProjects().items[sel.i];
    else if (sel.t === 'workBtn') ok = !!S.workPage.buttons[sel.i];
    else if (sel.t === 'landBtn') ok = !!(S.landing.buttons || [])[sel.i];
    else if (sel.t === 'shopBtn') ok = !!(S.shop && S.shop.buttons && S.shop.buttons[sel.i]);
    else if (sel.t === 'shopItem') ok = !!(S.shop && S.shop.items && S.shop.items[sel.i]);
    else if (sel.t === 'customPage') ok = !!findCustomPage(sel.pageId);
    else if (sel.t === 'pageBtn') {
      var pgB = findCustomPage(sel.pageId);
      ok = !!(pgB && pgB.buttons && pgB.buttons[sel.i]);
    } else if (sel.t === 'pageItem') {
      var pgI = findCustomPage(sel.pageId);
      ok = !!(pgI && pgI.items && pgI.items[sel.i]);
    }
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
    var scales = resolvePageScaleVariables(S);
    root.style.setProperty('--zs', String(scales.network.phone));
    root.style.setProperty('--zt', String(scales.network.tablet));
    root.style.setProperty('--zd', String(scales.network.desk));
    root.style.setProperty('--ld-z-phone', String(scales.main.phone));
    root.style.setProperty('--ld-z-tab', String(scales.main.tablet));
    root.style.setProperty('--ld-z-desk', String(scales.main.desk));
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
    root.style.setProperty('--choose-hover-strength', String(clampNum(CH.hoverStrength, 0, 0, 40) / 100));
    root.style.setProperty('--choose-dim', String(clampNum(CH.dim, 0, 0, 80) / 100));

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
    root.style.setProperty('--ld-font-caption', resolveLandingCaptionFontCss(LF.caption));
    var curFontKey = LD.cursorFont || 'editundo';
    if (curFontKey === 'custom' && !S.fontFile) curFontKey = 'editundo';
    var CF = CURSOR_FONTS[curFontKey] || CURSOR_FONTS.sans;
    root.style.setProperty('--cur-font', CF.css);
    root.style.setProperty('--cur-size', CF.size);
    root.style.setProperty('--cur-weight', CF.weight);
    root.style.setProperty('--cur-track', CF.track);
    if (LE.slideMs) root.style.setProperty('--slide-dur', (clampNum(LE.slideMs, 520, 50, 3000) / 1000) + 's');
    root.style.setProperty('--ld-grow-fr', clampNum(LE.hoverGrow, 1.3, 1, 3) + 'fr');
    root.style.setProperty('--ld-shrink-fr', clampNum(LE.hoverShrink, 0.85, 0.3, 1) + 'fr');
    root.style.setProperty('--ld-shadow', clampNum(LE.shadowSize, 12, 0, 60) + 'px');
    root.style.setProperty('--ld-shadow-hover', clampNum(LE.shadowHover, 18, 0, 80) + 'px');
    root.style.setProperty('--ld-parallax', clampNum(LE.parallax, 16, 0, 60) + 'px');
    root.style.setProperty('--ld-hop', clampNum(LE.textHop, 10, 0, 40) + 'px');
    root.style.setProperty('--ld-stagger', clampNum(LE.hopStaggerMs, 45, 0, 200) + 'ms');
    root.style.setProperty('--ld-intro', (clampNum(LE.introMs, 900, 0, 3000) / 1000) + 's');
    if (L.matchBg !== false) {
      root.style.removeProperty('--choose-page-bg');
      setv('--work-bg', C.bg);
    } else {
      setv('--choose-page-bg', CH.bg);
      setv('--work-bg', WP.bg);
    }
    root.style.setProperty('--work-dim', String(clampNum(WP.dim, 0, 0, 90) / 100));
    root.style.setProperty('--work-blur', clampNum(WP.blur, 0, 0, 30) + 'px');
    var WH = WP.hop || DEFAULT.workPage.hop;
    root.style.setProperty('--wk-hop', clampNum(WH.amount, 0, 0, 40) + 'px');
    root.style.setProperty('--wk-stagger', clampNum(WH.staggerMs, 0, 0, 200) + 'ms');
    root.style.setProperty('--wk-dur', (clampNum(WH.durationMs, 500, 50, 2000) / 1000) + 's');
    root.style.setProperty('--wk-steps', String(clampNum(WH.steps, 3, 1, 9)));
    setv('--work-fg', WP.fg);
    setv('--work-card-bg', WP.cardBg);
    setv('--work-line', WP.line);
    setv('--work-muted', WP.muted);
    root.style.removeProperty('--work-z');
    root.style.setProperty('--work-z-desk', String(scales.work.desk));
    root.style.setProperty('--work-z-tab', String(scales.work.tablet));
    root.style.setProperty('--work-z-phone', String(scales.work.phone));
    var SH = S.shop || DEFAULT.shop;
    if (L.matchBg !== false) {
      setv('--shop-bg', C.bg || SH.bg || '#0e0e0e');
    } else {
      setv('--shop-bg', SH.bg || C.bg || '#0e0e0e');
    }
    setv('--shop-fg', SH.fg);
    setv('--shop-line', SH.line);
    setv('--shop-muted', SH.muted);
    var shopBtn = (LD.buttons || []).filter(function (b) { return b && b.action === 'shop'; })[0];
    if (window.__testlabsSetShopDir) {
      window.__testlabsSetShopDir((shopBtn && (shopBtn.dir || shopBtn.anim)) || SH.transitionDir || 'up');
    }
    var motionStyle = normTransitionStyle(L.transitionStyle);
    var phoneAnim = normPhoneProjectAnim(L.phoneProjectAnim);
    root.setAttribute('data-motion', motionStyle);
    root.setAttribute('data-phone-anim', phoneAnim);
    root.style.setProperty('--slide-ease', L.slideEase || (motionStyle === 'apple' ? 'cubic-bezier(0.32,0.72,0,1)' : 'cubic-bezier(.75,0,.2,1)'));
    var slideMsVal = Number(L.slideDur) || (S.landing && S.landing.effects && Number(S.landing.effects.slideMs)) || (motionStyle === 'apple' ? 520 : 800);
    root.style.setProperty('--slide-dur', (Math.max(50, Math.min(3000, slideMsVal)) / 1000) + 's');
    root.setAttribute('data-slide', L.slideMode || 'slide');
    var backStyle = (L.backStyle === 'pill' || L.backStyle === 'arrow') ? L.backStyle : 'corner';
    root.setAttribute('data-back', backStyle);
    syncViewBack('view-work');
    syncViewBack('view-network');
  }
  function backArrowSvg() {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', '20');
    s.setAttribute('height', '20');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '2');
    s.setAttribute('stroke-linecap', 'square');
    s.setAttribute('stroke-linejoin', 'miter');
    s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', 'M15 5l-7 7 7 7');
    s.appendChild(p);
    return s;
  }
  function syncViewBack(viewOrId, labelOverride) {
    var view = typeof viewOrId === 'string' ? document.getElementById(viewOrId) : viewOrId;
    if (!view) return;
    var style = (S.layout && (S.layout.backStyle === 'pill' || S.layout.backStyle === 'arrow')) ? S.layout.backStyle : 'corner';
    var btn = view.querySelector(':scope > [data-back-to-choose], :scope > .shop-back, :scope > .to-choose');
    if (!btn) {
      btn = h('button', { type: 'button' });
      btn.setAttribute('data-back-to-choose', '');
      view.insertBefore(btn, view.firstChild);
    }
    var txt = String(labelOverride || '').trim() || ((S.layout && S.layout.backLabel) || '').trim() || 'Back';
    if (style === 'pill' || style === 'arrow') {
      var wantKey = style + ':' + txt;
      if (btn.className !== 'shop-back' || btn.getAttribute('data-back-key') !== wantKey || !btn.hasAttribute('data-back-to-choose')) {
        btn.className = 'shop-back';
        btn.setAttribute('data-back-to-choose', '');
        btn.setAttribute('data-back-key', wantKey);
        btn.setAttribute('aria-label', txt + ' — back to the choose screen');
        btn.textContent = '';
        btn.appendChild(icon('left', 18));
        btn.appendChild(h('span', { class: 'back-label', text: txt }));
      }
    } else if (btn.className !== 'to-choose' || btn.getAttribute('data-back-key') !== 'corner' || !btn.hasAttribute('data-back-to-choose')) {
      btn.className = 'to-choose';
      btn.setAttribute('data-back-to-choose', '');
      btn.setAttribute('data-back-key', 'corner');
      btn.setAttribute('aria-label', 'Back to the choose screen');
      btn.textContent = '';
      btn.appendChild(backArrowSvg());
    }
  }
  function paintBtn(el, bg, fg, border) {
    var obj = null;
    if (bg && typeof bg === 'object') {
      obj = bg;
      bg = obj.bg;
      fg = obj.fg;
      border = obj.border;
    }
    if (hv(bg)) {
      el.style.background = bg;
      el.style.color = hv(fg) ? fg : onColor(bg);
      el.style.borderColor = hv(border) ? border : '#d9d9d9';
    } else {
      if (hv(fg)) el.style.color = fg;
      if (hv(border)) el.style.borderColor = border;
    }
    if (obj && obj.image && obj.imageOn !== false) {
      var op = Math.max(0, Math.min(100, obj.imageOpacity == null ? 45 : Number(obj.imageOpacity))) / 100;
      var picUrl = /^https?:|^\//i.test(obj.image) ? obj.image : imgSrc(obj.image);
      el.classList.add('has-btn-img');
      var lblText = el.textContent;
      el.textContent = '';
      var im = h('img', { class: 'btn-bg-img', src: picUrl, alt: '' });
      im.style.opacity = String(op);
      el.appendChild(im);
      el.appendChild(h('span', { class: 'btn-label', text: lblText }));
    }
  }

  /* ---------- fonts ---------- */
  var fontKey = '';
  function loadFonts() {
    var L = S.layout, want = {};
    if (editing) FONT_ORDER.forEach(function (k) { want[k] = 1; });
    else {
      want[L.headFont] = 1;
      want[L.bodyFont] = 1;
      if (S.landing && S.landing.cursorFont) want[S.landing.cursorFont] = 1;
      var ldCapKey = resolveLandingCaptionFontKey(S.landing && S.landing.fonts && S.landing.fonts.caption);
      if (ldCapKey) want[ldCapKey] = 1;
      if (S.shop && S.shop.font) want[S.shop.font] = 1;
      (S.customPages || []).forEach(function (pg) { if (pg && pg.font) want[pg.font] = 1; });
    }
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
    var css = '@font-face{font-family:"My Custom Font";font-weight:100 900;font-style:normal;font-display:swap;src:url("' + src + '")' + (fmt ? ' format("' + fmt + '")' : '') + ';}';
    if (st.textContent !== css) {
      st.textContent = css;
      if (document.fonts && typeof document.fonts.load === 'function') {
        document.fonts.load('400 16px "My Custom Font"').catch(function () {});
        document.fonts.load('700 16px "My Custom Font"').catch(function () {});
      }
    }
  }

  /* ---------- selection ---------- */
  function isSel(t, i, pageId) {
    if (!sel || sel.t !== t || sel.i !== (i || 0)) return false;
    if (pageId && sel.pageId !== pageId) return false;
    return true;
  }
  function previewLinkAction(title, rawUrl, newTab, emptyNote) {
    var trimmed = String(rawUrl || '').trim();
    var href = safeUrl(trimmed);
    var hasDest = !!(trimmed && href && href !== '#');
    sheet('Preview: ' + (title || 'Button'), function (body, close) {
      if (!hasDest) {
        body.appendChild(h('p', {
          class: 'note',
          text: emptyNote || 'This button has no link URL yet. Add a URL in the editor panel to make it open a destination.'
        }));
        body.appendChild(sb('Close preview', close, 'primary'));
        return;
      }
      body.appendChild(h('p', {
        class: 'note',
        text: newTab && /^https?:/i.test(href)
          ? 'Visitors who click this button open the link below in a new tab:'
          : 'Visitors who click this button open the link below:'
      }));
      body.appendChild(h('p', {
        class: 'note',
        style: 'word-break:break-all;color:#fff;background:var(--ui-field);border:1px solid var(--ui-line);padding:10px 12px;',
        text: href
      }));
      var openEl = h('a', {
        class: 'sbtn primary',
        href: href,
        text: 'Open link',
        style: 'text-decoration:none;justify-content:center;',
        onclick: function () { setTimeout(close, 50); }
      });
      if (newTab && /^https?:/i.test(href)) {
        openEl.target = '_blank';
        openEl.rel = 'noopener noreferrer';
      }
      body.appendChild(h('div', { class: 'row' },
        openEl,
        sb('Close', close)
      ));
    });
  }
  function previewCardAction(i) {
    var items = (S.work && S.work.items) || [];
    var it = items[i];
    if (!it) return;
    slideIdx = i;
    render();
    renderInspector();
    sheet('Card ' + (i + 1) + ' Preview', function (body, close) {
      if (it.above) body.appendChild(h('p', { class: 'note', style: 'color:#fff;', text: it.above }));
      if (it.image) {
        var img = imgEl(it.image);
        img.style.width = '100%';
        img.style.height = 'auto';
        img.style.display = 'block';
        img.style.border = '1px solid var(--ui-line)';
        body.appendChild(img);
      } else {
        body.appendChild(h('p', { class: 'note', text: 'No picture set for this card yet.' }));
      }
      if (it.below || it.score) {
        body.appendChild(h('p', {
          class: 'note',
          text: [it.below || '', it.score ? ('Rating: ' + it.score) : ''].filter(Boolean).join(' · ')
        }));
      }
      body.appendChild(sb('Close preview', close, 'primary'));
    });
  }
  function previewBlock(t, i, pageId) {
    var pg = pageId ? findCustomPage(pageId) : null;
    if (t === 'project') {
      if (openIdx === i) closeProject();
      else openProject(i);
      return;
    }
    if (t === 'shopItem' || t === 'pageItem') {
      var targetPg = t === 'pageItem' ? pg : (S.shop || DEFAULT.shop);
      var sit = targetPg && targetPg.items && targetPg.items[i];
      if (!sit) return;
      if (sit.openTarget === 'newtab') {
        previewLinkAction(sit.title || 'Card link', sit.url, true);
        return;
      }
      if (shopModalEl && shopModalEl.isConnected && shopModalCtx && shopModalCtx.item === sit) {
        closeShopModal();
      } else {
        openShopModal(sit, targetPg);
      }
      return;
    }
    if (t === 'landCore') {
      var targetScreen = i === 0 ? 'work' : 'network';
      sel = null;
      if (window.__testlabsGo) window.__testlabsGo(targetScreen);
      render();
      renderInspector();
      return;
    }
    if (t === 'landBtn' || t === 'shopBtn' || t === 'pageBtn') {
      var btnArr = t === 'landBtn' ? (S.landing.buttons || [])
        : (t === 'shopBtn' ? (S.shop.buttons || []) : ((pg && pg.buttons) || []));
      var b = btnArr[i];
      if (!b) return;
      var action = b.action || (b.url === '#shop' ? 'shop' : 'link');
      var dir = b.dir || b.anim || (S.shop && S.shop.transitionDir) || 'up';
      if (action === 'page') {
        var pid = b.pageId || (S.customPages && S.customPages[0] && S.customPages[0].id);
        if (pid) {
          sel = null;
          if (window.__testlabsGo) window.__testlabsGo(pid, { dir: dir });
          render();
          renderInspector();
        } else {
          toast('No custom page linked to this button yet.');
        }
        return;
      }
      if (action === 'shop' || action === 'work' || action === 'network' || action === 'choose') {
        sel = null;
        if (window.__testlabsGo) window.__testlabsGo(action, { dir: dir });
        render();
        renderInspector();
        return;
      }
      if (b.openTarget === 'panel') {
        openShopModal({
          title: b.label || 'Preview',
          tag: 'PREVIEW',
          description: '',
          image: b.imageOn !== false && b.image ? b.image : '',
          url: b.url || ''
        });
        return;
      }
      previewLinkAction(b.label || 'Button', b.url, true);
      return;
    }
    if (t === 'workBtn') {
      var wb = (S.workPage.buttons || [])[i];
      if (!wb) return;
      previewLinkAction(wb.label || 'Button', wb.url, true);
      return;
    }
    if (t === 'btn') {
      var nb = S.buttons[i];
      if (!nb) return;
      if (nb.type === 'work') {
        if (panelEl) {
          panelEl.hidden = false;
          revealPanel(panelEl);
        }
        toast('Opens the Work with me section below.');
        return;
      }
      previewLinkAction(nb.label || 'Link', nb.url, true);
      return;
    }
    if (t === 'cta') {
      var c = S.work && S.work.cta;
      if (!c) return;
      previewLinkAction(c.label || 'Button', c.url, true);
      return;
    }
    if (t === 'card') {
      previewCardAction(i);
    }
  }
  function blockBar(t, i, pageId) {
    var fixedOnly = (t === 'landCore' || t === 'cta');
    var pg = pageId ? findCustomPage(pageId) : null;
    var arr = fixedOnly ? []
      : (t === 'btn' ? S.buttons
      : (t === 'workBtn' ? S.workPage.buttons
      : (t === 'landBtn' ? (S.landing.buttons || [])
      : (t === 'shopBtn' ? (S.shop.buttons || [])
      : (t === 'shopItem' ? (S.shop.items || [])
      : (t === 'pageBtn' ? ((pg && pg.buttons) || [])
      : (t === 'pageItem' ? ((pg && pg.items) || [])
      : (t === 'project' ? ensureProjects().items : S.work.items))))))));
    function b(name, label, fn, off) {
      var el = h('button', { class: 'bb', type: 'button', 'aria-label': label, title: label, onclick: function (e) { e.stopPropagation(); fn(); } }, icon(name, 16));
      el.disabled = !!off;
      return el;
    }
    var prevLabel = (t === 'project') ? 'Preview this project'
      : ((t === 'shopItem' || t === 'pageItem') ? 'Preview this card'
      : 'Preview what this button does');
    if (fixedOnly) {
      return h('div', { class: 'blkbar blkbar-fixed' },
        b('eye', prevLabel, function () { previewBlock(t, i, pageId); }));
    }
    return h('div', { class: 'blkbar' },
      b('eye', prevLabel, function () { previewBlock(t, i, pageId); }),
      b('up', 'Move up', function () { swap(arr, i, -1); }, i <= 0),
      b('down', 'Move down', function () { swap(arr, i, 1); }, i >= arr.length - 1),
      b('copy', 'Duplicate', function () { dup(arr, i); }),
      b('trash', 'Delete', function () { del(arr, i); }));
  }
  function wrap(t, i, label, el, fit, extra) {
    if (!editing) return el;
    var pageId = extra && extra.pageId;
    var on = isSel(t, i, pageId);
    var w = h('div', { class: 'blk t-' + t + (fit ? ' fit' : '') + (on ? ' sel' : ''), 'data-label': label });
    w.appendChild(el);
    if (on && (t === 'btn' || t === 'workBtn' || t === 'landBtn' || t === 'landCore' || t === 'shopBtn' || t === 'shopItem' || t === 'pageBtn' || t === 'pageItem' || t === 'card' || t === 'project' || t === 'cta')) {
      w.appendChild(blockBar(t, i, pageId));
    }
    w.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); select(t, i, extra); });
    return w;
  }
  function select(t, i, extra) {
    if (!t && !sel) return;
    sel = t ? Object.assign({ t: t, i: i || 0 }, extra || {}) : null;
    if (t === 'card') slideIdx = i || 0;
    /* bring the panel you are editing to the front, so the in-place
       "+ Add button" of that screen is actually on screen */
    if (editing && window.__testlabsGo) {
      if (t === 'screenWork' || t === 'project' || t === 'workBtn') window.__testlabsGo('work');
      else if (t === 'screenChoose' || t === 'landBtn' || t === 'landCore') window.__testlabsGo('choose');
      else if (t === 'screenShop' || t === 'shopBtn' || t === 'shopItem') window.__testlabsGo('shop');
      else if ((t === 'customPage' || t === 'pageBtn' || t === 'pageItem') && sel && sel.pageId) window.__testlabsGo(sel.pageId);
      else if (t && t !== 'overall') window.__testlabsGo('network');
    }
    render();
    renderInspector();
    if (sel) requestAnimationFrame(reveal);
  }
  /* The page scrolls inside its own panel, so use the active view container. */
  function scrollBox() {
    var cv = window.__testlabsCurrentView ? window.__testlabsCurrentView() : 'network';
    var v = document.getElementById('view-' + cv) || document.getElementById('view-network');
    return (v && v.querySelector(':scope > .view-scroll')) || v || document.documentElement;
  }
  function reveal() {
    var el = document.querySelector('#stage .blk.sel');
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
    sel = sel ? Object.assign({}, sel, { i: i + 1 }) : { t: 'btn', i: i + 1 };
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
        a.addEventListener('click', function (e) { e.preventDefault(); });
      }
      return a;
    }

    var groupEl, a;

    if (layout === 'tiles') {
      host.appendChild(metalLayers());
      groupEl = h('div', { class: 'cl-tiles' });
      groupEl.appendChild(wrap('screenChoose', 0, 'Main screen brand', h('p', { class: 'cl-brand', text: C.brand || '' })));
      [['work', '#work', 0], ['network', '#network', 1]].forEach(function (p) {
        var c = C[p[0]];
        a = pick(p[1], 'cl-tile' + (p[0] === 'network' ? ' r' : ''));
        a.appendChild(h('b', { text: c.label || '' }));
        a.appendChild(h('span', { text: c.note || '' }));
        groupEl.appendChild(wrap('landCore', p[2], 'Card: ' + short(c.label || p[0], 16), a));
      });
      host.appendChild(groupEl);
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
      groupEl = h('div', { class: 'cl-posters' });
      [['work', '#work', 'l', 0], ['network', '#network', 'r', 1]].forEach(function (p) {
        var c = C[p[0]];
        a = pick(p[1], 'cl-poster ' + p[2]);
        if (c.image) a.appendChild(h('img', { src: imgSrc(c.image), alt: '' }));
        a.appendChild(h('b', { text: c.label || '' }));
        a.appendChild(h('i', { text: c.note || '' }));
        groupEl.appendChild(wrap('landCore', p[3], 'Card: ' + short(c.label || p[0], 16), a));
      });
      host.appendChild(groupEl);
      return;
    }

    host.appendChild(metalLayers());
    groupEl = h('div', { class: 'cl-index' });
    groupEl.appendChild(wrap('screenChoose', 0, 'Main screen brand', h('h1', { class: 'cl-word', text: C.brand || '' })));
    [['work', '#work', 0], ['network', '#network', 1]].forEach(function (p) {
      var c = C[p[0]];
      a = pick(p[1], 'cl-row' + (p[0] === 'network' ? ' r' : ''));
      a.appendChild(h('b', { text: c.label || '' }));
      a.appendChild(h('span', { text: c.note || '' }));
      groupEl.appendChild(wrap('landCore', p[2], 'Card: ' + short(c.label || p[0], 16), a));
    });
    host.appendChild(groupEl);
  }

  /* ---------- the landing screen (Cards layout) ---------- */
  /* Track live mouse vs touch pointer: phones without a mouse stay touch-only,
     while tablets connected to a mouse/trackpad dynamically keep hover, left/right resize, parallax & cursor. */
  var HAS_TOUCH_PRIMARY = !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
  var HAS_FINE_PTR = !HAS_TOUCH_PRIMARY && !!(window.matchMedia && window.matchMedia('(pointer: fine)').matches);
  var HAS_ANY_FINE = !!(window.matchMedia && window.matchMedia('(any-pointer: fine), (pointer: fine), (any-hover: hover), (hover: hover)').matches);
  if (HAS_FINE_PTR) {
    root.classList.add('ptr-mouse');
    root.classList.remove('ptr-touch');
  } else {
    root.classList.add('ptr-touch');
    root.classList.remove('ptr-mouse');
  }
  function setPointerMode(mode) {
    if (mode === 'mouse') {
      root.classList.add('ptr-mouse');
      root.classList.remove('ptr-touch');
    } else {
      root.classList.add('ptr-touch');
      root.classList.remove('ptr-mouse');
      if (gCur) gCur.classList.remove('is-pos');
      if (gTxt) gTxt.classList.remove('is-pos');
    }
  }
  function canUseHoverPhysics(e) {
    if (e && e.pointerType === 'touch') return false;
    if (e && e.pointerType === 'mouse') return true;
    if (HAS_TOUCH_PRIMARY) return false;
    if (window.innerWidth <= 760 && !HAS_ANY_FINE) return false;
    return true;
  }

  function ldFlag(LD, name, dflt) {
    if (LD.effects && typeof LD.effects[name] === 'boolean') return LD.effects[name];
    if (typeof LD[name] === 'boolean') return LD[name];
    return dflt;
  }

  function addMainButtonAndPage(label) {
    var LD = S.landing || DEFAULT.landing;
    if (!Array.isArray(LD.buttons)) LD.buttons = [];
    var pg = createCustomPage(label || '');
    var idxStr = ('0' + ((LD.cards || []).length + LD.buttons.length + 1)).slice(-2);
    LD.buttons.push({
      id: uid(),
      label: pg.title,
      caption: 'Explore page',
      index: idxStr,
      action: 'page',
      pageId: pg.id,
      placement: 'below',
      dir: 'down',
      anim: 'down',
      url: '',
      openTarget: 'panel',
      bg: '',
      fg: '',
      border: '',
      image: '',
      imageOn: false,
      imageOpacity: 100,
      cursorOn: true,
      cursorText: 'OPEN',
      cursorStyle: 'invert'
    });
    return LD.buttons.length - 1;
  }

  function makeHopTitle(tag, cls, text) {
    var el = h(tag, { class: cls });
    String(text || '').split('').forEach(function (ch, j) {
      var gi = h('i', { text: ch === ' ' ? '\u00a0' : ch });
      gi.style.setProperty('--i', j);
      el.appendChild(gi);
    });
    return el;
  }

  function landingEl() {
    var LD = S.landing || DEFAULT.landing;
    var LE = LD.effects || DEFAULT.landing.effects;
    var showTicker = ldFlag(LD, 'ticker', true);
    var tickerEverywhere = ldFlag(LD, 'tickerEverywhere', false);
    var box = h('div', {
      class: 'land' + (showTicker ? '' : ' no-tick'),
      'data-phone-preset': ldPhonePreset(LD)
    });

    var brandEl = h('span', { class: 'ld-brand', text: LD.brand || 'Testlabs' });
    if (!editing) {
      brandEl.addEventListener('click', handleFooterTap);
    }

    var topEl = h('header', { class: 'ld-top' },
      brandEl,
      h('small', { class: 'ld-meta' },
        h('span', { class: 'ld-status' }, h('i', { class: 'ld-dot' }), LD.status || ''),
        LD.showClock === false ? null : h('span', { class: 'ld-clk', text: formatGlobalTime() })));
    box.appendChild(wrap('screenChoose', 0, 'Main screen bar', topEl));

    var coreCards = (LD.cards || []);
    var extraBtns = (LD.buttons || []).map(function (b, k) {
      return { btn: b, btnIndex: k };
    }).filter(function (entry) {
      return entry.btn && (entry.btn.label || editing);
    });

    var aboveBtns = extraBtns.filter(function (entry) { return entry.btn.placement === 'above'; });
    var belowBtns = extraBtns.filter(function (entry) { return entry.btn.placement !== 'above'; });
    var hasExtra = extraBtns.length > 0;
    var gridCls = 'ld-grid' + (hasExtra ? ' has-extra' : '');
    var grid = h('div', { class: gridCls });

    var growFr = Math.max(1, Math.min(3, Number(LE.hoverGrow) || 1.3)) + 'fr';
    var shrinkFr = Math.max(0.3, Math.min(1, Number(LE.hoverShrink) || 0.85)) + 'fr';

    function focusRowTrack(rowEl, colIdx, isPair) {
      if (!rowEl || !isPair) return;
      rowEl.style.setProperty('--row-cols', colIdx === 0 ? (growFr + ' ' + shrinkFr) : (shrinkFr + ' ' + growFr));
    }
    function resetRowTrack(rowEl, isPair) {
      if (!rowEl) return;
      rowEl.style.setProperty('--row-cols', isPair ? '1fr 1fr' : '1fr');
    }

    var cursorOn = ldFlag(LD, 'customCursor', true);
    if (cursorOn && coreCards.every(function (c) { return c.cursorOn !== false; })) {
      grid.setAttribute('data-cursor', 'invert');
      grid.setAttribute('data-cursor-label', LD.cursorCardLabel || LD.cursorLabel || 'GO');
    }

    function attachCardPhysics(cardEl, rowEl, colIdx, isPair, targetView) {
      cardEl.addEventListener('pointerenter', function (e) {
        if (targetView) prepareViewMedia(targetView);
        if (!canUseHoverPhysics(e)) return;
        setPointerMode('mouse');
        if (isPair) focusRowTrack(rowEl, colIdx, true);
      });
      cardEl.addEventListener('pointerleave', function () {
        if (isPair) resetRowTrack(rowEl, true);
        cardEl.style.setProperty('--mx', 0);
        cardEl.style.setProperty('--my', 0);
      });
      cardEl.addEventListener('pointermove', function (e) {
        if (!canUseHoverPhysics(e)) return;
        setPointerMode('mouse');
        if (isPair) focusRowTrack(rowEl, colIdx, true);
        var r = cardEl.getBoundingClientRect();
        if (!r.width || !r.height) return;
        cardEl.style.setProperty('--mx', ((e.clientX - r.left) / r.width - 0.5) * 2);
        cardEl.style.setProperty('--my', ((e.clientY - r.top) / r.height - 0.5) * 2);
      });
      cardEl.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          var cardsList = Array.prototype.slice.call(grid.querySelectorAll('.ld-card'));
          if (!cardsList.length) return;
          var curIdx = cardsList.indexOf(cardEl);
          var next = cardsList[(curIdx + (e.key === 'ArrowRight' ? 1 : cardsList.length - 1)) % cardsList.length];
          if (next) next.focus();
        }
      });
      cardEl.addEventListener('focus', function () {
        if (targetView) prepareViewMedia(targetView);
        if (isPair && (window.innerWidth > 760 || HAS_ANY_FINE)) focusRowTrack(rowEl, colIdx, true);
      });
      cardEl.addEventListener('blur', function () {
        if (isPair) resetRowTrack(rowEl, true);
      });
    }

    var eagerLanding = !shouldDeferViewMedia('choose');

    function appendExtraGroup(list, orderOffset) {
      for (var rStart = 0; rStart < list.length; rStart += 2) {
        var pairSlice = list.slice(rStart, rStart + 2);
        var isPairRow = pairSlice.length === 2;
        var rowEl = h('div', {
          class: 'ld-row ld-row-extra ' + (isPairRow ? 'ld-row-pair' : 'ld-row-single')
        });
        rowEl.style.setProperty('--row-cols', isPairRow ? '1fr 1fr' : '1fr');

        pairSlice.forEach(function (entry, colIdx) {
          var b = entry.btn;
          var k = entry.btnIndex;
          var displayOrder = orderOffset + rStart + colIdx;
          var posIdx = coreCards.length + displayOrder;
          var isFullSpan = !isPairRow;

          var action = b.action || (b.url === '#shop' ? 'shop' : 'link');
          var targetView = action === 'page' && b.pageId ? b.pageId : action;
          var isNavView = (action === 'shop' || action === 'work' || action === 'network' || action === 'choose' || action === 'page');
          var href = isNavView
            ? (targetView === 'choose' ? '#' : '#' + targetView)
            : safeUrl(b.url || '#');

          var hasCardImg = !!(b.image && b.imageOn !== false);
          var card = h('a', {
            class: 'ld-card extra ' + (isFullSpan ? 'is-full' : ('is-pair ' + (colIdx === 0 ? 'l' : 'r'))),
            href: href,
            'data-action': action,
            'data-has-img': hasCardImg ? '1' : '0',
            'data-text-pos': b.textPos || 'bottom-left',
            'aria-label': (b.label || 'Page') + (b.caption ? ', ' + b.caption : '')
          });
          card.style.setProperty('--ci', String(posIdx));
          if (hv(b.bg)) card.style.setProperty('--card-bg', b.bg);
          if (hv(b.fg)) card.style.setProperty('--card-fg', b.fg);
          if (hv(b.border)) card.style.setProperty('--card-border', b.border);

          if (hasCardImg) {
            var bOp = Math.max(0, Math.min(100, b.imageOpacity == null ? 100 : Number(b.imageOpacity))) / 100;
            var bUrl = /^https?:|^\//i.test(b.image) ? b.image : imgSrc(b.image);
            var bImg = h('img', { class: 'ld-metal', alt: '' });
            bImg.decoding = 'async';
            if (eagerLanding) {
              bImg.loading = 'eager';
              bImg.fetchPriority = 'high';
              bImg.src = bUrl;
            } else {
              bImg.loading = 'lazy';
              bImg.fetchPriority = 'low';
              bImg.setAttribute('data-defer-src', bUrl);
            }
            bImg.style.setProperty('--ld-img-op', String(bOp));
            card.appendChild(bImg);
          }

          if (cursorOn && b.cursorOn !== false) {
            card.setAttribute('data-cursor', b.cursorStyle || 'invert');
            card.setAttribute('data-cursor-label', b.cursorText || (action === 'shop' ? 'SHOP' : (LD.cursorLabel || 'GO')));
          }

          var idxLabel = b.index || ('0' + (posIdx + 1)).slice(-2);
          var hasIdx = !!String(idxLabel || '').trim();
          var capLabel = b.caption !== undefined ? b.caption : (action === 'shop' ? 'Products, drops' : '');
          if (!hasIdx) card.setAttribute('data-no-idx', '1');
          card.appendChild(h('span', { class: 'ld-idx', text: hasIdx ? idxLabel : '' }));
          card.appendChild(h('span', { class: 'ld-arr', 'aria-hidden': 'true' }, icon('arrow', 24)));
          var ttl = makeHopTitle('span', 'ld-ttl', b.label || 'New Page');
          card.appendChild(h('span', { class: 'ld-bar' }, ttl, capLabel ? h('span', { class: 'ld-cap', text: capLabel }) : null));

          attachCardPhysics(card, rowEl, colIdx, isPairRow, isNavView ? targetView : '');
          wireActionButton(card, b, LD);
          var node = wrap('landBtn', k, 'Card: ' + short(b.label, 16), card);
          if (node !== card && node.classList) {
            node.classList.add('ld-extra-blk');
            node.classList.add(isFullSpan ? 'ld-extra-full' : 'ld-extra-pair');
          }
          rowEl.appendChild(node);
        });

        grid.appendChild(rowEl);
      }
    }

    appendExtraGroup(aboveBtns, 0);

    if (coreCards.length) {
      var corePair = coreCards.length > 1;
      var coreRow = h('div', {
        class: 'ld-row ld-row-core ' + (corePair ? 'ld-row-pair' : 'ld-row-single')
      });
      coreRow.style.setProperty('--row-cols', corePair ? '1fr 1fr' : '1fr');

      coreCards.forEach(function (c, k) {
        var coreTarget = k === 0 ? 'work' : 'network';
        var card = h('a', {
          class: 'ld-card ' + (k === 0 ? 'l' : 'r'),
          href: '#' + coreTarget,
          'data-text-pos': c.textPos || 'bottom-left',
          'aria-label': (c.title || '') + (c.caption ? ', ' + c.caption : '')
        });
        if (hv(c.bg)) card.style.setProperty('--card-bg', c.bg);
        if (hv(c.fg)) card.style.setProperty('--card-fg', c.fg);
        if (hv(c.border)) card.style.setProperty('--card-border', c.border);
        var pic = c.image || (k === 0 ? S.choose.work.image : S.choose.network.image);
        if (pic) {
          var miUrl = imgSrc(pic);
          var mi = h('img', { class: 'ld-metal', alt: '' });
          mi.decoding = 'async';
          if (eagerLanding) {
            mi.loading = 'eager';
            mi.fetchPriority = 'high';
            mi.src = miUrl;
          } else {
            mi.loading = 'lazy';
            mi.fetchPriority = 'low';
            mi.setAttribute('data-defer-src', miUrl);
          }
          if (c.imagePosition) mi.style.objectPosition = c.imagePosition;
          card.appendChild(mi);
        }
        if (cursorOn && c.cursorOn !== false) {
          card.setAttribute('data-cursor', c.cursorStyle || 'invert');
          card.setAttribute('data-cursor-label', c.cursorText || LD.cursorCardLabel || LD.cursorLabel || 'GO');
        }
        card.appendChild(h('span', { class: 'ld-idx', text: c.index || (k === 0 ? '01' : '02') }));
        card.appendChild(h('span', { class: 'ld-arr', 'aria-hidden': 'true' }, icon('arrow', 24)));
        var ttl = makeHopTitle('span', 'ld-ttl', c.title || '');
        card.appendChild(h('span', { class: 'ld-bar' }, ttl, h('span', { class: 'ld-cap', text: c.caption || '' })));

        attachCardPhysics(card, coreRow, k, corePair, coreTarget);
        card.addEventListener('click', function (e) {
          e.preventDefault();
          if (editing) return;
          if (window.__testlabsGo) window.__testlabsGo(coreTarget);
        });
        var defCoreTitle = k === 0 ? 'Work' : 'Network';
        coreRow.appendChild(wrap('landCore', k, 'Card: ' + short(c.title || defCoreTitle, 16), card));
      });

      grid.appendChild(coreRow);
    }

    appendExtraGroup(belowBtns, aboveBtns.length);

    var mainWrap = h('main', { class: 'ld-main' }, grid);
    if (editing) {
      mainWrap.appendChild(h('div', { class: 'ld-edit-actions' },
        h('button', {
          class: 'addb', type: 'button', text: '+ Add button / page',
          onclick: function () {
            var newBtnIdx = addMainButtonAndPage();
            changed();
            select('landBtn', newBtnIdx);
          }
        })));
    }

    box.appendChild(mainWrap);
    if (showTicker && !tickerEverywhere) {
      var tickRun = h('div', { class: 'ld-run', text: buildTickerLine(LD) });
      setTickerAnimation(tickRun, LD);
      box.appendChild(h('div', { class: 'ld-tick', 'aria-hidden': 'true' }, tickRun));
    }
    return box;
  }

  /* ---------- Page 2 (THE SHOP) modal & actions ---------- */
  var shopModalEl = null;
  var shopModalCtx = null;
  var shopModalCleanups = [];
  var embedAspectCache = {};

  function clampModalScalePct(v, minP, maxP) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return 100;
    return Math.max(minP, Math.min(maxP, Math.round(n)));
  }

  function resolveShopModalScales(item, pageCfg) {
    var pg = pageCfg || (S && S.shop) || DEFAULT.shop;
    var useOwn = !!(item && item.customModalScale);
    var dPct = clampModalScalePct(useOwn ? (item.modalScaleDesk || pg.modalScaleDesk || 100) : (pg.modalScaleDesk || 100), 60, 160);
    var pPct = clampModalScalePct(useOwn ? (item.modalScalePhone || pg.modalScalePhone || 100) : (pg.modalScalePhone || 100), 60, 140);
    return { deskPct: dPct, phonePct: pPct, desk: dPct / 100, phone: pPct / 100 };
  }

  function applyShopModalThemeAndScale(back, dlg, item, pageCfg) {
    if (!dlg) return;
    var sc = resolveShopModalScales(item, pageCfg);
    dlg.style.setProperty('--sm-scale-desk', String(sc.desk));
    dlg.style.setProperty('--sm-scale-mob', String(sc.phone));
    if (back) {
      back.style.setProperty('--sm-scale-desk', String(sc.desk));
      back.style.setProperty('--sm-scale-mob', String(sc.phone));
    }
    var mc = (item && item.modalColors && typeof item.modalColors === 'object') ? item.modalColors : {};
    var map = {
      bg: '--sm-bg',
      mediaBg: '--sm-media-bg',
      panelBg: '--sm-panel',
      buyBg: '--sm-buy-bg',
      fg: '--sm-fg',
      title: '--sm-title',
      desc: '--sm-desc',
      muted: '--sm-muted',
      line: '--sm-line',
      ctaBg: '--sm-cta-bg',
      ctaFg: '--sm-cta-fg',
      ctaBorder: '--sm-cta-border',
      linkBg: '--sm-link-bg'
    };
    Object.keys(map).forEach(function (k) {
      if (hv(mc[k])) dlg.style.setProperty(map[k], mc[k]);
      else dlg.style.removeProperty(map[k]);
    });
  }

  function syncShopPreviewBtns() {
    var btns = document.querySelectorAll('[data-shop-preview-btn]');
    if (!btns.length) return;
    var activeItem = (shopModalEl && shopModalEl.isConnected && shopModalCtx) ? shopModalCtx.item : null;
    Array.prototype.forEach.call(btns, function (btn) {
      var targetId = btn.getAttribute('data-shop-preview-btn') || '';
      var isSame = !!(activeItem && (targetId ? activeItem.id === targetId : !activeItem.id));
      btn.textContent = isSame ? 'Close preview' : 'Preview popup';
    });
  }

  function shopModalSnapshot(item, pageCfg) {
    return JSON.stringify({
      title: item && item.title || '',
      label: item && item.label || '',
      tag: item && item.tag || '',
      description: item && item.description || '',
      image: item && item.image || '',
      media: item && item.media || [],
      url: item && item.url || '',
      ctaLabel: item && item.ctaLabel || '',
      ctaStyle: item && item.ctaStyle || '',
      primaryTarget: item && item.primaryTarget || '',
      hidePrimaryBtn: !!(item && item.hidePrimaryBtn),
      buttons: item && item.buttons || [],
      links: item && item.links || [],
      modalColors: item && item.modalColors || {},
      pendingKeys: Object.keys(pending)
    });
  }

  function syncOpenShopModal() {
    if (!shopModalEl || !shopModalEl.isConnected || !shopModalCtx) return;
    var dlg = shopModalEl.querySelector('.shop-modal');
    applyShopModalThemeAndScale(shopModalEl, dlg, shopModalCtx.item, shopModalCtx.pageCfg);
    if (shopModalCtx.fitAllMedia) requestAnimationFrame(shopModalCtx.fitAllMedia);
    var nextKey = shopModalSnapshot(shopModalCtx.item, shopModalCtx.pageCfg);
    if (nextKey !== shopModalCtx.key) {
      openShopModal(shopModalCtx.item, shopModalCtx.pageCfg, { slideIdx: shopModalCtx.slideIdx || 0 });
    }
  }

  function closeShopModal() {
    while (shopModalCleanups.length) {
      try { (shopModalCleanups.pop())(); } catch (e) {}
    }
    if (shopModalEl && shopModalEl.parentNode) shopModalEl.remove();
    shopModalEl = null;
    shopModalCtx = null;
    syncShopPreviewBtns();
  }

  function parseAspectValue(val) {
    if (typeof val === 'number') return (val > 0 && isFinite(val)) ? val : 0;
    if (!val) return 0;
    var s = String(val).trim();
    if (!s) return 0;
    var pair = s.match(/^(\d+(?:\.\d+)?)\s*[:\/x\u00d7]\s*(\d+(?:\.\d+)?)$/i);
    if (pair) {
      var a = Number(pair[1]), b = Number(pair[2]);
      return (a > 0 && b > 0) ? (a / b) : 0;
    }
    var n = Number(s);
    return (n > 0 && isFinite(n)) ? n : 0;
  }

  function safeEmbedHttpUrl(raw) {
    if (!raw || typeof raw !== 'string') return '';
    var clean = raw.trim().replace(/&amp;/gi, '&');
    if (!clean) return '';
    if (clean.indexOf('//') === 0) clean = 'https:' + clean;
    try {
      var parsed = new URL(clean);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
    } catch (e) {}
    return '';
  }

  function isDirectImageUrl(u) {
    var s = String(u || '').trim();
    return /^data:image\//i.test(s) || /\.(png|jpe?g|gif|webp|avif|bmp|svg)(\?|#|$)/i.test(s);
  }

  function isDirectVideoUrl(u) {
    var s = String(u || '').trim();
    return /^data:video\//i.test(s) || /^blob:/i.test(s) || /^videos\//i.test(s) || /\.(mp4|webm|ogv|mov|m4v)(\?|#|$)/i.test(s);
  }

  function parseEmbedDims(str) {
    if (!str || typeof str !== 'string') return 0;
    var wM = str.match(/\bwidth\s*=\s*["']?(\d+(?:\.\d+)?)(?:px)?["']?/i);
    var hM = str.match(/\bheight\s*=\s*["']?(\d+(?:\.\d+)?)(?:px)?["']?/i);
    if (wM && hM) {
      var w = Number(wM[1]), h = Number(hM[1]);
      if (w > 0 && h > 0) return w / h;
    }
    return 0;
  }

  function extractMediaAspect(m) {
    if (!m || typeof m !== 'object') return 0;
    var direct = parseAspectValue(m.aspect || m.aspectRatio);
    if (direct > 0) return direct;
    var fromHtml = parseEmbedDims(m.url) || parseEmbedDims(m.html) || parseEmbedDims(m.src);
    if (fromHtml > 0) return fromHtml;
    var anyUrl = String(m.url || m.src || m.embed || '');
    if (/youtube\.com\/shorts\//i.test(anyUrl)) return 9 / 16;
    var emb = embedSrc(m.embed || m.src || m.url || '', m.type === 'video' || !!m.embed);
    if (emb && embedAspectCache[emb] > 0) return embedAspectCache[emb];
    return 0;
  }

  function formatEmbedIframeSrc(emb) {
    if (!emb) return '';
    if (/^https?:\/\/player\.vimeo\.com\/video\/\d+/i.test(emb) && !/[?&]transparent=/i.test(emb)) {
      return emb + (emb.indexOf('?') >= 0 ? '&' : '?') + 'transparent=0';
    }
    return emb;
  }

  function resolveEmbedAspectAsync(emb, rawUrl) {
    if (!emb) return Promise.resolve(0);
    if (embedAspectCache[emb] > 0) return Promise.resolve(embedAspectCache[emb]);
    var vm = emb.match(/player\.vimeo\.com\/video\/(\d+)/i);
    if (vm) {
      var target = (rawUrl && /vimeo\.com\//i.test(rawUrl) && !/<iframe/i.test(rawUrl))
        ? rawUrl
        : ('https://vimeo.com/' + vm[1]);
      return fetch('https://vimeo.com/api/oembed.json?url=' + encodeURIComponent(target) + '&dnt=1')
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          var ar = (j && j.width > 0 && j.height > 0) ? (j.width / j.height) : 0;
          if (ar > 0) embedAspectCache[emb] = ar;
          return ar;
        })
        .catch(function () { return 0; });
    }
    var yt = emb.match(/youtube\.com\/embed\/([\w-]{6,})/i);
    if (yt) {
      return fetch('https://www.youtube.com/oembed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + yt[1]) + '&format=json')
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          var ar = (j && j.width > 0 && j.height > 0) ? (j.width / j.height) : 0;
          if (ar > 0) embedAspectCache[emb] = ar;
          return ar;
        })
        .catch(function () { return 0; });
    }
    return Promise.resolve(0);
  }

  function shopMediaList(item) {
    var out = [], seen = {};
    function add(m) {
      if (!m || !m.src) return;
      var raw = String(m.src).trim();
      if (!raw) return;
      var key = embedSrc(raw) || raw;
      if (seen[key]) return;
      seen[key] = 1;
      out.push(m);
    }
    if (item && item.image) add({ src: item.image });
    (Array.isArray(item && item.media) ? item.media : []).forEach(add);
    return out;
  }

  function openShopModal(item, pageCfg, opts) {
    closeShopModal();
    item = item || {};
    pageCfg = pageCfg || (S && S.shop) || DEFAULT.shop;
    opts = opts || {};
    var titleText = item.title || item.label || 'THE SHOP';
    var mediaItems = shopMediaList(item);
    var hasMedia = mediaItems.length > 0;
    var rawUrl = (item.url || '').trim();
    var primaryHref = rawUrl ? safeUrl(rawUrl) : '#';
    var hasPrimaryUrl = !!(rawUrl && primaryHref !== '#');
    var showPrimaryBtn = !item.hidePrimaryBtn && (!!(item.ctaLabel || '').trim() || hasPrimaryUrl);
    var extraBtns = (Array.isArray(item.buttons) ? item.buttons : []).filter(function (b) {
      return b && ((b.label || '').trim() || (b.url || '').trim());
    });
    var itemLinks = (Array.isArray(item.links) ? item.links : []).filter(function (lk) {
      return lk && ((lk.label || '').trim() || (lk.url || '').trim());
    });

    var back = h('div', { class: 'shop-modal-back open', role: 'presentation' });
    var dlg = h('div', {
      class: 'shop-modal' + (hasMedia ? '' : ' no-media'),
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': titleText
    });
    applyShopModalThemeAndScale(back, dlg, item, pageCfg);

    var closeBtn = h('button', { class: 'shop-modal-close', type: 'button', 'aria-label': 'Close', onclick: closeShopModal }, icon('close', 20));
    dlg.appendChild(closeBtn);

    var grid = h('div', { class: 'shop-modal-grid' });
    var ctxObj = {
      item: item,
      pageCfg: pageCfg,
      slideIdx: Number(opts.slideIdx) || 0,
      fitAllMedia: null,
      key: shopModalSnapshot(item, pageCfg)
    };

    if (hasMedia) {
      var left = h('div', { class: 'shop-modal-left' });
      var stage = h('div', { class: 'shop-modal-stage' });
      var track = h('div', { class: 'shop-modal-track' });
      var slides = [];
      var fitTasks = [];

      function fitMediaElement(sl, media, natW, natH) {
        if (!sl || !media || !natW || !natH) return;
        var sw = sl.clientWidth, sh = sl.clientHeight;
        var stageAR = (sw > 0 && sh > 0) ? (sw / sh) : 1;
        var natAR = natW / natH;
        media.style.objectFit = Math.abs(natAR - stageAR) <= 0.04 ? 'cover' : 'contain';
      }

      function fitEmbedBox(sl, box, ar) {
        if (!sl || !box) return;
        var ratio = (ar > 0 && isFinite(ar)) ? ar : 1;
        box.style.setProperty('--shop-vid-ar', String(ratio));
        var sw = sl.clientWidth, sh = sl.clientHeight;
        var stageAR = (sw > 0 && sh > 0) ? (sw / sh) : 1;
        if (Math.abs(ratio - stageAR) <= 0.025) {
          box.style.width = '100%';
          box.style.height = '100%';
        } else if (ratio > stageAR) {
          box.style.width = '100%';
          box.style.height = 'auto';
        } else {
          box.style.width = 'auto';
          box.style.height = '100%';
        }
      }

      function fitAllMedia() {
        fitTasks.forEach(function (fn) { fn(); });
      }
      ctxObj.fitAllMedia = fitAllMedia;

      var initIdx = Math.max(0, Math.min(mediaItems.length - 1, Number(opts.slideIdx) || 0));

      function ensureShopSlideLoaded(k) {
        var sl = slides[k];
        if (!sl) return;
        var im = sl.querySelector('img');
        if (im && !im.getAttribute('src')) {
          var iSrc = im.getAttribute('data-src');
          if (iSrc) {
            im.decoding = 'async';
            im.src = iSrc;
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
        var embIf = sl.querySelector('iframe');
        if (embIf && embIf.getAttribute('src') === 'about:blank') {
          var eSrc = embIf.getAttribute('data-src');
          if (eSrc) embIf.setAttribute('src', eSrc);
        }
      }

      function hydrateAdjacentShopImages(activeK) {
        if (!slides.length) return;
        [activeK - 1, activeK + 1].forEach(function (k) {
          if (k < 0 || k >= slides.length) return;
          var sl = slides[k];
          var im = sl && sl.querySelector('img');
          if (im && !im.getAttribute('src')) {
            var iSrc = im.getAttribute('data-src');
            if (iSrc) {
              im.decoding = 'async';
              im.src = iSrc;
              im.removeAttribute('data-src');
            }
          }
        });
      }

      mediaItems.forEach(function (m, mIdx) {
        var isInit = mIdx === initIdx;
        var sl = h('div', { class: 'shop-modal-slide' });
        var explicitEmb = m.embed ? safeEmbedHttpUrl(m.embed) : '';
        var emb = !isDirectVideoUrl(m.src)
          ? (explicitEmb || embedSrc(m.src || m.url || '', m.type === 'video'))
          : '';
        if (emb) {
          var knownAR = extractMediaAspect(m);
          var fmtEmb = formatEmbedIframeSrc(emb);
          var iframeEl = h('iframe', {
            src: isInit ? fmtEmb : 'about:blank',
            'data-src': fmtEmb,
            title: titleText + ' video',
            allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media',
            allowfullscreen: 'allowfullscreen',
            referrerpolicy: 'strict-origin-when-cross-origin'
          });
          var embBox = h('div', { class: 'shop-modal-embed' }, iframeEl);
          var curAR = knownAR || 1;
          var fitFn = function () { fitEmbedBox(sl, embBox, curAR); };
          fitTasks.push(fitFn);
          fitFn();

          if (!knownAR) {
            resolveEmbedAspectAsync(emb, m.url || m.src).then(function (resolvedAR) {
              if (resolvedAR > 0 && back.isConnected) {
                curAR = resolvedAR;
                fitFn();
              }
            });
            if (/player\.vimeo\.com\/video\//i.test(emb)) {
              var vw = 0, vh = 0;
              var reqDims = function () {
                try {
                  if (iframeEl.contentWindow) {
                    iframeEl.contentWindow.postMessage(JSON.stringify({ method: 'getVideoWidth' }), '*');
                    iframeEl.contentWindow.postMessage(JSON.stringify({ method: 'getVideoHeight' }), '*');
                  }
                } catch (e) {}
              };
              var onMsg = function (ev) {
                if (!back.isConnected || !ev || ev.source !== iframeEl.contentWindow) return;
                var msg = ev.data;
                if (typeof msg === 'string') {
                  try { msg = JSON.parse(msg); } catch (e) { return; }
                }
                if (!msg || typeof msg !== 'object') return;
                if (msg.event === 'ready') reqDims();
                if (msg.method === 'getVideoWidth' && Number(msg.value) > 0) vw = Number(msg.value);
                if (msg.method === 'getVideoHeight' && Number(msg.value) > 0) vh = Number(msg.value);
                if (vw > 0 && vh > 0) {
                  curAR = vw / vh;
                  embedAspectCache[emb] = curAR;
                  fitFn();
                }
              };
              window.addEventListener('message', onMsg);
              iframeEl.addEventListener('load', reqDims);
              shopModalCleanups.push(function () { window.removeEventListener('message', onMsg); });
            }
          }
          sl.appendChild(embBox);
        } else if (m.type === 'video' || isDirectVideoUrl(m.src)) {
          var vidEl = videoEl(m.src, null, extractMediaAspect(m));
          if (!isInit) {
            var vRaw = vidEl.getAttribute('src');
            if (vRaw) {
              vidEl.setAttribute('data-src', vRaw);
              vidEl.removeAttribute('src');
            }
            vidEl.preload = 'none';
          }
          var fitVid = function () {
            if (vidEl.videoWidth > 0 && vidEl.videoHeight > 0) {
              vidEl.style.aspectRatio = vidEl.videoWidth + ' / ' + vidEl.videoHeight;
              fitMediaElement(sl, vidEl, vidEl.videoWidth, vidEl.videoHeight);
            }
          };
          vidEl.addEventListener('loadedmetadata', fitVid);
          fitTasks.push(fitVid);
          sl.appendChild(vidEl);
        } else if (isGalleryFileEntry(m) || isGalleryAudioEntry(m)) {
          var isAud = isGalleryAudioEntry(m);
          var fName = m.name || (String(m.src || '').split('/').pop() || 'file').split('?')[0];
          var fExt = (m.ext || extensionOfFile(fName) || (isAud ? 'AUDIO' : 'FILE')).toUpperCase();
          var fSize = formatFileSize(m.size);
          var auNode = null;
          if (isAud) {
            auNode = h('audio', { controls: 'controls', preload: isInit ? 'metadata' : 'none' });
            if (isInit) auNode.src = imgSrc(m.src);
            else auNode.setAttribute('data-src', imgSrc(m.src));
          }
          var fBox = h('div', { class: 'shop-modal-file' },
            h('span', { class: 'shop-modal-file-badge', text: fExt }),
            h('p', { class: 'shop-modal-file-name', text: fName }),
            fSize ? h('p', { class: 'shop-modal-file-meta', text: fSize }) : null,
            auNode,
            h('a', { class: 'shop-btn shop-modal-file-dl', href: imgSrc(m.src), download: fName, text: 'Download' })
          );
          sl.appendChild(fBox);
        } else {
          var imEl = imgEl(m.src, { eager: true, priority: isInit ? 'high' : 'auto' });
          imEl.decoding = 'async';
          var fitImg = function () {
            if (imEl.naturalWidth > 0 && imEl.naturalHeight > 0) {
              fitMediaElement(sl, imEl, imEl.naturalWidth, imEl.naturalHeight);
            }
          };
          imEl.addEventListener('load', fitImg);
          if (imEl.complete && imEl.naturalWidth > 0) fitImg();
          fitTasks.push(fitImg);
          sl.appendChild(imEl);
        }
        track.appendChild(sl);
        slides.push(sl);
      });

      stage.appendChild(track);
      shopModalCleanups.push(function () {
        slides.forEach(function (sl) {
          var v = sl.querySelector('video');
          if (v) {
            try { if (!v.paused) v.pause(); } catch (e) {}
            if (v.getAttribute('src')) {
              v.removeAttribute('src');
              try { v.load(); } catch (e) {}
            }
          }
          var f = sl.querySelector('iframe');
          if (f) f.setAttribute('src', 'about:blank');
        });
      });

      var n = slides.length;
      var idx = initIdx;
      var dots = [];
      var countEl = h('span', { class: 'shop-modal-count' });
      var headCountEl = n > 1 ? h('span', { class: 'shop-modal-head-count' }) : null;
      var stageHintTimer = null;
      var stagePeekTimer = null;
      var stageHintRaf = 0;
      function clearStageHint() {
        if (stageHintRaf) { cancelAnimationFrame(stageHintRaf); stageHintRaf = 0; }
        if (stageHintTimer) { clearTimeout(stageHintTimer); stageHintTimer = null; }
        if (stagePeekTimer) { clearTimeout(stagePeekTimer); stagePeekTimer = null; }
        stage.classList.remove('shop-modal-hint', 'shop-modal-peeking');
      }
      function isStageTouch() {
        if (root.classList.contains('ptr-touch')) return true;
        if (root.classList.contains('ptr-mouse')) return false;
        return !!(window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches);
      }
      function triggerStageHint() {
        clearStageHint();
        var redM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (redM || n < 2) return;
        stage.classList.add('shop-modal-peeking');
        stageHintRaf = requestAnimationFrame(function () {
          stageHintRaf = requestAnimationFrame(function () {
            stageHintRaf = 0;
            if (!back.isConnected) return;
            stage.classList.add('shop-modal-hint');
            stageHintTimer = setTimeout(function () {
              stageHintTimer = null;
              stage.classList.remove('shop-modal-hint');
              stagePeekTimer = setTimeout(function () {
                stagePeekTimer = null;
                stage.classList.remove('shop-modal-peeking');
              }, 560);
            }, 1300);
          });
        });
      }
      shopModalCleanups.push(clearStageHint);

      function showSlide(k) {
        idx = ((k % n) + n) % n;
        ctxObj.slideIdx = idx;
        ensureShopSlideLoaded(idx);
        track.style.transform = 'translateX(' + (-100 * idx) + '%)';
        slides.forEach(function (sl, j) {
          if (j !== idx) {
            var v = sl.querySelector('video');
            if (v && !v.paused) { try { v.pause(); } catch (e) {} }
            var f = sl.querySelector('iframe');
            if (f && f.getAttribute('src') !== 'about:blank') f.setAttribute('src', 'about:blank');
          }
        });
        requestAnimationFrame(function () {
          if (back.isConnected) hydrateAdjacentShopImages(idx);
        });
        dots.forEach(function (db, j) {
          var on = j === idx;
          db.classList.toggle('on', on);
          if (on) db.setAttribute('aria-current', 'true');
          else db.removeAttribute('aria-current');
        });
        countEl.textContent = (idx + 1) + ' / ' + n;
        if (headCountEl) headCountEl.textContent = (idx + 1) + ' / ' + n;
      }

      if (n > 1) {
        var prevBtn = h('button', {
          class: 'shop-modal-arrow prev',
          type: 'button',
          'aria-label': 'Previous image',
          onclick: function () {
            if (isStageTouch()) triggerStageHint();
            else clearStageHint();
            showSlide(idx - 1);
          }
        }, icon('left', 22));
        var nextBtn = h('button', {
          class: 'shop-modal-arrow next',
          type: 'button',
          'aria-label': 'Next image',
          onclick: function () {
            if (isStageTouch()) triggerStageHint();
            else clearStageHint();
            showSlide(idx + 1);
          }
        }, icon('right', 22));
        stage.appendChild(prevBtn);
        stage.appendChild(nextBtn);

        var dotsWrap = h('div', { class: 'shop-modal-dots', role: 'group', 'aria-label': 'Product gallery' });
        if (n <= 8) {
          for (var j = 0; j < n; j++) {
            (function (targetIdx) {
              var dot = h('button', {
                class: 'shop-modal-dot',
                type: 'button',
                'aria-label': 'Image ' + (targetIdx + 1) + ' of ' + n,
                onclick: function () { clearStageHint(); showSlide(targetIdx); }
              });
              dots.push(dot);
              dotsWrap.appendChild(dot);
            })(j);
          }
        } else {
          dotsWrap.appendChild(countEl);
        }
        stage.appendChild(dotsWrap);

        var swX = 0, swY = 0, swOn = false, lastStageSwipeAt = 0;
        function finishStageSwipe(dx, dy, targetEl) {
          if (Date.now() - lastStageSwipeAt < 250) return;
          if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.15) {
            lastStageSwipeAt = Date.now();
            triggerStageHint();
            showSlide(idx + (dx < 0 ? 1 : -1));
          } else if (Math.abs(dx) < 14 && Math.abs(dy) < 14) {
            if (!targetEl || !targetEl.closest || !targetEl.closest('video, iframe, button, a')) {
              triggerStageHint();
            }
          }
        }
        stage.addEventListener('pointerdown', function (e) {
          if (e.pointerType === 'mouse') return;
          if (e.target && e.target.closest && e.target.closest('.shop-modal-arrow, .shop-modal-dots, button, a, video, iframe')) { swOn = false; return; }
          swX = e.clientX; swY = e.clientY; swOn = true;
        });
        stage.addEventListener('pointerup', function (e) {
          if (!swOn) return;
          swOn = false;
          finishStageSwipe(e.clientX - swX, e.clientY - swY, e.target);
        });
        stage.addEventListener('pointercancel', function () { swOn = false; });
        stage.addEventListener('touchstart', function (e) {
          if (!e.touches || e.touches.length !== 1) return;
          if (e.target && e.target.closest && e.target.closest('.shop-modal-arrow, .shop-modal-dots, button, a, video, iframe')) return;
          swX = e.touches[0].clientX; swY = e.touches[0].clientY; swOn = true;
        }, { passive: true });
        stage.addEventListener('touchend', function (e) {
          if (!swOn || !e.changedTouches || !e.changedTouches.length) return;
          swOn = false;
          var t = e.changedTouches[0];
          finishStageSwipe(t.clientX - swX, t.clientY - swY, e.target);
        }, { passive: true });

        var onKey = function (e) {
          var tag = (document.activeElement && document.activeElement.tagName) || '';
          if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
          if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); clearStageHint(); showSlide(idx - 1); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); clearStageHint(); showSlide(idx + 1); }
        };
        window.addEventListener('keydown', onKey, true);
        shopModalCleanups.push(function () { window.removeEventListener('keydown', onKey, true); });

        triggerStageHint();
      }

      window.addEventListener('resize', fitAllMedia);
      shopModalCleanups.push(function () { window.removeEventListener('resize', fitAllMedia); });
      if (typeof ResizeObserver === 'function') {
        var ro = new ResizeObserver(fitAllMedia);
        ro.observe(stage);
        shopModalCleanups.push(function () { ro.disconnect(); });
      }
      requestAnimationFrame(fitAllMedia);

      showSlide(idx);
      left.appendChild(stage);
      grid.appendChild(left);
    }

    var right = h('div', { class: 'shop-modal-right' });
    var headTop = (item.tag || headCountEl)
      ? h('div', { class: 'shop-modal-head-top' },
          item.tag ? h('span', { class: 'shop-tag', text: item.tag }) : null,
          headCountEl)
      : null;
    var info = h('div', { class: 'shop-modal-info' },
      h('div', { class: 'shop-modal-head-in' },
        headTop,
        h('h2', { class: 'shop-modal-title', text: titleText })));

    if (item.description || itemLinks.length) {
      info.appendChild(h('div', { class: 'shop-modal-rule' }));
    }
    if (item.description) {
      info.appendChild(h('p', { class: 'shop-modal-desc', text: item.description }));
    }
    if (itemLinks.length) {
      var linksBox = h('div', { class: 'shop-modal-links' });
      itemLinks.forEach(function (lk) {
        var href = safeUrl(lk.url || '#');
        var aEl = h('a', {
          class: 'shop-modal-link',
          href: href
        },
          h('span', { text: (lk.label || '').trim() || (lk.url || '').trim() || 'Link' }),
          icon('arrow', 15));
        if (lk.openTarget !== 'same' && /^https?:/i.test(href)) {
          aEl.target = '_blank';
          aEl.rel = 'noopener noreferrer';
        }
        aEl.addEventListener('click', function (e) {
          if (href === '#' || (editing && lk.openTarget === 'same')) {
            e.preventDefault();
            toast(href === '#' ? 'Set a URL for this link in the editor.' : ('Link destination: ' + href));
          }
        });
        linksBox.appendChild(aEl);
      });
      info.appendChild(linksBox);
    }
    if (!hasMedia && !item.description && !itemLinks.length && !showPrimaryBtn && !extraBtns.length) {
      info.appendChild(h('div', { class: 'shop-modal-rule' }));
      info.appendChild(h('p', { class: 'shop-modal-desc', text: 'Configure a link URL, image, or product details in the visual editor.' }));
    }
    right.appendChild(info);

    function makeModalActionBtn(optsBtn) {
      var href = safeUrl(optsBtn.url || '#');
      var st = optsBtn.style || 'accent';
      var cls = 'shop-btn shop-modal-cta' + (st === 'outline' ? ' outline' : (st === 'solid' ? ' solid' : ''));
      var el = h('a', { class: cls, href: href, text: optsBtn.label || 'Open' });
      if (optsBtn.openTarget !== 'same' && /^https?:/i.test(href)) {
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
      }
      if (hv(optsBtn.bg)) el.style.background = optsBtn.bg;
      if (hv(optsBtn.fg)) el.style.color = optsBtn.fg;
      if (hv(optsBtn.border)) el.style.borderColor = optsBtn.border;
      el.addEventListener('click', function (e) {
        if (href === '#' || (editing && optsBtn.openTarget === 'same')) {
          e.preventDefault();
          toast(href === '#' ? 'Add a link URL to this button in the editor.' : ('Button link: ' + href));
        }
      });
      return el;
    }

    if (showPrimaryBtn || extraBtns.length) {
      var buyBar = h('div', { class: 'shop-modal-buy' });
      if (showPrimaryBtn) {
        buyBar.appendChild(makeModalActionBtn({
          label: (item.ctaLabel || '').trim() || 'Get / Open',
          url: rawUrl,
          openTarget: item.primaryTarget || 'newtab',
          style: item.ctaStyle || 'accent'
        }));
      }
      extraBtns.forEach(function (b) {
        buyBar.appendChild(makeModalActionBtn(b));
      });
      right.appendChild(buyBar);
    }

    grid.appendChild(right);
    dlg.appendChild(grid);
    back.appendChild(dlg);
    back.addEventListener('click', function (e) { if (e.target === back) closeShopModal(); });
    document.body.appendChild(back);
    shopModalEl = back;
    shopModalCtx = ctxObj;
    syncShopPreviewBtns();
  }

  function collectShopItemOptions() {
    var out = [];
    function scanPage(pg, pageId, fallbackTitle) {
      if (!pg || !Array.isArray(pg.items)) return;
      var pgTitle = (pg.title || '').trim() || fallbackTitle;
      pg.items.forEach(function (it, idx) {
        if (!it) return;
        var itemId = it.id || ('idx-' + idx);
        out.push({
          key: pageId + '::' + itemId,
          pageId: pageId,
          itemId: it.id || '',
          itemIndex: idx,
          label: pgTitle + ' — ' + ((it.title || '').trim() || ('Item ' + (idx + 1)))
        });
      });
    }
    scanPage(S && S.shop, 'shop', 'The Shop');
    (Array.isArray(S && S.customPages) ? S.customPages : []).forEach(function (pg, idx) {
      if (pg && pg.id) scanPage(pg, pg.id, 'Page ' + (idx + 2));
    });
    return out;
  }

  function resolveShopItemTarget(b) {
    if (!b || typeof b !== 'object') return null;
    var key = String(b.shopItemKey || '').trim();
    var pageId = String(b.shopPageId || '').trim();
    var itemId = String(b.shopItemId || '').trim();
    var rawUrl = String(b.url || '').trim();
    if (!itemId && /^#shop-item:([a-z0-9_-]+)/i.test(rawUrl)) {
      itemId = rawUrl.replace(/^#shop-item:/i, '').trim();
      pageId = pageId || 'shop';
    }
    if (key && key.indexOf('::') > 0) {
      var parts = key.split('::');
      if (!pageId) pageId = parts[0];
      if (!itemId) itemId = parts[1];
    }
    var pages = [{ id: 'shop', cfg: (S && S.shop) || DEFAULT.shop }].concat(
      (Array.isArray(S && S.customPages) ? S.customPages : []).map(function (pg) { return { id: pg.id, cfg: pg }; })
    );
    var ordered = pageId
      ? pages.filter(function (p) { return p.id === pageId; }).concat(pages.filter(function (p) { return p.id !== pageId; }))
      : pages;

    for (var i = 0; i < ordered.length; i++) {
      var pg = ordered[i].cfg;
      var items = (pg && Array.isArray(pg.items)) ? pg.items : [];
      if (!items.length) continue;
      if (itemId) {
        for (var j = 0; j < items.length; j++) {
          if (items[j] && items[j].id === itemId) return { pageId: ordered[i].id, pageCfg: pg, item: items[j] };
        }
        var idxM = itemId.match(/^idx-(\d+)$/);
        if (idxM && items[Number(idxM[1])]) {
          return { pageId: ordered[i].id, pageCfg: pg, item: items[Number(idxM[1])] };
        }
      }
    }
    if (ordered[0] && ordered[0].cfg && Array.isArray(ordered[0].cfg.items) && ordered[0].cfg.items[0]) {
      return { pageId: ordered[0].id, pageCfg: ordered[0].cfg, item: ordered[0].cfg.items[0] };
    }
    return null;
  }

  function inferActionFromUrl(raw) {
    var s = String(raw || '').trim();
    if (!s) return 'link';
    var low = s.toLowerCase();
    if (low === '#shop') return 'shop';
    if (low === '#network') return 'network';
    if (low === '#work') return 'work';
    if (low === '#choose' || low === '#home' || low === '#main') return 'choose';
    if (/^#shop-item:/i.test(s)) return 'shopItem';
    if (/^#page-[a-z0-9_-]+$/i.test(s)) return 'page';
    return 'link';
  }

  function projectButtonsOf(pr) {
    if (!pr || typeof pr !== 'object') return [];
    var out = [];
    var legacyUrl = String(pr.url || '').trim();
    if (legacyUrl) {
      var legacyAct = inferActionFromUrl(legacyUrl);
      var legacyEntry = {
        id: 'project-url',
        label: String(pr.urlLabel || '').trim() || 'Visit',
        action: legacyAct,
        url: legacyUrl,
        showOutside: !!pr.urlOutside,
        outsidePos: pr.urlOutsidePos || 'below-text',
        modalPos: pr.urlModalPos || 'above-nav',
        align: pr.urlAlign || 'left',
        scale: Math.max(50, Math.min(200, Number(pr.urlScale) || 100)),
        offsetX: Number(pr.urlOffsetX) || 0,
        offsetY: Number(pr.urlOffsetY) || 0,
        openTarget: pr.urlOpenTarget || 'newtab',
        style: pr.urlStyle || 'accent'
      };
      if (legacyAct === 'page') legacyEntry.pageId = legacyUrl.slice(1);
      if (legacyAct === 'shopItem') legacyEntry.shopItemId = legacyUrl.replace(/^#shop-item:/i, '').trim();
      out.push(legacyEntry);
    }
    (Array.isArray(pr.buttons) ? pr.buttons : []).forEach(function (b) {
      if (!b || typeof b !== 'object') return;
      var rawAct = b.action || inferActionFromUrl(b.url);
      var hasUrl = !!String(b.url || '').trim();
      var hasLbl = !!String(b.label || '').trim();
      if (rawAct === 'link' && !hasUrl && !hasLbl) return;
      var copy = {
        id: b.id || '',
        label: String(b.label || '').trim() || (rawAct === 'link' ? 'Visit' : 'Open'),
        action: rawAct,
        url: String(b.url || '').trim(),
        pageId: b.pageId || (rawAct === 'page' && /^#page-/i.test(b.url || '') ? String(b.url).slice(1) : ''),
        shopItemKey: b.shopItemKey || '',
        shopPageId: b.shopPageId || '',
        shopItemId: b.shopItemId || '',
        showOutside: !!b.showOutside,
        outsidePos: b.outsidePos || 'below-text',
        modalPos: b.modalPos || 'above-nav',
        align: b.align || 'left',
        scale: Math.max(50, Math.min(200, Number(b.scale) || 100)),
        offsetX: Number(b.offsetX) || 0,
        offsetY: Number(b.offsetY) || 0,
        openTarget: b.openTarget || 'newtab',
        dir: b.dir || '',
        style: (b.style === 'solid' || b.style === 'outline') ? b.style : 'accent',
        bg: b.bg || '',
        fg: b.fg || '',
        border: b.border || '',
        cursorOn: !!b.cursorOn,
        cursorText: b.cursorText || '',
        cursorStyle: b.cursorStyle || 'invert'
      };
      out.push(copy);
    });
    return out;
  }

  function actionButtonHref(b) {
    if (!b) return '#';
    var action = b.action || inferActionFromUrl(b.url);
    if (action === 'shopItem') {
      var target = resolveShopItemTarget(b);
      return '#' + ((target && target.pageId) || b.shopPageId || 'shop');
    }
    if (action === 'page') {
      var pid = b.pageId || (S.customPages && S.customPages[0] && S.customPages[0].id);
      return pid ? ('#' + pid) : '#';
    }
    if (action === 'choose') return '#';
    if (action === 'shop' || action === 'work' || action === 'network') return '#' + action;
    return safeUrl(b.url || '#');
  }

  function navigateButtonRedirect(b, opts) {
    opts = opts || {};
    var action = (b && b.action) || inferActionFromUrl(b && b.url);
    var dir = (b && (b.dir || b.anim)) || (S.shop && S.shop.transitionDir) || 'up';

    function runNav() {
      if (action === 'shopItem') {
        var target = resolveShopItemTarget(b);
        if (!target) {
          if (window.__testlabsGo) window.__testlabsGo('shop', { dir: dir });
          return;
        }
        var curView = window.__testlabsCurrentView ? window.__testlabsCurrentView() : '';
        var needSlide = curView !== target.pageId;
        if (window.__testlabsGo) window.__testlabsGo(target.pageId, { dir: dir });
        if (target.item) {
          setTimeout(function () {
            openShopModal(target.item, target.pageCfg);
          }, needSlide ? 260 : 0);
        }
        return;
      }
      if (action === 'page') {
        var pid = (b && b.pageId) || (S.customPages && S.customPages[0] && S.customPages[0].id);
        if (pid && window.__testlabsGo) window.__testlabsGo(pid, { dir: dir });
        return;
      }
      if (action === 'shop' || action === 'work' || action === 'network' || action === 'choose') {
        if (window.__testlabsGo) window.__testlabsGo(action, { dir: dir });
      }
    }

    if (opts.fromModal) {
      if (ptInst && ptInst.isOpen()) {
        ptInst.close().then(function () {
          openIdx = -1;
          runNav();
        });
        return;
      }
      if (openIdx >= 0) {
        closeDetail();
        openIdx = -1;
      }
    }
    runNav();
  }

  function wireActionButton(el, b, ctxLD) {
    var LD = ctxLD || S.landing || DEFAULT.landing;
    var action = b.action || (b.url === '#shop' ? 'shop' : inferActionFromUrl(b.url));
    var dir = b.dir || b.anim || (S.shop && S.shop.transitionDir) || 'up';
    if (!editing && ldFlag(LD, 'customCursor', true) && b.cursorOn) {
      el.setAttribute('data-cursor', b.cursorStyle || 'invert');
      el.setAttribute('data-cursor-label', b.cursorText || LD.cursorLabel || 'SHOP');
    }
    if (editing) return;

    if (action === 'shopItem') {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        navigateButtonRedirect(b, { fromModal: false });
      });
      return;
    }

    if (action === 'page') {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        var pid = b.pageId || (S.customPages && S.customPages[0] && S.customPages[0].id);
        if (pid && window.__testlabsGo) {
          window.__testlabsGo(pid, { dir: dir });
        }
      });
      return;
    }

    if (action === 'shop' || action === 'work' || action === 'network' || action === 'choose') {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        if (window.__testlabsGo) {
          window.__testlabsGo(action, { dir: dir });
        }
      });
      return;
    }

    var safe = safeUrl(b.url || '#');
    if (b.openTarget === 'panel') {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        openShopModal({
          title: b.label || 'THE SHOP',
          tag: 'SHOP',
          description: '',
          image: b.imageOn !== false && b.image ? b.image : '',
          url: b.url || ''
        });
      });
    } else if (/^https?:/i.test(safe)) {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    }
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
  function buildTickerLine(LD) {
    LD = LD || S.landing || DEFAULT.landing;
    var words = (LD.tickerWords && LD.tickerWords.length ? LD.tickerWords : DEFAULT.landing.tickerWords);
    var custom = (LD.tickerText || '').trim();
    var unit = (custom || words.join('   \u25C6   ')) + '   \u25C6   ';
    /* each half must be wider than the screen, or a gap appears at the loop */
    var half = '';
    while (half.length < 600) half += unit;
    return half + half;
  }
  function setTickerAnimation(run, LD) {
    if (!run) return;
    LD = LD || S.landing || DEFAULT.landing;
    var pxs = Math.max(10, Math.min(200, Number(LD.tickerSpeed) || 64));
    run.style.animationDirection = ldFlag(LD, 'tickerReverse', false) ? 'reverse' : 'normal';
    function measure() {
      if (!run.isConnected) return;
      var w = run.scrollWidth / 2;
      run.style.animationDuration = (w > 0 ? Math.max(8, w / pxs) : 28) + 's';
    }
    requestAnimationFrame(measure);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (run.isConnected) requestAnimationFrame(measure);
      }).catch(function () {});
    }
  }
  function syncTicker() {
    var LD = S.landing || DEFAULT.landing;
    var on = ldFlag(LD, 'ticker', true) && ldFlag(LD, 'tickerEverywhere', false);
    if (!on) {
      if (gTick) { gTick.remove(); gTick = null; }
      document.documentElement.classList.remove('has-tick');
      return;
    }
    var line = buildTickerLine(LD);
    if (!gTick) {
      gTick = h('div', { class: 'gtick', 'aria-hidden': 'true' }, h('div', { class: 'ld-run' }));
      document.body.appendChild(gTick);
    }
    var run = gTick.firstChild;
    if (run.textContent !== line) run.textContent = line;
    setTickerAnimation(run, LD);
    document.documentElement.classList.add('has-tick');
  }

  /* one clock and one cursor listener for the whole session */
  var ldTimer = null, ldCursorBound = false;
  function landingBoot() {
    if (!ldTimer) {
      ldTimer = setInterval(function () {
        var n = document.querySelector('.ld-clk');
        if (!n) return;
        try { n.textContent = formatGlobalTime(); } catch (e) {}
      }, 15000);
    }
    if (!ldCursorBound) {
      ldCursorBound = true;
      var hasCurPos = false;
      function moveCursor(x, y) {
        if (!hasCurPos && x === 0 && y === 0) return;
        hasCurPos = true;
        var tf = 'translate3d(' + x + 'px,' + y + 'px,0)';
        if (gCur) {
          gCur.style.transform = tf;
          gCur.classList.add('is-pos');
        }
        if (gTxt) {
          gTxt.style.transform = tf;
          gTxt.classList.add('is-pos');
        }
      }
      function hideCursorPos() {
        hasCurPos = false;
        if (gCur) gCur.classList.remove('is-pos');
        if (gTxt) gTxt.classList.remove('is-pos');
      }
      document.addEventListener('pointerdown', function (e) {
        if (e && e.pointerType === 'touch') {
          setPointerMode('touch');
          showCursorTarget(null);
          hideCursorPos();
        }
      }, { passive: true });
      document.addEventListener('pointermove', function (e) {
        if (!canUseHoverPhysics(e)) return;
        setPointerMode('mouse');
        moveCursor(e.clientX, e.clientY);
      }, { passive: true });
      /* delegated: works for elements the page creates later */
      document.addEventListener('pointerover', function (e) {
        if (!canUseHoverPhysics(e)) return;
        setPointerMode('mouse');
        var t = cursorTarget(e.target);
        moveCursor(e.clientX, e.clientY);
        showCursorTarget(t);
      }, { passive: true });
      document.addEventListener('pointerout', function (e) {
        if (e && e.pointerType === 'touch') return;
        if (!e.relatedTarget) {
          showCursorTarget(null);
          hideCursorPos();
          return;
        }
        showCursorTarget(cursorTarget(e.relatedTarget));
      }, { passive: true });
      document.addEventListener('mouseleave', function () {
        showCursorTarget(null);
        hideCursorPos();
      }, { passive: true });
    }
    var n = document.querySelector('.ld-clk');
    if (n) {
      try { n.textContent = formatGlobalTime(); } catch (e) {}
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
    if (bootRevealed && !document.documentElement.classList.contains('wk-done')) {
      scheduleWorkDone();
    }
    var LDw = S.landing || DEFAULT.landing;
    (WP.buttons || []).forEach(function (bt, bi) {
      if (!bt || (!bt.label && !editing)) return;
      var href = actionButtonHref(bt);
      var bel = h('a', { class: 'btn' + (bt.style === 'main' ? ' main' : ''), href: href, text: bt.label || 'Button' });
      paintBtn(bel, bt);
      wireActionButton(bel, bt, LDw);
      foot.appendChild(wrap('workBtn', bi, 'Button: ' + short(bt.label, 16), bel));
    });

    if (editing) {
      foot.appendChild(h('button', {
        class: 'addb', type: 'button', text: '+ Add button',
        onclick: function () {
          WP.buttons.push({ id: uid(), label: 'New button', url: '', style: 'normal', bg: '', fg: '', border: '', image: '', imageOn: false, imageOpacity: 45, cursorOn: false, cursorText: '' });
          changed();
          select('workBtn', WP.buttons.length - 1);
        }
      }));
    }

    if (!editing && WP.showFooter !== false) {
      var tap = h('p', { class: 'work-tap', text: S.footer || '' });
      tap.addEventListener('click', handleFooterTap);
      foot.appendChild(tap);
    } else if (editing) {
      var wfp = txtEl('p', 'work-tap', S.footer, 'Footer text');
      if (WP.showFooter === false) wfp.style.opacity = '.38';
      foot.appendChild(wrap('footer', 0, WP.showFooter === false ? 'Footer (hidden on Work)' : 'Footer', wfp, true));
    }
    if (editing) {
      foot.appendChild(h('button', {
        class: 'addb', type: 'button', text: '+ Add project',
        onclick: function () {
          ensureProjects().items.push({ id: uid(), image: '', video: '', title: 'New project', meta: '', description: '', url: '', colors: {} });
          changed();
          select('project', ensureProjects().items.length - 1);
        }
      }));
    }
  }

  /* ---------- Page 2 (THE SHOP) & Dynamic Custom Sub-Pages ---------- */
  function renderSubPage(viewEl, pageCfg, meta) {
    if (!viewEl || !pageCfg) return;
    meta = meta || {};
    var isShop = meta.kind !== 'custom';
    var screenType = isShop ? 'screenShop' : 'customPage';
    var btnType = isShop ? 'shopBtn' : 'pageBtn';
    var itemType = isShop ? 'shopItem' : 'pageItem';
    var extraSel = isShop ? null : { pageId: pageCfg.id };

    var LD = S.landing || DEFAULT.landing;
    var C = S.colors || {};
    var L = S.layout || {};
    var cursorOn = ldFlag(LD, 'customCursor', true);

    var bgVal = L.matchBg !== false ? (C.bg || pageCfg.bg || '#0e0e0e') : (pageCfg.bg || C.bg || '#0e0e0e');
    if (hv(bgVal)) viewEl.style.setProperty('--sub-bg', bgVal);
    else viewEl.style.removeProperty('--sub-bg');
    if (hv(pageCfg.fg)) viewEl.style.setProperty('--sub-fg', pageCfg.fg);
    else viewEl.style.removeProperty('--sub-fg');
    if (hv(pageCfg.cardBg)) viewEl.style.setProperty('--sub-card-bg', pageCfg.cardBg);
    else viewEl.style.removeProperty('--sub-card-bg');
    if (hv(pageCfg.line)) viewEl.style.setProperty('--sub-line', pageCfg.line);
    else viewEl.style.removeProperty('--sub-line');
    if (hv(pageCfg.muted)) viewEl.style.setProperty('--sub-muted', pageCfg.muted);
    else viewEl.style.removeProperty('--sub-muted');

    var fontObj = pageCfg.font && FONTS[pageCfg.font];
    if (fontObj) {
      viewEl.style.setProperty('--sub-font', fontObj.css);
      viewEl.style.setProperty('--sub-font-head', fontObj.css);
    } else {
      viewEl.style.removeProperty('--sub-font');
      viewEl.style.removeProperty('--sub-font-head');
    }
    viewEl.style.removeProperty('--sub-z');
    var subDesk = Number(pageCfg.scale) || (S.workPage && Number(S.workPage.scale)) || 100;
    var subTab = Number(pageCfg.scaleTablet) || 100;
    var subPhone = Number(pageCfg.scalePhone) || 100;
    viewEl.style.setProperty('--sub-z-desk', String(Math.max(0.6, Math.min(2.0, subDesk / 100))));
    viewEl.style.setProperty('--sub-z-tab', String(Math.max(0.6, Math.min(2.0, subTab / 100))));
    viewEl.style.setProperty('--sub-z-phone', String(Math.max(0.6, Math.min(2.0, subPhone / 100))));

    syncViewBack(viewEl, pageCfg.backLabel);

    var scrollHost = viewEl.querySelector(':scope > .view-scroll');
    if (!scrollHost) {
      scrollHost = h('div', { class: 'view-scroll' });
      viewEl.appendChild(scrollHost);
    }
    var mainEl = scrollHost.querySelector('.shop-page') || viewEl.querySelector('.shop-page');
    if (!mainEl) {
      mainEl = h('main', { class: 'work-page shop-page' },
        h('header', { class: 'work-head shop-head' }),
        h('div', { class: 'projects shop-items' }),
        h('div', { class: 'shop-actions' }),
        h('footer', { class: 'work-foot shop-foot' }));
    }
    if (mainEl.parentNode !== scrollHost) scrollHost.appendChild(mainEl);
    var head = mainEl.querySelector('.shop-head');
    var itemsHost = mainEl.querySelector('.shop-items');
    var actions = mainEl.querySelector('.shop-actions');
    var foot = mainEl.querySelector('.shop-foot');
    var slot = mainEl.querySelector('.shop-back-slot');
    if (slot) slot.textContent = '';

    head.textContent = '';
    if (pageCfg.kicker || editing) {
      head.appendChild(wrap(screenType, 0, 'Small line', txtEl('p', 'kicker shop-kicker', pageCfg.kicker, 'Small line (optional)'), false, extraSel));
    }
    var titleEl = h('h1', { class: 'work-title shop-title' });
    if (editing || !pageCfg.title) {
      titleEl.textContent = pageCfg.title || 'The Shop';
      if (!pageCfg.title) titleEl.classList.add('ph');
    } else {
      String(pageCfg.title).split('').forEach(function (ch, j) {
        var gi = h('i', { text: ch === ' ' ? '\u00a0' : ch });
        gi.style.setProperty('--i', j);
        titleEl.appendChild(gi);
      });
    }
    head.appendChild(wrap(screenType, 0, 'Page title', titleEl, false, extraSel));
    if (pageCfg.intro || editing) {
      head.appendChild(wrap(screenType, 0, 'Intro', txtEl('p', 'work-intro shop-intro', pageCfg.intro, 'Short intro (optional)'), false, extraSel));
    }

    itemsHost.textContent = '';
    var items = pageCfg.items || [];
    itemsHost.classList.remove('is-single');
    items.forEach(function (it, k) {
      if (!it) return;
      var card = h('article', { class: 'shop-card' });
      if (hv(it.bg)) card.style.background = it.bg;
      if (hv(it.fg)) card.style.color = it.fg;
      if (hv(it.border)) card.style.borderColor = it.border;

      var subViewKey = isShop ? 'shop' : pageCfg.id;
      var cover = it.image || firstPicture(it);
      if (cover) {
        var media = h('div', { class: 'shop-card-media' });
        if (hv(it.border)) media.style.borderBottomColor = it.border;
        media.appendChild(imgEl(cover, { defer: shouldDeferViewMedia(subViewKey), priority: shouldDeferViewMedia(subViewKey) ? 'low' : 'high' }));
        card.appendChild(media);
      }

      var cardBody = h('div', { class: 'shop-card-body' });
      var cTitle = makeHopTitle('h2', 'shop-card-title', it.title || 'Untitled item');
      cardBody.appendChild(cTitle);
      if (it.tag) cardBody.appendChild(h('span', { class: 'shop-tag', text: it.tag }));

      var rawUrl = (it.url || '').trim();
      var rawLink = safeUrl(rawUrl || '#');
      var openNewTab = it.openTarget === 'newtab';
      if (it.ctaLabel) {
        var ctaEl;
        if (openNewTab) {
          ctaEl = h('a', { class: 'shop-btn shop-item-cta', href: rawLink, text: it.ctaLabel });
          if (/^https?:/i.test(rawLink)) { ctaEl.target = '_blank'; ctaEl.rel = 'noopener noreferrer'; }
          if (editing) ctaEl.addEventListener('click', function (e) { e.preventDefault(); });
        } else {
          ctaEl = h('button', {
            class: 'shop-btn shop-item-cta',
            type: 'button',
            text: it.ctaLabel,
            onclick: function (e) { e.stopPropagation(); if (!editing) openShopModal(it, pageCfg); }
          });
        }
        cardBody.appendChild(ctaEl);
      }

      if (!editing) {
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');
        card.addEventListener('click', function () {
          if (openNewTab && /^https?:/i.test(rawLink)) {
            var tmp = h('a', { href: rawLink, target: '_blank', rel: 'noopener noreferrer' });
            document.body.appendChild(tmp);
            tmp.click();
            tmp.remove();
            return;
          }
          openShopModal(it, pageCfg);
        });
        card.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); }
        });
        if (cursorOn) {
          card.setAttribute('data-cursor', 'invert');
          card.setAttribute('data-cursor-label', 'OPEN');
        }
      }

      card.appendChild(cardBody);
      itemsHost.appendChild(wrap(itemType, k, 'Card: ' + short(it.title, 16), card, false, extraSel));
    });

    if (!items.length && !editing) {
      itemsHost.appendChild(h('p', { class: 'projects-empty', text: 'Nothing here yet.' }));
    }

    if (editing) {
      itemsHost.appendChild(h('button', {
        class: 'addb shop-add-item', type: 'button', text: '+ Add card / product',
        onclick: function () {
          if (!Array.isArray(pageCfg.items)) pageCfg.items = [];
          pageCfg.items.push({
            id: uid(), title: 'New item', tag: '01', description: '', image: '', url: '', ctaLabel: '',
            openTarget: 'panel', bg: '#181818', fg: '#d9d9d9', border: '#d9d9d9'
          });
          changed();
          select(itemType, pageCfg.items.length - 1, extraSel);
        }
      }));
    }

    actions.textContent = '';
    var hasButtons = (pageCfg.buttons || []).some(function (b) { return b && (b.label || editing); });
    actions.hidden = !hasButtons && !editing;
    (pageCfg.buttons || []).forEach(function (b, k) {
      if (!b || (!b.label && !editing)) return;
      var action = b.action || (b.url === '#shop' ? 'shop' : 'link');
      var tv = action === 'page' && b.pageId ? b.pageId : action;
      var href = (action === 'choose' || action === 'work' || action === 'network' || action === 'shop' || action === 'page')
        ? (tv === 'choose' ? '#' : '#' + tv)
        : safeUrl(b.url || '#');
      var bel = h('a', { class: 'shop-btn', href: href, text: b.label || 'Button' });
      paintBtn(bel, b);
      wireActionButton(bel, b, LD);
      actions.appendChild(wrap(btnType, k, 'Button: ' + short(b.label, 16), bel, false, extraSel));
    });
    if (editing) {
      actions.appendChild(h('button', {
        class: 'addb', type: 'button', text: '+ Add button',
        onclick: function () {
          if (!Array.isArray(pageCfg.buttons)) pageCfg.buttons = [];
          pageCfg.buttons.push({
            id: uid(), label: 'New button', action: 'link', url: '', openTarget: 'panel', dir: 'up',
            bg: '#181818', fg: '#d9d9d9', border: '#d9d9d9', image: '', imageOn: false, imageOpacity: 45,
            cursorOn: false, cursorText: '', cursorStyle: 'invert'
          });
          changed();
          select(btnType, pageCfg.buttons.length - 1, extraSel);
        }
      }));
    }

    foot.textContent = '';
    if (pageCfg.showFooter !== false) {
      var fp = txtEl('p', 'shop-tap', S.footer, 'Footer text');
      if (!editing) {
        fp.hidden = false;
        fp.addEventListener('click', handleFooterTap);
        if (!S.footer) fp.textContent = '\u00a0';
        foot.appendChild(fp);
      } else {
        foot.appendChild(wrap('footer', 0, 'Footer', fp, true));
      }
    } else if (editing) {
      var hfp = txtEl('p', 'shop-tap', S.footer, 'Footer text');
      hfp.style.opacity = '.38';
      foot.appendChild(wrap('footer', 0, 'Footer (hidden on this page)', hfp, true));
    }
  }

  function renderShop() {
    var viewEl = document.getElementById('view-shop');
    if (viewEl) renderSubPage(viewEl, S.shop || DEFAULT.shop, { kind: 'shop' });
  }

  function renderCustomPages() {
    var stage = document.getElementById('stage');
    if (!stage) return;
    var pages = Array.isArray(S.customPages) ? S.customPages : [];
    var keepIds = {};
    pages.forEach(function (pg) { if (pg && pg.id) keepIds[pg.id] = true; });

    Array.prototype.slice.call(stage.querySelectorAll('section.view[id^="view-page-"]')).forEach(function (sec) {
      var sid = sec.id.slice(5);
      if (!keepIds[sid]) sec.remove();
    });

    var ids = [];
    pages.forEach(function (pg, idx) {
      if (!pg || !pg.id) return;
      ids.push(pg.id);
      var sec = document.getElementById('view-' + pg.id);
      if (!sec) {
        sec = h('section', { id: 'view-' + pg.id, class: 'view view-shop view-sub', 'aria-label': pg.title || ('Page ' + (idx + 2)) });
        stage.appendChild(sec);
      } else {
        sec.setAttribute('aria-label', pg.title || ('Page ' + (idx + 2)));
      }
      renderSubPage(sec, pg, { kind: 'custom', pageId: pg.id, pageIndex: idx });
    });

    if (window.__testlabsRegisterPages) window.__testlabsRegisterPages(ids);
    if (window.__testlabsPlace && window.__testlabsCurrentView) {
      var cv = window.__testlabsCurrentView();
      if (keepIds[cv]) {
        window.__testlabsPlace(cv);
      } else if (/^page-/i.test(cv) && !keepIds[cv] && window.__testlabsGo) {
        window.__testlabsGo('choose');
      }
    }
    if (window.smoothPage && window.smoothPage.refresh) window.smoothPage.refresh();
  }

  /* Every video link shape & embed snippet -> iframe src, without touching the network.
     Supports iframe snippets, Google Drive, YouTube, Vimeo, Streamable, Loom,
     Dailymotion, Wistia, Bunny, Cloudflare, Behance, Figma, Canva, TikTok, etc.
     When allowGeneric is true, any valid http(s) URL that isn't an image or raw video file is allowed. */
  function embedUrlSync(u, allowGeneric) {
    if (!u) return '';
    var s = String(u).trim();
    if (!s) return '';

    var tag = s.match(/<(?:iframe|embed)\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
    if (tag) {
      return safeEmbedHttpUrl(tag[1]);
    }
    if (/^https?:\/\/player\.vimeo\.com\/video\/\d+/i.test(s)) return safeEmbedHttpUrl(s);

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

    var gd = s.match(/(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:.*&)?id=)|drive\.usercontent\.google\.com\/download\?(?:.*&)?id=)([\w-]{10,})/i);
    if (gd) {
      return 'https://drive.google.com/file/d/' + gd[1] + '/preview';
    }

    var st = s.match(/(?:^|\/\/)(?:www\.)?streamable\.com\/(?:e\/|o\/)?([a-z0-9]{4,})/i);
    if (st) return 'https://streamable.com/e/' + st[1];

    var lm = s.match(/(?:^|\/\/)(?:www\.)?loom\.com\/(?:share|embed)\/([a-f0-9]{16,})/i);
    if (lm) return 'https://www.loom.com/embed/' + lm[1];

    var dm = s.match(/(?:dailymotion\.com\/(?:embed\/)?video\/|dai\.ly\/)([a-z0-9]+)/i);
    if (dm) return 'https://www.dailymotion.com/embed/video/' + dm[1];

    var wi = s.match(/wistia\.(?:com|net)\/(?:medias|embed\/iframe)\/([a-z0-9]+)/i);
    if (wi) return 'https://fast.wistia.net/embed/iframe/' + wi[1];

    var bn = s.match(/iframe\.mediadelivery\.net\/(?:play|embed)\/(\d+)\/([a-z0-9-]+)/i);
    if (bn) return 'https://iframe.mediadelivery.net/embed/' + bn[1] + '/' + bn[2];

    var cf = s.match(/(?:watch\.cloudflarestream\.com|iframe\.videodelivery\.net)\/([a-z0-9]{16,})/i);
    if (cf) return 'https://iframe.videodelivery.net/' + cf[1];

    var tk = s.match(/tiktok\.com\/@[^\/]+\/video\/(\d+)/i);
    if (tk) return 'https://www.tiktok.com/embed/v2/' + tk[1];

    var ig = s.match(/instagram\.com\/(p|reel|tv)\/([\w-]+)/i);
    if (ig) return 'https://www.instagram.com/' + ig[1].toLowerCase() + '/' + ig[2] + '/embed';

    var be = s.match(/behance\.net\/(?:gallery|embed\/project)\/(\d+)/i);
    if (be) return 'https://www.behance.net/embed/project/' + be[1] + '?ilo0=1';

    var tw = s.match(/(?:^|\/\/)(?:www\.)?twitch\.tv\/videos\/(\d+)/i);
    if (tw) {
      var host = (typeof window !== 'undefined' && window.location && window.location.hostname) || 'localhost';
      return 'https://player.twitch.tv/?video=' + tw[1] + '&parent=' + encodeURIComponent(host);
    }

    if (isDirectImageUrl(s) || isDirectVideoUrl(s)) return '';

    var safe = safeEmbedHttpUrl(s);
    if (!safe) return '';
    try {
      var parsed = new URL(safe);
      if (allowGeneric) return parsed.href;
      var hostLower = parsed.hostname.toLowerCase();
      var pathLower = parsed.pathname.toLowerCase();
      if (/^(?:player|embed|iframe)\./.test(hostLower) || /\/(?:embed|player|preview|iframe)(?:\/|$)/i.test(pathLower)) {
        return parsed.href;
      }
      if (/canva\.com$/i.test(hostLower) && /\/design\//i.test(pathLower)) {
        return parsed.origin + parsed.pathname.replace(/\/(?:watch|edit|view)\/?$/, '/view') + '?embed';
      }
      if (/(?:^|\.)figma\.com$/i.test(hostLower) && !/^\/embed/i.test(pathLower)) {
        return 'https://www.figma.com/embed?embed_host=share&url=' + encodeURIComponent(parsed.href);
      }
    } catch (e) {}
    return '';
  }
  function embedSrc(u, allowGeneric) { return embedUrlSync(u, allowGeneric); }

  /* Async: resolves links directly or falls back to Vimeo oEmbed for vanity URLs. */
  async function embedUrl(input) {
    input = String(input || '').trim();
    if (!input) return null;
    var tag = input.match(/<(?:iframe|embed)\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
    if (tag) {
      var tagSrc = safeEmbedHttpUrl(tag[1]);
      if (tagSrc) return tagSrc;
    }

    var fast = embedUrlSync(input, false);
    if (fast) return fast;

    var u;
    try { u = new URL(safeEmbedHttpUrl(input)); } catch (e) { return null; }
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
      var v = u.searchParams.get('v') || (u.pathname.match(/\/(shorts|embed|live)\/([\w-]+)/) || [])[2];
      return v ? 'https://www.youtube.com/embed/' + v : null;
    }
    if (!isDirectImageUrl(u.href) && !isDirectVideoUrl(u.href)) {
      return u.href;
    }
    return null;
  }

  /* Flag only malformed URLs or still-image links pasted into a Video box */
  function badVideoLink(u) {
    if (!u) return false;
    var v = String(u).trim();
    if (!v) return false;
    if (isDirectImageUrl(v)) return true;
    if (isDirectVideoUrl(v)) return false;
    if (embedUrlSync(v, true)) return false;
    if (/vimeo\.com\//i.test(v)) return false;
    return true;
  }

  /* the box every embedded player lives in */
  function vidBox(link, aspect) {
    var wrap = h('div', { class: 'vid' });
    if (aspect) wrap.style.setProperty('--vid-ar', String(aspect));
    wrap.appendChild(h('iframe', {
      src: formatEmbedIframeSrc(embedSrc(link, true) || safeEmbedHttpUrl(link)),
      allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media',
      allowfullscreen: 'allowfullscreen',
      loading: 'lazy',
      referrerpolicy: 'strict-origin-when-cross-origin',
      title: 'Video'
    }));
    return wrap;
  }

  function videoEl(src, poster, aspect) {
    var v = h('video', { controls: 'controls', playsinline: 'playsinline', preload: 'metadata' });
    if (aspect > 0) v.style.aspectRatio = String(aspect);
    v.addEventListener('loadedmetadata', function () {
      if (v.videoWidth > 0 && v.videoHeight > 0) {
        v.style.aspectRatio = v.videoWidth + ' / ' + v.videoHeight;
      }
    });
    v.src = imgSrc(src);
    if (poster) v.setAttribute('poster', imgSrc(poster));
    return v;
  }

  function projectEl(it, i) {
    var media = h('span', { class: 'project-media' });
    if (it.video) {
      var cardEmb = !isDirectVideoUrl(it.video) ? embedSrc(it.video, true) : '';
      if (cardEmb) {
        media.appendChild(vidBox(cardEmb, extractMediaAspect({ src: it.video, aspect: it.videoAspect })));
      } else if (badVideoLink(it.video)) {
        media.appendChild(h('p', { class: 'vid-bad', text: 'This video link is not supported' }));
      } else {
        media.appendChild(videoEl(it.video, it.image, it.videoAspect));
      }
    } else if (it.image) {
      var deferWork = shouldDeferViewMedia('work');
      media.appendChild(imgEl(it.image, { defer: deferWork, priority: deferWork ? 'low' : (i < 3 ? 'high' : 'auto') }));
    } else if (editing) {
      media.appendChild(h('span', { class: 'empty ph', text: 'No picture or video' }));
    }

    var card = h('div', { class: 'project' }, media);
    card.setAttribute('data-pi', i);
    var pc = it.colors || {};
    if (hv(pc.cardBg)) {
      card.style.background = pc.cardBg;
      if (!hv(pc.cardFg)) card.style.color = onColor(pc.cardBg);
    }
    if (hv(pc.cardFg)) card.style.color = pc.cardFg;
    var cardBorder = pc.cardBorder || pc.line || pc.border;
    if (hv(cardBorder)) {
      card.style.borderColor = cardBorder;
      media.style.borderBottomColor = cardBorder;
    }
    if (hv(pc.actionBg)) {
      card.style.setProperty('--pt-action-bg', pc.actionBg);
      if (!hv(pc.actionFg)) card.style.setProperty('--pt-action-fg', onColor(pc.actionBg));
    }
    if (hv(pc.actionFg)) card.style.setProperty('--pt-action-fg', pc.actionFg);
    if (hv(pc.actionBorder)) card.style.setProperty('--pt-action-border', pc.actionBorder);

    if (!editing && openIdx === i) card.classList.add('picked');
    card.style.setProperty('--pi', i);
    if (!editing) {
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.addEventListener('click', function () { openProject(i, card); });
      card.addEventListener('keydown', function (e) {
        if (e.target && e.target.closest && e.target.closest('.project-card-btn')) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProject(i, card); }
      });
      if (openIdx === i) card.classList.add('open');
    }

    var outBtns = projectButtonsOf(it).filter(function (b) { return !!b.showOutside; });
    function buildOutsideCardBtn(b) {
      var LDc = S.landing || DEFAULT.landing;
      var act = b.action || 'link';
      var stCls = 'project-card-btn is-' + ((b.style === 'solid' || b.style === 'outline') ? b.style : 'accent');
      var elBtn;
      if (act === 'link') {
        var href = safeUrl(b.url || '#');
        elBtn = h('a', { class: stCls, href: href, text: b.label || 'Visit' });
        if (b.openTarget !== 'same' && /^https?:/i.test(href)) {
          elBtn.target = '_blank';
          elBtn.rel = 'noopener noreferrer';
        }
        elBtn.addEventListener('click', function (e) {
          if (editing) { e.preventDefault(); return; }
          e.stopPropagation();
          if (href === '#') e.preventDefault();
        });
      } else {
        elBtn = h('button', { class: stCls, type: 'button', text: b.label || 'Open' });
        elBtn.addEventListener('click', function (e) {
          if (editing) return;
          e.stopPropagation();
          navigateButtonRedirect(b, { fromModal: false });
        });
      }
      if (hv(b.bg)) elBtn.style.background = b.bg;
      if (hv(b.fg)) elBtn.style.color = b.fg;
      if (hv(b.border)) elBtn.style.borderColor = b.border;
      var ox = Math.max(-160, Math.min(160, Number(b.offsetX) || 0));
      var oy = Math.max(-120, Math.min(120, Number(b.offsetY) || 0));
      var scPct = Math.max(50, Math.min(200, Number(b.scale) || 100));
      if (scPct !== 100) elBtn.style.setProperty('--btn-scale', String(scPct / 100));
      if (ox) elBtn.style.setProperty('--btn-ox', ox + 'px');
      if (oy) elBtn.style.setProperty('--btn-oy', oy + 'px');
      if (!editing && ldFlag(LDc, 'customCursor', true) && b.cursorOn) {
        elBtn.setAttribute('data-cursor', b.cursorStyle || 'invert');
        elBtn.setAttribute('data-cursor-label', b.cursorText || b.label || 'GO');
      }
      return elBtn;
    }

    var outGroups = { 'below-text': [], 'above-text': [], 'beside-text': [], 'on-media-bl': [], 'on-media-br': [] };
    outBtns.forEach(function (b) {
      var op = b.outsidePos;
      if (!Object.prototype.hasOwnProperty.call(outGroups, op)) op = 'below-text';
      outGroups[op].push(b);
    });
    if (outGroups['on-media-bl'].length) {
      var mBl = h('span', { class: 'project-card-media-btns is-bl' });
      outGroups['on-media-bl'].forEach(function (b) { mBl.appendChild(buildOutsideCardBtn(b)); });
      media.appendChild(mBl);
    }
    if (outGroups['on-media-br'].length) {
      var mBr = h('span', { class: 'project-card-media-btns is-br' });
      outGroups['on-media-br'].forEach(function (b) { mBr.appendChild(buildOutsideCardBtn(b)); });
      media.appendChild(mBr);
    }

    var bodyBtnCount = outGroups['above-text'].length + outGroups['beside-text'].length + outGroups['below-text'].length;
    if (it.title || it.meta || bodyBtnCount) {
      var ttl = null;
      if (it.title || it.meta) {
        ttl = h('span', { class: 'project-title' });
        var titleColor = pc.cardTitleFg || pc.title || pc.titleFg || pc.cardFg;
        if (hv(titleColor)) ttl.style.color = titleColor;
        (it.title || '').split('').forEach(function (ch, k) {
          var gi = h('i', { text: ch === ' ' ? '\u00a0' : ch });
          gi.style.setProperty('--i', k);
          ttl.appendChild(gi);
        });
      }
      var metaEl = null;
      if (it.meta) {
        metaEl = h('span', { class: 'project-meta', text: it.meta });
        var metaColor = pc.cardMetaFg || pc.meta || pc.metaFg;
        if (hv(metaColor)) metaEl.style.color = metaColor;
      }
      function makeOutBox(arr, slotName) {
        if (!arr.length) return null;
        var box = h('span', { class: 'project-card-btns is-' + slotName });
        var al = arr[0] && (arr[0].align === 'center' || arr[0].align === 'right') ? arr[0].align : 'left';
        box.setAttribute('data-align', al);
        arr.forEach(function (b) { box.appendChild(buildOutsideCardBtn(b)); });
        return box;
      }
      var bodySpan = h('span', {
        class: 'project-body' + (outGroups['beside-text'].length ? ' has-side-btns' : '')
      },
        makeOutBox(outGroups['above-text'], 'above-text'),
        ttl,
        metaEl,
        makeOutBox(outGroups['beside-text'], 'beside-text'),
        makeOutBox(outGroups['below-text'], 'below-text'));
      card.appendChild(bodySpan);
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

  function isGalleryAudioEntry(m) {
    if (!m) return false;
    if (m.type === 'audio') return true;
    var s = String(m.src || '').trim();
    return /\.(mp3|wav|ogg|flac|m4a|aac|opus|aiff|weba)(\?|#|$)/i.test(s);
  }

  function isGalleryFileEntry(m) {
    if (!m) return false;
    if (m.type === 'file') return true;
    if (m.type === 'video' || m.type === 'audio' || m.embed) return false;
    var s = String(m.src || '').trim();
    if (!s) return false;
    if (isDirectImageUrl(s) || isDirectVideoUrl(s) || embedSrc(s)) return false;
    if (/^files\//i.test(s)) return true;
    if (!/^https?:/i.test(s)) return true;
    return /\.(pdf|zip|rar|7z|tar|gz|blend|fbx|obj|glb|gltf|psd|ai|txt|md|json|csv|exe|dmg|ttf|otf|woff2?)(\?|#|$)/i.test(s);
  }

  /* The first still picture in a gallery, used as a card cover when the card
     has no picture of its own. Videos, audio, files and embeds are skipped. */
  function firstPicture(owner) {
    var list = (owner && Array.isArray(owner.media)) ? owner.media : [];
    for (var k = 0; k < list.length; k++) {
      var m = list[k];
      if (!m || !m.src) continue;
      if (m.embed || m.type === 'video' || embedSrc(m.src)) continue;
      if (isDirectVideoUrl(m.src) || isGalleryFileEntry(m) || isGalleryAudioEntry(m)) continue;
      return m.src;
    }
    return '';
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
  }

  /* Claude's expanding preview. It grows the real box (left/top/width/height)
     so the text reflows at full size instead of being scaled up. */
  var ptInst = null;
  function ptProjects() {
    return ensureProjects().items.map(function (p, idx) {
      var topEmb = p.video && !isDirectVideoUrl(p.video) ? embedSrc(p.video, true) : '';
      return {
        /* every project needs a unique id or the preview drops it */
        id: p.id || ('proj-' + idx),
        title: p.title || 'Project',
        meta: p.meta || '',
        img: p.image ? imgSrc(p.image) : '',
        video: p.video ? (topEmb ? formatEmbedIframeSrc(topEmb) : imgSrc(p.video)) : '',
        videoEmbed: !!topEmb,
        videoAspect: p.video ? extractMediaAspect({ src: p.video, aspect: p.videoAspect }) : 0,
        description: p.description || '',
        url: p.url || '',
        urlLabel: p.urlLabel || '',
        urlModalPos: p.urlModalPos || 'above-nav',
        urlAlign: p.urlAlign || 'left',
        urlScale: Math.max(50, Math.min(200, Number(p.urlScale) || 100)),
        urlOffsetX: Number(p.urlOffsetX) || 0,
        urlOffsetY: Number(p.urlOffsetY) || 0,
        buttons: projectButtonsOf(p),
        colors: p.colors ? clone(p.colors) : {},
        gallery: (Array.isArray(p.media) ? p.media : []).filter(function (m) {
          return m && (m.src || (m.type === 'video' && (m.embed || m.url)));
        }).map(function (m) {
          var isVidFile = isDirectVideoUrl(m.src);
          var isAudio = !isVidFile && isGalleryAudioEntry(m);
          var isFile = !isVidFile && !isAudio && isGalleryFileEntry(m);
          var gEmb = (!isVidFile && !isAudio && !isFile)
            ? ((m.embed && safeEmbedHttpUrl(m.embed)) || embedSrc(m.src || m.url || '', m.type === 'video'))
            : '';
          var isEmbed = !!gEmb;
          var ar = extractMediaAspect(m);
          return {
            src: isEmbed ? formatEmbedIframeSrc(gEmb) : imgSrc(m.src),
            caption: m.caption || '',
            embed: isEmbed,
            aspect: Number(ar) > 0 ? Number(ar) : 0,
            video: !isEmbed && !isAudio && !isFile && (m.type === 'video' || isVidFile),
            audio: isAudio,
            file: isFile,
            name: m.name || '',
            size: Number(m.size) || 0,
            ext: m.ext || ''
          };
        })
      };
    });
  }
  var ptWarned = false;
  var ptEventsBound = false;
  function syncPreviewBtns() {
    var btns = document.querySelectorAll('[data-pt-preview-idx]');
    if (!btns.length) return;
    var active = ptInst && ptInst.isOpen() ? ptInst.getCurrentIndex() : openIdx;
    Array.prototype.forEach.call(btns, function (btn) {
      var idx = Number(btn.getAttribute('data-pt-preview-idx'));
      var on = active === idx && active >= 0;
      btn.textContent = on ? 'Close preview' : 'Preview open project';
    });
  }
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
        getMotionStyle: function () { return normTransitionStyle(S.layout && S.layout.transitionStyle); },
        getPhoneAnim: function () { return normPhoneProjectAnim(S.layout && S.layout.phoneProjectAnim); },
        /* lets 'Next' find the card for any project, however many there are */
        cardFor: function (n) { return document.querySelector('.project[data-pi="' + n + '"]'); },
        onAction: function (btn, _proj, ev) {
          if (editing) {
            if (ev && ev.preventDefault) ev.preventDefault();
            toast('Click the eye icon to preview, or exit editing to follow buttons.');
            return false;
          }
          var act = (btn && btn.action) || 'link';
          if (act !== 'link') {
            navigateButtonRedirect(btn, { fromModal: true });
            return false;
          }
          var safe = safeUrl((btn && btn.url) || '#');
          if (safe === '#') {
            if (ev && ev.preventDefault) ev.preventDefault();
            return false;
          }
        }
      });
      if (!ptEventsBound) {
        ptEventsBound = true;
        ['pt:opened', 'pt:closed', 'pt:change'].forEach(function (evName) {
          document.addEventListener(evName, syncPreviewBtns);
        });
      }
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
        if (api.isOpen()) {
          var curI = api.getCurrentIndex();
          if (curI === i) return;
          api.go(i - curI);
          return;
        }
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
      if (src && src.parentNode) src.parentNode.insertBefore(d, src.nextSibling);
      else if (view) view.appendChild(d);
      if (d.scrollIntoView) d.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (view) view.classList.remove('has-open');
      return;
    }

    if (!view) return;
    var sheet = detailSheet(it, i);
    view.appendChild(sheet);
    view.classList.add('has-open');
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

  function closeAllOverlays(opts) {
    var immediate = !!(opts && opts.immediate);
    if (shopModalEl) closeShopModal();
    Array.prototype.forEach.call(document.querySelectorAll('.sheet-back'), function (el) {
      if (!editing) el.remove();
    });
    if (ptInst && ptInst.isOpen()) {
      ptInst.close({ immediate: immediate });
    }
    closeDetail();
    openIdx = -1;
    syncPreviewBtns();
  }
  window.__testlabsCloseOverlays = closeAllOverlays;

  function mediaEl(m) {
    if (!m || !m.src) return null;
    var fig = h('figure', { class: 'pmedia' });
    var isVidFile = isDirectVideoUrl(m.src);
    var isAudio = !isVidFile && isGalleryAudioEntry(m);
    var isFile = !isVidFile && !isAudio && isGalleryFileEntry(m);
    var mEmb = (!isVidFile && !isAudio && !isFile)
      ? ((m.embed && safeEmbedHttpUrl(m.embed)) || embedSrc(m.src, m.type === 'video'))
      : '';
    if (mEmb) {
      fig.appendChild(vidBox(mEmb, extractMediaAspect(m)));
    } else if (!isAudio && !isFile && badVideoLink(m.src)) {
      fig.appendChild(h('p', { class: 'vid-bad', text: 'This video link is not supported' }));
    } else if (m.type === 'video' || isVidFile) {
      fig.appendChild(videoEl(m.src, null, extractMediaAspect(m)));
    } else if (isAudio || isFile) {
      var fName = m.name || (String(m.src || '').split('/').pop() || 'file').split('?')[0];
      var fExt = (m.ext || extensionOfFile(fName) || (isAudio ? 'AUDIO' : 'FILE')).toUpperCase();
      var fSize = formatFileSize(m.size);
      fig.appendChild(h('div', { class: 'pv-file' },
        h('span', { class: 'pv-file-badge', text: fExt }),
        h('p', { class: 'pv-file-name', text: fName }),
        fSize ? h('p', { class: 'pv-file-meta', text: fSize }) : null,
        isAudio ? h('audio', { controls: 'controls', preload: 'metadata', src: imgSrc(m.src) }) : null,
        h('a', { class: 'btn pv-file-dl', href: imgSrc(m.src), download: fName, text: 'Download' })
      ));
    } else {
      fig.appendChild(imgEl(m.src));
    }
    if (m.caption) fig.appendChild(h('figcaption', { text: m.caption }));
    return fig;
  }

  function detailBody(it, i) {
    var d = h('article', { class: 'pdetail' });
    if (window.ProjectTransition && window.ProjectTransition._internal && window.ProjectTransition._internal.resolveProjectTheme) {
      var vars = window.ProjectTransition._internal.resolveProjectTheme(it);
      Object.keys(vars).forEach(function (k) { d.style.setProperty(k, vars[k]); });
    }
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

    var detailBtns = projectButtonsOf(it);
    if (detailBtns.length) {
      var actsRow = h('div', { class: 'pdetail-actions' });
      detailBtns.forEach(function (b) {
        var act = b.action || 'link';
        var stCls = 'btn pdetail-link' + (b.style === 'accent' ? ' main' : '');
        var elBtn;
        if (act === 'link') {
          var href = safeUrl(b.url || '#');
          elBtn = h('a', { class: stCls, href: href, text: b.label || 'Visit' });
          if (b.openTarget !== 'same' && /^https?:/i.test(href)) {
            elBtn.target = '_blank';
            elBtn.rel = 'noopener noreferrer';
          }
          elBtn.addEventListener('click', function (e) { if (editing || href === '#') e.preventDefault(); });
        } else {
          elBtn = h('button', { class: stCls, type: 'button', text: b.label || 'Open', onclick: function () {
            if (!editing) navigateButtonRedirect(b, { fromModal: true });
          } });
        }
        paintBtn(elBtn, b);
        actsRow.appendChild(elBtn);
      });
      d.appendChild(actsRow);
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
      slides.forEach(function (el, j) {
        el.hidden = j !== k;
        if (j !== k) {
          var v = el.querySelector('video');
          if (v && !v.paused) { try { v.pause(); } catch (e) {} }
        }
      });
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
  var VIDEO_ASPECT_PRESETS = [
    [0, 'Auto'],
    [1, '1:1'],
    [16 / 9, '16:9'],
    [9 / 16, '9:16'],
    [4 / 3, '4:3'],
    [4 / 5, '4:5'],
    [2 / 3, '2:3']
  ];

  function aspectShortLabel(ar) {
    var v = parseAspectValue(ar);
    if (!v) return 'Auto';
    for (var i = 1; i < VIDEO_ASPECT_PRESETS.length; i++) {
      if (Math.abs(VIDEO_ASPECT_PRESETS[i][0] - v) < 0.03) return VIDEO_ASPECT_PRESETS[i][1];
    }
    if (v > 0.96 && v < 1.04) return '1:1';
    return v.toFixed(2);
  }

  function nextAspectCycle(ar) {
    var v = parseAspectValue(ar);
    if (!v) return VIDEO_ASPECT_PRESETS[1][0];
    for (var i = 1; i < VIDEO_ASPECT_PRESETS.length; i++) {
      if (Math.abs(VIDEO_ASPECT_PRESETS[i][0] - v) < 0.03) {
        return VIDEO_ASPECT_PRESETS[(i + 1) % VIDEO_ASPECT_PRESETS.length][0];
      }
    }
    return 0;
  }

  function aspectChipRow(curVal, onChange) {
    var cur = parseAspectValue(curVal);
    var row = h('div', { class: 'ar-chips' });
    row.appendChild(h('span', { class: 'note', style: 'width:100%;margin:0', text: 'Video shape (pick 1:1 for square videos)' }));
    var btns = [];
    function syncActive(selected) {
      btns.forEach(function (entry) {
        var on = entry.val === 0 ? !selected : (selected > 0 && Math.abs(selected - entry.val) < 0.03);
        entry.btn.classList.toggle('on', !!on);
      });
    }
    VIDEO_ASPECT_PRESETS.forEach(function (p) {
      var on = p[0] === 0 ? !cur : (cur > 0 && Math.abs(cur - p[0]) < 0.03);
      var b = h('button', {
        class: 'chip' + (on ? ' on' : ''),
        type: 'button',
        text: p[1],
        onclick: function () {
          cur = p[0];
          syncActive(cur);
          onChange(p[0]);
        }
      });
      btns.push({ val: p[0], btn: b });
      row.appendChild(b);
    });
    return row;
  }

  function probeVideoAspect(src) {
    return new Promise(function (resolve) {
      if (!src) { resolve(0); return; }
      var v = document.createElement('video');
      v.preload = 'metadata';
      v.muted = true;
      var done = false;
      function finish(ar) {
        if (done) return;
        done = true;
        v.removeAttribute('src');
        try { v.load(); } catch (e) {}
        resolve(ar || 0);
      }
      var timer = setTimeout(function () { finish(0); }, 2500);
      v.addEventListener('loadedmetadata', function () {
        clearTimeout(timer);
        finish(v.videoWidth > 0 && v.videoHeight > 0 ? (v.videoWidth / v.videoHeight) : 0);
      }, { once: true });
      v.addEventListener('error', function () {
        clearTimeout(timer);
        finish(0);
      }, { once: true });
      v.src = src;
    });
  }

  function mediaRow(list, m, k) {
    var row = h('div', { class: 'mrow' });
    var th = h('span', { class: 'mthumb' });
    var isAudio = isGalleryAudioEntry(m);
    var isFile = !isAudio && isGalleryFileEntry(m);
    var isVid = !isAudio && !isFile && (m.type === 'video' || !!m.embed || isDirectVideoUrl(m.src) || !!embedSrc(m.src));
    if (isVid) {
      th.appendChild(h('span', { text: 'VID' }));
    } else if (isAudio) {
      th.appendChild(h('span', { text: 'AUD' }));
    } else if (isFile) {
      var badge = (m.ext || extensionOfFile(m.name || m.src) || 'FILE').toUpperCase().slice(0, 5);
      th.appendChild(h('span', { text: badge }));
    } else {
      var im = h('img', { src: imgSrc(m.src), alt: '' });
      im.addEventListener('error', function () { im.remove(); });
      th.appendChild(im);
    }
    row.appendChild(th);
    var displayName = m.name || ((m.src || '').split('/').pop() || m.src);
    var sizeText = (isFile || isAudio) && m.size ? formatFileSize(m.size) : '';
    row.appendChild(h('span', { class: 'mname', text: displayName, title: displayName }));
    if (sizeText) row.appendChild(h('span', { class: 'msize', text: sizeText }));
    if (isVid) {
      row.appendChild(h('button', {
        class: 'ib mrow-ar',
        type: 'button',
        title: 'Cycle video aspect ratio (Auto, 1:1, 16:9, 9:16, 4:3, 4:5, 2:3)',
        text: aspectShortLabel(extractMediaAspect(m)),
        onclick: function () {
          var next = nextAspectCycle(extractMediaAspect(m));
          if (next > 0) m.aspect = next;
          else delete m.aspect;
          chg(); renderInspector();
        }
      }));
    }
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
    var inp = h('input', { type: 'text', placeholder: 'Paste Google Drive, YouTube, embed or image link', autocomplete: 'off', spellcheck: 'false' });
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
      : (kind === 'gif' ? '.gif,image/gif' : 'image/*,.gif');
    inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      setTimeout(function () { if (inp.parentNode) inp.remove(); }, 0);
      if (!f) return;
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      var isGif = ext === 'gif' || f.type === 'image/gif';
      if (kind === 'video' || isGif) {
        if (f.size > VIDEO_MAX) {
          toast('That file is ' + Math.round(f.size / 1048576) + ' MB. The limit is ' + VIDEO_MAX_MB + ' MB — paste a Google Drive or video link for anything bigger.');
          return;
        }
        var fr = new FileReader();
        fr.onerror = function () { toast('I could not open that file.'); };
        fr.onload = function () {
          var path = (kind === 'video' ? 'videos/' : 'images/') + Date.now().toString(36) + '.' + (ext || (isGif ? 'gif' : 'bin'));
          pending[path] = { b64: String(fr.result).split(',')[1] || '', url: fr.result };
          toast(isGif ? 'GIF added (animation kept). Tap Save to publish it.' : 'Added. Tap Save to publish it.');
          if (kind === 'video') {
            probeVideoAspect(String(fr.result)).then(function (ar) {
              done(path, ar);
            });
          } else {
            done(path);
          }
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

  function storeRawDroppedFile(f, dir, ext, typeName, done) {
    if (f.size > VIDEO_MAX) {
      toast((f.name || 'That file') + ' is ' + Math.round(f.size / 1048576) + ' MB. The limit is ' + VIDEO_MAX_MB + ' MB.');
      done(null);
      return;
    }
    var fr = new FileReader();
    fr.onerror = function () {
      toast('Could not read ' + (f.name || 'that file') + '.');
      done(null);
    };
    fr.onload = function () {
      var salt = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
      var stem = sanitizeDropBaseName(f.name);
      var cleanExt = ext ? ('.' + ext) : '';
      var path = dir + '/' + stem + '-' + salt + cleanExt;
      var dataUrl = String(fr.result || '');
      pending[path] = { b64: dataUrl.split(',')[1] || '', url: dataUrl };
      if (typeName === 'video') {
        probeVideoAspect(dataUrl).then(function (ar) {
          var vEnt = { src: path, type: 'video', name: f.name || stem + cleanExt, size: f.size };
          if (ar > 0) vEnt.aspect = ar;
          done(vEnt);
        });
      } else if (typeName === 'audio') {
        done({ src: path, type: 'audio', name: f.name || stem + cleanExt, size: f.size, ext: (ext || 'AUD').toUpperCase(), mime: f.type || '' });
      } else if (typeName === 'svg' || typeName === 'gif') {
        done({ src: path, name: f.name || stem + cleanExt });
      } else {
        done({ src: path, type: 'file', name: f.name || stem + cleanExt, size: f.size, ext: (ext || 'FILE').toUpperCase(), mime: f.type || '' });
      }
    };
    fr.readAsDataURL(f);
  }

  function ingestGalleryFile(f, done) {
    if (!f) { done(null); return; }
    var info = classifyDroppedFile(f.name, f.type);
    if (info.kind === 'gif') {
      storeRawDroppedFile(f, 'images', 'gif', 'gif', done);
      return;
    }
    if (info.kind === 'svg') {
      storeRawDroppedFile(f, 'images', 'svg', 'svg', done);
      return;
    }
    if (info.kind === 'video') {
      storeRawDroppedFile(f, 'videos', info.ext || 'mp4', 'video', done);
      return;
    }
    if (info.kind === 'audio') {
      storeRawDroppedFile(f, 'files', info.ext || 'mp3', 'audio', done);
      return;
    }
    if (info.kind === 'image') {
      readPicture(f, 'gal', function (path) {
        done({ src: path, name: f.name || '' });
      }, function () {
        /* Browser could not decode exotic image format on canvas; keep original file safely. */
        storeRawDroppedFile(f, 'files', info.ext || 'bin', 'file', done);
      });
      return;
    }
    storeRawDroppedFile(f, 'files', info.ext || 'bin', 'file', done);
  }

  function ingestGalleryFiles(files, list, onState, onFinish) {
    var arr = Array.prototype.slice.call(files || []).filter(Boolean);
    if (!arr.length) return;
    if (onState) onState(true, arr.length);
    var idx = 0, added = 0;
    function next() {
      if (idx >= arr.length) {
        if (onState) onState(false, added);
        if (added > 0) {
          toast(added === 1 ? 'File added. Tap Save to publish it.' : (added + ' files added. Tap Save to publish them.'));
          if (onFinish) onFinish(added);
        }
        return;
      }
      var f = arr[idx++];
      ingestGalleryFile(f, function (entry) {
        if (entry && entry.src) {
          list.push(entry);
          added++;
        }
        next();
      });
    }
    next();
  }

  function attachDropTarget(targetEl, highlightEl, onFiles) {
    if (!targetEl) return;
    var depth = 0;
    function hasFiles(ev) {
      var dt = ev && ev.dataTransfer;
      if (!dt) return false;
      if (dt.files && dt.files.length) return true;
      var types = dt.types;
      if (!types) return false;
      for (var i = 0; i < types.length; i++) {
        if (types[i] === 'Files') return true;
      }
      return false;
    }
    targetEl.addEventListener('dragenter', function (ev) {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      ev.stopPropagation();
      depth++;
      if (highlightEl) highlightEl.classList.add('over');
    });
    targetEl.addEventListener('dragover', function (ev) {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
      if (highlightEl && !highlightEl.classList.contains('over')) highlightEl.classList.add('over');
    });
    targetEl.addEventListener('dragleave', function (ev) {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      ev.stopPropagation();
      depth = Math.max(0, depth - 1);
      if (depth === 0 && highlightEl) highlightEl.classList.remove('over');
    });
    targetEl.addEventListener('drop', function (ev) {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      ev.stopPropagation();
      depth = 0;
      if (highlightEl) highlightEl.classList.remove('over');
      var files = ev.dataTransfer && ev.dataTransfer.files;
      if (files && files.length) onFiles(files);
    });
  }

  /* ---------- reusing media that is already on the site or in GitHub ---------- */
  function siteMediaList(extraList) {
    var out = [], seen = {};
    function add(src) {
      if (!src || typeof src !== 'string') return;
      var s = src.trim();
      if (!s || /^(data:|blob:)/i.test(s) || /^files\//i.test(s)) return;
      if (isGalleryFileEntry({ src: s }) || isGalleryAudioEntry({ src: s })) return;
      if (seen[s]) return;
      seen[s] = 1;
      var video = embedSrc(s) ? true : /\.(mp4|webm|ogv|mov|m4v)(\?|#|$)/i.test(s);
      out.push({ src: s, video: video, name: (s.split('/').pop() || s).split('?')[0] });
    }
    function addItem(it) {
      if (!it || typeof it !== 'object') return;
      add(it.image);
      add(it.video);
      (Array.isArray(it.media) ? it.media : []).forEach(function (m) {
        if (!m) return;
        add(m.src);
        if (m.embed) add(m.embed);
      });
    }
    add(S.banner);
    add(S.logo);
    (S.buttons || []).forEach(addItem);
    (S.work.items || []).forEach(addItem);
    (S.workPage && S.workPage.buttons || []).forEach(addItem);
    (S.landing && S.landing.cards || []).forEach(addItem);
    (S.landing && S.landing.buttons || []).forEach(addItem);
    (S.choose ? [S.choose.work, S.choose.network] : []).forEach(addItem);
    (S.projects && S.projects.items || []).forEach(addItem);
    [S.shop].concat(Array.isArray(S.customPages) ? S.customPages : []).forEach(function (pg) {
      if (!pg) return;
      (pg.buttons || []).forEach(addItem);
      (pg.items || []).forEach(addItem);
    });
    Object.keys(pending).forEach(function (p) {
      if (/^(images|videos)\//i.test(p)) add(p);
    });
    (Array.isArray(extraList) ? extraList : []).forEach(add);
    return out;
  }

  var repoMediaCache = null;
  var repoMediaPromise = null;
  function loadRepoMedia() {
    if (repoMediaCache) return Promise.resolve(repoMediaCache);
    if (repoMediaPromise) return repoMediaPromise;
    var cfg = Object.assign(guessCfg(), getCfg() || {});
    if (!cfg.owner || !cfg.repo) return Promise.resolve([]);
    var hdrs = { 'Accept': 'application/vnd.github+json' };
    if (cfg.token) hdrs.Authorization = 'Bearer ' + cfg.token;
    var ref = cfg.branch ? ('?ref=' + encodeURIComponent(cfg.branch)) : '';
    function readDir(dir, rx) {
      return fetch('https://api.github.com/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo) + '/contents/' + dir + ref, { headers: hdrs })
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (arr) {
          if (!Array.isArray(arr)) return [];
          return arr.filter(function (f) { return f && f.type === 'file' && rx.test(f.name || ''); })
            .map(function (f) { return f.path || (dir + '/' + f.name); });
        })
        .catch(function () { return []; });
    }
    repoMediaPromise = Promise.all([
      readDir('images', /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i),
      readDir('videos', /\.(mp4|webm|ogv|mov|m4v)$/i)
    ]).then(function (res) {
      repoMediaCache = res[0].concat(res[1]);
      return repoMediaCache;
    }).catch(function () {
      repoMediaPromise = null;
      return [];
    });
    return repoMediaPromise;
  }

  var mediaPickEl = null;
  var mediaPickKey = null;
  function closeMediaPicker() {
    if (mediaPickKey) { document.removeEventListener('keydown', mediaPickKey, true); mediaPickKey = null; }
    if (mediaPickEl && mediaPickEl.parentNode) mediaPickEl.remove();
    mediaPickEl = null;
  }

  function openMediaPicker(kind, done) {
    closeMediaPicker();
    var wantVideo = kind === 'video';
    var all = siteMediaList(repoMediaCache).filter(function (m) { return wantVideo ? m.video : !m.video; });
    var emptyText = wantVideo ? 'No videos on the site yet.' : 'No pictures on the site yet — add one first.';
    var title = wantVideo ? 'Reuse a video' : 'Reuse a picture';

    var back = h('div', { class: 'sheet-back chrome' });
    var sheetEl = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
    sheetEl.appendChild(h('div', { class: 'sheet-head' },
      h('strong', { text: title }),
      h('button', { class: 'x', type: 'button', text: 'Close', onclick: closeMediaPicker })));

    var body = h('div', { class: 'sheet-body' });
    body.appendChild(h('p', { class: 'note', text: wantVideo
      ? 'Videos already on the site or in your GitHub repo. Picking one reuses the same file, so nothing is uploaded twice.'
      : 'Pictures already on the site or in your GitHub repo. Picking one reuses the same file, so nothing is uploaded twice.' }));

    var search = h('input', { type: 'text', class: 'mpick-search', placeholder: 'Search by file name', autocomplete: 'off', spellcheck: 'false' });
    var grid = h('div', { class: 'mpick-grid' });
    var empty = h('p', { class: 'note', text: emptyText });
    body.appendChild(search);
    body.appendChild(grid);
    body.appendChild(empty);
    body.appendChild(h('p', { class: 'note', text: 'One file, many places: the exact same file is reused wherever you pick it.' }));

    function pick(src) {
      closeMediaPicker();
      done(src);
    }
    function paint() {
      var q = (search.value || '').trim().toLowerCase();
      grid.textContent = '';
      var shown = 0;
      all.forEach(function (m) {
        if (q && m.name.toLowerCase().indexOf(q) < 0) return;
        shown++;
        var cell = h('button', { class: 'mpick', type: 'button', title: m.src, onclick: function () { pick(m.src); } });
        var thumb = h('span', { class: 'mpick-thumb' });
        if (m.video) thumb.appendChild(h('span', { text: 'VID' }));
        else thumb.appendChild(h('img', { src: imgSrc(m.src), alt: '', loading: 'lazy' }));
        cell.appendChild(thumb);
        cell.appendChild(h('span', { class: 'mpick-name', text: m.name }));
        grid.appendChild(cell);
      });
      empty.hidden = shown > 0;
      empty.textContent = shown ? '' : emptyText;
    }
    search.addEventListener('input', paint);

    sheetEl.appendChild(body);
    back.appendChild(sheetEl);
    back.addEventListener('click', function (e) { if (e.target === back) closeMediaPicker(); });
    mediaPickKey = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMediaPicker(); }
    };
    document.addEventListener('keydown', mediaPickKey, true);
    document.body.appendChild(back);
    mediaPickEl = back;
    paint();
    if (!all.length) empty.setAttribute('tabindex', '-1');
    else search.focus();

    if (!repoMediaCache) {
      loadRepoMedia().then(function (extra) {
        if (mediaPickEl !== back || !extra || !extra.length) return;
        all = siteMediaList(extra).filter(function (m) { return wantVideo ? m.video : !m.video; });
        paint();
      });
    }
  }

  /* One gallery editor shared by work projects and shop / custom-page cards. */
  function galleryEditor(body, owner, note) {
    section(body, 'Gallery');
    body.appendChild(h('p', { class: 'note', text: note || 'Drop any files here or use the buttons below. Images, GIFs, videos, audio, ZIP, PDF and other files stay in order when opened.' }));
    var list = ensureMedia(owner);
    var galList = h('div', { class: 'gal-list' });
    if (!list.length) galList.appendChild(h('p', { class: 'note', text: 'Nothing in the gallery yet.' }));
    list.forEach(function (m, k) { galList.appendChild(mediaRow(list, m, k)); });

    var dzTitle = h('span', { class: 'dropzone-title', text: 'Drop any files here' });
    var dzSub = h('span', { class: 'dropzone-sub', text: 'Click or drag images, GIFs, videos, audio, ZIP, PDF, 3D or any file type' });
    var dzBtn = h('button', {
      class: 'dropzone',
      type: 'button',
      'aria-label': 'Drop any files here or click to browse all file types'
    }, dzTitle, dzSub);

    function handleGalleryFiles(files) {
      ingestGalleryFiles(files, list, function (busyDrop, count) {
        dzBtn.classList.toggle('busy', !!busyDrop);
        if (busyDrop) {
          dzTitle.textContent = count > 1 ? ('Reading ' + count + ' files…') : 'Reading file…';
        } else {
          dzTitle.textContent = 'Drop any files here';
        }
      }, function () {
        chg();
        renderInspector();
      });
    }

    dzBtn.addEventListener('click', function () {
      if (pickInput && pickInput.parentNode) pickInput.remove();
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.multiple = true;
      inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;';
      inp.addEventListener('change', function () {
        var files = inp.files;
        setTimeout(function () { if (inp.parentNode) inp.remove(); }, 0);
        if (files && files.length) handleGalleryFiles(files);
      });
      pickInput = inp;
      document.body.appendChild(inp);
      inp.click();
    });

    attachDropTarget(dzBtn, dzBtn, handleGalleryFiles);
    attachDropTarget(galList, galList, handleGalleryFiles);
    galList.appendChild(dzBtn);
    body.appendChild(galList);
    body.appendChild(h('div', { class: 'row' },
      sb('Add image', function () { pickMedia('image', function (p) { list.push({ src: p }); chg(); renderInspector(); }); }),
      sb('Add GIF', function () { pickMedia('gif', function (p) { list.push({ src: p }); chg(); renderInspector(); }); }),
      sb('Add video', function () {
        pickMedia('video', function (p, ar) {
          var ent = { src: p, type: 'video' };
          if (ar > 0) ent.aspect = ar;
          list.push(ent); chg(); renderInspector();
        });
      })
    ));
    body.appendChild(h('div', { class: 'row' },
      sb('Reuse a picture / GIF', function () {
        openMediaPicker('image', function (p) { list.push({ src: p }); chg(); renderInspector(); });
      }),
      sb('Reuse a video', function () {
        openMediaPicker('video', function (p) {
          var ent = { src: p, type: 'video' };
          list.push(ent);
          probeVideoAspect(imgSrc(p)).then(function (ar) {
            if (ar > 0) { ent.aspect = ar; chg(); renderInspector(); }
          });
          chg(); renderInspector();
        });
      })
    ));
    addLinkRow(body, function (url) {
      var entry = { src: url };
      var emb = embedSrc(url);
      if (emb) {
        entry.type = 'video';
        entry.url = url;
        entry.embed = emb;
        entry.src = emb;
        var ar = extractMediaAspect({ url: url, src: url, embed: emb });
        if (ar > 0) entry.aspect = ar;
        else resolveEmbedAspectAsync(emb, url).then(function (r) { if (r > 0) { entry.aspect = r; chg(); renderInspector(); } });
      }
      list.push(entry); chg(); renderInspector();
    });

    /* ---- video by embed link ---- */
    section(body, 'Video by embed link');
    var vin = h('input', {
      type: 'text',
      placeholder: 'Google Drive, YouTube, Vimeo, any video link or embed code',
      autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false'
    });
    vin.className = 'inp';
    var chosenEmbedAR = 0;
    var vmsg = h('p', { class: 'note' });
    var vprev = h('div', { class: 'vid-prev' });
    function syncPreviewAR(ar) {
      if (ar > 0) vprev.style.setProperty('--vid-prev-ar', String(ar));
      else vprev.style.removeProperty('--vid-prev-ar');
    }
    var seq = 0;
    function checkLink() {
      var raw = vin.value.trim();
      var my = ++seq;
      vmsg.textContent = ''; vmsg.style.color = ''; vprev.textContent = '';
      if (!raw) return;
      if (isDirectVideoUrl(raw) && !/<(?:iframe|embed)\b/i.test(raw)) {
        syncPreviewAR(chosenEmbedAR);
        vmsg.textContent = 'Video ready — press Add video to put it in the gallery';
        var vidElPrev = videoEl(raw, null, chosenEmbedAR);
        vidElPrev.addEventListener('loadedmetadata', function () {
          if (my !== seq || chosenEmbedAR) return;
          if (vidElPrev.videoWidth > 0 && vidElPrev.videoHeight > 0) {
            syncPreviewAR(vidElPrev.videoWidth / vidElPrev.videoHeight);
          }
        });
        vprev.appendChild(vidElPrev);
        return;
      }
      embedUrl(raw).then(function (res) {
        if (my !== seq) return;
        if (!res) { vmsg.style.color = '#ff6b6b'; vmsg.textContent = 'This video link is not supported'; return; }
        var detectedAR = chosenEmbedAR || parseEmbedDims(raw) || extractMediaAspect({ url: raw, src: raw, embed: res });
        syncPreviewAR(detectedAR);
        vmsg.textContent = 'Video ready — press Add video to put it in the gallery';
        vprev.appendChild(h('iframe', {
          src: formatEmbedIframeSrc(res),
          allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media',
          allowfullscreen: 'allowfullscreen'
        }));
        if (!detectedAR) {
          resolveEmbedAspectAsync(res, raw).then(function (resolvedAR) {
            if (my !== seq || chosenEmbedAR) return;
            if (resolvedAR > 0) syncPreviewAR(resolvedAR);
          });
        }
      });
    }
    vin.addEventListener('input', checkLink);
    body.appendChild(aspectChipRow(chosenEmbedAR, function (v) {
      chosenEmbedAR = v;
      if (vprev.firstChild) {
        var firstTag = vprev.firstChild.tagName;
        if (firstTag === 'VIDEO') {
          if (v > 0) vprev.firstChild.style.aspectRatio = String(v);
          else if (vprev.firstChild.videoWidth > 0 && vprev.firstChild.videoHeight > 0) {
            vprev.firstChild.style.aspectRatio = vprev.firstChild.videoWidth + ' / ' + vprev.firstChild.videoHeight;
          } else vprev.firstChild.style.removeProperty('aspect-ratio');
        }
        syncPreviewAR(v || parseEmbedDims(vin.value.trim()) || 0);
      }
    }));
    body.appendChild(h('div', { class: 'row' },
      sb('Add video (embed link)', function () {
        var raw = vin.value.trim();
        if (!raw) { vin.focus(); return; }
        if (isDirectVideoUrl(raw) && !/<(?:iframe|embed)\b/i.test(raw)) {
          var vEntry = { type: 'video', src: raw };
          if (chosenEmbedAR > 0) {
            vEntry.aspect = chosenEmbedAR;
            list.push(vEntry);
            chg(); renderInspector();
          } else {
            probeVideoAspect(imgSrc(raw)).then(function (ar) {
              if (ar > 0) vEntry.aspect = ar;
              list.push(vEntry);
              chg(); renderInspector();
            });
          }
          return;
        }
        embedUrl(raw).then(function (res) {
          if (!res) { vmsg.style.color = '#ff6b6b'; vmsg.textContent = 'This video link is not supported'; return; }
          var entry = { type: 'video', url: raw, embed: res, src: res };
          var ar = chosenEmbedAR || parseEmbedDims(raw) || extractMediaAspect(entry);
          if (ar > 0) {
            entry.aspect = ar;
            list.push(entry);
            chg(); renderInspector();
          } else {
            resolveEmbedAspectAsync(res, raw).then(function (resolvedAR) {
              if (resolvedAR > 0) entry.aspect = resolvedAR;
              list.push(entry);
              chg(); renderInspector();
            });
          }
        });
      }, 'primary')
    ));
    body.appendChild(vin);
    body.appendChild(vmsg);
    body.appendChild(vprev);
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

    var deferNet = shouldDeferViewMedia('network');
    if (sh.banner) {
      var banner = h('div', { class: 'banner' + (S.banner ? ' has' : '') });
      if (S.banner) banner.appendChild(imgEl(S.banner, { defer: deferNet, priority: deferNet ? 'low' : 'high' }));
      else if (editing) banner.appendChild(h('span', { class: 'empty ph', text: 'No banner picture yet' }));
      col.appendChild(wrap('banner', 0, 'Banner', banner));
    }
    if (sh.logo) {
      var logo = h('div', { class: 'logo' + (sh.banner ? ' over' : '') }, h('span', { text: initials(S.name) }));
      if (S.logo) logo.appendChild(imgEl(S.logo, { defer: deferNet, priority: deferNet ? 'low' : 'high' }));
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

    if (S.show.footer !== false) {
      var foot = h('footer');
      var fp = txtEl('p', '', S.footer, 'Footer text');
      if (!editing) {
        fp.hidden = false;
        fp.addEventListener('click', handleFooterTap);
        if (!S.footer) fp.textContent = ' ';
        foot.appendChild(fp);
      } else {
        foot.appendChild(wrap('footer', 0, 'Footer', fp, true));
      }
      col.appendChild(foot);
    }

    app.appendChild(col);
    renderChoose();
    renderWork();
    renderShop();
    renderCustomPages();
    syncOpenShopModal();
    syncPhoneTriggerUI();
    if (editing) renderScreenSwitcher();
    if (ptInst && ptInst.isOpen()) {
      ptInst.refresh(ptProjects());
    }
  }

  /* Scroll the newly opened panel into view and keep it there while the page
     settles. Nothing is hard-coded: the target is re-measured against the box
     that is actually on screen, and Lenis is re-measured before every move. */
  function revealPanel(panelEl) {
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var view = panelEl.closest('.view-scroll') || panelEl.closest('.view') || document.getElementById('view-network');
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
      paintBtn(el, b);
      return wrap('btn', i, 'Button: ' + short(b.label, 16), el);
    }
    if (b.type === 'work') {
      el = h('button', { class: cls, type: 'button', 'aria-expanded': 'false', text: b.label || 'Work with me' });
      paintBtn(el, b);
      el.addEventListener('click', function () {
        if (!panelEl) return;
        var open = panelEl.hidden;
        panelEl.hidden = !open;
        el.setAttribute('aria-expanded', open ? 'true' : 'false');
        var lblNode = el.querySelector('.btn-label') || el;
        lblNode.textContent = open ? 'Close' : (b.label || 'Work with me');
        if (open) revealPanel(panelEl);
      });
      return el;
    }
    var url = safeUrl(b.url);
    el = h('a', { class: cls, href: url, text: b.label || 'Link' });
    paintBtn(el, b);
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
    if (it.image) pic.appendChild(imgEl(it.image, { defer: shouldDeferViewMedia('network') }));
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
  var POS_ANCHORS = [
    ['top-left', 'Top Left', '\u2196'],
    ['top-center', 'Top Center', '\u2191'],
    ['top-right', 'Top Right', '\u2197'],
    ['middle-left', 'Middle Left', '\u2190'],
    ['middle-center', 'Middle Center', '\u2022'],
    ['middle-right', 'Middle Right', '\u2192'],
    ['bottom-left', 'Bottom Left', '\u2199'],
    ['bottom-center', 'Bottom Center', '\u2193'],
    ['bottom-right', 'Bottom Right', '\u2198']
  ];
  function fPosGrid(label, val, on) {
    var cur = val || 'bottom-left';
    var box = h('div', { class: 'f' }, h('span', { text: label }));
    var read = h('span', { class: 'pospick-val' });
    function nameFor(k) {
      var found = POS_ANCHORS.filter(function (p) { return p[0] === k; })[0];
      return found ? found[1] : 'Bottom Left';
    }
    read.textContent = nameFor(cur);
    var grid = h('div', { class: 'posgrid', role: 'group', 'aria-label': label });
    POS_ANCHORS.forEach(function (p) {
      var isOn = p[0] === cur;
      var btn = h('button', {
        type: 'button',
        text: p[2],
        title: p[1],
        'aria-label': p[1],
        'aria-pressed': isOn ? 'true' : 'false'
      });
      if (isOn) btn.classList.add('on');
      btn.addEventListener('click', function () {
        Array.prototype.forEach.call(grid.children, function (c) {
          c.classList.remove('on');
          c.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('on');
        btn.setAttribute('aria-pressed', 'true');
        read.textContent = p[1];
        on(p[0]);
      });
      grid.appendChild(btn);
    });
    box.appendChild(h('div', { class: 'pospick' }, grid, read));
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
  function fFont(label, get, set, sampleText) {
    var box = h('div', { class: 'f' }, h('span', { text: label }));
    var list = h('div', { class: 'fontlist', role: 'group', 'aria-label': label });
    FONT_ORDER.forEach(function (k) {
      if (k === 'custom' && !S.fontFile) return;
      var f = FONTS[k];
      var on = get() === k;
      var b = h('button', { class: 'fontbtn' + (on ? ' on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false' },
        h('b', { text: sampleText || short(S.name || 'Your Name', 16) }), h('small', { text: f.name }));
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
  function fColor(label, get, set, swatches) {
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
    (swatches || GRAYS).forEach(function (g) {
      var b = h('button', { class: 'swc', type: 'button', 'aria-label': g, title: g.toUpperCase() });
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
      else { hex.value = hv(get()) ? get() : ''; toast('Use a hex colour like #181818.'); }
    });
    var reset = sb('Default', function () { put(''); });
    show(false);
    return h('div', { class: 'colorf' },
      h('div', { class: 'chead' }, h('span', { text: label }), h('span', { class: 'cright' }, valTxt, chip)),
      sw,
      h('div', { class: 'crow' }, hex, picker, reset));
  }
  function fSelect(label, opts, val, on) {
    var selEl = h('select', { 'aria-label': label });
    opts.forEach(function (o) {
      var opt = h('option', { value: o[0], text: o[1] });
      if (o[0] === val) opt.selected = true;
      selEl.appendChild(opt);
    });
    selEl.addEventListener('change', function () { on(selEl.value); });
    return h('label', { class: 'f' }, h('span', { text: label }), selEl);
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
      choose.lastChild.textContent = p ? 'Replace image / GIF' : 'Choose image / GIF';
    }
    choose = sb('Choose image / GIF', function () { pickImage(kind, function (p) { set(p); paint(); chg(); }); }, 'primary');
    var reuse = sb('Reuse image / GIF', function () {
      openMediaPicker('image', function (p) { set(p); paint(); chg(); });
    });
    rm = sb('Remove', function () { set(''); paint(); chg(); });
    attachDropTarget(thumb, thumb, function (files) {
      var f = files && files[0];
      if (!f) return;
      var info = classifyDroppedFile(f.name, f.type);
      if (info.kind === 'gif' || info.kind === 'image') {
        readPicture(f, kind, function (p) { set(p); paint(); chg(); });
      } else if (info.kind === 'svg') {
        storeRawDroppedFile(f, 'images', 'svg', 'svg', function (ent) {
          if (ent && ent.src) { set(ent.src); paint(); chg(); }
        });
      } else {
        toast('Cover boxes take images or GIFs — drop other file types in Gallery.');
      }
    });
    box.appendChild(thumb);
    box.appendChild(h('div', { class: 'row' }, choose, reuse, rm));
    if (hint) box.appendChild(h('p', { class: 'note', text: hint }));
    paint();
    box._refresh = paint;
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
  var KIND = {
    landBtn: 'Main Card / Page',
    landCore: 'Main Card',
    banner: 'Banner',
    logo: 'Logo',
    name: 'Name',
    bio: 'Bio',
    btn: 'Button',
    work: 'Work with me section',
    card: 'Card',
    cta: 'Button',
    footer: 'Footer',
    screenChoose: 'Main screen',
    screenWork: 'Work screen',
    screenShop: 'The Shop',
    shopBtn: 'Shop Button',
    shopItem: 'Shop Card / Product',
    customPage: 'Custom Page',
    pageBtn: 'Page Button',
    pageItem: 'Page Card / Product',
    project: 'Project',
    overall: 'Everything shared',
    workBtn: 'Button'
  };

  function renderCustomFontControls(body, opts) {
    opts = opts || {};
    var box = h('div', { class: 'pic-field' });
    if (S.fontFile) {
      var labelName = S.fontFileName || String(S.fontFile).split('/').pop() || 'Custom font';
      box.appendChild(h('p', { class: 'note', text: 'Uploaded font: ' + labelName }));
    }
    var uploadBtn = sb(S.fontFile ? 'Replace font file' : 'Upload font file', function () {
      pickFont(function (p, fileName) {
        S.fontFile = p;
        S.fontFileName = fileName || '';
        if (opts.onUpload) opts.onUpload(p, fileName);
        chg();
        renderInspector();
      });
    }, 'primary');
    var rmBtn = S.fontFile ? sb('Remove font', function () {
      S.fontFile = '';
      S.fontFileName = '';
      if (S.layout.headFont === 'custom') S.layout.headFont = 'sans';
      if (S.layout.bodyFont === 'custom') S.layout.bodyFont = 'sans';
      if (S.landing && S.landing.fonts && resolveLandingCaptionFontKey(S.landing.fonts.caption) === 'custom') {
        S.landing.fonts.caption = 'Silkscreen';
      }
      if (S.landing && S.landing.cursorFont === 'custom') {
        S.landing.cursorFont = 'editundo';
      }
      if (S.shop && S.shop.font === 'custom') S.shop.font = '';
      (S.customPages || []).forEach(function (pg) { if (pg && pg.font === 'custom') pg.font = ''; });
      chg();
      renderInspector();
    }) : null;
    box.appendChild(h('div', { class: 'row' }, uploadBtn, rmBtn));
    box.appendChild(h('p', {
      class: 'note',
      text: opts.hint || 'Supports .ttf, .otf, .woff, and .woff2 files (up to 3 MB).'
    }));
    body.appendChild(box);
  }

  function renderSubPageTabs(pageCfg, meta) {
    meta = meta || {};
    var isShop = meta.kind !== 'custom';
    var screenType = isShop ? 'screenShop' : 'customPage';
    var btnType = isShop ? 'shopBtn' : 'pageBtn';
    var itemType = isShop ? 'shopItem' : 'pageItem';
    var extraSel = isShop ? null : { pageId: pageCfg.id };
    var fontOpts = [['', 'Default (Edit Undo)']].concat(
      FONT_ORDER.filter(function (k) { return k !== 'custom' || !!S.fontFile; })
        .map(function (k) { return [k, (FONTS[k] && FONTS[k].name) || k]; })
    );

    return [
      { n: 'Content', f: function (body) {
        section(body, isShop ? 'Shop screen' : 'Custom page');
        body.appendChild(fText('Title', pageCfg.title, function (v) { pageCfg.title = v; chg(); }, { ph: isShop ? 'The Shop' : 'New Page' }));
        body.appendChild(fArea('Intro (optional)', pageCfg.intro, function (v) { pageCfg.intro = v; chg(); }, 2));
        body.appendChild(fText('Small line above title (optional)', pageCfg.kicker, function (v) { pageCfg.kicker = v; chg(); }, { ph: '' }));
        body.appendChild(fText('Back button label', pageCfg.backLabel, function (v) { pageCfg.backLabel = v; chg(); }, { ph: 'Back' }));
        body.appendChild(fSwitch('Show footer text', pageCfg.showFooter !== false, function (v) { pageCfg.showFooter = v; chg(); renderInspector(); }));

        section(body, 'Typography & Scale');
        body.appendChild(fSelect('Font', fontOpts, pageCfg.font || '', function (v) {
          pageCfg.font = v;
          chg();
          renderInspector();
        }));
        renderCustomFontControls(body, {
          hint: 'Upload a custom .ttf, .otf, .woff or .woff2 font file (up to 3 MB) to use My own font on this page.',
          onUpload: function () { pageCfg.font = 'custom'; }
        });
        body.appendChild(fRange('Scale (desktop)', 60, 200, 5, function () {
          return Number(pageCfg.scale) || (S.workPage && Number(S.workPage.scale)) || 100;
        }, function (v) { pageCfg.scale = v; }, '%'));
        body.appendChild(fRange('Scale (tablet)', 60, 200, 5, function () {
          return Number(pageCfg.scaleTablet) || 100;
        }, function (v) { pageCfg.scaleTablet = v; }, '%'));
        body.appendChild(fRange('Scale (phone)', 60, 200, 5, function () {
          return Number(pageCfg.scalePhone) || 100;
        }, function (v) { pageCfg.scalePhone = v; }, '%'));

        section(body, 'Product preview window');
        body.appendChild(fRange('Preview window scale (desktop)', 60, 160, 5, function () {
          return Number(pageCfg.modalScaleDesk) || 100;
        }, function (v) { pageCfg.modalScaleDesk = v; syncOpenShopModal(); }, '%'));
        body.appendChild(fRange('Preview window scale (phone)', 60, 140, 5, function () {
          return Number(pageCfg.modalScalePhone) || 100;
        }, function (v) { pageCfg.modalScalePhone = v; syncOpenShopModal(); }, '%'));
        var prevTarget = (pageCfg.items || [])[0];
        body.appendChild(h('div', { class: 'row' },
          prevTarget ? sb(shopModalEl && shopModalEl.isConnected ? 'Close preview' : 'Preview popup', function () {
            if (shopModalEl && shopModalEl.isConnected) closeShopModal();
            else {
              var tv = isShop ? 'shop' : pageCfg.id;
              if (window.__testlabsCurrentView && window.__testlabsCurrentView() !== tv && window.__testlabsGo) {
                window.__testlabsGo(tv);
              }
              openShopModal(prevTarget, pageCfg);
            }
            renderInspector();
          }, 'primary') : null,
          sb('Reset popup scale', function () {
            pageCfg.modalScaleDesk = 100;
            pageCfg.modalScalePhone = 100;
            chg();
            syncOpenShopModal();
            renderInspector();
          })
        ));
        body.appendChild(h('p', { class: 'note', text: 'Scales the product popup window separately on desktop and phone screens.' }));

        section(body, 'Slide transition');
        var LD = S.landing || DEFAULT.landing;
        var linkedBtns = (LD.buttons || []).filter(function (b) {
          if (!b) return false;
          return isShop ? b.action === 'shop' : (b.action === 'page' && b.pageId === pageCfg.id);
        });
        var curDir = (linkedBtns[0] && (linkedBtns[0].dir || linkedBtns[0].anim)) || pageCfg.transitionDir || (isShop ? 'up' : 'down');
        body.appendChild(fSelect('Transition direction', [
          ['up', 'Up (page above Home)'],
          ['down', 'Down (page below Home)'],
          ['left', 'Left (page left of Home)'],
          ['right', 'Right (page right of Home)']
        ], curDir, function (v) {
          pageCfg.transitionDir = v;
          linkedBtns.forEach(function (b) { b.dir = v; b.anim = v; });
          chg();
          renderInspector();
        }));
        body.appendChild(h('p', { class: 'note', text: 'Sets where this page enters from and where Home slides when opening it.' }));

        if (!isShop) {
          section(body, 'Page actions');
          body.appendChild(sb('Delete this page', function () {
            S.customPages = (S.customPages || []).filter(function (pg) { return pg && pg.id !== pageCfg.id; });
            if (Array.isArray(LD.buttons)) {
              LD.buttons = LD.buttons.filter(function (b) { return !(b && b.action === 'page' && b.pageId === pageCfg.id); });
            }
            changed();
            select('screenChoose', 0);
            if (window.__testlabsGo) window.__testlabsGo('choose');
          }, '', 'trash'));
        }
      } },
      { n: 'Cards', f: function (body) {
        section(body, 'Cards / Products');
        if (!Array.isArray(pageCfg.items)) pageCfg.items = [];
        if (!pageCfg.items.length) body.appendChild(h('p', { class: 'note', text: 'No cards added yet.' }));
        pageCfg.items.forEach(function (it, k) {
          var row = h('div', { class: 'erow' });
          var info = h('div', { class: 'erow-info' },
            h('strong', { text: it.title || 'Untitled item' }),
            h('small', { text: [it.tag || 'No tag', it.openTarget === 'newtab' ? 'New tab' : 'Inside panel'].join(' · ') }));
          row.appendChild(info);
          row.appendChild(h('button', { class: 'sbtn', type: 'button', text: 'Edit', onclick: function () { select(itemType, k, extraSel); } }));
          row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Move up', onclick: function () { if (k > 0) { var x = pageCfg.items[k - 1]; pageCfg.items[k - 1] = pageCfg.items[k]; pageCfg.items[k] = x; chg(); renderInspector(); } } }, icon('up', 16)));
          row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Move down', onclick: function () { if (k < pageCfg.items.length - 1) { var x = pageCfg.items[k + 1]; pageCfg.items[k + 1] = pageCfg.items[k]; pageCfg.items[k] = x; chg(); renderInspector(); } } }, icon('down', 16)));
          row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Delete item', onclick: function () { pageCfg.items.splice(k, 1); chg(); renderInspector(); } }, icon('trash', 16)));
          body.appendChild(row);
        });
        body.appendChild(sb('+ Add card / product', function () {
          pageCfg.items.push({
            id: uid(), title: 'New item', tag: '01', description: '', image: '', url: '', ctaLabel: '',
            openTarget: 'panel', bg: '#181818', fg: '#d9d9d9', border: '#d9d9d9'
          });
          chg();
          select(itemType, pageCfg.items.length - 1, extraSel);
        }, 'primary'));
      } },
      { n: 'Buttons', f: function (body) {
        section(body, 'Bottom buttons');
        if (!Array.isArray(pageCfg.buttons)) pageCfg.buttons = [];
        if (!pageCfg.buttons.length) body.appendChild(h('p', { class: 'note', text: 'No bottom buttons added yet.' }));
        pageCfg.buttons.forEach(function (bt, k) {
          var row = h('div', { class: 'erow' });
          var info = h('div', { class: 'erow-info' },
            h('strong', { text: bt.label || 'Untitled button' }),
            h('small', { text: (bt.openTarget === 'newtab' ? 'New tab' : 'Inside panel') + ' · ' + String(bt.dir || 'up').toUpperCase() }));
          row.appendChild(info);
          row.appendChild(h('button', { class: 'sbtn', type: 'button', text: 'Edit', onclick: function () { select(btnType, k, extraSel); } }));
          row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Move up', onclick: function () { if (k > 0) { var x = pageCfg.buttons[k - 1]; pageCfg.buttons[k - 1] = pageCfg.buttons[k]; pageCfg.buttons[k] = x; chg(); renderInspector(); } } }, icon('up', 16)));
          row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Move down', onclick: function () { if (k < pageCfg.buttons.length - 1) { var x = pageCfg.buttons[k + 1]; pageCfg.buttons[k + 1] = pageCfg.buttons[k]; pageCfg.buttons[k] = x; chg(); renderInspector(); } } }, icon('down', 16)));
          row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Delete button', onclick: function () { pageCfg.buttons.splice(k, 1); chg(); renderInspector(); } }, icon('trash', 16)));
          body.appendChild(row);
        });
        body.appendChild(sb('+ Add button', function () {
          pageCfg.buttons.push({
            id: uid(), label: 'New button', action: 'link', url: '', openTarget: 'panel', dir: 'up',
            bg: '#181818', fg: '#d9d9d9', border: '#d9d9d9', image: '', imageOn: false, imageOpacity: 45,
            cursorOn: false, cursorText: '', cursorStyle: 'invert'
          });
          chg();
          select(btnType, pageCfg.buttons.length - 1, extraSel);
        }, 'primary'));
      } },
      { n: 'Colours', f: function (body) {
        body.appendChild(fColor('Page background', function () { return pageCfg.bg; }, function (v) { pageCfg.bg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Text', function () { return pageCfg.fg; }, function (v) { pageCfg.fg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Card fill', function () { return pageCfg.cardBg; }, function (v) { pageCfg.cardBg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Borders', function () { return pageCfg.line; }, function (v) { pageCfg.line = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Secondary text', function () { return pageCfg.muted; }, function (v) { pageCfg.muted = v; }, BTN_SWATCHES));
      } }
    ];
  }

  function renderSubItemTabs(sit, arr, i, noun, extraSel, pageCfg) {
    pageCfg = pageCfg || (S && S.shop) || DEFAULT.shop;
    if (!Array.isArray(sit.buttons)) sit.buttons = [];
    if (!Array.isArray(sit.links)) sit.links = [];
    if (!sit.modalColors || typeof sit.modalColors !== 'object') sit.modalColors = {};
    var targetViewId = (extraSel && extraSel.pageId) ? extraSel.pageId : 'shop';

    function isPopupOpenForSit() {
      return !!(shopModalEl && shopModalEl.isConnected && shopModalCtx && shopModalCtx.item === sit);
    }
    function appendPreviewToggle(body) {
      var btn = sb(isPopupOpenForSit() ? 'Close preview' : 'Preview popup', function () {
        if (isPopupOpenForSit()) {
          closeShopModal();
        } else {
          if (window.__testlabsCurrentView && window.__testlabsCurrentView() !== targetViewId && window.__testlabsGo) {
            window.__testlabsGo(targetViewId);
          }
          openShopModal(sit, pageCfg);
        }
        syncShopPreviewBtns();
      }, 'primary');
      btn.setAttribute('data-shop-preview-btn', sit.id || '');
      body.appendChild(h('div', { class: 'row' }, btn));
    }

    return [
      { n: 'Card', f: function (body) {
        appendPreviewToggle(body);
        section(body, 'Card / Product');
        body.appendChild(fText('Title', sit.title, function (v) { sit.title = v; chg(); }, { ph: 'Product name' }));
        body.appendChild(fText('Small line / Tag', sit.tag, function (v) { sit.tag = v; chg(); }, { ph: '$25 · Digital' }));
        body.appendChild(fArea('Description (inside preview)', sit.description, function (v) { sit.description = v; chg(); }, 3));
        body.appendChild(fText('Card button label (optional)', sit.ctaLabel, function (v) { sit.ctaLabel = v; chg(); }, { ph: 'Leave blank to click card' }));

        section(body, 'Preview window scale');
        body.appendChild(fSwitch('Custom scale for this product only', !!sit.customModalScale, function (v) {
          sit.customModalScale = v;
          if (v) {
            if (!sit.modalScaleDesk) sit.modalScaleDesk = Number(pageCfg.modalScaleDesk) || 100;
            if (!sit.modalScalePhone) sit.modalScalePhone = Number(pageCfg.modalScalePhone) || 100;
          }
          chg();
          syncOpenShopModal();
          renderInspector();
        }));
        body.appendChild(fRange('Window scale (desktop)', 60, 160, 5, function () {
          return sit.customModalScale ? (Number(sit.modalScaleDesk) || Number(pageCfg.modalScaleDesk) || 100) : (Number(pageCfg.modalScaleDesk) || 100);
        }, function (v) {
          if (sit.customModalScale) sit.modalScaleDesk = v;
          else pageCfg.modalScaleDesk = v;
          syncOpenShopModal();
        }, '%'));
        body.appendChild(fRange('Window scale (phone)', 60, 140, 5, function () {
          return sit.customModalScale ? (Number(sit.modalScalePhone) || Number(pageCfg.modalScalePhone) || 100) : (Number(pageCfg.modalScalePhone) || 100);
        }, function (v) {
          if (sit.customModalScale) sit.modalScalePhone = v;
          else pageCfg.modalScalePhone = v;
          syncOpenShopModal();
        }, '%'));
        body.appendChild(sb('Reset window scale to 100%', function () {
          if (sit.customModalScale) {
            sit.modalScaleDesk = 100;
            sit.modalScalePhone = 100;
          } else {
            pageCfg.modalScaleDesk = 100;
            pageCfg.modalScalePhone = 100;
          }
          chg();
          syncOpenShopModal();
          renderInspector();
        }));
        body.appendChild(h('p', { class: 'note', text: sit.customModalScale ? 'Applies only to this product popup.' : 'Applies to all product popups on this page.' }));

        section(body, 'Link destination');
        body.appendChild(fText('Link URL', sit.url, function (v) { sit.url = v; chg(); }, { url: true, ph: 'https://whop.com/…' }));
        body.appendChild(fSeg('Clicking card opens', [['panel', 'Product popup'], ['newtab', 'New tab / top window']], sit.openTarget || 'panel', function (v) {
          sit.openTarget = v; chg(); renderInspector();
        }));

        section(body, 'Cover image / GIF');
        var sitPic = fPicture('card', function () { return sit.image; }, function (p) { sit.image = p; }, 'Upload a cover photo or animated GIF (GIFs stay animated), or leave blank.');
        body.appendChild(sitPic);
        body.appendChild(fText('Or paste image / GIF URL', sit.image, function (v) {
          sit.image = v;
          if (sitPic._refresh) sitPic._refresh();
          chg();
        }, { url: true, ph: 'https://…/cover.gif' }));
        arrange(body, arr, i, noun);
      } },
      { n: 'Media', f: function (body) {
        appendPreviewToggle(body);
        body.appendChild(h('p', { class: 'note', text: 'Photos, GIFs, videos, and downloadable files for this popup. The Cover opens first, followed by everything you add here.' }));
        galleryEditor(body, sit, 'Drop any file type below or add media & links. GIFs upload untouched so animation plays cleanly.');
      } },
      { n: 'Buttons', f: function (body) {
        appendPreviewToggle(body);
        section(body, 'Main popup button');
        body.appendChild(fSwitch('Hide main button in popup', !!sit.hidePrimaryBtn, function (v) {
          sit.hidePrimaryBtn = v; chg(); renderInspector();
        }));
        if (!sit.hidePrimaryBtn) {
          body.appendChild(fText('Main button label', sit.ctaLabel, function (v) { sit.ctaLabel = v; chg(); }, { ph: 'Get / Open' }));
          body.appendChild(fText('Main button URL', sit.url, function (v) { sit.url = v; chg(); }, { url: true, ph: 'https://…' }));
          body.appendChild(fSeg('Main button style', [['accent', 'Accent'], ['solid', 'Solid'], ['outline', 'Outline']], sit.ctaStyle || 'accent', function (v) {
            sit.ctaStyle = v; chg();
          }));
          body.appendChild(fSeg('Open main link in', [['newtab', 'New tab'], ['same', 'Same tab']], sit.primaryTarget || 'newtab', function (v) {
            sit.primaryTarget = v; chg();
          }));
        }

        section(body, 'Extra popup buttons');
        if (!sit.buttons.length) body.appendChild(h('p', { class: 'note', text: 'No extra buttons added yet. Add secondary buy, demo, or download buttons below.' }));
        sit.buttons.forEach(function (b, k) {
          var box = h('div', { class: 'colorf' });
          var head = h('div', { class: 'chead' },
            h('span', { text: b.label || ('Button ' + (k + 1)) }),
            h('div', { class: 'row', style: 'gap:4px' },
              h('button', { class: 'ib', type: 'button', 'aria-label': 'Move button up', onclick: function () { if (k > 0) { var t = sit.buttons[k - 1]; sit.buttons[k - 1] = sit.buttons[k]; sit.buttons[k] = t; chg(); renderInspector(); } } }, icon('up', 15)),
              h('button', { class: 'ib', type: 'button', 'aria-label': 'Move button down', onclick: function () { if (k < sit.buttons.length - 1) { var t = sit.buttons[k + 1]; sit.buttons[k + 1] = sit.buttons[k]; sit.buttons[k] = t; chg(); renderInspector(); } } }, icon('down', 15)),
              h('button', { class: 'ib', type: 'button', 'aria-label': 'Delete button', onclick: function () { sit.buttons.splice(k, 1); chg(); renderInspector(); } }, icon('trash', 15))
            ));
          box.appendChild(head);
          box.appendChild(fText('Label', b.label, function (v) { b.label = v; chg(); }, { ph: 'Buy now' }));
          box.appendChild(fText('URL', b.url, function (v) { b.url = v; chg(); }, { url: true, ph: 'https://…' }));
          box.appendChild(fSeg('Style', [['accent', 'Accent'], ['solid', 'Solid'], ['outline', 'Outline']], b.style || 'solid', function (v) {
            b.style = v; chg();
          }));
          box.appendChild(fSeg('Open in', [['newtab', 'New tab'], ['same', 'Same tab']], b.openTarget || 'newtab', function (v) {
            b.openTarget = v; chg();
          }));
          box.appendChild(fColor('Fill (optional)', function () { return b.bg; }, function (v) { b.bg = v; }, BTN_SWATCHES));
          box.appendChild(fColor('Text (optional)', function () { return b.fg; }, function (v) { b.fg = v; }, BTN_SWATCHES));
          box.appendChild(fColor('Border (optional)', function () { return b.border; }, function (v) { b.border = v; }, BTN_SWATCHES));
          body.appendChild(box);
        });
        body.appendChild(sb('+ Add popup button', function () {
          sit.buttons.push({ id: uid(), label: 'Download / Open', url: '', openTarget: 'newtab', style: 'solid', bg: '', fg: '', border: '' });
          chg();
          renderInspector();
        }, 'primary'));

        section(body, 'Links (inside product details)');
        if (!sit.links.length) body.appendChild(h('p', { class: 'note', text: 'No links added yet. Add documentation, video guide, or social links shown under the description.' }));
        sit.links.forEach(function (lk, k) {
          var lbox = h('div', { class: 'colorf' });
          var lhead = h('div', { class: 'chead' },
            h('span', { text: lk.label || ('Link ' + (k + 1)) }),
            h('div', { class: 'row', style: 'gap:4px' },
              h('button', { class: 'ib', type: 'button', 'aria-label': 'Move link up', onclick: function () { if (k > 0) { var t = sit.links[k - 1]; sit.links[k - 1] = sit.links[k]; sit.links[k] = t; chg(); renderInspector(); } } }, icon('up', 15)),
              h('button', { class: 'ib', type: 'button', 'aria-label': 'Move link down', onclick: function () { if (k < sit.links.length - 1) { var t = sit.links[k + 1]; sit.links[k + 1] = sit.links[k]; sit.links[k] = t; chg(); renderInspector(); } } }, icon('down', 15)),
              h('button', { class: 'ib', type: 'button', 'aria-label': 'Delete link', onclick: function () { sit.links.splice(k, 1); chg(); renderInspector(); } }, icon('trash', 15))
            ));
          lbox.appendChild(lhead);
          lbox.appendChild(fText('Link text', lk.label, function (v) { lk.label = v; chg(); }, { ph: 'Documentation / Video' }));
          lbox.appendChild(fText('Link URL', lk.url, function (v) { lk.url = v; chg(); }, { url: true, ph: 'https://…' }));
          lbox.appendChild(fSeg('Open in', [['newtab', 'New tab'], ['same', 'Same tab']], lk.openTarget || 'newtab', function (v) {
            lk.openTarget = v; chg();
          }));
          body.appendChild(lbox);
        });
        body.appendChild(sb('+ Add link', function () {
          sit.links.push({ id: uid(), label: 'External link', url: '', openTarget: 'newtab' });
          chg();
          renderInspector();
        }));
      } },
      { n: 'Colors', f: function (body) {
        appendPreviewToggle(body);
        var mc = sit.modalColors;
        section(body, 'Preview popup colors');
        body.appendChild(h('p', { class: 'note', text: 'Leave any field on Default to keep the standard popup look.' }));
        body.appendChild(fColor('Popup frame & border', function () { return mc.line; }, function (v) { mc.line = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Popup background', function () { return mc.bg; }, function (v) { mc.bg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Media area background', function () { return mc.mediaBg; }, function (v) { mc.mediaBg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Details panel background', function () { return mc.panelBg; }, function (v) { mc.panelBg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Bottom bar background', function () { return mc.buyBg; }, function (v) { mc.buyBg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Title color', function () { return mc.title; }, function (v) { mc.title = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Description text', function () { return mc.desc; }, function (v) { mc.desc = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Tag / muted text', function () { return mc.muted; }, function (v) { mc.muted = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Links background', function () { return mc.linkBg; }, function (v) { mc.linkBg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Main button fill', function () { return mc.ctaBg; }, function (v) { mc.ctaBg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Main button text', function () { return mc.ctaFg; }, function (v) { mc.ctaFg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Main button border', function () { return mc.ctaBorder; }, function (v) { mc.ctaBorder = v; }, BTN_SWATCHES));
        body.appendChild(sb('Reset popup colors', function () { sit.modalColors = {}; chg(); renderInspector(); }));

        section(body, 'Card appearance (on Shop grid)');
        body.appendChild(fColor('Fill color', function () { return sit.bg; }, function (v) { sit.bg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Text color', function () { return sit.fg; }, function (v) { sit.fg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Border color', function () { return sit.border; }, function (v) { sit.border = v; }, BTN_SWATCHES));
        body.appendChild(sb('Reset card colors', function () { sit.bg = '#181818'; sit.fg = '#d9d9d9'; sit.border = '#d9d9d9'; chg(); renderInspector(); }));
      } }
    ];
  }

  function panelTabs(t, i) {
    if (t === 'overall') return [{ n: 'Look', f: tabLook }, { n: 'Type', f: tabPageFonts }, { n: 'Motion', f: tabScreens }, { n: 'Editor', f: tabEditorAccess }, { n: 'Publish', f: tabPagePublish }];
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
      section(body, 'Show footer on pages');
      body.appendChild(fSwitch('Network', S.show.footer !== false, function (v) { S.show.footer = v; chg(); }));
      body.appendChild(fSwitch('Work', S.workPage.showFooter !== false, function (v) { S.workPage.showFooter = v; chg(); }));
      if (S.shop) body.appendChild(fSwitch(S.shop.title || 'Shop', S.shop.showFooter !== false, function (v) { S.shop.showFooter = v; chg(); }));
      (Array.isArray(S.customPages) ? S.customPages : []).forEach(function (pg) {
        if (!pg) return;
        body.appendChild(fSwitch(pg.title || pg.id, pg.showFooter !== false, function (v) { pg.showFooter = v; chg(); }));
      });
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
    if (t === 'landCore') {
      var Lc = S.landing || DEFAULT.landing;
      if (!Array.isArray(Lc.cards)) Lc.cards = clone(DEFAULT.landing.cards);
      var key = i === 0 ? 'work' : 'network';
      var cardObj = Lc.cards[i] || (Lc.cards[i] = clone(DEFAULT.landing.cards[i] || {}));
      var chObj = S.choose[key];
      var targetScreenName = i === 0 ? 'Work' : 'Network';
      var isCardsLayout = (S.choose.layout || 'index') === 'cards';
      return [
        { n: isCardsLayout ? 'Card' : 'Content', f: function (body) {
          body.appendChild(h('div', { class: 'row' },
            sb('Preview ' + targetScreenName + ' screen', function () { previewBlock('landCore', i); }, 'primary')));
          section(body, 'Content');
          if (isCardsLayout) {
            body.appendChild(fText('Title', cardObj.title, function (v) { cardObj.title = v; chg(); }, { ph: targetScreenName }));
            body.appendChild(fText('Caption (small line)', cardObj.caption, function (v) { cardObj.caption = v; chg(); }, { ph: i === 0 ? 'Projects, breakdowns' : 'how to reach us' }));
            body.appendChild(fText('Number (index badge)', cardObj.index, function (v) { cardObj.index = v; chg(); }, { ph: i === 0 ? '01' : '02' }));
            body.appendChild(fPosGrid('Text position on card', cardObj.textPos || 'bottom-left', function (v) { cardObj.textPos = v; chg(); }));
          } else {
            body.appendChild(fText('Label', chObj.label, function (v) { chObj.label = v; chg(); }, { ph: targetScreenName }));
            body.appendChild(fText('Note', chObj.note, function (v) { chObj.note = v; chg(); }));
          }
          section(body, 'Cursor');
          body.appendChild(fSwitch('Custom cursor on this card', cardObj.cursorOn !== false, function (v) { cardObj.cursorOn = v; chg(); renderInspector(); }));
          body.appendChild(fText('Cursor text', cardObj.cursorText, function (v) { cardObj.cursorText = v; chg(); }, { ph: 'GO' }));
          body.appendChild(fSeg('Cursor style', [['invert', 'Invert'], ['solid', 'Solid white'], ['black', 'Solid black'], ['accent', 'Accent']], cardObj.cursorStyle || 'invert', function (v) {
            cardObj.cursorStyle = v; chg();
          }));
          section(body, 'Screen');
          body.appendChild(sb('Main screen shared settings', function () { select('screenChoose', 0); }));
        } },
        { n: 'Style & Image', f: function (body) {
          section(body, 'Picture');
          body.appendChild(fPicture(isCardsLayout ? 'landing' : 'choose', function () {
            return isCardsLayout ? (cardObj.image || chObj.image) : chObj.image;
          }, function (p) {
            if (isCardsLayout) {
              cardObj.image = p;
              if (!p && chObj.image) chObj.image = '';
            } else {
              chObj.image = p;
            }
          }, 'The metal shape or artwork for this card. PNG transparency is kept.'));
          if (isCardsLayout) {
            section(body, 'Colors');
            body.appendChild(h('p', { class: 'note', text: 'Leave on Default to follow the Main screen card colors. Set colors here to style only this card.' }));
            body.appendChild(fColor('Fill color', function () { return cardObj.bg; }, function (v) { cardObj.bg = v; }, BTN_SWATCHES));
            body.appendChild(fColor('Text color', function () { return cardObj.fg; }, function (v) { cardObj.fg = v; }, BTN_SWATCHES));
            body.appendChild(fColor('Border color', function () { return cardObj.border; }, function (v) { cardObj.border = v; }, BTN_SWATCHES));
            body.appendChild(sb('Reset card colors', function () {
              cardObj.bg = '';
              cardObj.fg = '';
              cardObj.border = '';
              chg();
              renderInspector();
            }));
          } else {
            section(body, 'Appearance');
            body.appendChild(fColor('Text', function () { return chObj.fg; }, function (v) { chObj.fg = v; }, BTN_SWATCHES));
            if ((S.choose.layout || 'index') === 'tiles') {
              body.appendChild(fColor('Card background', function () { return chObj.bg; }, function (v) { chObj.bg = v; }, BTN_SWATCHES));
            }
            body.appendChild(fRange('Label size', 50, 250, 5, function () { return chObj.scale; }, function (v) { chObj.scale = v; }, '%'));
          }
        } }
      ];
    }

    if (t === 'screenChoose') {
      var C = S.choose;
      var L = S.landing;
      var isCards = (C.layout || 'cards') === 'cards';
      var buttonsTab = { n: 'Buttons', f: function (body) {
        var LD = S.landing;
        section(body, 'Interactive Cards & Pages on Main');
        if (!Array.isArray(LD.buttons)) LD.buttons = [];
        if (!LD.buttons.length) body.appendChild(h('p', { class: 'note', text: 'No extra cards on the Main screen yet.' }));
        LD.buttons.forEach(function (bt, k) {
          var row = h('div', { class: 'erow' });
          var actLbl = bt.action === 'shop' ? 'Opens Shop'
            : (bt.action === 'page' ? ('Opens ' + ((findCustomPage(bt.pageId) && findCustomPage(bt.pageId).title) || 'Custom page'))
            : (bt.action === 'work' ? 'Opens Work'
            : (bt.action === 'network' ? 'Opens Network' : (bt.url || 'Link'))));
          var info = h('div', { class: 'erow-info' },
            h('strong', { text: bt.label || 'Untitled card' }),
            h('small', { text: actLbl + ' · ' + String(bt.dir || bt.anim || 'up').toUpperCase() }));
          row.appendChild(info);
          row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Preview ' + (bt.label || 'button'), onclick: function () { previewBlock('landBtn', k); } }, icon('eye', 16)));
          row.appendChild(h('button', { class: 'sbtn', type: 'button', text: 'Edit', onclick: function () { select('landBtn', k); } }));
          row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Move up', onclick: function () { if (k > 0) { var tmp = LD.buttons[k - 1]; LD.buttons[k - 1] = LD.buttons[k]; LD.buttons[k] = tmp; chg(); renderInspector(); } } }, icon('up', 16)));
          row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Move down', onclick: function () { if (k < LD.buttons.length - 1) { var tmp = LD.buttons[k + 1]; LD.buttons[k + 1] = LD.buttons[k]; LD.buttons[k] = tmp; chg(); renderInspector(); } } }, icon('down', 16)));
          row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Delete card', onclick: function () { LD.buttons.splice(k, 1); chg(); renderInspector(); } }, icon('trash', 16)));
          body.appendChild(row);
        });
        body.appendChild(sb('+ Add button / page', function () {
          var newIdx = addMainButtonAndPage();
          changed();
          select('landBtn', newIdx);
        }, 'primary'));
      } };

      if (isCards) {
        return [
          { n: 'Main', f: function (body) {
            section(body, 'Layout');
            body.appendChild(fSeg('Layout', [['cards', 'Cards'], ['index', 'Index'], ['tiles', 'Tiles'], ['posters', 'Posters']], C.layout || 'cards', function (v) {
              C.layout = v; chg(); renderInspector();
            }));

            section(body, 'Top bar');
            body.appendChild(fText('Brand', L.brand, function (v) { L.brand = v; chg(); }, { ph: 'Testlabs' }));
            body.appendChild(fText('Status line', L.status, function (v) { L.status = v; chg(); }, { ph: 'Open for work' }));
            body.appendChild(fSwitch('Show UTC clock (desktop & tablet)', L.showClock !== false, function (v) { L.showClock = v; chg(); renderInspector(); }));

            section(body, 'Secondary font');
            body.appendChild(fFont(
              'Open for work, card captions & strip',
              function () { return resolveLandingCaptionFontKey(L.fonts && L.fonts.caption) || 'silkscreen'; },
              function (k) {
                if (!L.fonts || typeof L.fonts !== 'object') L.fonts = { main: 'Edit Undo', caption: 'Silkscreen' };
                L.fonts.caption = FONT_FAMILY_NAMES[k] || k;
              },
              'OPEN FOR WORK'
            ));
            renderCustomFontControls(body, {
              hint: 'Upload your own font (.ttf, .otf, .woff or .woff2, up to 3 MB) to use it right here on Open for work, card captions & strip while keeping Edit Undo on Work, Network, and The Shop.',
              onUpload: function () {
                if (!L.fonts || typeof L.fonts !== 'object') L.fonts = { main: 'Edit Undo', caption: 'Silkscreen' };
                L.fonts.caption = 'My Custom Font';
              }
            });

            section(body, 'Phone & tablet mini screen');
            body.appendChild(fSelect('Phone layout preset', PHONE_LAYOUT_PRESETS, ldPhonePreset(L), function (v) {
              L.phonePreset = v; chg(); renderInspector();
            }));
            body.appendChild(h('p', { class: 'note', text: 'Centered mini-screen layout applies on phones and tablets, keeping Work/Network & extra buttons centered with the ticker at the bottom.' }));

            section(body, 'Scale');
            body.appendChild(fRange('Scale (desktop)', 50, 200, 5, function () { return clampNum(L.scale, 100, 50, 200); }, function (v) { L.scale = v; }, '%'));
            body.appendChild(fRange('Scale (tablet)', 50, 200, 5, function () { return clampNum(L.scaleTablet, 100, 50, 200); }, function (v) { L.scaleTablet = v; }, '%'));
            body.appendChild(fRange('Scale (phone)', 50, 200, 5, function () { return clampNum(L.scalePhone, 100, 50, 200); }, function (v) { L.scalePhone = v; }, '%'));

            section(body, 'Core cards');
            [0, 1].forEach(function (k) {
              var c = L.cards[k] || {};
              var row = h('div', { class: 'erow' });
              row.appendChild(h('div', { class: 'erow-info' },
                h('strong', { text: c.title || (k === 0 ? 'Work' : 'Network') }),
                h('small', { text: (c.index || (k === 0 ? '01' : '02')) + ' · Opens ' + (k === 0 ? 'Work' : 'Network') })));
              row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Preview ' + (k === 0 ? 'Work' : 'Network'), onclick: function () { previewBlock('landCore', k); } }, icon('eye', 16)));
              row.appendChild(h('button', { class: 'sbtn', type: 'button', text: 'Edit', onclick: function () { select('landCore', k); } }));
              body.appendChild(row);
            });

            section(body, 'Effects');
            body.appendChild(fRange('Hover grow', 100, 250, 5, function () { return Math.round(clampNum(L.effects.hoverGrow, 1.3, 1, 3) * 100); }, function (v) { L.effects.hoverGrow = v / 100; }, '%'));
            body.appendChild(fRange('Other card shrink', 40, 100, 5, function () { return Math.round(clampNum(L.effects.hoverShrink, 0.85, 0.3, 1) * 100); }, function (v) { L.effects.hoverShrink = v / 100; }, '%'));
            body.appendChild(fRange('Shadow', 0, 40, 1, function () { return clampNum(L.effects.shadowSize, 12, 0, 40); }, function (v) { L.effects.shadowSize = v; }, ' px'));
            body.appendChild(fRange('Shadow on hover', 0, 60, 1, function () { return clampNum(L.effects.shadowHover, 18, 0, 60); }, function (v) { L.effects.shadowHover = v; }, ' px'));
            body.appendChild(fRange('Mouse parallax', 0, 40, 1, function () { return clampNum(L.effects.parallax, 16, 0, 40); }, function (v) { L.effects.parallax = v; }, ' px'));
            body.appendChild(fRange('Letter hop', 0, 30, 1, function () { return clampNum(L.effects.textHop, 10, 0, 30); }, function (v) { L.effects.textHop = v; }, ' px'));
            body.appendChild(fRange('Hop delay', 0, 150, 5, function () { return clampNum(L.effects.hopStaggerMs, 45, 0, 150); }, function (v) { L.effects.hopStaggerMs = v; }, ' ms'));
            body.appendChild(fRange('Intro length', 0, 2500, 50, function () { return clampNum(L.effects.introMs, 900, 0, 2500); }, function (v) { L.effects.introMs = v; }, ' ms'));

            section(body, 'Cursor & Ticker');
            body.appendChild(fSwitch('Custom cursor', L.customCursor !== false, function (v) { L.customCursor = v; chg(); renderInspector(); }));
            body.appendChild(fText('Cursor text (fallback)', L.cursorLabel, function (v) { L.cursorLabel = v; chg(); }, { ph: 'HIRE' }));
            var curFontOpts = Object.keys(CURSOR_FONTS)
              .filter(function (k) { return k !== 'custom' || !!S.fontFile; })
              .map(function (k) { return [k, CURSOR_FONTS[k].name]; });
            body.appendChild(fSelect('Cursor cube font', curFontOpts, L.cursorFont || 'editundo', function (v) {
              L.cursorFont = v; chg(); renderInspector();
            }));
            body.appendChild(fRange('Ticker speed', 20, 140, 4, function () { return clampNum(L.tickerSpeed, 64, 20, 140); }, function (v) { L.tickerSpeed = v; }, ' px/s'));
            body.appendChild(fSeg('Ticker direction', [['ltr', 'Left to right'], ['rtl', 'Right to left']], L.tickerReverse ? 'rtl' : 'ltr', function (v) {
              L.tickerReverse = (v === 'rtl'); chg(); renderInspector();
            }));
            body.appendChild(fSwitch('Scrolling text', L.ticker !== false, function (v) { L.ticker = v; chg(); renderInspector(); }));
            body.appendChild(fSwitch('Show across all pages', L.tickerEverywhere === true, function (v) { L.tickerEverywhere = v; chg(); renderInspector(); }));
            body.appendChild(fArea('Scrolling text', L.tickerText, function (v) { L.tickerText = v; chg(); }, 3));
            body.appendChild(h('p', { class: 'note', text: 'When Main-only is used, it slides cleanly with the Main screen. Turn on "Show across all pages" to keep it pinned across every screen.' }));

            section(body, 'Colours');
            body.appendChild(fColor('Page', function () { return L.colors.bg; }, function (v) { L.colors.bg = v; }));
            body.appendChild(fColor('Card', function () { return L.colors.card; }, function (v) { L.colors.card = v; }));
            body.appendChild(fColor('Text', function () { return L.colors.ink; }, function (v) { L.colors.ink = v; }));
            body.appendChild(fColor('Shadow', function () { return L.colors.shadow; }, function (v) { L.colors.shadow = v; }));
          } },
          buttonsTab
        ];
      }

      return [
        { n: 'Content', f: function (body) {
          section(body, 'Main screen');
          body.appendChild(fText('Brand line', C.brand, function (v) { C.brand = v; chg(); }, { ph: 'Testlabs' }));
          body.appendChild(fSeg('Layout', [['cards', 'Cards'], ['index', 'Index'], ['tiles', 'Tiles'], ['posters', 'Posters']], C.layout || 'cards', function (v) {
            C.layout = v; chg(); renderInspector();
          }));
          section(body, 'Core cards');
          body.appendChild(h('p', { class: 'note', text: 'Click Work or Network directly on the page to edit just that button.' }));
          [0, 1].forEach(function (k) {
            var ch = C[k === 0 ? 'work' : 'network'];
            var row = h('div', { class: 'erow' });
            row.appendChild(h('div', { class: 'erow-info' },
              h('strong', { text: ch.label || (k === 0 ? 'Work' : 'Network') }),
              h('small', { text: 'Opens ' + (k === 0 ? 'Work' : 'Network') })));
            row.appendChild(h('button', { class: 'ib', type: 'button', 'aria-label': 'Preview ' + (k === 0 ? 'Work' : 'Network'), onclick: function () { previewBlock('landCore', k); } }, icon('eye', 16)));
            row.appendChild(h('button', { class: 'sbtn', type: 'button', text: 'Edit', onclick: function () { select('landCore', k); } }));
            body.appendChild(row);
          });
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
          body.appendChild(fRange('Strength', 0, 40, 1, function () { return clampNum(C.hoverStrength, 6, 0, 40); }, function (v) { C.hoverStrength = v; }, '%'));
          section(body, 'Picture');
          body.appendChild(fRange('Dim the sides', 0, 80, 5, function () { return clampNum(C.dim, 0, 0, 80); }, function (v) { C.dim = v; }, '%'));
        } }
      ];
    }

    if (t === 'screenShop') {
      return renderSubPageTabs(S.shop || DEFAULT.shop, { kind: 'shop' });
    }

    if (t === 'customPage') {
      var cpg = findCustomPage(sel && sel.pageId);
      if (!cpg) return [];
      return renderSubPageTabs(cpg, { kind: 'custom', pageId: cpg.id });
    }

    if (t === 'screenWork') {
      var WP = S.workPage;
      return [
        { n: 'Content', f: function (body) {
          section(body, 'Work screen');
          body.appendChild(fText('Small line above the title', WP.kicker, function (v) { WP.kicker = v; chg(); }, { ph: 'Testlabs Work' }));
          body.appendChild(fText('Title', WP.title, function (v) { WP.title = v; chg(); }, { ph: 'Selected work' }));
          body.appendChild(fArea('Intro', WP.intro, function (v) { WP.intro = v; chg(); }, 3));
          body.appendChild(fSwitch('Show footer text', WP.showFooter !== false, function (v) { WP.showFooter = v; chg(); }));
          section(body, 'Buttons');
          body.appendChild(h('p', { class: 'note', text: 'Buttons are added on the work screen with “+ Add button”, then edited here. Each one has its own text, colour, position and cursor.' }));
        } },
        { n: 'Colours', f: function (body) {
          if (S.layout.matchBg === false) {
            body.appendChild(fColor('Page background', function () { return WP.bg; }, function (v) { WP.bg = v; }));
          } else {
            body.appendChild(h('p', { class: 'note', text: 'Page background follows Overall when "Use one background on every screen" is ticked.' }));
            body.appendChild(sb('Open Overall -> Look', openColors));
          }
          body.appendChild(fColor('Text', function () { return WP.fg; }, function (v) { WP.fg = v; }));
          body.appendChild(fColor('Card fill', function () { return WP.cardBg; }, function (v) { WP.cardBg = v; }));
          body.appendChild(fColor('Borders', function () { return WP.line; }, function (v) { WP.line = v; }));
          body.appendChild(fColor('Secondary text', function () { return WP.muted; }, function (v) { WP.muted = v; }));
        } },
        { n: 'Size', f: function (body) {
          section(body, 'Page scale');
          body.appendChild(fRange('Scale (desktop)', 60, 200, 5, function () { return Number(WP.scale) || 100; }, function (v) { WP.scale = v; }, '%'));
          body.appendChild(fRange('Scale (tablet)', 60, 200, 5, function () { return Number(WP.scaleTablet) || 100; }, function (v) { WP.scaleTablet = v; }, '%'));
          body.appendChild(fRange('Scale (phone)', 60, 200, 5, function () { return Number(WP.scalePhone) || 100; }, function (v) { WP.scalePhone = v; }, '%'));
          body.appendChild(h('p', { class: 'note', text: 'Zooms the work screen separately on desktop, tablet, and phone.' }));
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
      return [
        { n: 'Card', f: function (body) { renderActionBtnTab(body, lb, S.landing.buttons, i, { showAnim: true, isLandCard: true }); } },
        { n: 'Style & Image', f: function (body) { tabButtonAppearance(body, lb, 'card'); } }
      ];
    }

    if (t === 'shopBtn') {
      var sbItem = (S.shop.buttons || [])[i];
      if (!sbItem) return [];
      return [
        { n: 'Button', f: function (body) { renderActionBtnTab(body, sbItem, S.shop.buttons, i, { showAnim: false }); } },
        { n: 'Style & Image', f: function (body) { tabButtonAppearance(body, sbItem, 'button'); } }
      ];
    }

    if (t === 'pageBtn') {
      var pgForBtn = findCustomPage(sel && sel.pageId);
      var pbItem = pgForBtn && (pgForBtn.buttons || [])[i];
      if (!pbItem) return [];
      return [
        { n: 'Button', f: function (body) { renderActionBtnTab(body, pbItem, pgForBtn.buttons, i, { showAnim: false }); } },
        { n: 'Style & Image', f: function (body) { tabButtonAppearance(body, pbItem, 'button'); } }
      ];
    }

    if (t === 'shopItem') {
      var sit = (S.shop.items || [])[i];
      if (!sit) return [];
      return renderSubItemTabs(sit, S.shop.items, i, 'card', null, S.shop);
    }

    if (t === 'pageItem') {
      var pgForItem = findCustomPage(sel && sel.pageId);
      var pit = pgForItem && (pgForItem.items || [])[i];
      if (!pit) return [];
      return renderSubItemTabs(pit, pgForItem.items, i, 'card', { pageId: pgForItem.id }, pgForItem);
    }

    if (t === 'workBtn') {
      var wb = S.workPage.buttons[i];
      if (!wb) return [];
      var wbAct = wb.action || inferActionFromUrl(wb.url);
      return [
        { n: 'Button', f: function (body) {
          section(body, 'Content');
          body.appendChild(fText('Text on the button', wb.label, function (v) { wb.label = v; chg(); }, { ph: 'Contact me' }));
          body.appendChild(fSelect('Where it goes', [
            ['link', 'Website link (external URL)'],
            ['shopItem', 'Specific Shop item'],
            ['shop', 'The Shop tab'],
            ['network', 'Network tab'],
            ['choose', 'Main screen'],
            ['page', 'Custom Page']
          ], wbAct, function (v) {
            wb.action = v;
            if (v === 'shopItem' && !wb.shopItemKey) {
              var opts = collectShopItemOptions();
              if (opts.length) {
                wb.shopItemKey = opts[0].key;
                wb.shopPageId = opts[0].pageId;
                wb.shopItemId = opts[0].itemId;
              }
            }
            if (v === 'page' && !findCustomPage(wb.pageId) && Array.isArray(S.customPages) && S.customPages.length) {
              wb.pageId = S.customPages[0].id;
            }
            chg(); renderInspector();
          }));
          if (wbAct === 'link') {
            body.appendChild(fText('Link (website, email or phone)', wb.url, function (v) { wb.url = v; chg(); }, { url: true, ph: 'https://…' }));
            body.appendChild(fSeg('Open link in', [['newtab', 'New tab'], ['same', 'Same tab']], wb.openTarget || 'newtab', function (v) {
              wb.openTarget = v; chg();
            }));
          } else if (wbAct === 'shopItem') {
            var wbShopOpts = collectShopItemOptions();
            if (wbShopOpts.length) {
              var curWbKey = wb.shopItemKey || ((wb.shopPageId || 'shop') + '::' + (wb.shopItemId || ''));
              if (!wbShopOpts.some(function (o) { return o.key === curWbKey; })) curWbKey = wbShopOpts[0].key;
              body.appendChild(fSelect('Shop / page item', wbShopOpts.map(function (o) { return [o.key, o.label]; }), curWbKey, function (v) {
                var picked = wbShopOpts.filter(function (o) { return o.key === v; })[0];
                wb.shopItemKey = v;
                if (picked) { wb.shopPageId = picked.pageId; wb.shopItemId = picked.itemId; }
                chg();
              }));
            } else {
              body.appendChild(h('p', { class: 'note', text: 'No Shop items found yet. Add an item in The Shop first.' }));
            }
          } else if (wbAct === 'page') {
            var wbPgs = Array.isArray(S.customPages) ? S.customPages : [];
            if (wbPgs.length) {
              body.appendChild(fSelect('Custom page', wbPgs.map(function (pg) { return [pg.id, pg.title || pg.id]; }), wb.pageId || wbPgs[0].id, function (v) {
                wb.pageId = v; chg();
              }));
            } else {
              body.appendChild(h('p', { class: 'note', text: 'No custom pages yet — create one with + Page above.' }));
            }
          }
          section(body, 'Cursor');
          body.appendChild(fSwitch('Custom cursor on this button', !!wb.cursorOn, function (v) { wb.cursorOn = v; chg(); renderInspector(); }));
          body.appendChild(fText('Cursor text', wb.cursorText, function (v) { wb.cursorText = v; chg(); }, { ph: 'HIRE' }));
          body.appendChild(fSeg('Cursor style', [['invert', 'Invert'], ['solid', 'Solid white'], ['black', 'Solid black'], ['accent', 'Accent']], wb.cursorStyle || 'invert', function (v) {
            wb.cursorStyle = v; chg();
          }));
          section(body, 'Style');
          body.appendChild(fSeg('Style', [['normal', 'Normal'], ['main', 'Main (filled)']], wb.style || 'normal', function (v) { wb.style = v; chg(); }));
          arrange(body, S.workPage.buttons, i, 'button');
        } },
        { n: 'Style & Image', f: function (body) { tabButtonAppearance(body, wb, 'button'); } }
      ];
    }

    if (t === 'project') {
      var pr = ensureProjects().items[i];
      if (!pr) return [];
      if (!Array.isArray(pr.buttons)) pr.buttons = [];
      return [
        { n: 'Media', f: function (body) {
          section(body, 'Video');
          var prVidSlot = h('div');
          var prVidPrev = h('div', { class: 'vid-prev' });
          function renderPrVideoPrev() {
            prVidPrev.textContent = '';
            if (!pr.video || badVideoLink(pr.video)) return;
            var ar = extractMediaAspect({ src: pr.video, aspect: pr.videoAspect });
            if (ar > 0) prVidPrev.style.setProperty('--vid-prev-ar', String(ar));
            else prVidPrev.style.removeProperty('--vid-prev-ar');
            var emb = !isDirectVideoUrl(pr.video) ? embedSrc(pr.video, true) : '';
            if (emb) {
              prVidPrev.appendChild(h('iframe', {
                src: formatEmbedIframeSrc(emb),
                allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media',
                allowfullscreen: 'allowfullscreen'
              }));
            } else {
              prVidPrev.appendChild(videoEl(pr.video, pr.image, pr.videoAspect));
            }
          }
          function syncPrVidSlot() {
            prVidSlot.textContent = '';
            if (badVideoLink(pr.video)) {
              prVidSlot.appendChild(h('p', { class: 'note', style: 'color:#ff6b6b', text: 'This video link is not supported. Paste a valid embed link, iframe code, or direct .mp4/.webm file.' }));
            }
            if (pr.video) {
              prVidSlot.appendChild(aspectChipRow(pr.videoAspect, function (v) {
                if (v > 0) pr.videoAspect = v;
                else delete pr.videoAspect;
                chg();
                renderPrVideoPrev();
              }));
              renderPrVideoPrev();
              prVidSlot.appendChild(prVidPrev);
              prVidSlot.appendChild(sb('Remove the video', function () { pr.video = ''; delete pr.videoAspect; chg(); renderInspector(); }));
            }
          }
          body.appendChild(fText('Video link', pr.video, function (v) {
            pr.video = v;
            if (!v) delete pr.videoAspect;
            else {
              var dims = parseEmbedDims(v);
              if (dims > 0) pr.videoAspect = dims;
            }
            chg();
            syncPrVidSlot();
          }, { url: true, ph: 'Google Drive, YouTube, embed code, or .mp4' }));
          body.appendChild(sb('Choose video file', function () {
            pickVideo(function (p, ar) {
              pr.video = p;
              if (ar > 0) pr.videoAspect = ar;
              else delete pr.videoAspect;
              chg(); renderInspector();
            });
          }, 'primary'));
          body.appendChild(sb('Reuse a video from the site', function () {
            openMediaPicker('video', function (p) {
              pr.video = p;
              delete pr.videoAspect;
              probeVideoAspect(imgSrc(p)).then(function (ar) {
                if (ar > 0) { pr.videoAspect = ar; chg(); renderInspector(); }
              });
              chg(); renderInspector();
            });
          }));
          body.appendChild(h('p', { class: 'note', text: 'Paste a Google Drive, YouTube, Vimeo, or any embed link/code, or upload a video file up to ' + VIDEO_MAX_MB + ' MB (1:1 and custom dimensions are preserved automatically).' }));
          syncPrVidSlot();
          body.appendChild(prVidSlot);
          section(body, 'Picture');
          body.appendChild(fPicture('project', function () { return pr.image; }, function (p) { pr.image = p; }, 'Shown when there is no video, and used as the poster before a video plays.'));

          section(body, 'Description');
          body.appendChild(fArea('Description', pr.description, function (v) { pr.description = v; chg(); }, 5));

          galleryEditor(body, pr, 'Drop any file type below (images, GIFs, videos, audio, ZIP, PDF, 3D, etc.) or add links. Shown in this order when opened.');
        } },
        { n: 'Text', f: function (body) {
          section(body, 'Text');
          body.appendChild(fText('Title (Main text)', pr.title, function (v) { pr.title = v; chg(); }, { ph: 'Project name' }));
          body.appendChild(fText('Small line', pr.meta, function (v) { pr.meta = v; chg(); }, { ph: '2025 · 3D' }));
          body.appendChild(fArea('Description (Body text)', pr.description, function (v) { pr.description = v; chg(); }, 5));

          section(body, 'Buttons');
          var MODAL_POS_OPTS = [
            ['above-nav', 'Above Close / Next'],
            ['in-nav-mid', 'Between Close & Next'],
            ['beside-text', 'Next to text (right side)'],
            ['above-text', 'Above title (below small line)'],
            ['top-head', 'Top row (next to small line)'],
            ['below-nav', 'Below Close / Next']
          ];
          var OUTSIDE_POS_OPTS = [
            ['below-text', 'Below card text'],
            ['above-text', 'Above card title'],
            ['beside-text', 'Right of card text'],
            ['on-media-bl', 'On image (bottom-left)'],
            ['on-media-br', 'On image (bottom-right)']
          ];

          body.appendChild(fText('Link (optional)', pr.url, function (v) { pr.url = v; chg(); }, { url: true, ph: 'https://… or #shop' }));
          body.appendChild(fText('Link button text', pr.urlLabel, function (v) { pr.urlLabel = v; chg(); }, { ph: 'Visit' }));
          body.appendChild(fSwitch('Show this link on outside card too (off = inside only)', !!pr.urlOutside, function (v) {
            pr.urlOutside = v; chg(); renderInspector();
          }));
          if ((pr.url || '').trim()) {
            var legacyBox = h('div', { class: 'colorf' });
            legacyBox.appendChild(h('div', { class: 'chead' }, h('span', { text: 'Link placement' })));
            legacyBox.appendChild(fSelect('Position (when open)', MODAL_POS_OPTS, pr.urlModalPos || 'above-nav', function (v) {
              pr.urlModalPos = v;
              if (v === 'in-nav-mid' && (!pr.urlAlign || pr.urlAlign === 'left')) {
                pr.urlAlign = 'center';
                chg(); renderInspector();
                return;
              }
              chg();
            }));
            if (pr.urlOutside) {
              legacyBox.appendChild(fSelect('Outside card position', OUTSIDE_POS_OPTS, pr.urlOutsidePos || 'below-text', function (v) {
                pr.urlOutsidePos = v; chg();
              }));
            }
            legacyBox.appendChild(fSeg('Alignment', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], pr.urlAlign || 'left', function (v) {
              pr.urlAlign = v; chg();
            }));
            legacyBox.appendChild(fRange('Button scale', 50, 200, 5, function () { return Math.max(50, Math.min(200, Number(pr.urlScale) || 100)); }, function (v) { pr.urlScale = v; }, '%'));
            legacyBox.appendChild(fRange('Horizontal move (X)', -160, 160, 4, function () { return Number(pr.urlOffsetX) || 0; }, function (v) { pr.urlOffsetX = v; }, 'px'));
            legacyBox.appendChild(fRange('Vertical move (Y)', -120, 120, 4, function () { return Number(pr.urlOffsetY) || 0; }, function (v) { pr.urlOffsetY = v; }, 'px'));
            legacyBox.appendChild(h('div', { class: 'row' },
              sb('Reset scale (100%)', function () { pr.urlScale = 100; chg(); renderInspector(); }),
              sb('Reset move (0, 0)', function () { pr.urlOffsetX = 0; pr.urlOffsetY = 0; chg(); renderInspector(); })
            ));
            body.appendChild(legacyBox);
          }

          var shopItemOpts = collectShopItemOptions();
          if (!pr.buttons.length) {
            body.appendChild(h('p', { class: 'note', text: 'Add extra project buttons below. Place any button anywhere (between Close & Next, next to text, or custom X/Y), link it anywhere, and toggle inside-only or outside visibility.' }));
          }
          pr.buttons.forEach(function (b, k) {
            var bAct = b.action || inferActionFromUrl(b.url);
            var box = h('div', { class: 'colorf' });
            box.appendChild(h('div', { class: 'chead' },
              h('span', { text: (b.label || ('Button ' + (k + 1))) + (b.showOutside ? ' · Inside & Outside' : ' · Inside only') }),
              h('div', { class: 'row', style: 'gap:4px' },
                h('button', { class: 'ib', type: 'button', 'aria-label': 'Move button up', onclick: function () { if (k > 0) { var x = pr.buttons[k - 1]; pr.buttons[k - 1] = pr.buttons[k]; pr.buttons[k] = x; chg(); renderInspector(); } } }, icon('up', 15)),
                h('button', { class: 'ib', type: 'button', 'aria-label': 'Move button down', onclick: function () { if (k < pr.buttons.length - 1) { var x = pr.buttons[k + 1]; pr.buttons[k + 1] = pr.buttons[k]; pr.buttons[k] = x; chg(); renderInspector(); } } }, icon('down', 15)),
                h('button', { class: 'ib', type: 'button', 'aria-label': 'Duplicate button', onclick: function () { var c = clone(b); c.id = uid(); pr.buttons.splice(k + 1, 0, c); chg(); renderInspector(); } }, icon('copy', 15)),
                h('button', { class: 'ib', type: 'button', 'aria-label': 'Delete button', onclick: function () { pr.buttons.splice(k, 1); chg(); renderInspector(); } }, icon('trash', 15))
              )));
            box.appendChild(fSwitch('Show on outside card too (off = inside only)', !!b.showOutside, function (v) {
              b.showOutside = v; chg(); renderInspector();
            }));
            box.appendChild(fText('Button text', b.label, function (v) { b.label = v; chg(); }, { ph: 'Open / Buy' }));
            box.appendChild(fSelect('Where it goes', [
              ['link', 'Website link (external URL)'],
              ['shopItem', 'Specific Shop item'],
              ['shop', 'The Shop tab'],
              ['network', 'Network tab'],
              ['choose', 'Main screen'],
              ['work', 'Work tab'],
              ['page', 'Custom Page']
            ], bAct, function (v) {
              b.action = v;
              if (v === 'shopItem' && shopItemOpts.length) {
                var picked0 = shopItemOpts[0];
                if (!b.shopItemKey) {
                  b.shopItemKey = picked0.key;
                  b.shopPageId = picked0.pageId;
                  b.shopItemId = picked0.itemId;
                }
                if (!b.label || b.label === 'Open' || b.label === 'Button') b.label = 'View in Shop';
              }
              if (v === 'page' && !findCustomPage(b.pageId) && Array.isArray(S.customPages) && S.customPages.length) {
                b.pageId = S.customPages[0].id;
              }
              chg(); renderInspector();
            }));

            if (bAct === 'link') {
              box.appendChild(fText('Link URL', b.url, function (v) { b.url = v; chg(); }, { url: true, ph: 'https://…' }));
              box.appendChild(fSeg('Open link in', [['newtab', 'New tab'], ['same', 'Same tab']], b.openTarget || 'newtab', function (v) {
                b.openTarget = v; chg();
              }));
            } else if (bAct === 'shopItem') {
              if (shopItemOpts.length) {
                var selKey = b.shopItemKey || ((b.shopPageId || 'shop') + '::' + (b.shopItemId || ''));
                if (!shopItemOpts.some(function (o) { return o.key === selKey; })) {
                  selKey = shopItemOpts[0].key;
                  b.shopItemKey = selKey;
                  b.shopPageId = shopItemOpts[0].pageId;
                  b.shopItemId = shopItemOpts[0].itemId;
                }
                box.appendChild(fSelect('Shop / page item', shopItemOpts.map(function (o) { return [o.key, o.label]; }), selKey, function (v) {
                  var picked = shopItemOpts.filter(function (o) { return o.key === v; })[0];
                  b.shopItemKey = v;
                  if (picked) { b.shopPageId = picked.pageId; b.shopItemId = picked.itemId; }
                  chg();
                }));
              } else {
                box.appendChild(h('p', { class: 'note', text: 'No Shop items found yet. Add an item in The Shop first.' }));
              }
            } else if (bAct === 'page') {
              var prPgs = Array.isArray(S.customPages) ? S.customPages : [];
              if (prPgs.length) {
                box.appendChild(fSelect('Custom page', prPgs.map(function (pg) { return [pg.id, pg.title || pg.id]; }), b.pageId || prPgs[0].id, function (v) {
                  b.pageId = v; chg();
                }));
              } else {
                box.appendChild(h('p', { class: 'note', text: 'No custom pages yet — create one with + Page above.' }));
              }
            }

            box.appendChild(fSelect('Position (when open)', MODAL_POS_OPTS, b.modalPos || 'above-nav', function (v) {
              b.modalPos = v;
              if (v === 'in-nav-mid' && (!b.align || b.align === 'left')) {
                b.align = 'center';
                chg(); renderInspector();
                return;
              }
              chg();
            }));
            if (b.showOutside) {
              box.appendChild(fSelect('Outside card position', OUTSIDE_POS_OPTS, b.outsidePos || 'below-text', function (v) {
                b.outsidePos = v; chg();
              }));
            }
            box.appendChild(fSeg('Alignment', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], b.align || 'left', function (v) {
              b.align = v; chg();
            }));
            box.appendChild(fRange('Button scale', 50, 200, 5, function () { return Math.max(50, Math.min(200, Number(b.scale) || 100)); }, function (v) { b.scale = v; }, '%'));
            box.appendChild(fRange('Horizontal move (X)', -160, 160, 4, function () { return Number(b.offsetX) || 0; }, function (v) { b.offsetX = v; }, 'px'));
            box.appendChild(fRange('Vertical move (Y)', -120, 120, 4, function () { return Number(b.offsetY) || 0; }, function (v) { b.offsetY = v; }, 'px'));
            box.appendChild(h('div', { class: 'row' },
              sb('Reset scale (100%)', function () { b.scale = 100; chg(); renderInspector(); }),
              sb('Reset move (0, 0)', function () { b.offsetX = 0; b.offsetY = 0; chg(); renderInspector(); })
            ));

            box.appendChild(fSeg('Style', [['accent', 'Accent'], ['solid', 'White'], ['outline', 'Outline']], b.style || 'accent', function (v) {
              b.style = v; chg();
            }));
            box.appendChild(fColor('Fill (optional)', function () { return b.bg; }, function (v) { b.bg = v; }, BTN_SWATCHES));
            box.appendChild(fColor('Text (optional)', function () { return b.fg; }, function (v) { b.fg = v; }, BTN_SWATCHES));
            box.appendChild(fColor('Border (optional)', function () { return b.border; }, function (v) { b.border = v; }, BTN_SWATCHES));
            body.appendChild(box);
          });
          body.appendChild(sb('+ Add button', function () {
            var nextOpt = shopItemOpts[0];
            pr.buttons.push({
              id: uid(),
              label: 'Open',
              showOutside: false,
              outsidePos: 'below-text',
              modalPos: 'above-nav',
              align: 'left',
              scale: 100,
              offsetX: 0,
              offsetY: 0,
              action: 'link',
              url: '',
              openTarget: 'newtab',
              shopItemKey: nextOpt ? nextOpt.key : '',
              shopPageId: nextOpt ? nextOpt.pageId : 'shop',
              shopItemId: nextOpt ? nextOpt.itemId : '',
              style: 'accent',
              bg: '', fg: '', border: ''
            });
            chg();
            renderInspector();
          }, 'primary'));

          arrange(body, ensureProjects().items, i, 'project');
          body.appendChild(h('p', { class: 'note', text: 'Tap the work screen title to change the card width and the screen colours.' }));
        } },
        { n: 'Colors', f: function (body) {
          var c = projectColors(pr);
          var isCurOpen = function () {
            if (ptInst && ptInst.isOpen()) return ptInst.getCurrentIndex() === i;
            return openIdx === i;
          };
          var prevBtn = sb(isCurOpen() ? 'Close preview' : 'Preview open project', function () {
            if (isCurOpen()) {
              closeProject();
            } else {
              if (window.__testlabsGo) window.__testlabsGo('work');
              openProject(i);
            }
            setTimeout(syncPreviewBtns, 30);
          }, 'primary');
          prevBtn.setAttribute('data-pt-preview-idx', String(i));
          body.appendChild(h('div', { class: 'row' }, prevBtn));
          body.appendChild(h('p', { class: 'note', text: 'Every color applies only to this project. Leave a color on Default to follow the site theme.' }));

          section(body, 'Background');
          body.appendChild(fColor('Box background', function () { return c.bg; }, function (v) { c.bg = v; }));
          body.appendChild(fColor('Media area background', function () { return c.mediaBg; }, function (v) { c.mediaBg = v; }));
          body.appendChild(fColor('Borders & media dots', function () { return c.line || c.border; }, function (v) { c.line = v; delete c.border; }));
          body.appendChild(fColor('Shadow', function () { return c.shadow; }, function (v) { c.shadow = v; }));

          section(body, 'Text');
          body.appendChild(fColor('Main text (Title)', function () { return c.title || c.titleFg; }, function (v) { c.title = v; delete c.titleFg; }));
          body.appendChild(fColor('Body text (Description)', function () { return c.desc || c.descFg; }, function (v) { c.desc = v; delete c.descFg; }));
          body.appendChild(fColor('Small line (Eyebrow)', function () { return c.meta || c.metaFg; }, function (v) { c.meta = v; delete c.metaFg; }));

          section(body, 'Close & Next buttons');
          body.appendChild(fColor('Close — fill', function () { return c.closeBg; }, function (v) { c.closeBg = v; }));
          body.appendChild(fColor('Close — text', function () { return c.closeFg; }, function (v) { c.closeFg = v; }));
          body.appendChild(fColor('Close — border', function () { return c.closeBorder; }, function (v) { c.closeBorder = v; }));
          body.appendChild(fColor('Next — fill', function () { return c.nextBg; }, function (v) { c.nextBg = v; }));
          body.appendChild(fColor('Next — text', function () { return c.nextFg; }, function (v) { c.nextFg = v; }));
          body.appendChild(fColor('Next — border', function () { return c.nextBorder; }, function (v) { c.nextBorder = v; }));

          section(body, 'Project buttons (Action / Link)');
          body.appendChild(fColor('Button — fill', function () { return c.actionBg; }, function (v) { c.actionBg = v; }, BTN_SWATCHES));
          body.appendChild(fColor('Button — text', function () { return c.actionFg; }, function (v) { c.actionFg = v; }, BTN_SWATCHES));
          body.appendChild(fColor('Button — border', function () { return c.actionBorder; }, function (v) { c.actionBorder = v; }, BTN_SWATCHES));

          section(body, 'Left & Right media buttons');
          body.appendChild(fSwitch('Customize Left & Right separately', !!c.separateArrows, function (v) {
            c.separateArrows = v;
            chg();
            renderInspector();
          }));
          if (!c.separateArrows) {
            body.appendChild(fColor('Arrows — fill', function () { return c.arrowBg; }, function (v) { c.arrowBg = v; }));
            body.appendChild(fColor('Arrows — icon', function () { return c.arrowFg; }, function (v) { c.arrowFg = v; }));
            body.appendChild(fColor('Arrows — border', function () { return c.arrowBorder; }, function (v) { c.arrowBorder = v; }));
          } else {
            body.appendChild(fColor('Left arrow — fill', function () { return c.prevBg; }, function (v) { c.prevBg = v; }));
            body.appendChild(fColor('Left arrow — icon', function () { return c.prevFg; }, function (v) { c.prevFg = v; }));
            body.appendChild(fColor('Left arrow — border', function () { return c.prevBorder; }, function (v) { c.prevBorder = v; }));
            body.appendChild(fColor('Right arrow — fill', function () { return c.nextMediaBg; }, function (v) { c.nextMediaBg = v; }));
            body.appendChild(fColor('Right arrow — icon', function () { return c.nextMediaFg; }, function (v) { c.nextMediaFg = v; }));
            body.appendChild(fColor('Right arrow — border', function () { return c.nextMediaBorder; }, function (v) { c.nextMediaBorder = v; }));
          }

          section(body, 'Grid card (on Work screen)');
          body.appendChild(h('p', { class: 'note', text: 'Leave Title/Small line on Default to automatically match the Text colors above.' }));
          body.appendChild(fColor('Card fill', function () { return c.cardBg; }, function (v) { c.cardBg = v; }));
          body.appendChild(fColor('Card title override', function () { return c.cardTitleFg; }, function (v) { c.cardTitleFg = v; }));
          body.appendChild(fColor('Card small line override', function () { return c.cardMetaFg; }, function (v) { c.cardMetaFg = v; }));
          body.appendChild(fColor('Card border override', function () { return c.cardBorder; }, function (v) { c.cardBorder = v; }));

          section(body, 'Reset');
          body.appendChild(sb('Reset this project’s colors', function () {
            pr.colors = {};
            chg();
            renderInspector();
          }));
        } }
      ];
    }
    return [];
  }

  function renderActionBtnTab(body, b, arr, i, opts) {
    opts = opts || {};
    var act = b.action || (b.url === '#shop' ? 'shop' : 'link');
    section(body, 'Content');
    body.appendChild(fText('Title', b.label, function (v) { b.label = v; chg(); }, { ph: 'THE SHOP' }));
    if (opts.isLandCard) {
      body.appendChild(fText('Caption (small line)', b.caption, function (v) { b.caption = v; chg(); }, { ph: 'Products, drops' }));
      body.appendChild(fText('Number (index badge)', b.index, function (v) { b.index = v; chg(); }, { ph: '03' }));
      body.appendChild(fPosGrid('Text position on card', b.textPos || 'bottom-left', function (v) { b.textPos = v; chg(); }));
      body.appendChild(fSeg('Position on Main', [['below', 'Below Work & Network'], ['above', 'Above Work & Network']], b.placement === 'above' ? 'above' : 'below', function (v) {
        b.placement = v;
        chg();
        renderInspector();
      }));
    }
    body.appendChild(fSelect('Action', [
      ['shop', 'Open Shop'],
      ['shopItem', 'Open Specific Shop Item'],
      ['page', 'Open Custom Page'],
      ['work', 'Open Work'],
      ['network', 'Open Network'],
      ['choose', 'Open Main Screen'],
      ['link', 'Open Link / Modal']
    ], act, function (v) {
      b.action = v;
      if (v === 'shopItem' && !b.shopItemKey) {
        var sOpts = collectShopItemOptions();
        if (sOpts.length) {
          b.shopItemKey = sOpts[0].key;
          b.shopPageId = sOpts[0].pageId;
          b.shopItemId = sOpts[0].itemId;
        }
      }
      if (v === 'page' && !findCustomPage(b.pageId)) {
        if (Array.isArray(S.customPages) && S.customPages.length) b.pageId = S.customPages[0].id;
        else b.pageId = createCustomPage(b.label || 'New Page').id;
      }
      chg();
      renderInspector();
    }));

    if (act === 'shopItem') {
      section(body, 'Target product');
      var actShopOpts = collectShopItemOptions();
      if (actShopOpts.length) {
        var curActKey = b.shopItemKey || ((b.shopPageId || 'shop') + '::' + (b.shopItemId || ''));
        if (!actShopOpts.some(function (o) { return o.key === curActKey; })) curActKey = actShopOpts[0].key;
        body.appendChild(fSelect('Shop / page item', actShopOpts.map(function (o) { return [o.key, o.label]; }), curActKey, function (v) {
          var picked = actShopOpts.filter(function (o) { return o.key === v; })[0];
          b.shopItemKey = v;
          if (picked) { b.shopPageId = picked.pageId; b.shopItemId = picked.itemId; }
          chg();
        }));
      } else {
        body.appendChild(h('p', { class: 'note', text: 'No Shop items found yet. Add an item in The Shop first.' }));
      }
    }

    if (act === 'page') {
      section(body, 'Target page');
      var pagesList = Array.isArray(S.customPages) ? S.customPages : [];
      if (pagesList.length) {
        var pgOpts = pagesList.map(function (pg) { return [pg.id, pg.title || pg.id]; });
        body.appendChild(fSelect('Custom page', pgOpts, b.pageId || pgOpts[0][0], function (v) {
          b.pageId = v;
          chg();
          renderInspector();
        }));
      }
      var curPg = findCustomPage(b.pageId);
      body.appendChild(h('div', { class: 'row' },
        curPg ? sb('Edit linked page ->', function () {
          select('customPage', 0, { pageId: curPg.id });
        }, 'primary') : null,
        sb('+ Create new page', function () {
          var pg = createCustomPage(b.label || '');
          b.pageId = pg.id;
          changed();
          select('customPage', 0, { pageId: pg.id });
        })));
    }

    var showDir = (act === 'shop' || act === 'page' || act === 'work' || act === 'network' || act === 'choose' || opts.showAnim);
    if (showDir) {
      section(body, 'Transition');
      body.appendChild(fSelect('Transition Direction', [
        ['up', 'Up (page above Home)'],
        ['down', 'Down (page below Home)'],
        ['left', 'Left (page left of Home)'],
        ['right', 'Right (page right of Home)']
      ], b.dir || b.anim || 'up', function (v) {
        b.dir = v;
        b.anim = v;
        if (act === 'shop' && S.shop) S.shop.transitionDir = v;
        if (act === 'page') {
          var tpg = findCustomPage(b.pageId);
          if (tpg) tpg.transitionDir = v;
        }
        chg();
        renderInspector();
      }));
      body.appendChild(h('p', { class: 'note', text: 'Camera direction to the target screen. Clicking Back reverses cleanly.' }));
    }

    if (act === 'link') {
      section(body, 'Link settings');
      body.appendChild(fText('Link URL', b.url, function (v) { b.url = v; chg(); }, { url: true, ph: 'https://whop.com/…' }));
      body.appendChild(fSeg('Open link in', [['panel', 'Inside panel'], ['newtab', 'New tab / top window']], b.openTarget || 'panel', function (v) {
        b.openTarget = v;
        chg();
        renderInspector();
      }));
    }

    section(body, 'Cursor');
    body.appendChild(fSwitch('Custom cursor on this button', !!b.cursorOn, function (v) { b.cursorOn = v; chg(); renderInspector(); }));
    body.appendChild(fText('Cursor text', b.cursorText, function (v) { b.cursorText = v; chg(); }, { ph: 'SHOP' }));
    body.appendChild(fSeg('Cursor style', [['invert', 'Invert'], ['solid', 'Solid white'], ['black', 'Solid black'], ['accent', 'Accent']], b.cursorStyle || 'invert', function (v) {
      b.cursorStyle = v; chg();
    }));
    arrange(body, arr, i, opts.isLandCard ? 'card' : 'button');
  }

  function tabButtonAppearance(body, o, noun) {
    section(body, 'Colors');
    body.appendChild(h('p', { class: 'note', text: 'Solid colors only. Quick presets: #181818, #0E0E0E, #D9D9D9, #DF3649.' }));
    body.appendChild(fColor('Fill color', function () { return o.bg; }, function (v) { o.bg = v; }, BTN_SWATCHES));
    body.appendChild(fColor('Text color', function () { return o.fg; }, function (v) { o.fg = v; }, BTN_SWATCHES));
    body.appendChild(fColor('Border color', function () { return o.border; }, function (v) { o.border = v; }, BTN_SWATCHES));

    section(body, 'Button Image Overlay');
    body.appendChild(fSwitch('Show image inside button', o.imageOn === undefined ? !!o.image : !!o.imageOn, function (v) {
      o.imageOn = v;
      chg();
      renderInspector();
    }));
    var btnPic = fPicture('card', function () { return o.image || ''; }, function (p) {
      o.image = p;
      if (p) o.imageOn = true;
    }, 'Optional image over/inside the button.');
    body.appendChild(btnPic);
    body.appendChild(fText('Or paste image URL', o.image || '', function (v) {
      o.image = v;
      if (v && o.imageOn === undefined) o.imageOn = true;
      if (btnPic._refresh) btnPic._refresh();
      chg();
    }, { url: true, ph: 'https://…' }));
    body.appendChild(fRange('Image opacity', 0, 100, 5, function () { return o.imageOpacity == null ? 45 : Number(o.imageOpacity); }, function (v) { o.imageOpacity = v; }, '%'));

    section(body, 'Reset');
    body.appendChild(sb('Reset ' + noun + ' style', function () {
      o.bg = '#181818';
      o.fg = '#d9d9d9';
      o.border = '#d9d9d9';
      o.image = '';
      o.imageOn = false;
      o.imageOpacity = 45;
      chg();
      renderInspector();
    }));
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
    tabButtonAppearance(body, o, noun);
  }

  function tabPageLayout(body) {
    var L = S.layout;
    body.appendChild(h('p', { class: 'note', text: 'Tap anything on the page to edit it. Red outlines show what you can select.' }));
    section(body, 'Top of the page');
    body.appendChild(fSwitch('Banner', S.show.banner, function (v) { S.show.banner = v; chg(); }));
    body.appendChild(fSwitch('Logo', S.show.logo, function (v) { S.show.logo = v; chg(); }));
    body.appendChild(fSwitch('Name', S.show.name, function (v) { S.show.name = v; chg(); }));
    body.appendChild(fSwitch('Bio', S.show.bio, function (v) { S.show.bio = v; chg(); }));
    body.appendChild(fSwitch('Footer (Network page)', S.show.footer !== false, function (v) { S.show.footer = v; chg(); }));
    body.appendChild(sb('Banner only', function () {
      S.show.banner = true; S.show.logo = false; S.show.name = false; S.show.bio = false;
      chg(); renderInspector();
    }));
    section(body, 'Size');
    body.appendChild(fSeg('Column width', [['narrow', 'Narrow'], ['medium', 'Medium'], ['wide', 'Wide'], ['xl', 'Extra wide']], L.width, function (v) { L.width = v; chg(); }));
    section(body, 'Individual page scales');
    var scaleDev = tabMemo.scaleDev || 'desk';
    body.appendChild(fSeg('Device', [['desk', 'Desktop'], ['tablet', 'Tablet'], ['phone', 'Phone']], scaleDev, function (v) {
      tabMemo.scaleDev = v;
      renderInspector();
    }));
    var devKeySuffix = scaleDev === 'phone' ? 'scalePhone' : (scaleDev === 'tablet' ? 'scaleTablet' : 'scale');
    var netKey = scaleDev === 'phone' ? 'scalePhone' : (scaleDev === 'tablet' ? 'scaleTablet' : 'scaleDesk');
    var LDsc = S.landing || DEFAULT.landing;
    var WPsc = S.workPage || DEFAULT.workPage;
    var SHsc = S.shop || DEFAULT.shop;
    body.appendChild(fRange('Main page', 50, 200, 5, function () { return Number(LDsc[devKeySuffix]) || 100; }, function (v) { LDsc[devKeySuffix] = v; }, '%'));
    body.appendChild(fRange('Work page', 60, 200, 5, function () { return Number(WPsc[devKeySuffix]) || 100; }, function (v) { WPsc[devKeySuffix] = v; }, '%'));
    body.appendChild(fRange('Network page', 60, 250, 5, function () { return Number(L[netKey]) || (scaleDev === 'desk' ? 125 : 100); }, function (v) { L[netKey] = v; }, '%'));
    body.appendChild(fRange('The Shop', 60, 200, 5, function () {
      var sv = SHsc[devKeySuffix];
      return Number(sv != null ? sv : (scaleDev === 'desk' ? WPsc.scale : 100)) || 100;
    }, function (v) { SHsc[devKeySuffix] = v; }, '%'));
    (S.customPages || []).forEach(function (cpg) {
      if (!cpg) return;
      body.appendChild(fRange(cpg.title || 'Custom page', 60, 200, 5, function () {
        return Number(cpg[devKeySuffix]) || 100;
      }, function (v) { cpg[devKeySuffix] = v; }, '%'));
    });
    body.appendChild(sb('Reset scales for this device', function () {
      LDsc[devKeySuffix] = 100;
      WPsc[devKeySuffix] = 100;
      L[netKey] = scaleDev === 'desk' ? 125 : 100;
      SHsc[devKeySuffix] = 100;
      (S.customPages || []).forEach(function (cpg) { if (cpg) cpg[devKeySuffix] = 100; });
      chg();
      renderInspector();
    }));
    section(body, 'Shadow');
    body.appendChild(fRange('Shadow distance', 0, 24, 1, function () { return clampNum(L.shadowPx, 10, 0, 24); }, function (v) { L.shadowPx = v; }, ' px'));
    body.appendChild(sb('Shadow colour (Overall -> Look)', openColors));
    section(body, 'Opening the editor');
    var accSum = ET.formatAccessSummary(editorAccessCfg());
    body.appendChild(h('p', { class: 'note', text: 'Desktop: ' + accSum.desktop + ' · Phone: ' + accSum.phone }));
    body.appendChild(sb('Change shortcut & phone preset', function () {
      tabMemo.overall = 3;
      select('overall', 0);
    }));
  }

  function tabEditorAccess(body) {
    var acc = editorAccessCfg();
    S.editorAccess = acc;
    function applyAccess(reRender) {
      S.editorAccess = ET.normalizeEditorAccess(acc);
      saveStoredAccess(S.editorAccess);
      changed();
      syncPhoneTriggerUI();
      if (reRender !== false) renderInspector();
    }

    body.appendChild(h('p', {
      class: 'note',
      text: 'Choose how the editor opens next time on desktop and phone. Changes save immediately on this browser and are stored in site.json when you publish. /#edit always works.'
    }));

    section(body, 'Desktop — Keyboard & Mouse');

    var isRecKey = recordingMode === 'key';
    var keyBox = h('div', { class: 'f' }, h('span', { text: 'Assigned keyboard button' }));
    var keyBtn = h('button', {
      type: 'button',
      class: 'keycap' + (isRecKey ? ' rec' : ''),
      'aria-pressed': isRecKey ? 'true' : 'false',
      onclick: function () {
        recordingMode = (recordingMode === 'key') ? '' : 'key';
        renderInspector();
      }
    },
      h('span', { class: 'keycap-val', text: isRecKey ? 'Press any key or combo…' : ET.formatShortcutLabel(acc.desktop.key) }),
      h('span', { class: 'keycap-act', text: isRecKey ? 'Esc cancels' : 'Assign' })
    );
    keyBox.appendChild(keyBtn);
    body.appendChild(keyBox);

    var keyChips = h('div', { class: 'chips' });
    ET.DESKTOP_KEY_PRESETS.forEach(function (pair) {
      keyChips.appendChild(h('button', {
        type: 'button',
        class: 'chip' + (acc.desktop.key === pair[0] ? ' on' : ''),
        text: pair[1],
        onclick: function () {
          recordingMode = '';
          acc.desktop.key = pair[0];
          applyAccess(true);
          toast(pair[0] ? ('Desktop key set to ' + ET.formatShortcutLabel(pair[0]) + '.') : 'Desktop keyboard shortcut turned off.');
        }
      }));
    });
    body.appendChild(keyChips);

    body.appendChild(fSwitch('Pressing key also closes editor', acc.desktop.toggle !== false, function (v) {
      acc.desktop.toggle = v;
      applyAccess(false);
    }));

    var isRecMouse = recordingMode === 'mouse';
    var mouseBox = h('div', { class: 'f' }, h('span', { text: 'Assigned mouse button / trigger' }));
    var mouseBtn = h('button', {
      type: 'button',
      class: 'keycap' + (isRecMouse ? ' rec' : ''),
      'aria-pressed': isRecMouse ? 'true' : 'false',
      onclick: function () {
        recordingMode = (recordingMode === 'mouse') ? '' : 'mouse';
        renderInspector();
      }
    },
      h('span', { class: 'keycap-val', text: isRecMouse ? 'Click target mouse button…' : ET.formatMouseLabel(acc.desktop.mouse) }),
      h('span', { class: 'keycap-act', text: isRecMouse ? 'Esc cancels' : 'Assign' })
    );
    mouseBox.appendChild(mouseBtn);
    body.appendChild(mouseBox);

    body.appendChild(fSelect('Mouse trigger preset', ET.DESKTOP_MOUSE_PRESETS, acc.desktop.mouse, function (v) {
      recordingMode = '';
      acc.desktop.mouse = v;
      applyAccess(true);
      toast('Desktop mouse trigger: ' + ET.formatMouseLabel(v) + '.');
    }));

    body.appendChild(fSwitch('Keep classic 5-tap footer / brand as backup', !!acc.desktop.footerTapBackup, function (v) {
      acc.desktop.footerTapBackup = v;
      applyAccess(false);
    }));

    section(body, 'Phone — Touch Presets');
    body.appendChild(fSelect('How to open on phone', ET.PHONE_PRESETS.map(function (p) { return [p[0], p[1]]; }), acc.phone.preset, function (v) {
      acc.phone.preset = v;
      applyAccess(true);
    }));
    var activePhoneMeta = ET.PHONE_PRESETS.filter(function (p) { return p[0] === acc.phone.preset; })[0];
    if (activePhoneMeta) {
      body.appendChild(h('p', { class: 'note', text: activePhoneMeta[2] }));
    }

    if (acc.phone.preset === 'longpress-corner' || acc.phone.preset === 'corner-btn') {
      body.appendChild(fSeg('Corner position', ET.PHONE_CORNERS, acc.phone.corner, function (v) {
        acc.phone.corner = v;
        applyAccess(false);
      }));
    }
    if (acc.phone.preset === 'longpress-corner') {
      body.appendChild(fRange('Long-press hold time', 350, 2000, 50, function () {
        return acc.phone.holdMs;
      }, function (v) {
        acc.phone.holdMs = v;
        saveStoredAccess(acc);
      }, ' ms'));
    }

    section(body, 'Reset');
    body.appendChild(sb('Reset shortcuts to default', function () {
      recordingMode = '';
      S.editorAccess = clone(ET.DEFAULT_ACCESS);
      saveStoredAccess(S.editorAccess);
      changed();
      syncPhoneTriggerUI();
      renderInspector();
      toast('Reset to Shift + E (desktop) and Long-press corner (phone).');
    }));
  }

  function tabPageFonts(body) {
    section(body, 'Main page secondary font');
    body.appendChild(fFont(
      'Open for work, card captions & strip',
      function () { return resolveLandingCaptionFontKey(S.landing && S.landing.fonts && S.landing.fonts.caption) || 'silkscreen'; },
      function (k) {
        if (!S.landing.fonts || typeof S.landing.fonts !== 'object') S.landing.fonts = { main: 'Edit Undo', caption: 'Silkscreen' };
        S.landing.fonts.caption = FONT_FAMILY_NAMES[k] || k;
      },
      'OPEN FOR WORK'
    ));
    body.appendChild(h('p', { class: 'note', text: 'Keeps Edit Undo constant on Work, Network, and The Shop while changing the secondary font across the main screen.' }));
    renderCustomFontControls(body, {
      hint: 'Upload a font file (.ttf, .otf, .woff or .woff2, up to 3 MB) to use it immediately on the secondary text and make My own font available in Headings & Text below.',
      onUpload: function () {
        if (!S.landing.fonts || typeof S.landing.fonts !== 'object') S.landing.fonts = { main: 'Edit Undo', caption: 'Silkscreen' };
        S.landing.fonts.caption = 'My Custom Font';
      }
    });
    section(body, 'Headings');
    body.appendChild(fFont('Name and section titles', function () { return S.layout.headFont; }, function (k) { S.layout.headFont = k; }));
    section(body, 'Text');
    body.appendChild(fFont('Buttons and everything else', function () { return S.layout.bodyFont; }, function (k) { S.layout.bodyFont = k; }));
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
    else if (t === 'landBtn') title = ((S.landing.buttons || [])[i] || {}).label || 'Main Card';
    else if (t === 'landCore') {
      var lcItem = (S.landing && S.landing.cards && S.landing.cards[i]) || {};
      var lchItem = (S.choose && S.choose[i === 0 ? 'work' : 'network']) || {};
      title = ((S.choose && S.choose.layout || 'index') === 'cards' ? lcItem.title : lchItem.label) || (i === 0 ? 'Work' : 'Network');
    }
    else if (t === 'shopBtn') title = ((S.shop.buttons || [])[i] || {}).label || 'Shop Button';
    else if (t === 'shopItem') title = ((S.shop.items || [])[i] || {}).title || 'Shop Card';
    else if (t === 'pageBtn') {
      var pgForBtn = findCustomPage(sel && sel.pageId);
      title = (pgForBtn && (pgForBtn.buttons || [])[i] && pgForBtn.buttons[i].label) || 'Page Button';
    } else if (t === 'pageItem') {
      var pgForItem = findCustomPage(sel && sel.pageId);
      title = (pgForItem && (pgForItem.items || [])[i] && pgForItem.items[i].title) || 'Page Card';
    } else if (t === 'customPage') {
      var pgSel = findCustomPage(sel && sel.pageId);
      title = (pgSel && pgSel.title) || 'Custom Page';
    }
    else if (t === 'screenChoose') title = 'Main screen';
    else if (t === 'screenWork') title = 'Work screen';
    else if (t === 'screenShop') title = (S.shop && S.shop.title) || 'The Shop';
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
    var inspKey = (sel ? (sel.t + ':' + (sel.i || 0) + ':' + (sel.pageId || '')) : 'page') + '|' + active;
    var keepScroll = inspBody.__inspKey === inspKey;
    var prevScrollTop = keepScroll ? inspBody.scrollTop : 0;
    inspBody.__inspKey = inspKey;
    inspBody.textContent = '';
    if (pageBtn) pageBtn.classList.toggle('on', !sel);
    syncSwitch();
    if (tabs[active]) tabs[active].f(inspBody);
    if (window.smoothPage && window.smoothPage.bind) window.smoothPage.bind(inspBody);
    var targetY = keepScroll ? prevScrollTop : 0;
    inspBody.scrollTop = targetY;
    if (inspBody.__lenis) {
      inspBody.__lenis.resize();
      inspBody.__lenis.scrollTo(targetY, { immediate: true, force: true });
    }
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
    if (window.smoothPage && window.smoothPage.bind) window.smoothPage.bind(body);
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
    /* Include Main, Work, Network, and Shop button/product images so uploads are saved cleanly. */
    var CH = S.choose || {};
    list.push(CH.bg, CH.work && CH.work.image, CH.network && CH.network.image);
    ((S.landing && S.landing.cards) || []).forEach(function (c) { list.push(c.image); });
    (S.buttons || []).forEach(function (b) { list.push(b && b.image); });
    ((S.landing && S.landing.buttons) || []).forEach(function (b) { list.push(b && b.image); });
    ((S.workPage && S.workPage.buttons) || []).forEach(function (b) { list.push(b && b.image); });
    ((S.shop && S.shop.buttons) || []).forEach(function (b) { list.push(b && b.image); });
    ((S.shop && S.shop.items) || []).forEach(function (it) {
      if (!it) return;
      list.push(it.image);
      (Array.isArray(it.media) ? it.media : []).forEach(function (m) { if (m) list.push(m.src); });
    });
    (S.customPages || []).forEach(function (pg) {
      if (!pg) return;
      (pg.buttons || []).forEach(function (b) { list.push(b && b.image); });
      (pg.items || []).forEach(function (it) {
        if (!it) return;
        list.push(it.image);
        (Array.isArray(it.media) ? it.media : []).forEach(function (m) { if (m) list.push(m.src); });
      });
    });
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
    inp.accept = 'image/*,.gif';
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
        toast('Font added (' + f.name + '). Tap Save to publish it.');
        done(path, f.name);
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
        probeVideoAspect(String(fr.result)).then(function (ar) {
          done(path, ar);
        });
      };
      fr.readAsDataURL(f);
    });
    pickInput = inp;
    document.body.appendChild(inp);
    inp.click();
  }
  function readPicture(f, kind, done, onFail) {
    var extRaw = (f && f.name ? f.name.split('.').pop() : '').toLowerCase();
    if (extRaw === 'gif' || (f && f.type === 'image/gif')) {
      if (f.size > VIDEO_MAX) {
        toast('That GIF is ' + Math.round(f.size / 1048576) + ' MB. The limit is ' + VIDEO_MAX_MB + ' MB.');
        if (onFail) onFail();
        return;
      }
      var gifFr = new FileReader();
      gifFr.onerror = function () {
        if (onFail) onFail(); else toast('I could not open that GIF.');
      };
      gifFr.onload = function () {
        var gifPath = 'images/' + kind + '-' + Date.now().toString(36) + '.gif';
        pending[gifPath] = { b64: String(gifFr.result).split(',')[1] || '', url: gifFr.result };
        toast('GIF added (animation kept). Tap Save to publish it.');
        done(gifPath);
      };
      gifFr.readAsDataURL(f);
      return;
    }
    toast('Reading picture…');
    var fr = new FileReader();
    fr.onerror = function () {
      if (onFail) onFail(); else toast('I could not open that file. Try another picture.');
    };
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
          if (onFail) onFail(); else toast('I could not process that picture. Try a JPG or PNG.');
        }
      };
      img.onerror = function () {
        if (onFail) onFail(); else toast('That picture type can’t be read here. Use a JPG, PNG or WebP.');
      };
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
  function renderScreenSwitcher() {
    if (!screenswEl) return;
    screenswEl.textContent = '';
    [['Overall', 'overall', null], ['Main', 'screenChoose', 'choose'], ['Work', 'screenWork', 'work'], ['Shop', 'screenShop', 'shop'], ['Network', 'page', 'network']].forEach(function (p) {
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
    (S.customPages || []).forEach(function (pg) {
      if (!pg || !pg.id) return;
      var pb = h('button', {
        type: 'button', text: short(pg.title || 'Page', 14),
        onclick: function () {
          if (window.__testlabsGo) window.__testlabsGo(pg.id);
          select('customPage', 0, { pageId: pg.id });
        }
      });
      pb.setAttribute('data-screen', 'customPage');
      pb.setAttribute('data-page-id', pg.id);
      screenswEl.appendChild(pb);
    });
    var addPageBtn = h('button', {
      type: 'button', text: '+ Page',
      onclick: function () {
        var newBtnIdx = addMainButtonAndPage();
        var lb = S.landing.buttons[newBtnIdx];
        changed();
        select('customPage', 0, { pageId: lb.pageId });
      }
    });
    addPageBtn.setAttribute('data-screen', 'addPage');
    screenswEl.appendChild(addPageBtn);
    syncSwitch();
  }

  function showChrome() {
    if (tbar) return;
    prepareAllViewMedia();
    saveBtn = h('button', { class: 'tb primary', type: 'button', text: 'Save', onclick: save });
    pageBtn = ib('sliders', 'Page settings', function () {
      if (window.__testlabsGo) window.__testlabsGo('network');
      select(null);
    });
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
    renderScreenSwitcher();
    insp.appendChild(inspHead);
    insp.appendChild(screenswEl);
    insp.appendChild(inspTabs);
    insp.appendChild(inspBody);
    insp.addEventListener('dragover', function (e) { e.preventDefault(); });
    insp.addEventListener('drop', function (e) { e.preventDefault(); });
    ui.appendChild(insp);
    if (window.smoothPage && window.smoothPage.bind) window.smoothPage.bind(inspBody);
    if (window.ResizeObserver) {
      var roRaf = 0, lastH = -1;
      ro = new ResizeObserver(function () {
        if (!insp) return;
        var hPx = insp.offsetHeight;
        if (hPx === lastH) return;
        lastH = hPx;
        if (roRaf) cancelAnimationFrame(roRaf);
        roRaf = requestAnimationFrame(function () {
          roRaf = 0;
          if (insp) root.style.setProperty('--insp-h', insp.offsetHeight + 'px');
        });
      });
      ro.observe(insp);
      ro._cancel = function () { if (roRaf) { cancelAnimationFrame(roRaf); roRaf = 0; } };
    }
    updateBar();
  }
  function hideChrome() {
    if (ro) { if (ro._cancel) ro._cancel(); ro.disconnect(); ro = null; }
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
    sel = { t: 'overall', i: 0 };
    tabMemo.overall = 0;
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
  }
  function previewOff() {
    previewing = false;
    editing = true;
    if (backBtn) { backBtn.remove(); backBtn = null; }
    tbar.hidden = false;
    insp.hidden = false;
    render();
    renderInspector();
  }

  function enterEdit() {
    if (editing || previewing) return;
    recordingMode = '';
    clearPhoneHold();
    editing = true;
    sel = null;
    histInit();
    showChrome();
    render();
    renderInspector();
    var cfg = getCfg();
    if (cfg && cfg.token && cfg.owner && cfg.repo) {
      freshFromGitHub(cfg).then(function (d) {
        if (d && editing && !isDirty()) {
          S = merge(DEFAULT, d);
          var storedAcc = loadStoredAccess();
          if (storedAcc && !d.editorAccess) S.editorAccess = storedAcc;
          saved = JSON.stringify(S);
          histInit(); render(); renderInspector(); updateBar();
        }
      });
    }
  }
  function leave() {
    recordingMode = '';
    editing = false;
    previewing = false;
    sel = null;
    hideChrome();
    var cv = window.__testlabsCurrentView ? window.__testlabsCurrentView() : 'network';
    var nextHash = cv === 'choose' ? '' : '#' + cv;
    try {
      history.replaceState(null, '', location.pathname + location.search + nextHash);
    } catch (e) {}
    render();
  }
  function exitEdit() {
    flushHist();
    recordingMode = '';
    if (isDirty()) {
      var cfg = getCfg();
      if (hasOnlyAccessDiff() && !(cfg && cfg.token && cfg.owner)) {
        saveStoredAccess(S.editorAccess);
        saved = JSON.stringify(S);
        leave();
        toast('Editor shortcut saved on this browser.');
        return;
      }
      sheet('Leave without saving?', function (body, close) {
        body.appendChild(h('p', { class: 'note', text: 'Your changes are not live yet. Leaving now discards them.' }));
        body.appendChild(h('div', { class: 'row' },
          sb('Keep editing', close, 'primary'),
          sb('Leave and discard', function () {
            var keepAcc = loadStoredAccess();
            S = JSON.parse(saved);
            if (keepAcc) S.editorAccess = keepAcc;
            pending = {};
            close();
            leave();
          })
        ));
      });
      return;
    }
    leave();
  }
  /* Configurable desktop shortcut + key/mouse assignment capture (capture phase). */
  window.addEventListener('keydown', function (e) {
    if (recordingMode) {
      var rk = e.key || '';
      if (rk === 'Escape' || rk === 'Esc') {
        e.preventDefault();
        e.stopPropagation();
        recordingMode = '';
        renderInspector();
        return;
      }
      if (recordingMode === 'key') {
        if (rk === 'Shift' || rk === 'Control' || rk === 'Alt' || rk === 'Meta' || rk === 'OS') return;
        e.preventDefault();
        e.stopPropagation();
        var sc = ET.eventToShortcut(e);
        if (!sc) {
          toast('Use a letter, number, symbol, or F1–F12 key.');
          return;
        }
        recordingMode = '';
        S.editorAccess = editorAccessCfg();
        S.editorAccess.desktop.key = sc;
        saveStoredAccess(S.editorAccess);
        changed();
        renderInspector();
        toast('Desktop key set to ' + ET.formatShortcutLabel(sc) + '.');
        return;
      }
    }
    if (previewing) return;
    var ae = document.activeElement;
    var isInputFocused = !!(ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable));
    if (ET.matchesDesktopKey(e, editorAccessCfg(), {
      isPhone: ET.isPhoneContext(window),
      isRecording: !!recordingMode,
      editing: editing,
      isInputFocused: isInputFocused
    })) {
      e.preventDefault();
      e.stopPropagation();
      if (editing) exitEdit();
      else enterEdit();
    }
  }, true);

  function onMouseTriggerDown(e) {
    if (recordingMode === 'mouse') {
      var trig = ET.mouseEventToTrigger(e);
      if (trig) {
        e.preventDefault();
        e.stopPropagation();
        recordingMode = '';
        S.editorAccess = editorAccessCfg();
        S.editorAccess.desktop.mouse = trig;
        saveStoredAccess(S.editorAccess);
        changed();
        renderInspector();
        toast('Mouse trigger set to ' + ET.formatMouseLabel(trig) + '.');
      }
      return;
    }
    if (editing || previewing) return;
    if (ET.matchesDesktopMouse(e, editorAccessCfg(), {
      isPhone: ET.isPhoneContext(window),
      isRecording: !!recordingMode,
      editing: editing
    })) {
      e.preventDefault();
      e.stopPropagation();
      enterEdit();
    }
  }
  window.addEventListener('mousedown', onMouseTriggerDown, true);
  window.addEventListener('auxclick', function (e) {
    if (recordingMode === 'mouse' && ET.mouseEventToTrigger(e)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (!editing && !previewing && ET.matchesDesktopMouse(e, editorAccessCfg(), {
      isPhone: ET.isPhoneContext(window),
      isRecording: !!recordingMode,
      editing: editing
    })) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  document.addEventListener('click', function (e) {
    if (editing || previewing || recordingMode) return;
    var acc = editorAccessCfg();
    if (!ET.isPhoneContext(window)) {
      if (acc.desktop.mouse === 'triple' && e.detail === 3 && !e.target.closest('a, button, input, textarea, select')) {
        e.preventDefault();
        enterEdit();
      }
      return;
    }
    if (acc.phone.preset === 'triple-brand' && e.target.closest('.ld-brand, .work-title, .col h1, .shop-title')) {
      brandTapCount++;
      clearTimeout(brandTapT);
      brandTapT = setTimeout(function () { brandTapCount = 0; }, 1500);
      if (brandTapCount >= 3) {
        brandTapCount = 0;
        e.preventDefault();
        e.stopPropagation();
        enterEdit();
      }
    }
  }, true);
  document.addEventListener('touchstart', function (e) {
    if (editing || previewing) return;
    var acc = editorAccessCfg();
    if (!ET.isPhoneContext(window) || acc.phone.preset !== 'three-finger') return;
    if (e.touches && e.touches.length === 3) {
      e.preventDefault();
      enterEdit();
    }
  }, { passive: false, capture: true });
  window.addEventListener('resize', syncPhoneTriggerUI);

  /* Keyboard: Cmd/Ctrl+S saves, Cmd/Ctrl+Z undoes, Escape closes or deselects. */
  window.addEventListener('keydown', function (e) {
    if (!editing || recordingMode) return;
    var k = (e.key || '').toLowerCase();
    if ((e.metaKey || e.ctrlKey) && k === 's') { e.preventDefault(); save(); }
    else if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (k === 'escape') {
      if (mediaPickEl) { closeMediaPicker(); return; }
      if (shopModalEl) { closeShopModal(); return; }
      var back = document.querySelector('.sheet-back');
      if (back) { back.remove(); return; }
      if (openIdx >= 0) { closeProject(); return; }
      if (sel) select(null);
    }
  });
  /* On the live site, Escape closes an open modal/project cleanly before Page 2 reversal. */
  document.addEventListener('keydown', function (e) {
    if (editing) return;
    if (e.key === 'Escape') {
      if (shopModalEl) {
        e.preventDefault();
        e.stopPropagation();
        closeShopModal();
        return;
      }
      if (openIdx >= 0) {
        e.preventDefault();
        e.stopPropagation();
        closeProject();
      }
    }
  }, true);

  window.addEventListener('beforeunload', function (e) {
    if ((editing || previewing) && isDirty() && !hasOnlyAccessDiff()) { e.preventDefault(); e.returnValue = ''; }
  });
  window.addEventListener('hashchange', function () {
    syncSwitch();
    if (location.hash === '#edit') {
      closeAllOverlays({ immediate: true });
      enterEdit();
    } else if (!editing) {
      var parsed = (window.TestlabsRouter && window.TestlabsRouter._internal && window.TestlabsRouter._internal.parseHash)
        ? window.TestlabsRouter._internal.parseHash(location.hash)
        : (location.hash ? location.hash.slice(1).toLowerCase() : 'choose');
      var curView = window.__testlabsCurrentView ? window.__testlabsCurrentView() : '';
      if (parsed === curView && (shopModalEl || (ptInst && ptInst.isOpen()) || openIdx >= 0)) {
        closeAllOverlays({ immediate: true });
      }
    }
  });
  app.addEventListener('click', function (e) {
    if (editing && !e.target.closest('.blk, .addb, .slidebar')) select(null);
  });
  var stageHost = document.getElementById('stage');
  if (stageHost) {
    stageHost.addEventListener('click', function (e) {
      if (!editing) return;
      if (e.target.closest('[data-back-to-choose], .shop-back, .to-choose')) {
        if (sel) {
          sel = null;
          render();
          renderInspector();
        }
        return;
      }
      if (!e.target.closest('.blk, .addb, .slidebar') && sel) {
        select(null);
      }
    });
  }

  /* ---------- start ---------- */
  var bootRevealed = false;
  var workDoneScheduled = false;

  function scheduleWorkDone() {
    if (workDoneScheduled || document.documentElement.classList.contains('wk-done')) return;
    workDoneScheduled = true;
    setTimeout(function () {
      document.documentElement.classList.add('wk-done');
    }, 1400);
  }

  function waitForFontsReady(cfg, maxWaitMs) {
    if (!document.fonts || !document.fonts.ready) return Promise.resolve();
    var cap = Math.max(300, Number(maxWaitMs) || 2200);
    var descriptors = buildFontReadyDescriptors(cfg);
    var loads = descriptors.map(function (desc) {
      try {
        return typeof document.fonts.load === 'function'
          ? document.fonts.load(desc).catch(function () {})
          : Promise.resolve();
      } catch (e) {
        return Promise.resolve();
      }
    });
    var readyPromise = Promise.all(loads).then(function () {
      return document.fonts.ready;
    }).catch(function () {});
    var timeout = new Promise(function (res) { setTimeout(res, cap); });
    return Promise.race([readyPromise, timeout]);
  }

  function waitForActiveMediaReady(viewName, maxWaitMs) {
    var viewEl = document.getElementById('view-' + (viewName || 'choose'));
    if (!viewEl) return Promise.resolve();
    var imgs = Array.prototype.slice.call(viewEl.querySelectorAll('img'));
    if (!imgs.length) return Promise.resolve();
    var cap = Math.max(200, Number(maxWaitMs) || 500);
    var waiters = imgs.map(function (im) {
      if (!im.getAttribute('src')) return Promise.resolve();
      var loaded = (im.complete && im.naturalWidth > 0)
        ? Promise.resolve()
        : new Promise(function (res) {
            im.addEventListener('load', res, { once: true });
            im.addEventListener('error', res, { once: true });
          });
      return loaded.then(function () {
        return im.decode ? im.decode().catch(function () {}) : null;
      });
    });
    var timeout = new Promise(function (res) { setTimeout(res, cap); });
    return Promise.race([Promise.all(waiters), timeout]);
  }

  function collectSiteImageUrls(data) {
    var seen = Object.create(null);
    var out = [];
    function isImgUrl(u) {
      if (!u || typeof u !== 'string') return false;
      var s = u.trim();
      if (!s || /^data:video|^blob:/i.test(s)) return false;
      var low = s.split('?')[0].split('#')[0].toLowerCase();
      if (/\.(mp4|webm|mov|m4v|ogv|mp3|wav|ogg|m4a|pdf|zip|rar|blend|fbx|obj|gltf|glb)$/.test(low)) return false;
      if (/^https?:\/\//i.test(s) && !/\.(webp|png|jpe?g|gif|avif|svg)$/.test(low)) return false;
      return /\.(webp|png|jpe?g|gif|avif|svg)$/.test(low);
    }
    function push(u) {
      if (!isImgUrl(u)) return;
      var resolved = imgSrc(u.trim());
      if (resolved && !seen[resolved]) { seen[resolved] = true; out.push(resolved); }
    }
    if (!data || typeof data !== 'object') return out;
    push(data.banner);
    push(data.logo);
    ((data.landing && data.landing.cards) || []).forEach(function (c) {
      if (c) push(c.image);
    });
    ((data.work && data.work.items) || []).forEach(function (it) {
      if (!it) return;
      push(it.image);
      (it.media || []).forEach(function (m) {
        if (m && m.type !== 'video' && m.type !== 'audio' && m.type !== 'file') push(m.src);
      });
    });
    ((data.projects && data.projects.items) || []).forEach(function (p) {
      if (!p) return;
      push(p.image);
      (p.media || []).forEach(function (m) {
        if (m && m.type !== 'video' && m.type !== 'audio' && m.type !== 'file' && !m.embed) push(m.src);
      });
    });
    ((data.shop && data.shop.items) || []).forEach(function (it) {
      if (!it) return;
      push(it.image);
      (it.media || []).forEach(function (m) {
        if (m && m.type !== 'video' && m.type !== 'audio' && m.type !== 'file' && !m.embed) push(m.src);
      });
    });
    (data.pages || []).forEach(function (pg) {
      ((pg && pg.items) || []).forEach(function (it) {
        if (!it) return;
        push(it.image);
        (it.media || []).forEach(function (m) {
          if (m && m.type !== 'video' && m.type !== 'audio' && m.type !== 'file' && !m.embed) push(m.src);
        });
      });
    });
    return out;
  }

  function preloadAllSiteImages(data, maxWaitMs) {
    if (editing) return Promise.resolve();
    var urls = collectSiteImageUrls(data);
    if (!urls.length) return Promise.resolve();
    if (!window.__testlabsPreloadedImgs) window.__testlabsPreloadedImgs = [];
    if (!window.__testlabsPreloadedMap) window.__testlabsPreloadedMap = Object.create(null);
    var waiters = urls.map(function (url) {
      var existing = window.__testlabsPreloadedMap[url];
      if (existing && existing.complete && existing.naturalWidth > 0) return Promise.resolve();
      return new Promise(function (resolve) {
        var im = new Image();
        im.decoding = 'async';
        im.fetchPriority = 'high';
        window.__testlabsPreloadedMap[url] = im;
        window.__testlabsPreloadedImgs.push(im);
        var done = false;
        function fin() {
          if (done) return;
          done = true;
          if (im.decode && im.naturalWidth > 0) {
            im.decode().catch(function () {}).then(resolve);
          } else {
            resolve();
          }
        }
        im.addEventListener('load', fin, { once: true });
        im.addEventListener('error', fin, { once: true });
        im.src = url;
        if (im.complete) fin();
      });
    });
    var cap = Math.max(400, Number(maxWaitMs) || 3500);
    return Promise.race([
      Promise.all(waiters),
      new Promise(function (res) { setTimeout(res, cap); })
    ]);
  }

  function scheduleBackgroundWarm() {
    prepareAllViewMedia();
  }

  function loadPublic() {
    var timeout = new Promise(function (res) { setTimeout(function () { res(null); }, 2500); });
    var req = fetch('site.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    return Promise.race([req, timeout]);
  }

  function lockAllViewPositions() {
    var current = window.__testlabsCurrentView ? window.__testlabsCurrentView() : 'choose';
    if (window.__testlabsLockInitialPositions) {
      window.__testlabsLockInitialPositions(current);
    } else if (window.__testlabsPlace) {
      window.__testlabsPlace(current, { prevView: 'choose', instant: true });
    }
    if (window.smoothPage && window.smoothPage.refresh) {
      window.smoothPage.refresh();
    }
  }

  function revealBoot() {
    if (bootRevealed) return;
    bootRevealed = true;
    lockAllViewPositions();
    var stageEl = document.getElementById('stage');
    if (stageEl) void stageEl.offsetHeight;
    /* Two frames: lock final positions with .preload active, then release transitions & reveal together. */
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (document.body) document.body.classList.remove('preload');
        if (window.__testlabsUnlockBoot) window.__testlabsUnlockBoot();
        else if (stageEl) stageEl.classList.remove('no-anim');
        document.documentElement.classList.remove('boot');
        scheduleWorkDone();
        scheduleBackgroundWarm();
      });
    });
  }

  /* safety net: never leave the page hidden if something goes wrong */
  setTimeout(revealBoot, 6000);

  loadPublic().then(function (data) {
    S = merge(DEFAULT, data || {});
    var storedAcc = loadStoredAccess();
    if (storedAcc) S.editorAccess = storedAcc;
    saved = JSON.stringify(S);
    if (location.hash === '#edit') {
      editing = true;
      sel = null;
      histInit();
      showChrome();
    }
    applyLayout();
    render();
    var activeView = initialActiveViewName();
    prepareAllViewMedia();
    return Promise.all([waitForFontsReady(S, 1200), waitForActiveMediaReady(activeView, 3000), preloadAllSiteImages(S, 3500)]);
  }).then(function () {
    if (editing) {
      renderInspector();
      var cfg = getCfg();
      if (cfg && cfg.token && cfg.owner && cfg.repo) {
        freshFromGitHub(cfg).then(function (d) {
          if (d && editing && !isDirty()) {
            S = merge(DEFAULT, d);
            var storedAcc2 = loadStoredAccess();
            if (storedAcc2 && !d.editorAccess) S.editorAccess = storedAcc2;
            saved = JSON.stringify(S);
            histInit(); render(); renderInspector(); updateBar();
          }
        });
      }
    }
    app.classList.remove('loading');
    revealBoot();
  });
  /* ---------- restored: motion helpers, Overall and Motion tabs ---------- */
  var EASE_PRESETS = [
    ['apple', 'Apple', 'cubic-bezier(0.32,0.72,0,1)'],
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
    var pid = sel && sel.pageId;
    Array.prototype.forEach.call(document.querySelectorAll('.screensw button'), function (b) {
      var ds = b.getAttribute('data-screen');
      var on = ds === want && (ds !== 'customPage' || b.getAttribute('data-page-id') === pid);
      b.classList.toggle('on', on);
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
    body.appendChild(fRange('Shadow distance', 0, 24, 1, function () { return clampNum(L.shadowPx, 10, 0, 24); }, function (v) { L.shadowPx = v; }, ' px'));
    body.appendChild(fColor('Shadow colour', function () { return C.shadow; }, function (v) { C.shadow = v; }));
    body.appendChild(h('p', { class: 'note', text: 'One distance and one colour for the main, work and network screens.' }));
    section(body, 'Back button');
    body.appendChild(fSeg('Style', [['corner', 'Corner arrow'], ['pill', 'Shop pill'], ['arrow', 'Top-left arrow']], (L.backStyle === 'pill' || L.backStyle === 'arrow') ? L.backStyle : 'corner', function (v) {
      L.backStyle = v; chg(); renderInspector();
    }));
    body.appendChild(fText('Back button label', L.backLabel, function (v) { L.backLabel = v; chg(); }, { ph: 'Back' }));
    body.appendChild(h('p', { class: 'note', text: 'Applies the same back button across Work, Network, Shop, and custom pages.' }));
    tabPageColors(body);
  }

  /* Motion between the three screens. */
  function tabScreens(body) {
    var curMotion = normTransitionStyle(S.layout && S.layout.transitionStyle);
    var curPhoneAnim = normPhoneProjectAnim(S.layout && S.layout.phoneProjectAnim);
    section(body, 'Transition style');
    body.appendChild(fSeg('Motion style', MOTION_STYLES, curMotion, function (v) {
      var next = normTransitionStyle(v);
      S.layout.transitionStyle = next;
      if (next === 'apple') {
        if (!S.layout.slideEase || S.layout.slideEase === 'cubic-bezier(.75,0,.2,1)') {
          S.layout.slideEase = 'cubic-bezier(0.32,0.72,0,1)';
        }
        if (!S.layout.slideDur || S.layout.slideDur === 800) {
          S.layout.slideDur = 520;
        }
      } else {
        if (!S.layout.slideEase || S.layout.slideEase === 'cubic-bezier(0.32,0.72,0,1)') {
          S.layout.slideEase = 'cubic-bezier(.75,0,.2,1)';
        }
        if (!S.layout.slideDur || S.layout.slideDur === 520) {
          S.layout.slideDur = 800;
        }
      }
      if (S.landing && S.landing.effects) S.landing.effects.slideMs = S.layout.slideDur;
      chg();
      renderInspector();
    }));
    body.appendChild(h('p', { class: 'note', text: 'Apple uses smooth continuous deceleration curves across the site and native card cross-dissolve on Work projects. Switch to Normal at any time to restore the classic feel.' }));
    section(body, 'Phone');
    body.appendChild(fSelect('Phone project animation', PHONE_PROJECT_ANIMS, curPhoneAnim, function (v) {
      S.layout.phoneProjectAnim = normPhoneProjectAnim(v);
      chg();
      renderInspector();
    }));
    body.appendChild(h('p', { class: 'note', text: 'Sets how Work projects open and close on phones (<= 760px), while desktop always keeps the full hero morph.' }));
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
    body.appendChild(fRange('Duration', 100, 1500, 25, function () { return S.layout.slideDur; }, function (v) {
      S.layout.slideDur = v;
      if (S.landing && S.landing.effects) S.landing.effects.slideMs = v;
    }, ' ms'));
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
      if (S.landing) {
        S.landing.colors = { bg: '', card: '', ink: '', shadow: '' };
        (S.landing.cards || []).forEach(function (c) {
          if (!c) return;
          c.bg = ''; c.fg = ''; c.border = '';
        });
      }
      chg(); renderInspector();
    }));
    body.appendChild(sb('Reset the work screen', function () {
      S.workPage = clone(DEFAULT.workPage);
      chg(); renderInspector();
    }));
  }


})();
