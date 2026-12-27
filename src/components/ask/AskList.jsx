import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HelpCircle } from 'lucide-react';
import Button from '../ui/Button.jsx';
import LoadState from '../common/LoadState.jsx';
import AskCard from './AskCard.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { listAnswerPreviews, listQuestions } from '../../services/askService.js';

/** Latest Just Ask questions with their top answers, and a Load more button. */
export default function AskList({ category = '', unanswered = false, pageSize = 10 }) {
  const [count, setCount] = useState(pageSize);
  const state = useAsync(async () => {
    const questions = await listQuestions({ category, unanswered, limit: count });
    const previews = await listAnswerPreviews(questions).catch(() => ({}));
    return { questions, previews };
  }, [category, unanswered, count]);
  const shown = state.data ? { ...state, loading: false } : state;
  return (
    <LoadState state={shown} rows={3} isEmpty={(d) => d.questions.length === 0}
      empty={{ icon: HelpCircle, title: 'No questions here yet', text: 'Got a doubt? Ask it and let the community answer.', action: <Link to="/create?type=question" className="text-brand-purple text-sm font-medium">Ask a question</Link> }}>
      {({ questions, previews }) => (
        <div className="space-y-4 max-w-2xl">
          {questions.map((q) => <AskCard key={q.id} question={q} preview={previews[q.id]} />)}
          {questions.length >= count && (
            <div className="text-center">
              <Button variant="secondary" onClick={() => setCount((n) => n + pageSize)} disabled={state.loading}>Load more</Button>
            </div>
          )}
        </div>
      )}
    </LoadState>
  );
}
