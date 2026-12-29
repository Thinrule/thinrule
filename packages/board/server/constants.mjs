const VALID_VERDICTS = Object.freeze(['ok', 'changes', 'remove', 'discuss']);
const VALID_LIFECYCLES = Object.freeze(['as_is', 'in_edits', 'awaiting_review', 'ready_for_dev', 'in_prod']);
const VALID_PRIORITIES = Object.freeze(['urgent', 'now', 'next', 'later', 'backlog']);
const VALID_ROLES = Object.freeze(['owner', 'team']);
const VALID_COMMENT_STATUSES = Object.freeze(['open', 'in_progress', 'ready_for_review', 'resolved', 'reopened']);
const COOKIE_NAME = 'thinrule_session';
const LOGOUT_COOKIE_NAME = 'thinrule_logged_out';
const MIN_SESSION_SECRET_BYTES = 32;
const MAX_BODY_BYTES = 1024 * 256;
const MAX_MCP_BODY_BYTES = 8 * 1024 * 1024;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_SHOT_BYTES = 5 * 1024 * 1024;
const MAX_ATTACHMENTS_PER_MSG = 6;
const THREAD_SUMMARY_MIN_MESSAGES = 3;
const ALLOWED_AUDIO_MIME_EXT = Object.freeze({
  __proto__: null,
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
});
const ALLOWED_SHOT_MIME_EXT = Object.freeze({
  __proto__: null,
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
});
const MAX_BACKUPS = 10;
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const DEFAULT_AUTH_RATE_LIMIT_MAX = 10;
const DEFAULT_AUTH_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const BACKUP_MIN_INTERVAL_MS = 15 * 1000;
const SECURITY_HEADERS = Object.freeze({
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'no-referrer',
});

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
});

const ALLOWED_SHOT_EXTS = Object.freeze(['.webp', '.png', '.jpg', '.jpeg', '.svg']);

export {
  VALID_VERDICTS, VALID_LIFECYCLES, VALID_PRIORITIES, VALID_ROLES, VALID_COMMENT_STATUSES,
  COOKIE_NAME, LOGOUT_COOKIE_NAME, MIN_SESSION_SECRET_BYTES, MAX_BODY_BYTES, MAX_MCP_BODY_BYTES,
  MAX_AUDIO_BYTES, MAX_SHOT_BYTES, MAX_ATTACHMENTS_PER_MSG, THREAD_SUMMARY_MIN_MESSAGES,
  ALLOWED_AUDIO_MIME_EXT, ALLOWED_SHOT_MIME_EXT, MAX_BACKUPS, SESSION_TTL_MS,
  DEFAULT_AUTH_RATE_LIMIT_MAX, DEFAULT_AUTH_RATE_LIMIT_WINDOW_MS, BACKUP_MIN_INTERVAL_MS,
  SECURITY_HEADERS, MIME_TYPES, ALLOWED_SHOT_EXTS,
};
