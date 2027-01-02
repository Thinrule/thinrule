#!/usr/bin/env node
/* Thinrule CLI - Zero Runtime Dependencies (Node.js >= 20) */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatDoctorIssueMarkdown,
  formatDoctorSummary,
  parseDoctorArgs,
  redactDeep,
  redactSecrets,
  runDoctor
} from '../bridge/doctor.mjs';
import {
  createInspectorServer,
  formatInspectHelp,
  parseInspectArgs
} from '../bridge/inspect.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PKG_JSON_PATH = path.resolve(__dirname, '../../package.json');
const CORE_EDITION_PATH = path.resolve(__dirname, '../board/editions/core.mjs');
const CORE_EDITION_MOD = fs.existsSync(CORE_EDITION_PATH) ? await import('../board/editions/core.mjs') : null;

const GITIGNORE_MARKER = '# thinrule-local (managed)';
const GITIGNORE_ENTRY = '.thinrule/';
const MCP_TOKEN_ENV_PLACEHOLDER = 'Bearer ${THINRULE_TOKEN}';
const VALID_CLIENTS = new Set(['claude', 'cursor', 'codex', 'none', 'all']);
const CLAUDE_SKILL_MARKER = '<!-- managed-by: thinrule -->';
export const CLAUDE_SKILL_REL_PATH = path.join('.claude', 'skills', 'thinrule', 'SKILL.md');

export function buildClaudeSkillMarkdown() {
  if (CORE_EDITION_MOD?.CORE_CLAUDE_SKILL_MD) {
    return CORE_EDITION_MOD.CORE_CLAUDE_SKILL_MD;
  }
  return [
    '---',
    'name: thinrule',
    'description: Work active Thinrule Free task pins across screens through the 3-tool Thinrule Free MCP server.',
    '---',
    CLAUDE_SKILL_MARKER,
    '',
    '# Thinrule Free Agent Workflow',
    '',
    'Pin UI feedback directly on your running app across all screens. Switch agents or chats without losing open task pins.',
    '',
    '## 1. Connect & List Active Task Pins',
    '- Ensure `.mcp.json` (`mcpServers.thinrule`) is reachable with `THINRULE_TOKEN` exported (`export THINRULE_TOKEN=$(cat .thinrule/token)`).',
    '- Call `board_list_threads` to read all open pins for the current active task across every touched screen.',
    '',
    '## 2. Inspect & Fix',
    '- Call `board_get_thread(thread_id)` for exact DOM selector, component anchor, viewport width, inline text diff, and reply history.',
    '- Implement the UI fix in code on the exact route and component.',
    '',
    '## 3. Reply & Hand Off (Never Self-Resolve)',
    '- Call `board_reply_thread(thread_id, text="...", status="ready_for_review", expected_revision=...)` after fixing each pin.',
    '- Only the human owner marks pins resolved.',
    '',
  ].join('\n');
}

function readPackageVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(PKG_JSON_PATH, 'utf8'));
    return String(pkg.version || '0.3.0');
  } catch {
    return '0.3.0';
  }
}

function slugifyId(raw) {
  const slug = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'app';
}

function inferProjectName(projectDir, explicitName = '') {
  if (explicitName && String(explicitName).trim()) {
    return String(explicitName).trim();
  }
  const pkgPath = path.join(projectDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg && typeof pkg.name === 'string' && pkg.name.trim()) {
        return pkg.name.trim();
      }
    } catch {
      /* ignore invalid package.json */
    }
  }
  const base = path.basename(projectDir);
  return base || 'My App';
}

function parsePort(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0 || num > 65535) {
    throw new Error(`Invalid port: ${value}`);
  }
  return num;
}

function normalizeClients(rawClient) {
  const input = String(rawClient || 'claude').trim().toLowerCase();
  if (!input) return ['claude'];
  const parts = input
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const part of parts) {
    if (!VALID_CLIENTS.has(part)) {
      throw new Error(`Unsupported --client "${part}". Expected one of: claude, cursor, codex, none, all.`);
    }
  }
  if (parts.includes('none')) return ['none'];
  if (parts.includes('all')) return ['claude', 'cursor', 'codex'];
  return [...new Set(parts)];
}

async function fetchTextSafe(url, timeoutMs = 2500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  if (typeof timer.unref === 'function') timer.unref();
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: ctrl.signal,
      headers: {
        accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
        'user-agent': 'thinrule-cli/0.3.0'
      }
    });
    const text = await res.text();
    const headers = {};
    res.headers.forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });
    return { ok: res.ok, status: res.status, headers, body: text.slice(0, 131072) };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function detectFrameworkFromPackageJson(projectDir) {
  const pkgPath = path.join(projectDir, 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const deps = {
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {})
    };
    const names = Object.keys(deps);
    if (Object.prototype.hasOwnProperty.call(deps, 'next')) return 'next';
    if (Object.prototype.hasOwnProperty.call(deps, 'astro')) return 'astro';
    if (Object.prototype.hasOwnProperty.call(deps, 'vite')) return 'vite';
    if (names.some((n) => n === 'storybook' || n.startsWith('@storybook/'))) return 'storybook';
  } catch {
    /* ignore */
  }
  return null;
}

export async function detectFramework(rawUrl, projectDir = '') {
  let targetUrl;
  try {
    targetUrl = new URL(String(rawUrl));
  } catch {
    return 'web';
  }

  const pathname = targetUrl.pathname || '/';
  if (/\/iframe\.html$/i.test(pathname)) {
    return 'storybook';
  }

  const res = await fetchTextSafe(targetUrl.href, 3000);
  if (res) {
    const xPoweredBy = String(res.headers['x-powered-by'] || '');
    const serverHdr = String(res.headers.server || '');
    const body = res.body || '';

    if (
      /__STORYBOOK|storybook-root|sb-show-main|@storybook\/|storybook-manager/i.test(body)
    ) {
      return 'storybook';
    }
    if (
      /next\.js/i.test(xPoweredBy) ||
      /\/_next\/static|__NEXT_DATA__|self\.__next_f|next-route-announcer|data-nextjs/i.test(body)
    ) {
      return 'next';
    }
    if (
      /<astro-island\b|<astro-slot\b|\/_astro\//i.test(body) ||
      /<meta[^>]+name=["']generator["'][^>]+content=["']Astro\b/i.test(body) ||
      /<meta[^>]+content=["']Astro\b[^>]+name=["']generator["']/i.test(body)
    ) {
      return 'astro';
    }
    if (
      /\/@vite\/client|\/@vite\/|\/@react-refresh/i.test(body) ||
      /\bvite\b/i.test(serverHdr)
    ) {
      return 'vite';
    }
  }

  /* Probe Storybook /index.json on target origin */
  const sbRes = await fetchTextSafe(`${targetUrl.origin}/index.json`, 1500);
  if (sbRes && sbRes.ok && sbRes.body) {
    try {
      const parsed = JSON.parse(sbRes.body);
      if (
        parsed &&
        typeof parsed === 'object' &&
        ((parsed.entries && typeof parsed.entries === 'object') ||
          (parsed.stories && typeof parsed.stories === 'object'))
      ) {
        return 'storybook';
      }
    } catch {
      /* not JSON */
    }
  }

  if (projectDir) {
    const fromPkg = detectFrameworkFromPackageJson(projectDir);
    if (fromPkg) return fromPkg;
  }

  return 'web';
}

function readExistingToken(tokenPath) {
  if (!fs.existsSync(tokenPath)) return '';
  try {
    const raw = fs.readFileSync(tokenPath, 'utf8').trim();
    if (raw.length >= 32) return raw;
  } catch {
    /* ignore */
  }
  return '';
}

function writeSecretFile(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    /* non-POSIX ignore */
  }
}

function isThinruleGitignoreEntry(trimmedLine) {
  return (
    trimmedLine === '.thinrule/' ||
    trimmedLine === '.thinrule' ||
    trimmedLine === '/.thinrule/' ||
    trimmedLine === '/.thinrule'
  );
}

