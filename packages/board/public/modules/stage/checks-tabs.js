import { esc } from '../core/dom.js';

export function renderFindingsCards(findings = []) {
  if (!Array.isArray(findings) || findings.length === 0) return '';
  return `<div class="checks-findings-list">
    ${findings
      .map((f) => {
        const routesTxt = Array.isArray(f.routes) && f.routes.length > 0 ? f.routes.join(', ') : '/';
        const vpsTxt = Array.isArray(f.viewports) && f.viewports.length > 0 ? f.viewports.join(', ') : '';
        const occ = Number(f.occurrences || 1) > 1 ? ` · ${f.occurrences}x` : '';
        const evUrl = f.evidenceUrl ? esc(f.evidenceUrl) : '';
        return `<div class="checks-finding-card">
          <div class="checks-finding-head">
            <span class="checks-rule-tag is-fail" data-i18n-skip="1">${esc(f.ruleId || 'FAIL')}</span>
            <span class="mono checks-finding-meta">${esc(routesTxt)}${vpsTxt ? ` · ${esc(vpsTxt)}` : ''}${esc(occ)}</span>
          </div>
          <div class="checks-finding-detail">${esc(f.detail || f.title || '')}</div>
          ${f.component || f.sampleElement ? `<div class="mono checks-finding-el">${esc(f.component || 'DOM')}${f.sampleElement ? ` · ${esc(f.sampleElement)}` : ''}</div>` : ''}
          ${evUrl ? `<a class="checks-evidence-link" href="${evUrl}" target="_blank" rel="noopener"><img class="checks-evidence-thumb" src="${evUrl}" alt="${esc(f.ruleId || 'Evidence')}" loading="lazy" /></a>` : ''}
        </div>`;
      })
      .join('')}
  </div>`;
}

export function renderRulesList(rules = []) {
  if (!Array.isArray(rules) || rules.length === 0) return '';
  return `<div class="checks-rule-grid">
    ${rules
      .map((r) => {
        const st = String(r.status || 'PASS').toUpperCase();
        const stCls = st === 'PASS' ? 'is-pass' : st === 'BLOCKED' || st === 'NOT_RUN' ? 'is-blocked' : 'is-fail';
        return `<div class="checks-rule-row">
          <span class="checks-rule-id mono" data-i18n-skip="1">${esc(r.id)}</span>
          <span class="checks-rule-title">${esc(r.title || r.id)}</span>
          <span class="checks-rule-tag ${stCls}" data-i18n-skip="1">${esc(st)}</span>
        </div>`;
      })
      .join('')}
  </div>`;
}

export function renderCoreTab({ run, core, coreTotal, screenFailed, isOwner, isRunning }) {
  if (!run) {
    return `<div class="checks-empty-state">
      <div class="checks-empty-title">Not run yet</div>
      <div class="mono checks-empty-sub">Deterministic Core UI (14 rules), Typography (T01-T05), WCAG 2.2 AA (8 rules), Craft (C01-C06), and Performance via local Chromium CDP. 0 LLM.</div>
      ${isOwner ? `<button type="button" class="btn btn-primary" data-run-checks="run" ${isRunning ? 'disabled' : ''}>${isRunning ? 'Running checks...' : 'Run checks'}</button>` : ''}
    </div>`;
  }
  const crashHtml =
    screenFailed.length > 0
      ? `<div class="checks-crash-box">
          <div class="checks-crash-title">SCREEN FAILED (${screenFailed.length} route${screenFailed.length === 1 ? '' : 's'})</div>
          ${screenFailed
            .map(
              (sf) =>
                `<div class="mono checks-crash-item">${esc(sf.route || '/')} (${esc(sf.viewport || '')}): ${esc((sf.reasons || []).join(' | '))}</div>`
            )
            .join('')}
        </div>`
      : '';
  const findingsHtml =
    core?.findings?.length > 0
      ? `<div class="popover-label" style="margin-block:10px 6px;">Root causes (${core.findings.length})</div>${renderFindingsCards(core.findings)}`
      : screenFailed.length === 0
        ? `<div class="mono checks-all-pass">All ${coreTotal} Core UI checks passed with 0 failures.</div>`
        : '';
  return `
    ${crashHtml}
    ${renderRulesList(core?.rules || [])}
    ${findingsHtml}
  `;
}

