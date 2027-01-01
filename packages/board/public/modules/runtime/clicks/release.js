import { loadState } from '../../core/bootstrap.js';
import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { switchProject } from '../../navigation/projects.js';
import { render } from '../../stage/render.js';
import { renderTopbar } from '../../stage/topbar.js';
import { saveVerdict } from '../../stage/verdict.js';
import { lsLabel } from '../../utils/screen-status.js';
import { prioLabel } from '../../utils/status.js';

export async function clickRelease(e, t, next) {
  const popToggle = t.closest('[data-toggle-popover]');
  if (popToggle) {
    const targetPop = popToggle.dataset.togglePopover;
    state.openPopover = state.openPopover === targetPop ? null : targetPop;
    render(true);
    return;
  }

  if (t.closest('[data-close-release-popover]')) {
    e.stopPropagation();
    state.openPopover = null;
    renderTopbar();
    return;
  }

  const relTab = t.closest('[data-release-tab]');
  if (relTab) {
    e.stopPropagation();
    state.releasePopoverTab = relTab.dataset.releaseTab === 'branches' ? 'branches' : 'commits';
    renderTopbar();
    return;
  }

  const relTrack = t.closest('[data-release-track]');
  if (relTrack) {
    e.stopPropagation();
    state.releaseTrackFilter = relTrack.dataset.releaseTrack || 'all';
    renderTopbar();
    return;
  }

  if (t.closest('[data-apply-new-build]')) {
    e.stopPropagation();
    const nextRel = state.pendingNewRelease || state.release;
    const prevBoardSha = state.initialReleaseId && state.releaseHistory?.find((h) => h.releaseId === state.initialReleaseId)?.boardHeadSha;
    const nextBoardSha = nextRel?.boardHeadSha;
    if (nextRel?.kind === 'board-only' || (prevBoardSha && nextBoardSha && prevBoardSha !== nextBoardSha)) {
      window.location.reload();
      return;
    }
    if (nextRel?.releaseId) {
      state.initialReleaseId = nextRel.releaseId;
      state.iframeCacheBust = nextRel.releaseId;
    }
    state.pendingNewRelease = null;
    state.openPopover = null;
    await loadState();
    render(false);
    toast('Updated to latest build');
    return;
  }

  if (t.closest('[data-force-refresh-stage]')) {
    e.stopPropagation();
    state.iframeCacheBust = String(Date.now());
    state.pendingNewRelease = null;
    if (state.release?.releaseId) state.initialReleaseId = state.release.releaseId;
    state.openPopover = null;
    render(false);
    toast('Live screen reloaded');
    return;
  }

  const switchProjBtn = t.closest('[data-switch-project]');
  if (switchProjBtn) {
    await switchProject(switchProjBtn.dataset.switchProject);
    return;
  }

  const lsValBtn = t.closest('[data-set-lifecycle-val]');
  if (lsValBtn) {
    const val = lsValBtn.dataset.setLifecycleVal;
    await saveVerdict(state.activeScreenId, undefined, undefined, val);
    toast(`Status: ${lsLabel(val)}`);
    return;
  }

  const prValBtn = t.closest('[data-set-priority-val]');
  if (prValBtn) {
    const val = prValBtn.dataset.setPriorityVal;
    await saveVerdict(state.activeScreenId, undefined, val, undefined);
    toast(`Priority: ${prioLabel(val)}`);
    return;
  }
  return next();
}
