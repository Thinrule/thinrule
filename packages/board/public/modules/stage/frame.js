import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { appendCacheBust, buildAppPreviewUrl, buildLiveUrlForVariant, getStorybookBasePrefix } from '../navigation/preview.js';
import { applyAppRouteToUrl } from '../navigation/routes.js';
import { frameSession } from './lifecycle.js';

export function renderStageFrame({
  activePreset, storyId, sc, hasAppPreview, activeLiveSource, isSwipeCompareActive,
  activeVariantPair, screenVariants, effectiveStage,
}) {
  const sbAssetPrefix = getStorybookBasePrefix();
  const effectiveStoryId = activePreset?.storyId || storyId;
  const sbArgsQuery = (() => {
    const rawArgs = activePreset?.args;
    if (!rawArgs) return '';
    if (typeof rawArgs === 'string') return `&args=${encodeURIComponent(rawArgs)}`;
    if (typeof rawArgs === 'object') {
      const pairs = Object.entries(rawArgs).map(([k, v]) => `${k}:${v}`).join(';');
      return pairs ? `&args=${encodeURIComponent(pairs)}` : '';
    }
    return '';
  })();
  const sbDirectUrl = effectiveStoryId
    ? `${sbAssetPrefix}/iframe.html?id=${encodeURIComponent(effectiveStoryId)}&viewMode=story${sbArgsQuery}`
    : '';
  const presetBaseUrl = activePreset?.url || sc.liveAppUrl;
  const rawAppUrl =
    state.pendingIframeRoute && hasAppPreview ? applyAppRouteToUrl(presetBaseUrl, state.pendingIframeRoute) : presetBaseUrl;
  const effectiveDemo = activePreset?.demo || state.demoMode || 'populated';
  const appDirectUrl = hasAppPreview ? buildAppPreviewUrl(rawAppUrl, effectiveDemo) : '';
  const rawLiveUrl = activeLiveSource === 'app' && hasAppPreview ? appDirectUrl : sbDirectUrl;
  const stageVariantTarget =
    isSwipeCompareActive && activeVariantPair
      ? screenVariants.find((v) => v.refId === activeVariantPair.rightId)
      : state.activeDynamicVariantRef
        ? screenVariants.find((v) => v.refId === state.activeDynamicVariantRef)
        : null;
  const stageVariantUrl = stageVariantTarget
    ? buildLiveUrlForVariant(stageVariantTarget, sc, activePreset?.id || state.activePresetId)
    : '';
  const liveUrl = stageVariantUrl || appendCacheBust(rawLiveUrl, state.iframeCacheBust);
  const projDisplayTitle = state.projectMeta?.title || 'Thinrule';
  const loaderLabel =
    activeLiveSource === 'app'
      ? `Loading ${projDisplayTitle}...`
      : 'Loading Storybook preview...';
  const activeShotUrl = activePreset?.shotUrl || sc.shotUrl;
  const stageBodyHtml =
    effectiveStage === 'live'
      ? `
      <div id="live-iframe-loader" class="live-iframe-loader" role="status" aria-live="polite">
        <div class="live-loader-spinner" aria-hidden="true"></div>
        <div class="live-loader-text">${loaderLabel}</div>
      </div>
      <iframe id="live-iframe" name="live-frame-${esc(sc.id)}-${++frameSession.iframeMountSeq}" class="live-iframe" src="${esc(liveUrl)}" data-story-url="${esc(liveUrl)}" title="${esc(sc.title)}"></iframe>`
      : effectiveStage === 'shots'
        ? `<div class="shot-stage"><img src="${esc(activeShotUrl)}" loading="eager" decoding="async" alt="${esc(sc.title)}" class="screen-shot-img stage-shot-img" /></div>`
        : `
      <div class="fallback-stage">
        <div class="fallback-card">
          <div class="mono" style="margin-block-end:6px;">${esc(sc.route || sc.id)}</div>
          <h2 style="margin:0 0 8px;font-size:20px;">${esc(sc.title)}</h2>
          <p style="margin:0;color:var(--muted);">${esc(sc.summary || `${projDisplayTitle} screen.`)}</p>
        </div>
        <div class="fallback-card">
          <div class="mono" style="margin-block-end:8px;">Linked components</div>
          <div class="dev-chips">
            ${(sc.dependencies?.uiComponents || []).map((c) => `<span class="dev-code">${esc(c)}</span>`).join('') || '<span class="mono">Connected at build time</span>'}
          </div>
        </div>
      </div>
    `;
  return stageBodyHtml;
}
