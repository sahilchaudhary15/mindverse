import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Brain, CheckCircle2, Clock, Play, Send, Trophy, XCircle } from 'lucide-react';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ShareCardButton from '../../components/common/ShareCardButton.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { cn } from '../../lib/utils.js';
import { fx } from '../../lib/feedback.js';
import { checkAnswer, getQuiz, startQuiz, submitAttempt } from '../../services/quizService.js';

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

function Result({ quiz, answers, result, onRetry }) {
  const pct = Math.round((result.score / result.total) * 100);
  return (
    <div className="max-w-2xl space-y-5">
      <Card className="text-center animate-fade-up">
        <Trophy className="w-10 h-10 mx-auto mb-2 text-amber-500" />
        <h1 className="text-2xl font-bold mb-1">
          {result.score} / {result.total} correct
        </h1>
        <p className="mv-muted mb-3">{pct}%</p>
        {result.timedOut && (
          <p role="status" className="text-sm text-rose-500 mb-2">
            Time ran out, so this attempt earns no XP.
          </p>
        )}
        <Badge tone={result.xpEarned > 0 ? 'emerald' : 'neutral'}>
          {result.xpEarned > 0 ? `+${result.xpEarned} XP` : 'No new XP'}
        </Badge>
        {result.xpEarned === 0 && !result.timedOut && (
          <p className="text-xs mv-muted mt-2">XP is only paid when you beat your best previous score on this quiz.</p>
        )}
        {result.timeTaken != null && <p className="text-xs mv-muted mt-2">Time taken: {fmt(result.timeTaken)}</p>}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button onClick={onRetry}>Try again</Button>
          <Button as={Link} to="/brain-arena" variant="secondary">
            More challenges
          </Button>
          {!result.timedOut && (
            <ShareCardButton
              label="Share score"
              card={{ emoji: pct === 100 ? '🏆' : '🧠', kicker: 'Brain Arena', big: `${result.score}/${result.total}`, title: quiz?.title || 'I just finished a quiz', sub: pct === 100 ? 'Perfect score!' : `${pct}% correct. Can you beat me?` }}
              text={`I scored ${result.score}/${result.total} on a MINDVERSE quiz. Can you beat me?`}
            />
          )}
        </div>
      </Card>

      <section aria-label="Review">
        <h2 className="text-xl font-bold mb-3">Review</h2>
        <ol className="space-y-3">
          {quiz.questions.map((q, i) => {
            const mine = answers[i];
            const right = result.correctIndexes[i];
            const ok = mine === right;
            return (
              <li key={q.id}>
                <Card>
                  <p className="flex items-start gap-2 font-medium mb-2">
                    {ok ? <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" /> : <XCircle className="w-5 h-5 text-rose-500 shrink-0" />}
                    <span>
                      {i + 1}. {q.prompt}
                    </span>
                  </p>
                  <p className="text-sm">
                    Your answer: <b>{mine >= 0 ? q.options[mine] : 'No answer'}</b>
                  </p>
                  {!ok && (
                    <p className="text-sm">
                      Correct answer: <b className="text-emerald-500">{q.options[right]}</b>
                    </p>
                  )}
                  {result.explanations[i] && <p className="text-sm mv-muted mt-2">{result.explanations[i]}</p>}
                </Card>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

function Runner({ quiz }) {
  const { isAuthed } = useAuth();
  const toast = useToast();
  const [phase, setPhase] = useState('intro'); // intro | memorize | play | result
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState(() => quiz.questions.map(() => -1));
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState({}); // question index -> { choice, correct, explanation }
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  const [remaining, setRemaining] = useState(null);
  const [memLeft, setMemLeft] = useState(0);
  const startedAt = useRef(0);
  const submitting = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const submit = useCallback(async () => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      const r = await submitAttempt(quiz.id, answersRef.current);
      setResult(r);
      setPhase('result');
      if (r.total > 0 && r.score === r.total) fx.perfect(); else fx.success();
      if (r.xpEarned > 0) toast(`+${r.xpEarned} XP`, 'success');
    } catch (err) {
      submitting.current = false;
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  }, [quiz.id, toast]);

  const begin = async () => {
    setBusy(true);
    try {
      await startQuiz(quiz.id); // server records the start time; timing is enforced there
      startedAt.current = Date.now();
      setAnswers(quiz.questions.map(() => -1));
      setChecked({});
      setIdx(0);
      setResult(null);
      submitting.current = false;
      if (quiz.memory_prompt) {
        setMemLeft(quiz.memory_seconds || 15);
        setPhase('memorize');
      } else {
        setPhase('play');
      }
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  // Memorise countdown
  useEffect(() => {
    if (phase !== 'memorize') return undefined;
    if (memLeft <= 0) {
      setPhase('play');
      return undefined;
    }
    const t = setTimeout(() => setMemLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, memLeft]);

  // Quiz countdown: the client shows it, the server enforces it.
  useEffect(() => {
    if (phase !== 'play' || !quiz.time_limit_seconds) return undefined;
    const tick = () => {
      const left = quiz.time_limit_seconds - Math.floor((Date.now() - startedAt.current) / 1000);
      setRemaining(left);
      if (left <= 0) submit();
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [phase, quiz.time_limit_seconds, submit]);

  if (phase === 'result' && result) {
    return <Result quiz={quiz} answers={answers} result={result} onRetry={() => setPhase('intro')} />;
  }

  if (phase === 'intro') {
    return (
      <Card className="max-w-xl animate-fade-up">
        <div className="flex flex-wrap gap-1.5 mb-3">
          <Badge tone="purple">{quiz.kind}</Badge>
          <Badge tone="amber">{quiz.difficulty}</Badge>
          <Badge tone="emerald">Up to {quiz.xp_reward} XP</Badge>
        </div>
        <h1 className="text-2xl font-bold mb-2">{quiz.title}</h1>
        {quiz.description && <p className="mv-muted mb-3">{quiz.description}</p>}
        <ul className="text-sm space-y-1 mb-5">
          <li>{quiz.questions.length} questions, one at a time.</li>
          {quiz.time_limit_seconds && (
            <li className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-rose-500" /> Timed: {quiz.time_limit_seconds} seconds in total. Late answers earn no XP.
            </li>
          )}
          {quiz.memory_prompt && <li>You will see a short passage first. Memorise it, then answer from memory.</li>}
          <li>You see right away whether each answer is right or wrong. Once you pick, it is locked.</li>
        </ul>
        {isAuthed ? (
          <Button size="lg" icon={Play} onClick={begin} disabled={busy || quiz.questions.length === 0}>
            {busy ? 'Starting…' : 'Start quiz'}
          </Button>
        ) : (
          <Button as={Link} to="/login" size="lg">
            Sign in to play
          </Button>
        )}
      </Card>
    );
  }

  if (phase === 'memorize') {
    return (
      <Card className="max-w-xl text-center animate-fade-up">
        <Brain className="w-8 h-8 mx-auto mb-2 text-brand-purple" />
        <h1 className="text-xl font-bold mb-1">Memorise this</h1>
        <p className="text-sm mv-muted mb-4">It will disappear in {memLeft}s.</p>
        <p className="text-2xl font-display tracking-wide whitespace-pre-wrap mb-5" aria-live="polite">
          {quiz.memory_prompt}
        </p>
        <Button variant="secondary" onClick={() => setPhase('play')}>
          I&apos;m ready
        </Button>
      </Card>
    );
  }

  const q = quiz.questions[idx];
  const last = idx === quiz.questions.length - 1;
  const done = checked[idx];
  const setAnswer = (k, i) => setAnswers((a) => a.map((v, j) => (j === k ? i : v)));
  const pick = async (i) => {
    if (done || checking) return;
    const k = idx;
    setAnswer(k, i);
    setChecking(true);
    try {
      const r = await checkAnswer(quiz.id, quiz.questions[k].id, i);
      if (r) {
        setAnswer(k, r.choice);
        setChecked((c) => ({ ...c, [k]: r }));
        if (r.choice === r.correct) fx.correct(); else fx.wrong();
      }
    } catch (err) {
      setAnswer(k, -1);
      toast(friendlyError(err), 'error');
    } finally {
      setChecking(false);
    }
  };
  const low = remaining != null && remaining <= 10;

  return (
    <div className="max-w-xl">
      <div className="flex items-center justify-between mb-3 text-sm">
        <span className="mv-muted">
          Question {idx + 1} of {quiz.questions.length}
        </span>
        {remaining != null && (
          <span className={cn('inline-flex items-center gap-1 font-semibold tabular-nums', low && 'text-rose-500')} role="timer" aria-live="off">
            <Clock className="w-4 h-4" /> {fmt(remaining)}
          </span>
        )}
      </div>
      <div className="h-1.5 rounded-full mv-surface-2 mb-5 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={quiz.questions.length} aria-valuenow={idx + 1}>
        <div className="h-full bg-brand-gradient transition-all" style={{ width: `${((idx + 1) / quiz.questions.length) * 100}%` }} />
      </div>
      <Card key={q.id} className="animate-fade-up">
        <h2 className="text-lg font-semibold mb-4">{q.prompt}</h2>
        <div role="radiogroup" aria-label="Answer options" className="space-y-2">
          {q.options.map((o, i) => {
            const on = answers[idx] === i;
            const isRight = done && done.correct === i;
            const isWrong = done && on && done.correct !== i;
            return (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => pick(i)}
                disabled={checking || !!done}
                className={cn(
                  'w-full text-left rounded-xl px-4 py-3 text-sm transition-all border flex items-center justify-between gap-2',
                  isRight && 'bg-emerald-500/15 border-emerald-500 font-medium',
                  isWrong && 'bg-rose-500/15 border-rose-500 font-medium',
                  !isRight && !isWrong && (on ? 'bg-brand-purple/15 border-brand-purple font-medium' : 'mv-surface hover:border-brand-purple'),
                  done && !isRight && !isWrong && 'opacity-60'
                )}
              >
                <span>{o}</span>
                {isRight && <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />}
                {isWrong && <XCircle className="w-5 h-5 text-rose-500 shrink-0" />}
              </button>
            );
          })}
        </div>
        {done && (
          <div role="status" aria-live="polite" className={cn('mt-4 rounded-xl px-4 py-3 text-sm', done.choice === done.correct ? 'bg-emerald-500/10' : 'bg-rose-500/10')}>
            <p className={cn('font-semibold', done.choice === done.correct ? 'text-emerald-500' : 'text-rose-500')}>
              {done.choice === done.correct ? 'Correct!' : 'Wrong answer'}
            </p>
            {done.choice !== done.correct && <p className="mt-0.5">Right answer: <b>{q.options[done.correct]}</b></p>}
            {done.explanation && <p className="mt-1 mv-muted">{done.explanation}</p>}
          </div>
        )}
        <div className="mt-5 flex justify-between gap-2">
          <Button variant="secondary" icon={ArrowLeft} onClick={() => setIdx((n) => n - 1)} disabled={idx === 0 || busy || checking}>
            Back
          </Button>
          {last ? (
            <Button icon={Send} onClick={submit} disabled={busy || checking}>
              {busy ? 'Scoring…' : 'Submit'}
            </Button>
          ) : (
            <Button onClick={() => setIdx((n) => n + 1)} disabled={busy || checking}>
              Next <ArrowRight className="w-4 h-4" />
            </Button>
          )}
        </div>
      </Card>
      {answers.some((a) => a < 0) && last && (
        <p className="mt-2 text-xs mv-muted">Unanswered questions count as incorrect.</p>
      )}
    </div>
  );
}

export default function QuizRunner() {
  const { id } = useParams();
  const state = useAsync(() => getQuiz(id), [id]);
  return (
    <div>
      <Link to="/brain-arena" className="inline-flex items-center gap-1 text-sm mv-muted hover:text-brand-purple mb-4">
        <ArrowLeft className="w-4 h-4" /> Brain Arena
      </Link>
      {state.loading && !state.data ? (
        <div className="max-w-xl space-y-3">
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-48" />
        </div>
      ) : state.error ? (
        <LoadState state={state}>{() => null}</LoadState>
      ) : !state.data ? (
        <EmptyState icon={Brain} title="Quiz not found" text="It may have been removed." />
      ) : (
        <Runner key={state.data.id} quiz={state.data} />
      )}
    </div>
  );
}
