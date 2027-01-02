import { getCommentShotUrls, getReplyShotUrls } from './shots.js';
import { extractReplyDecisionOptions } from './options.js';

export const THREAD_SUMMARY_MIN_MESSAGES = 6;

export function getThreadShotStats(c, allMessages) {
  const rootShots = getCommentShotUrls(c);
  let totalShots = rootShots.length;
  let latestShots = rootShots;
  let latestShotsCaption = `Thread #${c.number} · Screenshots`;
  for (let i = 1; i < allMessages.length; i += 1) {
    const m = allMessages[i];
    const rShots = getReplyShotUrls(c.id, m);
    if (rShots.length > 0) {
      totalShots += rShots.length;
      latestShots = rShots;
      latestShotsCaption = `Latest step · ${m.author} (#${c.number})`;
    }
  }
  return { rootShots, totalShots, latestShots, latestShotsCaption };
}

export function extractThreadCompareUrlClient(allMessages) {
  const urlRe = /(?:https?:\/\/[^\s)<>]+)?\?[^\s)<>]*(?:mode=compare|group=[A-Za-z0-9_-]+)[^\s)<>]*/gi;
  let found = '';
  for (const m of allMessages) {
    for (const raw of [m.text, m.cleanText, m.productText, m.nextAction]) {
      if (!raw) continue;
      const matches = String(raw).match(urlRe);
      if (matches && matches.length > 0) {
        found = matches[matches.length - 1].replace(/[.,;:!?'"]+$/, '');
      }
    }
  }
  return found;
}

export function isThreadSummaryStale(c, allMessages) {
  if (!c || !Array.isArray(allMessages) || allMessages.length < THREAD_SUMMARY_MIN_MESSAGES) return false;
  const s = c.threadSummary;
  if (!s || typeof s !== 'object' || s.source !== 'ai') return true;
  const lastMsg = allMessages[allMessages.length - 1];
  const lastId = lastMsg?.replyId || lastMsg?.id || 'root';
  return s.messageCount !== allMessages.length || s.lastMessageId !== lastId;
}

export function isTitleDuplicateOfFirstMessage(titleText, firstText) {
  const norm = (s) =>
    String(s || '')
      .replace(/[*_`#>~[\]()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  const titleNorm = norm(titleText);
  const firstNorm = norm(firstText);
  if (!titleNorm || !firstNorm) return false;
  if (firstNorm === titleNorm) return true;
  if (titleNorm.length >= 12 && firstNorm.startsWith(titleNorm)) return true;
  if (Math.min(firstNorm.length, titleNorm.length) < 24) return false;
  return firstNorm.startsWith(titleNorm.slice(0, 40)) || titleNorm.startsWith(firstNorm.slice(0, 40));
}

export function compactSummaryText(raw, maxLen = 200) {
  const s = String(raw || '')
    .replaceAll('\u2014', '-')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length <= maxLen) return s;
  let cut = s.slice(0, maxLen - 1).trimEnd();
  // Never slice a URL in half (including a leading URL at index 0)
  const urlStart = cut.search(/https?:\/\/\S+$/i);
  if (urlStart >= 0 && s.slice(urlStart).search(/\s/) !== cut.length - urlStart) {
    if (urlStart === 0) {
      const firstSpace = s.search(/\s/);
      return firstSpace > 0 ? s.slice(0, firstSpace) : s;
    }
    cut = cut.slice(0, urlStart).trimEnd();
  }
  const tickCount = (cut.match(/`/g) || []).length;
  if (tickCount % 2 === 1) {
    const lastTick = cut.lastIndexOf('`');
    if (lastTick >= 0) cut = cut.slice(0, lastTick).trimEnd();
  }
  const boldCount = (cut.match(/\*\*/g) || []).length;
  if (boldCount % 2 === 1) {
    const lastBold = cut.lastIndexOf('**');
    if (lastBold >= 0) cut = cut.slice(0, lastBold).trimEnd();
  }
  return `${cut.replace(/[\s,;:-]+$/, '')}…`;
}

export function buildClientFallbackSummary(c, allMessages) {
  const msgText = (m) => m.productText || m.cleanText || m.text || '';
  const first = allMessages[0];
  const last = allMessages[allMessages.length - 1];

  const options = [];
  const seenOpt = new Set();
  for (const m of allMessages) {
    if (Array.isArray(m.options) && m.options.length > 0) {
      for (const opt of m.options) {
        const key = String(opt?.id || '').trim();
        const lbl = compactSummaryText(opt?.label || '', 110);
        if (!lbl) continue;
        const line = key && !lbl.toLowerCase().startsWith('variant') ? `Variant ${key}: ${lbl}` : lbl;
        if (!seenOpt.has(line)) {
          seenOpt.add(line);
          options.push(line);
        }
        if (options.length >= 4) break;
      }
    } else if (m.role === 'team') {
      const parsed = extractReplyDecisionOptions(m.text || '');
      for (const g of parsed) {
        for (const opt of g.options) {
          const line = compactSummaryText(`${opt.label}${opt.desc ? `: ${opt.desc}` : ''}`, 120);
          if (line && !seenOpt.has(line)) {
            seenOpt.add(line);
            options.push(line);
          }
          if (options.length >= 4) break;
        }
        if (options.length >= 4) break;
      }
    }
    if (options.length >= 4) break;
  }

  return {
    goal: compactSummaryText(msgText(first), 220) || compactSummaryText(c.title || 'Thread request', 140),
    decisions: [],
    options,
    compareUrl: extractThreadCompareUrlClient(allMessages),
    latest: compactSummaryText(msgText(last), 240),
    messageCount: allMessages.length,
    source: 'auto',
  };
}
