import { normalizeAppRoute } from '../navigation/routes.js';
import { getCommentStatus, formatComponentTargetLabel } from './status.js';
import { state } from '../core/store.js';
import { formatRouteLabel } from '../navigation/deep-links.js';
import { formatViewStateLabel } from '../navigation/view-state.js';
import { stripMarkdownPlain } from './markdown.js';

export function getLatestMessageOf(c) {
  const replies = Array.isArray(c?.replies) ? c.replies : [];
  return replies.length > 0 ? replies[replies.length - 1] : c;
}

export function isWaitingOnAgent(c) {
  if (!c || c.bucket === 'claude-archive') return false;
  if (getCommentStatus(c) === 'resolved') return false;
  const last = getLatestMessageOf(c);
  return last?.role === 'owner';
}

export function getOwnerPendingBatchComments() {
  return state.comments
    .filter(isWaitingOnAgent)
    .slice()
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
}

export function sanitizeBatchPlainText(raw, maxLen = 420) {
  let str = String(raw || '');
  if (/<\/?[a-z][^>]*>/i.test(str)) {
    try {
      if (typeof Document !== 'undefined' && typeof Document.parseHTML === 'function') {
        const doc = Document.parseHTML(str);
        str = doc?.body?.textContent ?? str;
      } else if (typeof DOMParser !== 'undefined') {
        const doc = new DOMParser().parseFromString(str, 'text/html');
        str = doc?.body?.textContent ?? str;
      }
    } catch {
      // fallback to regex strip below
    }
    str = str.replace(/<\/?[a-z][^>]*>/gi, '');
  }
  return str.replaceAll('\u2014', '-').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function getEffectiveCommentAudience() {
  if (state.commentAudience === 'product' || state.commentAudience === 'engineering' || state.commentAudience === 'both') {
    return state.commentAudience;
  }
  return state.session?.role === 'team' ? 'both' : 'product';
}

export function stripBoardMetaTags(raw) {
  return String(raw || '')
    .replace(/\n*\[(?:batch|key)=[^\]]+\]\s*/gi, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function resolveTeamMessageLayers(m) {
  const rawText = String(m?.text || '').trim();
  const hasEng = Boolean(m?.engineeringNotes && String(m.engineeringNotes).trim());
  const hasProd = Boolean(m?.productText && String(m.productText).trim());
  if (hasEng) {
    return {
      productLayer: stripBoardMetaTags(hasProd ? m.productText : rawText),
      engineeringLayer: String(m.engineeringNotes).trim(),
      engineeringLabel: 'Engineering notes',
    };
  }
  if (hasProd) {
    return {
      productLayer: stripBoardMetaTags(m.productText),
      engineeringLayer: rawText,
      engineeringLabel: 'Technical original',
    };
  }
  return {
    productLayer: stripBoardMetaTags(rawText),
    engineeringLayer: '',
    engineeringLabel: '',
  };
}

export function getCommentPreviewBody(m) {
  if (!m) return '';
  if (m.role === 'team') {
    const aud = getEffectiveCommentAudience();
    const { productLayer, engineeringLayer } = resolveTeamMessageLayers(m);
    if (aud === 'engineering' && engineeringLayer) return stripMarkdownPlain(engineeringLayer);
    return stripMarkdownPlain(productLayer || m.text || '');
  }
  return stripMarkdownPlain(m.cleanText || m.text || '');
}

export function getTextEditScopeLabel(te) {
  if (!te) return '';
  if (te.scope === 'product_wide') return 'Across product';
  if (te.scope === 'component') return te.componentName ? `Component · ${te.componentName}` : 'This component';
  return 'Only here';
}

export function getCommentDisplayTitle(c) {
  if (c?.textEdit) {
    const b = String(c.textEdit.before || '').slice(0, 38);
    const a = String(c.textEdit.after || '').slice(0, 38);
    return { text: `"${b}" \u2192 "${a}"`, isExplicit: true };
  }
  const explicit = typeof c?.title === 'string' ? c.title.replace(/[ \t\r\n]+/g, ' ').trim() : '';
  if (explicit) return { text: explicit, isExplicit: true };
  const lines = String(c?.text || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^>\s*/, '').trim())
    .filter(Boolean);
  const firstLine = (lines[0] || '').replace(/[ \t\r\n]+/g, ' ').trim();
  return { text: firstLine || `Thread #${c?.number ?? ''}`, isExplicit: false };
}

export function computeComposerDisplayKey(pp, expectedAppRoute = '') {
  if (!pp) return 'Screen area';
  const composerSuffixParts = [];
  if (pp.appViewState) {
    composerSuffixParts.push(formatViewStateLabel(pp.appViewState));
  } else if (pp.appRoute && expectedAppRoute && normalizeAppRoute(pp.appRoute) !== expectedAppRoute) {
    composerSuffixParts.push(formatRouteLabel(pp.appRoute));
  }
  return composerSuffixParts.length > 0
    ? `${formatComponentTargetLabel(pp.componentKey)} · ${composerSuffixParts.join(' · ')}`
    : formatComponentTargetLabel(pp.componentKey);
}
