import { applyBoardI18n } from '../../i18n.js';
import { esc, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { buildLiveUrlForScreen, resolveVariantPreviewUrl } from '../navigation/preview.js';
import { activeDecisionMessage, previewTarget } from '../threads/decisions.js';
import { buildThreadMessagesClient } from '../threads/messages.js';
import { pickThreadDecision } from '../threads/reply.js';
import { normalizeStructuredOptions } from '../utils/options.js';

function getOptions(commentId, replyId, archived) {
  const comment = state.comments.find(c => c.id === commentId);
  if (!comment) return [];
  const messages = buildThreadMessagesClient(comment);
  const message = archived
    ? messages.find(m => (m.replyId || '') === replyId)
    : activeDecisionMessage(comment, messages);
  if (!message || (message.replyId || '') !== replyId) return [];
  return normalizeStructuredOptions(message.options)
    .map(opt => ({ ...opt, target: previewTarget(opt, comment) }))
    .filter(opt => opt.target);
}

function safeSource(raw) {
  if (!raw) return '';
  try {
    const url = new URL(raw, document.baseURI);
    if (['http:', 'https:'].includes(url.protocol)) return esc(url.href);
  } catch { /* Invalid preview target. */ }
  return '';
}

function renderVisual(opt, archived) {
  const { image, url, screen, preset } = opt.target;
  const selected = screen?.presets?.find(p => p.id === preset);
  const specific = selected && (opt.preset || opt.target.fallback);
  const shot = selected?.shotUrl || (!specific && screen?.shotUrl);
  const preview = url ? resolveVariantPreviewUrl(url) : '';
  const isImage = /\.(?:png|webp|jpe?g|gif|avif|svg)(?:[?#]|$)/i.test(url);
  const live = safeSource(preview || buildLiveUrlForScreen(screen, preset));
  const src = safeSource(image || (isImage && preview) || (!preview && shot) || (!live && screen?.shotUrl));
  if (src) return `<img src="${src}" alt="${esc(opt.displayTitle)}" referrerpolicy="no-referrer">`;
  if (!live) return '<div class="option-preview-notice">No screenshot or live preview available.</div>';
  return `<iframe title="${esc(opt.displayTitle)}" src="${live}" sandbox="allow-scripts"
    referrerpolicy="no-referrer" ${archived ? 'inert' : ''}></iframe>`;
}

export function openOptionPreviewModal(button) {
  const { previewCommentId: cid, previewReplyId: rid, previewOptionKey, previewArchived } = button.dataset;
  const archived = previewArchived === '1' || Boolean(button.closest('#thread-history-modal'));
  const options = getOptions(cid, rid, archived);
  let index = options.findIndex(opt => opt.key === previewOptionKey);
  if (index < 0) return toast('This option is no longer available');
  if (document.getElementById('option-preview-modal')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'option-preview-modal';
  dialog.className = 'option-preview-modal';
  dialog.setAttribute('aria-labelledby', 'option-preview-title');
  dialog.addEventListener('close', () => dialog.remove(), { once: true });

  function renderContent() {
    const opt = options[index];
    dialog.innerHTML = `<section class="option-preview-modal-card">
      <header class="option-preview-modal-head">
        <div class="option-preview-tabs" role="group" aria-label="Options">
          ${options.map((item, i) => `<button type="button" class="option-preview-tab ${i === index ? 'active' : ''}"
            data-option-preview-index="${i}" aria-pressed="${i === index}">${esc(item.key)}</button>`).join('')}
        </div>
        <button type="button" class="option-preview-close" data-close-option-preview aria-label="Close preview">&times;</button>
      </header>
      <div class="option-preview-modal-body">
        <h2 class="option-preview-title" id="option-preview-title">${esc(opt.displayTitle)}</h2>
        ${opt.desc ? `<p class="option-preview-desc">${esc(opt.desc)}</p>` : ''}
        ${opt.target.fallback ? '<div class="option-preview-notice">Current screen. No separate preview was provided for this option.</div>' : ''}
        <div class="option-preview-visual">${renderVisual(opt, archived)}</div>
      </div>
      <footer class="option-preview-modal-foot">
        <span class="option-preview-kbd-hint">${options.length > 1 ? '← → Switch options · ' : ''}Esc Close</span>
        ${archived ? '<span class="option-preview-readonly-badge">Archived · Read only</span>'
          : `<button type="button" class="btn btn-primary" data-option-preview-choose>Choose ${esc(opt.key)}</button>`}
      </footer>
    </section>`;
    if (state.locale && state.locale !== 'en') applyBoardI18n(dialog, state.locale);
  }

  dialog.addEventListener('click', async event => {
    event.stopPropagation();
    const el = event.target;
    if (el === dialog || el.closest('[data-close-option-preview]')) return dialog.close();
    const tab = el.closest('[data-option-preview-index]');
    if (tab) {
      index = Number(tab.dataset.optionPreviewIndex);
      renderContent();
      dialog.querySelector('.option-preview-tab.active').focus();
      return;
    }
    const choose = el.closest('[data-option-preview-choose]');
    if (archived || !choose) return;
    const opt = options[index];
    const current = getOptions(cid, rid, false).find(item => item.key === opt.key);
    dialog.close();
    if (!current || ['label', 'desc', 'screenId', 'preset', 'previewUrl', 'imageUrl'].some(key => current[key] !== opt[key])) {
      return toast('This decision has changed. Review the latest options.');
    }
    try {
      await pickThreadDecision(cid, opt.label);
    } catch (error) {
      toast(`Could not send choice: ${error.message}`);
    }
  });
  renderContent();
  document.body.appendChild(dialog);
  dialog.showModal();
}
