import { useEffect, useState } from 'react';
import { Bookmark } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { friendlyError } from '../../lib/api.js';
import { cn } from '../../lib/utils.js';
import { getBookmarkState, getPostSaved, setBookmark, setPostSaved } from '../../services/socialService.js';
import useRequireAuth from './useRequireAuth.js';

/** Save-for-later toggle. type: 'discovery' | 'scenario' | 'mystery' | 'post'. */
export default function BookmarkButton({ type, id, initial, label = false, className }) {
  const { user, isAuthed } = useAuth();
  const toast = useToast();
  const guard = useRequireAuth();
  const [saved, setSaved] = useState(!!initial);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initial !== undefined) {
      setSaved(!!initial);
      return undefined;
    }
    if (!isAuthed) {
      setSaved(false);
      return undefined;
    }
    let live = true;
    const load = type === 'post' ? getPostSaved([id]) : getBookmarkState(type, [id]);
    load.then((set) => live && setSaved(set.has(id))).catch(() => {});
    return () => {
      live = false;
    };
  }, [type, id, initial, isAuthed]);

  const toggle = async () => {
    if (busy || !guard('save this')) return;
    const next = !saved;
    setSaved(next);
    setBusy(true);
    try {
      if (type === 'post') await setPostSaved(user.id, id, next);
      else await setBookmark(user.id, type, id, next);
      toast(next ? 'Saved' : 'Removed from saved', 'success');
    } catch (err) {
      setSaved(!next);
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={saved}
      aria-label={saved ? 'Remove from saved' : 'Save'}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-all active:scale-95',
        saved ? 'bg-brand-purple/15 text-brand-purple' : 'mv-surface mv-muted hover:border-brand-purple',
        className
      )}
    >
      <Bookmark className={cn('w-4 h-4', saved && 'fill-current')} />
      {label && <span>{saved ? 'Saved' : 'Save'}</span>}
    </button>
  );
}
