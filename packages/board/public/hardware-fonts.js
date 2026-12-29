/**
 * Thinrule Free client shim for Studio Font Packs (Core module physically stripped).
 */
export const FONT_PACKS = Object.freeze([
  Object.freeze({ id: 'system', label: 'System Sans', family: 'system-ui, -apple-system, sans-serif', translatable: true }),
]);
export function ensureHardwareFontsLoaded() {}
export function getFontPackSpec() {
  return 'System UI';
}
export function getHardwareFontState() {
  return { pack: 'system', oled: false, packs: FONT_PACKS };
}
export function setHardwareFont() {}
export function setHardwareFontPack() {}
export function setHardwareOled() {}
export function syncHardwareFonts() {}
export function toggleHardwareOledDots() {
  return false;
}
