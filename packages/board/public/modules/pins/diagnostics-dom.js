import { $ } from '../core/dom.js';
import { detectElementViewState } from '../navigation/view-state.js';
import { buildDomAnchorForElement, formatDomTargetLabel, resolveSemanticDomTarget } from '../utils/dom-anchor.js';

export function inspectReactDomInRegion(clientX1, clientY1, clientX2, clientY2) {
  const iframe = $('live-iframe');
  if (!iframe) return { label: null, viewState: '' };
  try {
    const rect = iframe.getBoundingClientRect();
    const doc = iframe.contentDocument;
    if (!doc) return { label: null, viewState: '' };
    const scaleX = rect.width > 0 && iframe.offsetWidth > 0 ? rect.width / iframe.offsetWidth : 1;
    const scaleY = rect.height > 0 && iframe.offsetHeight > 0 ? rect.height / iframe.offsetHeight : 1;
    const ix1 = (Math.min(clientX1, clientX2) - rect.left) / scaleX;
    const iy1 = (Math.min(clientY1, clientY2) - rect.top) / scaleY;
    const ix2 = (Math.max(clientX1, clientX2) - rect.left) / scaleX;
    const iy2 = (Math.max(clientY1, clientY2) - rect.top) / scaleY;
    const midX = (ix1 + ix2) / 2;
    const midY = (iy1 + iy2) / 2;
    const boxW = ix2 - ix1;
    const boxH = iy2 - iy1;

    let chosenEl = null;
    if (boxW > 8 || boxH > 8) {
      const candidates = Array.from(
        doc.querySelectorAll('[data-review-key], button, a, input, select, textarea, [role="tab"], [role="button"], [role="menuitem"]')
      );
      let bestScore = 0;
      for (const cand of candidates) {
        const cr = cand.getBoundingClientRect();
        if (cr.width < 4 || cr.height < 4) continue;
        const cs = doc.defaultView?.getComputedStyle(cand);
        if (cs && (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0')) continue;
        const ox = Math.max(0, Math.min(ix2, cr.right) - Math.max(ix1, cr.left));
        const oy = Math.max(0, Math.min(iy2, cr.bottom) - Math.max(iy1, cr.top));
        const overlapArea = ox * oy;
        if (overlapArea <= 0) continue;
        const candArea = Math.max(1, cr.width * cr.height);
        const boxArea = Math.max(1, boxW * boxH);
        // Prefer interactive elements whose area is mostly inside the drawn selection (like a framed button)
        const coverageOfCand = overlapArea / candArea;
        const coverageOfBox = overlapArea / boxArea;
        const score = coverageOfCand * 0.7 + coverageOfBox * 0.3;
        if (score > bestScore && coverageOfCand >= 0.35) {
          bestScore = score;
          chosenEl = cand;
        }
      }
    }

    if (!chosenEl) {
      const pointEl = doc.elementFromPoint(midX, midY);
      chosenEl = resolveSemanticDomTarget(pointEl);
    }
    if (!chosenEl) return { label: null, viewState: '', domAnchor: null, elementDiagnostics: null };
    const domAnchor = buildDomAnchorForElement(doc, chosenEl, midX, midY);
    return {
      label: formatDomTargetLabel(chosenEl),
      viewState: detectElementViewState(doc, chosenEl),
      domAnchor,
      elementDiagnostics: extractElementDiagnostics(doc, chosenEl, domAnchor?.selector || ''),
    };
  } catch {
    return { label: null, viewState: '', domAnchor: null, elementDiagnostics: null };
  }
}

function rgbColorToCompact(raw) {
  const s = String(raw || '').trim();
  if (!s || s === 'transparent' || s === 'rgba(0, 0, 0, 0)') return '';
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)$/i);
  if (!m) return s.slice(0, 64);
  const alpha = m[4] === undefined ? 1 : Number(m[4]);
  if (alpha === 0) return '';
  if (alpha < 0.999) return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${Math.round(alpha * 100) / 100})`;
  const hex = [m[1], m[2], m[3]]
    .map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0'))
    .join('');
  return `#${hex}`;
}

function parseReactDebugStack(rawStack) {
  if (!rawStack) return '';
  const lines = String(rawStack).split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/(?:https?:\/\/[^/\s]+)?(\/[^\s():?]+|[A-Za-z0-9_./-]+\.[jt]sx?)(?:\?[^:\s)]*)?:(\d+)(?::(\d+))?/);
    if (!m) continue;
    const rawFile = m[1];
    if (/node_modules|react-dom|react\.development|scheduler/i.test(rawFile)) continue;
    const cleanFile = rawFile.replace(/^.*\/src\//, 'src/').replace(/^\/+/, '');
    const col = m[3] ? `:${m[3]}` : '';
    return `${cleanFile}:${m[2]}${col}`.slice(0, 180);
  }
  return '';
}

