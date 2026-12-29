import { sendPlain, sendJson } from '../http/responses.mjs';
import { streamStaticFile } from '../http/static.mjs';
import { SECURITY_HEADERS } from '../server/constants.mjs';
import fs from 'node:fs';

async function handleDemoPublic(ctx, { req, pathname, res }) {
  const {
    bridgeClientPath, isFreeEdition, tokenLabEnabled, authenticateWithLimit, proClientPath, oauth,
    edition, teamEnabled, authRequired, ownerPassword, getPublicLicenseSummary,
  } = ctx;

  if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/favicon.ico') {
    res.writeHead(204, { ...SECURITY_HEADERS, 'Cache-Control': 'public, max-age=86400' });
    res.end();
    return;
  }

  if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/__thinrule/bridge.js') {
    if (!fs.existsSync(bridgeClientPath)) {
      sendPlain(res, 404, 'Bridge client not found');
      return;
    }
    streamStaticFile(req, res, bridgeClientPath, {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-store',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    }, { logicalPath: 'bridge.js' });
    return;
  }

  if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/__thinrule/pro-client.js') {
    if (isFreeEdition || !tokenLabEnabled) {
      sendJson(res, 404, {
        ok: false,
        code: 'TOKEN_LAB_DISABLED',
        error: 'Token Lab pro client is disabled in board profile.',
      });
      return;
    }
    const auth = authenticateWithLimit(req);
    if (auth.rateLimited) {
      sendJson(res, 429, { ok: false, error: 'Too many authentication attempts' }, { 'Retry-After': String(auth.retryAfterSec) });
      return;
    }
    if (auth.mcpTokenRejected) {
      sendJson(res, 403, { ok: false, error: 'MCP tokens are restricted to /mcp' });
      return;
    }
    if (!auth.session) {
      sendJson(res, 401, { ok: false, error: 'Authentication required' });
      return;
    }
    if (!fs.existsSync(proClientPath)) {
      sendPlain(res, 404, 'Pro client not found');
      return;
    }
    streamStaticFile(req, res, proClientPath, {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
    }, { logicalPath: 'pro-client.js' });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/health') {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/auth/config') {
    sendJson(res, 200, {
      ok: true,
      ...(oauth
        ? oauth.getAuthConfigSummary()
        : { googleEnabled: false, allowedDomain: null, mcpEndpoint: '/mcp', oauthDiscovery: null }),
      edition,
      teamEnabled,
      guestMode: !authRequired,
      passwordRequired: authRequired,
      ownerPasswordEnabled: Boolean(ownerPassword),
      license: getPublicLicenseSummary(),
    });
    return;
  }
  return false;
}

export { handleDemoPublic };
