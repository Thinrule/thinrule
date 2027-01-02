import { $, postToLiveIframe, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { render } from '../stage/render.js';
import { buildFallbackSelectorForEl } from '../utils/colors.js';
import { getTokenDraftCount, getTokenDraftList, hasTokenDraftChanges } from '../utils/token-css.js';
import { bridgeTokenLabReady } from './audit.js';
import { fetchTasteRulesForContext } from './taste.js';

let fallbackInspectCleanup = null;

function renderFallbackXrayInDoc(doc, { active, boundSelectors = [], unboundSelectors = [], label = '', unboundLabel = '' }) {
  if (!doc || !doc.body) return;
  const existing = doc.getElementById('thinrule-xray-fallback');
  if (!active || (boundSelectors.length === 0 && unboundSelectors.length === 0)) {
    existing?.remove();
    return;
  }
  let host = existing;
  if (!host) {
    host = doc.createElement('div');
    host.id = 'thinrule-xray-fallback';
    host.setAttribute('data-thinrule-overlay', 'true');
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483646;overflow:hidden;';
    doc.body.appendChild(host);
  }
  host.innerHTML = '';
  const drawGroup = (selectors, color, fillBg, tagText, isUnbound) => {
    const matched = [];
    const seen = new Set();
    for (const sel of selectors) {
      if (!sel) continue;
      let nodes = [];
      try {
        nodes = Array.from(doc.querySelectorAll(sel));
      } catch {
        continue;
      }
      for (const el of nodes) {
        if (seen.has(el) || matched.length >= 40) continue;
        seen.add(el);
        const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
        if (!r || r.width < 1 || r.height < 1) continue;
        matched.push({ el, r });
      }
    }
    matched.forEach(({ r }, idx) => {
      const box = doc.createElement('div');
      const borderSpec = isUnbound ? `1px dashed ${color}` : `1px solid ${color}`;
      const shadowSpec = isUnbound ? '' : 'box-shadow:0 0 0 1px rgba(20,20,22,0.45);';
      box.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;box-sizing:border-box;border:${borderSpec};background:${fillBg};${shadowSpec}border-radius:2px;pointer-events:none;`;
      host.appendChild(box);
      if (idx === 0 && tagText) {
        const badge = doc.createElement('div');
        const topY = r.top > 24 ? r.top - 22 : r.bottom + 4;
        const countSuffix = matched.length > 1 && !/\(\d+\)|\d+\s*nodes/i.test(tagText) ? ` · ${matched.length} nodes` : '';
        badge.textContent = `${tagText}${countSuffix}`;
        badge.style.cssText = `position:fixed;left:${Math.max(4, r.left)}px;top:${Math.max(4, topY)}px;padding:2px 7px;border-radius:5px;background:#141416;color:#ffffff;border:1px solid ${color};font:600 10.5px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:nowrap;pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,0.34);`;
        host.appendChild(badge);
      }
    });
  };
  drawGroup(boundSelectors, 'rgba(255,255,255,0.85)', 'rgba(255,255,255,0.04)', label, false);
  drawGroup(unboundSelectors, '#ef5347', 'rgba(239,83,71,0.05)', unboundLabel || 'Unbound', true);
}

export function postXrayHighlight({ active = false, boundSelectors = [], unboundSelectors = [], label = '', unboundLabel = '' } = {}) {
  const payload = {
    type: 'thinrule:xray-highlight',
    active: Boolean(active),
    boundSelectors: Array.isArray(boundSelectors) ? boundSelectors.filter(Boolean).slice(0, 32) : [],
    unboundSelectors: Array.isArray(unboundSelectors) ? unboundSelectors.filter(Boolean).slice(0, 32) : [],
    label: String(label || ''),
    unboundLabel: String(unboundLabel || ''),
  };
  postToLiveIframe(payload);
  if (!bridgeTokenLabReady) {
    try {
      const doc = $('live-iframe')?.contentDocument;
      if (doc) renderFallbackXrayInDoc(doc, payload);
    } catch {
      // cross-origin iframe relies on bridge
    }
  }
}

