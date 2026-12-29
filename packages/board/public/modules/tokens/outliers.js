import { colorDistanceRgb, parseCssColorToRgb, parsePxValue, rgbToHex } from '../utils/colors.js';

export function findUnboundOutliers(doc, win, colorTokens, radiusTokens, hardcodedColorRuleDecls, hardcodedRadiusRuleDecls) {
  const tokenColorHexes = new Set(colorTokens.filter((t) => t.rgb && t.rgb.a >= 0.99).map((t) => rgbToHex(t.rgb.r, t.rgb.g, t.rgb.b)));
  const tokenRadiiPx = new Set(radiusTokens.filter((t) => t.px !== null).map((t) => t.px));
  // Detect unbound hardcoded outliers from stylesheet rules matching live DOM nodes
  const unboundOutliers = [];
  const seenOutlierKeys = new Set();
  for (const decl of hardcodedColorRuleDecls) {
    const rgb = parseCssColorToRgb(decl.value);
    if (!rgb || rgb.a < 0.1) continue;
    const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    if (hex === '#ffffff' || hex === '#000000' || tokenColorHexes.has(hex)) continue;
    let hits = [];
    try {
      hits = Array.from(doc.querySelectorAll(decl.selector)).filter((el) => {
        const cs = win.getComputedStyle(el);
        const cur = parseCssColorToRgb(
          decl.property === 'background-color' ? cs.backgroundColor : decl.property === 'border-color' ? cs.borderColor : cs.color
        );
        return cur && colorDistanceRgb(cur, rgb) <= 2;
      });
    } catch {
      continue;
    }
    if (hits.length === 0) continue;
    let nearest = null;
    let bestDist = Infinity;
    for (const ct of colorTokens) {
      if (!ct.rgb || ct.rgb.a < 0.9) continue;
      const d = colorDistanceRgb(rgb, ct.rgb);
      if (d < bestDist) {
        bestDist = d;
        nearest = ct;
      }
    }
    const oKey = `${decl.property}:${hex}`;
    if (seenOutlierKeys.has(oKey)) continue;
    seenOutlierKeys.add(oKey);
    const pctDelta = Math.max(1, Math.round((bestDist / 441.67) * 100));
    unboundOutliers.push({
      id: `unbound:${decl.property}:${hex}`,
      property: decl.property,
      category: 'color',
      value: hex,
      count: hits.length,
      selector: decl.selector,
      selectors: [decl.selector],
      nearestToken: nearest && bestDist < 120 ? nearest.name : '',
      nearestTokenValue: nearest && bestDist < 120 ? nearest.value : '',
      delta: nearest && bestDist < 120 ? `${pctDelta}% delta` : '',
      reason: nearest && bestDist < 120 ? `near ${nearest.name}` : 'hardcoded outside tokens',
    });
  }

  for (const decl of hardcodedRadiusRuleDecls) {
    const px = parsePxValue(decl.value);
    if (px === null || px <= 0 || px >= 200) continue;
    if (tokenRadiiPx.size > 0 && tokenRadiiPx.has(px)) continue;
    if (tokenRadiiPx.size === 0 && px % 2 === 0) continue;
    let hits = [];
    try {
      hits = Array.from(doc.querySelectorAll(decl.selector)).filter((el) => {
        const curPx = parsePxValue(win.getComputedStyle(el).borderRadius);
        return curPx !== null && Math.abs(curPx - px) < 0.5;
      });
    } catch {
      continue;
    }
    if (hits.length === 0) continue;
    let nearest = null;
    let bestDiff = Infinity;
    for (const rt of radiusTokens) {
      if (rt.px === null) continue;
      const diff = Math.abs(px - rt.px);
      if (diff < bestDiff) {
        bestDiff = diff;
        nearest = rt;
      }
    }
    const oKey = `border-radius:${px}px:${decl.selector}`;
    if (seenOutlierKeys.has(oKey)) continue;
    seenOutlierKeys.add(oKey);
    unboundOutliers.push({
      id: `unbound:radius:${px}px:${unboundOutliers.length}`,
      property: 'border-radius',
      category: 'radius',
      value: `${px}px`,
      count: hits.length,
      selector: decl.selector,
      selectors: [decl.selector],
      nearestToken: nearest && bestDiff <= 4 ? nearest.name : '',
      nearestTokenValue: nearest && bestDiff <= 4 ? nearest.value : '',
      delta: nearest && bestDiff <= 4 ? `${px - nearest.px > 0 ? '+' : ''}${px - nearest.px}px` : '',
      reason: nearest && bestDiff <= 4 ? `near ${nearest.name} (${nearest.value})` : 'outside radius scale',
    });
  }
  return unboundOutliers;
}
