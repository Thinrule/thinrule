import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { isStoryBarVisibleForScreen } from '../navigation/entries.js';
import { icon } from '../utils/icons.js';
import { VIEWPORT_PRESETS } from '../utils/viewport.js';
import { renderLiveOnlyDockEditHtml, renderLiveOnlyDockViewportsHtml } from './live-only-preview.js';

export function renderCanvasDock({
  prevScreen, nextScreen, isTwoUpActive, isCompareActive, effectiveStage,
  desktopZoomLabel, lastUndo, sc, isFullCanvas, mobileZoomLabel,
}) {
  return `        <div class="canvas-dock" role="toolbar" aria-label="Stage tools">
          <div class="canvas-dock-nav" role="group" aria-label="Navigate screens">
            <button type="button" class="btn btn-ghost btn-icon" data-nav-screen="prev" ${prevScreen ? '' : 'disabled'} aria-label="Previous screen" data-dock-hk="←" data-tip="${prevScreen ? `Previous: ${esc(prevScreen.title)} (\u2190)` : 'First screen'}">${icon('back', 'ic-sm')}</button>
            <button type="button" class="btn btn-ghost btn-icon" data-nav-screen="next" ${nextScreen ? '' : 'disabled'} aria-label="Next screen" data-dock-hk="→" data-tip="${nextScreen ? `Next: ${esc(nextScreen.title)} (\u2192)` : 'Last screen'}">${icon('forward', 'ic-sm')}</button>
          </div>
          <span class="canvas-dock-sep" aria-hidden="true"></span>
          <div class="seg" role="group" aria-label="Interaction mode">
            <button type="button" class="seg-btn ${isTwoUpActive || (!isCompareActive && state.cursorMode === 'interact' && state.showPinsInInteract) ? 'active' : ''}" data-cursor="interact" aria-label="Interact" data-dock-hk="V" data-tip="Interact (V)||Clicks and scroll pass directly into the live app.">
              ${icon('pointer', 'ic-sm')}<span class="dock-mode-label">Click</span><kbd class="hk">V</kbd>
            </button>
            <button type="button" class="seg-btn ${!isCompareActive && state.cursorMode === 'comment' ? 'active-owner' : ''}" data-cursor="comment" aria-label="Comment" data-dock-hk="C" data-tip="Comment (C)||Click to drop a pin or drag to highlight a region.">
              ${icon('pin', 'ic-sm')}<span class="dock-mode-label">Pin</span><kbd class="hk">C</kbd>
            </button>
            ${
              effectiveStage === 'live'
                ? `<button type="button" class="seg-btn ${!isCompareActive && state.cursorMode === 'edit_text' ? 'active-edit' : ''}" data-cursor="edit_text" aria-label="Edit text" data-dock-hk="E" data-tip="Edit text (E)||Click any text on the live screen to rewrite it in place.||Stays visible as a draft and sends a structured edit to your agent.">
                    ${icon('type', 'ic-sm')}<span class="dock-mode-label">Edit</span><kbd class="hk">E</kbd>
                  </button>`
                : renderLiveOnlyDockEditHtml()
            }
            <button type="button" class="seg-btn dock-eye-btn ${!isCompareActive && !state.showPinsInInteract && state.cursorMode === 'interact' ? 'active' : ''}" data-toggle-clean-view="1" data-dock-hk="H" aria-pressed="${!isCompareActive && !state.showPinsInInteract && state.cursorMode === 'interact'}" aria-label="${!state.showPinsInInteract ? 'Show pins and drawer' : 'Clean View without pins'}" data-tip="${!state.showPinsInInteract ? 'Clean View active (H)||Restore pins and right panel.' : 'Clean View (H)||Hide pins and right panel to inspect the screen cleanly.'}">
              ${icon(state.showPinsInInteract ? 'eye' : 'eyeOff', 'ic-sm')}
            </button>
          </div>
          <span class="canvas-dock-sep" aria-hidden="true"></span>
          ${
            effectiveStage === 'live' && !isTwoUpActive
              ? (() => {
                  const vpObj = VIEWPORT_PRESETS.find((v) => v.id === state.viewportPreset);
                  const isAuto = state.viewportPreset === 'auto';
                  const vpLabel = isAuto
                    ? `Auto · ${Math.round(state.viewportW || 1440)}\u00D7${Math.round(state.viewportH || 900)}`
                    : `${Math.round(state.viewportW || 1440)}\u00D7${Math.round(state.viewportH || (vpObj?.displayH || 900))}`;
                  const isDesktopGroup = ['auto', 'laptop', 'desktop27', 'desktop27q'].includes(state.viewportPreset);
                  return `
                    <div class="popover-anchor dock-vp-group">
                      <div class="seg dock-vp-seg" role="group" aria-label="Viewport size">
                        <button type="button" class="seg-btn dock-vp-icon-btn ${state.viewportPreset === 'mobile' ? 'active' : ''}" data-select-viewport="mobile" aria-label="Mobile 390x844" data-tip="Mobile (390\u00D7844)">
                          ${icon('smartphone', 'ic-sm')}
                        </button>
                        <button type="button" class="seg-btn dock-vp-icon-btn ${state.viewportPreset === 'ipad' ? 'active' : ''}" data-select-viewport="ipad" aria-label="Tablet 768x1024" data-tip="Tablet (768\u00D71024)">
                          ${icon('tablet', 'ic-sm')}
                        </button>
                        <button type="button" class="seg-btn dock-vp-icon-btn ${isDesktopGroup ? 'active' : ''}" data-select-viewport="auto" aria-label="Auto Fill Desktop" data-tip="Auto (Fill)||Fills available stage width and height at 100% scale.">
                          ${icon('monitor', 'ic-sm')}
                        </button>
                        <button type="button" class="seg-btn dock-vp-btn ${state.viewportPreset !== 'auto' ? 'active-vp' : ''}" data-toggle-popover="viewport" aria-label="Viewport presets" aria-expanded="${state.openPopover === 'viewport'}" data-tip="Viewport presets||Auto (Fill) adapts to your monitor, or pick a fixed device size.">
                          <span class="mono dock-vp-label">${esc(vpLabel)}</span>${icon('chevronDown', 'ic-xs')}
                        </button>
                      </div>
                      ${
                        state.openPopover === 'viewport'
                          ? `<div class="board-popover board-popover-up board-popover-viewport" role="menu" aria-label="Viewport presets">
                              <div class="popover-label">Viewport</div>
                              ${VIEWPORT_PRESETS.map(
                                (vp) => `
                                  <button type="button" class="popover-item ${state.viewportPreset === vp.id ? 'active' : ''}" data-select-viewport="${esc(vp.id)}">
                                    <span class="popover-item-left">${icon(vp.icon, 'ic-sm')}<span>${esc(vp.label)}</span></span>
                                    <span class="mono">${vp.w ? `${vp.w}\u00D7${vp.h || vp.displayH}` : esc(vp.displayLabel || 'Fill')}</span>
                                  </button>
                                `
                              ).join('')}
                              <div class="popover-divider"></div>
                              <div class="vp-popover-hint">Drag frame edges or double-click to reset to Auto (Fill)</div>
                            </div>`
                          : ''
                      }
                    </div>
                    <span class="canvas-dock-sep" aria-hidden="true"></span>
                  `;
                })()
              : !isTwoUpActive
                ? renderLiveOnlyDockViewportsHtml()
                : ''
          }
          ${
            !isTwoUpActive
              ? `<div class="seg" role="group" aria-label="Stage zoom">
                  <button type="button" class="seg-btn dock-zoom-step" data-screen-zoom="out" aria-label="Zoom out" data-tip="Zoom out (\u2318-)">&minus;</button>
                  <button type="button" class="seg-btn active" data-screen-zoom="fit" data-dock-hk="⌘0" data-tip="Reset zoom (\u23180)">${desktopZoomLabel}</button>
                  <button type="button" class="seg-btn dock-zoom-step" data-screen-zoom="in" aria-label="Zoom in" data-tip="Zoom in (\u2318+)">+</button>
                </div>
                <span class="canvas-dock-sep" aria-hidden="true"></span>`
              : ''
          }
          <button type="button" class="btn btn-ghost btn-icon ${lastUndo ? '' : 'dock-btn-muted'}" data-undo-action="1" ${lastUndo ? '' : 'disabled'} aria-label="Undo" data-dock-hk="⌘Z" data-tip="${lastUndo ? `Undo: ${esc(lastUndo.label)} (\u2318Z)` : 'Undo (\u2318Z)'}">
            ${icon('undo', 'ic')}
          </button>
          ${(() => {
            const ccOn = isStoryBarVisibleForScreen(sc) && !isCompareActive;
            return `<button type="button" class="btn btn-ghost dock-cc-btn ${ccOn ? 'is-on' : ''}" data-toggle-story-cc="1" aria-pressed="${ccOn}" aria-label="Toggle screen story" data-dock-hk="S" data-tip="${ccOn ? 'Hide screen story (S)' : 'Show screen story (S)'}">
              <span class="dock-cc-badge">CC</span>
            </button>`;
          })()}
          <div class="popover-anchor dock-more-anchor">
            <button type="button" class="btn btn-ghost btn-icon dock-more-btn ${state.openPopover === 'dock-more' || state.showDockHotkeys ? 'active' : ''}" data-toggle-popover="dock-more" aria-expanded="${state.openPopover === 'dock-more'}" aria-label="Toolbar settings" data-tip="Toolbar settings||Show or hide hotkey hints above controls.">
              ${icon('more', 'ic')}
            </button>
            ${
              state.openPopover === 'dock-more'
                ? `<div class="board-popover board-popover-up dock-more-popover" role="menu" aria-label="Toolbar settings">
                    <div class="popover-label">Toolbar options</div>
                    <button type="button" class="popover-item dock-hotkey-toggle-item ${state.showDockHotkeys ? 'active' : ''}" data-toggle-dock-hotkeys="1" role="switch" aria-checked="${state.showDockHotkeys}">
                      <span class="dock-more-item-text">
                        <span>Show hotkeys</span>
                        <span class="dock-more-item-sub">Show key badges above buttons</span>
                      </span>
                      <span class="dock-switch ${state.showDockHotkeys ? 'is-on' : ''}" aria-hidden="true"><span class="dock-switch-thumb"></span></span>
                    </button>
                  </div>`
                : ''
            }
          </div>
        </div>

        <div class="mobile-stage-bar" role="toolbar" aria-label="Stage controls">
          <div class="seg" role="group" aria-label="Mode">
            <button type="button" class="seg-btn ${state.cursorMode === 'interact' ? 'active' : ''}" data-cursor="interact">${icon('pointer', 'ic-sm')}<span>Interact</span></button>
            <button type="button" class="seg-btn ${state.cursorMode === 'comment' ? 'active-owner' : ''}" data-cursor="comment">${icon('pin', 'ic-sm')}<span>Comment</span></button>
            ${effectiveStage === 'live' ? `<button type="button" class="seg-btn ${state.cursorMode === 'edit_text' ? 'active-edit' : ''}" data-cursor="edit_text">${icon('type', 'ic-sm')}<span>Edit</span></button>` : ''}
          </div>
          <div class="seg" role="group" aria-label="Zoom">
            <button type="button" class="seg-btn" data-screen-zoom="out" aria-label="Zoom out">&minus;</button>
            <button type="button" class="seg-btn active" data-screen-zoom="fit">${mobileZoomLabel}</button>
            <button type="button" class="seg-btn" data-screen-zoom="in" aria-label="Zoom in">+</button>
          </div>
        </div>`;
}
