import { projectQueryString } from '../api/client.js';
import { state } from '../core/store.js';
import { getActiveVariantComparePair, getScreenVariants } from '../navigation/entries.js';
import { getReviewQueueComments } from '../navigation/map.js';
import { getScreenPresets, resolveScreenId } from '../navigation/screens.js';
import { getLiveCommentsFor } from '../utils/screen-status.js';
import { buildCommentShotUrl, buildReplyShotUrl } from '../utils/shots.js';
import { commentStatusLabel, getCommentStatus, getCommentUid } from '../utils/status.js';

function getCompareCommentBeforeShot(c) {
  if (!c) return '';
  const pq = projectQueryString('?');
  const replies = Array.isArray(c.replies) ? c.replies : [];
  for (let i = replies.length - 1; i >= 0; i -= 1) {
    const r = replies[i];
    if (!r) continue;
    for (const att of Array.isArray(r.attachments) ? r.attachments : []) {
      if (att?.id && String(att.label || '').toLowerCase() === 'before') {
        return `./api/comments/${encodeURIComponent(c.id)}/replies/${encodeURIComponent(r.id)}/attachments/${encodeURIComponent(att.id)}${pq}`;
      }
    }
    if (r.shotFile && String(r.shotLabel || '').toLowerCase() === 'before') {
      return buildReplyShotUrl(c.id, r);
    }
  }
  for (const att of Array.isArray(c.attachments) ? c.attachments : []) {
    if (att?.id && String(att.label || '').toLowerCase() === 'before') {
      return `./api/comments/${encodeURIComponent(c.id)}/attachments/${encodeURIComponent(att.id)}${pq}`;
    }
  }
  if (c.shotFile && String(c.shotLabel || '').trim().toLowerCase() !== 'after') {
    return buildCommentShotUrl(c);
  }
  for (const att of Array.isArray(c.attachments) ? c.attachments : []) {
    if (att?.id && String(att.label || '').toLowerCase() !== 'after') {
      return `./api/comments/${encodeURIComponent(c.id)}/attachments/${encodeURIComponent(att.id)}${pq}`;
    }
  }
  return '';
}

export function getCompareSources(sc, activePreset, screenComments) {
  const sources = [];
  const seen = new Set();
  const presets = getScreenPresets(sc);
  const presetLabelById = new Map(presets.map((p) => [p.id, p.label || p.id]));
  const trunc = (str, max = 34) => {
    const clean = String(str || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    return clean.length > max ? `${clean.slice(0, max - 1)}...` : clean;
  };
  const addCommentSrc = (c) => {
    if (!c || c.bucket === 'claude-archive') return;
    const url = getCompareCommentBeforeShot(c);
    if (!url || seen.has(url)) return;
    seen.add(url);
    const uid = getCommentUid(c);
    const st = getCommentStatus(c);
    const rawTitle = c.title || c.productText || c.cleanText || c.text || '';
    const title = trunc(rawTitle, 52);
    const shortTitle = trunc(rawTitle, 26);
    const presetId = c.presetId || '';
    const presetLabel = presetId ? presetLabelById.get(presetId) || presetId : '';
    const presetMismatch = Boolean(presetId && activePreset?.id && presetId !== activePreset.id);
    sources.push({
      id: `cmt:${c.id}`,
      kind: 'comment',
      commentId: c.id,
      uid,
      title,
      shortTitle,
      label: title ? `${uid} · ${title}` : uid,
      pillLabel: shortTitle ? `${uid} · ${shortTitle}` : uid,
      status: st,
      statusLabel: commentStatusLabel(st),
      updatedAt: c.updatedAt || c.createdAt || '',
      presetId,
      presetLabel,
      presetMismatch,
      url,
    });
  };

  const commentsSorted = (screenComments || [])
    .filter((c) => c && c.bucket !== 'claude-archive' && getCompareCommentBeforeShot(c))
    .slice()
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));

  if (state.activeCommentId) {
    const activeC = commentsSorted.find((c) => c.id === state.activeCommentId);
    if (activeC) addCommentSrc(activeC);
  }
  for (const c of commentsSorted.slice(0, 8)) {
    addCommentSrc(c);
  }
  const baseShot = activePreset?.shotUrl || sc?.shotUrl || '';
  if (baseShot && !seen.has(baseShot)) {
    seen.add(baseShot);
    sources.push({
      id: 'baseline',
      kind: 'baseline',
      commentId: '',
      uid: 'BASE',
      title: activePreset?.label ? `Baseline (${activePreset.label})` : 'Screen baseline snapshot',
      shortTitle: 'Baseline',
      label: 'Screen baseline snapshot',
      pillLabel: 'Baseline',
      status: 'resolved',
      statusLabel: 'Baseline',
      updatedAt: '',
      presetId: activePreset?.id || '',
      presetLabel: activePreset?.label || '',
      presetMismatch: false,
      url: baseShot,
    });
  }
  return sources;
}

export function getCompareScreenIds(sc, pair) {
  const variants = getScreenVariants(sc);
  const lv = pair ? variants.find((v) => v.refId === pair.leftId) : null;
  const rv = pair ? variants.find((v) => v.refId === pair.rightId) : null;
  const ids = [];
  for (const id of [lv?.screenId || sc?.id, rv?.screenId || sc?.id]) {
    const clean = resolveScreenId(id);
    if (clean && !ids.includes(clean)) ids.push(clean);
  }
  return ids;
}

export function getCompareActiveReviewThread(sc) {
  const pair = getActiveVariantComparePair(sc);
  const screenThreads = pair
    ? getCompareScreenIds(sc, pair)
        .flatMap((sid) => getLiveCommentsFor(sid))
        .filter((c, idx, arr) => arr.findIndex((x) => x.id === c.id) === idx)
    : getLiveCommentsFor(sc?.id);
  const active = screenThreads.find((c) => c.id === state.activeCommentId && getCommentStatus(c) !== 'resolved');
  if (active) return active;
  return (
    screenThreads.find((c) => getCommentStatus(c) === 'ready_for_review') ||
    screenThreads.find((c) => getCommentStatus(c) !== 'resolved') ||
    getReviewQueueComments()[0] ||
    null
  );
}
