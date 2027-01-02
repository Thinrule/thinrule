import { exitVariantCompareMode } from '../compare/variants.js';
import { $, postToLiveIframe, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { getEffectiveStageMode } from '../navigation/entries.js';
import { syncUrl } from '../navigation/history.js';
import { getScreen } from '../navigation/screens.js';
import { restorePanelsFromEye } from '../stage/panels.js';
import { render } from '../stage/render.js';

export function ensureIframeTextEditStyle(doc) {
  if (!doc || !doc.head) return;
  if (doc.getElementById('tr-text-edit-style')) return;
  const st = doc.createElement('style');
  st.id = 'tr-text-edit-style';
  st.textContent = `
    html[data-tr-edit-mode="1"] body,
    html[data-tr-edit-mode="1"] body * {
      cursor: text !important;
    }
    html[data-tr-edit-mode="1"] [data-tr-edit-hover="1"] {
      outline: 1.5px dashed #3b82f6 !important;
      outline-offset: 2px !important;
      border-radius: 3px !important;
    }
    [data-tr-editing="1"],
    [data-tr-live-editor="1"] {
      outline: 2px solid #2563eb !important;
      outline-offset: 2px !important;
      border-radius: 3px !important;
      caret-color: currentColor !important;
      min-width: 8px !important;
    }
    [data-tr-editing="1"] [data-tr-live-editor="1"] {
      outline: none !important;
    }
    [data-tr-text-edited="1"] {
      text-decoration-line: underline !important;
      text-decoration-style: dotted !important;
      text-decoration-color: rgba(59, 130, 246, 0.78) !important;
      text-underline-offset: 3px !important;
      text-decoration-thickness: 1.5px !important;
    }
  `;
  doc.head.appendChild(st);
}

export function syncIframeEditModeFlag(iframeArg = null) {
  const iframe = iframeArg || $('live-iframe');
  if (!iframe) return;
  const active = state.level === 'inbox' && state.cursorMode === 'edit_text';
  postToLiveIframe({ type: 'thinrule:set-edit-mode', enabled: active }, iframe);
  try {
    const doc = iframe.contentDocument;
    if (!doc || !doc.documentElement) return;
    ensureIframeTextEditStyle(doc);
    doc.documentElement.dataset.trEditMode = active ? '1' : '0';
    if (!active) {
      doc.querySelectorAll('[data-tr-edit-hover]').forEach((n) => n.removeAttribute('data-tr-edit-hover'));
    }
  } catch {
    // cross-origin handled via postMessage above
  }
}

export function enterEditTextMode() {
  const sc = getScreen(state.activeScreenId);
  if (!sc || getEffectiveStageMode(sc) !== 'live') {
    toast('Switch to a live screen to edit text');
    return;
  }
  if (state.compareMode) {
    exitVariantCompareMode();
    syncUrl();
  }
  if (!state.showPinsInInteract) {
    state.showPinsInInteract = true;
    restorePanelsFromEye();
  }
  state.pendingPin = null;
  state.cursorMode = 'edit_text';
  syncIframeEditModeFlag();
  render(true);
  toast('Edit text mode (E) - click any text on screen');
}
