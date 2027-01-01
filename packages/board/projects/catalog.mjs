function isLoopbackHostName(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  return h === 'localhost' || h === '127.0.0.1' || h === '::1';
}

function sanitizeCatalogDevUrl(raw, allowedOrigin = '') {
  const s = String(raw || '').trim();
  if (!s || s.length > 1000) return '';
  if (/[\x00-\x1f\x7f\\]/.test(s)) return '';
  if ((s.startsWith('/') && !s.startsWith('//')) || (s.startsWith('./') && !s.startsWith('.//'))) {
    try {
      const normalized = new URL(s, 'https://thinrule.local');
      if (normalized.origin !== 'https://thinrule.local') return '';
    } catch {
      return '';
    }
    return s;
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (parsed.username || parsed.password) return '';
    if (isLoopbackHostName(parsed.hostname)) return parsed.href;
    if (allowedOrigin) {
      try {
        const ao = new URL(String(allowedOrigin));
        if (ao.username || ao.password) return '';
        if ((ao.protocol === 'http:' || ao.protocol === 'https:') && parsed.origin === ao.origin) {
          return parsed.href;
        }
      } catch {
        // ignore invalid allowedOrigin
      }
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizeScreenDevUrls(screens, allowedOrigin = '') {
  if (!Array.isArray(screens)) return [];
  return screens.map((sc) => {
    if (!sc || typeof sc !== 'object') return sc;
    let changed = false;
    let nextDevAppUrl = sc.devAppUrl;
    if (sc.devAppUrl !== undefined && sc.devAppUrl !== null) {
      const clean = sanitizeCatalogDevUrl(sc.devAppUrl, allowedOrigin);
      if (clean !== sc.devAppUrl) {
        nextDevAppUrl = clean;
        changed = true;
      }
    }
    let nextDevPresetUrls = sc.devPresetUrls;
    if (sc.devPresetUrls && typeof sc.devPresetUrls === 'object' && !Array.isArray(sc.devPresetUrls)) {
      const cleanedMap = {};
      for (const [k, v] of Object.entries(sc.devPresetUrls)) {
        const clean = sanitizeCatalogDevUrl(v, allowedOrigin);
        if (clean) cleanedMap[k] = clean;
        if (clean !== v) changed = true;
      }
      nextDevPresetUrls = cleanedMap;
    }
    if (!changed) return sc;
    return {
      ...sc,
      devAppUrl: nextDevAppUrl,
      ...(nextDevPresetUrls !== undefined ? { devPresetUrls: nextDevPresetUrls } : {}),
    };
  });
}

export { sanitizeCatalogDevUrl, sanitizeScreenDevUrls };
