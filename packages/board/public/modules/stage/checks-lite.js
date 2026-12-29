import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { getScreen } from '../navigation/screens.js';
import { icon } from '../utils/icons.js';

export function renderLiteChecks(isOwner, FREE_CORE_URL) {
      const isRunning = Boolean(state.checksRunning);
      const isOpen = state.openPopover === 'checks';
      const curSc = state.level === 'inbox' ? getScreen(state.activeScreenId) : state.screens[0] || null;
      const curScopeKey = `${curSc?.id || ''}|${curSc?.route || '/'}|${state.viewportW || 1440}`;
      const rawLite = state.liteChecksResult && typeof state.liteChecksResult === 'object' ? state.liteChecksResult : null;
      const lite = rawLite && (!rawLite._scopeKey || rawLite._scopeKey === curScopeKey) ? rawLite : null;
      const isBlocked = Boolean(lite && (lite.blocked || lite.status === 'SCREEN_FAILED' || lite.ok === false));
      const summary = lite?.summary || null;
      const findings = Array.isArray(lite?.findings) ? lite.findings : [];
      const rules = Array.isArray(lite?.rules) && lite.rules.length > 0
        ? lite.rules
        : [
            { id: 'G01', title: 'Horizontal Overflow', status: 'IDLE' },
            { id: 'G02', title: 'Clipped or Overlapped Controls', status: 'IDLE' },
            { id: 'T01', title: 'Heading Orphan / Widow', status: 'IDLE' },
            { id: 'T04', title: 'Wrapped Button / Tab / Nav', status: 'IDLE' },
          ];
      const ruleTotal = rules.length || 4;
      const pillCls = isRunning
        ? 'is-running'
        : isBlocked
          ? 'is-fail'
          : summary
            ? summary.failed > 0
              ? 'is-fail'
              : 'is-pass'
            : 'is-idle';
      const pillLabel = isRunning
        ? 'Checks...'
        : isBlocked
          ? 'BLOCKED'
          : summary
            ? `Checks ${summary.passed}/${ruleTotal}`
            : `Checks (${ruleTotal})`;
      const canShowAllPass = Boolean(
        !isRunning &&
          lite &&
          lite.ok === true &&
          !isBlocked &&
          lite.status === 'PASS' &&
          summary &&
          Number(summary.failed || 0) === 0 &&
          Number(summary.blocked || 0) === 0 &&
          !state.checksError
      );
      return `
        <div class="popover-anchor">
          <button type="button" class="btn btn-ghost tb-checks-pill ${pillCls} ${isOpen ? 'active' : ''}" data-toggle-popover="checks" aria-expanded="${isOpen}" aria-label="Thinrule Free Checks (4 rules)" data-tip="Thinrule Free Checks (G01, G02, T01, T04)||Run 4 layout & text checks on the current open screen.">
            ${icon('shieldCheck', 'ic')}
            <span class="tb-checks-dot" aria-hidden="true"></span>
            <span class="tb-metric-label" data-i18n-skip="1">${esc(pillLabel)}</span>
            ${icon('chevronDown', 'ic-xs tb-checks-chev')}
          </button>
          ${
            isOpen
              ? `<div class="board-popover board-popover-checks" role="dialog" aria-label="Thinrule Free Checks">
                  <div class="checks-pop-head">
                    <div>
                      <div class="checks-pop-title">Checks (4 Free rules)</div>
                      <div class="mono checks-pop-sub">${isBlocked ? 'BLOCKED · Could not inspect screen' : lite?.url ? `${esc(lite.viewport?.width || 1440)}px · ${findings.length} finding${findings.length === 1 ? '' : 's'}` : 'G01 Overflow · G02 Clip · T01 Orphan · T04 Wrap'}</div>
                    </div>
                    ${
                      isOwner
                        ? `<div class="checks-head-actions">
                            <button type="button" class="btn btn-primary" data-run-checks="lite" ${isRunning ? 'disabled' : ''}>${isRunning ? 'Running...' : 'Run 4 checks'}</button>
                          </div>`
                        : ''
                    }
                  </div>
                  ${state.checksError ? `<div class="checks-crash-box"><div class="mono checks-crash-item">${esc(state.checksError)}</div></div>` : ''}
                  <div class="checks-rule-grid">
                    ${rules
                      .map(
                        (r) => `<div class="checks-rule-row">
                          <span class="checks-rule-tag ${r.status === 'FAIL' || r.status === 'BLOCKED' ? 'is-fail' : r.status === 'PASS' ? 'is-pass' : ''}" data-i18n-skip="1">${esc(r.id)}</span>
                          <span class="checks-rule-name">${esc(r.title)}</span>
                          <span class="mono checks-rule-st">${esc(r.status || 'READY')}</span>
                        </div>`
                      )
                      .join('')}
                  </div>
                  ${
                    findings.length > 0
                      ? `<div class="checks-findings-list" style="margin-block-start:10px;">
                          ${findings
                            .slice(0, 10)
                            .map(
                              (f) => `<div class="checks-finding-card">
                                <div class="checks-finding-head">
                                  <span class="checks-rule-tag is-fail" data-i18n-skip="1">${esc(f.ruleId)}</span>
                                  <span class="mono checks-finding-meta">${esc(f.selector || '')}</span>
                                </div>
                                <div class="checks-finding-detail">${esc(f.detail || '')}</div>
                              </div>`
                            )
                            .join('')}
                        </div>`
                      : canShowAllPass
                        ? `<div class="mono checks-all-pass" style="margin-block-start:8px;">All 4 Free rules passed on this screen.</div>`
                        : ''
                  }
                  <div class="account-popover-divider"></div>
                  <div class="tr-pop-core-head"><span>1 of ${Math.max(1, (state.screens || []).length)} mapped ${(state.screens || []).length === 1 ? 'screen' : 'screens'} · 4 of 33 rules</span><span class="tr-core-tag">Pro</span></div>
                  <div class="tr-free-checks-suites" role="group" aria-label="Full 33 checks suites in Pro">
                    <button type="button" class="studio-chip" data-open-core-preview="checks-33">Core UI (14)</button>
                    <button type="button" class="studio-chip" data-open-core-preview="checks-33">Typography T01-T05</button>
                    <button type="button" class="studio-chip" data-open-core-preview="checks-33">WCAG 2.2 AA (8)</button>
                    <button type="button" class="studio-chip" data-open-core-preview="checks-33">Micro-Craft (6)</button>
                  </div>
                  <div class="tr-free-studio-note">Pro sweeps all mapped screens across 390px-2560px with 33 zero-LLM rules and verifies fixes for zero regressions.</div>
                  <div class="tr-pop-upgrade-foot">
                    <button type="button" class="btn btn-ghost" data-open-core-preview="checks-33">Unlock in Pro</button>
                    <a class="btn btn-primary" href="${FREE_CORE_URL}" target="_blank" rel="noopener noreferrer">Get Pro · $58 &rarr;</a>
                  </div>
                </div>`
              : ''
          }
        </div>
      `;
}
