import { state } from '../core/store.js';
import { icon } from '../utils/icons.js';

export function renderFreeStateButton() {
  return `<button type="button" class="seg-btn route-ctrl-btn vm-state-btn" data-open-core-preview="states-roles" data-tip="UX States &amp; Roles (Pro)||Switch Populated, Empty, Loading, Error states and user roles in Thinrule Pro.">
    ${icon('layers', 'ic-xs')}
    <span class="route-ctrl-kicker">State</span>
    <span class="route-ctrl-val">Populated</span>
    <span class="tr-core-tag">Pro</span>
  </button>`;
}

export function renderFreeCompareMenu() {
  const compareOpen = state.openPopover === 'compare';
  return `<div class="popover-anchor vm-popover-anchor">
    <button type="button" class="seg-btn route-ctrl-btn vm-state-btn vm-compare-btn ${compareOpen ? 'active' : ''}"
      data-toggle-popover="compare" aria-expanded="${compareOpen}" aria-haspopup="dialog" data-tip="Compare (Pro)||Before / After swipe, A/B variants, and Design vs Dev Parity in Thinrule Pro.">
      ${icon('compare', 'ic-xs')}<span class="route-ctrl-val">Compare</span>
      <kbd class="tr-route-hk" aria-hidden="true">B</kbd>${icon('chevronDown', 'ic-xs')}
    </button>
    <div class="board-popover route-ctrl-popover vm-compare-popover tr-free-compare-pop" role="dialog" aria-label="Compare in Thinrule Pro" ${compareOpen ? '' : 'hidden'}>
      <div class="tr-pop-core-head"><span>Compare modes</span><span class="tr-core-tag">Pro</span></div>
      <button type="button" class="popover-item" data-open-core-preview="before-after-swipe">
        <span>Before / After swipe &amp; Pixel Diff</span>
      </button>
      <button type="button" class="popover-item" data-open-core-preview="ab-variants">
        <span>Live A/B Variants (Pick A / Pick B)</span>
      </button>
      <button type="button" class="popover-item" data-open-core-preview="dev-parity">
        <span>Design vs Dev Parity (X / Shift+X)</span>
      </button>
    </div>
  </div>`;
}
