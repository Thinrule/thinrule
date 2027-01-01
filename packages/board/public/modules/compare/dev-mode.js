import { getDevScopeMeta, getScreenDevScope, sanitizeDevPreviewUrl } from '../../dev-parity.js';
import { playHardwareToggle } from '../../hardware-audio.js';
import { apiFetch } from '../api/client.js';
import { $, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { extractIframeRouteFromWindow, syncBoardToLiveAppRoute } from '../navigation/live-route.js';
import { getScreen } from '../navigation/screens.js';
import { apply2UpLeftRailAutoCollapse, isDevCompareActiveFor, restoreLeftRailAfter2Up } from '../stage/panels.js';
import { render } from '../stage/render.js';
import { detachSwipeScrollSync, stabilizeCompareSwipeIframe } from '../stage/swipe-frames.js';
import { exitDevCompareMode, resetDevParityDiffState, runLiveDevParityScan, scheduleLiveDevParityScan } from './dev-parity.js';
import { exitVariantCompareMode } from './variants.js';

export async function saveDevScope(screenId, scope) {
  const data = await apiFetch('api/dev-parity/scope', {
    method: 'POST',
    body: JSON.stringify({ screenId, scope }),
  });
  if (data?.devParity) state.devParity = data.devParity;
  if (scope === 'later' && state.devCompareMode && state.activeScreenId === screenId) {
    exitDevCompareMode();
    toast('Moved to Later - Dev parity comparison disabled');
    render(false);
    return;
  }
  toast(`Dev parity scope: ${getDevScopeMeta(scope, state.locale).label}`);
  render(true);
}

export async function saveDevBlockVerdict(screenId, blockKey, verdict, reasonOverride = null) {
  const curItem = state.devParityDiff?.items?.find((x) => x.key === blockKey) || null;
  const existing = state.devParity?.blockVerdicts?.[screenId]?.[blockKey] || null;
  const reason = reasonOverride !== null ? reasonOverride : existing?.reason || '';
  const data = await apiFetch('api/dev-parity/verdict', {
    method: 'POST',
    body: JSON.stringify({
      screenId,
      blockKey,
      verdict,
      reason,
      blockLabel: curItem?.label || existing?.blockLabel || blockKey,
      etalonSummary: curItem?.etalonSummary || existing?.etalonSummary || '',
      devSummary: curItem?.devSummary || existing?.devSummary || '',
      designFingerprint: curItem?.designFingerprint ?? existing?.designFingerprint ?? '',
      devFingerprint: curItem?.devFingerprint ?? existing?.devFingerprint ?? '',
    }),
  });
  if (data?.devParity) state.devParity = data.devParity;
  const sc = getScreen(screenId);
  if (sc && isDevCompareActiveFor(sc)) {
    runLiveDevParityScan(sc, { rescanAfterSettle: false });
  } else {
    render(true);
  }
}

export function toggleDevCompareMode({ forcedLayout = null } = {}) {
  state.openPopover = null;
  if (!state.devCompareMode && state.level === 'inbox' && state.liveSource === 'app') {
    try {
      const liveFr = $('live-iframe');
      const liveRoute = extractIframeRouteFromWindow(liveFr?.contentWindow);
      if (liveRoute) {
        syncBoardToLiveAppRoute(liveRoute, { fromIframe: liveFr });
      }
    } catch {
      // ignore cross-origin
    }
  }
  const sc = getScreen(state.activeScreenId);
  if (!sc) return false;
  if (state.devCompareMode && !forcedLayout) {
    const wasTwoUp = Boolean($('compare-twoup-grid'));
    exitDevCompareMode();
    playHardwareToggle(0.92, 0.04);
    toast('Exited Design vs Dev (X)');
    render(!wasTwoUp);
    return true;
  }
  const safeDevUrl = sanitizeDevPreviewUrl(sc.devAppUrl || '', state.devParity?.devTarget?.baseUrl || '');
  if (!safeDevUrl || getScreenDevScope(state.devParity, sc) === 'later') {
    state.hideRightDrawer = false;
    state.drawerTab = 'parity';
    toast(safeDevUrl ? 'Screen is marked Later - switch to Dev Now to compare' : 'No safe Dev preview URL configured for this screen');
    render(true);
    return true;
  }
  if (forcedLayout) {
    state.devCompareLayout = forcedLayout === 'swipe' ? 'swipe' : '2up';
  }
  exitVariantCompareMode();
  state.compareMode = false;
  state.pendingPin = null;
  state.inlinePopoverCommentId = null;
  resetDevParityDiffState();
  state.devCompareMode = true;
  state.hideRightDrawer = false;
  state.drawerTab = 'parity';
  playHardwareToggle(1.08, 0.04);
  toast(state.devCompareLayout === 'swipe' ? 'Design vs Dev · Swipe (X · ⇧X)' : 'Design vs Dev · Side-by-side (X · ⇧X)');
  if (state.devCompareLayout !== 'swipe') {
    apply2UpLeftRailAutoCollapse();
    render(false);
  } else {
    render(true);
  }
  scheduleLiveDevParityScan(sc, 320, true);
  return true;
}

export function setDevCompareLayout(nextLayout) {
  state.openPopover = null;
  const normalized = nextLayout === 'swipe' ? 'swipe' : '2up';
  if (!state.devCompareMode) {
    return toggleDevCompareMode({ forcedLayout: normalized });
  }
  if (state.devCompareLayout === normalized) return true;
  exitVariantCompareMode();
  state.compareMode = false;
  if (normalized === '2up') {
    detachSwipeScrollSync();
    stabilizeCompareSwipeIframe($('live-iframe'), false);
  }
  resetDevParityDiffState();
  state.devCompareLayout = normalized;
  if (normalized === '2up') apply2UpLeftRailAutoCollapse();
  else restoreLeftRailAfter2Up();
  playHardwareToggle(normalized === 'swipe' ? 1.06 : 0.96, 0.04);
  toast(normalized === 'swipe' ? 'Dev compare layout: Swipe (⇧X)' : 'Dev compare layout: Side-by-side (⇧X)');
  render(false);
  scheduleLiveDevParityScan(getScreen(state.activeScreenId), 300, true);
  return true;
}
