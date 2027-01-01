(function (global) {
  'use strict';

  var ALLOWED_TAGS = [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'br', 'hr',
    'strong', 'em', 'del',
    'ul', 'ol', 'li',
    'blockquote', 'pre', 'code',
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
    'a', 'img',
    'details', 'summary',
    'span', 'div'
  ];

  var ALLOWED_ATTR = [
    'href', 'src', 'alt', 'title', 'width', 'height',
    'align', 'target', 'rel', 'class', 'open',
    'colspan', 'rowspan', 'scope', 'data-mermaid-source'
  ];

  var CDN_MARKED = 'https://cdn.jsdelivr.net/npm/marked@15/marked.min.js';
  var CDN_DOMPURIFY = 'https://cdn.jsdelivr.net/npm/dompurify@3/dist/purify.min.js';
  var CDN_MERMAID = 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js';

  var mermaidPromise = null;
  var mermaidReady = false;
  var mermaidSeq = 0;

  function isSafeUrl(rawUrl) {
    var value = String(rawUrl || '').trim();
    if (!value) return false;
    var norm = value.replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
    if (norm.charAt(0) === '#') return true;
    if (norm.indexOf('./') === 0 || norm.indexOf('../') === 0 || (norm.charAt(0) === '/' && norm.charAt(1) !== '/')) {
      return true;
    }
    var m = norm.match(/^([a-z][a-z0-9+.-]*):/);
    if (!m) return true;
    return m[1] === 'http' || m[1] === 'https' || m[1] === 'mailto';
  }

  function escapeAttr(val) {
    return String(val || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeText(val) {
    return String(val || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function hasMarkdown(text) {
    return /(^|\n)\s{0,3}(#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```|---+|===+|\|.*\|)|<details|<img|<p\s|<strong|\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)/i.test(String(text || ''));
  }

  function loadScriptOnce(src) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[src="' + src + '"]');
      if (existing) {
        if (existing.dataset.loaded === '1') return resolve();
        existing.addEventListener('load', function () { resolve(); }, { once: true });
        existing.addEventListener('error', reject, { once: true });
        return;
      }
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.addEventListener('load', function () {
        s.dataset.loaded = '1';
        resolve();
      }, { once: true });
      s.addEventListener('error', reject, { once: true });
      document.head.appendChild(s);
    });
  }

  function ensureMermaid() {
    if (mermaidPromise) return mermaidPromise;
    mermaidPromise = (global.mermaid ? Promise.resolve() : loadScriptOnce(CDN_MERMAID)).then(function () {
      if (!global.mermaid) throw new Error('Mermaid unavailable');
      if (!mermaidReady) {
        global.mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'base',
          fontFamily: '"DM Mono", monospace',
          themeVariables: {
            darkMode: true,
            background: '#0e0e0e',
            primaryColor: '#161616',
            primaryTextColor: '#d9d9d9',
            primaryBorderColor: '#d9d9d9',
            secondaryColor: '#181818',
            secondaryTextColor: '#d9d9d9',
            secondaryBorderColor: '#df3649',
            tertiaryColor: '#0e0e0e',
            tertiaryTextColor: '#d9d9d9',
            tertiaryBorderColor: '#3a3a3a',
            lineColor: '#df3649',
            textColor: '#d9d9d9',
            edgeLabelBackground: '#0e0e0e',
            nodeBorder: '#d9d9d9',
            clusterBkg: '#161616',
            clusterBorder: '#3a3a3a',
            fontSize: '12px'
          },
          flowchart: { curve: 'linear', padding: 12, htmlLabels: false },
          htmlLabels: false
        });
        mermaidReady = true;
      }
      return global.mermaid;
    });
    return mermaidPromise;
  }

  function renderMermaidNodes(container, mermaidBlocks) {
    var nodes = container.querySelectorAll('.shop-md-mermaid');
    if (!nodes.length) return;
    ensureMermaid()
      .then(function (mermaid) {
        Array.prototype.forEach.call(nodes, function (node, idx) {
          if (node.dataset.mermaidRendered) return;
          var src = (mermaidBlocks && mermaidBlocks[idx]) || (node.textContent || '').trim();
          var id = 'tl-md-diag-' + (++mermaidSeq);
          mermaid.render(id, src).then(function (res) {
            var safeSvg = global.DOMPurify
              ? global.DOMPurify.sanitize(res.svg, {
                  USE_PROFILES: { svg: true, svgFilters: true, html: true },
                  ADD_TAGS: ['foreignObject'],
                  HTML_INTEGRATION_POINTS: { foreignobject: true },
                  ADD_ATTR: ['xmlns', 'dominant-baseline', 'text-anchor'],
                  FORBID_TAGS: ['script', 'iframe', 'object', 'embed'],
                  FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover']
                })
              : res.svg;
            if (safeSvg) {
              node.innerHTML = safeSvg;
              node.dataset.mermaidRendered = '1';
              node.classList.add('is-rendered');
            }
          }).catch(function () {
            node.dataset.mermaidRendered = 'fallback';
          });
        });
      })
      .catch(function () {
        // Offline or CDN failed: raw <pre><code> remains cleanly visible
      });
  }

  function renderInto(el, rawText) {
    if (!el) return;
    var text = String(rawText || '');
    el.className = (el.className || '').replace(/\bshop-md\b/g, '').trim() + ' shop-md';

    if (!text.trim()) {
      el.textContent = '';
      return;
    }

    // 100% backward compatible plain text fallback when marked or DOMPurify is absent
    if (!hasMarkdown(text) || !global.marked || !global.DOMPurify) {
      el.textContent = '';
      var parts = text.split(/\r?\n\r?\n/);
      parts.forEach(function (block) {
        var p = document.createElement('p');
        var lines = block.split(/\r?\n/);
        lines.forEach(function (line, idx) {
          if (idx > 0) p.appendChild(document.createElement('br'));
          p.appendChild(document.createTextNode(line));
        });
        el.appendChild(p);
      });
      return;
    }

    var mermaidBlocks = [];
    var preprocessed = text.replace(/```mermaid[ \t]*\r?\n([\s\S]*?)```/gi, function (_m, code) {
      var trimmed = String(code || '').trim();
      mermaidBlocks.push(trimmed);
      return '\n\n<div class="shop-md-mermaid">' +
        '<pre class="shop-md-mermaid-fallback"><code>' + escapeText(trimmed) + '</code></pre></div>\n\n';
    });

    var html = global.marked.parse(preprocessed, { gfm: true, breaks: true });
    var clean = global.DOMPurify.sanitize(html, {
      ALLOWED_TAGS: ALLOWED_TAGS,
      ALLOWED_ATTR: ALLOWED_ATTR,
      ALLOW_DATA_ATTR: false,
      FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'style', 'svg', 'math'],
      FORBID_ATTR: ['style', 'srcdoc']
    });

    el.innerHTML = clean;

    Array.prototype.forEach.call(el.querySelectorAll('a'), function (a) {
      var href = a.getAttribute('href') || '';
      if (!isSafeUrl(href)) a.setAttribute('href', '#');
      if (/^https?:\/\//i.test(a.getAttribute('href') || '')) {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }
    });

    Array.prototype.forEach.call(el.querySelectorAll('img'), function (img) {
      var src = img.getAttribute('src') || '';
      if (!isSafeUrl(src)) {
        img.parentNode && img.parentNode.removeChild(img);
        return;
      }
      if (/assets\/badge-/i.test(src)) img.classList.add('shop-md-badge');
      if (/assets\/art-sec-/i.test(src)) img.classList.add('shop-md-sec-art');
      if (/assets\/art-readme-hero/i.test(src)) img.classList.add('shop-md-hero-art');
    });

    Array.prototype.forEach.call(el.querySelectorAll('p'), function (p) {
      if (p.querySelectorAll('img.shop-md-badge').length >= 2) {
        p.classList.add('shop-md-badge-row');
      }
    });

    if (mermaidBlocks.length > 0) {
      renderMermaidNodes(el, mermaidBlocks);
    }
  }

  function enhanceEditorTextarea(textarea, opts) {
    if (!textarea || textarea.dataset.shopMdEnhanced === '1') return;
    textarea.dataset.shopMdEnhanced = '1';
    var onChange = (opts && opts.onChange) || function () {};

    var wrap = document.createElement('div');
    wrap.className = 'shop-md-editor';

    var bar = document.createElement('div');
    bar.className = 'shop-md-editor-bar';

    var modeEdit = document.createElement('button');
    modeEdit.type = 'button';
    modeEdit.className = 'shop-md-editor-btn is-active';
    modeEdit.textContent = 'Edit';

    var modePrev = document.createElement('button');
    modePrev.type = 'button';
    modePrev.className = 'shop-md-editor-btn';
    modePrev.textContent = 'Preview';

    var importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'shop-md-editor-btn';
    importBtn.textContent = 'Import .md';

    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.md,.markdown,.txt';
    fileInput.hidden = true;

    bar.appendChild(modeEdit);
    bar.appendChild(modePrev);
    bar.appendChild(importBtn);
    bar.appendChild(fileInput);

    var preview = document.createElement('div');
    preview.className = 'shop-md shop-md-editor-preview';
    preview.hidden = true;

    textarea.parentNode.insertBefore(wrap, textarea);
    wrap.appendChild(bar);
    wrap.appendChild(textarea);
    wrap.appendChild(preview);

    function setMode(isPreview) {
      modeEdit.classList.toggle('is-active', !isPreview);
      modePrev.classList.toggle('is-active', isPreview);
      textarea.hidden = isPreview;
      preview.hidden = !isPreview;
      if (isPreview) renderInto(preview, textarea.value);
    }

    function readFile(file) {
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        textarea.value = String(reader.result || '');
        onChange(textarea.value);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        if (!preview.hidden) renderInto(preview, textarea.value);
      };
      reader.readAsText(file);
    }

    modeEdit.addEventListener('click', function () { setMode(false); });
    modePrev.addEventListener('click', function () { setMode(true); });
    importBtn.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      if (fileInput.files && fileInput.files[0]) readFile(fileInput.files[0]);
      fileInput.value = '';
    });

    wrap.addEventListener('dragover', function (e) {
      e.preventDefault();
      wrap.classList.add('is-dragover');
    });
    wrap.addEventListener('dragleave', function () {
      wrap.classList.remove('is-dragover');
    });
    wrap.addEventListener('drop', function (e) {
      e.preventDefault();
      wrap.classList.remove('is-dragover');
      var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file && /\.(md|markdown|txt)$/i.test(file.name)) readFile(file);
    });
  }

  global.TestlabsShopMD = {
    CDN_MARKED: CDN_MARKED,
    CDN_DOMPURIFY: CDN_DOMPURIFY,
    CDN_MERMAID: CDN_MERMAID,
    isSafeUrl: isSafeUrl,
    hasMarkdown: hasMarkdown,
    renderInto: renderInto,
    enhanceEditorTextarea: enhanceEditorTextarea
  };
})(window);