function planGitignoreUpdate(gitignorePath) {
  const exists = fs.existsSync(gitignorePath);
  const current = exists ? fs.readFileSync(gitignorePath, 'utf8') : '';
  const lines = current.split(/\r?\n/);
  const alreadyPresent = lines.some((line) => isThinruleGitignoreEntry(line.trim()));
  if (alreadyPresent) {
    return { action: 'unchanged', path: gitignorePath, nextContent: current };
  }
  const eol = current.includes('\r\n') ? '\r\n' : '\n';
  const prefix = current.length === 0 ? '' : current.endsWith('\n') ? current : `${current}${eol}`;
  const trailing = exists && current.length > 0 && !current.endsWith('\n') ? '' : eol;
  const nextContent = `${prefix}${GITIGNORE_MARKER}${eol}${GITIGNORE_ENTRY}${trailing}`;
  return { action: exists ? 'update' : 'create', path: gitignorePath, nextContent };
}

function planGitignoreRemoval(gitignorePath) {
  if (!fs.existsSync(gitignorePath)) {
    return { action: 'unchanged', path: gitignorePath, nextContent: null };
  }
  const current = fs.readFileSync(gitignorePath, 'utf8');
  const eol = current.includes('\r\n') ? '\r\n' : '\n';
  const hadTrailingNewline = current.endsWith(eol);
  const rawLines = hadTrailingNewline ? current.slice(0, -eol.length).split(eol) : current.split(eol);
  const kept = [];
  let changed = false;

  for (let i = 0; i < rawLines.length; i += 1) {
    const trimmed = rawLines[i].trim();
    const hasNext = i + 1 < rawLines.length;
    const nextTrimmed = hasNext ? rawLines[i + 1].trim() : '';

    if (trimmed === GITIGNORE_MARKER && hasNext && isThinruleGitignoreEntry(nextTrimmed)) {
      changed = true;
      i += 1;
      continue;
    }
    kept.push(rawLines[i]);
  }

  if (!changed) {
    return { action: 'unchanged', path: gitignorePath, nextContent: current };
  }

  if (kept.length === 0 || kept.every((l) => l.trim() === '')) {
    return { action: 'delete', path: gitignorePath, nextContent: null };
  }

  return {
    action: 'update',
    path: gitignorePath,
    nextContent: `${kept.join(eol)}${hadTrailingNewline ? eol : ''}`
  };
}

function planClaudeSkillUpdate(skillPath) {
  const desiredContent = buildClaudeSkillMarkdown();
  if (!fs.existsSync(skillPath)) {
    return { action: 'create', path: skillPath, nextContent: desiredContent, warning: '' };
  }
  const existing = fs.readFileSync(skillPath, 'utf8');
  if (!existing.includes(CLAUDE_SKILL_MARKER)) {
    return {
      action: 'skipped',
      path: skillPath,
      nextContent: null,
      warning: `Existing ${CLAUDE_SKILL_REL_PATH} is not managed by Thinrule; skipped to avoid overwriting.`
    };
  }
  if (existing === desiredContent) {
    return { action: 'unchanged', path: skillPath, nextContent: null, warning: '' };
  }
  return { action: 'update', path: skillPath, nextContent: desiredContent, warning: '' };
}

function planClaudeSkillRemoval(skillPath) {
  if (!fs.existsSync(skillPath)) {
    return { action: 'unchanged', path: skillPath, warning: '' };
  }
  const existing = fs.readFileSync(skillPath, 'utf8');
  if (!existing.includes(CLAUDE_SKILL_MARKER)) {
    return {
      action: 'skipped',
      path: skillPath,
      warning: `Existing ${CLAUDE_SKILL_REL_PATH} is not managed by Thinrule; left untouched.`
    };
  }
  return { action: 'delete', path: skillPath, warning: '' };
}

function removeEmptyDirSafe(dirPath) {
  try {
    if (fs.existsSync(dirPath) && fs.readdirSync(dirPath).length === 0) {
      fs.rmdirSync(dirPath);
      return true;
    }
  } catch {
    /* ignore non-empty or permission issues */
  }
  return false;
}

function detectJsonFormatting(rawText) {
  if (!rawText) {
    return { indent: '  ', eol: '\n', hasTrailingNewline: true };
  }
  const eol = rawText.includes('\r\n') ? '\r\n' : '\n';
  const hasTrailingNewline = rawText.endsWith('\n');
  const indentMatch = rawText.match(/\r?\n([ \t]+)"/);
  const indent = indentMatch ? indentMatch[1] : '  ';
  return { indent, eol, hasTrailingNewline };
}

function serializeJsonPreservingFormat(data, fmt) {
  let out = JSON.stringify(data, null, fmt.indent);
  if (fmt.eol === '\r\n') {
    out = out.replace(/\n/g, '\r\n');
  }
  if (fmt.hasTrailingNewline) {
    out += fmt.eol;
  }
  return out;
}

export function isManagedThinruleMcpEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
  if (entry._managedBy === 'thinrule') return true;
  if (typeof entry.url !== 'string' || !entry.url.trim()) return false;
  try {
    const parsed = new URL(entry.url);
    const isLocalHost =
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '::1' ||
      parsed.hostname === '[::1]';
    const isMcpPath = parsed.pathname === '/mcp' || parsed.pathname.endsWith('/mcp');
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && isLocalHost && isMcpPath;
  } catch {
    return false;
  }
}

function planMcpJsonUpdate(filePath, mcpUrl) {
  const exists = fs.existsSync(filePath);
  const rawFile = exists ? fs.readFileSync(filePath, 'utf8') : '';
  const fmt = detectJsonFormatting(rawFile);
  let data = {};
  if (exists) {
    const trimmed = rawFile.trim();
    if (trimmed) {
      try {
        data = JSON.parse(trimmed);
      } catch (err) {
        throw new Error(`Cannot update ${filePath}: invalid JSON (${err.message})`);
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error(`Cannot update ${filePath}: expected top-level JSON object.`);
      }
    }
  }

  const prevServers =
    data.mcpServers && typeof data.mcpServers === 'object' && !Array.isArray(data.mcpServers)
      ? { ...data.mcpServers }
      : {};

  if (
    Object.prototype.hasOwnProperty.call(prevServers, 'thinrule') &&
    !isManagedThinruleMcpEntry(prevServers.thinrule)
  ) {
    return {
      action: 'skipped',
      path: filePath,
      nextData: data,
      nextContent: null,
      preservedServers: Object.keys(prevServers),
      warning: `Existing mcpServers.thinrule in ${filePath} is not managed by Thinrule; skipped to avoid overwriting.`
    };
  }

  const entry = {
    type: 'http',
    url: mcpUrl,
    headers: {
      Authorization: MCP_TOKEN_ENV_PLACEHOLDER
    },
    _managedBy: 'thinrule'
  };

  const nextData = {
    ...data,
    mcpServers: {
      ...prevServers,
      thinrule: entry
    }
  };

  return {
    action: exists ? 'update' : 'create',
    path: filePath,
    nextData,
    nextContent: serializeJsonPreservingFormat(nextData, fmt),
    preservedServers: Object.keys(prevServers).filter((k) => k !== 'thinrule'),
    warning: ''
  };
}

function planMcpJsonRemoval(filePath) {
  if (!fs.existsSync(filePath)) {
    return { action: 'unchanged', path: filePath, nextContent: null, warning: '' };
  }
  const rawFile = fs.readFileSync(filePath, 'utf8');
  const trimmed = rawFile.trim();
  if (!trimmed) {
    return { action: 'unchanged', path: filePath, nextContent: null, warning: '' };
  }
  const fmt = detectJsonFormatting(rawFile);
  let data;
  try {
    data = JSON.parse(trimmed);
  } catch {
    return { action: 'unchanged', path: filePath, nextContent: null, warning: '' };
  }
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    !data.mcpServers ||
    typeof data.mcpServers !== 'object' ||
    !Object.prototype.hasOwnProperty.call(data.mcpServers, 'thinrule')
  ) {
    return { action: 'unchanged', path: filePath, nextContent: null, warning: '' };
  }

  if (!isManagedThinruleMcpEntry(data.mcpServers.thinrule)) {
    return {
      action: 'skipped',
      path: filePath,
      nextContent: null,
      remainingServers: Object.keys(data.mcpServers),
      warning: `Existing mcpServers.thinrule in ${filePath} is not managed by Thinrule; left untouched.`
    };
  }

  const nextServers = { ...data.mcpServers };
  delete nextServers.thinrule;

  const remainingServerNames = Object.keys(nextServers);
  const otherTopLevelKeys = Object.keys(data).filter((k) => k !== 'mcpServers');

  if (remainingServerNames.length === 0 && otherTopLevelKeys.length === 0) {
    return { action: 'delete', path: filePath, nextContent: null, remainingServers: [], warning: '' };
  }

  const nextData = { ...data };
  if (remainingServerNames.length > 0) {
    nextData.mcpServers = nextServers;
  } else {
    delete nextData.mcpServers;
  }

  return {
    action: 'update',
    path: filePath,
    nextContent: serializeJsonPreservingFormat(nextData, fmt),
    remainingServers: remainingServerNames,
    warning: ''
  };
}

