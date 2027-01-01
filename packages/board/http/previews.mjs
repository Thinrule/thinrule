import { SECURITY_HEADERS, MIME_TYPES } from '../server/constants.mjs';
import { resolveEmbeddedAsset } from './embedded-assets.mjs';
import { sendPlain, sendJson } from './responses.mjs';
import { resolveSafeStaticFile, streamStaticFile } from './static.mjs';
import fs from 'node:fs';
import path from 'node:path';

function createPreviews(ctx) {
  const { canAccessProject, embeddedDemoAssets, basePath, tokenLabEnabled } = ctx;

  function serveDevPreview(req, res, store, sub) {
    if (!store.hasDevPreview || !store.cfg.devPreviewDir) {
      sendPlain(res, 404, 'Dev preview build is not mounted.');
      return;
    }
    const devStoreShim = {
      cfg: {
        ...store.cfg,
        appPreviewDir: store.cfg.devPreviewDir,
        legacyRoutes: Boolean(store.cfg.legacyRoutes),
      },
    };
    serveAppPreview(req, res, devStoreShim, sub, '/dev-preview');
  }

  function serveAppPreview(req, res, store, sub, mountBase = '/app-preview') {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendPlain(res, 405, 'Method Not Allowed');
      return;
    }
    const auth = ctx.authenticateWithLimit(req);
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
    if (!canAccessProject(store, auth.session)) {
      sendJson(res, 403, { ok: false, error: 'Forbidden' });
      return;
    }
    const useEmbeddedDemo =
      Boolean(embeddedDemoAssets && embeddedDemoAssets.has('index.html')) &&
      (!store.cfg.appPreviewDir || !fs.existsSync(path.join(store.cfg.appPreviewDir, 'index.html')));
    let filePath = null;
    let logicalPath = '';
    if (useEmbeddedDemo) {
      const hit = resolveEmbeddedAsset(embeddedDemoAssets, sub);
      if (hit) {
        filePath = hit.filePath;
        logicalPath = hit.rel;
      } else {
        const cleanSub = sub.split('?')[0].replace(/^\/+|\/+$/g, '');
        if (cleanSub && path.posix.extname(cleanSub)) {
          sendPlain(res, 404, 'Not found');
          return;
        }
        filePath = embeddedDemoAssets.get('index.html');
        logicalPath = 'index.html';
      }
    } else {
      if (!store.cfg.appPreviewDir) {
        sendPlain(res, 404, 'App preview build is not mounted.');
        return;
      }
      const safeIndex = resolveSafeStaticFile(store.cfg.appPreviewDir, 'index.html');
      if (!safeIndex || !fs.existsSync(safeIndex)) {
        sendPlain(res, 404, 'App preview build is not mounted.');
        return;
      }
      filePath = resolveSafeStaticFile(store.cfg.appPreviewDir, sub);
      if (!filePath) {
        sendPlain(res, 404, 'Not found');
        return;
      }
      const exists = fs.existsSync(filePath);
      const isDir = exists && fs.statSync(filePath).isDirectory();
      if (!exists || isDir) {
        const cleanSub = sub.split('?')[0].replace(/^\/+|\/+$/g, '');
        const hasExt = Boolean(path.posix.extname(cleanSub));
        if (hasExt && !isDir) {
          sendPlain(res, 404, 'Not found');
          return;
        }
        filePath = resolveSafeStaticFile(store.cfg.appPreviewDir, 'index.html');
        if (!filePath || !fs.existsSync(filePath)) {
          sendPlain(res, 404, 'Not found');
          return;
        }
      }
      logicalPath = filePath;
    }
    const ext = path.extname(logicalPath || filePath).toLowerCase();
    const isAssets = sub.startsWith('assets/');
    if (ext === '.html' && path.basename(logicalPath || filePath).toLowerCase() === 'index.html') {
      const mountPrefix = store.cfg.legacyRoutes
        ? `${basePath}${mountBase}`
        : `${basePath}/projects/${encodeURIComponent(store.cfg.id)}${mountBase}`;
      const rawHtml = fs.readFileSync(filePath, 'utf8');
      let rewritten = rawHtml.replace(
        /\b(src|href)="\/(assets\/[^"]+|config\.js|favicon\.[^"]+)"/g,
        `$1="${mountPrefix}/$2"`
      );
      if (!tokenLabEnabled) {
        rewritten = rewritten.replace(
          /<script\b[^>]*\bsrc=(["'])(?:[^"']*\/)?__thinrule\/pro-client\.js(?:\?[^"']*)?\1[^>]*>\s*<\/script>\s*/gi,
          ''
        );
      } else if (basePath) {
        rewritten = rewritten.replace(/\bsrc="\/__thinrule\/pro-client\.js"/g, `src="${basePath}/__thinrule/pro-client.js"`);
      }
      if (basePath) {
        rewritten = rewritten.replace(/\bsrc="\/__thinrule\/bridge\.js"/g, `src="${basePath}/__thinrule/bridge.js"`);
      }
      const buf = Buffer.from(rewritten, 'utf8');
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Type': MIME_TYPES['.html'],
        'Content-Length': buf.length,
        'Cache-Control': 'private, no-store, no-cache, must-revalidate',
        Pragma: 'no-cache',
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(buf);
      }
      return;
    }
    streamStaticFile(req, res, filePath, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      ...(isAssets
        ? { 'Cache-Control': 'private, max-age=300' }
        : { 'Cache-Control': 'private, no-store, no-cache, must-revalidate', Pragma: 'no-cache' }),
    }, { logicalPath });
  }

  function serveStorybook(req, res, store, sub) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendPlain(res, 405, 'Method Not Allowed');
      return;
    }
    const auth = ctx.authenticateWithLimit(req);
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
    if (!canAccessProject(store, auth.session)) {
      sendJson(res, 403, { ok: false, error: 'Forbidden' });
      return;
    }
    if (!store.cfg.storybookDir || !fs.existsSync(store.cfg.storybookDir)) {
      sendPlain(res, 404, 'Storybook static build is not mounted.');
      return;
    }
    const filePath = resolveSafeStaticFile(store.cfg.storybookDir, sub);
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const isCacheableAsset =
      sub.startsWith('assets/') ||
      sub.startsWith('sb-') ||
      ['.woff', '.woff2', '.ttf', '.svg', '.png', '.jpg', '.webp', '.ico'].includes(ext);
    streamStaticFile(req, res, filePath, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      ...(isCacheableAsset
        ? { 'Cache-Control': 'private, max-age=300' }
        : { 'Cache-Control': 'private, no-store, no-cache, must-revalidate', Pragma: 'no-cache' }),
    });
  }

  return { serveDevPreview, serveAppPreview, serveStorybook };
}

export { createPreviews };
