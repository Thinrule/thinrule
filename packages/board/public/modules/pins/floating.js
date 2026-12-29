import { $ } from '../core/dom.js';
import { state } from '../core/store.js';

export function renderPanelDragGripSvg() {
  return '<svg class="panel-drag-grip-svg" width="10" height="14" viewBox="0 0 10 14" fill="currentColor" aria-hidden="true"><circle cx="2.5" cy="2.5" r="1.2"/><circle cx="7.5" cy="2.5" r="1.2"/><circle cx="2.5" cy="7" r="1.2"/><circle cx="7.5" cy="7" r="1.2"/><circle cx="2.5" cy="11.5" r="1.2"/><circle cx="7.5" cy="11.5" r="1.2"/></svg>';
}

export function computeSmartFloatingPosition(anchorRect, panelW, panelH, { frameRect = null, pad = 12, gap = 14 } = {}) {
  const vw = (typeof window !== 'undefined' && window.innerWidth) || 1280;
  const vh = (typeof window !== 'undefined' && window.innerHeight) || 800;
  const maxLeft = Math.max(pad, vw - panelW - pad);
  const maxTop = Math.max(pad, vh - panelH - pad);
  const clampX = (x) => Math.round(Math.max(pad, Math.min(maxLeft, x)));
  const clampY = (y) => Math.round(Math.max(pad, Math.min(maxTop, y)));

  if (!anchorRect || (anchorRect.width === 0 && anchorRect.height === 0 && anchorRect.left === 0 && anchorRect.top === 0)) {
    return { left: clampX((vw - panelW) / 2), top: clampY((vh - panelH) / 2) };
  }

  if (frameRect && frameRect.width > 0 && frameRect.width <= 540) {
    const frameRightSpace = vw - pad - (frameRect.right + gap);
    const frameLeftSpace = frameRect.left - gap - pad;
    if (frameRightSpace >= panelW) {
      return { left: clampX(frameRect.right + gap), top: clampY(anchorRect.top - 10) };
    }
    if (frameLeftSpace >= panelW) {
      return { left: clampX(frameRect.left - panelW - gap), top: clampY(anchorRect.top - 10) };
    }
  }

  const rightSpace = vw - pad - (anchorRect.right + gap);
  const leftSpace = anchorRect.left - gap - pad;
  const belowSpace = vh - pad - (anchorRect.bottom + gap);
  const aboveSpace = anchorRect.top - gap - pad;

  if (rightSpace >= panelW) {
    return { left: clampX(anchorRect.right + gap), top: clampY(anchorRect.top - 10) };
  }
  if (leftSpace >= panelW) {
    return { left: clampX(anchorRect.left - panelW - gap), top: clampY(anchorRect.top - 10) };
  }
  if (belowSpace >= panelH) {
    return { left: clampX(anchorRect.left - 12), top: clampY(anchorRect.bottom + gap) };
  }
  if (aboveSpace >= panelH) {
    return { left: clampX(anchorRect.left - 12), top: clampY(anchorRect.top - panelH - gap) };
  }
  if (rightSpace >= leftSpace) {
    return { left: clampX(anchorRect.right + gap), top: clampY(anchorRect.top - 10) };
  }
  return { left: clampX(anchorRect.left - panelW - gap), top: clampY(anchorRect.top - 10) };
}

export function clampDraggedPos(pos, panelW, panelH, pad = 10) {
  const vw = (typeof window !== 'undefined' && window.innerWidth) || 1280;
  const vh = (typeof window !== 'undefined' && window.innerHeight) || 800;
  return {
    left: Math.round(Math.max(pad, Math.min(Math.max(pad, vw - panelW - pad), pos.left))),
    top: Math.round(Math.max(pad, Math.min(Math.max(pad, vh - panelH - pad), pos.top))),
  };
}

export function positionFloatingPinPanels() {
  if (typeof document === 'undefined') return;
  const layer = document.getElementById('floating-pin-layer');
  if (!layer) return;
  const box = $('live-frame-box');
  const boxRect = box ? box.getBoundingClientRect() : null;

  const composer = layer.querySelector('.pin-composer');
  if (composer && state.pendingPin) {
    const cw = composer.offsetWidth || 360;
    const ch = composer.offsetHeight || 220;
    if (state.pendingPin.dragPos) {
      const clamped = clampDraggedPos(state.pendingPin.dragPos, cw, ch);
      state.pendingPin.dragPos = clamped;
      composer.style.left = `${clamped.left}px`;
      composer.style.top = `${clamped.top}px`;
      composer.style.visibility = '';
    } else {
      const anchorEl = document.querySelector('#live-overlay [data-pending-pin="1"]');
      let anchorRect = anchorEl ? anchorEl.getBoundingClientRect() : null;
      if ((!anchorRect || (!anchorRect.width && !anchorRect.height)) && boxRect) {
        const ax = boxRect.left + (Number(state.pendingPin.pinX || 50) / 100) * boxRect.width;
        const ay = boxRect.top + (Number(state.pendingPin.pinY || 30) / 100) * boxRect.height;
        const aw = (Number(state.pendingPin.pinW || 0) / 100) * boxRect.width;
        const ah = (Number(state.pendingPin.pinH || 0) / 100) * boxRect.height;
        anchorRect = { left: ax, top: ay, right: ax + Math.max(24, aw), bottom: ay + Math.max(24, ah), width: Math.max(24, aw), height: Math.max(24, ah) };
      }
      const pos = computeSmartFloatingPosition(anchorRect, cw, ch, { frameRect: boxRect });
      composer.style.left = `${pos.left}px`;
      composer.style.top = `${pos.top}px`;
      composer.style.visibility = '';
    }
  }

  const popover = layer.querySelector('.pin-thread-popover');
  if (popover) {
    const cid = popover.dataset.pinPopover || '';
    const pw = popover.offsetWidth || 360;
    const ph = popover.offsetHeight || 300;
    const saved = cid ? state.inlinePopoverDragPos?.[cid] : null;
    if (saved) {
      const clamped = clampDraggedPos(saved, pw, ph);
      state.inlinePopoverDragPos[cid] = clamped;
      popover.style.left = `${clamped.left}px`;
      popover.style.top = `${clamped.top}px`;
      popover.style.visibility = '';
    } else {
      const escCid = cid && typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(cid) : cid;
      const anchorEl = escCid
        ? document.querySelector(`#live-overlay .pin-region[data-focus-comment="${escCid}"]`) ||
          document.querySelector(`#live-overlay .pin-badge[data-focus-comment="${escCid}"]`)
        : null;
      const anchorRect = anchorEl ? anchorEl.getBoundingClientRect() : boxRect;
      const pos = computeSmartFloatingPosition(anchorRect, pw, ph, { frameRect: boxRect });
      popover.style.left = `${pos.left}px`;
      popover.style.top = `${pos.top}px`;
      popover.style.visibility = '';
    }
  }
}
