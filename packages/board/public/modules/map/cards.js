import { esc } from '../core/dom.js';
import { getScreenPresets } from '../navigation/screens.js';
import { renderStateAuditBadgeHtml } from '../stage/audit.js';
import { icon } from '../utils/icons.js';
import { getPresetApprovalStats, lsLabel, matchesEntryMapFilter } from '../utils/screen-status.js';
import { lsTip } from '../utils/status.js';
import { renderCardThumb } from './thumbnails.js';

export function renderMapCards({ bands, nodes, effectiveIsStorybookSub, filterActive, isAllStorybookMode, CARD_W }) {
  const bandsHtml = bands
    .map(
      (b) => `
      <div class="map-chapter-band" style="inset-inline-start:${b.x}px;inset-block-start:${b.y}px;">
        <span class="map-chapter-title">${esc(b.ch.title)}</span>
        <span class="map-chapter-count">${esc(b.countLabel || `${b.count} ${b.count === 1 ? 'screen' : 'screens'}`)}</span>
      </div>`
    )
    .join('');

  const cardsHtml = nodes
    .map((n, cardIdx) => {
      const entry = n.entry;
      const sc = entry.targetScreen;
      const ls = entry.lifecycle;
      const openPins = entry.openPins;
      const scPresets = !entry.isGroup && !effectiveIsStorybookSub ? getScreenPresets(sc) : [];
      const scStats = scPresets.length > 1 ? getPresetApprovalStats(sc) : null;
      const isMatched = !filterActive || (entry.sbEntries ? entry.sbEntries.some(matchesEntryMapFilter) : matchesEntryMapFilter(entry));
      const dimCls = filterActive ? (isMatched ? `highlighted hl-${esc(ls)}` : 'dimmed') : '';
      const rawRoute = String(sc.route || `/${sc.id}`).trim();
      const displayRoute = effectiveIsStorybookSub
        ? String(entry.tierKey || entry.compPath || 'Storybook')
        : entry.isGroup
          ? rawRoute.replace(/\?variant=[^&]+(&|$)/i, (_m, tail) => (tail === '&' ? '?' : ''))
          : rawRoute;
      const frameIdx = String(cardIdx + 1).padStart(2, '0');
      const sbStoryCount = isAllStorybookMode && entry.storyCount > 1 ? entry.storyCount : 0;
      const sbUsageCount = effectiveIsStorybookSub ? Number(entry.screenUsageCount || sc.componentUsage?.screenCount || 0) : 0;
      const statusIndicator = `<span class="map-status-tag ls-${esc(ls)}" data-tip="${esc(lsTip(ls))}"><span class="ls-square ls-${esc(ls)}" aria-hidden="true"></span><span>${ls === 'in_prod' ? `\u2713 ${esc(lsLabel(ls))}` : esc(lsLabel(ls))}</span></span>`;
      return `
        <article class="map-card ${effectiveIsStorybookSub ? 'is-sb-map-card' : ''} ${dimCls}" tabindex="0" role="button" aria-label="Open ${esc(entry.title)}" style="inset-inline-start:${n.x}px;inset-block-start:${n.y}px;inline-size:${CARD_W}px;" data-open-inbox="${esc(sc.id)}">
          ${n.branchLabel ? `<div class="map-branch-tag">${esc(n.branchLabel)}</div>` : ''}
          <div class="tr-sheet-head">
            <span class="tr-sheet-head-left">
              <span class="tr-sheet-index">${frameIdx}</span>
              <span class="tr-sheet-route" title="${esc(displayRoute)}">${esc(displayRoute)}</span>
            </span>
            <span class="tr-sheet-reg" aria-hidden="true">+</span>
          </div>
          <div class="map-thumb">
            ${renderCardThumb(sc)}
            <span class="map-open-hint">${effectiveIsStorybookSub ? 'Open component' : 'Open screen'}</span>
          </div>
          <div class="map-meta">
            <div class="map-card-row-1">
              <div class="map-card-title" title="${esc(entry.compPath ? `${entry.compPath} · ${entry.title}` : entry.title)}">${esc(entry.title)}</div>
              <div class="map-card-meta-right">
                ${sbStoryCount ? `<span class="map-variant-tag" data-tip="Stories in this component (${sbStoryCount})">${sbStoryCount} stories</span>` : ''}
                ${sbUsageCount > 0 ? `<span class="badge badge-sb-usage" data-tip="Used across ${sbUsageCount} live product ${sbUsageCount === 1 ? 'screen' : 'screens'}">${sbUsageCount} scr.</span>` : ''}
                ${!effectiveIsStorybookSub && entry.variantBadge ? `<span class="map-variant-tag" data-tip="Variants (${esc(entry.variantBadge)})||Click to inspect variants or launch A/B split compare.">${esc(entry.variantBadge)}</span>` : ''}
                ${openPins > 0 ? `<span class="badge-pin ls-${esc(ls)}" data-tip="${openPins} active ${openPins === 1 ? 'thread' : 'threads'}">${openPins}</span>` : ''}
              </div>
            </div>
            <div class="map-card-row-2">
              <span class="map-card-route" title="${esc(displayRoute)}">${esc(displayRoute)}</span>
              <span class="map-card-status-group">
                ${!entry.isGroup && !effectiveIsStorybookSub ? renderStateAuditBadgeHtml(sc, { variant: 'map' }) : ''}
                ${entry.hasUrgent ? `<span class="map-card-urgent-ic" data-tip="Urgent priority">${icon('flame', 'ic-xs')}</span>` : ''}
                ${statusIndicator}
              </span>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
  return { bandsHtml, cardsHtml };
}
