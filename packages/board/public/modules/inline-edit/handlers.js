import { isStorybookChapterId, state } from '../core/store.js';
import { getScreen } from '../navigation/screens.js';
import { activeInlineTextEdit } from './active.js';
import { cancelLiveInlineTextEdit } from './bar.js';
import { ensureIframeTextEditStyle, syncIframeEditModeFlag } from './mode.js';
import { startLiveInlineTextEdit } from './session.js';
import { resolveEditableTextTarget } from './targets.js';

function isNativeFormControl(node) {
  const el = node && node.nodeType === 1 ? node : node?.parentElement;
  if (!el || typeof el.closest !== 'function') return false;
  if (el.closest('[data-tr-live-editor="1"], [data-tr-editing="1"]')) return false;
  return Boolean(el.closest('input, textarea, select'));
}

export function attachLiveIframeTextEditHandlers(iframe, doc) {
  if (!iframe || !doc || doc._thinruleTextEditBound) return;
  doc._thinruleTextEditBound = true;
  ensureIframeTextEditStyle(doc);
  syncIframeEditModeFlag(iframe);

  let hoveredEl = null;
  const clearHover = () => {
    if (hoveredEl) {
      try {
        hoveredEl.removeAttribute('data-tr-edit-hover');
      } catch {}
      hoveredEl = null;
    }
  };

  doc.addEventListener(
    'mousemove',
    (ev) => {
      if (state.cursorMode !== 'edit_text' || activeInlineTextEdit || isNativeFormControl(ev.target)) {
        clearHover();
        return;
      }
      const target = resolveEditableTextTarget(ev.target, doc);
      const nextEl = target?.el || null;
      if (nextEl !== hoveredEl) {
        clearHover();
        if (nextEl) {
          nextEl.dataset.trEditHover = '1';
          hoveredEl = nextEl;
        }
      }
    },
    true
  );

  doc.addEventListener('mouseleave', clearHover, true);

  doc.addEventListener(
    'mousedown',
    (ev) => {
      if (state.cursorMode !== 'edit_text' || ev.button !== 0 || isNativeFormControl(ev.target)) return;
      if (activeInlineTextEdit) {
        const editNode = activeInlineTextEdit.editorSpan || activeInlineTextEdit.el;
        if (editNode && (ev.target === editNode || editNode.contains(ev.target))) return;
        return;
      }
      const target = resolveEditableTextTarget(ev.target, doc);
      if (target) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    },
    true
  );

  doc.addEventListener(
    'click',
    (ev) => {
      if (state.cursorMode !== 'edit_text' || ev.button !== 0 || isNativeFormControl(ev.target)) return;
      if (activeInlineTextEdit) {
        const editNode = activeInlineTextEdit.editorSpan || activeInlineTextEdit.el;
        if (
          ev.target === activeInlineTextEdit.el ||
          activeInlineTextEdit.el.contains(ev.target) ||
          (editNode && (ev.target === editNode || editNode.contains(ev.target)))
        ) {
          ev.stopPropagation();
          return;
        }
        cancelLiveInlineTextEdit({ keepDraft: false });
      }
      const activeSc = getScreen(state.activeScreenId);
      if (!activeSc || isStorybookChapterId(activeSc.chapterId)) return;
      const target = resolveEditableTextTarget(ev.target, doc);
      if (!target) return;
      ev.preventDefault();
      ev.stopPropagation();
      clearHover();
      startLiveInlineTextEdit({ iframe, doc, rawEl: target.el, sc: activeSc });
    },
    true
  );
}
