/**
 * Thinrule Free - Deterministic G02 Rule (Clipped or Overlapped Interactive Controls).
 *
 * Zero runtime dependencies, zero LLM. Embedded into Free Lite Checks runner
 * alongside G01, T01, and T04 to catch:
 *   1. Self-clipped button / tab / role="button" labels (scrollWidth > clientWidth)
 *   2. Interactive controls clipped by non-scrollable overflow:hidden/clip ancestors
 *   3. Interactive controls overflowing the right edge of the viewport
 *   4. Sibling interactive controls colliding/overlapping on the same plane
 */

export const G02_LITE_RULE = Object.freeze({
  id: 'G02',
  group: 'Layout & Geometry',
  title: 'Clipped or Overlapped Controls',
  description: 'Detects interactive buttons, tabs, or inputs that are clipped by their box, ancestor, viewport edge, or overlapped by a sibling control.',
});

export function buildLiteG02Snippet() {
  return `
    // Rule 2: G02 - Clipped or overlapped interactive controls
    const isScrollableX = (node) => {
      const st = window.getComputedStyle(node);
      return (st.overflowX === 'auto' || st.overflowX === 'scroll') && node.scrollWidth > node.clientWidth + 2;
    };
    const isScrollableY = (node) => {
      const st = window.getComputedStyle(node);
      return (st.overflowY === 'auto' || st.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 2;
    };

    const g02Controls = Array.from(
      document.querySelectorAll('button, [role="button"], [role="tab"], input:not([type="hidden"]), select')
    ).slice(0, 140);
    const g02Visible = [];

    for (const ctrl of g02Controls) {
      if (!isVisible(ctrl)) continue;
      const r = ctrl.getBoundingClientRect();
      if (r.width < 12 || r.height < 12) continue;
      if (r.top > (window.innerHeight || 0) || r.bottom < 0 || r.right <= 2 || r.left >= vw - 2) continue;
      if (ctrl.classList.contains('sr-only') || ctrl.getAttribute('aria-hidden') === 'true') continue;
      const st = window.getComputedStyle(ctrl);
      const tag = ctrl.tagName.toLowerCase();
      const ctrlText = (ctrl.innerText || ctrl.value || ctrl.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim();
      g02Visible.push({ el: ctrl, r, text: ctrlText });

      let flagged = false;

      // 2a. Self-clipped button/tab text (e.g. narrow max-width + overflow:hidden cutting 255px label to 125px)
      if (tag !== 'input' && tag !== 'select' && ctrlText.length >= 4) {
        const selfClipsX = st.overflowX === 'hidden' || st.overflowX === 'clip';
        const visiblePx = Math.round(ctrl.clientWidth);
        const fullPx = Math.round(ctrl.scrollWidth);
        const clippedPx = fullPx - visiblePx;
        if (selfClipsX && visiblePx >= 24 && clippedPx > 6 && !ctrl.closest('table, [role="table"], code, pre')) {
          findings.push({
            ruleId: 'G02',
            severity: 'error',
            selector: shortSelector(ctrl),
            text: ctrlText.slice(0, 90),
            visiblePx,
            fullPx,
            clippedPx,
            message: 'Interactive control "' + ctrlText.slice(0, 60) + '" is clipped (' + visiblePx + '/' + fullPx + 'px visible, -' + clippedPx + 'px cut off).',
          });
          flagged = true;
        }
      }

      // 2b. Ancestor overflow:hidden/clip clipping
      let cur = ctrl.parentElement;
      let insideScrollX = false;
      let insideScrollY = false;
      let flaggedClipY = false;
      while (cur && cur !== document.documentElement) {
        if (isScrollableX(cur)) insideScrollX = true;
        if (isScrollableY(cur)) insideScrollY = true;
        const pst = window.getComputedStyle(cur);
        const pr = cur.getBoundingClientRect();
        if (!insideScrollX && !flagged && (pst.overflowX === 'hidden' || pst.overflowX === 'clip')) {
          if (pr.width > 40 && (r.right > pr.right + 4 || r.left < pr.left - 4)) {
            const cutX = Math.round(Math.max(r.right - pr.right, pr.left - r.left));
            const fullPx = Math.round(r.width);
            const visiblePx = Math.max(0, fullPx - cutX);
            findings.push({
              ruleId: 'G02',
              severity: 'error',
              selector: shortSelector(ctrl),
              text: ctrlText.slice(0, 90),
              visiblePx,
              fullPx,
              clippedPx: cutX,
              message: 'Interactive control clipped horizontally by parent (' + visiblePx + '/' + fullPx + 'px visible, -' + cutX + 'px cut off).',
            });
            flagged = true;
          }
        }
        if (!insideScrollY && !flaggedClipY && (pst.overflowY === 'hidden' || pst.overflowY === 'clip')) {
          if (pr.height > 18 && cur.getAttribute('data-state') !== 'closed' && cur.getAttribute('aria-hidden') !== 'true') {
            if (r.bottom > pr.bottom + 6 || r.top < pr.top - 6) {
              const cutY = Math.round(Math.max(r.bottom - pr.bottom, pr.top - r.top));
              findings.push({
                ruleId: 'G02',
                severity: 'error',
                selector: shortSelector(ctrl),
                text: ctrlText.slice(0, 90),
                clippedPx: cutY,
                message: 'Interactive control clipped vertically by parent (-' + cutY + 'px cut off).',
              });
              flaggedClipY = true;
            }
          }
        }
        if (flagged && flaggedClipY) break;
        cur = cur.parentElement;
      }

      // 2c. Viewport right-edge overflow
      if (!flagged && !insideScrollX && vw > 0 && r.right > vw + 4 && r.left < vw - 4) {
        const cutX = Math.round(r.right - vw);
        const fullPx = Math.round(r.width);
        const visiblePx = Math.max(0, fullPx - cutX);
        findings.push({
          ruleId: 'G02',
          severity: 'error',
          selector: shortSelector(ctrl),
          text: ctrlText.slice(0, 90),
          visiblePx,
          fullPx,
          clippedPx: cutX,
          message: 'Interactive control overflows viewport right edge (' + visiblePx + '/' + fullPx + 'px visible, +' + cutX + 'px overflow).',
        });
      }
    }

    // 2d. Sibling interactive control overlap
    const seenPairs = new Set();
    for (let i = 0; i < g02Visible.length && seenPairs.size < 8; i += 1) {
      const a = g02Visible[i];
      for (let j = i + 1; j < g02Visible.length; j += 1) {
        const b = g02Visible[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (ox >= 6 && oy >= 6) {
          const area = ox * oy;
          const minArea = Math.max(1, Math.min(a.r.width * a.r.height, b.r.width * b.r.height));
          if (area / minArea >= 0.15) {
            const key = shortSelector(a.el) + '|' + shortSelector(b.el);
            if (!seenPairs.has(key)) {
              seenPairs.add(key);
              findings.push({
                ruleId: 'G02',
                severity: 'error',
                selector: shortSelector(a.el),
                text: (a.text || b.text || '').slice(0, 90),
                message: 'Interactive controls overlap: ' + shortSelector(a.el) + ' collides with ' + shortSelector(b.el) + ' (' + Math.round(ox) + 'x' + Math.round(oy) + 'px).',
              });
            }
          }
        }
      }
    }
  `;
}
