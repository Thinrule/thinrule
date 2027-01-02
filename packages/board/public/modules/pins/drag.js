import { state } from '../core/store.js';
import { pinInteraction } from './interaction.js';

export function bindPinDrag({ overlay, box, getIframeScrollY, dragRectEl, applyLiveCommentGeometry, drag }) {
  overlay.onpointerdown = (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

    // 1. Existing box corner resize handle (works in BOTH Interact V and Comment C modes)
    const resizeHandle = e.target.closest('[data-resize-comment]');
    if (resizeHandle) {
      const cid = resizeHandle.dataset.resizeComment;
      const corner = resizeHandle.dataset.resizeCorner || 'se';
      const comment = state.comments.find((c) => c.id === cid);
      if (!comment) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = box.getBoundingClientRect();
      const isDesktop1440 = box.classList.contains('is-desktop-1440');
      const scale = isDesktop1440 ? (Number(box.dataset.scale) || (rect.width > 0 ? rect.width / 1440 : 1)) : 1;
      const scrollY = isDesktop1440 ? getIframeScrollY() : 0;
      const regionEl = overlay.querySelector(`.pin-region[data-focus-comment="${CSS.escape(cid)}"]`);
      const regRect = regionEl ? regionEl.getBoundingClientRect() : null;
      const initLeft = regRect ? ((regRect.left - rect.left) / rect.width) * 100 : Number(comment.pinX || 0);
      const initTop = regRect ? ((regRect.top - rect.top) / rect.height) * 100 : Number(comment.pinY || 0);
      const initW = regRect ? (regRect.width / rect.width) * 100 : Number(comment.pinW || 10);
      const initH = regRect ? (regRect.height / rect.height) * 100 : Number(comment.pinH || 10);
      pinInteraction.activePinManip = {
        mode: 'resize',
        cid,
        corner,
        pointerId: e.pointerId,
        moved: true,
        startClientX: e.clientX,
        startClientY: e.clientY,
        rect,
        isDesktop1440,
        scale,
        scrollY,
        initLeft,
        initTop,
        initRight: initLeft + initW,
        initBottom: initTop + initH,
        lastGeo: null,
      };
      regionEl?.classList.add('is-dragging');
      try {
        overlay.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
      return;
    }

    // 2. Existing pin badge or region drag-to-move (works in BOTH Interact V and Comment C modes; >= 5px threshold preserves click!)
    const pinTarget = e.target.closest('.pin-badge[data-focus-comment], .pin-region[data-focus-comment]');
    if (pinTarget) {
      const cid = pinTarget.dataset.focusComment;
      const comment = state.comments.find((c) => c.id === cid);
      if (!comment) return;
      const rect = box.getBoundingClientRect();
      const isDesktop1440 = box.classList.contains('is-desktop-1440');
      const scale = isDesktop1440 ? (Number(box.dataset.scale) || (rect.width > 0 ? rect.width / 1440 : 1)) : 1;
      const scrollY = isDesktop1440 ? getIframeScrollY() : 0;
      const regionEl = overlay.querySelector(`.pin-region[data-focus-comment="${CSS.escape(cid)}"]`);
      const badgeEl = overlay.querySelector(`.pin-badge[data-focus-comment="${CSS.escape(cid)}"]`);
      const anchorEl = regionEl || badgeEl;
      const anchorRect = anchorEl ? anchorEl.getBoundingClientRect() : null;
      const hasBox = Boolean(regionEl);
      const initLeft = anchorRect
        ? (((hasBox ? anchorRect.left : anchorRect.left + anchorRect.width / 2) - rect.left) / rect.width) * 100
        : Number(comment.pinX || 0);
      const initTop = anchorRect
        ? (((hasBox ? anchorRect.top : anchorRect.top + anchorRect.height / 2) - rect.top) / rect.height) * 100
        : Number(comment.pinY || 0);
      const initW = hasBox && anchorRect ? (anchorRect.width / rect.width) * 100 : Number(comment.pinW || 0);
      const initH = hasBox && anchorRect ? (anchorRect.height / rect.height) * 100 : Number(comment.pinH || 0);
      const initNativeH = hasBox && anchorRect && isDesktop1440 ? Math.max(16, Math.round(anchorRect.height / scale)) : Number(comment.nativeH || 0);
      pinInteraction.activePinManip = {
        mode: 'move',
        cid,
        pointerId: e.pointerId,
        moved: false,
        hasBox,
        startClientX: e.clientX,
        startClientY: e.clientY,
        rect,
        isDesktop1440,
        scale,
        scrollY,
        initLeft,
        initTop,
        initW,
        initH,
        initNativeH,
        lastGeo: null,
      };
      return;
    }

    if (state.cursorMode !== 'comment') return;
    if (e.target.closest('.pin-composer') || e.target.closest('.pin-thread-popover')) return;
    e.preventDefault();
    const rect = box.getBoundingClientRect();
    drag.downClientX = e.clientX;
    drag.downClientY = e.clientY;
    drag.downX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    drag.downY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    drag.dragging = true;
    drag.activePointerId = e.pointerId;
    try {
      overlay.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    dragRectEl?.classList.remove('hidden');
    if (dragRectEl) {
      dragRectEl.style.insetInlineStart = `${drag.downX}%`;
      dragRectEl.style.insetBlockStart = `${drag.downY}%`;
      dragRectEl.style.inlineSize = '0%';
      dragRectEl.style.blockSize = '0%';
    }
  };

  overlay.onpointermove = (e) => {
    if (pinInteraction.activePinManip && e.pointerId === pinInteraction.activePinManip.pointerId) {
      const m = pinInteraction.activePinManip;
      const dxPx = e.clientX - m.startClientX;
      const dyPx = e.clientY - m.startClientY;
      if (!m.moved && Math.hypot(dxPx, dyPx) < 5) return;
      if (!m.moved) {
        m.moved = true;
        try {
          overlay.setPointerCapture?.(e.pointerId);
        } catch {
          // ignore
        }
        overlay.querySelector(`.pin-badge[data-focus-comment="${CSS.escape(m.cid)}"]`)?.classList.add('is-dragging');
        overlay.querySelector(`.pin-region[data-focus-comment="${CSS.escape(m.cid)}"]`)?.classList.add('is-dragging');
      }
      e.preventDefault();
      const dxPct = (dxPx / m.rect.width) * 100;
      const dyPct = (dyPx / m.rect.height) * 100;
      if (m.mode === 'move') {
        const maxX = m.hasBox ? Math.max(0, 100 - m.initW) : 98;
        const maxY = m.hasBox ? Math.max(0, 100 - m.initH) : 98;
        const nextX = Math.round(Math.max(0, Math.min(maxX, m.initLeft + dxPct)) * 10) / 10;
        const nextY = Math.round(Math.max(0, Math.min(maxY, m.initTop + dyPct)) * 10) / 10;
        const nextTopPx = (nextY / 100) * m.rect.height;
        const nextNativeY = m.isDesktop1440 ? Math.max(0, Math.round(nextTopPx / m.scale + m.scrollY)) : null;
        const geo = {
          pinX: nextX,
          pinY: nextY,
          pinW: m.hasBox ? Math.round(m.initW * 10) / 10 : 0,
          pinH: m.hasBox ? Math.round(m.initH * 10) / 10 : 0,
          nativeY: nextNativeY,
          nativeH: m.hasBox ? m.initNativeH : 0,
          domAnchor: null,
        };
        m.lastGeo = geo;
        applyLiveCommentGeometry(m.cid, geo, m.isDesktop1440);
      } else if (m.mode === 'resize') {
        const curX = Math.max(0, Math.min(100, ((e.clientX - m.rect.left) / m.rect.width) * 100));
        const curY = Math.max(0, Math.min(100, ((e.clientY - m.rect.top) / m.rect.height) * 100));
        const minW = 2;
        const minH = 2;
        let left = m.initLeft;
        let right = m.initRight;
        let top = m.initTop;
        let bottom = m.initBottom;
        if (m.corner.includes('w')) left = Math.min(right - minW, curX);
        if (m.corner.includes('e')) right = Math.max(left + minW, curX);
        if (m.corner.includes('n')) top = Math.min(bottom - minH, curY);
        if (m.corner.includes('s')) bottom = Math.max(top + minH, curY);
        const nextX = Math.round(Math.max(0, left) * 10) / 10;
        const nextY = Math.round(Math.max(0, top) * 10) / 10;
        const nextW = Math.round(Math.max(minW, Math.min(100 - nextX, right - left)) * 10) / 10;
        const nextH = Math.round(Math.max(minH, Math.min(100 - nextY, bottom - top)) * 10) / 10;
        const nextTopPx = (nextY / 100) * m.rect.height;
        const nextHPx = (nextH / 100) * m.rect.height;
        const nextNativeY = m.isDesktop1440 ? Math.max(0, Math.round(nextTopPx / m.scale + m.scrollY)) : null;
        const nextNativeH = m.isDesktop1440 ? Math.max(20, Math.round(nextHPx / m.scale)) : 0;
        const geo = {
          pinX: nextX,
          pinY: nextY,
          pinW: nextW,
          pinH: nextH,
          nativeY: nextNativeY,
          nativeH: nextNativeH,
          domAnchor: null,
        };
        m.lastGeo = geo;
        applyLiveCommentGeometry(m.cid, geo, m.isDesktop1440);
      }
      return;
    }

    if (!drag.dragging || !dragRectEl || (drag.activePointerId !== null && e.pointerId !== drag.activePointerId)) return;
    const rect = box.getBoundingClientRect();
    const curX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const curY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    dragRectEl.style.insetInlineStart = `${Math.min(drag.downX, curX)}%`;
    dragRectEl.style.insetBlockStart = `${Math.min(drag.downY, curY)}%`;
    dragRectEl.style.inlineSize = `${Math.abs(curX - drag.downX)}%`;
    dragRectEl.style.blockSize = `${Math.abs(curY - drag.downY)}%`;
  };
}
