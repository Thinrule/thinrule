import { $, hasSameOriginIframeDoc } from '../core/dom.js';
import { state } from '../core/store.js';
import { reanchorVisiblePins } from '../pins/reanchor.js';
import { isMobileViewport, resolveCompareShotLogicalViewport } from '../utils/viewport.js';
import { nudgeSwipeSidebarPaint } from './swipe-frames.js';
import { applyTwoUpScale } from './two-up.js';

const stageAutoFillObserved = new WeakSet();
let stageAutoFillRaf = null;

function bindStageAutoFillObserver(stage) {
  if (!stage || typeof ResizeObserver !== 'function' || stageAutoFillObserved.has(stage)) return;
  stageAutoFillObserved.add(stage);
  const ro = new ResizeObserver(() => {
    if (stageAutoFillRaf) return;
    stageAutoFillRaf = requestAnimationFrame(() => {
      stageAutoFillRaf = null;
      if (state.level === 'inbox') applyDesktopScale();
    });
  });
  ro.observe(stage);
}

export function getStagePaddingInsets(stage) {
  let padX = state.hideLeftRail || state.hideRightDrawer ? 68 : 40;
  let padY = 34;
  try {
    if (stage && typeof getComputedStyle === 'function') {
      const cs = getComputedStyle(stage);
      const pl = parseFloat(cs.paddingLeft) || 0;
      const pr = parseFloat(cs.paddingRight) || 0;
      const pt = parseFloat(cs.paddingTop) || 0;
      const pb = parseFloat(cs.paddingBottom) || 0;
      if (pl + pr > 0) padX = Math.ceil(pl + pr);
      if (pt + pb > 0) padY = Math.ceil(pt + pb);
    }
  } catch {
    // fallback to defaults
  }
  return { padX, padY };
}

function resolvePortraitShotLogicalWidth(img) {
  const natW = Number(img?.naturalWidth || 0);
  const natH = Number(img?.naturalHeight || 0);
  if (natW <= 0 || natH <= 0 || natH / natW < 1.6) return 0;
  if (natW >= 700 && natW <= 920) return Math.round(natW / 2);
  if (natW >= 320 && natW <= 480) return natW;
  return 0;
}

