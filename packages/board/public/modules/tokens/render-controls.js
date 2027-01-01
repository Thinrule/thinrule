import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { normalizeCssColorToHex, parsePxValue } from '../utils/colors.js';
import { icon } from '../utils/icons.js';
import { sanitizeInlineSwatchColor } from '../utils/token-css.js';
import { renderTokenTasteRulesInlineHtml } from './render-taste.js';

export function renderTokenColorRowHtml(item, { interactive = true } = {}) {
  const id = item.id;
  const draft = state.tokenDraftChanges[id] || null;
  const origVal = draft?.before || item.value;
  const curVal = draft ? draft.after : item.value;
  const hexVal = normalizeCssColorToHex(curVal, '#ef5347');
  const isSelected = state.tokenSelectedKey === id;
  const curScope = draft?.scope || (state.tokenSelectedElement && state.tokenDefaultScope === 'selected' ? 'selected' : item.tokenName ? 'token' : 'cluster');
  const scopeLabel = curScope === 'selected' ? 'Element' : curScope === 'cluster' ? 'Cluster' : 'Global';
  const canScopeElement = Boolean(state.tokenSelectedElement?.selector || (item.selectors && item.selectors.length > 0));
  const xrayAttr = esc(JSON.stringify({ boundSelectors: item.selectors || [], label: `${item.label}${item.usageCount ? ` (${item.usageCount})` : ''}` }));
  return `
    <div class="tr-token-row-wrap ${isSelected ? 'is-selected' : ''} ${draft ? 'is-modified' : ''}" data-token-row-id="${esc(id)}" data-xray-payload="${xrayAttr}">
      <div class="tr-kv-row tr-token-row tr-color-row">
        <div class="token-row-left">
          ${
            interactive
              ? `<label class="tr-color-swatch-wrap" title="Pick color for ${esc(item.label)}">
                   <input type="color" class="tr-color-native" value="${esc(hexVal)}"
                     data-token-color-picker="${esc(id)}"
                     data-token-name="${esc(item.tokenName || '')}"
                     data-token-before="${esc(origVal)}"
                     data-token-prop="${esc(item.property || 'color')}"
                     data-token-scope="${esc(curScope)}"
                     data-token-source="${item.tokenName ? 'token' : 'local_rule'}"
                     data-token-selectors="${esc(JSON.stringify(item.selectors || []))}"
                     data-token-usage="${Number(item.usageCount || 0)}"
                     aria-label="Pick color for ${esc(item.label)}" />
                   <span class="tr-color-swatch-face tr-swatch-forced" style="background:${esc(sanitizeInlineSwatchColor(curVal))};"></span>
                 </label>`
              : `<span class="token-swatch tr-swatch-forced" style="background:${esc(sanitizeInlineSwatchColor(curVal))};" aria-hidden="true"></span>`
          }
          <button type="button" class="tr-token-select-btn" data-select-token-row="${esc(id)}" data-select-token-name="${esc(item.tokenName || item.label)}" data-select-token-cat="color" title="${esc(item.label)}">
            <span class="token-name mono">${esc(item.label)}</span>
            ${item.usageCount > 0 ? `<span class="tr-usage-badge mono">${item.usageCount}</span>` : ''}
          </button>
        </div>
        <div class="tr-token-right">
          ${
            interactive
              ? `<input type="text" class="tr-val-input mono" value="${esc(curVal)}"
                   data-token-color-text="${esc(id)}"
                   data-token-name="${esc(item.tokenName || '')}"
                   data-token-before="${esc(origVal)}"
                   data-token-prop="${esc(item.property || 'color')}"
                   data-token-scope="${esc(curScope)}"
                   data-token-source="${item.tokenName ? 'token' : 'local_rule'}"
                   data-token-selectors="${esc(JSON.stringify(item.selectors || []))}"
                   data-token-usage="${Number(item.usageCount || 0)}"
                   aria-label="Color value for ${esc(item.label)}" />
                 ${
                   draft && canScopeElement
                     ? `<button type="button" class="tr-scope-chip ${curScope === 'selected' ? 'is-element' : ''}" data-toggle-change-scope="${esc(id)}" data-tip="Toggle scope: Global token vs Selected element only">${esc(scopeLabel)}</button>`
                     : ''
                 }
                 ${
                   draft
                     ? `<button type="button" class="tr-reset-one-btn" data-reset-token-change="${esc(id)}" aria-label="Reset ${esc(item.label)}" data-tip="Revert to ${esc(origVal)}">${icon('rotate', 'ic-xs')}</button>`
                     : ''
                 }`
              : `<span class="token-val mono">${esc(curVal)}</span>`
          }
        </div>
      </div>
      ${isSelected ? renderTokenTasteRulesInlineHtml(id, { tokenName: item.tokenName || item.label, component: state.tokenSelectedElement?.component || '', category: 'color' }) : ''}
    </div>
  `;
}

