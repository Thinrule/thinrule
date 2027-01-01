import { actions } from '../core/actions.js';
import { $ } from '../core/dom.js';
import { state } from '../core/store.js';
import { getEffectiveStageMode } from '../navigation/entries.js';
import { getActiveLiveSource, getScreen } from '../navigation/screens.js';
import { resolveDomAnchorElement } from '../utils/dom-anchor.js';
import { isDesktop1440Screen } from '../utils/viewport.js';

export function reanchorVisiblePins() {
  const iframe = $('live-iframe');
  const box = $('live-frame-box');
  if (!iframe || !box || state.level !== 'inbox') return;
  let doc;
  let win;
  try {
    doc = iframe.contentDocument;
    win = iframe.contentWindow;
    if (!doc || !doc.body) return;
  } catch {
    return;
  }
  const sc = getScreen(state.activeScreenId);
  if (!sc) return;
  actions.syncIframeEditModeFlag(iframe);
  actions.syncLiveIframeTextEdits(iframe, doc, sc);
  const activeLiveSource = getActiveLiveSource(sc) || 'storybook';
  const isDesktop1440 = isDesktop1440Screen(sc, getEffectiveStageMode(sc), activeLiveSource);
  const rawNativeW = Number(box.dataset?.nativeW || 0);
  const nativeW =
    Number.isFinite(rawNativeW) && rawNativeW >= 320
      ? Math.round(rawNativeW)
      : isDesktop1440
        ? 1440
        : Math.max(320, Math.round(iframe.clientWidth || box.clientWidth || 1440));
  const scrollY = win?.scrollY || 0;
  const badges = box.querySelectorAll('.pin-badge[data-focus-comment]');
  for (const badge of badges) {
    const cid = badge.dataset.focusComment;
    const comment = state.comments.find((c) => c.id === cid);
    if (!comment) continue;
    const escapedCid =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(cid)
        : String(cid).replace(/["\\]/g, '\\$&');
    const hasDrawnRegion =
      Number(comment.pinW || 0) > 1.5 &&
      (Number(comment.nativeH || 0) >= 12 || Number(comment.pinH || 0) > 1.5);
    const { el, drifted } = resolveDomAnchorElement(doc, comment);
    badge.classList.toggle('pin-drifted', drifted);
    if (drifted) {
      if (badge.dataset.origTip === undefined) {
        badge.dataset.origTip = badge.dataset.tip || '';
      }
      badge.dataset.tip = `Thread #${comment.number}: target element shifted or removed after update`;
      badge.classList.remove('pin-reanchored');
      continue;
    }
    if (badge.dataset.origTip !== undefined) {
      if (badge.dataset.origTip) badge.dataset.tip = badge.dataset.origTip;
      else delete badge.dataset.tip;
      delete badge.dataset.origTip;
    }
    if (!el) {
      badge.classList.remove('pin-reanchored');
      continue;
    }
    const r = el.getBoundingClientRect();
    if (hasDrawnRegion) {
      // Only re-anchor a drawn rectangular region when the matched DOM element is a real container of comparable width & height (never collapse a section box onto a leaf control)
      const leafTag = String(el.tagName || '').toLowerCase();
      const isLeafControl =
        leafTag === 'input' ||
        leafTag === 'button' ||
        leafTag === 'a' ||
        leafTag === 'select' ||
        leafTag === 'textarea';
      const storedWFrac = Number(comment.pinW || 0) / 100;
      const elWFrac = nativeW > 0 ? r.width / nativeW : 0;
      const docH = Math.max(
        doc.documentElement?.scrollHeight || 0,
        doc.body?.scrollHeight || 0,
        iframe.clientHeight || 0
      );
      const storedExpectedH =
        Number(comment.nativeH || 0) >= 12
          ? Number(comment.nativeH)
          : Number(comment.pinH || 0) > 0 && docH > 0
            ? (Number(comment.pinH) / 100) * docH
            : 0;
      if (
        isLeafControl ||
        r.width < 60 ||
        r.height < 24 ||
        (storedWFrac > 0 && elWFrac < storedWFrac * 0.45) ||
        (storedExpectedH > 0 && r.height < storedExpectedH * 0.45)
      ) {
        badge.classList.remove('pin-reanchored');
        continue;
      }
      const boxLeft = Math.max(0, Math.min(96, Math.round((r.left / nativeW) * 1000) / 10));
      const boxW = Math.max(2, Math.min(100 - boxLeft, Math.round((r.width / nativeW) * 1000) / 10));
      const boxTop = Math.max(0, Math.round(r.top + scrollY));
      const boxH = Math.max(16, Math.round(r.height));
      const region = box.querySelector(`.pin-region[data-focus-comment="${escapedCid}"]`);
      if (region) {
        region.style.insetInlineStart = `${boxLeft}%`;
        region.style.insetBlockStart = `calc((${boxTop}px - var(--frame-scroll-y, 0px)) * var(--frame-scale, 1))`;
        region.style.inlineSize = `${boxW}%`;
        region.style.blockSize = `calc(${boxH}px * var(--frame-scale, 1))`;
      }
      const badgeLeft = Math.max(2, Math.min(96, boxLeft));
      badge.style.insetInlineStart = `clamp(36px, ${badgeLeft}%, calc(100% - 36px))`;
      badge.style.insetBlockStart =
        boxTop <= 18
          ? `calc((18px - var(--frame-scroll-y, 0px)) * var(--frame-scale, 1) + 8px)`
          : `calc((${boxTop}px - var(--frame-scroll-y, 0px)) * var(--frame-scale, 1))`;
      badge.classList.add('pin-reanchored');
      continue;
    }
    const relX = comment.domAnchor?.relX ?? 0.5;
    const relY = comment.domAnchor?.relY ?? 0.5;
    const absX = r.left + r.width * relX;
    const absY = r.top + scrollY + r.height * relY;
    const livePinX = Math.max(2, Math.min(96, Math.round((absX / nativeW) * 1000) / 10));
    const liveNativeY = Math.max(0, Math.round(absY));
    const topCss = `calc((${liveNativeY}px - var(--frame-scroll-y, 0px)) * var(--frame-scale, 1))`;
    badge.style.insetInlineStart = `${livePinX}%`;
    badge.style.insetBlockStart = topCss;
    badge.classList.add('pin-reanchored');
    const region = box.querySelector(`.pin-region[data-focus-comment="${escapedCid}"]`);
    if (region) {
      const boxLeft = Math.max(0, Math.min(96, Math.round((r.left / nativeW) * 1000) / 10));
      const boxW = Math.max(2, Math.min(100 - boxLeft, Math.round((r.width / nativeW) * 1000) / 10));
      const boxTop = Math.max(0, Math.round(r.top + scrollY));
      const boxH = Math.max(16, Math.round(r.height));
      region.style.insetInlineStart = `${boxLeft}%`;
      region.style.insetBlockStart = `calc((${boxTop}px - var(--frame-scroll-y, 0px)) * var(--frame-scale, 1))`;
      region.style.inlineSize = `${boxW}%`;
      region.style.blockSize = `calc(${boxH}px * var(--frame-scale, 1))`;
    }
  }
}
