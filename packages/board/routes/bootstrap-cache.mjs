import crypto from 'node:crypto';
import { SECURITY_HEADERS } from '../server/constants.mjs';
import { compressBufferSync, pickAcceptedEncoding } from '../http/responses.mjs';

const MAX_CACHE_ENTRIES = 16;
const ctxCaches = new WeakMap();

export function getBootstrapCache(ctx) {
  let cache = ctxCaches.get(ctx);
  if (!cache) {
    cache = new Map();
    ctxCaches.set(ctx, cache);
  }
  return cache;
}

export function buildBootstrapEtag(parts) {
  const raw = JSON.stringify(parts);
  const digest = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 20);
  return `W/"tr-${digest}"`;
}

function normalizeTag(tag) {
  return String(tag || '').trim().replace(/^W\//i, '');
}

export function isEtagMatch(ifNoneMatchHeader, etag) {
  if (!ifNoneMatchHeader || !etag) return false;
  const raw = String(ifNoneMatchHeader).trim();
  if (!raw) return false;
  if (raw === '*') return true;
  const target = normalizeTag(etag);
  return raw
    .split(',')
    .map((part) => normalizeTag(part))
    .some((candidate) => candidate && candidate === target);
}

export function sendBootstrapNotModified(res, etag) {
  res.writeHead(304, {
    ETag: etag,
    'Cache-Control': 'private, no-cache',
    Vary: 'Accept-Encoding',
    'X-Thinrule-Cache': 'REVALIDATED',
    ...SECURITY_HEADERS,
    ...(res._extraHeaders || {}),
  });
  res.end();
}

export function sendCachedBootstrapJson(ctx, res, etag, buildPayload) {
  const cache = getBootstrapCache(ctx);
  const enc = pickAcceptedEncoding(res._acceptEncoding);
  const cacheKey = `${etag}|${enc || 'raw'}`;
  const cached = cache.get(cacheKey);

  let outBuf;
  let contentEncoding = '';
  let cacheStatus = 'MISS';

  if (cached) {
    cache.delete(cacheKey);
    cache.set(cacheKey, cached);
    outBuf = cached.buf;
    contentEncoding = cached.encoding;
    cacheStatus = 'HIT';
  } else {
    const payload = buildPayload();
    const rawBuf = Buffer.from(JSON.stringify(payload), 'utf8');
    const chosenEnc = rawBuf.length >= 1024 ? enc : '';
    outBuf = chosenEnc ? compressBufferSync(rawBuf, chosenEnc) : rawBuf;
    contentEncoding = chosenEnc;
    cache.set(cacheKey, { buf: outBuf, encoding: contentEncoding });
    if (cache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }
  }

  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-cache',
    ETag: etag,
    Vary: 'Accept-Encoding',
    'X-Thinrule-Cache': cacheStatus,
    'Content-Length': String(outBuf.length),
    ...SECURITY_HEADERS,
    ...(res._extraHeaders || {}),
  };
  if (contentEncoding) {
    headers['Content-Encoding'] = contentEncoding;
  }
  res.writeHead(200, headers);
  res.end(outBuf);
}

export function applySlimComments(comments, activeCommentId = '') {
  if (!Array.isArray(comments)) return [];
  const activeId = String(activeCommentId || '').trim();
  return comments.map((c) => {
    if (!c || typeof c !== 'object') return c;
    const replies = Array.isArray(c.replies) ? c.replies : [];
    const totalReplies = replies.length;
    if (totalReplies <= 1 || (activeId && c.id === activeId)) {
      return c;
    }
    const lastReply = replies[totalReplies - 1];
    const trimmedLast =
      lastReply && typeof lastReply === 'object'
        ? {
            id: lastReply.id,
            author: lastReply.author,
            role: lastReply.role,
            createdAt: lastReply.createdAt,
            text: String(lastReply.text || '').slice(0, 240),
            ...(lastReply.cleanText ? { cleanText: String(lastReply.cleanText).slice(0, 240) } : {}),
            ...(lastReply.source ? { source: lastReply.source } : {}),
          }
        : null;
    return {
      ...c,
      replies: trimmedLast ? [trimmedLast] : [],
      repliesCount: totalReplies,
      totalRepliesCount: totalReplies,
      repliesTrimmed: true,
    };
  });
}
