import { readJsonBody, readFormOrJsonBody } from '../http/body.mjs';
import { sendJson, sendPlain, sendRedirect } from '../http/responses.mjs';
import { SECURITY_HEADERS } from '../server/constants.mjs';
import { sanitizeSafeReturnTo } from './return-to.mjs';
import { createAuthToken } from './session.mjs';

async function handleOauthRoutes(ctx, { req, pathname, res, urlObj }) {
  const {
    oauth, getRequestOrigin, enforceCsrf, authenticateWithLimit, basePath, sessionSecret,
    buildCookieHeader, sessionTtlMs,
  } = ctx;

  if (req.method === 'GET' && (pathname === '/.well-known/oauth-protected-resource' || pathname === '/.well-known/oauth-protected-resource/mcp')) {
    if (!oauth) {
      sendJson(res, 404, { ok: false, error: 'OAuth 2.1 discovery requires Thinrule Team edition.' });
      return;
    }
    sendJson(res, 200, oauth.getProtectedResourceMetadata(getRequestOrigin(req)));
    return;
  }

  if (req.method === 'GET' && pathname === '/.well-known/oauth-authorization-server') {
    if (!oauth) {
      sendJson(res, 404, { ok: false, error: 'OAuth 2.1 authorization server requires Thinrule Team edition.' });
      return;
    }
    sendJson(res, 200, oauth.getAuthorizationServerMetadata(getRequestOrigin(req)));
    return;
  }

  if (req.method === 'POST' && pathname === '/oauth/register') {
    if (!oauth) {
      sendJson(res, 404, { ok: false, error: 'OAuth 2.1 client registration requires Thinrule Team edition.' });
      return;
    }
    if (!enforceCsrf(req, res, null, true)) return;
    const body = await readJsonBody(req);
    const reg = oauth.registerDynamicClient(body);
    if (!reg.ok) {
      sendJson(res, 400, { error: 'invalid_client_metadata', error_description: reg.error });
      return;
    }
    sendJson(res, 201, reg.client);
    return;
  }

  if (req.method === 'GET' && pathname === '/oauth/authorize') {
    if (!oauth) {
      sendPlain(res, 404, 'OAuth 2.1 requires Thinrule Team edition');
      return;
    }
    const clientId = urlObj.searchParams.get('client_id') || '';
    const redirectUri = urlObj.searchParams.get('redirect_uri') || '';
    const responseType = urlObj.searchParams.get('response_type') || '';
    const codeChallenge = urlObj.searchParams.get('code_challenge') || '';
    const codeChallengeMethod = urlObj.searchParams.get('code_challenge_method') || 'S256';
    const stateParam = urlObj.searchParams.get('state') || '';
    const client = oauth.getRegisteredClient(clientId);
    if (!client || !client.redirect_uris.includes(redirectUri) || !oauth.isAllowedRedirectUri(redirectUri)) {
      sendPlain(res, 400, 'Invalid client_id or redirect_uri');
      return;
    }
    if (responseType !== 'code' || codeChallengeMethod !== 'S256' || !codeChallenge) {
      sendPlain(res, 400, 'OAuth 2.1 requires response_type=code and PKCE S256 code_challenge');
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
      const returnTo = `${pathname}${urlObj.search}`;
      const loginDest = oauth.isGoogleConfigured()
        ? `${basePath}/api/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`
        : `${basePath}/?returnTo=${encodeURIComponent(returnTo)}`;
      res.writeHead(302, { ...SECURITY_HEADERS, Location: loginDest, 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    const html = oauth.renderConsentHtml({
      clientName: client.client_name,
      redirectUri,
      session: auth.session,
      params: {
        client_id: clientId,
        redirect_uri: redirectUri,
        code_challenge: codeChallenge,
        state: stateParam,
      },
    });
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
    return;
  }

  if (req.method === 'POST' && pathname === '/oauth/authorize') {
    if (!oauth) {
      sendPlain(res, 404, 'OAuth 2.1 requires Thinrule Team edition');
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
      sendPlain(res, 401, 'Authentication required');
      return;
    }
    if (!enforceCsrf(req, res, auth.session, false)) return;
    const body = await readFormOrJsonBody(req);
    if (!oauth.verifyConsentCsrfToken(body.csrf_token, auth.session)) {
      sendPlain(res, 403, 'Invalid or expired consent CSRF token');
      return;
    }
    const clientId = String(body.client_id || '');
    const redirectUri = String(body.redirect_uri || '');
    const codeChallenge = String(body.code_challenge || '');
    const stateParam = String(body.state || '');
    const decision = String(body.decision || '');
    const client = oauth.getRegisteredClient(clientId);
    if (!client || !client.redirect_uris.includes(redirectUri) || !oauth.isAllowedRedirectUri(redirectUri)) {
      sendPlain(res, 400, 'Invalid client_id or redirect_uri');
      return;
    }
    const target = new URL(redirectUri);
    if (decision !== 'approve') {
      target.searchParams.set('error', 'access_denied');
      if (stateParam) target.searchParams.set('state', stateParam);
      res.writeHead(302, { ...SECURITY_HEADERS, Location: target.toString(), 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    const code = oauth.createAuthorizationCode({
      clientId,
      redirectUri,
      codeChallenge,
      session: auth.session,
    });
    target.searchParams.set('code', code);
    if (stateParam) target.searchParams.set('state', stateParam);
    res.writeHead(302, { ...SECURITY_HEADERS, Location: target.toString(), 'Cache-Control': 'no-store' });
    res.end();
    return;
  }

  if (req.method === 'POST' && pathname === '/oauth/token') {
    if (!oauth) {
      sendJson(res, 404, { error: 'team_edition_required', error_description: 'OAuth 2.1 requires Thinrule Team edition.' });
      return;
    }
    const body = await readFormOrJsonBody(req);
    if (String(body.grant_type || '') !== 'authorization_code') {
      sendJson(res, 400, { error: 'unsupported_grant_type' });
      return;
    }
    const exchanged = oauth.exchangeAuthorizationCode({
      code: body.code,
      clientId: body.client_id,
      redirectUri: body.redirect_uri,
      codeVerifier: body.code_verifier,
    });
    if (!exchanged.ok) {
      sendJson(res, 400, { error: exchanged.error, error_description: exchanged.description });
      return;
    }
    sendJson(res, 200, exchanged.tokenResponse, { 'Cache-Control': 'no-store' });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/auth/google/start') {
    if (!oauth) {
      sendJson(res, 404, { ok: false, error: 'Google Workspace OAuth requires Thinrule Team edition.' });
      return;
    }
    if (!oauth.isGoogleConfigured()) {
      sendJson(res, 503, { ok: false, error: 'Google OAuth is not configured (set THINRULE_GOOGLE_CLIENT_ID and THINRULE_GOOGLE_CLIENT_SECRET).' });
      return;
    }
    const returnTo = urlObj.searchParams.get('returnTo') || '/';
    const googleUrl = oauth.startGoogleLogin({ origin: getRequestOrigin(req), returnTo });
    res.writeHead(302, { ...SECURITY_HEADERS, Location: googleUrl, 'Cache-Control': 'no-store' });
    res.end();
    return;
  }

  if (req.method === 'GET' && pathname === '/api/auth/google/callback') {
    if (!oauth) {
      sendPlain(res, 404, 'Google Workspace OAuth requires Thinrule Team edition');
      return;
    }
    if (!oauth.isGoogleConfigured()) {
      sendPlain(res, 503, 'Google OAuth is not configured');
      return;
    }
    const errParam = urlObj.searchParams.get('error');
    if (errParam) {
      sendRedirect(res, `${basePath}/?auth_error=${encodeURIComponent(errParam)}`);
      return;
    }
    const result = await oauth.completeGoogleCallback({
      code: urlObj.searchParams.get('code') || '',
      state: urlObj.searchParams.get('state') || '',
      origin: getRequestOrigin(req),
    });
    if (!result.ok) {
      sendRedirect(res, `${basePath}/?auth_error=${encodeURIComponent(result.error)}`);
      return;
    }
    const token = createAuthToken(result.author, result.role, sessionSecret, result.email);
    const safeReturnTo = sanitizeSafeReturnTo(result.returnTo);
    const dest = `${basePath}${safeReturnTo}`;
    res.writeHead(302, {
      ...SECURITY_HEADERS,
      Location: dest,
      'Set-Cookie': buildCookieHeader(token, req, Math.floor(sessionTtlMs / 1000)),
      'Cache-Control': 'no-store',
    });
    res.end();
    return;
  }
  return false;
}

export { handleOauthRoutes };
