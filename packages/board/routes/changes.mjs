import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';
import { extractReplyBeforeAfterShotUrls } from '../services/capture/reply-shots.mjs';
import crypto from 'node:crypto';

async function handleChanges(ctx, { req, pathname, res, queryProject, session, urlObj }) {
  const { resolveAuthorizedProjectStore, emitBoardEvent } = ctx;

  if (req.method === 'GET' && pathname === '/api/changes') {
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const q = String(urlObj.searchParams.get('q') || '').trim().toLowerCase();
    const scope = String(urlObj.searchParams.get('scope') || 'all').trim().toLowerCase();
    const screenFilter = String(urlObj.searchParams.get('screenId') || '').trim();
    const limit = Math.max(1, Math.min(2000, Number(urlObj.searchParams.get('limit') || 80)));
    let items = Array.isArray(store.state.changeLedger) ? [...store.state.changeLedger].reverse() : [];
    if (scope === 'screen' && screenFilter) {
      const canon = store.resolveCanonicalScreenId(screenFilter) || screenFilter;
      items = items.filter(
        (x) =>
          x.screenId === canon ||
          (Array.isArray(x.affectedScreens) && x.affectedScreens.some((s) => s.screenId === canon))
      );
    } else if (scope === 'storybook') {
      items = items.filter(
        (x) => x.kind === 'storybook' || x.kind === 'promote' || (Array.isArray(x.components) && x.components.length > 0)
      );
    }
    if (q) {
      items = items.filter((x) => {
        const hay = [
          x.uid, x.commentUid, x.title, x.screenTitle, x.screenId,
          x.where, x.whatWas, x.whatChanged, x.why, x.author, x.appHeadSha,
          ...(Array.isArray(x.components) ? x.components : []),
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });
    }
    const total = items.length;
    // Attachments may arrive after the entry was recorded.
    items = items.slice(0, limit).map(entry => {
      if (!entry.replyId || (entry.beforeShotUrl && entry.afterShotUrl)) return entry;
      const comment = store.findComment(entry.commentId);
      const reply = comment?.replies?.find(r => r.id === entry.replyId);
      if (!reply) return entry;
      const shots = extractReplyBeforeAfterShotUrls(comment, reply);
      return {
        ...entry,
        beforeShotUrl: entry.beforeShotUrl || shots.beforeShotUrl,
        afterShotUrl: entry.afterShotUrl || shots.afterShotUrl,
      };
    });
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      total,
      changes: items,
    });
    return;
  }

  const linkedChangesMatch = pathname.match(/^\/api\/comments\/([^/]+)\/linked-changes$/);
  if (req.method === 'POST' && linkedChangesMatch) {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Only owner can link changes to comments' });
      return;
    }
    const cid = decodeURIComponent(linkedChangesMatch[1]);
    const body = await readJsonBody(req);
    const reqProject = queryProject || (typeof body?.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const comment = (store.state.comments || []).find(
      (c) => c && (c.id === cid || String(c.uid || '').toUpperCase() === cid.toUpperCase())
    );
    if (!comment) {
      sendJson(res, 404, { ok: false, error: 'Comment not found' });
      return;
    }
    const changeRef = String(body?.changeId || body?.changeUid || '').trim();
    const action = String(body?.action || 'link').trim().toLowerCase() === 'unlink' ? 'unlink' : 'link';
    const ledger = Array.isArray(store.state.changeLedger) ? store.state.changeLedger : [];
    const entry = ledger.find(
      (x) => x && (x.id === changeRef || String(x.uid || '').toUpperCase() === changeRef.toUpperCase())
    );
    if (!entry) {
      sendJson(res, 404, { ok: false, error: `Change entry not found: ${changeRef}` });
      return;
    }
    const cuid = comment.uid || `${store.cfg.uidPrefix || 'TR'}-${comment.seq || comment.number || 0}`;
    const beforeSnapshot = store.snapshotMutableState();
    if (!Array.isArray(entry.linkedCommentIds)) entry.linkedCommentIds = [];
    if (!Array.isArray(entry.linkedCommentUids)) entry.linkedCommentUids = [];
    if (action === 'link') {
      if (entry.commentId !== comment.id && !entry.linkedCommentIds.includes(comment.id)) {
        entry.linkedCommentIds.push(comment.id);
      }
      if (entry.commentUid !== cuid && !entry.linkedCommentUids.includes(cuid)) {
        entry.linkedCommentUids.push(cuid);
      }
    } else {
      entry.linkedCommentIds = entry.linkedCommentIds.filter((id) => id !== comment.id);
      entry.linkedCommentUids = entry.linkedCommentUids.filter(
        (u) => String(u).toUpperCase() !== cuid.toUpperCase()
      );
    }
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      commentId: comment.id,
      commentUid: cuid,
      action,
      changeEntry: entry,
    });
    return;
  }

  const rollbackChangeMatch = pathname.match(/^\/api\/changes\/([^/]+)\/rollback$/);
  if (req.method === 'POST' && rollbackChangeMatch) {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Only the board owner can trigger a rollback task' });
      return;
    }
    const changeRef = decodeURIComponent(rollbackChangeMatch[1]);
    const body = await readJsonBody(req);
    const reqProject = queryProject || (typeof body?.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const ledger = Array.isArray(store.state.changeLedger) ? store.state.changeLedger : [];
    const entry = ledger.find(
      (x) => x && (x.id === changeRef || String(x.uid || '').toLowerCase() === changeRef.toLowerCase())
    );
    if (!entry) {
      sendJson(res, 404, { ok: false, error: `Change entry not found: ${changeRef}` });
      return;
    }
    const note = typeof body?.note === 'string' ? body.note.replace(/\u2014/g, '-').trim().slice(0, 600) : '';
    const screenId = store.resolveCanonicalScreenId(entry.screenId) || entry.screenId;
    const author = session.author || 'Owner';
    const role = session.role || 'owner';
    const now = new Date().toISOString();
    const { seq, uid } = store.nextCommentUid();
    const existingForScreen = store.state.comments.filter(
      (c) => store.resolveCanonicalScreenId(c.screenId) === screenId
    );
    const nextNum = existingForScreen.reduce((m, c) => Math.max(m, Number(c.number || 0)), 0) + 1;
    const lines = [
      `Rollback ${entry.uid} (${entry.commentUid || 'history'}): restore "${entry.screenTitle || screenId}" to the state BEFORE this change.`,
      '',
      entry.whatWas ? `Target state to restore (Before): ${entry.whatWas}` : '',
      entry.whatChanged ? `Change to undo (After): ${entry.whatChanged}` : '',
      entry.appHeadSha
        ? `Build commit at change time: ${entry.appHeadSha}${entry.releaseId ? ` (release ${entry.releaseId})` : ''}`
        : '',
      Array.isArray(entry.components) && entry.components.length > 0
        ? `Components / Storybook to restore: ${entry.components.join(', ')}`
        : '',
      note ? `Owner rollback note: ${note}` : '',
      '',
      'Restore the previous behavior cleanly, sync Storybook if shared components were reverted, and attach paired Before / After evidence.',
    ].filter(Boolean);
    const comment = {
      id: `cmt_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      seq,
      uid,
      number: nextNum,
      screenId,
      pinX: 50,
      pinY: 16,
      pinW: 0,
      pinH: 0,
      componentKey: `${screenId}:frame`,
      title: `Rollback ${entry.uid}: ${entry.title}`.slice(0, 110),
      rollbackOfChangeId: entry.id,
      rollbackOfChangeUid: entry.uid,
      text: lines.join('\n'),
      author,
      role,
      bucket: 'live',
      status: 'in_progress',
      replies: [],
      createdAt: now,
      updatedAt: now,
      resolvedBy: null,
      resolvedAt: null,
    };
    const beforeSnapshot = store.snapshotMutableState();
    store.state.comments.push(comment);
    entry.rolledBackBy = { commentId: comment.id, commentUid: uid, at: now, author };
    const synced = store.syncScreenLifecycleFromComments(screenId, author, role, now);
    await store.persistOrRevert(beforeSnapshot);
    emitBoardEvent(store, 'thread.created', comment, { author, role, text: comment.text, createdAt: now });
    sendJson(res, 201, {
      ok: true,
      projectId: store.cfg.id,
      comment,
      changeEntry: entry,
      screenId,
      lifecycleStatus: synced?.lifecycleStatus || null,
      verdictRevoked: Boolean(synced?.verdictRevoked),
    });
    return;
  }
  return false;
}

export { handleChanges };
