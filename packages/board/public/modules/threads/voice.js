import { $, esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { formatVoiceTimer } from '../utils/format.js';
import { icon } from '../utils/icons.js';

export const voiceState = {
  status: 'idle', // 'idle' | 'recording' | 'transcribing'
  mode: 'server', // 'server' | 'webspeech'
  targetKey: null, // 'new-pin' | 'reply:<commentId>'
  startedAt: 0,
  elapsedSec: 0,
  mediaRecorder: null,
  speechRecognition: null,
  speechTranscript: '',
  stream: null,
  chunks: [],
  timerId: null,
};

export function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function canUseServerTranscribe() {
  return Boolean(
    state.transcribeAvailable &&
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
  );
}

function isVoiceInputSupported() {
  return canUseServerTranscribe() || Boolean(getSpeechRecognitionCtor());
}

function getVoiceButtonInner(targetKey) {
  if (voiceState.status === 'recording' && voiceState.targetKey === targetKey) {
    return `<span class="mic-pulse-dot" aria-hidden="true"></span><span>${formatVoiceTimer(voiceState.elapsedSec)}</span>${icon('stop', 'ic-sm')}`;
  }
  if (voiceState.status === 'transcribing' && voiceState.targetKey === targetKey) {
    return `<span class="mic-spinner" aria-hidden="true"></span>`;
  }
  return icon('mic', 'ic-sm');
}

export function renderVoiceButtonHtml(targetKey) {
  if (!isVoiceInputSupported()) return '';
  const isRec = voiceState.status === 'recording' && voiceState.targetKey === targetKey;
  const isTr = voiceState.status === 'transcribing' && voiceState.targetKey === targetKey;
  const cls = ['btn', 'btn-ghost', 'btn-mic', isRec ? 'is-recording' : '', isTr ? 'is-transcribing' : '']
    .filter(Boolean)
    .join(' ');
  const label = isRec
    ? 'Stop voice input'
    : isTr
      ? 'Transcribing speech...'
      : state.transcribeAvailable
        ? 'Voice note'
        : 'Voice note (Web Speech)';
  return `<button type="button" class="${cls}" data-voice-target="${esc(targetKey)}" aria-label="${esc(label)}" title="${esc(label)}">${getVoiceButtonInner(targetKey)}</button>`;
}

export function updateVoiceButtonsDom() {
  document.querySelectorAll('[data-voice-target]').forEach((btn) => {
    const key = btn.dataset.voiceTarget;
    const isRec = voiceState.status === 'recording' && voiceState.targetKey === key;
    const isTr = voiceState.status === 'transcribing' && voiceState.targetKey === key;
    btn.classList.toggle('is-recording', isRec);
    btn.classList.toggle('is-transcribing', isTr);
    btn.innerHTML = getVoiceButtonInner(key);
    btn.title = isRec ? 'Stop voice input' : isTr ? 'Transcribing speech...' : 'Voice note';
  });
}

function findVoiceTargetTextarea(targetKey) {
  if (targetKey === 'new-pin') return $('new-pin-text');
  if (targetKey && targetKey.startsWith('reply:')) {
    const cid = targetKey.slice('reply:'.length);
    const popEl = document.querySelector(`.pin-thread-popover [data-reply-form="${CSS.escape(cid)}"] textarea`);
    if (popEl) return popEl;
    return document.querySelector(`[data-reply-form="${CSS.escape(cid)}"] textarea`);
  }
  return null;
}

export function autoResizeTextarea(el) {
  if (!el || el.tagName !== 'TEXTAREA') return;
  if (!el.classList.contains('reply-textarea')) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(120, Math.max(28, el.scrollHeight))}px`;
}

export function insertNewlineAtCursor(el) {
  if (!el) return;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  el.value = `${el.value.slice(0, start)}\n${el.value.slice(end)}`;
  el.selectionStart = el.selectionEnd = start + 1;
  autoResizeTextarea(el);
}

export function insertVoiceText(targetKey, text) {
  const el = findVoiceTargetTextarea(targetKey);
  if (!el) return;
  const clean = String(text || '').trim();
  if (!clean) return;
  const cur = el.value;
  const sep = cur && !/\s$/.test(cur) ? ' ' : '';
  el.value = `${cur}${sep}${clean}`;
  autoResizeTextarea(el);
  el.focus({ preventScroll: true });
  try {
    el.setSelectionRange(el.value.length, el.value.length);
  } catch {
    // ignore
  }
}

export function stopVoiceStream() {
  if (voiceState.timerId) {
    clearInterval(voiceState.timerId);
    voiceState.timerId = null;
  }
  if (voiceState.stream) {
    for (const tr of voiceState.stream.getTracks()) {
      try {
        tr.stop();
      } catch {
        // ignore
      }
    }
    voiceState.stream = null;
  }
}

export function pickAudioMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
  for (const mt of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mt)) {
      return mt;
    }
  }
  return '';
}
