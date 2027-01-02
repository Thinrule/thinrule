import * as FREE_EDITION from '../editions/free.mjs';
import { readJsonBody } from '../http/body.mjs';
import { sendJson, sendPlain } from '../http/responses.mjs';
import { streamStaticFile } from '../http/static.mjs';
import { SECURITY_HEADERS } from '../server/constants.mjs';
import fs from 'node:fs';
import path from 'node:path';

async function handleChecks(ctx, { req, pathname, res, queryProject, session, urlObj }) {
  const {
    resolveAuthorizedProjectStore, getLatestProjectChecks, isFreeEdition, resolveChecksTargetAndRoutes,
    isLoopbackUrlString, executeProjectChecks, getProjectChecksDir,
  } = ctx;

  if (req.method === 'GET' && pathname === '/api/checks/latest') {
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const includeA11y = urlObj.searchParams.get('includeA11y') === '1';
    const includeCraft = urlObj.searchParams.get('includeCraft') === '1';
    const includeTypography = urlObj.searchParams.get('includeTypography') !== '0';
    const payload = getLatestProjectChecks(store, { includeA11y, includeCraft, includeTypography });
    sendJson(res, 200, { ok: true, ...payload });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/checks/run') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Running Thinrule Checks is available to the board owner only' });
      return;
    }
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const body = await readJsonBody(req);
    if (isFreeEdition) {
      try {
        const rawWidth = Math.round(Number(body?.width || 1440));
        const rawHeight = Math.round(Number(body?.height || 900));
        const width = Number.isFinite(rawWidth) ? Math.max(320, Math.min(2560, rawWidth)) : 1440;
        const height = Number.isFinite(rawHeight) ? Math.max(480, Math.min(2000, rawHeight)) : 900;
        let targetUrl = typeof body?.url === 'string' ? body.url.trim() : '';
        if (!targetUrl) {
          const reqScreenId = typeof body?.screenId === 'string' ? body.screenId.trim() : '';
          const reqRoute = typeof body?.route === 'string' ? body.route.trim() : '';
          const productScreens = (store?.state?.screens || []).filter(
            (sc) => sc && sc.bucket !== 'storybook' && sc.liveSource !== 'storybook' && sc.chapterId !== 'ch-storybook-ui'
          );
          const matchedScreen =
            (reqScreenId ? productScreens.find((sc) => sc.id === reqScreenId) : null) ||
            (reqRoute
              ? productScreens.find(
                  (sc) =>
                    String(sc.route || '').trim() === reqRoute ||
                    String(sc.liveAppUrl || '').trim() === reqRoute
                )
              : null) ||
            (!reqRoute ? productScreens[0] || null : null);
          if (matchedScreen) {
            const rawLive = String(matchedScreen.liveAppUrl || '').trim();
            if (/^https?:\/\//i.test(rawLive)) {
              targetUrl = rawLive;
            } else if (rawLive.startsWith('./') && ctx.activeBoardOrigin) {
              targetUrl = `${ctx.activeBoardOrigin}/${rawLive.slice(2)}`;
            } else if (store.proxyOrigin && (rawLive.startsWith('/') || String(matchedScreen.route || '').trim().startsWith('/'))) {
              const p = rawLive.startsWith('/') ? rawLive : String(matchedScreen.route || '').trim();
              targetUrl = `${store.proxyOrigin}${p}`;
            } else if (!store?.cfg?.upstreamUrl && ctx.activeBoardOrigin && rawLive.startsWith('/')) {
              targetUrl = `${ctx.activeBoardOrigin}${rawLive}`;
            }
          }
        }
        if (!targetUrl) {
          const { baseUrl, routes } = resolveChecksTargetAndRoutes(store, {
            baseUrl: body?.baseUrl,
            routes: body?.route ? [String(body.route)] : undefined,
          });
          const routePath = routes[0]?.path || '/';
          targetUrl = new URL(routePath, `${baseUrl.replace(/\/+$/, '')}/`).toString();
        }
        const configuredUpstream = String(store?.cfg?.upstreamUrl || '').trim();
        const matchesUpstream =
          configuredUpstream &&
          (() => {
            try {
              return new URL(targetUrl).origin === new URL(configuredUpstream).origin;
            } catch {
              return false;
            }
          })();
        if (!isLoopbackUrlString(targetUrl) && !matchesUpstream) {
          sendJson(res, 400, {
            ok: false,
            error: 'Free checks URL must be a loopback address or match the configured project upstreamUrl.',
          });
          return;
        }
        const targetOrigin = new URL(targetUrl).origin;
        const allowedOrigins = [targetOrigin];
        for (const cand of [configuredUpstream, ctx.activeBoardOrigin, store?.proxyOrigin]) {
          if (!cand) continue;
          try {
            allowedOrigins.push(new URL(cand).origin);
          } catch {
            /* ignore invalid origin */
          }
        }
        const result = await FREE_EDITION.runEditionChecks({
          url: targetUrl,
          width,
          height,
          allowedOrigins: [...new Set(allowedOrigins)],
        });
        sendJson(res, 200, { ok: Boolean(result.ok), ...result });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err?.message || 'Could not run Thinrule Free Checks' });
      }
      return;
    }
    try {
      const result = await executeProjectChecks(store, {
        baseUrl: body?.baseUrl,
        routes: body?.routes,
        viewports: body?.viewports,
        includeA11y: body?.includeA11y !== false,
        includeCraft: body?.includeCraft !== false,
        ...(body?.packs !== undefined ? { packs: body.packs } : {}),
        ...(Array.isArray(body?.criticalSelectors) ? { criticalSelectors: body.criticalSelectors } : {}),
        ...(Array.isArray(body?.criticalTexts) ? { criticalTexts: body.criticalTexts } : {}),
        includeA11yHandoff: Boolean(body?.includeA11yHandoff),
        includeCraftHandoff: Boolean(body?.includeCraftHandoff),
        captureEvidence: body?.captureEvidence !== false,
        verify: Boolean(body?.verify),
        baselineRunId: body?.baselineRunId ? String(body.baselineRunId) : '',
        initLocalStorage: body?.initLocalStorage || null,
      });
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Could not run Thinrule Checks' });
    }
    return;
  }

  if (req.method === 'GET' && pathname === '/api/checks/handoff') {
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const includeA11y = urlObj.searchParams.get('includeA11y') === '1';
    const includeCraft = urlObj.searchParams.get('includeCraft') === '1';
    const includeTypography = urlObj.searchParams.get('includeTypography') !== '0';
    const latest = getLatestProjectChecks(store, { includeA11y, includeCraft, includeTypography });
    if (!latest.hasRun) {
      sendJson(res, 404, { ok: false, status: 'NOT_RUN', error: 'No checks run found yet. Run checks first.' });
      return;
    }
    const buf = Buffer.from(latest.handoffMarkdown || '', 'utf8');
    res.writeHead(200, {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Length': String(buf.length),
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
    });
    res.end(buf);
    return;
  }

  if (req.method === 'GET' && pathname.startsWith('/api/checks/evidence/')) {
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const restPath = pathname.slice('/api/checks/evidence/'.length);
    const parts = restPath.split('/').filter(Boolean);
    if (parts.length !== 2) {
      sendJson(res, 400, { ok: false, error: 'Invalid evidence path' });
      return;
    }
    let runId = '';
    let fileName = '';
    try {
      runId = decodeURIComponent(parts[0]);
      fileName = decodeURIComponent(parts[1]);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Malformed evidence path' });
      return;
    }
    if (
      !/^[a-zA-Z0-9_-]{1,80}$/.test(runId) ||
      path.basename(fileName) !== fileName ||
      !/^[a-zA-Z0-9._-]+\.png$/i.test(fileName)
    ) {
      sendJson(res, 400, { ok: false, error: 'Invalid evidence identifier' });
      return;
    }
    const checksDir = getProjectChecksDir(store);
    const evidenceRoot = path.resolve(checksDir, 'evidence', runId);
    const targetFile = path.resolve(evidenceRoot, fileName);
    if (!targetFile.startsWith(`${evidenceRoot}${path.sep}`) || !fs.existsSync(targetFile) || !fs.statSync(targetFile).isFile()) {
      sendPlain(res, 404, 'Evidence not found');
      return;
    }
    streamStaticFile(req, res, targetFile, {
      'Content-Type': 'image/png',
      'Cache-Control': 'private, max-age=300',
    });
    return;
  }
  return false;
}

export { handleChecks };
