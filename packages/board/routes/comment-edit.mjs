import { readCommentBody } from '../http/comment-body.mjs';
import { sendJson } from '../http/responses.mjs';
import { resolveSafeStaticFile } from '../http/static.mjs';
import { THREAD_SUMMARY_MIN_MESSAGES } from '../server/constants.mjs';
import { closeVariantGroupsForThread } from '../server/edition.mjs';
import { parseRetargetFields, applyRetargetFields, sanitizeDomAnchorPayload } from '../services/threads/retarget.mjs';
import { normalizeCommentStatus, buildOwnerSettledDecision } from '../storage/settled-decisions.mjs';
import fs from 'node:fs';

async function handleCommentEdit(ctx, { pathname, req, queryProject, res, session }) {
  const {
    resolveAuthorizedProjectStore, isFreeEdition, sanitizeTaskId, getActiveTaskIdForStore,
    resolveSessionActor, sanitizeAgentRelated, triggerAutoDistillSafe, scheduleThreadSummary,
    isProtectedComment, getProjectCommentShotsDir,
  } = ctx;

  const patchMatch = pathname.match(/^\/api\/comments\/([^/]+)$/);
  if (req.method === 'PATCH' && patchMatch) {
    const commentId = decodeURIComponent(patchMatch[1]);
    const body = await readCommentBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const comment = store.findComment(commentId);
    if (!comment || (isFreeEdition && sanitizeTaskId(comment.taskId || 'default-task') !== getActiveTaskIdForStore(store))) {
      sendJson(res, 404, { ok: false, error: `Comment not found: ${commentId}` });
      return;
    }
    const hasStatus = typeof body.status === 'string' && body.status.trim() !== '';
    const hasTitle = typeof body.title === 'string';
    const hasText = typeof body.text === 'string';
    const hasRelated = Array.isArray(body.related);
    const hasGeometry = ['pinX', 'pinY', 'pinW', 'pinH', 'nativeY', 'nativeH', 'domAnchor', 'dom_anchor'].some((k) =>
      Object.prototype.hasOwnProperty.call(body, k)
    );
    const retarget = parseRetargetFields(store, body, comment);
    if (!retarget.ok) {
      sendJson(res, 400, { ok: false, error: retarget.error });
      return;
    }
    if (!hasStatus && !hasTitle && !hasText && !hasRelated && !hasGeometry && !retarget.hasAny) {
      sendJson(res, 400, {
        ok: false,
        error: 'At least one of status, title, text, related, screenId, presetId, or pin geometry is required',
      });
      return;
    }
    let cleanEditedText = null;
    if (hasText) {
      const canEdit =
        session.role === 'owner' ||
        String(comment.author || '').trim().toLowerCase() === String(session.author || '').trim().toLowerCase();
      if (!canEdit) {
        sendJson(res, 403, { ok: false, error: 'You can only edit your own messages' });
        return;
      }
      cleanEditedText = body.text.replaceAll('\u2014', '-').trim().slice(0, 4000);
      if (!cleanEditedText) {
        sendJson(res, 400, { ok: false, error: 'Comment text is required' });
        return;
      }
    }
    let nextStatus = null;
    if (hasStatus) {
      const rawNextStatus = String(body.status || '').trim();
      if (!normalizeCommentStatus(rawNextStatus, '')) {
        sendJson(res, 400, { ok: false, error: `Invalid comment status: ${rawNextStatus}` });
        return;
      }
      nextStatus = normalizeCommentStatus(rawNextStatus);
      if (nextStatus === 'resolved' && session.role !== 'owner') {
        sendJson(res, 403, { ok: false, error: 'Only the board owner can resolve threads.' });
        return;
      }
    }
    const now = new Date().toISOString();
    const { author: actor, role: actorRole } = resolveSessionActor(session, body, 'Owner', true);
    const beforeSnapshot = store.snapshotMutableState();
    if (nextStatus !== null) {
      comment.status = nextStatus;
      if (nextStatus === 'resolved') {
        comment.resolvedBy = actor;
        comment.resolvedAt = now;
        const vMode = String(body.verificationMode || '').trim();
        if (vMode === 'live_verified' || vMode === 'manual_unverified') {
          comment.verificationMode = vMode;
        }
        if (session.role === 'owner' && actorRole === 'owner') {
          comment.settledDecision = buildOwnerSettledDecision(comment, { now });
        }
      } else {
        comment.resolvedBy = null;
        comment.resolvedAt = null;
        delete comment.verificationMode;
        if (!comment.settledDecision?.chosenOption) delete comment.settledDecision;
      }
    }
    if (hasTitle) {
      const cleanTitle = body.title.replaceAll('\u2014', '-').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (cleanTitle) comment.title = cleanTitle;
      else delete comment.title;
    }
    if (cleanEditedText !== null) {
      comment.text = cleanEditedText;
      delete comment.cleanText;
      delete comment.distilledAt;
      comment.editedAt = now;
    }
    if (hasRelated) {
      comment.related = sanitizeAgentRelated(store, comment.id, body.related);
      comment.relatedAt = now;
    }
    const hasPatchDomAnchor =
      Object.prototype.hasOwnProperty.call(body, 'domAnchor') || Object.prototype.hasOwnProperty.call(body, 'dom_anchor');
    const hasPatchNativeY = Object.prototype.hasOwnProperty.call(body, 'nativeY');
    const hasPatchNativeH = Object.prototype.hasOwnProperty.call(body, 'nativeH');
    if (retarget.hasAny) {
      applyRetargetFields(comment, retarget, {
        hasDomAnchor: hasPatchDomAnchor,
        hasNativeY: hasPatchNativeY,
        hasNativeH: hasPatchNativeH,
      });
    }
    if (hasGeometry) {
      const clampPct = (v) => Math.max(0, Math.min(100, Math.round(Number(v) * 10) / 10));
      if (body.pinX !== undefined && Number.isFinite(Number(body.pinX))) comment.pinX = clampPct(body.pinX);
      if (body.pinY !== undefined && Number.isFinite(Number(body.pinY))) comment.pinY = clampPct(body.pinY);
      if (body.pinW !== undefined && Number.isFinite(Number(body.pinW))) comment.pinW = clampPct(body.pinW);
      if (body.pinH !== undefined && Number.isFinite(Number(body.pinH))) comment.pinH = clampPct(body.pinH);
      if (hasPatchNativeY) {
        if (body.nativeY === null) delete comment.nativeY;
        else if (Number.isFinite(Number(body.nativeY))) comment.nativeY = Math.max(0, Math.round(Number(body.nativeY)));
      }
      if (hasPatchNativeH) {
        if (body.nativeH === null) delete comment.nativeH;
        else if (Number.isFinite(Number(body.nativeH))) comment.nativeH = Math.max(0, Math.round(Number(body.nativeH)));
      }
      if (hasPatchDomAnchor) {
        const rawAnchor = Object.prototype.hasOwnProperty.call(body, 'domAnchor') ? body.domAnchor : body.dom_anchor;
        if (rawAnchor === null) {
          delete comment.domAnchor;
        } else {
          const cleanAnchor = sanitizeDomAnchorPayload(rawAnchor);
          if (cleanAnchor) comment.domAnchor = cleanAnchor;
        }
      }
    }
    comment.revision = (Number.isInteger(Number(comment.revision)) && Number(comment.revision) >= 1 ? Number(comment.revision) : 1 + (Array.isArray(comment.replies) ? comment.replies.length : 0)) + 1;
    comment.updatedAt = now;
    let variantGroupSync = null;
    if (nextStatus === 'resolved') {
      delete comment.nextAction;
      variantGroupSync = closeVariantGroupsForThread(store, comment, {
        status: 'resolved',
        author: actor,
        now,
        reason: 'thread_resolved',
      });
    } else if (nextStatus === 'in_progress') {
      delete comment.nextAction;
    }
    if (retarget.screenChanged) {
      store.syncScreenLifecycleFromComments(retarget.prevScreenId, actor, actorRole, now);
    }
    const synced =
      nextStatus !== null || retarget.screenChanged
        ? store.syncScreenLifecycleFromComments(comment.screenId, actor, actorRole, now)
        : null;
    await store.persistOrRevert(beforeSnapshot);
    if (nextStatus === 'resolved') {
      await triggerAutoDistillSafe(store);
    }
    if (
      cleanEditedText !== null &&
      1 + (Array.isArray(comment.replies) ? comment.replies.length : 0) >= THREAD_SUMMARY_MIN_MESSAGES
    ) {
      scheduleThreadSummary(store, comment.id, { force: true });
    }
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      comment,
      screenId: synced?.canonicalId || comment.screenId,
      presetId: comment.presetId || null,
      ...(retarget.screenChanged ? { movedFromScreenId: retarget.prevScreenId } : {}),
      lifecycleStatus: synced?.lifecycleStatus || null,
      variantGroupSync,
      variantGroupOverrides: store.state.variantGroupOverrides || {},
      dynamicVariantGroups: Array.isArray(store.state.dynamicVariantGroups) ? store.state.dynamicVariantGroups : [],
    });
    return;
  }

  if (req.method === 'DELETE' && patchMatch) {
    const commentId = decodeURIComponent(patchMatch[1]);
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const idx = store.state.comments.findIndex((c) => c.id === commentId);
    if (idx < 0 || (isFreeEdition && sanitizeTaskId(store.state.comments[idx]?.taskId || 'default-task') !== getActiveTaskIdForStore(store))) {
      sendJson(res, 404, { ok: false, error: `Comment not found: ${commentId}` });
      return;
    }
    const comment = store.state.comments[idx];
    if (isProtectedComment(store.cfg.id, comment)) {
      sendJson(res, 403, { ok: false, code: 'PROTECTED_COMMENT', error: 'This comment is protected and cannot be deleted' });
      return;
    }
    const canDelete =
      session.role === 'owner' ||
      String(comment.author || '').trim().toLowerCase() === String(session.author || '').trim().toLowerCase();
    if (!canDelete) {
      sendJson(res, 403, { ok: false, error: 'You can only delete your own comments' });
      return;
    }
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    store.state.comments.splice(idx, 1);
    closeVariantGroupsForThread(store, comment, {
      status: 'archived',
      author: session.author,
      now,
      reason: 'thread_deleted',
    });
    const synced = store.syncScreenLifecycleFromComments(comment.screenId, session.author, session.role, now);
    await store.persistOrRevert(beforeSnapshot);
    const shotsRoot = getProjectCommentShotsDir(store);
    const filesToDelete = [];
    if (comment.shotFile) filesToDelete.push(comment.shotFile);
    for (const a of comment.attachments || []) {
      if (a?.file) filesToDelete.push(a.file);
    }
    for (const r of comment.replies || []) {
      if (r?.shotFile) filesToDelete.push(r.shotFile);
      for (const a of r?.attachments || []) {
        if (a?.file) filesToDelete.push(a.file);
      }
    }
    for (const fname of filesToDelete) {
      const shotPath = resolveSafeStaticFile(shotsRoot, fname);
      if (shotPath && fs.existsSync(shotPath)) {
        try {
          fs.unlinkSync(shotPath);
        } catch {
          // ignore
        }
      }
    }
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      deletedId: commentId,
      screenId: synced?.canonicalId || comment.screenId,
      lifecycleStatus: synced?.lifecycleStatus || null,
    });
    return;
  }
  return false;
}

export { handleCommentEdit };
