import { getCommentUid } from './status.js';
import { state } from '../core/store.js';

export function formatShortClock(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatReleaseAreaLabel(rawTrack, rawRepo = '') {
  const tr = String(rawTrack || '').trim();
  if (tr) {
    return tr.replace(/^[A-Z]{2,4}\s*\|\s*/i, '').trim() || tr;
  }
  const repo = String(rawRepo || '').toLowerCase();
  if (repo === 'board') return 'Product Board';
  return 'Product';
}

export function formatReleaseDateTime(iso, { compactToday = false } = {}) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
  const now = new Date();
  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, now)) {
    return compactToday ? timeStr : `Today, ${timeStr}`;
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(d, yesterday)) {
    return `Yesterday, ${timeStr}`;
  }
  const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${dateStr}, ${timeStr}`;
}

export function humanizeReleaseUpdate(rawSubject, rawRepo = '') {
  const original = String(rawSubject || '').replaceAll('\u2014', '-').replace(/\s+/g, ' ').trim();
  if (!original) {
    return { kindLabel: 'Update', kindTone: 'maint', title: 'General maintenance update', ticketIds: [] };
  }

  let kindLabel = 'Update';
  let kindTone = 'maint';
  const typeMatch = original.match(/^([a-z]+)(?:\(([^)]*)\))?!?:\s*/i);
  let body = original;
  if (typeMatch) {
    const t = typeMatch[1].toLowerCase();
    body = original.slice(typeMatch[0].length).trim();
    if (t === 'feat') {
      kindLabel = 'New';
      kindTone = 'new';
    } else if (t === 'fix') {
      kindLabel = 'Fix';
      kindTone = 'fix';
    } else if (t === 'perf') {
      kindLabel = 'Faster';
      kindTone = 'perf';
    } else if (t === 'style') {
      kindLabel = 'Polish';
      kindTone = 'polish';
    } else {
      kindLabel = 'Maintenance';
      kindTone = 'maint';
    }
  } else if (/^fix\b/i.test(original)) {
    kindLabel = 'Fix';
    kindTone = 'fix';
  } else if (/^add\b|^new\b/i.test(original)) {
    kindLabel = 'New';
    kindTone = 'new';
  }

  const ticketIds = [];
  const seenTickets = new Set();
  for (const m of body.matchAll(/\b([A-Z]{2,4}-\d+)\b/g)) {
    const uid = m[1];
    if (!seenTickets.has(uid)) {
      seenTickets.add(uid);
      ticketIds.push(uid);
    }
  }

  body = body
    .replace(/\(\s*opt-in\s+via\s+[A-Z0-9_=]+\s*\)/gi, '')
    .replace(/\(\s*HEAD\s+[0-9a-f]{6,12}\s*\)/gi, '')
    .replace(/\(\s*[A-Z]{2,4}-\d+\s*\)/g, '')
    .replace(/\b[A-Z]{2,4}-\d+\s*[:,-]?\s*/g, '')
    .replace(/\b[0-9a-f]{7,10}\b(?=\s*$)/gi, '')
    .trim();

  const replacements = [
    [/\bdefault showChecks feature flag to OFF\b/gi, 'Hide UI Checks indicator by default'],
    [/\bshowChecks feature flag\b/gi, 'UI Checks indicator'],
    [/\bshowScore feature flag\b/gi, 'Quality Score indicator'],
    [/\bprogressive-disclosure\b/gi, 'compact expandable'],
    [/\bdrawer and sidebar tabs\b/gi, 'side panel tabs'],
    [/\bteam reply padding\b/gi, 'team reply spacing'],
    [/\bclipped border-radius seams\b/gi, 'clipped rounded corners'],
    [/\bpopover\b/gi, 'panel'],
    [/\bworktree\b/gi, 'workspace'],
    [/\biframe\b/gi, 'live preview'],
    [/\bi18n\b/gi, 'translation'],
    [/\ba11y\b/gi, 'accessibility'],
    [/\bscreenId\b/gi, 'screen link'],
    [/\bpadding\b/gi, 'spacing'],
    [/\bperf\b/gi, 'speed'],
  ];

  for (const [pattern, replacement] of replacements) {
    body = body.replace(pattern, replacement);
  }

  body = body
    .replace(/\b([a-z]{3,})\s+\1\b/gi, '$1')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[-:;\s]+|[\s,;]+$/g, '')
    .trim();

  if (!body) {
    body = rawRepo === 'board' ? 'Updated Product Board interface' : 'Updated product screens';
  }
  const title = body.charAt(0).toUpperCase() + body.slice(1);
  return { kindLabel, kindTone, title, ticketIds: ticketIds.slice(0, 3) };
}

export function findCommentByUidForRelease(uid) {
  if (!uid || !Array.isArray(state.comments)) return null;
  return state.comments.find((c) => c && getCommentUid(c) === uid) || null;
}

export function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  } catch {
    return '';
  }
}

export function formatVoiceTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function formatFaultArgs(args) {
  return Array.from(args || [])
    .map((a) => {
      if (typeof a === 'string') return a;
      if (a instanceof Error) return a.stack || a.message || String(a);
      try {
        return JSON.stringify(a);
      } catch {
        return String(a);
      }
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 420);
}
