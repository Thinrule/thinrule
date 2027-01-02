import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { renderAttachButtonHtml, renderDraftAttachmentsHtml } from '../threads/attachments.js';
import { renderQuickDecisionBarHtml } from '../threads/decisions.js';
import { renderDuplicateBoxHtml, renderMergedIntoBannerHtml } from '../threads/duplicates.js';
import {
  renderDeleteCommentBtnHtml, renderReplyAuthorAvatarHtml, renderShotGalleryHtml,
  renderTextEditCardHtml,
} from '../threads/gallery.js';
import { buildThreadMessagesClient, renderMessageWithShimmerHtml, renderTeamMessageContentHtml } from '../threads/messages.js';
import { renderRecurrenceBoxHtml } from '../threads/related.js';
import { renderParentBreadcrumbHtml, renderSubissuesBoxHtml } from '../threads/subissues.js';
import { renderMiddleRepliesToggleHtml, renderThreadSummarySectionHtml } from '../threads/summary.js';
import { renderVoiceButtonHtml } from '../threads/voice.js';
import { getCommentDisplayTitle } from '../utils/comments.js';
import { formatTime } from '../utils/format.js';
import { icon } from '../utils/icons.js';
import { formatReplyHtml } from '../utils/markdown.js';
import { getCommentShotUrls, getReplyShotUrls } from '../utils/shots.js';
import { COMMENT_STATUSES, formatComponentTargetLabel, getCommentStatus, getCommentUid } from '../utils/status.js';
import { isTitleDuplicateOfFirstMessage, THREAD_SUMMARY_MIN_MESSAGES } from '../utils/thread-summary.js';
import { isMobileViewport } from '../utils/viewport.js';
import { renderPinDiagnosticsHtml } from './diagnostics.js';
import { renderPanelDragGripSvg } from './floating.js';

