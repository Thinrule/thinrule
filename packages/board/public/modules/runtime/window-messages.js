import { pollLiveSync } from '../api/events.js';
import { scheduleLiveDevParityScan } from '../compare/dev-parity.js';
import { $, getIframeTargetOrigin, postToLiveIframe, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { activeInlineTextEdit } from '../inline-edit/active.js';
import { cancelLiveInlineTextEdit, positionInlineTextBar, updateInlineTextBarUi } from '../inline-edit/bar.js';
import { dismissBoardOverlaysFromIframe, openLiveElementContextMenu } from '../inline-edit/context-menu.js';
import { syncIframeEditModeFlag } from '../inline-edit/mode.js';
import { saveLiveInlineTextEdit } from '../inline-edit/save.js';
import { startBridgeInlineTextEdit } from '../inline-edit/session.js';
import { syncLiveIframeTextEdits } from '../inline-edit/sync.js';
import { scrollStageToComment } from '../navigation/focus.js';
import { executeBoardHistoryNav } from '../navigation/history.js';
import { handleLiveIframeRouteSignal } from '../navigation/live-route.js';
import { getScreen } from '../navigation/screens.js';
import { getIframeViewSignature } from '../navigation/view-state.js';
import { reapplyPinRegionCursorHole } from '../pins/cursor.js';
import { pendingRegionInspectRequests } from '../pins/inspect.js';
import { frameSession } from '../stage/lifecycle.js';
import { render } from '../stage/render.js';
import { handleBoardHorizontalSwipeWheel } from '../stage/swipe-nav.js';
import { getTokenLab, loadTokenLab, stopTokenElementInspect } from '../tokens/lazy.js';
import { handleFrameHotkey } from './frame-hotkeys.js';

function trustedFrame(e) {
  const grid = $('compare-twoup-grid');
  const liveIframe = $('live-iframe');
  const twoUpLeftIframe = grid?.querySelector('.compare-twoup-iframe[data-twoup-side="left"]') || null;
  const twoUpRightIframe = grid?.querySelector('.compare-twoup-iframe[data-twoup-side="right"]') || null;
  const compareBeforeIframe = $('compare-stage-overlay')?.querySelector('.compare-before-iframe') || null;
  let iframe = null;
  let isFromTwoUpLeft = false;
  let isSecondaryCompare = false;
  if (liveIframe && e.source === liveIframe.contentWindow) {
    iframe = liveIframe;
  } else if (twoUpLeftIframe && e.source === twoUpLeftIframe.contentWindow) {
    iframe = twoUpLeftIframe;
    isFromTwoUpLeft = true;
  } else if (twoUpRightIframe && e.source === twoUpRightIframe.contentWindow) {
    iframe = twoUpRightIframe;
    isSecondaryCompare = true;
  } else if (compareBeforeIframe && e.source === compareBeforeIframe.contentWindow) {
    iframe = compareBeforeIframe;
    isSecondaryCompare = true;
  }
  if (!iframe) return;
  const expectedOrigin = getIframeTargetOrigin(iframe);
  if (e.origin !== window.location.origin && e.origin !== expectedOrigin) return;
  return { iframe, isFromTwoUpLeft, isSecondaryCompare };
}

function dispatchTokenMessage(e, iframe) {
  const lab = getTokenLab();
  if (lab) return lab.handleTokenMessage(e.data);
  const { projectId, activeScreenId } = state;
  const { iframeLoadSeq } = frameSession;
  return loadTokenLab().then(module => {
    if (state.projectId !== projectId || state.activeScreenId !== activeScreenId) return;
    if (frameSession.iframeLoadSeq !== iframeLoadSeq || trustedFrame(e)?.iframe !== iframe) return;
    return module.handleTokenMessage(e.data);
  });
}

export function handleWindowMessage(e) {
  const frame = trustedFrame(e);
  if (!frame) return;
  const { iframe, isFromTwoUpLeft, isSecondaryCompare } = frame;
  const msg = e.data;
  if (!msg || typeof msg !== 'object') return;
  if (isSecondaryCompare) {
    if (msg.type === 'thinrule:iframe-pointerdown') return dismissBoardOverlaysFromIframe();
    if (msg.type === 'thinrule:history-nav' && (msg.dir === 'back' || msg.dir === 'forward')) return executeBoardHistoryNav(msg.dir);
    if (msg.type === 'thinrule:swipe-wheel') return handleBoardHorizontalSwipeWheel({ deltaX: Number(msg.deltaX) || 0, deltaY: Number(msg.deltaY) || 0, target: iframe }, iframe);
    if (msg.type === 'thinrule:hotkey') return handleFrameHotkey(msg, iframe);
    return;
  }

  if (msg.type === 'thinrule:element-style-result' || (typeof msg.type === 'string' && msg.type.startsWith('thinrule:token-'))) {
    return dispatchTokenMessage(e, iframe);
  }

  if (msg.type === 'thinrule:inspect-region-result' && msg.requestId) {
    const pending = pendingRegionInspectRequests.get(msg.requestId);
    if (pending && e.source === pending.win && e.origin === pending.targetOrigin) {
      pending.resolve(msg);
    }
    return;
  }

  if (msg.type === 'thinrule:scroll') {
    const nextScrollY = Math.max(0, Math.round(Number(msg.scrollY || 0)));
    state.currentIframeScrollY = nextScrollY;
    const b = $('live-frame-box');
    if (b) b.style.setProperty('--frame-scroll-y', `${nextScrollY}px`);
    reapplyPinRegionCursorHole();
    return;
  }

  if (msg.type === 'thinrule:pin-selected' && state.tokenInspectElementMode && msg.selector) {
    stopTokenElementInspect();
    postToLiveIframe({ type: 'thinrule:inspect-element-request', selector: msg.selector }, iframe);
    return;
  }

  if (msg.type === 'thinrule:text-edit-started') {
    const sc = getScreen(state.activeScreenId);
    if (sc && state.level === 'inbox') {
      startBridgeInlineTextEdit({ iframe, sc, msg });
    }
    return;
  }

  if (msg.type === 'thinrule:text-edit-changed') {
    if (activeInlineTextEdit && activeInlineTextEdit.bridgeMode) {
      activeInlineTextEdit.draftText = String(msg.draftText ?? '');
      if (msg.rect) activeInlineTextEdit.rect = msg.rect;
      updateInlineTextBarUi();
      const barEl = document.getElementById('tr-inline-text-bar');
      if (barEl && activeInlineTextEdit.rect) {
        positionInlineTextBar(barEl, iframe, activeInlineTextEdit.rect);
      }
    }
    return;
  }

  if (msg.type === 'thinrule:text-edit-request-save') {
    if (activeInlineTextEdit && activeInlineTextEdit.bridgeMode) {
      if (msg.draftText !== undefined) activeInlineTextEdit.draftText = String(msg.draftText);
      void saveLiveInlineTextEdit();
    }
    return;
  }

  if (msg.type === 'thinrule:text-edit-request-cancel') {
    if (activeInlineTextEdit && activeInlineTextEdit.bridgeMode) {
      cancelLiveInlineTextEdit({ keepDraft: false, fromBridge: true });
    }
    return;
  }

  if (msg.type === 'thinrule:text-edit-no-target') {
    toast('Click on a text label, heading, button, or input placeholder to edit');
    return;
  }

  if (msg.type === 'thinrule:iframe-pointerdown') {
    dismissBoardOverlaysFromIframe();
    return;
  }

  if (msg.type === 'thinrule:context-menu') {
    const sc = getScreen(state.activeScreenId);
    if (sc && state.level === 'inbox') {
      const ir = iframe.getBoundingClientRect();
      const scale = Number(iframe.dataset.boardScale || 1) || 1;
      openLiveElementContextMenu({
        iframe,
        doc: null,
        targetEl: null,
        bridgeMsg: msg,
        hostClientX: ir.left + Number(msg.clientX || 0) * scale,
        hostClientY: ir.top + Number(msg.clientY || 0) * scale,
        sc,
      });
    }
    return;
  }

  if (msg.type === 'thinrule:history-nav' && (msg.dir === 'back' || msg.dir === 'forward')) {
    executeBoardHistoryNav(msg.dir);
    return;
  }

  if (msg.type === 'thinrule:swipe-wheel') {
    handleBoardHorizontalSwipeWheel(
      { deltaX: Number(msg.deltaX) || 0, deltaY: Number(msg.deltaY) || 0, target: iframe },
      iframe
    );
    return;
  }

  if (msg.type === 'thinrule:hotkey') return handleFrameHotkey(msg, iframe);

  if (msg.type === 'thinrule:app-crash') {
    const loader = $('live-iframe-loader');
    if (loader) loader.classList.add('hidden');
    state.stageAppCrash = {
      kind: String(msg.kind || 'runtime_error'),
      message: String(msg.message || 'Unhandled error inside proxied application').slice(0, 420),
      route: String(msg.route || state.currentIframeRoute || '/'),
      url: String(msg.url || ''),
    };
    if (state.level === 'inbox') {
      render(true);
    }
    return;
  }

  if (msg.type === 'thinrule:app-healthy') {
    if (state.stageAppCrash) {
      state.stageAppCrash = null;
      if (state.level === 'inbox') {
        render(true);
      }
    }
    return;
  }

  if (msg.type === 'thinrule:ready') {
    const loader = $('live-iframe-loader');
    if (loader) loader.classList.add('hidden');
    syncIframeEditModeFlag(iframe);
    syncLiveIframeTextEdits(iframe);
    if (typeof setTimeout === 'function') {
      setTimeout(() => {
        syncIframeEditModeFlag(iframe);
        syncLiveIframeTextEdits(iframe);
      }, 260);
    }
    if (state.pendingStageScrollCommentId) {
      const scrollCid = state.pendingStageScrollCommentId;
      const targetC = state.comments.find((c) => c.id === scrollCid);
      state.pendingStageScrollCommentId = null;
      if (targetC) {
        setTimeout(() => {
          if (state.activeCommentId === scrollCid) {
            scrollStageToComment(targetC, { behavior: 'smooth' });
          }
        }, 120);
      }
    }
    return;
  }

  if (state.compareMode) return;
  if (msg.type === 'thinrule:route') {
    const sig = handleLiveIframeRouteSignal(msg.route || msg.url || '', {
      iframe,
      settled: true,
      fromTwoUp: isFromTwoUpLeft,
    });
    if (sig.exitedDevCompare) {
      render(false);
      return;
    }
    if (sig.changed) {
      if (state.pendingPin) state.pendingPin = null;
      try {
        state.currentIframeViewSig = getIframeViewSignature(iframe.contentDocument);
      } catch {
        state.currentIframeViewSig = `route:${state.currentIframeRoute}`;
      }
      render(true);
      if ((sig.switched || sig.presetChanged) && state.devCompareMode) {
        scheduleLiveDevParityScan(sig.screen, 320, true);
      }
    }
    syncIframeEditModeFlag(iframe);
    syncLiveIframeTextEdits(iframe);
    return;
  }
  if (msg.type === 'thinrule:board-subroute') {
    const subroute = String(msg.subroute || msg.route || '').trim().slice(0, 120);
    const label = String(msg.label || subroute).trim().slice(0, 120);
    const prevKey = state.storybookSubroute?.subroute || '';
    state.storybookSubroute = subroute ? { subroute, label } : null;
    if (subroute && label) {
      state.storybookSubrouteLabels[subroute] = label;
    }
    if (subroute !== prevKey) {
      if (state.pendingPin) state.pendingPin = null;
      try {
        state.currentIframeViewSig = getIframeViewSignature(iframe.contentDocument);
      } catch {
        state.currentIframeViewSig = subroute ? `subroute:${subroute}` : '';
      }
      render(true);
    }
  }
}

export function bindWindowMessages() {
  document.addEventListener(
    'wheel',
    (e) => {
      handleBoardHorizontalSwipeWheel(e, null);
    },
    { passive: true }
  );

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      pollLiveSync();
    }
  });

  window.addEventListener('message', handleWindowMessage);
}
