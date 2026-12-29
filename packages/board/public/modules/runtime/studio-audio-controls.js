import { getHardwareAudioState, playHardwareTest, preloadAudioPack, setHardwareRoleSound, setHardwareRoleVolume, toggleHardwareAudio } from '../../hardware-audio.js';
import { $, toast } from '../core/dom.js';
import { state } from '../core/store.js';
import { replayThinruleLogoMark } from '../stage/brand.js';
import { renderTopbar } from '../stage/topbar.js';

export function bindStudioAudioControls() {
  // Interactive MacBook live keyboard, machined rotary encoder, Vernier faders, and right-click/M mute
  let studioActiveKeyEl = null;
  let studioDialDrag = null;

  document.addEventListener('input', (e) => {
    const roleVol = e.target?.closest?.('[data-role-vol-slider]');
    if (roleVol) {
      const role = roleVol.dataset.roleVolSlider;
      const pct = Math.max(0, Math.min(100, Number(roleVol.value) || 0));
      const fader = roleVol.closest('.hw-fader');
      if (fader) {
        fader.style.setProperty('--pct', `${pct}%`);
        fader.style.setProperty('--frac', (pct / 100).toFixed(3));
        fader.classList.toggle('is-active', pct > 0);
        fader.classList.toggle('is-zero', pct <= 0);
      }
      if (role) {
        setHardwareRoleVolume(role, pct / 100);
        const itemEl = roleVol.closest('.studio-map-item');
        const pctEl = itemEl?.querySelector('.studio-map-vol-pct');
        if (pctEl) pctEl.textContent = `${pct}%`;
        const selVal = itemEl?.querySelector('[data-role-sound-select]')?.value || '';
        if (itemEl) itemEl.classList.toggle('is-off', selVal === 'off' || pct <= 0);
        const oled = $('studio-oled-ev');
        if (oled) oled.textContent = `${role.toUpperCase()} VOL · ${pct}%`;
      }
      return;
    }
    const slider = e.target?.closest?.('.theme-audio-slider');
    if (slider) {
      const pct = Math.max(0, Math.min(100, Number(slider.value) || 0));
      const fader = slider.closest('.hw-fader');
      if (fader) {
        fader.style.setProperty('--pct', `${pct}%`);
        fader.style.setProperty('--frac', (pct / 100).toFixed(3));
        fader.classList.toggle('is-active', pct > 0);
        fader.classList.toggle('is-zero', pct <= 0);
      }
      const knob = $('studio-vol-knob');
      if (knob) knob.style.transform = `rotate(${Math.round((pct / 100) * 240 - 120)}deg)`;
      const oled = $('studio-oled-ev');
      if (oled) oled.textContent = `VOLUME · ${pct}%`;
    }
  });

  document.addEventListener('change', (e) => {
    const roleVol = e.target?.closest?.('[data-role-vol-slider]');
    if (roleVol) {
      const pad = roleVol.dataset.rolePad || 'key';
      const pct = Math.max(0, Math.min(100, Number(roleVol.value) || 0));
      if (pct > 0) playHardwareTest(pad);
      return;
    }
    const roleSel = e.target?.closest?.('[data-role-sound-select]');
    if (roleSel) {
      const role = roleSel.dataset.roleSoundSelect;
      const val = roleSel.value;
      if (role && val) {
        setHardwareRoleSound(role, val);
        state.studioLastEvent = `${role.toUpperCase()} · ${val.replace(/_/g, ' ').toUpperCase()}`;
        renderTopbar();
      }
    }
  });

  document.addEventListener('pointerdown', (e) => {
    const keyBtn = e.target?.closest?.('.studio-keycap[data-studio-key]');
    if (keyBtn) {
      e.stopPropagation();
      const code = keyBtn.dataset.studioKey || 'KeyF';
      keyBtn.classList.add('is-down');
      studioActiveKeyEl = keyBtn;
      const pan = Number(keyBtn.dataset.keyPan || 0);
      playHardwareTest('key', { code, pan });
      state.studioLastEvent = `KEY · ${keyBtn.textContent.trim().toUpperCase()} · ${getHardwareAudioState().kbShort.toUpperCase()}`;
      const oled = $('studio-oled-ev');
      if (oled) oled.textContent = state.studioLastEvent;
      return;
    }
    const wheelOuter = e.target?.closest?.('#studio-wheel-outer');
    if (wheelOuter) {
      e.preventDefault();
      e.stopPropagation();
      const r = wheelOuter.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const startAngle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
      studioDialDrag = {
        cx,
        cy,
        lastAngle: startAngle,
        deg: state.studioDialDeg || 0,
        lastTickIdx: Math.floor((state.studioDialDeg || 0) / 15),
      };
    }
  });

  document.addEventListener('pointermove', (e) => {
    if (!studioDialDrag) return;
    const curAngle = (Math.atan2(e.clientY - studioDialDrag.cy, e.clientX - studioDialDrag.cx) * 180) / Math.PI;
    let delta = curAngle - studioDialDrag.lastAngle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    studioDialDrag.lastAngle = curAngle;
    studioDialDrag.deg += delta;
    state.studioDialDeg = studioDialDrag.deg;
    const rotor = $('studio-wheel-rotor');
    if (rotor) rotor.style.transform = `rotate(${Math.round(studioDialDrag.deg)}deg)`;
    const tickIdx = Math.floor(studioDialDrag.deg / 15);
    if (tickIdx !== studioDialDrag.lastTickIdx) {
      studioDialDrag.lastTickIdx = tickIdx;
      const rate = 0.94 + (Math.abs(tickIdx % 12) / 12) * 0.16;
      playHardwareTest('detent', { rate, pan: 0.08 });
      state.studioLastEvent = `ENCODER · ${((Math.round(studioDialDrag.deg) % 360) + 360) % 360}°`;
      const oled = $('studio-oled-ev');
      if (oled) oled.textContent = state.studioLastEvent;
    }
  });

  const releaseStudioAudioPointer = () => {
    if (studioActiveKeyEl) {
      const code = studioActiveKeyEl.dataset.studioKey || 'KeyF';
      studioActiveKeyEl.classList.remove('is-down');
      playHardwareTest('keyUp', { code, pan: 0.04 });
      studioActiveKeyEl = null;
    }
    studioDialDrag = null;
  };

  document.addEventListener('pointerup', releaseStudioAudioPointer);
  document.addEventListener('pointercancel', releaseStudioAudioPointer);

  document.addEventListener(
    'wheel',
    (e) => {
      const wheelOuter = e.target?.closest?.('#studio-wheel-outer');
      if (!wheelOuter) return;
      e.preventDefault();
      const step = e.deltaY > 0 ? 15 : -15;
      state.studioDialDeg = (state.studioDialDeg || 0) + step;
      const rotor = $('studio-wheel-rotor');
      if (rotor) rotor.style.transform = `rotate(${Math.round(state.studioDialDeg)}deg)`;
      playHardwareTest('detent', { rate: step > 0 ? 1.04 : 0.94, pan: 0.08 });
      state.studioLastEvent = `ENCODER · ${((Math.round(state.studioDialDeg) % 360) + 360) % 360}°`;
      const oled = $('studio-oled-ev');
      if (oled) oled.textContent = state.studioLastEvent;
    },
    { passive: false }
  );

  document.addEventListener('contextmenu', (e) => {
    const audioRailBtn = e.target?.closest?.('[data-open-studio-tab="audio"]');
    if (audioRailBtn) {
      e.preventDefault();
      e.stopPropagation();
      const nextAudio = toggleHardwareAudio();
      state.studioLastEvent = nextAudio.active ? `SOUND ON · ${nextAudio.mixLabel.toUpperCase()}` : 'SOUND MUTED';
      renderTopbar();
      toast(nextAudio.active ? `Sound: ON (${nextAudio.mixLabel})` : 'Sound: Muted');
    }
  });

  document.addEventListener('keydown', (e) => {
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT' || document.activeElement?.isContentEditable) return;
    if (state.openPopover === 'studio' && state.studioTab === 'audio' && !e.metaKey && !e.ctrlKey && !e.altKey && e.key !== 'Escape') {
      const code = e.code || 'KeyF';
      const matchCap = typeof CSS !== 'undefined' && CSS.escape ? document.querySelector(`.studio-keycap[data-studio-key="${CSS.escape(code)}"]`) : null;
      if (matchCap) {
        matchCap.classList.add('is-down');
        const pan = Number(matchCap.dataset.keyPan || 0);
        playHardwareTest('key', { code, pan });
        state.studioLastEvent = `KEY · ${matchCap.textContent.trim().toUpperCase()} · ${getHardwareAudioState().kbShort.toUpperCase()}`;
        const oled = $('studio-oled-ev');
        if (oled) oled.textContent = state.studioLastEvent;
        return;
      }
    }
    if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'm' || e.key === 'M')) {
      const nextAudio = toggleHardwareAudio();
      state.studioLastEvent = nextAudio.active ? `SOUND ON · ${nextAudio.mixLabel.toUpperCase()}` : 'SOUND MUTED';
      renderTopbar();
      toast(nextAudio.active ? `Sound: ON (${nextAudio.mixLabel})` : 'Sound: Muted');
    }
  });

  document.addEventListener('keyup', (e) => {
    if (state.openPopover !== 'studio' || state.studioTab !== 'audio') return;
    if (e.key === 'Escape') return;
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
    const code = e.code || 'KeyF';
    const matchCap = typeof CSS !== 'undefined' && CSS.escape ? document.querySelector(`.studio-keycap[data-studio-key="${CSS.escape(code)}"]`) : null;
    if (matchCap) {
      const pan = Number(matchCap.dataset.keyPan || 0);
      playHardwareTest('keyUp', { code, pan });
      matchCap.classList.remove('is-down');
    }
  });

  document.addEventListener(
    'pointerover',
    (e) => {
      const brandBtn = e.target?.closest?.('.vp-brand-btn');
      if (brandBtn && (!e.relatedTarget || !brandBtn.contains(e.relatedTarget))) {
        const svg = brandBtn.querySelector('.tr-anim-logo');
        if (svg) replayThinruleLogoMark(svg);
      }
      const kbBtn = e.target?.closest?.('[data-pick-audio-kb]');
      if (kbBtn) {
        preloadAudioPack('kb', kbBtn.dataset.pickAudioKb);
        return;
      }
      const whBtn = e.target?.closest?.('[data-pick-audio-wheel]');
      if (whBtn) {
        preloadAudioPack('wheel', whBtn.dataset.pickAudioWheel);
      }
    },
    { passive: true }
  );
}
