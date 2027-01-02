import { applyBoardI18n } from '../../i18n.js';
import { actions } from '../core/actions.js';
import { $ } from '../core/dom.js';
import { state } from '../core/store.js';
import { bindMapPanZoom } from '../map/pan-zoom.js';
import { mountProgressiveStorybookPreviews } from '../map/previews.js';
import { renderMapLevel } from '../map/surface.js';
import { positionFloatingPinPanels } from '../pins/floating.js';
import { bindLiveOverlay } from '../pins/overlay.js';
import { flushPendingCommentScroll } from '../threads/order.js';
import { bindFocusTreeSearch } from './filmstrip.js';
import { bindIframeAutoHeight } from './iframe.js';
import { renderInboxLevel } from './inbox.js';
import { frameSession } from './lifecycle.js';
import { isTwoUpDevCompareActive, isTwoUpVariantCompareActive } from './panels.js';
import { patchLiveFrame } from './patch-frame.js';
import { patchComparisonGrid } from './patch-grid.js';
import { bindStagePinchZoom } from './pinch.js';
import { enforceSurfaceProfileInvariants } from './profile.js';
import { bindFrameResizeHandles } from './resize.js';
import { applyDesktopScale } from './scale.js';
import { bindCompareSlider } from './slider.js';
import { renderTopbar } from './topbar.js';
import { bindTwoUpCompare, detachTwoUp } from './two-up.js';
import { syncXrayStageOverlay, teardownXrayStageOverlay } from '../xray/stage-bridge.js';

let savedRailScrollTop = 0;

export function render(preserveIframe = false) {
  enforceSurfaceProfileInvariants();
  actions.resetHoveredComment();
  renderTopbar();

  const nextDrawerKey = `${state.activeScreenId || ''}:${state.drawerTab || ''}:${state.reviewScope || 'screen'}`;
  const prevDrawerEl = document.querySelector('.inbox-drawer .drawer-scroll');
  const prevDrawerScroll = prevDrawerEl ? prevDrawerEl.scrollTop : 0;
  const shouldRestoreDrawerScroll = Boolean(prevDrawerEl && nextDrawerKey === frameSession.lastRenderedDrawerKey);

  const nextTwoUp = state.level === 'inbox' && (isTwoUpVariantCompareActive() || isTwoUpDevCompareActive());
  const existingTwoUpGrid = $('compare-twoup-grid');
  if (preserveIframe && patchComparisonGrid({ existingTwoUpGrid, nextTwoUp, shouldRestoreDrawerScroll, prevDrawerScroll, nextDrawerKey })) {
    syncXrayStageOverlay(() => render(true));
    return;
  }

  if (preserveIframe && patchLiveFrame({ nextTwoUp, shouldRestoreDrawerScroll, prevDrawerScroll, nextDrawerKey })) {
    syncXrayStageOverlay(() => render(true));
    return;
  }

  const existingRail = document.querySelector('.chapter-rail');
  if (existingRail) {
    savedRailScrollTop = existingRail.scrollTop;
  }

  state.lastIframeScreenId = state.level === 'inbox' ? state.activeScreenId : null;
  $('workspace').innerHTML = state.level === 'map' ? renderMapLevel() : renderInboxLevel();
  if (state.level === 'inbox') {
    if (shouldRestoreDrawerScroll) {
      const nextDrawerScroll = document.querySelector('.inbox-drawer .drawer-scroll');
      if (nextDrawerScroll) nextDrawerScroll.scrollTop = prevDrawerScroll;
    }
    flushPendingCommentScroll();
    frameSession.lastRenderedDrawerKey = nextDrawerKey;
  } else {
    frameSession.lastRenderedDrawerKey = '';
  }

  if (state.level === 'map') {
    const rail = document.querySelector('.chapter-rail');
    const toggledChId = frameSession.lastToggledChapterId;
    frameSession.lastToggledChapterId = null;
    if (rail) {
      rail.scrollTop = savedRailScrollTop;
      if (!state.searchQuery.trim()) {
        const activeSub = rail.querySelector('.sub-btn.active');
        const activeSubMeta = state.subchapters.find((s) => s.id === state.selectedSubchapterId);
        const targetEl = toggledChId
          ? rail.querySelector(`.chapter-btn[data-toggle-ch="${CSS.escape(toggledChId)}"]`)
          : activeSub ||
            (activeSubMeta
              ? rail.querySelector(`.chapter-btn[data-toggle-ch="${CSS.escape(activeSubMeta.chapterId)}"]`)
              : null);
        if (targetEl) {
          const railRect = rail.getBoundingClientRect();
          const targetRect = targetEl.getBoundingClientRect();
          if (targetRect.top < railRect.top || targetRect.bottom > railRect.bottom) {
            targetEl.scrollIntoView({ block: 'nearest' });
          }
          savedRailScrollTop = rail.scrollTop;
        }
      }
    }
    if (frameSession.iframeWatchCleanup) {
      frameSession.iframeWatchCleanup();
      frameSession.iframeWatchCleanup = null;
    }
    detachTwoUp();
    teardownXrayStageOverlay();
    bindMapPanZoom();
    mountProgressiveStorybookPreviews();
    const searchEl = $('tree-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        render(false);
        const again = $('tree-search');
        if (again) {
          again.focus();
          again.setSelectionRange(again.value.length, again.value.length);
        }
      });
    }
  } else {
    bindFocusTreeSearch();
    if ($('compare-twoup-grid')) {
      if (frameSession.iframeWatchCleanup) {
        frameSession.iframeWatchCleanup();
        frameSession.iframeWatchCleanup = null;
      }
      bindTwoUpCompare();
    } else {
      detachTwoUp();
      bindIframeAutoHeight();
      applyDesktopScale();
      bindLiveOverlay();
      bindFrameResizeHandles();
      bindCompareSlider();
      bindStagePinchZoom();
      positionFloatingPinPanels();
      requestAnimationFrame(positionFloatingPinPanels);
    }
    const activeRailItem = document.querySelector('.inbox-filmstrip .rail-screen-btn.active');
    if (activeRailItem) {
      activeRailItem.scrollIntoView({ block: 'nearest' });
    }
    syncXrayStageOverlay(() => render(true));
  }
  if (state.locale && state.locale !== 'en') {
    applyBoardI18n(document.body, state.locale);
  }
}
