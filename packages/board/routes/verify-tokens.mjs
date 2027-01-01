import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';

async function handleVerifyTokens(ctx, { pathname, req, res, queryProject, session }) {
  const {
    tokenLabEnabled, resolveAuthorizedProjectStore, sanitizeTokenDiffVerification,
    triggerAutoDistillSafe, emitBoardEvent,
  } = ctx;

  const verifyTokenDiffMatch = pathname.match(/^\/api\/comments\/([^/]+)\/verify-token-diff$/);
  if (req.method === 'POST' && verifyTokenDiffMatch) {
    if (!tokenLabEnabled) {
      sendJson(res, 403, {
        ok: false,
        code: 'TOKEN_LAB_DISABLED',
        error: 'Token Lab verification requires Design System Lab profile.',
      });
      return;
    }
    const commentId = decodeURIComponent(verifyTokenDiffMatch[1]);
    const body = await readJsonBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const comment = store.findComment(commentId);
    if (!comment) {
      sendJson(res, 404, { ok: false, error: `Comment not found: ${commentId}` });
      return;
    }
    const verification = sanitizeTokenDiffVerification(body.verification || body);
    if (!verification) {
      sendJson(res, 400, { ok: false, error: 'Valid verification payload (matched, total) is required' });
      return;
    }
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    if (!comment.tokenDiff || typeof comment.tokenDiff !== 'object') {
      comment.tokenDiff = {
        ...(verification.route || comment.appRoute ? { route: verification.route || comment.appRoute } : {}),
        changes: [],
        totalAffectedNodes: 0,
        verification,
      };
    } else {
      comment.tokenDiff = {
        ...comment.tokenDiff,
        verification,
      };
    }
    comment.revision =
      (Number.isInteger(Number(comment.revision)) && Number(comment.revision) >= 1
        ? Number(comment.revision)
        : 1 + (Array.isArray(comment.replies) ? comment.replies.length : 0)) + 1;
    comment.updatedAt = now;
    await store.persistOrRevert(beforeSnapshot);
    const tasteRes = await triggerAutoDistillSafe(store);
    emitBoardEvent(store, 'thread.token_diff_verified', comment, {
      author: session.author,
      role: session.role,
      verification,
      createdAt: now,
    });
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      comment,
      verification,
      tasteStats: tasteRes?.stats || null,
      tasteDistilled: Boolean(tasteRes?.distilled),
    });
    return;
  }
  return false;
}

export { handleVerifyTokens };
