import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { getCommentUid } from '../utils/status.js';
import { computeDraftTotalAffectedFallback, getTokenDraftCount } from '../utils/token-css.js';

export function renderStagePreview({
  effectiveStage, isCompareActive, isTwoUpActive, twoUpGridHtml, isDevSwipeActive,
  devSwipeHeadHtml, isDesktop1440, isSwipeCompareActive, frameWidthStyle, stageBodyHtml,
  compareOverlayHtml, hasVisualActivePin, pinsHtml, composerPreviewHtml, liveComments,
  isVariantCompareActive,
}) {
  return `        ${
          state.cursorMode === 'comment'
            ? `<div class="comment-mode-banner" role="status">
                <span class="comment-mode-dot" aria-hidden="true"></span>
                <span>Click or drag on the screen to leave a comment</span>
                <button type="button" class="btn btn-ghost" style="block-size:24px;padding:0 8px;font-size:12px;" data-cursor="interact">Done (V)</button>
              </div>`
            : ''
        }

        ${
          state.tokenLabEnabled && state.tokenStageMode === 'compare' && effectiveStage === 'live' && !isCompareActive
            ? (() => {
                const draftCnt = getTokenDraftCount();
                const affected = draftCnt > 0 ? Math.max(draftCnt, state.tokenDraftTotalAffected || computeDraftTotalAffectedFallback()) : 0;
                return `<div id="tr-draft-compare-bar" class="tr-draft-compare-bar" role="status">
                  <div class="tr-draft-compare-left">
                    <span id="tr-compare-pill-state" class="tr-compare-state-pill mono ${state.tokenComparePeekBase ? 'is-base' : ''}">${state.tokenComparePeekBase ? 'Showing: Base' : 'Showing: Draft'}</span>
                    <span id="tr-compare-pill-meta" class="mono tr-draft-compare-meta">${draftCnt > 0 ? `${draftCnt} ${draftCnt === 1 ? 'change' : 'changes'} · ${affected} ${affected === 1 ? 'node' : 'nodes'}` : 'No draft changes yet'}</span>
                  </div>
                  <div class="tr-draft-compare-right">
                    <button type="button" class="btn btn-ghost tr-compare-peek-btn" data-token-compare-toggle="1">
                      <kbd class="hk">Space</kbd><span>${state.tokenComparePeekBase ? 'Show Draft' : 'Peek Base'}</span>
                    </button>
                    <button type="button" class="btn btn-ghost tr-compare-exit-btn" data-token-stage-mode="draft">Exit</button>
                  </div>
                </div>`;
              })()
            : ''
        }

        ${
          state.stageAppCrash && effectiveStage === 'live' && !isTwoUpActive
            ? `<div id="stage-crash-banner" class="stage-crash-banner" role="alert">
                <div class="stage-crash-left">
                  <span class="stage-crash-badge">APP ERROR</span>
                  <div class="stage-crash-copy">
                    <strong>${esc(state.stageAppCrash.kind === 'vite_overlay' ? 'Vite error overlay detected inside preview' : state.stageAppCrash.kind === 'blank_screen' ? 'Preview rendered an empty white screen' : 'Runtime error detected inside preview')}</strong>
                    <div class="mono stage-crash-msg">${esc(state.stageAppCrash.message || 'Check browser console for details.')}</div>
                  </div>
                </div>
                <div class="stage-crash-actions">
                  <button type="button" class="btn btn-primary" data-copy-stage-crash="1">Copy error for agent</button>
                  <button type="button" class="btn btn-ghost" data-dismiss-stage-crash="1" aria-label="Dismiss">&times;</button>
                </div>
              </div>`
            : ''
        }

        <div id="stage-scroll" class="stage-scroll ${isTwoUpActive ? 'is-twoup' : ''}">
          ${
            isTwoUpActive
              ? twoUpGridHtml
              : `<div id="frame-stage-wrap" class="frame-stage-wrap ${isDevSwipeActive ? 'has-dev-swipe-head' : ''}">
                  ${devSwipeHeadHtml}
                  <div id="live-frame-box" class="live-frame-box ${isDesktop1440 ? 'is-desktop-1440' : ''} ${isSwipeCompareActive ? 'is-comparing' : ''} ${isDevSwipeActive ? 'is-dev-swipe-box' : ''}" data-desktop-1440="${isDesktop1440 ? '1' : '0'}" style="${frameWidthStyle}">
                    ${stageBodyHtml}
                    ${compareOverlayHtml}
                    <div id="live-overlay" class="live-overlay ${isSwipeCompareActive ? 'hidden' : ''} ${state.cursorMode === 'comment' ? 'mode-comment' : 'mode-interact'} ${hasVisualActivePin ? 'has-active-comment' : ''}">
                      ${pinsHtml}
                      ${composerPreviewHtml}
                      <div id="live-drag-rect" class="drag-rect hidden"></div>
                      <div id="live-hover-readout" class="live-hover-readout hidden"></div>
                    </div>
                    ${(() => {
                      if (!state.tokenLabEnabled || isCompareActive || effectiveStage !== 'live') return '';
                      const activeTokCmt = liveComments.find(
                        (c) => c.id === state.activeCommentId && c.tokenDiff && c.tokenDiff.verification
                      );
                      if (!activeTokCmt) return '';
                      const v = activeTokCmt.tokenDiff.verification;
                      const stageSealCls =
                        v.status === 'matched'
                          ? 'is-matched'
                          : v.status === 'not_measured'
                            ? 'is-not-measured'
                            : 'is-mismatch';
                      return `<div id="tr-stage-verify-seal" class="tr-stage-verify-seal ${stageSealCls} mono" role="status">
                        <span>${esc(getCommentUid(activeTokCmt))}</span>
                        <span aria-hidden="true">·</span>
                        <span>${esc(v.label || `${v.matched}/${v.total} matched`)}</span>
                      </div>`;
                    })()}
                  </div>
                  ${
                    effectiveStage === 'live'
                      ? `<div class="frame-resize-handle edge-w" data-frame-resize="w" title="Drag to resize width · Double-click fills width"></div>
                         <div class="frame-resize-handle edge-e" data-frame-resize="e" title="Drag to resize width · Double-click fills width"></div>
                         <div class="frame-resize-handle edge-s" data-frame-resize="s" title="Drag to resize height · Double-click fills height"></div>
                         <div class="frame-resize-handle corner-sw" data-frame-resize="sw" title="Drag to resize · Double-click fills width and height"></div>
                         <div class="frame-resize-handle corner-se" data-frame-resize="se" title="Drag to resize · Double-click fills width and height"></div>
                         <div id="frame-resize-badge" class="frame-resize-badge hidden" aria-live="polite"></div>`
                      : ''
                  }
                </div>`
          }
        </div>

        ${
          isCompareActive
            ? `<div class="compare-kbd-strip" role="note" aria-label="Compare keyboard shortcuts">
                ${
                  isVariantCompareActive
                    ? `<span class="ck-item"><kbd class="hk">A</kbd> Pick A</span>
                       <span class="ck-sep" aria-hidden="true">&middot;</span>
                       <span class="ck-item"><kbd class="hk">B</kbd> Pick B</span>
                       <span class="ck-sep" aria-hidden="true">&middot;</span>`
                    : ''
                }
                <span class="ck-item"><kbd class="hk">D</kbd> ${isVariantCompareActive ? (isTwoUpActive ? 'Swipe' : 'Side-by-side') : 'Diff'}</span>
                <span class="ck-sep" aria-hidden="true">&middot;</span>
                <span class="ck-item"><kbd class="hk">Y</kbd> Accept</span>
                <span class="ck-sep" aria-hidden="true">&middot;</span>
                <span class="ck-item"><kbd class="hk">R</kbd> Rework</span>
                <span class="ck-sep" aria-hidden="true">&middot;</span>
                <span class="ck-item"><kbd class="hk">J</kbd>/<kbd class="hk">K</kbd> Queue</span>
                <span class="ck-sep" aria-hidden="true">&middot;</span>
                <span class="ck-item"><kbd class="hk">Esc</kbd> Exit</span>
              </div>`
            : ''
        }`;
}
