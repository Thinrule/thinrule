/**
 * Thinrule Free - Deterministic Lite UI Checks (Strictly 3 Rules, 0 LLM, 0 Runtime Dependencies).
 *
 * Physically isolated from Core Checks (`checks.mjs`, 33 rules, WCAG axe-core, Optical Craft).
 * Runs ONLY the 3 Free rules on the currently open screen over local Chromium CDP:
 *   - G01: Document Horizontal Overflow
 *   - T01: Heading Orphan / Widow (EN/RU)
 *   - T04: Unexpected Button / Tab / Nav Wrap
 *
 * Security & correctness invariants:
 *   - Persists SSRF origin allowlist across redirects/navigations via CDP Fetch interception
 *   - Returns SCREEN_FAILED / BLOCKED on navigation errors, HTTP >= 400, blocked redirects, or timeouts
 *   - Works natively on Node 20+ (built-in RFC 6455 loopback fallback when global WebSocket is absent)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { G02_LITE_RULE, buildLiteG02Snippet } from './checks-lite-g02.mjs';

export const LITE_ENGINE_VERSION = '1.3.0-lite';

export const LITE_RULES = Object.freeze([
  Object.freeze({
    id: 'G01',
    group: 'Layout & Geometry',
    title: 'Horizontal Overflow',
    description: 'Detects document-level horizontal overflow on the active viewport width.',
  }),
  G02_LITE_RULE,
  Object.freeze({
    id: 'T01',
    group: 'Typography & Line Breaks',
    title: 'Heading Orphan / Widow',
    description: 'Detects single short dangling words on the final line of a wrapped heading.',
  }),
  Object.freeze({
    id: 'T04',
    group: 'Typography & Line Breaks',
    title: 'Wrapped Button / Tab / Nav',
    description: 'Detects compact buttons, tabs, or navigation links unexpectedly wrapping onto 2+ lines.',
  }),
]);

export const LITE_RULE_IDS = Object.freeze(LITE_RULES.map((r) => r.id));

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isLoopbackHost(rawHost) {
  const h = String(rawHost || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  return h === '127.0.0.1' || h === 'localhost' || h === '::1';
}

function isAllowedDocumentOrigin(rawUrl, allowedOriginsSet) {
  const s = String(rawUrl || '').trim();
  if (!s) return false;
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    return allowedOriginsSet.has(u.origin);
  } catch {
    return false;
  }
}

function isAllowedSubresourceUrl(rawUrl, allowedOriginsSet) {
  const s = String(rawUrl || '').trim();
  if (!s) return false;
  if (s.startsWith('data:')) return true;
  if (s.startsWith('blob:')) {
    try {
      const inner = new URL(s.slice(5));
      return (inner.protocol === 'http:' || inner.protocol === 'https:') && allowedOriginsSet.has(inner.origin);
    } catch {
      return false;
    }
  }
  return isAllowedDocumentOrigin(s, allowedOriginsSet);
}

export function findLocalChromiumBinary() {
  const envCandidates = [process.env.THINRULE_CHROME_PATH, process.env.CHROME_PATH].filter(Boolean);
  for (const cand of envCandidates) {
    if (fs.existsSync(cand)) return cand;
  }

  const pwCacheDirs = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright'),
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
          'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
          'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
          'chrome-headless-shell-mac-arm64/chrome-headless-shell',
          'chrome-headless-shell-mac-x64/chrome-headless-shell',
          'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
          'chrome-linux64/chrome',
          'chrome-headless-shell-linux64/chrome-headless-shell',
          'chrome-linux/chrome',
          'chrome-linux/headless_shell',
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
    '/usr/bin/chromium-browser',
  ];
  for (const cand of systemCandidates) {
    if (fs.existsSync(cand)) return cand;
  }
  return null;
}

export function buildChromeLaunchConfig({
  binaryPath,
  userDataDir,
  platform = process.platform,
  env = process.env,
}) {
  const isHeadlessShell = path.basename(String(binaryPath || '')).includes('headless-shell');
  const needsNoSandbox =
    platform === 'linux' &&
    (env.THINRULE_CHROMIUM_NO_SANDBOX === '1' || (typeof process.getuid === 'function' && process.getuid() === 0));
  const args = [
    isHeadlessShell ? '--headless' : '--headless=new',
    '--remote-debugging-port=0',
    ...(needsNoSandbox ? ['--no-sandbox', '--disable-setuid-sandbox'] : []),
    '--use-mock-keychain',
    '--password-store=basic',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-sync',
    '--hide-scrollbars',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ];
  const launchEnv =
    platform === 'linux'
      ? {
          ...env,
          HOME: userDataDir,
          XDG_CONFIG_HOME: userDataDir,
          XDG_CACHE_HOME: userDataDir,
        }
      : { ...env };
  return { args, env: launchEnv };
}

/**
 * Minimal zero-dependency RFC 6455 loopback client for Node 20 compatibility when globalThis.WebSocket is unavailable.
 */
