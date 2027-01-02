import { apiFetch } from '../../api/client.js';
import { computeSyncSig } from '../../api/events.js';
import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { resolveScreenId } from '../../navigation/screens.js';
import { openInbox } from '../../stage/open.js';
import { render } from '../../stage/render.js';
import { closeCommentAsDuplicate } from '../../threads/resolve.js';

export async function clickDuplicates(e, t, next) {
  const mergeDupBtn = t.closest('[data-merge-source][data-merge-target]');
  if (mergeDupBtn) {
    e.stopPropagation();
    const srcId = mergeDupBtn.dataset.mergeSource;
    const dstId = mergeDupBtn.dataset.mergeTarget;
    const reason = mergeDupBtn.dataset.mergeReason || '';
    mergeDupBtn.disabled = true;
    mergeDupBtn.textContent = 'Merging...';
    try {
      const res = await apiFetch(`api/comments/${encodeURIComponent(srcId)}/merge`, {
        method: 'POST',
        body: JSON.stringify({ targetCommentId: dstId, reason }),
      });
      if (res?.sourceComment) {
        const sIdx = state.comments.findIndex((x) => x.id === res.sourceComment.id);
        if (sIdx >= 0) state.comments[sIdx] = res.sourceComment;
      }
      if (res?.targetComment) {
        const tIdx = state.comments.findIndex((x) => x.id === res.targetComment.id);
        if (tIdx >= 0) state.comments[tIdx] = res.targetComment;
      }
      state.lastSyncSig = computeSyncSig(state);
      toast(`Merged: ${res?.sourceUid || 'duplicate'} -> ${res?.targetUid || 'primary thread'}`);
      if (res?.targetComment) {
        const targetSid = resolveScreenId(res.targetComment.screenId) || res.targetComment.screenId;
        state.activeCommentId = res.targetComment.id;
        state.activePinPopoverId = null;
        if (targetSid && targetSid !== state.activeScreenId) {
          openInbox(targetSid, true);
        }
      }
      render(true);
    } catch (err) {
      toast(`Could not merge: ${err.message}`);
      render(true);
    }
    return;
  }

  const dismissDupBtn = t.closest('[data-dismiss-dup-a][data-dismiss-dup-b]');
  if (dismissDupBtn) {
    e.stopPropagation();
    const idA = dismissDupBtn.dataset.dismissDupA;
    const idB = dismissDupBtn.dataset.dismissDupB;
    dismissDupBtn.disabled = true;
    try {
      const res = await apiFetch(`api/comments/${encodeURIComponent(idA)}/dismiss-duplicate`, {
        method: 'POST',
        body: JSON.stringify({ otherCommentId: idB }),
      });
      if (res?.comment) {
        const idxA = state.comments.findIndex((x) => x.id === res.comment.id);
        if (idxA >= 0) state.comments[idxA] = res.comment;
      }
      if (res?.otherComment) {
        const idxB = state.comments.findIndex((x) => x.id === res.otherComment.id);
        if (idxB >= 0) state.comments[idxB] = res.otherComment;
      }
      state.lastSyncSig = computeSyncSig(state);
      toast('Duplicate suggestion dismissed');
      render(true);
    } catch (err) {
      toast(`Could not dismiss: ${err.message}`);
      render(true);
    }
    return;
  }

  const closeDupBtn = t.closest('[data-close-duplicate]');
  if (closeDupBtn) {
    e.stopPropagation();
    closeDupBtn.disabled = true;
    try {
      await closeCommentAsDuplicate(closeDupBtn.dataset.closeDuplicate, closeDupBtn.dataset.duplicateOf);
    } catch (err) {
      toast(`Could not close: ${err.message}`);
      render(true);
    }
    return;
  }
  return next();
}
