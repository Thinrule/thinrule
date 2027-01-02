import { exitDevCompareMode } from '../compare/dev-parity.js';
import { handleCompareTiergraderKeydown } from '../compare/tiergrader.js';
import { exitVariantCompareMode } from '../compare/variants.js';
import { $, toast } from '../core/dom.js';
import { VALID_THEMES } from '../core/state.js';
import { state } from '../core/store.js';
import { applyBoardThemeAndChrome } from '../core/theme.js';
import { activeInlineTextEdit } from '../inline-edit/active.js';
import { cancelLiveInlineTextEdit } from '../inline-edit/bar.js';
import { closeLiveElementContextMenu, isLiveElementContextMenuOpen } from '../inline-edit/context-menu.js';
import { syncIframeEditModeFlag } from '../inline-edit/mode.js';
import { executeBoardHistoryNav, syncUrl } from '../navigation/history.js';
import { backToMap } from '../navigation/map.js';
import { saveNewPin } from '../pins/save.js';
import { openInbox } from '../stage/open.js';
import { isTwoUpVariantCompareActive, toggleCleanViewMode } from '../stage/panels.js';
import { render } from '../stage/render.js';
import { applyDesktopScale, showStageZoomHud, stepScreenZoom } from '../stage/scale.js';
import { closeShotLightbox, stepShotLightbox } from '../threads/lightbox.js';
import { saveMessageEdit, submitReply } from '../threads/reply.js';
import { runUndo } from '../threads/undo.js';
import { insertNewlineAtCursor } from '../threads/voice.js';
import { applyTokenDraftToStageImmediate, updateTokenImpactDomInPlace } from '../tokens/lazy.js';
import { handleInboxKeydown } from './inbox-keys.js';
import { openCommandPalette } from './modals.js';

