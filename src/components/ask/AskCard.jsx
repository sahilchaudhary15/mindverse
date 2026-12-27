import { Link } from 'react-router-dom';
import { CheckCircle2, MessageCircle } from 'lucide-react';
import Card from '../ui/Card.jsx';
import Badge from '../ui/Badge.jsx';
import Avatar from '../ui/Avatar.jsx';
import { askCategoryName } from '../../lib/askCategories.js';
import { timeAgo } from '../../lib/utils.js';

/** A Just Ask question with a preview of its best answer. */
export default function AskCard({ question: q, preview }) {
  const solved = !!q.accepted_answer_id;
  return (
    <Card as={Link} to={`/ask/${q.id}`} hover className="block space-y-2 animate-fade-up">
      <div className="flex items-center gap-2 text-xs mv-muted flex-wrap">
        <Avatar name={q.author?.username || '?'} src={q.author?.avatar_url} size="sm" />
        <span className="font-semibold">@{q.author?.username}</span>
        <span>· {timeAgo(q.created_at)}</span>
        <Badge tone="purple">{askCategoryName(q.category)}</Badge>
      </div>
      <h3 className="font-semibold break-words">{q.title}</h3>
      {q.body && <p className="text-sm mv-muted line-clamp-2 whitespace-pre-wrap break-words">{q.body}</p>}
      {preview && (
        <div className="rounded-xl bg-brand-purple/10 px-3 py-2 text-sm">
          <p className="text-xs font-semibold mb-0.5">{solved && preview.id === q.accepted_answer_id ? 'Best answer' : 'Top answer'} by @{preview.author?.username}</p>
          <p className="line-clamp-3 whitespace-pre-wrap break-words">{preview.body}</p>
        </div>
      )}
      <div className="flex items-center gap-3 text-xs mv-muted">
        <span className="inline-flex items-center gap-1"><MessageCircle className="w-3.5 h-3.5" /> {q.answers_count} {q.answers_count === 1 ? 'answer' : 'answers'}</span>
        {solved && <span className="inline-flex items-center gap-1 text-emerald-500 font-medium"><CheckCircle2 className="w-3.5 h-3.5" /> Solved</span>}
        {!q.answers_count && <span className="text-brand-purple font-medium">Be the first to answer</span>}
      </div>
    </Card>
  );
}
