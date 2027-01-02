import { readCommentBody } from '../http/comment-body.mjs';
import { sendJson } from '../http/responses.mjs';
import { VALID_VERDICTS, VALID_LIFECYCLES, VALID_PRIORITIES } from '../server/constants.mjs';

async function handleVerdict(ctx, { req, pathname, session, res, queryProject }) {
  const { resolveAuthorizedProjectStore, resolveSessionActor } = ctx;

  if (req.method === 'POST' && pathname === '/api/verdict') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Only the board owner can set screen verdicts.' });
      return;
    }
    const body = await readCommentBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const st = store.state;
    const rawScreenKey = String(body.screenId || '').trim();
    const atIdx = rawScreenKey.indexOf('@');
    const rawBaseId = atIdx >= 0 ? rawScreenKey.slice(0, atIdx) : rawScreenKey;
    const inlinePresetId = atIdx >= 0 ? rawScreenKey.slice(atIdx + 1).trim() : '';
    const bodyPresetId = typeof body.presetId === 'string' ? body.presetId.trim() : '';
    const presetId = (bodyPresetId || inlinePresetId).replace(/[^a-z0-9_-]/gi, '').slice(0, 48);
    const screenId = store.resolveCanonicalScreenId(rawBaseId);
    if (!screenId) {
      sendJson(res, 400, { ok: false, error: `Unknown screenId: ${rawScreenKey}` });
      return;
    }
    const verdictKey = presetId ? `${screenId}@${presetId}` : screenId;
    const { author, role } = resolveSessionActor(session, body);
    const now = new Date().toISOString();

    let nextVerdict = st.verdicts[verdictKey]?.verdict || null;
    let nextLifecycle = st.lifecycles?.[screenId]?.lifecycleStatus || null;
    let nextPriority = st.priorities[screenId]?.priority || 'next';

    if (body.verdict !== undefined && body.verdict !== null && body.verdict !== '') {
      if (!VALID_VERDICTS.includes(body.verdict)) {
        sendJson(res, 400, { ok: false, error: `Invalid verdict: ${body.verdict}` });
        return;
      }
    }
    if (body.lifecycleStatus !== undefined && body.lifecycleStatus !== null && body.lifecycleStatus !== '') {
      if (!VALID_LIFECYCLES.includes(body.lifecycleStatus)) {
        sendJson(res, 400, { ok: false, error: `Invalid lifecycleStatus: ${body.lifecycleStatus}` });
        return;
      }
    }
    if (body.priority !== undefined && body.priority !== null && body.priority !== '') {
      if (!VALID_PRIORITIES.includes(body.priority)) {
        sendJson(res, 400, { ok: false, error: `Invalid priority: ${body.priority}` });
        return;
      }
    }

    const beforeSnapshot = store.snapshotMutableState();
    if (body.verdict === null) {
      nextVerdict = null;
      delete st.verdicts[verdictKey];
      if (!presetId) {
        const prefix = `${screenId}@`;
        for (const k of Object.keys(st.verdicts)) {
          if (k.startsWith(prefix)) delete st.verdicts[k];
        }
      }
    } else if (body.verdict !== undefined && body.verdict !== '') {
      nextVerdict = body.verdict;
      st.verdicts[verdictKey] = {
        verdict: nextVerdict,
        author,
        role,
        updatedAt: now,
      };
    }

    if (body.lifecycleStatus !== undefined && body.lifecycleStatus !== null && body.lifecycleStatus !== '') {
      nextLifecycle = body.lifecycleStatus;
      st.lifecycles[screenId] = {
        lifecycleStatus: nextLifecycle,
        author,
        role,
        updatedAt: now,
      };
    }

    if (body.priority !== undefined && body.priority !== null && body.priority !== '') {
      nextPriority = body.priority;
      st.priorities[screenId] = {
        priority: nextPriority,
        author,
        role,
        updatedAt: now,
      };
    }

    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      screenId,
      verdictKey,
      presetId: presetId || null,
      verdict: nextVerdict,
      lifecycleStatus: nextLifecycle,
      priority: nextPriority,
      updatedAt: now,
    });
    return;
  }
  return false;
}

export { handleVerdict };
