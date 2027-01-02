#!/usr/bin/env node
/* Thinrule Isolated Reverse Proxy (MIT License) - Zero Runtime Dependencies */
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import zlib from 'node:zlib';
import { Transform, pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';

const BRIDGE_CLIENT_PATH = fileURLToPath(new URL('./bridge-client.js', import.meta.url));
let defaultBridgeClientPath = BRIDGE_CLIENT_PATH;
export function setDefaultBridgeClientPath(filePath) {
  if (filePath) defaultBridgeClientPath = String(filePath);
}
const MAX_HTML_SNIFF_BYTES = 65536;
export const DEFAULT_BOARD_ORIGIN = 'http://127.0.0.1:4195';
export const DEFAULT_STRIP_COOKIE_NAMES = Object.freeze([
  'thinrule_session',
  'thinrule_board_auth'
]);

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade'
]);

const ALLOWED_HTML_FETCH_DESTS = new Set(['document', 'iframe']);

export function stripIpv6Brackets(hostname) {
  const h = String(hostname || '').trim();
  return h.startsWith('[') && h.endsWith(']') ? h.slice(1, -1) : h;
}

function isLoopbackHost(hostname) {
  const clean = stripIpv6Brackets(hostname).toLowerCase();
  return clean === '127.0.0.1' || clean === 'localhost' || clean === '::1';
}

function escapeHtmlAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function normalizeOrigin(raw) {
  if (!raw || raw === '*') return '';
  try {
    const parsed = new URL(String(raw));
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin && parsed.origin !== 'null' ? parsed.origin : '';
  } catch {
    return '';
  }
}

export function isAllowedHostHeader(hostHeader, { bindHost = '127.0.0.1', port, allowedHosts = [] } = {}) {
  if (typeof hostHeader !== 'string' || !hostHeader.trim() || /\s/.test(hostHeader)) {
    return false;
  }

  let hostname = '';
  let portStr;

  const ipv6Match = /^\[([0-9a-fA-F:]+)\](?::(\d+))?$/.exec(hostHeader);
  if (ipv6Match) {
    hostname = ipv6Match[1].toLowerCase();
    portStr = ipv6Match[2];
  } else {
    const hostMatch = /^([a-zA-Z0-9.-]+)(?::(\d+))?$/.exec(hostHeader);
    if (!hostMatch) return false;
    hostname = hostMatch[1].toLowerCase();
    portStr = hostMatch[2];
  }

  const expectedPort = Number(port);
  if (portStr !== undefined) {
    const parsedPort = Number(portStr);
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) return false;
    if (expectedPort > 0 && parsedPort !== expectedPort) return false;
  } else if (expectedPort !== 80 && expectedPort !== 443) {
    return false;
  }

  const allowed = new Set(['127.0.0.1', 'localhost', '::1']);
  const cleanBind = stripIpv6Brackets(bindHost).toLowerCase();
  if (cleanBind && cleanBind !== '0.0.0.0' && cleanBind !== '::') {
    allowed.add(cleanBind);
  }
  for (const extra of allowedHosts || []) {
    const cleanExtra = stripIpv6Brackets(extra).toLowerCase();
    if (cleanExtra) allowed.add(cleanExtra);
  }

  return allowed.has(hostname);
}

function buildStripCookieSet(extraNames = []) {
  const set = new Set();
  for (const name of DEFAULT_STRIP_COOKIE_NAMES) {
    set.add(String(name).trim().toLowerCase());
  }
  for (const name of extraNames || []) {
    const clean = String(name || '').trim().toLowerCase();
    if (clean) set.add(clean);
  }
  return set;
}

export function stripRequestCookies(cookieHeader, stripCookieNames = []) {
  if (!cookieHeader) return null;
  const stripSet = stripCookieNames instanceof Set ? stripCookieNames : buildStripCookieSet(stripCookieNames);
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : String(cookieHeader);
  const kept = [];

  for (const part of raw.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    const name = (eq === -1 ? trimmed : trimmed.slice(0, eq)).trim().toLowerCase();
    if (stripSet.has(name)) continue;
    kept.push(trimmed);
  }

  return kept.length > 0 ? kept.join('; ') : null;
}

export function buildBridgeScriptTag({ boardOrigin = DEFAULT_BOARD_ORIGIN, nonce = '', extraScriptSrcs = [] } = {}) {
  const cleanOrigin = normalizeOrigin(boardOrigin) || DEFAULT_BOARD_ORIGIN;
  const attrs = [
    'src="/__thinrule/bridge.js"',
    `data-board-origin="${escapeHtmlAttr(cleanOrigin)}"`,
    'data-thinrule-mode="proxy"'
  ];
  if (nonce) attrs.push(`nonce="${escapeHtmlAttr(nonce)}"`);
  const tags = [`<script ${attrs.join(' ')}></script>`];
  for (const src of Array.isArray(extraScriptSrcs) ? extraScriptSrcs : []) {
    const cleanSrc = String(src || '').trim();
    if (!cleanSrc || !cleanSrc.startsWith('/__thinrule/')) continue;
    const extraAttrs = [`src="${escapeHtmlAttr(cleanSrc)}"`];
    if (nonce) extraAttrs.push(`nonce="${escapeHtmlAttr(nonce)}"`);
    tags.push(`<script ${extraAttrs.join(' ')}></script>`);
  }
  return tags.join('');
}

