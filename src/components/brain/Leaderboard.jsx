import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import Avatar from '../ui/Avatar.jsx';
import Tabs from '../ui/Tabs.jsx';
import LoadState from '../common/LoadState.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { leaderboard } from '../../services/gamificationService.js';

export default function Leaderboard({ limit = 20, compact = false }) {
  const { user } = useAuth();
  const [scope, setScope] = useState('weekly');
  const state = useAsync(() => leaderboard(scope, limit), [scope, limit]);
  return (
    <div>
      <Tabs
        className="mb-3"
        value={scope}
        onChange={setScope}
        tabs={[
          { id: 'weekly', label: 'This week' },
          { id: 'all', label: 'All time' },
        ]}
      />
      <LoadState
        state={state}
        rows={compact ? 3 : 5}
        skeletonClass="h-12"
        isEmpty={(d) => d.length === 0}
        empty={{ icon: Trophy, title: 'No rankings yet', text: 'Earn XP in quizzes and mysteries to appear here.' }}
      >
        {(rows) => (
          <ol className="space-y-2">
            {rows.map((r) => (
              <li
                key={r.user_id}
                className={`mv-surface rounded-xl px-4 py-2.5 flex items-center gap-3 ${r.user_id === user?.id ? 'border-brand-purple' : ''}`}
              >
                <span className="w-6 text-center font-bold font-display">{r.rank}</span>
                <Avatar name={r.username} src={r.avatar_url} size="sm" />
                <Link to={`/u/${r.username}`} className="flex-1 min-w-0 truncate text-sm font-medium hover:text-brand-purple">
                  @{r.username}
                  {r.user_id === user?.id && <span className="mv-muted"> (you)</span>}
                </Link>
                <span className="text-xs mv-muted">Lv {r.level}</span>
                <span className="text-sm font-semibold tabular-nums">{r.xp} XP</span>
              </li>
            ))}
          </ol>
        )}
      </LoadState>
    </div>
  );
}