async function handleKeydown(e) {
  const preview = document.getElementById('option-preview-modal');
  if (preview) {
    if (e.key === 'Escape') {
      e.preventDefault();
      preview.close();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const tabs = [...preview.querySelectorAll('[data-option-preview-index]')];
      const index = tabs.findIndex(tab => tab.getAttribute('aria-pressed') === 'true');
      tabs[(index + (e.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length]?.click();
    }
    return;
  }
  if (document.getElementById('shot-lightbox')) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeShotLightbox();
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepShotLightbox(-1);
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepShotLightbox(1);
      return;
    }
  }
  if (document.getElementById('thread-history-modal')) return;
  if (state.level === 'inbox' && (e.metaKey || e.ctrlKey) && !e.altKey) {
    if (e.key === '=' || e.key === '+') {
      e.preventDefault();
      stepScreenZoom(1);
      return;
    }
    if (e.key === '-') {
      e.preventDefault();
      stepScreenZoom(-1);
      return;
    }
    if (e.key === '0') {
      e.preventDefault();
      state.screenZoom = 'fit';
      applyDesktopScale();
      showStageZoomHud('Fit');
      return;
    }
  }
  const targetEl = e.target;
  if (e.key === 'Escape' && targetEl?.matches?.('[data-edit-msg-input]')) {
    e.preventDefault();
    state.editingMessage = null;
    render(true);
    return;
  }
  if (
    e.key === 'Enter' &&
    !e.isComposing &&
    e.keyCode !== 229 &&
    targetEl &&
    (targetEl.id === 'new-pin-text' || targetEl.matches?.('[data-reply-form] textarea') || targetEl.matches?.('[data-edit-msg-input]'))
  ) {
    if (e.metaKey || e.ctrlKey) {
      e.preventDefault();
      insertNewlineAtCursor(targetEl);
      return;
    }
    if (e.shiftKey) {
      return;
    }
    if (!e.altKey) {
      e.preventDefault();
      if (targetEl.id === 'new-pin-text') {
        await saveNewPin();
      } else if (targetEl.matches?.('[data-edit-msg-input]')) {
        await saveMessageEdit();
      } else {
        const form = targetEl.closest('[data-reply-form]');
        if (form) await submitReply(form.dataset.replyForm, targetEl.value || '');
      }
      return;
    }
  }
  if (e.key === 'Escape' && isLiveElementContextMenuOpen()) {
    e.preventDefault();
    closeLiveElementContextMenu();
    return;
  }
  if (e.key === 'Escape' && document.getElementById('cmd-palette-modal')) {
    e.preventDefault();
    document.getElementById('cmd-palette-modal')?.remove();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (e.code === 'KeyK' || (e.key || '').toLowerCase() === 'k')) {
    if (!$('workspace-shell').classList.contains('hidden')) {
      e.preventDefault();
      openCommandPalette();
      return;
    }
  }
  if (e.key === 'Escape' && document.getElementById('mcp-access-modal')) {
    e.preventDefault();
    document.getElementById('mcp-access-modal')?.remove();
    return;
  }
  if (e.key === 'Escape' && state.openPopover) {
    const name = state.openPopover;
    state.openPopover = null;
    render(true);
    document.querySelector(`[data-toggle-popover="${CSS.escape(name)}"]`)?.focus();
    return;
  }

  if (e.key === 'Escape' && state.pendingPin) {
    e.preventDefault();
    state.pendingPin = null;
    state.cursorMode = 'interact';
    render(true);
    return;
  }
  if (document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape' && state.inlinePopoverCommentId) {
    e.preventDefault();
    state.inlinePopoverCommentId = null;
    render(true);
    return;
  }
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
  if ($('workspace-shell').classList.contains('hidden')) return;

  if (
    (e.metaKey && !e.ctrlKey && !e.altKey && (e.key === '[' || e.key === ']')) ||
    (e.altKey && !e.metaKey && !e.ctrlKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))
  ) {
    const dir = e.key === '[' || e.key === 'ArrowLeft' ? 'back' : 'forward';
    if (executeBoardHistoryNav(dir)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
  }

  if ((e.key === 'Enter' || e.key === ' ') && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const focusedCard = document.activeElement?.matches?.('.map-card[data-open-inbox]')
      ? document.activeElement
      : null;
    if (focusedCard) {
      e.preventDefault();
      openInbox(focusedCard.dataset.openInbox, false);
      return;
    }
  }

  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (e.code === 'KeyZ' || (e.key || '').toLowerCase() === 'z')) {
    e.preventDefault();
    await runUndo();
    return;
  }

  const themeSwitchRadio = document.activeElement?.closest?.('.theme-switcher-seg [data-set-theme]');
  if (themeSwitchRadio && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
    e.preventDefault();
    const curIdx = Math.max(0, VALID_THEMES.indexOf(state.theme));
    let nextIdx = curIdx;
    if (e.key === 'ArrowRight') nextIdx = (curIdx + 1) % VALID_THEMES.length;
    else if (e.key === 'ArrowLeft') nextIdx = (curIdx - 1 + VALID_THEMES.length) % VALID_THEMES.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = VALID_THEMES.length - 1;
    const nextTheme = VALID_THEMES[nextIdx];
    applyBoardThemeAndChrome(nextTheme);
    syncUrl();
    render(true);
    document.querySelector(`.theme-switcher-seg [data-set-theme="${nextTheme}"]`)?.focus();
    return;
  }

  if (
    state.tokenLabEnabled &&
    state.level === 'inbox' &&
    !state.compareMode &&
    state.tokenStageMode === 'compare' &&
    e.code === 'Space' &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    !e.shiftKey &&
    tag !== 'BUTTON' &&
    tag !== 'A'
  ) {
    e.preventDefault();
    if (!state.tokenComparePeekBase) {
      state.tokenComparePeekBase = true;
      applyTokenDraftToStageImmediate();
      updateTokenImpactDomInPlace();
    }
    return;
  }

  if (state.level === 'inbox' && state.compareMode) {
    if (await handleCompareTiergraderKeydown(e)) return;
  }

  if (e.key === 'Escape') {
    if (state.comparePickerOpen) {
      state.comparePickerOpen = false;
      render(true);
    } else if (state.devCompareMode) {
      const wasTwoUp = Boolean($('compare-twoup-grid'));
      exitDevCompareMode();
      toast('Exited Design vs Dev');
      render(!wasTwoUp);
    } else if (state.compareMode) {
      const wasTwoUp = isTwoUpVariantCompareActive();
      exitVariantCompareMode();
      syncUrl();
      render(!wasTwoUp);
    } else if (state.mobileDrawer) {
      state.mobileDrawer = null;
      render(true);
    } else if (activeInlineTextEdit) {
      cancelLiveInlineTextEdit({ keepDraft: false });
    } else if (state.pendingPin) {
      state.pendingPin = null;
      state.cursorMode = 'interact';
      syncIframeEditModeFlag();
      render(true);
    } else if (state.cursorMode === 'comment' || state.cursorMode === 'edit_text') {
      state.cursorMode = 'interact';
      syncIframeEditModeFlag();
      render(true);
    } else if (state.level === 'inbox' && (!state.showPinsInInteract || state.hideRightDrawer)) {
      if (!state.showPinsInInteract) {
        toggleCleanViewMode(false);
      } else {
        state.hideRightDrawer = false;
        state.prevHideRightBeforeEye = null;
        state.inlinePopoverCommentId = null;
        render(true);
      }
    } else if (state.level === 'inbox') {
      backToMap();
    }
    return;
  }

  if (activeInlineTextEdit) return;
  return handleInboxKeydown(e);
}

export function bindKeydownHandlers() {
  document.addEventListener('keydown', handleKeydown);
}
