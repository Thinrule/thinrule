import { toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { render } from '../stage/render.js';
import { buildTokenDraftCssSnippet } from '../utils/token-css.js';
import { requestLiveTokenAudit } from './audit.js';
import { applyTokenDraftToStageImmediate, clearTokenDraft, setTokenDraftChange, updateTokenImpactDomInPlace } from './draft.js';
import { submitTokenDiffToAgent } from './submit.js';
import { fetchTasteRulesForContext, triggerTasteDistillNow } from './taste.js';
import { verifyTokenDiffComment } from './verify.js';
import { postXrayHighlight, startTokenElementInspect, stopTokenElementInspect, syncPinnedXrayHighlight } from './xray.js';

export const tokenActions = {
  'token-stage-mode'(tokStageBtn) {
    if (!state.tokenLabEnabled) return;
    const nextMode = tokStageBtn.dataset.tokenStageMode;
    if (nextMode === 'base' || nextMode === 'draft' || nextMode === 'compare') {
      state.tokenStageMode = nextMode;
      state.tokenComparePeekBase = false;
      applyTokenDraftToStageImmediate();
      render(true);
    }
  },

  'token-compare-toggle'() {
    if (!state.tokenLabEnabled) return;
    state.tokenComparePeekBase = !state.tokenComparePeekBase;
    applyTokenDraftToStageImmediate();
    updateTokenImpactDomInPlace();
    render(true);
  },

  'token-filter'(tokFilterBtn) {
    state.tokenFilter = tokFilterBtn.dataset.tokenFilter || 'all';
    render(state.level === 'inbox');
  },

  'toggle-unbound-expand'() {
    state.tokenUnboundExpanded = !state.tokenUnboundExpanded;
    render(state.level === 'inbox');
  },

  'refresh-token-audit'() {
    requestLiveTokenAudit({ silent: false });
    toast('Re-auditing live tokens...');
  },

  'token-inspect-el'() {
    if (state.tokenInspectElementMode) {
      stopTokenElementInspect();
      postXrayHighlight({ active: false });
    } else {
      startTokenElementInspect();
    }
    render(true);
  },

  'toggle-default-scope'() {
    state.tokenDefaultScope = state.tokenDefaultScope === 'selected' ? 'token' : 'selected';
    render(true);
  },

  'clear-selected-element'() {
    state.tokenSelectedElement = null;
    state.tokenDefaultScope = 'token';
    syncPinnedXrayHighlight();
    render(true);
  },

  'snap-outlier'(snapOutlierBtn) {
    const oid = snapOutlierBtn.dataset.snapOutlier;
    const outlier = state.tokenAudit?.unboundOutliers?.find((o) => o.id === oid);
    if (outlier && (outlier.nearestTokenValue || outlier.nearestToken)) {
      const nextVal = outlier.nearestTokenValue || `var(${outlier.nearestToken})`;
      setTokenDraftChange({
        id: outlier.id,
        scope: 'cluster',
        category: outlier.category,
        property: outlier.property,
        tokenName: outlier.nearestToken || '',
        selector: outlier.selector,
        selectors: outlier.selectors,
        before: outlier.value,
        after: nextVal,
        sourceType: 'unbound_hardcoded',
        fallbackUsageCount: outlier.count,
      });
      render(true);
      toast(`Snapped ${outlier.value} to ${outlier.nearestToken || nextVal}`);
    }
  },

  'toggle-change-scope'(toggleScopeBtn) {
    const cid = toggleScopeBtn.dataset.toggleChangeScope;
    const ch = state.tokenDraftChanges[cid];
    if (ch) {
      const targetElSel = state.tokenSelectedElement?.selector || ch.selectors?.[0] || ch.selector || '';
      if (ch.scope === 'selected') {
        ch.scope = ch.tokenName ? 'token' : 'cluster';
      } else if (targetElSel) {
        ch.scope = 'selected';
        ch.selector = targetElSel;
      }
      applyTokenDraftToStageImmediate();
      render(true);
      toast(ch.scope === 'selected' ? `Scoped to selected element (${ch.selector})` : 'Scoped to global token');
    }
  },

  'reset-token-change'(resetOneBtn) {
    const cid = resetOneBtn.dataset.resetTokenChange;
    if (cid && state.tokenDraftChanges[cid]) {
      delete state.tokenDraftChanges[cid];
      applyTokenDraftToStageImmediate();
      render(true);
    }
  },

  'select-token-row'(selTokRow) {
    const rowId = selTokRow.dataset.selectTokenRow;
    const tokName = selTokRow.dataset.selectTokenName || '';
    state.tokenSelectedKey = state.tokenSelectedKey === rowId ? null : rowId;
    syncPinnedXrayHighlight();
    if (state.tokenSelectedKey) {
      fetchTasteRulesForContext({
        token: tokName,
        component: state.tokenSelectedElement?.component || '',
        route: state.currentIframeRoute || '',
        cacheKey: rowId,
      });
    }
    render(state.level === 'inbox');
  },

  'toggle-xray-pin'() {
    state.tokenXrayPinned = !state.tokenXrayPinned;
    syncPinnedXrayHighlight();
    render(true);
  },

  async 'send-token-diff'() {
    await submitTokenDiffToAgent();
  },

  'copy-token-css'() {
    const css = buildTokenDraftCssSnippet();
    if (css) {
      navigator.clipboard?.writeText?.(css).catch(() => {});
      toast('Copied CSS diff');
    }
  },

  'reset-token-draft'() {
    clearTokenDraft();
    render(true);
  },

  async 'distill-taste-now'() {
    await triggerTasteDistillNow();
  },

  'verify-token-diff'(verifyDiffBtn) {
    if (!state.tokenLabEnabled) return;
    const cid = verifyDiffBtn.dataset.verifyTokenDiff;
    const cmt = state.comments.find((c) => c.id === cid);
    if (cmt && !state.tokenVerifyingIds.has(cid)) verifyTokenDiffComment(cmt, { silent: false });
  },

  'toggle-verify-details'(toggleVerifyDetBtn) {
    const cid = toggleVerifyDetBtn.dataset.toggleVerifyDetails;
    if (state.tokenVerifyExpandedIds.has(cid)) state.tokenVerifyExpandedIds.delete(cid);
    else state.tokenVerifyExpandedIds.add(cid);
    render(true);
  },
};
