import { $ } from '../core/dom.js';

let cursorHoleRaf = 0;
let pendingHolePoint = null;
let lastHolePoint = null;
export let lastHoleUpdateTs = 0;

function applyPinRegionCursorHole(clientX, clientY) {
  const overlay = $('live-overlay');
  if (!overlay || !overlay.classList.contains('mode-interact')) return;
  const regions = overlay.querySelectorAll('.pin-region');
  if (!regions.length) return;
  for (const reg of regions) {
    const r = reg.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    reg.style.setProperty('--cx', `${Math.round(clientX - r.left)}px`);
    reg.style.setProperty('--cy', `${Math.round(clientY - r.top)}px`);
    reg.classList.add('has-cursor-hole');
  }
}

export function updatePinRegionCursorHole(clientX, clientY) {
  lastHolePoint = { clientX, clientY };
  lastHoleUpdateTs = performance.now();
  pendingHolePoint = lastHolePoint;
  if (cursorHoleRaf) return;
  cursorHoleRaf = requestAnimationFrame(() => {
    cursorHoleRaf = 0;
    if (!pendingHolePoint) return;
    applyPinRegionCursorHole(pendingHolePoint.clientX, pendingHolePoint.clientY);
  });
}

export function reapplyPinRegionCursorHole() {
  if (!lastHolePoint) return;
  applyPinRegionCursorHole(lastHolePoint.clientX, lastHolePoint.clientY);
}

export function clearPinRegionCursorHole() {
  pendingHolePoint = null;
  lastHolePoint = null;
  const overlay = $('live-overlay');
  if (!overlay) return;
  for (const reg of overlay.querySelectorAll('.pin-region.has-cursor-hole')) {
    reg.classList.remove('has-cursor-hole');
  }
}
