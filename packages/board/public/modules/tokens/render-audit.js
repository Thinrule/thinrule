import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { normalizeCssColorToHex, parsePxValue } from '../utils/colors.js';
import { icon } from '../utils/icons.js';
import { sanitizeInlineSwatchColor } from '../utils/token-css.js';
import { renderTokenTasteRulesInlineHtml } from './render-taste.js';

/* =====================================================================
   TOKEN LAB RENDERERS - FREE / READ-ONLY AUDIT & X-RAY
   ===================================================================== */
export function renderTokenAuditSummaryHtml(audit, { contextLabel = '', inCanvas = false } = {}) {
  const sum = audit.summary || {};
  const mode = audit.mode === 'Computed-only' ? 'Computed-only' : 'Full';
  const unboundCount = Number(sum.unboundHardcodedCount || audit.unboundOutliers?.length || 0);
  const noiseCount = Number(sum.noiseVarsFiltered || 0);
  const parts = [
    `${Number(sum.grayCount || 0)} grays`,
    `${Number(sum.accentCount || 0)} accents`,
    `${Number(sum.radiusCount || 0)} radii`,
    ...(Number(sum.spacingCount || 0) > 0 ? [`${Number(sum.spacingCount)} spacing`] : []),
  ];
  const elSel = state.tokenSelectedElement;
  return `
    <div class="tr-audit-head">
      <div class="tr-audit-top">
        <div class="tr-audit-title-row">
          <span class="tokens-panel-title">${contextLabel ? esc(contextLabel) : 'Token Lab'}</span>
          <span class="tr-mode-pill ${mode === 'Full' ? 'is-full' : 'is-computed'}" data-tip="${mode === 'Full' ? 'Semantic CSS custom properties + computed DOM audit' : 'Computed-only mode (no semantic CSS vars detected; editing clusters & outliers)'}">${esc(mode)}</span>
          ${noiseCount > 0 ? `<span class="tr-noise-pill" data-tip="${noiseCount} framework/utility CSS variables filtered out">--tw-* filtered</span>` : ''}
        </div>
        <div class="tr-audit-actions">
          ${
            !inCanvas
              ? `<button type="button" class="tr-icon-btn ${state.tokenInspectElementMode ? 'active' : ''}" data-token-inspect-el="1" aria-pressed="${state.tokenInspectElementMode}" data-tip="Inspect element||Click an element on the live screen to scope changes to that element only.">${icon('pointer', 'ic-xs')}</button>`
              : ''
          }
          <button type="button" class="tr-icon-btn" data-refresh-token-audit="1" aria-label="Re-audit live screen" data-tip="Re-audit tokens & outliers">${icon('rotate', 'ic-xs')}</button>
        </div>
      </div>
      <div class="tr-audit-summary-line mono">
        <span>${esc(parts.join(' · '))}</span>
        <button type="button" class="tr-audit-unbound-link ${unboundCount > 0 ? 'has-unbound' : ''}" data-token-filter="unbound">
          ${unboundCount} unbound
        </button>
      </div>
      ${
        elSel
          ? `<div class="tr-selected-el-chip">
              <span class="tr-selected-el-label mono" title="${esc(elSel.selector)}">Target: ${esc(elSel.component || elSel.tag || elSel.selector)}</span>
              <button type="button" class="tr-scope-chip ${state.tokenDefaultScope === 'selected' ? 'is-element' : ''}" data-toggle-default-scope="1" data-tip="Switch default edit scope between Selected element only and Global token">${state.tokenDefaultScope === 'selected' ? 'Element only' : 'Global'}</button>
              <button type="button" class="tr-selected-el-clear" data-clear-selected-element="1" aria-label="Clear selected element">&times;</button>
            </div>`
          : ''
      }
      <div class="tr-filter-pills" role="tablist" aria-label="Filter token categories">
        ${[
          ['all', 'All'],
          ['color', 'Color'],
          ['radius', 'Radius'],
          ['spacing', 'Spacing'],
          ['unbound', `${unboundCount}`],
        ]
          .map(([fid, flabel]) => {
            const active = state.tokenFilter === fid;
            const isProof = fid === 'unbound' && unboundCount > 0;
            const labelHtml =
              fid === 'unbound'
                ? `${isProof ? '<span class="tr-proof-dot" aria-hidden="true"></span>' : ''}<span>Unbound</span><span class="mono">${esc(flabel)}</span>`
                : esc(flabel);
            return `<button type="button" class="tr-filter-pill ${active ? 'active' : ''} ${isProof ? 'is-proof' : ''}" role="tab" aria-selected="${active}" data-token-filter="${fid}">${labelHtml}</button>`;
          })
          .join('')}
      </div>
    </div>
  `;
}

