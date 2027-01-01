import { KB_SHORT, WHEEL_SHORT, getHardwareAudioState, preloadAudioPack, syncHardwareAudioTheme } from '../../hardware-audio.js';
import { ensureHardwareFontsLoaded, getHardwareFontState } from '../../hardware-fonts.js';
import { esc } from '../core/dom.js';
import { BOARD_SKINS } from '../core/skins.js';
import { state } from '../core/store.js';
import { icon } from '../utils/icons.js';
import { renderStudioAi } from './studio-ai.js';
import { renderStudioAudio } from './studio-audio.js';
import { renderStudioThemes, renderStudioType } from './studio-themes.js';

export function renderStudioPopover(isFree, FREE_CORE_URL) {
  const isOpen = state.openPopover === 'studio';
  if (isFree) {
    const isGlassLight = state.hwSkin === 'glass-final';
    const isMinDark = !isGlassLight && state.chrome === 'dark';
    const isMinLight = !isGlassLight && state.chrome !== 'dark';
    const themeLabel = isGlassLight
      ? 'Thinrule Glass Light'
      : isMinDark
        ? 'Minimalistic Dark'
        : 'Minimalistic Light';
    const lockedHardwareSkins = BOARD_SKINS.filter((s) => s.id !== 'base' && s.id !== 'glass-final');
    return `
      <div class="popover-anchor rail-popover-anchor is-bottom">
        <button type="button" class="btn btn-ghost btn-icon rail-icon-btn ${isOpen ? 'active' : ''}" data-toggle-popover="studio" aria-expanded="${isOpen}" aria-label="Theme (${esc(themeLabel)})" data-tip="Theme: ${esc(themeLabel)}||Thinrule Glass Light (default), Minimalistic Light/Dark, plus 8 hardware skins in Pro.">
          ${icon(isMinDark ? 'moon' : 'sun', 'ic')}
          ${isGlassLight ? '<span class="rail-theme-dot" style="background:#ff453a" aria-hidden="true"></span>' : ''}
        </button>
        ${
          isOpen
            ? `<div class="board-popover rail-popover-left tr-free-studio-pop" role="dialog" aria-label="Workspace theme">
                <div class="popover-label">Theme · Live in Free</div>
                <div class="tr-free-theme-list" role="radiogroup" aria-label="Workspace theme">
                  <button type="button" class="tr-free-theme-opt ${isGlassLight ? 'active' : ''}" role="radio" aria-checked="${isGlassLight}" data-free-theme-preset="glass-final:light">
                    <span class="tr-pop-swatch-dot" style="background:#eef4fb;border-color:#ff453a"></span>
                    <span class="tr-free-theme-copy"><strong>Thinrule Glass Light</strong><span>Default · Crystal refraction</span></span>
                    ${isGlassLight ? '<span class="theme-skin-check" aria-hidden="true">✓</span>' : ''}
                  </button>
                  <button type="button" class="tr-free-theme-opt ${isMinLight ? 'active' : ''}" role="radio" aria-checked="${isMinLight}" data-free-theme-preset="base:light">
                    <span class="tr-pop-swatch-dot" style="background:#f4f4f6;border-color:#18181b"></span>
                    <span class="tr-free-theme-copy"><strong>Minimalistic Light</strong><span>Clean flat workspace</span></span>
                    ${isMinLight ? '<span class="theme-skin-check" aria-hidden="true">✓</span>' : ''}
                  </button>
                  <button type="button" class="tr-free-theme-opt ${isMinDark ? 'active' : ''}" role="radio" aria-checked="${isMinDark}" data-free-theme-preset="base:dark">
                    <span class="tr-pop-swatch-dot" style="background:#1c1c1e;border-color:#6d8ee8"></span>
                    <span class="tr-free-theme-copy"><strong>Minimalistic Dark</strong><span>Low-glare dark workspace</span></span>
                    ${isMinDark ? '<span class="theme-skin-check" aria-hidden="true">✓</span>' : ''}
                  </button>
                </div>
                <div class="account-popover-divider"></div>
                <div class="tr-pop-core-head"><span>Glass Dark + 8 Hardware Skins</span><span class="tr-core-tag">Pro</span></div>
                <div class="tr-free-locked-skins">
                  <button type="button" class="tr-free-locked-skin-btn" data-open-core-preview="studio-craft">
                    <span class="tr-pop-swatch-dot" style="background:#1a202b;border-color:#ff453a"></span>
                    <span>Glass Dark</span>
                  </button>
                  ${lockedHardwareSkins
                    .map(
                      (s) => `<button type="button" class="tr-free-locked-skin-btn" data-open-core-preview="studio-craft">
                        <span class="tr-pop-swatch-dot" style="background:${esc(s.darkBg)};border-color:${esc(s.accent)}"></span>
                        <span>${esc(s.name)}</span>
                      </button>`
                    )
                    .join('')}
                </div>
                <div class="tr-free-studio-note">Plus 6 EN+RU typography packs &amp; 48 kHz mechanical sound in Pro.</div>
                <div class="tr-pop-upgrade-foot">
                  <button type="button" class="btn btn-ghost" data-open-core-preview="studio-craft">Unlock in Pro</button>
                  <a class="btn btn-primary" href="${FREE_CORE_URL}" target="_blank" rel="noopener noreferrer">Get Pro · $58 &rarr;</a>
                </div>
              </div>`
            : ''
        }
      </div>
    `;
  }
  const audioSt = getHardwareAudioState();
  const fontSt = getHardwareFontState();
  const activeStudioTab = state.studioTab === 'ai' ? 'ai' : 'appearance';
  const aiCfg = state.aiSettings || {
    enabled: false,
    active: false,
    provider: 'openai',
    model: 'gpt-4.1-mini',
    customModel: '',
    effectiveModel: 'gpt-4.1-mini',
    hasKey: false,
    hasSavedKey: false,
    keyPreview: '',
    keySource: 'none',
    providers: [
      { id: 'openai', label: 'OpenAI', defaultModel: 'gpt-4.1-mini', models: ['gpt-4.1-mini', 'gpt-4o-mini', 'gpt-4o'], keyPlaceholder: 'sk-...' },
      { id: 'anthropic', label: 'Anthropic', defaultModel: 'claude-haiku-4-5', models: ['claude-haiku-4-5', 'claude-haiku-4-5-20251001'], keyPlaceholder: 'sk-ant-...' },
      { id: 'gemini', label: 'Google Gemini', defaultModel: 'gemini-2.5-flash-lite', models: ['gemini-2.5-flash-lite', 'gemini-2.5-flash'], keyPlaceholder: 'AIza...' },
    ],
  };
  const draft = state.aiDraft || {
    enabled: Boolean(aiCfg.enabled),
    provider: aiCfg.provider || 'openai',
    model: aiCfg.model || 'gpt-4.1-mini',
    customModel: aiCfg.customModel || '',
    apiKey: '',
  };
  const providersList = Array.isArray(aiCfg.providers) && aiCfg.providers.length > 0 ? aiCfg.providers : [];
  const curProv = providersList.find((p) => p.id === draft.provider) || providersList[0] || {
    id: 'openai',
    label: 'OpenAI',
    defaultModel: 'gpt-4.1-mini',
    models: ['gpt-4.1-mini', 'gpt-4o-mini', 'gpt-4o'],
    keyPlaceholder: 'sk-...',
  };
  const savedForProvider = Boolean(aiCfg.keysPresent?.[curProv.id]);
  const envForProvider = Boolean(aiCfg.envPresent?.[curProv.id]);
  const keyBadgeText =
    curProv.id === aiCfg.provider && aiCfg.keyPreview && aiCfg.keySource === 'byok'
      ? `Saved (${aiCfg.keyPreview})`
      : savedForProvider
        ? 'Saved locally'
        : envForProvider
          ? 'Using env var'
          : 'No key saved';
  const aiTestRes = state.aiTestResult;
  const activeSkin = BOARD_SKINS.find((s) => s.id === state.hwSkin) || BOARD_SKINS[0];
  const isCustomSkin = activeSkin.id !== 'base';
  const isBdsr = activeSkin.id === 'bdsr-final';
  const isLight = state.chrome === 'light';
  const hwAudio = audioSt;
  const hwFont = fontSt;
  const activeTab =
    state.studioTab === 'audio'
      ? 'audio'
      : state.studioTab === 'type'
        ? 'type'
        : state.studioTab === 'ai'
          ? 'ai'
          : 'themes';
  if (isOpen && activeTab === 'type') ensureHardwareFontsLoaded();
  if (isOpen && activeTab === 'audio') {
    preloadAudioPack('all_wheels');
    syncHardwareAudioTheme();
  }
  const liveScoreNum = typeof state.qualityScore?.score === 'number' ? Math.round(state.qualityScore.score) : 99;
  const kbList = Object.entries(KB_SHORT);
  const wheelList = Object.entries(WHEEL_SHORT);
  const macKeyRows = [
    [
      { code: 'Digit1', lbl: '1' }, { code: 'Digit2', lbl: '2' }, { code: 'Digit3', lbl: '3' },
      { code: 'Digit4', lbl: '4' }, { code: 'Digit5', lbl: '5' }, { code: 'Digit6', lbl: '6' },
      { code: 'Digit7', lbl: '7' }, { code: 'Digit8', lbl: '8' }, { code: 'Digit9', lbl: '9' },
      { code: 'Digit0', lbl: '0' }, { code: 'Minus', lbl: '-' }, { code: 'Equal', lbl: '=' },
      { code: 'Backspace', lbl: '⌫', w: 1.65, mod: true },
    ],
    [
      { code: 'Tab', lbl: '⇥', w: 1.45, mod: true }, { code: 'KeyQ', lbl: 'Q' }, { code: 'KeyW', lbl: 'W' },
      { code: 'KeyE', lbl: 'E' }, { code: 'KeyR', lbl: 'R' }, { code: 'KeyT', lbl: 'T' },
      { code: 'KeyY', lbl: 'Y' }, { code: 'KeyU', lbl: 'U' }, { code: 'KeyI', lbl: 'I' },
      { code: 'KeyO', lbl: 'O' }, { code: 'KeyP', lbl: 'P' }, { code: 'BracketLeft', lbl: '[' },
      { code: 'BracketRight', lbl: ']' },
    ],
    [
      { code: 'CapsLock', lbl: '⇪', w: 1.65, mod: true }, { code: 'KeyA', lbl: 'A' }, { code: 'KeyS', lbl: 'S' },
      { code: 'KeyD', lbl: 'D' }, { code: 'KeyF', lbl: 'F' }, { code: 'KeyG', lbl: 'G' },
      { code: 'KeyH', lbl: 'H' }, { code: 'KeyJ', lbl: 'J' }, { code: 'KeyK', lbl: 'K' },
      { code: 'KeyL', lbl: 'L' }, { code: 'Semicolon', lbl: ';' }, { code: 'Quote', lbl: "'" },
      { code: 'Enter', lbl: '↵', w: 1.7, accent: true },
    ],
    [
      { code: 'ShiftLeft', lbl: '⇧', w: 2.1, mod: true }, { code: 'KeyZ', lbl: 'Z' }, { code: 'KeyX', lbl: 'X' },
      { code: 'KeyC', lbl: 'C' }, { code: 'KeyV', lbl: 'V' }, { code: 'KeyB', lbl: 'B' },
      { code: 'KeyN', lbl: 'N' }, { code: 'KeyM', lbl: 'M' }, { code: 'Comma', lbl: ',' },
      { code: 'Period', lbl: '.' }, { code: 'Slash', lbl: '/' }, { code: 'ShiftRight', lbl: '⇧', w: 2.1, mod: true },
    ],
    [
      { code: 'ControlLeft', lbl: '⌃', w: 1.25, mod: true }, { code: 'AltLeft', lbl: '⌥', w: 1.25, mod: true },
      { code: 'MetaLeft', lbl: '⌘', w: 1.45, mod: true }, { code: 'Space', lbl: 'Space', w: 5.8 },
      { code: 'MetaRight', lbl: '⌘', w: 1.45, mod: true }, { code: 'AltRight', lbl: '⌥', w: 1.25, mod: true },
    ],
  ];
  const soundMapRows = [
    { role: 'typing', pad: 'key', name: 'Typing', where: 'Comments, replies, search' },
    { role: 'key', pad: 'key', name: 'Buttons & tabs', where: 'Toolbar, rail icons, drawer tabs' },
    { role: 'nav', pad: 'nav', name: 'Screen tree', where: 'Sidebar pages, Prev / Next' },
    { role: 'toggle', pad: 'toggle', name: 'Toggles & modes', where: 'Role, State, Light / Dark, Brain' },
    { role: 'detent', pad: 'detent', name: 'Dials & sliders', where: 'Compare swipe, zoom, viewports' },
    { role: 'pin', pad: 'pin', name: 'Place pin', where: 'Canvas click' },
    { role: 'copy', pad: 'copy', name: 'Copy instructions', where: 'Batch copy' },
    { role: 'confirm', pad: 'confirm', name: 'Approve / Resolve', where: 'Screen / Resolve', ok: true },
  ];
  const studioTitle =
    activeTab === 'themes'
      ? 'Appearance'
      : activeTab === 'type'
        ? 'Typography'
        : activeTab === 'ai'
          ? 'AI Comments'
          : 'Sound Tuner';
  const studioDesc =
    activeTab === 'themes'
      ? 'Choose board material, surface texture, and Light or Dark workspace mode.'
      : activeTab === 'type'
        ? 'Choose UI font packs for labels and specs, and toggle Dot-Matrix OLED numerals on live gauges.'
        : activeTab === 'ai'
          ? 'Optional local BYOK comment cleanup and titling. Off by default for 100% offline use.'
          : 'Pick a full sound kit or fine-tune switches, encoders, and volume for every board action.';
  return `
    <div class="popover-anchor rail-popover-anchor is-bottom rail-studio-stack">
      <button type="button" class="btn btn-ghost btn-icon rail-icon-btn rail-theme-btn ${isOpen && activeTab === 'themes' ? 'active' : ''}" data-open-studio-tab="themes" aria-expanded="${isOpen && activeTab === 'themes'}" aria-label="Appearance (${esc(activeSkin.name)})" data-tip="Appearance: ${esc(activeSkin.name)} (${isLight ? 'Light' : 'Dark'})||Switch visual themes, hardware materials, and Light / Dark mode.">
        ${icon(isLight ? 'sun' : 'moon', 'ic')}
        ${isCustomSkin ? `<span class="rail-theme-dot" style="background:${esc(isBdsr && state.hwAccent === 'cyan' ? '#0ea5e9' : activeSkin.accent)}" aria-hidden="true"></span>` : ''}
      </button>
      <button type="button" class="btn btn-ghost btn-icon rail-icon-btn rail-type-btn ${isOpen && activeTab === 'type' ? 'active' : ''}" data-open-studio-tab="type" aria-expanded="${isOpen && activeTab === 'type'}" aria-label="Typography (${esc(hwFont.effectiveName || 'System Default')})" data-tip="Typography: ${esc(hwFont.effectiveName || 'System Default')}||Choose interface font packs and Dot-Matrix OLED numerals.">
        <span class="rail-type-glyph" data-i18n-skip="1">Aa</span>
      </button>
      <button type="button" class="btn btn-ghost btn-icon rail-icon-btn rail-audio-btn ${isOpen && activeTab === 'audio' ? 'active' : ''} ${hwAudio.active ? 'is-sound-on' : 'is-sound-muted'}" data-open-studio-tab="audio" aria-expanded="${isOpen && activeTab === 'audio'}" aria-label="Sound Tuner (${hwAudio.active ? 'ON' : 'Muted'})" data-tip="Sound Tuner: ${hwAudio.active ? esc(hwAudio.mixLabel) : 'Muted'}||Click opens Sound Studio & live keyboard. Right-click or press M for instant Mute.">
        ${icon(hwAudio.active ? 'volumeOn' : 'volumeOff', 'ic')}
        ${hwAudio.active ? '<span class="rail-audio-led" aria-hidden="true"></span>' : ''}
      </button>
      ${
        isOpen
          ? `<div class="board-popover board-popover-studio theme-popover theme-studio-popover ${activeTab === 'audio' ? 'is-audio-tab' : ''}" role="dialog" aria-label="${esc(studioTitle)}">
              <div class="studio-head studio-panel-head">
                <div class="studio-panel-intro">
                  <div class="studio-panel-title">
                    ${activeTab === 'audio' ? `<span class="studio-tab-led ${hwAudio.active ? 'is-on' : ''}" aria-hidden="true"></span>` : ''}
                    <span>${esc(studioTitle)}</span>
                  </div>
                  <p class="studio-panel-desc">${esc(studioDesc)}</p>
                </div>
                ${
                  activeTab === 'themes'
                    ? `<div class="theme-mode-seg studio-mode-seg" role="radiogroup" aria-label="Appearance">
                        <button type="button" class="theme-mode-btn ${isLight ? 'active' : ''}" role="radio" aria-checked="${isLight}" data-set-chrome="light">
                          ${icon('sun', 'ic-xs')}<span>Light</span>
                        </button>
                        <button type="button" class="theme-mode-btn ${!isLight ? 'active' : ''}" role="radio" aria-checked="${!isLight}" data-set-chrome="dark">
                          ${icon('moon', 'ic-xs')}<span>Dark</span>
                        </button>
                      </div>`
                    : ''
                }
              </div>
              ${
                activeTab === 'ai'
                  ? renderStudioAi({ draft, providersList, curProv, keyBadgeText, savedForProvider, aiTestRes })
                  : activeTab === 'themes'
                    ? renderStudioThemes({ activeSkin, isLight, liveScoreNum, isBdsr })
                    : activeTab === 'type'
                      ? renderStudioType(hwFont, liveScoreNum)
                      : renderStudioAudio({ hwAudio, kbList, macKeyRows, wheelList, soundMapRows })
              }
            </div>`
          : ''
      }
    </div>
  `;
}
