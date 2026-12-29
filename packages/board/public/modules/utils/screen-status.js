import { VERDICTS, LIFECYCLES, lsTip, getCommentStatus } from './status.js';
import { state } from '../core/store.js';
import { resolveScreenId, getScreen, getScreenPresets, getStoryId, hasLiveCode } from '../navigation/screens.js';

export function getPresetVerdict(sc, presetId) {
  if (!sc) return null;
  if (presetId) {
    const keyed = state.verdicts[`${sc.id}@${presetId}`]?.verdict;
    if (keyed) return keyed;
    const presets = getScreenPresets(sc);
    if (presets.length > 0 && presets[0].id === presetId) {
      return state.verdicts[sc.id]?.verdict || null;
    }
    return null;
  }
  return state.verdicts[sc.id]?.verdict || null;
}

export function getPresetApprovalStats(sc) {
  const presets = getScreenPresets(sc);
  if (presets.length === 0) {
    const v = state.verdicts[sc?.id]?.verdict || null;
    return {
      total: 1,
      approved: v === 'ok' ? 1 : 0,
      changes: v === 'changes' ? 1 : 0,
      remove: v === 'remove' ? 1 : 0,
      discuss: v === 'discuss' ? 1 : 0,
      reviewed: v ? 1 : 0,
    };
  }
  let approved = 0;
  let changes = 0;
  let remove = 0;
  let discuss = 0;
  let reviewed = 0;
  for (const p of presets) {
    const v = getPresetVerdict(sc, p.id);
    if (v) reviewed += 1;
    if (v === 'ok') approved += 1;
    else if (v === 'changes') changes += 1;
    else if (v === 'remove') remove += 1;
    else if (v === 'discuss') discuss += 1;
  }
  return { total: presets.length, approved, changes, remove, discuss, reviewed };
}

export function getVerdict(screenId) {
  const canonical = resolveScreenId(screenId);
  const direct = state.verdicts[canonical]?.verdict || null;
  if (direct) return direct;
  const sc = state.screens.find((s) => s.id === canonical);
  if (!sc) return null;
  const presets = getScreenPresets(sc);
  if (presets.length === 0) return null;
  const stats = getPresetApprovalStats(sc);
  if (stats.remove > 0) return 'remove';
  if (stats.changes > 0) return 'changes';
  if (stats.approved === stats.total) return 'ok';
  if (stats.discuss > 0) return 'discuss';
  return null;
}

export function getLifecycle(sc) {
  if (!sc) return 'as_is';
  return getScreenStatusSummary(sc).visualLs;
}

export function lsLabel(id) {
  const norm = id === 'in_edits' ? 'awaiting_review' : id;
  return LIFECYCLES.find((l) => l.id === norm)?.label || norm;
}

export function verdictLabel(v) {
  if (!v) return 'cleared';
  return VERDICTS.find((x) => x.id === v)?.label || v;
}

export function getSubchapterSummaryLifecycle(screens) {
  if (!screens || screens.length === 0) return 'as_is';
  const counts = {};
  for (const sc of screens) {
    const ls = getLifecycle(sc);
    counts[ls] = (counts[ls] || 0) + 1;
  }
  let best = LIFECYCLES[0].id;
  let bestCount = -1;
  for (const item of LIFECYCLES) {
    const c = counts[item.id] || 0;
    if (c > bestCount) {
      best = item.id;
      bestCount = c;
    }
  }
  return best;
}

export function formatSubchapterLifecycleTitle(screens) {
  const counts = {};
  for (const sc of screens) {
    const ls = getLifecycle(sc);
    counts[ls] = (counts[ls] || 0) + 1;
  }
  return LIFECYCLES.filter((l) => counts[l.id] > 0)
    .map((l) => `${l.label}: ${counts[l.id]}`)
    .join(' · ');
}

export function getPriority(screenId) {
  return state.priorities[screenId]?.priority || 'next';
}

export function getCommentsFor(screenId) {
  const canonical = resolveScreenId(screenId);
  return state.comments.filter((c) => resolveScreenId(c.screenId) === canonical);
}

