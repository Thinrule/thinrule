import { normalizeAppRoute } from './routes.js';
import { getScreenDevScope, sanitizeDevPreviewUrl } from '../../dev-parity.js';
import { state } from '../core/store.js';
import { $, toast } from '../core/dom.js';
import { getScreen, getScreenPresets } from './screens.js';
import { buildLiveUrlForScreen, getExpectedAppRoute, applyLiveRouteToUrl } from './preview.js';
import { formatRouteLabel, findScreenForAppRoute } from './deep-links.js';
import { syncUrl } from './history.js';
import { getLiveCommentsFor } from '../utils/screen-status.js';
import { actions } from '../core/actions.js';
import { syncTwoUpDevPaneForLiveRoute, handleDevTwoUpRouteSignal, isTwoUpSideLocked } from './dev-two-up-sync.js';

export { syncTwoUpDevPaneForLiveRoute, handleDevTwoUpRouteSignal, isTwoUpSideLocked };

export function getCurrentLiveAppRoute(sc) {
  const iframe = $('live-iframe');
  if (iframe && state.level === 'inbox' && state.lastIframeScreenId === sc?.id) {
    try {
      const loc = iframe.contentWindow?.location;
      if (loc) {
        const liveHash = loc.hash && loc.hash.startsWith('#/') ? normalizeAppRoute(loc.hash) : '';
        if (liveHash) return liveHash;
        const livePath = normalizeAppRoute(`${loc.pathname || '/'}${loc.search || ''}`);
        if (livePath) return livePath;
      }
    } catch {
      // ignore transient or cross-origin access
    }
  }
  return normalizeAppRoute(state.currentIframeRoute || '') || getExpectedAppRoute(sc);
}

export function getCommentAppRoute(c, sc) {
  if (c?.appRoute) return normalizeAppRoute(c.appRoute);
  if (c?.bucket === 'claude-archive') return '';
  return getExpectedAppRoute(sc);
}

export function extractIframeRouteFromWindow(win) {
  if (!win || !win.location) return '';
  const rawHash = String(win.location.hash || '');
  if (rawHash && rawHash.startsWith('#/')) {
    return normalizeAppRoute(rawHash);
  }
  const rawPath = String(win.location.pathname || '');
  const rawSearch = String(win.location.search || '');
  return normalizeAppRoute(rawSearch ? `${rawPath}${rawSearch}` : rawPath);
}

export function patchIframeHistoryOnce(win, onChange) {
  if (!win || !win.history) return;
  try {
    win._thinruleHistoryOnChange = onChange;
    if (win.history._thinruleUnifiedHistoryPatched) return;
    win.history._thinruleUnifiedHistoryPatched = true;
    for (const fnName of ['pushState', 'replaceState']) {
      const orig = win.history[fnName];
      if (typeof orig === 'function') {
        win.history[fnName] = function (...args) {
          const res = orig.apply(this, args);
          const cb = win._thinruleHistoryOnChange;
          if (typeof cb === 'function') queueMicrotask(cb);
          return res;
        };
      }
    }
  } catch {
    // ignore cross-origin or frozen history
  }
}

