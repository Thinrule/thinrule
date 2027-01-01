import { esc } from '../core/dom.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { buildLiveUrlForScreen, getStorybookBasePrefix } from '../navigation/preview.js';
import { getStoryId, hasAppPreviewFor, hasLiveCode } from '../navigation/screens.js';

function renderMiniPreview(sc) {
  const hasStory = Boolean(state.storybookAvailable && getStoryId(sc));
  if (hasStory || isStorybookChapterId(sc?.chapterId)) {
    const rawTitle = String(sc?.title || sc?.id || 'Component');
    const sepIdx = rawTitle.indexOf('·');
    const compPath = sepIdx > 0 ? rawTitle.slice(0, sepIdx).trim() : rawTitle;
    const storyName = sepIdx > 0 ? rawTitle.slice(sepIdx + 1).trim() : 'Default';
    const tierPart = compPath.includes('/') ? compPath.split('/')[0] : 'UI Kit';
    const compShort = compPath.includes('/') ? compPath.split('/').slice(1).join(' / ') : compPath;
    return `
      <div class="sb-map-placeholder">
        <span class="sb-map-ph-tier">${esc(tierPart)}</span>
        <strong class="sb-map-ph-name">${esc(compShort)}</strong>
        <span class="sb-map-ph-story">${esc(storyName)}</span>
      </div>
    `;
  }
  const dtos = (sc.dependencies?.backendDtos || []).slice(0, 2);
  const brandLabel = state.projectMeta?.title || 'Product';
  return `
    <div class="mini-paper">
      <div class="mini-nav">
        <div class="mini-nav-brand">${esc(brandLabel)}</div>
        <div class="mini-nav-pill ${String(sc.route || '').includes('overview') ? 'active' : ''}"></div>
        <div class="mini-nav-pill ${String(sc.route || '').includes('billing') ? 'active' : ''}"></div>
        <div class="mini-nav-pill ${String(sc.route || '').includes('settings') ? 'active' : ''}"></div>
        <div class="mini-nav-pill ${String(sc.route || '').includes('developers') ? 'active' : ''}"></div>
      </div>
      <div class="mini-body">
        <div class="mini-head">${esc(sc.title)}</div>
        <div class="mini-sub">${esc(sc.summary || 'Product screen')}</div>
        <div class="mini-table">
          <div class="mini-row"><span>${esc(sc.route || sc.sliceId || 'Screen')}</span><span>${hasLiveCode(sc) ? 'Live App' : 'Preview'}</span></div>
          <div class="mini-row"><span>${esc(dtos[0] || sc.sliceId || 'Screen')}</span><span>${esc(sc.version || 'V1')}</span></div>
        </div>
      </div>
    </div>
  `;
}

export function renderCardThumb(sc) {
  if (sc.shotUrl) {
    return `
      <img src="${esc(sc.shotUrl)}" loading="eager" decoding="async" alt="${esc(sc.title)}" class="screen-shot-img map-shot-img" onerror="this.classList.add('hidden');if(this.nextElementSibling)this.nextElementSibling.classList.remove('hidden');" />
      <div class="shot-fallback hidden">${renderMiniPreview(sc)}</div>
    `;
  }
  const storyId = getStoryId(sc);
  if (storyId && state.storybookAvailable) {
    const sbUrl = `${getStorybookBasePrefix()}/iframe.html?id=${encodeURIComponent(storyId)}&viewMode=story`;
    return `
      <div class="sb-live-thumb-slot" data-sb-live-url="${esc(sbUrl)}" data-sb-title="${esc(sc.title || storyId)}">
        ${renderMiniPreview(sc)}
      </div>
    `;
  }
  if (hasAppPreviewFor(sc) && sc.liveAppUrl) {
    const liveThumbUrl = buildLiveUrlForScreen(sc);
    if (liveThumbUrl) {
      return `
        <div class="map-live-thumb-slot" data-map-live-url="${esc(liveThumbUrl)}" data-map-live-title="${esc(sc.title || sc.id)}">
          ${renderMiniPreview(sc)}
        </div>
      `;
    }
  }
  return renderMiniPreview(sc);
}
