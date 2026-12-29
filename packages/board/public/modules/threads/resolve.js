import { playHardwareTest } from '../../hardware-audio.js';
import { apiFetch } from '../api/client.js';
import { computeSyncSig } from '../api/events.js';
import { actions } from '../core/actions.js';
import { toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { getNavigationSequence } from '../navigation/entries.js';
import { syncUrl } from '../navigation/history.js';
import { getScreen, resolveScreenId } from '../navigation/screens.js';
import { confirmAcceptWithGuard, inspectThreadAcceptReadiness } from '../pins/accept-guard.js';
import { openInbox } from '../stage/open.js';
import { syncVariantGroupsFromResponse } from '../stage/variants.js';
import { saveVerdict } from '../stage/verdict.js';
import { getVerdict } from '../utils/screen-status.js';
import { commentStatusLabel, getCommentStatus, getCommentUid } from '../utils/status.js';
import { restoreCommentViewport } from '../utils/viewport.js';
import { pushUndoAction } from './undo.js';

export async function closeCommentAsDuplicate(commentId, primaryCommentId) {
  const cur = state.comments.find((c) => c.id === commentId);
  const primary = state.comments.find((c) => c.id === primaryCommentId);
  if (!cur || !primary) return;
  const prevStatus = getCommentStatus(cur);
  const pCanon = resolveScreenId(primary.screenId);
  const pSc = state.screens.find((s) => s.id === pCanon);
  const pScShort = String(pSc?.title || primary.screenId).split(' · ')[0];
  const noteText = `Closed as duplicate of thread #${primary.number} · ${pScShort} (${primary.id})`;
  const res = await apiFetch(`api/comments/${encodeURIComponent(commentId)}/replies`, {
    method: 'POST',
    body: JSON.stringify({
      text: noteText,
      status: 'resolved',
      autoDistill: false,
      author: state.session?.author,
      role: state.session?.role,
    }),
  });
  const idx = state.comments.findIndex((c) => c.id === commentId);
  if (idx >= 0 && res?.comment) state.comments[idx] = res.comment;
  syncVariantGroupsFromResponse(res);
  if (res?.lifecycleStatus && res?.screenId) {
    state.lifecycles[res.screenId] = { lifecycleStatus: res.lifecycleStatus, author: state.session?.author, updatedAt: res.comment?.updatedAt };
  }
  state.lastSyncSig = computeSyncSig(state);
  pushUndoAction(`close duplicate #${cur.number}`, async () => {
    await toggleResolve(commentId, prevStatus, false);
  });
  state.pinnedVisibleCommentIds.delete(commentId);
  if (state.deepLinkedResolvedId === commentId) {
    state.deepLinkedResolvedId = null;
  }
  if (state.urlCommentId === commentId) {
    state.urlCommentId = null;
    syncUrl(false);
  }
  if (!state.showResolvedComments && state.activeCommentId === commentId) {
    state.activeCommentId = null;
  }
  if (!state.showResolvedComments && state.inlinePopoverCommentId === commentId) {
    state.inlinePopoverCommentId = null;
  }
  toast(`Closed as duplicate of #${primary.number} · ${pScShort} (⌘Z undo)`);
  actions.render(true);
}

export async function toggleResolve(commentId, nextStatus, recordUndo = true, opts = null) {
  const existing = state.comments.find((c) => c.id === commentId);
  const prevStatus = existing ? getCommentStatus(existing) : 'in_progress';
  const prevNum = existing?.number || '';
  let verificationMode = '';
  if (nextStatus === 'resolved' && prevStatus !== 'resolved' && !opts?.forceAccept && existing && typeof document !== 'undefined') {
    const readiness = inspectThreadAcceptReadiness(existing);
    if (!readiness.ok) {
      const choice = await confirmAcceptWithGuard(existing, readiness);
      if (choice === 'switch_viewport') {
        restoreCommentViewport(existing);
        syncUrl(false);
        actions.render(true);
        toast('Restored recorded viewport - recheck before accepting');
        return { cancelled: true, switchedViewport: true };
      }
      if (choice !== 'accept_anyway') {
        actions.render(true);
        return { cancelled: true };
      }
      verificationMode = 'manual_unverified';
    } else {
      verificationMode = 'live_verified';
    }
  } else if (nextStatus === 'resolved' && opts?.verificationMode) {
    verificationMode = opts.verificationMode;
  }
  const res = await apiFetch(`api/comments/${encodeURIComponent(commentId)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      status: nextStatus,
      ...(verificationMode ? { verificationMode } : {}),
      resolvedBy: state.session?.author,
      author: state.session?.author,
    }),
  });
  const idx = state.comments.findIndex((c) => c.id === commentId);
  if (idx >= 0) state.comments[idx] = res.comment;
  syncVariantGroupsFromResponse(res);
  state.lastSyncSig = computeSyncSig(state);
  if (res.lifecycleStatus && res.screenId) {
    state.lifecycles[res.screenId] = { lifecycleStatus: res.lifecycleStatus, author: state.session?.author, updatedAt: res.comment.updatedAt };
  }
  const normalized = getCommentStatus(res.comment);
  if (recordUndo && prevStatus !== normalized) {
    pushUndoAction(`status #${prevNum} (${commentStatusLabel(normalized)})`, async () => {
      await toggleResolve(commentId, prevStatus, false);
    });
  }
  if (normalized === 'resolved' && prevStatus !== 'resolved') {
    actions.triggerZbsCelebration('resolved');
  }
  if (normalized === 'resolved') {
    state.pinnedVisibleCommentIds.delete(commentId);
    if (state.deepLinkedResolvedId === commentId) {
      state.deepLinkedResolvedId = null;
    }
    if (state.urlCommentId === commentId) {
      state.urlCommentId = null;
      syncUrl(false);
    }
    if (!state.showResolvedComments) {
      if (state.activeCommentId === commentId) state.activeCommentId = null;
      if (state.expandedAllCommentId === commentId) state.expandedAllCommentId = null;
      if (state.inlinePopoverCommentId === commentId) state.inlinePopoverCommentId = null;
    }
  }
  if (normalized === 'resolved' && !state.showResolvedComments) {
    toast('Thread resolved (\u2318Z to undo)');
  } else {
    toast(`Thread status: ${commentStatusLabel(normalized)}`);
  }
  actions.syncLiveIframeTextEdits();
  actions.render(true);
}

