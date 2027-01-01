import { $, postToLiveIframe } from '../core/dom.js';
import { state } from '../core/store.js';
import { getCurrentLiveAppRoute } from '../navigation/live-route.js';
import { normalizeAppRoute } from '../navigation/routes.js';
import { getScreen, resolveScreenId } from '../navigation/screens.js';
import { getCommentStatus } from '../utils/status.js';
import { activeInlineTextEdit } from './active.js';
import { ensureIframeTextEditStyle } from './mode.js';
import { findPrimaryDirectTextNode, restoreElementDraftText, setElementDraftText } from './targets.js';

let lastIframeTextEditObserver = null;
let lastIframeTextEditDebounce = null;

export function syncLiveIframeTextEdits(iframeArg = null, docArg = null, scArg = null) {
  const iframe = iframeArg || $('live-iframe');
  if (!iframe || state.level !== 'inbox') return;
  const sc = scArg || getScreen(state.activeScreenId);
  if (!sc) return;

  const curRoute = getCurrentLiveAppRoute(sc) || '';
  const activeEdits = (state.comments || []).filter((c) => {
    if (!c || !c.textEdit || c.bucket === 'claude-archive') return false;
    if (getCommentStatus(c) === 'resolved') return false;
    const scope = String(c.textEdit.scope || 'this_element');
    const isCrossScreen = scope === 'product_wide' || scope === 'component';
    if (!isCrossScreen && resolveScreenId(c.screenId) !== sc.id) return false;
    if (!isCrossScreen && c.appRoute && curRoute && normalizeAppRoute(c.appRoute) !== normalizeAppRoute(curRoute)) return false;
    return true;
  });

  let doc = docArg;
  if (!doc) {
    try {
      doc = iframe.contentDocument;
    } catch {
      doc = null;
    }
  }
  if (!doc || !doc.body) {
    postToLiveIframe(
      {
        type: 'thinrule:sync-text-edits',
        edits: activeEdits.map((c) => ({
          id: c.id,
          before: c.textEdit.before,
          after: c.textEdit.after,
          scope: c.textEdit.scope || 'this_element',
          selector: c.textEdit.selector || c.domAnchor?.selector || '',
          tag: c.textEdit.tag || '',
          isPlaceholder: Boolean(c.textEdit.isPlaceholder),
        })),
      },
      iframe
    );
    return;
  }
  ensureIframeTextEditStyle(doc);

  const normTxt = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const activeEditingEl = activeInlineTextEdit?.el || null;
  const activeIds = new Set(activeEdits.map((c) => c.id));

  for (const patched of Array.from(doc.querySelectorAll('[data-tr-text-edited="1"]'))) {
    if (patched === activeEditingEl) continue;
    const cid = patched.dataset.trEditCommentId || '';
    if (!cid || !activeIds.has(cid)) {
      restoreElementDraftText(patched);
    }
  }

  for (const c of activeEdits) {
    const te = c.textEdit;
    const beforeNorm = normTxt(te.before);
    const afterVal = String(te.after || '');
    if (!beforeNorm || !afterVal) continue;

    let matchedPrimary = null;
    const sel = te.selector || c.domAnchor?.selector || '';
    if (sel) {
      try {
        const candidates = Array.from(doc.querySelectorAll(sel));
        matchedPrimary =
          candidates.find((el) => {
            if (el === activeEditingEl) return false;
            if (el.dataset.trEditCommentId === c.id) return true;
            const cur = te.isPlaceholder
              ? normTxt(el.dataset.trOrigPlaceholder ?? el.getAttribute('placeholder'))
              : normTxt(el.dataset.trOrigText ?? (findPrimaryDirectTextNode(el)?.nodeValue || el.textContent));
            return cur === beforeNorm;
          }) || null;
      } catch {
        // ignore invalid selector
      }
    }

    if (!matchedPrimary) {
      const poolSel = te.isPlaceholder
        ? 'input[placeholder], textarea[placeholder]'
        : te.tag && /^[a-z0-9-]+$/i.test(te.tag)
          ? te.tag
          : 'button, a, h1, h2, h3, h4, th, td, label, span, p, li, [role="tab"], [role="button"]';
      const pool = Array.from(doc.querySelectorAll(poolSel));
      matchedPrimary =
        pool.find((el) => {
          if (el === activeEditingEl) return false;
          const cur = te.isPlaceholder
            ? normTxt(el.dataset.trOrigPlaceholder ?? el.getAttribute('placeholder'))
            : normTxt(el.dataset.trOrigText ?? (findPrimaryDirectTextNode(el)?.nodeValue || (el.children.length === 0 ? el.textContent : '')));
          return cur === beforeNorm;
        }) || null;
    }

    if (matchedPrimary && matchedPrimary !== activeEditingEl) {
      setElementDraftText(matchedPrimary, afterVal, {
        commentId: c.id,
        origText: te.before,
        isPlaceholder: Boolean(te.isPlaceholder),
      });
    }

    if (te.scope === 'product_wide') {
      const allSel = te.isPlaceholder
        ? 'input[placeholder], textarea[placeholder]'
        : 'button, a, h1, h2, h3, h4, th, td, label, span, p, li, [role="tab"], [role="button"]';
      for (const el of Array.from(doc.querySelectorAll(allSel))) {
        if (el === activeEditingEl || el === matchedPrimary) continue;
        const cur = te.isPlaceholder
          ? normTxt(el.dataset.trOrigPlaceholder ?? el.getAttribute('placeholder'))
          : normTxt(el.dataset.trOrigText ?? (findPrimaryDirectTextNode(el)?.nodeValue || (el.children.length === 0 ? el.textContent : '')));
        if (cur === beforeNorm) {
          setElementDraftText(el, afterVal, {
            commentId: c.id,
            origText: te.before,
            isPlaceholder: Boolean(te.isPlaceholder),
          });
        }
      }
    }
  }

  if (lastIframeTextEditObserver && lastIframeTextEditObserver._doc !== doc) {
    try {
      lastIframeTextEditObserver.disconnect();
    } catch {}
    lastIframeTextEditObserver = null;
  }
  if (activeEdits.length > 0 && !lastIframeTextEditObserver && typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(() => {
      if (activeInlineTextEdit) return;
      clearTimeout(lastIframeTextEditDebounce);
      lastIframeTextEditDebounce = setTimeout(() => {
        if (!activeInlineTextEdit) syncLiveIframeTextEdits();
      }, 140);
    });
    obs._doc = doc;
    obs.observe(doc.body, { childList: true, subtree: true });
    lastIframeTextEditObserver = obs;
  } else if (activeEdits.length === 0 && lastIframeTextEditObserver) {
    try {
      lastIframeTextEditObserver.disconnect();
    } catch {}
    lastIframeTextEditObserver = null;
  }
}
