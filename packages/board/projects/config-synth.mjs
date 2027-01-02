function synthesizeCatalogFromThinruleConfig(cfgObj) {
  const proj = cfgObj?.project && typeof cfgObj.project === 'object' ? cfgObj.project : {};
  const projName = String(proj.name || proj.id || 'Workspace').trim();
  const rawScreens = Array.isArray(cfgObj?.screens) ? cfgObj.screens : [];
  const chapterMap = new Map();
  const chapters = [];
  const subchapters = [];
  const screens = [];

  for (const item of rawScreens) {
    if (!item || typeof item !== 'object') continue;
    const baseId = String(item.id || '').trim();
    if (!baseId) continue;
    const groupTitle = String(item.group || 'Core').trim();
    const chId = `ch-${groupTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const subId = `sub-${chId}`;
    if (!chapterMap.has(chId)) {
      chapterMap.set(chId, true);
      chapters.push({
        id: chId,
        number: chapters.length + 1,
        title: groupTitle,
        subtitle: `${projName} screens`,
        version: 'V1',
        project: projName,
      });
      subchapters.push({
        id: subId,
        chapterId: chId,
        title: groupTitle,
        subtitle: `${projName} screens`,
      });
    }

    const baseRoute = String(item.route || '/');
    const rawStates = Array.isArray(item.states) ? item.states : [];
    const itemBucket =
      item.bucket === 'product' || item.bucket === 'system' || item.bucket === 'storybook'
        ? item.bucket
        : 'product';
    const itemKind = item.kind === 'page' || item.kind === 'flow_step' ? item.kind : 'page';
    const itemVisibility =
      item.visibility === 'primary' || item.visibility === 'secondary' || item.visibility === 'archived'
        ? item.visibility
        : 'primary';
    const itemSource =
      item.source && typeof item.source === 'object' && !Array.isArray(item.source)
        ? {
            ...(item.source.file ? { file: String(item.source.file).trim() } : {}),
            ...(item.source.component ? { component: String(item.source.component).trim() } : {}),
          }
        : null;
    const itemAliases = Array.isArray(item.aliases)
      ? item.aliases.map((a) => String(a || '').trim()).filter((a) => a && a !== baseId)
      : [];
    const itemFlowId = typeof item.flow_id === 'string' && item.flow_id.trim() ? item.flow_id.trim() : '';
    const itemReviewReason =
      typeof item.review_reason === 'string' && item.review_reason.trim() ? item.review_reason.trim() : '';
    const itemStateProfile =
      typeof item.stateProfile === 'string' && item.stateProfile.trim() ? item.stateProfile.trim() : '';
    const itemStateExemptReason =
      typeof item.stateExemptReason === 'string' && item.stateExemptReason.trim() ? item.stateExemptReason.trim() : '';
    const itemRequiredStates = Array.isArray(item.requiredStates)
      ? item.requiredStates.map((s) => String(s || '').trim()).filter(Boolean)
      : [];
    const extraMeta = {
      bucket: itemBucket,
      kind: itemKind,
      visibility: itemVisibility,
      ...(itemSource && (itemSource.file || itemSource.component) ? { source: itemSource } : {}),
      ...(itemAliases.length > 0 ? { aliases: itemAliases } : {}),
      ...(itemFlowId ? { flow_id: itemFlowId } : {}),
      ...(itemReviewReason ? { review_reason: itemReviewReason } : {}),
      ...(itemStateProfile ? { stateProfile: itemStateProfile } : {}),
      ...(itemStateExemptReason ? { stateExemptReason: itemStateExemptReason } : {}),
      ...(itemRequiredStates.length > 0 ? { requiredStates: itemRequiredStates } : {}),
    };
    const buildPresets = (route) =>
      rawStates.length > 0
        ? rawStates.map((st, idx) => {
            const explicitUrl = typeof st.url === 'string' && st.url.trim() ? st.url.trim() : '';
            const explicitQuery = typeof st.query === 'string' && st.query.trim() ? st.query.trim() : '';
            const presetUrl = explicitUrl || `${route}${explicitQuery}`;
            const hasCustomUrl = Boolean(explicitUrl || explicitQuery);
            return {
              id: String(st.id || `state_${idx + 1}`),
              label: String(st.label || st.id || `State ${idx + 1}`),
              demo: String(st.id || 'populated'),
              url: presetUrl,
              ...(hasCustomUrl ? { customUrl: true } : {}),
              ...(Array.isArray(st.states) ? { states: st.states } : {}),
              ...(typeof st.stateKind === 'string' && st.stateKind.trim() ? { stateKind: st.stateKind.trim() } : {}),
              ...(typeof st.shotUrl === 'string' && st.shotUrl.trim() ? { shotUrl: st.shotUrl.trim() } : {}),
            };
          })
        : [{ id: 'populated', label: 'Default', demo: 'populated', url: route }];

    const rawVariants = Array.isArray(item.variants) ? item.variants : [];
    if (rawVariants.length >= 2) {
      const vgId = `vg-${baseId}`;
      const vgVariants = rawVariants.map((v, idx) => ({
        key: String(v.key || String.fromCharCode(65 + idx)).toUpperCase(),
        label: String(v.label || v.id || `Variant ${idx + 1}`),
        screenId: `${baseId}-${String(v.id || idx + 1)}`,
        diff: String(v.diff || v.label || ''),
        recommended: Boolean(v.recommended ?? idx === 0),
      }));
      const variantGroup = {
        id: vgId,
        title: String(item.title || baseId),
        hostScreenId: vgVariants[0].screenId,
        hostScreenIds: [vgVariants[0].screenId],
        userStory: String(item.summary || `Compare variants for ${item.title || baseId}.`),
        whatWeCompare: vgVariants.map((v) => `${v.key}: ${v.label}`).join(' vs '),
        variants: vgVariants,
      };
      rawVariants.forEach((v, idx) => {
        const vRoute = String(v.route || baseRoute);
        const vid = vgVariants[idx].screenId;
        screens.push({
          id: vid,
          chapterId: chId,
          subchapterId: subId,
          title: `${item.title || baseId} · ${vgVariants[idx].label}`,
          route: vRoute,
          version: 'V1',
          onStand: true,
          ...extraMeta,
          summary: String(item.summary || `${item.title || baseId} (${vgVariants[idx].label})`),
          liveAppUrl: vRoute,
          ...(typeof (v.shotUrl || item.shotUrl) === 'string' && String(v.shotUrl || item.shotUrl).trim()
            ? { shotUrl: String(v.shotUrl || item.shotUrl).trim() }
            : {}),
          ...(typeof (v.shotPath || item.shotPath) === 'string' && String(v.shotPath || item.shotPath).trim()
            ? { shotPath: String(v.shotPath || item.shotPath).trim() }
            : {}),
          defaultStageMode: 'live',
          lifecycleStatus: 'as_is',
          presets: buildPresets(vRoute),
          variantGroup,
        });
      });
    } else {
      screens.push({
        id: baseId,
        chapterId: chId,
        subchapterId: subId,
        title: String(item.title || baseId),
        route: baseRoute,
        version: 'V1',
        onStand: true,
        ...extraMeta,
        summary: String(item.summary || `${item.title || baseId} (${baseRoute})`),
        liveAppUrl: baseRoute,
        ...(typeof item.shotUrl === 'string' && item.shotUrl.trim() ? { shotUrl: item.shotUrl.trim() } : {}),
        ...(typeof item.shotPath === 'string' && item.shotPath.trim() ? { shotPath: item.shotPath.trim() } : {}),
        defaultStageMode: 'live',
        lifecycleStatus: 'as_is',
        presets: buildPresets(baseRoute),
      });
    }
  }

  return {
    schema: 'thinrule-seed-catalog.v1',
    catalogMode: 'live',
    chapters,
    subchapters,
    screens,
    archivedScreens: [],
    featureSpecs: {},
    sliceDependencies: {},
    initialComments: [],
    initialVerdicts: {},
  };
}

export { synthesizeCatalogFromThinruleConfig };
