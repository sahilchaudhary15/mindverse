import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { formatSecs } from '../../lib/voice.js';
import { voiceUrl } from '../../services/voiceService.js';

/** Plays one voice note. The signed link is fetched only when you press play. */
export default function VoiceMessage({ path, secs }) {
  const audio = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => () => { audio.current?.pause(); }, []);

  const toggle = async () => {
    try {
      if (!audio.current) {
        setLoading(true);
        const a = new Audio(await voiceUrl(path));
        a.preload = 'auto';
        a.ontimeupdate = () => setNow(a.currentTime);
        a.onended = () => { setPlaying(false); setNow(0); };
        a.onpause = () => setPlaying(false);
        a.onplay = () => setPlaying(true);
        audio.current = a;
        setLoading(false);
      }
      if (audio.current.paused) await audio.current.play();
      else audio.current.pause();
    } catch {
      setLoading(false);
      setFailed(true);
    }
  };

  const pct = secs ? Math.min(100, (now / secs) * 100) : 0;
  return (
    <div className="flex items-center gap-2.5 min-w-[11rem]" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={toggle} disabled={loading} aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className="w-9 h-9 shrink-0 rounded-full bg-black/20 flex items-center justify-center">
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>
      <div className="flex-1 min-w-0">
        <div className="h-1.5 rounded-full bg-black/20 overflow-hidden"><div className="h-full bg-current opacity-80" style={{ width: `${pct}%` }} /></div>
        <div className="text-[11px] opacity-80 mt-1 tabular-nums">{failed ? 'Could not play' : playing || now ? `${formatSecs(now)} / ${formatSecs(secs)}` : formatSecs(secs)}</div>
      </div>
    </div>
  );
}
