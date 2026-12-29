import { state } from '../core/store.js';
import { buildFallbackSelectorForEl, classifyTokenCategory, isNeutralGrayRgb, isNoiseCssVar, parseCssColorToRgb, parsePxValue, rgbToHex } from '../utils/colors.js';
import { normalizeTokenAuditPayload } from '../utils/token-audit.js';
import { findUnboundOutliers } from './outliers.js';

export function extractLiveCssTokensFromDoc(doc, label = '') {
  if (!doc || !doc.documentElement) return [];
  const win = doc.defaultView;
  if (!win) return [];
  const computedRoot = win.getComputedStyle(doc.documentElement);
  const varNames = new Set();
  const varSelectorsMap = new Map();
  const hardcodedColorRuleDecls = [];
  const hardcodedRadiusRuleDecls = [];
  let noiseVarsFiltered = 0;

  for (const sheet of Array.from(doc.styleSheets || [])) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    if (!rules) continue;
    for (const rule of Array.from(rules)) {
      if (!rule || !rule.style) continue;
      const sel = String(rule.selectorText || '').trim();
      const isRootRule = !sel || /(?::root|html|body|\[data-theme)/i.test(sel);
      for (let i = 0; i < rule.style.length; i += 1) {
        const prop = rule.style[i];
        if (!prop) continue;
        const rawVal = String(rule.style.getPropertyValue(prop) || '').trim();
        if (prop.startsWith('--')) {
          if (isNoiseCssVar(prop)) {
            noiseVarsFiltered += 1;
            continue;
          }
          if (isRootRule) varNames.add(prop);
        } else if (rawVal) {
          const varMatches = rawVal.match(/var\(\s*(--[a-zA-Z0-9_-]+)/g);
          if (varMatches && sel) {
            for (const vm of varMatches) {
              const vName = vm.replace(/^var\(\s*/, '');
              if (!varSelectorsMap.has(vName)) varSelectorsMap.set(vName, new Set());
              varSelectorsMap.get(vName).add(sel);
            }
          } else if (sel && !isRootRule) {
            if ((prop === 'color' || prop === 'background-color' || prop === 'background' || prop === 'border-color') && /^#[0-9a-f]{3,8}$/i.test(rawVal)) {
              hardcodedColorRuleDecls.push({ selector: sel, property: prop === 'background' ? 'background-color' : prop, value: rawVal });
            } else if (prop === 'border-radius' && /^\d+(?:\.\d+)?px$/i.test(rawVal)) {
              hardcodedRadiusRuleDecls.push({ selector: sel, property: 'border-radius', value: rawVal });
            }
          }
        }
      }
    }
  }

  const tokens = [];
  const colorTokens = [];
  const radiusTokens = [];
  const spacingTokens = [];
  for (const name of varNames) {
    const val = String(computedRoot.getPropertyValue(name) || '').trim();
    if (!val) continue;
    const cat = classifyTokenCategory(name, val);
    if (cat === 'other') continue;
    const rawSels = Array.from(varSelectorsMap.get(name) || []);
    const matchedSelectors = [];
    let usageCount = 0;
    for (const sel of rawSels) {
      try {
        const hits = doc.querySelectorAll(sel);
        if (hits.length > 0) {
          usageCount += hits.length;
          matchedSelectors.push(sel);
        }
      } catch {
        // ignore invalid pseudo selectors
      }
    }
    const tk = {
      name,
      value: val,
      category: cat,
      usageCount,
      selectors: matchedSelectors.slice(0, 24),
    };
    tokens.push(tk);
    if (cat === 'color') colorTokens.push({ ...tk, rgb: parseCssColorToRgb(val) });
    else if (cat === 'radius') radiusTokens.push({ ...tk, px: parsePxValue(val) });
    else if (cat === 'spacing') spacingTokens.push({ ...tk, px: parsePxValue(val) });
  }

  // Audit visible DOM nodes to build clusters and catch unbound hardcoded outliers
  const allEls = Array.from(doc.body ? doc.body.querySelectorAll('*') : [])
    .filter((el) => {
      if (!el || el.nodeType !== 1) return false;
      const tag = el.tagName;
      if (['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'BR', 'HR', 'SVG', 'PATH', 'CIRCLE', 'RECT', 'LINE', 'POLYLINE', 'POLYGON'].includes(tag)) return false;
      if (el.id === 'thinrule-xray-fallback' || el.hasAttribute('data-thinrule-overlay')) return false;
      const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      return Boolean(r && r.width > 0 && r.height > 0);
    })
    .slice(0, 180);

  const grayMap = new Map();
  const accentMap = new Map();
  const radiusMap = new Map();
  const spacingMap = new Map();

  const addClusterHit = (map, key, value, selector, property) => {
    if (!map.has(key)) map.set(key, { value, count: 0, selectors: new Set(), property });
    const entry = map.get(key);
    entry.count += 1;
    if (selector && entry.selectors.size < 16) entry.selectors.add(selector);
  };

  for (const el of allEls) {
    const cs = win.getComputedStyle(el);
    const sel = buildFallbackSelectorForEl(el);
    for (const cProp of ['color', 'backgroundColor', 'borderColor']) {
      const cv = cs[cProp];
      const rgb = parseCssColorToRgb(cv);
      if (!rgb || rgb.a < 0.08) continue;
      const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
      const cssProp = cProp === 'backgroundColor' ? 'background-color' : cProp === 'borderColor' ? 'border-color' : 'color';
      if (isNeutralGrayRgb(rgb)) addClusterHit(grayMap, hex, hex, sel, cssProp);
      else addClusterHit(accentMap, hex, hex, sel, cssProp);
    }
    const radPx = parsePxValue(cs.borderRadius);
    if (radPx !== null && radPx > 0 && radPx < 200) {
      addClusterHit(radiusMap, `${radPx}px`, `${radPx}px`, sel, 'border-radius');
    }
    const gapPx = parsePxValue(cs.gap);
    if (gapPx !== null && gapPx > 0 && gapPx <= 96) {
      addClusterHit(spacingMap, `gap:${gapPx}px`, `${gapPx}px`, sel, 'gap');
    }
    const padPx = parsePxValue(cs.paddingTop);
    if (padPx !== null && padPx >= 4 && padPx <= 64) {
      addClusterHit(spacingMap, `pad:${padPx}px`, `${padPx}px`, sel, 'padding');
    }
  }

  const unboundOutliers = findUnboundOutliers(doc, win, colorTokens, radiusTokens, hardcodedColorRuleDecls, hardcodedRadiusRuleDecls);

  const toClusterArr = (map, category) =>
    [...map.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
      .map((entry, idx) => ({
        id: `cluster:${category}:${entry.property}:${entry.value}:${idx}`,
        label: category === 'color' ? entry.value : `${entry.property} ${entry.value}`,
        value: entry.value,
        count: entry.count,
        selectors: Array.from(entry.selectors),
        property: entry.property,
        category,
      }));

  const clusters = {
    grays: toClusterArr(grayMap, 'color'),
    accents: toClusterArr(accentMap, 'color'),
    radii: toClusterArr(radiusMap, 'radius'),
    spacing: toClusterArr(spacingMap, 'spacing'),
  };

  normalizeTokenAuditPayload(
    {
      route: state.currentIframeRoute || '',
      mode: tokens.length > 0 ? 'Full' : 'Computed-only',
      summary: {
        mode: tokens.length > 0 ? 'Full' : 'Computed-only',
        semanticTokenCount: tokens.length,
        noiseVarsFiltered,
        grayCount: clusters.grays.length,
        accentCount: clusters.accents.length,
        radiusCount: clusters.radii.length,
        spacingCount: clusters.spacing.length,
        unboundHardcodedCount: unboundOutliers.length,
        totalNodesAudited: allEls.length,
        classification: {
          token: tokens.length,
          utility: 0,
          local_rule: hardcodedColorRuleDecls.length + hardcodedRadiusRuleDecls.length,
          unbound_hardcoded: unboundOutliers.length,
        },
      },
      tokens,
      clusters,
      unboundOutliers,
    },
    label
  );
  return state.liveTokensCache;
}
