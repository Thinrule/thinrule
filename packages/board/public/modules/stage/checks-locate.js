import { actions } from '../core/actions.js';
import { $, hasSameOriginIframeDoc, postToLiveIframe, toast } from '../core/dom.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { triggerCommentHighlight } from '../navigation/comments.js';
import { getEffectiveStageMode } from '../navigation/entries.js';
import { normalizeAppRoute } from '../navigation/routes.js';
import { getScreen, resolveScreenId } from '../navigation/screens.js';
import { getCommentStatus } from '../utils/status.js';
import { VIEWPORT_PRESETS } from '../utils/viewport.js';
import { extractCleanTypographyExcerpt, resolveChecksLang } from './checks-human-copy.js';

let checkLocateTargets = new Map();

export function resetCheckLocateTargets() {
  checkLocateTargets = new Map();
}

export function registerCheckLocateTarget(key, payload) {
  checkLocateTargets.set(String(key || ''), payload);
  return String(key || '');
}

export function getCheckLocateTarget(key) {
  return checkLocateTargets.get(String(key || '')) || null;
}

export function parseViewportWidthForCheck(vp) {
  const n = parseInt(String(vp || '').split('x')[0], 10);
  return Number.isFinite(n) && n >= 240 ? n : 0;
}

function parseViewportWidth(vp) {
  return parseViewportWidthForCheck(vp);
}

