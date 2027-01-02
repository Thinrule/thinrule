import { buildDevUrlForScreen, getScreenDevScope, sanitizeDevPreviewUrl } from '../../dev-parity.js';
import { actions } from '../core/actions.js';
import { $, getIframeTargetOrigin, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { getLiveCommentsFor } from '../utils/screen-status.js';
import { findScreenForDevRoute, formatRouteLabel } from './deep-links.js';
import { syncUrl } from './history.js';
import { applyLiveRouteToUrl, buildLiveUrlForScreen, getExpectedAppRoute } from './preview.js';
import { normalizeAppRoute } from './routes.js';
import { getScreen, getScreenPresets } from './screens.js';
import { hasIframeRenderedContent } from './view-state.js';

const SYNC_LOCK_MS = 650;

export function isTwoUpSideLocked(grid, side) {
  if (!grid || !grid._twoUpSyncLockSide) return false;
  return grid._twoUpSyncLockSide !== side && performance.now() < Number(grid._twoUpSyncLockUntil || 0);
}

function lockTwoUpSync(grid, leaderSide) {
  if (!grid) return;
  grid._twoUpSyncLockSide = leaderSide;
  grid._twoUpSyncLockUntil = performance.now() + SYNC_LOCK_MS;
}

function resolveCanonicalLeftUrl(sc, rawUrl) {
  const allowed = [
    typeof window !== 'undefined' ? window.location?.origin : '',
    state.projectMeta?.proxyOrigin || '',
    state.proxyOrigin || '',
    getIframeTargetOrigin($('live-iframe')),
    getIframeTargetOrigin($('compare-twoup-grid')?.querySelector('.compare-twoup-iframe[data-twoup-side="left"]')),
  ].filter(Boolean);
  return sanitizeDevPreviewUrl(rawUrl, allowed) || rawUrl;
}

function navigateTwoUpPane(grid, side, nextUrl, sc) {
  const iframe = grid?.querySelector(`.compare-twoup-iframe[data-twoup-side="${side}"]`);
  if (!iframe || !nextUrl) return false;
  const datasetKey = side === 'left' ? 'leftUrl' : 'rightUrl';
  if (grid.dataset[datasetKey] === nextUrl) return false;
  grid.dataset[datasetKey] = nextUrl;
  iframe.dataset.twoupUrl = nextUrl;

  try {
    const nextParsed = new URL(nextUrl, window.location.href);
    const curLoc = iframe.contentWindow?.location;
    if (
      curLoc &&
      curLoc.origin === nextParsed.origin &&
      curLoc.pathname === nextParsed.pathname &&
      curLoc.search === nextParsed.search &&
      nextParsed.hash
    ) {
      if (curLoc.hash !== nextParsed.hash) {
        curLoc.replace(nextParsed.href);
      }
      actions.scheduleLiveDevParityScan(sc, 260, true);
      return true;
    }
  } catch {
    // cross-origin or invalid URL - fall back to src assignment
  }

  const loader = grid.querySelector(`[data-twoup-loader="${side}"]`);
  loader?.classList.remove('hidden');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    loader?.classList.add('hidden');
    actions.scheduleLiveDevParityScan(sc, 220, true);
  };
  const onLoad = () => {
    try {
      if (hasIframeRenderedContent(iframe.contentDocument)) {
        finish();
        return;
      }
    } catch {
      finish();
      return;
    }
    setTimeout(finish, 300);
  };
  iframe.addEventListener('load', onLoad, { once: true });
  setTimeout(finish, 1400);
  iframe.setAttribute('src', nextUrl);
  return true;
}

export function syncTwoUpDevPaneForLiveRoute(sc, liveRoute) {
  const grid = $('compare-twoup-grid');
  if (!grid || grid.dataset.devCompare !== '1' || !sc) return;
  const devDataMode = state.devParity?.devTarget?.dataMode || 'golden_seed';
  const nextDevUrl = buildDevUrlForScreen(
    sc,
    state.activePresetId,
    devDataMode,
    liveRoute,
    state.devParity?.devTarget?.baseUrl || ''
  );
  const nextEtalonBase = buildLiveUrlForScreen(sc, state.activePresetId);
  const nextEtalonUrl = resolveCanonicalLeftUrl(sc, applyLiveRouteToUrl(nextEtalonBase, liveRoute));
  grid.dataset.leftUrl = nextEtalonUrl;
  if (nextDevUrl && grid.dataset.rightUrl !== nextDevUrl) {
    actions.resetDevParityDiffState();
    lockTwoUpSync(grid, 'left');
    grid.dataset.lastDevRoute = normalizeAppRoute(nextDevUrl);
    navigateTwoUpPane(grid, 'right', nextDevUrl, sc);
  } else if (state.devCompareMode) {
    actions.resetDevParityDiffState();
    actions.scheduleLiveDevParityScan(sc, 320, true);
  }
}

