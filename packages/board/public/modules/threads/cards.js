import { canEditMessage } from '../api/session.js';
import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { describeCommentViewMismatch } from '../navigation/activate-view.js';
import { getCurrentLiveAppRoute } from '../navigation/live-route.js';
import { getExpectedAppRoute } from '../navigation/preview.js';
import { normalizeAppRoute } from '../navigation/routes.js';
import { formatViewStateLabel } from '../navigation/view-state.js';
import { renderPinDiagnosticsHtml } from '../pins/diagnostics.js';
import { getCommentDisplayTitle } from '../utils/comments.js';
import { formatTime } from '../utils/format.js';
import { formatReplyHtml } from '../utils/markdown.js';
import { getCommentShotUrls, getReplyShotUrls } from '../utils/shots.js';
import { COMMENT_STATUSES, getCommentStatus, getCommentUid } from '../utils/status.js';
import { THREAD_SUMMARY_MIN_MESSAGES, getThreadShotStats } from '../utils/thread-summary.js';
import { renderAttachButtonHtml, renderDraftAttachmentsHtml } from './attachments.js';
import { activeDecisionMessage, renderArchivedOptionsHtml, renderQuickDecisionBarHtml } from './decisions.js';
import { renderDuplicateBoxHtml, renderMergedIntoBannerHtml } from './duplicates.js';
import { renderDeleteCommentBtnHtml, renderReplyAuthorAvatarHtml, renderShotGalleryHtml, renderTextEditCardHtml } from './gallery.js';
import { renderThreadLinkedChangesHtml } from './linked-changes.js';
import { buildThreadMessagesClient, renderMessageWithShimmerHtml, renderTeamMessageContentHtml } from './messages.js';
import { renderRecurrenceBoxHtml } from './related.js';
import { renderParentBreadcrumbHtml, renderSubissuesBoxHtml } from './subissues.js';
import { renderThreadSummarySectionHtml } from './summary.js';
import { renderThreadTokenDiffCardHtml } from './token-diff.js';
import { renderVoiceButtonHtml } from './voice.js';

