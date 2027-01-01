import { $, postToLiveIframe, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { buildFallbackDraftCss, computeDraftTotalAffectedFallback, getTokenDraftCount, getTokenDraftList, isTokenDraftEnabledOnStage } from '../utils/token-css.js';
import { bridgeTokenLabReady } from './audit.js';
import { postXrayHighlight, syncPinnedXrayHighlight } from './xray.js';

let tokenDraftRafId = null;

function applyFallbackDraftInDoc(doc, enabled, changes) {
  if (!doc || !doc.head) return;
  let styleEl = doc.getElementById('thinrule-token-draft-fallback');
  if (!enabled || changes.length === 0) {
    if (styleEl) styleEl.textContent = '';
    if (changes.length === 0) {
      state.tokenDraftTotalAffected = 0;
      updateTokenImpactDomInPlace();
    }
    return;
  }
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = 'thinrule-token-draft-fallback';
    doc.head.appendChild(styleEl);
  }
  styleEl.textContent = buildFallbackDraftCss(changes);

  const uniqueNodes = new Set();
  for (const ch of changes) {
    const sels =
      ch.scope === 'selected' && ch.selector
        ? [ch.selector]
        : Array.isArray(ch.selectors) && ch.selectors.length > 0
          ? ch.selectors
          : ch.selector
            ? [ch.selector]
            : [];
    const matchedNodes = new Set();
    const matchedSels = [];
    for (const sel of sels) {
      try {
        const list = doc.querySelectorAll(sel);
        if (list.length > 0) {
          matchedSels.push(sel);
          list.forEach((n) => {
            matchedNodes.add(n);
            uniqueNodes.add(n);
          });
        }
      } catch {
        // ignore invalid selector
      }
    }
    ch.affectedCount = matchedNodes.size || Number(ch.fallbackUsageCount || 0) || (sels.length > 0 ? sels.length : 1);
    ch.affectedSelectors = matchedSels.length > 0 ? matchedSels.slice(0, 24) : sels.slice(0, 24);
  }
  state.tokenDraftTotalAffected = uniqueNodes.size || computeDraftTotalAffectedFallback();
  updateTokenImpactDomInPlace();
}

export function applyTokenDraftToStageImmediate() {
  const changes = getTokenDraftList();
  const enabled = isTokenDraftEnabledOnStage();
  postToLiveIframe({
    type: 'thinrule:token-draft-apply',
    enabled,
    changes: changes.map((ch) => ({
      id: ch.id,
      scope: ch.scope,
      category: ch.category,
      property: ch.property,
      tokenName: ch.tokenName || '',
      selector: ch.selector || '',
      selectors: Array.isArray(ch.selectors) ? ch.selectors : [],
      before: ch.before,
      after: ch.after,
      sourceType: ch.sourceType || (ch.tokenName ? 'token' : 'unbound_hardcoded'),
    })),
  });
  if (!bridgeTokenLabReady) {
    try {
      const doc = $('live-iframe')?.contentDocument;
      if (doc) applyFallbackDraftInDoc(doc, enabled, changes);
    } catch {
      // cross-origin relies on bridge
    }
  } else {
    try {
      $('live-iframe')?.contentDocument?.getElementById('thinrule-token-draft-fallback')?.remove();
    } catch {
      // ignore
    }
  }
  if (state.tokenXrayPinned) {
    syncPinnedXrayHighlight();
  }
}

function applyTokenDraftToStage() {
  if (tokenDraftRafId) cancelAnimationFrame(tokenDraftRafId);
  tokenDraftRafId = requestAnimationFrame(() => {
    tokenDraftRafId = null;
    applyTokenDraftToStageImmediate();
  });
}

export function updateTokenImpactDomInPlace() {
  const count = getTokenDraftCount();
  const affected = count > 0 ? Math.max(count, state.tokenDraftTotalAffected || computeDraftTotalAffectedFallback()) : 0;
  const summaryEl = $('tr-impact-summary');
  if (summaryEl) {
    summaryEl.textContent = `${count} ${count === 1 ? 'change' : 'changes'} · affects ${affected} ${affected === 1 ? 'element' : 'elements'} on this screen`;
  }
  const impactWrap = $('tr-impact-bar');
  if (impactWrap) {
    impactWrap.classList.toggle('hidden', count === 0);
  }
  const sendBtn = $('tr-send-diff-btn');
  if (sendBtn) {
    sendBtn.disabled = count === 0;
    const badge = sendBtn.querySelector('.tr-send-count');
    if (badge) badge.textContent = count > 0 ? ` (${count})` : '';
  }
  const copyBtn = $('tr-copy-css-btn');
  if (copyBtn) copyBtn.disabled = count === 0;
  const resetBtn = $('tr-reset-draft-btn');
  if (resetBtn) resetBtn.disabled = count === 0;
  const cmpMeta = $('tr-compare-pill-meta');
  if (cmpMeta) {
    cmpMeta.textContent = count > 0 ? `${count} ${count === 1 ? 'change' : 'changes'} · ${affected} nodes` : 'No draft changes yet';
  }
  const cmpState = $('tr-compare-pill-state');
  if (cmpState) {
    cmpState.textContent = state.tokenComparePeekBase ? 'Showing: Base' : 'Showing: Draft';
    cmpState.classList.toggle('is-base', Boolean(state.tokenComparePeekBase));
  }
}

export function setTokenDraftChange(spec) {
  if (!state.tokenLabEnabled) return;
  if (!spec || !spec.id) return;
  const existing = state.tokenDraftChanges[spec.id] || {};
  const beforeStr = String(existing.before ?? spec.before ?? '').trim();
  const afterStr = String(spec.after ?? '').trim();
  if (!afterStr || afterStr.toLowerCase() === beforeStr.toLowerCase()) {
    delete state.tokenDraftChanges[spec.id];
  } else {
    state.tokenDraftChanges[spec.id] = {
      id: spec.id,
      scope: spec.scope || existing.scope || (spec.tokenName ? 'token' : 'cluster'),
      category: spec.category || existing.category || 'color',
      property: spec.property || existing.property || 'color',
      tokenName: spec.tokenName !== undefined ? spec.tokenName : existing.tokenName || '',
      selector: spec.selector !== undefined ? spec.selector : existing.selector || '',
      selectors: Array.isArray(spec.selectors) ? spec.selectors : existing.selectors || [],
      before: beforeStr,
      after: afterStr,
      sourceType: spec.sourceType || existing.sourceType || (spec.tokenName ? 'token' : 'unbound_hardcoded'),
      confidence: spec.confidence ?? existing.confidence ?? (spec.tokenName ? 0.95 : 0.85),
      fallbackUsageCount: Number(spec.fallbackUsageCount ?? existing.fallbackUsageCount ?? 0),
      affectedCount: Number(existing.affectedCount || spec.fallbackUsageCount || 0),
      affectedSelectors: Array.isArray(existing.affectedSelectors) ? existing.affectedSelectors : spec.selectors || [],
    };
    if (state.tokenStageMode === 'base') {
      state.tokenStageMode = 'draft';
    }
  }
  state.tokenDiffError = '';
  applyTokenDraftToStage();
  updateTokenImpactDomInPlace();
}

export function clearTokenDraft({ silent = false } = {}) {
  state.tokenDraftChanges = {};
  state.tokenDraftTotalAffected = 0;
  state.tokenDiffError = '';
  state.tokenXrayPinned = false;
  state.tokenStageMode = 'draft';
  state.tokenComparePeekBase = false;
  applyTokenDraftToStageImmediate();
  postXrayHighlight({ active: false });
  if (!silent) toast('Draft reset');
}
