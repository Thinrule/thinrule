import { actions } from '../core/actions.js';
import { $, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { VIEWPORT_PRESETS, isMobileViewport } from '../utils/viewport.js';
import { applyDesktopScale, getStagePaddingInsets } from './scale.js';

function resetViewportToDefault() {
  state.viewportPreset = 'auto';
  state.viewportW = null;
  state.viewportH = null;
  state.screenZoom = 'fit';
  state.openPopover = null;
  applyDesktopScale();
  actions.render(true);
  toast('Viewport reset to Auto (Fill)');
}

function fillViewportToStage(dir) {
  const stage = $('stage-scroll');
  const box = $('live-frame-box');
  if (!stage || !box) {
    resetViewportToDefault();
    return;
  }
  const { padX: stagePadX, padY: stagePadY } = getStagePaddingInsets(stage);
  const devSwipeHeadEl = $('dev-swipe-head');
  const devSwipeHeadH = devSwipeHeadEl ? Math.ceil(devSwipeHeadEl.getBoundingClientRect().height || 34) : 0;
  const availW = Math.max(360, Math.min(3840, Math.floor(stage.clientWidth - stagePadX)));
  const availH = Math.max(360, Math.min(2400, Math.floor(stage.clientHeight - stagePadY - devSwipeHeadH)));
  const curW = Math.max(320, Math.min(3840, Number(box.dataset.nativeW) || state.viewportW || 1440));
  const curH = Math.max(360, Math.min(2400, Number(box.dataset.nativeH) || state.viewportH || 900));
  const fillW = dir === 'w' || dir === 'e' || dir === 'sw' || dir === 'se';
  const fillH = dir === 's' || dir === 'sw' || dir === 'se';
  const nextW = fillW ? availW : curW;
  const effectiveFitScale = Math.min(1, availW / Math.max(320, nextW));
  const targetH = Math.max(360, Math.min(2400, Math.floor(availH / Math.max(0.25, effectiveFitScale))));
  const alreadyW = !fillW || Math.abs(curW - availW) <= 4;
  const alreadyH = !fillH || Math.abs(curH - targetH) <= 4;
  if (state.viewportPreset === 'custom' && alreadyW && alreadyH) {
    resetViewportToDefault();
    return;
  }
  state.viewportPreset = 'custom';
  state.screenZoom = 'fit';
  if (fillW) state.viewportW = availW;
  else if (!state.viewportW) state.viewportW = curW;
  if (fillH) state.viewportH = targetH;
  applyDesktopScale();
  actions.render(true);
  toast(fillW && fillH ? `Filled stage (${availW} × ${targetH})` : fillW ? `Filled width (${availW}px)` : `Filled height (${targetH}px)`);
}

export function bindFrameResizeHandles() {
  const wrap = $('frame-stage-wrap');
  const box = $('live-frame-box');
  if (!wrap || !box) return;
  const handles = wrap.querySelectorAll('[data-frame-resize]');
  if (handles.length === 0) return;

  handles.forEach((handle) => {
    let lastTapAt = 0;
    const dir = handle.dataset.frameResize || 'e';
    handle.ondblclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      fillViewportToStage(dir);
    };
    handle.onpointerdown = (e) => {
      if (e.button !== 0 || isMobileViewport()) return;
      const nowMs = Date.now();
      if (e.detail >= 2 || nowMs - lastTapAt < 340) {
        lastTapAt = 0;
        e.preventDefault();
        e.stopPropagation();
        fillViewportToStage(dir);
        return;
      }
      lastTapAt = nowMs;
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const startW = Math.max(320, Math.min(3840, Number(box.dataset.nativeW) || state.viewportW || 1440));
      const startH = Math.max(360, Math.min(2400, Number(box.dataset.nativeH) || state.viewportH || 900));
      const startScale = Number(box.dataset.scale) || 1;
      const cursorClass =
        dir === 'e' || dir === 'w'
          ? 'ew-resize'
          : dir === 's'
            ? 'ns-resize'
            : dir === 'sw'
              ? 'nesw-resize'
              : 'nwse-resize';
      const hasHeight = dir === 's' || dir === 'se' || dir === 'sw';

      const shield = document.createElement('div');
      shield.className = 'frame-resize-shield';
      shield.style.cursor = cursorClass;
      document.body.appendChild(shield);
      wrap.classList.add('is-resizing');
      const badge = $('frame-resize-badge');

      const updateBadge = (w, h) => {
        if (!badge) return;
        const sc = Number(box.dataset.scale) || 1;
        const pct = sc < 0.995 ? ` · ${Math.round(sc * 100)}%` : '';
        badge.textContent = `${w} × ${h}${pct}`;
        badge.classList.remove('hidden');
      };
      updateBadge(startW, startH);

      let rafId = null;
      let pendingW = startW;
      let pendingH = startH;

      const onMove = (ev) => {
        ev.preventDefault();
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        ({ width: pendingW, height: pendingH } = resizedViewport(dir, startW, startH, dx, dy, startScale));
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
          rafId = null;
          state.viewportPreset = 'custom';
          state.viewportW = pendingW;
          if (hasHeight) {
            state.viewportH = pendingH;
          }
          applyDesktopScale();
          updateBadge(pendingW, Number(box.dataset.nativeH) || pendingH);
        });
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
          state.viewportPreset = 'custom';
          state.viewportW = pendingW;
          if (hasHeight) state.viewportH = pendingH;
          applyDesktopScale();
        }
        shield.remove();
        wrap.classList.remove('is-resizing');
        badge?.classList.add('hidden');
        const matched = VIEWPORT_PRESETS.find((vp) => vp.w && vp.w === state.viewportW && (vp.h === null || vp.h === state.viewportH));
        state.viewportPreset = matched ? matched.id : 'custom';
        const vpBtn = document.querySelector('.canvas-dock .dock-vp-btn');
        if (vpBtn) vpBtn.classList.toggle('active-vp', state.viewportPreset !== 'auto');
      };

      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
    };
  });
}

export function resizedViewport(dir, startW, startH, dx, dy, startScale = 1) {
  const hasWidth = ['e', 'w', 'se', 'sw'].includes(dir);
  const hasHeight = ['s', 'se', 'sw'].includes(dir);
  const sign = dir === 'w' || dir === 'sw' ? -1 : 1;
  return {
    width: hasWidth ? Math.max(320, Math.min(3840, Math.round(startW + (sign * dx * 2) / startScale))) : startW,
    height: hasHeight ? Math.max(360, Math.min(2400, Math.round(startH + dy / startScale))) : startH,
  };
}
