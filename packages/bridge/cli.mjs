#!/usr/bin/env node
/* Thinrule Bridge CLI Router (MIT License) - Zero Runtime Dependencies */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatDoctorIssueMarkdown,
  formatDoctorSummary,
  parseDoctorArgs,
  redactDeep,
  redactSecrets,
  runDoctor
} from './doctor.mjs';
import {
  createInspectorServer,
  formatInspectHelp,
  parseInspectArgs
} from './inspect.mjs';
import {
  LITE_ENGINE_VERSION,
  LITE_RULES,
  runLiteChecks,
} from './checks-lite.mjs';
import { runBridgeMcpCli } from './mcp.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FULL_CHECKS_PATH = path.resolve(__dirname, './checks.mjs');
const FULL_CHECKS = fs.existsSync(FULL_CHECKS_PATH) ? await import('./checks.mjs') : null;
const DEFAULT_VIEWPORTS = FULL_CHECKS?.DEFAULT_VIEWPORTS || [
  { label: '390px', width: 390, height: 844 },
  { label: '1440px', width: 1440, height: 900 },
];
const ENGINE_VERSION = FULL_CHECKS?.ENGINE_VERSION || LITE_ENGINE_VERSION;
const compareRuns = FULL_CHECKS?.compareRuns || (() => null);
const formatAgentHandoffMarkdown = FULL_CHECKS?.formatAgentHandoffMarkdown || (() => '');
const loadLatestRun = FULL_CHECKS?.loadLatestRun || (() => null);
const loadRunById = FULL_CHECKS?.loadRunById || (() => null);
const parseViewportSpec =
  FULL_CHECKS?.parseViewportSpec ||
  ((raw) =>
    String(raw || '')
      .split(',')
      .map((s) => Number(s.replace(/px$/i, '').trim()))
      .filter((n) => Number.isFinite(n) && n >= 320 && n <= 3840)
      .map((w) => ({ label: `${Math.round(w)}px`, width: Math.round(w), height: w <= 500 ? 844 : 900 })));
const runChecks = FULL_CHECKS?.runChecks || null;
const BRIDGE_PKG_PATH = path.resolve(__dirname, './package.json');

function readBridgeVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(BRIDGE_PKG_PATH, 'utf8'));
    return String(pkg.version || '0.2.0');
  } catch {
    return '0.2.0';
  }
}

export function formatBridgeHelp() {
  return [
    `thinrule-bridge v${readBridgeVersion()} (MIT) - Free pre-purchase compatibility doctor, DOM click-inspector & read-only local MCP`,
    '',
    'Usage:',
    '  thinrule-bridge mcp [--url http://localhost:3000] [--dir <dir>] [--http --port 4199]',
    '  thinrule-bridge doctor --url <url> [--json] [--issue] [--skip-playwright]',
    '  thinrule-bridge checks --url <url> [--routes ...] [--verify] [--handoff] [--json]',
    '  thinrule-bridge inspect --url <url> [--port 4198] [--proxy-port 0]',
    '',
    'Flags:',
    '  --help, -h       Show help',
    '  --version, -v    Show version'
  ].join('\n');
}

export function formatChecksHelp() {
  if (!FULL_CHECKS) {
    return [
      `thinrule-bridge checks v${ENGINE_VERSION} - Thinrule Free Lite Checks over local Chromium CDP (G01 Overflow, G02 Clipped Controls, T01 Heading Orphan, T04 Wrapped Button/Tab/Nav)`,
      '',
      'Usage:',
      '  thinrule-bridge checks --url <baseUrl> [options]',
      '',
      'Options:',
      '  --url <url>                 Target local URL (required)',
      '  --routes <path>             Route path to inspect (default: /)',
      '  --viewports <width>         Viewport width (default: 1440)',
      '  --json                      Print structured JSON',
      '  --help, -h                  Show this help',
      '  --version, -v               Show engine version'
    ].join('\n');
  }
  return [
    `thinrule-bridge checks v${ENGINE_VERSION} - Deterministic binary UI checks over local Chromium CDP (0 LLM, 0 npm runtime deps)`,
    '',
    'Usage:',
    '  thinrule-bridge checks --url <baseUrl> [options]',
    '',
    'Options:',
    '  --url <url>                 Target local or preview base URL (required)',
    '  --routes <list>             Comma-separated route paths (default: /)',
    '  --viewports <widths>        Comma-separated widths, WxH, or display presets: 13, 14, 16, 27 (default: 390,768,1280,1440)',
    '  --out <dir>                 Storage directory for latest.json, runs/, evidence/ (default: .thinrule/checks)',
    '  --no-save                   Do not persist run artifacts to disk',
    '  --verify                    Compare this run against previous latest.json (machine-verified re-burn)',
    '  --baseline <runId|file>     Compare against a specific run ID in <out>/runs/ or JSON file path',
    '  --no-a11y                   Skip separate WCAG 2.2 AA (axe-core) bucket',
    '  --no-typography             Skip Typography & Line-Break Geometry (T01-T05) bucket',
    '  --no-craft                  Skip Craft advisory (C01-C06) bucket',
    '  --strict-typography         Fail exit code when T01-T05 typography findings exist',
    '  --include-a11y-handoff      Include separate Accessibility bucket in --handoff Markdown',
    '  --include-craft-handoff     Include advisory Craft bucket in --handoff Markdown',
    '  --no-evidence               Skip highlighted PNG evidence capture',
    '  --init-local-storage <kv>   Comma-separated key=value pairs seeded into localStorage before load',
    '  --target-name <name>        Human-readable app name in reports',
    '  --handoff                   Print compact Markdown instructions for a coding agent',
    '  --json                      Print structured JSON ({ run, diff })',
    '  --help, -h                  Show this help',
    '  --version, -v               Show engine version'
  ].join('\n');
}

