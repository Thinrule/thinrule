import { getHardwareAudioState } from '../../hardware-audio.js';
import { esc } from '../core/dom.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { collapseScreenEntries } from '../navigation/entries.js';
import { getActivePreset } from '../navigation/screens.js';
import { getOwnerPendingBatchComments } from '../utils/comments.js';
import { icon } from '../utils/icons.js';
import { getLifecycle, getPresetVerdict, getPriority, getVerdict } from '../utils/screen-status.js';
import { LIFECYCLES, PIPELINE, VERDICTS } from '../utils/status.js';
import { renderDemoCopyButton } from './demo-link.js';

export function renderMobileActions(sc) {
  const productChapters = state.chapters.filter((c) => !isStorybookChapterId(c.id));
  const focusProductEntryCount = collapseScreenEntries(
    state.screens.filter((s) => !isStorybookChapterId(s.chapterId)),
    { activeScreenId: sc.id }
  ).length;
  const mobileTreeHtml = productChapters
    .map((ch) => {
      const chEntries = collapseScreenEntries(
        state.screens.filter((s) => s.chapterId === ch.id),
        { activeScreenId: sc.id }
      );
      if (chEntries.length === 0) return '';
      return `
        <div class="mobile-tree-group">
          <div class="mobile-tree-ch">${esc(ch.title)}</div>
          ${chEntries
            .map((entry) => {
              const itemLs = entry.lifecycle;
              const itemPins = entry.openPins;
              return `
                <button type="button" class="rail-screen-btn ${entry.isActive ? 'active' : ''}" data-open-inbox="${esc(entry.targetScreen.id)}">
                  <span class="sub-left">
                    <span class="ls-square ls-${esc(itemLs)}"></span>
                    <span class="sub-title-text">${esc(entry.title)}</span>
                  </span>
                  <span class="rail-screen-right">
                    ${entry.variantBadge ? `<span class="rail-variant-pill">${esc(entry.variantBadge)}</span>` : ''}
                    ${itemPins > 0 ? `<span class="badge badge-pin">${itemPins}</span>` : ''}
                  </span>
                </button>
              `;
            })
            .join('')}
        </div>
      `;
    })
    .join('');

  const activePresetMobile = getActivePreset(sc);
  const mobileVerdict = activePresetMobile ? getPresetVerdict(sc, activePresetMobile.id) : getVerdict(sc.id);
  const mobileLs = getLifecycle(sc);
  const mobilePrio = getPriority(sc.id);
  const mobileZoomLabel = state.screenZoom === 'fit' ? 'Fit' : `${Math.round(Number(state.screenZoom) * 100)}%`;
  const mobilePendingBatch = getOwnerPendingBatchComments().length;

  const mobileActionsSheetHtml =
    state.mobileDrawer === 'actions'
      ? `
      <div class="mobile-actions-sheet" role="dialog" aria-label="Screen actions">
        <div class="mobile-sheet-head">
          <strong>${activePresetMobile ? `State: ${esc(activePresetMobile.label)}` : 'Screen actions'}</strong>
          <button type="button" class="btn btn-ghost" data-mobile-close="1" aria-label="Close">&times;</button>
        </div>
        <div class="mobile-actions-body">
          <div class="mobile-action-section">
            <span class="mono">Verdict</span>
            <div class="seg mobile-verdict-seg" role="group" aria-label="Screen verdict">
              ${VERDICTS.map(
                (item) =>
                  `<button type="button" class="seg-btn ${mobileVerdict === item.id ? `active-${item.id}` : ''}" data-set-verdict="${item.id}">${item.label}</button>`
              ).join('')}
            </div>
          </div>
          <div class="mobile-action-row">
            <label class="ls-select-wrap" style="flex:1;">
              <span class="ls-square ls-${esc(mobileLs)}"></span>
              <select class="select-ctrl" style="flex:1;" data-set-lifecycle="1" aria-label="Screen status">
                ${LIFECYCLES.map((item) => `<option value="${item.id}" ${mobileLs === item.id ? 'selected' : ''}>${item.label}</option>`).join('')}
              </select>
            </label>
            <select class="select-ctrl" style="flex:1;" data-set-priority="1" aria-label="Priority">
              ${PIPELINE.map((pr) => `<option value="${pr.id}" ${mobilePrio === pr.id ? 'selected' : ''}>${pr.label}</option>`).join('')}
            </select>
          </div>
          <div class="mobile-action-row">
            ${renderDemoCopyButton('screen')}
            <button type="button" class="btn btn-copy-link ${state.linkCopied ? 'copied' : ''}" style="flex:1;" data-copy-link="1">${icon(state.linkCopied ? 'check' : 'link', 'ic-sm')}<span>${state.linkCopied ? 'Copied' : 'Copy link'}</span></button>
            <button type="button" class="btn btn-primary btn-batch ${state.batchCopied ? 'copied' : ''}" style="flex:1;" data-copy-batch="1">${icon(state.batchCopied ? 'check' : 'copy', 'ic-sm')}<span>${state.batchCopied ? 'Copied' : `Copy instructions${mobilePendingBatch > 0 ? ` (${mobilePendingBatch})` : ''}`}</span></button>
          </div>
          <div class="mobile-action-row">
            <button type="button" class="btn" style="flex:1;" data-back-map="1">${icon('back', 'ic-sm')}<span>Product map</span></button>
            <button type="button" class="btn" data-toggle-chrome="1">${icon(state.chrome === 'light' ? 'moon' : 'sun', 'ic-sm')}<span>Theme</span></button>
            <button type="button" class="btn" data-audio-toggle="1" aria-label="Sound">${icon(getHardwareAudioState().active ? 'volumeOn' : 'volumeOff', 'ic-sm')}</button>
            <button type="button" class="btn btn-ghost" data-logout="1">${icon('logout', 'ic-sm')}<span>Sign out</span></button>
          </div>
        </div>
      </div>`
      : '';
  return { focusProductEntryCount, mobileZoomLabel, mobilePendingBatch, mobileActionsSheetHtml };
}
