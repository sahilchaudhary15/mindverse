import { useBadges } from '../../context/BadgeContext.jsx';

/** Small count bubble for the nav. `kind` is 'messages' or 'notifications'. */
export default function UnreadDot({ kind, className = '' }) {
  const n = useBadges()[kind] || 0;
  if (!n) return null;
  return (
    <span
      className={`min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-semibold inline-flex items-center justify-center ${className}`}
      aria-label={`${n} unread`}
    >
      {n > 99 ? '99+' : n}
    </span>
  );
}
