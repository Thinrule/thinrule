import { postToLiveIframe } from '../../core/dom.js';
import { activeInlineTextEdit } from '../../inline-edit/active.js';
import { cancelLiveInlineTextEdit, updateInlineTextBarUi } from '../../inline-edit/bar.js';
import { saveLiveInlineTextEdit } from '../../inline-edit/save.js';

export async function clickInlineEdit(e, t, next) {
  const teScopeBtn = t.closest('[data-te-scope]');
  if (teScopeBtn && activeInlineTextEdit) {
    e.stopPropagation();
    activeInlineTextEdit.scope = teScopeBtn.dataset.teScope || 'this_element';
    updateInlineTextBarUi();
    if (activeInlineTextEdit.isPlaceholder) {
      document.querySelector('#tr-inline-text-bar [data-te-ph-input]')?.focus();
    } else if (activeInlineTextEdit.bridgeMode) {
      activeInlineTextEdit.iframe?.focus();
      postToLiveIframe({ type: 'thinrule:text-edit-focus' }, activeInlineTextEdit.iframe);
    } else {
      activeInlineTextEdit.iframe?.focus();
      (activeInlineTextEdit.editorSpan || activeInlineTextEdit.el)?.focus();
    }
    return;
  }

  if (t.closest('[data-te-reset]') && activeInlineTextEdit) {
    e.stopPropagation();
    const ed = activeInlineTextEdit;
    ed.draftText = ed.before;
    if (ed.bridgeMode) {
      postToLiveIframe({ type: 'thinrule:text-edit-reset', value: ed.before }, ed.iframe);
      if (ed.isPlaceholder) {
        const ph = document.querySelector('#tr-inline-text-bar [data-te-ph-input]');
        if (ph) ph.value = ed.before;
      }
    } else if (ed.isPlaceholder) {
      ed.el.setAttribute('placeholder', ed.before);
      const ph = document.querySelector('#tr-inline-text-bar [data-te-ph-input]');
      if (ph) ph.value = ed.before;
    } else {
      const node = ed.editorSpan || ed.el;
      node.textContent = ed.before;
    }
    updateInlineTextBarUi();
    return;
  }

  if (t.closest('[data-te-cancel]')) {
    e.stopPropagation();
    cancelLiveInlineTextEdit({ keepDraft: false });
    return;
  }

  if (t.closest('[data-te-save]')) {
    e.stopPropagation();
    await saveLiveInlineTextEdit();
    return;
  }

  if (t.closest('#tr-inline-text-bar')) {
    return;
  }
  return next();
}
