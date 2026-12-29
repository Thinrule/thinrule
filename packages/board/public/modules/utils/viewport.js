import { state } from '../core/store.js';
import { hasAppPreviewFor } from '../navigation/screens.js';

export const VIEWPORT_PRESETS = [
  { id: 'auto', label: 'Auto (Fill)', w: null, h: null, displayLabel: 'Fill', icon: 'monitor' },
  { id: 'mobile', label: 'Mobile', w: 390, h: 844, icon: 'smartphone' },
  { id: 'ipad', label: 'iPad', w: 768, h: 1024, icon: 'tablet' },
  { id: 'laptop', label: 'Laptop 14-16"', w: 1440, h: null, displayH: 900, icon: 'monitor' },
  { id: 'desktop27', label: '27" Full HD', w: 1920, h: 1080, icon: 'monitor' },
  { id: 'desktop27q', label: '27" QHD', w: 2560, h: 1440, icon: 'monitor' },
];

export function applyViewportSelection(rawPresetOrWidth, rawHeight = null) {
  const val = String(rawPresetOrWidth || '').trim().toLowerCase();
  if (!val || val === 'auto' || val === 'fill') {
    state.viewportPreset = 'auto';
    state.viewportW = null;
    state.viewportH = null;
    state.screenZoom = 'fit';
    return true;
  }
  const byId = VIEWPORT_PRESETS.find((vp) => vp.id === val);
  if (byId) {
    state.viewportPreset = byId.id;
    state.viewportW = byId.w;
    state.viewportH = byId.h;
    state.screenZoom = 'fit';
    return true;
  }
  const numW = Number(val);
  if (Number.isFinite(numW) && numW >= 320 && numW <= 3840) {
    const roundedW = Math.round(numW);
    const numH = rawHeight !== null && Number.isFinite(Number(rawHeight)) ? Math.round(Number(rawHeight)) : null;
    const matched = VIEWPORT_PRESETS.find((vp) => vp.w === roundedW && (vp.h === null || numH === null || vp.h === numH));
    state.viewportPreset = matched ? matched.id : 'custom';
    state.viewportW = roundedW;
    state.viewportH = numH;
    state.screenZoom = 'fit';
    return true;
  }
  return false;
}

export function parseViewportParam(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'auto' || s === 'fill') return { preset: 'auto', w: null, h: null };
  const byId = VIEWPORT_PRESETS.find((vp) => vp.id === s);
  if (byId) return { preset: byId.id, w: byId.w, h: byId.h };
  const m = s.match(/^(\d{3,4})(?:[x×](\d{3,4}))?$/i);
  if (!m) return null;
  const w = Number(m[1]);
  const h = m[2] ? Number(m[2]) : null;
  if (w < 320 || w > 3840) return null;
  if (h !== null && (h < 240 || h > 3840)) return null;
  const matched = VIEWPORT_PRESETS.find((vp) => vp.w === w && (vp.h === null || h === null || vp.h === h));
  return { preset: matched ? matched.id : 'custom', w, h };
}

export function applyViewportFromUrlParams(params) {
  if (!params || typeof params.get !== 'function') return false;
  const raw = params.get('viewport') || params.get('vp') || '';
  const parsed = parseViewportParam(raw);
  if (!parsed) return false;
  if (parsed.preset === 'auto') return applyViewportSelection('auto');
  return applyViewportSelection(parsed.w ?? parsed.preset, parsed.h);
}

export function restoreCommentViewport(c, urlParams = null) {
  if (urlParams && applyViewportFromUrlParams(urlParams)) return true;
  if (!c) return false;
  const savedW = Number(c.viewportW ?? c.viewport?.width ?? c.viewport?.w ?? 0);
  const savedH = c.viewportH ?? c.viewport?.height ?? c.viewport?.h ?? null;
  const savedPreset = String(c.viewportPreset || c.viewport?.preset || '').trim().toLowerCase();
  if (Number.isFinite(savedW) && savedW >= 320 && savedW <= 3840) {
    return applyViewportSelection(savedW, savedH);
  }
  if (savedPreset && savedPreset !== 'auto') {
    return applyViewportSelection(savedPreset, savedH);
  }
  return false;
}