export function renderTokenUnboundListHtml(audit, { interactive = true } = {}) {
  const outliers = Array.isArray(audit?.unboundOutliers) ? audit.unboundOutliers : [];
  if (outliers.length === 0) {
    if (state.tokenFilter === 'unbound') {
      return `
        <div class="tr-empty-filter-note">
          <span>Zero unbound hardcoded outliers detected on this screen.</span>
        </div>
      `;
    }
    return '';
  }
  const showAll = state.tokenFilter === 'unbound' || state.tokenUnboundExpanded;
  const visibleOutliers = showAll ? outliers : outliers.slice(0, 5);
  const hiddenCount = Math.max(0, outliers.length - visibleOutliers.length);
  return `
    <section class="tokens-group tr-unbound-section">
      <div class="tokens-group-head">
        <span class="tr-proof-heading"><span class="tr-proof-dot" aria-hidden="true"></span><span>Unbound hardcodes</span></span>
        <span class="tr-proof-count mono">${outliers.length}</span>
      </div>
      <div class="tr-unbound-list">
        ${visibleOutliers
          .map((o) => {
            const isSelected = state.tokenSelectedKey === o.id;
            const draft = state.tokenDraftChanges[o.id] || null;
            const origVal = draft?.before || o.value;
            const curVal = draft ? draft.after : o.value;
            const isColor = o.category === 'color';
            const basePx = !isColor ? Math.max(0, Math.min(64, Math.round(parsePxValue(origVal) ?? 8))) : null;
            const pxVal = !isColor ? parsePxValue(curVal) ?? parsePxValue(origVal) ?? 8 : null;
            const clampedPx = pxVal !== null ? Math.max(0, Math.min(64, Math.round(pxVal))) : 8;
            const hexVal = isColor ? normalizeCssColorToHex(curVal, '#ef5347') : '';
            const xrayAttr = esc(JSON.stringify({ unboundSelectors: o.selectors, unboundLabel: `Unbound · ${o.value}` }));
            const cleanProp = String(o.property || '').replace('border-', '');
            return `
              <div class="tr-unbound-item ${isSelected ? 'is-selected' : ''} ${draft ? 'is-modified' : ''}" data-token-row-id="${esc(o.id)}" data-xray-payload="${xrayAttr}">
                <div class="tr-unbound-row" data-select-token-row="${esc(o.id)}" data-select-token-name="${esc(o.nearestToken || o.property)}" data-select-token-cat="${esc(o.category)}">
                  <div class="tr-unbound-left">
                    ${
                      isColor
                        ? `<span class="token-swatch tr-swatch-forced" style="background:${esc(sanitizeInlineSwatchColor(curVal))};" aria-hidden="true"></span>`
                        : `<span class="token-swatch is-metric is-proof" aria-hidden="true">${esc(o.value)}</span>`
                    }
                    <div class="tr-unbound-info">
                      <div class="tr-unbound-val-line">
                        <span class="token-name mono">${esc(isColor ? o.value : cleanProp)}</span>
                        <span class="tr-usage-badge mono">${o.count}x</span>
                      </div>
                      <span class="tr-unbound-reason">${esc(o.reason)}${o.delta ? ` · \u0394${esc(o.delta)}` : ''}</span>
                    </div>
                  </div>
                  <div class="tr-unbound-right">
                    ${
                      interactive && o.nearestToken && !draft
                        ? `<button type="button" class="tr-snap-btn" data-snap-outlier="${esc(o.id)}" data-tip="Snap ${esc(o.value)} to ${esc(o.nearestToken)} (${esc(o.nearestTokenValue || '')})">Snap</button>`
                        : ''
                    }
                    ${
                      interactive && draft
                        ? `<span class="tr-delta-chip mono">${esc(origVal)} &rarr; ${esc(draft.after)}</span>
                           <button type="button" class="tr-reset-one-btn" data-reset-token-change="${esc(o.id)}" aria-label="Reset ${esc(origVal)}" data-tip="Revert change">${icon('rotate', 'ic-xs')}</button>`
                        : ''
                    }
                  </div>
                </div>
                ${
                  interactive && isSelected
                    ? `<div class="tr-unbound-tuner">
                        ${
                          isColor
                            ? `<label class="tr-color-swatch-wrap" title="Tune color in Draft">
                                 <input type="color" class="tr-color-native" value="${esc(hexVal)}" data-token-color-picker="${esc(o.id)}" data-token-before="${esc(origVal)}" data-token-prop="${esc(o.property)}" data-token-scope="cluster" data-token-source="unbound_hardcoded" data-token-selectors="${esc(JSON.stringify(o.selectors))}" data-token-usage="${o.count}" aria-label="Tune hardcoded color ${esc(origVal)}" />
                                 <span class="tr-color-swatch-face tr-swatch-forced" style="background:${esc(sanitizeInlineSwatchColor(curVal))};"></span>
                               </label>
                               <input type="text" class="tr-val-input mono" value="${esc(curVal)}" data-token-color-text="${esc(o.id)}" data-token-before="${esc(origVal)}" data-token-prop="${esc(o.property)}" data-token-scope="cluster" data-token-source="unbound_hardcoded" data-token-selectors="${esc(JSON.stringify(o.selectors))}" data-token-usage="${o.count}" aria-label="Color value for ${esc(o.selector)}" />`
                            : `<div class="tr-scrubber-track-wrap">
                                 <input type="range" class="tr-range-input" min="0" max="64" step="1" value="${clampedPx}" style="--attr-min:0;--attr-max:64;--control-value:${clampedPx};--base-value:${basePx};" aria-label="Tune ${esc(o.property)} for ${esc(o.selector)}" aria-valuetext="${clampedPx}px" data-token-range-scrubber="${esc(o.id)}" data-token-before="${esc(origVal)}" data-token-prop="${esc(o.property)}" data-token-cat="${esc(o.category)}" data-token-scope="cluster" data-token-source="unbound_hardcoded" data-token-selectors="${esc(JSON.stringify(o.selectors))}" data-token-usage="${o.count}" />
                                 <span class="tr-scrubber-origin" style="--attr-min:0;--attr-max:64;--base-value:${basePx};" aria-hidden="true"></span>
                                 <span class="tr-scrubber-ticks" aria-hidden="true"></span>
                               </div>
                               <label class="tr-px-field">
                                 <input type="number" class="tr-px-input mono" min="0" max="64" step="1" value="${clampedPx}" data-token-px-input="${esc(o.id)}" data-token-before="${esc(origVal)}" data-token-prop="${esc(o.property)}" data-token-cat="${esc(o.category)}" data-token-scope="cluster" data-token-source="unbound_hardcoded" data-token-selectors="${esc(JSON.stringify(o.selectors))}" data-token-usage="${o.count}" aria-label="${esc(o.property)} in pixels" />
                                 <span class="tr-px-unit mono">px</span>
                               </label>`
                        }
                      </div>`
                    : ''
                }
                ${isSelected ? renderTokenTasteRulesInlineHtml(o.id, { tokenName: o.nearestToken || o.property, component: o.selector, category: o.category }) : ''}
              </div>
            `;
          })
          .join('')}
        ${
          hiddenCount > 0
            ? `<button type="button" class="tr-unbound-more-btn" data-toggle-unbound-expand="1">
                 <span>Show ${hiddenCount} more unbound</span>
                 <span>&darr;</span>
               </button>`
            : state.tokenFilter === 'all' && state.tokenUnboundExpanded && outliers.length > 5
              ? `<button type="button" class="tr-unbound-more-btn" data-toggle-unbound-expand="1">
                   <span>Collapse unbound list</span>
                   <span>&uarr;</span>
                 </button>`
              : ''
        }
      </div>
    </section>
  `;
}

/* =====================================================================
   TOKEN LAB RENDERERS - PRO / WRITE+AGENT SCRUBBERS, TASTE, IMPACT & VERIFY
   ===================================================================== */