function extractNonceFromTokens(tokens) {
  for (const token of tokens) {
    const match = /^'nonce-([^']+)'$/i.exec(token);
    if (match) return match[1];
  }
  return '';
}

function rewriteSingleCspPolicy(policy, cleanBoardOrigin) {
  const directives = policy
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const pieces = part.split(/\s+/);
      return {
        name: pieces[0].toLowerCase(),
        tokens: pieces.slice(1)
      };
    });

  const byName = new Map();
  for (const dir of directives) {
    if (!byName.has(dir.name)) byName.set(dir.name, dir);
  }

  let nonce = '';
  for (const key of ['script-src-elem', 'script-src', 'default-src']) {
    const dir = byName.get(key);
    if (dir) {
      const found = extractNonceFromTokens(dir.tokens);
      if (found) {
        nonce = found;
        break;
      }
    }
  }

  const outDirectives = [];

  for (const dir of directives) {
    if (dir.name === 'frame-ancestors') {
      /* Fail-closed: strictly scope framing to self and the concrete boardOrigin */
      outDirectives.push(`frame-ancestors 'self' ${cleanBoardOrigin}`);
      continue;
    }

    if (!nonce && (dir.name === 'script-src' || dir.name === 'script-src-elem')) {
      const nextTokens = dir.tokens.filter((t) => {
        const lower = t.toLowerCase();
        return lower !== "'none'" && lower !== "'strict-dynamic'";
      });
      if (!nextTokens.some((t) => t.toLowerCase() === "'self'")) {
        nextTokens.unshift("'self'");
      }
      outDirectives.push(`${dir.name} ${nextTokens.join(' ')}`);
      continue;
    }

    outDirectives.push(dir.tokens.length ? `${dir.name} ${dir.tokens.join(' ')}` : dir.name);
  }

  if (!nonce && !byName.has('script-src') && !byName.has('script-src-elem')) {
    const def = byName.get('default-src');
    if (def) {
      const allowsSelf = def.tokens.some((t) => {
        const lower = t.toLowerCase();
        return lower === "'self'" || lower === '*';
      });
      if (!allowsSelf) {
        outDirectives.push("script-src 'self'");
      }
    }
  }

  return {
    policy: outDirectives.join('; '),
    nonce
  };
}

export function rewriteCspHeader(cspHeader, boardOrigin = DEFAULT_BOARD_ORIGIN) {
  if (!cspHeader) return { header: null, nonce: '' };
  const cleanBoardOrigin = normalizeOrigin(boardOrigin) || DEFAULT_BOARD_ORIGIN;
  const list = Array.isArray(cspHeader) ? cspHeader : [String(cspHeader)];
  let extractedNonce = '';
  const rewritten = [];

  for (const entry of list) {
    const subPolicies = String(entry).split(',');
    const nextSubs = [];
    for (const sub of subPolicies) {
      const { policy, nonce } = rewriteSingleCspPolicy(sub, cleanBoardOrigin);
      if (nonce && !extractedNonce) extractedNonce = nonce;
      if (policy) nextSubs.push(policy);
    }
    if (nextSubs.length > 0) rewritten.push(nextSubs.join(', '));
  }

  return {
    header: rewritten.length === 0 ? null : rewritten.length === 1 ? rewritten[0] : rewritten,
    nonce: extractedNonce
  };
}

export function rewriteSetCookieHeaders(
  setCookieHeader,
  { isSecureProxy = false, stripCookieNames = [] } = {}
) {
  if (!setCookieHeader) return null;
  const stripSet = stripCookieNames instanceof Set ? stripCookieNames : buildStripCookieSet(stripCookieNames);
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [String(setCookieHeader)];
  const out = [];

  for (const cookie of list) {
    const parts = String(cookie).split(';');
    const head = parts[0].trim();
    const eq = head.indexOf('=');
    const cookieName = (eq === -1 ? head : head.slice(0, eq)).trim();

    if (stripSet.has(cookieName.toLowerCase())) {
      continue;
    }

    if (parts.length <= 1) {
      out.push(head);
      continue;
    }

    const hasSecurePrefix = cookieName.startsWith('__Host-') || cookieName.startsWith('__Secure-');
    const allowStripSecure = !isSecureProxy && !hasSecurePrefix;

    let strippedSecure = false;
    const rawAttrs = [];

    for (let i = 1; i < parts.length; i += 1) {
      const attr = parts[i].trim();
      if (!attr) continue;
      const lower = attr.toLowerCase();
      if (lower.startsWith('domain=')) continue;
      if (allowStripSecure && lower === 'secure') {
        strippedSecure = true;
        continue;
      }
      rawAttrs.push(attr);
    }

    const finalAttrs = [];
    for (const attr of rawAttrs) {
      const lower = attr.toLowerCase();
      if (strippedSecure && lower === 'partitioned') continue;
      if (strippedSecure && lower === 'samesite=none') {
        finalAttrs.push('SameSite=Lax');
        continue;
      }
      finalAttrs.push(attr);
    }

    out.push(finalAttrs.length > 0 ? `${head}; ${finalAttrs.join('; ')}` : head);
  }

  return out.length > 0 ? out : null;
}

