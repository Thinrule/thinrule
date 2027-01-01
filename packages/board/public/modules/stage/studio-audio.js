import { ROLE_SOUND_OPTIONS, SOUND_THEMES } from '../../hardware-audio.js';
import { esc } from '../core/dom.js';
import { state } from '../core/store.js';

export function renderStudioAudio({ hwAudio, kbList, macKeyRows, wheelList, soundMapRows }) {
  return `<div class="studio-audio-body">
                            <div class="studio-oled-deck">
                              <div class="studio-oled-left">
                                <div class="studio-oled-ev" id="studio-oled-ev" data-i18n-skip="1">${esc(state.studioLastEvent || 'READY · TYPE ON KEYBOARD OR SPIN DIAL')}</div>
                                <div class="studio-oled-sub" data-i18n-skip="1">${esc((hwAudio.soundThemeLabel || 'AUTO').toUpperCase())} · ${esc(hwAudio.kbShort)} + ${esc(hwAudio.wheelShort)}${hwAudio.overrideCount > 0 ? ` · CUSTOM (${hwAudio.overrideCount})` : ''}</div>
                              </div>
                              <div class="studio-oled-right">
                                ${
                                  hwAudio.mode === 'custom' || hwAudio.overrideCount > 0
                                    ? `<button type="button" class="studio-oled-auto-btn" data-audio-auto="1" title="Reset custom per-action sounds back to theme">Reset</button>`
                                    : ''
                                }
                                <button type="button" class="theme-audio-toggle ${hwAudio.active ? 'is-on' : ''}" data-audio-toggle="1" aria-pressed="${hwAudio.active}">
                                  <span class="theme-audio-led" aria-hidden="true"></span>
                                  <span>${hwAudio.active ? 'ON' : 'OFF'}</span>
                                </button>
                              </div>
                            </div>

                            <div class="studio-tuner-block">
                              <div class="studio-tuner-kicker">
                                <span>Sound theme</span>
                                <span class="studio-map-hint">Applies to all actions at once</span>
                              </div>
                              <div class="studio-chip-row">
                                ${SOUND_THEMES.map(
                                  (st) =>
                                    `<button type="button" class="studio-chip-btn ${hwAudio.soundTheme === st.id && !hwAudio.overrideCount ? 'active' : ''}" data-pick-sound-theme="${esc(st.id)}" title="${esc(st.desc)}" data-i18n-skip="1">${esc(st.label)}</button>`
                                ).join('')}
                              </div>
                              <div class="studio-vol-box">
                                <div class="studio-vol-head">
                                  <span>Master volume</span>
                                  <strong class="mono theme-audio-vol-pct" data-i18n-skip="1">${hwAudio.volumePct}%</strong>
                                </div>
                                <div class="studio-vol-ctrl">
                                  <div class="studio-vol-knob" id="studio-vol-knob" aria-hidden="true" style="transform:rotate(${Math.round(hwAudio.volume * 240 - 120)}deg)"></div>
                                  <div class="hw-fader is-master ${hwAudio.volumePct > 0 ? 'is-active' : 'is-zero'}" style="--pct:${hwAudio.volumePct}%;--frac:${(hwAudio.volumePct / 100).toFixed(3)};">
                                    <div class="hw-fader-well">
                                      <div class="hw-fader-fill"></div>
                                      <div class="hw-fader-ticks"></div>
                                      <div class="hw-fader-rail"></div>
                                      <div class="hw-fader-cap"><span class="hw-fader-needle"></span></div>
                                      <input id="studio-audio-vol" type="range" class="theme-audio-slider hw-fader-input" min="0" max="100" step="2" value="${hwAudio.volumePct}" aria-label="Master sound volume" />
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div class="studio-tuner-block">
                              <div class="studio-tuner-kicker">
                                <span>Live Mac keyboard · switches</span>
                                <span class="mono" data-i18n-skip="1">48 kHz · type any key</span>
                              </div>
                              <div class="studio-chip-row">
                                ${kbList
                                  .map(
                                    ([id, lbl]) =>
                                      `<button type="button" class="studio-chip-btn ${hwAudio.kb === id ? 'active' : ''}" data-pick-audio-kb="${esc(id)}" data-i18n-skip="1">${esc(lbl)}</button>`
                                  )
                                  .join('')}
                              </div>
                              <div class="studio-mac-kbd" aria-label="Full MacBook live test keyboard">
                                ${macKeyRows
                                  .map((row) => {
                                    const totalW = row.reduce((a, k) => a + (k.w || 1), 0);
                                    let cur = 0;
                                    return `<div class="studio-mac-row">${row
                                      .map((k) => {
                                        const w = k.w || 1;
                                        const centerRatio = (cur + w / 2) / totalW;
                                        cur += w;
                                        const pan = ((centerRatio - 0.5) * 0.44).toFixed(2);
                                        return `<button type="button" class="studio-keycap studio-mac-key ${k.mod ? 'is-mod' : ''} ${k.accent ? 'is-accent' : ''}" style="flex:${w} 1 0;" data-studio-key="${esc(k.code)}" data-key-pan="${pan}" data-i18n-skip="1">${esc(k.lbl)}</button>`;
                                      })
                                      .join('')}</div>`;
                                  })
                                  .join('')}
                              </div>
                            </div>

                            <div class="studio-wheel-split">
                              <div class="studio-tuner-block">
                                <div class="studio-tuner-kicker">
                                  <span>Rotary wheels &amp; detents</span>
                                </div>
                                <div class="studio-chip-row">
                                  ${wheelList
                                    .map(
                                      ([id, lbl]) =>
                                        `<button type="button" class="studio-chip-btn ${hwAudio.wheel === id ? 'active' : ''}" data-pick-audio-wheel="${esc(id)}" data-i18n-skip="1">${esc(lbl)}</button>`
                                    )
                                    .join('')}
                                </div>
                              </div>

                              <div class="studio-dial-card">
                                <div class="studio-wheel-outer" id="studio-wheel-outer" title="Drag or scroll to spin rotary encoder">
                                  <div class="studio-wheel-ticks" aria-hidden="true"></div>
                                  <div class="studio-wheel-rotor" id="studio-wheel-rotor" style="transform:rotate(${Math.round(state.studioDialDeg || 0)}deg)"></div>
                                </div>
                                <button type="button" class="studio-spin-btn studio-test-pad" data-audio-test-pad="spin">
                                  <span>Safe spin</span>
                                </button>
                              </div>
                            </div>

                            <div class="studio-sound-map">
                              <div class="studio-tuner-kicker">
                                <span>Sound map</span>
                                <span class="studio-map-hint">Click to audition · pick any sound per action</span>
                              </div>
                              <div class="studio-map-list">
                                ${soundMapRows
                                  .map((row) => {
                                    const curVal = hwAudio.roles?.[row.role] || 'off';
                                    const rowVolPct =
                                      hwAudio.roleVolumePcts && hwAudio.roleVolumePcts[row.role] != null
                                        ? hwAudio.roleVolumePcts[row.role]
                                        : 100;
                                    const opts = ROLE_SOUND_OPTIONS[row.role] || [];
                                    const isRowMuted = curVal === 'off' || rowVolPct <= 0;
                                    return `<div class="studio-map-item ${row.ok ? 'is-ok' : ''} ${isRowMuted ? 'is-off' : ''}">
                                      <button type="button" class="studio-map-play" data-audio-test-pad="${esc(row.pad)}" title="Audition sound">
                                        <span class="studio-map-play-ic" aria-hidden="true">▶</span>
                                        <span class="studio-map-left">
                                          <span class="studio-map-name">${esc(row.name)}</span>
                                          <span class="studio-map-where">${esc(row.where)}</span>
                                        </span>
                                      </button>
                                      <div class="studio-map-vol" title="Volume for ${esc(row.name)}">
                                        <div class="hw-fader is-compact ${rowVolPct > 0 ? 'is-active' : 'is-zero'}" style="--pct:${rowVolPct}%;--frac:${(rowVolPct / 100).toFixed(3)};">
                                          <div class="hw-fader-well">
                                            <div class="hw-fader-fill"></div>
                                            <div class="hw-fader-ticks"></div>
                                            <div class="hw-fader-rail"></div>
                                            <div class="hw-fader-cap"><span class="hw-fader-needle"></span></div>
                                            <input type="range" class="studio-map-vol-slider hw-fader-input" data-role-vol-slider="${esc(row.role)}" data-role-pad="${esc(row.pad)}" min="0" max="100" step="5" value="${rowVolPct}" aria-label="${esc(row.name)} volume" />
                                          </div>
                                        </div>
                                        <span class="mono studio-map-vol-pct" data-i18n-skip="1">${rowVolPct}%</span>
                                      </div>
                                      <div class="studio-map-select-wrap">
                                        <select class="studio-map-select" data-role-sound-select="${esc(row.role)}" aria-label="${esc(row.name)} sound" data-i18n-skip="1">
                                          ${opts
                                            .map((o) => `<option value="${esc(o.id)}" ${curVal === o.id ? 'selected' : ''}>${esc(o.label)}</option>`)
                                            .join('')}
                                        </select>
                                        <span class="studio-map-select-chev" aria-hidden="true">▾</span>
                                      </div>
                                    </div>`;
                                  })
                                  .join('')}
                              </div>
                            </div>
                          </div>`;
}
