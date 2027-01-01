import { actions } from '../core/actions.js';
import { $, esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { scrollStageToComment } from '../navigation/focus.js';
import { navigateIframeWithoutHistory } from '../navigation/history.js';
import { appendCacheBust } from '../navigation/preview.js';
import { hasIframeRenderedContent } from '../navigation/view-state.js';
import { hasTokenDraftChanges } from '../utils/token-css.js';
import { createFrameRoutes } from './iframe-route.js';
import { syncLiveFrame } from './iframe-sync.js';
import { frameSession } from './lifecycle.js';
import { attachIframePinchZoom } from './pinch.js';

export function bindIframeAutoHeight() {
  if (frameSession.iframeWatchCleanup) {
    frameSession.iframeWatchCleanup();
    frameSession.iframeWatchCleanup = null;
  }
  const iframe = $('live-iframe');
  if (!iframe) return;
  const loader = $('live-iframe-loader');
  const storyUrl = iframe.dataset.storyUrl || iframe.getAttribute('src') || './storybook/';
  let settled = false;
  const {
    resetInitialRoute, checkIframeRoute, runSectionScrollSpy, scrollLiveIframeToSection,
    ensureExpectedInitialRoute,
  } = createFrameRoutes({ storyUrl, iframe, isSettled: () => settled });

  let autoRetried = false;
  let pollTimer = null;
  let failTimer = null;
  let retryTimer = null;
  let observer = null;
  let observedNode = null;

  const cleanup = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (failTimer) {
      clearTimeout(failTimer);
      failTimer = null;
    }
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    observedNode = null;
  };
  frameSession.iframeWatchCleanup = cleanup;

  const triggerAutoBustRetry = () => {
    if (settled || autoRetried || !iframe.isConnected) return false;
    autoRetried = true;
    const freshBust = String(Date.now());
    state.iframeCacheBust = freshBust;
    const currentHref = iframe.dataset.storyUrl || iframe.getAttribute('src') || storyUrl;
    const nextUrl = appendCacheBust(currentHref, freshBust);
    iframe.dataset.storyUrl = nextUrl;
    resetInitialRoute();
    try {
      navigateIframeWithoutHistory(iframe, new URL(nextUrl, window.location.href), nextUrl);
    } catch {
      iframe.setAttribute('src', nextUrl);
    }
    return true;
  };

  const bindChunkErrorRecovery = () => {
    try {
      const win = iframe.contentWindow;
      if (!win || win._thinruleChunkRecoveryBound) return;
      win._thinruleChunkRecoveryBound = true;
      win.addEventListener('vite:preloadError', (ev) => {
        if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
        triggerAutoBustRetry();
      });
      win.addEventListener('unhandledrejection', (ev) => {
        const msg = String(ev?.reason?.message || ev?.reason || '');
        if (/Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk/i.test(msg)) {
          triggerAutoBustRetry();
        }
      });
      actions.installIframeFaultCapture(iframe);
    } catch {
      // ignore cross-origin or transient errors
    }
  };

  const sync = () => syncLiveFrame({ iframe, checkIframeRoute, runSectionScrollSpy, scrollLiveIframeToSection });

  const checkRendered = (fromLoadEvent = false) => {
    if (!iframe.isConnected) {
      cleanup();
      return false;
    }
    try {
      const doc = iframe.contentDocument;
      if (!doc) {
        if (fromLoadEvent) {
          settled = true;
          if (failTimer) { clearTimeout(failTimer); failTimer = null; }
          if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
          if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
          if (loader) loader.classList.add('hidden');
          actions.syncIframeEditModeFlag(iframe);
          actions.syncLiveIframeTextEdits(iframe);
          if (state.pendingStageScrollCommentId) {
            const scrollCid = state.pendingStageScrollCommentId;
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
          return true;
        }
        return false;
      }
      const hasContent = hasIframeRenderedContent(doc);
      const watchTarget = doc.body || doc.documentElement;
      if (watchTarget && observedNode !== watchTarget) {
        if (observer) observer.disconnect();
        observer = new MutationObserver(() => {
          checkRendered();
        });
        observer.observe(watchTarget, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['aria-selected', 'data-state', 'hidden'],
        });
        observedNode = watchTarget;
      }
      if (hasContent) {
        if (!settled) {
          settled = true;
          if (failTimer) {
            clearTimeout(failTimer);
            failTimer = null;
          }
          if (retryTimer) {
            clearTimeout(retryTimer);
            retryTimer = null;
          }
          if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
          }
          if (loader) loader.classList.add('hidden');
        }
        sync();
        return true;
      }
    } catch {
      if (fromLoadEvent) {
        settled = true;
        if (failTimer) { clearTimeout(failTimer); failTimer = null; }
        if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
        if (loader) loader.classList.add('hidden');
        actions.syncIframeEditModeFlag(iframe);
        actions.syncLiveIframeTextEdits(iframe);
        return true;
      }
    }
    return false;
  };

  pollTimer = setInterval(checkRendered, 200);
  failTimer = setTimeout(() => {
    if (settled) return;
    if (checkRendered()) return;
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (loader && loader.isConnected) {
      const freshOpenUrl = appendCacheBust(iframe.dataset.storyUrl || storyUrl, state.iframeCacheBust || Date.now());
      loader.classList.remove('hidden');
      loader.innerHTML = `
        <div class="live-loader-error">
          <div class="live-loader-title">Live preview failed to load</div>
          <div class="live-loader-sub">Preview did not render within 15 seconds.</div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px;">
            <button type="button" class="btn btn-primary" data-force-refresh-stage="1">Reload without cache</button>
            <a class="btn btn-ghost" href="${esc(freshOpenUrl)}" target="_blank" rel="noopener noreferrer">Open in new tab ↗</a>
          </div>
        </div>
      `;
    }
  }, 15000);

  iframe.addEventListener('load', () => {
    if (!iframe.isConnected) return;
    frameSession.iframeLoadSeq += 1;
    bindChunkErrorRecovery();
    attachIframePinchZoom(iframe);
    if (ensureExpectedInitialRoute()) return;
    checkRendered(true);
    sync();
    setTimeout(() => {
      if (!iframe.isConnected) return;
      attachIframePinchZoom(iframe);
      checkRendered();
      sync();
      if (hasTokenDraftChanges()) actions.applyTokenDraftToStageImmediate();
      actions.requestLiveTokenAudit({ silent: true });
      actions.autoVerifyScreenTokenDiffsAfterLoad();
    }, 450);
    setTimeout(() => {
      if (!iframe.isConnected) return;
      checkRendered();
      sync();
    }, 1200);
    if (!settled && !autoRetried) {
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = setTimeout(() => {
        retryTimer = null;
        if (!settled && !checkRendered()) {
          triggerAutoBustRetry();
        }
      }, 4500);
    }
  });

  checkRendered();
}
