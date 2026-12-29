import { sendPlain, sendJson } from '../http/responses.mjs';
import { isLoopbackRemoteAddress } from './hosts.mjs';

function createProjects(ctx) {
  const {
    trustProxy, isAllowedBoardHost, host, basePath, defaultStore, isFreeEdition, defaultProjectId,
    projectStores, authorizeProjectHook, getActiveTaskIdForStore, sanitizeTaskId,
  } = ctx;

  function getRequestOrigin(req) {
    const trustedHop = trustProxy && isLoopbackRemoteAddress(req.socket?.remoteAddress);
    if (trustedHop) {
      const rawProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
      const proto = rawProto === 'https' ? 'https' : 'http';
      const rawXfh = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
      const reqHost =
        rawXfh && isAllowedBoardHost(rawXfh)
          ? rawXfh
          : String(req.headers.host || `${host}:${ctx.activePort}`).split(',')[0].trim();
      return `${proto}://${reqHost}${basePath}`;
    }
    const reqHost = String(req.headers.host || `${host}:${ctx.activePort}`).split(',')[0].trim();
    return `http://${reqHost}${basePath}`;
  }

  function resolveProjectStore(rawId) {
    const clean = String(rawId || '').trim();
    if (!clean) return defaultStore;
    if (isFreeEdition && clean !== defaultProjectId) return null;
    return projectStores.get(clean) || null;
  }

  function canAccessProject(store, session, action = 'read') {
    if (!store) return false;
    if (isFreeEdition && store.cfg.id !== defaultProjectId) return false;
    if (store.cfg.ownerOnly && session?.role !== 'owner') return false;
    if (authorizeProjectHook && !authorizeProjectHook(session, store.cfg.id, action)) return false;
    return true;
  }

  function buildFreeProjectSummary(store) {
    const raw = store.getSummary();
    const activeTaskId = getActiveTaskIdForStore(store);
    const freeScreens = (store.state.screens || []).filter(
      (sc) => sc && sc.bucket !== 'storybook' && sc.liveSource !== 'storybook' && sc.chapterId !== 'ch-storybook-ui'
    );
    const taskComments = (store.state.comments || []).filter(
      (c) => c && c.bucket !== 'claude-archive' && sanitizeTaskId(c.taskId || 'default-task') === activeTaskId
    );
    let openCommentsCount = 0;
    let pendingOwnerCount = 0;
    let readyForReviewCount = 0;
    for (const c of taskComments) {
      const st = c.status === 'reopened' ? 'open' : (c.status || 'open');
      if (st === 'resolved') continue;
      openCommentsCount += 1;
      if (st === 'ready_for_review') readyForReviewCount += 1;
      const replies = Array.isArray(c.replies) ? c.replies : [];
      const latest = replies.length > 0 ? replies[replies.length - 1] : c;
      if ((latest?.role || 'team') === 'owner') {
        pendingOwnerCount += 1;
      }
    }
    return {
      ...raw,
      screenCount: freeScreens.length,
      commentCount: taskComments.length,
      openCommentsCount,
      pendingOwnerCount,
      readyForReviewCount,
      storybookAvailable: false,
      shotsAvailable: false,
      devPreviewAvailable: false,
      hasProjectRules: false,
    };
  }

  function listProjectSummaries(session) {
    if (isFreeEdition) {
      return defaultStore && canAccessProject(defaultStore, session) ? [buildFreeProjectSummary(defaultStore)] : [];
    }
    return Array.from(projectStores.values())
      .filter((store) => canAccessProject(store, session))
      .map((store) => store.getSummary());
  }

  function resolveAuthorizedProjectStore(res, rawId, session, plainText = false, action = 'read') {
    const store = resolveProjectStore(rawId);
    if (!store) {
      if (plainText) sendPlain(res, 404, 'Unknown project');
      else sendJson(res, 404, { ok: false, error: `Unknown project: ${rawId}` });
      return null;
    }
    if (!canAccessProject(store, session, action)) {
      if (plainText) sendPlain(res, 403, 'Forbidden');
      else sendJson(res, 403, { ok: false, error: 'Forbidden' });
      return null;
    }
    return store;
  }

  return {
    getRequestOrigin, resolveProjectStore, canAccessProject, buildFreeProjectSummary,
    listProjectSummaries, resolveAuthorizedProjectStore,
  };
}

export { createProjects };
