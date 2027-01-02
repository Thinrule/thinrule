import { getCommentStatus } from '../utils/status.js';
import { state } from '../core/store.js';
import { resolveScreenId } from './screens.js';
import { sanitizeClientVariantPreviewUrl } from './preview.js';
import { getLiveCommentsFor } from '../utils/screen-status.js';

export function getVariantGroupStatus(vg) {
  if (!vg) return 'archived';
  return state.variantGroupOverrides?.[vg.id]?.status || vg.status || 'active';
}

export function getVariantGroupChosenKey(vg) {
  if (!vg) return '';
  return String(state.variantGroupOverrides?.[vg.id]?.chosenKey || vg.chosenKey || '').trim();
}

export function getValidVariantsForGroup(vg) {
  if (!vg || !Array.isArray(vg.variants) || vg.variants.length < 2) return [];
  const rawValid = [];
  for (let idx = 0; idx < vg.variants.length; idx += 1) {
    const v = vg.variants[idx];
    if (!v || typeof v !== 'object') continue;
    const rawSid = v.screenId ? resolveScreenId(v.screenId) : '';
    const hasValidScreen = Boolean(rawSid && state.screens.some((s) => s.id === rawSid));
    const previewUrl = sanitizeClientVariantPreviewUrl(v.previewUrl || v.preview_url || v.url || '');
    const preset = String(v.preset || v.presetId || '').trim();
    if (!hasValidScreen && !previewUrl) continue;
    const key = String(v.key || String.fromCharCode(65 + idx)).trim();
    rawValid.push({
      raw: v,
      key,
      screenId: hasValidScreen ? rawSid : '',
      hasValidScreen,
      previewUrl,
      preset,
    });
  }
  if (rawValid.length < 2) return [];
  const hasAnyPreviewOrPreset = rawValid.some((x) => Boolean(x.previewUrl || x.preset));
  const seenScreens = new Set();
  let hasDuplicateScreen = false;
  for (const item of rawValid) {
    if (item.screenId) {
      if (seenScreens.has(item.screenId)) hasDuplicateScreen = true;
      seenScreens.add(item.screenId);
    }
  }
  const pureDistinctScreens = !hasAnyPreviewOrPreset && !hasDuplicateScreen && rawValid.every((x) => x.hasValidScreen);
  return rawValid.map((item) => {
    const isScreenBacked = pureDistinctScreens;
    const refId = pureDistinctScreens ? item.screenId : `${vg.id || 'vg'}::${item.key}`;
    return {
      ...item.raw,
      key: item.key,
      label: String(item.raw.label || '').trim(),
      screenId: item.screenId,
      preset: item.preset,
      previewUrl: item.previewUrl,
      diff: String(item.raw.diff || '').trim(),
      recommended: Boolean(item.raw.recommended),
      isScreenBacked,
      refId,
    };
  });
}

export function findVariantGroupById(groupId, includeClosed = false) {
  const cleanId = String(groupId || '').trim();
  if (!cleanId) return null;
  for (const dg of state.dynamicVariantGroups || []) {
    if (!dg || dg.id !== cleanId) continue;
    if (!includeClosed && getVariantGroupStatus(dg) !== 'active') continue;
    if (getValidVariantsForGroup(dg).length >= 2) return dg;
  }
  for (const s of state.screens) {
    if (s?.variantGroup?.id === cleanId && getValidVariantsForGroup(s.variantGroup).length >= 2) {
      if (includeClosed || getVariantGroupStatus(s.variantGroup) === 'active') return s.variantGroup;
    }
  }
  for (const s of state.screens) {
    if (s?.attachedVariantGroup?.id === cleanId && getValidVariantsForGroup(s.attachedVariantGroup).length >= 2) {
      if (includeClosed || getVariantGroupStatus(s.attachedVariantGroup) === 'active') return s.attachedVariantGroup;
    }
  }
  return null;
}

