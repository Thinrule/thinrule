import { syncConnectDialogSubtitle } from '../api/connect.js';
import { setDevCompareLayout, toggleDevCompareMode } from '../compare/dev-mode.js';
import { exitDevCompareMode, resetDevParityDiffState, scheduleLiveDevParityScan } from '../compare/dev-parity.js';
import { handleCompareTiergraderKeydown } from '../compare/tiergrader.js';
import { activateVariantSplitCompare, exitVariantCompareMode } from '../compare/variants.js';
import { registerActions } from '../core/actions.js';
import { getLiveTokensSignature, updateTasteSummaryFromPayload } from '../core/token-summary.js';
import { collectRecentPinFaults } from '../faults/capture.js';
import { installIframeFaultCapture } from '../faults/iframe.js';
import { getInlineEdit } from '../inline-edit/active.js';
import { cancelLiveInlineTextEdit, positionInlineTextBar } from '../inline-edit/bar.js';
import { closeLiveElementContextMenu, dismissBoardOverlaysFromIframe, isLiveElementContextMenuOpen, openLiveElementContextMenu, shouldSkipLiveContextMenu } from '../inline-edit/context-menu.js';
import { isDraggingPanel } from '../inline-edit/floating-panels.js';
import { attachLiveIframeTextEditHandlers } from '../inline-edit/handlers.js';
import { enterEditTextMode, syncIframeEditModeFlag } from '../inline-edit/mode.js';
import { syncLiveIframeTextEdits } from '../inline-edit/sync.js';
import { backToMap } from '../navigation/map.js';
import { pinInteraction } from '../pins/interaction.js';
import { getCompareSources } from '../stage/compare-sources.js';
import { openInbox } from '../stage/open.js';
import { attachIframePinchZoom } from '../stage/pinch.js';
import { enforceSurfaceProfileInvariants } from '../stage/profile.js';
import { render } from '../stage/render.js';
import { applyDesktopScale } from '../stage/scale.js';
import { detachSwipeScrollSync, stabilizeCompareSwipeIframe } from '../stage/swipe-frames.js';
import { renderTopbar } from '../stage/topbar.js';
import { markMessageShimmerReveal } from '../threads/messages.js';
import { refreshAllCommentsOrder, requestScrollCommentToTop, scrollCommentCardToTop } from '../threads/order.js';
import { voiceState } from '../threads/voice.js';
import { applyTokenDraftToStageImmediate, autoVerifyScreenTokenDiffsAfterLoad, refreshLiveTokensFromStage, renderTokensInspectorHtml, requestLiveTokenAudit, stopTokenElementInspect } from '../tokens/lazy.js';
import { resetHoveredComment } from './hover-sync.js';
import { triggerZbsCelebration } from './modals.js';

export function registerBoardActions() {
  registerActions({
    applyTokenDraftToStageImmediate,
    attachIframePinchZoom,
    attachLiveIframeTextEditHandlers,
    autoVerifyScreenTokenDiffsAfterLoad,
    cancelLiveInlineTextEdit,
    closeLiveElementContextMenu,
    dismissBoardOverlaysFromIframe,
    isLiveElementContextMenuOpen,
    shouldSkipLiveContextMenu,
    collectRecentPinFaults,
    enterEditTextMode,
    getInlineEdit,
    getLiveTokensSignature,
    handleCompareTiergraderKeydown,
    installIframeFaultCapture,
    isDraggingPanel,
    openLiveElementContextMenu,
    positionInlineTextBar,
    refreshLiveTokensFromStage,
    renderTokensInspectorHtml,
    requestLiveTokenAudit,
    resetHoveredComment,
    setDevCompareLayout,
    stopTokenElementInspect,
    syncIframeEditModeFlag,
    syncLiveIframeTextEdits,
    toggleDevCompareMode,
    triggerZbsCelebration,
    activateVariantSplitCompare,
    applyDesktopScale,
    backToMap,
    detachSwipeScrollSync,
    enforceSurfaceProfileInvariants,
    exitDevCompareMode,
    exitVariantCompareMode,
    getCompareSources,
    markMessageShimmerReveal,
    openInbox,
    refreshAllCommentsOrder,
    render,
    renderTopbar,
    requestScrollCommentToTop,
    resetDevParityDiffState,
    scheduleLiveDevParityScan,
    scrollCommentCardToTop,
    stabilizeCompareSwipeIframe,
    syncConnectDialogSubtitle,
    updateTasteSummaryFromPayload,
    isEditingStage: () => voiceState.status !== 'idle' || Boolean(pinInteraction.activePinManip),
  });
}
