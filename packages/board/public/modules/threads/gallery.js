import { canDeleteComment } from '../api/session.js';
import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { getTextEditScopeLabel } from '../utils/comments.js';
import { icon } from '../utils/icons.js';

export function renderTextEditCardHtml(c) {
  const te = c?.textEdit;
  if (!te) return '';
  const scopeLabel = getTextEditScopeLabel(te);
  const scopeCls = te.scope === 'product_wide' ? 'is-wide' : te.scope === 'component' ? 'is-comp' : 'is-local';
  return `
    <div class="text-edit-card">
      <div class="text-edit-card-head">
        <span class="text-edit-kind-badge">T</span>
        <span class="text-edit-kind-lbl">${te.isPlaceholder ? 'Placeholder edit' : 'Text edit'}</span>
        <span class="text-edit-scope-pill ${scopeCls}">${esc(scopeLabel)}</span>
      </div>
      <div class="text-edit-diff">
        <span class="te-before">${esc(te.before || '(empty)')}</span>
        <span class="te-arrow" aria-hidden="true">\u2192</span>
        <span class="te-after">${esc(te.after || '(empty)')}</span>
      </div>
      ${te.note ? `<div class="text-edit-note">${esc(te.note)}</div>` : ''}
    </div>
  `;
}

export function renderDeleteCommentBtnHtml(c) {
  if (!canDeleteComment(c)) return '';
  const confirming = state.confirmDeleteCommentId === c.id;
  return `
    <button type="button" class="btn btn-ghost thread-delete-btn ${confirming ? 'is-confirming' : ''}"
      data-delete-comment="${esc(c.id)}"
      aria-label="${confirming ? 'Confirm delete comment' : 'Delete comment'}"
      data-tip="${confirming ? 'Click again to delete permanently' : 'Delete comment||Permanently deletes this comment and restores any draft text edit.'}">
      ${confirming ? 'Delete?' : icon('trash', 'ic-xs')}
    </button>
  `;
}

export function renderReplyAuthorAvatarHtml(author, isTeamMsg) {
  if (!isTeamMsg) {
    const ch = String(author || 'A').trim().charAt(0).toUpperCase() || 'A';
    return `<span class="reply-avatar is-human" aria-hidden="true">${esc(ch)}</span>`;
  }
  const name = String(author || '').toLowerCase();
  if (name.includes('claude')) {
    return `<span class="reply-avatar is-agent is-claude" aria-hidden="true" title="Claude Code"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round"><path d="M12 2.4v5.1M12 16.5v5.1M2.4 12h5.1M16.5 12h5.1M5.2 5.2l3.6 3.6M15.2 15.2l3.6 3.6M18.8 5.2l-3.6 3.6M8.8 15.2l-3.6 3.6M8.1 3.1l1.9 4.7M14 16.2l1.9 4.7M3.1 15.9l4.7-1.9M16.2 10l4.7-1.9"/></svg></span>`;
  }
  if (name.includes('cursor')) {
    return `<span class="reply-avatar is-agent is-cursor" aria-hidden="true" title="Cursor"><svg viewBox="0 0 16 16" width="11" height="11" fill="currentColor"><path d="M8 1.4 13.8 4.7v6.6L8 14.6 2.2 11.3V4.7L8 1.4zm0 1.8L4.1 5.4l3.9 2.2 3.9-2.2L8 3.2z"/></svg></span>`;
  }
  if (name.includes('codex') || name.includes('openai') || name.includes('gpt')) {
    return `<span class="reply-avatar is-agent is-codex" aria-hidden="true" title="Codex"><svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="8" cy="8" r="5.3"/><circle cx="8" cy="8" r="2"/></svg></span>`;
  }
  if (name.includes('gemini')) {
    return `<span class="reply-avatar is-agent is-gemini" aria-hidden="true" title="Gemini"><svg viewBox="0 0 16 16" width="11" height="11" fill="currentColor"><path d="M8 1.2c.6 3.4 3.4 6.2 6.8 6.8-3.4.6-6.2 3.4-6.8 6.8-.6-3.4-3.4-6.2-6.8-6.8C4.6 7.4 7.4 4.6 8 1.2z"/></svg></span>`;
  }
  const ch = String(author || 'C').trim().charAt(0).toUpperCase() || 'C';
  return `<span class="reply-avatar is-agent" aria-hidden="true">${esc(ch)}</span>`;
}