export function renderPinPopover({ showPins, visibleStageComments, stageComments }) {
  let inlinePopoverHtml = '';
  if (state.hideRightDrawer && state.inlinePopoverCommentId && !state.pendingPin && showPins && !isMobileViewport()) {
    const popC = visibleStageComments.find((item) => item.id === state.inlinePopoverCommentId)
      || stageComments.find((item) => item.id === state.inlinePopoverCommentId);
    if (popC) {
      const isOwner = popC.role === 'owner';
      const st = getCommentStatus(popC);
      const isRes = st === 'resolved';
      const draftQuote = state.replyQuotes[popC.id] || null;
      const savedPopPos = state.inlinePopoverDragPos?.[popC.id] || null;
      const posStyle = savedPopPos
        ? `left:${Math.round(savedPopPos.left)}px;top:${Math.round(savedPopPos.top)}px;`
        : 'left:0px;top:0px;visibility:hidden;';
      const popTitleInfo = getCommentDisplayTitle(popC);
      const allMessages = buildThreadMessagesClient(popC);
      const popMessages = popC.textEdit ? allMessages.filter((m) => Boolean(m.id)) : allMessages;
      const popIsLong = popMessages.length >= THREAD_SUMMARY_MIN_MESSAGES;
      const popHistoryExpanded = !popIsLong || state.expandedHistoryIds.has(popC.id);
      const popHiddenMiddleCount = popIsLong ? Math.max(0, popMessages.length - 2) : 0;
      const popIsDup = isTitleDuplicateOfFirstMessage(
        popTitleInfo.text,
        allMessages[0]?.cleanText || allMessages[0]?.text || ''
      );
      const popTargetLabel = formatComponentTargetLabel(popC.componentKey);
      const renderPopMsg = (m) => `
        <div class="reply-item" data-reply-author="${esc(m.author)}">
          <div class="reply-head">
            <span class="reply-author-wrap">
              ${renderReplyAuthorAvatarHtml(m.author, m.role === 'team')}
              <span class="reply-author ${m.role === 'owner' ? 'owner' : 'team'}">${esc(m.author)}</span>
              ${m.source === 'claude-design' ? '<span class="source-tag">Claude Design</span>' : ''}
            </span>
            <span class="mono">${esc(formatTime(m.createdAt))}</span>
          </div>
          ${
            m.role === 'team'
              ? renderTeamMessageContentHtml(`${popC.id}:${m.id || 'root'}`, m)
              : renderMessageWithShimmerHtml(`${popC.id}:${m.id || 'root'}`, formatReplyHtml(m.cleanText || m.text))
          }
          ${!m.id && popC.pinDiagnostics ? renderPinDiagnosticsHtml(popC.pinDiagnostics) : ''}
          ${m.id ? renderShotGalleryHtml(getReplyShotUrls(popC.id, m), `Reply · ${m.author} (#${popC.number})`, true) : ''}
        </div>
      `;
      inlinePopoverHtml = `
        <article class="pin-thread-popover cmt-card-${esc(st)} ${isRes ? 'resolved' : ''} ${savedPopPos ? 'is-user-dragged' : ''}" data-pin-popover="${esc(popC.id)}" data-thread-card="${esc(popC.id)}" data-status="${esc(st)}" style="${posStyle}" role="dialog" aria-label="Thread ${esc(getCommentUid(popC))}">
          <div class="pin-popover-sticky">
            <div class="pin-popover-head" data-drag-panel="pin-popover" title="Drag to move">
              <div class="pin-popover-head-left">
                <span class="panel-drag-grip" aria-hidden="true">${renderPanelDragGripSvg()}</span>
                <div class="thread-head-meta">
                  <button type="button" class="thread-uid-pill cmt-st-${esc(st)}" data-copy-comment-link="${esc(popC.id)}" data-status="${esc(st)}" data-tip="${esc(getCommentUid(popC))}||Click to copy direct thread link.">${esc(getCommentUid(popC))}</button>
                  <span class="thread-target-label" title="${esc(popTargetLabel)}">${esc(popTargetLabel)}</span>
                </div>
              </div>
              <div class="pin-popover-actions">
                <select class="cmt-status-select cmt-st-${esc(st)}" data-comment-status="${esc(popC.id)}" aria-label="Status for ${esc(getCommentUid(popC))}">
                  ${COMMENT_STATUSES.map((opt) => `<option value="${esc(opt.id)}" ${st === opt.id ? 'selected' : ''}>${esc(opt.label)}</option>`).join('')}
                </select>
                <button type="button" class="btn btn-ghost thread-resolve-btn" data-toggle-resolve="${esc(popC.id)}" data-next-status="${isRes ? 'in_progress' : 'resolved'}" title="${isRes ? 'Reopen thread' : 'Resolve thread'}">
                  ${isRes ? '\u21BA' : '\u2713'}
                </button>
                ${renderDeleteCommentBtnHtml(popC)}
                <button type="button" class="btn btn-ghost thread-resolve-btn" data-open-pin-in-drawer="${esc(popC.id)}" title="Open in right drawer">
                  ${icon('panelRight', 'ic-sm')}
                </button>
                <button type="button" class="btn btn-ghost thread-resolve-btn" data-close-pin-popover="1" aria-label="Close thread">&times;</button>
              </div>
            </div>
            ${popTitleInfo.isExplicit && !popIsDup && !popC.textEdit ? `<div class="pin-popover-title explicit" title="${esc(popTitleInfo.text)}">${esc(popTitleInfo.text)}</div>` : ''}
            ${renderParentBreadcrumbHtml(popC)}
          </div>
          ${renderTextEditCardHtml(popC)}
          ${renderShotGalleryHtml(getCommentShotUrls(popC), `Comment #${popC.number} · ${popTitleInfo.text}`, false)}
          ${renderMergedIntoBannerHtml(popC)}
          ${renderDuplicateBoxHtml(popC, isRes)}
          ${renderRecurrenceBoxHtml(popC)}
          ${popIsLong ? renderThreadSummarySectionHtml(popC, allMessages) : ''}
          <div class="pin-popover-replies">
            ${
              popIsLong && !popHistoryExpanded && popMessages.length >= 2
                ? `${renderPopMsg(popMessages[0])}${renderMiddleRepliesToggleHtml(popC, popHiddenMiddleCount, { isExpanded: false })}${renderPopMsg(popMessages[popMessages.length - 1])}`
                : popIsLong && popHistoryExpanded && popHiddenMiddleCount > 0 && popMessages.length >= 2
                  ? `${renderPopMsg(popMessages[0])}${renderMiddleRepliesToggleHtml(popC, popHiddenMiddleCount, { isExpanded: true })}${popMessages.slice(1).map(renderPopMsg).join('')}`
                  : popMessages.map(renderPopMsg).join('')
            }
          </div>
          ${renderSubissuesBoxHtml(popC)}
          ${renderQuickDecisionBarHtml(popC, allMessages, isRes)}
          ${
            draftQuote
              ? `<div class="reply-quote-draft">
                  <span class="reply-quote-draft-text"><strong>${esc(draftQuote.author)}:</strong> ${esc(draftQuote.text)}</span>
                  <button type="button" class="btn btn-ghost" data-clear-quote="${esc(popC.id)}" title="Remove quote">&times;</button>
                </div>`
              : ''
          }
          ${renderDraftAttachmentsHtml(state.replyAttachments[popC.id], 'data-remove-reply-shot', popC.id)}
          <form class="thread-reply-box" data-reply-form="${esc(popC.id)}">
            <textarea rows="1" class="reply-textarea" placeholder="${draftQuote ? 'Reply to quote...' : 'Leave a reply...'}" aria-label="Reply to ${esc(getCommentUid(popC))}"></textarea>
            <div class="thread-reply-toolbar">
              <span class="composer-keys"><kbd class="hk">Enter</kbd> send${state.boardEdition === 'free' ? '' : '<span class="composer-keys-extra"> <span class="composer-dot">·</span> <kbd class="hk">\u2318V</kbd> screenshot</span>'}</span>
              <div class="thread-reply-actions">
                ${renderAttachButtonHtml(`reply:${popC.id}`)}
                ${renderVoiceButtonHtml(`reply:${popC.id}`)}
                <button type="submit" class="btn thread-reply-send" aria-label="Send reply">&rarr;</button>
              </div>
            </div>
          </form>
        </article>
      `;
    }
  }
  return inlinePopoverHtml;
}
