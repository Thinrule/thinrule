import { DEFAULT_CHECKS_VIEWPORTS } from '../../server/edition.mjs';

function createTargets(ctx) {
  const { host, basePath } = ctx;

  function isLoopbackUrlString(rawUrl) {
    try {
      const u = new URL(rawUrl);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
      const h = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
      return h === '127.0.0.1' || h === 'localhost' || h === '::1';
    } catch {
      return false;
    }
  }

  function normalizeChecksViewports(rawViewports) {
    if (!Array.isArray(rawViewports) || rawViewports.length === 0) return DEFAULT_CHECKS_VIEWPORTS;
    const heights = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900, 1920: 1080 };
    const out = [];
    for (const item of rawViewports) {
      if (typeof item === 'number' || typeof item === 'string') {
        const w = Math.round(Number(String(item).replace(/px$/i, '')));
        if (Number.isFinite(w) && w >= 320 && w <= 3840) {
          out.push({ label: `${w}px`, width: w, height: heights[w] || (w <= 500 ? 844 : 900) });
        }
      } else if (item && typeof item === 'object') {
        const w = Math.round(Number(item.width));
        const h = Math.round(Number(item.height || heights[w] || (w <= 500 ? 844 : 900)));
        if (Number.isFinite(w) && w >= 320 && w <= 3840 && Number.isFinite(h) && h >= 320 && h <= 3840) {
          out.push({ label: String(item.label || `${w}px`), width: w, height: h });
        }
      }
    }
    return out.length > 0 ? out.slice(0, 6) : DEFAULT_CHECKS_VIEWPORTS;
  }

  function normalizeChecksRoutes(rawRoutes) {
    if (!Array.isArray(rawRoutes) || rawRoutes.length === 0) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < rawRoutes.length; i += 1) {
      const item = rawRoutes[i];
      const rawPath = typeof item === 'string' ? item : item && typeof item === 'object' ? item.path || item.route : '';
      const trimmed = String(rawPath || '').trim();
      if (!trimmed) continue;
      let norm = trimmed;
      if (/^https?:\/\//i.test(norm)) {
        try {
          const u = new URL(norm);
          norm = `${u.pathname || '/'}${u.search || ''}`;
        } catch {
          continue;
        }
      }
      if (!norm.startsWith('/')) norm = `/${norm}`;
      if (seen.has(norm)) continue;
      seen.add(norm);
      const slug = norm
        .replace(/^\/+/, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const id =
        (item && typeof item === 'object' && item.id ? String(item.id) : '') ||
        slug ||
        (out.length === 0 ? 'home' : `route-${out.length + 1}`);
      out.push({ id, path: norm });
      if (out.length >= 20) break;
    }
    return out;
  }

  function resolveChecksTargetAndRoutes(store, opts = {}) {
    const configuredUpstream = String(store?.cfg?.upstreamUrl || '').trim().replace(/\/+$/, '');
    const productScreens = (store?.state?.screens || []).filter(
      (sc) => sc && sc.bucket !== 'storybook' && sc.chapterId !== 'storybook' && sc.source !== 'storybook'
    );

    let baseUrl = '';
    if (opts.baseUrl && typeof opts.baseUrl === 'string' && opts.baseUrl.trim()) {
      const candidate = opts.baseUrl.trim().replace(/\/+$/, '');
      const matchesUpstream =
        configuredUpstream &&
        (() => {
          try {
            return new URL(candidate).origin === new URL(configuredUpstream).origin;
          } catch {
            return false;
          }
        })();
      if (!isLoopbackUrlString(candidate) && !matchesUpstream) {
        throw new Error('Checks baseUrl must be a loopback address or match the configured project upstreamUrl.');
      }
      baseUrl = candidate;
    } else if (configuredUpstream) {
      baseUrl = configuredUpstream;
    } else {
      for (const sc of productScreens) {
        const raw = String(sc.upstreamUrl || sc.liveAppUrl || sc.url || '').trim();
        if (/^https?:\/\//i.test(raw)) {
          try {
            const u = new URL(raw);
            baseUrl = u.origin;
            break;
          } catch {
            /* skip invalid url */
          }
        }
      }
      if (!baseUrl && store?.hasAppPreview && ctx.activePort) {
        const hostPart = host.includes(':') ? `[${host}]` : host;
        baseUrl = `http://${hostPart}:${ctx.activePort}${basePath}/demo-app`;
      }
    }

    if (!baseUrl) {
      throw new Error('No live application URL configured for this project. Start your app or configure upstreamUrl.');
    }

    let routes = normalizeChecksRoutes(opts.routes);
    if (routes.length === 0) {
      const derived = [];
      const seenPaths = new Set();
      let baseOrigin = '';
      try {
        baseOrigin = new URL(baseUrl).origin;
      } catch {
        baseOrigin = '';
      }
      for (const sc of productScreens) {
        let p = String(sc.route || '').trim();
        if (!p) {
          const rawUrl = String(sc.upstreamUrl || sc.liveAppUrl || sc.url || '').trim();
          if (/^https?:\/\//i.test(rawUrl)) {
            try {
              const u = new URL(rawUrl);
              if (!baseOrigin || u.origin === baseOrigin) {
                p = `${u.pathname || '/'}${u.search || ''}`;
              }
            } catch {
              /* ignore */
            }
          }
        }
        if (!p) continue;
        if (p.startsWith('#/')) p = `/${p}`;
        else if (!p.startsWith('/')) p = `/${p}`;
        if (seenPaths.has(p)) continue;
        seenPaths.add(p);
        derived.push({ id: String(sc.id || `route-${derived.length + 1}`), path: p });
        if (derived.length >= 20) break;
      }
      routes = derived.length > 0 ? derived : [{ id: 'home', path: '/' }];
    }

    return { baseUrl, routes };
  }

  return { isLoopbackUrlString, normalizeChecksViewports, resolveChecksTargetAndRoutes };
}

export { createTargets };
