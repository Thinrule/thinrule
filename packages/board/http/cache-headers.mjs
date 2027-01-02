import { createHash } from 'node:crypto';
import fs from 'node:fs';

const assets = Object.freeze(['.js', '.mjs', '.css', '.woff2', '.svg', '.png', '.webp', '.ico', '.wav', '.mp3', '.ogg']);

export function computeWeakEtag(source) {
  const key = Buffer.isBuffer(source)
    ? createHash('sha256').update(source).digest('hex')
    : [source.size, source.mtimeMs, source.ctimeMs].join('-');
  return `W/"${key}"`;
}

function assetTag(filePath, embeddedTags) {
  if (!filePath.startsWith('/$bunfs/')) return computeWeakEtag(fs.statSync(filePath));
  // Embedded paths are immutable for the life of a board and can share synthetic timestamps.
  if (!embeddedTags.has(filePath)) embeddedTags.set(filePath, computeWeakEtag(fs.readFileSync(filePath)));
  return embeddedTags.get(filePath);
}

export function buildStaticCacheHeaders(filePath, ext, urlSearch, pathname = filePath, embeddedTags = new Map()) {
  if (!assets.includes(ext) || /(?:^|\/)(?:api|mcp|oauth)(?:\/|$)/i.test(pathname)) {
    return { 'Cache-Control': 'private, no-store' };
  }
  const query = new URLSearchParams(urlSearch);
  const versioned = /\/dist\/[^/]+-[a-z0-9]{8}\.js$/i.test(pathname) ||
    ['v', 'version', 'hash'].some(key => query.get(key)?.trim());
  return {
    'Cache-Control': versioned
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=300, stale-while-revalidate=60',
    ETag: assetTag(filePath, embeddedTags),
  };
}

export function isNotModified(req, tag) {
  if (!tag || !['GET', 'HEAD'].includes(req.method)) return false;
  const validators = req.headers['if-none-match'] || '';
  return validators.split(',').some(value => {
    const clean = value.trim();
    return clean === '*' || clean.replace(/^W\//, '') === tag.replace(/^W\//, '');
  });
}
