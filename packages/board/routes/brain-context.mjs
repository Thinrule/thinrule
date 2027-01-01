import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';
import { normalizeBrainContext } from '../server/edition.mjs';

async function handleBrainContext(ctx, { req, pathname, res, queryProject, session, urlObj }) {
  const { resolveAuthorizedProjectStore } = ctx;

  if (req.method === 'GET' && pathname === '/api/brain-context') {
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const screenFilter = String(urlObj.searchParams.get('screenId') || '').trim();
    const ctx = normalizeBrainContext(store.state.brainContext);
    const canon = screenFilter ? store.resolveCanonicalScreenId(screenFilter) || screenFilter : '';
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      brainContext: ctx,
      ...(canon ? { screenId: canon, screenAnalysis: ctx.screens?.[canon] || null } : {}),
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/brain-context') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Updating product context is available to the board owner only' });
      return;
    }
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const body = await readJsonBody(req);
    const beforeSnapshot = store.snapshotMutableState();
    const current = normalizeBrainContext(store.state.brainContext);
    const nextPassport =
      body?.productPassport && typeof body.productPassport === 'object'
        ? { ...current.productPassport, ...body.productPassport }
        : current.productPassport;
    const nextScreens = { ...(current.screens || {}) };
    if (body?.screenId && body?.screenAnalysis && typeof body.screenAnalysis === 'object') {
      const canon = store.resolveCanonicalScreenId(String(body.screenId)) || String(body.screenId);
      nextScreens[canon] = { ...(nextScreens[canon] || {}), ...body.screenAnalysis };
    }
    const normalized = normalizeBrainContext({ productPassport: nextPassport, screens: nextScreens });
    store.state.brainContext = normalized;
    store.state.updatedAt = new Date().toISOString();
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, { ok: true, projectId: store.cfg.id, brainContext: normalized });
    return;
  }
  return false;
}

export { handleBrainContext };
