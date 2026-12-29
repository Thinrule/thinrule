import { sanitizeDevPreviewUrl } from '../../dev-parity.js';
import { esc } from '../core/dom.js';
import { ALL_PRODUCT_VIEW } from '../core/state.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { renderDesignSystemSidebarBodyHtml } from '../map/sidebar.js';
import { findScreenForAppRoute } from '../navigation/deep-links.js';
import {
  getActiveVariantComparePair, getEffectiveStageMode, getNavigationSequence,
  getScreenVariants,
} from '../navigation/entries.js';
import { getReviewQueueComments } from '../navigation/map.js';
import {
  getActiveLiveSource, getActivePreset, getScreen, getScreenPresets, getStoryId,
  getSubchapterScreens, hasAppPreviewFor, hasStorybookFor,
} from '../navigation/screens.js';
import { renderPinMarkers } from '../pins/markers.js';
import { renderPinPopover } from '../pins/popover.js';
import { renderPinComposer } from '../threads/composer.js';
import { renderThreadDrawer } from '../threads/drawer.js';
import { getScreenThreadScope } from '../threads/scope.js';
import { renderThreadSidebar } from '../threads/sidebar.js';
import { icon } from '../utils/icons.js';
import { getPresetApprovalStats, getPresetVerdict, getVerdict } from '../utils/screen-status.js';
import { VERDICTS } from '../utils/status.js';
import { isDesktop1440Screen } from '../utils/viewport.js';
import { renderProjectDropdownHtml } from './brand.js';
import { renderCanvasDock } from './canvas-dock.js';
import { renderComparisonGrid } from './compare-grid.js';
import { renderCompareOverlays } from './compare-overlay.js';
import { getCompareSources } from './compare-sources.js';
import { renderFilmstrip } from './filmstrip.js';
import { renderStageFrame } from './frame.js';
import { renderMobileActions } from './mobile.js';
import { isDevCompareActiveFor } from './panels.js';
import { renderStagePreview } from './preview.js';
import { renderRouteBar } from './route-bar.js';