function openMinimalLoopbackWebSocket(wsUrl) {
  return new Promise((resolve, reject) => {
    const u = new URL(wsUrl);
    if (!isLoopbackHost(u.hostname)) {
      reject(new Error('CDP WebSocket refused non-loopback host'));
      return;
    }
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.createConnection({ host: u.hostname, port: Number(u.port) || 80 });
    const listeners = { message: [], error: [], close: [] };
    let upgraded = false;
    let buf = Buffer.alloc(0);
    let fragChunks = [];
    let fragActive = false;
    const expectedAccept = crypto
      .createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');

    const api = {
      addEventListener(type, fn) {
        if (listeners[type]) listeners[type].push(fn);
      },
      send(text) {
        const payload = Buffer.from(String(text), 'utf8');
        const mask = crypto.randomBytes(4);
        const len = payload.length;
        let header;
        if (len < 126) {
          header = Buffer.alloc(6);
          header[0] = 0x81;
          header[1] = 0x80 | len;
          mask.copy(header, 2);
        } else if (len < 65536) {
          header = Buffer.alloc(8);
          header[0] = 0x81;
          header[1] = 0x80 | 126;
          header.writeUInt16BE(len, 2);
          mask.copy(header, 4);
        } else {
          header = Buffer.alloc(14);
          header[0] = 0x81;
          header[1] = 0x80 | 127;
          header.writeBigUInt64BE(BigInt(len), 2);
          mask.copy(header, 10);
        }
        const masked = Buffer.alloc(len);
        for (let i = 0; i < len; i += 1) masked[i] = payload[i] ^ mask[i & 3];
        sock.write(Buffer.concat([header, masked]));
      },
      close() {
        try { sock.destroy(); } catch {}
      },
    };

    sock.once('connect', () => {
      const req = [
        `GET ${u.pathname}${u.search} HTTP/1.1`,
        `Host: ${u.host}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Key: ${key}`,
        'Sec-WebSocket-Version: 13',
        '',
        '',
      ].join('\r\n');
      sock.write(req);
    });

    sock.on('error', (err) => {
      if (!upgraded) reject(err);
      else for (const fn of listeners.error) fn(err);
    });

    sock.on('close', () => {
      for (const fn of listeners.close) fn({});
    });

    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!upgraded) {
        const sep = buf.indexOf('\r\n\r\n');
        if (sep === -1) return;
        const head = buf.slice(0, sep).toString('utf8');
        buf = buf.slice(sep + 4);
        if (!/^HTTP\/1\.1 101 /i.test(head)) {
          sock.destroy();
          reject(new Error(`CDP WebSocket handshake failed: ${head.split('\r\n')[0]}`));
          return;
        }
        const acceptMatch = head.match(/^Sec-WebSocket-Accept:\s*([^\r\n]+)/im);
        if (!acceptMatch || acceptMatch[1].trim() !== expectedAccept) {
          sock.destroy();
          reject(new Error('CDP WebSocket handshake failed: invalid Sec-WebSocket-Accept'));
          return;
        }
        upgraded = true;
        resolve(api);
      }

      while (buf.length >= 2) {
        const fin = (buf[0] & 0x80) !== 0;
        const opcode = buf[0] & 0x0f;
        const masked = (buf[1] & 0x80) !== 0;
        let len = buf[1] & 0x7f;
        let off = 2;
        if (len === 126) {
          if (buf.length < 4) return;
          len = buf.readUInt16BE(2);
          off = 4;
        } else if (len === 127) {
          if (buf.length < 10) return;
          len = Number(buf.readBigUInt64BE(2));
          off = 10;
        }
        const maskLen = masked ? 4 : 0;
        if (buf.length < off + maskLen + len) return;
        let payload = buf.slice(off + maskLen, off + maskLen + len);
        if (masked) {
          const m = buf.slice(off, off + 4);
          payload = Buffer.from(payload);
          for (let i = 0; i < payload.length; i += 1) payload[i] ^= m[i & 3];
        }
        buf = buf.slice(off + maskLen + len);
        if (opcode === 0x01) {
          if (fin) {
            const text = payload.toString('utf8');
            for (const fn of listeners.message) fn({ data: text });
          } else {
            fragActive = true;
            fragChunks = [payload];
          }
        } else if (opcode === 0x00 && fragActive) {
          fragChunks.push(payload);
          if (fin) {
            const text = Buffer.concat(fragChunks).toString('utf8');
            fragActive = false;
            fragChunks = [];
            for (const fn of listeners.message) fn({ data: text });
          }
        } else if (opcode === 0x08) {
          sock.destroy();
        }
      }
    });
  });
}

