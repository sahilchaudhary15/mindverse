import { levelFromXp, xpForLevel } from '../../lib/constants.js';

export default function XPBar({ xp = 0 }) {
  const level = levelFromXp(xp);
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const pct = Math.min(100, Math.round(((xp - floor) / (next - floor)) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm mb-1.5">
        <span className="font-semibold">Level {level}</span>
        <span className="mv-muted">
          {xp} / {next} XP
        </span>
      </div>
      <div className="h-2 rounded-full mv-surface-2 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-brand-gradient transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
