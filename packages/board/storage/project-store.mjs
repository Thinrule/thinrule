import { hardenPrivateDir, hardenPrivateFile } from '../local-pat.mjs';
import { sanitizeScreenDevUrls } from '../projects/catalog.mjs';
import { synthesizeCatalogFromThinruleConfig } from '../projects/config-synth.mjs';
import { createRulesReader } from '../projects/rules.mjs';
import { createScreenIndex } from '../projects/screen-index.mjs';
import { mergeStorybookIndexIntoCatalog, resolveStorybookMaxStories } from '../projects/storybook.mjs';
import { resolveStateGateMode } from '../server/edition.mjs';
import { createChangeLedger } from '../services/change-ledger.mjs';
import { createCommentIds } from './comment-ids.mjs';
import { loadOrSeedState } from './load.mjs';
import { createPersistence } from './persistence.mjs';
import fs from 'node:fs';
import path from 'node:path';

function createProjectStore(
  cfg,
  dataDir,
  { legacyStateFileCollisions = new Set(), storageAdapter = null, ephemeral = false } = {}
) {
  const statePath = path.join(dataDir, cfg.stateFile);
  if (
    !ephemeral &&
    !storageAdapter &&
    cfg.legacyStateFile &&
    cfg.legacyStateFile !== cfg.stateFile &&
    !fs.existsSync(statePath) &&
    !legacyStateFileCollisions.has(cfg.legacyStateFile.toLowerCase())
  ) {
    const legacyPath = path.join(dataDir, cfg.legacyStateFile);
    if (fs.existsSync(legacyPath) && fs.statSync(legacyPath).isFile()) {
      try {
        hardenPrivateDir(dataDir);
        fs.copyFileSync(legacyPath, statePath);
        hardenPrivateFile(statePath);
      } catch (err) {
        console.warn(`[Thinrule] Could not migrate legacy state "${cfg.legacyStateFile}" for "${cfg.id}": ${err?.message || err}`);
      }
    }
  } else if (
    !ephemeral &&
    !storageAdapter &&
    cfg.legacyStateFile &&
    cfg.legacyStateFile !== cfg.stateFile &&
    !fs.existsSync(statePath) &&
    legacyStateFileCollisions.has(cfg.legacyStateFile.toLowerCase()) &&
    fs.existsSync(path.join(dataDir, cfg.legacyStateFile))
  ) {
    console.warn(
      `[Thinrule] Legacy state file "${cfg.legacyStateFile}" collides across multiple projects; keeping original untouched for explicit assignment.`
    );
  }
  const seedInput = cfg.seedData || cfg.seedPath;
  const allowedDevOrigin = cfg.devTarget && typeof cfg.devTarget.baseUrl === 'string' ? cfg.devTarget.baseUrl : '';
  const fallbackLoad = () => loadOrSeedState(dataDir, seedInput, cfg.stateFile, { ephemeral: Boolean(ephemeral || storageAdapter) });
  const state =
    storageAdapter && typeof storageAdapter.readState === 'function'
      ? storageAdapter.readState(cfg.id, fallbackLoad) || fallbackLoad()
      : loadOrSeedState(dataDir, seedInput, cfg.stateFile, { ephemeral });
  if (!state.devParity && state.settings && typeof state.settings === 'object' && state.settings._devParity) {
    state.devParity = state.settings._devParity;
  }
  state.screens = sanitizeScreenDevUrls(state.screens || [], allowedDevOrigin);
  const ids = createCommentIds({ state, cfg, ephemeral, storageAdapter, statePath });
  const { readProjectRules } = createRulesReader(cfg);
  const screens = createScreenIndex(state);
  const { screenIds, legacyIdToCanonical } = screens;
  const persistence = createPersistence({ cfg, state, dataDir, statePath, ephemeral, storageAdapter });
  const ledger = createChangeLedger(state);
  let hasStorybook = Boolean(
    cfg.storybookUrl ||
      (cfg.storybookDir &&
        fs.existsSync(cfg.storybookDir) &&
        fs.existsSync(path.join(cfg.storybookDir, 'index.json')))
  );
  const hasShots = Boolean(
    cfg.shotsDir &&
      fs.existsSync(cfg.shotsDir) &&
      fs.statSync(cfg.shotsDir).isDirectory()
  );
  let hasAppPreview = Boolean(
    cfg.upstreamUrl ||
      (cfg.appPreviewDir &&
        fs.existsSync(cfg.appPreviewDir) &&
        fs.existsSync(path.join(cfg.appPreviewDir, 'index.html')))
  );
  const hasDevPreview = Boolean(
    cfg.devPreviewDir &&
      fs.existsSync(cfg.devPreviewDir) &&
      fs.existsSync(path.join(cfg.devPreviewDir, 'index.html'))
  );
  let proxyOrigin = '';
  let storybookOrigin = '';

  function attachProxyOrigin(originUrl) {
    const clean = String(originUrl || '').replace(/\/+$/, '');
    if (!clean) return;
    proxyOrigin = clean;
    hasAppPreview = true;
    const rewriteUrl = (raw) => {
      const s = String(raw || '').trim();
      if (!s) return clean;
      if (/^https?:\/\//i.test(s)) return s;
      if (s.startsWith('./demo-app/') || s.startsWith('./app-preview/') || s.startsWith('./storybook/')) return s;
      return `${clean}${s.startsWith('/') ? s : `/${s}`}`;
    };
    for (const sc of state.screens || []) {
      if (!sc || sc.bucket === 'storybook' || sc.liveSource === 'storybook') continue;
      if (sc.liveAppUrl) sc.liveAppUrl = rewriteUrl(sc.liveAppUrl);
      if (Array.isArray(sc.presets)) {
        for (const p of sc.presets) {
          if (p && p.url) p.url = rewriteUrl(p.url);
        }
      }
    }
  }

  function attachStorybookOrigin(originUrl, indexObj = null) {
    const clean = String(originUrl || '').replace(/\/+$/, '');
    if (!clean) return 0;
    storybookOrigin = clean;
    hasStorybook = true;
    let importedCount = 0;
    if (indexObj && typeof indexObj === 'object') {
      importedCount = mergeStorybookIndexIntoCatalog(state, indexObj, clean, cfg.storybookMaxStories);
      for (const sc of state.screens || []) {
        if (sc && sc.id) screenIds.add(sc.id);
      }
    }
    return importedCount;
  }

  let lastConfigMtimeMs = 0;
  if (cfg.configPath && fs.existsSync(cfg.configPath)) {
    try {
      lastConfigMtimeMs = fs.statSync(cfg.configPath).mtimeMs || 0;
    } catch {
      lastConfigMtimeMs = 0;
    }
  }

  function reloadFromConfigFile() {
    if (!cfg.configPath || !fs.existsSync(cfg.configPath)) {
      return { reloaded: false, addedScreenIds: [] };
    }
    let st;
    try {
      st = fs.statSync(cfg.configPath);
    } catch {
      return { reloaded: false, addedScreenIds: [] };
    }
    if (!st.isFile() || !st.mtimeMs || st.mtimeMs === lastConfigMtimeMs) {
      return { reloaded: false, addedScreenIds: [] };
    }
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(cfg.configPath, 'utf8'));
    } catch {
      return { reloaded: false, addedScreenIds: [] };
    }
    if (!parsed || typeof parsed !== 'object') {
      return { reloaded: false, addedScreenIds: [] };
    }
    lastConfigMtimeMs = st.mtimeMs;

    const prevIds = new Set((state.screens || []).map((s) => s && s.id).filter(Boolean));
    const autoSbChapters = (state.chapters || []).filter((ch) => ch && ch.id === 'ch-storybook-ui');
    const autoSbSubs = (state.subchapters || []).filter((s) => s && (s._autoStorybook || s.chapterId === 'ch-storybook-ui'));
    const autoSbScreens = (state.screens || []).filter((s) => s && (s._autoStorybook || s.chapterId === 'ch-storybook-ui'));

    const freshSeed = synthesizeCatalogFromThinruleConfig(parsed);
    const p = parsed.project && typeof parsed.project === 'object' ? parsed.project : {};
    if (p.name || p.title) cfg.title = String(p.name || p.title);
    if (p.stateGateMode) cfg.stateGateMode = String(p.stateGateMode);
    if (p.storybookMaxStories !== undefined) {
      cfg.storybookMaxStories = resolveStorybookMaxStories(p.storybookMaxStories);
    }

    state.chapters = [...freshSeed.chapters, ...autoSbChapters];
    state.subchapters = [...freshSeed.subchapters, ...autoSbSubs];
    state.screens = [...freshSeed.screens, ...autoSbScreens];

    if (proxyOrigin) {
      attachProxyOrigin(proxyOrigin);
    }

    screenIds.clear();
    legacyIdToCanonical.clear();
    for (const sc of state.screens || []) {
      if (!sc || !sc.id) continue;
      screenIds.add(sc.id);
      for (const lid of [...(Array.isArray(sc.legacyIds) ? sc.legacyIds : []), ...(Array.isArray(sc.aliases) ? sc.aliases : [])]) {
        if (lid && !legacyIdToCanonical.has(lid)) legacyIdToCanonical.set(String(lid), sc.id);
      }
    }

    const addedScreenIds = (freshSeed.screens || [])
      .map((s) => s.id)
      .filter((id) => id && !prevIds.has(id));
    state.updatedAt = new Date().toISOString();
    return { reloaded: true, addedScreenIds };
  }

  function getSummary() {
    const productScreens = (state.screens || []).filter(
      (s) => s.chapterId !== 'ch-storybook-ui' && s.kind !== 'storybook'
    );
    const liveComments = (state.comments || []).filter((c) => c && c.bucket !== 'claude-archive');
    let openCommentsCount = 0;
    let pendingOwnerCount = 0;
    let readyForReviewCount = 0;
    for (const c of liveComments) {
      const st = c.status === 'reopened' ? 'open' : (c.status || 'open');
      if (st === 'resolved') continue;
      openCommentsCount += 1;
      if (st === 'ready_for_review') readyForReviewCount += 1;
      const replies = Array.isArray(c.replies) ? c.replies : [];
      const latest = replies.length > 0 ? replies[replies.length - 1] : c;
      if ((latest?.role || 'team') === 'owner') {
        pendingOwnerCount += 1;
      }
    }
    return {
      id: cfg.id,
      uidPrefix: cfg.uidPrefix,
      title: cfg.title,
      subtitle: cfg.subtitle,
      legacyRoutes: cfg.legacyRoutes,
      assetBase: cfg.legacyRoutes ? '' : `projects/${encodeURIComponent(cfg.id)}`,
      screenCount: productScreens.length,
      openCommentsCount,
      pendingOwnerCount,
      readyForReviewCount,
      storybookAvailable: hasStorybook,
      ...(storybookOrigin ? { storybookOrigin } : {}),
      shotsAvailable: hasShots,
      appPreviewAvailable: hasAppPreview,
      devPreviewAvailable: hasDevPreview,
      hasProjectRules: Boolean(readProjectRules()),
      stateGateMode: resolveStateGateMode(cfg),
      ...(proxyOrigin ? { proxyOrigin } : {}),
    };
  }

  return {
    cfg,
    state,
    get hasStorybook() {
      return hasStorybook;
    },
    get storybookOrigin() {
      return storybookOrigin;
    },
    get hasShots() {
      return Boolean(cfg.shotsDir && fs.existsSync(cfg.shotsDir) && fs.statSync(cfg.shotsDir).isDirectory());
    },
    get proxyOrigin() {
      return proxyOrigin;
    },
    get hasAppPreview() {
      return hasAppPreview;
    },
    get hasDevPreview() {
      return hasDevPreview;
    },
    attachProxyOrigin,
    attachStorybookOrigin,
    reloadFromConfigFile,
    readProjectRules,
    ...ids,
    resolveCanonicalScreenId: screens.resolveCanonicalScreenId,
    areAllScreenPresetsApproved: screens.areAllScreenPresetsApproved,
    syncScreenLifecycleFromComments: screens.syncScreenLifecycleFromComments,
    ...persistence,
    ...ledger,
    getSummary,
  };
}

export { createProjectStore };
