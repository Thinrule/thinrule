import { ALL_PRODUCT_VIEW, ALL_STORYBOOK_VIEW } from '../../core/state.js';
import { isStorybookChapterId, state } from '../../core/store.js';
import { getNavigationSequence } from '../../navigation/entries.js';
import { syncUrl } from '../../navigation/history.js';
import { backToMap } from '../../navigation/map.js';
import { getScreen } from '../../navigation/screens.js';
import { frameSession } from '../../stage/lifecycle.js';
import { openInbox } from '../../stage/open.js';
import { toggleLeftPanel, toggleRightPanel } from '../../stage/panels.js';
import { render } from '../../stage/render.js';
import { approveAndAdvance } from '../../threads/resolve.js';
import { runUndo } from '../../threads/undo.js';
import { refreshLiveTokensFromStage } from '../../tokens/lazy.js';
import { isMobileViewport } from '../../utils/viewport.js';
import { openCoreShowcaseDialog } from '../modals.js';

export async function clickNavigation(e, t, next) {
  const chBtn = t.closest('[data-toggle-ch]');
  if (chBtn) {
    const id = chBtn.dataset.toggleCh;
    if (state.expandedChapters.has(id)) state.expandedChapters.delete(id);
    else state.expandedChapters.add(id);
    frameSession.lastToggledChapterId = id;
    render(false);
    return;
  }

  const mobDrawerBtn = t.closest('[data-mobile-drawer]');
  if (mobDrawerBtn) {
    const targetDrawer = mobDrawerBtn.dataset.mobileDrawer;
    state.mobileDrawer = state.mobileDrawer === targetDrawer ? null : targetDrawer;
    render(true);
    return;
  }

  if (t.closest('[data-mobile-close]')) {
    state.mobileDrawer = null;
    render(true);
    return;
  }

  const worldBtn = t.closest('[data-switch-world]');
  if (worldBtn) {
    const world = worldBtn.dataset.switchWorld;
    if (state.boardEdition === 'free' && (world === 'storybook' || world === 'design_system')) {
      state.openPopover = null;
      state.mobileDrawer = null;
      await openCoreShowcaseDialog('storybook-map');
      return;
    }
    state.searchQuery = '';
    if (world === 'design_system' || world === 'storybook') {
      state.sidebarWorld = 'design_system';
      if (world === 'storybook' || !state.tokenLabEnabled) state.dsSection = 'components';
      if (state.level === 'inbox') {
        if (state.tokenLabEnabled && state.dsSection === 'tokens') {
          state.drawerTab = 'tokens';
          state.hideRightDrawer = false;
          refreshLiveTokensFromStage();
          render(true);
          return;
        }
        const hasSb = state.subchapters.some((s) => isStorybookChapterId(s.chapterId));
        backToMap(hasSb ? ALL_STORYBOOK_VIEW : null, true);
        return;
      }
      const hasSb = state.subchapters.some((s) => isStorybookChapterId(s.chapterId));
      if (state.dsSection === 'components' && hasSb) {
        state.selectedSubchapterId = ALL_STORYBOOK_VIEW;
        state.lastMapSubchapterId = ALL_STORYBOOK_VIEW;
      }
    } else {
      state.sidebarWorld = 'screens';
      state.selectedSubchapterId = ALL_PRODUCT_VIEW;
      state.lastMapSubchapterId = ALL_PRODUCT_VIEW;
    }
    state.mobileDrawer = null;
    if (state.level === 'map') syncUrl(true);
    render(state.level === 'inbox');
    return;
  }

  const subBtn = t.closest('[data-select-sub]');
  if (subBtn) {
    state.searchQuery = '';
    state.mobileDrawer = null;
    if (state.level === 'inbox') {
      backToMap(subBtn.dataset.selectSub, true);
      return;
    }
    state.selectedSubchapterId = subBtn.dataset.selectSub;
    state.lastMapSubchapterId = state.selectedSubchapterId;
    if (state.selectedSubchapterId === ALL_STORYBOOK_VIEW) {
      state.sidebarWorld = 'design_system';
    } else if (state.selectedSubchapterId === ALL_PRODUCT_VIEW) {
      state.sidebarWorld = 'screens';
    } else {
      const subObj = state.subchapters.find((s) => s.id === state.selectedSubchapterId);
      if (subObj) {
        state.sidebarWorld = isStorybookChapterId(subObj.chapterId) ? 'design_system' : 'screens';
      }
    }
    syncUrl(true);
    render(false);
    return;
  }

  const toggleFocusCh = t.closest('[data-toggle-focus-ch]');
  if (toggleFocusCh) {
    const id = toggleFocusCh.dataset.toggleFocusCh;
    if (state.expandedChapters.has(id)) state.expandedChapters.delete(id);
    else state.expandedChapters.add(id);
    render(true);
    return;
  }

  const toggleFocusSub = t.closest('[data-toggle-focus-sub]');
  if (toggleFocusSub) {
    const id = toggleFocusSub.dataset.toggleFocusSub;
    if (state.expandedFocusSubs.has(id)) state.expandedFocusSubs.delete(id);
    else state.expandedFocusSubs.add(id);
    render(true);
    return;
  }

  if (t.closest('[data-clear-focus-search]')) {
    state.focusSearchQuery = '';
    render(true);
    return;
  }

  const backMapSub = t.closest('[data-back-map-sub]');
  if (backMapSub) {
    state.mobileDrawer = null;
    const subId = backMapSub.dataset.backMapSub;
    const subObj = state.subchapters.find((s) => s.id === subId);
    state.sidebarWorld = subObj && isStorybookChapterId(subObj.chapterId) ? 'design_system' : 'screens';
    backToMap(subId, true);
    return;
  }

  const navScreenBtn = t.closest('[data-nav-screen]');
  if (navScreenBtn) {
    const sc = getScreen(state.activeScreenId);
    const seq = getNavigationSequence(sc);
    const idx = seq.findIndex((s) => s.id === sc.id);
    const dir = navScreenBtn.dataset.navScreen === 'prev' ? -1 : 1;
    const target = seq[idx + dir];
    if (target) openInbox(target.id, true);
    return;
  }

  if (t.closest('[data-approve-advance]')) {
    await approveAndAdvance();
    return;
  }

  const fBtn = t.closest('[data-map-filter]');
  if (fBtn) {
    const nextFilter = fBtn.dataset.mapFilter;
    state.mapFilter = nextFilter;
    if (nextFilter && nextFilter !== 'all') {
      state.lifecycleFilter = null;
    }
    render(false);
    return;
  }

  const lsFilterBtn = t.closest('[data-lifecycle-filter]');
  if (lsFilterBtn) {
    const val = lsFilterBtn.dataset.lifecycleFilter;
    state.lifecycleFilter = state.lifecycleFilter === val ? null : val;
    if (state.lifecycleFilter) {
      state.mapFilter = 'all';
    }
    render(false);
    return;
  }

  if (t.closest('[data-reset-filters]')) {
    state.mapFilter = 'all';
    state.lifecycleFilter = null;
    state.searchQuery = '';
    render(false);
    return;
  }

  const mZoom = t.closest('[data-map-zoom]');
  if (mZoom) {
    const a = mZoom.dataset.mapZoom;
    state.mapZoom = a === 'in' ? Math.min(1.5, state.mapZoom + 0.15) : a === 'out' ? Math.max(0.45, state.mapZoom - 0.15) : 0.95;
    render(false);
    return;
  }

  const openCard = t.closest('[data-open-inbox]');
  if (openCard) {
    openInbox(openCard.dataset.openInbox, state.level === 'inbox');
    return;
  }

  if (t.closest('[data-toggle-left]')) {
    if (isMobileViewport()) {
      state.mobileDrawer = state.mobileDrawer === 'nav' ? null : 'nav';
      render(true);
      return;
    }
    state.prevHideLeftBeforeEye = null;
    toggleLeftPanel();
    return;
  }

  if (t.closest('[data-toggle-right]')) {
    if (isMobileViewport()) {
      state.mobileDrawer = state.mobileDrawer === 'comments' ? null : 'comments';
      render(true);
      return;
    }
    state.prevHideRightBeforeEye = null;
    toggleRightPanel();
    return;
  }

  if (t.closest('[data-undo-action]')) {
    e.stopPropagation();
    await runUndo();
    return;
  }
  return next();
}
