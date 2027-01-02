import { MAX_TOKEN_DIFF_CHANGES } from '../../server/config.mjs';
import { normalizeTokenDiffVerification } from '../../server/edition.mjs';

function createTokenDiff(ctx) {
  const VALID_TOKEN_DIFF_SCOPES = new Set(['token', 'cluster', 'selected']);
  const VALID_TOKEN_DIFF_CATEGORIES = new Set(['color', 'radius', 'spacing', 'typography', 'other']);
  const VALID_TOKEN_SOURCE_TYPES = new Set(['token', 'utility', 'local_rule', 'unbound_hardcoded']);

  function sanitizeTokenDiffVerification(raw) {
    return normalizeTokenDiffVerification(raw, { allowLegacyCoerce: false });
  }

  function sanitizeTokenDiff(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (Array.isArray(raw.changes) && raw.changes.length > MAX_TOKEN_DIFF_CHANGES) {
      const err = new Error(
        `Too many token diff changes (${raw.changes.length}). Maximum allowed per send is ${MAX_TOKEN_DIFF_CHANGES}; keep your draft and split into smaller sends.`
      );
      err.code = 'TOKEN_DIFF_LIMIT_EXCEEDED';
      err.statusCode = 400;
      err.limit = MAX_TOKEN_DIFF_CHANGES;
      err.count = raw.changes.length;
      throw err;
    }
    const route = typeof raw.route === 'string' ? raw.route.trim().slice(0, 240) : '';
    const state = typeof raw.state === 'string' ? raw.state.trim().slice(0, 120) : '';
    const summary =
      typeof raw.summary === 'string' ? raw.summary.replaceAll('\u2014', '-').trim().slice(0, 400) : '';

    const changes = [];
    if (Array.isArray(raw.changes)) {
      for (const ch of raw.changes) {
        if (!ch || typeof ch !== 'object') continue;
        const tokName = String(ch.tokenName || ch.token || ch.cssVar || ch.variable || '').trim().slice(0, 80);
        const rawScope = typeof ch.scope === 'string' ? ch.scope.trim().toLowerCase() : '';
        const scope = VALID_TOKEN_DIFF_SCOPES.has(rawScope) ? rawScope : tokName ? 'token' : 'selected';
        const rawCat = typeof ch.category === 'string' ? ch.category.trim().toLowerCase() : '';
        const category = VALID_TOKEN_DIFF_CATEGORIES.has(rawCat) ? rawCat : 'other';
        const property = typeof ch.property === 'string' ? ch.property.trim().slice(0, 64) : '';
        const selector = typeof ch.selector === 'string' ? ch.selector.trim().slice(0, 240) : '';
        const selectors = Array.isArray(ch.selectors)
          ? ch.selectors.map((s) => String(s || '').trim().slice(0, 240)).filter(Boolean).slice(0, 20)
          : [];
        const affectedSelectors = Array.isArray(ch.affectedSelectors)
          ? ch.affectedSelectors.map((s) => String(s || '').trim().slice(0, 240)).filter(Boolean).slice(0, 20)
          : selectors;
        const component = typeof ch.component === 'string' ? ch.component.trim().slice(0, 80) : '';
        const before = String(ch.before ?? ch.from ?? '').trim().slice(0, 120);
        const after = String(ch.after ?? ch.to ?? '').trim().slice(0, 120);
        if (!tokName && !property && !selector && !after) continue;
        const rawSourceType = typeof ch.sourceType === 'string' ? ch.sourceType.trim().toLowerCase() : '';
        const sourceType = VALID_TOKEN_SOURCE_TYPES.has(rawSourceType) ? rawSourceType : '';
        const confNum = Number(ch.confidence);
        const confidence =
          ch.confidence !== undefined && ch.confidence !== null && Number.isFinite(confNum)
            ? Math.round(Math.max(0, Math.min(1, confNum)) * 100) / 100
            : null;
        const affNum = Number(ch.affectedCount);
        const affectedCount =
          ch.affectedCount !== undefined && ch.affectedCount !== null && Number.isFinite(affNum)
            ? Math.max(0, Math.min(10000, Math.round(affNum)))
            : affectedSelectors.length || (selector ? 1 : 0);

        changes.push({
          ...(typeof ch.id === 'string' && ch.id.trim() ? { id: ch.id.trim().slice(0, 64) } : {}),
          scope,
          category,
          ...(property ? { property } : {}),
          ...(tokName ? { tokenName: tokName, token: tokName } : {}),
          ...(selector ? { selector } : {}),
          ...(selectors.length > 0 ? { selectors } : {}),
          ...(component ? { component } : {}),
          before,
          after,
          ...(sourceType ? { sourceType } : {}),
          ...(confidence !== null ? { confidence } : {}),
          affectedCount,
          ...(affectedSelectors.length > 0 ? { affectedSelectors } : {}),
        });
      }
    }

    const verification = raw.verification ? sanitizeTokenDiffVerification(raw.verification) : null;
    if (changes.length === 0 && !summary && !verification) return null;

    const rawTotalAff = Number(raw.totalAffectedNodes);
    const totalAffectedNodes = Number.isFinite(rawTotalAff)
      ? Math.max(0, Math.min(100000, Math.round(rawTotalAff)))
      : changes.reduce((sum, ch) => sum + (Number(ch.affectedCount) || 0), 0);

    return {
      ...(route ? { route } : {}),
      ...(state ? { state } : {}),
      ...(summary ? { summary } : {}),
      changes,
      totalAffectedNodes,
      verification,
    };
  }

  return { sanitizeTokenDiffVerification, sanitizeTokenDiff };
}

export { createTokenDiff };
