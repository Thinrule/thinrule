function createRecurrence(ctx) {
  const { isAiDistillEnabled, distillOwnerMessage, buildThreadDistillContext, callConfiguredAiJson } = ctx;

  function sanitizeAgentRelated(store, commentId, rawRelated) {
    if (!Array.isArray(rawRelated)) return [];
    const activeScreenIds = new Set((store.state.screens || []).map((s) => s.id));
    const out = [];
    const seen = new Set();
    for (const item of rawRelated) {
      if (!item || typeof item !== 'object') continue;
      const cid = String(item.commentId || '').trim();
      if (!cid || cid === commentId || seen.has(cid)) continue;
      const target = (store.state.comments || []).find((c) => c && c.id === cid);
      if (!target || target.bucket === 'claude-archive' || target.status === 'resolved') continue;
      const canonicalSid = store.resolveCanonicalScreenId(target.screenId);
      if (!canonicalSid || !activeScreenIds.has(canonicalSid)) continue;
      const rawKind = String(item.kind || 'related').trim().toLowerCase();
      const kind = rawKind === 'duplicate' ? 'duplicate' : 'related';
      const reason = String(item.reason || '')
        .replaceAll('\u2014', '-')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 160);
      if (!reason) continue;
      seen.add(cid);
      out.push({ commentId: cid, kind, reason });
      if (out.length >= 5) break;
    }
    return out;
  }

  function scheduleDistill(store, commentId, replyId = null) {
    if (!isAiDistillEnabled()) return;
    setImmediate(async () => {
      try {
        const c = store.state.comments.find((x) => x && x.id === commentId);
        if (!c) return;
        const target = replyId
          ? (Array.isArray(c.replies) ? c.replies.find((r) => r && r.id === replyId) : null)
          : c;
        if (!target || target.role !== 'owner') return;
        const rawSnapshot = target.text;
        const scObj = (store.state.screens || []).find((s) => s.id === store.resolveCanonicalScreenId(c.screenId));
        const res = await distillOwnerMessage(rawSnapshot, {
          needTitle: !replyId && !c.title,
          screenTitle: scObj?.title || '',
          threadContext: buildThreadDistillContext(c, replyId),
        });
        if (!res || !res.cleanText) return;
        // Abort if user manually edited text while distillation was in flight
        if (target.text !== rawSnapshot) return;
        const now = new Date().toISOString();
        target.cleanText = res.cleanText;
        target.distilledAt = now;
        if (!replyId && !c.title && res.title) {
          c.title = res.title;
        }
        c.updatedAt = now;
        await store.persistState();
      } catch {
        // never crash background distill
      }
    });
  }

  async function detectSystemicRecurrence(store, comment) {
    if (!isAiDistillEnabled() || !comment || comment.bucket === 'claude-archive') return null;
    const prefix = store.cfg.uidPrefix || 'TR';
    const allComments = Array.isArray(store.state.comments) ? store.state.comments : [];
    const past = allComments
      .filter((c) => c && c.id !== comment.id && c.bucket !== 'claude-archive' && Number(c.number) > 0)
      .sort((a, b) => Number(b.number || 0) - Number(a.number || 0))
      .slice(0, 120);
    if (past.length === 0) return null;

    const uidMap = new Map();
    const indexLines = past.map((c) => {
      const uid = `${prefix}-${c.number}`;
      uidMap.set(uid.toUpperCase(), c);
      const st = c.status || 'open';
      const title = String(c.title || '').replace(/\s+/g, ' ').trim().slice(0, 70);
      const snippet = String(c.cleanText || c.text || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      return `${uid} | ${st} | ${c.screenId} | ${title || '-'} | ${snippet}`;
    });

    const newUid = `${prefix}-${comment.number}`;
    const newBody = String(comment.cleanText || comment.text || '').trim().slice(0, 1200);
    const sysPrompt = [
      'You are a senior product and UX architect on Thinrule.',
      'Goal: decide whether a new review pin reports a recurring defect or regression in the same shared component or interaction pattern seen in previous threads (including resolved threads across other screens).',
      'Strict bar:',
      '- Return isRecurring: true ONLY when the same shared component or pattern keeps breaking and warrants a systemic fix rather than a local patch.',
      '- Do NOT link unrelated comments that merely appear on the same screen.',
      '- Keep fields concise and in the same language as the thread (default English).',
      'Return strictly one JSON object with no commentary:',
      '{"isRecurring": true|false, "node": "Shared component name (2-5 words)", "reason": "1 short phrase explaining the recurrence", "recommendation": "1 short systemic fix suggestion", "matchUids": ["TR-12", "TR-45"]}',
    ].join('\n');
    const userPrompt = [
      `New thread: ${newUid} | screenId=${comment.screenId} | componentKey=${comment.componentKey || '-'}`,
      `New comment text:\n${newBody}`,
      '',
      `Previous project threads (${past.length}, including resolved):`,
      ...indexLines,
    ].join('\n');

    const finalizeRecurrence = (parsed, usedModel) => {
      if (!parsed || typeof parsed !== 'object' || !parsed.isRecurring) return null;
      const rawUids = Array.isArray(parsed.matchUids) ? parsed.matchUids : [];
      const matches = [];
      const seen = new Set();
      for (const rawUid of rawUids) {
        const key = String(rawUid || '').trim().toUpperCase();
        if (!key || seen.has(key)) continue;
        const target = uidMap.get(key);
        if (!target) continue;
        seen.add(key);
        matches.push({
          id: target.id,
          uid: `${prefix}-${target.number}`,
          screenId: target.screenId,
          title: String(target.title || String(target.cleanText || target.text || '').slice(0, 60)).replaceAll('\u2014', '-').trim(),
          status: target.status || 'open',
        });
        if (matches.length >= 5) break;
      }
      if (matches.length === 0) return null;
      const node = String(parsed.node || 'Recurring component').replaceAll('\u2014', '-').trim().slice(0, 80);
      const reason = String(parsed.reason || '').replaceAll('\u2014', '-').trim().slice(0, 260);
      const recommendation = String(parsed.recommendation || 'Fix the shared component instead of patching one screen.')
        .replaceAll('\u2014', '-')
        .trim()
        .slice(0, 260);
      if (!reason) return null;
      return {
        node,
        reason,
        recommendation,
        matches,
        model: usedModel,
        analyzedAt: new Date().toISOString(),
      };
    };

    const callRes = await callConfiguredAiJson({ sysPrompt, userPrompt, maxTokens: 512, timeoutMs: 22000 });
    return callRes ? finalizeRecurrence(callRes.parsed, callRes.model) : null;
  }

  function scheduleRecurrenceCheck(store, commentId) {
    if (!isAiDistillEnabled()) return;
    setImmediate(async () => {
      try {
        const c = store.state.comments.find((x) => x && x.id === commentId);
        if (!c || c.role !== 'owner') return;
        const signal = await detectSystemicRecurrence(store, c);
        if (!signal) return;
        const liveC = store.state.comments.find((x) => x && x.id === commentId);
        if (!liveC) return;
        liveC.recurrenceSignal = signal;
        liveC.updatedAt = new Date().toISOString();
        await store.persistState();
      } catch {
        // never crash background recurrence detector
      }
    });
  }

  return { sanitizeAgentRelated, scheduleDistill, scheduleRecurrenceCheck };
}

export { createRecurrence };
