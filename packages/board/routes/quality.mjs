import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';
import { SECURITY_HEADERS } from '../server/constants.mjs';

async function handleQuality(ctx, { req, pathname, res, queryProject, session, urlObj }) {
  const {
    resolveAuthorizedProjectStore, getRequestOrigin, defaultProjectId, buildQualityReportForStore,
    readReleaseInfo, buildProjectQualityPayload,
  } = ctx;

  if (req.method === 'GET' && pathname === '/api/quality-report') {
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const format = String(urlObj.searchParams.get('format') || 'json').trim().toLowerCase();
    const captureSnapshot = urlObj.searchParams.get('snapshot') === '1' && session.role === 'owner';
    const note = String(urlObj.searchParams.get('note') || 'Report snapshot').trim();
    const origin = getRequestOrigin(req);
    const boardUrl =
      store.cfg.id === defaultProjectId
        ? `${origin}/`
        : `${origin}/?project=${encodeURIComponent(store.cfg.id)}`;
    const report = buildQualityReportForStore(store, { captureSnapshot, note, baseUrl: boardUrl });
    if (format === 'md' || format === 'markdown') {
      const buf = Buffer.from(report.markdown, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Length': String(buf.length),
        'Cache-Control': 'no-store',
        ...SECURITY_HEADERS,
      });
      res.end(buf);
      return;
    }
    sendJson(res, 200, { ok: true, report });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/quality-snapshots') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Recording quality snapshots is available to the board owner only' });
      return;
    }
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const body = await readJsonBody(req);
    const note = String(body?.note || 'Manual snapshot').replace(/\u2014/g, '-').trim().slice(0, 120);
    const { release } = readReleaseInfo();
    const built = buildProjectQualityPayload(store, release);
    const beforeSnapshot = store.snapshotMutableState();
    const snapshot = store.recordQualitySnapshot(built.qualityScore, { note, force: true });
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 201, {
      ok: true,
      snapshot,
      qualityScore: { ...built.qualityScore, history: (store.state.qualitySnapshots || []).slice(0, 8) },
    });
    return;
  }
  return false;
}

export { handleQuality };
