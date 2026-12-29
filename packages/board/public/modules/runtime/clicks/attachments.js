import { $, toast } from '../../core/dom.js';
import { preferences } from '../../core/state.js';
import { state } from '../../core/store.js';
import { getEffectiveStageMode, getScreenVariants } from '../../navigation/entries.js';
import { isAllReviewScope } from '../../navigation/history.js';
import { getCurrentLiveAppRoute } from '../../navigation/live-route.js';
import { getActiveLiveSource, getActivePreset, getScreen } from '../../navigation/screens.js';
import { render } from '../../stage/render.js';
import { refreshPendingPinShotDom, triggerAttachShotPicker } from '../../threads/attachments.js';
import { refreshThreadHistoryModalIfOpen } from '../../threads/history.js';
import { closeShotLightbox, lightboxGallery, openShotLightbox, renderShotLightboxContent, stepShotLightbox } from '../../threads/lightbox.js';
import { buildScreenLightboxItems } from '../../utils/shots.js';

export function clickAttachments(e, t, next) {
  const attachShotBtn = t.closest('[data-attach-shot]');
  if (attachShotBtn) {
    e.preventDefault();
    e.stopPropagation();
    triggerAttachShotPicker(attachShotBtn.dataset.attachShot);
    return;
  }

  const removePinShotBtn = t.closest('[data-remove-pin-shot]');
  if (removePinShotBtn) {
    e.stopPropagation();
    if (state.pendingPin && Array.isArray(state.pendingPin.attachments)) {
      const rmIdx = Number(removePinShotBtn.dataset.removeIdx || 0);
      const removed = state.pendingPin.attachments.splice(rmIdx, 1)[0];
      if (removed?.isAuto) state.pendingPin.autoShotRemoved = true;
      refreshPendingPinShotDom();
    }
    return;
  }

  const removeReplyShotBtn = t.closest('[data-remove-reply-shot]');
  if (removeReplyShotBtn) {
    e.stopPropagation();
    const cid = removeReplyShotBtn.dataset.removeReplyShot;
    const rmIdx = Number(removeReplyShotBtn.dataset.removeIdx || 0);
    if (Array.isArray(state.replyAttachments[cid])) {
      state.replyAttachments[cid].splice(rmIdx, 1);
      if (state.replyAttachments[cid].length === 0) delete state.replyAttachments[cid];
    } else {
      delete state.replyAttachments[cid];
    }
    render(true);
    return;
  }

  const lbModeBtn = t.closest('[data-lightbox-mode]');
  if (lbModeBtn) {
    e.stopPropagation();
    const nextMode = lbModeBtn.dataset.lightboxMode;
    if (nextMode === 'single' || nextMode === 'swipe' || nextMode === 'diff') {
      lightboxGallery.mode = nextMode;
      renderShotLightboxContent();
    }
    return;
  }

  const lbStepBtn = t.closest('[data-lightbox-step]');
  if (lbStepBtn) {
    e.stopPropagation();
    stepShotLightbox(Number(lbStepBtn.dataset.lightboxStep) || 1);
    return;
  }

  if (t.closest('[data-toggle-shot-mode]')) {
    e.stopPropagation();
    state.shotPreviewMode = state.shotPreviewMode === 'expanded' ? 'compact' : 'expanded';
    try {
      preferences.setItem('board_shot_preview_mode', state.shotPreviewMode);
    } catch {
      // ignore storage quota errors
    }
    render(true);
    refreshThreadHistoryModalIfOpen();
    toast(state.shotPreviewMode === 'compact' ? 'Screenshots collapsed to thumbnails' : 'Screenshots expanded');
    return;
  }

  const openShotBtn = t.closest('[data-open-shot-lightbox]');
  if (openShotBtn) {
    e.stopPropagation();
    const clickedUrl = openShotBtn.dataset.openShotLightbox;
    const clickedTitle = openShotBtn.dataset.shotTitle || '';
    const screenItems = state.activeScreenId ? buildScreenLightboxItems(state.activeScreenId) : [];
    const matchedIdx = screenItems.findIndex((it) => it.url === clickedUrl);
    if (screenItems.length > 0 && matchedIdx >= 0) {
      openShotLightbox(clickedUrl, clickedTitle, screenItems, matchedIdx);
      return;
    }
    let galleryUrls = null;
    if (openShotBtn.dataset.shotGallery) {
      try {
        galleryUrls = JSON.parse(openShotBtn.dataset.shotGallery);
      } catch {
        galleryUrls = null;
      }
    }
    openShotLightbox(
      clickedUrl,
      clickedTitle,
      galleryUrls,
      Number(openShotBtn.dataset.shotIndex || 0)
    );
    return;
  }

  if (t.closest('[data-toggle-story-cc]')) {
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    const variants = getScreenVariants(sc);
    if (variants.length >= 2) {
      const vgId = sc.variantGroup?.id || sc.id;
      if (state.dismissedVariantGroups.has(vgId)) {
        state.dismissedVariantGroups.delete(vgId);
        state.storyBarExpanded = false;
      } else {
        state.dismissedVariantGroups.add(vgId);
      }
    } else {
      state.showStoryCaptions = !state.showStoryCaptions;
      try {
        preferences.setItem('board_story_cc', state.showStoryCaptions ? '1' : '0');
      } catch {
        // ignore storage errors
      }
    }
    render(true);
    return;
  }

  const cmtStoryBtn = t.closest('[data-comment-story]');
  const toggleStoryBtn = t.closest('[data-toggle-story-bar]');
  if (toggleStoryBtn) {
    e.stopPropagation();
    state.storyBarExpanded = !state.storyBarExpanded;
    render(true);
    return;
  }
  if (cmtStoryBtn) {
    e.stopPropagation();
    const sc = getScreen(state.activeScreenId);
    if (sc) {
      const shortName = String(sc.title || sc.id).split(' · ')[0];
      const activePreset = getActivePreset(sc);
      state.pendingPin = {
        pinX: 50,
        pinY: 86,
        pinW: 0,
        pinH: 0,
        nativeY: null,
        nativeH: null,
        componentKey: `User story · ${shortName}`,
        domAnchor: null,
        appRoute: getEffectiveStageMode(sc) === 'live' && getActiveLiveSource(sc) === 'app' ? getCurrentLiveAppRoute(sc) : '',
        appViewState: '',
        stageMode: getEffectiveStageMode(sc),
        liveSource: getActiveLiveSource(sc) || '',
        demoMode: state.demoMode || '',
        presetId: activePreset?.id || '',
        attachments: [],
        autoShotRemoved: true,
        shotPromise: null,
      };
      if (!isAllReviewScope()) state.drawerTab = 'threads';
      render(true);
      setTimeout(() => $('new-pin-text')?.focus(), 20);
    }
    return;
  }

  if (t.closest('[data-close-shot-lightbox]') || t.id === 'shot-lightbox') {
    e.stopPropagation();
    closeShotLightbox();
    return;
  }
  return next();
}
