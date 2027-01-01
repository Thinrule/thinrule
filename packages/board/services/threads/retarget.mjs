function sanitizeDomAnchorPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const selector = typeof raw.selector === 'string' ? raw.selector.trim().slice(0, 240) : '';
  const testId = typeof raw.testId === 'string' ? raw.testId.trim().slice(0, 120) : '';
  const aText = typeof raw.text === 'string' ? raw.text.trim().slice(0, 120) : '';
  const rowText = typeof raw.rowText === 'string' ? raw.rowText.trim().slice(0, 120) : '';
  const tag = typeof raw.tag === 'string' ? raw.tag.trim().slice(0, 32) : '';
  const roleAttr = typeof raw.role === 'string' ? raw.role.trim().slice(0, 32) : '';
  if (!selector && !testId && !aText && !rowText) return null;
  return {
    ...(selector ? { selector } : {}),
    ...(testId ? { testId } : {}),
    ...(aText ? { text: aText } : {}),
    ...(rowText ? { rowText } : {}),
    ...(tag ? { tag } : {}),
    ...(roleAttr ? { role: roleAttr } : {}),
    relX: Number.isFinite(Number(raw.relX)) ? Math.max(0, Math.min(1, Number(raw.relX))) : 0.5,
    relY: Number.isFinite(Number(raw.relY)) ? Math.max(0, Math.min(1, Number(raw.relY))) : 0.5,
  };
}

function parseRetargetFields(store, body, comment) {
  const hasOwn = (k) => Object.prototype.hasOwnProperty.call(body, k);
  const prevScreenId = store.resolveCanonicalScreenId(comment.screenId) || comment.screenId;
  const hasScreen = hasOwn('screenId') || hasOwn('screen_id');
  let targetScreenId = prevScreenId;
  let screenChanged = false;
  let matchedNextSc = (store.state.screens || []).find((s) => s.id === prevScreenId) || null;
  if (hasScreen) {
    const rawNext = hasOwn('screenId') ? body.screenId : body.screen_id;
    const cleanNext = typeof rawNext === 'string' ? rawNext.trim() : '';
    if (!cleanNext) {
      return { ok: false, error: 'screenId must be a non-empty string' };
    }
    const canonical = store.resolveCanonicalScreenId(cleanNext);
    matchedNextSc = canonical ? (store.state.screens || []).find((s) => s.id === canonical) : null;
    if (!matchedNextSc) {
      return { ok: false, error: `Unknown screenId: ${cleanNext}` };
    }
    targetScreenId = canonical;
    screenChanged = canonical !== prevScreenId;
  }

  const hasPreset = hasOwn('presetId') || hasOwn('preset_id');
  let nextPresetId = '';
  if (hasPreset) {
    const rawPreset = hasOwn('presetId') ? body.presetId : body.preset_id;
    if (rawPreset === null || rawPreset === '') {
      nextPresetId = '';
    } else if (typeof rawPreset === 'string' && /^[a-z0-9_-]{1,48}$/i.test(rawPreset.trim())) {
      nextPresetId = rawPreset.trim();
      const targetPresets = Array.isArray(matchedNextSc?.presets) ? matchedNextSc.presets : [];
      if (targetPresets.length > 0 && !targetPresets.some((p) => p && p.id === nextPresetId)) {
        return { ok: false, error: `Unknown presetId "${nextPresetId}" for screen "${targetScreenId}"` };
      }
    } else {
      return { ok: false, error: `Invalid presetId: ${String(rawPreset)}` };
    }
  }
  const presetChanged = hasPreset && nextPresetId !== String(comment.presetId || '');

  const hasAppRoute = hasOwn('appRoute') || hasOwn('app_route');
  let nextAppRoute = '';
  if (hasAppRoute) {
    const rawVal = hasOwn('appRoute') ? body.appRoute : body.app_route;
    nextAppRoute = typeof rawVal === 'string' ? rawVal.trim().slice(0, 240) : '';
  }

  const hasAppViewState = hasOwn('appViewState') || hasOwn('app_view_state');
  let nextAppViewState = '';
  if (hasAppViewState) {
    const rawVal = hasOwn('appViewState') ? body.appViewState : body.app_view_state;
    nextAppViewState = typeof rawVal === 'string' ? rawVal.trim().slice(0, 160) : '';
  }

  const hasStageMode = hasOwn('stageMode') || hasOwn('stage_mode');
  let nextStageMode = '';
  if (hasStageMode) {
    const rawVal = hasOwn('stageMode') ? body.stageMode : body.stage_mode;
    if (rawVal === null || rawVal === '') {
      nextStageMode = '';
    } else if (rawVal === 'live' || rawVal === 'shots') {
      nextStageMode = rawVal;
    } else {
      return { ok: false, error: `Invalid stageMode: ${String(rawVal)}` };
    }
  }

  const hasLiveSource = hasOwn('liveSource') || hasOwn('live_source');
  let nextLiveSource = '';
  if (hasLiveSource) {
    const rawVal = hasOwn('liveSource') ? body.liveSource : body.live_source;
    if (rawVal === null || rawVal === '') {
      nextLiveSource = '';
    } else if (rawVal === 'app' || rawVal === 'storybook') {
      nextLiveSource = rawVal;
    } else {
      return { ok: false, error: `Invalid liveSource: ${String(rawVal)}` };
    }
  }

  const hasDemoMode = hasOwn('demoMode') || hasOwn('demo_mode');
  let nextDemoMode = '';
  if (hasDemoMode) {
    const rawVal = hasOwn('demoMode') ? body.demoMode : body.demo_mode;
    if (rawVal === null || rawVal === '') {
      nextDemoMode = '';
    } else if (typeof rawVal === 'string' && /^[a-z0-9_-]{1,32}$/i.test(rawVal.trim())) {
      nextDemoMode = rawVal.trim();
    } else {
      return { ok: false, error: `Invalid demoMode: ${String(rawVal)}` };
    }
  }

  return {
    ok: true,
    hasAny: hasScreen || hasPreset || hasAppRoute || hasAppViewState || hasStageMode || hasLiveSource || hasDemoMode,
    prevScreenId,
    targetScreenId,
    screenChanged,
    matchedNextSc,
    hasPreset,
    nextPresetId,
    presetChanged,
    hasAppRoute,
    nextAppRoute,
    hasAppViewState,
    nextAppViewState,
    hasStageMode,
    nextStageMode,
    hasLiveSource,
    nextLiveSource,
    hasDemoMode,
    nextDemoMode,
  };
}

