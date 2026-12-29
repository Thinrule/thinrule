import { getCommentStatus } from '../utils/status.js';
import { state } from '../core/store.js';
import {
  applyViewportFromUrlParams,
  formatViewportQueryValue,
  getScrollBehavior,
  isMobileViewport,
  restoreCommentViewport,
} from '../utils/viewport.js';
import { resolveScreenId, getScreen, getActivePreset, getActiveLiveSource } from './screens.js';
import { getValidVariantsForGroup, findVariantGroupById } from './variants.js';
import { getScreenVariants, getEffectiveStageMode } from './entries.js';
import { focusCommentOnStage } from './focus.js';
import { getLiveCommentsFor } from '../utils/screen-status.js';
import { actions } from '../core/actions.js';

let commentHighlightTimer = null;

export function triggerCommentHighlight(commentId) {
  if (!commentId) return;
  state.highlightedCommentId = commentId;
  clearTimeout(commentHighlightTimer);
  let userTouchedScroll = false;
  const scrollEl = document.querySelector('.inbox-drawer .drawer-scroll');
  const markUserScroll = () => {
    userTouchedScroll = true;
  };
  if (scrollEl) {
    scrollEl.addEventListener('wheel', markUserScroll, { once: true, passive: true });
    scrollEl.addEventListener('touchstart', markUserScroll, { once: true, passive: true });
  }
  const scrollToCard = (behavior = getScrollBehavior('smooth')) => {
    if (userTouchedScroll) return;
    actions.scrollCommentCardToTop(commentId, { behavior: getScrollBehavior(behavior) });
  };
  requestAnimationFrame(() => {
    scrollToCard(getScrollBehavior('smooth'));
    setTimeout(() => {
      if (scrollEl) {
        scrollEl.removeEventListener('wheel', markUserScroll);
        scrollEl.removeEventListener('touchstart', markUserScroll);
      }
      scrollToCard(getScrollBehavior('smooth'));
    }, 220);
  });
  commentHighlightTimer = setTimeout(() => {
    if (state.highlightedCommentId === commentId) {
      state.highlightedCommentId = null;
      document
        .querySelectorAll('.is-deeplink-highlight')
        .forEach((el) => el.classList.remove('is-deeplink-highlight'));
    }
  }, 2800);
}

export function buildCommentDeepLinkUrl(c) {
  if (!c) return window.location.href;
  const url = new URL(window.location.origin + window.location.pathname);
  if (state.projectId && state.projectId !== state.defaultProject) {
    url.searchParams.set('project', state.projectId);
  }
  const canonicalSid = resolveScreenId(c.screenId) || state.activeScreenId;
  const sc = getScreen(canonicalSid);
  if (canonicalSid) url.searchParams.set('screen', canonicalSid);
  const stageMode = c.stageMode || (sc ? getEffectiveStageMode(sc) : 'live');
  if (stageMode === 'live' || stageMode === 'shots') url.searchParams.set('mode', stageMode);
  const liveSource = c.liveSource || (sc ? getActiveLiveSource(sc) : '');
  if (stageMode === 'live' && liveSource) url.searchParams.set('source', liveSource);
  if (stageMode === 'live' && liveSource === 'app') {
    const presetId = c.presetId || (sc ? getActivePreset(sc)?.id : '');
    if (presetId) url.searchParams.set('preset', presetId);
    if (c.demoMode) url.searchParams.set('demo', c.demoMode);
  }
  const vpVal = formatViewportQueryValue(c);
  if (vpVal) url.searchParams.set('viewport', vpVal);
  url.searchParams.set('comment', c.uid || c.id);
  return url.toString();
}

// A screen can have both live variants and saved Before images.
export function openSnapshotLink(params, pushHistory = false) {
  const snapshot = params.get('snapshot');
  if (!snapshot || params.get('mode') !== 'compare' || state.boardEdition === 'free') return false;
  const id = resolveScreenId(params.get('screen'));
  const sc = state.screens.find(item => item.id === id);
  if (!sc) return false;
  actions.openInbox(id, pushHistory, {
    mode: 'live', source: params.get('source'), preset: params.get('preset'),
    demo: params.get('demo'), tab: params.get('tab'), appRoute: params.get('route'),
    activeCommentId: params.get('comment'), urlCommentId: params.get('comment'), snapshot,
  }, pushHistory);
  return true;
}

