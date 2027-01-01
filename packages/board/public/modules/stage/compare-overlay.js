import { buildDevUrlForScreen } from '../../dev-parity.js';
import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { findScreenForAppRoute } from '../navigation/deep-links.js';
import { buildLiveUrlForVariant } from '../navigation/preview.js';
import { formatTime } from '../utils/format.js';
import { icon } from '../utils/icons.js';

export function renderCompareOverlays({
  isDevSwipeActive, comparePosClamped, isSwipeCompareActive, isDevCompareActive, sc,
  activePreset, compareKnobYClamped, isVariantCompareActive, screenVariants,
  activeVariantPair, activeCompareSource, compareSources,
}) {
  const devSwipeHeadHtml = isDevSwipeActive
    ? (() => {
        const devTarget = state.devParity?.devTarget || {};
        const devDataMode = devTarget.dataMode || 'golden_seed';
        const devLabel = devTarget.commit ? `${devTarget.repo || devTarget.label || 'Dev'}@${devTarget.commit}` : devTarget.label || 'Live Dev';
        const ruUi = String(state.locale || '').toLowerCase().startsWith('ru');
        return `
          <div id="dev-swipe-head" class="dev-swipe-head" role="region" aria-label="${ruUi ? 'Шапка шторки Эталон и Dev' : 'Design vs Dev swipe header'}">
            <div class="dev-swipe-side is-etalon">
              <span class="dev-pane-key-left">${ruUi ? 'Эталон' : 'Design'}</span>
              <span class="dev-swipe-side-label">${ruUi ? 'Дизайн-эталон' : 'Design Reference'}</span>
            </div>
            <div class="dev-swipe-mid" title="${ruUi ? 'Тяни шторку влево или вправо' : 'Drag curtain left or right'}">
              <span class="dev-swipe-pos mono" data-dev-swipe-pos>${Math.round(comparePosClamped)}%</span>
            </div>
            <div class="dev-swipe-side is-dev">
              <span class="dev-swipe-side-label">${esc(devLabel)}</span>
              <span class="dev-pane-badge ${devDataMode === 'golden_seed' ? 'is-golden' : 'is-dev'}">${devDataMode === 'golden_seed' ? 'Golden 1:1' : 'Mock'}</span>
              <span class="dev-pane-key-right">Dev</span>
              <button type="button" class="compare-close-btn dev-swipe-exit-btn" data-toggle-dev-compare="1" title="${ruUi ? 'Выйти из Эталон vs Dev (X / Esc)' : 'Exit Design vs Dev (X / Esc)'}" aria-label="${ruUi ? 'Выйти из Эталон vs Dev' : 'Exit Design vs Dev'}">&times;</button>
            </div>
          </div>
        `;
      })()
    : '';

  const compareOverlayHtml = isSwipeCompareActive
    ? isDevCompareActive
      ? (() => {
          const devTarget = state.devParity?.devTarget || {};
          const devDataMode = devTarget.dataMode || 'golden_seed';
          const liveRouteForSc =
            state.currentIframeRoute && findScreenForAppRoute(state.currentIframeRoute, null)?.id === sc.id
              ? state.currentIframeRoute
              : '';
          const devUrl = buildDevUrlForScreen(
            sc,
            activePreset?.id || state.activePresetId,
            devDataMode,
            liveRouteForSc,
            devTarget.baseUrl || ''
          );
          return `
            <div id="compare-stage-overlay" class="compare-stage-overlay is-variant-split is-dev-swipe" data-dev-compare="1" data-compare-url="${esc(devUrl)}" style="--compare-pos:${comparePosClamped}%;--compare-pos-num:${comparePosClamped};--compare-knob-y:${compareKnobYClamped}%;">
              <div class="compare-before-layer compare-before-live compare-right-reveal">
                <div class="compare-before-track">
                  <iframe class="compare-before-iframe" src="${esc(devUrl)}" title="Live Dev (${esc(devTarget.label || 'Dev')})"></iframe>
                </div>
              </div>
              <div class="compare-slider-line" data-compare-drag="1" role="slider" tabindex="0" aria-label="Design vs Dev comparison curtain" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(comparePosClamped)}"></div>
              <div class="compare-slider-knob" data-compare-knob="1" title="Drag horizontally to compare Design and Dev" aria-hidden="true">&#8596;</div>
            </div>
          `;
        })()
      : isVariantCompareActive
      ? (() => {
          const leftV = screenVariants.find((v) => v.refId === activeVariantPair.leftId);
          const rightV = screenVariants.find((v) => v.refId === activeVariantPair.rightId);
          const leftUrl = buildLiveUrlForVariant(leftV, sc, activePreset?.id || state.activePresetId);
          return `
            <div id="compare-stage-overlay" class="compare-stage-overlay is-variant-split" data-compare-url="${esc(leftUrl)}" style="--compare-pos:${comparePosClamped}%;--compare-pos-num:${comparePosClamped};--compare-knob-y:${compareKnobYClamped}%;">
              <div class="compare-before-layer compare-before-live">
                <iframe class="compare-before-iframe" src="${esc(leftUrl)}" title="Variant ${esc(leftV?.key || 'A')}"></iframe>
              </div>
              <div class="compare-slider-line" data-compare-drag="1" role="slider" tabindex="0" aria-label="Compare Variant ${esc(leftV?.key || 'A')} and Variant ${esc(rightV?.key || 'B')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(comparePosClamped)}"></div>
              <div class="compare-slider-knob" data-compare-knob="1" title="Drag horizontally to compare" aria-hidden="true">&#8596;</div>
            </div>
          `;
        })()
      : (() => {
          return `
      <div id="compare-stage-overlay" class="compare-stage-overlay ${state.compareDiffMode ? 'is-diff-mode' : ''}" style="--compare-pos:${comparePosClamped}%;--compare-knob-y:${compareKnobYClamped}%;">
        <div class="compare-before-layer">
          <img class="compare-before-img" src="${esc(activeCompareSource.url)}" alt="${esc(activeCompareSource.label)}" draggable="false" />
        </div>
        ${
          state.compareDiffMode
            ? ''
            : `<div class="compare-slider-line" data-compare-drag="1" role="slider" tabindex="0" aria-label="Compare Before and After" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(comparePosClamped)}"></div>
        <div class="compare-slider-knob" data-compare-knob="1" title="Drag horizontally to compare" aria-hidden="true">&#8596;</div>`
        }
      </div>
    `;
        })()
    : '';

  const snapshotCompareBarHtml =
    isSwipeCompareActive && !isVariantCompareActive && activeCompareSource
      ? (() => {
          const curIdx = Math.max(0, compareSources.findIndex((s) => s.id === activeCompareSource.id));
          const hasMultiple = compareSources.length > 1;
          const pickerHtml = state.comparePickerOpen
            ? `
              <div class="compare-source-picker is-stage-anchored" role="listbox" aria-label="Before snapshots">
                <div class="compare-picker-head">
                  <span class="compare-picker-title">Before snapshot</span>
                  <span class="compare-picker-meta">${compareSources.length} ${compareSources.length === 1 ? 'version' : 'versions'}</span>
                </div>
                <div class="compare-picker-list">
                  ${compareSources
                    .map((src) => {
                      const isCur = src.id === activeCompareSource.id;
                      return `
                        <div class="compare-picker-row ${isCur ? 'active' : ''}">
                          <button type="button" class="compare-picker-select" data-pick-compare-source="${esc(src.id)}" role="option" aria-selected="${isCur}">
                            <img class="compare-picker-thumb" src="${esc(src.url)}" alt="${esc(src.label)}" loading="lazy" />
                            <span class="compare-picker-info">
                              <span class="compare-picker-top">
                                <span class="compare-picker-uid">${esc(src.uid)}</span>
                                <span class="compare-picker-status">${esc(src.statusLabel)}</span>
                                ${src.updatedAt ? `<span class="compare-picker-time">${esc(formatTime(src.updatedAt))}</span>` : ''}
                              </span>
                              <span class="compare-picker-desc">${esc(src.title || src.label)}</span>
                            </span>
                          </button>
                          ${src.commentId ? `<button type="button" class="compare-picker-jump" data-open-compare-thread="${esc(src.commentId)}" title="Open thread ${esc(src.uid)}">&#8599;</button>` : ''}
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `
            : '';
          return `
            <div class="popover-anchor stage-snapshot-compare">
              ${pickerHtml}
              <button type="button" class="seg-btn ${state.comparePickerOpen ? 'active' : ''}" data-toggle-compare-picker="1" title="Pick Before snapshot">
                <span>Before: ${esc(activeCompareSource.shortTitle || activeCompareSource.pillLabel)}${hasMultiple ? ` (${curIdx + 1}/${compareSources.length})` : ''}</span>
              </button>
              <button type="button" class="seg-btn ${state.compareDiffMode ? 'active' : ''}" data-toggle-compare-diff="1" aria-pressed="${state.compareDiffMode}" data-tip="Pixel diff overlay">
                ${icon('diff', 'ic-xs')}<span>Diff</span>
              </button>
              <button type="button" class="seg-btn" data-toggle-compare="snapshot" data-tip="Exit compare (Esc)">Exit</button>
            </div>
          `;
        })()
      : '';
  return { snapshotCompareBarHtml, devSwipeHeadHtml, compareOverlayHtml };
}
