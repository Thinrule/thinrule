import { captureStageRegionShot } from '../../capture-shot.js';
import { actions } from '../core/actions.js';
import { $, hasSameOriginIframeDoc } from '../core/dom.js';
import { state } from '../core/store.js';
import { getEffectiveStageMode } from '../navigation/entries.js';
import { isAllReviewScope } from '../navigation/history.js';
import { getCurrentLiveAppRoute } from '../navigation/live-route.js';
import { getActiveLiveSource, getActivePreset, getScreen } from '../navigation/screens.js';
import { getStorybookSubview } from '../navigation/view-state.js';
import { getMaxAttachmentsForTarget, refreshPendingPinMetaDom, refreshPendingPinShotDom } from '../threads/attachments.js';
import { captureStageViewportSnapshot } from '../utils/viewport.js';
import { inspectReactDomInRegion } from './diagnostics-dom.js';
import { measurePinRegion } from './geometry.js';
import { requestCrossOriginRegionInspect } from './inspect.js';
import { pinInteraction } from './interaction.js';
import { patchCommentGeometry } from './patch.js';

export function bindPinCapture({ overlay, dragRectEl, box, getIframeScrollY, drag }) {
  const finishPointerDrag = (e) => {
    if (pinInteraction.activePinManip && e.pointerId === pinInteraction.activePinManip.pointerId) {
      const m = pinInteraction.activePinManip;
      pinInteraction.activePinManip = null;
      overlay.querySelector(`.pin-badge[data-focus-comment="${CSS.escape(m.cid)}"]`)?.classList.remove('is-dragging');
      overlay.querySelector(`.pin-region[data-focus-comment="${CSS.escape(m.cid)}"]`)?.classList.remove('is-dragging');
      if (m.moved && m.lastGeo) {
        pinInteraction.suppressPinClickUntil = Date.now() + 300;
        void patchCommentGeometry(m.cid, m.lastGeo);
      }
      return;
    }

    if (!drag.dragging || (drag.activePointerId !== null && e.pointerId !== drag.activePointerId)) return;
    drag.dragging = false;
    drag.activePointerId = null;
    dragRectEl?.classList.add('hidden');
    const rect = box.getBoundingClientRect();
    const { pinX, pinY, pinW, pinH, isDragRect } = measurePinRegion(drag, e, rect);
    const sc = getScreen(state.activeScreenId);
    const effectiveStage = getEffectiveStageMode(sc);
    const activeLiveSource = getActiveLiveSource(sc);
    const liveIframe = $('live-iframe');
    const sameOriginDoc = hasSameOriginIframeDoc(liveIframe);
    const inspected = sameOriginDoc
      ? inspectReactDomInRegion(drag.downClientX, drag.downClientY, e.clientX, e.clientY)
      : { label: null, viewState: '', domAnchor: null, elementDiagnostics: null };
    const baseLabel = inspected.label || `${sc.id}:frame`;
    const detected = isDragRect ? `Region · ${baseLabel}` : baseLabel;
    const capturedRoute =
      effectiveStage === 'live' && activeLiveSource === 'app' ? getCurrentLiveAppRoute(sc) : '';
    let capturedViewState = '';
    if (effectiveStage === 'live' && activeLiveSource === 'app') {
      capturedViewState = inspected.viewState || '';
    } else if (effectiveStage === 'live' && activeLiveSource === 'storybook') {
      const ivs = inspected.viewState || '';
      if (ivs.startsWith('dialog:')) {
        capturedViewState = ivs;
      } else {
        let sbSub = null;
        try {
          sbSub = getStorybookSubview(liveIframe?.contentDocument);
        } catch {
          sbSub = state.storybookSubroute ? { key: `subroute:${state.storybookSubroute.subroute}` } : null;
        }
        if (sbSub?.key && ivs.startsWith('tab:')) {
          capturedViewState = `${sbSub.key}|${ivs}`;
        } else if (sbSub?.key) {
          capturedViewState = sbSub.key;
        } else {
          capturedViewState = ivs;
        }
      }
    }

    let nativeY = null;
    let nativeH = null;
    if (box.classList.contains('is-desktop-1440')) {
      const scale = Number(box.dataset.scale) || (rect.width > 0 ? rect.width / 1440 : 1);
      const scrollY = getIframeScrollY();
      const topPx = (Math.min(drag.downClientY, e.clientY) - rect.top) / scale + scrollY;
      const heightPx = Math.abs(e.clientY - drag.downClientY) / scale;
      nativeY = Math.max(0, Math.round(topPx));
      nativeH = isDragRect ? Math.max(16, Math.round(heightPx)) : 0;
    }

    const activePreset = getActivePreset(sc);
    const vpSnap = captureStageViewportSnapshot();
    const recentPinFaults = actions.collectRecentPinFaults(sc.id);
    const pinDiagnostics =
      recentPinFaults.length > 0 || inspected.elementDiagnostics
        ? {
            ...(recentPinFaults.length > 0 ? { faults: recentPinFaults } : {}),
            ...(inspected.elementDiagnostics ? { element: inspected.elementDiagnostics } : {}),
          }
        : null;
    const pendingPinObj = {
      pinX: Math.max(1, Math.min(97, pinX)),
      pinY: Math.max(1, Math.min(97, pinY)),
      pinW: isDragRect ? Math.max(1.6, Math.min(100 - pinX, pinW)) : 0,
      pinH: isDragRect ? Math.max(1.6, Math.min(100 - pinY, pinH)) : 0,
      nativeY,
      nativeH,
      ...(vpSnap.viewport ? { viewport: vpSnap.viewport } : {}),
      ...(vpSnap.viewportW ? { viewportW: vpSnap.viewportW } : {}),
      ...(vpSnap.viewportH ? { viewportH: vpSnap.viewportH } : {}),
      ...(vpSnap.viewportPreset ? { viewportPreset: vpSnap.viewportPreset } : {}),
      componentKey: String(detected || '').replaceAll('\u2014', '-'),
      domAnchor: isDragRect ? null : (inspected.domAnchor || null),
      pinDiagnostics,
      appRoute: capturedRoute,
      appViewState: capturedViewState,
      stageMode: effectiveStage,
      liveSource: effectiveStage === 'live' ? activeLiveSource || '' : '',
      demoMode: effectiveStage === 'live' && activeLiveSource === 'app' ? state.demoMode : '',
      presetId: effectiveStage === 'live' && activeLiveSource === 'app' && activePreset ? activePreset.id : '',
      attachments: [],
      autoShotRemoved: false,
      shotPromise: null,
      inspectPromise: null,
    };
    if (effectiveStage === 'live' && liveIframe && !sameOriginDoc) {
      pendingPinObj.inspectPromise = requestCrossOriginRegionInspect(
        liveIframe,
        drag.downClientX,
        drag.downClientY,
        e.clientX,
        e.clientY,
        'pin',
        900
      )
        .then((inspRes) => {
          if (!inspRes || state.pendingPin !== pendingPinObj) return null;
          if (inspRes.label) {
            const nextBase = inspRes.label;
            const nextDetected = isDragRect ? `Region · ${nextBase}` : nextBase;
            pendingPinObj.componentKey = String(nextDetected || '').replaceAll('\u2014', '-');
          }
          if (!isDragRect && inspRes.domAnchor) {
            pendingPinObj.domAnchor = inspRes.domAnchor;
          }
          if (inspRes.viewState) {
            if (activeLiveSource === 'storybook' && state.storybookSubroute?.subroute && inspRes.viewState.startsWith('tab:')) {
              pendingPinObj.appViewState = `subroute:${state.storybookSubroute.subroute}|${inspRes.viewState}`;
            } else {
              pendingPinObj.appViewState = inspRes.viewState;
            }
          }
          if (inspRes.elementDiagnostics) {
            const prevFaults = pendingPinObj.pinDiagnostics?.faults;
            pendingPinObj.pinDiagnostics = {
              ...(Array.isArray(prevFaults) && prevFaults.length > 0 ? { faults: prevFaults } : {}),
              element: inspRes.elementDiagnostics,
            };
          }
          if (Number.isFinite(Number(inspRes.scrollY))) {
            const sy = Math.max(0, Math.round(Number(inspRes.scrollY)));
            state.currentIframeScrollY = sy;
            box.style.setProperty('--frame-scroll-y', `${sy}px`);
            if (box.classList.contains('is-desktop-1440')) {
              const scale = Number(box.dataset.scale) || (rect.width > 0 ? rect.width / 1440 : 1);
              const topPx = (Math.min(drag.downClientY, e.clientY) - rect.top) / scale + sy;
              pendingPinObj.nativeY = Math.max(0, Math.round(topPx));
            }
          }
          refreshPendingPinMetaDom(pendingPinObj, sc);
          return inspRes;
        })
        .catch(() => null);
    }
    pendingPinObj.shotPromise = captureStageRegionShot({
      boxEl: box,
      iframeEl: liveIframe,
      shotImgEl: box.querySelector('.stage-shot-img'),
      downClientX: drag.downClientX,
      downClientY: drag.downClientY,
      upClientX: e.clientX,
      upClientY: e.clientY,
      isDragRect,
    }).then((shot) => {
      if (!shot || pendingPinObj.autoShotRemoved) return null;
      if (!Array.isArray(pendingPinObj.attachments)) pendingPinObj.attachments = [];
      if (pendingPinObj.attachments.length < getMaxAttachmentsForTarget('new-pin')) {
        pendingPinObj.attachments.unshift({ ...shot, isAuto: true });
      }
      if (state.pendingPin === pendingPinObj) {
        refreshPendingPinShotDom();
      }
      return shot;
    }).catch(() => null);
    state.pendingPin = pendingPinObj;
    if (!isAllReviewScope()) {
      state.drawerTab = 'threads';
    }
    actions.render(true);
    setTimeout(() => $('new-pin-text')?.focus(), 20);
  };

  overlay.onpointerup = finishPointerDrag;
  overlay.onpointercancel = () => {
    if (pinInteraction.activePinManip) {
      overlay.querySelector(`.pin-badge[data-focus-comment="${CSS.escape(pinInteraction.activePinManip.cid)}"]`)?.classList.remove('is-dragging');
      overlay.querySelector(`.pin-region[data-focus-comment="${CSS.escape(pinInteraction.activePinManip.cid)}"]`)?.classList.remove('is-dragging');
      pinInteraction.activePinManip = null;
    }
    drag.dragging = false;
    drag.activePointerId = null;
    dragRectEl?.classList.add('hidden');
  };
}
