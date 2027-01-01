import { createProjectStore } from '../storage/project-store.mjs';
import { loadProjectRegistry, isSafeLegacySegment, encodeProjectStorageKey } from './registry.mjs';
import fs from 'node:fs';
import path from 'node:path';

function createStores(ctx) {
  const {
    options, seedPath, storybookDir, shotsDir, appPreviewDir, dataDir, storageAdapter, publicDemoMode,
  } = ctx;

  const registry = loadProjectRegistry(options, seedPath, {
    storybookDir,
    shotsDir,
    appPreviewDir,
  });
  const defaultProjectId = registry.defaultProject;

  /* Detect legacy storage path collisions across configured projects before creating stores or migrating */
  const legacyStateCounts = new Map();
  const legacyTasteCounts = new Map();
  const legacyShotCounts = new Map();
  const legacySlugOf = (rawId) => String(rawId || defaultProjectId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');

  for (const projCfg of registry.projects) {
    if (projCfg.legacyStateFile) {
      const k = projCfg.legacyStateFile.toLowerCase();
      legacyStateCounts.set(k, (legacyStateCounts.get(k) || 0) + 1);
    }
    const tsKey = legacySlugOf(projCfg.id).toLowerCase();
    legacyTasteCounts.set(tsKey, (legacyTasteCounts.get(tsKey) || 0) + 1);
    if (isSafeLegacySegment(projCfg.id)) {
      const shKey = projCfg.id.toLowerCase();
      legacyShotCounts.set(shKey, (legacyShotCounts.get(shKey) || 0) + 1);
    }
  }
  const legacyStateFileCollisions = new Set(
    [...legacyStateCounts.entries()].filter(([, cnt]) => cnt > 1).map(([k]) => k)
  );
  const legacyTasteSlugCollisions = new Set(
    [...legacyTasteCounts.entries()].filter(([, cnt]) => cnt > 1).map(([k]) => k)
  );
  const legacyShotSlugCollisions = new Set(
    [...legacyShotCounts.entries()].filter(([, cnt]) => cnt > 1).map(([k]) => k)
  );

  function getProjectCommentShotsDir(projectOrStore) {
    const rawId = typeof projectOrStore === 'string' ? projectOrStore : projectOrStore?.cfg?.id || defaultProjectId;
    const encodedKey = encodeProjectStorageKey(rawId, defaultProjectId);
    const canonicalDir = path.join(dataDir, 'comment-shots', encodedKey);
    if (isSafeLegacySegment(rawId) && rawId !== encodedKey && !fs.existsSync(canonicalDir)) {
      const legacyDir = path.join(dataDir, 'comment-shots', rawId);
      if (fs.existsSync(legacyDir) && fs.statSync(legacyDir).isDirectory()) {
        if (!legacyShotSlugCollisions.has(rawId.toLowerCase())) {
          try {
            fs.mkdirSync(path.dirname(canonicalDir), { recursive: true, mode: 0o700 });
            fs.cpSync(legacyDir, canonicalDir, { recursive: true });
          } catch (err) {
            console.warn(`[Thinrule] Could not migrate legacy comment-shots for "${rawId}": ${err?.message || err}`);
          }
        } else {
          console.warn(
            `[Thinrule] Legacy comment-shots directory "${legacyDir}" collides across multiple projects; keeping original untouched.`
          );
        }
      }
    }
    return canonicalDir;
  }

  const projectStores = new Map();
  const buildAndRegisterProjectStores = (reg) => {
    const nextIds = new Set();
    for (const projCfg of reg.projects) {
      nextIds.add(projCfg.id);
      if (!projectStores.has(projCfg.id)) {
        projectStores.set(
          projCfg.id,
          createProjectStore(projCfg, dataDir, {
            legacyStateFileCollisions,
            storageAdapter,
            ephemeral: publicDemoMode !== 'off',
          })
        );
      }
    }
    for (const existingId of Array.from(projectStores.keys())) {
      if (!nextIds.has(existingId)) {
        projectStores.delete(existingId);
      }
    }
  };
  buildAndRegisterProjectStores(registry);
  const defaultStore = projectStores.get(defaultProjectId) || projectStores.values().next().value;

  return {
    defaultProjectId, legacySlugOf, legacyTasteSlugCollisions, getProjectCommentShotsDir, projectStores,
    buildAndRegisterProjectStores, defaultStore,
  };
}

export { createStores };
