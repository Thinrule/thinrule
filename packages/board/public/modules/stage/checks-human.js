import { esc } from '../core/dom.js';
import {
  buildSingleCheckAgentPrompt,
  extractCleanTypographyExcerpt,
  formatHumanScope,
  getHumanRuleLabel,
  humanizeCheckFinding,
  isVisualCheckRule,
  ruPlural,
} from './checks-human-copy.js';
import { registerCheckLocateTarget } from './checks-locate.js';

let singleCheckPrompts = new Map();

export function resetSingleCheckPrompts() { singleCheckPrompts = new Map(); }
export function getSingleCheckPrompt(key) { return singleCheckPrompts.get(String(key || '')) || ''; }

function registerPrompt(key, text) {
  singleCheckPrompts.set(key, text);
  return key;
}

function renderAffectedPagesBar(routes, lang) {
  const clean = (Array.isArray(routes) && routes.length > 0 ? routes : ['/']).slice(0, 6);
  const more = Math.max(0, (Array.isArray(routes) ? routes.length : 1) - clean.length);
  const label = lang === 'ru' ? 'Затронутые страницы' : 'Affected pages';
  return `<div class="checks-pages-strip" aria-label="${esc(label)}">
    <span class="checks-pages-label">${esc(label)}:</span>
    ${clean.map((r) => `<span class="checks-page-pill mono">${esc(r)}</span>`).join('')}
    ${more > 0 ? `<span class="checks-page-pill mono">+${more}</span>` : ''}
  </div>`;
}

export function renderHumanIssueCard(item, { lang = 'en', keyPrefix = 'imp', idx = 0 } = {}) {
  const human = humanizeCheckFinding(item, lang);
  const scope = formatHumanScope(item, lang);
  const toneCls = item.tone === 'warn' ? 'is-warn' : 'is-fail';
  const cardCls = item.tone === 'warn' ? 'is-issue-warn' : 'is-issue-fail';
  const showShot = Boolean(item.evidenceUrl && isVisualCheckRule(item.ruleId));
  const promptKey = registerPrompt(`${keyPrefix}-${idx}`, buildSingleCheckAgentPrompt(item, human, lang));
  const locateKey = registerCheckLocateTarget(`${keyPrefix}-${idx}`, {
    ruleId: item.ruleId, title: human.title, why: human.why, routes: item.routes, viewports: item.viewports,
    sampleElement: item.sampleElement, component: item.component, detail: item.detail,
  });
  const routesTxt = (Array.isArray(item.routes) && item.routes.length > 0 ? item.routes : ['/']).join(', ');
  const vpsTxt = Array.isArray(item.viewports) && item.viewports.length > 0 ? item.viewports.join(', ') : '';
  const copyLabel = lang === 'ru' ? 'Скопировать задачу агенту' : 'Copy fix for agent';
  const locateLabel = lang === 'ru' ? 'Показать' : 'Locate';
  const locateTip = lang === 'ru' ? 'Показать проблему на экране' : 'Locate issue on screen';
  const pinLabel = lang === 'ru' ? 'В пин' : 'Pin';
  const pinTip = lang === 'ru' ? 'Создать пин-тред на экране в 1 клик' : 'Create pinned thread on board in 1 click';
  const techLabel = lang === 'ru' ? 'Тех. детали' : 'Details';

  return `<article class="checks-finding-card checks-human-card ${cardCls}" data-issue-suite="${esc(item.suiteKey)}" data-issue-tone="${esc(item.tone)}" data-rule-id="${esc(item.ruleId)}">
    <div class="checks-human-top">
      <span class="checks-human-badge ${toneCls}">${esc(human.badge)}</span>
      <span class="checks-human-scope">${esc(scope)}</span>
    </div>
    <div class="checks-human-title">${esc(human.title)}</div>
    <p class="checks-human-why">${esc(human.why)}</p>
    ${showShot
      ? `<a class="checks-evidence-link" href="${esc(item.evidenceUrl)}" target="_blank" rel="noopener"><img class="checks-evidence-thumb" src="${esc(item.evidenceUrl)}" alt="${esc(human.title)}" loading="lazy" /></a>`
      : renderAffectedPagesBar(item.routes, lang)}
    <div class="checks-human-foot">
      <details class="checks-tech-details">
        <summary class="checks-tech-summary">${esc(techLabel)}</summary>
        <div class="checks-tech-body mono">
          <div>${esc(item.ruleId)} · ${esc(routesTxt)}${vpsTxt ? ` · ${esc(vpsTxt)}` : ''}${item.occurrences > 1 ? ` · ${item.occurrences}x` : ''}</div>
          ${item.component || item.sampleElement ? `<div>${esc([item.component, item.sampleElement].filter(Boolean).join(' · '))}</div>` : ''}
          ${item.detail ? `<div class="checks-tech-raw">${esc(item.detail)}</div>` : ''}
        </div>
      </details>
      <div class="checks-card-actions">
        <button type="button" class="btn btn-ghost checks-card-locate-btn" data-locate-check="${esc(locateKey)}" title="${esc(locateTip)}" aria-label="${esc(locateTip)}">\u25CE ${esc(locateLabel)}</button>
        <button type="button" class="btn btn-ghost checks-card-pin-btn" data-pin-check="${esc(locateKey)}" title="${esc(pinTip)}" aria-label="${esc(pinTip)}">+ ${esc(pinLabel)}</button>
        <button type="button" class="btn btn-ghost checks-card-copy-btn" data-copy-single-check="${esc(promptKey)}">${esc(copyLabel)}</button>
      </div>
    </div>
  </article>`;
}

