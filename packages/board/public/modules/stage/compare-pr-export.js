import { toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { formatLayoutDeltaMarkdown } from '../xray/delta.js';
import { getLatestXrayDelta } from '../xray/stage-bridge.js';

function cleanCell(v) {
  return String(v || '-')
    .replaceAll('\u2014', '-')
    .replace(/\|/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

function summarizeChecksRun(run) {
  if (!run || typeof run !== 'object') return 'Not run';
  const parts = [];
  if (run.core) parts.push(`Core ${run.core.passed ?? 0}/${run.core.total ?? 14}`);
  if (run.typography && run.typography.status !== 'NOT_RUN') {
    parts.push(`Typo ${run.typography.passed ?? 0}/${run.typography.total ?? 5}`);
  }
  if (run.packs && run.packs.status !== 'NOT_RUN') {
    parts.push(`Packs ${run.packs.passed ?? 0}/${run.packs.total ?? 12}`);
  }
  if (run.accessibility && run.accessibility.status !== 'NOT_RUN') {
    parts.push(`A11y ${run.accessibility.passed ?? 0}/${run.accessibility.total ?? 8}`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'PASS';
}

export function buildPrBeforeAfterMarkdown({
  sc,
  isVariantCompareActive = false,
  isDevCompareActive = false,
  activeCompareSource = null,
  activeVariantPair = null,
  screenVariants = [],
  checksRun = null,
  xrayDelta = null,
} = {}) {
  const screenTitle = cleanCell(sc?.title || sc?.id || 'Screen');
  const route = cleanCell(sc?.route || sc?.liveAppUrl || '/');
  let mode = 'Before / After';
  let beforeLabel = cleanCell(activeCompareSource?.shortTitle || activeCompareSource?.label || 'Saved Before');
  let afterLabel = 'Current Live';

  if (isDevCompareActive) {
    mode = 'Design vs Dev';
    const devTarget = state.devParity?.devTarget || {};
    beforeLabel = 'Design Reference';
    afterLabel = cleanCell(devTarget.commit ? `${devTarget.label || 'Dev'}@${devTarget.commit}` : (devTarget.label || 'Live Dev'));
  } else if (isVariantCompareActive && activeVariantPair) {
    mode = 'Variant A/B';
    const leftV = screenVariants.find((v) => v.refId === activeVariantPair.leftId);
    const rightV = screenVariants.find((v) => v.refId === activeVariantPair.rightId);
    beforeLabel = cleanCell(leftV ? `Variant ${leftV.key} (${leftV.label || 'Left'})` : 'Variant A');
    afterLabel = cleanCell(rightV ? `Variant ${rightV.key} (${rightV.label || 'Right'})` : 'Variant B');
  }

  const checksSummary = cleanCell(summarizeChecksRun(checksRun));
  const lines = [
    '### Thinrule UI Review (Before / After)',
    '',
    '| Screen | Route | Mode | Before | After | Deterministic Checks |',
    '| --- | --- | --- | --- | --- | --- |',
    `| ${screenTitle} | \`${route}\` | ${mode} | ${beforeLabel} | ${afterLabel} | ${checksSummary} |`,
  ];

  const delta = xrayDelta || getLatestXrayDelta();
  if (delta) {
    const mdDelta = formatLayoutDeltaMarkdown(delta);
    if (mdDelta) {
      lines.push('', mdDelta);
    }
  }

  const diff = state.checksLatest?.diff;
  if (diff?.hasBaseline) {
    lines.push(
      '',
      `- Regression verify: **${cleanCell(diff.verdict)}** (fixed: ${Number(diff.fixed?.length || 0)}, remaining: ${Number(diff.stillFailing?.length || 0)}, regressions: ${Number(diff.regressions?.length || 0)})`
    );
  }

  return lines.join('\n').replaceAll('\u2014', '-');
}

function legacyCopyFallback(text) {
  if (typeof document === 'undefined') return false;
  const prevFocus = document.activeElement;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(area);
  area.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
    prevFocus?.focus?.({ preventScroll: true });
  }
}

const copyTimers = new WeakMap();

export async function copyPrBeforeAfterForCompare(btnEl, ctx = {}) {
  const md = buildPrBeforeAfterMarkdown(ctx);
  let ok = false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(md);
      ok = true;
    }
  } catch {
    ok = false;
  }
  if (!ok) ok = legacyCopyFallback(md);

  const isRu = String(state.locale || '').toLowerCase().startsWith('ru');
  if (btnEl && typeof btnEl.setAttribute === 'function') {
    clearTimeout(copyTimers.get(btnEl));
    const defaultLabel = btnEl.dataset.defaultLabel || btnEl.textContent.trim();
    btnEl.dataset.defaultLabel = defaultLabel;
    btnEl.removeAttribute('data-copied');
    btnEl.removeAttribute('data-failed');
    btnEl.setAttribute(ok ? 'data-copied' : 'data-failed', '');
    const lblSpan = btnEl.querySelector('span');
    if (lblSpan) lblSpan.textContent = ok ? (isRu ? 'Готово' : 'Copied!') : (isRu ? 'Ошибка' : 'Failed');
    copyTimers.set(
      btnEl,
      setTimeout(() => {
        btnEl.removeAttribute('data-copied');
        btnEl.removeAttribute('data-failed');
        if (lblSpan) lblSpan.textContent = defaultLabel;
      }, 2000)
    );
  }
  toast(
    ok
      ? isRu
        ? 'Таблица До/После для GitHub PR скопирована'
        : 'Before/After PR Markdown table copied'
      : isRu
        ? 'Не удалось скопировать таблицу'
        : 'Could not copy PR Markdown table'
  );
  return { ok, markdown: md };
}
