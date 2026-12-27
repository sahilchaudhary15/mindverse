import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HelpCircle, Map as MapIcon, Orbit, Pencil, Search, Star, Trash2 } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { Input, Select, Textarea } from '../../components/ui/Input.jsx';
import Modal from '../../components/ui/Modal.jsx';
import Avatar from '../../components/ui/Avatar.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import { LabelLegend } from '../../components/common/ContentBadge.jsx';
import ScenarioCard, { categoryName } from '../../components/whatif/ScenarioCard.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { WHATIF_CATEGORIES } from '../../lib/constants.js';
import { timeAgo } from '../../lib/utils.js';
import { deleteQuestion, listCommunityQuestions, listMyQuestions, listScenarios, updateQuestion } from '../../services/whatIfService.js';

export const QUESTION_STATUS = {
  pending: { label: 'Pending', tone: 'neutral' },
  under_review: { label: 'Under review', tone: 'sky' },
  approved: { label: 'Approved', tone: 'emerald' },
  published: { label: 'Published', tone: 'amber' },
  rejected: { label: 'Rejected', tone: 'rose' },
};

function Explore() {
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const state = useAsync(() => listScenarios({ category, search: term }), [category, term]);
  const featured = useAsync(() => listScenarios({ featuredOnly: true, limit: 3 }), []);

  return (
    <>
      <form
        className="relative mb-4"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setTerm(search);
        }}
      >
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 mv-muted" />
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            if (!e.target.value) setTerm('');
          }}
          placeholder="Search What If scenarios…"
          aria-label="Search scenarios"
          className="w-full rounded-xl mv-surface pl-10 pr-4 py-2.5 text-sm"
        />
      </form>
      <Tabs
        className="mb-5"
        value={category}
        onChange={setCategory}
        tabs={[{ id: '', label: 'All' }, ...WHATIF_CATEGORIES.map((c) => ({ id: c.id, label: c.label }))]}
      />
      {!category && !term && featured.data?.length > 0 && (
        <section className="mb-8" aria-label="Featured">
          <h2 className="font-semibold mb-3 flex items-center gap-2">
            <Star className="w-4 h-4 text-amber-500" /> Featured
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {featured.data.map((s) => (
              <ScenarioCard key={s.id} scenario={s} />
            ))}
          </div>
        </section>
      )}
      <LoadState
        state={state}
        rows={4}
        isEmpty={(d) => d.length === 0}
        empty={{
          icon: Orbit,
          title: 'No scenarios found',
          text: term || category ? 'Try another category or search term.' : 'New scenarios are on the way.',
        }}
      >
        {(list) => (
          <div className="grid gap-4 md:grid-cols-2">
            {list.map((s) => (
              <ScenarioCard key={s.id} scenario={s} />
            ))}
          </div>
        )}
      </LoadState>
    </>
  );
}

