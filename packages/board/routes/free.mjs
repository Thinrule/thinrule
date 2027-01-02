import * as FREE_EDITION from '../editions/free.mjs';
import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';

async function handleFree(ctx, { req, pathname, res, session, urlObj }) {
  const {
    isFreeEdition, edition, resolveAuthorizedProjectStore, sanitizeTaskId, getActiveTaskIdForStore,
    countCompletedFreeReviews, dsLabRouter,
  } = ctx;

  if (req.method === 'GET' && pathname === '/api/checks/rules') {
    if (isFreeEdition) {
      sendJson(res, 200, {
        ok: true,
        edition: 'free',
        engineVersion: FREE_EDITION.CHECK_ENGINE_VERSION,
        ruleIds: [...FREE_EDITION.CHECK_RULE_IDS],
        rules: FREE_EDITION.CHECK_RULES,
      });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      edition,
      ruleCount: 33,
      liteRuleIds: [...FREE_EDITION.CHECK_RULE_IDS],
      liteRules: FREE_EDITION.CHECK_RULES,
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/free/task') {
    if (!isFreeEdition) {
      sendJson(res, 404, { ok: false, error: 'Not found' });
      return;
    }
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Only the board owner can switch the active task' });
      return;
    }
    const reqProj = String(urlObj.searchParams.get('project') || '').trim();
    const store = resolveAuthorizedProjectStore(res, reqProj, session, false, 'write');
    if (!store) return;
    const body = await readJsonBody(req);
    const beforeSnapshot = store.snapshotMutableState();
    if (!store.state.settings || typeof store.state.settings !== 'object') {
      store.state.settings = {};
    }
    const isNewReview = body?.reset === true || String(body?.action || '').trim().toLowerCase() === 'new';
    const existingTaskIds = new Set(
      (store.state.comments || [])
        .filter((c) => c && c.bucket !== 'claude-archive')
        .map((c) => sanitizeTaskId(c.taskId || 'default-task'))
    );
    existingTaskIds.add(getActiveTaskIdForStore(store));
    let nextTaskId = '';
    if (!isNewReview && (body?.taskId || body?.task_id)) {
      nextTaskId = sanitizeTaskId(body.taskId || body.task_id);
    } else {
      let n = existingTaskIds.size + 1;
      while (existingTaskIds.has(`review-${n}`)) n += 1;
      nextTaskId = sanitizeTaskId(`review-${n}`);
    }
    store.state.settings.activeTaskId = nextTaskId;
    store.state.updatedAt = new Date().toISOString();
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, {
      ok: true,
      edition,
      activeTaskId: nextTaskId,
      completedReviewsCount: countCompletedFreeReviews(store),
    });
    return;
  }

  if (pathname === '/api/lab' || pathname.startsWith('/api/lab/')) {
    if (!dsLabRouter) {
      sendJson(res, 404, {
        ok: false,
        code: 'DS_LAB_UNAVAILABLE',
        error: 'Design System Lab is not mounted.',
      });
      return;
    }
    const handled = await dsLabRouter.handleRequest(req, res, { pathname, urlObj, session });
    if (handled) return;
  }
  return false;
}

export { handleFree };
