import { $, postToLiveIframe } from '../core/dom.js';
import { state } from '../core/store.js';
import { getLiveTokensSignature } from '../core/token-summary.js';
import { getScreen } from '../navigation/screens.js';
import { render } from '../stage/render.js';
import { extractLiveCssTokensFromDoc } from './extract.js';

export let bridgeTokenLabReady = false;
let tokenAuditFallbackTimer = null;

export function markTokenBridgeReady() {
  bridgeTokenLabReady = true;
}

export function finishTokenAudit() {
  if (tokenAuditFallbackTimer) {
    clearTimeout(tokenAuditFallbackTimer);
    tokenAuditFallbackTimer = null;
  }
  state.tokenAuditLoading = false;
}

export function requestLiveTokenAudit({ silent = false } = {}) {
  if (!state.tokenLabEnabled) return state.liveTokensCache;
  const iframe = $('live-iframe') || document.querySelector('.compare-twoup-iframe');
  if (!iframe) return state.liveTokensCache;
  if (tokenAuditFallbackTimer) {
    clearTimeout(tokenAuditFallbackTimer);
    tokenAuditFallbackTimer = null;
  }
  if (!silent) state.tokenAuditLoading = true;
  postToLiveIframe({ type: 'thinrule:token-audit-request' }, iframe);
  tokenAuditFallbackTimer = setTimeout(() => {
    tokenAuditFallbackTimer = null;
    state.tokenAuditLoading = false;
    try {
      const sc = getScreen(state.activeScreenId);
      const prevSig = getLiveTokensSignature(state.liveTokensCache);
      extractLiveCssTokensFromDoc(iframe.contentDocument, sc?.title || '');
      const nextSig = getLiveTokensSignature(state.liveTokensCache);
      if (state.drawerTab === 'tokens' && nextSig !== prevSig) {
        render(true);
      }
    } catch {
      // Cross-origin iframe without bridge reply - keep existing audit gracefully
    }
  }, 250);
  return state.liveTokensCache;
}

export function refreshLiveTokensFromStage() {
  if (!state.tokenLabEnabled) return state.liveTokensCache;
  const iframe = $('live-iframe') || document.querySelector('.compare-twoup-iframe');
  if (!iframe) return state.liveTokensCache;
  if (!state.tokenAudit) {
    try {
      const sc = getScreen(state.activeScreenId);
      extractLiveCssTokensFromDoc(iframe.contentDocument, sc?.title || '');
    } catch {
      // ignore cross-origin; postMessage audit below handles it
    }
  }
  return requestLiveTokenAudit({ silent: true });
}
