#!/usr/bin/env node
/* Thinrule Compatibility Doctor CLI (MIT License) - Zero Runtime Dependencies */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_BOARD_ORIGIN,
  createBridgeProxy,
  rewriteCspHeader,
  stripIpv6Brackets
} from './proxy.mjs';
import {
  analyzeStylesFromHtmlAndCss,
  fetchSameOriginStylesheets
} from './style-audit.mjs';

const MAX_BODY_READ_BYTES = 524288;
const MAX_REDIRECT_HOPS = 5;

const SENSITIVE_KEY_PATTERN = /token|secret|sig|share|key|auth|cookie|pass|pwd|session|bypass|credential/i;

const EXTERNAL_SSO_HOST_PATTERNS = [
  /(^|\.)accounts\.google\.com$/i,
  /(^|\.)login\.microsoftonline\.com$/i,
  /(^|\.)auth0\.com$/i,
  /(^|\.)okta\.com$/i,
  /(^|\.)oktapreview\.com$/i,
  /(^|\.)onelogin\.com$/i,
  /(^|\.)pingidentity\.com$/i,
  /(^|\.)clerk\.accounts\.dev$/i,
  /(^|\.)accounts\.clerk\./i,
  /(^|\.)amazoncognito\.com$/i,
  /(^|\.)auth\.atlassian\.com$/i,
  /(^|\.)duosecurity\.com$/i
];

const EXTERNAL_SSO_URL_PATTERNS = [
  /github\.com\/login/i,
  /gitlab\.com\/users\/sign_in/i,
  /\/(oauth2?|saml2?|sso)\b/i
];

const VERCEL_SSO_URL_PATTERNS = [
  /vercel\.com\/(sso-api|login)/i,
  /\/_vercel\/sso/i
];

const SAME_ORIGIN_LOGIN_PATH =
  /^(?:\/(?:login|signin|sign-in|log-in)|\/accounts\/login|\/users\/sign[_-]in|\/api\/auth\/(?:signin|sign-in|login)|\/auth(?:\/(?:login|signin|sign-in))?)(?:\/|$)/i;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isSensitiveKey(key) {
  return SENSITIVE_KEY_PATTERN.test(String(key || ''));
}

export function redactSecrets(input, extraSecrets = []) {
  if (input === null || input === undefined) return '';
  let text = String(input);

  for (const rawSecret of extraSecrets) {
    if (!rawSecret || typeof rawSecret !== 'string') continue;
    const trimmed = rawSecret.trim();
    if (!trimmed) continue;
    text = text.replace(new RegExp(escapeRegex(trimmed), 'g'), '[REDACTED]');
    const encoded = encodeURIComponent(trimmed);
    if (encoded !== trimmed) {
      text = text.replace(new RegExp(escapeRegex(encoded), 'g'), '[REDACTED]');
    }
  }

  /* Redact URL userinfo: https://user:pass@host */
  text = text.replace(/(https?:\/\/)([^/\s:@"'<>]+(?::[^/\s@"'<>]+)?)@/gi, '$1[REDACTED]@');

  /* Redact sensitive query params without touching surrounding quotes or JSON delimiters */
  text = text.replace(/([?&])([^=&\s#"'\])},<>]+)=([^&\s#"'\])},<>]*)/g, (match, sep, key) => {
    if (isSensitiveKey(key)) {
      return `${sep}${key}=[REDACTED]`;
    }
    return match;
  });

  /* Redact Bearer tokens */
  text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{6,}/gi, 'Bearer [REDACTED]');

  /* Redact JWT-like strings */
  text = text.replace(
    /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    '[REDACTED_JWT]'
  );

  /* Redact sensitive header lines matching any secret-like header name */
  text = text.replace(
    /^([A-Za-z0-9-]*?(?:token|secret|sig|share|key|auth|cookie|bypass)[A-Za-z0-9-]*\s*:\s*).+$/gim,
    '$1[REDACTED]'
  );

  return text;
}

export function redactDeep(value, extraSecrets = []) {
  if (typeof value === 'string') return redactSecrets(value, extraSecrets);
  if (Array.isArray(value)) return value.map((item) => redactDeep(item, extraSecrets));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = redactDeep(v, extraSecrets);
    }
    return out;
  }
  return value;
}

export function sanitizeUrl(rawUrl, extraSecrets = []) {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(String(rawUrl));
    if (parsed.username || parsed.password) {
      parsed.username = '';
      parsed.password = '';
    }
    for (const key of [...parsed.searchParams.keys()]) {
      if (isSensitiveKey(key)) {
        parsed.searchParams.set(key, 'REDACTED');
      }
    }
    return redactSecrets(parsed.href, extraSecrets);
  } catch {
    return redactSecrets(String(rawUrl), extraSecrets);
  }
}

function decodeBody(buffer, contentEncoding) {
  if (!buffer || buffer.length === 0) return '';
  const enc = String(contentEncoding || '').trim().toLowerCase();
  try {
    if (enc === 'gzip' || enc === 'x-gzip') return zlib.gunzipSync(buffer).toString('utf8');
    if (enc === 'deflate') return zlib.inflateSync(buffer).toString('utf8');
    if (enc === 'br') return zlib.brotliDecompressSync(buffer).toString('utf8');
  } catch {
    return buffer.toString('utf8');
  }
  return buffer.toString('utf8');
}

