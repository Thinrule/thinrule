#!/usr/bin/env node
/* Thinrule Click Inspector (MIT License) - Zero Runtime Dependencies */
import fs from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createBridgeProxy } from './proxy.mjs';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function renderInspectorHtml({ upstreamUrl, proxyUrl, initialPath = '/' } = {}) {
  const cleanProxy = String(proxyUrl || '').replace(/\/+$/, '');
  const cleanPath = initialPath && initialPath.startsWith('/') ? initialPath : `/${initialPath || ''}`;
  const iframeSrc = `${cleanProxy}${cleanPath}`;
  const proxyOrigin = new URL(cleanProxy).origin;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Thinrule Click Inspector (MIT)</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0f1115;
      --panel: #161922;
      --panel-2: #1d2230;
      --border: #2a3142;
      --text: #eef1f7;
      --muted: #98a2b3;
      --accent: #3b82f6;
      --ok: #22c55e;
      --warn: #f59e0b;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: var(--sans);
      overflow: hidden;
    }
    .tr-shell {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
    }
    .tr-bar {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 14px;
      background: var(--panel);
      border-bottom: 1px solid var(--border);
      flex: 0 0 auto;
    }
    .tr-bar-top {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .tr-brand {
      font-weight: 700;
      font-size: 13px;
      letter-spacing: 0.01em;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .tr-badge {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 4px;
      background: var(--panel-2);
      border: 1px solid var(--border);
      color: var(--muted);
    }
    .tr-status {
      font-size: 12px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--muted);
    }
    .tr-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: var(--warn);
      display: inline-block;
    }
    .tr-dot[data-state="ready"] { background: var(--ok); }
    .tr-upstream {
      font-family: var(--mono);
      font-size: 11px;
      color: var(--muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 360px;
    }
    .tr-actions {
      margin-left: auto;
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .tr-btn {
      appearance: none;
      border: 1px solid var(--border);
      background: var(--panel-2);
      color: var(--text);
      font-size: 12px;
      font-weight: 600;
      padding: 5px 10px;
      border-radius: 6px;
      cursor: pointer;
    }
    .tr-btn:hover { border-color: #475569; }
    .tr-btn[aria-pressed="true"] {
      background: var(--accent);
      border-color: var(--accent);
      color: #ffffff;
    }
    .tr-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .tr-meta {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 8px;
      font-size: 12px;
    }
    @media (max-width: 960px) {
      .tr-meta { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .tr-field {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 6px 8px;
      min-width: 0;
    }
    .tr-label {
      display: block;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted);
      margin-bottom: 2px;
    }
    .tr-value {
      display: block;
      font-family: var(--mono);
      font-size: 12px;
      color: var(--text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .tr-stage {
      flex: 1 1 auto;
      min-height: 0;
      background: #ffffff;
    }
    #tr-app-frame {
      width: 100%;
      height: 100%;
      border: 0;
      display: block;
    }
  </style>
</head>
<body>
  <div class="tr-shell">
    <header class="tr-bar" role="region" aria-label="Thinrule Click Inspector">
      <div class="tr-bar-top">
        <span class="tr-brand">Thinrule Inspector <span class="tr-badge">MIT</span></span>
        <span class="tr-status"><span class="tr-dot" id="tr-dot"></span><span id="tr-status-text">Waiting for bridge...</span></span>
        <span class="tr-upstream" title="${escapeHtml(upstreamUrl)}">${escapeHtml(upstreamUrl)}</span>
        <div class="tr-actions">
          <button type="button" class="tr-btn" id="tr-toggle-btn" aria-pressed="true">Inspect: ON</button>
          <button type="button" class="tr-btn" id="tr-copy-btn" disabled>Copy</button>
        </div>
      </div>
      <div class="tr-meta">
        <div class="tr-field">
          <span class="tr-label">Route</span>
          <code class="tr-value" id="tr-route">${escapeHtml(cleanPath)}</code>
        </div>
        <div class="tr-field">
          <span class="tr-label">CSS Selector</span>
          <code class="tr-value" id="tr-selector">Click any element in the app...</code>
        </div>
        <div class="tr-field">
          <span class="tr-label">id / data-testid / aria-label</span>
          <code class="tr-value" id="tr-identifiers">-</code>
        </div>
        <div class="tr-field">
          <span class="tr-label">Text</span>
          <code class="tr-value" id="tr-text">-</code>
        </div>
        <div class="tr-field">
          <span class="tr-label">Size (W x H)</span>
          <code class="tr-value" id="tr-size">-</code>
        </div>
      </div>
    </header>
    <main class="tr-stage">
      <iframe id="tr-app-frame" src="${escapeHtml(iframeSrc)}" title="Thinrule Inspected Application"></iframe>
    </main>
  </div>
  <script>
    (function () {
      var PROXY_ORIGIN = ${safeJsonForScript(proxyOrigin)};
      var frame = document.getElementById('tr-app-frame');
      var dot = document.getElementById('tr-dot');
      var statusText = document.getElementById('tr-status-text');
      var toggleBtn = document.getElementById('tr-toggle-btn');
      var copyBtn = document.getElementById('tr-copy-btn');
      var routeEl = document.getElementById('tr-route');
      var selectorEl = document.getElementById('tr-selector');
      var idsEl = document.getElementById('tr-identifiers');
      var textEl = document.getElementById('tr-text');
      var sizeEl = document.getElementById('tr-size');

      var inspectEnabled = true;
      var lastSelection = null;

      function formatRoute(rawRoute, rawUrl) {
        if (rawUrl) {
          try {
            var u = new URL(rawUrl);
            return (u.pathname || '/') + (u.search || '');
          } catch (_) {}
        }
        return String(rawRoute || '/').split('#')[0] || '/';
      }

      function sendPinMode(enabled) {
        if (!frame || !frame.contentWindow) return;
        frame.contentWindow.postMessage({ type: 'thinrule:set-pin-mode', enabled: Boolean(enabled) }, PROXY_ORIGIN);
      }

      function updateToggleUi() {
        toggleBtn.setAttribute('aria-pressed', inspectEnabled ? 'true' : 'false');
        toggleBtn.textContent = inspectEnabled ? 'Inspect: ON' : 'Inspect: OFF';
      }

      toggleBtn.addEventListener('click', function () {
        inspectEnabled = !inspectEnabled;
        updateToggleUi();
        sendPinMode(inspectEnabled);
      });

      copyBtn.addEventListener('click', function () {
        if (!lastSelection) return;
        var summary = [
          'route: ' + lastSelection.route,
          'selector: ' + lastSelection.selector,
          'identifiers: ' + lastSelection.identifiers,
          'text: ' + lastSelection.text,
          'size: ' + lastSelection.size
        ].join('\\n');
        var done = function () {
          copyBtn.textContent = 'Copied!';
          setTimeout(function () { copyBtn.textContent = 'Copy'; }, 1400);
        };
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(summary).then(done).catch(function () {
            window.prompt('Copy element details:', summary);
          });
        } else {
          window.prompt('Copy element details:', summary);
        }
      });

      window.addEventListener('message', function (event) {
        if (event.origin !== PROXY_ORIGIN) return;
        var msg = event.data;
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'thinrule:ready') {
          dot.setAttribute('data-state', 'ready');
          statusText.textContent = 'Connected (' + (msg.mode || 'proxy') + ')';
          routeEl.textContent = formatRoute(msg.route, msg.url);
          sendPinMode(inspectEnabled);
          return;
        }

        if (msg.type === 'thinrule:route') {
          routeEl.textContent = formatRoute(msg.route, msg.url);
          return;
        }

        if (msg.type === 'thinrule:pin-mode-changed') {
          inspectEnabled = Boolean(msg.enabled);
          updateToggleUi();
          return;
        }

        if (msg.type === 'thinrule:pin-selected') {
          var route = formatRoute(msg.route, msg.url);
          var selector = msg.selector || msg.tagName || '-';
          var idParts = [];
          if (msg.elementId) idParts.push('id=' + msg.elementId);
          if (msg.testId) idParts.push('data-testid=' + msg.testId);
          if (msg.ariaLabel) idParts.push('aria-label=' + msg.ariaLabel);
          var identifiers = idParts.length > 0 ? idParts.join(' | ') : 'none';
          var text = msg.text || '(empty)';
          var rect = msg.rect || {};
          var size = (Number(rect.width) || 0) + ' x ' + (Number(rect.height) || 0) + ' px';

          routeEl.textContent = route;
          selectorEl.textContent = selector;
          selectorEl.title = selector;
          idsEl.textContent = identifiers;
          idsEl.title = identifiers;
          textEl.textContent = text;
          textEl.title = text;
          sizeEl.textContent = size;

          lastSelection = { route: route, selector: selector, identifiers: identifiers, text: text, size: size };
          copyBtn.disabled = false;
        }
      });
    })();
  </script>
</body>
</html>`;
}

export function createInspectorServer(options = {}) {
  const rawUrl = options.url ? String(options.url).trim() : '';
  if (!rawUrl) {
    throw new Error('createInspectorServer requires a target "url".');
  }

  const targetUrl = new URL(rawUrl);
  if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
    throw new Error(`Unsupported target protocol: ${targetUrl.protocol}`);
  }

  const host = options.host || '127.0.0.1';
  const requestedPort = options.port !== undefined ? Number(options.port) : 4198;
  const requestedProxyPort = options.proxyPort !== undefined ? Number(options.proxyPort) : 0;
  const preserveHost = Boolean(options.preserveHost);
  const vercelBypass = options.vercelBypass ? String(options.vercelBypass) : '';
  const rejectUnauthorized = options.rejectUnauthorized !== false;
  const initialPath = `${targetUrl.pathname || '/'}${targetUrl.search || ''}`;

  let shellPort = requestedPort;
  let proxyInstance = null;
  let proxyInfo = null;

  function getShellUrl() {
    const formattedHost = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
    return `http://${formattedHost}:${shellPort}`;
  }

  const server = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];

    if (reqPath === '/health') {
      const payload = Buffer.from(
        JSON.stringify({
          ok: true,
          mode: 'inspect',
          inspectorUrl: getShellUrl(),
          proxyUrl: proxyInfo ? proxyInfo.url : null,
          upstreamUrl: targetUrl.href,
          initialPath
        }),
        'utf8'
      );
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Length': payload.length
      });
      res.end(req.method === 'HEAD' ? undefined : payload);
      return;
    }

    if (reqPath === '/' || reqPath === '/index.html') {
      if (!proxyInfo) {
        res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Inspector proxy is starting...\n');
        return;
      }
      const html = renderInspectorHtml({
        upstreamUrl: targetUrl.href,
        proxyUrl: proxyInfo.url,
        initialPath
      });
      const buf = Buffer.from(html, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Length': buf.length
      });
      res.end(req.method === 'HEAD' ? undefined : buf);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found\n');
  });

  async function start() {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(requestedPort, host, () => {
        server.off('error', reject);
        const addr = server.address();
        shellPort = typeof addr === 'object' && addr ? addr.port : requestedPort;
        resolve();
      });
    });

    const inspectorUrl = getShellUrl();
    try {
      proxyInstance = createBridgeProxy({
        upstream: targetUrl.origin,
        host,
        port: requestedProxyPort,
        boardOrigin: inspectorUrl,
        preserveHost,
        vercelBypass,
        rejectUnauthorized
      });
      proxyInfo = await proxyInstance.start();
    } catch (err) {
      await close();
      throw err;
    }

    return {
      host,
      port: shellPort,
      url: inspectorUrl,
      proxyUrl: proxyInfo.url,
      proxyPort: proxyInfo.port,
      upstreamUrl: targetUrl.href,
      initialPath
    };
  }

  async function close() {
    if (proxyInstance) {
      const p = proxyInstance;
      proxyInstance = null;
      await p.close().catch(() => {});
    }
    if (server.listening) {
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }
      await new Promise((resolve) => server.close(() => resolve()));
    }
  }

  return {
    server,
    start,
    close,
    stop: close
  };
}

