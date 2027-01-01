import { state } from '../core/store.js';

// Built-in Fault Telemetry + Last 10 Breadcrumbs + Iframe Runtime Capture
const recentBreadcrumbs = [];
const iframeFaultBuffer = [];
const recentFaultSentAt = new Map();

function pushBreadcrumb(label) {
  const clean = String(label || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  if (!clean) return;
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  recentBreadcrumbs.push(`${hh}:${mm}:${ss} ${clean}`);
  if (recentBreadcrumbs.length > 10) recentBreadcrumbs.shift();
}

export function recordIframeFaultLocally(entry) {
  const nowMs = Date.now();
  const item = {
    ts: new Date(nowMs).toISOString(),
    tsMs: nowMs,
    source: 'iframe',
    kind: entry.kind || 'console',
    message: String(entry.message || '').slice(0, 420),
    stack: String(entry.stack || '').slice(0, 900),
    url: String(entry.url || '').slice(0, 260),
    method: String(entry.method || '').slice(0, 12).toUpperCase(),
    status: Number.isFinite(Number(entry.status)) ? Number(entry.status) : null,
    screenId: state.activeScreenId || '',
    presetId: state.activePresetId || '',
  };
  if (!item.message) return;
  const prev = iframeFaultBuffer[iframeFaultBuffer.length - 1];
  if (prev && prev.kind === item.kind && prev.message === item.message && nowMs - prev.tsMs < 3000) {
    return;
  }
  iframeFaultBuffer.push(item);
  while (iframeFaultBuffer.length > 24) iframeFaultBuffer.shift();
}

export function collectRecentPinFaults(screenId) {
  const cutoff = Date.now() - 120_000;
  return iframeFaultBuffer
    .filter((f) => f && f.tsMs >= cutoff && (!screenId || !f.screenId || f.screenId === screenId))
    .slice(-8)
    .map(({ ts, source, kind, message, stack, url, method, status }) => ({
      ts,
      source,
      kind,
      message,
      ...(stack ? { stack } : {}),
      ...(url ? { url } : {}),
      ...(method ? { method } : {}),
      ...(status !== null ? { status } : {}),
    }));
}

function isBenignBrowserNoise(msg) {
  return /ResizeObserver loop (?:completed with undelivered notifications|limit exceeded)/i.test(String(msg || ''));
}

export function reportBoardFault(entry) {
  if (!state.session) return;
  const msg = String(entry?.message || '').trim().slice(0, 500);
  if (!msg || isBenignBrowserNoise(msg)) return;
  const key = `${entry.source || 'client'}|${entry.kind || 'js'}|${msg}|${state.activeScreenId || ''}`;
  const now = Date.now();
  const prevAt = recentFaultSentAt.get(key) || 0;
  if (now - prevAt < 5000) return;
  recentFaultSentAt.set(key, now);
  if (recentFaultSentAt.size > 60) {
    const firstKey = recentFaultSentAt.keys().next().value;
    if (firstKey) recentFaultSentAt.delete(firstKey);
  }
  const payload = {
    source: entry.source || 'client',
    level: entry.level || 'error',
    kind: entry.kind || 'js',
    message: msg,
    stack: String(entry.stack || '').slice(0, 2000),
    url: String(entry.url || window.location.pathname + window.location.search).slice(0, 320),
    method: String(entry.method || '').slice(0, 12),
    status: Number.isFinite(Number(entry.status)) ? Number(entry.status) : null,
    projectId: state.projectId || '',
    screenId: state.activeScreenId || '',
    presetId: state.activePresetId || '',
    chrome: state.chrome || 'dark',
    breadcrumbs: recentBreadcrumbs.slice(-10),
  };
  try {
    fetch('./api/faults', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.total === 'number' && state.session?.role === 'owner') {
          state.faultCount = data.total;
        }
      })
      .catch(() => {});
  } catch {
    // never fail caller
  }
}

export function bindFaultCapture() {
  document.addEventListener(
    'click',
    (ev) => {
      try {
        const btn = ev.target?.closest?.('button, a, [role="tab"], [data-screen-id], [data-preset-id], [data-mode]');
        if (!btn) return;
        const tag = btn.tagName.toLowerCase();
        const label = (
          btn.getAttribute('aria-label') ||
          btn.dataset.screenId ||
          btn.dataset.presetId ||
          btn.textContent ||
          ''
        )
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 64);
        if (label) pushBreadcrumb(`[${tag}] ${label}`);
      } catch {
        // ignore
      }
    },
    true
  );

  window.addEventListener('error', (ev) => {
    const message = ev?.message || ev?.error?.message || 'Board JS error';
    const stack = ev?.error?.stack || (ev?.filename ? `${ev.filename}:${ev.lineno || 0}:${ev.colno || 0}` : '');
    reportBoardFault({ source: 'client', kind: 'js', message, stack });
  });

  window.addEventListener('unhandledrejection', (ev) => {
    const reason = ev?.reason;
    const message = reason?.message || (typeof reason === 'string' ? reason : 'Board unhandled rejection');
    if (/AbortError/i.test(String(message))) return;
    reportBoardFault({ source: 'client', kind: 'promise', message, stack: reason?.stack || '' });
  });
}