export function buildCodexMcpCommand(mcpUrl) {
  return `THINRULE_TOKEN="$(cat .thinrule/token)" codex mcp add thinrule --url ${mcpUrl} --bearer-token-env-var THINRULE_TOKEN`;
}

function titleCaseSlug(seg) {
  return String(seg || '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase())
    .trim();
}

function classifyDiscoveredRoute(routePath, explicitGroup = '') {
  const clean = String(routePath || '/').split('?')[0].split('#')[0] || '/';
  if (clean === '/') {
    return { id: 'home', group: explicitGroup || 'Core', title: 'Home', route: '/' };
  }
  const parts = clean.split('/').filter(Boolean);
  const first = (parts[0] || '').toLowerCase();
  const last = parts[parts.length - 1] || first;
  const authSlugs = new Set(['login', 'signin', 'sign-in', 'signup', 'sign-up', 'register', 'auth', 'forgot-password', 'reset-password']);
  const group =
    explicitGroup ||
    (authSlugs.has(first) || authSlugs.has(last.toLowerCase())
      ? 'Auth'
      : parts.length > 1
        ? titleCaseSlug(parts[0])
        : 'Core');
  const id = slugifyId(parts.join('-')) || 'screen';
  const title = titleCaseSlug(last) || 'Screen';
  return { id, group, title, route: clean };
}

function walkFilesBounded(rootDir, { maxFiles = 140, skipDirs = new Set() } = {}) {
  const results = [];
  if (!rootDir || !fs.existsSync(rootDir)) return results;
  const stack = [rootDir];
  while (stack.length > 0 && results.length < maxFiles) {
    const dir = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      continue;
    }
    for (const ent of entries) {
      if (results.length >= maxFiles) break;
      if (ent.name.startsWith('.') && ent.name !== '.storybook') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (skipDirs.has(ent.name) || ent.name.startsWith('_')) continue;
        stack.push(full);
      } else if (ent.isFile()) {
        results.push(full);
      }
    }
  }
  return results;
}

export function discoverAppScreens(projectDir, initialRoute = '/', framework = 'unknown') {
  const fallback = [
    {
      id: 'home',
      group: 'Core',
      title: framework === 'storybook' ? 'Storybook Entry' : 'Home',
      route: initialRoute || '/'
    }
  ];
  if (!projectDir || framework === 'storybook') return fallback;

  const discovered = [];
  const seenRoutes = new Set();
  const seenIds = new Set();
  const pushRoute = (routePath, explicitGroup = '') => {
    let norm = String(routePath || '').trim();
    if (!norm) return;
    if (!norm.startsWith('/')) norm = `/${norm}`;
    norm = norm.replace(/\/+/g, '/');
    if (norm.length > 1) norm = norm.replace(/\/+$/, '');
    if (norm.includes('*') || norm.includes(':') || norm.includes('[') || norm.includes(']')) return;
    if (/^\/(api|_next|__thinrule|static|assets)\b/i.test(norm)) return;
    if (/\.(css|scss|less|svg|png|jpg|jpeg|webp|ico|json|xml|txt|js|mjs|ts|tsx|map)$/i.test(norm)) return;
    if (seenRoutes.has(norm)) return;
    seenRoutes.add(norm);
    const meta = classifyDiscoveredRoute(norm, explicitGroup);
    let uid = meta.id;
    let n = 2;
    while (seenIds.has(uid)) {
      uid = `${meta.id}-${n++}`;
    }
    seenIds.add(uid);
    discovered.push({ ...meta, id: uid });
  };

  const skipDirs = new Set(['node_modules', '.next', '.git', 'dist', 'build', 'coverage', 'api', 'components', '_components', '__tests__', 'test', 'tests']);
  const isFileRouter = framework === 'next' || framework === 'nuxt' || framework === 'sveltekit' || framework === 'astro';
  const isIgnoredTestOrStoryFile = (fileName) => /\.(test|spec|stories|browser)\./i.test(fileName);

  /* 1. Next.js App Router (src/app or app) */
  if (isFileRouter) {
    for (const appRel of ['src/app', 'app']) {
      const appDir = path.join(projectDir, appRel);
      if (!fs.existsSync(appDir) || !fs.statSync(appDir).isDirectory()) continue;
      const files = walkFilesBounded(appDir, { maxFiles: 160, skipDirs });
      for (const file of files) {
        const base = path.basename(file);
        if (isIgnoredTestOrStoryFile(base)) continue;
        if (!/^page\.(tsx|jsx|ts|js|mdx)$/i.test(base)) continue;
        const relDir = path.relative(appDir, path.dirname(file));
        const rawSegs = relDir ? relDir.split(path.sep).filter(Boolean) : [];
        if (rawSegs.some((s) => s.includes('[') || s.includes(']') || s.startsWith('@') || s === 'api')) continue;
        let groupHint = '';
        const urlSegs = [];
        for (const seg of rawSegs) {
          if (/^\([^)]+\)$/.test(seg)) {
            if (!groupHint) groupHint = titleCaseSlug(seg.slice(1, -1));
          } else {
            urlSegs.push(seg);
          }
        }
        const routePath = urlSegs.length === 0 ? '/' : `/${urlSegs.join('/')}`;
        pushRoute(routePath, groupHint);
      }
      if (discovered.length > 0) break;
    }
  }

  /* 2. File-based Pages Router (src/pages or pages) - ONLY for file-based router frameworks (Next/Nuxt/SvelteKit/Astro) */
  if (isFileRouter && discovered.length === 0) {
    for (const pagesRel of ['src/pages', 'pages']) {
      const pagesDir = path.join(projectDir, pagesRel);
      if (!fs.existsSync(pagesDir) || !fs.statSync(pagesDir).isDirectory()) continue;
      const files = walkFilesBounded(pagesDir, { maxFiles: 120, skipDirs });
      for (const file of files) {
        const base = path.basename(file);
        if (isIgnoredTestOrStoryFile(base)) continue;
        if (!/\.(tsx|jsx|ts|js)$/i.test(base)) continue;
        if (/^(_app|_document|_error|404|500)\./i.test(base)) continue;
        const rel = path.relative(pagesDir, file).replace(/\.(tsx|jsx|ts|js)$/i, '');
        const segs = rel.split(path.sep).filter(Boolean);
        if (segs.some((s) => s.includes('[') || s.includes(']') || s.startsWith('_') || s === 'api')) continue;
        if (segs[segs.length - 1] === 'index') segs.pop();
        pushRoute(segs.length === 0 ? '/' : `/${segs.join('/')}`);
      }
      if (discovered.length > 0) break;
    }
  }

  /* 3. React Router (<Route path="..."> and createBrowserRouter path: "...") in src/ */
  if (discovered.length <= 1) {
    const srcDir = path.join(projectDir, 'src');
    if (fs.existsSync(srcDir) && fs.statSync(srcDir).isDirectory()) {
      const srcFiles = walkFilesBounded(srcDir, { maxFiles: 120, skipDirs });
      for (const file of srcFiles) {
        if (!/\.(tsx|jsx|ts|js)$/i.test(file) || isIgnoredTestOrStoryFile(path.basename(file))) continue;
        let stat;
        try {
          stat = fs.statSync(file);
        } catch {
          continue;
        }
        if (stat.size > 256 * 1024) continue;
        let text = '';
        try {
          text = fs.readFileSync(file, 'utf8');
        } catch {
          continue;
        }
        if (!/(?:<Route\b|createBrowserRouter|createHashRouter|useRoutes)/i.test(text)) continue;
        const jsxRe = /<Route\b[^>]*\bpath\s*=\s*["'`]([^"'`]+)["'`]/g;
        let m;
        while ((m = jsxRe.exec(text)) !== null) {
          const cand = String(m[1] || '').trim();
          if (cand && !/\s/.test(cand) && !cand.includes('://')) {
            pushRoute(cand);
          }
        }
        if (/(?:createBrowserRouter|createHashRouter|useRoutes)/.test(text)) {
          const objRe = /\bpath\s*:\s*["'`]([^"'`]+)["'`]/g;
          while ((m = objRe.exec(text)) !== null) {
            const cand = String(m[1] || '').trim();
            if (cand && !/\s/.test(cand) && !cand.includes('://')) {
              pushRoute(cand);
            }
          }
        }
      }
    }
  }

  if (discovered.length === 0) return fallback;
  const homeIdx = discovered.findIndex((s) => s.route === (initialRoute || '/'));
  let homeEntry = fallback[0];
  if (homeIdx !== -1) {
    [homeEntry] = discovered.splice(homeIdx, 1);
  }
  discovered.sort((a, b) => a.route.localeCompare(b.route));
  return [homeEntry, ...discovered].slice(0, 15);
}

