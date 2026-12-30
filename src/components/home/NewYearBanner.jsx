import { useEffect, useState } from 'react';
import { PartyPopper } from 'lucide-react';
import { celebrate, fx } from '../../lib/feedback.js';
import { applyNyTheme, countdownParts, isBeforeNewYear, isNewYearEvent, nyThemeWanted, setNyTheme } from '../../lib/newYear.js';

const SEEN = 'mv_ny27_seen';

function Box({ v, label }) {
  return (
    <div className="flex-1 rounded-2xl bg-white/15 backdrop-blur py-2 text-center">
      <div className="font-display font-extrabold text-2xl tabular-nums leading-none">{String(v).padStart(2, '0')}</div>
      <div className="text-[10px] uppercase tracking-wide text-white/75 mt-1">{label}</div>
    </div>
  );
}

/** Limited-time New Year 2027 card: countdown, then a greeting. Disappears by itself after 6 Jan. */
export default function NewYearBanner() {
  const [now, setNow] = useState(Date.now());
  const before = isBeforeNewYear(now);
  const [themeOn, setThemeOn] = useState(nyThemeWanted());
  useEffect(() => { applyNyTheme(); }, [now]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), before ? 1000 : 60000);
    return () => clearInterval(id);
  }, [before]);

  // Confetti at midnight if the app is open, otherwise once on the first visit after midnight.
  useEffect(() => {
    if (before || !isNewYearEvent(now)) return;
    try {
      if (localStorage.getItem(SEEN)) return;
      localStorage.setItem(SEEN, '1');
    } catch { /* ignore */ }
    fx.levelUp();
    celebrate();
    setTimeout(celebrate, 900);
    setTimeout(celebrate, 1800);
  }, [before, now]);

  if (!isNewYearEvent(now)) return null;
  const t = countdownParts(now);
  return (
    <section
      className="animate-fade-up relative overflow-hidden rounded-[28px] p-5 text-white shadow-lg"
      style={{ background: 'linear-gradient(135deg, #3b1d6e 0%, #7a2c8f 50%, #f59e0b 120%)' }}
      aria-label="New Year 2027"
    >
      <div className="pointer-events-none absolute -right-8 -top-8 w-44 h-44 rounded-full opacity-40 blur-3xl bg-amber-300" aria-hidden="true" />
      <div className="relative">
        <p className="text-xs font-semibold tracking-widest text-amber-200 flex items-center gap-1.5"><PartyPopper className="w-4 h-4" /> NEW YEAR 2027</p>
        {before ? (
          <>
            <h2 className="text-xl font-bold mt-1 mb-3">New Year starts in</h2>
            <div className="flex gap-2" role="timer" aria-live="off">
              <Box v={t.days} label="days" />
              <Box v={t.hours} label="hours" />
              <Box v={t.minutes} label="min" />
              <Box v={t.seconds} label="sec" />
            </div>
            <p className="text-xs text-white/75 mt-3">Special New Year stickers are live in chat.</p>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold mt-1">Happy New Year 2027! 🎉</h2>
            <p className="text-sm text-white/85 mt-1">Send the special New Year stickers in chat and posts. This event ends on 6 January.</p>
          </>
        )}
        <button
          type="button"
          onClick={() => { const v = !themeOn; setThemeOn(v); setNyTheme(v); }}
          aria-pressed={themeOn}
          className="mt-3 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold active:scale-95 transition"
        >
          {themeOn ? 'Festive theme: On' : 'Festive theme: Off'}
        </button>
      </div>
    </section>
  );
}