function fetchSingle(urlString, { headers = {}, timeoutMs = 10000, rejectUnauthorized = true } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(urlString);
    const isHttps = target.protocol === 'https:';
    const transport = isHttps ? https : http;
    const connectHost = stripIpv6Brackets(target.hostname);
    const start = Date.now();

    const reqOptions = {
      protocol: target.protocol,
      hostname: connectHost,
      port: Number(target.port) || (isHttps ? 443 : 80),
      method: 'GET',
      path: `${target.pathname}${target.search}`,
      headers: {
        host: target.host,
        'user-agent': 'thinrule-doctor/0.1.0',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-encoding': 'gzip, deflate, br',
        ...headers
      },
      timeout: timeoutMs
    };
    if (isHttps) {
      if (!net.isIP(connectHost)) {
        reqOptions.servername = connectHost;
      }
      reqOptions.rejectUnauthorized = rejectUnauthorized;
    }

    const req = transport.request(reqOptions, (res) => {
      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        if (total < MAX_BODY_READ_BYTES) {
          const remaining = MAX_BODY_READ_BYTES - total;
          chunks.push(chunk.length > remaining ? chunk.subarray(0, remaining) : chunk);
          total += chunk.length;
        }
      });
      res.on('end', () => {
        const rawBody = Buffer.concat(chunks);
        resolve({
          url: urlString,
          statusCode: res.statusCode || 0,
          statusMessage: res.statusMessage || '',
          headers: res.headers,
          body: decodeBody(rawBody, res.headers['content-encoding']),
          latencyMs: Date.now() - start
        });
      });
      res.on('error', reject);
    });

    req.on('timeout', () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms`));
    });
    req.on('error', reject);
    req.end();
  });
}

function isVercelProtectionResponse(res, redirectChain) {
  const headers = res.headers || {};
  if (headers['x-vercel-mitigated']) return true;
  for (const hop of redirectChain) {
    if (VERCEL_SSO_URL_PATTERNS.some((re) => re.test(hop.rawTo))) return true;
  }
  const hasVercelSignal =
    Boolean(headers['x-vercel-id']) ||
    /^vercel$/i.test(String(headers.server || '')) ||
    /vercel authentication/i.test(res.body || '') ||
    /vercel\.com\/sso/i.test(res.body || '');

  if (hasVercelSignal && (res.statusCode === 401 || res.statusCode === 403)) {
    return true;
  }
  if (/vercel authentication/i.test(res.body || '') && /authentication required/i.test(res.body || '')) {
    return true;
  }
  return false;
}

function isExternalSsoRedirect(targetOrigin, redirectChain) {
  for (const hop of redirectChain) {
    try {
      const dest = new URL(hop.rawTo);
      if (dest.origin === targetOrigin) continue;
      if (EXTERNAL_SSO_HOST_PATTERNS.some((re) => re.test(dest.hostname))) {
        return { matched: true, hop };
      }
      if (EXTERNAL_SSO_URL_PATTERNS.some((re) => re.test(dest.href))) {
        return { matched: true, hop };
      }
    } catch {
      /* ignore malformed redirect */
    }
  }
  return { matched: false, hop: null };
}

function isSameOriginLoginRedirect(targetOrigin, redirectChain) {
  for (const hop of redirectChain) {
    try {
      const dest = new URL(hop.rawTo);
      if (dest.origin === targetOrigin && SAME_ORIGIN_LOGIN_PATH.test(dest.pathname)) {
        return { matched: true, hop };
      }
    } catch {
      /* ignore */
    }
  }
  return { matched: false, hop: null };
}

function analyzeSecurityHeaders(headers, secrets, boardOrigin) {
  const xfo = headers['x-frame-options'] ? String(headers['x-frame-options']) : null;
  const rawCsp = headers['content-security-policy'];
  const cspList = rawCsp ? (Array.isArray(rawCsp) ? rawCsp : [String(rawCsp)]) : [];
  const joinedCsp = cspList.join(', ');

  let frameAncestors = null;
  let hasNonce = false;
  let hasStrictDynamic = false;
  let hasTrustedTypes = false;
  let scriptSrc = null;

  if (joinedCsp) {
    const rewritten = rewriteCspHeader(rawCsp, boardOrigin);
    hasNonce = Boolean(rewritten.nonce);
    const faMatch = /(?:^|[;,]\s*)frame-ancestors\s+([^;,]+)/i.exec(joinedCsp);
    if (faMatch) frameAncestors = faMatch[1].trim();
    const ssMatch = /(?:^|[;,]\s*)script-src(?:-elem)?\s+([^;,]+)/i.exec(joinedCsp);
    if (ssMatch) scriptSrc = ssMatch[1].trim();
    hasStrictDynamic = /'strict-dynamic'/i.test(joinedCsp);
    hasTrustedTypes = /require-trusted-types-for/i.test(joinedCsp);
  }

  const rawCookies = headers['set-cookie'];
  const cookieList = rawCookies ? (Array.isArray(rawCookies) ? rawCookies : [String(rawCookies)]) : [];
  const cookieMeta = {
    count: cookieList.length,
    hasDomain: cookieList.some((c) => /;\s*domain=/i.test(c)),
    hasSecure: cookieList.some((c) => /;\s*secure\b/i.test(c)),
    hasHostPrefix: cookieList.some((c) => /^__Host-/i.test(c.trim())),
    hasSameSiteNone: cookieList.some((c) => /;\s*samesite=none\b/i.test(c))
  };

  return {
    xFrameOptions: xfo,
    csp: {
      present: Boolean(joinedCsp),
      summary: joinedCsp ? redactSecrets(joinedCsp, secrets).slice(0, 300) : null,
      frameAncestors,
      scriptSrc: scriptSrc ? redactSecrets(scriptSrc, secrets) : null,
      hasNonce,
      hasStrictDynamic,
      hasTrustedTypes
    },
    cookies: cookieMeta,
    coep: headers['cross-origin-embedder-policy'] ? String(headers['cross-origin-embedder-policy']) : null,
    coop: headers['cross-origin-opener-policy'] ? String(headers['cross-origin-opener-policy']) : null
  };
}

export function probeWebSocketUpgrade(
  targetUrl,
  { timeoutMs = 2000, rejectUnauthorized = true, vercelBypass = '' } = {}
) {
  return new Promise((resolve) => {
    const urlObj = targetUrl instanceof URL ? targetUrl : new URL(String(targetUrl));
    const isHttps = urlObj.protocol === 'https:';
    const connectHost = stripIpv6Brackets(urlObj.hostname);
    const port = Number(urlObj.port) || (isHttps ? 443 : 80);
    const path = `${urlObj.pathname || '/'}${urlObj.search || ''}`;
    let settled = false;
    let rawHead = '';
    let socket = null;
    let timer = null;

    const done = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (socket && !socket.destroyed) socket.destroy();
      resolve(result);
    };

    timer = setTimeout(() => {
      done({
        status: 'warn',
        upgraded: false,
        summary: `WebSocket / HMR probe timed out after ${timeoutMs}ms (non-fatal warning; HTTP proxy and live app rendering work normally, and HMR may listen on a subpath).`
      });
    }, timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();

    const tlsOpts = {
      host: connectHost,
      port,
      rejectUnauthorized
    };
    if (!net.isIP(connectHost)) {
      tlsOpts.servername = connectHost;
    }

    socket = isHttps ? tls.connect(tlsOpts) : net.connect({ host: connectHost, port });

    socket.setTimeout(timeoutMs);
    socket.on('timeout', () => {
      done({
        status: 'warn',
        upgraded: false,
        summary: `WebSocket / HMR probe timed out after ${timeoutMs}ms (non-fatal warning; HTTP proxy and live app rendering work normally, and HMR may listen on a subpath).`
      });
    });
    socket.on('error', (err) => {
      done({
        status: 'info',
        upgraded: false,
        summary: `WebSocket probe skipped (${err.code || err.message}).`
      });
    });

    const connectEvent = isHttps ? 'secureConnect' : 'connect';
    socket.once(connectEvent, () => {
      const key = crypto.randomBytes(16).toString('base64');
      const lines = [
        `GET ${path} HTTP/1.1`,
        `Host: ${urlObj.host}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Key: ${key}`,
        'Sec-WebSocket-Version: 13',
        `Origin: ${urlObj.origin}`
      ];
      if (vercelBypass) {
        lines.push(`x-vercel-protection-bypass: ${vercelBypass}`);
      }
      socket.write(`${lines.join('\r\n')}\r\n\r\n`);
    });

    socket.on('data', (chunk) => {
      rawHead += chunk.toString('latin1');
      if (rawHead.includes('\r\n') || rawHead.length > 512) {
        const statusLine = rawHead.split('\r\n')[0] || '';
        const match = /^HTTP\/1\.[01]\s+(\d{3})/i.exec(statusLine);
        const code = match ? Number(match[1]) : 0;
        if (code === 101) {
          done({
            status: 'pass',
            upgraded: true,
            statusCode: 101,
            summary: 'WebSocket upgrade endpoint accepted handshake (101 Switching Protocols).'
          });
        } else {
          done({
            status: 'info',
            upgraded: false,
            statusCode: code,
            summary: `Root path returned HTTP ${code || 'non-upgrade'} to WebSocket probe (normal for apps whose HMR runs on a subpath).`
          });
        }
      }
    });

    socket.on('end', () => {
      done({
        status: 'info',
        upgraded: false,
        summary: 'Upstream closed connection during WebSocket probe without upgrade response (non-fatal).'
      });
    });

    socket.on('close', () => {
      done({
        status: 'info',
        upgraded: false,
        summary: 'Upstream closed connection during WebSocket probe (non-fatal).'
      });
    });
  });
}

function collectRuntimeStyleSnapshotInPage() {
  const NOISE_PREFIXES = [
    '--tw-',
    '--radix-',
    '--next-',
    '--chakra-',
    '--mantine-',
    '--sb-',
    '--docsearch-',
    '--framer-',
    '--webkit-',
    '--moz-',
    '--v-'
  ];
  const isNoise = (name) => {
    const low = String(name || '').toLowerCase();
    return NOISE_PREFIXES.some((p) => low.startsWith(p));
  };

  const rootVarMap = new Map();
  const seenNoise = new Set();

  const recordVar = (name, val) => {
    if (!name || !name.startsWith('--')) return;
    if (isNoise(name)) {
      seenNoise.add(name);
      return;
    }
    const trimmed = String(val || '').trim();
    if (trimmed && !rootVarMap.has(name)) {
      rootVarMap.set(name, trimmed);
    }
  };

  const MAX_SHEETS = 12;
  const MAX_TOTAL_CSS_BYTES = 512 * 1024;
  const runtimeStylesheets = [];
  const seenSheetKeys = new Set();
  let totalCssBytes = 0;

  const pushRuntimeSheet = (label, rawCss) => {
    if (runtimeStylesheets.length >= MAX_SHEETS) return;
    const css = String(rawCss || '').trim();
    if (!css || totalCssBytes >= MAX_TOTAL_CSS_BYTES) return;
    const key = `${label}::${css.length}::${css.slice(0, 120)}`;
    if (seenSheetKeys.has(key)) return;
    seenSheetKeys.add(key);
    const remaining = MAX_TOTAL_CSS_BYTES - totalCssBytes;
    const clipped = css.length > remaining ? css.slice(0, remaining) : css;
    totalCssBytes += clipped.length;
    runtimeStylesheets.push({ url: label, css: clipped, bytes: clipped.length });
  };

  try {
    let sheetIdx = 0;
    for (const sheet of Array.from(document.styleSheets || [])) {
      sheetIdx += 1;
      const owner = sheet.ownerNode || null;
      const viteId = owner && typeof owner.getAttribute === 'function' ? owner.getAttribute('data-vite-dev-id') : '';
      let label = viteId || '';
      if (!label && sheet.href) {
        try {
          label = new URL(sheet.href, window.location.href).pathname || sheet.href;
        } catch {
          label = String(sheet.href);
        }
      }
      if (!label) label = `runtime-style-${sheetIdx}`;

      let rules = null;
      try {
        rules = sheet.cssRules;
      } catch {
        rules = null;
      }

      if (owner && owner.tagName === 'STYLE' && owner.textContent) {
        pushRuntimeSheet(label, owner.textContent);
      } else if (rules && rules.length > 0) {
        const parts = [];
        for (const rule of Array.from(rules)) {
          if (rule && rule.cssText) parts.push(rule.cssText);
        }
        if (parts.length > 0) {
          pushRuntimeSheet(label, parts.join('\n'));
        }
      }

      if (!rules) continue;
      const walkRules = (list) => {
        for (const rule of Array.from(list)) {
          if (rule.cssRules && rule.cssRules.length > 0) {
            walkRules(rule.cssRules);
          }
          if (
            rule.selectorText &&
            rule.style &&
            /(?::root|:host|\bhtml\b|\bbody\b|\[data-theme|\.dark|\.light)/i.test(rule.selectorText)
          ) {
            for (let i = 0; i < rule.style.length; i += 1) {
              const prop = rule.style[i];
              if (prop && prop.startsWith('--')) {
                recordVar(prop, rule.style.getPropertyValue(prop));
              }
            }
          }
        }
      };
      walkRules(rules);
    }

    const styleEls = Array.from(document.querySelectorAll('style'));
    styleEls.forEach((el, idx) => {
      const text = el && el.textContent ? el.textContent : '';
      if (!text.trim()) return;
      const viteId = el.getAttribute('data-vite-dev-id') || el.id || `inline-style-${idx + 1}`;
      pushRuntimeSheet(viteId, text);
    });
  } catch {
    /* ignore CSSOM errors */
  }

  try {
    const rootStyle = document.documentElement.style;
    for (let i = 0; i < rootStyle.length; i += 1) {
      const prop = rootStyle[i];
      if (prop && prop.startsWith('--')) {
        recordVar(prop, rootStyle.getPropertyValue(prop));
      }
    }
    const rootComputed = window.getComputedStyle(document.documentElement);
    for (let i = 0; i < rootComputed.length; i += 1) {
      const prop = rootComputed[i];
      if (prop && prop.startsWith('--')) {
        recordVar(prop, rootComputed.getPropertyValue(prop));
      }
    }
  } catch {
    /* ignore */
  }

  const SKIP_TAGS = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'META',
    'LINK',
    'HEAD',
    'TITLE',
    'BR',
    'HR'
  ]);
  const nodes = [];
  const fontCounts = new Map();
  const all = document.body ? document.body.querySelectorAll('*') : [];
  const bodyColor = document.body ? window.getComputedStyle(document.body).color : '';
  for (let i = 0; i < all.length && nodes.length < 250; i += 1) {
    const el = all[i];
    if (!el || SKIP_TAGS.has(el.tagName)) continue;
    const rect = el.getBoundingClientRect();
    if (!rect || (rect.width <= 0 && rect.height <= 0)) continue;
    const cs = window.getComputedStyle(el);
    if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
    const parentColor = el.parentElement
      ? window.getComputedStyle(el.parentElement).color
      : bodyColor;
    const ff = String(cs.fontFamily || '').trim();
    if (ff) {
      const primaryFont = ff.split(',')[0].replace(/^["']|["']$/g, '').trim();
      if (primaryFont) fontCounts.set(primaryFont, (fontCounts.get(primaryFont) || 0) + 1);
    }
    nodes.push({
      tag: el.tagName.toLowerCase(),
      color: cs.color && cs.color !== parentColor ? cs.color : '',
      backgroundColor: cs.backgroundColor || '',
      borderRadius: cs.borderRadius || '',
      paddingTop: cs.paddingTop || '',
      gap: cs.gap || '',
      fontFamily: ff
    });
  }

  const fonts = Array.from(fontCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name]) => name);

  return {
    rootVars: Array.from(rootVarMap.entries()).map(([name, value]) => ({ name, value })),
    noiseVars: Array.from(seenNoise),
    runtimeStylesheets,
    fonts,
    nodes
  };
}

async function waitForSpaHydration(evalFn, maxWaitMs = 5000) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    try {
      const state = await evalFn(
        `(() => ({
          readyState: document.readyState,
          sheets: (document.styleSheets ? document.styleSheets.length : 0) + document.querySelectorAll('style').length,
          hasScripts: Array.from(document.querySelectorAll('script[type="module"], script[src]')).some(
            (s) => !String(s.getAttribute('src') || '').includes('/__thinrule/')
          ),
          bodyEls: document.body ? document.body.querySelectorAll('*').length : 0,
          textLen: document.body ? String(document.body.innerText || '').trim().length : 0
        }))()`
      );
      if (state && state.readyState === 'complete' && state.sheets > 0 && (state.bodyEls > 2 || state.textLen > 0)) {
        await new Promise((r) => setTimeout(r, 150));
        return;
      }
      if (state && state.readyState === 'complete' && !state.hasScripts) {
        return;
      }
    } catch {
      /* keep waiting briefly while frame navigates */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
}

async function loadOptionalPlaywright() {
  for (const modName of ['playwright', 'playwright-core']) {
    try {
      const mod = await import(modName);
      if (mod && (mod.chromium || mod.default?.chromium)) {
        return mod.chromium ? mod : mod.default;
      }
    } catch {
      /* try next */
    }
  }
  try {
    const cwdRequire = createRequire(path.join(process.cwd(), 'package.json'));
    for (const modName of ['playwright', 'playwright-core']) {
      try {
        const mod = cwdRequire(modName);
        if (mod && mod.chromium) return mod;
      } catch {
        /* try next */
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function findLocalChromiumBinary() {
  const envCandidates = [process.env.THINRULE_CHROME_PATH, process.env.CHROME_PATH].filter(Boolean);
  for (const cand of envCandidates) {
    if (fs.existsSync(cand)) return cand;
  }

  const pwCacheDirs = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright')
  ].filter(Boolean);

  for (const cacheDir of pwCacheDirs) {
    if (!fs.existsSync(cacheDir)) continue;
    try {
      const entries = fs
        .readdirSync(cacheDir)
        .filter((d) => /^chromium/i.test(d))
        .sort()
        .reverse();
      for (const dirName of entries) {
        const base = path.join(cacheDir, dirName);
        const relCandidates = [
          'chrome-headless-shell-mac-arm64/chrome-headless-shell',
          'chrome-headless-shell-mac-x64/chrome-headless-shell',
          'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
          'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
          'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
          'chrome-linux/headless_shell',
          'chrome-linux/chrome'
        ];
        for (const rel of relCandidates) {
          const full = path.join(base, rel);
          if (fs.existsSync(full)) return full;
        }
      }
    } catch {
      /* ignore unreadable cache dir */
    }
  }

  const systemCandidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ];
  for (const cand of systemCandidates) {
    if (fs.existsSync(cand)) return cand;
  }
  return null;
}

async function runChromiumCdpCheck(proxyUrl, targetPath) {
  if (typeof globalThis.WebSocket !== 'function') {
    return {
      id: 'playwright',
      name: 'Browser Runtime (Playwright)',
      status: 'skipped',
      summary: 'Playwright is not installed and WebSocket CDP is unavailable in this Node runtime.'
    };
  }
  const binary = findLocalChromiumBinary();
  if (!binary) {
    return {
      id: 'playwright',
      name: 'Browser Runtime (Playwright)',
      status: 'skipped',
      summary: 'Playwright is not installed and no local Chromium/Chrome binary was found.'
    };
  }

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thinrule-doctor-cdp-'));
  const isHeadlessShell = path.basename(binary).includes('headless-shell');
  const launchArgs = [
    isHeadlessShell ? '--headless' : '--headless=new',
    '--remote-debugging-port=0',
    ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-setuid-sandbox'] : []),
    '--use-mock-keychain',
    '--password-store=basic',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-sync',
    `--user-data-dir=${userDataDir}`,
    'about:blank'
  ];

  let proc = null;
  let ws = null;
  try {
    proc = spawn(binary, launchArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
    const cdpPort = await new Promise((resolve, reject) => {
      let stderrBuf = '';
      const timer = setTimeout(() => {
        reject(new Error('Chromium DevTools startup timed out'));
      }, 6000);
      proc.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      proc.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Chromium exited early with code ${code}`));
      });
      proc.stderr.on('data', (chunk) => {
        stderrBuf += chunk.toString('utf8');
        const m = stderrBuf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//i);
        if (m) {
          clearTimeout(timer);
          resolve(Number(m[1]));
        }
      });
    });

    const listRes = await fetchSingle(`http://127.0.0.1:${cdpPort}/json/list`, { timeoutMs: 3000 });
    const targets = JSON.parse(listRes.body || '[]');
    const pageTarget = Array.isArray(targets) ? targets.find((t) => t && t.type === 'page' && t.webSocketDebuggerUrl) : null;
    if (!pageTarget) {
      throw new Error('No debuggable Chromium page target available');
    }

    ws = new globalThis.WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP WebSocket connect timed out')), 3000);
      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve();
      }, { once: true });
      ws.addEventListener('error', (e) => {
        clearTimeout(timer);
        reject(new Error(e?.message || 'CDP WebSocket error'));
      }, { once: true });
    });

    let msgId = 0;
    const pending = new Map();
    const runtimeErrors = [];
    ws.addEventListener('message', (ev) => {
      try {
        const parsed = JSON.parse(String(ev.data || ''));
        if (parsed && parsed.method === 'Runtime.exceptionThrown') {
          const det = parsed.params?.exceptionDetails;
          const txt = String(det?.exception?.description || det?.text || '').split('\n')[0].trim();
          if (txt && runtimeErrors.length < 5) runtimeErrors.push(txt);
        }
        if (parsed && parsed.id && pending.has(parsed.id)) {
          const entry = pending.get(parsed.id);
          pending.delete(parsed.id);
          clearTimeout(entry.timer);
          if (parsed.error) entry.reject(new Error(parsed.error.message || 'CDP command failed'));
          else entry.resolve(parsed.result || {});
        }
      } catch {
        /* ignore malformed event */
      }
    });

    const sendCdp = (method, params = {}, timeoutMs = 6000) =>
      new Promise((resolve, reject) => {
        const id = ++msgId;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`CDP ${method} timed out`));
        }, timeoutMs);
        pending.set(id, { resolve, reject, timer });
        ws.send(JSON.stringify({ id, method, params }));
      });

    const evalInPage = async (expression) => {
      const res = await sendCdp('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true
      });
      if (res && res.exceptionDetails) {
        throw new Error(res.exceptionDetails.text || 'Page evaluation exception');
      }
      return res && res.result ? res.result.value : null;
    };

    await sendCdp('Page.enable');
    await sendCdp('Runtime.enable');
    await sendCdp('Page.navigate', { url: `${proxyUrl}${targetPath}` });
    await waitForSpaHydration(evalInPage, 5000);

    const computedSamples = await evalInPage(`(${collectRuntimeStyleSnapshotInPage.toString()})()`);
    const healthProbe = await evalInPage(`(() => {
      const viteEl = document.querySelector('vite-error-overlay');
      let viteMessage = '';
      if (viteEl) {
        const sr = viteEl.shadowRoot;
        const m = sr ? sr.querySelector('.message-body, .message, pre') : null;
        viteMessage = String((m && m.textContent) || (sr && sr.textContent) || viteEl.textContent || 'Vite error overlay').replace(/\\s+/g, ' ').trim().slice(0, 260);
      }
      const bodyTextLen = String((document.body && document.body.innerText) || '').trim().length;
      const mediaCount = document.querySelectorAll('img,svg,canvas,video,input,button,iframe').length;
      const appScripts = Array.from(document.querySelectorAll('script[src], script[type="module"]')).filter((s) => !(s.getAttribute('src') || '').includes('/__thinrule/')).length;
      return { viteMessage, bodyTextLen, mediaCount, appScripts };
    })()`);
    let appCrash = null;
    if (healthProbe && healthProbe.viteMessage) {
      appCrash = { kind: 'vite_overlay', message: healthProbe.viteMessage };
    } else if (runtimeErrors.length > 0 && (healthProbe?.bodyTextLen ?? 0) < 20) {
      appCrash = { kind: 'runtime_error', message: runtimeErrors[0] };
    } else if (healthProbe && healthProbe.bodyTextLen === 0 && healthProbe.mediaCount === 0 && healthProbe.appScripts > 0) {
      appCrash = {
        kind: 'blank_screen',
        message: runtimeErrors[0] || 'Page rendered an empty white screen in Chromium despite HTTP 200.'
      };
    }

    const sheetCnt = Array.isArray(computedSamples?.runtimeStylesheets) ? computedSamples.runtimeStylesheets.length : 0;
    const varCnt = Array.isArray(computedSamples?.rootVars) ? computedSamples.rootVars.length : 0;
    const nodeCnt = Array.isArray(computedSamples?.nodes) ? computedSamples.nodes.length : 0;

    if (appCrash) {
      return {
        id: 'playwright',
        name: 'Browser Runtime (Chromium CDP)',
        status: 'warn',
        handshakeOk: true,
        appCrash,
        summary: `App runtime crash detected in Chromium (${appCrash.kind}): ${appCrash.message}`,
        computedSamples
      };
    }

    return {
      id: 'playwright',
      name: 'Browser Runtime (Chromium CDP)',
      status: 'pass',
      handshakeOk: true,
      summary: `Live Chromium inspection captured ${sheetCnt} runtime stylesheet${sheetCnt === 1 ? '' : 's'}, ${varCnt} CSS vars, and ${nodeCnt} rendered nodes.`,
      computedSamples
    };
  } catch (err) {
    return {
      id: 'playwright',
      name: 'Browser Runtime (Chromium CDP)',
      status: 'skipped',
      summary: `Optional Chromium runtime inspection skipped (${err && err.message ? err.message.split('\n')[0] : 'launch failed'}).`
    };
  } finally {
    try {
      if (ws) ws.close();
    } catch {
      /* ignore */
    }
    try {
      if (proc && !proc.killed) proc.kill('SIGKILL');
    } catch {
      /* ignore */
    }
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

async function runOptionalPlaywrightCheck(proxyUrl, targetPath, boardOrigin) {
  const playwright = await loadOptionalPlaywright();
  if (!playwright || !playwright.chromium) {
    return runChromiumCdpCheck(proxyUrl, targetPath);
  }

  let browser;
  try {
    browser = await playwright.chromium.launch({ headless: true, timeout: 6000 });
  } catch (err) {
    return runChromiumCdpCheck(proxyUrl, targetPath);
  }

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const hostUrl = `${boardOrigin}/__thinrule_doctor_host__`;
    const iframeUrl = `${proxyUrl}${targetPath}`;

    await page.route(hostUrl, (route) => {
      route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><html><body>
          <script>
            window.__trReady = new Promise((resolve) => {
              window.addEventListener('message', (e) => {
                if (e.data && e.data.type === 'thinrule:ready') resolve(e.data);
              });
              setTimeout(() => resolve(null), 4000);
            });
          </script>
          <iframe src="${iframeUrl.replace(/"/g, '&quot;')}" style="width:800px;height:600px"></iframe>
        </body></html>`
      });
    });

    await page.goto(hostUrl, { waitUntil: 'domcontentloaded', timeout: 8000 });
    const readyPayload = await page.evaluate(() => window.__trReady);

    if (readyPayload && readyPayload.type === 'thinrule:ready') {
      let computedSamples = null;
      let appCrash = null;
      const pageErrors = [];
      page.on('pageerror', (err) => {
        const txt = String(err?.message || err || '').split('\n')[0].trim();
        if (txt && pageErrors.length < 5) pageErrors.push(txt);
      });
      try {
        const appFrame = page.frames().find((f) => f !== page.mainFrame());
        if (appFrame) {
          await waitForSpaHydration((expr) => appFrame.evaluate(expr), 5000);
          computedSamples = await appFrame.evaluate(collectRuntimeStyleSnapshotInPage);
          const probe = await appFrame.evaluate(() => {
            const viteEl = document.querySelector('vite-error-overlay');
            let viteMessage = '';
            if (viteEl) {
              const sr = viteEl.shadowRoot;
              const m = sr ? sr.querySelector('.message-body, .message, pre') : null;
              viteMessage = String((m && m.textContent) || (sr && sr.textContent) || viteEl.textContent || 'Vite error overlay').replace(/\s+/g, ' ').trim().slice(0, 260);
            }
            const bodyTextLen = String((document.body && document.body.innerText) || '').trim().length;
            const mediaCount = document.querySelectorAll('img,svg,canvas,video,input,button,iframe').length;
            const appScripts = Array.from(document.querySelectorAll('script[src], script[type="module"]')).filter((s) => !(s.getAttribute('src') || '').includes('/__thinrule/')).length;
            return { viteMessage, bodyTextLen, mediaCount, appScripts };
          });
          if (probe.viteMessage) {
            appCrash = { kind: 'vite_overlay', message: probe.viteMessage };
          } else if (pageErrors.length > 0 && probe.bodyTextLen < 20) {
            appCrash = { kind: 'runtime_error', message: pageErrors[0] };
          } else if (probe.bodyTextLen === 0 && probe.mediaCount === 0 && probe.appScripts > 0) {
            appCrash = { kind: 'blank_screen', message: pageErrors[0] || 'Page rendered an empty white screen in Chromium despite HTTP 200.' };
          }
        }
      } catch {
        computedSamples = null;
      }

      if (appCrash) {
        return {
          id: 'playwright',
          name: 'Browser Runtime (Playwright)',
          status: 'warn',
          handshakeOk: true,
          appCrash,
          summary: `App runtime crash detected in Chromium (${appCrash.kind}): ${appCrash.message}`,
          details: readyPayload,
          computedSamples
        };
      }

      return {
        id: 'playwright',
        name: 'Browser Runtime (Playwright)',
        status: 'pass',
        handshakeOk: true,
        summary: `Iframe thinrule:ready handshake verified in Chromium (mode=${readyPayload.mode}, route=${readyPayload.route}).`,
        details: readyPayload,
        computedSamples
      };
    }

    return {
      id: 'playwright',
      name: 'Browser Runtime (Playwright)',
      status: 'fail',
      handshakeOk: false,
      framingBlocked: false,
      summary: 'Iframe loaded in Chromium but thinrule:ready postMessage handshake timed out.'
    };
  } catch (err) {
    return {
      id: 'playwright',
      name: 'Browser Runtime (Playwright)',
      status: 'fail',
      handshakeOk: false,
      framingBlocked: true,
      summary: `Iframe browser check failed in Chromium: ${err.message.split('\n')[0]}.`
    };
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch {
        /* ignore cleanup errors */
      }
    }
  }
}

export async function runDoctor(options = {}) {
  const rawUrl = options.url ? String(options.url).trim() : '';
  const boardOrigin = options.boardOrigin ? String(options.boardOrigin) : DEFAULT_BOARD_ORIGIN;
  const proxyPort = Number(options.proxyPort || 4196);
  const bridgeScriptUrl = options.bridgeScriptUrl
    ? String(options.bridgeScriptUrl)
    : `http://127.0.0.1:${proxyPort}/__thinrule/bridge.js`;
  const preserveHost = Boolean(options.preserveHost);
  const vercelBypass = options.vercelBypass ? String(options.vercelBypass) : '';
  const timeoutMs = Number(options.timeoutMs || 10000);
  const rejectUnauthorized = options.rejectUnauthorized !== false;
  const skipPlaywright = Boolean(options.skipPlaywright);
  const playwrightRunner =
    typeof options.playwrightRunner === 'function' ? options.playwrightRunner : runOptionalPlaywrightCheck;
  const secrets = vercelBypass ? [vercelBypass] : [];

  const scriptSnippet = `<script src="${bridgeScriptUrl}" data-board-origin="${boardOrigin}"></script>`;

  let targetUrl;
  try {
    targetUrl = new URL(rawUrl);
    if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
      throw new Error(`Unsupported protocol: ${targetUrl.protocol}`);
    }
  } catch (err) {
    return redactDeep(
      {
        targetUrl: redactSecrets(rawUrl, secrets),
        boardOrigin,
        bridgeScriptUrl,
        verdict: 'INCOMPATIBLE',
        reason: `Invalid target URL: ${err.message}`,
        scriptSnippet,
        checks: [
          {
            id: 'reachability',
            name: 'Upstream Reachability',
            status: 'fail',
            summary: `Invalid target URL: ${err.message}`
          }
        ],
        advice: ['Pass a valid http:// or https:// URL via --url.'],
        meta: {
          nodeVersion: process.version,
          platform: process.platform,
          timestamp: new Date().toISOString()
        }
      },
      secrets
    );
  }

  for (const [k, v] of targetUrl.searchParams.entries()) {
    if (isSensitiveKey(k) && v && v.length >= 4) {
      secrets.push(v);
    }
  }

  const sanitizedTarget = sanitizeUrl(targetUrl.href, secrets);
  const checks = [];
  const advice = [];

  const upstreamReqHeaders = {};
  if (vercelBypass) {
    upstreamReqHeaders['x-vercel-protection-bypass'] = vercelBypass;
    upstreamReqHeaders['x-vercel-set-bypass-cookie'] = 'true';
  }

  /* 1. Upstream Reachability & Redirect Trace (with automatic IPv4 127.0.0.1 <-> IPv6 [::1] loopback fallback) */
  let initialRes = null;
  let finalRes = null;
  const redirectChain = [];
  let reachabilityError = null;
  let loopbackFallbackNote = '';

  const buildLoopbackFallbackUrl = (urlObj) => {
    const h = stripIpv6Brackets(urlObj.hostname).toLowerCase();
    const copy = new URL(urlObj.href);
    if (h === '127.0.0.1') {
      copy.hostname = '[::1]';
      return copy;
    }
    if (h === '::1') {
      copy.hostname = '127.0.0.1';
      return copy;
    }
    if (h === 'localhost') {
      copy.hostname = '[::1]';
      return copy;
    }
    return null;
  };

  const traceReachability = async (startUrlObj) => {
    let initR = null;
    let finR = null;
    const chain = [];
    let currentUrl = startUrlObj.href;
    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
      const res = await fetchSingle(currentUrl, {
        headers: upstreamReqHeaders,
        timeoutMs,
        rejectUnauthorized
      });
      if (!initR) initR = res;
      finR = res;

      const isRedirect = res.statusCode >= 300 && res.statusCode < 400 && res.headers.location;
      if (!isRedirect) break;

      const nextUrl = new URL(String(res.headers.location), currentUrl).href;
      try {
        const nextParsed = new URL(nextUrl);
        for (const [k, v] of nextParsed.searchParams.entries()) {
          if (isSensitiveKey(k) && v && v.length >= 4) secrets.push(v);
        }
      } catch {
        /* ignore */
      }

      chain.push({
        statusCode: res.statusCode,
        from: sanitizeUrl(currentUrl, secrets),
        to: sanitizeUrl(nextUrl, secrets),
        rawTo: nextUrl
      });

      const nextOrigin = new URL(nextUrl).origin;
      if (nextOrigin !== startUrlObj.origin) {
        break;
      }
      currentUrl = nextUrl;
    }
    return { initR, finR, chain };
  };

  try {
    const traced = await traceReachability(targetUrl);
    initialRes = traced.initR;
    finalRes = traced.finR;
    redirectChain.push(...traced.chain);
  } catch (err) {
    const isConnRefused =
      err?.code === 'ECONNREFUSED' ||
      /ECONNREFUSED/i.test(String(err?.message || ''));
    const fallbackUrl = isConnRefused ? buildLoopbackFallbackUrl(targetUrl) : null;
    if (fallbackUrl) {
      try {
        const tracedFallback = await traceReachability(fallbackUrl);
        loopbackFallbackNote = ` (resolved via loopback fallback ${fallbackUrl.origin})`;
        targetUrl = fallbackUrl;
        initialRes = tracedFallback.initR;
        finalRes = tracedFallback.finR;
        redirectChain.push(...tracedFallback.chain);
      } catch (fallbackErr) {
        if (stripIpv6Brackets(fallbackUrl.hostname) === '::1' && targetUrl.hostname.toLowerCase() === 'localhost') {
          const ipv4Url = new URL(targetUrl.href);
          ipv4Url.hostname = '127.0.0.1';
          try {
            const tracedV4 = await traceReachability(ipv4Url);
            loopbackFallbackNote = ` (resolved via loopback fallback ${ipv4Url.origin})`;
            targetUrl = ipv4Url;
            initialRes = tracedV4.initR;
            finalRes = tracedV4.finR;
            redirectChain.push(...tracedV4.chain);
          } catch {
            reachabilityError = err;
          }
        } else {
          reachabilityError = fallbackErr || err;
        }
      }
    } else {
      reachabilityError = err;
    }
  }

  if (reachabilityError || !initialRes || !finalRes) {
    const errMsg = redactSecrets(reachabilityError ? reachabilityError.message : 'Unknown connection error', secrets);
    checks.push({
      id: 'reachability',
      name: 'Upstream Reachability',
      status: 'fail',
      summary: `Could not reach ${sanitizedTarget}: ${errMsg}`
    });
    advice.push('Verify the target dev server or staging URL is running and reachable from this machine.');

    return redactDeep(
      {
        targetUrl: sanitizedTarget,
        boardOrigin,
        bridgeScriptUrl,
        verdict: 'INCOMPATIBLE',
        reason: `Upstream unreachable: ${errMsg}`,
        scriptSnippet,
        checks,
        advice,
        meta: {
          nodeVersion: process.version,
          platform: process.platform,
          timestamp: new Date().toISOString()
        }
      },
      secrets
    );
  }

  const sanitizedRedirects = redirectChain.map(({ statusCode, from, to }) => ({ statusCode, from, to }));
  const isServerError = finalRes.statusCode >= 500;
  const isHttpAuthStatus = finalRes.statusCode === 401 || finalRes.statusCode === 403;
  const isClientHttpError = finalRes.statusCode >= 400 && finalRes.statusCode < 500 && !isHttpAuthStatus;
  const isReachabilityError = isServerError || isClientHttpError;
  checks.push({
    id: 'reachability',
    name: 'Upstream Reachability',
    status: isReachabilityError ? 'fail' : 'pass',
    summary: `HTTP ${initialRes.statusCode}${
      redirectChain.length > 0
        ? ` -> ${finalRes.statusCode} (${redirectChain.length} redirect${redirectChain.length === 1 ? '' : 's'})`
        : ''
    } in ${initialRes.latencyMs}ms (${String(finalRes.headers['content-type'] || 'unknown content-type').split(';')[0]})${loopbackFallbackNote}.`,
    details: {
      initialStatusCode: initialRes.statusCode,
      finalStatusCode: finalRes.statusCode,
      latencyMs: initialRes.latencyMs,
      contentType: finalRes.headers['content-type'] || null,
      redirects: sanitizedRedirects
    }
  });

  /* 2. Auth / Login Redirect / Vercel Deployment Protection */
  const vercelProtected =
    isVercelProtectionResponse(finalRes, redirectChain) || isVercelProtectionResponse(initialRes, redirectChain);
  const externalSso = isExternalSsoRedirect(targetUrl.origin, redirectChain);
  const loginRedirect = isSameOriginLoginRedirect(targetUrl.origin, redirectChain);
  const httpAuthWall = finalRes.statusCode === 401 || finalRes.statusCode === 403;

  let authInfo = {
    detected: false,
    kind: 'none',
    blocking: false
  };

  if (vercelProtected) {
    authInfo = {
      detected: true,
      kind: 'vercel-protection',
      blocking: true
    };
    const msg = vercelBypass
      ? 'Vercel Deployment Protection still rejected the request even with --vercel-bypass; verify the bypass secret.'
      : 'Vercel Deployment Protection detected. Pass --vercel-bypass <VERCEL_AUTOMATION_BYPASS_SECRET> or disable protection for preview deployments.';
    checks.push({
      id: 'auth',
      name: 'Auth & Deployment Protection',
      status: 'fail',
      summary: msg,
      details: { ...authInfo, redirects: sanitizedRedirects }
    });
    advice.push(msg);
  } else if (externalSso.matched) {
    authInfo = {
      detected: true,
      kind: 'external-sso',
      blocking: true
    };
    const dest = externalSso.hop ? externalSso.hop.to : 'external identity provider';
    const msg = `External OAuth/SSO redirect detected (${dest}). External IdP pages block framing; use a local dev server or disable SSO for preview builds.`;
    checks.push({
      id: 'auth',
      name: 'Auth & Deployment Protection',
      status: 'fail',
      summary: msg,
      details: { ...authInfo, redirectTarget: dest }
    });
    advice.push(msg);
  } else if (httpAuthWall) {
    authInfo = {
      detected: true,
      kind: 'http-auth',
      blocking: true
    };
    const msg = `Upstream returned HTTP ${finalRes.statusCode} (authentication required). Point Thinrule to a local dev server or unprotected preview route.`;
    checks.push({
      id: 'auth',
      name: 'Auth & Deployment Protection',
      status: 'fail',
      summary: msg,
      details: { ...authInfo, statusCode: finalRes.statusCode }
    });
    advice.push(msg);
  } else if (loginRedirect.matched) {
    authInfo = {
      detected: true,
      kind: 'login-redirect',
      blocking: false
    };
    const dest = loginRedirect.hop ? loginRedirect.hop.to : '/login';
    const msg = `Same-origin login redirect detected (${dest}). Sign in once inside the isolated proxy session, or target a review route / local dev server.`;
    checks.push({
      id: 'auth',
      name: 'Auth & Deployment Protection',
      status: 'warn',
      summary: msg,
      details: { ...authInfo, redirectTarget: dest }
    });
    advice.push(msg);
  } else {
    checks.push({
      id: 'auth',
      name: 'Auth & Deployment Protection',
      status: 'pass',
      summary: 'No blocking auth wall, external SSO redirect, or Vercel Deployment Protection detected.',
      details: authInfo
    });
  }

  /* 3. Security Headers Audit */
  const headerAudit = analyzeSecurityHeaders(finalRes.headers, secrets, boardOrigin);
  const headerNotes = [];
  if (headerAudit.xFrameOptions) {
    headerNotes.push(`X-Frame-Options: ${headerAudit.xFrameOptions} (auto-stripped by proxy)`);
  }
  if (headerAudit.csp.present) {
    const cspParts = [];
    if (headerAudit.csp.frameAncestors) cspParts.push(`frame-ancestors=${headerAudit.csp.frameAncestors}`);
    if (headerAudit.csp.hasNonce) cspParts.push('nonce detected (auto-forwarded to bridge script)');
    if (headerAudit.csp.hasStrictDynamic) cspParts.push('strict-dynamic');
    if (headerAudit.csp.hasTrustedTypes) cspParts.push('Trusted Types');
    headerNotes.push(`CSP present${cspParts.length ? ` (${cspParts.join(', ')})` : ''}`);
  }
  if (headerAudit.cookies.count > 0 && (headerAudit.cookies.hasDomain || headerAudit.cookies.hasSecure)) {
    headerNotes.push('Set-Cookie Domain/Secure detected (auto-rewritten for localhost proxy)');
  }

  checks.push({
    id: 'headers',
    name: 'Security Headers Audit',
    status: headerNotes.length > 0 ? 'info' : 'pass',
    summary:
      headerNotes.length > 0
        ? headerNotes.join('; ')
        : 'No restrictive framing headers (X-Frame-Options / CSP) detected.',
    details: headerAudit
  });

  /* 4. Ephemeral Local Proxy Boot Test */
  let proxyTestPassed = false;
  let proxyResultDetails = null;
  let playwrightCheck = null;

  const proxy = createBridgeProxy({
    upstream: targetUrl.origin,
    port: 0,
    host: '127.0.0.1',
    boardOrigin,
    preserveHost,
    vercelBypass,
    timeoutMs,
    rejectUnauthorized
  });

  try {
    const info = await proxy.start();
    const targetPath = `${targetUrl.pathname || '/'}${targetUrl.search || ''}`;

    const healthRes = await fetchSingle(`${info.url}/__thinrule/health`, { timeoutMs: 5000 });
    let healthOk = false;
    try {
      const parsedHealth = JSON.parse(healthRes.body);
      healthOk = healthRes.statusCode === 200 && parsedHealth.ok === true;
    } catch {
      healthOk = false;
    }

    const bridgeJsRes = await fetchSingle(`${info.url}/__thinrule/bridge.js`, { timeoutMs: 5000 });
    const bridgeJsOk =
      bridgeJsRes.statusCode === 200 &&
      /javascript/i.test(String(bridgeJsRes.headers['content-type'] || '')) &&
      bridgeJsRes.body.includes('thinrule:ready');

    /* Fetch target route through proxy (follow same-origin redirects within proxy) */
    let proxiedUrl = `${info.url}${targetPath}`;
    let proxiedRes = null;
    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
      proxiedRes = await fetchSingle(proxiedUrl, { timeoutMs });
      const isRedir = proxiedRes.statusCode >= 300 && proxiedRes.statusCode < 400 && proxiedRes.headers.location;
      if (!isRedir) break;
      const next = new URL(String(proxiedRes.headers.location), proxiedUrl);
      if (next.origin !== info.url) break;
      proxiedUrl = next.href;
    }

    const xfoStripped = !proxiedRes.headers['x-frame-options'];
    const proxiedCsp = String(proxiedRes.headers['content-security-policy'] || '');
    const frameAncestorsOk = !/frame-ancestors\s+'none'/i.test(proxiedCsp);
    const isHtml = /\btext\/html\b/i.test(String(proxiedRes.headers['content-type'] || ''));
    const scriptInjected = proxiedRes.body.includes('<script src="/__thinrule/bridge.js"');
    const noncePreserved =
      !headerAudit.csp.hasNonce ||
      /<script src="\/__thinrule\/bridge\.js"[^>]*\bnonce="[^"]+"/i.test(proxiedRes.body);

    proxyTestPassed =
      healthOk &&
      bridgeJsOk &&
      xfoStripped &&
      frameAncestorsOk &&
      proxiedRes.statusCode >= 200 &&
      proxiedRes.statusCode < 300 &&
      isHtml &&
      scriptInjected &&
      noncePreserved;

    proxyResultDetails = {
      healthOk,
      bridgeJsOk,
      proxiedStatusCode: proxiedRes.statusCode,
      xfoStripped,
      frameAncestorsOk,
      isHtml,
      scriptInjected,
      noncePreserved
    };

    if (proxyTestPassed) {
      checks.push({
        id: 'proxyTest',
        name: 'Isolated Proxy Boot Test',
        status: 'pass',
        summary:
          'Ephemeral proxy booted cleanly: X-Frame-Options stripped, bridge script injected, /__thinrule/bridge.js returned 200.',
        details: proxyResultDetails
      });
    } else {
      const reasons = [];
      if (!healthOk) reasons.push('/__thinrule/health failed');
      if (!bridgeJsOk) reasons.push('/__thinrule/bridge.js failed');
      if (proxiedRes.statusCode < 200 || proxiedRes.statusCode >= 300) {
        reasons.push(`upstream returned HTTP ${proxiedRes.statusCode}`);
      }
      if (!xfoStripped) reasons.push('X-Frame-Options still present');
      if (!frameAncestorsOk) reasons.push('CSP frame-ancestors still blocks embedding');
      if (!isHtml) reasons.push(`response is not text/html (${proxiedRes.headers['content-type'] || 'unknown'})`);
      if (isHtml && !scriptInjected) reasons.push('bridge <script> was not found in proxied HTML');
      if (!noncePreserved) reasons.push('CSP nonce was not forwarded onto injected <script>');
      checks.push({
        id: 'proxyTest',
        name: 'Isolated Proxy Boot Test',
        status: 'warn',
        summary: `Proxy verification incomplete: ${reasons.length > 0 ? reasons.join(', ') : `HTTP ${proxiedRes.statusCode}`}.`,
        details: proxyResultDetails
      });
    }

    /* 6. Optional Playwright browser check while ephemeral proxy is running */
    if (skipPlaywright) {
      playwrightCheck = {
        id: 'playwright',
        name: 'Browser Runtime (Playwright)',
        status: 'skipped',
        summary: 'Playwright browser check skipped by flag.'
      };
    } else if (proxyTestPassed && !authInfo.blocking) {
      playwrightCheck = await playwrightRunner(info.url, targetPath, boardOrigin);
    } else {
      playwrightCheck = {
        id: 'playwright',
        name: 'Browser Runtime (Playwright)',
        status: 'skipped',
        summary: 'Skipped because target did not pass proxy HTML readiness.'
      };
    }
  } catch (err) {
    checks.push({
      id: 'proxyTest',
      name: 'Isolated Proxy Boot Test',
      status: 'fail',
      summary: `Ephemeral proxy test errored: ${redactSecrets(err.message, secrets)}`
    });
  } finally {
    await proxy.close();
  }

  /* 5. Optional WebSocket Upgrade Probe (non-fatal info check) */
  const wsResult = await probeWebSocketUpgrade(targetUrl, {
    timeoutMs: Math.min(timeoutMs, 2000),
    rejectUnauthorized,
    vercelBypass
  });
  checks.push({
    id: 'websocket',
    name: 'WebSocket / HMR Probe',
    ...wsResult
  });

  const computedSamples =
    playwrightCheck && playwrightCheck.computedSamples ? playwrightCheck.computedSamples : null;

  if (playwrightCheck) {
    const { computedSamples: _omitSamples, ...cleanPlaywrightCheck } = playwrightCheck;
    checks.push(cleanPlaywrightCheck);
  }

  /* 7. Style Audit (HTML + same-origin stylesheets + optional Playwright computed styles) */
  const isFinalHtml =
    /\btext\/html\b/i.test(String(finalRes.headers['content-type'] || '')) ||
    /<!doctype\s+html|<html\b/i.test(String(finalRes.body || ''));
  let styleAudit = null;

  if (isFinalHtml && !isReachabilityError && !authInfo.blocking) {
    try {
      const fetched = await fetchSameOriginStylesheets(finalRes.url, finalRes.body, {
        headers: upstreamReqHeaders,
        timeoutMs: Math.min(timeoutMs, 5000),
        rejectUnauthorized
      });
      const sheetsForAudit = fetched.stylesheets.map((s) => {
        let label = sanitizeUrl(s.url, secrets);
        try {
          label = new URL(s.url).pathname || label;
        } catch {
          /* keep sanitized url */
        }
        return { url: label, css: s.css };
      });
      const staticSheetUrls = new Set(sheetsForAudit.map((s) => s.url));
      const runtimeSheetsRaw = Array.isArray(computedSamples?.runtimeStylesheets)
        ? computedSamples.runtimeStylesheets
        : [];
      const extraRuntimeSheets = [];
      for (const rs of runtimeSheetsRaw) {
        if (!rs || typeof rs.css !== 'string' || !rs.css.trim()) continue;
        const label = sanitizeUrl(String(rs.url || 'runtime-style'), secrets);
        if (staticSheetUrls.has(label)) continue;
        staticSheetUrls.add(label);
        extraRuntimeSheets.push({
          url: label,
          css: rs.css,
          bytes: Number(rs.bytes || Buffer.byteLength(rs.css, 'utf8'))
        });
      }
      const combinedSheetsForAudit = [...sheetsForAudit, ...extraRuntimeSheets];
      const audit = analyzeStylesFromHtmlAndCss({
        html: finalRes.body,
        stylesheets: combinedSheetsForAudit,
        computedSamples
      });
      const rawHtmlBody = String(finalRes.body || '');
      const hasInlineStyleInHtml =
        /<style\b[^>]*>[\s\S]*?<\/style>/i.test(rawHtmlBody) ||
        /\sstyle\s*=\s*["'][^"']+["']/i.test(rawHtmlBody);
      const sum = audit.summary || {};
      const hasZeroAuditValues =
        (sum.semanticTokenCount || 0) === 0 &&
        (sum.grayCount || 0) === 0 &&
        (sum.accentCount || 0) === 0 &&
        (sum.radiusCount || 0) === 0 &&
        (sum.spacingCount || 0) === 0 &&
        (sum.unboundHardcodedCount || 0) === 0;
      const hasRuntimeStyleCapture = Boolean(
        computedSamples &&
          ((Array.isArray(computedSamples.rootVars) && computedSamples.rootVars.length > 0) ||
            (Array.isArray(computedSamples.nodes) && computedSamples.nodes.length > 0) ||
            extraRuntimeSheets.length > 0)
      );
      const isStaticSpaEmpty =
        !hasRuntimeStyleCapture &&
        fetched.stylesheets.length === 0 &&
        !hasInlineStyleInHtml &&
        hasZeroAuditValues;
      const detectedFonts = Array.isArray(computedSamples?.fonts) ? computedSamples.fonts : [];
      styleAudit = {
        ...audit,
        isStaticSpaEmpty,
        summary: {
          ...sum,
          ...(detectedFonts.length > 0 ? { fonts: detectedFonts } : {}),
          isStaticSpaEmpty
        },
        stylesheets: {
          fetched: fetched.stylesheets.map((s) => ({
            url: sanitizeUrl(s.url, secrets),
            bytes: s.bytes
          })),
          runtime: extraRuntimeSheets.map((s) => ({
            url: s.url,
            bytes: s.bytes
          })),
          runtimeCount: extraRuntimeSheets.length,
          skippedExternalCount: fetched.skippedExternal.length,
          skippedExternal: fetched.skippedExternal.map((u) => sanitizeUrl(u, secrets)),
          errors: fetched.errors.map((e) => ({
            url: sanitizeUrl(e.url, secrets),
            error: redactSecrets(e.error, secrets)
          }))
        }
      };
      const spaNoticeSuffix = isStaticSpaEmpty
        ? ' - Static HTML saw 0 styles (JS-bundled SPA without Playwright runtime inspection; install Playwright or open the live board).'
        : '';
      checks.push({
        id: 'styleAudit',
        name: 'Style Audit',
        status: styleAudit.summary.mode === 'Full' ? 'pass' : 'info',
        summary: `${styleAudit.summary.headline}${spaNoticeSuffix}`
      });
    } catch (err) {
      checks.push({
        id: 'styleAudit',
        name: 'Style Audit',
        status: 'info',
        summary: `Style audit skipped (${redactSecrets(err && err.message ? err.message : String(err), secrets)}).`
      });
    }
  }

  /* Final Verdict */
  let verdict = 'AUTO_PROXY';
  let reason = 'Target works out of the box through the isolated Thinrule reverse proxy.';

  if (isServerError) {
    verdict = 'INCOMPATIBLE';
    reason = `Upstream returned HTTP ${finalRes.statusCode} server error.`;
    advice.push('Fix the upstream 5xx error before connecting Thinrule.');
  } else if (authInfo.blocking) {
    verdict = 'INCOMPATIBLE';
    if (authInfo.kind === 'vercel-protection') {
      reason = 'Blocked by Vercel Deployment Protection (401/SSO).';
    } else if (authInfo.kind === 'external-sso') {
      reason = 'Blocked by external OAuth/SSO redirect.';
    } else {
      reason = `Blocked by upstream HTTP ${finalRes.statusCode} authentication requirement.`;
    }
  } else if (isClientHttpError) {
    verdict = 'INCOMPATIBLE';
    reason = `Upstream returned HTTP ${finalRes.statusCode} error.`;
    advice.push(`Verify the target URL path returns HTTP 200 (received HTTP ${finalRes.statusCode}).`);
  } else if (!proxyTestPassed) {
    verdict = 'SCRIPT_FALLBACK';
    reason =
      'Upstream is reachable, but automatic proxy HTML injection did not complete cleanly. Use the 1-line <script> tag mode.';
    advice.push(
      `Run \`thinrule start\` (isolated proxy on port ${proxyPort}) or add the 1-line script to your app HTML shell: ${scriptSnippet}`
    );
  } else if (playwrightCheck && playwrightCheck.status === 'fail') {
    if (playwrightCheck.framingBlocked) {
      verdict = 'INCOMPATIBLE';
      reason = 'Playwright browser check detected framing failure inside an iframe.';
      advice.push('Check for client-side frame-busting scripts or restrictive cross-origin policies.');
    } else {
      verdict = 'SCRIPT_FALLBACK';
      reason =
        'Proxy injected HTML, but the Playwright iframe handshake (thinrule:ready) failed in Chromium. Use 1-line <script> mode.';
      advice.push(
        `Run \`thinrule start\` (isolated proxy on port ${proxyPort}) or add the 1-line script to your app HTML shell: ${scriptSnippet}`
      );
    }
  } else if (playwrightCheck && playwrightCheck.appCrash) {
    verdict = 'AUTO_PROXY';
    reason = `Proxy connected, but the app itself crashed in Chromium (${playwrightCheck.appCrash.kind}): ${playwrightCheck.appCrash.message}`;
    advice.push(
      `Fix the app runtime error first (${playwrightCheck.appCrash.message}), then run: thinrule start`
    );
  } else {
    advice.push(
      `Start Thinrule: thinrule init --url ${sanitizedTarget} && thinrule start`
    );
  }

  return redactDeep(
    {
      targetUrl: sanitizedTarget,
      boardOrigin,
      bridgeScriptUrl,
      verdict,
      reason,
      scriptSnippet,
      auth: authInfo,
      headers: headerAudit,
      proxyTest: proxyResultDetails,
      styleAudit,
      checks,
      advice,
      meta: {
        nodeVersion: process.version,
        platform: process.platform,
        timestamp: new Date().toISOString()
      }
    },
    secrets
  );
}

