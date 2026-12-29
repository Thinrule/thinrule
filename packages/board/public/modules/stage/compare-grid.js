import { buildDevUrlForScreen, sanitizeDevPreviewUrl } from '../../dev-parity.js';
import { $, esc, getIframeTargetOrigin } from '../core/dom.js';
import { state } from '../core/store.js';
import { findScreenForAppRoute } from '../navigation/deep-links.js';
import { applyLiveRouteToUrl, buildLiveUrlForScreen, buildLiveUrlForVariant } from '../navigation/preview.js';
import { getEffectiveVariantGroup } from '../navigation/variants.js';
import { icon } from '../utils/icons.js';
import { frameSession } from './lifecycle.js';
import { isVariantPicked } from './variants.js';

export function renderComparisonGrid({ isTwoUpActive, isDevCompareActive, sc, activePreset, screenVariants, activeVariantPair }) {
  const twoUpGridHtml = isTwoUpActive
    ? isDevCompareActive
      ? (() => {
          const baseEtalonUrl = buildLiveUrlForScreen(sc, activePreset?.id || state.activePresetId);
          const liveRouteForSc =
            state.currentIframeRoute && findScreenForAppRoute(state.currentIframeRoute, null)?.id === sc.id
              ? state.currentIframeRoute
              : '';
          const etalonAllowedOrigins = [
            typeof window !== 'undefined' ? window.location?.origin : '',
            state.projectMeta?.proxyOrigin || '',
            state.proxyOrigin || '',
            getIframeTargetOrigin($('live-iframe')),
            getIframeTargetOrigin($('compare-twoup-grid')?.querySelector('.compare-twoup-iframe[data-twoup-side="left"]')),
          ].filter(Boolean);
          const etalonUrl = sanitizeDevPreviewUrl(
            liveRouteForSc ? applyLiveRouteToUrl(baseEtalonUrl, liveRouteForSc) : baseEtalonUrl,
            etalonAllowedOrigins
          );
          const devTarget = state.devParity?.devTarget || {};
          const devDataMode = devTarget.dataMode || 'golden_seed';
          const devUrl = buildDevUrlForScreen(
            sc,
            activePreset?.id || state.activePresetId,
            devDataMode,
            liveRouteForSc,
            devTarget.baseUrl || ''
          );
          const devLabel = devTarget.label || 'Live Dev';
          const devCommitTag = devTarget.commit ? `@${devTarget.commit}` : '';
          const devDataTag =
            devDataMode === 'golden_seed'
              ? 'Golden 1:1'
              : devDataMode === 'live_dev_db'
                ? 'Live DB'
                : 'Mock';
          const diffSum = state.devParityScanScreenId === sc.id ? state.devParityDiff?.summary : null;
          const panes = [
            {
              side: 'left',
              key: 'Design',
              title: 'Design Reference',
              badge: 'Standard',
              badgeClass: 'is-design',
              url: etalonUrl,
              extraRight: `<span class="mono dev-pane-route">${esc(sc.route || '/')}</span>`,
            },
            {
              side: 'right',
              key: 'Dev',
              title: `${devLabel}${devCommitTag}`,
              badge: devDataTag,
              badgeClass: devDataMode === 'golden_seed' ? 'is-golden' : 'is-dev',
              url: devUrl,
              extraRight: `${diffSum ? `<span class="dev-pane-alarm-pill ${diffSum.alarms > 0 ? 'is-alarm' : 'is-ok'}">${diffSum.alarms > 0 ? `${diffSum.alarms} diff` : 'Parity OK'}</span>` : ''}<span class="mono dev-pane-route">${esc(sc.devRoute || sc.route || '/')}</span>`,
            },
          ];
          return `
            <div id="compare-twoup-grid" class="compare-twoup-grid is-dev-compare" data-dev-compare="1" data-left-url="${esc(etalonUrl)}" data-right-url="${esc(devUrl)}">
              ${panes
                .map(
                  (p) => `
                  <section class="compare-twoup-pane is-dev-pane-${p.side}" data-twoup-pane="${p.side}" aria-label="${esc(p.key)}: ${esc(p.title)}">
                    <div class="compare-twoup-head" data-twoup-head="${p.side}">
                      <div class="compare-twoup-head-left">
                        <span class="compare-twoup-key dev-pane-key-${p.side}">${esc(p.key)}</span>
                        <span class="compare-twoup-title" title="${esc(p.title)}">${esc(p.title)}</span>
                        <span class="dev-pane-badge ${p.badgeClass}">${esc(p.badge)}</span>
                      </div>
                      <div class="compare-twoup-head-right">${p.extraRight}</div>
                    </div>
                    <div class="compare-twoup-frame-wrap" data-twoup-wrap="${p.side}">
                      <div class="live-iframe-loader twoup-loader" data-twoup-loader="${p.side}" role="status" aria-live="polite">
                        <div class="live-loader-spinner" aria-hidden="true"></div>
                        <div class="live-loader-text">Loading ${esc(p.key)}...</div>
                      </div>
                      <iframe class="compare-twoup-iframe" name="twoup-${p.side}-${++frameSession.iframeMountSeq}" data-twoup-side="${p.side}" data-twoup-url="${esc(p.url)}" src="${esc(p.url)}" title="${esc(p.key)}: ${esc(p.title)}"></iframe>
                    </div>
                  </section>
                `
                )
                .join('')}
            </div>
          `;
        })()
      : (() => {
        const effVg = getEffectiveVariantGroup(sc);
        const leftV = screenVariants.find((v) => v.refId === activeVariantPair.leftId);
        const rightV = screenVariants.find((v) => v.refId === activeVariantPair.rightId);
        const leftSc = leftV?.screenId ? state.screens.find((s) => s.id === leftV.screenId) : sc;
        const rightSc = rightV?.screenId ? state.screens.find((s) => s.id === rightV.screenId) : sc;
        const leftUrl = buildLiveUrlForVariant(leftV, sc, activePreset?.id || state.activePresetId);
        const rightUrl = buildLiveUrlForVariant(rightV, sc, activePreset?.id || state.activePresetId);
        const panes = [
          { side: 'left', v: leftV, scObj: leftSc, url: leftUrl, fallbackKey: 'A', fallbackRef: activeVariantPair.leftId },
          { side: 'right', v: rightV, scObj: rightSc, url: rightUrl, fallbackKey: 'B', fallbackRef: activeVariantPair.rightId },
        ];
        return `
          <div id="compare-twoup-grid" class="compare-twoup-grid" data-left-url="${esc(leftUrl)}" data-right-url="${esc(rightUrl)}">
            ${panes
              .map(({ side, v, scObj, url, fallbackKey, fallbackRef }) => {
                const vKey = v?.key || fallbackKey;
                const vLabel = v?.label || scObj?.title || `Variant ${vKey}`;
                const vRef = v?.refId || fallbackRef || '';
                const vAccepted = isVariantPicked(effVg, v, vRef);
                return `
                  <section class="compare-twoup-pane ${v?.recommended ? 'is-recommended' : ''}" data-twoup-pane="${side}" aria-label="Variant ${esc(vKey)}: ${esc(vLabel)}">
                    <div class="compare-twoup-head" data-twoup-head="${side}">
                      <div class="compare-twoup-head-left">
                        <span class="compare-twoup-key">${esc(vKey)}</span>
                        <span class="compare-twoup-title" title="${esc(vLabel)}">${esc(vLabel)}</span>
                        ${v?.recommended ? '<span class="compare-twoup-rec">Recommended</span>' : ''}
                      </div>
                      <div class="compare-twoup-head-right">
                        <button type="button" class="compare-twoup-pick-btn ${vAccepted ? 'is-accepted' : ''}" data-approve-variant="${esc(vRef)}" data-tip="${vAccepted ? `Variant ${esc(vKey)} picked (click to clear)` : `Pick Variant ${esc(vKey)} as winner`}">
                          ${icon('check', 'ic-xs')}<span>${vAccepted ? `Picked ${esc(vKey)}` : `Pick ${esc(vKey)}`}</span>
                        </button>
                        <button type="button" class="compare-twoup-open-btn" data-select-variant="${esc(vRef)}" data-tip="Open Variant ${esc(vKey)} full view">
                          <span>Open full</span>${icon('external', 'ic-xs')}
                        </button>
                      </div>
                    </div>
                    <div class="compare-twoup-frame-wrap" data-twoup-wrap="${side}">
                      <div class="live-iframe-loader twoup-loader" data-twoup-loader="${side}" role="status" aria-live="polite">
                        <div class="live-loader-spinner" aria-hidden="true"></div>
                        <div class="live-loader-text">Loading Variant ${esc(vKey)}...</div>
                      </div>
                      <iframe class="compare-twoup-iframe" name="twoup-${side}-${++frameSession.iframeMountSeq}" data-twoup-side="${side}" data-twoup-url="${esc(url)}" src="${esc(url)}" title="Variant ${esc(vKey)}: ${esc(vLabel)}"></iframe>
                    </div>
                  </section>
                `;
              })
              .join('')}
          </div>
        `;
      })()
    : '';
  return twoUpGridHtml;
}
