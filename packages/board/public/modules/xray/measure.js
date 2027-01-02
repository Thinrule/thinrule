const TARGET_SELECTOR = [
  'button', 'a', 'input', 'select', 'h1', 'h2', 'h3',
  'th', 'td', '[role="columnheader"]', '[role="cell"]',
  '[role="tablist"] > *', 'section', 'article', '.card', 'table',
].join(', ');

const TABLE_CELL_TAGS = new Set(['th', 'td']);
const TABLE_CELL_ROLES = new Set(['columnheader', 'cell']);
const CARD_TAGS = new Set(['article', 'section']);

const round1 = (val) => Math.round(Number(val || 0) * 10) / 10;
const parsePx = (val) => {
  const num = Number.parseFloat(String(val || '0'));
  return Number.isFinite(num) ? round1(num) : 0;
};
const readAttr = (el, name) => (typeof el?.getAttribute === 'function' ? String(el.getAttribute(name) || '') : '');
const vOverlap = (a, b) => Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
const hOverlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.x, b.x);

function normalizeText(el) {
  const raw = el?.textContent || readAttr(el, 'aria-label') || readAttr(el, 'placeholder') || '';
  return String(raw).replace(/\s+/g, ' ').trim().slice(0, 80);
}

function buildSelector(el, tag) {
  const id = typeof el?.id === 'string' ? el.id.trim() : '';
  if (id) return `${tag}#${id}`;
  const testId = readAttr(el, 'data-testid').trim();
  if (testId) return `${tag}[data-testid="${testId}"]`;
  const cls = typeof el?.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : [];
  return cls.length ? `${tag}.${cls.join('.')}` : tag;
}

function buildStableKey(el, role, selector, text, seen) {
  const explicit = (typeof el?.id === 'string' && el.id.trim()) || readAttr(el, 'data-testid').trim();
  const base = explicit ? selector : `${selector}|${role || '-'}|${text.toLowerCase().slice(0, 36)}`;
  const count = (seen.get(base) || 0) + 1;
  seen.set(base, count);
  return count === 1 ? base : `${base}#${count}`;
}

function computeMedian(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : round1((sorted[mid - 1] + sorted[mid]) / 2);
}

function findTableAncestor(el) {
  let cur = el?.parentElement || el?.parentNode || null;
  for (let hops = 0; cur && hops < 8; hops += 1) {
    if (String(cur.tagName || '').toLowerCase() === 'table') return cur;
    cur = cur.parentElement || cur.parentNode || null;
  }
  return null;
}

function scanPeerGaps(siblings, axis, out) {
  const isX = axis === 'x';
  const sorted = [...siblings].sort((a, b) =>
    isX ? a.rect.x - b.rect.x || a.rect.y - b.rect.y : a.rect.y - b.rect.y || a.rect.x - b.rect.x
  );
  const pairs = [];
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    for (let j = i + 1; j < sorted.length; j += 1) {
      const b = sorted[j];
      const crossOverlap = isX ? vOverlap(a.rect, b.rect) : hOverlap(a.rect, b.rect);
      const minCross = isX ? Math.min(a.rect.h, b.rect.h) : Math.min(a.rect.w, b.rect.w);
      if (crossOverlap <= minCross * 0.35) continue;
      const gap = round1(isX ? b.rect.x - a.rect.right : b.rect.y - a.rect.bottom);
      if (gap >= 0 && gap <= 160) {
        const midCross = isX
          ? round1((Math.max(a.rect.y, b.rect.y) + Math.min(a.rect.bottom, b.rect.bottom)) / 2)
          : round1((Math.max(a.rect.x, b.rect.x) + Math.min(a.rect.right, b.rect.right)) / 2);
        pairs.push({
          a, b, gap,
          x1: isX ? a.rect.right : midCross, y1: isX ? midCross : a.rect.bottom,
          x2: isX ? b.rect.x : midCross, y2: isX ? midCross : b.rect.y,
        });
      }
      break;
    }
  }
  if (!pairs.length) return;
  const med = computeMedian(pairs.map((p) => p.gap));
  for (const p of pairs) {
    const deltaPx = round1(p.gap - med);
    const anomaly = pairs.length >= 2 && Math.abs(deltaPx) >= 3;
    if (p.gap < 1 && !anomaly) continue;
    out.push({
      kind: 'gap', axis, px: Math.round(p.gap), medianPx: Math.round(med), deltaPx, anomaly,
      x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2, fromKey: p.a.key, toKey: p.b.key,
      label: anomaly ? `gap ${Math.round(p.gap)}px` : `${Math.round(p.gap)}px`,
    });
  }
}

