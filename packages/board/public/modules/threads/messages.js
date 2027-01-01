import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { getEffectiveCommentAudience, resolveTeamMessageLayers } from '../utils/comments.js';
import { icon } from '../utils/icons.js';
import { formatReplyHtml } from '../utils/markdown.js';

const distillTimeouts = new Map();
const shimmerRevealTimers = new Map();

export function markMessageDistilling(msgKey) {
  if (!msgKey) return;
  state.distillingMsgKeys.add(msgKey);
  if (distillTimeouts.has(msgKey)) clearTimeout(distillTimeouts.get(msgKey));
  distillTimeouts.set(
    msgKey,
    setTimeout(() => {
      distillTimeouts.delete(msgKey);
      if (state.distillingMsgKeys.delete(msgKey)) {
        document.querySelectorAll(`[data-shimmer-key="${CSS.escape(msgKey)}"]`).forEach((el) => {
          el.classList.remove('is-distilling');
          el.querySelector('.distill-inline-status')?.remove();
        });
      }
    }, 6000)
  );
}

export function clearMessageDistilling(msgKey) {
  if (!msgKey) return;
  if (distillTimeouts.has(msgKey)) {
    clearTimeout(distillTimeouts.get(msgKey));
    distillTimeouts.delete(msgKey);
  }
  state.distillingMsgKeys.delete(msgKey);
  document.querySelectorAll(`[data-shimmer-key="${CSS.escape(msgKey)}"]`).forEach((el) => {
    el.classList.remove('is-distilling');
    el.querySelector('.distill-inline-status')?.remove();
  });
}

export function markMessageShimmerReveal(msgKey) {
  if (!msgKey) return;
  clearMessageDistilling(msgKey);
  state.shimmerRevealKeys.add(msgKey);
  if (shimmerRevealTimers.has(msgKey)) clearTimeout(shimmerRevealTimers.get(msgKey));
  shimmerRevealTimers.set(
    msgKey,
    setTimeout(() => {
      shimmerRevealTimers.delete(msgKey);
      state.shimmerRevealKeys.delete(msgKey);
      document.querySelectorAll(`[data-shimmer-key="${CSS.escape(msgKey)}"]`).forEach((el) => {
        el.classList.remove('is-revealing');
      });
    }, 860)
  );
}

export function renderTeamMessageContentHtml(msgKey, m) {
  const aud = getEffectiveCommentAudience();
  const { productLayer, engineeringLayer, engineeringLabel } = resolveTeamMessageLayers(m);
  if (aud === 'engineering') {
    if (engineeringLayer) {
      return `<div class="eng-notes-box is-primary">
        <div class="eng-notes-head">${icon('code', 'ic-xs')}<span>${esc(engineeringLabel)}</span></div>
        ${formatReplyHtml(engineeringLayer)}
      </div>`;
    }
    return renderMessageWithShimmerHtml(msgKey, formatReplyHtml(productLayer || String(m?.text || '')));
  }
  const prodHtml = renderMessageWithShimmerHtml(msgKey, formatReplyHtml(productLayer || String(m?.text || '')));
  if (aud === 'both' && engineeringLayer && engineeringLayer !== productLayer) {
    return `${prodHtml}<div class="eng-notes-box">
      <div class="eng-notes-head">${icon('code', 'ic-xs')}<span>${esc(engineeringLabel)}</span></div>
      ${formatReplyHtml(engineeringLayer)}
    </div>`;
  }
  return prodHtml;
}

export function renderMessageWithShimmerHtml(msgKey, htmlBody) {
  const isDistilling = state.distillingMsgKeys.has(msgKey);
  const isRevealing = !isDistilling && state.shimmerRevealKeys.has(msgKey);
  const cls = isDistilling ? ' is-distilling' : isRevealing ? ' is-revealing' : '';
  return `<div class="spoiler-shimmer-wrap${cls}" data-shimmer-key="${esc(msgKey)}">
    <div class="spoiler-shimmer-body">${htmlBody}</div>
    ${isDistilling ? '<div class="distill-inline-status" role="status"><span class="distill-inline-dot" aria-hidden="true"></span><span>Polishing wording...</span></div>' : ''}
  </div>`;
}

export function buildThreadMessagesClient(c) {
  const { id, replies, ...root } = c;
  return [{ ...root, replyId: null }, ...(Array.isArray(replies) ? replies.map(r => ({ ...r, replyId: r.id })) : [])];
}
