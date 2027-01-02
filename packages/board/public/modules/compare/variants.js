import { apiFetch } from '../api/client.js';
import { computeSyncSig } from '../api/events.js';
import { $, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { cancelLiveInlineTextEdit } from '../inline-edit/bar.js';
import { getDefaultVariantPair, getScreenVariants } from '../navigation/entries.js';
import { syncUrl } from '../navigation/history.js';
import { getScreen, getScreenPresets, resolveScreenId } from '../navigation/screens.js';
import { getEffectiveVariantGroup, getVariantGroupChosenKey } from '../navigation/variants.js';
import { triggerZbsCelebration } from '../runtime/modals.js';
import { openInbox } from '../stage/open.js';
import { apply2UpLeftRailAutoCollapse, restoreLeftRailAfter2Up } from '../stage/panels.js';
import { render } from '../stage/render.js';
import { syncVariantGroupsFromResponse } from '../stage/variants.js';
import { saveVerdict } from '../stage/verdict.js';
import { getVerdict } from '../utils/screen-status.js';
import { exitDevCompareMode } from './dev-parity.js';

export async function pickCompareVariant(targetRef) {
  if (!targetRef) return;
  state.openPopover = null;
  const activeSc = getScreen(state.activeScreenId);
  const eff = getEffectiveVariantGroup(activeSc);
  const siblingVariants = getScreenVariants(activeSc);
  const matchedVar = siblingVariants.find(
    (v) => v.refId === targetRef || (v.screenId && v.screenId === targetRef)
  );
  const isDynamic = Boolean(
    eff?.vg && (eff.isDynamic || (state.dynamicVariantGroups || []).some((dg) => dg && dg.id === eff.vg.id))
  );
  if (isDynamic && eff?.vg?.id) {
    const vKey = matchedVar?.key || '';
    if (!vKey) return;
    const already = getVariantGroupChosenKey(eff.vg).toUpperCase() === vKey.toUpperCase();
    const res = await apiFetch('api/variant-groups/manage', {
      method: 'POST',
      body: JSON.stringify({
        action: 'pick',
        groupId: eff.vg.id,
        chosenKey: already ? '' : vKey,
        author: state.session?.author,
      }),
    });
    syncVariantGroupsFromResponse(res);
    state.lastSyncSig = computeSyncSig(state);
    if (!already) triggerZbsCelebration('approved');
    toast(already ? `Cleared Variant ${vKey} selection` : `Picked Variant ${vKey}`);
    render(true);
    return;
  }

  const targetSid = matchedVar?.screenId || targetRef;
  const canonical = resolveScreenId(targetSid);
  const already = getVerdict(canonical) === 'ok';
  const targetSc = getScreen(targetSid);
  const targetSibs = getScreenVariants(targetSc);
  if (!already && targetSibs.length >= 2) {
    for (const sib of targetSibs) {
      const sibCanonical = resolveScreenId(sib.screenId);
      if (sibCanonical && sibCanonical !== canonical && getVerdict(sibCanonical) === 'ok') {
        await saveVerdict(sib.screenId, null, undefined, undefined, null, false);
      }
    }
  }
  await saveVerdict(targetSid, already ? null : 'ok', undefined, undefined, null);
  if (already) {
    for (const k of Object.keys(state.verdicts)) {
      if (k.startsWith(`${canonical}@`)) delete state.verdicts[k];
    }
  } else {
    triggerZbsCelebration('approved');
  }
  const vKey = matchedVar?.key || 'variant';
  toast(already ? `Cleared Variant ${vKey} selection` : `Picked Variant ${vKey}`);
  render(true);
}

export function exitVariantCompareMode() {
  state.snapshotCompareScreenId = null;
  state.compareMode = false;
  state.compareDiffMode = false;
  state.comparePickerOpen = false;
  state.variantComparePair = null;
  restoreLeftRailAfter2Up();
}

export function selectVariantByRef(targetRef) {
  if (!targetRef) return false;
  const sc = getScreen(state.activeScreenId);
  const variants = getScreenVariants(sc);
  const matched = variants.find((v) => v.refId === targetRef || (v.isScreenBacked && v.screenId === targetRef));
  const wasComparing = state.compareMode;
  if (wasComparing) {
    exitVariantCompareMode();
  }
  if (matched && !matched.isScreenBacked) {
    const effVg = getEffectiveVariantGroup(sc);
    const hostId = (effVg && !effVg.isMember ? sc.id : effVg?.hostScreenId) || sc.id;
    state.activeDynamicVariantRef = matched.refId;
    if (hostId && hostId !== state.activeScreenId) {
      openInbox(hostId, true, { keepDynamicVariantRef: true });
    } else {
      syncUrl();
      render(false);
    }
    return true;
  }
  state.activeDynamicVariantRef = null;
  const targetId = matched?.screenId || targetRef;
  const targetSc = state.screens.find((s) => s.id === targetId);
  const keepPreset =
    state.activePresetId && getScreenPresets(targetSc).some((p) => p.id === state.activePresetId)
      ? state.activePresetId
      : undefined;
  if (targetId !== state.activeScreenId) {
    openInbox(targetId, true, keepPreset ? { preset: keepPreset } : null);
  } else {
    syncUrl();
    render(false);
  }
  return true;
}

export function activateVariantSplitCompare(sc, leftId = null, rightId = null, opts = null) {
  const eff = getEffectiveVariantGroup(sc);
  const variants = getScreenVariants(sc);
  if (variants.length < 2) return false;
  if (eff && !eff.isMember && sc?.id) {
    state.variantReturnHostId = sc.id;
  }
  const def = getDefaultVariantPair(sc);
  const pair = {
    leftId: leftId || def.leftId,
    rightId: rightId || def.rightId,
  };
  if (pair.leftId === pair.rightId) {
    const other = variants.find((v) => v.refId !== pair.leftId);
    if (!other) return false;
    pair.rightId = other.refId;
  }
  const isPhone = typeof window !== 'undefined' && window.innerWidth <= 768;
  const wasAlreadyVariantComparing = Boolean(state.compareMode && state.variantComparePair);
  const requestedLayout = opts?.layout === 'swipe' ? 'swipe' : opts?.layout === '2up' ? '2up' : null;
  const nextLayout = isPhone ? 'swipe' : requestedLayout || (wasAlreadyVariantComparing ? state.compareLayout : '2up');
  if (state.devCompareMode) exitDevCompareMode();
  state.snapshotCompareScreenId = null;
  state.compareMode = true;
  state.compareLayout = nextLayout;
  state.variantComparePair = pair;
  if (typeof cancelLiveInlineTextEdit === 'function') {
    cancelLiveInlineTextEdit({ keepDraft: false });
  }
  state.pendingPin = null;
  state.inlinePopoverCommentId = null;
  state.comparePos = 50;
  if (nextLayout === '2up') {
    apply2UpLeftRailAutoCollapse();
  } else {
    restoreLeftRailAfter2Up();
  }
  const vgId = eff?.vg?.id || sc.id;
  state.dismissedVariantGroups.delete(vgId);
  state.storyBarExpanded = false;
  const rightSc = state.screens.find((s) => s.id === pair.rightId);
  const targetSc = rightSc || sc;
  const targetScreenId = targetSc?.id || sc?.id || null;
  const keepPreset =
    state.activePresetId && getScreenPresets(targetSc).some((p) => p.id === state.activePresetId)
      ? state.activePresetId
      : undefined;
  const preserveCommentId = opts?.preserveCommentId || state.urlCommentId || state.activeCommentId || null;
  if (targetScreenId && state.activeScreenId !== targetScreenId) {
    openInbox(targetScreenId, false, {
      ...(keepPreset ? { preset: keepPreset } : {}),
      ...(preserveCommentId
        ? {
            activeCommentId: preserveCommentId,
            urlCommentId: opts?.preserveCommentId || state.urlCommentId || null,
          }
        : {}),
      keepVariantCompare: true,
    });
  } else {
    if (preserveCommentId) {
      state.activeCommentId = preserveCommentId;
      if (opts?.preserveCommentId) state.urlCommentId = opts.preserveCommentId;
    }
    syncUrl();
    render(nextLayout === 'swipe' && !Boolean($('compare-twoup-grid')));
  }
  return true;
}