function detectRulers(records) {
  const rulers = [];
  const byParent = new Map();
  for (const rec of records) {
    const { rect: r, padding: p, key } = rec.el;
    const padDelta = round1(p.left - p.right);
    if (Math.abs(padDelta) >= 4 && r.w >= 24) {
      const midY = round1(r.y + r.h / 2);
      const leftBigger = p.left >= p.right;
      rulers.push({
        kind: 'padding', axis: 'x', px: Math.round(Math.max(p.left, p.right)),
        leftPx: Math.round(p.left), rightPx: Math.round(p.right), deltaPx: Math.round(padDelta),
        anomaly: true, elementKey: key,
        x1: leftBigger ? r.x : round1(r.right - p.right), y1: midY,
        x2: leftBigger ? round1(r.x + p.left) : r.right, y2: midY,
        label: `pad ${Math.round(p.left)}/${Math.round(p.right)}px`,
      });
    }
    if (!rec.parent) continue;
    if (!byParent.has(rec.parent)) byParent.set(rec.parent, []);
    byParent.get(rec.parent).push(rec.el);
  }
  for (const siblings of byParent.values()) {
    if (siblings.length < 2) continue;
    scanPeerGaps(siblings, 'x', rulers);
    scanPeerGaps(siblings, 'y', rulers);
  }
  return rulers;
}

function chooseRailAnchorX(members) {
  const header = members.find((m) => m.tag === 'th' || m.role === 'columnheader');
  if (header) return header.rect.x;
  const counts = new Map();
  for (const m of members) counts.set(Math.round(m.rect.x), (counts.get(Math.round(m.rect.x)) || 0) + 1);
  let bestCount = 0;
  let bestAnchor = members[0].rect.x;
  for (const m of [...members].sort((a, b) => a.rect.y - b.rect.y)) {
    const c = counts.get(Math.round(m.rect.x)) || 0;
    if (c > bestCount) { bestCount = c; bestAnchor = m.rect.x; }
  }
  return bestAnchor;
}

function clusterRails(items, isTableRail, out) {
  const clusters = [];
  for (const el of [...items].sort((a, b) => a.rect.x - b.rect.x || a.rect.y - b.rect.y)) {
    const target = clusters.find((c) => {
      if (Math.abs(el.rect.x - c.seedX) > 18) return false;
      if (c.members.some((m) => vOverlap(m.rect, el.rect) > 4)) return false;
      if (!isTableRail) {
        if (Boolean(c.inNav) !== Boolean(el.inNav)) return false;
        const nearY = c.members.some((m) => Math.abs(el.rect.y - m.rect.bottom) <= 180 || Math.abs(m.rect.y - el.rect.bottom) <= 180);
        if (!nearY) return false;
      }
      return true;
    });
    if (target) target.members.push(el);
    else clusters.push({ seedX: el.rect.x, inNav: Boolean(el.inNav), members: [el] });
  }
  for (const cluster of clusters) {
    if (cluster.members.length < 2) continue;
    const anchorX = chooseRailAnchorX(cluster.members);
    let minY = Infinity;
    let maxBottom = -Infinity;
    let worstDx = 0;
    const driftedItems = [];
    for (const m of cluster.members) {
      if (m.rect.y < minY) minY = m.rect.y;
      if (m.rect.bottom > maxBottom) maxBottom = m.rect.bottom;
      const dx = round1(m.rect.x - anchorX);
      if (Math.abs(dx) >= 1.5 && Math.abs(dx) <= 18) {
        driftedItems.push({ key: m.key, x: m.rect.x, dx, driftPx: Math.round(dx) });
        if (Math.abs(dx) > Math.abs(worstDx)) worstDx = dx;
      }
    }
    const misaligned = driftedItems.length > 0;
    out.push({
      x: round1(anchorX), y1: round1(minY), y2: round1(maxBottom),
      aligned: !misaligned, misaligned, driftPx: misaligned ? Math.round(worstDx) : 0,
      count: cluster.members.length, isTableRail,
      keys: cluster.members.map((m) => m.key),
      driftedKeys: driftedItems.map((d) => d.key),
      driftedItems,
    });
  }
}

const FLEX_GRID_DISPLAY = new Set(['flex', 'inline-flex', 'grid', 'inline-grid']);
const SKIP_TAGS = new Set(['html', 'body', 'head', 'script', 'style', 'link', 'meta', 'noscript', 'svg', 'path']);

