import { resolveConfinedPath } from '../http/static.mjs';
import { DEFAULT_DEMO_APP_DIR, __dirname } from '../server/paths.mjs';
import { synthesizeCatalogFromThinruleConfig } from './config-synth.mjs';
import { sanitizeLocalStorybookUrl, resolveStorybookMaxStories, mergeStorybookIndexIntoCatalog } from './storybook.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function encodeProjectStorageKey(rawProjectId, fallbackId = 'default') {
  const id = String(rawProjectId || fallbackId || 'default');
  const safePrefix = id.replace(/[^a-zA-Z0-9-]/g, '_').replace(/^_+|_+$/g, '').slice(0, 32) || 'proj';
  const hash = crypto.createHash('sha256').update(id, 'utf8').digest('hex').slice(0, 12);
  return `${safePrefix}--${hash}`;
}

function isSafeLegacySegment(rawId) {
  const s = String(rawId || '');
  return /^[a-zA-Z0-9._-]+$/.test(s) && s !== '.' && s !== '..';
}

function deriveUidPrefix(projectId) {
  const parts = String(projectId || 'TR')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  const clean = String(projectId || '').replace(/[^a-zA-Z]/g, '').toUpperCase();
  if (clean === 'DEMO') return 'TR';
  return clean.slice(0, 2) || 'TR';
}

