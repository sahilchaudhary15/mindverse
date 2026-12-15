import { cn } from '../../lib/utils.js';

export default function Tabs({ tabs, value, onChange, className }) {
  return (
    <div className={cn('flex gap-1 overflow-x-auto no-scrollbar pb-1', className)} role="tablist">
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={cn(
              'whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition-all',
              active ? 'bg-brand-gradient text-white shadow-glow' : 'mv-surface mv-muted hover:border-brand-purple'
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
