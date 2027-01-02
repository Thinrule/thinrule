import { pickCompareVariant } from '../../compare/variants.js';
import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { triggerCommentHighlight } from '../../navigation/comments.js';
import { focusCommentOnStage } from '../../navigation/focus.js';
import { isAllReviewScope, syncUrl } from '../../navigation/history.js';
import { getExpectedAppRoute } from '../../navigation/preview.js';
import { getScreen, resolveScreenId } from '../../navigation/screens.js';
import { openInbox } from '../../stage/open.js';
import { render } from '../../stage/render.js';
import { requestScrollCommentToTop } from '../../threads/order.js';
import { getCommentStatus } from '../../utils/status.js';
import { restoreCommentViewport } from '../../utils/viewport.js';

export async function clickRoutes(e, t, next) {
  const jumpComment = t.closest('[data-jump-comment-screen]');
  if (jumpComment && !t.closest('[data-locate-comment], [data-comment-status], select, option')) {
    const targetSid = resolveScreenId(jumpComment.dataset.jumpCommentScreen);
    const targetCid = jumpComment.dataset.jumpCommentId;
    const cObj = state.comments.find((c) => c.id === targetCid);
    const isTargetResolved = Boolean(cObj && getCommentStatus(cObj) === 'resolved');
    if (isTargetResolved && targetCid) {
      state.deepLinkedResolvedId = targetCid;
    }
    if (targetCid) {
      state.pinnedVisibleCommentIds.add(targetCid);
    }
    const keepAllScope = isAllReviewScope();
    const keepTab = keepAllScope ? 'all_comments' : 'threads';
    if (keepAllScope) {
      state.expandedAllCommentId = targetCid || null;
    }
    state.editingMessage = null;
    if (targetSid && targetSid !== state.activeScreenId) {
      if (cObj) restoreCommentViewport(cObj);
      if (targetCid) requestScrollCommentToTop(targetCid, { behavior: 'instant' });
      openInbox(targetSid, true, {
        mode: cObj?.stageMode || undefined,
        source: cObj?.liveSource || undefined,
        preset: cObj?.presetId || undefined,
        demo: cObj?.demoMode || undefined,
        appRoute: cObj?.appRoute || undefined,
        appViewState: cObj?.appViewState || undefined,
        tab: keepTab,
        activeCommentId: targetCid || undefined,
        urlCommentId: targetCid || undefined,
        keepDeepLinkedResolved: isTargetResolved,
      });
      if (targetCid) {
        triggerCommentHighlight(targetCid);
      }
      return;
    }
    state.drawerTab = 'threads';
    state.reviewScope = keepAllScope ? 'all' : 'screen';
    state.activeCommentId = targetCid || null;
    state.urlCommentId = targetCid || null;
    if (targetCid) requestScrollCommentToTop(targetCid, { behavior: 'smooth' });
    if (cObj) {
      focusCommentOnStage(cObj);
    } else {
      syncUrl();
      render(true);
    }
    if (targetCid) {
      triggerCommentHighlight(targetCid);
    }
    return;
  }

  const jump = t.closest('[data-jump-route]');
  if (jump) {
    openInbox(jump.dataset.jumpRoute, true);
    return;
  }

  if (t.closest('[data-route-back]')) {
    const prev = state.routeHistory.pop();
    if (prev) openInbox(prev, false);
    return;
  }

  if (t.closest('[data-reset-iframe]')) {
    const sc = getScreen(state.activeScreenId);
    state.pendingIframeRoute = null;
    state.currentIframeRoute = getExpectedAppRoute(sc);
    state.pendingPin = null;
    render(false);
    toast('Reset to initial route');
    return;
  }

  const approveVarBtn = t.closest('[data-approve-variant]');
  if (approveVarBtn) {
    await pickCompareVariant(approveVarBtn.dataset.approveVariant);
    return;
  }
  return next();
}