function detectStorybookRepoSetup(projectDir) {
  if (!projectDir) return { hasConfig: false, hasScript: false };
  const hasConfig = fs.existsSync(path.join(projectDir, '.storybook'));
  let hasScript = false;
  const pkgPath = path.join(projectDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      hasScript = Boolean(pkg?.scripts?.storybook || pkg?.scripts?.['build-storybook']);
    } catch {
      /* ignore invalid package.json */
    }
  }
  return { hasConfig, hasScript };
}

async function probeLiveStorybookUrl(candidateOrigin = 'http://127.0.0.1:6006', timeoutMs = 1200) {
  const res = await fetchTextSafe(`${candidateOrigin.replace(/\/+$/, '')}/index.json`, timeoutMs);
  if (!res || !res.ok || res.status !== 200) return '';
  try {
    const parsed = JSON.parse(res.body || '{}');
    if (parsed && typeof parsed === 'object' && (parsed.entries || parsed.stories)) {
      return candidateOrigin.replace(/\/+$/, '');
    }
  } catch {
    /* not valid storybook index.json */
  }
  return '';
}

export async function runInit(options = {}) {
  const rawUrl = String(options.url || '').trim();
  if (!rawUrl) {
    throw new Error('thinrule init requires --url <url> (e.g. --url http://127.0.0.1:5173).');
  }

  let targetUrl;
  try {
    targetUrl = new URL(rawUrl);
    if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
      throw new Error(`Unsupported protocol: ${targetUrl.protocol}`);
    }
  } catch (err) {
    throw new Error(`Invalid --url "${rawUrl}": ${err.message}`);
  }

  const projectDir = path.resolve(options.dir || process.cwd());
  const dryRun = Boolean(options.dryRun);
  const boardPort = parsePort(options.port, 4195);
  const defaultProxyPort = boardPort === 0 ? 0 : boardPort + 1;
  const proxyPort = options.proxyPort !== undefined ? parsePort(options.proxyPort, defaultProxyPort) : defaultProxyPort;
  const clients = normalizeClients(options.client);
  const boardOrigin = `http://127.0.0.1:${boardPort || 4195}`;
  const mcpUrl = `http://127.0.0.1:${boardPort || 4195}/mcp`;

  const doctorReport = await runDoctor({
    url: targetUrl.href,
    boardOrigin,
    proxyPort: proxyPort || 4196,
    skipPlaywright: true
  });

  const framework = await detectFramework(targetUrl.href, projectDir);

  const configPath = path.join(projectDir, 'thinrule.config.json');
  const thinruleDir = path.join(projectDir, '.thinrule');
  const threadsDir = path.join(thinruleDir, 'threads');
  const shotsDir = path.join(thinruleDir, 'shots');
  const tokenPath = path.join(thinruleDir, 'token');
  const gitignorePath = path.join(projectDir, '.gitignore');
  const claudeSkillPath = path.join(projectDir, CLAUDE_SKILL_REL_PATH);

  let existingConfig = null;
  if (fs.existsSync(configPath)) {
    try {
      existingConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch (err) {
      throw new Error(`Existing ${configPath} contains invalid JSON: ${err.message}`);
    }
  }

  const initialRoute = `${targetUrl.pathname || '/'}${targetUrl.search || ''}`;
  const resolvedName =
    options.name && String(options.name).trim()
      ? String(options.name).trim()
      : existingConfig?.project?.name || inferProjectName(projectDir, '');
  const resolvedId = existingConfig?.project?.id || slugifyId(resolvedName);

  const existingScreens =
    Array.isArray(existingConfig?.screens) && existingConfig.screens.length > 0 ? existingConfig.screens : null;
  const discoveredScreens = existingScreens ? [] : discoverAppScreens(projectDir, initialRoute, framework);
  const screens = existingScreens || discoveredScreens;

  const rawStorybookUrl = String(options.storybookUrl || '').trim();
  let storybookUrl = '';
  let storybookDetectedHint = '';
  if (rawStorybookUrl) {
    try {
      const sbParsed = new URL(rawStorybookUrl);
      if (sbParsed.protocol !== 'http:' && sbParsed.protocol !== 'https:') {
        throw new Error(`Unsupported protocol: ${sbParsed.protocol}`);
      }
      storybookUrl = sbParsed.origin;
    } catch (err) {
      throw new Error(`Invalid --storybook-url "${rawStorybookUrl}": ${err.message}`);
    }
  } else if (framework === 'storybook') {
    storybookUrl = targetUrl.origin;
  }

  let detectedStorybookIndexPath = '';
  if (!storybookUrl) {
    const staticCandidates = [
      path.join(projectDir, 'storybook-static', 'index.json'),
      path.join(projectDir, 'dist', 'storybook', 'index.json'),
    ];
    for (const cand of staticCandidates) {
      if (fs.existsSync(cand)) {
        detectedStorybookIndexPath = path.relative(projectDir, cand);
        break;
      }
    }
  }

  if (!storybookUrl && !detectedStorybookIndexPath) {
    const sbSetup = detectStorybookRepoSetup(projectDir);
    if (sbSetup.hasConfig || sbSetup.hasScript) {
      const liveSb = await probeLiveStorybookUrl('http://127.0.0.1:6006', 1200);
      if (liveSb) {
        storybookUrl = liveSb;
      } else {
        storybookDetectedHint = `Storybook detected (${sbSetup.hasConfig ? '.storybook/' : 'package.json scripts.storybook'}). Start Storybook and re-run: thinrule init --url ${targetUrl.origin} --storybook-url http://127.0.0.1:6006`;
      }
    }
  }

  const storybookMaxStories = Number(existingConfig?.project?.storybookMaxStories) || 500;
  let storybookTruncatedHint = '';
  if (storybookUrl) {
    const sbIndexRes = await fetchTextSafe(`${storybookUrl.replace(/\/+$/, '')}/index.json`, 1500);
    if (sbIndexRes && sbIndexRes.ok && sbIndexRes.body) {
      try {
        const parsedSb = JSON.parse(sbIndexRes.body);
        const rawEntries = parsedSb?.entries || parsedSb?.stories || {};
        const totalStories = Object.values(rawEntries).filter((e) => e && (!e.type || e.type === 'story')).length;
        if (totalStories > storybookMaxStories) {
          storybookTruncatedHint = `Storybook has ${totalStories} stories; Thinrule imports up to ${storybookMaxStories} by default. Set "storybookMaxStories": ${Math.min(2000, totalStories)} in thinrule.config.json to import more.`;
        }
      } catch {
        /* ignore invalid storybook index */
      }
    }
  } else if (detectedStorybookIndexPath) {
    try {
      const parsedSb = JSON.parse(fs.readFileSync(path.join(projectDir, detectedStorybookIndexPath), 'utf8'));
      const rawEntries = parsedSb?.entries || parsedSb?.stories || {};
      const totalStories = Object.values(rawEntries).filter((e) => e && (!e.type || e.type === 'story')).length;
      if (totalStories > storybookMaxStories) {
        storybookTruncatedHint = `Storybook has ${totalStories} stories; Thinrule imports up to ${storybookMaxStories} by default. Set "storybookMaxStories": ${Math.min(2000, totalStories)} in thinrule.config.json to import more.`;
      }
    } catch {
      /* ignore invalid static storybook index */
    }
  }

  const defaultRulesFile = path.join(projectDir, 'thinrule.rules.md');
  const existingRulesPath = existingConfig?.project?.rulesPath
    ? String(existingConfig.project.rulesPath)
    : fs.existsSync(defaultRulesFile)
      ? 'thinrule.rules.md'
      : '';

  const nextConfig = {
    ...(existingConfig && typeof existingConfig === 'object' ? existingConfig : {}),
    version: Number(existingConfig?.version) || 1,
    project: {
      ...(existingConfig?.project && typeof existingConfig.project === 'object' ? existingConfig.project : {}),
      id: resolvedId,
      name: resolvedName,
      upstreamUrl: targetUrl.origin,
      boardPort,
      proxyPort,
      framework,
      stateGateMode: existingConfig?.project?.stateGateMode || 'off',
      ...(storybookUrl ? { storybookUrl } : {}),
      ...(!storybookUrl && detectedStorybookIndexPath && !existingConfig?.project?.storybookIndexPath
        ? { storybookIndexPath: detectedStorybookIndexPath }
        : {}),
      ...(existingRulesPath ? { rulesPath: existingRulesPath } : {}),
    },
    screens
  };
  const nextConfigContent = `${JSON.stringify(nextConfig, null, 2)}\n`;

  const existingToken = readExistingToken(tokenPath);
  const token = existingToken || (dryRun ? '<generated-32-byte-hex-token>' : crypto.randomBytes(32).toString('hex'));
  const tokenAction = existingToken ? 'preserved' : 'create';

  const gitignorePlan = planGitignoreUpdate(gitignorePath);
  const mcpPlans = [];
  let claudeSkillPlan = null;
  let codexCommand = '';

  for (const client of clients) {
    if (client === 'claude') {
      mcpPlans.push({
        client: 'claude',
        ...planMcpJsonUpdate(path.join(projectDir, '.mcp.json'), mcpUrl)
      });
      claudeSkillPlan = planClaudeSkillUpdate(claudeSkillPath);
    } else if (client === 'cursor') {
      mcpPlans.push({
        client: 'cursor',
        ...planMcpJsonUpdate(path.join(projectDir, '.cursor', 'mcp.json'), mcpUrl)
      });
    } else if (client === 'codex') {
      codexCommand = buildCodexMcpCommand(mcpUrl);
    }
  }

  const actions = [];
  const warnings = [];
  if (storybookDetectedHint) warnings.push(storybookDetectedHint);
  if (storybookTruncatedHint) warnings.push(storybookTruncatedHint);
  actions.push(
    `${existingConfig ? 'update' : 'create'} thinrule.config.json (${existingScreens ? `screens preserved: ${screens.length}` : `auto-discovered ${screens.length} screen${screens.length === 1 ? '' : 's'}`})`
  );
  actions.push(`${tokenAction === 'create' ? 'create' : 'keep'} .thinrule/ (threads/, shots/, token mode 0600)`);
  actions.push(`${gitignorePlan.action} .gitignore`);
  for (const mp of mcpPlans) {
    const rel = path.relative(projectDir, mp.path);
    if (mp.action === 'skipped') {
      actions.push(`skip ${rel} (existing non-Thinrule mcpServers.thinrule preserved)`);
      if (mp.warning) warnings.push(mp.warning);
    } else {
      actions.push(`${mp.action} ${rel} (mcpServers.thinrule with \${THINRULE_TOKEN} placeholder)`);
    }
  }
  if (claudeSkillPlan) {
    if (claudeSkillPlan.action === 'skipped') {
      actions.push(`skip ${CLAUDE_SKILL_REL_PATH} (existing non-Thinrule skill preserved)`);
      if (claudeSkillPlan.warning) warnings.push(claudeSkillPlan.warning);
    } else {
      actions.push(`${claudeSkillPlan.action} ${CLAUDE_SKILL_REL_PATH} (Claude Code Agent Pack)`);
    }
  }
  if (codexCommand) {
    actions.push('print codex mcp add command (global Codex config untouched)');
  }

  if (!dryRun) {
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(configPath, nextConfigContent, 'utf8');
    fs.mkdirSync(threadsDir, { recursive: true });
    fs.mkdirSync(shotsDir, { recursive: true });
    if (tokenAction === 'create') {
      writeSecretFile(tokenPath, `${token}\n`);
    } else {
      try {
        fs.chmodSync(tokenPath, 0o600);
      } catch {
        /* non-POSIX ignore */
      }
    }
    if (gitignorePlan.action !== 'unchanged') {
      fs.writeFileSync(gitignorePath, gitignorePlan.nextContent, 'utf8');
    }
    for (const mp of mcpPlans) {
      if (mp.action === 'skipped' || !mp.nextContent) continue;
      fs.mkdirSync(path.dirname(mp.path), { recursive: true });
      fs.writeFileSync(mp.path, mp.nextContent, 'utf8');
    }
    if (claudeSkillPlan && claudeSkillPlan.action !== 'skipped' && claudeSkillPlan.nextContent) {
      fs.mkdirSync(path.dirname(claudeSkillPlan.path), { recursive: true });
      fs.writeFileSync(claudeSkillPlan.path, claudeSkillPlan.nextContent, 'utf8');
    }
  }

  return {
    ok: true,
    dryRun,
    projectDir,
    configPath,
    thinruleDir,
    tokenPath,
    token: dryRun ? '' : token,
    framework,
    doctor: doctorReport,
    config: nextConfig,
    mcpUrl,
    boardOrigin,
    clients,
    mcpPlans: mcpPlans.map(({ client, action, path: filePath, preservedServers, warning }) => ({
      client,
      action,
      path: filePath,
      preservedServers,
      warning
    })),
    claudeSkillPath: claudeSkillPlan ? claudeSkillPlan.path : '',
    claudeSkillAction: claudeSkillPlan ? claudeSkillPlan.action : 'none',
    gitignoreAction: gitignorePlan.action,
    codexCommand,
    actions,
    warnings
  };
}

