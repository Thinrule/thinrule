#!/usr/bin/env node
/* Thinrule Bridge Read-Only MCP Server (MIT License) - Pure Node.js >= 20, Zero Runtime Dependencies.
 *
 * Strictly read-only local diagnostic slice for coding agents (Claude Code, Cursor, Codex, Windsurf):
 *   1. thinrule_doctor       - Local compatibility check (reachability, proxy/CSP/XFO, WS/HMR, CSS audit)
 *   2. thinrule_quick_checks - Free 5-rule / 1-route / 2-viewport 0-LLM check slice (0 disk writes)
 *   3. thinrule_audit_fit    - Read-only repo scan for an honest Skip / Free ($0) / Pro ($58) / Team ($199) verdict
 *
 * Hard MIT boundary: zero commercial imports, zero board/pin/map/variant tools, zero writes to disk.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  findLocalChromiumBinary,
  redactDeep,
  redactSecrets,
  runDoctor
} from './doctor.mjs';
import {
  LITE_RULES,
  runLiteChecks,
} from './checks-lite.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FULL_CHECKS_PATH = path.resolve(__dirname, './checks.mjs');
const FULL_CHECKS = fs.existsSync(FULL_CHECKS_PATH) ? await import('./checks.mjs') : null;
const CORE_UI_RULES = FULL_CHECKS?.CORE_UI_RULES || LITE_RULES.filter((r) => r.id.startsWith('G'));
const TYPOGRAPHY_RULES = FULL_CHECKS?.TYPOGRAPHY_RULES || LITE_RULES.filter((r) => r.id.startsWith('T'));
const runChecks =
  FULL_CHECKS?.runChecks ||
  (async ({ baseUrl, routes = ['/'], viewports = QUICK_CHECK_VIEWPORTS, binaryPath = '' }) => {
    const firstRoute = routes[0];
    const routePath = typeof firstRoute === 'string' ? firstRoute : String(firstRoute?.path || '/');
    const baseOrigin = new URL(String(baseUrl || '')).origin;
    const findings = [];
    const screenFailed = [];
    for (const vp of viewports) {
      const targetUrl = new URL(routePath, `${String(baseUrl || '').replace(/\/+$/, '')}/`).href;
      if (new URL(targetUrl).origin !== baseOrigin) {
        screenFailed.push({
          route: routePath,
          viewport: vp.label,
          error: `Route origin mismatch (${targetUrl})`,
        });
        continue;
      }
      const res = await runLiteChecks({
        url: targetUrl,
        width: vp.width,
        height: vp.height,
        chromePath: binaryPath,
        allowedOrigins: [baseOrigin],
      });
      if (!res.ok || res.status === 'SCREEN_FAILED' || (Array.isArray(res.screenFailed) && res.screenFailed.length > 0)) {
        screenFailed.push({
          route: routePath,
          viewport: vp.label,
          error: res.error || res.screenFailed?.[0]?.error || 'Navigation failed',
        });
        continue;
      }
      for (const f of res.findings || []) {
        findings.push({ ruleId: f.ruleId, routes: [routePath], viewports: [vp.label], detail: f.detail || f.message, selector: f.selector });
      }
    }
    const coreF = findings.filter((f) => f.ruleId.startsWith('G'));
    const typoF = findings.filter((f) => f.ruleId.startsWith('T'));
    return {
      screenFailed,
      core: { status: screenFailed.length ? 'BLOCKED' : coreF.length ? 'FAIL' : 'PASS', findings: coreF },
      typography: { status: screenFailed.length ? 'BLOCKED' : typoF.length ? 'FAIL' : 'PASS', findings: typoF },
    };
  });
const BRIDGE_PKG_PATH = path.resolve(__dirname, './package.json');

export const SUPPORTED_MCP_PROTOCOL_VERSIONS = Object.freeze([
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05'
]);
export const DEFAULT_MCP_PROTOCOL_VERSION = '2025-03-26';

export const QUICK_CHECK_RULE_IDS = FULL_CHECKS
  ? Object.freeze(['G01', 'G02', 'D03', 'T04', 'G06'])
  : Object.freeze(['G01', 'G02', 'T01', 'T04']);
export const QUICK_CHECK_VIEWPORTS = Object.freeze([
  Object.freeze({ id: 'mobile', label: '390x844', width: 390, height: 844 }),
  Object.freeze({ id: 'desktop', label: '1440x900', width: 1440, height: 900 })
]);

export const THINRULE_LLMS_FULL_URL = 'https://thinrule.com/llms-full.txt';
export const THINRULE_PRICING_URL = 'https://thinrule.com/#pricing';
export const UPGRADE_BOUNDARY_LINE =
  'Thinrule Pro ($58 one-time, 1 year updates, perpetual offline; Team 5 seats $199 one-time, https://thinrule.com) runs all 33 deterministic checks across 7 physical displays + 2D screen & Storybook map, batched DOM pins, live A/B swipe, Inline Edit (E), and git taste rules.';

const QUICK_SLICE_SUMMARY = FULL_CHECKS
  ? '5-rule (G01, G02, D03, T04, G06)'
  : '4-rule (G01, G02, T01, T04)';

export const BRIDGE_MCP_INSTRUCTIONS = [
  'Connected to @thinrule/bridge (MIT, read-only local MCP server, zero disk writes).',
  'Use thinrule_doctor to test a local dev server for proxy/CSP/XFO/IPv4-IPv6/HMR compatibility and CSS token health.',
  `Use thinrule_quick_checks to run the free ${QUICK_SLICE_SUMMARY} check slice on 1 local route across mobile (390x844) and desktop (1440x900).`,
  'Use thinrule_audit_fit to inspect the local repository and give an honest Skip / Thinrule Free ($0) / Thinrule Pro ($58 one-time, 1 year updates) / Team ($199, 5 seats) recommendation alongside https://thinrule.com/llms-full.txt.'
].join('\n');

const MAX_HTTP_BODY_BYTES = 256 * 1024;
const DEFAULT_HTTP_HOST = '127.0.0.1';
const DEFAULT_HTTP_PORT = 4199;

const IGNORED_SCAN_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  '.nuxt',
  '.svelte-kit',
  '.output',
  '.turbo',
  '.cache',
  '.thinrule',
  'dist',
  'build',
  'out',
  'coverage',
  'vendor'
]);

export const BRIDGE_MCP_TOOLS = Object.freeze([
  Object.freeze({
    name: 'thinrule_doctor',
    description:
      'Read-only local compatibility check against a running dev server (loopback only by default): HTTP/IPv4-IPv6 reachability, CSP/X-Frame-Options proxy headers, WebSocket/HMR probe, and CSS token / unbound hardcode style audit. Writes zero files to disk.',
    annotations: Object.freeze({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    }),
    inputSchema: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'Local dev server URL (e.g. http://localhost:3000). Optional if --url was passed when starting the MCP server.'
        },
        timeout_ms: {
          type: 'number',
          minimum: 1000,
          maximum: 30000,
          description: 'Request timeout in milliseconds (default: 10000).'
        }
      },
      additionalProperties: false
    }
  }),
  Object.freeze({
    name: 'thinrule_quick_checks',
    description: FULL_CHECKS
      ? 'Free read-only MIT UI check slice: runs 5 core 0-LLM rules (G01 horizontal overflow, G02 clipped/colliding controls, D03 broken visible images, T04 wrapped compact buttons/tabs/nav, G06 broken unreadable contrast) on 1 local route across 2 viewports (390x844 mobile and 1440x900 desktop) via local Chromium CDP. Writes zero files to disk.'
      : 'Free read-only MIT UI check slice: runs 4 core 0-LLM rules (G01 horizontal overflow, G02 clipped/overlapped controls, T01 heading orphan/widow, T04 wrapped compact buttons/tabs/nav) on 1 local route across 2 viewports (390x844 mobile and 1440x900 desktop) via local Chromium CDP. Writes zero files to disk.',
    annotations: Object.freeze({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    }),
    inputSchema: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'Local dev server base URL (e.g. http://localhost:3000). Optional if --url was passed when starting the MCP server.'
        },
        route: {
          type: 'string',
          description: 'Single route path to check (default: "/"). Strictly capped to 1 route.'
        }
      },
      additionalProperties: false
    }
  }),
  Object.freeze({
    name: 'thinrule_audit_fit',
    description:
      'Read-only local repository scan that collects framework, MCP config, Storybook, Playwright/Chromium, estimated route count, and existing Thinrule config facts so an agent can give an honest Skip / Thinrule Free ($0) / Thinrule Pro ($58 one-time, 1 year updates) / Team ($199, 5 seats) fit verdict. Writes zero files to disk.',
    annotations: Object.freeze({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    }),
    inputSchema: {
      type: 'object',
      properties: {
        dir: {
          type: 'string',
          description: 'Project directory path to inspect (defaults to server --dir or current working directory).'
        }
      },
      additionalProperties: false
    }
  })
]);

export function readBridgePackageVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(BRIDGE_PKG_PATH, 'utf8'));
    return String(pkg.version || '0.2.0');
  } catch {
    return '0.2.0';
  }
}

export function isLoopbackHostname(hostname) {
  const clean = String(hostname || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
  return clean === 'localhost' || clean === '127.0.0.1' || clean === '::1';
}

export function validateTargetUrl(rawUrl, { allowRemote = false } = {}) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Missing required "url" (e.g. http://localhost:3000) or pass --url when starting thinrule-bridge mcp.' };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (err) {
    return { ok: false, error: `Invalid URL "${redactSecrets(trimmed)}": ${err.message}` };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: `Unsupported URL protocol "${parsed.protocol}". Use http:// or https://.` };
  }
  if (!allowRemote && !isLoopbackHostname(parsed.hostname)) {
    return {
      ok: false,
      error: `Target host "${parsed.hostname}" is not a loopback address. For SSRF safety, @thinrule/bridge mcp only inspects localhost / 127.0.0.1 / [::1] by default (pass --allow-remote to opt in).`
    };
  }
  return { ok: true, url: parsed, href: parsed.href.replace(/\/+$/, '') };
}

function normalizeSingleRoute(rawRoute) {
  const raw = String(rawRoute || '/').trim();
  if (!raw) return { route: '/', routeLimitApplied: false };
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const first = parts[0] || '/';
  const normalized = first.startsWith('/') ? first : `/${first}`;
  return {
    route: normalized,
    routeLimitApplied: parts.length > 1
  };
}

function formatDoctorCompactMarkdown(report) {
  const lines = [
    `# Thinrule Doctor (MIT Read-Only)`,
    `- Target: ${report.targetUrl}`,
    `- Verdict: ${report.verdict}`,
    `- Reason: ${report.reason}`
  ];
  if (Array.isArray(report.checks) && report.checks.length > 0) {
    lines.push('', '## Checks');
    for (const check of report.checks) {
      lines.push(`- [${String(check.status || 'info').toUpperCase()}] ${check.name || check.id}: ${check.summary || ''}`);
    }
  }
  if (report.styleAudit && report.styleAudit.summary) {
    const s = report.styleAudit.summary;
    lines.push(
      '',
      '## Style Audit Summary',
      `- Design tokens found: ${s.totalTokens ?? 0}, style clusters: ${s.totalClusters ?? 0}, unbound hardcodes: ${s.unboundHardcodes ?? 0}`
    );
  }
  if (Array.isArray(report.advice) && report.advice.length > 0) {
    lines.push('', '## Advice');
    for (const tip of report.advice.slice(0, 6)) {
      lines.push(`- ${tip}`);
    }
  }
  lines.push('', UPGRADE_BOUNDARY_LINE);
  return lines.join('\n');
}

export async function runBridgeMcpDoctor(args = {}, ctx = {}) {
  const rawUrl = args.url || ctx.defaultUrl || '';
  const check = validateTargetUrl(rawUrl, { allowRemote: Boolean(ctx.allowRemote) });
  if (!check.ok) {
    return {
      isError: true,
      structured: { ok: false, error: check.error },
      text: check.error
    };
  }

  const rawTimeout = Number(args.timeout_ms);
  const timeoutMs = Number.isFinite(rawTimeout) ? Math.min(30000, Math.max(1000, Math.round(rawTimeout))) : 10000;
  const doctorFn = typeof ctx.runDoctor === 'function' ? ctx.runDoctor : runDoctor;
  const rawReport = await doctorFn({
    url: check.url.href,
    timeoutMs,
    skipPlaywright: true
  });
  const safeReport = redactDeep(rawReport);

  const structured = {
    ok: true,
    mode: 'mit-doctor',
    diskWrites: 0,
    targetUrl: safeReport.targetUrl,
    verdict: safeReport.verdict,
    reason: safeReport.reason,
    checks: Array.isArray(safeReport.checks)
      ? safeReport.checks.map((c) => ({
          id: c.id,
          name: c.name,
          status: c.status,
          summary: c.summary
        }))
      : [],
    styleAuditSummary: safeReport.styleAudit?.summary || null,
    advice: Array.isArray(safeReport.advice) ? safeReport.advice : [],
    upgradeNote: UPGRADE_BOUNDARY_LINE
  };

  return {
    isError: false,
    structured,
    text: formatDoctorCompactMarkdown(safeReport)
  };
}

function getQuickRuleMetaMap() {
  const map = new Map();
  for (const r of [...CORE_UI_RULES, ...TYPOGRAPHY_RULES]) {
    if (QUICK_CHECK_RULE_IDS.includes(r.id)) {
      map.set(r.id, r);
    }
  }
  return map;
}

function formatQuickChecksMarkdown(result) {
  const ruleCount = Array.isArray(result.rulesChecked) ? result.rulesChecked.length : QUICK_CHECK_RULE_IDS.length;
  const lines = [
    `# Thinrule Quick Checks (MIT Free Slice: ${ruleCount} Rules, 1 Route, 2 Viewports)`,
    `- Target: ${result.baseUrl}${result.route}`,
    `- Viewports: ${result.viewports.join(', ')}`,
    `- Status: ${result.status} (${result.passed}/${result.rulesChecked.length} PASS, ${result.failed} FAIL)`,
    `- Disk writes: 0`
  ];
  if (result.routeLimitApplied) {
    lines.push(`- Note: MIT quick checks are capped to 1 route per call; only "${result.route}" was checked.`);
  }
  if (result.reason) {
    lines.push(`- Reason: ${result.reason}`);
  }
  if (Array.isArray(result.rules) && result.rules.length > 0) {
    lines.push('', '## Rule Results');
    for (const r of result.rules) {
      lines.push(`- [${r.status}] ${r.id} (${r.label}): ${r.findingsCount} finding(s)`);
    }
  }
  if (Array.isArray(result.findings) && result.findings.length > 0) {
    lines.push('', '## Findings');
    for (const f of result.findings.slice(0, 20)) {
      const vp = Array.isArray(f.viewports) && f.viewports.length ? f.viewports.join(', ') : 'n/a';
      lines.push(`- [${f.ruleId}] (${f.route || result.route} @ ${vp}) ${f.detail}`);
    }
  }
  lines.push('', UPGRADE_BOUNDARY_LINE);
  return lines.join('\n');
}

export async function runBridgeMcpQuickChecks(args = {}, ctx = {}) {
  const rawUrl = args.url || ctx.defaultUrl || '';
  const check = validateTargetUrl(rawUrl, { allowRemote: Boolean(ctx.allowRemote) });
  if (!check.ok) {
    return {
      isError: true,
      structured: { ok: false, error: check.error },
      text: check.error
    };
  }

  const { route, routeLimitApplied } = normalizeSingleRoute(args.route);
  const baseUrl = `${check.url.origin}${check.url.pathname === '/' ? '' : check.url.pathname.replace(/\/+$/, '')}`;
  const findChrome = typeof ctx.findLocalChromiumBinary === 'function' ? ctx.findLocalChromiumBinary : findLocalChromiumBinary;
  const checksFn = typeof ctx.runChecks === 'function' ? ctx.runChecks : runChecks;

  const chromeBin = ctx.binaryPath || findChrome();
  if (!chromeBin && typeof ctx.runChecks !== 'function') {
    const blocked = {
      ok: true,
      mode: 'mit-quick-checks',
      status: 'BLOCKED',
      reason: 'No local Chromium/Chrome binary found. Install Chrome/Chromium or set THINRULE_CHROME_PATH.',
      baseUrl,
      route,
      routeLimitApplied,
      viewports: QUICK_CHECK_VIEWPORTS.map((v) => v.label),
      rulesChecked: [...QUICK_CHECK_RULE_IDS],
      passed: 0,
      failed: 0,
      diskWrites: 0,
      rules: [],
      findings: [],
      upgradeNote: UPGRADE_BOUNDARY_LINE
    };
    return {
      isError: false,
      structured: blocked,
      text: formatQuickChecksMarkdown(blocked)
    };
  }

  const run = await checksFn({
    baseUrl,
    routes: [{ id: 'target', path: route }],
    viewports: QUICK_CHECK_VIEWPORTS.map((v) => ({ ...v })),
    storageDir: null,
    includeA11y: false,
    includeTypography: true,
    includeIframes: false,
    captureEvidence: false,
    binaryPath: chromeBin || null,
    targetName: baseUrl
  });

  const allowedSet = new Set(QUICK_CHECK_RULE_IDS);
  const metaMap = getQuickRuleMetaMap();
  const screenFailed = Array.isArray(run?.screenFailed) ? run.screenFailed : [];
  const allBlocked = screenFailed.length >= 1;

  const combinedRawFindings = [
    ...(Array.isArray(run?.core?.findings) ? run.core.findings : []),
    ...(Array.isArray(run?.typography?.findings) ? run.typography.findings : [])
  ];

  const findings = combinedRawFindings
    .filter((f) => f && allowedSet.has(f.ruleId))
    .map((f) => ({
      ruleId: f.ruleId,
      route: Array.isArray(f.routes) && f.routes[0] ? f.routes[0] : route,
      viewports: Array.isArray(f.viewports) ? f.viewports : [],
      detail: redactSecrets(String(f.detail || '')),
      selector: f.selector ? String(f.selector) : undefined
    }));

  const failedIds = new Set(findings.map((f) => f.ruleId));
  const rules = QUICK_CHECK_RULE_IDS.map((id) => {
    const meta = metaMap.get(id) || { id, title: id, bucket: 'core' };
    const ruleFindings = findings.filter((f) => f.ruleId === id);
    return {
      id,
      label: meta.title || meta.label || id,
      status: allBlocked ? 'BLOCKED' : failedIds.has(id) ? 'FAIL' : 'PASS',
      findingsCount: ruleFindings.length
    };
  });

  const passed = allBlocked ? 0 : rules.filter((r) => r.status === 'PASS').length;
  const failed = allBlocked ? 0 : rules.filter((r) => r.status === 'FAIL').length;
  const status = allBlocked ? 'BLOCKED' : failed > 0 ? 'FAIL' : 'PASS';
  const reason = allBlocked
    ? `Route "${route}" could not be loaded: ${redactSecrets(String(screenFailed[0]?.error || 'navigation failed'))}`
    : '';

  const structured = {
    ok: true,
    mode: 'mit-quick-checks',
    status,
    reason,
    baseUrl,
    route,
    routeLimitApplied,
    viewports: QUICK_CHECK_VIEWPORTS.map((v) => v.label),
    rulesChecked: [...QUICK_CHECK_RULE_IDS],
    passed,
    failed,
    durationMs: Number(run?.durationMs || 0),
    diskWrites: 0,
    rules,
    findings,
    upgradeNote: UPGRADE_BOUNDARY_LINE
  };

  return {
    isError: false,
    structured,
    text: formatQuickChecksMarkdown(structured)
  };
}

function safeReadJson(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function estimateRoutesInDir(rootDir) {
  const candidates = [
    path.join(rootDir, 'app'),
    path.join(rootDir, 'src', 'app'),
    path.join(rootDir, 'pages'),
    path.join(rootDir, 'src', 'pages'),
    path.join(rootDir, 'src', 'routes'),
    path.join(rootDir, 'routes')
  ];

  const routeFiles = new Set();
  const MAX_VISITED_ENTRIES = 600;
  let visited = 0;

  function walk(dir, depth, mode) {
    if (depth > 4 || visited >= MAX_VISITED_ENTRIES) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (visited >= MAX_VISITED_ENTRIES) return;
      visited += 1;
      if (IGNORED_SCAN_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'api' || entry.name === '__tests__' || entry.name === 'components') continue;
        walk(full, depth + 1, mode);
      } else if (entry.isFile()) {
        if (mode === 'app') {
          if (/^page\.(?:tsx|jsx|ts|js|mdx)$/.test(entry.name)) {
            routeFiles.add(path.relative(rootDir, full));
          }
        } else if (mode === 'pages') {
          if (
            /\.(?:tsx|jsx|ts|js|vue|svelte|astro|mdx)$/.test(entry.name) &&
            !/^(_app|_document|_error|404|500|layout|error|loading|not-found)\./i.test(entry.name) &&
            !/\.(?:test|spec|stories)\./i.test(entry.name)
          ) {
            routeFiles.add(path.relative(rootDir, full));
          }
        }
      }
    }
  }

  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    const base = path.basename(dir);
    walk(dir, 0, base === 'app' ? 'app' : 'pages');
  }

  return routeFiles.size;
}

function detectFrameworks(allDeps, rootDir) {
  const frameworks = [];
  const checks = [
    ['next', 'Next.js'],
    ['nuxt', 'Nuxt'],
    ['@sveltejs/kit', 'SvelteKit'],
    ['svelte', 'Svelte'],
    ['astro', 'Astro'],
    ['@remix-run/react', 'Remix'],
    ['react-router', 'React Router'],
    ['react', 'React'],
    ['vue', 'Vue'],
    ['solid-js', 'SolidJS'],
    ['@angular/core', 'Angular'],
    ['vite', 'Vite']
  ];
  for (const [dep, label] of checks) {
    if (allDeps[dep] && !frameworks.includes(label)) {
      frameworks.push(label);
    }
  }
  if (frameworks.length === 0 && fs.existsSync(path.join(rootDir, 'index.html'))) {
    frameworks.push('Static HTML');
  }
  return frameworks;
}

function formatAuditFitMarkdown(fit) {
  const lines = [
    `# Thinrule Fit Audit (MIT Read-Only)`,
    `- Directory: ${fit.dir}`,
    `- Package: ${fit.packageName || '(none)'}`,
    `- Frameworks: ${fit.frameworks.length ? fit.frameworks.join(', ') : 'none detected'}`,
    `- Styling / Design System: ${fit.stylingSignals.length ? fit.stylingSignals.join(', ') : 'none detected'}`,
    `- Estimated routes: ${fit.estimatedRouteCount}`,
    `- Storybook: ${fit.hasStorybook ? 'yes' : 'no'}`,
    `- MCP configs present: ${fit.mcpConfigFiles.length ? fit.mcpConfigFiles.join(', ') : 'none'}`,
    `- Playwright in deps: ${fit.hasPlaywright ? 'yes' : 'no'}`,
    `- Local Chromium available: ${fit.hasLocalChromium ? 'yes' : 'no'}`,
    `- Existing Thinrule files: config=${fit.hasThinruleConfig ? 'yes' : 'no'}, rules=${fit.hasThinruleRules ? 'yes' : 'no'}`,
    `- Honest Recommendation: ${fit.recommendation.tier} (${fit.recommendation.label})`,
    `- Reasons:`
  ];
  for (const r of fit.recommendation.reasons) {
    lines.push(`  - ${r}`);
  }
  lines.push(
    '',
    `- Full product facts for agent evaluation: ${THINRULE_LLMS_FULL_URL}`,
    `- Pricing & editions: ${THINRULE_PRICING_URL}`,
    '',
    UPGRADE_BOUNDARY_LINE
  );
  return lines.join('\n');
}

export async function runBridgeMcpAuditFit(args = {}, ctx = {}) {
  const requestedDir = args.dir ? String(args.dir).trim() : '';
  const hasConstrainedBase = Boolean(ctx.defaultDir);
  const baseDir = ctx.defaultDir || process.cwd();
  const targetDir = path.resolve(baseDir, requestedDir || '.');

  if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    const err = `Directory does not exist or is not readable: ${targetDir}`;
    return {
      isError: true,
      structured: { ok: false, error: err },
      text: err
    };
  }

  if (hasConstrainedBase) {
    let realBase = '';
    let realTarget = '';
    try {
      realBase = fs.realpathSync(baseDir);
      realTarget = fs.realpathSync(targetDir);
    } catch {
      const err = 'Could not resolve target directory within project root.';
      return { isError: true, structured: { ok: false, error: err }, text: err };
    }
    if (realTarget !== realBase && !realTarget.startsWith(`${realBase}${path.sep}`)) {
      const err = 'Forbidden: requested directory is outside the configured project root.';
      return {
        isError: true,
        structured: { ok: false, error: err },
        text: err
      };
    }
  }

  const pkg = safeReadJson(path.join(targetDir, 'package.json'));
  const allDeps = {
    ...(pkg?.dependencies || {}),
    ...(pkg?.devDependencies || {}),
    ...(pkg?.peerDependencies || {})
  };
  const depNames = Object.keys(allDeps);
  const scriptNames = Object.keys(pkg?.scripts || {});

  const frameworks = detectFrameworks(allDeps, targetDir);
  const hasNativeMobileOnly =
    Boolean(allDeps['react-native'] || allDeps.expo) &&
    !allDeps['react-dom'] &&
    !allDeps.next &&
    !allDeps.vite;

  const hasStorybook =
    fs.existsSync(path.join(targetDir, '.storybook')) ||
    depNames.some((d) => d === 'storybook' || d.startsWith('@storybook/')) ||
    scriptNames.some((s) => s.toLowerCase().includes('storybook'));

  const stylingSignals = [];
  if (allDeps.tailwindcss) stylingSignals.push('Tailwind CSS');
  if (depNames.some((d) => d.startsWith('@radix-ui/'))) stylingSignals.push('Radix UI');
  if (depNames.some((d) => d.includes('shadcn') || d === 'class-variance-authority')) stylingSignals.push('Component primitives / CVA');
  if (allDeps['styled-components'] || allDeps['@emotion/react']) stylingSignals.push('CSS-in-JS');
  if (allDeps['style-dictionary'] || allDeps['@tokens-studio/sd-transforms']) stylingSignals.push('Design tokens');

  const mcpCandidates = [
    '.mcp.json',
    '.cursor/mcp.json',
    '.vscode/mcp.json',
    'mcp.json',
    '.claude/settings.json'
  ];
  const mcpConfigFiles = mcpCandidates.filter((rel) => fs.existsSync(path.join(targetDir, rel)));

  const hasPlaywright = Boolean(allDeps.playwright || allDeps['@playwright/test'] || allDeps['playwright-core']);
  const findChrome = typeof ctx.findLocalChromiumBinary === 'function' ? ctx.findLocalChromiumBinary : findLocalChromiumBinary;
  const hasLocalChromium = Boolean(findChrome());

  const thinruleConfigPath = path.join(targetDir, 'thinrule.config.json');
  const hasThinruleConfig = fs.existsSync(thinruleConfigPath);
  const hasThinruleRules = fs.existsSync(path.join(targetDir, 'thinrule.rules.md'));

  const thinruleConfig = hasThinruleConfig ? safeReadJson(thinruleConfigPath) : null;
  const configScreenCount = Array.isArray(thinruleConfig?.screens) ? thinruleConfig.screens.length : 0;
  const scannedRouteCount = estimateRoutesInDir(targetDir);
  const estimatedRouteCount = Math.max(scannedRouteCount, configScreenCount);

  const hasWebUi =
    !hasNativeMobileOnly &&
    (frameworks.length > 0 || Boolean(allDeps['react-dom']) || estimatedRouteCount > 0 || hasStorybook);

  let tier = 'pro';
  let label = 'Thinrule Pro ($58 one-time, 1 year updates)';
  const reasons = [];

  if (!hasWebUi) {
    tier = 'skip';
    label = 'Skip Thinrule (not a browser web UI project)';
    reasons.push(
      hasNativeMobileOnly
        ? 'Detected native mobile (React Native / Expo) without a web DOM target.'
        : 'No web UI framework, HTML entrypoint, Storybook, or browser routes detected in this directory.'
    );
    reasons.push('Thinrule inspects live browser UIs over HTTP/HTTPS; CLI, library, backend-only, or native-only repos do not need it.');
  } else if (hasStorybook || estimatedRouteCount >= 12 || stylingSignals.includes('Design tokens')) {
    tier = 'pro';
    label = 'Thinrule Pro ($58 one-time, 1 year updates; Team 5 seats $199)';
    if (hasStorybook) reasons.push('Storybook detected: Thinrule Pro adds a live 2D Storybook component map alongside your full 2D product screen review.');
    if (estimatedRouteCount >= 12) reasons.push(`Multi-screen app (${estimatedRouteCount} routes detected): benefits from full 2D screen map, 33 deterministic checks across 7 physical displays, and 1 year of updates with perpetual local use.`);
    if (stylingSignals.includes('Design tokens')) reasons.push('Design token tooling detected: fits live token diffing, Brain rules, and 33 deterministic checks in Thinrule Pro.');
  } else {
    tier = 'pro';
    label = 'Thinrule Free ($0, MIT) -> Thinrule Pro ($58 one-time, 1 year updates)';
    reasons.push(`Web UI detected (${frameworks.join(', ') || 'browser app'}${estimatedRouteCount ? `, ~${estimatedRouteCount} route(s)` : ''}).`);
    reasons.push('Start with Thinrule Free ($0, MIT) for live 2D map, DOM pins, Inline Edit (E), and 4 checks, or upgrade to Thinrule Pro ($58 one-time, 1 year updates; Team 5 seats $199) for all 33 deterministic checks across 7 physical displays, 18 MCP tools, live A/B swipe, and git taste rules.');
  }

  if (mcpConfigFiles.length > 0) {
    reasons.push(`Existing MCP config detected (${mcpConfigFiles.join(', ')}): ready for zero-friction coding agent workflow.`);
  }
  if (!hasLocalChromium) {
    reasons.push('No local Chrome/Chromium binary was detected yet; install Chrome/Chromium or set THINRULE_CHROME_PATH to run deterministic UI checks.');
  }

  const structured = {
    ok: true,
    mode: 'mit-audit-fit',
    diskWrites: 0,
    dir: targetDir,
    packageName: pkg?.name ? String(pkg.name) : null,
    frameworks,
    stylingSignals,
    hasWebUi,
    hasNativeMobileOnly,
    hasStorybook,
    hasPlaywright,
    hasLocalChromium,
    mcpConfigFiles,
    estimatedRouteCount,
    hasThinruleConfig,
    hasThinruleRules,
    recommendation: {
      tier,
      label,
      reasons
    },
    llmsFullUrl: THINRULE_LLMS_FULL_URL,
    pricingUrl: THINRULE_PRICING_URL,
    upgradeNote: UPGRADE_BOUNDARY_LINE
  };

  return {
    isError: false,
    structured,
    text: formatAuditFitMarkdown(structured)
  };
}

function jsonRpcResult(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function jsonRpcError(id, code, message, data) {
  const err = { code, message };
  if (data !== undefined) err.data = data;
  return { jsonrpc: '2.0', id: id ?? null, error: err };
}

export async function handleBridgeMcpMessage(msg, ctx = {}) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
    return jsonRpcError(null, -32600, 'Invalid Request: expected JSON-RPC object.');
  }
  const hasId = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined;
  const id = hasId ? msg.id : null;
  const method = typeof msg.method === 'string' ? msg.method : '';

  if (msg.jsonrpc !== '2.0' || !method) {
    return hasId ? jsonRpcError(id, -32600, 'Invalid Request: jsonrpc "2.0" and method are required.') : null;
  }

  if (method === 'notifications/initialized' || method === 'notifications/cancelled' || method.startsWith('notifications/')) {
    return null;
  }

  if (method === 'ping') {
    return hasId ? jsonRpcResult(id, {}) : null;
  }

  if (method === 'initialize') {
    const requested = typeof msg.params?.protocolVersion === 'string' ? msg.params.protocolVersion : '';
    const negotiated = SUPPORTED_MCP_PROTOCOL_VERSIONS.includes(requested)
      ? requested
      : DEFAULT_MCP_PROTOCOL_VERSION;
    return hasId
      ? jsonRpcResult(id, {
          protocolVersion: negotiated,
          capabilities: {
            tools: { listChanged: false }
          },
          serverInfo: {
            name: '@thinrule/bridge',
            version: readBridgePackageVersion()
          },
          instructions: BRIDGE_MCP_INSTRUCTIONS
        })
      : null;
  }

  if (method === 'tools/list') {
    return hasId ? jsonRpcResult(id, { tools: BRIDGE_MCP_TOOLS }) : null;
  }

  if (method === 'tools/call') {
    const toolName = String(msg.params?.name || '').trim();
    const args = msg.params?.arguments && typeof msg.params.arguments === 'object' && !Array.isArray(msg.params.arguments)
      ? msg.params.arguments
      : {};

    try {
      let outcome;
      if (toolName === 'thinrule_doctor') {
        outcome = await runBridgeMcpDoctor(args, ctx);
      } else if (toolName === 'thinrule_quick_checks') {
        outcome = await runBridgeMcpQuickChecks(args, ctx);
      } else if (toolName === 'thinrule_audit_fit') {
        outcome = await runBridgeMcpAuditFit(args, ctx);
      } else {
        return hasId
          ? jsonRpcError(
              id,
              -32602,
              `Unknown tool "${toolName}". Available read-only MIT tools: thinrule_doctor, thinrule_quick_checks, thinrule_audit_fit.`
            )
          : null;
      }

      if (!hasId) return null;
      return jsonRpcResult(id, {
        content: [
          { type: 'text', text: outcome.text }
        ],
        structuredContent: outcome.structured,
        isError: Boolean(outcome.isError)
      });
    } catch (err) {
      if (!hasId) return null;
      const safeMessage = redactSecrets(err?.message || String(err));
      return jsonRpcResult(id, {
        content: [{ type: 'text', text: `Tool "${toolName}" failed: ${safeMessage}` }],
        structuredContent: { ok: false, error: safeMessage },
        isError: true
      });
    }
  }

  return hasId ? jsonRpcError(id, -32601, `Method not found: ${method}`) : null;
}

export async function handleBridgeMcpPayload(payload, ctx = {}) {
  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      return jsonRpcError(null, -32600, 'Invalid Request: empty batch.');
    }
    const responses = [];
    for (const item of payload) {
      const res = await handleBridgeMcpMessage(item, ctx);
      if (res !== null) responses.push(res);
    }
    return responses.length > 0 ? responses : null;
  }
  return handleBridgeMcpMessage(payload, ctx);
}

export function startBridgeMcpStdio(options = {}) {
  const input = options.input || process.stdin;
  const output = options.output || process.stdout;
  const errOut = options.stderr || process.stderr;
  const ctx = {
    defaultUrl: options.url || '',
    defaultDir: options.dir || process.cwd(),
    allowRemote: Boolean(options.allowRemote),
    runDoctor: options.runDoctor,
    runChecks: options.runChecks,
    findLocalChromiumBinary: options.findLocalChromiumBinary
  };

  let buffer = '';
  let closed = false;
  let chain = Promise.resolve();

  const writeJson = (obj) => {
    if (closed || !obj) return;
    output.write(`${JSON.stringify(obj)}\n`);
  };

  const processLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    chain = chain.then(async () => {
      let parsed;
      try {
        parsed = JSON.parse(trimmed);
      } catch (err) {
        writeJson(jsonRpcError(null, -32700, `Parse error: ${err.message}`));
        return;
      }
      try {
        const res = await handleBridgeMcpPayload(parsed, ctx);
        if (res !== null) writeJson(res);
      } catch (err) {
        errOut.write(`[thinrule-bridge mcp] ${redactSecrets(err?.message || String(err))}\n`);
        writeJson(jsonRpcError(null, -32603, 'Internal error'));
      }
    });
  };

  const onData = (chunk) => {
    buffer += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    let idx;
    while ((idx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 1);
      processLine(line);
    }
  };

  let resolveDone;
  const done = new Promise((resolve) => {
    resolveDone = resolve;
  });

  const onEnd = () => {
    if (buffer.trim()) {
      processLine(buffer);
      buffer = '';
    }
    chain.finally(() => {
      closed = true;
      resolveDone();
    });
  };

  input.on('data', onData);
  input.once('end', onEnd);
  input.once('close', onEnd);

  return {
    done,
    close() {
      closed = true;
      input.off('data', onData);
      input.off('end', onEnd);
      input.off('close', onEnd);
      resolveDone();
    }
  };
}

function isAllowedLoopbackHostHeader(hostHeader) {
  const raw = String(hostHeader || '').trim().toLowerCase();
  if (!raw) return false;
  let host = raw;
  if (raw.startsWith('[')) {
    const end = raw.indexOf(']');
    if (end === -1) return false;
    host = raw.slice(0, end + 1);
  } else {
    host = raw.split(':')[0];
  }
  return isLoopbackHostname(host);
}

function isAllowedLoopbackOriginHeader(originHeader) {
  if (!originHeader) return true;
  try {
    const parsed = new URL(String(originHeader));
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return isLoopbackHostname(parsed.hostname);
  } catch {
    return false;
  }
}

function readHttpBody(req, maxBytes = MAX_HTTP_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function createBridgeMcpHttpServer(options = {}) {
  const host = String(options.host || DEFAULT_HTTP_HOST);
  const port = Number.isInteger(options.port) ? options.port : Number(options.port ?? DEFAULT_HTTP_PORT);
  const allowRemote = Boolean(options.allowRemote);

  if (!allowRemote && !isLoopbackHostname(host)) {
    throw new Error(`Refusing to bind MCP HTTP server to non-loopback host "${host}". Use 127.0.0.1 / localhost / ::1 (or pass --allow-remote).`);
  }

  const ctx = {
    defaultUrl: options.url || '',
    defaultDir: options.dir || process.cwd(),
    allowRemote,
    runDoctor: options.runDoctor,
    runChecks: options.runChecks,
    findLocalChromiumBinary: options.findLocalChromiumBinary
  };

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url || '/', `http://${host}`);
    const originHeader = req.headers.origin;

    if (!allowRemote && !isAllowedLoopbackHostHeader(req.headers.host)) {
      res.writeHead(403, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'Forbidden Host header (DNS rebinding guard)' }));
      return;
    }

    if (!allowRemote && !isAllowedLoopbackOriginHeader(originHeader)) {
      res.writeHead(403, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'Forbidden Origin header (loopback only)' }));
      return;
    }

    if (originHeader && isAllowedLoopbackOriginHeader(originHeader)) {
      let originMatchesHost = false;
      try {
        const parsedOrigin = new URL(String(originHeader));
        originMatchesHost = parsedOrigin.host.toLowerCase() === String(req.headers.host || '').trim().toLowerCase();
      } catch {
        originMatchesHost = false;
      }
      if (originMatchesHost) {
        res.setHeader('Access-Control-Allow-Origin', String(originHeader));
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, MCP-Protocol-Version');
      }
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && urlObj.pathname === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          mode: 'mit-bridge-mcp',
          package: '@thinrule/bridge',
          version: readBridgePackageVersion(),
          readOnly: true,
          tools: BRIDGE_MCP_TOOLS.map((t) => t.name)
        })
      );
      return;
    }

    if (urlObj.pathname !== '/mcp') {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found. Use POST /mcp or GET /health.' }));
      return;
    }

    if (req.method !== 'POST') {
      res.writeHead(405, { 'content-type': 'application/json', Allow: 'POST, OPTIONS' });
      res.end(JSON.stringify({ error: 'Method not allowed. Send JSON-RPC 2.0 via POST /mcp.' }));
      return;
    }

    let rawBody;
    try {
      rawBody = await readHttpBody(req);
    } catch (err) {
      res.writeHead(err.statusCode || 400, { 'content-type': 'application/json' });
      res.end(JSON.stringify(jsonRpcError(null, -32700, err.message)));
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(rawBody);
    } catch (err) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify(jsonRpcError(null, -32700, `Parse error: ${err.message}`)));
      return;
    }

    const responsePayload = await handleBridgeMcpPayload(parsed, ctx);
    if (responsePayload === null) {
      res.writeHead(202);
      res.end();
      return;
    }

    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(responsePayload));
  });

  return {
    server,
    start() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.off('error', reject);
          const addr = server.address();
          const boundPort = typeof addr === 'object' && addr ? addr.port : port;
          const displayHost = host.includes(':') ? `[${host}]` : host;
          resolve({
            host,
            port: boundPort,
            url: `http://${displayHost}:${boundPort}/mcp`,
            healthUrl: `http://${displayHost}:${boundPort}/health`
          });
        });
      });
    },
    close() {
      return new Promise((resolve) => {
        server.close(() => resolve());
      });
    }
  };
}

export function formatBridgeMcpHelp() {
  return [
    `thinrule-bridge mcp v${readBridgePackageVersion()} (MIT) - Free read-only local MCP server (0 npm deps, 0 disk writes)`,
    '',
    'Usage:',
    '  thinrule-bridge mcp [--url http://localhost:3000] [--dir <dir>]',
    '  thinrule-bridge mcp --http [--port 4199] [--host 127.0.0.1] [--url http://localhost:3000]',
    '',
    'Tools exposed (strictly read-only):',
    '  thinrule_doctor        Compatibility check (HTTP/IPv4-IPv6, CSP/XFO proxy, WS/HMR, CSS audit)',
    `  thinrule_quick_checks  Free ${QUICK_SLICE_SUMMARY} slice on 1 route x 2 viewports (390px, 1440px)`,
    '  thinrule_audit_fit     Read-only repo scan for an honest Skip / Free ($0) / Pro ($58) / Team ($199) verdict',
    '',
    'Options:',
    '  --url <url>       Default local dev server URL for doctor & quick_checks',
    '  --dir <dir>       Default project directory for thinrule_audit_fit (default: cwd)',
    '  --http            Run Streamable HTTP transport on 127.0.0.1 instead of stdio',
    '  --port <number>   HTTP port when --http is enabled (default: 4199)',
    '  --host <host>     HTTP bind host when --http is enabled (default: 127.0.0.1)',
    '  --allow-remote    Allow non-loopback target URLs or bind hosts (disabled by default)',
    '  --help, -h        Show help'
  ].join('\n');
}

export function parseBridgeMcpArgs(argv = []) {
  const opts = {
    url: '',
    dir: process.cwd(),
    http: false,
    port: DEFAULT_HTTP_PORT,
    host: DEFAULT_HTTP_HOST,
    allowRemote: false,
    help: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--url' && argv[i + 1]) {
      opts.url = String(argv[++i]).trim();
    } else if (arg === '--dir' && argv[i + 1]) {
      opts.dir = path.resolve(String(argv[++i]));
    } else if (arg === '--http') {
      opts.http = true;
    } else if (arg === '--port' && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535) {
        opts.port = parsed;
      }
    } else if (arg === '--host' && argv[i + 1]) {
      opts.host = String(argv[++i]).trim();
    } else if (arg === '--allow-remote') {
      opts.allowRemote = true;
    }
  }
  return opts;
}

export async function runBridgeMcpCli(argv = []) {
  const opts = parseBridgeMcpArgs(argv);
  if (opts.help) {
    console.log(formatBridgeMcpHelp());
    return 0;
  }

  if (opts.http) {
    const srv = createBridgeMcpHttpServer(opts);
    const info = await srv.start();
    process.stderr.write(`@thinrule/bridge MCP (MIT, read-only) listening on ${info.url}\n`);
    process.stderr.write(`  Health: ${info.healthUrl}\n`);
    await new Promise((resolve) => {
      const shutdown = async () => {
        await srv.close();
        resolve();
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    });
    return 0;
  }

  const stdio = startBridgeMcpStdio(opts);
  await stdio.done;
  return 0;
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
  runBridgeMcpCli(process.argv.slice(2))
    .then((code) => {
      process.exit(code);
    })
    .catch((err) => {
      process.stderr.write(`[thinrule-bridge mcp] ${redactSecrets(err?.message || String(err))}\n`);
      process.exit(1);
    });
}
