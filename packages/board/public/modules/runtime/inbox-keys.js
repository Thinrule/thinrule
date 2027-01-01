import { availableRoles, themes } from '../stage/route-controls.js';
import { choosePreviewTheme } from './clicks/changes.js';
import { chooseRole, cycleScreenState } from './clicks/presets.js';
import { sanitizeDevPreviewUrl } from '../../dev-parity.js';
import { setDevCompareLayout, toggleDevCompareMode } from '../compare/dev-mode.js';
import { exitDevCompareMode } from '../compare/dev-parity.js';
import { activateVariantSplitCompare, exitVariantCompareMode, selectVariantByRef } from '../compare/variants.js';
import { toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { cancelLiveInlineTextEdit } from '../inline-edit/bar.js';
import { enterEditTextMode, syncIframeEditModeFlag } from '../inline-edit/mode.js';
import { getNavigationSequence, getScreenVariants } from '../navigation/entries.js';
import { syncUrl } from '../navigation/history.js';
import { getActivePreset, getScreen, resolveScreenId } from '../navigation/screens.js';
import { getCompareSources } from '../stage/compare-sources.js';
import { openInbox } from '../stage/open.js';
import { isTwoUpVariantCompareActive, restorePanelsFromEye, toggleCleanViewMode, toggleFullscreenPanels, toggleLeftPanel, toggleRightPanel } from '../stage/panels.js';
import { render } from '../stage/render.js';
import { saveVerdict } from '../stage/verdict.js';
import { approveAndAdvance } from '../threads/resolve.js';
import { prioLabel } from '../utils/status.js';

export async function handleInboxKeydown(e) {
  if (state.level === 'inbox') {
    if (e.metaKey || e.ctrlKey) return;
    const k = (e.key || '').toLowerCase();
    const code = e.code || '';
    const list = getNavigationSequence(getScreen(state.activeScreenId));
    const idx = list.findIndex((s) => s.id === state.activeScreenId);
    if (e.altKey && /^Digit[1-9]$/.test(code)) {
      const vIdx = Number(code.slice(5)) - 1;
      const sc = getScreen(state.activeScreenId);
      const variants = getScreenVariants(sc);
      if (variants[vIdx]) {
        e.preventDefault();
        selectVariantByRef(variants[vIdx].refId);
      }
      return;
    }
    if (e.altKey || e.repeat) return;
    if ((code === 'KeyR' || k === 'r') && document.querySelector('[data-toggle-popover="view-role"]')) {
      e.preventDefault();
      const roles = availableRoles();
      const index = roles.findIndex(role => role.id === state.viewRole);
      chooseRole(roles[(index + (e.shiftKey ? -1 : 1) + roles.length) % roles.length].id);
      return;
    }
    if ((code === 'KeyT' || k === 't') && document.querySelector('[data-toggle-popover="screen-theme"]')) {
      e.preventDefault();
      choosePreviewTheme(themes[(themes.indexOf(state.previewTheme) + 1) % themes.length]);
      return;
    }
    if (code === 'KeyS' || k === 's') {
      e.preventDefault();
      document.querySelector('[data-toggle-story-cc]')?.click();
      return;
    }
    if ((code === 'KeyD' || k === 'd' || k === 'в') && document.querySelector('[data-toggle-popover="screen-states"]')) {
      e.preventDefault();
      cycleScreenState(e.shiftKey ? -1 : 1);
      return;
    }
    if (code === 'KeyX' || k === 'x' || k === 'ч') {
      const sc = getScreen(state.activeScreenId);
      if (sc && (state.devPreviewAvailable || sanitizeDevPreviewUrl(sc.devAppUrl || '', state.devParity?.devTarget?.baseUrl || '') || sc.defaultDevScope)) {
        e.preventDefault();
        if (e.shiftKey) {
          const nextLayout = state.devCompareMode ? (state.devCompareLayout === 'swipe' ? '2up' : 'swipe') : 'swipe';
          setDevCompareLayout(nextLayout);
        } else {
          toggleDevCompareMode();
        }
        return;
      }
    }
    if (code === 'KeyB' || k === 'b') {
      e.preventDefault();
      const sc = getScreen(state.activeScreenId);
      const variants = getScreenVariants(sc);
      if (variants.length >= 2) {
        if (state.compareMode && state.variantComparePair) {
          exitVariantCompareMode();
          syncUrl();
          render(false);
        } else {
          activateVariantSplitCompare(sc);
        }
        return;
      }
      const activePreset = getActivePreset(sc);
      const screenLiveCmts = state.comments.filter((c) => c.bucket !== 'claude-archive' && resolveScreenId(c.screenId) === sc?.id);
      const sources = getCompareSources(sc, activePreset, screenLiveCmts);
      if (sources.length > 0) {
        const nextCmp = !state.compareMode;
        if (nextCmp && state.devCompareMode) exitDevCompareMode();
        state.compareMode = nextCmp;
        state.snapshotCompareScreenId = nextCmp ? sc.id : null;
        if (nextCmp) state.compareSourceId = sources[0].id;
        if (state.compareMode) {
          if (typeof cancelLiveInlineTextEdit === 'function') {
            cancelLiveInlineTextEdit({ keepDraft: false });
          }
          state.compareLayout = 'swipe';
          state.pendingPin = null;
          state.inlinePopoverCommentId = null;
          state.comparePos = 50;
        }
        syncUrl();
        render(true);
      } else {
        state.openPopover = state.openPopover === 'compare' ? null : 'compare';
        render(true);
      }
      return;
    }
    if (code === 'KeyV' || k === 'v') {
      e.preventDefault();
      cancelLiveInlineTextEdit({ keepDraft: false });
      const wasTwoUp = isTwoUpVariantCompareActive();
      if (wasTwoUp) {
        state.cursorMode = 'interact';
        syncIframeEditModeFlag();
        toast('Both live variants are interactive');
        render(true);
        return;
      }
      if (state.compareMode) {
        exitVariantCompareMode();
        syncUrl();
      }
      state.cursorMode = 'interact';
      state.pendingPin = null;
      syncIframeEditModeFlag();
      if (!state.showPinsInInteract) {
        toggleCleanViewMode(false);
        return;
      }
      toast('Interact mode (V)');
      render(true);
    } else if (code === 'KeyE' || k === 'e') {
      e.preventDefault();
      enterEditTextMode();
    } else if (code === 'KeyH' || k === 'h') {
      e.preventDefault();
      cancelLiveInlineTextEdit({ keepDraft: false });
      if (state.compareMode) {
        exitVariantCompareMode();
        syncUrl();
      }
      toggleCleanViewMode();
    } else if (code === 'KeyC' || k === 'c') {
      e.preventDefault();
      cancelLiveInlineTextEdit({ keepDraft: false });
      const wasTwoUp = isTwoUpVariantCompareActive();
      if (!state.showPinsInInteract) {
        state.showPinsInInteract = true;
        restorePanelsFromEye();
      }
      if (state.compareMode) {
        exitVariantCompareMode();
        syncUrl();
      }
      state.cursorMode = 'comment';
      syncIframeEditModeFlag();
      toast('Comment mode (C)');
      render(!wasTwoUp);
    } else if (code === 'KeyA' || k === 'a') {
      e.preventDefault();
      await approveAndAdvance();
    } else if (!e.shiftKey && !e.altKey && ['1', '2', '3', '4'].includes(k)) {
      const map = { '1': 'urgent', '2': 'now', '3': 'next', '4': 'later' };
      await saveVerdict(state.activeScreenId, undefined, map[k]);
      toast(`Priority: ${prioLabel(map[k])}`);
    } else if (e.key === '[') {
      e.preventDefault();
      toggleLeftPanel();
    } else if (e.key === ']') {
      e.preventDefault();
      toggleRightPanel();
    } else if (code === 'KeyF' || k === 'f') {
      e.preventDefault();
      toggleFullscreenPanels();
    } else if (e.key === '?' || (e.shiftKey && code === 'Slash')) {
      e.preventDefault();
      state.openPopover = state.openPopover === 'rail-shortcuts' ? null : 'rail-shortcuts';
      render(true);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      if (document.activeElement?.closest('[role="slider"], [role="tablist"], [role="tab"], [role="radiogroup"], [role="radio"]')) return;
      e.preventDefault();
      if (list[idx + 1]) openInbox(list[idx + 1].id, true);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      if (document.activeElement?.closest('[role="slider"], [role="tablist"], [role="tab"], [role="radiogroup"], [role="radio"]')) return;
      e.preventDefault();
      if (list[idx - 1]) openInbox(list[idx - 1].id, true);
    }
  }
}
