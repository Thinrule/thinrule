import { withProjectParam } from '../../api/client.js';
import { loadState } from '../../core/bootstrap.js';
import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { openLiveOnlyPreviewDialog } from '../../stage/live-only-preview.js';
import { render } from '../../stage/render.js';
import { renderTopbar } from '../../stage/topbar.js';
import { closeCoreShowcaseDialog, openCoreShowcaseDialog } from '../modals.js';

export async function clickCorePreview(e, t, next) {
  const freeModeBtn = t.closest('button[data-free-mode]');
  if (freeModeBtn) {
    state.openPopover = null;
    if (freeModeBtn.dataset.freeMode === 'preview') {
      await openCoreShowcaseDialog(state.corePreviewScene || 'see-every-change');
    } else {
      await closeCoreShowcaseDialog();
    }
    return;
  }

  const openLivePrevBtn = t.closest('button[data-open-live-preview]');
  if (openLivePrevBtn) {
    state.openPopover = null;
    renderTopbar();
    openLiveOnlyPreviewDialog(openLivePrevBtn.dataset.openLivePreview || 'edit-text');
    return;
  }

  const openCorePrevBtn = t.closest('button[data-open-core-preview]');
  if (openCorePrevBtn) {
    state.openPopover = null;
    renderTopbar();
    await openCoreShowcaseDialog(openCorePrevBtn.dataset.openCorePreview || 'see-every-change');
    return;
  }

  const exitCorePrevBtn = t.closest('button[data-exit-core-preview]');
  if (exitCorePrevBtn) {
    await closeCoreShowcaseDialog();
    return;
  }

  const corePrevSceneBtn = t.closest('button[data-core-preview-scene]');
  if (corePrevSceneBtn) {
    await openCoreShowcaseDialog(corePrevSceneBtn.dataset.corePreviewScene || 'see-every-change');
    return;
  }

  const newFreeReviewBtn = t.closest('button[data-free-new-review]');
  if (newFreeReviewBtn) {
    if (state.boardEdition !== 'free') return;
    newFreeReviewBtn.disabled = true;
    try {
      const resp = await fetch(withProjectParam('api/free/task'), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'new' }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.error || `HTTP ${resp.status}`);
      }
      state.activeTaskId = data.activeTaskId || state.activeTaskId;
      state.activeCommentId = null;
      state.expandedAllCommentId = null;
      state.commentStatusFilter = 'all';
      await loadState({ silent: true });
      render(true);
      toast('Started a fresh review (previous review stays safely on disk)');
    } catch (err) {
      toast(err?.message || 'Could not start next review');
    } finally {
      newFreeReviewBtn.disabled = false;
    }
    return;
  }
  return next();
}
