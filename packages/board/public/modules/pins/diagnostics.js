import { esc } from '../core/dom.js';
import { getEffectiveCommentAudience } from '../utils/comments.js';
import { filterReadableComponents } from '../utils/dom-anchor.js';
import { icon } from '../utils/icons.js';

export function renderPinDiagnosticsHtml(diag) {
  if (!diag || typeof diag !== 'object') return '';
  const audience = getEffectiveCommentAudience();
  if (audience === 'product') return '';
  const faults = Array.isArray(diag.faults) ? diag.faults : [];
  const el = diag.element && typeof diag.element === 'object' ? diag.element : null;
  if (faults.length === 0 && !el) return '';
  const autoOpen = faults.length > 0 || audience === 'engineering' || audience === 'both';

  const readableComponents = filterReadableComponents(el?.reactComponents);
  const summaryBits = [];
  if (el) {
    const compTail = readableComponents.length > 0 ? readableComponents[readableComponents.length - 1] : '';
    if (compTail) summaryBits.push(`<${compTail}>`);
    else if (el.tag) summaryBits.push(`<${el.tag}>`);
    if (el.rect && Number.isFinite(el.rect.w) && Number.isFinite(el.rect.h)) summaryBits.push(`${el.rect.w}\u00D7${el.rect.h}`);
    if (el.styles?.fontSize) summaryBits.push(el.styles.fontSize);
    if (el.styles?.color) summaryBits.push(el.styles.color);
  }
  const summaryLabel = summaryBits.length > 0 ? summaryBits.join(' · ') : 'Element context';

  const parts = [];
  if (el) {
    const compPath = readableComponents.length > 0 ? readableComponents.join(' > ') : '';
    const stylePills = [];
    if (el.styles && typeof el.styles === 'object') {
      const s = el.styles;
      if (s.fontSize || s.fontWeight) stylePills.push(`font ${[s.fontSize, s.fontWeight, s.lineHeight ? `/ ${s.lineHeight}` : ''].filter(Boolean).join(' ')}`);
      if (s.padding) stylePills.push(`pad ${s.padding}`);
      if (s.gap) stylePills.push(`gap ${s.gap}`);
      if (s.borderRadius) stylePills.push(`radius ${s.borderRadius}`);
      if (s.color) stylePills.push(`color ${s.color}`);
      if (s.backgroundColor) stylePills.push(`bg ${s.backgroundColor}`);
    }
    parts.push(`
      <div class="pin-diag-section">
        ${compPath ? `<div class="pin-diag-tree mono">${esc(compPath)}</div>` : ''}
        ${el.debugSource ? `<div class="pin-diag-source mono">${esc(el.debugSource)}</div>` : ''}
        ${stylePills.length ? `<div class="pin-diag-pills">${stylePills.map((p) => `<span class="pin-diag-pill mono">${esc(p)}</span>`).join('')}</div>` : ''}
      </div>
    `);
  }
  if (faults.length > 0) {
    parts.push(`
      <div class="pin-diag-section is-faults">
        <div class="pin-diag-head">${icon('alert', 'ic-xs')}<span>Runtime errors (${faults.length})</span></div>
        <div class="pin-diag-fault-list">
          ${faults
            .map(
              (f) => `
              <div class="pin-diag-fault-row">
                <span class="pin-diag-fault-kind mono">${esc(f.kind === 'network' && f.status ? `NET ${f.status}` : String(f.kind || 'ERR').toUpperCase())}</span>
                <span class="pin-diag-fault-msg">${esc(f.message)}</span>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `);
  }
  return `
    <details class="pin-diag-chip ${faults.length > 0 ? 'has-faults' : ''}" ${autoOpen ? 'open' : ''}>
      <summary class="pin-diag-chip-summary">
        <span class="pin-diag-chip-left">
          ${icon(faults.length > 0 ? 'alert' : 'code', 'ic-xs')}
          <span class="mono pin-diag-chip-label">${esc(summaryLabel)}</span>
          ${faults.length > 0 ? `<span class="pin-diag-fault-pill">${faults.length} ${faults.length === 1 ? 'error' : 'errors'}</span>` : ''}
        </span>
        <span class="pin-diag-chip-chev" aria-hidden="true">${icon('chevronDown', 'ic-xs')}</span>
      </summary>
      <div class="pin-diag-box" aria-label="Technical pin context">${parts.join('')}</div>
    </details>
  `;
}
