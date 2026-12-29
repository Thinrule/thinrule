import { $, hasSameOriginIframeDoc } from '../core/dom.js';
import { state } from '../core/store.js';

export function bindPinGeometry(overlay) {
  const getIframeScrollY = () => {
    const iframe = $('live-iframe');
    if (hasSameOriginIframeDoc(iframe)) {
      try {
        return iframe.contentWindow?.scrollY || 0;
      } catch {
        return Number(state.currentIframeScrollY || 0);
      }
    }
    return Number(state.currentIframeScrollY || 0);
  };

  const applyLiveCommentGeometry = (cid, geo, isDesktop1440) => {
    const badge = overlay.querySelector(`.pin-badge[data-focus-comment="${CSS.escape(cid)}"]`);
    const region = overlay.querySelector(`.pin-region[data-focus-comment="${CSS.escape(cid)}"]`);
    const topCss =
      isDesktop1440 && geo.nativeY !== null && geo.nativeY !== undefined
        ? `calc((${geo.nativeY}px - var(--frame-scroll-y, 0px)) * var(--frame-scale, 1))`
        : `${geo.pinY}%`;
    if (badge) {
      badge.style.insetInlineStart = `${geo.pinX}%`;
      badge.style.insetBlockStart = topCss;
    }
    if (region && geo.pinW > 1.5 && geo.pinH > 1.5) {
      const hCss =
        isDesktop1440 && geo.nativeH >= 12
          ? `calc(${geo.nativeH}px * var(--frame-scale, 1))`
          : `${geo.pinH}%`;
      region.style.insetInlineStart = `${geo.pinX}%`;
      region.style.insetBlockStart = topCss;
      region.style.inlineSize = `${geo.pinW}%`;
      region.style.blockSize = hCss;
    }
  };

  const sliderLine = overlay.querySelector('.compare-slider-line');
  if (sliderLine) {
    sliderLine.onkeydown = (ev) => {
      const step = ev.shiftKey ? 1 : 5;
      let nextPos = null;
      if (ev.key === 'ArrowLeft') nextPos = Math.max(0, (state.comparePos ?? 50) - step);
      else if (ev.key === 'ArrowRight') nextPos = Math.min(100, (state.comparePos ?? 50) + step);
      else if (ev.key === 'Home') nextPos = 0;
      else if (ev.key === 'End') nextPos = 100;
      if (nextPos === null) return;
      ev.preventDefault();
      ev.stopPropagation();
      state.comparePos = nextPos;
      overlay.style.setProperty('--compare-pos', `${nextPos}%`);
      const beforeWrap = overlay.querySelector('.compare-before-wrap');
      if (beforeWrap) beforeWrap.style.clipPath = `inset(0 ${Math.max(0, 100 - nextPos)}% 0 0)`;
      sliderLine.setAttribute('aria-valuenow', String(Math.round(nextPos)));
    };
  }
  return { getIframeScrollY, applyLiveCommentGeometry };
}

export function measurePinRegion({ downX, downY, downClientX, downClientY }, e, rect) {
  const upX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
  const upY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
  const pinX = Math.round(Math.min(downX, upX) * 10) / 10;
  const pinY = Math.round(Math.min(downY, upY) * 10) / 10;
  const pinW = Math.round(Math.abs(upX - downX) * 10) / 10;
  const pinH = Math.round(Math.abs(upY - downY) * 10) / 10;
  const dragDistPx = Math.hypot(e.clientX - downClientX, e.clientY - downClientY);
  const isDragRect = dragDistPx >= 6 && (pinW >= 0.8 || pinH >= 0.8);
  return { pinX, pinY, pinW, pinH, isDragRect };
}
