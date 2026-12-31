import { useCallback, useMemo, useState } from 'react';
import { fx } from '../../lib/feedback.js';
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
// Master switch: the falling sparkles are OFF until this is set to true (the owner will say when to start).
export const SPARKLES_ENABLED = false;

export default function NewYearSparkles() {
  const on = SPARKLES_ENABLED && isNewYearEvent();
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
  const [gone, setGone] = useState({});
  const [bursts, setBursts] = useState([]);

  // Tap a sparkle and it bursts like a cracker, then a new one drops in a few seconds later.
  const pop = useCallback((i, b, e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const id = `${i}-${Date.now()}`;
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const colors = b.confetti ? [b.color, '#fbbf24', '#fff'] : COLORS;
    const parts = Array.from({ length: 16 }, (_, k) => {
      const ang = (k / 16) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 36 + Math.random() * 46;
      return { dx: Math.cos(ang) * dist, dy: Math.sin(ang) * dist, c: colors[k % colors.length], s: 4 + Math.random() * 4 };
    });
    fx.pop();
    setBursts((list) => [...list, { id, x, y, parts }]);
    setGone((g) => ({ ...g, [i]: true }));
    setTimeout(() => setBursts((list) => list.filter((q) => q.id !== id)), 900);
    setTimeout(() => setGone((g) => ({ ...g, [i]: false })), 6000);
  }, []);

  if (!on) return null;
  return (
    <div className="ny-sparkles" aria-hidden="true">
      {bursts.map((q) => (
        <span key={q.id} className="ny-burst" style={{ left: q.x, top: q.y }}>
          {q.parts.map((p, k) => (
            <i key={k} style={{ '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, width: p.s, height: p.s, background: p.c }} />
          ))}
        </span>
      ))}
      {bits.map((b, i) => (
        <span
          key={i}
          onPointerDown={(e) => { e.stopPropagation(); pop(i, b, e); }}
          className={b.confetti ? 'ny-bit' : 'ny-emoji'}
          style={{
            display: gone[i] ? 'none' : undefined,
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
