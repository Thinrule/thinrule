import { state } from '../core/store.js';
import { getScrollBehavior } from '../utils/viewport.js';

export let allCommentsOrderRank = new Map();

export function refreshAllCommentsOrder(list = state.comments) {
  allCommentsOrderRank = new Map();
  const sorted = (list || [])
    .filter((c) => c && c.bucket !== 'claude-archive')
    .slice()
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  sorted.forEach((c, idx) => {
    allCommentsOrderRank.set(c.id, idx);
  });
}

let pendingScrollToComment = null;

export function requestScrollCommentToTop(commentId, opts = {}) {
  if (!commentId) return;
  pendingScrollToComment = {
    id: commentId,
    behavior: opts.behavior || 'smooth',
  };
}

export function scrollCommentCardToTop(commentId, opts = {}) {
  if (!commentId) return false;
  const scrollEl = document.querySelector('.inbox-drawer .drawer-scroll');
  if (!scrollEl) return false;
  const escId = CSS.escape(commentId);
  const card =
    scrollEl.querySelector(`[data-thread-card="${escId}"]`) ||
    scrollEl.querySelector(`[data-jump-comment-id="${escId}"]`);
  if (!card) return false;
  const topPad = 6;
  const scrollRect = scrollEl.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const targetTop = Math.max(0, Math.round(scrollEl.scrollTop + (cardRect.top - scrollRect.top) - topPad));
  if (Math.abs(scrollEl.scrollTop - targetTop) <= 2) return true;
  const behavior = opts.behavior || 'smooth';
  if (behavior === 'instant' || behavior === 'auto') {
    scrollEl.scrollTop = targetTop;
  } else {
    scrollEl.scrollTo({ top: targetTop, behavior: getScrollBehavior('smooth') });
  }
  return true;
}

export function flushPendingCommentScroll() {
  if (!pendingScrollToComment) return;
  const req = pendingScrollToComment;
  pendingScrollToComment = null;
  if (state.level !== 'inbox' || state.hideRightDrawer) return;
  const didScroll = scrollCommentCardToTop(req.id, { behavior: req.behavior });
  if (didScroll && req.behavior === 'instant') {
    requestAnimationFrame(() => {
      scrollCommentCardToTop(req.id, { behavior: 'instant' });
    });
  }
}
