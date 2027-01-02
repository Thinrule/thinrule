import { renderApproval, renderComponents, renderRoles, renderThemes } from './route-controls.js';
import { renderFreeCompareMenu, renderFreeStateButton } from './route-bar-free.js';
import { renderLiveOnlyRouteControlsHtml } from './live-only-preview.js';
import { getDevScopeMeta, getScreenDevScope } from '../../dev-parity.js';
import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { formatRouteLabel } from '../navigation/deep-links.js';
import { getDefaultVariantPair } from '../navigation/entries.js';
import { getEffectiveVariantGroup } from '../navigation/variants.js';
import { icon } from '../utils/icons.js';
import { getVerdict } from '../utils/screen-status.js';
import { getTokenDraftCount, hasTokenDraftChanges } from '../utils/token-css.js';
import { renderMissingStateSlotsHtml, renderStateAuditBadgeHtml } from './audit.js';
import { isVariantPicked } from './variants.js';
import { renderXrayRouteButtonHtml } from '../xray/stage-bridge.js';

export function renderRouteBar({
  screenVariants, compareSources, sc, activeVariantPair, isVariantCompareActive, isTwoUpActive,
  showPresetsInRouteBar, snapshotCompareBarHtml, hasDevParityUi, isDevCompareActive,
  hasRouteDrift, currentLiveAppRoute, effectiveStage, presets, activePreset,
  activeLiveSource, driftMatchedScreen, expectedAppRoute, hasAppPreview, hasLiveStory,
}) {
  const compareOpen = state.openPopover === 'compare';
  const hasSnapshots = state.boardEdition !== 'free' && compareSources?.length > 0;
  const hasCompareOptions = Boolean(hasSnapshots || screenVariants.length >= 2 || hasDevParityUi);
  const pathBase = sc.route || sc.slice || sc.title || '';
  const pathVersion = sc.version && !pathBase.includes(sc.version) ? ` · ${sc.version}` : '';
  const pathLabel = `${pathBase}${pathVersion}`;
  return `        <div class="route-bar">
          <div class="route-bar-left">
            ${
              effectiveStage !== 'live'
                ? `<span class="mono route-bar-path" title="${esc(pathLabel)}">${esc(pathLabel)}</span>${renderLiveOnlyRouteControlsHtml()}`
                : ''
            }
            ${renderRoles(sc)}
            ${
              hasRouteDrift
                ? `<span class="route-drift-pill" title="Navigated to another route inside the live app">Viewing: ${esc(formatRouteLabel(currentLiveAppRoute).split('?')[0] || '/')}</span>`
                : state.boardEdition === 'free' && effectiveStage === 'live'
                  ? renderFreeStateButton()
                  : showPresetsInRouteBar
                    ? renderStateDropdown(sc, presets, activePreset)
                    : ''
            }
            ${effectiveStage === 'live' ? renderThemes() : ''}
            ${effectiveStage === 'live' ? renderXrayRouteButtonHtml() : ''}
            ${
              state.boardEdition === 'free' && effectiveStage === 'live'
                ? renderFreeCompareMenu()
                : state.boardEdition !== 'free'
                ? `<div class="popover-anchor vm-popover-anchor">
              <button type="button" class="seg-btn route-ctrl-btn vm-state-btn vm-compare-btn ${compareOpen || state.compareMode || isDevCompareActive ? 'active' : ''}"
                data-toggle-popover="compare" aria-expanded="${compareOpen}" aria-haspopup="dialog" data-tip="${state.compareMode ? 'Compare' : 'Compare (B)'}">
                ${icon('compare', 'ic-xs')}<span class="route-ctrl-val">Compare</span>
                <kbd class="tr-route-hk" aria-hidden="true">B</kbd>${icon('chevronDown', 'ic-xs')}
              </button>
              <div class="board-popover route-ctrl-popover vm-compare-popover" role="dialog" aria-label="Compare" ${compareOpen ? '' : 'hidden'}>
            ${
              !hasCompareOptions
                ? `<div class="vm-compare-empty">No A/B variants or Before shots on this screen yet. Add a baseline shot or run a Preview test in Brain to compare.</div>`
                : ''
            }
            ${(() => {
              const variants = screenVariants;
              if (variants.length < 2) return '';
              const effVg = getEffectiveVariantGroup(sc);
              const rawHostId = effVg && !effVg.isMember ? sc.id : effVg?.hostScreenId || null;
              const hostSc = rawHostId && !variants.some((v) => v.refId === rawHostId)
                ? state.screens.find((s) => s.id === rawHostId)
                : null;
              const defaultPair = activeVariantPair || getDefaultVariantPair(sc);
              const pairLeftV = variants.find((v) => v.refId === defaultPair?.leftId);
              const pairRightV = variants.find((v) => v.refId === defaultPair?.rightId);
              const pairTag = `${pairLeftV?.key || 'A'} \u21C4 ${pairRightV?.key || 'B'}`;
              const isOnHost = Boolean(hostSc && sc.id === hostSc.id && !isVariantCompareActive && !state.activeDynamicVariantRef);
              return `
                <div class="seg seg-variants ${isVariantCompareActive ? 'is-comparing-variants' : ''} ${hostSc ? 'has-host-screen' : ''}" role="group" aria-label="Screen variants">
                  ${
                    hostSc
                      ? `<button type="button" class="seg-btn variant-btn variant-host-btn ${isOnHost ? 'active' : ''}" data-select-variant-host="${esc(hostSc.id)}" data-tip="Base screen: ${esc(hostSc.title)}" aria-pressed="${isOnHost}">
                          <span>Base</span>
                        </button>`
                      : ''
                  }
                  ${variants
                    .map((v, idx) => {
                      const vPicked = isVariantPicked(effVg, v, v.refId);
                      const vVerdict = vPicked ? 'ok' : (v.isScreenBacked && v.screenId ? getVerdict(v.screenId) : null);
                      const recSuffix = v.recommended ? ' · Recommended' : '';
                      const tip = isVariantCompareActive
                        ? `Open single view: Variant ${v.key}${v.label ? ` · ${v.label}` : ''}${recSuffix} (Alt+${idx + 1})`
                        : `Variant ${v.key}${v.label ? ` · ${v.label}` : ''}${recSuffix} (Alt+${idx + 1})`;
                      return `<button type="button" class="seg-btn variant-btn ${!isVariantCompareActive && v.active ? 'active' : ''}" data-select-variant="${esc(v.refId)}" data-tip="${esc(tip)}" aria-pressed="${!isVariantCompareActive && v.active}">
                        <span class="variant-key">Variant ${esc(v.key)}</span>${v.recommended ? '<span class="variant-rec-dot" aria-hidden="true"></span>' : ''}${vVerdict ? `<span class="preset-dot ${esc(vVerdict)}"></span>` : ''}
                      </button>`;
                    })
                    .join('')}
                  <span class="seg-variants-div" aria-hidden="true"></span>
                  <button type="button" class="seg-btn variant-split-btn ${isVariantCompareActive ? 'active' : ''}" data-toggle-variant-split="1" aria-pressed="${isVariantCompareActive}" data-tip="${isVariantCompareActive ? 'Exit compare (Esc)' : `Compare ${pairTag} (B)`}">
                    ${icon('compare', 'ic-xs')}<span>${isVariantCompareActive ? esc(pairTag) : `Compare`}</span>
                  </button>
                </div>
                ${
                  isVariantCompareActive
                    ? `<div class="seg seg-compare-layout" role="radiogroup" aria-label="Compare layout">
                        <button type="button" class="seg-btn compare-layout-split-btn ${isTwoUpActive ? 'active' : ''}" role="radio" aria-checked="${isTwoUpActive}" data-compare-layout="2up" data-tip="Side-by-side live comparison">Split</button>
                        <button type="button" class="seg-btn ${!isTwoUpActive ? 'active' : ''}" role="radio" aria-checked="${!isTwoUpActive}" data-compare-layout="swipe" data-tip="Swipe curtain overlay">Swipe</button>
                        ${!isTwoUpActive ? `<button type="button" class="seg-btn" data-swap-variant-sides="1" data-tip="Swap left and right variants" aria-label="Swap variants">&#8644;</button>` : ''}
                      </div>`
                    : ''
                }
              `;
            })()}
            ${snapshotCompareBarHtml || (hasSnapshots
              ? '<button type="button" class="popover-item" data-toggle-compare="snapshot">Before / After</button>' : '')}
            ${(() => {
              if (!hasDevParityUi) return '';
              const dScope = getScreenDevScope(state.devParity, sc);
              const dMeta = getDevScopeMeta(dScope);
              const diffSum = state.devParityScanScreenId === sc.id ? state.devParityDiff?.summary : null;
              const canRunDev = Boolean(sc.devAppUrl && dScope !== 'later');
              const devBtnHtml = canRunDev
                ? `<button type="button" class="seg-btn route-ctrl-btn dev-compare-toggle-btn ${isDevCompareActive ? 'is-dev-on active' : ''}" aria-pressed="${isDevCompareActive}" data-toggle-dev-compare="1" data-tip="Design vs Dev (X)||Compare live Design Reference and live Dev side-by-side or swipe + block diff arbitration. ⇧X toggles layout.">
                     ${icon('compare', 'ic-xs')}
                     <span>${isDevCompareActive ? 'Design vs Dev' : 'vs Dev'}</span>
                     ${diffSum && diffSum.alarms > 0 ? `<span class="dev-alarm-dot mono">${diffSum.alarms}</span>` : `<span class="parity-dot ${dMeta.dotClass}" aria-hidden="true"></span>`}
                     <kbd class="tr-route-hk" aria-hidden="true">X</kbd>
                   </button>`
                : `<button type="button" class="seg-btn route-ctrl-btn dev-scope-later-btn" data-drawer-tab="parity" data-tip="${esc(dMeta.tip)}">
                     <span class="parity-dot ${dMeta.dotClass}" aria-hidden="true"></span>
                     <span>${esc(dMeta.shortLabel)}</span>
                   </button>`;
              const layoutToggleHtml = isDevCompareActive
                ? `<div class="seg seg-compare-layout" role="radiogroup" aria-label="Design vs Dev compare layout">
                     <button type="button" class="seg-btn ${state.devCompareLayout !== 'swipe' ? 'active' : ''}" role="radio" aria-checked="${state.devCompareLayout !== 'swipe'}" data-dev-compare-layout="2up" data-tip="Side-by-side (⇧X)">Side-by-side</button>
                     <button type="button" class="seg-btn ${state.devCompareLayout === 'swipe' ? 'active' : ''}" role="radio" aria-checked="${state.devCompareLayout === 'swipe'}" data-dev-compare-layout="swipe" data-tip="Swipe curtain (⇧X)">Swipe</button>
                   </div>`
                : '';
              return `${devBtnHtml}${layoutToggleHtml}`;
            })()}
              </div>
            </div>`
                : ''
            }
          </div>
          <div class="route-bar-right">
            ${!showPresetsInRouteBar && !hasRouteDrift && effectiveStage === 'live' ? renderStateAuditBadgeHtml(sc, { variant: 'route' }) : ''}
            ${
              hasRouteDrift && driftMatchedScreen
                ? `<button type="button" class="btn btn-primary" data-jump-route="${esc(driftMatchedScreen.id)}" data-tip="Open this screen in the board"><span>Open "${esc(driftMatchedScreen.title.split(' · ')[0])}"</span>${icon('external', 'ic-sm')}</button>`
                : ''
            }
            ${
              state.tokenLabEnabled && effectiveStage === 'live' && !isVariantCompareActive && (state.drawerTab === 'tokens' || hasTokenDraftChanges())
                ? (() => {
                    const draftCnt = getTokenDraftCount();
                    return `<div class="seg stage-token-mode-seg" role="radiogroup" aria-label="Token draft mode">
                      <button type="button" class="seg-btn ${state.tokenStageMode === 'base' ? 'active' : ''}" role="radio" aria-checked="${state.tokenStageMode === 'base'}" data-token-stage-mode="base" data-tip="Base app||Temporarily hides Draft changes to inspect the untouched app.">Base</button>
                      <button type="button" class="seg-btn ${state.tokenStageMode === 'draft' ? 'active' : ''}" role="radio" aria-checked="${state.tokenStageMode === 'draft'}" data-token-stage-mode="draft" data-tip="Live Draft||Applies Token Lab edits at 60fps.">Draft${draftCnt > 0 ? '<span class="tr-mode-dot" aria-hidden="true"></span>' : ''}</button>
                      <button type="button" class="seg-btn ${state.tokenStageMode === 'compare' ? 'active' : ''}" role="radio" aria-checked="${state.tokenStageMode === 'compare'}" data-token-stage-mode="compare" data-tip="Compare Base vs Draft||Hold Space or click to peek Base vs Draft.">Compare</button>
                    </div>`;
                  })()
                : ''
            }
            ${
              (isVariantCompareActive || isDevCompareActive || state.compareMode) && state.boardEdition !== 'free'
                ? (() => {
                    const ruUi = String(state.locale || '').toLowerCase().startsWith('ru');
                    return `<button type="button" class="seg-btn route-ctrl-btn compare-pr-copy-btn" data-copy-pr-compare="1" data-tip="${ruUi ? 'Скопировать таблицу До/После для GitHub PR' : 'Copy Before/After Markdown table for GitHub PR'}">${icon('copy', 'ic-xs')}<span>${ruUi ? 'PR-таблица' : 'Copy PR'}</span></button>`;
                  })()
                : ''
            }
            ${
              effectiveStage === 'live' && activeLiveSource === 'app'
                ? `<button type="button" class="btn route-ctrl-btn ${hasRouteDrift && !driftMatchedScreen ? 'btn-primary' : 'btn-ghost'}${hasRouteDrift ? '' : ' btn-icon'}" data-reset-iframe="1" aria-label="Reload screen" data-tip="Reload screen||Resets the live frame to ${esc(formatRouteLabel(expectedAppRoute))}.">${icon('rotate', 'ic-sm')}${hasRouteDrift ? '<span>Reset</span>' : ''}</button>`
                : ''
            }
            ${
              effectiveStage === 'live' && hasAppPreview && hasLiveStory
                ? `<div class="seg seg-source" role="group" aria-label="Live preview source">
                    <button type="button" class="seg-btn ${activeLiveSource === 'app' ? 'active' : ''}" data-live-source="app" data-tip="Live app||Full interactive screen with data.">App</button>
                    <button type="button" class="seg-btn ${activeLiveSource === 'storybook' ? 'active' : ''}" data-live-source="storybook" data-tip="Storybook||Isolated UI component.">Storybook</button>
                  </div>`
                : ''
            }
            ${renderComponents(sc)}
            ${isVariantCompareActive ? '' : renderApproval(sc)}
          </div>
        </div>`;
}

