import { sanitizeScreenDevUrls } from '../projects/catalog.mjs';
import { normalizeBrainContext, normalizeTokenDiffVerification } from '../server/edition.mjs';
import { atomicWriteJson } from './backups.mjs';
import { mergeInitialComments, mergeInitialVerdicts } from './seed.mjs';
import fs from 'node:fs';
import path from 'node:path';

function loadOrSeedState(dataDir, seedInput, stateFileName = 'board-state.json', { ephemeral = false } = {}) {
  if (!ephemeral) {
    fs.mkdirSync(dataDir, { recursive: true });
    const backupsDir = path.join(dataDir, 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });
  }

  const statePath = path.join(dataDir, stateFileName);
  const seed = typeof seedInput === 'string'
    ? JSON.parse(fs.readFileSync(seedInput, 'utf8'))
    : structuredClone(seedInput);

  if (ephemeral || !fs.existsSync(statePath)) {
    const { comments } = mergeInitialComments([], seed.initialComments);
    const { verdicts } = mergeInitialVerdicts({}, seed.initialVerdicts);
    const initial = {
      schema: 'thinrule-board-state.v1',
      updatedAt: new Date().toISOString(),
      chapters: seed.chapters || [],
      subchapters: seed.subchapters || [],
      screens: sanitizeScreenDevUrls(seed.screens || []),
      sliceDependencies: seed.sliceDependencies || {},
      featureSpecs: seed.featureSpecs || {},
      componentIndex: seed.componentIndex || null,
      componentLinks: {},
      verdicts,
      lifecycles: {},
      priorities: {},
      variantGroupOverrides: {},
      dynamicVariantGroups: [],
      idempotencyLog: {},
      changeLedger: [],
      qualitySnapshots: [],
      brainContext: normalizeBrainContext(null),
      devParity: null,
      comments,
    };
    if (!ephemeral) atomicWriteJson(statePath, initial);
    return initial;
  }

  const loaded = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  const prevCatalogSig = JSON.stringify({
    chapters: loaded.chapters || [],
    subchapters: loaded.subchapters || [],
    screens: loaded.screens || [],
    sliceDependencies: loaded.sliceDependencies || {},
    featureSpecs: loaded.featureSpecs || {},
  });

  // Refresh static catalog structure from seed while preserving user verdicts, lifecycles, priorities, comments.
  loaded.schema = 'thinrule-board-state.v1';
  loaded.chapters = seed.chapters || loaded.chapters || [];
  loaded.subchapters = seed.subchapters || loaded.subchapters || [];
  loaded.screens = sanitizeScreenDevUrls(seed.screens || loaded.screens || []);
  loaded.sliceDependencies = seed.sliceDependencies || loaded.sliceDependencies || {};
  loaded.featureSpecs = seed.featureSpecs || loaded.featureSpecs || {};
  loaded.componentIndex = seed.componentIndex || loaded.componentIndex || null;
  loaded.componentLinks =
    loaded.componentLinks && typeof loaded.componentLinks === 'object' && !Array.isArray(loaded.componentLinks)
      ? loaded.componentLinks
      : {};
  const mergedVerdicts = mergeInitialVerdicts(loaded.verdicts, seed.initialVerdicts);
  loaded.verdicts = mergedVerdicts.verdicts;
  loaded.lifecycles =
    loaded.lifecycles && typeof loaded.lifecycles === 'object' && !Array.isArray(loaded.lifecycles)
      ? loaded.lifecycles
      : {};
  loaded.priorities = loaded.priorities && typeof loaded.priorities === 'object' ? loaded.priorities : {};
  loaded.variantGroupOverrides =
    loaded.variantGroupOverrides &&
    typeof loaded.variantGroupOverrides === 'object' &&
    !Array.isArray(loaded.variantGroupOverrides)
      ? loaded.variantGroupOverrides
      : {};
  loaded.dynamicVariantGroups = Array.isArray(loaded.dynamicVariantGroups) ? loaded.dynamicVariantGroups : [];
  loaded.idempotencyLog =
    loaded.idempotencyLog && typeof loaded.idempotencyLog === 'object' && !Array.isArray(loaded.idempotencyLog)
      ? loaded.idempotencyLog
      : {};
  loaded.changeLedger = Array.isArray(loaded.changeLedger) ? loaded.changeLedger : [];
  loaded.qualitySnapshots = Array.isArray(loaded.qualitySnapshots) ? loaded.qualitySnapshots : [];
  loaded.brainContext = normalizeBrainContext(loaded.brainContext);
  loaded.devParity =
    loaded.devParity && typeof loaded.devParity === 'object' && !Array.isArray(loaded.devParity)
      ? loaded.devParity
      : loaded.settings?.devParity && typeof loaded.settings.devParity === 'object' && !Array.isArray(loaded.settings.devParity)
        ? loaded.settings.devParity
        : null;
  const merged = mergeInitialComments(loaded.comments, seed.initialComments);
  loaded.comments = merged.comments;
  let normalizedVerifications = false;
  for (const c of loaded.comments || []) {
    if (c && c.tokenDiff && c.tokenDiff.verification && typeof c.tokenDiff.verification === 'object') {
      const prevStr = JSON.stringify(c.tokenDiff.verification);
      const nextVer = normalizeTokenDiffVerification(c.tokenDiff.verification, { allowLegacyCoerce: true });
      if (nextVer && JSON.stringify(nextVer) !== prevStr) {
        c.tokenDiff.verification = nextVer;
        normalizedVerifications = true;
      }
    }
  }

  const nextCatalogSig = JSON.stringify({
    chapters: loaded.chapters,
    subchapters: loaded.subchapters,
    screens: loaded.screens,
    sliceDependencies: loaded.sliceDependencies,
    featureSpecs: loaded.featureSpecs,
  });
  if (
    merged.added > 0 ||
    merged.backfilled ||
    mergedVerdicts.added > 0 ||
    normalizedVerifications ||
    prevCatalogSig !== nextCatalogSig
  ) {
    atomicWriteJson(statePath, loaded);
  }
  return loaded;
}

export { loadOrSeedState };
