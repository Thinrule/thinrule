import { ALL_PRODUCT_VIEW, ALL_STORYBOOK_VIEW } from '../core/state.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { getCommentStatus } from '../utils/status.js';
import { resolveScreenId, getScreen } from './screens.js';
import { $ } from '../core/dom.js';
import { focusCommentOnStage } from './focus.js';
import { syncUrl } from './history.js';
import { restoreCommentViewport } from '../utils/viewport.js';
import { actions } from '../core/actions.js';

export function getReviewQueueComments() {
  return (state.comments || [])
    .filter((c) => c && c.bucket !== 'claude-archive' && getCommentStatus(c) === 'ready_for_review')
    .slice()
    .sort((a, b) => Number(a.seq || a.number || 0) - Number(b.seq || b.number || 0));
}

export function openReviewQueueComment(commentObj) {
  if (!commentObj) return;
  const targetSid = resolveScreenId(commentObj.screenId);
  state.sidebarWorld = 'screens';
  state.drawerTab = 'threads';
  state.reviewScope = 'screen';
  state.commentStatusFilter = 'all';
  state.hideRightDrawer = false;
  state.activeCommentId = commentObj.id;
  state.highlightedCommentId = commentObj.id;
  if (state.level === 'inbox' && state.activeScreenId === targetSid) {
    focusCommentOnStage(commentObj);
    actions.requestScrollCommentToTop(commentObj.id, { behavior: 'smooth' });
    syncUrl();
    actions.render(true);
    return;
  }
  restoreCommentViewport(commentObj);
  actions.openInbox(targetSid, true, {
    activeCommentId: commentObj.id,
    preset: commentObj.presetId || undefined,
    tab: 'threads',
  });
}

export function backToMap(targetSubId = null, pushHistory = true) {
  const sc = state.activeScreenId ? getScreen(state.activeScreenId) : null;
  if (targetSubId) {
    state.selectedSubchapterId = targetSubId;
    state.lastMapSubchapterId = targetSubId;
    const targetSub = state.subchapters.find((s) => s.id === targetSubId);
    if (targetSub) {
      state.expandedChapters.add(targetSub.chapterId);
      state.sidebarWorld = isStorybookChapterId(targetSub.chapterId) ? 'design_system' : 'screens';
    } else if (targetSubId === ALL_PRODUCT_VIEW) {
      state.sidebarWorld = 'screens';
    } else if (targetSubId === ALL_STORYBOOK_VIEW) {
      state.sidebarWorld = 'design_system';
    }
  } else if (state.lastMapSubchapterId) {
    state.selectedSubchapterId = state.lastMapSubchapterId;
    const lastSub = state.subchapters.find((s) => s.id === state.lastMapSubchapterId);
    if (lastSub) {
      state.sidebarWorld = isStorybookChapterId(lastSub.chapterId) ? 'design_system' : 'screens';
    } else if (state.lastMapSubchapterId === ALL_PRODUCT_VIEW) {
      state.sidebarWorld = 'screens';
    } else if (state.lastMapSubchapterId === ALL_STORYBOOK_VIEW) {
      state.sidebarWorld = 'design_system';
    }
  } else if (sc && !isStorybookChapterId(sc.chapterId)) {
    state.selectedSubchapterId = ALL_PRODUCT_VIEW;
    state.sidebarWorld = 'screens';
  } else if (sc && isStorybookChapterId(sc.chapterId)) {
    state.selectedSubchapterId = ALL_STORYBOOK_VIEW;
    state.sidebarWorld = 'design_system';
  }
  state.level = 'map';
  actions.closeLiveElementContextMenu();
  actions.exitVariantCompareMode();
  if (state.devCompareMode) actions.exitDevCompareMode();
  actions.detachSwipeScrollSync();
  actions.stabilizeCompareSwipeIframe($('live-iframe'), false);
  actions.resetDevParityDiffState();
  state.pendingPin = null;
  state.openPopover = null;
  syncUrl(pushHistory);
  actions.render(false);
}
