import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { resolveScreenId } from '../navigation/screens.js';
import { getCommentStatus } from '../utils/status.js';
import { getTokenDraftCount } from '../utils/token-css.js';
import { renderTokenDraftFooterHtml } from './token-diff.js';

export function renderThreadSidebar({
  hasDevParityUi, liveVisibleCount, sc, isAllScope, allBoardLiveCount, cmtCounts,
  visualActiveCommentId, visibleLiveComments, visibleAllLiveComments, drawerBody,
  nextQueueItem, reviewQueue, mobileActionsSheetHtml,
  inlinePopoverHtml, composerCardHtml,
}) {
  const showTokens = state.tokenLabEnabled && ((!sc.featureSpecId && !Object.keys(state.featureSpecs || {}).length) || state.drawerTab === 'tokens');
  const current = state.drawerTab === 'parity' ? 'dev' : isAllScope ? 'all_comments' : state.drawerTab;
  const isThreadPanel = current === 'threads' || current === 'all_comments';
  const tabs = [
    ['threads', showTokens ? 'Review' : 'Screen', liveVisibleCount],
    ['all_comments', 'All', allBoardLiveCount],
    showTokens ? ['tokens', 'Tokens', getTokenDraftCount() || state.liveTokensCache.length || null] : ['spec', 'Spec'],
    ['dev', 'Code', hasDevParityUi && state.devParityScanScreenId === sc.id ? state.devParityDiff?.summary?.alarms || null : null],
  ];
  const footer = state.tokenLabEnabled && state.drawerTab === 'tokens'
    ? `<div class="drawer-footer is-tokens-footer">${renderTokenDraftFooterHtml()}</div>`
    : nextQueueItem && reviewQueue.length > 1
      ? `<div class="drawer-footer"><button type="button" class="btn btn-primary drawer-queue-cta" data-jump-queue-id="${esc(nextQueueItem.id)}">
          <span>Next in review</span>&rarr;</button></div>`
      : '';
  return `      <aside class="inbox-drawer ${state.mobileDrawer === 'comments' ? 'mobile-open' : ''}" aria-label="${state.tokenLabEnabled ? 'Review and tokens drawer' : 'Review drawer'}">
        <div class="drawer-tabs">
          <div class="drawer-tabs-head-row">
            <div class="drawer-tabs-bar" role="tablist">
              ${tabs.map(([id, label, count]) => `<button type="button" class="drawer-tab-btn ${current === id ? 'active' : ''}"
                role="tab" aria-selected="${current === id}" data-drawer-tab="${id}">
                <span>${label}</span>${count == null ? '' : `<span class="drawer-tab-count">${count}</span>`}
              </button>`).join('')}
            </div>
            <button type="button" class="btn btn-ghost btn-icon drawer-overlay-close" data-mobile-close="1" aria-label="Close">&times;</button>
          </div>
          ${
            state.boardEdition === 'free' && isThreadPanel
              ? (() => {
                  const taskLiveAll = (state.comments || []).filter((c) => c && c.bucket !== 'claude-archive');
                  const taskOpenCnt = taskLiveAll.filter((c) => getCommentStatus(c) !== 'resolved').length;
                  const taskLabel =
                    !state.activeTaskId || state.activeTaskId === 'default-task'
                      ? 'Current review'
                      : state.activeTaskId.replace(/^review-(\d+)$/i, 'Review $1');
                  return `<div class="tr-free-review-strip">
                    <span class="tr-free-review-meta"><strong>${esc(taskLabel)}</strong> · ${taskOpenCnt} open</span>
                    ${
                      state.session?.role === 'owner' && taskLiveAll.length > 0
                        ? `<button type="button" class="tr-free-review-new-btn" data-free-new-review="1" title="Archive current review cleanly and start a fresh review without losing past data">+ New review</button>`
                        : ''
                    }
                  </div>`;
                })()
              : ''
          }
          ${
            isThreadPanel
              ? `<div class="cmt-filter-row" role="group" aria-label="Filter threads by status">
                  ${[
                    ['all', `All ${cmtCounts.all}`, '', 'All active threads||Shows In Work and To Review threads.'],
                    ['in_progress', `In Work ${cmtCounts.in_progress}`, 'in_progress', 'In Work (agent turn)||Open tasks waiting for the agent.'],
                    ['ready_for_review', `To Review ${cmtCounts.ready_for_review}`, 'ready_for_review', 'To Review (your turn)||Agent replies waiting for your decision.'],
                    ['resolved', `Resolved ${cmtCounts.resolved}`, 'resolved', 'Resolved threads||Completed threads and history.'],
                  ]
                    .map(
                      ([fid, flabel, dotCls, ftip]) =>
                        `<button type="button" class="cmt-filter-pill ${state.commentStatusFilter === fid ? 'active' : ''}" data-cmt-filter="${fid}" data-tip="${esc(ftip)}">
                          ${dotCls ? `<span class="cmt-dot cmt-st-${dotCls}"></span>` : ''}${flabel}
                        </button>`
                    )
                    .join('')}
                </div>`
              : ''
          }
        </div>
        <div class="drawer-scroll${
          (!isAllScope &&
            state.drawerTab !== 'tokens' &&
            Boolean(visualActiveCommentId && visibleLiveComments.some((c) => c.id === visualActiveCommentId))) ||
          (isAllScope &&
            state.drawerTab !== 'tokens' &&
            Boolean(
              visualActiveCommentId &&
                visibleAllLiveComments.some((c) => c.id === visualActiveCommentId && resolveScreenId(c.screenId) === sc.id)
            ))
            ? ' has-active-thread'
            : ''
        }${
          (!isAllScope && state.drawerTab !== 'tokens' && visibleLiveComments.length >= 2) ||
          (isAllScope && state.drawerTab !== 'tokens' && visibleAllLiveComments.length >= 2)
            ? ' has-multi-threads'
            : ''
        }">${
          state.boardEdition === 'free' && isThreadPanel
            ? (() => {
                const taskLiveAll = (state.comments || []).filter((c) => c && c.bucket !== 'claude-archive');
                const taskOpenCnt = taskLiveAll.filter((c) => getCommentStatus(c) !== 'resolved').length;
                const taskResolvedCnt = taskLiveAll.filter((c) => getCommentStatus(c) === 'resolved').length;
                const screensDoneCnt = new Set(taskLiveAll.map((c) => resolveScreenId(c.screenId) || c.screenId).filter(Boolean)).size;
                if (taskResolvedCnt > 0 && taskOpenCnt === 0) {
                  return `<div class="tr-review-complete-card" role="status">
                    <div class="tr-review-complete-title">Review complete</div>
                    <p class="tr-review-complete-sub">${taskResolvedCnt} ${taskResolvedCnt === 1 ? 'change' : 'changes'} accepted across ${Math.max(1, screensDoneCnt)} ${screensDoneCnt === 1 ? 'screen' : 'screens'}.</p>
                    <div class="tr-review-complete-actions">
                      ${
                        state.session?.role === 'owner'
                          ? `<button type="button" class="btn btn-primary" data-free-new-review="1">Start next review</button>`
                          : ''
                      }
                      <button type="button" class="btn btn-ghost" data-open-core-preview="never-explain-twice">Unlock in Pro</button>
                    </div>
                  </div>`;
                }
                return '';
              })()
            : ''
        }${drawerBody}</div>
        ${footer}
      </aside>
      <div class="panel-resizer is-left" data-resize-panel="left" role="separator" aria-orientation="vertical" aria-label="Resize left rail" title="Drag to resize (double-click to reset)"></div>
      <div class="edge-peek-zone is-left" data-peek-zone="left" aria-hidden="true"></div>
      <button type="button" class="edge-panel-handle is-left" data-toggle-left="1" data-peek-zone="left" aria-label="Toggle left rail" data-tip="Left rail ([)">
        <span class="edge-handle-grip" aria-hidden="true"></span>
        <span class="edge-handle-arrow" aria-hidden="true"></span>
      </button>
      <div class="panel-resizer is-right" data-resize-panel="right" role="separator" aria-orientation="vertical" aria-label="Resize right drawer" title="Drag to resize (double-click to reset)"></div>
      <div class="edge-peek-zone is-right" data-peek-zone="right" aria-hidden="true"></div>
      <button type="button" class="edge-panel-handle is-right" data-toggle-right="1" data-peek-zone="right" aria-label="Toggle right drawer" data-tip="Right drawer (])">
        <span class="edge-handle-grip" aria-hidden="true"></span>
        <span class="edge-handle-arrow" aria-hidden="true"></span>
      </button>
      ${mobileActionsSheetHtml}
      <div id="floating-pin-layer" class="floating-pin-layer">${inlinePopoverHtml}${composerCardHtml}</div>
    </div>`;
}
