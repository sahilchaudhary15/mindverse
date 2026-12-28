import { fx } from '../../lib/feedback.js';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, Lightbulb, Search, Send } from 'lucide-react';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { Input } from '../../components/ui/Input.jsx';
import BookmarkButton from '../../components/common/BookmarkButton.jsx';
import Discussion from '../../components/common/Discussion.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import ShareButton from '../../components/common/ShareButton.jsx';
import useRequireAuth from '../../components/common/useRequireAuth.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { getMystery, getState, giveUp, revealHint, submitAnswer } from '../../services/mysteryService.js';
import { typeLabel } from './MysteryZone.jsx';

const TONE = { Easy: 'emerald', Medium: 'amber', Hard: 'rose' };

function Play({ mystery }) {
  const { isAuthed } = useAuth();
  const toast = useToast();
  const guard = useRequireAuth();
  const stateQ = useAsync(() => getState(mystery.id), [mystery.id], { enabled: isAuthed });
  const [guess, setGuess] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);

  const s = stateQ.data;
  const finished = !!(s && (s.solved || s.gave_up));
  const hintsLeft = s ? s.hint_count - s.hints_used : 0;

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const hint = () =>
    guard('request a hint') &&
    run(async () => {
      await revealHint(mystery.id);
      await stateQ.reload();
    });

  const answer = (e) => {
    e.preventDefault();
    if (!guard('submit an answer')) return;
    run(async () => {
      const r = await submitAnswer(mystery.id, guess);
      setFeedback(r);
      if (r.correct) { fx.perfect(); toast(r.xp_earned ? `Correct! +${r.xp_earned} XP` : 'Correct!', 'success'); }
      else { fx.wrong(); toast('Not quite. Try again.', 'info'); }
      setGuess('');
      await stateQ.reload();
    });
  };

  const reveal = () =>
    run(async () => {
      await giveUp(mystery.id);
      setConfirmGiveUp(false);
      await stateQ.reload();
    });

  return (
    <div className="space-y-6">
      {mystery.clues?.length > 0 && (
        <section aria-labelledby="clues-h">
          <h2 id="clues-h" className="text-xl font-bold mb-3 flex items-center gap-2">
            <Search className="w-5 h-5 text-brand-purple" /> Clues
          </h2>
          <ol className="space-y-2 list-decimal pl-5">
            {mystery.clues.map((c, i) => (
              <li key={i} className="text-sm">
                {c}
              </li>
            ))}
          </ol>
        </section>
      )}

      {!isAuthed ? (
        <Card className="text-center">
          <p className="text-sm mb-3">Sign in to request hints, submit answers and earn XP.</p>
          <Button as={Link} to="/login">
            Sign in
          </Button>
        </Card>
      ) : (
        <LoadState state={stateQ} rows={2} skeletonClass="h-24">
          {() =>
            s && (
              <>
                <section aria-labelledby="hints-h">
                  <h2 id="hints-h" className="text-xl font-bold mb-1 flex items-center gap-2">
                    <Lightbulb className="w-5 h-5 text-amber-500" /> Hints
                  </h2>
                  <p className="text-sm mv-muted mb-3">
                    Optional. Each hint you use reduces the XP for solving this mystery.
                  </p>
                  {s.revealed?.length > 0 && (
                    <ol className="space-y-2 mb-3">
                      {s.revealed.map((h, i) => (
                        <li key={i} className="mv-surface rounded-xl px-4 py-3 text-sm">
                          <b>Hint {i + 1}:</b> {h}
                        </li>
                      ))}
                    </ol>
                  )}
                  {!finished &&
                    (s.hint_count === 0 ? (
                      <p className="text-sm mv-muted">This mystery has no hints.</p>
                    ) : hintsLeft > 0 ? (
                      <Button variant="secondary" size="sm" icon={Lightbulb} onClick={hint} disabled={busy}>
                        Reveal a hint ({hintsLeft} left)
                      </Button>
                    ) : (
                      <p className="text-sm mv-muted">All hints used.</p>
                    ))}
                </section>

                {finished ? (
                  <Card className="animate-fade-up">
                    <div className="flex items-center gap-2 mb-2">
                      {s.solved ? (
                        <Badge tone="emerald" icon={CheckCircle2}>
                          Solved · +{s.xp_earned} XP
                        </Badge>
                      ) : (
                        <Badge tone="neutral" icon={Eye}>
                          Answer revealed
                        </Badge>
                      )}
                    </div>
                    <h2 className="text-lg font-bold">Answer: {s.answer}</h2>
                    {s.explanation && <p className="mt-2 text-sm whitespace-pre-wrap">{s.explanation}</p>}
                    {s.gave_up && !s.solved && <p className="mt-3 text-xs mv-muted">No XP is awarded for a revealed answer.</p>}
                  </Card>
                ) : (
                  <section aria-labelledby="ans-h">
                    <h2 id="ans-h" className="text-xl font-bold mb-3">
                      Your answer
                    </h2>
                    <form onSubmit={answer} className="flex flex-col sm:flex-row gap-2">
                      <div className="flex-1">
                        <Input
                          name="guess"
                          value={guess}
                          onChange={(e) => setGuess(e.target.value)}
                          maxLength={300}
                          placeholder="Type your answer…"
                          aria-label="Your answer"
                          autoComplete="off"
                        />
                      </div>
                      <Button type="submit" icon={Send} disabled={busy || !guess.trim()}>
                        Check answer
                      </Button>
                    </form>
                    {feedback && !feedback.correct && (
                      <p role="status" className="mt-2 text-sm text-rose-500">
                        That is not right. Attempts so far: {feedback.attempts}.
                      </p>
                    )}
                    <div className="mt-4">
                      {confirmGiveUp ? (
                        <div className="mv-surface rounded-xl p-3 text-sm flex flex-wrap items-center gap-3">
                          <span>Reveal the answer? You will not earn XP for this mystery.</span>
                          <Button variant="danger" size="sm" onClick={reveal} disabled={busy}>
                            Yes, reveal
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setConfirmGiveUp(false)}>
                            Keep trying
                          </Button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setConfirmGiveUp(true)} className="text-sm mv-muted hover:text-brand-purple underline">
                          I give up, show the answer
                        </button>
                      )}
                    </div>
                  </section>
                )}
              </>
            )
          }
        </LoadState>
      )}
    </div>
  );
}

