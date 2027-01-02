import { sanitizeDevPreviewUrl } from '../../dev-parity.js';
import { actions } from '../core/actions.js';
import { $, toast } from '../core/dom.js';
import { preferences } from '../core/state.js';
import { state } from '../core/store.js';
import { applyPreviewThemeToFrame, resolveEffectivePreviewTheme } from '../core/theme.js';
import { syncUrl } from '../navigation/history.js';
import {
  extractIframeRouteFromWindow, handleDevTwoUpRouteSignal, handleLiveIframeRouteSignal,
  isTwoUpSideLocked, patchIframeHistoryOnce,
} from '../navigation/live-route.js';
import { getScreen } from '../navigation/screens.js';
import { hasIframeRenderedContent } from '../navigation/view-state.js';
import { computeTwoUpFrameLayout } from '../utils/viewport.js';
import { toggleFullscreenPanels, toggleLeftPanel, toggleRightPanel } from './panels.js';

let twoUpCleanup = null;

export function detachTwoUp() {
  if (twoUpCleanup) twoUpCleanup();
  twoUpCleanup = null;
}

export function applyTwoUpScale() {
  const grid = $('compare-twoup-grid');
  if (!grid) return;
  grid.querySelectorAll('.compare-twoup-frame-wrap').forEach((wrap) => {
    const iframe = wrap.querySelector('.compare-twoup-iframe');
    if (!iframe) return;
    const wrapW = wrap.clientWidth;
    const wrapH = wrap.clientHeight;
    if (wrapW <= 0 || wrapH <= 0) return;
    const { nativeW, nativeH, scale, offsetLeft, isNarrow } = computeTwoUpFrameLayout(wrapW, wrapH, state.viewportW, state.viewportH);
    wrap.classList.toggle('is-narrow-viewport', isNarrow);
    iframe.style.inlineSize = `${nativeW}px`;
    iframe.style.blockSize = `${nativeH}px`;
    iframe.style.insetInlineStart = `${offsetLeft}px`;
    iframe.style.transform = scale === 1 ? 'none' : `scale(${scale})`;
    iframe.dataset.nativeW = String(nativeW);
    iframe.dataset.nativeH = String(nativeH);
  });
}

