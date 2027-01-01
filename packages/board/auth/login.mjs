import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';
import { timingSafeEquals, createAuthToken } from './session.mjs';

async function handleLogin(ctx, { req, pathname, res }) {
  const {
    enforceCsrf, getClientIp, checkAuthRateLimit, authRequired, ownerPassword, password,
    recordAuthFailure, canUseLocalGuest, clearAuthFailures, sessionSecret, buildCookieHeader,
    sessionTtlMs, buildLogoutCookieHeader,
  } = ctx;

  if (req.method === 'POST' && pathname === '/api/login') {
    if (!enforceCsrf(req, res, null, true)) return;
    const ip = getClientIp(req);
    const limit = checkAuthRateLimit(ip);
    if (limit.limited) {
      sendJson(
        res,
        429,
        { ok: false, error: 'Too many login attempts. Try again later.' },
        { 'Retry-After': String(limit.retryAfterSec) }
      );
      return;
    }
    const body = await readJsonBody(req);
    let role = 'team';
    if (authRequired) {
      const submittedPw = typeof body.password === 'string' ? body.password : '';
      if (ownerPassword && submittedPw && timingSafeEquals(submittedPw, ownerPassword)) {
        role = 'owner';
      } else if (password && submittedPw && timingSafeEquals(submittedPw, password)) {
        /* P1: Shared board password ALWAYS assigns role "team" (never self-declared owner by name) */
        role = 'team';
      } else {
        recordAuthFailure(ip);
        sendJson(res, 401, { ok: false, error: 'Invalid board password' });
        return;
      }
    } else {
      if (!canUseLocalGuest(req)) {
        sendJson(res, 403, { ok: false, error: 'Passwordless login is only allowed on direct local loopback.' });
        return;
      }
      role = 'owner';
    }
    clearAuthFailures(ip);
    const defaultName = role === 'owner' ? 'Owner' : 'Team';
    const author = String(body.author || defaultName).trim().slice(0, 64) || defaultName;
    const token = createAuthToken(author, role, sessionSecret);
    sendJson(
      res,
      200,
      { ok: true, author, role },
      {
        'Set-Cookie': [
          buildCookieHeader(token, req, Math.floor(sessionTtlMs / 1000)),
          buildLogoutCookieHeader(req, false),
        ],
      }
    );
    return;
  }

  if (req.method === 'POST' && pathname === '/api/logout') {
    if (!enforceCsrf(req, res, null, false)) return;
    const cookiesToSet = [buildCookieHeader('', req, 0)];
    if (!authRequired) {
      cookiesToSet.push(buildLogoutCookieHeader(req, true));
    }
    sendJson(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': cookiesToSet }
    );
    return;
  }
  return false;
}

export { handleLogin };