export default function MysteryDetail() {
  const { id } = useParams();
  const q = useAsync(() => getMystery(id), [id]);
  if (q.loading && !q.data) {
    return (
      <div className="max-w-3xl space-y-3">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (q.error) return <LoadState state={q}>{() => null}</LoadState>;
  const m = q.data;
  if (!m || m.status !== 'published') {
    return (
      <EmptyState
        icon={Search}
        title="Mystery not found"
        action={
          <Link to="/mysteries" className="text-brand-purple text-sm font-medium">
            Back to Mystery Zone
          </Link>
        }
      />
    );
  }
  return (
    <article className="max-w-3xl">
      <Link to="/mysteries" className="inline-flex items-center gap-1 text-sm mv-muted hover:text-brand-purple mb-4">
        <ArrowLeft className="w-4 h-4" /> All mysteries
      </Link>
      <header className="mb-6 animate-fade-up">
        <div className="flex flex-wrap gap-1.5 mb-3">
          <Badge tone="purple">{typeLabel(m.category)}</Badge>
          <Badge tone={TONE[m.difficulty]}>{m.difficulty}</Badge>
        </div>
        <h1 className="text-3xl font-bold mb-3">{m.title}</h1>
        <p className="text-lg whitespace-pre-wrap leading-relaxed">{m.story}</p>
        <div className="mt-4 flex gap-2">
          <BookmarkButton type="mystery" id={m.id} label />
          <ShareButton title={m.title} path={`/mysteries/${m.id}`} label />
        </div>
      </header>
      <Play mystery={m} />
      <div className="mt-10">
        <Discussion targetType="mystery" targetId={m.id} title="Discussion" />
        <p className="mt-2 text-xs mv-muted">Please avoid posting the answer outright. Use spoiler-free nudges.</p>
      </div>
    </article>
  );
}
