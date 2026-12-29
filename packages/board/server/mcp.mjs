import * as FREE_EDITION from '../editions/free.mjs';
import { VALID_COMMENT_STATUSES, MAX_SHOT_BYTES, MAX_ATTACHMENTS_PER_MSG } from './constants.mjs';
import {
  createMcpHandler, thinruleProfile, syncVariantGroupFromThreadOptions, closeVariantGroupsForThread,
  manageVariantGroupsInStore, normalizeBrainContext,
} from './edition.mjs';

function createMcp(ctx) {
  const {
    isFreeEdition, resolveProjectStore, defaultProjectId, canAccessProject, publicDemoMode,
    emitBoardEvent, publicBaseUrl, options, surfaceProfile, extraMcpTools, listProjectSummaries,
    dataDir, scheduleActiveDuplicateCheck, scheduleThreadSummary, triggerAutoDistillSafe,
    computePossibleDuplicatesForComment, mergeThreadsInStore, faultLog, loadProjectTasteStore,
    getProjectCommentShotsDir, buildQualityReportForStore, getLatestProjectChecks, executeProjectChecks,
  } = ctx;

  const mcp = isFreeEdition
    ? FREE_EDITION.createEditionMcpHandler({
        resolveProjectStore,
        defaultProjectId,
        canAccessProject,
        readonly: publicDemoMode === 'readonly',
        emitBoardEvent,
      })
    : createMcpHandler({
        publicBaseUrl,
        defaultProjectId,
        serverName: options.serverName || 'thinrule-board',
        profile: options.profile || thinruleProfile,
        surfaceProfile,
        extraMcpTools,
        readonly: publicDemoMode === 'readonly',
        resolveProjectStore,
        canAccessProject,
        listProjectSummaries,
        validCommentStatuses: new Set(VALID_COMMENT_STATUSES),
        dataDir,
        maxShotBytes: MAX_SHOT_BYTES,
        maxAttachmentsPerMsg: MAX_ATTACHMENTS_PER_MSG,
        emitBoardEvent,
        onThreadCreated: (store, comment) => scheduleActiveDuplicateCheck(store, comment.id),
        onThreadReplied: (store, comment) => {
          scheduleThreadSummary(store, comment.id);
          if (comment?.status === 'resolved') {
            void triggerAutoDistillSafe(store);
          }
        },
        computePossibleDuplicates: computePossibleDuplicatesForComment,
        mergeThreads: mergeThreadsInStore,
        syncVariantGroupFromOptions: (store, comment, rawOptions, opts = {}) =>
          syncVariantGroupFromThreadOptions(store, comment, rawOptions, { ...opts, publicBaseUrl }),
        closeVariantGroupsForThread,
        manageVariantGroups: async (store, params, actor) => {
          const res = await manageVariantGroupsInStore(store, params, actor, { publicBaseUrl });
          if (params?.action === 'resolve' || params?.chosenKey) {
            await triggerAutoDistillSafe(store);
          }
          return res;
        },
        listFaults: (opts) => faultLog.list(opts),
        getTasteStore: (store) => loadProjectTasteStore(store?.cfg?.id || defaultProjectId),
        getCommentShotsDir: (store) => getProjectCommentShotsDir(store),
        getQualityReport: (store, opts = {}) => buildQualityReportForStore(store, opts),
        getLatestChecks: (store, opts = {}) => getLatestProjectChecks(store, opts),
        runProjectChecks: (store, opts = {}) => executeProjectChecks(store, opts),
        getBrainContext: (store) => normalizeBrainContext(store?.state?.brainContext),
        setBrainContext: async (store, patch = {}) => {
          const beforeSnapshot = store.snapshotMutableState();
          const nowIso = new Date().toISOString();
          const current = normalizeBrainContext(store.state.brainContext);
          const nextPassport =
            patch.productPassport && typeof patch.productPassport === 'object'
              ? { ...current.productPassport, ...patch.productPassport, updatedAt: nowIso }
              : current.productPassport;
          const nextScreens = { ...(current.screens || {}) };
          let savedScreenId = '';
          if (patch.screenId && patch.screenAnalysis && typeof patch.screenAnalysis === 'object') {
            savedScreenId = store.resolveCanonicalScreenId(String(patch.screenId)) || String(patch.screenId);
            nextScreens[savedScreenId] = { ...(nextScreens[savedScreenId] || {}), ...patch.screenAnalysis, updatedAt: nowIso };
          }
          const normalized = normalizeBrainContext({ productPassport: nextPassport, screens: nextScreens });
          store.state.brainContext = normalized;
          store.state.updatedAt = nowIso;
          await store.persistOrRevert(beforeSnapshot);
          emitBoardEvent(store.cfg.id, { type: 'brain_updated', screenId: savedScreenId || null });
          return { normalized, savedScreenId };
        },
      });

  return { mcp };
}

export { createMcp };
