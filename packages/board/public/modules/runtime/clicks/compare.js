import { exitDevCompareMode } from '../../compare/dev-parity.js';
import { activateVariantSplitCompare, exitVariantCompareMode } from '../../compare/variants.js';
import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { cancelLiveInlineTextEdit } from '../../inline-edit/bar.js';
import { getActiveVariantComparePair, getScreenVariants } from '../../navigation/entries.js';
import { focusCommentOnStage } from '../../navigation/focus.js';
import { syncUrl } from '../../navigation/history.js';
import { getActivePreset, getScreen, getScreenPresets, resolveScreenId } from '../../navigation/screens.js';
import { getCompareSources } from '../../stage/compare-sources.js';
import { copyPrBeforeAfterForCompare } from '../../stage/compare-pr-export.js';
import { apply2UpLeftRailAutoCollapse, restoreLeftRailAfter2Up } from '../../stage/panels.js';
import { render } from '../../stage/render.js';
import { getCommentStatus } from '../../utils/status.js';

export function clickCompare(e, t, next) {
  const copyPrBtn = t.closest('[data-copy-pr-compare]');
  if (copyPrBtn) {
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    const activePreset = getActivePreset(sc);
    const liveComments = (state.comments || []).filter((c) => resolveScreenId(c.screenId) === sc.id && c.bucket !== 'claude-archive');
    const sources = getCompareSources(sc, activePreset, liveComments);
    const activeCompareSource = sources.find((s) => s.id === state.compareSourceId) || sources[0] || null;
    const screenVariants = getScreenVariants(sc);
    const activeVariantPair = getActiveVariantComparePair(sc);
    copyPrBeforeAfterForCompare(copyPrBtn, {
      sc,
      isVariantCompareActive: Boolean(activeVariantPair),
      isDevCompareActive: Boolean(state.devCompareMode),
      activeCompareSource,
      activeVariantPair,
      screenVariants,
      checksRun: state.checksLatest?.run || null,
    });
    return;
  }

  const cmpLayoutBtn = t.closest('[data-compare-layout]');
  if (cmpLayoutBtn) {
    e.stopPropagation();
    const nextLayout = cmpLayoutBtn.dataset.compareLayout === 'swipe' ? 'swipe' : '2up';
    if (state.compareLayout !== nextLayout) {
      state.openPopover = null;
      state.compareLayout = nextLayout;
      if (nextLayout === '2up') {
        apply2UpLeftRailAutoCollapse();
      } else {
        restoreLeftRailAfter2Up();
      }
      syncUrl();
      render(false);
    }
    return;
  }

  if (t.closest('[data-toggle-variant-split]')) {
    state.openPopover = null;
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    if (state.compareMode && state.variantComparePair) {
      exitVariantCompareMode();
      syncUrl();
      render(false);
    } else {
      activateVariantSplitCompare(sc);
    }
    return;
  }

  const cycleSideBtn = t.closest('[data-cycle-variant-side]');
  if (cycleSideBtn) {
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    const variants = getScreenVariants(sc);
    const pair = getActiveVariantComparePair(sc);
    if (pair && variants.length > 2) {
      const side = cycleSideBtn.dataset.cycleVariantSide;
      const curId = side === 'left' ? pair.leftId : pair.rightId;
      const otherId = side === 'left' ? pair.rightId : pair.leftId;
      const curIdx = variants.findIndex((v) => v.refId === curId);
      let nextV = null;
      for (let step = 1; step <= variants.length; step++) {
        const cand = variants[(curIdx + step) % variants.length];
        if (cand && cand.refId !== otherId) {
          nextV = cand;
          break;
        }
      }
      if (nextV) {
        if (side === 'left') activateVariantSplitCompare(sc, nextV.refId, pair.rightId);
        else activateVariantSplitCompare(sc, pair.leftId, nextV.refId);
      }
    }
    return;
  }

  if (t.closest('[data-swap-variant-sides]')) {
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    const pair = getActiveVariantComparePair(sc);
    if (pair) {
      activateVariantSplitCompare(sc, pair.rightId, pair.leftId);
    }
    return;
  }

  const compareButton = t.closest('[data-toggle-compare]');
  if (compareButton) {
    const snapshot = compareButton.dataset.toggleCompare === 'snapshot';
    state.openPopover = null;
    if (snapshot && state.variantComparePair) exitVariantCompareMode();
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    const variants = getScreenVariants(sc);
    if (variants.length >= 2 && !snapshot) {
      if (state.compareMode && state.variantComparePair) {
        exitVariantCompareMode();
        syncUrl();
        render(false);
      } else {
        activateVariantSplitCompare(sc);
      }
      return;
    }
    const nextCompareMode = !state.compareMode;
    if (nextCompareMode && state.devCompareMode) exitDevCompareMode();
    state.compareMode = nextCompareMode;
    state.snapshotCompareScreenId = nextCompareMode ? sc.id : null;
    if (nextCompareMode) {
      const comments = state.comments.filter(c => resolveScreenId(c.screenId) === sc.id);
      const sources = getCompareSources(sc, getActivePreset(sc), comments);
      if (!sources.some(source => source.id === state.compareSourceId)) state.compareSourceId = sources[0]?.id || null;
    }
    state.comparePickerOpen = false;
    state.compareDiffMode = false;
    if (state.compareMode) {
      if (typeof cancelLiveInlineTextEdit === 'function') {
        cancelLiveInlineTextEdit({ keepDraft: false });
      }
      state.compareLayout = 'swipe';
      state.pendingPin = null;
      state.inlinePopoverCommentId = null;
      state.comparePos = 50;
      toast('Before / After compare: drag slider (B or Esc to exit)');
    }
    syncUrl();
    render(true);
    return;
  }

  if (t.closest('[data-toggle-compare-diff]')) {
    e.stopPropagation();
    state.compareDiffMode = !state.compareDiffMode;
    state.comparePickerOpen = false;
    render(true);
    return;
  }

  if (t.closest('[data-toggle-compare-picker]')) {
    e.stopPropagation();
    state.comparePickerOpen = !state.comparePickerOpen;
    render(true);
    return;
  }

  const pickCompareBtn = t.closest('[data-pick-compare-source]');
  if (pickCompareBtn) {
    e.stopPropagation();
    const srcId = pickCompareBtn.dataset.pickCompareSource;
    if (srcId) {
      state.compareSourceId = srcId;
      syncUrl();
      state.comparePickerOpen = false;
      render(true);
    }
    return;
  }

  const openCompareThreadBtn = t.closest('[data-open-compare-thread]');
  if (openCompareThreadBtn) {
    e.stopPropagation();
    const cid = openCompareThreadBtn.dataset.openCompareThread;
    const cObj = state.comments.find((c) => c.id === cid);
    if (cObj) {
      state.comparePickerOpen = false;
      state.hideRightDrawer = false;
      state.drawerTab = 'threads';
      state.commentStatusFilter = 'all';
      if (getCommentStatus(cObj) === 'resolved') {
        state.showResolvedComments = true;
      }
      state.activeCommentId = cObj.id;
      state.highlightedCommentId = cObj.id;
      focusCommentOnStage(cObj);
      render(true);
      requestAnimationFrame(() => {
        const card = document.querySelector(`.inbox-drawer [data-thread-card="${CSS.escape(cObj.id)}"]`);
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
    return;
  }

  const switchComparePresetBtn = t.closest('[data-switch-compare-preset]');
  if (switchComparePresetBtn) {
    e.stopPropagation();
    const pid = switchComparePresetBtn.dataset.switchComparePreset;
    const sc = getScreen(state.activeScreenId);
    const matched = getScreenPresets(sc).find((p) => p.id === pid);
    if (matched) {
      state.activePresetId = matched.id;
      state.demoMode = matched.demo || state.demoMode || 'populated';
      state.comparePickerOpen = false;
      render(true);
      toast(`Switched screen to "${matched.label}"`);
    }
    return;
  }

  if (t.closest('[data-cycle-compare-source]')) {
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    const activePreset = getActivePreset(sc);
    const screenLiveCmts = state.comments.filter((c) => c.bucket !== 'claude-archive' && resolveScreenId(c.screenId) === sc?.id);
    const sources = getCompareSources(sc, activePreset, screenLiveCmts);
    if (sources.length > 1) {
      const curIdx = sources.findIndex((s) => s.id === state.compareSourceId);
      const next = sources[(curIdx + 1) % sources.length];
      state.compareSourceId = next.id;
      syncUrl();
      render(true);
      toast(`Before snapshot: ${next.label}`);
    }
    return;
  }
  return next();
}
