import { ALL_PRODUCT_VIEW, ALL_STORYBOOK_VIEW } from '../core/state.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { collapseScreenEntries } from '../navigation/entries.js';
import { getSubchapterScreens } from '../navigation/screens.js';
import { hasActiveFilter, matchesEntryMapFilter, matchesSearch } from '../utils/screen-status.js';
import { layoutAllProductChapters, layoutSubchapterSpatial } from './layout.js';
import { collapseStorybookComponentCards, layoutAllStorybookTiers, layoutStorybookSubchapterBands } from './storybook.js';

export function buildMapCanvas() {
  const q = state.searchQuery.trim();
  const filterActive = hasActiveFilter();
  const mapEntryOpts = {
    preferWithPins: state.mapFilter === 'with_pins',
    matchPredicate: q ? matchesSearch : null,
  };
  const productChapters = state.chapters.filter((c) => !isStorybookChapterId(c.id));
  const productScreens = state.screens.filter((s) => !isStorybookChapterId(s.chapterId));
  const productEntries = collapseScreenEntries(productScreens, mapEntryOpts);
  const allEntries = collapseScreenEntries(state.screens, mapEntryOpts);
  const storybookSubs = state.subchapters.filter((s) => isStorybookChapterId(s.chapterId));
  const storybookEntries = collapseScreenEntries(
    state.screens.filter((s) => isStorybookChapterId(s.chapterId)),
    mapEntryOpts
  );
  const storybookSubById = new Map(storybookSubs.map((s) => [s.id, s]));
  const storybookComponentCards = storybookEntries.length > 0 ? collapseStorybookComponentCards(storybookEntries, storybookSubById) : [];
  const selectedSubObj =
    state.selectedSubchapterId && state.selectedSubchapterId !== ALL_PRODUCT_VIEW && state.selectedSubchapterId !== ALL_STORYBOOK_VIEW
      ? state.subchapters.find((s) => s.id === state.selectedSubchapterId) || null
      : null;
  const isStorybookSub = Boolean(
    state.selectedSubchapterId === ALL_STORYBOOK_VIEW ||
      (selectedSubObj && isStorybookChapterId(selectedSubObj.chapterId))
  );
  const isDesignSystemWorld = state.sidebarWorld === 'design_system' || isStorybookSub;
  const activeDsSection = !state.tokenLabEnabled
    ? 'components'
    : isStorybookSub
      ? 'components'
      : state.dsSection === 'components'
        ? 'components'
        : 'tokens';
  const isAllStorybookMode = Boolean(
    isDesignSystemWorld &&
      activeDsSection === 'components' &&
      storybookSubs.length > 0 &&
      !q &&
      (!state.selectedSubchapterId || state.selectedSubchapterId === ALL_STORYBOOK_VIEW || !selectedSubObj || !isStorybookChapterId(selectedSubObj.chapterId))
  );
  const effectiveStorybookSubId =
    !isAllStorybookMode && selectedSubObj && isStorybookChapterId(selectedSubObj.chapterId)
      ? selectedSubObj.id
      : null;
  const effectiveIsStorybookSub = Boolean(
    isDesignSystemWorld && activeDsSection === 'components' && storybookSubs.length > 0
  );
  const isAllProductMode = !isDesignSystemWorld && !q && (!state.selectedSubchapterId || state.selectedSubchapterId === ALL_PRODUCT_VIEW);

  let nodes = [];
  let bands = [];
  let svgParts = [];
  let CARD_W = 320;
  let CARD_H = 258;
  let shownCount = 0;
  let matchedCountOnCanvas = 0;

  if (isAllProductMode) {
    const layout = layoutAllProductChapters(productChapters, productEntries);
    nodes = layout.nodes;
    bands = layout.bands;
    CARD_W = layout.CARD_W;
    CARD_H = layout.CARD_H;
    for (const { a, b } of layout.connectors) {
      const aDim = filterActive && !matchesEntryMapFilter(a.entry);
      const bDim = filterActive && !matchesEntryMapFilter(b.entry);
      const op = aDim || bDim ? '0.2' : '1';
      svgParts.push(`
        <path d="M ${a.x + CARD_W} ${a.y + 104} L ${b.x - 6} ${b.y + 104}" stroke="var(--connector)" stroke-width="1" opacity="${op}" fill="none" />
        <polygon points="${b.x},${b.y + 104} ${b.x - 6},${b.y + 100} ${b.x - 6},${b.y + 108}" fill="var(--connector)" opacity="${op}" />
      `);
    }
    shownCount = nodes.length;
    matchedCountOnCanvas = filterActive ? nodes.filter((n) => matchesEntryMapFilter(n.entry)).length : nodes.length;
  } else if (isAllStorybookMode) {
    const layout = layoutAllStorybookTiers(storybookComponentCards);
    nodes = layout.nodes;
    bands = layout.bands;
    CARD_W = layout.CARD_W;
    CARD_H = layout.CARD_H;
    shownCount = nodes.length;
    matchedCountOnCanvas = filterActive
      ? nodes.filter((n) => (n.entry.sbEntries ? n.entry.sbEntries.some(matchesEntryMapFilter) : matchesEntryMapFilter(n.entry))).length
      : nodes.length;
  } else if (effectiveIsStorybookSub) {
    const subMeta = storybookSubs.find((s) => s.id === effectiveStorybookSubId);
    const baseEntries = q
      ? storybookEntries.filter(matchesEntryMapFilter).slice(0, 60)
      : collapseScreenEntries(getSubchapterScreens(effectiveStorybookSubId), mapEntryOpts);
    const layout = layoutStorybookSubchapterBands(baseEntries, q ? `Search · "${q}"` : subMeta?.title || 'Components');
    nodes = layout.nodes;
    bands = layout.bands;
    CARD_W = layout.CARD_W;
    CARD_H = layout.CARD_H;
    shownCount = nodes.length;
    matchedCountOnCanvas = filterActive ? nodes.filter((n) => matchesEntryMapFilter(n.entry)).length : nodes.length;
  } else {
    const baseEntries = q
      ? (() => {
          const prodHits = productEntries.filter(matchesEntryMapFilter);
          if (effectiveIsStorybookSub) return allEntries.filter((e) => isStorybookChapterId(e.targetScreen.chapterId)).filter(matchesEntryMapFilter).slice(0, 28);
          if (prodHits.length > 0) return prodHits.slice(0, 28);
          return allEntries.filter(matchesEntryMapFilter).slice(0, 28);
        })()
      : collapseScreenEntries(getSubchapterScreens(effectiveIsStorybookSub ? effectiveStorybookSubId : state.selectedSubchapterId), mapEntryOpts);
    const layout = layoutSubchapterSpatial(baseEntries);
    nodes = layout.nodes;
    CARD_W = layout.CARD_W;
    CARD_H = layout.CARD_H;
    if (!effectiveIsStorybookSub) {
      for (let i = 0; i < layout.primaryNodes.length - 1; i += 1) {
        const a = layout.primaryNodes[i];
        const b = layout.primaryNodes[i + 1];
        if (a.row === b.row) {
          svgParts.push(`
            <path d="M ${a.x + CARD_W} ${a.y + 100} L ${b.x - 8} ${b.y + 100}" stroke="var(--connector)" stroke-width="1.8" fill="none" />
            <polygon points="${b.x},${b.y + 100} ${b.x - 8},${b.y + 95} ${b.x - 8},${b.y + 105}" fill="var(--connector)" />
          `);
        }
      }
    }
    for (const n of nodes) {
      if (n.parentNode) {
        const p = n.parentNode;
        const x1 = p.x + CARD_W / 2;
        const y1 = p.y + CARD_H;
        const x2 = n.x + CARD_W / 2;
        const y2 = n.y - 22;
        svgParts.push(`
          <path d="M ${x1} ${y1} L ${x2} ${y2}" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="5 4" fill="none" />
          <circle cx="${x1}" cy="${y1}" r="3" fill="var(--accent)" />
          <polygon points="${x2},${y2 + 4} ${x2 - 4},${y2 - 4} ${x2 + 4},${y2 - 4}" fill="var(--accent)" />
        `);
      }
    }
    shownCount = nodes.length;
    matchedCountOnCanvas = filterActive ? nodes.filter((n) => matchesEntryMapFilter(n.entry)).length : nodes.length;
  }

  const maxX = Math.max(1060, ...nodes.map((n) => n.x + CARD_W + 40));
  const maxY = Math.max(580, ...nodes.map((n) => n.y + CARD_H + 56));
  return {
    bands, nodes, effectiveIsStorybookSub, filterActive, isAllStorybookMode, CARD_W,
    effectiveStorybookSubId, mapEntryOpts, q, isStorybookSub, allEntries, productEntries,
    isDesignSystemWorld, storybookSubs, isAllProductMode, activeDsSection,
    matchedCountOnCanvas, shownCount, maxX, maxY, svgParts,
  };
}
