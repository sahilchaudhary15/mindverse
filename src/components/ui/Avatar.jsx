import { cn } from '../../lib/utils.js';
import { isPreset, parsePreset, presetForName } from '../../lib/avatars.js';

const SIZES = { sm: 'w-8 h-8 text-base', md: 'w-10 h-10 text-xl', lg: 'w-20 h-20 text-4xl' };

export default function Avatar({ name = '?', src, size = 'md', className }) {
  // A real photo wins. Otherwise show the chosen preset, or one picked from the name.
  if (src && !isPreset(src)) {
    return <img src={src} alt={name} className={cn('rounded-full object-cover', SIZES[size], className)} />;
  }
  const { emoji, background } = parsePreset(isPreset(src) ? src : presetForName(name));
  return (
    <span
      className={cn('rounded-full inline-flex items-center justify-center shrink-0 leading-none', SIZES[size], className)}
      style={{ background }}
      role="img"
      aria-label={name}
    >
      {emoji}
    </span>
  );
}
