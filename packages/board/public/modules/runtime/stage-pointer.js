import { $ } from '../core/dom.js';
import { bindPanelResizing } from '../core/panels.js';
import { buildBoardScreenHref } from '../navigation/deep-links.js';
import { clearPinRegionCursorHole, updatePinRegionCursorHole } from '../pins/cursor.js';

export function bindStagePointer() {
  // Radial cursor spotlight hole through comment highlight tint & border in interact mode (V)

  document.addEventListener(
    'pointermove',
    (e) => {
      const box = $('live-frame-box');
      if (!box) return;
      if (e.target && typeof e.target.closest === 'function' && e.target.closest('.inbox-drawer, .inbox-filmstrip, .pin-badge')) {
        clearPinRegionCursorHole();
        return;
      }
      const br = box.getBoundingClientRect();
      if (e.clientX >= br.left - 240 && e.clientX <= br.right + 240 && e.clientY >= br.top - 240 && e.clientY <= br.bottom + 240) {
        updatePinRegionCursorHole(e.clientX, e.clientY);
      } else {
        clearPinRegionCursorHole();
      }
    },
    { passive: true }
  );
  document.documentElement.addEventListener('pointerleave', () => clearPinRegionCursorHole(), { passive: true });
  window.addEventListener('blur', () => clearPinRegionCursorHole(), { passive: true });

  bindPanelResizing();

  document.addEventListener('auxclick', (e) => {
    if (e.button !== 1) return;
    const t = e.target;
    if (!t || typeof t.closest !== 'function') return;
    const selScr = t.closest('[data-select-screen]');
    if (selScr) {
      e.preventDefault();
      window.open(buildBoardScreenHref(selScr.dataset.selectScreen), '_blank', 'noopener');
      return;
    }
    const mapCard = t.closest('.map-card[data-open-inbox], .map-card[data-open-screen]');
    if (mapCard) {
      e.preventDefault();
      window.open(buildBoardScreenHref(mapCard.dataset.openInbox || mapCard.dataset.openScreen), '_blank', 'noopener');
    }
  });
}
