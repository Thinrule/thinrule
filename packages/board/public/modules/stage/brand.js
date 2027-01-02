import { esc } from '../core/dom.js';
import { ALL_PRODUCT_VIEW } from '../core/state.js';
import { state } from '../core/store.js';
import { cleanVariantGroupTitle } from '../navigation/entries.js';
import { getOwnerPendingBatchComments } from '../utils/comments.js';
import { icon } from '../utils/icons.js';

export function renderThinruleBrandBtnHtml(isMap = false) {
  const projTitle = state.projectMeta?.title || 'Thinrule';
  const tip = isMap
    ? `Thinrule · ${projTitle}||Reset filters and return to the full workspace map.`
    : `Back to ${projTitle} map (Esc)||Return to the spatial screen canvas.`;
  return `
    <button type="button" class="vp-brand-btn thinrule-brand-btn" ${isMap ? `data-select-sub="${ALL_PRODUCT_VIEW}"` : 'data-back-map="1"'} aria-label="Thinrule · Workspace Map" data-tip="${esc(tip)}">
      <svg class="vp-brand-svg tr-anim-logo" viewBox="0 0 32 32" width="20" height="20" fill="none" aria-hidden="true">
        <path class="k-guide" d="M6.6 1V31M1 6.6H31" stroke="#EF5347" stroke-width="0.9" stroke-dasharray="2 2"></path>
        <rect class="k-bar-x" x="12.4" y="3" width="16.6" height="7.2" rx="2.3" fill="currentColor"></rect>
        <rect class="k-bar-y" x="3" y="12.4" width="7.2" height="16.6" rx="2.3" fill="currentColor"></rect>
        <rect class="k-piece k-top-a" x="12.4" y="3" width="7.2" height="7.2" rx="2.3" fill="currentColor"></rect>
        <rect class="k-piece k-top-b" x="21.8" y="3" width="7.2" height="7.2" rx="2.3" fill="currentColor"></rect>
        <rect class="k-piece k-left-a" x="3" y="12.4" width="7.2" height="7.2" rx="2.3" fill="currentColor"></rect>
        <rect class="k-piece k-left-b" x="3" y="21.8" width="7.2" height="7.2" rx="2.3" fill="currentColor"></rect>
        <rect class="k-piece k-mid" x="12.4" y="12.4" width="7.2" height="7.2" rx="2.3" fill="currentColor"></rect>
        <rect class="k-piece k-tail" x="21.8" y="21.8" width="7.2" height="7.2" rx="2.3" fill="currentColor"></rect>
        <rect class="k-red-sq" x="3" y="3" width="7.2" height="7.2" rx="2.2" fill="#EF5347"></rect>
        <path class="k-red-dot" fill-rule="evenodd" d="M6.6 2.4A4.2 4.2 0 1 0 6.6 10.8A4.2 4.2 0 1 0 6.6 2.4ZM6.6 5.15A1.45 1.45 0 1 1 6.6 8.05A1.45 1.45 0 1 1 6.6 5.15Z" fill="#EF5347"></path>
      </svg>
    </button>
  `;
}

export function replayThinruleLogoMark(svg) {
  if (!svg || !svg.classList) return;
  svg.classList.remove('is-playing');
  void svg.getBoundingClientRect();
  svg.classList.add('is-playing');
}

