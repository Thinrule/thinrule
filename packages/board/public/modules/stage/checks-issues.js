import { esc } from '../core/dom.js';

function normalizeSuiteFindings(suiteBlock, { suite, suiteKey, tone }) {
  if (!suiteBlock || suiteBlock.status === 'NOT_RUN') return [];
  const findings = Array.isArray(suiteBlock.findings) ? suiteBlock.findings : [];
  if (findings.length > 0) {
    return findings.map((f) => ({
      suite,
      suiteKey,
      tone,
      ruleId: String(f.ruleId || 'FAIL'),
      routes: Array.isArray(f.routes) && f.routes.length > 0 ? f.routes : ['/'],
      viewports: Array.isArray(f.viewports) ? f.viewports : [],
      occurrences: Number(f.occurrences || 1),
      detail: String(f.detail || f.title || ''),
      component: String(f.component || ''),
      sampleElement: String(f.sampleElement || ''),
      evidenceUrl: String(f.evidenceUrl || ''),
    }));
  }
  const failedRules = Array.isArray(suiteBlock.rules)
    ? suiteBlock.rules.filter((r) => String(r?.status || '').toUpperCase() === 'FAIL')
    : [];
  return failedRules.map((r) => ({
    suite,
    suiteKey,
    tone,
    ruleId: String(r.id || 'FAIL'),
    routes: ['/'],
    viewports: [],
    occurrences: 1,
    detail: String(r.title || `${suite} rule ${r.id} failed`),
    component: '',
    sampleElement: '',
    evidenceUrl: '',
  }));
}

const PACK_BLOCKING_RULES = new Set(['M03', 'M04', 'P02', 'P04', 'S04']);

export function collectAllCheckIssues(run) {
  const counts = { crash: 0, core: 0, a11y: 0, typography: 0, craft: 0, packs: 0 };
  if (!run || typeof run !== 'object') return { issues: [], counts };

  const crashes = (Array.isArray(run.screenFailed) ? run.screenFailed : []).map((sf) => ({
    suite: 'Crash',
    suiteKey: 'core',
    tone: 'fail',
    ruleId: 'CRASH',
    routes: [String(sf.route || '/')],
    viewports: sf.viewport ? [String(sf.viewport)] : [],
    occurrences: 1,
    detail: Array.isArray(sf.reasons) && sf.reasons.length > 0 ? sf.reasons.join(' | ') : 'Route failed to render',
    component: '',
    sampleElement: '',
    evidenceUrl: '',
  }));
  const coreIssues = normalizeSuiteFindings(run.core, { suite: 'Core UI', suiteKey: 'core', tone: 'fail' });
  const a11yIssues = normalizeSuiteFindings(run.accessibility, { suite: 'WCAG', suiteKey: 'a11y', tone: 'fail' });
  const typoIssues = normalizeSuiteFindings(run.typography, { suite: 'Typography', suiteKey: 'typography', tone: 'warn' });
  const craftIssues = normalizeSuiteFindings(run.craft, { suite: 'Craft', suiteKey: 'craft', tone: 'warn' });
  const packIssues = normalizeSuiteFindings(run.packs, { suite: 'Packs', suiteKey: 'packs', tone: 'warn' }).map((x) => ({
    ...x,
    tone: PACK_BLOCKING_RULES.has(String(x.ruleId || '').toUpperCase()) ? 'fail' : 'warn',
  }));
  const packFail = packIssues.filter((x) => x.tone === 'fail');
  const packWarn = packIssues.filter((x) => x.tone !== 'fail');

  counts.crash = crashes.length;
  counts.core = coreIssues.length;
  counts.a11y = a11yIssues.length;
  counts.typography = typoIssues.length;
  counts.craft = craftIssues.length;
  counts.packs = packIssues.length;

  // Strict priority order: Crash -> Core UI, Blocking Packs & WCAG (red) -> Typography, Craft & Advisory Packs (amber).
  return {
    issues: [...crashes, ...coreIssues, ...packFail, ...a11yIssues, ...typoIssues, ...craftIssues, ...packWarn],
    counts,
  };
}

export function renderIssuesTab({ run, issues, counts, isOwner, isRunning }) {
  if (!run) {
    return `<div class="checks-empty-state">
      <div class="checks-empty-title">Not run yet</div>
      <div class="mono checks-empty-sub">Deterministic Core UI (14), Typography (T01-T05), WCAG 2.2 AA (8), Craft (C01-C06), and Performance via local Chromium CDP. 0 LLM.</div>
      ${isOwner ? `<button type="button" class="btn btn-primary" data-run-checks="run" ${isRunning ? 'disabled' : ''}>${isRunning ? 'Running checks...' : 'Run checks'}</button>` : ''}
    </div>`;
  }

  if (!Array.isArray(issues) || issues.length === 0) {
    return `<div class="checks-all-pass-box">
      <div class="checks-all-pass-title">0 issues across all 4 suites</div>
      <div class="mono checks-empty-sub">Core UI, Typography (T01-T05), WCAG 2.2 AA, and Optical Craft all passed with zero findings.</div>
    </div>`;
  }

  const breakdownParts = [
    counts.crash > 0 ? `${counts.crash} crash` : '',
    counts.core > 0 ? `${counts.core} Core UI` : '',
    counts.a11y > 0 ? `${counts.a11y} WCAG` : '',
    counts.typography > 0 ? `${counts.typography} Typography` : '',
    counts.craft > 0 ? `${counts.craft} Craft` : '',
  ].filter(Boolean);

  const summaryHtml = `<div class="mono checks-section-meta" data-i18n-skip="1">${esc(breakdownParts.join(' · '))} · prioritized Core &amp; WCAG first</div>`;

  const cardsHtml = `<div class="checks-findings-list checks-issues-list">
    ${issues
      .map((item) => {
        const routesTxt = item.routes.length > 0 ? item.routes.join(', ') : '/';
        const vpsTxt = item.viewports.length > 0 ? item.viewports.join(', ') : '';
        const occ = item.occurrences > 1 ? ` · ${item.occurrences}x` : '';
        const evUrl = item.evidenceUrl ? esc(item.evidenceUrl) : '';
        const toneCls = item.tone === 'warn' ? 'is-warn' : 'is-fail';
        const cardToneCls = item.tone === 'warn' ? 'is-issue-warn' : 'is-issue-fail';
        return `<div class="checks-finding-card ${cardToneCls}" data-issue-suite="${esc(item.suiteKey)}" data-issue-tone="${esc(item.tone)}">
          <div class="checks-finding-head">
            <div class="checks-finding-badges">
              <span class="checks-suite-badge ${toneCls}" data-i18n-skip="1">${esc(item.suite)}</span>
              <span class="checks-rule-tag ${toneCls}" data-i18n-skip="1">${esc(item.ruleId)}</span>
            </div>
            <span class="mono checks-finding-meta">${esc(routesTxt)}${vpsTxt ? ` · ${esc(vpsTxt)}` : ''}${esc(occ)}</span>
          </div>
          <div class="checks-finding-detail">${esc(item.detail)}</div>
          ${item.component || item.sampleElement ? `<div class="mono checks-finding-el">${esc(item.component || 'DOM')}${item.sampleElement ? ` · ${esc(item.sampleElement)}` : ''}</div>` : ''}
          ${evUrl ? `<a class="checks-evidence-link" href="${evUrl}" target="_blank" rel="noopener"><img class="checks-evidence-thumb" src="${evUrl}" alt="${esc(item.ruleId)}" loading="lazy" /></a>` : ''}
        </div>`;
      })
      .join('')}
  </div>`;

  return `${summaryHtml}${cardsHtml}`;
}
