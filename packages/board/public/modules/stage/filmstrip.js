import { doesEntryMatchViewRole } from '../navigation/deep-links.js';
import { actions } from '../core/actions.js';
import { $, esc } from '../core/dom.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { renderRailScreenBadgesHtml } from '../map/badges.js';
import { collapseScreenEntries } from '../navigation/entries.js';
import { getStoryId, getSubchapterScreens } from '../navigation/screens.js';
import { icon } from '../utils/icons.js';

export function renderFilmstrip(sc) {
  const fq = state.focusSearchQuery.trim().toLowerCase();
  const matchesFocusSearch = (item) => {
    if (!fq) return true;
    const hay = `${item.id} ${item.title} ${item.route || ''} ${item.sliceId || ''} ${getStoryId(item) || ''}`.toLowerCase();
    return hay.includes(fq);
  };
  const matchesEntryFocusSearch = (entry) => {
    if (!fq) return true;
    if (String(entry.title || '').toLowerCase().includes(fq)) return true;
    return entry.members.some(matchesFocusSearch);
  };
  const focusEntryOpts = {
    activeScreenId: sc.id,
    matchPredicate: fq ? matchesFocusSearch : null,
  };

  const focusTreeHtml = state.chapters
    .filter((ch) => !isStorybookChapterId(ch.id))
    .map((ch) => {
      const isSbCh = isStorybookChapterId(ch.id);
      const chEntries = collapseScreenEntries(
        state.screens.filter((s) => s.chapterId === ch.id),
        focusEntryOpts
      );
      const filteredChEntries = fq ? chEntries.filter(matchesEntryFocusSearch) : chEntries;
      if (fq && filteredChEntries.length === 0) return '';
      const isExpanded = fq ? true : state.expandedChapters.has(ch.id);

      let bodyHtml = '';
      if (isExpanded) {
        if (!isSbCh) {
          bodyHtml = filteredChEntries
            .map((entry) => {
              const summary = entry.statusSummary;
              const isAct = entry.isActive;
              return `
                <button type="button" class="rail-screen-btn ${state.viewRole === 'all' ? '' : doesEntryMatchViewRole(entry) ? 'is-role-match' : 'is-role-dimmed'} ${isAct ? 'active' : ''}" data-select-screen="${esc(entry.targetScreen.id)}">
                  <span class="sub-left">
                    <span class="ls-square ls-${esc(summary.visualLs)}" data-tip="${esc(summary.tip)}"></span>
                    <span class="sub-title-text" data-tip="${esc(entry.title)}">${esc(entry.title)}</span>
                  </span>
                  <span class="rail-screen-right">
                    ${entry.variantBadge ? `<span class="rail-variant-pill" data-tip="Variants (${esc(entry.variantBadge)})">${esc(entry.variantBadge)}</span>` : ''}
                    ${renderRailScreenBadgesHtml(summary)}
                  </span>
                </button>
              `;
            })
            .join('');
        } else {
          const sbSubs = state.subchapters.filter((sub) => sub.chapterId === ch.id);
          bodyHtml = sbSubs
            .map((sub) => {
              const subEntries = collapseScreenEntries(getSubchapterScreens(sub.id), focusEntryOpts);
              const filteredSub = fq ? subEntries.filter(matchesEntryFocusSearch) : subEntries;
              if (fq && filteredSub.length === 0) return '';
              const subOpen = fq || state.expandedFocusSubs.has(sub.id) || sc.subchapterId === sub.id;
              return `
                <div class="subchapter-group">
                  <button type="button" class="sub-btn ${sc.subchapterId === sub.id ? 'active' : ''}" data-toggle-focus-sub="${esc(sub.id)}">
                    <span class="sub-left">
                      <span class="mono">${subOpen ? '▾' : '▸'}</span>
                      <span class="sub-title-text" data-tip="${esc(sub.title)}">${esc(sub.title)}</span>
                    </span>
                    <span class="mono">${filteredSub.length}</span>
                  </button>
                  ${
                    subOpen
                      ? `<div class="focus-sb-sub-list">
                          ${filteredSub
                            .map((entry) => {
                              const summary = entry.statusSummary;
                              const isAct = entry.isActive;
                              return `
                                <button type="button" class="rail-screen-btn ${isAct ? 'active' : ''}" data-select-screen="${esc(entry.targetScreen.id)}">
                                  <span class="sub-left">
                                    <span class="ls-square ls-${esc(summary.visualLs)}" data-tip="${esc(summary.tip)}"></span>
                                    <span class="sub-title-text" data-tip="${esc(entry.title)}">${esc(entry.title)}</span>
                                  </span>
                                  <span class="rail-screen-right">
                                    ${entry.variantBadge ? `<span class="rail-variant-pill" data-tip="Variants (${esc(entry.variantBadge)})">${esc(entry.variantBadge)}</span>` : ''}
                                    ${renderRailScreenBadgesHtml(summary)}
                                  </span>
                                </button>
                              `;
                            })
                            .join('')}
                        </div>`
                      : ''
                  }
                </div>
              `;
            })
            .join('');
        }
      }

      const approvedCount = chEntries.filter((e) => e.statusSummary?.accepted).length;
      const allApproved = chEntries.length > 0 && approvedCount === chEntries.length;
      const chCountText = fq ? `${filteredChEntries.length}/${chEntries.length}` : `${approvedCount}/${chEntries.length}`;
      const chCountTip = fq
        ? `Matching search: ${filteredChEntries.length} of ${chEntries.length} screens`
        : `Approved: ${approvedCount} of ${chEntries.length} screens`;
      return `
        <div class="chapter-group ${isExpanded ? 'is-expanded' : ''}">
          <button type="button" class="chapter-btn" data-toggle-focus-ch="${esc(ch.id)}" aria-expanded="${isExpanded ? 'true' : 'false'}" title="${esc(ch.title)}">
            <span class="chapter-title-text">${esc(ch.title)}</span>
            <span class="chapter-btn-right">
              <span class="chapter-count mono ${!fq && allApproved ? 'is-all-approved' : ''}" data-tip="${esc(chCountTip)}">${chCountText}</span>
              <span class="chapter-chevron" aria-hidden="true">${icon('chevronDown', 'ic-xs')}</span>
            </span>
          </button>
          ${isExpanded ? `<div class="sub-list">${bodyHtml}</div>` : ''}
        </div>
      `;
    })
    .join('');

  const filmHtml =
    focusTreeHtml ||
    `<div class="rail-empty">
      <span>No screens found.</span>
      <button type="button" class="btn-reset-link" data-clear-focus-search="1">Clear search</button>
    </div>`;
  return filmHtml;
}

export function bindFocusTreeSearch() {
  const fSearch = $('focus-tree-search');
  if (!fSearch) return;
  fSearch.addEventListener('input', (e) => {
    state.focusSearchQuery = e.target.value;
    actions.render(true);
    const again = $('focus-tree-search');
    if (again) {
      again.focus();
      again.setSelectionRange(again.value.length, again.value.length);
    }
  });
}
