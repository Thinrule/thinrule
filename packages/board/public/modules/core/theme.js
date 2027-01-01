import { syncHardwareAudioTheme } from '../../hardware-audio.js';
import { syncHardwareFonts } from '../../hardware-fonts.js';
import { CHROME_KEY, THEME_KEY, HW_SKIN_KEY, HW_ACCENT_KEY, preferences } from './state.js';
import { BOARD_SKIN_IDS, FREE_ALLOWED_SKIN_IDS, normalizeTheme, getSkinChromeKey, resolveChromeForTheme } from './skins.js';
import { state } from './store.js';
import { $, getIframeTargetOrigin } from './dom.js';
import { getScreen, getActivePreset } from '../navigation/screens.js';
import { actions } from './actions.js';

let hwSkinSwapSeq = 0;

export function applyHardwareSkin(skinId, accentId = null, opts = {}) {
  const persist = opts?.persist !== false;
  let clean = BOARD_SKIN_IDS.has(skinId) ? skinId : (state.boardEdition === 'free' ? 'glass-final' : 'base');
  if (state.boardEdition === 'free' && !FREE_ALLOWED_SKIN_IDS.has(clean)) {
    clean = 'glass-final';
  }
  if (state.boardEdition === 'free' && clean === 'glass-final' && state.chrome !== 'light') {
    state.chrome = 'light';
    document.documentElement.dataset.chrome = 'light';
    if (persist) {
      try {
        preferences.setItem(getSkinChromeKey(state.theme), 'light');
        preferences.setItem(CHROME_KEY, 'light');
      } catch {
        // ignore storage errors
      }
    }
  }
  const nextAccent = accentId === 'cyan' || accentId === 'orange' ? accentId : state.hwAccent || 'orange';
  state.hwSkin = clean;
  state.hwAccent = nextAccent;
  document.documentElement.dataset.hwSkinPending = clean;

  const commitAttrs = () => {
    document.documentElement.dataset.hwSkin = clean;
    delete document.documentElement.dataset.hwSkinPending;
    document.documentElement.dataset.hwTheme = clean === 'base' ? 'base' : clean.replace(/-final$/, '');
    document.documentElement.dataset.hwAccent = nextAccent;
    syncHardwareAudioTheme();
    syncHardwareFonts();
  };

  if (persist) {
    try {
      preferences.setItem(HW_SKIN_KEY, clean);
      preferences.setItem(HW_ACCENT_KEY, nextAccent);
    } catch {
      // ignore
    }
  }

  // Returning to an already loaded skin also cancels a pending stylesheet.
  const swapToken = ++hwSkinSwapSeq;
  const existingLink = document.getElementById('board-hw-skin-css');
  const existingPolish = document.getElementById('board-hw-polish-css');

  if (clean === 'base') {
    commitAttrs();
    if (existingLink) existingLink.remove();
    if (existingPolish) existingPolish.remove();
    return;
  }

  const assetVer = String(document.documentElement.dataset.assetVer || '').trim();
  const verQuery = assetVer ? `?v=${encodeURIComponent(assetVer)}` : '';
  const targetHref = `./themes/${clean}.css${verQuery}`;
  if (existingLink && existingLink.getAttribute('href') === targetHref) {
    commitAttrs();
    return;
  }

  const nextLink = document.createElement('link');
  nextLink.rel = 'stylesheet';
  nextLink.href = targetHref;

  const ensurePolishAfter = (refNode) => {
    let polish = document.getElementById('board-hw-polish-css');
    if (!polish) {
      polish = document.createElement('link');
      polish.id = 'board-hw-polish-css';
      polish.rel = 'stylesheet';
      polish.href = `./themes/hw-polish.css${verQuery}`;
    }
    if (refNode && refNode.parentNode) {
      refNode.parentNode.insertBefore(polish, refNode.nextSibling);
    } else {
      document.head.appendChild(polish);
    }
  };

  let finalized = false;
  const finalizeSwap = () => {
    if (finalized) return;
    finalized = true;
    if (swapToken !== hwSkinSwapSeq) {
      nextLink.remove();
      return;
    }
    const prev = document.getElementById('board-hw-skin-css');
    if (prev && prev !== nextLink) prev.remove();
    nextLink.id = 'board-hw-skin-css';
    ensurePolishAfter(nextLink);
    commitAttrs();
    if (typeof actions.renderTopbar === 'function') actions.renderTopbar();
  };
  nextLink.onload = finalizeSwap;
  nextLink.onerror = finalizeSwap;
  setTimeout(finalizeSwap, 320);
  document.head.appendChild(nextLink);
}

export function applyBoardThemeAndChrome(nextTheme, explicitChrome = null) {
  const cleanTheme = normalizeTheme(nextTheme);
  const nextChrome =
    explicitChrome === 'dark' || explicitChrome === 'light' ? explicitChrome : resolveChromeForTheme(cleanTheme);
  state.theme = cleanTheme;
  state.chrome = nextChrome;
  document.documentElement.dataset.theme = cleanTheme;
  document.documentElement.dataset.chrome = nextChrome;
  try {
    preferences.setItem(THEME_KEY, cleanTheme);
  } catch {
    // ignore storage errors
  }
}

export function resolveEffectivePreviewTheme(sc = null, activePreset = null) {
  if (state.previewTheme === 'light' || state.previewTheme === 'dark') return state.previewTheme;
  if (activePreset && activePreset.demo === 'dark') return 'dark';
  return state.chrome === 'light' ? 'light' : 'dark';
}

export function applyPreviewThemeToFrame(iframe, theme) {
  if (!iframe || !iframe.contentWindow || (theme !== 'dark' && theme !== 'light')) return;
  const isExplicitMode = state.previewTheme === 'light' || state.previewTheme === 'dark';
  if (!isExplicitMode && theme === 'light') {
    try {
      const probeDoc = iframe.contentDocument;
      if (
        probeDoc?.documentElement?.classList?.contains('dark') ||
        probeDoc?.documentElement?.dataset?.theme === 'dark' ||
        probeDoc?.body?.classList?.contains('dark')
      ) {
        /* Preserve native dark-only apps when Sync mode is active */
        return;
      }
    } catch {
      // cross-origin iframe relies on bridge-client.js postMessage
    }
  }
  const targetOrigin = getIframeTargetOrigin(iframe);
  try {
    window.dispatchEvent(new CustomEvent('thinrule:preview-theme', {
      detail: { iframe, theme, projectId: state.projectId },
    }));
  } catch {}
  try {
    iframe.contentWindow.postMessage({ type: 'thinrule:set-theme', theme }, targetOrigin);
  } catch {
    // ignore cross-origin postMessage errors
  }
  try {
    const doc = iframe.contentDocument;
    if (doc && doc.documentElement) {
      doc.documentElement.dataset.theme = theme;
    }
  } catch {
    // cross-origin iframe relies on bridge-client.js postMessage
  }
}

export function applyPreviewThemeToIframes() {
  if (state.level !== 'inbox') return;
  const sc = getScreen(state.activeScreenId);
  const activePreset = getActivePreset(sc);
  const effectiveTheme = resolveEffectivePreviewTheme(sc, activePreset);
  const mainFrame = $('live-iframe');
  if (mainFrame) applyPreviewThemeToFrame(mainFrame, effectiveTheme);
  document.querySelectorAll('.compare-twoup-iframe, .compare-before-iframe').forEach((fr) => {
    applyPreviewThemeToFrame(fr, effectiveTheme);
  });
}
