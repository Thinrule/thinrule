import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';
import { SECURITY_HEADERS, MAX_MCP_BODY_BYTES } from '../server/constants.mjs';

async function handleMcpRoute(ctx, { pathname, req, res, urlObj }) {
  const {
    getRequestOrigin, authenticateWithLimit, oauth, enforceCsrf, projectStores, options,
    scheduleBackgroundThumbnailCapture, mcp,
  } = ctx;

  if (pathname === '/mcp') {
    const origin = getRequestOrigin(req);
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        ...SECURITY_HEADERS,
        Allow: 'POST, GET, DELETE, OPTIONS',
      });
      res.end();
      return;
    }
    const auth = authenticateWithLimit(req, { forMcp: true });
    if (auth.rateLimited) {
      sendJson(res, 429, { error: 'Too many authentication attempts' }, { 'Retry-After': String(auth.retryAfterSec) });
      return;
    }
    if (!auth.session) {
      const wwwAuth = oauth
        ? `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"`
        : 'Bearer realm="thinrule-mcp"';
      sendJson(
        res,
        401,
        { error: 'unauthorized', error_description: 'Authentication required for Thinrule MCP.' },
        { 'WWW-Authenticate': wwwAuth }
      );
      return;
    }
    /* P0: Enforce exact Origin / Sec-Fetch-Site / JSON Content-Type on cookie & local_guest MCP requests */
    if (req.method === 'DELETE') {
      if (!enforceCsrf(req, res, auth.session, false)) return;
      res.writeHead(200, { ...SECURITY_HEADERS });
      res.end();
      return;
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST /mcp with JSON-RPC 2.0 payload.' }, { Allow: 'POST, DELETE, OPTIONS' });
      return;
    }
    if (!enforceCsrf(req, res, auth.session, true)) return;
    for (const s of projectStores.values()) {
      const r = typeof s.reloadFromConfigFile === 'function' ? s.reloadFromConfigFile() : null;
      if (r?.reloaded && options.autoCaptureThumbnails) {
        scheduleBackgroundThumbnailCapture(s, { force: false });
      }
    }
    const body = await readJsonBody(req, MAX_MCP_BODY_BYTES);
    const mcpOpts = { profile: (urlObj.searchParams.get('profile') || '').trim().toLowerCase() };
    if (Array.isArray(body)) {
      const responses = [];
      for (const item of body) {
        const out = await mcp.handleJsonRpcMessage(item, auth.session, mcpOpts);
        if (out !== null) responses.push(out);
      }
      if (responses.length === 0) {
        res.writeHead(202, { ...SECURITY_HEADERS });
        res.end();
        return;
      }
      sendJson(res, 200, responses, { 'MCP-Protocol-Version': '2025-03-26' });
      return;
    }
    const out = await mcp.handleJsonRpcMessage(body, auth.session, mcpOpts);
    if (out === null) {
      res.writeHead(202, { ...SECURITY_HEADERS });
      res.end();
      return;
    }
    sendJson(res, 200, out, { 'MCP-Protocol-Version': '2025-03-26' });
    return;
  }
  return false;
}

export { handleMcpRoute };
