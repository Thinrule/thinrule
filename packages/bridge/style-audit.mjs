/* Thinrule Style & Token Lab Audit (MIT License) - Zero Runtime Dependencies */
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import zlib from 'node:zlib';

export const FRAMEWORK_NOISE_VAR_PREFIXES = Object.freeze([
  '--tw-',
  '--radix-',
  '--next-',
  '--chakra-',
  '--mantine-',
  '--sb-',
  '--docsearch-',
  '--framer-',
  '--webkit-',
  '--moz-',
  '--v-'
]);

const DEFAULT_MAX_STYLESHEETS = 12;
const DEFAULT_MAX_STYLESHEET_BYTES = 512 * 1024;
const DEFAULT_FETCH_TIMEOUT_MS = 5000;
const MAX_STYLESHEET_REDIRECTS = 3;
const MAX_CLUSTER_ITEMS = 30;
const MAX_OUTLIERS = 15;

const COLOR_PROPERTIES = new Set([
  'color',
  'background',
  'background-color',
  'border-color',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'outline-color',
  'fill',
  'stroke'
]);

const RADIUS_PROPERTIES = new Set([
  'border-radius',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius'
]);

const SPACING_PROPERTIES = new Set([
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'padding-inline',
  'padding-inline-start',
  'padding-inline-end',
  'padding-block',
  'padding-block-start',
  'padding-block-end',
  'gap',
  'row-gap',
  'column-gap'
]);

const IGNORED_KEYWORDS = new Set([
  'transparent',
  'inherit',
  'initial',
  'unset',
  'revert',
  'revert-layer',
  'currentcolor',
  'none',
  'auto',
  'normal'
]);

const NAMED_COLORS = Object.freeze({
  black: [0, 0, 0],
  white: [255, 255, 255],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
  silver: [192, 192, 192],
  darkgray: [169, 169, 169],
  darkgrey: [169, 169, 169],
  lightgray: [211, 211, 211],
  lightgrey: [211, 211, 211],
  dimgray: [105, 105, 105],
  dimgrey: [105, 105, 105],
  whitesmoke: [245, 245, 245],
  gainsboro: [220, 220, 220],
  red: [255, 0, 0],
  crimson: [220, 20, 60],
  darkred: [139, 0, 0],
  orange: [255, 165, 0],
  coral: [255, 127, 80],
  tomato: [255, 99, 71],
  gold: [255, 215, 0],
  yellow: [255, 255, 0],
  green: [0, 128, 0],
  lime: [0, 255, 0],
  teal: [0, 128, 128],
  cyan: [0, 255, 255],
  aqua: [0, 255, 255],
  blue: [0, 0, 255],
  navy: [0, 0, 128],
  royalblue: [65, 105, 225],
  dodgerblue: [30, 144, 255],
  skyblue: [135, 206, 235],
  indigo: [75, 0, 130],
  purple: [128, 0, 128],
  violet: [238, 130, 238],
  magenta: [255, 0, 255],
  fuchsia: [255, 0, 255],
  pink: [255, 192, 203],
  hotpink: [255, 105, 180],
  brown: [165, 42, 42]
});

const CONTAINER_AT_RULES = new Set([
  'media',
  'layer',
  'supports',
  'container',
  'scope',
  'starting-style',
  'document'
]);

const IGNORED_AT_RULES = new Set([
  'keyframes',
  '-webkit-keyframes',
  '-moz-keyframes',
  'font-face',
  'page',
  'property',
  'counter-style',
  'font-palette-values',
  'font-feature-values',
  'import',
  'charset',
  'namespace'
]);

function stripIpv6BracketsLocal(hostname) {
  const s = String(hostname || '');
  return s.startsWith('[') && s.endsWith(']') ? s.slice(1, -1) : s;
}

export function isFrameworkNoiseVar(name) {
  const trimmed = String(name || '').trim().toLowerCase();
  if (!trimmed.startsWith('--')) return false;
  return FRAMEWORK_NOISE_VAR_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
}

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function toHexByte(n) {
  return clampByte(n).toString(16).padStart(2, '0');
}

function formatAlpha(a) {
  const clamped = Math.max(0, Math.min(1, Number(a)));
  const rounded = Math.round(clamped * 100) / 100;
  return String(rounded);
}

function rgbToCanonical(r, g, b, a = 1) {
  const cr = clampByte(r);
  const cg = clampByte(g);
  const cb = clampByte(b);
  const ca = Math.max(0, Math.min(1, Number(a)));
  if (ca <= 0.001) return null;
  const hex = `#${toHexByte(cr)}${toHexByte(cg)}${toHexByte(cb)}`;
  const canonical = ca >= 0.995 ? hex : `rgba(${cr}, ${cg}, ${cb}, ${formatAlpha(ca)})`;
  return { r: cr, g: cg, b: cb, a: ca >= 0.995 ? 1 : Math.round(ca * 100) / 100, canonical, hex };
}

function parseAlphaToken(raw) {
  if (raw === undefined || raw === null || raw === '') return 1;
  const s = String(raw).trim();
  if (s.endsWith('%')) {
    const num = Number.parseFloat(s.slice(0, -1));
    return Number.isFinite(num) ? Math.max(0, Math.min(1, num / 100)) : 1;
  }
  const num = Number.parseFloat(s);
  return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 1;
}

function parseRgbChannel(raw) {
  const s = String(raw || '').trim();
  if (s.endsWith('%')) {
    const num = Number.parseFloat(s.slice(0, -1));
    return Number.isFinite(num) ? (num / 100) * 255 : NaN;
  }
  return Number.parseFloat(s);
}

function parseHueDegrees(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s.endsWith('rad')) return (Number.parseFloat(s) * 180) / Math.PI;
  if (s.endsWith('grad')) return Number.parseFloat(s) * 0.9;
  if (s.endsWith('turn')) return Number.parseFloat(s) * 360;
  return Number.parseFloat(s);
}

function hslToRgb(hDeg, sPct, lPct) {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(1, sPct / 100));
  const l = Math.max(0, Math.min(1, lPct / 100));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return [(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255];
}

function oklchToRgb(lRaw, cRaw, hRaw) {
  const L = String(lRaw).endsWith('%') ? Number.parseFloat(lRaw) / 100 : Number.parseFloat(lRaw);
  const C = String(cRaw).endsWith('%') ? (Number.parseFloat(cRaw) / 100) * 0.4 : Number.parseFloat(cRaw);
  const H = parseHueDegrees(hRaw);
  if (!Number.isFinite(L) || !Number.isFinite(C) || !Number.isFinite(H)) return null;
  const rad = (H * Math.PI) / 180;
  const a = C * Math.cos(rad);
  const b = C * Math.sin(rad);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  const toSrgb = (v) => {
    const clamped = Math.max(0, Math.min(1, v));
    return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  };
  return [toSrgb(lr) * 255, toSrgb(lg) * 255, toSrgb(lb) * 255];
}

function replaceNoiseVarsInColorFn(raw) {
  return raw.replace(/var\(\s*(--[a-zA-Z0-9_-]+)(?:\s*,\s*([^)]+))?\s*\)/g, (match, varName, fallback) => {
    if (!isFrameworkNoiseVar(varName)) return match;
    const fb = fallback ? fallback.trim() : '';
    if (fb && /^\d+(?:\.\d+)?%?$/.test(fb)) return fb;
    return '1';
  });
}