function loadProjectRegistry(options, defaultSeedPath, defaultDirs) {
  const explicitConfigPath = options.configPath || process.env.THINRULE_CONFIG || '';
  const cwdConfigPath = path.resolve(process.cwd(), 'thinrule.config.json');
  const hasProgrammaticProjects =
    typeof options.loadProjectsHook === 'function' ||
    Array.isArray(options.projects) ||
    (options.projects && typeof options.projects === 'object' && Array.isArray(options.projects.projects));
  const candidateConfigPath = explicitConfigPath
    ? path.resolve(explicitConfigPath)
    : !hasProgrammaticProjects && !options.projectsPath && !options.projectConfig && fs.existsSync(cwdConfigPath)
      ? cwdConfigPath
      : '';

  const buildFromThinruleConfig = (trCfg, baseDir, configLabel) => {
    if (!trCfg || typeof trCfg !== 'object' || !trCfg.project) return null;
    const p = trCfg.project;
    const normalizedCfg = {
      ...trCfg,
      screens:
        Array.isArray(trCfg.screens) && trCfg.screens.length > 0
          ? trCfg.screens
          : [{ id: 'home', group: 'Core', title: 'Home', route: '/' }],
    };
    const id = String(p.id || 'app').trim() || 'app';
    const uidPrefix = String(p.uidPrefix || deriveUidPrefix(id));
    const upstreamUrl = String(options.upstreamUrl || process.env.THINRULE_UPSTREAM_URL || p.upstreamUrl || '').trim();
    const proxyPort =
      options.proxyPort !== undefined
        ? Number(options.proxyPort)
        : p.proxyPort !== undefined
          ? Number(p.proxyPort)
          : 0;
    const confinedSbIndex = p.storybookIndexPath
      ? resolveConfinedPath(baseDir, String(p.storybookIndexPath))
      : '';
    const storybookDir = confinedSbIndex ? path.dirname(confinedSbIndex) : defaultDirs.storybookDir;
    const rawStorybookUrl = String(options.storybookUrl || process.env.THINRULE_STORYBOOK_URL || p.storybookUrl || '').trim();
    const storybookUrl = sanitizeLocalStorybookUrl(rawStorybookUrl);
    const storybookProxyPort =
      options.storybookProxyPort !== undefined
        ? Number(options.storybookProxyPort)
        : p.storybookProxyPort !== undefined
          ? Number(p.storybookProxyPort)
          : 0;
    const explicitRulesPath = String(p.rulesPath || '').trim();
    const resolvedRulesPath = explicitRulesPath
      ? resolveConfinedPath(baseDir, explicitRulesPath)
      : resolveConfinedPath(baseDir, 'thinrule.rules.md');
    const confinedShotsDir = p.shotsDir ? resolveConfinedPath(baseDir, String(p.shotsDir)) : '';
    const resolvedShotsDir = defaultDirs.shotsDir || confinedShotsDir || path.join(baseDir, '.thinrule', 'shots');
    const stateGateMode = String(p.stateGateMode || 'off');
    const storybookMaxStories = resolveStorybookMaxStories(p.storybookMaxStories);
    const seedObj = synthesizeCatalogFromThinruleConfig(normalizedCfg);
    if (storybookDir && fs.existsSync(path.join(storybookDir, 'index.json'))) {
      try {
        const sbIndex = JSON.parse(fs.readFileSync(path.join(storybookDir, 'index.json'), 'utf8'));
        mergeStorybookIndexIntoCatalog(seedObj, sbIndex, './storybook', storybookMaxStories);
      } catch {
        // Ignore malformed static storybook index
      }
    }
    const configPathOnDisk =
      configLabel && configLabel !== 'projectConfig' && fs.existsSync(configLabel) ? path.resolve(configLabel) : '';
    const encodedStorageKey = encodeProjectStorageKey(id);
    return {
      defaultProject: id,
      projects: [
        {
          id,
          storageKey: encodedStorageKey,
          uidPrefix,
          title: String(p.name || p.title || id),
          subtitle: String(p.subtitle || upstreamUrl || p.name || id),
          projectDir: baseDir,
          configPath: configPathOnDisk,
          rulesPath: resolvedRulesPath,
          stateGateMode,
          storybookMaxStories,
          seedPath: configLabel,
          seedData: seedObj,
          stateFile: `state-${encodedStorageKey}.json`,
          legacyStateFile: isSafeLegacySegment(id) ? `state-${id}.json` : '',
          backupPrefix: `state-${encodedStorageKey}-`,
          legacyRoutes: true,
          ownerOnly: false,
          storybookDir,
          storybookUrl,
          storybookProxyPort,
          shotsDir: resolvedShotsDir,
          appPreviewDir: upstreamUrl ? '' : defaultDirs.appPreviewDir || DEFAULT_DEMO_APP_DIR,
          upstreamUrl,
          proxyPort,
        },
      ],
    };
  };

  if (options.projectConfig && typeof options.projectConfig === 'object') {
    const baseDir = candidateConfigPath ? path.dirname(candidateConfigPath) : process.cwd();
    const fromObj = buildFromThinruleConfig(options.projectConfig, baseDir, candidateConfigPath || 'projectConfig');
    if (fromObj) return fromObj;
  }

  if (candidateConfigPath && fs.existsSync(candidateConfigPath)) {
    try {
      const trCfg = JSON.parse(fs.readFileSync(candidateConfigPath, 'utf8'));
      const fromFile = buildFromThinruleConfig(trCfg, path.dirname(candidateConfigPath), candidateConfigPath);
      if (fromFile) return fromFile;
    } catch {
      // Fall through to projects.json
    }
  }

  let raw = null;
  if (hasProgrammaticProjects) {
    const hooked = typeof options.loadProjectsHook === 'function' ? options.loadProjectsHook() : options.projects;
    if (Array.isArray(hooked)) {
      raw = { defaultProject: options.defaultProject || hooked[0]?.id || 'demo', projects: hooked };
    } else if (hooked && typeof hooked === 'object' && Array.isArray(hooked.projects)) {
      raw = hooked;
    }
  }
  if (!raw) {
    const projectsConfigPath = path.resolve(options.projectsPath ?? path.join(__dirname, 'projects.json'));
    if (fs.existsSync(projectsConfigPath)) {
      try {
        raw = JSON.parse(fs.readFileSync(projectsConfigPath, 'utf8'));
      } catch {
        raw = null;
      }
    }
  }
  const list = Array.isArray(raw?.projects) && raw.projects.length > 0
    ? raw.projects
    : [
        {
          id: 'demo',
          uidPrefix: 'TR',
          title: 'Relay Cloud',
          subtitle: 'Live Demo Workspace',
          seedPath: 'seed-catalog.json',
          stateFile: 'board-state.json',
          backupPrefix: 'board-state-',
          appPreviewDir: '../../demo',
          legacyRoutes: true,
        },
      ];
  const defaultProject = String(raw?.defaultProject || list[0].id || 'demo');

  const resolved = [];
  for (const item of list) {
    const id = String(item.id || '').trim();
    if (!id) continue;
    const isDefault = id === defaultProject;
    const inlineSeedData = item.seedData && typeof item.seedData === 'object' ? item.seedData : null;
    const seedPath = isDefault && options.seedPath && !item.seedPath
      ? path.resolve(options.seedPath)
      : path.resolve(__dirname, String(item.seedPath || 'seed-catalog.json'));
    if (!inlineSeedData && !fs.existsSync(seedPath)) continue;

    const envPrefix = id.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    const overrideDirs = options.projectDirs?.[id] || {};
    const resolveProjectDir = (overrideVal, envVal, configVal) => {
      if (overrideVal) return path.resolve(overrideVal);
      if (envVal) return path.resolve(envVal);
      if (configVal) return path.resolve(__dirname, configVal);
      return '';
    };
    const storybookDir = isDefault
      ? defaultDirs.storybookDir || resolveProjectDir('', '', item.storybookDir)
      : resolveProjectDir(overrideDirs.storybookDir, process.env[`${envPrefix}_STORYBOOK_DIR`], item.storybookDir);
    const shotsDir = isDefault
      ? defaultDirs.shotsDir || resolveProjectDir('', '', item.shotsDir)
      : resolveProjectDir(overrideDirs.shotsDir, process.env[`${envPrefix}_SHOTS_DIR`], item.shotsDir);
    const appPreviewDir = isDefault
      ? defaultDirs.appPreviewDir || resolveProjectDir('', '', item.appPreviewDir) || (fs.existsSync(DEFAULT_DEMO_APP_DIR) ? DEFAULT_DEMO_APP_DIR : '')
      : resolveProjectDir(overrideDirs.appPreviewDir, process.env[`${envPrefix}_APP_PREVIEW_DIR`], item.appPreviewDir);
    const devPreviewDir = resolveProjectDir(
      overrideDirs.devPreviewDir,
      process.env[`${envPrefix}_DEV_PREVIEW_DIR`],
      item.devPreviewDir || ''
    );
    const devTarget =
      item.devTarget && typeof item.devTarget === 'object' && !Array.isArray(item.devTarget)
        ? item.devTarget
        : null;
    const upstreamUrl = String(
      (isDefault && (options.upstreamUrl || process.env.THINRULE_UPSTREAM_URL)) ||
        process.env[`${envPrefix}_UPSTREAM_URL`] ||
        item.upstreamUrl ||
        ''
    ).trim();
    const proxyPort = item.proxyPort !== undefined ? Number(item.proxyPort) : 0;

    const uidPrefix = String(item.uidPrefix || deriveUidPrefix(id));
    const encodedStorageKey = encodeProjectStorageKey(id, defaultProject);
    const hasExplicitStateFile = Boolean(item.stateFile);
    resolved.push({
      id,
      storageKey: encodedStorageKey,
      uidPrefix,
      title: String(item.title || id),
      subtitle: String(item.subtitle || item.title || id),
      stateGateMode: String(item.stateGateMode || 'off'),
      seedPath,
      seedData: inlineSeedData,
      stateFile: String(item.stateFile || (isDefault ? 'board-state.json' : `state-${encodedStorageKey}.json`)),
      legacyStateFile: hasExplicitStateFile || isDefault || !isSafeLegacySegment(id) ? '' : `state-${id}.json`,
      backupPrefix: String(item.backupPrefix || (isDefault ? 'board-state-' : `state-${encodedStorageKey}-`)),
      legacyRoutes: Boolean(item.legacyRoutes ?? isDefault),
      ownerOnly: Boolean(item.ownerOnly),
      storybookDir,
      shotsDir,
      appPreviewDir,
      devPreviewDir,
      devTarget,
      upstreamUrl,
      proxyPort,
    });
  }
  return { defaultProject, projects: resolved };
}

export { encodeProjectStorageKey, isSafeLegacySegment, loadProjectRegistry };