export class ZeroDepCdpSession {
  constructor(binaryPath, { allowedOrigins = [] } = {}) {
    this.binaryPath = binaryPath;
    this.allowedOrigins = new Set(allowedOrigins.filter(Boolean));
    this.userDataDir = null;
    this.proc = null;
    this.ws = null;
    this.msgId = 0;
    this.pending = new Map();
    this.eventListeners = new Map();
    this.blockedUrl = '';
    this.lastDocHttpStatus = 0;
    this.lastDocLoadError = '';
  }

  on(method, fn) {
    if (!this.eventListeners.has(method)) this.eventListeners.set(method, new Set());
    this.eventListeners.get(method).add(fn);
    return () => this.eventListeners.get(method)?.delete(fn);
  }

  async launch() {
    this.userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thinrule-lite-cdp-'));
    const { args: launchArgs, env: launchEnv } = buildChromeLaunchConfig({
      binaryPath: this.binaryPath,
      userDataDir: this.userDataDir,
      platform: process.platform,
      env: process.env,
    });

    this.proc = spawn(this.binaryPath, launchArgs, {
      stdio: ['ignore', 'ignore', 'pipe'],
      env: launchEnv,
    });
    const cdpPort = await new Promise((resolve, reject) => {
      let stderrBuf = '';
      const timer = setTimeout(() => reject(new Error('Chromium DevTools startup timed out')), 10000);
      this.proc.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      this.proc.stderr.on('data', (chunk) => {
        stderrBuf += chunk.toString('utf8');
        const m = stderrBuf.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
        if (m) {
          clearTimeout(timer);
          resolve(Number(m[1]));
        }
      });
      this.proc.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Chromium exited early (${code}): ${stderrBuf.slice(0, 240)}`));
      });
    });

    let targetWsUrl = '';
    const deadline = Date.now() + 8000;
    while (!targetWsUrl && Date.now() < deadline) {
      try {
        const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
        if (res.ok) {
          const list = await res.json();
          const page = Array.isArray(list) ? list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) : null;
          if (page) targetWsUrl = page.webSocketDebuggerUrl;
        }
      } catch {
        /* retry */
      }
      if (!targetWsUrl) await sleep(60);
    }
    if (!targetWsUrl) throw new Error('Could not discover Chromium CDP page WebSocket target');

    if (typeof globalThis.WebSocket === 'function') {
      this.ws = new globalThis.WebSocket(targetWsUrl);
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('CDP WebSocket open timed out')), 8000);
        this.ws.addEventListener('open', () => {
          clearTimeout(timer);
          resolve();
        }, { once: true });
        this.ws.addEventListener('error', (e) => {
          clearTimeout(timer);
          reject(new Error(e?.message || 'CDP WebSocket error'));
        }, { once: true });
      });
    } else {
      this.ws = await openMinimalLoopbackWebSocket(targetWsUrl);
    }

    this.ws.addEventListener('message', (ev) => {
      try {
        const parsed = JSON.parse(String(ev.data || ''));
        if (parsed && parsed.id && this.pending.has(parsed.id)) {
          const entry = this.pending.get(parsed.id);
          this.pending.delete(parsed.id);
          clearTimeout(entry.timer);
          if (parsed.error) entry.reject(new Error(parsed.error.message || 'CDP command failed'));
          else entry.resolve(parsed.result || {});
        } else if (parsed && parsed.method) {
          const set = this.eventListeners.get(parsed.method);
          if (set) {
            for (const fn of set) {
              try { fn(parsed.params || {}); } catch {}
            }
          }
        }
      } catch {
        /* ignore malformed frame */
      }
    });

    await this.send('Page.enable');
    await this.send('Runtime.enable');
    await this.send('Network.enable');

    this.on('Network.responseReceived', (p) => {
      if (p?.type === 'Document' && Number.isFinite(Number(p?.response?.status))) {
        this.lastDocHttpStatus = Number(p.response.status);
      }
    });
    this.on('Network.loadingFailed', (p) => {
      if (p?.type === 'Document' && p?.errorText) {
        this.lastDocLoadError = String(p.errorText);
      }
    });

    if (this.allowedOrigins.size > 0) {
      await this.send('Fetch.enable', {
        patterns: [{ urlPattern: '*', requestStage: 'Request' }],
      });
      this.on('Fetch.requestPaused', (params) => {
        const reqUrl = String(params?.request?.url || '');
        const resourceType = String(params?.resourceType || '');
        const allowed =
          resourceType === 'Document'
            ? isAllowedDocumentOrigin(reqUrl, this.allowedOrigins)
            : isAllowedSubresourceUrl(reqUrl, this.allowedOrigins);
        if (!allowed) {
          if (resourceType === 'Document') {
            this.blockedUrl = reqUrl;
          }
          this.send('Fetch.failRequest', {
            requestId: params.requestId,
            errorReason: 'BlockedByClient',
          }).catch(() => {});
          return;
        }
        this.send('Fetch.continueRequest', { requestId: params.requestId }).catch(() => {});
      });
    }
  }

  send(method, params = {}, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const id = ++this.msgId;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP ${method} timed out`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression, timeoutMs = 15000) {
    const res = await this.send(
      'Runtime.evaluate',
      { expression, returnByValue: true, awaitPromise: true },
      timeoutMs
    );
    if (res && res.exceptionDetails) {
      const msg = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Page evaluation error';
      throw new Error(msg);
    }
    return res && res.result ? res.result.value : null;
  }

  async setViewport(width, height, deviceScaleFactor = 2) {
    const dpr = Math.max(1, Math.min(2, Number(deviceScaleFactor) || 2));
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: dpr,
      mobile: width <= 500,
    });
  }

