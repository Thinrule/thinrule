import { normalizeAppRoute } from './routes.js';
import { state } from '../core/store.js';
import { getScreenPresets, getActivePreset, getStoryId, hasAppPreviewFor } from './screens.js';

export function sanitizeClientVariantPreviewUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim().slice(0, 500);
  if (!trimmed) return '';
  if (/^(?:\?|\.\?|\.?\/\?)/.test(trimmed)) {
    return trimmed.replace(/^\.?\/?/, '/');
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('\\')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    // Reject unsafe schemes (javascript:, data:, etc.)
  }
  return '';
}

export function getStorybookBasePrefix() {
  if (state.storybookOrigin) {
    return String(state.storybookOrigin).replace(/\/+$/, '');
  }
  return state.projectMeta?.assetBase ? `./${state.projectMeta.assetBase}/storybook` : './storybook';
}

export function getProjectUpstreamDisplayUrl() {
  const raw = String(state.projectMeta?.upstreamUrl || state.projectMeta?.subtitle || '').trim();
  if (/^https?:\/\//i.test(raw)) return raw.replace(/\/+$/, '');
  return 'http://127.0.0.1:5173';
}

export function resolveVariantPreviewUrl(rawUrl) {
  const clean = sanitizeClientVariantPreviewUrl(rawUrl);
  if (!clean) return '';
  let resolved = clean;
  if (!/^https?:\/\//i.test(clean)) {
    const isInternalBoardPath = /^\/(?:app-preview|demo-app|storybook|projects|shots|api)\//i.test(clean);
    const proxyOrigin = String(state.projectMeta?.proxyOrigin || '').trim().replace(/\/+$/, '');
    if (!isInternalBoardPath && clean.startsWith('/') && proxyOrigin) {
      resolved = `${proxyOrigin}${clean}`;
    }
  }
  return appendCacheBust(resolved, state.iframeCacheBust);
}

export function buildLiveUrlForVariant(variant, fallbackSc = null, preferredPresetId = null) {
  if (!variant) return '';
  if (variant.previewUrl) {
    return resolveVariantPreviewUrl(variant.previewUrl);
  }
  const targetSc = variant.screenId ? state.screens.find((s) => s.id === variant.screenId) : fallbackSc;
  if (!targetSc) return '';
  return buildLiveUrlForScreen(targetSc, variant.preset || preferredPresetId || state.activePresetId);
}

export function buildLiveUrlForScreen(targetSc, preferredPresetId = null) {
  if (!targetSc) return '';
  const targetPresets = getScreenPresets(targetSc);
  const matchedPreset =
    (preferredPresetId && targetPresets.find((p) => p.id === preferredPresetId)) || targetPresets[0] || null;
  const hasApp = hasAppPreviewFor(targetSc);
  const storyId = getStoryId(targetSc);
  const sbAssetPrefix = getStorybookBasePrefix();
  if (hasApp && state.liveSource !== 'storybook' && !matchedPreset?.storyId) {
    const baseUrl = matchedPreset?.url || targetSc.liveAppUrl;
    const isCustomStateUrl =
      Boolean(matchedPreset?.customUrl) ||
      Boolean(
        matchedPreset?.url &&
          targetSc.liveAppUrl &&
          matchedPreset.url !== targetSc.liveAppUrl &&
          !/[?&]demo=/i.test(matchedPreset.url)
      );
    if (isCustomStateUrl) {
      return appendCacheBust(baseUrl, state.iframeCacheBust);
    }
    const demo = matchedPreset?.demo || state.demoMode || 'populated';
    return appendCacheBust(buildAppPreviewUrl(baseUrl, demo), state.iframeCacheBust);
  }
  const effectiveStoryId = matchedPreset?.storyId || storyId;
  if (!effectiveStoryId) return '';
  const rawArgs = matchedPreset?.args;
  let sbArgsQuery = '';
  if (typeof rawArgs === 'string' && rawArgs) {
    sbArgsQuery = `&args=${encodeURIComponent(rawArgs)}`;
  } else if (rawArgs && typeof rawArgs === 'object') {
    const pairs = Object.entries(rawArgs).map(([k, v]) => `${k}:${v}`).join(';');
    if (pairs) sbArgsQuery = `&args=${encodeURIComponent(pairs)}`;
  }
  return appendCacheBust(
    `${sbAssetPrefix}/iframe.html?id=${encodeURIComponent(effectiveStoryId)}&viewMode=story${sbArgsQuery}`,
    state.iframeCacheBust
  );
}

export function appendCacheBust(rawUrl, bust) {
  const s = String(rawUrl || '');
  if (!s || !bust) return s;
  const hashIdx = s.indexOf('#');
  const beforeHash = hashIdx >= 0 ? s.slice(0, hashIdx) : s;
  const hashPart = hashIdx >= 0 ? s.slice(hashIdx) : '';
  const qIdx = beforeHash.indexOf('?');
  const pathPart = qIdx >= 0 ? beforeHash.slice(0, qIdx) : beforeHash;
  const params = new URLSearchParams(qIdx >= 0 ? beforeHash.slice(qIdx + 1) : '');
  params.set('_v', String(bust));
  return `${pathPart}?${params.toString()}${hashPart}`;
}

export function buildAppPreviewUrl(rawUrl, demoMode) {
  const s = String(rawUrl || '');
  if (/\.html(?:[?#]|$)/i.test(s) && !s.includes('index.html')) {
    return s;
  }
  const hashIdx = s.indexOf('#');
  const beforeHash = hashIdx >= 0 ? s.slice(0, hashIdx) : s;
  const hashPart = hashIdx >= 0 ? s.slice(hashIdx) : '';
  const qIdx = beforeHash.indexOf('?');
  const basePath = qIdx >= 0 ? beforeHash.slice(0, qIdx) : beforeHash;
  const params = new URLSearchParams(qIdx >= 0 ? beforeHash.slice(qIdx + 1) : '');
  const existingDemo = params.get('demo');
  const explicitDemo = typeof demoMode === 'string' ? demoMode.trim() : '';
  if (
    existingDemo &&
    existingDemo !== 'populated' &&
    existingDemo !== 'empty' &&
    (!explicitDemo || explicitDemo === 'populated' || explicitDemo === existingDemo)
  ) {
    return `${basePath}?${params.toString()}${hashPart}`;
  }
  const cleanDemo = explicitDemo || existingDemo || 'populated';
  if (cleanDemo === 'empty') {
    params.set('demo', 'empty');
    params.set('sample', 'empty');
  } else {
    params.set('demo', cleanDemo);
    params.delete('sample');
  }
  return `${basePath}?${params.toString()}${hashPart}`;
}

export function getExpectedAppRoute(sc) {
  const activePreset = sc && state.activeScreenId === sc.id ? getActivePreset(sc) : getScreenPresets(sc)[0] || null;
  return normalizeAppRoute(activePreset?.url || sc?.liveAppUrl || '');
}

export function applyLiveRouteToUrl(baseUrl, liveRoute) {
  if (!baseUrl || !liveRoute) return baseUrl;
  const norm = normalizeAppRoute(liveRoute);
  if (!norm) return baseUrl;
  try {
    const isAbsolute = /^https?:\/\//i.test(String(baseUrl).trim());
    const u = new URL(baseUrl, window.location.href);
    const fmt = (urlObj) => (isAbsolute ? urlObj.href : `${urlObj.pathname}${urlObj.search}${urlObj.hash}`);
    if (norm.startsWith('#')) {
      u.hash = norm;
      return fmt(u);
    }
    if (u.hash && u.hash.startsWith('#/')) {
      u.hash = `#${norm.startsWith('/') ? norm : `/${norm}`}`;
      return fmt(u);
    }
    const qIdx = norm.indexOf('?');
    const nextPathRaw = qIdx >= 0 ? norm.slice(0, qIdx) : norm;
    const nextSearchRaw = qIdx >= 0 ? norm.slice(qIdx + 1) : '';
    const nextPath = nextPathRaw.startsWith('/') ? nextPathRaw : `/${nextPathRaw}`;
    const mountMatch = u.pathname.match(/^(\/projects\/[^/]+\/(?:app-preview|dev-preview))(?:\/|$)/i);
    if (mountMatch && !nextPath.toLowerCase().startsWith(mountMatch[1].toLowerCase())) {
      u.pathname = `${mountMatch[1]}${nextPath}`;
    } else {
      u.pathname = nextPath;
    }
    const mergedParams = new URLSearchParams(nextSearchRaw);
    for (const keepKey of ['demo', '_v']) {
      if (!mergedParams.has(keepKey) && u.searchParams.has(keepKey)) {
        mergedParams.set(keepKey, u.searchParams.get(keepKey));
      }
    }
    const qs = mergedParams.toString();
    u.search = qs ? `?${qs}` : '';
    u.hash = '';
    return fmt(u);
  } catch {
    return baseUrl;
  }
}
