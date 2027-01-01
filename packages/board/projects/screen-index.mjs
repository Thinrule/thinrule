function createScreenIndex(state) {
  const screenIds = new Set((state.screens || []).map((s) => s.id));
  const legacyIdToCanonical = new Map();
  for (const sc of state.screens || []) {
    for (const lid of [...(Array.isArray(sc.legacyIds) ? sc.legacyIds : []), ...(Array.isArray(sc.aliases) ? sc.aliases : [])]) {
      if (lid && !legacyIdToCanonical.has(lid)) {
        legacyIdToCanonical.set(String(lid), sc.id);
      }
    }
  }

  function resolveCanonicalScreenId(rawId) {
    const clean = String(rawId || '').trim();
    if (!clean) return null;
    if (screenIds.has(clean)) return clean;
    if (legacyIdToCanonical.has(clean)) return legacyIdToCanonical.get(clean);
    return null;
  }

  function areAllScreenPresetsApproved(canonicalId) {
    const sc = (state.screens || []).find((s) => s.id === canonicalId);
    const presets = Array.isArray(sc?.presets) ? sc.presets : [];
    if (presets.length === 0) {
      return state.verdicts?.[canonicalId]?.verdict === 'ok';
    }
    return presets.every((p, idx) => {
      const keyed = state.verdicts?.[`${canonicalId}@${p.id}`]?.verdict;
      if (keyed) return keyed === 'ok';
      if (idx === 0) return state.verdicts?.[canonicalId]?.verdict === 'ok';
      return false;
    });
  }

  function syncScreenLifecycleFromComments(rawScreenId, author, role, now) {
    const canonicalId = resolveCanonicalScreenId(rawScreenId);
    if (!canonicalId) return null;
    const screenLive = (state.comments || []).filter(
      (c) => c && c.bucket !== 'claude-archive' && resolveCanonicalScreenId(c.screenId) === canonicalId
    );
    const hasReadyForReview = screenLive.some((c) => c.status === 'ready_for_review');
    const hasInProgress = screenLive.some(
      (c) => !c.status || c.status === 'open' || c.status === 'reopened' || c.status === 'in_progress'
    );
    let verdictRevoked = false;
    if (hasInProgress || hasReadyForReview) {
      if (state.verdicts?.[canonicalId]?.verdict === 'ok') {
        delete state.verdicts[canonicalId];
        verdictRevoked = true;
      }
      for (const vk of Object.keys(state.verdicts || {})) {
        if (vk.startsWith(`${canonicalId}@`) && state.verdicts[vk]?.verdict === 'ok') {
          delete state.verdicts[vk];
          verdictRevoked = true;
        }
      }
    }
    let nextLifecycle = 'as_is';
    if (hasReadyForReview) {
      nextLifecycle = 'ready_for_dev';
    } else if (hasInProgress) {
      nextLifecycle = 'awaiting_review';
    } else if (state.verdicts?.[canonicalId]?.verdict === 'ok') {
      nextLifecycle = 'in_prod';
    }
    state.lifecycles[canonicalId] = {
      lifecycleStatus: nextLifecycle,
      author,
      role,
      updatedAt: now,
    };
    return { canonicalId, lifecycleStatus: nextLifecycle, verdictRevoked };
  }

  return { screenIds, legacyIdToCanonical, resolveCanonicalScreenId, areAllScreenPresetsApproved, syncScreenLifecycleFromComments };
}

export { createScreenIndex };
