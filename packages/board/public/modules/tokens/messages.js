import { state } from '../core/store.js';
import { getLiveTokensSignature } from '../core/token-summary.js';
import { getScreen } from '../navigation/screens.js';
import { render } from '../stage/render.js';
import { normalizeTokenAuditPayload } from '../utils/token-audit.js';
import { finishTokenAudit, markTokenBridgeReady } from './audit.js';
import { updateTokenImpactDomInPlace } from './draft.js';
import { fetchTasteRulesForContext } from './taste.js';
import { handleTokenVerifyResult } from './verify.js';
import { postXrayHighlight, stopTokenElementInspect } from './xray.js';

export function handleTokenMessage(msg) {
  if (msg.type === 'thinrule:token-audit-result') {
    markTokenBridgeReady();
    finishTokenAudit();
    const sc = getScreen(state.activeScreenId);
    const prevSig = getLiveTokensSignature(state.liveTokensCache);
    normalizeTokenAuditPayload(msg, sc?.title || '');
    const nextSig = getLiveTokensSignature(state.liveTokensCache);
    if ((state.drawerTab === 'tokens' || state.sidebarWorld === 'design_system') && nextSig !== prevSig) {
      render(state.level === 'inbox');
    } else if (state.drawerTab === 'tokens' && !prevSig) {
      render(true);
    }
    return;
  }

  if (msg.type === 'thinrule:element-style-result') {
    markTokenBridgeReady();
    stopTokenElementInspect();
    if (msg.found === false) return;
    state.tokenSelectedElement = {
      selector: String(msg.selector || ''),
      tag: String(msg.tag || msg.tagName || ''),
      role: String(msg.role || ''),
      component: String(msg.component || ''),
      dataSlot: String(msg.dataSlot || ''),
      text: String(msg.text || ''),
      rect: msg.rect || null,
      styles: msg.styles || {},
      properties: msg.properties || {},
    };
    state.tokenDefaultScope = 'selected';
    if (state.tokenSelectedElement.selector) {
      postXrayHighlight({
        active: true,
        boundSelectors: [state.tokenSelectedElement.selector],
        label: `Selected · ${state.tokenSelectedElement.component || state.tokenSelectedElement.selector}`,
      });
      fetchTasteRulesForContext({
        component: state.tokenSelectedElement.component || state.tokenSelectedElement.tag,
        route: state.currentIframeRoute || '',
        cacheKey: `el:${state.tokenSelectedElement.selector}`,
      });
    }
    render(true);
    return;
  }

  if (msg.type === 'thinrule:token-draft-applied') {
    markTokenBridgeReady();
    state.tokenDraftTotalAffected = Number(msg.totalAffectedNodes || 0);
    if (Array.isArray(msg.perChange)) {
      for (const pc of msg.perChange) {
        if (pc && pc.id && state.tokenDraftChanges[pc.id]) {
          state.tokenDraftChanges[pc.id].affectedCount = Number(pc.affectedCount || 0);
          if (Array.isArray(pc.affectedSelectors)) {
            state.tokenDraftChanges[pc.id].affectedSelectors = pc.affectedSelectors.slice(0, 24);
          }
        }
      }
    }
    updateTokenImpactDomInPlace();
    return;
  }

  if (msg.type === 'thinrule:token-verify-result') {
    markTokenBridgeReady();
    handleTokenVerifyResult(msg);
    return;
  }
}
