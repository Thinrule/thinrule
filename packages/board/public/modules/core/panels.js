import { isMobileViewport } from '../utils/viewport.js';
import { toast } from './dom.js';
import { actions } from './actions.js';
import { preferences } from './state.js';

export function bindPanelResizing() {
  const PANEL_CFG = {
    left: { cssVar: '--user-left-rail-w', storageKey: 'thinrule_board_left_w', min: 180, max: 480, maxRatio: 0.42 },
    right: { cssVar: '--user-right-drawer-w', storageKey: 'thinrule_board_right_w', min: 260, max: 720, maxRatio: 0.56 },
    'map-left': { cssVar: '--user-map-rail-w', storageKey: 'thinrule_board_map_left_w', min: 180, max: 480, maxRatio: 0.42 },
  };

  function clampPanelWidth(kind, rawW) {
    const cfg = PANEL_CFG[kind];
    if (!cfg) return rawW;
    const vw = window.innerWidth || 1440;
    let maxAllowed = Math.min(cfg.max, Math.floor(vw * cfg.maxRatio));
    if (kind === 'left' || kind === 'right') {
      const layout = document.querySelector('.inbox-layout');
      const otherHidden = kind === 'left' ? layout?.classList.contains('hide-right') : layout?.classList.contains('hide-left');
      const otherEl = kind === 'left' ? document.querySelector('.inbox-drawer') : document.querySelector('.inbox-filmstrip');
      const otherW = otherHidden ? 0 : Math.round(otherEl?.getBoundingClientRect().width || 0);
      const maxForCenter = vw - otherW - 380;
      if (maxForCenter > cfg.min) maxAllowed = Math.min(maxAllowed, maxForCenter);
    }
    return Math.max(cfg.min, Math.min(maxAllowed, Math.round(rawW)));
  }

  function applyStoredPanelWidths() {
    for (const [kind, cfg] of Object.entries(PANEL_CFG)) {
      try {
        const raw = preferences.getItem(cfg.storageKey);
        if (!raw) continue;
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= cfg.min) {
          const w = clampPanelWidth(kind, parsed);
          document.documentElement.style.setProperty(cfg.cssVar, `${w}px`);
        }
      } catch {
        // ignore storage restrictions
      }
    }
  }
  applyStoredPanelWidths();
  window.addEventListener('thinrule:preferences-changed', () => {
    for (const cfg of Object.values(PANEL_CFG)) document.documentElement.style.removeProperty(cfg.cssVar);
    applyStoredPanelWidths();
  });

  let activeResize = null;
  let resizeRaf = 0;

  document.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest?.('[data-resize-panel]');
    if (!handle || e.button !== 0 || isMobileViewport()) return;
    const kind = handle.dataset.resizePanel;
    const cfg = PANEL_CFG[kind];
    if (!cfg) return;
    e.preventDefault();
    const layout = handle.closest('.inbox-layout, .map-layout');
    const lr = layout ? layout.getBoundingClientRect() : { left: 0, right: window.innerWidth };
    activeResize = { kind, cfg, handle, layoutLeft: lr.left, layoutRight: lr.right, lastW: null };
    handle.classList.add('is-active');
    document.body.classList.add('is-resizing-panel');
    try {
      handle.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
  });

  document.addEventListener('pointermove', (e) => {
    if (!activeResize) return;
    const { kind, cfg, layoutLeft, layoutRight } = activeResize;
    const rawW = kind === 'right' ? layoutRight - e.clientX : e.clientX - layoutLeft;
    const clamped = clampPanelWidth(kind, rawW);
    activeResize.lastW = clamped;
    document.documentElement.style.setProperty(cfg.cssVar, `${clamped}px`);
    if (!resizeRaf) {
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        if (kind === 'left' || kind === 'right') actions.applyDesktopScale();
      });
    }
  });

  const finishResize = () => {
    if (!activeResize) return;
    const { kind, cfg, handle, lastW } = activeResize;
    activeResize = null;
    handle.classList.remove('is-active');
    document.body.classList.remove('is-resizing-panel');
    if (lastW !== null) {
      try {
        preferences.setItem(cfg.storageKey, String(lastW));
      } catch {
        // ignore
      }
      if (kind === 'left' || kind === 'right') actions.applyDesktopScale();
    }
  };
  document.addEventListener('pointerup', finishResize);
  document.addEventListener('pointercancel', finishResize);

  document.addEventListener('dblclick', (e) => {
    const handle = e.target.closest?.('[data-resize-panel]');
    if (!handle || isMobileViewport()) return;
    const kind = handle.dataset.resizePanel;
    const cfg = PANEL_CFG[kind];
    if (!cfg) return;
    e.preventDefault();
    document.documentElement.style.removeProperty(cfg.cssVar);
    try {
      preferences.removeItem(cfg.storageKey);
    } catch {
      // ignore
    }
    if (kind === 'left' || kind === 'right') actions.applyDesktopScale();
    toast('Panel width reset');
  });
}
