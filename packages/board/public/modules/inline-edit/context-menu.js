import { $, postToLiveIframe } from '../core/dom.js';
import { state } from '../core/store.js';
import { getEffectiveStageMode } from '../navigation/entries.js';
import { getCurrentLiveAppRoute } from '../navigation/live-route.js';
import { getActiveLiveSource, getActivePreset } from '../navigation/screens.js';
import { extractElementDiagnostics } from '../pins/diagnostics-dom.js';
import { render } from '../stage/render.js';
import { buildDomAnchorForElement, formatDomTargetLabel } from '../utils/dom-anchor.js';
import { isDesktop1440Screen } from '../utils/viewport.js';
import { startLiveInlineTextEdit } from './session.js';

let liveContextMenuData = null;
let parentWindowBlurHandler = null;
let parentDocPointerDownHandler = null;

export function isLiveElementContextMenuOpen() {
  return Boolean(typeof document !== 'undefined' && document.getElementById('tr-live-context-menu'));
}

export function shouldSkipLiveContextMenu(targetEl, rightDragDistancePx = 0) {
  if (Number(rightDragDistancePx) > 4) return true;
  if (!targetEl || targetEl.nodeType !== 1) return false;
  if (String(targetEl.tagName || '').toUpperCase() === 'CANVAS') return true;
  if (typeof targetEl.closest === 'function' && targetEl.closest('canvas')) return true;
  return false;
}

export function dismissBoardOverlaysFromIframe() {
  closeLiveElementContextMenu();
  let changed = false;
  if (state.openPopover) {
    state.openPopover = null;
    changed = true;
  }
  if (state.comparePickerOpen) {
    state.comparePickerOpen = false;
    changed = true;
  }
  if (changed) render(true);
}

export function closeLiveElementContextMenu() {
  liveContextMenuData = null;
  if (typeof window !== 'undefined' && parentWindowBlurHandler) {
    window.removeEventListener('blur', parentWindowBlurHandler);
    parentWindowBlurHandler = null;
  }
  if (typeof document !== 'undefined' && parentDocPointerDownHandler) {
    document.removeEventListener('pointerdown', parentDocPointerDownHandler, true);
    parentDocPointerDownHandler = null;
  }
  if (typeof document === 'undefined') return;
  const old = document.getElementById('tr-live-context-menu');
  if (old) old.remove();
}

