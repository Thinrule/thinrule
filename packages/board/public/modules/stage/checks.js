import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { icon } from '../utils/icons.js';
import { collectAllCheckIssues } from './checks-issues.js';
import {
  renderHumanA11yTab,
  renderHumanSpeedTab,
  renderImportantTab,
  renderPolishTab,
  resetSingleCheckPrompts,
} from './checks-human.js';
import { resolveChecksLang, ruPlural } from './checks-human-copy.js';
import { resetCheckLocateTargets } from './checks-locate.js';
import { renderCheckPacksBar } from './checks-packs-ui.js';
import { renderLiteChecks } from './checks-lite.js';

const TAB_ALIASES = {
  important: 'important',
  issues: 'important',
  core: 'important',
  polish: 'polish',
  typography: 'polish',
  craft: 'polish',
  a11y: 'a11y',
  speed: 'speed',
  perf: 'speed',
};

function renderSmartFooter({ run, importantCount, polishCount, totalCount, lang }) {
  if (!run) return '';
  const helper =
    lang === 'ru'
      ? 'Вставьте в Claude Code или Cursor - агент сам найдет и исправит'
      : 'Paste into Claude Code or Cursor - it will find and fix them';
  if (importantCount > 0) {
    const mainLbl =
      lang === 'ru'
        ? `Починить ${importantCount} ${ruPlural(importantCount, 'главную поломку', 'главные поломки', 'главных поломок')} (скопировать)`
        : `Fix ${importantCount} main ${importantCount === 1 ? 'issue' : 'issues'} (copy for agent)`;
    const allLbl =
      lang === 'ru'
        ? `Все ${totalCount} (с типографикой)`
        : `All ${totalCount} (incl. polish)`;
    return `<div class="checks-pop-footer checks-human-footer">
      <div class="checks-footer-btns">
        <button type="button" class="btn btn-primary checks-footer-primary" data-copy-checks-handoff="important">${esc(mainLbl)}</button>
        ${polishCount > 0 ? `<button type="button" class="btn btn-ghost checks-footer-secondary" data-copy-checks-handoff="all">${esc(allLbl)}</button>` : ''}
      </div>
      <div class="checks-footer-helper">${esc(helper)}</div>
    </div>`;
  }
  if (polishCount > 0) {
    const tipsLbl =
      lang === 'ru'
        ? `Скопировать ${polishCount} ${ruPlural(polishCount, 'совет', 'совета', 'советов')} для агента`
        : `Copy ${polishCount} polish ${polishCount === 1 ? 'tip' : 'tips'} for agent`;
    return `<div class="checks-pop-footer checks-human-footer">
      <div class="checks-footer-btns">
        <button type="button" class="btn btn-primary checks-footer-primary" data-copy-checks-handoff="all">${esc(tipsLbl)}</button>
      </div>
      <div class="checks-footer-helper">${esc(helper)}</div>
    </div>`;
  }
  return `<div class="checks-pop-footer checks-human-footer">
    <div class="checks-footer-btns">
      <button type="button" class="btn btn-ghost" data-copy-checks-handoff="all">${esc(lang === 'ru' ? 'Скопировать отчёт' : 'Copy checks summary')}</button>
    </div>
  </div>`;
}

