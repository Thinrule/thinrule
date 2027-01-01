/* =====================================================================
   LEVEL 1: SPATIAL 2D MAP (PAN + ZOOM + FILTERS + CHAPTER TREE)
   ===================================================================== */
export function layoutSubchapterSpatial(entries) {
  // Primary screens go left-to-right (row 0); modal/notice/empty/branch states hang vertically below parent
  const CARD_W = 320;
  const CARD_H = 278;
  const COL_GAP = 64;
  const ROW_GAP = 56;

  const primaries = [];
  const branches = [];
  for (const entry of entries) {
    const sc = entry.targetScreen;
    const isBranch = !entry.isGroup && ['modal', 'notice', 'empty'].includes(sc.kind);
    if (isBranch && primaries.length > 0) {
      branches.push({ entry, sc, parentIdx: primaries.length - 1 });
    } else {
      primaries.push({ entry, sc });
    }
  }

  // Cap horizontal row at 4 columns for comfortable 2D viewing
  const nodes = [];
  const primaryNodes = [];
  primaries.forEach(({ entry, sc }, i) => {
    const col = i % 4;
    const band = Math.floor(i / 4);
    const x = 16 + col * (CARD_W + COL_GAP);
    const y = 32 + band * (CARD_H + ROW_GAP);
    const node = { entry, sc, col, row: band, x, y, parentNode: null, branchLabel: band === 0 ? `Step ${i + 1}` : '' };
    nodes.push(node);
    primaryNodes.push(node);
  });

  const colRowCounters = new Map();
  branches.forEach(({ entry, sc, parentIdx }) => {
    const parent = primaryNodes[parentIdx] || primaryNodes[0];
    const nextRow = (colRowCounters.get(parent.col) || parent.row) + 1;
    colRowCounters.set(parent.col, nextRow);
    nodes.push({
      entry,
      sc,
      col: parent.col,
      row: nextRow,
      x: parent.x,
      y: 32 + nextRow * (CARD_H + ROW_GAP),
      parentNode: parent,
      branchLabel: sc.kind === 'modal' ? 'Dialog' : sc.kind === 'notice' ? 'Notice' : 'Empty state',
    });
  });

  return { nodes, primaryNodes, CARD_W, CARD_H };
}

export function layoutAllProductChapters(chapters, allEntries) {
  const CARD_W = 320;
  const CARD_H = 284;
  const COL_GAP = 36;
  const ROW_GAP = 40;
  const BAND_HEADER_H = 44;
  const BAND_GAP = 52;
  const MAX_COLS = 4;

  const nodes = [];
  const bands = [];
  const connectors = [];
  let cursorY = 12;

  for (const ch of chapters) {
    const chEntries = allEntries.filter((e) => e.targetScreen.chapterId === ch.id);
    if (chEntries.length === 0) continue;
    bands.push({ ch, x: 16, y: cursorY, count: chEntries.length });
    cursorY += BAND_HEADER_H;
    const chNodes = [];
    chEntries.forEach((entry, i) => {
      const sc = entry.targetScreen;
      const col = i % MAX_COLS;
      const row = Math.floor(i / MAX_COLS);
      const x = 16 + col * (CARD_W + COL_GAP);
      const y = cursorY + row * (CARD_H + ROW_GAP);
      const node = { entry, sc, col, row, x, y, parentNode: null, branchLabel: '' };
      nodes.push(node);
      chNodes.push(node);
    });
    const rowsUsed = Math.max(1, Math.ceil(chEntries.length / MAX_COLS));
    cursorY += rowsUsed * CARD_H + (rowsUsed - 1) * ROW_GAP + BAND_GAP;
  }

  return { nodes, bands, connectors, CARD_W, CARD_H };
}