export function extractVariantGroupFromScreenComments(screenId) {
  if (!screenId) return null;
  const comments = getLiveCommentsFor(screenId);
  const groupRe = /[?&]group=([a-zA-Z0-9_-]+)/g;
  for (const c of comments) {
    if (getCommentStatus(c) === 'resolved') continue;
    const texts = [c.text, c.cleanText];
    if (Array.isArray(c.replies)) {
      for (const r of c.replies) {
        if (!r) continue;
        texts.push(r.text, r.nextAction);
      }
    }
    for (const raw of texts) {
      const str = String(raw || '');
      if (!str.includes('group=')) continue;
      groupRe.lastIndex = 0;
      let m;
      while ((m = groupRe.exec(str)) !== null) {
        const vg = findVariantGroupById(m[1]);
        if (!vg) continue;
        // If the variant group has an explicit canonical host screen, do not smear its A/B/C badge onto unrelated pages
        const explicitHosts = Array.isArray(vg.hostScreenIds)
          ? vg.hostScreenIds.filter(Boolean)
          : vg.hostScreenId
            ? [vg.hostScreenId]
            : [];
        const memberIds = new Set(getValidVariantsForGroup(vg).filter((v) => v.isScreenBacked).map((v) => v.screenId));
        if (explicitHosts.length > 0 && !explicitHosts.includes(screenId) && !memberIds.has(screenId)) {
          continue;
        }
        return vg;
      }
    }
  }
  return null;
}

export function getEffectiveVariantGroup(sc) {
  if (!sc) return null;
  // 1. Active dynamic variant groups from MCP / REST
  for (let i = (state.dynamicVariantGroups || []).length - 1; i >= 0; i -= 1) {
    const dg = state.dynamicVariantGroups[i];
    if (!dg || getVariantGroupStatus(dg) !== 'active') continue;
    const valid = getValidVariantsForGroup(dg);
    if (valid.length < 2) continue;
    const dgHosts = Array.isArray(dg.hostScreenIds)
      ? dg.hostScreenIds.filter(Boolean)
      : dg.hostScreenId
        ? [dg.hostScreenId]
        : [];
    const pureMemberIds = new Set(valid.filter((v) => v.isScreenBacked && v.screenId).map((v) => v.screenId));
    if (dgHosts.includes(sc.id)) {
      const isAlsoPureMember = pureMemberIds.has(sc.id);
      return { vg: dg, isDynamic: true, isMember: isAlsoPureMember, hostScreenId: isAlsoPureMember ? null : sc.id };
    }
    if (pureMemberIds.has(sc.id)) {
      const hostScreenId =
        (state.variantReturnHostId && !pureMemberIds.has(state.variantReturnHostId) && state.screens.some((s) => s.id === state.variantReturnHostId)
          ? state.variantReturnHostId
          : dgHosts.find((id) => id && !pureMemberIds.has(id) && state.screens.some((s) => s.id === id))) || null;
      return { vg: dg, isDynamic: true, isMember: true, hostScreenId };
    }
  }

  if (sc.variantGroup && getValidVariantsForGroup(sc.variantGroup).length >= 2) {
    const valid = getValidVariantsForGroup(sc.variantGroup);
    const memberIds = new Set(valid.map((v) => v.screenId).filter(Boolean));
    const configuredHosts = Array.isArray(sc.variantGroup.hostScreenIds)
      ? sc.variantGroup.hostScreenIds.filter((id) => id && !memberIds.has(id) && state.screens.some((s) => s.id === id))
      : [];
    let hostScreenId = null;
    if (
      state.variantReturnHostId &&
      !memberIds.has(state.variantReturnHostId) &&
      state.screens.some((s) => s.id === state.variantReturnHostId)
    ) {
      hostScreenId = state.variantReturnHostId;
    } else if (configuredHosts.length > 0) {
      hostScreenId = configuredHosts[0];
    }
    return { vg: sc.variantGroup, isDynamic: false, isMember: true, hostScreenId };
  }
  if (
    sc.attachedVariantGroup &&
    getVariantGroupStatus(sc.attachedVariantGroup) === 'active' &&
    getValidVariantsForGroup(sc.attachedVariantGroup).length >= 2
  ) {
    return { vg: sc.attachedVariantGroup, isDynamic: false, isMember: false, hostScreenId: sc.id };
  }
  const commentVg = extractVariantGroupFromScreenComments(sc.id);
  if (commentVg) {
    const isDynamic = (state.dynamicVariantGroups || []).some((dg) => dg && dg.id === commentVg.id);
    return { vg: commentVg, isDynamic, isMember: false, hostScreenId: sc.id };
  }
  return null;
}
