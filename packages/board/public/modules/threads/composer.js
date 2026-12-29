import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { renderPanelDragGripSvg } from '../pins/floating.js';
import { computeComposerDisplayKey } from '../utils/comments.js';
import { renderAttachButtonHtml, renderDraftAttachmentsHtml } from './attachments.js';
import { renderVoiceButtonHtml } from './voice.js';

export function renderPinComposer(expectedAppRoute) {
  let composerPreviewHtml = '';
  let composerCardHtml = '';
  if (state.pendingPin) {
    const pp = state.pendingPin;
    const savedComposerPos = pp.dragPos || null;
    const composerPosStyle = savedComposerPos
      ? `left:${Math.round(savedComposerPos.left)}px;top:${Math.round(savedComposerPos.top)}px;`
      : 'left:0px;top:0px;visibility:hidden;';
    composerPreviewHtml =
      pp.pinW >= 1.5 && pp.pinH >= 1.5
        ? `<div class="drag-rect" data-pending-pin="1" style="inset-inline-start:${pp.pinX}%;inset-block-start:${pp.pinY}%;inline-size:${pp.pinW}%;block-size:${pp.pinH}%;"></div>`
        : `<div class="pin-badge ${state.session?.role === 'owner' ? 'owner' : 'team'}" data-pending-pin="1" style="inset-inline-start:${pp.pinX}%;inset-block-start:${pp.pinY}%;">+</div>`;

    const composerDisplayKey = computeComposerDisplayKey(pp, expectedAppRoute);
    composerCardHtml = `
      <div class="pin-composer ${savedComposerPos ? 'is-user-dragged' : ''}" style="${composerPosStyle}">
        <div class="pin-composer-head" data-drag-panel="pin-composer" title="Drag to move">
          <div class="pin-composer-head-left">
            <span class="panel-drag-grip" aria-hidden="true">${renderPanelDragGripSvg()}</span>
            <span class="mono pin-composer-key" title="${esc(composerDisplayKey)}">${esc(composerDisplayKey)}</span>
          </div>
          <button type="button" class="btn btn-ghost thread-resolve-btn" data-cancel-pin="1" aria-label="Cancel">&times;</button>
        </div>
        ${renderDraftAttachmentsHtml(pp.attachments, 'data-remove-pin-shot', '1')}
        <textarea id="new-pin-text" rows="3" placeholder="${state.boardEdition === 'free' ? 'Describe what should change (paste or attach 1 screenshot)...' : 'Describe what should change (paste or drop up to 6 screenshots)...'}"></textarea>
        <div class="composer-hint">
          <span class="composer-keys">${
            state.boardEdition === 'free'
              ? '<kbd class="hk">Enter</kbd> send <span class="composer-dot">·</span> <kbd class="hk">\u2318V</kbd> 1 screenshot <span class="composer-dot">·</span> <kbd class="hk">\u21E7\u21B5</kbd> newline'
              : '<kbd class="hk">Enter</kbd> send <span class="composer-dot">·</span> <kbd class="hk">\u2318V</kbd> image <span class="composer-dot">·</span> <kbd class="hk">\u21E7\u21B5</kbd> newline'
          }</span>
          <span class="mono">${pp.pinW >= 1.5 ? 'Region' : 'Pin'}</span>
        </div>
        <div class="pin-composer-foot">
          ${renderAttachButtonHtml('new-pin')}
          ${renderVoiceButtonHtml('new-pin')}
          <button type="button" class="btn btn-primary" style="margin-inline-start:auto;" data-save-pin="1">Add comment</button>
        </div>
      </div>
    `;
  }
  return { composerPreviewHtml, composerCardHtml };
}