function scanTagEndQuoteAware(str, startIdx) {
  let quote = 0;
  for (let i = startIdx; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (quote === 0) {
      if (code === 34 || code === 39) {
        quote = code;
      } else if (code === 62) {
        return i;
      }
    } else if (code === quote) {
      quote = 0;
    }
  }
  return -1;
}

function findRawTextCloseEnd(str, startIdx, tagName) {
  const lower = str.toLowerCase();
  const needle = `</${tagName}`;
  let pos = startIdx;
  while (pos < lower.length) {
    const idx = lower.indexOf(needle, pos);
    if (idx === -1) return -1;
    const after = idx + needle.length;
    if (after >= lower.length) return -1;
    const ch = lower[after];
    if (ch === '>' || ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === '/') {
      const gt = lower.indexOf('>', after);
      return gt === -1 ? -1 : gt + 1;
    }
    pos = after;
  }
  return -1;
}

export function findHtmlInjectionOffset(buf, isFinal = false) {
  const str = buf.toString('latin1');
  const len = str.length;
  const bomOffset =
    buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf ? 3 : 0;
  let doctypeEnd = -1;
  let i = bomOffset;

  while (i < len) {
    const lt = str.indexOf('<', i);
    if (lt === -1) break;
    i = lt;

    if (i + 1 >= len) {
      if (!isFinal) return { status: 'need-more' };
      break;
    }

    const next = str[i + 1];

    /* HTML comments, DOCTYPE, CDATA, declarations */
    if (next === '!') {
      const rem = len - i;
      if (rem < 4 && '<!--'.startsWith(str.slice(i))) {
        if (!isFinal) return { status: 'need-more' };
        break;
      }
      if (str.startsWith('<!--', i)) {
        const endComment = str.indexOf('-->', i + 4);
        if (endComment === -1) {
          if (!isFinal) return { status: 'need-more' };
          break;
        }
        i = endComment + 3;
        continue;
      }
      if (rem < 9 && '<![cdata['.startsWith(str.slice(i).toLowerCase())) {
        if (!isFinal) return { status: 'need-more' };
        break;
      }
      if (str.slice(i, i + 9).toUpperCase() === '<![CDATA[') {
        const endCdata = str.indexOf(']]>', i + 9);
        if (endCdata === -1) {
          if (!isFinal) return { status: 'need-more' };
          break;
        }
        i = endCdata + 3;
        continue;
      }
      if (rem < 9 && '<!doctype'.startsWith(str.slice(i).toLowerCase())) {
        if (!isFinal) return { status: 'need-more' };
        break;
      }
      const isDoctype =
        str.slice(i, i + 9).toLowerCase() === '<!doctype' &&
        (i + 9 === len || /[\s>]/.test(str[i + 9]));
      const closeIdx = scanTagEndQuoteAware(str, i + 2);
      if (closeIdx === -1) {
        if (!isFinal) return { status: 'need-more' };
        break;
      }
      if (isDoctype && doctypeEnd === -1) {
        doctypeEnd = closeIdx + 1;
      }
      i = closeIdx + 1;
      continue;
    }

    /* Processing instructions <?xml ...?> */
    if (next === '?') {
      const closeIdx = scanTagEndQuoteAware(str, i + 2);
      if (closeIdx === -1) {
        if (!isFinal) return { status: 'need-more' };
        break;
      }
      i = closeIdx + 1;
      continue;
    }

    /* Closing tag </...> */
    if (next === '/') {
      const closeIdx = str.indexOf('>', i + 2);
      if (closeIdx === -1) {
        if (!isFinal) return { status: 'need-more' };
        break;
      }
      const match = /^([a-zA-Z][a-zA-Z0-9:-]*)/.exec(str.slice(i + 2, closeIdx).trimStart());
      if (match && match[1].toLowerCase() === 'head') {
        return { status: 'found', offset: i };
      }
      i = closeIdx + 1;
      continue;
    }

    /* Opening tag <tagName ...> */
    if (/[a-zA-Z]/.test(next)) {
      let nameEnd = i + 2;
      while (nameEnd < len && /[a-zA-Z0-9:-]/.test(str[nameEnd])) {
        nameEnd += 1;
      }
      if (nameEnd >= len) {
        if (!isFinal) return { status: 'need-more' };
        break;
      }
      const afterName = str[nameEnd];
      if (!/[\s/>]/.test(afterName)) {
        i = nameEnd;
        continue;
      }
      const closeIdx = scanTagEndQuoteAware(str, nameEnd);
      if (closeIdx === -1) {
        if (!isFinal) return { status: 'need-more' };
        break;
      }

      const tagName = str.slice(i + 1, nameEnd).toLowerCase();
      if (tagName === 'head') {
        return { status: 'found', offset: closeIdx + 1 };
      }
      if (tagName === 'body') {
        return { status: 'found', offset: i };
      }
      if (tagName === 'script' || tagName === 'style') {
        const endRaw = findRawTextCloseEnd(str, closeIdx + 1, tagName);
        if (endRaw === -1) {
          if (!isFinal) return { status: 'need-more' };
          break;
        }
        i = endRaw;
        continue;
      }

      i = closeIdx + 1;
      continue;
    }

    i += 1;
  }

  if (!isFinal && buf.length < MAX_HTML_SNIFF_BYTES) {
    return { status: 'need-more' };
  }

  return {
    status: 'found',
    offset: doctypeEnd !== -1 ? doctypeEnd : bomOffset
  };
}

