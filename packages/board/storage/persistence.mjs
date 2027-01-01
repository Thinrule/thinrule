import { BACKUP_MIN_INTERVAL_MS } from '../server/constants.mjs';
import { atomicWriteJsonAsync, writeRollingBackup } from './backups.mjs';
import { createRollback } from './rollback.mjs';

function createPersistence({ cfg, state, dataDir, statePath, ephemeral, storageAdapter }) {
  const { restoreMutableState, snapshotMutableState } = createRollback(state);

  let persistChain = Promise.resolve();
  let lastBackupAt = 0;
  let generation = 0;

  function enqueue(beforeSnapshot) {
    state.updatedAt = new Date().toISOString();
    if (state.devParity && typeof state.devParity === 'object') {
      if (!state.settings || typeof state.settings !== 'object' || Array.isArray(state.settings)) {
        state.settings = {};
      }
      state.settings._devParity = state.devParity;
    }
    if (ephemeral) {
      return Promise.resolve();
    }
    const version = generation;
    let snapshot;
    try {
      snapshot = JSON.parse(JSON.stringify(state));
    } catch (error) {
      if (beforeSnapshot) restoreMutableState(beforeSnapshot);
      return Promise.reject(error);
    }
    const run = persistChain
      .catch(() => {})
      .then(async () => {
        // Queued snapshots also contain the failed edit. Never publish them after rollback.
        if (version !== generation) throw new Error('Pending write invalidated by an earlier rollback');
        if (storageAdapter && typeof storageAdapter.writeState === 'function') {
          await storageAdapter.writeState(cfg.id, snapshot);
          const nowMs = Date.now();
          if (typeof storageAdapter.saveBackup === 'function' && (lastBackupAt === 0 || nowMs - lastBackupAt >= BACKUP_MIN_INTERVAL_MS)) {
            await storageAdapter.saveBackup(cfg.id, snapshot);
            lastBackupAt = nowMs;
          }
          return;
        }
        await atomicWriteJsonAsync(statePath, snapshot);
        const nowMs = Date.now();
        if (lastBackupAt === 0 || nowMs - lastBackupAt >= BACKUP_MIN_INTERVAL_MS) {
          writeRollingBackup(dataDir, snapshot, cfg.backupPrefix);
          lastBackupAt = nowMs;
        }
      })
      .catch(error => {
        if (version === generation && beforeSnapshot) {
          generation += 1;
          restoreMutableState(beforeSnapshot);
        }
        throw error;
      });
    persistChain = run.catch(() => {});
    return run;
  }

  return {
    persistState: () => enqueue(null),
    snapshotMutableState,
    persistOrRevert: beforeSnapshot => enqueue(beforeSnapshot),
    flush: () => persistChain,
  };
}

export { createPersistence };
