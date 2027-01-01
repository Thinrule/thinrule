import { sendPlain, sendJson } from '../../http/responses.mjs';
import { resolveSafeStaticFile, streamStaticFile } from '../../http/static.mjs';
import { ALLOWED_SHOT_EXTS, MIME_TYPES } from '../../server/constants.mjs';
import { sanitizeShotFileName } from '../../server/edition.mjs';
import fs from 'node:fs';
import path from 'node:path';

function createShots(ctx) {
  const { canAccessProject } = ctx;

  function appendShotCacheBuster(rawUrl, shotsDir) {
    if (!rawUrl || typeof rawUrl !== 'string' || !shotsDir) return rawUrl;
    const hashIdx = rawUrl.indexOf('#');
    const hashPart = hashIdx >= 0 ? rawUrl.slice(hashIdx) : '';
    const beforeHash = hashIdx >= 0 ? rawUrl.slice(0, hashIdx) : rawUrl;
    const qIdx = beforeHash.indexOf('?');
    const pathPart = qIdx >= 0 ? beforeHash.slice(0, qIdx) : beforeHash;
    const queryPart = qIdx >= 0 ? beforeHash.slice(qIdx + 1) : '';
    const m = pathPart.match(/(?:^|\/)shots\/(.+)$/);
    if (!m || !m[1]) return rawUrl;
    const resolved = resolveSafeStaticFile(shotsDir, m[1]);
    if (!resolved) return rawUrl;
    let stat;
    try {
      stat = fs.statSync(resolved);
    } catch {
      return rawUrl;
    }
    if (!stat.isFile()) return rawUrl;
    const v = String(Math.floor(stat.mtimeMs));
    const params = new URLSearchParams(queryPart);
    params.set('v', v);
    const qs = params.toString();
    return `${pathPart}${qs ? `?${qs}` : ''}${hashPart}`;
  }

  function decorateScreensWithShotVersions(screens, store) {
    if (!Array.isArray(screens) || !store?.cfg?.shotsDir) return screens;
    const shotsDir = store.cfg.shotsDir;
    if (!fs.existsSync(shotsDir)) return screens;
    const shotPrefix = store.cfg.legacyRoutes
      ? './shots'
      : `./projects/${encodeURIComponent(store.cfg.id)}/shots`;
    return screens.map((sc) => {
      if (!sc || typeof sc !== 'object') return sc;
      let nextShotUrl = sc.shotUrl ? appendShotCacheBuster(sc.shotUrl, shotsDir) : sc.shotUrl;
      if (!nextShotUrl && sc.id && sc.bucket !== 'storybook' && sc.liveSource !== 'storybook' && sc.chapterId !== 'ch-storybook-ui') {
        const autoFile = sanitizeShotFileName(sc.id);
        const autoPath = resolveSafeStaticFile(shotsDir, autoFile);
        if (autoPath) {
          try {
            const st = fs.statSync(autoPath);
            if (st.isFile() && st.size >= 256) {
              nextShotUrl = `${shotPrefix}/${encodeURIComponent(autoFile)}?v=${Math.floor(st.mtimeMs)}`;
            }
          } catch {
            /* ignore missing auto shot */
          }
        }
      }
      let nextPresets = sc.presets;
      let presetsChanged = false;
      if (Array.isArray(sc.presets) && sc.presets.length > 0) {
        nextPresets = sc.presets.map((pr) => {
          if (!pr || typeof pr !== 'object' || !pr.shotUrl) return pr;
          const buster = appendShotCacheBuster(pr.shotUrl, shotsDir);
          if (buster === pr.shotUrl) return pr;
          presetsChanged = true;
          return { ...pr, shotUrl: buster };
        });
      }
      if (nextShotUrl === sc.shotUrl && !presetsChanged) return sc;
      return {
        ...sc,
        ...(nextShotUrl !== undefined ? { shotUrl: nextShotUrl } : {}),
        ...(presetsChanged ? { presets: nextPresets } : {}),
      };
    });
  }

  function serveShots(req, res, store, sub) {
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
    if (!store.hasShots) {
      sendPlain(res, 404, 'Shots directory is not mounted.');
      return;
    }
    if (!sub) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    const filePath = resolveSafeStaticFile(store.cfg.shotsDir, sub);
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    if (!ALLOWED_SHOT_EXTS.includes(ext)) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    streamStaticFile(req, res, filePath, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'private, max-age=600',
    });
  }

  return { decorateScreensWithShotVersions, serveShots };
}

export { createShots };
