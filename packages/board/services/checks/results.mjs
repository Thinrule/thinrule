import { encodeProjectStorageKey } from '../../projects/registry.mjs';
import fs from 'node:fs';
import path from 'node:path';

function createResults(ctx) {
  const { defaultProjectId, projectStores, dataDir } = ctx;

  const activeChecksRuns = new Map();

  function getProjectChecksDir(projectOrStore) {
    const rawId = typeof projectOrStore === 'string' ? projectOrStore : projectOrStore?.cfg?.id || defaultProjectId;
    if (projectStores.size <= 1 && rawId === defaultProjectId) {
      return path.join(dataDir, 'checks');
    }
    const encodedKey = encodeProjectStorageKey(rawId, defaultProjectId);
    return path.join(dataDir, 'checks', encodedKey);
  }

  function loadLatestChecksDiff(checksDir, latestRun) {
    if (!checksDir || !latestRun?.runId) return null;
    const p = path.join(checksDir, 'latest-diff.json');
    if (!fs.existsSync(p)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (parsed && parsed.currentRunId === latestRun.runId) return parsed;
    } catch {
      /* ignore corrupt diff cache */
    }
    return null;
  }

  function saveLatestChecksDiff(checksDir, diff) {
    if (!checksDir) return;
    const p = path.join(checksDir, 'latest-diff.json');
    try {
      fs.mkdirSync(checksDir, { recursive: true, mode: 0o700 });
      if (diff && diff.hasBaseline) {
        fs.writeFileSync(p, JSON.stringify(diff, null, 2));
      } else if (fs.existsSync(p)) {
        fs.unlinkSync(p);
      }
    } catch {
      /* non-fatal */
    }
  }

  function decorateChecksFinding(finding, runId, store) {
    if (!finding || typeof finding !== 'object') return finding;
    if (!finding.evidencePath) return { ...finding };
    const file = path.basename(String(finding.evidencePath));
    const q = store?.cfg?.id && store.cfg.id !== defaultProjectId ? `?project=${encodeURIComponent(store.cfg.id)}` : '';
    return {
      ...finding,
      evidenceFile: file,
      evidenceUrl: `api/checks/evidence/${encodeURIComponent(runId)}/${encodeURIComponent(file)}${q}`,
    };
  }

  function decorateChecksRun(run, store) {
    if (!run || typeof run !== 'object') return null;
    const runId = String(run.runId || '');
    return {
      ...run,
      core: run.core
        ? {
            ...run.core,
            findings: Array.isArray(run.core.findings)
              ? run.core.findings.map((f) => decorateChecksFinding(f, runId, store))
              : [],
          }
        : run.core,
      typography: run.typography
        ? {
            ...run.typography,
            findings: Array.isArray(run.typography.findings)
              ? run.typography.findings.map((f) => decorateChecksFinding(f, runId, store))
              : [],
          }
        : run.typography,
      craft: run.craft
        ? {
            ...run.craft,
            findings: Array.isArray(run.craft.findings)
              ? run.craft.findings.map((f) => decorateChecksFinding(f, runId, store))
              : [],
          }
        : run.craft,
      accessibility: run.accessibility
        ? {
            ...run.accessibility,
            findings: Array.isArray(run.accessibility.findings)
              ? run.accessibility.findings.map((f) => decorateChecksFinding(f, runId, store))
              : [],
          }
        : run.accessibility,
    };
  }

  return {
    activeChecksRuns, getProjectChecksDir, loadLatestChecksDiff, saveLatestChecksDiff,
    decorateChecksRun,
  };
}

export { createResults };
