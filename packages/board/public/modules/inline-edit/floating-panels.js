import { $ } from '../core/dom.js';
import { state } from '../core/store.js';
import { clampDraggedPos, positionFloatingPinPanels } from '../pins/floating.js';
import { renderTopbar } from '../stage/topbar.js';
import { isMobileViewport } from '../utils/viewport.js';
import { activeInlineTextEdit } from './active.js';
import { positionInlineTextBar } from './bar.js';

let floatingPanelDrag = null;

export function isDraggingPanel() { return Boolean(floatingPanelDrag); }
export let lastFloatingPanelDragEndAt = 0;

export function bindFloatingPanels() {
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', (e) => {
      if (e.button === undefined || e.button === 0 || e.pointerType !== 'mouse') {
        const dragHandle = e.target?.closest?.('[data-drag-panel]');
        if (dragHandle && !e.target.closest('button, select, input, textarea, a, [data-copy-comment-link]')) {
          const panel = dragHandle.closest('#tr-inline-text-bar, .pin-composer, .pin-thread-popover');
          if (panel) {
            e.preventDefault();
            e.stopPropagation();
            const rect = panel.getBoundingClientRect();
            floatingPanelDrag = {
              panel,
              handle: dragHandle,
              kind: dragHandle.dataset.dragPanel || '',
              commentId: panel.dataset.pinPopover || '',
              pointerId: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
              origLeft: rect.left,
              origTop: rect.top,
              width: rect.width,
              height: rect.height,
              moved: false,
            };
            panel.classList.add('is-dragging');
            document.body.classList.add('is-dragging-floating-panel');
            try {
              dragHandle.setPointerCapture?.(e.pointerId);
            } catch {
              // ignore
            }
          }
        }
      }
    });

    document.addEventListener('pointermove', (e) => {
      if (!floatingPanelDrag || e.pointerId !== floatingPanelDrag.pointerId) return;
      const d = floatingPanelDrag;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (!d.moved && Math.hypot(dx, dy) < 2) return;
      d.moved = true;
      const pad = 10;
      const liveRect = d.panel.getBoundingClientRect();
      const curW = Math.max(liveRect.width || 0, d.panel.offsetWidth || 0, d.width || 320);
      const curH = Math.max(liveRect.height || 0, d.panel.offsetHeight || 0, d.height || 180);
      const maxLeft = Math.max(pad, (window.innerWidth || 1280) - curW - pad);
      const maxTop = Math.max(pad, (window.innerHeight || 800) - curH - pad);
      const nextLeft = Math.round(Math.max(pad, Math.min(maxLeft, d.origLeft + dx)));
      const nextTop = Math.round(Math.max(pad, Math.min(maxTop, d.origTop + dy)));
      d.panel.style.left = `${nextLeft}px`;
      d.panel.style.top = `${nextTop}px`;
      d.panel.style.right = 'auto';
      d.panel.style.bottom = 'auto';
      d.panel.style.insetInlineStart = '';
      d.panel.style.insetBlockStart = '';
      d.panel.style.insetBlockEnd = '';
      d.panel.classList.add('is-user-dragged');
      if (d.kind === 'text-edit' && activeInlineTextEdit) {
        activeInlineTextEdit.userDragged = true;
      } else if (d.kind === 'pin-composer' && state.pendingPin) {
        state.pendingPin.dragPos = { left: nextLeft, top: nextTop };
      } else if (d.kind === 'pin-popover' && d.commentId) {
        state.inlinePopoverDragPos[d.commentId] = { left: nextLeft, top: nextTop };
      }
    });

    const releaseFloatingPanelDrag = () => {
      if (!floatingPanelDrag) return;
      const d = floatingPanelDrag;
      d.panel?.classList.remove('is-dragging');
      document.body.classList.remove('is-dragging-floating-panel');
      try {
        d.handle?.releasePointerCapture?.(d.pointerId);
      } catch {
        // ignore
      }
      if (d.moved && typeof performance !== 'undefined') lastFloatingPanelDragEndAt = performance.now();
      floatingPanelDrag = null;
    };
    document.addEventListener('pointerup', releaseFloatingPanelDrag);
    document.addEventListener('pointercancel', releaseFloatingPanelDrag);

    document.addEventListener(
      'scroll',
      (e) => {
        if (e.target && e.target.id === 'stage-scroll') {
          positionFloatingPinPanels();
        }
      },
      true
    );
  }

  if (typeof window !== 'undefined') {
    let lastViewportWasMobile = isMobileViewport();
    window.addEventListener(
      'resize',
      () => {
        const nowMobile = isMobileViewport();
        if (nowMobile !== lastViewportWasMobile) {
          lastViewportWasMobile = nowMobile;
          if ($('topbar')) renderTopbar();
        }
        positionFloatingPinPanels();
        const teBar = typeof document !== 'undefined' ? document.getElementById('tr-inline-text-bar') : null;
        if (teBar && activeInlineTextEdit) {
          if (activeInlineTextEdit.userDragged) {
            const rect = teBar.getBoundingClientRect();
            const clamped = clampDraggedPos({ left: rect.left, top: rect.top }, rect.width || 360, rect.height || 200);
            teBar.style.left = `${clamped.left}px`;
            teBar.style.top = `${clamped.top}px`;
          } else {
            positionInlineTextBar(teBar, activeInlineTextEdit.iframe, activeInlineTextEdit.bridgeMode ? activeInlineTextEdit.rect : activeInlineTextEdit.el);
          }
        }
      },
      { passive: true }
    );
  }
}