export function openLiveElementContextMenu({ iframe, doc, targetEl, bridgeMsg = null, hostClientX, hostClientY, sc }) {
  closeLiveElementContextMenu();
  if (typeof document === 'undefined' || !document.body) return;
  liveContextMenuData = { iframe, doc, el: targetEl, bridgeMsg, hostClientX, hostClientY, sc };
  const menu = document.createElement('div');
  menu.id = 'tr-live-context-menu';
  menu.className = 'board-popover tr-live-context-menu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = `
    <button type="button" class="popover-item" data-ctx-action="edit-text">
      <span>Edit text</span>
      <kbd class="hk">E</kbd>
    </button>
    <button type="button" class="popover-item" data-ctx-action="comment-here">
      <span>Leave a comment here</span>
      <kbd class="hk">C</kbd>
    </button>
  `;
  document.body.appendChild(menu);
  const mw = menu.offsetWidth || 210;
  const mh = menu.offsetHeight || 84;
  const left = Math.max(10, Math.min((window.innerWidth || 1280) - mw - 10, hostClientX));
  const top = Math.max(10, Math.min((window.innerHeight || 800) - mh - 10, hostClientY));
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;

  parentDocPointerDownHandler = (ev) => {
    const t = ev.target && ev.target.nodeType === 1 ? ev.target : ev.target?.parentElement;
    if (!t || !t.closest?.('#tr-live-context-menu')) {
      closeLiveElementContextMenu();
    }
  };
  document.addEventListener('pointerdown', parentDocPointerDownHandler, true);
  if (typeof window !== 'undefined') {
    parentWindowBlurHandler = () => closeLiveElementContextMenu();
    window.addEventListener('blur', parentWindowBlurHandler);
  }
}

export function openEditTextFromContextMenu() {
  const ctx = liveContextMenuData;
  closeLiveElementContextMenu();
  if (!ctx || !ctx.iframe || !ctx.sc) return;
  if (ctx.bridgeMsg) {
    postToLiveIframe(
      {
        type: 'thinrule:text-edit-start-at',
        clientX: Number(ctx.bridgeMsg.clientX || 0),
        clientY: Number(ctx.bridgeMsg.clientY || 0),
      },
      ctx.iframe
    );
    return;
  }
  if (!ctx.doc || !ctx.el) return;
  startLiveInlineTextEdit({ iframe: ctx.iframe, doc: ctx.doc, rawEl: ctx.el, sc: ctx.sc });
}

export function createPinFromLiveContextMenu() {
  const ctx = liveContextMenuData;
  closeLiveElementContextMenu();
  if (!ctx || !ctx.iframe || !ctx.sc) return;
  const box = $('live-frame-box');
  if (!box) return;
  const boxRect = box.getBoundingClientRect();
  const pinX = Math.max(1, Math.min(97, ((ctx.hostClientX - boxRect.left) / Math.max(1, boxRect.width)) * 100));
  const pinY = Math.max(1, Math.min(97, ((ctx.hostClientY - boxRect.top) / Math.max(1, boxRect.height)) * 100));
  const effectiveStage = getEffectiveStageMode(ctx.sc);
  const activeLiveSource = getActiveLiveSource(ctx.sc);
  const isDesktop1440 = isDesktop1440Screen(ctx.sc, effectiveStage, activeLiveSource);
  const activePreset = getActivePreset(ctx.sc);
  let nativeY = null;
  let domAnchor = null;
  let diag = null;
  let componentKey = ctx.sc.id;
  if (ctx.bridgeMsg) {
    const er = ctx.bridgeMsg.rect || { top: Number(ctx.bridgeMsg.clientY || 0) };
    const scrollY = Number(ctx.bridgeMsg.scrollY || state.currentIframeScrollY || 0);
    nativeY = isDesktop1440 ? Math.round(Number(er.top || 0) + scrollY) : null;
    domAnchor = ctx.bridgeMsg.domAnchor || null;
    diag = {
      tag: ctx.bridgeMsg.tag || '',
      selector: ctx.bridgeMsg.selector || '',
      text: ctx.bridgeMsg.text || '',
      reactComponents: Array.isArray(ctx.bridgeMsg.reactComponents) ? ctx.bridgeMsg.reactComponents : [],
    };
    componentKey = ctx.bridgeMsg.componentKey || ctx.bridgeMsg.tag || ctx.sc.id;
  } else if (ctx.doc && ctx.el) {
    const er = ctx.el.getBoundingClientRect();
    const scrollY = ctx.iframe.contentWindow?.scrollY || 0;
    nativeY = isDesktop1440 ? Math.round(er.top + scrollY) : null;
    domAnchor = buildDomAnchorForElement(ctx.doc, ctx.el, er.left + er.width / 2, er.top + er.height / 2);
    diag = extractElementDiagnostics(ctx.doc, ctx.el);
    componentKey = formatDomTargetLabel(ctx.el) || ctx.sc.id;
  }
  state.pendingPin = {
    pinX,
    pinY,
    pinW: 0,
    pinH: 0,
    nativeY,
    nativeH: null,
    componentKey,
    domAnchor,
    elementDiagnostics: diag,
    appRoute: effectiveStage === 'live' && activeLiveSource === 'app' ? getCurrentLiveAppRoute(ctx.sc) : '',
    stageMode: effectiveStage,
    liveSource: effectiveStage === 'live' ? activeLiveSource || '' : '',
    demoMode: effectiveStage === 'live' && activeLiveSource === 'app' ? state.demoMode : '',
    presetId: effectiveStage === 'live' && activeLiveSource === 'app' && activePreset ? activePreset.id : '',
    attachments: [],
  };
  render(true);
  setTimeout(() => $('new-pin-text')?.focus(), 40);
}
