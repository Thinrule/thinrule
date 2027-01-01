import { readJsonBody, safeSliceUtf16 } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';
import { sanitizeCatalogDevUrl } from '../projects/catalog.mjs';

async function handleDevParity(ctx, { req, pathname, session, res, queryProject }) {
  const {
    resolveAuthorizedProjectStore, VALID_DEV_SCOPES, resolveSessionActor, normalizeDevParity,
    RESERVED_OBJ_KEYS, VALID_BLOCK_VERDICTS, publicDemoMode, stripUnsafeAngles,
  } = ctx;

  if (req.method === 'POST' && pathname === '/api/dev-parity/scope') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Only the board owner can update Dev parity scope.' });
      return;
    }
    const body = await readJsonBody(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      sendJson(res, 400, { ok: false, error: 'JSON object body required' });
      return;
    }
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session, false, 'write');
    if (!store) return;
    const screenId = store.resolveCanonicalScreenId(String(body.screenId || '').trim());
    const scope = String(body.scope || '').trim();
    if (!screenId) {
      sendJson(res, 400, { ok: false, error: 'Unknown screenId' });
      return;
    }
    if (!VALID_DEV_SCOPES.has(scope)) {
      sendJson(res, 400, { ok: false, error: `Invalid dev scope: ${scope}` });
      return;
    }
    const { author } = resolveSessionActor(session, body);
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    const cur = normalizeDevParity(store.state.devParity, store.state.screens, store.cfg.devTarget);
    cur.scopes[screenId] = { scope, source: 'saved', updatedAt: now, author };
    store.state.devParity = cur;
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, { ok: true, projectId: store.cfg.id, screenId, scope, devParity: cur, updatedAt: now });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/dev-parity/verdict') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Only the board owner can set Dev parity verdicts.' });
      return;
    }
    const body = await readJsonBody(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      sendJson(res, 400, { ok: false, error: 'JSON object body required' });
      return;
    }
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session, false, 'write');
    if (!store) return;
    const screenId = store.resolveCanonicalScreenId(String(body.screenId || '').trim());
    const rawBlockKey = String(body.blockKey || '').trim();
    const blockKey = /^[a-zA-Z0-9_.:-]{1,96}$/.test(rawBlockKey) && !RESERVED_OBJ_KEYS.has(rawBlockKey) ? rawBlockKey : '';
    if (!screenId || !blockKey) {
      sendJson(res, 400, { ok: false, error: 'Valid screenId and blockKey are required' });
      return;
    }
    const rawVerdict = body.verdict === null || body.verdict === '' || body.verdict === 'clear' ? null : String(body.verdict).trim();
    if (rawVerdict && !VALID_BLOCK_VERDICTS.has(rawVerdict)) {
      sendJson(res, 400, { ok: false, error: `Invalid block verdict: ${rawVerdict}` });
      return;
    }
    const { author } = resolveSessionActor(session, body);
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    const cur = normalizeDevParity(store.state.devParity, store.state.screens, store.cfg.devTarget);
    if (!cur.blockVerdicts[screenId]) cur.blockVerdicts[screenId] = {};
    if (!rawVerdict) {
      delete cur.blockVerdicts[screenId][blockKey];
      if (Object.keys(cur.blockVerdicts[screenId]).length === 0) delete cur.blockVerdicts[screenId];
    } else {
      cur.blockVerdicts[screenId][blockKey] = {
        verdict: rawVerdict,
        reason: safeSliceUtf16(String(body.reason || '').trim(), 600),
        blockLabel: safeSliceUtf16(String(body.blockLabel || blockKey).trim(), 120),
        etalonSummary: safeSliceUtf16(String(body.etalonSummary || '').trim(), 400),
        devSummary: safeSliceUtf16(String(body.devSummary || '').trim(), 400),
        designFingerprint: safeSliceUtf16(String(body.designFingerprint || '').trim(), 120),
        devFingerprint: safeSliceUtf16(String(body.devFingerprint || '').trim(), 120),
        devCommit: safeSliceUtf16(String(body.devCommit || cur.devTarget.commit || '').trim(), 64),
        author,
        updatedAt: now,
      };
    }
    store.state.devParity = cur;
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, { ok: true, projectId: store.cfg.id, screenId, blockKey, verdict: rawVerdict, devParity: cur, updatedAt: now });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/dev-parity/target') {
    if (publicDemoMode !== 'off') {
      sendJson(res, 403, { ok: false, error: 'Dev parity target cannot be modified in public demo mode.' });
      return;
    }
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Only the board owner can update Dev parity target.' });
      return;
    }
    const body = await readJsonBody(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      sendJson(res, 400, { ok: false, error: 'JSON object body required' });
      return;
    }
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session, false, 'write');
    if (!store) return;
    const cfgAllowedBase = store.cfg.devTarget?.baseUrl || '';
    if (typeof body.baseUrl === 'string' && body.baseUrl.trim()) {
      const cleanBase = sanitizeCatalogDevUrl(body.baseUrl, cfgAllowedBase);
      if (!cleanBase) {
        sendJson(res, 400, { ok: false, error: 'Invalid baseUrl; only relative /, loopback, or configured target origin URLs are allowed.' });
        return;
      }
    }
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    const cur = normalizeDevParity(store.state.devParity, store.state.screens, store.cfg.devTarget);
    if (typeof body.label === 'string' && stripUnsafeAngles(body.label, 120)) {
      cur.devTarget.label = stripUnsafeAngles(body.label, 120);
    }
    if (typeof body.repo === 'string') cur.devTarget.repo = stripUnsafeAngles(body.repo, 160);
    if (typeof body.commit === 'string') cur.devTarget.commit = stripUnsafeAngles(body.commit, 64);
    if (typeof body.branch === 'string') cur.devTarget.branch = stripUnsafeAngles(body.branch, 80);
    if (typeof body.baseUrl === 'string') cur.devTarget.baseUrl = sanitizeCatalogDevUrl(body.baseUrl, cfgAllowedBase);
    if (['faker_mock', 'golden_seed', 'live_dev_db'].includes(body.dataMode)) cur.devTarget.dataMode = body.dataMode;
    if (typeof body.dataNote === 'string') cur.devTarget.dataNote = stripUnsafeAngles(body.dataNote, 320);
    cur.devTarget.updatedAt = now;
    store.state.devParity = cur;
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, { ok: true, projectId: store.cfg.id, devParity: cur, updatedAt: now });
    return;
  }
  return false;
}

export { handleDevParity };
