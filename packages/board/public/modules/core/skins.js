import { CHROME_KEY, HW_SKIN_KEY, HW_ACCENT_KEY, DEFAULT_THEME, THEME_DEFAULT_CHROME, preferences } from './state.js';

export const BOARD_SKINS = Object.freeze([
  {
    id: 'base',
    name: 'Thinrule Minimalistic',
    tag: 'Default',
    note: 'Minimal neutral · Flat desk',
    radius: '9px',
    ctaRadius: '7px',
    font: 'sans',
    darkBg: '#1c1c1e',
    lightBg: '#f4f4f6',
    darkDesk: '#111112',
    lightDesk: '#e9eaee',
    darkCta: '#f3f4f6',
    darkCtaInk: '#111112',
    lightCta: '#18181b',
    lightCtaInk: '#ffffff',
    accent: '#6d8ee8',
  },
  {
    id: 'glass-final',
    name: 'Thinrule Glass',
    tag: 'New',
    note: 'Crystal refraction · Cool smoked glass',
    radius: '12px',
    ctaRadius: '8px',
    font: 'sans',
    darkBg: '#1a202b',
    lightBg: '#eef4fb',
    darkDesk: '#0a0a0c',
    lightDesk: '#eceef2',
    darkCta: '#f4f7fc',
    darkCtaInk: '#0a0a0c',
    lightCta: '#14171d',
    lightCtaInk: '#ffffff',
    accent: '#ff453a',
  },
  {
    id: 'bdsr-final',
    name: 'BDSR Ceramic',
    note: 'Terrazzo polymer · Orange key',
    radius: '11px',
    ctaRadius: '8px',
    font: 'sans',
    darkBg: '#23262c',
    lightBg: '#f6f5f1',
    darkDesk: '#14161a',
    lightDesk: '#ecebe7',
    darkCta: '#ec5b17',
    darkCtaInk: '#111215',
    lightCta: '#ec5b17',
    lightCtaInk: '#111215',
    accent: '#ec5b17',
  },
  {
    id: 'stealth-final',
    name: 'Stealth Console',
    note: 'Matte obsidian · Quiet grain',
    radius: '9px',
    ctaRadius: '7px',
    font: 'sans',
    darkBg: '#17191d',
    lightBg: '#eef0f4',
    darkDesk: '#101114',
    lightDesk: '#dde1e8',
    darkCta: '#272b33',
    darkCtaInk: '#f3f4f6',
    lightCta: '#181a1f',
    lightCtaInk: '#ffffff',
    accent: '#34d399',
  },
  {
    id: 'matrix-final',
    name: 'Matrix OLED',
    note: '16px perf grid · Crisp keys',
    radius: '8px',
    ctaRadius: '6px',
    font: 'mono',
    darkBg: '#1d1f23',
    lightBg: '#fafaf8',
    darkDesk: '#151619',
    lightDesk: '#f1f1ee',
    darkCta: '#22c55e',
    darkCtaInk: '#09120c',
    lightCta: '#181a1d',
    lightCtaInk: '#ffffff',
    accent: '#22c55e',
  },
  {
    id: 'aluminum-final',
    name: 'Studio Aluminum',
    note: 'Bead-blasted · Micro-screws',
    radius: '10px',
    ctaRadius: '7px',
    font: 'sans',
    darkBg: '#22262d',
    lightBg: '#edf0f4',
    darkDesk: '#181b20',
    lightDesk: '#dfe4eb',
    darkCta: '#e6ebf2',
    darkCtaInk: '#14171c',
    lightCta: '#1f242c',
    lightCtaInk: '#ffffff',
    accent: '#60a5fa',
  },
  {
    id: 'architect-final',
    name: 'Architect Paper',
    note: 'Vellum / Cyanotype · 30px grid',
    radius: '4px',
    ctaRadius: '4px',
    font: 'mono',
    darkBg: '#142742',
    lightBg: '#ffffff',
    darkDesk: '#0e1c2f',
    lightDesk: '#f8f7f4',
    darkCta: '#f0f6fc',
    darkCtaInk: '#0e1c2f',
    lightCta: '#23262b',
    lightCtaInk: '#ffffff',
    accent: '#ef5347',
  },
  {
    id: 'r1-titanium-final',
    name: 'Machined Titanium',
    note: 'Grade 5 · 132° satin bevel',
    radius: '8px',
    ctaRadius: '6px',
    font: 'sans',
    darkBg: '#1d1d21',
    lightBg: '#eae7e1',
    darkDesk: '#111113',
    lightDesk: '#d9d4cb',
    darkCta: '#e8e5df',
    darkCtaInk: '#121215',
    lightCta: '#1b1b1f',
    lightCtaInk: '#ffffff',
    accent: '#f59e0b',
  },
  {
    id: 'r1-nomad-final',
    name: 'Nomad Deck',
    note: 'Recessed deck · Tactile pills',
    radius: '11px',
    ctaRadius: '999px',
    font: 'sans',
    darkBg: '#1b1d21',
    lightBg: '#f2f1ed',
    darkDesk: '#121315',
    lightDesk: '#d8d7d2',
    darkCta: '#ff6246',
    darkCtaInk: '#ffffff',
    lightCta: '#18191d',
    lightCtaInk: '#ffffff',
    accent: '#ff6246',
  },
  {
    id: 'r1-precision-final',
    name: 'Micro-Precision',
    note: 'Optical table · 24px reticle',
    radius: '6px',
    ctaRadius: '5px',
    font: 'mono',
    darkBg: '#1a1c20',
    lightBg: '#faf9f6',
    darkDesk: '#131417',
    lightDesk: '#f1f0eb',
    darkCta: '#e8edf5',
    darkCtaInk: '#121418',
    lightCta: '#16181c',
    lightCtaInk: '#ffffff',
    accent: '#38bdf8',
  },
]);

