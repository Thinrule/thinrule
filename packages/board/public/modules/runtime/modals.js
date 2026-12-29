export function triggerZbsCelebration(kind) {
  return import('../modals/zbs-celebration.js').then(m => m.triggerZbsCelebration(kind));
}

export function openCommandPalette() {
  return import('../modals/command-palette.js').then(m => m.openCommandPalette());
}

export function openFaultLogModal() {
  return import('../modals/fault-log.js').then(m => m.openFaultLogModal());
}

export function openCoreShowcaseDialog(sceneId) {
  return import('../modals/core-showcase.js').then(m => m.openCoreShowcaseDialog(sceneId));
}

export function closeCoreShowcaseDialog() {
  return import('../modals/core-showcase.js').then(m => m.closeCoreShowcaseDialog());
}

export function openOptionPreviewModal(button) {
  return import('../modals/option-preview.js').then(m => m.openOptionPreviewModal(button));
}
