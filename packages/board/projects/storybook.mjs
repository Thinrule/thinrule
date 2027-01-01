const DEFAULT_STORYBOOK_MAX_STORIES = 500;
function resolveStorybookMaxStories(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_STORYBOOK_MAX_STORIES;
  return Math.max(1, Math.min(2000, Math.floor(n)));
}

function isLoopbackHostname(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  return h === 'localhost' || h === '127.0.0.1' || h === '::1';
}

function sanitizeLocalStorybookUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    const allowRemote = String(process.env.THINRULE_ALLOW_REMOTE_STORYBOOK || '').trim() === '1';
    if (!allowRemote && !isLoopbackHostname(u.hostname)) return '';
    return u.origin;
  } catch {
    return '';
  }
}

function slugifyKey(raw, fallback = 'group') {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return clean || fallback;
}

function mergeStorybookIndexIntoCatalog(targetState, indexObj, storybookBaseUrl = './storybook', maxStories = DEFAULT_STORYBOOK_MAX_STORIES) {
  if (!targetState || !indexObj || typeof indexObj !== 'object') return 0;
  const rawEntries =
    indexObj.entries && typeof indexObj.entries === 'object'
      ? Object.values(indexObj.entries)
      : indexObj.stories && typeof indexObj.stories === 'object'
        ? Object.values(indexObj.stories)
        : [];
  const stories = rawEntries.filter((e) => {
    if (!e || typeof e !== 'object' || !e.id) return false;
    const t = String(e.type || 'story').toLowerCase();
    return t === 'story';
  });
  if (stories.length === 0) return 0;

  const cleanBase = String(storybookBaseUrl || './storybook').replace(/\/+$/, '');
  const limit = resolveStorybookMaxStories(maxStories);
  if (!Array.isArray(targetState.chapters)) targetState.chapters = [];
  if (!Array.isArray(targetState.subchapters)) targetState.subchapters = [];
  if (!Array.isArray(targetState.screens)) targetState.screens = [];

  // Keep non-auto-imported screens and subchapters intact
  targetState.screens = targetState.screens.filter((s) => !(s && s._autoStorybook === true));
  targetState.subchapters = targetState.subchapters.filter((sub) => !(sub && sub._autoStorybook === true));

  let sbChapter = targetState.chapters.find((ch) => ch && ch.id === 'ch-storybook-ui');
  if (!sbChapter) {
    sbChapter = {
      id: 'ch-storybook-ui',
      number: targetState.chapters.length + 1,
      title: 'Storybook',
      subtitle: 'Component library',
      version: 'V1',
    };
    targetState.chapters.push(sbChapter);
  }

  const subMap = new Map(
    targetState.subchapters.filter((s) => s && s.chapterId === 'ch-storybook-ui').map((s) => [s.id, s])
  );
  const existingIds = new Set(targetState.screens.map((s) => s && s.id).filter(Boolean));
  let added = 0;

  for (const item of stories.slice(0, limit)) {
    const storyId = String(item.id).trim();
    const screenId = `sb-${storyId}`;
    if (existingIds.has(screenId)) continue;
    existingIds.add(screenId);

    const rawTitle = String(item.title || 'Components').trim();
    const segments = rawTitle.split('/').map((s) => s.trim()).filter(Boolean);
    const topGroup = segments[0] || 'Components';
    const subId = `sub-sb-${slugifyKey(topGroup, 'components')}`;
    if (!subMap.has(subId)) {
      const subObj = {
        id: subId,
        chapterId: 'ch-storybook-ui',
        title: topGroup,
        subtitle: `${topGroup} components`,
        _autoStorybook: true,
      };
      subMap.set(subId, subObj);
      targetState.subchapters.push(subObj);
    }

    const storyName = String(item.name || 'Default').trim();
    const componentPath = segments.length > 1 ? segments.slice(1).join(' / ') : topGroup;
    const storyUrl = `${cleanBase}/iframe.html?id=${encodeURIComponent(storyId)}&viewMode=story`;

    targetState.screens.push({
      id: screenId,
      chapterId: 'ch-storybook-ui',
      subchapterId: subId,
      title: `${componentPath} · ${storyName}`,
      route: `storybook://${storyId}`,
      version: 'V1',
      onStand: true,
      bucket: 'storybook',
      kind: 'storybook',
      visibility: 'primary',
      storyId,
      liveSource: 'storybook',
      defaultStageMode: 'live',
      lifecycleStatus: 'as_is',
      summary: `${rawTitle} / ${storyName}`,
      presets: [{ id: 'story', label: storyName, storyId }],
      _autoStorybook: true,
    });
    added += 1;
  }

  sbChapter.totalStoriesCount = stories.length;
  sbChapter.importedStoriesCount = added;
  if (stories.length > added) {
    sbChapter.subtitle = `Component library (${added} of ${stories.length} stories)`;
  }

  return added;
}

async function fetchStorybookIndexJson(storybookUrl, timeoutMs = 3000) {
  const clean = sanitizeLocalStorybookUrl(storybookUrl);
  if (!clean) return null;
  for (const suffix of ['/index.json', '/stories.json']) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();
    try {
      const res = await fetch(`${clean}${suffix}`, {
        method: 'GET',
        redirect: 'manual',
        signal: ctrl.signal,
        headers: { accept: 'application/json' },
      });
      if (!res.ok) continue;
      const parsed = await res.json();
      if (parsed && typeof parsed === 'object' && (parsed.entries || parsed.stories)) {
        return parsed;
      }
    } catch {
      // Try next endpoint
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

export {
  resolveStorybookMaxStories, sanitizeLocalStorybookUrl, mergeStorybookIndexIntoCatalog,
  fetchStorybookIndexJson,
};
