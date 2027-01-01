import { FONT_PACKS, getFontPackSpec } from '../../hardware-fonts.js';
import { esc } from '../core/dom.js';
import { BOARD_SKINS } from '../core/skins.js';
import { state } from '../core/store.js';

export function renderStudioThemes({ activeSkin, isLight, liveScoreNum, isBdsr }) {
  return `<div class="studio-themes-body">
                          <div class="theme-gallery-grid" role="radiogroup" aria-label="Board theme">
                            ${BOARD_SKINS.map((sk) => {
                              const isAct = sk.id === activeSkin.id;
                              const panelBg = isLight ? sk.lightBg : sk.darkBg;
                              const deskBg = isLight ? sk.lightDesk || sk.lightBg : sk.darkDesk || sk.darkBg;
                              const isCyanBdsr = sk.id === 'bdsr-final' && state.hwAccent === 'cyan';
                              const ctaBg = isCyanBdsr ? '#0ea5e9' : isLight ? sk.lightCta || '#18181b' : sk.darkCta || '#f3f4f6';
                              const ctaInk = isCyanBdsr ? '#0b141c' : isLight ? sk.lightCtaInk || '#ffffff' : sk.darkCtaInk || '#111112';
                              const accentCol = isCyanBdsr ? '#0ea5e9' : sk.accent;
                              const inkCol = isLight ? '#181a1f' : '#f3f4f6';
                              const borderCol = isLight ? 'rgba(20,22,26,0.14)' : 'rgba(255,255,255,0.14)';
                              const cardClass = `theme-card is-skin-${sk.id} ${isLight ? 'is-light' : 'is-dark'} ${isAct ? 'active' : ''}`;
                              return `<button type="button" class="${cardClass}" role="radio" aria-checked="${isAct}" data-hw-skin="${esc(sk.id)}" data-set-hw-skin="${esc(sk.id)}">
                                <div class="theme-card-preview" style="--tc-panel:${esc(panelBg)};--tc-desk:${esc(deskBg)};--tc-cta:${esc(ctaBg)};--tc-cta-ink:${esc(ctaInk)};--tc-accent:${esc(accentCol)};--tc-ink:${esc(inkCol)};--tc-border:${esc(borderCol)};--tc-r:${esc(sk.radius || '9px')};--tc-btn-r:${esc(sk.ctaRadius || '7px')};" aria-hidden="true">
                                  <div class="tc-top">
                                    <span class="tc-brand-dot"></span>
                                    <span class="tc-title-bar"></span>
                                    ${sk.id !== 'base' ? `<span class="tc-oled" data-i18n-skip="1">${liveScoreNum}</span>` : ''}
                                    <span class="tc-cta-pill"></span>
                                  </div>
                                  <div class="tc-stage">
                                    <div class="tc-rail">
                                      <span class="tc-rail-line is-active"></span>
                                      <span class="tc-rail-line"></span>
                                      <span class="tc-rail-line is-short"></span>
                                    </div>
                                    <div class="tc-desk">
                                      <div class="tc-screen-sheet">
                                        <span class="tc-type-sample ${sk.font === 'mono' ? 'is-mono' : ''}" data-i18n-skip="1">Aa</span>
                                        <span class="tc-mini-bar"></span>
                                      </div>
                                      <div class="tc-dock">
                                        <span class="tc-dock-dot"></span>
                                        <span class="tc-dock-barrel"></span>
                                        <span class="tc-dock-dot"></span>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                                <div class="theme-card-meta">
                                  <div class="theme-card-top">
                                    <span class="theme-card-name" data-i18n-skip="1">${esc(sk.name)}</span>
                                    ${isAct ? '<span class="theme-skin-check" aria-hidden="true">✓</span>' : sk.tag ? `<span class="theme-skin-tag">${esc(sk.tag)}</span>` : ''}
                                  </div>
                                  <span class="theme-card-note" data-i18n-skip="1">${esc(sk.note)}</span>
                                </div>
                              </button>`;
                            }).join('')}
                          </div>
                          ${
                            isBdsr
                              ? `<div class="studio-inline-bar">
                                  <span class="popover-label">Hardware key</span>
                                  <div class="theme-mode-seg studio-accent-seg" role="radiogroup" aria-label="Hardware key">
                                    <button type="button" class="theme-mode-btn ${state.hwAccent !== 'cyan' ? 'active' : ''}" role="radio" aria-checked="${state.hwAccent !== 'cyan'}" data-hw-accent="orange">
                                      <span class="theme-accent-dot" style="background:#ec5b17" aria-hidden="true"></span><span>Orange</span>
                                    </button>
                                    <button type="button" class="theme-mode-btn ${state.hwAccent === 'cyan' ? 'active' : ''}" role="radio" aria-checked="${state.hwAccent === 'cyan'}" data-hw-accent="cyan">
                                      <span class="theme-accent-dot" style="background:#0ea5e9" aria-hidden="true"></span><span>Cyan</span>
                                    </button>
                                  </div>
                                </div>`
                              : ''
                          }
                        </div>`;
}

export function renderStudioType(hwFont, liveScoreNum) {
  return `<div class="studio-type-body">
                            <div class="studio-font-grid" role="radiogroup" aria-label="Hardware Typography">
                              ${FONT_PACKS.map((p) => {
                                const isAct = (hwFont.font || hwFont.fontId) === p.id;
                                const specText = getFontPackSpec(p, state.locale);
                                const skipAttr = p.translatable ? '' : ' data-i18n-skip="1"';
                                return `<button type="button" class="studio-font-card ${isAct ? 'active' : ''}" role="radio" aria-checked="${isAct}" data-hw-font="${esc(p.id)}">
                                  <span class="studio-font-left">
                                    <span class="studio-font-name"${skipAttr}>${esc(p.name)}</span>
                                    <span class="studio-font-meta"${skipAttr}>${esc(p.meta)}</span>
                                  </span>
                                  <span class="studio-font-spec" style="font-family:${esc(p.family)}" data-i18n-skip="1">${esc(specText)}</span>
                                </button>`;
                              }).join('')}
                            </div>
                            <button type="button" class="studio-oled-toggle-card ${hwFont.oledDots ? 'is-on' : ''}" data-hw-oled="1" aria-pressed="${Boolean(hwFont.oledDots)}">
                              <span class="studio-font-left">
                                <span class="studio-oled-toggle-title">Dot-Matrix OLED Numerals</span>
                                <span class="studio-oled-toggle-sample" data-i18n-skip="1">${liveScoreNum} /100 · SCORE</span>
                              </span>
                              <span class="theme-audio-toggle ${hwFont.oledDots ? 'is-on' : ''}">
                                <span class="theme-audio-led" aria-hidden="true"></span>
                                <span>${hwFont.oledDots ? 'ON' : 'OFF'}</span>
                              </span>
                            </button>
                          </div>`;
}
