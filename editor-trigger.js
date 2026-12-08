/* ------------------------------------------------------------------
   TESTLABS — editor trigger rules & gesture/shortcut helpers.
   Pure logic exposed as window.TestlabsEditorTrigger (and CommonJS for tests).
   ------------------------------------------------------------------ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TestlabsEditorTrigger = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'testlabs_editor_access';

  var DEFAULT_ACCESS = {
    desktop: {
      key: 'Shift+E',
      toggle: true,
      mouse: 'off',
      footerTapBackup: false
    },
    phone: {
      preset: 'longpress-corner',
      corner: 'bottom-right',
      holdMs: 750
    }
  };

  var DESKTOP_KEY_PRESETS = [
    ['Shift+E', 'Shift + E'],
    ['Alt+E', 'Alt + E'],
    ['Ctrl+Shift+E', 'Ctrl + Shift + E'],
    ['E', 'E (single key)'],
    ['`', '` (Backtick)'],
    ['F2', 'F2'],
    ['', 'Off']
  ];

  var DESKTOP_MOUSE_PRESETS = [
    ['off', 'Off (keyboard only)'],
    ['middle', 'Middle click anywhere'],
    ['aux3', 'Mouse side button 4 (Back)'],
    ['aux4', 'Mouse side button 5 (Forward)'],
    ['triple', 'Triple-click empty space'],
    ['ctrl-click', 'Ctrl + Left click'],
    ['alt-click', 'Alt + Left click'],
    ['shift-click', 'Shift + Left click'],
    ['footer5', 'Tap footer / brand 5 times (classic)']
  ];

  var PHONE_PRESETS = [
    ['longpress-corner', 'Long-press corner', 'Press and hold a hidden corner hotspot'],
    ['three-finger', 'Three-finger tap', 'Tap anywhere with 3 fingers at once'],
    ['triple-brand', 'Triple-tap top brand', 'Tap the top Testlabs header 3 times'],
    ['corner-btn', 'Corner edit button', 'Shows a small square edit button in the corner'],
    ['footer5', 'Tap footer 5 times', 'Classic 5-tap on the footer or top brand'],
    ['off', 'Off on phone', 'Desktop only — use /#edit to open on phone']
  ];

  var PHONE_CORNERS = [
    ['bottom-right', 'Bottom right'],
    ['bottom-left', 'Bottom left'],
    ['top-right', 'Top right']
  ];

  var DISALLOWED_KEYS = {
    Escape: 1, Esc: 1, Enter: 1,
    ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1,
    Backspace: 1, Delete: 1, Tab: 1, ContextMenu: 1,
    Shift: 1, Control: 1, Alt: 1, Meta: 1, OS: 1,
    CapsLock: 1, NumLock: 1, ScrollLock: 1
  };

  var CODE_MAP = {
    Backquote: '`',
    Backslash: '\\',
    Slash: '/',
    BracketLeft: '[',
    BracketRight: ']',
    Minus: '-',
    Equal: '=',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Space: 'Space'
  };

  function codeToKeyName(code, key) {
    var c = String(code || '').trim();
    var k = String(key || '').trim();
    if (c && /^Key[A-Z]$/.test(c)) return c.slice(3);
    if (c && /^Digit[0-9]$/.test(c)) return c.slice(5);
    if (c && CODE_MAP[c]) return CODE_MAP[c];
    if (c && /^F([1-9]|1[0-2])$/.test(c)) return c;
    if (k && /^f([1-9]|1[0-2])$/i.test(k)) return k.toUpperCase();
    if (k === ' ') return 'Space';
    if (!k || DISALLOWED_KEYS[k]) return '';
    if (k.length === 1) return k.toUpperCase();
    var named = k.charAt(0).toUpperCase() + k.slice(1);
    if (DISALLOWED_KEYS[named]) return '';
    return named;
  }

  function normalizeShortcut(str) {
    var raw = String(str == null ? '' : str).trim();
    if (!raw) return '';
    var tokens = raw.split('+').map(function (p) { return p.trim(); }).filter(Boolean);
    if (!tokens.length) return '';
    var mods = { Ctrl: false, Alt: false, Shift: false, Meta: false };
    var base = '';
    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      var low = tok.toLowerCase();
      if (low === 'ctrl' || low === 'control') { mods.Ctrl = true; continue; }
      if (low === 'alt' || low === 'option') { mods.Alt = true; continue; }
      if (low === 'shift') { mods.Shift = true; continue; }
      if (low === 'meta' || low === 'cmd' || low === 'command' || low === 'super' || low === 'win') { mods.Meta = true; continue; }
      if (low === 'backquote' || low === 'tilde') { base = '`'; continue; }
      if (low === 'space' || low === 'spacebar') { base = 'Space'; continue; }
      if (low === 'backslash') { base = '\\'; continue; }
      if (low === 'slash') { base = '/'; continue; }
      base = codeToKeyName('', tok);
    }
    if (!base) return '';
    var out = [];
    if (mods.Ctrl) out.push('Ctrl');
    if (mods.Alt) out.push('Alt');
    if (mods.Shift) out.push('Shift');
    if (mods.Meta) out.push('Meta');
    out.push(base);
    return out.join('+');
  }

  function eventToShortcut(e) {
    if (!e) return '';
    var base = codeToKeyName(e.code, e.key);
    if (!base) return '';
    var out = [];
    if (e.ctrlKey) out.push('Ctrl');
    if (e.altKey) out.push('Alt');
    if (e.shiftKey) out.push('Shift');
    if (e.metaKey) out.push('Meta');
    out.push(base);
    return out.join('+');
  }

  function formatShortcutLabel(shortcut) {
    var norm = normalizeShortcut(shortcut);
    if (!norm) return 'Off';
    return norm.split('+').map(function (part) {
      if (part === '`') return '` (Backtick)';
      return part;
    }).join(' + ');
  }

  function parseShortcutParts(shortcut) {
    var norm = normalizeShortcut(shortcut);
    if (!norm) return null;
    var parts = norm.split('+');
    var base = parts[parts.length - 1];
    return {
      norm: norm,
      ctrl: parts.indexOf('Ctrl') >= 0,
      alt: parts.indexOf('Alt') >= 0,
      shift: parts.indexOf('Shift') >= 0,
      meta: parts.indexOf('Meta') >= 0,
      base: base
    };
  }

  function shouldIgnoreShortcutInInput(shortcut, isInputFocused) {
    if (!isInputFocused) return false;
    var p = parseShortcutParts(shortcut);
    if (!p) return true;
    var isFnKey = /^F([1-9]|1[0-2])$/.test(p.base);
    if (!p.ctrl && !p.alt && !p.meta && !isFnKey) return true;
    if ((p.ctrl || p.meta) && !p.alt && !p.shift && /^[ACVXZYS]$/.test(p.base)) return true;
    return false;
  }

  function normalizeEditorAccess(raw) {
    var src = (raw && typeof raw === 'object') ? raw : {};
    var dSrc = (src.desktop && typeof src.desktop === 'object') ? src.desktop : {};
    var pSrc = (src.phone && typeof src.phone === 'object') ? src.phone : {};

    var validMouse = {};
    DESKTOP_MOUSE_PRESETS.forEach(function (item) { validMouse[item[0]] = 1; });

    var validPhone = {};
    PHONE_PRESETS.forEach(function (item) { validPhone[item[0]] = 1; });

    var validCorners = {};
    PHONE_CORNERS.forEach(function (item) { validCorners[item[0]] = 1; });

    var rawKey = dSrc.key === undefined ? DEFAULT_ACCESS.desktop.key : dSrc.key;
    var key = rawKey === '' ? '' : normalizeShortcut(rawKey);
    if (dSrc.key !== '' && dSrc.key !== undefined && !key) key = DEFAULT_ACCESS.desktop.key;

    var holdMs = Number(pSrc.holdMs);
    if (!isFinite(holdMs) || holdMs <= 0) holdMs = DEFAULT_ACCESS.phone.holdMs;
    holdMs = Math.max(350, Math.min(2000, Math.round(holdMs / 50) * 50));

    return {
      desktop: {
        key: key,
        toggle: dSrc.toggle === undefined ? DEFAULT_ACCESS.desktop.toggle : !!dSrc.toggle,
        mouse: validMouse[pOr(dSrc.mouse, 'off')] ? dSrc.mouse : DEFAULT_ACCESS.desktop.mouse,
        footerTapBackup: dSrc.footerTapBackup === undefined ? DEFAULT_ACCESS.desktop.footerTapBackup : !!dSrc.footerTapBackup
      },
      phone: {
        preset: validPhone[pSrc.preset] ? pSrc.preset : DEFAULT_ACCESS.phone.preset,
        corner: validCorners[pSrc.corner] ? pSrc.corner : DEFAULT_ACCESS.phone.corner,
        holdMs: holdMs
      }
    };
  }

  function pOr(v, fb) { return typeof v === 'string' ? v : fb; }

  function matchesDesktopKey(e, cfg, state) {
    state = state || {};
    if (state.isPhone || state.isRecording) return false;
    var acc = normalizeEditorAccess(cfg);
    if (!acc.desktop.key) return false;
    if (state.editing && !acc.desktop.toggle) return false;
    if (shouldIgnoreShortcutInInput(acc.desktop.key, !!state.isInputFocused)) return false;
    return eventToShortcut(e) === acc.desktop.key;
  }

  function mouseEventToTrigger(e) {
    if (!e) return '';
    if (e.button === 1) return 'middle';
    if (e.button === 3) return 'aux3';
    if (e.button === 4) return 'aux4';
    if (e.button === 0 && e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) return 'ctrl-click';
    if (e.button === 0 && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) return 'alt-click';
    if (e.button === 0 && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) return 'shift-click';
    return '';
  }

  function matchesDesktopMouse(e, cfg, state) {
    state = state || {};
    if (state.isPhone || state.isRecording || state.editing) return false;
    var acc = normalizeEditorAccess(cfg);
    var m = acc.desktop.mouse;
    if (!m || m === 'off' || m === 'triple' || m === 'footer5') return false;
    return mouseEventToTrigger(e) === m;
  }

  function formatMouseLabel(mouse) {
    for (var i = 0; i < DESKTOP_MOUSE_PRESETS.length; i++) {
      if (DESKTOP_MOUSE_PRESETS[i][0] === mouse) return DESKTOP_MOUSE_PRESETS[i][1];
    }
    return 'Off';
  }

  function formatPhonePresetLabel(preset) {
    for (var i = 0; i < PHONE_PRESETS.length; i++) {
      if (PHONE_PRESETS[i][0] === preset) return PHONE_PRESETS[i][1];
    }
    return 'Long-press corner';
  }

  function isFooterTapAllowed(cfg, isPhone) {
    var acc = normalizeEditorAccess(cfg);
    if (isPhone) return acc.phone.preset === 'footer5';
    return acc.desktop.mouse === 'footer5' || !!acc.desktop.footerTapBackup;
  }

  function isPhoneContext(win) {
    if (!win) return false;
    try {
      if (win.matchMedia && win.matchMedia('(hover: none) and (pointer: coarse)').matches) return true;
    } catch (e) {}
    return Number(win.innerWidth || 1024) <= 760;
  }

  function formatAccessSummary(cfg) {
    var acc = normalizeEditorAccess(cfg);
    var keyLbl = formatShortcutLabel(acc.desktop.key);
    var deskParts = [];
    if (acc.desktop.key) deskParts.push(keyLbl);
    if (acc.desktop.mouse && acc.desktop.mouse !== 'off') deskParts.push(formatMouseLabel(acc.desktop.mouse));
    if (!deskParts.length && acc.desktop.footerTapBackup) deskParts.push('5-tap footer');
    var phoneLbl = formatPhonePresetLabel(acc.phone.preset);
    if (acc.phone.preset === 'longpress-corner') {
      phoneLbl += ' (' + (acc.phone.holdMs / 1000).toFixed(2).replace(/\.?0+$/, '') + 's)';
    }
    return {
      desktop: deskParts.length ? deskParts.join(' or ') : 'Disabled (/ #edit)',
      phone: phoneLbl
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    DEFAULT_ACCESS: DEFAULT_ACCESS,
    DESKTOP_KEY_PRESETS: DESKTOP_KEY_PRESETS,
    DESKTOP_MOUSE_PRESETS: DESKTOP_MOUSE_PRESETS,
    PHONE_PRESETS: PHONE_PRESETS,
    PHONE_CORNERS: PHONE_CORNERS,
    codeToKeyName: codeToKeyName,
    normalizeShortcut: normalizeShortcut,
    eventToShortcut: eventToShortcut,
    formatShortcutLabel: formatShortcutLabel,
    shouldIgnoreShortcutInInput: shouldIgnoreShortcutInInput,
    normalizeEditorAccess: normalizeEditorAccess,
    matchesDesktopKey: matchesDesktopKey,
    mouseEventToTrigger: mouseEventToTrigger,
    matchesDesktopMouse: matchesDesktopMouse,
    formatMouseLabel: formatMouseLabel,
    formatPhonePresetLabel: formatPhonePresetLabel,
    isFooterTapAllowed: isFooterTapAllowed,
    isPhoneContext: isPhoneContext,
    formatAccessSummary: formatAccessSummary
  };
});
