import { THREAD_SUMMARY_MIN_MESSAGES } from '../../server/constants.mjs';
import crypto from 'node:crypto';

function createMerge(ctx) {
  const { formatStoreCommentUid, scheduleThreadSummary } = ctx;

  async function mergeThreadsInStore(store, sourceComment, targetComment, { author = 'Owner', role = 'owner', reason = '' } = {}) {
    if (!store || !sourceComment || !targetComment) {
      throw Object.assign(new Error('Source and target comments are required'), { statusCode: 400 });
    }
    if (sourceComment.id === targetComment.id) {
      throw Object.assign(new Error('Cannot merge a thread into itself'), { statusCode: 400 });
    }
    if (sourceComment.mergedInto) {
      throw Object.assign(
        new Error(`Source thread is already merged into ${sourceComment.mergedInto.uid || sourceComment.mergedInto.id}`),
        { statusCode: 409, code: 'ALREADY_MERGED' }
      );
    }
    if (targetComment.status === 'resolved') {
      throw Object.assign(new Error('Target thread is already resolved; reopen it or pick an open thread'), { statusCode: 400 });
    }
    const now = new Date().toISOString();
    const sourceUid = formatStoreCommentUid(store, sourceComment);
    const targetUid = formatStoreCommentUid(store, targetComment);
    const sourceCanonSid = store.resolveCanonicalScreenId(sourceComment.screenId) || sourceComment.screenId;
    const targetCanonSid = store.resolveCanonicalScreenId(targetComment.screenId) || targetComment.screenId;
    const sourceSc = (store.state.screens || []).find((s) => s.id === sourceCanonSid);
    const targetSc = (store.state.screens || []).find((s) => s.id === targetCanonSid);
    const sourceScreenTitle = String(sourceSc?.title || sourceCanonSid).replaceAll('\u2014', '-');
    const targetScreenTitle = String(targetSc?.title || targetCanonSid).replaceAll('\u2014', '-');
    const cleanReason = String(reason || '').replaceAll('\u2014', '-').replace(/\s+/g, ' ').trim().slice(0, 240);

    const compact = (s, maxLen = 220) =>
      String(s || '')
        .replaceAll('\u2014', '-')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);

    const ownerNotes = [];
    if (sourceComment.role === 'owner') {
      const rootSnippet = compact(sourceComment.cleanText || sourceComment.text, 240);
      if (rootSnippet) ownerNotes.push(`Original request: ${rootSnippet}`);
    }
    const sourceReplies = Array.isArray(sourceComment.replies) ? sourceComment.replies : [];
    const ownerReplies = sourceReplies.filter((r) => r && r.role === 'owner').slice(-3);
    for (const r of ownerReplies) {
      const snip = compact(r.cleanText || r.text, 200);
      if (snip) ownerNotes.push(`Owner follow-up: ${snip}`);
    }
    if (ownerNotes.length === 0) {
      const fallbackSnippet = compact(sourceComment.threadSummary?.goal || sourceComment.cleanText || sourceComment.text, 240);
      if (fallbackSnippet) ownerNotes.push(`Context: ${fallbackSnippet}`);
    }

    const mergedLines = [
      `Merged duplicate ${sourceUid} (screen "${sourceScreenTitle}")${cleanReason ? `: ${cleanReason}` : ''}.`,
      ...ownerNotes.map((line) => `- ${line}`),
    ];

    const beforeSnapshot = store.snapshotMutableState();
    if (!Array.isArray(targetComment.replies)) targetComment.replies = [];
    targetComment.replies.push({
      id: `rpl_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      text: mergedLines.join('\n').slice(0, 4000),
      author,
      role,
      createdAt: now,
      mergedFrom: {
        id: sourceComment.id,
        uid: sourceUid,
        screenId: sourceCanonSid,
        title: compact(sourceComment.title || '', 120),
      },
    });

    // Reparent any subthreads attached to sourceComment onto targetComment
    let reparentedCount = 0;
    for (const ch of store.state.comments || []) {
      if (ch && ch.parentCommentId === sourceComment.id && ch.id !== targetComment.id) {
        ch.parentCommentId = targetComment.id;
        ch.updatedAt = now;
        reparentedCount += 1;
      }
    }

    if (!Array.isArray(sourceComment.replies)) sourceComment.replies = [];
    sourceComment.replies.push({
      id: `rpl_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      text: `Merged into ${targetUid} (screen "${targetScreenTitle}").${cleanReason ? ` Reason: ${cleanReason}.` : ''} Continue discussion in ${targetUid}.`,
      author,
      role,
      createdAt: now,
    });
    sourceComment.status = 'resolved';
    sourceComment.resolvedBy = author;
    sourceComment.resolvedAt = now;
    sourceComment.mergedInto = {
      id: targetComment.id,
      uid: targetUid,
      screenId: targetCanonSid,
      mergedAt: now,
    };
    sourceComment.updatedAt = now;
    targetComment.updatedAt = now;

    // Remove pair from duplicateSignals on both threads
    if (Array.isArray(sourceComment.duplicateSignals)) {
      sourceComment.duplicateSignals = sourceComment.duplicateSignals.filter((x) => x && x.commentId !== targetComment.id);
    }
    if (Array.isArray(targetComment.duplicateSignals)) {
      targetComment.duplicateSignals = targetComment.duplicateSignals.filter((x) => x && x.commentId !== sourceComment.id);
    }

    // Reparent active dynamic variant groups from source thread to target thread
    if (Array.isArray(store.state.dynamicVariantGroups)) {
      for (const dg of store.state.dynamicVariantGroups) {
        if (dg && dg.threadId === sourceComment.id) {
          dg.threadId = targetComment.id;
          dg.updatedAt = now;
        }
      }
    }

    store.syncScreenLifecycleFromComments(sourceCanonSid, author, role, now);
    store.syncScreenLifecycleFromComments(targetCanonSid, author, role, now);
    await store.persistOrRevert(beforeSnapshot);
    if (1 + targetComment.replies.length >= THREAD_SUMMARY_MIN_MESSAGES) {
      scheduleThreadSummary(store, targetComment.id, { force: true });
    }
    ctx.emitBoardEvent(store, 'thread.merged', targetComment, {
      author,
      role,
      sourceId: sourceComment.id,
      sourceUid,
      targetUid,
      createdAt: now,
    });
    return { sourceComment, targetComment, sourceUid, targetUid, reparentedCount };
  }

  return { mergeThreadsInStore };
}

export { createMerge };
