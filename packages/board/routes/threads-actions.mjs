import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';

async function handleThreadsActions(ctx, { pathname, req, queryProject, res, session }) {
  const {
    resolveAuthorizedProjectStore, sanitizeAgentRelated, resolveSessionActor, mergeThreadsInStore,
  } = ctx;

  const relatedMatch = pathname.match(/^\/api\/comments\/([^/]+)\/related$/);
  if (req.method === 'POST' && relatedMatch) {
    const commentId = decodeURIComponent(relatedMatch[1]);
    const body = await readJsonBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const comment = store.findComment(commentId);
    if (!comment) {
      sendJson(res, 404, { ok: false, error: `Comment not found: ${commentId}` });
      return;
    }
    if (!Array.isArray(body.related)) {
      sendJson(res, 400, { ok: false, error: 'related array is required (agent-curated links only)' });
      return;
    }
    const related = sanitizeAgentRelated(store, commentId, body.related);
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    comment.related = related;
    comment.relatedAt = now;
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      comment,
      related,
    });
    return;
  }

  const mergeMatch = pathname.match(/^\/api\/comments\/([^/]+)\/merge$/);
  if (req.method === 'POST' && mergeMatch) {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Only the board owner can merge threads.' });
      return;
    }
    const sourceId = decodeURIComponent(mergeMatch[1]);
    const body = await readJsonBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const sourceComment = store.findComment(sourceId);
    if (!sourceComment) {
      sendJson(res, 404, { ok: false, error: `Source comment not found: ${sourceId}` });
      return;
    }
    const targetId = String(body.targetCommentId || body.targetId || '').trim();
    const targetComment = store.findComment(targetId);
    if (!targetComment) {
      sendJson(res, 404, { ok: false, error: `Target comment not found: ${targetId}` });
      return;
    }
    const { author, role } = resolveSessionActor(session, body, 'Owner', true);
    try {
      const merged = await mergeThreadsInStore(store, sourceComment, targetComment, {
        author,
        role,
        reason: typeof body.reason === 'string' ? body.reason : '',
      });
      sendJson(res, 200, {
        ok: true,
        projectId: store.cfg.id,
        sourceUid: merged.sourceUid,
        targetUid: merged.targetUid,
        reparentedCount: merged.reparentedCount,
        sourceComment: merged.sourceComment,
        targetComment: merged.targetComment,
      });
    } catch (err) {
      sendJson(res, err?.statusCode || 400, { ok: false, error: err?.message || 'Merge failed' });
    }
    return;
  }

  const dismissDupMatch = pathname.match(/^\/api\/comments\/([^/]+)\/dismiss-duplicate$/);
  if (req.method === 'POST' && dismissDupMatch) {
    const commentId = decodeURIComponent(dismissDupMatch[1]);
    const body = await readJsonBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const comment = store.findComment(commentId);
    if (!comment) {
      sendJson(res, 404, { ok: false, error: `Comment not found: ${commentId}` });
      return;
    }
    const otherId = String(body.otherCommentId || body.duplicateId || '').trim();
    if (!otherId || otherId === comment.id) {
      sendJson(res, 400, { ok: false, error: 'otherCommentId is required' });
      return;
    }
    const other = store.findComment(otherId);
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    if (!Array.isArray(comment.dismissedDuplicates)) comment.dismissedDuplicates = [];
    if (!comment.dismissedDuplicates.includes(otherId)) comment.dismissedDuplicates.push(otherId);
    if (Array.isArray(comment.duplicateSignals)) {
      comment.duplicateSignals = comment.duplicateSignals.filter((x) => x && x.commentId !== otherId);
    }
    comment.updatedAt = now;
    if (other) {
      if (!Array.isArray(other.dismissedDuplicates)) other.dismissedDuplicates = [];
      if (!other.dismissedDuplicates.includes(comment.id)) other.dismissedDuplicates.push(comment.id);
      if (Array.isArray(other.duplicateSignals)) {
        other.duplicateSignals = other.duplicateSignals.filter((x) => x && x.commentId !== comment.id);
      }
      other.updatedAt = now;
    }
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, { ok: true, projectId: store.cfg.id, comment, otherComment: other || null });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/related/clear') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Owner access required' });
      return;
    }
    const body = await readJsonBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    let cleared = 0;
    for (const c of store.state.comments || []) {
      if (c && Array.isArray(c.related) && c.related.length > 0) {
        c.related = [];
        delete c.relatedAt;
        cleared += 1;
      }
    }
    if (cleared > 0) await store.persistState();
    sendJson(res, 200, { ok: true, projectId: store.cfg.id, cleared });
    return;
  }
  return false;
}

export { handleThreadsActions };
