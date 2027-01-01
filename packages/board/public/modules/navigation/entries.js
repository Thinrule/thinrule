import { isStorybookChapterId, state } from '../core/store.js';
import { lsTip, getCommentStatus } from '../utils/status.js';
import { getValidVariantsForGroup, getEffectiveVariantGroup } from './variants.js';
import { hasLiveCode, getSubchapterScreens } from './screens.js';
import {
  getVerdict,
  getLifecycle,
  getSubchapterSummaryLifecycle,
  getPriority,
  getLiveCommentsFor,
  getOpenCount,
  isNeedsReview,
} from '../utils/screen-status.js';

export function getScreenVariants(sc) {
  if (!sc) return [];
  const eff = getEffectiveVariantGroup(sc);
  if (eff && eff.vg) {
    const valid = getValidVariantsForGroup(eff.vg);
    if (valid.length >= 2) {
      return valid.map((v) => ({
        key: String(v.key || ''),
        label: String(v.label || ''),
        screenId: String(v.screenId || ''),
        refId: String(v.refId || v.screenId || ''),
        preset: String(v.preset || ''),
        previewUrl: String(v.previewUrl || ''),
        isScreenBacked: Boolean(v.isScreenBacked),
        diff: String(v.diff || ''),
        recommended: Boolean(v.recommended),
        active: state.activeDynamicVariantRef
          ? v.refId === state.activeDynamicVariantRef
          : Boolean(v.isScreenBacked && v.screenId === sc.id && eff.isMember),
      }));
    }
  }
  if (Array.isArray(sc.variants) && sc.variants.length >= 2) {
    return sc.variants
      .filter((v) => v && v.screenId && state.screens.some((s) => s.id === v.screenId))
      .map((v, idx) => ({
        key: String(v.key || String.fromCharCode(65 + idx)),
        label: String(v.label || ''),
        screenId: String(v.screenId),
        refId: String(v.screenId),
        preset: '',
        previewUrl: '',
        isScreenBacked: true,
        diff: String(v.diff || ''),
        recommended: Boolean(v.recommended),
        active: v.screenId === sc.id,
      }));
  }
  return [];
}

export function cleanVariantGroupTitle(sc) {
  const explicit = typeof sc?.variantGroup?.title === 'string' ? sc.variantGroup.title.replaceAll('\u2014', '-').trim() : '';
  if (explicit) return explicit;
  const raw = String(sc?.title || sc?.id || '').replaceAll('\u2014', '-').trim();
  const stripped = raw
    .replace(/\s*[·-]\s*(?:Variant|Concept)\s+[A-Za-z0-9].*$/i, '')
    .replace(/\s*\((?:Variant|Concept)\s+[A-Za-z0-9][^)]*\)\s*$/i, '')
    .trim();
  return stripped || raw;
}

export function formatVariantKeysLabel(variants) {
  if (!Array.isArray(variants) || variants.length < 2) return '';
  const keys = variants.map((v, idx) => String(v.key || String.fromCharCode(65 + idx)).trim()).filter(Boolean);
  const joined = keys.join('/');
  if (joined && joined.length <= 9) return joined;
  return `${variants.length} var.`;
}

export function getEntryStatusSummary(members) {
  let in_progress = 0;
  let ready_for_review = 0;
  let resolved = 0;
  for (const m of members) {
    const comments = getLiveCommentsFor(m.id);
    for (const c of comments) {
      const st = getCommentStatus(c);
      if (st === 'in_progress') in_progress += 1;
      else if (st === 'ready_for_review') ready_for_review += 1;
      else resolved += 1;
    }
  }
  const activeCount = in_progress + ready_for_review;
  const accepted = activeCount === 0 && members.some((m) => getVerdict(m.id) === 'ok');
  let visualLs = 'as_is';
  let tip = lsTip('as_is');
  if (ready_for_review > 0) {
    visualLs = 'ready_for_dev';
    tip = `To Review: ${ready_for_review}||Your turn: agent replied or shipped an update.||Review the result and resolve or reply.`;
  } else if (in_progress > 0) {
    visualLs = 'awaiting_review';
    tip = `In Work: ${in_progress}||Agent turn: open comments or tasks waiting for a reply.||Included in Copy comments.`;
  } else if (accepted) {
    visualLs = 'in_prod';
    tip = lsTip('in_prod');
  }
  return { in_progress, ready_for_review, resolved, activeCount, accepted, visualLs, tip };
}

export function pickEntryTargetScreen(members, variants, opts = {}) {
  const activeId = opts.activeScreenId || '';
  if (activeId) {
    const activeMember = members.find((m) => m.id === activeId);
    if (activeMember) return activeMember;
  }
  const recVariant = Array.isArray(variants) ? variants.find((v) => v.recommended) : null;
  const recMember = recVariant ? members.find((m) => m.id === recVariant.screenId) : null;
  if (opts.preferWithPins) {
    if (recMember && getOpenCount(recMember.id) > 0) return recMember;
    const withPin = members.find((m) => getOpenCount(m.id) > 0);
    if (withPin) return withPin;
  }
  if (typeof opts.matchPredicate === 'function') {
    const matched = members.filter(opts.matchPredicate);
    if (matched.length > 0 && matched.length < members.length) {
      if (recMember && matched.includes(recMember)) return recMember;
      const matchedWithPin = matched.find((m) => getOpenCount(m.id) > 0);
      return matchedWithPin || matched[0];
    }
  }
  return recMember || members[0];
}

