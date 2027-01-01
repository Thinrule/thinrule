import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { cleanVariantGroupTitle } from '../navigation/entries.js';
import { resolveScreenId } from '../navigation/screens.js';
import { getCommentPreviewBody } from '../utils/comments.js';
import { icon } from '../utils/icons.js';
import { commentStatusLabel, getCommentStatus, getCommentUid } from '../utils/status.js';
import { isMobileViewport } from '../utils/viewport.js';

export function renderMapComments() {
  const allMapLiveComments = (state.comments || [])
    .filter((c) => c && c.bucket !== 'claude-archive')
    .sort((a, b) => {
      const rank = (c) => {
        const st = getCommentStatus(c);
        if (st === 'ready_for_review') return 0;
        if (st === 'in_progress' || st === 'open' || st === 'reopened') return 1;
        return 2;
      };
      const dr = rank(a) - rank(b);
      if (dr !== 0) return dr;
      return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
    });
  const mapCmtCounts = {
    all: allMapLiveComments.filter((c) => getCommentStatus(c) !== 'resolved').length,
    in_progress: allMapLiveComments.filter((c) => getCommentStatus(c) === 'in_progress').length,
    ready_for_review: allMapLiveComments.filter((c) => getCommentStatus(c) === 'ready_for_review').length,
    resolved: allMapLiveComments.filter((c) => getCommentStatus(c) === 'resolved').length,
  };
  const visibleMapComments = allMapLiveComments.filter((c) => {
    const st = getCommentStatus(c);
    if (state.commentStatusFilter === 'resolved') return st === 'resolved';
    if (state.commentStatusFilter === 'in_progress') return st === 'in_progress';
    if (state.commentStatusFilter === 'ready_for_review') return st === 'ready_for_review';
    return st !== 'resolved';
  });
  const isWideDesktopMap = typeof window !== 'undefined' && window.innerWidth >= 1280;
  const showMapCommentsDrawer =
    (!isMobileViewport() && !state.hideRightDrawer && ((isWideDesktopMap && allMapLiveComments.length > 0) || Boolean(state.rightDrawerUserToggled))) ||
    state.mobileDrawer === 'comments';
  const mapCommentsBodyHtml =
    visibleMapComments.length === 0
      ? `<div class="drawer-empty">
          ${
            state.commentStatusFilter !== 'all'
              ? `No comments in "${esc(commentStatusLabel(state.commentStatusFilter))}" across this workspace.`
              : mapCmtCounts.resolved > 0
                ? `No open comments (${mapCmtCounts.resolved} resolved). Switch to Resolved to view history.`
                : 'No comments in this workspace yet.<br/><br/>Open any screen, press <strong>C</strong>, and click to pin feedback.'
          }
        </div>`
      : visibleMapComments
          .map((c) => {
            const canonicalSid = resolveScreenId(c.screenId);
            const targetSc = state.screens.find((s) => s.id === canonicalSid);
            const screenTitle = targetSc ? cleanVariantGroupTitle(targetSc) : c.screenId;
            const st = getCommentStatus(c);
            const repliesCount = (c.replies || []).length;
            const lastMsg = repliesCount > 0 ? c.replies[repliesCount - 1] : c;
            return `
              <article class="all-comment-card cmt-card-${esc(st)} ${st === 'resolved' ? 'resolved' : ''}"
                data-status="${esc(st)}"
                data-jump-comment-screen="${esc(canonicalSid)}" data-jump-comment-id="${esc(c.id)}">
                <div class="thread-head">
                  <span class="thread-uid-pill is-static cmt-st-${esc(st)}" data-status="${esc(st)}">${esc(getCommentUid(c))}</span>
                  <span class="mono" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(screenTitle)}">${esc(screenTitle)}</span>
                  <span class="cmt-status-pill cmt-st-${esc(st)}">${esc(commentStatusLabel(st))}</span>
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
  const mapCommentsDrawerHtml = showMapCommentsDrawer
    ? `<aside class="inbox-drawer map-comments-drawer ${state.mobileDrawer === 'comments' ? 'mobile-open' : ''}" aria-label="All project comments">
        <div class="drawer-tabs">
          <div class="drawer-single-head">
            <span class="drawer-single-title">All comments</span>
            <span class="drawer-single-head-meta">
              <span class="drawer-tab-count">${mapCmtCounts.all}</span>
              <button type="button" class="btn btn-ghost btn-icon drawer-overlay-close" data-mobile-close="1" aria-label="Close">&times;</button>
            </span>
          </div>
          <div class="cmt-filter-row" role="group" aria-label="Filter threads by status">
            ${[
              ['all', `All ${mapCmtCounts.all}`, '', 'All active threads||Shows In Work and To Review threads.'],
              ['in_progress', `In Work ${mapCmtCounts.in_progress}`, 'in_progress', 'In Work (agent turn)||Open tasks waiting for the agent.'],
              ['ready_for_review', `To Review ${mapCmtCounts.ready_for_review}`, 'ready_for_review', 'To Review (your turn)||Agent replies waiting for your decision.'],
              ['resolved', `Resolved ${mapCmtCounts.resolved}`, 'resolved', 'Resolved threads||Completed threads and history.'],
            ]
              .map(
                ([fid, flabel, dotCls, ftip]) =>
                  `<button type="button" class="cmt-filter-pill ${state.commentStatusFilter === fid ? 'active' : ''}" data-cmt-filter="${fid}" data-tip="${esc(ftip)}">
                    ${dotCls ? `<span class="cmt-dot cmt-st-${dotCls}"></span>` : ''}${flabel}
                  </button>`
              )
              .join('')}
          </div>
        </div>
        <div class="drawer-scroll">${mapCommentsBodyHtml}</div>
      </aside>`
    : '';
  return { showMapCommentsDrawer, mapCommentsDrawerHtml };
}