export function renderImportantTab({ run, importantIssues, polishCount, lang, isOwner, isRunning }) {
  if (!run) {
    return `<div class="checks-empty-state">
      <div class="checks-empty-title">${lang === 'ru' ? 'Проверка ещё не запускалась' : 'Not run yet'}</div>
      <div class="checks-empty-sub">${lang === 'ru'
        ? 'Проверяет реальные страницы в браузере без ИИ: поломки вёрстки, битые ссылки и картинки, доступность и скорость.'
        : 'Checks live pages in local Chromium with zero LLM: layout breaks, broken links & images, accessibility, and speed.'}</div>
      ${isOwner ? `<button type="button" class="btn btn-primary" data-run-checks="run" ${isRunning ? 'disabled' : ''}>${isRunning ? (lang === 'ru' ? 'Проверяем...' : 'Running...') : (lang === 'ru' ? 'Запустить проверку' : 'Run checks')}</button>` : ''}
    </div>`;
  }
  if (importantIssues.length === 0) {
    const tipHint = polishCount > 0
      ? (lang === 'ru'
        ? `Есть ${polishCount} ${ruPlural(polishCount, 'небольшой совет', 'небольших совета', 'небольших советов')} во вкладке «Текст и аккуратность».`
        : `${polishCount} optional copy & polish ${polishCount === 1 ? 'tip' : 'tips'} waiting in Copy & Polish.`)
      : (lang === 'ru'
        ? 'Все основные проверки и доступность пройдены без замечаний.'
        : 'All core layout, runtime, and accessibility checks passed cleanly.');
    return `<div class="checks-all-pass-box">
      <div class="checks-all-pass-title">${lang === 'ru' ? 'Важных поломок на сайте нет' : 'No important issues found'}</div>
      <div class="checks-empty-sub">${esc(tipHint)}</div>
    </div>`;
  }
  return `<div class="checks-findings-list checks-issues-list">
    ${importantIssues.map((item, idx) => renderHumanIssueCard(item, { lang, keyPrefix: 'imp', idx })).join('')}
  </div>`;
}

function renderTypographyQuotes(ruleId, items) {
  if (!/^T0[1-5]$/.test(String(ruleId || ''))) return '';
  const seen = new Set();
  const chips = [];
  for (const x of items) {
    const ex = extractCleanTypographyExcerpt(x.detail, x.sampleElement);
    if (!ex.phrase) continue;
    const key = ex.phrase.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    let inner = esc(ex.phrase);
    if (ex.highlight && ex.phrase.length > ex.highlight.length + 1) {
      const idx = ex.phrase.toLowerCase().lastIndexOf(ex.highlight.toLowerCase());
      if (idx >= 0) {
        const before = ex.phrase.slice(0, idx);
        const match = ex.phrase.slice(idx, idx + ex.highlight.length);
        const after = ex.phrase.slice(idx + ex.highlight.length);
        inner = `${esc(before)}<mark class="checks-typo-mark">${esc(match)}</mark>${esc(after)}`;
      }
    }
    chips.push(`<div class="checks-typo-quote">&ldquo;${inner}&rdquo;</div>`);
    if (chips.length >= 2) break;
  }
  return chips.length > 0 ? `<div class="checks-typo-quotes">${chips.join('')}</div>` : '';
}

