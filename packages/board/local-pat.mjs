/**
 * Local Personal Access Tokens (tr_pat_) for Thinrule MCP (available in Solo & Team).
 * Enforces 0700 directory permissions, 0600 file permissions, default 90-day TTL,
 * email/owner isolation, and strict /mcp resource scoping.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DEFAULT_PAT_TTL_DAYS = 90;
const MIN_PAT_TTL_DAYS = 1;
const MAX_PAT_TTL_DAYS = 365;

function timingSafeEquals(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a), 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(String(b), 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function sha256Hex(raw) {
  return crypto.createHash('sha256').update(String(raw), 'utf8').digest('hex');
}

export function hardenPrivateDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(dirPath, 0o700);
  } catch {
    // Non-POSIX fs ignore
  }
}

export function hardenPrivateFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Non-POSIX fs ignore
  }
}

export function atomicWritePrivateJson(filePath, obj) {
  const dir = path.dirname(filePath);
  hardenPrivateDir(dir);
  const tmp = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), { encoding: 'utf8', mode: 0o600 });
  hardenPrivateFile(tmp);
  fs.renameSync(tmp, filePath);
  hardenPrivateFile(filePath);
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

export function createPersonalTokenStore({ dataDir }) {
  const tokensPath = path.join(dataDir, 'mcp-tokens.json');
  hardenPrivateDir(dataDir);
  hardenPrivateFile(tokensPath);

  let patRecords = readJsonSafe(tokensPath, []);
  if (!Array.isArray(patRecords)) patRecords = [];

  function clampTtlDays(raw) {
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return DEFAULT_PAT_TTL_DAYS;
    return Math.max(MIN_PAT_TTL_DAYS, Math.min(MAX_PAT_TTL_DAYS, Math.floor(num)));
  }

  function createPersonalToken({ author, email = '', role = 'team', label = 'MCP Token', ttlDays = DEFAULT_PAT_TTL_DAYS } = {}) {
    const rawSecret = `tr_pat_${crypto.randomBytes(24).toString('base64url')}`;
    const nowMs = Date.now();
    const days = clampTtlDays(ttlDays);
    const expiresAt = new Date(nowMs + days * 24 * 60 * 60 * 1000).toISOString();
    const record = {
      id: `tok_${nowMs.toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
      prefix: rawSecret.slice(0, 14),
      tokenHash: sha256Hex(rawSecret),
      label: String(label || 'MCP Token').replaceAll('\u2014', '-').trim().slice(0, 64) || 'MCP Token',
      author: String(author || 'User').slice(0, 64),
      email: String(email || '').slice(0, 120),
      role: role === 'owner' ? 'owner' : 'team',
      createdAt: new Date(nowMs).toISOString(),
      expiresAt,
      lastUsedAt: null,
    };
    patRecords.push(record);
    atomicWritePrivateJson(tokensPath, patRecords);
    return {
      token: rawSecret,
      record: {
        id: record.id,
        prefix: record.prefix,
        label: record.label,
        author: record.author,
        email: record.email,
        role: record.role,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        lastUsedAt: record.lastUsedAt,
      },
    };
  }

  function listPersonalTokens(session) {
    const isOwner = session?.role === 'owner';
    const sessionEmail = normalizeEmail(session?.email);
    return patRecords
      .filter((r) => isOwner || (sessionEmail && normalizeEmail(r.email) === sessionEmail))
      .map((r) => ({
        id: r.id,
        prefix: r.prefix,
        label: r.label,
        author: r.author,
        email: r.email,
        role: r.role,
        createdAt: r.createdAt,
        expiresAt: r.expiresAt || null,
        lastUsedAt: r.lastUsedAt,
      }));
  }

  function revokePersonalToken(id, session) {
    const idx = patRecords.findIndex((r) => r.id === id);
    if (idx < 0) return false;
    const rec = patRecords[idx];
    const sessionEmail = normalizeEmail(session?.email);
    const allowed =
      session?.role === 'owner' ||
      (sessionEmail && normalizeEmail(rec.email) === sessionEmail);
    if (!allowed) return false;
    patRecords.splice(idx, 1);
    atomicWritePrivateJson(tokensPath, patRecords);
    return true;
  }

  function verifyPersonalToken(rawToken, { resource = 'mcp', nowMs = Date.now() } = {}) {
    if (!rawToken || typeof rawToken !== 'string' || !rawToken.startsWith('tr_pat_')) return null;
    if (resource !== 'mcp') return null;
    const hashed = sha256Hex(rawToken);
    const found = patRecords.find((r) => timingSafeEquals(r.tokenHash, hashed));
    if (!found) return null;
    if (found.expiresAt) {
      const expMs = Date.parse(found.expiresAt);
      if (Number.isFinite(expMs) && nowMs > expMs) return null;
    } else if (found.createdAt) {
      const createdMs = Date.parse(found.createdAt);
      if (Number.isFinite(createdMs) && nowMs > createdMs + DEFAULT_PAT_TTL_DAYS * 24 * 60 * 60 * 1000) {
        return null;
      }
    }
    found.lastUsedAt = new Date(nowMs).toISOString();
    try {
      atomicWritePrivateJson(tokensPath, patRecords);
    } catch {
      // non-fatal
    }
    return {
      author: found.author,
      email: found.email || '',
      role: found.role === 'owner' ? 'owner' : 'team',
      scope: 'mcp:read mcp:write',
      aud: 'mcp',
      authMethod: 'pat',
    };
  }

  function verifyBearerToken(rawHeader, opts = {}) {
    if (!rawHeader || typeof rawHeader !== 'string') return null;
    const m = rawHeader.match(/^Bearer\s+(.+)$/i);
    if (!m) return null;
    const token = m[1].trim();
    if (!token) return null;
    return verifyPersonalToken(token, opts);
  }

  return {
    createPersonalToken,
    listPersonalTokens,
    revokePersonalToken,
    verifyPersonalToken,
    verifyBearerToken,
  };
}
