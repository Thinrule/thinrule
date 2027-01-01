import { renderIssuePill } from '../threads/dev.js';
import { applyBoardI18n } from '../../i18n.js';
import { getAccountDetails } from '../api/session.js';
import { $, esc } from '../core/dom.js';
import { ALL_PRODUCT_VIEW } from '../core/state.js';
import { isStorybookChapterId, state } from '../core/store.js';
import {
  cleanVariantGroupTitle, collapseScreenEntries, getActiveVariantComparePair,
  getScreenVariants,
} from '../navigation/entries.js';
import { getReviewQueueComments } from '../navigation/map.js';
import { getScreen } from '../navigation/screens.js';
import { getEffectiveVariantGroup } from '../navigation/variants.js';
import { getOwnerPendingBatchComments } from '../utils/comments.js';
import { icon } from '../utils/icons.js';
import { getLiveCommentsFor, getScreenStatusSummary } from '../utils/screen-status.js';
import { getCommentStatus } from '../utils/status.js';
import { isMobileViewport } from '../utils/viewport.js';
import { renderAccountMenu } from './account.js';
import { renderBrainPopover } from './brain.js';
import { renderProjectDropdownHtml, renderThinruleBrandBtnHtml } from './brand.js';
import { renderChangesPopover } from './changes.js';
import { renderChecksPopover } from './checks.js';
import { renderSharePopoverHtml } from './share-popover.js';
import { renderScorePopover } from './score.js';
import { renderStudioPopover } from './studio.js';
import { createUtilityRail } from './utility-rail.js';
import { isVariantPicked } from './variants.js';