export function renderTypographyTab({ run, typography, typoTotal, screenFailed }) {
  if (!run) {
    return `<div class="mono checks-empty-sub">Run checks first to inspect Typography &amp; Line-Break Geometry (T01-T05: widows, dangling prepositions, sentence splits, wrapped controls, wide prose).</div>`;
  }
  if (!typography || typography.status === 'NOT_RUN') {
    return `<div class="mono checks-empty-sub">Typography checks (T01-T05) were skipped on this run.</div>`;
  }
  const passed = Number(typography.passed || 0);
  const failed = Number(typography.failed || 0);
  const items = Number(typography.uniqueFindings ?? typography.findings?.length ?? 0);
  const summary =
    typography.status === 'BLOCKED'
      ? `BLOCKED (${Number(typography.blocked || typoTotal)} rules)`
      : `${passed} PASS · ${failed} FAIL (${items} deduplicated item${items === 1 ? '' : 's'})`;
  return `
    <div class="mono checks-section-meta">Typography &amp; Line Breaks (T01-T05): ${esc(summary)}</div>
    ${renderRulesList(typography.rules || [])}
    ${
      typography.findings?.length > 0
        ? `<div class="popover-label" style="margin-block:10px 6px;">Typography findings (${typography.findings.length})</div>${renderFindingsCards(typography.findings)}`
        : screenFailed.length === 0
          ? `<div class="mono checks-all-pass">All ${typoTotal} Typography &amp; Line-Break rules (T01-T05) passed.</div>`
          : ''
    }
  `;
}

export function renderA11yTab({ run, a11y }) {
  if (!run) {
    return `<div class="mono checks-empty-sub">Run checks first to inspect separate WCAG 2.2 AA (axe-core) results.</div>`;
  }
  if (!a11y || a11y.status === 'NOT_RUN') {
    return `<div class="mono checks-empty-sub">Accessibility checks were skipped on this run.</div>`;
  }
  const a11ySummary = `${Number(a11y.passed || 0)} PASS · ${Number(a11y.failed || 0)} FAIL (${Number(a11y.uniqueFindings || 0)} deduplicated causes)`;
  return `
    <div class="mono checks-section-meta">WCAG 2.2 AA (axe-core, separate): ${esc(a11ySummary)}</div>
    ${renderRulesList(a11y.rules || [])}
    ${
      a11y.findings?.length > 0
        ? `<div class="popover-label" style="margin-block:10px 6px;">Accessibility causes (${a11y.findings.length})</div>${renderFindingsCards(a11y.findings)}`
        : `<div class="mono checks-all-pass">All 8 WCAG 2.2 AA rules passed.</div>`
    }
  `;
}

export function renderCraftTab({ run, craft, craftTotal }) {
  if (!run) {
    return `<div class="mono checks-empty-sub">Run checks first to inspect Optical &amp; Tactile Micro-Craft (C01-C06, advisory).</div>`;
  }
  if (!craft || craft.status === 'NOT_RUN') {
    return `<div class="mono checks-empty-sub">Optical Craft checks were skipped on this run.</div>`;
  }
  const craftSummary = `${Number(craft.passed || 0)} PASS · ${Number(craft.failed || 0)} ADVISORY (${Number(craft.uniqueFindings || 0)} items)`;
  const hintsHtml =
    Array.isArray(craft.hints) && craft.hints.length > 0
      ? `<div class="checks-perf-disclaimer" style="margin-block-start:8px;">${craft.hints.map((h) => esc(h)).join('<br>')}</div>`
      : '';
  return `
    <div class="mono checks-section-meta">Optical &amp; Tactile Craft (C01-C06, advisory): ${esc(craftSummary)}</div>
    ${renderRulesList(craft.rules || [])}
    ${
      craft.findings?.length > 0
        ? `<div class="popover-label" style="margin-block:10px 6px;">Craft polish suggestions (${craft.findings.length})</div>${renderFindingsCards(craft.findings)}`
        : `<div class="mono checks-all-pass">All ${craftTotal} Optical &amp; Tactile Craft rules passed.</div>`
    }
    ${hintsHtml}
  `;
}