export function renderShotGalleryHtml(urls, titlePrefix, isReply = false) {
  if (!Array.isArray(urls) || urls.length === 0) return '';
  const urlsJson = esc(JSON.stringify(urls));
  const isCompact = state.shotPreviewMode !== 'expanded';

  if (isCompact) {
    return `
      <div class="thread-shot-compact-bar ${isReply ? 'is-reply' : ''}" aria-label="Screenshots (${urls.length})">
        <div class="thread-shot-compact-thumbs">
          ${urls
            .map(
              (u, idx) => `
              <button type="button" class="thread-shot-mini" data-open-shot-lightbox="${esc(u)}" data-shot-gallery="${urlsJson}" data-shot-index="${idx}" data-shot-title="${esc(titlePrefix)}" data-tip="Open screenshot${urls.length > 1 ? ` (${idx + 1}/${urls.length})` : ''}">
                <img src="${esc(u)}" loading="lazy" decoding="async" alt="${esc(titlePrefix)}" />
              </button>
            `
            )
            .join('')}
          <button type="button" class="thread-shot-mini-label" data-open-shot-lightbox="${esc(urls[0])}" data-shot-gallery="${urlsJson}" data-shot-index="0" data-shot-title="${esc(titlePrefix)}">
            ${urls.length === 1 ? 'Screenshot' : `Screenshots (${urls.length})`}
          </button>
        </div>
        <button type="button" class="thread-shot-mode-btn" data-toggle-shot-mode="1" aria-label="Expand screenshots" data-tip="Expand screenshots">
          ${icon('arrowsOut', 'ic-xs')}
        </button>
      </div>
    `;
  }

  if (urls.length === 1) {
    return `
      <div class="thread-shot-wrap ${isReply ? 'is-reply' : ''}">
        <button type="button" class="thread-shot-thumb ${isReply ? 'reply-shot-thumb' : ''}" data-open-shot-lightbox="${esc(urls[0])}" data-shot-gallery="${urlsJson}" data-shot-index="0" data-shot-title="${esc(titlePrefix)}" title="Open full-size screenshot">
          <img src="${esc(urls[0])}" loading="lazy" decoding="async" alt="${esc(titlePrefix)}" />
          <span class="thread-shot-zoom">${isReply ? 'Open' : 'Open screenshot'}</span>
        </button>
        <button type="button" class="thread-shot-mode-btn is-floating" data-toggle-shot-mode="1" aria-label="Collapse screenshots" data-tip="Collapse screenshots">
          ${icon('arrowsIn', 'ic-xs')}
        </button>
      </div>
    `;
  }
  return `
    <div class="thread-shot-wrap is-grid ${isReply ? 'is-reply' : ''}">
      <div class="shot-thumb-grid ${isReply ? 'is-reply' : ''}" aria-label="Attached screenshots (${urls.length})">
        ${urls
          .map(
            (u, idx) => `
            <button type="button" class="shot-grid-item" data-open-shot-lightbox="${esc(u)}" data-shot-gallery="${urlsJson}" data-shot-index="${idx}" data-shot-title="${esc(titlePrefix)}" title="Open screenshot ${idx + 1} of ${urls.length}">
              <img src="${esc(u)}" loading="lazy" decoding="async" alt="${esc(`${titlePrefix} (${idx + 1}/${urls.length})`)}" />
              <span class="shot-grid-idx">${idx + 1}/${urls.length}</span>
            </button>
          `
          )
          .join('')}
      </div>
      <button type="button" class="thread-shot-mode-btn is-floating" data-toggle-shot-mode="1" aria-label="Collapse screenshots" data-tip="Collapse screenshots">
        ${icon('arrowsIn', 'ic-xs')}
      </button>
    </div>
  `;
}
