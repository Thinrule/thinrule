import { state } from '../../core/store.js';
import { buildBoardScreenHref } from '../../navigation/deep-links.js';
import { backToMap } from '../../navigation/map.js';
import { openInbox } from '../../stage/open.js';
import { toggleFullscreenPanels } from '../../stage/panels.js';
import { render } from '../../stage/render.js';
import { isXrayFlagEnabled, toggleXrayActive } from '../../xray/flag.js';
import { openThreadHistoryModal, refreshThreadHistoryModalIfOpen } from '../../threads/history.js';
import { requestThreadSummary } from '../../threads/summary.js';
import { copyAnchorLink, copyBatchPrompt } from '../../utils/clipboard.js';
import { isMobileViewport } from '../../utils/viewport.js';

export async function clickStage(e, t, next) {
  if (t.closest('[data-toggle-dock-hotkeys]')) {
    state.showDockHotkeys = !state.showDockHotkeys;
    state.openPopover = null;
    render(true);
    return;
  }
  if (t.closest('[data-toggle-fullscreen]')) {
    state.openPopover = null;
    if (isMobileViewport()) {
      state.mobileDrawer = null;
      render(true);
      return;
    }
    toggleFullscreenPanels();
    return;
  }

  if (t.closest('[data-toggle-hotkeys]')) {
    state.showHotkeyBar = !state.showHotkeyBar;
    render(true);
    return;
  }

  if (t.closest('[data-back-map]')) {
    state.mobileDrawer = null;
    state.sidebarWorld = 'screens';
    backToMap();
    return;
  }

  if (t.closest('[data-copy-link]')) {
    await copyAnchorLink();
    return;
  }

  if (t.closest('[data-copy-batch]')) {
    await copyBatchPrompt();
    return;
  }

  const selScr = t.closest('[data-select-screen]');
  if (selScr) {
    if (e.metaKey || e.ctrlKey) {
      e.preventDefault();
      window.open(buildBoardScreenHref(selScr.dataset.selectScreen), '_blank', 'noopener');
      return;
    }
    openInbox(selScr.dataset.selectScreen, true);
    return;
  }

  const clearQ = t.closest('[data-clear-quote]');
  if (clearQ) {
    delete state.replyQuotes[clearQ.dataset.clearQuote];
    render(true);
    return;
  }

  const toggleXrayBtn = t.closest('[data-toggle-xray]');
  if (toggleXrayBtn && isXrayFlagEnabled()) {
    e.stopPropagation();
    toggleXrayActive();
    render(true);
    return;
  }

  const toggleMiddleBtn = t.closest('[data-toggle-middle-replies]');
  if (toggleMiddleBtn) {
    e.stopPropagation();
    const cid = toggleMiddleBtn.dataset.toggleMiddleReplies;
    if (state.expandedHistoryIds.has(cid)) state.expandedHistoryIds.delete(cid);
    else state.expandedHistoryIds.add(cid);
    render(true);
    return;
  }

  const toggleLinkedBtn = t.closest('[data-toggle-linked-changes]');
  if (toggleLinkedBtn) {
    e.stopPropagation();
    const cid = toggleLinkedBtn.dataset.toggleLinkedChanges;
    if (!state.expandedChangesCommentIds) state.expandedChangesCommentIds = new Set();
    if (state.expandedChangesCommentIds.has(cid)) state.expandedChangesCommentIds.delete(cid);
    else state.expandedChangesCommentIds.add(cid);
    render(true);
    return;
  }

  const toggleHistoryBtn = t.closest('[data-toggle-thread-history]');
  if (toggleHistoryBtn) {
    e.stopPropagation();
    const cid = toggleHistoryBtn.dataset.toggleThreadHistory;
    openThreadHistoryModal(cid);
    return;
  }

  const refreshSummaryBtn = t.closest('[data-refresh-summary]');
  if (refreshSummaryBtn) {
    e.stopPropagation();
    const cid = refreshSummaryBtn.dataset.refreshSummary;
    requestThreadSummary(cid, { force: true, silent: false });
    return;
  }

  const toggleOrigBtn = t.closest('[data-toggle-orig]');
  if (toggleOrigBtn) {
    e.stopPropagation();
    const key = toggleOrigBtn.dataset.toggleOrig;
    if (state.expandedOrigKeys.has(key)) state.expandedOrigKeys.delete(key);
    else state.expandedOrigKeys.add(key);
    if (t.closest('#thread-history-modal')) return refreshThreadHistoryModalIfOpen();
    render(true);
    return;
  }
  return next();
}
