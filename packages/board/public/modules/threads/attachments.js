import { actions } from '../core/actions.js';
import { esc, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { getExpectedAppRoute } from '../navigation/preview.js';
import { positionFloatingPinPanels } from '../pins/floating.js';
import { computeComposerDisplayKey } from '../utils/comments.js';
import { icon } from '../utils/icons.js';
import { autoResizeTextarea } from './voice.js';

export function renderDraftAttachmentsHtml(list, removeAttr, removeTarget = '1') {
  if (!Array.isArray(list) || list.length === 0) return '';
  if (list.length === 1) {
    const it = list[0];
    return `
      <div class="${removeAttr === 'data-remove-pin-shot' ? 'pin-composer-shot' : 'reply-attach-preview'}">
        <img src="${it.previewUrl}" alt="Screenshot" />
        <span class="pin-composer-shot-badge">${it.isAuto ? 'Auto-captured' : 'Screenshot'}</span>
        <button type="button" class="shot-remove-x" ${removeAttr}="${esc(removeTarget)}" data-remove-idx="0" title="Remove screenshot">&times;</button>
      </div>
    `;
  }
  return `
    <div class="draft-attach-strip" aria-label="Attached screenshots (${list.length}/6)">
      ${list
        .map(
          (it, idx) => `
          <div class="draft-attach-tile">
            <img src="${it.previewUrl}" alt="Screenshot ${idx + 1}" />
            <span class="draft-attach-num">${idx + 1}</span>
            <button type="button" class="shot-remove-x" ${removeAttr}="${esc(removeTarget)}" data-remove-idx="${idx}" title="Remove screenshot">&times;</button>
          </div>
        `
        )
        .join('')}
    </div>
  `;
}

async function prepareImageAttachment(file) {
  if (!file || !String(file.type || '').startsWith('image/')) return null;
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
  const img = await new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('Image decode failed'));
    im.src = dataUrl;
  });
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return await new Promise((resolve) => {
    canvas.toBlob(
      (webpBlob) => {
        if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size >= 64) {
          resolve({
            blob: webpBlob,
            mime: 'image/webp',
            previewUrl: canvas.toDataURL('image/webp', 0.8),
            name: file.name || 'screenshot.webp',
          });
        } else {
          canvas.toBlob((pngBlob) => {
            if (!pngBlob || pngBlob.size < 64) {
              resolve(null);
              return;
            }
            resolve({
              blob: pngBlob,
              mime: 'image/png',
              previewUrl: canvas.toDataURL('image/png'),
              name: file.name || 'screenshot.png',
            });
          }, 'image/png');
        }
      },
      'image/webp',
      0.86
    );
  });
}

let pendingAttachTarget = null;
export function getMaxAttachmentsForTarget(targetKey) {
  if (state.boardEdition === 'free') {
    return String(targetKey || '').startsWith('reply:') ? 0 : 1;
  }
  return 6;
}

export function triggerAttachShotPicker(targetKey) {
  const maxAtt = getMaxAttachmentsForTarget(targetKey);
  if (maxAtt <= 0) {
    toast('Reply screenshots are part of Thinrule Pro (attach 1 screenshot on the root pin in Free)');
    return;
  }
  pendingAttachTarget = targetKey;
  let inp = document.getElementById('board-shot-file-input');
  if (!inp) {
    inp = document.createElement('input');
    inp.id = 'board-shot-file-input';
    inp.type = 'file';
    inp.accept = 'image/png,image/jpeg,image/webp';
    inp.hidden = true;
    inp.addEventListener('change', async () => {
      const files = Array.from(inp.files || []);
      inp.value = '';
      if (files.length === 0 || !pendingAttachTarget) return;
      for (const file of files.slice(0, 6)) {
        await applyImageAttachmentToTarget(pendingAttachTarget, file);
      }
    });
    document.body.appendChild(inp);
  }
  inp.multiple = maxAtt > 1;
  inp.click();
}

