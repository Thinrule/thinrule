import { apiFetch, projectQueryString } from '../api/client.js';
import { computeSyncSig } from '../api/events.js';
import { actions } from '../core/actions.js';
import { $, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { isAllReviewScope } from '../navigation/history.js';
import { resolveScreenId } from '../navigation/screens.js';
import { syncVariantGroupsFromResponse } from '../stage/variants.js';
import { getMaxAttachmentsForTarget } from '../threads/attachments.js';
import { markMessageDistilling } from '../threads/messages.js';
import { requestScrollCommentToTop } from '../threads/order.js';
import { pushUndoAction } from '../threads/undo.js';
import { getCommentUid } from '../utils/status.js';

let savingNewPin = false;

export async function saveNewPin() {
  const text = ($('new-pin-text')?.value || '').trim();
  if (!text || !state.pendingPin || savingNewPin) return;
  savingNewPin = true;
  const pp = state.pendingPin;
  try {
    if (pp.inspectPromise) {
      try {
        await Promise.race([
          pp.inspectPromise,
          new Promise((resolve) => setTimeout(() => resolve(null), 800)),
        ]);
      } catch {
        // never block comment save on cross-origin DOM inspect
      }
    }
    const res = await apiFetch('api/comments', {
      method: 'POST',
      body: JSON.stringify({
        screenId: state.activeScreenId,
        pinX: pp.pinX,
        pinY: pp.pinY,
        pinW: pp.pinW,
        pinH: pp.pinH,
        ...(pp.nativeY !== null && pp.nativeY !== undefined ? { nativeY: pp.nativeY } : {}),
        ...(pp.nativeH !== null && pp.nativeH !== undefined ? { nativeH: pp.nativeH } : {}),
        componentKey: pp.componentKey,
        ...(pp.domAnchor ? { domAnchor: pp.domAnchor } : {}),
        ...(pp.pinDiagnostics ? { pinDiagnostics: pp.pinDiagnostics } : {}),
        ...(pp.viewport ? { viewport: pp.viewport } : {}),
        ...(pp.viewportW ? { viewportW: pp.viewportW } : {}),
        ...(pp.viewportH ? { viewportH: pp.viewportH } : {}),
        ...(pp.viewportPreset ? { viewportPreset: pp.viewportPreset } : {}),
        appRoute: pp.appRoute || '',
        appViewState: pp.appViewState || '',
        stageMode: pp.stageMode || '',
        liveSource: pp.liveSource || '',
        demoMode: pp.demoMode || '',
        presetId: pp.presetId || '',
        text,
        bucket: 'live',
        author: state.session?.author,
        role: state.session?.role,
      }),
    });
    state.comments.push(res.comment);
    if (res.lifecycleStatus && res.screenId) {
      state.lifecycles[res.screenId] = { lifecycleStatus: res.lifecycleStatus, author: state.session?.author, updatedAt: res.comment.updatedAt };
    }
    if (res.verdictRevoked || res.screenId) {
      const canonical = resolveScreenId(res.screenId || res.comment.screenId);
      delete state.verdicts[canonical];
      for (const k of Object.keys(state.verdicts)) {
        if (k.startsWith(`${canonical}@`)) delete state.verdicts[k];
      }
    }
    if (state.distillAvailable && state.session?.role === 'owner' && String(text || '').trim().length >= 35 && !res.comment.cleanText) {
      markMessageDistilling(`${res.comment.id}:root`);
    }
    // Wait briefly for in-flight full-viewport screenshot capture, then upload all attachments
    if (!pp.autoShotRemoved && pp.shotPromise) {
      try {
        await Promise.race([
          pp.shotPromise,
          new Promise((resolve) => setTimeout(() => resolve(null), 2200)),
        ]);
      } catch {
        // never block comment save on screenshot capture
      }
    }
    const maxAtts = getMaxAttachmentsForTarget('new-pin');
    const allAtts = Array.isArray(pp.attachments) ? pp.attachments.filter((a) => a && a.blob).slice(0, maxAtts) : [];
    let failedShotUploads = 0;
    for (let ai = 0; ai < allAtts.length; ai += 1) {
      const a = allAtts[ai];
      const endpoint =
        ai === 0
          ? `./api/comments/${encodeURIComponent(res.comment.id)}/shot${projectQueryString('?')}`
          : `./api/comments/${encodeURIComponent(res.comment.id)}/attachments${projectQueryString('?')}`;
      try {
        const shotResp = await fetch(endpoint, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': a.mime || a.blob.type || 'image/webp' },
          body: a.blob,
        });
        if (shotResp.ok) {
          const shotData = await shotResp.json();
          if (shotData?.comment) {
            const idx = state.comments.findIndex((c) => c.id === res.comment.id);
            if (idx >= 0) state.comments[idx] = shotData.comment;
          }
        } else {
          failedShotUploads += 1;
        }
      } catch {
        failedShotUploads += 1;
      }
    }
    state.lastSyncSig = computeSyncSig(state);
    const createdCmtId = res.comment.id;
    const createdCmtUid = getCommentUid(res.comment);
    pushUndoAction(`create ${createdCmtUid}`, async () => {
      const delRes = await apiFetch(`api/comments/${encodeURIComponent(createdCmtId)}`, { method: 'DELETE' });
      state.comments = state.comments.filter((c) => c.id !== createdCmtId);
      if (state.activeCommentId === createdCmtId) state.activeCommentId = null;
      if (state.expandedAllCommentId === createdCmtId) state.expandedAllCommentId = null;
      if (delRes?.lifecycleStatus && delRes?.screenId) {
        state.lifecycles[delRes.screenId] = { lifecycleStatus: delRes.lifecycleStatus, author: state.session?.author, updatedAt: new Date().toISOString() };
      }
      syncVariantGroupsFromResponse(delRes);
      state.lastSyncSig = computeSyncSig(state);
    });
    state.pendingPin = null;
    state.activeCommentId = res.comment.id;
    if (isAllReviewScope()) {
      state.expandedAllCommentId = res.comment.id;
    } else {
      state.drawerTab = 'threads';
    }
    toast(
      failedShotUploads > 0
        ? `${createdCmtUid} saved, but screenshot upload failed`
        : `${createdCmtUid} saved`
    );
    requestScrollCommentToTop(res.comment.id, { behavior: 'smooth' });
    actions.render(true);
  } finally {
    savingNewPin = false;
  }
}
