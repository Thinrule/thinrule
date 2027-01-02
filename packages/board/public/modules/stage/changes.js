import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { formatShortClock } from '../utils/format.js';
import { icon } from '../utils/icons.js';

export function renderChangesPopover(isFree, isOwner) {
  const isOpen = state.openPopover === 'changes';
  if (isFree) {
    return `
      <div class="popover-anchor rail-popover-anchor is-top">
        <button type="button" class="btn btn-ghost btn-icon rail-icon-btn tb-changes-btn" data-open-core-preview="changes-ledger" aria-label="Changes ledger &amp; rollback (Pro)" data-tip="Changes ledger &amp; 1-click Git rollback (Pro)||Chronological history of agent UI changes with Before/After proof and rollback.">
          ${icon('history', 'ic')}
        </button>
      </div>
    `;
  }
  const count = Number(state.changeLedgerCount || (state.changeLedger || []).length || 0);
  const activeSid = state.level === 'inbox' ? state.activeScreenId : '';
  const q = String(state.changesQuery || '').trim().toLowerCase();
  let items = Array.isArray(state.changeLedger) ? [...state.changeLedger] : [];
  if (state.changesScope === 'screen' && activeSid) {
    items = items.filter((x) => x.screenId === activeSid);
  } else if (state.changesScope === 'storybook') {
    items = items.filter((x) => x.kind === 'storybook' || (Array.isArray(x.components) && x.components.length > 0));
  }
  if (q) {
    items = items.filter((x) =>
      `${x.uid || ''} ${x.title || ''} ${x.screenTitle || ''} ${x.whatChanged || ''} ${x.author || ''}`
        .toLowerCase()
        .includes(q)
    );
  }
  return `
    <div class="popover-anchor rail-popover-anchor is-top">
      <button type="button" class="btn btn-ghost btn-icon rail-icon-btn tb-changes-btn ${isOpen ? 'active' : ''}" data-toggle-popover="changes" aria-expanded="${isOpen}" aria-label="Changes ledger" data-tip="Changes ledger${count > 0 ? ` (${count})` : ''}||Chronological history of UI changes with 1-click rollback.">
        ${icon('history', 'ic')}
        ${count > 0 ? `<span class="rail-count-badge rail-changes-badge" data-i18n-skip="1">${count > 99 ? '99+' : count}</span>` : ''}
      </button>
      ${
        isOpen
          ? `<div class="board-popover board-popover-changes" role="dialog" aria-label="Changes ledger">
              <div class="changes-pop-head">
                <strong>Changes ledger</strong>
                <span class="mono" style="font-size:11px;color:var(--muted);">${items.length} shown</span>
              </div>
              <div class="changes-pop-controls">
                <input id="changes-pop-search" class="tree-search" type="search" value="${esc(state.changesQuery)}" placeholder="Search changes (CHG-1, screen, author)..." aria-label="Search changes" />
                <div class="studio-chip-wrap">
                  <button type="button" class="studio-chip ${state.changesScope === 'all' ? 'active' : ''}" data-changes-scope="all">All</button>
                  ${activeSid ? `<button type="button" class="studio-chip ${state.changesScope === 'screen' ? 'active' : ''}" data-changes-scope="screen">This screen</button>` : ''}
                  <button type="button" class="studio-chip ${state.changesScope === 'storybook' ? 'active' : ''}" data-changes-scope="storybook">Storybook</button>
                </div>
              </div>
              <div class="changes-pop-list">
                ${
                  items.length === 0
                    ? `<div class="mono" style="font-size:11.5px;color:var(--muted);padding:8px 2px;">No recorded changes yet. Agent replies and deliveries appear here automatically.</div>`
                    : items
                        .slice(0, 20)
                        .map(
                          (chg) => `
                            <div class="change-item-card">
                              <div class="change-item-head">
                                <span class="change-item-uid">${esc(chg.uid || 'CHG')}</span>
                                <span class="mono" style="color:var(--muted);">${esc(chg.screenTitle || chg.screenId || '')}</span>
                              </div>
                              <div class="change-item-title">${esc(chg.title || 'UI update')}</div>
                              ${chg.whatChanged ? `<div class="change-item-diff">${esc(chg.whatChanged.slice(0, 140))}</div>` : ''}
                              <div class="change-item-foot">
                                <span class="mono" style="font-size:10.5px;color:var(--muted);">${esc(chg.author || 'Agent')} · ${esc(formatShortClock(chg.createdAt))}</span>
                                ${
                                  chg.rolledBackBy?.commentUid
                                    ? `<span class="mono" style="font-size:10.5px;color:var(--open);">Rollback ${esc(chg.rolledBackBy.commentUid)}</span>`
                                    : isOwner
                                      ? `<button type="button" class="studio-chip" data-rollback-change="${esc(chg.id)}">Rollback</button>`
                                      : ''
                                }
                              </div>
                            </div>
                          `
                        )
                        .join('')
                }
              </div>
            </div>`
          : ''
      }
    </div>
  `;
}
