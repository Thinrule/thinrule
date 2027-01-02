export const AUTHOR_KEY = 'thinrule_board_author';
export const CHROME_KEY = 'thinrule_board_chrome';
export const THEME_KEY = 'thinrule_theme';
export const HW_SKIN_KEY = 'board_hw_skin_v1';
export const HW_ACCENT_KEY = 'board_hw_accent_v1';
export const DEFAULT_THEME = 'thinrule';
export const VALID_THEMES = ['thinrule'];
export const THEME_DEFAULT_CHROME = { thinrule: 'light' };
export const ALL_PRODUCT_VIEW = '__all_product__';
export const ALL_STORYBOOK_VIEW = '__all_storybook__';
export const STORYBOOK_CHAPTER_ID = 'ch-storybook-ui';

const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);
const record = value => isRecord(value) ? value : {};
const text = value => typeof value === 'string' ? value.trim() : '';
const strings = values => Array.isArray(values) ? [...new Set(values.map(text).filter(Boolean))] : [];

function issueTemplate(value) {
  const template = text(value);
  if (!template.includes('{id}')) return '';
  try {
    const url = new URL(template);
    if (url.protocol === 'https:' && !url.username && !url.password && url.pathname.includes('%7Bid%7D')) return template;
  } catch {}
  return '';
}

export function buildIssueUrl(profile, id) {
  const template = issueTemplate(profile?.linearIssueUrlTemplate);
  return template && text(id) ? template.replaceAll('{id}', encodeURIComponent(text(id))) : '';
}

// Accept a BoardProjectProfile directly, or its bootstrap envelope.
export function normalizeProjectProfile(input = {}) {
  const data = record(input);
  const raw = record(data.projectProfile ?? data);
  const projectMeta = Object.fromEntries(Object.entries(record(raw.projectMeta))
    .filter(([id, meta]) => id && isRecord(meta))
    .map(([id, meta]) => [id, { ...meta, id }]));
  const viewRoles = Object.fromEntries(Object.entries(record(raw.viewRoles)).map(([project, roles]) => {
    const seen = new Set();
    const clean = [];
    for (const role of Array.isArray(roles) ? roles : []) {
      const id = text(role?.id);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      clean.push({
        id, label: text(role.label) || id, desc: text(role.desc),
        presetHints: strings(role.presetHints), screenIds: strings(role.screenIds),
      });
    }
    return [project, clean];
  }));
  const prefix = text(raw.localStoragePrefix);
  return {
    defaultProject: text(raw.defaultProject) || text(data.defaultProject) || text(data.projectId) || 'demo',
    projectMeta, viewRoles,
    storybookChapterIds: Array.isArray(raw.storybookChapterIds)
      ? strings(raw.storybookChapterIds) : [STORYBOOK_CHAPTER_ID],
    linearIssueUrlTemplate: issueTemplate(raw.linearIssueUrlTemplate),
    localStoragePrefix: /^[a-z0-9._:-]{1,80}$/i.test(prefix) ? prefix : '',
  };
}

let storagePrefix = '';
export function setStoragePrefix(prefix) {
  storagePrefix = prefix;
}

export const preferences = {
  getItem(key) {
    try { return localStorage.getItem(storagePrefix + key); } catch { return null; }
  },
  setItem(key, value) {
    try { localStorage.setItem(storagePrefix + key, value); } catch {}
  },
  removeItem(key) {
    try { localStorage.removeItem(storagePrefix + key); } catch {}
  },
};

