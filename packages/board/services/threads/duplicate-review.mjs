function createDuplicateReview(ctx) {
  const { isAiDistillEnabled, isPairDismissed, formatStoreCommentUid, callConfiguredAiJson } = ctx;

  async function detectActiveDuplicatesWithLlm(store, comment) {
    if (!isAiDistillEnabled() || !comment || comment.bucket === 'claude-archive' || comment.status === 'resolved' || comment.parentCommentId) {
      return [];
    }
    const comments = Array.isArray(store.state?.comments) ? store.state.comments : [];
    const activeOthers = comments
      .filter(
        (c) =>
          c &&
          c.id !== comment.id &&
          c.bucket !== 'claude-archive' &&
          c.status !== 'resolved' &&
          !c.parentCommentId &&
          !isPairDismissed(comment, c)
      )
      .sort((a, b) => Number(b.seq || b.number || 0) - Number(a.seq || a.number || 0))
      .slice(0, 50);
    if (activeOthers.length === 0) return [];

    const uidMap = new Map();
    const idMap = new Map();
    const indexLines = activeOthers.map((c) => {
      const uid = formatStoreCommentUid(store, c);
      uidMap.set(uid.toUpperCase(), c);
      idMap.set(c.id, c);
      const title = String(c.title || '').replace(/\s+/g, ' ').trim().slice(0, 75);
      const snippet = String(c.threadSummary?.goal || c.cleanText || c.text || '').replace(/\s+/g, ' ').trim().slice(0, 170);
      return `${uid} (${c.id}) | ${c.status || 'open'} | ${c.screenId} | ${title || '-'} | ${snippet}`;
    });

    const newUid = formatStoreCommentUid(store, comment);
    const newBody = String(comment.threadSummary?.goal || comment.cleanText || comment.text || '').trim().slice(0, 1200);
    const sysPrompt = [
      'You are a product editor on Thinrule. Find clear DUPLICATES of the new thread among other OPEN threads that should be merged.',
      'Strict bar:',
      '- Return a thread in duplicates ONLY when it describes the exact same bug, UI task, or A/B choice (even on a neighboring screen).',
      '- Do NOT flag separate tasks on the same screen or loosely related feedback.',
      '- Match the language of the thread (default English).',
      'Return strictly one JSON object with no commentary:',
      '{"duplicates": [{"uid": "TR-14", "reason": "1 short phrase explaining why it is a duplicate", "confidence": "high"|"medium"}]}',
    ].join('\n');
    const userPrompt = [
      `Candidate thread: ${newUid} | screenId=${comment.screenId} | title=${comment.title || '-'}`,
      `Text:\n${newBody}`,
      '',
      `Other open threads (${activeOthers.length}):`,
      ...indexLines,
    ].join('\n');

    const finalizeDup = (parsed) => {
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.duplicates)) return [];
      const out = [];
      const seen = new Set();
      const now = new Date().toISOString();
      for (const item of parsed.duplicates) {
        if (!item || typeof item !== 'object') continue;
        const rawUid = String(item.uid || item.commentId || '').trim();
        const target = uidMap.get(rawUid.toUpperCase()) || idMap.get(rawUid);
        if (!target || seen.has(target.id)) continue;
        const reason = String(item.reason || '').replaceAll('\u2014', '-').replace(/\s+/g, ' ').trim().slice(0, 180);
        if (!reason) continue;
        seen.add(target.id);
        out.push({
          commentId: target.id,
          reason,
          confidence: item.confidence === 'high' ? 'high' : 'medium',
          source: 'ai',
          detectedAt: now,
        });
        if (out.length >= 3) break;
      }
      return out;
    };

    const callRes = await callConfiguredAiJson({ sysPrompt, userPrompt, maxTokens: 420, timeoutMs: 20000 });
    return callRes ? finalizeDup(callRes.parsed) : [];
  }

  const inFlightDupChecks = new Set();

  function scheduleActiveDuplicateCheck(store, commentId) {
    if (!isAiDistillEnabled()) return;
    const key = `${store.cfg.id}:${commentId}`;
    if (inFlightDupChecks.has(key)) return;
    inFlightDupChecks.add(key);
    setImmediate(async () => {
      try {
        const c = store.state.comments.find((x) => x && x.id === commentId);
        if (!c || c.bucket === 'claude-archive' || c.status === 'resolved' || c.parentCommentId) return;
        const hits = await detectActiveDuplicatesWithLlm(store, c);
        if (!hits || hits.length === 0) return;
        const liveC = store.state.comments.find((x) => x && x.id === commentId);
        if (!liveC || liveC.status === 'resolved') return;
        const now = new Date().toISOString();
        const existing = Array.isArray(liveC.duplicateSignals) ? liveC.duplicateSignals.slice() : [];
        let changed = false;
        for (const h of hits) {
          const other = store.state.comments.find((x) => x && x.id === h.commentId);
          if (!other || other.status === 'resolved' || isPairDismissed(liveC, other)) continue;
          if (!existing.some((x) => x && x.commentId === h.commentId)) {
            existing.push(h);
            changed = true;
          }
          const otherSigs = Array.isArray(other.duplicateSignals) ? other.duplicateSignals.slice() : [];
          if (!otherSigs.some((x) => x && x.commentId === liveC.id)) {
            otherSigs.push({
              commentId: liveC.id,
              reason: h.reason,
              confidence: h.confidence,
              source: 'ai',
              detectedAt: now,
            });
            other.duplicateSignals = otherSigs.slice(0, 4);
            other.updatedAt = now;
            changed = true;
          }
        }
        if (changed) {
          liveC.duplicateSignals = existing.slice(0, 4);
          liveC.updatedAt = now;
          await store.persistState();
        }
      } catch {
        // never crash background duplicate check
      } finally {
        inFlightDupChecks.delete(key);
      }
    });
  }

  return { scheduleActiveDuplicateCheck };
}

export { createDuplicateReview };
