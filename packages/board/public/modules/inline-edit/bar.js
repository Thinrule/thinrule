import { $, postToLiveIframe } from '../core/dom.js';
import { computeSmartFloatingPosition } from '../pins/floating.js';
import { activeInlineTextEdit, setInlineEdit } from './active.js';

export function positionInlineTextBar(bar, iframe, elOrRect) {
  if (!bar || !iframe || !elOrRect) return;
  if (activeInlineTextEdit?.userDragged) return;
  const ir = iframe.getBoundingClientRect();
  const er = typeof elOrRect.getBoundingClientRect === 'function' ? elOrRect.getBoundingClientRect() : elOrRect;
  const scale = Number(iframe.dataset.boardScale || 1) || 1;
  const box = $('live-frame-box');
  const boxRect = box ? box.getBoundingClientRect() : ir;
  const anchorRect = {
    left: ir.left + Number(er.left || 0) * scale,
    top: ir.top + Number(er.top || 0) * scale,
    right: ir.left + Number(er.right || 0) * scale,
    bottom: ir.top + Number(er.bottom || 0) * scale,
    width: Number(er.width || 0) * scale,
    height: Number(er.height || 0) * scale,
  };
  const bw = bar.offsetWidth || 364;
  const bh = bar.offsetHeight || 204;
  const pos = computeSmartFloatingPosition(anchorRect, bw, bh, { frameRect: boxRect });
  bar.style.left = `${pos.left}px`;
  bar.style.top = `${pos.top}px`;
}

export function cancelLiveInlineTextEdit({ keepDraft = false, fromBridge = false } = {}) {
  const ed = activeInlineTextEdit;
  if (typeof document !== 'undefined') {
    const existingBar = document.getElementById('tr-inline-text-bar');
    if (existingBar) existingBar.remove();
  }
  if (!ed) return;
  setInlineEdit(null);

  if (ed.bridgeMode) {
    if (!fromBridge) {
      postToLiveIframe({ type: 'thinrule:text-edit-cancel', keepDraft: Boolean(keepDraft) }, ed.iframe);
    }
    return;
  }

  try {
    if (ed.cleanupListeners) ed.cleanupListeners();
    if (ed.isPlaceholder) {
      if (!keepDraft) {
        ed.el.setAttribute('placeholder', ed.prevDisplayText);
      }
      ed.el.removeAttribute('data-tr-editing');
    } else if (ed.editorSpan) {
      const finalTxt = keepDraft ? ed.draftText : ed.prevDisplayText;
      const replacementTn = ed.doc.createTextNode(`${ed.leadSpace}${finalTxt}${ed.trailSpace}`);
      ed.editorSpan.replaceWith(replacementTn);
      ed.el.removeAttribute('data-tr-editing');
    } else {
      ed.el.removeAttribute('contenteditable');
      ed.el.removeAttribute('spellcheck');
      ed.el.removeAttribute('data-tr-editing');
      if (!keepDraft) {
        ed.el.textContent = ed.prevDisplayText;
      }
    }
  } catch {
    // iframe may have navigated away
  }
}

export function updateInlineTextBarUi() {
  const ed = activeInlineTextEdit;
  const bar = document.getElementById('tr-inline-text-bar');
  if (!ed || !bar) return;
  const afterTrim = String(ed.draftText || '').replace(/\s+/g, ' ').trim();
  const beforeTrim = String(ed.before || '').replace(/\s+/g, ' ').trim();
  const changed = Boolean(afterTrim && afterTrim !== beforeTrim);
  const afterEl = bar.querySelector('[data-te-after-preview]');
  if (afterEl) afterEl.textContent = afterTrim || '(empty)';
  const saveBtn = bar.querySelector('[data-te-save]');
  if (saveBtn) saveBtn.disabled = !changed || ed.saving;
  const resetBtn = bar.querySelector('[data-te-reset]');
  if (resetBtn) resetBtn.hidden = !changed;
  bar.querySelectorAll('[data-te-scope]').forEach((btn) => {
    const active = btn.dataset.teScope === ed.scope;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}