  async navigateAndWait(url, waitMs = 450) {
    let loaded = false;
    this.blockedUrl = '';
    this.lastDocHttpStatus = 0;
    this.lastDocLoadError = '';

    const offLoad = this.on('Page.loadEventFired', () => { loaded = true; });

    try {
      const navRes = await this.send('Page.navigate', { url }, 30000);
      if (navRes?.errorText) {
        return {
          ok: false,
          reason: this.blockedUrl
            ? `Navigation blocked by origin allowlist (${this.blockedUrl})`
            : String(navRes.errorText),
        };
      }
      const t0 = Date.now();
      let readyComplete = false;
      while (!loaded && Date.now() - t0 < 10000) {
        if (this.lastDocLoadError || this.blockedUrl) break;
        await sleep(60);
        if (Date.now() - t0 > 1500) {
          const rs = await this.evaluate('document.readyState', 2000).catch(() => '');
          if (rs === 'complete') {
            readyComplete = true;
            break;
          }
        }
      }
      if (!loaded && !readyComplete && !this.lastDocLoadError && !this.blockedUrl) {
        return { ok: false, reason: 'Page load timed out before readyState=complete' };
      }
      await sleep(waitMs);
      if (this.blockedUrl) {
        return { ok: false, reason: `Navigation blocked by origin allowlist (${this.blockedUrl})` };
      }
      if (this.lastDocLoadError) {
        return { ok: false, reason: this.lastDocLoadError };
      }
      if (this.lastDocHttpStatus >= 400) {
        return { ok: false, reason: `HTTP ${this.lastDocHttpStatus}` };
      }
      let finalHref = '';
      try {
        finalHref = String((await this.evaluate('window.location.href', 2000)) || '').trim();
      } catch {
        finalHref = '';
      }
      if (!finalHref) {
        return { ok: false, reason: 'Could not verify final document origin' };
      }
      if (this.allowedOrigins.size > 0 && !isAllowedDocumentOrigin(finalHref, this.allowedOrigins)) {
        return { ok: false, reason: `Final document origin is outside allowlist (${finalHref})` };
      }
      return { ok: true, httpStatus: this.lastDocHttpStatus || 200, finalHref };
    } finally {
      offLoad();
    }
  }

