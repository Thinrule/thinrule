import { $ } from '../core/dom.js';
import { state } from '../core/store.js';
import { executeBoardHistoryNav } from '../navigation/history.js';
import { applyDesktopScale, applySmoothScreenZoom, handleStageWheelZoom, showStageZoomHud, stepScreenZoom } from './scale.js';
import { handleBoardHorizontalSwipeWheel } from './swipe-nav.js';

const pinchBoundDocs = new WeakSet();
const pinchBoundStages = new WeakSet();

export function attachIframePinchZoom(iframe) {
  if (!iframe) return;
  try {
    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!doc || !win || pinchBoundDocs.has(doc)) return;
    pinchBoundDocs.add(doc);
    try {
      doc.documentElement.style.overscrollBehaviorX = 'none';
      if (doc.body) doc.body.style.overscrollBehaviorX = 'none';
    } catch {}

    const mapPoint = (cx, cy) => {
      const rect = iframe.getBoundingClientRect();
      const box = $('live-frame-box');
      const scale = Number(box?.dataset?.scale) || 1;
      return { x: rect.left + cx * scale, y: rect.top + cy * scale };
    };

    doc.addEventListener(
      'wheel',
      (e) => {
        if (!handleStageWheelZoom(e, mapPoint)) {
          handleBoardHorizontalSwipeWheel(e, iframe);
        }
      },
      { passive: false }
    );

    let lastGestureScale = 1;
    doc.addEventListener(
      'gesturestart',
      (e) => {
        e.preventDefault();
        lastGestureScale = Number(e.scale) || 1;
      },
      { passive: false }
    );
    doc.addEventListener(
      'gesturechange',
      (e) => {
        e.preventDefault();
        const cur = Number(e.scale) || 1;
        if (lastGestureScale > 0 && cur > 0) {
          const pt = mapPoint(e.clientX || 0, e.clientY || 0);
          applySmoothScreenZoom(cur / lastGestureScale, pt.x, pt.y);
          lastGestureScale = cur;
        }
      },
      { passive: false }
    );

    doc.addEventListener('keydown', (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      const inEditable = tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(e.target?.isContentEditable);
      if (!inEditable && ((e.metaKey && !e.ctrlKey && !e.altKey && (e.key === '[' || e.key === ']')) || (e.altKey && !e.metaKey && !e.ctrlKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')))) {
        const dir = e.key === '[' || e.key === 'ArrowLeft' ? 'back' : 'forward';
        if (executeBoardHistoryNav(dir)) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && !e.altKey) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          stepScreenZoom(1);
        } else if (e.key === '-') {
          e.preventDefault();
          stepScreenZoom(-1);
        } else if (e.key === '0') {
          e.preventDefault();
          state.screenZoom = 'fit';
          applyDesktopScale();
          showStageZoomHud('Fit');
        }
      }
    });
  } catch {
    // ignore cross-origin or detached iframe
  }
}

export function bindStagePinchZoom() {
  const stage = $('stage-scroll');
  if (!stage) return;
  attachIframePinchZoom($('live-iframe'));
  attachIframePinchZoom(stage.querySelector('.compare-before-iframe'));
  stage.querySelectorAll('.compare-twoup-iframe').forEach(attachIframePinchZoom);
  if (pinchBoundStages.has(stage)) return;
  pinchBoundStages.add(stage);

  stage.addEventListener(
    'wheel',
    (e) => {
      handleStageWheelZoom(e);
    },
    { passive: false }
  );

  let lastGestureScale = 1;
  stage.addEventListener(
    'gesturestart',
    (e) => {
      e.preventDefault();
      lastGestureScale = Number(e.scale) || 1;
    },
    { passive: false }
  );
  stage.addEventListener(
    'gesturechange',
    (e) => {
      e.preventDefault();
      const cur = Number(e.scale) || 1;
      if (lastGestureScale > 0 && cur > 0) {
        applySmoothScreenZoom(cur / lastGestureScale, e.clientX, e.clientY);
        lastGestureScale = cur;
      }
    },
    { passive: false }
  );

  // Middle-mouse drag to pan when zoomed in
  let midPanning = false;
  let midX = 0;
  let midY = 0;
  let midSL = 0;
  let midST = 0;
  stage.addEventListener('mousedown', (e) => {
    if (e.button !== 1) return;
    e.preventDefault();
    midPanning = true;
    midX = e.clientX;
    midY = e.clientY;
    midSL = stage.scrollLeft;
    midST = stage.scrollTop;
    stage.classList.add('is-panning');
  });
  window.addEventListener('mousemove', (e) => {
    if (!midPanning) return;
    stage.scrollLeft = midSL - (e.clientX - midX);
    stage.scrollTop = midST - (e.clientY - midY);
  });
  window.addEventListener('mouseup', () => {
    if (!midPanning) return;
    midPanning = false;
    stage.classList.remove('is-panning');
  });
}
