/**
 * Thinrule Free client shim for Studio 48 kHz Audio (Pro module physically stripped).
 */
export const KB_SHORT = Object.freeze({ off: 'Silent' });
export const WHEEL_SHORT = Object.freeze({ off: 'Silent' });
export const SOUND_THEMES = Object.freeze([{ id: 'off', label: 'Silent', desc: 'Studio acoustics are part of Thinrule Pro' }]);
export const ROLE_SOUND_OPTIONS = Object.freeze({});
export function getHardwareAudioState() {
  return {
    enabled: false,
    active: false,
    mode: 'off',
    soundTheme: 'off',
    soundThemeLabel: 'Silent',
    kb: 'off',
    wheel: 'off',
    roles: {},
    roleVolumePcts: {},
    overrideCount: 0,
    volume: 0,
    volumePct: 0,
    kbShort: 'Silent',
    wheelShort: 'Silent',
    mixLabel: 'Silent',
  };
}
export function initHardwareAudio() {}
export function playHardwareTest() {}
export function playHardwareToggle() {}
export function preloadAudioPack() {}
export function setHardwareAudioAuto() {}
export function setHardwareAudioEnabled() {}
export function setHardwareAudioKeyboard() {}
export function setHardwareAudioVolume() {}
export function setHardwareAudioWheel() {}
export function setHardwareRoleSound() {}
export function setHardwareRoleVolume() {}
export function setHardwareSoundTheme() {}
export function syncHardwareAudioTheme() {}
export function toggleHardwareAudio() {
  return false;
}
export function unlockHardwareAudio() {}
export function resetHardwareRoleOverrides() {}
