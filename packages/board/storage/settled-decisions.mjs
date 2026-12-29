import { VALID_COMMENT_STATUSES } from '../server/constants.mjs';

function normalizeCommentStatus(raw, fallback = 'in_progress') {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!val) return fallback;
  if (val === 'open' || val === 'reopened' || val === 'in_work') return 'in_progress';
  if (val === 'to_review') return 'ready_for_review';
  return VALID_COMMENT_STATUSES.includes(val) ? val : fallback;
}

function hasIncomingSettledDecision(obj) {
  if (!obj || typeof obj !== 'object') return false;
  return (
    Object.prototype.hasOwnProperty.call(obj, 'settledDecision') ||
    Object.prototype.hasOwnProperty.call(obj, 'settled_decision')
  );
}

function formatSettledOptionLabel(opt) {
  if (!opt || typeof opt !== 'object') return '';
  const key = String(opt.shortLabel || opt.key || '').replace(/\s+/g, ' ').trim();
  const label = String(opt.label || '').replace(/\s+/g, ' ').trim();
  if (key && label && !label.toLowerCase().startsWith(key.toLowerCase())) {
    return `${key}: ${label}`.slice(0, 120);
  }
  return (label || key).slice(0, 120);
}

function listThreadOptionMessages(comment) {
  const result = [];
  let version = 0;
  if (Array.isArray(comment?.options) && comment.options.length > 0) {
    version += 1;
    result.push({ msg: comment, msgId: 'root', optionsVersion: version, options: comment.options });
  }
  const replies = Array.isArray(comment?.replies) ? comment.replies : [];
  for (const r of replies) {
    if (r && Array.isArray(r.options) && r.options.length > 0) {
      version += 1;
      result.push({ msg: r, msgId: String(r.id || `r_idx_${version}`), optionsVersion: version, options: r.options });
    }
  }
  return result;
}

function findThreadOptionsByMessageId(comment, rawMessageId = '') {
  const list = listThreadOptionMessages(comment);
  if (list.length === 0) return { entry: null, latest: null, isStale: false, notFound: false };
  const latest = list[list.length - 1];
  const raw = String(rawMessageId || '').trim();
  if (!raw) return { entry: latest, latest, isStale: false, notFound: false };
  const normalizedId = raw === String(comment?.id || '') ? 'root' : raw;
  const entry = list.find((item) => item.msgId === normalizedId) || null;
  if (!entry) return { entry: null, latest, isStale: true, notFound: true };
  return { entry, latest, isStale: entry.msgId !== latest.msgId, notFound: false };
}

function buildOwnerSettledDecision(
  comment,
  {
    chosenOptionKey = '',
    chosenOptionLabel = '',
    chosenOptionMessageId = '',
    replyId = '',
    reason = '',
    now = new Date().toISOString(),
  } = {}
) {
  const cleanKey = String(chosenOptionKey || '').replace(/\s+/g, ' ').trim();
  const cleanLabel = String(chosenOptionLabel || '').replace(/\s+/g, ' ').trim();
  const cleanReason = String(reason || '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);

  if (cleanKey || cleanLabel) {
    const lookup = findThreadOptionsByMessageId(comment, chosenOptionMessageId);
    const targetEntry = lookup.entry || lookup.latest;
    const latestOpts = Array.isArray(targetEntry?.options) ? targetEntry.options : [];
    let matchedOpt = null;
    const keyLc = cleanKey.toLowerCase();
    const labelLc = cleanLabel.toLowerCase();
    for (const opt of latestOpts) {
      const oKey = String(opt?.shortLabel || opt?.key || opt?.id || '').trim().toLowerCase();
      const oLabel = String(opt?.label || '').trim().toLowerCase();
      const oFormatted = formatSettledOptionLabel(opt).toLowerCase();
      if (
        (keyLc && (oKey === keyLc || oLabel === keyLc)) ||
        (labelLc && (oLabel === labelLc || oKey === labelLc || oFormatted === labelLc))
      ) {
        matchedOpt = opt;
        break;
      }
    }
    const chosenOption = matchedOpt
      ? formatSettledOptionLabel(matchedOpt)
      : cleanKey && cleanLabel && !cleanLabel.toLowerCase().startsWith(cleanKey.toLowerCase())
        ? `${cleanKey}: ${cleanLabel}`.slice(0, 120)
        : (cleanLabel || cleanKey).slice(0, 120);
    const rejectedOptions = latestOpts
      .filter((opt) => opt !== matchedOpt)
      .map((opt) => formatSettledOptionLabel(opt))
      .filter((s) => s && s.toLowerCase() !== chosenOption.toLowerCase())
      .slice(0, 6);
    return {
      provenance: rejectedOptions.length > 0 ? 'user-approved' : 'user-directed',
      chosenOption,
      rejectedOptions,
      ...(targetEntry?.msgId ? { optionsMessageId: targetEntry.msgId } : {}),
      ...(targetEntry?.optionsVersion ? { optionsVersion: targetEntry.optionsVersion } : {}),
      ...(replyId ? { replyId: String(replyId) } : {}),
      reason: cleanReason || `Selected option ${chosenOption}`,
      settledAt: now,
      settledBy: 'owner',
    };
  }

  const prev = comment?.settledDecision;
  if (prev && prev.settledBy === 'owner' && prev.chosenOption) {
    return {
      provenance: prev.provenance === 'user-approved' || (Array.isArray(prev.rejectedOptions) && prev.rejectedOptions.length > 0)
        ? 'user-approved'
        : 'user-directed',
      chosenOption: String(prev.chosenOption).slice(0, 120),
      rejectedOptions: Array.isArray(prev.rejectedOptions) ? prev.rejectedOptions.slice(0, 6) : [],
      ...(prev.optionsMessageId ? { optionsMessageId: String(prev.optionsMessageId) } : {}),
      ...(prev.optionsVersion ? { optionsVersion: prev.optionsVersion } : {}),
      ...(prev.replyId ? { replyId: String(prev.replyId) } : {}),
      reason: cleanReason || String(prev.reason || '').slice(0, 240),
      settledAt: prev.settledAt || now,
      settledBy: 'owner',
    };
  }

  const replies = Array.isArray(comment?.replies) ? comment.replies : [];
  const lastReply = replies[replies.length - 1] || null;
  const fallbackReason = String(
    cleanReason ||
      lastReply?.productText ||
      lastReply?.cleanText ||
      lastReply?.text ||
      comment?.title ||
      comment?.text ||
      'Resolved by owner'
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);

  return {
    provenance: 'user-directed',
    chosenOption: null,
    rejectedOptions: [],
    reason: fallbackReason,
    settledAt: now,
    settledBy: 'owner',
  };
}

export {
  normalizeCommentStatus, hasIncomingSettledDecision, findThreadOptionsByMessageId,
  buildOwnerSettledDecision,
};
