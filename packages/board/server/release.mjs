import { __dirname } from './paths.mjs';
import fs from 'node:fs';
import path from 'node:path';

function createRelease(ctx) {
  const { options, dataDir, appPreviewDir } = ctx;

  const releaseManifestPath = path.resolve(
    options.releaseManifestPath ?? process.env.RELEASE_MANIFEST_PATH ?? path.join(__dirname, 'release-manifest.json')
  );
  const releaseHistoryPath = path.join(dataDir, 'release-history.json');

  function readReleaseInfo() {
    let release = null;
    if (fs.existsSync(releaseManifestPath)) {
      try {
        release = JSON.parse(fs.readFileSync(releaseManifestPath, 'utf8'));
      } catch {
        release = null;
      }
    }
    if (!release) {
      let mtimeIso = new Date().toISOString();
      try {
        const probe = appPreviewDir && fs.existsSync(path.join(appPreviewDir, 'index.html'))
          ? path.join(appPreviewDir, 'index.html')
          : path.join(__dirname, 'server.mjs');
        if (fs.existsSync(probe)) {
          mtimeIso = fs.statSync(probe).mtime.toISOString();
        }
      } catch {
        // ignore
      }
      release = {
        schema: 'thinrule-board-release.v1',
        releaseId: mtimeIso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z'),
        deployedAt: mtimeIso,
        kind: 'local',
        appHeadSha: '',
        boardHeadSha: '',
        worktrees: [],
        commits: [],
      };
    }
    let releaseHistory = [];
    if (fs.existsSync(releaseHistoryPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(releaseHistoryPath, 'utf8'));
        if (Array.isArray(parsed)) releaseHistory = parsed.slice(0, 15);
      } catch {
        releaseHistory = [];
      }
    }
    if (releaseHistory.length === 0 && release) {
      releaseHistory = [
        {
          releaseId: release.releaseId,
          deployedAt: release.deployedAt,
          kind: release.kind || 'full',
          appHeadSha: release.appHeadSha || '',
          boardHeadSha: release.boardHeadSha || '',
          topCommits: Array.isArray(release.commits) ? release.commits.slice(0, 5) : [],
        },
      ];
    }
    return { release, releaseHistory };
  }

  return { readReleaseInfo };
}

export { createRelease };