export function renderChecksPopover({ isFree, isOwner, FREE_CORE_URL }) {
  if (!state.showChecks) return '';
  if (isFree || state.checksLiteOnly) {
    return renderLiteChecks(isOwner, FREE_CORE_URL);
  }
  resetSingleCheckPrompts();
  resetCheckLocateTargets();
  const lang = resolveChecksLang();
  const latest = state.checksLatest && typeof state.checksLatest === 'object' ? state.checksLatest : null;
  const run = latest?.hasRun && latest.run && typeof latest.run === 'object' ? latest.run : null;
  const diff = latest?.diff && typeof latest.diff === 'object' && latest.diff.hasBaseline ? latest.diff : null;
  const isRunning = Boolean(state.checksRunning || latest?.inProgress);
  const isOpen = state.openPopover === 'checks';

  const a11y = run?.accessibility || null;
  const perf = run?.performanceTelemetry || null;
  const a11yTotal = Array.isArray(a11y?.rules) && a11y.rules.length > 0 ? a11y.rules.length : 8;
  const a11yPassed = a11y && a11y.status !== 'NOT_RUN' ? Number(a11y.passed || 0) : a11yTotal;
  const a11yFailed = a11y && a11y.status !== 'NOT_RUN' ? Number(a11y.failed || 0) : 0;

  const { issues, counts } = collectAllCheckIssues(run);
  const importantIssues = issues.filter((x) => x.tone === 'fail');
  const polishIssues = issues.filter((x) => x.tone === 'warn');
  const a11yIssues = issues.filter((x) => x.suiteKey === 'a11y');
  const importantCount = importantIssues.length;
  const polishCount = polishIssues.reduce((s, x) => s + Math.max(1, Number(x.occurrences || 1)), 0);
  const totalCount = importantCount + polishCount;

  const activeTab = TAB_ALIASES[state.checksTab] || 'important';

  let pillCls = 'is-idle';
  let pillLabel = lang === 'ru' ? 'Проверки' : 'Checks';
  let pillTip =
    lang === 'ru'
      ? 'Проверки Thinrule||Автоматически находит поломки вёрстки, битые ссылки, проблемы доступности и скорости без ИИ.'
      : 'Thinrule Checks||Automatically checks layout breaks, broken links, accessibility, and speed with zero LLM.';

  if (isRunning) {
    pillCls = 'is-running';
    pillLabel = lang === 'ru' ? 'Проверяем...' : 'Checks...';
  } else if (run) {
    if (importantCount > 0) {
      pillCls = 'is-fail';
      pillLabel =
        lang === 'ru'
          ? `${importantCount} ${ruPlural(importantCount, 'поломка', 'поломки', 'поломок')} · Проверки`
          : `${importantCount} ${importantCount === 1 ? 'issue' : 'issues'} · Checks`;
      pillTip =
        lang === 'ru'
          ? `${importantCount} ${ruPlural(importantCount, 'важная поломка', 'важные поломки', 'важных поломок')} на сайте||Нажмите, чтобы посмотреть понятный список и скопировать задачу агенту.`
          : `${importantCount} important ${importantCount === 1 ? 'issue' : 'issues'} found||Click to inspect plain-language fixes and copy for your coding agent.`;
    } else if (polishCount > 0) {
      pillCls = 'is-warn';
      pillLabel =
        lang === 'ru'
          ? `Без поломок · ${polishCount} ${ruPlural(polishCount, 'совет', 'совета', 'советов')}`
          : `All clear · ${polishCount} ${polishCount === 1 ? 'tip' : 'tips'}`;
      pillTip =
        lang === 'ru'
          ? `Важных поломок нет · ${polishCount} мелочей по тексту и аккуратности||Нажмите, чтобы посмотреть советы.`
          : `No major breaks · ${polishCount} copy & polish ${polishCount === 1 ? 'tip' : 'tips'}||Click to review suggestions.`;
    } else {
      pillCls = 'is-pass';
      pillLabel = lang === 'ru' ? 'Всё чисто · Проверки' : 'All clear · Checks';
      pillTip =
        lang === 'ru'
          ? 'Все проверки пройдены без замечаний||Нажмите для подробностей по доступности и скорости.'
          : 'All checks passed cleanly||Click for accessibility and speed details.';
    }
  }

  const verdictLine = run
    ? lang === 'ru'
      ? `${importantCount} ${ruPlural(importantCount, 'важная поломка', 'важные поломки', 'важных поломок')} · ${polishCount} ${ruPlural(polishCount, 'мелочь', 'мелочи', 'мелочей')} по тексту и аккуратности · Доступность ${a11yPassed} из ${a11yTotal}`
      : `${importantCount} important ${importantCount === 1 ? 'issue' : 'issues'} · ${polishCount} copy & polish ${polishCount === 1 ? 'tip' : 'tips'} · Accessibility ${a11yPassed}/${a11yTotal}`
    : lang === 'ru'
      ? 'Автоматическая проверка сайта в браузере (0 ИИ)'
      : 'Deterministic browser audit · 0 LLM';

  const tabs = [
    {
      id: 'important',
      label: lang === 'ru' ? 'Главное' : 'Important',
      badge: run ? String(importantCount) : '',
      tone: importantCount > 0 ? 'is-fail' : 'is-pass',
    },
    {
      id: 'polish',
      label: lang === 'ru' ? 'Текст и аккуратность' : 'Copy & Polish',
      badge: run ? String(polishCount) : '',
      tone: polishCount > 0 ? 'is-warn' : 'is-pass',
    },
    {
      id: 'a11y',
      label: lang === 'ru' ? 'Доступность' : 'Accessibility',
      badge: run ? `${a11yPassed}/${a11yTotal}` : '',
      tone: a11yFailed > 0 ? 'is-fail' : 'is-pass',
    },
    {
      id: 'speed',
      label: lang === 'ru' ? 'Скорость' : 'Speed',
      badge: perf?.lcpMs ? `${(perf.lcpMs / 1000).toFixed(1)}${lang === 'ru' ? 'с' : 's'}` : '',
      tone: '',
    },
  ];

  const diffStripHtml = diff
    ? `<div class="checks-diff-strip ${diff.verdict === 'PASS' ? 'is-pass' : 'is-fail'}">
        <strong>${lang === 'ru' ? 'Проверка правок' : 'Verify'}: ${esc(diff.verdict)}</strong>
        <span class="mono">${lang === 'ru' ? 'Исправлено' : 'Fixed'} ${diff.fixed?.length || 0} · ${lang === 'ru' ? 'Осталось' : 'Remaining'} ${diff.stillFailing?.length || 0}</span>
      </div>`
    : '';

  const tabBodyHtml =
    activeTab === 'polish'
      ? renderPolishTab({ run, polishIssues, lang })
      : activeTab === 'a11y'
        ? renderHumanA11yTab({ run, a11y, a11yIssues, lang })
        : activeTab === 'speed'
          ? renderHumanSpeedTab({ run, perf, lang })
          : renderImportantTab({ run, importantIssues, polishCount, lang, isOwner, isRunning });

  const footerHtml = renderSmartFooter({ run, importantCount, polishCount, totalCount, lang });

  return `
    <div class="popover-anchor">
      <button type="button" class="btn btn-ghost tb-checks-pill ${pillCls} ${isOpen ? 'active' : ''}" data-toggle-popover="checks" aria-expanded="${isOpen}" aria-label="Thinrule Checks" data-tip="${esc(pillTip)}">
        ${icon('shieldCheck', 'ic')}
        <span class="tb-checks-dot" aria-hidden="true"></span>
        <span class="tb-metric-label" data-i18n-skip="1">${esc(pillLabel)}</span>
        ${icon('chevronDown', 'ic-xs tb-checks-chev')}
      </button>
      ${
        isOpen
          ? `<div class="board-popover board-popover-checks" role="dialog" aria-label="Thinrule Checks" data-i18n-skip="1" data-checks-lang="${esc(lang)}">
              <div class="checks-pop-head">
                <div class="checks-head-copy">
                  <div class="checks-pop-title">${lang === 'ru' ? 'Проверка сайта' : 'Site Health'}</div>
                  <div class="checks-pop-verdict">${esc(verdictLine)}</div>
                </div>
                ${
                  isOwner
                    ? `<div class="checks-head-actions">
                        <button type="button" class="btn btn-ghost" data-run-checks="run" ${isRunning ? 'disabled' : ''}>${isRunning ? (lang === 'ru' ? 'Проверяем...' : 'Running...') : (lang === 'ru' ? 'Проверить' : 'Run')}</button>
                        ${run ? `<button type="button" class="btn btn-primary" data-run-checks="verify" ${isRunning ? 'disabled' : ''}>${lang === 'ru' ? 'Сверить' : 'Verify'}</button>` : ''}
                      </div>`
                    : ''
                }
              </div>
              ${state.checksError ? `<div class="checks-crash-box"><div class="mono checks-crash-item">${esc(state.checksError)}</div></div>` : ''}
              ${diffStripHtml}
              ${renderCheckPacksBar({ lang, run })}
              <div class="studio-chip-wrap checks-tab-strip" role="tablist" aria-label="Checks categories">
                ${tabs
                  .map(
                    (t) => `<button type="button" id="checks-tab-${esc(t.id)}" role="tab" aria-selected="${activeTab === t.id}" class="studio-chip ${activeTab === t.id ? 'active' : ''}" data-checks-tab="${esc(t.id)}">
                      <span>${esc(t.label)}</span>
                      ${t.badge ? `<span class="checks-tab-badge ${esc(t.tone)}">${esc(t.badge)}</span>` : ''}
                    </button>`
                  )
                  .join('')}
              </div>
              <div class="checks-tab-panel" role="tabpanel" aria-labelledby="checks-tab-${esc(activeTab)}">
                ${tabBodyHtml}
              </div>
              ${footerHtml}
            </div>`
          : ''
      }
    </div>
  `;
}
