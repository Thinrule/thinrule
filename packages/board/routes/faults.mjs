import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';

async function handleFaults(ctx, { req, pathname, res, session, urlObj }) {
  const { enforceCsrf, resolveProjectStore, canAccessProject, faultLog } = ctx;

  if (req.method === 'POST' && pathname === '/api/faults') {
    if (!enforceCsrf(req, res, session)) return;
    const body = await readJsonBody(req, 24 * 1024);
    const rawFaultProject = typeof body?.projectId === 'string' ? body.projectId.trim() : '';
    if (rawFaultProject) {
      const targetFaultStore = resolveProjectStore(rawFaultProject);
      if (targetFaultStore && !canAccessProject(targetFaultStore, session)) {
        sendJson(res, 403, { ok: false, error: `Access denied to project "${rawFaultProject}"` });
        return;
      }
    }
    const recorded = faultLog.record(body, {
      author: session.author || '',
      userAgent: String(req.headers['user-agent'] || ''),
    });
    if (!recorded) {
      sendJson(res, 400, { ok: false, error: 'Fault message is required' });
      return;
    }
    sendJson(res, 201, {
      ok: true,
      id: recorded.id,
      count: recorded.count,
      ...(session.role === 'owner' ? { total: faultLog.count() } : {}),
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/faults') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Fault log is available to the board owner only' });
      return;
    }
    const source = urlObj.searchParams.get('source') || 'all';
    const project = urlObj.searchParams.get('project') || '';
    const limit = Number(urlObj.searchParams.get('limit') || 60);
    const result = faultLog.list({ source, project, limit });
    sendJson(res, 200, { ok: true, total: result.total, items: result.items });
    return;
  }

  if (req.method === 'DELETE' && pathname === '/api/faults') {
    if (!enforceCsrf(req, res, session, false)) return;
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Clearing the fault log is available to the board owner only' });
      return;
    }
    faultLog.clear();
    sendJson(res, 200, { ok: true, cleared: true, total: 0 });
    return;
  }
  return false;
}

export { handleFaults };
