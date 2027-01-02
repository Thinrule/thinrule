import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';
import { THREAD_SUMMARY_MIN_MESSAGES } from '../server/constants.mjs';

async function handleSummaries(ctx, { req, pathname, session, res, queryProject }) {
  const {
    isAiDistillEnabled, resolveAuthorizedProjectStore, summarizeThreadWithLlm,
    buildFallbackThreadSummary,
  } = ctx;

  if (req.method === 'POST' && pathname === '/api/comments/summarize-long') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Owner access required' });
      return;
    }
    if (!isAiDistillEnabled()) {
      sendJson(res, 503, { ok: false, error: 'AI thread summary is off. Enable it in Settings (AI Comments) with your API key.' });
      return;
    }
    const body = await readJsonBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const force = Boolean(body.force);
    const includeResolved = Boolean(body.includeResolved);
    const maxItems = Math.max(1, Math.min(100, Number(body.limit) || 50));
    const candidates = [];
    for (const c of store.state.comments || []) {
      if (!c || c.bucket === 'claude-archive') continue;
      if (!includeResolved && c.status === 'resolved') continue;
      const msgCount = 1 + (Array.isArray(c.replies) ? c.replies.length : 0);
      if (msgCount < THREAD_SUMMARY_MIN_MESSAGES) continue;
      const lastId = c.replies?.[c.replies.length - 1]?.id || 'root';
      const freshAi =
        c.threadSummary &&
        c.threadSummary.source === 'ai' &&
        c.threadSummary.messageCount === msgCount &&
        c.threadSummary.lastMessageId === lastId;
      if (force || !freshAi) candidates.push(c);
    }
    const batch = candidates.slice(0, maxItems);
    let summarized = 0;
    let failed = 0;
    const concurrency = 3;
    let cursor = 0;
    const runWorker = async () => {
      while (cursor < batch.length) {
        const item = batch[cursor++];
        const summary = await summarizeThreadWithLlm(store, item);
        if (summary) {
          item.threadSummary = summary;
          item.updatedAt = new Date().toISOString();
          summarized += 1;
        } else {
          failed += 1;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, batch.length) }, () => runWorker()));
    if (summarized > 0) {
      await store.persistState();
    }
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      scanned: candidates.length,
      processed: batch.length,
      summarized,
      failed,
    });
    return;
  }

  const summarizeMatch = pathname.match(/^\/api\/comments\/([^/]+)\/summarize$/);
  if (req.method === 'POST' && summarizeMatch) {
    const commentId = decodeURIComponent(summarizeMatch[1]);
    const body = await readJsonBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const comment = store.findComment(commentId);
    if (!comment) {
      sendJson(res, 404, { ok: false, error: `Comment not found: ${commentId}` });
      return;
    }
    const msgCount = 1 + (Array.isArray(comment.replies) ? comment.replies.length : 0);
    if (msgCount < THREAD_SUMMARY_MIN_MESSAGES) {
      sendJson(res, 200, {
        ok: true,
        skipped: true,
        reason: 'too_short',
        projectId: store.cfg.id,
        comment,
      });
      return;
    }
    const force = Boolean(body.force);
    const lastId = comment.replies?.[comment.replies.length - 1]?.id || 'root';
    if (
      !force &&
      comment.threadSummary &&
      comment.threadSummary.source === 'ai' &&
      comment.threadSummary.messageCount === msgCount &&
      comment.threadSummary.lastMessageId === lastId
    ) {
      sendJson(res, 200, {
        ok: true,
        cached: true,
        projectId: store.cfg.id,
        threadSummary: comment.threadSummary,
        comment,
      });
      return;
    }
    let summary = isAiDistillEnabled() ? await summarizeThreadWithLlm(store, comment) : null;
    let fallback = false;
    if (!summary) {
      summary = buildFallbackThreadSummary(comment);
      fallback = true;
    }
    if (!summary) {
      sendJson(res, 200, { ok: true, skipped: true, projectId: store.cfg.id, comment });
      return;
    }
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    comment.threadSummary = summary;
    comment.updatedAt = now;
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, {
      ok: true,
      fallback,
      projectId: store.cfg.id,
      threadSummary: comment.threadSummary,
      comment,
    });
    return;
  }
  return false;
}

export { handleSummaries };
