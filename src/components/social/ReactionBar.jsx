import { fx } from '../../lib/feedback.js';
import { useEffect, useState } from 'react';
import useRequireAuth from '../common/useRequireAuth.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { friendlyError } from '../../lib/api.js';
import { cn } from '../../lib/utils.js';
import { REACTIONS, getReactionState, setReaction } from '../../services/safetyService.js';

/** One reaction per person per post. Click your reaction again to remove it. */
export default function ReactionBar({ postId, compact = false }) {
  const { user } = useAuth();
  const guard = useRequireAuth();
  const toast = useToast();
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    getReactionState(postId)
      .then((s) => live && setState(s))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [postId, user?.id]);

  if (!state) return null;
  const mine = REACTIONS.find((r) => state[r.id].mine)?.id || null;

  const pick = async (id) => {
    if (busy || !guard('react')) return;
    setBusy(true);
    try {
      const next = await setReaction(user.id, postId, id, mine);
      setState((s) => {
        const out = { ...s };
        for (const r of REACTIONS) {
          const wasMine = r.id === mine;
          const isMine = r.id === next;
          out[r.id] = { count: Math.max(0, s[r.id].count + (isMine ? 1 : 0) - (wasMine ? 1 : 0)), mine: isMine };
        }
        return out;
      });
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn('flex gap-1.5', compact ? 'flex-nowrap overflow-x-auto no-scrollbar -mx-0.5 px-0.5' : 'flex-wrap')} role="group" aria-label="Reactions">
      {REACTIONS.map((r) => (
        <button
          key={r.id}
          type="button"
          onClick={() => { fx.tap(); pick(r.id); }}
          aria-pressed={state[r.id].mine}
          title={r.label}
          className={cn(
            'inline-flex items-center gap-1 rounded-full text-xs transition-all active:scale-95 shrink-0', compact ? 'px-2 py-0.5' : 'px-2.5 py-1',
            state[r.id].mine ? 'bg-brand-purple/20 border border-brand-purple text-brand-purple' : 'mv-surface mv-muted hover:border-brand-purple'
          )}
        >
          <span aria-hidden="true">{r.emoji}</span>
          <span className="sr-only">{r.label}</span>
          {state[r.id].count > 0 && <span>{state[r.id].count}</span>}
        </button>
      ))}
    </div>
  );
}
