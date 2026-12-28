import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Eye, EyeOff, Flag, HelpCircle, Pencil, Plus, Shield, Star, Trash2, X } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { Input, Select, Textarea } from '../../components/ui/Input.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import { categoryName } from '../../components/whatif/ScenarioCard.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { WHATIF_CATEGORIES } from '../../lib/constants.js';
import { timeAgo } from '../../lib/utils.js';
import * as admin from '../../services/adminService.js';
import { DISCOVERY_CATS } from '../../services/discoveryService.js';
import { QUESTION_STATUS } from '../whatif/WhatIfUniverse.jsx';
import { AnnouncementsTab, AuditTab, CommunitiesTab, Overview, FeedbackTab, PostsTab, QuizzesTab, ReportsTab, UsersTab } from './GovernanceTabs.jsx';

/** Runs an admin action, shows feedback, and refreshes the list. */
function useAction(reload) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (fn, okMsg) => {
    setBusy(true);
    try {
      await fn();
      if (okMsg) toast(okMsg, 'success');
      await reload();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return { run, busy };
}

// ---------------------------------------------------------------- questions
function PublishModal({ question, onClose, onDone }) {
  const scenarios = useAsync(admin.listScenariosAdmin, []);
  const [scenarioId, setScenarioId] = useState('');
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await admin.publishOfficial(question.id, scenarioId);
      toast('Published as an Official Discovery. The author was notified and awarded XP.', 'success');
      onDone();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Publish as Official Discovery">
      <p className="text-sm mb-3">
        Choose the researched scenario that answers <b>“{question.question}”</b>. It will be published and labelled as an Official Discovery.
      </p>
      <LoadState state={scenarios} rows={1} skeletonClass="h-10" isEmpty={(d) => d.length === 0} empty={{ title: 'Create a scenario first', text: 'Use the Scenarios tab to write the researched answer.' }}>
        {(list) => (
          <div className="space-y-3">
            <Select
              label="Scenario"
              name="scenario"
              value={scenarioId}
              onChange={(e) => setScenarioId(e.target.value)}
              options={[{ value: '', label: 'Choose…' }, ...list.map((s) => ({ value: s.id, label: `${s.title} (${s.status})` }))]}
            />
            <Button onClick={go} disabled={!scenarioId || busy}>
              {busy ? 'Publishing…' : 'Publish'}
            </Button>
          </div>
        )}
      </LoadState>
    </Modal>
  );
}