function EditQuestion({ q, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ question: q.question, details: q.details, category: q.category });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await updateQuestion(q.id, form);
      toast('Question updated', 'success');
      onSaved();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Edit your question">
      <form onSubmit={save} className="space-y-3">
        <Input label="Question" name="question" value={form.question} onChange={set('question')} maxLength={300} />
        <Textarea label="Details" name="details" value={form.details} onChange={set('details')} maxLength={2000} />
        <Select
          label="Category"
          name="category"
          value={form.category}
          onChange={set('category')}
          options={WHATIF_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
        />
        {error && (
          <p role="alert" className="text-sm text-rose-500">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </form>
    </Modal>
  );
}

function MyQuestions() {
  const { user, isAuthed } = useAuth();
  const toast = useToast();
  const state = useAsync(() => listMyQuestions(user.id), [user?.id], { enabled: isAuthed });
  const [editing, setEditing] = useState(null);

  if (!isAuthed) {
    return (
      <Card className="text-center">
        <p className="mb-3 text-sm">Sign in to submit What If questions and follow their review.</p>
        <Button as={Link} to="/login">
          Sign in
        </Button>
      </Card>
    );
  }

  const remove = async (q) => {
    try {
      await deleteQuestion(q.id);
      toast('Question deleted', 'success');
      state.reload();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };

  return (
    <>
      <LoadState
        state={state}
        isEmpty={(d) => d.length === 0}
        empty={{
          icon: HelpCircle,
          title: 'No questions yet',
          text: 'Ask the universe something. Approved questions can become Official Discoveries.',
          action: (
            <Link to="/create?type=question" className="text-brand-purple text-sm font-medium">
              Ask a What If question
            </Link>
          ),
        }}
      >
        {(list) => (
          <ul className="space-y-3">
            {list.map((q) => {
              const st = QUESTION_STATUS[q.status] || QUESTION_STATUS.pending;
              return (
                <li key={q.id}>
                  <Card>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      <Badge tone="blue">{categoryName(q.category)}</Badge>
                      <span className="text-xs mv-muted">{timeAgo(q.created_at)}</span>
                    </div>
                    <h3 className="font-semibold">{q.question}</h3>
                    {q.details && <p className="text-sm mv-muted mt-1 whitespace-pre-wrap">{q.details}</p>}
                    {q.review_note && (
                      <p className="text-sm mt-2 rounded-xl mv-surface-2 p-3">
                        <b>Reviewer note:</b> {q.review_note}
                      </p>
                    )}
                    {q.status === 'pending' && (
                      <div className="mt-3 flex gap-2">
                        <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditing(q)}>
                          Edit
                        </Button>
                        <Button variant="ghost" size="sm" icon={Trash2} onClick={() => remove(q)}>
                          Delete
                        </Button>
                      </div>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </LoadState>
      {editing && (
        <EditQuestion
          q={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            state.reload();
          }}
        />
      )}
    </>
  );
}

function CommunityQuestions() {
  const state = useAsync(() => listCommunityQuestions(50), []);
  return (
    <LoadState state={state} rows={3} isEmpty={(d) => d.length === 0} empty={{ icon: HelpCircle, title: 'No community questions yet', text: 'Ask a What If. Once the team approves it, it shows up here for everyone.' }}>
      {(items) => (
        <ul className="space-y-3">
          {items.map((q) => (
            <li key={q.id}>
              <Card className="space-y-2">
                <div className="flex items-center gap-2 text-xs mv-muted flex-wrap">
                  <Avatar name={q.username} src={q.avatar_url} size="sm" />
                  <Link to={`/u/${q.username}`} className="font-semibold hover:text-brand-purple">@{q.username}</Link>
                  <span>· {timeAgo(q.created_at)}</span>
                  <Badge>{categoryName(q.category)}</Badge>
                  {q.status === 'published' && <Badge tone="emerald">Answered</Badge>}
                </div>
                <h3 className="font-semibold">{q.question}</h3>
                {q.details && <p className="text-sm mv-muted whitespace-pre-wrap break-words">{q.details}</p>}
                {q.scenario_slug ? (
                  <Link to={`/what-if/${q.scenario_slug}`} className="text-sm text-brand-purple font-medium">Read the answer →</Link>
                ) : (
                  <p className="text-xs mv-muted">Approved by the team. A researched answer may come later.</p>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </LoadState>
  );
}

export default function WhatIfUniverse() {
  const [tab, setTab] = useState('explore');
  return (
    <div>
      <PageHeader
        icon={Orbit}
        title="What If Universe"
        subtitle="Explore hypothetical questions, follow their consequences, and see how clearly each answer is labelled."
        action={
          <div className="flex flex-wrap gap-2">
            <Button as={Link} to="/what-if/map" variant="secondary" icon={MapIcon}>
              Multiverse Map
            </Button>
            <Button as={Link} to="/create?type=question" icon={HelpCircle}>
              Ask a What If
            </Button>
          </div>
        }
      />
      <div className="mb-5">
        <LabelLegend />
      </div>
      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'explore', label: 'Explore' },
          { id: 'community', label: 'Community' },
          { id: 'mine', label: 'My questions' },
        ]}
      />
      {tab === 'explore' ? <Explore /> : tab === 'community' ? <CommunityQuestions /> : <MyQuestions />}
    </div>
  );
}
