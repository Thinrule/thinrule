import { getCommentStatus } from '../utils/status.js';
import { state } from '../core/store.js';
import { getScreenPresets, getActivePreset, getPresetLabel } from './screens.js';
import { getCurrentLiveAppRoute, getCommentAppRoute } from './live-route.js';
import { formatRouteLabel } from './deep-links.js';
import {
  cleanTabLabel,
  tabLabelsMatch,
  getIframeViewSignature,
  formatViewStateLabel,
  isViewStateActiveInIframe,
} from './view-state.js';
import { actions } from '../core/actions.js';

export function activateIframeViewState(iframe, viewState, attempt = 0) {
  const s = String(viewState || '').trim();
  if (!s || !iframe || !iframe.isConnected) return;
  const parts = s.split('|').map((p) => p.trim()).filter(Boolean);
  const subPart = parts.find((p) => p.startsWith('subroute:'));
  const viewPart = parts.find((p) => p.startsWith('view:'));
  const tabPart = parts.find((p) => p.startsWith('tab:'));

  if (subPart && attempt === 0) {
    const subroute = subPart.slice(9).trim();
    try {
      window.dispatchEvent(new CustomEvent('thinrule:preview-subroute', {
        detail: { iframe, subroute, projectId: state.projectId },
      }));
    } catch {}
    try {
      iframe.contentWindow?.postMessage(
        { type: 'thinrule:board-goto-subroute', subroute },
        window.location.origin
      );
    } catch {
      // ignore
    }
    if (tabPart) {
      setTimeout(() => activateIframeViewState(iframe, tabPart, 1), 160);
    }
    return;
  }

  if (viewPart && attempt === 0 && !isViewStateActiveInIframe(viewPart)) {
    const wantedLabel = viewPart.slice(5).trim().toLowerCase();
    try {
      const doc = iframe.contentDocument;
      const sbRoot = doc?.getElementById('storybook-root');
      if (sbRoot && wantedLabel) {
        // Try clicking a matching back button in main, breadcrumb in header, or sidebar nav item inside Storybook
        const buckets = [
          'main button, main a',
          'header button, header a',
          '[data-slot="sidebar"] button, [data-slot="sidebar"] a, nav button, nav a',
        ];
        const cleanBtnText = (el) =>
          String(el.textContent || '')
            .replace(/^[←\s]+/, '')
            .replace(/\s+\d+$/, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
        const candidates = [];
        const seen = new Set();
        for (const sel of buckets) {
          for (const el of sbRoot.querySelectorAll(sel)) {
            if (seen.has(el)) continue;
            seen.add(el);
            if (cleanBtnText(el) === wantedLabel) {
              candidates.push(el);
            }
          }
        }
        if (candidates.length > 0) {
          const tryClick = (idx) => {
            if (idx >= candidates.length || !iframe.isConnected) return;
            candidates[idx].click();
            setTimeout(() => {
              if (!iframe.isConnected) return;
              if (isViewStateActiveInIframe(viewPart)) {
                if (tabPart) activateIframeViewState(iframe, tabPart, 1);
                return;
              }
              tryClick(idx + 1);
            }, 80);
          };
          tryClick(0);
          return;
        }
      }
    } catch {
      // ignore
    }
  }

  if (!tabPart) return;
  const wantedSteps = tabPart
    .slice(4)
    .split('>')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  if (wantedSteps.length === 0) return;

  const clickStep = (stepIdx) => {
    if (!iframe.isConnected || stepIdx >= wantedSteps.length) {
      if (iframe.isConnected) {
        try {
          state.currentIframeViewSig = getIframeViewSignature(iframe.contentDocument);
        } catch {
          // ignore
        }
        actions.render(true);
      }
      return;
    }
    try {
      const doc = iframe.contentDocument;
      const win = iframe.contentWindow;
      if (!doc || !win) return;
      const wanted = wantedSteps[stepIdx];
      const allTabs = Array.from(doc.querySelectorAll('[role="tab"]'));
      const match = allTabs.find((el) => tabLabelsMatch(cleanTabLabel(el), wanted));
      if (match) {
        const alreadyActive =
          match.getAttribute('aria-selected') === 'true' || match.getAttribute('data-state') === 'active';
        if (!alreadyActive) {
          match.dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
          match.dispatchEvent(new win.MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0 }));
          match.click();
        }
        setTimeout(() => clickStep(stepIdx + 1), 60);
        return;
      }
      if (attempt < 16) {
        setTimeout(() => activateIframeViewState(iframe, viewState, attempt + 1), 180);
      }
    } catch {
      // ignore
    }
  };

  clickStep(0);
}

