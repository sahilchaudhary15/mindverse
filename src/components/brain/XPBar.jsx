import { Zap } from 'lucide-react';
import { levelFromXp, xpForLevel } from '../../lib/constants.js';

/** Level badge, progress bar with percentage, and how much XP is left for the next level. */
export default function XPBar({ xp = 0 }) {
  const level = levelFromXp(xp);
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const into = Math.max(0, xp - floor);
  const span = Math.max(1, next - floor);
  const pct = Math.min(100, Math.round((into / span) * 100));
  const left = Math.max(0, next - xp);
  return (
    <div>
      <div className="flex items-center gap-3 mb-2.5">
        <span className="grid place-items-center w-11 h-11 rounded-full bg-brand-purple text-white font-display font-extrabold text-lg shadow-glow shrink-0" aria-label={`Level ${level}`}>
          {level}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-tight">Level {level}</p>
          <p className="text-xs mv-muted inline-flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-brand-purple" /> {xp.toLocaleString()} XP total
          </p>
        </div>
        <span className="text-sm font-bold text-brand-purple tabular-nums">{pct}%</span>
      </div>
      <div
        className="relative h-3.5 rounded-full overflow-hidden border-[1.5px] mv-border bg-[color:var(--surface)]"
        role="progressbar"
        aria-label="Progress to next level"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="h-full rounded-full bg-brand-purple transition-all duration-500" style={{ width: `${Math.max(pct, 4)}%` }} />
      </div>
      <div className="flex justify-between mt-1.5 text-xs mv-muted tabular-nums">
        <span>{floor} XP</span>
        <span className="font-semibold">{left} XP to Level {level + 1}</span>
        <span>{next} XP</span>
      </div>
    </div>
  );
}
