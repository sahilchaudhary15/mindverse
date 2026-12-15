import { cn } from '../../lib/utils.js';

const FIELD =
  'w-full rounded-xl mv-surface px-4 py-2.5 text-sm placeholder:text-[color:var(--muted)] focus:border-brand-purple transition-colors';

export function Input({ label, error, className, id, ...props }) {
  const fid = id || props.name;
  return (
    <label className="block" htmlFor={fid}>
      {label && <span className="block text-sm font-medium mb-1.5">{label}</span>}
      <input id={fid} className={cn(FIELD, error && 'border-rose-500', className)} {...props} />
      {error && <span className="block text-xs text-rose-500 mt-1">{error}</span>}
    </label>
  );
}

export function Textarea({ label, error, className, id, rows = 4, ...props }) {
  const fid = id || props.name;
  return (
    <label className="block" htmlFor={fid}>
      {label && <span className="block text-sm font-medium mb-1.5">{label}</span>}
      <textarea id={fid} rows={rows} className={cn(FIELD, 'resize-y', error && 'border-rose-500', className)} {...props} />
      {error && <span className="block text-xs text-rose-500 mt-1">{error}</span>}
    </label>
  );
}

export function Select({ label, options, className, id, ...props }) {
  const fid = id || props.name;
  return (
    <label className="block" htmlFor={fid}>
      {label && <span className="block text-sm font-medium mb-1.5">{label}</span>}
      <select id={fid} className={cn(FIELD, className)} {...props}>
        {options.map((o) => {
          const opt = typeof o === 'string' ? { value: o, label: o } : o;
          return (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          );
        })}
      </select>
    </label>
  );
}