export function normalizeColor(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let s = raw.trim().replace(/\s*!important\s*$/i, '').trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  if (IGNORED_KEYWORDS.has(lower)) return null;

  if (Object.prototype.hasOwnProperty.call(NAMED_COLORS, lower)) {
    const [r, g, b] = NAMED_COLORS[lower];
    return rgbToCanonical(r, g, b, 1);
  }

  /* Hex: #rgb, #rgba, #rrggbb, #rrggbbaa */
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(s);
  if (hexMatch) {
    const hex = hexMatch[1];
    if (hex.length === 3 || hex.length === 4) {
      const r = Number.parseInt(hex[0] + hex[0], 16);
      const g = Number.parseInt(hex[1] + hex[1], 16);
      const b = Number.parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? Number.parseInt(hex[3] + hex[3], 16) / 255 : 1;
      return rgbToCanonical(r, g, b, a);
    }
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1;
    return rgbToCanonical(r, g, b, a);
  }

  /* Bare shadcn/ui HSL triplet: "221.2 83.2% 53.3%" */
  const bareHsl = /^(-?\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/.exec(s);
  if (bareHsl) {
    const [r, g, b] = hslToRgb(
      Number.parseFloat(bareHsl[1]),
      Number.parseFloat(bareHsl[2]),
      Number.parseFloat(bareHsl[3])
    );
    return rgbToCanonical(r, g, b, 1);
  }

  s = replaceNoiseVarsInColorFn(s);

  /* rgb(...) / rgba(...) */
  const rgbMatch = /^rgba?\(\s*([^)]+)\s*\)$/i.exec(s);
  if (rgbMatch) {
    const inner = rgbMatch[1].trim();
    if (inner.includes('var(')) return null;
    let alphaRaw = '1';
    let channelsStr = inner;
    if (inner.includes('/')) {
      const [ch, al] = inner.split('/');
      channelsStr = ch.trim();
      alphaRaw = al.trim();
    }
    const parts = channelsStr
      .split(/[\s,]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length < 3 || parts.length > 4) return null;
    const r = parseRgbChannel(parts[0]);
    const g = parseRgbChannel(parts[1]);
    const b = parseRgbChannel(parts[2]);
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
    const a = parts.length === 4 ? parseAlphaToken(parts[3]) : parseAlphaToken(alphaRaw);
    return rgbToCanonical(r, g, b, a);
  }

  /* hsl(...) / hsla(...) */
  const hslMatch = /^hsla?\(\s*([^)]+)\s*\)$/i.exec(s);
  if (hslMatch) {
    const inner = hslMatch[1].trim();
    if (inner.includes('var(')) return null;
    let alphaRaw = '1';
    let channelsStr = inner;
    if (inner.includes('/')) {
      const [ch, al] = inner.split('/');
      channelsStr = ch.trim();
      alphaRaw = al.trim();
    }
    const parts = channelsStr
      .split(/[\s,]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length < 3 || parts.length > 4) return null;
    const h = parseHueDegrees(parts[0]);
    const sat = Number.parseFloat(parts[1]);
    const light = Number.parseFloat(parts[2]);
    if (!Number.isFinite(h) || !Number.isFinite(sat) || !Number.isFinite(light)) return null;
    const a = parts.length === 4 ? parseAlphaToken(parts[3]) : parseAlphaToken(alphaRaw);
    const [r, g, b] = hslToRgb(h, sat, light);
    return rgbToCanonical(r, g, b, a);
  }

  /* oklch(...) */
  const oklchMatch = /^oklch\(\s*([^)]+)\s*\)$/i.exec(s);
  if (oklchMatch) {
    const inner = oklchMatch[1].trim();
    if (inner.includes('var(')) return null;
    let alphaRaw = '1';
    let channelsStr = inner;
    if (inner.includes('/')) {
      const [ch, al] = inner.split('/');
      channelsStr = ch.trim();
      alphaRaw = al.trim();
    }
    const parts = channelsStr.split(/\s+/).filter(Boolean);
    if (parts.length < 3) return null;
    const rgb = oklchToRgb(parts[0], parts[1], parts[2]);
    if (!rgb) return null;
    const a = parseAlphaToken(alphaRaw);
    return rgbToCanonical(rgb[0], rgb[1], rgb[2], a);
  }

  return null;
}

export function isGrayColor(color) {
  if (!color) return false;
  const { r, g, b } = color;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  if (chroma <= 10) return true;
  if (max <= 64 && chroma <= 32) return true;
  const l = (max + min) / 510;
  const d = chroma / 255;
  const hslSat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return chroma <= 42 && hslSat <= 0.36;
}

function colorDistance(c1, c2) {
  const rmean = (c1.r + c2.r) / 2;
  const dr = c1.r - c2.r;
  const dg = c1.g - c2.g;
  const db = c1.b - c2.b;
  const rgbDist = Math.sqrt(
    (2 + rmean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rmean) / 256) * db * db
  );
  const alphaPenalty = Math.abs((c1.a ?? 1) - (c2.a ?? 1)) * 255;
  return rgbDist + alphaPenalty;
}

function formatNumber(n) {
  return String(Number(n.toFixed(2)));
}

export function normalizeLength(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim().replace(/\s*!important\s*$/i, '').trim().toLowerCase();
  if (!s || IGNORED_KEYWORDS.has(s)) return null;
  const match = /^(-?(?:\d+(?:\.\d+)?|\.\d+))(px|rem|em|%)$/.exec(s);
  if (!match) return null;
  const num = Number.parseFloat(match[1]);
  const unit = match[2];
  if (!Number.isFinite(num) || num <= 0) return null;
  if (unit === 'px') {
    const rounded = Number(num.toFixed(2));
    return { value: `${formatNumber(rounded)}px`, px: rounded, unit: 'px' };
  }
  if (unit === 'rem') {
    const px = Number((num * 16).toFixed(2));
    return { value: `${formatNumber(px)}px`, px, unit: 'rem', original: `${formatNumber(num)}rem` };
  }
  return { value: `${formatNumber(num)}${unit}`, px: null, unit };
}

function isStandardScalePx(px) {
  if (typeof px !== 'number' || !Number.isFinite(px)) return true;
  if (px >= 999) return true;
  if (px === 1 || px === 2 || px === 6) return true;
  return Math.abs(px % 4) < 0.001;
}

function extractVarReferences(value) {
  const refs = [];
  const str = String(value || '');
  let idx = 0;
  while (idx < str.length) {
    const start = str.indexOf('var(', idx);
    if (start === -1) break;
    let depth = 1;
    let pos = start + 4;
    let quote = null;
    while (pos < str.length && depth > 0) {
      const ch = str[pos];
      if (quote) {
        if (ch === '\\') pos += 1;
        else if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '(') {
        depth += 1;
      } else if (ch === ')') {
        depth -= 1;
      }
      pos += 1;
    }
    if (depth === 0) {
      const inner = str.slice(start + 4, pos - 1).trim();
      const parts = splitTopLevel(inner, ',');
      const name = (parts[0] || '').trim();
      const fallback = parts.length > 1 ? parts.slice(1).join(',').trim() : null;
      if (name.startsWith('--')) {
        refs.push({ name, fallback: fallback || null });
      }
      idx = pos;
    } else {
      break;
    }
  }
  return refs;
}

