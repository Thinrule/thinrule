import { apiFetch } from '../api/client.js';
import { computeSyncSig } from '../api/events.js';
import { actions } from '../core/actions.js';
import { esc, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { formatReplyHtml } from '../utils/markdown.js';
import {
  THREAD_SUMMARY_MIN_MESSAGES, buildClientFallbackSummary, extractThreadCompareUrlClient,
  isThreadSummaryStale,
} from '../utils/thread-summary.js';
import { renderShotGalleryHtml } from './gallery.js';

export async function requestThreadSummary(commentId, { force = false, silent = false } = {}) {
  if (!commentId) return;
  if (state.summarizingThreadIds.has(commentId)) return;
  state.summarizingThreadIds.add(commentId);
  if (!silent) actions.render(true);
  try {
    const res = await apiFetch(`api/comments/${encodeURIComponent(commentId)}/summarize`, {
      method: 'POST',
      body: JSON.stringify({ force }),
    });
    if (res?.comment) {
      const idx = state.comments.findIndex((x) => x.id === commentId);
      if (idx >= 0) state.comments[idx] = res.comment;
      state.lastSyncSig = computeSyncSig(state);
    }
    if (!silent) {
      toast(res?.fallback ? 'Built quick thread summary' : 'Thread summary updated');
    }
  } catch (err) {
    if (!silent) toast(`Could not update summary: ${err.message}`);
  } finally {
    state.summarizingThreadIds.delete(commentId);
    actions.render(true);
  }
}

function maybeAutoRequestThreadSummary(c, allMessages, allowAuto) {
  if (!allowAuto || !state.distillAvailable) return;
  if (!c || allMessages.length < THREAD_SUMMARY_MIN_MESSAGES) return;
  if (!isThreadSummaryStale(c, allMessages)) return;
  const lastMsg = allMessages[allMessages.length - 1];
  const lastId = lastMsg?.replyId || lastMsg?.id || 'root';
  const reqKey = `${c.id}:${allMessages.length}:${lastId}`;
  if (state.summaryAutoRequestedKeys.has(reqKey) || state.summarizingThreadIds.has(c.id)) return;
  state.summaryAutoRequestedKeys.add(reqKey);
  setTimeout(() => {
    requestThreadSummary(c.id, { force: false, silent: true });
  }, 0);
}

export function renderThreadSummarySectionHtml(c, allMessages, { isHistoryExpanded, shotStats, allowAuto = false }) {
  maybeAutoRequestThreadSummary(c, allMessages, allowAuto);
  const stored = c?.threadSummary && typeof c.threadSummary === 'object' ? c.threadSummary : null;
  const isStale = isThreadSummaryStale(c, allMessages);
  const summary =
    stored && stored.source === 'ai' && (stored.goal || stored.latest)
      ? stored
      : buildClientFallbackSummary(c, allMessages);
  const isAi = summary.source === 'ai';
  const isUpdating = state.summarizingThreadIds.has(c.id);
  const decisions = Array.isArray(summary.decisions) ? summary.decisions.filter(Boolean) : [];
  const options = Array.isArray(summary.options) ? summary.options.filter(Boolean) : [];
  const compareUrl = summary.compareUrl || extractThreadCompareUrlClient(allMessages);
  const showCompareLink = Boolean(compareUrl && !options.some((o) => String(o).includes(compareUrl)));
  const totalShots = shotStats.totalShots;

  return `
    <div class="thread-summary-card ${isUpdating ? 'is-updating' : ''}" data-thread-summary="${esc(c.id)}" aria-label="Thread summary">
      <div class="thread-summary-head">
        <span class="thread-summary-head-left">
          <span class="thread-summary-badge ${isAi ? 'is-ai' : 'is-auto'}">${isAi ? 'Summary' : 'Brief'}</span>
          <span class="thread-summary-meta">
            ${allMessages.length} msgs${isUpdating ? ' · updating...' : isAi && isStale && state.distillAvailable ? ' · new replies' : ''}
          </span>
        </span>
        ${
          state.distillAvailable
            ? `<button type="button" class="thread-summary-refresh ${isUpdating ? 'is-spinning' : ''}" data-refresh-summary="${esc(c.id)}" ${isUpdating ? 'disabled' : ''} title="Refresh thread summary" aria-label="Refresh summary">\u21BB</button>`
            : ''
        }
      </div>
      <div class="thread-summary-rows">
        ${
          summary.goal
            ? `<div class="thread-summary-row">
                <span class="thread-summary-k">Request</span>
                <div class="thread-summary-v">${formatReplyHtml(summary.goal)}</div>
              </div>`
            : ''
        }
        ${
          decisions.length > 0
            ? `<div class="thread-summary-row">
                <span class="thread-summary-k">Decisions</span>
                <ul class="thread-summary-list">
                  ${decisions.map((item) => `<li>${formatReplyHtml(item)}</li>`).join('')}
                </ul>
              </div>`
            : ''
        }
        ${
          options.length > 0 || showCompareLink
            ? `<div class="thread-summary-row">
                <span class="thread-summary-k">Variants</span>
                <div class="thread-summary-v">
                  ${
                    options.length > 0
                      ? `<ul class="thread-summary-list is-options">${options.map((opt) => `<li>${formatReplyHtml(opt)}</li>`).join('')}</ul>`
                      : ''
                  }
                  ${
                    showCompareLink
                      ? `<a class="md-link thread-summary-compare-link" href="${esc(compareUrl)}" target="_blank" rel="noopener noreferrer">Open variant compare \u21C4</a>`
                      : ''
                  }
                </div>
              </div>`
            : ''
        }
        ${
          summary.latest
            ? `<div class="thread-summary-row is-latest">
                <span class="thread-summary-k">Latest update</span>
                <div class="thread-summary-v">${formatReplyHtml(summary.latest)}</div>
              </div>`
            : ''
        }
      </div>
      ${
        !isHistoryExpanded && shotStats.latestShots.length > 0
          ? `<div class="thread-summary-shots">${renderShotGalleryHtml(shotStats.latestShots, shotStats.latestShotsCaption, true)}</div>`
          : ''
      }
    </div>
    <button type="button" class="thread-history-toggle ${isHistoryExpanded ? 'is-open' : ''}" data-toggle-thread-history="${esc(c.id)}" aria-haspopup="dialog">
      <span class="thread-history-toggle-left">
        <span class="thread-history-chev" aria-hidden="true">${isHistoryExpanded ? '\u25BE' : '\u25B8'}</span>
        <span class="thread-history-label">Full thread history</span>
        <span class="thread-history-counts">${allMessages.length} msgs${totalShots > 0 ? ` · ${totalShots} shots` : ''}</span>
      </span>
      <span class="thread-history-action">Open</span>
    </button>
  `;
}
