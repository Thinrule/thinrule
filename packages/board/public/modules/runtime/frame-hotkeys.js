import { sanitizeDevPreviewUrl } from '../../dev-parity.js';
import { setDevCompareLayout, toggleDevCompareMode } from '../compare/dev-mode.js';
import { exitDevCompareMode } from '../compare/dev-parity.js';
import { toast } from '../core/dom.js';
import { preferences } from '../core/state.js';
import { state } from '../core/store.js';
import { activeInlineTextEdit } from '../inline-edit/active.js';
import { cancelLiveInlineTextEdit } from '../inline-edit/bar.js';
import { closeLiveElementContextMenu, isLiveElementContextMenuOpen } from '../inline-edit/context-menu.js';
import { enterEditTextMode, syncIframeEditModeFlag } from '../inline-edit/mode.js';
import { getScreen } from '../navigation/screens.js';
import { restorePanelsFromEye, toggleCleanViewMode } from '../stage/panels.js';
import { render } from '../stage/render.js';

export function handleFrameHotkey(msg, iframe) {
  const k = String(msg.key || '').toLowerCase();
  if (state.level === 'inbox') {
    if (k === 'c') {
      cancelLiveInlineTextEdit({ keepDraft: false });
      if (!state.showPinsInInteract) {
        state.showPinsInInteract = true;
        restorePanelsFromEye();
      }
      state.cursorMode = 'comment';
      state.pendingPin = null;
      syncIframeEditModeFlag(iframe);
      render(true);
      toast('Comment mode (C)');
    } else if (k === 'e') {
      enterEditTextMode();
    } else if (k === 's') {
      state.showStoryCaptions = !state.showStoryCaptions;
      try {
        preferences.setItem('board_story_cc', state.showStoryCaptions ? '1' : '0');
      } catch {
        // ignore
      }
      toast(state.showStoryCaptions ? 'CC: User story shown' : 'CC: User story hidden');
      render(true);
    } else if (k === 'v') {
      cancelLiveInlineTextEdit({ keepDraft: false });
      state.cursorMode = 'interact';
      state.pendingPin = null;
      syncIframeEditModeFlag(iframe);
      render(true);
      toast('Interact mode (V)');
    } else if (k === 'h') {
      cancelLiveInlineTextEdit({ keepDraft: false });
      toggleCleanViewMode();
    } else if (k === 'x') {
      const sc = getScreen(state.activeScreenId);
      if (sc && (state.devPreviewAvailable || sanitizeDevPreviewUrl(sc.devAppUrl || '', state.devParity?.devTarget?.baseUrl || '') || sc.defaultDevScope)) {
        if (msg.shiftKey) {
          const nextLayout = state.devCompareMode ? (state.devCompareLayout === 'swipe' ? '2up' : 'swipe') : 'swipe';
          setDevCompareLayout(nextLayout);
        } else {
          toggleDevCompareMode();
        }
      }
    } else if (k === 'escape') {
      if (isLiveElementContextMenuOpen()) {
        closeLiveElementContextMenu();
      } else if (state.openPopover) {
        state.openPopover = null;
        render(true);
      } else if (state.comparePickerOpen) {
        state.comparePickerOpen = false;
        render(true);
      } else if (activeInlineTextEdit) {
        cancelLiveInlineTextEdit({ keepDraft: false });
      } else if (state.devCompareMode) {
        exitDevCompareMode();
        render(false);
      } else if (state.cursorMode === 'comment' || state.cursorMode === 'edit_text') {
        state.cursorMode = 'interact';
        state.pendingPin = null;
        syncIframeEditModeFlag(iframe);
        render(true);
      }
    }
  }
}