export function createHtmlInjectorTransform(scriptTag) {
  const scriptBuf = Buffer.from(scriptTag, 'utf8');
  let injected = false;
  let pendingChunks = [];
  let pendingBytes = 0;

  return new Transform({
    transform(chunk, _encoding, callback) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      if (injected) {
        callback(null, buf);
        return;
      }

      pendingChunks.push(buf);
      pendingBytes += buf.length;
      const combined = pendingChunks.length === 1 ? pendingChunks[0] : Buffer.concat(pendingChunks, pendingBytes);
      const scan = findHtmlInjectionOffset(combined, false);

      if (scan.status === 'found') {
        injected = true;
        pendingChunks = [];
        pendingBytes = 0;
        const out = Buffer.concat([
          combined.subarray(0, scan.offset),
          scriptBuf,
          combined.subarray(scan.offset)
        ]);
        callback(null, out);
        return;
      }

      /* Keep single merged buffer while waiting for next chunk */
      pendingChunks = [combined];
      callback();
    },

    flush(callback) {
      if (injected || pendingBytes === 0) {
        callback();
        return;
      }

      const combined = pendingChunks.length === 1 ? pendingChunks[0] : Buffer.concat(pendingChunks, pendingBytes);
      pendingChunks = [];
      pendingBytes = 0;
      const scan = findHtmlInjectionOffset(combined, true);
      injected = true;
      const out = Buffer.concat([
        combined.subarray(0, scan.offset),
        scriptBuf,
        combined.subarray(scan.offset)
      ]);
      this.push(out);
      callback();
    }
  });
}

function createDecompressor(contentEncoding) {
  if (!contentEncoding) return { supported: true, stream: null };
  const enc = String(contentEncoding).trim().toLowerCase();
  if (!enc || enc === 'identity') return { supported: true, stream: null };
  if (enc === 'gzip' || enc === 'x-gzip') return { supported: true, stream: zlib.createGunzip() };
  if (enc === 'deflate') return { supported: true, stream: zlib.createInflate() };
  if (enc === 'br') return { supported: true, stream: zlib.createBrotliDecompress() };
  return { supported: false, stream: null };
}

function joinUpstreamPath(basePath, reqUrl) {
  const normalizedBase = basePath && basePath !== '/' ? basePath.replace(/\/+$/, '') : '';
  const target = reqUrl || '/';
  if (!normalizedBase) return target;
  if (target === normalizedBase || target.startsWith(`${normalizedBase}/`) || target.startsWith(`${normalizedBase}?`)) {
    return target;
  }
  return `${normalizedBase}${target.startsWith('/') ? target : `/${target}`}`;
}

function isProxySelfOrigin(originHeader, proxyHost, proxyPort) {
  if (!originHeader) return false;
  try {
    const parsed = new URL(originHeader);
    if (parsed.protocol !== 'http:') return false;
    const port = Number(parsed.port || 80);
    if (port !== Number(proxyPort)) return false;
    const host = stripIpv6Brackets(parsed.hostname).toLowerCase();
    return host === stripIpv6Brackets(proxyHost).toLowerCase() || isLoopbackHost(host);
  } catch {
    return false;
  }
}

function filterAcceptEncoding(raw) {
  if (!raw) return 'gzip, deflate, br';
  const supported = String(raw)
    .split(',')
    .map((item) => item.trim())
    .filter((item) => {
      const name = item.split(';')[0].trim().toLowerCase();
      return name === 'gzip' || name === 'deflate' || name === 'br' || name === 'identity';
    });
  return supported.length > 0 ? supported.join(', ') : 'identity';
}

