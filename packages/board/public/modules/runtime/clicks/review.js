import { toast } from '../../core/dom.js';
import { ALL_PRODUCT_VIEW } from '../../core/state.js';
import { isStorybookChapterId, state } from '../../core/store.js';
import { syncUrl } from '../../navigation/history.js';
import { backToMap, getReviewQueueComments, openReviewQueueComment } from '../../navigation/map.js';
import { openInbox } from '../../stage/open.js';
import { render } from '../../stage/render.js';
import { refreshAllCommentsOrder } from '../../threads/order.js';
import { fetchTasteRulesForContext, refreshLiveTokensFromStage } from '../../tokens/lazy.js';

export function clickReview(e, t, next) {
  if (t.closest('[data-open-review-queue]')) {
    const queue = getReviewQueueComments();
    if (queue.length > 0) {
      openReviewQueueComment(queue[0]);
    } else {
      toast('No threads waiting for review');
    }
    return;
  }

  const jumpQueueBtn = t.closest('[data-jump-queue-id]');
  if (jumpQueueBtn) {
    const qid = jumpQueueBtn.dataset.jumpQueueId;
    const targetC = state.comments.find((c) => c.id === qid);
    if (targetC) openReviewQueueComment(targetC);
    return;
  }

  const scopeBtn = t.closest('[data-review-scope]');
  if (scopeBtn) {
    const nextScope = scopeBtn.dataset.reviewScope === 'all' ? 'all' : 'screen';
    state.drawerTab = 'threads';
    state.reviewScope = nextScope;
    if (nextScope === 'all') {
      refreshAllCommentsOrder(state.comments);
    }
    syncUrl();
    render(true);
    return;
  }

  const dsSecBtn = t.closest('[data-select-ds-section]');
  if (dsSecBtn) {
    const sec = !state.tokenLabEnabled
      ? 'components'
      : dsSecBtn.dataset.selectDsSection === 'components'
        ? 'components'
        : 'tokens';
    state.sidebarWorld = 'design_system';
    state.dsSection = sec;
    if (sec === 'tokens' && state.tokenLabEnabled) {
      fetchTasteRulesForContext({});
      if (state.level === 'inbox') {
        state.drawerTab = 'tokens';
        state.hideRightDrawer = false;
        refreshLiveTokensFromStage();
        render(true);
        return;
      }
      state.selectedSubchapterId = ALL_PRODUCT_VIEW;
    } else {
      const firstSb = state.subchapters.find((s) => isStorybookChapterId(s.chapterId));
      if (state.level === 'inbox') {
        backToMap(firstSb ? firstSb.id : null, true);
        return;
      }
      if (firstSb) {
        state.selectedSubchapterId = firstSb.id;
        state.lastMapSubchapterId = firstSb.id;
        state.expandedChapters.add(firstSb.chapterId);
      }
    }
    render(false);
    return;
  }

  const openTokBtn = t.closest('[data-open-tokens-on-screen]');
  if (openTokBtn) {
    if (!state.tokenLabEnabled) return;
    const targetSid = openTokBtn.dataset.openTokensOnScreen;
    state.sidebarWorld = 'design_system';
    state.dsSection = 'tokens';
    state.drawerTab = 'tokens';
    state.hideRightDrawer = false;
    openInbox(targetSid, false, { tab: 'tokens' });
    return;
  }

  const copyTokBtn = t.closest('[data-copy-token-val]');
  if (copyTokBtn) {
    const rawVal = copyTokBtn.dataset.copyTokenVal || '';
    if (rawVal) {
      navigator.clipboard?.writeText?.(rawVal).catch(() => {});
      const tokName = rawVal.split(':')[0] || 'token';
      toast(`Copied ${tokName}`);
    }
    return;
  }
  return next();
}
