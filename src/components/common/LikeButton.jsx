import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { friendlyError } from '../../lib/api.js';
import { cn } from '../../lib/utils.js';
import { getLikeState, setLike } from '../../services/socialService.js';
import useRequireAuth from './useRequireAuth.js';

/**
 * Like toggle with optimistic update. Pass `initial` ({count, liked}) when the parent
 * already loaded like state in a batch, otherwise the button loads its own.
 */
export default function LikeButton({ type, id, initial, className }) {
  const { user } = useAuth();
  const toast = useToast();
  const guard = useRequireAuth();
  const [state, setState] = useState(initial || { count: 0, liked: false });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initial) {
      setState(initial);
      return undefined;
    }
    let live = true;
    getLikeState(type, [id])
      .then((m) => live && setState(m[id]))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [type, id, initial?.count, initial?.liked, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = async () => {
    if (busy || !guard('like this')) return;
    const prev = state;
    const next = { liked: !prev.liked, count: Math.max(0, prev.count + (prev.liked ? -1 : 1)) };
    setState(next);
    setBusy(true);
    try {
      await setLike(user.id, type, id, next.liked);
    } catch (err) {
      setState(prev);
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={state.liked}
      aria-label={state.liked ? 'Unlike' : 'Like'}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-all active:scale-95',
        state.liked ? 'bg-rose-500/15 text-rose-500' : 'mv-surface mv-muted hover:border-rose-400',
        className
      )}
    >
      <Heart className={cn('w-4 h-4', state.liked && 'fill-current')} />
      <span>{state.count}</span>
    </button>
  );
}
