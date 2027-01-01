import { playHardwareTest } from '../../hardware-audio.js';
import { apiFetch } from '../api/client.js';
import { computeSyncSig } from '../api/events.js';
import { $, postToLiveIframe, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { getEffectiveStageMode } from '../navigation/entries.js';
import { getCurrentLiveAppRoute } from '../navigation/live-route.js';
import { getActiveLiveSource, getActivePreset } from '../navigation/screens.js';
import { render } from '../stage/render.js';
import { buildDomAnchorForElement, filterReadableComponents, isReadableComponentName } from '../utils/dom-anchor.js';
import { getCommentUid } from '../utils/status.js';
import { captureStageViewportSnapshot, isDesktop1440Screen } from '../utils/viewport.js';
import { activeInlineTextEdit } from './active.js';
import { cancelLiveInlineTextEdit, updateInlineTextBarUi } from './bar.js';
import { syncLiveIframeTextEdits } from './sync.js';
import { setElementDraftText } from './targets.js';

export async function saveLiveInlineTextEdit() {
  const ed = activeInlineTextEdit;
  if (!ed || ed.saving) return;
  const before = String(ed.before || '').replace(/\s+/g, ' ').trim();
  const after = String(ed.draftText || '').replace(/\s+/g, ' ').trim();
  if (!after || after === before) return;

  ed.saving = true;
  updateInlineTextBarUi();

  const noteInput = document.querySelector('#tr-inline-text-bar [data-te-note]');
  const note = String(noteInput?.value || ed.note || '').trim();
  const sc = ed.sc;
  const iframe = ed.iframe;
  const doc = ed.doc || null;
  const el = ed.el || null;
  const scope = ed.scope || 'this_element';
  const readableInlineComps = filterReadableComponents(ed.diag?.reactComponents);
  const componentName =
    (isReadableComponentName(ed.componentName) ? ed.componentName : '') ||
    (readableInlineComps.length > 0 ? readableInlineComps[readableInlineComps.length - 1] : '') ||
    '';
  const scopeLabel =
    scope === 'product_wide' ? 'Across product' : scope === 'component' ? `Component${componentName ? ` (${componentName})` : ''}` : 'Only here';

  const box = $('live-frame-box');
  const boxRect = box ? box.getBoundingClientRect() : null;
  const ir = iframe.getBoundingClientRect();
  const er = ed.bridgeMode ? ed.rect || { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 } : el.getBoundingClientRect();
  const scale = Number(iframe.dataset.boardScale || 1) || 1;
  const hostPinX = ir.left + Number(er.right || 0) * scale;
  const hostPinY = ir.top + Number(er.top || 0) * scale;
  const pinX = boxRect ? Math.max(1, Math.min(97, ((hostPinX - boxRect.left) / Math.max(1, boxRect.width)) * 100)) : 50;
  const pinY = boxRect ? Math.max(1, Math.min(97, ((hostPinY - boxRect.top) / Math.max(1, boxRect.height)) * 100)) : 30;
  const scrollY = ed.bridgeMode ? Number(ed.scrollY || state.currentIframeScrollY || 0) : iframe.contentWindow?.scrollY || 0;
  const isDesktop1440 = isDesktop1440Screen(sc, getEffectiveStageMode(sc), getActiveLiveSource(sc));
  const nativeY = isDesktop1440 ? Math.round(Number(er.top || 0) + scrollY) : null;

  const domAnchor = ed.bridgeMode ? ed.domAnchor : buildDomAnchorForElement(doc, el, er.right, er.top);
  const selector = domAnchor?.selector || ed.diag?.selector || '';
  const tagName = ed.bridgeMode ? String(ed.diag?.tag || '').toLowerCase() : (el?.tagName || '').toLowerCase();
  const activePreset = getActivePreset(sc);
  const vpSnap = captureStageViewportSnapshot();
  const effectiveStage = getEffectiveStageMode(sc);
  const activeLiveSource = getActiveLiveSource(sc);
  const fallbackText = `Text edit (${scopeLabel}): "${before}" -> "${after}"${note ? `\nNote: ${note}` : ''}`;

  try {
    const res = await apiFetch('api/comments', {
      method: 'POST',
      body: JSON.stringify({
        screenId: sc.id,
        pinX,
        pinY,
        pinW: 0,
        pinH: 0,
        nativeY,
        nativeH: null,
        componentKey: String(componentName || tagName || sc.id).slice(0, 120),
        domAnchor: domAnchor ? { ...domAnchor, text: before, relX: 1, relY: 0 } : null,
        pinDiagnostics: ed.diag ? { element: ed.diag } : null,
        ...(vpSnap.viewport ? { viewport: vpSnap.viewport } : {}),
        ...(vpSnap.viewportW ? { viewportW: vpSnap.viewportW } : {}),
        ...(vpSnap.viewportH ? { viewportH: vpSnap.viewportH } : {}),
        ...(vpSnap.viewportPreset ? { viewportPreset: vpSnap.viewportPreset } : {}),
        appRoute: effectiveStage === 'live' && activeLiveSource === 'app' ? getCurrentLiveAppRoute(sc) : '',
        stageMode: effectiveStage,
        liveSource: effectiveStage === 'live' ? activeLiveSource || '' : '',
        demoMode: effectiveStage === 'live' && activeLiveSource === 'app' ? state.demoMode : '',
        presetId: effectiveStage === 'live' && activeLiveSource === 'app' && activePreset ? activePreset.id : '',
        title: `"${before.slice(0, 36)}" -> "${after.slice(0, 36)}"`,
        text: fallbackText,
        textEdit: {
          before,
          after,
          scope,
          componentName,
          selector,
          tag: tagName,
          isPlaceholder: Boolean(ed.isPlaceholder),
          note,
        },
      }),
    });

    if (ed.bridgeMode) {
      cancelLiveInlineTextEdit({ keepDraft: true, fromBridge: true });
      if (res && res.comment) {
        postToLiveIframe(
          {
            type: 'thinrule:text-edit-commit',
            commentId: res.comment.id,
            origText: before,
            afterText: after,
            isPlaceholder: Boolean(ed.isPlaceholder),
          },
          iframe
        );
      }
    } else {
      cancelLiveInlineTextEdit({ keepDraft: true });
    }
    if (res && res.comment) {
      state.comments.push(res.comment);
      state.activeCommentId = res.comment.id;
      state.highlightedCommentId = res.comment.id;
      state.hideRightDrawer = false;
      if (state.drawerTab !== 'all_comments') state.drawerTab = 'threads';
      if (res.lifecycleStatus && res.screenId) {
        state.lifecycles[res.screenId] = {
          lifecycleStatus: res.lifecycleStatus,
          author: state.session?.author,
          updatedAt: res.comment.updatedAt,
        };
      }
      state.lastSyncSig = computeSyncSig(state);
      if (!ed.bridgeMode && el) {
        setElementDraftText(el, after, {
          commentId: res.comment.id,
          origText: before,
          isPlaceholder: Boolean(ed.isPlaceholder),
        });
      }
      syncLiveIframeTextEdits(iframe, doc, sc);
      playHardwareTest('key');
      toast(`Text edit saved (${getCommentUid(res.comment)})`);
      render(true);
    }
  } catch (err) {
    ed.saving = false;
    updateInlineTextBarUi();
    toast(`Failed to save text edit: ${err?.message || 'error'}`);
  }
}