function isModifiableHtmlResponse(req, upstreamRes) {
  if (req.method === 'HEAD') return false;
  const status = upstreamRes.statusCode || 200;
  if (status === 204 || status === 205 || status === 206 || status === 304) return false;
  if (status >= 300 && status < 400) return false;

  const contentType = String(upstreamRes.headers['content-type'] || '');
  if (!/\btext\/html\b/i.test(contentType)) return false;

  const disposition = String(upstreamRes.headers['content-disposition'] || '');
  if (/^\s*attachment\b/i.test(disposition)) return false;

  const fetchDest = String(req.headers['sec-fetch-dest'] || '').trim().toLowerCase();
  if (fetchDest && !ALLOWED_HTML_FETCH_DESTS.has(fetchDest)) return false;

  const hxRequest = String(req.headers['hx-request'] || '').trim().toLowerCase();
  if (hxRequest === 'true') return false;

  // Next.js App Router RSC flight payloads must pass through untouched
  const rscHeader = String(req.headers['rsc'] || '').trim();
  if (rscHeader === '1' || /[?&]_rsc=/.test(String(req.url || ''))) return false;

  return true;
}

function effectivePort(urlObj) {
  return Number(urlObj.port) || (urlObj.protocol === 'https:' ? 443 : 80);
}

export function rewriteLocationHeader(location, fullUpstreamRequestUrl, upstreamBaseUrl) {
  if (!location) return null;
  try {
    const reqUrlObj =
      fullUpstreamRequestUrl instanceof URL ? fullUpstreamRequestUrl : new URL(String(fullUpstreamRequestUrl));
    const baseUrlObj =
      upstreamBaseUrl instanceof URL ? upstreamBaseUrl : new URL(String(upstreamBaseUrl || reqUrlObj.origin));
    const resolved = new URL(String(location), reqUrlObj);

    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return location;
    }

    const resolvedHost = stripIpv6Brackets(resolved.hostname).toLowerCase();
    const upstreamHost = stripIpv6Brackets(baseUrlObj.hostname).toLowerCase();
    const sameHost =
      resolvedHost === upstreamHost || (isLoopbackHost(resolvedHost) && isLoopbackHost(upstreamHost));

    const samePort =
      effectivePort(resolved) === effectivePort(baseUrlObj) ||
      (resolved.port === '' && baseUrlObj.port === '' && resolvedHost === upstreamHost);

    if (sameHost && samePort) {
      return `${resolved.pathname}${resolved.search}${resolved.hash}`;
    }

    return location;
  } catch {
    return location;
  }
}

