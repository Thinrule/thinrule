import { $, esc, hasSameOriginIframeDoc } from '../core/dom.js';
import { state } from '../core/store.js';
import { getCommentAppRoute, getCurrentLiveAppRoute } from '../navigation/live-route.js';
import { getScreen, resolveScreenId } from '../navigation/screens.js';
import { isViewStateActiveInIframe } from '../navigation/view-state.js';

function getCommentExpectedViewport(c) {
  const w = Number(c?.viewportW ?? c?.viewport?.width ?? c?.viewport?.w ?? 0);
  const h = Number(c?.viewportH ?? c?.viewport?.height ?? c?.viewport?.h ?? 0);
  const preset = String(c?.viewportPreset || c?.viewport?.preset || '').trim().toLowerCase();
  if (Number.isFinite(w) && w >= 320 && w <= 3840) {
    return { width: Math.round(w), height: Number.isFinite(h) && h >= 240 ? Math.round(h) : null, preset: preset || null };
  }
  if (preset === 'mobile') return { width: 390, height: 844, preset: 'mobile' };
  if (preset === 'ipad') return { width: 768, height: 1024, preset: 'ipad' };
  return null;
}

function parseComponentKeyTarget(rawKey) {
  const s = String(rawKey || '').trim();
  if (!s) return { tag: '', text: '' };
  const tagMatch = s.match(/<([a-z][a-z0-9-]*)>/i);
  const quoteMatch = s.match(/"([^"]{2,120})"/);
  return {
    tag: tagMatch ? tagMatch[1].toLowerCase() : '',
    text: quoteMatch ? quoteMatch[1].replace(/\s+/g, ' ').trim() : '',
  };
}

function findAnchoredControlInDoc(doc, c) {
  if (!doc) return null;
  const sel = String(c?.domAnchor?.selector || c?.pinDiagnostics?.element?.selector || '').trim();
  if (sel) {
    try {
      const match = doc.querySelector(sel);
      if (match) return match;
    } catch {
      // ignore invalid selector
    }
  }
  const parsedKey = parseComponentKeyTarget(c?.componentKey);
  const wantText = String(c?.domAnchor?.text || c?.pinDiagnostics?.element?.text || parsedKey.text || '').replace(/\s+/g, ' ').trim();
  const wantTag = String(c?.domAnchor?.tag || c?.pinDiagnostics?.element?.tag || parsedKey.tag || '').toLowerCase();
  const candidates = Array.from(doc.querySelectorAll('button, [role="button"], [role="tab"], a, input:not([type="hidden"]), select'));
  if (wantText) {
    const exact = candidates.filter((el) => {
      if (wantTag && el.tagName.toLowerCase() !== wantTag) return false;
      const t = String(el.innerText || el.textContent || el.value || '').replace(/\s+/g, ' ').trim();
      return t === wantText || t.includes(wantText);
    });
    if (exact.length === 1) return exact[0];
  }
  if (Number.isFinite(Number(c?.pinX)) && Number.isFinite(Number(c?.pinY)) && typeof doc.elementFromPoint === 'function') {
    const vw = doc.documentElement?.clientWidth || doc.defaultView?.innerWidth || 0;
    const vh = doc.defaultView?.innerHeight || 0;
    if (vw > 0 && vh > 0) {
      const px = Math.round((Number(c.pinX) / 100) * vw);
      const py = Math.round((Number(c.pinY) / 100) * vh);
      const hit = doc.elementFromPoint(px, py)?.closest?.('button, [role="button"], [role="tab"], input:not([type="hidden"]), select');
      if (hit) return hit;
    }
  }
  if (wantTag) {
    const byTag = candidates.filter((el) => el.tagName.toLowerCase() === wantTag);
    if (byTag.length === 1) return byTag[0];
  }
  if (candidates.length === 1) return candidates[0];
  return null;
}

export function measureElementClipping(doc, el) {
  if (!doc || !el || !doc.defaultView) return null;
  const win = doc.defaultView;
  const st = win.getComputedStyle(el);
  if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 8 || r.height < 8) return null;

  const selfClipsX = st.overflowX === 'hidden' || st.overflowX === 'clip';
  const clientW = Math.round(el.clientWidth);
  const scrollW = Math.round(el.scrollWidth);
  if (selfClipsX && clientW >= 20 && scrollW > clientW + 4) {
    return { clipped: true, visiblePx: clientW, fullPx: scrollW, reason: 'self_overflow_x' };
  }

  let cur = el.parentElement;
  while (cur && cur !== doc.documentElement) {
    const pst = win.getComputedStyle(cur);
    if ((pst.overflowX === 'auto' || pst.overflowX === 'scroll') && cur.scrollWidth > cur.clientWidth + 2) {
      return { clipped: false, visiblePx: Math.round(r.width), fullPx: Math.round(r.width) };
    }
    if (pst.overflowX === 'hidden' || pst.overflowX === 'clip') {
      const pr = cur.getBoundingClientRect();
      if (pr.width > 32 && (r.right > pr.right + 4 || r.left < pr.left - 4)) {
        const cut = Math.round(Math.max(r.right - pr.right, pr.left - r.left));
        const fullPx = Math.round(r.width);
        return { clipped: true, visiblePx: Math.max(0, fullPx - cut), fullPx, reason: 'parent_overflow_x' };
      }
    }
    cur = cur.parentElement;
  }

  const vw = doc.documentElement.clientWidth || win.innerWidth || 0;
  if (vw > 0 && r.right > vw + 4 && r.left < vw - 4) {
    const cut = Math.round(r.right - vw);
    const fullPx = Math.round(r.width);
    return { clipped: true, visiblePx: Math.max(0, fullPx - cut), fullPx, reason: 'viewport_overflow_x' };
  }
  return { clipped: false, visiblePx: Math.round(r.width), fullPx: Math.round(r.width) };
}

