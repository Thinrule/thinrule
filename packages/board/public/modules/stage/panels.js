import { getScreenDevScope, sanitizeDevPreviewUrl } from '../../dev-parity.js';
import { actions } from '../core/actions.js';
import { toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { getActiveVariantComparePair, getEffectiveStageMode } from '../navigation/entries.js';
import { getScreen } from '../navigation/screens.js';
import { isMobileViewport } from '../utils/viewport.js';

export function restorePanelsFromEye() {
  if (state.prevHideLeftBeforeEye !== null) {
    state.hideLeftRail = state.prevHideLeftBeforeEye;
    state.prevHideLeftBeforeEye = null;
  }
  if (state.prevHideRightBeforeEye !== null) {
    state.hideRightDrawer = state.prevHideRightBeforeEye;
    state.prevHideRightBeforeEye = null;
  }
}

export function toggleCleanViewMode(forceClean = null) {
  const isCurrentlyClean = !state.showPinsInInteract && state.cursorMode === 'interact';
  const nextClean = forceClean === null ? !isCurrentlyClean : Boolean(forceClean);
  if (nextClean) {
    if (typeof actions.cancelLiveInlineTextEdit === 'function') {
      actions.cancelLiveInlineTextEdit({ keepDraft: false });
    }
    state.showPinsInInteract = false;
    state.cursorMode = 'interact';
    state.pendingPin = null;
    state.inlinePopoverCommentId = null;
    if (!isMobileViewport()) {
      if (state.prevHideLeftBeforeEye === null) {
        state.prevHideLeftBeforeEye = Boolean(state.hideLeftRail);
        state.hideLeftRail = true;
      }
      if (state.prevHideRightBeforeEye === null) {
        state.prevHideRightBeforeEye = Boolean(state.hideRightDrawer);
        state.hideRightDrawer = true;
      }
    }
    toast('Clean View (H): both panels and pins hidden');
  } else {
    state.showPinsInInteract = true;
    restorePanelsFromEye();
    toast('Panels and pins restored');
  }
  actions.render(true);
}

export function apply2UpLeftRailAutoCollapse() {
  if (!isMobileViewport() && window.innerWidth >= 1024) {
    if (state.prevHideLeftRailBefore2Up === null) {
      state.prevHideLeftRailBefore2Up = Boolean(state.hideLeftRail);
    }
    state.hideLeftRail = true;
  }
}

export function restoreLeftRailAfter2Up() {
  if (state.prevHideLeftRailBefore2Up !== null) {
    state.hideLeftRail = state.prevHideLeftRailBefore2Up;
    state.prevHideLeftRailBefore2Up = null;
  }
}

function isPhoneCompareViewport() {
  return typeof window !== 'undefined' && typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 768;
}

export function isTwoUpVariantCompareActive(sc = null) {
  if (isPhoneCompareViewport()) return false;
  const target = sc || (state.activeScreenId ? getScreen(state.activeScreenId) : null);
  if (!target || !state.compareMode || getEffectiveStageMode(target) !== 'live') return false;
  const pair = getActiveVariantComparePair(target);
  return Boolean(pair && state.compareLayout !== 'swipe');
}

export function isDevCompareActiveFor(sc = null) {
  const target = sc || (state.activeScreenId ? getScreen(state.activeScreenId) : null);
  if (!target || !state.devCompareMode || state.compareMode) return false;
  if (getEffectiveStageMode(target) !== 'live') return false;
  if (!sanitizeDevPreviewUrl(target.devAppUrl || '', state.devParity?.devTarget?.baseUrl || '')) return false;
  return getScreenDevScope(state.devParity, target) !== 'later';
}

export function isTwoUpDevCompareActive(sc = null) {
  if (isPhoneCompareViewport()) return false;
  return Boolean(isDevCompareActiveFor(sc) && state.devCompareLayout !== 'swipe');
}

export function toggleLeftPanel() {
  state.hideLeftRail = !state.hideLeftRail;
  state.leftRailUserToggled = true;
  state.prevHideLeftBeforeEye = null;
  actions.render(true);
}

export function toggleRightPanel() {
  const mapLiveCount = (state.comments || []).filter((c) => c && c.bucket !== 'claude-archive').length;
  if (state.level === 'map' && !state.hideRightDrawer && mapLiveCount === 0 && !state.rightDrawerUserToggled) {
    state.rightDrawerUserToggled = true;
    actions.render(true);
    return;
  }
  state.rightDrawerUserToggled = true;
  state.hideRightDrawer = !state.hideRightDrawer;
  state.prevHideRightBeforeEye = null;
  if (!state.hideRightDrawer) state.inlinePopoverCommentId = null;
  actions.render(true);
}

export function toggleFullscreenPanels() {
  const isFull = state.hideLeftRail && state.hideRightDrawer;
  state.hideLeftRail = !isFull;
  state.hideRightDrawer = !isFull;
  state.prevHideLeftBeforeEye = null;
  state.prevHideRightBeforeEye = null;
  if (!state.hideRightDrawer) state.inlinePopoverCommentId = null;
  toast(isFull ? 'Panels restored' : 'Fullscreen mode (press F to restore panels)');
  actions.render(true);
  requestAnimationFrame(() => {
    const teBar = document.getElementById('tr-inline-text-bar');
    const activeInlineTextEdit = actions.getInlineEdit();
    if (teBar && activeInlineTextEdit?.iframe) {
      const anchorTarget = activeInlineTextEdit.el || activeInlineTextEdit.rect;
      if (anchorTarget) {
        activeInlineTextEdit.dragPos = null;
        actions.positionInlineTextBar(teBar, activeInlineTextEdit.iframe, anchorTarget);
      }
    }
  });
}