export function renderThreadCards(list, emptyHtml, stageCtx = null) {
  if (list.length === 0) return emptyHtml;
  return list
    .map((c) => {
      const isOwner = c.role === 'owner';
      const isActive = state.activeCommentId === c.id;
      const isHighlighted = state.highlightedCommentId === c.id;
      const st = getCommentStatus(c);
      const isRes = st === 'resolved';
      const draftQuote = state.replyQuotes[c.id] || null;
      const titleInfo = getCommentDisplayTitle(c);
      const mismatchLabel = stageCtx
        ? describeCommentViewMismatch(c, stageCtx.sc, stageCtx.effectiveStage, stageCtx.activeLiveSource)
        : '';
      const explicitDiffRoute = (() => {
        if (!stageCtx || mismatchLabel) return '';
        if (c.appViewState) return formatViewStateLabel(c.appViewState);
        const expDefault = getExpectedAppRoute(stageCtx.sc);
        const cRoute = c.appRoute ? normalizeAppRoute(c.appRoute) : '';
        const curRoute = getCurrentLiveAppRoute(stageCtx.sc);
        if (cRoute && expDefault && cRoute !== expDefault && (!curRoute || curRoute !== cRoute)) {
          return 'Saved view';
        }
        return '';
      })();
      const allMessages = buildThreadMessagesClient(c);
      const activeChoice = activeDecisionMessage(c, allMessages);
      const isLongThread = allMessages.length >= THREAD_SUMMARY_MIN_MESSAGES;
      const isEditingInThread = Boolean(state.editingMessage && state.editingMessage.commentId === c.id);
      const isHistoryExpanded = !isLongThread || isEditingInThread || state.expandedHistoryIds.has(c.id);
      const shotStats = isLongThread ? getThreadShotStats(c, allMessages) : null;
      const screenBadgeTitle = stageCtx?.screenBadgeTitle || '';
      const allowAutoSummary = !screenBadgeTitle || isActive;
      const vpW = Number(c.viewportW ?? c.viewport?.width ?? c.viewport?.w ?? 0);
      const vpH = Number(c.viewportH ?? c.viewport?.height ?? c.viewport?.h ?? 0);
      const viewportPillHtml =
        Number.isFinite(vpW) && vpW >= 320 && vpW <= 3840 && vpW !== 1440
          ? `<span class="thread-viewport-pill mono" title="Recorded viewport">${Math.round(vpW)}${Number.isFinite(vpH) && vpH >= 240 ? `\u00D7${Math.round(vpH)}` : 'px'}</span>`
          : '';
      const firstNorm = String(allMessages[0]?.cleanText || allMessages[0]?.text || '').replace(/\s+/g, ' ').trim().toLowerCase();
      const titleNorm = String(titleInfo.text || '').replace(/\s+/g, ' ').trim().toLowerCase();
      const isDupOfFirst = Boolean(titleNorm && firstNorm && (firstNorm === titleNorm || firstNorm.startsWith(titleNorm.slice(0, 48))));
      const showTitleRow = !c.textEdit && ((titleInfo.isExplicit && !isDupOfFirst) || !isHistoryExpanded);
      return `
        <article class="thread-card cmt-card-${esc(st)} ${isActive ? 'active' : ''} ${isHighlighted ? 'is-deeplink-highlight' : ''} ${isRes ? 'resolved' : ''} ${screenBadgeTitle ? 'in-all-comments' : ''}" data-thread-card="${esc(c.id)}" data-status="${esc(st)}">
          <div class="thread-sticky-header">
            ${
              screenBadgeTitle
                ? `<div class="thread-screen-bar">
                    <span class="mono thread-screen-label" title="${esc(screenBadgeTitle)}">${esc(screenBadgeTitle)}</span>
                    <button type="button" class="btn btn-ghost thread-collapse-btn" data-collapse-all-cmt="1" title="Collapse thread">Collapse</button>
                  </div>`
                : ''
            }
            <div class="thread-head" data-focus-comment="${esc(c.id)}">
              <div class="thread-head-meta">
                <button type="button" class="thread-uid-pill cmt-st-${esc(st)}" data-copy-comment-link="${esc(c.id)}" data-status="${esc(st)}" data-tip="${esc(getCommentUid(c))}||Click to copy direct thread link.">${esc(getCommentUid(c))}</button>
                ${viewportPillHtml}
              </div>
              <div class="thread-head-actions">
                <button type="button" class="btn btn-ghost thread-locate-btn" data-locate-comment="${esc(c.id)}" aria-label="Locate pin on screen" data-tip="Locate on screen||Restores viewport and highlights the pin on canvas.">\u25CE</button>
                <select class="cmt-status-select cmt-st-${esc(st)}" data-comment-status="${esc(c.id)}" aria-label="Thread status ${esc(getCommentUid(c))}" data-tip="Thread status||In Work = agent turn, To Review = your turn, Resolved = done.">
                  ${COMMENT_STATUSES.map((opt) => `<option value="${esc(opt.id)}" ${st === opt.id ? 'selected' : ''}>${esc(opt.label)}</option>`).join('')}
                </select>
                <button type="button" class="btn btn-ghost thread-resolve-btn" data-toggle-resolve="${esc(c.id)}" data-next-status="${isRes ? 'in_progress' : 'resolved'}" aria-label="${isRes ? 'Reopen thread' : 'Resolve thread'}" data-tip="${isRes ? 'Reopen thread||Moves thread back to In Work.' : 'Resolve thread||Marks thread resolved. Press Cmd+Z to undo.'}">
                  ${isRes ? '\u21BA' : '\u2713'}
                </button>
                ${renderDeleteCommentBtnHtml(c)}
              </div>
            </div>
            ${
              showTitleRow
                ? `<div class="thread-title-row ${titleInfo.isExplicit ? 'explicit' : 'fallback'}" data-focus-comment="${esc(c.id)}" title="${esc(titleInfo.text)}">${esc(titleInfo.text)}</div>`
                : ''
            }
            ${renderParentBreadcrumbHtml(c)}
          </div>
          ${
            mismatchLabel
              ? `<div class="thread-route-note" data-focus-comment="${esc(c.id)}" title="${esc(mismatchLabel)}">
                  <span class="thread-route-label">${esc(mismatchLabel)}</span>
                  <span>Show \u2197</span>
                </div>`
              : explicitDiffRoute
                ? `<div class="thread-route-note" data-focus-comment="${esc(c.id)}" title="${esc(explicitDiffRoute)}">
                    <span class="thread-route-label">${esc(explicitDiffRoute)}</span>
                    ${explicitDiffRoute === 'Saved view' ? '<span>Show \u2197</span>' : ''}
                  </div>`
                : ''
          }
          ${renderTextEditCardHtml(c)}
          ${!isLongThread ? renderShotGalleryHtml(getCommentShotUrls(c), `${getCommentUid(c)} · ${titleInfo.text}`, false) : ''}
          ${renderMergedIntoBannerHtml(c)}
          ${renderDuplicateBoxHtml(c, isRes)}
          ${renderRecurrenceBoxHtml(c)}
          ${
            isLongThread
              ? renderThreadSummarySectionHtml(c, allMessages, {
                  isHistoryExpanded,
                  shotStats,
                  allowAuto: allowAutoSummary,
                })
              : ''
          }
          ${
            isHistoryExpanded
              ? `${isLongThread ? renderShotGalleryHtml(shotStats.rootShots, `${getCommentUid(c)} · ${titleInfo.text}`, false) : ''}
          <div class="thread-replies ${isLongThread ? 'is-expanded-history' : ''}">
            ${renderThreadReplies(c, allMessages, activeChoice)}
          </div>`
              : ''
          }
          ${renderSubissuesBoxHtml(c)}
          ${renderThreadLinkedChangesHtml(c, isRes)}
          ${renderQuickDecisionBarHtml(c, allMessages, isRes)}
          ${
            draftQuote
              ? `<div class="reply-quote-draft">
                  <span class="reply-quote-draft-text"><strong>${esc(draftQuote.author)}:</strong> ${esc(draftQuote.text)}</span>
                  <button type="button" class="btn btn-ghost" data-clear-quote="${esc(c.id)}" aria-label="Remove quote" title="Remove quote">&times;</button>
                </div>`
              : ''
          }
          ${renderDraftAttachmentsHtml(state.replyAttachments[c.id], 'data-remove-reply-shot', c.id)}
          <form class="thread-reply-box" data-reply-form="${esc(c.id)}">
            <textarea rows="1" class="reply-textarea" placeholder="${draftQuote ? 'Reply to quote...' : 'Leave a reply...'}" aria-label="Reply to thread ${esc(getCommentUid(c))}"></textarea>
            <div class="thread-reply-toolbar">
              <span class="composer-keys"><kbd class="hk">Enter</kbd> send${state.boardEdition === 'free' ? '' : '<span class="composer-keys-extra"> <span class="composer-dot">·</span> <kbd class="hk">\u2318V</kbd> screenshot</span>'}</span>
              <div class="thread-reply-actions">
                ${renderAttachButtonHtml(`reply:${c.id}`)}
                ${renderVoiceButtonHtml(`reply:${c.id}`)}
                <button type="submit" class="btn thread-reply-send" aria-label="Send reply">&rarr;</button>
              </div>
            </div>
          </form>
        </article>
      `;
    })
    .join('');
}

