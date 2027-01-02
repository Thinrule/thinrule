import {
  loadLatestCheckRun, formatChecksHandoffMarkdown, loadCheckRunById, runDeterministicChecks,
  compareCheckRuns,
} from '../../server/edition.mjs';

function createRun(ctx) {
  const {
    getProjectChecksDir, activeChecksRuns, defaultProjectId, loadLatestChecksDiff, decorateChecksRun,
    resolveChecksTargetAndRoutes, normalizeChecksViewports, axePath, saveLatestChecksDiff,
    emitBoardEvent,
  } = ctx;

  function getLatestProjectChecks(store, { includeA11y = false, includeCraft = false, includeTypography = true } = {}) {
    const checksDir = getProjectChecksDir(store);
    const rawRun = loadLatestCheckRun(checksDir);
    if (!rawRun) {
      return {
        hasRun: false,
        status: 'NOT_RUN',
        inProgress: activeChecksRuns.has(store?.cfg?.id || defaultProjectId),
        run: null,
        diff: null,
        handoffMarkdown: '',
      };
    }
    const diff = loadLatestChecksDiff(checksDir, rawRun);
    const run = decorateChecksRun(rawRun, store);
    const status =
      Array.isArray(run.screenFailed) && run.screenFailed.length > 0
        ? 'SCREEN_FAILED'
        : run.core?.status || 'PASS';
    const handoffMarkdown = formatChecksHandoffMarkdown(rawRun, diff, {
      includeA11y: Boolean(includeA11y),
      includeCraft: Boolean(includeCraft),
      includeTypography: includeTypography !== false,
    });
    return {
      hasRun: true,
      status,
      inProgress: activeChecksRuns.has(store?.cfg?.id || defaultProjectId),
      run,
      diff,
      handoffMarkdown,
    };
  }

  async function executeProjectChecks(store, opts = {}) {
    const projectKey = store?.cfg?.id || defaultProjectId;
    const isVerify = Boolean(opts.verify || opts.baselineRunId);
    const existing = activeChecksRuns.get(projectKey);
    if (existing) {
      if (!isVerify) {
        return existing;
      }
      try {
        await existing;
      } catch {
        /* previous run failed; proceed with verify run */
      }
    }

    const runPromise = (async () => {
      const checksDir = getProjectChecksDir(store);
      const { baseUrl, routes } = resolveChecksTargetAndRoutes(store, opts);
      const viewports = normalizeChecksViewports(opts.viewports);
      const includeA11y = opts.includeA11y !== false;
      const includeCraft = opts.includeCraft !== false;
      const captureEvidence = opts.captureEvidence !== false;
      const includeA11yHandoff = Boolean(opts.includeA11yHandoff);
      const includeCraftHandoff = Boolean(opts.includeCraftHandoff);
      const initLocalStorage =
        opts.initLocalStorage && typeof opts.initLocalStorage === 'object' && !Array.isArray(opts.initLocalStorage)
          ? opts.initLocalStorage
          : null;

      /* CRITICAL: load baseline BEFORE runDeterministicChecks() overwrites latest.json */
      let baselineRun = null;
      if (isVerify) {
        baselineRun = opts.baselineRunId
          ? loadCheckRunById(checksDir, String(opts.baselineRunId))
          : loadLatestCheckRun(checksDir);
      }

      const rawRun = await runDeterministicChecks({
        baseUrl,
        routes,
        viewports,
        storageDir: checksDir,
        includeA11y,
        includeCraft,
        ...(opts.packs !== undefined ? { packs: opts.packs } : {}),
        ...(Array.isArray(opts.criticalSelectors) ? { criticalSelectors: opts.criticalSelectors } : {}),
        ...(Array.isArray(opts.criticalTexts) ? { criticalTexts: opts.criticalTexts } : {}),
        captureEvidence,
        initLocalStorage,
        ...(axePath ? { axePath } : {}),
        targetName: String(opts.targetName || store?.cfg?.title || store?.cfg?.id || baseUrl),
      });

      const diff = isVerify ? compareCheckRuns(baselineRun, rawRun) : null;
      saveLatestChecksDiff(checksDir, diff);
      const run = decorateChecksRun(rawRun, store);
      const handoffMarkdown = formatChecksHandoffMarkdown(rawRun, diff, {
        includeA11y: includeA11yHandoff,
        includeCraft: includeCraftHandoff,
      });
      const status =
        Array.isArray(run.screenFailed) && run.screenFailed.length > 0
          ? 'SCREEN_FAILED'
          : run.core?.status || 'PASS';

      emitBoardEvent(projectKey, {
        type: 'checks_updated',
        runId: run.runId,
        status,
        corePassed: run.core?.passed ?? 0,
        coreFailed: run.core?.failed ?? 0,
      });

      return { ok: true, hasRun: true, status, run, diff, handoffMarkdown };
    })();

    activeChecksRuns.set(projectKey, runPromise);
    try {
      return await runPromise;
    } finally {
      if (activeChecksRuns.get(projectKey) === runPromise) {
        activeChecksRuns.delete(projectKey);
      }
    }
  }

  return { getLatestProjectChecks, executeProjectChecks };
}

export { createRun };
