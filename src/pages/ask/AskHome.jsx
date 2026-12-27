import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HelpCircle } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import AskList from '../../components/ask/AskList.jsx';
import { ASK_CATEGORIES } from '../../lib/askCategories.js';

export default function AskHome() {
  const [category, setCategory] = useState('');
  const [unanswered, setUnanswered] = useState(false);
  return (
    <div>
      <PageHeader icon={HelpCircle} title="Just Ask" subtitle="Ask anything. People from the community will answer."
        action={<Button as={Link} to="/create?type=question" icon={HelpCircle}>Ask a question</Button>} />
      <Tabs className="mb-3" value={category} onChange={setCategory} tabs={[{ id: '', label: 'All' }, ...ASK_CATEGORIES.map((c) => ({ id: c.id, label: c.label }))]} />
      <Tabs className="mb-5" value={unanswered ? 'un' : 'all'} onChange={(v) => setUnanswered(v === 'un')} tabs={[{ id: 'all', label: 'Latest' }, { id: 'un', label: 'Needs an answer' }]} />
      <AskList category={category} unanswered={unanswered} />
    </div>
  );
}
