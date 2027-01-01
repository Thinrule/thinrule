import { toast } from '../core/dom.js';
import { state } from '../core/store.js';
import {
  getSpeechRecognitionCtor, insertVoiceText, pickAudioMimeType, stopVoiceStream,
  updateVoiceButtonsDom, voiceState,
} from './voice.js';

export async function toggleVoiceRecording(targetKey) {
  if (voiceState.status === 'transcribing') return;
  if (voiceState.status === 'recording') {
    if (voiceState.mode === 'webspeech' && voiceState.speechRecognition) {
      try {
        voiceState.speechRecognition.stop();
      } catch {
        stopVoiceStream();
        voiceState.speechRecognition = null;
        voiceState.status = 'idle';
        voiceState.targetKey = null;
        updateVoiceButtonsDom();
      }
      return;
    }
    const rec = voiceState.mediaRecorder;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      stopVoiceStream();
      voiceState.status = 'idle';
      voiceState.targetKey = null;
      updateVoiceButtonsDom();
    }
    return;
  }

  // When server BYOK transcription is unavailable, use browser Web Speech API directly (never hit 503)
  if (!state.transcribeAvailable) {
    const SpeechRec = getSpeechRecognitionCtor();
    if (!SpeechRec) {
      toast('Voice input is not supported in this browser');
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language || 'en-US';

      voiceState.status = 'recording';
      voiceState.mode = 'webspeech';
      voiceState.targetKey = targetKey;
      voiceState.startedAt = Date.now();
      voiceState.elapsedSec = 0;
      voiceState.speechRecognition = recognition;
      voiceState.speechTranscript = '';

      let latestInterim = '';
      recognition.onresult = (ev) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          const text = String(res?.[0]?.transcript || '').trim();
          if (!text) continue;
          if (res.isFinal) finalChunk += (finalChunk ? ' ' : '') + text;
          else interimChunk += (interimChunk ? ' ' : '') + text;
        }
        if (finalChunk) {
          voiceState.speechTranscript = [voiceState.speechTranscript, finalChunk].filter(Boolean).join(' ');
        }
        latestInterim = interimChunk;
      };

      recognition.onerror = (ev) => {
        const code = ev?.error || 'error';
        if (code !== 'aborted' && code !== 'no-speech') {
          toast(`Voice input error: ${code}`);
        }
      };

      recognition.onend = () => {
        const capturedTarget = voiceState.targetKey;
        const transcript = [voiceState.speechTranscript, latestInterim].filter(Boolean).join(' ').trim();
        stopVoiceStream();
        voiceState.speechRecognition = null;
        voiceState.speechTranscript = '';
        voiceState.status = 'idle';
        voiceState.targetKey = null;
        updateVoiceButtonsDom();
        if (transcript) {
          insertVoiceText(capturedTarget, transcript);
        }
      };

      voiceState.timerId = setInterval(() => {
        voiceState.elapsedSec = Math.floor((Date.now() - voiceState.startedAt) / 1000);
        updateVoiceButtonsDom();
      }, 500);
      recognition.start();
      updateVoiceButtonsDom();
    } catch (err) {
      stopVoiceStream();
      voiceState.speechRecognition = null;
      voiceState.status = 'idle';
      voiceState.targetKey = null;
      updateVoiceButtonsDom();
      toast(`Voice input unavailable: ${err.message}`);
    }
    return;
  }

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof MediaRecorder === 'undefined') {
    toast('Browser does not support microphone recording');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = pickAudioMimeType();
    const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    voiceState.status = 'recording';
    voiceState.mode = 'server';
    voiceState.targetKey = targetKey;
    voiceState.startedAt = Date.now();
    voiceState.elapsedSec = 0;
    voiceState.stream = stream;
    voiceState.mediaRecorder = rec;
    voiceState.chunks = [];
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) voiceState.chunks.push(ev.data);
    };
    rec.onstop = async () => {
      const capturedTarget = voiceState.targetKey;
      const blobType = (rec.mimeType || mimeType || 'audio/webm').split(';')[0].trim();
      const blob = new Blob(voiceState.chunks, { type: blobType });
      stopVoiceStream();
      voiceState.mediaRecorder = null;
      voiceState.chunks = [];
      if (blob.size < 32) {
        voiceState.status = 'idle';
        voiceState.targetKey = null;
        updateVoiceButtonsDom();
        toast('Recording too short');
        return;
      }
      voiceState.status = 'transcribing';
      updateVoiceButtonsDom();
      try {
        const res = await fetch('./api/transcribe', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': blobType },
          body: blob,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        voiceState.status = 'idle';
        voiceState.targetKey = null;
        updateVoiceButtonsDom();
        if (data.text) {
          insertVoiceText(capturedTarget, data.text);
        } else {
          toast('No speech detected');
        }
      } catch (err) {
        voiceState.status = 'idle';
        voiceState.targetKey = null;
        updateVoiceButtonsDom();
        toast(`Microphone error: ${err.message}`);
      }
    };
    voiceState.timerId = setInterval(() => {
      voiceState.elapsedSec = Math.floor((Date.now() - voiceState.startedAt) / 1000);
      updateVoiceButtonsDom();
    }, 500);
    rec.start();
    updateVoiceButtonsDom();
  } catch (err) {
    stopVoiceStream();
    voiceState.status = 'idle';
    voiceState.targetKey = null;
    updateVoiceButtonsDom();
    toast(`Microphone access denied: ${err.message}`);
  }
}
