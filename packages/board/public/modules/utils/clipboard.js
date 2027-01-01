import { getCommentUid, getCommentStatus, commentStatusLabel } from './status.js';
import { state } from '../core/store.js';
import { toast } from '../core/dom.js';
import { getScreen } from '../navigation/screens.js';
import { syncUrl } from '../navigation/history.js';
import { getLatestMessageOf, getOwnerPendingBatchComments, sanitizeBatchPlainText } from './comments.js';
import { filterReadableComponents, isReadableComponentName } from './dom-anchor.js';
import { actions } from '../core/actions.js';

let linkCopyTimer = null;

let batchCopyTimer = null;

export async function copyAnchorLink() {
  syncUrl();
  const url = window.location.href;
  const copied = await copyText(url);
  state.linkCopied = copied;
  actions.renderTopbar();
  toast(copied ? 'Link copied' : 'URL updated');
  clearTimeout(linkCopyTimer);
  linkCopyTimer = setTimeout(() => {
    state.linkCopied = false;
    actions.renderTopbar();
  }, 2000);
}

export async function copyBatchPrompt() {
  const pending = getOwnerPendingBatchComments();
  const projTitle = sanitizeBatchPlainText(state.projectMeta?.title || 'Thinrule', 120);
  const isDefaultProj = !state.projectId || state.projectId === state.defaultProject;
  const boardOrigin = window.location.origin;
  const boardUrl = isDefaultProj
    ? `${boardOrigin}/`
    : `${boardOrigin}/?project=${encodeURIComponent(state.projectId)}`;
  const lines =
    pending.length === 0
      ? [`No open owner comments waiting for agent reply in ${projTitle} (${boardUrl}).`]
      : [
          `Review and address the open comments on ${projTitle} (${boardUrl}) (${pending.length} active threads/follow-ups):`,
          ...pending.map((c) => {
            const sc = getScreen(c.screenId);
            const title = sanitizeBatchPlainText(sc ? sc.title : c.screenId, 160);
            const last = getLatestMessageOf(c);
            const rawSnippet = sanitizeBatchPlainText(last?.text || '', 420);
            const isFollowup = Array.isArray(c.replies) && c.replies.length > 0;
            const uid = sanitizeBatchPlainText(getCommentUid(c), 80);
            const task = c.rollbackOfChangeUid ? `Rollback ${sanitizeBatchPlainText(c.rollbackOfChangeUid, 80)}`
              : c.previewAction === 'promote' || c.kind === 'promote' ? 'Promote'
              : c.kind === 'brain' ? 'Brain' : isFollowup ? 'follow-up' : 'new thread';
            const link = isDefaultProj
              ? `${boardOrigin}/?screen=${encodeURIComponent(sc?.id || c.screenId)}&comment=${encodeURIComponent(uid)}`
              : `${boardOrigin}/?project=${encodeURIComponent(state.projectId)}&screen=${encodeURIComponent(sc?.id || c.screenId)}&comment=${encodeURIComponent(uid)}`;
            const rec = c.recurrenceSignal && Array.isArray(c.recurrenceSignal.matches) && c.recurrenceSignal.matches.length > 0
              ? ` [RECURRING IN "${sanitizeBatchPlainText(c.recurrenceSignal.node, 100)}" (${c.recurrenceSignal.matches.map((m) => m.uid).join(', ')}): ${sanitizeBatchPlainText(c.recurrenceSignal.recommendation, 220)}]`
              : '';
            if (c.textEdit) {
              const te = c.textEdit;
              const scopeLbl =
                te.scope === 'product_wide'
                  ? 'Across whole product & Storybook'
                  : te.scope === 'component'
                    ? `Shared component${te.componentName ? ` (${sanitizeBatchPlainText(te.componentName, 80)})` : ''}`
                    : 'Only this element';
              const parts = [
                `Change "${sanitizeBatchPlainText(te.before, 200)}" -> "${sanitizeBatchPlainText(te.after, 200)}"`,
                `scope: ${scopeLbl}`,
              ];
              if (isFollowup) parts.push(`follow-up: "${rawSnippet}"`);
              if (te.isPlaceholder) parts.push('target: input placeholder');
              if (te.componentName) parts.push(`component: ${sanitizeBatchPlainText(te.componentName, 80)}`);
              if (te.selector) parts.push(`selector: ${sanitizeBatchPlainText(te.selector, 160)}`);
              if (te.note) parts.push(`note: "${sanitizeBatchPlainText(te.note, 220)}"`);
              if (te.scope === 'product_wide') {
                parts.push('replace all matching occurrences across app code & Storybook and verify no truncation or wrapping regressions');
              }
              return `- [${commentStatusLabel(getCommentStatus(c))} · Text edit] ${uid} ${title} (${link}): ${parts.join('; ')}${rec}`;
            }
            const routeStr = sanitizeBatchPlainText(c.appRoute || sc?.route || '', 120);
            const rawVpW = Number(c.viewportW ?? c.viewport?.width ?? c.viewport?.w ?? 0);
            const rawVpH = Number(c.viewportH ?? c.viewport?.height ?? c.viewport?.h ?? 0);
            const vpStr = rawVpW > 0 ? (rawVpH > 0 ? `${Math.round(rawVpW)}x${Math.round(rawVpH)}` : `${Math.round(rawVpW)}px`) : '';
            const coordStr =
              Number.isFinite(Number(c.pinX)) && Number.isFinite(Number(c.pinY))
                ? `${Math.round(Number(c.pinX))}%,${Math.round(Number(c.pinY))}%`
                : '';
            const diagEl = c.pinDiagnostics?.element || c.elementDiagnostics || null;
            const anchorSel = sanitizeBatchPlainText(diagEl?.selector || c.element?.selector || c.domAnchor?.selector || '', 140);
            const cleanReactComps = filterReadableComponents(diagEl?.reactComponents);
            const fallbackComp = isReadableComponentName(c.element?.component) ? c.element.component : '';
            const compChain = cleanReactComps.length > 0
              ? [...cleanReactComps].reverse().slice(0, 5).join(' -> ')
              : fallbackComp;
            const anchorComp = sanitizeBatchPlainText(compChain, 120);
            const anchorSrc = sanitizeBatchPlainText(diagEl?.debugSource || c.element?.source || '', 140);
            const anchorBox = diagEl?.rect?.w && diagEl?.rect?.h ? `${Math.round(diagEl.rect.w)}x${Math.round(diagEl.rect.h)}` : '';
            const anchorText = sanitizeBatchPlainText(diagEl?.text || c.element?.text || c.domAnchor?.text || '', 80);
            const ctxParts = [];
            if (routeStr) ctxParts.push(`route: ${routeStr}`);
            if (c.presetId) ctxParts.push(`state: ${sanitizeBatchPlainText(c.presetId, 48)}`);
            if (vpStr) ctxParts.push(`viewport: ${vpStr}`);
            if (coordStr) ctxParts.push(`pin: ${coordStr}`);
            if (anchorComp) ctxParts.push(`component: ${anchorComp}`);
            if (anchorSrc) ctxParts.push(`source: ${anchorSrc}`);
            if (anchorSel) ctxParts.push(`selector: ${anchorSel}`);
            if (anchorBox) ctxParts.push(`box: ${anchorBox}`);
            if (anchorText) ctxParts.push(`text: "${anchorText}"`);
            const ctxSuffix = ctxParts.length > 0 ? ` [${ctxParts.join(' · ')}]` : '';
            return `- [${commentStatusLabel(getCommentStatus(c))} · ${task}] ${uid} ${title} (${link})${ctxSuffix}: "${rawSnippet}"${rec}`;
          }),
        ];
  const text = lines.map(line => sanitizeBatchPlainText(line, Infinity)).join('\n');
  const copied = await copyText(text);
  state.batchCopied = copied;
  actions.renderTopbar();
  toast(
    pending.length === 0
      ? 'No open owner comments yet'
      : copied
        ? `Copied ${pending.length} open ${pending.length === 1 ? 'comment' : 'comments'} for your agent`
        : 'Batch prepared'
  );
  clearTimeout(batchCopyTimer);
  batchCopyTimer = setTimeout(() => {
    state.batchCopied = false;
    actions.renderTopbar();
  }, 2400);
}

export async function copyText(text) {
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch {
    copied = false;
  }
  if (!copied) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    document.body.removeChild(ta);
  }
  return copied;
}
