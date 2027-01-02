import { state } from '../core/store.js';
import { applyDesktopScale, showStageZoomHud, stepScreenZoom } from '../stage/scale.js';
import { applyImageAttachmentToTarget } from '../threads/attachments.js';
import { activeDropZoneEl, hasDraggedImageFiles, resolveImageDropZone, setActiveDropZone } from '../threads/drop.js';

export function bindThreadDrop() {
  // Drag & Drop image files directly onto thread cards or pin composer
  document.addEventListener('dragover', (e) => {
    const t = e.target;
    if (!t || typeof t.closest !== 'function') return;
    const zone = t.closest('.thread-card[data-thread-card], .pin-thread-popover[data-thread-card], .pin-composer');
    if (!zone) return;
    const types = Array.from(e.dataTransfer?.types || []);
    if (!types.includes('Files')) return;
    e.preventDefault();
    zone.classList.add('is-drop-target');
  });

  document.addEventListener('dragleave', (e) => {
    const t = e.target;
    if (!t || typeof t.closest !== 'function') return;
    const zone = t.closest('.thread-card[data-thread-card], .pin-thread-popover[data-thread-card], .pin-composer');
    if (zone && !zone.contains(e.relatedTarget)) {
      zone.classList.remove('is-drop-target');
    }
  });

  document.addEventListener('drop', async (e) => {
    const t = e.target;
    if (!t || typeof t.closest !== 'function') return;
    const zone = t.closest('.thread-card[data-thread-card], .pin-thread-popover[data-thread-card], .pin-composer');
    if (!zone) return;
    zone.classList.remove('is-drop-target');
    const files = Array.from(e.dataTransfer?.files || []).filter((f) => f && String(f.type || '').startsWith('image/'));
    if (files.length === 0) return;
    e.preventDefault();
    const targetKey = zone.classList.contains('pin-composer') ? 'new-pin' : `reply:${zone.dataset.threadCard}`;
    for (const file of files.slice(0, 6)) {
      await applyImageAttachmentToTarget(targetKey, file);
    }
  });
}

export function bindDragPaste() {
  document.addEventListener('dragover', (e) => {
    if (!hasDraggedImageFiles(e.dataTransfer)) return;
    const zone = resolveImageDropZone(e.target);
    if (!zone) {
      setActiveDropZone(null);
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setActiveDropZone(zone.el);
  });

  document.addEventListener('dragleave', (e) => {
    if (!activeDropZoneEl) return;
    if (e.relatedTarget && activeDropZoneEl.contains(e.relatedTarget)) return;
    const nextZone = resolveImageDropZone(e.relatedTarget);
    setActiveDropZone(nextZone?.el || null);
  });

  document.addEventListener('drop', async (e) => {
    const zone = resolveImageDropZone(e.target);
    setActiveDropZone(null);
    if (!zone) return;
    const files = Array.from(e.dataTransfer?.files || []).filter((f) => String(f.type || '').startsWith('image/'));
    if (files.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    for (const imgFile of files.slice(0, 6)) {
      await applyImageAttachmentToTarget(zone.targetKey, imgFile);
    }
  });

  document.addEventListener('paste', async (e) => {
    if (document.getElementById('thread-history-modal')) return;
    if (state.level === 'inbox' && (e.metaKey || e.ctrlKey) && !e.altKey) {
      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        stepScreenZoom(1);
        return;
      }
      if (e.key === '-') {
        e.preventDefault();
        stepScreenZoom(-1);
        return;
      }
      if (e.key === '0') {
        e.preventDefault();
        state.screenZoom = 'fit';
        applyDesktopScale();
        showStageZoomHud('Fit');
        return;
      }
    }
    const targetEl = e.target;
    if (!targetEl) return;
    let attachTarget = null;
    if (targetEl.id === 'new-pin-text') {
      attachTarget = 'new-pin';
    } else if (targetEl.matches?.('[data-reply-form] textarea')) {
      const form = targetEl.closest('[data-reply-form]');
      if (form?.dataset.replyForm) attachTarget = `reply:${form.dataset.replyForm}`;
    }
    if (!attachTarget) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((it) => it.kind === 'file' && String(it.type || '').startsWith('image/'));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    await applyImageAttachmentToTarget(attachTarget, file);
  });
}
