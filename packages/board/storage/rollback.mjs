import { normalizeBrainContext } from '../server/edition.mjs';

function createRollback(state) {
  function restoreMutableState(backup) {
    state.verdicts = backup.verdicts;
    state.lifecycles = backup.lifecycles;
    state.priorities = backup.priorities;
    state.variantGroupOverrides = backup.variantGroupOverrides;
    state.dynamicVariantGroups = backup.dynamicVariantGroups;
    state.idempotencyLog = backup.idempotencyLog;
    state.changeLedger = Array.isArray(backup.changeLedger) ? backup.changeLedger : [];
    state.qualitySnapshots = Array.isArray(backup.qualitySnapshots) ? backup.qualitySnapshots : [];
    state.brainContext = normalizeBrainContext(backup.brainContext);
    state.devParity = backup.devParity ?? null;
    if (backup.settings !== undefined) state.settings = backup.settings;
    state.comments = backup.comments;
    state.updatedAt = backup.updatedAt;
  }

  function snapshotMutableState() {
    return JSON.parse(
      JSON.stringify({
        verdicts: state.verdicts,
        lifecycles: state.lifecycles,
        priorities: state.priorities,
        variantGroupOverrides: state.variantGroupOverrides || {},
        dynamicVariantGroups: state.dynamicVariantGroups || [],
        idempotencyLog: state.idempotencyLog || {},
        changeLedger: Array.isArray(state.changeLedger) ? state.changeLedger : [],
        qualitySnapshots: Array.isArray(state.qualitySnapshots) ? state.qualitySnapshots : [],
        brainContext: state.brainContext || normalizeBrainContext(null),
        devParity: state.devParity || null,
        settings: state.settings && typeof state.settings === 'object' ? state.settings : {},
        comments: state.comments,
        updatedAt: state.updatedAt,
      })
    );
  }

  return { restoreMutableState, snapshotMutableState };
}

export { createRollback };
