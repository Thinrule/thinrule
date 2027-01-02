import { state } from '../core/store.js';
import { icon } from '../utils/icons.js';
import { renderDemoCopyButton } from './demo-link.js';

export function renderSharePopoverHtml(kind) {
  const open = state.openPopover === 'share';
  const copied = state.linkCopied;
  const demo = renderDemoCopyButton(kind);
  const label = kind === 'screen' ? 'Copy screen link' : 'Copy map link';
  return `<div class="popover-anchor">
    <button type="button" class="btn btn-ghost btn-icon btn-copy-link btn-share-trigger ${open ? 'active' : ''}"
      data-toggle-popover="share" aria-expanded="${open}" aria-haspopup="dialog" aria-label="Share links" data-tip="Share links">
      ${icon(copied ? 'check' : 'link', 'ic-sm')}
    </button>
    ${open ? `<div class="board-popover share-popover" role="dialog" aria-label="Share links">
      <div class="popover-label">Board link</div>
      <button type="button" class="popover-item ${copied ? 'is-copied copied' : ''}" data-copy-link="1">
        <span class="popover-item-left">${icon(copied ? 'check' : 'link', 'ic-sm')}<span>${copied ? 'Copied' : label}</span></span>
      </button>
    </div>` : ''}
  </div>${demo}`;
}
