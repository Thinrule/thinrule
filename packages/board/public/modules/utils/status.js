import { state } from '../core/store.js';

export const VERDICTS = [
  { id: 'ok', label: 'Approved', icon: 'check' },
  { id: 'changes', label: 'Changes', icon: 'edit' },
  { id: 'remove', label: 'Remove', icon: 'x' },
  { id: 'discuss', label: 'Question', icon: 'help' },
];

export const PIPELINE = [
  { id: 'urgent', label: 'Urgent' },
  { id: 'now', label: 'Next build' },
  { id: 'next', label: 'Upcoming' },
  { id: 'later', label: 'Later' },
  { id: 'backlog', label: 'Backlog' },
];

export const LIFECYCLES = [
  {
    id: 'ready_for_dev',
    label: 'To Review',
    color: '#ef5347',
    tip: 'To Review (your turn)||Agent replied or shipped an update.||Inspect the result, pick a variant, reply, or resolve.',
  },
  {
    id: 'awaiting_review',
    label: 'In Work',
    color: '#7aa2d4',
    tip: 'In Work (agent turn)||Open comments or tasks waiting for an agent response.||Included in Copy comments; moves to To Review once answered.',
  },
  {
    id: 'as_is',
    label: 'Unreviewed',
    color: '#71717a',
    tip: 'Unreviewed||No active threads yet, screen not yet approved.||Inspect and click Approve (A) when ready.',
  },
  {
    id: 'in_prod',
    label: 'Approved',
    color: '#34d399',
    tip: 'Approved||No active threads and screen is approved.||Any new comment automatically clears approval.',
  },
];

export function normalizeLifecyclesMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v && typeof v === 'object' && v.lifecycleStatus === 'in_edits') {
      out[k] = { ...v, lifecycleStatus: 'awaiting_review' };
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function lsTip(id) {
  const norm = id === 'in_edits' ? 'awaiting_review' : id;
  const item = LIFECYCLES.find((l) => l.id === norm);
  return item ? item.tip : norm;
}

export function getCommentUid(c) {
  if (!c) return '';
  if (c.uid) return String(c.uid);
  const prefix = state.projectMeta?.uidPrefix || 'TR';
  return `${prefix}-${c.seq || c.number || 1}`;
}

export function getCommentPinLabel(c) {
  if (c?.textEdit) return 'T';
  return getCommentUid(c);
}

export const COMMENT_STATUSES = [
  { id: 'in_progress', label: 'In Work' },
  { id: 'ready_for_review', label: 'To Review' },
  { id: 'resolved', label: 'Resolved' },
];

const COMMENT_STATUS_IDS = new Set(COMMENT_STATUSES.map((s) => s.id));

export function getCommentStatus(c) {
  const raw = String(c?.status || '').trim();
  if (!raw || raw === 'open' || raw === 'reopened') return 'in_progress';
  return COMMENT_STATUS_IDS.has(raw) ? raw : 'in_progress';
}

export function commentStatusLabel(st) {
  const norm = !st || st === 'open' || st === 'reopened' ? 'in_progress' : st;
  return COMMENT_STATUSES.find((s) => s.id === norm)?.label || 'In Work';
}

const COMPONENT_TARGET_LABELS = {
  'demo-billing-a:header-bar': 'Scale Plan header',
  'demo-billing-b:header-bar': 'Scale Plan header',
  'demo-api-keys:revoke-action': 'Revoke key action',
  'ux-states-gap': 'Missing states',
};

export function formatComponentTargetLabel(rawKey) {
  const key = String(rawKey || '').replaceAll('\u2014', '-').trim();
  if (!key) return 'Screen area';
  if (COMPONENT_TARGET_LABELS[key]) return COMPONENT_TARGET_LABELS[key];
  let clean = key;
  const colonIdx = clean.indexOf(':');
  if (colonIdx > 0) {
    const after = clean.slice(colonIdx + 1).trim();
    if (after && after.toLowerCase() !== 'frame') {
      clean = after;
    } else {
      clean = clean.slice(0, colonIdx).trim();
    }
  }
  clean = clean
    .replace(/^demo-/, '')
    .replace(/[:/_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Screen area';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function prioLabel(id) {
  return PIPELINE.find((p) => p.id === id)?.label || id;
}