export function createBridgeProxy(options = {}) {
  if (!options.upstream) {
    throw new Error('createBridgeProxy requires an "upstream" URL.');
  }

  const upstreamUrl = options.upstream instanceof URL ? options.upstream : new URL(String(options.upstream));
  if (upstreamUrl.protocol !== 'http:' && upstreamUrl.protocol !== 'https:') {
    throw new Error(`Unsupported upstream protocol: ${upstreamUrl.protocol}`);
  }

  const host = options.host || '127.0.0.1';
  const requestedPort = options.port !== undefined ? Number(options.port) : 4196;

  let boardOrigin = DEFAULT_BOARD_ORIGIN;
  if (options.boardOrigin !== undefined) {
    const normalized = normalizeOrigin(options.boardOrigin);
    if (!normalized) {
      throw new Error(
        'createBridgeProxy requires a valid concrete boardOrigin (wildcards and empty origins are not allowed).'
      );
    }
    boardOrigin = normalized;
  }

  const preserveHost = Boolean(options.preserveHost);
  const vercelBypass = options.vercelBypass ? String(options.vercelBypass) : '';
  const extraHeaders = options.extraHeaders && typeof options.extraHeaders === 'object' ? options.extraHeaders : {};
  const timeoutMs = Number(options.timeoutMs || 30000);
  const rejectUnauthorized = options.rejectUnauthorized !== false;
  const allowedHosts = Array.isArray(options.allowedHosts) ? options.allowedHosts : [];
  const stripCookieSet = buildStripCookieSet(options.stripCookieNames);

  const upstreamConnectHost = stripIpv6Brackets(upstreamUrl.hostname);
  const bridgeClientFile = options.bridgeClientPath ? String(options.bridgeClientPath) : defaultBridgeClientPath;
  const bridgeScriptBuffer = fs.readFileSync(bridgeClientFile);
  const extraScriptsByPath = new Map();
  const extraScriptSrcs = [];
  if (Array.isArray(options.extraClientScripts)) {
    for (const item of options.extraClientScripts) {
      if (!item || typeof item !== 'object') continue;
      const routePath = String(item.path || '').trim();
      const filePath = String(item.filePath || '').trim();
      if (!routePath || !routePath.startsWith('/__thinrule/') || !filePath || !fs.existsSync(filePath)) continue;
      extraScriptsByPath.set(routePath, fs.readFileSync(filePath));
      extraScriptSrcs.push(routePath);
    }
  }
  const activeSockets = new Set();
  let actualPort = requestedPort;

  function getAddress() {
    const formattedHost = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
    return {
      host,
      port: actualPort,
      url: `http://${formattedHost}:${actualPort}`
    };
  }

  function validateIncomingHost(hostHeader) {
    return isAllowedHostHeader(hostHeader, {
      bindHost: host,
      port: actualPort,
      allowedHosts
    });
  }

  function handleDirectEndpoint(req, res) {
    const urlPath = (req.url || '/').split('?')[0];

    if (urlPath === '/__thinrule/bridge.js') {
      res.writeHead(req.method === 'OPTIONS' ? 204 : 200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'X-Content-Type-Options': 'nosniff',
        'Content-Length': req.method === 'OPTIONS' ? 0 : bridgeScriptBuffer.length
      });
      if (req.method === 'HEAD' || req.method === 'OPTIONS') {
        res.end();
      } else {
        res.end(bridgeScriptBuffer);
      }
      return true;
    }

    if (extraScriptsByPath.has(urlPath)) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'private, no-store',
          Allow: 'GET, HEAD'
        });
        res.end('Method Not Allowed\n');
        return true;
      }
      const extraBuf = extraScriptsByPath.get(urlPath);
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'X-Content-Type-Options': 'nosniff',
        'Content-Length': extraBuf.length
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(extraBuf);
      }
      return true;
    }

    if (urlPath === '/__thinrule/health') {
      const payload = Buffer.from(
        JSON.stringify({
          ok: true,
          upstream: upstreamUrl.origin,
          proxyPort: actualPort,
          mode: 'proxy'
        }),
        'utf8'
      );
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Content-Length': payload.length
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(payload);
      }
      return true;
    }

    return false;
  }

  const server = http.createServer((req, res) => {
    /* P0: Strict Host validation before direct endpoints or upstream forwarding */
    if (!validateIncomingHost(req.headers.host)) {
      const body = 'Forbidden: invalid Host header\n';
      res.writeHead(403, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Length': Buffer.byteLength(body)
      });
      res.end(body);
      return;
    }

    if (handleDirectEndpoint(req, res)) return;

    const isHttps = upstreamUrl.protocol === 'https:';
    const transport = isHttps ? https : http;
    const upstreamPath = joinUpstreamPath(upstreamUrl.pathname, req.url || '/');
    const fullUpstreamRequestUrl = new URL(upstreamPath, upstreamUrl.origin);

    const forwardHeaders = {};
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue;
      const lower = key.toLowerCase();
      if (HOP_BY_HOP_HEADERS.has(lower)) continue;
      if (lower === 'host') continue;
      if (lower === 'cookie') {
        const cleaned = stripRequestCookies(value, stripCookieSet);
        if (cleaned) forwardHeaders.cookie = cleaned;
        continue;
      }
      if (lower === 'accept-encoding') {
        forwardHeaders[lower] = filterAcceptEncoding(value);
        continue;
      }
      if (lower === 'origin' && isProxySelfOrigin(String(value), host, actualPort)) {
        forwardHeaders[lower] = upstreamUrl.origin;
        continue;
      }
      if (lower === 'referer' && isProxySelfOrigin(String(value), host, actualPort)) {
        try {
          const parsedRef = new URL(String(value));
          forwardHeaders[lower] = `${upstreamUrl.origin}${parsedRef.pathname}${parsedRef.search}`;
        } catch {
          forwardHeaders[lower] = value;
        }
        continue;
      }
      forwardHeaders[lower] = value;
    }

    forwardHeaders.host = preserveHost && req.headers.host ? req.headers.host : upstreamUrl.host;
    if (vercelBypass) {
      forwardHeaders['x-vercel-protection-bypass'] = vercelBypass;
      forwardHeaders['x-vercel-set-bypass-cookie'] = 'true';
    }
    for (const [key, value] of Object.entries(extraHeaders)) {
      if (value !== undefined && value !== null) {
        forwardHeaders[key.toLowerCase()] = String(value);
      }
    }

    const requestOptions = {
      protocol: upstreamUrl.protocol,
      hostname: upstreamConnectHost,
      port: Number(upstreamUrl.port) || (isHttps ? 443 : 80),
      method: req.method,
      path: upstreamPath,
      headers: forwardHeaders,
      timeout: timeoutMs
    };
    if (isHttps) {
      if (!net.isIP(upstreamConnectHost)) {
        requestOptions.servername = upstreamConnectHost;
      }
      requestOptions.rejectUnauthorized = rejectUnauthorized;
    }

    const upstreamReq = transport.request(requestOptions, (upstreamRes) => {
      /* Clear initial request timeout once headers arrive so SSE and streaming SSR stay alive */
      upstreamReq.setTimeout(0);
      upstreamRes.setTimeout(0);
      if (typeof res.setTimeout === 'function') res.setTimeout(0);

      const outHeaders = {};
      const shouldInjectHtml = isModifiableHtmlResponse(req, upstreamRes);
      const decomp = shouldInjectHtml
        ? createDecompressor(upstreamRes.headers['content-encoding'])
        : { supported: false, stream: null };
      const willTransformHtml = shouldInjectHtml && decomp.supported;

      let extractedNonce = '';

      for (const [key, value] of Object.entries(upstreamRes.headers)) {
        if (value === undefined) continue;
        const lower = key.toLowerCase();
        if (lower === 'x-frame-options') continue;
        if (HOP_BY_HOP_HEADERS.has(lower)) continue;

        if (lower === 'content-security-policy') {
          const rewritten = rewriteCspHeader(value, boardOrigin);
          if (rewritten.nonce) extractedNonce = rewritten.nonce;
          if (rewritten.header) outHeaders['content-security-policy'] = rewritten.header;
          continue;
        }

        if (lower === 'set-cookie') {
          const rewrittenCookies = rewriteSetCookieHeaders(value, {
            isSecureProxy: false,
            stripCookieNames: stripCookieSet
          });
          if (rewrittenCookies) outHeaders['set-cookie'] = rewrittenCookies;
          continue;
        }

        if (lower === 'location' && upstreamRes.statusCode >= 300 && upstreamRes.statusCode < 400) {
          outHeaders.location = rewriteLocationHeader(String(value), fullUpstreamRequestUrl, upstreamUrl);
          continue;
        }

        if (willTransformHtml && (lower === 'content-encoding' || lower === 'content-length' || lower === 'etag')) {
          continue;
        }

        outHeaders[lower] = value;
      }

      res.writeHead(upstreamRes.statusCode || 200, upstreamRes.statusMessage, outHeaders);

      if (!willTransformHtml) {
        if (/\btext\/event-stream\b/i.test(String(upstreamRes.headers['content-type'] || ''))) {
          if (typeof res.flushHeaders === 'function') res.flushHeaders();
        }
        pipeline(upstreamRes, res, () => {});
        return;
      }

      const scriptTag = buildBridgeScriptTag({ boardOrigin, nonce: extractedNonce, extraScriptSrcs });
      const injector = createHtmlInjectorTransform(scriptTag);

      if (decomp.stream) {
        pipeline(upstreamRes, decomp.stream, injector, res, () => {});
      } else {
        pipeline(upstreamRes, injector, res, () => {});
      }
    });

    upstreamReq.on('timeout', () => {
      upstreamReq.destroy(new Error(`Upstream request timed out after ${timeoutMs}ms`));
    });

    upstreamReq.on('error', (err) => {
      if (!res.headersSent) {
        const body = JSON.stringify({
          ok: false,
          error: 'Upstream connection failed',
          detail: err.message
        });
        res.writeHead(502, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(body)
        });
        res.end(body);
      } else {
        res.destroy();
      }
    });

    req.on('aborted', () => {
      upstreamReq.destroy();
    });

    res.on('close', () => {
      if (!res.writableEnded) upstreamReq.destroy();
    });

    req.pipe(upstreamReq);
  });

  server.on('upgrade', (req, clientSocket, head) => {
    clientSocket.on('error', () => {});

    /* P0: Strict Host validation before dialing upstream or leaking secrets */
    if (!validateIncomingHost(req.headers.host)) {
      clientSocket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n', () => {
        clientSocket.destroy();
      });
      return;
    }

    activeSockets.add(clientSocket);
    clientSocket.on('close', () => activeSockets.delete(clientSocket));

    const isHttps = upstreamUrl.protocol === 'https:';
    const upstreamPort = Number(upstreamUrl.port) || (isHttps ? 443 : 80);
    const upstreamPath = joinUpstreamPath(upstreamUrl.pathname, req.url || '/');

    const tlsOpts = {
      host: upstreamConnectHost,
      port: upstreamPort,
      rejectUnauthorized
    };
    if (!net.isIP(upstreamConnectHost)) {
      tlsOpts.servername = upstreamConnectHost;
    }

    const upstreamSocket = isHttps
      ? tls.connect(tlsOpts)
      : net.connect({
          host: upstreamConnectHost,
          port: upstreamPort
        });

    activeSockets.add(upstreamSocket);
    upstreamSocket.on('close', () => activeSockets.delete(upstreamSocket));

    let connected = false;

    upstreamSocket.on('error', () => {
      if (!connected && !clientSocket.destroyed) {
        clientSocket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      } else {
        clientSocket.destroy();
      }
    });

    clientSocket.on('end', () => {
      if (!upstreamSocket.destroyed) upstreamSocket.end();
    });

    upstreamSocket.on('end', () => {
      if (!clientSocket.destroyed) clientSocket.end();
    });

    clientSocket.on('close', () => {
      if (!upstreamSocket.destroyed) upstreamSocket.destroy();
    });

    upstreamSocket.on('close', () => {
      if (!clientSocket.destroyed) clientSocket.destroy();
    });

    const connectEvent = isHttps ? 'secureConnect' : 'connect';
    upstreamSocket.once(connectEvent, () => {
      connected = true;
      const lines = [`${req.method || 'GET'} ${upstreamPath} HTTP/${req.httpVersion || '1.1'}`];
      let hasHost = false;
      let hasVercelBypass = false;

      const raw = req.rawHeaders || [];
      for (let i = 0; i < raw.length; i += 2) {
        const name = raw[i];
        const value = raw[i + 1];
        const lower = name.toLowerCase();

        if (lower === 'host') {
          hasHost = true;
          lines.push(`Host: ${preserveHost ? value : upstreamUrl.host}`);
          continue;
        }
        if (lower === 'cookie') {
          const cleaned = stripRequestCookies(value, stripCookieSet);
          if (cleaned) lines.push(`Cookie: ${cleaned}`);
          continue;
        }
        if (lower === 'origin' && isProxySelfOrigin(value, host, actualPort)) {
          lines.push(`Origin: ${upstreamUrl.origin}`);
          continue;
        }
        if (lower === 'x-vercel-protection-bypass') {
          hasVercelBypass = true;
        }
        lines.push(`${name}: ${value}`);
      }

      if (!hasHost) {
        lines.push(`Host: ${upstreamUrl.host}`);
      }
      if (vercelBypass && !hasVercelBypass) {
        lines.push(`x-vercel-protection-bypass: ${vercelBypass}`);
        lines.push('x-vercel-set-bypass-cookie: true');
      }
      for (const [key, value] of Object.entries(extraHeaders)) {
        if (value !== undefined && value !== null) {
          lines.push(`${key}: ${value}`);
        }
      }

      upstreamSocket.write(`${lines.join('\r\n')}\r\n\r\n`);
      if (head && head.length > 0) upstreamSocket.write(head);

      upstreamSocket.pipe(clientSocket);
      clientSocket.pipe(upstreamSocket);
    });
  });

  function start() {
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(requestedPort, host, () => {
        server.off('error', reject);
        const addr = server.address();
        actualPort = typeof addr === 'object' && addr ? addr.port : requestedPort;
        resolve({
          ...getAddress(),
          upstream: upstreamUrl.href,
          boardOrigin
        });
      });
    });
  }

  function close() {
    return new Promise((resolve) => {
      for (const sock of activeSockets) {
        if (!sock.destroyed) sock.destroy();
      }
      activeSockets.clear();
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }
      server.close(() => resolve());
    });
  }

  return {
    server,
    start,
    close,
    stop: close,
    getAddress
  };
}

