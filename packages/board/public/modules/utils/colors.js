const NOISE_CSS_VAR_RE = /^--(?:tw-|radix-|next-|chakra-|mantine-|sb-|webkit-|moz-|ms-|mui-|ant-|el-|v-|bs-|swiper-|vaul-|cmdk-)/i;

export function isNoiseCssVar(name) {
  return NOISE_CSS_VAR_RE.test(String(name || '').trim());
}

export function parseCssColorToRgb(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      if ([r, g, b].some(Number.isNaN)) return null;
      return { r, g, b, a };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if ([r, g, b].some(Number.isNaN)) return null;
      return { r, g, b, a };
    }
    return null;
  }
  const m = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i);
  if (m) {
    const r = Math.round(Number(m[1]));
    const g = Math.round(Number(m[2]));
    const b = Math.round(Number(m[3]));
    let a = 1;
    if (m[4] !== undefined) {
      a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    }
    if ([r, g, b, a].some(Number.isNaN)) return null;
    return { r: Math.max(0, Math.min(255, r)), g: Math.max(0, Math.min(255, g)), b: Math.max(0, Math.min(255, b)), a };
  }
  return null;
}

export function rgbToHex(r, g, b) {
  const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function normalizeCssColorToHex(raw, fallback = '#ef5347') {
  const parsed = parseCssColorToRgb(raw);
  if (parsed) return rgbToHex(parsed.r, parsed.g, parsed.b);
  return fallback;
}

export function colorDistanceRgb(a, b) {
  if (!a || !b) return 999;
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export function isNeutralGrayRgb(rgb) {
  if (!rgb) return false;
  const maxC = Math.max(rgb.r, rgb.g, rgb.b);
  const minC = Math.min(rgb.r, rgb.g, rgb.b);
  return maxC - minC <= 18;
}

export function parsePxValue(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (s === '0') return 0;
  const pxMatch = s.match(/^(-?[\d.]+)px$/i);
  if (pxMatch) {
    const n = Number(pxMatch[1]);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  }
  const remMatch = s.match(/^(-?[\d.]+)rem$/i);
  if (remMatch) {
    const n = Number(remMatch[1]) * 16;
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  }
  return null;
}

export function classifyTokenCategory(name, value) {
  const n = String(name || '').toLowerCase();
  const v = String(value || '').trim();
  const isColor =
    Boolean(parseCssColorToRgb(v)) ||
    /^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|oklch|oklab|color-mix)\([^;{}()]{1,120}\))$/i.test(v);
  if (isColor) return 'color';
  if (/radius|round|corner/i.test(n)) return 'radius';
  if (/space|gap|pad|inset|gutter|margin/i.test(n) && parsePxValue(v) !== null) return 'spacing';
  return 'other';
}

export function buildFallbackSelectorForEl(el) {
  if (!el || el.nodeType !== 1) return '';
  const tid = el.getAttribute?.('data-testid');
  if (tid) return `[data-testid="${tid.replace(/"/g, '\\"')}"]`;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const tag = (el.tagName || 'div').toLowerCase();
  const classes = Array.from(el.classList || [])
    .filter((c) => c && /^[a-zA-Z_-][\w-]{0,40}$/.test(c))
    .slice(0, 2);
  if (classes.length > 0) return `${tag}.${classes.map((c) => CSS.escape(c)).join('.')}`;
  const parent = el.parentElement;
  if (parent && parent.tagName && !['HTML', 'BODY'].includes(parent.tagName)) {
    const pClasses = Array.from(parent.classList || [])
      .filter((c) => c && /^[a-zA-Z_-][\w-]{0,40}$/.test(c))
      .slice(0, 1);
    const pSeg = pClasses.length > 0 ? `${parent.tagName.toLowerCase()}.${CSS.escape(pClasses[0])}` : parent.tagName.toLowerCase();
    return `${pSeg} > ${tag}`;
  }
  return tag;
}

export function normalizeVerifyCompareValue(raw, category) {
  const s = String(raw || '').trim().toLowerCase();
  if (category === 'color') {
    const rgb = parseCssColorToRgb(s);
    if (rgb) return rgbToHex(rgb.r, rgb.g, rgb.b);
  }
  const px = parsePxValue(s);
  if (px !== null) return `${px}px`;
  return s;
}
