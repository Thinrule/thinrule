import { esc } from '../core/dom.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { collapseScreenEntries } from '../navigation/entries.js';
import { getSubchapterScreens } from '../navigation/screens.js';
import { icon } from '../utils/icons.js';
import { formatSubchapterLifecycleTitle, getSubchapterSummaryLifecycle, matchesEntryMapFilter } from '../utils/screen-status.js';
import { lsTip } from '../utils/status.js';

export function renderChapterTree({ effectiveStorybookSubId, mapEntryOpts, filterActive, q }) {
  const activeStorybookSubId = effectiveStorybookSubId;
  const visibleChaptersForSidebar = state.chapters.filter((ch) => !isStorybookChapterId(ch.id));
  const treeChaptersHtml = visibleChaptersForSidebar
    .map((ch) => {
      const isSbChapter = isStorybookChapterId(ch.id);
      const subs = state.subchapters.filter((s) => s.chapterId === ch.id);
      const chEntries = collapseScreenEntries(
        state.screens.filter((s) => s.chapterId === ch.id),
        mapEntryOpts
      );
      const chMatched = filterActive ? chEntries.filter(matchesEntryMapFilter) : chEntries;
      if (filterActive && chMatched.length === 0) return '';
      const expanded = (q && !isSbChapter) || (filterActive && !isSbChapter) ? true : state.expandedChapters.has(ch.id);

      let childrenHtml = '';
      if (expanded) {
        if (!isSbChapter) {
          const listToShow = filterActive ? chMatched : chEntries;
          childrenHtml = listToShow
            .map((entry) => {
              const sc = entry.targetScreen;
              const ls = entry.lifecycle;
              const pins = entry.openPins;
              return `
                <button type="button" class="rail-screen-btn" data-open-inbox="${esc(sc.id)}">
                  <span class="sub-left">
                    <span class="ls-square ls-${esc(ls)}" data-tip="${esc(lsTip(ls))}"></span>
                    <span class="sub-title-text" title="${esc(entry.title)}">${esc(entry.title)}</span>
                  </span>
                  <span class="rail-screen-right">
                    ${entry.variantBadge ? `<span class="rail-variant-pill" data-tip="Variants (${esc(entry.variantBadge)})">${esc(entry.variantBadge)}</span>` : ''}
                    ${pins > 0 ? `<span class="badge-pin ls-${esc(ls)}" data-tip="${pins} active ${pins === 1 ? 'thread' : 'threads'}">${pins}</span>` : ''}
                  </span>
                </button>
              `;
            })
            .join('');
        } else {
          childrenHtml = subs
            .map((sub) => {
              const subEntries = collapseScreenEntries(getSubchapterScreens(sub.id), mapEntryOpts);
              const subMatched = filterActive ? subEntries.filter(matchesEntryMapFilter) : subEntries;
              if (filterActive && subMatched.length === 0) return '';
              const subScreensForSummary = (filterActive ? subMatched : subEntries).flatMap((e) => e.members);
              const subLs = getSubchapterSummaryLifecycle(subScreensForSummary);
              const subLsTitle = formatSubchapterLifecycleTitle(subScreensForSummary);
              const active = !q && state.selectedSubchapterId === sub.id;
              return `
                <button type="button" class="sub-btn ${active ? 'active' : ''}" data-select-sub="${esc(sub.id)}">
                  <span class="sub-left">
                    <span class="ls-square ls-${esc(subLs)}" data-tip="${esc(subLsTitle)}"></span>
                    <span class="sub-title-text">${esc(sub.title)}</span>
                  </span>
                  <span class="mono">${filterActive ? `${subMatched.length}/${subEntries.length}` : `${subEntries.length}`}</span>
                </button>
              `;
            })
            .join('');
        }
      }

      const approvedCount = chEntries.filter((e) => e.statusSummary?.accepted).length;
      const allApproved = chEntries.length > 0 && approvedCount === chEntries.length;
      const chCountText = filterActive ? `${chMatched.length}/${chEntries.length}` : `${approvedCount}/${chEntries.length}`;
      const chCountTip = filterActive
        ? `Matching filter: ${chMatched.length} of ${chEntries.length} screens`
        : `Approved: ${approvedCount} of ${chEntries.length} screens`;
      return `
        <div class="chapter-group ${expanded ? 'is-expanded' : ''}">
          <button type="button" class="chapter-btn" data-toggle-ch="${esc(ch.id)}" aria-expanded="${expanded ? 'true' : 'false'}" title="${esc(ch.title)}">
            <span class="chapter-title-text">${esc(ch.title)}</span>
            <span class="chapter-btn-right">
              <span class="chapter-count mono ${!filterActive && allApproved ? 'is-all-approved' : ''}" data-tip="${esc(chCountTip)}">${chCountText}</span>
              <span class="chapter-chevron" aria-hidden="true">${icon('chevronDown', 'ic-xs')}</span>
            </span>
          </button>
          ${expanded ? `<div class="sub-list">${childrenHtml}</div>` : ''}
        </div>
      `;
    })
    .join('');

  const treeHtml =
    treeChaptersHtml ||
    `<div class="rail-empty">
      <span>No screens match your filters.</span>
      <button type="button" class="btn-reset-link" data-reset-filters="1">Reset filters</button>
    </div>`;
  return { activeStorybookSubId, treeHtml };
}