export function parseProxyArgs(argv = []) {
  const opts = {
    upstream: '',
    port: 4196,
    host: '127.0.0.1',
    boardOrigin: DEFAULT_BOARD_ORIGIN,
    preserveHost: false,
    vercelBypass: '',
    stripCookieNames: [],
    help: false
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--upstream' && argv[i + 1]) {
      opts.upstream = argv[++i];
    } else if (arg.startsWith('--upstream=')) {
      opts.upstream = arg.slice('--upstream='.length);
    } else if (arg === '--port' && argv[i + 1]) {
      opts.port = Number(argv[++i]);
    } else if (arg.startsWith('--port=')) {
      opts.port = Number(arg.slice('--port='.length));
    } else if (arg === '--host' && argv[i + 1]) {
      opts.host = argv[++i];
    } else if (arg.startsWith('--host=')) {
      opts.host = arg.slice('--host='.length);
    } else if (arg === '--board-origin' && argv[i + 1]) {
      opts.boardOrigin = argv[++i];
    } else if (arg.startsWith('--board-origin=')) {
      opts.boardOrigin = arg.slice('--board-origin='.length);
    } else if (arg === '--preserve-host') {
      opts.preserveHost = true;
    } else if (arg === '--vercel-bypass' && argv[i + 1]) {
      opts.vercelBypass = argv[++i];
    } else if (arg.startsWith('--vercel-bypass=')) {
      opts.vercelBypass = arg.slice('--vercel-bypass='.length);
    } else if (arg === '--strip-cookie' && argv[i + 1]) {
      opts.stripCookieNames.push(argv[++i]);
    } else if (arg.startsWith('--strip-cookie=')) {
      opts.stripCookieNames.push(arg.slice('--strip-cookie='.length));
    }
  }

  return opts;
}