export function extractReactFiberInfo(el) {
  const components = [];
  let debugSource = '';
  const SKIP_NAMES = new Set([
    'Fragment',
    'StrictMode',
    'Suspense',
    'Provider',
    'Consumer',
    'Context',
    'Router',
    'HashRouter',
    'BrowserRouter',
    'MemoryRouter',
    'Routes',
    'Route',
    'Outlet',
    'RenderedRoute',
    'MotionConfig',
    'TooltipProvider',
    'Primitive',
    'Slot',
    'SlotClone',
    'Presence',
    'Anonymous',
  ]);
  try {
    let fiber = null;
    let curEl = el;
    for (let depth = 0; depth < 4 && curEl && !fiber; depth += 1) {
      const key = Object.keys(curEl).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
      if (key) fiber = curEl[key];
      curEl = curEl.parentElement;
    }
    let node = fiber;
    let steps = 0;
    while (node && steps < 48) {
      steps += 1;
      if (!debugSource && node._debugSource && node._debugSource.fileName) {
        const fn = String(node._debugSource.fileName).replace(/^.*\/src\//, 'src/');
        const ln = node._debugSource.lineNumber ? `:${node._debugSource.lineNumber}` : '';
        const cn = node._debugSource.columnNumber ? `:${node._debugSource.columnNumber}` : '';
        debugSource = `${fn}${ln}${cn}`.slice(0, 180);
      }
      if (!debugSource) {
        debugSource =
          parseReactDebugStack(node._debugStack?.stack) ||
          parseReactDebugStack(node._debugOwner?._debugStack?.stack);
      }
      const tp = node.type;
      let compName = '';
      if (typeof tp === 'function') {
        compName = tp.displayName || tp.name || '';
      } else if (tp && typeof tp === 'object') {
        compName = tp.displayName || tp.render?.displayName || tp.render?.name || tp.type?.displayName || tp.type?.name || '';
      }
      compName = String(compName || '').trim();
      if (
        compName &&
        compName.length >= 2 &&
        /^[A-Z]/.test(compName) &&
        !SKIP_NAMES.has(compName) &&
        !compName.endsWith('Provider') &&
        !compName.endsWith('Context')
      ) {
        if (components[components.length - 1] !== compName) {
          components.push(compName);
        }
      }
      node = node.return;
    }
  } catch {
    // ignore React fiber access errors
  }
  return {
    reactComponents: components.reverse().slice(-8),
    debugSource,
  };
}

export function extractElementDiagnostics(doc, el, selectorHint = '') {
  if (!doc || !el || el.nodeType !== 1) return null;
  try {
    const cs = doc.defaultView?.getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const { reactComponents, debugSource } = extractReactFiberInfo(el);
    const tag = String(el.tagName || '').toLowerCase();
    const selector = String(selectorHint || '').trim().slice(0, 240);
    const text = String(el.innerText || el.textContent || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    const role = String(el.getAttribute('role') || '').trim();
    const dataSlot = String(el.getAttribute('data-slot') || '').trim();
    const dataTestId = String(el.getAttribute('data-testid') || '').trim();
    const reviewKey = String(el.getAttribute('data-review-key') || '').trim();
    const rawCls = typeof el.className === 'string' ? el.className : String(el.getAttribute('class') || '');
    const classes = rawCls.replace(/\s+/g, ' ').trim().slice(0, 220);

    const styles = {};
    if (cs) {
      const disp = String(cs.display || '').trim();
      if (disp && disp !== 'block' && disp !== 'inline') styles.display = disp;
      if (disp.includes('flex') && cs.flexDirection && cs.flexDirection !== 'row') styles.flexDirection = cs.flexDirection;
      if (cs.gap && cs.gap !== 'normal' && cs.gap !== '0px') styles.gap = cs.gap;
      if (cs.padding && cs.padding !== '0px') styles.padding = cs.padding;
      if (cs.margin && cs.margin !== '0px') styles.margin = cs.margin;
      const primaryFont = String(cs.fontFamily || '')
        .split(',')[0]
        .replace(/^["']|["']$/g, '')
        .trim();
      if (primaryFont) styles.fontFamily = primaryFont.slice(0, 60);
      if (cs.fontSize) styles.fontSize = cs.fontSize;
      if (cs.fontWeight && cs.fontWeight !== '400') styles.fontWeight = cs.fontWeight;
      if (cs.lineHeight && cs.lineHeight !== 'normal') styles.lineHeight = cs.lineHeight;
      if (cs.letterSpacing && cs.letterSpacing !== 'normal' && cs.letterSpacing !== '0px') styles.letterSpacing = cs.letterSpacing;
      const color = rgbColorToCompact(cs.color);
      if (color) styles.color = color;
      const bg = rgbColorToCompact(cs.backgroundColor);
      if (bg) styles.backgroundColor = bg;
      const hasBorder = (cs.borderTopWidth && cs.borderTopWidth !== '0px') || (cs.borderBottomWidth && cs.borderBottomWidth !== '0px');
      if (hasBorder) {
        const bc = rgbColorToCompact(cs.borderTopColor || cs.borderBottomColor);
        if (bc) styles.borderColor = bc;
      }
      if (cs.borderRadius && cs.borderRadius !== '0px') styles.borderRadius = cs.borderRadius;
      if (cs.boxShadow && cs.boxShadow !== 'none') styles.boxShadow = String(cs.boxShadow).slice(0, 96);
    }

    const out = {
      ...(tag ? { tag } : {}),
      ...(selector ? { selector } : {}),
      ...(text ? { text } : {}),
      ...(role ? { role } : {}),
      ...(dataSlot ? { dataSlot } : {}),
      ...(dataTestId ? { dataTestId } : {}),
      ...(reviewKey ? { reviewKey } : {}),
      ...(classes ? { classes } : {}),
      rect: { w: Math.max(0, Math.round(r.width)), h: Math.max(0, Math.round(r.height)) },
      ...(reactComponents.length > 0 ? { reactComponents } : {}),
      ...(debugSource ? { debugSource } : {}),
      ...(Object.keys(styles).length > 0 ? { styles } : {}),
    };
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}

export function inspectReactDomUnder(clientX, clientY) {
  return inspectReactDomInRegion(clientX, clientY, clientX, clientY).label;
}
