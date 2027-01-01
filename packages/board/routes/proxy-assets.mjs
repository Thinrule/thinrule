import { sendPlain, sendJson, sendRedirect } from '../http/responses.mjs';

async function handleProxyAssets(ctx, { pathname, res, req, urlObj }) {
  const {
    resolveProjectStore, authenticateWithLimit, canAccessProject, serveAppPreview, isFreeEdition,
    serveDevPreview, serveStorybook, serveShots, basePath, enforceCsrf, dsLabRouter,
  } = ctx;

  const projectAssetMatch = pathname.match(/^\/projects\/([^/]+)(?:\/(app-preview|dev-preview|storybook|shots)(?:\/(.*))?|\/(.*))?$/);
  if (projectAssetMatch) {
    const projId = decodeURIComponent(projectAssetMatch[1]);
    const kind = projectAssetMatch[2] || '';
    const sub = projectAssetMatch[3] || '';
    const store = resolveProjectStore(projId);
    if (!store) {
      sendPlain(res, 404, 'Unknown project');
      return;
    }
    const auth = authenticateWithLimit(req);
    if (auth.rateLimited) {
      sendJson(res, 429, { ok: false, error: 'Too many authentication attempts' }, { 'Retry-After': String(auth.retryAfterSec) });
      return;
    }
    if (!auth.session) {
      sendJson(res, 401, { ok: false, error: 'Authentication required' });
      return;
    }
    if (!canAccessProject(store, auth.session)) {
      sendJson(res, 403, { ok: false, error: 'Forbidden' });
      return;
    }
    if (kind === 'app-preview') {
      if (pathname === `/projects/${projectAssetMatch[1]}/app-preview`) {
        sendRedirect(res, 'app-preview/');
        return;
      }
      serveAppPreview(req, res, store, sub);
      return;
    }
    if (kind === 'dev-preview') {
      if (isFreeEdition) {
        sendPlain(res, 404, 'Not available in Thinrule Free');
        return;
      }
      if (pathname === `/projects/${projectAssetMatch[1]}/dev-preview`) {
        sendRedirect(res, 'dev-preview/');
        return;
      }
      serveDevPreview(req, res, store, sub);
      return;
    }
    if (kind === 'storybook') {
      if (isFreeEdition) {
        sendPlain(res, 404, 'Not available in Thinrule Free');
        return;
      }
      if (pathname === `/projects/${projectAssetMatch[1]}/storybook`) {
        sendRedirect(res, 'storybook/');
        return;
      }
      serveStorybook(req, res, store, sub);
      return;
    }
    if (kind === 'shots') {
      if (isFreeEdition) {
        sendPlain(res, 404, 'Not available in Thinrule Free');
        return;
      }
      serveShots(req, res, store, sub);
      return;
    }
    sendPlain(res, 404, 'Not found');
    return;
  }

  const rawReqPath = String(req.url || '/').split('?')[0];
  const matchesLabRoute =
    pathname === '/lab' ||
    pathname.startsWith('/lab/') ||
    rawReqPath.startsWith(`${basePath}/lab/`) ||
    rawReqPath.startsWith('/lab/');
  if (matchesLabRoute) {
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
    if (!auth.session) {
      sendJson(res, 401, { ok: false, error: 'Authentication required' });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (!enforceCsrf(req, res, auth.session, true)) return;
    }
    if (!dsLabRouter) {
      sendJson(res, 404, {
        ok: false,
        code: 'DS_LAB_UNAVAILABLE',
        error: 'Design System Lab is not mounted.',
      });
      return;
    }
    const handled = await dsLabRouter.handleRequest(req, res, { pathname, urlObj, session: auth.session });
    if (handled) return;
  }
  return false;
}

export { handleProxyAssets };
