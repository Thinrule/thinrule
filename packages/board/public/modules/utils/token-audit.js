import { state } from '../core/store.js';
import { classifyTokenCategory } from './colors.js';

export function normalizeTokenAuditPayload(raw, fallbackLabel = '') {
  if (!raw || typeof raw !== 'object') return null;
  const rawTokens = Array.isArray(raw.tokens) ? raw.tokens : [];
  const tokens = rawTokens
    .filter((tk) => tk && tk.name && tk.value !== undefined)
    .map((tk) => {
      const cat =
        tk.category === 'color' || tk.category === 'radius' || tk.category === 'spacing'
          ? tk.category
          : classifyTokenCategory(tk.name, tk.value);
      const isColor = cat === 'color';
      let group = 'Other';
      if (cat === 'color') {
        group = /bg|surface|border|card|canvas|shell|panel|line|muted|text|fg|ink/i.test(tk.name)
          ? 'Surfaces & Neutrals'
          : 'Accents & Semantic Colors';
      } else if (cat === 'radius') {
        group = 'Radius Scale';
      } else if (cat === 'spacing') {
        group = 'Spacing Scale';
      }
      return {
        name: String(tk.name),
        value: String(tk.value),
        category: cat,
        usageCount: Math.max(0, Number(tk.usageCount || 0)),
        selectors: Array.isArray(tk.selectors) ? tk.selectors.filter(Boolean).slice(0, 24) : [],
        isColor,
        group,
        property: tk.property || (cat === 'radius' ? 'border-radius' : cat === 'spacing' ? 'gap' : 'color'),
      };
    });

  const normClusterList = (arr, category, defaultProp) =>
    (Array.isArray(arr) ? arr : [])
      .filter((item) => item && item.value !== undefined)
      .map((item, idx) => ({
        id: String(item.id || `cluster:${category}:${idx}:${item.value}`),
        label: String(item.label || item.tokenName || item.value),
        value: String(item.value),
        count: Math.max(0, Number(item.count ?? item.usageCount ?? 0)),
        selectors: Array.isArray(item.selectors) ? item.selectors.filter(Boolean).slice(0, 24) : [],
        property: String(item.property || defaultProp),
        category,
        tokenName: item.tokenName ? String(item.tokenName) : '',
      }));

  const rawClusters = raw.clusters && typeof raw.clusters === 'object' ? raw.clusters : {};
  const clusters = {
    grays: normClusterList(rawClusters.grays, 'color', 'color'),
    accents: normClusterList(rawClusters.accents, 'color', 'color'),
    radii: normClusterList(rawClusters.radii, 'radius', 'border-radius'),
    spacing: normClusterList(rawClusters.spacing, 'spacing', 'padding'),
  };

  const rawOutliers = Array.isArray(raw.unboundOutliers) ? raw.unboundOutliers : [];
  const unboundOutliers = rawOutliers
    .filter((o) => o && o.value !== undefined)
    .map((o, idx) => {
      const prop = String(o.property || 'color');
      const cat =
        o.category === 'color' || o.category === 'radius' || o.category === 'spacing'
          ? o.category
          : /radius/i.test(prop)
            ? 'radius'
            : /pad|gap|margin/i.test(prop)
              ? 'spacing'
              : 'color';
      const selectors = Array.isArray(o.selectors)
        ? o.selectors.filter(Boolean).slice(0, 24)
        : o.selector
          ? [String(o.selector)]
          : [];
      return {
        id: String(o.id || `unbound:${prop}:${o.value}:${idx}`),
        property: prop,
        category: cat,
        value: String(o.value),
        count: Math.max(1, Number(o.count || selectors.length || 1)),
        selector: String(o.selector || selectors[0] || ''),
        selectors,
        nearestToken: o.nearestToken ? String(o.nearestToken) : '',
        nearestTokenValue: o.nearestTokenValue ? String(o.nearestTokenValue) : '',
        delta: o.delta !== undefined && o.delta !== null ? String(o.delta) : '',
        reason: String(o.reason || (o.nearestToken ? `near ${o.nearestToken}` : 'outside token scale')),
      };
    });

  const rawSum = raw.summary && typeof raw.summary === 'object' ? raw.summary : {};
  const v1Tokens = tokens.filter((t) => t.category === 'color' || t.category === 'radius' || t.category === 'spacing');
  const mode = raw.mode === 'Computed-only' || rawSum.mode === 'Computed-only' || v1Tokens.length === 0 ? 'Computed-only' : 'Full';
  const summary = {
    mode,
    semanticTokenCount: Number(rawSum.semanticTokenCount ?? v1Tokens.length),
    noiseVarsFiltered: Number(rawSum.noiseVarsFiltered ?? 0),
    grayCount: Number(rawSum.grayCount ?? clusters.grays.length),
    accentCount: Number(rawSum.accentCount ?? clusters.accents.length),
    radiusCount: Number(rawSum.radiusCount ?? clusters.radii.length),
    spacingCount: Number(rawSum.spacingCount ?? clusters.spacing.length),
    unboundHardcodedCount: Number(rawSum.unboundHardcodedCount ?? unboundOutliers.length),
    totalNodesAudited: Number(rawSum.totalNodesAudited ?? 0),
    classification: rawSum.classification || {
      token: v1Tokens.length,
      utility: 0,
      local_rule: 0,
      unbound_hardcoded: unboundOutliers.length,
    },
    headline:
      String(rawSum.headline || '').trim() ||
      `${Number(rawSum.grayCount ?? clusters.grays.length)} grays · ${Number(rawSum.accentCount ?? clusters.accents.length)} accents · ${Number(rawSum.radiusCount ?? clusters.radii.length)} radii · ${Number(rawSum.unboundHardcodedCount ?? unboundOutliers.length)} unbound`,
  };

  const normalized = {
    route: String(raw.route || state.currentIframeRoute || ''),
    mode,
    summary,
    tokens: v1Tokens,
    clusters,
    unboundOutliers,
  };
  state.tokenAudit = normalized;
  state.liveTokensCache = v1Tokens.slice(0, 64);
  if (v1Tokens.length > 0 || clusters.grays.length > 0 || clusters.accents.length > 0) {
    state.liveTokensSourceLabel = fallbackLabel || state.liveTokensSourceLabel || '';
  }
  return normalized;
}