function Questions() {
  const [status, setStatus] = useState('pending');
  const state = useAsync(() => admin.listQuestions(status), [status]);
  const { run, busy } = useAction(state.reload);
  const [publishing, setPublishing] = useState(null);
  const [note, setNote] = useState({});

  return (
    <>
      <Tabs
        className="mb-4"
        value={status}
        onChange={setStatus}
        tabs={[{ id: '', label: 'All' }, ...Object.entries(QUESTION_STATUS).map(([id, v]) => ({ id, label: v.label }))]}
      />
      <LoadState state={state} rows={3} isEmpty={(d) => d.length === 0} empty={{ icon: HelpCircle, title: 'No questions here' }}>
        {(rows) => (
          <ul className="space-y-3">
            {rows.map((q) => {
              const st = QUESTION_STATUS[q.status];
              return (
                <li key={q.id}>
                  <Card>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      <Badge tone="blue">{categoryName(q.category)}</Badge>
                      <span className="text-xs mv-muted">
                        @{q.author?.username} · {timeAgo(q.created_at)}
                      </span>
                    </div>
                    <p className="font-semibold">{q.question}</p>
                    {q.details && <p className="text-sm mv-muted mt-1 whitespace-pre-wrap">{q.details}</p>}
                    {q.status !== 'published' && (
                      <div className="mt-3 space-y-2">
                        <Input
                          name={`note-${q.id}`}
                          aria-label="Note to the author"
                          placeholder="Note to the author (optional, shown on rejection or review)"
                          value={note[q.id] ?? q.review_note ?? ''}
                          onChange={(e) => setNote((n) => ({ ...n, [q.id]: e.target.value }))}
                          maxLength={1000}
                        />
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => admin.setQuestionStatus(q.id, 'under_review', note[q.id]), 'Marked under review')}>
                            Under review
                          </Button>
                          <Button size="sm" variant="secondary" icon={Check} disabled={busy} onClick={() => run(() => admin.setQuestionStatus(q.id, 'approved', note[q.id]), 'Approved')}>
                            Approve
                          </Button>
                          <Button size="sm" variant="secondary" icon={X} disabled={busy} onClick={() => run(() => admin.setQuestionStatus(q.id, 'rejected', note[q.id]), 'Rejected')}>
                            Reject
                          </Button>
                          <Button size="sm" icon={Star} disabled={busy || q.status === 'rejected'} onClick={() => setPublishing(q)}>
                            Publish as Official
                          </Button>
                        </div>
                      </div>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </LoadState>
      {publishing && (
        <PublishModal
          question={publishing}
          onClose={() => setPublishing(null)}
          onDone={() => {
            setPublishing(null);
            state.reload();
          }}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------- scenarios
const blankPath = () => ({ choice_label: '', outcome: '', detail: '', consequences: '', plausibility: 'hypothesis', is_unexpected: false });

function ScenarioForm({ onClose, onDone }) {
  const { user } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({
    title: '',
    category: 'space',
    intro: '',
    background: '',
    explanation: '',
    facts: '',
    content_type: 'hypothesis',
    source_kind: 'curated',
  });
  const [paths, setPaths] = useState([blankPath(), blankPath()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const setPath = (i, k, v) => setPaths((p) => p.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await admin.createScenario(user.id, {
        ...f,
        facts: f.facts.split('\n'),
        paths: paths.map((p) => ({ ...p, consequences: p.consequences.split('\n') })),
      });
      toast('Scenario saved as a draft. Publish it when ready.', 'success');
      onDone();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="New scenario">
      <form onSubmit={save} className="space-y-3">
        <Input label="Title" name="title" value={f.title} onChange={set('title')} maxLength={200} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Category" name="category" value={f.category} onChange={set('category')} options={WHATIF_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} />
          <Select
            label="Overall label"
            name="content_type"
            value={f.content_type}
            onChange={set('content_type')}
            options={[
              { value: 'fact', label: 'Scientific fact' },
              { value: 'hypothesis', label: 'Scientific hypothesis' },
              { value: 'fiction', label: 'Fictional imagination' },
            ]}
          />
        </div>
        <Textarea label="Introduction" name="intro" value={f.intro} onChange={set('intro')} rows={3} maxLength={3000} />
        <Textarea label="Background" name="background" value={f.background} onChange={set('background')} rows={3} maxLength={6000} />
        <Textarea label="Scientific facts (one per line)" name="facts" value={f.facts} onChange={set('facts')} rows={3} />
        <Textarea label="Scientific explanation" name="explanation" value={f.explanation} onChange={set('explanation')} rows={3} maxLength={10000} />
        <h3 className="font-semibold pt-2">Exploration paths</h3>
        {paths.map((p, i) => (
          <fieldset key={i} className="mv-surface-2 rounded-xl p-3 space-y-2">
            <legend className="text-xs mv-muted px-1">Path {i + 1}</legend>
            <Input label="Name" name={`pl${i}`} value={p.choice_label} onChange={(e) => setPath(i, 'choice_label', e.target.value)} maxLength={200} />
            <Textarea label="Outcome" name={`po${i}`} rows={2} value={p.outcome} onChange={(e) => setPath(i, 'outcome', e.target.value)} maxLength={4000} />
            <Textarea label="In depth" name={`pd${i}`} rows={2} value={p.detail} onChange={(e) => setPath(i, 'detail', e.target.value)} maxLength={8000} />
            <Textarea label="Consequences (one per line)" name={`pc${i}`} rows={2} value={p.consequences} onChange={(e) => setPath(i, 'consequences', e.target.value)} />
            <div className="flex flex-wrap items-end gap-3">
              <Select
                label="Label"
                name={`pp${i}`}
                value={p.plausibility}
                onChange={(e) => setPath(i, 'plausibility', e.target.value)}
                options={[
                  { value: 'fact', label: 'Scientific fact' },
                  { value: 'hypothesis', label: 'Hypothesis' },
                  { value: 'fiction', label: 'Fiction' },
                ]}
              />
              <label className="flex items-center gap-2 text-sm pb-2">
                <input type="checkbox" checked={p.is_unexpected} onChange={(e) => setPath(i, 'is_unexpected', e.target.checked)} /> Unexpected possibility
              </label>
              {paths.length > 1 && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setPaths((x) => x.filter((_, j) => j !== i))}>
                  Remove
                </Button>
              )}
            </div>
          </fieldset>
        ))}
        {paths.length < 8 && (
          <Button type="button" variant="secondary" size="sm" icon={Plus} onClick={() => setPaths((p) => [...p, blankPath()])}>
            Add path
          </Button>
        )}
        {error && (
          <p role="alert" className="text-sm text-rose-500">
            {error}
          </p>
        )}
        <div>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save draft'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Scenarios() {
  const state = useAsync(admin.listScenariosAdmin, []);
  const { run, busy } = useAction(state.reload);
  const [creating, setCreating] = useState(false);
  return (
    <>
      <div className="mb-4">
        <Button icon={Plus} onClick={() => setCreating(true)}>
          New scenario
        </Button>
      </div>
      <LoadState state={state} rows={3} skeletonClass="h-16" isEmpty={(d) => d.length === 0} empty={{ title: 'No scenarios' }}>
        {(rows) => (
          <ul className="space-y-2">
            {rows.map((s) => (
              <li key={s.id}>
                <Card className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <Link to={`/what-if/${s.slug}`} className="font-medium text-sm hover:text-brand-purple">
                      {s.title}
                    </Link>
                    <div className="flex gap-1.5 mt-1">
                      <Badge tone={s.status === 'published' ? 'emerald' : 'neutral'}>{s.status}</Badge>
                      <Badge tone="blue">{categoryName(s.category)}</Badge>
                      {s.source_kind === 'official' && <Badge tone="amber">Official</Badge>}
                      {s.featured && <Badge tone="purple">Featured</Badge>}
                    </div>
                  </div>
                  <Button size="sm" variant="secondary" icon={s.status === 'published' ? EyeOff : Eye} disabled={busy} onClick={() => run(() => admin.setScenarioStatus(s.id, s.status === 'published' ? 'draft' : 'published'), s.status === 'published' ? 'Unpublished' : 'Published')}>
                    {s.status === 'published' ? 'Unpublish' : 'Publish'}
                  </Button>
                  <Button size="sm" variant="secondary" icon={Star} disabled={busy} onClick={() => run(() => admin.setScenarioFeatured(s.id, !s.featured), s.featured ? 'Removed from featured' : 'Featured')}>
                    {s.featured ? 'Unfeature' : 'Feature'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Trash2}
                    disabled={busy}
                    aria-label={`Delete ${s.title}`}
                    onClick={() => window.confirm(`Delete “${s.title}” and all its paths?`) && run(() => admin.deleteScenario(s.id), 'Deleted')}
                  />
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadState>
      {creating && (
        <ScenarioForm
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false);
            state.reload();
          }}
        />
      )}
    </>
  );
}

// -------------------------------------------------------------- discoveries
function DiscoveryForm({ onClose, onDone }) {
  const { user } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ title: '', summary: '', body: '', category: 'science', source_note: '', tags: '', featured: false, publish: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await admin.createDiscovery(user.id, { ...f, tags: f.tags.split(',') });
      toast('Discovery saved', 'success');
      onDone();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="New discovery">
      <form onSubmit={save} className="space-y-3">
        <Input label="Title" name="title" value={f.title} onChange={set('title')} maxLength={200} />
        <Textarea label="Summary" name="summary" value={f.summary} onChange={set('summary')} rows={2} maxLength={400} />
        <Textarea label="Full text" name="body" value={f.body} onChange={set('body')} rows={5} maxLength={8000} />
        <Select label="Category" name="category" value={f.category} onChange={set('category')} options={DISCOVERY_CATS.map((c) => ({ value: c.id, label: c.label }))} />
        <Input label="Source" name="source_note" value={f.source_note} onChange={set('source_note')} maxLength={300} placeholder="Where can readers verify this?" />
        <Input label="Tags (comma separated)" name="tags" value={f.tags} onChange={set('tags')} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.featured} onChange={(e) => setF((x) => ({ ...x, featured: e.target.checked }))} /> Featured
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.publish} onChange={(e) => setF((x) => ({ ...x, publish: e.target.checked }))} /> Publish now
        </label>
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

function Discoveries() {
  const state = useAsync(admin.listDiscoveriesAdmin, []);
  const { run, busy } = useAction(state.reload);
  const [creating, setCreating] = useState(false);
  return (
    <>
      <div className="mb-4">
        <Button icon={Plus} onClick={() => setCreating(true)}>
          New discovery
        </Button>
      </div>
      <LoadState state={state} rows={3} skeletonClass="h-14" isEmpty={(d) => d.length === 0} empty={{ title: 'No discoveries' }}>
        {(rows) => (
          <ul className="space-y-2">
            {rows.map((d) => (
              <li key={d.id}>
                <Card className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <Link to={`/discovery/${d.slug}`} className="font-medium text-sm hover:text-brand-purple">
                      {d.title}
                    </Link>
                    <div className="flex gap-1.5 mt-1">
                      <Badge tone={d.status === 'published' ? 'emerald' : 'neutral'}>{d.status}</Badge>
                      {d.featured && <Badge tone="purple">Featured</Badge>}
                    </div>
                  </div>
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => admin.setDiscoveryStatus(d.id, d.status === 'published' ? 'draft' : 'published'), 'Updated')}>
                    {d.status === 'published' ? 'Unpublish' : 'Publish'}
                  </Button>
                  <Button size="sm" variant="secondary" icon={Star} disabled={busy} onClick={() => run(() => admin.setDiscoveryFeatured(d.id, !d.featured), 'Updated')}>
                    {d.featured ? 'Unfeature' : 'Feature'}
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadState>
      {creating && (
        <DiscoveryForm
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false);
            state.reload();
          }}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------- mysteries
function MysteryEditForm({ mystery, onClose, onDone }) {
  const toast = useToast();
  const load = useAsync(() => admin.getMysteryForEdit(mystery.id), [mystery.id]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const f = form || (load.data ? { story: load.data.story, hints: load.data.hints, answer: load.data.answer, explanation: load.data.explanation } : null);
  const set = (patch) => setForm({ ...f, ...patch });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await admin.updateMystery(mystery.id, f);
      toast('Mystery updated', 'success');
      onDone();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Edit mystery">
      <div className="mb-3 rounded-xl mv-surface-2 px-3 py-2 text-sm">
        <p className="font-semibold">{mystery.title}</p>
        <p className="text-xs mv-muted">{mystery.category} · {mystery.difficulty}. Title and type stay the same.</p>
      </div>
      <LoadState state={load} rows={2}>
        {() => f && (
          <form onSubmit={submit} className="space-y-3">
            <Textarea label="Story" name="story" rows={6} maxLength={5000} value={f.story} onChange={(e) => set({ story: e.target.value })} />
            <Input label="Answer" name="answer" maxLength={300} value={f.answer} onChange={(e) => set({ answer: e.target.value })} />
            <Textarea label="Explanation (shown after solving)" name="explanation" rows={3} maxLength={4000} value={f.explanation} onChange={(e) => set({ explanation: e.target.value })} />
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium mb-1">Hints (shown one by one)</legend>
              {f.hints.map((h, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input name={`h${i}`} aria-label={`Hint ${i + 1}`} placeholder={`Hint ${i + 1}`} maxLength={500} value={h} onChange={(e) => set({ hints: f.hints.map((x, k) => (k === i ? e.target.value : x)) })} />
                  <button type="button" aria-label={`Remove hint ${i + 1}`} onClick={() => set({ hints: f.hints.filter((_, k) => k !== i) })} className="text-rose-500 shrink-0"><X className="w-4 h-4" /></button>
                </div>
              ))}
              <Button type="button" size="sm" variant="secondary" icon={Plus} disabled={f.hints.length >= 6} onClick={() => set({ hints: [...f.hints, ''] })}>Add hint</Button>
            </fieldset>
            {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button>
            </div>
          </form>
        )}
      </LoadState>
    </Modal>
  );
}

function Mysteries() {
  const state = useAsync(admin.listPendingMysteries, []);
  const { run, busy } = useAction(state.reload);
  const [editing, setEditing] = useState(null);
  return (<>
    <LoadState state={state} rows={3} isEmpty={(d) => d.length === 0} empty={{ title: 'No mystery submissions' }}>
      {(rows) => (
        <ul className="space-y-3">
          {rows.map((m) => (
            <li key={m.id}>
              <Card>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  <Badge tone={m.status === 'published' ? 'emerald' : m.status === 'rejected' ? 'rose' : 'neutral'}>{m.status}</Badge>
                  <Badge tone="purple">{m.category}</Badge>
                  <Badge tone="amber">{m.difficulty}</Badge>
                  {m.author?.username && <span className="text-xs mv-muted">by @{m.author.username}</span>}
                </div>
                <p className="font-semibold">{m.title}</p>
                <p className="text-sm mv-muted line-clamp-3 mt-1">{m.story}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" icon={Pencil} disabled={busy} onClick={() => setEditing(m)}>Edit</Button>
                  {m.status !== 'published' && (
                    <Button size="sm" icon={Check} disabled={busy} onClick={() => run(() => admin.setMysteryStatus(m.id, 'published'), 'Published')}>
                      Publish
                    </Button>
                  )}
                  {m.status !== 'rejected' && (
                    <Button size="sm" variant="secondary" icon={X} disabled={busy} onClick={() => run(() => admin.setMysteryStatus(m.id, m.status === 'published' ? 'draft' : 'rejected'), 'Updated')}>
                      {m.status === 'published' ? 'Unpublish' : 'Reject'}
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </LoadState>
    {editing && <MysteryEditForm mystery={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); state.reload(); }} />}
  </>);
}

// ------------------------------------------------------------------ reports
const TABS = [
  { id: 'overview', label: 'Overview', adminOnly: true },
  { id: 'users', label: 'Users', adminOnly: true },
  { id: 'posts', label: 'Posts' },
  { id: 'questions', label: 'What If questions' },
  { id: 'scenarios', label: 'Scenarios' },
  { id: 'discoveries', label: 'Discoveries' },
  { id: 'mysteries', label: 'Mysteries' },
  { id: 'quizzes', label: 'Quizzes' },
  { id: 'communities', label: 'Communities', adminOnly: true },
  { id: 'reports', label: 'Reports' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'announcements', label: 'Announcements', adminOnly: true },
  { id: 'audit', label: 'Audit log', adminOnly: true },
];

export default function AdminDashboard() {
  const { isAdmin } = useAuth();
  const tabs = TABS.filter((t) => isAdmin || !t.adminOnly);
  const [tab, setTab] = useState(isAdmin ? 'overview' : 'questions');
  return (
    <div>
      <PageHeader icon={Shield} title="Admin Dashboard" subtitle="Moderate people and content, publish official answers and keep MINDVERSE healthy. Every action is recorded." />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={tabs} />
      {isAdmin && tab === 'overview' && <Overview goto={setTab} />}
      {isAdmin && tab === 'users' && <UsersTab />}
      {tab === 'posts' && <PostsTab />}
      {tab === 'questions' && <Questions />}
      {tab === 'scenarios' && <Scenarios />}
      {tab === 'discoveries' && <Discoveries />}
      {tab === 'mysteries' && <Mysteries />}
      {tab === 'quizzes' && <QuizzesTab />}
      {isAdmin && tab === 'communities' && <CommunitiesTab />}
      {tab === 'reports' && <ReportsTab />}
      {tab === 'feedback' && <FeedbackTab />}
      {isAdmin && tab === 'announcements' && <AnnouncementsTab />}
      {isAdmin && tab === 'audit' && <AuditTab />}
    </div>
  );
}