export async function deleteComment(commentId) {
  const existing = state.comments.find((c) => c && c.id === commentId);
  if (!existing) return;
  const uid = getCommentUid(existing);
  const res = await apiFetch(`api/comments/${encodeURIComponent(commentId)}`, {
    method: 'DELETE',
  });
  if (!res || !res.ok) return;
  state.comments = state.comments.filter((c) => c && c.id !== commentId);
  if (state.activeCommentId === commentId) state.activeCommentId = null;
  if (state.inlinePopoverCommentId === commentId) {
    delete state.inlinePopoverDragPos[commentId];
    state.inlinePopoverCommentId = null;
  }
  if (state.expandedAllCommentId === commentId) state.expandedAllCommentId = null;
  if (state.highlightedCommentId === commentId) state.highlightedCommentId = null;
  if (state.confirmDeleteCommentId === commentId) state.confirmDeleteCommentId = null;
  if (res.lifecycleStatus && res.screenId) {
    state.lifecycles[res.screenId] = {
      lifecycleStatus: res.lifecycleStatus,
      author: state.session?.author,
      updatedAt: new Date().toISOString(),
    };
  }
  state.lastSyncSig = computeSyncSig(state);
  actions.syncLiveIframeTextEdits();
  playHardwareTest('key');
  toast(`Deleted ${uid}`);
  actions.render(true);
}

export async function approveAndAdvance() {
  if (state.compareMode && state.variantComparePair) {
    toast('Choose Approve A or Approve B in split compare');
    return;
  }
  const sc = getScreen(state.activeScreenId);
  if (!sc) return;
  const wasAccepted = getVerdict(sc.id) === 'ok';
  state.openPopover = null;
  await saveVerdict(state.activeScreenId, 'ok', undefined, undefined, null);
  if (!wasAccepted) actions.triggerZbsCelebration('approved');
  const seq = getNavigationSequence(sc);
  const idx = seq.findIndex((s) => s.id === sc.id);
  toast('Screen approved');
  if (idx >= 0 && seq[idx + 1]) {
    openInbox(seq[idx + 1].id, true);
  }
}
