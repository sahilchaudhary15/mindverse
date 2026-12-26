import { useState } from 'react';
import { MessageSquareHeart } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import { Select, Textarea } from '../components/ui/Input.jsx';
import LoadState from '../components/common/LoadState.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { friendlyError } from '../lib/api.js';
import { timeAgo } from '../lib/utils.js';
import { FEEDBACK_KINDS, listMyFeedback, sendFeedback } from '../services/feedbackService.js';

const STATUS_LABEL = { new: 'Sent', seen: 'Seen by team', done: 'Done' };

export default function Feedback() {
  const { user } = useAuth();
  const toast = useToast();
  const [kind, setKind] = useState('idea');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = useAsync(() => listMyFeedback(user.id), [user.id]);

  const submit = async (e) => {
    e.preventDefault();
    if (message.trim().length < 5) return toast('Please write at least 5 characters.', 'error');
    setBusy(true);
    try {
      await sendFeedback(user.id, { kind, message });
      setMessage('');
      toast('Thank you! Your feedback was sent.', 'success');
      mine.reload();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader icon={MessageSquareHeart} title="Send feedback" subtitle="Found a bug or have an idea? Tell the MINDVERSE team." />
      <Card>
        <form onSubmit={submit} className="space-y-3">
          <Select label="What is it about?" value={kind} onChange={(e) => setKind(e.target.value)} options={FEEDBACK_KINDS} />
          <Textarea label="Your message" value={message} maxLength={2000} onChange={(e) => setMessage(e.target.value)} placeholder="Write what happened or what you would like to see." />
          <div className="flex items-center justify-between">
            <span className="text-xs mv-muted">{message.length}/2000</span>
            <Button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send feedback'}</Button>
          </div>
        </form>
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">Your recent feedback</h2>
        <LoadState state={mine} rows={2} isEmpty={(d) => d.length === 0} empty={{ title: 'No feedback sent yet' }}>
          {(rows) => (
            <ul className="space-y-3">
              {rows.map((f) => (
                <li key={f.id} className="text-sm border-t border-[rgb(var(--border))] pt-3 first:border-0 first:pt-0">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge>{f.kind}</Badge>
                    <span className="text-xs mv-muted">{STATUS_LABEL[f.status]} · {timeAgo(f.created_at)}</span>
                  </div>
                  <p className="whitespace-pre-wrap">{f.message}</p>
                </li>
              ))}
            </ul>
          )}
        </LoadState>
      </Card>
    </div>
  );
}
