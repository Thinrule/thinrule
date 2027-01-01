import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { triggerCommentHighlight } from '../../navigation/comments.js';
import { focusCommentOnStage } from '../../navigation/focus.js';
import { isAllReviewScope, syncUrl } from '../../navigation/history.js';
import { resolveScreenId } from '../../navigation/screens.js';
import { pinInteraction } from '../../pins/interaction.js';
import { openInbox } from '../../stage/open.js';
import { render } from '../../stage/render.js';
import { requestScrollCommentToTop } from '../../threads/order.js';
import { toggleResolve } from '../../threads/resolve.js';
import { getCommentStatus } from '../../utils/status.js';
import { getScrollBehavior, isMobileViewport, restoreCommentViewport } from '../../utils/viewport.js';

export async function clickThreadFocus(e, t) {
  const resBtn = t.closest('[data-toggle-resolve]');
  if (resBtn) {
    e.stopPropagation();
    await toggleResolve(resBtn.dataset.toggleResolve, resBtn.dataset.nextStatus);
    return;
  }

  const focusReplyBtn = t.closest('[data-focus-reply]');
  if (focusReplyBtn) {
    e.stopPropagation();
    const cid = focusReplyBtn.dataset.focusReply;
    const inPopover = Boolean(focusReplyBtn.closest('.pin-thread-popover'));
    const cur = state.comments.find((c) => c.id === cid);
    const curStatus = cur ? getCommentStatus(cur) : '';
    if (cid) {
      state.activeCommentId = cid;
      if (state.commentStatusFilter !== 'all') {
        state.pinnedVisibleCommentIds.add(cid);
      }
    }
    if (cid && curStatus && curStatus !== 'in_progress') {
      focusReplyBtn.disabled = true;
      try {
        await toggleResolve(cid, 'in_progress');
      } catch (err) {
        toast(`Failed to return thread: ${err.message}`);
        focusReplyBtn.disabled = false;
        return;
      }
    }
    const scope = inPopover ? document.querySelector('.pin-thread-popover') : document.querySelector('.inbox-drawer');
    const form =
      scope?.querySelector(`form[data-reply-form="${CSS.escape(cid)}"]`) ||
      document.querySelector(`form[data-reply-form="${CSS.escape(cid)}"]`);
    const textarea = form?.querySelector('textarea');
    if (textarea) {
      textarea.scrollIntoView({ behavior: getScrollBehavior('smooth'), block: 'nearest' });
      textarea.focus();
    }
    return;
  }

  if (t.closest('[data-close-pin-popover]')) {
    if (state.inlinePopoverCommentId) delete state.inlinePopoverDragPos[state.inlinePopoverCommentId];
    state.inlinePopoverCommentId = null;
    render(true);
    return;
  }

  const openInDrawerBtn = t.closest('[data-open-pin-in-drawer]');
  if (openInDrawerBtn) {
    const cid = openInDrawerBtn.dataset.openPinInDrawer;
    if (cid) delete state.inlinePopoverDragPos[cid];
    state.activeCommentId = cid;
    state.inlinePopoverCommentId = null;
    state.hideRightDrawer = false;
    state.drawerTab = 'threads';
    requestScrollCommentToTop(cid, { behavior: 'smooth' });
    render(true);
    return;
  }

  if (t.closest('[data-resize-comment]')) return;

  const locateBtn = t.closest('[data-locate-comment]');
  if (locateBtn) {
    e.stopPropagation();
    const cid = locateBtn.dataset.locateComment;
    const cObj = state.comments.find((c) => c.id === cid);
    if (cObj) {
      const targetSid = resolveScreenId(cObj.screenId);
      const isTargetResolved = getCommentStatus(cObj) === 'resolved';
      if (isTargetResolved) state.deepLinkedResolvedId = cid;
      state.pinnedVisibleCommentIds.add(cid);
      restoreCommentViewport(cObj);
      state.activeCommentId = cid;
      state.urlCommentId = cid;
      if (targetSid && (state.level !== 'inbox' || targetSid !== state.activeScreenId)) {
        openInbox(targetSid, true, {
          mode: cObj.stageMode || undefined,
          source: cObj.liveSource || undefined,
          preset: cObj.presetId || undefined,
          demo: cObj.demoMode || undefined,
          appRoute: cObj.appRoute || undefined,
          appViewState: cObj.appViewState || undefined,
          tab: isAllReviewScope() ? 'all_comments' : 'threads',
          activeCommentId: cid,
          urlCommentId: cid,
          expandAllComment: false,
          keepDeepLinkedResolved: isTargetResolved,
        });
      } else {
        focusCommentOnStage(cObj);
      }
      triggerCommentHighlight(cid);
    }
    return;
  }

  const fCmt = t.closest('[data-focus-comment]');
  if (fCmt) {
    const isCanvasPin = Boolean(fCmt.closest('#live-overlay'));
    if (isCanvasPin && Date.now() < pinInteraction.suppressPinClickUntil) return;
    const cid = fCmt.dataset.focusComment;
    state.activeCommentId = cid;
    state.urlCommentId = cid;
    const cObj = state.comments.find((c) => c.id === state.activeCommentId);
    if (cObj?.bucket === 'claude-archive') {
      state.drawerTab = 'archive';
    } else if (!isAllReviewScope()) {
      state.drawerTab = 'threads';
    }
    if (isAllReviewScope()) {
      state.expandedAllCommentId = cid;
    }
    if (isMobileViewport()) {
      state.mobileDrawer = 'comments';
      state.inlinePopoverCommentId = null;
    } else if (state.hideRightDrawer && isCanvasPin) {
      state.inlinePopoverCommentId = state.inlinePopoverCommentId === cid ? null : cid;
    } else {
      state.inlinePopoverCommentId = null;
    }
    if (!state.hideRightDrawer) {
      requestScrollCommentToTop(cid, { behavior: 'smooth' });
    }
    if (cObj) {
      focusCommentOnStage(cObj);
    } else {
      syncUrl();
      render(true);
    }
    if (!isCanvasPin && cid) {
      triggerCommentHighlight(cid);
    }
    return;
  }

  const inactiveCard = t.closest('.inbox-drawer .thread-card[data-thread-card]');
  if (
    inactiveCard &&
    inactiveCard.dataset.threadCard &&
    inactiveCard.dataset.threadCard !== state.activeCommentId &&
    !t.closest('button, a, input, textarea, select, label, summary, [data-open-shot]') &&
    !String(window.getSelection?.()?.toString() || '').trim()
  ) {
    const cid = inactiveCard.dataset.threadCard;
    state.activeCommentId = cid;
    state.urlCommentId = cid;
    if (isAllReviewScope()) {
      state.expandedAllCommentId = cid;
    }
    const cObj = state.comments.find((c) => c.id === cid);
    requestScrollCommentToTop(cid, { behavior: 'smooth' });
    if (cObj) {
      focusCommentOnStage(cObj);
    } else {
      syncUrl();
      render(true);
    }
    triggerCommentHighlight(cid);
  }
}
