/* ------------------------------------------------------------------
   TESTLABS - panel router (WORK <-> HOME <-> NETWORK, plus directional sub-pages).
   Nothing here draws content: editor.js builds all screens from site.json.
   Routes:
     (nothing)   choose / Home screen
     #work       work screen
     #network    network screen
     #edit       network screen with editor open
     #shop       Page 2 / The Shop screen
     #page-<id>  custom pages created from the visual editor
   ------------------------------------------------------------------ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TestlabsRouter = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ORDER = ['work', 'choose', 'network'];
  var DIRS = { up: 1, down: 1, left: 1, right: 1 };

  function normDir(d, fallback) {
    var s = String(d || '').toLowerCase();
    return DIRS[s] ? s : (fallback || 'up');
  }

  function isSubView(name) {
    return name === 'shop' || /^page-[a-z0-9_-]+$/i.test(String(name || ''));
  }

  function parseHash(hash) {
    var h = String(hash || '').trim().toLowerCase();
    if (h === '#work') return 'work';
    if (h === '#network' || h === '#edit') return 'network';
    if (h === '#shop') return 'shop';
    if (/^#page-[a-z0-9_-]+$/i.test(h)) return h.slice(1);
    return 'choose';
  }

  /* Camera-direction spatial vectors:
     - up:    target page sits ABOVE Home -> page enters from y:-100%, Home exits DOWN y:+100%
     - down:  target page sits BELOW Home -> page enters from y:+100%, Home exits UP   y:-100%
     - left:  target page sits LEFT  Home -> page enters from x:-100%, Home exits RIGHT x:+100% (matches Work)
     - right: target page sits RIGHT Home -> page enters from x:+100%, Home exits LEFT  x:-100% (matches Network) */
  function dirVectors(dir) {
    var d = normDir(dir, 'up');
    if (d === 'up') return { exit: { x: 0, y: 100 }, enterFrom: { x: 0, y: -100 } };
    if (d === 'down') return { exit: { x: 0, y: -100 }, enterFrom: { x: 0, y: 100 } };
    if (d === 'left') return { exit: { x: 100, y: 0 }, enterFrom: { x: -100, y: 0 } };
    return { exit: { x: -100, y: 0 }, enterFrom: { x: 100, y: 0 } };
  }

  function formatTranslate(vec) {
    return 'translate3d(' + vec.x + '%, ' + vec.y + '%, 0)';
  }

  function computeLayoutPositions(targetView, opts) {
    opts = opts || {};
    var prevView = opts.prevView || 'choose';
    var dir = normDir(opts.dir, 'up');
    var reverse = !!opts.reverse;
    var subIds = Array.isArray(opts.subIds) ? opts.subIds.slice() : ['shop'];
    if (subIds.indexOf('shop') < 0) subIds.unshift('shop');
    if (isSubView(targetView) && subIds.indexOf(targetView) < 0) subIds.push(targetView);
    if (isSubView(prevView) && subIds.indexOf(prevView) < 0) subIds.push(prevView);

    var out = {};

    if (isSubView(targetView)) {
      var v = dirVectors(dir);
      out.work = { x: -100, y: 0, zIndex: 1, hidden: true, active: false };
      out.network = { x: 100, y: 0, zIndex: 1, hidden: true, active: false };
      out.choose = { x: v.exit.x, y: v.exit.y, zIndex: 2, hidden: false, active: false };
      subIds.forEach(function (sid) {
        if (sid === targetView) {
          out[sid] = { x: 0, y: 0, zIndex: 3, hidden: false, active: true, stageFrom: v.enterFrom };
        } else {
          out[sid] = { x: v.enterFrom.x, y: v.enterFrom.y, zIndex: 1, hidden: true, active: false };
        }
      });
      return out;
    }

    var activeIdx = ORDER.indexOf(targetView);
    if (activeIdx < 0) activeIdx = 1;
    var revVec = dirVectors(dir);
    var prevWasSub = isSubView(prevView);

    ORDER.forEach(function (k, j) {
      var isTarget = k === targetView;
      var pos = {
        x: (j - activeIdx) * 100,
        y: 0,
        zIndex: isTarget ? 3 : 2,
        hidden: false,
        active: isTarget
      };
      if (isTarget && prevWasSub) {
        pos.stageFrom = revVec.exit;
      } else if (isTarget && opts.customDir) {
        pos.stageFrom = dirVectors(opts.customDir).enterFrom;
      }
      out[k] = pos;
    });

    var defaultVec = dirVectors(opts.shopDir || 'up');
    subIds.forEach(function (sid) {
      if (sid === prevView && (prevWasSub || reverse)) {
        out[sid] = {
          x: revVec.enterFrom.x,
          y: revVec.enterFrom.y,
          zIndex: 2,
          hidden: false,
          active: false
        };
      } else {
        out[sid] = {
          x: defaultVec.enterFrom.x,
          y: defaultVec.enterFrom.y,
          zIndex: 1,
          hidden: true,
          active: false
        };
      }
    });
    return out;
  }

  function shouldAllowHorizontalNav(currentView, state) {
    if (isSubView(currentView)) return false;
    state = state || {};
    if (state.isInputFocused) return false;
    if (state.hasSheetOpen) return false;
    if (state.hasProjectOpen) return false;
    if (state.hasShopModalOpen) return false;
    return true;
  }

  function nextHorizontalView(currentView, step) {
    if (isSubView(currentView)) return null;
    var i = ORDER.indexOf(currentView);
    if (i < 0) return null;
    var j = i + step;
    if (j < 0 || j >= ORDER.length) return null;
    return ORDER[j];
  }

  function shouldAutoUnlockOnBoot(hasPreloadClass) {
    return !hasPreloadClass;
  }

  var api = {
    _internal: {
      ORDER: ORDER,
      normDir: normDir,
      isSubView: isSubView,
      parseHash: parseHash,
      dirVectors: dirVectors,
      computeLayoutPositions: computeLayoutPositions,
      shouldAllowHorizontalNav: shouldAllowHorizontalNav,
      nextHorizontalView: nextHorizontalView,
      shouldAutoUnlockOnBoot: shouldAutoUnlockOnBoot
    }
  };

  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return api;
  }

  var stage = document.getElementById('stage');
  if (!stage) return api;

  var back = document.getElementById('to-choose');
  var subPages = ['shop'];
  var subDirs = { shop: 'up' };
  var defaultShopDir = 'up';
  var activeView = parseHash(location.hash);
  if (isSubView(activeView) && subPages.indexOf(activeView) < 0) {
    subPages.push(activeView);
  }
  var hideTimers = {};
  var settleTimer = null;

  function getViewEl(k) {
    return document.getElementById('view-' + k);
  }

  function slideDurMs() {
    try {
      var raw = getComputedStyle(document.documentElement).getPropertyValue('--slide-dur').trim();
      if (!raw) return 800;
      if (raw.slice(-2) === 'ms') return Math.max(100, parseFloat(raw) || 800);
      if (raw.slice(-1) === 's') return Math.max(100, (parseFloat(raw) || 0.8) * 1000);
    } catch (e) {}
    return 800;
  }

  function registerPages(ids) {
    subPages = ['shop'];
    (Array.isArray(ids) ? ids : []).forEach(function (id) {
      var sid = String(id || '').trim();
      if (isSubView(sid) && subPages.indexOf(sid) < 0) subPages.push(sid);
    });
    if (isSubView(activeView) && subPages.indexOf(activeView) < 0) subPages.push(activeView);
  }

  function setDefaultShopDir(dir) {
    defaultShopDir = normDir(dir, 'up');
    subDirs.shop = defaultShopDir;
    if (activeView !== 'shop') {
      var shopEl = getViewEl('shop');
      if (shopEl) {
        var vec = dirVectors(defaultShopDir);
        var locked = stage.classList.contains('no-anim') || (document.body && document.body.classList.contains('preload'));
        shopEl.style.transition = 'none';
        shopEl.style.transform = formatTranslate(vec.enterFrom);
        if (!locked) {
          void shopEl.offsetWidth;
          shopEl.style.transition = '';
        }
      }
    }
  }

  function settleActiveView(name) {
    stage.classList.remove('is-anim');
    if (activeView !== name) return;
    var el = getViewEl(name);
    if (el) {
      el.style.transform = 'none';
      el.classList.add('is-settled');
    }
  }

  function place(name, opts) {
    if (ORDER.indexOf(name) < 0 && !isSubView(name)) name = 'choose';
    if (isSubView(name) && subPages.indexOf(name) < 0) subPages.push(name);
    opts = opts || {};
    var prev = opts.prevView || activeView;
    if (name !== prev && window.__testlabsCloseOverlays) {
      window.__testlabsCloseOverlays({ immediate: true });
    }
    if (window.__testlabsPrepareView) window.__testlabsPrepareView(name);
    var activeSub = isSubView(name) ? name : (isSubView(prev) ? prev : 'shop');
    var dir = normDir(opts.dir, subDirs[activeSub] || defaultShopDir);
    if (isSubView(name)) subDirs[name] = dir;

    var mode = document.documentElement.getAttribute('data-slide') || 'slide';
    var positions = computeLayoutPositions(name, {
      prevView: prev,
      dir: dir,
      shopDir: defaultShopDir,
      reverse: isSubView(prev) && !isSubView(name),
      customDir: opts.customDir,
      subIds: subPages
    });

    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = null;
    }

    var instant = !!opts.instant || stage.classList.contains('no-anim') || document.documentElement.classList.contains('editing') || (document.body && document.body.classList.contains('preload'));
    if (!instant && mode === 'slide' && prev !== name) {
      stage.classList.add('is-anim');
    } else if (instant) {
      stage.classList.remove('is-anim');
    }

    Object.keys(positions).forEach(function (k) {
      if (hideTimers[k]) {
        clearTimeout(hideTimers[k]);
        hideTimers[k] = null;
      }
      var el = getViewEl(k);
      if (!el) return;
      var p = positions[k];
      if (mode === 'slide') {
        if (p.stageFrom && !instant) {
          el.classList.remove('is-settled');
          el.style.transition = 'none';
          el.style.transform = formatTranslate(p.stageFrom);
          el.style.visibility = 'visible';
          void el.offsetWidth;
          el.style.transition = '';
        } else if (!instant && (p.x !== 0 || p.y !== 0) && (!el.style.transform || el.style.transform === 'none')) {
          el.classList.remove('is-settled');
          el.style.transition = 'none';
          el.style.transform = 'translate3d(0%, 0%, 0)';
          void el.offsetWidth;
          el.style.transition = '';
        }
        var useNone = (instant && p.active && p.x === 0 && p.y === 0);
        el.style.transform = useNone ? 'none' : formatTranslate(p);
        el.classList.toggle('is-settled', useNone);
        el.style.opacity = '';
        if (p.hidden) {
          el.style.visibility = 'hidden';
        } else if (isSubView(k) && prev === k && !isSubView(name)) {
          el.style.visibility = 'visible';
          hideTimers[k] = setTimeout(function () {
            if (activeView !== k && el) el.style.visibility = 'hidden';
          }, 950);
        } else {
          el.style.visibility = 'visible';
        }
      } else {
        el.style.visibility = p.active ? 'visible' : 'hidden';
        el.style.transform = mode === 'zoom' ? (p.active ? 'none' : 'scale(.96)') : 'none';
        el.classList.toggle('is-settled', mode !== 'zoom' || !!p.active);
        el.style.opacity = p.active ? '1' : '0';
      }

      el.style.zIndex = String(p.zIndex);
      if (p.active) {
        el.removeAttribute('inert');
        el.setAttribute('aria-hidden', 'false');
      } else {
        el.setAttribute('inert', '');
        el.setAttribute('aria-hidden', 'true');
      }
    });

    activeView = name;
    if (back) back.hidden = (name === 'choose' || isSubView(name));
    document.documentElement.setAttribute('data-view', name);
    stage.scrollLeft = 0;
    stage.scrollTop = 0;

    if (!instant && mode === 'slide') {
      settleTimer = setTimeout(function () {
        settleTimer = null;
        settleActiveView(name);
      }, slideDurMs() + 80);
    }
  }

  function go(name, opts) {
    if (ORDER.indexOf(name) < 0 && !isSubView(name)) name = 'choose';
    if (isSubView(name) && subPages.indexOf(name) < 0) subPages.push(name);
    opts = opts || {};
    var prev = activeView;
    var editing = document.documentElement.classList.contains('editing');
    var targetHash = name === 'choose' ? '' : '#' + name;

    if (isSubView(name)) {
      subDirs[name] = normDir(opts.dir, subDirs[name] || defaultShopDir);
    }

    var dirForPlace = isSubView(name)
      ? subDirs[name]
      : (isSubView(prev) ? (subDirs[prev] || defaultShopDir) : defaultShopDir);

    if (editing) {
      place(name, {
        prevView: prev,
        dir: dirForPlace,
        customDir: opts.dir && !isSubView(name) && !isSubView(prev) ? opts.dir : ''
      });
      return;
    }

    if (name === prev) {
      place(name, { prevView: prev, dir: dirForPlace });
      return;
    }

    place(name, {
      prevView: prev,
      dir: dirForPlace,
      customDir: opts.dir && !isSubView(name) && !isSubView(prev) ? opts.dir : ''
    });

    try {
      var curHash = location.hash || '';
      if (curHash !== targetHash && !(name === 'choose' && !curHash)) {
        location.hash = targetHash;
      }
    } catch (e) {}
  }

  function lockInitialPositions(targetView) {
    stage.classList.add('no-anim');
    stage.classList.remove('is-anim');
    var target = targetView || activeView;
    place(target, { prevView: 'choose', instant: true });
    if (target !== 'shop') setDefaultShopDir(defaultShopDir);
    void stage.offsetWidth;
  }

  function unlockBoot() {
    Array.prototype.forEach.call(stage.querySelectorAll(':scope > .view'), function (v) {
      v.style.transition = '';
    });
    stage.classList.remove('no-anim');
  }

  window.__testlabsGo = go;
  window.__testlabsPlace = place;
  window.__testlabsCurrentView = function () { return activeView; };
  window.__testlabsSetShopDir = setDefaultShopDir;
  window.__testlabsRegisterPages = registerPages;
  window.__testlabsLockInitialPositions = lockInitialPositions;
  window.__testlabsUnlockBoot = unlockBoot;

  window.addEventListener('hashchange', function () {
    if (document.documentElement.classList.contains('editing')) return;
    var next = parseHash(location.hash);
    if (next !== activeView) {
      var dir = isSubView(next) ? (subDirs[next] || defaultShopDir) : (subDirs[activeView] || defaultShopDir);
      place(next, { prevView: activeView, dir: dir });
    }
  });

  if (back) {
    back.addEventListener('click', function () {
      go('choose', { reverse: true });
    });
  }
  stage.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-back-to-choose]') : null;
    if (btn) go('choose', { reverse: true });
  });

  function navUiState() {
    var tag = (document.activeElement && document.activeElement.tagName) || '';
    return {
      isInputFocused: /^(INPUT|TEXTAREA|SELECT)$/.test(tag),
      hasSheetOpen: !!document.querySelector('.sheet-back'),
      hasProjectOpen: !!document.querySelector('.pv.on'),
      hasShopModalOpen: !!document.querySelector('.shop-modal-back.open:not(.is-closing)')
    };
  }

  window.addEventListener('keydown', function (e) {
    var st = navUiState();
    if (e.key === 'Escape') {
      if (document.documentElement.classList.contains('editing')) return;
      if (st.hasSheetOpen || st.hasProjectOpen || st.hasShopModalOpen) return;
      if (activeView === 'choose') {
        if (typeof window.__testlabsHandleHomeEsc === 'function' && window.__testlabsHandleHomeEsc()) {
          e.preventDefault();
        }
        return;
      }
      e.preventDefault();
      go('choose', { reverse: true });
      return;
    }

    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (!shouldAllowHorizontalNav(activeView, st)) return;
    var target = nextHorizontalView(activeView, e.key === 'ArrowRight' ? 1 : -1);
    if (!target) return;
    e.preventDefault();
    go(target);
  });

  /* Swipe between panels; disabled completely while any sub-page (Shop/custom) is open. */
  var sx = 0, sy = 0, swiping = false;
  stage.addEventListener('touchstart', function (e) {
    if (isSubView(activeView) || e.touches.length !== 1) { swiping = false; return; }
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    swiping = true;
  }, { passive: true });
  stage.addEventListener('touchend', function (e) {
    if (!swiping) return;
    swiping = false;
    if (!shouldAllowHorizontalNav(activeView, navUiState())) return;
    var t = e.changedTouches[0];
    var dx = t.clientX - sx;
    var dy = t.clientY - sy;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    var target = nextHorizontalView(activeView, dx < 0 ? 1 : -1);
    if (target) go(target);
  }, { passive: true });

  lockInitialPositions(activeView);
  if (shouldAutoUnlockOnBoot(!!(document.body && document.body.classList.contains('preload')))) {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { unlockBoot(); });
    });
  }

  api.go = go;
  api.place = place;
  api.current = function () { return activeView; };
  api.setDefaultShopDir = setDefaultShopDir;
  api.registerPages = registerPages;
  api.lockInitialPositions = lockInitialPositions;
  api.unlockBoot = unlockBoot;
  return api;
});
