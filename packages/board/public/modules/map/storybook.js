import { getSubchapterSummaryLifecycle } from '../utils/screen-status.js';

const SB_TIER_META = [
  { key: 'Foundations', title: 'Foundations' },
  { key: 'Primitives', title: 'Primitives' },
  { key: 'Shell', title: 'Shell' },
  { key: 'Kit', title: 'UI Kit' },
  { key: 'Domain', title: 'Domain' },
  { key: 'Lab', title: 'Lab' },
];

export function collapseStorybookComponentCards(storybookEntries, subById = null) {
  const byComp = new Map();
  for (const entry of storybookEntries) {
    const sc = entry.targetScreen;
    const rawTitle = String(entry.title || sc.title || sc.id);
    const sepIdx = rawTitle.indexOf('·');
    const compPath = sepIdx > 0 ? rawTitle.slice(0, sepIdx).trim() : rawTitle;
    const storyLabel = sepIdx > 0 ? rawTitle.slice(sepIdx + 1).trim() : '';
    const slashIdx = compPath.indexOf('/');
    const subTitle = subById?.get(sc.subchapterId)?.title || '';
    const subPrefix = subTitle.includes('·') ? subTitle.split('·')[0].trim() : subTitle.replace(/\s*\(\d+\)\s*$/, '').trim();
    const tierKey = slashIdx > 0 ? compPath.slice(0, slashIdx).trim() : subPrefix || 'Components';
    const shortName = slashIdx > 0 ? compPath.slice(slashIdx + 1).trim() : compPath;
    if (!byComp.has(compPath)) {
      byComp.set(compPath, {
        compPath,
        tierKey,
        shortName,
        firstStoryLabel: storyLabel,
        entries: [],
      });
    }
    byComp.get(compPath).entries.push(entry);
  }
  const cards = [];
  for (const grp of byComp.values()) {
    const list = grp.entries;
    const preferred =
      list.find((e) => e.openPins > 0) ||
      list.find((e) => /variants|gallery|showcase|default|overview|primary|colors|all/i.test(String(e.title || ''))) ||
      list[0];
    const allMembers = list.flatMap((e) => e.members || [e.targetScreen]);
    const openPins = list.reduce((sum, e) => sum + Number(e.openPins || 0), 0);
    const hasUrgent = list.some((e) => e.hasUrgent);
    const needsReview = list.some((e) => e.needsReview);
    const approvedCount = list.filter((e) => e.statusSummary?.accepted).length;
    const screenCount = Math.max(
      0,
      ...list.map((e) => Number(e.targetScreen?.componentUsage?.screenCount || 0))
    );
    const summaryLs = getSubchapterSummaryLifecycle(allMembers);
    cards.push({
      ...preferred,
      title: grp.shortName,
      compPath: grp.compPath,
      tierKey: grp.tierKey,
      storyCount: list.length,
      approvedStoryCount: approvedCount,
      screenUsageCount: screenCount,
      openPins,
      hasUrgent,
      needsReview,
      lifecycle: summaryLs,
      sbEntries: list,
      members: allMembers,
      statusSummary: {
        ...preferred.statusSummary,
        accepted: list.length > 0 && approvedCount === list.length,
        visualLs: summaryLs,
      },
    });
  }
  return cards;
}

export function layoutAllStorybookTiers(componentCards) {
  const CARD_W = 320;
  const CARD_H = 284;
  const COL_GAP = 36;
  const ROW_GAP = 40;
  const BAND_HEADER_H = 44;
  const BAND_GAP = 46;
  const MAX_COLS = 4;

  const byTier = new Map();
  for (const card of componentCards) {
    const k = card.tierKey || 'Components';
    if (!byTier.has(k)) byTier.set(k, []);
    byTier.get(k).push(card);
  }

  const orderedTiers = [];
  for (const m of SB_TIER_META) {
    if (byTier.has(m.key)) {
      orderedTiers.push({ key: m.key, title: m.title, cards: byTier.get(m.key) });
      byTier.delete(m.key);
    }
  }
  for (const [k, list] of byTier.entries()) {
    orderedTiers.push({ key: k, title: k, cards: list });
  }

  const nodes = [];
  const bands = [];
  let cursorY = 16;

  orderedTiers.forEach((tier, idx) => {
    const totalStories = tier.cards.reduce((sum, c) => sum + (c.storyCount || 1), 0);
    bands.push({
      ch: { number: idx + 1, title: tier.title },
      x: 16,
      y: cursorY,
      count: tier.cards.length,
      countLabel: `${tier.cards.length} ${tier.cards.length === 1 ? 'component' : 'components'} · ${totalStories} stories`,
    });
    cursorY += BAND_HEADER_H;
    tier.cards.forEach((entry, i) => {
      const col = i % MAX_COLS;
      const row = Math.floor(i / MAX_COLS);
      const x = 16 + col * (CARD_W + COL_GAP);
      const y = cursorY + row * (CARD_H + ROW_GAP);
      nodes.push({ entry, sc: entry.targetScreen, col, row, x, y, parentNode: null, branchLabel: '' });
    });
    const rowsUsed = Math.max(1, Math.ceil(tier.cards.length / MAX_COLS));
    cursorY += rowsUsed * CARD_H + (rowsUsed - 1) * ROW_GAP + BAND_GAP;
  });

  return { nodes, bands, connectors: [], CARD_W, CARD_H };
}

export function layoutStorybookSubchapterBands(entries, fallbackGroupTitle = 'Components') {
  const CARD_W = 320;
  const CARD_H = 284;
  const COL_GAP = 36;
  const ROW_GAP = 40;
  const BAND_HEADER_H = 44;
  const BAND_GAP = 42;
  const MAX_COLS = 4;

  const groups = new Map();
  for (const entry of entries) {
    const sc = entry.targetScreen;
    const rawTitle = String(entry.title || sc.title || sc.id);
    const sepIdx = rawTitle.indexOf('·');
    const compPath = sepIdx > 0 ? rawTitle.slice(0, sepIdx).trim() : fallbackGroupTitle;
    const storyName = sepIdx > 0 ? rawTitle.slice(sepIdx + 1).trim() : rawTitle;
    const tierKey = compPath.includes('/') ? compPath.split('/')[0].trim() : 'Storybook';
    if (!groups.has(compPath)) groups.set(compPath, []);
    groups.get(compPath).push({ entry: { ...entry, title: storyName, compPath, tierKey }, sc });
  }

  const nodes = [];
  const bands = [];
  let cursorY = 16;
  let bandNum = 1;

  for (const [compPath, items] of groups.entries()) {
    bands.push({
      ch: { number: bandNum++, title: compPath },
      x: 16,
      y: cursorY,
      count: items.length,
      countLabel: `${items.length} ${items.length === 1 ? 'story' : 'stories'}`,
    });
    cursorY += BAND_HEADER_H;
    items.forEach(({ entry, sc }, i) => {
      const col = i % MAX_COLS;
      const row = Math.floor(i / MAX_COLS);
      const x = 16 + col * (CARD_W + COL_GAP);
      const y = cursorY + row * (CARD_H + ROW_GAP);
      nodes.push({ entry, sc, col, row, x, y, parentNode: null, branchLabel: '' });
    });
    const rowsUsed = Math.max(1, Math.ceil(items.length / MAX_COLS));
    cursorY += rowsUsed * CARD_H + (rowsUsed - 1) * ROW_GAP + BAND_GAP;
  }

  return { nodes, bands, connectors: [], CARD_W, CARD_H };
}
