import { useEffect, useRef, useState } from 'react';
import { Mic, Send, Trash2 } from 'lucide-react';
import Button from '../ui/Button.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { MAX_VOICE_SECONDS, MIN_VOICE_SECONDS, canRecordVoice, formatSecs, pickRecordType } from '../../lib/voice.js';

/**
 * Mic button. Tap to start recording; a bar with timer, cancel and send replaces the button.
 * onSend({ blob, type, secs }) is called with the finished recording.
 */
export default function VoiceRecorder({ disabled, onSend, onRecordingChange }) {
  const toast = useToast();
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const recRef = useRef(null);
  const streamRef = useRef(null);
  const chunks = useRef([]);
  const timer = useRef(null);
  const startedAt = useRef(0);
  const sendAfter = useRef(false);

  const cleanup = () => {
    clearInterval(timer.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recRef.current = null;
    setRecording(false);
    onRecordingChange?.(false);
  };
  useEffect(() => () => {
    sendAfter.current = false;
    try { if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop(); } catch { /* ignore */ }
    clearInterval(timer.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  const stop = (send) => {
    sendAfter.current = send;
    try {
      if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop();
      else cleanup();
    } catch {
      cleanup();
    }
  };

  const start = async () => {
    if (disabled || recording) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = pickRecordType();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      rec.ondataavailable = (e) => { if (e.data?.size) chunks.current.push(e.data); };
      rec.onstop = () => {
        const type = (rec.mimeType || mime || 'audio/webm').split(';')[0];
        const took = Math.round((Date.now() - startedAt.current) / 1000);
        const wantSend = sendAfter.current;
        const blob = new Blob(chunks.current, { type });
        cleanup();
        if (!wantSend) return;
        if (took < MIN_VOICE_SECONDS || !blob.size) return toast('Hold on a little longer to record.', 'info');
        onSend({ blob, type, secs: Math.min(took, MAX_VOICE_SECONDS) });
      };
      recRef.current = rec;
      startedAt.current = Date.now();
      setSecs(0);
      rec.start();
      setRecording(true);
      onRecordingChange?.(true);
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - startedAt.current) / 1000);
        setSecs(s);
        if (s >= MAX_VOICE_SECONDS) stop(true);
      }, 250);
    } catch (err) {
      cleanup();
      toast(err?.name === 'NotAllowedError' ? 'Allow microphone access to record voice notes.' : 'Could not start the microphone.', 'error');
    }
  };

  if (!canRecordVoice()) return null;
  if (!recording) {
    return <Button type="button" variant="ghost" className="!px-2" aria-label="Record voice note" icon={Mic} disabled={disabled} onClick={start} />;
  }
  return (
    <div className="flex items-center gap-2 flex-1 min-w-0 mv-surface rounded-xl px-3 py-1.5">
      <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" aria-hidden />
      <span className="text-sm font-medium tabular-nums flex-1">Recording {formatSecs(secs)} <span className="mv-muted">/ {formatSecs(MAX_VOICE_SECONDS)}</span></span>
      <Button type="button" variant="ghost" icon={Trash2} aria-label="Cancel recording" onClick={() => stop(false)} />
      <Button type="button" icon={Send} aria-label="Send voice note" onClick={() => stop(true)} />
    </div>
  );
}