export function renderThreadReplies(c, allMessages, activeChoice, inModal = false) {
  return (!inModal && c.textEdit ? allMessages.filter((m) => Boolean(m.replyId)) : allMessages)
    .map((m) => {
      const showArchivedOptions =
        m.role === 'team' &&
        Array.isArray(m.options) &&
        m.options.length > 0 &&
        (inModal || m !== activeChoice);
      const isEditingThis = !inModal && Boolean(
        state.editingMessage &&
          state.editingMessage.commentId === c.id &&
          (state.editingMessage.replyId || '') === (m.replyId || '')
      );
      const editable = canEditMessage(m) && m.source !== 'claude-design';
      const hasClean = Boolean(m.cleanText && String(m.cleanText).trim() && String(m.cleanText).trim() !== String(m.text || '').trim());
      const canDistillNow = Boolean(
        !hasClean &&
          state.distillAvailable &&
          m.role === 'owner' &&
          m.source !== 'claude-design' &&
          String(m.text || '').trim().length >= 35
      );
      const canTranslateTeamNow = Boolean(
        state.distillAvailable &&
          m.role === 'team' &&
          !m.productText &&
          !m.engineeringNotes &&
          m.source !== 'claude-design' &&
          String(m.text || '').trim().length >= 35
      );
      const displayBody = hasClean ? m.cleanText : m.text;
      return `
      <div class="reply-item ${isEditingThis ? 'is-editing' : ''}" data-reply-author="${esc(m.author)}">
        <div class="reply-head">
          <span class="reply-author-wrap">
            ${renderReplyAuthorAvatarHtml(m.author, m.role === 'team')}
            <span class="reply-author ${m.role === 'owner' ? 'owner' : 'team'}">${esc(m.author)}</span>
            ${inModal && m.source === 'claude-design' ? '<span class="source-tag">from Claude Design</span>' : ''}
          </span>
          <span class="reply-head-right">
            ${
              hasClean
                ? `<button type="button" class="orig-pill ${state.expandedOrigKeys.has(`${c.id}:${m.replyId || 'root'}`) ? 'active' : ''}" data-toggle-orig="${esc(`${c.id}:${m.replyId || 'root'}`)}" title="Show original message">Original</button>`
                : ''
            }
            ${
              canDistillNow && !isEditingThis
                ? `<button type="button" class="msg-edit-btn" data-distill-msg="${esc(c.id)}" data-distill-reply-id="${esc(m.replyId || '')}" title="Summarize message">Summarize</button>`
                : canTranslateTeamNow && !isEditingThis
                  ? `<button type="button" class="msg-edit-btn" data-distill-msg="${esc(c.id)}" data-distill-reply-id="${esc(m.replyId || '')}" title="Summarize in product language">Plain view</button>`
                  : ''
            }
            ${m.editedAt ? '<span class="edited-tag" title="Edited">edited</span>' : ''}
            ${
              editable && !isEditingThis
                ? `<button type="button" class="msg-edit-btn" data-edit-msg="${esc(c.id)}" data-edit-reply-id="${esc(m.replyId || '')}" title="Edit message">Edit</button>`
                : ''
            }
            <span class="mono">${esc(formatTime(m.createdAt))}</span>
          </span>
        </div>
        ${
          hasClean && state.expandedOrigKeys.has(`${c.id}:${m.replyId || 'root'}`)
            ? `<div class="orig-inline-box">
                <div class="orig-popover-label">Original message</div>
                <div class="orig-popover-body">${esc(m.text)}</div>
              </div>`
            : ''
        }
        ${
          isEditingThis
            ? `<form class="msg-edit-form" data-edit-msg-form="1">
                <textarea rows="2" class="reply-textarea msg-edit-textarea" data-edit-msg-input="1" aria-label="Edit message">${esc(state.editingMessage.draft)}</textarea>
                <div class="msg-edit-actions">
                  <span class="composer-keys"><kbd class="hk">Enter</kbd> save <span class="composer-dot">·</span> <kbd class="hk">Esc</kbd> cancel</span>
                  <div class="msg-edit-btns">
                    <button type="button" class="btn btn-ghost" data-cancel-edit-msg="1">Cancel</button>
                    <button type="submit" class="btn btn-primary">Save</button>
                  </div>
                </div>
              </form>`
            : m.role === 'team'
              ? renderTeamMessageContentHtml(`${c.id}:${m.replyId || 'root'}`, m)
              : renderMessageWithShimmerHtml(`${c.id}:${m.replyId || 'root'}`, formatReplyHtml(displayBody))
        }
        ${showArchivedOptions ? renderArchivedOptionsHtml(m.options, c, m) : ''}
        ${state.tokenLabEnabled && !m.replyId && c.tokenDiff ? renderThreadTokenDiffCardHtml(c) : ''}
        ${!m.replyId && c.pinDiagnostics ? renderPinDiagnosticsHtml(c.pinDiagnostics) : ''}
        ${m.replyId ? renderShotGalleryHtml(getReplyShotUrls(c.id, m), `Reply · ${m.author} (${getCommentUid(c)})`, true) : ''}
      </div>
    `;
    })
    .join('');
}
