import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Trophy } from 'lucide-react';
import Avatar from '../ui/Avatar.jsx';
import Tabs from '../ui/Tabs.jsx';
import LoadState from '../common/LoadState.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { leaderboardV2, myLeaderboardRank } from '../../services/gamificationService.js';

const SCOPES = [
  { id: 'weekly', label: 'This week', unit: 'XP' },
  { id: 'all', label: 'All time', unit: 'XP' },
  { id: 'creators', label: 'Creators', unit: 'posts' },
  { id: 'thinkers', label: 'Thinkers', unit: 'solved' },
];
const MEDAL = ['🥇', '🥈', '🥉'];
const NOTE = {
  creators: 'Ranked by number of posts.',
  thinkers: 'Ranked by quizzes completed plus mysteries solved.',
};

function Badges({ n }) {
  if (!n) return null;
  return <span className="inline-flex items-center gap-0.5 text-xs mv-muted"><Award className="w-3.5 h-3.5 text-amber-500" />{n}</span>;
}

function Podium({ rows, unit, meId }) {
  // Visual order: 2nd, 1st, 3rd.
  const order = [rows[1], rows[0], rows[2]];
  const height = ['h-20', 'h-28', 'h-16'];
  const rankIdx = [1, 0, 2];
  return (
    <div className="grid grid-cols-3 gap-2 items-end mb-4" aria-label="Top three">
      {order.map((r, i) => {
        if (!r) return <div key={i} />;
        const idx = rankIdx[i];
        return (
          <div key={r.user_id} className="flex flex-col items-center text-center min-w-0">
            <span className="text-2xl" aria-hidden="true">{MEDAL[idx]}</span>
            <Avatar name={r.username} src={r.avatar_url} size="md" className={idx === 0 ? '!w-14 !h-14' : ''} />
            <Link to={`/u/${r.username}`} className={`text-sm font-bold truncate max-w-full hover:text-brand-purple ${r.user_id === meId ? 'text-brand-purple' : ''}`}>@{r.username}</Link>
            <span className="text-xs font-semibold tabular-nums">{r.score} {unit}</span>
            <Badges n={r.badges} />
            <div className={`${height[i]} w-full mt-2 rounded-t-2xl bg-gradient-to-b from-orange-400/40 to-orange-400/10 grid place-items-center font-display font-extrabold text-2xl`}>{r.rank}</div>
          </div>
        );
      })}
    </div>
  );
}

export default function Leaderboard({ limit = 20, compact = false }) {
  const { user, isAuthed } = useAuth();
  const [scope, setScope] = useState('weekly');
  const unit = SCOPES.find((s) => s.id === scope).unit;
  const state = useAsync(() => leaderboardV2(scope, limit), [scope, limit]);
  const me = useAsync(() => myLeaderboardRank(scope), [scope, user?.id], { enabled: isAuthed });
  return (
    <div>
      <Tabs className="mb-3" value={scope} onChange={setScope} tabs={SCOPES} />
      {NOTE[scope] && <p className="text-xs mv-muted mb-3">{NOTE[scope]}</p>}
      <LoadState
        state={state}
        rows={compact ? 3 : 5}
        skeletonClass="h-12"
        isEmpty={(d) => d.length === 0}
        empty={{ icon: Trophy, title: 'No rankings yet', text: 'Earn XP in quizzes and mysteries to appear here.' }}
      >
        {(rows) => (
          <>
            {rows.length >= 3 && <Podium rows={rows.slice(0, 3)} unit={unit} meId={user?.id} />}
            <ol className="space-y-2">
              {(rows.length >= 3 ? rows.slice(3) : rows).map((r) => (
                <li key={r.user_id} className={`mv-surface rounded-2xl px-4 py-2.5 flex items-center gap-3 ${r.user_id === user?.id ? 'border-brand-purple' : ''}`}>
                  <span className="w-7 text-center font-bold font-display">{r.rank}</span>
                  <Avatar name={r.username} src={r.avatar_url} size="sm" />
                  <Link to={`/u/${r.username}`} className="flex-1 min-w-0 truncate text-sm font-medium hover:text-brand-purple">
                    @{r.username}
                    {r.user_id === user?.id && <span className="mv-muted"> (you)</span>}
                  </Link>
                  <Badges n={r.badges} />
                  <span className="text-sm font-semibold tabular-nums">{r.score} {unit}</span>
                </li>
              ))}
            </ol>
          </>
        )}
      </LoadState>
      {isAuthed && me.data && (
        <div className="sticky bottom-24 lg:bottom-4 mt-4 rounded-2xl border-2 border-brand-purple bg-[color:var(--surface)] px-4 py-3 shadow-lg flex items-center gap-3">
          <span className="font-display font-extrabold text-lg">#{me.data.rank}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">You</p>
            {me.data.above_score != null && me.data.above_score >= me.data.score && (
              <p className="text-xs mv-muted">{`${me.data.above_score - me.data.score + 1} ${unit} more to reach rank ${me.data.rank - 1}`}</p>
            )}
            {me.data.rank === 1 && <p className="text-xs mv-muted">You are in first place!</p>}
          </div>
          <Badges n={me.data.badges} />
          <span className="text-sm font-semibold tabular-nums">{me.data.score} {unit}</span>
        </div>
      )}
      {isAuthed && me.data === null && !me.loading && (
        <p className="mt-4 text-xs mv-muted text-center">You are not ranked here yet. Earn some points to join the board.</p>
      )}
    </div>
  );
}
