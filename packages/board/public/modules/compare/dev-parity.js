import { clearFrameHighlights, clearParityElementRefs, diffSemanticBlocks, highlightBlockInFrames, renderAllBlockOverlays, scanSemanticBlocks } from '../../dev-parity.js';
import { $ } from '../core/dom.js';
import { state } from '../core/store.js';
import { getScreen } from '../navigation/screens.js';
import { hasIframeRenderedContent } from '../navigation/view-state.js';
import { isDevCompareActiveFor, restoreLeftRailAfter2Up } from '../stage/panels.js';
import { render } from '../stage/render.js';
import { detachSwipeScrollSync, stabilizeCompareSwipeIframe } from '../stage/swipe-frames.js';

export function getActiveDevCompareIframes() {
  const grid = $('compare-twoup-grid');
  if (grid && grid.dataset.devCompare === '1') {
    const designIframe = grid.querySelector('.compare-twoup-iframe[data-twoup-side="left"]');
    const devIframe = grid.querySelector('.compare-twoup-iframe[data-twoup-side="right"]');
    let designDoc = null;
    let devDoc = null;
    try { designDoc = designIframe?.contentDocument || null; } catch { designDoc = null; }
    try { devDoc = devIframe?.contentDocument || null; } catch { devDoc = null; }
    return { designIframe, devIframe, designDoc, devDoc };
  }
  const overlay = $('compare-stage-overlay');
  if (overlay && overlay.dataset.devCompare === '1') {
    const designIframe = $('live-iframe');
    const devIframe = overlay.querySelector('.compare-before-iframe');
    let designDoc = null;
    let devDoc = null;
    try { designDoc = designIframe?.contentDocument || null; } catch { designDoc = null; }
    try { devDoc = devIframe?.contentDocument || null; } catch { devDoc = null; }
    return { designIframe, devIframe, designDoc, devDoc };
  }
  return { designIframe: null, devIframe: null, designDoc: null, devDoc: null };
}

let devParityScanTimer = null;
let devParitySettleTimer = null;
let devParityScanGen = 0;

function cancelDevParityTimers() {
  if (devParityScanTimer) {
    clearTimeout(devParityScanTimer);
    devParityScanTimer = null;
  }
  if (devParitySettleTimer) {
    clearTimeout(devParitySettleTimer);
    devParitySettleTimer = null;
  }
}

export function resetDevParityDiffState() {
  cancelDevParityTimers();
  devParityScanGen += 1;
  clearParityElementRefs();
  state.devParityDiff = null;
  state.devParityScanScreenId = '';
  state.devParityScanning = false;
  state.devParitySelectedBlock = '';
}

export function exitDevCompareMode() {
  const frames = getActiveDevCompareIframes();
  if (frames.designDoc) clearFrameHighlights(frames.designDoc);
  if (frames.devDoc) clearFrameHighlights(frames.devDoc);
  detachSwipeScrollSync();
  stabilizeCompareSwipeIframe($('live-iframe'), false);
  resetDevParityDiffState();
  state.devCompareMode = false;
  restoreLeftRailAfter2Up();
}

export function runLiveDevParityScan(sc, { rescanAfterSettle = false, expectedGen = null } = {}) {
  const targetSc = sc || getScreen(state.activeScreenId);
  if (!targetSc || !isDevCompareActiveFor(targetSc)) {
    state.devParityScanning = false;
    return;
  }
  if (expectedGen !== null && expectedGen !== devParityScanGen) return;
  const { designDoc, devDoc } = getActiveDevCompareIframes();
  if (!designDoc || !devDoc || !hasIframeRenderedContent(designDoc) || !hasIframeRenderedContent(devDoc)) {
    state.devParityScanning = true;
    return;
  }
  const activeGen = expectedGen !== null ? expectedGen : ++devParityScanGen;
  const designScan = scanSemanticBlocks(designDoc, { side: 'design', locale: state.locale });
  const devScan = scanSemanticBlocks(devDoc, { side: 'dev', locale: state.locale });
  const savedForScreen = state.devParity?.blockVerdicts?.[targetSc.id] || {};
  const devCommit = state.devParity?.devTarget?.commit || '';
  const diffRes = diffSemanticBlocks(designScan, devScan, savedForScreen, devCommit, { locale: state.locale });
  if (activeGen !== devParityScanGen || !isDevCompareActiveFor(targetSc)) return;
  diffRes.screenId = targetSc.id;
  diffRes.scanGen = activeGen;
  state.devParityDiff = diffRes;
  state.devParityScanScreenId = targetSc.id;
  state.devParityScanning = false;

  if (state.devParityOverlay) {
    renderAllBlockOverlays(designDoc, devDoc, diffRes, true);
  }
  if (state.devParitySelectedBlock) {
    const sel = diffRes.items.find((x) => x.key === state.devParitySelectedBlock);
    if (sel) highlightBlockInFrames(designDoc, devDoc, sel, { scroll: false, locale: state.locale });
  }
  render(true);

  if (rescanAfterSettle) {
    if (devParitySettleTimer) clearTimeout(devParitySettleTimer);
    devParitySettleTimer = setTimeout(() => {
      devParitySettleTimer = null;
      if (activeGen === devParityScanGen && state.activeScreenId === targetSc.id && isDevCompareActiveFor(targetSc)) {
        runLiveDevParityScan(targetSc, { rescanAfterSettle: false, expectedGen: activeGen });
      }
    }, 650);
  }
}

export function scheduleLiveDevParityScan(sc, delayMs = 220, rescanAfterSettle = true) {
  cancelDevParityTimers();
  const targetSc = sc || getScreen(state.activeScreenId);
  if (!targetSc || !isDevCompareActiveFor(targetSc)) return;
  const gen = ++devParityScanGen;
  state.devParityScanning = true;
  devParityScanTimer = setTimeout(() => {
    devParityScanTimer = null;
    runLiveDevParityScan(targetSc, { rescanAfterSettle, expectedGen: gen });
  }, delayMs);
}
