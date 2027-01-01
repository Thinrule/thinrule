import { THREAD_SUMMARY_MIN_MESSAGES } from '../../server/constants.mjs';

function createSummary(ctx) {
  const { isAiDistillEnabled, callConfiguredAiJson } = ctx;

  function extractCompareUrlFromThread(comment) {
    if (!comment || typeof comment !== 'object') return '';
    const texts = [comment.text, comment.cleanText, comment.productText];
    for (const r of Array.isArray(comment.replies) ? comment.replies : []) {
      if (!r) continue;
      texts.push(r.text, r.cleanText, r.productText, r.nextAction);
    }
    const urlRe = /(?:https?:\/\/[^\s)<>]+)?\?[^\s)<>]*(?:mode=compare|group=[A-Za-z0-9_-]+)[^\s)<>]*/gi;
    let found = '';
    for (const raw of texts) {
      if (!raw) continue;
      const matches = String(raw).match(urlRe);
      if (matches && matches.length > 0) {
        found = matches[matches.length - 1].replace(/[.,;:!?'"]+$/, '');
      }
    }
    return found;
  }

  function buildThreadMessagesList(comment) {
    const replies = Array.isArray(comment?.replies) ? comment.replies.filter(Boolean) : [];
    return [
      {
        id: 'root',
        author: comment?.author || 'Owner',
        role: comment?.role || 'owner',
        text: comment?.productText || comment?.cleanText || comment?.text || '',
        rawText: comment?.text || '',
        nextAction: comment?.nextAction || '',
        options: Array.isArray(comment?.options) ? comment.options : [],
        attachmentsCount:
          (comment?.shotFile ? 1 : 0) + (Array.isArray(comment?.attachments) ? comment.attachments.length : 0),
        createdAt: comment?.createdAt || '',
      },
      ...replies.map((r) => ({
        id: r.id || '',
        author: r.author || (r.role === 'owner' ? 'Owner' : 'Team'),
        role: r.role || 'team',
        text: r.productText || r.cleanText || r.text || '',
        rawText: r.text || '',
        nextAction: r.nextAction || '',
        options: Array.isArray(r.options) ? r.options : [],
        attachmentsCount: Array.isArray(r.attachments) ? r.attachments.length : 0,
        createdAt: r.createdAt || '',
      })),
    ];
  }

  function buildFallbackThreadSummary(comment) {
    const msgs = buildThreadMessagesList(comment);
    if (msgs.length < THREAD_SUMMARY_MIN_MESSAGES) return null;
    const compact = (s, maxLen = 220) =>
      String(s || '')
        .replaceAll('\u2014', '-')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
    const first = msgs[0];
    const last = msgs[msgs.length - 1];
    const middle = msgs.slice(1, -1);
    const decisions = [];
    for (const m of middle) {
      const snippet = compact(m.text, 150);
      if (!snippet) continue;
      const prefix = m.role === 'owner' ? 'Owner decision' : 'Team update';
      decisions.push(`${prefix}: ${snippet}`);
      if (decisions.length >= 3) break;
    }
    const options = [];
    const seenOpt = new Set();
    for (const m of msgs) {
      for (const opt of m.options || []) {
        const key = String(opt?.id || '').trim();
        const lbl = compact(opt?.label || '', 120);
        if (!lbl) continue;
        const line = key && !lbl.toLowerCase().startsWith('variant') ? `Variant ${key}: ${lbl}` : lbl;
        if (!seenOpt.has(line)) {
          seenOpt.add(line);
          options.push(line);
        }
        if (options.length >= 4) break;
      }
      if (options.length >= 4) break;
    }
    return {
      goal: compact(first.text, 260) || compact(comment.title || 'Thread request', 160),
      decisions,
      options,
      compareUrl: extractCompareUrlFromThread(comment),
      latest: compact(last.text, 260),
      messageCount: msgs.length,
      lastMessageId: last.id || 'root',
      source: 'auto',
      model: '',
      updatedAt: new Date().toISOString(),
    };
  }

  async function summarizeThreadWithLlm(store, comment) {
    if (!isAiDistillEnabled() || !comment || comment.bucket === 'claude-archive') return null;
    const msgs = buildThreadMessagesList(comment);
    if (msgs.length < THREAD_SUMMARY_MIN_MESSAGES) return null;
    const lastMsg = msgs[msgs.length - 1];
    const compareUrl = extractCompareUrlFromThread(comment);
    const scObj = (store.state.screens || []).find((s) => s.id === store.resolveCanonicalScreenId(comment.screenId));
    const screenTitle = scObj?.title || comment.screenId || '';

    const transcript = msgs
      .map((m, idx) => {
        const who = m.role === 'owner' ? `Owner (${m.author})` : `Team (${m.author})`;
        const body = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 750);
        const optStr =
          m.options.length > 0
            ? ` | Options: ${m.options.map((o) => `${o.id || ''}: ${o.label || ''}`).join('; ')}`
            : '';
        const naStr = m.nextAction ? ` | Next action: ${String(m.nextAction).slice(0, 180)}` : '';
        const shotStr = m.attachmentsCount > 0 ? ` | Shots: ${m.attachmentsCount}` : '';
        return `${idx + 1}. ${who}: ${body}${optStr}${naStr}${shotStr}`;
      })
      .join('\n');

    const sysPrompt = [
      'You are a product editor on Thinrule. Summarize a long review thread so the owner can understand what started it, what was decided, what options existed, and what changed last in 5 seconds.',
      'Rules:',
      '1) Write in plain product terms matching the thread language (default English). Avoid file paths, props, and commit hashes.',
      '2) Do not invent facts. Base every line strictly on the thread transcript.',
      '3) Preserve exact visible screen, tab, button, and variant names.',
      '4) Skip empty status acks; record only concrete owner choices and shipped UI changes in decisions.',
      '5) Populate options ONLY if explicit A/B/C alternatives were discussed; otherwise return [].',
      '6) Return strictly one JSON object with no commentary:',
      '{"goal": "1-2 short sentences: initial request", "decisions": ["2-4 short points: chosen and shipped"], "options": ["Variant A: ...", "Variant B: ..."], "latest": "1-2 short sentences: latest update or open question"}',
    ].join('\n');

    const userPrompt = [
      `Screen: ${screenTitle}`,
      comment.title ? `Thread title: ${comment.title}` : '',
      `Current status: ${comment.status || 'open'}`,
      `Full transcript (${msgs.length} messages):`,
      transcript,
    ]
      .filter(Boolean)
      .join('\n');

    const finalizeSummary = (parsed, usedModel) => {
      if (!parsed || typeof parsed !== 'object') return null;
      const cleanStr = (v, maxLen) =>
        String(v || '')
          .replaceAll('\u2014', '-')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, maxLen);
      const goal = cleanStr(parsed.goal, 300);
      const latest = cleanStr(parsed.latest, 320);
      if (!goal && !latest) return null;
      const decisions = (Array.isArray(parsed.decisions) ? parsed.decisions : [])
        .map((x) => cleanStr(x, 190))
        .filter(Boolean)
        .slice(0, 4);
      const options = (Array.isArray(parsed.options) ? parsed.options : [])
        .map((x) => cleanStr(x, 170))
        .filter(Boolean)
        .slice(0, 4);
      return {
        goal: goal || cleanStr(msgs[0].text, 240),
        decisions,
        options,
        compareUrl,
        latest: latest || cleanStr(lastMsg.text, 260),
        messageCount: msgs.length,
        lastMessageId: lastMsg.id || 'root',
        source: 'ai',
        model: usedModel || '',
        updatedAt: new Date().toISOString(),
      };
    };

    const callRes = await callConfiguredAiJson({ sysPrompt, userPrompt, maxTokens: 680, timeoutMs: 22000 });
    return callRes ? finalizeSummary(callRes.parsed, callRes.model) : null;
  }

  const inFlightSummaries = new Set();

  function scheduleThreadSummary(store, commentId, { force = false } = {}) {
    if (!isAiDistillEnabled()) return;
    const key = `${store.cfg.id}:${commentId}`;
    if (inFlightSummaries.has(key)) return;
    inFlightSummaries.add(key);
    setImmediate(async () => {
      try {
        const c = store.state.comments.find((x) => x && x.id === commentId);
        if (!c || c.bucket === 'claude-archive') return;
        const msgCount = 1 + (Array.isArray(c.replies) ? c.replies.length : 0);
        if (msgCount < THREAD_SUMMARY_MIN_MESSAGES) return;
        const lastId = c.replies?.[c.replies.length - 1]?.id || 'root';
        if (
          !force &&
          c.threadSummary &&
          c.threadSummary.source === 'ai' &&
          c.threadSummary.messageCount === msgCount &&
          c.threadSummary.lastMessageId === lastId
        ) {
          return;
        }
        const summary = await summarizeThreadWithLlm(store, c);
        if (!summary) return;
        const liveC = store.state.comments.find((x) => x && x.id === commentId);
        if (!liveC) return;
        const liveCount = 1 + (Array.isArray(liveC.replies) ? liveC.replies.length : 0);
        if (liveCount !== msgCount) return;
        liveC.threadSummary = summary;
        liveC.updatedAt = new Date().toISOString();
        await store.persistState();
      } catch {
        // never crash background summary
      } finally {
        inFlightSummaries.delete(key);
      }
    });
  }

  return { buildFallbackThreadSummary, summarizeThreadWithLlm, scheduleThreadSummary };
}

export { createSummary };
