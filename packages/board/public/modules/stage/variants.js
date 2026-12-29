import { state } from '../core/store.js';
import { resolveScreenId } from '../navigation/screens.js';
import { getVariantGroupChosenKey } from '../navigation/variants.js';
import { getVerdict } from '../utils/screen-status.js';

export function syncVariantGroupsFromResponse(res) {
  if (!res || typeof res !== 'object') return;
  if (res.variantGroupOverrides && typeof res.variantGroupOverrides === 'object' && !Array.isArray(res.variantGroupOverrides)) {
    state.variantGroupOverrides = res.variantGroupOverrides;
  }
  if (Array.isArray(res.dynamicVariantGroups)) {
    state.dynamicVariantGroups = res.dynamicVariantGroups;
  }
}

export function isVariantPicked(effVg, variant, fallbackRefId = '') {
  if (!effVg?.vg) {
    const sid = variant?.screenId || fallbackRefId;
    return Boolean(sid && getVerdict(resolveScreenId(sid)) === 'ok');
  }
  if (effVg.isDynamic || (state.dynamicVariantGroups || []).some((dg) => dg && dg.id === effVg.vg.id)) {
    const chosenKey = getVariantGroupChosenKey(effVg.vg);
    return Boolean(chosenKey && variant?.key && chosenKey.toUpperCase() === String(variant.key).toUpperCase());
  }
  const sid = variant?.screenId || fallbackRefId;
  return Boolean(sid && getVerdict(resolveScreenId(sid)) === 'ok');
}
