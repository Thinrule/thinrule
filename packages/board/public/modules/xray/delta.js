const PRICE_RX = /(?:[$€£¥₽]|USD|EUR|GBP)\s*\d|\d[\d,.]*\s*(?:USD|EUR|GBP|\/mo|\/yr)/i;
const DATE_RX = /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:,?\s*\d{4})?|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*)\b/i;

function round1(val) {
  return Math.round(Number(val || 0) * 10) / 10;
}

function signedPx(val) {
  const rounded = Math.round(Number(val || 0));
  return `${rounded > 0 ? '+' : ''}${rounded}px`;
}

function makeLabel(el) {
  const tag = el?.tag || 'el';
  const text = String(el?.text || '').trim();
  if (text) return `${tag} "${text.slice(0, 32)}"`;
  return el?.selector || el?.key || tag;
}

function fallbackSignature(el) {
  const tag = String(el?.tag || '').toLowerCase();
  const role = String(el?.role || '').toLowerCase();
  const text = String(el?.text || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const sel = String(el?.selector || '').toLowerCase();
  return `${sel}|${tag}|${role}|${text}`;
}

function classifyCritical(el) {
  const tag = String(el?.tag || '').toLowerCase();
  const role = String(el?.role || '').toLowerCase();
  const text = String(el?.text || '').trim();
  const rect = el?.rect || {};
  const isGiantWrapper = (rect.w || 0) > 360 && (rect.h || 0) > 140 && !['h1', 'h2', 'button', 'th'].includes(tag);
  if (tag === 'h1' || tag === 'h2') return 'heading';
  if (tag === 'button' || role === 'button') return 'button';
  if (tag === 'th' || role === 'columnheader') return 'column';
  if (isGiantWrapper || text.length > 64 || ['table', 'section', 'main', 'article'].includes(tag)) return '';
  if (PRICE_RX.test(text)) return 'price';
  if (DATE_RX.test(text)) return 'date';
  return '';
}

function indexRails(rails) {
  const list = Array.isArray(rails) ? rails : [];
  let misalignedCount = 0;
  const driftedByKey = new Map();
  const misalignedRailKeys = new Set();
  const alignedKeys = new Set();

  for (const rail of list) {
    const keys = Array.isArray(rail?.keys) ? rail.keys : [];
    if (rail?.misaligned) {
      misalignedCount += 1;
      for (const k of keys) misalignedRailKeys.add(k);
      const drifted = Array.isArray(rail.driftedItems) && rail.driftedItems.length > 0
        ? rail.driftedItems
        : (Array.isArray(rail.driftedKeys) ? rail.driftedKeys.map((k) => ({ key: k, driftPx: rail.driftPx || 0 })) : []);
      for (const item of drifted) {
        driftedByKey.set(item.key, Math.abs(Number(item.driftPx || rail.driftPx || 0)));
      }
    } else if (rail?.aligned) {
      for (const k of keys) alignedKeys.add(k);
    }
  }
  return { misalignedCount, driftedByKey, misalignedRailKeys, alignedKeys };
}

export function computeLayoutDelta(beforeSnap, afterSnap) {
  const beforeEls = Array.isArray(beforeSnap?.elements) ? beforeSnap.elements : [];
  const afterEls = Array.isArray(afterSnap?.elements) ? afterSnap.elements : [];
  const beforeRails = indexRails(beforeSnap?.rails);
  const afterRails = indexRails(afterSnap?.rails);

  const afterByKey = new Map();
  const afterBySig = new Map();
  const usedAfter = new Set();

  for (const el of afterEls) {
    if (el?.key && !afterByKey.has(el.key)) afterByKey.set(el.key, el);
    const sig = fallbackSignature(el);
    let bucket = afterBySig.get(sig);
    if (!bucket) {
      bucket = [];
      afterBySig.set(sig, bucket);
    }
    bucket.push(el);
  }

  const shifts = [];
  const vanished = [];

  for (const beforeEl of beforeEls) {
    let afterEl = null;
    if (beforeEl?.key && afterByKey.has(beforeEl.key)) {
      const candidate = afterByKey.get(beforeEl.key);
      if (!usedAfter.has(candidate)) afterEl = candidate;
    }
    if (!afterEl) {
      const bucket = afterBySig.get(fallbackSignature(beforeEl)) || [];
      afterEl = bucket.find((item) => !usedAfter.has(item)) || null;
    }

    if (!afterEl) {
      const reason = classifyCritical(beforeEl);
      if (reason) {
        vanished.push({
          key: beforeEl.key,
          label: makeLabel(beforeEl),
          tag: beforeEl.tag,
          text: beforeEl.text || '',
          reason,
          beforeRect: beforeEl.rect,
        });
      }
      continue;
    }

    usedAfter.add(afterEl);
    const br = beforeEl.rect || { x: 0, y: 0, w: 0, h: 0 };
    const ar = afterEl.rect || { x: 0, y: 0, w: 0, h: 0 };
    const dx = round1(ar.x - br.x);
    const dy = round1(ar.y - br.y);
    const dw = round1(ar.w - br.w);
    const dh = round1(ar.h - br.h);
    const moved = Math.abs(dx) >= 1 || Math.abs(dy) >= 1 || Math.abs(dw) >= 1 || Math.abs(dh) >= 1;

    const wasDrifted = beforeRails.driftedByKey.has(beforeEl.key);
    const wasInMisalignedRail = beforeRails.misalignedRailKeys.has(beforeEl.key);
    const isDriftedNow = afterRails.driftedByKey.has(afterEl.key);
    const isAlignedNow = afterRails.alignedKeys.has(afterEl.key) && !isDriftedNow;

    const alignmentImproved = Boolean(
      isAlignedNow && (wasDrifted || (wasInMisalignedRail && Math.abs(dx) >= 1))
    );
    const status = alignmentImproved ? 'aligned' : moved ? 'shifted' : 'unchanged';

    shifts.push({
      key: beforeEl.key,
      label: makeLabel(beforeEl),
      beforeRect: br,
      afterRect: ar,
      dx,
      dy,
      dw,
      dh,
      moved,
      alignmentImproved,
      status,
    });
  }

  const beforeMisalignedCount = beforeRails.misalignedCount;
  const afterMisalignedCount = afterRails.misalignedCount;
  const alignedDeltaCount = beforeMisalignedCount - afterMisalignedCount;

  return {
    shifts,
    moved: shifts.filter((s) => s.moved || s.alignmentImproved),
    vanished,
    beforeMisalignedCount,
    afterMisalignedCount,
    alignedDeltaCount,
    summary: {
      totalMatched: shifts.length,
      alignedCount: shifts.filter((s) => s.status === 'aligned').length,
      shiftedCount: shifts.filter((s) => s.status === 'shifted').length,
      unchangedCount: shifts.filter((s) => s.status === 'unchanged').length,
      vanishedCount: vanished.length,
    },
  };
}

function escapeCell(text) {
  return String(text || '').replaceAll('|', '\\|').replace(/\s+/g, ' ').trim();
}

export function formatLayoutDeltaMarkdown(delta) {
  if (!delta) return '### Layout Delta (Before -> After)\n- No layout delta captured.';
  const lines = ['### Layout Delta (Before -> After)'];
  const railDiff = delta.alignedDeltaCount > 0
    ? `improved ${delta.alignedDeltaCount}`
    : delta.alignedDeltaCount < 0
      ? `regressed ${Math.abs(delta.alignedDeltaCount)}`
      : 'no change';
  lines.push(`- Column rails misaligned: ${delta.beforeMisalignedCount} -> ${delta.afterMisalignedCount} (${railDiff})`);

  const changed = (delta.shifts || []).filter((s) => s.status !== 'unchanged');
  if (changed.length > 0) {
    lines.push('');
    lines.push('| Element | Shift | Size | Status |');
    lines.push('| --- | --- | --- | --- |');
    for (const item of changed.slice(0, 20)) {
      const shiftStr = `dx ${signedPx(item.dx)}, dy ${signedPx(item.dy)}`;
      const sizeStr = `dw ${signedPx(item.dw)}, dh ${signedPx(item.dh)}`;
      lines.push(`| ${escapeCell(item.label)} | ${shiftStr} | ${sizeStr} | ${item.status} |`);
    }
  } else if (!(delta.vanished || []).length) {
    lines.push('- No pixel shifts detected (0px drift).');
  }

  if ((delta.vanished || []).length > 0) {
    lines.push('');
    lines.push(`- Missing in After (${delta.vanished.length}):`);
    for (const item of delta.vanished.slice(0, 12)) {
      lines.push(`  - ${escapeCell(item.label)} (${item.reason})`);
    }
  }
  return lines.join('\n');
}
