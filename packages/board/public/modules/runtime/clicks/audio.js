import { playHardwareTest, setHardwareAudioAuto, setHardwareAudioKeyboard, setHardwareAudioWheel, toggleHardwareAudio } from '../../../hardware-audio.js';
import { render } from '../../stage/render.js';

export function clickAudio(e, t, next) {
  const audioToggleBtn = t.closest('button[data-audio-toggle]');
  if (audioToggleBtn) {
    audioToggleBtn.blur?.();
    toggleHardwareAudio();
    render(true);
    return;
  }

  const audioAutoBtn = t.closest('button[data-audio-auto]');
  if (audioAutoBtn) {
    audioAutoBtn.blur?.();
    setHardwareAudioAuto();
    playHardwareTest('key');
    render(true);
    return;
  }

  const pickKbBtn = t.closest('button[data-pick-audio-kb]');
  if (pickKbBtn) {
    pickKbBtn.blur?.();
    setHardwareAudioKeyboard(pickKbBtn.dataset.pickAudioKb);
    render(true);
    return;
  }

  const pickWhBtn = t.closest('button[data-pick-audio-wheel]');
  if (pickWhBtn) {
    pickWhBtn.blur?.();
    setHardwareAudioWheel(pickWhBtn.dataset.pickAudioWheel);
    render(true);
    return;
  }
  return next();
}
