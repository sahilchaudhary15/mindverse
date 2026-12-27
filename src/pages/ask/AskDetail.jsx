import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ThumbsUp, Trash2 } from 'lucide-react';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Avatar from '../../components/ui/Avatar.jsx';
import Button from '../../components/ui/Button.jsx';
import { Textarea } from '../../components/ui/Input.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import ReportButton from '../../components/common/ReportButton.jsx';
import RichText from '../../components/common/RichText.jsx';
import useRequireAuth from '../../components/common/useRequireAuth.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { askCategoryName } from '../../lib/askCategories.js';
import { timeAgo } from '../../lib/utils.js';
import * as ask from '../../services/askService.js';

export default function AskDetail() {
  const { id } = useParams();
  const { user, isStaff } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const guard = useRequireAuth();
  const q = useAsync(() => ask.getQuestion(id), [id]);
  const data = useAsync(async () => {
    const answers = await ask.listAnswers(id);
    const voted = await ask.myVotes(user?.id, answers.map((a) => a.id));
    return { answers, voted };
  }, [id, user?.id]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const act = async (fn, okMsg) => {
    setBusy(true);
    try {
      await fn();
      if (okMsg) toast(okMsg, 'success');
      await Promise.all([q.reload(), data.reload()]);
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  const post = async (e) => {
    e.preventDefault();
    if (!guard('answer this question')) return;
    await act(() => ask.createAnswer(user.id, id, text), 'Answer posted');
    setText('');
  };
  const removeQuestion = async () => {
    if (!window.confirm('Delete this question and all its answers?')) return;
    try {
      await ask.deleteQuestion(id);
      toast('Question deleted', 'success');
      navigate('/ask', { replace: true });
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <Link to="/ask" className="inline-flex items-center gap-1 text-sm mv-muted hover:text-brand-purple"><ArrowLeft className="w-4 h-4" /> Just Ask</Link>
      <LoadState state={q} rows={1} isEmpty={(d) => !d} empty={{ title: 'Question not found', text: 'It may have been removed.' }}>
        {(question) => {
          const mine = question.author_id === user?.id;
          return (
            <>
              <Card className="space-y-3">
                <div className="flex items-center gap-2 text-xs mv-muted flex-wrap">
                  <Avatar name={question.author?.username || '?'} src={question.author?.avatar_url} size="sm" />
                  <Link to={`/u/${question.author?.username}`} className="font-semibold hover:text-brand-purple">@{question.author?.username}</Link>
                  <span>· {timeAgo(question.created_at)}</span>
                  <Badge tone="purple">{askCategoryName(question.category)}</Badge>
                  {question.accepted_answer_id && <Badge tone="emerald">Solved</Badge>}
                </div>
                <h1 className="text-xl font-bold break-words">{question.title}</h1>
                {question.body && <p className="text-sm whitespace-pre-wrap break-words"><RichText text={question.body} /></p>}
                <div className="flex items-center gap-2">
                  {(mine || isStaff) && <Button size="sm" variant="ghost" icon={Trash2} onClick={removeQuestion}>Delete</Button>}
                  {!mine && <ReportButton targetType="ask" targetId={question.id} label />}
                </div>
              </Card>

              <h2 className="font-semibold">{question.answers_count} {question.answers_count === 1 ? 'answer' : 'answers'}</h2>
              <LoadState state={data} rows={2} isEmpty={(d) => d.answers.length === 0} empty={{ title: 'No answers yet', text: 'Be the first to help.' }}>
                {({ answers, voted }) => {
                  const sorted = [...answers].sort((a, b) => Number(b.id === question.accepted_answer_id) - Number(a.id === question.accepted_answer_id));
                  return (
                    <ul className="space-y-3">
                      {sorted.map((a) => {
                        const best = a.id === question.accepted_answer_id;
                        const own = a.author_id === user?.id;
                        return (
                          <li key={a.id}>
                            <Card className={`space-y-2 ${best ? 'border-emerald-500/60' : ''}`}>
                              <div className="flex items-center gap-2 text-xs mv-muted flex-wrap">
                                <Avatar name={a.author?.username || '?'} src={a.author?.avatar_url} size="sm" />
                                <Link to={`/u/${a.author?.username}`} className="font-semibold hover:text-brand-purple">@{a.author?.username}</Link>
                                <span>· {timeAgo(a.created_at)}</span>
                                {best && <Badge tone="emerald"><CheckCircle2 className="w-3 h-3 inline mr-1" />Best answer</Badge>}
                              </div>
                              <p className="text-sm whitespace-pre-wrap break-words"><RichText text={a.body} /></p>
                              <div className="flex items-center gap-2 flex-wrap">
                                <Button size="sm" variant={voted.has(a.id) ? 'primary' : 'secondary'} icon={ThumbsUp} disabled={busy || own}
                                  onClick={() => guard('upvote') && act(() => ask.voteAnswer(a.id))} aria-pressed={voted.has(a.id)}>
                                  {a.vote_count}
                                </Button>
                                {mine && !best && <Button size="sm" variant="secondary" icon={CheckCircle2} disabled={busy} onClick={() => act(() => ask.acceptAnswer(a.id), 'Marked as best answer')}>Best answer</Button>}
                                {(own || isStaff) && <Button size="sm" variant="ghost" icon={Trash2} disabled={busy} onClick={() => window.confirm('Delete this answer?') && act(() => ask.deleteAnswer(a.id), 'Answer deleted')} aria-label="Delete answer" />}
                                {!own && <ReportButton targetType="answer" targetId={a.id} />}
                              </div>
                            </Card>
                          </li>
                        );
                      })}
                    </ul>
                  );
                }}
              </LoadState>

              <Card>
                <form onSubmit={post} className="space-y-3">
                  <Textarea label="Your answer" value={text} onChange={(e) => setText(e.target.value)} maxLength={3000} rows={4} placeholder="Share what you know. Be kind and clear." />
                  <p className="text-xs mv-muted">Answers are from community members, not experts. For health, money or legal matters, ask a professional.</p>
                  <Button type="submit" disabled={busy || text.trim().length < 2}>Post answer</Button>
                </form>
              </Card>
            </>
          );
        }}
      </LoadState>
    </div>
  );
}