export function applyDesktopScale() {
  if ($('compare-twoup-grid')) {
    applyTwoUpScale();
    return;
  }
  const box = $('live-frame-box');
  const stage = $('stage-scroll');
  const iframe = $('live-iframe');
  if (!box || !stage) return;
  bindStageAutoFillObserver(stage);
  const mobile = isMobileViewport();
  const isAutoFill = !mobile && state.viewportPreset === 'auto' && state.viewportH === null;
  const isCustomOrPreset = !mobile && (state.viewportPreset !== 'auto' || state.viewportH !== null);
  const useViewportScaling = Boolean(iframe && (box.classList.contains('is-desktop-1440') || isAutoFill || isCustomOrPreset));
  if (!useViewportScaling) {
    if (iframe) iframe.dataset.boardScale = '1';
    const shotImg = !iframe ? box.querySelector('.stage-shot-img') : null;
    if (shotImg && !shotImg.complete && !shotImg.dataset.trScaleBound) {
      shotImg.dataset.trScaleBound = '1';
      shotImg.addEventListener('load', () => applyDesktopScale(), { once: true });
    }
    const portraitW = shotImg && shotImg.complete ? resolvePortraitShotLogicalWidth(shotImg) : 0;
    const shotNatW = shotImg && shotImg.complete ? Number(shotImg.naturalWidth || 0) : 0;
    const logicalW = portraitW > 0 ? portraitW : (shotNatW > 1920 ? Math.round(shotNatW / 2) : shotNatW || 1440);
    box.style.blockSize = '';
    if (state.screenZoom === 'fit') {
      box.style.inlineSize = '100%';
      box.style.maxInlineSize = portraitW > 0 ? `${portraitW}px` : '1440px';
    } else {
      box.style.inlineSize = `${Math.round(logicalW * Number(state.screenZoom))}px`;
      box.style.maxInlineSize = 'none';
    }
    const zoomBtnEl = document.querySelector('.canvas-dock [data-screen-zoom="fit"]');
    if (zoomBtnEl && shotImg && shotImg.complete && logicalW > 0) {
      const renderedW = Math.round(box.getBoundingClientRect().width || 0);
      if (renderedW > 0) {
        const pct = Math.max(10, Math.min(400, Math.round((renderedW / logicalW) * 100)));
        zoomBtnEl.textContent = state.screenZoom === 'fit' ? `Fit \u00B7 ${pct}%` : `${Math.round(Number(state.screenZoom) * 100)}%`;
      }
    }
    reanchorVisiblePins();
    return;
  }
  box.classList.add('is-desktop-1440');
  box.classList.toggle('is-auto-fill', isAutoFill);
  const devSwipeHeadEl = $('dev-swipe-head');
  const devSwipeHeadH = devSwipeHeadEl ? Math.ceil(devSwipeHeadEl.getBoundingClientRect().height || 34) : 0;
  const { padX: stagePadX, padY: stagePadY } = getStagePaddingInsets(stage);
  const availW = mobile ? Math.max(240, stage.clientWidth - 16) : Math.max(360, stage.clientWidth - stagePadX);
  const availH = mobile ? Math.max(320, stage.clientHeight - 36 - devSwipeHeadH) : Math.max(360, stage.clientHeight - stagePadY - devSwipeHeadH);
  const autoWideFill = isAutoFill && availW >= 1240;
  const compareOverlay = box.querySelector('#compare-stage-overlay');
  const matchedCompareVp = !mobile && compareOverlay ? resolveCompareShotLogicalViewport(compareOverlay) : null;
  const baseNativeW = mobile
    ? 1440
    : autoWideFill
      ? Math.max(1240, Math.min(5120, Math.round(availW)))
      : isAutoFill
        ? 1440
        : Math.max(320, Math.min(3840, Math.round(Number(state.viewportW) || 1440)));
  const nativeW = matchedCompareVp ? matchedCompareVp.w : baseNativeW;
  const fitScale = matchedCompareVp
    ? Math.min(1, availW / nativeW, availH / matchedCompareVp.h)
    : autoWideFill
      ? 1
      : Math.min(1, availW / nativeW);
  const scale = state.screenZoom === 'fit' ? fitScale : Number(state.screenZoom) || 1;
  const nativeH = matchedCompareVp
    ? matchedCompareVp.h
    : mobile
      ? 1050
      : autoWideFill
        ? Math.max(360, Math.min(2800, Math.round(availH)))
        : state.viewportH !== null && Number.isFinite(Number(state.viewportH))
          ? Math.max(360, Math.min(2400, Math.round(Number(state.viewportH))))
          : Math.max(640, Math.min(1600, Math.floor(availH / Math.max(0.25, fitScale))));
  const prevScale = Number(box.dataset.scale || 0);
  const scaledBoxW = Math.round(nativeW * scale);
  const scaledBoxH = Math.round(nativeH * scale);
  iframe.style.inlineSize = `${nativeW}px`;
  iframe.style.blockSize = `${nativeH}px`;
  iframe.style.transform = scale === 1 ? 'none' : `scale(${scale})`;
  const compareIframe = box.querySelector('.compare-before-iframe');
  if (compareIframe) {
    compareIframe.style.inlineSize = `${nativeW}px`;
    compareIframe.style.blockSize = `${nativeH}px`;
    compareIframe.style.transform = scale === 1 ? 'none' : `scale(${scale})`;
  }
  box.style.inlineSize = `${scaledBoxW}px`;
  box.style.blockSize = `${scaledBoxH}px`;
  box.style.maxInlineSize = 'none';
  box.style.setProperty('--frame-scale', String(scale));
  box.style.setProperty('--compare-stage-w', `${scaledBoxW}px`);
  if (devSwipeHeadEl) {
    devSwipeHeadEl.style.inlineSize = `${scaledBoxW}px`;
  }
  box.dataset.scale = String(scale);
  if (iframe) iframe.dataset.boardScale = String(scale);
  box.dataset.fitScale = String(fitScale);
  box.dataset.nativeW = String(nativeW);
  box.dataset.nativeH = String(nativeH);
  if (compareIframe && Math.abs(prevScale - scale) > 0.002) {
    nudgeSwipeSidebarPaint(compareIframe);
    nudgeSwipeSidebarPaint(iframe);
  }
  const zoomBtnEl = document.querySelector('.canvas-dock [data-screen-zoom="fit"]');
  if (zoomBtnEl) {
    zoomBtnEl.textContent = state.screenZoom === 'fit' ? (isAutoFill ? '100%' : `Fit · ${Math.round(scale * 100)}%`) : `${Math.round(scale * 100)}%`;
  }
  try {
    const sy = hasSameOriginIframeDoc(iframe)
      ? (iframe.contentWindow?.scrollY || 0)
      : Number(state.currentIframeScrollY || 0);
    box.style.setProperty('--frame-scroll-y', `${sy}px`);
  } catch {
    box.style.setProperty('--frame-scroll-y', `${Number(state.currentIframeScrollY || 0)}px`);
  }
  reanchorVisiblePins();
}

