import path from 'node:path';

function isBunfsPath(p) {
  return typeof p === 'string' && p.startsWith('/$bunfs/');
}

function resolveEmbeddedAsset(assetMap, reqSubpath) {
  if (!(assetMap instanceof Map)) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(String(reqSubpath || '').split('?')[0]);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const cleaned = decoded.replace(/^\/+/, '');
  if (!cleaned) {
    const idx = assetMap.get('index.html');
    return idx ? { rel: 'index.html', filePath: idx } : null;
  }
  const normalized = path.posix.normalize(cleaned);
  if (normalized === '..' || normalized.startsWith('../') || path.posix.isAbsolute(normalized)) {
    return null;
  }
  const direct = assetMap.get(normalized);
  if (direct) return { rel: normalized, filePath: direct };
  const nestedIndex = `${normalized.replace(/\/+$/, '')}/index.html`;
  const nested = assetMap.get(nestedIndex);
  if (nested) return { rel: nestedIndex, filePath: nested, needsSlashRedirect: !cleaned.endsWith('/') };
  return null;
}

export { isBunfsPath, resolveEmbeddedAsset };
