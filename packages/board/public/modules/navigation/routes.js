export function normalizeAppRoute(raw) {
  const s = String(raw || '').trim();
  if (!s || /^storybook:\/\//i.test(s)) return '';
  const hashIdx = s.indexOf('#');
  if (hashIdx >= 0) {
    const hash = s.slice(hashIdx);
    if (hash === '#' || hash === '#/' || hash.startsWith('#/')) {
      if (hash === '#' || hash === '#/') return '#/';
      const qIdx = hash.indexOf('?');
      const rawPath = qIdx >= 0 ? hash.slice(0, qIdx) : hash;
      const cleanPath = rawPath.replace(/\/+$/, '') || '#/';
      const queryPart = qIdx >= 0 ? hash.slice(qIdx) : '';
      return `${cleanPath}${queryPart}`;
    }
  }
  const withoutHash = hashIdx >= 0 ? s.slice(0, hashIdx) : s;
  let pathname = '';
  let search = '';
  if (/^https?:\/\//i.test(withoutHash)) {
    try {
      const u = new URL(withoutHash);
      pathname = u.pathname || '/';
      u.searchParams.delete('_tb');
      const qs = u.searchParams.toString();
      search = qs ? `?${qs}` : '';
    } catch {
      return '';
    }
  } else if (withoutHash.startsWith('/')) {
    const qIdx = withoutHash.indexOf('?');
    pathname = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
    const rawSearch = qIdx >= 0 ? withoutHash.slice(qIdx + 1) : '';
    if (rawSearch) {
      const params = new URLSearchParams(rawSearch);
      params.delete('_tb');
      const qs = params.toString();
      search = qs ? `?${qs}` : '';
    }
  } else {
    return '';
  }
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  return `${cleanPath}${search}`;
}

export function applyAppRouteToUrl(rawUrl, appRoute) {
  const cleanRoute = normalizeAppRoute(appRoute);
  if (!cleanRoute) return rawUrl;
  const s = String(rawUrl || '');
  const hashIdx = s.indexOf('#');
  const beforeHash = hashIdx >= 0 ? s.slice(0, hashIdx) : s;
  const hasHashRoute = hashIdx >= 0 && (s.slice(hashIdx) === '#' || s.slice(hashIdx).startsWith('#/'));
  const isDemoAppUrl = /(?:^|\/)demo-app(?:\/|\?|#|$)/i.test(beforeHash);

  if (cleanRoute.startsWith('#')) {
    return `${beforeHash}${cleanRoute}`;
  }
  if (hasHashRoute || isDemoAppUrl) {
    const hashTarget = `#${cleanRoute.startsWith('/') ? cleanRoute : `/${cleanRoute}`}`;
    return `${beforeHash}${hashTarget}`;
  }
  const mountMatch = beforeHash.match(/^(\.?\/(?:projects\/[^/]+\/)?(?:app-preview|dev-preview))(?:\/|$)/i);
  if (mountMatch) {
    const nextPath = cleanRoute.startsWith('/') ? cleanRoute : `/${cleanRoute}`;
    if (!nextPath.toLowerCase().startsWith(mountMatch[1].replace(/^\./, '').toLowerCase())) {
      return `${mountMatch[1]}${nextPath}`;
    }
  }
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      return `${u.origin}${cleanRoute}`;
    } catch {
      return rawUrl;
    }
  }
  return cleanRoute;
}

export function parseUrlState(location) {
  const url = typeof location === 'string' ? new URL(location, 'http://localhost') : location;
  const query = new URLSearchParams(url.search || '');
  const hash = new URLSearchParams((url.hash || '').replace(/^#/, ''));
  const read = key => query.get(key) || hash.get(key) || '';
  return {
    project: read('project'), screen: read('screen'), comment: read('comment').trim(),
    group: read('group'), route: read('route'), mode: read('mode'), source: read('source'),
    preset: read('preset'), demo: read('demo'), tab: read('tab'), role: read('role'),
    world: read('world'), sub: read('sub'), compareView: read('compareView'),
  };
}

export function buildBoardUrl(base, values = {}) {
  const url = new URL(base);
  url.hash = '';
  url.search = '';
  for (const [key, value] of Object.entries(values)) {
    if (value != null && value !== '') url.searchParams.set(key, String(value));
  }
  return url.href;
}

export function extractScreenSectionAnchor(screen) {
  return {
    sectionId: String(screen?.sectionId || '').trim(),
    selector: String(screen?.scrollSelector || '').trim(),
  };
}
