import { detectEngineeringJargon } from '../../server/edition.mjs';

function createDistill(ctx) {
  const { isAiDistillEnabled, callConfiguredAiJson } = ctx;

  function parseDistillJson(rawContent) {
    const trimmed = String(rawContent || '').trim();
    if (!trimmed) return null;
    const stripped = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    try {
      return JSON.parse(stripped);
    } catch {
      const start = stripped.indexOf('{');
      const end = stripped.lastIndexOf('}');
      if (start >= 0 && end > start) {
        try {
          return JSON.parse(stripped.slice(start, end + 1));
        } catch {
          return null;
        }
      }
      return null;
    }
  }

  function splitLeadingQuote(raw) {
    const lines = String(raw || '').split('\n');
    const quotes = [];
    const rest = [];
    let inQuote = true;
    for (const line of lines) {
      if (inQuote && line.startsWith('> ')) {
        quotes.push(line);
      } else {
        inQuote = false;
        rest.push(line);
      }
    }
    return {
      quotePrefix: quotes.join('\n'),
      body: rest.join('\n').trim(),
    };
  }

  function buildThreadDistillContext(comment, replyId = null) {
    if (!comment || typeof comment !== 'object') return '';
    const lines = [];
    if (comment.title) lines.push(`Thread topic: ${String(comment.title).trim()}`);
    const history = [];
    if (replyId) {
      history.push({ author: comment.author, role: comment.role, text: comment.text });
      for (const r of Array.isArray(comment.replies) ? comment.replies : []) {
        if (!r || r.id === replyId) break;
        history.push({ author: r.author, role: r.role, text: r.text });
      }
    }
    const recent = history.slice(-4);
    for (const m of recent) {
      const roleTag = m.role === 'owner' ? 'Owner' : 'Team';
      const body = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 420);
      if (body) lines.push(`${m.author || roleTag} (${roleTag}): ${body}`);
    }
    return lines.join('\n');
  }

  async function distillOwnerMessage(rawText, { needTitle = false, screenTitle = '', threadContext = '' } = {}) {
    if (!isAiDistillEnabled()) return null;
    const { quotePrefix, body } = splitLeadingQuote(rawText);
    if (body.length < 35) return null;
    const sysPrompt = [
      'You edit product-review feedback written or dictated by a product owner on Thinrule.',
      'Goal: remove filler words, repetition, and dictation glitches while preserving 100% of the product intent, questions, and UI requirements.',
      'Rules:',
      '1) Keep the same language as the original message, clear and scannable in 2-3 seconds.',
      '2) Do not invent requirements or drop details. Use thread context only to recognize exact screen or control names; rewrite ONLY the new owner message.',
      '3) If there are 2+ separate points, format short bullets like "- **Topic:** detail".',
      '4) Preserve exact visible UI labels, buttons, tabs, and screen names.',
      '5) Do not repeat "Screen: ..." at the start of cleanText.',
      needTitle
        ? '6) Return strictly one JSON object with no commentary: {"cleanText": "...", "title": "Short 3-6 word title"}.'
        : '6) Return strictly one JSON object with no commentary: {"cleanText": "..."}.',
    ].join('\n');
    const promptParts = [];
    if (screenTitle) promptParts.push(`Screen: ${screenTitle}`);
    if (threadContext) promptParts.push(`Thread context:\n${threadContext}`);
    promptParts.push(`Original new owner message:\n${body}`);
    const userPrompt = promptParts.join('\n\n');

    const finalizeParsed = (parsed) => {
      if (!parsed || typeof parsed !== 'object') return null;
      const rawClean = String(parsed.cleanText || '')
        .replace(/^\s*(?:Screen|Экран):\s*[^\n]+\n*/i, '')
        .replaceAll('\u2014', '-')
        .trim()
        .slice(0, 3000);
      if (!rawClean) return null;
      const finalClean = quotePrefix ? `${quotePrefix}\n${rawClean}` : rawClean;
      const title = needTitle && typeof parsed.title === 'string'
        ? parsed.title.replaceAll('\u2014', '-').replace(/\s+/g, ' ').trim().slice(0, 120)
        : '';
      return { cleanText: finalClean, title };
    };

    const callRes = await callConfiguredAiJson({ sysPrompt, userPrompt, maxTokens: 640, timeoutMs: 20000 });
    return callRes ? finalizeParsed(callRes.parsed) : null;
  }

  function shouldAutoTranslateTeamMessage(rawText) {
    const s = String(rawText || '').trim();
    if (s.length < 35) return false;
    if (detectEngineeringJargon(s).length > 0) return true;
    // Also detect backticked code/component identifiers or commit hashes
    if (/`[A-Za-z][A-Za-z0-9_./:-]{2,}`/.test(s)) return true;
    if (/\b(?:commit|PR|diff|ref|prop|props|DOM|AST|API|URL|OpenAPI|P0|P1|P2)\b/.test(s)) {
      return true;
    }
    return false;
  }

  async function distillTeamMessageToProduct(rawText, { screenTitle = '', threadContext = '' } = {}) {
    if (!isAiDistillEnabled()) return null;
    const cleanedInput = String(rawText || '')
      .replace(/\n*\[(?:batch|key)=[^\]]+\]\s*/gi, '\n')
      .trim();
    if (cleanedInput.length < 25) return null;

    const sysPrompt = [
      'You are a product editor on Thinrule. Your reader is a product designer or founder reviewing UI changes.',
      'Goal: rewrite an engineering or agent update in plain product terms so the reviewer understands what changed on screen and what decision is needed in 3 seconds.',
      'Rules:',
      '1) Describe changes through what a user sees and clicks on screen (buttons, tabs, columns, spacing, labels, states).',
      '2) Remove code jargon: file paths (.tsx/.css/src/...), internal component or prop names, commit hashes, storage keys, and DOM/AST/API implementation noise.',
      '3) Keep 100% of the product substance: every visible change, every A/B option (with recommendation and user-facing trade-off), and exact visible UI labels.',
      '4) Match the language of the input message (default English). Use short bullets or 2-4 concise sentences.',
      '5) Return strictly one JSON object with no commentary: {"productText": "..."}.',
    ].join('\n');

    const promptParts = [];
    if (screenTitle) promptParts.push(`Screen: ${screenTitle}`);
    if (threadContext) promptParts.push(`Thread context:\n${threadContext}`);
    promptParts.push(`Team update to rewrite in plain product language:\n${cleanedInput.slice(0, 3500)}`);
    const userPrompt = promptParts.join('\n\n');

    const finalize = (parsed) => {
      if (!parsed || typeof parsed !== 'object') return null;
      const out = String(parsed.productText || parsed.cleanText || '')
        .replace(/^\s*(?:Screen|Экран):\s*[^\n]+\n*/i, '')
        .replaceAll('\u2014', '-')
        .trim()
        .slice(0, 3500);
      if (!out) return null;
      return { productText: out };
    };

    const callRes = await callConfiguredAiJson({ sysPrompt, userPrompt, maxTokens: 760, timeoutMs: 22000 });
    return callRes ? finalize(callRes.parsed) : null;
  }

  function scheduleTeamProductTranslate(store, commentId, replyId = null) {
    if (!isAiDistillEnabled()) return;
    setImmediate(async () => {
      try {
        const c = store.state.comments.find((x) => x && x.id === commentId);
        if (!c) return;
        const target = replyId
          ? (Array.isArray(c.replies) ? c.replies.find((r) => r && r.id === replyId) : null)
          : c;
        if (!target || target.role !== 'team' || target.engineeringNotes || target.productText) return;
        const rawSnapshot = target.text;
        if (!shouldAutoTranslateTeamMessage(rawSnapshot)) return;
        const scObj = (store.state.screens || []).find((s) => s.id === store.resolveCanonicalScreenId(c.screenId));
        const res = await distillTeamMessageToProduct(rawSnapshot, {
          screenTitle: scObj?.title || '',
          threadContext: buildThreadDistillContext(c, replyId),
        });
        if (!res || !res.productText) return;
        if (target.text !== rawSnapshot) return;
        const now = new Date().toISOString();
        target.productText = res.productText;
        target.productTranslatedAt = now;
        c.updatedAt = now;
        await store.persistState();
      } catch {
        // never crash background translation
      }
    });
  }

  return {
    parseDistillJson, buildThreadDistillContext, distillOwnerMessage, shouldAutoTranslateTeamMessage,
    distillTeamMessageToProduct, scheduleTeamProductTranslate,
  };
}

export { createDistill };
