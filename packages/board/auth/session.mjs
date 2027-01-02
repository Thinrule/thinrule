import { hardenPrivateDir, hardenPrivateFile } from '../local-pat.mjs';
import { VALID_ROLES, SESSION_TTL_MS, MIN_SESSION_SECRET_BYTES } from '../server/constants.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function timingSafeEquals(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a), 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(String(b), 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signPayload(payloadB64, secret) {
  return crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

function createAuthToken(author, role, secret, email = '') {
  const payload = {
    author: String(author || 'Owner').slice(0, 64),
    role: VALID_ROLES.includes(role) ? role : 'team',
    email: String(email || '').slice(0, 120),
    iat: Date.now(),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

function verifyAuthToken(token, secret, ttlMs = SESSION_TTL_MS, nowMs = Date.now()) {
  if (!token || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const payloadB64 = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = signPayload(payloadB64, secret);
  if (!timingSafeEquals(sig, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!data || typeof data !== 'object') return null;
    if (typeof data.iat !== 'number' || !Number.isFinite(data.iat)) return null;
    const ageMs = nowMs - data.iat;
    if (ageMs < -60_000 || ageMs > ttlMs) return null;
    return {
      author: String(data.author || 'Team'),
      email: typeof data.email === 'string' ? data.email : '',
      role: VALID_ROLES.includes(data.role) ? data.role : 'team',
      authMethod: 'cookie',
    };
  } catch {
    return null;
  }
}

function parseCookies(headerValue) {
  const out = {};
  if (!headerValue) return out;
  for (const part of String(headerValue).split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function loadOrCreateSessionSecret(dataDir, explicitSecret = '', { ephemeral = false } = {}) {
  const candidate = String(explicitSecret || '').trim();
  if (candidate && Buffer.byteLength(candidate, 'utf8') >= MIN_SESSION_SECRET_BYTES) {
    return candidate;
  }
  if (ephemeral) {
    return crypto.randomBytes(32).toString('hex');
  }
  hardenPrivateDir(dataDir);
  const secretPath = path.join(dataDir, '.session-secret');
  try {
    if (fs.existsSync(secretPath)) {
      hardenPrivateFile(secretPath);
      const saved = fs.readFileSync(secretPath, 'utf8').trim();
      if (Buffer.byteLength(saved, 'utf8') >= MIN_SESSION_SECRET_BYTES) {
        return saved;
      }
    }
  } catch {
    // Regenerate cleanly below
  }
  const fresh = crypto.randomBytes(32).toString('hex');
  const tmp = `${secretPath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  fs.writeFileSync(tmp, `${fresh}\n`, { encoding: 'utf8', mode: 0o600 });
  hardenPrivateFile(tmp);
  fs.renameSync(tmp, secretPath);
  hardenPrivateFile(secretPath);
  return fresh;
}

function inferRole(author, explicitRole) {
  const ownerNames = Array.from(
    String(process.env.THINRULE_OWNER_NAMES || 'owner,admin,lead,founder')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  if (explicitRole && VALID_ROLES.includes(explicitRole)) return explicitRole;
  const norm = String(author || '').trim().toLowerCase();
  if (!norm) return 'team';
  if (ownerNames.includes(norm)) return 'owner';
  for (const name of ownerNames) {
    if (norm.startsWith(`${name} `) || norm.includes('(owner)')) return 'owner';
  }
  return 'team';
}

export {
  timingSafeEquals, createAuthToken, verifyAuthToken, parseCookies, loadOrCreateSessionSecret,
  inferRole,
};
