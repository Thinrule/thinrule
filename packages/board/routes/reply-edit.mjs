import { readCommentBody } from '../http/comment-body.mjs';
import { sendJson } from '../http/responses.mjs';
import { THREAD_SUMMARY_MIN_MESSAGES } from '../server/constants.mjs';
import { sanitizeEngineeringNotes } from '../server/edition.mjs';

async function handleReplyEdit(ctx, { pathname, req, queryProject, res, session }) {
  const {
    resolveAuthorizedProjectStore, isFreeEdition, sanitizeTaskId, getActiveTaskIdForStore,
    scheduleThreadSummary,
  } = ctx;

  const patchReplyMatch = pathname.match(/^\/api\/comments\/([^/]+)\/replies\/([^/]+)$/);
  if (req.method === 'PATCH' && patchReplyMatch) {
    const commentId = decodeURIComponent(patchReplyMatch[1]);
    const replyId = decodeURIComponent(patchReplyMatch[2]);
    const body = await readCommentBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const comment = store.findComment(commentId);
    if (!comment || (isFreeEdition && sanitizeTaskId(comment.taskId || 'default-task') !== getActiveTaskIdForStore(store))) {
      sendJson(res, 404, { ok: false, error: `Comment not found: ${commentId}` });
      return;
    }
    const reply = Array.isArray(comment.replies) ? comment.replies.find((r) => r.id === replyId) : null;
    if (!reply) {
      sendJson(res, 404, { ok: false, error: `Reply not found: ${replyId}` });
      return;
    }
    const canEdit =
      session.role === 'owner' ||
      String(reply.author || '').trim().toLowerCase() === String(session.author || '').trim().toLowerCase();
    if (!canEdit) {
      sendJson(res, 403, { ok: false, error: 'You can only edit your own messages' });
      return;
    }
    const cleanText = String(body.text || '').replaceAll('\u2014', '-').trim().slice(0, 4000);
    if (!cleanText) {
      sendJson(res, 400, { ok: false, error: 'Reply text is required' });
      return;
    }
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    reply.text = cleanText;
    delete reply.cleanText;
    delete reply.distilledAt;
    delete reply.productText;
    delete reply.productTranslatedAt;
    if (typeof body.engineeringNotes === 'string' || typeof body.engineering_notes === 'string') {
      const nextEng = sanitizeEngineeringNotes(body.engineeringNotes ?? body.engineering_notes ?? '');
      if (nextEng) reply.engineeringNotes = nextEng;
      else delete reply.engineeringNotes;
    }
    reply.editedAt = now;
    comment.updatedAt = now;
    await store.persistOrRevert(beforeSnapshot);
    if (1 + (Array.isArray(comment.replies) ? comment.replies.length : 0) >= THREAD_SUMMARY_MIN_MESSAGES) {
      scheduleThreadSummary(store, comment.id, { force: true });
    }
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      reply,
      comment,
    });
    return;
  }
  return false;
}

export { handleReplyEdit };
