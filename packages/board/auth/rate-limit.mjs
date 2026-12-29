import { SESSION_TTL_MS, DEFAULT_AUTH_RATE_LIMIT_MAX, DEFAULT_AUTH_RATE_LIMIT_WINDOW_MS } from '../server/constants.mjs';
import { isLoopbackRemoteAddress } from './hosts.mjs';
import { loadOrCreateSessionSecret } from './session.mjs';

function createRateLimit(ctx) {
  const { dataDir, envSource, options, publicDemoMode, trustProxy } = ctx;

  const sessionSecret = loadOrCreateSessionSecret(
    dataDir,
    options.sessionSecret ?? envSource.THINRULE_SESSION_SECRET ?? envSource.BOARD_SESSION_SECRET ?? '',
    { ephemeral: publicDemoMode !== 'off' }
  );

  const sessionTtlMs =
    options.sessionTtlMs !== undefined ? Number(options.sessionTtlMs) : SESSION_TTL_MS;
  const authRateLimitMax =
    options.authRateLimitMax !== undefined
      ? Number(options.authRateLimitMax)
      : DEFAULT_AUTH_RATE_LIMIT_MAX;
  const authRateLimitWindowMs =
    options.authRateLimitWindowMs !== undefined
      ? Number(options.authRateLimitWindowMs)
      : DEFAULT_AUTH_RATE_LIMIT_WINDOW_MS;
  const authFailuresByIp = new Map();

  function getClientIp(req) {
    const remote = String(req.socket?.remoteAddress || 'unknown');
    const isLoopback = isLoopbackRemoteAddress(remote);
    const xff = req.headers['x-forwarded-for'];
    if (trustProxy && isLoopback && typeof xff === 'string' && xff.trim()) {
      return xff.split(',')[0].trim().slice(0, 64);
    }
    return remote.slice(0, 64);
  }

  function checkAuthRateLimit(ip, nowMs = Date.now()) {
    if (authRateLimitMax <= 0) return { limited: false, retryAfterSec: 0 };
    const prev = authFailuresByIp.get(ip);
    if (!prev || prev.length === 0) return { limited: false, retryAfterSec: 0 };
    const cutoff = nowMs - authRateLimitWindowMs;
    const recent = prev.filter((ts) => ts > cutoff);
    if (recent.length === 0) {
      authFailuresByIp.delete(ip);
      return { limited: false, retryAfterSec: 0 };
    }
    if (recent.length !== prev.length) authFailuresByIp.set(ip, recent);
    if (recent.length >= authRateLimitMax) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + authRateLimitWindowMs - nowMs) / 1000));
      return { limited: true, retryAfterSec };
    }
    return { limited: false, retryAfterSec: 0 };
  }

  function recordAuthFailure(ip, nowMs = Date.now()) {
    if (authRateLimitMax <= 0) return;
    const cutoff = nowMs - authRateLimitWindowMs;
    const recent = (authFailuresByIp.get(ip) || []).filter((ts) => ts > cutoff);
    recent.push(nowMs);
    if (authFailuresByIp.size >= 2000 && !authFailuresByIp.has(ip)) {
      const firstKey = authFailuresByIp.keys().next().value;
      if (firstKey !== undefined) authFailuresByIp.delete(firstKey);
    }
    authFailuresByIp.set(ip, recent);
  }

  function clearAuthFailures(ip) {
    authFailuresByIp.delete(ip);
  }

  function resolveSessionActor(session, body, fallbackAuthor = 'Owner', preferResolvedBy = false) {
    if (session.role !== 'owner') {
      return {
        author: String(session.author || 'Team').trim().slice(0, 64) || 'Team',
        role: 'team',
      };
    }
    const rawAuthor = preferResolvedBy
      ? body.resolvedBy || body.author || session.author || fallbackAuthor
      : body.author || session.author || fallbackAuthor;
    const author = String(rawAuthor).trim().slice(0, 64) || session.author || fallbackAuthor;
    const role = body.role === 'team' ? 'team' : 'owner';
    return { author, role };
  }

  return {
    sessionSecret, sessionTtlMs, getClientIp, checkAuthRateLimit, recordAuthFailure, clearAuthFailures,
    resolveSessionActor,
  };
}

export { createRateLimit };
