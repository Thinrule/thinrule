import { $, esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { isXrayActive, isXrayFlagEnabled, setXrayActive } from './flag.js';
import { mountXrayOverlay } from './overlay.js';

let activeXrayHandle = null;

export function getLatestXrayDelta() {
  return activeXrayHandle && typeof activeXrayHandle.getLastDelta === 'function'
    ? activeXrayHandle.getLastDelta()
    : null;
}

export function teardownXrayStageOverlay() {
  if (activeXrayHandle && typeof activeXrayHandle.destroy === 'function') {
    try {
      activeXrayHandle.destroy();
    } catch {
      /* ignore teardown errors */
    }
  }
  activeXrayHandle = null;
}

export function renderXrayRouteButtonHtml() {
  if (!isXrayFlagEnabled()) return '';
  const active = isXrayActive();
  const isRu = String(state.locale || '').toLowerCase().startsWith('ru');
  const tip = isRu
    ? 'X-Ray линейки (экспериментальный флаг)||Красные направляющие отступов, сетка колонок и сдвиг До -> После в пикселях.'
    : 'X-Ray Rulers (experimental flag)||Live red spacing rulers, column alignment rails, and Before -> After pixel deltas.';
  return `<button type="button" class="seg-btn route-ctrl-btn tr-xray-toggle-btn ${active ? 'active is-xray-on' : ''}" data-toggle-xray="1" aria-pressed="${active}" data-tip="${esc(tip)}">
    <span class="tr-xray-dot" aria-hidden="true"></span>
    <span>X-Ray</span>
  </button>`;
}

export function syncXrayStageOverlay(onCloseCallback = null) {
  teardownXrayStageOverlay();
  if (typeof document === 'undefined') return null;
  if (state.level !== 'inbox' || !isXrayFlagEnabled() || !isXrayActive()) {
    return null;
  }

  const twoUpGrid = $('compare-twoup-grid');
  let containerEl = null;
  let iframeEl = null;
  let compareBeforeIframeEl = null;

  if (twoUpGrid) {
    containerEl = twoUpGrid.querySelector('.compare-twoup-frame-wrap[data-twoup-wrap="right"]');
    iframeEl = twoUpGrid.querySelector('.compare-twoup-iframe[data-twoup-side="right"]');
    compareBeforeIframeEl = twoUpGrid.querySelector('.compare-twoup-iframe[data-twoup-side="left"]');
  } else {
    containerEl = document.querySelector('.live-frame-box');
    iframeEl = $('live-iframe');
  }

  if (!containerEl || !iframeEl) return null;

  activeXrayHandle = mountXrayOverlay({
    containerEl,
    iframeEl,
    compareBeforeIframeEl,
    onClose: () => {
      setXrayActive(false);
      teardownXrayStageOverlay();
      if (typeof onCloseCallback === 'function') onCloseCallback();
    },
  });
  return activeXrayHandle;
}
