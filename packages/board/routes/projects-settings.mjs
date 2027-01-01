import { sendJson } from '../http/responses.mjs';

async function handleProjectsSettings(ctx, { req, pathname, res, session }) {
  const { defaultProjectId, listProjectSummaries, resolveAuthorizedProjectStore, readReleaseInfo } = ctx;

  if (req.method === 'GET' && pathname === '/api/projects') {
    sendJson(res, 200, {
      ok: true,
      defaultProject: defaultProjectId,
      projects: listProjectSummaries(session),
    });
    return;
  }

  const apiProjectMatch = pathname.match(/^\/api\/projects\/([^/]+)(?:\/(.*))?$/);
  if (apiProjectMatch) {
    const targetProjId = decodeURIComponent(apiProjectMatch[1]);
    const store = resolveAuthorizedProjectStore(res, targetProjId, session);
    if (!store) return;
    sendJson(res, 404, { ok: false, error: 'Not found' });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/release') {
    const { release, releaseHistory } = readReleaseInfo();
    sendJson(res, 200, { ok: true, release, releaseHistory });
    return;
  }
  return false;
}

export { handleProjectsSettings };
