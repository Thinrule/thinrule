import { esc } from '../core/dom.js';
import { state } from '../core/store.js';

export function isStateAuditNagEnabled() {
  const mode = String(state.stateAuditSummary?.mode || 'off').trim().toLowerCase();
  return mode === 'warn' || mode === 'strict';
}

export function getOnboardingPrompt1Text() {
  if (state.boardEdition === 'free') {
    return [
      'Inspect this repository\'s routes and key product screens, then update thinrule.config.json so the visual 2D map stays curated and accurate:',
      '',
      '1. Keep the Product map focused on 8-15 core user-facing screens, grouped by flow in each screen\'s "group" field.',
      '2. For single-page apps without a URL router (views switched in React state), keep the app intact and optionally add a lightweight query param like ?view=billing so each key view has its own inspectable screen.',
      '3. For auth-gated local routes (where / redirects to /login), wire or document a local preview session so screens can be inspected without manual login loops.',
      '4. When working on UI feedback in Thinrule Free, use the 3 local MCP tools: board_list_threads to list open pins in the active review, board_get_thread to inspect exact DOM anchors, inline text diffs, and screenshots, and board_reply_thread to report fixes as ready_for_review.',
    ].join('\n');
  }
  return [
    'Inspect this repository\'s routes, key product screens, UI states, and Storybook setup, then update thinrule.config.json and populate Thinrule Brain:',
    '',
    '1. Keep the Product map curated (target 8-15 core screens, grouped by user flow in group).',
    '2. Call Thinrule MCP board_set_brain_context to fill in the Product Passport (product_passport: name, summary, audience, tone, principles) and per-screen UX breakdown (screen_id, screen_analysis: purpose, strengths, risks) for the main product screens so the Brain popover on the board comes alive.',
    '3. For single-page apps without a URL router (tabs/views driven by React useState), keep the app intact and optionally wire a lightweight query parameter like ?view=expenses so each key view gets its own inspectable screen on the board.',
    '4. For auth-gated apps (where / redirects to /login), document or wire a local preview/demo session or keep the starting route accessible so screens can be reviewed without manual login loops.',
    '5. Where helpful, declare URL-reachable states (populated, empty, loading, error) as presets on each screen - never list states as separate screens.',
    '6. If Storybook is present (running at http://127.0.0.1:6006 or built in storybook-static/index.json), wire project.storybookUrl or project.storybookIndexPath.',
    '7. Call Thinrule MCP board_audit_catalog(scope="all") after updating thinrule.config.json and fix any blocking errors.',
  ].join('\n');
}

export function getFrontendBarPrompt(kind) {
  if (kind === 'rules') {
    return [
      'Audit our existing CSS variables, Tailwind theme tokens, UI primitives, and Storybook stories, then write a concise thinrule.rules.md in the project root (and link "rulesPath": "thinrule.rules.md" in thinrule.config.json).',
      '',
      'Include strict, checkable constraints:',
      '1. Spacing scale (exact allowed px/rem steps - forbid arbitrary spacing outside the scale).',
      '2. Color & surface tokens (exact semantic tokens for dark & light themes - forbid hardcoded hex/rgb values).',
      '3. Border radii, shadows, and typography scale (exact font sizes, weights, and tabular-nums rules).',
      '4. Component reuse rule: reuse existing primitives before creating new ones.',
      'Keep thinrule.rules.md under 120 lines so agents follow 100% of it on every task.',
    ].join('\n');
  }
  if (kind === 'states') {
    return [
      'Review our main screens in thinrule.config.json and declare real URL-reachable UX states (populated, empty, loading, error) as presets on each screen so every user-facing state can be inspected directly on the Thinrule board.',
      'Keep preview state hooks lightweight and isolated (e.g. ?state=loading or ?state=empty in local dev) without changing production backend logic. Never list states as separate screens.',
    ].join('\n');
  }
  if (kind === 'storybook') {
    return [
      'Optional upgrade: inspect our reusable UI components and set up a clean local Storybook (or wire our existing Storybook at http://127.0.0.1:6006 / storybook-static/index.json into project.storybookUrl in thinrule.config.json) so primitives are browsable alongside product screens in Thinrule.',
    ].join('\n');
  }
  return getOnboardingPrompt1Text();
}

export function renderStateAuditBadgeHtml(sc, { variant = 'route' } = {}) {
  if (!isStateAuditNagEnabled()) return '';
  const audit = sc?.stateAudit;
  if (!audit || audit.status !== 'incomplete') return '';
  const missingLabels = Array.isArray(audit.missingLabels) ? audit.missingLabels.filter(Boolean) : [];
  if (missingLabels.length === 0) return '';
  const presentLabels = Array.isArray(audit.presentLabels) ? audit.presentLabels.filter(Boolean) : [];
  const presentStr = presentLabels.length > 0 ? presentLabels.join(', ') : 'none';
  const missingStr = missingLabels.join(', ');
  const isOwner = state.session?.role === 'owner';
  const tip = `Missing UX states (${audit.profileLabel || audit.profile})||Present: ${presentStr} · Missing: ${missingStr}||${isOwner ? 'Click to create a task for the agent to add these states.' : 'Agents see this alert via MCP (board_audit_catalog).'}`;
  if (variant === 'map') {
    const shortLabel = missingLabels.length === 1 ? `Missing: ${missingLabels[0]}` : `Missing ${missingLabels.length} states`;
    return `<span class="badge badge-state-gap" data-tip="${esc(tip)}">${esc(shortLabel)}</span>`;
  }
  const routeLabel = missingLabels.length === 1 ? `+ ${missingLabels[0]}` : `+ Request ${missingLabels.length} states`;
  if (isOwner) {
    return `<button type="button" class="state-gap-pill is-actionable" data-request-missing-states="${esc(sc.id)}" data-tip="${esc(tip)}"><span class="state-gap-dot" aria-hidden="true"></span><span>${esc(routeLabel)}</span></button>`;
  }
  const teamLabel = missingLabels.length === 1 ? `Missing: ${missingLabels[0]}` : `Missing ${missingLabels.length} states`;
  return `<span class="state-gap-pill" data-tip="${esc(tip)}"><span class="state-gap-dot" aria-hidden="true"></span><span>${esc(teamLabel)}</span></span>`;
}

export function renderMissingStateSlotsHtml(sc) {
  if (!isStateAuditNagEnabled()) return '';
  const audit = sc?.stateAudit;
  if (!audit || audit.status !== 'incomplete') return '';
  const missingStates = Array.isArray(audit.missingStates) ? audit.missingStates : [];
  const missingLabels = Array.isArray(audit.missingLabels) ? audit.missingLabels : [];
  if (missingStates.length === 0) return '';
  const isOwner = state.session?.role === 'owner';
  return missingStates
    .map((stKey, idx) => {
      const lbl = missingLabels[idx] || stKey;
      const tip = `Missing state: ${lbl}||Required for ${audit.profileLabel || audit.profile}.||${isOwner ? 'Click to request missing UX states for this screen.' : 'Add this state to pass the UX state gate.'}`;
      if (isOwner) {
        return `<button type="button" class="seg-btn preset-btn is-missing-slot" data-request-missing-states="${esc(sc.id)}" data-missing-state-key="${esc(stKey)}" data-tip="${esc(tip)}">+ ${esc(lbl)}</button>`;
      }
      return `<span class="seg-btn preset-btn is-missing-slot is-readonly" data-tip="${esc(tip)}">${esc(lbl)}</span>`;
    })
    .join('');
}
