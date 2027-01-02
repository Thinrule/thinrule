import { withProjectParam } from '../api/client.js';
import { actions } from '../core/actions.js';
import { $, hasSameOriginIframeDoc, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { getScreen } from '../navigation/screens.js';
import { getCommentUid } from '../utils/status.js';
import { resolveChecksLang } from './checks-human-copy.js';
import {
  findBestScreenForCheck,
  findDomElementInDoc,
  getCheckLocateTarget,
  parseViewportWidthForCheck,
} from './checks-locate.js';

function measureElementPinPercent(doc, el) {
  if (!doc || !el) return null;
  try {
    const win = doc.defaultView;
    const rect = el.getBoundingClientRect();
    const docW = Math.max(1, doc.documentElement?.clientWidth || win?.innerWidth || 1440);
    const docH = Math.max(1, doc.documentElement?.clientHeight || win?.innerHeight || 900);
    if (rect.width <= 0 || rect.height <= 0) return null;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v * 10) / 10));
    return {
      pinX: clamp(((rect.left + rect.width / 2) / docW) * 100, 4, 96),
      pinY: clamp(((rect.top + rect.height / 2) / docH) * 100, 4, 96),
      pinW: clamp((rect.width / docW) * 100, 2, 92),
      pinH: clamp((rect.height / docH) * 100, 2, 85),
    };
  } catch {
    return null;
  }
}

export function buildCheckPinPayload(target, { sc, lang = 'en', measuredPin = null } = {}) {
  const ruleId = String(target?.ruleId || 'CHECK').toUpperCase();
  const humanTitle = String(target?.title || `Fix ${ruleId} check finding`).trim();
  const route = Array.isArray(target?.routes) && target.routes[0] ? String(target.routes[0]) : (sc?.route || '/');
  const vpRaw = Array.isArray(target?.viewports) && target.viewports[0] ? String(target.viewports[0]) : '';
  const vpW = parseViewportWidthForCheck(vpRaw) || (state.viewportW || 1440);
  const vpH = vpW <= 520 ? 844 : (state.viewportH || 900);
  const title = `[${ruleId}] ${humanTitle}`.slice(0, 120);
  const why = String(target?.why || '').trim();
  const detail = String(target?.detail || '').trim();
  const elParts = [target?.component, target?.sampleElement]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .filter((v, idx, arr) => arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx);
  const element = elParts.join(' · ');

  const lines = lang === 'ru'
    ? [
        `**Что нашли (${ruleId}):** ${humanTitle}`,
        why ? `**Почему это важно:** ${why}` : '',
        `**Маршрут и экран:** ${route} (${vpRaw || `${vpW}px`})`,
        element ? `**Элемент:** ${element}` : '',
        detail ? `**Детали проверки:** ${detail.slice(0, 420)}` : '',
      ]
    : [
        `**What we found (${ruleId}):** ${humanTitle}`,
        why ? `**Why it matters:** ${why}` : '',
        `**Route & viewport:** ${route} (${vpRaw || `${vpW}px`})`,
        element ? `**Element:** ${element}` : '',
        detail ? `**Check detail:** ${detail.slice(0, 420)}` : '',
      ];

  const pin = measuredPin || { pinX: 50, pinY: 24, pinW: 24, pinH: 10 };
  return {
    screenId: sc?.id || state.activeScreenId,
    title,
    text: lines.filter(Boolean).join('\n\n'),
    appRoute: route,
    viewportW: vpW,
    viewportH: vpH,
    pinX: pin.pinX,
    pinY: pin.pinY,
    pinW: pin.pinW,
    pinH: pin.pinH,
    role: state.session?.role || 'owner',
    author: state.session?.author || 'Owner',
    source: 'checks-pin',
    componentKey: target?.component || target?.sampleElement || '',
  };
}

export async function pinCheckFindingToBoard(locateKey) {
  const lang = resolveChecksLang();
  const target = getCheckLocateTarget(locateKey);
  if (!target) {
    toast(lang === 'ru' ? 'Находка не найдена' : 'Check finding not found');
    return null;
  }

  const sc = findBestScreenForCheck(target.routes, target.viewports) || getScreen(state.activeScreenId);
  if (!sc) {
    toast(lang === 'ru' ? 'Не найден подходящий экран' : 'No matching screen found');
    return null;
  }

  let measuredPin = null;
  const iframe = $('live-iframe');
  if (sc.id === state.activeScreenId && iframe && hasSameOriginIframeDoc(iframe)) {
    const doc = iframe.contentDocument;
    const hit = findDomElementInDoc(doc, {
      selector: String(target.selector || '').trim(),
      tagName: '',
      quote: target.quote || '',
      sampleElement: target.sampleElement || '',
    });
    if (hit) measuredPin = measureElementPinPercent(doc, hit);
  }

  const payload = buildCheckPinPayload(target, { sc, lang, measuredPin });
  try {
    const resp = await fetch(withProjectParam('api/comments'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json();
    if (!resp.ok || !data?.comment) {
      throw new Error(data?.error || `HTTP ${resp.status}`);
    }
    const created = data.comment;
    if (!Array.isArray(state.comments)) state.comments = [];
    if (!state.comments.some((c) => c.id === created.id)) {
      state.comments.push(created);
    }
    state.openPopover = null;
    state.level = 'inbox';
    state.activeScreenId = sc.id;
    state.hideRightDrawer = false;
    state.drawerTab = 'threads';
    state.reviewScope = 'screen';
    state.commentStatusFilter = 'all';
    state.activeCommentId = created.id;
    state.highlightedCommentId = created.id;
    actions.render(false);
    const uid = getCommentUid(created);
    const scName = String(sc.title || sc.id).split(' · ')[0];
    toast(lang === 'ru' ? `Пин ${uid} создан на экране «${scName}»` : `Pinned ${uid} on "${scName}"`);
    return created;
  } catch (err) {
    toast(
      lang === 'ru'
        ? `Не удалось создать пин: ${err?.message || 'ошибка'}`
        : `Could not create pin: ${err?.message || 'error'}`
    );
    return null;
  }
}
