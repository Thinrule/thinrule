import { $ } from '../core/dom.js';

const SWIPE_SIDEBAR_STYLE_ID = 'thinrule-swipe-compositor-fix';
const SWIPE_SIDEBAR_FIX_CSS = `
@media (min-width: 768px) {
  [data-slot="sidebar-gap"] { display: none !important; }
  [data-slot="sidebar-container"] {
    position: sticky !important;
    top: 0 !important;
    bottom: auto !important;
    left: auto !important;
    right: auto !important;
    height: 100dvh !important;
    flex-shrink: 0 !important;
    will-change: auto !important;
  }
  [data-slot="sidebar-inner"] {
    isolation: auto !important;
  }
  [data-slot="sidebar-inner"]::before {
    z-index: 0 !important;
  }
  [data-slot="sidebar-inner"] > * {
    position: relative;
    z-index: 1;
  }
}
`;

export function nudgeSwipeSidebarPaint(iframe) {
  if (!iframe) return;
  requestAnimationFrame(() => {
    try {
      const doc = iframe.contentDocument;
      if (!doc) return;
      const target = doc.querySelector('[data-slot="sidebar-inner"], [data-slot="sidebar-container"], aside');
      if (!target || target.dataset.trNudging === '1') return;
      const prevTransform = target.style.transform;
      target.dataset.trNudging = '1';
      target.style.transform = prevTransform ? `${prevTransform} translateZ(0)` : 'translateZ(0)';
      requestAnimationFrame(() => {
        try {
          target.style.transform = prevTransform;
          delete target.dataset.trNudging;
        } catch {
          // ignore detached iframe
        }
      });
    } catch {
      // ignore cross-origin
    }
  });
}

export function getPrimaryScrollHost(doc) {
  if (!doc) return null;
  const candidates = doc.querySelectorAll('main, [data-slot="sidebar-inset"], [data-scroll-container]');
  for (const el of candidates) {
    if (el && el.scrollHeight > el.clientHeight + 4) return el;
  }
  return null;
}

export function mirrorSwipeScrollPositions(srcIframe, dstIframe) {
  if (!srcIframe || !dstIframe) return;
  try {
    const sWin = srcIframe.contentWindow;
    const dWin = dstIframe.contentWindow;
    if (sWin && dWin) {
      const sy = sWin.scrollY || 0;
      if (Math.abs((dWin.scrollY || 0) - sy) > 1) dWin.scrollTo(0, sy);
    }
    const sHost = getPrimaryScrollHost(srcIframe.contentDocument);
    const dHost = getPrimaryScrollHost(dstIframe.contentDocument);
    if (sHost && dHost && Math.abs(dHost.scrollTop - sHost.scrollTop) > 1) {
      dHost.scrollTop = sHost.scrollTop;
    }
  } catch {
    // ignore cross-origin
  }
}

let swipeScrollSyncCleanup = null;

export function detachSwipeScrollSync() {
  if (typeof swipeScrollSyncCleanup === 'function') {
    try {
      swipeScrollSyncCleanup();
    } catch {
      // ignore
    }
    swipeScrollSyncCleanup = null;
  }
}

export function stabilizeCompareSwipeIframe(iframe, enabled = true) {
  if (!iframe) return;
  iframe._swipeStabilizeWanted = Boolean(enabled);
  const applyNow = () => {
    try {
      const doc = iframe.contentDocument;
      if (!doc || !doc.head) return;
      const existing = doc.getElementById(SWIPE_SIDEBAR_STYLE_ID);
      if (!iframe._swipeStabilizeWanted) {
        if (existing) existing.remove();
        return;
      }
      if (!existing) {
        const st = doc.createElement('style');
        st.id = SWIPE_SIDEBAR_STYLE_ID;
        st.textContent = SWIPE_SIDEBAR_FIX_CSS;
        doc.head.appendChild(st);
      }
      nudgeSwipeSidebarPaint(iframe);
      if (doc.fonts?.ready) {
        doc.fonts.ready.then(() => {
          if (iframe._swipeStabilizeWanted) nudgeSwipeSidebarPaint(iframe);
        }).catch(() => {});
      }
      const liveFr = $('live-iframe');
      if (iframe !== liveFr && liveFr) {
        mirrorSwipeScrollPositions(liveFr, iframe);
      }
    } catch {
      // ignore cross-origin
    }
  };
  applyNow();
  if (enabled && !iframe._swipeStabilizeBound) {
    iframe._swipeStabilizeBound = true;
    const onLoad = () => {
      if (!iframe._swipeStabilizeWanted) return;
      applyNow();
      setTimeout(() => { if (iframe._swipeStabilizeWanted) applyNow(); }, 180);
      setTimeout(() => { if (iframe._swipeStabilizeWanted) applyNow(); }, 650);
    };
    iframe.addEventListener('load', onLoad);
  }
}

export function setSwipeScrollCleanup(cleanup) { swipeScrollSyncCleanup = cleanup; }
