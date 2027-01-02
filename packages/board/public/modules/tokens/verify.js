import { apiFetch } from '../api/client.js';
import { $, postToLiveIframe, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { frameSession } from '../stage/lifecycle.js';
import { render } from '../stage/render.js';
import { classifyTokenCategory, normalizeVerifyCompareValue } from '../utils/colors.js';
import { getLiveCommentsFor } from '../utils/screen-status.js';
import { getCommentStatus, getCommentUid } from '../utils/status.js';

let tokenVerifySeq = 0;

export const tokenDiffCreatedLoadSeq = new Map();
const pendingTokenVerifyRequests = new Map();

function runFallbackVerifyInDoc(doc, requestId, expectations) {
  const win = doc?.defaultView;
  if (!doc || !win) return null;
  const draftStyle = doc.getElementById('thinrule-token-draft-fallback');
  const prevDraftCss = draftStyle ? draftStyle.textContent : '';
  if (draftStyle) draftStyle.textContent = '';
  const bridgeDraftStyle = doc.getElementById('__thinrule_draft_style__');
  const prevBridgeDraftCss = bridgeDraftStyle ? bridgeDraftStyle.textContent : '';
  if (bridgeDraftStyle) bridgeDraftStyle.textContent = '';

  const details = [];
  let matched = 0;
  let total = 0;
  try {
    const rootStyle = win.getComputedStyle(doc.documentElement);
    for (const exp of expectations) {
      const cat = exp.category || classifyTokenCategory(exp.tokenName || exp.property, exp.expected);
      const expectedNorm = normalizeVerifyCompareValue(exp.expected, cat);
      if (exp.scope === 'token' && exp.tokenName) {
        total += 1;
        const actualRaw = String(rootStyle.getPropertyValue(exp.tokenName) || '').trim();
        const actualNorm = normalizeVerifyCompareValue(actualRaw, cat);
        const ok = Boolean(actualNorm && actualNorm === expectedNorm);
        if (ok) matched += 1;
        details.push({
          id: exp.id,
          selector: ':root',
          tokenName: exp.tokenName,
          property: exp.tokenName,
          expected: exp.expected,
          actual: actualRaw || '(unset)',
          ok,
        });
      } else {
        const sels = Array.isArray(exp.selectors) && exp.selectors.length ? exp.selectors : exp.selector ? [exp.selector] : [];
        let checked = 0;
        for (const sel of sels.slice(0, 12)) {
          let el = null;
          try {
            el = doc.querySelector(sel);
          } catch {
            continue;
          }
          if (!el) continue;
          checked += 1;
          total += 1;
          const cs = win.getComputedStyle(el);
          const actualRaw = String(cs.getPropertyValue(exp.property || 'color') || '').trim();
          const actualNorm = normalizeVerifyCompareValue(actualRaw, cat);
          const ok = Boolean(actualNorm && actualNorm === expectedNorm);
          if (ok) matched += 1;
          details.push({
            id: exp.id,
            selector: sel,
            tokenName: exp.tokenName || '',
            property: exp.property || 'color',
            expected: exp.expected,
            actual: actualRaw || '(none)',
            ok,
          });
        }
        if (checked === 0) {
          total += 1;
          details.push({
            id: exp.id,
            selector: exp.selector || '(missing)',
            tokenName: exp.tokenName || '',
            property: exp.property || '',
            expected: exp.expected,
            actual: '(not found)',
            ok: false,
          });
        }
      }
    }
  } finally {
    if (draftStyle && prevDraftCss) draftStyle.textContent = prevDraftCss;
    if (bridgeDraftStyle && prevBridgeDraftCss) bridgeDraftStyle.textContent = prevBridgeDraftCss;
  }

  const status = total === 0 ? 'not_measured' : matched === total ? 'matched' : matched > 0 ? 'partial' : 'unmatched';
  return {
    requestId,
    route: state.currentIframeRoute || '',
    matched,
    total,
    label: total === 0 ? '0/0 not measured' : `${matched}/${total} matched`,
    status,
    details,
  };
}

export async function handleTokenVerifyResult(msg) {
  if (!msg || !msg.requestId) return;
  const pending = pendingTokenVerifyRequests.get(msg.requestId);
  if (!pending) return;
  pendingTokenVerifyRequests.delete(msg.requestId);
  if (pending.fallbackTimer) clearTimeout(pending.fallbackTimer);
  const { commentId, silent } = pending;
  state.tokenVerifyingIds.delete(commentId);

  const total = Math.max(0, Math.round(Number(msg.total || 0)));
  const matched = Math.max(0, Math.min(total, Math.round(Number(msg.matched || 0))));
  const status = total === 0 ? 'not_measured' : matched === total ? 'matched' : matched > 0 ? 'partial' : 'unmatched';
  let label = total === 0 ? '0/0 not measured' : `${matched}/${total} matched`;
  const verificationPayload = {
    matched,
    total,
    label,
    status,
    details: Array.isArray(msg.details) ? msg.details : [],
    route: String(msg.route || state.currentIframeRoute || ''),
    verifiedAt: new Date().toISOString(),
  };

  const cmt = state.comments.find((c) => c.id === commentId);
  if (cmt && cmt.tokenDiff) {
    cmt.tokenDiff.verification = verificationPayload;
  }
  try {
    const res = await apiFetch(`api/comments/${encodeURIComponent(commentId)}/verify-token-diff`, {
      method: 'POST',
      body: JSON.stringify(verificationPayload),
    });
    if (res?.comment) {
      const idx = state.comments.findIndex((c) => c.id === commentId);
      if (idx >= 0) state.comments[idx] = res.comment;
    }
    if (res?.verification?.label) {
      label = res.verification.label;
    }
  } catch {
    // Gracefully keep local verification seal if backend endpoint is still initializing
  }
  render(true);
  if (!silent && cmt) {
    toast(`${getCommentUid(cmt)} · ${label}`);
  }
}

export function verifyTokenDiffComment(comment, { silent = false } = {}) {
  if (!state.tokenLabEnabled) return;
  if (!comment || !comment.tokenDiff || !Array.isArray(comment.tokenDiff.changes) || comment.tokenDiff.changes.length === 0) {
    return;
  }
  const iframe = $('live-iframe');
  if (!iframe) {
    if (!silent) toast('Open the live screen to verify after HMR');
    return;
  }
  const requestId = `trv_${Date.now()}_${++tokenVerifySeq}`;
  const expectations = comment.tokenDiff.changes.map((ch) => ({
    id: ch.id,
    scope: ch.scope,
    category: ch.category,
    tokenName: ch.tokenName || '',
    property: ch.property || '',
    selector: ch.selector || '',
    selectors: Array.isArray(ch.affectedSelectors) && ch.affectedSelectors.length ? ch.affectedSelectors : ch.selectors || [],
    expected: ch.after,
    before: ch.before,
  }));

  state.tokenVerifyingIds.add(comment.id);
  render(true);

  const fallbackTimer = setTimeout(() => {
    if (!pendingTokenVerifyRequests.has(requestId)) return;
    try {
      const result = runFallbackVerifyInDoc(iframe.contentDocument, requestId, expectations);
      if (result) {
        handleTokenVerifyResult(result);
        return;
      }
    } catch {
      // ignore cross-origin
    }
    pendingTokenVerifyRequests.delete(requestId);
    state.tokenVerifyingIds.delete(comment.id);
    render(true);
    if (!silent) toast('Live app did not respond to verification request');
  }, 420);

  pendingTokenVerifyRequests.set(requestId, { commentId: comment.id, silent, fallbackTimer });
  postToLiveIframe({ type: 'thinrule:token-verify-request', requestId, expectations }, iframe);
}

export function autoVerifyScreenTokenDiffsAfterLoad() {
  if (!state.tokenLabEnabled) return;
  if (state.level !== 'inbox' || !state.activeScreenId) return;
  const screenComments = getLiveCommentsFor(state.activeScreenId).filter(
    (c) =>
      c &&
      c.tokenDiff &&
      Array.isArray(c.tokenDiff.changes) &&
      c.tokenDiff.changes.length > 0 &&
      !c.tokenDiff.verification &&
      getCommentStatus(c) !== 'resolved' &&
      !state.tokenVerifyingIds.has(c.id)
  );
  if (screenComments.length === 0) return;
  const prioritized =
    screenComments.find((c) => c.id === state.activeCommentId) || screenComments[screenComments.length - 1];
  if (!prioritized) return;
  const createdSeq = tokenDiffCreatedLoadSeq.get(prioritized.id);
  if (createdSeq !== undefined && frameSession.iframeLoadSeq <= createdSeq) return;
  tokenDiffCreatedLoadSeq.set(prioritized.id, frameSession.iframeLoadSeq);
  verifyTokenDiffComment(prioritized, { silent: false });
}
