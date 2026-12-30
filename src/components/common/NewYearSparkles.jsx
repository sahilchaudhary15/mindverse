import { useMemo } from 'react';
import { isNewYearEvent } from '../../lib/newYear.js';

const ITEMS = ['✨', '🎉', '⭐', '🎊', '✨', '🥳'];

/** A few slow falling sparkles over the whole app during the New Year event. Never blocks taps. */
export default function NewYearSparkles() {
  const on = isNewYearEvent();
  const bits = useMemo(
    () => Array.from({ length: 20 }, (_, i) => ({
      left: `${(i * 53 + 7) % 96}%`,
      delay: `${(i * 0.6) % 6}s`,
      dur: `${8 + (i % 5) * 2}s`,
      size: `${18 + (i % 3) * 5}px`,
      ch: ITEMS[i % ITEMS.length],
    })),
    [],
  );
  if (!on) return null;
  return (
    <div className="ny-sparkles" aria-hidden="true">
      {bits.map((b, i) => (
        <span key={i} style={{ left: b.left, animationDelay: b.delay, animationDuration: b.dur, fontSize: b.size }}>{b.ch}</span>
      ))}
    </div>
  );
}
