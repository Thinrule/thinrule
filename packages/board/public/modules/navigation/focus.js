import { getScrollBehavior, restoreCommentViewport } from '../utils/viewport.js';
import { state } from '../core/store.js';
import { postToLiveIframe, hasSameOriginIframeDoc, $ } from '../core/dom.js';
import { getScreen, getScreenPresets, getActiveLiveSource } from './screens.js';
import { getExpectedAppRoute } from './preview.js';
import { getCurrentLiveAppRoute, getCommentAppRoute } from './live-route.js';
import { isViewStateActiveInIframe } from './view-state.js';
import { activateIframeViewState } from './activate-view.js';
import { syncUrl } from './history.js';
import { getEffectiveStageMode } from './entries.js';
import { actions } from '../core/actions.js';

export function scrollStageToComment(c, opts = {}) {
  if (!c) return false;
  const iframe = $('live-iframe');
  if (!iframe || !iframe.isConnected) return false;
  if (c.nativeY === undefined || c.nativeY === null || !Number.isFinite(Number(c.nativeY))) return false;
  const viewH = iframe.offsetHeight || 900;
  const targetY = Number(c.nativeY);
  const behavior = getScrollBehavior(opts.behavior || 'smooth');
  if (hasSameOriginIframeDoc(iframe)) {
    try {
      const win = iframe.contentWindow;
      if (!win) return false;
      const sy = win.scrollY || 0;
      if (opts.force || targetY < sy + 48 || targetY > sy + viewH - 120) {
        const desired = Math.max(0, Math.round(targetY - Math.round(viewH * 0.35)));
        win.scrollTo({ top: desired, behavior });
        const b = $('live-frame-box');
        if (b) b.style.setProperty('--frame-scroll-y', `${win.scrollY || desired}px`);
        return true;
      }
      return false;
    } catch {
      // fall through to postMessage
    }
  }
  const sy = Number(state.currentIframeScrollY || 0);
  if (opts.force || targetY < sy + 48 || targetY > sy + viewH - 120) {
    const desired = Math.max(0, Math.round(targetY - Math.round(viewH * 0.35)));
    if (postToLiveIframe({ type: 'thinrule:scroll-to', top: desired, behavior }, iframe)) {
      state.currentIframeScrollY = desired;
      const b = $('live-frame-box');
      if (b) b.style.setProperty('--frame-scroll-y', `${desired}px`);
      return true;
    }
  }
  return false;
}

export function focusCommentOnStage(c) {
  if (!c) return;
  const sc = getScreen(c.screenId || state.activeScreenId);
  if (!sc) return;

  restoreCommentViewport(c);

  let needsFullReload = false;
  if (c.stageMode && (c.stageMode === 'live' || c.stageMode === 'shots') && state.stageMode !== c.stageMode) {
    state.stageMode = c.stageMode;
    needsFullReload = true;
  }
  if (c.liveSource && (c.liveSource === 'app' || c.liveSource === 'storybook') && state.liveSource !== c.liveSource) {
    state.liveSource = c.liveSource;
    state.stageMode = 'live';
    needsFullReload = true;
  }
  const presets = getScreenPresets(sc);
  if (c.presetId && presets.some((p) => p.id === c.presetId) && state.activePresetId !== c.presetId) {
    const matched = presets.find((p) => p.id === c.presetId);
    state.activePresetId = matched.id;
    state.demoMode = matched.demo || c.demoMode || 'populated';
    state.stageMode = 'live';
    needsFullReload = true;
  } else if (c.demoMode && state.demoMode !== c.demoMode) {
    state.demoMode = c.demoMode;
    const matchedByDemo = presets.find((p) => p.demo === c.demoMode);
    if (matchedByDemo) state.activePresetId = matchedByDemo.id;
    state.stageMode = 'live';
    needsFullReload = true;
  }

  const targetRoute = getCommentAppRoute(c, sc);
  const effectiveStage = getEffectiveStageMode(sc);
  const activeLiveSource = getActiveLiveSource(sc);

  if (needsFullReload) {
    state.pendingIframeRoute = targetRoute || null;
    state.pendingIframeViewState = c.appViewState || null;
    state.pendingStageScrollCommentId = c.id || null;
    state.currentIframeRoute = targetRoute || getExpectedAppRoute(sc);
    actions.resetDevParityDiffState();
    syncUrl();
    actions.render(false);
    if (state.devCompareMode) {
      actions.scheduleLiveDevParityScan(sc, 350, true);
    }
    return;
  }

  if (effectiveStage === 'live' && activeLiveSource === 'app') {
    const iframe = $('live-iframe');
    const curRoute = getCurrentLiveAppRoute(sc);
    let routeChanged = false;
    if (targetRoute && curRoute && curRoute !== targetRoute) {
      if (!iframe) {
        state.pendingIframeRoute = targetRoute;
        state.pendingIframeViewState = c.appViewState || null;
        state.pendingStageScrollCommentId = c.id || null;
        state.currentIframeRoute = targetRoute;
        actions.resetDevParityDiffState();
        syncUrl();
        actions.render(false);
        if (state.devCompareMode) {
          actions.scheduleLiveDevParityScan(sc, 350, true);
        }
        return;
      }
      try {
        const curLoc = iframe.contentWindow.location;
        const hashUrl = new URL(curLoc.href);
        hashUrl.hash = targetRoute;
        curLoc.replace(hashUrl.href);
        state.currentIframeRoute = targetRoute;
        routeChanged = true;
        if (state.devCompareMode) {
          actions.resetDevParityDiffState();
          actions.scheduleLiveDevParityScan(sc, 320, true);
        }
        if (c.appViewState) {
          state.pendingIframeViewState = c.appViewState;
          setTimeout(() => activateIframeViewState(iframe, c.appViewState), 120);
        }
      } catch {
        state.pendingIframeRoute = targetRoute;
        state.pendingIframeViewState = c.appViewState || null;
        state.pendingStageScrollCommentId = c.id || null;
        state.currentIframeRoute = targetRoute;
        actions.resetDevParityDiffState();
        syncUrl();
        actions.render(false);
        if (state.devCompareMode) {
          actions.scheduleLiveDevParityScan(sc, 350, true);
        }
        return;
      }
    } else if (iframe && c.appViewState && !isViewStateActiveInIframe(c.appViewState)) {
      activateIframeViewState(iframe, c.appViewState);
    }
    if (routeChanged) {
      setTimeout(() => {
        if (state.activeCommentId === c.id) {
          scrollStageToComment(c, { behavior: 'smooth' });
        }
      }, 220);
    } else {
      scrollStageToComment(c, { behavior: 'smooth' });
    }
  } else if (effectiveStage === 'live' && activeLiveSource === 'storybook') {
    const iframe = $('live-iframe');
    if (iframe && c.appViewState && !isViewStateActiveInIframe(c.appViewState)) {
      activateIframeViewState(iframe, c.appViewState);
    }
  }
  syncUrl();
  actions.render(true);
}