export function renderPolishTab({ run, polishIssues, lang }) {
  if (!run) {
    return `<div class="checks-empty-sub">${lang === 'ru' ? 'Запустите проверку, чтобы увидеть советы по тексту и визуальной аккуратности.' : 'Run checks to inspect copy line-breaks and visual polish suggestions.'}</div>`;
  }
  if (polishIssues.length === 0) {
    return `<div class="checks-all-pass-box">
      <div class="checks-all-pass-title">${lang === 'ru' ? 'Текст и детали выглядят аккуратно' : 'Copy and visual polish look clean'}</div>
      <div class="checks-empty-sub">${lang === 'ru' ? 'Замечаний по переносам строк, кнопкам и микро-крафту нет.' : 'Zero line-break, wrapping, or micro-craft suggestions on this run.'}</div>
    </div>`;
  }
  const byRule = new Map();
  for (const item of polishIssues) {
    const key = String(item.ruleId || 'POLISH').toUpperCase();
    if (!byRule.has(key)) byRule.set(key, []);
    byRule.get(key).push(item);
  }
  return `<div class="checks-findings-list checks-issues-list">
    ${[...byRule.entries()].map(([ruleId, items], idx) => {
      const first = items[0];
      const human = humanizeCheckFinding(first, lang);
      const totalOcc = items.reduce((s, x) => s + Math.max(1, Number(x.occurrences || 1)), 0);
      const routes = [...new Set(items.flatMap((x) => x.routes || ['/']))];
      const viewports = [...new Set(items.flatMap((x) => x.viewports || []))];
      const merged = { ...first, routes, viewports, occurrences: totalOcc, detail: items.slice(0, 6).map((x) => x.detail).filter(Boolean).join('\n') };
      const scope = formatHumanScope(merged, lang);
      const countLbl = lang === 'ru'
        ? `${totalOcc} ${ruPlural(totalOcc, 'место', 'места', 'мест')}`
        : `${totalOcc} ${totalOcc === 1 ? 'place' : 'places'}`;
      const promptKey = registerPrompt(`pol-${idx}`, buildSingleCheckAgentPrompt(merged, human, lang));
      const locateKey = registerCheckLocateTarget(`pol-${idx}`, {
        ruleId, title: human.title, why: human.why, routes, viewports, sampleElement: first.sampleElement,
        component: first.component, detail: first.detail,
        quote: extractCleanTypographyExcerpt(first.detail, first.sampleElement).phrase,
      });
      const copyLabel = lang === 'ru' ? 'Скопировать задачу агенту' : 'Copy fix for agent';
      const locateLabel = lang === 'ru' ? 'Показать' : 'Locate';
      const locateTip = lang === 'ru' ? 'Показать на экране' : 'Locate on screen';
      const pinLabel = lang === 'ru' ? 'В пин' : 'Pin';
      const pinTip = lang === 'ru' ? 'Создать пин-тред на экране в 1 клик' : 'Create pinned thread on board in 1 click';
      const techLabel = lang === 'ru' ? `Детали (${items.length})` : `Details (${items.length})`;
      return `<article class="checks-finding-card checks-human-card is-issue-warn" data-issue-suite="${esc(first.suiteKey)}" data-issue-tone="warn" data-rule-id="${esc(ruleId)}">
        <div class="checks-human-top">
          <span class="checks-human-badge is-warn">${esc(human.badge)} · ${esc(countLbl)}</span>
          <span class="checks-human-scope">${esc(scope)}</span>
        </div>
        <div class="checks-human-title">${esc(human.title)}</div>
        <p class="checks-human-why">${esc(human.why)}</p>
        ${renderTypographyQuotes(ruleId, items)}
        <div class="checks-human-foot">
          <details class="checks-tech-details">
            <summary class="checks-tech-summary">${esc(techLabel)}</summary>
            <div class="checks-tech-body mono">
              ${items.slice(0, 8).map((x, exIdx) => {
                const exKey = ((Array.isArray(x.routes) && x.routes.length > 0) || x.sampleElement)
                  ? registerCheckLocateTarget(`pol-${idx}-ex-${exIdx}`, {
                      ruleId, title: human.title, routes: x.routes, viewports: x.viewports,
                      sampleElement: x.sampleElement, component: x.component, detail: x.detail,
                      quote: extractCleanTypographyExcerpt(x.detail, x.sampleElement).phrase,
                    })
                  : '';
                return `<div class="checks-tech-ex-row"><span class="checks-tech-raw">${esc(ruleId)} · ${esc((x.routes || ['/']).join(', '))}: ${esc(x.detail || '')}</span>${exKey ? `<button type="button" class="btn btn-ghost checks-tech-ex-locate" data-locate-check="${esc(exKey)}" title="${esc(locateTip)}" aria-label="${esc(locateTip)}">\u25CE</button>` : ''}</div>`;
              }).join('')}
              ${items.length > 8 ? `<div>+${items.length - 8} more</div>` : ''}
            </div>
          </details>
          <div class="checks-card-actions">
            <button type="button" class="btn btn-ghost checks-card-locate-btn" data-locate-check="${esc(locateKey)}" title="${esc(locateTip)}" aria-label="${esc(locateTip)}">\u25CE ${esc(locateLabel)}</button>
            <button type="button" class="btn btn-ghost checks-card-pin-btn" data-pin-check="${esc(locateKey)}" title="${esc(pinTip)}" aria-label="${esc(pinTip)}">+ ${esc(pinLabel)}</button>
            <button type="button" class="btn btn-ghost checks-card-copy-btn" data-copy-single-check="${esc(promptKey)}">${esc(copyLabel)}</button>
          </div>
        </div>
      </article>`;
    }).join('')}
  </div>`;
}

