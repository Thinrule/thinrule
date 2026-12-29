import { playHardwareToggle } from '../../hardware-audio.js';
import { actions } from '../core/actions.js';
import { $ } from '../core/dom.js';
import { state } from '../core/store.js';
import { executeBoardHistoryNav, getBoardSwipeNavTarget } from '../navigation/history.js';

const swipeNavState = {
  accumX: 0,
  dir: null,
  resetTimer: null,
  cooldownUntil: 0,
  pillEl: null,
};

function ensureSwipeNavPill() {
  if (swipeNavState.pillEl && swipeNavState.pillEl.isConnected) return swipeNavState.pillEl;
  let el = document.getElementById('board-swipe-nav-pill');
  if (!el) {
    el = document.createElement('div');
    el.id = 'board-swipe-nav-pill';
    el.className = 'board-swipe-nav-pill';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  swipeNavState.pillEl = el;
  return el;
}

function hideSwipeNavPill() {
  const el = swipeNavState.pillEl || document.getElementById('board-swipe-nav-pill');
  if (!el) return;
  el.classList.remove('is-visible', 'is-ready', 'is-back', 'is-forward');
  el.style.removeProperty('--swipe-p');
}

function updateSwipeNavPill(dir, progress, label) {
  const el = ensureSwipeNavPill();
  const clamped = Math.max(0, Math.min(1, progress));
  el.style.setProperty('--swipe-p', clamped.toFixed(3));
  el.classList.toggle('is-back', dir === 'back');
  el.classList.toggle('is-forward', dir === 'forward');
  el.classList.toggle('is-ready', clamped >= 0.96);
  el.classList.add('is-visible');
  const arrow = dir === 'back' ? '←' : '→';
  const text = dir === 'back' ? `${arrow} ${label}` : `${label} ${arrow}`;
  if (el.textContent !== text) el.textContent = text;
}

function canChainScrollHorizontally(startEl, dir, hostIframeEl = null) {
  const checkNode = (node) => {
    let cur = node;
    while (cur && cur.nodeType === 1) {
      try {
        const win = cur.ownerDocument?.defaultView || window;
        const cs = win.getComputedStyle(cur);
        const ox = cs.overflowX;
        if ((ox === 'auto' || ox === 'scroll' || ox === 'overlay') && cur.scrollWidth > cur.clientWidth + 2) {
          if (dir === 'back' && cur.scrollLeft > 1) return true;
          if (dir === 'forward' && cur.scrollLeft < cur.scrollWidth - cur.clientWidth - 2) return true;
        }
      } catch {
        // ignore detached/cross-origin
      }
      cur = cur.parentElement;
    }
    return false;
  };
  if (checkNode(startEl)) return true;
  if (hostIframeEl) {
    if (checkNode(hostIframeEl.parentElement)) return true;
  }
  return false;
}

export function handleBoardHorizontalSwipeWheel(e, hostIframeEl = null) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (actions.isDraggingPanel() || actions.getInlineEdit()) return;
  if ($('workspace-shell')?.classList.contains('hidden')) return;
  if (state.openPopover || document.querySelector('.modal-backdrop:not(.hidden), .shot-lightbox:not(.hidden)')) return;
  const t = e.target;
  if (t && typeof t.closest === 'function' && t.closest('.compare-stage-overlay.is-dragging, #studio-wheel-outer, .hw-fader, #map-viewport')) return;

  const dx = Number(e.deltaX) || 0;
  const dy = Number(e.deltaY) || 0;
  if (Math.abs(dx) < 2) return;
  if (Math.abs(dy) * 1.35 > Math.abs(dx)) {
    swipeNavState.accumX = 0;
    swipeNavState.dir = null;
    hideSwipeNavPill();
    return;
  }

  const now = performance.now();
  if (now < swipeNavState.cooldownUntil) {
    swipeNavState.cooldownUntil = Math.max(swipeNavState.cooldownUntil, now + 140);
    return;
  }

  const dir = dx < 0 ? 'back' : 'forward';
  if (canChainScrollHorizontally(t, dir, hostIframeEl)) {
    swipeNavState.accumX = 0;
    swipeNavState.dir = null;
    hideSwipeNavPill();
    return;
  }

  const target = getBoardSwipeNavTarget(dir);
  if (!target) {
    swipeNavState.accumX = 0;
    swipeNavState.dir = null;
    hideSwipeNavPill();
    return;
  }

  if (swipeNavState.dir && swipeNavState.dir !== dir) {
    swipeNavState.accumX = 0;
  }
  swipeNavState.dir = dir;
  swipeNavState.accumX += dx;

  clearTimeout(swipeNavState.resetTimer);
  swipeNavState.resetTimer = setTimeout(() => {
    swipeNavState.accumX = 0;
    swipeNavState.dir = null;
    hideSwipeNavPill();
  }, 220);

  const THRESHOLD = 95;
  const travel = Math.abs(swipeNavState.accumX);
  if (travel >= 16) {
    updateSwipeNavPill(dir, travel / THRESHOLD, target.label);
  }
  if (travel >= THRESHOLD) {
    swipeNavState.accumX = 0;
    swipeNavState.dir = null;
    swipeNavState.cooldownUntil = performance.now() + 650;
    clearTimeout(swipeNavState.resetTimer);
    hideSwipeNavPill();
    playHardwareToggle(dir === 'back' ? 0.94 : 1.06, 0.14);
    executeBoardHistoryNav(dir);
  }
}
