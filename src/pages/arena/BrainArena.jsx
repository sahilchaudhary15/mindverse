import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Brain, Clock, History, Medal, Sparkles, Timer, Trophy } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import Leaderboard from '../../components/brain/Leaderboard.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { timeAgo } from '../../lib/utils.js';
import { QUIZ_KINDS, listAttemptHistory, listMyAttemptSummary, listQuizzes, pickDailyQuiz } from '../../services/quizService.js';

const TONE = { Easy: 'emerald', Medium: 'amber', Hard: 'rose' };

export function QuizCard({ quiz, best, featured = false }) {
  return (
    <Card as={Link} to={`/brain-arena/${quiz.id}`} hover className={`block animate-fade-up ${featured ? 'border-brand-purple shadow-glow' : ''}`}>
      <div className="flex flex-wrap gap-1.5 mb-2">
        <Badge tone="purple">{QUIZ_KINDS.find((k) => k.id === quiz.kind)?.label || quiz.kind}</Badge>
        <Badge tone={TONE[quiz.difficulty]}>{quiz.difficulty}</Badge>
        {quiz.time_limit_seconds && (
          <Badge tone="rose" icon={Timer}>
            Timed · {quiz.time_limit_seconds}s
          </Badge>
        )}
        {quiz.memory_prompt && (
          <Badge tone="sky" icon={Brain}>
            Memorise first
          </Badge>
        )}
      </div>
      <h3 className="font-semibold">{quiz.title}</h3>
      {quiz.description && <p className="text-sm mv-muted mt-1 line-clamp-2">{quiz.description}</p>}
      <div className="mt-3 flex items-center justify-between text-xs mv-muted">
        <span>Up to {quiz.xp_reward} XP</span>
        {best && (
          <span className="text-emerald-500 font-medium">
            Best {best.best}/{best.total}
          </span>
        )}
      </div>
    </Card>
  );
}

function Quizzes() {
  const { user, isAuthed } = useAuth();
  const [kind, setKind] = useState('');
  const quizzes = useAsync(listQuizzes, []);
  const mine = useAsync(() => listMyAttemptSummary(user.id), [user?.id], { enabled: isAuthed });
  const best = mine.data || {};
  const daily = quizzes.data ? pickDailyQuiz(quizzes.data) : null;

  return (
    <LoadState
      state={quizzes}
      rows={4}
      isEmpty={(d) => d.length === 0}
      empty={{ icon: Brain, title: 'No quizzes yet', text: 'New challenges are on the way.' }}
    >
      {(all) => (
        <>
          {daily && !kind && (
            <section className="mb-6" aria-label="Daily challenge">
              <h2 className="font-semibold mb-3 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" /> Today&apos;s challenge
              </h2>
              <QuizCard quiz={daily} best={best[daily.id]} featured />
            </section>
          )}
          <Tabs
            className="mb-4"
            value={kind}
            onChange={setKind}
            tabs={[{ id: '', label: 'All' }, ...QUIZ_KINDS]}
          />
          <div className="grid gap-4 md:grid-cols-2">
            {all
              .filter((q) => !kind || q.kind === kind)
              .map((q) => (
                <QuizCard key={q.id} quiz={q} best={best[q.id]} />
              ))}
          </div>
        </>
      )}
    </LoadState>
  );
}

function HistoryTab() {
  const { user, isAuthed } = useAuth();
  const state = useAsync(() => listAttemptHistory(user.id), [user?.id], { enabled: isAuthed });
  if (!isAuthed) {
    return (
      <Card className="text-center text-sm">
        <Link to="/login" className="text-brand-purple font-medium">
          Sign in
        </Link>{' '}
        to see your quiz history.
      </Card>
    );
  }
  return (
    <LoadState
      state={state}
      rows={4}
      skeletonClass="h-14"
      isEmpty={(d) => d.length === 0}
      empty={{ icon: History, title: 'No attempts yet', text: 'Finish a quiz and it will show up here.' }}
    >
      {(rows) => (
        <ul className="space-y-2">
          {rows.map((a) => (
            <li key={a.id} className="mv-surface rounded-xl px-4 py-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <Link to={`/brain-arena/${a.quiz?.id}`} className="font-medium text-sm hover:text-brand-purple truncate block">
                  {a.quiz?.title || 'Quiz'}
                </Link>
                <p className="text-xs mv-muted">
                  {timeAgo(a.completed_at)}
                  {a.time_taken_seconds != null && ` · ${a.time_taken_seconds}s`}
                  {a.timed_out && ' · ran out of time'}
                </p>
              </div>
              <span className="text-sm font-semibold tabular-nums">
                {a.score}/{a.total}
              </span>
              <span className="text-xs mv-muted tabular-nums w-16 text-right">+{a.xp_earned} XP</span>
            </li>
          ))}
        </ul>
      )}
    </LoadState>
  );
}

export default function BrainArena() {
  const [tab, setTab] = useState('quizzes');
  return (
    <div>
      <PageHeader
        icon={Brain}
        title="Brain Arena"
        subtitle="Quizzes, logic and memory challenges. XP is awarded by the server and only once per improvement."
      />
      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'quizzes', label: 'Challenges' },
          { id: 'leaderboard', label: 'Leaderboard' },
          { id: 'history', label: 'My history' },
        ]}
      />
      {tab === 'quizzes' && <Quizzes />}
      {tab === 'leaderboard' && (
        <div className="max-w-2xl">
          <h2 className="font-semibold mb-3 flex items-center gap-2">
            <Medal className="w-4 h-4 text-amber-500" /> Top explorers
          </h2>
          <Leaderboard />
        </div>
      )}
      {tab === 'history' && (
        <div className="max-w-2xl">
          <h2 className="font-semibold mb-3 flex items-center gap-2">
            <Clock className="w-4 h-4 text-brand-purple" /> Recent attempts
          </h2>
          <HistoryTab />
        </div>
      )}
    </div>
  );
}