export function isCommentVisibleOnCurrentStage(c, sc, effectiveStage, activeLiveSource) {
  if (!c) return false;
  if (getCommentStatus(c) === 'resolved') {
    if (state.commentStatusFilter === 'in_progress' || state.commentStatusFilter === 'ready_for_review') {
      return false;
    }
    if (state.commentStatusFilter === 'all' && !state.showResolvedComments && c.id !== state.deepLinkedResolvedId) {
      return false;
    }
    if (sc && c.screenId !== sc.id && c.id !== state.deepLinkedResolvedId) return false;
    if (!state.showResolvedComments && c.id !== state.deepLinkedResolvedId) return false;
  }
  if (c.bucket === 'claude-archive') return true;
  if (c.stageMode && c.stageMode !== effectiveStage) return false;
  if (effectiveStage === 'live') {
    if (c.liveSource && activeLiveSource && c.liveSource !== activeLiveSource) return false;
    if (activeLiveSource === 'app') {
      const presets = getScreenPresets(sc);
      const activePreset = getActivePreset(sc);
      const hasValidPreset = Boolean(c.presetId && presets.some((p) => p.id === c.presetId));
      if (hasValidPreset && activePreset && c.presetId !== activePreset.id) return false;
      if (!c.presetId && c.demoMode && c.demoMode !== state.demoMode) return false;
      const expectedRoute = getCommentAppRoute(c, sc);
      const currentRoute = getCurrentLiveAppRoute(sc);
      if (expectedRoute && currentRoute && expectedRoute !== currentRoute) {
        return false;
      }
    }
    if (c.appViewState && !isViewStateActiveInIframe(c.appViewState)) {
      return false;
    }
  }
  return true;
}

export function describeCommentViewMismatch(c, sc, effectiveStage, activeLiveSource) {
  if (!c || c.bucket === 'claude-archive') return '';
  if (c.stageMode && c.stageMode !== effectiveStage) {
    return c.stageMode === 'shots' ? 'Mode: Mockup' : 'Mode: Live';
  }
  if (effectiveStage === 'live') {
    if (c.liveSource && activeLiveSource && c.liveSource !== activeLiveSource) {
      return c.liveSource === 'storybook' ? 'Source: Storybook' : 'Source: App';
    }
    if (activeLiveSource === 'app') {
      const presets = getScreenPresets(sc);
      const activePreset = getActivePreset(sc);
      const hasValidPreset = Boolean(c.presetId && presets.some((p) => p.id === c.presetId));
      if (hasValidPreset && activePreset && c.presetId !== activePreset.id) {
        return `State: ${getPresetLabel(sc, c.presetId, c.demoMode)}`;
      }
      if (!c.presetId && c.demoMode && c.demoMode !== state.demoMode) {
        return `State: ${getPresetLabel(sc, null, c.demoMode)}`;
      }
      const expectedRoute = getCommentAppRoute(c, sc);
      const currentRoute = getCurrentLiveAppRoute(sc);
      if (expectedRoute && currentRoute && expectedRoute !== currentRoute) {
        const expPath = expectedRoute.split('?')[0];
        const curPath = currentRoute.split('?')[0];
        if (expPath === curPath && c.appViewState) {
          return formatViewStateLabel(c.appViewState);
        }
        return `Route: ${formatRouteLabel(expectedRoute)}`;
      }
    }
    if (c.appViewState && !isViewStateActiveInIframe(c.appViewState)) {
      if (c.appViewState.startsWith('toggle:')) {
        const [lbl, val] = c.appViewState.slice(7).split('=');
        return `Repeat step: turn ${val === 'off' ? 'off' : 'on'} "${String(lbl || '').trim()}"`;
      }
      return formatViewStateLabel(c.appViewState);
    }
  }
  return '';
}
