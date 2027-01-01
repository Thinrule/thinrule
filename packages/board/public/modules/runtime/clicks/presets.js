import { resetDevParityDiffState, scheduleLiveDevParityScan } from '../../compare/dev-parity.js';
import { selectVariantByRef } from '../../compare/variants.js';
import { doesScreenMatchViewRole, selectViewRole } from '../../navigation/deep-links.js';
import { openInbox } from '../../stage/open.js';
import { availableRoles } from '../../stage/route-controls.js';
import { isStorybookChapterId, state } from '../../core/store.js';
import { syncUrl } from '../../navigation/history.js';
import { getExpectedAppRoute } from '../../navigation/preview.js';
import { getActivePreset, getScreen, getScreenPresets } from '../../navigation/screens.js';
import { render } from '../../stage/render.js';

export function clickPresets(e, t, next) {
  const role = t.closest('[data-select-view-role]');
  if (role) return chooseRole(role.dataset.selectViewRole);
  const link = t.closest('[data-jump-ds-screen]');
  if (link) {
    const target = state.screens.find(s => s.id === link.dataset.jumpDsScreen);
    if (target) {
      state.sidebarWorld = isStorybookChapterId(target.chapterId) ? 'design_system' : 'screens';
      openInbox(target.id, true);
    }
    return;
  }
  const variantBtn = t.closest('[data-select-variant]');
  if (variantBtn) {
    state.openPopover = null;
    selectVariantByRef(variantBtn.dataset.selectVariant);
    return;
  }

  const presetBtn = t.closest('[data-select-preset]');
  if (presetBtn) {
    selectState(presetBtn.dataset.selectPreset);
    return;
  }

  const demoBtn = t.closest('[data-demo-mode]');
  if (demoBtn) {
    selectState(null, demoBtn.dataset.demoMode);
    return;
  }
  return next();
}

export function cycleScreenState(direction) {
  const sc = getScreen(state.activeScreenId);
  const presets = getScreenPresets(sc);
  if (!presets.length) return selectState(null, state.demoMode === 'empty' ? 'populated' : 'empty');
  const index = presets.indexOf(getActivePreset(sc));
  selectState(presets[(index + direction + presets.length) % presets.length].id);
}

function selectState(presetId, demoMode) {
  const sc = getScreen(state.activeScreenId);
  const preset = getScreenPresets(sc).find(p => p.id === presetId);
  if (!preset && !demoMode) return;
  state.openPopover = null;
  if (preset) state.activePresetId = preset.id;
  if (preset && (preset.storyId || (preset.args && !preset.url && !preset.demo))) {
    state.liveSource = 'storybook';
    state.storybookSubroute = null;
  } else {
    if (sc.liveAppUrl) state.liveSource = 'app';
    state.demoMode = preset?.demo || demoMode || 'populated';
    state.currentIframeRoute = getExpectedAppRoute(sc);
  }
  state.stageMode = 'live';
  state.pendingPin = null;
  state.pendingIframeRoute = null;
  resetDevParityDiffState();
  syncUrl();
  render(false);
  if (state.devCompareMode) scheduleLiveDevParityScan(sc, 350, true);
}

export function chooseRole(id) {
  state.openPopover = null;
  selectViewRole(id);
  const current = getScreen(state.activeScreenId);
  const target = doesScreenMatchViewRole(current) ? current :
    state.screens.find(sc => !isStorybookChapterId(sc.chapterId) && doesScreenMatchViewRole(sc));
  const hints = availableRoles().find(role => role.id === id)?.presetHints || [];
  const preset = target && getScreenPresets(target).find(p => hints.includes(p.id) || hints.includes(p.demo));
  if (target && target !== current) {
    state.focusSearchQuery = '';
    openInbox(target.id, true, { preset: preset?.id });
  } else if (preset) selectState(preset.id);
  else { syncUrl(); render(true); }
}