export function formatViewportQueryValue(vpOrComment) {
  const src = vpOrComment || state;
  const preset = String(src?.viewportPreset || src?.viewport?.preset || '').trim().toLowerCase();
  const w = Number(src?.viewportW ?? src?.viewport?.width ?? src?.viewport?.w ?? 0);
  const h = Number(src?.viewportH ?? src?.viewport?.height ?? src?.viewport?.h ?? 0);
  if (preset && preset !== 'auto' && preset !== 'custom' && VIEWPORT_PRESETS.some((p) => p.id === preset)) {
    const def = VIEWPORT_PRESETS.find((p) => p.id === preset);
    if (!w || (def.w === w && (!h || !def.h || def.h === h))) return preset;
  }
  if (Number.isFinite(w) && w >= 320 && w <= 3840) {
    return Number.isFinite(h) && h >= 240 && h <= 3840 ? `${Math.round(w)}x${Math.round(h)}` : String(Math.round(w));
  }
  return '';
}

export function captureStageViewportSnapshot() {
  const iframe = typeof document !== 'undefined' ? document.getElementById('live-iframe') : null;
  const box = typeof document !== 'undefined' ? document.getElementById('live-frame-box') : null;
  let w = 0;
  let h = 0;
  try {
    if (iframe?.contentWindow?.innerWidth >= 320) w = Math.round(iframe.contentWindow.innerWidth);
    if (iframe?.contentWindow?.innerHeight >= 240) h = Math.round(iframe.contentWindow.innerHeight);
  } catch {
    // cross-origin iframe
  }
  if (!w) w = Math.round(Number(box?.dataset?.nativeW || state.viewportW || iframe?.offsetWidth || 0));
  if (!h) h = Math.round(Number(box?.dataset?.nativeH || state.viewportH || iframe?.offsetHeight || 0));
  const preset = String(state.viewportPreset || '').trim().toLowerCase();
  const viewportW = w >= 320 && w <= 3840 ? w : null;
  const viewportH = h >= 240 && h <= 3840 ? h : null;
  const viewportPreset = preset && preset !== 'auto' ? preset : '';
  const viewport =
    viewportW || viewportH || viewportPreset
      ? {
          ...(viewportW ? { width: viewportW } : {}),
          ...(viewportH ? { height: viewportH } : {}),
          ...(viewportPreset ? { preset: viewportPreset } : {}),
        }
      : null;
  return { viewport, viewportW, viewportH, viewportPreset: viewportPreset || null };
}

export function computeTwoUpFrameLayout(wrapW, wrapH, vpW, vpH) {
  const rawW = Number(vpW || 0);
  const nativeW = Number.isFinite(rawW) && rawW >= 320 && rawW <= 3840 ? Math.round(rawW) : 1440;
  const rawH = Number(vpH || 0);
  const hasExplicitH = Number.isFinite(rawH) && rawH >= 320 && rawH <= 2400;
  const scale = hasExplicitH
    ? Math.min(1, wrapW / nativeW, wrapH / rawH)
    : Math.min(1, wrapW / nativeW);
  const nativeH = hasExplicitH
    ? Math.round(rawH)
    : Math.max(600, Math.ceil(wrapH / Math.max(0.15, scale)));
  const scaledW = Math.round(nativeW * scale);
  const offsetLeft = Math.max(0, Math.floor((wrapW - scaledW) / 2));
  return { nativeW, nativeH, scale, offsetLeft, isNarrow: nativeW <= 560 };
}

export function isMobileViewport() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(max-width: 900px)').matches
    : false;
}

export function getScrollBehavior(preferred = 'smooth') {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'auto';
  }
  return preferred;
}

export function isDesktop1440Screen(sc, effectiveStage, activeLiveSource) {
  if (effectiveStage !== 'live' || !sc) return false;
  if (activeLiveSource === 'app' && hasAppPreviewFor(sc)) return true;
  if (activeLiveSource === 'storybook') return true;
  return false;
}

export function resolveCompareShotLogicalViewport(compareOverlay) {
  if (!compareOverlay || compareOverlay.querySelector('.compare-before-iframe')) return null;
  const img =
    (compareOverlay.classList.contains('is-paired-hd')
      ? compareOverlay.querySelector('.compare-after-img') || compareOverlay.querySelector('.compare-before-img')
      : compareOverlay.querySelector('.compare-before-img')) || null;
  const natW = Number(img?.naturalWidth || 0);
  const natH = Number(img?.naturalHeight || 0);
  if (natW <= 0 || natH <= 0) return null;
  let logicalW = natW;
  if (natW > 1920) {
    logicalW = Math.round(natW / 2);
  } else if (natW >= 740 && natW <= 860 && natH / natW > 1.75) {
    logicalW = Math.round(natW / 2);
  }
  const w = Math.max(320, Math.min(2560, logicalW));
  const h = Math.max(360, Math.min(1600, Math.round(w * (natH / natW))));
  return { w, h };
}