export function renderChecksFooter({ activeTab, run, issuesCount }) {
  if (!run || activeTab === 'perf') return '';
  if (activeTab === 'issues') {
    const label = issuesCount > 0 ? 'Copy all issues for agent' : 'Copy checks summary';
    const btnCls = issuesCount > 0 ? 'btn btn-primary' : 'btn btn-ghost';
    const hint = issuesCount > 0 ? `${issuesCount} issue${issuesCount === 1 ? '' : 's'} · Core + WCAG + Type + Craft` : 'All 4 suites clean';
    return `<div class="checks-pop-footer">
      <span class="mono checks-footer-hint">${esc(hint)}</span>
      <button type="button" class="${btnCls}" data-copy-checks-handoff="all">${esc(label)}</button>
    </div>`;
  }
  const map = {
    core: { mode: 'core', label: 'Copy instructions for agent', hint: 'Core UI + Typography' },
    typography: { mode: 'typography', label: 'Copy Typography instructions', hint: 'T01-T05 line breaks' },
    a11y: { mode: 'a11y', label: 'Copy WCAG instructions', hint: 'WCAG 2.2 AA (axe-core)' },
    craft: { mode: 'craft', label: 'Copy Craft instructions', hint: 'C01-C06 optical polish' },
  };
  const cfg = map[activeTab] || map.core;
  return `<div class="checks-pop-footer">
    <span class="mono checks-footer-hint">${esc(cfg.hint)}</span>
    <button type="button" class="btn btn-ghost" data-copy-checks-handoff="${esc(cfg.mode)}">${esc(cfg.label)}</button>
  </div>`;
}

export function renderPerfTab({ run, perf }) {
  if (!run) {
    return `<div class="mono checks-empty-sub">Run checks first to measure cold-load performance telemetry.</div>`;
  }
  if (!perf) {
    return `<div class="mono checks-empty-sub">No performance telemetry captured on this run.</div>`;
  }
  const fmtMs = (v) => (v === null || v === undefined ? 'n/a' : `${v} ms`);
  const rows = [
    ['TTFB', fmtMs(perf.ttfbMs), 'CWV good <= 800 ms'],
    ['FCP', fmtMs(perf.fcpMs), 'CWV good <= 1800 ms'],
    ['LCP', fmtMs(perf.lcpMs), 'CWV good <= 2500 ms'],
    ['CLS', perf.cls === null || perf.cls === undefined ? 'n/a' : String(perf.cls), 'CWV good <= 0.1'],
    ['INP', 'Not measured', 'Requires live user input'],
    ['JS Transfer', `${perf.jsTransferKb ?? 0} KB`, 'Dev bundle'],
    ['CSS Transfer', `${perf.cssTransferKb ?? 0} KB`, 'Dev stylesheet'],
    ['Long tasks', `${perf.longTasks?.count ?? 0} (${perf.longTasks?.totalMs ?? 0} ms)`, 'Main thread > 50 ms'],
  ];
  return `
    <div class="mono checks-section-meta">Route ${esc(perf.route || '/')} · ${esc(perf.environment || 'localhost Chromium, cold load')}</div>
    <div class="checks-perf-table">
      ${rows
        .map(
          ([k, val, ref]) => `<div class="checks-perf-row">
            <span class="checks-perf-k">${esc(k)}</span>
            <span class="mono checks-perf-v">${esc(val)}</span>
            <span class="mono checks-perf-ref">${esc(ref)}</span>
          </div>`
        )
        .join('')}
    </div>
    <div class="checks-perf-disclaimer">Raw local dev-server measurements only (no PASS/FAIL grade). Compare production builds for final CWV targets.</div>
  `;
}