export function formatInitReport(result) {
  const lines = [
    `Thinrule Init${result.dryRun ? ' (DRY RUN - no files written)' : ''}`,
    `  Project:   ${result.config.project.name} (${result.config.project.id})`,
    `  Upstream:  ${result.config.project.upstreamUrl}`,
    `  Framework: ${result.framework}`,
    ...(result.config.project.storybookUrl
      ? [`  Storybook: ${result.config.project.storybookUrl} (auto-imported into Storybook tab)`]
      : result.config.project.storybookIndexPath
        ? [`  Storybook: ${result.config.project.storybookIndexPath} (static build)`]
        : []),
    `  Doctor:    ${result.doctor.verdict} - ${result.doctor.reason}`,
    `  Board:     ${result.boardOrigin}`,
    `  MCP URL:   ${result.mcpUrl}`,
    `  MCP Auth:  export THINRULE_TOKEN=$(cat .thinrule/token)`,
    '',
    result.dryRun ? 'Planned Changes:' : 'Applied Changes:'
  ];

  for (const act of result.actions) {
    lines.push(`  - ${act}`);
  }

  if (Array.isArray(result.warnings) && result.warnings.length > 0) {
    lines.push('', 'Warnings:');
    for (const warn of result.warnings) {
      lines.push(`  ! ${warn}`);
    }
  }

  if (result.dryRun) {
    lines.push('', 'Preview thinrule.config.json:', JSON.stringify(result.config, null, 2));
  }

  if (result.codexCommand) {
    lines.push('', 'Run this command to register Thinrule in Codex (global config is never edited silently):');
    lines.push(`  ${result.codexCommand}`);
  }

  if (!result.dryRun) {
    lines.push('', 'Next steps:');
    lines.push('  export THINRULE_TOKEN=$(cat .thinrule/token)');
    lines.push('  thinrule start');
  }

  return lines.join('\n');
}

