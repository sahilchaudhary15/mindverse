export const MAX_VOICE_SECONDS = 60;
export const MIN_VOICE_SECONDS = 1;

/** A voice note is sent as text like [[voice:<path>|<seconds>]]; the audio file sits in a private bucket. */
export const voiceToken = (path, secs) => `[[voice:${path}|${Math.max(1, Math.round(secs))}]]`;

export function parseVoice(text) {
  const m = /^\[\[voice:([A-Za-z0-9\-/._]{1,300})\|(\d{1,3})\]\]$/.exec((text || '').trim());
  return m ? { path: m[1], secs: Number(m[2]) } : null;
}

export const formatSecs = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const RECORD_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
export const pickRecordType = () =>
  (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported ? RECORD_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) : '') || '';
export const canRecordVoice = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

export const EXT_BY_TYPE = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3' };
