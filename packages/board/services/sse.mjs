import { safeSliceUtf16 } from '../http/body.mjs';

function createSse(ctx) {
  const {
    defaultProjectId, sanitizeTaskId, publicBaseUrl, isFreeEdition, getActiveTaskIdForStore,
    canAccessProject,
  } = ctx;

  const sseClients = new Set();
  const eventRing = [];
  ctx.eventSeq = 0;

  function emitBoardEvent(store, type, comment, extra = {}) {
    if (!store || !comment) return;
    ctx.eventSeq += 1;
    const id = `${Date.now()}-${ctx.eventSeq}`;
    const prefix = store.cfg.uidPrefix || 'TR';
    const uid = comment.uid || (Number(comment.number) > 0 ? `${prefix}-${comment.number}` : comment.id);
    const params = new URLSearchParams();
    if (store.cfg.id && store.cfg.id !== defaultProjectId) params.set('project', store.cfg.id);
    params.set('screen', comment.screenId || '');
    params.set('comment', uid);
    const evtTaskId = sanitizeTaskId(comment.taskId || 'default-task');
    const evt = {
      id,
      type,
      projectId: store.cfg.id,
      taskId: evtTaskId,
      threadUid: uid,
      commentId: comment.id,
      screenId: comment.screenId || '',
      status: comment.status || 'open',
      author: extra.author || comment.author || '',
      role: extra.role || comment.role || 'owner',
      text: safeSliceUtf16(String(extra.text ?? comment.text ?? ''), 800),
      url: `${publicBaseUrl}/?${params.toString()}`,
      createdAt: extra.createdAt || new Date().toISOString(),
    };
    eventRing.push({ seq: ctx.eventSeq, evt, store });
    if (eventRing.length > 200) eventRing.shift();
    if (isFreeEdition && evtTaskId !== getActiveTaskIdForStore(store)) return;
    const frame = `id: ${id}\nevent: ${type}\ndata: ${JSON.stringify(evt)}\n\n`;
    for (const client of sseClients) {
      if (client.projectFilter && client.projectFilter !== store.cfg.id) continue;
      if (!canAccessProject(store, client.session)) continue;
      try {
        client.res.write(frame);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  return { sseClients, eventRing, emitBoardEvent };
}

export { createSse };
