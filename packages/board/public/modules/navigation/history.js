import { DEFAULT_THEME, ALL_PRODUCT_VIEW, ALL_STORYBOOK_VIEW } from '../core/state.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { postToLiveIframe } from '../core/dom.js';
import { getScreen, getActivePreset, getActiveLiveSource } from './screens.js';
import { getActiveVariantComparePair, getEffectiveStageMode } from './entries.js';
import { formatViewportQueryValue } from '../utils/viewport.js';
import { actions } from '../core/actions.js';

export function isAllReviewScope() {
  return state.drawerTab === 'all_comments' || (state.drawerTab === 'threads' && state.reviewScope === 'all');
}

export function drawerTabToParam(tab) {
  if (tab === 'threads' && state.reviewScope === 'all') return 'all_comments';
  if (tab === 'threads') return 'comments';
  if (tab === 'dev') return 'code';
  return tab;
}

export function paramToDrawerTab(param) {
  if (param === 'comments' || param === 'threads') return 'threads';
  if (param === 'all_comments' || param === 'all') return 'all_comments';
  if (param === 'code' || param === 'dev') return 'dev';
  if (param === 'parity') return 'parity';
  if (param === 'spec') return 'spec';
  if (param === 'tokens') return state.tokenLabEnabled ? 'tokens' : 'threads';
  return 'threads';
}

let boardHistoryTrail = [];

let boardHistoryPos = -1;

let isHandlingPopstate = false;

export function describeCurrentBoardNavTarget() {
  if (state.level === 'inbox' && state.activeScreenId) {
    const sc = getScreen(state.activeScreenId);
    const raw = String(sc?.title || state.activeScreenId);
    const parts = raw.split('·');
    return (parts.length > 1 ? parts[parts.length - 1] : raw).trim().slice(0, 34) || 'Screen';
  }
  if (state.sidebarWorld === 'design_system') {
    if (!state.selectedSubchapterId || state.selectedSubchapterId === ALL_STORYBOOK_VIEW) {
      return 'All components';
    }
    const sub = state.subchapters.find((s) => s.id === state.selectedSubchapterId);
    return String(sub?.title || 'Storybook').slice(0, 34);
  }
  if (!state.selectedSubchapterId || state.selectedSubchapterId === ALL_PRODUCT_VIEW) {
    return 'All screens';
  }
  const sub = state.subchapters.find((s) => s.id === state.selectedSubchapterId);
  return String(sub?.title || 'Map').slice(0, 34);
}

export function getBoardSwipeNavTarget(dir) {
  if (dir === 'back') {
    if (boardHistoryPos > 0 && boardHistoryTrail[boardHistoryPos - 1]) {
      return { kind: 'history', label: boardHistoryTrail[boardHistoryPos - 1].label || 'Previous' };
    }
    if (state.level === 'inbox') {
      const sc = state.activeScreenId ? getScreen(state.activeScreenId) : null;
      const isSb = Boolean(sc && isStorybookChapterId(sc.chapterId));
      return { kind: 'map', targetSub: isSb ? ALL_STORYBOOK_VIEW : ALL_PRODUCT_VIEW, label: isSb ? 'All components' : 'All screens' };
    }
    return null;
  }
  if (dir === 'forward') {
    if (boardHistoryPos >= 0 && boardHistoryPos < boardHistoryTrail.length - 1 && boardHistoryTrail[boardHistoryPos + 1]) {
      return { kind: 'history', label: boardHistoryTrail[boardHistoryPos + 1].label || 'Next' };
    }
    return null;
  }
  return null;
}

export function executeBoardHistoryNav(dir) {
  const target = getBoardSwipeNavTarget(dir);
  if (!target) return false;
  if (dir === 'back') {
    if (target.kind === 'history') {
      window.history.back();
      return true;
    }
    if (target.kind === 'map') {
      actions.backToMap(target.targetSub, true);
      return true;
    }
  } else if (dir === 'forward' && target.kind === 'history') {
    window.history.forward();
    return true;
  }
  return false;
}

export function navigateIframeWithoutHistory(iframe, nextUrlObj, rawUrl) {
  if (!iframe) return;
  try {
    const win = iframe.contentWindow;
    if (win && win.location && nextUrlObj?.href && win.location.href && win.location.href !== 'about:blank') {
      win.location.replace(nextUrlObj.href);
      return;
    }
  } catch {
    if (nextUrlObj?.href && postToLiveIframe({ type: 'thinrule:navigate-replace', url: nextUrlObj.href }, iframe)) {
      return;
    }
  }
  iframe.setAttribute('src', rawUrl);
}

