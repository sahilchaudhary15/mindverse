import { cn } from '../../lib/utils.js';

const TONES = {
  purple: 'bg-brand-purple/15 text-brand-purple',
  blue: 'bg-brand-blue/15 text-sky-500 dark:text-brand-blue',
  emerald: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  sky: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
  fuchsia: 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-400',
  amber: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  rose: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
  neutral: 'mv-surface-2 mv-muted',
};

export default function Badge({ tone = 'purple', icon: Icon, className, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
        TONES[tone],
        className
      )}
    >
      {Icon && <Icon className="w-3 h-3" />}
      {children}
    </span>
  );
}