  async close() {
    for (const [, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(new Error('CDP session closed'));
    }
    this.pending.clear();
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    if (this.proc) {
      try { this.proc.kill('SIGTERM'); } catch {}
      this.proc = null;
    }
    if (this.userDataDir) {
      try { fs.rmSync(this.userDataDir, { recursive: true, force: true }); } catch {}
      this.userDataDir = null;
    }
  }
}

export function buildLiteCheckRunner() {
  return `(() => {
    const findings = [];
    const vw = document.documentElement.clientWidth || window.innerWidth || 0;

    function shortSelector(el) {
      if (!el || !el.tagName) return 'document';
      const tag = el.tagName.toLowerCase();
      if (el.id) return tag + '#' + el.id.slice(0, 36);
      const cls = typeof el.className === 'string'
        ? el.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2).join('.')
        : '';
      return cls ? tag + '.' + cls.slice(0, 48) : tag;
    }

    function isVisible(el) {
      if (!el) return false;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    }

    function getVisualLines(el) {
      const range = document.createRange();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const lineMap = [];
      let node;
      while ((node = walker.nextNode())) {
        const text = String(node.nodeValue || '');
        if (!text.trim()) continue;
        const re = /\\S+/g;
        let m;
        while ((m = re.exec(text))) {
          range.setStart(node, m.index);
          range.setEnd(node, m.index + m[0].length);
          const rects = range.getClientRects();
          if (!rects || rects.length === 0) continue;
          const top = Math.round(rects[0].top);
          let bucket = lineMap.find((b) => Math.abs(b.top - top) <= 5);
          if (!bucket) {
            bucket = { top, words: [] };
            lineMap.push(bucket);
          }
          bucket.words.push(m[0]);
        }
      }
      lineMap.sort((a, b) => a.top - b.top);
      return lineMap;
    }

    // Rule 1: G01 - Document horizontal overflow
    const docScrollW = Math.max(
      document.documentElement.scrollWidth || 0,
      document.body ? document.body.scrollWidth || 0 : 0
    );
    if (vw > 0 && docScrollW > vw + 2) {
      findings.push({
        ruleId: 'G01',
        severity: 'error',
        selector: 'html',
        overflowPx: docScrollW - vw,
        message: 'Horizontal overflow detected: scrollWidth ' + docScrollW + 'px exceeds viewport ' + vw + 'px (+' + (docScrollW - vw) + 'px).',
      });
    }

    // Rule 2: G02 - Clipped or overlapped interactive controls
${buildLiteG02Snippet()}

    // Rule 3: T01 - Heading orphan / widow on final line
    const headings = Array.from(document.querySelectorAll('h1, h2, h3, [role="heading"]')).slice(0, 60);
    for (const h of headings) {
      if (!isVisible(h)) continue;
      const txt = (h.innerText || '').replace(/\\s+/g, ' ').trim();
      if (txt.length < 18) continue;
      const lines = getVisualLines(h);
      if (lines.length >= 2) {
        const lastWords = lines[lines.length - 1].words;
        const totalWords = lines.reduce((sum, l) => sum + l.words.length, 0);
        if (totalWords >= 5 && lastWords.length === 1 && lastWords[0].length <= 12) {
          findings.push({
            ruleId: 'T01',
            severity: 'warning',
            selector: shortSelector(h),
            text: txt.slice(0, 90),
            message: 'Heading orphan/widow: "' + lastWords[0] + '" sits alone on the last line of "' + txt.slice(0, 60) + '".',
          });
        }
      }
    }

    // Rule 3: T04 - Unexpected wrap on compact button / tab / nav link
    const controlEls = Array.from(document.querySelectorAll('button, [role="tab"], nav a, [role="menuitem"]')).slice(0, 120);
    for (const el of controlEls) {
      if (!isVisible(el)) continue;
      const txt = (el.innerText || '').replace(/\\s+/g, ' ').trim();
      if (!txt || txt.length > 42) continue;
      const r = el.getBoundingClientRect();
      if (r.height > 88 || r.width < 28) continue;
      const lines = getVisualLines(el);
      if (lines.length >= 2) {
        findings.push({
          ruleId: 'T04',
          severity: 'warning',
          selector: shortSelector(el),
          text: txt,
          message: 'Compact control "' + txt + '" wraps unexpectedly onto ' + lines.length + ' lines.',
        });
      }
    }

    return {
      engineVersion: ${JSON.stringify(LITE_ENGINE_VERSION)},
      href: String(window.location.href || ''),
      rulesEvaluated: ['G01', 'G02', 'T01', 'T04'],
      viewport: { width: vw, height: window.innerHeight || 0 },
      findings,
      passed: findings.length === 0,
    };
  })()`;
}

function buildBlockedLiteResult(cleanUrl, reason) {
  return {
    ok: false,
    edition: 'free',
    status: 'SCREEN_FAILED',
    blocked: true,
    passed: false,
    engineVersion: LITE_ENGINE_VERSION,
    rulesEvaluated: [...LITE_RULE_IDS],
    url: cleanUrl,
    scannedAt: new Date().toISOString(),
    error: String(reason || 'Navigation failed'),
    screenFailed: [{ url: cleanUrl, error: String(reason || 'Navigation failed') }],
    rules: LITE_RULES.map((r) => ({ ...r, status: 'BLOCKED', count: 0 })),
    summary: { total: LITE_RULES.length, passed: 0, failed: 0, blocked: LITE_RULES.length, findingsCount: 0 },
    findings: [],
  };
}

export async function runLiteChecks({
  url,
  width = 1440,
  height = 900,
  waitMs = 450,
  chromePath = '',
  allowedOrigins = null,
} = {}) {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) throw new Error('url is required for runLiteChecks');
  let parsedOrigin = '';
  try {
    const parsed = new URL(cleanUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return buildBlockedLiteResult(cleanUrl, `Unsupported protocol: ${parsed.protocol}`);
    }
    parsedOrigin = parsed.origin;
  } catch {
    return buildBlockedLiteResult(cleanUrl, `Invalid URL: ${cleanUrl}`);
  }

