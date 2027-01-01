import { apiFetch } from '../api/client.js';
import { computeSyncSig } from '../api/events.js';
import { actions } from '../core/actions.js';
import { toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { syncVariantGroupsFromResponse } from '../stage/variants.js';
import { pushUndoAction } from '../threads/undo.js';

export async function patchCommentGeometry(commentId, geo, recordUndo = true) {
  const comment = state.comments.find((c) => c.id === commentId);
  if (!comment) return;
  const prevGeo = {
    pinX: comment.pinX,
    pinY: comment.pinY,
    pinW: comment.pinW || 0,
    pinH: comment.pinH || 0,
    nativeY: comment.nativeY ?? null,
    nativeH: comment.nativeH ?? null,
  };
  Object.assign(comment, geo);
  if (geo.domAnchor === null) delete comment.domAnchor;
  state.lastSyncSig = computeSyncSig(state);
  try {
    const res = await apiFetch(`api/comments/${encodeURIComponent(commentId)}`, {
      method: 'PATCH',
      body: JSON.stringify(geo),
    });
    if (res?.comment) {
      const idx = state.comments.findIndex((c) => c.id === commentId);
      if (idx >= 0) state.comments[idx] = res.comment;
      syncVariantGroupsFromResponse(res);
      state.lastSyncSig = computeSyncSig(state);
    }
    if (recordUndo) {
      pushUndoAction(
        geo.pinW > 1.5 ? `region #${comment.number}` : `pin position #${comment.number}`,
        async () => {
          await patchCommentGeometry(commentId, prevGeo, false);
        }
      );
      actions.render(true);
    }
    toast(geo.pinW > 1.5 ? 'Region updated' : 'Pin position updated');
  } catch (err) {
    toast(`Could not save position: ${err.message}`);
  }
}
