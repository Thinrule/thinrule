import * as FREE_EDITION from '../editions/free.mjs';
import { sendJson } from '../http/responses.mjs';
import { shouldAutoDistill, normalizeBrainContext } from '../server/edition.mjs';

async function handleBootstrap(ctx, { req, pathname, res, queryProject, session }) {
  const {
    resolveAuthorizedProjectStore, isFreeEdition, options, scheduleBackgroundThumbnailCapture,
    getActiveTaskIdForStore, projectFreeScreen, sanitizeTaskId, projectFreeComment,
    buildFreeProjectSummary, countCompletedFreeReviews, getPublicLicenseSummary, defaultProjectId,
    readReleaseInfo, buildProjectQualityPayload, decorateScreensWithShotVersions, loadProjectTasteStore,
    buildTasteStateInput, edition, teamEnabled, surfaceProfile, tokenLabEnabled, showScore, showChecks, defaultSkin,
    dsLabRouter, basePath, listProjectSummaries, normalizeDevParity, getEffectiveOpenAiKey,
    isAiDistillEnabled, getPublicAiSettings, faultLog, getLatestProjectChecks,
  } = ctx;

  const mcpConnect = !Array.isArray(options.disabledEndpoints) || !options.disabledEndpoints.some((p) => p === '/mcp' || String(p).startsWith('/mcp'));

  if (req.method === 'GET' && (pathname === '/api/state' || pathname === '/api/bootstrap')) {
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const reloadInfo = typeof store.reloadFromConfigFile === 'function' ? store.reloadFromConfigFile() : null;
    if (!isFreeEdition && reloadInfo?.reloaded && options.autoCaptureThumbnails) {
      scheduleBackgroundThumbnailCapture(store, { force: false });
    }
    const st = store.state;
    if (isFreeEdition) {
      const activeTaskId = getActiveTaskIdForStore(store);
      const freeScreens = (st.screens || [])
        .filter((sc) => sc && sc.bucket !== 'storybook' && sc.liveSource !== 'storybook' && sc.chapterId !== 'ch-storybook-ui')
        .map(projectFreeScreen);
      const freeComments = (st.comments || [])
        .filter((c) => c && sanitizeTaskId(c.taskId || 'default-task') === activeTaskId)
        .map(projectFreeComment);
      const freeProjSummary = buildFreeProjectSummary(store);
      sendJson(res, 200, {
        ok: true,
        schema: st.schema,
        updatedAt: st.updatedAt,
        latestEventSeq: ctx.eventSeq,
        session,
        edition: 'free',
        teamEnabled: false,
        surfaceProfile: 'board',
        defaultSkin,
        activeTaskId,
        completedReviewsCount: countCompletedFreeReviews(store),
        capabilities: {
          tokenLab: false,
          showScore: false,
          showChecks: true,
          checksLiteOnly: true,
          checkRuleIds: [...FREE_EDITION.CHECK_RULE_IDS],
          checkRules: FREE_EDITION.CHECK_RULES,
          mcpConnect,
          mcpTools: [...FREE_EDITION.MCP_TOOL_NAMES],
          unlimitedScreens: true,
          textOnlyScreenMap: false,
          visualMapLivePool: 6,
          screenshots: false,
          manualPinScreenshot: true,
          maxPinAttachments: 1,
          allowedFreeSkins: ['base', 'glass-final'],
          sequentialReviews: true,
          corePreviewAvailable: true,
          storybookReadOnly: false,
          dsLabMounted: false,
          dsLabPath: '',
        },
        license: getPublicLicenseSummary(),
        projectId: store.cfg.id,
        defaultProject: defaultProjectId,
        project: freeProjSummary,
        projects: [freeProjSummary],
        storybookAvailable: false,
        storybookOrigin: '',
        hasProjectRules: false,
        projectRulesPath: '',
        shotsAvailable: false,
        appPreviewAvailable: store.hasAppPreview,
        devPreviewAvailable: false,
        devParity: null,
        transcribeAvailable: false,
        distillAvailable: false,
        aiSettings: null,
        faultCount: 0,
        tasteSummary: null,
        release: null,
        releaseHistory: [],
        chapters: (st.chapters || []).filter((ch) => ch && ch.id !== 'ch-storybook-ui'),
        subchapters: st.subchapters || [],
        screens: freeScreens,
        stateAuditSummary: null,
        sliceDependencies: st.sliceDependencies || {},
        featureSpecs: {},
        verdicts: st.verdicts || {},
        lifecycles: st.lifecycles || {},
        priorities: st.priorities || {},
        variantGroupOverrides: {},
        dynamicVariantGroups: [],
        changeLedgerCount: 0,
        changeLedger: [],
        qualityScore: null,
        checksLatest: null,
        brainContext: null,
        comments: freeComments,
      });
      return;
    }
    const { release, releaseHistory } = readReleaseInfo();
    const { stateAuditReport, componentGraph, qualityScore } = buildProjectQualityPayload(store, release);
    const screensWithAudit = decorateScreensWithShotVersions(
      (st.screens || []).map((sc) => {
        const rawCu = componentGraph?.byScreen?.[sc.id] || null;
        const cu =
          rawCu &&
          ((Array.isArray(rawCu.components) && rawCu.components.length > 0) ||
            (Array.isArray(rawCu.usedByScreens) && rawCu.usedByScreens.length > 0) ||
            rawCu.componentName)
            ? rawCu
            : null;
        return {
          ...sc,
          stateAudit: stateAuditReport.byScreenId[sc.id] || null,
          ...(cu ? { componentUsage: cu } : {}),
        };
      }),
      store
    );
    const rulesMeta = typeof store.readProjectRules === 'function' ? store.readProjectRules() : null;
    const tasteStore = loadProjectTasteStore(store.cfg.id);
    const tasteCheck = shouldAutoDistill(buildTasteStateInput(store), tasteStore, {
      distillEveryN: store.cfg?.tasteDistillEveryN ?? options.tasteDistillEveryN,
    });
    sendJson(res, 200, {
      ok: true,
      schema: st.schema,
      updatedAt: st.updatedAt,
      latestEventSeq: ctx.eventSeq,
      session,
      edition,
      teamEnabled,
      surfaceProfile,
      defaultSkin,
      capabilities: {
        tokenLab: tokenLabEnabled,
        showScore,
        showChecks,
        mcpConnect,
        storybookReadOnly: true,
        dsLabMounted: Boolean(dsLabRouter),
        dsLabPath: dsLabRouter ? `${basePath}/lab/` : '',
      },
      license: getPublicLicenseSummary(),
      projectId: store.cfg.id,
      defaultProject: defaultProjectId,
      project: store.getSummary(),
      projects: listProjectSummaries(session),
      ...(pathname === '/api/bootstrap' && typeof options.projectProfileHook === 'function'
        ? { projectProfile: options.projectProfileHook(session) } : {}),
      storybookAvailable: store.hasStorybook,
      storybookOrigin: store.storybookOrigin || '',
      hasProjectRules: Boolean(rulesMeta),
      projectRulesPath: rulesMeta ? rulesMeta.relativePath : '',
      shotsAvailable: store.hasShots,
      appPreviewAvailable: store.hasAppPreview,
      devPreviewAvailable: store.hasDevPreview,
      devParity: normalizeDevParity(st.devParity, st.screens, store.cfg.devTarget),
      transcribeAvailable: Boolean(getEffectiveOpenAiKey()),
      distillAvailable: isAiDistillEnabled(),
      aiSettings: session.role === 'owner' ? getPublicAiSettings() : null,
      faultCount: session.role === 'owner' ? faultLog.count() : 0,
      tasteSummary: {
        activeCount: tasteStore.rules.length,
        candidatesCount: tasteStore.candidates.length,
        pendingSignals: tasteCheck.pendingSignals,
        distillEveryN: tasteCheck.everyN,
        lastDistilledAt: tasteStore.lastDistilledAt,
        rules: tasteStore.rules,
        ...(tasteStore.loadError ? { loadError: tasteStore.loadError } : {}),
      },
      release,
      releaseHistory,
      chapters: st.chapters,
      subchapters: st.subchapters,
      screens: screensWithAudit,
      stateAuditSummary: {
        mode: stateAuditReport.mode,
        checkedCount: stateAuditReport.checkedCount,
        completeCount: stateAuditReport.completeCount,
        incompleteCount: stateAuditReport.incompleteCount,
        exemptCount: stateAuditReport.exemptCount,
        incompleteScreens: stateAuditReport.incompleteScreens,
      },
      sliceDependencies: st.sliceDependencies,
      featureSpecs: st.featureSpecs || {},
      verdicts: st.verdicts,
      lifecycles: st.lifecycles || {},
      priorities: st.priorities,
      variantGroupOverrides: st.variantGroupOverrides || {},
      dynamicVariantGroups: Array.isArray(st.dynamicVariantGroups) ? st.dynamicVariantGroups : [],
      changeLedgerCount: Array.isArray(st.changeLedger) ? st.changeLedger.length : 0,
      changeLedger: Array.isArray(st.changeLedger) ? st.changeLedger.slice(-40).reverse() : [],
      qualityScore,
      checksLatest: getLatestProjectChecks(store),
      brainContext: normalizeBrainContext(st.brainContext),
      comments: st.comments,
    });
    return;
  }
  return false;
}

export { handleBootstrap };