function isDirectCliExecution(metaUrl) {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(metaUrl));
  } catch {
    return false;
  }
}

if (isDirectCliExecution(import.meta.url)) {
  const opts = parseProxyArgs(process.argv.slice(2));
  if (opts.help || !opts.upstream) {
    console.log(
      [
        'Usage: thinrule-proxy --upstream <url> [options]',
        '',
        'Options:',
        '  --upstream <url>          Target app URL (e.g. http://127.0.0.1:5173)',
        '  --port <number>           Isolated proxy port (default: 4196)',
        '  --host <address>          Bind address (default: 127.0.0.1)',
        '  --board-origin <origin>   Allowed Thinrule board origin (default: http://127.0.0.1:4195)',
        '  --preserve-host           Keep incoming Host header instead of upstream Host',
        '  --vercel-bypass <secret>  Send x-vercel-protection-bypass header upstream',
        '  --strip-cookie <name>     Additional cookie name to isolate (repeatable)',
        '  --help                    Show this message'
      ].join('\n')
    );
    process.exit(opts.help ? 0 : 1);
  }

  const proxy = createBridgeProxy(opts);
  proxy
    .start()
    .then((info) => {
      console.log(
        `[thinrule-proxy] listening on ${info.url} -> ${info.upstream} (boardOrigin: ${info.boardOrigin})`
      );
      const shutdown = async () => {
        await proxy.close();
        process.exit(0);
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error(`[thinrule-proxy] failed to start: ${err.message}`);
      process.exit(1);
    });
}