export function parseInspectArgs(argv = []) {
  const opts = {
    url: '',
    port: 4198,
    proxyPort: 0,
    host: '127.0.0.1',
    preserveHost: false,
    vercelBypass: '',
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
    } else if (arg === '--port' && argv[i + 1]) {
      opts.port = Number(argv[++i]);
    } else if (arg.startsWith('--port=')) {
      opts.port = Number(arg.slice('--port='.length));
    } else if (arg === '--proxy-port' && argv[i + 1]) {
      opts.proxyPort = Number(argv[++i]);
    } else if (arg.startsWith('--proxy-port=')) {
      opts.proxyPort = Number(arg.slice('--proxy-port='.length));
    } else if (arg === '--host' && argv[i + 1]) {
      opts.host = argv[++i];
    } else if (arg.startsWith('--host=')) {
      opts.host = arg.slice('--host='.length);
    } else if (arg === '--preserve-host') {
      opts.preserveHost = true;
    } else if (arg === '--vercel-bypass' && argv[i + 1]) {
      opts.vercelBypass = argv[++i];
    } else if (arg.startsWith('--vercel-bypass=')) {
      opts.vercelBypass = arg.slice('--vercel-bypass='.length);
    } else if (!arg.startsWith('-') && !opts.url) {
      opts.url = arg;
    }
  }

  return opts;
}