export function renderProjectDropdownHtml(popoverKey = 'projects-menu', includeAllMapItem = false) {
  const projTitle = state.projectMeta?.title || 'Relay Cloud';
  const pendingOwnerCount = getOwnerPendingBatchComments().length;
  const projectsList =
    Array.isArray(state.projects) && state.projects.length > 0
      ? state.projects
      : [{ id: state.projectId || 'demo', title: projTitle, pendingOwnerCount: 0, readyForReviewCount: 0 }];

  return `
    <div class="popover-anchor tb-project-anchor">
      <button type="button" class="tb-crumb-btn tb-project-dropdown" data-toggle-popover="${esc(popoverKey)}" aria-expanded="${state.openPopover === popoverKey}" data-tip="Project switcher||Switch between configured workspaces.||Each workspace keeps its own map, threads, and comment batch.">
        <span>${esc(projTitle)}</span>
        ${icon('chevronDown', 'ic-sm')}
      </button>
      ${
        state.openPopover === popoverKey
          ? `<div class="board-popover board-popover-left" role="menu" aria-label="Workspaces">
              <div class="popover-label">Workspaces</div>
              ${projectsList
                .map((proj) => {
                  const isAct = proj.id === state.projectId;
                  const bCount = isAct ? pendingOwnerCount : Number(proj.pendingOwnerCount || proj.readyForReviewCount || 0);
                  return `<button type="button" class="popover-item ${isAct ? 'active' : ''}" data-switch-project="${esc(proj.id)}">
                    <span class="popover-item-left">${isAct ? icon('check', 'ic-sm') : '<span style="inline-size:13px;"></span>'}<span>${esc(proj.title)}</span></span>
                    ${bCount > 0 ? `<span class="proj-tab-badge">${bCount}</span>` : `<span class="mono">${proj.screenCount || ''}</span>`}
                  </button>`;
                })
                .join('')}
              ${
                includeAllMapItem
                  ? `<div class="popover-divider"></div>
                     <button type="button" class="popover-item" data-back-map-sub="${ALL_PRODUCT_VIEW}">
                       <span class="popover-item-left">${icon('map', 'ic-sm')}<span>Full map · ${esc(projTitle)}</span></span>
                     </button>`
                  : ''
              }
            </div>`
          : ''
      }
    </div>
  `;
}

export function renderScreenInfoPopoverHtml(sc) {
  if (!sc) return '';
  const spec = sc.featureSpecId ? state.featureSpecs?.[sc.featureSpecId] : null;
  const slice = sc.sliceId ? state.sliceDependencies?.[sc.sliceId] : null;
  const files = sc.dependencies?.filesOwned?.length ? sc.dependencies.filesOwned : slice?.filesOwned || [];
  const goal = spec?.goal || spec?.purpose || sc.summary || '';
  const decisions = Array.isArray(spec?.decisions) ? spec.decisions.slice(0, 3) : [];
  if (!sc.route && !goal && files.length === 0 && decisions.length === 0) return '';
  return `
    <div class="popover-anchor">
      <button type="button" class="btn btn-ghost btn-icon ${state.openPopover === 'screen-info' ? 'active' : ''}" data-toggle-popover="screen-info" aria-label="Screen details" aria-expanded="${state.openPopover === 'screen-info'}" data-tip="Screen details||Route, goal, and owned files.">
        ${icon('info', 'ic-sm')}
      </button>
      ${
        state.openPopover === 'screen-info'
          ? `<div class="board-popover screen-info-popover" role="dialog" aria-label="Screen details">
              <div class="popover-label">${esc(cleanVariantGroupTitle(sc))}</div>
              <div class="tr-kv-card">
                ${sc.route ? `<div class="tr-kv-row"><span class="tr-kv-key">Route</span><span class="tr-kv-val is-mono">${esc(sc.route)}</span></div>` : ''}
                ${sc.liveAppUrl ? `<div class="tr-kv-row"><span class="tr-kv-key">URL</span><span class="tr-kv-val is-mono">${esc(sc.liveAppUrl)}</span></div>` : ''}
              </div>
              ${goal ? `<p class="screen-info-goal">${esc(goal)}</p>` : ''}
              ${
                decisions.length > 0
                  ? `<div class="screen-info-block">
                      <div class="screen-info-sub">Decisions</div>
                      ${decisions
                        .map((d) =>
                          typeof d === 'string'
                            ? `<div class="screen-info-dec">${esc(d)}</div>`
                            : `<div class="screen-info-dec"><strong>${esc(d.title || '')}</strong>${d.chosen ? ` - ${esc(d.chosen)}` : ''}</div>`
                        )
                        .join('')}
                    </div>`
                  : ''
              }
              ${
                files.length > 0
                  ? `<div class="screen-info-block">
                      <div class="screen-info-sub">Owned files</div>
                      <div class="dev-chips">${files.map((f) => `<span class="dev-code">${esc(f)}</span>`).join('')}</div>
                    </div>`
                  : ''
              }
            </div>`
          : ''
      }
    </div>
  `;
}
