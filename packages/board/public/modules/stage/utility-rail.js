import { BOARD_LOCALES, applyBoardI18n, getLocaleMeta } from '../../i18n.js';
import { $, esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { icon } from '../utils/icons.js';
import { isMobileViewport } from '../utils/viewport.js';

export function createUtilityRail({
  brainPillHtml, changesPopoverHtml, themeBtnHtml,
  accountPopoverHtml,
}) {
  const renderLangRailHtml = () => {
    const isOpen = state.openPopover === 'lang';
    const curLoc = getLocaleMeta(state.locale);
    return `
      <div class="popover-anchor rail-popover-anchor is-bottom">
        <button type="button" class="btn btn-ghost btn-icon rail-icon-btn rail-lang-btn ${isOpen ? 'active' : ''}" data-toggle-popover="lang" aria-expanded="${isOpen}" aria-label="Interface language (${esc(curLoc.native)})" data-tip="Interface language: ${esc(curLoc.native)}||Switch board UI across 10 languages. Comments stay in their original language.">
          <span class="rail-lang-code" data-i18n-skip="1">${esc(curLoc.short || curLoc.code.toUpperCase())}</span>
        </button>
        ${
          isOpen
            ? `<div class="board-popover rail-popover-left lang-popover" role="menu" aria-label="Interface language">
                <div class="popover-label">Interface language</div>
                <div class="lang-grid">
                  ${BOARD_LOCALES.map((loc) => {
                    const active = loc.code === curLoc.code;
                    return `<button type="button" class="lang-item ${active ? 'active' : ''}" role="menuitemradio" aria-checked="${active}" data-set-locale="${esc(loc.code)}">
                      <span class="lang-item-code" data-i18n-skip="1">${esc(loc.short || loc.code.toUpperCase())}</span>
                      <span class="lang-pop-native" data-i18n-skip="1">${esc(loc.native)}</span>
                      ${active ? '<span class="lang-item-check" aria-hidden="true">✓</span>' : ''}
                    </button>`;
                  }).join('')}
                </div>
              </div>`
            : ''
        }
      </div>
    `;
  };

  const renderUtilityRail = () => {
    const railEl = $('utility-rail');
    if (!railEl) return;
    const isInbox = state.level === 'inbox';
    const isFullCanvas = Boolean(state.hideLeftRail && state.hideRightDrawer);
    const shortcutsRailHtml = `
      <div class="popover-anchor rail-popover-anchor is-bottom">
        <button type="button" class="btn btn-ghost btn-icon rail-icon-btn ${state.openPopover === 'rail-shortcuts' ? 'active' : ''}" data-toggle-popover="rail-shortcuts" aria-expanded="${state.openPopover === 'rail-shortcuts'}" aria-label="Keyboard shortcuts" data-tip="Keyboard shortcuts (?)||V, C, E, H, A, B, S, F, M, [, ], ⌘Z.">
          ${icon('help', 'ic')}
        </button>
        ${
          state.openPopover === 'rail-shortcuts'
            ? `<div class="shortcuts-popover" role="dialog" aria-label="Keyboard shortcuts">
                <div class="shortcuts-title">Keyboard shortcuts</div>
                <div class="shortcut-row"><span>Interact mode</span><kbd>V</kbd></div>
                <div class="shortcut-row"><span>Comment mode</span><kbd>C</kbd></div>
                <div class="shortcut-row"><span>Edit text in place</span><kbd>E</kbd></div>
                <div class="shortcut-row"><span>Clean View</span><kbd>H</kbd></div>
                <div class="shortcut-row"><span>Approve screen</span><kbd>A</kbd></div>
                <div class="shortcut-row"><span>Role / State / Theme</span><kbd>R / D / T</kbd></div>
                <div class="shortcut-row"><span>Design vs Dev</span><kbd>X</kbd></div>
                <div class="shortcut-row"><span>Compare variants</span><kbd>B</kbd></div>
                <div class="shortcut-row"><span>Zoom / Fit</span><span><kbd>\u2318+</kbd> <kbd>\u2318-</kbd> <kbd>\u23180</kbd></span></div>
                <div class="shortcut-row"><span>Undo</span><kbd>\u2318Z</kbd></div>
                <div class="shortcut-row"><span>Info strip (Story)</span><kbd>S</kbd></div>
                <div class="shortcut-row"><span>Side panels</span><span><kbd>[</kbd> <kbd>]</kbd></span></div>
                <div class="shortcut-row"><span>Fullscreen</span><kbd>F</kbd></div>
                <div class="shortcut-row"><span>Hardware sound ON / Mute</span><kbd>M</kbd></div>
                <div class="shortcut-row"><span>Prev / Next screen</span><span><kbd>&larr;</kbd> <kbd>&rarr;</kbd></span></div>
                <div class="shortcut-row"><span>Back to map</span><kbd>Esc</kbd></div>
              </div>`
            : ''
        }
      </div>
    `;

    const isNarrowOverlay = isMobileViewport();
    const isWideDesktopMap = typeof window !== 'undefined' && window.innerWidth >= 1280;
    const mapLiveCount = (state.comments || []).filter((c) => c && c.bucket !== 'claude-archive').length;
    const isMapCommentsOpen = isNarrowOverlay
      ? state.mobileDrawer === 'comments'
      : !state.hideRightDrawer && ((isWideDesktopMap && mapLiveCount > 0) || Boolean(state.rightDrawerUserToggled));
    const isLeftRailActive = isNarrowOverlay ? state.mobileDrawer === 'nav' : !state.hideLeftRail;
    const isRightRailActive = isInbox
      ? isNarrowOverlay
        ? state.mobileDrawer === 'comments'
        : !state.hideRightDrawer
      : isMapCommentsOpen;
    const isFullRailActive = isNarrowOverlay ? !state.mobileDrawer : isFullCanvas;

    railEl.innerHTML = `
      <div class="utility-rail-group is-top">
        ${
          isInbox
            ? `<button type="button" class="btn btn-ghost btn-icon rail-icon-btn ${isFullRailActive ? 'active' : ''}" data-toggle-fullscreen="1" aria-label="Fullscreen canvas" data-tip="Fullscreen canvas (F)||Hide both sidebars to focus on the canvas.">${icon(isFullRailActive ? 'minimize' : 'maximize', 'ic')}</button>
               <button type="button" class="btn btn-ghost btn-icon rail-icon-btn ${isLeftRailActive ? 'active' : ''}" data-toggle-left="1" aria-label="Screen map" data-tip="Screen map ([)||Show or hide the screen tree and Storybook.">${icon('map', 'ic')}</button>
               <button type="button" class="btn btn-ghost btn-icon rail-icon-btn ${isRightRailActive ? 'active' : ''}" data-toggle-right="1" aria-label="Comments panel" data-tip="Comments (])||Show or hide comments, spec, and code.">${icon('message', 'ic')}</button>
               <span class="utility-rail-sep" aria-hidden="true"></span>`
            : `<button type="button" class="btn btn-ghost btn-icon rail-icon-btn ${isFullRailActive ? 'active' : ''}" data-toggle-fullscreen="1" aria-label="Fullscreen canvas" data-tip="Fullscreen canvas (F)||Hide both sidebars to focus on the canvas.">${icon(isFullRailActive ? 'minimize' : 'maximize', 'ic')}</button>
               <button type="button" class="btn btn-ghost btn-icon rail-icon-btn ${isLeftRailActive ? 'active' : ''}" data-toggle-left="1" aria-label="Screen map" data-tip="Screen map ([)||Show or hide the screen tree and Storybook.">${icon('map', 'ic')}</button>
               <button type="button" class="btn btn-ghost btn-icon rail-icon-btn ${isRightRailActive ? 'active' : ''}" data-toggle-right="1" aria-label="Comments panel" data-tip="All comments (])||Show or hide all project comments on the screen map.">${icon('message', 'ic')}</button>
               <span class="utility-rail-sep" aria-hidden="true"></span>`
        }
        ${brainPillHtml}
        ${changesPopoverHtml}
      </div>
      <div class="utility-rail-group is-bottom">
        ${themeBtnHtml}
        ${renderLangRailHtml()}
        ${shortcutsRailHtml}
        ${accountPopoverHtml}
      </div>
    `;
    applyBoardI18n(railEl, state.locale);
  };
  return renderUtilityRail;
}