export function syncUrl(push = false) {
  const url = new URL(window.location.href);
  url.searchParams.delete('snapshot');
  if (state.viewRole && state.viewRole !== 'all') url.searchParams.set('role', state.viewRole);
  else url.searchParams.delete('role');
  if (state.projectId && state.projectId !== state.defaultProject) {
    url.searchParams.set('project', state.projectId);
  } else {
    url.searchParams.delete('project');
  }
  if (state.theme && state.theme !== DEFAULT_THEME) {
    url.searchParams.set('theme', state.theme);
  } else {
    url.searchParams.delete('theme');
  }
  if (state.level === 'inbox' && state.activeScreenId) {
    url.searchParams.delete('world');
    url.searchParams.delete('sub');
    const sc = getScreen(state.activeScreenId);
    if (sc) {
      const effectiveStage = getEffectiveStageMode(sc);
      const activeSource = getActiveLiveSource(sc);
      const hasVariantCmp = Boolean(state.compareMode && getActiveVariantComparePair(sc));
      url.searchParams.set('screen', sc.id);
      if (state.compareMode) {
        url.searchParams.set('mode', 'compare');
        if (!hasVariantCmp && state.compareSourceId) url.searchParams.set('snapshot', state.compareSourceId);
        if (hasVariantCmp && state.compareLayout === 'swipe') {
          url.searchParams.set('compareView', 'swipe');
        } else {
          url.searchParams.delete('compareView');
        }
      } else if (effectiveStage === 'live' || effectiveStage === 'shots') {
        url.searchParams.set('mode', effectiveStage);
        url.searchParams.delete('compareView');
      } else {
        url.searchParams.delete('mode');
        url.searchParams.delete('compareView');
      }
      if (effectiveStage === 'live' && activeSource) {
        url.searchParams.set('source', activeSource);
      } else {
        url.searchParams.delete('source');
      }
      const preset = effectiveStage === 'live' && activeSource && getActivePreset(sc);
      if (preset) url.searchParams.set('preset', preset.id);
      else url.searchParams.delete('preset');
      if (effectiveStage === 'live' && activeSource === 'app') {
        url.searchParams.set('demo', state.demoMode || 'populated');
      } else {
        url.searchParams.delete('demo');
      }
      url.searchParams.set('tab', drawerTabToParam(state.drawerTab));
      const vpParam = formatViewportQueryValue(state);
      if (vpParam) {
        url.searchParams.set('viewport', vpParam);
      } else {
        url.searchParams.delete('viewport');
      }
      url.searchParams.delete('vp');
      if (state.urlCommentId) {
        url.searchParams.set('comment', state.urlCommentId);
      } else {
        url.searchParams.delete('comment');
      }
    }
  } else {
    url.searchParams.delete('screen');
    url.searchParams.delete('mode');
    url.searchParams.delete('compareView');
    url.searchParams.delete('source');
    url.searchParams.delete('preset');
    url.searchParams.delete('demo');
    url.searchParams.delete('tab');
    url.searchParams.delete('comment');
    if (state.sidebarWorld === 'design_system') {
      url.searchParams.set('world', 'storybook');
    } else {
      url.searchParams.delete('world');
    }
    if (
      state.selectedSubchapterId &&
      state.selectedSubchapterId !== ALL_PRODUCT_VIEW &&
      state.selectedSubchapterId !== ALL_STORYBOOK_VIEW
    ) {
      url.searchParams.set('sub', state.selectedSubchapterId);
    } else {
      url.searchParams.delete('sub');
    }
  }
  if (/^#(screen|comment)=/i.test(url.hash || '')) {
    url.hash = '';
  }
  const nextUrl = url.pathname + url.search + url.hash;
  const curUrl = window.location.pathname + window.location.search + window.location.hash;
  const label = describeCurrentBoardNavTarget();
  const entryMeta = {
    projectId: state.projectId,
    level: state.level,
    screenId: state.level === 'inbox' ? state.activeScreenId : null,
    sidebarWorld: state.sidebarWorld,
    subchapterId: state.selectedSubchapterId,
    presetId: state.activePresetId,
    label,
  };
  if (boardHistoryTrail.length === 0) {
    boardHistoryTrail = [{ ...entryMeta, boardNavIdx: 0 }];
    boardHistoryPos = 0;
    try {
      window.history.replaceState({ ...entryMeta, boardNavIdx: 0 }, '', nextUrl);
    } catch {}
    return;
  }
  if (isHandlingPopstate) return;
  if (nextUrl !== curUrl) {
    if (push) {
      const nextIdx = boardHistoryPos + 1;
      const histState = { ...entryMeta, boardNavIdx: nextIdx };
      boardHistoryTrail = boardHistoryTrail.slice(0, nextIdx);
      boardHistoryTrail.push(histState);
      boardHistoryPos = nextIdx;
      window.history.pushState(histState, '', nextUrl);
    } else {
      const histState = { ...entryMeta, boardNavIdx: Math.max(0, boardHistoryPos) };
      if (boardHistoryPos >= 0) boardHistoryTrail[boardHistoryPos] = histState;
      window.history.replaceState(histState, '', nextUrl);
    }
  } else if (boardHistoryPos >= 0 && boardHistoryTrail[boardHistoryPos]) {
    const histState = { ...entryMeta, boardNavIdx: boardHistoryPos };
    boardHistoryTrail[boardHistoryPos] = histState;
    try {
      window.history.replaceState(histState, '', curUrl);
    } catch {}
  }
}

export function syncUrlHash() {
  try {
    if (state.level === 'inbox' && state.activeScreenId) {
      const targetHash = `#screen=${encodeURIComponent(state.activeScreenId)}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    } else if (window.location.hash.startsWith('#screen=')) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
  } catch {
    // ignore history errors in sandboxed iframes
  }
}

export function beginPopstate(entry) {
  isHandlingPopstate = true;
  const index = entry?.boardNavIdx;
  if (Number.isInteger(index) && index >= 0 && index < boardHistoryTrail.length) boardHistoryPos = index;
}

export function endPopstate() {
  isHandlingPopstate = false;
}
