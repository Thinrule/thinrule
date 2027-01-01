import { getHardwareAudioState } from '../../hardware-audio.js';
import { actions } from '../core/actions.js';
import { esc } from '../core/dom.js';
import { ALL_PRODUCT_VIEW } from '../core/state.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { getProjectUpstreamDisplayUrl } from '../navigation/preview.js';
import { isStateAuditNagEnabled } from '../stage/audit.js';
import { renderProjectDropdownHtml } from '../stage/brand.js';
import { renderDemoCopyButton } from '../stage/demo-link.js';
import { getOwnerPendingBatchComments } from '../utils/comments.js';
import { icon } from '../utils/icons.js';
import { matchesEntryMapFilter, matchesEntrySearch } from '../utils/screen-status.js';
import { LIFECYCLES } from '../utils/status.js';
import { buildMapCanvas } from './canvas.js';
import { renderMapCards } from './cards.js';
import { renderChapterTree } from './chapter-tree.js';
import { renderMapComments } from './comments.js';
import { renderDesignSystemSidebarBodyHtml } from './sidebar.js';

export function renderMapLevel() {
  const {
    bands, nodes, effectiveIsStorybookSub, filterActive, isAllStorybookMode, CARD_W,
    effectiveStorybookSubId, mapEntryOpts, q, isStorybookSub, allEntries, productEntries,
    isDesignSystemWorld, storybookSubs, isAllProductMode, activeDsSection,
    matchedCountOnCanvas, shownCount, maxX, maxY, svgParts,
  } = buildMapCanvas();

  const { bandsHtml, cardsHtml } = renderMapCards({
    bands, nodes, effectiveIsStorybookSub, filterActive, isAllStorybookMode, CARD_W,
  });

  const { activeStorybookSubId, treeHtml } = renderChapterTree({ effectiveStorybookSubId, mapEntryOpts, filterActive, q });

  const filterUniverseEntries = isStorybookSub
    ? allEntries.filter((e) => isStorybookChapterId(e.targetScreen.chapterId))
    : productEntries;
  const searchScoped = q ? allEntries.filter(matchesEntrySearch) : filterUniverseEntries;
  const globalMatchedCount = filterUniverseEntries.filter(matchesEntryMapFilter).length;

  const mobileActionsHtml =
    state.mobileDrawer === 'actions'
      ? `
      <div class="mobile-actions-sheet" role="dialog" aria-label="Workspace actions">
        <div class="mobile-sheet-head">
          <strong>Actions</strong>
          <button type="button" class="btn btn-ghost" data-mobile-close="1" aria-label="Close">&times;</button>
        </div>
        <div class="mobile-actions-body">
          ${renderDemoCopyButton('root')}
          <button type="button" class="btn btn-primary btn-batch" data-copy-batch="1">
            ${state.batchCopied ? `${icon('check', 'ic-sm')}<span>Copied</span>` : `${icon('copy', 'ic-sm')}<span>Copy instructions${getOwnerPendingBatchComments().length > 0 ? ` (${getOwnerPendingBatchComments().length})` : ''}</span>`}
          </button>
          <button type="button" class="btn" data-toggle-chrome="1">
            ${icon(state.chrome === 'light' ? 'moon' : 'sun', 'ic-sm')}<span>${state.chrome === 'light' ? 'Dark theme' : 'Light theme'}</span>
          </button>
          <button type="button" class="btn" data-audio-toggle="1">
            ${icon(getHardwareAudioState().active ? 'volumeOn' : 'volumeOff', 'ic-sm')}<span>${getHardwareAudioState().active ? 'Mute sound' : 'Sound ON'}</span>
          </button>
          <button type="button" class="btn btn-ghost" data-logout="1">${icon('logout', 'ic-sm')}<span>Sign out (${esc(state.session?.author || 'Team')})</span></button>
        </div>
      </div>`
      : '';

  const { showMapCommentsDrawer, mapCommentsDrawerHtml } = renderMapComments();

  return `
    <div class="map-layout ${state.hideLeftRail ? 'hide-left' : ''} ${showMapCommentsDrawer ? 'has-map-comments' : ''} ${state.rightDrawerUserToggled ? 'is-user-opened' : ''}">
      ${state.mobileDrawer ? '<div class="mobile-backdrop" data-mobile-close="1"></div>' : ''}
      <aside class="chapter-rail ${state.mobileDrawer === 'nav' ? 'mobile-open' : ''}" aria-label="Screens and sections">
        <div class="mobile-project-switcher">
          ${renderProjectDropdownHtml('mobile-projects', false)}
        </div>
        <div class="sidebar-world-head">
          <div class="sidebar-world-switch" role="tablist" aria-label="Workspace view">
            <button type="button" class="sidebar-world-btn ${!isDesignSystemWorld ? 'active' : ''}" role="tab" aria-selected="${!isDesignSystemWorld}" data-switch-world="screens" data-sidebar-world="product">
              <span>Screens</span>
              <span class="sidebar-world-count">${productEntries.length}</span>
            </button>
            <button type="button" class="sidebar-world-btn ${isDesignSystemWorld ? 'active' : ''} ${state.boardEdition !== 'free' && !state.tokenLabEnabled && storybookSubs.length === 0 ? 'is-quiet' : ''}" role="tab" aria-selected="${isDesignSystemWorld}" data-switch-world="${state.tokenLabEnabled ? 'design_system' : 'storybook'}" data-sidebar-world="${state.tokenLabEnabled ? 'design_system' : 'storybook'}" data-tip="${state.boardEdition === 'free' ? 'Storybook 2D Component Map (Pro)||Auto-import up to 500 Storybook stories next to Screens in Thinrule Pro.' : 'Storybook'}">
              <span>${state.tokenLabEnabled ? 'Design System' : 'Storybook'}</span>
              ${allEntries.length - productEntries.length > 0 ? `<span class="sidebar-world-count">${allEntries.length - productEntries.length}</span>` : ''}
            </button>
          </div>
          <button type="button" class="btn btn-ghost btn-icon drawer-overlay-close" data-mobile-close="1" aria-label="Close">&times;</button>
        </div>
        ${
          isDesignSystemWorld
            ? renderDesignSystemSidebarBodyHtml(storybookSubs, activeStorybookSubId, { isMap: true })
            : `<input id="tree-search" class="tree-search" type="search" value="${esc(state.searchQuery)}" placeholder="Search screens..." aria-label="Search screens" />
              <button type="button" class="sub-btn all-map-btn ${isAllProductMode ? 'active' : ''}" data-select-sub="${ALL_PRODUCT_VIEW}" data-tip="Screen map||Shows all ${productEntries.length} screens on one canvas.">
                <span class="sub-left">${icon('map', 'ic-sm')}<span>Screen map</span></span>
                <span class="mono">${productEntries.length}</span>
              </button>
              ${treeHtml}`
        }
      </aside>
      <div class="panel-resizer is-map-left" data-resize-panel="map-left" role="separator" aria-orientation="vertical" aria-label="Resize left sidebar" title="Drag to resize (double-click to reset)"></div>
      ${mobileActionsHtml}

      <section class="map-stage-col" aria-label="Product map canvas">
        <div class="map-subbar">
          <div class="map-filters-stack">
            ${
              isDesignSystemWorld
                ? `<div class="map-filter-row">
                    <span class="mono">${
                      !state.tokenLabEnabled
                        ? 'Storybook · Components (read-only)'
                        : activeDsSection === 'tokens'
                          ? 'Design System · Tokens'
                          : 'Design System · Components'
                    }</span>
                  </div>`
                : `<div class="map-filter-row" role="group" aria-label="Filter screens by status">
                    <button type="button" class="pill ${!state.lifecycleFilter && state.mapFilter === 'all' ? 'active' : ''}" data-reset-filters="1" data-tip="All screens||Clears status filter (${searchScoped.length} total).">
                      <span>All</span><span class="filter-count">${searchScoped.length}</span>
                    </button>
                    ${LIFECYCLES.map((item) => {
                      const cnt = searchScoped.filter((e) => e.lifecycle === item.id).length;
                      const isActive = state.lifecycleFilter === item.id;
                      return `
                        <button type="button" class="ls-chip ${isActive ? 'active' : ''}" data-lifecycle-filter="${esc(item.id)}" data-tip="${esc(item.tip)}">
                          <span>${esc(item.label)}</span><span class="filter-count">${cnt}</span>
                        </button>
                      `;
                    }).join('')}
                    ${(() => {
                      if (!isStateAuditNagEnabled()) return '';
                      const missingCnt = searchScoped.filter((e) => e.targetScreen?.stateAudit?.status === 'incomplete').length;
                      if (missingCnt <= 0 && state.mapFilter !== 'missing_states') return '';
                      const isActive = state.mapFilter === 'missing_states';
                      return `
                        <button type="button" class="ls-chip is-state-gap-filter ${isActive ? 'active' : ''}" data-map-filter="${isActive ? 'all' : 'missing_states'}" data-tip="Missing UX states||Shows screens missing required states (Empty, Loading, Error, Populated).">
                          <span class="state-gap-dot" aria-hidden="true"></span>
                          <span>Missing states (${missingCnt})</span>
                        </button>
                      `;
                    })()}
                    ${
                      filterActive
                        ? `<button type="button" class="btn-reset-link" data-reset-filters="1">Reset (${globalMatchedCount})</button>`
                        : ''
                    }
                  </div>`
            }
          </div>
          <div class="map-subbar-right">
            ${
              state.boardEdition === 'free' && !isDesignSystemWorld
                ? `<div class="seg tr-map-retina-seg" role="group" aria-label="Map preview mode">
                    <button type="button" class="seg-btn active" aria-pressed="true" data-i18n-skip="1" data-tip="Live previews||Viewport-pooled live app previews in Thinrule Free.">Live</button>
                    <button type="button" class="seg-btn" data-open-core-preview="map-retina" data-tip="2x Retina Map (Pro)||Automated 2x Retina Chromium thumbnails for every screen in Thinrule Pro.">2x Retina</button>
                  </div>`
                : ''
            }
            ${
              !isDesignSystemWorld || effectiveIsStorybookSub
                ? `<span class="mono">${
                    filterActive && (isAllProductMode || isAllStorybookMode)
                      ? `${matchedCountOnCanvas} / ${shownCount}`
                      : isAllStorybookMode
                        ? `${shownCount} ${shownCount === 1 ? 'component' : 'components'}`
                        : effectiveIsStorybookSub
                          ? `${shownCount} ${shownCount === 1 ? 'story' : 'stories'}`
                          : `${shownCount} ${shownCount === 1 ? 'screen' : 'screens'}`
                  }</span>
                  <div class="seg map-subbar-zoom" role="group" aria-label="Map zoom">
                    <button type="button" class="seg-btn" data-map-zoom="out" aria-label="Zoom out" data-tip="Zoom out">&minus;</button>
                    <button type="button" id="map-zoom-label" class="seg-btn active" data-map-zoom="fit" data-tip="Reset map zoom">${Math.round(state.mapZoom * 100)}%</button>
                    <button type="button" class="seg-btn" data-map-zoom="in" aria-label="Zoom in" data-tip="Zoom in">+</button>
                  </div>`
                : ''
            }
          </div>
        </div>

        <div id="map-viewport" class="map-viewport ${isDesignSystemWorld && !effectiveIsStorybookSub ? 'is-sb-library' : ''}">
          ${
            state.tokenLabEnabled && isDesignSystemWorld && activeDsSection === 'tokens'
              ? `<div class="ds-canvas-shell">
                  ${actions.renderTokensInspectorHtml(state.liveTokensCache, { contextLabel: state.liveTokensSourceLabel || state.projectMeta?.title, inCanvas: true })}
                </div>`
              : isDesignSystemWorld && !effectiveIsStorybookSub && storybookSubs.length === 0
                ? `<div class="ds-canvas-shell">
                    <div class="tokens-empty-card">
                      <div class="tokens-empty-head">
                        ${icon('layers', 'ic')}
                        <div>
                          <strong>${state.tokenLabEnabled ? 'Live Storybook Components' : 'Storybook is optional'}</strong>
                          <p class="tokens-empty-sub">Thinrule Product Board works completely without Storybook. If your project uses Storybook, attach it anytime to browse and pin component stories:</p>
                        </div>
                      </div>
                      <code class="ds-cli-snippet">thinrule init --url ${esc(getProjectUpstreamDisplayUrl())} --storybook-url http://127.0.0.1:6006</code>
                    </div>
                  </div>`
              : `${
                  !effectiveIsStorybookSub && productEntries.length <= 1 && !filterActive
                    ? `<div class="map-onboard-strip" role="note">
                        <div class="map-onboard-text">
                          <strong>1 screen mapped so far.</strong>
                          <span>Connect your coding agent and paste Prompt 1 to discover SPA views, routes, and populate Thinrule Brain.</span>
                        </div>
                        <button type="button" class="btn btn-primary" data-copy-brain-prompt="1">
                          ${icon(state.brainPromptCopied ? 'check' : 'copy', 'ic-sm')}
                          <span>${state.brainPromptCopied ? 'Prompt copied' : 'Copy Prompt 1'}</span>
                        </button>
                      </div>`
                    : ''
                }<div class="map-canvas-shell" style="inline-size:${Math.round(maxX * state.mapZoom)}px;block-size:${Math.round(maxY * state.mapZoom)}px;">
                  <div class="map-canvas" data-base-w="${maxX}" data-base-h="${maxY}" style="inline-size:${maxX}px;block-size:${maxY}px;transform:scale(${state.mapZoom});">
                    <svg class="map-svg" width="${maxX}" height="${maxY}">${svgParts.join('')}</svg>
                    ${bandsHtml}
                    ${
                      cardsHtml ||
                      `<div class="map-empty-state">
                        <p class="mono">${effectiveIsStorybookSub ? 'No components match the selected filters.' : 'No screens match the selected filters.'}</p>
                        <button type="button" class="btn btn-primary" data-reset-filters="1">Reset filters</button>
                      </div>`
                    }
                  </div>
                </div>`
          }
        </div>
      </section>
      ${mapCommentsDrawerHtml}
    </div>
  `;
}
