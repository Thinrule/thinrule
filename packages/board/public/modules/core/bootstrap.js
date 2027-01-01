import { BOARD_SKIN_IDS, FREE_ALLOWED_SKIN_IDS, hasExplicitSkinPreference, resolveInitialHwSkin } from './skins.js';
import { applyHardwareSkin } from './theme.js';
import { ALL_PRODUCT_VIEW, ALL_STORYBOOK_VIEW } from './state.js';
import { isStorybookChapterId, state, applyProjectProfile } from './store.js';
import { normalizeLifecyclesMap } from '../utils/status.js';
import { rebuildLegacyMap, resolveScreenId } from '../navigation/screens.js';
import { apiFetch } from '../api/client.js';
import { showWorkspace } from '../api/login.js';
import { getScreenVariants } from '../navigation/entries.js';
import { selectViewRole, findScreenForAppRoute, parseScreenFromUrl, parseCommentIdFromUrl } from '../navigation/deep-links.js';
import { syncUrl } from '../navigation/history.js';
import { openSnapshotLink, openVariantGroupDeepLink, openCommentDeepLink } from '../navigation/comments.js';
import { applyViewportFromUrlParams } from '../utils/viewport.js';
import { computeSyncSig, startLiveSync } from '../api/events.js';
import { actions } from './actions.js';

