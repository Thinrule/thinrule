import { handleLogin } from '../auth/login.mjs';
import { handleOauthRoutes } from '../auth/oauth-routes.mjs';
import { handlePatRoutes } from '../auth/pat-routes.mjs';
import { handleAiSettings } from '../routes/ai-settings.mjs';
import { handleAttachments } from '../routes/attachments.mjs';
import { handleBootstrap } from '../routes/bootstrap.mjs';
import { handleBrainContext } from '../routes/brain-context.mjs';
import { handleChanges } from '../routes/changes.mjs';
import { handleChecks } from '../routes/checks.mjs';
import { handleCommentEdit } from '../routes/comment-edit.mjs';
import { handleComments } from '../routes/comments.mjs';
import { handleDemoPublic } from '../routes/demo-public.mjs';
import { handleDevParity } from '../routes/dev-parity.mjs';
import { handleDistill } from '../routes/distill.mjs';
import { handleEvents } from '../routes/events.mjs';
import { handleFaults } from '../routes/faults.mjs';
import { handleFree } from '../routes/free.mjs';
import { handleMcpRoute } from '../routes/mcp-route.mjs';
import { handleProjectsSettings } from '../routes/projects-settings.mjs';
import { handleProxyAssets } from '../routes/proxy-assets.mjs';
import { handlePublicAssets } from '../routes/public-assets.mjs';
import { handleQuality } from '../routes/quality.mjs';
import { handleReplies } from '../routes/replies.mjs';
import { handleReplyEdit } from '../routes/reply-edit.mjs';
import { handleScoreTaste } from '../routes/score-taste.mjs';
import { handleShotsUploads } from '../routes/shots-uploads.mjs';
import { handleSummaries } from '../routes/summaries.mjs';
import { handleThreadsActions } from '../routes/threads-actions.mjs';
import { handleVariants } from '../routes/variants.mjs';
import { handleVerdict } from '../routes/verdict.mjs';
import { handleVerifyTokens } from '../routes/verify-tokens.mjs';
import { sendJson, sendRedirect, sendPlain } from './responses.mjs';
import http from 'node:http';

