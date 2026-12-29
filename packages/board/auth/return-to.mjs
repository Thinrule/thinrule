function sanitizeSafeReturnTo(raw) {
  if (typeof raw !== 'string') return '/';
  const val = raw.trim();
  if (!val || !val.startsWith('/') || val.startsWith('//')) return '/';
  if (val.includes('\\') || /[\x00-\x1f\x7f]/.test(val)) return '/';
  try {
    const parsed = new URL(val, 'http://localhost');
    if (parsed.origin !== 'http://localhost' || parsed.pathname.startsWith('//')) return '/';
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
}

export { sanitizeSafeReturnTo };