export function renderTopbar() {
  document.documentElement.dataset.theme = state.theme;
  document.documentElement.dataset.chrome = state.chrome;

  const { isOwner, authorName, authorInitial } = getAccountDetails(state.session);
  const projTitle = state.projectMeta?.title || 'Relay Cloud';
  const pendingOwnerCount = getOwnerPendingBatchComments().length;
  const reviewQueue = getReviewQueueComments();
  const reviewQueueBtnHtml =
    reviewQueue.length > 0
      ? `<button type="button" class="btn vp-review-queue-btn" data-open-review-queue="1" data-tip="Review queue (${reviewQueue.length})||Step through all To Review threads waiting for your decision.">
          <span class="vp-queue-dot" aria-hidden="true"></span>
          <span>Review (${reviewQueue.length})</span>
        </button>`
      : '';
  const isFree = state.boardEdition === 'free';
  const FREE_CORE_URL = 'https://thinrule.com/#pricing';
  const freeModeToggleHtml = isFree
    ? `<button type="button" class="btn tr-core-top-btn" data-open-core-preview="see-every-change" data-tip="Explore Thinrule Pro||See Before/After swipe, 33 regression checks, and Brain Git Taste Memory.">
        <span class="tr-core-dot" aria-hidden="true"></span>
        <span>Pro</span>
      </button>`
    : '';
  const connectAgentBtnHtml = `
    <button type="button" class="btn vp-connect-btn" aria-label="Connect agent" data-open-mcp-modal="1" command="show-modal" commandfor="connect-dialog" aria-haspopup="dialog" data-tip="Connect your agent (MCP)||Copy MCP server URL and install commands for Claude Code, Cursor, Codex, or other clients.">
      ${icon('plug', 'ic-sm')}
      <span>Connect agent</span>
    </button>
  `;
  const batchBtnHtml = `
    <button type="button" class="btn btn-batch ${state.batchCopied ? 'copied' : ''}" data-copy-batch="1"
      data-tip="Copy instructions||Open tasks for your agent (${pendingOwnerCount} In Work).">
      ${state.batchCopied ? `${icon('check', 'ic-sm')}<span>Copied</span>` : `${icon('copy', 'ic-sm')}<span>Copy instructions${pendingOwnerCount > 0 ? ` (${pendingOwnerCount})` : ''}</span>`}
    </button>
  `;
  const brainPillHtml = renderBrainPopover(isFree, FREE_CORE_URL);
  const checksPillHtml = renderChecksPopover({ isFree, isOwner, FREE_CORE_URL });
  const scorePillHtml = renderScorePopover(isFree);
  const changesPopoverHtml = renderChangesPopover(isFree, isOwner);
  const themeBtnHtml = renderStudioPopover(isFree, FREE_CORE_URL);
  const { accountPopoverHtml, licenseBadgeHtml } = renderAccountMenu({ isOwner, authorName, authorInitial, isFree, FREE_CORE_URL });

  const renderUtilityRail = createUtilityRail({
    brainPillHtml, changesPopoverHtml, themeBtnHtml,
    accountPopoverHtml,
  });

  if (state.level === 'map') {
    const isAllProduct = !state.selectedSubchapterId || state.selectedSubchapterId === ALL_PRODUCT_VIEW;
    const sub = isAllProduct ? null : state.subchapters.find((s) => s.id === state.selectedSubchapterId);
    const ch = sub ? state.chapters.find((c) => c.id === sub.chapterId) : null;
    const productScreens = state.screens.filter((s) => !isStorybookChapterId(s.chapterId));
    const scopeScreens = productScreens;
    const scopeEntries = collapseScreenEntries(scopeScreens);
    const acceptedCount = scopeEntries.filter((e) => e.statusSummary.accepted).length;

    $('topbar').innerHTML = `
      ${
        isMobileViewport()
          ? `<div class="mobile-topbar">
        <button type="button" class="btn btn-ghost mobile-icon-btn" data-mobile-drawer="nav" aria-label="Screens">${icon('menu', 'ic')}</button>
        ${renderThinruleBrandBtnHtml(true)}
        <span class="tb-title mobile-tb-title">${esc(projTitle)}</span>
        ${reviewQueue.length > 0 ? `<button type="button" class="btn vp-review-queue-btn mobile-compact-btn" data-open-review-queue="1"><span class="vp-queue-dot"></span><span>${reviewQueue.length}</span></button>` : ''}
        <button type="button" class="btn btn-ghost mobile-icon-btn" data-mobile-drawer="actions" aria-label="Actions">${icon('more', 'ic')}</button>
      </div>`
          : ''
      }
      <div class="tb-group tb-left">
        ${renderThinruleBrandBtnHtml(true)}
        ${renderProjectDropdownHtml('map-projects', false)}
        <span class="tb-progress-meta" data-tip="Approved screens||${acceptedCount} of ${scopeEntries.length} screens in ${esc(projTitle)} are approved.">${acceptedCount} / ${scopeEntries.length} approved</span>
        ${licenseBadgeHtml}
      </div>
      <div class="tb-group tb-right">
        ${renderSharePopoverHtml('root')}
        ${freeModeToggleHtml}
        ${reviewQueueBtnHtml}
        ${scorePillHtml}${checksPillHtml}
        ${connectAgentBtnHtml}
        ${batchBtnHtml}
      </div>
    `;
    renderUtilityRail();
    applyBoardI18n($('topbar'), state.locale);
    return;
  }

  const sc = getScreen(state.activeScreenId);
  const summary = getScreenStatusSummary(sc);
  const ls = summary.visualLs;
  const mobileOpenPins = getLiveCommentsFor(sc.id).filter((c) => state.showResolvedComments || getCommentStatus(c) !== 'resolved').length;
  const activeCmpPair = getActiveVariantComparePair(sc);
  const isVariantCmp = Boolean(state.compareMode && activeCmpPair);

  const splitVerdictHtml = isVariantCmp
    ? (() => {
        const eff = getEffectiveVariantGroup(sc);
        const vs = getScreenVariants(sc);
        const lv = vs.find((v) => v.refId === activeCmpPair.leftId);
        const rv = vs.find((v) => v.refId === activeCmpPair.rightId);
        const lKey = lv?.key || 'A';
        const rKey = rv?.key || 'B';
        const lAccepted = isVariantPicked(eff, lv, activeCmpPair.leftId);
        const rAccepted = isVariantPicked(eff, rv, activeCmpPair.rightId);
        return `<div class="tb-compare-approve-group" role="group" aria-label="Pick winning variant">
          <button type="button" class="btn btn-accept-screen ${lAccepted ? 'is-accepted' : 'is-secondary'}" data-approve-variant="${esc(lv?.refId || activeCmpPair.leftId)}" data-tip="Pick Variant ${esc(lKey)} as winner">
            ${icon('check', 'ic-sm')}
            <span>${lAccepted ? `${esc(lKey)} picked` : `Pick ${esc(lKey)}`}</span>
          </button>
          <button type="button" class="btn btn-accept-screen ${rAccepted ? 'is-accepted' : 'is-secondary'}" data-approve-variant="${esc(rv?.refId || activeCmpPair.rightId)}" data-tip="Pick Variant ${esc(rKey)} as winner">
            ${icon('check', 'ic-sm')}
            <span>${rAccepted ? `${esc(rKey)} picked` : `Pick ${esc(rKey)}`}</span>
          </button>
          <button type="button" class="btn btn-ghost" data-toggle-variant-split="1" data-tip="Exit compare (Esc)">
            <span>Exit</span>
          </button>
        </div>`;
      })()
    : '';

  const activeCh = state.chapters.find((c) => c.id === sc.chapterId);
  const activeSub = state.subchapters.find((s) => s.id === sc.subchapterId);
  const crumbSectionLabel =
    isStorybookChapterId(sc.chapterId)
      ? activeSub?.title || 'Components'
      : activeCh?.title || activeSub?.title || 'Section';
  const crumbSectionSubId =
    isStorybookChapterId(sc.chapterId) ? sc.subchapterId : sc.subchapterId || ALL_PRODUCT_VIEW;

  $('topbar').innerHTML = `
    ${
      isMobileViewport()
        ? `<div class="mobile-topbar">
      <button type="button" class="btn btn-ghost mobile-icon-btn" data-mobile-drawer="nav" aria-label="Screens">${icon('menu', 'ic')}</button>
      <span class="ls-square ls-${esc(ls)}" aria-hidden="true"></span>
      <span class="tb-title mobile-tb-title" title="${esc(sc.title)}">${esc(sc.title)}</span>
      <button type="button" class="btn mobile-compact-btn ${state.mobileDrawer === 'comments' ? 'btn-primary' : ''}" data-mobile-drawer="comments" aria-label="Comments">${icon('message', 'ic-sm')}<span>${mobileOpenPins}</span></button>
      <button type="button" class="btn btn-ghost mobile-icon-btn ${state.mobileDrawer === 'actions' ? 'btn-primary' : ''}" data-mobile-drawer="actions" aria-label="Actions">${icon('more', 'ic')}</button>
    </div>`
        : ''
    }
    <div class="tb-group tb-left">
      ${renderThinruleBrandBtnHtml(false)}
      ${renderProjectDropdownHtml('focus-projects', true)}
      <span class="tb-crumb-slash">/</span>
      <button type="button" class="tb-crumb-btn" data-back-map-sub="${esc(crumbSectionSubId)}" data-tip="Section map: ${esc(crumbSectionLabel)}||Return to the screen map.">
        <span>${esc(crumbSectionLabel)}</span>
      </button>
      <span class="tb-crumb-slash">/</span>
      <span class="tb-title" title="${esc(sc.title)}">${(() => {
        const cmpPair = getActiveVariantComparePair(sc);
        if (cmpPair) {
          const eff = getEffectiveVariantGroup(sc);
          const vs = getScreenVariants(sc);
          const lv = vs.find((v) => v.refId === cmpPair.leftId);
          const rv = vs.find((v) => v.refId === cmpPair.rightId);
          return esc(`${eff?.vg?.title || sc.title} · ${lv?.key || 'A'} \u21C4 ${rv?.key || 'B'}`);
        }
        return esc(cleanVariantGroupTitle(sc));
      })()}</span>
      ${renderIssuePill(sc)}
      ${renderSharePopoverHtml('screen')}
      ${splitVerdictHtml}
    </div>

    <div class="tb-group tb-right">
      ${freeModeToggleHtml}
      ${!isVariantCmp ? reviewQueueBtnHtml : ''}
      ${scorePillHtml}${checksPillHtml}
      ${connectAgentBtnHtml}
      ${batchBtnHtml}
    </div>
  `;
  renderUtilityRail();
  applyBoardI18n($('topbar'), state.locale);
}
