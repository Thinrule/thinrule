import { playHardwareTest, playHardwareToggle, preloadAudioPack, setHardwareSoundTheme, syncHardwareAudioTheme, toggleHardwareAudio } from '../../../hardware-audio.js';
import { ensureHardwareFontsLoaded, setHardwareFont, toggleHardwareOledDots } from '../../../hardware-fonts.js';
import { saveLocale } from '../../../i18n.js';
import { apiFetch } from '../../api/client.js';
import { $, toast } from '../../core/dom.js';
import { FREE_ALLOWED_SKIN_IDS, getSkinChromeKey, normalizeTheme } from '../../core/skins.js';
import { CHROME_KEY, preferences } from '../../core/state.js';
import { state } from '../../core/store.js';
import { applyBoardThemeAndChrome, applyHardwareSkin } from '../../core/theme.js';
import { syncUrl } from '../../navigation/history.js';
import { render } from '../../stage/render.js';
import { renderTopbar } from '../../stage/topbar.js';

export function clickStudio(e, t, next) {
  const setThemeBtn = t.closest('[data-set-theme]');
  if (setThemeBtn) {
    const nextTheme = normalizeTheme(setThemeBtn.dataset.setTheme);
    applyBoardThemeAndChrome(nextTheme);
    syncUrl();
    render(true);
    return;
  }

  const freeThemePresetBtn = t.closest('button[data-free-theme-preset]');
  if (freeThemePresetBtn) {
    const [nextSkin, nextChrome] = String(freeThemePresetBtn.dataset.freeThemePreset || 'base:light').split(':');
    const cleanChrome = nextChrome === 'dark' ? 'dark' : 'light';
    const cleanSkin = FREE_ALLOWED_SKIN_IDS.has(nextSkin) ? nextSkin : 'base';
    state.chrome = cleanSkin === 'glass-final' ? 'light' : cleanChrome;
    document.documentElement.dataset.chrome = state.chrome;
    try {
      preferences.setItem(getSkinChromeKey(state.theme), state.chrome);
      preferences.setItem(CHROME_KEY, state.chrome);
    } catch {
      // ignore storage errors
    }
    applyHardwareSkin(cleanSkin, state.hwAccent);
    render(true);
    return;
  }

  const setChromeBtn = t.closest('button[data-set-chrome]');
  if (setChromeBtn) {
    const nextChrome = setChromeBtn.dataset.setChrome === 'light' ? 'light' : 'dark';
    if (state.boardEdition === 'free' && nextChrome === 'dark' && state.hwSkin === 'glass-final') {
      applyHardwareSkin('base', state.hwAccent);
    }
    state.chrome = nextChrome;
    document.documentElement.dataset.chrome = nextChrome;
    try {
      preferences.setItem(getSkinChromeKey(state.theme), nextChrome);
      preferences.setItem(CHROME_KEY, nextChrome);
    } catch {
      // ignore storage errors
    }
    render(true);
    return;
  }

  const openStudioBtn = t.closest('[data-open-studio-tab]');
  if (openStudioBtn) {
    e.stopPropagation();
    const targetTab = openStudioBtn.dataset.openStudioTab;
    const normTab =
      targetTab === 'audio'
        ? 'audio'
        : targetTab === 'type'
          ? 'type'
          : targetTab === 'ai'
            ? 'ai'
            : 'themes';
    if (normTab === 'audio' && (e.shiftKey || e.altKey)) {
      const nextAudio = toggleHardwareAudio();
      state.studioLastEvent = nextAudio.active ? `SOUND ON · ${nextAudio.mixLabel.toUpperCase()}` : 'SOUND MUTED';
      renderTopbar();
      toast(nextAudio.active ? `Sound: ON (${nextAudio.mixLabel})` : 'Sound: Muted');
      return;
    }
    if (state.openPopover === 'studio' && state.studioTab === normTab) {
      state.openPopover = null;
    } else {
      state.openPopover = 'studio';
      state.studioTab = normTab;
      state.aiTestResult = null;
      if (normTab === 'type') ensureHardwareFontsLoaded();
      if (normTab === 'audio') {
        preloadAudioPack('all_wheels');
        syncHardwareAudioTheme();
      }
      if (normTab === 'ai' && state.session?.role === 'owner' && !state.aiSettings) {
        apiFetch('api/ai-settings')
          .then((res) => {
            if (res?.settings) {
              state.aiSettings = res.settings;
              state.aiDraft = {
                enabled: Boolean(res.settings.enabled),
                provider: res.settings.provider || 'openai',
                model: res.settings.model || 'gpt-4.1-mini',
                customModel: res.settings.customModel || '',
                apiKey: '',
              };
              renderTopbar();
            }
          })
          .catch(() => {});
      }
    }
    renderTopbar();
    return;
  }

  const pickSoundThemeBtn = t.closest('[data-pick-sound-theme]');
  if (pickSoundThemeBtn) {
    e.stopPropagation();
    const nextAudio = setHardwareSoundTheme(pickSoundThemeBtn.dataset.pickSoundTheme);
    state.studioLastEvent = `THEME · ${(nextAudio.soundThemeLabel || 'AUTO').toUpperCase()}`;
    renderTopbar();
    return;
  }

  const testPadBtn = t.closest('[data-audio-test-pad]');
  if (testPadBtn) {
    e.stopPropagation();
    const kind = testPadBtn.dataset.audioTestPad || 'toggle';
    playHardwareTest(kind);
    const evMap = {
      key: 'BUTTONS & TABS · MECHANICAL SWITCH',
      nav: 'SCREEN TREE · SOFT SWITCH',
      detent: 'DIALS & SLIDERS · ROTARY DETENT',
      spin: 'SAFE SPIN · ROTARY BURST',
      toggle: 'TOGGLES & MODES · DRY SWITCH',
      pin: 'PLACE PIN · CAMERA SHUTTER',
      copy: 'COPY INSTRUCTIONS · ENTER LATCH',
      confirm: 'APPROVE · DOUBLE LATCH',
    };
    state.studioLastEvent = evMap[kind] || 'AUDITION';
    const oled = $('studio-oled-ev');
    if (oled) oled.textContent = state.studioLastEvent;
    return;
  }

  const hwSkinBtn = t.closest('button[data-hw-skin], button[data-set-hw-skin]');
  if (hwSkinBtn && hwSkinBtn !== document.documentElement) {
    applyHardwareSkin(hwSkinBtn.dataset.hwSkin || hwSkinBtn.dataset.setHwSkin);
    render(true);
    return;
  }

  const hwAccentBtn = t.closest('button[data-hw-accent], button[data-set-hw-accent]');
  if (hwAccentBtn && hwAccentBtn !== document.documentElement) {
    applyHardwareSkin(state.hwSkin, hwAccentBtn.dataset.hwAccent || hwAccentBtn.dataset.setHwAccent);
    render(true);
    return;
  }

  const hwFontBtn = t.closest('button[data-hw-font], button[data-pick-hw-font]');
  if (hwFontBtn && hwFontBtn !== document.documentElement) {
    ensureHardwareFontsLoaded();
    const nextF = setHardwareFont(hwFontBtn.dataset.hwFont || hwFontBtn.dataset.pickHwFont);
    state.studioLastEvent = `TYPE · ${(nextF.effectiveName || 'DEFAULT').toUpperCase()}`;
    playHardwareToggle(1.04, 0.14);
    render(true);
    return;
  }

  if (t.closest('button[data-hw-oled], button[data-toggle-oled-dots]')) {
    const nextF = toggleHardwareOledDots();
    state.studioLastEvent = nextF.oledDots ? 'OLED · DOT-MATRIX ON' : 'OLED · CLEAN MONO';
    playHardwareToggle(nextF.oledDots ? 1.12 : 0.92, 0.14);
    render(true);
    return;
  }

  const localeBtn = t.closest('button[data-set-locale]');
  if (localeBtn) {
    state.locale = saveLocale(localeBtn.dataset.setLocale);
    if (state.openPopover === 'lang') state.openPopover = null;
    render(true);
    return;
  }

  const studioTabBtn = t.closest('button[data-studio-tab]');
  if (studioTabBtn) {
    e.stopPropagation();
    const nextTab = studioTabBtn.dataset.studioTab === 'ai' ? 'ai' : 'appearance';
    state.studioTab = nextTab;
    state.aiTestResult = null;
    if (nextTab === 'ai' && state.session?.role === 'owner' && !state.aiSettings) {
      apiFetch('api/ai-settings')
        .then((res) => {
          if (res?.settings) {
            state.aiSettings = res.settings;
            state.aiDraft = {
              enabled: Boolean(res.settings.enabled),
              provider: res.settings.provider || 'openai',
              model: res.settings.model || 'gpt-4.1-mini',
              customModel: res.settings.customModel || '',
              apiKey: '',
            };
            renderTopbar();
          }
        })
        .catch(() => {});
    }
    renderTopbar();
    return;
  }
  return next();
}