export function runRemove(options = {}) {
  const projectDir = path.resolve(options.dir || process.cwd());
  const dryRun = Boolean(options.dryRun);

  const configPath = path.join(projectDir, 'thinrule.config.json');
  const thinruleDir = path.join(projectDir, '.thinrule');
  const claudeMcpPath = path.join(projectDir, '.mcp.json');
  const claudeSkillPath = path.join(projectDir, CLAUDE_SKILL_REL_PATH);
  const claudeSkillDir = path.dirname(claudeSkillPath);
  const claudeSkillsParentDir = path.dirname(claudeSkillDir);
  const claudeRootDir = path.dirname(claudeSkillsParentDir);
  const cursorDir = path.join(projectDir, '.cursor');
  const cursorMcpPath = path.join(cursorDir, 'mcp.json');
  const gitignorePath = path.join(projectDir, '.gitignore');

  const actions = [];
  const warnings = [];
  const configExists = fs.existsSync(configPath);
  const thinruleDirExists = fs.existsSync(thinruleDir);
  const claudePlan = planMcpJsonRemoval(claudeMcpPath);
  const claudeSkillPlan = planClaudeSkillRemoval(claudeSkillPath);
  const cursorPlan = planMcpJsonRemoval(cursorMcpPath);
  const gitignorePlan = planGitignoreRemoval(gitignorePath);

  if (configExists) actions.push('delete thinrule.config.json');
  if (thinruleDirExists) actions.push('delete .thinrule/');
  if (claudePlan.action === 'skipped') {
    actions.push('skip .mcp.json (non-Thinrule mcpServers.thinrule left untouched)');
    if (claudePlan.warning) warnings.push(claudePlan.warning);
  } else if (claudePlan.action !== 'unchanged') {
    actions.push(
      claudePlan.action === 'delete'
        ? 'delete .mcp.json (only thinrule was configured)'
        : 'update .mcp.json (removed mcpServers.thinrule, preserved other servers)'
    );
  }
  if (claudeSkillPlan.action === 'skipped') {
    actions.push(`skip ${CLAUDE_SKILL_REL_PATH} (non-Thinrule skill left untouched)`);
    if (claudeSkillPlan.warning) warnings.push(claudeSkillPlan.warning);
  } else if (claudeSkillPlan.action === 'delete') {
    actions.push(`delete ${CLAUDE_SKILL_REL_PATH} (Claude Code Agent Pack)`);
  }
  if (cursorPlan.action === 'skipped') {
    actions.push('skip .cursor/mcp.json (non-Thinrule mcpServers.thinrule left untouched)');
    if (cursorPlan.warning) warnings.push(cursorPlan.warning);
  } else if (cursorPlan.action !== 'unchanged') {
    actions.push(
      cursorPlan.action === 'delete'
        ? 'delete .cursor/mcp.json (only thinrule was configured)'
        : 'update .cursor/mcp.json (removed mcpServers.thinrule, preserved other servers)'
    );
  }
  if (gitignorePlan.action !== 'unchanged') {
    actions.push(
      gitignorePlan.action === 'delete'
        ? 'delete .gitignore (contained only managed .thinrule/ block)'
        : 'update .gitignore (removed managed .thinrule/ block, preserved other rules)'
    );
  }

  if (!dryRun) {
    if (configExists) fs.rmSync(configPath, { force: true });
    if (thinruleDirExists) fs.rmSync(thinruleDir, { recursive: true, force: true });

    if (claudePlan.action === 'delete') {
      fs.rmSync(claudeMcpPath, { force: true });
    } else if (claudePlan.action === 'update') {
      fs.writeFileSync(claudeMcpPath, claudePlan.nextContent, 'utf8');
    }

    if (claudeSkillPlan.action === 'delete') {
      fs.rmSync(claudeSkillPath, { force: true });
      if (removeEmptyDirSafe(claudeSkillDir)) {
        if (removeEmptyDirSafe(claudeSkillsParentDir)) {
          removeEmptyDirSafe(claudeRootDir);
        }
      }
    }

    if (cursorPlan.action === 'delete') {
      fs.rmSync(cursorMcpPath, { force: true });
      removeEmptyDirSafe(cursorDir);
    } else if (cursorPlan.action === 'update') {
      fs.writeFileSync(cursorMcpPath, cursorPlan.nextContent, 'utf8');
    }

    if (gitignorePlan.action === 'delete') {
      fs.rmSync(gitignorePath, { force: true });
    } else if (gitignorePlan.action === 'update') {
      fs.writeFileSync(gitignorePath, gitignorePlan.nextContent, 'utf8');
    }
  }

  return {
    ok: true,
    dryRun,
    projectDir,
    actions,
    warnings,
    removedConfig: configExists,
    removedDataDir: thinruleDirExists,
    claudeAction: claudePlan.action,
    claudeSkillAction: claudeSkillPlan.action,
    cursorAction: cursorPlan.action,
    gitignoreAction: gitignorePlan.action
  };
}

export function formatRemoveReport(result) {
  const lines = [`Thinrule Remove${result.dryRun ? ' (DRY RUN - no files changed)' : ''}`];
  if (result.actions.length === 0) {
    lines.push('  Nothing to remove (no Thinrule files found in this directory).');
  } else {
    for (const act of result.actions) {
      lines.push(`  - ${act}`);
    }
  }
  if (Array.isArray(result.warnings) && result.warnings.length > 0) {
    lines.push('', 'Warnings:');
    for (const warn of result.warnings) {
      lines.push(`  ! ${warn}`);
    }
  }
  return lines.join('\n');
}

export async function startProjectBoard(options = {}) {
  const projectDir = path.resolve(options.dir || process.cwd());
  const configPath = path.join(projectDir, 'thinrule.config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error(
      `Missing thinrule.config.json in ${projectDir}. Run: thinrule init --url http://127.0.0.1:5173`
    );
  }

  let projectConfig;
  try {
    projectConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (err) {
    throw new Error(`Invalid JSON in ${configPath}: ${err.message}`);
  }

  const thinruleDir = path.join(projectDir, '.thinrule');
  const threadsDir = path.join(thinruleDir, 'threads');
  const shotsDir = path.join(thinruleDir, 'shots');
  const tokenPath = path.join(thinruleDir, 'token');
  fs.mkdirSync(threadsDir, { recursive: true });
  fs.mkdirSync(shotsDir, { recursive: true });

  let localBearerToken = readExistingToken(tokenPath);
  if (!localBearerToken) {
    localBearerToken = crypto.randomBytes(32).toString('hex');
    writeSecretFile(tokenPath, `${localBearerToken}\n`);
  }

  const host = String(options.host || '127.0.0.1');
  const port =
    options.port !== undefined
      ? parsePort(options.port, 4195)
      : parsePort(projectConfig?.project?.boardPort, 4195);
  const proxyPort =
    options.proxyPort !== undefined
      ? parsePort(options.proxyPort, 0)
      : projectConfig?.project?.proxyPort !== undefined
        ? parsePort(projectConfig.project.proxyPort, 0)
        : 0;

  let createBoardServer;
  try {
    ({ createBoardServer } = await import('../board/server.mjs'));
  } catch (err) {
    if (err && (err.code === 'ERR_MODULE_NOT_FOUND' || err.code === 'ENOENT')) {
      throw new Error(
        'Thinrule board server (packages/board) is not installed. The paid Thinrule package (https://thinrule.com) is required for `thinrule start`. For free MIT checks, run `npx thinrule-bridge doctor` or `npx thinrule-bridge inspect`.'
      );
    }
    throw err;
  }

  const labInstalled = hasDesignSystemLabInstalled();
  if (options.lab && !labInstalled) {
    throw new Error(
      'Thinrule Design System Lab (packages/ds-lab) is not installed in this build.'
    );
  }

  const surfaceProfile = !labInstalled
    ? 'board'
    : options.lab
      ? 'full'
      : typeof options.surfaceProfile === 'string' && options.surfaceProfile.trim()
        ? options.surfaceProfile.trim().toLowerCase()
        : 'board';

  const board = createBoardServer({
    ...(options.boardOptions || {}),
    host,
    port,
    proxyPort,
    dataDir: thinruleDir,
    shotsDir,
    configPath,
    projectConfig,
    localBearerToken,
    surfaceProfile: options.boardOptions?.surfaceProfile || surfaceProfile,
    autoCaptureThumbnails: options.autoCaptureThumbnails !== false && process.env.THINRULE_SKIP_AUTO_CAPTURE !== '1',
  });

  const info = await board.start();
  const summaries = board.getProjectSummaries();
  const primary = summaries[0] || {
    id: projectConfig?.project?.id || 'app',
    title: projectConfig?.project?.name || 'App',
    screenCount: 0,
    openCommentsCount: 0,
    readyForReviewCount: 0
  };
  const mcpUrl = `${info.url}/mcp`;

  return {
    board,
    info,
    mcpUrl,
    tokenPath,
    localBearerToken,
    summary: primary,
    stop: () => board.stop()
  };
}