function extractColorLiteralsFromValue(value) {
  const cleaned = replaceNoiseVarsInColorFn(String(value || '').replace(/\s*!important\s*$/i, '').trim());
  if (!cleaned) return [];
  const direct = normalizeColor(cleaned);
  if (direct) return [direct];

  /* Strip url(...) so file paths or data URIs aren't parsed as colors */
  const withoutUrls = cleaned.replace(/url\([^)]*\)/gi, ' ');
  const found = [];
  const seen = new Set();

  const fnRe = /(?:rgba?|hsla?|oklch)\([^)]*\)/gi;
  let match;
  while ((match = fnRe.exec(withoutUrls)) !== null) {
    const parsed = normalizeColor(match[0]);
    if (parsed && !seen.has(parsed.canonical)) {
      seen.add(parsed.canonical);
      found.push(parsed);
    }
  }

  const hexRe = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})\b/gi;
  while ((match = hexRe.exec(withoutUrls)) !== null) {
    const parsed = normalizeColor(match[0]);
    if (parsed && !seen.has(parsed.canonical)) {
      seen.add(parsed.canonical);
      found.push(parsed);
    }
  }

  /* Check standalone named colors (outside functional calls) */
  const strippedFns = withoutUrls.replace(fnRe, ' ').replace(hexRe, ' ');
  const wordTokens = strippedFns.split(/[\s,/]+/).filter(Boolean);
  for (const tok of wordTokens) {
    const low = tok.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(NAMED_COLORS, low)) {
      const parsed = normalizeColor(low);
      if (parsed && !seen.has(parsed.canonical)) {
        seen.add(parsed.canonical);
        found.push(parsed);
      }
    }
  }

  return found;
}

