import { esc } from '../core/dom.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { getScreen } from '../navigation/screens.js';
import { icon } from '../utils/icons.js';

export function renderBrainPopover(isFree, FREE_CORE_URL) {
  const isOpen = state.openPopover === 'brain';
  if (isFree) {
    return `
      <div class="popover-anchor rail-popover-anchor is-top">
        <button type="button" class="btn btn-ghost btn-icon rail-icon-btn tb-brain-pill" data-open-core-preview="brain-memory" aria-label="Thinrule Brain (Pro)" data-tip="Thinrule Brain &amp; Git Taste Memory (Pro)||Product Passport and auto-distilled thinrule.rules.md for every coding agent.">
          ${icon('brain', 'ic')}
        </button>
      </div>
    `;
  }
  const bc = state.brainContext && typeof state.brainContext === 'object' ? state.brainContext : null;
  const pp = bc?.productPassport && typeof bc.productPassport === 'object' ? bc.productPassport : {};
  const screensMap = bc?.screens && typeof bc.screens === 'object' ? bc.screens : {};
  const screenKeys = Object.keys(screensMap);
  const hasPassport = Boolean(
    pp.name ||
      pp.summary ||
      pp.audience ||
      pp.tone ||
      pp.domain ||
      (Array.isArray(pp.principles) && pp.principles.length > 0) ||
      (Array.isArray(pp.benchmarks) && pp.benchmarks.length > 0)
  );
  const hasBrainData = hasPassport || screenKeys.length > 0;
  const activeSid = state.level === 'inbox' ? state.activeScreenId : '';
  const activeSc = activeSid ? getScreen(activeSid) : null;
  const activeScreenAnalysis = activeSid ? screensMap[activeSid] || null : null;

  const renderListBlock = (label, items) => {
    if (!Array.isArray(items) || items.length === 0) return '';
    return `<div class="brain-section">
      <div class="brain-label">${esc(label)}</div>
      <ul class="brain-list">${items.map((it) => `<li>${esc(it)}</li>`).join('')}</ul>
    </div>`;
  };

  const renderScreenBreakdown = (sid, analysis) => {
    if (!analysis || typeof analysis !== 'object') return '';
    const scObj = getScreen(sid);
    const jobText = analysis.purpose || analysis.screenRole || '';
    const riskItems = [...(Array.isArray(analysis.risks) ? analysis.risks : []), ...(Array.isArray(analysis.gaps) ? analysis.gaps : [])];
    return `<div class="brain-screen-card">
      <div class="brain-screen-head">
        <strong>${esc(scObj?.title || sid)}</strong>
        ${scObj?.route ? `<span class="mono">${esc(scObj.route)}</span>` : ''}
      </div>
      ${jobText ? `<div class="brain-kv-val">${esc(jobText)}</div>` : ''}
      ${renderListBlock('Strengths', analysis.strengths)}
      ${renderListBlock('Risks', riskItems)}
      ${renderListBlock('Recommendations', analysis.recommendations)}
    </div>`;
  };

  const productScreensList = (state.screens || []).filter((s) => !isStorybookChapterId(s.chapterId));
  const productScreensCount = productScreensList.length;
  const screensWithMultiStates = productScreensList.filter(
    (s) => Array.isArray(s.presets) && s.presets.length >= 2
  ).length;
  const hasRealStateCoverage =
    productScreensCount > 0 && screensWithMultiStates / productScreensCount >= 0.5;
  const statesIncompleteCount = Number(state.stateAuditSummary?.incompleteCount || 0);
  const barItems = [];
  if (!hasBrainData || productScreensCount <= 1) {
    barItems.push({
      key: 'passport',
      title: 'Product Passport & Screen Map',
      sub: !hasBrainData
        ? 'Let your agent map key routes/views and fill in audience, tone, and screen purpose.'
        : '1 screen mapped so far - let your agent discover routes or SPA views.',
      cta: 'Copy Prompt 1',
    });
  }
  if (!state.hasProjectRules) {
    barItems.push({
      key: 'rules',
      title: 'Hard Design System Rules (thinrule.rules.md)',
      sub: 'Lock spacing, color tokens, typography, and component reuse so agents stop drifting.',
      cta: 'Copy rules prompt',
    });
  }
  if (productScreensCount > 0 && statesIncompleteCount > 0 && !hasRealStateCoverage) {
    barItems.push({
      key: 'states',
      title: 'UX States Coverage (empty / loading / error)',
      sub: 'Wire lightweight dev preview presets so every screen state is reviewable before shipping.',
      cta: 'Copy states prompt',
    });
  }
  if (!state.storybookAvailable) {
    barItems.push({
      key: 'storybook',
      title: 'Component Library / Storybook (optional)',
      sub: 'Optional: attach Storybook to browse and pin isolated primitives next to product screens.',
      cta: 'Copy prompt',
    });
  }
  const readinessBarHtml =
    barItems.length > 0
      ? `<div class="brain-bar-block">
          <div class="brain-label">Production Frontend Bar</div>
          <div class="brain-bar-sub">Optional upgrades to bring your frontend to Linear / Stripe / Vercel engineering standards with your coding agent.</div>
          <div class="brain-bar-list">
            ${barItems
              .map(
                (it) => `<div class="brain-bar-item">
                  <div class="brain-bar-copy">
                    <div class="brain-bar-title">${esc(it.title)}</div>
                    <div class="brain-bar-desc">${esc(it.sub)}</div>
                  </div>
                  <button type="button" class="btn btn-ghost brain-bar-btn" data-copy-bar-prompt="${esc(it.key)}">${esc(it.cta)}</button>
                </div>`
              )
              .join('')}
          </div>
        </div>`
      : '';

  const bodyHtml = !hasBrainData
    ? `<div class="brain-onboard-box">
        <div class="brain-onboard-title">Product Passport not filled yet</div>
        <p class="brain-onboard-sub">Connect your coding agent via MCP and paste Prompt 1. Your agent will inspect the repository, populate the Product Passport (audience, tone, goals), and map per-screen UX breakdowns right here.</p>
        <div class="brain-onboard-actions">
          <button type="button" class="btn btn-primary" data-copy-brain-prompt="1">
            ${icon(state.brainPromptCopied ? 'check' : 'copy', 'ic-sm')}
            <span>${state.brainPromptCopied ? 'Prompt copied' : 'Copy onboarding prompt'}</span>
          </button>
          <button type="button" class="btn btn-ghost" command="show-modal" commandfor="connect-dialog">Connect agent</button>
        </div>
      </div>
      ${readinessBarHtml}`
    : `<div class="brain-passport-body">
        <div class="brain-passport-card">
          <div class="brain-label">Product Passport</div>
          ${pp.name ? `<div class="brain-passport-name">${esc(pp.name)}</div>` : ''}
          ${pp.summary ? `<div class="brain-kv-val">${esc(pp.summary)}</div>` : ''}
          ${pp.audience ? `<div class="brain-kv-row"><span class="brain-kv-k">Audience</span><span class="brain-kv-v">${esc(pp.audience)}</span></div>` : ''}
          ${pp.tone ? `<div class="brain-kv-row"><span class="brain-kv-k">Tone</span><span class="brain-kv-v">${esc(pp.tone)}</span></div>` : ''}
          ${pp.domain ? `<div class="brain-kv-row"><span class="brain-kv-k">Domain</span><span class="brain-kv-v">${esc(pp.domain)}</span></div>` : ''}
          ${renderListBlock('Principles', pp.principles)}
          ${renderListBlock('Benchmarks', pp.benchmarks)}
        </div>
        ${
          activeSid && activeScreenAnalysis
            ? `<div class="brain-section-block">
                <div class="brain-label">Current screen breakdown</div>
                ${renderScreenBreakdown(activeSid, activeScreenAnalysis)}
              </div>`
            : screenKeys.length > 0
              ? `<div class="brain-section-block">
                  <div class="brain-label">Analyzed screens (${screenKeys.length})</div>
                  ${screenKeys.slice(0, 4).map((sid) => renderScreenBreakdown(sid, screensMap[sid])).join('')}
                </div>`
              : ''
        }
        ${readinessBarHtml}
        <div class="brain-pop-foot">
          <span class="mono">Updated via MCP board_set_brain_context</span>
          <button type="button" class="btn btn-ghost" data-copy-brain-prompt="1">${state.brainPromptCopied ? 'Copied' : 'Copy Prompt 1'}</button>
        </div>
      </div>`;

  return `
    <div class="popover-anchor rail-popover-anchor is-top">
      <button type="button" class="btn btn-ghost btn-icon rail-icon-btn tb-brain-btn ${hasBrainData ? 'is-ready' : ''} ${isOpen ? 'active' : ''}" data-toggle-popover="brain" aria-expanded="${isOpen}" aria-label="Thinrule Brain" data-tip="${hasBrainData ? 'Thinrule Brain||Product Passport & per-screen UX breakdown populated by your agent.' : 'Thinrule Brain||Connect your coding agent to fill in the Product Passport and screen UX notes.'}">
        ${icon('brain', 'ic')}
        ${screenKeys.length ? `<span class="rail-count-badge" data-i18n-skip="1">${screenKeys.length > 99 ? '99+' : screenKeys.length}</span>`
          : '<span class="tb-brain-dot" aria-hidden="true"></span>'}
      </button>
      ${
        isOpen
          ? `<div class="board-popover board-popover-brain" role="dialog" aria-label="Thinrule Brain">
              <div class="brain-pop-head">
                <div>
                  <div class="checks-pop-title">Thinrule Brain</div>
                  <div class="mono checks-pop-sub">${hasBrainData ? `${screenKeys.length} ${screenKeys.length === 1 ? 'screen' : 'screens'} analyzed` : 'Waiting for coding agent onboarding'}</div>
                </div>
              </div>
              ${bodyHtml}
            </div>`
          : ''
      }
    </div>
  `;
}