export function formatStartBanner(started) {
  const proxyLine =
    started.info.proxies && started.info.proxies.length > 0
      ? started.info.proxies.map((p) => `${p.url} -> ${p.upstream}`).join(', ')
      : 'none (static/demo preview)';

  const sbLine =
    started.info.storybookProxies && started.info.storybookProxies.length > 0
      ? started.info.storybookProxies
          .map((p) => {
            const countLabel =
              Number(p.totalStoriesCount) > Number(p.storiesCount)
                ? `${p.storiesCount} of ${p.totalStoriesCount} stories (raise project.storybookMaxStories in thinrule.config.json to import more)`
                : `${p.storiesCount} stories`;
            return `${p.url} -> ${p.upstream} (${countLabel})`;
          })
          .join(', ')
      : started.summary.storybookAvailable
        ? 'static storybook mounted'
        : '';

  return [
    `Thinrule running for ${started.summary.title} (${started.summary.id})`,
    `  Board URL: ${started.info.url}`,
    `  Proxy URL: ${proxyLine}`,
    ...(sbLine ? [`  Storybook: ${sbLine}`] : []),
    `  MCP URL:   ${started.mcpUrl} (local Bearer token: ${started.tokenPath})`,
    ...(started.board?.surfaceProfile ? [`  Profile:   ${started.board.surfaceProfile}`] : []),
    ...(started.board?.dsLabMounted && started.board?.surfaceProfile === 'full'
      ? [`  DS Lab:    ${started.info.url}/lab/`]
      : []),
    ...(started.summary.hasProjectRules
      ? ['  Rules:     thinrule.rules.md active (delivered automatically via MCP board_get_rules)']
      : []),
    `  Queue:     ${started.summary.openCommentsCount} open (${started.summary.readyForReviewCount} ready for review) across ${started.summary.screenCount} screen(s)`,
    ...(isFreeBuildInstalled()
      ? ['  GitHub:    https://github.com/Thinrule/thinrule (star if Thinrule saved you a review cycle)']
      : []),
  ].join('\n');
}

export async function startDemoBoard(options = {}) {
  const host = String(options.host || '127.0.0.1');
  const port = options.port !== undefined ? parsePort(options.port, 4195) : 4195;
  const demoDir = options.dir
    ? path.resolve(options.dir)
    : path.join(os.homedir(), '.thinrule', 'demo');

  if (options.reset && fs.existsSync(demoDir)) {
    fs.rmSync(demoDir, { recursive: true, force: true });
  }
  fs.mkdirSync(demoDir, { recursive: true });
  const shotsDir = path.join(demoDir, 'shots');
  fs.mkdirSync(shotsDir, { recursive: true });

  const tokenPath = path.join(demoDir, 'token');
  let localBearerToken = readExistingToken(tokenPath);
  if (!localBearerToken) {
    localBearerToken = crypto.randomBytes(32).toString('hex');
    writeSecretFile(tokenPath, `${localBearerToken}\n`);
  }

  let createBoardServer;
  try {
    ({ createBoardServer } = await import('../board/server.mjs'));
  } catch (err) {
    if (err && (err.code === 'ERR_MODULE_NOT_FOUND' || err.code === 'ENOENT')) {
      throw new Error(
        'Thinrule board server (packages/board) is not installed. The paid Thinrule package (https://thinrule.com) is required for `thinrule demo`.'
      );
    }
    throw err;
  }

  const board = createBoardServer({
    ...(options.boardOptions || {}),
    host,
    port,
    dataDir: demoDir,
    shotsDir,
    localBearerToken,
    surfaceProfile: options.boardOptions?.surfaceProfile || 'board',
    autoCaptureThumbnails: options.autoCaptureThumbnails !== false && process.env.THINRULE_SKIP_AUTO_CAPTURE !== '1',
  });

  const info = await board.start();
  const summaries = board.getProjectSummaries();
  const primary = summaries[0] || {
    id: 'demo',
    title: 'Relay Cloud',
    screenCount: 0,
    openCommentsCount: 0,
    readyForReviewCount: 0,
  };
  const mcpUrl = `${info.url}/mcp`;

  return {
    board,
    info,
    mcpUrl,
    tokenPath,
    localBearerToken,
    summary: primary,
    isDemo: true,
    stop: () => board.stop(),
  };
}

export async function captureProjectThumbnails(options = {}) {
  const projectDir = path.resolve(options.dir || process.cwd());
  const configPath = path.join(projectDir, 'thinrule.config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error(
      `Missing thinrule.config.json in ${projectDir}. Run: thinrule init --url http://127.0.0.1:5173`
    );
  }
  const projectConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const thinruleDir = path.join(projectDir, '.thinrule');
  const shotsDir = path.join(thinruleDir, 'shots');
  fs.mkdirSync(shotsDir, { recursive: true });

  const { captureScreenThumbnails } = await import('../board/thumbnail-capture.mjs');
  const { createBridgeProxy } = await import('../bridge/proxy.mjs');
  const upstreamUrl = String(projectConfig?.project?.upstreamUrl || '').trim();
  const screens = Array.isArray(projectConfig?.screens) ? projectConfig.screens : [];

  let proxy = null;
  let proxyUrl = '';
  try {
    if (upstreamUrl) {
      proxy = createBridgeProxy({
        upstream: upstreamUrl,
        host: '127.0.0.1',
        port: 0,
        boardOrigin: 'http://127.0.0.1:4195',
      });
      const info = await proxy.start();
      proxyUrl = info.url.replace(/\/+$/, '');
    }
    const result = await captureScreenThumbnails({
      screens,
      shotsDir,
      force: options.force !== false,
      resolveScreenUrl: (sc) => {
        const route = String(sc.liveAppUrl || sc.route || '/').trim();
        if (/^https?:\/\//i.test(route)) return route;
        if (proxyUrl) return `${proxyUrl}${route.startsWith('/') ? route : `/${route}`}`;
        return '';
      },
    });
    return { ...result, shotsDir, totalScreens: screens.length };
  } finally {
    if (proxy) await proxy.stop().catch(() => {});
  }
}

export async function startDesignSystemLab(options = {}) {
  const host = String(options.host || '127.0.0.1');
  const port = options.port !== undefined ? parsePort(options.port, 4197) : 4197;
  const proxyPort = options.proxyPort !== undefined ? parsePort(options.proxyPort, 0) : 0;

  let createDsLabWorkbench;
  try {
    ({ createDsLabWorkbench } = await import('../ds-lab/workbench.mjs'));
  } catch (err) {
    if (err && (err.code === 'ERR_MODULE_NOT_FOUND' || err.code === 'ENOENT')) {
      throw new Error(
        'Thinrule Design System Lab (packages/ds-lab) is not installed in this build.'
      );
    }
    throw err;
  }

  const workbenchOptions = {
    host,
    port,
    proxyPort,
    storybookProxyPort: 0,
  };
  if (options.dataDir) {
    workbenchOptions.dataDir = path.resolve(options.dataDir);
  }
  if (options.dir) {
    const candidateConfig = path.join(path.resolve(options.dir), 'thinrule.config.json');
    if (fs.existsSync(candidateConfig)) {
      workbenchOptions.configPath = candidateConfig;
    }
  }

  const lab = createDsLabWorkbench(workbenchOptions);
  const info = await lab.start();
  return {
    lab,
    info,
    stop: () => lab.stop(),
  };
}

export function isFreeBuildInstalled() {
  return !fs.existsSync(path.resolve(__dirname, '../board/editions/core.mjs'));
}

export function hasDesignSystemLabInstalled() {
  const dsLabServerPath = path.resolve(__dirname, '../ds-lab/server.mjs');
  const proClientPath = path.resolve(__dirname, '../board/pro/token-lab-pro-client.js');
  return fs.existsSync(dsLabServerPath) && fs.existsSync(proClientPath);
}

