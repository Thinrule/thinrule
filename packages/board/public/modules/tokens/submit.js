import { apiFetch } from '../api/client.js';
import { toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { syncUrl } from '../navigation/history.js';
import { getCurrentLiveAppRoute } from '../navigation/live-route.js';
import { getActivePreset, getScreen } from '../navigation/screens.js';
import { frameSession } from '../stage/lifecycle.js';
import { render } from '../stage/render.js';
import { requestScrollCommentToTop } from '../threads/order.js';
import { MAX_TOKEN_DIFF_CHANGES } from '../threads/token-diff.js';
import { getCommentUid } from '../utils/status.js';
import { buildTokenDiffCommentBody, buildTokenDiffSummaryText, computeDraftTotalAffectedFallback, getTokenDraftList } from '../utils/token-css.js';
import { clearTokenDraft } from './draft.js';
import { tokenDiffCreatedLoadSeq } from './verify.js';

let sendingTokenDiff = false;
export async function submitTokenDiffToAgent() {
  if (!state.tokenLabEnabled) return;
  const changes = getTokenDraftList();
  if (changes.length === 0 || sendingTokenDiff) return;
  if (changes.length > MAX_TOKEN_DIFF_CHANGES) {
    state.tokenDiffError = `Too many edits (${changes.length}/${MAX_TOKEN_DIFF_CHANGES} max). Draft kept - split or reset some changes before sending.`;
    render(true);
    toast(state.tokenDiffError);
    return;
  }
  const sc = getScreen(state.activeScreenId);
  if (!sc) return;
  state.tokenDiffError = '';
  sendingTokenDiff = true;
  try {
    const activePreset = getActivePreset(sc);
    const currentRoute = getCurrentLiveAppRoute(sc) || sc.route || '';
    const totalAffected = Math.max(changes.length, state.tokenDraftTotalAffected || computeDraftTotalAffectedFallback());
    const tokenDiff = {
      route: currentRoute,
      state: activePreset?.id || state.demoMode || 'filled',
      summary: buildTokenDiffSummaryText(changes, totalAffected),
      totalAffectedNodes: totalAffected,
      changes: changes.map((ch) => ({
        id: ch.id,
        scope: ch.scope,
        category: ch.category,
        property: ch.property,
        tokenName: ch.tokenName || '',
        selector: ch.selector || '',
        selectors: Array.isArray(ch.selectors) ? ch.selectors.slice(0, 24) : [],
        before: ch.before,
        after: ch.after,
        sourceType: ch.sourceType || (ch.tokenName ? 'token' : 'unbound_hardcoded'),
        confidence: ch.confidence ?? 0.9,
        affectedCount: Number(ch.affectedCount || ch.fallbackUsageCount || 1),
        affectedSelectors: Array.isArray(ch.affectedSelectors) ? ch.affectedSelectors.slice(0, 24) : [],
      })),
      verification: null,
    };
    const first = tokenDiff.changes[0];
    const compKey = `Token Lab · ${first.tokenName || first.selector || first.property}`;
    const res = await apiFetch('api/comments', {
      method: 'POST',
      body: JSON.stringify({
        screenId: state.activeScreenId,
        pinX: 50,
        pinY: 12,
        pinW: 0,
        pinH: 0,
        componentKey: compKey,
        appRoute: currentRoute,
        stageMode: 'live',
        liveSource: state.liveSource,
        demoMode: state.demoMode,
        presetId: activePreset?.id || '',
        text: buildTokenDiffCommentBody(tokenDiff),
        tokenDiff,
        bucket: 'live',
        author: state.session?.author,
        role: state.session?.role,
      }),
    });
    const created = res.comment;
    if (created && !created.tokenDiff) {
      created.tokenDiff = tokenDiff;
    }
    state.comments.push(created);
    tokenDiffCreatedLoadSeq.set(created.id, frameSession.iframeLoadSeq);
    if (res.lifecycleStatus && res.screenId) {
      state.lifecycles[res.screenId] = {
        lifecycleStatus: res.lifecycleStatus,
        author: state.session?.author,
        updatedAt: created.updatedAt,
      };
    }
    clearTokenDraft({ silent: true });
    state.drawerTab = 'threads';
    state.reviewScope = 'screen';
    state.commentStatusFilter = 'all';
    state.activeCommentId = created.id;
    state.highlightedCommentId = created.id;
    requestScrollCommentToTop(created.id, { behavior: 'smooth' });
    syncUrl();
    render(true);
    toast(`${getCommentUid(created)} Token diff sent`);
  } catch (err) {
    state.tokenDiffError = err?.message || 'Failed to send token diff. Your draft was kept.';
    render(true);
    toast(`Failed to send token diff: ${state.tokenDiffError}`);
  } finally {
    sendingTokenDiff = false;
  }
}
