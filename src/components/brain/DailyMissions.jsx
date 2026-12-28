import { fx } from '../../lib/feedback.js';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Target } from 'lucide-react';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import LoadState from '../common/LoadState.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { claimMission, dailyMissions } from '../../services/gamificationService.js';

const WHERE = {
  'daily-quiz': '/brain-arena',
  'explore-paths': '/what-if',
  'save-something': '/discovery',
  contribute: '/what-if',
};

/** Missions are computed from real activity on the server; XP is only paid by claim_mission(). */
export default function DailyMissions() {
  const { isAuthed } = useAuth();
  const toast = useToast();
  const state = useAsync(dailyMissions, [], { enabled: isAuthed });
  const [busy, setBusy] = useState('');

  if (!isAuthed) {
    return (
      <Card>
        <h2 className="font-semibold mb-1 flex items-center gap-2">
          <Target className="w-4 h-4 text-brand-purple" /> Daily missions
        </h2>
        <p className="text-sm mv-muted mb-3">Sign in to get daily missions and earn bonus XP.</p>
        <Button as={Link} to="/login" size="sm">
          Sign in
        </Button>
      </Card>
    );
  }

  const claim = async (m) => {
    setBusy(m.slug);
    try {
      const xp = await claimMission(m.slug);
      if (xp > 0) fx.success();
      toast(xp > 0 ? `Mission complete! +${xp} XP` : 'Already claimed', xp > 0 ? 'success' : 'info');
      await state.reload();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy('');
    }
  };

  return (
    <Card>
      <h2 className="font-semibold mb-3 flex items-center gap-2">
        <Target className="w-4 h-4 text-brand-purple" /> Daily missions
      </h2>
      <LoadState state={state} rows={3} skeletonClass="h-14" isEmpty={(d) => d.length === 0} empty={{ title: 'No missions today' }}>
        {(rows) => (
          <ul className="space-y-2">
            {rows.map((m) => {
              const done = m.progress >= m.target;
              return (
                <li key={m.slug} className="mv-surface-2 rounded-xl px-4 py-3 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{m.title}</p>
                    <p className="text-xs mv-muted">{m.description}</p>
                    <p className="text-xs mt-1 tabular-nums">
                      {m.progress}/{m.target} · +{m.xp} XP
                    </p>
                  </div>
                  {m.claimed ? (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-500">
                      <CheckCircle2 className="w-4 h-4" /> Claimed
                    </span>
                  ) : done ? (
                    <Button size="sm" onClick={() => claim(m)} disabled={busy === m.slug}>
                      Claim
                    </Button>
                  ) : (
                    <Button as={Link} to={WHERE[m.slug] || '/'} variant="secondary" size="sm">
                      Go
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </LoadState>
    </Card>
  );
}