function applyRetargetFields(comment, parsed, opts = {}) {
  const { hasDomAnchor = false, hasNativeY = false, hasNativeH = false } = opts;
  if (parsed.screenChanged) {
    comment.screenId = parsed.targetScreenId;
    if (!comment.componentKey || String(comment.componentKey).startsWith(`${parsed.prevScreenId}:`)) {
      comment.componentKey = `${parsed.targetScreenId}:frame`;
    }
    if (!parsed.hasPreset) {
      const nextPresets = Array.isArray(parsed.matchedNextSc?.presets) ? parsed.matchedNextSc.presets : [];
      if (!comment.presetId || !nextPresets.some((p) => p && p.id === comment.presetId)) {
        delete comment.presetId;
      }
    }
    if (!parsed.hasAppRoute) delete comment.appRoute;
    if (!parsed.hasAppViewState) delete comment.appViewState;
    if (!parsed.hasDemoMode) delete comment.demoMode;
    if (!hasDomAnchor) delete comment.domAnchor;
    if (!hasNativeY) delete comment.nativeY;
    if (!hasNativeH) delete comment.nativeH;
  }
  if (parsed.hasPreset) {
    if (parsed.nextPresetId) comment.presetId = parsed.nextPresetId;
    else delete comment.presetId;
    if (parsed.presetChanged) {
      if (!parsed.hasAppRoute) delete comment.appRoute;
      if (!parsed.hasAppViewState) delete comment.appViewState;
      if (!parsed.hasDemoMode) delete comment.demoMode;
    }
  }
  if (parsed.hasAppRoute) {
    if (parsed.nextAppRoute) comment.appRoute = parsed.nextAppRoute;
    else delete comment.appRoute;
  }
  if (parsed.hasAppViewState) {
    if (parsed.nextAppViewState) comment.appViewState = parsed.nextAppViewState;
    else delete comment.appViewState;
  }
  if (parsed.hasStageMode) {
    if (parsed.nextStageMode) comment.stageMode = parsed.nextStageMode;
    else delete comment.stageMode;
  }
  if (parsed.hasLiveSource) {
    if (parsed.nextLiveSource) comment.liveSource = parsed.nextLiveSource;
    else delete comment.liveSource;
  }
  if (parsed.hasDemoMode) {
    if (parsed.nextDemoMode) comment.demoMode = parsed.nextDemoMode;
    else delete comment.demoMode;
  }
}

export { sanitizeDomAnchorPayload, parseRetargetFields, applyRetargetFields };
