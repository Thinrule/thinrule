import { getScreenDevScope, sanitizeDevPreviewUrl } from '../../dev-parity.js';
import { actions } from '../core/actions.js';
import { $, postToLiveIframe } from '../core/dom.js';
import { ALL_PRODUCT_VIEW } from '../core/state.js';
import { state } from '../core/store.js';
import { getEffectiveStageMode, getScreenVariants } from '../navigation/entries.js';
import { isAllReviewScope, paramToDrawerTab, syncUrl } from '../navigation/history.js';
import { getExpectedAppRoute } from '../navigation/preview.js';
import { normalizeAppRoute } from '../navigation/routes.js';
import {
  getScreen, getScreenPresets, hasAppPreviewFor, hasLiveCode, hasStorybookFor,
  isEmptyByDefault, resolveScreenId,
} from '../navigation/screens.js';
import { getEffectiveVariantGroup } from '../navigation/variants.js';
import { getArchiveCommentsFor, getLiveCommentsFor } from '../utils/screen-status.js';
import { isMobileViewport } from '../utils/viewport.js';
import { enforceSurfaceProfileInvariants } from './profile.js';

export function openInbox(screenId, pushRoute = false, overrides = null, pushHistory = true) {
  actions.cancelLiveInlineTextEdit({ keepDraft: false });
  actions.closeLiveElementContextMenu();
  state.stageAppCrash = null;
  const fromMap = state.level === 'map';
  if (fromMap) {
    state.lastMapSubchapterId = state.selectedSubchapterId || ALL_PRODUCT_VIEW;
  }
  const resolvedTargetId = resolveScreenId(screenId);
  if (pushRoute && !fromMap && state.activeScreenId && state.activeScreenId !== resolvedTargetId) {
    state.routeHistory.push(state.activeScreenId);
  }
  const prevSc = state.activeScreenId ? state.screens.find((s) => s.id === state.activeScreenId) : null;
  const sc = getScreen(resolvedTargetId);
  const prevEff = getEffectiveVariantGroup(prevSc);
  const nextEff = getEffectiveVariantGroup(sc);
  const prevVgId = prevEff?.vg?.id || null;
  const nextVariants = getScreenVariants(sc);
  const nextVgId = nextVariants.length >= 2 ? (nextEff?.vg?.id || sc.id) : null;
  if (prevSc && prevEff && !prevEff.isMember && nextEff?.isMember && prevVgId && prevVgId === nextVgId) {
    state.variantReturnHostId = prevSc.id;
  } else if (!nextEff || (prevVgId && nextVgId && prevVgId !== nextVgId)) {
    if (!overrides?.keepVariantHost) {
      state.variantReturnHostId = null;
    }
  }
  state.activeScreenId = sc.id;
  state.selectedSubchapterId = sc.subchapterId;
  state.expandedChapters.add(sc.chapterId);
  if (sc.subchapterId) state.expandedFocusSubs.add(sc.subchapterId);
  state.level = 'inbox';
  if (!isMobileViewport() && window.innerWidth < 1180 && !state.hideRightDrawer && !state.leftRailUserToggled) {
    state.hideLeftRail = true;
  }
  state.pendingPin = null;
  state.inlinePopoverCommentId = null;
  state.currentIframeScrollY = 0;
  if (!overrides?.keepDynamicVariantRef) {
    state.activeDynamicVariantRef = null;
  }
  actions.stopTokenElementInspect();
  if (!prevSc || prevSc.id !== sc.id) {
    state.tokenAudit = null;
    state.tokenDraftChanges = {};
    state.tokenDraftTotalAffected = 0;
    state.tokenSelectedKey = null;
    state.tokenSelectedElement = null;
    state.tokenXrayPinned = false;
    state.tokenStageMode = state.tokenLabEnabled ? 'draft' : 'base';
    state.tokenComparePeekBase = false;
  }
  if (!overrides?.keepVariantCompare) {
    actions.exitVariantCompareMode();
    state.compareSourceId = null;
  }
  actions.resetDevParityDiffState();
  if (state.devCompareMode && (!sanitizeDevPreviewUrl(sc.devAppUrl || '', state.devParity?.devTarget?.baseUrl || '') || getScreenDevScope(state.devParity, sc) === 'later')) {
    actions.exitDevCompareMode();
  }
  state.storyBarExpanded = false;
  if (!overrides?.keepDeepLinkedResolved) {
    state.deepLinkedResolvedId = null;
  }
  state.mobileDrawer = null;
  state.openPopover = null;

  const presets = getScreenPresets(sc);
  let chosenPreset = null;
  if (overrides?.preset) {
    chosenPreset = presets.find((p) => p.id === overrides.preset) || null;
  }
  if (!chosenPreset && overrides?.demo) {
    chosenPreset = presets.find((p) => p.demo === overrides.demo) || null;
  }
  if (!chosenPreset && presets.length > 0) {
    chosenPreset = presets[0];
  }
  state.activePresetId = chosenPreset ? chosenPreset.id : null;

  state.pendingIframeRoute = overrides?.appRoute ? normalizeAppRoute(overrides.appRoute) : null;
  state.pendingIframeViewState = overrides?.appViewState || null;
  state.pendingStageScrollCommentId = overrides?.activeCommentId || null;
  state.currentIframeRoute = state.pendingIframeRoute || getExpectedAppRoute(sc);
  if (sc && (sc.sectionId || sc.scrollSelector)) {
    const liveFr = $('live-iframe');
    if (liveFr && liveFr.contentWindow) {
      postToLiveIframe({
        type: 'tr:scroll-to-section',
        sectionId: String(sc.sectionId || ''),
        selector: String(sc.scrollSelector || ''),
        behavior: 'smooth',
      }, liveFr);
      try {
        const d = liveFr.contentDocument;
        const el =
          (sc.scrollSelector ? d?.querySelector(sc.scrollSelector) : null) ||
          (sc.sectionId ? d?.getElementById(sc.sectionId) || d?.querySelector(`[data-section="${CSS.escape(sc.sectionId)}"]`) : null);
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } catch {
        // cross-origin handled via postMessage
      }
    }
  }
  state.currentIframeViewSig = '';
  state.storybookSubroute = null;

  const mappedTab = overrides?.tab ? paramToDrawerTab(overrides.tab) : null;
  if (mappedTab === 'all_comments') {
    state.drawerTab = 'threads';
    state.reviewScope = 'all';
  } else if (mappedTab) {
    state.drawerTab = mappedTab === 'tokens' && !state.tokenLabEnabled ? 'threads' : mappedTab;
    if (state.drawerTab === 'threads') state.reviewScope = 'screen';
  } else if (fromMap) {
    state.drawerTab = 'threads';
  }
  enforceSurfaceProfileInvariants();

  const liveCmts = getLiveCommentsFor(sc.id).filter((c) => state.showResolvedComments || c.status !== 'resolved');
  const archCmts = getArchiveCommentsFor(sc.id);
  state.activeCommentId = overrides?.activeCommentId || liveCmts[0]?.id || archCmts[0]?.id || null;
  state.urlCommentId = overrides?.urlCommentId || null;
  if (isAllReviewScope() && overrides?.activeCommentId && overrides?.expandAllComment !== false) {
    state.expandedAllCommentId = overrides.activeCommentId;
  } else if (overrides?.expandAllComment === false) {
    state.expandedAllCommentId = null;
  } else if (state.expandedAllCommentId) {
    const expC = state.comments.find((c) => c.id === state.expandedAllCommentId);
    if (!expC || resolveScreenId(expC.screenId) !== sc.id) {
      state.expandedAllCommentId = null;
    }
  }

  if (overrides?.source === 'storybook' && hasStorybookFor(sc)) {
    state.liveSource = 'storybook';
  } else if (overrides?.source === 'app' && hasAppPreviewFor(sc)) {
    state.liveSource = 'app';
  } else {
    state.liveSource = hasAppPreviewFor(sc) ? 'app' : 'storybook';
  }

  if (overrides?.mode === 'shots' && sc.shotUrl) {
    state.stageMode = 'shots';
  } else if (overrides?.mode === 'live' && hasLiveCode(sc)) {
    state.stageMode = 'live';
  } else if (sc.defaultStageMode === 'shots' && sc.shotUrl) {
    state.stageMode = 'shots';
  } else {
    state.stageMode = hasLiveCode(sc) ? 'live' : 'shots';
  }

  if (chosenPreset?.demo) {
    state.demoMode = chosenPreset.demo;
  } else if (overrides?.demo) {
    state.demoMode = overrides.demo;
  } else {
    state.demoMode = isEmptyByDefault(sc) ? 'empty' : 'populated';
  }

  if (overrides?.snapshot && state.stageMode === 'live') {
    const sources = actions.getCompareSources(sc, chosenPreset, getLiveCommentsFor(sc.id));
    if (sources.some(source => source.id === overrides.snapshot)) {
      if (state.devCompareMode) actions.exitDevCompareMode();
      state.snapshotCompareScreenId = sc.id;
      state.compareMode = true;
      state.compareSourceId = overrides.snapshot;
      state.compareLayout = 'swipe';
      state.comparePos = 50;
    }
  }
  state.cursorMode = 'interact';
  syncUrl(pushHistory);
  actions.render(false);
}
