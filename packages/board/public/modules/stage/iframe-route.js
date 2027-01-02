import { actions } from '../core/actions.js';
import { postToLiveIframe } from '../core/dom.js';
import { state } from '../core/store.js';
import { activateIframeViewState } from '../navigation/activate-view.js';
import { scrollStageToComment } from '../navigation/focus.js';
import { extractIframeRouteFromWindow, handleLiveIframeRouteSignal } from '../navigation/live-route.js';
import { extractScreenSectionAnchor, normalizeAppRoute } from '../navigation/routes.js';
import { getScreen } from '../navigation/screens.js';
import { getIframeViewSignature, hasIframeRenderedContent } from '../navigation/view-state.js';

export function createFrameRoutes({ storyUrl, iframe, isSettled }) {
  let enforcedInitialRoute = false;
  const ensureExpectedInitialRoute = () => {
    if (enforcedInitialRoute) return false;
    enforcedInitialRoute = true;
    state.pendingIframeRoute = null;
    try {
      const expected = new URL(storyUrl, window.location.href);
      const actual = iframe.contentWindow?.location;
      if (!actual || !expected.hash) return false;
      state.currentIframeRoute = normalizeAppRoute(expected.hash);
      if (actual.pathname === expected.pathname && actual.hash !== expected.hash) {
        actual.replace(expected.href);
        return true;
      }
    } catch {
      // ignore cross-origin or transient about:blank errors
    }
    return false;
  };

  const scrollLiveIframeToSection = (scObj, behavior = 'smooth') => {
    if (!scObj) return false;
    const { sectionId: secId, selector: secSel } = extractScreenSectionAnchor(scObj);
    if (!secId && !secSel) return false;
    let scrolled = false;
    try {
      const doc = iframe.contentDocument;
      if (doc) {
        const el =
          (secSel ? doc.querySelector(secSel) : null) ||
          (secId ? doc.getElementById(secId) || doc.querySelector(`[data-section="${CSS.escape(secId)}"]`) : null);
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior, block: 'start' });
          scrolled = true;
        }
      }
    } catch {
      // cross-origin falls through to postMessage
    }
    postToLiveIframe({ type: 'tr:scroll-to-section', sectionId: secId, selector: secSel, behavior }, iframe);
    return scrolled;
  };

  let scrollSpyRaf = 0;
  const runSectionScrollSpy = () => {
    if (scrollSpyRaf || !iframe.isConnected || state.level !== 'inbox') return;
    scrollSpyRaf = requestAnimationFrame(() => {
      scrollSpyRaf = 0;
      try {
        const doc = iframe.contentDocument;
        const win = iframe.contentWindow;
        if (!doc || !win) return;
        const curSc = getScreen(state.activeScreenId);
        if (!curSc) return;
        const curBaseRoute = String(curSc.route || curSc.appRoute || '').split('#')[0];
        const sectionScreens = (state.screens || []).filter((s) => {
          if (!s || (!s.sectionId && !s.scrollSelector)) return false;
          const sBase = String(s.route || s.appRoute || '').split('#')[0];
          return sBase === curBaseRoute;
        });
        if (sectionScreens.length < 2) return;
        const thresholdY = Math.max(80, Math.round((win.innerHeight || 720) * 0.25));
        let bestId = '';
        let bestTop = -Infinity;
        for (const s of sectionScreens) {
          const el =
            (s.scrollSelector ? doc.querySelector(s.scrollSelector) : null) ||
            (s.sectionId ? doc.getElementById(s.sectionId) || doc.querySelector(`[data-section="${CSS.escape(s.sectionId)}"]`) : null);
          if (!el) continue;
          const top = el.getBoundingClientRect().top;
          if (top <= thresholdY && top > bestTop) {
            bestTop = top;
            bestId = s.id;
          }
        }
        if (bestId && bestId !== state.activeScreenId) {
          state.activeScreenId = bestId;
          document.querySelectorAll('.rail-item[data-screen]').forEach((item) => {
            item.classList.toggle('active', item.dataset.screen === bestId);
          });
        }
      } catch {
        // ignore cross-origin
      }
    });
  };

  const checkIframeRoute = () => {
    if (!iframe.isConnected) return;
    try {
      const win = iframe.contentWindow;
      const doc = iframe.contentDocument;
      if (!win) return;
      let changed = false;
      const nextRoute = extractIframeRouteFromWindow(win);
      if (nextRoute && nextRoute !== state.currentIframeRoute) {
        const sig = handleLiveIframeRouteSignal(nextRoute, { iframe, settled: isSettled() });
        if (sig.exitedDevCompare) {
          actions.render(false);
          return;
        }
        if (sig.switched) {
          changed = true;
          if (state.devCompareMode) {
            actions.scheduleLiveDevParityScan(sig.screen, 320, true);
          }
        } else if (sig.changed) {
          changed = true;
        }
      }
      if (doc && doc.body) {
        const nextViewSig = getIframeViewSignature(doc);
        if (nextViewSig !== state.currentIframeViewSig) {
          state.currentIframeViewSig = nextViewSig;
          changed = true;
        }
        if (state.pendingIframeViewState) {
          const wanted = state.pendingIframeViewState;
          state.pendingIframeViewState = null;
          activateIframeViewState(iframe, wanted);
        }
        if (state.pendingStageScrollCommentId) {
          const scrollCid = state.pendingStageScrollCommentId;
          if (hasIframeRenderedContent(doc)) {
            const targetC = state.comments.find((c) => c.id === scrollCid);
            state.pendingStageScrollCommentId = null;
            if (targetC) {
              setTimeout(() => {
                if (state.activeCommentId === scrollCid) {
                  scrollStageToComment(targetC, { behavior: 'smooth' });
                }
              }, 180);
            }
          }
        }
      }
      if (changed) {
        if (state.pendingPin) state.pendingPin = null;
        actions.render(true);
      }
    } catch {
      // ignore cross-origin or transient errors
    }
  };
  return { resetInitialRoute: () => { enforcedInitialRoute = false; }, checkIframeRoute, runSectionScrollSpy, scrollLiveIframeToSection, ensureExpectedInitialRoute };
}
