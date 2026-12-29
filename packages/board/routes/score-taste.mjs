import { readJsonBody } from '../http/body.mjs';
import { sendJson } from '../http/responses.mjs';
import { shouldAutoDistill, getRelevantTasteRules } from '../server/edition.mjs';

async function handleScoreTaste(ctx, { req, pathname, res, queryProject, session, urlObj }) {
  const {
    resolveAuthorizedProjectStore, authRequired, runThumbnailCaptureForStore,
    scheduleBackgroundThumbnailCapture, loadProjectTasteStore, buildTasteStateInput, options,
    runAutoDistillIfDue,
  } = ctx;

  if (req.method === 'POST' && pathname === '/api/shots/capture') {
    // The API router has already enforced CSRF and JSON content type.
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    if (authRequired && session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Only project owners can trigger thumbnail capture' });
      return;
    }
    let body = {};
    try {
      body = await readJsonBody(req);
    } catch {
      body = {};
    }
    const force = Boolean(body?.force);
    const syncMode = Boolean(body?.sync);
    if (syncMode) {
      const result = await runThumbnailCaptureForStore(store, { force });
      sendJson(res, 200, { ok: true, result });
    } else {
      scheduleBackgroundThumbnailCapture(store, { force });
      sendJson(res, 202, { ok: true, scheduled: true, force });
    }
    return;
  }

  if (req.method === 'GET' && pathname === '/api/taste-rules') {
    const store = resolveAuthorizedProjectStore(res, queryProject, session);
    if (!store) return;
    const tasteStore = loadProjectTasteStore(store.cfg.id);
    const tasteCheck = shouldAutoDistill(buildTasteStateInput(store), tasteStore, {
      distillEveryN: store.cfg?.tasteDistillEveryN ?? options.tasteDistillEveryN,
    });
    const tokenParam = (urlObj.searchParams.get('token') || '').trim();
    const tokensParam = (urlObj.searchParams.get('tokens') || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const componentParam = (urlObj.searchParams.get('component') || '').trim();
    const selectorParam = (urlObj.searchParams.get('selector') || '').trim();
    const tagParam = (urlObj.searchParams.get('tag') || '').trim();
    const routeParam = (urlObj.searchParams.get('route') || '').trim();
    const screenIdParam = (urlObj.searchParams.get('screenId') || urlObj.searchParams.get('screen_id') || '').trim();
    const propertyParam = (urlObj.searchParams.get('property') || '').trim();
    const maxRulesParam = Number(urlObj.searchParams.get('maxRules') || urlObj.searchParams.get('max_rules') || 8);
    const hasTargetFilter = Boolean(
      tokenParam ||
        tokensParam.length > 0 ||
        componentParam ||
        selectorParam ||
        tagParam ||
        routeParam ||
        screenIdParam
    );
    const relevant = hasTargetFilter
      ? getRelevantTasteRules(tasteStore, {
          ...(tokenParam ? { token: tokenParam } : {}),
          ...(tokensParam.length > 0 ? { tokens: tokensParam } : {}),
          ...(componentParam ? { component: componentParam } : {}),
          ...(selectorParam ? { selector: selectorParam } : {}),
          ...(tagParam ? { tag: tagParam } : {}),
          ...(routeParam ? { route: routeParam } : {}),
          ...(screenIdParam ? { screenId: screenIdParam } : {}),
          ...(propertyParam ? { property: propertyParam } : {}),
          maxRules: Number.isFinite(maxRulesParam) && maxRulesParam > 0 ? Math.min(50, Math.round(maxRulesParam)) : 8,
        })
      : propertyParam
        ? tasteStore.rules.filter((r) => r.property === propertyParam)
        : tasteStore.rules;
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      schema: tasteStore.schema,
      rules: tasteStore.rules,
      candidates: tasteStore.candidates,
      relevant,
      pendingSignals: tasteCheck.pendingSignals,
      distillEveryN: tasteCheck.everyN,
      lastDistilledAt: tasteStore.lastDistilledAt,
      updatedAt: tasteStore.updatedAt,
      ...(tasteStore.loadError ? { loadError: tasteStore.loadError } : {}),
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/taste-rules/distill') {
    if (session.role !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'Manual taste distillation is available to the board owner only' });
      return;
    }
    const body = await readJsonBody(req);
    const reqProject = queryProject || (typeof body.project === 'string' ? body.project : '');
    const store = resolveAuthorizedProjectStore(res, reqProject, session);
    if (!store) return;
    const result = await runAutoDistillIfDue(store.cfg.id, store, true, {
      ...(body.minEvidence ? { minEvidence: Math.max(2, Math.floor(Number(body.minEvidence))) } : {}),
      ...(body.distillEveryN ? { distillEveryN: Math.max(1, Math.floor(Number(body.distillEveryN))) } : {}),
    });
    sendJson(res, 200, {
      ok: true,
      projectId: store.cfg.id,
      store: result.store,
      stats: result.stats,
      pendingSignals: Number(result.pendingSignals ?? 0),
    });
    return;
  }
  return false;
}

export { handleScoreTaste };