export async function loadState(targetProjectId = null) {
  if (typeof targetProjectId === 'string' && targetProjectId) {
    state.projectId = targetProjectId;
  }
  let data;
  try {
    data = await apiFetch('api/bootstrap');
  } catch (err) {
    if ((err?.status === 403 || err?.status === 404) && state.projectId !== state.projectProfile.defaultProject) {
      state.projectId = state.projectProfile.defaultProject;
      data = await apiFetch('api/bootstrap');
    } else {
      throw err;
    }
  }
  state.session = data.session;
  const reloadPreferences = applyProjectProfile(data);
  selectViewRole(new URLSearchParams(window.location.search).get('role'));
  state.projects = Array.isArray(data.projects) ? data.projects : [];
  state.storybookAvailable = Boolean(data.storybookAvailable);
  state.hasProjectRules = Boolean(data.hasProjectRules);
  state.storybookOrigin = typeof data.storybookOrigin === 'string' ? data.storybookOrigin : '';
  state.stateAuditSummary = data.stateAuditSummary || null;
  state.shotsAvailable = Boolean(data.shotsAvailable);
  state.demoShare = data.demoShare || null;
  state.appPreviewAvailable = Boolean(data.appPreviewAvailable);
  state.devPreviewAvailable = Boolean(data.devPreviewAvailable);
  if (data.devParity && typeof data.devParity === 'object') {
    state.devParity = data.devParity;
  }
  state.transcribeAvailable = Boolean(data.transcribeAvailable);
  state.distillAvailable = Boolean(data.distillAvailable);
  if (data.aiSettings && typeof data.aiSettings === 'object') {
    state.aiSettings = data.aiSettings;
    if (!state.aiDraft || !state.aiDraft.apiKey) {
      state.aiDraft = {
        enabled: Boolean(data.aiSettings.enabled),
        provider: data.aiSettings.provider || 'openai',
        model: data.aiSettings.model || 'gpt-4.1-mini',
        customModel: data.aiSettings.customModel || '',
        apiKey: '',
      };
    }
  }
  const rawSurfaceProfile = String(data.surfaceProfile || 'board').trim().toLowerCase();
  state.surfaceProfile = rawSurfaceProfile === 'lab' || rawSurfaceProfile === 'full' ? rawSurfaceProfile : 'board';
  state.teamEnabled = Boolean(data.teamEnabled);
  state.boardEdition = data.edition === 'free' ? 'free' : state.teamEnabled ? 'team' : 'solo';
  document.documentElement.dataset.edition = state.boardEdition;
  if (typeof data.activeTaskId === 'string' && data.activeTaskId.trim()) {
    state.activeTaskId = data.activeTaskId.trim();
  }
  state.completedReviewsCount = Number(data.completedReviewsCount || 0);
  state.checksLiteOnly = Boolean(data.capabilities?.checksLiteOnly || state.boardEdition === 'free');
  state.mcpConnectEnabled = data.capabilities?.mcpConnect !== false;
  const serverDefaultSkin = String(data.defaultSkin || '').trim().toLowerCase();
  if (BOARD_SKIN_IDS.has(serverDefaultSkin)) {
    document.documentElement.dataset.defaultSkin = serverDefaultSkin;
  }
  if (reloadPreferences) {
    window.dispatchEvent(new Event('thinrule:preferences-changed'));
    document.documentElement.dataset.chrome = state.chrome;
    state.hwSkin = resolveInitialHwSkin(serverDefaultSkin);
    applyHardwareSkin(state.hwSkin, state.hwAccent, { persist: false });
  } else if (BOARD_SKIN_IDS.has(serverDefaultSkin) && !hasExplicitSkinPreference()) {
    const targetSkin =
      state.boardEdition === 'free' && !FREE_ALLOWED_SKIN_IDS.has(serverDefaultSkin) ? 'glass-final' : serverDefaultSkin;
    if (state.hwSkin !== targetSkin) {
      state.hwSkin = targetSkin;
      applyHardwareSkin(targetSkin, state.hwAccent, { persist: false });
    }
  }
  if (state.boardEdition === 'free') {
    if (!FREE_ALLOWED_SKIN_IDS.has(state.hwSkin)) {
      state.hwSkin = 'glass-final';
      applyHardwareSkin('glass-final', state.hwAccent, { persist: false });
    } else if (state.hwSkin === 'glass-final' && state.chrome !== 'light') {
      state.chrome = 'light';
      document.documentElement.dataset.chrome = 'light';
    }
  }
  state.tokenLabEnabled =
    typeof data.capabilities?.tokenLab === 'boolean'
      ? data.capabilities.tokenLab
      : state.surfaceProfile === 'full' || state.surfaceProfile === 'lab';
  state.showScore = Boolean(data.capabilities?.showScore);
  if (!state.showScore && state.openPopover === 'score') {
    state.openPopover = null;
  }
  state.showChecks = Boolean(data.capabilities?.showChecks);
  if (!state.showChecks && state.openPopover === 'checks') {
    state.openPopover = null;
  }
  state.dsLabPath = typeof data.capabilities?.dsLabPath === 'string' ? data.capabilities.dsLabPath : '';
  if (!state.tokenLabEnabled) {
    state.drawerTab = 'threads';
    state.dsSection = 'components';
    state.tokenStageMode = 'base';
  }
  state.faultCount = Number(data.faultCount || 0);
  state.tokenAudit = null;
  state.tokenUnboundExpanded = false;
  state.tokenDraftChanges = {};
  state.tokenDraftTotalAffected = 0;
  state.tokenSelectedKey = null;
  state.tokenSelectedElement = null;
  state.tokenXrayPinned = false;
  actions.enforceSurfaceProfileInvariants();
  actions.syncConnectDialogSubtitle();
  state.tasteRelevantByKey = {};
  if (data.tasteSummary && typeof data.tasteSummary === 'object') {
    actions.updateTasteSummaryFromPayload(data.tasteSummary);
  }
  state.license = data.license && typeof data.license === 'object' ? data.license : null;
  if (data.release) {
    state.release = data.release;
    if (!state.initialReleaseId && data.release.releaseId) {
      state.initialReleaseId = data.release.releaseId;
    }
    if (!state.iframeCacheBust && data.release.releaseId) {
      state.iframeCacheBust = data.release.releaseId;
    }
  }
  if (Array.isArray(data.releaseHistory)) {
    state.releaseHistory = data.releaseHistory;
  }
  state.chapters = data.chapters || [];
  state.subchapters = data.subchapters || [];
  const assetBase = state.projectMeta?.assetBase || '';
  state.screens = (data.screens || []).map((sc) => {
    if (!sc.shotUrl && sc.shotPath) {
      return {
        ...sc,
        shotUrl: assetBase ? `./${assetBase}/shots/${sc.shotPath}` : `./shots/${sc.shotPath}`,
      };
    }
    return sc;
  });
  document.title = `${state.projectMeta?.title || 'Thinrule'} · Thinrule`;
  rebuildLegacyMap();
  state.sliceDependencies = data.sliceDependencies || {};
  state.featureSpecs = data.featureSpecs || {};
  state.verdicts = data.verdicts || {};
  state.lifecycles = normalizeLifecyclesMap(data.lifecycles || {});
  state.priorities = data.priorities || {};
  state.variantGroupOverrides =
    data.variantGroupOverrides && typeof data.variantGroupOverrides === 'object' && !Array.isArray(data.variantGroupOverrides)
      ? data.variantGroupOverrides
      : {};
  state.dynamicVariantGroups = Array.isArray(data.dynamicVariantGroups) ? data.dynamicVariantGroups : [];
  state.activeDynamicVariantRef = null;
  state.qualityScore = data.qualityScore && typeof data.qualityScore === 'object' ? data.qualityScore : null;
  state.checksLatest = data.checksLatest && typeof data.checksLatest === 'object' ? data.checksLatest : null;
  state.checksRunning = Boolean(state.checksLatest?.inProgress);
  state.changeLedger = Array.isArray(data.changeLedger) ? data.changeLedger : [];
  state.changeLedgerCount = Number(data.changeLedgerCount ?? state.changeLedger.length ?? 0);
  state.brainContext = data.brainContext && typeof data.brainContext === 'object' ? data.brainContext : null;
  state.latestEventSeq = Number.isFinite(Number(data.latestEventSeq)) ? Math.floor(Number(data.latestEventSeq)) : 0;
  state.comments = data.comments || [];
  actions.refreshAllCommentsOrder(state.comments);
  state.lastSyncSig = computeSyncSig(state);

  if (!state.selectedSubchapterId || !state.subchapters.some((s) => s.id === state.selectedSubchapterId)) {
    state.selectedSubchapterId = ALL_PRODUCT_VIEW;
    state.expandedChapters = new Set();
    if (state.subchapters.length > 0) {
      state.expandedChapters.add(state.subchapters[0].chapterId);
    }
  }
  showWorkspace();
  if (typeof startLiveSync === 'function') startLiveSync();
  if (!state.initialDeepLinkApplied) {
    state.initialDeepLinkApplied = true;
    const params = new URLSearchParams(window.location.search);
    applyViewportFromUrlParams(params);
    if (openSnapshotLink(params)) return;
    const qComment = parseCommentIdFromUrl();
    if (qComment && openCommentDeepLink(qComment, params, false)) {
      return;
    }
    const qGroup = params.get('group');
    if (qGroup && openVariantGroupDeepLink(qGroup, params, false)) {
      return;
    }
    const qScreen = params.get('screen');
    const qRoute = params.get('route');
    if (qScreen) {
      const resolvedId = resolveScreenId(qScreen);
      const target = state.screens.find((s) => s.id === resolvedId);
      if (target) {
        const wantsCompare = String(params.get('mode') || '').toLowerCase() === 'compare';
        const compareViewParam = String(params.get('compareView') || '').toLowerCase() === 'swipe' ? 'swipe' : '2up';
        actions.openInbox(
          target.id,
          false,
          {
            mode: wantsCompare ? 'live' : params.get('mode'),
            source: params.get('source'),
            preset: params.get('preset'),
            demo: params.get('demo'),
            appRoute: qRoute,
            tab: params.get('tab'),
          },
          false
        );
        if (wantsCompare && getScreenVariants(target).length >= 2) {
          actions.activateVariantSplitCompare(target, null, null, { layout: compareViewParam });
        }
        return;
      }
      syncUrl();
    } else if (qRoute) {
      const matched = findScreenForAppRoute(qRoute) || state.screens[0];
      if (matched) {
        actions.openInbox(
          matched.id,
          false,
          {
            mode: params.get('mode') || 'live',
            source: params.get('source') || 'app',
            preset: params.get('preset'),
            demo: params.get('demo'),
            appRoute: qRoute,
            tab: params.get('tab'),
          },
          false
        );
        return;
      }
      syncUrl();
    } else if (typeof parseScreenFromUrl === 'function') {
      const deepScreen = parseScreenFromUrl();
      if (deepScreen) {
        actions.openInbox(deepScreen.id, false, null, false);
        return;
      }
      const qWorld = params.get('world');
      const qSub = params.get('sub');
      if (qWorld === 'storybook' || (qSub && state.subchapters.some((s) => s.id === qSub))) {
        const subObj = qSub ? state.subchapters.find((s) => s.id === qSub) : null;
        if (subObj) {
          state.selectedSubchapterId = subObj.id;
          state.lastMapSubchapterId = subObj.id;
          state.sidebarWorld = isStorybookChapterId(subObj.chapterId) ? 'design_system' : 'screens';
        } else if (qWorld === 'storybook') {
          state.sidebarWorld = 'design_system';
          state.selectedSubchapterId = ALL_STORYBOOK_VIEW;
          state.lastMapSubchapterId = ALL_STORYBOOK_VIEW;
        }
        syncUrl(false);
        actions.render(false);
        return;
      }
      syncUrl(false);
    }
  }
  syncUrl();
  actions.render(false);
}
