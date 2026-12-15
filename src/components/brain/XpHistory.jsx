import { Zap } from 'lucide-react';
import LoadState from '../common/LoadState.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { timeAgo } from '../../lib/utils.js';
import { listXpEvents } from '../../services/gamificationService.js';

export default function XpHistory({ userId }) {
  const state = useAsync(() => listXpEvents(userId), [userId]);
  return (
    <LoadState state={state} rows={3} skeletonClass="h-12" isEmpty={(d) => d.length === 0} empty={{ icon: Zap, title: 'No XP yet', text: 'Finish a quiz or solve a mystery to earn your first XP.' }}>
      {(rows) => (
        <ul className="space-y-2">
          {rows.map((e) => (
            <li key={e.id} className="mv-surface rounded-xl px-4 py-2.5 flex items-center gap-3">
              <Zap className="w-4 h-4 text-amber-500 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm truncate">{e.reason}</p>
                <p className="text-xs mv-muted">{timeAgo(e.created_at)}</p>
              </div>
              <span className="text-sm font-semibold text-emerald-500 tabular-nums">+{e.amount}</span>
            </li>
          ))}
        </ul>
      )}
    </LoadState>
  );
}