export function handleDevTwoUpRouteSignal(rawRoute, { iframe = null } = {}) {
  const grid = $('compare-twoup-grid');
  const currentSc = getScreen(state.activeScreenId);
  if (!grid || grid.dataset.devCompare !== '1' || !state.devCompareMode) {
    return { changed: false, switched: false, presetChanged: false, exitedDevCompare: false, screen: currentSc };
  }
  if (isTwoUpSideLocked(grid, 'right')) {
    return { changed: false, switched: false, presetChanged: false, exitedDevCompare: false, screen: currentSc };
  }
  const norm = normalizeAppRoute(rawRoute);
  if (!norm || norm === grid.dataset.lastDevRoute) {
    return { changed: false, switched: false, presetChanged: false, exitedDevCompare: false, screen: currentSc };
  }
  grid.dataset.lastDevRoute = norm;
  const matched = findScreenForDevRoute(norm, null);
  if (!matched) {
    return { changed: true, switched: false, presetChanged: false, exitedDevCompare: false, screen: currentSc };
  }
  if (getScreenDevScope(state.devParity, matched) === 'later') {
    return { changed: true, switched: false, presetChanged: false, exitedDevCompare: false, screen: currentSc };
  }

  const presets = getScreenPresets(matched);
  const canon = formatRouteLabel(norm).toLowerCase();
  const base = canon.split('?')[0].replace(/\/+$/, '') || '/';
  const matchedPreset =
    presets.find((p) => p?.url && formatRouteLabel(p.url).toLowerCase() === canon) ||
    presets.find((p) => p?.url && (formatRouteLabel(p.url).toLowerCase().split('?')[0].replace(/\/+$/, '') || '/') === base) ||
    presets[0] ||
    null;

  const switched = matched.id !== state.activeScreenId;
  const nextPresetId = matchedPreset ? matchedPreset.id : null;
  const presetChanged = switched || (Boolean(nextPresetId) && nextPresetId !== state.activePresetId);

  if (switched) {
    state.activeScreenId = matched.id;
    state.selectedSubchapterId = matched.subchapterId;
    if (matched.chapterId) state.expandedChapters.add(matched.chapterId);
    if (matched.subchapterId) state.expandedFocusSubs.add(matched.subchapterId);
    state.pendingIframeRoute = null;
    state.pendingPin = null;
    state.inlinePopoverCommentId = null;
    state.storyBarExpanded = false;
    const liveCmts = getLiveCommentsFor(matched.id).filter((c) => state.showResolvedComments || c.status !== 'resolved');
    state.activeCommentId = liveCmts[0]?.id || null;
    state.lastIframeScreenId = matched.id;
  }
  if (nextPresetId) state.activePresetId = nextPresetId;
  if (matchedPreset?.demo) state.demoMode = matchedPreset.demo;

  const expectedLeftRoute = getExpectedAppRoute(matched);
  const nextLeftUrl = resolveCanonicalLeftUrl(matched, buildLiveUrlForScreen(matched, state.activePresetId));
  const devDataMode = state.devParity?.devTarget?.dataMode || 'golden_seed';
  const expectedRightUrl = buildDevUrlForScreen(
    matched,
    state.activePresetId,
    devDataMode,
    expectedLeftRoute,
    state.devParity?.devTarget?.baseUrl || ''
  );
  const currentRightHref = iframe?.contentWindow?.location?.href || grid.dataset.rightUrl || '';
  if (expectedRightUrl || currentRightHref) grid.dataset.rightUrl = expectedRightUrl || currentRightHref;
  state.currentIframeRoute = expectedLeftRoute || normalizeAppRoute(nextLeftUrl);

  actions.resetDevParityDiffState();
  lockTwoUpSync(grid, 'right');
  navigateTwoUpPane(grid, 'left', nextLeftUrl, matched);
  syncUrl(true);

  if (!matched.liveAppUrl) {
    toast('Dev navigated to a screen without a live reference');
  }
  return { changed: true, switched, presetChanged, exitedDevCompare: false, screen: matched };
}