export function renderHumanA11yTab({ run, a11y, a11yIssues, lang }) {
  if (!run || !a11y || a11y.status === 'NOT_RUN') {
    return `<div class="checks-empty-sub">${lang === 'ru' ? 'Проверка доступности (8 правил для клавиатуры и скринридеров) ещё не запускалась.' : 'Accessibility checks (8 keyboard & screen-reader rules) have not run yet.'}</div>`;
  }
  const passed = Number(a11y.passed || 0);
  const total = Array.isArray(a11y.rules) && a11y.rules.length > 0 ? a11y.rules.length : 8;
  const headerBanner = a11yIssues.length === 0
    ? `<div class="checks-all-pass-box" style="margin-block-end:8px;">
        <div class="checks-all-pass-title">${lang === 'ru' ? `Доступность: ${passed} из ${total} в порядке` : `Accessibility: ${passed}/${total} passed`}</div>
        <div class="checks-empty-sub">${lang === 'ru' ? 'Кнопки, ссылки, поля форм и картинки понятны клавиатуре и программам чтения экрана.' : 'Buttons, links, forms, and images work cleanly with keyboards and screen readers.'}</div>
      </div>`
    : `<div class="checks-findings-list checks-issues-list" style="margin-block-end:10px;">
        ${a11yIssues.map((item, idx) => renderHumanIssueCard(item, { lang, keyPrefix: 'a11y', idx })).join('')}
      </div>`;
  const rulesHtml = `<div class="checks-rule-grid">
    ${(a11y.rules || []).map((r) => {
      const ok = String(r.status || 'PASS').toUpperCase() === 'PASS';
      const stTxt = ok ? (lang === 'ru' ? 'OK' : 'Pass') : (lang === 'ru' ? 'Исправить' : 'Needs fix');
      return `<div class="checks-rule-row">
        <span class="checks-rule-title">${esc(getHumanRuleLabel(r.id, r.title, lang))}</span>
        <span class="checks-rule-tag ${ok ? 'is-pass' : 'is-fail'}">${esc(stTxt)}</span>
      </div>`;
    }).join('')}
  </div>`;
  return `${headerBanner}${rulesHtml}`;
}

