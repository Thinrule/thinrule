import { $ } from '../core/dom.js';
import { state } from '../core/store.js';
import { resolveScreenId } from '../navigation/screens.js';
import { isMobileViewport } from '../utils/viewport.js';

let hoveredCommentId = null;
export function resetHoveredComment() { hoveredCommentId = null; }

function getHoverLinkedCommentId(el) {
  if (!el || typeof el.closest !== 'function') return null;
  const pin = el.closest('#live-overlay .pin-badge[data-focus-comment], #live-overlay .pin-region[data-focus-comment]');
  if (pin) return pin.dataset.focusComment || null;
  const card = el.closest('.inbox-drawer .thread-card[data-thread-card], .inbox-drawer .all-comment-card[data-jump-comment-id]');
  if (card) {
    if (card.dataset.jumpCommentScreen && resolveScreenId(card.dataset.jumpCommentScreen) !== state.activeScreenId) {
      return null;
    }
    return card.dataset.threadCard || card.dataset.jumpCommentId || null;
  }
  return null;
}

function setHoveredComment(commentId) {
  const nextId = commentId || null;
  if (nextId === hoveredCommentId) return;
  if (hoveredCommentId) {
    document.querySelectorAll('.is-hovered').forEach((el) => el.classList.remove('is-hovered'));
  }
  hoveredCommentId = nextId;
  if (!nextId) return;
  const escId = CSS.escape(nextId);
  const overlay = $('live-overlay');
  if (overlay) {
    overlay
      .querySelectorAll(`.pin-badge[data-focus-comment="${escId}"], .pin-region[data-focus-comment="${escId}"]`)
      .forEach((el) => el.classList.add('is-hovered'));
  }
  const drawerScroll = document.querySelector('.inbox-drawer .drawer-scroll');
  if (drawerScroll) {
    drawerScroll
      .querySelectorAll(`.thread-card[data-thread-card="${escId}"], .all-comment-card[data-jump-comment-id="${escId}"]`)
      .forEach((el) => el.classList.add('is-hovered'));
  }
}

// Desktop hover-peek for collapsed left & right panels
function bindPanelPeek() {
  let leftCloseTimer = null;
  let rightCloseTimer = null;

  function isTypingInside(selector) {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !el.isContentEditable) return false;
    return Boolean(el.closest(selector));
  }

  function openPeek(side) {
    if (isMobileViewport()) return;
    const layout = document.querySelector('.inbox-layout');
    if (!layout) return;
    if (side === 'left' && layout.classList.contains('hide-left')) {
      clearTimeout(leftCloseTimer);
      layout.classList.add('peek-left');
    } else if (side === 'right' && layout.classList.contains('hide-right')) {
      clearTimeout(rightCloseTimer);
      layout.classList.add('peek-right');
    }
  }

  function scheduleClosePeek(side) {
    if (side === 'left') {
      clearTimeout(leftCloseTimer);
      leftCloseTimer = setTimeout(() => {
        if (isTypingInside('.inbox-filmstrip')) return;
        document.querySelector('.inbox-layout')?.classList.remove('peek-left');
      }, 280);
    } else if (side === 'right') {
      clearTimeout(rightCloseTimer);
      rightCloseTimer = setTimeout(() => {
        if (isTypingInside('.inbox-drawer')) return;
        document.querySelector('.inbox-layout')?.classList.remove('peek-right');
      }, 280);
    }
  }

  document.addEventListener('pointerover', (e) => {
    const t = e.target;
    if (!t || typeof t.closest !== 'function') return;
    if (t.closest('[data-peek-zone="left"], .inbox-layout.hide-left .inbox-filmstrip')) {
      openPeek('left');
    }
    if (t.closest('[data-peek-zone="right"], .inbox-layout.hide-right .inbox-drawer')) {
      openPeek('right');
    }
  });

  document.addEventListener('pointerout', (e) => {
    const t = e.target;
    const rel = e.relatedTarget;
    if (!t || typeof t.closest !== 'function') return;
    const inLeft = (el) => Boolean(el && typeof el.closest === 'function' && el.closest('[data-peek-zone="left"], .inbox-layout.hide-left .inbox-filmstrip'));
    const inRight = (el) => Boolean(el && typeof el.closest === 'function' && el.closest('[data-peek-zone="right"], .inbox-layout.hide-right .inbox-drawer'));
    if (inLeft(t) && !inLeft(rel)) {
      scheduleClosePeek('left');
    }
    if (inRight(t) && !inRight(rel)) {
      scheduleClosePeek('right');
    }
  });
}

export function bindHoverSync() {
  bindPanelPeek();

  document.addEventListener('pointerover', (e) => {
    if (state.level !== 'inbox') return;
    setHoveredComment(getHoverLinkedCommentId(e.target));
  });
  document.addEventListener('pointerout', (e) => {
    if (!hoveredCommentId) return;
    const nextId = getHoverLinkedCommentId(e.relatedTarget);
    if (nextId !== hoveredCommentId) {
      setHoveredComment(nextId);
    }
  });
  window.addEventListener('blur', () => setHoveredComment(null));
}