export function renderInboxLevel() {
  const sc = getScreen(state.activeScreenId);
  const subScreens = getSubchapterScreens(sc.subchapterId);
  const presets = getScreenPresets(sc);
  const activePreset = getActivePreset(sc);
  const {
    archiveComments, liveComments, filterByCmtStatus, visibleLiveComments,
    resolvedHereCount, liveVisibleCount,
  } = getScreenThreadScope(sc);

  const storyId = getStoryId(sc);
  const hasAppPreview = hasAppPreviewFor(sc);
  const hasLiveStory = hasStorybookFor(sc);
  const liveAvailable = hasAppPreview || hasLiveStory;
  const hasShot = Boolean(sc.shotUrl);
  const effectiveStage = getEffectiveStageMode(sc);
  const activeLiveSource = getActiveLiveSource(sc) || 'storybook';
  const slice = state.sliceDependencies[sc.sliceId] || null;

  const filmHtml = renderFilmstrip(sc);

  const isDesktop1440 = isDesktop1440Screen(sc, effectiveStage, activeLiveSource);
  const frameWidthStyle = isDesktop1440
    ? 'inline-size:100%;max-inline-size:1440px;'
    : state.screenZoom === 'fit'
      ? 'inline-size:100%;max-inline-size:1440px;'
      : `inline-size:${Math.round(1440 * state.screenZoom)}px;max-inline-size:none;`;

  const {
    showPins, visibleStageComments, stageComments, expectedAppRoute, isAllScope,
    visualActiveCommentId, hasRouteDrift, currentLiveAppRoute, hasVisualActivePin,
    pinsHtml,
  } = renderPinMarkers({
    archiveComments, liveComments, sc, effectiveStage, activeLiveSource, isDesktop1440,
  });

  const inlinePopoverHtml = renderPinPopover({ showPins, visibleStageComments, stageComments });

  const { composerPreviewHtml, composerCardHtml } = renderPinComposer(expectedAppRoute);

  const screenVariants = getScreenVariants(sc);
  const hasVariantGroup = screenVariants.length >= 2;
  const activeVariantPair = effectiveStage === 'live' ? getActiveVariantComparePair(sc) : null;
  const isVariantCompareActive = Boolean(activeVariantPair);
  const compareSources = effectiveStage === 'live' ? getCompareSources(sc, activePreset, liveComments) : [];
  const activeCompareSource =
    compareSources.find((s) => s.id === state.compareSourceId) || compareSources[0] || null;
  const canCompare = state.boardEdition !== 'free' && effectiveStage === 'live' && (hasVariantGroup || compareSources.length > 0);
  const isCompareActive = Boolean(
    state.boardEdition !== 'free' && state.compareMode && !state.devCompareMode && effectiveStage === 'live' && (isVariantCompareActive || activeCompareSource)
  );
  const isDevCompareActive = Boolean(state.boardEdition !== 'free' && isDevCompareActiveFor(sc) && effectiveStage === 'live');
  const isTwoUpActive = Boolean(
    (isCompareActive && isVariantCompareActive && state.compareLayout !== 'swipe') ||
    (isDevCompareActive && state.devCompareLayout !== 'swipe')
  );
  const isSwipeCompareActive = Boolean(
    (isCompareActive && !isTwoUpActive) || (isDevCompareActive && state.devCompareLayout === 'swipe')
  );
  const isDevSwipeActive = Boolean(isSwipeCompareActive && isDevCompareActive);
  const hasDevParityUi = Boolean(
    state.boardEdition !== 'free' &&
      effectiveStage === 'live' &&
      (state.devPreviewAvailable || sanitizeDevPreviewUrl(sc.devAppUrl || '', state.devParity?.devTarget?.baseUrl || '') || sc.defaultDevScope)
  );

  const stageBodyHtml = renderStageFrame({
    activePreset, storyId, sc, hasAppPreview, activeLiveSource, isSwipeCompareActive,
    activeVariantPair, screenVariants, effectiveStage,
  });

  const { allBoardLiveCount, cmtCounts, visibleAllLiveComments, drawerBody } = renderThreadDrawer({
    filterByCmtStatus, isAllScope, liveComments, hasDevParityUi, sc, isDevCompareActive,
    visibleLiveComments, resolvedHereCount, effectiveStage, activeLiveSource,
    visualActiveCommentId,
  });

  const inboxClasses = [
    'inbox-layout',
    state.showDockHotkeys ? 'show-dock-hotkeys' : '',
    state.hideLeftRail ? 'hide-left' : '',
    state.hideRightDrawer ? 'hide-right' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const { focusProductEntryCount, mobileZoomLabel, mobileActionsSheetHtml } = renderMobileActions(sc);

  const desktopZoomLabel = state.screenZoom === 'fit' ? 'Fit' : `${Math.round(Number(state.screenZoom) * 100)}%`;
  const isFullCanvas = state.hideLeftRail && state.hideRightDrawer;
  const navSeq = getNavigationSequence(sc);
  const navIdx = navSeq.findIndex((s) => s.id === sc.id);
  const prevScreen = navIdx > 0 ? navSeq[navIdx - 1] : null;
  const nextScreen = navIdx >= 0 && navIdx < navSeq.length - 1 ? navSeq[navIdx + 1] : null;
  const dockVerdict = activePreset ? getPresetVerdict(sc, activePreset.id) : getVerdict(sc.id);
  const dockVerdictObj = VERDICTS.find((item) => item.id === dockVerdict) || null;
  const dockPresetStats = getPresetApprovalStats(sc);
  const driftMatchedScreen = hasRouteDrift ? findScreenForAppRoute(currentLiveAppRoute, sc.id) : null;
  const lastUndo = state.undoStack.length > 0 ? state.undoStack[state.undoStack.length - 1] : null;
  const comparePosClamped = Math.max(0, Math.min(100, Number.isFinite(Number(state.comparePos)) ? Number(state.comparePos) : 50));
  const compareKnobYClamped = Math.max(6, Math.min(94, Number.isFinite(Number(state.compareKnobY)) ? Number(state.compareKnobY) : 50));

  const twoUpGridHtml = renderComparisonGrid({
    isTwoUpActive, isDevCompareActive, sc, activePreset, screenVariants,
    activeVariantPair,
  });

  const { snapshotCompareBarHtml, devSwipeHeadHtml, compareOverlayHtml } = renderCompareOverlays({
    isDevSwipeActive, comparePosClamped, isSwipeCompareActive, isDevCompareActive, sc,
    activePreset, compareKnobYClamped, isVariantCompareActive, screenVariants,
    activeVariantPair, activeCompareSource, compareSources,
  });

  const inboxStorybookSubs = state.subchapters.filter((s) => isStorybookChapterId(s.chapterId));
  const inboxStorybookCount = state.screens.filter((s) => isStorybookChapterId(s.chapterId)).length;
  const isInboxDsWorld = state.sidebarWorld === 'design_system';
  const showPresetsInRouteBar = Boolean(!hasRouteDrift && effectiveStage === 'live' && (presets.length > 0 || activeLiveSource === 'app'));
  const reviewQueue = getReviewQueueComments();
  const queueCurIdx = reviewQueue.findIndex((item) => item.id === state.activeCommentId);
  const nextQueueItem =
    reviewQueue.length > 0
      ? reviewQueue[(queueCurIdx >= 0 ? queueCurIdx + 1 : 0) % reviewQueue.length]
      : null;
  const prevQueueItem =
    reviewQueue.length > 1
      ? reviewQueue[(queueCurIdx >= 0 ? queueCurIdx - 1 + reviewQueue.length : reviewQueue.length - 1) % reviewQueue.length]
      : null;

  const finalInboxClasses = `${inboxClasses}${isCompareActive ? ' is-comparing' : ''}`;
  return `
    <div class="${finalInboxClasses}">
      ${state.mobileDrawer ? '<div class="mobile-backdrop" data-mobile-close="1"></div>' : ''}
      <aside class="inbox-filmstrip ${state.mobileDrawer === 'nav' ? 'mobile-open' : ''}" aria-label="Workspace navigation">
        <div class="mobile-project-switcher">
          ${renderProjectDropdownHtml('mobile-focus-projects', true)}
        </div>
        <div class="film-head">
          <div class="sidebar-world-head">
            <div class="sidebar-world-switch" role="tablist" aria-label="Workspace view">
              <button type="button" class="sidebar-world-btn ${!isInboxDsWorld ? 'active' : ''}" role="tab" aria-selected="${!isInboxDsWorld}" data-switch-world="screens">
                <span>Screens</span>
                <span class="sidebar-world-count">${focusProductEntryCount}</span>
              </button>
              <button type="button" class="sidebar-world-btn ${isInboxDsWorld ? 'active' : ''} ${state.boardEdition !== 'free' && !state.tokenLabEnabled && inboxStorybookSubs.length === 0 ? 'is-quiet' : ''}" role="tab" aria-selected="${isInboxDsWorld}" data-sidebar-world="storybook" data-switch-world="${state.tokenLabEnabled ? 'design_system' : 'storybook'}" data-tip="${state.boardEdition === 'free' ? 'Storybook 2D Component Map (Pro)||Auto-import up to 500 Storybook stories next to Screens in Thinrule Pro.' : 'Storybook'}">
                <span>${state.tokenLabEnabled ? 'Design System' : 'Storybook'}</span>
                ${inboxStorybookCount > 0 ? `<span class="sidebar-world-count">${inboxStorybookCount}</span>` : ''}
              </button>
            </div>
            <button type="button" class="btn btn-ghost btn-icon drawer-overlay-close" data-mobile-close="1" aria-label="Close">&times;</button>
          </div>
          ${
            !isInboxDsWorld
              ? `<input id="focus-tree-search" class="tree-search" type="search" value="${esc(state.focusSearchQuery)}" placeholder="Search screens..." aria-label="Search screens" />
                 <button type="button" class="sub-btn all-map-btn" data-back-map-sub="${ALL_PRODUCT_VIEW}" data-tip="Open screen map">
                   <span class="sub-left">${icon('map', 'ic-sm')}<span>Screen map</span></span>
                   <span class="mono">${focusProductEntryCount}</span>
                 </button>`
              : ''
          }
        </div>
        <div class="film-list">
          ${
            isInboxDsWorld
              ? renderDesignSystemSidebarBodyHtml(inboxStorybookSubs, null, { isMap: false })
              : filmHtml
          }
        </div>
      </aside>

      <section class="inbox-center" aria-label="Screen preview">
        ${renderRouteBar({
          compareSources,
          screenVariants, sc, activeVariantPair, isVariantCompareActive, isTwoUpActive,
          showPresetsInRouteBar, snapshotCompareBarHtml, hasDevParityUi,
          isDevCompareActive, hasRouteDrift, currentLiveAppRoute, effectiveStage,
          presets, activePreset, activeLiveSource, driftMatchedScreen, expectedAppRoute,
          hasAppPreview, hasLiveStory,
        })}

        ${renderStagePreview({
          effectiveStage, isCompareActive, isTwoUpActive, twoUpGridHtml,
          isDevSwipeActive, devSwipeHeadHtml, isDesktop1440, isSwipeCompareActive,
          frameWidthStyle, stageBodyHtml, compareOverlayHtml, hasVisualActivePin,
          pinsHtml, composerPreviewHtml, liveComments, isVariantCompareActive,
        })}

        ${renderCanvasDock({
          prevScreen, nextScreen, isTwoUpActive, isCompareActive, effectiveStage,
          desktopZoomLabel, lastUndo, sc, isFullCanvas, mobileZoomLabel,
        })}

      </section>

      ${renderThreadSidebar({
        hasDevParityUi, liveVisibleCount, sc, isAllScope, allBoardLiveCount, cmtCounts,
        visualActiveCommentId, visibleLiveComments, visibleAllLiveComments, drawerBody,
        nextQueueItem, reviewQueue, mobileActionsSheetHtml,
        inlinePopoverHtml, composerCardHtml,
      })}

  `;
}
