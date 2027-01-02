import { renderDevDrawer } from './dev.js';
import { getScreenStatusSummary } from '../utils/screen-status.js';
import { renderParityDrawerHtml } from '../../dev-parity.js';
import { actions } from '../core/actions.js';
import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { cleanVariantGroupTitle } from '../navigation/entries.js';
import { resolveScreenId } from '../navigation/screens.js';
import { getCommentPreviewBody } from '../utils/comments.js';
import { icon } from '../utils/icons.js';
import { COMMENT_STATUSES, commentStatusLabel, getCommentStatus, getCommentUid } from '../utils/status.js';
import { renderThreadCards } from './cards.js';
import { allCommentsOrderRank, refreshAllCommentsOrder } from './order.js';
import { renderSpecDrawerHtml } from './spec.js';

export function renderThreadDrawer({
  filterByCmtStatus, isAllScope, liveComments, hasDevParityUi, sc, isDevCompareActive,
  visibleLiveComments, resolvedHereCount, effectiveStage, activeLiveSource,
  visualActiveCommentId,
}) {
  const allLiveRaw = state.comments.filter((c) => c.bucket !== 'claude-archive');
  if (allCommentsOrderRank.size === 0 && allLiveRaw.length > 0) {
    refreshAllCommentsOrder(allLiveRaw);
  }
  const allBoardLiveComments = allLiveRaw.slice().sort((a, b) => {
    const hasA = allCommentsOrderRank.has(a.id);
    const hasB = allCommentsOrderRank.has(b.id);
    if (hasA && hasB) return allCommentsOrderRank.get(a.id) - allCommentsOrderRank.get(b.id);
    if (hasA !== hasB) return hasA ? 1 : -1;
    return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
  });
  const visibleAllLiveComments = filterByCmtStatus(allBoardLiveComments);
  const openAllCount = allBoardLiveComments.filter((c) => getCommentStatus(c) !== 'resolved').length;
  const resolvedAllCount = allBoardLiveComments.filter((c) => getCommentStatus(c) === 'resolved').length;
  const allBoardLiveCount = state.showResolvedComments ? allBoardLiveComments.length : openAllCount;

  const filterScopeList = isAllScope ? allBoardLiveComments : liveComments;
  const cmtCounts = {
    all: filterScopeList.filter((c) => getCommentStatus(c) !== 'resolved').length,
    in_progress: filterScopeList.filter((c) => getCommentStatus(c) === 'in_progress').length,
    ready_for_review: filterScopeList.filter((c) => getCommentStatus(c) === 'ready_for_review').length,
    resolved: filterScopeList.filter((c) => getCommentStatus(c) === 'resolved').length,
  };

  let drawerBody = '';
  if (hasDevParityUi && state.drawerTab === 'parity') {
    drawerBody = renderParityDrawerHtml({
      sc,
      devParity: state.devParity,
      diffResult: state.devParityScanScreenId === sc.id ? state.devParityDiff : null,
      isDevCompareActive,
      selectedBlockKey: state.devParitySelectedBlock,
      showBlockOverlay: state.devParityOverlay,
      scanning: state.devParityScanning,
      briefCopied: state.devBriefCopied,
      viewportW: state.viewportW || 1440,
      locale: state.locale,
      esc,
      icon,
    });
  } else if (state.drawerTab === 'dev' || state.drawerTab === 'parity') {
    drawerBody = renderDevDrawer(sc, hasDevParityUi);
  } else if (state.drawerTab === 'spec') {
    drawerBody = renderSpecDrawerHtml(sc);
  } else if (state.tokenLabEnabled && state.drawerTab === 'tokens') {
    drawerBody = actions.renderTokensInspectorHtml(state.liveTokensCache, {
      contextLabel: cleanVariantGroupTitle(sc),
      inCanvas: false,
    });
  } else if (!isAllScope) {
    const summary = getScreenStatusSummary(sc);
    const showApprovePrompt = summary.activeCount === 0 && resolvedHereCount > 0 && !summary.accepted &&
      state.commentStatusFilter === 'all' && !state.approvePromptDismissed.has(approvalKey(sc.id));
    const approvePromptHtml = showApprovePrompt
      ? `<section class="approve-prompt-card" aria-label="Approve screen">
          <div class="approve-prompt-head">
            <span class="approve-prompt-icon" aria-hidden="true">${icon('check', 'ic-sm')}</span>
            <div class="approve-prompt-copy">
              <div class="approve-prompt-title">All comments resolved (${resolvedHereCount})</div>
              <div class="approve-prompt-sub">Ready to approve this screen, or coming back later?</div>
            </div>
          </div>
          <div class="approve-prompt-actions">
            <button type="button" class="btn approve-prompt-cta" data-approve-screen-prompt="1">
              ${icon('check', 'ic-sm')}
              <span>Approve screen</span>
            </button>
            <button type="button" class="btn approve-prompt-dismiss" data-dismiss-approve-prompt="${esc(sc.id)}">
              Not yet
            </button>
          </div>
          ${
            visibleLiveComments.length === 0 && !state.showResolvedComments
              ? '<div class="approve-prompt-hint">Switch to Resolved above to view history.</div>'
              : ''
          }
        </section>`
      : '';

    drawerBody = approvePromptHtml + renderThreadCards(
      visibleLiveComments,
      showApprovePrompt ? '' : `<div class="drawer-empty">
        ${
          state.commentStatusFilter !== 'all'
            ? `No comments in "${esc(commentStatusLabel(state.commentStatusFilter))}" on this screen.`
            : resolvedHereCount > 0
              ? `All threads on this screen are resolved (${resolvedHereCount}). Enable "Show resolved" to view history.`
              : 'No comments on this screen yet.<br/><br/>Press <strong>C</strong> and click or drag on the screen to leave feedback.'
        }
      </div>`,
      { sc, effectiveStage, activeLiveSource }
    );
  } else {
    drawerBody =
      visibleAllLiveComments.length === 0
        ? `<div class="drawer-empty">
            ${
              state.commentStatusFilter !== 'all'
                ? `No comments in "${esc(commentStatusLabel(state.commentStatusFilter))}" across this workspace.`
                : resolvedAllCount > 0
                  ? `No open comments (${resolvedAllCount} resolved). Enable "Show resolved" to view them.`
                  : 'No active comments in this workspace yet.'
            }
          </div>`
        : visibleAllLiveComments
            .map((c) => {
              const canonicalSid = resolveScreenId(c.screenId);
              const targetSc = state.screens.find((s) => s.id === canonicalSid);
              const screenTitle = targetSc ? cleanVariantGroupTitle(targetSc) : c.screenId;
              const isHere = canonicalSid === sc.id;
              if (state.expandedAllCommentId === c.id && state.activeCommentId === c.id && isHere) {
                return renderThreadCards([c], '', {
                  sc,
                  effectiveStage,
                  activeLiveSource,
                  screenBadgeTitle: screenTitle,
                });
              }
              const st = getCommentStatus(c);
              const repliesCount = (c.replies || []).length;
              const lastMsg = repliesCount > 0 ? c.replies[repliesCount - 1] : c;
              return `
                <article class="all-comment-card cmt-card-${esc(st)} ${isHere && visualActiveCommentId === c.id ? 'active' : ''} ${st === 'resolved' ? 'resolved' : ''}"
                  data-status="${esc(st)}"
                  data-jump-comment-screen="${esc(canonicalSid)}" data-jump-comment-id="${esc(c.id)}">
                  <div class="thread-head">
                    <span class="thread-uid-pill is-static cmt-st-${esc(st)}" data-status="${esc(st)}">${esc(getCommentUid(c))}</span>
                    <span class="mono all-card-screen-title" title="${esc(screenTitle)}">${esc(screenTitle)}</span>
                    <div class="thread-head-actions all-card-actions">
                      <button type="button" class="btn btn-ghost thread-locate-btn" data-locate-comment="${esc(c.id)}" aria-label="Locate pin on screen" data-tip="Locate on screen||Jumps to screen, restores viewport, and highlights the pin on canvas.">\u25CE</button>
                      <select class="cmt-status-select all-status-select cmt-st-${esc(st)}" data-comment-status="${esc(c.id)}" aria-label="Thread status ${esc(getCommentUid(c))}" data-tip="Thread status||In Work = agent turn, To Review = your turn, Resolved = done.">
                        ${COMMENT_STATUSES.map((opt) => `<option value="${esc(opt.id)}" ${st === opt.id ? 'selected' : ''}>${esc(opt.label)}</option>`).join('')}
                      </select>
                    </div>
                  </div>
                  <div class="thread-msg">
                    ${c.title ? `<div class="all-comment-title" title="${esc(c.title)}">${esc(c.title)}</div>` : ''}
                    <div class="msg-meta">
                      <span class="msg-author ${c.role === 'owner' ? 'owner' : 'team'}">${esc(c.author)}</span>
                      <span>${repliesCount > 0 ? `${repliesCount} ${repliesCount === 1 ? 'reply' : 'replies'}` : 'New thread'}</span>
                    </div>
                    <div class="msg-text">${esc(getCommentPreviewBody(c))}</div>
                    ${
                      repliesCount > 0
                        ? `<div class="msg-text msg-text-reply-preview"><strong>${esc(lastMsg.author)}:</strong> ${esc(getCommentPreviewBody(lastMsg).slice(0, 140))}${getCommentPreviewBody(lastMsg).length > 140 ? '...' : ''}</div>`
                        : ''
                    }
                  </div>
                </article>
              `;
            })
            .join('');
  }
  return { allBoardLiveCount, cmtCounts, visibleAllLiveComments, drawerBody };
}

export function approvalKey(id) {
  const resolved = state.comments.filter(c => c.bucket !== 'claude-archive' &&
    resolveScreenId(c.screenId) === id && getCommentStatus(c) === 'resolved');
  return JSON.stringify([state.projectId, state.activeTaskId, id, resolved.map(c => [c.id, c.updatedAt])]);
}