export const BOARD_SKIN_IDS = new Set(BOARD_SKINS.map((s) => s.id));

export const FREE_ALLOWED_SKIN_IDS = new Set(['base', 'glass-final']);

export function hasExplicitSkinPreference() {
  try {
    const sp = new URLSearchParams(window.location.search);
    const urlSkin = String(sp.get('skin') || '').trim().toLowerCase();
    if (BOARD_SKIN_IDS.has(urlSkin)) return true;
    const saved = String(preferences.getItem(HW_SKIN_KEY) || '').trim().toLowerCase();
    if (BOARD_SKIN_IDS.has(saved)) return true;
  } catch {
    // ignore storage errors
  }
  return false;
}

export function resolveInitialHwSkin(serverDefaultSkin = '') {
  try {
    const sp = new URLSearchParams(window.location.search);
    const urlSkin = String(sp.get('skin') || '').trim().toLowerCase();
    if (BOARD_SKIN_IDS.has(urlSkin)) return urlSkin;
    const saved = String(preferences.getItem(HW_SKIN_KEY) || '').trim().toLowerCase();
    if (BOARD_SKIN_IDS.has(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  const cleanDefault = String(
    serverDefaultSkin || (typeof document !== 'undefined' ? document.documentElement?.dataset?.defaultSkin : '') || ''
  ).trim().toLowerCase();
  if (BOARD_SKIN_IDS.has(cleanDefault)) return cleanDefault;
  return 'glass-final';
}

export function resolveInitialHwAccent() {
  try {
    const sp = new URLSearchParams(window.location.search);
    const urlAcc = String(sp.get('accent') || '').trim().toLowerCase();
    if (urlAcc === 'cyan' || urlAcc === 'orange') return urlAcc;
    const saved = String(preferences.getItem(HW_ACCENT_KEY) || '').trim().toLowerCase();
    if (saved === 'cyan' || saved === 'orange') return saved;
  } catch {
    // ignore storage errors
  }
  return 'orange';
}

export function normalizeTheme() {
  return DEFAULT_THEME;
}

export function getSkinChromeKey() {
  return `thinrule_chrome_${DEFAULT_THEME}`;
}

export function resolveChromeForTheme(theme) {
  const clean = normalizeTheme(theme);
  try {
    const saved = (preferences.getItem(getSkinChromeKey(clean)) || '').toLowerCase();
    if (saved === 'dark' || saved === 'light') return saved;
    const legacy = (preferences.getItem(CHROME_KEY) || preferences.getItem('thinrule_chrome_graphite') || '').toLowerCase();
    if (legacy === 'dark' || legacy === 'light') return legacy;
  } catch {
    // ignore storage errors
  }
  return THEME_DEFAULT_CHROME[clean] || 'light';
}
