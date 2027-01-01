import { state } from '../core/store.js';
import { render } from '../stage/render.js';
import { applyDesktopScale } from '../stage/scale.js';

let quoteFloatBtn = null;
let pendingQuoteSelection = null;

function hideQuoteFloat() {
  if (quoteFloatBtn) {
    quoteFloatBtn.remove();
    quoteFloatBtn = null;
  }
  pendingQuoteSelection = null;
}

function showQuoteFloatIfSelected() {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) {
    hideQuoteFloat();
    return;
  }
  const text = sel.toString().replace(/\s+/g, ' ').trim();
  if (text.length < 2) {
    hideQuoteFloat();
    return;
  }
  const anchorEl = sel.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
  const focusEl = sel.focusNode?.nodeType === 3 ? sel.focusNode.parentElement : sel.focusNode;
  const replyEl =
    anchorEl?.closest?.('.md-body, .reply-text, .reply-quote, .orig-inline-box') ||
    focusEl?.closest?.('.md-body, .reply-text, .reply-quote, .orig-inline-box');
  const cardEl = replyEl?.closest?.('[data-thread-card]');
  if (!replyEl || !cardEl) {
    hideQuoteFloat();
    return;
  }
  const itemEl = replyEl.closest('[data-reply-author]');
  const commentId = cardEl.dataset.threadCard;
  const author = itemEl?.dataset.replyAuthor || '';
  const range = sel.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) {
    hideQuoteFloat();
    return;
  }
  pendingQuoteSelection = { commentId, author, text: text.slice(0, 320) };
  if (!quoteFloatBtn) {
    quoteFloatBtn = document.createElement('button');
    quoteFloatBtn.type = 'button';
    quoteFloatBtn.className = 'quote-float-btn';
    quoteFloatBtn.textContent = '\u275D Quote';
    quoteFloatBtn.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      if (!pendingQuoteSelection) return;
      const picked = pendingQuoteSelection;
      state.replyQuotes[picked.commentId] = { author: picked.author, text: picked.text };
      window.getSelection()?.removeAllRanges();
      hideQuoteFloat();
      render(true);
      setTimeout(() => {
        const inp = document.querySelector(`[data-reply-form="${CSS.escape(picked.commentId)}"] textarea, [data-reply-form="${CSS.escape(picked.commentId)}"] input`);
        inp?.focus({ preventScroll: true });
      }, 20);
    });
    document.body.appendChild(quoteFloatBtn);
  }
  quoteFloatBtn.style.left = `${Math.max(80, Math.min(window.innerWidth - 80, rect.left + rect.width / 2))}px`;
  quoteFloatBtn.style.top = `${Math.max(44, rect.top - 8)}px`;
}

export function bindQuoteFloat() {
  document.addEventListener('mouseup', () => setTimeout(showQuoteFloatIfSelected, 10));
  document.addEventListener('scroll', hideQuoteFloat, true);

  window.addEventListener('resize', () => {
    if (state.level === 'inbox') {
      applyDesktopScale();
    }
  });
}