function statusBadge(status) {
  if (status === 'pass') return '[PASS]';
  if (status === 'warn') return '[WARN]';
  if (status === 'fail') return '[FAIL]';
  if (status === 'info') return '[INFO]';
  return '[SKIP]';
}

export function formatDoctorSummary(report, extraSecrets = []) {
  const safeReport = redactDeep(report, extraSecrets);
  const lines = [
    'Thinrule Doctor Report',
    `Target:  ${safeReport.targetUrl}`,
    `Verdict: ${safeReport.verdict}`,
    `Reason:  ${safeReport.reason}`,
    '',
    'Checks:'
  ];

  for (const check of safeReport.checks || []) {
    lines.push(`  ${statusBadge(check.status)} ${check.name}: ${check.summary}`);
  }

  if (safeReport.styleAudit && safeReport.styleAudit.summary) {
    const sa = safeReport.styleAudit;
    const sum = sa.summary;
    const cls = sum.classification || {};
    lines.push(
      '',
      'Style Audit:',
      `  Audit mode: ${sum.mode} (${sum.semanticTokenCount} semantic token${sum.semanticTokenCount === 1 ? '' : 's'})`,
      `  Clusters:       ${sum.grayCount} grays · ${sum.accentCount} accents · ${sum.radiusCount} radii · ${sum.spacingCount} spacing · ${sum.unboundHardcodedCount} hardcoded outside tokens · ${sum.noiseVarsFiltered} framework vars filtered`,
      `  Breakdown:      Token: ${cls.token || 0} | Utility: ${cls.utility || 0} | Local rule: ${cls.local_rule || 0} | Unbound hardcoded: ${cls.unbound_hardcoded || 0}`
    );
    if (sa.isStaticSpaEmpty || sum.isStaticSpaEmpty) {
      lines.push(
        '  Note:           Static HTML analysis saw 0 styles because the app is a JS-bundled SPA without Playwright runtime inspection. Install Playwright or open the live board to inspect computed styles.'
      );
    }
    const topOutliers = Array.isArray(sa.hardcodedOutliers) ? sa.hardcodedOutliers.slice(0, 5) : [];
    if (topOutliers.length > 0) {
      lines.push('  Top Hardcoded Outliers:');
      for (const out of topOutliers) {
        const hint = out.nearestToken
          ? `nearest: ${out.nearestToken.name} (${out.nearestToken.value}, ${out.nearestToken.delta})`
          : out.reason;
        lines.push(`    - ${out.property}: ${out.value} (${out.count}x, ${out.source}) -> ${hint}`);
      }
    }
  }

  if (safeReport.advice && safeReport.advice.length > 0) {
    lines.push('', 'Recommended Next Steps:');
    for (const item of safeReport.advice) {
      lines.push(`  - ${item}`);
    }
  }

  if (safeReport.verdict === 'SCRIPT_FALLBACK') {
    lines.push('', '1-Line Script Mode Snippet:', `  ${safeReport.scriptSnippet}`);
  }

  return redactSecrets(lines.join('\n'), extraSecrets);
}

