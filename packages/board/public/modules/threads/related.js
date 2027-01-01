import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { resolveScreenId } from '../navigation/screens.js';
import { getCommentDisplayTitle } from '../utils/comments.js';
import { getCommentStatus } from '../utils/status.js';

export function renderRecurrenceBoxHtml(c) {
  const sig = c?.recurrenceSignal;
  if (!sig || !Array.isArray(sig.matches) || sig.matches.length === 0) return '';
  return `
    <div class="thread-recurrence-box" aria-label="Recurring issue in shared node">
      <div class="thread-recurrence-head">
        <span class="thread-recurrence-badge"><span class="state-gap-dot" aria-hidden="true"></span><span>Recurrence · ${sig.matches.length + 1}</span></span>
        <span class="thread-recurrence-node">${esc(sig.node || 'Shared component')}</span>
      </div>
      <div class="thread-recurrence-reason">${esc(sig.reason || '')}</div>
      ${sig.recommendation ? `<div class="thread-recurrence-rec">Suggestion: ${esc(sig.recommendation)}</div>` : ''}
      <div class="thread-recurrence-links">
        ${sig.matches
          .map(
            (m) => `
            <button type="button" class="thread-recurrence-pill" data-jump-comment-screen="${esc(m.screenId)}" data-jump-comment-id="${esc(m.id)}" title="${esc(`${m.uid}: ${m.title || ''}`)}">
              ${esc(m.uid)}${m.status === 'resolved' ? ' \u2713' : ''}
            </button>
          `
          )
          .join('')}
      </div>
    </div>
  `;
}

function renderRelatedBoxHtml(c, isRes) {
  if (isRes || !Array.isArray(c?.related) || c.related.length === 0) return '';
  const activeScreenIds = new Set((state.screens || []).map((s) => s.id));
  const validRel = c.related
    .map((rel) => {
      const target = state.comments.find(
        (item) =>
          item &&
          item.id === rel.commentId &&
          item.id !== c.id &&
          item.bucket !== 'claude-archive' &&
          getCommentStatus(item) !== 'resolved'
      );
      if (!target) return null;
      const canonSid = resolveScreenId(target.screenId);
      if (!canonSid || !activeScreenIds.has(canonSid)) return null;
      return {
        ...rel,
        kind: rel.kind === 'duplicate' ? 'duplicate' : 'related',
        canonSid,
        target,
      };
    })
    .filter(Boolean)
    .slice(0, 5);
  if (validRel.length === 0) return '';

  const duplicates = validRel.filter((r) => r.kind === 'duplicate');
  const relatedOnly = validRel.filter((r) => r.kind !== 'duplicate');

  const renderLinkRow = (rel, showCloseBtn) => {
    const rc = rel.target;
    const rSc = state.screens.find((s) => s.id === rel.canonSid);
    const rScShort = String(rSc?.title || rc.screenId).split(' · ')[0];
    const rTitle = getCommentDisplayTitle(rc).text;
    const rSt = getCommentStatus(rc);
    return `
      <div class="thread-related-item">
        <button type="button" class="thread-related-link" data-jump-comment-screen="${esc(rel.canonSid)}" data-jump-comment-id="${esc(rc.id)}" title="${esc(`${rScShort} · ${rTitle}`)}">
          <span class="pin-dot pin-dot-xs cmt-st-${esc(rSt)}" data-status="${esc(rSt)}">${rc.number}</span>
          <span class="thread-related-name">${esc(rScShort)} · ${esc(rTitle)}</span>
        </button>
        <div class="thread-related-foot">
          <span class="thread-related-reason">${esc(rel.reason)}</span>
          ${
            showCloseBtn
              ? `<button type="button" class="btn btn-ghost thread-related-close-btn" data-close-duplicate="${esc(c.id)}" data-duplicate-of="${esc(rc.id)}" title="Close as duplicate of #${rc.number}">Same issue &rarr; Close</button>`
              : ''
          }
        </div>
      </div>
    `;
  };

  let html = '';
  if (duplicates.length > 0) {
    html += `
      <div class="thread-related-box is-duplicate" aria-label="Possible duplicate">
        <div class="thread-related-head">Possible duplicate (${duplicates.length})</div>
        ${duplicates.map((r) => renderLinkRow(r, true)).join('')}
      </div>
    `;
  }
  if (relatedOnly.length > 0) {
    html += `
      <div class="thread-related-box is-related" aria-label="Related threads">
        <div class="thread-related-head">Related (${relatedOnly.length})</div>
        ${relatedOnly.map((r) => renderLinkRow(r, false)).join('')}
      </div>
    `;
  }
  return html;
}
