import { toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { extractElementDiagnostics } from '../pins/diagnostics-dom.js';
import { setInlineEdit } from './active.js';
import { cancelLiveInlineTextEdit, positionInlineTextBar, updateInlineTextBarUi } from './bar.js';
import { ensureIframeTextEditStyle } from './mode.js';
import { mountInlineTextBar } from './mount.js';
import { saveLiveInlineTextEdit } from './save.js';
import { resolveEditableTextTarget } from './targets.js';

export function startBridgeInlineTextEdit({ iframe, sc, msg }) {
  cancelLiveInlineTextEdit({ keepDraft: false, fromBridge: true });
  if (!iframe || !sc || !msg) return;
  const origText = String(msg.origText || '');
  const currentText = String(msg.currentText !== undefined ? msg.currentText : origText);
  const ed = {
    bridgeMode: true,
    iframe,
    doc: null,
    sc,
    el: null,
    rect: msg.rect || { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
    scrollY: Number(msg.scrollY || state.currentIframeScrollY || 0),
    isPlaceholder: Boolean(msg.isPlaceholder),
    before: origText,
    prevDisplayText: currentText,
    draftText: currentText,
    scope: 'this_element',
    note: '',
    componentName: String(msg.componentName || ''),
    domAnchor: msg.domAnchor || null,
    diag: {
      tag: String(msg.tag || ''),
      selector: String(msg.selector || ''),
      text: origText,
      reactComponents: Array.isArray(msg.reactComponents) ? msg.reactComponents : [],
    },
    saving: false,
    userDragged: false,
    cleanupListeners: null,
  };
  setInlineEdit(ed);
  mountInlineTextBar(ed, ed.rect);
}

export function startLiveInlineTextEdit({ iframe, doc, rawEl, sc }) {
  cancelLiveInlineTextEdit({ keepDraft: false });
  if (!iframe || !doc || !rawEl || !sc) return;
  const target = resolveEditableTextTarget(rawEl, doc);
  if (!target) {
    toast('Click on a text label, heading, button, or input placeholder to edit');
    return;
  }
  ensureIframeTextEditStyle(doc);
  doc.querySelectorAll('[data-tr-edit-hover]').forEach((n) => n.removeAttribute('data-tr-edit-hover'));

  const { el, textNode, isPlaceholder, origText, currentText } = target;
  const diag = extractElementDiagnostics(doc, el);

  let editorSpan = null;
  let leadSpace = '';
  let trailSpace = '';

  if (isPlaceholder) {
    el.dataset.trEditing = '1';
  } else if (textNode && el.children.length > 0) {
    const rawVal = String(textNode.nodeValue || '');
    leadSpace = rawVal.match(/^\s*/)?.[0] || '';
    trailSpace = rawVal.match(/\s*$/)?.[0] || '';
    editorSpan = doc.createElement('span');
    editorSpan.dataset.trLiveEditor = '1';
    editorSpan.textContent = currentText;
    try {
      editorSpan.contentEditable = 'plaintext-only';
    } catch {
      editorSpan.contentEditable = 'true';
    }
    editorSpan.setAttribute('spellcheck', 'false');
    textNode.replaceWith(editorSpan);
    el.dataset.trEditing = '1';
  } else {
    try {
      el.contentEditable = 'plaintext-only';
    } catch {
      el.contentEditable = 'true';
    }
    el.setAttribute('spellcheck', 'false');
    el.dataset.trEditing = '1';
  }

  const editTargetNode = editorSpan || el;
  const ed = {
    bridgeMode: false,
    iframe,
    doc,
    sc,
    el,
    editorSpan,
    leadSpace,
    trailSpace,
    isPlaceholder,
    before: origText,
    prevDisplayText: currentText,
    draftText: currentText,
    scope: 'this_element',
    note: '',
    diag,
    saving: false,
    userDragged: false,
    cleanupListeners: null,
  };
  setInlineEdit(ed);

  if (!isPlaceholder) {
    const onInput = () => {
      ed.draftText = String(editTargetNode.textContent || '');
      updateInlineTextBarUi();
      const barEl = document.getElementById('tr-inline-text-bar');
      if (barEl) positionInlineTextBar(barEl, iframe, el);
    };
    const onKeyDown = (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        cancelLiveInlineTextEdit({ keepDraft: false });
        return;
      }
      if (ev.key === ' ' || ev.code === 'Space') {
        ev.stopPropagation();
        if (el.closest('button, a, [role="button"]')) {
          ev.preventDefault();
          doc.execCommand('insertText', false, ' ');
        }
        return;
      }
      const isSingleLine = !['p', 'li', 'div', 'blockquote'].includes((el.tagName || '').toLowerCase()) || ev.metaKey || ev.ctrlKey;
      if (ev.key === 'Enter' && !ev.shiftKey && isSingleLine) {
        ev.preventDefault();
        ev.stopPropagation();
        void saveLiveInlineTextEdit();
      }
    };
    const onKeyUp = (ev) => {
      if (ev.key === ' ' || ev.code === 'Space') {
        ev.preventDefault();
        ev.stopPropagation();
      }
    };
    const onBlockClick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    editTargetNode.addEventListener('input', onInput);
    editTargetNode.addEventListener('keydown', onKeyDown, true);
    editTargetNode.addEventListener('keyup', onKeyUp, true);
    el.addEventListener('click', onBlockClick, true);
    ed.cleanupListeners = () => {
      editTargetNode.removeEventListener('input', onInput);
      editTargetNode.removeEventListener('keydown', onKeyDown, true);
      editTargetNode.removeEventListener('keyup', onKeyUp, true);
      el.removeEventListener('click', onBlockClick, true);
    };
  }

  mountInlineTextBar(ed, el);
  if (!isPlaceholder) {
    try {
      iframe.focus();
      editTargetNode.focus();
      const sel = doc.getSelection();
      if (sel) {
        const range = doc.createRange();
        range.selectNodeContents(editTargetNode);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } catch {
      // ignore selection error
    }
  }
}
