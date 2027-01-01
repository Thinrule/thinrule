import { $, hasSameOriginIframeDoc } from '../core/dom.js';
import { state } from '../core/store.js';
import { inspectReactDomUnder } from './diagnostics-dom.js';
import { requestCrossOriginRegionInspect } from './inspect.js';
import { reanchorVisiblePins } from './reanchor.js';

export function bindOverlayHover({ overlay, readout, box }) {
  let lastCrossOriginHoverTs = -Infinity;
  let hoverInsideOverlay = false;
  overlay.onmousemove = (e) => {
    if (state.cursorMode !== 'comment') return;
    hoverInsideOverlay = true;
    const iframe = $('live-iframe');
    if (!iframe || hasSameOriginIframeDoc(iframe)) {
      const desc = inspectReactDomUnder(e.clientX, e.clientY);
      if (desc && readout) {
        readout.textContent = desc;
        readout.classList.remove('hidden');
      }
      return;
    }
    const now = performance.now ? performance.now() : Date.now();
    if (now - lastCrossOriginHoverTs < 75) return;
    lastCrossOriginHoverTs = now;
    requestCrossOriginRegionInspect(iframe, e.clientX, e.clientY, e.clientX, e.clientY, 'hover', 600).then((res) => {
      if (!hoverInsideOverlay || state.cursorMode !== 'comment') return;
      if (res && res.label && readout) {
        readout.textContent = res.label;
        readout.classList.remove('hidden');
      }
    });
  };
  overlay.onmouseleave = () => {
    hoverInsideOverlay = false;
    readout?.classList.add('hidden');
  };

  if (!overlay.dataset.wheelBridgeBound) {
    overlay.dataset.wheelBridgeBound = '1';
    overlay.addEventListener(
      'wheel',
      (ev) => {
        if (state.cursorMode !== 'comment') return;
        if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
        const iframe = $('live-iframe');
        let win = null;
        let doc = null;
        try {
          win = iframe?.contentWindow || null;
          doc = iframe?.contentDocument || null;
        } catch {
          return;
        }
        if (!win || !doc) return;
        const rect = box.getBoundingClientRect();
        const scale = Number(box.dataset.scale) || (rect.width > 0 ? rect.width / (Number(box.dataset.nativeW) || 1440) : 1);
        const dx = ev.deltaMode === 1 ? ev.deltaX * 28 : ev.deltaMode === 2 ? ev.deltaX * win.innerWidth : ev.deltaX;
        const dy = ev.deltaMode === 1 ? ev.deltaY * 28 : ev.deltaMode === 2 ? ev.deltaY * win.innerHeight : ev.deltaY;
        const safeScale = scale > 0.05 ? scale : 1;
        const localX = (ev.clientX - rect.left) / safeScale;
        const localY = (ev.clientY - rect.top) / safeScale;

        try {
          const hitList = typeof doc.elementsFromPoint === 'function' ? doc.elementsFromPoint(localX, localY) : [];
          for (const el of hitList) {
            if (!el || el === doc.documentElement || el === doc.body) continue;
            const cs = win.getComputedStyle(el);
            const canScrollY = (cs.overflowY === 'auto' || cs.overflowY === 'scroll' || cs.overflowY === 'overlay') && el.scrollHeight > el.clientHeight + 2;
            const canScrollX = (cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.overflowX === 'overlay') && el.scrollWidth > el.clientWidth + 2;
            if (canScrollY && Math.abs(dy) >= Math.abs(dx)) {
              const atTop = el.scrollTop <= 0 && dy < 0;
              const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && dy > 0;
              if (!atTop && !atBottom) {
                el.scrollTop += dy;
                ev.preventDefault();
                reanchorVisiblePins();
                return;
              }
            }
            if (canScrollX && Math.abs(dx) > Math.abs(dy)) {
              const atLeft = el.scrollLeft <= 0 && dx < 0;
              const atRight = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && dx > 0;
              if (!atLeft && !atRight) {
                el.scrollLeft += dx;
                ev.preventDefault();
                reanchorVisiblePins();
                return;
              }
            }
          }
        } catch {
          // ignore cross-frame or layout read errors
        }

        const scrollEl = doc.scrollingElement || doc.documentElement || doc.body;
        const maxScrollY = Math.max(0, (scrollEl?.scrollHeight || 0) - win.innerHeight);
        const maxScrollX = Math.max(0, (scrollEl?.scrollWidth || 0) - win.innerWidth);
        if (maxScrollY > 2 || maxScrollX > 2) {
          win.scrollBy(dx, dy);
          const nextSy = win.scrollY || 0;
          if (box.classList.contains('is-desktop-1440')) {
            box.style.setProperty('--frame-scroll-y', `${nextSy}px`);
          }
          reanchorVisiblePins();
          ev.preventDefault();
        }
      },
      { passive: false }
    );
  }
}
