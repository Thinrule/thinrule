import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';

async function handleDistill(ctx, { pathname, req, res, queryProject, session }) {
  const {
    isAiDistillEnabled, resolveAuthorizedProjectStore, distillTeamMessageToProduct,
    buildThreadDistillContext, distillOwnerMessage,
  } = ctx;

  const distillMatch = pathname.match(/^\/api\/comments\/([^/]+)\/distill$/);
  if (req.method === 'POST' && distillMatch) {
    if (!isAiDistillEnabled()) {
      sendJson(res, 503, { ok: false, error: 'AI comment cleanup is off. Enable it in Settings (AI Comments) with your API key.' });
      return;
    }
    const commentId = decodeURIComponent(distillMatch[1]);
    const body = await readJsonBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const comment = store.findComment(commentId);
    if (!comment) {
      sendJson(res, 404, { ok: false, error: `Comment not found: ${commentId}` });
      return;
    }
    const replyId = typeof body.replyId === 'string' && body.replyId.trim() ? body.replyId.trim() : null;
    const target = replyId
      ? (Array.isArray(comment.replies) ? comment.replies.find((r) => r.id === replyId) : null)
      : comment;
    if (!target) {
      sendJson(res, 404, { ok: false, error: `Reply not found: ${replyId}` });
      return;
    }
    const scObj = (store.state.screens || []).find((s) => s.id === store.resolveCanonicalScreenId(comment.screenId));
    if (target.role === 'team') {
      const teamRes = await distillTeamMessageToProduct(target.text, {
        screenTitle: scObj?.title || '',
        threadContext: buildThreadDistillContext(comment, replyId),
      });
      if (!teamRes || !teamRes.productText) {
        sendJson(res, 200, { ok: true, skipped: true, comment });
        return;
      }
      const now = new Date().toISOString();
      const beforeSnapshot = store.snapshotMutableState();
      target.productText = teamRes.productText;
      target.productTranslatedAt = now;
      comment.updatedAt = now;
      await store.persistOrRevert(beforeSnapshot);
      sendJson(res, 200, {
        ok: true,
        projectId: store.cfg.id,
        comment,
        productText: target.productText,
      });
      return;
    }
    const result = await distillOwnerMessage(target.text, {
      needTitle: !replyId && (!comment.title || Boolean(body.forceTitle)),
      screenTitle: scObj?.title || '',
      threadContext: buildThreadDistillContext(comment, replyId),
    });
    if (!result || !result.cleanText) {
      sendJson(res, 200, { ok: true, skipped: true, comment });
      return;
    }
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    target.cleanText = result.cleanText;
    target.distilledAt = now;
    if (!replyId && result.title && (!comment.title || body.forceTitle)) {
      comment.title = result.title;
    }
    comment.updatedAt = now;
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      comment,
      cleanText: target.cleanText,
      title: comment.title || null,
    });
    return;
  }
  return false;
}

export { handleDistill };
