import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function createFaults(ctx) {
  const { dataDir } = ctx;

  const MAX_FAULTS = 200;
  const FAULT_DEDUP_WINDOW_MS = 60_000;
  const faultLogPath = path.join(dataDir, 'fault-log.json');

  function redactFaultText(val, maxLen = 600) {
    let s = String(val ?? '').replace(/\u0000/g, '').trim();
    if (!s) return '';
    s = s
      .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 [REDACTED]')
      .replace(/\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[JWT_REDACTED]')
      .replace(/\b(?:tr_pat|tr_oat|thr|vp_pat|vpk)_[A-Za-z0-9_-]+/g, 'tr_token_[REDACTED]')
      .replace(/\b(?:thinrule_session|board_session)=([^\s;,&"']+)/gi, (m) => `${m.split('=')[0]}=[REDACTED]`)
      .replace(
        /("?(?:password|passwd|secret|token|cookie|authorization|api[_-]?key)"?\s*:\s*)"([^"\\]*(?:\\.[^"\\]*)*)"/gi,
        '$1"[REDACTED]"'
      )
      .replace(
        /\b(password|passwd|secret|token|cookie|authorization|api[_-]?key)\s*([:=])\s*([^\s,&;"'{}[\]]+)/gi,
        '$1$2[REDACTED]'
      )
      .replace(/([?&]code=)([^&\s#]+)/gi, '$1[REDACTED]');
    return s.length > maxLen ? `${s.slice(0, maxLen - 1)}\u2026` : s;
  }

  function sanitizeFaultItem(raw, defaults = {}) {
    if (!raw || typeof raw !== 'object') return null;
    const message = redactFaultText(raw.message || raw.error || '', 500);
    if (!message) return null;
    const allowedSources = new Set(['client', 'iframe', 'server']);
    const allowedLevels = new Set(['error', 'warn']);
    const allowedKinds = new Set(['js', 'promise', 'console', 'network', 'http_5xx']);
    const source = allowedSources.has(raw.source) ? raw.source : allowedSources.has(defaults.source) ? defaults.source : 'client';
    const level = allowedLevels.has(raw.level) ? raw.level : 'error';
    const kind = allowedKinds.has(raw.kind) ? raw.kind : 'js';
    const stack = redactFaultText(raw.stack || '', 2000);
    const url = redactFaultText(raw.url || '', 320);
    const method = redactFaultText(raw.method || '', 12).toUpperCase();
    const statusNum = Number(raw.status);
    const status = Number.isFinite(statusNum) && statusNum >= 100 && statusNum <= 599 ? Math.round(statusNum) : null;
    const projectId = redactFaultText(raw.projectId ?? defaults.projectId ?? '', 64);
    const screenId = redactFaultText(raw.screenId ?? defaults.screenId ?? '', 128);
    const presetId = redactFaultText(raw.presetId ?? defaults.presetId ?? '', 80);
    const chrome = raw.chrome === 'light' || raw.chrome === 'dark' ? raw.chrome : '';
    const author = redactFaultText(defaults.author ?? raw.author ?? '', 64);
    const userAgent = redactFaultText(defaults.userAgent ?? raw.userAgent ?? '', 180);
    const rawCrumbs = Array.isArray(raw.breadcrumbs) ? raw.breadcrumbs : [];
    const breadcrumbs = rawCrumbs
      .slice(-10)
      .map((b) => {
        if (typeof b === 'string') return redactFaultText(b, 160);
        if (b && typeof b === 'object') {
          const label = redactFaultText(b.label || b.action || b.target || '', 140);
          const at = redactFaultText(b.at || b.ts || '', 32);
          return label ? (at ? `${at} ${label}` : label) : '';
        }
        return '';
      })
      .filter(Boolean);
    const nowIso = new Date().toISOString();
    return {
      id: `flt_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      ts: nowIso,
      lastSeenAt: nowIso,
      count: 1,
      source,
      level,
      kind,
      message,
      ...(stack ? { stack } : {}),
      ...(url ? { url } : {}),
      ...(method ? { method } : {}),
      ...(status !== null ? { status } : {}),
      ...(projectId ? { projectId } : {}),
      ...(screenId ? { screenId } : {}),
      ...(presetId ? { presetId } : {}),
      ...(chrome ? { chrome } : {}),
      ...(author ? { author } : {}),
      ...(userAgent ? { userAgent } : {}),
      ...(breadcrumbs.length > 0 ? { breadcrumbs } : {}),
    };
  }

  function createFaultLogStore() {
    let items = [];
    try {
      if (fs.existsSync(faultLogPath)) {
        const parsed = JSON.parse(fs.readFileSync(faultLogPath, 'utf8'));
        if (Array.isArray(parsed)) items = parsed.slice(0, MAX_FAULTS);
      }
    } catch {
      items = [];
    }

    function persist() {
      try {
        fs.mkdirSync(dataDir, { recursive: true });
        const tmp = `${faultLogPath}.${process.pid}.${crypto.randomBytes(3).toString('hex')}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(items, null, 2) + '\n', { mode: 0o600 });
        fs.renameSync(tmp, faultLogPath);
      } catch {
        // Non-fatal: never crash board because fault log write failed
      }
    }

    return {
      count() {
        return items.length;
      },
      record(raw, defaults = {}) {
        const entry = sanitizeFaultItem(raw, defaults);
        if (!entry) return null;
        const nowMs = Date.now();
        const dup = items.find((x) => {
          if (!x) return false;
          if (x.source !== entry.source || x.kind !== entry.kind || x.message !== entry.message) return false;
          if ((x.screenId || '') !== (entry.screenId || '') || (x.projectId || '') !== (entry.projectId || '')) return false;
          const prevMs = Date.parse(x.lastSeenAt || x.ts || '');
          return Number.isFinite(prevMs) && nowMs - prevMs <= FAULT_DEDUP_WINDOW_MS;
        });
        if (dup) {
          dup.count = Math.min(9999, Number(dup.count || 1) + 1);
          dup.lastSeenAt = entry.ts;
          if (entry.breadcrumbs?.length) dup.breadcrumbs = entry.breadcrumbs;
          if (entry.stack && !dup.stack) dup.stack = entry.stack;
          items = [dup, ...items.filter((x) => x !== dup)].slice(0, MAX_FAULTS);
          persist();
          return dup;
        }
        items.unshift(entry);
        if (items.length > MAX_FAULTS) items.length = MAX_FAULTS;
        persist();
        return entry;
      },
      list({ source = 'all', project = '', limit = 50, filterFn = null } = {}) {
        const lim = Math.max(1, Math.min(200, Number(limit) || 50));
        const src = String(source || 'all').trim().toLowerCase();
        const proj = String(project || '').trim();
        const filtered = items.filter((x) => {
          if (!x) return false;
          if (src && src !== 'all' && x.source !== src) return false;
          if (proj && (x.projectId || '') !== proj) return false;
          if (typeof filterFn === 'function' && !filterFn(x)) return false;
          return true;
        });
        return { total: filtered.length, items: filtered.slice(0, lim) };
      },
      clear() {
        items = [];
        persist();
      },
    };
  }

  const faultLog = createFaultLogStore();

  return { redactFaultText, faultLog };
}

export { createFaults };
