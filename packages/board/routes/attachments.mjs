import { readBinaryBody, isValidImageBytes } from '../http/body.mjs';
import { sendJson, sendPlain } from '../http/responses.mjs';
import { resolveSafeStaticFile, streamStaticFile } from '../http/static.mjs';
import {
  MAX_ATTACHMENTS_PER_MSG, ALLOWED_SHOT_MIME_EXT, MAX_SHOT_BYTES, ALLOWED_SHOT_EXTS, MIME_TYPES,
} from '../server/constants.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

async function handleAttachments(ctx, { pathname, req, res, queryProject, session }) {
  const { resolveAuthorizedProjectStore, getProjectCommentShotsDir } = ctx;

  const cmtAttPostMatch = pathname.match(/^\/api\/comments\/([^/]+)\/attachments$/);
  if (cmtAttPostMatch && req.method === 'POST') {
    const commentId = decodeURIComponent(cmtAttPostMatch[1]);
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const comment = store.findComment(commentId);
    if (!comment) {
      sendJson(res, 404, { ok: false, error: `Comment not found: ${commentId}` });
      return;
    }
    const existingCount = (comment.shotFile ? 1 : 0) + (Array.isArray(comment.attachments) ? comment.attachments.length : 0);
    if (existingCount >= MAX_ATTACHMENTS_PER_MSG) {
      sendJson(res, 400, { ok: false, error: `Maximum ${MAX_ATTACHMENTS_PER_MSG} images per message` });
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
    const attId = `att_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const shotsRoot = getProjectCommentShotsDir(store);
    fs.mkdirSync(shotsRoot, { recursive: true });
    const nextFileName = `${safeCid}__${attId}.${ext}`;
    const targetPath = path.join(shotsRoot, nextFileName);
    const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmpPath, imgBuf, { mode: 0o600 });
    fs.renameSync(tmpPath, targetPath);
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    if (!Array.isArray(comment.attachments)) comment.attachments = [];
    const attachment = { id: attId, file: nextFileName, mime: rawCt, createdAt: now };
    comment.attachments.push(attachment);
    comment.updatedAt = now;
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, { ok: true, projectId: store.cfg.id, attachment, comment });
    return;
  }

  const cmtAttGetMatch = pathname.match(/^\/api\/comments\/([^/]+)\/attachments\/([^/]+)$/);
  if (cmtAttGetMatch && (req.method === 'GET' || req.method === 'HEAD')) {
    const commentId = decodeURIComponent(cmtAttGetMatch[1]);
    const attId = decodeURIComponent(cmtAttGetMatch[2]);
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const comment = store.state.comments.find((c) => c.id === commentId);
    const att = comment && Array.isArray(comment.attachments) ? comment.attachments.find((a) => a && a.id === attId) : null;
    if (!att || !att.file) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    const shotsRoot = getProjectCommentShotsDir(store);
    const filePath = resolveSafeStaticFile(shotsRoot, att.file);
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

  const rplAttPostMatch = pathname.match(/^\/api\/comments\/([^/]+)\/replies\/([^/]+)\/attachments$/);
  if (rplAttPostMatch && req.method === 'POST') {
    const commentId = decodeURIComponent(rplAttPostMatch[1]);
    const replyId = decodeURIComponent(rplAttPostMatch[2]);
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const comment = store.state.comments.find((c) => c.id === commentId);
    const reply = comment && Array.isArray(comment.replies) ? comment.replies.find((r) => r.id === replyId) : null;
    if (!reply) {
      sendJson(res, 404, { ok: false, error: `Reply not found: ${replyId}` });
      return;
    }
    const existingCount = (reply.shotFile ? 1 : 0) + (Array.isArray(reply.attachments) ? reply.attachments.length : 0);
    if (existingCount >= MAX_ATTACHMENTS_PER_MSG) {
      sendJson(res, 400, { ok: false, error: `Maximum ${MAX_ATTACHMENTS_PER_MSG} images per message` });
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
    const safeCid = String(comment.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    const safeRid = String(reply.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    const attId = `att_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const shotsRoot = getProjectCommentShotsDir(store);
    fs.mkdirSync(shotsRoot, { recursive: true });
    const nextFileName = `${safeCid}__${safeRid}__${attId}.${ext}`;
    const targetPath = path.join(shotsRoot, nextFileName);
    const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmpPath, imgBuf, { mode: 0o600 });
    fs.renameSync(tmpPath, targetPath);
    const now = new Date().toISOString();
    const beforeSnapshot = store.snapshotMutableState();
    if (!Array.isArray(reply.attachments)) reply.attachments = [];
    const attachment = { id: attId, file: nextFileName, mime: rawCt, createdAt: now };
    reply.attachments.push(attachment);
    comment.updatedAt = now;
    await store.persistOrRevert(beforeSnapshot);
    sendJson(res, 200, { ok: true, projectId: store.cfg.id, attachment, reply, comment });
    return;
  }

  const rplAttGetMatch = pathname.match(/^\/api\/comments\/([^/]+)\/replies\/([^/]+)\/attachments\/([^/]+)$/);
  if (rplAttGetMatch && (req.method === 'GET' || req.method === 'HEAD')) {
    const commentId = decodeURIComponent(rplAttGetMatch[1]);
    const replyId = decodeURIComponent(rplAttGetMatch[2]);
    const attId = decodeURIComponent(rplAttGetMatch[3]);
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const comment = store.state.comments.find((c) => c.id === commentId);
    const reply = comment && Array.isArray(comment.replies) ? comment.replies.find((r) => r.id === replyId) : null;
    const att = reply && Array.isArray(reply.attachments) ? reply.attachments.find((a) => a && a.id === attId) : null;
    if (!att || !att.file) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    const shotsRoot = getProjectCommentShotsDir(store);
    const filePath = resolveSafeStaticFile(shotsRoot, att.file);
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
  return false;
}

export { handleAttachments };