export function formatInspectHelp() {
  return [
    'Usage: thinrule inspect --url <targetUrl> [options]',
    '',
    'Options:',
    '  --url <url>               Running app URL to inspect (e.g. http://127.0.0.1:5173)',
    '  --port <number>           Inspector shell port (default: 4198)',
    '  --proxy-port <number>     Isolated bridge proxy port (default: 0 / auto)',
    '  --host <address>          Bind address (default: 127.0.0.1)',
    '  --preserve-host           Keep incoming Host header instead of upstream Host',
    '  --vercel-bypass <secret>  Send x-vercel-protection-bypass header upstream',
    '  --help                    Show this message'
  ].join('\n');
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
  const opts = parseInspectArgs(process.argv.slice(2));
  if (opts.help || !opts.url) {
    console.log(formatInspectHelp());
    process.exit(opts.help ? 0 : 1);
  }

  const inspector = createInspectorServer(opts);
  inspector
    .start()
    .then((info) => {
      console.log(`Thinrule Click Inspector (MIT)`);
      console.log(`  Inspector: ${info.url}`);
      console.log(`  Proxy:     ${info.proxyUrl} -> ${info.upstreamUrl}`);
      console.log(`  Tip:       Click any element in the frame to inspect route, selector, identifiers, text, and size.`);
      const shutdown = async () => {
        await inspector.close();
        process.exit(0);
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error(`[thinrule-inspect] failed to start: ${err.message}`);
      process.exit(1);
    });
}