export const formatHumanReport = formatDoctorSummary;

export function formatDoctorIssueMarkdown(report, extraSecrets = []) {
  const safeReport = redactDeep(report, extraSecrets);
  const rows = (safeReport.checks || []).map(
    (c) => `| ${c.name} | \`${c.status.toUpperCase()}\` | ${String(c.summary || '').replace(/\|/g, '\\|')} |`
  );

  const headerLines = [];
  if (safeReport.headers) {
    headerLines.push(`- \`X-Frame-Options\`: ${safeReport.headers.xFrameOptions || 'none'}`);
    headerLines.push(
      `- \`Content-Security-Policy\`: ${
        safeReport.headers.csp && safeReport.headers.csp.present
          ? `present (frame-ancestors: ${safeReport.headers.csp.frameAncestors || 'unset'}, nonce: ${safeReport.headers.csp.hasNonce ? 'yes' : 'no'})`
          : 'none'
      }`
    );
    if (safeReport.headers.cookies) {
      headerLines.push(
        `- \`Set-Cookie\`: count=${safeReport.headers.cookies.count}, domain=${safeReport.headers.cookies.hasDomain}, secure=${safeReport.headers.cookies.hasSecure}`
      );
    }
  }

  const styleAuditLines = [];
  if (safeReport.styleAudit && safeReport.styleAudit.summary) {
    const sa = safeReport.styleAudit;
    const sum = sa.summary;
    const cls = sum.classification || {};
    styleAuditLines.push(
      `- **Audit mode:** \`${sum.mode}\` (${sum.semanticTokenCount} semantic token${sum.semanticTokenCount === 1 ? '' : 's'})`,
      `- **Clusters:** ${sum.grayCount} grays · ${sum.accentCount} accents · ${sum.radiusCount} radii · ${sum.spacingCount} spacing · ${sum.unboundHardcodedCount} hardcoded outside tokens · ${sum.noiseVarsFiltered} framework vars filtered`,
      `- **Breakdown:** Token: ${cls.token || 0} | Utility: ${cls.utility || 0} | Local rule: ${cls.local_rule || 0} | Unbound hardcoded: ${cls.unbound_hardcoded || 0}`
    );
    if (sa.isStaticSpaEmpty || sum.isStaticSpaEmpty) {
      styleAuditLines.push(
        '- **Note:** Static HTML analysis saw 0 styles because the app is a JS-bundled SPA without Playwright runtime inspection. Install Playwright or open the live board to inspect computed styles.'
      );
    }
    const topOutliers = Array.isArray(sa.hardcodedOutliers) ? sa.hardcodedOutliers.slice(0, 5) : [];
    if (topOutliers.length > 0) {
      styleAuditLines.push('- **Top Hardcoded Outliers:**');
      for (const out of topOutliers) {
        const hint = out.nearestToken
          ? `nearest: \`${out.nearestToken.name}\` (\`${out.nearestToken.value}\`, ${out.nearestToken.delta})`
          : out.reason;
        styleAuditLines.push(`  - \`${out.property}: ${out.value}\` (${out.count}x, ${out.source}) -> ${hint}`);
      }
    }
  }

  const md = [
    '## Thinrule Compatibility Report',
    '',
    `- **Target URL (redacted):** \`${safeReport.targetUrl}\``,
    `- **Verdict:** \`${safeReport.verdict}\``,
    `- **Reason:** ${safeReport.reason}`,
    `- **Node.js:** \`${safeReport.meta ? safeReport.meta.nodeVersion : process.version}\` (${safeReport.meta ? safeReport.meta.platform : process.platform})`,
    `- **Timestamp:** \`${safeReport.meta ? safeReport.meta.timestamp : new Date().toISOString()}\``,
    '',
    '### Checks',
    '',
    '| Check | Status | Details |',
    '| --- | --- | --- |',
    ...rows,
    '',
    ...(styleAuditLines.length > 0 ? ['### Style Audit', '', ...styleAuditLines, ''] : []),
    ...(headerLines.length > 0 ? ['### Security Headers Summary (Redacted)', '', ...headerLines, ''] : []),
    ...(safeReport.advice && safeReport.advice.length > 0
      ? ['### Recommended Next Steps', '', ...safeReport.advice.map((item) => `- ${item}`), '']
      : []),
    ...(safeReport.verdict === 'SCRIPT_FALLBACK'
      ? ['### 1-Line Script Mode Fallback', '', '```html', safeReport.scriptSnippet, '```', '']
      : []),
    '_Generated by `thinrule-doctor` (secrets, tokens, cookies, and bypass keys automatically redacted)._'
  ].join('\n');

  return redactSecrets(md, extraSecrets);
}