function collectMeasureNodes(doc, view, viewport, maxElements) {
  const picked = [];
  const seen = new Set();
  const addNode = (node) => {
    if (!node || seen.has(node) || picked.length >= maxElements) return;
    const tag = String(node.tagName || '').toLowerCase();
    if (!tag || SKIP_TAGS.has(tag) || typeof node.getBoundingClientRect !== 'function') return;
    const cs = typeof view?.getComputedStyle === 'function' ? view.getComputedStyle(node) : null;
    if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || Number.parseFloat(cs.opacity || '1') === 0)) return;
    const r = node.getBoundingClientRect();
    if (!r || r.width < 1 || r.height < 1) return;
    seen.add(node);
    picked.push({ node, cs, r, tag });
  };
  for (const node of Array.from(doc.querySelectorAll(TARGET_SELECTOR))) addNode(node);
  if (typeof view?.getComputedStyle === 'function' && picked.length < maxElements) {
    for (const box of Array.from(doc.querySelectorAll('main, [role="main"], header, section, article, div'))) {
      if (picked.length >= maxElements) break;
      const bcs = view.getComputedStyle(box);
      if (!bcs || !FLEX_GRID_DISPLAY.has(bcs.display) || bcs.display === 'none') continue;
      const kids = Array.from(box.children || []).filter((k) => {
        const kr = typeof k?.getBoundingClientRect === 'function' ? k.getBoundingClientRect() : null;
        return kr && kr.width >= 36 && kr.height >= 20 && !(kr.width >= viewport.w - 4 && kr.height >= viewport.h - 4);
      });
      if (kids.length >= 2 && kids.length <= 16) kids.forEach(addNode);
    }
  }
  return picked;
}

export function measureDocumentLayout(doc, win, { maxElements = 160, scrollOffset = { x: 0, y: 0 } } = {}) {
  const view = win || doc?.defaultView || null;
  const viewport = {
    w: Math.round(view?.innerWidth || doc?.documentElement?.clientWidth || 1440),
    h: Math.round(view?.innerHeight || doc?.documentElement?.clientHeight || 900),
  };
  if (!doc || typeof doc.querySelectorAll !== 'function') {
    return { viewport, elements: [], rulers: [], rails: [], capturedAt: new Date().toISOString() };
  }
  const ox = Number(scrollOffset?.x) || 0;
  const oy = Number(scrollOffset?.y) || 0;
  const seenKeys = new Map();
  const records = [];

  for (const { node, cs, r, tag } of collectMeasureNodes(doc, view, viewport, maxElements)) {
    const role = readAttr(node, 'role').toLowerCase();
    const text = normalizeText(node);
    const selector = buildSelector(node, tag);
    const key = buildStableKey(node, role, selector, text, seenKeys);
    const x = round1(r.left + ox);
    const y = round1(r.top + oy);
    const w = round1(r.width);
    const h = round1(r.height);
    const el = {
      key, selector, tag, role, text,
      inNav: Boolean(typeof node.closest === 'function' && node.closest('nav, header')),
      rect: { x, y, w, h, right: round1(x + w), bottom: round1(y + h) },
      padding: {
        top: parsePx(cs?.paddingTop), right: parsePx(cs?.paddingRight),
        bottom: parsePx(cs?.paddingBottom), left: parsePx(cs?.paddingLeft),
      },
    };
    records.push({ el, parent: node.parentElement || node.parentNode || null, table: findTableAncestor(node) });
  }

  const rails = [];
  const tableGroups = new Map();
  const cardItems = [];
  const leafItems = [];
  for (const rec of records) {
    if (TABLE_CELL_TAGS.has(rec.el.tag) || TABLE_CELL_ROLES.has(rec.el.role)) {
      const grpKey = rec.table || '__table__';
      if (!tableGroups.has(grpKey)) tableGroups.set(grpKey, []);
      tableGroups.get(grpKey).push(rec.el);
    } else if (rec.el.tag === 'table') {
      continue;
    } else if (CARD_TAGS.has(rec.el.tag) || rec.el.selector.includes('.card')) {
      cardItems.push(rec.el);
    } else {
      leafItems.push(rec.el);
    }
  }
  for (const list of tableGroups.values()) clusterRails(list, true, rails);
  clusterRails(cardItems, false, rails);
  clusterRails(leafItems, false, rails);

  return {
    viewport, elements: records.map((r) => r.el), rulers: detectRulers(records), rails,
    capturedAt: new Date().toISOString(),
  };
}
