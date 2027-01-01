import { ALL_PRODUCT_VIEW } from '../core/state.js';
import { state } from '../core/store.js';
import { toast } from '../core/dom.js';
import { syncUrl } from './history.js';
import { loadState } from '../core/bootstrap.js';
import { actions } from '../core/actions.js';

export async function switchProject(nextProjectId, pushHistory = true) {
  const clean = String(nextProjectId || '').trim();
  if (!clean || clean === state.projectId) {
    state.openPopover = null;
    state.mobileDrawer = null;
    actions.render(true);
    return;
  }
  state.openPopover = null;
  state.mobileDrawer = null;
  state.level = 'map';
  state.activeScreenId = null;
  state.activePresetId = null;
  state.selectedSubchapterId = ALL_PRODUCT_VIEW;
  state.lastMapSubchapterId = ALL_PRODUCT_VIEW;
  state.mapFilter = 'all';
  state.lifecycleFilter = null;
  state.searchQuery = '';
  state.focusSearchQuery = '';
  state.routeHistory = [];
  state.pendingPin = null;
  state.activeCommentId = null;
  state.lastIframeScreenId = null;
  try {
    await loadState(clean);
    syncUrl(pushHistory);
    toast(`Workspace: ${state.projectMeta?.title || clean}`);
  } catch (err) {
    toast(err.message || 'Could not switch workspace');
  }
}
