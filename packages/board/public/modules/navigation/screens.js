import { state } from '../core/store.js';

const legacyIdToCanonical = new Map();

export function rebuildLegacyMap() {
  legacyIdToCanonical.clear();
  for (const sc of state.screens || []) {
    if (Array.isArray(sc.legacyIds)) {
      for (const lid of sc.legacyIds) {
        if (lid && !legacyIdToCanonical.has(lid)) {
          legacyIdToCanonical.set(String(lid), sc.id);
        }
      }
    }
  }
}

export function resolveScreenId(id) {
  const clean = String(id || '').trim();
  if (!clean) return clean;
  if (state.screens.some((s) => s.id === clean)) return clean;
  if (legacyIdToCanonical.has(clean)) return legacyIdToCanonical.get(clean);
  return clean;
}

const EMPTY_SCREEN_RE = /first visit|empty|before.?room|no active/i;

export function getScreen(id) {
  const resolved = resolveScreenId(id);
  return state.screens.find((s) => s.id === resolved) || state.screens[0];
}

export function getScreenPresets(sc) {
  return Array.isArray(sc?.presets) && sc.presets.length > 0 ? sc.presets : [];
}

export function getActivePreset(sc) {
  const presets = getScreenPresets(sc);
  if (presets.length === 0) return null;
  return presets.find((p) => p.id === state.activePresetId) || presets[0];
}

export function getPresetLabel(sc, presetId, demoMode) {
  const presets = getScreenPresets(sc);
  const byId = presetId ? presets.find((p) => p.id === presetId) : null;
  if (byId) return byId.label;
  const byDemo = demoMode ? presets.find((p) => p.demo === demoMode) : null;
  if (byDemo) return byDemo.label;
  return presetId || demoMode || 'Filled';
}

export function getStoryId(sc) {
  return sc?.storyId || sc?.storybookId || null;
}

export function hasAppPreviewFor(sc) {
  return Boolean(state.appPreviewAvailable && sc?.liveAppUrl);
}

export function hasStorybookFor(sc) {
  return Boolean(state.storybookAvailable && getStoryId(sc));
}

export function hasLiveCode(sc) {
  return hasAppPreviewFor(sc) || hasStorybookFor(sc);
}

export function isEmptyByDefault(sc) {
  if (!sc) return false;
  return EMPTY_SCREEN_RE.test(`${sc.id || ''} ${sc.title || ''}`);
}

export function getActiveLiveSource(sc) {
  const hasApp = hasAppPreviewFor(sc);
  const hasSb = hasStorybookFor(sc);
  if (hasApp && hasSb) {
    return state.liveSource === 'storybook' ? 'storybook' : 'app';
  }
  if (hasApp) return 'app';
  if (hasSb) return 'storybook';
  return null;
}

export function getSubchapterScreens(subId) {
  return state.screens.filter((s) => s.subchapterId === subId);
}
