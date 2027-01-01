import { normalizeAppRoute, parseUrlState, buildBoardUrl } from './routes.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { resolveScreenId, getScreenPresets } from './screens.js';

export function stripPreviewMountPrefix(pathStr) {
  let cleaned = String(pathStr || '')
    .replace(/^\/projects\/[^/]+\/(?:app-preview|dev-preview|demo-app)(?=\/|$|\?)/i, '')
    .replace(/^\.?\/(?:app-preview|dev-preview|demo-app)(?=\/|$|\?)/i, '')
    .replace(/^\/index\.html(?=\/|$|\?)/i, '');
  const hashRouteIdx = cleaned.indexOf('#/');
  if (hashRouteIdx >= 0) cleaned = cleaned.slice(hashRouteIdx + 1);
  if (!cleaned || cleaned.startsWith('?')) return `/${cleaned}`;
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

export function formatRouteLabel(route) {
  const norm = normalizeAppRoute(route);
  if (!norm) return '';
  return stripPreviewMountPrefix(norm.replace(/^#/, ''))
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id');
}

export function matchRoutePattern(pattern, basePath) {
  const patSegs = String(pattern || '')
    .toLowerCase()
    .split('?')[0]
    .split('/')
    .filter(Boolean);
  const pathSegs = String(basePath || '')
    .toLowerCase()
    .split('?')[0]
    .split('/')
    .filter(Boolean);
  if (!patSegs.length || patSegs.length !== pathSegs.length) return false;
  let hasParam = false;
  for (let i = 0; i < patSegs.length; i += 1) {
    if (patSegs[i].startsWith(':')) {
      hasParam = true;
      if (!pathSegs[i]) return false;
    } else if (patSegs[i] !== pathSegs[i]) {
      return false;
    }
  }
  return hasParam;
}

export function findScreenForAppRoute(route, excludeScreenId = null) {
  const norm = normalizeAppRoute(route);
  if (!norm) return null;
  const canonicalPath = formatRouteLabel(norm).toLowerCase();
  const basePath = canonicalPath.split('?')[0].replace(/\/+$/, '') || '/';
  const candidates = (state.screens || []).filter(
    (s) => s && s.id !== excludeScreenId && !isStorybookChapterId(s.chapterId) && !s.sectionId && s.liveAppUrl
  );
  // Preserve catalog order within a role, and keep direct routes to other screens reachable.
  if (state.viewRole && state.viewRole !== 'all') {
    candidates.sort((a, b) => Number(doesScreenMatchViewRole(b)) - Number(doesScreenMatchViewRole(a)));
  }
  // 1. Exact normalized route match (including query params)
  for (const s of candidates) {
    if (formatRouteLabel(s.liveAppUrl).toLowerCase() === canonicalPath) return s;
    for (const pr of getScreenPresets(s)) {
      if (pr?.url && formatRouteLabel(pr.url).toLowerCase() === canonicalPath) return s;
    }
  }
  // 2. Exact base path match (static routes win over :param patterns)
  for (const s of candidates) {
    const sBase = formatRouteLabel(s.liveAppUrl).toLowerCase().split('?')[0].replace(/\/+$/, '') || '/';
    if (sBase === basePath) return s;
    const rBase = s.route ? String(s.route).toLowerCase().split('?')[0].replace(/\/+$/, '') || '/' : '';
    if (rBase && !rBase.includes(':') && rBase === basePath) return s;
    for (const pr of getScreenPresets(s)) {
      const pBase = pr?.url ? formatRouteLabel(pr.url).toLowerCase().split('?')[0].replace(/\/+$/, '') || '/' : '';
      if (pBase && pBase === basePath) return s;
    }
  }
  // 3. Dynamic :param pattern match via screen.route
  for (const s of candidates) {
    if (s.route && matchRoutePattern(s.route, basePath)) return s;
  }
  // 4. Nested sub-path prefix fallback
  let bestPrefix = null;
  let bestPrefixLen = 0;
  for (const s of candidates) {
    const rBase = s.route ? String(s.route).toLowerCase().split('?')[0].replace(/\/+$/, '') : '';
    const sBase = formatRouteLabel(s.liveAppUrl).toLowerCase().split('?')[0].replace(/\/+$/, '');
    const anchor = rBase && !rBase.includes(':') ? rBase : sBase;
    if (anchor && anchor !== '/' && basePath.startsWith(`${anchor}/`) && anchor.length > bestPrefixLen) {
      bestPrefix = s;
      bestPrefixLen = anchor.length;
    }
  }
  return bestPrefix;
}

function isDynamicRouteSegment(seg) {
  const s = String(seg || '').trim().toLowerCase();
  return s === ':id' || s.startsWith(':') || /^\d+(?:\.\d+)*$/.test(s) || /^(?:sample|demo)-[a-z0-9-]+$/i.test(s);
}

function matchDevSegments(candidateBase, actualBase) {
  const cSegs = String(candidateBase || '').split('/').filter(Boolean);
  const aSegs = String(actualBase || '').split('/').filter(Boolean);
  if (!cSegs.length || cSegs.length !== aSegs.length) return false;
  for (let i = 0; i < cSegs.length; i += 1) {
    if (cSegs[i] === aSegs[i]) continue;
    if (isDynamicRouteSegment(cSegs[i])) continue;
    return false;
  }
  return true;
}

function queryKeysSignature(pathWithQuery) {
  const qIdx = String(pathWithQuery || '').indexOf('?');
  if (qIdx < 0) return '';
  const keys = Array.from(new URLSearchParams(String(pathWithQuery).slice(qIdx + 1)).keys()).sort();
  return keys.join('&');
}

export function findScreenForDevRoute(route, excludeScreenId = null) {
  const norm = normalizeAppRoute(route);
  if (!norm) return null;
  const canonicalPath = formatRouteLabel(norm).toLowerCase();
  const basePath = canonicalPath.split('?')[0].replace(/\/+$/, '') || '/';
  const actualQKeys = queryKeysSignature(canonicalPath);
  const candidates = (state.screens || []).filter(
    (s) => s && s.id !== excludeScreenId && !isStorybookChapterId(s.chapterId) && !s.sectionId && s.devAppUrl
  );
  const devUrlsOf = (s) => [
    s.devAppUrl,
    ...(s.devPresetUrls && typeof s.devPresetUrls === 'object' ? Object.values(s.devPresetUrls) : []),
  ].filter(Boolean);

  for (const s of candidates) {
    for (const u of devUrlsOf(s)) {
      if (formatRouteLabel(u).toLowerCase() === canonicalPath) return s;
    }
  }
  if (actualQKeys) {
    for (const s of candidates) {
      for (const u of devUrlsOf(s)) {
        const cPath = formatRouteLabel(u).toLowerCase();
        const cBase = cPath.split('?')[0].replace(/\/+$/, '') || '/';
        if (cBase === basePath && queryKeysSignature(cPath) === actualQKeys) return s;
      }
    }
  }
  for (const s of candidates) {
    for (const u of devUrlsOf(s)) {
      const cPath = formatRouteLabel(u).toLowerCase();
      const cBase = cPath.split('?')[0].replace(/\/+$/, '') || '/';
      if (cBase === basePath && !queryKeysSignature(cPath)) return s;
    }
  }
  for (const s of candidates) {
    for (const u of devUrlsOf(s)) {
      const cBase = formatRouteLabel(u).toLowerCase().split('?')[0].replace(/\/+$/, '') || '/';
      if (matchDevSegments(cBase, basePath)) return s;
    }
  }
  return findScreenForAppRoute(norm, excludeScreenId);
}

export function parseScreenFromUrl() {
  const { screen: id } = parseUrlState(window.location);
  if (!id) return null;
  const resolved = resolveScreenId(id);
  return state.screens.find((s) => s.id === resolved) || null;
}

export function parseCommentIdFromUrl() {
  return parseUrlState(window.location).comment || null;
}

export function buildBoardScreenHref(screenId, commentUid = '') {
  return buildBoardUrl(window.location.href, {
    project: state.projectId !== state.defaultProject ? state.projectId : '',
    screen: screenId, mode: 'live', comment: commentUid,
  });
}

export function getProjectViewRoles(projectId = state.projectId, profile = state.projectProfile) {
  const roles = profile?.viewRoles?.[projectId];
  return Array.isArray(roles) ? roles : [];
}

export function selectViewRole(roleId) {
  state.viewRole = getProjectViewRoles().some(role => role.id === roleId) ? roleId : 'all';
}

export function doesScreenMatchViewRole(screen, roleId = state.viewRole, roles = getProjectViewRoles()) {
  if (!roleId || roleId === 'all') return true;
  const role = roles.find(item => item.id === roleId);
  if (!role || !screen) return false;
  if (Array.isArray(screen.viewRoles)) return screen.viewRoles.includes(roleId);
  if (role.screenIds?.includes(screen.id)) return true;
  return getScreenPresets(screen).some(preset =>
    [preset?.id, preset?.demo].some(value => value && role.presetHints?.includes(value)));
}

export function doesEntryMatchViewRole(entry, roleId = state.viewRole) {
  const members = entry?.members?.length ? entry.members : [entry?.targetScreen];
  return members.some(screen => doesScreenMatchViewRole(screen, roleId));
}
