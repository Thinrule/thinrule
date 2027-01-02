import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { resolveScreenId } from '../navigation/screens.js';
import { getCommentUid } from '../utils/status.js';

export function getChangeDisplayTitle(item) {
  if (!item) return 'UI change';
  const raw = String(item.title || '').replace(/\s+/g, ' ').trim();
  if (raw && raw.toLowerCase() !== 'ui change' && raw.toLowerCase() !== 'ui update') {
    return raw;
  }
  const fallback = String(item.whatChanged || item.where || item.screenTitle || '')
    .replace(/[*_`#>]+/g, ' ')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .find(Boolean);
  return fallback ? fallback.slice(0, 96) : raw || 'UI change';
}

export function getLinkedChangesForComment(c) {
  if (!c) return [];
  const ledger = Array.isArray(state.changeLedger) ? state.changeLedger : [];
  const cuid = getCommentUid(c).toUpperCase();
  const out = [];
  const seen = new Set();
  for (const item of ledger) {
    if (!item || seen.has(item.id)) continue;
    const isPrimary =
      item.commentId === c.id ||
      (item.commentUid && String(item.commentUid).toUpperCase() === cuid);
    const isManual =
      (Array.isArray(item.linkedCommentIds) && item.linkedCommentIds.includes(c.id)) ||
      (Array.isArray(item.linkedCommentUids) &&
        item.linkedCommentUids.some((u) => String(u).toUpperCase() === cuid));
    if (isPrimary || isManual) {
      seen.add(item.id);
      out.push({ item, isPrimary });
    }
  }
  return out;
}

function renderPickerHtml(c, linked) {
  const linkedIds = new Set(linked.map((x) => x.item.id));
  const cSid = resolveScreenId(c.screenId) || c.screenId;
  const allLedger = Array.isArray(state.changeLedger) ? state.changeLedger : [];
  const available = allLedger.filter((x) => x && !linkedIds.has(x.id));
  available.sort((a, b) => {
    const aSame = (resolveScreenId(a.screenId) || a.screenId) === cSid ? 0 : 1;
    const bSame = (resolveScreenId(b.screenId) || b.screenId) === cSid ? 0 : 1;
    return aSame - bSame;
  });
  return available.length > 0
    ? `<div class="thread-link-change-picker">
        ${available
          .slice(0, 20)
          .map((chg) => {
            const shortSc = String(chg.screenTitle || chg.screenId || '').split(' · ')[0];
            return `<button type="button" class="thread-link-change-option" data-link-change-id="${esc(chg.id)}" data-link-comment-id="${esc(c.id)}" ${state.linkingChangeBusy ? 'disabled' : ''}>
              <span class="thread-linked-change-uid mono">${esc(chg.uid || 'CHG')}</span>
              <span class="thread-link-change-option-title">${esc(getChangeDisplayTitle(chg))}</span>
              <span class="thread-link-change-option-screen">${esc(shortSc)}</span>
            </button>`;
          })
          .join('')}
      </div>`
    : `<div class="thread-linked-changes-empty">All recorded changes are already linked.</div>`;
}

function renderLinkedListHtml(c, linked, isOwner) {
  return `<div class="thread-linked-changes-list">
    ${linked
      .map(({ item, isPrimary }) => {
        const comps = Array.isArray(item.components) ? item.components.slice(0, 3) : [];
        const hasCompare = Boolean(item.beforeShotUrl && item.afterShotUrl);
        return `<div class="thread-linked-change-row">
          <button type="button" class="thread-linked-change-main" data-open-linked-change="${esc(item.uid || item.id)}" data-open-linked-change-comment="${esc(c.id)}" data-tip="Open ${esc(item.uid || 'change')} in Changes history">
            <span class="thread-linked-change-top">
              <span class="thread-linked-change-uid mono">${esc(item.uid || 'CHG')}</span>
              <span class="thread-linked-change-label">${esc(getChangeDisplayTitle(item))}</span>
            </span>
            ${comps.length > 0 ? `<span class="thread-linked-change-comps">${comps.map((cn) => `<span class="thread-linked-change-comp">${esc(cn)}</span>`).join('')}</span>` : ''}
          </button>
          <span class="thread-linked-change-actions">
            ${hasCompare ? `<button type="button" class="thread-linked-change-icon-btn" data-compare-change-id="${esc(item.id)}" data-tip="Compare Before / After for ${esc(item.uid || 'change')}">\u21C4</button>` : ''}
            <button type="button" class="thread-linked-change-icon-btn" data-open-linked-change="${esc(item.uid || item.id)}" data-open-linked-change-comment="${esc(c.id)}" data-tip="Jump to ${esc(item.uid || 'change')} in Changes">\u2197</button>
            ${!isPrimary && isOwner ? `<button type="button" class="thread-linked-change-icon-btn" data-unlink-change-id="${esc(item.id)}" data-unlink-comment-id="${esc(c.id)}" data-tip="Unlink change">&times;</button>` : ''}
          </span>
        </div>`;
      })
      .join('')}
  </div>`;
}

export function renderThreadMetaStripHtml(c, { isRes = false, routeLabel = '', showRouteAction = false } = {}) {
  const showChanges = state.boardEdition !== 'free';
  const linked = showChanges ? getLinkedChangesForComment(c) : [];
  const hasChangesRow = showChanges && (linked.length > 0 || isRes);
  const hasRoute = Boolean(routeLabel);
  if (!hasRoute && !hasChangesRow) return '';

  const isOwner = state.session?.role === 'owner';
  const pickerOpen = hasChangesRow && isOwner && state.linkingChangeCommentId === c.id;
  const listOpen = hasChangesRow && linked.length > 0 && Boolean(state.expandedChangesCommentIds?.has?.(c.id));

  return `
    <div class="thread-meta-strip">
      <div class="thread-meta-strip-row">
        ${
          hasRoute
            ? `<button type="button" class="thread-route-note thread-meta-chip" data-focus-comment="${esc(c.id)}" title="${esc(routeLabel)}">
                <span class="thread-route-label">${esc(routeLabel)}</span>
                ${showRouteAction ? `<span class="thread-route-go">${hasChangesRow ? '\u2197' : 'Show \u2197'}</span>` : ''}
              </button>`
            : ''
        }
        ${
          hasChangesRow
            ? `<span class="thread-meta-changes-wrap">
                ${
                  linked.length > 0
                    ? `<button type="button" class="thread-meta-changes-toggle ${listOpen ? 'is-open' : ''}" data-toggle-linked-changes="${esc(c.id)}" aria-expanded="${listOpen ? 'true' : 'false'}" title="Changes history" aria-label="Changes history">
                        ${hasRoute ? '' : '<span>Changes history</span>'}
                        <span class="thread-linked-changes-count mono">${esc(linked[0].item.uid || String(linked.length))}${linked.length > 1 ? ` +${linked.length - 1}` : ''}</span>
                        <span class="thread-meta-caret" aria-hidden="true">${listOpen ? '\u25B4' : '\u25BE'}</span>
                      </button>`
                    : `<span class="thread-meta-changes-label">Changes history</span>`
                }
                ${
                  isOwner
                    ? `<button type="button" class="thread-link-change-add-btn ${pickerOpen ? 'active' : ''}" data-toggle-link-change="${esc(c.id)}" data-tip="Attach additional affected changes from Changes history">${pickerOpen ? 'Done' : '+ Link'}</button>`
                    : ''
                }
              </span>`
            : ''
        }
      </div>
      ${pickerOpen ? renderPickerHtml(c, linked) : ''}
      ${listOpen ? renderLinkedListHtml(c, linked, isOwner) : ''}
    </div>
  `;
}

export function renderThreadLinkedChangesHtml(c, isRes) {
  return renderThreadMetaStripHtml(c, { isRes });
}
