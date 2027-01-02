import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { renderMarkdownBlocks } from '../utils/markdown.js';

const DRIFT_LABELS = Object.freeze({
  same: 'No prod drift',
  changed: 'Changed vs prod',
  new: 'New screen',
  removed: 'Removed',
});

function buildLinearIssueUrl(id) {
  const tpl = String(state.projectProfile?.linearIssueUrlTemplate || '').trim();
  if (!tpl || !id) return '';
  return tpl.replace('{id}', encodeURIComponent(id));
}

export function renderDriftSection(drift, blockClass = 'spec-section') {
  if (!drift) return '';
  const statusLabel = DRIFT_LABELS[drift.status] || drift.status || 'unknown';
  const files = Array.isArray(drift.changedFiles) ? drift.changedFiles : [];
  const baseCommit = drift.baseCommit || 'base';
  return `
    <div class="${esc(blockClass)}">
      <h4>Drift from prod (${esc(baseCommit)})</h4>
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <span class="drift-badge ${esc(drift.status || '')}">${esc(statusLabel)}</span>
        ${drift.targetCommit ? `<span class="mono">${esc(baseCommit)} -> ${esc(drift.targetCommit)}</span>` : ''}
      </div>
      ${
        files.length > 0
          ? `<div class="dev-chips" style="margin-block-start:4px;">${files.map((f) => `<span class="dev-code">${esc(f)}</span>`).join('')}</div>`
          : '<span class="mono">No changed files</span>'
      }
    </div>
  `;
}

function renderListSection(title, items) {
  if (!Array.isArray(items) || items.length === 0) return '';
  return `
    <div class="spec-section">
      <h4>${esc(title)} (${items.length})</h4>
      <ul class="spec-list">
        ${items.map((item) => `<li>${renderMarkdownBlocks(typeof item === 'string' ? item : String(item?.title || item?.choice || item?.text || ''))}</li>`).join('')}
      </ul>
    </div>
  `;
}

export function renderSpecDrawerHtml(sc) {
  if (!sc) return '';
  const spec = sc.featureSpecId ? state.featureSpecs?.[sc.featureSpecId] : null;
  const fallbackId = String(sc.linearIssue || '').trim();
  const fallbackUrl = buildLinearIssueUrl(fallbackId);
  if (!spec) {
    return `
      <div class="spec-card">
        <div class="spec-section">
          <h4>Screen spec</h4>
          <div style="font-weight:700;font-size:13px;">${esc(sc.title)}</div>
          ${fallbackId && fallbackUrl ? `<div class="spec-linear-list"><a class="spec-linear-item" href="${esc(fallbackUrl)}" target="_blank" rel="noopener noreferrer"><span class="spec-linear-id">${esc(fallbackId)} &#8599;</span><span class="spec-linear-title">Open issue</span></a></div>` : ''}
          ${sc.summary ? `<div class="md-body spec-md">${renderMarkdownBlocks(sc.summary)}</div>` : `<p class="spec-purpose">No feature spec linked to this screen (${esc(sc.featureSpecId || sc.id)}).</p>`}
        </div>
        ${renderDriftSection(sc.driftFromProd)}
      </div>
    `;
  }

  const rawLinks = Array.isArray(spec.linearLinks) && spec.linearLinks.length > 0
    ? spec.linearLinks
    : (Array.isArray(spec.linearIssues) ? spec.linearIssues : [])
        .map((id) => ({ id: String(id || '').trim(), kind: 'issue', title: String(id || '').trim(), url: buildLinearIssueUrl(String(id || '').trim()) }))
        .filter((ln) => ln.id && ln.url);

  const goalText = spec.goal || spec.purpose || '';
  const extraPurpose = spec.goal && spec.purpose && spec.purpose !== spec.goal ? spec.purpose : '';
  const cleanTitle = String(spec.title || sc.title || '')
    .replace(/\s*\(\/[^)]+\)\s*/g, ' ')
    .replace(/\s*\[V\d+(?:\.\d+)?\]\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return `
    <div class="spec-card">
      <div class="spec-section">
        <h4>Feature spec</h4>
        <div class="spec-clean-title">${esc(cleanTitle || sc.title)}</div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          ${spec.route ? `<span class="dev-code">${esc(spec.route)}</span>` : ''}
          ${spec.liveRoute ? `<span class="mono">${esc(spec.liveRoute)}</span>` : ''}
          ${spec.version ? `<span class="spec-ver-pill">${esc(spec.version)}</span>` : ''}
        </div>
        ${goalText ? `<div class="spec-subblock"><div class="spec-subhead">Goal</div><div class="md-body spec-md">${renderMarkdownBlocks(goalText)}</div>${extraPurpose ? `<div class="md-body spec-md spec-md-muted">${renderMarkdownBlocks(extraPurpose)}</div>` : ''}</div>` : ''}
        ${spec.user ? `<div class="spec-subblock"><div class="spec-subhead">Audience</div><div class="md-body spec-md">${renderMarkdownBlocks(spec.user)}</div></div>` : ''}
      </div>
      ${
        rawLinks.length > 0
          ? `<div class="spec-section">
              <h4>Issues (${rawLinks.length})</h4>
              <div class="spec-linear-list">
                ${rawLinks.map((ln) => `<a class="spec-linear-item" href="${esc(ln.url)}" target="_blank" rel="noopener noreferrer"><div class="spec-linear-top"><span class="spec-linear-id">${esc(ln.id)} &#8599;</span><span class="spec-linear-kind">${ln.kind === 'project' ? 'Project' : 'Issue'}${ln.status ? ` · ${esc(ln.status)}` : ''}</span></div>${ln.title && ln.title !== ln.id ? `<div class="spec-linear-title">${esc(ln.title)}</div>` : ''}</a>`).join('')}
              </div>
            </div>`
          : ''
      }
      ${renderListSection('Decisions & tradeoffs', spec.tradeoffs)}
      ${renderListSection('Decisions', spec.decisions)}
      ${renderListSection('Scenarios', spec.scenarios)}
      ${renderListSection('Edge contracts', spec.edgeContracts)}
      ${renderDriftSection(sc.driftFromProd)}
    </div>
  `;
}