export function openVariantGroupDeepLink(groupId, urlParams = null, pushHistory = false) {
  const vg = findVariantGroupById(groupId, true);
  if (!vg) return false;
  const valid = getValidVariantsForGroup(vg);
  if (valid.length < 2) return false;
  const memberIds = new Set(valid.filter((v) => v.isScreenBacked && v.screenId).map((v) => v.screenId));
  const vgHosts = Array.isArray(vg.hostScreenIds)
    ? vg.hostScreenIds.filter(Boolean)
    : vg.hostScreenId
      ? [vg.hostScreenId]
      : [];
  if (state.level === 'inbox' && state.activeScreenId && !memberIds.has(state.activeScreenId)) {
    state.variantReturnHostId = state.activeScreenId;
  } else if (!state.variantReturnHostId && vgHosts.length > 0) {
    const firstHost = vgHosts.find((id) => id && !memberIds.has(id) && state.screens.some((s) => s.id === id));
    if (firstHost) state.variantReturnHostId = firstHost;
  }
  applyViewportFromUrlParams(urlParams);
  const requestedVariant = String(urlParams?.get('variant') || '').trim().toUpperCase();
  const requestedScreen = urlParams?.get('screen') ? resolveScreenId(urlParams.get('screen')) : '';
  const chosenVariant =
    (requestedVariant && valid.find((v) => String(v.key || '').toUpperCase() === requestedVariant)) ||
    (requestedScreen && valid.find((v) => v.screenId === requestedScreen)) ||
    valid.find((v) => v.recommended) ||
    valid[0];
  const hostSc =
    vgHosts.map((id) => state.screens.find((s) => s.id === resolveScreenId(id))).find(Boolean) ||
    null;
  const targetSc =
    (chosenVariant.isScreenBacked && chosenVariant.screenId
      ? state.screens.find((s) => s.id === chosenVariant.screenId)
      : null) ||
    hostSc ||
    (chosenVariant.screenId ? state.screens.find((s) => s.id === chosenVariant.screenId) : null) ||
    state.screens[0];
  if (!targetSc) return false;
  const wantsCompare = String(urlParams?.get('mode') || '').toLowerCase() === 'compare';
  const compareViewParam = String(urlParams?.get('compareView') || '').toLowerCase() === 'swipe' ? 'swipe' : '2up';
  if (wantsCompare) {
    actions.openInbox(targetSc.id, false, { preset: urlParams?.get('preset') || undefined }, pushHistory);
    actions.activateVariantSplitCompare(targetSc, null, null, { layout: compareViewParam });
    return true;
  }
  const keepDynamicRef = !chosenVariant.isScreenBacked ? chosenVariant.refId : null;
  if (keepDynamicRef) state.activeDynamicVariantRef = keepDynamicRef;
  actions.openInbox(
    targetSc.id,
    false,
    {
      mode: urlParams?.get('mode') || 'live',
      source: urlParams?.get('source'),
      preset: urlParams?.get('preset'),
      demo: urlParams?.get('demo'),
      tab: urlParams?.get('tab'),
      ...(keepDynamicRef ? { keepDynamicVariantRef: true } : {}),
    },
    pushHistory
  );
  return true;
}