export function getLiveCommentsFor(screenId) {
  const canonical = resolveScreenId(screenId);
  return state.comments.filter((c) => resolveScreenId(c.screenId) === canonical && c.bucket !== 'claude-archive');
}

export function getArchiveCommentsFor(screenId) {
  const canonical = resolveScreenId(screenId);
  return state.comments.filter((c) => resolveScreenId(c.screenId) === canonical && c.bucket === 'claude-archive');
}

export function getOpenCount(screenId) {
  const canonical = resolveScreenId(screenId);
  return state.comments.filter(
    (c) => resolveScreenId(c.screenId) === canonical && c.bucket !== 'claude-archive' && c.status !== 'resolved'
  ).length;
}

export function getScreenStatusSummary(sc) {
  const comments = getLiveCommentsFor(sc.id);
  let in_progress = 0;
  let ready_for_review = 0;
  let resolved = 0;
  for (const c of comments) {
    const st = getCommentStatus(c);
    if (st === 'in_progress') in_progress += 1;
    else if (st === 'ready_for_review') ready_for_review += 1;
    else resolved += 1;
  }
  const activeCount = in_progress + ready_for_review;
  const accepted = activeCount === 0 && getVerdict(sc.id) === 'ok';
  let visualLs = 'as_is';
  let tip = lsTip('as_is');
  if (ready_for_review > 0) {
    visualLs = 'ready_for_dev';
    tip = `To Review: ${ready_for_review}||Your turn: agent replied or shipped an update.||Review the result and resolve or reply.`;
  } else if (in_progress > 0) {
    visualLs = 'awaiting_review';
    tip = `In Work: ${in_progress}||Agent turn: open comments or tasks waiting for a reply.||Included in Copy comments.`;
  } else if (accepted) {
    visualLs = 'in_prod';
    tip = lsTip('in_prod');
  }
  return { in_progress, ready_for_review, resolved, activeCount, accepted, visualLs, tip };
}

export function isNeedsReview(screenId) {
  const sc = getScreen(screenId);
  if (sc && getLifecycle(sc) === 'in_prod') return false;
  const v = getVerdict(screenId);
  return !v || v === 'discuss';
}

export function hasActiveFilter() {
  return Boolean(state.searchQuery.trim() || state.mapFilter !== 'all' || state.lifecycleFilter);
}

export function matchesSearch(sc) {
  const q = state.searchQuery.trim().toLowerCase();
  if (!q) return true;
  const hay = `${sc.id} ${sc.title} ${sc.route || ''} ${sc.sliceId || ''} ${getStoryId(sc) || ''} ${sc.liveAppUrl || ''} ${sc.featureSpecId || ''}`.toLowerCase();
  return hay.includes(q);
}

export function matchesEntrySearch(entry) {
  const q = state.searchQuery.trim().toLowerCase();
  if (!q) return true;
  if (String(entry.title || '').toLowerCase().includes(q)) return true;
  return entry.members.some((m) => matchesSearch(m));
}

export function matchesEntryMapFilter(entry) {
  if (!matchesEntrySearch(entry)) return false;
  if (state.lifecycleFilter && entry.lifecycle !== state.lifecycleFilter) return false;
  const f = state.mapFilter;
  if (f === 'urgent') return entry.hasUrgent;
  if (f === 'live_code') return entry.hasLive;
  if (f === 'with_pins') return entry.openPins > 0;
  if (f === 'needs_review') return entry.needsReview;
  if (f === 'missing_states') return entry.targetScreen?.stateAudit?.status === 'incomplete';
  return true;
}

export function matchesMapFilter(sc) {
  if (!matchesSearch(sc)) return false;
  if (state.lifecycleFilter && getLifecycle(sc) !== state.lifecycleFilter) return false;
  const f = state.mapFilter;
  if (f === 'urgent') return getPriority(sc.id) === 'urgent';
  if (f === 'live_code') return hasLiveCode(sc);
  if (f === 'with_pins') return getOpenCount(sc.id) > 0;
  if (f === 'needs_review') return isNeedsReview(sc.id);
  if (f === 'missing_states') return sc?.stateAudit?.status === 'incomplete';
  return true;
}
