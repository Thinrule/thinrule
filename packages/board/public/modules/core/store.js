import { loadSavedLocale } from '../../i18n.js';
import { createInitialState, normalizeProjectProfile, setStoragePrefix, preferences } from './state.js';
import { resolveChromeForTheme, resolveInitialHwSkin, resolveInitialHwAccent, normalizeTheme } from './skins.js';

export function isStorybookChapterId(chapterId) {
  return state.projectProfile.storybookChapterIds.includes(chapterId);
}

function readPreferences() {
  const preview = (preferences.getItem('thinrule_preview_theme') || '').toLowerCase();
  const audience = preferences.getItem('thinrule_board_comment_audience');
  return {
    previewTheme: ['light', 'dark', 'sync'].includes(preview) ? preview : 'sync',
    shotPreviewMode: preferences.getItem('board_shot_preview_mode') === 'expanded' ? 'expanded' : 'compact',
    commentAudience: ['product', 'engineering', 'both'].includes(audience) ? audience : '',
    hwSkin: resolveInitialHwSkin(),
    hwAccent: resolveInitialHwAccent(),
    locale: loadSavedLocale(),
  };
}

const dataset = typeof document === 'undefined' ? {} : document.documentElement.dataset;
export const state = createInitialState({
  search: typeof window === 'undefined' ? '' : window.location.search,
  theme: normalizeTheme(dataset.theme),
  chrome: dataset.chrome,
  saved: readPreferences(),
});

export function applyProjectProfile(data) {
  const profile = normalizeProjectProfile(data);
  const previous = state.projectProfile;
  state.projectProfile = profile;
  // Unqualified requests resolve to the server default, even when the profile
  // suggests a different first accessible project.
  state.defaultProject = data.defaultProject || profile.defaultProject;
  const id = data.projectId || data.project?.id || profile.defaultProject;
  if (state.projectId !== id || !profile.viewRoles[id]?.some(role => role.id === state.viewRole)) state.viewRole = 'all';
  state.projectId = id;
  state.projectMeta = {
    title: id, subtitle: id, assetBase: '',
    ...(Object.hasOwn(profile.projectMeta, id) ? profile.projectMeta[id] : {}),
    ...data.project, id,
  };
  if (profile.localStoragePrefix !== previous.localStoragePrefix) {
    setStoragePrefix(profile.localStoragePrefix);
    Object.assign(state, readPreferences());
    const requested = typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('chrome');
    const chrome = (requested || '').toLowerCase();
    state.chrome = ['light', 'dark'].includes(chrome) ? chrome : resolveChromeForTheme(state.theme);
    return true;
  }
  return false;
}