export function renderTokenMetricScrubberRowHtml(item, { interactive = true } = {}) {
  const id = item.id;
  const draft = state.tokenDraftChanges[id] || null;
  const origVal = draft?.before || item.value;
  const curVal = draft ? draft.after : item.value;
  const basePx = Math.max(0, Math.min(64, Math.round(parsePxValue(origVal) ?? 8)));
  const parsedPx = parsePxValue(curVal) ?? parsePxValue(origVal) ?? 8;
  const clampedPx = Math.max(0, Math.min(64, Math.round(parsedPx)));
  const isSelected = state.tokenSelectedKey === id;
  const curScope = draft?.scope || (state.tokenSelectedElement && state.tokenDefaultScope === 'selected' ? 'selected' : item.tokenName ? 'token' : 'cluster');
  const scopeLabel = curScope === 'selected' ? 'Element' : curScope === 'cluster' ? 'Cluster' : 'Global';
  const canScopeElement = Boolean(state.tokenSelectedElement?.selector || (item.selectors && item.selectors.length > 0));
  const xrayAttr = esc(JSON.stringify({ boundSelectors: item.selectors || [], label: `${item.label} · ${curVal}` }));
  return `
    <div class="tr-token-row-wrap tr-scrubber-row ${isSelected ? 'is-selected' : ''} ${draft ? 'is-modified' : ''}" data-token-row-id="${esc(id)}" data-xray-payload="${xrayAttr}">
      <div class="tr-scrubber-bar">
        ${
          interactive
            ? `<input type="range" class="tr-range-bg-input" min="0" max="64" step="1" value="${clampedPx}"
                 style="--attr-min:0;--attr-max:64;--control-value:${clampedPx};--base-value:${basePx};"
                 aria-label="${esc(item.label)} (${esc(item.category)})"
                 aria-valuetext="${clampedPx}px"
                 data-token-range-scrubber="${esc(id)}"
                 data-token-name="${esc(item.tokenName || '')}"
                 data-token-before="${esc(origVal)}"
                 data-token-prop="${esc(item.property || (item.category === 'radius' ? 'border-radius' : 'gap'))}"
                 data-token-cat="${esc(item.category)}"
                 data-token-scope="${esc(curScope)}"
                 data-token-source="${item.tokenName ? 'token' : 'local_rule'}"
                 data-token-selectors="${esc(JSON.stringify(item.selectors || []))}"
                 data-token-usage="${Number(item.usageCount || 0)}" />
               <span class="tr-scrubber-origin" style="--attr-min:0;--attr-max:64;--base-value:${basePx};" aria-hidden="true"></span>
               <span class="tr-scrubber-ticks" aria-hidden="true"></span>`
            : ''
        }
        <div class="tr-scrubber-content">
          <button type="button" class="tr-token-select-btn" data-select-token-row="${esc(id)}" data-select-token-name="${esc(item.tokenName || item.label)}" data-select-token-cat="${esc(item.category)}" title="${esc(item.label)}">
            <span class="token-name mono">${esc(item.label)}</span>
            ${item.usageCount > 0 ? `<span class="tr-usage-badge mono">${item.usageCount}</span>` : ''}
          </button>
          <div class="tr-scrubber-right">
            ${draft ? `<span class="tr-delta-chip mono">${esc(origVal)} &rarr; ${esc(curVal)}</span>` : ''}
            ${
              interactive
                ? `<label class="tr-px-field">
                     <input type="number" class="tr-px-input mono" min="0" max="64" step="1" value="${clampedPx}"
                       data-token-px-input="${esc(id)}"
                       data-token-name="${esc(item.tokenName || '')}"
                       data-token-before="${esc(origVal)}"
                       data-token-prop="${esc(item.property || (item.category === 'radius' ? 'border-radius' : 'gap'))}"
                       data-token-cat="${esc(item.category)}"
                       data-token-scope="${esc(curScope)}"
                       data-token-source="${item.tokenName ? 'token' : 'local_rule'}"
                       data-token-selectors="${esc(JSON.stringify(item.selectors || []))}"
                       data-token-usage="${Number(item.usageCount || 0)}"
                       aria-label="${esc(item.label)} in pixels" />
                     <span class="tr-px-unit mono">px</span>
                   </label>
                   ${
                     draft && canScopeElement
                       ? `<button type="button" class="tr-scope-chip ${curScope === 'selected' ? 'is-element' : ''}" data-toggle-change-scope="${esc(id)}" data-tip="Toggle scope: Global token vs Selected element only">${esc(scopeLabel)}</button>`
                       : ''
                   }
                   ${
                     draft
                       ? `<button type="button" class="tr-reset-one-btn" data-reset-token-change="${esc(id)}" aria-label="Reset ${esc(item.label)}" data-tip="Revert to ${esc(draft.before || item.value)}">${icon('rotate', 'ic-xs')}</button>`
                       : ''
                   }`
                : `<span class="token-val mono">${esc(curVal)}</span>`
            }
          </div>
        </div>
      </div>
      ${isSelected ? renderTokenTasteRulesInlineHtml(id, { tokenName: item.tokenName || item.label, component: state.tokenSelectedElement?.component || '', category: item.category }) : ''}
    </div>
  `;
}