export function syncBoardToLiveAppRoute(nextRoute, { fromIframe = null, fromTwoUp = false } = {}) {
  const norm = normalizeAppRoute(nextRoute);
  if (!norm) return { switched: false, presetChanged: false, screen: getScreen(state.activeScreenId) };
  if (state.level !== 'inbox' || state.liveSource !== 'app' || state.compareMode) {
    return { switched: false, presetChanged: false, screen: getScreen(state.activeScreenId) };
  }
  const matched = findScreenForAppRoute(norm, null);
  if (!matched) {
    return { switched: false, presetChanged: false, screen: getScreen(state.activeScreenId) };
  }
  const presets = getScreenPresets(matched);
  const canon = formatRouteLabel(norm).toLowerCase();
  const base = canon.split('?')[0].replace(/\/+$/, '') || '/';
  const exactPreset = presets.find((p) => p?.url && formatRouteLabel(p.url).toLowerCase() === canon) || null;
  const basePreset =
    presets.find((p) => p?.url && (formatRouteLabel(p.url).toLowerCase().split('?')[0].replace(/\/+$/, '') || '/') === base) || null;
  const matchedPreset = exactPreset || basePreset || presets[0] || null;

  const prevId = state.activeScreenId;
  if (matched.id === prevId) {
    let presetChanged = false;
    if (matchedPreset && matchedPreset.id !== state.activePresetId && (exactPreset || !state.activePresetId)) {
      state.activePresetId = matchedPreset.id;
      if (matchedPreset.demo) state.demoMode = matchedPreset.demo;
      presetChanged = true;
      const targetIframe = fromIframe || $('live-iframe');
      if (targetIframe) {
        const nextLiveBase = buildLiveUrlForScreen(matched, state.activePresetId);
        targetIframe.dataset.storyUrl = applyLiveRouteToUrl(nextLiveBase, norm);
      }
      syncUrl(true);
    }
    state.currentIframeRoute = norm;
    if (fromTwoUp && state.devCompareMode) {
      syncTwoUpDevPaneForLiveRoute(matched, norm);
    } else if (presetChanged && state.devCompareMode) {
      actions.resetDevParityDiffState();
      actions.scheduleLiveDevParityScan(matched, 280, true);
    }
    return { switched: false, presetChanged, screen: matched };
  }

  state.activeScreenId = matched.id;
  state.selectedSubchapterId = matched.subchapterId;
  if (matched.chapterId) state.expandedChapters.add(matched.chapterId);
  if (matched.subchapterId) state.expandedFocusSubs.add(matched.subchapterId);

  state.activePresetId = matchedPreset ? matchedPreset.id : null;
  if (matchedPreset?.demo) state.demoMode = matchedPreset.demo;
  state.currentIframeRoute = norm;
  state.pendingIframeRoute = null;
  state.pendingPin = null;
  state.inlinePopoverCommentId = null;
  state.storyBarExpanded = false;
  actions.resetDevParityDiffState();

  const liveCmts = getLiveCommentsFor(matched.id).filter(
    (c) => state.showResolvedComments || c.status !== 'resolved'
  );
  state.activeCommentId = liveCmts[0]?.id || null;

  state.lastIframeScreenId = matched.id;
  const targetIframe = fromIframe || $('live-iframe');
  if (targetIframe) {
    const nextLiveBase = buildLiveUrlForScreen(matched, state.activePresetId);
    targetIframe.dataset.storyUrl = applyLiveRouteToUrl(nextLiveBase, norm);
    targetIframe.title = matched.title || targetIframe.title;
  }

  if (state.devCompareMode && (!sanitizeDevPreviewUrl(matched.devAppUrl || '', state.devParity?.devTarget?.baseUrl || '') || getScreenDevScope(state.devParity, matched) === 'later')) {
    actions.exitDevCompareMode();
    toast('Navigated to a Later screen - Dev parity disabled');
  } else if (fromTwoUp && state.devCompareMode) {
    syncTwoUpDevPaneForLiveRoute(matched, norm);
  }

  syncUrl(true);
  return { switched: true, presetChanged: true, screen: matched };
}

export function handleLiveIframeRouteSignal(rawRoute, { iframe = null, settled = true, fromTwoUp = false } = {}) {
  const nextRoute = normalizeAppRoute(rawRoute);
  if (!nextRoute) {
    return { changed: false, switched: false, presetChanged: false, exitedDevCompare: false, screen: getScreen(state.activeScreenId) };
  }
  if (nextRoute === state.currentIframeRoute) {
    return { changed: false, switched: false, presetChanged: false, exitedDevCompare: false, screen: getScreen(state.activeScreenId) };
  }
  if (settled && !state.pendingIframeRoute && state.liveSource === 'app' && !state.compareMode) {
    const prevDevCompare = state.devCompareMode;
    const syncRes = syncBoardToLiveAppRoute(nextRoute, { fromIframe: iframe, fromTwoUp });
    if (syncRes.switched) {
      return {
        changed: true,
        switched: true,
        presetChanged: true,
        exitedDevCompare: prevDevCompare && !state.devCompareMode,
        screen: syncRes.screen,
      };
    }
    state.currentIframeRoute = nextRoute;
    return {
      changed: true,
      switched: false,
      presetChanged: Boolean(syncRes.presetChanged),
      exitedDevCompare: false,
      screen: syncRes.screen,
    };
  }
  state.currentIframeRoute = nextRoute;
  return { changed: true, switched: false, presetChanged: false, exitedDevCompare: false, screen: getScreen(state.activeScreenId) };
}
