import { apiFetch } from '../api/client.js';
import { computeSyncSig } from '../api/events.js';
import { actions } from '../core/actions.js';
import { esc, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { formatReplyHtml } from '../utils/markdown.js';
import { isThreadSummaryStale } from '../utils/thread-summary.js';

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

export function renderMiddleRepliesToggleHtml(c, hiddenCount, { isExpanded = false } = {}) {
  if (!c || hiddenCount <= 0) return '';
  const isUpdating = state.summarizingThreadIds.has(c.id);
  const hasAiSummary = Boolean(c?.threadSummary && c.threadSummary.source === 'ai' && (c.threadSummary.goal || c.threadSummary.latest));
  const label = isExpanded
    ? `Hide ${hiddenCount} earlier ${hiddenCount === 1 ? 'reply' : 'replies'}`
    : `Show ${hiddenCount} earlier ${hiddenCount === 1 ? 'reply' : 'replies'}`;
  return `
    <div class="thread-middle-collapse-row">
      <button type="button" class="thread-middle-toggle ${isExpanded ? 'is-open' : ''}" data-toggle-middle-replies="${esc(c.id)}" aria-expanded="${isExpanded ? 'true' : 'false'}">
        <span class="thread-middle-chev" aria-hidden="true">${isExpanded ? '\u25BE' : '\u25B8'}</span>
        <span class="thread-middle-toggle-label">${esc(label)}</span>
      </button>
      ${
        state.distillAvailable
          ? `<button type="button" class="thread-ai-summary-btn ${isUpdating ? 'is-spinning' : ''}" data-refresh-summary="${esc(c.id)}" ${isUpdating ? 'disabled' : ''} title="Generate AI summary">${hasAiSummary ? 'Refresh AI summary' : 'AI summary'}</button>`
          : ''
      }
    </div>
  `;
}

export function renderThreadSummarySectionHtml(c, allMessages) {
  const stored = c?.threadSummary && typeof c.threadSummary === 'object' ? c.threadSummary : null;
  if (!stored || stored.source !== 'ai' || (!stored.goal && !stored.latest)) return '';
  const isStale = isThreadSummaryStale(c, allMessages);
  const isUpdating = state.summarizingThreadIds.has(c.id);
  const decisions = Array.isArray(stored.decisions) ? stored.decisions.filter(Boolean) : [];
  return `
    <div class="thread-summary-card ${isUpdating ? 'is-updating' : ''}" data-thread-summary="${esc(c.id)}" aria-label="AI thread summary">
      <div class="thread-summary-head">
        <span class="thread-summary-head-left">
          <span class="thread-summary-badge is-ai">Summary</span>
          <span class="thread-summary-meta">
            ${allMessages.length} msgs${isUpdating ? ' · updating...' : isStale && state.distillAvailable ? ' · new replies' : ''}
          </span>
        </span>
        ${
          state.distillAvailable
            ? `<button type="button" class="thread-summary-refresh ${isUpdating ? 'is-spinning' : ''}" data-refresh-summary="${esc(c.id)}" ${isUpdating ? 'disabled' : ''} title="Refresh AI summary" aria-label="Refresh summary">\u21BB</button>`
            : ''
        }
      </div>
      <div class="thread-summary-rows">
        ${
          decisions.length > 0
            ? `<div class="thread-summary-row">
                <ul class="thread-summary-list">
                  ${decisions.map((item) => `<li>${formatReplyHtml(item)}</li>`).join('')}
                </ul>
              </div>`
            : ''
        }
        ${
          stored.latest
            ? `<div class="thread-summary-row is-latest">
                <div class="thread-summary-v">${formatReplyHtml(stored.latest)}</div>
              </div>`
            : ''
        }
      </div>
    </div>
  `;
}
