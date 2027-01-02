import { state } from '../core/store.js';
import { flushPendingCommentScroll } from '../threads/order.js';
import { bindFocusTreeSearch } from './filmstrip.js';
import { renderInboxLevel } from './inbox.js';
import { frameSession } from './lifecycle.js';
import { applyTwoUpScale } from './two-up.js';

export function patchComparisonGrid({ existingTwoUpGrid, nextTwoUp, shouldRestoreDrawerScroll, prevDrawerScroll, nextDrawerKey }) {
  if (state.level === 'inbox' && state.lastIframeScreenId === state.activeScreenId && existingTwoUpGrid && nextTwoUp) {
    const tmp = document.createElement('div');
    tmp.innerHTML = renderInboxLevel();
    const newTwoUpGrid = tmp.querySelector('#compare-twoup-grid');
    const sameTwoUpUrls =
      newTwoUpGrid &&
      existingTwoUpGrid.dataset.leftUrl === newTwoUpGrid.dataset.leftUrl &&
      existingTwoUpGrid.dataset.rightUrl === newTwoUpGrid.dataset.rightUrl;
    if (sameTwoUpUrls) {
      const layout = document.querySelector('.inbox-layout');
      if (layout) {
        layout.classList.toggle('show-dock-hotkeys', state.showDockHotkeys);
        layout.classList.toggle('hide-left', Boolean(state.hideLeftRail));
        layout.classList.toggle('hide-right', Boolean(state.hideRightDrawer));
        layout.classList.add('is-comparing');
        if (!state.hideLeftRail) layout.classList.remove('peek-left');
        if (!state.hideRightDrawer) layout.classList.remove('peek-right');
      }
      for (const side of ['left', 'right']) {
        const oldHead = existingTwoUpGrid.querySelector(`[data-twoup-head="${side}"]`);
        const newHead = newTwoUpGrid.querySelector(`[data-twoup-head="${side}"]`);
        if (oldHead && newHead) oldHead.replaceWith(newHead);
      }
      const prevFilmListScroll = document.querySelector('.inbox-filmstrip .film-list')?.scrollTop || 0;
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
      const oldRouteBar = document.querySelector('.route-bar');
      const newRouteBar = tmp.querySelector('.route-bar');
      if (oldRouteBar && newRouteBar) oldRouteBar.innerHTML = newRouteBar.innerHTML;
      const center = document.querySelector('.inbox-center');
      const oldDock = center?.querySelector('.canvas-dock');
      const newDock = tmp.querySelector('.canvas-dock');
      const oldCmpKbd = center?.querySelector('.compare-kbd-strip');
      const newCmpKbd = tmp.querySelector('.compare-kbd-strip');
      if (oldCmpKbd && newCmpKbd) oldCmpKbd.replaceWith(newCmpKbd);
      else if (oldCmpKbd && !newCmpKbd) oldCmpKbd.remove();
      else if (!oldCmpKbd && newCmpKbd && oldDock) oldDock.before(newCmpKbd);
      if (oldDock && newDock) oldDock.replaceWith(newDock);
      const oldMobBar = center?.querySelector('.mobile-stage-bar');
      const newMobBar = tmp.querySelector('.mobile-stage-bar');
      if (oldMobBar && newMobBar) oldMobBar.replaceWith(newMobBar);
      bindFocusTreeSearch();
      requestAnimationFrame(applyTwoUpScale);
      return true;
    }
  }
}
