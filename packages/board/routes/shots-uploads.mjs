import { readBinaryBody, isValidImageBytes } from '../http/body.mjs';
import { sendPlain, sendJson } from '../http/responses.mjs';
import { resolveSafeStaticFile, streamStaticFile } from '../http/static.mjs';
import { ALLOWED_SHOT_EXTS, MIME_TYPES, ALLOWED_SHOT_MIME_EXT, MAX_SHOT_BYTES } from '../server/constants.mjs';
import fs from 'node:fs';
import path from 'node:path';

async function handleShotsUploads(ctx, { pathname, req, res, queryProject, session }) {
  const {
    resolveAuthorizedProjectStore, isFreeEdition, sanitizeTaskId, getActiveTaskIdForStore,
    getProjectCommentShotsDir, projectFreeComment,
  } = ctx;

  const shotMatch = pathname.match(/^\/api\/comments\/([^/]+)\/shot$/);
  if (shotMatch && (req.method === 'GET' || req.method === 'HEAD')) {
    const commentId = decodeURIComponent(shotMatch[1]);
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const comment = store.state.comments.find((c) => c.id === commentId);
    if (
      !comment ||
      !comment.shotFile ||
      (isFreeEdition && sanitizeTaskId(comment.taskId || 'default-task') !== getActiveTaskIdForStore(store))
    ) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    const shotsRoot = getProjectCommentShotsDir(store);
    const filePath = resolveSafeStaticFile(shotsRoot, comment.shotFile);
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    if (!ALLOWED_SHOT_EXTS.includes(ext)) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    streamStaticFile(req, res, filePath, {
      'Content-Type': MIME_TYPES[ext] || 'image/webp',
      'Cache-Control': 'private, max-age=300',
    });
    return;
  }

  if (shotMatch && req.method === 'POST') {
    const commentId = decodeURIComponent(shotMatch[1]);
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const comment = store.findComment(commentId);
    if (
      !comment ||
      (isFreeEdition && sanitizeTaskId(comment.taskId || 'default-task') !== getActiveTaskIdForStore(store))
    ) {
      sendJson(res, 404, { ok: false, error: `Comment not found: ${commentId}` });
      return;
    }
    const rawCt = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const ext = ALLOWED_SHOT_MIME_EXT[rawCt];
    if (!ext) {
      sendJson(res, 415, { ok: false, error: `Unsupported image format: ${rawCt || 'empty'}` });
      return;
    }
    const imgBuf = await readBinaryBody(req, MAX_SHOT_BYTES, 'Screenshot');
    if (!imgBuf || imgBuf.length < 64) {
      sendJson(res, 400, { ok: false, error: 'Empty image payload' });
      return;
    }
    if (!isValidImageBytes(imgBuf, rawCt)) {
      sendJson(res, 400, { ok: false, error: `Invalid or corrupted image bytes for ${rawCt}` });
      return;
    }
    const safeId = String(comment.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    if (!safeId) {
      sendJson(res, 400, { ok: false, error: 'Invalid comment id' });
      return;
    }
    const shotsRoot = getProjectCommentShotsDir(store);
    fs.mkdirSync(shotsRoot, { recursive: true });
    const nextFileName = `${safeId}.${ext}`;
    const targetPath = path.join(shotsRoot, nextFileName);
    const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmpPath, imgBuf, { mode: 0o600 });
    fs.renameSync(tmpPath, targetPath);
    if (comment.shotFile && comment.shotFile !== nextFileName) {
      const oldPath = resolveSafeStaticFile(shotsRoot, comment.shotFile);
      if (oldPath && fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    comment.shotFile = nextFileName;
    comment.shotMime = rawCt;
    comment.updatedAt = now;
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      comment: isFreeEdition ? projectFreeComment(comment) : comment,
      shotFile: nextFileName,
    });
    return;
  }

  const replyShotMatch = pathname.match(/^\/api\/comments\/([^/]+)\/replies\/([^/]+)\/shot$/);
  if (replyShotMatch && (req.method === 'GET' || req.method === 'HEAD')) {
    const commentId = decodeURIComponent(replyShotMatch[1]);
    const replyId = decodeURIComponent(replyShotMatch[2]);
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const comment = store.state.comments.find((c) => c.id === commentId);
    const reply = comment && Array.isArray(comment.replies) ? comment.replies.find((r) => r.id === replyId) : null;
    if (!reply || !reply.shotFile) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    const shotsRoot = getProjectCommentShotsDir(store);
    const filePath = resolveSafeStaticFile(shotsRoot, reply.shotFile);
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    if (!ALLOWED_SHOT_EXTS.includes(ext)) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    streamStaticFile(req, res, filePath, {
      'Content-Type': MIME_TYPES[ext] || 'image/webp',
      'Cache-Control': 'private, max-age=300',
    });
    return;
  }

  if (replyShotMatch && req.method === 'POST') {
    const commentId = decodeURIComponent(replyShotMatch[1]);
    const replyId = decodeURIComponent(replyShotMatch[2]);
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const comment = store.state.comments.find((c) => c.id === commentId);
    const reply = comment && Array.isArray(comment.replies) ? comment.replies.find((r) => r.id === replyId) : null;
    if (!reply) {
      sendJson(res, 404, { ok: false, error: `Reply not found: ${replyId}` });
      return;
    }
    const rawCt = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const ext = ALLOWED_SHOT_MIME_EXT[rawCt];
    if (!ext) {
      sendJson(res, 415, { ok: false, error: `Unsupported image format: ${rawCt || 'empty'}` });
      return;
    }
    const imgBuf = await readBinaryBody(req, MAX_SHOT_BYTES, 'Screenshot');
    if (!imgBuf || imgBuf.length < 64) {
      sendJson(res, 400, { ok: false, error: 'Empty image payload' });
      return;
    }
    if (!isValidImageBytes(imgBuf, rawCt)) {
      sendJson(res, 400, { ok: false, error: `Invalid or corrupted image bytes for ${rawCt}` });
      return;
    }
    const safeCid = String(comment.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const safeRid = String(reply.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!safeCid || !safeRid) {
      sendJson(res, 400, { ok: false, error: 'Invalid comment or reply id' });
      return;
    }
    const shotsRoot = getProjectCommentShotsDir(store);
    fs.mkdirSync(shotsRoot, { recursive: true });
    const nextFileName = `${safeCid}__${safeRid}.${ext}`;
    const targetPath = path.join(shotsRoot, nextFileName);
    const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmpPath, imgBuf, { mode: 0o600 });
    fs.renameSync(tmpPath, targetPath);
    if (reply.shotFile && reply.shotFile !== nextFileName) {
      const oldPath = resolveSafeStaticFile(shotsRoot, reply.shotFile);
      if (oldPath && fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    reply.shotFile = nextFileName;
    reply.shotMime = rawCt;
    comment.updatedAt = now;
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      reply,
      comment,
      shotFile: nextFileName,
    });
    return;
  }
  return false;
}

export { handleShotsUploads };