export function bindTwoUpCompare() {
  if (twoUpCleanup) {
    twoUpCleanup();
    twoUpCleanup = null;
  }
  const grid = $('compare-twoup-grid');
  if (!grid) return;

  const iframes = Array.from(grid.querySelectorAll('.compare-twoup-iframe'));
  if (iframes.length === 0) return;

  const cleanups = [];
  let activeLeaderSide = null;
  let leaderUntil = 0;

  const claimLeader = (side) => {
    activeLeaderSide = side;
    leaderUntil = performance.now() + 200;
  };

  const mirrorScroll = (sourceSide, targetY) => {
    const now = performance.now();
    if (activeLeaderSide && activeLeaderSide !== sourceSide && now < leaderUntil) return;
    activeLeaderSide = sourceSide;
    leaderUntil = now + 180;
    for (const other of iframes) {
      if (other.dataset.twoupSide === sourceSide) continue;
      try {
        const owin = other.contentWindow;
        if (owin && Math.abs((owin.scrollY || 0) - targetY) > 1) {
          owin.scrollTo({ top: targetY, behavior: 'instant' });
        }
      } catch {
        // ignore cross-origin scroll errors
      }
    }
  };

  for (const iframe of iframes) {
    const side = iframe.dataset.twoupSide || 'left';
    const loader = grid.querySelector(`[data-twoup-loader="${side}"]`);
    let settled = false;
    let pollTimer = null;
    let failTimer = null;
    let observer = null;

    const clearPaneTimers = () => {
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      if (failTimer) { clearTimeout(failTimer); failTimer = null; }
      if (observer) { observer.disconnect(); observer = null; }
    };

    const bindPaneInner = () => {
      try {
        applyPreviewThemeToFrame(iframe, resolveEffectivePreviewTheme());
        actions.attachIframePinchZoom?.(iframe);
        const win = iframe.contentWindow;
        const doc = iframe.contentDocument;
        if (win && !win._thinruleTwoUpScrollBound) {
          win._thinruleTwoUpScrollBound = true;
          win.addEventListener('wheel', () => claimLeader(side), { passive: true });
          win.addEventListener('pointerdown', () => claimLeader(side), { passive: true });
          win.addEventListener(
            'scroll',
            () => {
              mirrorScroll(side, win.scrollY || 0);
            },
            { passive: true }
          );
        }
        if (win && grid.dataset.devCompare === '1' && !win._thinruleTwoUpRouteBound) {
          win._thinruleTwoUpRouteBound = true;
          const timerKey = `_twoUpRouteTimer_${side}`;
          if (side === 'right') {
            const initRightRoute = extractIframeRouteFromWindow(win);
            if (initRightRoute && !grid.dataset.lastDevRoute) grid.dataset.lastDevRoute = initRightRoute;
          }
          const handleTwoUpNav = () => {
            if (!iframe.isConnected || $('compare-twoup-grid') !== grid) return;
            if (isTwoUpSideLocked(grid, side)) return;
            try {
              const nextRoute = extractIframeRouteFromWindow(win);
              if (!nextRoute) return;
              const sig =
                side === 'left'
                  ? handleLiveIframeRouteSignal(nextRoute, { iframe, settled: true, fromTwoUp: true })
                  : handleDevTwoUpRouteSignal(nextRoute, { iframe });
              if (sig.switched || sig.presetChanged) {
                actions.render(!sig.exitedDevCompare);
              }
            } catch {
              // ignore cross-origin
            }
          };
          win.addEventListener('hashchange', handleTwoUpNav);
          win.addEventListener('popstate', handleTwoUpNav);
          patchIframeHistoryOnce(win, handleTwoUpNav);
          if (grid[timerKey]) {
            clearInterval(grid[timerKey]);
            grid[timerKey] = null;
          }
          grid[timerKey] = setInterval(() => {
            if (!iframe.isConnected || $('compare-twoup-grid') !== grid) {
              clearInterval(grid[timerKey]);
              grid[timerKey] = null;
              return;
            }
            handleTwoUpNav();
          }, 350);
          cleanups.push(() => {
            if (grid[timerKey]) {
              clearInterval(grid[timerKey]);
              grid[timerKey] = null;
            }
          });
        }
        if (doc && !doc._thinruleTwoUpKeysBound) {
          doc._thinruleTwoUpKeysBound = true;
          doc.addEventListener('keydown', async (ev) => {
            if (ev.repeat) return;
            const tag = doc.activeElement?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || doc.activeElement?.isContentEditable) return;
            if (state.compareMode && (await actions.handleCompareTiergraderKeydown(ev))) return;
            if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
            const code = ev.code || '';
            const k = (ev.key || '').toLowerCase();
            if (ev.key === 'Escape' && state.devCompareMode) {
              ev.preventDefault();
              actions.exitDevCompareMode();
              actions.render(false);
            } else if (code === 'KeyX' || k === 'x' || k === 'ч') {
              const activeSc = getScreen(state.activeScreenId);
              if (!activeSc || !(state.devPreviewAvailable || sanitizeDevPreviewUrl(activeSc.devAppUrl || '', state.devParity?.devTarget?.baseUrl || '') || activeSc.defaultDevScope)) {
                return;
              }
              ev.preventDefault();
              if (ev.shiftKey) {
                actions.setDevCompareLayout(state.devCompareLayout === 'swipe' ? '2up' : 'swipe');
              } else {
                actions.toggleDevCompareMode();
              }
            } else if (code === 'KeyC') {
              ev.preventDefault();
              actions.exitVariantCompareMode();
              state.cursorMode = 'comment';
              syncUrl();
              toast('Comment mode (C)');
              actions.render(false);
            } else if (ev.key === '[') {
              ev.preventDefault();
              toggleLeftPanel();
            } else if (ev.key === ']') {
              ev.preventDefault();
              toggleRightPanel();
            } else if (code === 'KeyS' || (ev.key || '').toLowerCase() === 's') {
              ev.preventDefault();
              state.showStoryCaptions = !state.showStoryCaptions;
              try {
                preferences.setItem('board_story_cc', state.showStoryCaptions ? '1' : '0');
              } catch {
                // ignore
              }
              toast(state.showStoryCaptions ? 'CC: User story shown' : 'CC: User story hidden');
              actions.render(true);
            } else if (code === 'KeyF') {
              ev.preventDefault();
              toggleFullscreenPanels();
            }
          });
        }
      } catch {
        // ignore cross-origin errors
      }
    };

    const checkPaneRendered = (fromLoad = false) => {
      if (!iframe.isConnected) {
        clearPaneTimers();
        return false;
      }
      try {
        const doc = iframe.contentDocument;
        if (!doc) {
          if (fromLoad) {
            settled = true;
            clearPaneTimers();
            loader?.classList.add('hidden');
            return true;
          }
          return false;
        }
        if (hasIframeRenderedContent(doc)) {
          if (!settled) {
            settled = true;
            clearPaneTimers();
            loader?.classList.add('hidden');
            if (grid.dataset.devCompare === '1') {
              actions.scheduleLiveDevParityScan(getScreen(state.activeScreenId), 260, true);
            }
          }
          bindPaneInner();
          return true;
        }
        if (doc.body && !observer) {
          observer = new MutationObserver(() => checkPaneRendered(false));
          observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
        }
      } catch {
        if (fromLoad) {
          settled = true;
          clearPaneTimers();
          loader?.classList.add('hidden');
          return true;
        }
      }
      return false;
    };

    const onLoad = () => {
      applyTwoUpScale();
      checkPaneRendered(true);
      setTimeout(() => checkPaneRendered(true), 350);
    };
    iframe.addEventListener('load', onLoad);
    pollTimer = setInterval(() => checkPaneRendered(false), 200);
    failTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        clearPaneTimers();
        loader?.classList.add('hidden');
      }
    }, 10000);
    cleanups.push(() => {
      iframe.removeEventListener('load', onLoad);
      clearPaneTimers();
    });
  }

  applyTwoUpScale();
  requestAnimationFrame(applyTwoUpScale);
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => applyTwoUpScale());
    ro.observe(grid);
    cleanups.push(() => ro.disconnect());
  }

  twoUpCleanup = () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
  };
}
