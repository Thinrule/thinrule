import crypto from 'node:crypto';

function stableJsonForHash(val) {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map(stableJsonForHash).join(',')}]`;
  const keys = Object.keys(val).filter((k) => val[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJsonForHash(val[k])}`).join(',')}}`;
}

function hashRestIdempotencyPayload(obj) {
  return crypto.createHash('sha256').update(stableJsonForHash(obj), 'utf8').digest('hex').slice(0, 32);
}

function getRestIdempotencyEntry(store, scope, key) {
  if (!key) return null;
  const log = store?.state?.idempotencyLog;
  if (!log || typeof log !== 'object') return null;
  const fullKey = `${scope}:${key}`;
  return Object.prototype.hasOwnProperty.call(log, fullKey) ? log[fullKey] : null;
}

function saveRestIdempotencyEntry(store, scope, key, hash, result) {
  if (!key) return;
  if (!store.state.idempotencyLog || typeof store.state.idempotencyLog !== 'object') {
    store.state.idempotencyLog = {};
  }
  const log = store.state.idempotencyLog;
  log[`${scope}:${key}`] = { hash, result, createdAt: new Date().toISOString() };
  const keys = Object.keys(log);
  if (keys.length > 500) {
    keys
      .sort((a, b) => String(log[a]?.createdAt || '').localeCompare(String(log[b]?.createdAt || '')))
      .slice(0, keys.length - 500)
      .forEach((k) => delete log[k]);
  }
}

export { hashRestIdempotencyPayload, getRestIdempotencyEntry, saveRestIdempotencyEntry };