export function parseDoctorArgs(argv = []) {
  const opts = {
    url: '',
    boardOrigin: DEFAULT_BOARD_ORIGIN,
    proxyPort: 4196,
    preserveHost: false,
    vercelBypass: '',
    timeoutMs: 10000,
    json: false,
    issue: false,
    skipPlaywright: false,
    help: false
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--url' && argv[i + 1]) {
      opts.url = argv[++i];
    } else if (arg.startsWith('--url=')) {
      opts.url = arg.slice('--url='.length);
    } else if (arg === '--board-origin' && argv[i + 1]) {
      opts.boardOrigin = argv[++i];
    } else if (arg.startsWith('--board-origin=')) {
      opts.boardOrigin = arg.slice('--board-origin='.length);
    } else if (arg === '--proxy-port' && argv[i + 1]) {
      opts.proxyPort = Number(argv[++i]);
    } else if (arg.startsWith('--proxy-port=')) {
      opts.proxyPort = Number(arg.slice('--proxy-port='.length));
    } else if (arg === '--preserve-host') {
      opts.preserveHost = true;
    } else if (arg === '--vercel-bypass' && argv[i + 1]) {
      opts.vercelBypass = argv[++i];
    } else if (arg.startsWith('--vercel-bypass=')) {
      opts.vercelBypass = arg.slice('--vercel-bypass='.length);
    } else if (arg === '--timeout' && argv[i + 1]) {
      opts.timeoutMs = Number(argv[++i]);
    } else if (arg.startsWith('--timeout=')) {
      opts.timeoutMs = Number(arg.slice('--timeout='.length));
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--issue') {
      opts.issue = true;
    } else if (arg === '--skip-playwright') {
      opts.skipPlaywright = true;
    } else if (!arg.startsWith('-') && !opts.url) {
      opts.url = arg;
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
  const opts = parseDoctorArgs(process.argv.slice(2));
  if (opts.help || !opts.url) {
    console.log(
      [
        'Usage: thinrule-doctor --url <targetUrl> [options]',
        '',
        'Options:',
        '  --url <url>               Target local or staging URL to test',
        '  --board-origin <origin>   Thinrule board origin (default: http://127.0.0.1:4195)',
        '  --proxy-port <number>     Port where isolated proxy serves bridge.js (default: 4196)',
        '  --preserve-host           Preserve incoming Host header in proxy boot test',
        '  --vercel-bypass <secret>  Send x-vercel-protection-bypass header during checks',
        '  --timeout <ms>            Request timeout in milliseconds (default: 10000)',
        '  --json                    Output structured JSON report',
        '  --issue                   Output secret-free Markdown report for GitHub Issues',
        '  --skip-playwright         Skip optional Playwright browser runtime check',
        '  --help                    Show this message'
      ].join('\n')
    );
    process.exit(opts.help ? 0 : 1);
  }

  const extraSecrets = opts.vercelBypass ? [opts.vercelBypass] : [];
  runDoctor(opts)
    .then((report) => {
      if (opts.json) {
        console.log(JSON.stringify(redactDeep(report, extraSecrets), null, 2));
      } else if (opts.issue) {
        console.log(formatDoctorIssueMarkdown(report, extraSecrets));
      } else {
        console.log(formatDoctorSummary(report, extraSecrets));
      }
      process.exit(report.verdict === 'INCOMPATIBLE' && !opts.issue && !opts.json ? 1 : 0);
    })
    .catch((err) => {
      console.error(`[thinrule-doctor] unexpected error: ${redactSecrets(err.message, extraSecrets)}`);
      process.exit(1);
    });
}
