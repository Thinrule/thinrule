export function formatDomTargetLabel(target) {
  if (!target) return null;
  const reviewKey = target.getAttribute?.('data-review-key') || '';
  const slot = target.getAttribute?.('data-slot') || '';
  const aria = target.getAttribute?.('aria-label') || '';
  const txt = (target.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const tag = target.tagName.toLowerCase();
  if (reviewKey) return `${reviewKey}${txt ? ` · ${txt}` : ''}`;
  if (tag === 'button' || tag === 'a' || tag === 'input' || target.getAttribute?.('role') === 'tab') {
    const label = txt || aria;
    return label ? `<${tag}> "${label}"` : `<${tag}>`;
  }
  if (slot && slot !== 'sidebar-inset' && slot !== 'sidebar-wrapper') {
    return `${slot}${txt ? ` · ${txt}` : ''}`;
  }
  if (aria) return `<${tag}> "${aria}"`;
  if (txt) return `<${tag}> "${txt}"`;
  return `<${tag}>`;
}

export function resolveSemanticDomTarget(el) {
  if (!el) return null;
  const primary = el.closest?.('[data-review-key], button, a, input, select, textarea, [role="tab"], [role="button"], [role="menuitem"]');
  if (primary) return primary;
  const secondary = el.closest?.('th, td, tr, h1, h2, h3, label, [role="alert"]');
  if (secondary) return secondary;
  const slotEl = el.closest?.('[data-slot]:not([data-slot="sidebar-inset"]):not([data-slot="sidebar-wrapper"])');
  if (slotEl) return slotEl;
  return el;
}

export function buildDomAnchorForElement(doc, el, midX, midY) {
  if (!doc || !el || el.nodeType !== 1) return null;
  const cleanText = (node, maxLen = 100) =>
    String(node?.textContent || node?.getAttribute?.('placeholder') || node?.getAttribute?.('aria-label') || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  const escAttr = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const stableAttrs = [
    'data-review-key',
    'data-row-id',
    'data-item-id',
    'data-record-id',
    'data-tour',
    'data-testid',
    'name',
  ];
  let selector = '';
  for (const attr of stableAttrs) {
    const val = el.getAttribute?.(attr);
    if (val) {
      selector = `[${attr}="${escAttr(val)}"]`;
      break;
    }
  }
  if (!selector && el.id && !/^radix-|^:r/.test(el.id)) {
    selector = `#${CSS.escape ? CSS.escape(el.id) : el.id}`;
  }
    if (!selector) {
      const row = el.closest?.('[data-row-id],[data-item-id],[data-record-id],tr,[role="row"]');
      const tag = el.tagName.toLowerCase();
      const role = el.getAttribute?.('role');
      const slot = el.getAttribute?.('data-slot');
      const rowAttr = stableAttrs.find((a) => row?.getAttribute?.(a));
      const prefix = row && rowAttr ? `[${rowAttr}="${escAttr(row.getAttribute(rowAttr))}"] ` : '';
      const rawCls = typeof el.className === 'string' ? el.className : '';
      const clsParts = rawCls
        .split(/\s+/)
        .filter((c) => c && /^[a-zA-Z_-][\w-]{1,40}$/.test(c) && !/^(active|selected|open|hover|focus|hidden|is-)/.test(c))
        .slice(0, 2)
        .map((c) => `.${CSS.escape ? CSS.escape(c) : c}`)
        .join('');
      selector = `${prefix}${tag}${slot ? `[data-slot="${escAttr(slot)}"]` : role ? `[role="${escAttr(role)}"]` : clsParts}`;
    }
  const rowEl = el.closest?.('[data-row-id],[data-item-id],[data-record-id],tr,[role="row"],li');
  const r = el.getBoundingClientRect();
  const relX = r.width > 0 ? Math.max(0, Math.min(1, (midX - r.left) / r.width)) : 0.5;
  const relY = r.height > 0 ? Math.max(0, Math.min(1, (midY - r.top) / r.height)) : 0.5;
  return {
    selector: selector.slice(0, 240),
    text: cleanText(el, 110),
    rowText: rowEl ? cleanText(rowEl, 110) : '',
    tag: el.tagName.toLowerCase(),
    role: el.getAttribute?.('role') || '',
    relX: Math.round(relX * 1000) / 1000,
    relY: Math.round(relY * 1000) / 1000,
  };
}

export function resolveDomAnchorElement(doc, comment) {
  if (!doc || !comment) return { el: null, drifted: false };
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const isVisible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = doc.defaultView?.getComputedStyle(el);
    return !(cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0'));
  };

  const a = comment.domAnchor;
  if (a && (a.selector || a.text || a.rowText)) {
    const wantText = norm(a.text);
    const wantRow = norm(a.rowText);
    if (a.selector) {
      const isGenericContainer = /^(div|section|main|article|body)$/i.test(String(a.selector).trim());
      const vw = doc.defaultView?.innerWidth || 1440;
      const vh = doc.defaultView?.innerHeight || 900;
      const isNotOversizedWrapper = (el) => {
        if (!isGenericContainer) return true;
        const r = el.getBoundingClientRect();
        return !(r.width >= vw * 0.65 && r.height >= vh * 0.55);
      };
      if (comment.textEdit && comment.id) {
        const directPatched = Array.from(doc.querySelectorAll('[data-tr-edit-comment-id]')).find(
          (el) => el.dataset.trEditCommentId === comment.id && isVisible(el)
        );
        if (directPatched) return { el: directPatched, drifted: false };
      }
      try {
        const matches = Array.from(doc.querySelectorAll(a.selector)).filter((el) => isVisible(el) && isNotOversizedWrapper(el));
        if (matches.length === 1) return { el: matches[0], drifted: false };
        if (matches.length > 1) {
          // Sort innermost / smallest area first so an ancestor wrapper never steals a child's text match
          const bySmallest = matches.slice().sort((x, y) => {
            const rx = x.getBoundingClientRect();
            const ry = y.getBoundingClientRect();
            return rx.width * rx.height - ry.width * ry.height;
          });
          if (wantText) {
            const exactFull = bySmallest.find(
              (m) =>
                norm(m.textContent || m.getAttribute('placeholder')) === wantText ||
                norm(m.dataset?.trOrigText || m.dataset?.trOrigPlaceholder) === wantText
            );
            if (exactFull) return { el: exactFull, drifted: false };
            const exactInc = bySmallest.find(
              (m) =>
                norm(m.textContent || m.getAttribute('placeholder')).includes(wantText) ||
                norm(m.dataset?.trOrigText || m.dataset?.trOrigPlaceholder).includes(wantText)
            );
            if (exactInc) return { el: exactInc, drifted: false };
          }
          if (wantRow) {
            const byRow = bySmallest.find((m) => {
              const row = m.closest('[data-row-id],[data-item-id],[data-record-id],tr,[role="row"],li');
              return row && norm(row.textContent).includes(wantRow.slice(0, 36));
            });
            if (byRow) return { el: byRow, drifted: false };
          }
          if (!isGenericContainer) return { el: bySmallest[0], drifted: false };
        }
      } catch {
        // invalid selector fallback to text search
      }
    }
    if (wantText && wantText.length >= 3) {
      const pool = Array.from(
        doc.querySelectorAll('button, a, input, [role="tab"], [role="button"], [data-slot], h1, h2, h3, span, td, li')
      ).filter(isVisible);
      const hit = pool.find((el) => {
        const t = norm(el.dataset?.trOrigText || el.dataset?.trOrigPlaceholder || el.textContent || el.getAttribute('placeholder') || el.getAttribute('aria-label'));
        return t === wantText || (wantText.length >= 6 && t.includes(wantText));
      });
      if (hit) return { el: hit, drifted: false };
    }
    return { el: null, drifted: true };
  }

  // Legacy coordinate-only pins: smart soft-reanchor when componentKey has a quoted label or known status token
  const key = String(comment.componentKey || '');
  const quoted = key.match(/"([^"]{3,48})"/);
  const token = quoted ? quoted[1] : /not delivered/i.test(comment.text || '') ? 'Not delivered' : '';
  if (token) {
    const needle = norm(token);
    const pool = Array.from(
      doc.querySelectorAll('input[placeholder], button, [role="tab"], [data-status], span, a, h1, h2')
    ).filter(isVisible);
    const hits = pool.filter((el) => {
      const t = norm(el.textContent || el.getAttribute('placeholder') || '');
      return t === needle || (needle.length >= 8 && t.includes(needle) && t.length <= needle.length + 24);
    });
    if (hits.length === 1) return { el: hits[0], drifted: false };
  }
  return { el: null, drifted: false };
}

export function isReadableComponentName(name) {
  const s = String(name || '').trim();
  return s.length >= 3 && /^[A-Z][A-Za-z0-9_]{2,}$/.test(s) && !/^[A-Z][a-z]?\d+$/.test(s);
}

export function filterReadableComponents(list) {
  return Array.isArray(list) ? list.filter(isReadableComponentName) : [];
}
