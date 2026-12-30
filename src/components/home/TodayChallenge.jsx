import { useEffect, useState } from 'react';
import { Flame } from 'lucide-react';
import Card from '../ui/Card.jsx';
import useRequireAuth from '../common/useRequireAuth.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { friendlyError } from '../../lib/api.js';
import { todayChallenge } from '../../lib/dailyChallenges.js';
import { fx } from '../../lib/feedback.js';
import { castVote, claimChallengeWins, getMyVote, getResults } from '../../services/challengeService.js';

/** Today Challenge: a quick "this or that" question with live results after you vote. */
export default function TodayChallenge() {
  const { user, isAuthed } = useAuth();
  const toast = useToast();
  const requireAuth = useRequireAuth();
  const { day, options } = todayChallenge();
  const [mine, setMine] = useState(null);
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);

  // Winning side of an earlier day pays 5 XP, once per day, decided on the server.
  useEffect(() => {
    if (!isAuthed) return;
    claimChallengeWins().then((xp) => {
      if (xp > 0) { fx.success(); toast('You were with the majority in Today Challenge. +5 XP!', 'success'); }
    }).catch(() => {});
  }, [isAuthed, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const v = isAuthed ? await getMyVote(user.id, day) : null;
        if (!alive) return;
        setMine(v);
        if (v !== null) setResults(await getResults(day));
      } catch {
        /* the card still works without results */
      }
    })();
    return () => { alive = false; };
  }, [isAuthed, user?.id, day]);

  const vote = async (choice) => {
    if (busy || mine !== null || !requireAuth('vote in Today Challenge')) return;
    setBusy(true);
    try {
      await castVote(user.id, day, choice);
      setMine(choice);
      setResults(await getResults(day));
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const total = results ? results[0] + results[1] : 0;
  return (
    <Card className="animate-fade-up !rounded-[28px] !p-5 border-orange-300/40" style={{ background: 'linear-gradient(135deg, rgba(255,122,26,0.14), rgba(255,184,77,0.08))' }}>
      <div className="flex items-center gap-2 mb-1">
        <Flame className="w-6 h-6 text-orange-500" />
        <h2 className="text-lg font-bold">Today Challenge</h2>
      </div>
      <p className="text-sm mv-muted mb-3">Would you rather… tap one!</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((label, i) => {
          const pct = total ? Math.round((results[i] / total) * 100) : 0;
          const picked = mine === i;
          return (
            <button
              key={label}
              type="button"
              disabled={busy}
              onClick={() => vote(i)}
              aria-pressed={picked}
              className={`relative overflow-hidden text-left rounded-2xl border-2 px-4 py-3.5 text-base font-semibold mv-surface transition active:scale-[.98] ${picked ? 'border-brand-purple' : 'border-[rgb(var(--border))] hover:border-brand-purple/60'}`}
            >
              {mine !== null && <span aria-hidden className="absolute inset-y-0 left-0 bg-brand-purple/20" style={{ width: `${pct}%` }} />}
              <span className="relative flex items-center justify-between gap-2">
                <span>{label}</span>
                {mine !== null && <span className="text-xs font-bold">{pct}%</span>}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs mv-muted mt-2">{mine === null ? 'Join the winning side tomorrow and earn 5 XP.' : ''}</p>
      {mine !== null && <p className="text-xs mv-muted mt-2">{total} {total === 1 ? 'vote' : 'votes'} so far. Come back tomorrow for a new one!</p>}
    </Card>
  );
}
