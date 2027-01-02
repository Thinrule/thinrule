import { esc, postToLiveIframe } from '../core/dom.js';
import { renderPanelDragGripSvg } from '../pins/floating.js';
import { filterReadableComponents, isReadableComponentName } from '../utils/dom-anchor.js';
import { cancelLiveInlineTextEdit, positionInlineTextBar, updateInlineTextBarUi } from './bar.js';
import { saveLiveInlineTextEdit } from './save.js';

export function mountInlineTextBar(ed, anchorTarget) {
  const existingBar = document.getElementById('tr-inline-text-bar');
  if (existingBar) existingBar.remove();
  const isPlaceholder = Boolean(ed.isPlaceholder);
  const origText = ed.before;
  const currentText = ed.draftText;
  const readableMountComps = filterReadableComponents(ed.diag?.reactComponents);
  const reactComp =
    (isReadableComponentName(ed.componentName) ? ed.componentName : '') ||
    (readableMountComps.length > 0 ? readableMountComps[readableMountComps.length - 1] : '');
  const compPillLabel = reactComp || 'This component';
  const bar = document.createElement('div');
  bar.id = 'tr-inline-text-bar';
  bar.className = 'board-popover tr-inline-text-bar';
  bar.setAttribute('role', 'dialog');
  bar.setAttribute('aria-label', 'Edit text');
  bar.innerHTML = `
    <div class="te-bar-head" data-drag-panel="text-edit" title="Drag to move">
      <div class="te-bar-title-row">
        <span class="panel-drag-grip" aria-hidden="true">${renderPanelDragGripSvg()}</span>
        <span class="text-edit-kind-badge">T</span>
        <span class="te-bar-title">${isPlaceholder ? 'Edit placeholder' : 'Edit text'}</span>
      </div>
      <div class="te-bar-head-actions">
        <button type="button" class="te-bar-ghost-btn" data-te-reset="1" hidden>Reset</button>
        <button type="button" class="te-bar-ghost-btn te-bar-close" data-te-cancel="1" aria-label="Cancel">\u2715</button>
      </div>
    </div>
    ${
      isPlaceholder
        ? `<input type="text" class="te-bar-ph-input" data-te-ph-input="1" value="${esc(currentText)}" placeholder="New placeholder text..." />`
        : `<div class="te-bar-diff">
            <span class="te-before" title="${esc(origText)}">${esc(origText)}</span>
            <span class="te-arrow" aria-hidden="true">\u2192</span>
            <span class="te-after" data-te-after-preview="1">${esc(currentText)}</span>
          </div>`
    }
    <div class="te-bar-scope" role="group" aria-label="Apply scope">
      <button type="button" class="te-scope-btn active" data-te-scope="this_element" aria-pressed="true">Only here</button>
      <button type="button" class="te-scope-btn" data-te-scope="component" aria-pressed="false">${esc(compPillLabel)}</button>
      <button type="button" class="te-scope-btn" data-te-scope="product_wide" aria-pressed="false">Across product</button>
    </div>
    <input type="text" class="te-bar-note-input" data-te-note="1" placeholder="Optional note for agent (e.g. update everywhere, keep short)..." />
    <div class="te-bar-foot">
      <span class="te-bar-hint">${isPlaceholder ? 'Type above · Enter saves' : 'Type directly on screen · Esc cancels'}</span>
      <div class="te-bar-foot-btns">
        <button type="button" class="te-bar-cancel-btn" data-te-cancel="1">Cancel</button>
        <button type="button" class="te-bar-save-btn" data-te-save="1" disabled>Save edit</button>
      </div>
    </div>
  `;
  document.body.appendChild(bar);
  positionInlineTextBar(bar, ed.iframe, anchorTarget);
  updateInlineTextBarUi();

  const phInput = bar.querySelector('[data-te-ph-input]');
  if (phInput) {
    phInput.addEventListener('input', () => {
      ed.draftText = phInput.value;
      if (ed.bridgeMode) {
        postToLiveIframe({ type: 'thinrule:text-edit-set-placeholder', value: phInput.value }, ed.iframe);
      } else if (ed.el) {
        ed.el.setAttribute('placeholder', phInput.value);
      }
      updateInlineTextBarUi();
    });
    phInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        cancelLiveInlineTextEdit({ keepDraft: false });
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        void saveLiveInlineTextEdit();
      }
    });
    phInput.focus();
    phInput.select();
  }

  const noteEl = bar.querySelector('[data-te-note]');
  if (noteEl) {
    noteEl.addEventListener('input', () => {
      ed.note = noteEl.value;
    });
    noteEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        cancelLiveInlineTextEdit({ keepDraft: false });
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        void saveLiveInlineTextEdit();
      }
    });
  }
  return bar;
}
