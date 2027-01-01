import { sanitizeDevPreviewUrl } from '../../dev-parity.js';
import { actions } from '../core/actions.js';
import { $, toast } from '../core/dom.js';
import { preferences } from '../core/state.js';
import { state } from '../core/store.js';
import { applyPreviewThemeToIframes } from '../core/theme.js';
import { syncUrl } from '../navigation/history.js';
import { patchIframeHistoryOnce } from '../navigation/live-route.js';
import { backToMap } from '../navigation/map.js';
import { getScreen } from '../navigation/screens.js';
import { clearPinRegionCursorHole, lastHoleUpdateTs, reapplyPinRegionCursorHole, updatePinRegionCursorHole } from '../pins/cursor.js';
import { reanchorVisiblePins } from '../pins/reanchor.js';
import { toggleCleanViewMode, toggleFullscreenPanels, toggleLeftPanel, toggleRightPanel } from './panels.js';
import { applyDesktopScale } from './scale.js';

export function syncLiveFrame({ iframe, checkIframeRoute, runSectionScrollSpy, scrollLiveIframeToSection }) {
  try {
    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!doc || !doc.body) return;
    if (win && !win._thinruleRouteBound) {
      win._thinruleRouteBound = true;
      win.addEventListener('hashchange', checkIframeRoute);
      win.addEventListener('popstate', checkIframeRoute);
      patchIframeHistoryOnce(win, checkIframeRoute);
      win.addEventListener(
        'scroll',
        () => {
          const b = $('live-frame-box');
          if (b) b.style.setProperty('--frame-scroll-y', `${win.scrollY || 0}px`);
          reapplyPinRegionCursorHole();
          runSectionScrollSpy();
        },
        { passive: true }
      );
      win.addEventListener(
        'pointermove',
        (ev) => {
          const ir = iframe.getBoundingClientRect();
          const scaleX = iframe.offsetWidth ? ir.width / iframe.offsetWidth : 1;
          const scaleY = iframe.offsetHeight ? ir.height / iframe.offsetHeight : 1;
          updatePinRegionCursorHole(ir.left + ev.clientX * scaleX, ir.top + ev.clientY * scaleY);
        },
        { passive: true }
      );
      win.addEventListener(
        'pointerleave',
        () => {
          const leftAt = performance.now();
          setTimeout(() => {
            if (lastHoleUpdateTs <= leftAt) clearPinRegionCursorHole();
          }, 60);
        },
        { passive: true }
      );
    } else if (win) {
      patchIframeHistoryOnce(win, checkIframeRoute);
    }
    const curScForScroll = getScreen(state.activeScreenId);
    if (curScForScroll && (curScForScroll.sectionId || curScForScroll.scrollSelector)) {
      scrollLiveIframeToSection(curScForScroll, 'auto');
    }
    checkIframeRoute();
    reanchorVisiblePins();
    applyPreviewThemeToIframes();
    actions.attachLiveIframeTextEditHandlers(iframe, doc);
    if (!doc._thinruleContextMenu) {
      doc._thinruleContextMenu = true;
      let rightDownPos = null;
      doc.addEventListener(
        'pointerdown',
        (ev) => {
          actions.dismissBoardOverlaysFromIframe();
          rightDownPos = ev.button === 2 ? { x: ev.clientX, y: ev.clientY, dragged: false } : null;
        },
        { capture: true, passive: true }
      );
      doc.addEventListener(
        'pointermove',
        (ev) => {
          if (!rightDownPos) return;
          if (Math.hypot(ev.clientX - rightDownPos.x, ev.clientY - rightDownPos.y) > 4) {
            rightDownPos.dragged = true;
            actions.closeLiveElementContextMenu();
          }
        },
        { capture: true, passive: true }
      );
      const resetRightDown = () => { rightDownPos = null; };
      doc.addEventListener('pointerup', resetRightDown, { capture: true, passive: true });
      doc.addEventListener('pointercancel', resetRightDown, { capture: true, passive: true });
      doc.addEventListener('contextmenu', (ev) => {
        const activeSc = getScreen(state.activeScreenId);
        const dragDist = rightDownPos ? Math.hypot(ev.clientX - rightDownPos.x, ev.clientY - rightDownPos.y) : 0;
        if (!activeSc || state.level !== 'inbox') return;
        if (ev.shiftKey || rightDownPos?.dragged || actions.shouldSkipLiveContextMenu(ev.target, dragDist)) return;
        const ir = iframe.getBoundingClientRect();
        const scale = Number(iframe.dataset.boardScale || 1) || 1;
        const hostClientX = ir.left + ev.clientX * scale;
        const hostClientY = ir.top + ev.clientY * scale;
        ev.preventDefault();
        actions.openLiveElementContextMenu({ iframe, doc, targetEl: ev.target, hostClientX, hostClientY, sc: activeSc });
      });
    }
    const prevTokSig = actions.getLiveTokensSignature(state.liveTokensCache);
    actions.refreshLiveTokensFromStage();
    if (state.drawerTab === 'tokens' && actions.getLiveTokensSignature(state.liveTokensCache) !== prevTokSig) {
      actions.render(true);
    }
    if (!doc._thinruleKeys) {
      doc._thinruleKeys = true;
      doc.addEventListener('keydown', async (ev) => {
        if (ev.repeat) return;
        const tag = doc.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || doc.activeElement?.isContentEditable) return;
        if (state.compareMode && (await actions.handleCompareTiergraderKeydown(ev))) return;
        if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
        const k = (ev.key || '').toLowerCase();
        const code = ev.code || '';
        if (code === 'KeyC' || k === 'c') {
          ev.preventDefault();
          actions.cancelLiveInlineTextEdit({ keepDraft: false });
          if (state.compareMode) {
            actions.exitVariantCompareMode();
            syncUrl();
          }
          state.cursorMode = 'comment';
          actions.syncIframeEditModeFlag();
          toast('Comment mode (C)');
          actions.render(true);
        } else if (code === 'KeyX' || k === 'x' || k === 'ч') {
          const sc = getScreen(state.activeScreenId);
          if (sc && (state.devPreviewAvailable || sanitizeDevPreviewUrl(sc.devAppUrl || '', state.devParity?.devTarget?.baseUrl || '') || sc.defaultDevScope)) {
            ev.preventDefault();
            if (ev.shiftKey) {
              const nextLayout = state.devCompareMode ? (state.devCompareLayout === 'swipe' ? '2up' : 'swipe') : 'swipe';
              actions.setDevCompareLayout(nextLayout);
            } else {
              actions.toggleDevCompareMode();
            }
          }
        } else if (code === 'KeyE' || k === 'e') {
          ev.preventDefault();
          actions.enterEditTextMode();
        } else if (code === 'KeyH' || k === 'h') {
          ev.preventDefault();
          actions.cancelLiveInlineTextEdit({ keepDraft: false });
          toggleCleanViewMode();
        } else if (code === 'KeyV' || k === 'v') {
          ev.preventDefault();
          actions.cancelLiveInlineTextEdit({ keepDraft: false });
          if (state.compareMode) {
            actions.exitVariantCompareMode();
            syncUrl();
          }
          state.cursorMode = 'interact';
          state.pendingPin = null;
          actions.syncIframeEditModeFlag();
          toast('Interact mode (V)');
          actions.render(true);
        } else if (ev.key === '[') {
          ev.preventDefault();
          toggleLeftPanel();
        } else if (ev.key === ']') {
          ev.preventDefault();
          toggleRightPanel();
        } else if (code === 'KeyS' || k === 's') {
          ev.preventDefault();
          state.showStoryCaptions = !state.showStoryCaptions;
          try {
            preferences.setItem('board_story_cc', state.showStoryCaptions ? '1' : '0');
          } catch {
            // ignore
          }
          toast(state.showStoryCaptions ? 'CC: User story shown' : 'CC: User story hidden');
          actions.render(true);
        } else if (code === 'KeyF' || k === 'f') {
          ev.preventDefault();
          toggleFullscreenPanels();
        } else if (ev.key === '?' || (ev.shiftKey && code === 'Slash')) {
          ev.preventDefault();
          state.openPopover = state.openPopover === 'shortcuts' ? null : 'shortcuts';
          actions.render(true);
        } else if (ev.key === 'Escape') {
          if (actions.isLiveElementContextMenuOpen()) {
            ev.preventDefault();
            actions.closeLiveElementContextMenu();
          } else if (state.openPopover) {
            ev.preventDefault();
            state.openPopover = null;
            actions.render(true);
          } else if (state.comparePickerOpen) {
            ev.preventDefault();
            state.comparePickerOpen = false;
            actions.render(true);
          } else if (actions.getInlineEdit()) {
            actions.cancelLiveInlineTextEdit({ keepDraft: false });
          } else if (state.inlinePopoverCommentId) {
            delete state.inlinePopoverDragPos[state.inlinePopoverCommentId];
            state.inlinePopoverCommentId = null;
            actions.render(true);
          } else if (state.pendingPin) {
            state.pendingPin = null;
            actions.render(true);
          } else if (state.cursorMode === 'comment' || state.cursorMode === 'edit_text') {
            state.cursorMode = 'interact';
            actions.syncIframeEditModeFlag();
            actions.render(true);
          } else if (state.mobileDrawer) {
            state.mobileDrawer = null;
            actions.render(true);
          } else {
            backToMap();
          }
        }
      });
    }
    if ($('live-frame-box')?.classList.contains('is-desktop-1440')) {
      applyDesktopScale();
    } else {
      const h = Math.max(680, doc.documentElement.scrollHeight + 32);
      iframe.style.blockSize = `${Math.min(h, 2400)}px`;
    }
  } catch {
    // ignore
  }
}