export function openCommentDeepLink(commentId, urlParams = null, pushHistory = false) {
  if (!commentId) return false;
  const upperRef = String(commentId).trim().toUpperCase();
  const cObj = state.comments.find((c) => c && (c.id === commentId || (c.uid && String(c.uid).toUpperCase() === upperRef)));
  if (!cObj) return false;
  const canonicalSid = resolveScreenId(cObj.screenId) || resolveScreenId(urlParams?.get('screen'));
  const qGroup = urlParams?.get('group') || cObj.variantGroupId || '';
  const reqVar = String(urlParams?.get('variant') || '').trim().toUpperCase();
  const vgForLink = qGroup ? findVariantGroupById(qGroup, true) : null;
  const vgValid = vgForLink ? getValidVariantsForGroup(vgForLink) : [];
  const chosenVar = reqVar ? vgValid.find((v) => String(v.key || '').toUpperCase() === reqVar) : null;
  const effectiveSid = (chosenVar?.isScreenBacked && chosenVar.screenId ? resolveScreenId(chosenVar.screenId) : '') || canonicalSid;
  const targetSc = state.screens.find((s) => s.id === effectiveSid);
  if (!targetSc) return false;
  restoreCommentViewport(cObj, urlParams);
  const isVariantTargetOverride = Boolean(chosenVar && effectiveSid && effectiveSid !== canonicalSid);

  state.deepLinkedResolvedId = getCommentStatus(cObj) === 'resolved' ? cObj.id : null;
  if (state.commentStatusFilter !== 'all' && getCommentStatus(cObj) !== state.commentStatusFilter) {
    state.commentStatusFilter = 'all';
  }
  state.hideRightDrawer = false;
  if (!isMobileViewport() && window.innerWidth < 1180 && !state.leftRailUserToggled) {
    state.hideLeftRail = true;
  }
  if (isMobileViewport()) {
    state.mobileDrawer = 'comments';
  }

  const rawTab = urlParams?.get('tab') || '';
  const targetTab =
    rawTab === 'all_comments' || rawTab === 'all'
      ? 'all_comments'
      : cObj.bucket === 'claude-archive'
        ? 'archive'
        : 'threads';
  if (targetTab === 'all_comments') {
    state.expandedAllCommentId = cObj.id;
  }

  state.highlightedCommentId = cObj.id;
  const sameScreen = state.level === 'inbox' && state.activeScreenId === targetSc.id;
  actions.requestScrollCommentToTop(cObj.id, { behavior: sameScreen ? 'smooth' : 'instant' });
  if (sameScreen) {
    if (targetTab === 'all_comments') {
      state.drawerTab = 'threads';
      state.reviewScope = 'all';
    } else {
      state.drawerTab = targetTab;
      if (targetTab === 'threads') state.reviewScope = 'screen';
    }
    state.activeCommentId = cObj.id;
    state.urlCommentId = cObj.id;
    focusCommentOnStage(cObj);
    triggerCommentHighlight(cObj.id);
    return true;
  }

  const wantsCompare =
    String(urlParams?.get('mode') || '').toLowerCase() === 'compare' ||
    String(urlParams?.get('compare') || '').toLowerCase() === '1' ||
    String(urlParams?.get('compare') || '').toLowerCase() === 'true';
  const compareViewParam = String(urlParams?.get('compareView') || '').toLowerCase() === 'swipe' ? 'swipe' : '2up';

  actions.openInbox(
    targetSc.id,
    pushHistory,
    {
      mode: wantsCompare ? 'live' : cObj.stageMode || urlParams?.get('mode') || undefined,
      source: cObj.liveSource || urlParams?.get('source') || undefined,
      preset: cObj.presetId || urlParams?.get('preset') || undefined,
      demo: cObj.demoMode || urlParams?.get('demo') || undefined,
      appRoute: isVariantTargetOverride ? undefined : (cObj.appRoute || urlParams?.get('route') || undefined),
      appViewState: isVariantTargetOverride ? undefined : (cObj.appViewState || undefined),
      tab: targetTab,
      activeCommentId: cObj.id,
      urlCommentId: cObj.id,
      keepDeepLinkedResolved: true,
    },
    false
  );
  if (wantsCompare) {
    const vgTargetSid = vgValid.find((v) => v.isScreenBacked && v.screenId)?.screenId || vgForLink?.hostScreenId || '';
    const compareTarget =
      (vgTargetSid ? state.screens.find((s) => s.id === resolveScreenId(vgTargetSid)) : null) || targetSc;
    if (getScreenVariants(compareTarget).length >= 2) {
      actions.activateVariantSplitCompare(compareTarget, null, null, {
        layout: compareViewParam,
        preserveCommentId: cObj.id,
      });
    } else if (actions.getCompareSources(targetSc, getActivePreset(targetSc), getLiveCommentsFor(targetSc.id)).length > 0) {
      if (state.devCompareMode) actions.exitDevCompareMode();
      state.compareMode = true;
      state.compareLayout = 'swipe';
      state.compareSourceId = `cmt:${cObj.id}`;
      state.comparePos = 50;
      actions.render(true);
    }
  }
  triggerCommentHighlight(cObj.id);
  return true;
}