export function parseChecksArgs(argv = []) {
  const opts = {
    url: '',
    routes: [{ id: 'home', path: '/' }],
    viewports: DEFAULT_VIEWPORTS,
    outDir: '.thinrule/checks',
    save: true,
    verify: false,
    baseline: '',
    includeA11y: true,
    includeTypography: true,
    includeCraft: true,
    strictTypography: false,
    includeA11yHandoff: false,
    includeCraftHandoff: false,
    captureEvidence: true,
    initLocalStorage: null,
    targetName: '',
    handoff: false,
    json: false,
    help: false,
    version: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--version' || arg === '-v') {
      opts.version = true;
    } else if (arg === '--url' && argv[i + 1]) {
      opts.url = String(argv[++i]).replace(/\/+$/, '');
    } else if (arg === '--routes' && argv[i + 1]) {
      const raw = String(argv[++i])
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (raw.length > 0) {
        opts.routes = raw.map((p, idx) => {
          const norm = p.startsWith('/') ? p : `/${p}`;
          const slug = norm
            .replace(/^\/+/, '')
            .replace(/[^a-zA-Z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
          return { id: slug || (idx === 0 ? 'home' : `route-${idx + 1}`), path: norm };
        });
      }
    } else if (arg === '--viewports' && argv[i + 1]) {
      const parsed = parseViewportSpec(argv[++i]);
      if (parsed.length > 0) opts.viewports = parsed;
    } else if ((arg === '--out' || arg === '--storage') && argv[i + 1]) {
      opts.outDir = path.resolve(String(argv[++i]));
    } else if (arg === '--no-save') {
      opts.save = false;
    } else if (arg === '--verify') {
      opts.verify = true;
    } else if (arg === '--baseline' && argv[i + 1]) {
      opts.baseline = String(argv[++i]);
      opts.verify = true;
    } else if (arg === '--no-a11y') {
      opts.includeA11y = false;
    } else if (arg === '--no-typography') {
      opts.includeTypography = false;
    } else if (arg === '--no-craft') {
      opts.includeCraft = false;
    } else if (arg === '--strict-typography') {
      opts.strictTypography = true;
    } else if (arg === '--include-a11y-handoff') {
      opts.includeA11yHandoff = true;
    } else if (arg === '--include-craft-handoff') {
      opts.includeCraftHandoff = true;
    } else if (arg === '--no-evidence') {
      opts.captureEvidence = false;
    } else if (arg === '--init-local-storage' && argv[i + 1]) {
      const pairs = String(argv[++i]).split(',').filter(Boolean);
      const obj = {};
      for (const pair of pairs) {
        const eq = pair.indexOf('=');
        if (eq > 0) obj[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
      }
      if (Object.keys(obj).length > 0) opts.initLocalStorage = obj;
    } else if (arg === '--target-name' && argv[i + 1]) {
      opts.targetName = String(argv[++i]);
    } else if (arg === '--handoff') {
      opts.handoff = true;
    } else if (arg === '--json') {
      opts.json = true;
    }
  }

  return opts;
}

export function loadBaselineRun(storageDir, baselineRef = '') {
  if (baselineRef) {
    if (fs.existsSync(baselineRef)) {
      return JSON.parse(fs.readFileSync(baselineRef, 'utf8'));
    }
    const byId = loadRunById(storageDir, baselineRef);
    if (byId) return byId;
    throw new Error(`Baseline run not found: ${baselineRef}`);
  }
  return loadLatestRun(storageDir);
}

export function formatChecksSummary(run, diff = null) {
  const lines = [];
  lines.push(`Thinrule Checks v${run.engineVersion} - ${run.targetName}`);
  lines.push(`Run ID: ${run.runId} (${(run.durationMs / 1000).toFixed(1)}s, ${run.coverage.routesMeasured}/${run.coverage.routesTotal} routes x ${run.coverage.viewports.length} widths)`);

  if (run.screenFailed.length > 0) {
    lines.push(`Core UI:        SCREEN_FAILED (${run.screenFailed.length}/${run.coverage.routesTotal} routes crashed)`);
  } else {
    lines.push(`Core UI:        ${run.core.status} (${run.core.passed} PASS / ${run.core.failed} FAIL, ${run.core.uniqueFindings} root causes)`);
  }

  if (run.typography && run.typography.status !== 'NOT_RUN') {
    lines.push(`Typography:     ${run.typography.status} (${run.typography.passed} PASS / ${run.typography.failed} FAIL, ${run.typography.uniqueFindings} items) [T01-T05]`);
  }

  if (run.craft && run.craft.status !== 'NOT_RUN') {
    lines.push(`Optical Craft:  ${run.craft.status} (${run.craft.passed} PASS / ${run.craft.failed} FAIL, ${run.craft.uniqueFindings} items) [C01-C06 advisory]`);
  }

  if (run.accessibility.status !== 'NOT_RUN') {
    lines.push(`Accessibility:  ${run.accessibility.status} (${run.accessibility.passed} PASS / ${run.accessibility.failed} FAIL, ${run.accessibility.uniqueFindings} root causes) [separate]`);
  }

  if (run.performanceTelemetry) {
    const p = run.performanceTelemetry;
    lines.push(`Performance:    TTFB ${p.ttfbMs ?? 'n/a'}ms | FCP ${p.fcpMs ?? 'n/a'}ms | LCP ${p.lcpMs ?? 'n/a'}ms | CLS ${p.cls} | JS ${p.jsTransferKb}KB | CSS ${p.cssTransferKb}KB [raw local dev]`);
  }

  if (diff && diff.hasBaseline) {
    lines.push(`Verification:   ${diff.verdict} vs ${diff.baselineRunId} (fixed=${diff.fixed.length}, stillFailing=${diff.stillFailing.length}, regressions=${diff.regressions.length})`);
  }

  if (run.core.findings.length > 0) {
    lines.push('');
    lines.push('Core UI Failures:');
    for (const f of run.core.findings) {
      lines.push(`  - [${f.ruleId}] (${f.routes.join(', ')} @ ${f.viewports.join(', ')}) ${f.detail}`);
    }
  }
  if (run.typography && run.typography.findings && run.typography.findings.length > 0) {
    lines.push('');
    lines.push('Typography & Line-Break Issues (T01-T05):');
    for (const f of run.typography.findings) {
      lines.push(`  - [${f.ruleId}] (${f.routes.join(', ')} @ ${f.viewports.join(', ')}) ${f.detail}`);
    }
  }
  if (run.craft && run.craft.findings && run.craft.findings.length > 0) {
    lines.push('');
    lines.push('Craft advisory (C01-C06):');
    for (const f of run.craft.findings) {
      lines.push(`  - [${f.ruleId}] (${f.routes.join(', ')} @ ${f.viewports.join(', ')}) ${f.detail}`);
    }
  }
  return lines.join('\n');
}

export async function runChecksCli(argv = []) {
  const opts = parseChecksArgs(argv);
  if (opts.help) {
    console.log(formatChecksHelp());
    return 0;
  }
  if (opts.version) {
    console.log(ENGINE_VERSION);
    return 0;
  }
  if (!opts.url) {
    console.error('[thinrule-bridge] Missing required --url <baseUrl>\n');
    console.log(formatChecksHelp());
    return 1;
  }

  if (!runChecks) {
    const vp = opts.viewports[0] || { width: 1440, height: 900 };
    const firstRoute = opts.routes[0];
    const routePath = typeof firstRoute === 'string' ? firstRoute : String(firstRoute?.path || '/');
    const targetUrl = new URL(routePath, `${opts.url.replace(/\/+$/, '')}/`).href;
    const lite = await runLiteChecks({ url: targetUrl, width: vp.width, height: vp.height });
    if (opts.json) {
      console.log(JSON.stringify(lite, null, 2));
    } else {
      console.log(`Thinrule Checks Lite v${lite.engineVersion} (${LITE_RULES.map((r) => r.id).join(', ')}) - ${targetUrl}`);
      const statusLabel = lite.status || (lite.ok && lite.passed ? 'PASS' : 'FAIL');
      console.log(`Status: ${statusLabel} (${(lite.findings || []).length} finding(s))${lite.error ? ` - ${lite.error}` : ''}`);
      for (const f of lite.findings || []) {
        console.log(`  - [${f.ruleId}] ${f.selector}: ${f.message}`);
      }
    }
    return lite.ok && lite.passed ? 0 : 1;
  }

  const storageDir = opts.save ? path.resolve(opts.outDir) : null;
  const baselineRun = opts.verify ? loadBaselineRun(storageDir || path.resolve(opts.outDir), opts.baseline) : null;

  const run = await runChecks({
    baseUrl: opts.url,
    routes: opts.routes,
    viewports: opts.viewports,
    storageDir,
    includeA11y: opts.includeA11y,
    includeTypography: opts.includeTypography,
    includeCraft: opts.includeCraft,
    captureEvidence: opts.captureEvidence,
    initLocalStorage: opts.initLocalStorage,
    targetName: opts.targetName || opts.url
  });

  const diff = opts.verify ? compareRuns(baselineRun, run) : null;

  if (opts.json) {
    console.log(JSON.stringify({ run, diff }, null, 2));
  } else if (opts.handoff) {
    console.log(formatAgentHandoffMarkdown(run, diff, { includeA11y: opts.includeA11yHandoff, includeCraft: opts.includeCraftHandoff }));
  } else {
    console.log(formatChecksSummary(run, diff));
  }

  if (run.screenFailed.length > 0 || diff?.verdict === 'BLOCKED') return 2;
  if (diff) return diff.verdict === 'PASS' ? 0 : 1;
  if (run.core.status !== 'PASS') return 1;
  if (opts.strictTypography && run.typography && run.typography.status === 'FAIL') return 1;
  return 0;
}

export async function runBridgeCli(argv = process.argv.slice(2)) {
  const args = [...argv];
  if (args.length === 0 || args[0] === '--help' || args[0] === '-h' || args[0] === 'help') {
    console.log(formatBridgeHelp());
    return 0;
  }

  if (args[0] === '--version' || args[0] === '-v') {
    console.log(readBridgeVersion());
    return 0;
  }

  const command = args[0];
  const rest = args.slice(1);

  if (command === 'doctor') {
    const opts = parseDoctorArgs(rest);
    if (opts.help || !opts.url) {
      console.log(
        [
          'Usage: thinrule-bridge doctor --url <targetUrl> [options]',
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
      return opts.help ? 0 : 1;
    }
    const extraSecrets = opts.vercelBypass ? [opts.vercelBypass] : [];
    const report = await runDoctor(opts);
    if (opts.json) {
      console.log(JSON.stringify(redactDeep(report, extraSecrets), null, 2));
    } else if (opts.issue) {
      console.log(formatDoctorIssueMarkdown(report, extraSecrets));
    } else {
      console.log(formatDoctorSummary(report, extraSecrets));
    }
    return report.verdict === 'INCOMPATIBLE' && !opts.issue && !opts.json ? 1 : 0;
  }

  if (command === 'mcp') {
    return runBridgeMcpCli(rest);
  }

  if (command === 'checks') {
    return runChecksCli(rest);
  }

  if (command === 'inspect') {
    const opts = parseInspectArgs(rest);
    if (opts.help || !opts.url) {
      console.log(formatInspectHelp());
      return opts.help ? 0 : 1;
    }
    const inspector = createInspectorServer(opts);
    const info = await inspector.start();
    console.log('Thinrule Click Inspector (MIT)');
    console.log(`  Inspector: ${info.url}`);
    console.log(`  Proxy:     ${info.proxyUrl} -> ${info.upstreamUrl}`);
    console.log('  Tip:       Click any element in the frame to inspect route, selector, identifiers, text, and size.');
    await new Promise((resolve) => {
      const shutdown = async () => {
        await inspector.close();
        resolve();
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    });
    return 0;
  }

  console.error(`[thinrule-bridge] Unknown command: ${command}\n`);
  console.log(formatBridgeHelp());
  return 1;
}

function isDirectExecution(metaUrl) {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(metaUrl));
  } catch {
    return false;
  }
}

if (isDirectExecution(import.meta.url)) {
  runBridgeCli(process.argv.slice(2))
    .then((code) => {
      process.exit(code);
    })
    .catch((err) => {
      console.error(`[thinrule-bridge] ${redactSecrets(err.message || String(err))}`);
      process.exit(1);
    });
}