function renderStateDropdown(sc, presets, activePreset) {
  const open = state.openPopover === 'screen-states';
  const items = presets.length ? presets : [{ id: 'populated', label: 'Populated' }, { id: 'empty', label: 'Empty' }];
  const active = activePreset || items.find(item => item.id === state.demoMode) || items[0];
  const attr = presets.length ? 'data-select-preset' : 'data-demo-mode';
  const missing = open ? renderMissingStateSlotsHtml(sc) : '';
  return `<div class="popover-anchor vm-popover-anchor">
    <button type="button" class="seg-btn route-ctrl-btn vm-state-btn ${open ? 'active' : ''}"
      data-toggle-popover="screen-states" aria-expanded="${open}" aria-haspopup="menu" data-tip="${state.compareMode ? 'Screen state' : 'Screen state||Cycle states with D or Shift+D'}">
      ${icon('layers', 'ic-xs')}
      <span class="route-ctrl-kicker">State</span>
      <span class="route-ctrl-val">${esc(active.label || active.id)}</span>
      <kbd class="tr-route-hk" aria-hidden="true">D</kbd>
      ${icon('chevronDown', 'ic-xs')}
    </button>
    ${open ? `<div class="board-popover route-ctrl-popover vm-presets-popover" role="menu" aria-label="Screen states">
      <div class="popover-label">Screen state (${items.length})</div>
      ${items.map(item => {
        const selected = item.id === active.id;
        return `<button type="button" role="menuitemradio" aria-checked="${selected}"
          class="popover-item vm-state-item ${selected ? 'active' : ''}" ${attr}="${esc(item.id)}">
          <span class="vm-state-item-label">${esc(item.label || item.id)}</span>
          ${selected ? icon('check', 'ic-xs') : ''}
        </button>`;
      }).join('')}
      ${missing ? `<div class="popover-divider"></div><div class="vm-missing-slots-wrap">${missing}</div>` : ''}
    </div>` : ''}
  </div>`;
}
