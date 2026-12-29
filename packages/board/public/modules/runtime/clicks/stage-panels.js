import { scheduleLiveDevParityScan } from '../../compare/dev-parity.js';
import { exitVariantCompareMode } from '../../compare/variants.js';
import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { cancelLiveInlineTextEdit } from '../../inline-edit/bar.js';
import { enterEditTextMode, syncIframeEditModeFlag } from '../../inline-edit/mode.js';
import { syncUrl } from '../../navigation/history.js';
import { getExpectedAppRoute } from '../../navigation/preview.js';
import { getScreen } from '../../navigation/screens.js';
import { openInbox } from '../../stage/open.js';
import { isDevCompareActiveFor, isTwoUpVariantCompareActive, restorePanelsFromEye } from '../../stage/panels.js';
import { render } from '../../stage/render.js';
import { stepScreenZoom } from '../../stage/scale.js';
import { refreshAllCommentsOrder } from '../../threads/order.js';
import { deleteComment } from '../../threads/resolve.js';
import { fetchTasteRulesForContext, postXrayHighlight, refreshLiveTokensFromStage, stopTokenElementInspect } from '../../tokens/lazy.js';
import { VIEWPORT_PRESETS } from '../../utils/viewport.js';

let confirmDeleteResetTimer = null;

export async function clickStagePanels(e, t, next) {
  const delCmtBtn = t.closest('[data-delete-comment]');
  if (delCmtBtn) {
    e.stopPropagation();
    const cid = delCmtBtn.dataset.deleteComment;
    if (!cid) return;
    if (state.confirmDeleteCommentId === cid) {
      clearTimeout(confirmDeleteResetTimer);
      await deleteComment(cid);
    } else {
      state.confirmDeleteCommentId = cid;
      clearTimeout(confirmDeleteResetTimer);
      confirmDeleteResetTimer = setTimeout(() => {
        if (state.confirmDeleteCommentId === cid) {
          state.confirmDeleteCommentId = null;
          render(true);
        }
      }, 4200);
      render(true);
    }
    return;
  }

  if (state.confirmDeleteCommentId) {
    state.confirmDeleteCommentId = null;
  }

  const cBtn = t.closest('[data-cursor]');
  if (cBtn) {
    const nextCursor = cBtn.dataset.cursor;
    if (nextCursor === 'edit_text') {
      enterEditTextMode();
      return;
    }
    cancelLiveInlineTextEdit({ keepDraft: false });
    const wasTwoUp = isTwoUpVariantCompareActive();
    if (!state.showPinsInInteract) {
      state.showPinsInInteract = true;
      restorePanelsFromEye();
    }
    if (nextCursor === 'interact' && wasTwoUp) {
      state.cursorMode = 'interact';
      syncIframeEditModeFlag();
      toast('Both live variants are interactive');
      render(true);
      return;
    }
    if (state.compareMode) {
      exitVariantCompareMode();
      syncUrl();
    }
    state.cursorMode = nextCursor;
    state.pendingPin = null;
    syncIframeEditModeFlag();
    toast(state.cursorMode === 'interact' ? 'Interact mode (V)' : 'Comment mode (C)');
    render(!wasTwoUp);
    return;
  }

  const vpBtn = t.closest('[data-select-viewport]');
  if (vpBtn) {
    const vp = VIEWPORT_PRESETS.find((item) => item.id === vpBtn.dataset.selectViewport);
    if (vp) {
      state.viewportPreset = vp.id;
      state.viewportW = vp.w;
      state.viewportH = vp.h;
      state.screenZoom = 'fit';
      state.openPopover = null;
      render(true);
      toast(vp.w ? `Viewport: ${vp.label} (${vp.w}\u00D7${vp.h || vp.displayH})` : `Viewport: ${vp.label}`);
    }
    return;
  }

  const sZoom = t.closest('[data-screen-zoom]');
  if (sZoom) {
    const a = sZoom.dataset.screenZoom;
    if (a === 'in') stepScreenZoom(1);
    else if (a === 'out') stepScreenZoom(-1);
    else {
      state.screenZoom = state.screenZoom === 'fit' ? 1 : 'fit';
      render(true);
    }
    return;
  }

  const dTab = t.closest('[data-drawer-tab]');
  if (dTab) {
    state.openPopover = null;
    const nextTab = dTab.dataset.drawerTab;
    if (['dev', 'spec', 'parity'].includes(nextTab)) state.urlCommentId = null;
    if (nextTab === 'all_comments') {
      state.drawerTab = 'threads';
      state.reviewScope = 'all';
      refreshAllCommentsOrder(state.comments);
    } else if (nextTab === 'spec' || nextTab === 'dev') {
      state.drawerTab = nextTab;
      state.hideRightDrawer = false;
      stopTokenElementInspect();
      if (!state.tokenXrayPinned) postXrayHighlight({ active: false });
    } else if (nextTab === 'parity') {
      state.drawerTab = 'parity';
      state.hideRightDrawer = false;
      stopTokenElementInspect();
      if (!state.tokenXrayPinned) postXrayHighlight({ active: false });
      const curSc = getScreen(state.activeScreenId);
      if (curSc && isDevCompareActiveFor(curSc) && state.devParityScanScreenId !== curSc.id) {
        scheduleLiveDevParityScan(curSc, 150, true);
      }
    } else if (nextTab === 'tokens') {
      if (!state.tokenLabEnabled) {
        state.drawerTab = 'threads';
      } else {
        state.drawerTab = 'tokens';
        refreshLiveTokensFromStage();
        fetchTasteRulesForContext({ route: state.currentIframeRoute || '' });
      }
    } else {
      state.drawerTab = 'threads';
      state.reviewScope = 'screen';
      stopTokenElementInspect();
      if (!state.tokenXrayPinned) postXrayHighlight({ active: false });
    }
    syncUrl();
    render(true);
    return;
  }

  const stMode = t.closest('[data-stage-mode]');
  if (stMode) {
    const sc = getScreen(state.activeScreenId);
    state.stageMode = stMode.dataset.stageMode;
    state.pendingPin = null;
    state.pendingIframeRoute = null;
    state.currentIframeRoute = getExpectedAppRoute(sc);
    if (state.stageMode === 'live') {
      state.cursorMode = 'interact';
    }
    syncUrl();
    render(false);
    return;
  }

  const liveSrcBtn = t.closest('[data-live-source]');
  if (liveSrcBtn) {
    const sc = getScreen(state.activeScreenId);
    state.liveSource = liveSrcBtn.dataset.liveSource;
    state.stageMode = 'live';
    state.pendingPin = null;
    state.pendingIframeRoute = null;
    state.currentIframeRoute = getExpectedAppRoute(sc);
    syncUrl();
    render(false);
    return;
  }

  const variantHostBtn = t.closest('[data-select-variant-host]');
  if (variantHostBtn) {
    state.openPopover = null;
    const hostId = variantHostBtn.dataset.selectVariantHost;
    if (!hostId) return;
    const wasComparing = state.compareMode;
    const hadDynamicVariant = Boolean(state.activeDynamicVariantRef);
    state.activeDynamicVariantRef = null;
    if (wasComparing) {
      exitVariantCompareMode();
    }
    if (hostId !== state.activeScreenId) {
      openInbox(hostId, true, { keepVariantHost: true });
    } else if (wasComparing || hadDynamicVariant) {
      syncUrl();
      render(false);
    } else render(true);
    return;
  }
  return next();
}
