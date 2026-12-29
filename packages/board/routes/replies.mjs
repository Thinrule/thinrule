import { safeSliceUtf16 } from '../http/body.mjs';
import { readCommentBody } from '../http/comment-body.mjs';
import { sendJson } from '../http/responses.mjs';
import { THREAD_SUMMARY_MIN_MESSAGES } from '../server/constants.mjs';
import {
  sanitizeNextAction, sanitizeEngineeringNotes, sanitizeReplyOptions, closeVariantGroupsForThread,
  syncVariantGroupFromThreadOptions,
} from '../server/edition.mjs';
import { parseRetargetFields, sanitizeDomAnchorPayload, applyRetargetFields } from '../services/threads/retarget.mjs';
import { hashRestIdempotencyPayload, getRestIdempotencyEntry, saveRestIdempotencyEntry } from '../storage/idempotency.mjs';
import { normalizeCommentStatus, findThreadOptionsByMessageId, buildOwnerSettledDecision } from '../storage/settled-decisions.mjs';
import crypto from 'node:crypto';

async function handleReplies(ctx, { pathname, req, queryProject, res, session }) {
  const {
    resolveAuthorizedProjectStore, isFreeEdition, sanitizeTaskId, getActiveTaskIdForStore,
    resolveSessionActor, publicBaseUrl, triggerAutoDistillSafe, scheduleDistill,
    shouldAutoTranslateTeamMessage, scheduleTeamProductTranslate, scheduleThreadSummary, emitBoardEvent,
  } = ctx;

  const replyMatch = pathname.match(/^\/api\/comments\/([^/]+)\/replies$/);
  if (req.method === 'POST' && replyMatch) {
    const commentId = decodeURIComponent(replyMatch[1]);
    const body = await readCommentBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const comment = store.findComment(commentId);
    if (!comment || (isFreeEdition && sanitizeTaskId(comment.taskId || 'default-task') !== getActiveTaskIdForStore(store))) {
      sendJson(res, 404, { ok: false, error: `Comment not found: ${commentId}` });
      return;
    }
    const replyIdemKey = String(body.idempotency_key ?? body.idempotencyKey ?? req.headers['idempotency-key'] ?? '').trim();
    if (replyIdemKey.length > 128) {
      sendJson(res, 400, { ok: false, error: 'idempotency_key must be at most 128 characters' });
      return;
    }
    const replyIdemHash = replyIdemKey
      ? hashRestIdempotencyPayload({
          ...body,
          idempotency_key: undefined,
          idempotencyKey: undefined,
        })
      : '';
    if (replyIdemKey) {
      const prior = getRestIdempotencyEntry(store, `rest_reply_${comment.id}`, replyIdemKey);
      if (prior) {
        if (prior.hash !== replyIdemHash) {
          sendJson(res, 409, {
            ok: false,
            code: 'IDEMPOTENCY_CONFLICT',
            error: `idempotency_key "${replyIdemKey}" was already used with different payload`,
          });
          return;
        }
        sendJson(res, 200, { ...(prior.result || {}), idempotent_replay: true });
        return;
      }
    }
    const text = String(body.text || '').trim();
    if (!text) {
      sendJson(res, 400, { ok: false, error: 'Reply text is required' });
      return;
    }
    const retarget = parseRetargetFields(store, body, comment);
    if (!retarget.ok) {
      sendJson(res, 400, { ok: false, error: retarget.error });
      return;
    }
    const rawReplyAnchor = body.domAnchor ?? body.dom_anchor;
    const replyDomAnchor = sanitizeDomAnchorPayload(rawReplyAnchor);
    const rawReplyNativeY = body.nativeY ?? body.native_y;
    const rawReplyNativeH = body.nativeH ?? body.native_h;
    const nextReplyNativeY =
      typeof rawReplyNativeY === 'number' && Number.isFinite(rawReplyNativeY)
        ? Math.max(0, Math.min(20000, Math.round(rawReplyNativeY)))
        : null;
    const nextReplyNativeH =
      typeof rawReplyNativeH === 'number' && Number.isFinite(rawReplyNativeH)
        ? Math.max(0, Math.min(20000, Math.round(rawReplyNativeH)))
        : null;
    const { author, role } = resolveSessionActor(session, body);
    const now = new Date().toISOString();
    const explicitStatus = typeof body.status === 'string' ? body.status.trim() : '';
    if (normalizeCommentStatus(explicitStatus, '') === 'resolved' && session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Only the board owner can resolve threads.' });
      return;
    }
    let nextStatus = normalizeCommentStatus(comment.status);
    if (explicitStatus && normalizeCommentStatus(explicitStatus, '')) {
      nextStatus = normalizeCommentStatus(explicitStatus);
    } else if (comment.status === 'resolved') {
      nextStatus = 'in_progress';
    } else if (
      role === 'team' &&
      (!comment.status || comment.status === 'open' || comment.status === 'reopened' || comment.status === 'in_progress')
    ) {
      nextStatus = 'ready_for_review';
    } else if (role === 'owner' && comment.status === 'ready_for_review') {
      nextStatus = 'in_progress';
    }
    const ownerActionAllowed = nextStatus !== 'in_progress' && nextStatus !== 'resolved';
    const nextAction = ownerActionAllowed
      ? sanitizeNextAction(body.nextAction || body.next_action_for_owner || '')
      : '';
    const engineeringNotes = sanitizeEngineeringNotes(
      body.engineeringNotes || body.engineering_notes || body.techText || ''
    );
    const replyOptions = !isFreeEdition && ownerActionAllowed ? sanitizeReplyOptions(body.options) : [];
    const chosenOptionKey = typeof body.chosenOptionKey === 'string' ? body.chosenOptionKey.trim().slice(0, 16) : '';
    const chosenOptionLabel = typeof body.chosenOptionLabel === 'string' ? body.chosenOptionLabel.trim().slice(0, 120) : '';
    const chosenOptionMessageId =
      typeof body.chosenOptionMessageId === 'string'
        ? body.chosenOptionMessageId.trim().slice(0, 80)
        : typeof body.chosen_option_message_id === 'string'
          ? body.chosen_option_message_id.trim().slice(0, 80)
          : '';
    const isDirectOwnerAction = session?.role === 'owner' && role === 'owner';
    if (isDirectOwnerAction && (chosenOptionKey || chosenOptionLabel) && chosenOptionMessageId) {
      const optLookup = findThreadOptionsByMessageId(comment, chosenOptionMessageId);
      if (optLookup.isStale) {
        sendJson(res, 409, {
          ok: false,
          error:
            'STALE_OPTIONS_MESSAGE: Select an option from the latest proposal.',
        });
        return;
      }
    }
    const reply = {
      id: `rpl_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      text: safeSliceUtf16(text, 4000),
      author,
      role,
      createdAt: now,
    };
    if (nextAction) reply.nextAction = nextAction;
    if (engineeringNotes) reply.engineeringNotes = engineeringNotes;
    if (replyOptions.length > 0) reply.options = replyOptions;
    if (replyDomAnchor) reply.domAnchor = replyDomAnchor;
    if (retarget.screenChanged) reply.movedFromScreenId = retarget.prevScreenId;
    const beforeSnapshot = store.snapshotMutableState();
    if (!Array.isArray(comment.replies)) comment.replies = [];
    comment.replies.push(reply);
    if (retarget.hasAny) {
      applyRetargetFields(comment, retarget, {
        hasDomAnchor: Boolean(replyDomAnchor),
        hasNativeY: nextReplyNativeY !== null,
        hasNativeH: nextReplyNativeH !== null,
      });
    }
    if (nextReplyNativeY !== null) comment.nativeY = nextReplyNativeY;
    if (nextReplyNativeH !== null) comment.nativeH = nextReplyNativeH;
    if (replyDomAnchor) comment.domAnchor = replyDomAnchor;
    if (typeof body.title === 'string') {
      const cleanTitle = safeSliceUtf16(body.title.replaceAll('\u2014', '-').replace(/\s+/g, ' ').trim(), 120);
      if (cleanTitle) comment.title = cleanTitle;
      else delete comment.title;
    }
    comment.status = nextStatus;
    comment.revision = (Number.isInteger(Number(comment.revision)) && Number(comment.revision) >= 1 ? Number(comment.revision) : comment.replies.length) + 1;
    reply.revision = comment.revision;
    if (comment.status === 'resolved') {
      comment.resolvedBy = author;
      comment.resolvedAt = now;
      delete comment.nextAction;
    } else if (comment.status === 'in_progress') {
      comment.resolvedBy = null;
      comment.resolvedAt = null;
      delete comment.nextAction;
    } else {
      comment.resolvedBy = null;
      comment.resolvedAt = null;
      if (nextAction) comment.nextAction = nextAction;
    }
    comment.updatedAt = now;
    if (isDirectOwnerAction && (chosenOptionKey || chosenOptionLabel)) {
      const settled = buildOwnerSettledDecision(comment, {
        chosenOptionKey,
        chosenOptionLabel,
        chosenOptionMessageId,
        replyId: reply.id,
        reason: text,
        now,
      });
      comment.settledDecision = settled;
      if (settled.chosenOption) reply.chosenOption = settled.chosenOption;
      if (settled.optionsMessageId) reply.chosenOptionMessageId = settled.optionsMessageId;
      if (settled.optionsVersion) reply.chosenOptionVersion = settled.optionsVersion;
    } else if (isDirectOwnerAction && comment.status === 'resolved') {
      comment.settledDecision = buildOwnerSettledDecision(comment, {
        reason: text,
        now,
      });
    }
    let variantGroupSync = null;
    if (comment.status === 'resolved' || body.closeActiveVariants === true || chosenOptionKey) {
      variantGroupSync = closeVariantGroupsForThread(store, comment, {
        status: 'resolved',
        chosenKey: chosenOptionKey,
        author,
        now,
        reason: chosenOptionKey ? 'option_chosen' : comment.status === 'resolved' ? 'thread_resolved' : 'closed_by_reply',
      });
    } else if (replyOptions.length >= 2) {
      variantGroupSync = syncVariantGroupFromThreadOptions(store, comment, replyOptions, {
        title: typeof body.variantGroupTitle === 'string' ? body.variantGroupTitle : comment.title || '',
        author,
        now,
        publicBaseUrl,
      });
    }
    if (retarget.screenChanged) {
      store.syncScreenLifecycleFromComments(retarget.prevScreenId, author, role, now);
    }
    const synced = store.syncScreenLifecycleFromComments(comment.screenId, author, role, now);
    const replyResponsePayload = {
      ok: true,
      projectId: store.cfg.id,
      reply,
      comment,
      screenId: synced?.canonicalId || comment.screenId,
      presetId: comment.presetId || null,
      ...(retarget.screenChanged ? { movedFromScreenId: retarget.prevScreenId } : {}),
      lifecycleStatus: synced?.lifecycleStatus || null,
      variantGroupSync,
      variantGroupOverrides: store.state.variantGroupOverrides || {},
      dynamicVariantGroups: Array.isArray(store.state.dynamicVariantGroups) ? store.state.dynamicVariantGroups : [],
    };
    if (replyIdemKey) {
      saveRestIdempotencyEntry(store, `rest_reply_${comment.id}`, replyIdemKey, replyIdemHash, replyResponsePayload);
    }
    await store.persistOrRevert(beforeSnapshot);
    if (!isFreeEdition) {
      if (comment.status === 'resolved' || chosenOptionKey) {
        await triggerAutoDistillSafe(store);
      }
      if (role === 'owner' && body.autoDistill !== false) {
        scheduleDistill(store, comment.id, reply.id);
      } else if (role === 'team' && !engineeringNotes && body.autoDistill !== false && shouldAutoTranslateTeamMessage(text)) {
        scheduleTeamProductTranslate(store, comment.id, reply.id);
      }
      if (body.autoDistill !== false && 1 + comment.replies.length >= THREAD_SUMMARY_MIN_MESSAGES) {
        scheduleThreadSummary(store, comment.id);
      }
    }
    emitBoardEvent(store, 'thread.replied', comment, { author, role, text: reply.text, createdAt: now });
    sendJson(res, 201, replyResponsePayload);
    return;
  }
  return false;
}

export { handleReplies };