export async function detectRunningLocalDevServers(
  ports = [5173, 3000, 4321, 5174, 3001, 8080, 4000],
  timeoutMs = 220
) {
  const probes = ports.map(async (port) => {
    const url = `http://127.0.0.1:${port}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const resp = await fetch(url, { method: 'GET', redirect: 'manual', signal: ctrl.signal });
      if (resp && resp.status > 0 && resp.status < 500) {
        return url;
      }
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  });
  const results = await Promise.all(probes);
  return results.filter(Boolean);
}

export function formatCliHelp() {
  const isFree = isFreeBuildInstalled();
  const labInstalled = !isFree && hasDesignSystemLabInstalled();
  if (isFree) {
    return [
      `thinrule v${readPackageVersion()} (Free · MIT) - Inspect your running UI on a visual 2D map, drop DOM pins, edit copy inline, and hand off tasks to your coding agent.`,
      '',
      'Usage:',
      '  thinrule [start] [--dir <dir>] [--port <port>] [--proxy-port <port>] [--host 127.0.0.1]',
      '  thinrule init --url <url> [--client claude|cursor|codex|all|none] [--port 4195] [--name <name>] [--dir <dir>] [--dry-run]',
      '  thinrule demo [--port 4195] [--host 127.0.0.1] [--reset]',
      '  thinrule remove [--dir <dir>] [--dry-run]',
      '  thinrule doctor --url <url> [--json] [--issue] [--skip-playwright]',
      '  thinrule inspect --url <url> [--port 4198] [--proxy-port 0]',
      '',
      'Zero-config:',
      '  Running `npx thinrule` with no thinrule.config.json starts the interactive demo right away.',
      '',
      'Flags:',
      '  --help, -h       Show help',
      '  --version, -v    Show version',
      '',
      'Docs & Pro: https://thinrule.com'
    ].join('\n');
  }
  return [
    `thinrule v${readPackageVersion()} - Pin UI feedback directly on your running app. Compare A/B fixes side by side. Send exact context to your coding agent.`,
    '',
    'Usage:',
    labInstalled
      ? '  thinrule [start] [--lab] [--dir <dir>] [--port <port>] [--proxy-port <port>] [--host 127.0.0.1]'
      : '  thinrule [start] [--dir <dir>] [--port <port>] [--proxy-port <port>] [--host 127.0.0.1]',
    '  thinrule demo [--port 4195] [--host 127.0.0.1] [--reset]',
    '  thinrule capture [--dir <dir>] [--force]',
    ...(labInstalled ? ['  thinrule lab [--port 4197] [--host 127.0.0.1]'] : []),
    '  thinrule init --url <url> [--storybook-url <url>] [--client claude|cursor|codex|all|none] [--port 4195] [--name <name>] [--dir <dir>] [--dry-run]',
    '  thinrule remove [--dir <dir>] [--dry-run]',
    '  thinrule doctor --url <url> [--json] [--issue] [--skip-playwright]',
    '  thinrule inspect --url <url> [--port 4198] [--proxy-port 0]',
    '',
    'Flags:',
    ...(labInstalled ? ['  --lab            Enable full Token Lab + Design System Lab profile on `start`'] : []),
    '  --help, -h       Show help',
    '  --version, -v    Show version',
    '',
    'Docs: https://thinrule.com'
  ].join('\n');
}

export function parseCliArgs(argv = []) {
  const args = [...argv];
  if (args.length === 0) {
    return { command: 'start', options: {}, passthrough: [] };
  }

  const first = args[0];
  if (first === '--help' || first === '-h' || first === 'help') {
    return { command: 'help', options: {}, passthrough: [] };
  }
  if (first === '--version' || first === '-v') {
    return { command: 'version', options: {}, passthrough: [] };
  }

  let command = 'start';
  let rest = args;
  if (['init', 'start', 'demo', 'capture', 'lab', 'remove', 'doctor', 'inspect'].includes(first)) {
    command = first;
    rest = args.slice(1);
  }

  if (command === 'doctor' || command === 'inspect') {
    return { command, options: {}, passthrough: rest };
  }

  const options = {};
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--reset') {
      options.reset = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--demo') {
      command = 'demo';
    } else if (arg === '--lab') {
      options.lab = true;
    } else if (arg === '--url' && rest[i + 1]) {
      options.url = rest[++i];
    } else if (arg.startsWith('--url=')) {
      options.url = arg.slice('--url='.length);
    } else if (arg === '--storybook-url' && rest[i + 1]) {
      options.storybookUrl = rest[++i];
    } else if (arg.startsWith('--storybook-url=')) {
      options.storybookUrl = arg.slice('--storybook-url='.length);
    } else if (arg === '--client' && rest[i + 1]) {
      options.client = rest[++i];
    } else if (arg.startsWith('--client=')) {
      options.client = arg.slice('--client='.length);
    } else if (arg === '--port' && rest[i + 1]) {
      options.port = Number(rest[++i]);
    } else if (arg.startsWith('--port=')) {
      options.port = Number(arg.slice('--port='.length));
    } else if (arg === '--proxy-port' && rest[i + 1]) {
      options.proxyPort = Number(rest[++i]);
    } else if (arg.startsWith('--proxy-port=')) {
      options.proxyPort = Number(arg.slice('--proxy-port='.length));
    } else if (arg === '--name' && rest[i + 1]) {
      options.name = rest[++i];
    } else if (arg.startsWith('--name=')) {
      options.name = arg.slice('--name='.length);
    } else if (arg === '--dir' && rest[i + 1]) {
      options.dir = rest[++i];
    } else if (arg.startsWith('--dir=')) {
      options.dir = arg.slice('--dir='.length);
    } else if (arg === '--host' && rest[i + 1]) {
      options.host = rest[++i];
    } else if (arg.startsWith('--host=')) {
      options.host = arg.slice('--host='.length);
    } else if (!arg.startsWith('-') && command === 'init' && !options.url) {
      options.url = arg;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return { command, options, passthrough: [] };
}

export async function runCli(argv = process.argv.slice(2)) {
  const parsed = parseCliArgs(argv);

  if (parsed.command === 'help' || parsed.options.help) {
    console.log(formatCliHelp());
    return 0;
  }

  if (parsed.command === 'version') {
    console.log(readPackageVersion());
    return 0;
  }

  if (parsed.command === 'init') {
    const result = await runInit(parsed.options);
    console.log(formatInitReport(result));
    return 0;
  }

  if (parsed.command === 'remove') {
    const result = runRemove(parsed.options);
    console.log(formatRemoveReport(result));
    return 0;
  }

  if (parsed.command === 'doctor') {
    const opts = parseDoctorArgs(parsed.passthrough);
    if (opts.help || !opts.url) {
      console.log(
        [
          'Usage: thinrule doctor --url <targetUrl> [options]',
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

  if (parsed.command === 'inspect') {
    const opts = parseInspectArgs(parsed.passthrough);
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

  if (parsed.command === 'capture') {
    if (isFreeBuildInstalled()) {
      console.log(
        'Thinrule Capture (automated 2x Retina map thumbnails) is part of Thinrule Pro ($58 one-time, https://thinrule.com/#pricing).\n' +
          'Thinrule Free renders live visual previews directly on your 2D map when you run `thinrule`.'
      );
      return 0;
    }
    const res = await captureProjectThumbnails(parsed.options);
    if (res.skipped && res.reason === 'no_chromium') {
      console.log('Thinrule Capture: no local Chromium binary found (the 2D map will use instant lazy iframe previews instead).');
      return 0;
    }
    console.log(
      `Thinrule Capture: ${res.captured.length} captured, ${res.skippedCount || 0} cached, ${res.failed.length} failed -> ${res.shotsDir}`
    );
    for (const f of res.failed) {
      console.log(`  ! ${f.screenId}: ${f.error}`);
    }
    return res.ok ? 0 : 1;
  }

  if (parsed.command === 'demo') {
    const started = await startDemoBoard(parsed.options);
    console.log(formatStartBanner(started));
    await new Promise((resolve) => {
      const shutdown = async () => {
        await started.stop();
        resolve();
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    });
    return 0;
  }

  if (parsed.command === 'lab') {
    const started = await startDesignSystemLab(parsed.options);
    console.log(`Thinrule Design System Lab listening on ${started.info.url}`);
    await new Promise((resolve) => {
      const shutdown = async () => {
        await started.stop();
        resolve();
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    });
    return 0;
  }

  if (parsed.command === 'start') {
    const projectDir = path.resolve(parsed.options.dir || process.cwd());
    const configPath = path.join(projectDir, 'thinrule.config.json');
    let started;
    if (!fs.existsSync(configPath)) {
      const detectedServers = await detectRunningLocalDevServers();
      started = await startDemoBoard(parsed.options);
      console.log(formatStartBanner(started));
      console.log('');
      if (detectedServers.length > 0) {
        console.log(`  Detected local dev server: ${detectedServers.join(', ')}`);
        console.log(`  Connect your own app anytime: npx thinrule init --url ${detectedServers[0]}`);
      } else {
        console.log(`  Started interactive demo (no thinrule.config.json in ${projectDir}).`);
        console.log('  Connect your own app anytime: npx thinrule init --url http://127.0.0.1:5173');
      }
    } else {
      started = await startProjectBoard(parsed.options);
      console.log(formatStartBanner(started));
    }
    await new Promise((resolve) => {
      const shutdown = async () => {
        await started.stop();
        resolve();
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    });
    return 0;
  }

  throw new Error(`Unknown command: ${parsed.command}`);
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
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exit(code);
    })
    .catch((err) => {
      console.error(`[thinrule] ${redactSecrets(err.message || String(err))}`);
      process.exit(1);
    });
}
