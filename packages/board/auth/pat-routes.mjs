import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';

async function handlePatRoutes(ctx, { req, pathname, res, session }) {
  const { patManager, enforceCsrf } = ctx;

  if (req.method === 'GET' && pathname === '/api/auth/tokens') {
    sendJson(res, 200, { ok: true, tokens: patManager.listPersonalTokens(session) });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/auth/tokens') {
    if (!enforceCsrf(req, res, session, true)) return;
    if (session.role !== 'owner' && !String(session.email || '').trim()) {
      sendJson(res, 403, {
        ok: false,
        error: 'Personal MCP tokens require an owner account or verified email sign-in.',
      });
      return;
    }
    const body = await readJsonBody(req);
    const created = patManager.createPersonalToken({
      author: session.author,
      email: session.email || '',
      role: session.role,
      label: body.label || 'MCP Token',
      ttlDays: body.ttlDays,
    });
    sendJson(res, 201, { ok: true, token: created.token, record: created.record });
    return;
  }

  const delTokMatch = pathname.match(/^\/api\/auth\/tokens\/([^/]+)$/);
  if (req.method === 'DELETE' && delTokMatch) {
    if (!enforceCsrf(req, res, session, false)) return;
    const ok = patManager.revokePersonalToken(decodeURIComponent(delTokMatch[1]), session);
    if (!ok) {
      sendJson(res, 404, { ok: false, error: 'Token not found' });
      return;
    }
    sendJson(res, 200, { ok: true });
    return;
  }
  return false;
}

export { handlePatRoutes };
