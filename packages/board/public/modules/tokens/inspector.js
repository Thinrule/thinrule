import { esc } from '../core/dom.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { cleanVariantGroupTitle } from '../navigation/entries.js';
import { icon } from '../utils/icons.js';
import { renderTokenAuditSummaryHtml, renderTokenUnboundListHtml } from './render-audit.js';
import { renderTokenColorRowHtml, renderTokenMetricScrubberRowHtml } from './render-controls.js';
import { renderTasteMemoryStatusStripHtml } from './render-taste.js';

export function renderTokensInspectorHtml(tokens, { contextLabel = '', inCanvas = false } = {}) {
  const audit = state.tokenAudit;
  const hasAnyData =
    audit &&
    (audit.tokens.length > 0 ||
      audit.unboundOutliers.length > 0 ||
      audit.clusters.grays.length > 0 ||
      audit.clusters.accents.length > 0 ||
      audit.clusters.radii.length > 0 ||
      audit.clusters.spacing.length > 0);

  if (!hasAnyData) {
    const firstSc = state.screens.find((s) => !isStorybookChapterId(s.chapterId)) || state.screens[0];
    return `
      <div class="tokens-panel ${inCanvas ? 'is-canvas' : ''}">
        <div class="tokens-empty-card">
          <div class="tokens-empty-head">
            ${icon('sliders', 'ic')}
            <div>
              <strong>Token Lab</strong>
              <p class="tokens-empty-sub">Open any live screen to audit colors, radii, spacing, and unbound hardcodes at 60fps.</p>
            </div>
          </div>
          ${
            inCanvas && firstSc
              ? `<button type="button" class="btn btn-primary" data-open-tokens-on-screen="${esc(firstSc.id)}">Open Token Lab on ${esc(cleanVariantGroupTitle(firstSc))} &rarr;</button>`
              : '<button type="button" class="btn btn-ghost" data-refresh-token-audit="1">Run live audit</button>'
          }
        </div>
        ${renderTasteMemoryStatusStripHtml()}
      </div>
    `;
  }

  const interactive = !inCanvas;
  const filter = state.tokenFilter || 'all';

  const colorItems =
    audit.tokens.filter((t) => t.category === 'color').length > 0
      ? audit.tokens
          .filter((t) => t.category === 'color')
          .map((t) => ({
            id: `tok:${t.name}`,
            label: t.name,
            tokenName: t.name,
            value: t.value,
            category: 'color',
            property: 'color',
            usageCount: t.usageCount,
            selectors: t.selectors,
          }))
      : [...audit.clusters.accents, ...audit.clusters.grays].map((c) => ({
          id: c.id,
          label: c.label,
          tokenName: c.tokenName || '',
          value: c.value,
          category: 'color',
          property: c.property || 'color',
          usageCount: c.count,
          selectors: c.selectors,
        }));

  const radiusItems =
    audit.tokens.filter((t) => t.category === 'radius').length > 0
      ? audit.tokens
          .filter((t) => t.category === 'radius')
          .map((t) => ({
            id: `tok:${t.name}`,
            label: t.name,
            tokenName: t.name,
            value: t.value,
            category: 'radius',
            property: 'border-radius',
            usageCount: t.usageCount,
            selectors: t.selectors,
          }))
      : audit.clusters.radii.map((c) => ({
          id: c.id,
          label: c.label,
          tokenName: c.tokenName || '',
          value: c.value,
          category: 'radius',
          property: c.property || 'border-radius',
          usageCount: c.count,
          selectors: c.selectors,
        }));

  const spacingItems =
    audit.tokens.filter((t) => t.category === 'spacing').length > 0
      ? audit.tokens
          .filter((t) => t.category === 'spacing')
          .map((t) => ({
            id: `tok:${t.name}`,
            label: t.name,
            tokenName: t.name,
            value: t.value,
            category: 'spacing',
            property: t.property || 'gap',
            usageCount: t.usageCount,
            selectors: t.selectors,
          }))
      : audit.clusters.spacing.map((c) => ({
          id: c.id,
          label: c.label,
          tokenName: c.tokenName || '',
          value: c.value,
          category: 'spacing',
          property: c.property || 'padding',
          usageCount: c.count,
          selectors: c.selectors,
        }));

  const sections = [];
  if (filter === 'all' || filter === 'unbound') {
    const unboundHtml = renderTokenUnboundListHtml(audit, { interactive });
    if (unboundHtml) sections.push(unboundHtml);
  }
  if ((filter === 'all' || filter === 'color') && colorItems.length > 0) {
    sections.push(`
      <section class="tokens-group">
        <div class="tokens-group-head">
          <span>Colors</span>
          <span class="mono">${colorItems.length}</span>
        </div>
        <div class="tr-kv-card tokens-kv-card tr-token-list">
          ${colorItems.map((it) => renderTokenColorRowHtml(it, { interactive })).join('')}
        </div>
      </section>
    `);
  }
  if ((filter === 'all' || filter === 'radius') && radiusItems.length > 0) {
    sections.push(`
      <section class="tokens-group">
        <div class="tokens-group-head">
          <span>Radius</span>
          <span class="mono">${radiusItems.length}</span>
        </div>
        <div class="tr-kv-card tokens-kv-card tr-token-list">
          ${radiusItems.map((it) => renderTokenMetricScrubberRowHtml(it, { interactive })).join('')}
        </div>
      </section>
    `);
  }
  if ((filter === 'all' || filter === 'spacing') && spacingItems.length > 0) {
    sections.push(`
      <section class="tokens-group">
        <div class="tokens-group-head">
          <span>Spacing</span>
          <span class="mono">${spacingItems.length}</span>
        </div>
        <div class="tr-kv-card tokens-kv-card tr-token-list">
          ${spacingItems.map((it) => renderTokenMetricScrubberRowHtml(it, { interactive })).join('')}
        </div>
      </section>
    `);
  }

  return `
    <div class="tokens-panel tr-token-lab ${inCanvas ? 'is-canvas' : ''}">
      ${renderTokenAuditSummaryHtml(audit, { contextLabel, inCanvas })}
      ${sections.join('') || '<div class="tr-empty-filter-note">No tokens matched this category on the current screen.</div>'}
      ${renderTasteMemoryStatusStripHtml()}
    </div>
  `;
}
