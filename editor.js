(function () {
  'use strict';

  /* ------------------------------------------------------------------
     TESTLABS - the page and its editor.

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

  var BUILTIN_FONT_FAMILY_NAMES = {
    tiny5: 'Tiny5',
    dmmono: 'DM Mono',
    editundo: 'Edit Undo',
    inter: 'Inter',
    grotesk: 'Space Grotesk',
    spacemono: 'Space Mono',
    playfair: 'Playfair Display',
    dmserif: 'DM Serif Display',
    bebas: 'Bebas Neue',
    silkscreen: 'Silkscreen'
  };
  var FONT_FAMILY_NAMES = Object.assign({}, BUILTIN_FONT_FAMILY_NAMES);

  var SYS = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Roboto, Arial, sans-serif';
  var BUILTIN_FONTS = {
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
    silkscreen: { name: 'Silkscreen (pixel)', css: '"Silkscreen", ui-monospace, Menlo, monospace', g: 'Silkscreen:wght@400;700' }
  };
  var BUILTIN_FONT_ORDER = ['sans', 'tiny5', 'dmmono', 'editundo', 'inter', 'grotesk', 'spacemono', 'playfair', 'dmserif', 'bebas', 'silkscreen'];
  var FONTS = Object.assign({}, BUILTIN_FONTS);
  var FONT_ORDER = BUILTIN_FONT_ORDER.slice();
  var fontBlobUrls = {};
  var fontScanBusy = false;
  var fontManagerStatus = { text: '', err: false };

  function cssEscapeFamily(str) {
    return String(str || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').trim();
  }
  function fontFormatFromPath(p) {
    var clean = String(p || '').split('?')[0].split('#')[0];
    var ext = (clean.split('.').pop() || '').toLowerCase();
    return { ttf: 'truetype', otf: 'opentype', woff: 'woff', woff2: 'woff2' }[ext] || '';
  }
  function isFontFileName(name) {
    return /\.(woff2?|ttf|otf)$/i.test(String(name || '').split('?')[0].split('#')[0]);
  }
  function encodeAssetUrl(p) {
    var s = String(p || '');
    if (!s) return '';
    if (fontBlobUrls[s]) return fontBlobUrls[s];
    if (/^(blob:|data:|https?:)/i.test(s)) return s;
    try {
      return encodeURI(decodeURI(s));
    } catch (e) {
      return encodeURI(s);
    }
  }
  function readFontBinaryName(arrayBuffer) {
    try {
      var view = new DataView(arrayBuffer);
      if (view.byteLength < 12) return null;
      var numTables = view.getUint16(4, false);
      var off = 0;
      for (var i = 0; i < numTables; i++) {
        var rec = 12 + i * 16;
        if (rec + 16 > view.byteLength) return null;
        var tag = String.fromCharCode(
          view.getUint8(rec), view.getUint8(rec + 1), view.getUint8(rec + 2), view.getUint8(rec + 3)
        );
        if (tag === 'name') {
          off = view.getUint32(rec + 8, false);
          break;
        }
      }
      if (!off || off + 6 > view.byteLength) return null;
      var count = view.getUint16(off + 2, false);
      var strOff = off + view.getUint16(off + 4, false);
      var out = {};
      for (var j = 0; j < count; j++) {
        var r = off + 6 + j * 12;
        if (r + 12 > view.byteLength) break;
        var pid = view.getUint16(r, false);
        var eid = view.getUint16(r + 2, false);
        var lid = view.getUint16(r + 4, false);
        var nid = view.getUint16(r + 6, false);
        var slen = view.getUint16(r + 8, false);
        var soff = view.getUint16(r + 10, false);
        if (nid !== 1 && nid !== 2 && nid !== 4 && nid !== 16 && nid !== 17) continue;
        var start = strOff + soff;
        if (start + slen > view.byteLength) continue;
        var s = '';
        if (pid === 3 && (eid === 1 || eid === 10) && (lid === 0x0409 || !out[nid])) {
          for (var k = 0; k + 1 < slen; k += 2) {
            s += String.fromCharCode(view.getUint16(start + k, false));
          }
          out[nid] = s.trim();
        } else if (pid === 1 && eid === 0 && !out[nid]) {
          for (var m = 0; m < slen; m++) {
            s += String.fromCharCode(view.getUint8(start + m));
          }
          out[nid] = s.trim();
        }
      }
      return Object.keys(out).length ? out : null;
    } catch (e) {
      return null;
    }
  }
  function cleanFontDisplayName(fileName, binaryInfo) {
    var raw = '';
    if (binaryInfo && typeof binaryInfo === 'object') {
      var fam = String(binaryInfo[16] || binaryInfo[1] || '').trim();
      var sub = String(binaryInfo[17] || binaryInfo[2] || '').trim();
      if (fam) {
        raw = fam + (sub && !/^(regular|normal|book)$/i.test(sub) ? (' ' + sub) : '');
      } else if (binaryInfo[4]) {
        raw = String(binaryInfo[4]).trim();
      }
    }
    if (!raw) {
      raw = String(fileName || '')
        .replace(/^.*[\\\/]/, '')
        .replace(/\.(woff2?|ttf|otf)$/i, '');
    }
    raw = raw.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
    var stripped = raw.replace(/\s+(regular|webfont|web|vf|variable)$/i, '').trim();
    return stripped || raw || 'Uploaded Font';
  }
  function getReservedCssFamilies(ignoreId) {
    var used = {};
    Object.keys(BUILTIN_FONT_FAMILY_NAMES).forEach(function (k) {
      used[String(BUILTIN_FONT_FAMILY_NAMES[k]).toLowerCase()] = 1;
    });
    used.system = 1;
    if (S && Array.isArray(S.customFonts)) {
      S.customFonts.forEach(function (cf) {
        if (!cf || cf.id === ignoreId) return;
        if (cf.family) used[String(cf.family).toLowerCase()] = 1;
      });
    }
    return used;
  }
  function makeUniqueCssFamily(desiredName, usedMap) {
    var base = String(desiredName || '').replace(/\s+/g, ' ').trim() || 'Uploaded Font';
    if (!usedMap[base.toLowerCase()]) return base;
    var candidate = base + ' Regular';
    if (!usedMap[candidate.toLowerCase()]) return candidate;
    var n = 2;
    while (usedMap[(base + ' ' + n).toLowerCase()]) n++;
    return base + ' ' + n;
  }
  function makeUniqueFontId(desiredName, usedIds) {
    var slug = String(desiredName || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'font';
    var id = 'cf-' + slug;
    var n = 2;
    while (usedIds[id] || BUILTIN_FONTS[id] || id === 'custom') {
      id = 'cf-' + slug + '-' + n;
      n++;
    }
    return id;
  }
  function sanitizeFontFileName(name) {
    var base = String(name || 'font.otf').replace(/^.*[\\\/]/, '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
    return base || ('font-' + Date.now().toString(36) + '.otf');
  }
  function normalizeCustomFontsList() {
    if (!S || typeof S !== 'object') return [];
    if (!Array.isArray(S.customFonts)) S.customFonts = [];
    var seenPaths = {};
    var usedIds = {};
    var usedFams = {};
    Object.keys(BUILTIN_FONT_FAMILY_NAMES).forEach(function (k) {
      usedFams[String(BUILTIN_FONT_FAMILY_NAMES[k]).toLowerCase()] = 1;
    });
    usedFams.system = 1;
    var cleaned = [];
    S.customFonts.forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      var p = String(raw.path || '').trim();
      if (!p) return;
      var pathKey = p.toLowerCase();
      if (seenPaths[pathKey]) return;
      seenPaths[pathKey] = 1;
      var name = String(raw.name || '').trim() || cleanFontDisplayName(p);
      var fam = String(raw.family || '').trim() || name;
      if (usedFams[fam.toLowerCase()]) fam = makeUniqueCssFamily(fam, usedFams);
      usedFams[fam.toLowerCase()] = 1;
      var id = String(raw.id || '').trim();
      if (!id || usedIds[id] || BUILTIN_FONTS[id] || id === 'custom') {
        id = makeUniqueFontId(name, usedIds);
      }
      usedIds[id] = 1;
      cleaned.push({
        id: id,
        name: name,
        family: fam,
        path: p,
        format: raw.format || fontFormatFromPath(p)
      });
    });
    if (S.fontFile && !seenPaths[String(S.fontFile).trim().toLowerCase()]) {
      var legacyPath = String(S.fontFile).trim();
      var legacyName = cleanFontDisplayName(S.fontFileName || legacyPath);
      var legacyFam = makeUniqueCssFamily(legacyName, usedFams);
      usedFams[legacyFam.toLowerCase()] = 1;
      var legacyId = makeUniqueFontId(legacyName, usedIds);
      usedIds[legacyId] = 1;
      cleaned.push({
        id: legacyId,
        name: legacyName,
        family: legacyFam,
        path: legacyPath,
        format: fontFormatFromPath(legacyPath)
      });
    }
    S.customFonts = cleaned;
    return cleaned;
  }
  function syncCustomFontsRegistry() {
    FONTS = Object.assign({}, BUILTIN_FONTS);
    FONT_ORDER = BUILTIN_FONT_ORDER.slice();
    FONT_FAMILY_NAMES = Object.assign({}, BUILTIN_FONT_FAMILY_NAMES);
    CURSOR_FONTS = Object.assign({}, BUILTIN_CURSOR_FONTS);
    if (!S || typeof S !== 'object') return;
    var list = normalizeCustomFontsList();
    list.forEach(function (cf) {
      var cssVal = '"' + cssEscapeFamily(cf.family) + '", ' + SYS;
      FONTS[cf.id] = {
        name: cf.name,
        css: cssVal,
        isCustom: true,
        path: cf.path,
        family: cf.family,
        format: cf.format
      };
      CURSOR_FONTS[cf.id] = {
        name: cf.name,
        css: cssVal,
        size: '12px',
        weight: '500',
        track: '.05em',
        isCustom: true
      };
      FONT_FAMILY_NAMES[cf.id] = cf.name;
      FONT_ORDER.push(cf.id);
    });
    if (S.fontFile) {
      var legacyMatch = list.filter(function (cf) { return cf.path === S.fontFile; })[0];
      if (legacyMatch) {
        var legCss = '"' + cssEscapeFamily(legacyMatch.family) + '", ' + SYS;
        FONTS.custom = { name: legacyMatch.name, css: legCss, isCustom: true, aliasOf: legacyMatch.id };
        CURSOR_FONTS.custom = { name: legacyMatch.name, css: legCss, size: '12px', weight: '500', track: '.05em', isCustom: true, aliasOf: legacyMatch.id };
        FONT_FAMILY_NAMES.custom = legacyMatch.family;
      }
    }
  }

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
      if (cfg.shop) {
        if (cfg.shop.font) add(cfg.shop.font, '400');
        if (cfg.shop.fontHead) add(cfg.shop.fontHead, '400');
        if (cfg.shop.fontBody) add(cfg.shop.fontBody, '400');
        if (cfg.shop.fontDesc) add(cfg.shop.fontDesc, '400');
      }
      if (Array.isArray(cfg.customPages)) {
        cfg.customPages.forEach(function (pg) {
          if (pg && pg.font) add(pg.font, '400');
        });
      }
      if (Array.isArray(cfg.customFonts)) {
        cfg.customFonts.forEach(function (cf) {
          if (cf && cf.family) add(cf.family, '400');
        });
      }
      if (cfg.fontFile && !Array.isArray(cfg.customFonts)) add(cleanFontDisplayName(cfg.fontFileName || cfg.fontFile), '400');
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
      main1: {
        desk: ratio(LD.scaleMain1, 50, 200, 100),
        tablet: ratio(LD.scaleMain1Tablet, 50, 200, 100),
        phone: ratio(LD.scaleMain1Phone, 50, 200, 100)
      },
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

  var GRAIN_SIZES = [
    ['fine', 'Fine', 150],
    ['paper', 'Paper', 240],
    ['coarse', 'Coarse', 360]
  ];

  function resolveGrainConfig(layout, bgHex) {
    layout = layout || {};
    var enabled = layout.grainEnabled !== false;
    var strength = clampNum(layout.grainStrength, 28, 0, 100);
    var sizeKey = String(layout.grainSize || 'paper').toLowerCase();
    var sizeEntry = GRAIN_SIZES.filter(function (g) { return g[0] === sizeKey; })[0] || GRAIN_SIZES[1];
    var opacity = enabled ? Math.round(((strength / 100) * 0.45) * 1000) / 1000 : 0;
    var rawHex = String(bgHex || '').trim();
    if (/^#[0-9a-f]{3}$/i.test(rawHex)) {
      rawHex = '#' + rawHex[1] + rawHex[1] + rawHex[2] + rawHex[2] + rawHex[3] + rawHex[3];
    }
    var cleanHex = /^#[0-9a-f]{6}$/i.test(rawHex) ? rawHex : '#0e0e0e';
    var r = parseInt(cleanHex.slice(1, 3), 16);
    var g = parseInt(cleanHex.slice(3, 5), 16);
    var b = parseInt(cleanHex.slice(5, 7), 16);
    var lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return {
      enabled: enabled && strength > 0,
      strength: strength,
      size: sizeEntry[0],
      tilePx: sizeEntry[2],
      opacity: opacity,
      tone: lum > 0.6 ? 'light' : 'dark'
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
        GRAIN_SIZES: GRAIN_SIZES,
        resolveGrainConfig: resolveGrainConfig,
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
    customFonts: [],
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
    layout: { width: 'medium', shadowPx: 10, theme: 'auto', bannerSize: 100, workSize: 100, logoSize: 96, headFont: 'editundo', bodyFont: 'editundo', scalePhone: 100, scaleTablet: 100, scaleDesk: 125, transitionStyle: 'apple', phoneProjectAnim: 'scale', slideEase: 'cubic-bezier(0.32,0.72,0,1)', slideDur: 520, slideMode: 'slide', matchBg: true, backStyle: 'corner', backLabel: 'Back', grainEnabled: true, grainStrength: 28, grainSize: 'paper', netCardHeight: 96 },
    scroll: { preset: 'crisp', mode: 'lenis', lerp: 0.115, wheelMultiplier: 0.95, buttonDuration: 0.6, snapHome: false, transition: 'stack-cards', transitionDuration: 900, transitionColor: '#0066ff', transitionCols: 20 },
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
      intro: {
        enabled: true,
        headline: 'Built in the dark.',
        cueLabel: 'Scroll to explore'
      },
      showcase: {
        randomizeLabel: 'RANDOMIZE',
        backLabel: 'BACK',
        aboutPrefix: 'LIKE IT? SEE THE ',
        aboutLinkLabel: 'ABOUT'
      },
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
      modalScaleDesk: 100,
      modalScaleTablet: 100,
      modalScalePhone: 100,
      dim: 35,
      blur: 0,
      hop: { amount: 10, staggerMs: 40, durationMs: 500, steps: 3 },
      buttons: [],
      cta: { label: '', url: '' },
      maxTiltDeg: 4,
      tiltRandomness: 100,
      defaultHoverPreset: 'straighten-3',
      showActiveFiles: true,
      includeShopInRandom: false,
      showFeaturedFiles: false,
      featuredFilesPos: 'below'
    },
    /* Page 2 (The Shop): shares the Work-tab layout & Edit Undo typography. */
    shop: {
      kicker: '',
      title: 'The Shop',
      intro: '',
      backLabel: 'Back',
      font: '',
      fontDesc: '',
      scale: 140,
      scaleTablet: 100,
      scalePhone: 100,
      modalScaleDesk: 100,
      modalScaleTab: 100,
      modalScalePhone: 100,
      gridCols: 3,
      slotsUrl: '',
      transitionDir: 'up',
      bg: '#0e0e0e',
      fg: '#d9d9d9',
      cardBg: '#181818',
      muted: '#9a9a9a',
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
          downloadUrl: '',
          ctaLabel: '',
          openTarget: 'panel',
          pricingMode: 'paid',
          ribbonLabel: '',
          ribbonBg: '#d9d9d9',
          ribbonFg: '#0e0e0e',
          slots: [],
          bg: '#181818',
          fg: '#d9d9d9',
          border: '#d9d9d9'
        }
      ]
    },
    customPages: [],
    floatingItems: [],
    networkIndex: {
      enabled: true,
      heading: 'File Index',
      source: 'work',
      rows: []
    },
    editorAccess: clone(ET.DEFAULT_ACCESS)
  };

  var GRAYS = ['#ffffff', '#f2f2f2', '#d9d9d9', '#bfbfbf', '#8f8f8f', '#707070', '#4a4a4a', '#2b2b2b', '#181818', '#0e0e0e', '#000000'];
  var BTN_SWATCHES = ['#181818', '#0e0e0e', '#d9d9d9', '#df3649', '#ffffff', '#000000'];
  var PRESETS = [
    ['Instagram', 'https://instagram.com/'], ['YouTube', 'https://youtube.com/@'], ['TikTok', 'https://tiktok.com/@'],
    ['X', 'https://x.com/'], ['LinkedIn', 'https://linkedin.com/in/'], ['Behance', 'https://behance.net/'],
    ['WhatsApp', 'https://wa.me/'], ['Email', 'mailto:you@example.com']
  ];
  var BUILTIN_CURSOR_FONTS = {
    sans: { name: 'Clean Sans (sharp)', css: SYS, size: '12px', weight: '700', track: '.06em' },
    dmmono: { name: 'DM Mono (crisp)', css: '"DM Mono", ui-monospace, Menlo, Consolas, monospace', size: '12px', weight: '500', track: '.05em' },
    silkscreen: { name: 'Silkscreen (pixel)', css: '"Silkscreen", ui-monospace, Menlo, monospace', size: '12px', weight: '700', track: '.04em' },
    editundo: { name: 'Edit Undo', css: '"Edit Undo", ui-monospace, Menlo, monospace', size: '15px', weight: '400', track: '.02em' }
  };
  var CURSOR_FONTS = Object.assign({}, BUILTIN_CURSOR_FONTS);
  var ICONS = {
    up: '<path d="M5 15l7-7 7 7"/>',
    down: '<path d="M5 9l7 7 7-7"/>',
    copy: '<rect x="9" y="9" width="11" height="11"/><path d="M5 15V5h10"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6 0-10-7-10-7a21.8 21.8 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6 0 10 7 10 7a21.8 21.8 0 0 1-3.16 4.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M2 2l20 20"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="11" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16" cy="11" r="1"/>',
    arrow: '<path d="M7 17L17 7M9 7h8v8"/>',
    dock: '<rect x="3" y="4" width="18" height="16"/><path d="M15 4v16"/>',
    float: '<rect x="3" y="4" width="18" height="16"/><rect x="11" y="9" width="7" height="8" fill="currentColor" opacity="0.22"/><rect x="11" y="9" width="7" height="8"/>'
  };

  var app = document.getElementById('app');
  var ui = document.getElementById('ui');
  var root = document.documentElement;
  var S, saved, pending = {}, editing = false, previewing = false, panelEl = null, themeSet = false, sel = null;
  var tbar = null, saveBtn = null, pageBtn = null, undoBtn = null, redoBtn = null, insp = null, inspHead = null, inspTabs = null, inspBody = null, backBtn = null, ro = null;
  var busy = false, memCfg = null, toastEl = null, toastT = 0, tapCount = 0, tapT = 0, rq = 0, pickInput = null, vswitchEl = null, screenswEl = null, openIdx = -1;
  var hist = [], redoStack = [], histT = 0, tabMemo = {}, slideIdx = 0;
  var recordingMode = '', phoneTriggerEl = null, phoneHoldT = 0, brandTapCount = 0, brandTapT = 0;
  var editorLayout = 'docked', layoutModeBtn = null, inspModeBtn = null, floatDragCleanup = null, floatResizeCleanup = null;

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

  /* ---------- Home 3-screen state, Active Files, Featured Files, tilt & hover helpers ---------- */
  var activeFilesIds = null;
  var homeScreenState = 1;
  var homeScreen3Open = false;
  var homeTransitionLocked = false;
  var homeLockTimer = null;
  var homeWheelBound = false;
  var homeScrollBound = false;
  var homeWheelAccum = 0;
  var homeWheelResetTimer = null;
  var homeScrollAnimRaf = null;
  var homeTouchStartY = null;
  var homeTouchStartX = null;
  var homePullRaw = 0;
  var homePullResetTimer = null;
  var homePullTouchActive = false;
  var homePullTouchLastY = null;
  var homePullTouchStartX = null;
  var homeStackRo = null;
  var homeStackRaf = 0;
  var homeS1RevealFallbackBound = false;
  var afWidthObserver = null;
  var customPageCreatePreset = 'blank';

  var VALID_CARD_HOVER_PRESETS = {
    'straighten-3': 1,
    'zoom-in': 1,
    lift: 1,
    'tilt-3d': 1,
    'press-reset': 1,
    none: 1
  };
  function workMaxTiltDeg() {
    var WP = S && S.workPage;
    if (WP && typeof WP.maxTiltDeg === 'number' && isFinite(WP.maxTiltDeg)) {
      return Math.max(0, Math.min(8, WP.maxTiltDeg));
    }
    return 4;
  }
  function workTiltRandomness() {
    var WP = S && S.workPage;
    if (WP && typeof WP.tiltRandomness === 'number' && isFinite(WP.tiltRandomness)) {
      return Math.max(0, Math.min(100, Math.round(WP.tiltRandomness)));
    }
    return 100;
  }
  function workDefaultHoverPreset() {
    var WP = S && S.workPage;
    var p = WP && WP.defaultHoverPreset;
    return VALID_CARD_HOVER_PRESETS[p] ? p : 'straighten-3';
  }
  function projectHoverPreset(it) {
    var p = it && it.hoverPreset;
    if (p && VALID_CARD_HOVER_PRESETS[p]) return p;
    return workDefaultHoverPreset();
  }
  function hashSeed(str) {
    var s = String(str || 'tl');
    var hVal = 2166136261;
    for (var k = 0; k < s.length; k++) {
      hVal ^= s.charCodeAt(k);
      hVal = Math.imul(hVal, 16777619);
    }
    var u = (hVal >>> 0) / 4294967295;
    return (u * 2) - 1;
  }
  function projectTiltDeg(it, maxDeg) {
    var lim = (typeof maxDeg === 'number' && isFinite(maxDeg)) ? Math.max(0, Math.min(8, maxDeg)) : workMaxTiltDeg();
    if (lim <= 0) return 0;
    var signed = hashSeed((it && (it.id || it.title)) || 'proj');
    var dir = signed < 0 ? -1 : 1;
    var r = Math.abs(signed);
    var randomness = workTiltRandomness() / 100;
    var angle = dir * lim * (1 - randomness * r);
    return Math.round(angle * 10) / 10;
  }
  function hexToRgb(hex) {
    if (!hv(hex)) return null;
    return {
      r: parseInt(hex.slice(1, 3), 16),
      g: parseInt(hex.slice(3, 5), 16),
      b: parseInt(hex.slice(5, 7), 16)
    };
  }
  function relativeLuminance(hex) {
    var rgb = hexToRgb(hex);
    if (!rgb) return 0;
    function lin(v) {
      var c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
  }
  function contrastRatio(hexA, hexB) {
    var l1 = relativeLuminance(hexA);
    var l2 = relativeLuminance(hexB);
    var hi = Math.max(l1, l2);
    var lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }
  function bestInkForBg(bgHex) {
    if (!hv(bgHex)) return '';
    return contrastRatio(bgHex, '#111111') >= contrastRatio(bgHex, '#f5f5f5') ? '#111111' : '#f5f5f5';
  }
  function applyPaperTintStyles(card, pc, mediaEl, titleEl, metaEl) {
    if (!card || !pc) return;
    if (hv(pc.cardBg)) {
      var bgHex = pc.cardBg;
      var autoInk = bestInkForBg(bgHex);
      var explicitFg = hv(pc.cardFg) ? pc.cardFg : '';
      var chosenFg = (explicitFg && contrastRatio(bgHex, explicitFg) >= 4.5) ? explicitFg : autoInk;
      var bgLum = relativeLuminance(bgHex);
      var borderHex = hv(pc.cardBorder) ? pc.cardBorder : (bgLum >= 0.15 ? bgHex : '#d9d9d9');
      card.classList.add('has-paper-tint');
      card.style.setProperty('--paper-bg', bgHex);
      card.style.setProperty('--paper-fg', chosenFg);
      card.style.setProperty('--paper-border', borderHex);
      card.style.background = bgHex;
      card.style.color = chosenFg;
      card.style.borderColor = borderHex;
      if (mediaEl) mediaEl.style.borderBottomColor = borderHex;
      if (titleEl) {
        var tCol = hv(pc.cardTitleFg) ? pc.cardTitleFg : (hv(pc.title) ? pc.title : (hv(pc.titleFg) ? pc.titleFg : chosenFg));
        if (contrastRatio(bgHex, tCol) < 4.5) tCol = chosenFg;
        titleEl.style.color = tCol;
      }
      if (metaEl) {
        var mCol = hv(pc.cardMetaFg) ? pc.cardMetaFg : (hv(pc.meta) ? pc.meta : (hv(pc.metaFg) ? pc.metaFg : chosenFg));
        if (contrastRatio(bgHex, mCol) < 4.5) mCol = chosenFg;
        metaEl.style.color = mCol;
      }
    } else {
      card.classList.remove('has-paper-tint');
      if (hv(pc.cardFg)) card.style.color = pc.cardFg;
      var cb = pc.cardBorder || pc.line || pc.border;
      if (hv(cb)) {
        card.style.borderColor = cb;
        if (mediaEl) mediaEl.style.borderBottomColor = cb;
      }
      if (titleEl) {
        var rawT = pc.cardTitleFg || pc.title || pc.titleFg || pc.cardFg;
        if (hv(rawT)) titleEl.style.color = rawT;
      }
      if (metaEl) {
        var rawM = pc.cardMetaFg || pc.meta || pc.metaFg;
        if (hv(rawM)) metaEl.style.color = rawM;
      }
    }
  }
  function attachCardHoverInteractions(card, preset) {
    if (!card || preset !== 'tilt-3d') return;
    card.addEventListener('pointermove', function (e) {
      var prefersReduced = false;
      try { prefersReduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (err) {}
      if (prefersReduced || !canUseHoverPhysics(e)) return;
      setPointerMode('mouse');
      var r = card.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var nx = ((e.clientX - r.left) / r.width) - 0.5;
      var ny = ((e.clientY - r.top) / r.height) - 0.5;
      card.style.setProperty('--tilt-rx', (Math.max(-8, Math.min(8, -ny * 14))).toFixed(2) + 'deg');
      card.style.setProperty('--tilt-ry', (Math.max(-8, Math.min(8, nx * 14))).toFixed(2) + 'deg');
    });
    card.addEventListener('pointerleave', function () {
      card.style.setProperty('--tilt-rx', '0deg');
      card.style.setProperty('--tilt-ry', '0deg');
    });
  }
  function projectHasValidMedia(p) {
    if (!p || typeof p !== 'object') return false;
    if (String(p.image || '').trim()) return true;
    if (String(p.video || '').trim() && !badVideoLink(p.video)) return true;
    if (Array.isArray(p.media)) {
      for (var k = 0; k < p.media.length; k++) {
        var m = p.media[k];
        if (m && (String(m.src || '').trim() || String(m.embed || '').trim() || String(m.url || '').trim())) {
          return true;
        }
      }
    }
    return false;
  }
  function isProjectPublic(p) {
    return !!(p && !p.draft && !p.hidden);
  }
  function projectAspectTier(p) {
    var w = Number(p && p.w) || 0;
    var hgt = Number(p && p.h) || 0;
    if (w > 0 && hgt > 0) {
      var ratio = w / hgt;
      if (ratio >= 0.85) return 0;
      if (ratio >= 0.65) return 1;
      return 2;
    }
    return 1;
  }
  function fisherYatesSample(arr, count) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy.slice(0, Math.max(0, count));
  }
  function getRandomPoolEntries() {
    var out = [];
    var all = ensureProjects().items;
    for (var k = 0; k < all.length; k++) {
      var p = all[k];
      if (isProjectPublic(p) && projectHasValidMedia(p)) {
        out.push({ source: 'project', item: p, index: k, key: 'p:' + (p.id || ('idx-' + k)) });
      }
    }
    var WP = S && S.workPage;
    if (WP && WP.includeShopInRandom === true && S.shop && Array.isArray(S.shop.items)) {
      S.shop.items.forEach(function (sp, sk) {
        if (sp && !sp.hidden && !sp.draft && projectHasValidMedia(sp)) {
          out.push({ source: 'shop', item: sp, index: sk, key: 's:' + (sp.id || ('sidx-' + sk)) });
        }
      });
    }
    return out;
  }
  function pickWeightedRandomKeys(eligible, count, avoidSet) {
    var t0 = [];
    var t1 = [];
    var t2 = [];
    eligible.forEach(function (e) {
      var tier = projectAspectTier(e.item);
      if (tier === 0) t0.push(e);
      else if (tier === 1) t1.push(e);
      else t2.push(e);
    });
    var ordered = fisherYatesSample(t0, t0.length)
      .concat(fisherYatesSample(t1, t1.length))
      .concat(fisherYatesSample(t2, t2.length));
    if (avoidSet && eligible.length > count) {
      var fresh = ordered.filter(function (e) { return !avoidSet[e.key]; });
      var reused = ordered.filter(function (e) { return !!avoidSet[e.key]; });
      ordered = fresh.concat(reused);
    }
    return ordered.slice(0, Math.max(0, count)).map(function (e) { return e.key; });
  }
  function getActiveFileEntries(forceReshuffle) {
    var eligible = getRandomPoolEntries();
    if (!eligible.length) return [];
    if (forceReshuffle || !Array.isArray(activeFilesIds)) {
      var avoid = null;
      if (forceReshuffle && Array.isArray(activeFilesIds) && activeFilesIds.length) {
        avoid = {};
        activeFilesIds.forEach(function (k) { avoid[k] = true; });
      }
      activeFilesIds = pickWeightedRandomKeys(eligible, 3, avoid);
    }
    var byKey = {};
    eligible.forEach(function (e) { byKey[e.key] = e; });
    var picked = [];
    var seen = {};
    activeFilesIds.forEach(function (key) {
      if (byKey[key] && !seen[key] && picked.length < 3) {
        picked.push(byKey[key]);
        seen[key] = true;
      }
    });
    if (picked.length < Math.min(3, eligible.length)) {
      var remaining = eligible.filter(function (e) { return !seen[e.key]; });
      pickWeightedRandomKeys(remaining, 3 - picked.length, null).forEach(function (key) {
        if (byKey[key] && !seen[key]) {
          picked.push(byKey[key]);
          activeFilesIds.push(key);
          seen[key] = true;
        }
      });
    }
    return picked;
  }
  function getHomeDoorsGridEl() {
    return document.querySelector('#view-choose .ld-grid') || document.querySelector('#view-choose .ld-row-core');
  }
  function measureUnscaledWidth(el) {
    if (!el) return 0;
    var z = 1;
    try { z = parseFloat(getComputedStyle(el).zoom) || 1; } catch (e) { z = 1; }
    if (el.offsetWidth > 80) {
      return Math.round(el.offsetWidth * z);
    }
    var r = el.getBoundingClientRect();
    return r && r.width > 80 ? Math.round(r.width) : 0;
  }
  function syncAfWidthToShop() {
    var view = document.getElementById('view-choose');
    var land = document.querySelector('#view-choose .land');
    if (!land) return;
    /* Bind width strictly to the parent doors grid (shared outer width of 01 WORK + 02 NETWORK),
       never to the THE SHOP button so adding extra doors never shrinks the 3 random cards. */
    var doorsGrid = getHomeDoorsGridEl();
    if (!doorsGrid) return;
    var w = measureUnscaledWidth(doorsGrid);
    if (w > 80) {
      var valW = w + 'px';
      if (land.style.getPropertyValue('--af-match-w') !== valW) {
        land.style.setProperty('--af-match-w', valW);
      }
      if (view && view.style.getPropertyValue('--af-match-w') !== valW) {
        view.style.setProperty('--af-match-w', valW);
      }
    }
  }
  function bindAfWidthObserver() {
    if (afWidthObserver) {
      try { afWidthObserver.disconnect(); } catch (e) {}
      afWidthObserver = null;
    }
    var doorsGrid = getHomeDoorsGridEl();
    if (!doorsGrid) return;
    syncAfWidthToShop();
    if (window.ResizeObserver) {
      afWidthObserver = new ResizeObserver(function () { syncAfWidthToShop(); });
      afWidthObserver.observe(doorsGrid);
    }
  }
  function homeHasHero() {
    var LD = S && S.landing || DEFAULT.landing;
    var intro = introCfgOf(LD);
    return !!(intro.enabled && (intro.headline.trim().length > 0 || editing));
  }
  function homeHasShowcase() {
    var WP = S && S.workPage || DEFAULT.workPage;
    if (WP.showActiveFiles === false && !editing) return false;
    return getRandomPoolEntries().length > 0 || editing;
  }
  function clampHomeScreen(n) {
    var minS = homeHasHero() ? 1 : 2;
    var maxS = homeHasShowcase() ? 3 : 2;
    var v = parseInt(n, 10);
    if (!isFinite(v)) v = minS;
    return Math.max(minS, Math.min(maxS, v));
  }
  function homePrefersReduced() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (err) {
      return false;
    }
  }
  var SCROLL_PRESET_LIST = [
    { key: 'crisp', label: 'CRISP', mode: 'lenis', lerp: 0.16, wheelMultiplier: 1.0, buttonDuration: 0.55 },
    { key: 'native', label: 'NATIVE', mode: 'native', lerp: 1.0, wheelMultiplier: 1.0, buttonDuration: 0.45 },
    { key: 'quick-glide', label: 'QUICK GLIDE', mode: 'lenis', lerp: 0.14, wheelMultiplier: 1.35, buttonDuration: 0.50 },
    { key: 'stepped', label: 'STEPPED', mode: 'lenis', lerp: 0.20, wheelMultiplier: 0.50, buttonDuration: 0.65 },
    { key: 'balanced', label: 'BALANCED', mode: 'lenis', lerp: 0.11, wheelMultiplier: 1.0, buttonDuration: 0.75 },
    { key: 'cinematic', label: 'CINEMATIC', mode: 'lenis', lerp: 0.065, wheelMultiplier: 0.85, buttonDuration: 1.10 }
  ];
  function detectScrollPresetKey(cfg) {
    if (!cfg) return 'crisp';
    if (cfg.mode === 'native') return 'native';
    for (var i = 0; i < SCROLL_PRESET_LIST.length; i++) {
      var p = SCROLL_PRESET_LIST[i];
      if (p.mode !== cfg.mode) continue;
      if (Math.abs(Number(cfg.lerp) - p.lerp) < 0.002 &&
          Math.abs(Number(cfg.wheelMultiplier) - p.wheelMultiplier) < 0.01 &&
          Math.abs(Number(cfg.buttonDuration) - p.buttonDuration) < 0.01) {
        return p.key;
      }
    }
    return 'custom';
  }
  var HERO_TRANSITION_LIST = [
    { key: 'pixel-morph', label: 'PIXEL MORPH' },
    { key: 'text-scatter', label: 'TEXT SCATTER' },
    { key: 'wireframe-build', label: 'WIREFRAME BUILD' },
    { key: 'block-dissolve', label: 'BLOCK DISSOLVE' },
    { key: 'blast-doors', label: 'BLAST DOORS' },
    { key: 'venetian-slices', label: 'VENETIAN SLICES' },
    { key: 'deck-slam', label: 'DECK SLAM' },
    { key: 'crt-snap', label: 'CRT SNAP' },
    { key: 'terminal-decode', label: 'TERMINAL DECODE' },
    { key: 'noi-blocks', label: 'NOI BLOCKS' },
    { key: 'stack-cards', label: 'STACK CARDS' },
    { key: 'vertical-stack', label: 'VERTICAL STACK' }
  ];
  function normHeroTransitionKey(k) {
    var s = String(k || '').trim();
    for (var i = 0; i < HERO_TRANSITION_LIST.length; i++) {
      if (HERO_TRANSITION_LIST[i].key === s) return s;
    }
    return 'stack-cards';
  }
  function normHeroColor(c) {
    var s = String(c || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(s)) {
      return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
    }
    return '#0066ff';
  }
  function normHeroCols(n) {
    return Math.round(clampNum(n, 20, 12, 30));
  }
  function ensureScrollConfig() {
    if (!S || typeof S !== 'object') return DEFAULT.scroll;
    if (!S.scroll || typeof S.scroll !== 'object') S.scroll = {};
    var raw = S.scroll;
    var mode = (raw.mode === 'native' || raw.preset === 'native') ? 'native' : 'lenis';
    raw.mode = mode;
    raw.lerp = mode === 'native' ? 1.0 : clampNum(raw.lerp, 0.16, 0.04, 0.35);
    raw.wheelMultiplier = mode === 'native' ? 1.0 : clampNum(raw.wheelMultiplier, 1.0, 0.30, 2.00);
    raw.buttonDuration = clampNum(raw.buttonDuration, 0.55, 0.25, 1.50);
    raw.snapHome = raw.snapHome === true;
    raw.transition = normHeroTransitionKey(raw.transition);
    raw.transitionDuration = Math.round(clampNum(raw.transitionDuration, 900, 350, 1800));
    raw.transitionColor = normHeroColor(raw.transitionColor);
    raw.transitionCols = normHeroCols(raw.transitionCols);
    raw.preset = detectScrollPresetKey(raw);
    return raw;
  }
  function applyScrollConfig() {
    var cfg = ensureScrollConfig();
    if (window.TestlabsScroll && typeof window.TestlabsScroll.apply === 'function') {
      window.TestlabsScroll.apply(cfg);
    }
    if (window.HeroTransitions && typeof window.HeroTransitions.configure === 'function') {
      window.HeroTransitions.configure({
        transition: cfg.transition,
        transitionDuration: cfg.transitionDuration,
        transitionColor: cfg.transitionColor,
        transitionCols: cfg.transitionCols
      });
    }
  }
  function getHomeScroller() {
    var view = document.getElementById('view-choose');
    if (editing && view) return view;
    return document.querySelector('#view-choose > .view-scroll');
  }
  function getHomeScreen3El() {
    return document.querySelector('#view-choose .ld-screen3');
  }
  function cancelHomeScrollAnim() {
    if (homeScrollAnimRaf) {
      cancelAnimationFrame(homeScrollAnimRaf);
      homeScrollAnimRaf = null;
    }
  }
  function scrollHomeToY(targetY, opts) {
    opts = opts || {};
    var scroller = getHomeScroller();
    if (!scroller) return;
    var cfg = ensureScrollConfig();
    var dur = typeof opts.duration === 'number' ? opts.duration : cfg.buttonDuration;
    var instant = !!(opts.immediate || homePrefersReduced());
    if (window.TestlabsScroll && typeof window.TestlabsScroll.scrollTo === 'function') {
      window.TestlabsScroll.scrollTo(scroller, targetY, {
        immediate: instant,
        duration: dur
      });
      return;
    }
    var maxY = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    var dest = Math.max(0, Math.min(maxY, Number(targetY) || 0));
    try {
      scroller.scrollTo({ top: dest, behavior: instant ? 'auto' : 'smooth' });
    } catch (e) {
      scroller.scrollTop = dest;
    }
  }
  var HOME_PULL_MAX = 72;
  var HOME_PULL_DAMP = 340;
  var HOME_PULL_UNLOCK = 680;

  function normAlign3(v, fallback) {
    return (v === 'left' || v === 'center' || v === 'right') ? v : (fallback || 'left');
  }
  function applyBlockLayoutStyles(el, obj, defaults) {
    if (!el || !obj) return;
    defaults = defaults || {};
    var mw = Number(obj.maxWidth);
    if (isFinite(mw) && mw > 0) {
      el.style.setProperty('--hb-w', Math.max(200, Math.min(1800, mw)) + 'px');
      el.setAttribute('data-custom-w', '1');
    } else if (defaults.maxWidth) {
      el.style.setProperty('--hb-w', defaults.maxWidth);
      el.removeAttribute('data-custom-w');
    } else {
      el.style.removeProperty('--hb-w');
      el.removeAttribute('data-custom-w');
    }
    var ox = Number(obj.offsetX);
    var oy = Number(obj.offsetY);
    el.style.setProperty('--hb-ox', (isFinite(ox) ? Math.max(-400, Math.min(400, ox)) : 0) + 'px');
    el.style.setProperty('--hb-oy', (isFinite(oy) ? Math.max(-300, Math.min(300, oy)) : 0) + 'px');
    var ta = normAlign3(obj.textAlign || obj.align, defaults.textAlign || 'left');
    el.style.setProperty('--hb-ta', ta);
    var bp = normAlign3(obj.boxPos || obj.align, defaults.boxPos || 'left');
    el.setAttribute('data-box-pos', bp);
    var lh = Number(obj.lineHeight);
    if (isFinite(lh) && lh > 0) {
      var lhClamped = Math.max(0.7, Math.min(2.4, Math.round(lh * 100) / 100));
      el.style.setProperty('--hb-lh', String(lhClamped));
      el.style.setProperty('--hb-lh-body', String(Math.max(1.05, Math.min(2.6, Math.round((lhClamped + 0.35) * 100) / 100))));
    } else {
      el.style.removeProperty('--hb-lh');
      el.style.removeProperty('--hb-lh-body');
    }
  }
  function normalizeHomeBlockInPlace(raw) {
    var src = (raw && typeof raw === 'object') ? raw : {};
    var type = src.type;
    if (type !== 'scroll-text-reveal' && type !== 'stylized-text' && type !== 'media') {
      type = 'scroll-text-reveal';
    }
    if (typeof src.id !== 'string' || !src.id.trim()) src.id = 'hb-' + uid();
    else src.id = src.id.trim();
    src.type = type;
    src.visible = src.visible !== false;
    src.text = typeof src.text === 'string' ? src.text : '';
    src.heading = typeof src.heading === 'string' ? src.heading : '';
    src.body = typeof src.body === 'string' ? src.body : '';
    src.accent = src.accent === true;
    var legacyAlign = normAlign3(src.align, 'left');
    src.align = legacyAlign;
    src.boxPos = normAlign3(src.boxPos, legacyAlign);
    src.textAlign = normAlign3(src.textAlign, legacyAlign);
    var mw = Number(src.maxWidth);
    src.maxWidth = (isFinite(mw) && mw > 0) ? Math.max(200, Math.min(1800, Math.round(mw))) : 0;
    var ox = Number(src.offsetX);
    src.offsetX = isFinite(ox) ? Math.max(-400, Math.min(400, Math.round(ox))) : 0;
    var oy = Number(src.offsetY);
    src.offsetY = isFinite(oy) ? Math.max(-300, Math.min(300, Math.round(oy))) : 0;
    var lhVal = Number(src.lineHeight);
    src.lineHeight = (isFinite(lhVal) && lhVal > 0) ? Math.max(0.7, Math.min(2.4, Math.round(lhVal * 100) / 100)) : 0;
    src.size = (src.size === 'sm' || src.size === 'md' || src.size === 'lg') ? src.size : 'lg';
    src.mediaKind = src.mediaKind === 'video' ? 'video' : 'image';
    src.src = typeof src.src === 'string' ? src.src.trim() : '';
    src.alt = typeof src.alt === 'string' ? src.alt : '';
    src.caption = typeof src.caption === 'string' ? src.caption : '';
    src.width = (src.width === 'narrow' || src.width === 'wide' || src.width === 'full') ? src.width : 'wide';
    src.controls = src.controls === true;
    return src;
  }
  function normalizeHomeBlock(raw) {
    return normalizeHomeBlockInPlace(raw && typeof raw === 'object' ? Object.assign({}, raw) : {});
  }
  function ensureHomeBlocks(LD) {
    var target = LD || (S && S.landing) || DEFAULT.landing;
    if (!target || typeof target !== 'object') return [];
    if (!Array.isArray(target.homeBlocks)) target.homeBlocks = [];
    for (var bi = target.homeBlocks.length - 1; bi >= 0; bi--) {
      if (!target.homeBlocks[bi] || typeof target.homeBlocks[bi] !== 'object') {
        target.homeBlocks.splice(bi, 1);
      } else {
        normalizeHomeBlockInPlace(target.homeBlocks[bi]);
      }
    }
    return target.homeBlocks;
  }
  function findHomeBlockIndex(LD, id) {
    if (!id) return -1;
    var arr = ensureHomeBlocks(LD);
    for (var k = 0; k < arr.length; k++) {
      if (arr[k] && arr[k].id === id) return k;
    }
    return -1;
  }
  function findHomeBlock(LD, id) {
    var idx = findHomeBlockIndex(LD, id);
    return idx >= 0 ? ensureHomeBlocks(LD)[idx] : null;
  }
  function isVideoUrl(src) {
    return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(String(src || '').trim());
  }
  function applyHomePullUI(rawVal, springing) {
    var wrap = document.querySelector('#home-screen-2 .ld-s2-pull-wrap');
    var meter = document.querySelector('#home-screen-2 .ld-pull-meter');
    var fill = meter ? meter.querySelector('.ld-pull-fill') : null;
    var label = meter ? meter.querySelector('.ld-pull-label') : null;
    var raw = Math.max(0, Number(rawVal) || 0);
    var damped = raw <= 0 ? 0 : (HOME_PULL_MAX * (1 - Math.exp(-raw / HOME_PULL_DAMP)));
    var pct = Math.max(0, Math.min(1, raw / HOME_PULL_UNLOCK));
    if (wrap) {
      wrap.classList.toggle('is-pulling', damped > 0.2);
      wrap.classList.toggle('is-springing', !!springing);
      wrap.style.transform = damped > 0.2 ? ('translate3d(0, -' + damped.toFixed(2) + 'px, 0)') : '';
    }
    if (meter) {
      var show = raw > 95;
      meter.classList.toggle('is-visible', show);
      if (fill) fill.style.transform = 'scaleX(' + pct.toFixed(4) + ')';
      if (label) {
        if (pct >= 0.96) label.textContent = 'RELEASE';
        else if (pct >= 0.65) label.textContent = 'ALMOST THERE';
        else label.textContent = 'KEEP SCROLLING';
      }
    }
  }
  function resetHomePull(immediate) {
    clearTimeout(homePullResetTimer);
    homePullResetTimer = null;
    homePullRaw = 0;
    homePullTouchActive = false;
    homePullTouchLastY = null;
    homePullTouchStartX = null;
    applyHomePullUI(0, !immediate);
    if (!immediate) {
      setTimeout(function () {
        var wrap = document.querySelector('#home-screen-2 .ld-s2-pull-wrap');
        if (wrap && homePullRaw === 0) wrap.classList.remove('is-springing');
      }, 380);
    }
  }
  function scheduleHomePullSpring() {
    clearTimeout(homePullResetTimer);
    homePullResetTimer = setTimeout(function () {
      if (homePullTouchActive || homeScreen3Open) return;
      if (homePullRaw > 0) resetHomePull(false);
    }, 260);
  }
  function isAtBottomOfScreen2() {
    var scroller = getHomeScroller();
    if (!scroller) return false;
    var stageMode = window.HeroTransitions && typeof window.HeroTransitions.isStageMode === 'function' && window.HeroTransitions.isStageMode();
    if (stageMode) return homeScreenState === 2;
    return (scroller.scrollTop + scroller.clientHeight) >= (scroller.scrollHeight - 4);
  }
  function hasShowcaseEnabled() {
    var WP = (S && S.workPage) || DEFAULT.workPage;
    return WP.showActiveFiles !== false || editing;
  }
  function appendExitWords(parent, text, wordClass) {
    var lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    var count = 0;
    lines.forEach(function (line, li) {
      var words = line.trim().split(/\s+/).filter(Boolean);
      words.forEach(function (w, wi) {
        parent.appendChild(h('span', { class: wordClass, text: w }));
        if (wi < words.length - 1) parent.appendChild(document.createTextNode(' '));
        count++;
      });
      if (li < lines.length - 1) parent.appendChild(document.createTextNode('\n'));
    });
    return count;
  }
  function computeHomeExitOpacity(s2RelTop, vh, botPinned, itemIdx, itemCount) {
    if (s2RelTop >= vh) return 1;
    var clearance = Math.min(48, Math.max(24, vh * 0.04));
    var band = Math.min(180, Math.max(105, vh * 0.17));
    var stagger = itemCount > 1 ? ((itemIdx / (itemCount - 1)) * Math.min(54, vh * 0.06)) : 0;
    var goneY = Math.min(vh - 14, Math.max(0, botPinned) + clearance + stagger);
    var startY = Math.min(vh, goneY + band);
    if (s2RelTop <= goneY) return 0;
    if (s2RelTop >= startY) return 1;
    var t = (s2RelTop - goneY) / Math.max(1, startY - goneY);
    return t * t * (3 - 2 * t);
  }
  function collectHomeExitUnits(s1, inner, vh, s1H) {
    var units = [];
    if (!s1 || !inner) return units;
    var scale = parseFloat(inner.__lastScale || '1') || 1;
    var s1Rect = s1.getBoundingClientRect();
    var innerRect = inner.getBoundingClientRect();
    var baseTop = innerRect.top - s1Rect.top;
    var pinOffset = Math.min(0, vh - s1H);
    function pinnedBot(el) {
      var r = el.getBoundingClientRect();
      return baseTop + ((r.bottom - innerRect.top) / scale) + pinOffset;
    }
    function pushGroup(nodeList, isCue) {
      var total = nodeList.length;
      for (var i = 0; i < total; i++) {
        var el = nodeList[i];
        units.push({
          el: el,
          bot: pinnedBot(el),
          idx: i,
          count: total,
          isCue: !!isCue,
          lastOp: ''
        });
      }
    }
    var blocks = s1.querySelectorAll('.hs1-blocks .hs1-block');
    for (var bi = 0; bi < blocks.length; bi++) {
      var blk = blocks[bi];
      var revealWords = blk.querySelectorAll('.hs1-reveal-word');
      if (revealWords.length) {
        pushGroup(revealWords, false);
        continue;
      }
      var styleHeadWords = blk.querySelectorAll('.hs1-style-heading .hs1-exit-word');
      var styleBodyWords = blk.querySelectorAll('.hs1-style-body .hs1-exit-word');
      if (styleHeadWords.length || styleBodyWords.length) {
        if (styleHeadWords.length) pushGroup(styleHeadWords, false);
        if (styleBodyWords.length) pushGroup(styleBodyWords, false);
        continue;
      }
      var mediaCap = blk.querySelector('.hs1-media-cap');
      var mediaEl = blk.querySelector('.hs1-media-el');
      if (mediaEl || mediaCap) {
        if (mediaEl) pushGroup([mediaEl], false);
        if (mediaCap) pushGroup([mediaCap], false);
        continue;
      }
      pushGroup([blk], false);
    }
    var cueEl = s1.querySelector('.ld-hero-cue') || s1.querySelector('.ld-hero-cue-wrap');
    if (cueEl) pushGroup([cueEl], true);
    var heroEl = s1.querySelector('.ld-hero');
    if (heroEl && pinnedBot(heroEl) > 40) {
      pushGroup([heroEl], false);
    }
    return units;
  }
  function computeRevealEndY(vh, rectH) {
    return Math.min(vh * 0.16, vh * 0.42 - rectH * 0.65);
  }
  function computeMain1HoldPx(s1, inner, vh, s1H) {
    if (!s1 || !inner) return 0;
    var reveals = s1.querySelectorAll('.hs1-reveal');
    if (!reveals.length) return 0;
    var scale = parseFloat(inner.__lastScale || '1') || 1;
    var s1Rect = s1.getBoundingClientRect();
    var innerRect = inner.getBoundingClientRect();
    var baseTop = innerRect.top - s1Rect.top;
    var pinOffset = Math.min(0, vh - s1H);
    var maxDeficit = 0;
    for (var ri = 0; ri < reveals.length; ri++) {
      var revEl = reveals[ri];
      var r = revEl.getBoundingClientRect();
      var rectH = (r.height || revEl.offsetHeight || 0) / scale;
      var pinnedTop = baseTop + ((r.top - innerRect.top) / scale) + pinOffset;
      var endY = computeRevealEndY(vh, rectH);
      var deficit = Math.ceil(pinnedTop - endY);
      if (deficit > maxDeficit) maxDeficit = deficit;
    }
    var readHold = Math.round(Math.min(220, Math.max(140, vh * 0.22)));
    return Math.max(0, maxDeficit) + readHold;
  }
  function updateHomeStackMetrics() {
    var view = document.getElementById('view-choose');
    var s1 = document.getElementById('home-screen-1');
    var s2 = document.getElementById('home-screen-2');
    var scroller = getHomeScroller();
    if (!view || !s1 || !scroller) return;
    var isStackCards = ensureScrollConfig().transition === 'stack-cards' && !editing;
    var vh = scroller.clientHeight || window.innerHeight || 800;
    var s1H = Math.ceil(s1.scrollHeight || s1.offsetHeight || vh);
    if (isStackCards) {
      var stickyTop = (s1H <= vh ? 0 : (vh - s1H)) + 'px';
      if (s1.__lastStickyTop !== stickyTop) {
        s1.__lastStickyTop = stickyTop;
        s1.style.setProperty('--hs1-sticky-top', stickyTop);
      }
    } else if (s1.__lastStickyTop) {
      s1.__lastStickyTop = '';
      s1.style.removeProperty('--hs1-sticky-top');
    }
    var inner = s1.__hs1Inner;
    if (!inner || !inner.isConnected) {
      inner = s1.querySelector('.hs1-inner');
      s1.__hs1Inner = inner;
    }
    var scRect = null;
    var reduced = homePrefersReduced();
    var holdPx = 0;
    if (s2) {
      if (isStackCards && !reduced && inner) {
        if (typeof s1.__hs1HoldPx !== 'number') {
          s1.__hs1HoldPx = computeMain1HoldPx(s1, inner, vh, s1H);
        }
        holdPx = s1.__hs1HoldPx;
        var holdVal = holdPx + 'px';
        if (s2.__lastHoldPx !== holdVal) {
          s2.__lastHoldPx = holdVal;
          s2.style.setProperty('--hs1-hold-px', holdVal);
        }
      } else if (s2.__lastHoldPx) {
        s2.__lastHoldPx = '';
        s2.style.removeProperty('--hs1-hold-px');
      }
    }
    var s2RelTop = vh + 1;
    var overlap = 0;
    var runwayUsed = 0;
    if (inner) {
      if (isStackCards && s2 && !reduced) {
        scRect = scroller.getBoundingClientRect();
        var s2Rect = s2.getBoundingClientRect();
        s2RelTop = s2Rect.top - scRect.top;
        runwayUsed = Math.max(0, (vh + holdPx) - s2RelTop);
        overlap = Math.max(0, Math.min(1, (vh - s2RelTop) / Math.max(1, vh)));
        var scaleVal = (1 - (0.03 * overlap)).toFixed(4);
        if (inner.__lastScale !== scaleVal) {
          inner.__lastScale = scaleVal;
          inner.style.setProperty('--hs1-scale', scaleVal);
        }
        /* Keep .hs1-inner at opacity 1 so individual blocks/words exit sequentially bottom-to-top */
        if (inner.__lastOpacity !== '1') {
          inner.__lastOpacity = '1';
          inner.style.setProperty('--hs1-opacity', '1');
        }
      } else {
        if (inner.__lastScale !== '1') {
          inner.__lastScale = '1';
          inner.style.setProperty('--hs1-scale', '1');
        }
        if (inner.__lastOpacity !== '1') {
          inner.__lastOpacity = '1';
          inner.style.setProperty('--hs1-opacity', '1');
        }
      }
    }
    /* Word-by-word scroll text reveal progress: finishes 100% BEFORE Main 2 exit begins */
    var reveals = s1.__hs1Reveals;
    if (!reveals) {
      reveals = Array.prototype.slice.call(s1.querySelectorAll('.hs1-reveal'));
      reveals.forEach(function (revEl) {
        revEl.__words = Array.prototype.slice.call(revEl.querySelectorAll('.hs1-reveal-word'));
        revEl.__lastProg = '';
      });
      s1.__hs1Reveals = reveals;
    }
    if (reveals.length) {
      if (!reduced && !editing && !scRect) {
        scRect = scroller.getBoundingClientRect();
      }
      var scRectTop = scRect ? scRect.top : 0;
      var curScale = (inner && parseFloat(inner.__lastScale || '1')) || 1;
      for (var ri = 0; ri < reveals.length; ri++) {
        var revEl = reveals[ri];
        var words = revEl.__words;
        if (!words || !words.length) continue;
        if (reduced || editing) {
          if (revEl.__lastProg !== '1.000') {
            revEl.__lastProg = '1.000';
            for (var rwi = 0; rwi < words.length; rwi++) {
              if (words[rwi].__lastRevP !== '1') {
                words[rwi].__lastRevP = '1';
                words[rwi].style.setProperty('--rev-p', '1');
              }
            }
          }
          continue;
        }
        var rect = revEl.getBoundingClientRect();
        var relTop = rect.top - scRectTop;
        var rectH = (rect.height || revEl.offsetHeight || 0) / curScale;
        var startY = vh * 0.85;
        var endY = computeRevealEndY(vh, rectH);
        var virtualRelTop = isStackCards ? (relTop - runwayUsed) : relTop;
        var prog = (isStackCards && overlap > 0)
          ? 1
          : Math.max(0, Math.min(1, (startY - virtualRelTop) / Math.max(1, startY - endY)));
        var progKey = prog.toFixed(3);
        if (revEl.__lastProg === progKey) continue;
        revEl.__lastProg = progKey;
        var total = words.length;
        for (var wi = 0; wi < total; wi++) {
          var wStart = (wi / total) * 0.78;
          var wEnd = wStart + 0.22;
          var wp = Math.max(0, Math.min(1, (prog - wStart) / Math.max(0.01, wEnd - wStart))).toFixed(3);
          if (words[wi].__lastRevP !== wp) {
            words[wi].__lastRevP = wp;
            words[wi].style.setProperty('--rev-p', wp);
          }
        }
      }
    }
    /* Bottom-to-top sequential exit so Screen 2 never slices visible intro text */
    var exitUnits = s1.__hs1ExitUnits;
    if (!exitUnits && inner) {
      exitUnits = collectHomeExitUnits(s1, inner, vh, s1H);
      s1.__hs1ExitUnits = exitUnits;
      s1.__exitResetDone = false;
    }
    if (exitUnits && exitUnits.length) {
      if (!isStackCards || reduced || editing || !s2 || overlap <= 0) {
        if (!s1.__exitResetDone) {
          s1.__exitResetDone = true;
          for (var ei = 0; ei < exitUnits.length; ei++) {
            var u0 = exitUnits[ei];
            if (u0.lastOp !== '1') {
              u0.lastOp = '1';
              u0.el.style.setProperty('--exit-op', '1');
              if (u0.isCue) u0.el.style.pointerEvents = '';
            }
          }
        }
      } else {
        s1.__exitResetDone = false;
        for (var exi = 0; exi < exitUnits.length; exi++) {
          var u = exitUnits[exi];
          var opNum = computeHomeExitOpacity(s2RelTop, vh, u.bot, u.idx, u.count);
          var opStr = opNum <= 0.004 ? '0' : (opNum >= 0.996 ? '1' : opNum.toFixed(3));
          if (u.lastOp !== opStr) {
            u.lastOp = opStr;
            u.el.style.setProperty('--exit-op', opStr);
            if (u.isCue) u.el.style.pointerEvents = opNum <= 0.02 ? 'none' : '';
          }
        }
      }
    }
  }
  function scheduleHomeStackUpdate() {
    if (homeStackRaf) return;
    homeStackRaf = requestAnimationFrame(function () {
      homeStackRaf = 0;
      updateHomeStackMetrics();
    });
  }
  function onHomeViewportResize() {
    var s1 = document.getElementById('home-screen-1');
    if (s1) { s1.__hs1ExitUnits = null; s1.__hs1HoldPx = null; }
    if (window.__testlabsCurrentView && window.__testlabsCurrentView() === 'choose') {
      syncAfWidthToShop();
      syncHomeScreenFromScroll();
    }
    scheduleHomeStackUpdate();
  }
  function bindHomeStackObservers() {
    if (homeStackRo) {
      try { homeStackRo.disconnect(); } catch (e) {}
      homeStackRo = null;
    }
    var s1 = document.getElementById('home-screen-1');
    var scroller = getHomeScroller();
    if (s1) {
      s1.__hs1Inner = null;
      s1.__hs1Reveals = null;
      s1.__hs1ExitUnits = null;
      s1.__hs1HoldPx = null;
      s1.__exitResetDone = false;
      s1.__lastStickyTop = '';
    }
    if (window.ResizeObserver && s1) {
      homeStackRo = new ResizeObserver(function () {
        s1.__hs1ExitUnits = null;
        s1.__hs1HoldPx = null;
        scheduleHomeStackUpdate();
      });
      homeStackRo.observe(s1);
      if (scroller) homeStackRo.observe(scroller);
    }
    if (!homeS1RevealFallbackBound) {
      homeS1RevealFallbackBound = true;
      window.addEventListener('resize', onHomeViewportResize, { passive: true });
    }
    scheduleHomeStackUpdate();
  }
  function syncHomeScreenFromScroll() {
    scheduleHomeStackUpdate();
    if (editing || homeScreen3Open) return;
    if (window.HeroTransitions && typeof window.HeroTransitions.isStageMode === 'function' && window.HeroTransitions.isStageMode()) return;
    var view = document.getElementById('view-choose');
    var land = document.querySelector('#view-choose .land.has-screens');
    var scroller = getHomeScroller();
    if (!land || !scroller) return;
    var s2 = land.querySelector('.ld-screen2');
    var nextScreen = 2;
    if (homeHasHero() && s2) {
      var threshold = Math.max(120, s2.offsetTop - Math.round((scroller.clientHeight || 600) * 0.45));
      nextScreen = scroller.scrollTop >= threshold ? 2 : 1;
    } else if (homeHasHero()) {
      nextScreen = scroller.scrollTop >= (scroller.clientHeight * 0.5) ? 2 : 1;
    }
    if (nextScreen !== homeScreenState) {
      homeScreenState = nextScreen;
      syncAfWidthToShop();
    }
    if (nextScreen === 1 && homePullRaw > 0) {
      resetHomePull(false);
    }
    var nextStr = String(nextScreen);
    if (land.getAttribute('data-screen') !== nextStr) land.setAttribute('data-screen', nextStr);
    if (view && view.getAttribute('data-screen') !== nextStr) view.setAttribute('data-screen', nextStr);
  }
  function resetHomeScreen3Lock() {
    clearTimeout(homeLockTimer);
    homeLockTimer = null;
    homeTransitionLocked = false;
    homeWheelAccum = 0;
    clearTimeout(homeWheelResetTimer);
    homeWheelResetTimer = null;
    resetHomePull(true);
    if (homeScreen3Open) {
      homeScreen3Open = false;
      var s3 = getHomeScreen3El();
      if (s3) s3.classList.remove('is-open');
      if (homeScreenState === 3) homeScreenState = 2;
      var view = document.getElementById('view-choose');
      var land = document.querySelector('#view-choose .land.has-screens');
      if (land) land.setAttribute('data-screen', String(clampHomeScreen(homeScreenState)));
      if (view) view.setAttribute('data-screen', String(clampHomeScreen(homeScreenState)));
    }
    var scroller = getHomeScroller();
    if (scroller && scroller.__lenis && scroller.__lenis.isStopped) {
      try { scroller.__lenis.start(); } catch (err) {}
    }
  }
  function bindHomeScrollSync() {
    var scroller = getHomeScroller();
    if (homeScrollBound === scroller) return;
    if (homeScrollBound && typeof homeScrollBound.removeEventListener === 'function') {
      homeScrollBound.removeEventListener('scroll', syncHomeScreenFromScroll);
    }
    homeScrollBound = scroller || null;
    if (scroller) {
      scroller.addEventListener('scroll', syncHomeScreenFromScroll, { passive: true });
    }
  }
  function setHomeScreen(next, opts) {
    opts = opts || {};
    var target = clampHomeScreen(next);
    var view = document.getElementById('view-choose');
    var land = document.querySelector('#view-choose .land.has-screens');
    var scroller = getHomeScroller();
    var s3 = getHomeScreen3El();
    var prev = homeScreenState;
    var prevS3 = homeScreen3Open;

    homeWheelAccum = 0;
    clearTimeout(homeWheelResetTimer);
    homeWheelResetTimer = null;

    var reduced = homePrefersReduced();

    if (target === 3) {
      if (prevS3 && !opts.force) return false;
      resetHomePull(true);
      homeScreen3Open = true;
      homeScreenState = 3;
      cancelHomeScrollAnim();
      if (scroller && scroller.__lenis) {
        try { scroller.__lenis.stop(); } catch (err) {}
      }
      if (land) {
        syncAfWidthToShop();
        land.setAttribute('data-screen', '3');
      }
      if (view) view.setAttribute('data-screen', '3');
      if (s3) {
        s3.classList.add('is-open');
        s3.scrollTop = 0;
      }
      if (!opts.noLock && !reduced) {
        homeTransitionLocked = true;
        clearTimeout(homeLockTimer);
        homeLockTimer = setTimeout(function () {
          homeTransitionLocked = false;
          homeWheelAccum = 0;
        }, 520);
      }
      return true;
    }

    if (prevS3) {
      homeScreen3Open = false;
      if (s3) s3.classList.remove('is-open');
      if (scroller && scroller.__lenis) {
        try { scroller.__lenis.start(); } catch (err) {}
      }
      if (!opts.noLock && !reduced) {
        homeTransitionLocked = true;
        clearTimeout(homeLockTimer);
        homeLockTimer = setTimeout(function () {
          homeTransitionLocked = false;
          homeWheelAccum = 0;
        }, 520);
      }
    }

    var s2 = land ? land.querySelector('.ld-screen2') : null;
    var destY = (target === 1 || !homeHasHero()) ? 0 : (s2 ? s2.offsetTop : (scroller ? scroller.clientHeight : 0));
    var cfg = ensureScrollConfig();
    var stageMode = window.HeroTransitions && typeof window.HeroTransitions.isStageMode === 'function' && window.HeroTransitions.isStageMode();

    /* Returning from Screen 3 overlay -> Screen 2 directly without firing hero transition */
    if (prevS3 && target === 2 && !opts.force) {
      if (land) {
        syncAfWidthToShop();
        land.setAttribute('data-screen', '2');
      }
      if (view) view.setAttribute('data-screen', '2');
      homeScreenState = 2;
      return true;
    }

    if (stageMode && !editing) {
      if (window.HeroTransitions && prev === target && !opts.force) return false;
      var fromScreen = prev === 3 ? 2 : (prev === 2 ? 2 : 1);
      homeScreenState = target;
      if (land) syncAfWidthToShop();
      if (opts.noLock || reduced || opts.immediate || fromScreen === target) {
        if (window.HeroTransitions && window.HeroTransitions.cancel) window.HeroTransitions.cancel();
        if (land) land.setAttribute('data-screen', String(target));
        if (view) view.setAttribute('data-screen', String(target));
        if (scroller) {
          if (scroller.__lenis) {
            try { scroller.__lenis.scrollTo(0, { immediate: true, force: true }); } catch (err) {}
          }
          scroller.scrollTop = 0;
        }
        return true;
      }
      window.HeroTransitions.play({
        transition: cfg.transition,
        duration: cfg.transitionDuration,
        color: cfg.transitionColor,
        cols: cfg.transitionCols,
        from: fromScreen,
        to: target,
        onComplete: function () {
          if (land) {
            syncAfWidthToShop();
            land.setAttribute('data-screen', String(target));
          }
          if (view) view.setAttribute('data-screen', String(target));
        }
      });
      return true;
    }

    if (land) {
      syncAfWidthToShop();
      land.setAttribute('data-screen', String(target));
    }
    if (view) view.setAttribute('data-screen', String(target));
    homeScreenState = target;

    if (!prevS3 || opts.force || target === 1) {
      scrollHomeToY(destY, {
        immediate: !!(opts.noLock || reduced || opts.immediate),
        duration: typeof opts.duration === 'number' ? opts.duration : cfg.buttonDuration
      });
    } else if (prev === target && !opts.force) {
      return false;
    }
    return true;
  }
  function homeModalBlocking() {
    var tag = (document.activeElement && document.activeElement.tagName) || '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return true;
    if (document.querySelector('.sheet-back')) return true;
    if (document.querySelector('.pv.on')) return true;
    if (document.querySelector('.shop-modal-back.open:not(.is-closing)')) return true;
    return false;
  }
  function normalizeWheelDeltaY(e) {
    var dy = e.deltaY || 0;
    if (e.deltaMode === 1) dy *= 16;
    else if (e.deltaMode === 2) dy *= (window.innerHeight || 800);
    return dy;
  }
  function attachHomeScreenListeners() {
    bindHomeScrollSync();
    if (homeWheelBound) return;
    homeWheelBound = true;
    window.__testlabsHomeScreen = function () { return homeScreenState; };
    window.__testlabsSetHomeScreen = function (n) { return setHomeScreen(n, { noLock: true, force: true }); };
    window.__testlabsTriggerHeroTransition = function (target) {
      if (editing) return false;
      var t = target === 1 ? 1 : 2;
      if (homeScreen3Open) return false;
      return setHomeScreen(t);
    };
    window.__testlabsResetHomePull = function () { resetHomePull(true); };
    window.__testlabsHandleHomeEsc = function () {
      if (editing) return false;
      if (homeModalBlocking()) return false;
      if (homeScreen3Open) {
        setHomeScreen(2);
        return true;
      }
      if (homePullRaw > 0) {
        resetHomePull(false);
        return true;
      }
      return false;
    };
    document.addEventListener('wheel', function (e) {
      if (editing) return;
      if (!window.__testlabsCurrentView || window.__testlabsCurrentView() !== 'choose') return;
      if (homeModalBlocking()) return;
      var dy = normalizeWheelDeltaY(e);
      if (Math.abs(dy) < Math.abs(e.deltaX || 0)) return;
      if (Math.abs(dy) < 2) return;

      /* Secret overscroll-resistance pull at bottom of Screen 2 -> unlocks Screen 3 */
      if (!homeScreen3Open) {
        if (!hasShowcaseEnabled() || !getHomeScreen3El()) return;
        if (homeTransitionLocked) {
          if (dy > 0 && isAtBottomOfScreen2()) e.preventDefault();
          return;
        }
        if (dy > 0 && isAtBottomOfScreen2()) {
          e.preventDefault();
          var clampedDy = Math.min(dy, 180);
          homePullRaw = Math.min(HOME_PULL_UNLOCK * 1.12, homePullRaw + clampedDy * 0.72);
          applyHomePullUI(homePullRaw, false);
          if (homePullRaw >= HOME_PULL_UNLOCK) {
            setHomeScreen(3);
            return;
          }
          scheduleHomePullSpring();
          return;
        }
        if (dy < 0 && homePullRaw > 0) {
          e.preventDefault();
          homePullRaw = Math.max(0, homePullRaw + dy * 1.15);
          applyHomePullUI(homePullRaw, false);
          if (homePullRaw <= 0) resetHomePull(true);
          else scheduleHomePullSpring();
        }
        return;
      }

      var s3 = getHomeScreen3El();
      if (!s3) return;
      e.preventDefault();
      if (homeTransitionLocked) {
        homeWheelAccum = 0;
        return;
      }

      if ((homeWheelAccum > 0 && dy < 0) || (homeWheelAccum < 0 && dy > 0)) {
        homeWheelAccum = 0;
      }
      homeWheelAccum += dy;
      clearTimeout(homeWheelResetTimer);
      homeWheelResetTimer = setTimeout(function () {
        homeWheelAccum = 0;
      }, 180);
      var scrollable = s3.scrollHeight > s3.clientHeight + 8;
      if (homeWheelAccum <= -90) {
        if (!scrollable || s3.scrollTop <= 2) {
          homeWheelAccum = 0;
          setHomeScreen(2);
        } else {
          s3.scrollTop += homeWheelAccum;
          homeWheelAccum = 0;
        }
      } else if (scrollable && homeWheelAccum > 0) {
        s3.scrollTop += dy;
        homeWheelAccum = 0;
      }
    }, { passive: false });

    document.addEventListener('touchstart', function (e) {
      if (editing) {
        homeTouchStartY = null;
        homePullTouchActive = false;
        return;
      }
      if (!window.__testlabsCurrentView || window.__testlabsCurrentView() !== 'choose') {
        homeTouchStartY = null;
        homePullTouchActive = false;
        return;
      }
      if (homeModalBlocking() || e.touches.length !== 1) {
        homeTouchStartY = null;
        homePullTouchActive = false;
        return;
      }
      homeTouchStartY = e.touches[0].clientY;
      homeTouchStartX = e.touches[0].clientX;
      if (!homeScreen3Open && hasShowcaseEnabled() && getHomeScreen3El() && isAtBottomOfScreen2()) {
        homePullTouchActive = true;
        homePullTouchLastY = e.touches[0].clientY;
        homePullTouchStartX = e.touches[0].clientX;
      } else {
        homePullTouchActive = false;
        homePullTouchLastY = null;
      }
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
      if (!homePullTouchActive || editing || homeScreen3Open) return;
      if (!e.touches || e.touches.length !== 1) return;
      if (!window.__testlabsCurrentView || window.__testlabsCurrentView() !== 'choose') return;
      if (homeModalBlocking() || homeTransitionLocked) return;
      var curY = e.touches[0].clientY;
      var curX = e.touches[0].clientX;
      var stepDy = (homePullTouchLastY !== null ? homePullTouchLastY : curY) - curY;
      var totalDx = Math.abs(curX - (homePullTouchStartX !== null ? homePullTouchStartX : curX));
      homePullTouchLastY = curY;
      if (stepDy > 0 && isAtBottomOfScreen2()) {
        if (totalDx > 55 && homePullRaw < 18) {
          homePullTouchActive = false;
          return;
        }
        if (e.cancelable) e.preventDefault();
        homePullRaw = Math.min(HOME_PULL_UNLOCK * 1.12, homePullRaw + stepDy * 1.75);
        applyHomePullUI(homePullRaw, false);
        if (homePullRaw >= HOME_PULL_UNLOCK) {
          setHomeScreen(3);
        }
      } else if (stepDy < 0 && homePullRaw > 0) {
        if (e.cancelable) e.preventDefault();
        homePullRaw = Math.max(0, homePullRaw + stepDy * 1.75);
        applyHomePullUI(homePullRaw, false);
      }
    }, { passive: false });

    function finishHomeTouch(e) {
      if (homePullTouchActive && !homeScreen3Open) {
        homePullTouchActive = false;
        homePullTouchLastY = null;
        if (homePullRaw >= HOME_PULL_UNLOCK) {
          setHomeScreen(3);
        } else if (homePullRaw > 0) {
          resetHomePull(false);
        }
      }
      if (homeTouchStartY === null || editing || !homeScreen3Open) {
        homeTouchStartY = null;
        homeTouchStartX = null;
        return;
      }
      var startY = homeTouchStartY;
      var startX = homeTouchStartX;
      homeTouchStartY = null;
      homeTouchStartX = null;

      if (!window.__testlabsCurrentView || window.__testlabsCurrentView() !== 'choose') return;
      if (homeModalBlocking() || homeTransitionLocked) return;
      var t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      var dy = startY - t.clientY;
      var dx = startX - t.clientX;
      var s3 = getHomeScreen3El();
      if (!s3) return;
      if (Math.abs(dy) < 42 || Math.abs(dy) < Math.abs(dx) * 1.3) return;
      var scrollable = s3.scrollHeight > s3.clientHeight + 8;
      if (dy < -42 && (!scrollable || s3.scrollTop <= 2)) {
        setHomeScreen(2);
      }
    }
    document.addEventListener('touchend', finishHomeTouch, { passive: true });
    document.addEventListener('touchcancel', finishHomeTouch, { passive: true });
  }
  function getFeaturedProjects() {
    var all = ensureProjects().items;
    var out = [];
    for (var k = 0; k < all.length; k++) {
      if (all[k] && all[k].featured) {
        out.push({ item: all[k], index: k });
        if (out.length >= 4) break;
      }
    }
    return out;
  }
  function attachIntrinsicDims(img, it) {
    if (!img || !it) return;
    if (Number(it.w) > 0 && Number(it.h) > 0) {
      img.setAttribute('width', String(Math.round(Number(it.w))));
      img.setAttribute('height', String(Math.round(Number(it.h))));
    }
    img.addEventListener('load', function () {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        img.setAttribute('width', String(img.naturalWidth));
        img.setAttribute('height', String(img.naturalHeight));
        if (!it.w || !it.h) {
          it.w = img.naturalWidth;
          it.h = img.naturalHeight;
        }
      }
    });
  }
  function openProjectById(id, srcEl) {
    var all = ensureProjects().items;
    var targetIdx = -1;
    for (var k = 0; k < all.length; k++) {
      if (all[k] && all[k].id === id) { targetIdx = k; break; }
    }
    if (targetIdx < 0) return;
    if (window.__testlabsGo) window.__testlabsGo('work');
    setTimeout(function () {
      var cardTarget = srcEl || document.querySelector('.project[data-pi="' + targetIdx + '"]');
      openProject(targetIdx, cardTarget);
    }, 30);
  }
  function buildShowcaseCardRot(it, idx) {
    var presetTilts = [-2.6, 2.1, -1.8];
    var baseTilt = presetTilts[idx % presetTilts.length];
    var mag = Math.abs(hashSeed((it && (it.id || it.title)) + '-af')) * 1.4 + 1.2;
    return Math.round(mag * (baseTilt < 0 ? -1 : 1) * 10) / 10;
  }
  function populatePeekRow(rowEl, entries) {
    rowEl.textContent = '';
    entries.forEach(function (entry, k) {
      var it = entry.item;
      var pc = it.colors || {};
      var card = h('span', { class: 'ld-peek-card', 'aria-hidden': 'true' });
      var rot = buildShowcaseCardRot(it, k);
      card.style.setProperty('--card-rot', rot + 'deg');
      if (hv(pc.cardBg)) {
        var bgLum = relativeLuminance(pc.cardBg);
        var bCol = hv(pc.cardBorder) ? pc.cardBorder : (bgLum >= 0.15 ? pc.cardBg : '#d9d9d9');
        card.style.setProperty('--paper-bg', pc.cardBg);
        card.style.setProperty('--paper-border', bCol);
      } else if (hv(pc.cardBorder)) {
        card.style.setProperty('--paper-border', pc.cardBorder);
      }
      if (it.image) {
        var im = imgEl(it.image, { eager: true });
        attachIntrinsicDims(im, it);
        card.appendChild(im);
      } else if (it.video && !badVideoLink(it.video) && isDirectVideoUrl(it.video)) {
        card.appendChild(videoEl(it.video, it.image, it.videoAspect));
      } else {
        card.appendChild(h('span', { class: 'ld-peek-card-placeholder' }));
      }
      rowEl.appendChild(card);
    });
  }
  function populateShowcaseGrid(gridEl, entries) {
    gridEl.textContent = '';
    entries.forEach(function (entry, k) {
      var it = entry.item;
      var pc = it.colors || {};
      var preset = entry.source === 'project' ? projectHoverPreset(it) : workDefaultHoverPreset();
      var card = h('button', {
        class: 'af-card',
        type: 'button',
        'data-af-id': it.id || '',
        'data-af-source': entry.source || 'project',
        'data-hover-preset': preset
      });
      var rot = buildShowcaseCardRot(it, k);
      var straightenTarget = rot < 0 ? Math.min(0, Math.round((rot + 3) * 10) / 10) : Math.max(0, Math.round((rot - 3) * 10) / 10);
      card.style.setProperty('--card-rot', rot + 'deg');
      card.style.setProperty('--af-rot', rot + 'deg');
      card.style.setProperty('--hover-rot-delta', straightenTarget + 'deg');

      var media = h('span', { class: 'af-media' });
      if (it.image) {
        var im = imgEl(it.image, { eager: false });
        attachIntrinsicDims(im, it);
        media.appendChild(im);
      } else if (it.video && !badVideoLink(it.video) && isDirectVideoUrl(it.video)) {
        media.appendChild(videoEl(it.video, it.image, it.videoAspect));
      }
      var titleEl = h('span', { class: 'af-card-title', text: it.title || 'Project' });
      var metaText = entry.source === 'shop' ? (it.tag || 'Shop') : (it.meta || '');
      var metaEl = metaText ? h('span', { class: 'af-card-meta', text: metaText }) : null;
      var body = h('span', { class: 'af-body' },
        h('span', { class: 'af-card-index', text: '0' + (k + 1) }),
        titleEl,
        metaEl
      );
      applyPaperTintStyles(card, pc, media, titleEl, metaEl);
      attachCardHoverInteractions(card, preset);
      card.appendChild(media);
      card.appendChild(body);
      card.addEventListener('pointerdown', function () {
        card.classList.add('is-tapped');
      });
      card.addEventListener('pointercancel', function () {
        card.classList.remove('is-tapped');
      });
      card.addEventListener('click', function () {
        card.classList.remove('is-tapped');
        if (editing) {
          if (entry.source === 'project') select('project', entry.index);
          else if (entry.source === 'shop') select('shopItem', entry.index);
          return;
        }
        if (entry.source === 'shop') {
          if (window.__testlabsGo) window.__testlabsGo('shop');
          return;
        }
        openProjectById(it.id, card);
      });
      gridEl.appendChild(card);
    });
  }
  function showcaseCfgOf(LD) {
    var sc = (LD && LD.showcase && typeof LD.showcase === 'object') ? LD.showcase : {};
    return {
      randomizeLabel: (sc.randomizeLabel || 'RANDOMIZE').trim() || 'RANDOMIZE',
      backLabel: (sc.backLabel || 'BACK').trim() || 'BACK',
      aboutPrefix: typeof sc.aboutPrefix === 'string' ? sc.aboutPrefix : 'LIKE IT? SEE THE ',
      aboutLinkLabel: (sc.aboutLinkLabel || 'ABOUT').trim() || 'ABOUT'
    };
  }
  function renderFeaturedFiles() {
    var sec = document.getElementById('featured-files');
    var projectsBox = document.getElementById('projects');
    if (!sec) return;
    var WP = S.workPage || DEFAULT.workPage;
    var showFF = WP.showFeaturedFiles === true;
    var pos = WP.featuredFilesPos === 'above' ? 'above' : 'below';

    if (projectsBox && projectsBox.parentElement) {
      if (pos === 'above') {
        if (sec.nextElementSibling !== projectsBox) {
          projectsBox.parentElement.insertBefore(sec, projectsBox);
        }
      } else {
        if (projectsBox.nextElementSibling !== sec) {
          projectsBox.parentElement.insertBefore(sec, projectsBox.nextElementSibling);
        }
      }
    }
    sec.classList.toggle('is-above', pos === 'above');
    sec.classList.toggle('is-below', pos !== 'above');

    var featured = getFeaturedProjects();
    if (!showFF || !featured.length) {
      sec.textContent = '';
      sec.hidden = true;
      return;
    }
    sec.hidden = false;
    sec.textContent = '';
    sec.appendChild(h('div', { class: 'ff-head' },
      h('div', {},
        h('p', { class: 'ff-kicker', text: 'Pinned archive / ' + featured.length + ' of 4 max' }),
        h('h2', { class: 'ff-title', text: 'Featured Files' })
      )
    ));
    var stack = h('div', { class: 'ff-stack' });
    featured.forEach(function (entry, idx) {
      var it = entry.item;
      var pc = it.colors || {};
      var card = h('button', {
        class: 'ff-card',
        type: 'button',
        'data-ff-id': it.id || ''
      });
      card.style.setProperty('--i', String(idx));

      var media = h('span', { class: 'ff-card-media' });
      if (it.image) {
        var im = imgEl(it.image, { defer: shouldDeferViewMedia('work'), priority: idx === 0 ? 'high' : 'auto' });
        attachIntrinsicDims(im, it);
        media.appendChild(im);
      } else if (it.video && !badVideoLink(it.video) && isDirectVideoUrl(it.video)) {
        media.appendChild(videoEl(it.video, it.image, it.videoAspect));
      } else {
        media.appendChild(h('span', { class: 'project-placeholder' },
          h('span', { class: 'project-placeholder-num', text: '0' + (idx + 1) }),
          h('span', { class: 'project-placeholder-label', text: 'Editable draft' })
        ));
      }
      var descShort = String(it.description || '').trim();
      if (descShort.length > 140) {
        var cut = descShort.slice(0, 140);
        var lastSp = cut.lastIndexOf(' ');
        descShort = (lastSp > 80 ? cut.slice(0, lastSp) : cut).replace(/[.,;:!?]+$/, '').trim() + '...';
      }
      var titleEl = h('span', { class: 'ff-card-title', text: it.title || 'Project' });
      var metaEl = it.meta ? h('span', { class: 'ff-card-meta', text: it.meta }) : null;
      var body = h('span', { class: 'ff-card-body' },
        h('span', { class: 'ff-card-index', text: 'FEATURED 0' + (idx + 1) }),
        titleEl,
        metaEl,
        descShort ? h('span', { class: 'ff-card-desc', text: descShort }) : null
      );
      applyPaperTintStyles(card, pc, media, titleEl, metaEl);
      card.appendChild(h('span', { class: 'ff-card-inner' }, media, body));
      card.addEventListener('click', function () {
        if (editing) {
          select('project', entry.index);
          return;
        }
        openProject(entry.index, document.querySelector('.project[data-pi="' + entry.index + '"]'));
      });
      stack.appendChild(card);
    });
    sec.appendChild(stack);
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
    o.customFonts = Array.isArray(s.customFonts) ? s.customFonts.slice() : clone(d.customFonts || []);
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
    o.workPage.modalScaleDesk = Math.max(60, Math.min(160, Number(o.workPage.modalScaleDesk) || 100));
    o.workPage.modalScaleTablet = Math.max(60, Math.min(150, Number(o.workPage.modalScaleTablet) || 100));
    o.workPage.modalScalePhone = Math.max(60, Math.min(140, Number(o.workPage.modalScalePhone) || 100));
    o.shop = Object.assign({}, d.shop, s.shop || {});
    o.shop.modalScaleDesk = Math.max(60, Math.min(160, Number(o.shop.modalScaleDesk) || 100));
    o.shop.modalScaleTab = Math.max(60, Math.min(150, Number(o.shop.modalScaleTab) || 100));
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
          showFooter: pg.showFooter !== false,
          transitionDir: pg.transitionDir || 'down',
          font: pg.font || '',
          fontHead: pg.fontHead || '',
          fontBody: pg.fontBody || '',
          maxWidth: Number(pg.maxWidth) > 0 ? Math.max(600, Math.min(1800, Number(pg.maxWidth))) : 0,
          spacing: pg.spacing != null ? Math.max(0, Math.min(120, Number(pg.spacing))) : null,
          scale: pg.scale || 100,
          scaleTablet: pg.scaleTablet || 100,
          scalePhone: pg.scalePhone || 100,
          modalScaleDesk: Math.max(60, Math.min(160, Number(pg.modalScaleDesk) || 100)),
          modalScaleTab: Math.max(60, Math.min(150, Number(pg.modalScaleTab) || 100)),
          modalScalePhone: Math.max(60, Math.min(140, Number(pg.modalScalePhone) || 100)),
          bg: pg.bg || '#0e0e0e',
          fg: pg.fg || '#d9d9d9',
          cardBg: pg.cardBg || '#181818',
          muted: pg.muted || '#a6a6a6',
          line: pg.line || '#d9d9d9',
          layoutPreset: normCustomPagePreset(pg.layoutPreset),
          layoutData: normalizeCustomLayoutData(normCustomPagePreset(pg.layoutPreset), pg.layoutData),
          fileIndex: pg.fileIndex && typeof pg.fileIndex === 'object' ? normalizeNetworkIndex(pg.fileIndex) : null,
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
    o.buttons.forEach(seedNetworkButtonDefaults);
    if (!Array.isArray(o.work.items)) o.work.items = [];
    o.layout.netCardHeight = clampNum(o.layout.netCardHeight, 96, 52, 220);
    o.networkIndex = normalizeNetworkIndex(s.networkIndex);
    o.shop = normalizeShopData(o.shop, s.shop);
    o.floatingItems = Array.isArray(s.floatingItems)
      ? s.floatingItems.filter(Boolean).map(normalizeFloatingItem)
      : [];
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
  function encodeWaQuery(urlStr) {
    try {
      var parsed = new URL(urlStr);
      if (/(^|\.)wa\.me$/i.test(parsed.hostname) && parsed.searchParams.has('text')) {
        var rawText = parsed.searchParams.get('text') || '';
        parsed.search = '';
        var qs = [];
        var orig = new URL(urlStr);
        orig.searchParams.forEach(function (val, key) {
          qs.push(encodeURIComponent(key) + '=' + encodeURIComponent(key === 'text' ? rawText : val));
        });
        return parsed.origin + parsed.pathname + (qs.length ? '?' + qs.join('&') : '') + parsed.hash;
      }
    } catch (e) {}
    return urlStr;
  }
  function safeUrl(u) {
    u = String(u || '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (!u) return '#';
    var compact = u.replace(/\s+/g, '').toLowerCase();
    if (/^(javascript|vbscript|data|blob|file):/.test(compact)) return '#';
    if (/^\/\//.test(u)) return '#';
    if (/^https?:\/\//i.test(u)) return encodeWaQuery(u);
    if (/^mailto:/i.test(u)) return u;
    if (/^(#|\/(?!\/)|\.\/|\.\.\/)/.test(u)) return u;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u)) return 'mailto:' + u;
    if (/^[a-z][a-z0-9+.\-]*:/i.test(u)) return '#';
    return encodeWaQuery('https://' + u);
  }
  function safeShopUrl(u) {
    u = String(u || '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (!u) return '';
    var compact = u.replace(/\s+/g, '').toLowerCase();
    if (/^(javascript|vbscript|data|blob|file|mailto):/.test(compact)) return '';
    if (/^\/\//.test(u)) return '';
    if (/^https?:\/\//i.test(u)) return encodeWaQuery(u);
    if (/^(\/(?!\/)|\.\/|\.\.\/)/.test(u)) return u;
    if (/^[a-z0-9._-]+(\/[a-z0-9._-]+)*(\?[a-z0-9._~:/?#[\]@!$&'()*+,;=%-]*)?$/i.test(u) && u.indexOf('..') < 0) return u;
    if (/^[a-z][a-z0-9+.\-]*:/i.test(u)) return '';
    return '';
  }
  function sanitizeBuyerHandle(raw) {
    var s = String(raw || '').trim();
    if (!s) return '';
    return /^@?[a-zA-Z0-9._-]{1,32}$/.test(s) ? s : '';
  }
  function normalizeShopSlot(slot, idx) {
    var obj = (slot && typeof slot === 'object') ? slot : {};
    var status = String(obj.status || 'locked').toLowerCase();
    if (status !== 'available' && status !== 'locked' && status !== 'closed' && status !== 'claimed') {
      status = 'locked';
    }
    var num = ('0' + ((idx || 0) + 1)).slice(-2);
    if (!obj.id) obj.id = uid();
    if (typeof obj.serial !== 'string' || !obj.serial.trim()) obj.serial = num;
    if (typeof obj.price !== 'string') obj.price = obj.price != null ? String(obj.price) : '';
    if (typeof obj.whopUrl !== 'string') obj.whopUrl = '';
    if (typeof obj.note !== 'string') obj.note = '';
    obj.status = status;
    obj.buyerHandle = sanitizeBuyerHandle(obj.buyerHandle);
    if (typeof obj.claimedAt !== 'string') obj.claimedAt = '';
    return obj;
  }
  function resolveShopRibbonLabel(it) {
    if (!it || typeof it !== 'object') return '';
    var explicit = String(it.ribbonLabel || '').trim();
    if (explicit) return explicit;
    var mode = it.pricingMode || '';
    if (mode === 'free') return 'FREE';
    if (mode === 'serial' && Array.isArray(it.slots) && it.slots.length) {
      var firstP = String((it.slots[0] && it.slots[0].price) || '').trim();
      var lastP = String((it.slots[it.slots.length - 1] && it.slots[it.slots.length - 1].price) || '').trim();
      if (firstP && lastP && firstP !== lastP) return firstP + ' to ' + lastP;
      return firstP || lastP || '';
    }
    return '';
  }
  function computeSlotStates(slots) {
    var list = Array.isArray(slots) ? slots : [];
    var allPriorClaimed = true;
    var prevSerial = '01';
    var rows = list.map(function (raw, idx) {
      var s = raw || {};
      var serialLabel = String(s.serial || ('0' + (idx + 1)).slice(-2));
      var serialShort = serialLabel.split('/')[0] || serialLabel;
      var rawStatus = String(s.status || 'locked').toLowerCase();
      if (rawStatus !== 'available' && rawStatus !== 'locked' && rawStatus !== 'closed' && rawStatus !== 'claimed') {
        rawStatus = 'locked';
      }
      var effStatus = rawStatus;
      var unlockAfter = '';
      var forcedLock = false;
      if (rawStatus === 'claimed') {
        effStatus = 'claimed';
      } else if (rawStatus === 'closed') {
        effStatus = 'closed';
        allPriorClaimed = false;
      } else if (!allPriorClaimed) {
        effStatus = 'locked';
        unlockAfter = prevSerial;
        forcedLock = rawStatus === 'available';
      } else if (rawStatus === 'available') {
        effStatus = 'available';
        allPriorClaimed = false;
      } else {
        effStatus = 'locked';
        unlockAfter = idx > 0 ? prevSerial : '';
        allPriorClaimed = false;
      }
      prevSerial = serialShort;
      return {
        slot: s,
        index: idx,
        serial: serialLabel,
        price: String(s.price || '').trim(),
        whopUrl: safeShopUrl(s.whopUrl || ''),
        note: String(s.note || '').trim(),
        rawStatus: rawStatus,
        status: effStatus,
        forcedLock: forcedLock,
        unlockAfter: unlockAfter,
        buyerHandle: sanitizeBuyerHandle(s.buyerHandle),
        claimedAt: String(s.claimedAt || '').trim()
      };
    });
    var claimedCount = rows.filter(function (r) { return r.status === 'claimed'; }).length;
    var activeSlot = rows.find(function (r) { return r.status === 'available'; }) || null;
    return {
      rows: rows,
      total: rows.length,
      claimedCount: claimedCount,
      soldOut: rows.length > 0 && claimedCount === rows.length,
      activeSlot: activeSlot
    };
  }
  function formatSerialCtaLabel(item, activeRow) {
    var titleUp = String((item && (item.title || item.label)) || 'DROP').trim().toUpperCase();
    var priceStr = (activeRow && activeRow.price) ? String(activeRow.price).trim() : '';
    var serialStr = (activeRow && activeRow.serial) ? String(activeRow.serial).trim() : '';
    var tpl = String((item && item.serialCtaTemplate) || '').trim();
    if (tpl) {
      return tpl
        .replace(/\{TITLE\}/gi, titleUp)
        .replace(/\{PRICE\}/gi, priceStr)
        .replace(/\{SERIAL\}/gi, serialStr)
        .replace(/\s*·\s*\(/g, ' (')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }
    var out = 'BUY ' + titleUp;
    if (priceStr) out += ' · ' + priceStr;
    if (serialStr) out += ' (' + serialStr + ')';
    return out;
  }
  function normalizeShopData(shopObj, rawShop) {
    var out = (shopObj && typeof shopObj === 'object') ? shopObj : clone(DEFAULT.shop);
    var src = (rawShop && typeof rawShop === 'object') ? rawShop : {};
    out.gridCols = Number(out.gridCols) === 2 ? 2 : 3;
    if (typeof out.slotsUrl !== 'string') out.slotsUrl = '';
    var list = (Array.isArray(src.products) && src.products.length)
      ? src.products
      : (Array.isArray(out.items) ? out.items : []);
    out.items = list.filter(function (it) { return it && typeof it === 'object'; }).map(function (it) {
      if (!it.id) it.id = uid();
      if (typeof it.downloadUrl !== 'string') it.downloadUrl = '';
      if (!Array.isArray(it.slots)) it.slots = [];
      else it.slots = it.slots.map(function (sl, idx) { return normalizeShopSlot(sl, idx); });
      var mode = String(it.pricingMode || '').toLowerCase();
      if (mode !== 'free' && mode !== 'paid' && mode !== 'serial') {
        if (it.slots.length > 0) mode = 'serial';
        else if (String(it.ribbonLabel || '').trim().toUpperCase() === 'FREE') mode = 'free';
        else mode = 'paid';
      }
      it.pricingMode = mode;
      if (typeof it.ribbonLabel !== 'string') it.ribbonLabel = '';
      it.ribbonBg = it.ribbonBg ? (normHex(it.ribbonBg) || '#d9d9d9') : '#d9d9d9';
      it.ribbonFg = it.ribbonFg ? (normHex(it.ribbonFg) || '#0e0e0e') : '#0e0e0e';
      return it;
    });
    /* Alias shop.products to shop.items in memory so legacy and Phase 5 code share one source. */
    out.products = out.items;
    return out;
  }
  function exportSlotsJson(shopCfg) {
    var cfg = shopCfg || (S && S.shop) || DEFAULT.shop;
    var items = Array.isArray(cfg.items) ? cfg.items : [];
    var payload = {
      updatedAt: new Date().toISOString(),
      products: {}
    };
    items.forEach(function (it) {
      if (!it || it.pricingMode !== 'serial' || !Array.isArray(it.slots)) return;
      payload.products[it.id || it.title || uid()] = it.slots.map(function (sl, idx) {
        return {
          serial: String(sl.serial || ('0' + (idx + 1)).slice(-2)),
          price: String(sl.price || ''),
          status: String(sl.status || 'locked'),
          whopUrl: safeShopUrl(sl.whopUrl || ''),
          buyerHandle: sanitizeBuyerHandle(sl.buyerHandle),
          claimedAt: String(sl.claimedAt || '')
        };
      });
    });
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: 'slots.json' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('Exported slots.json');
  }
  var remoteSlotsLastUrl = '';
  var remoteSlotsLastTs = 0;
  function fetchRemoteSlotsIfNeeded(shopCfg) {
    if (!shopCfg || editing) return;
    var safe = safeShopUrl(shopCfg.slotsUrl || '');
    if (!safe) return;
    var now = Date.now();
    if (safe === remoteSlotsLastUrl && (now - remoteSlotsLastTs) < 15000) return;
    remoteSlotsLastUrl = safe;
    remoteSlotsLastTs = now;
    var sep = safe.indexOf('?') >= 0 ? '&' : '?';
    fetch(safe + sep + 'v=' + now, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !data.products || typeof data.products !== 'object') return;
        var changedAny = false;
        (shopCfg.items || []).forEach(function (it) {
          if (!it || !Array.isArray(it.slots)) return;
          var remoteSlots = data.products[it.id] || data.products[it.title];
          if (!Array.isArray(remoteSlots)) return;
          var bySerial = {};
          remoteSlots.forEach(function (rs) { if (rs && rs.serial) bySerial[rs.serial] = rs; });
          it.slots.forEach(function (sl) {
            var rs = bySerial[sl.serial];
            if (!rs) return;
            var nextStatus = String(rs.status || sl.status).toLowerCase();
            if (nextStatus === 'available' || nextStatus === 'locked' || nextStatus === 'closed' || nextStatus === 'claimed') {
              if (sl.status !== nextStatus) { sl.status = nextStatus; changedAny = true; }
            }
            if (typeof rs.buyerHandle === 'string') {
              var cleanH = sanitizeBuyerHandle(rs.buyerHandle);
              if (sl.buyerHandle !== cleanH) { sl.buyerHandle = cleanH; changedAny = true; }
            }
            if (typeof rs.claimedAt === 'string' && sl.claimedAt !== rs.claimedAt) {
              sl.claimedAt = rs.claimedAt; changedAny = true;
            }
            if (typeof rs.whopUrl === 'string' && rs.whopUrl !== sl.whopUrl) {
              sl.whopUrl = rs.whopUrl; changedAny = true;
            }
            if (typeof rs.price === 'string' && rs.price !== sl.price) {
              sl.price = rs.price; changedAny = true;
            }
            if (typeof rs.note === 'string' && rs.note !== sl.note) {
              sl.note = rs.note; changedAny = true;
            }
          });
        });
        if (changedAny) {
          renderShop();
          syncOpenShopModal();
        }
      })
      .catch(function () {});
  }
  function isNetBtnFullWidth(b) {
    if (!b || typeof b !== 'object') return false;
    if (typeof b.fullWidth === 'boolean') return b.fullWidth;
    return b.type === 'work';
  }
  var NET_BTN_DEFAULTS = {
    x: { handle: '@3dripper', description: 'WIP renders, Blender tests & lab logs', showArrow: true },
    behance: { handle: 'ArcTestlabs', description: 'Full case studies & breakdown boards', showArrow: true },
    instagram: { handle: '@arc.testlabs', description: 'Reels, Artifact teasers & studio clips', showArrow: true },
    whatsapp: { handle: 'Direct booking', description: 'Project inquiries, rates & quick briefs', showArrow: true }
  };
  function seedNetworkButtonDefaults(b) {
    if (!b || typeof b !== 'object' || isNetBtnFullWidth(b) || b.type === 'work') return;
    var key = String(b.label || '').trim().toLowerCase();
    var seed = NET_BTN_DEFAULTS[key];
    if (!seed) return;
    if (typeof b.handle !== 'string') b.handle = seed.handle;
    if (typeof b.description !== 'string') b.description = seed.description;
    if (typeof b.showArrow !== 'boolean') b.showArrow = seed.showArrow;
  }
  function normalizeNetworkIndex(raw) {
    var src = (raw && typeof raw === 'object') ? raw : {};
    var out = src;
    if (typeof out.enabled !== 'boolean') out.enabled = true;
    if (typeof out.heading !== 'string' || !out.heading.trim()) out.heading = 'File Index';
    out.source = out.source === 'custom' ? 'custom' : 'work';
    if (!Array.isArray(out.rows)) out.rows = [];
    else {
      for (var ri = out.rows.length - 1; ri >= 0; ri--) {
        var r = out.rows[ri];
        if (!r || typeof r !== 'object') {
          out.rows.splice(ri, 1);
          continue;
        }
        if (!r.id) r.id = uid();
        if (typeof r.title !== 'string') r.title = '';
        if (typeof r.meta !== 'string') r.meta = '';
        if (typeof r.year !== 'string') r.year = '';
        if (typeof r.image !== 'string') r.image = '';
        if (typeof r.url !== 'string') r.url = '';
      }
    }
    return out;
  }
  function resolvePageFileIndex(pageCfg) {
    if (pageCfg && pageCfg.fileIndex && typeof pageCfg.fileIndex === 'object') {
      return normalizeNetworkIndex(pageCfg.fileIndex);
    }
    return normalizeNetworkIndex(S.networkIndex);
  }
  function ensurePageFileIndex(pageCfg) {
    if (!pageCfg || typeof pageCfg !== 'object') {
      S.networkIndex = normalizeNetworkIndex(S.networkIndex);
      return S.networkIndex;
    }
    if (!pageCfg.fileIndex || typeof pageCfg.fileIndex !== 'object') {
      pageCfg.fileIndex = normalizeNetworkIndex(clone(S.networkIndex || {}));
    } else {
      pageCfg.fileIndex = normalizeNetworkIndex(pageCfg.fileIndex);
    }
    return pageCfg.fileIndex;
  }
  function initials(n) {
    var w = (n || '').trim().split(/\s+/).filter(Boolean);
    return (w.slice(0, 2).map(function (x) { return x.charAt(0); }).join('') || '?').toUpperCase();
  }
  function imgSrc(p) { return fontBlobUrls[p] ? fontBlobUrls[p] : (pending[p] ? pending[p].url : p); }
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
    if (editing || bootRevealed) return false;
    return viewId !== initialActiveViewName();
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
  window.__testlabsPrepareView = function (viewName) {
    if (viewName !== 'choose') resetHomeScreen3Lock();
    else resetHomePull(true);
    prepareViewMedia(viewName);
  };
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
  var CUSTOM_PAGE_PRESETS = [
    ['blank', 'Blank / Freeform'],
    ['about', 'About Editorial'],
    ['split', 'Split Editorial (Text + Visual)'],
    ['gallery', 'Gallery Stack']
  ];
  function normCustomPagePreset(val) {
    var v = String(val || '').trim();
    if (v === 'about' || v === 'split' || v === 'gallery') return v;
    return 'blank';
  }
  function defaultAboutBlock(type) {
    if (type === 'heading') {
      return { id: 'ab-' + uid(), type: 'heading', visible: true, text: 'Built with intent.', maxWidth: 0, boxPos: 'left', textAlign: 'left' };
    }
    if (type === 'button') {
      return { id: 'ab-' + uid(), type: 'button', visible: true, label: 'Get in touch', action: 'link', url: '', openTarget: 'newtab', bg: '', fg: '', border: '', boxPos: 'left', maxWidth: 0 };
    }
    if (type === 'media') {
      return { id: 'ab-' + uid(), type: 'media', visible: true, mediaKind: 'image', src: '', alt: '', caption: '', tiltDeg: 0, tape: false, hoverPreset: 'straighten-3', maxWidth: 920, boxPos: 'center', controls: false };
    }
    if (type === 'stamp') {
      return { id: 'ab-' + uid(), type: 'stamp', visible: true, heading: '', src: '', alt: 'Brand Stamp', sizePx: 200, sizePct: 20.4, circle: true, bordered: true, shadow: true, tiltDeg: 0, offsetX: 0, offsetY: 0, offsetXPct: 0, offsetYPct: 0, boxPos: 'center', maxWidth: 0 };
    }
    return { id: 'ab-' + uid(), type: 'text', visible: true, text: 'Write your story here.', maxWidth: 0, boxPos: 'left', textAlign: 'left' };
  }
  function defaultCustomLayoutData(preset) {
    if (preset === 'about') {
      return {
        showFileIndex: false,
        blocks: [
          {
            id: 'ab-' + uid(),
            type: 'text',
            visible: true,
            text: 'Testlabs is a monochrome visual studio focused on sharp ideas, clean execution, and honest craft.\n\nEvery frame stays direct, high contrast, and free of noise.',
            maxWidth: 0,
            boxPos: 'left',
            textAlign: 'left'
          }
        ]
      };
    }
    if (preset === 'split') {
      return {
        visualSide: 'left',
        headline: 'Built with intent.',
        bodyText: 'Pair an uncropped visual with direct editorial copy and an optional call to action.',
        image: '',
        imageCaption: '',
        hoverPreset: 'straighten-3',
        ctaLabel: '',
        ctaUrl: ''
      };
    }
    if (preset === 'gallery') {
      return {
        tiltEnabled: true,
        hoverPreset: 'straighten-3',
        blocks: [
          { id: uid(), image: '', caption: 'Frame 01 caption', tiltDeg: -1.5 },
          { id: uid(), image: '', caption: 'Frame 02 caption', tiltDeg: 1.5 }
        ]
      };
    }
    return {};
  }
  function normalizeCustomLayoutData(preset, raw) {
    var def = defaultCustomLayoutData(preset);
    if (!raw || typeof raw !== 'object') return def;
    var out = raw;
    Object.keys(def).forEach(function (k) {
      if (out[k] === undefined) out[k] = def[k];
    });
    if (preset === 'about') {
      out.showFileIndex = out.showFileIndex === true;
      if (!Array.isArray(raw.blocks)) {
        var migrated = [];
        if (typeof raw.bodyText === 'string' && raw.bodyText.trim()) {
          migrated.push({ id: 'ab-' + uid(), type: 'text', visible: true, text: raw.bodyText, maxWidth: 0, boxPos: 'left', textAlign: 'left' });
        }
        if (raw.slot1Image) {
          migrated.push({
            id: 'ab-' + uid(), type: 'media', visible: true, mediaKind: 'image',
            src: raw.slot1Image, alt: raw.slot1Alt || '', caption: '',
            tiltDeg: (typeof raw.slot1Tilt === 'number' && isFinite(raw.slot1Tilt)) ? Math.max(-8, Math.min(8, raw.slot1Tilt)) : -2,
            tape: raw.slot1Tape !== false,
            hoverPreset: VALID_CARD_HOVER_PRESETS[raw.slot1HoverPreset] ? raw.slot1HoverPreset : 'straighten-3',
            maxWidth: 820, boxPos: 'center', controls: false
          });
        }
        if (raw.slot2StampImage) {
          migrated.push({
            id: 'ab-' + uid(), type: 'stamp', visible: true,
            heading: typeof raw.slot2Heading === 'string' ? raw.slot2Heading : (typeof raw.slot2StampHeading === 'string' ? raw.slot2StampHeading : ''),
            src: raw.slot2StampImage, alt: 'Brand Stamp',
            sizePx: 200, circle: true, bordered: true, shadow: true,
            tiltDeg: 0, offsetX: 0, offsetY: 0, boxPos: 'center', maxWidth: 0
          });
        }
        if (raw.slot3Enabled && raw.slot3Image) {
          migrated.push({
            id: 'ab-' + uid(), type: 'media', visible: true, mediaKind: 'image',
            src: raw.slot3Image, alt: raw.slot3Caption || '', caption: raw.slot3Caption || '',
            tiltDeg: 0, tape: false,
            hoverPreset: VALID_CARD_HOVER_PRESETS[raw.slot3HoverPreset] ? raw.slot3HoverPreset : 'straighten-3',
            maxWidth: 820, boxPos: 'center', controls: false
          });
        }
        out.blocks = migrated.length ? migrated : defaultCustomLayoutData('about').blocks;
      } else {
        for (var abi = out.blocks.length - 1; abi >= 0; abi--) {
          var ab = out.blocks[abi];
          if (!ab || typeof ab !== 'object') { out.blocks.splice(abi, 1); continue; }
          ab.id = ab.id || ('ab-' + uid());
          ab.type = (ab.type === 'heading' || ab.type === 'text' || ab.type === 'button' || ab.type === 'media' || ab.type === 'stamp') ? ab.type : 'text';
          ab.visible = ab.visible !== false;
          ab.boxPos = normAlign3(ab.boxPos, (ab.type === 'media' || ab.type === 'stamp') ? 'center' : 'left');
          ab.textAlign = normAlign3(ab.textAlign, 'left');
          var amw = Number(ab.maxWidth);
          ab.maxWidth = (isFinite(amw) && amw > 0) ? Math.max(200, Math.min(1800, Math.round(amw))) : 0;
          if (ab.type === 'media') {
            ab.mediaKind = ab.mediaKind === 'video' ? 'video' : 'image';
            ab.src = typeof ab.src === 'string' ? ab.src : '';
            ab.alt = typeof ab.alt === 'string' ? ab.alt : '';
            ab.caption = typeof ab.caption === 'string' ? ab.caption : '';
            ab.tiltDeg = (typeof ab.tiltDeg === 'number' && isFinite(ab.tiltDeg)) ? Math.max(-8, Math.min(8, ab.tiltDeg)) : 0;
            ab.tape = !!ab.tape;
            ab.hoverPreset = VALID_CARD_HOVER_PRESETS[ab.hoverPreset] ? ab.hoverPreset : 'straighten-3';
            ab.controls = !!ab.controls;
          } else if (ab.type === 'stamp') {
            var stRefW = 980;
            ab.heading = typeof ab.heading === 'string' ? ab.heading : '';
            ab.src = typeof ab.src === 'string' ? ab.src : '';
            ab.alt = typeof ab.alt === 'string' ? ab.alt : 'Brand Stamp';
            ab.sizePx = Math.round(clampNum(ab.sizePx, 200, 60, 520));
            ab.circle = ab.circle !== false;
            ab.bordered = ab.bordered !== false;
            ab.shadow = ab.shadow !== false;
            ab.tiltDeg = (typeof ab.tiltDeg === 'number' && isFinite(ab.tiltDeg)) ? Math.max(-35, Math.min(35, ab.tiltDeg)) : 0;
            ab.offsetX = Math.round(clampNum(ab.offsetX, 0, -400, 400));
            ab.offsetY = Math.round(clampNum(ab.offsetY, 0, -300, 300));
            ab.sizePct = (ab.sizePct !== undefined && isFinite(Number(ab.sizePct)))
              ? Math.round(clampNum(ab.sizePct, 20.4, 4, 80) * 10) / 10
              : Math.round(clampNum((ab.sizePx / stRefW) * 100, 20.4, 4, 80) * 10) / 10;
            ab.offsetXPct = (ab.offsetXPct !== undefined && isFinite(Number(ab.offsetXPct)))
              ? Math.round(clampNum(ab.offsetXPct, 0, -50, 50) * 10) / 10
              : Math.round(clampNum((ab.offsetX / stRefW) * 100, 0, -50, 50) * 10) / 10;
            ab.offsetYPct = (ab.offsetYPct !== undefined && isFinite(Number(ab.offsetYPct)))
              ? Math.round(clampNum(ab.offsetYPct, 0, -40, 40) * 10) / 10
              : Math.round(clampNum((ab.offsetY / stRefW) * 100, 0, -40, 40) * 10) / 10;
          } else if (ab.type === 'button') {
            ab.label = typeof ab.label === 'string' ? ab.label : 'Button';
            ab.action = ab.action || 'link';
            ab.url = typeof ab.url === 'string' ? ab.url : '';
            ab.openTarget = ab.openTarget || 'newtab';
          } else {
            ab.text = typeof ab.text === 'string' ? ab.text : '';
          }
        }
        var hasStampBlk = out.blocks.some(function (b) { return b && b.type === 'stamp'; });
        if (!hasStampBlk && raw.slot2StampImage) {
          out.blocks.push({
            id: 'ab-' + uid(), type: 'stamp', visible: true,
            heading: typeof raw.slot2Heading === 'string' ? raw.slot2Heading : (typeof raw.slot2StampHeading === 'string' ? raw.slot2StampHeading : ''),
            src: raw.slot2StampImage, alt: 'Brand Stamp',
            sizePx: 200, circle: true, bordered: true, shadow: true,
            tiltDeg: 0, offsetX: 0, offsetY: 0, boxPos: 'center', maxWidth: 0
          });
        }
      }
    } else if (preset === 'split') {
      out.visualSide = out.visualSide === 'right' ? 'right' : 'left';
      out.hoverPreset = VALID_CARD_HOVER_PRESETS[out.hoverPreset] ? out.hoverPreset : 'straighten-3';
    } else if (preset === 'gallery') {
      out.tiltEnabled = out.tiltEnabled !== false;
      out.hoverPreset = VALID_CARD_HOVER_PRESETS[out.hoverPreset] ? out.hoverPreset : 'straighten-3';
      if (Array.isArray(out.blocks)) {
        for (var gbi = out.blocks.length - 1; gbi >= 0; gbi--) {
          var gb = out.blocks[gbi];
          if (!gb || typeof gb !== 'object') {
            out.blocks.splice(gbi, 1);
          }
        }
        for (var idxG = 0; idxG < out.blocks.length; idxG++) {
          var bG = out.blocks[idxG];
          bG.id = bG.id || uid();
          bG.image = bG.image || '';
          bG.caption = bG.caption || '';
          bG.tiltDeg = (typeof bG.tiltDeg === 'number' && isFinite(bG.tiltDeg)) ? Math.max(-8, Math.min(8, bG.tiltDeg)) : (idxG % 2 === 0 ? -1.5 : 1.5);
        }
      } else {
        out.blocks = def.blocks;
      }
    }
    return out;
  }
  function hasCustomPageContent(pg) {
    if (!pg) return false;
    var p = normCustomPagePreset(pg.layoutPreset);
    if (p === 'blank') {
      var hasItem = (pg.items || []).some(function (it) {
        return it && (it.image || (it.description && it.description.trim()) || (it.title && it.title !== 'ITEM 01'));
      });
      return hasItem || !!(pg.intro && pg.intro.trim());
    }
    var d = pg.layoutData || {};
    if (p === 'about') {
      if (Array.isArray(d.blocks) && d.blocks.some(function (b) { return b && (b.src || (b.text && b.text.trim()) || (b.heading && b.heading.trim())); })) return true;
      return !!(d.slot1Image || d.slot2StampImage || d.slot3Image || (d.bodyText && d.bodyText.trim()));
    }
    if (p === 'split') return !!(d.image || (d.bodyText && d.bodyText.trim()) || (d.headline && d.headline.trim()));
    if (p === 'gallery') return Array.isArray(d.blocks) && d.blocks.some(function (b) { return b && (b.image || (b.caption && b.caption.trim())); });
    return false;
  }
  function applyCustomPagePreset(pg, nextPreset) {
    var p = normCustomPagePreset(nextPreset);
    pg.layoutPreset = p;
    pg.layoutData = defaultCustomLayoutData(p);
    if (p === 'about' && (!pg.title || /^Page \d+$/i.test(pg.title))) {
      pg.title = 'About';
    }
  }
  function createCustomPage(title, preset) {
    if (!Array.isArray(S.customPages)) S.customPages = [];
    var n = S.customPages.length + 3;
    var p = normCustomPagePreset(preset);
    var pg = {
      id: 'page-' + uid(),
      kicker: '',
      title: (title || '').trim() || (p === 'about' ? 'About' : ('Page ' + n)),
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
      layoutPreset: p,
      layoutData: defaultCustomLayoutData(p),
      buttons: [],
      items: p === 'blank' ? [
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
      ] : []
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
    else if (sel.t === 'homeBlock') {
      var hbListCheck = ensureHomeBlocks(S.landing);
      if (sel.id) {
        var hbIdxCheck = findHomeBlockIndex(S.landing, sel.id);
        ok = hbIdxCheck >= 0;
        if (ok) sel.i = hbIdxCheck;
      } else {
        ok = !!hbListCheck[sel.i];
        if (ok) sel.id = hbListCheck[sel.i].id;
      }
    }
    else if (sel.t === 'aboutBlock') {
      var pgAb = findCustomPage(sel.pageId);
      var abListCheck = (pgAb && pgAb.layoutData && Array.isArray(pgAb.layoutData.blocks)) ? pgAb.layoutData.blocks : [];
      if (!pgAb) { ok = false; }
      else if (sel.id) {
        var abIdxCheck = findAboutBlockIndex(pgAb, sel.id);
        ok = abIdxCheck >= 0;
        if (ok) sel.i = abIdxCheck;
      } else {
        ok = !!abListCheck[sel.i];
        if (ok) sel.id = abListCheck[sel.i].id;
      }
    }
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
    else if (sel.t === 'floatingItem') {
      var fiList = ensureFloatingItems();
      if (sel.id) {
        var fiIdx = findFloatingItemIndex(sel.id);
        ok = fiIdx >= 0;
        if (ok) sel.i = fiIdx;
      } else {
        ok = !!fiList[sel.i];
        if (ok) sel.id = fiList[sel.i].id;
      }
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
    root.style.setProperty('--hs1-z-phone', String(scales.main1.phone));
    root.style.setProperty('--hs1-z-tab', String(scales.main1.tablet));
    root.style.setProperty('--hs1-z-desk', String(scales.main1.desk));
    root.style.setProperty('--ld-z-phone', String(scales.main.phone));
    root.style.setProperty('--ld-z-tab', String(scales.main.tablet));
    root.style.setProperty('--ld-z-desk', String(scales.main.desk));
    syncCustomFontsRegistry();
    function setFontVar(el, cssVar, fontKey) {
      var fObj = fontKey && FONTS[fontKey];
      if (fObj) el.style.setProperty(cssVar, fObj.css);
      else el.style.removeProperty(cssVar);
    }
    setFontVar(root, '--net-font-head', L.netFontHead);
    setFontVar(root, '--net-font-body', L.netFontBody);
    var netView = document.getElementById('view-network');
    if (netView) {
      if (L.netFontBody && FONTS[L.netFontBody]) netView.setAttribute('data-has-net-body-font', '1');
      else netView.removeAttribute('data-has-net-body-font');
    }
    function pct(v) { return Math.max(30, Math.min(200, Number(v) || 100)) / 100; }
    root.style.setProperty('--lsz', Math.max(32, Math.min(300, Number(L.logoSize) || 96)) + 'px');
    root.style.setProperty('--bcol', 'calc(var(--col) * ' + pct(L.bannerSize) + ')');
    root.style.setProperty('--wcol', 'calc(var(--col) * ' + pct(L.workSize) + ')');
    root.style.setProperty('--net-card-h', clampNum(L.netCardHeight, 96, 52, 220) + 'px');
    applyScrollConfig();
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
    var ldHeadFontKey = LD.fontHead && FONTS[LD.fontHead] ? LD.fontHead : '';
    var ldBodyFontKey = LD.fontBody && FONTS[LD.fontBody] ? LD.fontBody : '';
    if (ldHeadFontKey) root.style.setProperty('--ld-font-main', FONTS[ldHeadFontKey].css);
    else if (LF.main) root.style.setProperty('--ld-font-main', '"' + LF.main + '", monospace');
    else root.style.removeProperty('--ld-font-main');
    if (ldBodyFontKey) root.style.setProperty('--ld-font-caption', FONTS[ldBodyFontKey].css);
    else root.style.setProperty('--ld-font-caption', resolveLandingCaptionFontCss(LF.caption));
    if (LD.fontMain1Head && FONTS[LD.fontMain1Head]) root.style.setProperty('--hs1-font-head', FONTS[LD.fontMain1Head].css);
    else root.style.removeProperty('--hs1-font-head');
    if (LD.fontMain1Body && FONTS[LD.fontMain1Body]) root.style.setProperty('--hs1-font-body', FONTS[LD.fontMain1Body].css);
    else root.style.removeProperty('--hs1-font-body');
    var curFontKey = LD.cursorFont || 'editundo';
    if (!CURSOR_FONTS[curFontKey]) curFontKey = 'editundo';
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
    if (WP.maxWidth && Number(WP.maxWidth) > 0) root.style.setProperty('--work-max-w', Math.max(600, Math.min(1800, Number(WP.maxWidth))) + 'px');
    else root.style.removeProperty('--work-max-w');
    if (WP.spacing != null && Number(WP.spacing) >= 0) root.style.setProperty('--work-gap', Math.max(0, Math.min(120, Number(WP.spacing))) + 'px');
    else root.style.removeProperty('--work-gap');
    setFontVar(root, '--work-font-head', WP.fontHead);
    setFontVar(root, '--work-font-body', WP.fontBody);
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
    var shopViewEl = document.getElementById('view-shop');
    if (shopViewEl) {
      shopViewEl.style.removeProperty('--sub-z');
      shopViewEl.style.setProperty('--sub-z-desk', String(scales.shop.desk));
      shopViewEl.style.setProperty('--sub-z-tab', String(scales.shop.tablet));
      shopViewEl.style.setProperty('--sub-z-phone', String(scales.shop.phone));
      if (SH.maxWidth && Number(SH.maxWidth) > 0) shopViewEl.style.setProperty('--sub-max-w', Math.max(600, Math.min(1800, Number(SH.maxWidth))) + 'px');
      else shopViewEl.style.removeProperty('--sub-max-w');
      if (SH.spacing != null && Number(SH.spacing) >= 0) shopViewEl.style.setProperty('--sub-gap', Math.max(0, Math.min(120, Number(SH.spacing))) + 'px');
      else shopViewEl.style.removeProperty('--sub-gap');
      setFontVar(shopViewEl, '--sub-font-head', SH.fontHead || SH.font);
      setFontVar(shopViewEl, '--sub-font', SH.fontBody || SH.font);
      setFontVar(shopViewEl, '--sub-font-desc', SH.fontDesc || SH.fontBody || SH.font);
    }
    if (shopModalEl && shopModalEl.isConnected && shopModalCtx) {
      applyShopModalThemeAndScale(shopModalEl, shopModalEl.querySelector('.shop-modal'), shopModalCtx.item, shopModalCtx.pageCfg);
    }
    (S.customPages || []).forEach(function (cpg) {
      if (!cpg || !cpg.id) return;
      var cpEl = document.getElementById('view-' + cpg.id);
      if (!cpEl) return;
      cpEl.style.removeProperty('--sub-z');
      cpEl.style.setProperty('--sub-z-desk', String(Math.max(0.6, Math.min(2.0, (Number(cpg.scale) || 100) / 100))));
      cpEl.style.setProperty('--sub-z-tab', String(Math.max(0.6, Math.min(2.0, (Number(cpg.scaleTablet) || 100) / 100))));
      cpEl.style.setProperty('--sub-z-phone', String(Math.max(0.6, Math.min(2.0, (Number(cpg.scalePhone) || 100) / 100))));
      if (cpg.maxWidth && Number(cpg.maxWidth) > 0) cpEl.style.setProperty('--sub-max-w', Math.max(600, Math.min(1800, Number(cpg.maxWidth))) + 'px');
      else cpEl.style.removeProperty('--sub-max-w');
      if (cpg.spacing != null && Number(cpg.spacing) >= 0) cpEl.style.setProperty('--sub-gap', Math.max(0, Math.min(120, Number(cpg.spacing))) + 'px');
      else cpEl.style.removeProperty('--sub-gap');
      setFontVar(cpEl, '--sub-font-head', cpg.fontHead || cpg.font);
      setFontVar(cpEl, '--sub-font', cpg.fontBody || cpg.font);
    });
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
    var grainBg = (L.matchBg !== false ? C.bg : (LC.bg || C.bg)) || '#0e0e0e';
    var grain = resolveGrainConfig(L, grainBg);
    root.setAttribute('data-grain', grain.enabled ? '1' : '0');
    root.setAttribute('data-grain-tone', grain.tone);
    root.style.setProperty('--grain-opacity', String(grain.opacity));
    root.style.setProperty('--grain-size', grain.tilePx + 'px');
    syncViewBack('view-work');
    syncViewBack('view-network');
    syncHomeShowcaseBack();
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
  function applySiteBackButton(btn, labelOverride, isHomeShowcase) {
    if (!btn) return;
    var style = (S.layout && (S.layout.backStyle === 'pill' || S.layout.backStyle === 'arrow')) ? S.layout.backStyle : 'corner';
    var txt = String(labelOverride || '').trim() || ((S.layout && S.layout.backLabel) || '').trim() || 'Back';
    var ariaSuffix = isHomeShowcase ? ' back to home doors' : ' back to the choose screen';
    if (style === 'pill' || style === 'arrow') {
      var wantKey = style + ':' + txt + (isHomeShowcase ? ':home' : '');
      if (btn.className !== 'shop-back' || btn.getAttribute('data-back-key') !== wantKey || (!isHomeShowcase && !btn.hasAttribute('data-back-to-choose'))) {
        btn.className = 'shop-back';
        if (isHomeShowcase) {
          btn.removeAttribute('data-back-to-choose');
          btn.setAttribute('data-home-back', '');
        } else {
          btn.setAttribute('data-back-to-choose', '');
        }
        btn.setAttribute('data-back-key', wantKey);
        btn.setAttribute('aria-label', txt + ' ' + ariaSuffix.trim());
        btn.textContent = '';
        btn.appendChild(icon('left', 18));
        btn.appendChild(h('span', { class: 'back-label', text: txt }));
      }
    } else if (btn.className !== 'to-choose' || btn.getAttribute('data-back-key') !== ('corner' + (isHomeShowcase ? ':home' : '')) || (!isHomeShowcase && !btn.hasAttribute('data-back-to-choose'))) {
      btn.className = 'to-choose';
      if (isHomeShowcase) {
        btn.removeAttribute('data-back-to-choose');
        btn.setAttribute('data-home-back', '');
      } else {
        btn.setAttribute('data-back-to-choose', '');
      }
      btn.setAttribute('data-back-key', 'corner' + (isHomeShowcase ? ':home' : ''));
      btn.setAttribute('aria-label', isHomeShowcase ? 'Back to home doors' : 'Back to the choose screen');
      btn.textContent = '';
      btn.appendChild(backArrowSvg());
    }
  }
  function syncViewBack(viewOrId, labelOverride) {
    var view = typeof viewOrId === 'string' ? document.getElementById(viewOrId) : viewOrId;
    if (!view) return;
    var btn = view.querySelector(':scope > [data-back-to-choose], :scope > .shop-back, :scope > .to-choose');
    if (!btn) {
      btn = h('button', { type: 'button' });
      btn.setAttribute('data-back-to-choose', '');
      view.insertBefore(btn, view.firstChild);
    }
    applySiteBackButton(btn, labelOverride, false);
  }
  function syncHomeShowcaseBack() {
    var btn = document.querySelector('#home-showcase > [data-home-back]');
    if (!btn) return;
    var LD = (S && S.landing) || DEFAULT.landing;
    var sc = showcaseCfgOf(LD);
    applySiteBackButton(btn, sc.backLabel, true);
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
      if (L.netFontHead) want[L.netFontHead] = 1;
      if (L.netFontBody) want[L.netFontBody] = 1;
      if (S.landing) {
        if (S.landing.cursorFont) want[S.landing.cursorFont] = 1;
        if (S.landing.fontMain1Head) want[S.landing.fontMain1Head] = 1;
        if (S.landing.fontMain1Body) want[S.landing.fontMain1Body] = 1;
        if (S.landing.fontHead) want[S.landing.fontHead] = 1;
        if (S.landing.fontBody) want[S.landing.fontBody] = 1;
        var ldCapKey = resolveLandingCaptionFontKey(S.landing.fonts && S.landing.fonts.caption);
        if (ldCapKey) want[ldCapKey] = 1;
      }
      if (S.workPage) {
        if (S.workPage.fontHead) want[S.workPage.fontHead] = 1;
        if (S.workPage.fontBody) want[S.workPage.fontBody] = 1;
      }
      if (S.shop) {
        if (S.shop.font) want[S.shop.font] = 1;
        if (S.shop.fontHead) want[S.shop.fontHead] = 1;
        if (S.shop.fontBody) want[S.shop.fontBody] = 1;
        if (S.shop.fontDesc) want[S.shop.fontDesc] = 1;
      }
      (S.customPages || []).forEach(function (pg) {
        if (!pg) return;
        if (pg.font) want[pg.font] = 1;
        if (pg.fontHead) want[pg.fontHead] = 1;
        if (pg.fontBody) want[pg.fontBody] = 1;
      });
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
    var oldSingle = document.getElementById('cfont');
    if (oldSingle) oldSingle.remove();
    injectCustomFontsCss();
  }
  function injectCustomFontsCss() {
    syncCustomFontsRegistry();
    var list = (S && Array.isArray(S.customFonts)) ? S.customFonts : [];
    var st = document.getElementById('cfonts');
    if (!list.length) {
      if (st) st.remove();
      return;
    }
    if (!st) {
      st = document.createElement('style');
      st.id = 'cfonts';
      document.head.appendChild(st);
    }
    var rules = [];
    list.forEach(function (cf) {
      if (!cf || !cf.family || !cf.path) return;
      var src = fontBlobUrls[cf.path] || (pending[cf.path] ? pending[cf.path].url : encodeAssetUrl(cf.path));
      if (!src) return;
      var fmt = cf.format || fontFormatFromPath(cf.path);
      var famEsc = cssEscapeFamily(cf.family);
      rules.push('@font-face{font-family:"' + famEsc + '";font-weight:100 900;font-style:normal;font-display:swap;src:url("' + src + '")' + (fmt ? ' format("' + fmt + '")' : '') + ';}');
    });
    var css = rules.join('\n');
    if (st.textContent !== css) {
      st.textContent = css;
      if (document.fonts && typeof document.fonts.load === 'function') {
        list.forEach(function (cf) {
          if (!cf || !cf.family) return;
          document.fonts.load('400 16px "' + cssEscapeFamily(cf.family) + '"').catch(function () {});
        });
      }
    }
  }

  /* ---------- selection ---------- */
  function isSel(t, i, pageId, extra) {
    if (!sel || sel.t !== t) return false;
    if (pageId && sel.pageId !== pageId) return false;
    if (extra && extra.id && sel.id) return sel.id === extra.id;
    if (t === 'screenMain1' && extra && extra.part) {
      return (sel.part || '') === extra.part;
    }
    if (sel.i !== (i || 0)) return false;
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
  var inlineEditState = null;

  function syncInlineFieldToInspector(syncKey, val) {
    if (!inspBody || !syncKey) return;
    var el = inspBody.querySelector('[data-inline-sync="' + syncKey + '"]');
    if (el && el.value !== val) el.value = val;
  }
  function saveHomeScrollTop() {
    var sc = scrollBox();
    return sc ? sc.scrollTop : 0;
  }
  function restoreHomeScrollTop(top) {
    var sc = scrollBox();
    if (sc && isFinite(top)) sc.scrollTop = top;
  }
  function duplicateHomeBlock(idOrIdx) {
    var arr = ensureHomeBlocks(S.landing);
    var idx = typeof idOrIdx === 'string' ? findHomeBlockIndex(S.landing, idOrIdx) : Number(idOrIdx);
    if (idx < 0 || idx >= arr.length) return -1;
    var copy = clone(arr[idx]);
    copy.id = 'hb-' + uid();
    normalizeHomeBlockInPlace(copy);
    arr.splice(idx + 1, 0, copy);
    sel = { t: 'homeBlock', i: idx + 1, id: copy.id };
    var top = saveHomeScrollTop();
    changed();
    render();
    renderInspector();
    restoreHomeScrollTop(top);
    requestAnimationFrame(reveal);
    return idx + 1;
  }
  function moveHomeBlock(idOrIdx, delta) {
    var arr = ensureHomeBlocks(S.landing);
    var idx = typeof idOrIdx === 'string' ? findHomeBlockIndex(S.landing, idOrIdx) : Number(idOrIdx);
    var j = idx + delta;
    if (idx < 0 || j < 0 || j >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[j]; arr[j] = tmp;
    if (sel && sel.t === 'homeBlock') {
      sel.i = j;
      sel.id = tmp.id;
    }
    var top = saveHomeScrollTop();
    changed();
    render();
    renderInspector();
    restoreHomeScrollTop(top);
    requestAnimationFrame(reveal);
  }
  function deleteHomeBlock(idOrIdx) {
    var arr = ensureHomeBlocks(S.landing);
    var idx = typeof idOrIdx === 'string' ? findHomeBlockIndex(S.landing, idOrIdx) : Number(idOrIdx);
    if (idx < 0) return;
    arr.splice(idx, 1);
    sel = { t: 'screenMain1', i: 0 };
    var top = saveHomeScrollTop();
    changed();
    render();
    renderInspector();
    restoreHomeScrollTop(top);
  }
  function toggleHomeBlockVisible(idOrIdx) {
    var arr = ensureHomeBlocks(S.landing);
    var idx = typeof idOrIdx === 'string' ? findHomeBlockIndex(S.landing, idOrIdx) : Number(idOrIdx);
    if (idx < 0) return;
    arr[idx].visible = !(arr[idx].visible !== false);
    var top = saveHomeScrollTop();
    changed();
    render();
    renderInspector();
    restoreHomeScrollTop(top);
  }
  function saveSubViewScrollTop(pageId) {
    var v = pageId ? document.getElementById('view-' + pageId) : null;
    var sc = v ? (v.querySelector(':scope > .view-scroll') || v) : null;
    return sc ? sc.scrollTop : 0;
  }
  function restoreSubViewScrollTop(pageId, top) {
    var v = pageId ? document.getElementById('view-' + pageId) : null;
    var sc = v ? (v.querySelector(':scope > .view-scroll') || v) : null;
    if (sc && isFinite(top)) sc.scrollTop = top;
  }
  function ensureAboutBlocks(pg) {
    if (!pg) return [];
    if (!pg.layoutData || typeof pg.layoutData !== 'object') pg.layoutData = defaultCustomLayoutData('about');
    if (!Array.isArray(pg.layoutData.blocks)) pg.layoutData.blocks = defaultCustomLayoutData('about').blocks;
    return pg.layoutData.blocks;
  }
  function findAboutBlockIndex(pg, id) {
    var arr = ensureAboutBlocks(pg);
    for (var k = 0; k < arr.length; k++) {
      if (arr[k] && arr[k].id === id) return k;
    }
    return -1;
  }
  function findAboutBlock(pg, id) {
    var idx = findAboutBlockIndex(pg, id);
    return idx >= 0 ? ensureAboutBlocks(pg)[idx] : null;
  }
  function aboutBlockLabel(blk) {
    if (!blk) return 'Block';
    if (blk.type === 'heading') return 'Heading';
    if (blk.type === 'button') return 'Button';
    if (blk.type === 'media') return blk.mediaKind === 'video' ? 'Video' : 'Image';
    if (blk.type === 'stamp') return 'Brand Stamp';
    return 'Text';
  }
  function duplicateAboutBlock(pageId, idOrIdx) {
    var pg = findCustomPage(pageId);
    if (!pg) return -1;
    var arr = ensureAboutBlocks(pg);
    var idx = typeof idOrIdx === 'string' ? findAboutBlockIndex(pg, idOrIdx) : Number(idOrIdx);
    if (idx < 0 || idx >= arr.length) return -1;
    var copy = clone(arr[idx]);
    copy.id = 'ab-' + uid();
    arr.splice(idx + 1, 0, copy);
    sel = { t: 'aboutBlock', pageId: pageId, i: idx + 1, id: copy.id };
    var top = saveSubViewScrollTop(pageId);
    changed();
    render();
    renderInspector();
    restoreSubViewScrollTop(pageId, top);
    return idx + 1;
  }
  function moveAboutBlock(pageId, idOrIdx, delta) {
    var pg = findCustomPage(pageId);
    if (!pg) return;
    var arr = ensureAboutBlocks(pg);
    var idx = typeof idOrIdx === 'string' ? findAboutBlockIndex(pg, idOrIdx) : Number(idOrIdx);
    var j = idx + delta;
    if (idx < 0 || j < 0 || j >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[j]; arr[j] = tmp;
    if (sel && sel.t === 'aboutBlock' && sel.pageId === pageId) {
      sel.i = j;
      sel.id = tmp.id;
    }
    var top = saveSubViewScrollTop(pageId);
    changed();
    render();
    renderInspector();
    restoreSubViewScrollTop(pageId, top);
  }
  function deleteAboutBlock(pageId, idOrIdx) {
    var pg = findCustomPage(pageId);
    if (!pg) return;
    var arr = ensureAboutBlocks(pg);
    var idx = typeof idOrIdx === 'string' ? findAboutBlockIndex(pg, idOrIdx) : Number(idOrIdx);
    if (idx < 0) return;
    arr.splice(idx, 1);
    sel = { t: 'customPage', i: 0, pageId: pageId };
    var top = saveSubViewScrollTop(pageId);
    changed();
    render();
    renderInspector();
    restoreSubViewScrollTop(pageId, top);
  }
  function toggleAboutBlockVisible(pageId, idOrIdx) {
    var pg = findCustomPage(pageId);
    if (!pg) return;
    var arr = ensureAboutBlocks(pg);
    var idx = typeof idOrIdx === 'string' ? findAboutBlockIndex(pg, idOrIdx) : Number(idOrIdx);
    if (idx < 0) return;
    arr[idx].visible = !(arr[idx].visible !== false);
    var top = saveSubViewScrollTop(pageId);
    changed();
    render();
    renderInspector();
    restoreSubViewScrollTop(pageId, top);
  }
  function readEditableText(el) {
    if (!el) return '';
    var txt = el.innerText;
    if (typeof txt !== 'string') txt = el.textContent || '';
    return txt.replace(/\r\n/g, '\n').replace(/\u00a0/g, ' ').replace(/\n+$/, '');
  }
  function focusEditableEnd(el) {
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
      var range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      var s = window.getSelection();
      if (s) { s.removeAllRanges(); s.addRange(range); }
    } catch (e) {}
  }
  function insertPlainNewline() {
    var s = window.getSelection();
    if (!s || !s.rangeCount) return;
    var range = s.getRangeAt(0);
    range.deleteContents();
    var br = document.createTextNode('\n');
    range.insertNode(br);
    range.setStartAfter(br);
    range.collapse(true);
    s.removeAllRanges();
    s.addRange(range);
  }
  function finishInlineEdit(cancel) {
    var st = inlineEditState;
    if (!st) return;
    inlineEditState = null;
    if (st.blkWrap) st.blkWrap.classList.remove('is-inline-editing');
    st.fields.forEach(function (f) {
      if (cancel) f.set(f.original);
      else f.set(readEditableText(f.el));
      f.el.removeAttribute('contenteditable');
      if (f.onKeydown) f.el.removeEventListener('keydown', f.onKeydown);
      if (f.onInput) f.el.removeEventListener('input', f.onInput);
      if (f.onPaste) f.el.removeEventListener('paste', f.onPaste);
      if (f.onClick) f.el.removeEventListener('click', f.onClick);
    });
    var isAb = st.t === 'aboutBlock' && st.extra && st.extra.pageId;
    var top = isAb ? saveSubViewScrollTop(st.extra.pageId) : saveHomeScrollTop();
    if (!cancel) changed();
    render();
    renderInspector();
    if (isAb) restoreSubViewScrollTop(st.extra.pageId, top);
    else restoreHomeScrollTop(top);
  }
  function buildInlineFieldsFor(t, i, extra, blkWrap) {
    var fields = [];
    if (t === 'screenMain1' && extra && extra.part === 'hero') {
      var hEl = blkWrap.querySelector('.ld-hero-title');
      if (hEl) {
        if (!S.landing.intro || typeof S.landing.intro !== 'object') S.landing.intro = introCfgOf(S.landing);
        fields.push({
          el: hEl,
          multiline: true,
          syncKey: 'main1-hero-headline',
          get: function () { return S.landing.intro.headline || ''; },
          set: function (v) { S.landing.intro.headline = v; }
        });
      }
    } else if (t === 'screenMain1' && extra && extra.part === 'cue') {
      var cEl = blkWrap.querySelector('.ld-hero-cue > span:first-child');
      if (cEl) {
        if (!S.landing.intro || typeof S.landing.intro !== 'object') S.landing.intro = introCfgOf(S.landing);
        fields.push({
          el: cEl,
          multiline: false,
          syncKey: 'main1-cue-label',
          get: function () { return S.landing.intro.cueLabel != null ? S.landing.intro.cueLabel : ''; },
          set: function (v) { S.landing.intro.cueLabel = v.replace(/\n/g, ' ').trim(); }
        });
      }
    } else if (t === 'homeBlock') {
      var hbId = (extra && extra.id) || (sel && sel.id);
      var hb = hbId ? findHomeBlock(S.landing, hbId) : ensureHomeBlocks(S.landing)[i];
      if (!hb) return [];
      if (hb.type === 'scroll-text-reveal') {
        var rEl = blkWrap.querySelector('.hs1-reveal');
        if (rEl) fields.push({
          el: rEl,
          multiline: true,
          syncKey: 'hb-text-' + hb.id,
          get: function () { return hb.text || ''; },
          set: function (v) { hb.text = v; }
        });
      } else if (hb.type === 'stylized-text') {
        var shEl = blkWrap.querySelector('.hs1-style-heading');
        if (!shEl) {
          var box = blkWrap.querySelector('.hs1-style-text');
          if (box) { shEl = h('h2', { class: 'hs1-style-heading' }); box.insertBefore(shEl, box.firstChild); }
        }
        if (shEl) fields.push({
          el: shEl,
          multiline: true,
          syncKey: 'hb-head-' + hb.id,
          get: function () { return hb.heading || ''; },
          set: function (v) { hb.heading = v; }
        });
        var sbEl = blkWrap.querySelector('.hs1-style-body');
        if (sbEl) fields.push({
          el: sbEl,
          multiline: true,
          syncKey: 'hb-body-' + hb.id,
          get: function () { return hb.body || ''; },
          set: function (v) { hb.body = v; }
        });
      } else if (hb.type === 'media') {
        var mcEl = blkWrap.querySelector('.hs1-media-cap');
        if (mcEl) fields.push({
          el: mcEl,
          multiline: false,
          syncKey: 'hb-cap-' + hb.id,
          get: function () { return hb.caption || ''; },
          set: function (v) { hb.caption = v.replace(/\n/g, ' '); }
        });
      }
    } else if (t === 'landCore') {
      var ltEl = blkWrap.querySelector('.ld-ttl');
      if (ltEl) {
        if (!Array.isArray(S.landing.cards)) S.landing.cards = [];
        var isCards = (S.choose && S.choose.layout) === 'cards';
        fields.push({
          el: ltEl,
          multiline: false,
          syncKey: 'landcore-title-' + i,
          get: function () {
            if (isCards && S.landing.cards[i]) return S.landing.cards[i].title || '';
            return (S.choose && S.choose[i === 0 ? 'work' : 'network'] && S.choose[i === 0 ? 'work' : 'network'].label) || '';
          },
          set: function (v) {
            var clean = v.replace(/\n/g, ' ');
            if (isCards) {
              if (!S.landing.cards[i]) S.landing.cards[i] = {};
              S.landing.cards[i].title = clean;
            } else {
              var key = i === 0 ? 'work' : 'network';
              if (!S.choose[key]) S.choose[key] = {};
              S.choose[key].label = clean;
            }
          }
        });
      }
    } else if (t === 'landBtn') {
      var lbEl = blkWrap.querySelector('.ld-ttl');
      var btnObj = (S.landing.buttons || [])[i];
      if (lbEl && btnObj) {
        fields.push({
          el: lbEl,
          multiline: false,
          syncKey: 'landbtn-label-' + i,
          get: function () { return btnObj.label || ''; },
          set: function (v) { btnObj.label = v.replace(/\n/g, ' '); }
        });
      }
    } else if (t === 'aboutBlock') {
      var abPageId = (extra && extra.pageId) || (sel && sel.pageId);
      var abPg = findCustomPage(abPageId);
      var abId = (extra && extra.id) || (sel && sel.id);
      var ab = abPg ? (abId ? findAboutBlock(abPg, abId) : ensureAboutBlocks(abPg)[i]) : null;
      if (!ab) return [];
      if (ab.type === 'heading') {
        var ahEl = blkWrap.querySelector('.cp-block-heading');
        if (ahEl) fields.push({
          el: ahEl,
          multiline: true,
          syncKey: 'ab-text-' + ab.id,
          get: function () { return ab.text || ''; },
          set: function (v) { ab.text = v; }
        });
      } else if (ab.type === 'text') {
        var atEl = blkWrap.querySelector('.cp-block-text');
        if (atEl) fields.push({
          el: atEl,
          multiline: true,
          syncKey: 'ab-text-' + ab.id,
          get: function () { return ab.text || ''; },
          set: function (v) { ab.text = v; }
        });
      } else if (ab.type === 'button') {
        var abtnEl = blkWrap.querySelector('.cp-block-btn');
        if (abtnEl) fields.push({
          el: abtnEl,
          multiline: false,
          syncKey: 'ab-label-' + ab.id,
          get: function () { return ab.label || ''; },
          set: function (v) { ab.label = v.replace(/\n/g, ' '); }
        });
      } else if (ab.type === 'media') {
        var amCap = blkWrap.querySelector('.cp-media-cap');
        if (amCap) fields.push({
          el: amCap,
          multiline: false,
          syncKey: 'ab-cap-' + ab.id,
          get: function () { return ab.caption || ''; },
          set: function (v) { ab.caption = v.replace(/\n/g, ' '); }
        });
      } else if (ab.type === 'stamp') {
        var asHead = blkWrap.querySelector('.cp-stamp-heading');
        if (!asHead) {
          var sBox = blkWrap.querySelector('.cp-stamp-block');
          if (sBox) { asHead = h('h3', { class: 'cp-stamp-heading' }); sBox.insertBefore(asHead, sBox.firstChild); }
        }
        if (asHead) fields.push({
          el: asHead,
          multiline: false,
          syncKey: 'ab-stamp-head-' + ab.id,
          get: function () { return ab.heading || ''; },
          set: function (v) { ab.heading = v.replace(/\n/g, ' '); }
        });
      }
    }
    return fields;
  }
  function canInlineEdit(t, i, extra) {
    if (t === 'screenMain1') return !!(extra && (extra.part === 'hero' || extra.part === 'cue'));
    if (t === 'homeBlock') {
      var hbId = (extra && extra.id) || (sel && sel.id);
      var hb = hbId ? findHomeBlock(S.landing, hbId) : ensureHomeBlocks(S.landing)[i];
      if (!hb) return false;
      if (hb.type === 'media') return !!hb.caption;
      return true;
    }
    if (t === 'aboutBlock') {
      var abPg = findCustomPage((extra && extra.pageId) || (sel && sel.pageId));
      var abId = (extra && extra.id) || (sel && sel.id);
      var ab = abPg ? (abId ? findAboutBlock(abPg, abId) : ensureAboutBlocks(abPg)[i]) : null;
      if (!ab) return false;
      if (ab.type === 'media') return !!ab.caption;
      return true;
    }
    if (t === 'landCore' || t === 'landBtn') return true;
    return false;
  }
  function startInlineEdit(t, i, extra, blkWrap) {
    if (!blkWrap) return;
    if (inlineEditState && inlineEditState.blkWrap === blkWrap) {
      finishInlineEdit(false);
      return;
    }
    if (inlineEditState) finishInlineEdit(false);
    var fields = buildInlineFieldsFor(t, i, extra, blkWrap);
    if (!fields.length) return;
    blkWrap.classList.add('is-inline-editing');
    var st = { t: t, i: i, extra: extra, blkWrap: blkWrap, fields: fields };
    inlineEditState = st;
    fields.forEach(function (f) {
      f.original = f.get();
      f.el.textContent = f.original;
      f.el.setAttribute('contenteditable', 'plaintext-only');
      if (f.el.contentEditable !== 'plaintext-only') f.el.setAttribute('contenteditable', 'true');
      f.el.setAttribute('spellcheck', 'false');
      f.onClick = function (e) { e.stopPropagation(); };
      f.onInput = function () {
        var val = readEditableText(f.el);
        f.set(val);
        syncInlineFieldToInspector(f.syncKey, val);
        changed();
      };
      f.onPaste = function (e) {
        e.preventDefault();
        var txt = (e.clipboardData || window.clipboardData).getData('text/plain') || '';
        if (!f.multiline) txt = txt.replace(/\r?\n/g, ' ');
        var s = window.getSelection();
        if (!s || !s.rangeCount) return;
        var range = s.getRangeAt(0);
        range.deleteContents();
        var tn = document.createTextNode(txt);
        range.insertNode(tn);
        range.setStartAfter(tn);
        range.collapse(true);
        s.removeAllRanges();
        s.addRange(range);
        f.onInput();
      };
      f.onKeydown = function (e) {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          finishInlineEdit(true);
          return;
        }
        if (e.key === 'Enter') {
          if (f.multiline) {
            e.preventDefault();
            insertPlainNewline();
            f.onInput();
          } else {
            e.preventDefault();
            finishInlineEdit(false);
          }
          return;
        }
        if ((e.metaKey || e.ctrlKey) && (e.key || '').toLowerCase() === 's') {
          e.preventDefault();
          finishInlineEdit(false);
          save();
        }
      };
      f.el.addEventListener('click', f.onClick);
      f.el.addEventListener('input', f.onInput);
      f.el.addEventListener('paste', f.onPaste);
      f.el.addEventListener('keydown', f.onKeydown);
    });
    focusEditableEnd(fields[0].el);
    var editBtn = blkWrap.querySelector('.blkbar .bb-edit');
    if (editBtn) {
      editBtn.classList.add('is-on');
      editBtn.setAttribute('aria-label', 'Done editing');
      editBtn.setAttribute('title', 'Done editing');
    }
  }

  function blockBar(t, i, pageId, extra, blkWrap) {
    function appendAll(parent, nodes) {
      nodes.forEach(function (n) { if (n) parent.appendChild(n); });
      return parent;
    }
    function b(name, label, fn, off, clsExtra, textLabel) {
      var el = h('button', {
        class: 'bb' + (clsExtra ? ' ' + clsExtra : '') + (textLabel ? ' blkbar-txt' : ''),
        type: 'button',
        'aria-label': label,
        title: label,
        onclick: function (e) { e.preventDefault(); e.stopPropagation(); fn(); }
      }, icon(name, 15));
      if (textLabel) el.appendChild(h('span', { text: textLabel }));
      el.disabled = !!off;
      return el;
    }
    if (t === 'screenMain1') {
      var isHero = extra && extra.part === 'hero';
      var isCue = extra && extra.part === 'cue';
      var s1Btns = [];
      if (isHero || (isCue && S.landing.intro && S.landing.intro.showCue !== false && String(S.landing.intro.cueLabel || '').trim())) {
        s1Btns.push(b('pencil', 'Edit text', function () { startInlineEdit(t, i, extra, blkWrap); }, false, 'bb-edit', 'Edit'));
      }
      if (isCue) {
        var cueVisible = !(S.landing.intro && S.landing.intro.showCue === false);
        s1Btns.push(b(cueVisible ? 'eye' : 'eyeOff', cueVisible ? 'Hide button' : 'Show button', function () {
          if (!S.landing.intro) S.landing.intro = introCfgOf(S.landing);
          S.landing.intro.showCue = !cueVisible;
          var top = saveHomeScrollTop();
          changed(); render(); renderInspector();
          restoreHomeScrollTop(top);
        }));
      }
      return appendAll(h('div', { class: 'blkbar' }), s1Btns);
    }
    if (t === 'homeBlock') {
      var hbArr = ensureHomeBlocks(S.landing);
      var hbId = (extra && extra.id) || (sel && sel.id);
      var hbIdx = hbId ? findHomeBlockIndex(S.landing, hbId) : i;
      var hb = hbArr[hbIdx];
      var hbBtns = [];
      if (hb && canInlineEdit(t, hbIdx, { id: hb.id })) {
        hbBtns.push(b('pencil', 'Edit text', function () { startInlineEdit(t, hbIdx, { id: hb.id }, blkWrap); }, false, 'bb-edit', 'Edit'));
      }
      var vis = hb ? hb.visible !== false : true;
      hbBtns.push(b(vis ? 'eye' : 'eyeOff', vis ? 'Hide block' : 'Show block', function () { toggleHomeBlockVisible(hb ? hb.id : hbIdx); }));
      hbBtns.push(b('up', 'Move up', function () { moveHomeBlock(hb ? hb.id : hbIdx, -1); }, hbIdx <= 0));
      hbBtns.push(b('down', 'Move down', function () { moveHomeBlock(hb ? hb.id : hbIdx, 1); }, hbIdx >= hbArr.length - 1));
      hbBtns.push(b('copy', 'Duplicate', function () { duplicateHomeBlock(hb ? hb.id : hbIdx); }));
      hbBtns.push(b('trash', 'Delete', function () { deleteHomeBlock(hb ? hb.id : hbIdx); }));
      return appendAll(h('div', { class: 'blkbar' }), hbBtns);
    }
    if (t === 'aboutBlock') {
      var abPgId = pageId || (extra && extra.pageId) || (sel && sel.pageId);
      var abPg = findCustomPage(abPgId);
      var abArr = ensureAboutBlocks(abPg);
      var abId = (extra && extra.id) || (sel && sel.id);
      var abIdx = abId ? findAboutBlockIndex(abPg, abId) : i;
      var ab = abArr[abIdx];
      var abBtns = [];
      if (ab && canInlineEdit(t, abIdx, { pageId: abPgId, id: ab.id })) {
        abBtns.push(b('pencil', 'Edit text', function () { startInlineEdit(t, abIdx, { pageId: abPgId, id: ab.id }, blkWrap); }, false, 'bb-edit', 'Edit'));
      }
      var abVis = ab ? ab.visible !== false : true;
      abBtns.push(b(abVis ? 'eye' : 'eyeOff', abVis ? 'Hide block' : 'Show block', function () { toggleAboutBlockVisible(abPgId, ab ? ab.id : abIdx); }));
      abBtns.push(b('up', 'Move up', function () { moveAboutBlock(abPgId, ab ? ab.id : abIdx, -1); }, abIdx <= 0));
      abBtns.push(b('down', 'Move down', function () { moveAboutBlock(abPgId, ab ? ab.id : abIdx, 1); }, abIdx >= abArr.length - 1));
      abBtns.push(b('copy', 'Duplicate', function () { duplicateAboutBlock(abPgId, ab ? ab.id : abIdx); }));
      abBtns.push(b('trash', 'Delete', function () { deleteAboutBlock(abPgId, ab ? ab.id : abIdx); }));
      return appendAll(h('div', { class: 'blkbar' }), abBtns);
    }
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
    var prevLabel = (t === 'project') ? 'Preview this project'
      : ((t === 'shopItem' || t === 'pageItem') ? 'Preview this card'
      : 'Preview what this button does');
    if (fixedOnly) {
      var fixBtns = [];
      if (t === 'landCore') fixBtns.push(b('pencil', 'Edit label', function () { startInlineEdit(t, i, extra, blkWrap); }, false, 'bb-edit', 'Edit'));
      fixBtns.push(b('eye', prevLabel, function () { previewBlock(t, i, pageId); }));
      return appendAll(h('div', { class: 'blkbar blkbar-fixed' }), fixBtns);
    }
    var outBtns = [];
    if (t === 'landBtn') outBtns.push(b('pencil', 'Edit label', function () { startInlineEdit(t, i, extra, blkWrap); }, false, 'bb-edit', 'Edit'));
    outBtns.push(b('eye', prevLabel, function () { previewBlock(t, i, pageId); }));
    outBtns.push(b('up', 'Move up', function () { swap(arr, i, -1); }, i <= 0));
    outBtns.push(b('down', 'Move down', function () { swap(arr, i, 1); }, i >= arr.length - 1));
    outBtns.push(b('copy', 'Duplicate', function () { dup(arr, i); }));
    outBtns.push(b('trash', 'Delete', function () { del(arr, i); }));
    return appendAll(h('div', { class: 'blkbar' }), outBtns);
  }
  function wrap(t, i, label, el, fit, extra) {
    if (!editing) return el;
    var pageId = extra && extra.pageId;
    var on = isSel(t, i, pageId, extra);
    var w = h('div', { class: 'blk t-' + t + (fit ? ' fit' : '') + (on ? ' sel' : ''), 'data-label': label });
    w.appendChild(el);
    if (on && (t === 'btn' || t === 'workBtn' || t === 'landBtn' || t === 'landCore' || t === 'shopBtn' || t === 'shopItem' || t === 'pageBtn' || t === 'pageItem' || t === 'card' || t === 'project' || t === 'cta' || t === 'homeBlock' || t === 'aboutBlock' || (t === 'screenMain1' && extra && (extra.part === 'hero' || extra.part === 'cue')))) {
      w.appendChild(blockBar(t, i, pageId, extra, w));
    }
    w.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('[contenteditable="true"], [contenteditable="plaintext-only"], .is-inline-editing')) return;
      if (inlineEditState) finishInlineEdit(false);
      e.preventDefault(); e.stopPropagation(); select(t, i, extra);
    });
    return w;
  }
  function select(t, i, extra) {
    if (inlineEditState) finishInlineEdit(false);
    if (!t && !sel) return;
    sel = t ? Object.assign({ t: t, i: i || 0 }, extra || {}) : null;
    if (t === 'card') slideIdx = i || 0;
    var keepHomeScroll = (t === 'homeBlock' || (t === 'screenMain1' && extra && (extra.part === 'hero' || extra.part === 'cue')));
    var keepSubScroll = (t === 'aboutBlock' && extra && extra.pageId) ? extra.pageId : '';
    var prevScroll = keepHomeScroll ? saveHomeScrollTop() : (keepSubScroll ? saveSubViewScrollTop(keepSubScroll) : 0);
    /* bring the panel you are editing to the front, so the in-place
       "+ Add button" of that screen is actually on screen */
    if (editing && window.__testlabsGo) {
      if (t === 'screenWork' || t === 'project' || t === 'workBtn') window.__testlabsGo('work');
      else if (t === 'screenMain1' || t === 'screenMain2' || t === 'screenChoose' || t === 'landBtn' || t === 'landCore' || t === 'homeBlock') {
        window.__testlabsGo('choose');
        if (t === 'screenMain1' && !keepHomeScroll) {
          var s1Jump = document.getElementById('home-screen-1');
          if (s1Jump) { try { s1Jump.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {} }
        } else if (t === 'screenMain2') {
          var s2Jump = document.getElementById('home-screen-2');
          if (s2Jump) { try { s2Jump.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {} }
        }
      }
      else if (t === 'screenShop' || t === 'shopBtn' || t === 'shopItem') window.__testlabsGo('shop');
      else if (t === 'aboutBlock' && extra && extra.pageId) window.__testlabsGo(extra.pageId);
      else if (t === 'floatingItem') {
        var fiListSel = ensureFloatingItems();
        var fiTarget = (extra && extra.id) ? findFloatingItem(extra.id) : fiListSel[i || 0];
        if (fiTarget && sel) {
          sel.id = fiTarget.id;
          sel.i = findFloatingItemIndex(fiTarget.id);
        }
        var fiView = fiTarget && fiTarget.page === 'home' ? 'choose' : (fiTarget && fiTarget.page);
        if (fiView && document.getElementById('view-' + fiView)) window.__testlabsGo(fiView);
      }
      else if ((t === 'customPage' || t === 'pageBtn' || t === 'pageItem') && sel && sel.pageId) window.__testlabsGo(sel.pageId);
      else if (t && t !== 'overall') window.__testlabsGo('network');
    }
    render();
    renderInspector();
    if (keepHomeScroll) restoreHomeScrollTop(prevScroll);
    else if (keepSubScroll) restoreSubViewScrollTop(keepSubScroll, prevScroll);
    if (sel && !keepHomeScroll && !keepSubScroll) requestAnimationFrame(reveal);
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
    var viewEl = document.getElementById('view-choose');
    var host = document.querySelector('#view-choose .choose');
    if (!host) return;
    if (viewEl) {
      Array.prototype.forEach.call(viewEl.querySelectorAll(':scope > .ld-screen3, :scope > .ld-tick, :scope > .ld-top, :scope > .blk:has(> .ld-top)'), function (oldEl) {
        oldEl.remove();
      });
    }
    if (!editing) resetHomePull(true);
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
      if (window.HeroTransitions && typeof window.HeroTransitions.applyMode === 'function') {
        window.HeroTransitions.applyMode();
      }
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
  var HAS_FINE_PTR = !!(window.matchMedia && window.matchMedia('(pointer: fine)').matches);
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

  var INTRO_PRESETS = [
    'Built in the dark.',
    'No noise. Just output.',
    'Never pure black.',
    'Test. Break. Ship.',
    'Still testing.'
  ];
  var revealObserver = null;
  var tickerPaused = false;

  function introCfgOf(LD) {
    var src = (LD && LD.intro && typeof LD.intro === 'object') ? LD.intro : {};
    return {
      enabled: src.enabled !== false,
      showCue: src.showCue !== false,
      headline: typeof src.headline === 'string' ? src.headline : 'Built in the dark.',
      cueLabel: typeof src.cueLabel === 'string' ? src.cueLabel : 'Scroll to explore',
      maxWidth: (isFinite(Number(src.maxWidth)) && Number(src.maxWidth) > 0) ? Number(src.maxWidth) : 0,
      boxPos: normAlign3(src.boxPos, 'center'),
      textAlign: normAlign3(src.textAlign, 'center'),
      offsetX: isFinite(Number(src.offsetX)) ? Number(src.offsetX) : 0,
      offsetY: isFinite(Number(src.offsetY)) ? Number(src.offsetY) : 0,
      lineHeight: (isFinite(Number(src.lineHeight)) && Number(src.lineHeight) > 0) ? Math.max(0.7, Math.min(2.4, Number(src.lineHeight))) : 0
    };
  }

  function setupRevealObserver() {
    if (revealObserver) {
      try { revealObserver.disconnect(); } catch (e) {}
      revealObserver = null;
    }
    var targets = Array.prototype.slice.call(document.querySelectorAll('#view-choose .ld-reveal'));
    if (!targets.length) return;
    var prefersReduced = false;
    try { prefersReduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
    var hasScrollDriven = !!(window.CSS && typeof window.CSS.supports === 'function' && window.CSS.supports('animation-timeline: view()'));
    if (hasScrollDriven || prefersReduced || editing || !window.IntersectionObserver) {
      document.documentElement.classList.remove('io-reveal');
      targets.forEach(function (el) { el.classList.add('is-revealed'); });
      return;
    }
    document.documentElement.classList.add('io-reveal');
    var scroller = document.getElementById('view-choose');
    revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          if (revealObserver) revealObserver.unobserve(entry.target);
        }
      });
    }, {
      root: scroller || null,
      threshold: 0.1,
      rootMargin: '0px 0px -6% 0px'
    });
    targets.forEach(function (el) {
      el.classList.remove('is-revealed');
      revealObserver.observe(el);
    });
  }

  function landingEl() {
    var LD = S.landing || DEFAULT.landing;
    var LE = LD.effects || DEFAULT.landing.effects;
    var intro = introCfgOf(LD);
    var showHero = intro.enabled && (intro.headline.trim().length > 0 || editing);
    var showTicker = ldFlag(LD, 'ticker', true);
    var tickerEverywhere = ldFlag(LD, 'tickerEverywhere', false);
    var box = h('div', {
      class: 'land has-screens' + (showTicker ? '' : ' no-tick') + (showHero ? '' : ' no-hero'),
      'data-phone-preset': ldPhonePreset(LD),
      'data-screen': String(clampHomeScreen(homeScreenState))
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
    var wrappedTop = wrap('screenChoose', 0, 'Main screen bar', topEl);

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

      coreRow.classList.add('ld-reveal');
      grid.appendChild(coreRow);
    }

    appendExtraGroup(belowBtns, aboveBtns.length);
    Array.prototype.forEach.call(grid.querySelectorAll(':scope > .ld-row'), function (rEl) {
      rEl.classList.add('ld-reveal');
    });

    var mainWrap = h('main', { class: 'ld-main', id: 'ld-doors' }, grid);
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

    var viewHostForTop = document.getElementById('view-choose');
    if (showHero) {
      var heroTitleEl = h('h1', { class: 'ld-hero-title' });
      heroTitleEl.textContent = intro.headline || 'Built in the dark.';
      var heroSection = h('section', { class: 'ld-hero', 'aria-label': 'Intro statement' }, heroTitleEl);
      applyBlockLayoutStyles(heroSection, intro, { maxWidth: '1480px', boxPos: 'center', textAlign: 'center' });

      var hbList = ensureHomeBlocks(LD);
      var hbWrap = h('div', { class: 'hs1-blocks' });
      hbList.forEach(function (blk, bIdx) {
        if (!blk || (!blk.visible && !editing)) return;
        var blkAlign = normAlign3(blk.textAlign || blk.align, 'left');
        var blkBoxPos = normAlign3(blk.boxPos || blk.align, 'left');
        var cls = 'hs1-block hs1-block-' + blk.type + (!blk.visible && editing ? ' is-hidden-edit' : '');
        var node = null;
        if (blk.type === 'scroll-text-reveal') {
          var pEl = h('p', { class: 'hs1-reveal' + (blkAlign === 'center' ? ' is-center' : '') });
          var revCount = appendExitWords(pEl, blk.text, 'hs1-reveal-word');
          if (!revCount && editing) {
            pEl.appendChild(h('span', { class: 'hs1-reveal-word', text: 'Add scroll reveal statement in Main 1 tab.' }));
          }
          node = h('div', { class: cls, 'data-hb-id': blk.id }, pEl);
          applyBlockLayoutStyles(node, blk, { boxPos: blkBoxPos, textAlign: blkAlign });
        } else if (blk.type === 'stylized-text') {
          var styH = null;
          if (blk.heading) {
            styH = h('h2', { class: 'hs1-style-heading' });
            appendExitWords(styH, blk.heading, 'hs1-exit-word');
          }
          var styB = null;
          if (blk.body) {
            styB = h('p', { class: 'hs1-style-body' });
            appendExitWords(styB, blk.body, 'hs1-exit-word');
          }
          node = h('div', {
            class: cls + ' hs1-style-text is-' + (blk.size || 'lg') + (blk.accent ? ' is-accent' : '') + (blkAlign === 'center' ? ' is-center' : ''),
            'data-hb-id': blk.id
          }, styH, styB);
          applyBlockLayoutStyles(node, blk, { boxPos: blkBoxPos, textAlign: blkAlign });
        } else if (blk.type === 'media') {
          var mWrap = h('figure', { class: cls + ' hs1-media is-w-' + (blk.width || 'wide'), 'data-hb-id': blk.id });
          if (blk.src) {
            var mUrl = /^https?:|^\//i.test(blk.src) ? blk.src : imgSrc(blk.src);
            if (blk.mediaKind === 'video' || isVideoUrl(blk.src)) {
              var vid = h('video', {
                class: 'hs1-media-el',
                src: mUrl,
                playsinline: '',
                loop: '',
                muted: '',
                autoplay: '',
                preload: 'metadata'
              });
              if (blk.controls) vid.setAttribute('controls', '');
              mWrap.appendChild(vid);
            } else {
              var mImg = h('img', {
                class: 'hs1-media-el',
                src: mUrl,
                alt: blk.alt || '',
                decoding: 'async',
                loading: 'lazy'
              });
              mWrap.appendChild(mImg);
            }
          } else if (editing) {
            mWrap.appendChild(h('div', { class: 'hs1-media-ph' },
              h('strong', { text: 'MEDIA BLOCK' }),
              h('span', { text: 'Set an image or video URL in Main 1 tab' })
            ));
          }
          if (blk.caption) {
            mWrap.appendChild(h('figcaption', { class: 'hs1-media-cap', text: blk.caption }));
          }
          node = mWrap;
          var defMediaW = blk.width === 'narrow' ? '560px' : (blk.width === 'full' ? '100%' : '980px');
          applyBlockLayoutStyles(node, blk, { maxWidth: defMediaW, boxPos: blkBoxPos, textAlign: blkAlign });
        }
        if (node) {
          var hbTypeName = blk.type === 'scroll-text-reveal' ? 'Scroll reveal text'
            : (blk.type === 'stylized-text' ? 'Stylized text' : 'Image / Video');
          hbWrap.appendChild(wrap('homeBlock', bIdx, hbTypeName, node, false, { id: blk.id }));
        }
      });

      var rawCueLabel = String(intro.cueLabel != null ? intro.cueLabel : '').trim();
      var showCueBtn = intro.showCue !== false && rawCueLabel.length > 0;
      var cueWrapNode = null;
      if (showCueBtn) {
        var cueArr = h('span', { class: 'ld-hero-cue-arr', 'aria-hidden': 'true' }, icon('down', 16));
        var cueBtn = h('button', {
          class: 'ld-hero-cue',
          type: 'button',
          'aria-label': rawCueLabel,
          onclick: function (e) {
            e.preventDefault();
            var s2El = box.querySelector('#home-screen-2') || box.querySelector('.ld-screen2');
            if (editing) {
              if (s2El) s2El.scrollIntoView({ behavior: 'smooth', block: 'start' });
              return;
            }
            var stageMode = window.HeroTransitions && typeof window.HeroTransitions.isStageMode === 'function' && window.HeroTransitions.isStageMode();
            if (stageMode) {
              setHomeScreen(2);
            } else if (s2El) {
              scrollHomeToY(s2El.offsetTop, { duration: ensureScrollConfig().buttonDuration });
            } else {
              setHomeScreen(2);
            }
          }
        }, h('span', { text: rawCueLabel }), cueArr);
        cueWrapNode = h('div', { class: 'ld-hero-cue-wrap' }, wrap('screenMain1', 0, 'Scroll cue', cueBtn, true, { part: 'cue' }));
      } else if (editing) {
        cueWrapNode = h('div', { class: 'ld-hero-cue-wrap' },
          wrap('screenMain1', 0, 'Scroll cue (hidden)', h('div', { class: 'hs1-cue-hidden-edit', text: 'Scroll cue hidden (enable in Main 1)' }), true, { part: 'cue' })
        );
      }

      var hs1Inner = h('div', { class: 'hs1-inner' },
        wrap('screenMain1', 0, 'Intro hero', heroSection, false, { part: 'hero' }),
        hbWrap.childNodes.length ? hbWrap : null,
        cueWrapNode
      );
      var heroBand = h('div', { class: 'ld-hero-band', id: 'home-screen-1' }, hs1Inner);

      if (!editing && viewHostForTop) {
        viewHostForTop.appendChild(wrappedTop);
      } else {
        box.appendChild(wrappedTop);
      }
      box.appendChild(heroBand);
    } else {
      if (!editing && viewHostForTop) {
        viewHostForTop.appendChild(wrappedTop);
      } else {
        box.appendChild(wrappedTop);
      }
    }

    var WP = S.workPage || DEFAULT.workPage;
    var showcaseEnabled = WP.showActiveFiles !== false;
    var initialEntries = (showcaseEnabled || editing) ? getActiveFileEntries(false) : [];
    var hasShowcase = (showcaseEnabled || editing) && initialEntries.length > 0;
    var peekRowEl = null;
    var showcaseGridEl = null;

    var s2PullWrap = h('div', { class: 'ld-s2-pull-wrap' }, mainWrap);
    var pullMeter = h('div', { class: 'ld-pull-meter', 'aria-hidden': 'true' },
      h('span', { class: 'ld-pull-label', text: 'KEEP SCROLLING' }),
      h('div', { class: 'ld-pull-bar' }, h('div', { class: 'ld-pull-fill' }))
    );
    var screen2 = h('div', { class: 'ld-screen2', id: 'home-screen-2' }, s2PullWrap, hasShowcase ? pullMeter : null);
    box.appendChild(screen2);

    if (hasShowcase) {
      var sc = showcaseCfgOf(LD);
      var backBtn = h('button', {
        type: 'button',
        'data-home-back': '',
        onclick: function () {
          if (editing) {
            var s2Target = box.querySelector('.ld-screen2');
            if (s2Target) s2Target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
          }
          setHomeScreen(2);
        }
      });
      applySiteBackButton(backBtn, sc.backLabel, true);

      showcaseGridEl = h('div', { class: 'af-grid', id: 'active-files-grid' });
      populateShowcaseGrid(showcaseGridEl, initialEntries);

      var isShuffling = false;
      var randBtn = h('button', {
        class: 'ld-s3-rand',
        type: 'button',
        text: sc.randomizeLabel,
        onclick: function () {
          if (isShuffling) return;
          isShuffling = true;
          var prefersReduced = false;
          try { prefersReduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (err) {}
          function applySwap() {
            var freshEntries = getActiveFileEntries(true);
            if (peekRowEl) populatePeekRow(peekRowEl, freshEntries);
            if (showcaseGridEl) populateShowcaseGrid(showcaseGridEl, freshEntries);
            syncAfWidthToShop();
          }
          if (prefersReduced) {
            applySwap();
            isShuffling = false;
            return;
          }
          showcaseGridEl.classList.add('is-shuffling');
          setTimeout(function () {
            applySwap();
            requestAnimationFrame(function () {
              showcaseGridEl.classList.remove('is-shuffling');
              setTimeout(function () { isShuffling = false; }, 220);
            });
          }, 190);
        }
      });

      var aboutLink = h('a', {
        class: 'ld-s3-about-link',
        href: '#about',
        text: sc.aboutLinkLabel,
        onclick: function (e) {
          e.preventDefault();
          if (editing) return;
          var customAbout = (Array.isArray(S.customPages) ? S.customPages : []).find(function (pg) {
            return pg && (pg.layoutPreset === 'about' || /^about$/i.test(String(pg.title || '').trim()));
          });
          if (customAbout && window.__testlabsGo) {
            window.__testlabsGo(customAbout.id);
          } else if (document.getElementById('view-about') && window.__testlabsGo) {
            window.__testlabsGo('about');
          } else {
            toast('Create a custom page with the About Editorial preset to link here.');
          }
        }
      });
      var aboutLine = h('p', { class: 'ld-s3-about' },
        document.createTextNode(sc.aboutPrefix),
        aboutLink
      );

      var screen3 = h('div', { class: 'ld-screen3' + (homeScreen3Open && !editing ? ' is-open' : ''), id: 'home-showcase', 'aria-label': 'Selected showcase' },
        backBtn,
        h('div', { class: 'ld-s3-inner' },
          showcaseGridEl,
          h('div', { class: 'ld-s3-actions' }, randBtn, aboutLine)
        )
      );
      var viewHostForOverlays = document.getElementById('view-choose');
      if (!editing && viewHostForOverlays) {
        viewHostForOverlays.appendChild(screen3);
      } else {
        box.appendChild(screen3);
      }
    }

    if (showTicker && !tickerEverywhere) {
      var tickBar = createTickerBar('ld-tick', LD);
      var viewHostForTick = document.getElementById('view-choose');
      if (!editing && viewHostForTick) {
        viewHostForTick.appendChild(tickBar);
      } else {
        box.appendChild(wrap('screenChoose', 0, 'Scrolling ticker', tickBar));
      }
    }

    var viewElInit = document.getElementById('view-choose');
    if (viewElInit && !editing) {
      viewElInit.setAttribute('data-screen', String(clampHomeScreen(homeScreen3Open ? 3 : homeScreenState)));
    }
    attachHomeScreenListeners();
    requestAnimationFrame(function () {
      setupRevealObserver();
      bindAfWidthObserver();
      bindHomeStackObservers();
      syncAfWidthToShop();
      var sc = getHomeScroller();
      if (sc && sc.__lenis) {
        try { sc.__lenis.resize(); } catch (err) {}
      }
      syncHomeScreenFromScroll();
    });
    return box;
  }

  /* ---------- Page 2 (THE SHOP) modal & actions ---------- */
  var shopModalEl = null;
  var shopModalCtx = null;
  var shopModalCleanups = [];
  var shopModalTriggerEl = null;
  var shopModalCloseTimer = 0;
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
    var tPct = clampModalScalePct(useOwn ? (item.modalScaleTab || pg.modalScaleTab || 100) : (pg.modalScaleTab || 100), 60, 150);
    var pPct = clampModalScalePct(useOwn ? (item.modalScalePhone || pg.modalScalePhone || 100) : (pg.modalScalePhone || 100), 60, 140);
    return { deskPct: dPct, tabPct: tPct, phonePct: pPct, desk: dPct / 100, tab: tPct / 100, phone: pPct / 100 };
  }

  function applyShopModalThemeAndScale(back, dlg, item, pageCfg) {
    if (!dlg) return;
    var sc = resolveShopModalScales(item, pageCfg);
    dlg.style.setProperty('--sm-scale-desk', String(sc.desk));
    dlg.style.setProperty('--sm-scale-tab', String(sc.tab));
    dlg.style.setProperty('--sm-scale-mob', String(sc.phone));
    if (back) {
      back.style.setProperty('--sm-scale-desk', String(sc.desk));
      back.style.setProperty('--sm-scale-tab', String(sc.tab));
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
    var pg = pageCfg || (S && S.shop) || DEFAULT.shop;
    var fHeadObj = (pg.fontHead || pg.font) && FONTS[pg.fontHead || pg.font];
    var fBodyObj = (pg.fontBody || pg.font) && FONTS[pg.fontBody || pg.font];
    var fDescObj = (pg.fontDesc || pg.fontBody || pg.font) && FONTS[pg.fontDesc || pg.fontBody || pg.font];
    if (fHeadObj) dlg.style.setProperty('--sub-font-head', fHeadObj.css);
    else dlg.style.removeProperty('--sub-font-head');
    if (fBodyObj) dlg.style.setProperty('--sub-font', fBodyObj.css);
    else dlg.style.removeProperty('--sub-font');
    if (fDescObj) dlg.style.setProperty('--sub-font-desc', fDescObj.css);
    else dlg.style.removeProperty('--sub-font-desc');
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
      downloadUrl: item && item.downloadUrl || '',
      pricingMode: item && item.pricingMode || '',
      ribbonLabel: item && item.ribbonLabel || '',
      ribbonBg: item && item.ribbonBg || '',
      ribbonFg: item && item.ribbonFg || '',
      slots: item && item.slots || [],
      ctaLabel: item && item.ctaLabel || '',
      serialCtaTemplate: item && item.serialCtaTemplate || '',
      ctaStyle: item && item.ctaStyle || '',
      primaryTarget: item && item.primaryTarget || '',
      hidePrimaryBtn: !!(item && item.hidePrimaryBtn),
      buttons: item && item.buttons || [],
      links: item && item.links || [],
      modalColors: item && item.modalColors || {},
      fontHead: (pageCfg && pageCfg.fontHead) || '',
      fontBody: (pageCfg && pageCfg.fontBody) || '',
      fontDesc: (pageCfg && pageCfg.fontDesc) || '',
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
      openShopModal(shopModalCtx.item, shopModalCtx.pageCfg, { slideIdx: shopModalCtx.slideIdx || 0, instant: true });
    }
  }

  function purgeShopModalOverlays(exceptEl) {
    var stale = document.querySelectorAll('.shop-modal-back, dialog.shop-modal-dialog');
    Array.prototype.forEach.call(stale, function (node) {
      if (node === exceptEl) return;
      try {
        if (node.tagName === 'DIALOG' && node.open && typeof node.close === 'function') node.close();
      } catch (e) {}
      if (node.parentNode) node.remove();
    });
  }

  function unlockPageAfterShopModal() {
    var stageNode = document.getElementById('stage');
    if (stageNode && stageNode.hasAttribute('inert')) stageNode.removeAttribute('inert');
    var shopView = document.getElementById('view-shop');
    if (shopView && shopView.hasAttribute('inert')) shopView.removeAttribute('inert');
    Array.prototype.forEach.call(document.querySelectorAll('.view-scroll'), function (sc) {
      if (sc && sc.__lenis && typeof sc.__lenis.start === 'function') {
        try { sc.__lenis.start(); } catch (e) {}
      }
    });
  }

  function closeShopModal(opts) {
    opts = opts || {};
    if (shopModalCloseTimer) { clearTimeout(shopModalCloseTimer); shopModalCloseTimer = 0; }
    while (shopModalCleanups.length) {
      try { (shopModalCleanups.pop())(); } catch (e) {}
    }
    var el = shopModalEl;
    var retEl = shopModalTriggerEl;
    shopModalEl = null;
    shopModalCtx = null;
    shopModalTriggerEl = null;
    syncShopPreviewBtns();
    unlockPageAfterShopModal();
    purgeShopModalOverlays(el);
    if (!el) return;
    var innerDlg = el.querySelector('.shop-modal');
    function finishRemove() {
      try {
        if (el.tagName === 'DIALOG' && el.open && typeof el.close === 'function') el.close();
      } catch (e) {}
      el.style.willChange = 'auto';
      if (innerDlg) innerDlg.style.willChange = 'auto';
      if (el.parentNode) el.remove();
      unlockPageAfterShopModal();
      if (!opts.skipFocusReturn && retEl && retEl.isConnected && typeof retEl.focus === 'function') {
        try { retEl.focus({ preventScroll: true }); } catch (e) {}
      }
    }
    el.classList.remove('open', 'is-open');
    el.classList.add('is-closing');
    el.style.pointerEvents = 'none';
    el.style.visibility = 'hidden';
    if (opts.instant) {
      finishRemove();
      return;
    }
    var reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      finishRemove();
      return;
    }
    el.style.willChange = 'opacity';
    if (innerDlg) innerDlg.style.willChange = 'transform, opacity';
    // Local timer bound to this closing element so a rapid reopen can never orphan it.
    setTimeout(finishRemove, 200);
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
    opts = opts || {};
    var prevTrigger = opts.instant ? shopModalTriggerEl : (document.activeElement && document.activeElement !== document.body ? document.activeElement : null);
    closeShopModal({ instant: true, skipFocusReturn: true });
    shopModalTriggerEl = prevTrigger;
    item = item || {};
    pageCfg = pageCfg || (S && S.shop) || DEFAULT.shop;
    var titleText = item.title || item.label || 'THE SHOP';
    var mediaItems = shopMediaList(item);
    var hasMedia = mediaItems.length > 0;
    var pricingMode = String(item.pricingMode || 'paid').toLowerCase();
    var ribbonText = resolveShopRibbonLabel(item);
    var rawUrl = (pricingMode === 'free' ? ((item.downloadUrl || '').trim() || (item.url || '').trim()) : (item.url || '').trim());
    var primarySafe = rawUrl ? safeShopUrl(rawUrl) : '';
    var primaryHref = primarySafe || '#';
    var hasPrimaryUrl = !!primarySafe;
    var isSerial = pricingMode === 'serial';
    var showPrimaryBtn = !item.hidePrimaryBtn && (isSerial || !!(item.ctaLabel || '').trim() || hasPrimaryUrl || pricingMode === 'free');
    var extraBtns = (Array.isArray(item.buttons) ? item.buttons : []).filter(function (b) {
      return b && ((b.label || '').trim() || (b.url || '').trim());
    });
    var itemLinks = (Array.isArray(item.links) ? item.links : []).filter(function (lk) {
      return lk && ((lk.label || '').trim() || (lk.url || '').trim());
    });

    var back = h('div', {
      class: 'shop-modal-back open' + (hasMedia ? '' : ' no-media'),
      role: 'presentation',
      'data-modal-mode': editing ? 'preview' : 'modal'
    });
    var dlg = h('div', {
      class: 'shop-modal' + (hasMedia ? '' : ' no-media'),
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': titleText
    });
    applyShopModalThemeAndScale(back, dlg, item, pageCfg);

    var closeBtn = h('button', {
      class: 'shop-modal-close',
      type: 'button',
      'aria-label': 'Close',
      onclick: function () { closeShopModal(); }
    }, icon('close', 20));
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
        media.style.objectFit = 'contain';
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
          var imEl = imgEl(m.src);
          imEl.decoding = 'async';
          imEl.loading = 'eager';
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
        // All gallery images are preloaded once when the modal opens for instant slide switching.
        slides.forEach(function (sl, j) {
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

        var swX = 0, swY = 0, swOn = false;
        stage.addEventListener('pointerdown', function (e) {
          if (e.pointerType === 'mouse') return;
          swX = e.clientX; swY = e.clientY; swOn = true;
        });
        stage.addEventListener('pointerup', function (e) {
          if (!swOn) return;
          swOn = false;
          var dx = e.clientX - swX, dy = e.clientY - swY;
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
            triggerStageHint();
            showSlide(idx + (dx < 0 ? 1 : -1));
          } else if (Math.abs(dx) < 14 && Math.abs(dy) < 14) {
            if (!e.target || !e.target.closest || !e.target.closest('video, iframe, button, a')) {
              triggerStageHint();
            }
          }
        });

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
    var titleRow = h('div', { class: 'shop-modal-title-row' },
      h('h2', { class: 'shop-modal-title', text: titleText }),
      ribbonText ? (function () {
        var rb = h('span', { class: 'shop-modal-ribbon-badge', text: ribbonText });
        if (hv(item.ribbonBg)) rb.style.setProperty('--ribbon-bg', item.ribbonBg);
        if (hv(item.ribbonFg)) rb.style.setProperty('--ribbon-fg', item.ribbonFg);
        return rb;
      })() : null
    );
    var headMeta = (item.tag || headCountEl)
      ? h('div', { class: 'shop-modal-head-meta' },
          item.tag ? h('span', { class: 'shop-tag', text: item.tag }) : null,
          headCountEl)
      : null;
    var info = h('div', { class: 'shop-modal-info' },
      h('div', { class: 'shop-modal-head-in' },
        titleRow,
        headMeta));

    var slotState = isSerial ? computeSlotStates(item.slots) : null;
    if (item.description || itemLinks.length || isSerial) {
      info.appendChild(h('div', { class: 'shop-modal-rule' }));
    }
    if (item.description) {
      var descEl = h('div', { class: 'shop-modal-desc shop-md' });
      if (window.TestlabsShopMD && window.TestlabsShopMD.renderInto) {
        window.TestlabsShopMD.renderInto(descEl, item.description);
      } else {
        descEl.textContent = item.description;
      }
      info.appendChild(descEl);
    }
    if (itemLinks.length) {
      var linksBox = h('div', { class: 'shop-modal-links' });
      itemLinks.forEach(function (lk) {
        var href = safeShopUrl(lk.url || '') || '#';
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
            toast(href === '#' ? 'Set a valid URL for this link in the editor.' : ('Link destination: ' + href));
          }
        });
        linksBox.appendChild(aEl);
      });
      info.appendChild(linksBox);
    }
    if (isSerial && slotState) {
      var slotsWrap = h('div', { class: 'shop-slots-wrap' },
        h('div', { class: 'shop-slots-head' },
          h('span', { text: 'Serialized Drop' }),
          h('span', { text: slotState.claimedCount + '/' + slotState.total + ' CLAIMED' })
        )
      );
      if (slotState.soldOut) {
        slotsWrap.appendChild(h('div', { class: 'shop-batch-sealed' },
          h('strong', { text: 'BATCH SEALED' }),
          h('span', { text: slotState.total + '/' + slotState.total + ' CLAIMED' })
        ));
      }
      var listEl = h('ul', { class: 'shop-slots-list' });
      slotState.rows.forEach(function (row) {
        var li = h('li', { class: 'shop-slot-row is-' + row.status });
        var main = h('div', { class: 'shop-slot-main' });
        var slotPriceNode = row.price ? h('span', { class: 'shop-slot-price', text: row.price }) : null;
        main.appendChild(h('div', { class: 'shop-slot-top' },
          h('span', { class: 'shop-slot-serial', text: 'UNIT ' + row.serial }),
          slotPriceNode
        ));
        if (row.note) {
          main.appendChild(h('span', { class: 'shop-slot-note', text: row.note }));
        }
        li.appendChild(main);

        var statusCol = h('div', { class: 'shop-slot-status-col' });
        if (row.status === 'claimed') {
          statusCol.appendChild(h('span', { class: 'shop-slot-claimed-badge', text: '◆ CLAIMED' }));
          var handleSpan = h('span', { class: 'shop-slot-buyer' });
          handleSpan.textContent = row.buyerHandle ? ('CLAIMED BY ' + row.buyerHandle) : 'CLAIMED';
          if (row.claimedAt) handleSpan.textContent += ' · ' + row.claimedAt;
          statusCol.appendChild(handleSpan);
        } else if (row.status === 'closed') {
          statusCol.appendChild(h('span', { class: 'shop-slot-action is-closed', 'aria-disabled': 'true', text: 'CLOSED BY LAB' }));
        } else if (row.status === 'locked') {
          statusCol.appendChild(h('span', { class: 'shop-slot-action is-locked', 'aria-disabled': 'true', text: 'LOCKED' }));
          if (row.unlockAfter) {
            statusCol.appendChild(h('span', { class: 'shop-slot-sub', text: 'UNLOCKS AFTER ' + row.unlockAfter }));
          }
        } else {
          statusCol.appendChild(h('span', { class: 'shop-slot-avail-tag', text: 'AVAILABLE' }));
          if (row.whopUrl) {
            statusCol.appendChild(h('a', {
              class: 'shop-slot-action',
              href: row.whopUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              text: 'BUY ' + (row.price || '') + ' ↗'
            }));
          } else {
            statusCol.appendChild(h('span', { class: 'shop-slot-sub', text: 'LINK PENDING' }));
          }
        }
        li.appendChild(statusCol);
        listEl.appendChild(li);
      });
      if (!slotState.rows.length) {
        slotsWrap.appendChild(h('p', { class: 'shop-slot-sub', text: 'Add serial slots in the Shop editor.' }));
      } else {
        slotsWrap.appendChild(listEl);
      }
      info.appendChild(slotsWrap);
    }
    if (!hasMedia && !item.description && !itemLinks.length && !isSerial && !showPrimaryBtn && !extraBtns.length) {
      info.appendChild(h('div', { class: 'shop-modal-rule' }));
      info.appendChild(h('p', { class: 'shop-modal-desc', text: 'Configure a link URL, image, or product details in the visual editor.' }));
    }
    right.appendChild(info);

    function makeModalActionBtn(optsBtn) {
      var safeHref = safeShopUrl(optsBtn.url || '');
      var href = safeHref || '#';
      var st = optsBtn.style || 'accent';
      var cls = 'shop-btn shop-modal-cta' + (st === 'outline' ? ' outline' : (st === 'solid' ? ' solid' : ''));
      if (optsBtn.disabled || !safeHref) {
        return h('button', {
          class: cls + ' is-pending',
          type: 'button',
          disabled: 'disabled',
          text: optsBtn.pendingLabel || 'LINK PENDING'
        });
      }
      var el = h('a', { class: cls, href: href, text: optsBtn.label || 'Open' });
      if (optsBtn.openTarget !== 'same' && /^https?:/i.test(href)) {
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
      }
      if (hv(optsBtn.bg)) el.style.background = optsBtn.bg;
      if (hv(optsBtn.fg)) el.style.color = optsBtn.fg;
      if (hv(optsBtn.border)) el.style.borderColor = optsBtn.border;
      el.addEventListener('click', function (e) {
        if (editing && optsBtn.openTarget === 'same') {
          e.preventDefault();
          toast('Button link: ' + href);
        }
      });
      return el;
    }

    if (showPrimaryBtn || extraBtns.length) {
      var buyBar = h('div', { class: 'shop-modal-buy' });
      if (showPrimaryBtn) {
        if (isSerial && slotState) {
          var activeSlot = slotState.activeSlot;
          if (slotState.soldOut) {
            buyBar.appendChild(makeModalActionBtn({
              disabled: true,
              pendingLabel: 'BATCH SEALED',
              style: item.ctaStyle || 'accent'
            }));
          } else if (activeSlot && activeSlot.whopUrl) {
            var fullSerialLbl = formatSerialCtaLabel(item, activeSlot);
            buyBar.appendChild(makeModalActionBtn({
              label: fullSerialLbl,
              url: activeSlot.whopUrl,
              openTarget: 'newtab',
              style: item.ctaStyle || 'accent'
            }));
          } else if (activeSlot) {
            buyBar.appendChild(makeModalActionBtn({
              disabled: true,
              pendingLabel: 'LINK PENDING (UNIT ' + activeSlot.serial + ')',
              style: item.ctaStyle || 'accent'
            }));
          } else {
            buyBar.appendChild(makeModalActionBtn({
              disabled: true,
              pendingLabel: 'DROP LOCKED',
              style: item.ctaStyle || 'accent'
            }));
          }
        } else {
          buyBar.appendChild(makeModalActionBtn({
            label: (item.ctaLabel || '').trim() || (pricingMode === 'free' ? 'Get Free' : 'Get / Open'),
            pendingLabel: pricingMode === 'free' ? 'DOWNLOAD LINK PENDING' : 'LINK PENDING',
            url: rawUrl,
            openTarget: item.primaryTarget || 'newtab',
            style: item.ctaStyle || 'accent'
          }));
        }
      }
      extraBtns.forEach(function (b) {
        buyBar.appendChild(makeModalActionBtn(b));
      });
      right.appendChild(buyBar);
    }

    grid.appendChild(right);
    dlg.appendChild(grid);
    back.appendChild(dlg);

    back.addEventListener('click', function (e) {
      if (e.target === back) closeShopModal();
    });

    purgeShopModalOverlays(null);
    document.body.appendChild(back);

    shopModalEl = back;
    shopModalCtx = ctxObj;
    syncShopPreviewBtns();

    var reducedOpen = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (opts.instant || reducedOpen) {
      back.classList.add('is-open');
      back.style.willChange = 'auto';
      dlg.style.willChange = 'auto';
    } else {
      back.style.willChange = 'opacity';
      dlg.style.willChange = 'transform, opacity';
      requestAnimationFrame(function () {
        if (!back.isConnected) return;
        back.classList.add('is-open');
        setTimeout(function () {
          if (back.isConnected && !back.classList.contains('is-closing')) {
            back.style.willChange = 'auto';
            dlg.style.willChange = 'auto';
          }
        }, 230);
      });
    }
    if (!opts.instant) {
      try { closeBtn.focus({ preventScroll: true }); } catch (e) {}
    }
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
          label: pgTitle + ' - ' + ((it.title || '').trim() || ('Item ' + (idx + 1)))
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
     label would be invisible, which is exactly the old bug. White + difference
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

  var curTargetKey = null;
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
    var text = t ? (t.label || '') : '';
    var styleKey = t ? (t.style || CURSOR_DEFAULT) : '';
    var nextKey = t ? (styleKey + '|' + text) : '';
    if (curTargetKey === nextKey) return;
    curTargetKey = nextKey;
    paintCursor(t);
    gCur.classList.toggle('big', !!t);
    if (gTxt) {
      if (gTxt.textContent !== text) gTxt.textContent = text;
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
  function syncTickerToggleBtn(bar, btn) {
    if (bar) bar.setAttribute('data-paused', tickerPaused ? 'true' : 'false');
    if (btn) {
      btn.setAttribute('aria-pressed', tickerPaused ? 'true' : 'false');
      btn.setAttribute('aria-label', tickerPaused ? 'Play marquee' : 'Pause marquee');
      btn.setAttribute('title', tickerPaused ? 'Play marquee' : 'Pause marquee');
      btn.textContent = tickerPaused ? 'PLAY' : 'PAUSE';
    }
  }
  function syncAllTickerControls() {
    Array.prototype.forEach.call(document.querySelectorAll('.ld-tick, .gtick'), function (bar) {
      var run = bar.querySelector('.ld-run');
      if (run) run.style.animationPlayState = tickerPaused ? 'paused' : '';
      syncTickerToggleBtn(bar, bar.querySelector('.ld-tick-toggle'));
    });
  }
  function createTickerBar(cls, LD) {
    var track = h('div', { class: 'ld-tick-track', 'aria-hidden': 'true' });
    var run = h('div', { class: 'ld-run' });
    run.textContent = buildTickerLine(LD);
    track.appendChild(run);
    var toggleBtn = h('button', {
      class: 'ld-tick-toggle',
      type: 'button',
      onclick: function () {
        tickerPaused = !tickerPaused;
        syncAllTickerControls();
      }
    });
    var bar = h('div', { class: cls, role: 'region', 'aria-label': 'Scrolling marquee' }, track, toggleBtn);
    setTickerAnimation(run, LD);
    syncTickerToggleBtn(bar, toggleBtn);
    return bar;
  }
  function setTickerAnimation(run, LD) {
    if (!run) return;
    LD = LD || S.landing || DEFAULT.landing;
    var pxs = Math.max(10, Math.min(200, Number(LD.tickerSpeed) || 64));
    run.style.animationDirection = ldFlag(LD, 'tickerReverse', false) ? 'reverse' : 'normal';
    run.style.animationPlayState = tickerPaused ? 'paused' : '';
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
      gTick = createTickerBar('gtick', LD);
      document.body.appendChild(gTick);
    }
    var run = gTick.querySelector('.ld-run');
    if (run && run.textContent !== line) run.textContent = line;
    setTickerAnimation(run, LD);
    syncTickerToggleBtn(gTick, gTick.querySelector('.ld-tick-toggle'));
    document.documentElement.classList.add('has-tick');
  }

  /* one clock and one cursor listener for the whole session */
  var ldTimer = null, ldCursorBound = false, ldVisBound = false;
  function updateClockText() {
    if (document.hidden) return;
    var n = document.querySelector('.ld-clk');
    if (!n) return;
    try { n.textContent = formatGlobalTime(); } catch (e) {}
  }
  function landingBoot() {
    if (!ldTimer) {
      ldTimer = setInterval(updateClockText, 15000);
    }
    if (!ldVisBound) {
      ldVisBound = true;
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) updateClockText();
      });
    }
    if (!ldCursorBound) {
      ldCursorBound = true;
      var hasCurPos = false;
      var curRaf = 0;
      var pendingX = 0;
      var pendingY = 0;
      function flushCursorPos() {
        curRaf = 0;
        if (editing || document.hidden || (!gCur && !gTxt)) return;
        var tf = 'translate3d(' + pendingX + 'px,' + pendingY + 'px,0)';
        if (gCur) {
          gCur.style.transform = tf;
          if (!gCur.classList.contains('is-pos')) gCur.classList.add('is-pos');
        }
        if (gTxt) {
          gTxt.style.transform = tf;
          if (!gTxt.classList.contains('is-pos')) gTxt.classList.add('is-pos');
        }
      }
      function moveCursor(x, y) {
        if (editing || document.hidden) return;
        if (!hasCurPos && x === 0 && y === 0) return;
        hasCurPos = true;
        pendingX = x;
        pendingY = y;
        if (!curRaf) curRaf = requestAnimationFrame(flushCursorPos);
      }
      function hideCursorPos() {
        hasCurPos = false;
        if (curRaf) {
          cancelAnimationFrame(curRaf);
          curRaf = 0;
        }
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
        if (editing || document.hidden || !gCur) return;
        if (!canUseHoverPhysics(e)) return;
        setPointerMode('mouse');
        moveCursor(e.clientX, e.clientY);
      }, { passive: true });
      /* delegated: works for elements the page creates later */
      document.addEventListener('pointerover', function (e) {
        if (editing || document.hidden || !gCur) return;
        if (!canUseHoverPhysics(e)) return;
        setPointerMode('mouse');
        var t = cursorTarget(e.target);
        moveCursor(e.clientX, e.clientY);
        showCursorTarget(t);
      }, { passive: true });
      document.addEventListener('pointerout', function (e) {
        if (editing || document.hidden || !gCur) return;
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
    updateClockText();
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
    var workTitleAnchor = h('span', { class: 'fp-title-anchor' });
    if (editing || !WP.title) {
      workTitleAnchor.textContent = WP.title || 'Selected work';
      if (!WP.title) titleEl.classList.add('ph');
    } else {
      String(WP.title).split('').forEach(function (ch, k) {
        var gi = h('i', { text: ch === ' ' ? '\u00a0' : ch });
        gi.style.setProperty('--i', k);
        workTitleAnchor.appendChild(gi);
      });
    }
    titleEl.appendChild(workTitleAnchor);
    head.appendChild(wrap('screenWork', 0, 'Work screen: title', titleEl));
    head.appendChild(wrap('screenWork', 0, 'Work screen: intro', txtEl('p', 'work-intro', WP.intro, 'A line about the work')));

    renderFeaturedFiles();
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

    var fHeadObj = (pageCfg.fontHead || pageCfg.font) && FONTS[pageCfg.fontHead || pageCfg.font];
    var fBodyObj = (pageCfg.fontBody || pageCfg.font) && FONTS[pageCfg.fontBody || pageCfg.font];
    var fDescObj = (pageCfg.fontDesc || pageCfg.fontBody || pageCfg.font) && FONTS[pageCfg.fontDesc || pageCfg.fontBody || pageCfg.font];
    if (fHeadObj) viewEl.style.setProperty('--sub-font-head', fHeadObj.css);
    else viewEl.style.removeProperty('--sub-font-head');
    if (fBodyObj) viewEl.style.setProperty('--sub-font', fBodyObj.css);
    else viewEl.style.removeProperty('--sub-font');
    if (fDescObj) viewEl.style.setProperty('--sub-font-desc', fDescObj.css);
    else viewEl.style.removeProperty('--sub-font-desc');
    if (pageCfg.maxWidth && Number(pageCfg.maxWidth) > 0) viewEl.style.setProperty('--sub-max-w', Math.max(600, Math.min(1800, Number(pageCfg.maxWidth))) + 'px');
    else viewEl.style.removeProperty('--sub-max-w');
    if (pageCfg.spacing != null && Number(pageCfg.spacing) >= 0) viewEl.style.setProperty('--sub-gap', Math.max(0, Math.min(120, Number(pageCfg.spacing))) + 'px');
    else viewEl.style.removeProperty('--sub-gap');
    viewEl.setAttribute('data-preset', isShop ? 'shop' : normCustomPagePreset(pageCfg.layoutPreset));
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
        h('div', { class: 'cp-preset-host' }),
        h('div', { class: 'projects shop-items' }),
        h('div', { class: 'shop-actions' }),
        h('footer', { class: 'work-foot shop-foot' }));
    }
    if (mainEl.parentNode !== scrollHost) scrollHost.appendChild(mainEl);
    var head = mainEl.querySelector('.shop-head');
    var presetHost = mainEl.querySelector('.cp-preset-host');
    if (!presetHost) {
      presetHost = h('div', { class: 'cp-preset-host' });
      mainEl.insertBefore(presetHost, mainEl.querySelector('.shop-items'));
    }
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
    var subTitleAnchor = h('span', { class: 'fp-title-anchor' });
    if (editing || !pageCfg.title) {
      subTitleAnchor.textContent = pageCfg.title || 'The Shop';
      if (!pageCfg.title) titleEl.classList.add('ph');
    } else {
      String(pageCfg.title).split('').forEach(function (ch, j) {
        var gi = h('i', { text: ch === ' ' ? '\u00a0' : ch });
        gi.style.setProperty('--i', j);
        subTitleAnchor.appendChild(gi);
      });
    }
    titleEl.appendChild(subTitleAnchor);
    head.appendChild(wrap(screenType, 0, 'Page title', titleEl, false, extraSel));
    if (pageCfg.intro || editing) {
      head.appendChild(wrap(screenType, 0, 'Intro', txtEl('p', 'work-intro shop-intro', pageCfg.intro, 'Short intro (optional)'), false, extraSel));
    }

    var presetKind = isShop ? 'blank' : normCustomPagePreset(pageCfg.layoutPreset);
    presetHost.textContent = '';
    if (!isShop && presetKind !== 'blank') {
      var ld = normalizeCustomLayoutData(presetKind, pageCfg.layoutData);
      pageCfg.layoutData = ld;
      presetHost.hidden = false;
      itemsHost.hidden = true;
      var subViewKeyPreset = pageCfg.id;

      function buildPresetMediaCard(src, altTxt, hoverPreset, tiltDeg, showTape, captionText, emptyLabel) {
        if (!src && !editing) return null;
        var card = h('div', {
          class: 'cp-media-card',
          'data-hover-preset': VALID_CARD_HOVER_PRESETS[hoverPreset] ? hoverPreset : 'straighten-3'
        });
        var deg = (typeof tiltDeg === 'number' && isFinite(tiltDeg)) ? tiltDeg : 0;
        card.style.setProperty('--card-rot', deg + 'deg');
        if (showTape) card.appendChild(h('span', { class: 'cp-tape', 'aria-hidden': 'true' }));
        if (src) {
          var im = imgEl(src, { defer: shouldDeferViewMedia(subViewKeyPreset), priority: 'high' });
          if (altTxt) im.alt = altTxt;
          card.appendChild(im);
        } else {
          card.appendChild(h('div', { class: 'cp-empty-slot', text: emptyLabel || 'Upload image in Custom Page panel' }));
        }
        if (captionText) {
          card.appendChild(h('div', { class: 'cp-media-cap', text: captionText }));
        }
        attachCardHoverInteractions(card, card.getAttribute('data-hover-preset'));
        return card;
      }

      if (presetKind === 'about') {
        var aboutWrap = h('div', { class: 'cp-about' });
        var blocksHost = h('div', { class: 'cp-blocks' });
        var abList = Array.isArray(ld.blocks) ? ld.blocks : [];
        abList.forEach(function (blk, bi) {
          if (!blk || (!blk.visible && !editing)) return;
          var bp = normAlign3(blk.boxPos, blk.type === 'media' ? 'center' : 'left');
          var ta = normAlign3(blk.textAlign, 'left');
          var blkEl = h('div', {
            class: 'cp-block cp-block-' + blk.type + (!blk.visible && editing ? ' is-hidden-edit' : ''),
            'data-box-pos': bp,
            'data-ab-id': blk.id || ''
          });
          var inner = h('div', { class: 'cp-block-inner' });
          if (blk.maxWidth && Number(blk.maxWidth) > 0) {
            inner.style.setProperty('--blk-w', Math.max(200, Math.min(1800, Number(blk.maxWidth))) + 'px');
          }
          inner.style.setProperty('--blk-ta', ta);
          if (blk.type === 'heading') {
            var hEl = h('h2', { class: 'cp-block-heading' });
            hEl.textContent = blk.text || (editing ? 'Heading' : '');
            inner.appendChild(hEl);
          } else if (blk.type === 'text') {
            var tEl = h('p', { class: 'cp-block-text' });
            tEl.textContent = blk.text || (editing ? 'Add text in the About panel.' : '');
            inner.appendChild(tEl);
          } else if (blk.type === 'button') {
            var btnWrap = h('div', { class: 'cp-block-btn-wrap' });
            var abAction = blk.action || 'link';
            var abHref = (abAction === 'choose' || abAction === 'work' || abAction === 'network' || abAction === 'shop' || abAction === 'page')
              ? (abAction === 'page' && blk.pageId ? '#' + blk.pageId : (abAction === 'choose' ? '#' : '#' + abAction))
              : safeUrl(blk.url || '#');
            var abBtn = h('a', { class: 'shop-btn cp-block-btn', href: abHref, text: blk.label || 'Button' });
            paintBtn(abBtn, blk);
            wireActionButton(abBtn, blk, LD);
            btnWrap.appendChild(abBtn);
            inner.appendChild(btnWrap);
          } else if (blk.type === 'media') {
            if (blk.mediaKind === 'video' && blk.src) {
              var mUrl = /^https?:|^\//i.test(blk.src) ? blk.src : imgSrc(blk.src);
              var vidEl = h('video', {
                class: 'cp-block-media-video',
                src: mUrl,
                playsinline: '',
                loop: '',
                muted: '',
                autoplay: '',
                preload: 'metadata'
              });
              if (blk.controls) vidEl.setAttribute('controls', '');
              var vidCard = h('div', { class: 'cp-media-card' }, vidEl);
              if (blk.caption) vidCard.appendChild(h('div', { class: 'cp-media-cap', text: blk.caption }));
              inner.appendChild(vidCard);
            } else {
              var abCard = buildPresetMediaCard(
                blk.src,
                blk.alt || blk.caption || '',
                blk.hoverPreset || 'straighten-3',
                blk.tiltDeg || 0,
                !!blk.tape,
                blk.caption || '',
                'Image block ' + (bi + 1) + ' (upload in About panel)'
              );
              if (abCard) inner.appendChild(abCard);
            }
          } else if (blk.type === 'stamp') {
            var stRefW = 980;
            var stPx = Math.round(clampNum(blk.sizePx, 200, 60, 520));
            var stOxPx = Number(blk.offsetX) || 0;
            var stOyPx = Number(blk.offsetY) || 0;
            var stPct = (blk.sizePct !== undefined && isFinite(Number(blk.sizePct)))
              ? clampNum(blk.sizePct, 20.4, 4, 80)
              : clampNum((stPx / stRefW) * 100, 20.4, 4, 80);
            var stOxPct = (blk.offsetXPct !== undefined && isFinite(Number(blk.offsetXPct)))
              ? clampNum(blk.offsetXPct, 0, -50, 50)
              : clampNum((stOxPx / stRefW) * 100, 0, -50, 50);
            var stOyPct = (blk.offsetYPct !== undefined && isFinite(Number(blk.offsetYPct)))
              ? clampNum(blk.offsetYPct, 0, -40, 40)
              : clampNum((stOyPx / stRefW) * 100, 0, -40, 40);
            var stBlock = h('div', { class: 'cp-stamp-block' });
            stBlock.style.setProperty('--stamp-ox', stOxPx + 'px');
            stBlock.style.setProperty('--stamp-oy', stOyPx + 'px');
            stBlock.style.setProperty('--stamp-ox-cqi', stOxPct.toFixed(2) + 'cqi');
            stBlock.style.setProperty('--stamp-oy-cqi', stOyPct.toFixed(2) + 'cqi');
            stBlock.style.setProperty('--stamp-w', stPx + 'px');
            stBlock.style.setProperty('--stamp-w-cqi', stPct.toFixed(2) + 'cqi');
            stBlock.style.setProperty('--stamp-rot', (Number(blk.tiltDeg) || 0) + 'deg');
            if (blk.heading) {
              stBlock.appendChild(h('h3', { class: 'cp-stamp-heading', text: blk.heading }));
            }
            if (blk.src) {
              var stFrame = h('div', {
                class: 'cp-stamp-frame has-img'
                  + (blk.circle === false ? ' is-square' : '')
                  + (blk.bordered === false ? ' is-borderless' : '')
                  + (blk.shadow === false ? ' is-flat' : '')
              });
              var stImg = imgEl(blk.src, { defer: shouldDeferViewMedia(subViewKeyPreset), priority: 'high' });
              stImg.alt = blk.alt || blk.heading || 'Brand Stamp';
              stFrame.appendChild(stImg);
              stBlock.appendChild(stFrame);
            } else if (editing) {
              var stEmpty = h('div', {
                class: 'cp-stamp-empty' + (blk.circle === false ? ' is-square' : ''),
                text: 'Upload Brand Stamp'
              });
              if (blk.circle === false) stEmpty.style.borderRadius = '0';
              stBlock.appendChild(stEmpty);
            }
            inner.appendChild(stBlock);
          }
          blkEl.appendChild(inner);
          blocksHost.appendChild(wrap('aboutBlock', bi, aboutBlockLabel(blk), blkEl, false, { pageId: pageCfg.id, id: blk.id }));
        });
        aboutWrap.appendChild(blocksHost);
        if (ld.showFileIndex === true) {
          var aboutIndexEl = buildNetworkIndex(shouldDeferViewMedia(subViewKeyPreset), resolvePageFileIndex(pageCfg));
          if (aboutIndexEl) aboutWrap.appendChild(wrap(screenType, 0, 'File index', aboutIndexEl, false, extraSel));
        }
        presetHost.appendChild(aboutWrap);
      } else if (presetKind === 'split') {
        var splitCard = buildPresetMediaCard(
          ld.image,
          ld.imageCaption || ld.headline || '',
          ld.hoverPreset || 'straighten-3',
          0,
          false,
          ld.imageCaption || '',
          'Split visual image'
        );
        var textCol = h('div', { class: 'cp-split-text' });
        if (ld.headline || editing) {
          textCol.appendChild(h('h2', { class: 'cp-split-headline', text: ld.headline || 'Headline' }));
        }
        if (ld.bodyText || editing) {
          var spBody = h('p', { class: 'cp-split-body' });
          spBody.textContent = ld.bodyText || '';
          textCol.appendChild(spBody);
        }
        if (ld.ctaLabel && ld.ctaUrl) {
          var spUrl = safeUrl(ld.ctaUrl);
          var spCta = h('a', { class: 'shop-btn', href: spUrl, text: ld.ctaLabel });
          if (/^https?:/i.test(spUrl)) { spCta.target = '_blank'; spCta.rel = 'noopener noreferrer'; }
          if (editing) spCta.addEventListener('click', function (e) { e.preventDefault(); });
          textCol.appendChild(spCta);
        }
        var splitEl = h('div', { class: 'cp-split', 'data-side': ld.visualSide === 'right' ? 'right' : 'left' },
          h('div', { class: 'cp-split-visual' }, splitCard || (editing ? h('div', { class: 'cp-empty-slot', text: 'Split visual image' }) : null)),
          textCol
        );
        presetHost.appendChild(wrap(screenType, 0, 'Split Editorial', splitEl, false, extraSel));
      } else if (presetKind === 'gallery') {
        var galEl = h('div', { class: 'cp-gallery' });
        (ld.blocks || []).forEach(function (blk, bi) {
          if (!blk) return;
          var tilt = ld.tiltEnabled ? (typeof blk.tiltDeg === 'number' ? blk.tiltDeg : (bi % 2 === 0 ? -1.5 : 1.5)) : 0;
          var gc = buildPresetMediaCard(
            blk.image,
            blk.caption || '',
            ld.hoverPreset || 'straighten-3',
            tilt,
            false,
            blk.caption || '',
            'Gallery image ' + (bi + 1)
          );
          if (gc) galEl.appendChild(h('div', { class: 'cp-gallery-item' }, gc));
        });
        presetHost.appendChild(wrap(screenType, 0, 'Gallery Stack', galEl, false, extraSel));
      }
      itemsHost.hidden = true;
    } else {
      if (isShop) {
        var shopCols = Number(pageCfg.gridCols) === 2 ? 2 : 3;
        viewEl.style.setProperty('--shop-cols', String(shopCols));
        itemsHost.setAttribute('data-shop-cols', String(shopCols));
        fetchRemoteSlotsIfNeeded(pageCfg);
      }

      presetHost.hidden = true;
      itemsHost.hidden = false;
      itemsHost.textContent = '';
    }

    var skipGridItems = !isShop && presetKind !== 'blank';
    var items = skipGridItems ? [] : (pageCfg.items || []);
    items.forEach(function (it, k) {
      if (!it) return;
      var card = h('article', { class: 'shop-card' + (it.draft ? ' is-draft' : '') });
      if (hv(it.bg)) card.style.background = it.bg;
      if (hv(it.fg)) card.style.color = it.fg;
      if (hv(it.border)) card.style.borderColor = it.border;

      var subViewKey = isShop ? 'shop' : pageCfg.id;
      var cover = it.image || firstPicture(it);
      var ribbonText = isShop ? resolveShopRibbonLabel(it) : '';
      var isSerialCard = isShop && it.pricingMode === 'serial' && Array.isArray(it.slots) && it.slots.length > 0;
      var cardSlotState = isSerialCard ? computeSlotStates(it.slots) : null;

      if (cover || isShop) {
        var mediaClip = h('div', { class: 'shop-card__media-clip' });
        if (hv(it.border)) mediaClip.style.borderBottomColor = it.border;
        if (ribbonText) {
          var ribBg = hv(it.ribbonBg) ? it.ribbonBg : '#d9d9d9';
          var ribFg = hv(it.ribbonFg) ? it.ribbonFg : '#0e0e0e';
          var ribbon = h('span', {
            class: 'shop-ribbon' + (ribBg.toLowerCase() === '#df3649' ? ' is-accent' : ''),
            text: ribbonText
          });
          ribbon.style.setProperty('--ribbon-bg', ribBg);
          ribbon.style.setProperty('--ribbon-fg', ribFg);
          mediaClip.appendChild(ribbon);
        }
        if (cover) {
          var cImg = imgEl(cover, { defer: shouldDeferViewMedia(subViewKey), priority: shouldDeferViewMedia(subViewKey) ? 'low' : 'high' });
          if (it.w > 0 && it.h > 0) {
            cImg.setAttribute('width', String(it.w));
            cImg.setAttribute('height', String(it.h));
          } else {
            cImg.addEventListener('load', function () {
              if (cImg.naturalWidth > 0 && cImg.naturalHeight > 0 && !cImg.hasAttribute('width')) {
                cImg.setAttribute('width', String(cImg.naturalWidth));
                cImg.setAttribute('height', String(cImg.naturalHeight));
              }
            }, { once: true });
          }
          mediaClip.appendChild(cImg);
        } else {
          mediaClip.appendChild(h('div', { class: 'shop-card-placeholder' },
            h('strong', { text: it.title || 'Product' }),
            h('span', { text: it.draft ? 'Editable draft slot' : 'Upload artwork in Shop editor' })
          ));
        }
        card.appendChild(mediaClip);
      }

      var cardBody = h('div', { class: 'shop-card-body' });
      var cTitle = makeHopTitle('h2', 'shop-card-title', it.title || 'Untitled item');
      var topBadgeEl = null;
      if (cardSlotState) {
        topBadgeEl = h('span', {
          class: 'shop-card-ribbon-meta' + (cardSlotState.soldOut ? ' is-soldout' : ''),
          text: cardSlotState.soldOut ? 'SOLD OUT' : (cardSlotState.claimedCount + '/' + cardSlotState.total + ' CLAIMED')
        });
      } else if (isShop && it.pricingMode === 'free') {
        topBadgeEl = h('span', { class: 'shop-card-ribbon-meta is-free', text: 'FREE' });
        if (hv(it.ribbonBg)) topBadgeEl.style.setProperty('--ribbon-bg', it.ribbonBg);
        if (hv(it.ribbonFg)) topBadgeEl.style.setProperty('--ribbon-fg', it.ribbonFg);
      } else if (isShop && it.draft) {
        topBadgeEl = h('span', { class: 'shop-card-ribbon-meta', text: (ribbonText || 'SOON').toUpperCase() });
      }
      cardBody.appendChild(h('div', { class: 'shop-card-foot-top' }, cTitle, topBadgeEl));
      if (it.tag) {
        cardBody.appendChild(h('div', { class: 'shop-card-foot-sub' },
          h('span', { class: 'shop-tag', text: it.tag })
        ));
      }

      var rawUrl = (it.pricingMode === 'free' ? ((it.downloadUrl || '').trim() || (it.url || '').trim()) : (it.url || '').trim());
      var rawLink = safeShopUrl(rawUrl) || '#';
      var openNewTab = it.openTarget === 'newtab';
      if (it.ctaLabel) {
        var ctaEl;
        if (openNewTab && rawLink !== '#') {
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
          if (openNewTab && rawLink !== '#' && /^https?:/i.test(rawLink)) {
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

    if (editing && !skipGridItems) {
      itemsHost.appendChild(h('button', {
        class: 'addb shop-add-item', type: 'button', text: '+ Add card / product',
        onclick: function () {
          if (!Array.isArray(pageCfg.items)) pageCfg.items = [];
          pageCfg.items.push({
            id: uid(), title: 'New item', tag: '01', description: '', image: '', url: '', downloadUrl: '', ctaLabel: '',
            openTarget: 'panel', pricingMode: 'paid', ribbonLabel: '', ribbonBg: '#d9d9d9', ribbonFg: '#0e0e0e', slots: [],
            bg: '#181818', fg: '#d9d9d9', border: '#d9d9d9'
          });
          if (isShop) pageCfg.products = pageCfg.items;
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
    var shopCfg = S.shop || DEFAULT.shop;
    if (viewEl) renderSubPage(viewEl, shopCfg, { kind: 'shop' });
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
      var coverImg = imgEl(it.image, { defer: deferWork, priority: deferWork ? 'low' : (i < 3 ? 'high' : 'auto') });
      attachIntrinsicDims(coverImg, it);
      media.appendChild(coverImg);
    } else {
      var phNum = (i + 1 < 10 ? '0' : '') + (i + 1);
      media.appendChild(h('span', { class: 'project-placeholder' },
        h('span', { class: 'project-placeholder-num', text: phNum }),
        h('span', { class: 'project-placeholder-label', text: (it.draft || it.hidden) ? 'Editable draft' : 'No picture or video' })
      ));
    }

    var hoverPreset = projectHoverPreset(it);
    var cardRot = projectTiltDeg(it);
    var straightenTarget = cardRot < 0 ? Math.min(0, Math.round((cardRot + 3) * 10) / 10) : Math.max(0, Math.round((cardRot - 3) * 10) / 10);
    var card = h('div', {
      class: 'project' + ((it.draft || it.hidden) ? ' is-draft' : ''),
      'data-hover-preset': hoverPreset
    }, media);
    card.setAttribute('data-pi', i);
    card.style.setProperty('--card-rot', cardRot + 'deg');
    card.style.setProperty('--hover-rot-delta', straightenTarget + 'deg');
    var pc = it.colors || {};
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
        (it.title || '').split('').forEach(function (ch, k) {
          var gi = h('i', { text: ch === ' ' ? '\u00a0' : ch });
          gi.style.setProperty('--i', k);
          ttl.appendChild(gi);
        });
      }
      var metaEl = null;
      if (it.meta) {
        metaEl = h('span', { class: 'project-meta', text: it.meta });
      }
      applyPaperTintStyles(card, pc, media, ttl, metaEl);
      function makeOutBox(arr, slotName) {
        if (!arr.length) return null;
        var box = h('span', { class: 'project-card-btns is-' + slotName });
        var al = arr[0] && (arr[0].align === 'center' || arr[0].align === 'right') ? arr[0].align : 'left';
        box.setAttribute('data-align', al);
        arr.forEach(function (b) { box.appendChild(buildOutsideCardBtn(b)); });
        return box;
      }
      var draftBadge = (it.draft || it.hidden) ? h('span', { class: 'project-draft-badge', text: 'Draft' }) : null;
      var bodySpan = h('span', {
        class: 'project-body' + (outGroups['beside-text'].length ? ' has-side-btns' : '')
      },
        draftBadge,
        makeOutBox(outGroups['above-text'], 'above-text'),
        ttl,
        metaEl,
        makeOutBox(outGroups['beside-text'], 'beside-text'),
        makeOutBox(outGroups['below-text'], 'below-text'));
      card.appendChild(bodySpan);
    } else {
      applyPaperTintStyles(card, pc, media, null, null);
    }
    attachCardHoverInteractions(card, hoverPreset);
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
  function activeWorkModalScale() {
    var WP = (S && S.workPage) || DEFAULT.workPage;
    var vw = window.innerWidth || 1280;
    var isCoarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var pct;
    if (vw <= 760) pct = WP.modalScalePhone;
    else if (vw <= 1080 || (vw <= 1220 && isCoarse)) pct = WP.modalScaleTablet;
    else pct = WP.modalScaleDesk;
    return clampModalScalePct(pct, 60, 160) / 100;
  }
  function syncOpenProjectModal() {
    if (ptInst && ptInst.isOpen()) {
      ptInst.settle(false);
    }
  }
  function ptApi() {
    if (!window.ProjectTransition) {
      if (!ptWarned) {
        ptWarned = true;
        toast('project-transition.js is missing. Upload it for the smooth project transition.');
      }
      return null;
    }
    if (!ptInst) {
      ptInst = window.ProjectTransition.create({
        maxWidth: 760,
        duration: 460,
        getMotionStyle: function () { return normTransitionStyle(S.layout && S.layout.transitionStyle); },
        getPhoneAnim: function () { return normPhoneProjectAnim(S.layout && S.layout.phoneProjectAnim); },
        getModalScale: activeWorkModalScale,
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
          toast('That file is ' + Math.round(f.size / 1048576) + ' MB. The limit is ' + VIDEO_MAX_MB + ' MB. Paste a Google Drive or video link for anything bigger.');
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
    var emptyText = wantVideo ? 'No videos on the site yet.' : 'No pictures on the site yet. Add one first.';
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
        vmsg.textContent = 'Video ready. Press Add video to put it in the gallery';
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
        vmsg.textContent = 'Video ready. Press Add video to put it in the gallery';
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

  function captureScrollPositions() {
    var savedScroll = [];
    var targets = [
      document.getElementById('view-choose'),
      document.querySelector('#view-choose > .view-scroll'),
      document.querySelector('#view-work > .view-scroll'),
      document.querySelector('#view-network > .view-scroll'),
      document.querySelector('#view-shop > .view-scroll'),
      document.getElementById('home-showcase')
    ];
    Array.prototype.forEach.call(document.querySelectorAll('section.view[id^="view-page-"] > .view-scroll'), function (el) {
      targets.push(el);
    });
    targets.forEach(function (el) {
      if (!el) return;
      var y = el.scrollTop || 0;
      if (y > 0) {
        savedScroll.push({ id: el.id || '', parentId: (el.parentNode && el.parentNode.id) || '', isViewScroll: el.classList && el.classList.contains('view-scroll'), y: y });
      }
    });
    return savedScroll;
  }
  function restoreScrollPositions(savedScroll, doResize) {
    if (!savedScroll || !savedScroll.length) return;
    savedScroll.forEach(function (entry) {
      var el = null;
      if (entry.id) el = document.getElementById(entry.id);
      else if (entry.parentId && entry.isViewScroll) {
        var par = document.getElementById(entry.parentId);
        if (par) el = par.querySelector(':scope > .view-scroll');
      }
      if (!el) return;
      var needsScroll = Math.abs((el.scrollTop || 0) - entry.y) > 1;
      if (needsScroll) {
        el.scrollTop = entry.y;
      }
      if (el.__lenis && typeof el.__lenis.scrollTo === 'function') {
        try {
          if (doResize && typeof el.__lenis.resize === 'function') {
            el.__lenis.resize();
          }
          if (needsScroll) {
            el.__lenis.scrollTo(entry.y, { immediate: true, force: true });
          }
        } catch (err) {}
      }
    });
  }

  function render() {
    var savedScroll = captureScrollPositions();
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
      var fullW = isNetBtnFullWidth(b);
      if (fullW) be.classList.add('is-full');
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
          S.buttons.push({ id: uid(), type: 'link', label: 'New button', url: 'https://', handle: '', description: '', showArrow: true, fullWidth: false, style: 'normal', bg: '', fg: '' });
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
        if (!S.footer) fp.textContent = '\u00a0';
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
    renderAllFloatingLayers();
    syncOpenShopModal();
    syncPhoneTriggerUI();
    if (editing) renderScreenSwitcher();
    if (ptInst && ptInst.isOpen()) {
      ptInst.refresh(ptProjects());
    }
    if (savedScroll.length) {
      restoreScrollPositions(savedScroll, false);
      requestAnimationFrame(function () { restoreScrollPositions(savedScroll, true); });
    }
  }

  /* ---------- Phase 2: Reusable Hover Palette System ---------- */
  var FP_PAGES = [
    ['home-s1', 'Home: Screen 1 (Hero)'],
    ['home-s2', 'Home: Screen 2 (Doors)'],
    ['home-s3', 'Home: Screen 3 (Secret Cards)'],
    ['work', 'Work'],
    ['network', 'Network'],
    ['shop', 'Shop'],
    ['about', 'About']
  ];
  function getFloatingPagesList() {
    var out = FP_PAGES.slice();
    (Array.isArray(S && S.customPages) ? S.customPages : []).forEach(function (pg) {
      if (!pg || !pg.id) return;
      if (pg.id === 'about') return;
      out.push([pg.id, 'Page: ' + (pg.title || pg.id)]);
    });
    return out;
  }
  var FP_PRESETS = [
    ['straighten-3', 'Straighten 3 deg'],
    ['zoom-in', 'Zoom In'],
    ['lift', 'Lift'],
    ['tilt-3d', 'Tilt 3D (mouse only)'],
    ['press-reset', 'Press Reset'],
    ['none', 'None (static)']
  ];
  var fpPreviewId = '';
  var fpResizeObservers = [];
  var fpInspectorSync = null;

  function floatingRefWidth(pageKey, anchor) {
    if (anchor === 'title') return 320;
    if (anchor === 'block') return 1120;
    if (pageKey === 'home-s1' || pageKey === 'home-s2' || pageKey === 'home-s3' || pageKey === 'about') return 1440;
    return 1120;
  }
  function floatingPosBounds(anchor) {
    if (anchor === 'title' || anchor === 'block') {
      return { minX: -50, maxX: 150, minY: -50, maxY: 150 };
    }
    return { minX: 0, maxX: 100, minY: 0, maxY: 100 };
  }
  function normalizeFloatingItem(raw) {
    var src = (raw && typeof raw === 'object') ? raw : {};
    var validPresets = { 'straighten-3': 1, 'zoom-in': 1, lift: 1, 'tilt-3d': 1, 'press-reset': 1, none: 1 };
    var rawPage = String(src.page || 'home-s1').trim();
    if (rawPage === 'home') rawPage = 'home-s1';
    var page = rawPage || 'home-s1';
    var rawAnchor = String(src.anchor || src.pinMode || 'section').trim();
    var anchor = (rawAnchor === 'title' || rawAnchor === 'block') ? rawAnchor : 'section';
    var anchorId = (anchor === 'block' && typeof src.anchorId === 'string') ? src.anchorId.trim() : '';
    if (anchor === 'block' && !anchorId) anchor = 'section';
    var pinMode = anchor;
    var preset = validPresets[src.hoverPreset] ? src.hoverPreset : 'straighten-3';
    var bounds = floatingPosBounds(anchor);
    var refW = floatingRefWidth(page, anchor);
    var widthPx = Math.round(clampNum(src.widthPx, 220, 40, 900));
    var rawWPct = Number(src.widthPct);
    var maxWPct = (anchor === 'title') ? 160 : 85;
    var widthPct = (src.widthPct !== undefined && isFinite(rawWPct) && rawWPct > 0)
      ? Math.round(clampNum(rawWPct, 18, 2, maxWPct) * 10) / 10
      : Math.round(clampNum((widthPx / refW) * 100, 15.3, 2, maxWPct) * 10) / 10;
    return {
      id: (typeof src.id === 'string' && src.id.trim()) ? src.id.trim() : uid(),
      page: page,
      pinMode: pinMode,
      anchor: anchor,
      anchorId: anchorId,
      src: typeof src.src === 'string' ? src.src.trim() : '',
      alt: typeof src.alt === 'string' ? src.alt : 'Floating artifact',
      w: Math.max(0, Math.round(Number(src.w) || 0)),
      h: Math.max(0, Math.round(Number(src.h) || 0)),
      xPct: clampNum(src.xPct, 72, bounds.minX, bounds.maxX),
      yPct: clampNum(src.yPct, 28, bounds.minY, bounds.maxY),
      widthPx: widthPx,
      widthPct: widthPct,
      restRotateDeg: clampNum(src.restRotateDeg, -4, -45, 45),
      hoverPreset: preset,
      zIndex: Math.round(clampNum(src.zIndex, 4, 0, 30)),
      showTape: src.showTape !== false,
      border1px: src.border1px !== false,
      hardShadow: src.hardShadow !== false,
      isCircle: src.isCircle === true,
      visible: src.visible !== false
    };
  }
  function normalizeFloatingItemInPlace(raw) {
    if (!raw || typeof raw !== 'object') return normalizeFloatingItem(raw);
    var norm = normalizeFloatingItem(raw);
    raw.id = norm.id;
    raw.page = norm.page;
    raw.pinMode = norm.pinMode;
    raw.anchor = norm.anchor;
    raw.anchorId = norm.anchorId;
    raw.src = norm.src;
    raw.alt = norm.alt;
    raw.w = norm.w;
    raw.h = norm.h;
    raw.xPct = norm.xPct;
    raw.yPct = norm.yPct;
    raw.widthPx = norm.widthPx;
    raw.widthPct = norm.widthPct;
    raw.restRotateDeg = norm.restRotateDeg;
    raw.hoverPreset = norm.hoverPreset;
    raw.zIndex = norm.zIndex;
    raw.showTape = norm.showTape;
    raw.border1px = norm.border1px;
    raw.hardShadow = norm.hardShadow;
    raw.isCircle = norm.isCircle;
    raw.visible = norm.visible;
    return raw;
  }
  function ensureFloatingItems() {
    if (!Array.isArray(S.floatingItems)) S.floatingItems = [];
    return S.floatingItems;
  }
  function findFloatingItemIndex(id) {
    if (!id) return -1;
    var list = ensureFloatingItems();
    for (var k = 0; k < list.length; k++) {
      if (list[k] && list[k].id === id) return k;
    }
    return -1;
  }
  function findFloatingItem(id) {
    var k = findFloatingItemIndex(id);
    return k >= 0 ? ensureFloatingItems()[k] : null;
  }
  function removeFloatingItemById(id) {
    if (!id) return false;
    var list = ensureFloatingItems();
    var k = findFloatingItemIndex(id);
    if (k < 0) return false;
    list.splice(k, 1);
    if (fpPreviewId === id) fpPreviewId = '';
    if (fpInspectorSync && fpInspectorSync.id === id) fpInspectorSync = null;
    var domEl = document.querySelector('.fp-item[data-fp-id="' + id + '"]');
    if (domEl) domEl.remove();
    return true;
  }
  function floatingHoverDelta(rotDeg) {
    var r = Number(rotDeg) || 0;
    if (r === 0) return 0;
    var step = Math.min(3, Math.abs(r));
    return r > 0 ? -step : step;
  }
  function findAboutCustomPage() {
    return (Array.isArray(S && S.customPages) ? S.customPages : []).find(function (pg) {
      return pg && (pg.layoutPreset === 'about' || /^about$/i.test(String(pg.title || '').trim()));
    }) || null;
  }
  function floatingViewForPage(pageKey) {
    if (pageKey === 'about') {
      var customAbout = findAboutCustomPage();
      if (customAbout) return document.getElementById('view-' + customAbout.id);
    }
    return document.getElementById('view-' + pageKey);
  }
  function floatingHostForPage(pageKey, anchor, anchorId) {
    if (pageKey === 'home') pageKey = 'home-s1';
    if (pageKey === 'home-s1') {
      var s1 = document.getElementById('home-screen-1');
      if (anchor === 'title' && s1) {
        return s1.querySelector('.ld-hero-title') || s1.querySelector('.ld-hero') || s1.querySelector('.hs1-inner');
      }
      if (anchor === 'block' && anchorId && s1) {
        var hbEl = s1.querySelector('.hs1-block[data-hb-id="' + anchorId + '"]');
        if (hbEl) return hbEl.querySelector('.hs1-reveal, .hs1-style-text, .hs1-media') || hbEl;
      }
      return document.querySelector('#home-screen-1 .hs1-inner') || s1 || document.querySelector('#view-choose .ld-hero-band');
    }
    if (pageKey === 'home-s2') {
      return document.querySelector('#home-screen-2 .ld-s2-pull-wrap') || document.getElementById('home-screen-2') || document.querySelector('#view-choose .ld-screen2');
    }
    if (pageKey === 'home-s3') {
      return document.getElementById('home-showcase') || document.querySelector('#view-choose .ld-screen3');
    }
    var v = floatingViewForPage(pageKey);
    if (!v) return null;
    if (anchor === 'title') {
      var tAnchor = v.querySelector('.fp-title-anchor');
      if (tAnchor) return tAnchor;
    }
    if (anchor === 'block' && anchorId) {
      var abEl = v.querySelector('.cp-block[data-ab-id="' + anchorId + '"]');
      if (abEl) return abEl.querySelector('.cp-block-inner') || abEl;
    }
    return v.querySelector('.shop-page') || v.querySelector('.work-page') || v.querySelector('.col') || v.querySelector(':scope > .view-scroll') || v;
  }
  function getFloatingAnchorOptions(pageKey) {
    var opts = [['section', 'Section (content frame)']];
    if (pageKey === 'home' || pageKey === 'home-s1') {
      opts.push(['title', 'Hero headline']);
      var hbList = (S && S.landing && Array.isArray(S.landing.homeBlocks)) ? S.landing.homeBlocks : [];
      hbList.forEach(function (blk) {
        if (!blk || !blk.id) return;
        var rawTxt = (blk.text || blk.heading || blk.caption || '').trim().replace(/\s+/g, ' ');
        if (!rawTxt) return;
        opts.push(['block:' + blk.id, 'Block: ' + rawTxt.slice(0, 34)]);
      });
      return opts;
    }
    var v = floatingViewForPage(pageKey);
    if (v && v.querySelector('.fp-title-anchor')) {
      opts.push(['title', 'Page title']);
    }
    var targetPg = null;
    if (pageKey === 'about') targetPg = findAboutCustomPage();
    else targetPg = (Array.isArray(S && S.customPages) ? S.customPages : []).find(function (pg) { return pg && pg.id === pageKey; }) || null;
    var abList = (targetPg && targetPg.layoutData && Array.isArray(targetPg.layoutData.blocks)) ? targetPg.layoutData.blocks : [];
    abList.forEach(function (blk) {
      if (!blk || !blk.id || blk.type === 'stamp') return;
      var rawTxt = (blk.text || blk.heading || blk.label || blk.caption || blk.type || '').trim().replace(/\s+/g, ' ');
      if (!rawTxt) return;
      opts.push(['block:' + blk.id, 'Block: ' + rawTxt.slice(0, 34)]);
    });
    return opts;
  }
  function syncFloatingLayerHeight(layer, host) {
    if (!layer || !host) return;
    if (layer.style.height) layer.style.height = '';
  }
  function resetCardTiltStyles(card) {
    if (!card) return;
    card.style.removeProperty('--tilt-x');
    card.style.removeProperty('--tilt-y');
    card.style.removeProperty('transform');
    card.style.removeProperty('perspective');
    card.style.removeProperty('will-change');
    card.classList.remove('is-interacting');
    card.classList.remove('is-tapped');
  }
  function syncFloatingDomEl(itemId) {
    var it = findFloatingItem(itemId);
    if (!it) return;
    var wrapEl = document.querySelector('.fp-item[data-fp-id="' + itemId + '"]');
    if (!wrapEl) return;
    wrapEl.style.setProperty('--fp-x', it.xPct + '%');
    wrapEl.style.setProperty('--fp-y', it.yPct + '%');
    wrapEl.style.setProperty('--fp-w', it.widthPx + 'px');
    wrapEl.style.setProperty('--fp-w-pct', it.widthPct + '%');
    wrapEl.style.setProperty('--fp-z', String(it.zIndex));
    wrapEl.setAttribute('data-fp-anchor', it.anchor || 'section');
    wrapEl.classList.toggle('is-hidden-edit', !it.visible && editing);
    var card = wrapEl.querySelector('.fp-card');
    if (card) {
      var prevPreset = card.getAttribute('data-hover-preset');
      var nextPreset = it.hoverPreset || 'straighten-3';
      if (prevPreset !== nextPreset) {
        resetCardTiltStyles(card);
        card.setAttribute('data-hover-preset', nextPreset);
        card.setAttribute('tabindex', nextPreset === 'none' && !editing ? '-1' : '0');
      }
      card.style.setProperty('--rest-rot', it.restRotateDeg + 'deg');
      card.style.setProperty('--hover-rot-delta', floatingHoverDelta(it.restRotateDeg) + 'deg');
      card.classList.toggle('is-bordered', it.border1px !== false);
      card.classList.toggle('is-shadowed', it.hardShadow !== false);
      card.classList.toggle('has-tape', it.showTape !== false);
      card.classList.toggle('has-img', !!it.src);
      card.classList.toggle('is-circle', it.isCircle === true);
      card.classList.toggle('is-preview-hover', editing && fpPreviewId === it.id);
      card.setAttribute('aria-label', it.alt || 'Floating artifact');

      var tape = card.querySelector('.fp-tape');
      if (it.showTape !== false && !tape) {
        card.insertBefore(h('span', { class: 'fp-tape', 'aria-hidden': 'true' }), card.firstChild);
      } else if (it.showTape === false && tape) {
        tape.remove();
      }
      var badge = card.querySelector('.fp-hidden-badge');
      if (editing && !it.visible && !badge) {
        card.appendChild(h('span', { class: 'fp-hidden-badge', text: 'HIDDEN' }));
      } else if ((it.visible || !editing) && badge) {
        badge.remove();
      }
      var phSub = card.querySelector('.fp-placeholder span');
      if (phSub) phSub.textContent = nextPreset;
    }
    var handle = wrapEl.querySelector('.fp-drag-handle');
    if (handle) {
      handle.textContent = 'Drag · ' + (it.hoverPreset || 'straighten-3');
      handle.setAttribute('aria-label', 'Drag ' + (it.alt || 'floating item'));
    }
  }
  function probeImageNaturalDims(src, cb) {
    if (!src) return;
    var probe = new Image();
    probe.onload = function () {
      if (probe.naturalWidth > 0 && probe.naturalHeight > 0) {
        cb(probe.naturalWidth, probe.naturalHeight);
      }
    };
    probe.src = /^https?:/i.test(src) ? src : imgSrc(src);
  }
  function cleanupFloatingObservers() {
    fpResizeObservers.forEach(function (ro) {
      try { ro.disconnect(); } catch (e) {}
    });
    fpResizeObservers = [];
  }
  function attachFloatingInteractions(card, itemId) {
    var tiltRect = null;
    var tiltRaf = 0;
    var tiltX = 0;
    var tiltY = 0;
    function currentPreset() {
      var live = findFloatingItem(itemId);
      return (live && live.hoverPreset) || card.getAttribute('data-hover-preset') || 'straighten-3';
    }
    function setInteracting(on) {
      if (on) card.classList.add('is-interacting');
      else card.classList.remove('is-interacting');
    }
    function clearTiltRaf() {
      if (tiltRaf) {
        cancelAnimationFrame(tiltRaf);
        tiltRaf = 0;
      }
    }
    function flushTilt() {
      tiltRaf = 0;
      if (!tiltRect || !tiltRect.width || !tiltRect.height) return;
      var nx = ((tiltX - tiltRect.left) / tiltRect.width) * 2 - 1;
      var ny = ((tiltY - tiltRect.top) / tiltRect.height) * 2 - 1;
      var rx = clampNum(-ny * 8, 0, -8, 8);
      var ry = clampNum(nx * 8, 0, -8, 8);
      card.style.setProperty('--tilt-x', rx.toFixed(2) + 'deg');
      card.style.setProperty('--tilt-y', ry.toFixed(2) + 'deg');
    }
    card.addEventListener('pointerenter', function () {
      var p = currentPreset();
      if (p !== 'none') setInteracting(true);
      if (p === 'tilt-3d') tiltRect = card.getBoundingClientRect();
    }, { passive: true });
    card.addEventListener('focus', function () {
      if (currentPreset() !== 'none') setInteracting(true);
    });
    card.addEventListener('blur', function () {
      setInteracting(false);
    });
    card.addEventListener('transitionend', function () {
      if (!card.matches(':hover') && document.activeElement !== card && !card.classList.contains('is-tapped') && !card.classList.contains('is-preview-hover')) {
        setInteracting(false);
      }
    });
    card.addEventListener('pointercancel', function () {
      clearTiltRaf();
      tiltRect = null;
      resetCardTiltStyles(card);
    });
    card.addEventListener('pointerleave', function () {
      clearTiltRaf();
      tiltRect = null;
      card.style.removeProperty('--tilt-x');
      card.style.removeProperty('--tilt-y');
      if (document.activeElement !== card && !card.classList.contains('is-tapped') && !card.classList.contains('is-preview-hover')) {
        setInteracting(false);
      }
    });
    card.addEventListener('pointermove', function (e) {
      if (currentPreset() !== 'tilt-3d') {
        clearTiltRaf();
        tiltRect = null;
        if (card.style.getPropertyValue('--tilt-x') || card.style.getPropertyValue('--tilt-y')) {
          card.style.removeProperty('--tilt-x');
          card.style.removeProperty('--tilt-y');
        }
        return;
      }
      if (!canUseHoverPhysics(e) || homePrefersReduced()) return;
      if (!tiltRect) tiltRect = card.getBoundingClientRect();
      tiltX = e.clientX;
      tiltY = e.clientY;
      if (!tiltRaf) tiltRaf = requestAnimationFrame(flushTilt);
    }, { passive: true });
    card.addEventListener('click', function (e) {
      if (editing) return;
      var preset = currentPreset();
      if (e.pointerType === 'touch' || root.classList.contains('ptr-touch')) {
        if (preset !== 'none' && preset !== 'tilt-3d') {
          var next = !card.classList.contains('is-tapped');
          card.classList.toggle('is-tapped', next);
          setInteracting(next);
        }
      }
    });
  }
  function attachFloatingDrag(handle, itemEl, layer, itemId) {
    var activePointerId = null;
    var didMove = false;
    var lastClientX = null;
    var lastClientY = null;
    var grabOffX = 0;
    var grabOffY = 0;
    function applyPoint(clientX, clientY) {
      var live = findFloatingItem(itemId);
      if (!live) return false;
      var rect = layer.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      var targetX = clientX - grabOffX;
      var targetY = clientY - grabOffY;
      var b = floatingPosBounds(live.anchor);
      var x = clampNum(((targetX - rect.left) / rect.width) * 100, live.xPct, b.minX, b.maxX);
      var y = clampNum(((targetY - rect.top) / rect.height) * 100, live.yPct, b.minY, b.maxY);
      x = Math.round(x * 2) / 2;
      y = Math.round(y * 2) / 2;
      live.xPct = x;
      live.yPct = y;
      itemEl.style.setProperty('--fp-x', x + '%');
      itemEl.style.setProperty('--fp-y', y + '%');
      if (fpInspectorSync && fpInspectorSync.id === itemId && fpInspectorSync.syncPos) {
        fpInspectorSync.syncPos(x, y);
      }
      return true;
    }
    function finishDrag(e) {
      if (activePointerId === null) return;
      if (e && e.pointerId !== undefined && e.pointerId !== activePointerId) return;
      var capturedId = activePointerId;
      activePointerId = null;
      var finalX = (e && typeof e.clientX === 'number' && (e.clientX !== 0 || e.clientY !== 0)) ? e.clientX : lastClientX;
      var finalY = (e && typeof e.clientY === 'number' && (e.clientX !== 0 || e.clientY !== 0)) ? e.clientY : lastClientY;
      if (didMove && finalX !== null && finalY !== null) {
        applyPoint(finalX, finalY);
      }
      try {
        if (handle.hasPointerCapture && handle.hasPointerCapture(capturedId)) {
          handle.releasePointerCapture(capturedId);
        }
      } catch (err) {}
      lastClientX = null;
      lastClientY = null;
      grabOffX = 0;
      grabOffY = 0;
      var card = itemEl.querySelector('.fp-card');
      if (card) card.classList.remove('is-interacting');
      if (didMove) {
        didMove = false;
        changed();
        pushHist();
        if (fpInspectorSync && fpInspectorSync.id === itemId && fpInspectorSync.syncPos) {
          var after = findFloatingItem(itemId);
          if (after) fpInspectorSync.syncPos(after.xPct, after.yPct);
        }
      }
    }
    handle.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
    });
    handle.addEventListener('pointerdown', function (e) {
      if (!editing) return;
      e.preventDefault();
      e.stopPropagation();
      var liveIdx = findFloatingItemIndex(itemId);
      if (liveIdx < 0) return;
      activePointerId = e.pointerId;
      didMove = false;
      var itemRect = itemEl.getBoundingClientRect();
      grabOffX = e.clientX - (itemRect.left + itemRect.width / 2);
      grabOffY = e.clientY - (itemRect.top + itemRect.height / 2);
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      var card = itemEl.querySelector('.fp-card');
      if (card) card.classList.add('is-interacting');
      try { handle.setPointerCapture(e.pointerId); } catch (err) {}
      var prevId = (sel && sel.t === 'floatingItem') ? (sel.id || (ensureFloatingItems()[sel.i] && ensureFloatingItems()[sel.i].id)) : '';
      if (!sel || sel.t !== 'floatingItem' || prevId !== itemId) {
        sel = { t: 'floatingItem', i: liveIdx, id: itemId };
        Array.prototype.forEach.call(document.querySelectorAll('.fp-item.is-selected'), function (el) {
          el.classList.remove('is-selected');
        });
        itemEl.classList.add('is-selected');
        renderInspector();
      }
    });
    handle.addEventListener('pointermove', function (e) {
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      e.preventDefault();
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      if (applyPoint(e.clientX, e.clientY)) didMove = true;
    });
    handle.addEventListener('pointerup', finishDrag);
    handle.addEventListener('pointercancel', finishDrag);
    handle.addEventListener('lostpointercapture', finishDrag);
  }
  function renderAllFloatingLayers() {
    cleanupFloatingObservers();
    Array.prototype.forEach.call(document.querySelectorAll('.fp-layer'), function (old) {
      old.remove();
    });
    var items = ensureFloatingItems();
    if (!items.length) return;
    var groups = {};
    items.forEach(function (raw, idx) {
      if (!raw || typeof raw !== 'object') return;
      var it = normalizeFloatingItemInPlace(raw);
      items[idx] = it;
      if (!it.visible && !editing) return;
      var gKey = it.page + '|' + (it.anchor || 'section') + '|' + (it.anchorId || '');
      if (!groups[gKey]) groups[gKey] = { page: it.page, anchor: it.anchor || 'section', anchorId: it.anchorId || '', list: [] };
      groups[gKey].list.push({ item: it, idx: idx });
    });
    Object.keys(groups).forEach(function (gKey) {
      var grp = groups[gKey];
      var pageKey = grp.page;
      var host = floatingHostForPage(pageKey, grp.anchor, grp.anchorId);
      if (!host) return;
      if (getComputedStyle(host).position === 'static') {
        host.style.position = 'relative';
      }
      var pageItems = grp.list;
      var layer = h('div', {
        class: 'fp-layer',
        'data-fp-page': pageKey,
        'data-pin-mode': grp.anchor,
        'data-anchor-id': grp.anchorId
      });
      pageItems.forEach(function (entry) {
        var it = entry.item;
        var itemId = it.id;
        var selId = (sel && sel.t === 'floatingItem') ? (sel.id || (items[sel.i] && items[sel.i].id)) : '';
        var isSel = editing && sel && sel.t === 'floatingItem' && selId === itemId;
        var wrapEl = h('div', {
          class: 'fp-item' + (!it.visible && editing ? ' is-hidden-edit' : '') + (isSel ? ' is-selected' : ''),
          'data-fp-id': itemId,
          'data-fp-anchor': it.anchor || 'section'
        });
        wrapEl.style.setProperty('--fp-x', it.xPct + '%');
        wrapEl.style.setProperty('--fp-y', it.yPct + '%');
        wrapEl.style.setProperty('--fp-w', it.widthPx + 'px');
        wrapEl.style.setProperty('--fp-w-pct', it.widthPct + '%');
        wrapEl.style.setProperty('--fp-z', String(it.zIndex));

        var card = h('div', {
          class: 'fp-card'
            + (it.border1px ? ' is-bordered' : '')
            + (it.hardShadow ? ' is-shadowed' : '')
            + (it.showTape ? ' has-tape' : '')
            + (it.src ? ' has-img' : '')
            + (it.isCircle === true ? ' is-circle' : '')
            + (editing && fpPreviewId === itemId ? ' is-preview-hover' : ''),
          'data-hover-preset': it.hoverPreset || 'straighten-3',
          tabindex: it.hoverPreset === 'none' && !editing ? '-1' : '0',
          role: editing ? 'button' : 'img',
          'aria-label': it.alt || 'Floating artifact'
        });
        card.style.setProperty('--rest-rot', it.restRotateDeg + 'deg');
        card.style.setProperty('--hover-rot-delta', floatingHoverDelta(it.restRotateDeg) + 'deg');

        if (it.showTape) {
          card.appendChild(h('span', { class: 'fp-tape', 'aria-hidden': 'true' }));
        }

        var media = h('div', { class: 'fp-media' });
        if (it.src) {
          var img = h('img', {
            src: /^https?:/i.test(it.src) ? it.src : imgSrc(it.src),
            alt: it.alt || '',
            decoding: 'async',
            loading: 'lazy'
          });
          if (it.w > 0 && it.h > 0) {
            img.setAttribute('width', String(it.w));
            img.setAttribute('height', String(it.h));
          }
          img.addEventListener('load', function () {
            var live = findFloatingItem(itemId);
            if (!live) return;
            if (img.naturalWidth > 0 && img.naturalHeight > 0 && (live.w !== img.naturalWidth || live.h !== img.naturalHeight)) {
              live.w = img.naturalWidth;
              live.h = img.naturalHeight;
              img.setAttribute('width', String(live.w));
              img.setAttribute('height', String(live.h));
            }
          });
          media.appendChild(img);
        } else {
          media.appendChild(h('div', { class: 'fp-placeholder' },
            h('strong', { text: 'PLACEHOLDER' }),
            h('span', { text: it.hoverPreset })
          ));
        }
        card.appendChild(media);

        if (editing && !it.visible) {
          card.appendChild(h('span', { class: 'fp-hidden-badge', text: 'HIDDEN' }));
        }
        attachFloatingInteractions(card, itemId);

        if (editing) {
          var handle = h('button', {
            class: 'fp-drag-handle',
            type: 'button',
            'aria-label': 'Drag ' + (it.alt || 'floating item'),
            text: 'Drag · ' + it.hoverPreset
          });
          attachFloatingDrag(handle, wrapEl, layer, itemId);
          wrapEl.appendChild(handle);
          card.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var liveIdx = findFloatingItemIndex(itemId);
            if (liveIdx >= 0) select('floatingItem', liveIdx, { id: itemId });
          });
        }

        wrapEl.appendChild(card);
        layer.appendChild(wrapEl);
      });
      host.appendChild(layer);
    });
  }
  function addFloatingItem(pageKey) {
    var list = ensureFloatingItems();
    var targetPage = (!pageKey || pageKey === 'home') ? 'home-s1' : pageKey;
    var item = normalizeFloatingItem({
      id: 'fp-' + uid(),
      page: targetPage,
      pinMode: 'section',
      anchor: 'section',
      src: '',
      alt: 'Floating item ' + (list.length + 1),
      xPct: 72,
      yPct: 28,
      widthPx: 220,
      widthPct: 15.3,
      restRotateDeg: -4,
      hoverPreset: 'straighten-3',
      zIndex: 5,
      showTape: true,
      border1px: true,
      hardShadow: true,
      visible: true
    });
    list.push(item);
    return item;
  }
  function fpSlider(label, min, max, step, get, set, unit) {
    var valEl = h('span', { class: 'fp-rng-val' });
    var inp = h('input', {
      type: 'range',
      min: String(min),
      max: String(max),
      step: String(step),
      'aria-label': label
    });
    function formatVal(v) {
      var n = Number(v);
      if (step < 1) return (Math.round(n * 2) / 2) + (unit || '');
      return Math.round(n) + (unit || '');
    }
    function sync(v) {
      var num = clampNum(v !== undefined ? v : get(), get(), min, max);
      inp.value = String(num);
      valEl.textContent = formatVal(num);
    }
    sync(get());
    inp.addEventListener('input', function () {
      var n = clampNum(inp.value, get(), min, max);
      if (step < 1) n = Math.round(n * 2) / 2;
      else n = Math.round(n);
      set(n, false);
      valEl.textContent = formatVal(n);
      changed();
    });
    inp.addEventListener('change', function () {
      var n = clampNum(inp.value, get(), min, max);
      if (step < 1) n = Math.round(n * 2) / 2;
      else n = Math.round(n);
      set(n, true);
      valEl.textContent = formatVal(n);
      changed();
      pushHist();
    });
    var el = h('div', { class: 'rng fp-rng' },
      h('div', { class: 'chead' }, h('span', { text: label }), valEl),
      inp
    );
    return { el: el, sync: sync };
  }
  function tabFloatingPalette(body, defaultPage) {
    var items = ensureFloatingItems();
    var targetPage = defaultPage || 'home';
    section(body, 'Hover Palette');
    body.appendChild(h('p', { class: 'note', text: 'Place tilted uncropped images or placeholders on any page. Drag items directly on the canvas or adjust sliders in Position.' }));
    body.appendChild(sb('+ Add Floating Item', function () {
      var created = addFloatingItem(targetPage);
      var ni = findFloatingItemIndex(created.id);
      changed();
      pushHist();
      select('floatingItem', ni, { id: created.id });
    }, 'primary'));
    if (!items.length) {
      body.appendChild(h('p', { class: 'note', text: 'No floating items placed yet.' }));
      return;
    }
    section(body, 'Placed items (' + items.length + ')');
    items.forEach(function (it) {
      if (!it || !it.id) return;
      var itemId = it.id;
      var row = h('div', { class: 'erow' });
      row.appendChild(h('div', { class: 'erow-info' },
        h('strong', { text: (it.alt || 'Floating item') + (it.visible ? '' : ' (hidden)') }),
        h('small', { text: it.page.toUpperCase() + ' · ' + it.hoverPreset + ' · ' + it.xPct + '%, ' + it.yPct + '%' })
      ));
      row.appendChild(h('button', {
        class: 'sbtn',
        type: 'button',
        text: 'Edit',
        onclick: function () {
          var liveIdx = findFloatingItemIndex(itemId);
          if (liveIdx >= 0) select('floatingItem', liveIdx, { id: itemId });
        }
      }));
      row.appendChild(h('button', {
        class: 'ib',
        type: 'button',
        'aria-label': 'Delete ' + (it.alt || 'floating item'),
        onclick: function () {
          if (removeFloatingItemById(itemId)) {
            if (sel && sel.t === 'floatingItem' && sel.id === itemId) sel = null;
            changed();
            pushHist();
            renderAllFloatingLayers();
            renderInspector();
          }
        }
      }, icon('trash', 16)));
      body.appendChild(row);
    });
  }
  function tabFloatingItemEditor(idx) {
    var items = ensureFloatingItems();
    var initial = (sel && sel.id) ? findFloatingItem(sel.id) : items[idx];
    if (!initial) return [];
    var itemId = initial.id;
    if (sel && sel.t === 'floatingItem') {
      sel.id = itemId;
      sel.i = findFloatingItemIndex(itemId);
    }
    function getLive() {
      return findFloatingItem(itemId);
    }
    return [
      { n: 'Item', f: function (body) {
        fpInspectorSync = null;
        var cur = getLive();
        if (!cur) return;
        section(body, 'Placement');
        body.appendChild(fSelect('Page / Section', getFloatingPagesList(), cur.page, function (v) {
          var live = getLive();
          if (!live) return;
          live.page = v;
          var targetView = (v === 'home-s1' || v === 'home-s2' || v === 'home-s3' || v === 'home') ? 'choose' : v;
          if (v === 'about') {
            var cAbout = (Array.isArray(S && S.customPages) ? S.customPages : []).find(function (pg) {
              return pg && (pg.layoutPreset === 'about' || /^about$/i.test(String(pg.title || '').trim()));
            });
            if (cAbout) targetView = cAbout.id;
          }
          if (window.__testlabsGo && document.getElementById('view-' + targetView)) {
            window.__testlabsGo(targetView);
          }
          if (v === 'home-s1' || v === 'home-s2' || v === 'home-s3') {
            setTimeout(function () {
              var tgtEl = v === 'home-s1' ? document.getElementById('home-screen-1')
                : (v === 'home-s2' ? document.getElementById('home-screen-2') : document.getElementById('home-showcase'));
              if (tgtEl) tgtEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 60);
          }
          changed();
          pushHist();
          renderAllFloatingLayers();
          renderInspector();
        }));
        var anchorVal = cur.anchor === 'block' && cur.anchorId ? ('block:' + cur.anchorId) : (cur.anchor || 'section');
        var anchorOpts = getFloatingAnchorOptions(cur.page);
        if (anchorOpts.length > 1) {
          body.appendChild(fSelect('Pin to', anchorOpts, anchorVal, function (val) {
            var live = getLive();
            if (!live) return;
            var nextAnchor = val === 'title' ? 'title' : (val.indexOf('block:') === 0 ? 'block' : 'section');
            var nextAnchorId = nextAnchor === 'block' ? val.slice(6) : '';
            var curEl = document.querySelector('.fp-item[data-fp-id="' + itemId + '"]');
            var newHost = floatingHostForPage(live.page, nextAnchor, nextAnchorId);
            if (curEl && newHost) {
              var er = curEl.getBoundingClientRect();
              var nr = newHost.getBoundingClientRect();
              if (nr.width > 0 && nr.height > 0 && er.width > 0) {
                var cx = er.left + er.width / 2;
                var cy = er.top + er.height / 2;
                var nb = floatingPosBounds(nextAnchor);
                var maxWP = nextAnchor === 'title' ? 160 : 85;
                live.xPct = Math.round(clampNum(((cx - nr.left) / nr.width) * 100, live.xPct, nb.minX, nb.maxX) * 10) / 10;
                live.yPct = Math.round(clampNum(((cy - nr.top) / nr.height) * 100, live.yPct, nb.minY, nb.maxY) * 10) / 10;
                live.widthPct = Math.round(clampNum((er.width / nr.width) * 100, live.widthPct, 2, maxWP) * 10) / 10;
              }
            }
            live.anchor = nextAnchor;
            live.pinMode = nextAnchor;
            live.anchorId = nextAnchorId;
            changed();
            pushHist();
            renderAllFloatingLayers();
            renderInspector();
          }));
        }
        body.appendChild(h('p', { class: 'note', text: 'Anchored with proportional % position and size so it stays glued to its heading or section across every screen width.' }));
        body.appendChild(fPicture('floating', function () {
          var live = getLive();
          return live ? live.src : '';
        }, function (p) {
          var live = getLive();
          if (!live) return;
          live.src = p;
          if (!p) { live.w = 0; live.h = 0; renderAllFloatingLayers(); return; }
          probeImageNaturalDims(p, function (nw, nh) {
            var latest = getLive();
            if (!latest) return;
            latest.w = nw;
            latest.h = nh;
          });
          renderAllFloatingLayers();
        }, 'Shown at natural uncropped ratio.'));
        body.appendChild(fText('Alt text', cur.alt, function (v) {
          var live = getLive();
          if (!live) return;
          live.alt = v;
          syncFloatingDomEl(itemId);
          changed();
        }, { ph: 'Floating artifact' }));

        section(body, 'Hover Preset');
        body.appendChild(fSelect('Preset', FP_PRESETS, cur.hoverPreset, function (v) {
          var live = getLive();
          if (!live) return;
          live.hoverPreset = v;
          var oldCard = document.querySelector('.fp-item[data-fp-id="' + itemId + '"] .fp-card');
          if (oldCard) resetCardTiltStyles(oldCard);
          syncFloatingDomEl(itemId);
          changed();
          pushHist();
        }));
        body.appendChild(fSwitch('Preview hover state', fpPreviewId === itemId, function (v) {
          fpPreviewId = v ? itemId : '';
          syncFloatingDomEl(itemId);
        }));

        section(body, 'Frame & Visibility');
        body.appendChild(fSwitch('1px Border', cur.border1px !== false, function (v) {
          var live = getLive();
          if (!live) return;
          live.border1px = !!v;
          syncFloatingDomEl(itemId);
          changed();
          pushHist();
        }));
        body.appendChild(fSwitch('Hard Shadow', cur.hardShadow !== false, function (v) {
          var live = getLive();
          if (!live) return;
          live.hardShadow = !!v;
          syncFloatingDomEl(itemId);
          changed();
          pushHist();
        }));
        body.appendChild(fSwitch('Masking Tape', cur.showTape !== false, function (v) {
          var live = getLive();
          if (!live) return;
          live.showTape = !!v;
          syncFloatingDomEl(itemId);
          changed();
          pushHist();
        }));
        body.appendChild(fSwitch('Circular frame', cur.isCircle === true, function (v) {
          var live = getLive();
          if (!live) return;
          live.isCircle = !!v;
          syncFloatingDomEl(itemId);
          changed();
          pushHist();
        }));
        body.appendChild(fSwitch('Visible', cur.visible !== false, function (v) {
          var live = getLive();
          if (!live) return;
          live.visible = !!v;
          syncFloatingDomEl(itemId);
          changed();
          pushHist();
        }));

        section(body, 'Manage');
        body.appendChild(sb('Delete Floating Item', function () {
          removeFloatingItemById(itemId);
          sel = null;
          changed();
          pushHist();
          renderAllFloatingLayers();
          renderInspector();
        }));
      } },
      { n: 'Position', f: function (body) {
        var cur = getLive();
        if (!cur) return;
        section(body, 'Position & Layout');
        var pb = floatingPosBounds(cur.anchor);
        var maxWPct = cur.anchor === 'title' ? 160 : 85;
        var xSlider = fpSlider('X Position (%)', pb.minX, pb.maxX, 0.5,
          function () { var l = getLive(); return l ? l.xPct : 0; },
          function (v) {
            var l = getLive();
            if (!l) return;
            l.xPct = v;
            syncFloatingDomEl(itemId);
          }, '%');
        var ySlider = fpSlider('Y Position (%)', pb.minY, pb.maxY, 0.5,
          function () { var l = getLive(); return l ? l.yPct : 0; },
          function (v) {
            var l = getLive();
            if (!l) return;
            l.yPct = v;
            syncFloatingDomEl(itemId);
          }, '%');
        var wSlider = fpSlider('Width (% of anchor)', 2, maxWPct, 0.5,
          function () { var l = getLive(); return l ? l.widthPct : 15.3; },
          function (v) {
            var l = getLive();
            if (!l) return;
            l.widthPct = v;
            l.widthPx = Math.round((v / 100) * floatingRefWidth(l.page, l.anchor));
            syncFloatingDomEl(itemId);
          }, '%');
        var rotSlider = fpSlider('Rest Rotate (deg)', -45, 45, 0.5,
          function () { var l = getLive(); return l ? l.restRotateDeg : 0; },
          function (v) {
            var l = getLive();
            if (!l) return;
            l.restRotateDeg = v;
            syncFloatingDomEl(itemId);
          }, 'deg');
        var zSlider = fpSlider('Z-Index', 0, 20, 1,
          function () { var l = getLive(); return l ? l.zIndex : 4; },
          function (v) {
            var l = getLive();
            if (!l) return;
            l.zIndex = Math.round(v);
            syncFloatingDomEl(itemId);
          }, '');

        body.appendChild(xSlider.el);
        body.appendChild(ySlider.el);
        body.appendChild(wSlider.el);
        body.appendChild(rotSlider.el);
        body.appendChild(zSlider.el);

        fpInspectorSync = {
          id: itemId,
          syncPos: function (x, y) {
            xSlider.sync(x);
            ySlider.sync(y);
          }
        };

        var actions = h('div', { class: 'fp-pos-actions' },
          h('div', { class: 'fp-dpad-mini', role: 'group', 'aria-label': 'Fine nudge floating item' },
            h('button', { class: 'fp-nudge-btn fp-nudge-up', type: 'button', 'aria-label': 'Nudge up', text: '^', onclick: function () {
              var l = getLive(); if (!l) return;
              var b = floatingPosBounds(l.anchor);
              l.yPct = clampNum(l.yPct - 1, l.yPct, b.minY, b.maxY);
              syncFloatingDomEl(itemId); ySlider.sync(l.yPct); changed(); pushHist();
            } }),
            h('button', { class: 'fp-nudge-btn fp-nudge-left', type: 'button', 'aria-label': 'Nudge left', text: '<', onclick: function () {
              var l = getLive(); if (!l) return;
              var b = floatingPosBounds(l.anchor);
              l.xPct = clampNum(l.xPct - 1, l.xPct, b.minX, b.maxX);
              syncFloatingDomEl(itemId); xSlider.sync(l.xPct); changed(); pushHist();
            } }),
            h('button', { class: 'fp-nudge-btn fp-nudge-down', type: 'button', 'aria-label': 'Nudge down', text: 'v', onclick: function () {
              var l = getLive(); if (!l) return;
              var b = floatingPosBounds(l.anchor);
              l.yPct = clampNum(l.yPct + 1, l.yPct, b.minY, b.maxY);
              syncFloatingDomEl(itemId); ySlider.sync(l.yPct); changed(); pushHist();
            } }),
            h('button', { class: 'fp-nudge-btn fp-nudge-right', type: 'button', 'aria-label': 'Nudge right', text: '>', onclick: function () {
              var l = getLive(); if (!l) return;
              var b = floatingPosBounds(l.anchor);
              l.xPct = clampNum(l.xPct + 1, l.xPct, b.minX, b.maxX);
              syncFloatingDomEl(itemId); xSlider.sync(l.xPct); changed(); pushHist();
            } })
          ),
          sb('Reset', function () {
            var l = getLive(); if (!l) return;
            l.xPct = 50; l.yPct = 28; l.widthPct = 15.3; l.widthPx = 220; l.restRotateDeg = -4; l.zIndex = 5;
            syncFloatingDomEl(itemId);
            xSlider.sync(l.xPct); ySlider.sync(l.yPct); wSlider.sync(l.widthPct); rotSlider.sync(l.restRotateDeg); zSlider.sync(l.zIndex);
            changed(); pushHist();
          })
        );
        body.appendChild(actions);
      } }
    ];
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
         Any wheel, key or touch means the visitor took over, so stop following. */
      var done = false, ticks = 0;
      var intEvents = ['wheel', 'touchstart', 'keydown', 'mousedown'];
      var timer = 0;
      function stop() {
        if (done) return;
        done = true;
        clearInterval(timer);
        intEvents.forEach(function (ev) {
          window.removeEventListener(ev, interrupt);
        });
      }
      function interrupt() { stop(); }
      intEvents.forEach(function (ev) {
        window.addEventListener(ev, interrupt, { passive: true });
      });

      timer = setInterval(function () {
        if (done || panelEl.hidden) { stop(); return; }
        if (++ticks > 16) { stop(); return; }
        try { glide.resize(); } catch (e) {}
        var now = measure();
        if (Math.abs(view.scrollTop - now) > 6) {
          glide.scrollTo(now, { duration: calm ? 0 : 0.25, easing: ease, force: true });
        }
      }, 120);
    });
  }

  var netPreviewState = {
    el: null,
    img: null,
    preloaded: {},
    active: false,
    rafId: 0,
    targetX: -9999,
    targetY: -9999,
    curX: -9999,
    curY: -9999,
    boxW: 260,
    boxH: 180,
    vw: 1280,
    vh: 800,
    resizeBound: false
  };
  function measureNetPreviewBounds() {
    netPreviewState.vw = window.innerWidth || 1280;
    netPreviewState.vh = window.innerHeight || 800;
    if (netPreviewState.el) {
      netPreviewState.boxW = netPreviewState.el.offsetWidth || 260;
      netPreviewState.boxH = netPreviewState.el.offsetHeight || 180;
    }
  }
  function canUseNetHoverPreview() {
    if (document.documentElement.classList.contains('ptr-touch')) return false;
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      if (window.matchMedia && window.matchMedia('(hover: none)').matches) return false;
    } catch (e) {}
    return true;
  }
  function ensureNetPreviewEl() {
    if (netPreviewState.el && netPreviewState.el.isConnected) return netPreviewState.el;
    var box = document.createElement('div');
    box.className = 'net-index-preview';
    box.setAttribute('aria-hidden', 'true');
    var im = document.createElement('img');
    im.alt = '';
    im.decoding = 'async';
    im.addEventListener('load', measureNetPreviewBounds, { passive: true });
    box.appendChild(im);
    document.body.appendChild(box);
    netPreviewState.el = box;
    netPreviewState.img = im;
    if (!netPreviewState.resizeBound) {
      netPreviewState.resizeBound = true;
      window.addEventListener('resize', function () {
        if (netPreviewState.active) measureNetPreviewBounds();
      }, { passive: true });
    }
    return box;
  }
  function clampNetPreviewPos(x, y) {
    var pad = 16;
    var vw = netPreviewState.vw || 1280;
    var vh = netPreviewState.vh || 800;
    var w = netPreviewState.boxW || 260;
    var hgt = netPreviewState.boxH || 180;
    var px = x + 22;
    var py = y - Math.round(hgt * 0.45);
    if (px + w + pad > vw) px = x - w - 22;
    px = Math.max(pad, Math.min(vw - w - pad, px));
    py = Math.max(pad, Math.min(vh - hgt - pad, py));
    return { x: Math.round(px), y: Math.round(py) };
  }
  function tickNetPreview() {
    netPreviewState.rafId = 0;
    if (!netPreviewState.active || !netPreviewState.el) return;
    var box = netPreviewState.el;
    var pos = clampNetPreviewPos(netPreviewState.targetX, netPreviewState.targetY);
    if (netPreviewState.curX < -1000) {
      netPreviewState.curX = pos.x;
      netPreviewState.curY = pos.y;
    } else {
      netPreviewState.curX += (pos.x - netPreviewState.curX) * 0.28;
      netPreviewState.curY += (pos.y - netPreviewState.curY) * 0.28;
    }
    box.style.transform = 'translate3d(' + Math.round(netPreviewState.curX) + 'px, ' + Math.round(netPreviewState.curY) + 'px, 0)';
    if (Math.abs(pos.x - netPreviewState.curX) > 0.4 || Math.abs(pos.y - netPreviewState.curY) > 0.4) {
      netPreviewState.rafId = requestAnimationFrame(tickNetPreview);
    }
  }
  function showNetPreview(src, x, y) {
    if (!src || !canUseNetHoverPreview()) return;
    var box = ensureNetPreviewEl();
    var resolved = imgSrc(src);
    if (netPreviewState.img.getAttribute('src') !== resolved) {
      netPreviewState.img.src = resolved;
    }
    netPreviewState.active = true;
    netPreviewState.targetX = x;
    netPreviewState.targetY = y;
    box.style.willChange = 'transform';
    box.classList.add('is-visible');
    measureNetPreviewBounds();
    if (!netPreviewState.rafId) netPreviewState.rafId = requestAnimationFrame(tickNetPreview);
  }
  function moveNetPreview(x, y) {
    if (!netPreviewState.active) return;
    netPreviewState.targetX = x;
    netPreviewState.targetY = y;
    if (!netPreviewState.rafId) netPreviewState.rafId = requestAnimationFrame(tickNetPreview);
  }
  function hideNetPreview() {
    netPreviewState.active = false;
    if (netPreviewState.rafId) {
      cancelAnimationFrame(netPreviewState.rafId);
      netPreviewState.rafId = 0;
    }
    netPreviewState.curX = -9999;
    netPreviewState.curY = -9999;
    if (netPreviewState.el) {
      netPreviewState.el.classList.remove('is-visible');
      netPreviewState.el.style.willChange = 'auto';
      netPreviewState.el.style.transform = 'translate3d(-9999px, -9999px, 0)';
    }
  }
  function getNetworkIndexItems(indexCfg) {
    var NI = normalizeNetworkIndex(indexCfg || S.networkIndex);
    if (NI.source === 'custom') {
      return NI.rows.filter(function (r) { return r && (r.title || editing); }).map(function (r) {
        return {
          kind: 'custom',
          title: r.title || 'Untitled row',
          meta: r.meta || '',
          year: r.year || '',
          image: r.image || '',
          url: r.url || '',
          projectId: ''
        };
      });
    }
    var projects = (ensureProjects().items || []).filter(function (p) {
      return p && (isProjectPublic(p) || editing);
    });
    return projects.map(function (p) {
      return {
        kind: 'work',
        title: p.title || 'Untitled project',
        meta: p.meta || '',
        year: p.year ? String(p.year) : '',
        image: p.image || '',
        url: '',
        projectId: p.id || ''
      };
    });
  }
  function buildNetworkIndex(deferNet, indexCfg) {
    var NI = normalizeNetworkIndex(indexCfg || S.networkIndex);
    if (!NI.enabled) {
      hideNetPreview();
      return null;
    }
    var items = getNetworkIndexItems(NI);
    if (!items.length && !editing) return null;

    var sec = h('section', { class: 'net-index', 'aria-label': NI.heading || 'File Index' });
    sec.appendChild(h('div', { class: 'net-index-head' },
      h('h2', { class: 'net-index-title', text: NI.heading || 'File Index' }),
      h('span', { class: 'net-index-count', text: ('0' + items.length).slice(-2) })
    ));

    var list = h('ul', { class: 'net-index-list' });
    var preloadDone = false;
    sec.addEventListener('pointerenter', function () {
      if (preloadDone || !canUseNetHoverPreview()) return;
      preloadDone = true;
      items.forEach(function (it) {
        if (!it.image) return;
        var resolved = imgSrc(it.image);
        if (!resolved || netPreviewState.preloaded[resolved]) return;
        netPreviewState.preloaded[resolved] = true;
        var pre = new Image();
        pre.src = resolved;
      });
    }, { passive: true });
    sec.addEventListener('pointerleave', hideNetPreview);

    items.forEach(function (it) {
      var li = h('li', { class: 'net-index-row' });
      var isLink = it.kind === 'custom' && !!String(it.url || '').trim();
      var rowEl;
      if (isLink) {
        var href = safeUrl(it.url);
        rowEl = h('a', { class: 'net-index-link', href: href });
        if (/^https?:/i.test(href)) { rowEl.target = '_blank'; rowEl.rel = 'noopener noreferrer'; }
        if (editing) rowEl.addEventListener('click', function (e) { e.preventDefault(); });
      } else {
        rowEl = h('button', { class: 'net-index-link', type: 'button' });
        rowEl.addEventListener('click', function () {
          hideNetPreview();
          if (editing) return;
          if (it.kind === 'work' && it.projectId) {
            openProjectById(it.projectId, rowEl);
          }
        });
      }

      if (it.image) {
        var thumb = imgEl(it.image, { defer: deferNet, priority: 'low' });
        thumb.className = 'net-index-thumb';
        thumb.alt = '';
        rowEl.appendChild(thumb);
      }
      rowEl.appendChild(h('span', { class: 'net-index-row-title', text: it.title }));
      rowEl.appendChild(h('span', { class: 'net-index-row-meta', text: it.meta }));
      rowEl.appendChild(h('span', { class: 'net-index-row-year', text: it.year }));
      rowEl.appendChild(h('span', { class: 'net-index-row-arr', 'aria-hidden': 'true' }, icon('arrow', 16)));

      if (it.image && !editing) {
        rowEl.addEventListener('pointerenter', function (e) {
          if (e.pointerType && e.pointerType !== 'mouse') return;
          showNetPreview(it.image, e.clientX, e.clientY);
        });
        rowEl.addEventListener('pointermove', function (e) {
          if (e.pointerType && e.pointerType !== 'mouse') return;
          moveNetPreview(e.clientX, e.clientY);
        });
        rowEl.addEventListener('pointerleave', hideNetPreview);
        rowEl.addEventListener('focus', function () {
          var r = rowEl.getBoundingClientRect();
          showNetPreview(it.image, r.left + r.width * 0.65, r.top + r.height * 0.5);
        });
        rowEl.addEventListener('blur', hideNetPreview);
      }

      li.appendChild(rowEl);
      list.appendChild(li);
    });
    sec.appendChild(list);
    return sec;
  }

  function populateNetBtnContent(el, b, labelText) {
    var isWork = !!(b && b.type === 'work');
    var isFull = isNetBtnFullWidth(b);
    if (isWork || isFull) {
      el.classList.remove('has-net-meta', 'is-net-card');
      var lblOnly = el.querySelector('.btn-label');
      if (lblOnly) {
        lblOnly.textContent = labelText;
      } else {
        el.textContent = '';
        el.appendChild(h('span', { class: 'btn-label', text: labelText }));
      }
      if (!isWork && b && b.showArrow === true) {
        el.appendChild(h('span', { class: 'net-btn-arrow', 'aria-hidden': 'true' }, icon('arrow', 16)));
      }
      return;
    }
    var handle = String((b && b.handle) || '').trim();
    var desc = String((b && b.description) || '').trim();
    var showArrow = b ? (typeof b.showArrow === 'boolean' ? b.showArrow : true) : true;
    el.classList.add('is-net-card');
    if (handle || desc) el.classList.add('has-net-meta');
    else el.classList.remove('has-net-meta');
    el.textContent = '';
    var headRow = h('span', { class: 'net-btn-head' });
    headRow.appendChild(h('span', { class: 'btn-label', text: labelText }));
    if (handle || showArrow) {
      var rightGrp = h('span', { class: 'net-btn-right' });
      if (handle) rightGrp.appendChild(h('span', { class: 'net-btn-handle', text: handle }));
      if (showArrow) rightGrp.appendChild(h('span', { class: 'net-btn-arrow', 'aria-hidden': 'true' }, icon('arrow', 16)));
      headRow.appendChild(rightGrp);
    }
    el.appendChild(headRow);
    if (desc) el.appendChild(h('span', { class: 'net-btn-desc', text: desc }));
  }

  function buttonEl(b, i) {
    var isWork = b.type === 'work';
    var cls = 'btn' + (b.style === 'main' ? ' main' : '') + (isWork ? ' is-net-work' : ' is-net-link');
    var el;
    if (editing) {
      el = h('div', { class: cls, text: b.label || 'Untitled button' });
      paintBtn(el, b);
      populateNetBtnContent(el, b, b.label || 'Untitled button');
      return wrap('btn', i, 'Button: ' + short(b.label, 16), el);
    }
    if (isWork) {
      var workLabel = b.label || 'Work with me';
      el = h('button', { class: cls, type: 'button', 'aria-expanded': 'false', text: workLabel });
      paintBtn(el, b);
      populateNetBtnContent(el, b, workLabel);
      el.addEventListener('click', function () {
        if (!panelEl) return;
        var open = panelEl.hidden;
        panelEl.hidden = !open;
        el.setAttribute('aria-expanded', open ? 'true' : 'false');
        var lblNode = el.querySelector('.btn-label') || el;
        lblNode.textContent = open ? 'Close' : workLabel;
        if (open) revealPanel(panelEl);
      });
      return el;
    }
    var url = safeUrl(b.url);
    var linkLabel = b.label || 'Link';
    el = h('a', { class: cls, href: url, text: linkLabel });
    paintBtn(el, b);
    populateNetBtnContent(el, b, linkLabel);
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
      autocapitalize: o.url ? 'none' : null, inputmode: o.url ? 'url' : null,
      'data-inline-sync': o.syncKey || null
    });
    i.value = val || '';
    i.addEventListener('input', function () { on(i.value); });
    return h('label', { class: 'f' }, h('span', { text: label }), i);
  }
  function fArea(label, val, on, rows, o) {
    o = o || {};
    var t = h('textarea', { rows: rows || 2, spellcheck: 'false', 'data-inline-sync': o.syncKey || null });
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
  function populateFontListButtons(listEl, get, set, sampleText) {
    syncCustomFontsRegistry();
    listEl.textContent = '';
    var cur = get();
    FONT_ORDER.forEach(function (k) {
      var f = FONTS[k];
      if (!f) return;
      var on = cur === k;
      var b = h('button', { class: 'fontbtn' + (on ? ' on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false' },
        h('b', { text: sampleText || short(S.name || 'Your Name', 16) }), h('small', { text: f.name }));
      b.firstChild.style.fontFamily = f.css;
      b.addEventListener('click', function () {
        set(k);
        Array.prototype.forEach.call(listEl.children, function (c) { c.classList.remove('on'); c.setAttribute('aria-pressed', 'false'); });
        b.classList.add('on'); b.setAttribute('aria-pressed', 'true');
        chg();
      });
      listEl.appendChild(b);
    });
  }
  function fFont(label, get, set, sampleText) {
    var box = h('div', { class: 'f' }, h('span', { text: label }));
    var list = h('div', { class: 'fontlist', role: 'group', 'aria-label': label, 'data-font-list': '1' });
    list._fontMeta = { get: get, set: set, sampleText: sampleText };
    populateFontListButtons(list, get, set, sampleText);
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
  function populateFontSelect(selEl, opts, val) {
    var prev = (val !== undefined) ? val : selEl.value;
    selEl.textContent = '';
    opts.forEach(function (o) {
      var opt = h('option', { value: o[0], text: o[1] });
      var fEntry = o[0] && (FONTS[o[0]] || CURSOR_FONTS[o[0]]);
      if (fEntry && fEntry.css) opt.style.fontFamily = fEntry.css;
      if (o[0] === prev) opt.selected = true;
      selEl.appendChild(opt);
    });
    if (prev && selEl.value !== prev) selEl.value = '';
  }
  function fSelect(label, opts, val, on, fontMeta) {
    var selEl = h('select', { 'aria-label': label });
    if (fontMeta && fontMeta.fontKind) {
      selEl.setAttribute('data-font-select', fontMeta.fontKind);
      selEl.setAttribute('data-default-label', fontMeta.defaultLabel || '');
    }
    populateFontSelect(selEl, opts, val);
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
        toast('Cover boxes take images or GIFs. Drop other file types in Gallery.');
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
    screenChoose: 'Main 1 (Intro)',
    screenMain1: 'Main 1 (Intro)',
    screenMain2: 'Main 2 (Doors)',
    screenWork: 'Work screen',
    screenShop: 'The Shop',
    shopBtn: 'Shop Button',
    shopItem: 'Shop Card / Product',
    customPage: 'Custom Page',
    pageBtn: 'Page Button',
    pageItem: 'Page Card / Product',
    project: 'Project',
    floatingItem: 'Floating Item',
    homeBlock: 'Intro block',
    aboutBlock: 'About block',
    overall: 'Everything shared',
    workBtn: 'Button'
  };

  function buildCursorFontOptions() {
    syncCustomFontsRegistry();
    return Object.keys(CURSOR_FONTS).map(function (k) { return [k, CURSOR_FONTS[k].name]; });
  }
  function refreshAllFontDropdowns() {
    syncCustomFontsRegistry();
    loadFonts();
    var selects = document.querySelectorAll('select[data-font-select]');
    Array.prototype.forEach.call(selects, function (selEl) {
      var kind = selEl.getAttribute('data-font-select');
      var defLbl = selEl.getAttribute('data-default-label') || 'Global default';
      var curVal = selEl.value;
      var opts = kind === 'cursor' ? buildCursorFontOptions() : buildPageFontOptions(defLbl);
      populateFontSelect(selEl, opts, curVal);
    });
    var lists = document.querySelectorAll('.fontlist[data-font-list]');
    Array.prototype.forEach.call(lists, function (listEl) {
      if (listEl._fontMeta) {
        populateFontListButtons(listEl, listEl._fontMeta.get, listEl._fontMeta.set, listEl._fontMeta.sampleText);
      }
    });
  }
  function clearFontKeyReferences(fontId) {
    if (!fontId || !S) return;
    if (S.layout) {
      if (S.layout.headFont === fontId) S.layout.headFont = 'sans';
      if (S.layout.bodyFont === fontId) S.layout.bodyFont = 'sans';
      if (S.layout.netFontHead === fontId) S.layout.netFontHead = '';
      if (S.layout.netFontBody === fontId) S.layout.netFontBody = '';
    }
    if (S.landing) {
      if (S.landing.cursorFont === fontId) S.landing.cursorFont = 'editundo';
      if (S.landing.fontMain1Head === fontId) S.landing.fontMain1Head = '';
      if (S.landing.fontMain1Body === fontId) S.landing.fontMain1Body = '';
      if (S.landing.fontHead === fontId) S.landing.fontHead = '';
      if (S.landing.fontBody === fontId) S.landing.fontBody = '';
    }
    if (S.workPage) {
      if (S.workPage.fontHead === fontId) S.workPage.fontHead = '';
      if (S.workPage.fontBody === fontId) S.workPage.fontBody = '';
    }
    if (S.shop) {
      if (S.shop.font === fontId) S.shop.font = '';
      if (S.shop.fontHead === fontId) S.shop.fontHead = '';
      if (S.shop.fontBody === fontId) S.shop.fontBody = '';
      if (S.shop.fontDesc === fontId) S.shop.fontDesc = '';
    }
    (S.customPages || []).forEach(function (pg) {
      if (!pg) return;
      if (pg.font === fontId) pg.font = '';
      if (pg.fontHead === fontId) pg.fontHead = '';
      if (pg.fontBody === fontId) pg.fontBody = '';
    });
  }
  function arrayBufferToBase64(buf) {
    var bytes = new Uint8Array(buf);
    var bin = '';
    for (var i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  async function ingestFontFiles(fileList, opts) {
    opts = opts || {};
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var added = [];
    var invalid = [];
    var tooLarge = [];
    syncCustomFontsRegistry();
    var usedIds = {};
    var usedFams = getReservedCssFamilies('');
    S.customFonts.forEach(function (cf) { if (cf && cf.id) usedIds[cf.id] = 1; });
    var cfg = getCfg();
    var canPushGh = !!(cfg && cfg.token && cfg.owner && cfg.repo);
    var branch = '';
    if (canPushGh) {
      try { branch = cfg.branch || await defaultBranch(cfg); } catch (e) { canPushGh = false; }
    }
    var uploadedCount = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!f || !f.name) continue;
      if (!isFontFileName(f.name)) { invalid.push(f.name); continue; }
      if (f.size > 5 * 1024 * 1024) { tooLarge.push(f.name); continue; }
      var ab;
      try { ab = await f.arrayBuffer(); } catch (e) { invalid.push(f.name); continue; }
      var binaryInfo = /\.(ttf|otf)$/i.test(f.name) ? readFontBinaryName(ab) : null;
      var safeName = sanitizeFontFileName(f.name);
      var path = 'assets/' + safeName;
      var existing = S.customFonts.filter(function (cf) { return cf && cf.path.toLowerCase() === path.toLowerCase(); })[0];
      var dispName = existing ? existing.name : cleanFontDisplayName(safeName, binaryInfo);
      var fam = existing ? existing.family : makeUniqueCssFamily(dispName, usedFams);
      var id = existing ? existing.id : makeUniqueFontId(dispName, usedIds);
      var fmt = fontFormatFromPath(safeName);
      var blobUrl = URL.createObjectURL(f);
      if (fontBlobUrls[path]) {
        try { URL.revokeObjectURL(fontBlobUrls[path]); } catch (e) {}
      }
      fontBlobUrls[path] = blobUrl;
      try {
        if (typeof FontFace === 'function') {
          var ffObj = new FontFace(fam, ab);
          await ffObj.load();
          document.fonts.add(ffObj);
        }
      } catch (e) {}
      var entry = existing || { id: id, name: dispName, family: fam, path: path, format: fmt };
      if (!existing) {
        usedIds[id] = 1;
        usedFams[fam.toLowerCase()] = 1;
        S.customFonts.push(entry);
      }
      var b64 = arrayBufferToBase64(ab);
      if (canPushGh) {
        try {
          await putFile(cfg, branch, path, b64, 'Upload font ' + safeName, !existing);
          delete pending[path];
          uploadedCount++;
        } catch (e) {
          pending[path] = { b64: b64, url: blobUrl };
        }
      } else {
        pending[path] = { b64: b64, url: blobUrl };
      }
      added.push(entry);
    }
    if (added.length) {
      if (opts.onUpload) opts.onUpload(added[0], added);
      syncCustomFontsRegistry();
      refreshAllFontDropdowns();
      applyLayout();
      chg();
    }
    var notes = [];
    if (added.length) {
      if (canPushGh && uploadedCount === added.length) {
        notes.push('Added & uploaded ' + added.length + ' font' + (added.length === 1 ? '' : 's') + ' to assets/: ' + added.map(function (x) { return x.name; }).join(', ') + '. Tap Save to update site.json.');
      } else if (canPushGh && uploadedCount > 0) {
        notes.push('Added ' + added.length + ' font(s); ' + uploadedCount + ' uploaded to assets/. Tap Save to finish remaining uploads.');
      } else {
        notes.push('Loaded ' + added.length + ' font' + (added.length === 1 ? '' : 's') + ' for this session (' + added.map(function (x) { return x.name; }).join(', ') + '). Connect GitHub or upload to assets/ on GitHub to persist.');
      }
    }
    if (invalid.length) notes.push('Ignored unsupported file(s): ' + invalid.join(', ') + '. Use .woff2, .woff, .ttf, or .otf.');
    if (tooLarge.length) notes.push('Skipped file(s) over 5 MB: ' + tooLarge.join(', ') + '.');
    fontManagerStatus = { text: notes.join(' '), err: (!added.length && (invalid.length > 0 || tooLarge.length > 0)) };
    if (added.length) toast(added[0].name + (added.length > 1 ? (' +' + (added.length - 1) + ' more') : '') + ' ready in dropdowns.');
    renderInspector();
  }
  async function scanAssetsFonts() {
    if (fontScanBusy) return;
    var cfg = Object.assign(guessCfg(), getCfg() || {});
    if (!cfg.owner || !cfg.repo) {
      fontManagerStatus = { text: 'Connect your GitHub repository first to scan assets/.', err: true };
      renderInspector();
      return;
    }
    fontScanBusy = true;
    fontManagerStatus = { text: 'Scanning assets/ for fonts...', err: false };
    renderInspector();
    var hdrs = { 'Accept': 'application/vnd.github+json' };
    if (cfg.token) hdrs.Authorization = 'Bearer ' + cfg.token;
    var ref = cfg.branch ? ('?ref=' + encodeURIComponent(cfg.branch)) : '';
    var foundPaths = [];
    async function walkDir(dir) {
      var url = 'https://api.github.com/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo) + '/contents/' + encodeURI(dir) + ref;
      var r = await fetch(url, { headers: hdrs });
      if (!r.ok) throw new Error('GitHub returned HTTP ' + r.status + (r.status === 403 ? ' (rate limit or token required)' : ''));
      var arr = await r.json();
      if (!Array.isArray(arr)) return;
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        if (!it) continue;
        if (it.type === 'dir' && it.path) {
          await walkDir(it.path);
        } else if (it.type === 'file' && isFontFileName(it.name || it.path)) {
          foundPaths.push(it.path || (dir + '/' + it.name));
        }
      }
    }
    try {
      await walkDir('assets');
      syncCustomFontsRegistry();
      var existingPaths = {};
      var usedIds = {};
      var usedFams = getReservedCssFamilies('');
      S.customFonts.forEach(function (cf) {
        if (!cf) return;
        existingPaths[String(cf.path).toLowerCase()] = 1;
        usedIds[cf.id] = 1;
      });
      var newCount = 0;
      foundPaths.sort().forEach(function (fp) {
        if (existingPaths[fp.toLowerCase()]) return;
        existingPaths[fp.toLowerCase()] = 1;
        var cleanName = cleanFontDisplayName(fp);
        var fam = makeUniqueCssFamily(cleanName, usedFams);
        var id = makeUniqueFontId(cleanName, usedIds);
        usedIds[id] = 1;
        usedFams[fam.toLowerCase()] = 1;
        S.customFonts.push({
          id: id,
          name: fam,
          family: fam,
          path: fp,
          format: fontFormatFromPath(fp)
        });
        newCount++;
      });
      refreshAllFontDropdowns();
      applyLayout();
      if (newCount > 0) chg();
      fontManagerStatus = {
        text: 'Found ' + foundPaths.length + ' font' + (foundPaths.length === 1 ? '' : 's') + ' in assets/ (' + newCount + ' new added).',
        err: false
      };
    } catch (e) {
      fontManagerStatus = {
        text: 'Could not scan assets/: ' + ((e && e.message) || 'network error') + (cfg.token ? '' : ' (Try connecting GitHub with a token.)'),
        err: true
      };
    }
    fontScanBusy = false;
    renderInspector();
  }
  function renderCustomFontControls(body, opts) {
    opts = opts || {};
    syncCustomFontsRegistry();
    var box = h('div', { class: 'pic-field' });
    var dropInp = h('input', {
      type: 'file',
      multiple: 'multiple',
      accept: '.woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf',
      style: 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;'
    });
    dropInp.addEventListener('change', function () {
      if (dropInp.files && dropInp.files.length) {
        ingestFontFiles(dropInp.files, opts);
      }
      dropInp.value = '';
    });
    var dropZone = h('div', {
      class: 'font-dropzone',
      role: 'button',
      tabindex: '0',
      'aria-label': 'Upload or drop font files'
    },
      h('span', { class: 'font-dropzone-title', text: 'Drop font files here or click to upload' }),
      h('span', { class: 'font-dropzone-sub', text: '.woff2, .woff, .ttf, .otf (multiple supported)' })
    );
    dropZone.appendChild(dropInp);
    dropZone.addEventListener('click', function (e) {
      if (e.target === dropInp) return;
      dropInp.click();
    });
    dropZone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        dropInp.click();
      }
    });
    ['dragenter', 'dragover'].forEach(function (evName) {
      dropZone.addEventListener(evName, function (e) {
        e.preventDefault();
        e.stopPropagation();
        dropZone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach(function (evName) {
      dropZone.addEventListener(evName, function (e) {
        e.preventDefault();
        e.stopPropagation();
        dropZone.classList.remove('is-dragover');
      });
    });
    dropZone.addEventListener('drop', function (e) {
      var dt = e.dataTransfer;
      if (dt && dt.files && dt.files.length) {
        ingestFontFiles(dt.files, opts);
      }
    });
    box.appendChild(dropZone);

    var scanBtn = sb(fontScanBusy ? 'Scanning...' : 'Scan Assets / Refresh Fonts', function () {
      scanAssetsFonts();
    });
    scanBtn.disabled = fontScanBusy;
    box.appendChild(h('div', { class: 'row' }, scanBtn));

    if (fontManagerStatus && fontManagerStatus.text) {
      box.appendChild(h('p', {
        class: 'font-manager-status' + (fontManagerStatus.err ? ' is-err' : ''),
        text: fontManagerStatus.text
      }));
    }

    if (S.customFonts && S.customFonts.length) {
      var listWrap = h('div', { class: 'font-manager-list' });
      S.customFonts.forEach(function (cf) {
        if (!cf) return;
        var prev = h('span', { class: 'font-manager-preview', text: 'AaBb' });
        prev.style.fontFamily = '"' + cssEscapeFamily(cf.family) + '", ' + SYS;
        var nameInp = h('input', {
          class: 'font-manager-name',
          type: 'text',
          value: cf.name || '',
          'aria-label': 'Display name for ' + cf.path
        });
        var cfId = cf.id;
        function commitRename() {
          var live = (Array.isArray(S.customFonts) ? S.customFonts : []).filter(function (x) { return x && x.id === cfId; })[0];
          if (!live) return;
          var nextName = nameInp.value.replace(/\s+/g, ' ').trim();
          if (!nextName) { nameInp.value = live.name; return; }
          if (nextName === live.name) return;
          live.name = nextName;
          refreshAllFontDropdowns();
          applyLayout();
          chg();
        }
        nameInp.addEventListener('blur', commitRename);
        nameInp.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); nameInp.blur(); }
        });
        var rmBtn = h('button', {
          class: 'ib',
          type: 'button',
          title: 'Remove from font list (keeps file on GitHub)',
          'aria-label': 'Remove ' + cf.name + ' from font list',
          onclick: function () {
            S.customFonts = S.customFonts.filter(function (x) { return x && x.id !== cf.id; });
            if (S.fontFile && cf.path === S.fontFile) {
              S.fontFile = '';
              S.fontFileName = '';
            }
            delete pending[cf.path];
            clearFontKeyReferences(cf.id);
            refreshAllFontDropdowns();
            applyLayout();
            chg();
            renderInspector();
          }
        }, icon('trash', 14));
        listWrap.appendChild(h('div', { class: 'font-manager-item' },
          h('div', { class: 'font-manager-top' }, prev, nameInp, rmBtn),
          h('span', { class: 'font-manager-path', text: cf.path, title: cf.path })
        ));
      });
      box.appendChild(listWrap);
    }

    box.appendChild(h('p', {
      class: 'note',
      text: opts.hint || 'Drop .woff2, .woff, .ttf, or .otf font files above or scan assets/ to add them to every font picker. Rename any font directly in the list.'
    }));
    body.appendChild(box);
  }

  function buildPageFontOptions(defaultLabel) {
    syncCustomFontsRegistry();
    return [['', defaultLabel || 'Global default']].concat(
      FONT_ORDER.map(function (k) { return [k, (FONTS[k] && FONTS[k].name) || k]; })
    );
  }
  function renderPageFontControls(body, obj, opts) {
    opts = opts || {};
    var headKey = opts.headKey || 'fontHead';
    var bodyKey = opts.bodyKey || 'fontBody';
    var headDef = opts.headDefault || 'Global default';
    var bodyDef = opts.bodyDefault || 'Global default';
    var headOpts = buildPageFontOptions(headDef);
    var bodyOpts = buildPageFontOptions(bodyDef);
    if (opts.title !== false) section(body, opts.title || 'Page fonts');
    body.appendChild(fSelect('Main Font (headings, titles, buttons)', headOpts, obj[headKey] || '', function (v) {
      obj[headKey] = v;
      if (opts.onChange) opts.onChange('head', v);
      applyLayout();
      chg();
      renderInspector();
    }, { fontKind: 'page', defaultLabel: headDef }));
    body.appendChild(fSelect('Secondary Font (body, subtitles, handles, meta)', bodyOpts, obj[bodyKey] || '', function (v) {
      obj[bodyKey] = v;
      if (opts.onChange) opts.onChange('body', v);
      applyLayout();
      chg();
      renderInspector();
    }, { fontKind: 'page', defaultLabel: bodyDef }));
    if (opts.descKey) {
      var descDef = opts.descDefault || 'Same as Secondary Font';
      var descOpts = buildPageFontOptions(descDef);
      body.appendChild(fSelect('Description Font (product description)', descOpts, obj[opts.descKey] || '', function (v) {
        obj[opts.descKey] = v;
        if (opts.onChange) opts.onChange('desc', v);
        applyLayout();
        chg();
        renderInspector();
      }, { fontKind: 'page', defaultLabel: descDef }));
    }
    body.appendChild(h('p', { class: 'note', text: opts.hint || 'Main Font controls all titles, headings, project/door names, and button labels on this page. Secondary Font controls body copy, descriptions, subtitles, handles, captions, and metadata.' }));
  }

  /* Single source of truth for per-page scale, preview popup scale, fonts, and custom font upload. */
  function renderSizeAndFontSection(body, cfg) {
    if (!cfg || !cfg.obj) return;
    var obj = cfg.obj;
    var dMin = cfg.minScale != null ? cfg.minScale : 50;
    var dMax = cfg.maxScale != null ? cfg.maxScale : 200;
    var tMin = cfg.minTabScale != null ? cfg.minTabScale : dMin;
    var tMax = cfg.maxTabScale != null ? cfg.maxTabScale : dMax;
    var pMin = cfg.minPhoneScale != null ? cfg.minPhoneScale : dMin;
    var pMax = cfg.maxPhoneScale != null ? cfg.maxPhoneScale : 200;
    var dKey = cfg.deskKey || 'scale';
    var tKey = cfg.tabKey || 'scaleTablet';
    var pKey = cfg.phoneKey || 'scalePhone';
    var dDef = cfg.deskDefault != null ? cfg.deskDefault : 100;
    var tDef = cfg.tabDefault != null ? cfg.tabDefault : 100;
    var pDef = cfg.phoneDefault != null ? cfg.phoneDefault : 100;

    section(body, 'SIZE & FONT');

    body.appendChild(fRange('Scale (desktop)', dMin, dMax, 5, function () {
      var raw = cfg.getDesk ? cfg.getDesk() : obj[dKey];
      return clampNum(raw, dDef, dMin, dMax);
    }, function (v) {
      obj[dKey] = v;
      applyLayout();
    }, '%'));
    body.appendChild(fRange('Scale (tablet)', tMin, tMax, 5, function () {
      return clampNum(obj[tKey], tDef, tMin, tMax);
    }, function (v) {
      obj[tKey] = v;
      applyLayout();
    }, '%'));
    body.appendChild(fRange('Scale (phone)', pMin, pMax, 5, function () {
      return clampNum(obj[pKey], pDef, pMin, pMax);
    }, function (v) {
      obj[pKey] = v;
      applyLayout();
    }, '%'));
    body.appendChild(h('div', { class: 'row' },
      sb('Reset page scale', function () {
        obj[dKey] = dDef;
        obj[tKey] = tDef;
        obj[pKey] = pDef;
        applyLayout();
        chg();
        renderInspector();
      })
    ));

    if (cfg.popup) {
      var pop = cfg.popup;
      var pdKey = pop.deskKey || 'modalScaleDesk';
      var ptKey = pop.tabKey || 'modalScaleTab';
      var ppKey = pop.phoneKey || 'modalScalePhone';
      var syncPop = pop.onSync || function () {};
      body.appendChild(fRange(pop.deskLabel || 'Popup scale (desktop)', 60, 160, 5, function () {
        return clampModalScalePct(obj[pdKey], 60, 160);
      }, function (v) {
        obj[pdKey] = v;
        syncPop();
      }, '%'));
      body.appendChild(fRange(pop.tabLabel || 'Popup scale (tablet)', 60, 150, 5, function () {
        return clampModalScalePct(obj[ptKey], 60, 150);
      }, function (v) {
        obj[ptKey] = v;
        syncPop();
      }, '%'));
      body.appendChild(fRange(pop.phoneLabel || 'Popup scale (phone)', 60, 140, 5, function () {
        return clampModalScalePct(obj[ppKey], 60, 140);
      }, function (v) {
        obj[ppKey] = v;
        syncPop();
      }, '%'));
      body.appendChild(h('div', { class: 'row' },
        pop.previewBtn ? pop.previewBtn() : null,
        sb('Reset popup scale', function () {
          obj[pdKey] = 100;
          obj[ptKey] = 100;
          obj[ppKey] = 100;
          syncPop();
          chg();
          renderInspector();
        })
      ));
      if (pop.hint) body.appendChild(h('p', { class: 'note', text: pop.hint }));
    }

    if (cfg.extraLayout) cfg.extraLayout(body);

    renderPageFontControls(body, obj, {
      title: false,
      headKey: cfg.headKey || 'fontHead',
      bodyKey: cfg.bodyKey || 'fontBody',
      descKey: cfg.descKey || '',
      headDefault: cfg.headDefault || 'Global default',
      bodyDefault: cfg.bodyDefault || 'Global default',
      descDefault: cfg.descDefault || 'Same as Secondary Font',
      hint: cfg.fontHint
    });
    renderCustomFontControls(body, {
      hint: cfg.uploadHint || 'Drop .woff2, .woff, .ttf, or .otf font files above or scan assets/ to add them to every font picker.',
      onUpload: cfg.onUploadFont || function (entry) {
        if (entry && entry.id) obj[cfg.headKey || 'fontHead'] = entry.id;
      }
    });
  }
  function appendMain1LayoutControls(container, getObj, opts) {
    opts = opts || {};
    var initObj = getObj();
    if (!initObj) return;
    container.appendChild(fRange('Text box width (0 = Auto / Full)', 0, 1600, 20, function () {
      var o = getObj();
      return (o && Number(o.maxWidth) > 0) ? Math.min(1600, Number(o.maxWidth)) : 0;
    }, function (v) {
      var o = getObj(); if (!o) return;
      o.maxWidth = v > 0 ? Math.max(200, Math.min(1600, v)) : 0;
    }, ' px'));
    container.appendChild(fSeg('Block position', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], normAlign3(initObj.boxPos || initObj.align, opts.defaultBoxPos || 'left'), function (v) {
      var o = getObj(); if (!o) return;
      o.boxPos = normAlign3(v, 'left');
      chg();
    }));
    container.appendChild(fSeg('Text align inside box', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], normAlign3(initObj.textAlign || initObj.align, opts.defaultTextAlign || 'left'), function (v) {
      var o = getObj(); if (!o) return;
      o.textAlign = normAlign3(v, 'left');
      o.align = o.textAlign;
      chg();
    }));
    container.appendChild(fRange('Horizontal offset (X)', -320, 320, 4, function () {
      var o = getObj();
      return (o && isFinite(Number(o.offsetX))) ? Number(o.offsetX) : 0;
    }, function (v) {
      var o = getObj(); if (!o) return;
      o.offsetX = Math.max(-400, Math.min(400, v));
    }, ' px'));
    container.appendChild(fRange('Vertical offset (Y)', -200, 200, 4, function () {
      var o = getObj();
      return (o && isFinite(Number(o.offsetY))) ? Number(o.offsetY) : 0;
    }, function (v) {
      var o = getObj(); if (!o) return;
      o.offsetY = Math.max(-300, Math.min(300, v));
    }, ' px'));
    if (opts.includeLineSpacing !== false) {
      var lhLabelVal = h('span');
      var lhRange = h('input', { type: 'range', min: '0.7', max: '2.2', step: '0.05', 'aria-label': 'Line spacing' });
      var lhReset = h('button', { type: 'button', class: 'sb', text: 'Auto', style: 'min-height:26px;padding:0 8px;font-size:0.7rem;width:auto' });
      function showLh() {
        var o = getObj();
        var cur = (o && Number(o.lineHeight) > 0) ? Number(o.lineHeight) : 0;
        lhLabelVal.textContent = cur > 0 ? cur.toFixed(2) : 'Auto';
        if (cur > 0) lhRange.value = String(cur);
        else lhRange.value = String(opts.defaultLineHeight || 1.08);
      }
      showLh();
      lhRange.addEventListener('input', function () {
        var o = getObj(); if (!o) return;
        o.lineHeight = Math.max(0.7, Math.min(2.4, Math.round(Number(lhRange.value) * 100) / 100));
        showLh();
        chg();
      });
      lhReset.addEventListener('click', function () {
        var o = getObj(); if (!o) return;
        o.lineHeight = 0;
        showLh();
        chg();
      });
      container.appendChild(h('div', { class: 'rng' },
        h('div', { class: 'chead' }, h('span', { text: 'Line spacing' }), h('div', { style: 'display:flex;align-items:center;gap:6px' }, lhLabelVal, lhReset)),
        lhRange
      ));
    }
  }

  function renderSubPageTabs(pageCfg, meta) {
    meta = meta || {};
    var isShop = meta.kind !== 'custom';
    var screenType = isShop ? 'screenShop' : 'customPage';
    var btnType = isShop ? 'shopBtn' : 'pageBtn';
    var itemType = isShop ? 'shopItem' : 'pageItem';
    var extraSel = isShop ? null : { pageId: pageCfg.id };
    return [
      { n: 'Content', f: function (body) {
        section(body, isShop ? 'Shop screen' : 'Custom page');
        body.appendChild(fText('Title', pageCfg.title, function (v) { pageCfg.title = v; chg(); }, { ph: isShop ? 'The Shop' : 'New Page' }));
        body.appendChild(fArea('Intro (optional)', pageCfg.intro, function (v) { pageCfg.intro = v; chg(); }, 2));
        body.appendChild(fText('Small line above title (optional)', pageCfg.kicker, function (v) { pageCfg.kicker = v; chg(); }, { ph: '' }));
        body.appendChild(fText('Back button label', pageCfg.backLabel, function (v) { pageCfg.backLabel = v; chg(); }, { ph: 'Back' }));
        body.appendChild(fSwitch('Show footer text', pageCfg.showFooter !== false, function (v) { pageCfg.showFooter = v; chg(); renderInspector(); }));

        if (isShop) {
          section(body, 'Shop grid');
          body.appendChild(fSeg('Desktop Columns', [['2', '2 Columns'], ['3', '3 Columns']], String(Number(pageCfg.gridCols) === 2 ? 2 : 3), function (v) {
            pageCfg.gridCols = Number(v) === 2 ? 2 : 3;
            chg();
            renderInspector();
          }));
          section(body, 'Live serial slots (optional)');
          body.appendChild(fText('slots.json URL (optional)', pageCfg.slotsUrl || '', function (v) {
            pageCfg.slotsUrl = v; chg();
          }, { url: true, ph: 'data/slots.json or https://...' }));
          body.appendChild(h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' },
            sb('Export slots.json', function () { exportSlotsJson(pageCfg); }),
            sb('View slots.json schema', function () {
              var schemaSample = JSON.stringify({
                updatedAt: '2026-12-29T12:00:00Z',
                products: {
                  'shop-item-1': [
                    { serial: '01/05', price: '$1', status: 'claimed', whopUrl: 'https://whop.com/...', buyerHandle: '@buyer', claimedAt: '2026-12-29' },
                    { serial: '02/05', price: '$4', status: 'available', whopUrl: 'https://whop.com/...', buyerHandle: '', claimedAt: '' }
                  ]
                }
              }, null, 2);
              sheet('Expected data/slots.json schema', function (sBody, close) {
                sBody.appendChild(h('p', { class: 'note', text: 'Fetched with ?v=<timestamp> cache-busting and merged by productId + serial over inline site.json defaults. Ready for a Whop webhook -> Cloudflare Worker -> GitHub Actions flow.' }));
                sBody.appendChild(h('pre', { class: 'shop-slots-schema-pre', text: schemaSample }));
                sBody.appendChild(h('div', { class: 'row' },
                  sb('Copy schema', function () {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                      navigator.clipboard.writeText(schemaSample).then(function () { toast('Copied schema JSON'); }).catch(function () { toast('Copy failed'); });
                    } else toast('Clipboard unavailable');
                  }, 'primary'),
                  sb('Close', close)
                ));
              });
            })
          ));
          body.appendChild(h('p', { class: 'note', text: 'Expected keys: products[productId][] with serial, price, status, whopUrl, buyerHandle, claimedAt (plus optional note). Leave empty to read inline from site.json.' }));
        }

        if (!isShop) {
          var curPreset = normCustomPagePreset(pageCfg.layoutPreset);
          section(body, 'Layout preset');
          body.appendChild(fSelect('Layout Preset', CUSTOM_PAGE_PRESETS, curPreset, function (nextVal) {
            var nextP = normCustomPagePreset(nextVal);
            if (nextP === curPreset) return;
            function commitPreset() {
              applyCustomPagePreset(pageCfg, nextP);
              chg();
              renderInspector();
            }
            if (hasCustomPageContent(pageCfg)) {
              sheet('Switch layout preset?', function (sBody, close) {
                sBody.appendChild(h('p', { class: 'note', text: 'Switching to ' + (CUSTOM_PAGE_PRESETS.find(function (o) { return o[0] === nextP; }) || [nextP, nextP])[1] + ' replaces this page layout fields with fresh starter content. You can still Undo from the top bar.' }));
                sBody.appendChild(h('div', { class: 'row' },
                  sb('Apply preset', function () { close(); commitPreset(); }, 'primary'),
                  sb('Keep current', function () { close(); renderInspector(); })
                ));
              });
            } else {
              commitPreset();
            }
          }));

          var cpHoverOpts = [
            ['straighten-3', 'Straighten + 3deg'],
            ['zoom-in', 'Zoom in'],
            ['lift', 'Lift'],
            ['tilt-3d', 'Tilt 3D'],
            ['press-reset', 'Press reset'],
            ['none', 'None']
          ];
          if (curPreset !== 'blank') {
            var ld = normalizeCustomLayoutData(curPreset, pageCfg.layoutData);
            pageCfg.layoutData = ld;
            if (curPreset === 'about') {
              if (!Array.isArray(ld.blocks)) ld.blocks = defaultCustomLayoutData('about').blocks;
              var stampIdx = -1;
              for (var si = 0; si < ld.blocks.length; si++) {
                if (ld.blocks[si] && ld.blocks[si].type === 'stamp') { stampIdx = si; break; }
              }
              section(body, 'Brand Stamp');
              var stampQuick = h('div', { class: 'ab-stamp-quick' });
              if (stampIdx >= 0) {
                var stBlk = ld.blocks[stampIdx];
                stampQuick.appendChild(fSwitch('Show Brand Stamp', stBlk.visible !== false, function (v) {
                  toggleAboutBlockVisible(pageCfg.id, stBlk.id);
                }));
                stampQuick.appendChild(fPicture('about-stamp-' + stBlk.id, function () { return stBlk.src || ''; }, function (p) {
                  stBlk.src = p; chg(); renderInspector();
                }, 'Transparent PNGs keep their clear background. Uncropped at natural ratio.'));
                stampQuick.appendChild(h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' },
                  sb('Select & position stamp', function () {
                    select('aboutBlock', stampIdx, { pageId: pageCfg.id, id: stBlk.id });
                  }, 'primary'),
                  sb('Remove stamp', function () {
                    deleteAboutBlock(pageCfg.id, stBlk.id);
                  }, '', 'trash')
                ));
              } else {
                stampQuick.appendChild(h('p', { class: 'note', text: 'Add your Brand Stamp image to display and freely reposition it on the About page.' }));
                stampQuick.appendChild(sb('+ Add Brand Stamp', function () {
                  var newStamp = defaultAboutBlock('stamp');
                  ld.blocks.push(newStamp);
                  changed();
                  select('aboutBlock', ld.blocks.length - 1, { pageId: pageCfg.id, id: newStamp.id });
                }, 'primary'));
              }
              body.appendChild(stampQuick);

              section(body, 'About blocks (' + ld.blocks.length + ')');
              body.appendChild(h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap;margin-bottom:8px' },
                sb('+ Add Text', function () { var nb = defaultAboutBlock('text'); ld.blocks.push(nb); changed(); select('aboutBlock', ld.blocks.length - 1, { pageId: pageCfg.id, id: nb.id }); }, 'primary'),
                sb('+ Add Heading', function () { var nb = defaultAboutBlock('heading'); ld.blocks.push(nb); changed(); select('aboutBlock', ld.blocks.length - 1, { pageId: pageCfg.id, id: nb.id }); }),
                sb('+ Add Button', function () { var nb = defaultAboutBlock('button'); ld.blocks.push(nb); changed(); select('aboutBlock', ld.blocks.length - 1, { pageId: pageCfg.id, id: nb.id }); }),
                sb('+ Add Image / Video', function () { var nb = defaultAboutBlock('media'); ld.blocks.push(nb); changed(); select('aboutBlock', ld.blocks.length - 1, { pageId: pageCfg.id, id: nb.id }); }),
                sb('+ Add Stamp', function () { var nb = defaultAboutBlock('stamp'); ld.blocks.push(nb); changed(); select('aboutBlock', ld.blocks.length - 1, { pageId: pageCfg.id, id: nb.id }); })
              ));
              if (!ld.blocks.length) {
                body.appendChild(h('p', { class: 'note', text: 'No blocks yet. Add text, headings, buttons, media, or a Brand Stamp above.' }));
              }
              ld.blocks.forEach(function (blk, bi) {
                if (!blk) return;
                var abId = blk.id;
                var isAbSel = !!(sel && sel.t === 'aboutBlock' && sel.pageId === pageCfg.id && sel.id === abId);
                var cardEl = h('div', { class: 'hb-ed-card' + (isAbSel ? ' is-selected' : '') });
                var pretty = aboutBlockLabel(blk);
                var snippet = blk.type === 'button' ? (blk.label || 'Button')
                  : (blk.type === 'media' ? (blk.caption || (blk.src ? 'Media uploaded' : 'No file yet'))
                  : (blk.type === 'stamp' ? (blk.heading || (blk.src ? 'Stamp uploaded' : 'Upload stamp'))
                  : String(blk.text || '').replace(/\s+/g, ' ').trim().slice(0, 38)));
                var subLine = (blk.visible !== false ? 'Visible' : 'Hidden') + (snippet ? (' · ' + snippet) : '');
                cardEl.appendChild(h('div', { class: 'erow' },
                  h('div', { class: 'erow-info' },
                    h('strong', { text: (bi + 1) + '. ' + pretty }),
                    h('small', { text: subLine })
                  ),
                  h('button', { class: 'sbtn', type: 'button', text: 'Select', onclick: function () { select('aboutBlock', bi, { pageId: pageCfg.id, id: abId }); } }),
                  h('button', { class: 'ib', type: 'button', 'aria-label': blk.visible !== false ? 'Hide block' : 'Show block', title: blk.visible !== false ? 'Hide' : 'Show', onclick: function () { toggleAboutBlockVisible(pageCfg.id, abId); } }, icon(blk.visible !== false ? 'eye' : 'eyeOff', 15)),
                  h('button', { class: 'ib', type: 'button', 'aria-label': 'Move up', title: 'Move up', onclick: function () { moveAboutBlock(pageCfg.id, abId, -1); } }, icon('up', 15)),
                  h('button', { class: 'ib', type: 'button', 'aria-label': 'Move down', title: 'Move down', onclick: function () { moveAboutBlock(pageCfg.id, abId, 1); } }, icon('down', 15)),
                  h('button', { class: 'ib', type: 'button', 'aria-label': 'Duplicate block', title: 'Duplicate', onclick: function () { duplicateAboutBlock(pageCfg.id, abId); } }, icon('copy', 15)),
                  h('button', { class: 'ib', type: 'button', 'aria-label': 'Delete block', title: 'Delete', onclick: function () { deleteAboutBlock(pageCfg.id, abId); } }, icon('trash', 15))
                ));
                var cardBody = h('div', { class: 'hb-ed-body' });
                renderAboutBlockFields(cardBody, pageCfg, abId, cpHoverOpts, false);
                cardEl.appendChild(cardBody);
                body.appendChild(cardEl);
              });
              body.appendChild(fSwitch('Show optional file index', ld.showFileIndex === true, function (v) { ld.showFileIndex = !!v; chg(); renderInspector(); }));
              if (ld.showFileIndex === true) {
                renderFileIndexEditor(body, pageCfg);
              }
            } else if (curPreset === 'split') {
              section(body, 'Split Editorial');
              body.appendChild(fSeg('Visual side', [['left', 'Visual Left'], ['right', 'Visual Right']], ld.visualSide === 'right' ? 'right' : 'left', function (v) {
                ld.visualSide = v; chg(); renderInspector();
              }));
              body.appendChild(fText('Headline', ld.headline || '', function (v) { ld.headline = v; chg(); }));
              body.appendChild(fArea('Copy (multi-line)', ld.bodyText || '', function (v) { ld.bodyText = v; chg(); }, 5));
              body.appendChild(fText('Optional CTA label', ld.ctaLabel || '', function (v) { ld.ctaLabel = v; chg(); }));
              body.appendChild(fText('Optional CTA URL', ld.ctaUrl || '', function (v) { ld.ctaUrl = v; chg(); }, { url: true, ph: 'https://...' }));
              body.appendChild(fPicture('split-visual', function () { return ld.image || ''; }, function (p) { ld.image = p; chg(); }, 'Uncropped visual paired beside the copy.'));
              body.appendChild(fText('Image caption (optional)', ld.imageCaption || '', function (v) { ld.imageCaption = v; chg(); }));
              body.appendChild(fSelect('Hover preset', cpHoverOpts, ld.hoverPreset || 'straighten-3', function (v) { ld.hoverPreset = v; chg(); }));
            } else if (curPreset === 'gallery') {
              section(body, 'Gallery Stack');
              body.appendChild(fSwitch('Enable card tilt', ld.tiltEnabled !== false, function (v) { ld.tiltEnabled = v; chg(); renderInspector(); }));
              body.appendChild(fSelect('Hover preset', cpHoverOpts, ld.hoverPreset || 'straighten-3', function (v) { ld.hoverPreset = v; chg(); }));
              if (!Array.isArray(ld.blocks)) ld.blocks = [];
              ld.blocks.forEach(function (blk, bi) {
                if (!blk) return;
                var gCard = h('div', { class: 'hb-ed-card' });
                gCard.appendChild(h('div', { class: 'erow' },
                  h('div', { class: 'erow-info' }, h('strong', { text: 'Block ' + (bi + 1) })),
                  bi > 0 ? h('button', { class: 'ib', type: 'button', 'aria-label': 'Move up', onclick: function () { var t = ld.blocks[bi - 1]; ld.blocks[bi - 1] = ld.blocks[bi]; ld.blocks[bi] = t; chg(); renderInspector(); } }, icon('up', 15)) : null,
                  bi < ld.blocks.length - 1 ? h('button', { class: 'ib', type: 'button', 'aria-label': 'Move down', onclick: function () { var t = ld.blocks[bi + 1]; ld.blocks[bi + 1] = ld.blocks[bi]; ld.blocks[bi] = t; chg(); renderInspector(); } }, icon('down', 15)) : null,
                  h('button', { class: 'ib', type: 'button', 'aria-label': 'Delete block', onclick: function () { ld.blocks.splice(bi, 1); chg(); renderInspector(); } }, icon('trash', 15))
                ));
                var gBody = h('div', { class: 'hb-ed-body' });
                gBody.appendChild(fPicture('gallery-' + bi, function () { return blk.image || ''; }, function (p) { blk.image = p; chg(); }));
                gBody.appendChild(fText('Caption', blk.caption || '', function (v) { blk.caption = v; chg(); }));
                if (ld.tiltEnabled !== false) {
                  gBody.appendChild(fRange('Tilt angle', -8, 8, 0.5, function () { return typeof blk.tiltDeg === 'number' ? blk.tiltDeg : (bi % 2 === 0 ? -1.5 : 1.5); }, function (v) { blk.tiltDeg = v; chg(); }, 'deg'));
                }
                gCard.appendChild(gBody);
                body.appendChild(gCard);
              });
              body.appendChild(sb('+ Add gallery block', function () {
                ld.blocks.push({ id: uid(), image: '', caption: 'Frame ' + ('0' + (ld.blocks.length + 1)).slice(-2) + ' caption', tiltDeg: ld.blocks.length % 2 === 0 ? -1.5 : 1.5 });
                chg();
                renderInspector();
              }, 'primary'));
            }
          }
        }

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
      { n: 'Size & Font', f: function (body) {
        var hasShopPopup = isShop || normCustomPagePreset(pageCfg.layoutPreset) !== 'about';
        var prevTarget = (pageCfg.items || [])[0];
        renderSizeAndFontSection(body, {
          obj: pageCfg,
          minScale: 60,
          maxScale: 200,
          deskDefault: 100,
          tabDefault: 100,
          phoneDefault: 100,
          getDesk: function () { return Number(pageCfg.scale) || (S.workPage && Number(S.workPage.scale)) || 100; },
          headKey: 'fontHead',
          bodyKey: 'fontBody',
          descKey: isShop ? 'fontDesc' : '',
          headDefault: pageCfg.font ? ((FONTS[pageCfg.font] && FONTS[pageCfg.font].name) || 'Legacy font') : 'Global default',
          bodyDefault: pageCfg.font ? ((FONTS[pageCfg.font] && FONTS[pageCfg.font].name) || 'Legacy font') : 'Global default',
          descDefault: 'Same as Secondary Font',
          fontHint: isShop
            ? 'Main Font controls page title, card headings, and all button labels including Back. Secondary Font controls intro copy, handles, tags, and metadata. Description Font controls Shop product description text only (defaults to Secondary Font when unset).'
            : 'Main Font controls page title, card headings, and all button labels including Back. Secondary Font controls intro copy, descriptions, handles, tags, and metadata.',
          uploadHint: 'Drop .woff2, .woff, .ttf, or .otf font files above or scan assets/ to use them on this page.',
          onUploadFont: function (entry) { if (entry && entry.id) { pageCfg.fontHead = entry.id; } },
          popup: hasShopPopup ? {
            deskKey: 'modalScaleDesk',
            tabKey: 'modalScaleTab',
            phoneKey: 'modalScalePhone',
            deskLabel: 'Popup scale (desktop)',
            tabLabel: 'Popup scale (tablet)',
            phoneLabel: 'Popup scale (phone)',
            onSync: syncOpenShopModal,
            previewBtn: function () {
              if (!prevTarget) return null;
              return sb(shopModalEl && shopModalEl.isConnected ? 'Close preview' : 'Preview popup', function () {
                if (shopModalEl && shopModalEl.isConnected) closeShopModal();
                else {
                  var tv = isShop ? 'shop' : pageCfg.id;
                  if (window.__testlabsCurrentView && window.__testlabsCurrentView() !== tv && window.__testlabsGo) {
                    window.__testlabsGo(tv);
                  }
                  openShopModal(prevTarget, pageCfg);
                }
                renderInspector();
              }, 'primary');
            },
            hint: 'Scales the product preview popup separately on desktop, tablet, and phone.'
          } : null,
          extraLayout: function (box) {
            box.appendChild(fRange('Container width (0 = Default)', 0, 1680, 20, function () {
              return Number(pageCfg.maxWidth) || 0;
            }, function (v) { pageCfg.maxWidth = v > 0 ? Math.max(600, Math.min(1800, v)) : 0; applyLayout(); }, ' px'));
            box.appendChild(fRange('Spacing / gap', 0, 96, 4, function () {
              return pageCfg.spacing != null ? Number(pageCfg.spacing) : (isShop ? 24 : 40);
            }, function (v) { pageCfg.spacing = v; applyLayout(); }, ' px'));
          }
        });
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
            id: uid(), title: 'New item', tag: '01', description: '', image: '', url: '', downloadUrl: '', ctaLabel: '',
            openTarget: 'panel', pricingMode: 'paid', ribbonLabel: '', ribbonBg: '#d9d9d9', ribbonFg: '#0e0e0e', slots: [],
            bg: '#181818', fg: '#d9d9d9', border: '#d9d9d9'
          });
          if (isShop) pageCfg.products = pageCfg.items;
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
        var descField = fArea('Description (inside preview)', sit.description, function (v) { sit.description = v; chg(); }, 3);
        body.appendChild(descField);
        var descTa = descField.querySelector('textarea');
        if (descTa && window.TestlabsShopMD && window.TestlabsShopMD.enhanceEditorTextarea) {
          window.TestlabsShopMD.enhanceEditorTextarea(descTa, {
            onChange: function (v) { sit.description = v; chg(); }
          });
        }
        body.appendChild(fText('Card button label (optional)', sit.ctaLabel, function (v) { sit.ctaLabel = v; chg(); }, { ph: 'Leave blank to click card' }));

        section(body, 'Preview window scale');
        body.appendChild(fSwitch('Custom scale for this product only', !!sit.customModalScale, function (v) {
          sit.customModalScale = v;
          if (v) {
            if (!sit.modalScaleDesk) sit.modalScaleDesk = Number(pageCfg.modalScaleDesk) || 100;
            if (!sit.modalScaleTab) sit.modalScaleTab = Number(pageCfg.modalScaleTab) || 100;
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
        body.appendChild(fRange('Window scale (tablet)', 60, 150, 5, function () {
          return sit.customModalScale ? (Number(sit.modalScaleTab) || Number(pageCfg.modalScaleTab) || 100) : (Number(pageCfg.modalScaleTab) || 100);
        }, function (v) {
          if (sit.customModalScale) sit.modalScaleTab = v;
          else pageCfg.modalScaleTab = v;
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
            sit.modalScaleTab = 100;
            sit.modalScalePhone = 100;
          } else {
            pageCfg.modalScaleDesk = 100;
            pageCfg.modalScaleTab = 100;
            pageCfg.modalScalePhone = 100;
          }
          chg();
          syncOpenShopModal();
          renderInspector();
        }));
        body.appendChild(h('p', { class: 'note', text: sit.customModalScale ? 'Applies only to this product popup.' : 'Applies to all product popups on this page.' }));

        section(body, 'Pricing & Ribbon');
        body.appendChild(fSeg('Pricing mode', [['free', 'Free'], ['paid', 'Paid'], ['serial', 'Serial']], sit.pricingMode || 'paid', function (v) {
          sit.pricingMode = v;
          if (v === 'free' && !sit.ribbonLabel) sit.ribbonLabel = 'FREE';
          if (v === 'serial' && (!Array.isArray(sit.slots) || !sit.slots.length)) {
            sit.slots = [
              { id: uid(), serial: '01/05', price: '$1', whopUrl: '', status: 'available', buyerHandle: '', claimedAt: '' }
            ];
          }
          chg();
          renderInspector();
        }));
        body.appendChild(fText('Ribbon label (optional)', sit.ribbonLabel || '', function (v) { sit.ribbonLabel = v; chg(); }, { ph: '$1 to $250 or FREE' }));
        body.appendChild(fColor('Ribbon background', function () { return sit.ribbonBg || '#d9d9d9'; }, function (v) { sit.ribbonBg = v; }, BTN_SWATCHES));
        body.appendChild(fColor('Ribbon text', function () { return sit.ribbonFg || '#0e0e0e'; }, function (v) { sit.ribbonFg = v; }, BTN_SWATCHES));
        if (sit.pricingMode === 'free') {
          body.appendChild(fText('Free / direct download URL', sit.downloadUrl || '', function (v) { sit.downloadUrl = v; chg(); }, { url: true, ph: 'https://whop.com/... or R2 zip' }));
        }

        section(body, 'Link destination');
        if (sit.pricingMode === 'serial') {
          var cardSt = computeSlotStates(sit.slots);
          var cardAct = cardSt.activeSlot;
          var autoMsg = cardSt.soldOut
            ? 'Batch sealed: all slots are claimed.'
            : (cardAct
                ? ('Auto-linked to active slot: UNIT ' + cardAct.serial + (cardAct.price ? (' (' + cardAct.price + ')') : ''))
                : 'No active slot set to Available yet.');
          body.appendChild(h('p', { class: 'shop-slot-autolink', text: autoMsg }));
          if (cardAct && !cardAct.whopUrl) {
            body.appendChild(h('p', { class: 'shop-slot-warn', text: 'Add a Link URL to UNIT ' + cardAct.serial + ' in the Slots tab to activate the main BUY button.' }));
          }
        } else {
          body.appendChild(fText('Link URL', sit.url, function (v) { sit.url = v; chg(); }, { url: true, ph: 'https://whop.com/...' }));
        }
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
          if (sit.pricingMode === 'serial') {
            var btnSt = computeSlotStates(sit.slots);
            var btnAct = btnSt.activeSlot;
            var btnAutoMsg = btnSt.soldOut
              ? 'Batch sealed: all slots are claimed.'
              : (btnAct
                  ? ('Auto-linked to active slot: UNIT ' + btnAct.serial + (btnAct.price ? (' (' + btnAct.price + ')') : ''))
                  : 'No active slot set to Available yet.');
            body.appendChild(h('p', { class: 'shop-slot-autolink', text: btnAutoMsg }));
            if (btnAct && !btnAct.whopUrl) {
              body.appendChild(h('p', { class: 'shop-slot-warn', text: 'Add a Link URL to UNIT ' + btnAct.serial + ' in the Slots tab to activate the main BUY button.' }));
            }
            body.appendChild(fText('Serial button template', sit.serialCtaTemplate || '', function (v) { sit.serialCtaTemplate = v; chg(); }, { ph: 'BUY {TITLE} · {PRICE} ({SERIAL})' }));
          } else {
            body.appendChild(fText('Main button label', sit.ctaLabel, function (v) { sit.ctaLabel = v; chg(); }, { ph: 'Get / Open' }));
            body.appendChild(fText('Main button URL', sit.url, function (v) { sit.url = v; chg(); }, { url: true, ph: 'https://…' }));
            body.appendChild(fSeg('Open main link in', [['newtab', 'New tab'], ['same', 'Same tab']], sit.primaryTarget || 'newtab', function (v) {
              sit.primaryTarget = v; chg();
            }));
          }
          body.appendChild(fSeg('Main button style', [['accent', 'Accent'], ['solid', 'Solid'], ['outline', 'Outline']], sit.ctaStyle || 'accent', function (v) {
            sit.ctaStyle = v; chg();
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
      } },
      { n: 'Slots', f: function (body) {
        appendPreviewToggle(body);
        section(body, 'Sequential serial slots');
        if (!Array.isArray(sit.slots)) sit.slots = [];
        body.appendChild(fSwitch('Enable serialized drop mode', sit.pricingMode === 'serial', function (v) {
          sit.pricingMode = v ? 'serial' : 'paid';
          chg();
          renderInspector();
        }));
        var st = computeSlotStates(sit.slots);
        body.appendChild(h('p', { class: 'note', text: 'Unlimited slots supported. Slot i is clickable ONLY when every earlier slot (01 to i-1) is marked Claimed. Later slots set to Available auto-lock at render time.' }));
        body.appendChild(sb('+ Add Slot', function () {
          var nextIdx = sit.slots.length + 1;
          var totalStr = nextIdx < 10 ? ('0' + nextIdx) : String(nextIdx);
          sit.slots.push({
            id: uid(), serial: totalStr, price: '', whopUrl: '', note: '', status: nextIdx === 1 ? 'available' : 'locked',
            buyerHandle: '', claimedAt: ''
          });
          sit.pricingMode = 'serial';
          chg();
          renderInspector();
        }, 'primary'));
        sit.slots.forEach(function (sl, k) {
          if (!sl) return;
          var sRow = st.rows[k];
          var box = h('div', { class: 'colorf' });
          var upBtn = h('button', {
            class: 'ib',
            type: 'button',
            'aria-label': 'Move slot up',
            title: 'Move Up',
            disabled: k === 0 ? 'disabled' : null,
            onclick: function () {
              if (k <= 0) return;
              var tmp = sit.slots[k - 1];
              sit.slots[k - 1] = sit.slots[k];
              sit.slots[k] = tmp;
              chg();
              renderInspector();
            }
          }, icon('up', 14));
          var downBtn = h('button', {
            class: 'ib',
            type: 'button',
            'aria-label': 'Move slot down',
            title: 'Move Down',
            disabled: k === sit.slots.length - 1 ? 'disabled' : null,
            onclick: function () {
              if (k >= sit.slots.length - 1) return;
              var tmp = sit.slots[k + 1];
              sit.slots[k + 1] = sit.slots[k];
              sit.slots[k] = tmp;
              chg();
              renderInspector();
            }
          }, icon('down', 14));
          var delBtn = h('button', {
            class: 'ib',
            type: 'button',
            'aria-label': 'Delete slot',
            title: 'Delete',
            onclick: function () {
              sit.slots.splice(k, 1);
              chg();
              renderInspector();
            }
          }, icon('trash', 15));
          var head = h('div', { class: 'chead' },
            h('span', { text: 'Unit ' + (sl.serial || (k + 1 < 10 ? ('0' + (k + 1)) : String(k + 1))) + ' (' + sRow.status.toUpperCase() + ')' }),
            h('div', { class: 'row', style: 'gap:4px' }, upBtn, downBtn, delBtn)
          );
          box.appendChild(head);
          box.appendChild(fText('Serial label', sl.serial || '', function (v) { sl.serial = v; chg(); }, { ph: '01/05' }));
          box.appendChild(fText('Price', sl.price || '', function (v) { sl.price = v; chg(); }, { ph: '$1' }));
          box.appendChild(fText('Link URL', sl.whopUrl || '', function (v) { sl.whopUrl = v; chg(); }, { url: true, ph: 'https://whop.com/...' }));
          box.appendChild(fArea('Description / Note', sl.note || '', function (v) { sl.note = v; chg(); }, 2));
          box.appendChild(fSelect('Status', [
            ['available', 'Available'],
            ['locked', 'Locked'],
            ['closed', 'Closed by Lab'],
            ['claimed', 'Claimed']
          ], sl.status || 'locked', function (v) { sl.status = v; chg(); renderInspector(); }));
          if (sRow.forcedLock) {
            box.appendChild(h('p', { class: 'shop-slot-warn', text: 'Auto-locked on live site until unit ' + sRow.unlockAfter + ' is Claimed.' }));
          }
          if (st.activeSlot && st.activeSlot.index === k && !sRow.whopUrl) {
            box.appendChild(h('p', { class: 'shop-slot-warn', text: 'Active slot needs a Link URL to enable the main BUY button.' }));
          }
          box.appendChild(fText('Buyer @handle', sl.buyerHandle || '', function (v) { sl.buyerHandle = sanitizeBuyerHandle(v); chg(); }, { ph: '@handle' }));
          box.appendChild(fText('Date', sl.claimedAt || '', function (v) { sl.claimedAt = v; chg(); }, { ph: '2026-12-29' }));
          body.appendChild(box);
        });
        body.appendChild(sb('+ Add Slot', function () {
          var nextIdx = sit.slots.length + 1;
          var totalStr = nextIdx < 10 ? ('0' + nextIdx) : String(nextIdx);
          sit.slots.push({
            id: uid(), serial: totalStr, price: '', whopUrl: '', note: '', status: nextIdx === 1 ? 'available' : 'locked',
            buyerHandle: '', claimedAt: ''
          });
          sit.pricingMode = 'serial';
          chg();
          renderInspector();
        }, 'primary'));
        body.appendChild(sb('Export slots.json', function () { exportSlotsJson(pageCfg); }));
      } }
    ];
  }

  function panelTabs(t, i) {
    if (t === 'overall') return [{ n: 'Look', f: tabLook }, { n: 'Type', f: tabPageFonts }, { n: 'Motion', f: tabScreens }, { n: 'Palette', f: function (body) { tabFloatingPalette(body, 'home'); } }, { n: 'Editor', f: tabEditorAccess }, { n: 'Publish', f: tabPagePublish }];
    if (t === 'floatingItem') return tabFloatingItemEditor(i);
    if (t === 'homeBlock') return [{ n: 'Block', f: function (body) {
      var hbArrInit = ensureHomeBlocks(S.landing);
      var initial = (sel && sel.id) ? findHomeBlock(S.landing, sel.id) : hbArrInit[i];
      if (!initial) return;
      var blockId = initial.id;
      if (sel && sel.t === 'homeBlock') {
        sel.id = blockId;
        sel.i = findHomeBlockIndex(S.landing, blockId);
      }
      function getBlk() { return findHomeBlock(S.landing, blockId); }
      function getBlkIdx() { return findHomeBlockIndex(S.landing, blockId); }
      var typeTitle = initial.type === 'scroll-text-reveal' ? 'Scroll reveal text'
        : (initial.type === 'stylized-text' ? 'Stylized text' : 'Image / Video');
      section(body, typeTitle);
      body.appendChild(fSwitch('Show on page', initial.visible !== false, function (v) {
        var b = getBlk(); if (!b) return;
        b.visible = !!v;
        chg();
        renderInspector();
      }));
      if (initial.type === 'scroll-text-reveal') {
        body.appendChild(fArea('Reveal statement', initial.text, function (v) {
          var b = getBlk(); if (!b) return;
          b.text = v; chg();
        }, 4, { syncKey: 'hb-text-' + blockId }));
      } else if (initial.type === 'stylized-text') {
        body.appendChild(fText('Heading', initial.heading, function (v) {
          var b = getBlk(); if (!b) return;
          b.heading = v; chg();
        }, { ph: 'HEADLINE', syncKey: 'hb-head-' + blockId }));
        body.appendChild(fArea('Body (optional)', initial.body, function (v) {
          var b = getBlk(); if (!b) return;
          b.body = v; chg();
        }, 3, { syncKey: 'hb-body-' + blockId }));
        body.appendChild(fSwitch('Accent red', initial.accent === true, function (v) {
          var b = getBlk(); if (!b) return;
          b.accent = !!v; chg();
        }));
        body.appendChild(fSeg('Size', [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']], initial.size || 'lg', function (v) {
          var b = getBlk(); if (!b) return;
          b.size = (v === 'sm' || v === 'md' || v === 'lg') ? v : 'lg'; chg();
        }));
      } else if (initial.type === 'media') {
        body.appendChild(fSeg('Type', [['image', 'Image'], ['video', 'Video']], initial.mediaKind || 'image', function (v) {
          var b = getBlk(); if (!b) return;
          b.mediaKind = v === 'video' ? 'video' : 'image'; chg(); renderInspector();
        }));
        if (initial.mediaKind === 'video') {
          body.appendChild(fText('Video URL (mp4/webm)', initial.src, function (v) {
            var b = getBlk(); if (!b) return;
            b.src = v; chg();
          }, { ph: 'assets/clip.mp4 or https://...' }));
          body.appendChild(fSwitch('Show video controls', initial.controls === true, function (v) {
            var b = getBlk(); if (!b) return;
            b.controls = !!v; chg();
          }));
        } else {
          body.appendChild(fPicture('homeblock-' + blockId, function () {
            var b = getBlk(); return b ? (b.src || '') : '';
          }, function (p) {
            var b = getBlk(); if (!b) return;
            b.src = p; chg();
          }, 'Shown uncropped at natural aspect ratio.'));
        }
        body.appendChild(fText('Caption (optional)', initial.caption, function (v) {
          var b = getBlk(); if (!b) return;
          b.caption = v; chg();
        }, { syncKey: 'hb-cap-' + blockId }));
        body.appendChild(fSeg('Width preset', [['narrow', 'Narrow'], ['wide', 'Wide'], ['full', 'Full']], initial.width || 'wide', function (v) {
          var b = getBlk(); if (!b) return;
          b.width = (v === 'narrow' || v === 'wide' || v === 'full') ? v : 'wide'; chg();
        }));
      }
      section(body, 'Width, position & alignment');
      appendMain1LayoutControls(body, getBlk, {
        defaultBoxPos: 'left',
        defaultTextAlign: 'left',
        includeLineSpacing: initial.type !== 'media',
        defaultLineHeight: initial.type === 'stylized-text' ? 0.96 : 1.08
      });
      section(body, 'Order & actions');
      body.appendChild(h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' },
        sb('Duplicate block', function () { duplicateHomeBlock(blockId); }, '', 'copy'),
        sb('Move up', function () { moveHomeBlock(blockId, -1); }),
        sb('Move down', function () { moveHomeBlock(blockId, 1); }),
        sb('Delete block', function () { deleteHomeBlock(blockId); }, '', 'trash'),
        sb('All Main 1 settings', function () { select('screenMain1', 0); })
      ));
    } }];
    if (t === 'aboutBlock') return [{ n: 'Block', f: function (body) {
      var abPg = findCustomPage(sel && sel.pageId);
      if (!abPg) return;
      var abList = ensureAboutBlocks(abPg);
      var abInit = (sel && sel.id) ? findAboutBlock(abPg, sel.id) : abList[i];
      if (!abInit) return;
      var abId = abInit.id;
      if (sel && sel.t === 'aboutBlock') {
        sel.id = abId;
        sel.i = findAboutBlockIndex(abPg, abId);
      }
      var abHoverOpts = [
        ['straighten-3', 'Straighten + 3deg'],
        ['zoom-in', 'Zoom in'],
        ['lift', 'Lift'],
        ['tilt-3d', 'Tilt 3D'],
        ['press-reset', 'Press reset'],
        ['none', 'None']
      ];
      section(body, aboutBlockLabel(abInit));
      var cardBox = h('div', { class: 'hb-ed-card is-selected' });
      cardBox.appendChild(fSwitch('Show on page', abInit.visible !== false, function () {
        toggleAboutBlockVisible(abPg.id, abId);
      }));
      renderAboutBlockFields(cardBox, abPg, abId, abHoverOpts, true);
      body.appendChild(cardBox);
      section(body, 'Order & actions');
      body.appendChild(h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' },
        sb('Duplicate', function () { duplicateAboutBlock(abPg.id, abId); }, '', 'copy'),
        sb('Move up', function () { moveAboutBlock(abPg.id, abId, -1); }),
        sb('Move down', function () { moveAboutBlock(abPg.id, abId, 1); }),
        sb('Delete', function () { deleteAboutBlock(abPg.id, abId); }, '', 'trash'),
        sb('Back to ' + (abPg.title || 'About'), function () { select('customPage', 0, { pageId: abPg.id }); })
      ));
    } }];
    if (t === 'page') return [
      { n: 'Content', f: tabNetworkContent },
      { n: 'Size & Font', f: tabNetworkSizeAndFont }
    ];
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
          body.appendChild(sb('Main 2 shared settings', function () { select('screenMain2', 0); }));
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

    if (t === 'screenMain1' || t === 'screenChoose') {
      var L1 = S.landing;
      return [
        { n: 'Content', f: function (body) {
          section(body, 'Top bar');
          body.appendChild(fText('Brand', L1.brand, function (v) { L1.brand = v; chg(); }, { ph: 'Testlabs' }));
          body.appendChild(fText('Status line', L1.status, function (v) { L1.status = v; chg(); }, { ph: 'Open for work' }));
          body.appendChild(fSwitch('Show UTC clock (desktop & tablet)', L1.showClock !== false, function (v) { L1.showClock = v; chg(); renderInspector(); }));

          section(body, 'Opening headline');
          if (!L1.intro || typeof L1.intro !== 'object') {
            L1.intro = { enabled: true, showCue: true, headline: 'Built in the dark.', cueLabel: 'Scroll to explore', maxWidth: 0, boxPos: 'center', textAlign: 'center', offsetX: 0, offsetY: 0 };
          }
          body.appendChild(fSwitch('Show statement hero', L1.intro.enabled !== false, function (v) {
            L1.intro.enabled = v; chg(); renderInspector();
          }));
          var curPreset = INTRO_PRESETS.indexOf(L1.intro.headline) >= 0 ? L1.intro.headline : '__custom__';
          var presetOpts = INTRO_PRESETS.map(function (p) { return [p, p]; }).concat([['__custom__', 'Custom']]);
          body.appendChild(fSelect('Headline preset', presetOpts, curPreset, function (v) {
            if (v !== '__custom__') {
              L1.intro.headline = v;
              chg();
              renderInspector();
            }
          }));
          body.appendChild(fArea('Headline (Enter creates a line break)', L1.intro.headline || '', function (v) {
            L1.intro.headline = v; chg();
          }, 2, { syncKey: 'main1-hero-headline' }));
          appendMain1LayoutControls(body, function () { return L1.intro; }, { defaultBoxPos: 'center', defaultTextAlign: 'center', defaultLineHeight: 0.9 });

          section(body, 'Scroll to explore button');
          body.appendChild(fSwitch('Show Scroll cue button', L1.intro.showCue !== false, function (v) {
            L1.intro.showCue = !!v; chg(); renderInspector();
          }));
          body.appendChild(fText('Button label (leave empty to hide)', L1.intro.cueLabel != null ? L1.intro.cueLabel : '', function (v) {
            L1.intro.cueLabel = v; chg();
          }, { ph: 'Hidden when blank', syncKey: 'main1-cue-label' }));
          body.appendChild(h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' },
            sb('Hide / Clear', function () {
              L1.intro.showCue = false;
              L1.intro.cueLabel = '';
              chg(); renderInspector();
            }),
            sb('Restore default', function () {
              L1.intro.showCue = true;
              L1.intro.cueLabel = 'Scroll to explore';
              chg(); renderInspector();
            })
          ));

          section(body, 'Intro blocks');
          var hbArr = ensureHomeBlocks(L1);
          body.appendChild(h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap;margin-bottom:8px' },
            sb('+ Add Scroll Reveal Text', function () {
              hbArr.push(normalizeHomeBlock({ type: 'scroll-text-reveal', text: 'Built slowly in the dark. Scroll to reveal each word.' }));
              chg(); renderInspector();
            }, 'primary'),
            sb('+ Add Stylized Text', function () {
              hbArr.push(normalizeHomeBlock({ type: 'stylized-text', heading: 'SHARP GEOMETRY', body: 'Clean signal, zero noise.', accent: true, size: 'lg' }));
              chg(); renderInspector();
            }),
            sb('+ Add Image / Video', function () {
              hbArr.push(normalizeHomeBlock({ type: 'media', mediaKind: 'image', src: '', width: 'wide', caption: '' }));
              chg(); renderInspector();
            })
          ));
          hbArr.forEach(function (blk, bi) {
            var blkId = blk.id;
            function getLiveBlk() { return findHomeBlock(L1, blkId); }
            function getLiveIdx() { return findHomeBlockIndex(L1, blkId); }
            var boxEl = h('div', { class: 'hb-ed-card' });
            var prettyType = blk.type === 'scroll-text-reveal' ? 'Scroll reveal text'
              : (blk.type === 'stylized-text' ? 'Stylized text' : 'Image / Video');
            var headRow = h('div', { class: 'erow', style: 'border:0;padding:0 0 6px' },
              h('div', { class: 'erow-info' },
                h('strong', { text: (bi + 1) + '. ' + prettyType }),
                h('small', { text: blk.visible !== false ? 'Visible' : 'Hidden' })
              ),
              h('button', { class: 'ib', type: 'button', 'aria-label': 'Toggle visibility', onclick: function () {
                toggleHomeBlockVisible(blkId);
              } }, icon(blk.visible !== false ? 'eye' : 'eyeOff', 15)),
              h('button', { class: 'ib', type: 'button', 'aria-label': 'Move up', onclick: function () {
                moveHomeBlock(blkId, -1);
              } }, icon('up', 15)),
              h('button', { class: 'ib', type: 'button', 'aria-label': 'Move down', onclick: function () {
                moveHomeBlock(blkId, 1);
              } }, icon('down', 15)),
              h('button', { class: 'ib', type: 'button', 'aria-label': 'Duplicate block', title: 'Duplicate block', onclick: function () {
                duplicateHomeBlock(blkId);
              } }, icon('copy', 15)),
              h('button', { class: 'ib', type: 'button', 'aria-label': 'Delete block', onclick: function () {
                deleteHomeBlock(blkId);
              } }, icon('trash', 15))
            );
            boxEl.appendChild(headRow);
            if (blk.type === 'scroll-text-reveal') {
              boxEl.appendChild(fArea('Reveal statement', blk.text, function (v) { var b = getLiveBlk(); if (!b) return; b.text = v; chg(); }, 3, { syncKey: 'hb-text-' + blkId }));
            } else if (blk.type === 'stylized-text') {
              boxEl.appendChild(fText('Heading', blk.heading, function (v) { var b = getLiveBlk(); if (!b) return; b.heading = v; chg(); }, { ph: 'HEADLINE', syncKey: 'hb-head-' + blkId }));
              boxEl.appendChild(fArea('Body (optional)', blk.body, function (v) { var b = getLiveBlk(); if (!b) return; b.body = v; chg(); }, 2, { syncKey: 'hb-body-' + blkId }));
              boxEl.appendChild(fSwitch('Accent red', blk.accent === true, function (v) { var b = getLiveBlk(); if (!b) return; b.accent = !!v; chg(); }));
              boxEl.appendChild(fSeg('Size', [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']], blk.size || 'lg', function (v) { var b = getLiveBlk(); if (!b) return; b.size = (v === 'sm' || v === 'md' || v === 'lg') ? v : 'lg'; chg(); }));
            } else if (blk.type === 'media') {
              boxEl.appendChild(fSeg('Type', [['image', 'Image'], ['video', 'Video']], blk.mediaKind || 'image', function (v) { var b = getLiveBlk(); if (!b) return; b.mediaKind = v === 'video' ? 'video' : 'image'; chg(); renderInspector(); }));
              if (blk.mediaKind === 'video') {
                boxEl.appendChild(fText('Video URL (mp4/webm)', blk.src, function (v) { var b = getLiveBlk(); if (!b) return; b.src = v; chg(); }, { ph: 'assets/clip.mp4 or https://...' }));
                boxEl.appendChild(fSwitch('Show video controls', blk.controls === true, function (v) { var b = getLiveBlk(); if (!b) return; b.controls = !!v; chg(); }));
              } else {
                boxEl.appendChild(fPicture('homeblock-' + blkId, function () { var b = getLiveBlk(); return b ? (b.src || '') : ''; }, function (p) { var b = getLiveBlk(); if (!b) return; b.src = p; chg(); }, 'Shown uncropped at natural aspect ratio.'));
              }
              boxEl.appendChild(fText('Caption (optional)', blk.caption, function (v) { var b = getLiveBlk(); if (!b) return; b.caption = v; chg(); }, { syncKey: 'hb-cap-' + blkId }));
              boxEl.appendChild(fSeg('Width preset', [['narrow', 'Narrow'], ['wide', 'Wide'], ['full', 'Full']], blk.width || 'wide', function (v) { var b = getLiveBlk(); if (!b) return; b.width = (v === 'narrow' || v === 'wide' || v === 'full') ? v : 'wide'; chg(); }));
            }
            appendMain1LayoutControls(boxEl, getLiveBlk, {
              defaultBoxPos: 'left',
              defaultTextAlign: 'left',
              includeLineSpacing: blk.type !== 'media',
              defaultLineHeight: blk.type === 'stylized-text' ? 0.96 : 1.08
            });
            body.appendChild(boxEl);
          });

          section(body, 'Screen 3 showcase labels');
          if (!L1.showcase || typeof L1.showcase !== 'object') {
            L1.showcase = { randomizeLabel: 'RANDOMIZE', backLabel: 'BACK', aboutPrefix: 'LIKE IT? SEE THE ', aboutLinkLabel: 'ABOUT' };
          }
          body.appendChild(sb('Preview Secret Cards (Screen 3)', function () {
            var s3El = document.getElementById('home-showcase');
            if (s3El) {
              if (editing) s3El.scrollIntoView({ behavior: 'smooth', block: 'start' });
              else setHomeScreen(3);
            } else {
              toast('Enable Show 3-card showcase on Home in the Work tab.');
            }
          }));
          body.appendChild(fText('Randomize button label', L1.showcase.randomizeLabel || '', function (v) { L1.showcase.randomizeLabel = v; chg(); }, { ph: 'RANDOMIZE' }));
          body.appendChild(fText('Back button label', L1.showcase.backLabel || '', function (v) { L1.showcase.backLabel = v; chg(); }, { ph: 'BACK' }));
          body.appendChild(fText('Bottom line text', L1.showcase.aboutPrefix != null ? L1.showcase.aboutPrefix : 'LIKE IT? SEE THE ', function (v) { L1.showcase.aboutPrefix = v; chg(); }, { ph: 'LIKE IT? SEE THE ' }));
          body.appendChild(fText('Bottom underlined link', L1.showcase.aboutLinkLabel || '', function (v) { L1.showcase.aboutLinkLabel = v; chg(); }, { ph: 'ABOUT' }));
        } },
        { n: 'Size & Font', f: function (body) {
          renderSizeAndFontSection(body, {
            obj: L1,
            minScale: 50,
            maxScale: 200,
            deskKey: 'scaleMain1',
            tabKey: 'scaleMain1Tablet',
            phoneKey: 'scaleMain1Phone',
            deskDefault: 100,
            tabDefault: 100,
            phoneDefault: 100,
            headKey: 'fontMain1Head',
            bodyKey: 'fontMain1Body',
            fontHint: 'Main Font controls the opening headline, reveal text, block headings, and button labels. Secondary Font controls block subtitles and captions.',
            uploadHint: 'Drop .woff2, .woff, .ttf, or .otf font files above or scan assets/ to use them on Main 1.',
            onUploadFont: function (entry) { if (entry && entry.id) L1.fontMain1Head = entry.id; }
          });
        } },
        { n: 'Colours', f: function (body) {
          section(body, 'Colours');
          body.appendChild(fColor('Page', function () { return L1.colors.bg; }, function (v) { L1.colors.bg = v; }));
          body.appendChild(fColor('Card', function () { return L1.colors.card; }, function (v) { L1.colors.card = v; }));
          body.appendChild(fColor('Text', function () { return L1.colors.ink; }, function (v) { L1.colors.ink = v; }));
          body.appendChild(fColor('Shadow', function () { return L1.colors.shadow; }, function (v) { L1.colors.shadow = v; }));
        } }
      ];
    }

    if (t === 'screenMain2') {
      var C = S.choose;
      var L = S.landing;
      var isCards = (C.layout || 'cards') === 'cards';
      var buttonsTab = { n: 'Buttons', f: function (body) {
        var LD = S.landing;
        section(body, 'Interactive Cards & Pages on Main 2');
        if (!Array.isArray(LD.buttons)) LD.buttons = [];
        if (!LD.buttons.length) body.appendChild(h('p', { class: 'note', text: 'No extra cards on Main 2 yet.' }));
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
          { n: 'Content', f: function (body) {
            section(body, 'Layout');
            body.appendChild(fSeg('Layout', [['cards', 'Cards'], ['index', 'Index'], ['tiles', 'Tiles'], ['posters', 'Posters']], C.layout || 'cards', function (v) {
              C.layout = v; chg(); renderInspector();
            }));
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
            section(body, 'Phone & tablet mini screen');
            body.appendChild(fSelect('Phone layout preset', PHONE_LAYOUT_PRESETS, ldPhonePreset(L), function (v) {
              L.phonePreset = v; chg(); renderInspector();
            }));
            body.appendChild(h('p', { class: 'note', text: 'Centered mini-screen layout applies on phones and tablets, keeping Work/Network & extra buttons centered with the ticker at the bottom.' }));
          } },
          { n: 'Size & Font', f: function (body) {
            renderSizeAndFontSection(body, {
              obj: L,
              minScale: 50,
              maxScale: 200,
              deskKey: 'scale',
              tabKey: 'scaleTablet',
              phoneKey: 'scalePhone',
              deskDefault: 100,
              tabDefault: 100,
              phoneDefault: 100,
              headKey: 'fontHead',
              bodyKey: 'fontBody',
              fontHint: 'Main Font controls door titles and button labels (WORK, NETWORK, THE SHOP). Secondary Font controls door captions, status line, and ticker.',
              uploadHint: 'Drop .woff2, .woff, .ttf, or .otf font files above or scan assets/ to use them on Main 2.',
              onUploadFont: function (entry) { if (entry && entry.id) L.fontHead = entry.id; }
            });
          } },
          buttonsTab,
          { n: 'Effects', f: function (body) {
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
            body.appendChild(fSelect('Cursor cube font', buildCursorFontOptions(), L.cursorFont || 'editundo', function (v) {
              L.cursorFont = v; chg(); renderInspector();
            }, { fontKind: 'cursor', defaultLabel: 'Edit Undo' }));
            body.appendChild(fRange('Ticker speed', 20, 140, 4, function () { return clampNum(L.tickerSpeed, 64, 20, 140); }, function (v) { L.tickerSpeed = v; }, ' px/s'));
            body.appendChild(fSeg('Ticker direction', [['ltr', 'Left to right'], ['rtl', 'Right to left']], L.tickerReverse ? 'rtl' : 'ltr', function (v) {
              L.tickerReverse = (v === 'rtl'); chg(); renderInspector();
            }));
            body.appendChild(fSwitch('Scrolling text', L.ticker !== false, function (v) { L.ticker = v; chg(); renderInspector(); }));
            body.appendChild(fSwitch('Show across all pages', L.tickerEverywhere === true, function (v) { L.tickerEverywhere = v; chg(); renderInspector(); }));
            body.appendChild(fArea('Scrolling text', L.tickerText, function (v) { L.tickerText = v; chg(); }, 3));
          } },
          { n: 'Colours', f: function (body) {
            section(body, 'Colours');
            body.appendChild(fColor('Page', function () { return L.colors.bg; }, function (v) { L.colors.bg = v; }));
            body.appendChild(fColor('Card', function () { return L.colors.card; }, function (v) { L.colors.card = v; }));
            body.appendChild(fColor('Text', function () { return L.colors.ink; }, function (v) { L.colors.ink = v; }));
            body.appendChild(fColor('Shadow', function () { return L.colors.shadow; }, function (v) { L.colors.shadow = v; }));
          } }
        ];
      }

      return [
        { n: 'Content', f: function (body) {
          section(body, 'Main 2 layout');
          body.appendChild(fText('Brand line', C.brand, function (v) { C.brand = v; chg(); }, { ph: 'Testlabs' }));
          body.appendChild(fSeg('Layout', [['cards', 'Cards'], ['index', 'Index'], ['tiles', 'Tiles'], ['posters', 'Posters']], C.layout || 'cards', function (v) {
            C.layout = v; chg(); renderInspector();
          }));
          section(body, 'Core cards');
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
        { n: 'Size & Font', f: function (body) {
          renderSizeAndFontSection(body, {
            obj: L,
            minScale: 50,
            maxScale: 200,
            deskKey: 'scale',
            tabKey: 'scaleTablet',
            phoneKey: 'scalePhone',
            deskDefault: 100,
            tabDefault: 100,
            phoneDefault: 100,
            headKey: 'fontHead',
            bodyKey: 'fontBody',
            fontHint: 'Main Font controls door titles and button labels. Secondary Font controls door captions, status line, and ticker.',
            uploadHint: 'Drop .woff2, .woff, .ttf, or .otf font files above or scan assets/ to use them on Main 2.',
            onUploadFont: function (entry) { if (entry && entry.id) L.fontHead = entry.id; }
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
        { n: 'Colours', f: function (body) {
          section(body, 'Hover highlight');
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
          body.appendChild(fSwitch('Show 3-card showcase on Home', WP.showActiveFiles !== false, function (v) { WP.showActiveFiles = v; chg(); }));
          body.appendChild(fSwitch('Include Shop items in random pool', WP.includeShopInRandom === true, function (v) { WP.includeShopInRandom = v; activeFilesIds = null; chg(); }));
          section(body, 'Featured Files');
          body.appendChild(fSwitch('Show Featured Files', WP.showFeaturedFiles === true, function (v) { WP.showFeaturedFiles = v; chg(); renderInspector(); }));
          body.appendChild(fSeg('Position', [['above', 'Above Projects'], ['below', 'Below Projects']], WP.featuredFilesPos === 'above' ? 'above' : 'below', function (v) {
            WP.featuredFilesPos = v; chg(); renderInspector();
          }));
          section(body, 'Card tilt & hover');
          body.appendChild(fRange('Max card tilt', 0, 8, 0.5, function () { return workMaxTiltDeg(); }, function (v) { WP.maxTiltDeg = Math.max(0, Math.min(8, Number(v) || 0)); }, ' deg'));
          body.appendChild(fRange('Tilt randomness', 0, 100, 5, function () { return workTiltRandomness(); }, function (v) { WP.tiltRandomness = Math.max(0, Math.min(100, Math.round(Number(v) || 0))); }, '%'));
          body.appendChild(fSelect('Card hover preset (default)', FP_PRESETS, workDefaultHoverPreset(), function (v) {
            WP.defaultHoverPreset = VALID_CARD_HOVER_PRESETS[v] ? v : 'straighten-3';
            chg();
          }));
          body.appendChild(h('p', { class: 'note', text: 'Deterministic angle per card: 0% gives every card the full Max tilt, 100% varies naturally between -max and +max. Click any project card to override its Paper tint or Hover preset.' }));
          section(body, 'Buttons');
          body.appendChild(h('p', { class: 'note', text: 'Buttons are added on the work screen with "+ Add button", then edited here. Each one has its own text, colour, position and cursor.' }));
        } },
        { n: 'Size & Font', f: function (body) {
          renderSizeAndFontSection(body, {
            obj: WP,
            minScale: 60,
            maxScale: 200,
            deskDefault: 100,
            tabDefault: 100,
            phoneDefault: 100,
            headKey: 'fontHead',
            bodyKey: 'fontBody',
            fontHint: 'Main Font controls Work title, project names, and button labels including Back. Secondary Font controls intro copy, kicker, metadata, and footer.',
            uploadHint: 'Drop .woff2, .woff, .ttf, or .otf font files above or scan assets/ to use them on Work.',
            onUploadFont: function (entry) { if (entry && entry.id) WP.fontHead = entry.id; },
            popup: {
              deskKey: 'modalScaleDesk',
              tabKey: 'modalScaleTablet',
              phoneKey: 'modalScalePhone',
              deskLabel: 'Popup scale (desktop)',
              tabLabel: 'Popup scale (tablet)',
              phoneLabel: 'Popup scale (phone)',
              onSync: syncOpenProjectModal,
              previewBtn: function () {
                var pItems = ensureProjects().items || [];
                if (!pItems.length) return null;
                var openNow = ptInst && ptInst.isOpen();
                return sb(openNow ? 'Close preview' : 'Preview popup', function () {
                  if (ptInst && ptInst.isOpen()) closeProject();
                  else {
                    if (window.__testlabsCurrentView && window.__testlabsCurrentView() !== 'work' && window.__testlabsGo) {
                      window.__testlabsGo('work');
                    }
                    openProject(0);
                  }
                  renderInspector();
                }, 'primary');
              },
              hint: 'Scales the project preview popup separately on desktop, tablet, and phone.'
            },
            extraLayout: function (box) {
              box.appendChild(fRange('Container width (0 = Default)', 0, 1680, 20, function () { return Number(WP.maxWidth) || 0; }, function (v) { WP.maxWidth = v > 0 ? Math.max(600, Math.min(1800, v)) : 0; applyLayout(); }, ' px'));
              box.appendChild(fRange('Grid spacing', 0, 96, 4, function () { return WP.spacing != null ? Number(WP.spacing) : 28; }, function (v) { WP.spacing = v; applyLayout(); }, ' px'));
            }
          });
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
              body.appendChild(h('p', { class: 'note', text: 'No custom pages yet. Create one with + Page above.' }));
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
          section(body, 'Display & status');
          body.appendChild(fSwitch('Featured on Work (max 4)', !!pr.featured, function (v) {
            if (v) {
              var fCount = ensureProjects().items.filter(function (x) { return x && x.featured; }).length;
              if (fCount >= 4 && !pr.featured) {
                toast('Featured Files holds up to 4 projects. Unfeature one first.');
                renderInspector();
                return;
              }
            }
            pr.featured = v;
            chg();
            renderInspector();
          }));
          body.appendChild(fSwitch('Draft (exclude from Active Files)', !!(pr.draft || pr.hidden), function (v) {
            pr.draft = v;
            if (!v) delete pr.hidden;
            chg();
            renderInspector();
          }));
          var prHoverOpts = [['', 'Default (follow Work)']].concat(FP_PRESETS);
          body.appendChild(fSelect('Hover preset override', prHoverOpts, pr.hoverPreset || '', function (v) {
            if (v && VALID_CARD_HOVER_PRESETS[v]) pr.hoverPreset = v;
            else delete pr.hoverPreset;
            chg();
          }));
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
                box.appendChild(h('p', { class: 'note', text: 'No custom pages yet. Create one with + Page above.' }));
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
          body.appendChild(fColor('Close: fill', function () { return c.closeBg; }, function (v) { c.closeBg = v; }));
          body.appendChild(fColor('Close: text', function () { return c.closeFg; }, function (v) { c.closeFg = v; }));
          body.appendChild(fColor('Close: border', function () { return c.closeBorder; }, function (v) { c.closeBorder = v; }));
          body.appendChild(fColor('Next: fill', function () { return c.nextBg; }, function (v) { c.nextBg = v; }));
          body.appendChild(fColor('Next: text', function () { return c.nextFg; }, function (v) { c.nextFg = v; }));
          body.appendChild(fColor('Next: border', function () { return c.nextBorder; }, function (v) { c.nextBorder = v; }));

          section(body, 'Project buttons (Action / Link)');
          body.appendChild(fColor('Button: fill', function () { return c.actionBg; }, function (v) { c.actionBg = v; }, BTN_SWATCHES));
          body.appendChild(fColor('Button: text', function () { return c.actionFg; }, function (v) { c.actionFg = v; }, BTN_SWATCHES));
          body.appendChild(fColor('Button: border', function () { return c.actionBorder; }, function (v) { c.actionBorder = v; }, BTN_SWATCHES));

          section(body, 'Left & Right media buttons');
          body.appendChild(fSwitch('Customize Left & Right separately', !!c.separateArrows, function (v) {
            c.separateArrows = v;
            chg();
            renderInspector();
          }));
          if (!c.separateArrows) {
            body.appendChild(fColor('Arrows: fill', function () { return c.arrowBg; }, function (v) { c.arrowBg = v; }));
            body.appendChild(fColor('Arrows: icon', function () { return c.arrowFg; }, function (v) { c.arrowFg = v; }));
            body.appendChild(fColor('Arrows: border', function () { return c.arrowBorder; }, function (v) { c.arrowBorder = v; }));
          } else {
            body.appendChild(fColor('Left arrow: fill', function () { return c.prevBg; }, function (v) { c.prevBg = v; }));
            body.appendChild(fColor('Left arrow: icon', function () { return c.prevFg; }, function (v) { c.prevFg = v; }));
            body.appendChild(fColor('Left arrow: border', function () { return c.prevBorder; }, function (v) { c.prevBorder = v; }));
            body.appendChild(fColor('Right arrow: fill', function () { return c.nextMediaBg; }, function (v) { c.nextMediaBg = v; }));
            body.appendChild(fColor('Right arrow: icon', function () { return c.nextMediaFg; }, function (v) { c.nextMediaFg = v; }));
            body.appendChild(fColor('Right arrow: border', function () { return c.nextMediaBorder; }, function (v) { c.nextMediaBorder = v; }));
          }

          section(body, 'Paper tint (Work & Home card)');
          body.appendChild(h('p', { class: 'note', text: 'Colors the card frame and caption area with subtle paper grain (never the image). Light tints automatically switch ink for WCAG readability.' }));
          var tintRow = h('div', { class: 'tl-tint-row' });
          [
            { label: 'Default', bg: '#181818', fg: '', border: '' },
            { label: 'Soft Pink', bg: '#F7DCE3', fg: '#111111', border: '#F7DCE3' },
            { label: 'Cream', bg: '#FFF5D6', fg: '#111111', border: '#FFF5D6' },
            { label: 'Peach', bg: '#FFC08E', fg: '#111111', border: '#FFC08E' },
            { label: 'Coral', bg: '#FF633E', fg: '#111111', border: '#FF633E' }
          ].forEach(function (preset) {
            tintRow.appendChild(h('button', {
              class: 'tl-tint-btn',
              type: 'button',
              onclick: function () {
                if (preset.label === 'Default') {
                  delete c.cardBg;
                  delete c.cardFg;
                  delete c.cardTitleFg;
                  delete c.cardMetaFg;
                  delete c.cardBorder;
                } else {
                  c.cardBg = preset.bg;
                  c.cardFg = preset.fg;
                  c.cardTitleFg = preset.fg;
                  c.cardMetaFg = preset.fg;
                  c.cardBorder = preset.border;
                }
                chg();
                renderInspector();
              }
            }, h('span', { class: 'tl-tint-swatch', style: 'background:' + preset.bg }), h('span', { text: preset.label })));
          });
          body.appendChild(tintRow);
          body.appendChild(fColor('Paper tint', function () { return c.cardBg; }, function (v) { c.cardBg = v; }));
          body.appendChild(sb('Reset to default dark card', function () {
            delete c.cardBg;
            delete c.cardFg;
            delete c.cardTitleFg;
            delete c.cardMetaFg;
            delete c.cardBorder;
            chg();
            renderInspector();
          }));
          body.appendChild(fColor('Card text override', function () { return c.cardFg; }, function (v) { c.cardFg = v; }));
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
      body.appendChild(fSelect('New page Layout Preset', CUSTOM_PAGE_PRESETS, customPageCreatePreset, function (v) {
        customPageCreatePreset = normCustomPagePreset(v);
      }));
      body.appendChild(h('div', { class: 'row' },
        curPg ? sb('Edit linked page ->', function () {
          select('customPage', 0, { pageId: curPg.id });
        }, 'primary') : null,
        sb('+ Create new page', function () {
          var pg = createCustomPage(b.label || '', customPageCreatePreset);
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
    body.appendChild(fText('Handle (optional)', b.handle || '', function (v) { b.handle = v; chg(); }, { ph: '@handle' }));
    body.appendChild(fText('Description (optional)', b.description || '', function (v) { b.description = v; chg(); }, { ph: 'Short line' }));
    body.appendChild(fSeg('What it does', [['link', 'Opens a link'], ['work', 'Opens Work with me']], b.type, function (v) {
      b.type = v; linkRow.hidden = v === 'work'; chg();
    }));
    body.appendChild(linkRow);
    section(body, 'Grid layout');
    body.appendChild(fSwitch('Show Corner Arrow', typeof b.showArrow === 'boolean' ? b.showArrow : !isNetBtnFullWidth(b), function (v) { b.showArrow = v; chg(); }));
    body.appendChild(fSwitch('Full Width (Span 2 Columns)', isNetBtnFullWidth(b), function (v) { b.fullWidth = v; chg(); renderInspector(); }));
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

  function renderFileIndexEditor(body, pageCfg) {
    section(body, 'File Index');
    var NI = resolvePageFileIndex(pageCfg);
    body.appendChild(fSwitch('Show File Index', NI.enabled !== false, function (v) {
      ensurePageFileIndex(pageCfg).enabled = v;
      chg();
      renderInspector();
    }));
    if (NI.enabled !== false) {
      body.appendChild(fText('Heading', NI.heading || 'File Index', function (v) {
        ensurePageFileIndex(pageCfg).heading = v;
        chg();
      }, { ph: 'File Index' }));
      body.appendChild(fSeg('Row source', [['work', 'Work Projects'], ['custom', 'Custom Rows']], NI.source || 'work', function (v) {
        ensurePageFileIndex(pageCfg).source = v;
        chg();
        renderInspector();
      }));
      if (NI.source === 'custom') {
        if (!NI.rows.length) {
          body.appendChild(sb('Seed from Work Projects', function () {
            var target = ensurePageFileIndex(pageCfg);
            (ensureProjects().items || []).forEach(function (p) {
              if (!p) return;
              target.rows.push({
                id: uid(),
                title: p.title || '',
                meta: p.meta || '',
                year: p.year ? String(p.year) : '',
                image: p.image || '',
                url: ''
              });
            });
            chg();
            renderInspector();
          }));
        }
        NI.rows.forEach(function (row, ri) {
          if (!row) return;
          section(body, 'Index row ' + (ri + 1));
          body.appendChild(fText('Title', row.title || '', function (v) { ensurePageFileIndex(pageCfg).rows[ri].title = v; chg(); }));
          body.appendChild(fText('Type / category', row.meta || '', function (v) { ensurePageFileIndex(pageCfg).rows[ri].meta = v; chg(); }));
          body.appendChild(fText('Year (optional)', row.year || '', function (v) { ensurePageFileIndex(pageCfg).rows[ri].year = v; chg(); }, { ph: '2026' }));
          body.appendChild(fText('Link URL (optional)', row.url || '', function (v) { ensurePageFileIndex(pageCfg).rows[ri].url = v; chg(); }, { url: true, ph: 'https://...' }));
          body.appendChild(fPicture('netindex-' + (pageCfg && pageCfg.id ? pageCfg.id : 'about') + '-' + ri, function () { return row.image || ''; }, function (p) { ensurePageFileIndex(pageCfg).rows[ri].image = p; chg(); }, 'Uncropped hover preview image.'));
          body.appendChild(h('div', { class: 'row' },
            ri > 0 ? sb('Up', function () { var rows = ensurePageFileIndex(pageCfg).rows; var t = rows[ri - 1]; rows[ri - 1] = rows[ri]; rows[ri] = t; chg(); renderInspector(); }) : null,
            ri < NI.rows.length - 1 ? sb('Down', function () { var rows = ensurePageFileIndex(pageCfg).rows; var t = rows[ri + 1]; rows[ri + 1] = rows[ri]; rows[ri] = t; chg(); renderInspector(); }) : null,
            sb('Delete', function () { ensurePageFileIndex(pageCfg).rows.splice(ri, 1); chg(); renderInspector(); }, '', 'trash')
          ));
        });
        body.appendChild(sb('+ Add index row', function () {
          ensurePageFileIndex(pageCfg).rows.push({ id: uid(), title: 'New file', meta: '', year: '', image: '', url: '' });
          chg();
          renderInspector();
        }, 'primary'));
      } else {
        body.appendChild(h('p', { class: 'note', text: 'Synced dynamically from your public Work projects. Clicking any row opens that project.' }));
      }
    }
  }

  function renderAboutBlockFields(box, pageCfg, abId, hoverOpts, isStandalone) {
    function getLive() { return findAboutBlock(pageCfg, abId); }
    var blk = getLive();
    if (!blk) return;
    if (blk.type === 'heading') {
      box.appendChild(fText('Heading text', blk.text || '', function (v) { var b = getLive(); if (!b) return; b.text = v; chg(); }, { ph: 'Heading', syncKey: 'ab-text-' + abId }));
    } else if (blk.type === 'text') {
      box.appendChild(fArea('Text copy', blk.text || '', function (v) { var b = getLive(); if (!b) return; b.text = v; chg(); }, isStandalone ? 6 : 4, { syncKey: 'ab-text-' + abId }));
    } else if (blk.type === 'button') {
      box.appendChild(fText('Button label', blk.label || '', function (v) { var b = getLive(); if (!b) return; b.label = v; chg(); }, { ph: 'Get in touch', syncKey: 'ab-label-' + abId }));
      box.appendChild(fSelect('Action', [
        ['link', 'External link / email'],
        ['work', 'Open Work'],
        ['network', 'Open Network'],
        ['shop', 'Open The Shop'],
        ['choose', 'Open Main']
      ], blk.action || 'link', function (v) { var b = getLive(); if (!b) return; b.action = v; chg(); renderInspector(); }));
      if ((blk.action || 'link') === 'link') {
        box.appendChild(fText('URL or mailto:', blk.url || '', function (v) { var b = getLive(); if (!b) return; b.url = v; chg(); }, { url: true, ph: 'https://...' }));
        box.appendChild(fSeg('Open in', [['newtab', 'New tab'], ['same', 'Same tab']], blk.openTarget || 'newtab', function (v) { var b = getLive(); if (!b) return; b.openTarget = v; chg(); }));
      }
    } else if (blk.type === 'media') {
      box.appendChild(fSeg('Type', [['image', 'Image'], ['video', 'Video']], blk.mediaKind || 'image', function (v) { var b = getLive(); if (!b) return; b.mediaKind = v === 'video' ? 'video' : 'image'; chg(); renderInspector(); }));
      if (blk.mediaKind === 'video') {
        box.appendChild(fText('Video URL (mp4/webm)', blk.src || '', function (v) { var b = getLive(); if (!b) return; b.src = v; chg(); }, { ph: 'assets/clip.mp4 or https://...' }));
        box.appendChild(fSwitch('Show video controls', blk.controls === true, function (v) { var b = getLive(); if (!b) return; b.controls = !!v; chg(); }));
      } else {
        box.appendChild(fPicture('about-blk-' + abId, function () { var b = getLive(); return b ? (b.src || '') : ''; }, function (p) { var b = getLive(); if (!b) return; b.src = p; chg(); }, 'Shown uncropped at natural aspect ratio.'));
        box.appendChild(fRange('Tilt angle', -8, 8, 0.5, function () { var b = getLive(); return (b && typeof b.tiltDeg === 'number') ? b.tiltDeg : 0; }, function (v) { var b = getLive(); if (!b) return; b.tiltDeg = v; chg(); }, 'deg'));
        box.appendChild(fSwitch('Show masking tape strip', blk.tape === true, function (v) { var b = getLive(); if (!b) return; b.tape = !!v; chg(); }));
        box.appendChild(fSelect('Hover preset', hoverOpts, blk.hoverPreset || 'straighten-3', function (v) { var b = getLive(); if (!b) return; b.hoverPreset = v; chg(); }));
      }
      box.appendChild(fText('Caption (optional)', blk.caption || '', function (v) { var b = getLive(); if (!b) return; b.caption = v; chg(); }, { syncKey: 'ab-cap-' + abId }));
    } else if (blk.type === 'stamp') {
      box.appendChild(fText('Heading (optional)', blk.heading || '', function (v) { var b = getLive(); if (!b) return; b.heading = v; chg(); }, { ph: 'Optional label', syncKey: 'ab-stamp-head-' + abId }));
      box.appendChild(fPicture('about-stamp-' + abId, function () { var b = getLive(); return b ? (b.src || '') : ''; }, function (p) { var b = getLive(); if (!b) return; b.src = p; chg(); }, 'Transparent PNGs keep their clear background. Uncropped at natural ratio.'));
      box.appendChild(fRange('Stamp size', 4, 80, 0.5, function () { var b = getLive(); return b ? clampNum(b.sizePct !== undefined ? b.sizePct : ((b.sizePx || 200) / 980) * 100, 20.4, 4, 80) : 20.4; }, function (v) { var b = getLive(); if (!b) return; b.sizePct = Math.round(v * 10) / 10; b.sizePx = Math.round((v / 100) * 980); chg(); }, ' %'));
      box.appendChild(fSwitch('Circular frame', blk.circle !== false, function (v) { var b = getLive(); if (!b) return; b.circle = !!v; chg(); }));
      box.appendChild(fSwitch('1px Border', blk.bordered !== false, function (v) { var b = getLive(); if (!b) return; b.bordered = !!v; chg(); }));
      box.appendChild(fSwitch('Hard Shadow', blk.shadow !== false, function (v) { var b = getLive(); if (!b) return; b.shadow = !!v; chg(); }));
      box.appendChild(fRange('Tilt angle', -35, 35, 0.5, function () { var b = getLive(); return (b && typeof b.tiltDeg === 'number') ? b.tiltDeg : 0; }, function (v) { var b = getLive(); if (!b) return; b.tiltDeg = v; chg(); }, ' deg'));
      box.appendChild(fRange('Horizontal offset (X)', -50, 50, 0.5, function () { var b = getLive(); return b ? clampNum(b.offsetXPct !== undefined ? b.offsetXPct : ((Number(b.offsetX) || 0) / 980) * 100, 0, -50, 50) : 0; }, function (v) { var b = getLive(); if (!b) return; b.offsetXPct = Math.round(v * 10) / 10; b.offsetX = Math.round((v / 100) * 980); chg(); }, ' %'));
      box.appendChild(fRange('Vertical offset (Y)', -40, 40, 0.5, function () { var b = getLive(); return b ? clampNum(b.offsetYPct !== undefined ? b.offsetYPct : ((Number(b.offsetY) || 0) / 980) * 100, 0, -40, 40) : 0; }, function (v) { var b = getLive(); if (!b) return; b.offsetYPct = Math.round(v * 10) / 10; b.offsetY = Math.round((v / 100) * 980); chg(); }, ' %'));
    }
    if (blk.type !== 'stamp') {
      box.appendChild(fRange('Max width (0 = Auto / Full)', 0, 1600, 20, function () { var b = getLive(); return b ? (Number(b.maxWidth) || 0) : 0; }, function (v) { var b = getLive(); if (!b) return; b.maxWidth = v > 0 ? Math.max(200, Math.min(1600, v)) : 0; chg(); }, ' px'));
    }
    box.appendChild(fSeg('Position', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], normAlign3(blk.boxPos, (blk.type === 'media' || blk.type === 'stamp') ? 'center' : 'left'), function (v) { var b = getLive(); if (!b) return; b.boxPos = v; chg(); }));
    if (blk.type === 'heading' || blk.type === 'text') {
      box.appendChild(fSeg('Text align', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], normAlign3(blk.textAlign, 'left'), function (v) { var b = getLive(); if (!b) return; b.textAlign = v; chg(); }));
    }
  }

  function tabNetworkContent(body) {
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
    section(body, 'Opening the editor');
    var accSum = ET.formatAccessSummary(editorAccessCfg());
    body.appendChild(h('p', { class: 'note', text: 'Desktop: ' + accSum.desktop + ' · Phone: ' + accSum.phone }));
    body.appendChild(sb('Change shortcut & phone preset', function () {
      tabMemo.overall = 3;
      select('overall', 0);
    }));
  }

  function tabNetworkSizeAndFont(body) {
    var L = S.layout;
    renderSizeAndFontSection(body, {
      obj: L,
      minScale: 60,
      maxScale: 250,
      minTabScale: 60,
      maxTabScale: 250,
      minPhoneScale: 60,
      maxPhoneScale: 200,
      deskKey: 'scaleDesk',
      tabKey: 'scaleTablet',
      phoneKey: 'scalePhone',
      deskDefault: 125,
      tabDefault: 100,
      phoneDefault: 100,
      headKey: 'netFontHead',
      bodyKey: 'netFontBody',
      bodyDefault: 'Montserrat (default)',
      fontHint: 'Main Font controls link titles (X, Behance, WhatsApp), Work with us button, Back button, and drawer headings. Secondary Font controls handles, descriptions, and metadata.',
      uploadHint: 'Drop .woff2, .woff, .ttf, or .otf font files above or scan assets/ to use them on Network.',
      onUploadFont: function (entry) { if (entry && entry.id) L.netFontHead = entry.id; },
      extraLayout: function (box) {
        box.appendChild(fSeg('Column width', [['narrow', 'Narrow'], ['medium', 'Medium'], ['wide', 'Wide'], ['xl', 'Extra wide']], L.width, function (v) { L.width = v; applyLayout(); chg(); }));
        box.appendChild(fRange('Desktop Grid Card Height', 52, 220, 4, function () { return clampNum(L.netCardHeight, 96, 52, 220); }, function (v) { L.netCardHeight = v; applyLayout(); }, ' px'));
      }
    });
    section(body, 'Shadow');
    body.appendChild(fRange('Shadow distance', 0, 24, 1, function () { return clampNum(L.shadowPx, 10, 0, 24); }, function (v) { L.shadowPx = v; }, ' px'));
    body.appendChild(sb('Shadow colour (Overall -> Look)', openColors));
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

    section(body, 'Desktop: Keyboard & Mouse');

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

    section(body, 'Phone: Touch Presets');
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
      hint: 'Drop .woff2, .woff, .ttf, or .otf font files above or scan assets/ to use them across all pickers below.',
      onUpload: function (entry) {
        if (!entry || !entry.id) return;
        if (!S.landing.fonts || typeof S.landing.fonts !== 'object') S.landing.fonts = { main: 'Edit Undo', caption: 'Silkscreen' };
        S.landing.fonts.caption = entry.name || entry.family;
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
    body.appendChild(h('p', { class: 'note', text: 'This only picks which palette the site uses. It is not the background colour; that is above.' }));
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
    var hasToken = !!(cfg && cfg.token && cfg.owner);
    section(body, 'Publishing');
    body.appendChild(h('p', { class: 'note', text: hasToken ? 'Connected to ' + cfg.owner + '/' + cfg.repo + ' for this tab session. Save publishes to your live site.' : 'Not connected yet. Connect for this session so the Save button can publish your changes.' }));
    var pubRow = h('div', { class: 'row' },
      sb('GitHub connection', function () { sheetConnection(function () { renderInspector(); }); }, 'primary')
    );
    if (hasToken) {
      pubRow.appendChild(sb('Clear token', function () {
        clearCfg();
        renderInspector();
        toast('Saved GitHub token cleared.');
      }));
    }
    body.appendChild(pubRow);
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
    else if (t === 'floatingItem') {
      var fiHdr = (sel && sel.id) ? findFloatingItem(sel.id) : ensureFloatingItems()[i];
      title = (fiHdr && fiHdr.alt) || 'Floating item ' + (i + 1);
    }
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
    else if (t === 'screenMain1' || t === 'screenChoose') title = 'Main 1 (Intro)';
    else if (t === 'screenMain2') title = 'Main 2 (Doors)';
    else if (t === 'homeBlock') {
      var hbHdr = (sel && sel.id) ? findHomeBlock(S.landing, sel.id) : ensureHomeBlocks(S.landing)[i];
      title = hbHdr ? (hbHdr.type === 'scroll-text-reveal' ? 'Scroll reveal text' : (hbHdr.type === 'stylized-text' ? 'Stylized text' : 'Image / Video')) : 'Intro block';
    }
    else if (t === 'aboutBlock') {
      var abPgHdr = findCustomPage(sel && sel.pageId);
      var abHdr = abPgHdr ? ((sel && sel.id) ? findAboutBlock(abPgHdr, sel.id) : ensureAboutBlocks(abPgHdr)[i]) : null;
      title = abHdr ? aboutBlockLabel(abHdr) : 'About block';
    }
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
    inspModeBtn = h('button', {
      class: 'ib insp-mode' + (editorLayout === 'float' ? ' on' : ''),
      type: 'button',
      'aria-label': editorLayout === 'float' ? 'Dock editor panel to the right' : 'Switch editor panel to floating window',
      title: editorLayout === 'float' ? 'Dock right' : 'Float window',
      onclick: function () { toggleEditorLayout(); }
    }, icon(editorLayout === 'float' ? 'dock' : 'float', 18));
    acts.appendChild(inspModeBtn);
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
    var inspKey = (sel ? (sel.t + ':' + (sel.id || sel.i || 0) + ':' + (sel.pageId || '')) : 'page') + '|' + active;
    var keepScroll = inspBody.__inspKey === inspKey;
    var prevScrollTop = keepScroll ? inspBody.scrollTop : 0;
    inspBody.__inspKey = inspKey;
    inspBody.textContent = '';
    if (pageBtn) pageBtn.classList.toggle('on', !sel);
    syncSwitch();
    if (tabs[active]) tabs[active].f(inspBody);
    var targetY = keepScroll ? prevScrollTop : 0;
    inspBody.scrollTop = targetY;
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

  /* ---------- GitHub connection (sessionStorage only) ---------- */
  function getCfg() {
    try { localStorage.removeItem('lib_gh'); } catch (e) {}
    try {
      var c = JSON.parse(sessionStorage.getItem('lib_gh') || 'null');
      if (c && typeof c === 'object') return c;
    } catch (e) {}
    return memCfg;
  }
  function setCfg(c) {
    memCfg = c;
    try { localStorage.removeItem('lib_gh'); } catch (e) {}
    try { sessionStorage.setItem('lib_gh', JSON.stringify(c)); } catch (e) {}
  }
  function clearCfg() {
    memCfg = null;
    repoMediaCache = null;
    repoMediaPromise = null;
    try { sessionStorage.removeItem('lib_gh'); } catch (e) {}
    try { localStorage.removeItem('lib_gh'); } catch (e) {}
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
    var existing = getCfg();
    var c = Object.assign(guessCfg(), existing || {});
    sheet('GitHub connection', function (body, close) {
      body.appendChild(h('p', { class: 'note', text: 'This lets the Save button publish to your repository. Your token is stored only for this tab session and clears when you close the tab.' }));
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
      body.appendChild(h('label', { class: 'f' }, h('span', { text: 'Access token (session only, clears when tab closes)' }), t));
      var actions = h('div', { class: 'row' },
        sb('Save connection', function () {
          if (!c.owner || !c.repo || !c.token) { toast('Fill in username, repository and token.'); return; }
          setCfg(c);
          close();
          toast('Connection saved for this session.');
          if (then) then();
        }, 'primary')
      );
      if (existing && (existing.token || existing.owner || existing.repo)) {
        actions.appendChild(sb('Clear saved token', function () {
          clearCfg();
          c.token = '';
          t.value = '';
          close();
          toast('Saved GitHub token cleared.');
          if (then) then();
        }));
      }
      body.appendChild(actions);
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
    (Array.isArray(S.customFonts) ? S.customFonts : []).forEach(function (cf) {
      if (cf && cf.path) list.push(cf.path);
    });
    /* Include Main, Work, Network, and Shop button/product images so uploads are saved cleanly. */
    var CH = S.choose || {};
    list.push(CH.bg, CH.work && CH.work.image, CH.network && CH.network.image);
    ((S.landing && S.landing.cards) || []).forEach(function (c) { list.push(c.image); });
    (S.buttons || []).forEach(function (b) { list.push(b && b.image); });
    ((S.landing && S.landing.buttons) || []).forEach(function (b) { list.push(b && b.image); });
    ((S.landing && Array.isArray(S.landing.homeBlocks)) ? S.landing.homeBlocks : []).forEach(function (hb) {
      if (hb && hb.src) list.push(hb.src);
    });
    ((S.workPage && S.workPage.buttons) || []).forEach(function (b) { list.push(b && b.image); });
    ((S.shop && S.shop.buttons) || []).forEach(function (b) { list.push(b && b.image); });
    var shopList = [].concat((S.shop && Array.isArray(S.shop.items)) ? S.shop.items : [], (S.shop && Array.isArray(S.shop.products)) ? S.shop.products : []);
    shopList.forEach(function (it) {
      if (!it) return;
      list.push(it.image, it.downloadUrl);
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
      ((pg.fileIndex && Array.isArray(pg.fileIndex.rows)) ? pg.fileIndex.rows : []).forEach(function (row) {
        if (row && row.image) list.push(row.image);
      });
      if (pg.layoutData && typeof pg.layoutData === 'object') {
        if (pg.layoutData.image) list.push(pg.layoutData.image);
        if (pg.layoutData.slot1Image) list.push(pg.layoutData.slot1Image);
        if (pg.layoutData.slot2StampImage) list.push(pg.layoutData.slot2StampImage);
        if (pg.layoutData.slot3Image) list.push(pg.layoutData.slot3Image);
        if (Array.isArray(pg.layoutData.blocks)) {
          pg.layoutData.blocks.forEach(function (b) {
            if (!b) return;
            if (b.src) list.push(b.src);
            if (b.image) list.push(b.image);
          });
        }
      }
    });
    ensureProjects().items.forEach(function (p) {
      list.push(p.image, p.video);
      (Array.isArray(p.media) ? p.media : []).forEach(function (m) { list.push(m.src); });
    });
    (Array.isArray(S.floatingItems) ? S.floatingItems : []).forEach(function (fi) {
      if (fi && fi.src) list.push(fi.src);
    });
    ((S.networkIndex && Array.isArray(S.networkIndex.rows)) ? S.networkIndex.rows : []).forEach(function (row) {
      if (row && row.image) list.push(row.image);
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
        toast('That video is ' + Math.round(f.size / 1048576) + ' MB. The limit is ' + VIDEO_MAX_MB + ' MB. Paste a YouTube or Vimeo link for anything bigger.');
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
  var IMAGE_TARGET_BYTES = 700 * 1024;
  var _webpEncOk = null;
  function supportsWebpEncode() {
    if (_webpEncOk !== null) return _webpEncOk;
    try {
      var probe = document.createElement('canvas');
      probe.width = 2; probe.height = 2;
      _webpEncOk = probe.toDataURL('image/webp', 0.8).indexOf('data:image/webp') === 0;
    } catch (e) {
      _webpEncOk = false;
    }
    return _webpEncOk;
  }
  function dataUrlBytes(dataUrl) {
    var s = String(dataUrl || '');
    var idx = s.indexOf(',');
    if (idx < 0) return s.length;
    var b64 = s.slice(idx + 1);
    var pad = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
    return Math.max(0, Math.floor(b64.length * 0.75) - pad);
  }
  function imageHasAlpha(img) {
    try {
      var sw = Math.min(64, Math.max(1, img.naturalWidth));
      var sh = Math.min(64, Math.max(1, img.naturalHeight));
      var sc = document.createElement('canvas');
      sc.width = sw; sc.height = sh;
      var sctx = sc.getContext('2d', { willReadFrequently: true });
      if (!sctx) return false;
      sctx.drawImage(img, 0, 0, sw, sh);
      var px = sctx.getImageData(0, 0, sw, sh).data;
      for (var i = 3; i < px.length; i += 4) {
        if (px[i] < 250) return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }
  function encodeCanvasUnderLimit(img, maxDim, minDim, mime, qualities, fillWhite) {
    var natW = img.naturalWidth, natH = img.naturalHeight;
    var maxSide = Math.max(natW, natH);
    var scale = Math.min(1, maxDim / Math.max(1, maxSide));
    var best = null;
    for (var step = 0; step < 5; step++) {
      var w = Math.max(1, Math.round(natW * scale));
      var hh = Math.max(1, Math.round(natH * scale));
      var c = document.createElement('canvas');
      c.width = w; c.height = hh;
      var ctx = c.getContext('2d');
      if (fillWhite) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, hh);
      }
      ctx.drawImage(img, 0, 0, w, hh);
      for (var qi = 0; qi < qualities.length; qi++) {
        var q = qualities[qi];
        var d = q == null ? c.toDataURL(mime) : c.toDataURL(mime, q);
        if (d.indexOf('data:' + mime) !== 0) return best;
        var bytes = dataUrlBytes(d);
        if (!best || bytes < best.bytes) best = { data: d, bytes: bytes, w: w, h: hh };
        if (bytes <= IMAGE_TARGET_BYTES) return { data: d, bytes: bytes, w: w, h: hh };
      }
      if (Math.max(w, hh) <= minDim) break;
      var nextMax = Math.max(minDim, Math.round(Math.max(w, hh) * 0.82));
      scale = Math.min(scale * 0.82, nextMax / Math.max(1, maxSide));
    }
    return best;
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
    if (extRaw === 'svg' || (f && f.type === 'image/svg+xml')) {
      var svgFr = new FileReader();
      svgFr.onerror = function () {
        if (onFail) onFail(); else toast('I could not open that SVG.');
      };
      svgFr.onload = function () {
        var svgPath = 'images/' + kind + '-' + Date.now().toString(36) + '.svg';
        pending[svgPath] = { b64: String(svgFr.result).split(',')[1] || '', url: svgFr.result };
        toast('SVG added. Tap Save to publish it.');
        done(svgPath);
      };
      svgFr.readAsDataURL(f);
      return;
    }
    toast('Optimizing picture…');
    var fr = new FileReader();
    fr.onerror = function () {
      if (onFail) onFail(); else toast('I could not open that file. Try another picture.');
    };
    fr.onload = function () {
      var rawDataUrl = String(fr.result || '');
      var img = new Image();
      img.onload = function () {
        try {
          var isLogo = kind === 'logo';
          var needsAlpha = isLogo || kind === 'choose' || kind === 'landing' || (f.type === 'image/png' || f.type === 'image/webp' ? imageHasAlpha(img) : false);
          var maxDim = kind === 'banner' ? 2200 : (isLogo ? 800 : 1800);
          var minDim = isLogo ? 512 : 900;
          var useWebp = supportsWebpEncode();
          var targetMime, ext, out;

          if (useWebp) {
            targetMime = 'image/webp';
            ext = 'webp';
            out = encodeCanvasUnderLimit(img, maxDim, minDim, 'image/webp', [0.86, 0.80, 0.72, 0.64, 0.56, 0.48], false);
          } else if (needsAlpha) {
            targetMime = 'image/png';
            ext = 'png';
            out = encodeCanvasUnderLimit(img, maxDim, minDim, 'image/png', [null], false);
          } else {
            targetMime = 'image/jpeg';
            ext = 'jpg';
            out = encodeCanvasUnderLimit(img, maxDim, minDim, 'image/jpeg', [0.86, 0.78, 0.70, 0.62, 0.52], true);
          }

          var safeOrig = /^(image\/(webp|jpeg|png))$/.test(String(f.type || '').toLowerCase());
          var origExt = f.type === 'image/webp' ? 'webp' : (f.type === 'image/png' ? 'png' : 'jpg');
          var data, finalExt, finalBytes;
          if (!out || (safeOrig && f.size <= IMAGE_TARGET_BYTES && f.size < out.bytes)) {
            data = rawDataUrl;
            finalExt = safeOrig ? origExt : ext;
            finalBytes = f.size || dataUrlBytes(rawDataUrl);
          } else {
            data = out.data;
            finalExt = ext;
            finalBytes = out.bytes;
          }
          var kb = Math.max(1, Math.round(finalBytes / 1024));
          var path = 'images/' + kind + '-' + Date.now().toString(36) + '.' + finalExt;
          pending[path] = { b64: data.split(',')[1] || '', url: data };
          toast((needsAlpha ? 'Picture added (' + kb + ' KB, transparency kept).' : 'Picture added (' + kb + ' KB).') + ' Tap Save to publish it.');
          done(path);
        } catch (err) {
          if (onFail) onFail(); else toast('I could not process that picture. Try a JPG, PNG or WebP.');
        }
      };
      img.onerror = function () {
        if (onFail) onFail(); else toast('That picture type can’t be read here. Use a JPG, PNG or WebP.');
      };
      img.src = rawDataUrl;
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
    [['Overall', 'overall', null], ['Main 1', 'screenMain1', 'choose'], ['Main 2', 'screenMain2', 'choose'], ['Work', 'screenWork', 'work'], ['Shop', 'screenShop', 'shop'], ['Network', 'page', 'network']].forEach(function (p) {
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

  var EDITOR_LAYOUT_KEY = 'lib_editor_layout';
  var EDITOR_FLOAT_KEY = 'lib_editor_float_rect';
  function getEditorLayout() {
    try {
      return localStorage.getItem(EDITOR_LAYOUT_KEY) === 'float' ? 'float' : 'docked';
    } catch (e) {
      return 'docked';
    }
  }
  function saveEditorLayout(mode) {
    try { localStorage.setItem(EDITOR_LAYOUT_KEY, mode === 'float' ? 'float' : 'docked'); } catch (e) {}
  }
  function readFloatRect() {
    try {
      var r = JSON.parse(localStorage.getItem(EDITOR_FLOAT_KEY) || 'null');
      if (r && typeof r === 'object') return r;
    } catch (e) {}
    return null;
  }
  function saveFloatRect(r) {
    try { localStorage.setItem(EDITOR_FLOAT_KEY, JSON.stringify(r)); } catch (e) {}
  }
  function clampFloatRect(r) {
    var vw = window.innerWidth || 1024;
    var vh = window.innerHeight || 768;
    var defaultW = vw <= 760 ? Math.min(336, vw - 16) : 340;
    var defaultH = vw <= 760 ? Math.min(Math.round(vh * 0.56), 460) : Math.min(Math.round(vh * 0.68), 600);
    var w = Number(r && r.w) || defaultW;
    var hPx = Number(r && r.h) || defaultH;
    w = Math.max(Math.min(290, vw - 16), Math.min(vw - 16, Math.round(w)));
    hPx = Math.max(180, Math.min(vh - 76, Math.round(hPx)));
    var defX = vw <= 760 ? Math.max(8, Math.round((vw - w) / 2)) : Math.max(8, vw - w - 18);
    var defY = vw <= 760 ? 68 : 72;
    var x = (r && typeof r.x === 'number' && isFinite(r.x)) ? r.x : defX;
    var y = (r && typeof r.y === 'number' && isFinite(r.y)) ? r.y : defY;
    var maxX = Math.max(8, vw - Math.min(w, vw - 16) - 8);
    var maxY = Math.max(62, vh - 52);
    x = Math.max(8, Math.min(maxX, Math.round(x)));
    y = Math.max(62, Math.min(maxY, Math.round(y)));
    return { x: x, y: y, w: w, h: hPx };
  }
  function applyFloatRect(r) {
    var c = clampFloatRect(r);
    root.style.setProperty('--insp-x', c.x + 'px');
    root.style.setProperty('--insp-y', c.y + 'px');
    root.style.setProperty('--insp-w', c.w + 'px');
    root.style.setProperty('--insp-fh', c.h + 'px');
    return c;
  }
  function clearFloatVars() {
    root.style.removeProperty('--insp-x');
    root.style.removeProperty('--insp-y');
    root.style.removeProperty('--insp-w');
    root.style.removeProperty('--insp-fh');
  }
  function syncLayoutModeButtons() {
    var isFloat = editorLayout === 'float';
    var lbl = isFloat ? 'Dock editor panel to the right' : 'Switch editor panel to floating window';
    var ttl = isFloat ? 'Dock right' : 'Float window';
    var ic = isFloat ? 'dock' : 'float';
    [layoutModeBtn, inspModeBtn].forEach(function (btn) {
      if (!btn) return;
      btn.classList.toggle('on', isFloat);
      btn.setAttribute('aria-label', lbl);
      btn.setAttribute('title', ttl);
      btn.textContent = '';
      btn.appendChild(icon(ic, btn === inspModeBtn ? 18 : 20));
    });
  }
  function applyEditorLayout(mode, skipSave) {
    editorLayout = mode === 'float' ? 'float' : 'docked';
    if (!skipSave) saveEditorLayout(editorLayout);
    root.classList.toggle('editor-float', editorLayout === 'float');
    if (editorLayout === 'float') {
      applyFloatRect(readFloatRect());
      root.style.setProperty('--insp-h', '0px');
    } else {
      clearFloatVars();
      if (insp) {
        insp.style.removeProperty('width');
        insp.style.removeProperty('height');
        insp.classList.remove('is-dragging');
        root.style.setProperty('--insp-h', insp.offsetHeight + 'px');
      }
    }
    syncLayoutModeButtons();
    if (editing) syncScrollAfterModeChange();
  }
  function toggleEditorLayout() {
    applyEditorLayout(editorLayout === 'float' ? 'docked' : 'float');
  }
  function bindFloatDrag(headEl, panelEl) {
    var dragging = false, pointerId = -1, startX = 0, startY = 0, origX = 0, origY = 0;
    function onDown(e) {
      if (editorLayout !== 'float') return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.target && e.target.closest && e.target.closest('button, input, select, textarea, a')) return;
      var rect = panelEl.getBoundingClientRect();
      dragging = true;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      origX = rect.left;
      origY = rect.top;
      panelEl.classList.add('is-dragging');
      try { headEl.setPointerCapture(pointerId); } catch (err) {}
      e.preventDefault();
    }
    function onMove(e) {
      if (!dragging || e.pointerId !== pointerId) return;
      var curW = panelEl.offsetWidth || 340;
      var curH = panelEl.offsetHeight || 400;
      var c = clampFloatRect({ x: origX + (e.clientX - startX), y: origY + (e.clientY - startY), w: curW, h: curH });
      root.style.setProperty('--insp-x', c.x + 'px');
      root.style.setProperty('--insp-y', c.y + 'px');
    }
    function onUp(e) {
      if (!dragging || (e && e.pointerId !== undefined && e.pointerId !== pointerId)) return;
      dragging = false;
      panelEl.classList.remove('is-dragging');
      try { headEl.releasePointerCapture(pointerId); } catch (err) {}
      pointerId = -1;
      var rect = panelEl.getBoundingClientRect();
      var savedR = readFloatRect() || {};
      var c = clampFloatRect({ x: rect.left, y: rect.top, w: rect.width || savedR.w, h: panelEl.classList.contains('min') ? savedR.h : (rect.height || savedR.h) });
      saveFloatRect(c);
    }
    headEl.addEventListener('pointerdown', onDown);
    headEl.addEventListener('pointermove', onMove);
    headEl.addEventListener('pointerup', onUp);
    headEl.addEventListener('pointercancel', onUp);
    return function () {
      headEl.removeEventListener('pointerdown', onDown);
      headEl.removeEventListener('pointermove', onMove);
      headEl.removeEventListener('pointerup', onUp);
      headEl.removeEventListener('pointercancel', onUp);
    };
  }
  function bindFloatResize(panelEl) {
    var resizeRaf = 0;
    function onWinResize() {
      if (editorLayout !== 'float' || !insp) return;
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(function () {
        resizeRaf = 0;
        if (editorLayout !== 'float' || !insp) return;
        var rect = insp.getBoundingClientRect();
        var prev = readFloatRect() || {};
        var c = applyFloatRect({ x: rect.left, y: rect.top, w: rect.width || prev.w, h: insp.classList.contains('min') ? prev.h : (rect.height || prev.h) });
        saveFloatRect(c);
      });
    }
    function onPanelUp() {
      if (editorLayout !== 'float' || !insp || insp.classList.contains('min')) return;
      var inlineW = parseFloat(insp.style.width);
      var inlineH = parseFloat(insp.style.height);
      if (inlineW || inlineH) {
        var rect = insp.getBoundingClientRect();
        var c = clampFloatRect({ x: rect.left, y: rect.top, w: rect.width, h: rect.height });
        insp.style.removeProperty('width');
        insp.style.removeProperty('height');
        applyFloatRect(c);
        saveFloatRect(c);
      }
    }
    window.addEventListener('resize', onWinResize, { passive: true });
    panelEl.addEventListener('pointerup', onPanelUp);
    return function () {
      if (resizeRaf) { cancelAnimationFrame(resizeRaf); resizeRaf = 0; }
      window.removeEventListener('resize', onWinResize);
      panelEl.removeEventListener('pointerup', onPanelUp);
    };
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
    layoutModeBtn = h('button', {
      class: 'ib',
      type: 'button',
      'aria-label': 'Switch editor panel to floating window',
      title: 'Float window',
      onclick: toggleEditorLayout
    }, icon('float', 20));
    tbar = h('div', { class: 'tbar chrome' },
      ib('close', 'Exit editing', exitEdit),
      undoBtn, redoBtn,
      h('span', { class: 'sp' }),
      layoutModeBtn,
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
    floatDragCleanup = bindFloatDrag(inspHead, insp);
    floatResizeCleanup = bindFloatResize(insp);
    applyEditorLayout(getEditorLayout(), true);
    if (window.ResizeObserver) {
      var roRaf = 0, lastH = -1;
      ro = new ResizeObserver(function () {
        if (!insp) return;
        if (editorLayout === 'float') {
          if (lastH !== 0) {
            lastH = 0;
            root.style.setProperty('--insp-h', '0px');
          }
          return;
        }
        var hPx = insp.offsetHeight;
        if (hPx === lastH) return;
        lastH = hPx;
        if (roRaf) cancelAnimationFrame(roRaf);
        roRaf = requestAnimationFrame(function () {
          roRaf = 0;
          if (insp && editorLayout !== 'float') root.style.setProperty('--insp-h', insp.offsetHeight + 'px');
        });
      });
      ro.observe(insp);
      ro._cancel = function () { if (roRaf) { cancelAnimationFrame(roRaf); roRaf = 0; } };
    }
    updateBar();
  }
  function hideChrome() {
    if (floatDragCleanup) { floatDragCleanup(); floatDragCleanup = null; }
    if (floatResizeCleanup) { floatResizeCleanup(); floatResizeCleanup = null; }
    if (ro) { if (ro._cancel) ro._cancel(); ro.disconnect(); ro = null; }
    if (tbar) { tbar.remove(); tbar = null; }
    if (insp) { insp.remove(); insp = null; }
    if (vswitchEl) { vswitchEl.remove(); vswitchEl = null; }
    if (screenswEl) { screenswEl.remove(); screenswEl = null; }
    if (backBtn) { backBtn.remove(); backBtn = null; }
    saveBtn = null; pageBtn = null; undoBtn = null; redoBtn = null; layoutModeBtn = null; inspModeBtn = null; inspHead = null; inspTabs = null; inspBody = null;
    root.classList.remove('editor-float');
    clearFloatVars();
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

  function syncScrollAfterModeChange() {
    resetHomeScreen3Lock();
    if (window.TestlabsScroll && typeof window.TestlabsScroll.syncMode === 'function') {
      window.TestlabsScroll.syncMode();
    }
    bindHomeScrollSync();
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
    syncScrollAfterModeChange();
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
    syncScrollAfterModeChange();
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
    syncScrollAfterModeChange();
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
    syncScrollAfterModeChange();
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
          toast('Use a letter, number, symbol, or F1 to F12 key.');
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
    if (inlineEditState || (e.target && e.target.isContentEditable)) return;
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
    if (location.hash === '#edit') enterEdit();
  });
  app.addEventListener('click', function (e) {
    if (inlineEditState && !e.target.closest('.is-inline-editing, [contenteditable="true"], [contenteditable="plaintext-only"]')) {
      finishInlineEdit(false);
    }
    if (editing && !e.target.closest('.blk, .addb, .slidebar, .fp-item')) select(null);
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
      if (!e.target.closest('.blk, .addb, .slidebar, .fp-item') && sel) {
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
    var imgs = Array.prototype.slice.call(viewEl.querySelectorAll('img')).slice(0, 6);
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

  function scheduleBackgroundWarm() {
    if (editing) return;
    var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn && conn.saveData) return;
    var run = function () {
      if (editing) return;
      ['work', 'shop', 'network'].forEach(function (vn) {
        if (vn !== initialActiveViewName()) prepareViewMedia(vn);
      });
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(run, { timeout: 1400 });
    } else {
      setTimeout(run, 900);
    }
  }

  function loadPublic() {
    var timeout = new Promise(function (res) { setTimeout(function () { res(null); }, 2500); });
    var req = fetch('site.json?v=' + Date.now(), { cache: 'no-store' })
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
    return Promise.all([waitForFontsReady(S, 750), waitForActiveMediaReady(activeView, 500)]);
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
    if (want === 'screenChoose') want = 'screenMain1';
    var pid = sel && sel.pageId;
    Array.prototype.forEach.call(document.querySelectorAll('.screensw button'), function (b) {
      var ds = b.getAttribute('data-screen');
      var on = ds === want && (ds !== 'customPage' || b.getAttribute('data-page-id') === pid);
      b.classList.toggle('on', on);
    });
  }

  function renderScrollFeelSection(body) {
    ensureScrollConfig();
    var presetBtns = {};
    var badge = h('span', { class: 'sf-badge' });
    var lerpInput = null;
    var lerpVal = null;
    var lerpRow = null;
    var wheelInput = null;
    var wheelVal = null;
    var wheelRow = null;
    var btnInput = null;
    var btnVal = null;
    var snapInput = null;

    function syncPresetBadgeAndButtons() {
      var cur = ensureScrollConfig();
      var curKey = detectScrollPresetKey(cur);
      cur.preset = curKey;
      badge.textContent = curKey === 'custom' ? 'CUSTOM' : curKey.replace('-', ' ').toUpperCase();
      badge.classList.toggle('is-custom', curKey === 'custom');
      Object.keys(presetBtns).forEach(function (k) {
        var on = k === curKey;
        presetBtns[k].classList.toggle('on', on);
        presetBtns[k].setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var isNative = cur.mode === 'native';
      if (lerpInput) lerpInput.disabled = isNative;
      if (lerpRow) lerpRow.classList.toggle('is-disabled', isNative);
      if (wheelInput) wheelInput.disabled = isNative;
      if (wheelRow) wheelRow.classList.toggle('is-disabled', isNative);
    }

    function syncValuesFromConfig() {
      var cur = ensureScrollConfig();
      if (lerpInput) lerpInput.value = String(cur.mode === 'native' ? 1.0 : cur.lerp);
      if (lerpVal) lerpVal.textContent = cur.mode === 'native' ? 'NATIVE' : Number(cur.lerp).toFixed(3);
      if (wheelInput) wheelInput.value = String(cur.wheelMultiplier);
      if (wheelVal) wheelVal.textContent = Number(cur.wheelMultiplier).toFixed(2) + 'x';
      if (btnInput) btnInput.value = String(cur.buttonDuration);
      if (btnVal) btnVal.textContent = Number(cur.buttonDuration).toFixed(2) + 's';
      if (snapInput) snapInput.checked = cur.snapHome === true;
      syncPresetBadgeAndButtons();
    }

    var headRow = h('div', { class: 'sf-head' },
      h('div', { class: 'sec', text: 'SCROLL FEEL' }),
      badge
    );
    body.appendChild(headRow);
    body.appendChild(h('p', { class: 'sf-subnote', text: 'Applies to page scrolling and VERTICAL STACK mode.' }));

    var grid = h('div', { class: 'sf-grid', role: 'group', 'aria-label': 'Scroll feel presets' });
    SCROLL_PRESET_LIST.forEach(function (p) {
      var b = h('button', {
        class: 'sf-btn',
        type: 'button',
        'data-scroll-preset': p.key,
        text: p.label,
        onclick: function () {
          var cur = ensureScrollConfig();
          cur.preset = p.key;
          cur.mode = p.mode;
          cur.lerp = p.lerp;
          cur.wheelMultiplier = p.wheelMultiplier;
          cur.buttonDuration = p.buttonDuration;
          applyScrollConfig();
          syncValuesFromConfig();
          chg();
        }
      });
      presetBtns[p.key] = b;
      grid.appendChild(b);
    });
    body.appendChild(grid);

    lerpVal = h('span');
    lerpInput = h('input', {
      type: 'range', min: '0.04', max: '0.35', step: '0.005',
      'aria-label': 'Smoothness (Lerp)'
    });
    lerpInput.addEventListener('input', function () {
      var cur = ensureScrollConfig();
      cur.mode = 'lenis';
      cur.lerp = Number(lerpInput.value);
      cur.preset = detectScrollPresetKey(cur);
      lerpVal.textContent = Number(cur.lerp).toFixed(3);
      applyScrollConfig();
      syncPresetBadgeAndButtons();
      chg();
    });
    lerpRow = h('div', { class: 'rng sf-rng' },
      h('div', { class: 'chead' }, h('span', { text: 'Smoothness (Lerp)' }), lerpVal),
      lerpInput,
      h('p', { class: 'sf-hint', text: 'Lower = slower, Higher = snappier' })
    );
    body.appendChild(lerpRow);

    wheelVal = h('span');
    wheelInput = h('input', {
      type: 'range', min: '0.30', max: '2.00', step: '0.05',
      'aria-label': 'Wheel Speed'
    });
    wheelInput.addEventListener('input', function () {
      var cur = ensureScrollConfig();
      cur.mode = 'lenis';
      cur.wheelMultiplier = Number(wheelInput.value);
      cur.preset = detectScrollPresetKey(cur);
      wheelVal.textContent = Number(cur.wheelMultiplier).toFixed(2) + 'x';
      applyScrollConfig();
      syncPresetBadgeAndButtons();
      chg();
    });
    wheelRow = h('div', { class: 'rng sf-rng' },
      h('div', { class: 'chead' }, h('span', { text: 'Wheel Speed' }), wheelVal),
      wheelInput
    );
    body.appendChild(wheelRow);

    btnVal = h('span');
    btnInput = h('input', {
      type: 'range', min: '0.25', max: '1.50', step: '0.05',
      'aria-label': 'Explore Button (s)'
    });
    btnInput.addEventListener('input', function () {
      var cur = ensureScrollConfig();
      cur.buttonDuration = Number(btnInput.value);
      cur.preset = detectScrollPresetKey(cur);
      btnVal.textContent = Number(cur.buttonDuration).toFixed(2) + 's';
      applyScrollConfig();
      syncPresetBadgeAndButtons();
      chg();
    });
    body.appendChild(h('div', { class: 'rng sf-rng' },
      h('div', { class: 'chead' }, h('span', { text: 'Explore Button (s)' }), btnVal),
      btnInput
    ));

    snapInput = h('input', { type: 'checkbox' });
    snapInput.checked = ensureScrollConfig().snapHome === true;
    snapInput.addEventListener('change', function () {
      var cur = ensureScrollConfig();
      cur.snapHome = snapInput.checked;
      applyScrollConfig();
      chg();
    });
    body.appendChild(h('label', { class: 'chk' }, h('span', { text: 'Gentle Home Snap' }), snapInput));

    var testBtn = h('button', {
      class: 'sbtn primary sf-action',
      type: 'button',
      text: 'TEST SCROLL (1 <-> 2)',
      onclick: function () {
        if (window.__testlabsCurrentView && window.__testlabsCurrentView() !== 'choose' && window.__testlabsGo) {
          window.__testlabsGo('choose');
        }
        setTimeout(function () {
          var scroller = getHomeScroller();
          var s2 = document.querySelector('#view-choose .ld-screen2');
          if (!scroller || !s2) return;
          var s2Top = s2.offsetTop;
          var goToTop = scroller.scrollTop >= Math.max(80, s2Top * 0.45);
          scrollHomeToY(goToTop ? 0 : s2Top, { duration: ensureScrollConfig().buttonDuration });
        }, 40);
      }
    });
    var resetBtn = h('button', {
      class: 'sbtn sf-action',
      type: 'button',
      text: 'Reset to Crisp',
      onclick: function () {
        var cur = ensureScrollConfig();
        cur.preset = 'crisp';
        cur.mode = 'lenis';
        cur.lerp = 0.115;
        cur.wheelMultiplier = 0.95;
        cur.buttonDuration = 0.6;
        cur.snapHome = false;
        applyScrollConfig();
        syncValuesFromConfig();
        chg();
      }
    });
    body.appendChild(h('div', { class: 'sf-actions' }, testBtn, resetBtn));

    syncValuesFromConfig();
  }

  function renderHeroTransitionSection(body) {
    ensureScrollConfig();
    var btns = {};
    var swatchBtns = {};
    var badge = h('span', { class: 'sf-badge' });
    var durInput = null;
    var durVal = null;
    var noiPanel = null;
    var colorPick = null;
    var colorHex = null;
    var colsInput = null;
    var colsVal = null;

    var NOI_SWATCHES = [
      { label: 'BLUE', hex: '#0066ff' },
      { label: 'RED', hex: '#df3649' },
      { label: 'WHITE', hex: '#d9d9d9' }
    ];

    function syncUI() {
      var cur = ensureScrollConfig();
      var k = normHeroTransitionKey(cur.transition);
      cur.transition = k;
      cur.transitionColor = normHeroColor(cur.transitionColor);
      cur.transitionCols = normHeroCols(cur.transitionCols);
      badge.textContent = k.replace(/-/g, ' ').toUpperCase();
      Object.keys(btns).forEach(function (key) {
        var on = key === k;
        btns[key].classList.toggle('on', on);
        btns[key].setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if (noiPanel) noiPanel.hidden = (k !== 'noi-blocks');
      if (colorPick) colorPick.value = cur.transitionColor;
      if (colorHex && document.activeElement !== colorHex) colorHex.value = cur.transitionColor.toUpperCase();
      Object.keys(swatchBtns).forEach(function (hex) {
        var son = hex === cur.transitionColor;
        swatchBtns[hex].classList.toggle('on', son);
        swatchBtns[hex].setAttribute('aria-pressed', son ? 'true' : 'false');
      });
      if (colsInput) colsInput.value = String(cur.transitionCols);
      if (colsVal) colsVal.textContent = String(cur.transitionCols) + ' cols';
      if (durInput) durInput.value = String(cur.transitionDuration);
      if (durVal) durVal.textContent = String(cur.transitionDuration) + 'ms';
    }

    function runLivePreview(key) {
      var cur = ensureScrollConfig();
      var activeView = window.__testlabsCurrentView ? window.__testlabsCurrentView() : 'choose';
      if (activeView !== 'choose' && window.__testlabsGo) {
        window.__testlabsGo('choose');
      }
      setTimeout(function () {
        var scroller = getHomeScroller();
        var s2 = document.querySelector('#view-choose .ld-screen2');
        if (!scroller || !s2) return;
        var s2Top = s2.offsetTop;
        var onScreen2 = scroller.scrollTop >= Math.max(80, s2Top * 0.45);
        var from = onScreen2 ? 2 : 1;
        var to = onScreen2 ? 1 : 2;
        if (key === 'vertical-stack' || key === 'stack-cards') {
          if (window.HeroTransitions && window.HeroTransitions.cancel) window.HeroTransitions.cancel();
          scrollHomeToY(to === 1 ? 0 : s2Top, { duration: cur.buttonDuration });
          return;
        }
        if (window.HeroTransitions && typeof window.HeroTransitions.play === 'function') {
          window.HeroTransitions.play({
            transition: key,
            duration: cur.transitionDuration,
            color: cur.transitionColor,
            cols: cur.transitionCols,
            from: from,
            to: to
          });
        }
      }, activeView !== 'choose' ? 90 : 30);
    }

    body.appendChild(h('div', { class: 'ht-head' },
      h('div', { class: 'sec', text: 'HERO TRANSITION' }),
      badge
    ));

    var grid = h('div', { class: 'ht-grid', role: 'group', 'aria-label': 'Hero transition presets' });
    HERO_TRANSITION_LIST.forEach(function (t) {
      var b = h('button', {
        class: 'ht-btn',
        type: 'button',
        'data-hero-preset': t.key,
        text: t.label,
        onclick: function () {
          var cur = ensureScrollConfig();
          cur.transition = t.key;
          applyScrollConfig();
          syncUI();
          chg();
          runLivePreview(t.key);
        }
      });
      btns[t.key] = b;
      grid.appendChild(b);
    });
    body.appendChild(grid);

    colorPick = h('input', {
      type: 'color',
      class: 'ht-color-pick',
      'aria-label': 'Block Color picker'
    });
    colorHex = h('input', {
      type: 'text',
      class: 'ht-color-hex',
      maxlength: '7',
      spellcheck: 'false',
      'aria-label': 'Block Color hex'
    });
    function commitBlockColor(val, replay) {
      var cur = ensureScrollConfig();
      cur.transitionColor = normHeroColor(val);
      applyScrollConfig();
      syncUI();
      chg();
      if (replay) runLivePreview('noi-blocks');
    }
    colorPick.addEventListener('input', function () {
      commitBlockColor(colorPick.value, false);
    });
    colorPick.addEventListener('change', function () {
      commitBlockColor(colorPick.value, true);
    });
    colorHex.addEventListener('input', function () {
      var raw = String(colorHex.value || '').trim();
      if (/^#[0-9a-fA-F]{6}$/.test(raw) || /^#[0-9a-fA-F]{3}$/.test(raw)) {
        commitBlockColor(raw, false);
      }
    });
    colorHex.addEventListener('change', function () {
      commitBlockColor(colorHex.value, true);
    });

    var swWrap = h('div', { class: 'ht-swatches', role: 'group', 'aria-label': 'Quick block color swatches' });
    NOI_SWATCHES.forEach(function (sw) {
      var chip = h('span', { class: 'ht-swatch-chip', 'aria-hidden': 'true' });
      chip.style.background = sw.hex;
      var sb = h('button', {
        type: 'button',
        class: 'ht-swatch',
        'data-noi-swatch': sw.hex,
        title: sw.label + ' (' + sw.hex + ')',
        'aria-label': sw.label + ' ' + sw.hex,
        onclick: function () {
          commitBlockColor(sw.hex, true);
        }
      }, chip, h('span', { text: sw.label }));
      swatchBtns[sw.hex] = sb;
      swWrap.appendChild(sb);
    });

    colsVal = h('span');
    colsInput = h('input', {
      type: 'range', min: '12', max: '30', step: '2',
      'aria-label': 'Block Density (Cols)'
    });
    colsInput.addEventListener('input', function () {
      var cur = ensureScrollConfig();
      cur.transitionCols = normHeroCols(colsInput.value);
      colsVal.textContent = String(cur.transitionCols) + ' cols';
      applyScrollConfig();
      chg();
    });

    noiPanel = h('div', { class: 'ht-noi-opts', 'data-noi-options': '1' },
      h('div', { class: 'ht-noi-label', text: 'Block Color' }),
      h('div', { class: 'ht-color-row' }, colorPick, colorHex),
      swWrap,
      h('div', { class: 'rng sf-rng' },
        h('div', { class: 'chead' }, h('span', { text: 'Block Density (Cols)' }), colsVal),
        colsInput
      )
    );
    body.appendChild(noiPanel);

    durVal = h('span');
    durInput = h('input', {
      type: 'range', min: '350', max: '1800', step: '50',
      'aria-label': 'Duration (ms)'
    });
    durInput.addEventListener('input', function () {
      var cur = ensureScrollConfig();
      cur.transitionDuration = Math.round(clampNum(durInput.value, 900, 350, 1800));
      durVal.textContent = String(cur.transitionDuration) + 'ms';
      applyScrollConfig();
      chg();
    });
    body.appendChild(h('div', { class: 'rng sf-rng' },
      h('div', { class: 'chead' }, h('span', { text: 'Duration (ms)' }), durVal),
      durInput
    ));

    var playBtn = h('button', {
      class: 'sbtn primary ht-action',
      type: 'button',
      text: 'PLAY 1 <-> 2',
      onclick: function () {
        runLivePreview(ensureScrollConfig().transition);
      }
    });
    var resetBtn = h('button', {
      class: 'sbtn ht-action',
      type: 'button',
      text: 'RESET TO DEFAULT',
      onclick: function () {
        var cur = ensureScrollConfig();
        cur.transition = 'noi-blocks';
        cur.transitionDuration = 900;
        cur.transitionColor = '#0066ff';
        cur.transitionCols = 20;
        applyScrollConfig();
        syncUI();
        chg();
        runLivePreview('noi-blocks');
      }
    });
    body.appendChild(h('div', { class: 'ht-actions' }, playBtn, resetBtn));
    body.appendChild(h('div', { class: 'ht-divider' }));
    syncUI();
  }

  /* Everything shared by every screen. */
  function tabLook(body) {
    var L = S.layout, C = S.colors;
    renderHeroTransitionSection(body);
    renderScrollFeelSection(body);
    section(body, 'Background');
    body.appendChild(fColor('Background colour', function () { return C.bg; }, function (v) { C.bg = v; }));
    body.appendChild(fSwitch('Use one background on every screen', L.matchBg !== false, function (v) {
      L.matchBg = v; chg(); renderInspector();
    }));
    body.appendChild(h('p', { class: 'note', text: 'Ticked: main, work and network share this background. Unticked: each screen can keep its own.' }));
    body.appendChild(fColor('Empty picture area', function () { return C.placeholder; }, function (v) { C.placeholder = v; }));
    section(body, 'Paper grain');
    body.appendChild(fSwitch('Paper grain', L.grainEnabled !== false, function (v) {
      L.grainEnabled = v; chg(); renderInspector();
    }));
    if (L.grainEnabled !== false) {
      body.appendChild(fRange('Grain intensity', 0, 100, 2, function () { return clampNum(L.grainStrength, 28, 0, 100); }, function (v) { L.grainStrength = v; }, '%'));
      body.appendChild(fSeg('Texture', GRAIN_SIZES.map(function (g) { return [g[0], g[1]]; }), String(L.grainSize || 'paper'), function (v) {
        L.grainSize = v; chg(); renderInspector();
      }));
    }
    body.appendChild(h('p', { class: 'note', text: 'Adds a tactile matte paper grain across the page background while keeping cards, photos, and text sharp.' }));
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