export function collapseScreenEntries(screens, opts = {}) {
  const list = Array.isArray(screens) ? screens : [];
  const rawEntries = [];
  const byGroupKey = new Map();
  for (const sc of list) {
    if (!sc) continue;
    const ownValid = sc.variantGroup ? getValidVariantsForGroup(sc.variantGroup) : [];
    const vgId = ownValid.length >= 2 && sc.variantGroup?.id ? sc.variantGroup.id : '';
    if (vgId) {
      const key = `${sc.chapterId || ''}::${vgId}`;
      let bucket = byGroupKey.get(key);
      if (!bucket) {
        bucket = { key, vgId, variants: getScreenVariants(sc), members: [] };
        byGroupKey.set(key, bucket);
        rawEntries.push(bucket);
      }
      bucket.members.push(sc);
    } else {
      rawEntries.push({ key: sc.id, vgId: '', variants: [], members: [sc] });
    }
  }
  return rawEntries.map((b) => {
    const isGroup = b.variants.length >= 2 && b.members.length >= 2;
    const attachedVariants = !isGroup ? getScreenVariants(b.members[0]) : [];
    const badgeVariants = isGroup ? b.variants : attachedVariants.length >= 2 ? attachedVariants : [];
    const targetScreen = isGroup ? pickEntryTargetScreen(b.members, b.variants, opts) : b.members[0];
    const openPins = b.members.reduce((sum, m) => sum + getOpenCount(m.id), 0);
    const statusSummary = getEntryStatusSummary(b.members);
    const lifecycle = isGroup ? getSubchapterSummaryLifecycle(b.members) : getLifecycle(b.members[0]);
    const needsReview = isGroup ? b.members.every((m) => isNeedsReview(m.id)) : isNeedsReview(b.members[0].id);
    const hasUrgent = b.members.some((m) => getPriority(m.id) === 'urgent');
    const hasLive = b.members.some((m) => hasLiveCode(m));
    const verdict = isGroup
      ? b.members.some((m) => getVerdict(m.id) === 'ok')
        ? 'ok'
        : getVerdict(targetScreen.id)
      : getVerdict(b.members[0].id);
    return {
      key: b.key,
      vgId: isGroup ? b.vgId : '',
      isGroup,
      variants: badgeVariants,
      variantBadge: badgeVariants.length >= 2 ? formatVariantKeysLabel(badgeVariants) : '',
      members: b.members,
      targetScreen,
      title: isGroup ? cleanVariantGroupTitle(b.members[0]) : b.members[0].title,
      openPins,
      statusSummary,
      lifecycle,
      needsReview,
      hasUrgent,
      hasLive,
      verdict,
      isActive: Boolean(opts.activeScreenId && b.members.some((m) => m.id === opts.activeScreenId)),
    };
  });
}

export function isStoryBarVisibleForScreen(sc) {
  if (!sc) return false;
  const eff = getEffectiveVariantGroup(sc);
  const variants = getScreenVariants(sc);
  if (variants.length >= 2) {
    if (state.compareMode && state.variantComparePair) return true;
    const vgId = eff?.vg?.id || sc.id;
    if (eff && !eff.isMember) {
      return Boolean(state.showStoryCaptions) && !state.dismissedVariantGroups.has(vgId);
    }
    return !state.dismissedVariantGroups.has(vgId);
  }
  return Boolean(state.showStoryCaptions);
}

export function getDefaultVariantPair(sc) {
  const variants = getScreenVariants(sc);
  if (variants.length < 2) return null;
  const idx = state.activeDynamicVariantRef
    ? variants.findIndex((v) => v.refId === state.activeDynamicVariantRef)
    : variants.findIndex((v) => v.isScreenBacked && v.screenId === sc.id);
  if (idx < 0) {
    const rec = variants.find((v) => v.recommended && v.refId !== variants[0].refId);
    return { leftId: variants[0].refId, rightId: rec ? rec.refId : variants[1].refId };
  }
  if (idx === 0) return { leftId: variants[0].refId, rightId: variants[1].refId };
  return { leftId: variants[idx - 1].refId, rightId: variants[idx].refId };
}

export function getActiveVariantComparePair(sc) {
  const variants = getScreenVariants(sc);
  if (!state.compareMode || state.snapshotCompareScreenId === sc.id || variants.length < 2) return null;
  const validIds = new Set(variants.map((v) => v.refId));
  if (
    state.variantComparePair &&
    validIds.has(state.variantComparePair.leftId) &&
    validIds.has(state.variantComparePair.rightId) &&
    state.variantComparePair.leftId !== state.variantComparePair.rightId
  ) {
    return state.variantComparePair;
  }
  return getDefaultVariantPair(sc);
}

export function getNavigationSequence(sc) {
  if (!sc) return [];
  const raw = isStorybookChapterId(sc.chapterId)
    ? getSubchapterScreens(sc.subchapterId)
    : state.screens.filter((s) => !isStorybookChapterId(s.chapterId));
  return collapseScreenEntries(raw, { activeScreenId: sc.id }).map((e) => e.targetScreen);
}

export function getEffectiveStageMode(sc) {
  if (state.activeDynamicVariantRef || state.compareMode) {
    const variants = getScreenVariants(sc);
    if (variants.some((v) => Boolean(v.previewUrl))) return 'live';
  }
  const live = hasLiveCode(sc);
  const hasShot = Boolean(sc?.shotUrl);
  if (live && hasShot) return state.stageMode === 'shots' ? 'shots' : 'live';
  if (live) return 'live';
  if (hasShot) return 'shots';
  return 'fallback';
}