function createHttpServer(ctx) {
  const {
    isAllowedBoardHost, basePath, mergedExtraHeaders, isEndpointDisabled, defaultProjectId, authHook,
    projectStores, authenticateWithLimit, requestHook, resolveProjectStore, publicDemoMode, enforceCsrf,
    isFreeBlockedApiPath, faultLog,
  } = ctx;

  const server = http.createServer(async (req, res) => {
    try {
      res._acceptEncoding = req.headers['accept-encoding'] || '';
      /* P0: Strict Host-header allowlist against DNS rebinding before any route or auth */
      if (!isAllowedBoardHost(req.headers.host)) {
        sendJson(res, 403, { ok: false, error: 'Forbidden: invalid Host header' });
        return;
      }

      const urlObj = new URL(req.url || '/', 'http://localhost');
      let pathname = urlObj.pathname;

      if (basePath) {
        if (pathname === basePath) {
          sendRedirect(res, `${basePath}/`);
          return;
        }
        if (pathname.startsWith(basePath + '/')) {
          pathname = pathname.slice(basePath.length) || '/';
        }
      }

      if (mergedExtraHeaders) {
        res._extraHeaders = mergedExtraHeaders;
      }

      if (isEndpointDisabled(pathname, req.method)) {
        sendJson(res, 403, { ok: false, code: 'ENDPOINT_DISABLED', error: 'This endpoint is disabled' });
        return;
      }

      const hookQueryProject = urlObj.searchParams.get('project') || defaultProjectId;
      if (authHook) {
        const hookAuth = await authHook(req, res, {
          url: urlObj,
          urlObj,
          pathname,
          method: req.method,
          projectId: hookQueryProject,
          projects: Array.from(projectStores.keys()),
          forMcp: pathname === '/mcp',
          defaultAuthenticate: (opts) => authenticateWithLimit(req, opts),
        });
        if (hookAuth && Array.isArray(hookAuth.setCookies) && hookAuth.setCookies.length > 0 && !res.headersSent) {
          const existing = res.getHeader('Set-Cookie');
          const merged = existing
            ? (Array.isArray(existing) ? existing : [String(existing)]).concat(hookAuth.setCookies)
            : hookAuth.setCookies;
          res.setHeader('Set-Cookie', merged);
        }
        if (hookAuth?.handled || res.writableEnded) return;
        if (hookAuth && typeof hookAuth === 'object' && 'session' in hookAuth) {
          req._thinruleHookAuth = hookAuth;
        }
      }

      if (requestHook) {
        const hookSession = authenticateWithLimit(req, { forMcp: pathname === '/mcp' }).session;
        const hookHandled = await requestHook(req, res, {
          url: urlObj,
          urlObj,
          pathname,
          method: req.method,
          session: hookSession,
          projectId: hookQueryProject,
          projects: Array.from(projectStores.values()).map((s) => s.getSummary()),
          getStore: resolveProjectStore,
          readState: (pid) => resolveProjectStore(pid)?.state || null,
          writeState: async (pid, nextState) => {
            const target = resolveProjectStore(pid);
            if (!target || !nextState || typeof nextState !== 'object') return false;
            const before = target.snapshotMutableState();
            Object.assign(target.state, nextState);
            await target.persistOrRevert(before);
            return true;
          },
          sendJson,
          sendPlain,
        });
        if (hookHandled || res.writableEnded) return;
      }

      if (
        publicDemoMode === 'readonly' &&
        pathname.startsWith('/api/') &&
        req.method !== 'GET' &&
        req.method !== 'HEAD' &&
        req.method !== 'OPTIONS'
      ) {
        sendJson(res, 403, { ok: false, code: 'READONLY_DEMO', error: 'Board is in read-only demo mode' });
        return;
      }

      // A route returns false only when the next family should handle the request.
      const request = { req, res, urlObj, pathname };

      if (await handleDemoPublic(ctx, request) !== false) return;
      if (await handleOauthRoutes(ctx, request) !== false) return;
      if (await handleMcpRoute(ctx, request) !== false) return;
      if (await handleLogin(ctx, request) !== false) return;

      if (pathname.startsWith('/api/')) {
        const auth = authenticateWithLimit(req);
        if (auth.rateLimited) {
          sendJson(
            res,
            429,
            { ok: false, error: 'Too many authentication attempts' },
            { 'Retry-After': String(auth.retryAfterSec) }
          );
          return;
        }
        if (auth.mcpTokenRejected) {
          sendJson(res, 403, { ok: false, error: 'MCP tokens are restricted to /mcp' });
          return;
        }
        const session = auth.session;
        if (!session) {
          sendJson(res, 401, { ok: false, error: 'Authentication required' });
          return;
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          const isBinaryUpload =
            pathname === '/api/transcribe' ||
            /^\/api\/comments\/[^/]+\/shot$/.test(pathname) ||
            /^\/api\/comments\/[^/]+\/attachments$/.test(pathname) ||
            /^\/api\/comments\/[^/]+\/replies\/[^/]+\/shot$/.test(pathname) ||
            /^\/api\/comments\/[^/]+\/replies\/[^/]+\/attachments$/.test(pathname);
          const skipJsonCt = isBinaryUpload || req.method === 'DELETE';
          if (!enforceCsrf(req, res, session, !skipJsonCt)) return;
        }

        if (isFreeBlockedApiPath(pathname)) {
          sendJson(res, 404, {
            ok: false,
            code: 'CORE_FEATURE_UNAVAILABLE',
            edition: 'free',
            error: 'This capability is part of Thinrule Pro and is not included in Thinrule Free.',
          });
          return;
        }

        request.session = session;
        request.queryProject = urlObj.searchParams.get('project') || '';

        if (await handleFree(ctx, request) !== false) return;
        if (await handleAiSettings(ctx, request) !== false) return;
        if (await handleEvents(ctx, request) !== false) return;
        if (await handlePatRoutes(ctx, request) !== false) return;
        if (await handleProjectsSettings(ctx, request) !== false) return;
        if (await handleFaults(ctx, request) !== false) return;
        if (await handleBrainContext(ctx, request) !== false) return;
        if (await handleChecks(ctx, request) !== false) return;
        if (await handleQuality(ctx, request) !== false) return;
        if (await handleChanges(ctx, request) !== false) return;
        if (await handleBootstrap(ctx, request) !== false) return;
        if (await handleScoreTaste(ctx, request) !== false) return;
        if (await handleVariants(ctx, request) !== false) return;
        if (await handleVerdict(ctx, request) !== false) return;
        if (await handleDevParity(ctx, request) !== false) return;
        if (await handleComments(ctx, request) !== false) return;
        if (await handleReplies(ctx, request) !== false) return;
        if (await handleReplyEdit(ctx, request) !== false) return;
        if (await handleDistill(ctx, request) !== false) return;
        if (await handleSummaries(ctx, request) !== false) return;
        if (await handleThreadsActions(ctx, request) !== false) return;
        if (await handleShotsUploads(ctx, request) !== false) return;
        if (await handleAttachments(ctx, request) !== false) return;
        if (await handleVerifyTokens(ctx, request) !== false) return;
        if (await handleCommentEdit(ctx, request) !== false) return;

        sendJson(res, 404, { ok: false, error: 'Not found' });
        return;
      }

      if (await handleProxyAssets(ctx, request) !== false) return;

      await handlePublicAssets(ctx, request);

    } catch (err) {
      const code = Number(err?.statusCode) || (err instanceof URIError ? 400 : 500);
      if (code >= 500) {
        console.error('[board/server] Internal error:', err);
        faultLog.record({
          source: 'server',
          level: 'error',
          kind: 'http_5xx',
          message: err?.message || 'Internal Server Error',
          stack: err?.stack || '',
          url: req.url || '',
          method: req.method || '',
          status: code,
        });
        sendJson(res, 500, { ok: false, error: 'Internal Server Error' });
      } else {
        const extraHeaders = code === 413 ? { Connection: 'close' } : {};
        sendJson(
          res,
          code,
          {
            ok: false,
            ...(err?.code ? { code: err.code } : {}),
            ...(err?.limit !== undefined ? { limit: err.limit } : {}),
            ...(err?.count !== undefined ? { count: err.count } : {}),
            error: err instanceof URIError ? 'Invalid URL encoding' : err?.message || 'Request failed',
          },
          extraHeaders
        );
      }
    }
  });

  return server;
}

export { createHttpServer };
