import {
  resolveStateGateMode, auditCatalogStates, loadLatestCheckRun, computeProjectQualityScore,
  buildActionableQualityReport,
} from '../server/edition.mjs';
import { buildComponentUsageGraph } from './component-graph.mjs';

function createQuality(ctx) {
  const { faultLog, readReleaseInfo, publicBaseUrl } = ctx;

  function buildProjectQualityPayload(store, release) {
    const st = store.state;
    const stateGateMode = resolveStateGateMode(store.cfg);
    const stateAuditReport = auditCatalogStates(st.screens || [], { mode: stateGateMode });
    const rawComponentGraph = buildComponentUsageGraph(st, st.componentLinks || null);
    const componentGraph = rawComponentGraph.summary.totalComponents > 0 ? rawComponentGraph : null;
    const projectFaultItems = faultLog.list({ source: 'all', project: store.cfg.id, limit: 200 }).items || [];
    const snapshots = Array.isArray(st.qualitySnapshots) ? st.qualitySnapshots : [];
    const releaseId = String(release?.releaseId || '');
    const latestSnap = snapshots[0] || null;
    const prevSnap =
      snapshots.find((s) => s && (s.releaseId !== releaseId || s.id !== latestSnap?.id)) ||
      snapshots[1] ||
      null;
    const latestChecks = loadLatestCheckRun(ctx.getProjectChecksDir(store));
    const report = computeProjectQualityScore({
      projectId: store.cfg.id,
      screens: st.screens || [],
      brainContext: st.brainContext,
      chapters: st.chapters || [],
      stateAudit: stateAuditReport,
      bundleAudit: { available: false },
      craftAudit: latestChecks?.craft || null,
      componentGraph,
      faults: projectFaultItems,
      verdicts: st.verdicts || {},
      comments: st.comments || [],
      previousSnapshot: prevSnap,
      releaseId,
    });
    return {
      stateAuditReport,
      componentGraph,
      qualityScore: {
        ...report,
        history: snapshots.slice(0, 8),
      },
    };
  }

  function buildQualityReportForStore(store, { captureSnapshot = false, note = 'Report snapshot', baseUrl = '' } = {}) {
    const { release } = readReleaseInfo();
    const built = buildProjectQualityPayload(store, release);
    if (captureSnapshot && typeof store.recordQualitySnapshot === 'function') {
      store.recordQualitySnapshot(built.qualityScore, { note, force: true });
      void store.persistState();
    }
    return buildActionableQualityReport(
      {
        ...built.qualityScore,
        history: Array.isArray(store.state.qualitySnapshots) ? store.state.qualitySnapshots.slice(0, 8) : [],
      },
      {
        projectTitle: store.cfg.title || store.cfg.id,
        boardUrl: baseUrl || publicBaseUrl,
      }
    );
  }

  return { buildProjectQualityPayload, buildQualityReportForStore };
}

export { createQuality };