export function inspectThreadAcceptReadiness(c) {
  if (!c || typeof document === 'undefined') return { ok: true, warnings: [], expectedViewport: null };
  const warnings = [];
  const expectedViewport = getCommentExpectedViewport(c);
  const canonicalSid = resolveScreenId(c.screenId);
  const activeSid = resolveScreenId(state.activeScreenId);
  const sc = getScreen(canonicalSid);
  const iframe = $('live-iframe');

  if (state.level === 'inbox' && canonicalSid && activeSid && canonicalSid !== activeSid) {
    const targetTitle = sc?.title || canonicalSid;
    warnings.push({
      kind: 'screen_mismatch',
      summary: `Pin belongs to ${targetTitle}, not the currently open screen`,
    });
  }

  if (iframe && hasSameOriginIframeDoc(iframe)) {
    try {
      const win = iframe.contentWindow;
      const doc = iframe.contentDocument;
      const liveW = Math.round(win?.innerWidth || iframe.offsetWidth || 0);
      if (expectedViewport && liveW > 0 && Math.abs(liveW - expectedViewport.width) > 20) {
        warnings.push({
          kind: 'viewport_mismatch',
          summary: `Recorded at ${expectedViewport.width}px, currently viewing ${liveW}px`,
        });
      }
      const expRoute = sc ? getCommentAppRoute(c, sc) : '';
      const curRoute = sc ? getCurrentLiveAppRoute(sc) : '';
      if (expRoute && curRoute && expRoute.split('?')[0] !== curRoute.split('?')[0]) {
        warnings.push({
          kind: 'route_mismatch',
          summary: `Recorded on ${expRoute.split('?')[0]}, currently viewing ${curRoute.split('?')[0]}`,
        });
      }
      if (c.appViewState && !isViewStateActiveInIframe(c.appViewState)) {
        warnings.push({
          kind: 'state_mismatch',
          summary: 'Original page state or toggle is not currently active',
        });
      }
      if (warnings.length === 0) {
        const targetEl = findAnchoredControlInDoc(doc, c);
        const clip = targetEl ? measureElementClipping(doc, targetEl) : null;
        if (clip?.clipped) {
          warnings.push({
            kind: 'element_clipped',
            visiblePx: clip.visiblePx,
            fullPx: clip.fullPx,
            summary: `Element is still clipped (${clip.visiblePx}/${clip.fullPx}px)`,
          });
        }
      }
    } catch {
      // cross-origin iframe cannot be synchronously measured
    }
  }

  return { ok: warnings.length === 0, warnings, expectedViewport };
}

function ensureAcceptGuardDialog() {
  let dlg = document.getElementById('tr-accept-guard-dialog');
  if (dlg) return dlg;
  dlg = document.createElement('dialog');
  dlg.id = 'tr-accept-guard-dialog';
  dlg.className = 'vp-dialog tr-accept-guard-dialog';
  dlg.setAttribute('closedby', 'any');
  dlg.setAttribute('aria-labelledby', 'tr-accept-guard-title');
  document.body.appendChild(dlg);
  return dlg;
}

export function confirmAcceptWithGuard(c, readiness) {
  if (typeof document === 'undefined' || !readiness || readiness.ok) {
    return Promise.resolve('accept');
  }
  const dlg = ensureAcceptGuardDialog();
  const primary = readiness.warnings[0];
  const heading =
    primary?.kind === 'element_clipped'
      ? `Element is still clipped (${primary.visiblePx}/${primary.fullPx}px) - accept anyway?`
      : primary?.kind === 'viewport_mismatch'
        ? `${primary.summary} - accept anyway?`
        : 'Fix not verified in current view - accept anyway?';
  const canSwitchVp = Boolean(
    readiness.expectedViewport && readiness.warnings.some((w) => w.kind === 'viewport_mismatch')
  );
  const vpLabel = readiness.expectedViewport
    ? `${readiness.expectedViewport.width}${readiness.expectedViewport.height ? `x${readiness.expectedViewport.height}` : 'px'}`
    : '';

  dlg.innerHTML = `
    <div class="vp-dialog-head">
      <div class="vp-dialog-title-wrap">
        <h2 id="tr-accept-guard-title" class="vp-dialog-title">${esc(heading)}</h2>
        <p class="vp-dialog-subtitle">Live check found an unverified condition on ${esc(c?.uid || 'this thread')}. You can still close it manually.</p>
      </div>
    </div>
    <div class="vp-dialog-body">
      <ul class="tr-accept-guard-list">
        ${readiness.warnings.map((w) => `<li>${esc(w.summary)}</li>`).join('')}
      </ul>
      <form method="dialog" class="tr-accept-guard-actions">
        <button type="submit" class="btn btn-primary" value="cancel" autofocus>Cancel</button>
        ${canSwitchVp ? `<button type="submit" class="btn" value="switch_viewport">Switch to ${esc(vpLabel)}</button>` : ''}
        <button type="submit" class="btn btn-ghost tr-accept-anyway-btn" value="accept_anyway">Accept anyway</button>
      </form>
    </div>
  `;

  return new Promise((resolve) => {
    const onClose = () => {
      const val = dlg.returnValue || 'cancel';
      dlg.returnValue = '';
      resolve(val);
    };
    dlg.addEventListener('close', onClose, { once: true });
    dlg.returnValue = '';
    if (typeof dlg.showModal === 'function') {
      dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
  });
}
