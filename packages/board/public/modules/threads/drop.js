import { state } from '../core/store.js';

export function resolveImageDropZone(targetEl) {
  if (!targetEl || !targetEl.closest) return null;
  const replyForm = targetEl.closest('[data-reply-form]');
  if (replyForm?.dataset.replyForm) {
    return { el: replyForm, targetKey: `reply:${replyForm.dataset.replyForm}` };
  }
  const threadCard = targetEl.closest('[data-thread-card]');
  if (threadCard?.dataset.threadCard) {
    const form = threadCard.querySelector('[data-reply-form]');
    if (form?.dataset.replyForm) {
      return { el: form, targetKey: `reply:${form.dataset.replyForm}` };
    }
  }
  const pinComposer = targetEl.closest('.pin-composer');
  if (pinComposer && state.pendingPin) {
    return { el: pinComposer, targetKey: 'new-pin' };
  }
  return null;
}

export function hasDraggedImageFiles(dt) {
  if (!dt) return false;
  if (dt.items && dt.items.length > 0) {
    return Array.from(dt.items).some((it) => it.kind === 'file' && (!it.type || it.type.startsWith('image/')));
  }
  if (dt.types && Array.from(dt.types).includes('Files')) return true;
  return false;
}

export let activeDropZoneEl = null;
export function setActiveDropZone(el) {
  if (activeDropZoneEl === el) return;
  activeDropZoneEl?.classList.remove('is-drop-target');
  activeDropZoneEl = el || null;
  activeDropZoneEl?.classList.add('is-drop-target');
}
