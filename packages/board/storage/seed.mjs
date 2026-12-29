import { inferRole } from '../auth/session.mjs';
import { VALID_COMMENT_STATUSES, VALID_VERDICTS } from '../server/constants.mjs';

function mergeInitialComments(existingComments, initialComments) {
  let backfilled = false;
  const comments = Array.isArray(existingComments)
    ? existingComments.map((c) => {
        if (!c || typeof c !== 'object') return c;
        if (!c.bucket) {
          backfilled = true;
          return {
            ...c,
            bucket: c.source === 'claude-design' ? 'claude-archive' : 'live',
          };
        }
        return c;
      })
    : [];
  if (!Array.isArray(initialComments) || initialComments.length === 0) {
    return { comments, added: 0, backfilled };
  }

  const existingIds = new Set(comments.map((c) => c && c.id).filter(Boolean));
  const maxNumByScreen = new Map();
  for (const c of comments) {
    if (!c || !c.screenId) continue;
    const prev = maxNumByScreen.get(c.screenId) || 0;
    maxNumByScreen.set(c.screenId, Math.max(prev, Number(c.number || 0)));
  }

  let added = 0;
  for (const ic of initialComments) {
    if (!ic || typeof ic !== 'object' || !ic.id) continue;
    const id = String(ic.id);
    if (existingIds.has(id)) continue;
    const screenId = String(ic.screenId || '').trim();
    if (!screenId) continue;

    const nextNum =
      ic.number !== undefined && ic.number !== null
        ? Number(ic.number)
        : (maxNumByScreen.get(screenId) || 0) + 1;
    maxNumByScreen.set(screenId, Math.max(maxNumByScreen.get(screenId) || 0, nextNum));

    const now = new Date().toISOString();
    const author = String(ic.author || 'Owner').trim().slice(0, 64) || 'Owner';
    comments.push({
      ...ic,
      id,
      number: nextNum,
      screenId,
      pinX: Number(ic.pinX ?? 50),
      pinY: Number(ic.pinY ?? 50),
      pinW: Number(ic.pinW ?? 0),
      pinH: Number(ic.pinH ?? 0),
      componentKey: String(ic.componentKey || `${screenId}:frame`).slice(0, 160),
      text: String(ic.text || '').slice(0, 4000),
      author,
      role: inferRole(author, ic.role),
      bucket: ic.bucket || (ic.source === 'claude-design' ? 'claude-archive' : 'live'),
      status: VALID_COMMENT_STATUSES.includes(ic.status) ? ic.status : 'open',
      replies: Array.isArray(ic.replies) ? ic.replies : [],
      createdAt: ic.createdAt || now,
      updatedAt: ic.updatedAt || ic.createdAt || now,
      resolvedBy: ic.resolvedBy ?? null,
      resolvedAt: ic.resolvedAt ?? null,
    });
    existingIds.add(id);
    added += 1;
  }

  return { comments, added, backfilled };
}

function mergeInitialVerdicts(existingVerdicts, initialVerdicts) {
  const verdicts =
    existingVerdicts && typeof existingVerdicts === 'object' && !Array.isArray(existingVerdicts)
      ? { ...existingVerdicts }
      : {};
  if (!initialVerdicts) {
    return { verdicts, added: 0 };
  }

  const entries = Array.isArray(initialVerdicts)
    ? initialVerdicts.map((item) => [item?.screenId, item])
    : typeof initialVerdicts === 'object'
      ? Object.entries(initialVerdicts)
      : [];

  let added = 0;
  const now = new Date().toISOString();
  for (const [rawId, rawVal] of entries) {
    const screenId = String(rawId || '').trim();
    if (!screenId) continue;
    if (Object.prototype.hasOwnProperty.call(verdicts, screenId) && verdicts[screenId]?.verdict) {
      continue;
    }
    const obj = rawVal && typeof rawVal === 'object' ? rawVal : { verdict: rawVal };
    const verdict = String(obj.verdict || '').trim();
    if (!VALID_VERDICTS.includes(verdict)) continue;
    const author = String(obj.author || 'Owner').trim().slice(0, 64) || 'Owner';
    verdicts[screenId] = {
      ...obj,
      verdict,
      author,
      role: inferRole(author, obj.role),
      updatedAt: obj.updatedAt || now,
    };
    added += 1;
  }

  return { verdicts, added };
}

export { mergeInitialComments, mergeInitialVerdicts };
