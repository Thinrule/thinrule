import { applyBoardI18n } from '../../i18n.js';
import { $ } from '../core/dom.js';
import { state } from '../core/store.js';
import { isAllReviewScope } from '../navigation/history.js';
import { reapplyPinRegionCursorHole } from '../pins/cursor.js';
import { positionFloatingPinPanels } from '../pins/floating.js';
import { bindLiveOverlay } from '../pins/overlay.js';
import { flushPendingCommentScroll } from '../threads/order.js';
import { bindFocusTreeSearch } from './filmstrip.js';
import { renderInboxLevel } from './inbox.js';
import { frameSession } from './lifecycle.js';
import { bindFrameResizeHandles } from './resize.js';
import { applyDesktopScale } from './scale.js';
import { bindCompareSlider } from './slider.js';

export function patchLiveFrame({ nextTwoUp, shouldRestoreDrawerScroll, prevDrawerScroll, nextDrawerKey }) {
  if (state.level === 'inbox' && state.lastIframeScreenId === state.activeScreenId && $('live-frame-box') && !nextTwoUp) {
    const layout = document.querySelector('.inbox-layout');
    if (layout) {
      layout.classList.toggle('show-dock-hotkeys', state.showDockHotkeys);
      layout.classList.toggle('is-comparing', Boolean(state.compareMode));
      layout.classList.toggle('hide-left', Boolean(state.hideLeftRail));
      layout.classList.toggle('hide-right', Boolean(state.hideRightDrawer));
      if (!state.hideLeftRail) layout.classList.remove('peek-left');
      if (!state.hideRightDrawer) layout.classList.remove('peek-right');
    }

    const prevFilmListScroll = document.querySelector('.inbox-filmstrip .film-list')?.scrollTop || 0;
    const tmp = document.createElement('div');
    tmp.innerHTML = renderInboxLevel();
    const overlay = $('live-overlay');
    const newOverlay = tmp.querySelector('#live-overlay');
    const fallbackHasActive = isAllReviewScope()
      ? Boolean(state.expandedAllCommentId && state.activeCommentId === state.expandedAllCommentId)
      : Boolean(state.activeCommentId);
    overlay.className = newOverlay ? newOverlay.className : `live-overlay ${state.cursorMode === 'comment' ? 'mode-comment' : 'mode-interact'} ${fallbackHasActive ? 'has-active-comment' : ''}`;
    overlay.innerHTML = newOverlay ? newOverlay.innerHTML : '';
    reapplyPinRegionCursorHole();
    const liveBox = $('live-frame-box');
    const frameWrap = $('frame-stage-wrap');
    if (frameWrap) {
      const oldHead = frameWrap.querySelector('#dev-swipe-head');
      const newHead = tmp.querySelector('#dev-swipe-head');
      if (oldHead && newHead) oldHead.replaceWith(newHead);
      else if (oldHead && !newHead) oldHead.remove();
      else if (!oldHead && newHead && liveBox) liveBox.before(newHead);
      frameWrap.classList.toggle('has-dev-swipe-head', Boolean(newHead));
    }
    if (liveBox) {
      const existingCompare = liveBox.querySelector('#compare-stage-overlay');
      const newCompare = tmp.querySelector('#compare-stage-overlay');
      const sameLiveCompare =
        existingCompare &&
        newCompare &&
        existingCompare.dataset.compareUrl &&
        existingCompare.dataset.compareUrl === newCompare.dataset.compareUrl;
      if (sameLiveCompare) {
        existingCompare.style.setProperty('--compare-pos', newCompare.style.getPropertyValue('--compare-pos'));
        existingCompare.style.setProperty('--compare-pos-num', newCompare.style.getPropertyValue('--compare-pos-num'));
        existingCompare.style.setProperty('--compare-knob-y', newCompare.style.getPropertyValue('--compare-knob-y'));
      } else {
        existingCompare?.remove();
        if (newCompare) overlay.before(newCompare);
      }
      liveBox.classList.toggle('is-comparing', Boolean(newCompare));
      liveBox.classList.toggle('is-dev-swipe-box', Boolean(newCompare?.classList?.contains('is-dev-swipe')));
      if (layout) layout.classList.toggle('is-comparing', Boolean(newCompare));
      if (newCompare) applyDesktopScale();
      const oldStageSeal = liveBox.querySelector('#tr-stage-verify-seal');
      const newStageSeal = tmp.querySelector('#tr-stage-verify-seal');
      if (oldStageSeal && newStageSeal) oldStageSeal.replaceWith(newStageSeal);
      else if (oldStageSeal && !newStageSeal) oldStageSeal.remove();
      else if (!oldStageSeal && newStageSeal) liveBox.appendChild(newStageSeal);
    }
    const drawerEl = document.querySelector('.inbox-drawer');
    const filmEl = document.querySelector('.inbox-filmstrip');
    if (drawerEl) {
      const savedReplyDrafts = new Map();
      let focusedReplyFormId = '';
      let focusedReplySelStart = null;
      let focusedReplySelEnd = null;
      drawerEl.querySelectorAll('[data-reply-form]').forEach((form) => {
        const fid = form.dataset.replyForm || '';
        const ta = form.querySelector('textarea');
        if (!fid || !ta) return;
        if (state.clearedReplyDraftIds?.has(fid)) {
          state.clearedReplyDraftIds.delete(fid);
          ta.value = '';
        } else if (ta.value) {
          savedReplyDrafts.set(fid, ta.value);
        }
        if (document.activeElement === ta) {
          focusedReplyFormId = fid;
          focusedReplySelStart = ta.selectionStart;
          focusedReplySelEnd = ta.selectionEnd;
        }
      });
      drawerEl.innerHTML = tmp.querySelector('.inbox-drawer').innerHTML;
      drawerEl.classList.toggle('mobile-open', state.mobileDrawer === 'comments');
      if (savedReplyDrafts.size > 0 || focusedReplyFormId) {
        drawerEl.querySelectorAll('[data-reply-form]').forEach((form) => {
          const fid = form.dataset.replyForm || '';
          const ta = form.querySelector('textarea');
          if (!fid || !ta) return;
          if (savedReplyDrafts.has(fid) && !ta.value) {
            ta.value = savedReplyDrafts.get(fid);
          }
          if (fid === focusedReplyFormId) {
            ta.focus({ preventScroll: true });
            if (focusedReplySelStart !== null && focusedReplySelEnd !== null) {
              try {
                ta.setSelectionRange(focusedReplySelStart, focusedReplySelEnd);
              } catch {}
            }
          }
        });
      }
      if (shouldRestoreDrawerScroll) {
        const nextDrawerScroll = drawerEl.querySelector('.drawer-scroll');
        if (nextDrawerScroll) nextDrawerScroll.scrollTop = prevDrawerScroll;
      }
      flushPendingCommentScroll();
    }
    frameSession.lastRenderedDrawerKey = nextDrawerKey;
    if (filmEl) {
      filmEl.innerHTML = tmp.querySelector('.inbox-filmstrip').innerHTML;
      filmEl.classList.toggle('mobile-open', state.mobileDrawer === 'nav');
      const nextFilmList = filmEl.querySelector('.film-list');
      if (nextFilmList) nextFilmList.scrollTop = prevFilmListScroll;
    }
    if (layout) {
      layout.querySelector('.mobile-backdrop')?.remove();
      const newBackdrop = tmp.querySelector('.mobile-backdrop');
      if (newBackdrop) layout.prepend(newBackdrop);
      layout.querySelector('.mobile-actions-sheet')?.remove();
      const newSheet = tmp.querySelector('.mobile-actions-sheet');
      if (newSheet) layout.append(newSheet);

      const oldPinTa = document.getElementById('new-pin-text');
      const prevPinDraft = oldPinTa ? oldPinTa.value : null;
      const prevPinFocused = Boolean(oldPinTa && document.activeElement === oldPinTa);
      const prevPinSelStart = prevPinFocused ? oldPinTa.selectionStart : null;
      const prevPinSelEnd = prevPinFocused ? oldPinTa.selectionEnd : null;

      const oldPop = layout.querySelector('.pin-thread-popover');
      const prevPopId = oldPop?.dataset?.pinPopover || '';
      const prevPopScroll = oldPop ? oldPop.scrollTop : 0;
      const oldPopTa = oldPop?.querySelector('[data-reply-form] textarea') || null;
      const prevPopDraft = oldPopTa ? oldPopTa.value : null;
      const prevPopFocused = Boolean(oldPopTa && document.activeElement === oldPopTa);

      const oldFloat = layout.querySelector('#floating-pin-layer');
      const newFloat = tmp.querySelector('#floating-pin-layer');
      if (oldFloat && newFloat) oldFloat.replaceWith(newFloat);
      else if (oldFloat && !newFloat) oldFloat.remove();
      else if (!oldFloat && newFloat) layout.append(newFloat);

      if (prevPinDraft !== null) {
        const nextPinTa = document.getElementById('new-pin-text');
        if (nextPinTa && !nextPinTa.value) {
          nextPinTa.value = prevPinDraft;
          if (prevPinFocused) {
            nextPinTa.focus();
            if (prevPinSelStart !== null && prevPinSelEnd !== null) {
              try {
                nextPinTa.setSelectionRange(prevPinSelStart, prevPinSelEnd);
              } catch {}
            }
          }
        }
      }
      if (prevPopId) {
        const escPopId = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(prevPopId) : prevPopId;
        const nextPop = layout.querySelector(`.pin-thread-popover[data-pin-popover="${escPopId}"]`);
        if (nextPop) {
          nextPop.scrollTop = prevPopScroll;
          const nextPopTa = nextPop.querySelector('[data-reply-form] textarea');
          if (state.clearedReplyDraftIds?.has(prevPopId)) {
            state.clearedReplyDraftIds.delete(prevPopId);
            if (nextPopTa) nextPopTa.value = '';
          } else if (nextPopTa && prevPopDraft) {
            nextPopTa.value = prevPopDraft;
            if (prevPopFocused) nextPopTa.focus();
          }
        }
      }
    }
    const oldRouteBar = document.querySelector('.route-bar');
    const newRouteBar = tmp.querySelector('.route-bar');
    if (oldRouteBar && newRouteBar) {
      oldRouteBar.innerHTML = newRouteBar.innerHTML;
    } else {
      const oldHint = document.querySelector('.stage-hint');
      const newHint = tmp.querySelector('.stage-hint');
      if (oldHint && newHint) oldHint.innerHTML = newHint.innerHTML;
    }
    const center = document.querySelector('.inbox-center');
    const oldBanner = center?.querySelector('.comment-mode-banner');
    const newBanner = tmp.querySelector('.comment-mode-banner');
    if (oldBanner && newBanner) oldBanner.replaceWith(newBanner);
    else if (oldBanner && !newBanner) oldBanner.remove();
    else if (!oldBanner && newBanner && center) {
      const rb = center.querySelector('.route-bar');
      if (rb) rb.after(newBanner);
    }
    const oldDraftCmp = center?.querySelector('#tr-draft-compare-bar');
    const newDraftCmp = tmp.querySelector('#tr-draft-compare-bar');
    if (oldDraftCmp && newDraftCmp) oldDraftCmp.replaceWith(newDraftCmp);
    else if (oldDraftCmp && !newDraftCmp) oldDraftCmp.remove();
    else if (!oldDraftCmp && newDraftCmp && center) {
      const anchor = center.querySelector('.comment-mode-banner') || center.querySelector('.route-bar');
      if (anchor) anchor.after(newDraftCmp);
    }
    const oldCrashBanner = center?.querySelector('#stage-crash-banner');
    const newCrashBanner = tmp.querySelector('#stage-crash-banner');
    if (oldCrashBanner && newCrashBanner) oldCrashBanner.replaceWith(newCrashBanner);
    else if (oldCrashBanner && !newCrashBanner) oldCrashBanner.remove();
    else if (!oldCrashBanner && newCrashBanner && center) {
      const scrollEl = center.querySelector('#stage-scroll');
      if (scrollEl) scrollEl.before(newCrashBanner);
    }
    const oldStoryBar = center?.querySelector('#screen-story-bar');
    const newStoryBar = tmp.querySelector('#screen-story-bar');
    const oldDock = center?.querySelector('.canvas-dock');
    const newDock = tmp.querySelector('.canvas-dock');
    const oldCmpKbd = center?.querySelector('.compare-kbd-strip');
    const newCmpKbd = tmp.querySelector('.compare-kbd-strip');
    if (oldCmpKbd && newCmpKbd) oldCmpKbd.replaceWith(newCmpKbd);
    else if (oldCmpKbd && !newCmpKbd) oldCmpKbd.remove();
    else if (!oldCmpKbd && newCmpKbd && oldDock) oldDock.before(newCmpKbd);
    if (oldStoryBar && newStoryBar) oldStoryBar.replaceWith(newStoryBar);
    else if (oldStoryBar && !newStoryBar) oldStoryBar.remove();
    else if (!oldStoryBar && newStoryBar && oldDock) oldDock.before(newStoryBar);
    if (oldDock && newDock) oldDock.replaceWith(newDock);
    const oldShortcuts = center?.querySelector('.shortcuts-anchor');
    const newShortcuts = tmp.querySelector('.shortcuts-anchor');
    if (oldShortcuts && newShortcuts) oldShortcuts.replaceWith(newShortcuts);
    const oldMobBar = center?.querySelector('.mobile-stage-bar');
    const newMobBar = tmp.querySelector('.mobile-stage-bar');
    if (oldMobBar && newMobBar) oldMobBar.replaceWith(newMobBar);
    bindFocusTreeSearch();
    bindLiveOverlay();
    bindFrameResizeHandles();
    bindCompareSlider();
    if (state.locale && state.locale !== 'en') {
      applyBoardI18n(document.body, state.locale);
    }
    positionFloatingPinPanels();
    requestAnimationFrame(() => {
      applyDesktopScale();
      positionFloatingPinPanels();
    });
    return true;
  }
}