export function renderHumanSpeedTab({ run, perf, lang }) {
  if (!run || !perf) {
    return `<div class="checks-empty-sub">${lang === 'ru' ? 'Замеры скорости появятся после запуска проверки.' : 'Speed measurements will appear after running checks.'}</div>`;
  }
  const lcp = typeof perf.lcpMs === 'number' ? perf.lcpMs : null;
  const cls = typeof perf.cls === 'number' ? perf.cls : null;
  const jsKb = Number(perf.jsTransferKb || 0);
  const cssKb = Number(perf.cssTransferKb || 0);
  const lcpSec = lcp !== null ? (lcp / 1000).toFixed(1) : null;
  const lcpTone = lcp === null ? 'is-muted' : lcp <= 2500 ? 'is-pass' : lcp <= 4000 ? 'is-warn' : 'is-fail';
  const clsTone = cls === null ? 'is-muted' : cls <= 0.1 ? 'is-pass' : cls <= 0.25 ? 'is-warn' : 'is-fail';
  const weightTone = jsKb + cssKb <= 500 ? 'is-pass' : jsKb + cssKb <= 1200 ? 'is-warn' : 'is-fail';
  const overallTone = lcpTone === 'is-fail' || clsTone === 'is-fail' ? 'is-fail' : lcpTone === 'is-warn' || clsTone === 'is-warn' ? 'is-warn' : 'is-pass';
  const verdictTitle = overallTone === 'is-pass'
    ? (lang === 'ru' ? `Открывается быстро${lcpSec ? ` · ${lcpSec} сек` : ''}` : `Opens fast${lcpSec ? ` · ${lcpSec}s` : ''}`)
    : overallTone === 'is-warn'
      ? (lang === 'ru' ? `Открывается средне${lcpSec ? ` · ${lcpSec} сек` : ''}` : `Moderate load speed${lcpSec ? ` · ${lcpSec}s` : ''}`)
      : (lang === 'ru' ? `Открывается медленно${lcpSec ? ` · ${lcpSec} сек` : ''}` : `Loads slowly${lcpSec ? ` · ${lcpSec}s` : ''}`);
  const verdictSub = lang === 'ru'
    ? `Замер страницы ${perf.route || '/'} в локальном браузере.`
    : `Measured on ${perf.route || '/'} in local headless Chromium.`;
  const lights = [
    [lang === 'ru' ? 'Первый экран (LCP)' : 'Main content appears (LCP)', lcpSec ? `${lcpSec}${lang === 'ru' ? ' сек' : 's'}` : 'n/a', lcpTone, lang === 'ru' ? 'Хорошо до 2.5 сек' : 'Good <= 2.5s'],
    [lang === 'ru' ? 'Прыжки верстки (CLS)' : 'Layout stability (CLS)', cls === null ? 'n/a' : String(cls), clsTone, lang === 'ru' ? 'Хорошо до 0.1' : 'Good <= 0.1'],
    [lang === 'ru' ? 'Вес кода (JS + CSS)' : 'Code weight (JS + CSS)', `${Math.round(jsKb + cssKb)} KB`, weightTone, `JS ${jsKb} KB · CSS ${cssKb} KB`],
  ];
  const techLabel = lang === 'ru' ? 'Подробные технические метрики' : 'Detailed technical metrics';
  return `<div class="checks-speed-verdict ${overallTone}">
      <div class="checks-speed-title">${esc(verdictTitle)}</div>
      <div class="checks-empty-sub">${esc(verdictSub)}</div>
    </div>
    <div class="checks-speed-grid">
      ${lights.map(([k, val, tone, note]) => `<div class="checks-speed-row">
        <span class="checks-speed-dot ${tone}" aria-hidden="true"></span>
        <div class="checks-speed-main"><span class="checks-speed-k">${esc(k)}</span><span class="checks-speed-note">${esc(note)}</span></div>
        <span class="mono checks-speed-v">${esc(val)}</span>
      </div>`).join('')}
    </div>
    <details class="checks-tech-details" style="margin-block-start:10px;">
      <summary class="checks-tech-summary">${esc(techLabel)}</summary>
      <div class="checks-tech-body mono">
        <div>TTFB: ${perf.ttfbMs ?? 'n/a'} ms · FCP: ${perf.fcpMs ?? 'n/a'} ms · LCP: ${perf.lcpMs ?? 'n/a'} ms</div>
        <div>CLS: ${perf.cls ?? 'n/a'} · Long tasks: ${perf.longTasks?.count ?? 0} (${perf.longTasks?.totalMs ?? 0} ms)</div>
      </div>
    </details>`;
}