export function syncPinnedXrayHighlight() {
  if (state.tokenXrayPinned && hasTokenDraftChanges()) {
    const bound = [];
    const unbound = [];
    for (const ch of getTokenDraftList()) {
      const sels = ch.affectedSelectors?.length ? ch.affectedSelectors : ch.selectors?.length ? ch.selectors : ch.selector ? [ch.selector] : [];
      if (ch.sourceType === 'unbound_hardcoded' || ch.sourceType === 'hardcoded') unbound.push(...sels);
      else bound.push(...sels);
    }
    postXrayHighlight({
      active: true,
      boundSelectors: [...new Set(bound)],
      unboundSelectors: [...new Set(unbound)],
      label: `${getTokenDraftCount()} draft ${getTokenDraftCount() === 1 ? 'change' : 'changes'}`,
      unboundLabel: 'Draft unbound fix',
    });
    return;
  }
  if (state.tokenSelectedKey && state.tokenAudit) {
    const tok = state.tokenAudit.tokens.find((t) => t.name === state.tokenSelectedKey);
    if (tok && tok.selectors.length > 0) {
      postXrayHighlight({ active: true, boundSelectors: tok.selectors, label: `${tok.name} (${tok.usageCount})` });
      return;
    }
    const out = state.tokenAudit.unboundOutliers.find((o) => o.id === state.tokenSelectedKey);
    if (out && out.selectors.length > 0) {
      postXrayHighlight({ active: true, unboundSelectors: out.selectors, unboundLabel: `Unbound · ${out.value}` });
      return;
    }
  }
  postXrayHighlight({ active: false });
}

export function stopTokenElementInspect() {
  state.tokenInspectElementMode = false;
  if (fallbackInspectCleanup) {
    fallbackInspectCleanup();
    fallbackInspectCleanup = null;
  }
  postToLiveIframe({ type: 'thinrule:set-inspect-mode', enabled: false });
  postToLiveIframe({ type: 'thinrule:set-pin-mode', enabled: false });
}

export function startTokenElementInspect() {
  stopTokenElementInspect();
  state.tokenInspectElementMode = true;
  if (bridgeTokenLabReady) {
    postToLiveIframe({ type: 'thinrule:set-inspect-mode', enabled: true });
    toast('Click any element in the live screen to scope Token Lab');
    return;
  }
  try {
    const iframe = $('live-iframe');
    const doc = iframe?.contentDocument;
    const win = doc?.defaultView;
    if (!doc || !win) {
      toast('Open a live screen to inspect an element');
      state.tokenInspectElementMode = false;
      return;
    }
    const onMove = (ev) => {
      const el = doc.elementFromPoint(ev.clientX, ev.clientY);
      if (!el || el.nodeType !== 1 || el.id === 'thinrule-xray-fallback') return;
      const sel = buildFallbackSelectorForEl(el);
      renderFallbackXrayInDoc(doc, { active: true, boundSelectors: [sel], label: sel });
    };
    const onClick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      const el = doc.elementFromPoint(ev.clientX, ev.clientY);
      stopTokenElementInspect();
      if (el && el.nodeType === 1) {
        const cs = win.getComputedStyle(el);
        const sel = buildFallbackSelectorForEl(el);
        const rect = el.getBoundingClientRect();
        state.tokenSelectedElement = {
          selector: sel,
          tag: (el.tagName || '').toLowerCase(),
          role: el.getAttribute?.('role') || '',
          component: el.getAttribute?.('data-component') || el.getAttribute?.('data-slot') || (el.className && typeof el.className === 'string' ? el.className.split(/\s+/)[0] : ''),
          dataSlot: el.getAttribute?.('data-slot') || '',
          text: String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
          rect: { x: Math.round(rect.left), y: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) },
          properties: {
            color: cs.color,
            backgroundColor: cs.backgroundColor,
            borderColor: cs.borderColor,
            borderRadius: cs.borderRadius,
            padding: cs.padding,
            gap: cs.gap,
          },
        };
        state.tokenDefaultScope = 'selected';
        postXrayHighlight({ active: true, boundSelectors: [sel], label: `Selected · ${sel}` });
        fetchTasteRulesForContext({
          component: state.tokenSelectedElement.component || state.tokenSelectedElement.tag,
          route: state.currentIframeRoute || '',
          cacheKey: `el:${sel}`,
        });
        toast(`Selected ${sel}`);
      }
      render(true);
    };
    doc.addEventListener('pointermove', onMove, true);
    doc.addEventListener('click', onClick, true);
    fallbackInspectCleanup = () => {
      doc.removeEventListener('pointermove', onMove, true);
      doc.removeEventListener('click', onClick, true);
    };
    toast('Click any element in the live screen to scope Token Lab');
  } catch {
    postToLiveIframe({ type: 'thinrule:set-inspect-mode', enabled: true });
    toast('Click any element in the live screen to scope Token Lab');
  }
}

/* =====================================================================
   TOKEN LAB - PRO / WRITE+AGENT LAYER (Draft, Scrubbers, Impact, MCP, Verify, Taste, Compare Keys)
   ===================================================================== */
