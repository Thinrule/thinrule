import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { getEffectiveCommentAudience } from '../utils/comments.js';
import { formatShortClock } from '../utils/format.js';
import { icon } from '../utils/icons.js';
import { renderReleaseControlHtml } from './release.js';

export function renderAccountMenu({ isOwner, authorName, authorInitial, isFree, FREE_CORE_URL }) {
  const currentAudience = getEffectiveCommentAudience();
  const audienceHintMap = {
    product: 'Plain product wording; technical DOM/CSS context stays hidden for your AI agent',
    engineering: 'Files, components, props, and implementation notes expanded',
    both: 'Product summary first with engineering details expanded below',
  };
  const hasFaultDot = Boolean(isOwner && state.faultCount > 0);
  const lic = state.license && typeof state.license === 'object' ? state.license : null;
  const licenseBadgeHtml =
    lic && lic.valid && lic.licensedTo
      ? `<span class="tb-license-pill" data-tip="Licensed to ${esc(lic.licensedTo)}||Tier: ${esc(String(lic.tier || lic.edition || 'solo').toUpperCase())}${lic.updatesUntil ? ` · Updates until ${esc(lic.updatesUntil)}` : ''} (offline Ed25519 receipt)">Licensed to ${esc(lic.licensedTo)}</span>`
      : lic && lic.renewalRequired
        ? `<span class="tb-license-pill is-renewal" data-tip="Update window ended||${esc(lic.reason || 'Renew for newer releases; older builds stay perpetually licensed.')}">Update window ended</span>`
        : '';
  const licensePopoverLine =
    lic && lic.licensedTo
      ? `<div class="popover-license-meta">Licensed to ${esc(lic.licensedTo)} · ${esc(String(lic.tier || lic.edition || 'solo').toUpperCase())}${lic.updatesUntil ? ` (until ${esc(lic.updatesUntil)})` : ''}</div>`
      : '';
  const accountPopoverHtml = `
    <div class="popover-anchor rail-popover-anchor is-bottom">
      <button type="button" class="account-avatar-btn ${isOwner ? 'owner' : 'team'} ${hasFaultDot ? 'has-faults' : ''} ${state.openPopover === 'account' || state.openPopover === 'release' ? 'active' : ''}" data-toggle-popover="account" aria-label="Account ${esc(authorName)}" aria-expanded="${state.openPopover === 'account' || state.openPopover === 'release'}" data-tip="Account: ${esc(authorName)} (${isOwner ? 'Owner' : 'Team'})||Comment detail level, MCP tokens, recent updates${isOwner ? ', and system issues' : ''}.">
        <span>${esc(authorInitial)}</span>
      </button>
      ${
        state.openPopover === 'account'
          ? `<div class="board-popover account-popover" role="menu" aria-label="Account">
              <div class="popover-label">${esc(authorName)} · ${isOwner ? 'Owner' : 'Team'}</div>
              ${licensePopoverLine}
              <div class="account-audience-box">
                <div class="account-audience-label">Comment detail</div>
                <div class="audience-seg" role="radiogroup" aria-label="Comment detail">
                  <button type="button" class="audience-seg-btn ${currentAudience === 'product' ? 'active' : ''}" data-set-audience="product" role="radio" aria-checked="${currentAudience === 'product'}">Product</button>
                  <button type="button" class="audience-seg-btn ${currentAudience === 'engineering' ? 'active' : ''}" data-set-audience="engineering" role="radio" aria-checked="${currentAudience === 'engineering'}">Code</button>
                  <button type="button" class="audience-seg-btn ${currentAudience === 'both' ? 'active' : ''}" data-set-audience="both" role="radio" aria-checked="${currentAudience === 'both'}">Both</button>
                </div>
                <div class="account-audience-hint">${esc(audienceHintMap[currentAudience] || audienceHintMap.product)}</div>
              </div>
              <div class="account-popover-divider"></div>
              ${
                !isFree
                  ? `<button type="button" class="popover-item" data-open-studio-tab="ai">
                      <span class="popover-item-left">${icon('sliders', 'ic-sm')}<span>AI Comments</span></span>
                      ${state.aiSettings?.active ? '<span class="popover-meta-tag">On</span>' : ''}
                    </button>`
                  : ''
              }
              <button type="button" class="popover-item" data-open-mcp-modal="1">
                <span class="popover-item-left">${icon('code', 'ic-sm')}<span>Personal MCP tokens</span></span>
              </button>
              ${
                isFree
                  ? `<a class="popover-item" href="https://thinrule.com/#feature-map" target="_blank" rel="noopener noreferrer">
                      <span class="popover-item-left">${icon('layers', 'ic-sm')}<span>Compare Free vs Pro (26 features)</span></span>
                    </a>
                    <a class="popover-item tr-pop-core-cta-item" href="${FREE_CORE_URL}" target="_blank" rel="noopener noreferrer">
                      <span class="popover-item-left">${icon('external', 'ic-sm')}<span>Upgrade to Thinrule Pro · $58</span></span>
                    </a>`
                  : ''
              }
              ${
                !isFree && state.release
                  ? `<button type="button" class="popover-item" data-toggle-popover="release">
                      <span class="popover-item-left"><span class="release-dot ${state.pendingNewRelease ? 'has-update' : ''}" aria-hidden="true"></span><span>Recent updates</span></span>
                      <span class="popover-meta-tag">${esc(formatShortClock(state.release.deployedAt) || 'live')}</span>
                    </button>`
                  : ''
              }
              ${
                !isFree && isOwner
                  ? `<button type="button" class="popover-item" data-open-fault-log-modal="1">
                      <span class="popover-item-left">${icon('alert', 'ic-sm')}<span>System issues</span></span>
                      ${state.faultCount > 0 ? `<span class="popover-count-badge">${state.faultCount}</span>` : ''}
                    </button>`
                  : ''
              }
              <button type="button" class="popover-item" data-logout="1">
                <span class="popover-item-left">${icon('logout', 'ic-sm')}<span>Sign out</span></span>
              </button>
            </div>`
          : state.openPopover === 'release'
            ? renderReleaseControlHtml()
            : ''
      }
    </div>
  `;
  return { accountPopoverHtml, licenseBadgeHtml };
}