export function refreshPendingPinShotDom() {
  const composer = document.querySelector('.pin-composer');
  const pp = state.pendingPin;
  if (!composer || !pp) return;
  composer.querySelector('.pin-composer-shot')?.remove();
  composer.querySelector('.draft-attach-strip')?.remove();
  const list = Array.isArray(pp.attachments) ? pp.attachments : [];
  if (list.length === 0) {
    positionFloatingPinPanels();
    return;
  }
  const wrap = document.createElement('div');
  wrap.innerHTML = renderDraftAttachmentsHtml(list, 'data-remove-pin-shot', '1').trim();
  const node = wrap.firstElementChild;
  const ta = composer.querySelector('#new-pin-text');
  if (node && ta) {
    ta.before(node);
    node.querySelectorAll('img').forEach((img) => {
      if (!img.complete) {
        img.addEventListener('load', () => positionFloatingPinPanels(), { once: true });
      }
    });
  }
  positionFloatingPinPanels();
}

export function refreshPendingPinMetaDom(pp, sc) {
  const keyEl = document.querySelector('.pin-composer .pin-composer-key');
  if (!keyEl || !pp) return;
  const expectedAppRoute = sc ? getExpectedAppRoute(sc) : '';
  const displayKey = computeComposerDisplayKey(pp, expectedAppRoute);
  keyEl.textContent = displayKey;
  keyEl.setAttribute('title', displayKey);
}

export async function applyImageAttachmentToTarget(targetKey, file) {
  try {
    const maxAtt = getMaxAttachmentsForTarget(targetKey);
    if (maxAtt <= 0) {
      toast('Reply screenshots are part of Thinrule Pro (attach 1 screenshot on the root pin in Free)');
      return;
    }
    const att = await prepareImageAttachment(file);
    if (!att) {
      toast('Could not read image');
      return;
    }
    if (targetKey === 'new-pin' && state.pendingPin) {
      if (!Array.isArray(state.pendingPin.attachments)) state.pendingPin.attachments = [];
      if (state.pendingPin.attachments.length >= maxAtt) {
        toast(
          state.boardEdition === 'free'
            ? 'Thinrule Free supports 1 manual screenshot per pin (remove it to replace)'
            : `Maximum ${maxAtt} screenshots per comment`
        );
        return;
      }
      state.pendingPin.attachments.push({ ...att, isAuto: false });
      refreshPendingPinShotDom();
      toast(`Attached ${state.pendingPin.attachments.length} ${state.pendingPin.attachments.length === 1 ? 'screenshot' : 'screenshots'}`);
      return;
    }
    if (targetKey.startsWith('reply:')) {
      const cid = targetKey.slice('reply:'.length);
      if (!Array.isArray(state.replyAttachments[cid])) state.replyAttachments[cid] = [];
      if (state.replyAttachments[cid].length >= maxAtt) {
        toast(`Maximum ${maxAtt} screenshots per reply`);
        return;
      }
      state.replyAttachments[cid].push({ ...att, isAuto: false });
      const form = document.querySelector(`[data-reply-form="${CSS.escape(cid)}"]`);
      const ta = form?.querySelector('textarea');
      const savedVal = ta?.value || '';
      const selStart = ta?.selectionStart ?? savedVal.length;
      const selEnd = ta?.selectionEnd ?? savedVal.length;
      actions.render(true);
      const nextTa = document.querySelector(`[data-reply-form="${CSS.escape(cid)}"] textarea`);
      if (nextTa) {
        nextTa.value = savedVal;
        autoResizeTextarea(nextTa);
        nextTa.focus({ preventScroll: true });
        try {
          nextTa.setSelectionRange(selStart, selEnd);
        } catch {
          // ignore
        }
      }
      toast(`Attached ${state.replyAttachments[cid].length} ${state.replyAttachments[cid].length === 1 ? 'screenshot' : 'screenshots'} to reply`);
    }
  } catch {
    toast('Could not process image');
  }
}

export function renderAttachButtonHtml(targetKey) {
  if (getMaxAttachmentsForTarget(targetKey) <= 0) return '';
  const tip =
    state.boardEdition === 'free'
      ? 'Attach 1 screenshot (or Cmd+V)'
      : 'Attach screenshot (or Cmd+V)';
  return `<button type="button" class="btn btn-ghost attach-shot-btn" data-attach-shot="${esc(targetKey)}" title="${tip}" aria-label="Attach screenshot">${icon('image', 'ic-sm')}</button>`;
}
