import { hardenPrivateFile } from '../../local-pat.mjs';
import { encodeProjectStorageKey } from '../../projects/registry.mjs';
import { loadTasteStore, shouldAutoDistill, distillTasteRules, saveTasteStore } from '../../server/edition.mjs';
import fs from 'node:fs';
import path from 'node:path';

function createTasteDistill(ctx) {
  const {
    defaultProjectId, dataDir, legacySlugOf, legacyTasteSlugCollisions, resolveProjectStore, options,
  } = ctx;

  function getTasteStorePath(project) {
    const rawId = typeof project === 'string' ? project : project?.cfg?.id || defaultProjectId;
    const encodedKey = encodeProjectStorageKey(rawId, defaultProjectId);
    const canonicalPath = path.join(dataDir, 'projects', encodedKey, 'taste-rules.json');
    if (!fs.existsSync(canonicalPath)) {
      const legacySlug = legacySlugOf(rawId);
      if (legacySlug && legacySlug !== encodedKey) {
        const legacyPath = path.join(dataDir, 'projects', legacySlug, 'taste-rules.json');
        if (fs.existsSync(legacyPath) && fs.statSync(legacyPath).isFile()) {
          if (!legacyTasteSlugCollisions.has(legacySlug.toLowerCase())) {
            try {
              fs.mkdirSync(path.dirname(canonicalPath), { recursive: true, mode: 0o700 });
              fs.copyFileSync(legacyPath, canonicalPath);
              hardenPrivateFile(canonicalPath);
            } catch (err) {
              console.warn(`[Thinrule] Could not migrate legacy taste store for "${rawId}": ${err?.message || err}`);
            }
          } else {
            console.warn(
              `[Thinrule] Legacy taste store "${legacyPath}" collides across multiple projects; keeping original untouched for explicit assignment.`
            );
          }
        }
      }
    }
    return canonicalPath;
  }

  function buildTasteStateInput(store) {
    const st = store?.state || {};
    return {
      comments: Array.isArray(st.comments) ? st.comments : [],
      dynamicVariantGroups: Array.isArray(st.dynamicVariantGroups) ? st.dynamicVariantGroups : [],
      variantGroupOverrides:
        st.variantGroupOverrides && typeof st.variantGroupOverrides === 'object' ? st.variantGroupOverrides : {},
      screens: Array.isArray(st.screens) ? st.screens : [],
    };
  }

  function loadProjectTasteStore(projectOrStore) {
    const projId = typeof projectOrStore === 'string' ? projectOrStore : projectOrStore?.cfg?.id || defaultProjectId;
    const filePath = getTasteStorePath(projId);
    try {
      return loadTasteStore(filePath);
    } catch (err) {
      const errMsg = err && err.message ? String(err.message) : 'Failed to parse taste-rules.json';
      console.warn(`[Thinrule] Failed to load taste store for project "${projId}" (${filePath}): ${errMsg}`);
      return { ...loadTasteStore(''), loadError: errMsg };
    }
  }

  async function runAutoDistillIfDue(project, store, force = false, opts = {}) {
    const resolvedStore = store || resolveProjectStore(project);
    if (!resolvedStore) {
      return { store: loadTasteStore(''), stats: null, distilled: false, pendingSignals: 0, distillEveryN: 5 };
    }
    const projId = resolvedStore.cfg.id;
    const filePath = getTasteStorePath(projId);
    const existingStore = loadProjectTasteStore(projId);
    if (existingStore?.loadError) {
      throw Object.assign(
        new Error(`Cannot distill taste rules while taste-rules.json is corrupt: ${existingStore.loadError}`),
        { statusCode: 409, code: 'TASTE_STORE_CORRUPT' }
      );
    }
    const stateData = buildTasteStateInput(resolvedStore);
    const configuredEveryN =
      opts.distillEveryN ??
      resolvedStore.cfg?.tasteDistillEveryN ??
      options.tasteDistillEveryN ??
      existingStore.distillEveryN;
    const check = shouldAutoDistill(stateData, existingStore, { distillEveryN: configuredEveryN });
    if (!force && !check.shouldDistill) {
      return {
        store: existingStore,
        stats: null,
        distilled: false,
        pendingSignals: check.pendingSignals,
        distillEveryN: check.everyN,
      };
    }
    const distilledRes = await distillTasteRules({
      ...stateData,
      existingStore,
      distillEveryN: check.everyN,
      ...(opts.minEvidence ? { minEvidence: opts.minEvidence } : {}),
    });
    const saved = saveTasteStore(filePath, distilledRes.store);
    return {
      store: saved,
      stats: distilledRes.stats,
      distilled: true,
      pendingSignals: 0,
      distillEveryN: saved.distillEveryN,
    };
  }

  async function triggerAutoDistillSafe(store) {
    if (!store) return null;
    try {
      return await runAutoDistillIfDue(store.cfg.id, store, false);
    } catch {
      return null;
    }
  }

  return { buildTasteStateInput, loadProjectTasteStore, runAutoDistillIfDue, triggerAutoDistillSafe };
}

export { createTasteDistill };
