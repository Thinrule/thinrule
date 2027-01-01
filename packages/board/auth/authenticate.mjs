import { COOKIE_NAME, LOGOUT_COOKIE_NAME } from '../server/constants.mjs';
import { isLoopbackRemoteAddress } from './hosts.mjs';
import { timingSafeEquals, parseCookies, verifyAuthToken } from './session.mjs';

function createAuthenticate(ctx) {
  const {
    localBearerToken, patManager, getClientIp, checkAuthRateLimit, password, recordAuthFailure,
    sessionSecret, sessionTtlMs, canUseLocalGuest, publicDemoMode, authRequired, basePath, trustProxy,
  } = ctx;

  function authenticateWithLimit(req, { forMcp = false } = {}) {
    if (req._thinruleHookAuth && 'session' in req._thinruleHookAuth) {
      return {
        session: req._thinruleHookAuth.session,
        rateLimited: Boolean(req._thinruleHookAuth.rateLimited),
        retryAfterSec: Number(req._thinruleHookAuth.retryAfterSec || 0),
        mcpTokenRejected: Boolean(req._thinruleHookAuth.mcpTokenRejected),
      };
    }
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.trim()) {
      const m = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
      const rawBearer = m ? m[1].trim() : '';
      if (localBearerToken && rawBearer && timingSafeEquals(rawBearer, localBearerToken)) {
        if (!forMcp) {
          /* P1: THINRULE_LOCAL_TOKEN is an MCP agent token and MUST NOT cross into REST /api/* */
          return { session: null, rateLimited: false, retryAfterSec: 0, mcpTokenRejected: true };
        }
        return {
          session: { author: 'Local Agent', email: '', role: 'team', authMethod: 'local_bearer' },
          rateLimited: false,
          retryAfterSec: 0,
          mcpTokenRejected: false,
        };
      }
      if (!forMcp && rawBearer && (rawBearer.startsWith('tr_oat_') || rawBearer.startsWith('tr_pat_'))) {
        /* P1: MCP tokens (tr_oat_ / tr_pat_) MUST NOT cross into REST /api/* */
        return { session: null, rateLimited: false, retryAfterSec: 0, mcpTokenRejected: true };
      }
      const bearerSession = patManager.verifyBearerToken(authHeader, { resource: forMcp ? 'mcp' : 'api' });
      if (bearerSession) {
        return { session: bearerSession, rateLimited: false, retryAfterSec: 0, mcpTokenRejected: false };
      }
      return { session: null, rateLimited: false, retryAfterSec: 0, mcpTokenRejected: false };
    }
    const headerPw = req.headers['x-board-password'];
    if (typeof headerPw === 'string') {
      const ip = getClientIp(req);
      const limit = checkAuthRateLimit(ip);
      if (limit.limited) {
        return { session: null, rateLimited: true, retryAfterSec: limit.retryAfterSec, mcpTokenRejected: false };
      }
      if (password && timingSafeEquals(headerPw, password)) {
        const headerAuthor = String(req.headers['x-board-author'] || 'API').trim().slice(0, 64) || 'API';
        /* P1: Header password auth ALWAYS gets fixed role "team" (never self-declared owner) */
        return {
          session: { author: headerAuthor, email: '', role: 'team', authMethod: 'header' },
          rateLimited: false,
          retryAfterSec: 0,
          mcpTokenRejected: false,
        };
      }
      recordAuthFailure(ip);
      return { session: null, rateLimited: false, retryAfterSec: 0, mcpTokenRejected: false };
    }
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[COOKIE_NAME];
    const verified = verifyAuthToken(token, sessionSecret, sessionTtlMs);
    if (verified) {
      return { session: verified, rateLimited: false, retryAfterSec: 0, mcpTokenRejected: false };
    }
    if (canUseLocalGuest(req)) {
      if (forMcp && localBearerToken) {
        return { session: null, rateLimited: false, retryAfterSec: 0, mcpTokenRejected: false };
      }
      if (!forMcp && cookies[LOGOUT_COOKIE_NAME] === '1') {
        return { session: null, rateLimited: false, retryAfterSec: 0, mcpTokenRejected: false };
      }
      return {
        session: forMcp
          ? { author: 'Local Agent', email: '', role: 'team', authMethod: 'local_guest' }
          : { author: 'Owner', email: 'owner@local.thinrule', role: 'owner', authMethod: 'local_guest' },
        rateLimited: false,
        retryAfterSec: 0,
        mcpTokenRejected: false,
      };
    }
    if (!forMcp && publicDemoMode !== 'off' && !authRequired) {
      return {
        session: {
          author: 'Visitor',
          email: '',
          role: publicDemoMode === 'readonly' ? 'team' : 'owner',
          authMethod: `public_demo_${publicDemoMode}`,
        },
        rateLimited: false,
        retryAfterSec: 0,
        mcpTokenRejected: false,
      };
    }
    return {
      session: null,
      rateLimited: false,
      retryAfterSec: 0,
      mcpTokenRejected: false,
    };
  }

  function buildCookieHeader(value, req, maxAgeSeconds) {
    const cookiePath = basePath || '/';
    const trustedHop = trustProxy && isLoopbackRemoteAddress(req.socket?.remoteAddress);
    const proto = trustedHop
      ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase()
      : '';
    const secure = proto === 'https' || process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
    return `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=${cookiePath}; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
  }

  function buildLogoutCookieHeader(req, active) {
    const cookiePath = basePath || '/';
    const trustedHop = trustProxy && isLoopbackRemoteAddress(req.socket?.remoteAddress);
    const proto = trustedHop
      ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase()
      : '';
    const secure = proto === 'https' || process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
    const maxAge = active ? 86400 : 0;
    const val = active ? '1' : '';
    return `${LOGOUT_COOKIE_NAME}=${val}; Path=${cookiePath}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
  }

  return { authenticateWithLimit, buildCookieHeader, buildLogoutCookieHeader };
}

export { createAuthenticate };
