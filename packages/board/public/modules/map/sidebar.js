import { esc } from '../core/dom.js';
import { ALL_STORYBOOK_VIEW } from '../core/state.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { collapseScreenEntries } from '../navigation/entries.js';
import { getSubchapterScreens } from '../navigation/screens.js';
import { icon } from '../utils/icons.js';
import { collapseStorybookComponentCards } from './storybook.js';

export function renderDesignSystemSidebarBodyHtml(storybookSubs, activeStorybookSubId, { isMap = true } = {}) {
  const sbChapter = (state.chapters || []).find((ch) => ch && isStorybookChapterId(ch.id));
  const sbTotal = Number(sbChapter?.totalStoriesCount || 0);
  const sbImported = Number(sbChapter?.importedStoriesCount || 0);
  const sbTruncatedNotice =
    sbTotal > sbImported && sbImported > 0
      ? `<div class="sb-readonly-empty mono" data-sb-truncated="1">Showing ${sbImported} of ${sbTotal} stories</div>`
      : '';
  const searchInputHtml = isMap
    ? `<input id="tree-search" class="tree-search" type="search" value="${esc(state.searchQuery)}" placeholder="Search components..." aria-label="Search components" />`
    : `<input id="focus-tree-search" class="tree-search" type="search" value="${esc(state.focusSearchQuery)}" placeholder="Search components..." aria-label="Search components" />`;
  const sidebarQuery = String(isMap ? state.searchQuery : state.focusSearchQuery).trim().toLowerCase();
  const filteredSubs = sidebarQuery
    ? storybookSubs.filter((sub) => {
        if (String(sub.title || '').toLowerCase().includes(sidebarQuery)) return true;
        return getSubchapterScreens(sub.id).some((s) =>
          `${s.title || ''} ${s.storyId || ''} ${s.id || ''}`.toLowerCase().includes(sidebarQuery)
        );
      })
    : storybookSubs;

  if (!state.tokenLabEnabled) {
    if (storybookSubs.length === 0) {
      return `
        <div class="ds-sb-groups" role="navigation" aria-label="Storybook">
          <div class="sb-readonly-empty mono">No Storybook stories attached</div>
        </div>
      `;
    }
    const allSbEntries = collapseScreenEntries(state.screens.filter((s) => isStorybookChapterId(s.chapterId)));
    const sbSubById = new Map(storybookSubs.map((s) => [s.id, s]));
    const allSbCompCount = collapseStorybookComponentCards(allSbEntries, sbSubById).length;
    const isAllSbActive =
      isMap &&
      !sidebarQuery &&
      (!state.selectedSubchapterId || state.selectedSubchapterId === ALL_STORYBOOK_VIEW || !activeStorybookSubId);
    return `
      <div class="ds-sb-groups" role="navigation" aria-label="Storybook">
        ${searchInputHtml}
        <button type="button" class="sub-btn all-map-btn ${isAllSbActive ? 'active' : ''}" data-select-sub="${ALL_STORYBOOK_VIEW}" data-tip="All components||Shows all ${allSbCompCount} UI kit components (${allSbEntries.length} stories) grouped by tier on one 2D map.">
          <span class="sub-left">${icon('map', 'ic-sm')}<span>All components</span></span>
          <span class="mono">${allSbCompCount}</span>
        </button>
        ${sbTruncatedNotice}
        ${filteredSubs
          .map((sub) => {
            const subEntries = collapseScreenEntries(getSubchapterScreens(sub.id));
            const active = !isAllSbActive && (activeStorybookSubId ? activeStorybookSubId === sub.id : state.selectedSubchapterId === sub.id);
            return `
              <button type="button" class="sub-btn ${active ? 'active' : ''}" data-select-sub="${esc(sub.id)}">
                <span class="sub-left"><span class="sub-title-text">${esc(sub.title)}</span></span>
                <span class="mono">${subEntries.length}</span>
              </button>
            `;
          })
          .join('')}
      </div>
    `;
  }
  const activeDs = state.dsSection === 'components' ? 'components' : 'tokens';
  const tokenCount = state.liveTokensCache.length;
  const sbCount = state.screens.filter((s) => isStorybookChapterId(s.chapterId)).length;
  return `
    <div class="ds-nav-list" role="navigation" aria-label="Design System">
      <button type="button" class="sub-btn ${activeDs === 'tokens' ? 'active' : ''}" data-select-ds-section="tokens" data-tip="Live CSS tokens||Inspect detected design tokens from your running app.">
        <span class="sub-left">${icon('sliders', 'ic-sm')}<span>Tokens</span></span>
        <span class="mono">${tokenCount > 0 ? tokenCount : 'Live'}</span>
      </button>
      <button type="button" class="sub-btn ${activeDs === 'components' ? 'active' : ''}" data-select-ds-section="components" data-tip="Components (Storybook)||Browse live Storybook stories alongside your app.">
        <span class="sub-left">${icon('layers', 'ic-sm')}<span>Components</span></span>
        <span class="mono">${sbCount}</span>
      </button>
    </div>
    ${
      activeDs === 'components' && storybookSubs.length > 0
        ? `<div class="ds-sb-groups">
            ${storybookSubs
              .map((sub) => {
                const subEntries = collapseScreenEntries(getSubchapterScreens(sub.id));
                const active = isMap && state.selectedSubchapterId === sub.id;
                return `
                  <button type="button" class="sub-btn ${active ? 'active' : ''}" data-select-sub="${esc(sub.id)}">
                    <span class="sub-left"><span class="sub-title-text">${esc(sub.title)}</span></span>
                    <span class="mono">${subEntries.length}</span>
                  </button>
                `;
              })
              .join('')}
          </div>`
        : ''
    }
  `;
}
