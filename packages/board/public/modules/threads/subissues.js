import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { resolveScreenId } from '../navigation/screens.js';
import { getCommentDisplayTitle } from '../utils/comments.js';
import { getCommentStatus, getCommentUid } from '../utils/status.js';

export function renderParentBreadcrumbHtml(c) {
  if (!c?.parentCommentId) return '';
  const parent = (state.comments || []).find((x) => x && x.id === c.parentCommentId);
  if (!parent) return '';
  const pUid = getCommentUid(parent);
  const pTitle = getCommentDisplayTitle(parent).text;
  const pCanonSid = resolveScreenId(parent.screenId) || parent.screenId;
  return `
    <button type="button" class="thread-parent-crumb" data-jump-comment-screen="${esc(pCanonSid)}" data-jump-comment-id="${esc(parent.id)}" title="Open parent thread ${esc(pUid)}">
      <span class="thread-parent-arrow">\u21B3</span>
      <span class="mono">${esc(pUid)}</span>
      <span class="thread-parent-title">${esc(pTitle)}</span>
    </button>
  `;
}

export function renderSubissuesBoxHtml(c) {
  if (!c || c.parentCommentId) return '';
  const children = (state.comments || [])
    .filter((ch) => ch && ch.parentCommentId === c.id && ch.bucket !== 'claude-archive')
    .sort((a, b) => Number(a.number || 0) - Number(b.number || 0));
  if (children.length === 0) return '';
  const acceptedCount = children.filter((ch) => getCommentStatus(ch) === 'resolved').length;
  const allDone = acceptedCount === children.length;
  return `
    <div class="thread-subissues-box ${allDone ? 'is-all-done' : ''}" aria-label="Affected screens">
      <div class="thread-subissues-head">
        <span class="thread-subissues-title">Affected screens</span>
        <span class="thread-subissues-progress ${allDone ? 'is-done' : ''}">${acceptedCount}/${children.length} resolved</span>
      </div>
      <div class="thread-subissues-list">
        ${children
          .map((ch) => {
            const chSt = getCommentStatus(ch);
            const chRes = chSt === 'resolved';
            const chCanonSid = resolveScreenId(ch.screenId) || ch.screenId;
            const chSc = (state.screens || []).find((s) => s.id === chCanonSid);
            const chScShort = String(chSc?.title || ch.screenId).split(' · ')[0];
            const chTitle = getCommentDisplayTitle(ch).text;
            const chUid = getCommentUid(ch);
            return `
              <div class="thread-subissue-row ${chRes ? 'is-done' : ''}">
                <button type="button" class="thread-subissue-jump" data-jump-comment-screen="${esc(chCanonSid)}" data-jump-comment-id="${esc(ch.id)}" title="${esc(`${chUid} · ${chScShort}: ${chTitle}`)}">
                  <span class="status-dot ${chRes ? 'ok' : chSt === 'ready_for_review' ? 'discuss' : 'changes'}"></span>
                  <span class="mono thread-subissue-uid">${esc(chUid)}</span>
                  <span class="thread-subissue-label">${esc(chScShort)} · ${esc(chTitle)}</span>
                </button>
                <button type="button" class="thread-subissue-accept ${chRes ? 'is-done' : ''}" data-toggle-resolve="${esc(ch.id)}" data-next-status="${chRes ? 'ready_for_review' : 'resolved'}" title="${chRes ? 'Return to review' : 'Accept this change'}">
                  ${chRes ? '\u2713 Accepted' : '\u2713 Accept'}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}
