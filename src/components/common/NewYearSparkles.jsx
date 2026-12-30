import { useMemo } from 'react';
import { isNewYearEvent } from '../../lib/newYear.js';

const EMOJI = ['✨', '🎉', '⭐', '🎊', '🥳', '✨', '💫'];
const COLORS = ['#fbbf24', '#f472b6', '#a78bfa', '#34d399', '#60a5fa', '#fb923c'];

// Small seeded generator so the layout looks random but stays the same during a visit.
function rng(seed) {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
}

/** Slow, scattered falling sparkles and confetti for the New Year event. Never blocks taps. */
export default function NewYearSparkles() {
  const on = isNewYearEvent();
  const bits = useMemo(() => {
    const r = rng(2027);
    return Array.from({ length: 26 }, (_, i) => {
      const dur = 9 + r() * 9;
      const confetti = i % 3 === 0;
      return {
        left: `${3 + r() * 94}%`,
        // Negative delay: pieces are already spread over the screen when the page opens.
        delay: `${-r() * dur}s`,
        dur: `${dur}s`,
        sway: `${(r() < 0.5 ? -1 : 1) * (14 + r() * 36)}px`,
        spin: `${(r() < 0.5 ? -1 : 1) * (180 + r() * 360)}deg`,
        size: confetti ? 7 + r() * 6 : 14 + r() * 14,
        confetti,
        color: COLORS[i % COLORS.length],
        ch: EMOJI[i % EMOJI.length],
        round: r() < 0.4,
      };
    });
  }, []);
  if (!on) return null;
  return (
    <div className="ny-sparkles" aria-hidden="true">
      {bits.map((b, i) => (
        <span
          key={i}
          className={b.confetti ? 'ny-bit' : 'ny-emoji'}
          style={{
            left: b.left,
            animationDelay: b.delay,
            animationDuration: b.dur,
            '--sway': b.sway,
            '--spin': b.spin,
            ...(b.confetti
              ? { width: b.size, height: b.size * (b.round ? 1 : 0.5), background: b.color, borderRadius: b.round ? '50%' : 2 }
              : { fontSize: b.size }),
          }}
        >
          {b.confetti ? '' : b.ch}
        </span>
      ))}
    </div>
  );
}