function extractLengthLiteralsFromValue(value) {
  const cleaned = String(value || '')
    .replace(/\s*!important\s*$/i, '')
    .replace(/\//g, ' ')
    .trim();
  if (!cleaned || cleaned.includes('var(') || /calc\(/i.test(cleaned)) return [];
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const found = [];
  const seen = new Set();
  for (const tok of tokens) {
    const parsed = normalizeLength(tok);
    if (parsed && !seen.has(parsed.value)) {
      seen.add(parsed.value);
      found.push(parsed);
    }
  }
  return found;
}

function splitTopLevel(input, delimiter) {
  const parts = [];
  let buf = '';
  let parenDepth = 0;
  let quote = null;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      buf += ch;
      if (ch === '\\' && i + 1 < input.length) {
        buf += input[++i];
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buf += ch;
      continue;
    }
    if (ch === '\\' && i + 1 < input.length) {
      buf += ch + input[++i];
      continue;
    }
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    if (ch === delimiter && parenDepth === 0) {
      parts.push(buf);
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf) parts.push(buf);
  return parts;
}

function isThemeScopeSelector(selector) {
  const parts = splitTopLevel(String(selector || ''), ',');
  for (const rawPart of parts) {
    const sel = rawPart.trim().toLowerCase();
    if (!sel) continue;
    if (
      sel === ':root' ||
      sel === ':host' ||
      sel === 'html' ||
      sel === 'body' ||
      sel.startsWith(':root') ||
      sel.startsWith(':host') ||
      sel.startsWith('html.') ||
      sel.startsWith('html[') ||
      sel.startsWith('body.') ||
      sel.startsWith('body[') ||
      /\[data-(?:theme|mode|color-scheme|color-mode)\b/.test(sel) ||
      /(?:^|\s)\.(?:dark|light|theme-[a-z0-9_-]+)(?:$|\s|:|\[|\.)/.test(sel)
    ) {
      return true;
    }
  }
  return false;
}

const SINGLE_UTILITY_RE = new RegExp(
  '^\\.(?:[a-z0-9_\\[\\]\\\\:-]+\\\\:)*(?:' +
    '(?:bg|text|border|outline|ring|fill|stroke|from|via|to)-(?:' +
      'white|black|transparent|current|inherit|' +
      '(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|primary|secondary|accent|muted|surface|background|foreground|card|popover|destructive|input|border|brand|danger|success|warning|info)(?:-(?:\\d{2,3}|foreground))?(?:\\\\\\/\\d+)?|' +
      '\\\\\\[.+\\\\\\]' +
    ')|' +
    '(?:p|px|py|pt|pr|pb|pl|ps|pe|gap|gap-x|gap-y|space-x|space-y|m|mx|my|mt|mr|mb|ml)-(?:' +
      '\\d+(?:\\\\\\.\\d+)?|px|auto|full|\\\\\\[.+\\\\\\]' +
    ')|' +
    'rounded(?:-(?:none|xs|sm|md|lg|xl|2xl|3xl|full|t|r|b|l|tl|tr|br|bl|s|e|ss|se|ee|es)(?:-(?:none|xs|sm|md|lg|xl|2xl|3xl|full))?|-(?:\\\\\\[.+\\\\\\]))?' +
  ')$',
  'i'
);

export function isUtilitySelector(selector) {
  const parts = splitTopLevel(String(selector || ''), ',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return false;

  return parts.every((rawSel) => {
    /* Strip trailing Tailwind space-* child combinator */
    let sel = rawSel.replace(/\s*>\s*:not\(\[hidden\]\)\s*~\s*:not\(\[hidden\]\)\s*$/, '').trim();
    /* Strip outer :where(...) / :is(...) wrappers used by Tailwind v4 */
    sel = sel.replace(/^:(?:where|is)\((.+)\)$/, '$1').trim();
    /* Strip trailing pseudo-classes and pseudo-elements (unescaped ':' only) */
    sel = stripUnescapedPseudos(sel);
    if (!sel.startsWith('.')) return false;
    /* Must not contain combinators outside brackets */
    if (/[\s>+~]/.test(sel)) return false;
    return SINGLE_UTILITY_RE.test(sel);
  });
}

function isArbitraryBracketUtility(selector) {
  return isUtilitySelector(selector) && /\\\[.+\\\]/.test(String(selector || ''));
}

function stripUnescapedPseudos(sel) {
  let out = '';
  let bracketDepth = 0;
  for (let i = 0; i < sel.length; i += 1) {
    const ch = sel[i];
    if (ch === '\\' && i + 1 < sel.length) {
      out += ch + sel[++i];
      continue;
    }
    if (ch === '[') bracketDepth += 1;
    else if (ch === ']' && bracketDepth > 0) bracketDepth -= 1;
    if (ch === ':' && bracketDepth === 0) {
      break;
    }
    out += ch;
  }
  return out.trim();
}

function stripCssComments(css) {
  let out = '';
  let quote = null;
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < css.length) {
        out += css[++i];
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      continue;
    }
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end === -1) break;
      i = end + 1;
      out += ' ';
      continue;
    }
    out += ch;
  }
  return out;
}

function parseCssDeclarations(cssText, source) {
  const clean = stripCssComments(String(cssText || ''));
  const declarations = [];
  const stack = [];
  let buf = '';
  let quote = null;
  let parenDepth = 0;

  const isIgnoredContext = () => stack.some((frame) => frame.kind === 'ignore');
  const currentSelector = () => {
    for (let i = stack.length - 1; i >= 0; i -= 1) {
      if (stack[i].kind === 'rule') return stack[i].selector;
    }
    return '';
  };

  const emitDecl = (raw) => {
    if (isIgnoredContext()) return;
    const selector = currentSelector();
    if (!selector) return;
    const colonIdx = raw.indexOf(':');
    if (colonIdx === -1) return;
    const property = raw.slice(0, colonIdx).trim();
    const value = raw.slice(colonIdx + 1).trim();
    if (!property || !value) return;
    declarations.push({
      selector,
      property: property.startsWith('--') ? property : property.toLowerCase(),
      value,
      source,
      isInline: false
    });
  };

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (quote) {
      buf += ch;
      if (ch === '\\' && i + 1 < clean.length) {
        buf += clean[++i];
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buf += ch;
      continue;
    }
    if (ch === '\\' && i + 1 < clean.length) {
      buf += ch + clean[++i];
      continue;
    }
    if (ch === '(') {
      parenDepth += 1;
      buf += ch;
      continue;
    }
    if (ch === ')') {
      if (parenDepth > 0) parenDepth -= 1;
      buf += ch;
      continue;
    }

    if (parenDepth === 0 && ch === '{') {
      const prelude = buf.trim();
      buf = '';
      if (prelude.startsWith('@')) {
        const atMatch = /^@([a-z0-9_-]+)/i.exec(prelude);
        const atName = atMatch ? atMatch[1].toLowerCase() : '';
        if (atName === 'theme') {
          stack.push({ kind: 'rule', selector: ':root' });
        } else if (IGNORED_AT_RULES.has(atName)) {
          stack.push({ kind: 'ignore', selector: '' });
        } else if (CONTAINER_AT_RULES.has(atName)) {
          stack.push({ kind: 'wrapper', selector: '' });
        } else {
          stack.push({ kind: 'ignore', selector: '' });
        }
      } else {
        const parentSel = currentSelector();
        let nextSel = prelude;
        if (parentSel && prelude.includes('&')) {
          nextSel = prelude.replace(/&/g, parentSel);
        } else if (parentSel) {
          nextSel = `${parentSel} ${prelude}`;
        }
        stack.push({ kind: 'rule', selector: nextSel });
      }
      continue;
    }

    if (parenDepth === 0 && ch === ';') {
      const stmt = buf.trim();
      buf = '';
      if (stmt && !stmt.startsWith('@')) {
        emitDecl(stmt);
      }
      continue;
    }

    if (parenDepth === 0 && ch === '}') {
      const stmt = buf.trim();
      buf = '';
      if (stmt && !stmt.startsWith('@')) {
        emitDecl(stmt);
      }
      if (stack.length > 0) stack.pop();
      continue;
    }

    buf += ch;
  }

  return declarations;
}

function stripHtmlNonMarkupBlocks(html) {
  return String(html || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
}

function extractInlineStyleTags(html) {
  const cleaned = stripHtmlNonMarkupBlocks(html);
  const blocks = [];
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let match;
  let idx = 0;
  while ((match = re.exec(cleaned)) !== null) {
    const css = match[1].trim();
    if (css) {
      idx += 1;
      blocks.push({ source: `inline-style-tag#${idx}`, css });
    }
  }
  return blocks;
}

function extractInlineStyleAttributes(html) {
  const cleaned = stripHtmlNonMarkupBlocks(html).replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  const declarations = [];
  const tagRe = /<([a-z][a-z0-9:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  let tagMatch;
  while ((tagMatch = tagRe.exec(cleaned)) !== null) {
    const tag = tagMatch[1].toLowerCase();
    const attrs = tagMatch[2];
    const styleMatch = /(?:^|\s)style\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    if (!styleMatch) continue;
    const styleStr = decodeHtmlEntities((styleMatch[1] ?? styleMatch[2] ?? '').trim());
    if (!styleStr) continue;
    const parts = splitTopLevel(styleStr, ';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx === -1) continue;
      const property = trimmed.slice(0, colonIdx).trim();
      const value = trimmed.slice(colonIdx + 1).trim();
      if (!property || !value) continue;
      declarations.push({
        selector: tag,
        property: property.startsWith('--') ? property : property.toLowerCase(),
        value,
        source: `inline-style (<${tag}>)`,
        isInline: true
      });
    }
  }
  return declarations;
}

function categorizeSemanticToken(name, resolvedValue) {
  const lowerName = String(name || '').toLowerCase();
  const parsedColor = normalizeColor(resolvedValue);
  if (parsedColor) {
    return { category: 'color', parsedColor, parsedLength: null, canonical: parsedColor.canonical };
  }
  const parsedLength = normalizeLength(resolvedValue);
  if (parsedLength) {
    if (/radius|rounded|corner/.test(lowerName)) {
      return { category: 'radius', parsedColor: null, parsedLength, canonical: parsedLength.value };
    }
    if (/space|spacing|gap|pad|padding|margin|gutter|inset/.test(lowerName)) {
      return { category: 'spacing', parsedColor: null, parsedLength, canonical: parsedLength.value };
    }
  }
  return { category: 'other', parsedColor: null, parsedLength, canonical: String(resolvedValue || '').trim() };
}

function resolveVarValue(rawValue, rawMap, depth = 0, seen = new Set()) {
  const trimmed = String(rawValue || '').replace(/\s*!important\s*$/i, '').trim();
  if (depth > 5) return trimmed;
  const exactVar = /^var\(\s*(--[a-zA-Z0-9_-]+)(?:\s*,\s*([^)]+))?\s*\)$/.exec(trimmed);
  if (!exactVar) return trimmed;
  const refName = exactVar[1];
  const fallback = exactVar[2] ? exactVar[2].trim() : '';
  if (seen.has(refName)) return fallback || trimmed;
  if (rawMap.has(refName)) {
    const nextSeen = new Set(seen);
    nextSeen.add(refName);
    return resolveVarValue(rawMap.get(refName), rawMap, depth + 1, nextSeen);
  }
  return fallback || trimmed;
}

function getPropertyCategory(property) {
  if (COLOR_PROPERTIES.has(property)) return 'color';
  if (RADIUS_PROPERTIES.has(property)) return 'radius';
  if (SPACING_PROPERTIES.has(property)) return 'spacing';
  return null;
}

function findNearestToken(category, parsed, semanticTokens) {
  if (category === 'color' && parsed) {
    let best = null;
    let minDist = Infinity;
    for (const tok of semanticTokens) {
      if (tok.category !== 'color' || !tok.parsedColor) continue;
      const dist = colorDistance(parsed, tok.parsedColor);
      if (dist < minDist) {
        minDist = dist;
        best = tok;
      }
    }
    if (!best) return null;
    if (minDist <= 0.5) {
      return { name: best.name, value: best.canonical, delta: 'exact match', distance: 0 };
    }
    if (minDist <= 95) {
      const pct = Math.max(1, Math.round((minDist / 765) * 100));
      return {
        name: best.name,
        value: best.canonical,
        delta: `~${pct}% color delta`,
        distance: Math.round(minDist)
      };
    }
    return null;
  }

  if ((category === 'radius' || category === 'spacing') && parsed && typeof parsed.px === 'number') {
    if (parsed.px >= 900) return null;
    let best = null;
    let minAbs = Infinity;
    let bestDiff = 0;
    for (const tok of semanticTokens) {
      if (tok.category !== category || !tok.parsedLength || typeof tok.parsedLength.px !== 'number') continue;
      if (tok.parsedLength.px >= 900) continue;
      const diff = parsed.px - tok.parsedLength.px;
      const absDiff = Math.abs(diff);
      if (absDiff < minAbs) {
        minAbs = absDiff;
        bestDiff = diff;
        best = tok;
      }
    }
    if (!best) return null;
    if (minAbs < 0.01) {
      return { name: best.name, value: best.canonical, delta: 'exact match', distance: 0 };
    }
    if (minAbs <= 8) {
      const sign = bestDiff > 0 ? '+' : '-';
      return {
        name: best.name,
        value: best.canonical,
        delta: `${sign}${formatNumber(minAbs)}px`,
        distance: Number(minAbs.toFixed(2))
      };
    }
    return null;
  }

  return null;
}

function addClusterEntry(map, key, extra, { backedByToken = false, tokenName = null } = {}) {
  let entry = map.get(key);
  if (!entry) {
    entry = {
      value: key,
      ...extra,
      count: 0,
      backedByToken: false,
      tokens: new Set()
    };
    map.set(key, entry);
  }
  entry.count += 1;
  if (backedByToken) {
    entry.backedByToken = true;
    if (tokenName) entry.tokens.add(tokenName);
  }
}

function serializeClusters(map) {
  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || String(a.value).localeCompare(String(b.value)))
    .slice(0, MAX_CLUSTER_ITEMS)
    .map((entry) => {
      const out = {
        value: entry.value,
        count: entry.count,
        backedByToken: entry.backedByToken,
        tokens: Array.from(entry.tokens).sort()
      };
      if (typeof entry.px === 'number') out.px = entry.px;
      return out;
    });
}

function recordOutlier(outlierMap, { category, property, value, source, nearestToken, reason, isInline }) {
  const key = `${category}|${value}`;
  let existing = outlierMap.get(key);
  if (!existing) {
    existing = {
      property,
      value,
      count: 0,
      source,
      nearestToken: nearestToken || null,
      reason,
      _isInline: Boolean(isInline),
      _category: category
    };
    outlierMap.set(key, existing);
  }
  existing.count += 1;
  if (isInline && !existing._isInline) {
    existing._isInline = true;
    existing.source = source;
  }
  if (nearestToken && (!existing.nearestToken || nearestToken.distance < existing.nearestToken.distance)) {
    existing.nearestToken = nearestToken;
    existing.reason = reason;
  }
}

const OKLCH_NEUTRAL_HINT_RE = /\b(?:white|black|gray|grey|slate|zinc|neutral|stone|transparent)\b|#[0-9a-f]{3,8}\b|--(?:border|divider|muted|faint|ink|fg|bg|surface|canvas|row|shell|seam|gray|slate|zinc|neutral|hairline|line|mark|ring|lip|contact|drop|ctrl|active|hover)/i;

export function analyzeCraftSignalsFromCss(cssText = '') {
  const raw = String(cssText || '');
  const stripped = raw.replace(/\/\*[\s\S]*?\*\//g, '');

  let oklchNeutralRiskCount = 0;
  for (const m of stripped.matchAll(/color-mix\(\s*in\s+oklch\s*,([^)]+)\)/gi)) {
    const args = String(m[1] || '');
    const hexes = args.match(/#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})\b/gi) || [];
    const hasChromaticHex = hexes.some((h) => {
      const rawHex = h.slice(1);
      const r = rawHex.length === 3 ? parseInt(rawHex[0] + rawHex[0], 16) : parseInt(rawHex.slice(0, 2), 16);
      const g = rawHex.length === 3 ? parseInt(rawHex[1] + rawHex[1], 16) : parseInt(rawHex.slice(2, 4), 16);
      const b = rawHex.length === 3 ? parseInt(rawHex[2] + rawHex[2], 16) : parseInt(rawHex.slice(4, 6), 16);
      return Math.max(r, g, b) - Math.min(r, g, b) > 18;
    });
    if (hasChromaticHex || /\b(?:accent|brand|primary|danger|warning|success|red|blue|green|orange|yellow|purple|violet|pink|cyan|teal|emerald|amber|indigo|rose)\b/i.test(args)) {
      continue;
    }
    const isGrayHex = /#([0-9a-f])\1\1\b|#([0-9a-f]{2})\2\2(?:[0-9a-f]{2})?\b/i.test(args);
    const hasLowChromaOklch = /oklch\([^)]*\s0(?:\.0\d*)?\s/i.test(args);
    if (isGrayHex || hasLowChromaOklch || OKLCH_NEUTRAL_HINT_RE.test(args)) {
      oklchNeutralRiskCount += 1;
    }
  }

  let srgbNeutralMixCount = 0;
  for (const m of stripped.matchAll(/color-mix\(\s*in\s+srgb\s*,([^)]+)\)/gi)) {
    if (OKLCH_NEUTRAL_HINT_RE.test(String(m[1] || ''))) {
      srgbNeutralMixCount += 1;
    }
  }

  const oklabMixCount = (stripped.match(/color-mix\(\s*in\s+oklab\s*,/gi) || []).length;
  const hasTextBoxTrim = /\btext-box(?:-trim)?\s*:\s*trim-/i.test(stripped);
  const hasStartingStyle = /@starting-style\b/i.test(stripped);
  const hasAllowDiscreteInShorthand = /\btransition\s*:[^;{}]*\ballow-discrete\b/i.test(stripped);
  const hasDetailsTransition = /\binterpolate-size\s*:\s*allow-keywords\b|::details-content\b/i.test(stripped);
  const hasReducedMotionGuard = /@media[^{]*prefers-reduced-motion\b/i.test(stripped);
  const paddingBoxCount = (stripped.match(/\bbackground-clip\s*:\s*padding-box\b/gi) || []).length;
  const onePxBorderCount = (stripped.match(/\bborder(?:-(?:top|bottom|left|right|block|inline)(?:-(?:start|end))?)?\s*:\s*1px\s+solid\b|0\s+0\s+0\s+1px\b/gi) || []).length;
  const motionRuleCount = (stripped.match(/\b(?:transition|animation)\s*:/gi) || []).length;

  let activeButtonRuleCount = 0;
  for (const m of stripped.matchAll(/([^{};]*:active[^{};]*)\{([^}]*)\}/gi)) {
    const body = String(m[2] || '').trim();
    if (!body) continue;
    const hasRealFeedback = /\b(?:scale|transform\s*:\s*(?!none\b)|box-shadow|background|opacity|border-color|outline|filter)\b/i.test(body);
    if (hasRealFeedback) activeButtonRuleCount += 1;
  }

  let retinaHairlineCount = 0;
  for (const m of stripped.matchAll(/@media[^{]*(?:min-resolution\s*:\s*2dppx|-webkit-min-device-pixel-ratio\s*:\s*2)[^{]*\{([\s\S]*?)\}\s*\}/gi)) {
    retinaHairlineCount += (String(m[1] || '').match(/0\.5px\b/gi) || []).length;
  }
  if (retinaHairlineCount === 0 && /@media[^{]*(?:min-resolution\s*:\s*2dppx|-webkit-min-device-pixel-ratio\s*:\s*2)/i.test(stripped)) {
    const idx = stripped.search(/@media[^{]*(?:min-resolution\s*:\s*2dppx|-webkit-min-device-pixel-ratio\s*:\s*2)/i);
    if (idx >= 0) {
      const slice = stripped.slice(idx, idx + 12000);
      retinaHairlineCount = (slice.match(/0\.5px\b/gi) || []).length;
    }
  }

  let heavyStaticShadowCount = 0;
  for (const m of stripped.matchAll(/([^{};]+)\{([^}]*box-shadow[^}]*)\}/gi)) {
    const sel = String(m[1] || '');
    const body = String(m[2] || '');
    if (/(?:modal|popover|dialog|dock|frame|tooltip|dropdown|:hover|dark)/i.test(sel)) continue;
    const shadowMatch = body.match(/box-shadow\s*:\s*([^;]+)/i);
    if (!shadowMatch) continue;
    const val = shadowMatch[1];
    const blurMatch = val.match(/(?:^|,)\s*-?\d+(?:\.\d+)?(?:px)?\s+-?\d+(?:\.\d+)?(?:px)?\s+(\d+(?:\.\d+)?)px/);
    const alphaMatch = val.match(/rgba?\([^)]*(?:,\s*|\/\s*)(0?\.\d+|1)\s*\)/);
    if (blurMatch && Number(blurMatch[1]) >= 18 && (!alphaMatch || Number(alphaMatch[1]) >= 0.08)) {
      heavyStaticShadowCount += 1;
    }
  }

  return {
    oklchNeutralRiskCount,
    srgbNeutralMixCount,
    oklabMixCount,
    hasTextBoxTrim,
    hasStartingStyle,
    hasAllowDiscreteInShorthand,
    hasDetailsTransition,
    hasReducedMotionGuard,
    activeButtonRuleCount,
    paddingBoxCount,
    retinaHairlineCount,
    onePxBorderCount,
    heavyStaticShadowCount,
    motionRuleCount
  };
}

export function analyzeStylesFromHtmlAndCss({ html = '', stylesheets = [], computedSamples = null } = {}) {
  const allDeclarations = [];
  const rawCssParts = [];

  /* 1. Parse <style> blocks embedded in HTML */
  const inlineStyleTags = extractInlineStyleTags(html);
  for (const block of inlineStyleTags) {
    rawCssParts.push(block.css);
    allDeclarations.push(...parseCssDeclarations(block.css, block.source));
  }

  /* 2. Parse external/passed stylesheets */
  const normalizedSheets = Array.isArray(stylesheets) ? stylesheets : [];
  for (let i = 0; i < normalizedSheets.length; i += 1) {
    const item = normalizedSheets[i];
    if (typeof item === 'string') {
      rawCssParts.push(item);
      allDeclarations.push(...parseCssDeclarations(item, `stylesheet#${i + 1}`));
    } else if (item && typeof item === 'object' && typeof (item.css ?? item.content) === 'string') {
      const src = item.url || item.href || item.source || `stylesheet#${i + 1}`;
      rawCssParts.push(item.css ?? item.content);
      allDeclarations.push(...parseCssDeclarations(item.css ?? item.content, src));
    }
  }
  const craftSignals = analyzeCraftSignalsFromCss(rawCssParts.join('\n'));

  /* 3. Parse inline style="..." attributes from HTML */
  allDeclarations.push(...extractInlineStyleAttributes(html));

  /* 4. Extract custom properties & filter framework noise */
  const noiseVars = new Set();
  const rawTokenMap = new Map();
  const tokenMetaMap = new Map();

  for (const decl of allDeclarations) {
    if (!decl.property.startsWith('--')) continue;
    if (isFrameworkNoiseVar(decl.property)) {
      noiseVars.add(decl.property);
      continue;
    }
    if (!decl.isInline && isThemeScopeSelector(decl.selector)) {
      const isRootLike = /^(:root|:host|html)\b/i.test(decl.selector.trim());
      if (!rawTokenMap.has(decl.property) || isRootLike) {
        rawTokenMap.set(decl.property, decl.value);
        tokenMetaMap.set(decl.property, {
          name: decl.property,
          rawValue: decl.value,
          scope: decl.selector,
          source: decl.source
        });
      }
    }
  }

  /* Include custom properties from Playwright computedSamples if provided */
  if (computedSamples && typeof computedSamples === 'object') {
    if (Array.isArray(computedSamples.noiseVars)) {
      for (const nv of computedSamples.noiseVars) {
        if (isFrameworkNoiseVar(nv)) noiseVars.add(String(nv));
      }
    }
    const rawRootVars = computedSamples.rootVars;
    const rootVarEntries = Array.isArray(rawRootVars)
      ? rawRootVars.map((item) => [item && item.name, item && item.value])
      : rawRootVars && typeof rawRootVars === 'object'
        ? Object.entries(rawRootVars)
        : [];
    for (const [name, value] of rootVarEntries) {
      if (!name || !String(name).startsWith('--')) continue;
      if (isFrameworkNoiseVar(name)) {
        noiseVars.add(String(name));
        continue;
      }
      if (!rawTokenMap.has(name) && value) {
        rawTokenMap.set(name, String(value));
        tokenMetaMap.set(name, {
          name,
          rawValue: String(value),
          scope: ':root',
          source: 'computed-dom'
        });
      }
    }
  }

  const semanticTokens = [];
  const tokenByName = new Map();
  const tokenValuesByCategory = {
    color: new Map(),
    radius: new Map(),
    spacing: new Map()
  };

  for (const [name, meta] of tokenMetaMap.entries()) {
    const resolved = resolveVarValue(meta.rawValue, rawTokenMap);
    const info = categorizeSemanticToken(name, resolved);
    const tok = {
      name,
      value: meta.rawValue,
      resolvedValue: resolved,
      canonical: info.canonical,
      category: info.category,
      scope: meta.scope,
      parsedColor: info.parsedColor,
      parsedLength: info.parsedLength
    };
    semanticTokens.push(tok);
    tokenByName.set(name, tok);
    if (info.category === 'color' || info.category === 'radius' || info.category === 'spacing') {
      if (!tokenValuesByCategory[info.category].has(info.canonical)) {
        tokenValuesByCategory[info.category].set(info.canonical, []);
      }
      tokenValuesByCategory[info.category].get(info.canonical).push(name);
    }
  }

  const semanticTokenCount = semanticTokens.length;
  const mode = semanticTokenCount >= 3 ? 'Full' : 'Computed-only';
  const hasCategoryTokens = {
    color: tokenValuesByCategory.color.size > 0,
    radius: tokenValuesByCategory.radius.size > 0,
    spacing: tokenValuesByCategory.spacing.size > 0
  };

  /* 5. Walk style declarations, classify into 4 buckets, cluster, and collect outliers */
  const classification = {
    token: 0,
    utility: 0,
    local_rule: 0,
    unbound_hardcoded: 0
  };

  const grayClusters = new Map();
  const accentClusters = new Map();
  const radiusClusters = new Map();
  const spacingClusters = new Map();
  const outlierMap = new Map();
  const staticSeenValues = {
    color: new Set(),
    radius: new Set(),
    spacing: new Set()
  };

  const recordValueCluster = (category, parsed, opts) => {
    if (category === 'color') {
      staticSeenValues.color.add(parsed.canonical);
      if (isGrayColor(parsed)) {
        addClusterEntry(grayClusters, parsed.canonical, {}, opts);
      } else {
        addClusterEntry(accentClusters, parsed.canonical, {}, opts);
      }
    } else if (category === 'radius') {
      staticSeenValues.radius.add(parsed.value);
      addClusterEntry(radiusClusters, parsed.value, { px: parsed.px }, opts);
    } else if (category === 'spacing') {
      staticSeenValues.spacing.add(parsed.value);
      addClusterEntry(spacingClusters, parsed.value, { px: parsed.px }, opts);
    }
  };

  for (const decl of allDeclarations) {
    if (decl.property.startsWith('--')) continue;
    const category = getPropertyCategory(decl.property);
    if (!category) continue;

    const varRefs = extractVarReferences(decl.value);
    for (const ref of varRefs) {
      if (isFrameworkNoiseVar(ref.name)) noiseVars.add(ref.name);
    }
    const semanticRefs = varRefs.filter((ref) => !isFrameworkNoiseVar(ref.name));

    if (semanticRefs.length > 0) {
      classification.token += 1;
      for (const ref of semanticRefs) {
        const tok = tokenByName.get(ref.name);
        if (tok) {
          if (category === 'color' && tok.parsedColor) {
            recordValueCluster('color', tok.parsedColor, { backedByToken: true, tokenName: tok.name });
          } else if (category === 'radius' && tok.parsedLength) {
            recordValueCluster('radius', tok.parsedLength, { backedByToken: true, tokenName: tok.name });
          } else if (category === 'spacing' && tok.parsedLength) {
            recordValueCluster('spacing', tok.parsedLength, { backedByToken: true, tokenName: tok.name });
          }
        } else if (ref.fallback) {
          if (category === 'color') {
            for (const c of extractColorLiteralsFromValue(ref.fallback)) {
              recordValueCluster('color', c, { backedByToken: true, tokenName: ref.name });
            }
          } else {
            for (const len of extractLengthLiteralsFromValue(ref.fallback)) {
              recordValueCluster(category, len, { backedByToken: true, tokenName: ref.name });
            }
          }
        }
      }
      continue;
    }

    const parsedValues =
      category === 'color'
        ? extractColorLiteralsFromValue(decl.value)
        : extractLengthLiteralsFromValue(decl.value);

    if (parsedValues.length === 0) continue;

    const isUtility = !decl.isInline && isUtilitySelector(decl.selector);
    const isArbUtility = isUtility && isArbitraryBracketUtility(decl.selector);

    if (decl.isInline) {
      classification.unbound_hardcoded += 1;
      for (const parsed of parsedValues) {
        const canonical = category === 'color' ? parsed.canonical : parsed.value;
        recordValueCluster(category, parsed, { backedByToken: false });
        const nearest = findNearestToken(category, parsed, semanticTokens);
        const reason = nearest
          ? `inline style literal (${nearest.delta === 'exact match' ? `matches ${nearest.name}` : `close to ${nearest.name}, ${nearest.delta}`})`
          : 'inline style literal';
        recordOutlier(outlierMap, {
          category,
          property: decl.property,
          value: canonical,
          source: decl.source,
          nearestToken: nearest,
          reason,
          isInline: true
        });
      }
      continue;
    }

    if (isUtility) {
      classification.utility += 1;
      for (const parsed of parsedValues) {
        const canonical = category === 'color' ? parsed.canonical : parsed.value;
        recordValueCluster(category, parsed, { backedByToken: false });
        if (isArbUtility) {
          const nearest = findNearestToken(category, parsed, semanticTokens);
          const reason = nearest
            ? `arbitrary utility value (${nearest.delta === 'exact match' ? `matches ${nearest.name}` : `close to ${nearest.name}, ${nearest.delta}`})`
            : 'arbitrary bracket utility literal';
          recordOutlier(outlierMap, {
            category,
            property: decl.property,
            value: canonical,
            source: `${decl.source} (${decl.selector})`,
            nearestToken: nearest,
            reason,
            isInline: false
          });
        }
      }
      continue;
    }

    /* Standard component / local CSS selector with literal value */
    let declIsUnbound = false;
    const localOutlierCandidates = [];

    for (const parsed of parsedValues) {
      const canonical = category === 'color' ? parsed.canonical : parsed.value;
      recordValueCluster(category, parsed, { backedByToken: false });
      const nearest = findNearestToken(category, parsed, semanticTokens);
      const offScale = category !== 'color' && typeof parsed.px === 'number' && !isStandardScalePx(parsed.px);

      if (nearest) {
        declIsUnbound = true;
        const reason =
          nearest.delta === 'exact match'
            ? `hardcoded literal matching ${nearest.name} without var()`
            : `close to ${nearest.name} (${nearest.delta})`;
        localOutlierCandidates.push({ canonical, nearest, reason });
      } else if (category === 'color' && hasCategoryTokens.color) {
        declIsUnbound = true;
        localOutlierCandidates.push({
          canonical,
          nearest: null,
          reason: 'hardcoded color outside declared tokens'
        });
      } else if (offScale) {
        declIsUnbound = true;
        localOutlierCandidates.push({
          canonical,
          nearest: null,
          reason: `off-scale ${category} (${canonical})`
        });
      } else if (mode === 'Computed-only') {
        localOutlierCandidates.push({
          canonical,
          nearest: null,
          reason: `hardcoded ${category} in local CSS (no semantic tokens)`
        });
      }
    }

    if (declIsUnbound) {
      classification.unbound_hardcoded += 1;
    } else {
      classification.local_rule += 1;
    }

    const sourceLabel = `${decl.source} (${decl.selector})`;
    for (const cand of localOutlierCandidates) {
      recordOutlier(outlierMap, {
        category,
        property: decl.property,
        value: cand.canonical,
        source: sourceLabel,
        nearestToken: cand.nearest,
        reason: cand.reason,
        isInline: false
      });
    }
  }

  /* 6. Merge optional Playwright computedSamples (live DOM computed styles) */
  let computedNodesSampled = 0;
  if (computedSamples && Array.isArray(computedSamples.nodes)) {
    const propMap = [
      ['color', 'color', 'color'],
      ['backgroundColor', 'background-color', 'color'],
      ['borderRadius', 'border-radius', 'radius'],
      ['paddingTop', 'padding-top', 'spacing'],
      ['gap', 'gap', 'spacing']
    ];

    for (const node of computedSamples.nodes.slice(0, 250)) {
      if (!node || typeof node !== 'object') continue;
      computedNodesSampled += 1;
      for (const [sampleKey, cssProp, category] of propMap) {
        const rawVal = node[sampleKey];
        if (!rawVal || typeof rawVal !== 'string') continue;
        const parsedValues =
          category === 'color'
            ? extractColorLiteralsFromValue(rawVal)
            : extractLengthLiteralsFromValue(rawVal);

        for (const parsed of parsedValues) {
          const canonical = category === 'color' ? parsed.canonical : parsed.value;
          const matchingTokenNames = tokenValuesByCategory[category].get(canonical) || [];
          if (matchingTokenNames.length > 0) {
            if (!staticSeenValues[category].has(canonical)) {
              if (category === 'color') {
                const targetMap = isGrayColor(parsed) ? grayClusters : accentClusters;
                addClusterEntry(targetMap, canonical, {}, {
                  backedByToken: true,
                  tokenName: matchingTokenNames[0]
                });
              } else if (category === 'radius') {
                addClusterEntry(radiusClusters, canonical, { px: parsed.px }, {
                  backedByToken: true,
                  tokenName: matchingTokenNames[0]
                });
              } else {
                addClusterEntry(spacingClusters, canonical, { px: parsed.px }, {
                  backedByToken: true,
                  tokenName: matchingTokenNames[0]
                });
              }
            }
            continue;
          }

          if (staticSeenValues[category].has(canonical)) {
            continue;
          }

          /* Unseen in static CSS and not matching any semantic token (e.g. CSS-in-JS / runtime style) */
          if (category === 'color') {
            const targetMap = isGrayColor(parsed) ? grayClusters : accentClusters;
            addClusterEntry(targetMap, canonical, {}, { backedByToken: false });
          } else if (category === 'radius') {
            addClusterEntry(radiusClusters, canonical, { px: parsed.px }, { backedByToken: false });
          } else {
            addClusterEntry(spacingClusters, canonical, { px: parsed.px }, { backedByToken: false });
          }

          classification.unbound_hardcoded += 1;
          const nearest = findNearestToken(category, parsed, semanticTokens);
          const tagSuffix = node.tag ? ` (<${node.tag}>)` : '';
          recordOutlier(outlierMap, {
            category,
            property: cssProp,
            value: canonical,
            source: `computed-dom${tagSuffix}`,
            nearestToken: nearest,
            reason: nearest
              ? `computed DOM literal close to ${nearest.name} (${nearest.delta})`
              : 'computed DOM literal outside tokens',
            isInline: false
          });
        }
      }
    }
  }

  /* 7. Build clusters, sorted outliers, summary, and headline */
  const grayCount = grayClusters.size;
  const accentCount = accentClusters.size;
  const totalColors = grayCount + accentCount;
  const radiusCount = radiusClusters.size;
  const spacingCount = spacingClusters.size;
  const unboundHardcodedCount = outlierMap.size;

  const hardcodedOutliers = Array.from(outlierMap.values())
    .sort((a, b) => {
      const aHasNear = a.nearestToken ? 1 : 0;
      const bHasNear = b.nearestToken ? 1 : 0;
      if (aHasNear !== bHasNear) return bHasNear - aHasNear;
      if (a.nearestToken && b.nearestToken && a.nearestToken.distance !== b.nearestToken.distance) {
        return a.nearestToken.distance - b.nearestToken.distance;
      }
      if (a._isInline !== b._isInline) return b._isInline ? 1 : -1;
      if (a.count !== b.count) return b.count - a.count;
      return String(a.value).localeCompare(String(b.value));
    })
    .slice(0, MAX_OUTLIERS)
    .map(({ _isInline, _category, ...rest }) => rest);

  const headlineParts = [`${grayCount} ${grayCount === 1 ? 'gray' : 'grays'}`];
  if (accentCount > 0) {
    headlineParts.push(`${accentCount} ${accentCount === 1 ? 'accent' : 'accents'}`);
  }
  headlineParts.push(`${radiusCount} ${radiusCount === 1 ? 'radius' : 'radii'}`);
  headlineParts.push(`${unboundHardcodedCount} hardcoded outside tokens`);
  const headline = `${headlineParts.join(', ')} (Style Audit: ${mode})`;

  return {
    summary: {
      semanticTokenCount,
      noiseVarsFiltered: noiseVars.size,
      totalColors,
      grayCount,
      accentCount,
      radiusCount,
      spacingCount,
      unboundHardcodedCount,
      classification,
      mode,
      headline
    },
    clusters: {
      grays: serializeClusters(grayClusters),
      accents: serializeClusters(accentClusters),
      radii: serializeClusters(radiusClusters),
      spacing: serializeClusters(spacingClusters)
    },
    hardcodedOutliers,
    craftSignals,
    tokens: semanticTokens.slice(0, 100).map(({ parsedColor, parsedLength, ...tok }) => tok),
    meta: {
      inlineStyleTags: inlineStyleTags.length,
      stylesheetsAnalyzed: normalizedSheets.length,
      computedNodesSampled
    }
  };
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function parseTagAttributes(attrStr) {
  const attrs = {};
  const re = /([a-zA-Z0-9:_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = re.exec(attrStr)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

export function extractStylesheetLinks(html, baseUrl) {
  const base = new URL(String(baseUrl));
  const cleaned = stripHtmlNonMarkupBlocks(html);
  const sameOriginUrls = [];
  const skippedExternal = [];
  const seen = new Set();

  const linkRe = /<link\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  let match;
  while ((match = linkRe.exec(cleaned)) !== null) {
    const attrs = parseTagAttributes(match[1]);
    const relTokens = String(attrs.rel || '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (!relTokens.includes('stylesheet')) continue;
    const href = String(attrs.href || '').trim();
    if (!href) continue;

    let resolved;
    try {
      resolved = new URL(href, base);
    } catch {
      continue;
    }

    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      skippedExternal.push(resolved.href);
      continue;
    }

    if (resolved.origin !== base.origin) {
      if (!skippedExternal.includes(resolved.href)) {
        skippedExternal.push(resolved.href);
      }
      continue;
    }

    if (!seen.has(resolved.href)) {
      seen.add(resolved.href);
      sameOriginUrls.push(resolved.href);
    }
  }

  return { sameOriginUrls, skippedExternal };
}

function decodeCompressedBody(buffer, contentEncoding, maxBytes) {
  if (!buffer || buffer.length === 0) return '';
  const enc = String(contentEncoding || '').trim().toLowerCase();
  const opts = { maxOutputLength: maxBytes };
  try {
    if (enc === 'gzip' || enc === 'x-gzip') {
      return zlib.gunzipSync(buffer, opts).toString('utf8');
    }
    if (enc === 'deflate') {
      return zlib.inflateSync(buffer, opts).toString('utf8');
    }
    if (enc === 'br') {
      return zlib.brotliDecompressSync(buffer, opts).toString('utf8');
    }
  } catch {
    if (enc === 'gzip' || enc === 'x-gzip' || enc === 'deflate' || enc === 'br') {
      return '';
    }
    return buffer.subarray(0, maxBytes).toString('utf8');
  }
  return buffer.subarray(0, maxBytes).toString('utf8');
}

function fetchStylesheetSingle(urlString, { headers = {}, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS, maxBytes = DEFAULT_MAX_STYLESHEET_BYTES, rejectUnauthorized = true } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(urlString);
    const isHttps = target.protocol === 'https:';
    const transport = isHttps ? https : http;
    const connectHost = stripIpv6BracketsLocal(target.hostname);

    const reqOptions = {
      protocol: target.protocol,
      hostname: connectHost,
      port: Number(target.port) || (isHttps ? 443 : 80),
      method: 'GET',
      path: `${target.pathname}${target.search}`,
      headers: {
        host: target.host,
        'user-agent': 'thinrule-doctor/0.1.0',
        accept: 'text/css,*/*;q=0.1',
        'accept-encoding': 'gzip, deflate, br',
        ...headers
      },
      timeout: timeoutMs
    };

    if (isHttps) {
      if (!net.isIP(connectHost)) {
        reqOptions.servername = connectHost;
      }
      reqOptions.rejectUnauthorized = rejectUnauthorized;
    }

    let settled = false;
    const finish = (err, resObj) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(resObj);
    };

    const req = transport.request(reqOptions, (res) => {
      const chunks = [];
      let total = 0;
      let truncated = false;

      res.on('data', (chunk) => {
        if (total < maxBytes) {
          const remaining = maxBytes - total;
          chunks.push(chunk.length > remaining ? chunk.subarray(0, remaining) : chunk);
          total += chunk.length;
        }
        if (total >= maxBytes && !truncated) {
          truncated = true;
          res.destroy();
        }
      });

      const onComplete = () => {
        const raw = Buffer.concat(chunks);
        finish(null, {
          url: urlString,
          statusCode: res.statusCode || 0,
          headers: res.headers,
          body: decodeCompressedBody(raw, res.headers['content-encoding'], maxBytes),
          bytes: raw.length,
          truncated
        });
      };

      res.on('end', onComplete);
      res.on('close', () => {
        if (truncated) onComplete();
      });
      res.on('error', (err) => {
        if (truncated) onComplete();
        else finish(err);
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error(`Stylesheet request timed out after ${timeoutMs}ms`));
    });
    req.on('error', (err) => finish(err));
    req.end();
  });
}

export async function fetchSameOriginStylesheets(baseUrl, html, options = {}) {
  const maxStylesheets = Number(options.maxStylesheets ?? DEFAULT_MAX_STYLESHEETS);
  const maxBytes = Number(options.maxBytes ?? DEFAULT_MAX_STYLESHEET_BYTES);
  const timeoutMs = Number(options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS);
  const headers = options.headers && typeof options.headers === 'object' ? options.headers : {};
  const rejectUnauthorized = options.rejectUnauthorized !== false;

  let base;
  try {
    base = new URL(String(baseUrl));
  } catch {
    return { stylesheets: [], skippedExternal: [], errors: [] };
  }

  const { sameOriginUrls, skippedExternal } = extractStylesheetLinks(html, base.href);
  const cappedUrls = sameOriginUrls.slice(0, Math.max(0, maxStylesheets));
  const orderedResults = [];
  const errors = [];

  await Promise.all(
    cappedUrls.map(async (initialUrl, orderIdx) => {
      try {
        let currentUrl = initialUrl;
        let res = null;
        for (let hop = 0; hop <= MAX_STYLESHEET_REDIRECTS; hop += 1) {
          res = await fetchStylesheetSingle(currentUrl, {
            headers,
            timeoutMs,
            maxBytes,
            rejectUnauthorized
          });
          const isRedir = res.statusCode >= 300 && res.statusCode < 400 && res.headers.location;
          if (!isRedir) break;
          const next = new URL(String(res.headers.location), currentUrl);
          if (next.origin !== base.origin) {
            if (!skippedExternal.includes(next.href)) skippedExternal.push(next.href);
            res = null;
            break;
          }
          currentUrl = next.href;
        }
        if (!res) return;
        if (res.statusCode < 200 || res.statusCode >= 300) {
          errors.push({ url: initialUrl, error: `HTTP ${res.statusCode}` });
          return;
        }
        orderedResults.push({
          orderIdx,
          url: currentUrl,
          css: res.body,
          bytes: res.bytes
        });
      } catch (err) {
        errors.push({
          url: initialUrl,
          error: err && err.message ? err.message : String(err)
        });
      }
    })
  );

  /* Deterministic order matching link order in HTML */
  orderedResults.sort((a, b) => a.orderIdx - b.orderIdx);
  const stylesheets = orderedResults.map(({ orderIdx: _ignored, ...rest }) => rest);

  return { stylesheets, skippedExternal, errors };
}
