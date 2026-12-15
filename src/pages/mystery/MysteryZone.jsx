import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Eye, Plus, Puzzle, XCircle } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { Input, Select, Textarea } from '../../components/ui/Input.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import useRequireAuth from '../../components/common/useRequireAuth.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { DIFFICULTIES } from '../../lib/constants.js';
import { MYSTERY_TYPES, listMyProgress, listMysteries, submitMystery } from '../../services/mysteryService.js';

const TONE = { Easy: 'emerald', Medium: 'amber', Hard: 'rose' };
export const typeLabel = (id) => MYSTERY_TYPES.find((t) => t.id === id)?.label || id;

function SubmitModal({ onClose }) {
  const toast = useToast();
  const [f, setF] = useState({
    title: '',
    story: '',
    difficulty: 'Medium',
    category: 'logical',
    clue1: '',
    clue2: '',
    hint1: '',
    hint2: '',
    answer: '',
    explanation: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await submitMystery({
        title: f.title,
        story: f.story,
        difficulty: f.difficulty,
        category: f.category,
        clues: [f.clue1, f.clue2],
        hints: [f.hint1, f.hint2],
        answer: f.answer,
        explanation: f.explanation,
      });
      toast('Mystery submitted for review', 'success');
      onClose();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Submit a mystery">
      <form onSubmit={submit} className="space-y-3">
        <p className="text-xs mv-muted">Submissions are reviewed by an admin before they appear. Separate alternate accepted answers with “|”.</p>
        <Input label="Title" name="title" value={f.title} onChange={set('title')} maxLength={150} />
        <Textarea label="Story" name="story" value={f.story} onChange={set('story')} rows={5} maxLength={5000} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Type" name="category" value={f.category} onChange={set('category')} options={MYSTERY_TYPES.map((t) => ({ value: t.id, label: t.label }))} />
          <Select label="Difficulty" name="difficulty" value={f.difficulty} onChange={set('difficulty')} options={DIFFICULTIES} />
        </div>
        <Input label="Clue 1" name="clue1" value={f.clue1} onChange={set('clue1')} maxLength={500} />
        <Input label="Clue 2 (optional)" name="clue2" value={f.clue2} onChange={set('clue2')} maxLength={500} />
        <Input label="Hint 1 (optional)" name="hint1" value={f.hint1} onChange={set('hint1')} maxLength={500} />
        <Input label="Hint 2 (optional)" name="hint2" value={f.hint2} onChange={set('hint2')} maxLength={500} />
        <Input label="Answer" name="answer" value={f.answer} onChange={set('answer')} maxLength={300} />
        <Textarea label="Explanation" name="explanation" value={f.explanation} onChange={set('explanation')} rows={3} maxLength={4000} />
        {error && (
          <p role="alert" className="text-sm text-rose-500">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Submitting…' : 'Submit for review'}
        </Button>
      </form>
    </Modal>
  );
}

export default function MysteryZone() {
  const { user, isAuthed } = useAuth();
  const guard = useRequireAuth();
  const [category, setCategory] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [view, setView] = useState('all');
  const [submitOpen, setSubmitOpen] = useState(false);
  const list = useAsync(() => listMysteries({ category, difficulty }), [category, difficulty]);
  const progress = useAsync(() => listMyProgress(user.id), [user?.id], { enabled: isAuthed });
  const prog = progress.data || {};
  const solvedCount = Object.values(prog).filter((p) => p.solved).length;

  return (
    <div>
      <PageHeader
        icon={Puzzle}
        title="Mystery Zone"
        subtitle="Read the story, study the clues, and work out the answer. Hints cost a little XP."
        action={
          <Button icon={Plus} variant="secondary" onClick={() => guard('submit a mystery') && setSubmitOpen(true)}>
            Submit a mystery
          </Button>
        }
      />
      {isAuthed && (
        <p className="mb-4 text-sm mv-muted">
          You have solved <b className="text-[color:var(--text)]">{solvedCount}</b> mystery{solvedCount === 1 ? '' : 'ies'}.
        </p>
      )}
      <Tabs
        className="mb-3"
        value={category}
        onChange={setCategory}
        tabs={[{ id: '', label: 'All types' }, ...MYSTERY_TYPES.map((t) => ({ id: t.id, label: t.label }))]}
      />
      <Tabs
        className="mb-3"
        value={difficulty}
        onChange={setDifficulty}
        tabs={[{ id: '', label: 'Any difficulty' }, ...DIFFICULTIES.map((d) => ({ id: d, label: d }))]}
      />
      {isAuthed && (
        <Tabs
          className="mb-5"
          value={view}
          onChange={setView}
          tabs={[
            { id: 'all', label: 'All' },
            { id: 'todo', label: 'Unsolved' },
            { id: 'done', label: 'Completed' },
          ]}
        />
      )}
      <LoadState
        state={list}
        rows={4}
        isEmpty={(d) => d.length === 0}
        empty={{ icon: Puzzle, title: 'No mysteries match', text: 'Try different filters.' }}
      >
        {(all) => {
          const shown = all.filter((m) => (view === 'done' ? prog[m.id]?.solved : view === 'todo' ? !prog[m.id]?.solved : true));
          if (!shown.length) {
            return <Card className="text-center text-sm mv-muted">Nothing here yet.</Card>;
          }
          return (
            <div className="grid gap-4 md:grid-cols-2">
              {shown.map((m) => {
                const p = prog[m.id];
                return (
                  <Card key={m.id} as={Link} to={`/mysteries/${m.id}`} hover className="block animate-fade-up">
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      <Badge tone="purple">{typeLabel(m.category)}</Badge>
                      <Badge tone={TONE[m.difficulty]}>{m.difficulty}</Badge>
                      {p?.solved && (
                        <Badge tone="emerald" icon={CheckCircle2}>
                          Solved · +{p.xp} XP
                        </Badge>
                      )}
                      {p?.gaveUp && !p.solved && (
                        <Badge tone="neutral" icon={Eye}>
                          Revealed
                        </Badge>
                      )}
                      {p && !p.solved && !p.gaveUp && (
                        <Badge tone="sky" icon={XCircle}>
                          In progress
                        </Badge>
                      )}
                    </div>
                    <h3 className="font-semibold mb-1">{m.title}</h3>
                    <p className="text-sm mv-muted line-clamp-3">{m.story}</p>
                  </Card>
                );
              })}
            </div>
          );
        }}
      </LoadState>
      {submitOpen && <SubmitModal onClose={() => setSubmitOpen(false)} />}
    </div>
  );
}