  const originsList =
    allowedOrigins === null || allowedOrigins === undefined
      ? [parsedOrigin]
      : Array.isArray(allowedOrigins)
        ? [...new Set(allowedOrigins.filter(Boolean))]
        : [];
  const allowedOriginSet = new Set(originsList);
  if (!isAllowedDocumentOrigin(cleanUrl, allowedOriginSet)) {
    return buildBlockedLiteResult(cleanUrl, `Target origin is outside allowlist (${parsedOrigin})`);
  }

  const bin = chromePath || findLocalChromiumBinary();
  if (!bin) {
    return buildBlockedLiteResult(cleanUrl, 'Local Chromium binary not found');
  }
  const cdp = new ZeroDepCdpSession(bin, { allowedOrigins: originsList });
  try {
    await cdp.launch();
    await cdp.setViewport(Math.max(320, Math.min(2560, Number(width) || 1440)), Math.max(320, Math.min(2400, Number(height) || 900)), 2);
    const nav = await cdp.navigateAndWait(cleanUrl, waitMs);
    if (!nav.ok) {
      return buildBlockedLiteResult(cleanUrl, nav.reason);
    }
    const result = await cdp.evaluate(buildLiteCheckRunner(), 15000);
    if (cdp.blockedUrl) {
      return buildBlockedLiteResult(cleanUrl, `Navigation blocked by origin allowlist (${cdp.blockedUrl})`);
    }
    if (cdp.lastDocLoadError) {
      return buildBlockedLiteResult(cleanUrl, cdp.lastDocLoadError);
    }
    if (cdp.lastDocHttpStatus >= 400) {
      return buildBlockedLiteResult(cleanUrl, `HTTP ${cdp.lastDocHttpStatus}`);
    }
    if (!result?.href || !isAllowedDocumentOrigin(result.href, allowedOriginSet)) {
      return buildBlockedLiteResult(cleanUrl, `Evaluated document origin is outside allowlist (${result?.href || 'unknown'})`);
    }
    const findings = Array.isArray(result?.findings)
      ? result.findings.map((f) => ({ ...f, detail: f.detail || f.message || '' }))
      : [];
    const countsByRule = new Map();
    for (const f of findings) {
      countsByRule.set(f.ruleId, (countsByRule.get(f.ruleId) || 0) + 1);
    }
    const rules = LITE_RULES.map((r) => {
      const count = countsByRule.get(r.id) || 0;
      return { ...r, status: count > 0 ? 'FAIL' : 'PASS', count };
    });
    const failedRules = rules.filter((r) => r.status === 'FAIL').length;
    const summary = {
      total: rules.length,
      passed: rules.length - failedRules,
      failed: failedRules,
      blocked: 0,
      findingsCount: findings.length,
    };
    return {
      ok: true,
      edition: 'free',
      status: failedRules > 0 ? 'FAIL' : 'PASS',
      blocked: false,
      url: cleanUrl,
      scannedAt: new Date().toISOString(),
      screenFailed: [],
      ...result,
      findings,
      rules,
      summary,
    };
  } finally {
    await cdp.close();
  }
}
