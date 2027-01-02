import { state } from '../core/store.js';

export function getTokenDraftList() {
  return Object.values(state.tokenDraftChanges || {}).filter(Boolean);
}

export function getTokenDraftCount() {
  return getTokenDraftList().length;
}

export function hasTokenDraftChanges() {
  return getTokenDraftCount() > 0;
}

export function isTokenDraftEnabledOnStage() {
  if (!hasTokenDraftChanges()) return false;
  if (state.tokenStageMode === 'base') return false;
  if (state.tokenStageMode === 'compare') return !state.tokenComparePeekBase;
  return true;
}

export function computeDraftTotalAffectedFallback() {
  const uniqueSels = new Set();
  let total = 0;
  for (const ch of getTokenDraftList()) {
    if (Number(ch.affectedCount) > 0) {
      total += Number(ch.affectedCount);
    } else if (Array.isArray(ch.selectors) && ch.selectors.length > 0) {
      for (const s of ch.selectors) uniqueSels.add(s);
      total += ch.selectors.length;
    } else {
      total += 1;
    }
  }
  return Math.max(total, uniqueSels.size);
}

const SAFE_FALLBACK_DRAFT_PROPS = new Set([
  'color',
  'background-color',
  'border-color',
  'border-radius',
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'gap',
  'row-gap',
  'column-gap',
]);

const SAFE_FALLBACK_CUSTOM_VAR_RE = /^--[a-zA-Z0-9_-]{1,80}$/;

export function sanitizeFallbackDraftProp(raw) {
  const p = String(raw || '')
    .trim()
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .toLowerCase();
  if (!p) return null;
  if (SAFE_FALLBACK_CUSTOM_VAR_RE.test(p)) return p;
  return SAFE_FALLBACK_DRAFT_PROPS.has(p) ? p : null;
}

export function sanitizeFallbackDraftValue(raw) {
  const cleaned = String(raw ?? '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim();
  if (!cleaned) return '';
  if (/[\\{};<>]/.test(cleaned)) return '';
  if (/(?:url\s*\(|image-set\s*\(|expression\s*\(|javascript:|@import)/i.test(cleaned)) return '';
  return cleaned.slice(0, 160);
}

export function sanitizeFallbackDraftSelector(raw) {
  return String(raw || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/[{};<>\\\r\n]/g, '')
    .trim()
    .slice(0, 300);
}

export function sanitizeInlineSwatchColor(raw) {
  const v = sanitizeFallbackDraftValue(raw);
  if (!v) return 'transparent';
  return /^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|oklch|oklab)\([^;{}()\\]{1,80}\)|[a-z]{3,20})$/i.test(v) ? v : 'transparent';
}

export function buildFallbackDraftCss(changes) {
  const rootDecls = [];
  const ruleBlocks = [];
  for (const ch of changes) {
    const safeAfter = sanitizeFallbackDraftValue(ch.after);
    if (!safeAfter) continue;
    if (ch.scope === 'token' && ch.tokenName) {
      const safeVar = String(ch.tokenName).trim();
      if (SAFE_FALLBACK_CUSTOM_VAR_RE.test(safeVar)) {
        rootDecls.push(`  ${safeVar}: ${safeAfter} !important;`);
      }
    } else {
      const safeProp = sanitizeFallbackDraftProp(ch.property);
      const rawSels =
        ch.scope === 'selected' && ch.selector
          ? [ch.selector]
          : Array.isArray(ch.selectors) && ch.selectors.length
            ? ch.selectors
            : ch.selector
              ? [ch.selector]
              : [];
      const sels = rawSels.map(sanitizeFallbackDraftSelector).filter(Boolean);
      if (sels.length > 0 && safeProp) {
        ruleBlocks.push(`${sels.join(', ')} { ${safeProp}: ${safeAfter} !important; }`);
      }
    }
  }
  const parts = [];
  if (rootDecls.length > 0) {
    parts.push(`:root, :root[data-theme="light"], :root[data-theme="dark"] {\n${rootDecls.join('\n')}\n}`);
  }
  if (ruleBlocks.length > 0) parts.push(ruleBlocks.join('\n'));
  return parts.join('\n\n');
}

export function buildTokenDraftCssSnippet() {
  const changes = getTokenDraftList();
  if (changes.length === 0) return '';
  const rootLines = [];
  const scopedLines = [];
  for (const ch of changes) {
    if (ch.scope === 'token' && ch.tokenName) {
      rootLines.push(`  ${ch.tokenName}: ${ch.after}; /* was ${ch.before} */`);
    } else {
      const targetSel =
        ch.scope === 'selected' && ch.selector
          ? ch.selector
          : ch.selectors?.length
            ? ch.selectors.join(', ')
            : ch.selector || ':root';
      scopedLines.push(`${targetSel} {\n  ${ch.property}: ${ch.after}; /* was ${ch.before} */\n}`);
    }
  }
  const blocks = [];
  if (rootLines.length > 0) blocks.push(`:root {\n${rootLines.join('\n')}\n}`);
  if (scopedLines.length > 0) blocks.push(scopedLines.join('\n\n'));
  return blocks.join('\n\n');
}

export function buildTokenDiffSummaryText(changes, totalAffected) {
  const parts = changes.slice(0, 3).map((ch) => {
    const label = ch.tokenName || ch.selector || ch.property;
    return `${label}: ${ch.before} -> ${ch.after}`;
  });
  const more = changes.length > 3 ? ` (+${changes.length - 3} more)` : '';
  return `${parts.join(', ')}${more} · ${totalAffected} ${totalAffected === 1 ? 'node' : 'nodes'}`;
}

export function buildTokenDiffCommentBody(tokenDiff) {
  const lines = [
    `Token Lab diff (${tokenDiff.changes.length} ${tokenDiff.changes.length === 1 ? 'change' : 'changes'}, affects ${tokenDiff.totalAffectedNodes} ${tokenDiff.totalAffectedNodes === 1 ? 'element' : 'elements'}):`,
  ];
  for (const ch of tokenDiff.changes) {
    const scopeTag = ch.scope === 'selected' ? `[selected: ${ch.selector}]` : ch.scope === 'cluster' ? `[cluster: ${ch.selector || ch.property}]` : '[global token]';
    const target = ch.tokenName || `${ch.selector || 'element'} (${ch.property})`;
    lines.push(`- ${target}: \`${ch.before}\` -> \`${ch.after}\` ${scopeTag}`);
  }
  return lines.join('\n');
}
