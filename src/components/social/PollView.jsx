import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { cn } from '../../lib/utils.js';
import { getPollState, votePoll } from '../../services/postService.js';
import useRequireAuth from '../common/useRequireAuth.js';

/** Live poll. With `previewOptions` it renders a static, non-voting preview. */
export default function PollView({ postId, previewOptions }) {
  const { user } = useAuth();
  const toast = useToast();
  const guard = useRequireAuth();
  const state = useAsync(() => getPollState(postId), [postId], { enabled: !previewOptions });
  const [busy, setBusy] = useState(false);

  const rows = previewOptions ? previewOptions.map((label, idx) => ({ idx, label, votes: 0, mine: false })) : state.data || [];
  const total = rows.reduce((n, r) => n + Number(r.votes), 0);
  const voted = rows.some((r) => r.mine);

  const vote = async (idx) => {
    if (previewOptions || busy || !guard('vote')) return;
    setBusy(true);
    try {
      await votePoll(user.id, postId, idx);
      await state.reload();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (state.error) return <p className="text-sm text-rose-500 mt-3">{state.error}</p>;
  if (!previewOptions && state.loading && !state.data) return <div className="mt-3 h-24 mv-surface-2 rounded-xl animate-pulse" />;

  return (
    <div className="mt-3 space-y-2" role="group" aria-label="Poll options">
      {rows.map((r) => {
        const pct = total ? Math.round((Number(r.votes) / total) * 100) : 0;
        return (
          <button
            key={r.idx}
            type="button"
            onClick={() => vote(r.idx)}
            disabled={busy || !!previewOptions}
            aria-pressed={r.mine}
            className={cn(
              'relative w-full overflow-hidden rounded-xl px-4 py-2.5 text-left text-sm border transition-colors',
              r.mine ? 'border-brand-purple' : 'mv-surface hover:border-brand-purple'
            )}
          >
            {(voted || previewOptions === undefined) && !previewOptions && (
              <span className="absolute inset-y-0 left-0 bg-brand-purple/15 transition-all duration-500" style={{ width: `${pct}%` }} aria-hidden="true" />
            )}
            <span className="relative flex justify-between gap-3">
              <span className={r.mine ? 'font-semibold' : ''}>{r.label}</span>
              {!previewOptions && (
                <span className="mv-muted tabular-nums">
                  {pct}% · {r.votes}
                </span>
              )}
            </span>
          </button>
        );
      })}
      {!previewOptions && (
        <p className="text-xs mv-muted flex items-center gap-1">
          <BarChart3 className="w-3.5 h-3.5" /> {total} vote{total === 1 ? '' : 's'}
          {voted ? ' · tap another option to change your vote' : ''}
        </p>
      )}
    </div>
  );
}
