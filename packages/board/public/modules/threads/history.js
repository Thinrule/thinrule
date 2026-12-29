import { renderThreadReplies } from './cards.js';
import { applyBoardI18n } from '../../i18n.js';
import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { getCommentDisplayTitle } from '../utils/comments.js';
import { commentStatusLabel, getCommentStatus, getCommentUid } from '../utils/status.js';
import { getThreadShotStats } from '../utils/thread-summary.js';
import { renderShotGalleryHtml } from './gallery.js';
import { buildThreadMessagesClient } from './messages.js';

export function closeThreadHistoryModal() {
  const existing = document.getElementById('thread-history-modal');
  if (existing) {
    existing.close();
    existing.remove();
  }
}

export function renderThreadHistoryModalHtml(c) {
  if (!c) return '';
  const st = getCommentStatus(c);

  const titleInfo = getCommentDisplayTitle(c);
  const allMessages = buildThreadMessagesClient(c);
  const shotStats = getThreadShotStats(c, allMessages);
  return `
    <div class="thread-history-dialog">
      <div class="thread-history-dialog-head vp-dialog-head">
        <div class="thread-history-dialog-meta">
          <span class="thread-uid-pill is-static cmt-st-${esc(st)}">${esc(getCommentUid(c))}</span>
          <span class="cmt-status-pill cmt-st-${esc(st)}">${esc(commentStatusLabel(st))}</span>
          <span class="mono thread-history-dialog-count">${allMessages.length} msgs</span>
        </div>
        <button type="button" class="vp-dialog-close" data-close-thread-history-modal="1" aria-label="Close">&times;</button>
      </div>
      <div class="thread-history-dialog-title vp-dialog-title">${esc(titleInfo.text)}</div>
      <div class="thread-history-dialog-body vp-dialog-body">
        ${renderShotGalleryHtml(shotStats.rootShots, `Comment #${c.number} · ${titleInfo.text}`, false)}
        <div class="thread-replies is-in-modal">
          ${renderThreadReplies(c, allMessages, null, true)}
        </div>
      </div>
    </div>
  `;
}

export function openThreadHistoryModal(commentId) {
  const c = (state.comments || []).find((item) => item && item.id === commentId);
  if (!c) return;
  closeThreadHistoryModal();
  const overlay = document.createElement('dialog');
  overlay.id = 'thread-history-modal';
  overlay.className = 'vp-dialog thread-history-modal';
  overlay.setAttribute('aria-label', 'Original conversation ' + getCommentUid(c));
  overlay.setAttribute('closedby', 'any');
  overlay.addEventListener('close', () => overlay.remove(), { once: true });
  overlay.dataset.commentId = c.id;
  overlay.innerHTML = renderThreadHistoryModalHtml(c);
  document.body.appendChild(overlay);
  overlay.showModal();
  if (state.locale && state.locale !== 'en') applyBoardI18n(overlay, state.locale);
}

export function refreshThreadHistoryModalIfOpen() {
  const overlay = document.getElementById('thread-history-modal');
  if (!overlay) return;
  const cid = overlay.dataset.commentId;
  const c = (state.comments || []).find((item) => item && item.id === cid);
  if (!c) {
    closeThreadHistoryModal();
    return;
  }
  const offset = overlay.scrollTop;
  overlay.innerHTML = renderThreadHistoryModalHtml(c);
  if (state.locale && state.locale !== 'en') applyBoardI18n(overlay, state.locale);
  overlay.scrollTop = offset;
}
