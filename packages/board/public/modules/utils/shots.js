import { getCommentStatus } from './status.js';
import { state } from '../core/store.js';
import { resolveScreenId } from '../navigation/screens.js';
import { projectQueryString } from '../api/client.js';
import { getLiveCommentsFor } from './screen-status.js';
import { getCommentDisplayTitle } from './comments.js';

export function buildCommentShotUrl(c) {
  if (!c || !c.shotFile) return '';
  return `./api/comments/${encodeURIComponent(c.id)}/shot${projectQueryString('?')}`;
}

export function buildReplyShotUrl(commentId, reply) {
  if (!commentId || !reply || !reply.shotFile) return '';
  return `./api/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(reply.id)}/shot${projectQueryString('?')}`;
}

export function getCommentShotUrls(c) {
  if (!c) return [];
  const urls = [];
  if (c.shotFile) urls.push(buildCommentShotUrl(c));
  const pq = projectQueryString('?');
  for (const att of Array.isArray(c.attachments) ? c.attachments : []) {
    if (att?.id) {
      urls.push(`./api/comments/${encodeURIComponent(c.id)}/attachments/${encodeURIComponent(att.id)}${pq}`);
    }
  }
  return urls;
}

export function getReplyShotUrls(commentId, reply) {
  if (!commentId || !reply) return [];
  const urls = [];
  if (reply.shotFile) urls.push(buildReplyShotUrl(commentId, reply));
  const pq = projectQueryString('?');
  for (const att of Array.isArray(reply.attachments) ? reply.attachments : []) {
    if (att?.id) {
      urls.push(`./api/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(reply.id)}/attachments/${encodeURIComponent(att.id)}${pq}`);
    }
  }
  return urls;
}

export function buildScreenLightboxItems(screenId) {
  const canonical = resolveScreenId(screenId || state.activeScreenId);
  if (!canonical) return [];
  const list = getLiveCommentsFor(canonical)
    .filter((c) => state.showResolvedComments || getCommentStatus(c) !== 'resolved')
    .sort((a, b) => (a.number || 0) - (b.number || 0));
  const items = [];
  for (const c of list) {
    const titleInfo = getCommentDisplayTitle(c);
    const rootUrls = getCommentShotUrls(c);
    for (const u of rootUrls) {
      items.push({ url: u, title: `Thread #${c.number} · ${titleInfo.text}` });
    }
    for (const r of Array.isArray(c.replies) ? c.replies : []) {
      const rUrls = getReplyShotUrls(c.id, r);
      for (const u of rUrls) {
        items.push({ url: u, title: `Reply · ${r.author} (#${c.number})` });
      }
    }
  }
  return items;
}

export function pickLightboxComparePair(items, activeIdx) {
  if (!Array.isArray(items) || items.length < 2) return { beforeIdx: 0, afterIdx: 0 };
  const isBefore = (it) => /(?:^|\b)(?:before)(?:\b|$)/i.test(String(it?.label || it?.title || ''));
  const isAfter = (it) => /(?:^|\b)(?:after)(?:\b|$)/i.test(String(it?.label || it?.title || ''));
  const bIdx = items.findIndex(isBefore);
  const aIdx = items.findIndex(isAfter);
  if (bIdx >= 0 && aIdx >= 0 && bIdx !== aIdx) return { beforeIdx: bIdx, afterIdx: aIdx };
  const first = Math.max(0, Math.min(items.length - 1, activeIdx));
  const second = (first + 1) % items.length;
  return first < second ? { beforeIdx: first, afterIdx: second } : { beforeIdx: second, afterIdx: first };
}
