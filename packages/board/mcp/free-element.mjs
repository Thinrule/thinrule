/**
 * Thinrule Free - Unified Element & Viewport Serializer for Task-Scoped MCP.
 *
 * Extracts React component chain, verified source file:line (only when present),
 * CSS selector, geometry box, computed styles, and recorded viewport from any
 * pin shape (DOM pin, bridge pin, inline text edit, or MCP-created thread).
 */

function cleanStr(val, max = 200) {
  return String(val || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function buildComponentChain(diagEl, rawEl) {
  if (Array.isArray(diagEl?.reactComponents) && diagEl.reactComponents.length > 0) {
    const clean = diagEl.reactComponents
      .map((name) => cleanStr(name, 80))
      .filter(Boolean);
    if (clean.length > 0) {
      // reactComponents is stored outer -> inner; show nearest component first (SaveButton -> Inbox)
      return [...clean].reverse().slice(0, 5).join(' -> ');
    }
  }
  const direct = cleanStr(diagEl?.component || rawEl?.component || '', 120);
  if (direct) return direct;
  return '';
}

function extractBox(diagEl, rawEl) {
  const src = diagEl?.rect || rawEl?.box || rawEl?.rect || null;
  if (!src || typeof src !== 'object') return null;
  const w = Number(src.w ?? src.width);
  const h = Number(src.h ?? src.height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 0 || h < 0) return null;
  return { w: Math.round(w), h: Math.round(h) };
}

function extractStyles(diagEl, rawEl) {
  const raw = diagEl?.styles || rawEl?.styles || null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const sv = cleanStr(v, 120);
    if (sv) out[k] = sv;
  }
  return Object.keys(out).length > 0 ? out : null;
}

export function extractFreeViewport(c) {
  const vp = c?.viewport && typeof c.viewport === 'object' ? c.viewport : null;
  const rawW = Number(c?.viewportW ?? vp?.width ?? vp?.w ?? 0);
  const rawH = Number(c?.viewportH ?? vp?.height ?? vp?.h ?? 0);
  const preset = cleanStr(c?.viewportPreset || vp?.preset || '', 24);
  const viewportW = Number.isFinite(rawW) && rawW >= 320 && rawW <= 3840 ? Math.round(rawW) : null;
  const viewportH = Number.isFinite(rawH) && rawH >= 240 && rawH <= 3840 ? Math.round(rawH) : null;
  const viewport =
    viewportW || viewportH || preset
      ? {
          ...(viewportW ? { width: viewportW } : {}),
          ...(viewportH ? { height: viewportH } : {}),
          ...(preset ? { preset } : {}),
        }
      : null;
  return { viewport, viewportW, viewportH, viewportPreset: preset || null };
}

export function extractFreeElementContext(c) {
  const diagEl =
    (c?.pinDiagnostics?.element && typeof c.pinDiagnostics.element === 'object' ? c.pinDiagnostics.element : null) ||
    (c?.elementDiagnostics && typeof c.elementDiagnostics === 'object' ? c.elementDiagnostics : null);
  const rawEl = c?.element && typeof c.element === 'object' ? c.element : null;
  const anchor = c?.domAnchor && typeof c.domAnchor === 'object' ? c.domAnchor : null;
  if (!diagEl && !rawEl && !anchor) return null;

  const selector = cleanStr(diagEl?.selector || rawEl?.selector || anchor?.selector || '', 240);
  const component = buildComponentChain(diagEl, rawEl);
  const source = cleanStr(diagEl?.debugSource || rawEl?.source || rawEl?.debugSource || '', 180);
  const tag = cleanStr(diagEl?.tag || rawEl?.tag || anchor?.tag || '', 32).toLowerCase();
  const text = cleanStr(diagEl?.text || rawEl?.text || anchor?.text || '', 140);
  const box = extractBox(diagEl, rawEl);
  const styles = extractStyles(diagEl, rawEl);
  const reactComponents = Array.isArray(diagEl?.reactComponents)
    ? diagEl.reactComponents.map((n) => cleanStr(n, 80)).filter(Boolean).slice(0, 8)
    : [];

  return {
    selector,
    component,
    ...(source ? { source } : {}),
    tag,
    text,
    ...(box ? { box } : {}),
    ...(styles ? { styles } : {}),
    ...(reactComponents.length > 0 ? { reactComponents } : {}),
  };
}

export function extractFreeLastReply(c) {
  const replies = Array.isArray(c?.replies) ? c.replies : [];
  if (replies.length === 0) return null;
  const last = replies[replies.length - 1];
  if (!last || typeof last !== 'object') return null;
  return {
    author: cleanStr(last.author || '', 64),
    role: cleanStr(last.role || 'team', 16),
    text: cleanStr(last.text || '', 260),
    ...(last.nextAction ? { nextAction: cleanStr(last.nextAction, 200) } : {}),
    createdAt: cleanStr(last.createdAt || '', 40),
  };
}
