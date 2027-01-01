import { esc } from '../core/dom.js';
import { buildIssueUrl } from '../core/state.js';
import { state } from '../core/store.js';
import { resolveScreenId } from '../navigation/screens.js';
import {
  findCommentByUidForRelease, formatReleaseAreaLabel, formatReleaseDateTime,
  formatShortClock, humanizeReleaseUpdate,
} from '../utils/format.js';
import { getCommentStatus } from '../utils/status.js';

export function renderReleaseControlHtml() {
  const rel = state.release;
  if (!rel || state.openPopover !== 'release') return '';
  const clock = formatReleaseDateTime(rel.deployedAt, { compactToday: true }) || formatShortClock(rel.deployedAt) || rel.releaseId?.slice(9, 13) || 'live';
  const liveComments = (state.comments || []).filter((c) => c && c.bucket !== 'claude-archive');
  let cntInProg = 0;
  let cntReview = 0;
  for (const c of liveComments) {
    const st = getCommentStatus(c);
    if (st === 'in_progress') cntInProg += 1;
    else if (st === 'ready_for_review') cntReview += 1;
  }
  const worktrees = Array.isArray(rel.worktrees) ? rel.worktrees : [];
  const commits = Array.isArray(rel.commits) ? rel.commits : [];
  const history = Array.isArray(state.releaseHistory) ? state.releaseHistory : [];
  const tracks = Array.from(new Set(commits.map((c) => c.track).filter(Boolean)));
  const activeFilter = state.releaseTrackFilter === 'all' || tracks.includes(state.releaseTrackFilter) ? state.releaseTrackFilter : 'all';
  const filteredCommits = activeFilter === 'all' ? commits : commits.filter((c) => c.track === activeFilter);
  const activeTab = state.releasePopoverTab === 'branches' ? 'branches' : 'commits';

  const scopeLabel = rel.kind === 'board-only' ? 'Board update' : 'Product & Board';
  const workSubtitle =
    cntInProg > 0 || cntReview > 0
      ? `${cntInProg} in work · ${cntReview} ready for review`
      : 'All product areas live · nothing awaiting review';

  const renderTicketPills = (ticketIds) => {
    if (!ticketIds || ticketIds.length === 0) return '';
    return ticketIds
      .map((uid) => {
        const matched = findCommentByUidForRelease(uid);
        if (matched) {
          const targetSid = resolveScreenId(matched.screenId) || matched.screenId || '';
          return `<button type="button" class="rel-ticket-pill is-link mono" data-jump-change-thread="${esc(matched.id)}" data-jump-change-screen="${esc(targetSid)}" title="Open comment ${esc(uid)}">${esc(uid)}</button>`;
        }
        const url = buildIssueUrl(state.projectProfile, uid);
        if (url) return `<a class="rel-ticket-pill is-link mono" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(uid)}</a>`;
        return `<span class="rel-ticket-pill mono">${esc(uid)}</span>`;
      })
      .join('');
  };

  const bodyHtml =
    activeTab === 'branches'
      ? `
        <div class="rel-cmt-summary">
          <span class="rel-stat-pill st-prog">In work: ${cntInProg}</span>
          <span class="rel-stat-pill st-rev">Ready for review: ${cntReview}</span>
        </div>
        <div class="rel-list">
          ${
            worktrees.length === 0
              ? '<div class="rel-empty">No active product areas reported in this update.</div>'
              : worktrees
                  .map((wt) => {
                    const statusCls = wt.dirtyCount > 0 ? 'wip' : wt.aheadCount > 0 ? 'queued' : 'prod';
                    const statusLabel =
                      wt.dirtyCount > 0
                        ? 'In progress'
                        : wt.aheadCount > 0
                          ? 'Ready to publish'
                          : 'Live';
                    const statusNote =
                      wt.dirtyCount > 0
                        ? 'Unpublished edits in progress'
                        : wt.aheadCount > 0
                          ? `${wt.aheadCount} update${wt.aheadCount === 1 ? '' : 's'} waiting to go live`
                          : 'Up to date on live board';
                    const areaName = formatReleaseAreaLabel(wt.track, wt.name);
                    const human = humanizeReleaseUpdate(wt.lastSubject, wt.name);
                    const updatedLabel = wt.lastTime ? formatReleaseDateTime(wt.lastTime, { compactToday: false }) : '';
                    return `
                      <div class="rel-wt-row">
                        <div class="rel-wt-top">
                          <span class="rel-wt-track">${esc(areaName)}</span>
                          <span class="rel-wt-badge st-${statusCls}">${esc(statusLabel)}</span>
                        </div>
                        <div class="rel-wt-meta">
                          <span>${esc(statusNote)}</span>
                          ${updatedLabel ? `<span class="rel-meta-dot" aria-hidden="true">·</span><span>${esc(updatedLabel)}</span>` : ''}
                        </div>
                        ${wt.lastSubject ? `<div class="rel-wt-subj"><span class="rel-kind-pill is-${esc(human.kindTone)}">${esc(human.kindLabel)}</span> ${esc(human.title)}</div>` : ''}
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      `
      : `
        <div class="rel-track-filters">
          <button type="button" class="rel-filter-chip ${activeFilter === 'all' ? 'active' : ''}" data-release-track="all">All (${commits.length})</button>
          ${tracks
            .map(
              (tr) =>
                `<button type="button" class="rel-filter-chip ${activeFilter === tr ? 'active' : ''}" data-release-track="${esc(tr)}">${esc(formatReleaseAreaLabel(tr))}</button>`
            )
            .join('')}
        </div>
        <div class="rel-list">
          ${
            filteredCommits.length === 0
              ? '<div class="rel-empty">No recent updates in this area.</div>'
              : filteredCommits
                  .map((c) => {
                    const human = humanizeReleaseUpdate(c.subject, c.repo);
                    const areaName = formatReleaseAreaLabel(c.track, c.repo);
                    const when = formatReleaseDateTime(c.time, { compactToday: true });
                    return `
                      <div class="rel-cmt-row">
                        <div class="rel-cmt-meta">
                          <span class="rel-kind-pill is-${esc(human.kindTone)}">${esc(human.kindLabel)}</span>
                          <span class="rel-track-tag">${esc(areaName)}</span>
                          ${renderTicketPills(human.ticketIds)}
                          ${when ? `<span class="rel-cmt-time">${esc(when)}</span>` : ''}
                        </div>
                        <div class="rel-cmt-subj">${esc(human.title)}</div>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
        ${
          history.length > 0
            ? `<div class="rel-history-block">
                <div class="rel-section-label">Recent publishes (${history.length})</div>
                <div class="rel-history-list">
                  ${history
                    .slice(0, 8)
                    .map((h) => {
                      const firstCommit = Array.isArray(h.topCommits) && h.topCommits[0] ? h.topCommits[0] : null;
                      const headline = firstCommit
                        ? humanizeReleaseUpdate(firstCommit.subject, firstCommit.repo).title
                        : h.kind === 'board-only'
                          ? 'Product Board interface update'
                          : 'Full product and board update';
                      const when = formatReleaseDateTime(h.deployedAt, { compactToday: true }) || h.releaseId;
                      const scopeTxt = h.kind === 'board-only' ? 'Board' : 'Full';
                      return `
                        <div class="rel-hist-item">
                          <div class="rel-hist-top">
                            <span class="rel-hist-time">${esc(when)}</span>
                            <span class="rel-hist-kind is-${h.kind === 'board-only' ? 'board' : 'full'}">${esc(scopeTxt)}</span>
                          </div>
                          <div class="rel-hist-summary" title="${esc(headline)}">${esc(headline)}</div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>`
            : ''
        }
      `;

  return `
    <div class="board-popover board-popover-release" role="dialog" aria-label="Recent updates">
      <div class="rel-pop-head">
        <div class="rel-pop-head-left">
          <div class="rel-pop-title-row">
            <span class="rel-pop-title">Updated ${esc(clock)}</span>
            <span class="rel-scope-pill">${esc(scopeLabel)}</span>
          </div>
          <div class="rel-pop-sub">${esc(workSubtitle)}</div>
        </div>
        <div class="rel-pop-actions">
          <button type="button" class="rel-head-btn" data-force-refresh-stage="1" title="Refresh the live screen preview to see the latest changes">Refresh</button>
          <button type="button" class="rel-head-btn rel-head-close" data-close-release-popover="1" aria-label="Close updates">\u2715</button>
        </div>
      </div>
      <div class="rel-pop-tabs" role="tablist" aria-label="Updates view">
        <button type="button" class="rel-pop-tab ${activeTab === 'commits' ? 'active' : ''}" data-release-tab="commits" role="tab" aria-selected="${activeTab === 'commits'}">What changed</button>
        <button type="button" class="rel-pop-tab ${activeTab === 'branches' ? 'active' : ''}" data-release-tab="branches" role="tab" aria-selected="${activeTab === 'branches'}">Product areas</button>
      </div>
      <div class="rel-pop-body">
        ${bodyHtml}
        <details class="rel-tech-details">
          <summary>Technical version info</summary>
          <div class="rel-tech-body mono">
            <div>Release: ${esc(rel.releaseId || '-')}</div>
            <div>Product: ${esc(rel.appHeadSha || '-')}${rel.appBranch ? ` (${esc(rel.appBranch)})` : ''}</div>
            <div>Board: ${esc(rel.boardHeadSha || '-')}${rel.boardBranch ? ` (${esc(rel.boardBranch)})` : ''}</div>
          </div>
        </details>
      </div>
    </div>
  `;
}
