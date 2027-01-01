/**
 * Thinrule Free client shim for Dev Parity (Pro module physically stripped).
 */
export const DEV_SCOPES = [];
export const BLOCK_VERDICTS = [];
export function getDevScopeMeta() {
  return { id: 'later', label: 'Pro Preview', shortLabel: 'Pro', dotClass: 'is-later', tip: '' };
}
export function getBlockVerdictMeta() {
  return null;
}
export function getScreenDevScope() {
  return 'later';
}
export function sanitizeDevPreviewUrl() {
  return '';
}
export function buildDevUrlForScreen() {
  return '';
}
export function clearParityElementRefs() {}
export function scanSemanticBlocks() {
  return { ready: false, viewportW: 0, docOverflowX: false, blocks: [], byKey: {} };
}
export function diffSemanticBlocks() {
  return { ready: false, items: [], summary: { total: 0, matched: 0, alarms: 0, fixDev: 0, acceptDev: 0, hybrid: 0, deferP1: 0 } };
}
export function clearFrameHighlights() {}
export function highlightBlockInFrames() {}
export function renderAllBlockOverlays() {}
export function buildDevParityBrief() {
  return '';
}
export function renderParityDrawerHtml() {
  return '';
}
