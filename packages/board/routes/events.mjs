import { SECURITY_HEADERS } from '../server/constants.mjs';

async function handleEvents(ctx, { req, pathname, urlObj, res, session }) {
  const { eventRing, canAccessProject, isFreeEdition, getActiveTaskIdForStore, sseClients } = ctx;

  if (req.method === 'GET' && pathname === '/api/events') {
    const projectFilter = (urlObj.searchParams.get('project') || '').trim();
    const lastEventId = String(req.headers['last-event-id'] || urlObj.searchParams.get('lastEventId') || '').trim();
    const sinceSeqRaw = urlObj.searchParams.get('sinceSeq');
    const sinceSeq =
      sinceSeqRaw !== null && sinceSeqRaw !== '' && Number.isFinite(Number(sinceSeqRaw))
        ? Math.max(0, Math.floor(Number(sinceSeqRaw)))
        : null;
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(`: connected\n\n`);
    if (lastEventId) {
      const idx = eventRing.findIndex((item) => item.evt.id === lastEventId);
      if (idx >= 0) {
        for (const item of eventRing.slice(idx + 1)) {
          if (projectFilter && projectFilter !== item.evt.projectId) continue;
          if (!canAccessProject(item.store, session)) continue;
          if (isFreeEdition && item.evt.taskId && item.evt.taskId !== getActiveTaskIdForStore(item.store)) continue;
          res.write(`id: ${item.evt.id}\nevent: ${item.evt.type}\ndata: ${JSON.stringify(item.evt)}\n\n`);
        }
      }
    } else if (sinceSeq !== null) {
      for (const item of eventRing) {
        if (Number(item.seq || 0) <= sinceSeq) continue;
        if (projectFilter && projectFilter !== item.evt.projectId) continue;
        if (!canAccessProject(item.store, session)) continue;
        if (isFreeEdition && item.evt.taskId && item.evt.taskId !== getActiveTaskIdForStore(item.store)) continue;
        res.write(`id: ${item.evt.id}\nevent: ${item.evt.type}\ndata: ${JSON.stringify(item.evt)}\n\n`);
      }
    }
    const client = { res, session, projectFilter, hb: null };
    sseClients.add(client);
    const hb = setInterval(() => {
      try {
        res.write(`: keepalive ${Date.now()}\n\n`);
      } catch {
        clearInterval(hb);
        sseClients.delete(client);
      }
    }, 25000);
    client.hb = hb;
    req.on('close', () => {
      clearInterval(hb);
      sseClients.delete(client);
    });
    return;
  }
  return false;
}

export { handleEvents };
