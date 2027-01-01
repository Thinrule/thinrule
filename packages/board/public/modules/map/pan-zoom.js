import { $ } from '../core/dom.js';
import { state } from '../core/store.js';
import { renderTopbar } from '../stage/topbar.js';
import { scheduleStorybookMapThumbsHydration } from './pool.js';

export function bindMapPanZoom() {
  const vp = $('map-viewport');
  if (!vp) return;
  scheduleStorybookMapThumbsHydration(vp, 60);
  vp.addEventListener(
    'scroll',
    () => scheduleStorybookMapThumbsHydration(vp, 180),
    { passive: true }
  );
  vp.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        if (document.documentElement.dataset.embed === '1' && !vp.matches(':hover')) return;
        e.preventDefault();
        state.mapZoom = Math.max(0.45, Math.min(1.5, Math.round((state.mapZoom + (e.deltaY < 0 ? 0.1 : -0.1)) * 20) / 20));
        renderTopbar();
        const canvas = vp.querySelector('.map-canvas');
        if (canvas) {
          canvas.style.transform = `scale(${state.mapZoom})`;
          const shell = canvas.closest('.map-canvas-shell');
          const baseW = Number(canvas.dataset.baseW || 0);
          const baseH = Number(canvas.dataset.baseH || 0);
          if (shell && baseW > 0 && baseH > 0) {
            shell.style.inlineSize = `${Math.round(baseW * state.mapZoom)}px`;
            shell.style.blockSize = `${Math.round(baseH * state.mapZoom)}px`;
          }
        }
        const zoomLabel = $('map-zoom-label');
        if (zoomLabel) zoomLabel.textContent = `${Math.round(state.mapZoom * 100)}%`;
        scheduleStorybookMapThumbsHydration(vp, 220);
      }
    },
    { passive: false }
  );

  let panning = false;
  let sx = 0;
  let sy = 0;
  let sl = 0;
  let st = 0;
  vp.addEventListener('mousedown', (e) => {
    if (e.target.closest('.map-card')) return;
    panning = true;
    sx = e.clientX;
    sy = e.clientY;
    sl = vp.scrollLeft;
    st = vp.scrollTop;
    vp.classList.add('panning');
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', finish);
    window.addEventListener('blur', finish);
  });
  const move = (e) => {
    if (!panning) return;
    vp.scrollLeft = sl - (e.clientX - sx);
    vp.scrollTop = st - (e.clientY - sy);
  };
  const finish = () => {
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', finish);
    window.removeEventListener('blur', finish);
    if (!panning) return;
    panning = false;
    vp.classList.remove('panning');
    scheduleStorybookMapThumbsHydration(vp, 120);
  };
}