function extractSelectorAndTag(sampleElement) {
  const raw = String(sampleElement || '').trim();
  if (!raw || /^(runtime|network|page|document)$/i.test(raw)) return { selector: '', tagName: '' };
  const cleaned = raw.replace(/\b(h[1-6]|p|span|div|button|a)\s*·\s*\1\b/gi, '$1').split(/\s+"[^"]*"/)[0].trim();
  const tagMatch = cleaned.match(/^([a-z][a-z0-9-]*)/i);
  const tagName = tagMatch ? tagMatch[1].toLowerCase() : '';
  const looksSelector = /^[a-z0-9_#.\-[\]="' >:+~*]+$/i.test(cleaned) && (cleaned.includes('.') || cleaned.includes('#') || cleaned.includes('[') || cleaned.includes('>'));
  return { selector: looksSelector ? cleaned : '', tagName };
}

function stripRouteHash(route) {
  const s = String(route || '').trim();
  if (!s) return '';
  return s.startsWith('#/') ? s.slice(1) : s === '#' ? '/' : s;
}

export function findBestScreenForCheck(routes, viewports) {
  const candidates = (state.screens || []).filter((s) => s && !isStorybookChapterId(s.chapterId));
  if (candidates.length === 0) return null;
  const targetRoute = stripRouteHash(normalizeAppRoute(Array.isArray(routes) && routes[0] ? routes[0] : '/') || '/') || '/';
  const vpW = parseViewportWidth(Array.isArray(viewports) ? viewports[0] : '');
  const wantsMob = vpW > 0 && vpW <= 520;
  const wantsDesk = vpW >= 1024;
  const slug = targetRoute.replace(/^\/+|\/+$/g, '').toLowerCase();

  let best = null;
  let bestScore = -1;
  for (let i = 0; i < candidates.length; i += 1) {
    const s = candidates[i];
    let score = 0;
    const sRoute = stripRouteHash(normalizeAppRoute(s.route || s.liveAppUrl || '') || '');
    const hay = `${s.id || ''} ${s.title || ''} ${s.shotUrl || ''}`.toLowerCase();
    if (sRoute && sRoute === targetRoute) score += 100;
    else if (slug && (sRoute.includes(slug) || hay.includes(slug))) score += 55;
    else if (targetRoute === '/' && (i === 0 || /\b(home|index|overview|landing|main)\b/.test(hay))) score += 45;

    const looksMob = /390|mobile|phone|mob[-_]/i.test(hay);
    if (wantsMob && looksMob) score += 24;
    else if (wantsDesk && !looksMob) score += 12;
    if (getEffectiveStageMode(s) === 'live') score += 4;
    if (s.id === state.activeScreenId) score += 2;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best || getScreen(state.activeScreenId) || candidates[0];
}

function applyViewportForCheck(viewports) {
  const vpW = parseViewportWidth(Array.isArray(viewports) ? viewports[0] : '');
  if (!vpW) return;
  const presetId = vpW <= 520 ? 'mobile' : vpW <= 1024 ? 'ipad' : 'auto';
  const preset = VIEWPORT_PRESETS.find((v) => v.id === presetId);
  if (!preset) return;
  state.viewportPreset = preset.id;
  if (preset.w) state.viewportW = preset.w;
  if (preset.h) state.viewportH = preset.h;
}

export function findDomElementInDoc(doc, { selector, tagName, quote }) {
  if (!doc || !doc.body) return null;
  if (selector) {
    try {
      const hit = doc.querySelector(selector);
      if (hit && hit.getBoundingClientRect().width > 0) return hit;
    } catch {
      /* ignore invalid selector */
    }
  }
  const needle = String(quote || '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (needle.length >= 3) {
    const query = tagName && /^[a-z][a-z0-9-]*$/.test(tagName)
      ? `${tagName}, h1, h2, h3, h4, p, a, button, span, li, label, td, th`
      : 'h1, h2, h3, h4, p, a, button, span, li, label, td, th';
    let bestEl = null;
    let bestLen = Infinity;
    for (const el of doc.querySelectorAll(query)) {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const txt = String(el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (!txt || !txt.includes(needle)) continue;
      const penalty = tagName && el.tagName.toLowerCase() !== tagName ? 40 : 0;
      const score = txt.length + penalty;
      if (score < bestLen) {
        bestLen = score;
        bestEl = el;
      }
    }
    if (bestEl) return bestEl;
  }
  return null;
}

function pulseDomElementInDoc(doc, el, label) {
  if (!doc || !el) return false;
  try {
    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
  } catch {
    el.scrollIntoView();
  }
  const old = doc.getElementById('tr-checks-locate-ring');
  if (old) old.remove();
  const ring = doc.createElement('div');
  ring.id = 'tr-checks-locate-ring';
  const r = el.getBoundingClientRect();
  ring.setAttribute(
    'style',
    `position:fixed;z-index:2147483640;pointer-events:none;left:${Math.max(2, r.left - 4)}px;top:${Math.max(2, r.top - 4)}px;width:${Math.max(18, r.width + 8)}px;height:${Math.max(18, r.height + 8)}px;border:2px solid #ef5347;border-radius:8px;box-shadow:0 0 0 5px rgba(239,83,71,0.22);transition:opacity 240ms ease;`
  );
  if (label) {
    const tag = doc.createElement('div');
    tag.textContent = label;
    tag.setAttribute(
      'style',
      'position:absolute;top:-22px;left:0;padding:2px 7px;border-radius:5px;background:#ef5347;color:#fff;font:600 11px/1.3 -apple-system,system-ui,sans-serif;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.2);'
    );
    ring.appendChild(tag);
  }
  doc.body.appendChild(ring);
  const repos = () => {
    if (!ring.isConnected || !el.isConnected) return;
    const nr = el.getBoundingClientRect();
    ring.style.left = `${Math.max(2, nr.left - 4)}px`;
    ring.style.top = `${Math.max(2, nr.top - 4)}px`;
    ring.style.width = `${Math.max(18, nr.width + 8)}px`;
    ring.style.height = `${Math.max(18, nr.height + 8)}px`;
  };
  setTimeout(repos, 180);
  setTimeout(repos, 450);
  setTimeout(() => { ring.style.opacity = '0'; }, 2900);
  setTimeout(() => { ring.remove(); }, 3250);
  return true;
}

function scheduleLiveLocatePulse(spec, attemptsLeft = 6) {
  const iframe = $('live-iframe');
  if (!iframe || !iframe.isConnected) {
    if (attemptsLeft > 0) setTimeout(() => scheduleLiveLocatePulse(spec, attemptsLeft - 1), 220);
    return;
  }
  if (hasSameOriginIframeDoc(iframe)) {
    const doc = iframe.contentDocument;
    if (doc && doc.readyState === 'complete') {
      const el = findDomElementInDoc(doc, spec);
      if (el) {
        pulseDomElementInDoc(doc, el, spec.label);
        return;
      }
    }
    if (attemptsLeft > 0) setTimeout(() => scheduleLiveLocatePulse(spec, attemptsLeft - 1), 260);
    return;
  }
  postToLiveIframe({ type: 'thinrule:locate-element', ...spec }, iframe);
  if (attemptsLeft > 3) setTimeout(() => postToLiveIframe({ type: 'thinrule:locate-element', ...spec }, iframe), 450);
}

function findMatchingPinOnScreen(screenId, target) {
  const ruleId = String(target?.ruleId || '').toUpperCase();
  const quote = String(target?.quote || '').trim().toLowerCase().slice(0, 28);
  const route = normalizeAppRoute(target?.routes?.[0] || '') || '';
  const scComments = (state.comments || []).filter(
    (c) => c && c.bucket !== 'claude-archive' && resolveScreenId(c.screenId) === screenId && getCommentStatus(c) !== 'resolved'
  );
  if (scComments.length === 0) return null;
  for (const c of scComments) {
    const hay = `${c.title || ''} ${c.text || ''} ${c.appRoute || ''} ${c.domAnchor?.selector || ''}`.toLowerCase();
    if (quote && quote.length >= 6 && hay.includes(quote)) return c;
    if (ruleId && hay.includes(ruleId.toLowerCase())) return c;
  }
  if (route && route !== '/') {
    const byRoute = scComments.find((c) => normalizeAppRoute(c.appRoute || '') === route);
    if (byRoute) return byRoute;
  }
  return null;
}

export function locateCheckFindingOnScreen(key) {
  const target = getCheckLocateTarget(key);
  if (!target) return false;
  const lang = resolveChecksLang();
  const routes = Array.isArray(target.routes) && target.routes.length > 0 ? target.routes : ['/'];
  const viewports = Array.isArray(target.viewports) ? target.viewports : [];
  const targetRoute = routes[0] || '/';
  const excerpt = target.quote || extractCleanTypographyExcerpt(target.detail, target.sampleElement).phrase;
  const { selector, tagName } = extractSelectorAndTag(target.sampleElement);

  state.openPopover = null;
  const targetSc = findBestScreenForCheck(routes, viewports);
  if (!targetSc) {
    actions.render(true);
    toast(lang === 'ru' ? `Маршрут ${targetRoute}: подходящий экран не найден` : `Route ${targetRoute}: no mapped screen found`);
    return false;
  }

  const effectiveStage = getEffectiveStageMode(targetSc);
  if (effectiveStage === 'live') {
    applyViewportForCheck(viewports);
    const screenLiveBase = String(targetSc.liveAppUrl || '');
    const expectedRoute = normalizeAppRoute(screenLiveBase);
    const usesHashRouting =
      screenLiveBase.includes('#/') ||
      /(?:^|\/)demo-app(?:\/|\?|#|$)/i.test(screenLiveBase) ||
      expectedRoute.startsWith('#/') ||
      String(state.currentIframeRoute || '').startsWith('#/');
    const normTarget = normalizeAppRoute(targetRoute) || targetRoute;
    const effectiveAppRoute =
      usesHashRouting && normTarget && !normTarget.startsWith('#')
        ? `#${normTarget.startsWith('/') ? normTarget : `/${normTarget}`}`
        : normTarget;
    const sameScreen = state.level === 'inbox' && state.activeScreenId === targetSc.id;
    const curRouteClean = stripRouteHash(normalizeAppRoute(state.currentIframeRoute || ''));
    const nextRouteClean = stripRouteHash(effectiveAppRoute);
    if (!sameScreen || (nextRouteClean && curRouteClean !== nextRouteClean)) {
      actions.openInbox(targetSc.id, true, { mode: 'live', appRoute: effectiveAppRoute });
    } else {
      actions.render(true);
    }
    const label = `${target.ruleId || 'Checks'} · ${targetRoute}`;
    setTimeout(() => scheduleLiveLocatePulse({ selector, tagName, quote: excerpt, label }), 160);
    const vpTxt = viewports[0] ? ` (${viewports[0]})` : '';
    toast(
      lang === 'ru'
        ? `Показываем на экране: ${targetRoute}${vpTxt}`
        : `Locating on screen: ${targetRoute}${vpTxt}`
    );
    return true;
  }

  // Static screenshot / audit board mode
  const sameScreen = state.level === 'inbox' && state.activeScreenId === targetSc.id;
  const matchedPin = findMatchingPinOnScreen(targetSc.id, { ...target, quote: excerpt });
  if (!sameScreen) {
    actions.openInbox(targetSc.id, true, {
      activeCommentId: matchedPin?.id || undefined,
      urlCommentId: matchedPin?.id || undefined,
    });
  } else {
    if (matchedPin) {
      state.activeCommentId = matchedPin.id;
      state.urlCommentId = matchedPin.id;
    }
    actions.render(true);
  }
  if (matchedPin) {
    triggerCommentHighlight(matchedPin.id);
    toast(
      lang === 'ru'
        ? `Открыт экран ${targetRoute} и подсвечен пин ${matchedPin.uid || ''}`.trim()
        : `Opened ${targetRoute} and highlighted pin ${matchedPin.uid || ''}`.trim()
    );
  } else {
    const snippet = excerpt ? ` · "${excerpt.slice(0, 44)}"` : '';
    toast(
      lang === 'ru'
        ? `Экран ${targetRoute}${snippet} (точная подсветка элемента в DOM включается на localhost)`
        : `Screen ${targetRoute}${snippet} (exact live DOM element highlighting activates on localhost)`
    );
  }
  return true;
}