export function createInitialState({ search = '', theme = DEFAULT_THEME, chrome = '', saved = {} } = {}) {
  return {
    projectProfile: normalizeProjectProfile(),
    approvePromptDismissed: new Set(),
    showDockHotkeys: false,
    snapshotCompareScreenId: null,
    viewRole: 'all',
    lastSyncSig: '',
    initialDeepLinkApplied: false,
    lastIframeScreenId: null,
    session: null,
    projectId: new URLSearchParams(search).get('project') || 'demo',
    defaultProject: 'demo',
    projectMeta: { id: 'demo', title: 'Thinrule', subtitle: '', assetBase: '' },
    projects: [],
    storybookAvailable: false,
    hasProjectRules: false,
    shotsAvailable: false,
    appPreviewAvailable: false,
    demoShare: null,
    devPreviewAvailable: false,
    devParity: { devTarget: { label: 'Live Dev', repo: '', commit: '', branch: 'main', baseUrl: '', dataMode: 'golden_seed', dataNote: '' }, scopes: {}, blockVerdicts: {} },
    devCompareMode: false,
    devCompareLayout: '2up', // '2up' | 'swipe'
    devParityDiff: null,
    devParityScanScreenId: '',
    devParitySelectedBlock: '',
    devParityOverlay: false,
    devParityScanning: false,
    devBriefCopied: false,
    transcribeAvailable: false,
    distillAvailable: false,
    studioTab: 'appearance',
    aiSettings: null,
    aiDraft: { enabled: false, provider: 'openai', model: 'gpt-4.1-mini', customModel: '', apiKey: '' },
    aiSaving: false,
    aiTesting: false,
    aiTestResult: null,
    surfaceProfile: 'board',
    tokenLabEnabled: false,
    mcpConnectEnabled: true,
    teamEnabled: false,
    dsLabPath: '',
    chapters: [],
    subchapters: [],
    screens: [],
    sliceDependencies: {},
    featureSpecs: {},
    verdicts: {},
    lifecycles: {},
    priorities: {},
    comments: [],
    expandedChapters: new Set(),
    expandedFocusSubs: new Set(),
    selectedSubchapterId: null,
    lastMapSubchapterId: ALL_PRODUCT_VIEW,
    sidebarWorld: 'screens', // 'screens' | 'design_system'
    dsSection: 'tokens', // 'tokens' | 'components'
    level: 'map', // 'map' (Screen Map) | 'inbox' (Live Workbench)
    theme,
    chrome: ['light', 'dark'].includes(chrome) ? chrome : THEME_DEFAULT_CHROME[theme] || 'light',
    previewTheme: saved.previewTheme || 'sync',
    liveTokensCache: [],
    liveTokensSourceLabel: '',
    // Token Lab (Read-only Audit + Pro Draft Lab)
    tokenAudit: null,
    tokenAuditLoading: false,
    tokenFilter: 'all', // 'all' | 'color' | 'radius' | 'spacing' | 'unbound'
    tokenUnboundExpanded: false,
    tokenStageMode: 'draft', // 'base' | 'draft' | 'compare'
    tokenComparePeekBase: false,
    tokenDraftChanges: {},
    tokenDraftTotalAffected: 0,
    tokenDiffError: '',
    tokenSelectedKey: null,
    tokenSelectedElement: null,
    tokenDefaultScope: 'token', // 'token' | 'selected' (auto 'selected' when element picked)
    tokenInspectElementMode: false,
    tokenXrayPinned: false,
    tokenVerifyingIds: new Set(),
    tokenVerifyExpandedIds: new Set(),
    // Taste Memory (Track 4 - auto-distilled, zero manual save button)
    tasteSummary: {
      activeCount: 0,
      candidatesCount: 0,
      pendingSignals: 0,
      distillEveryN: 5,
      rules: [],
      candidates: [],
      lastDistilledAt: null,
    },
    license: null,
    tasteRelevantByKey: {},
    tasteDistilling: false,
    mapFilter: 'all',
    lifecycleFilter: null,
    searchQuery: '',
    focusSearchQuery: '',
    mapZoom: 0.95,
    activeScreenId: null,
    activePresetId: null,
    stateAuditSummary: null,
    faultCount: 0,
    storybookOrigin: '',
    screenZoom: 'fit',
    viewportPreset: 'auto',
    viewportW: null,
    viewportH: null,
    compareMode: false,
    compareLayout: String(new URLSearchParams(search).get('compareView') || '').toLowerCase() === 'swipe' ? 'swipe' : '2up',
    prevHideLeftRailBefore2Up: null,
    comparePos: 50,
    compareKnobY: 50,
    compareDiffMode: false,
    compareSourceId: null,
    comparePickerOpen: false,
    variantComparePair: null, // { leftId, rightId } when live-comparing A vs B / B vs C
    variantReturnHostId: null, // live product screen id to return to from A/B/C variants
    dynamicVariantGroups: [],
    variantGroupOverrides: {},
    activeDynamicVariantRef: null,
    storyBarExpanded: false,
    dismissedVariantGroups: new Set(),
    distillingMsgKeys: new Set(),
    shimmerRevealKeys: new Set(),
    showStoryCaptions: false,
    shotPreviewMode: saved.shotPreviewMode || 'compact',
    commentAudience: saved.commentAudience || '',
    deepLinkedResolvedId: null,
    undoStack: [],
    stageMode: 'live', // 'live' | 'shots'
    liveSource: 'app', // 'app' | 'storybook'
    demoMode: 'populated', // dynamic preset demo slug
    cursorMode: 'interact', // 'interact' (V) | 'comment' (C) | 'edit_text' (E)
    confirmDeleteCommentId: null,
    showPinsInInteract: true,
    prevHideLeftBeforeEye: null,
    prevHideRightBeforeEye: null,
    showResolvedComments: false,
    commentStatusFilter: 'all', // 'all' | 'open' | 'in_progress' | 'ready_for_review'
    pinnedVisibleCommentIds: new Set(),
    drawerTab: 'threads', // 'threads' | 'tokens'
    reviewScope: 'screen', // 'screen' | 'all'
    activeCommentId: null,
    urlCommentId: null,
    highlightedCommentId: null,
    expandedAllCommentId: null,
    editingMessage: null, // { commentId, replyId: null | string, draft: string }
    inlinePopoverCommentId: null,
    inlinePopoverDragPos: {}, // { [commentId]: { left: number, top: number } }
    routeHistory: [],
    pendingPin: null, // { pinX, pinY, pinW, pinH, componentKey, appRoute, appViewState, stageMode, liveSource, demoMode, presetId }
    currentIframeRoute: '',
    pendingIframeRoute: null,
    currentIframeScrollY: 0,
    currentIframeViewSig: '',
    pendingIframeViewState: null,
    pendingStageScrollCommentId: null,
    storybookSubroute: null, // { subroute: string, label: string } | null
    storybookSubrouteLabels: {},
    linkCopied: false,
    batchCopied: false,
    hideLeftRail: false,
    leftRailUserToggled: false,
    hideRightDrawer: false,
    mobileDrawer: null, // null | 'nav' | 'comments' | 'actions'
    openPopover: null, // null | 'verdict' | 'props' | 'account' | 'shortcuts' | 'projects' | 'release' | 'score' | 'changes' | 'studio'
    hwSkin: saved.hwSkin || 'base',
    hwAccent: saved.hwAccent || 'orange',
    locale: saved.locale || 'en',
    scoreTab: 'project', // 'project' | 'sections' | 'screen' | 'passport'
    showScore: false,
    qualityScore: null,
    showChecks: false,
    checksLiteOnly: false,
    liteChecksResult: null,
    boardEdition: 'solo',
    activeTaskId: 'default-task',
    corePreviewOpen: false,
    corePreviewScene: 'map-retina',
    checksTab: 'auto', // 'auto' | 'issues' | 'core' | 'typography' | 'a11y' | 'craft' | 'perf'
    checksLatest: null,
    checksRunning: false,
    checksError: '',
    changeLedger: [],
    changeLedgerCount: 0,
    changesScope: 'all',
    changesQuery: '',
    linkingChangeCommentId: '',
    linkingChangeBusy: false,
    brainContext: null,
    brainPromptCopied: false,
    stageAppCrash: null,
    release: null,
    releaseHistory: [],
    initialReleaseId: null,
    pendingNewRelease: null,
    iframeCacheBust: '',
    releasePopoverTab: 'commits', // 'commits' (What changed) | 'branches' (Product areas)
    releaseTrackFilter: 'all',
    showHotkeyBar: false,
    replyQuotes: {},
    replyAttachments: {},
    expandedOrigKeys: new Set(),
    expandedHistoryIds: new Set(),
    expandedChangesCommentIds: new Set(),
    summarizingThreadIds: new Set(),
    summaryAutoRequestedKeys: new Set(),
  };
}
