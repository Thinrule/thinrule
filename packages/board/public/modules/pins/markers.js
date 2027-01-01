import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { isCommentVisibleOnCurrentStage } from '../navigation/activate-view.js';
import { findScreenForAppRoute } from '../navigation/deep-links.js';
import { isAllReviewScope } from '../navigation/history.js';
import { getCurrentLiveAppRoute } from '../navigation/live-route.js';
import { getExpectedAppRoute } from '../navigation/preview.js';
import { getCommentDisplayTitle } from '../utils/comments.js';
import { commentStatusLabel, getCommentPinLabel, getCommentStatus, getCommentUid } from '../utils/status.js';

export function renderPinMarkers({ archiveComments, liveComments, sc, effectiveStage, activeLiveSource, isDesktop1440 }) {
  const showPins = state.cursorMode === 'comment' || state.cursorMode === 'edit_text' || state.showPinsInInteract;
  const stageComments = state.drawerTab === 'archive' ? archiveComments : liveComments;
  const visibleStageComments = stageComments.filter((c) =>
    isCommentVisibleOnCurrentStage(c, sc, effectiveStage, activeLiveSource)
  );
  const expectedAppRoute = getExpectedAppRoute(sc);
  const currentLiveAppRoute =
    effectiveStage === 'live' && activeLiveSource === 'app' ? getCurrentLiveAppRoute(sc) : '';
  const liveRouteOwner = currentLiveAppRoute ? findScreenForAppRoute(currentLiveAppRoute, null) : null;
  const hasRouteDrift = Boolean(
    !state.compareMode &&
      !state.devCompareMode &&
      !state.activeDynamicVariantRef &&
      effectiveStage === 'live' &&
      activeLiveSource === 'app' &&
      expectedAppRoute &&
      currentLiveAppRoute &&
      currentLiveAppRoute !== expectedAppRoute &&
      liveRouteOwner?.id !== sc.id
  );

  const isAllScope = isAllReviewScope();
  const visualActiveCommentId =
    isAllScope
      ? state.expandedAllCommentId && state.activeCommentId === state.expandedAllCommentId
        ? state.expandedAllCommentId
        : null
      : state.activeCommentId;
  const hasVisualActivePin = Boolean(
    visualActiveCommentId && visibleStageComments.some((c) => c.id === visualActiveCommentId)
  );

  const pinsHtml = showPins
    ? visibleStageComments
        .map((c) => {
          const isOwner = c.role === 'owner';
          const isActive = Boolean(visualActiveCommentId && visualActiveCommentId === c.id);
          const isHighlighted = state.highlightedCommentId === c.id;
          const st = getCommentStatus(c);
          const isRes = st === 'resolved';
          const useNativeY =
            isDesktop1440 && c.nativeY !== undefined && c.nativeY !== null && Number.isFinite(Number(c.nativeY));
          const resolvedNativeY = useNativeY
            ? Number(c.nativeY)
            : isDesktop1440
              ? Math.round((Number(c.pinY || 0) / 100) * 900)
              : null;
          const topCss =
            resolvedNativeY !== null
              ? `calc((${resolvedNativeY}px - var(--frame-scroll-y, 0px)) * var(--frame-scale, 1))`
              : `${c.pinY}%`;
          const hasNativeBoxH = useNativeY && Number(c.nativeH || 0) >= 12;
          const heightCss = hasNativeBoxH
            ? `calc(${Number(c.nativeH)}px * var(--frame-scale, 1))`
            : isDesktop1440 && Number(c.pinH || 0) > 1.5
              ? `calc(${Math.round((Number(c.pinH) / 100) * 900)}px * var(--frame-scale, 1))`
              : `${c.pinH}%`;
          const hasBox = Number(c.pinW || 0) > 1.5 && (hasNativeBoxH || Number(c.pinH || 0) > 1.5);
          const isLargeRegion = hasBox && Number(c.pinW || 0) * Number(c.pinH || 0) >= 2500;
          const badgeLeftCss = `clamp(36px, ${Number(c.pinX || 0)}%, calc(100% - 36px))`;
          const badgeTopCss =
            resolvedNativeY !== null
              ? resolvedNativeY <= 18
                ? `calc((18px - var(--frame-scroll-y, 0px)) * var(--frame-scale, 1) + 8px)`
                : `calc((${resolvedNativeY}px - var(--frame-scroll-y, 0px)) * var(--frame-scale, 1))`
              : `clamp(18px, ${Number(c.pinY || 0)}%, calc(100% - 18px))`;
          return `
            ${
              hasBox
                ? `<div class="pin-region ${isOwner ? 'owner' : 'team'} cmt-st-${esc(st)} ${isLargeRegion ? 'is-large-region' : ''} ${isActive ? 'active' : ''} ${isHighlighted ? 'is-deeplink-highlight' : ''} ${isRes ? 'resolved' : ''}"
                    data-status="${esc(st)}"
                    style="inset-inline-start:${c.pinX}%;inset-block-start:${topCss};inline-size:${c.pinW}%;block-size:${heightCss};"
                    data-focus-comment="${esc(c.id)}">
                    <span class="pin-resize-handle nw" data-resize-comment="${esc(c.id)}" data-resize-corner="nw" title="Resize region"></span>
                    <span class="pin-resize-handle ne" data-resize-comment="${esc(c.id)}" data-resize-corner="ne" title="Resize region"></span>
                    <span class="pin-resize-handle sw" data-resize-comment="${esc(c.id)}" data-resize-corner="sw" title="Resize region"></span>
                    <span class="pin-resize-handle se" data-resize-comment="${esc(c.id)}" data-resize-corner="se" title="Resize region"></span>
                  </div>`
                : ''
            }
            <button type="button"
              class="pin-badge ${isOwner ? 'owner' : 'team'} ${c.textEdit ? 'is-text-edit' : ''} cmt-st-${esc(st)} ${isActive ? 'active' : ''} ${isHighlighted ? 'is-deeplink-highlight' : ''} ${isRes ? 'resolved' : ''}"
              data-status="${esc(st)}"
              style="inset-inline-start:${badgeLeftCss};inset-block-start:${badgeTopCss};"
              data-focus-comment="${esc(c.id)}"
              data-tip="${esc(getCommentUid(c))} · ${esc(commentStatusLabel(st))}||${esc(getCommentDisplayTitle(c).text)}||Click to focus thread."
            >${esc(getCommentPinLabel(c))}</button>
          `;
        })
        .join('')
    : '';
  return {
    showPins, visibleStageComments, stageComments, expectedAppRoute, isAllScope,
    visualActiveCommentId, hasRouteDrift, currentLiveAppRoute, hasVisualActivePin,
    pinsHtml,
  };
}
