import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { parseCssColorToRgb } from '../utils/colors.js';
import { icon } from '../utils/icons.js';
import { computeDraftTotalAffectedFallback, getTokenDraftCount, sanitizeInlineSwatchColor } from '../utils/token-css.js';

export function renderThreadTokenDiffCardHtml(c) {
  const td = c?.tokenDiff;
  if (!td || !Array.isArray(td.changes) || td.changes.length === 0) return '';
  const v = td.verification || null;
  const isVerifying = state.tokenVerifyingIds.has(c.id);
  const isExpanded = state.tokenVerifyExpandedIds.has(c.id);
  const sealCls = v
    ? v.status === 'matched'
      ? 'is-matched'
      : v.status === 'not_measured'
        ? 'is-not-measured'
        : 'is-mismatch'
    : '';
  const affectedCount = Number(td.totalAffectedNodes || td.changes.reduce((acc, ch) => acc + Number(ch.affectedCount || 1), 0));
  return `
    <div class="tr-thread-diff-card">
      <div class="tr-thread-diff-head">
        <div class="tr-thread-diff-title">
          ${icon('sliders', 'ic-xs')}
          <span>Token Diff</span>
          <span class="mono tr-thread-diff-meta">${td.changes.length} ${td.changes.length === 1 ? 'change' : 'changes'} · ${affectedCount} ${affectedCount === 1 ? 'node' : 'nodes'}</span>
        </div>
        <div class="tr-thread-diff-verify-wrap">
          ${
            v
              ? `<button type="button" class="tr-verify-seal ${sealCls} mono" data-toggle-verify-details="${esc(c.id)}" aria-expanded="${isExpanded}" data-tip="Click to ${isExpanded ? 'hide' : 'inspect'} per-node verification breakdown">
                   ${esc(v.label || `${v.matched}/${v.total} matched`)}
                 </button>
                 <button type="button" class="tr-icon-btn tr-reverify-btn" data-verify-token-diff="${esc(c.id)}" ${isVerifying ? 'disabled' : ''} aria-label="Re-verify after HMR" data-tip="Re-verify after HMR">${icon('rotate', 'ic-xs')}</button>`
              : `<button type="button" class="tr-verify-trigger-btn" data-verify-token-diff="${esc(c.id)}" ${isVerifying ? 'disabled' : ''} data-tip="Lift draft overrides and verify real computed styles on the live app">
                   ${isVerifying ? 'Verifying...' : 'Verify after HMR'}
                 </button>`
          }
        </div>
      </div>
      <div class="tr-thread-diff-rows">
        ${td.changes
          .map((ch) => {
            const isColor = ch.category === 'color' || Boolean(parseCssColorToRgb(ch.after));
            const scopeTag = ch.scope === 'selected' ? 'Element' : ch.scope === 'cluster' ? 'Cluster' : 'Token';
            const target = ch.tokenName || ch.selector || ch.property;
            return `
              <div class="tr-thread-diff-row">
                <span class="tr-diff-scope-tag mono">${esc(scopeTag)}</span>
                <span class="tr-diff-target mono" title="${esc(target)}">${esc(target)}</span>
                <span class="tr-diff-pills mono">
                  <span class="tr-diff-pill is-before">
                    ${isColor ? `<span class="tr-mini-swatch tr-swatch-forced" style="background:${esc(sanitizeInlineSwatchColor(ch.before))};"></span>` : ''}
                    ${esc(ch.before)}
                  </span>
                  <span aria-hidden="true">&rarr;</span>
                  <span class="tr-diff-pill is-after">
                    ${isColor ? `<span class="tr-mini-swatch tr-swatch-forced" style="background:${esc(sanitizeInlineSwatchColor(ch.after))};"></span>` : ''}
                    ${esc(ch.after)}
                  </span>
                </span>
              </div>
            `;
          })
          .join('')}
      </div>
      ${
        v && isExpanded && Array.isArray(v.details) && v.details.length > 0
          ? `<div class="tr-verify-details">
              ${v.details
                .map(
                  (d) => `
                  <div class="tr-verify-detail-row ${d.ok ? 'is-ok' : 'is-fail'} mono">
                    <span class="tr-verify-mark" aria-hidden="true">${d.ok ? '\u2713' : '\u2715'}</span>
                    <span class="tr-verify-target" title="${esc(d.selector || d.tokenName)}">${esc(d.tokenName || d.selector)}</span>
                    <span class="tr-verify-vals">exp ${esc(d.expected)} · got ${esc(d.actual)}</span>
                  </div>
                `
                )
                .join('')}
            </div>`
          : ''
      }
    </div>
  `;
}

export function renderTokenDraftFooterHtml() {
  const count = getTokenDraftCount();
  const overLimit = count > MAX_TOKEN_DIFF_CHANGES;
  const disabled = count === 0 ? 'disabled' : '';
  const errorText =
    state.tokenDiffError ||
    (overLimit
      ? `Draft has ${count} edits (max ${MAX_TOKEN_DIFF_CHANGES} per send). Split or reset some edits before sending.`
      : '');
  return `
    <div class="tr-draft-footer-wrap">
      ${renderTokenDraftImpactBarHtml()}
      ${errorText ? `<div class="tr-draft-limit-error" role="alert">${esc(errorText)}</div>` : ''}
      <div class="tr-draft-footer-actions">
        <button type="button" id="tr-send-diff-btn" class="btn btn-primary tr-send-diff-btn" data-send-token-diff="1" ${disabled}>
          <span>Send to Agent</span><span class="tr-send-count">${count > 0 ? ` (${count})` : ''}</span>
        </button>
        <button type="button" id="tr-copy-css-btn" class="btn btn-ghost tr-copy-css-btn" data-copy-token-css="1" ${disabled} data-tip="Copy CSS diff snippet">
          Copy CSS
        </button>
        <button type="button" id="tr-reset-draft-btn" class="btn btn-ghost tr-reset-draft-btn" data-reset-token-draft="1" ${disabled} data-tip="Discard all Draft edits">
          Reset
        </button>
      </div>
    </div>
  `;
}

export const MAX_TOKEN_DIFF_CHANGES = 50;

function renderTokenDraftImpactBarHtml() {
  const count = getTokenDraftCount();
  const affected = count > 0 ? Math.max(count, state.tokenDraftTotalAffected || computeDraftTotalAffectedFallback()) : 0;
  return `
    <div id="tr-impact-bar" class="tr-impact-bar ${count === 0 ? 'hidden' : ''}" role="status" aria-live="polite">
      <div class="tr-impact-left">
        <span class="tr-proof-dot" aria-hidden="true"></span>
        <span id="tr-impact-summary" class="tr-impact-text mono">${count} ${count === 1 ? 'change' : 'changes'} · affects ${affected} ${affected === 1 ? 'element' : 'elements'} on this screen</span>
      </div>
      <button type="button" class="tr-xray-pin-btn ${state.tokenXrayPinned ? 'active' : ''}" data-toggle-xray-pin="1" aria-pressed="${state.tokenXrayPinned}" data-tip="Pin X-Ray highlight on all affected elements before sending">
        ${icon('eye', 'ic-xs')}<span>X-Ray</span>
      </button>
    </div>
  `;
}
