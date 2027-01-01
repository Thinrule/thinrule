import { state } from '../core/store.js';
import { frameSession } from '../stage/lifecycle.js';
import { render } from '../stage/render.js';

let lab;
let loading;
let pendingRender = false;
let pendingVerification;

export function loadTokenLab() {
  loading ??= import('./index.js').then(module => {
    lab = module;
    const pending = pendingVerification;
    pendingVerification = undefined;
    if (pending?.project === state.projectId && pending?.screen === state.activeScreenId &&
        pending?.load === frameSession.iframeLoadSeq) module.autoVerifyScreenTokenDiffsAfterLoad();
    return module;
  }).catch(error => {
    loading = undefined;
    throw error;
  });
  return loading;
}

export const getTokenLab = () => lab;

export function autoVerifyScreenTokenDiffsAfterLoad() {
  if (lab) return lab.autoVerifyScreenTokenDiffsAfterLoad();
  if (state.tokenLabEnabled && state.level === 'inbox') {
    pendingVerification = { project: state.projectId, screen: state.activeScreenId, load: frameSession.iframeLoadSeq };
  }
}

// The renderer is synchronous. Coalesce cold renders and repaint the current
// view, never the screen or tab captured before the import finished.
export function renderTokensInspectorHtml(tokens, options) {
  if (lab) return lab.renderTokensInspectorHtml(tokens, options);
  if (!pendingRender) {
    pendingRender = true;
    loadTokenLab().then(module => {
      pendingRender = false;
      if (!inspectorOpen()) return;
      if (state.level === 'inbox') module.refreshLiveTokensFromStage();
      render(state.level === 'inbox');
    }).catch(error => {
      pendingRender = false;
      throw error;
    });
  }
  return '';
}

function inspectorOpen() {
  return state.tokenLabEnabled && (state.level === 'inbox'
    ? state.drawerTab === 'tokens'
    : state.sidebarWorld === 'design_system' && state.dsSection !== 'components');
}

// Background frame loads and cleanup must not start a download.
export function refreshLiveTokensFromStage() {
  return lab ? lab.refreshLiveTokensFromStage() : state.liveTokensCache;
}

export function requestLiveTokenAudit(options) {
  return lab ? lab.requestLiveTokenAudit(options) : state.liveTokensCache;
}

export function fetchTasteRulesForContext(options) {
  if (lab) return lab.fetchTasteRulesForContext(options);
  return loadTokenLab().then(module => module.fetchTasteRulesForContext(options));
}

export const stopTokenElementInspect = () => lab?.stopTokenElementInspect();
export const applyTokenDraftToStageImmediate = () => lab?.applyTokenDraftToStageImmediate();
export const updateTokenImpactDomInPlace = () => lab?.updateTokenImpactDomInPlace();
export const setTokenDraftChange = spec => lab?.setTokenDraftChange(spec);
export const syncPinnedXrayHighlight = () => lab?.syncPinnedXrayHighlight();
export const postXrayHighlight = options => lab?.postXrayHighlight(options);
