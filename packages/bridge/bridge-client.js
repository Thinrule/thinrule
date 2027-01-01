/* Thinrule Universal Browser Bridge (MIT License) - Zero Dependencies */
(function initThinruleBridge() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__THINRULE_BRIDGE__) return;

  var VERSION = '0.1.0';
  var scriptEl =
    document.currentScript ||
    document.querySelector(
      'script[data-thinrule-mode], script[data-board-origin], script[src*="__thinrule/bridge.js"]'
    );

  function normalizeOrigin(raw) {
    if (!raw || raw === '*') return null;
    if (raw === 'self') {
      try {
        var selfOrigin = location && location.origin ? location.origin : '';
        if (!selfOrigin || selfOrigin === 'null') return null;
        var parsedSelf = new URL(selfOrigin);
        return parsedSelf.origin && parsedSelf.origin !== 'null' ? parsedSelf.origin : null;
      } catch (_) {
        return null;
      }
    }
    try {
      var parsed = new URL(raw);
      return parsed.origin && parsed.origin !== 'null' ? parsed.origin : null;
    } catch (_) {
      return null;
    }
  }

  var boardOrigin = normalizeOrigin(scriptEl && scriptEl.getAttribute('data-board-origin'));
  var mode =
    scriptEl && scriptEl.getAttribute('data-thinrule-mode') === 'proxy' ? 'proxy' : 'script';

  if (!boardOrigin) {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(
        '[thinrule-bridge] Missing or invalid data-board-origin; refusing postMessage communication.'
      );
    }
  }

  function isTrustedEvent(event) {
    if (!boardOrigin) return false;
    if (!event || !event.data || typeof event.data !== 'object') return false;
    if (window.parent && window.parent !== window && event.source && event.source !== window.parent) {
      return false;
    }
    try {
      if (typeof globalThis !== 'undefined' && 'Origin' in globalThis) {
        var senderOrigin;
        try {
          senderOrigin = globalThis.Origin.from(event);
        } catch (_) {
          senderOrigin = globalThis.Origin.from(event.origin);
        }
        return senderOrigin.isSameOrigin(globalThis.Origin.from(boardOrigin));
      }
      var parsed = new URL(event.origin);
      return parsed.origin !== 'null' && parsed.origin === boardOrigin;
    } catch (_) {
      return false;
    }
  }

  function postToParent(payload) {
    if (!boardOrigin) return;
    if (!window.parent || window.parent === window) return;
    try {
      window.parent.postMessage(payload, boardOrigin);
    } catch (_) {
      /* Ignore detached parent frame errors */
    }
  }

  function getRoute() {
    return (location.pathname || '/') + (location.search || '') + (location.hash || '');
  }

  function roundPct(val) {
    var clamped = Math.max(0, Math.min(100, val));
    return Math.round(clamped * 100) / 100;
  }

  function cssEscape(value) {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
      return CSS.escape(value);
    }
    return String(value).replace(/([^\w-])/g, '\\$1');
  }

  function attrEscape(value) {
    return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function buildSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    var testId = el.getAttribute && el.getAttribute('data-testid');
    if (testId) return '[data-testid="' + attrEscape(testId) + '"]';
    if (el.id) return '#' + cssEscape(el.id);
    var aria = el.getAttribute && el.getAttribute('aria-label');
    var tag = (el.tagName || 'div').toLowerCase();
    if (aria) return tag + '[aria-label="' + attrEscape(aria.slice(0, 80)) + '"]';

    var parts = [];
    var node = el;
    for (var depth = 0; node && node.nodeType === 1 && depth < 4; depth += 1) {
      var nodeTag = (node.tagName || 'div').toLowerCase();
      if (nodeTag === 'html' || nodeTag === 'body') break;
      var seg = nodeTag;
      if (node.id) {
        parts.unshift('#' + cssEscape(node.id));
        break;
      }
      if (node.classList && node.classList.length > 0) {
        var classes = [];
        for (var i = 0; i < node.classList.length && classes.length < 2; i += 1) {
          var cls = node.classList[i];
          if (cls && /^[a-zA-Z_-][\w-]{0,40}$/.test(cls)) classes.push('.' + cssEscape(cls));
        }
        seg += classes.join('');
      }
      if (node.parentElement) {
        var siblings = node.parentElement.children || [];
        var sameTagCount = 0;
        var index = 0;
        for (var s = 0; s < siblings.length; s += 1) {
          if (siblings[s].tagName === node.tagName) {
            sameTagCount += 1;
            if (siblings[s] === node) index = sameTagCount;
          }
        }
        if (sameTagCount > 1 && index > 0) seg += ':nth-of-type(' + index + ')';
      }
      parts.unshift(seg);
      node = node.parentElement;
    }
    return parts.join(' > ') || tag;
  }

  function getTextSnippet(el) {
    if (!el) return '';
    var raw =
      el.innerText ||
      el.textContent ||
      (el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('alt'))) ||
      '';
    return String(raw).replace(/\s+/g, ' ').trim().slice(0, 120);
  }

  /* Route tracking across MPA and SPA routers */
  var lastRoute = getRoute();
  function notifyRoute(force) {
    var nextRoute = getRoute();
    if (!force && nextRoute === lastRoute) return;
    lastRoute = nextRoute;
    postToParent({
      type: 'thinrule:route',
      url: location.href,
      route: nextRoute,
      title: document.title || ''
    });
  }

  var rawReplaceState =
    window.history && typeof window.history.replaceState === 'function'
      ? window.history.replaceState
      : null;
  var isEmbeddedInBoardIframe = Boolean(boardOrigin && window.parent && window.parent !== window);

  function patchHistory(methodName) {
    if (!window.history || typeof window.history[methodName] !== 'function') return;
    var original = window.history[methodName];
    if (original.__thinrulePatched) return;
    var wrapped = function patchedHistory() {
      var targetFn =
        methodName === 'pushState' && isEmbeddedInBoardIframe && rawReplaceState
          ? rawReplaceState
          : original;
      var res = targetFn.apply(this, arguments);
      notifyRoute(false);
      return res;
    };
    wrapped.__thinrulePatched = true;
    window.history[methodName] = wrapped;
  }
  patchHistory('pushState');
  patchHistory('replaceState');
  window.addEventListener('popstate', function () { notifyRoute(false); });
  window.addEventListener('hashchange', function () { notifyRoute(false); });

  /* Lightweight Shadow-DOM pin overlay (Trusted Types safe: zero innerHTML) */
  var pinMode = false;
  var overlayHost = null;
  var boxEl = null;
  var labelEl = null;

  var OVERLAY_CSS =
    ':host{all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;}' +
    '.tr-box{position:fixed;left:0;top:0;display:none;box-sizing:border-box;pointer-events:none;' +
    'border:1px solid #ef5347;background:rgba(239,83,71,0.06);border-radius:2px;' +
    'transition:transform 40ms ease,width 40ms ease,height 40ms ease;}' +
    '.tr-label{position:fixed;left:0;top:0;display:none;pointer-events:none;padding:2px 7px;' +
    'font:600 10.5px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;color:#fff;' +
    'background:#141416;border:1px solid rgba(255,255,255,0.22);border-radius:5px;white-space:nowrap;max-width:320px;' +
    'overflow:hidden;text-overflow:ellipsis;box-shadow:0 4px 12px rgba(0,0,0,0.34);}';

  function mountOverlay() {
    if (overlayHost) return;
    overlayHost = document.createElement('div');
    overlayHost.setAttribute('data-thinrule-overlay', 'true');
    if (overlayHost.style) overlayHost.style.pointerEvents = 'none';
    var root = overlayHost.attachShadow ? overlayHost.attachShadow({ mode: 'open' }) : overlayHost;
    if (typeof CSSStyleSheet !== 'undefined' && root.adoptedStyleSheets) {
      try {
        var sheet = new CSSStyleSheet();
        sheet.replaceSync(OVERLAY_CSS);
        root.adoptedStyleSheets = [sheet];
      } catch (_) {
        var fallbackStyle = document.createElement('style');
        fallbackStyle.textContent = OVERLAY_CSS;
        root.appendChild(fallbackStyle);
      }
    } else {
      var styleEl = document.createElement('style');
      styleEl.textContent = OVERLAY_CSS;
      root.appendChild(styleEl);
    }
    boxEl = document.createElement('div');
    boxEl.className = 'tr-box';
    labelEl = document.createElement('div');
    labelEl.className = 'tr-label';
    root.appendChild(boxEl);
    root.appendChild(labelEl);
    (document.documentElement || document.body).appendChild(overlayHost);
  }

  function unmountOverlay() {
    if (overlayHost && overlayHost.parentNode) overlayHost.parentNode.removeChild(overlayHost);
    overlayHost = null;
    boxEl = null;
    labelEl = null;
  }

  function resolveTarget(event) {
    var el =
      typeof document.elementFromPoint === 'function' && typeof event.clientX === 'number'
        ? document.elementFromPoint(event.clientX, event.clientY)
        : event.target;
    if (!el || el === overlayHost) el = event.target;
    if (!el || el === overlayHost || el.nodeType !== 1) return null;
    return el;
  }

  function updateHighlight(el) {
    if (!boxEl || !labelEl) return;
    if (!el || typeof el.getBoundingClientRect !== 'function') {
      boxEl.style.display = 'none';
      labelEl.style.display = 'none';
      return;
    }
    var r = el.getBoundingClientRect();
    var lx = Math.max(4, Math.min(r.left, (window.innerWidth || 1000) - 180));
    var ly = Math.max(4, r.top > 26 ? r.top - 22 : r.bottom + 4);
    boxEl.style.display = 'block';
    boxEl.style.transform = 'translate3d(' + r.left + 'px,' + r.top + 'px,0)';
    boxEl.style.width = Math.max(0, r.width) + 'px';
    boxEl.style.height = Math.max(0, r.height) + 'px';
    labelEl.style.display = 'block';
    labelEl.textContent = buildSelector(el);
    labelEl.style.transform = 'translate3d(' + lx + 'px,' + ly + 'px,0)';
  }

  function onPointerMove(event) {
    if (!pinMode && !inspectMode) return;
    updateHighlight(resolveTarget(event));
  }

  var lastClickedEl = null;
  var inspectMode = false;

  function onPinClick(event) {
    if (!pinMode && !inspectMode) return;
    var el = resolveTarget(event);
    if (!el) return;
    if (event.preventDefault) event.preventDefault();
    if (event.stopPropagation) event.stopPropagation();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    lastClickedEl = el;

    if (inspectMode && !pinMode) {
      postToParent(inspectElementStyles({ selector: buildSelector(el), element: el }));
      return;
    }

    var r = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
    var vw = Math.max(window.innerWidth || 1, 1);
    var vh = Math.max(window.innerHeight || 1, 1);
    var scrollX = window.scrollX || 0;
    var scrollY = window.scrollY || 0;
    var docEl = document.documentElement;
    var docW = Math.max((docEl && docEl.scrollWidth) || vw, vw);
    var docH = Math.max((docEl && docEl.scrollHeight) || vh, vh);

    postToParent({
      type: 'thinrule:pin-selected',
      pinX: roundPct((r.left / vw) * 100),
      pinY: roundPct((r.top / vh) * 100),
      pinW: roundPct((r.width / vw) * 100),
      pinH: roundPct((r.height / vh) * 100),
      docPinX: roundPct(((r.left + scrollX) / docW) * 100),
      docPinY: roundPct(((r.top + scrollY) / docH) * 100),
      docPinW: roundPct((r.width / docW) * 100),
      docPinH: roundPct((r.height / docH) * 100),
      selector: buildSelector(el),
      tagName: (el.tagName || '').toLowerCase(),
      elementId: el.id || '',
      testId: (el.getAttribute && el.getAttribute('data-testid')) || '',
      ariaLabel: (el.getAttribute && el.getAttribute('aria-label')) || '',
      text: getTextSnippet(el),
      route: getRoute(),
      url: location.href,
      rect: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
      viewport: { width: vw, height: vh }
    });
  }

  function onKeyDown(event) {
    if ((pinMode || inspectMode) && event.key === 'Escape') {
      if (pinMode) {
        setPinMode(false);
        postToParent({ type: 'thinrule:pin-mode-changed', enabled: false });
      }
      if (inspectMode) {
        setInspectMode(false);
        postToParent({ type: 'thinrule:inspect-mode-changed', enabled: false });
      }
    }
  }

  function syncOverlayListeners() {
    if (pinMode || inspectMode) {
      mountOverlay();
      window.addEventListener('pointermove', onPointerMove, true);
      window.addEventListener('click', onPinClick, true);
      window.addEventListener('keydown', onKeyDown, true);
    } else {
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('click', onPinClick, true);
      window.removeEventListener('keydown', onKeyDown, true);
      unmountOverlay();
    }
  }

  function setPinMode(enabled) {
    var next = Boolean(enabled);
    if (next === pinMode) return;
    pinMode = next;
    syncOverlayListeners();
  }

  function setInspectMode(enabled) {
    var next = Boolean(enabled);
    if (next === inspectMode) return;
    inspectMode = next;
    syncOverlayListeners();
  }

  function handleNavigate(msg) {
    if (!msg || typeof msg.route !== 'string' || !msg.route.trim()) return;
    var target;
    try {
      target = new URL(msg.route, location.href);
    } catch (_) {
      return;
    }
    if (target.protocol !== 'http:' && target.protocol !== 'https:') return;
    if (target.origin !== location.origin) return;
    var nextPath = target.pathname + target.search + target.hash;
    if (msg.spa && window.history && typeof window.history.pushState === 'function') {
      if (nextPath !== getRoute()) {
        window.history.pushState(null, '', nextPath);
        try {
          window.dispatchEvent(new PopStateEvent('popstate'));
        } catch (_) {
          window.dispatchEvent(new Event('popstate'));
        }
      }
      return;
    }
    if (target.href === location.href) return;
    if (target.pathname === location.pathname && target.search === location.search && target.hash !== location.hash) {
      location.hash = target.hash;
      return;
    }
    location.assign(target.href);
  }

  function handleSetTheme(msg) {
    var theme = msg && msg.theme === 'dark' ? 'dark' : msg && msg.theme === 'light' ? 'light' : null;
    if (!theme || !document.documentElement) return;
    document.documentElement.setAttribute('data-theme', theme);
    if (document.documentElement.style) document.documentElement.style.colorScheme = theme;
    if (document.documentElement.classList) {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
    postToParent({ type: 'thinrule:theme-applied', theme: theme });
  }

  /* =========================================================================
   * LAYER A: READ-ONLY STYLE AUDIT, ELEMENT INSPECTION & X-RAY OVERLAY (MIT)
   * Zero DOM mutation of application styles; safe for read-only inspection.
   * ========================================================================= */
  var NOISE_VAR_RE = /^--(tw|radix|next|chakra|mantine|sb|docsearch|framer|webkit|moz|v)-/i;
  var DRAFT_STYLE_ID = '__thinrule_draft_style__';
  var XRAY_LAYER_ID = '__thinrule_xray_layer__';
  var MAX_AUDIT_NODES = 300;
  var MAX_CLUSTER_SELECTORS = 20;

  var SKIP_TAGS = {
    SCRIPT: true,
    STYLE: true,
    META: true,
    LINK: true,
    HEAD: true,
    TITLE: true,
    NOSCRIPT: true,
    BR: true,
    WBR: true
  };

  var NAMED_COLORS = {
    black: [0, 0, 0],
    white: [255, 255, 255],
    gray: [128, 128, 128],
    grey: [128, 128, 128],
    silver: [192, 192, 192],
    red: [255, 0, 0],
    green: [0, 128, 0],
    blue: [0, 0, 255],
    yellow: [255, 255, 0],
    orange: [255, 165, 0],
    purple: [128, 0, 128],
    indigo: [75, 0, 130],
    teal: [0, 128, 128],
    cyan: [0, 255, 255],
    navy: [0, 0, 128]
  };

  var CAMEL_TO_KEBAB = {
    color: 'color',
    backgroundColor: 'background-color',
    borderColor: 'border-color',
    borderTopColor: 'border-top-color',
    borderRadius: 'border-radius',
    padding: 'padding',
    paddingTop: 'padding-top',
    paddingRight: 'padding-right',
    paddingBottom: 'padding-bottom',
    paddingLeft: 'padding-left',
    gap: 'gap',
    rowGap: 'row-gap',
    columnGap: 'column-gap'
  };

  var KEBAB_TO_CAMEL = {
    color: 'color',
    'background-color': 'backgroundColor',
    'border-color': 'borderColor',
    'border-top-color': 'borderTopColor',
    'border-radius': 'borderRadius',
    padding: 'padding',
    'padding-top': 'paddingTop',
    'padding-right': 'paddingRight',
    'padding-bottom': 'paddingBottom',
    'padding-left': 'paddingLeft',
    gap: 'gap',
    'row-gap': 'rowGap',
    'column-gap': 'columnGap'
  };

  function toKebabProp(prop) {
    var s = String(prop || '').trim();
    if (!s) return '';
    if (s.indexOf('--') === 0) return s;
    if (CAMEL_TO_KEBAB[s]) return CAMEL_TO_KEBAB[s];
    return s.replace(/([A-Z])/g, '-$1').toLowerCase();
  }

  function toCamelProp(prop) {
    var s = String(prop || '').trim();
    if (!s) return '';
    if (KEBAB_TO_CAMEL[s]) return KEBAB_TO_CAMEL[s];
    return s.replace(/-([a-z])/g, function (_, ch) { return ch.toUpperCase(); });
  }

  function padHex2(n) {
    var clamped = Math.max(0, Math.min(255, Math.round(n)));
    var h = clamped.toString(16);
    return h.length < 2 ? '0' + h : h;
  }

  function hslToRgb(h, s, l) {
    var hn = (((h % 360) + 360) % 360) / 360;
    var sn = Math.max(0, Math.min(1, s));
    var ln = Math.max(0, Math.min(1, l));
    if (sn === 0) {
      var v = Math.round(ln * 255);
      return [v, v, v];
    }
    function hue2rgb(p, q, t) {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    var q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
    var p = 2 * ln - q;
    return [
      Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
      Math.round(hue2rgb(p, q, hn) * 255),
      Math.round(hue2rgb(p, q, hn - 1 / 3) * 255)
    ];
  }

  function oklchToRgb(l, c, h) {
    var rad = (h * Math.PI) / 180;
    var a = c * Math.cos(rad);
    var b = c * Math.sin(rad);

    var l_ = l + 0.3963377774 * a + 0.2158037573 * b;
    var m_ = l - 0.1055613458 * a - 0.0638541728 * b;
    var s_ = l - 0.0894841775 * a - 1.2914855480 * b;

    var l3 = l_ * l_ * l_;
    var m3 = m_ * m_ * m_;
    var s3 = s_ * s_ * s_;

    var lr = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
    var lg = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
    var lb = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3;

    function toSrgb(v) {
      var clamped = Math.max(0, Math.min(1, v));
      var srgb = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
      return Math.round(Math.max(0, Math.min(255, srgb * 255)));
    }
    return [toSrgb(lr), toSrgb(lg), toSrgb(lb)];
  }

  function parseColor(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var s = raw.replace(/\s*!important\s*$/i, '').trim().toLowerCase();
    if (
      !s ||
      s === 'transparent' ||
      s === 'none' ||
      s === 'inherit' ||
      s === 'initial' ||
      s === 'unset' ||
      s === 'currentcolor'
    ) {
      return null;
    }

    var r = 0;
    var g = 0;
    var b = 0;
    var a = 1;
    var format = 'standard';

    if (NAMED_COLORS[s]) {
      r = NAMED_COLORS[s][0];
      g = NAMED_COLORS[s][1];
      b = NAMED_COLORS[s][2];
    } else if (s.charAt(0) === '#') {
      format = 'hex';
      var hex = s.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        r = parseInt(hex.charAt(0) + hex.charAt(0), 16);
        g = parseInt(hex.charAt(1) + hex.charAt(1), 16);
        b = parseInt(hex.charAt(2) + hex.charAt(2), 16);
        if (hex.length === 4) a = parseInt(hex.charAt(3) + hex.charAt(3), 16) / 255;
      } else if (hex.length === 6 || hex.length === 8) {
        r = parseInt(hex.slice(0, 2), 16);
        g = parseInt(hex.slice(2, 4), 16);
        b = parseInt(hex.slice(4, 6), 16);
        if (hex.length === 8) a = parseInt(hex.slice(6, 8), 16) / 255;
      } else {
        return null;
      }
      if (isNaN(r) || isNaN(g) || isNaN(b) || isNaN(a)) return null;
    } else {
      var rgbMatch = /^rgba?\(\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/.exec(s);
      if (rgbMatch) {
        format = 'rgb';
        r = rgbMatch[1].indexOf('%') !== -1 ? (parseFloat(rgbMatch[1]) / 100) * 255 : parseFloat(rgbMatch[1]);
        g = rgbMatch[2].indexOf('%') !== -1 ? (parseFloat(rgbMatch[2]) / 100) * 255 : parseFloat(rgbMatch[2]);
        b = rgbMatch[3].indexOf('%') !== -1 ? (parseFloat(rgbMatch[3]) / 100) * 255 : parseFloat(rgbMatch[3]);
        if (rgbMatch[4] !== undefined) {
          a = rgbMatch[4].indexOf('%') !== -1 ? parseFloat(rgbMatch[4]) / 100 : parseFloat(rgbMatch[4]);
        }
      } else {
        var hslMatch = /^hsla?\(\s*([0-9.]+)(?:deg)?\s*[,\s]\s*([0-9.]+)%\s*[,\s]\s*([0-9.]+)%(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/.exec(s);
        if (hslMatch) {
          format = 'hsl';
          var converted = hslToRgb(parseFloat(hslMatch[1]), parseFloat(hslMatch[2]) / 100, parseFloat(hslMatch[3]) / 100);
          r = converted[0];
          g = converted[1];
          b = converted[2];
          if (hslMatch[4] !== undefined) {
            a = hslMatch[4].indexOf('%') !== -1 ? parseFloat(hslMatch[4]) / 100 : parseFloat(hslMatch[4]);
          }
        } else {
          /* Tailwind v4 OKLCH: oklch(0.623 0.214 259.815) or oklch(62.3% 0.214 259.8deg / 0.8) */
          var oklchMatch = /^oklch\(\s*([0-9.]+%?)\s+([0-9.]+)\s+([0-9.]+)(?:deg)?(?:\s*\/\s*([0-9.]+%?))?\s*\)$/.exec(s);
          if (oklchMatch) {
            format = 'oklch';
            var lVal = oklchMatch[1].indexOf('%') !== -1 ? parseFloat(oklchMatch[1]) / 100 : parseFloat(oklchMatch[1]);
            var cVal = parseFloat(oklchMatch[2]);
            var hVal = parseFloat(oklchMatch[3]);
            var oklchRgb = oklchToRgb(lVal, cVal, hVal);
            r = oklchRgb[0];
            g = oklchRgb[1];
            b = oklchRgb[2];
            if (oklchMatch[4] !== undefined) {
              a = oklchMatch[4].indexOf('%') !== -1 ? parseFloat(oklchMatch[4]) / 100 : parseFloat(oklchMatch[4]);
            }
          } else {
            /* shadcn/Tailwind v3 bare HSL channels: "222.2 47.4% 11.2%" */
            var bareHslMatch = /^([0-9.]+)(?:deg)?\s+([0-9.]+)%\s+([0-9.]+)%(?:\s*\/\s*([0-9.]+%?))?$/.exec(s);
            if (!bareHslMatch) return null;
            format = 'hsl-channels';
            var bareRgb = hslToRgb(parseFloat(bareHslMatch[1]), parseFloat(bareHslMatch[2]) / 100, parseFloat(bareHslMatch[3]) / 100);
            r = bareRgb[0];
            g = bareRgb[1];
            b = bareRgb[2];
            if (bareHslMatch[4] !== undefined) {
              a = bareHslMatch[4].indexOf('%') !== -1 ? parseFloat(bareHslMatch[4]) / 100 : parseFloat(bareHslMatch[4]);
            }
          }
        }
      }
    }

    if (isNaN(r) || isNaN(g) || isNaN(b) || isNaN(a) || a <= 0.001) return null;
    r = Math.max(0, Math.min(255, Math.round(r)));
    g = Math.max(0, Math.min(255, Math.round(g)));
    b = Math.max(0, Math.min(255, Math.round(b)));
    a = Math.max(0, Math.min(1, Math.round(a * 1000) / 1000));

    var canonical = a >= 0.999
      ? '#' + padHex2(r) + padHex2(g) + padHex2(b)
      : 'rgba(' + r + ', ' + g + ', ' + b + ', ' + (Math.round(a * 100) / 100) + ')';
    var maxCh = Math.max(r, g, b);
    var minCh = Math.min(r, g, b);

    return {
      r: r,
      g: g,
      b: b,
      a: a,
      format: format,
      canonical: canonical,
      isGray: maxCh - minCh <= 14
    };
  }

  function colorDistance(c1, c2) {
    if (!c1 || !c2) return Infinity;
    var dr = c1.r - c2.r;
    var dg = c1.g - c2.g;
    var db = c1.b - c2.b;
    var da = Math.abs(c1.a - c2.a) * 100;
    return Math.sqrt(dr * dr + dg * dg + db * db) + da;
  }

  function parsePx(raw) {
    if (raw === undefined || raw === null) return null;
    var s = String(raw).replace(/\s*!important\s*$/i, '').trim().toLowerCase();
    if (!s || s === 'normal' || s === 'auto' || s === 'none' || s === 'inherit' || s === 'initial') return null;
    var firstToken = s.split(/\s+/)[0];
    if (firstToken === '0') return { px: 0, canonical: '0px' };
    var m = /^(-?[0-9]+(?:\.[0-9]+)?)(px|rem|em)$/.exec(firstToken);
    if (!m) return null;
    var num = parseFloat(m[1]);
    if (isNaN(num)) return null;
    var unit = m[2];
    var px = unit === 'px' ? num : num * 16;
    var rounded = Math.round(px * 10) / 10;
    if (Math.abs(rounded - Math.round(rounded)) < 0.05) rounded = Math.round(rounded);
    return { px: rounded, canonical: rounded + 'px' };
  }

  function extractVarRef(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var re = /var\(\s*(--[a-zA-Z0-9_-]+)/g;
    var m;
    while ((m = re.exec(raw)) !== null) {
      if (!NOISE_VAR_RE.test(m[1])) return m[1];
    }
    return null;
  }

  function extractAllVarRefs(raw) {
    var list = [];
    if (!raw || typeof raw !== 'string') return list;
    var re = /var\(\s*(--[a-zA-Z0-9_-]+)/g;
    var m;
    while ((m = re.exec(raw)) !== null) {
      if (!NOISE_VAR_RE.test(m[1]) && list.indexOf(m[1]) === -1) {
        list.push(m[1]);
      }
    }
    return list;
  }

  function categorizeToken(name, resolvedValue) {
    var lower = String(name || '').toLowerCase();
    if (/shadow|elevation|blur|z-index|duration|easing|transition|opacity/.test(lower)) return 'other';
    if (/radius|round|corner/.test(lower)) return 'radius';
    if (/space|spacing|pad|margin|gap|gutter|inset/.test(lower)) return 'spacing';
    if (/font|text-size|line-height|letter-spacing|leading|tracking|type-scale/.test(lower)) return 'typography';
    if (/color|bg|background|surface|border|accent|ink|fg|foreground|brand|primary|secondary|muted|danger|success|warning|red|green|amber|blue|gray|grey|text(?!-size)/.test(lower)) {
      if (parseColor(resolvedValue)) return 'color';
    }
    if (parseColor(resolvedValue)) return 'color';
    if (parsePx(resolvedValue)) return /radius|round|corner/.test(lower) ? 'radius' : 'spacing';
    return 'other';
  }

  function readComputedStyleSafe(el) {
    if (!el || typeof window.getComputedStyle !== 'function') return null;
    try {
      return window.getComputedStyle(el);
    } catch (_) {
      return null;
    }
  }

  function readComputedProp(cs, prop) {
    if (!cs) return '';
    var kebab = toKebabProp(prop);
    var camel = toCamelProp(prop);
    if (typeof cs.getPropertyValue === 'function') {
      var v = cs.getPropertyValue(kebab);
      if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
    }
    if (cs[camel] !== undefined && cs[camel] !== null && String(cs[camel]).trim() !== '') {
      return String(cs[camel]).trim();
    }
    if (cs[kebab] !== undefined && cs[kebab] !== null && String(cs[kebab]).trim() !== '') {
      return String(cs[kebab]).trim();
    }
    return '';
  }

  function extractStyleDeclarations(styleObj) {
    var decls = [];
    var seen = Object.create(null);
    if (!styleObj) return decls;

    if (typeof styleObj.length === 'number' && styleObj.length > 0 && typeof styleObj.getPropertyValue === 'function') {
      for (var i = 0; i < styleObj.length; i += 1) {
        var prop = styleObj[i];
        if (!prop || seen[prop]) continue;
        var val = styleObj.getPropertyValue(prop);
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          seen[prop] = true;
          decls.push({ prop: prop, value: String(val).trim() });
        }
      }
    }

    if (typeof styleObj.cssText === 'string' && styleObj.cssText.indexOf(':') !== -1) {
      var parts = styleObj.cssText.split(';');
      for (var p = 0; p < parts.length; p += 1) {
        var item = parts[p].trim();
        var colon = item.indexOf(':');
        if (colon <= 0) continue;
        var cProp = item.slice(0, colon).trim();
        var cVal = item.slice(colon + 1).trim();
        if (!cProp || !cVal || seen[cProp]) continue;
        seen[cProp] = true;
        decls.push({ prop: cProp, value: cVal });
      }
    }

    if (decls.length === 0 && typeof styleObj === 'object') {
      var keys = Object.keys(styleObj);
      for (var k = 0; k < keys.length; k += 1) {
        var key = keys[k];
        if (key === 'cssText' || key === 'length' || key === 'parentRule') continue;
        if (typeof styleObj[key] === 'string' && styleObj[key].trim() !== '' && !seen[key]) {
          seen[key] = true;
          decls.push({ prop: toKebabProp(key), value: styleObj[key].trim() });
        }
      }
    }

    return decls;
  }

  var AUDIT_RULE_PROPS = {
    color: true,
    background: true,
    'background-color': true,
    border: true,
    'border-color': true,
    'border-top-color': true,
    'border-radius': true,
    padding: true,
    'padding-top': true,
    'padding-left': true,
    'padding-right': true,
    'padding-bottom': true,
    gap: true,
    'row-gap': true,
    'column-gap': true
  };

  function collectCssIndex() {
    var tokenMap = Object.create(null);
    var noiseSeen = Object.create(null);
    var noiseVarsFiltered = 0;
    var ruleEntries = [];

    function recordToken(name, rawValue) {
      if (!name || name.indexOf('--') !== 0) return;
      if (NOISE_VAR_RE.test(name)) {
        if (!noiseSeen[name]) {
          noiseSeen[name] = true;
          noiseVarsFiltered += 1;
        }
        return;
      }
      if (!tokenMap[name]) {
        tokenMap[name] = {
          name: name,
          rawValue: rawValue,
          value: rawValue,
          category: 'other',
          usageCount: 0,
          selectors: [],
          parsedColor: null,
          parsedPx: null
        };
      } else if (rawValue) {
        tokenMap[name].rawValue = rawValue;
        tokenMap[name].value = rawValue;
      }
    }

    function walkRules(rulesList) {
      if (!rulesList) return;
      for (var i = 0; i < rulesList.length; i += 1) {
        var rule = rulesList[i];
        if (!rule) continue;
        if (rule.cssRules && rule.cssRules.length > 0 && !rule.selectorText) {
          walkRules(rule.cssRules);
          continue;
        }
        if (rule.selectorText && rule.style) {
          var decls = extractStyleDeclarations(rule.style);
          var matchedDecls = null;
          for (var d = 0; d < decls.length; d += 1) {
            var dp = decls[d].prop;
            var dv = decls[d].value;
            if (dp.indexOf('--') === 0) {
              recordToken(dp, dv);
            } else {
              var lp = dp.toLowerCase();
              if (AUDIT_RULE_PROPS[lp]) {
                if (!matchedDecls) matchedDecls = Object.create(null);
                matchedDecls[lp] = dv;
              }
              var refs = extractAllVarRefs(dv);
              for (var r = 0; r < refs.length; r += 1) {
                var refName = refs[r];
                if (!tokenMap[refName]) recordToken(refName, '');
                if (tokenMap[refName]) {
                  tokenMap[refName].usageCount += 1;
                  if (
                    tokenMap[refName].selectors.length < MAX_CLUSTER_SELECTORS &&
                    tokenMap[refName].selectors.indexOf(rule.selectorText) === -1
                  ) {
                    tokenMap[refName].selectors.push(rule.selectorText);
                  }
                }
              }
            }
          }
          if (matchedDecls) {
            ruleEntries.push({
              selector: rule.selectorText,
              decls: matchedDecls
            });
          }
          if (rule.cssRules && rule.cssRules.length > 0) {
            walkRules(rule.cssRules);
          }
        }
      }
    }

    var sheets = document.styleSheets || [];
    for (var s = 0; s < sheets.length; s += 1) {
      var sheet = sheets[s];
      if (!sheet) continue;
      if (sheet.ownerNode && sheet.ownerNode.id === DRAFT_STYLE_ID) continue;
      try {
        var cssRules = sheet.cssRules || sheet.rules;
        walkRules(cssRules);
      } catch (_) {
        /* Ignore cross-origin stylesheets */
      }
    }

    /* Also inspect inline custom properties on :root */
    if (document.documentElement && document.documentElement.style) {
      var rootDecls = extractStyleDeclarations(document.documentElement.style);
      for (var rd = 0; rd < rootDecls.length; rd += 1) {
        if (rootDecls[rd].prop.indexOf('--') === 0) {
          recordToken(rootDecls[rd].prop, rootDecls[rd].value);
        }
      }
    }

    var rootCs = readComputedStyleSafe(document.documentElement);
    var bodyCs = readComputedStyleSafe(document.body);
    var bodyHasThemeScope =
      document.body &&
      ((document.body.classList && typeof document.body.classList.contains === 'function' && document.body.classList.contains('dark')) ||
        (typeof document.body.getAttribute === 'function' && Boolean(document.body.getAttribute('data-theme'))));
    var tokenNames = Object.keys(tokenMap);

    function resolveTokenValue(name, depth) {
      if (depth > 3) return '';
      var bodyLiveVal = bodyHasThemeScope && bodyCs ? readComputedProp(bodyCs, name) : '';
      var rootLiveVal = rootCs ? readComputedProp(rootCs, name) : '';
      var liveVal = bodyLiveVal || rootLiveVal;
      var val = liveVal || (tokenMap[name] ? tokenMap[name].rawValue : '');
      val = String(val || '').replace(/\s*!important\s*$/i, '').trim();
      var nested = extractVarRef(val);
      if (nested && nested !== name && tokenMap[nested]) {
        return resolveTokenValue(nested, depth + 1) || val;
      }
      return val;
    }

    var tokens = [];
    var tokensByCategory = { color: [], radius: [], spacing: [], typography: [], other: [] };

    for (var t = 0; t < tokenNames.length; t += 1) {
      var tn = tokenNames[t];
      var tok = tokenMap[tn];
      var resolved = resolveTokenValue(tn, 0);
      if (!resolved && tok.usageCount === 0) continue;
      var parsedCol = parseColor(resolved);
      var parsedLen = parsePx(resolved);
      tok.value = parsedCol ? parsedCol.canonical : parsedLen ? parsedLen.canonical : resolved;
      tok.valueFormat = parsedCol ? parsedCol.format : 'standard';
      tok.parsedColor = parsedCol;
      tok.parsedPx = parsedLen;
      tok.category = categorizeToken(tn, resolved);
      tokens.push(tok);
      if (tokensByCategory[tok.category]) tokensByCategory[tok.category].push(tok);
    }

    tokens.sort(function (a, b) {
      if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    });

    return {
      tokenMap: tokenMap,
      tokens: tokens,
      tokensByCategory: tokensByCategory,
      noiseVarsFiltered: noiseVarsFiltered,
      ruleEntries: ruleEntries
    };
  }

  var ARBITRARY_UTILITY_RE = /^(?:[a-z0-9_-]+:)*(?:bg|text|border|rounded|p|px|py|pt|pr|pb|pl|gap|gap-x|gap-y|m|mx|my|mt|mr|mb|ml)-\[.+\]$/i;
  var UTILITY_CLASS_RE = {
    color: /^(?:[a-z0-9_-]+:)*text-(?:white|black|transparent|current|inherit|[a-z]+(?:-\d{2,3})?(?:\/\d+)?)$/i,
    'background-color': /^(?:[a-z0-9_-]+:)*bg-(?:white|black|transparent|current|inherit|[a-z]+(?:-\d{2,3})?(?:\/\d+)?)$/i,
    'border-color': /^(?:[a-z0-9_-]+:)*border-(?:white|black|transparent|current|inherit|[a-z]+(?:-\d{2,3})?(?:\/\d+)?)$/i,
    'border-radius': /^(?:[a-z0-9_-]+:)*rounded(?:-(?:none|xs|sm|md|lg|xl|2xl|3xl|full))?$/i,
    'padding-top': /^(?:[a-z0-9_-]+:)*(?:p|py|pt)-(?:\d+(?:\.\d+)?|px)$/i,
    'padding-left': /^(?:[a-z0-9_-]+:)*(?:p|px|pl)-(?:\d+(?:\.\d+)?|px)$/i,
    gap: /^(?:[a-z0-9_-]+:)*(?:gap|gap-x|gap-y|space-x|space-y)-(?:\d+(?:\.\d+)?|px)$/i
  };

  function isArbitraryUtilitySelector(sel) {
    return /\\\[.+\\\]/.test(String(sel || ''));
  }

  function isUtilityRuleSelector(sel) {
    var trimmed = String(sel || '').trim();
    if (!trimmed || trimmed.charAt(0) !== '.' || /[\s>+~,]/.test(trimmed)) return false;
    var bare = trimmed.slice(1).replace(/\\/g, '');
    return (
      UTILITY_CLASS_RE.color.test(bare) ||
      UTILITY_CLASS_RE['background-color'].test(bare) ||
      UTILITY_CLASS_RE['border-color'].test(bare) ||
      UTILITY_CLASS_RE['border-radius'].test(bare) ||
      UTILITY_CLASS_RE['padding-top'].test(bare) ||
      UTILITY_CLASS_RE['padding-left'].test(bare) ||
      UTILITY_CLASS_RE.gap.test(bare)
    );
  }

  function elMatchesSelector(el, selector) {
    if (!el || !selector) return false;
    /* Skip pseudo-class interactive states during static audit */
    if (/:(?:hover|focus|focus-visible|focus-within|active|visited|before|after)\b/i.test(selector)) {
      return false;
    }
    var fn = el.matches || el.msMatchesSelector || el.webkitMatchesSelector;
    if (typeof fn === 'function') {
      try {
        return Boolean(fn.call(el, selector));
      } catch (_) {
        return false;
      }
    }
    /* Minimal fallback for mock DOM elements without .matches() */
    var parts = String(selector).split(',');
    for (var i = 0; i < parts.length; i += 1) {
      var seg = parts[i].trim();
      if (!seg) continue;
      if (seg.charAt(0) === '#' && el.id && seg.slice(1) === el.id) return true;
      if (seg.charAt(0) === '.' && el.classList && typeof el.classList.contains === 'function') {
        if (el.classList.contains(seg.slice(1))) return true;
      }
      if (/^[a-zA-Z][a-zA-Z0-9-]*$/.test(seg) && el.tagName && el.tagName.toLowerCase() === seg.toLowerCase()) {
        return true;
      }
    }
    return false;
  }

  function getElementClasses(el) {
    var out = [];
    if (!el) return out;
    if (el.classList && typeof el.classList.length === 'number') {
      for (var i = 0; i < el.classList.length; i += 1) {
        if (el.classList[i]) out.push(String(el.classList[i]));
      }
    }
    if (out.length === 0 && typeof el.className === 'string' && el.className.trim()) {
      var parts = el.className.trim().split(/\s+/);
      for (var j = 0; j < parts.length; j += 1) {
        if (parts[j]) out.push(parts[j]);
      }
    }
    if (out.length === 0 && typeof el.getAttribute === 'function') {
      var attr = el.getAttribute('class');
      if (attr) {
        var aparts = String(attr).trim().split(/\s+/);
        for (var k = 0; k < aparts.length; k += 1) {
          if (aparts[k]) out.push(aparts[k]);
        }
      }
    }
    return out;
  }

  function findNearestToken(category, parsedVal, tokensByCategory) {
    var list = (tokensByCategory && tokensByCategory[category]) || [];
    if (!parsedVal || list.length === 0) {
      return { nearestToken: null, nearestTokenValue: null, delta: null };
    }
    var bestToken = null;
    var bestDelta = Infinity;
    for (var i = 0; i < list.length; i += 1) {
      var tok = list[i];
      var d = Infinity;
      if (category === 'color' && tok.parsedColor) {
        d = colorDistance(parsedVal, tok.parsedColor);
      } else if ((category === 'radius' || category === 'spacing') && tok.parsedPx) {
        d = Math.abs(parsedVal.px - tok.parsedPx.px);
      }
      if (d < bestDelta) {
        bestDelta = d;
        bestToken = tok;
      }
    }
    if (!bestToken || !isFinite(bestDelta)) {
      return { nearestToken: null, nearestTokenValue: null, delta: null };
    }
    var cleanDelta = category === 'color' ? Math.round(bestDelta) : Math.round(bestDelta * 10) / 10;
    return {
      nearestToken: bestToken.name,
      nearestTokenValue: bestToken.value,
      delta: cleanDelta
    };
  }

  function getInlinePropRaw(el, cssProp) {
    if (!el || !el.style) return '';
    var fallbacks = [cssProp];
    if (cssProp === 'background-color') fallbacks.push('background');
    else if (cssProp === 'border-color') fallbacks.push('border');
    else if (cssProp === 'padding-top' || cssProp === 'padding-left') fallbacks.push('padding');

    for (var i = 0; i < fallbacks.length; i += 1) {
      var p = fallbacks[i];
      if (typeof el.style.getPropertyValue === 'function') {
        var v = el.style.getPropertyValue(p);
        if (v && String(v).trim()) return String(v).trim();
      }
      var camel = toCamelProp(p);
      if (el.style[camel] && String(el.style[camel]).trim()) {
        return String(el.style[camel]).trim();
      }
      if (el.style[p] && String(el.style[p]).trim()) {
        return String(el.style[p]).trim();
      }
    }
    return '';
  }

  function classifyElementProperty(el, cssProp, canonicalValue, category, parsedVal, cssIndex) {
    var hasCategoryTokens =
      cssIndex.tokensByCategory[category] && cssIndex.tokensByCategory[category].length > 0;
    var nearest = findNearestToken(category, parsedVal, cssIndex.tokensByCategory);

    /* 1. Inline style attribute takes highest specificity */
    var inlineRaw = getInlinePropRaw(el, cssProp);
    if (inlineRaw) {
      var inlineVar = extractVarRef(inlineRaw);
      if (inlineVar) {
        return {
          sourceType: 'token',
          tokenName: inlineVar,
          matchedRuleSelector: 'inline style',
          confidence: 0.96,
          nearestToken: inlineVar,
          nearestTokenValue: (cssIndex.tokenMap[inlineVar] && cssIndex.tokenMap[inlineVar].value) || canonicalValue,
          delta: 0
        };
      }
      return {
        sourceType: 'unbound_hardcoded',
        tokenName: null,
        matchedRuleSelector: 'inline style',
        confidence: 0.95,
        nearestToken: nearest.nearestToken,
        nearestTokenValue: nearest.nearestTokenValue,
        delta: nearest.delta
      };
    }

    /* 2. Check arbitrary bracket utility classes on element (e.g. bg-[#2460e6], rounded-[7px]) */
    var classes = getElementClasses(el);
    var propUtilityRe = UTILITY_CLASS_RE[cssProp] || null;
    var matchedUtilityClass = null;
    for (var c = 0; c < classes.length; c += 1) {
      var cls = classes[c];
      if (ARBITRARY_UTILITY_RE.test(cls)) {
        if (
          (cssProp === 'background-color' && /bg-\[/i.test(cls)) ||
          (cssProp === 'color' && /text-\[/i.test(cls)) ||
          (cssProp === 'border-color' && /border-\[/i.test(cls)) ||
          (cssProp === 'border-radius' && /rounded-\[/i.test(cls)) ||
          ((cssProp === 'padding-top' || cssProp === 'padding-left') && /(?:^|:)(?:p|px|py|pt|pl)-\[/i.test(cls)) ||
          (cssProp === 'gap' && /(?:^|:)gap(?:-[xy])?-\[/i.test(cls))
        ) {
          return {
            sourceType: 'unbound_hardcoded',
            tokenName: null,
            matchedRuleSelector: '.' + cls,
            confidence: 0.92,
            nearestToken: nearest.nearestToken,
            nearestTokenValue: nearest.nearestTokenValue,
            delta: nearest.delta
          };
        }
      }
      if (!matchedUtilityClass && propUtilityRe && propUtilityRe.test(cls)) {
        matchedUtilityClass = cls;
      }
    }

    /* 3. Walk declared CSSOM rules (last matching rule wins) */
    var matchedRule = null;
    var matchedVal = '';
    var fallbacks = [cssProp];
    if (cssProp === 'background-color') fallbacks.push('background');
    else if (cssProp === 'border-color') fallbacks.push('border-top-color', 'border');
    else if (cssProp === 'padding-top' || cssProp === 'padding-left') fallbacks.push('padding');

    for (var r = 0; r < cssIndex.ruleEntries.length; r += 1) {
      var entry = cssIndex.ruleEntries[r];
      var foundVal = '';
      for (var f = 0; f < fallbacks.length; f += 1) {
        if (entry.decls[fallbacks[f]]) {
          foundVal = entry.decls[fallbacks[f]];
          break;
        }
      }
      if (!foundVal) continue;
      if (elMatchesSelector(el, entry.selector)) {
        matchedRule = entry;
        matchedVal = foundVal;
      }
    }

    if (matchedRule && matchedVal) {
      var varRef = extractVarRef(matchedVal);
      if (varRef) {
        return {
          sourceType: 'token',
          tokenName: varRef,
          matchedRuleSelector: matchedRule.selector,
          confidence: 0.95,
          nearestToken: varRef,
          nearestTokenValue: (cssIndex.tokenMap[varRef] && cssIndex.tokenMap[varRef].value) || canonicalValue,
          delta: 0
        };
      }
      if (isArbitraryUtilitySelector(matchedRule.selector)) {
        return {
          sourceType: 'unbound_hardcoded',
          tokenName: null,
          matchedRuleSelector: matchedRule.selector,
          confidence: 0.9,
          nearestToken: nearest.nearestToken,
          nearestTokenValue: nearest.nearestTokenValue,
          delta: nearest.delta
        };
      }
      if (isUtilityRuleSelector(matchedRule.selector) || matchedUtilityClass) {
        return {
          sourceType: 'utility',
          tokenName: null,
          matchedRuleSelector: matchedUtilityClass ? '.' + matchedUtilityClass : matchedRule.selector,
          confidence: 0.85,
          nearestToken: nearest.nearestToken,
          nearestTokenValue: nearest.nearestTokenValue,
          delta: nearest.delta
        };
      }
      /* Literal in a local stylesheet rule: flag as unbound_hardcoded when semantic tokens exist in this category */
      if (hasCategoryTokens) {
        return {
          sourceType: 'unbound_hardcoded',
          tokenName: null,
          matchedRuleSelector: matchedRule.selector,
          confidence: 0.86,
          nearestToken: nearest.nearestToken,
          nearestTokenValue: nearest.nearestTokenValue,
          delta: nearest.delta
        };
      }
      return {
        sourceType: 'local_rule',
        tokenName: null,
        matchedRuleSelector: matchedRule.selector,
        confidence: 0.8,
        nearestToken: nearest.nearestToken,
        nearestTokenValue: nearest.nearestTokenValue,
        delta: nearest.delta
      };
    }

    /* 4. Fallback when CSSOM rule wasn't accessible (cross-origin sheet / Tailwind utility / computed-only) */
    if (matchedUtilityClass) {
      return {
        sourceType: 'utility',
        tokenName: null,
        matchedRuleSelector: '.' + matchedUtilityClass,
        confidence: 0.82,
        nearestToken: nearest.nearestToken,
        nearestTokenValue: nearest.nearestTokenValue,
        delta: nearest.delta
      };
    }

    if (nearest.nearestToken && nearest.delta === 0) {
      return {
        sourceType: 'token',
        tokenName: nearest.nearestToken,
        matchedRuleSelector: null,
        confidence: 0.65,
        nearestToken: nearest.nearestToken,
        nearestTokenValue: nearest.nearestTokenValue,
        delta: 0
      };
    }

    if (hasCategoryTokens) {
      return {
        sourceType: 'unbound_hardcoded',
        tokenName: null,
        matchedRuleSelector: null,
        confidence: 0.72,
        nearestToken: nearest.nearestToken,
        nearestTokenValue: nearest.nearestTokenValue,
        delta: nearest.delta
      };
    }

    return {
      sourceType: 'local_rule',
      tokenName: null,
      matchedRuleSelector: null,
      confidence: 0.55,
      nearestToken: nearest.nearestToken,
      nearestTokenValue: nearest.nearestTokenValue,
      delta: nearest.delta
    };
  }

  function collectVisibleElements(limit) {
    var cap = limit || MAX_AUDIT_NODES;
    var candidates = [];

    if (typeof document.querySelectorAll === 'function') {
      try {
        var all = document.querySelectorAll('body *');
        for (var i = 0; i < all.length; i += 1) candidates.push(all[i]);
      } catch (_) {
        candidates = [];
      }
    }

    if (candidates.length === 0) {
      /* Recursive walk fallback for minimal DOM environments */
      var root = document.body || document.documentElement;
      var queue = root ? [root] : [];
      while (queue.length > 0 && candidates.length < cap * 3) {
        var curr = queue.shift();
        if (!curr || curr.nodeType !== 1) continue;
        candidates.push(curr);
        var ch = curr.children || [];
        for (var c = 0; c < ch.length; c += 1) queue.push(ch[c]);
      }
    }

    var visible = [];
    for (var j = 0; j < candidates.length && visible.length < cap; j += 1) {
      var el = candidates[j];
      if (!el || el.nodeType !== 1) continue;
      var tag = String(el.tagName || '').toUpperCase();
      if (SKIP_TAGS[tag]) continue;
      if (
        el.id === XRAY_LAYER_ID ||
        el.id === DRAFT_STYLE_ID ||
        (el.getAttribute && el.getAttribute('data-thinrule-overlay') === 'true')
      ) {
        continue;
      }
      var cs = readComputedStyleSafe(el);
      if (cs) {
        var disp = readComputedProp(cs, 'display');
        var vis = readComputedProp(cs, 'visibility');
        var op = readComputedProp(cs, 'opacity');
        if (disp === 'none' || vis === 'hidden' || (op !== '' && parseFloat(op) === 0)) continue;
      }
      if (typeof el.getBoundingClientRect === 'function') {
        var rect = el.getBoundingClientRect();
        if (rect && rect.width === 0 && rect.height === 0) continue;
      }
      visible.push(el);
    }
    return visible;
  }

  function extractReactComponentInfo(el) {
    var result = { component: null, reactComponents: [], debugSource: '' };
    if (!el || typeof el !== 'object') return result;
    try {
      var fiber = null;
      var curEl = el;
      for (var d = 0; d < 4 && curEl && !fiber; d += 1) {
        var keys = Object.keys(curEl);
        for (var i = 0; i < keys.length; i += 1) {
          if (keys[i].indexOf('__reactFiber$') === 0 || keys[i].indexOf('__reactInternalInstance$') === 0) {
            fiber = curEl[keys[i]];
            break;
          }
        }
        curEl = curEl.parentElement;
      }
      if (!fiber) return result;
      var ignored = {
        Fragment: true,
        StrictMode: true,
        Suspense: true,
        Provider: true,
        Consumer: true,
        ContextProvider: true,
        ErrorBoundary: true,
        Context: true,
        Router: true,
        HashRouter: true,
        BrowserRouter: true,
        MemoryRouter: true,
        Routes: true,
        Route: true,
        Outlet: true,
        RenderedRoute: true,
        MotionConfig: true,
        TooltipProvider: true,
        Primitive: true,
        Slot: true,
        SlotClone: true,
        Presence: true,
        Anonymous: true
      };
      var names = [];
      var cur = fiber;
      for (var depth = 0; cur && depth < 48; depth += 1) {
        if (!result.debugSource && cur._debugSource && cur._debugSource.fileName) {
          var fn = String(cur._debugSource.fileName).replace(/^.*\/src\//, 'src/');
          var ln = cur._debugSource.lineNumber ? ':' + cur._debugSource.lineNumber : '';
          result.debugSource = (fn + ln).slice(0, 180);
        }
        if (!result.debugSource) {
          var stRaw = (cur._debugStack && cur._debugStack.stack) || (cur._debugOwner && cur._debugOwner._debugStack && cur._debugOwner._debugStack.stack) || '';
          if (stRaw) {
            var stLines = String(stRaw).split(/\r?\n/);
            for (var si = 0; si < stLines.length; si += 1) {
              var sm = stLines[si].match(/(?:https?:\/\/[^/\s]+)?(\/[^\s():?]+|[A-Za-z0-9_./-]+\.[jt]sx?)(?:\?[^:\s)]*)?:(\d+)(?::(\d+))?/);
              if (sm && !/node_modules|react-dom|react\.development|scheduler/i.test(sm[1])) {
                var cleanF = sm[1].replace(/^.*\/src\//, 'src/').replace(/^\/+/, '');
                result.debugSource = (cleanF + ':' + sm[2] + (sm[3] ? ':' + sm[3] : '')).slice(0, 180);
                break;
              }
            }
          }
        }
        var t = cur.type;
        if (t && (typeof t === 'function' || typeof t === 'object')) {
          var name =
            t.displayName ||
            t.name ||
            (t.render && (t.render.displayName || t.render.name)) ||
            (t.type && (t.type.displayName || t.type.name)) ||
            '';
          name = String(name || '').trim();
          if (
            name &&
            /^[A-Z]/.test(name) &&
            !ignored[name] &&
            name.slice(-8) !== 'Provider' &&
            name.slice(-7) !== 'Context' &&
            names.indexOf(name) === -1
          ) {
            names.push(name);
          }
        }
        cur = cur.return;
      }
      if (names.length > 0) {
        result.component = names[0];
        var reversed = [];
        for (var j = names.length - 1; j >= 0; j -= 1) reversed.push(names[j]);
        result.reactComponents = reversed.slice(-8);
      }
    } catch (_) {
      /* Gracefully ignore non-React / inaccessible fiber trees */
    }
    return result;
  }

  function runTokenAudit(msg) {
    var cssIndex = collectCssIndex();
    var elements = collectVisibleElements(MAX_AUDIT_NODES);
    var classification = { token: 0, utility: 0, local_rule: 0, unbound_hardcoded: 0 };

    var maps = {
      grays: Object.create(null),
      accents: Object.create(null),
      radii: Object.create(null),
      spacing: Object.create(null)
    };

    function addOccurrence(bucketName, category, cssProp, canonicalVal, parsedVal, el, selector) {
      var info = classifyElementProperty(el, cssProp, canonicalVal, category, parsedVal, cssIndex);
      if (classification[info.sourceType] !== undefined) {
        classification[info.sourceType] += 1;
      }
      var bucket = maps[bucketName];
      var key = canonicalVal;
      if (!bucket[key]) {
        bucket[key] = {
          id: bucketName + ':' + key,
          value: canonicalVal,
          label: info.tokenName || canonicalVal,
          category: category,
          property: cssProp,
          sourceType: info.sourceType,
          tokenName: info.tokenName || null,
          count: 0,
          selectors: [],
          unboundCount: 0,
          unboundSelectors: [],
          nearestToken: info.nearestToken || null,
          nearestTokenValue: info.nearestTokenValue || null,
          delta: info.delta
        };
      }
      var cl = bucket[key];
      cl.count += 1;
      if (selector && cl.selectors.length < MAX_CLUSTER_SELECTORS && cl.selectors.indexOf(selector) === -1) {
        cl.selectors.push(selector);
      }
      if (info.tokenName && !cl.tokenName) {
        cl.tokenName = info.tokenName;
        cl.label = info.tokenName;
        cl.sourceType = 'token';
      }
      if (info.sourceType === 'unbound_hardcoded') {
        cl.unboundCount += 1;
        if (
          selector &&
          cl.unboundSelectors.length < MAX_CLUSTER_SELECTORS &&
          cl.unboundSelectors.indexOf(selector) === -1
        ) {
          cl.unboundSelectors.push(selector);
        }
        if (!cl.tokenName) cl.sourceType = 'unbound_hardcoded';
      }
    }

    for (var i = 0; i < elements.length; i += 1) {
      var el = elements[i];
      var cs = readComputedStyleSafe(el);
      if (!cs) continue;
      var sel = buildSelector(el);

      /* Colors: color, backgroundColor, borderColor */
      var colorVal = parseColor(readComputedProp(cs, 'color'));
      if (colorVal) {
        addOccurrence(colorVal.isGray ? 'grays' : 'accents', 'color', 'color', colorVal.canonical, colorVal, el, sel);
      }

      var bgVal = parseColor(readComputedProp(cs, 'background-color'));
      if (bgVal) {
        addOccurrence(bgVal.isGray ? 'grays' : 'accents', 'color', 'background-color', bgVal.canonical, bgVal, el, sel);
      }

      var bwRaw = readComputedProp(cs, 'border-top-width');
      var bsRaw = readComputedProp(cs, 'border-top-style');
      var hasVisibleBorder =
        (bwRaw !== '' && parseFloat(bwRaw) > 0 && bsRaw !== 'none') ||
        (bwRaw === '' && bsRaw !== 'none' && readComputedProp(cs, 'border-color') !== '');
      if (hasVisibleBorder) {
        var borderVal = parseColor(readComputedProp(cs, 'border-color'));
        if (borderVal) {
          addOccurrence(
            borderVal.isGray ? 'grays' : 'accents',
            'color',
            'border-color',
            borderVal.canonical,
            borderVal,
            el,
            sel
          );
        }
      }

      /* Radius: borderRadius */
      var radVal = parsePx(readComputedProp(cs, 'border-radius'));
      if (radVal && radVal.px > 0) {
        addOccurrence('radii', 'radius', 'border-radius', radVal.canonical, radVal, el, sel);
      }

      /* Spacing: paddingTop, paddingLeft, gap */
      var ptVal = parsePx(readComputedProp(cs, 'padding-top'));
      if (ptVal && ptVal.px > 0) {
        addOccurrence('spacing', 'spacing', 'padding-top', ptVal.canonical, ptVal, el, sel);
      }
      var plVal = parsePx(readComputedProp(cs, 'padding-left'));
      if (plVal && plVal.px > 0) {
        addOccurrence('spacing', 'spacing', 'padding-left', plVal.canonical, plVal, el, sel);
      }
      var gapVal = parsePx(readComputedProp(cs, 'gap'));
      if (gapVal && gapVal.px > 0) {
        addOccurrence('spacing', 'spacing', 'gap', gapVal.canonical, gapVal, el, sel);
      }
    }

    function finalizeBucket(mapObj) {
      var arr = [];
      var keys = Object.keys(mapObj);
      for (var k = 0; k < keys.length; k += 1) arr.push(mapObj[keys[k]]);
      arr.sort(function (a, b) {
        if (b.count !== a.count) return b.count - a.count;
        return a.value < b.value ? -1 : a.value > b.value ? 1 : 0;
      });
      return arr;
    }

    var clusters = {
      grays: finalizeBucket(maps.grays),
      accents: finalizeBucket(maps.accents),
      radii: finalizeBucket(maps.radii),
      spacing: finalizeBucket(maps.spacing)
    };

    var unboundOutliers = [];
    var allClusterLists = [clusters.grays, clusters.accents, clusters.radii, clusters.spacing];
    for (var l = 0; l < allClusterLists.length; l += 1) {
      var list = allClusterLists[l];
      for (var idx = 0; idx < list.length; idx += 1) {
        var cItem = list[idx];
        if (cItem.unboundCount <= 0) continue;
        var nearToken =
          cItem.nearestToken !== null &&
          cItem.delta !== null &&
          ((cItem.category === 'color' && cItem.delta <= 45) ||
            ((cItem.category === 'radius' || cItem.category === 'spacing') && cItem.delta <= 4));
        unboundOutliers.push({
          id: cItem.id,
          category: cItem.category,
          property: cItem.property,
          value: cItem.value,
          unboundCount: cItem.unboundCount,
          selectors: cItem.unboundSelectors.slice(0, MAX_CLUSTER_SELECTORS),
          nearestToken: cItem.nearestToken,
          nearestTokenValue: cItem.nearestTokenValue,
          delta: cItem.delta,
          isNearToken: nearToken
        });
      }
    }
    unboundOutliers.sort(function (a, b) {
      if (a.isNearToken !== b.isNearToken) return a.isNearToken ? -1 : 1;
      return b.unboundCount - a.unboundCount;
    });
    if (unboundOutliers.length > 20) unboundOutliers = unboundOutliers.slice(0, 20);

    var publicTokens = [];
    for (var tk = 0; tk < cssIndex.tokens.length; tk += 1) {
      var item = cssIndex.tokens[tk];
      publicTokens.push({
        name: item.name,
        value: item.value,
        valueFormat: item.valueFormat || 'standard',
        category: item.category,
        usageCount: item.usageCount,
        selectors: item.selectors.slice(0, MAX_CLUSTER_SELECTORS)
      });
    }

    var auditMode = publicTokens.length >= 3 ? 'Full' : 'Computed-only';
    var headline =
      auditMode +
      ' mode: ' +
      publicTokens.length +
      ' semantic token(s), ' +
      clusters.grays.length +
      ' gray(s), ' +
      clusters.accents.length +
      ' accent(s), ' +
      clusters.radii.length +
      ' radii, ' +
      clusters.spacing.length +
      ' spacing, ' +
      classification.unbound_hardcoded +
      ' unbound hardcoded';

    return {
      type: 'thinrule:token-audit-result',
      requestId: (msg && msg.requestId) || null,
      route: getRoute(),
      mode: auditMode,
      tokens: publicTokens,
      clusters: clusters,
      unboundOutliers: unboundOutliers,
      summary: {
        mode: auditMode,
        semanticTokenCount: publicTokens.length,
        noiseVarsFiltered: cssIndex.noiseVarsFiltered,
        grayCount: clusters.grays.length,
        accentCount: clusters.accents.length,
        radiusCount: clusters.radii.length,
        spacingCount: clusters.spacing.length,
        unboundHardcodedCount: classification.unbound_hardcoded,
        totalNodesAudited: elements.length,
        classification: classification,
        headline: headline
      }
    };
  }

  function safeQuerySelector(selector) {
    if (!selector || typeof selector !== 'string') return null;
    if (typeof document.querySelector === 'function') {
      try {
        return document.querySelector(selector);
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  function safeQuerySelectorAll(selector) {
    if (!selector || typeof selector !== 'string') return [];
    if (typeof document.querySelectorAll === 'function') {
      try {
        var list = document.querySelectorAll(selector);
        var out = [];
        for (var i = 0; i < list.length; i += 1) out.push(list[i]);
        return out;
      } catch (_) {
        return [];
      }
    }
    var single = safeQuerySelector(selector);
    return single ? [single] : [];
  }

  function inspectElementStyles(msg) {
    var targetEl = (msg && msg.element) || (msg && msg.selector ? safeQuerySelector(msg.selector) : lastClickedEl);
    var requestedSelector = (msg && msg.selector) || (targetEl ? buildSelector(targetEl) : '');
    if (!targetEl) {
      return {
        type: 'thinrule:element-style-result',
        requestId: (msg && msg.requestId) || null,
        route: getRoute(),
        found: false,
        selector: requestedSelector,
        tag: '',
        tagName: '',
        role: '',
        dataSlot: '',
        rect: null,
        text: '',
        component: null,
        reactComponents: [],
        styles: {},
        properties: {},
        sourceType: 'local_rule',
        tokenName: null,
        matchedRuleSelector: null,
        confidence: 0,
        similarCount: 0
      };
    }

    var cssIndex = collectCssIndex();
    var cs = readComputedStyleSafe(targetEl);
    var reactInfo = extractReactComponentInfo(targetEl);
    var selector = buildSelector(targetEl);

    var rawColor = readComputedProp(cs, 'color');
    var rawBg = readComputedProp(cs, 'background-color');
    var rawBorder = readComputedProp(cs, 'border-color');
    var rawRadius = readComputedProp(cs, 'border-radius');
    var rawPadding = readComputedProp(cs, 'padding') || readComputedProp(cs, 'padding-top');
    var rawPaddingTop = readComputedProp(cs, 'padding-top');
    var rawGap = readComputedProp(cs, 'gap');

    var pColor = parseColor(rawColor);
    var pBg = parseColor(rawBg);
    var pBorder = parseColor(rawBorder);
    var pRadius = parsePx(rawRadius);
    var pPadTop = parsePx(rawPaddingTop || rawPadding);
    var pGap = parsePx(rawGap);

    var styles = {
      color: pColor ? pColor.canonical : rawColor,
      backgroundColor: pBg ? pBg.canonical : rawBg,
      borderColor: pBorder ? pBorder.canonical : rawBorder,
      borderRadius: pRadius ? pRadius.canonical : rawRadius,
      padding: rawPadding,
      gap: pGap ? pGap.canonical : rawGap
    };

    var properties = {};
    if (pColor) {
      properties.color = classifyElementProperty(targetEl, 'color', pColor.canonical, 'color', pColor, cssIndex);
    }
    if (pBg) {
      properties.backgroundColor = classifyElementProperty(
        targetEl,
        'background-color',
        pBg.canonical,
        'color',
        pBg,
        cssIndex
      );
    }
    if (pBorder) {
      properties.borderColor = classifyElementProperty(
        targetEl,
        'border-color',
        pBorder.canonical,
        'color',
        pBorder,
        cssIndex
      );
    }
    if (pRadius) {
      properties.borderRadius = classifyElementProperty(
        targetEl,
        'border-radius',
        pRadius.canonical,
        'radius',
        pRadius,
        cssIndex
      );
    }
    if (pPadTop) {
      properties.padding = classifyElementProperty(
        targetEl,
        'padding-top',
        pPadTop.canonical,
        'spacing',
        pPadTop,
        cssIndex
      );
    }
    if (pGap) {
      properties.gap = classifyElementProperty(targetEl, 'gap', pGap.canonical, 'spacing', pGap, cssIndex);
    }

    var primary =
      properties.backgroundColor ||
      properties.color ||
      properties.borderRadius ||
      properties.padding ||
      properties.gap ||
      properties.borderColor || {
        sourceType: 'local_rule',
        tokenName: null,
        matchedRuleSelector: null,
        confidence: 0.5
      };

    var similarCount = 1;
    if (primary.matchedRuleSelector && primary.matchedRuleSelector !== 'inline style') {
      var matchedNodes = safeQuerySelectorAll(primary.matchedRuleSelector);
      if (matchedNodes.length > 0) similarCount = matchedNodes.length;
    } else {
      var clsList = getElementClasses(targetEl);
      var tagLow = String(targetEl.tagName || 'div').toLowerCase();
      var simSel = clsList.length > 0 ? tagLow + '.' + cssEscape(clsList[0]) : tagLow;
      var simNodes = safeQuerySelectorAll(simSel);
      if (simNodes.length > 0) similarCount = simNodes.length;
    }

    var elRect = targetEl.getBoundingClientRect ? targetEl.getBoundingClientRect() : null;
    var tagLowStr = String(targetEl.tagName || '').toLowerCase();
    return {
      type: 'thinrule:element-style-result',
      requestId: (msg && msg.requestId) || null,
      route: getRoute(),
      found: true,
      selector: selector,
      tag: tagLowStr,
      tagName: tagLowStr,
      role: (targetEl.getAttribute && targetEl.getAttribute('role')) || '',
      dataSlot: (targetEl.getAttribute && targetEl.getAttribute('data-slot')) || '',
      rect: elRect
        ? {
            x: Math.round(elRect.left),
            y: Math.round(elRect.top),
            width: Math.round(elRect.width),
            height: Math.round(elRect.height)
          }
        : null,
      text: getTextSnippet(targetEl),
      component: reactInfo.component,
      reactComponents: reactInfo.reactComponents,
      styles: styles,
      properties: properties,
      sourceType: primary.sourceType,
      tokenName: primary.tokenName,
      matchedRuleSelector: primary.matchedRuleSelector,
      confidence: primary.confidence,
      similarCount: similarCount
    };
  }

  function removeXrayLayer() {
    var existing =
      typeof document.getElementById === 'function'
        ? document.getElementById(XRAY_LAYER_ID)
        : safeQuerySelector('#' + XRAY_LAYER_ID);
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
  }

  function setXrayHighlight(msg) {
    removeXrayLayer();
    if (!msg || !msg.active) return { active: false, boundCount: 0, unboundCount: 0 };

    var layer = document.createElement('div');
    layer.id = XRAY_LAYER_ID;
    layer.setAttribute('data-thinrule-overlay', 'true');
    if (layer.style) {
      layer.style.position = 'fixed';
      layer.style.inset = '0';
      layer.style.top = '0';
      layer.style.left = '0';
      layer.style.right = '0';
      layer.style.bottom = '0';
      layer.style.pointerEvents = 'none';
      layer.style.zIndex = '2147483645';
    }

    var boundCount = 0;
    var unboundCount = 0;
    var seenNodes = [];

    function appendBox(el, isUnbound, badgeText, showCornerTicks) {
      if (!el || typeof el.getBoundingClientRect !== 'function') return false;
      if (seenNodes.indexOf(el) !== -1) return false;
      var r = el.getBoundingClientRect();
      if (!r || (r.width <= 0 && r.height <= 0)) return false;
      seenNodes.push(el);

      var box = document.createElement('div');
      box.setAttribute('data-thinrule-xray-kind', isUnbound ? 'unbound' : 'bound');
      if (box.style) {
        box.style.position = 'fixed';
        box.style.left = Math.round(r.left) + 'px';
        box.style.top = Math.round(r.top) + 'px';
        box.style.width = Math.max(1, Math.round(r.width)) + 'px';
        box.style.height = Math.max(1, Math.round(r.height)) + 'px';
        box.style.boxSizing = 'border-box';
        box.style.pointerEvents = 'none';
        if (isUnbound) {
          box.style.border = '1px dashed #ef5347';
          box.style.background = 'rgba(239, 83, 71, 0.045)';
        } else {
          box.style.border = '1px solid rgba(255, 255, 255, 0.85)';
          box.style.boxShadow = '0 0 0 1px rgba(20, 20, 22, 0.5)';
          box.style.background = 'rgba(255, 255, 255, 0.03)';
        }
      }

      if (showCornerTicks) {
        /* Crisp + corner registration ticks (Thinrule Visual Code #1) */
        var corners = [
          { top: '-5px', left: '-4px' },
          { top: '-5px', right: '-4px' },
          { bottom: '-5px', left: '-4px' },
          { bottom: '-5px', right: '-4px' }
        ];
        for (var c = 0; c < corners.length; c += 1) {
          var tick = document.createElement('span');
          tick.textContent = '+';
          if (tick.style) {
            tick.style.position = 'absolute';
            if (corners[c].top) tick.style.top = corners[c].top;
            if (corners[c].bottom) tick.style.bottom = corners[c].bottom;
            if (corners[c].left) tick.style.left = corners[c].left;
            if (corners[c].right) tick.style.right = corners[c].right;
            tick.style.font = '600 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace';
            tick.style.color = isUnbound ? '#ef5347' : '#ffffff';
            tick.style.textShadow = '0 1px 2px rgba(0, 0, 0, 0.65)';
            tick.style.pointerEvents = 'none';
          }
          box.appendChild(tick);
        }
      }

      if (badgeText) {
        var badge = document.createElement('span');
        badge.textContent = badgeText;
        if (badge.style) {
          badge.style.position = 'absolute';
          badge.style.top = r.top > 24 ? '-20px' : 'calc(100% + 4px)';
          badge.style.left = '0';
          badge.style.padding = '2px 7px';
          badge.style.borderRadius = '5px';
          badge.style.font = '600 10px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace';
          badge.style.color = '#ffffff';
          badge.style.background = '#141416';
          badge.style.border = isUnbound ? '1px solid #ef5347' : '1px solid rgba(255, 255, 255, 0.32)';
          badge.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.34)';
          badge.style.whiteSpace = 'nowrap';
          badge.style.pointerEvents = 'none';
        }
        box.appendChild(badge);
      }

      layer.appendChild(box);
      return true;
    }

    function isVisibleXrayNode(el) {
      if (!el || typeof el.getBoundingClientRect !== 'function') return false;
      var rect = el.getBoundingClientRect();
      return Boolean(rect && (rect.width > 0 || rect.height > 0));
    }

    var boundSelectors = Array.isArray(msg.boundSelectors) ? msg.boundSelectors : [];
    var boundEls = [];
    var boundSeen = [];
    for (var b = 0; b < boundSelectors.length && boundEls.length < 60; b += 1) {
      var bNodes = safeQuerySelectorAll(boundSelectors[b]);
      for (var bn = 0; bn < bNodes.length && boundEls.length < 60; bn += 1) {
        if (boundSeen.indexOf(bNodes[bn]) === -1 && isVisibleXrayNode(bNodes[bn])) {
          boundSeen.push(bNodes[bn]);
          boundEls.push(bNodes[bn]);
        }
      }
    }
    var bLabelBase = msg.label ? String(msg.label) : '';
    var bBadgeText =
      bLabelBase && boundEls.length > 1 && !/\(\d+\)|\d+\s*nodes/i.test(bLabelBase)
        ? bLabelBase + ' · ' + boundEls.length + ' nodes'
        : bLabelBase;
    for (var bi = 0; bi < boundEls.length; bi += 1) {
      if (appendBox(boundEls[bi], false, boundCount === 0 ? bBadgeText : '', boundCount < 4)) {
        boundCount += 1;
      }
    }

    var unboundSelectors = Array.isArray(msg.unboundSelectors) ? msg.unboundSelectors : [];
    var unboundEls = [];
    var unboundSeen = [];
    for (var u = 0; u < unboundSelectors.length && unboundEls.length < 40; u += 1) {
      var uNodes = safeQuerySelectorAll(unboundSelectors[u]);
      for (var un = 0; un < uNodes.length && unboundEls.length < 40; un += 1) {
        if (unboundSeen.indexOf(uNodes[un]) === -1 && boundSeen.indexOf(uNodes[un]) === -1 && isVisibleXrayNode(uNodes[un])) {
          unboundSeen.push(uNodes[un]);
          unboundEls.push(uNodes[un]);
        }
      }
    }
    var uBase = String(msg.unboundLabel || 'Unbound');
    var uBadgeText =
      unboundEls.length > 1 && !/\(\d+\)|\d+\s*nodes/i.test(uBase)
        ? uBase + ' · ' + unboundEls.length + ' nodes'
        : uBase;
    for (var ui = 0; ui < unboundEls.length; ui += 1) {
      if (appendBox(unboundEls[ui], true, unboundCount === 0 ? uBadgeText : '', unboundCount === 0)) {
        unboundCount += 1;
      }
    }

    var host = document.documentElement || document.body;
    if (host && typeof host.appendChild === 'function') {
      host.appendChild(layer);
    }
    return { active: true, boundCount: boundCount, unboundCount: unboundCount };
  }

  /* =========================================================================
   * LAYER A2: CROSS-ORIGIN REGION INSPECT, SCREENSHOT & SCROLL SYNC (MIT)
   * ========================================================================= */
  function clamp01(v) {
    var n = Number(v);
    if (!isFinite(n)) return 0.5;
    return n < 0 ? 0 : n > 1 ? 1 : n;
  }

  function isThinruleInternalEl(el) {
    var cur = el;
    while (cur && cur.nodeType === 1) {
      if (
        cur === overlayHost ||
        cur.id === XRAY_LAYER_ID ||
        cur.id === DRAFT_STYLE_ID ||
        (cur.getAttribute && cur.getAttribute('data-thinrule-overlay') === 'true')
      ) {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function elementFromPointNonThinrule(x, y) {
    if (typeof document.elementsFromPoint === 'function') {
      try {
        var list = document.elementsFromPoint(x, y) || [];
        for (var i = 0; i < list.length; i += 1) {
          var item = list[i];
          if (item && item.nodeType === 1 && !isThinruleInternalEl(item)) {
            return item;
          }
        }
      } catch (_) {
        /* ignore */
      }
    }
    if (typeof document.elementFromPoint === 'function') {
      var xray = typeof document.getElementById === 'function' ? document.getElementById(XRAY_LAYER_ID) : null;
      var ovDisp = overlayHost && overlayHost.style ? overlayHost.style.display : '';
      var xrDisp = xray && xray.style ? xray.style.display : '';
      try {
        var hit = document.elementFromPoint(x, y);
        if (hit && isThinruleInternalEl(hit)) {
          if (overlayHost && overlayHost.style) overlayHost.style.display = 'none';
          if (xray && xray.style) xray.style.display = 'none';
          hit = document.elementFromPoint(x, y);
        }
        return hit && hit.nodeType === 1 && !isThinruleInternalEl(hit) ? hit : null;
      } catch (_) {
        return null;
      } finally {
        if (overlayHost && overlayHost.style) overlayHost.style.display = ovDisp;
        if (xray && xray.style) xray.style.display = xrDisp;
      }
    }
    return null;
  }

  function closestMatch(el, selectorList) {
    if (!el || el.nodeType !== 1) return null;
    if (typeof el.closest === 'function') {
      try {
        return el.closest(selectorList);
      } catch (_) {
        /* fall through */
      }
    }
    var cur = el;
    while (cur && cur.nodeType === 1) {
      if (elMatchesSelector(cur, selectorList)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function resolveSemanticTarget(el) {
    if (!el || isThinruleInternalEl(el)) return null;
    var primary = closestMatch(
      el,
      '[data-review-key], button, a, input, select, textarea, [role="tab"], [role="button"], [role="menuitem"]'
    );
    if (primary && !isThinruleInternalEl(primary)) return primary;
    var secondary = closestMatch(el, 'th, td, tr, h1, h2, h3, label, [role="alert"]');
    if (secondary && !isThinruleInternalEl(secondary)) return secondary;
    var slotEl = closestMatch(el, '[data-slot]:not([data-slot="sidebar-inset"]):not([data-slot="sidebar-wrapper"])');
    if (slotEl && !isThinruleInternalEl(slotEl)) return slotEl;
    return el;
  }

  function formatTargetLabel(target) {
    if (!target || target.nodeType !== 1) return null;
    var reviewKey = (target.getAttribute && target.getAttribute('data-review-key')) || '';
    var slot = (target.getAttribute && target.getAttribute('data-slot')) || '';
    var aria = (target.getAttribute && target.getAttribute('aria-label')) || '';
    var rawText = target.textContent || (target.getAttribute && target.getAttribute('placeholder')) || '';
    var txt = String(rawText).trim().replace(/\s+/g, ' ').slice(0, 40);
    var tag = String(target.tagName || 'div').toLowerCase();
    if (reviewKey) return reviewKey + (txt ? ' \u00B7 ' + txt : '');
    if (tag === 'button' || tag === 'a' || tag === 'input' || (target.getAttribute && target.getAttribute('role') === 'tab')) {
      var label = txt || aria;
      return label ? '<' + tag + '> "' + label + '"' : '<' + tag + '>';
    }
    if (slot && slot !== 'sidebar-inset' && slot !== 'sidebar-wrapper') {
      return slot + (txt ? ' \u00B7 ' + txt : '');
    }
    if (aria) return '<' + tag + '> "' + aria + '"';
    if (txt) return '<' + tag + '> "' + txt + '"';
    return '<' + tag + '>';
  }

  function cleanTabText(el) {
    if (!el) return '';
    return String(el.textContent || (el.getAttribute && el.getAttribute('aria-label')) || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40);
  }

  function detectViewState(el) {
    if (!el || el.nodeType !== 1) return '';
    var dlg = closestMatch(el, '[role="dialog"], [role="alertdialog"]');
    if (dlg) {
      var heading = dlg.querySelector
        ? dlg.querySelector('h1, h2, h3, [data-slot="dialog-title"], [data-slot="sheet-title"]')
        : null;
      var title = String((heading && heading.textContent) || '').replace(/\s+/g, ' ').trim().slice(0, 48);
      return 'dialog:' + (title || 'open');
    }
    var panelTabs = [];
    var cur = closestMatch(el, '[role="tabpanel"]');
    while (cur) {
      var lblId = cur.getAttribute && cur.getAttribute('aria-labelledby');
      var label = '';
      if (lblId && typeof document.getElementById === 'function') {
        label = cleanTabText(document.getElementById(lblId));
      }
      if (label) panelTabs.unshift(label);
      cur = cur.parentElement ? closestMatch(cur.parentElement, '[role="tabpanel"]') : null;
    }
    if (panelTabs.length > 0) {
      return 'tab:' + panelTabs.join('>');
    }
    var inChrome = Boolean(closestMatch(el, '[data-slot="sidebar"], nav, aside, header'));
    var mainEl = !inChrome ? closestMatch(el, 'main, #main-content, [data-slot="sidebar-inset"]') : null;
    if (mainEl && typeof mainEl.querySelectorAll === 'function') {
      var tabNodes = mainEl.querySelectorAll('[role="tab"][aria-selected="true"], [role="tab"][data-state="active"]');
      var mainTabs = [];
      for (var i = 0; i < tabNodes.length; i += 1) {
        var lbl = cleanTabText(tabNodes[i]);
        if (lbl) mainTabs.push(lbl);
      }
      if (mainTabs.length > 0) {
        return 'tab:' + mainTabs.join('>');
      }
    }
    return '';
  }

  function cleanAnchorText(node, maxLen) {
    if (!node) return '';
    var raw =
      node.textContent ||
      (node.getAttribute && (node.getAttribute('placeholder') || node.getAttribute('aria-label'))) ||
      '';
    return String(raw).replace(/\s+/g, ' ').trim().slice(0, maxLen || 100);
  }

  function buildDomAnchor(el, midX, midY) {
    if (!el || el.nodeType !== 1) return null;
    var stableAttrs = ['data-review-key', 'data-row-id', 'data-item-id', 'data-record-id', 'data-tour', 'data-testid', 'name'];
    var selector = '';
    for (var i = 0; i < stableAttrs.length; i += 1) {
      var attr = stableAttrs[i];
      var val = el.getAttribute && el.getAttribute(attr);
      if (val) {
        selector = '[' + attr + '="' + attrEscape(val) + '"]';
        break;
      }
    }
    if (!selector && el.id && !/^(?:radix-|:r)/.test(el.id)) {
      selector = '#' + cssEscape(el.id);
    }
    var tag = String(el.tagName || 'div').toLowerCase();
    var role = (el.getAttribute && el.getAttribute('role')) || '';
    if (!selector) {
      var row = closestMatch(el, '[data-row-id],[data-item-id],[data-record-id],tr,[role="row"]');
      var slot = (el.getAttribute && el.getAttribute('data-slot')) || '';
      var prefix = '';
      if (row) {
        for (var r = 0; r < stableAttrs.length; r += 1) {
          var rVal = row.getAttribute && row.getAttribute(stableAttrs[r]);
          if (rVal) {
            prefix = '[' + stableAttrs[r] + '="' + attrEscape(rVal) + '"] ';
            break;
          }
        }
      }
      var clsList = getElementClasses(el);
      var clsParts = '';
      var kept = [];
      for (var c = 0; c < clsList.length && kept.length < 2; c += 1) {
        var cls = clsList[c];
        if (cls && /^[a-zA-Z_-][\w-]{1,40}$/.test(cls) && !/^(?:active|selected|open|hover|focus|hidden|is-)/.test(cls)) {
          kept.push('.' + cssEscape(cls));
        }
      }
      clsParts = kept.join('');
      selector =
        prefix +
        tag +
        (slot ? '[data-slot="' + attrEscape(slot) + '"]' : role ? '[role="' + attrEscape(role) + '"]' : clsParts);
    }
    var rowEl = closestMatch(el, '[data-row-id],[data-item-id],[data-record-id],tr,[role="row"],li');
    var rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
    var relX = rect.width > 0 ? Math.max(0, Math.min(1, (midX - rect.left) / rect.width)) : 0.5;
    var relY = rect.height > 0 ? Math.max(0, Math.min(1, (midY - rect.top) / rect.height)) : 0.5;
    return {
      selector: selector.slice(0, 240),
      text: cleanAnchorText(el, 110),
      rowText: rowEl ? cleanAnchorText(rowEl, 110) : '',
      tag: tag,
      role: role,
      relX: Math.round(relX * 1000) / 1000,
      relY: Math.round(relY * 1000) / 1000
    };
  }

  function compactColorString(raw) {
    var s = String(raw || '').trim();
    if (!s || s === 'transparent' || s === 'rgba(0, 0, 0, 0)') return '';
    var p = parseColor(s);
    if (p) return p.canonical;
    return s.slice(0, 64);
  }

  function buildElementDiagnostics(el) {
    if (!el || el.nodeType !== 1) return null;
    try {
      var cs = readComputedStyleSafe(el);
      var r = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : { width: 0, height: 0 };
      var reactInfo = extractReactComponentInfo(el);
      var tag = String(el.tagName || '').toLowerCase();
      var role = String((el.getAttribute && el.getAttribute('role')) || '').trim();
      var dataSlot = String((el.getAttribute && el.getAttribute('data-slot')) || '').trim();
      var dataTestId = String((el.getAttribute && el.getAttribute('data-testid')) || '').trim();
      var reviewKey = String((el.getAttribute && el.getAttribute('data-review-key')) || '').trim();
      var classes = getElementClasses(el).join(' ').slice(0, 220);

      var styles = {};
      if (cs) {
        var disp = readComputedProp(cs, 'display');
        if (disp && disp !== 'block' && disp !== 'inline') styles.display = disp;
        var flexDir = readComputedProp(cs, 'flex-direction');
        if (disp.indexOf('flex') !== -1 && flexDir && flexDir !== 'row') styles.flexDirection = flexDir;
        var gap = readComputedProp(cs, 'gap');
        if (gap && gap !== 'normal' && gap !== '0px') styles.gap = gap;
        var pad = readComputedProp(cs, 'padding');
        if (pad && pad !== '0px') styles.padding = pad;
        var mar = readComputedProp(cs, 'margin');
        if (mar && mar !== '0px') styles.margin = mar;
        var fontFam = readComputedProp(cs, 'font-family');
        var primaryFont = String(fontFam || '').split(',')[0].replace(/^["']|["']$/g, '').trim();
        if (primaryFont) styles.fontFamily = primaryFont.slice(0, 60);
        var fz = readComputedProp(cs, 'font-size');
        if (fz) styles.fontSize = fz;
        var fw = readComputedProp(cs, 'font-weight');
        if (fw && fw !== '400') styles.fontWeight = fw;
        var lh = readComputedProp(cs, 'line-height');
        if (lh && lh !== 'normal') styles.lineHeight = lh;
        var ls = readComputedProp(cs, 'letter-spacing');
        if (ls && ls !== 'normal' && ls !== '0px') styles.letterSpacing = ls;
        var col = compactColorString(readComputedProp(cs, 'color'));
        if (col) styles.color = col;
        var bg = compactColorString(readComputedProp(cs, 'background-color'));
        if (bg) styles.backgroundColor = bg;
        var btw = readComputedProp(cs, 'border-top-width');
        var bbw = readComputedProp(cs, 'border-bottom-width');
        if ((btw && btw !== '0px') || (bbw && bbw !== '0px')) {
          var bc = compactColorString(readComputedProp(cs, 'border-top-color') || readComputedProp(cs, 'border-bottom-color'));
          if (bc) styles.borderColor = bc;
        }
        var br = readComputedProp(cs, 'border-radius');
        if (br && br !== '0px') styles.borderRadius = br;
        var bs = readComputedProp(cs, 'box-shadow');
        if (bs && bs !== 'none') styles.boxShadow = String(bs).slice(0, 96);
      }

      var out = {};
      if (tag) out.tag = tag;
      if (role) out.role = role;
      if (dataSlot) out.dataSlot = dataSlot;
      if (dataTestId) out.dataTestId = dataTestId;
      if (reviewKey) out.reviewKey = reviewKey;
      if (classes) out.classes = classes;
      out.rect = { w: Math.max(0, Math.round(r.width || 0)), h: Math.max(0, Math.round(r.height || 0)) };
      if (reactInfo.reactComponents.length > 0) out.reactComponents = reactInfo.reactComponents;
      if (reactInfo.debugSource) out.debugSource = reactInfo.debugSource;
      if (Object.keys(styles).length > 0) out.styles = styles;
      return out;
    } catch (_) {
      return null;
    }
  }

  function inspectRegion(msg) {
    var vw = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 1440;
    var vh = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 900;
    var nx1 = clamp01(msg && msg.normX1 !== undefined ? msg.normX1 : 0.5);
    var ny1 = clamp01(msg && msg.normY1 !== undefined ? msg.normY1 : 0.5);
    var nx2 = clamp01(msg && msg.normX2 !== undefined ? msg.normX2 : nx1);
    var ny2 = clamp01(msg && msg.normY2 !== undefined ? msg.normY2 : ny1);
    var ix1 = Math.min(nx1, nx2) * vw;
    var iy1 = Math.min(ny1, ny2) * vh;
    var ix2 = Math.max(nx1, nx2) * vw;
    var iy2 = Math.max(ny1, ny2) * vh;
    var midX = (ix1 + ix2) / 2;
    var midY = (iy1 + iy2) / 2;
    var boxW = ix2 - ix1;
    var boxH = iy2 - iy1;
    var scrollY = Math.round(window.scrollY || (document.documentElement && document.documentElement.scrollTop) || 0);

    var chosenEl = null;
    if ((msg && msg.isDragRect) || boxW > 8 || boxH > 8) {
      var candidates = safeQuerySelectorAll(
        '[data-review-key], button, a, input, select, textarea, [role="tab"], [role="button"], [role="menuitem"]'
      );
      var bestScore = 0;
      for (var i = 0; i < candidates.length; i += 1) {
        var cand = candidates[i];
        if (!cand || isThinruleInternalEl(cand) || typeof cand.getBoundingClientRect !== 'function') continue;
        var cr = cand.getBoundingClientRect();
        if (!cr || cr.width < 4 || cr.height < 4) continue;
        var cs = readComputedStyleSafe(cand);
        if (cs) {
          var disp = readComputedProp(cs, 'display');
          var vis = readComputedProp(cs, 'visibility');
          var op = readComputedProp(cs, 'opacity');
          if (disp === 'none' || vis === 'hidden' || op === '0') continue;
        }
        var crRight = cr.right !== undefined ? cr.right : cr.left + cr.width;
        var crBottom = cr.bottom !== undefined ? cr.bottom : cr.top + cr.height;
        var ox = Math.max(0, Math.min(ix2, crRight) - Math.max(ix1, cr.left));
        var oy = Math.max(0, Math.min(iy2, crBottom) - Math.max(iy1, cr.top));
        var overlapArea = ox * oy;
        if (overlapArea <= 0) continue;
        var candArea = Math.max(1, cr.width * cr.height);
        var boxArea = Math.max(1, boxW * boxH);
        var coverageOfCand = overlapArea / candArea;
        var coverageOfBox = overlapArea / boxArea;
        var score = coverageOfCand * 0.7 + coverageOfBox * 0.3;
        if (score > bestScore && coverageOfCand >= 0.35) {
          bestScore = score;
          chosenEl = cand;
        }
      }
    }

    if (!chosenEl) {
      var pointEl = elementFromPointNonThinrule(midX, midY);
      chosenEl = resolveSemanticTarget(pointEl);
    }

    if (!chosenEl) {
      return {
        type: 'thinrule:inspect-region-result',
        requestId: (msg && msg.requestId) || null,
        purpose: (msg && msg.purpose) || 'pin',
        label: null,
        viewState: '',
        domAnchor: null,
        elementDiagnostics: null,
        scrollY: scrollY
      };
    }

    return {
      type: 'thinrule:inspect-region-result',
      requestId: (msg && msg.requestId) || null,
      purpose: (msg && msg.purpose) || 'pin',
      label: formatTargetLabel(chosenEl),
      viewState: detectViewState(chosenEl),
      domAnchor: buildDomAnchor(chosenEl, midX, midY),
      elementDiagnostics: buildElementDiagnostics(chosenEl),
      scrollY: scrollY
    };
  }

  function collectSameOriginCssText() {
    var chunks = [];
    var sheets = document.styleSheets || [];
    for (var s = 0; s < sheets.length; s += 1) {
      var sheet = sheets[s];
      if (!sheet) continue;
      if (sheet.ownerNode && sheet.ownerNode.id === DRAFT_STYLE_ID) continue;
      try {
        var rules = sheet.cssRules || sheet.rules;
        if (!rules) continue;
        for (var r = 0; r < rules.length; r += 1) {
          var rule = rules[r];
          if (!rule) continue;
          if ((typeof CSSRule !== 'undefined' && rule.type === CSSRule.FONT_FACE_RULE) || rule.type === 5) continue;
          if (rule.cssText) chunks.push(rule.cssText);
        }
      } catch (_) {
        /* Skip cross-origin stylesheets */
      }
    }
    return (
      chunks.join('\n').replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]+))\s*\)/gi, function (match, dq, sq, bare) {
        var val = String(dq != null ? dq : sq != null ? sq : bare != null ? bare : '').trim();
        return /^(?:data:|#)/i.test(val) ? match : 'none';
      }) +
      '\n*, *::before, *::after { animation: none !important; transition: none !important; }\n'
    );
  }

  function stripUnsafeCloneNodesAndAttrs(root) {
    if (!root) return;
    if (typeof root.querySelectorAll === 'function') {
      var removeSelectors = '[data-thinrule-overlay], #' + XRAY_LAYER_ID + ', #' + DRAFT_STYLE_ID + ', script, link, noscript, iframe, style';
      var badNodes = root.querySelectorAll(removeSelectors);
      for (var i = 0; i < badNodes.length; i += 1) {
        if (badNodes[i] && badNodes[i].parentNode) {
          badNodes[i].parentNode.removeChild(badNodes[i]);
        }
      }
    }
    var walk = [root];
    while (walk.length > 0) {
      var node = walk.pop();
      if (!node || node.nodeType !== 1) continue;
      if (node.attributes) {
        var toRemove = [];
        for (var a = 0; a < node.attributes.length; a += 1) {
          var attr = node.attributes[a];
          if (!attr || !attr.name) continue;
          var lowerName = attr.name.toLowerCase();
          if (lowerName.indexOf('on') === 0) {
            toRemove.push(attr.name);
          } else if (
            (lowerName === 'href' || lowerName === 'src' || lowerName === 'xlink:href') &&
            /^\s*javascript:/i.test(String(attr.value || ''))
          ) {
            toRemove.push(attr.name);
          }
        }
        for (var rm = 0; rm < toRemove.length; rm += 1) {
          node.removeAttribute(toRemove[rm]);
        }
      }
      var ch = node.children || [];
      for (var c = 0; c < ch.length; c += 1) {
        walk.push(ch[c]);
      }
    }
  }

  function drawShotHighlightOnCanvas(ctx, selX, selY, selW, selH, isDragRect, scaleX, scaleY) {
    ctx.save();
    ctx.scale(scaleX, scaleY);
    if (isDragRect && selW > 4 && selH > 4) {
      ctx.fillStyle = 'rgba(234, 88, 12, 0.12)';
      ctx.fillRect(selX, selY, selW, selH);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.strokeRect(selX, selY, selW, selH);
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(selX, selY, selW, selH);
    } else {
      ctx.beginPath();
      ctx.arc(selX, selY, 18, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(234, 88, 12, 0.24)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(selX, selY, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ea580c';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
    ctx.restore();
  }

  function captureViewportShot(msg) {
    var reqId = (msg && msg.requestId) || null;
    var vw = Math.max(320, window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 1440);
    var vh = Math.max(240, window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 900);
    var nx1 = clamp01(msg && msg.normX1 !== undefined ? msg.normX1 : 0.5);
    var ny1 = clamp01(msg && msg.normY1 !== undefined ? msg.normY1 : 0.5);
    var nx2 = clamp01(msg && msg.normX2 !== undefined ? msg.normX2 : nx1);
    var ny2 = clamp01(msg && msg.normY2 !== undefined ? msg.normY2 : ny1);
    var isDragRect = Boolean(msg && msg.isDragRect);
    var selX = Math.min(nx1, nx2) * vw;
    var selY = Math.min(ny1, ny2) * vh;
    var selW = isDragRect ? Math.abs(nx2 - nx1) * vw : 0;
    var selH = isDragRect ? Math.abs(ny2 - ny1) * vh : 0;

    if (!document.documentElement || !document.body || typeof document.documentElement.cloneNode !== 'function') {
      postToParent({ type: 'thinrule:capture-shot-result', requestId: reqId, ok: false, error: 'Document unavailable' });
      return;
    }

    var svg = '';
    var bgFill = '#FAF8F4';
    try {
      var cssText = collectSameOriginCssText();
      var origBody = document.body;
      var clonedHtml = document.documentElement.cloneNode(true);
      var clonedBody = clonedHtml.querySelector ? clonedHtml.querySelector('body') : null;
      if (!clonedBody) {
        postToParent({ type: 'thinrule:capture-shot-result', requestId: reqId, ok: false, error: 'Body missing' });
        return;
      }
      var clonedHead = clonedHtml.querySelector ? clonedHtml.querySelector('head') : null;
      if (clonedHead && clonedHead.parentNode) clonedHead.parentNode.removeChild(clonedHead);

      /* Inline form state before node removals */
      var origInputs = origBody.querySelectorAll('input, textarea, select');
      var cloneInputs = clonedBody.querySelectorAll('input, textarea, select');
      for (var i = 0; i < Math.min(origInputs.length, cloneInputs.length); i += 1) {
        var oInp = origInputs[i];
        var cInp = cloneInputs[i];
        var inpTag = oInp.tagName;
        if (inpTag === 'TEXTAREA') {
          cInp.textContent = oInp.value;
        } else if (inpTag === 'SELECT') {
          var cOpts = cInp.querySelectorAll('option');
          for (var optIdx = 0; optIdx < oInp.options.length; optIdx += 1) {
            if (cOpts[optIdx]) {
              if (oInp.options[optIdx].selected) cOpts[optIdx].setAttribute('selected', 'selected');
              else cOpts[optIdx].removeAttribute('selected');
            }
          }
        } else if (inpTag === 'INPUT') {
          if (oInp.type === 'checkbox' || oInp.type === 'radio') {
            if (oInp.checked) cInp.setAttribute('checked', 'checked');
            else cInp.removeAttribute('checked');
          } else if (oInp.type !== 'password') {
            cInp.setAttribute('value', oInp.value);
          }
        }
      }

      /* Inline same-origin loaded <img> elements BEFORE replacing <canvas> elements to keep 1:1 indices */
      var origImgs = origBody.querySelectorAll('img');
      var cloneImgs = clonedBody.querySelectorAll('img');
      for (var imgIdx = 0; imgIdx < Math.min(origImgs.length, cloneImgs.length); imgIdx += 1) {
        var oImg = origImgs[imgIdx];
        var cImg = cloneImgs[imgIdx];
        var imgSrc = cImg.getAttribute('src') || '';
        if (!imgSrc || imgSrc.indexOf('data:') === 0) continue;
        try {
          if (oImg.complete && oImg.naturalWidth > 0 && oImg.naturalHeight > 0) {
            var tmpImgCanvas = document.createElement('canvas');
            var iw = Math.min(oImg.naturalWidth, 1200);
            var ih = Math.round((oImg.naturalHeight / oImg.naturalWidth) * iw);
            tmpImgCanvas.width = Math.max(1, iw);
            tmpImgCanvas.height = Math.max(1, ih);
            var tctx = tmpImgCanvas.getContext('2d');
            tctx.drawImage(oImg, 0, 0, tmpImgCanvas.width, tmpImgCanvas.height);
            cImg.setAttribute('src', tmpImgCanvas.toDataURL('image/png'));
          } else {
            cImg.removeAttribute('src');
          }
        } catch (_) {
          cImg.removeAttribute('src');
        }
      }

      /* Preserve position:fixed & inner scroll offsets BEFORE replacing <canvas> / removing nodes */
      var origEls = origBody.querySelectorAll('*');
      var cloneEls = clonedBody.querySelectorAll('*');
      for (var elIdx = 0; elIdx < Math.min(origEls.length, cloneEls.length); elIdx += 1) {
        var oEl = origEls[elIdx];
        var cEl = cloneEls[elIdx];
        if (!oEl || !cEl || oEl.tagName === 'SCRIPT' || oEl.tagName === 'STYLE') continue;
        var elCs = readComputedStyleSafe(oEl);
        if (elCs && readComputedProp(elCs, 'position') === 'fixed') {
          var fr = oEl.getBoundingClientRect();
          cEl.style.position = 'fixed';
          cEl.style.top = Math.round(fr.top) + 'px';
          cEl.style.left = Math.round(fr.left) + 'px';
          cEl.style.width = Math.round(fr.width) + 'px';
          cEl.style.height = Math.round(fr.height) + 'px';
          cEl.style.right = 'auto';
          cEl.style.bottom = 'auto';
          cEl.style.margin = '0';
        }
        if ((oEl.scrollTop > 0 || oEl.scrollLeft > 0) && oEl !== origBody) {
          cEl.style.overflow = 'hidden';
          var st = Math.round(oEl.scrollTop);
          var sl = Math.round(oEl.scrollLeft);
          var children = cEl.children || [];
          for (var chIdx = 0; chIdx < children.length; chIdx += 1) {
            var child = children[chIdx];
            var childPos = child.style && child.style.position;
            if (childPos === 'fixed') continue;
            if (child.style && (!childPos || childPos === 'static')) child.style.position = 'relative';
            if (st > 0 && child.style) child.style.top = 'calc(' + (child.style.top || '0px') + ' - ' + st + 'px)';
            if (sl > 0 && child.style) child.style.left = 'calc(' + (child.style.left || '0px') + ' - ' + sl + 'px)';
          }
        }
      }

      /* Replace live <canvas> elements with data-URL <img> */
      var origCanvases = origBody.querySelectorAll('canvas');
      var cloneCanvases = clonedBody.querySelectorAll('canvas');
      for (var cIdx = 0; cIdx < Math.min(origCanvases.length, cloneCanvases.length); cIdx += 1) {
        var oCan = origCanvases[cIdx];
        var cCan = cloneCanvases[cIdx];
        try {
          var canRect = oCan.getBoundingClientRect();
          var canData = oCan.toDataURL('image/png');
          var canImg = document.createElement('img');
          canImg.setAttribute('src', canData);
          canImg.setAttribute('style', cCan.getAttribute('style') || '');
          canImg.style.width = Math.round(canRect.width) + 'px';
          canImg.style.height = Math.round(canRect.height) + 'px';
          var canCs = readComputedStyleSafe(oCan);
          canImg.style.display = (canCs && readComputedProp(canCs, 'display')) || 'block';
          if (cCan.parentNode) cCan.parentNode.replaceChild(canImg, cCan);
        } catch (_) {
          /* ignore tainted canvas */
        }
      }

      /* Strip unsafe nodes (script, link, noscript, iframe, style, Thinrule overlays) and on* attributes */
      stripUnsafeCloneNodesAndAttrs(clonedHtml);

      var scrollX = Math.round(window.scrollX || (document.documentElement && document.documentElement.scrollLeft) || 0);
      var scrollY = Math.round(window.scrollY || (document.documentElement && document.documentElement.scrollTop) || 0);
      var bodyCs = readComputedStyleSafe(origBody);
      var htmlCs = readComputedStyleSafe(document.documentElement);
      var bodyBg = bodyCs ? readComputedProp(bodyCs, 'background-color') : '';
      var htmlBg = htmlCs ? readComputedProp(htmlCs, 'background-color') : '';
      bgFill =
        bodyBg && bodyBg !== 'rgba(0, 0, 0, 0)' && bodyBg !== 'transparent'
          ? bodyBg
          : htmlBg && htmlBg !== 'rgba(0, 0, 0, 0)' && htmlBg !== 'transparent'
            ? htmlBg
            : '#FAF8F4';

      clonedHtml.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
      if (clonedHtml.style) {
        clonedHtml.style.width = vw + 'px';
        clonedHtml.style.height = vh + 'px';
        clonedHtml.style.margin = '0';
        clonedHtml.style.padding = '0';
        clonedHtml.style.overflow = 'hidden';
        clonedHtml.style.position = 'relative';
        clonedHtml.style.transform = 'translate(0px, 0px)';
      }
      if (clonedBody.style) {
        clonedBody.style.margin = '0';
        clonedBody.style.width = vw + 'px';
        clonedBody.style.minHeight = vh + 'px';
        if (scrollY > 0 || scrollX > 0) {
          clonedBody.style.position = 'relative';
          clonedBody.style.top = -scrollY + 'px';
          clonedBody.style.left = -scrollX + 'px';
        }
      }

      var styleEl = document.createElement('style');
      styleEl.textContent = cssText;
      clonedHtml.insertBefore(styleEl, clonedBody);

      if (typeof XMLSerializer === 'undefined') {
        throw new Error('XMLSerializer unavailable');
      }
      var serialized = new XMLSerializer().serializeToString(clonedHtml);
      svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        vw +
        '" height="' +
        vh +
        '" viewBox="0 0 ' +
        vw +
        ' ' +
        vh +
        '"><foreignObject x="0" y="0" width="' +
        vw +
        '" height="' +
        vh +
        '">' +
        serialized +
        '</foreignObject></svg>';
    } catch (buildErr) {
      postToParent({
        type: 'thinrule:capture-shot-result',
        requestId: reqId,
        ok: false,
        error: String((buildErr && buildErr.message) || buildErr || 'Capture failed')
      });
      return;
    }

    function sendFallbackSvg() {
      postToParent({
        type: 'thinrule:capture-shot-result',
        requestId: reqId,
        ok: false,
        fallbackSvg: svg,
        vw: vw,
        vh: vh,
        bgFill: bgFill,
        selX: selX,
        selY: selY,
        selW: selW,
        selH: selH,
        isDragRect: isDragRect
      });
    }

    if (typeof Image !== 'function') {
      sendFallbackSvg();
      return;
    }

    var settled = false;
    var timer =
      typeof setTimeout === 'function'
        ? setTimeout(function () {
            if (settled) return;
            settled = true;
            sendFallbackSvg();
          }, 1500)
        : null;

    var img = new Image();
    img.onload = function () {
      if (settled) return;
      settled = true;
      if (timer && typeof clearTimeout === 'function') clearTimeout(timer);
      try {
        var targetDpr =
          typeof window !== 'undefined' && Number(window.devicePixelRatio) > 0
            ? Math.min(2, Math.max(1, Number(window.devicePixelRatio)))
            : 2;
        var outScale = Math.min(targetDpr, 2880 / vw);
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(320, Math.round(vw * outScale));
        canvas.height = Math.max(200, Math.round(vh * outScale));
        var ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = bgFill;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        drawShotHighlightOnCanvas(ctx, selX, selY, selW, selH, isDragRect, outScale, outScale);
        var mime = 'image/webp';
        var dataUrl = canvas.toDataURL('image/webp', 0.92);
        if (!dataUrl || dataUrl.indexOf('data:image/webp') !== 0 || dataUrl.length < 64) {
          mime = 'image/png';
          dataUrl = canvas.toDataURL('image/png');
        }
        if (!dataUrl || dataUrl.indexOf('data:image/') !== 0 || dataUrl.length < 64) {
          sendFallbackSvg();
          return;
        }
        postToParent({
          type: 'thinrule:capture-shot-result',
          requestId: reqId,
          ok: true,
          mime: mime,
          dataUrl: dataUrl,
          width: canvas.width,
          height: canvas.height
        });
      } catch (_) {
        sendFallbackSvg();
      }
    };
    img.onerror = function () {
      if (settled) return;
      settled = true;
      if (timer && typeof clearTimeout === 'function') clearTimeout(timer);
      sendFallbackSvg();
    };
    try {
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    } catch (_) {
      if (!settled) {
        settled = true;
        if (timer && typeof clearTimeout === 'function') clearTimeout(timer);
        sendFallbackSvg();
      }
    }
  }

  var scrollRafId = 0;
  function notifyScroll() {
    if (!boardOrigin || scrollRafId) return;
    var postScroll = function () {
      scrollRafId = 0;
      postToParent({
        type: 'thinrule:scroll',
        scrollY: Math.round(window.scrollY || (document.documentElement && document.documentElement.scrollTop) || 0),
        scrollX: Math.round(window.scrollX || (document.documentElement && document.documentElement.scrollLeft) || 0)
      });
    };
    if (typeof window.requestAnimationFrame === 'function') {
      scrollRafId = window.requestAnimationFrame(postScroll);
    } else if (typeof setTimeout === 'function') {
      scrollRafId = setTimeout(postScroll, 16);
    } else {
      postScroll();
    }
  }

  var extensionMessageHandlers = Object.create(null);

  function registerMessageHandler(type, handler) {
    if (typeof type !== 'string' || !type || typeof handler !== 'function') return false;
    extensionMessageHandlers[type] = handler;
    return true;
  }

  /* =======================================================================
     CROSS-ORIGIN INLINE TEXT EDIT (E MODE), CONTEXT MENU & DRAFT OVERLAYS
     ======================================================================= */
  var textEditMode = false;
  var activeTextEdit = null;
  var hoveredEditEl = null;
  var lastContextMenuEl = null;
  var activeTextEditsList = [];
  var textEditObserver = null;
  var textEditDebounceTimer = null;

  function ensureBridgeTextEditStyle() {
    if (!document || !document.head || typeof document.getElementById !== 'function') return;
    if (document.getElementById('tr-text-edit-style')) return;
    var st = document.createElement('style');
    st.id = 'tr-text-edit-style';
    st.textContent = [
      'html[data-tr-edit-mode="1"] body, html[data-tr-edit-mode="1"] body * { cursor: text !important; }',
      'html[data-tr-edit-mode="1"] [data-tr-edit-hover="1"] { outline: 1.5px dashed #3b82f6 !important; outline-offset: 2px !important; border-radius: 3px !important; }',
      '[data-tr-editing="1"], [data-tr-live-editor="1"] { outline: 2px solid #2563eb !important; outline-offset: 2px !important; border-radius: 3px !important; caret-color: currentColor !important; min-width: 8px !important; }',
      '[data-tr-editing="1"] [data-tr-live-editor="1"] { outline: none !important; }',
      '[data-tr-text-edited="1"] { text-decoration-line: underline !important; text-decoration-style: dotted !important; text-decoration-color: rgba(59, 130, 246, 0.78) !important; text-underline-offset: 3px !important; text-decoration-thickness: 1.5px !important; }'
    ].join('\n');
    document.head.appendChild(st);
  }

  function clearEditHover() {
    if (hoveredEditEl) {
      try {
        hoveredEditEl.removeAttribute('data-tr-edit-hover');
      } catch (_) {}
      hoveredEditEl = null;
    }
  }

  function findPrimaryDirectTextNode(el) {
    if (!el || !el.childNodes) return null;
    var best = null;
    var bestLen = 0;
    for (var i = 0; i < el.childNodes.length; i += 1) {
      var child = el.childNodes[i];
      if (child && child.nodeType === 3) {
        var len = String(child.nodeValue || '').trim().length;
        if (len > bestLen) {
          best = child;
          bestLen = len;
        }
      }
    }
    return best;
  }

  function resolveEditableTextTarget(rawEl) {
    if (!rawEl || !document || !document.body) return null;
    var el = rawEl.nodeType === 1 ? rawEl : rawEl.parentElement;
    if (!el || el === document.body || el === document.documentElement) return null;
    if (el.closest && el.closest('svg')) {
      el = el.closest('svg').parentElement;
    }
    if (!el || el === document.body || el === document.documentElement) return null;

    var tag0 = String(el.tagName || '').toLowerCase();
    if ((tag0 === 'input' || tag0 === 'textarea') && el.getAttribute && el.getAttribute('placeholder')) {
      var ph = String(el.getAttribute('placeholder') || '');
      return {
        el: el,
        textNode: null,
        isPlaceholder: true,
        origText: el.dataset && el.dataset.trOrigPlaceholder !== undefined ? el.dataset.trOrigPlaceholder : ph,
        currentText: ph
      };
    }

    var MAX_TEXT_LEN = 4000;
    var SKIP_TAGS = {
      html: 1, body: 1, main: 1, section: 1, article: 1, table: 1, tbody: 1,
      thead: 1, tr: 1, ul: 1, ol: 1, nav: 1, header: 1, footer: 1, aside: 1, form: 1
    };
    var cur = el;
    for (var depth = 0; depth < 4 && cur && cur !== document.body; depth += 1) {
      var tName = String(cur.tagName || '').toLowerCase();
      if (SKIP_TAGS[tName]) break;
      var directTn = findPrimaryDirectTextNode(cur);
      if (directTn) {
        var txt = String(directTn.nodeValue || '').replace(/\s+/g, ' ').trim();
        if (txt.length > 0 && txt.length <= MAX_TEXT_LEN) {
          return {
            el: cur,
            textNode: directTn,
            isPlaceholder: false,
            origText: cur.dataset && cur.dataset.trOrigText !== undefined ? cur.dataset.trOrigText : txt,
            currentText: txt
          };
        }
      }
      var totalTxt = String(cur.textContent || '').replace(/\s+/g, ' ').trim();
      var childBlocks = cur.querySelectorAll
        ? cur.querySelectorAll('div, p, li, tr, section, article, table, button, a, h1, h2, h3, h4').length
        : 0;
      if (totalTxt.length > 0 && totalTxt.length <= MAX_TEXT_LEN && childBlocks === 0) {
        return {
          el: cur,
          textNode: null,
          isPlaceholder: false,
          origText: cur.dataset && cur.dataset.trOrigText !== undefined ? cur.dataset.trOrigText : totalTxt,
          currentText: totalTxt
        };
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function setBridgeElementDraftText(el, newText, opts) {
    if (!el) return;
    opts = opts || {};
    if (opts.isPlaceholder) {
      if (el.dataset && el.dataset.trOrigPlaceholder === undefined) {
        el.dataset.trOrigPlaceholder = opts.origText || (el.getAttribute && el.getAttribute('placeholder')) || '';
      }
      if (el.setAttribute) el.setAttribute('placeholder', newText);
      if (el.dataset) {
        el.dataset.trTextEdited = '1';
        if (opts.commentId) el.dataset.trEditCommentId = opts.commentId;
      }
      return;
    }
    var directTn = findPrimaryDirectTextNode(el);
    var currentVal = directTn
      ? String(directTn.nodeValue || '').replace(/\s+/g, ' ').trim()
      : String(el.textContent || '').replace(/\s+/g, ' ').trim();
    if (el.dataset && el.dataset.trOrigText === undefined) {
      el.dataset.trOrigText = opts.origText || currentVal;
    }
    if (directTn) {
      var raw = String(directTn.nodeValue || '');
      var leadM = raw.match(/^\s*/);
      var trailM = raw.match(/\s*$/);
      directTn.nodeValue = (leadM ? leadM[0] : '') + newText + (trailM ? trailM[0] : '');
    } else if (!el.children || el.children.length === 0) {
      el.textContent = newText;
    }
    if (el.dataset) {
      el.dataset.trTextEdited = '1';
      if (opts.commentId) el.dataset.trEditCommentId = opts.commentId;
    }
  }

  function restoreBridgeElementDraftText(el) {
    if (!el) return;
    if (el.dataset && el.dataset.trOrigPlaceholder !== undefined) {
      if (el.setAttribute) el.setAttribute('placeholder', el.dataset.trOrigPlaceholder);
      delete el.dataset.trOrigPlaceholder;
    }
    if (el.dataset && el.dataset.trOrigText !== undefined) {
      var orig = el.dataset.trOrigText;
      var directTn = findPrimaryDirectTextNode(el);
      if (directTn) {
        var raw = String(directTn.nodeValue || '');
        var leadM = raw.match(/^\s*/);
        var trailM = raw.match(/\s*$/);
        directTn.nodeValue = (leadM ? leadM[0] : '') + orig + (trailM ? trailM[0] : '');
      } else if (!el.children || el.children.length === 0) {
        el.textContent = orig;
      }
      delete el.dataset.trOrigText;
    }
    if (el.dataset) {
      delete el.dataset.trTextEdited;
      delete el.dataset.trEditCommentId;
    }
  }

  function serializeRect(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') {
      return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    }
    var r = el.getBoundingClientRect();
    return {
      left: Math.round(r.left * 10) / 10,
      top: Math.round(r.top * 10) / 10,
      right: Math.round(r.right * 10) / 10,
      bottom: Math.round(r.bottom * 10) / 10,
      width: Math.round(r.width * 10) / 10,
      height: Math.round(r.height * 10) / 10
    };
  }

  function buildBridgeDomAnchor(el, origText) {
    var sel = buildSelector(el);
    var r = serializeRect(el);
    var tag = String((el && el.tagName) || '').toLowerCase();
    return {
      selector: sel || '',
      tag: tag,
      text: String(origText || getTextSnippet(el) || '').slice(0, 120),
      relX: 1,
      relY: 0,
      rect: { w: Math.round(r.width), h: Math.round(r.height) }
    };
  }

  function cancelBridgeTextEdit(keepDraft) {
    var ed = activeTextEdit;
    if (!ed) return;
    activeTextEdit = null;
    try {
      if (ed.cleanup) ed.cleanup();
      if (ed.isPlaceholder) {
        if (!keepDraft && ed.el.setAttribute) {
          ed.el.setAttribute('placeholder', ed.prevDisplayText);
        }
        ed.el.removeAttribute('data-tr-editing');
      } else if (ed.editorSpan) {
        var finalTxt = keepDraft ? ed.draftText : ed.prevDisplayText;
        var replacementTn = document.createTextNode(ed.leadSpace + finalTxt + ed.trailSpace);
        if (ed.editorSpan.parentNode) {
          ed.editorSpan.parentNode.replaceChild(replacementTn, ed.editorSpan);
        }
        ed.el.removeAttribute('data-tr-editing');
      } else {
        ed.el.removeAttribute('contenteditable');
        ed.el.removeAttribute('spellcheck');
        ed.el.removeAttribute('data-tr-editing');
        if (!keepDraft) {
          ed.el.textContent = ed.prevDisplayText;
        }
      }
    } catch (_) {}
  }

  function startBridgeTextEdit(rawEl) {
    cancelBridgeTextEdit(false);
    var target = resolveEditableTextTarget(rawEl);
    if (!target) {
      postToParent({ type: 'thinrule:text-edit-no-target' });
      return false;
    }
    ensureBridgeTextEditStyle();
    clearEditHover();

    var el = target.el;
    var textNode = target.textNode;
    var isPlaceholder = target.isPlaceholder;
    var origText = target.origText;
    var currentText = target.currentText;
    var editorSpan = null;
    var leadSpace = '';
    var trailSpace = '';

    if (isPlaceholder) {
      if (el.dataset) el.dataset.trEditing = '1';
    } else if (textNode && el.children && el.children.length > 0) {
      var rawVal = String(textNode.nodeValue || '');
      var lm = rawVal.match(/^\s*/);
      var tm = rawVal.match(/\s*$/);
      leadSpace = lm ? lm[0] : '';
      trailSpace = tm ? tm[0] : '';
      editorSpan = document.createElement('span');
      editorSpan.dataset.trLiveEditor = '1';
      editorSpan.textContent = currentText;
      try {
        editorSpan.contentEditable = 'plaintext-only';
      } catch (_) {
        editorSpan.contentEditable = 'true';
      }
      editorSpan.setAttribute('spellcheck', 'false');
      if (textNode.parentNode) textNode.parentNode.replaceChild(editorSpan, textNode);
      if (el.dataset) el.dataset.trEditing = '1';
    } else {
      try {
        el.contentEditable = 'plaintext-only';
      } catch (_) {
        el.contentEditable = 'true';
      }
      el.setAttribute('spellcheck', 'false');
      if (el.dataset) el.dataset.trEditing = '1';
    }

    var editTargetNode = editorSpan || el;
    var ed = {
      el: el,
      editorSpan: editorSpan,
      leadSpace: leadSpace,
      trailSpace: trailSpace,
      isPlaceholder: isPlaceholder,
      before: origText,
      prevDisplayText: currentText,
      draftText: currentText,
      cleanup: null
    };
    activeTextEdit = ed;

    if (!isPlaceholder) {
      var onInput = function () {
        ed.draftText = String(editTargetNode.textContent || '');
        postToParent({
          type: 'thinrule:text-edit-changed',
          draftText: ed.draftText,
          rect: serializeRect(el)
        });
      };
      var onEditKeyDown = function (ev) {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          ev.stopPropagation();
          cancelBridgeTextEdit(false);
          postToParent({ type: 'thinrule:text-edit-request-cancel' });
          return;
        }
        if (ev.key === ' ' || ev.code === 'Space') {
          ev.stopPropagation();
          if (el.closest && el.closest('button, a, [role="button"]')) {
            ev.preventDefault();
            try {
              document.execCommand('insertText', false, ' ');
            } catch (_) {}
          }
          return;
        }
        var tagLower = String(el.tagName || '').toLowerCase();
        var isMulti = tagLower === 'p' || tagLower === 'li' || tagLower === 'div' || tagLower === 'blockquote';
        var isSingleLine = !isMulti || ev.metaKey || ev.ctrlKey;
        if (ev.key === 'Enter' && !ev.shiftKey && isSingleLine) {
          ev.preventDefault();
          ev.stopPropagation();
          postToParent({ type: 'thinrule:text-edit-request-save', draftText: String(editTargetNode.textContent || '') });
        }
      };
      var onEditKeyUp = function (ev) {
        if (ev.key === ' ' || ev.code === 'Space') {
          ev.preventDefault();
          ev.stopPropagation();
        }
      };
      var onBlockClick = function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      };
      editTargetNode.addEventListener('input', onInput);
      editTargetNode.addEventListener('keydown', onEditKeyDown, true);
      editTargetNode.addEventListener('keyup', onEditKeyUp, true);
      el.addEventListener('click', onBlockClick, true);
      ed.cleanup = function () {
        editTargetNode.removeEventListener('input', onInput);
        editTargetNode.removeEventListener('keydown', onEditKeyDown, true);
        editTargetNode.removeEventListener('keyup', onEditKeyUp, true);
        el.removeEventListener('click', onBlockClick, true);
      };
      try {
        editTargetNode.focus();
        var selObj = document.getSelection && document.getSelection();
        if (selObj && document.createRange) {
          var range = document.createRange();
          range.selectNodeContents(editTargetNode);
          selObj.removeAllRanges();
          selObj.addRange(range);
        }
      } catch (_) {}
    }

    var reactInfo = extractReactComponentInfo(el);
    var selStr = buildSelector(el);
    var rect = serializeRect(el);
    postToParent({
      type: 'thinrule:text-edit-started',
      origText: origText,
      currentText: currentText,
      isPlaceholder: Boolean(isPlaceholder),
      selector: selStr || '',
      tag: String(el.tagName || '').toLowerCase(),
      componentName: reactInfo.component || (reactInfo.reactComponents && reactInfo.reactComponents[reactInfo.reactComponents.length - 1]) || '',
      reactComponents: reactInfo.reactComponents || [],
      domAnchor: buildBridgeDomAnchor(el, origText),
      rect: rect,
      scrollY: Number(window.scrollY || 0),
      viewportW: Number(window.innerWidth || 0),
      viewportH: Number(window.innerHeight || 0),
      route: getRoute()
    });
    return true;
  }

  function applyBridgeTextEdits(edits) {
    if (!document || !document.body || typeof document.querySelectorAll !== 'function') return;
    ensureBridgeTextEditStyle();
    var list = Array.isArray(edits) ? edits : [];
    activeTextEditsList = list;
    var normTxt = function (s) { return String(s || '').replace(/\s+/g, ' ').trim(); };
    var activeEditingEl = activeTextEdit ? activeTextEdit.el : null;
    var activeIds = {};
    for (var i = 0; i < list.length; i += 1) {
      if (list[i] && list[i].id) activeIds[list[i].id] = true;
    }

    var patched = document.querySelectorAll('[data-tr-text-edited="1"]');
    for (var p = 0; p < patched.length; p += 1) {
      var node = patched[p];
      if (node === activeEditingEl) continue;
      var cid = (node.dataset && node.dataset.trEditCommentId) || '';
      if (!cid || !activeIds[cid]) {
        restoreBridgeElementDraftText(node);
      }
    }

    for (var j = 0; j < list.length; j += 1) {
      var te = list[j];
      if (!te || !te.id) continue;
      var beforeNorm = normTxt(te.before);
      var afterVal = String(te.after || '');
      if (!beforeNorm || !afterVal) continue;

      var matchedPrimary = null;
      if (te.selector) {
        try {
          var cands = document.querySelectorAll(te.selector);
          for (var c = 0; c < cands.length; c += 1) {
            var cel = cands[c];
            if (cel === activeEditingEl) continue;
            if (cel.dataset && cel.dataset.trEditCommentId === te.id) {
              matchedPrimary = cel;
              break;
            }
            var cur = te.isPlaceholder
              ? normTxt((cel.dataset && cel.dataset.trOrigPlaceholder !== undefined ? cel.dataset.trOrigPlaceholder : cel.getAttribute('placeholder')))
              : normTxt((cel.dataset && cel.dataset.trOrigText !== undefined ? cel.dataset.trOrigText : (findPrimaryDirectTextNode(cel) ? findPrimaryDirectTextNode(cel).nodeValue : cel.textContent)));
            if (cur === beforeNorm) {
              matchedPrimary = cel;
              break;
            }
          }
        } catch (_) {}
      }

      if (!matchedPrimary) {
        var poolSel = te.isPlaceholder
          ? 'input[placeholder], textarea[placeholder]'
          : te.tag && /^[a-z0-9-]+$/i.test(te.tag)
            ? te.tag
            : 'button, a, h1, h2, h3, h4, th, td, label, span, p, li, [role="tab"], [role="button"]';
        var pool = document.querySelectorAll(poolSel);
        for (var k = 0; k < pool.length; k += 1) {
          var pel = pool[k];
          if (pel === activeEditingEl) continue;
          var pcur = te.isPlaceholder
            ? normTxt((pel.dataset && pel.dataset.trOrigPlaceholder !== undefined ? pel.dataset.trOrigPlaceholder : pel.getAttribute('placeholder')))
            : normTxt((pel.dataset && pel.dataset.trOrigText !== undefined ? pel.dataset.trOrigText : (findPrimaryDirectTextNode(pel) ? findPrimaryDirectTextNode(pel).nodeValue : (!pel.children || pel.children.length === 0 ? pel.textContent : ''))));
          if (pcur === beforeNorm) {
            matchedPrimary = pel;
            break;
          }
        }
      }

      if (matchedPrimary && matchedPrimary !== activeEditingEl) {
        setBridgeElementDraftText(matchedPrimary, afterVal, {
          commentId: te.id,
          origText: te.before,
          isPlaceholder: Boolean(te.isPlaceholder)
        });
      }

      if (te.scope === 'product_wide') {
        var allSel = te.isPlaceholder
          ? 'input[placeholder], textarea[placeholder]'
          : 'button, a, h1, h2, h3, h4, th, td, label, span, p, li, [role="tab"], [role="button"]';
        var allNodes = document.querySelectorAll(allSel);
        for (var m = 0; m < allNodes.length; m += 1) {
          var ael = allNodes[m];
          if (ael === activeEditingEl || ael === matchedPrimary) continue;
          var acur = te.isPlaceholder
            ? normTxt((ael.dataset && ael.dataset.trOrigPlaceholder !== undefined ? ael.dataset.trOrigPlaceholder : ael.getAttribute('placeholder')))
            : normTxt((ael.dataset && ael.dataset.trOrigText !== undefined ? ael.dataset.trOrigText : (findPrimaryDirectTextNode(ael) ? findPrimaryDirectTextNode(ael).nodeValue : (!ael.children || ael.children.length === 0 ? ael.textContent : ''))));
          if (acur === beforeNorm) {
            setBridgeElementDraftText(ael, afterVal, {
              commentId: te.id,
              origText: te.before,
              isPlaceholder: Boolean(te.isPlaceholder)
            });
          }
        }
      }
    }

    if (list.length > 0 && !textEditObserver && typeof MutationObserver === 'function') {
      try {
        textEditObserver = new MutationObserver(function () {
          if (activeTextEdit) return;
          if (typeof clearTimeout === 'function') clearTimeout(textEditDebounceTimer);
          if (typeof setTimeout === 'function') {
            textEditDebounceTimer = setTimeout(function () {
              if (!activeTextEdit && activeTextEditsList.length > 0) {
                applyBridgeTextEdits(activeTextEditsList);
              }
            }, 140);
          }
        });
        textEditObserver.observe(document.body, { childList: true, subtree: true });
      } catch (_) {}
    } else if (list.length === 0 && textEditObserver) {
      try {
        textEditObserver.disconnect();
      } catch (_) {}
      textEditObserver = null;
    }
  }

  function setEditMode(enabled) {
    textEditMode = Boolean(enabled);
    ensureBridgeTextEditStyle();
    if (document && document.documentElement && document.documentElement.dataset) {
      document.documentElement.dataset.trEditMode = textEditMode ? '1' : '0';
    }
    if (!textEditMode) {
      clearEditHover();
    }
  }

  function isNativeFormControl(node) {
    var el = node && node.nodeType === 1 ? node : node && node.parentElement;
    if (!el || typeof el.closest !== 'function') return false;
    if (el.closest('[data-tr-live-editor="1"], [data-tr-editing="1"]')) return false;
    return Boolean(el.closest('input, textarea, select'));
  }

  function onEditPointerMove(ev) {
    if (!textEditMode || activeTextEdit || (document && document._thinruleTextEditBound) || isNativeFormControl(ev.target)) {
      clearEditHover();
      return;
    }
    var target = resolveEditableTextTarget(ev.target);
    var nextEl = target ? target.el : null;
    if (nextEl !== hoveredEditEl) {
      clearEditHover();
      if (nextEl && nextEl.dataset) {
        nextEl.dataset.trEditHover = '1';
        hoveredEditEl = nextEl;
      }
    }
  }

  function onEditMouseDown(ev) {
    if (!textEditMode || ev.button !== 0 || (document && document._thinruleTextEditBound) || isNativeFormControl(ev.target)) return;
    if (activeTextEdit) {
      var editNode = activeTextEdit.editorSpan || activeTextEdit.el;
      if (editNode && (ev.target === editNode || (editNode.contains && editNode.contains(ev.target)))) return;
      return;
    }
    var target = resolveEditableTextTarget(ev.target);
    if (target) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  }

  function onEditClick(ev) {
    if (!textEditMode || ev.button !== 0 || (document && document._thinruleTextEditBound) || isNativeFormControl(ev.target)) return;
    if (activeTextEdit) {
      var editNode = activeTextEdit.editorSpan || activeTextEdit.el;
      if (
        ev.target === activeTextEdit.el ||
        (activeTextEdit.el.contains && activeTextEdit.el.contains(ev.target)) ||
        (editNode && (ev.target === editNode || (editNode.contains && editNode.contains(ev.target))))
      ) {
        ev.stopPropagation();
        return;
      }
      cancelBridgeTextEdit(false);
      postToParent({ type: 'thinrule:text-edit-request-cancel' });
    }
    var target = resolveEditableTextTarget(ev.target);
    if (!target) return;
    ev.preventDefault();
    ev.stopPropagation();
    clearEditHover();
    startBridgeTextEdit(target.el);
  }

  var bridgeRightDownPos = null;
  function onBridgePointerDown(ev) {
    if (!boardOrigin || !ev || (document && document._thinruleContextMenu)) return;
    bridgeRightDownPos = ev.button === 2 ? { x: Number(ev.clientX || 0), y: Number(ev.clientY || 0), dragged: false } : null;
    postToParent({ type: 'thinrule:iframe-pointerdown' });
  }
  function onBridgePointerMove(ev) {
    if (!boardOrigin || !bridgeRightDownPos || !ev) return;
    if (Math.hypot(Number(ev.clientX || 0) - bridgeRightDownPos.x, Number(ev.clientY || 0) - bridgeRightDownPos.y) > 4) {
      bridgeRightDownPos.dragged = true;
      postToParent({ type: 'thinrule:iframe-pointerdown' });
    }
  }
  function onBridgePointerUp() { bridgeRightDownPos = null; }

  function onBridgeContextMenu(ev) {
    if (!boardOrigin || !ev || ev.shiftKey || (document && document._thinruleContextMenu)) return;
    var dragDist = bridgeRightDownPos ? Math.hypot(Number(ev.clientX || 0) - bridgeRightDownPos.x, Number(ev.clientY || 0) - bridgeRightDownPos.y) : 0;
    if ((bridgeRightDownPos && bridgeRightDownPos.dragged) || dragDist > 4) return;
    var el = ev.target && ev.target.nodeType === 1 ? ev.target : ev.target && ev.target.parentElement;
    if (!el || String(el.tagName || '').toUpperCase() === 'CANVAS' || (el.closest && el.closest('canvas'))) return;
    lastContextMenuEl = el;
    ev.preventDefault();
    var reactInfo = extractReactComponentInfo(el);
    var sel = buildSelector(el);
    var rect = serializeRect(el);
    postToParent({
      type: 'thinrule:context-menu',
      clientX: Number(ev.clientX || 0),
      clientY: Number(ev.clientY || 0),
      selector: sel || '',
      tag: String(el.tagName || '').toLowerCase(),
      text: getTextSnippet(el),
      componentKey: reactInfo.component || (String(el.tagName || '').toLowerCase() + (getTextSnippet(el) ? ' "' + getTextSnippet(el).slice(0, 32) + '"' : '')),
      reactComponents: reactInfo.reactComponents || [],
      domAnchor: buildBridgeDomAnchor(el, getTextSnippet(el)),
      rect: rect,
      scrollY: Number(window.scrollY || 0),
      route: getRoute()
    });
  }

  window.addEventListener('message', function onMessage(event) {
    if (!isTrustedEvent(event)) return;
    var msg = event.data;
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'thinrule:set-pin-mode') {
      setPinMode(msg.enabled);
    } else if (msg.type === 'thinrule:set-edit-mode') {
      setEditMode(msg.enabled);
    } else if (msg.type === 'thinrule:text-edit-start-at') {
      var targetAt = lastContextMenuEl;
      if (typeof msg.clientX === 'number' && typeof msg.clientY === 'number' && typeof document.elementFromPoint === 'function') {
        var ptEl = document.elementFromPoint(msg.clientX, msg.clientY);
        if (ptEl) targetAt = ptEl;
      }
      if (targetAt) startBridgeTextEdit(targetAt);
    } else if (msg.type === 'thinrule:text-edit-set-placeholder') {
      if (activeTextEdit && activeTextEdit.isPlaceholder && activeTextEdit.el && activeTextEdit.el.setAttribute) {
        activeTextEdit.draftText = String(msg.value || '');
        activeTextEdit.el.setAttribute('placeholder', activeTextEdit.draftText);
      }
    } else if (msg.type === 'thinrule:text-edit-reset') {
      if (activeTextEdit) {
        var resetVal = String(msg.value !== undefined ? msg.value : activeTextEdit.before || '');
        activeTextEdit.draftText = resetVal;
        if (activeTextEdit.isPlaceholder && activeTextEdit.el && activeTextEdit.el.setAttribute) {
          activeTextEdit.el.setAttribute('placeholder', resetVal);
        } else {
          var rNode = activeTextEdit.editorSpan || activeTextEdit.el;
          if (rNode) rNode.textContent = resetVal;
        }
      }
    } else if (msg.type === 'thinrule:text-edit-focus') {
      if (activeTextEdit && !activeTextEdit.isPlaceholder) {
        try { window.focus(); } catch (_) {}
        var fNode = activeTextEdit.editorSpan || activeTextEdit.el;
        if (fNode && typeof fNode.focus === 'function') {
          try { fNode.focus(); } catch (_) {}
        }
      }
    } else if (msg.type === 'thinrule:navigate-replace' && typeof msg.url === 'string' && msg.url) {
      try {
        var nextReplaceUrl = new URL(msg.url, window.location.href);
        if (nextReplaceUrl.origin === window.location.origin) {
          window.location.replace(nextReplaceUrl.href);
        }
      } catch (_) {}
    } else if (msg.type === 'thinrule:text-edit-commit') {
      var committedEl = activeTextEdit ? activeTextEdit.el : null;
      var committedIsPh = activeTextEdit ? Boolean(activeTextEdit.isPlaceholder) : Boolean(msg.isPlaceholder);
      if (activeTextEdit && msg.afterText !== undefined) {
        activeTextEdit.draftText = String(msg.afterText);
      }
      cancelBridgeTextEdit(true);
      if (committedEl && msg.afterText !== undefined) {
        setBridgeElementDraftText(committedEl, String(msg.afterText), {
          commentId: String(msg.commentId || ''),
          origText: String(msg.origText || ''),
          isPlaceholder: committedIsPh
        });
      }
    } else if (msg.type === 'thinrule:text-edit-cancel') {
      cancelBridgeTextEdit(Boolean(msg.keepDraft));
    } else if (msg.type === 'thinrule:sync-text-edits') {
      applyBridgeTextEdits(msg.edits);
    } else if (msg.type === 'thinrule:set-inspect-mode') {
      setInspectMode(msg.enabled);
    } else if (msg.type === 'thinrule:navigate') {
      handleNavigate(msg);
    } else if (msg.type === 'thinrule:set-theme') {
      handleSetTheme(msg);
    } else if (msg.type === 'thinrule:ping') {
      postToParent({ type: 'thinrule:pong', ts: Date.now(), route: getRoute(), mode: mode });
    } else if (msg.type === 'thinrule:token-audit-request') {
      postToParent(runTokenAudit(msg));
    } else if (msg.type === 'thinrule:inspect-element-request') {
      postToParent(inspectElementStyles(msg));
    } else if (msg.type === 'thinrule:xray-highlight') {
      setXrayHighlight(msg);
    } else if (msg.type === 'thinrule:inspect-region-request') {
      postToParent(inspectRegion(msg));
    } else if (msg.type === 'thinrule:capture-shot-request') {
      captureViewportShot(msg);
    } else if (msg.type === 'tr:scroll-to-section' || msg.type === 'thinrule:scroll-to-section') {
      var secId = typeof msg.sectionId === 'string' ? msg.sectionId.trim() : '';
      var secSel = typeof msg.selector === 'string' ? msg.selector.trim() : '';
      var secTarget = null;
      try {
        if (secSel) secTarget = document.querySelector(secSel);
        if (!secTarget && secId) {
          secTarget =
            document.getElementById(secId) ||
            document.querySelector('[data-section="' + secId.replace(/"/g, '\\"') + '"]') ||
            document.querySelector('section#' + secId.replace(/[^a-zA-Z0-9_-]/g, ''));
        }
        if (secTarget && typeof secTarget.scrollIntoView === 'function') {
          var sBeh = msg.behavior === 'smooth' || msg.behavior === 'instant' || msg.behavior === 'auto' ? msg.behavior : 'smooth';
          secTarget.scrollIntoView({ behavior: sBeh, block: 'start' });
        }
      } catch (_) {
        // ignore invalid selector
      }
    } else if (msg.type === 'thinrule:locate-element') {
      try {
        var locEl = null;
        if (typeof msg.selector === 'string' && msg.selector.trim()) locEl = document.querySelector(msg.selector.trim());
        if (!locEl && typeof msg.quote === 'string' && msg.quote.trim().length >= 3) {
          var qLow = msg.quote.replace(/\s+/g, ' ').trim().toLowerCase();
          var qBest = Infinity;
          document.querySelectorAll('h1,h2,h3,h4,p,a,button,span,li,label,td,th').forEach(function (n) {
            var r = n.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0) return;
            var tx = String(n.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
            if (tx && tx.indexOf(qLow) !== -1 && tx.length < qBest) { qBest = tx.length; locEl = n; }
          });
        }
        if (locEl) {
          locEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
          var oldR = document.getElementById('tr-checks-locate-ring');
          if (oldR) oldR.remove();
          var ring = document.createElement('div');
          ring.id = 'tr-checks-locate-ring';
          var lr = locEl.getBoundingClientRect();
          ring.setAttribute('style', 'position:fixed;z-index:2147483640;pointer-events:none;left:' + Math.max(2, lr.left - 4) + 'px;top:' + Math.max(2, lr.top - 4) + 'px;width:' + Math.max(18, lr.width + 8) + 'px;height:' + Math.max(18, lr.height + 8) + 'px;border:2px solid #ef5347;border-radius:8px;box-shadow:0 0 0 5px rgba(239,83,71,0.22);transition:opacity 240ms ease;');
          document.body.appendChild(ring);
          setTimeout(function () { var nr = locEl.getBoundingClientRect(); ring.style.left = Math.max(2, nr.left - 4) + 'px'; ring.style.top = Math.max(2, nr.top - 4) + 'px'; }, 240);
          setTimeout(function () { ring.style.opacity = '0'; }, 2900);
          setTimeout(function () { ring.remove(); }, 3250);
        }
      } catch (_) {}
    } else if (msg.type === 'thinrule:scroll-to') {
      var targetTop = Number(msg.top);
      if (isFinite(targetTop) && typeof window.scrollTo === 'function') {
        var beh = msg.behavior === 'smooth' || msg.behavior === 'instant' || msg.behavior === 'auto' ? msg.behavior : 'auto';
        try {
          window.scrollTo({ top: Math.max(0, Math.round(targetTop)), behavior: beh });
        } catch (_) {
          window.scrollTo(0, Math.max(0, Math.round(targetTop)));
        }
      }
    } else if (typeof extensionMessageHandlers[msg.type] === 'function') {
      extensionMessageHandlers[msg.type](msg, event);
    }
  });

  function sendReady() {
    postToParent({
      type: 'thinrule:ready',
      url: location.href,
      route: getRoute(),
      title: document.title || '',
      viewport: { width: window.innerWidth || 0, height: window.innerHeight || 0 },
      mode: mode
    });
  }

  window.__THINRULE_BRIDGE__ = Object.freeze({
    version: VERSION,
    mode: mode,
    boardOrigin: boardOrigin,
    enabled: Boolean(boardOrigin),
    getRoute: getRoute,
    setPinMode: setPinMode,
    setInspectMode: setInspectMode,
    /* Read-only inspection & X-Ray helpers (MIT Layer) */
    runTokenAudit: runTokenAudit,
    inspectElement: inspectElementStyles,
    setXrayHighlight: setXrayHighlight,
    /* Minimal modular extension point for optional clients (no Pro helpers in MIT bridge) */
    registerMessageHandler: registerMessageHandler,
    postToParent: postToParent
  });

  function onBridgeKeydown(ev) {
    if (!boardOrigin || !ev) return;
    if (document && document._thinruleKeys) return;
    var tgt = ev.target;
    if (tgt && tgt.tagName) {
      var tn = String(tgt.tagName).toUpperCase();
      if (tn === 'INPUT' || tn === 'TEXTAREA' || tn === 'SELECT' || tgt.isContentEditable) return;
    }
    if (
      (ev.metaKey && !ev.ctrlKey && !ev.altKey && (ev.key === '[' || ev.key === ']')) ||
      (ev.altKey && !ev.metaKey && !ev.ctrlKey && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight'))
    ) {
      var navDir = ev.key === '[' || ev.key === 'ArrowLeft' ? 'back' : 'forward';
      if (ev.preventDefault) ev.preventDefault();
      postToParent({ type: 'thinrule:history-nav', dir: navDir });
      return;
    }
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat) return;
    var k = String(ev.key || '').toLowerCase();
    var code = String(ev.code || '');
    var mapped = '';
    if (k === 'c' || code === 'KeyC') mapped = 'c';
    else if (k === 'v' || code === 'KeyV') mapped = 'v';
    else if (k === 'e' || code === 'KeyE') mapped = 'e';
    else if (k === 's' || code === 'KeyS') mapped = 's';
    else if (k === 'h' || code === 'KeyH') mapped = 'h';
    else if (k === 'x' || k === 'ч' || code === 'KeyX') mapped = 'x';
    else if (k === 'escape' || code === 'Escape') mapped = 'escape';
    if (mapped) {
      if (mapped !== 'escape' && ev.preventDefault) ev.preventDefault();
      postToParent({ type: 'thinrule:hotkey', key: mapped, shiftKey: Boolean(ev.shiftKey) });
    }
  }

  function bridgeCanChainScrollX(startEl, dir) {
    var cur = startEl;
    while (cur && cur.nodeType === 1) {
      try {
        var cs = window.getComputedStyle(cur);
        var ox = cs && cs.overflowX;
        if ((ox === 'auto' || ox === 'scroll' || ox === 'overlay') && cur.scrollWidth > cur.clientWidth + 2) {
          if (dir === 'back' && cur.scrollLeft > 1) return true;
          if (dir === 'forward' && cur.scrollLeft < cur.scrollWidth - cur.clientWidth - 2) return true;
        }
      } catch (_) {}
      cur = cur.parentElement;
    }
    return false;
  }

  function onBridgeWheelSwipe(ev) {
    if (!boardOrigin || !ev || ev.ctrlKey || ev.metaKey || ev.altKey || activeTextEdit) return;
    if (document && document._thinruleKeys) return;
    var dx = Number(ev.deltaX) || 0;
    var dy = Number(ev.deltaY) || 0;
    if (Math.abs(dx) < 2 || Math.abs(dy) * 1.35 > Math.abs(dx)) return;
    var dir = dx < 0 ? 'back' : 'forward';
    if (bridgeCanChainScrollX(ev.target, dir)) return;
    postToParent({ type: 'thinrule:swipe-wheel', deltaX: dx, deltaY: dy });
  }

  var lastRuntimeErrorText = '';
  var lastReportedCrashSig = '';

  function readCleanElementText(root) {
    if (!root) return '';
    try {
      var parts = [];
      var walk = function (node) {
        if (!node) return;
        if (node.nodeType === 3) {
          var t = String(node.nodeValue || '').trim();
          if (t) parts.push(t);
          return;
        }
        var tag = String(node.tagName || '').toUpperCase();
        if (tag === 'STYLE' || tag === 'SCRIPT' || tag === 'NOSCRIPT' || tag === 'SVG') return;
        var kids = node.childNodes;
        if (kids && kids.length) {
          for (var i = 0; i < kids.length; i++) walk(kids[i]);
        }
      };
      walk(root);
      return parts.join(' ').replace(/\s+/g, ' ').trim();
    } catch (_) {
      return '';
    }
  }

  function extractOverlayCrashText() {
    try {
      var viteEl = document.querySelector && document.querySelector('vite-error-overlay');
      if (viteEl) {
        var sr = viteEl.shadowRoot;
        var msgNode = sr && sr.querySelector ? sr.querySelector('.message-body, .message, pre') : null;
        var txt = String(
          (msgNode && readCleanElementText(msgNode)) ||
            (sr && readCleanElementText(sr)) ||
            readCleanElementText(viteEl) ||
            'Vite error overlay detected'
        )
          .replace(/\s+/g, ' ')
          .trim();
        return { kind: 'vite_overlay', message: txt.slice(0, 380) };
      }
      var nextPortal = document.querySelector && document.querySelector('nextjs-portal');
      if (nextPortal && nextPortal.shadowRoot && nextPortal.shadowRoot.querySelector) {
        var dialogEl = nextPortal.shadowRoot.querySelector(
          '[data-nextjs-dialog], [data-nextjs-error-overlay], [data-nextjs-errors-dialog-left-right-close-button]'
        );
        if (dialogEl) {
          var errBody =
            nextPortal.shadowRoot.querySelector('[data-nextjs-dialog-body], [data-nextjs-error-message], [data-nextjs-dialog]') ||
            dialogEl;
          var ntxt = readCleanElementText(errBody);
          if (ntxt) {
            return { kind: 'runtime_error', message: ntxt.slice(0, 380) };
          }
        }
      }
      var nextErr = document.querySelector && document.querySelector('#__next_error__');
      if (nextErr) {
        var errTxt = readCleanElementText(nextErr);
        if (/error|exception|failed|cannot|undefined/i.test(errTxt)) {
          return { kind: 'runtime_error', message: errTxt.slice(0, 380) };
        }
      }
    } catch (_) {
      /* ignore DOM read errors */
    }
    return null;
  }

  function evaluateAppHealth(allowBlankCheck) {
    if (!boardOrigin) return;
    var overlay = extractOverlayCrashText();
    if (overlay) {
      var sigO = overlay.kind + ':' + overlay.message.slice(0, 120);
      if (sigO !== lastReportedCrashSig) {
        lastReportedCrashSig = sigO;
        postToParent({
          type: 'thinrule:app-crash',
          kind: overlay.kind,
          message: overlay.message,
          route: getRoute(),
          url: location.href
        });
      }
      return;
    }

    var bodyTextLen = 0;
    var mediaCount = 0;
    var hasAppScripts = false;
    try {
      bodyTextLen = String((document.body && document.body.innerText) || '').trim().length;
      mediaCount = document.querySelectorAll ? document.querySelectorAll('img,svg,canvas,video,input,button,iframe').length : 0;
      if (document.querySelectorAll) {
        var scripts = document.querySelectorAll('script[src], script[type="module"]');
        for (var si = 0; si < scripts.length; si++) {
          var ssrc = scripts[si].getAttribute('src') || '';
          if (ssrc.indexOf('/__thinrule/') === -1) {
            hasAppScripts = true;
            break;
          }
        }
      }
    } catch (_) {
      /* ignore */
    }

    if (lastRuntimeErrorText && bodyTextLen < 20) {
      var sigR = 'runtime_error:' + lastRuntimeErrorText.slice(0, 120);
      if (sigR !== lastReportedCrashSig) {
        lastReportedCrashSig = sigR;
        postToParent({
          type: 'thinrule:app-crash',
          kind: 'runtime_error',
          message: lastRuntimeErrorText.slice(0, 380),
          route: getRoute(),
          url: location.href
        });
      }
      return;
    }

    if (allowBlankCheck && bodyTextLen === 0 && mediaCount === 0 && hasAppScripts) {
      var blankMsg = lastRuntimeErrorText || 'Page rendered an empty body after load (possible uncaught JS error or missing dependency).';
      var sigB = 'blank_screen:' + blankMsg.slice(0, 120);
      if (sigB !== lastReportedCrashSig) {
        lastReportedCrashSig = sigB;
        postToParent({
          type: 'thinrule:app-crash',
          kind: 'blank_screen',
          message: blankMsg.slice(0, 380),
          route: getRoute(),
          url: location.href
        });
      }
      return;
    }

    if (lastReportedCrashSig && (bodyTextLen >= 20 || (mediaCount > 0 && bodyTextLen > 0))) {
      lastReportedCrashSig = '';
      postToParent({ type: 'thinrule:app-healthy', route: getRoute(), url: location.href });
    }
  }

  if (boardOrigin) {
    sendReady();
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('scroll', notifyScroll, { passive: true });
      window.addEventListener('keydown', onBridgeKeydown, true);
      if (document && typeof document.addEventListener === 'function') {
        try {
          if (document.documentElement) document.documentElement.style.overscrollBehaviorX = 'none';
          if (document.body) document.body.style.overscrollBehaviorX = 'none';
        } catch (_) {}
        document.addEventListener('mousemove', onEditPointerMove, true);
        document.addEventListener('mouseleave', clearEditHover, true);
        document.addEventListener('pointerdown', onBridgePointerDown, { capture: true, passive: true });
        document.addEventListener('pointermove', onBridgePointerMove, { capture: true, passive: true });
        document.addEventListener('pointerup', onBridgePointerUp, { capture: true, passive: true });
        document.addEventListener('pointercancel', onBridgePointerUp, { capture: true, passive: true });
        document.addEventListener('mousedown', onEditMouseDown, true);
        document.addEventListener('click', onEditClick, true);
        document.addEventListener('contextmenu', onBridgeContextMenu, false);
        document.addEventListener('wheel', onBridgeWheelSwipe, { passive: true });
      }
      window.addEventListener('error', function (ev) {
        var msg = String((ev && ev.message) || (ev && ev.error && ev.error.message) || '').trim();
        if (msg && !lastRuntimeErrorText) lastRuntimeErrorText = msg;
        if (typeof setTimeout === 'function') setTimeout(function () { evaluateAppHealth(false); }, 180);
      });
      window.addEventListener('unhandledrejection', function (ev) {
        var r = ev && ev.reason;
        var msg = String((r && r.message) || r || '').trim();
        if (msg && !lastRuntimeErrorText) lastRuntimeErrorText = msg;
        if (typeof setTimeout === 'function') setTimeout(function () { evaluateAppHealth(false); }, 180);
      });
    }
    if (typeof MutationObserver === 'function' && document.documentElement) {
      try {
        var crashMo = new MutationObserver(function () {
          if (lastReportedCrashSig || (document.querySelector && document.querySelector('vite-error-overlay'))) {
            evaluateAppHealth(false);
          }
        });
        crashMo.observe(document.documentElement, { childList: true, subtree: true });
      } catch (_) {
        /* ignore */
      }
    }
    if (typeof setTimeout === 'function') {
      setTimeout(function () { evaluateAppHealth(false); }, 650);
      setTimeout(function () { evaluateAppHealth(true); }, 3500);
    }
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('load', function () {
        if (typeof setTimeout === 'function') {
          setTimeout(function () { evaluateAppHealth(true); }, 600);
        } else {
          evaluateAppHealth(true);
        }
      }, { once: true });
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        notifyRoute(false);
      }, { once: true });
    }
  }
})();
