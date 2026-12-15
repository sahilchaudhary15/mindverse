import { cn } from '../../lib/utils.js';

const SIZES = { sm: 'w-8 h-8 text-xs', md: 'w-10 h-10 text-sm', lg: 'w-20 h-20 text-2xl' };

export default function Avatar({ name = '?', src, size = 'md', className }) {
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  if (src) {
    return <img src={src} alt={name} className={cn('rounded-full object-cover', SIZES[size], className)} />;
  }
  return (
    <span
      className={cn(
        'rounded-full bg-brand-gradient text-white font-display font-semibold inline-flex items-center justify-center shrink-0',
        SIZES[size],
        className
      )}
      aria-label={name}
    >
      {initial}
    </span>
  );
}
