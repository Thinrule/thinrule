import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { syncUrl } from '../../navigation/history.js';
import { saveNewPin } from '../../pins/save.js';
import { render } from '../../stage/render.js';
import { toggleVoiceRecording } from '../../threads/recording.js';
import { pickThreadDecision } from '../../threads/reply.js';
import { getCommentStatus } from '../../utils/status.js';

export async function clickPinActions(e, t, next) {
  const voiceBtn = t.closest('[data-voice-target]');
  if (voiceBtn) {
    e.preventDefault();
    e.stopPropagation();
    await toggleVoiceRecording(voiceBtn.dataset.voiceTarget);
    return;
  }

  if (t.closest('[data-cancel-pin]')) {
    state.pendingPin = null;
    render(true);
    return;
  }

  if (t.closest('[data-save-pin]')) {
    await saveNewPin();
    return;
  }

  const cmtFilterBtn = t.closest('[data-cmt-filter]');
  if (cmtFilterBtn) {
    state.pinnedVisibleCommentIds.clear();
    state.deepLinkedResolvedId = null;
    const nextFilter = cmtFilterBtn.dataset.cmtFilter || 'all';
    state.commentStatusFilter = nextFilter;
    state.showResolvedComments = nextFilter === 'resolved';
    if (state.urlCommentId) {
      state.urlCommentId = null;
      syncUrl(false);
    }
    if (nextFilter !== 'resolved') {
      const curAct = state.activeCommentId ? state.comments.find((c) => c.id === state.activeCommentId) : null;
      if (curAct && getCommentStatus(curAct) === 'resolved') {
        state.activeCommentId = null;
        if (state.expandedAllCommentId === curAct.id) state.expandedAllCommentId = null;
        if (state.inlinePopoverCommentId === curAct.id) state.inlinePopoverCommentId = null;
      }
    }
    render(true);
    return;
  }

  if (t.closest('[data-comment-status]')) {
    e.stopPropagation();
    return;
  }

  const pickDecBtn = t.closest('[data-pick-decision]');
  if (pickDecBtn) {
    e.stopPropagation();
    pickDecBtn.disabled = true;
    try {
      await pickThreadDecision(pickDecBtn.dataset.pickDecision, pickDecBtn.dataset.decisionLabel);
    } catch (err) {
      toast(`Could not send choice: ${err.message}`);
      render(true);
    }
    return;
  }
  return next();
}
