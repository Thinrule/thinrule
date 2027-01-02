import { actions } from '../core/actions.js';
import { $ } from '../core/dom.js';
import { state } from '../core/store.js';
import { getScreen } from '../navigation/screens.js';
import {
  detachSwipeScrollSync, getPrimaryScrollHost, mirrorSwipeScrollPositions,
  setSwipeScrollCleanup, stabilizeCompareSwipeIframe,
} from './swipe-frames.js';

export function bindCompareSlider() {
  const overlay = $('compare-stage-overlay');
  const liveIframeEl = $('live-iframe');
  if (!overlay) {
    detachSwipeScrollSync();
    if (liveIframeEl) stabilizeCompareSwipeIframe(liveIframeEl, false);
    return;
  }
  const compareIframeEl = overlay.querySelector('.compare-before-iframe');
  if (compareIframeEl) {
    actions.attachIframePinchZoom?.(compareIframeEl);
    if (!compareIframeEl._pinchLoadBound) {
      compareIframeEl._pinchLoadBound = true;
      compareIframeEl.addEventListener('load', () => actions.attachIframePinchZoom?.(compareIframeEl));
    }
    stabilizeCompareSwipeIframe(compareIframeEl, true);
    if (overlay.dataset.devCompare === '1' && !compareIframeEl._devParityLoadBound) {
      compareIframeEl._devParityLoadBound = true;
      compareIframeEl.addEventListener('load', () => {
        if (state.devCompareMode) {
          actions.scheduleLiveDevParityScan(getScreen(state.activeScreenId), 260, true);
        }
      });
    }
    if (liveIframeEl) stabilizeCompareSwipeIframe(liveIframeEl, true);
    if (liveIframeEl) {
      detachSwipeScrollSync();
      const boundRemovers = [];
      const attachScroll = () => {
        try {
          const lWin = liveIframeEl.contentWindow;
          const lDoc = liveIframeEl.contentDocument;
          const syncNow = () => {
            const curOv = $('compare-stage-overlay');
            const curDev = curOv?.querySelector('.compare-before-iframe');
            if (!curDev) return;
            mirrorSwipeScrollPositions(liveIframeEl, curDev);
          };
          if (lWin) {
            lWin.addEventListener('scroll', syncNow, { passive: true });
            boundRemovers.push(() => lWin.removeEventListener('scroll', syncNow));
          }
          const innerHost = getPrimaryScrollHost(lDoc);
          if (innerHost) {
            innerHost.addEventListener('scroll', syncNow, { passive: true });
            boundRemovers.push(() => innerHost.removeEventListener('scroll', syncNow));
          }
        } catch {
          // ignore
        }
      };
      attachScroll();
      liveIframeEl.addEventListener('load', attachScroll);
      setSwipeScrollCleanup(() => {
        liveIframeEl.removeEventListener('load', attachScroll);
        for (const fn of boundRemovers) {
          try { fn(); } catch { /* ignore */ }
        }
      });
    }
  }
  const applyComparePct = (pctX, pctY = null) => {
    const clampedX = Math.max(0, Math.min(100, Math.round(pctX * 10) / 10));
    state.comparePos = clampedX;
    overlay.style.setProperty('--compare-pos', `${clampedX}%`);
    overlay.style.setProperty('--compare-pos-num', String(clampedX));
    if (pctY !== null) {
      const clampedY = Math.max(6, Math.min(94, Math.round(pctY * 10) / 10));
      state.compareKnobY = clampedY;
      overlay.style.setProperty('--compare-knob-y', `${clampedY}%`);
    }
    const line = overlay.querySelector('.compare-slider-line');
    if (line) line.setAttribute('aria-valuenow', String(Math.round(clampedX)));
    const posEl = document.querySelector('[data-dev-swipe-pos]');
    if (posEl) posEl.textContent = `${Math.round(clampedX)}%`;
  };
  const setPosFromClient = (clientX, clientY = null) => {
    const rect = overlay.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pctX = ((clientX - rect.left) / rect.width) * 100;
    const pctY = clientY !== null && rect.height > 0 ? ((clientY - rect.top) / rect.height) * 100 : null;
    applyComparePct(pctX, pctY);
  };

  const sliderLine = overlay.querySelector('.compare-slider-line');
  if (sliderLine) {
    sliderLine.onkeydown = (ev) => {
      const step = ev.shiftKey ? 10 : 2;
      let nextPos = null;
      if (ev.key === 'ArrowLeft') nextPos = Math.max(0, (state.comparePos ?? 50) - step);
      else if (ev.key === 'ArrowRight') nextPos = Math.min(100, (state.comparePos ?? 50) + step);
      else if (ev.key === 'Home') nextPos = 0;
      else if (ev.key === 'End') nextPos = 100;
      if (nextPos === null) return;
      ev.preventDefault();
      ev.stopPropagation();
      applyComparePct(nextPos);
    };
  }

  overlay.onpointerdown = (e) => {
    if (
      e.button !== 0 ||
      e.target.closest('.compare-variant-center-bar, .compare-source-picker, [data-copy-pr-compare], [data-toggle-compare-picker], [data-toggle-compare-diff], [data-pick-compare-source], [data-open-compare-thread], [data-switch-compare-preset], [data-toggle-compare], [data-cycle-compare-source], [data-cycle-variant-side], [data-swap-variant-sides], [data-toggle-dev-compare]')
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const draggingKnob = Boolean(e.target.closest('[data-compare-knob]') || e.target.closest('.compare-slider-line'));
    setPosFromClient(e.clientX, draggingKnob ? e.clientY : null);
    const shield = document.createElement('div');
    shield.className = 'frame-resize-shield';
    shield.style.cursor = draggingKnob ? 'move' : 'ew-resize';
    document.body.appendChild(shield);
    overlay.classList.add('is-dragging');

    let dragRaf = 0;
    let pendingEv = null;
    const flushDrag = () => {
      dragRaf = 0;
      if (!pendingEv) return;
      const ev = pendingEv;
      pendingEv = null;
      setPosFromClient(ev.clientX, ev.clientY);
    };
    const onMove = (ev) => {
      ev.preventDefault();
      pendingEv = ev;
      if (!dragRaf) dragRaf = requestAnimationFrame(flushDrag);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      if (dragRaf) {
        cancelAnimationFrame(dragRaf);
        flushDrag();
      }
      shield.remove();
      overlay.classList.remove('is-dragging');
    };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
  };
}
