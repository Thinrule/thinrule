import { apiFetch } from '../../api/client.js';
import { showLoginGate } from '../../api/login.js';
import { $ } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { closeLiveElementContextMenu, createPinFromLiveContextMenu, openEditTextFromContextMenu } from '../../inline-edit/context-menu.js';
import { lastFloatingPanelDragEndAt } from '../../inline-edit/floating-panels.js';
import { render } from '../../stage/render.js';

export async function clickDismiss(e, t, next) {
  if (state.openPopover && !t.closest('.popover-anchor') && !t.closest('.shortcuts-anchor')) {
    state.openPopover = null;
    if (t.closest('button[command][commandfor]')) queueMicrotask(() => render(true));
    else render(true);
  }

  if (state.comparePickerOpen && !t.closest('.compare-source-picker') && !t.closest('.stage-snapshot-compare')) {
    state.comparePickerOpen = false;
    render(true);
  }

  if (
    state.inlinePopoverCommentId &&
    (typeof performance === 'undefined' || performance.now() - lastFloatingPanelDragEndAt > 180) &&
    !t.closest('.pin-thread-popover') &&
    !t.closest('.pin-badge') &&
    !t.closest('.pin-region')
  ) {
    delete state.inlinePopoverDragPos[state.inlinePopoverCommentId];
    state.inlinePopoverCommentId = null;
    render(true);
  }

  if (!t.closest('#tr-live-context-menu')) {
    closeLiveElementContextMenu();
  }

  const ctxActBtn = t.closest('[data-ctx-action]');
  if (ctxActBtn) {
    e.stopPropagation();
    const act = ctxActBtn.dataset.ctxAction;
    if (act === 'edit-text') {
      openEditTextFromContextMenu();
      return;
    }
    if (act === 'comment-here') {
      createPinFromLiveContextMenu();
      return;
    }
  }

  const preset = t.closest('[data-preset-author]');
  if (preset) {
    $('login-author').value = preset.dataset.presetAuthor;
    $('login-password').focus();
    return;
  }

  if (t.closest('[data-logout]')) {
    await apiFetch('api/logout', { method: 'POST' }).catch(() => {});
    state.initialDeepLinkApplied = false;
    showLoginGate();
    return;
  }
  return next();
}