let stageZoomHudTimer = null;
export function showStageZoomHud(text) {
  const stage = $('stage-scroll');
  if (!stage) return;
  let hud = document.getElementById('stage-zoom-hud');
  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'stage-zoom-hud';
    hud.className = 'stage-zoom-hud';
    hud.setAttribute('aria-live', 'polite');
    stage.parentElement?.appendChild(hud);
  }
  hud.textContent = text;
  hud.classList.add('is-visible');
  if (stageZoomHudTimer) clearTimeout(stageZoomHudTimer);
  stageZoomHudTimer = setTimeout(() => {
    hud.classList.remove('is-visible');
  }, 750);
}

function getCurrentEffectiveScreenScale() {
  const box = $('live-frame-box');
  if (state.screenZoom !== 'fit') {
    const n = Number(state.screenZoom);
    if (Number.isFinite(n) && n > 0) return n;
  }
  const ds = Number(box?.dataset?.scale);
  if (Number.isFinite(ds) && ds > 0) return ds;
  const stage = $('stage-scroll');
  const nativeW = Math.max(320, Number(state.viewportW) || 1440);
  const availW = stage ? Math.max(320, stage.clientWidth - 52) : 1000;
  return Math.min(1, availW / nativeW);
}

export function applySmoothScreenZoom(multiplier, clientX = null, clientY = null) {
  if (state.level !== 'inbox') return;
  const stage = $('stage-scroll');
  const box = $('live-frame-box');
  if (!stage || !box) return;

  const prevScale = getCurrentEffectiveScreenScale();
  const nextScale = Math.max(0.35, Math.min(3.0, prevScale * multiplier));
  if (Math.abs(nextScale - prevScale) < 0.001) return;

  const stageRect = stage.getBoundingClientRect();
  const boxRectBefore = box.getBoundingClientRect();
  const anchorX = clientX !== null && Number.isFinite(clientX) ? clientX : stageRect.left + stageRect.width / 2;
  const anchorY = clientY !== null && Number.isFinite(clientY) ? clientY : stageRect.top + stageRect.height / 2;
  const relBoxX = (anchorX - boxRectBefore.left) / Math.max(1, boxRectBefore.width);
  const relBoxY = (anchorY - boxRectBefore.top) / Math.max(1, boxRectBefore.height);

  state.screenZoom = Math.round(nextScale * 1000) / 1000;
  applyDesktopScale();

  const boxRectAfter = box.getBoundingClientRect();
  const desiredAnchorX = boxRectAfter.left + relBoxX * boxRectAfter.width;
  const desiredAnchorY = boxRectAfter.top + relBoxY * boxRectAfter.height;
  stage.scrollLeft += desiredAnchorX - anchorX;
  stage.scrollTop += desiredAnchorY - anchorY;

  showStageZoomHud(`${Math.round(nextScale * 100)}%`);
}

export function handleStageWheelZoom(e, coordMapper = null) {
  if (state.level !== 'inbox') return false;
  const isEmbedded = document.documentElement.dataset.embed === '1';
  if (isEmbedded && !(e.ctrlKey || e.metaKey)) return false;
  if (!(e.ctrlKey || e.metaKey || e.altKey)) return false;
  e.preventDefault();
  e.stopPropagation();
  const deltaModeScale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 120 : 1;
  const dy = e.deltaY * deltaModeScale;
  if (!dy) return true;
  // Trackpad pinch emits small frequent ctrl+wheel deltas (~1-20); mouse wheel emits ~100
  const sensitivity = e.ctrlKey && Math.abs(dy) < 40 ? 0.0085 : 0.002;
  const clampedDelta = Math.max(-180, Math.min(180, dy));
  const factor = Math.exp(-clampedDelta * sensitivity);
  const pt = coordMapper ? coordMapper(e.clientX, e.clientY) : { x: e.clientX, y: e.clientY };
  applySmoothScreenZoom(factor, pt.x, pt.y);
  return true;
}

export function stepScreenZoom(dir) {
  const stops = isMobileViewport() ? [0.4, 0.55, 0.75, 1, 1.25, 1.5, 2] : [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
  const cur = getCurrentEffectiveScreenScale();
  let next = cur;
  if (dir > 0) {
    next = stops.find((s) => s > cur + 0.03) ?? stops[stops.length - 1];
  } else {
    const lower = stops.filter((s) => s < cur - 0.03);
    next = lower.length > 0 ? lower[lower.length - 1] : stops[0];
  }
  applySmoothScreenZoom(next / Math.max(0.01, cur));
}
