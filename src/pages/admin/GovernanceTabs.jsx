import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, Check, Eye, EyeOff, Megaphone, Pencil, Plus, RotateCcw, Trash2, Users } from 'lucide-react';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Modal from '../../components/ui/Modal.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import { Input, Select, Textarea } from '../../components/ui/Input.jsx';
import LoadState from '../../components/common/LoadState.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { timeAgo } from '../../lib/utils.js';
import * as admin from '../../services/adminService.js';
import { listFeedbackAdmin, setFeedbackStatus } from '../../services/feedbackService.js';
import { setCommunityStatus, listCommunitiesAdmin } from '../../services/communityService.js';

/** Runs an action, shows feedback and refreshes. */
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

/** Asks for the reason a moderator must record. Returns null if cancelled. */
const askReason = (what, fallback = '') => {
  const r = window.prompt(`Reason for ${what} (saved in the moderation log):`, fallback);
  return r && r.trim().length >= 3 ? r.trim() : null;
};

// ------------------------------------------------------------------ overview
function Stat({ label, value, tone }) {
  return (
    <Card className="!p-4">
      <p className="text-xs mv-muted">{label}</p>
      <p className={`text-2xl font-bold font-display ${tone || ''}`}>{value ?? '–'}</p>
    </Card>
  );
}

const fmtDateTime = (d) => new Date(d).toLocaleString('en-US', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

export function Overview({ goto }) {
  const state = useAsync(admin.getStats, []);
  return (
    <LoadState state={state} rows={2}>
      {(s) => (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat label="Registered users" value={s.users} />
            <Stat label="Active users (7 days)" value={s.active_users} />
            <Stat label="New users (7 days)" value={s.new_users_7d} />
            <Stat label="Suspended accounts" value={s.suspended} tone={s.suspended ? 'text-rose-500' : ''} />
            <Stat label="Posts" value={s.posts} />
            <Stat label="Communities" value={s.communities} />
            <Stat label="What If questions" value={`${s.questions} (${s.questions_pending} pending)`} />
            <Stat label="Open reports" value={s.reports_open} tone={s.reports_open ? 'text-amber-500' : ''} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => goto('reports')}>Review reports</Button>
            <Button variant="secondary" onClick={() => goto('questions')}>Review What If questions</Button>
          </div>
          <Card>
            <h2 className="font-semibold mb-3">Recent moderation activity</h2>
            {s.recent?.length ? (
              <ul className="space-y-2 text-sm">
                {s.recent.map((r, i) => (
                  <li key={i} className="flex items-center justify-between gap-3">
                    <span>
                      <b>@{r.actor || 'system'}</b> · {String(r.label).replaceAll('_', ' ')} · {r.target_type}
                    </span>
                    <span className="text-xs mv-muted">{timeAgo(r.at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm mv-muted">No moderation actions yet.</p>
            )}
          </Card>
        </div>
      )}
    </LoadState>
  );
}

// --------------------------------------------------------------------- users
export function UsersTab() {
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const state = useAsync(() => admin.searchUsers(term), [term]);
  const { run, busy } = useAction(state.reload);

  const suspend = (u) => {
    const reason = askReason(`suspending @${u.username}`);
    if (reason) run(() => admin.setSuspension(u.id, true, reason), 'Account suspended');
  };
  const restore = (u) => {
    const reason = askReason(`restoring @${u.username}`, 'Appeal reviewed');
    if (reason) run(() => admin.setSuspension(u.id, false, reason), 'Account restored');
  };
  const role = (u, r) => window.confirm(`Change @${u.username} to ${r}?`) && run(() => admin.setRole(u.id, r), 'Role updated');

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setTerm(q.trim());
        }}
        className="flex gap-2"
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by username…" aria-label="Search users" className="flex-1 mv-surface rounded-xl px-4 py-2.5 text-sm focus:border-brand-purple" />
        <Button type="submit">Search</Button>
      </form>
      <LoadState state={state} rows={3} skeletonClass="h-16" isEmpty={(d) => d.length === 0} empty={{ icon: Users, title: 'No users found' }}>
        {(rows) => (
          <ul className="space-y-2">
            {rows.map((u) => (
              <li key={u.id}>
                <Card className="!p-4 flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/u/${u.username}`} className="font-semibold hover:text-brand-purple">@{u.username}</Link>
                      <Badge tone={u.role === 'admin' ? 'amber' : u.role === 'moderator' ? 'purple' : 'neutral'}>{u.role}</Badge>
                      {u.is_banned && <Badge tone="rose">suspended</Badge>}
                      {Number(u.open_reports) > 0 && <Badge tone="amber">{u.open_reports} open reports</Badge>}
                    </div>
                    <p className="text-xs mv-muted">Joined {timeAgo(u.created_at)} · {u.post_count} posts{u.is_banned && u.suspension_reason ? ` · reason: ${u.suspension_reason}` : ''}</p>
                  </div>
                  {u.id !== user.id && u.role !== 'admin' && (
                    <div className="flex flex-wrap gap-2">
                      {u.is_banned ? (
                        <Button size="sm" variant="secondary" icon={RotateCcw} disabled={busy} onClick={() => restore(u)}>Restore</Button>
                      ) : (
                        <Button size="sm" variant="danger" icon={Ban} disabled={busy} onClick={() => suspend(u)}>Suspend</Button>
                      )}
                      <Select name={`role-${u.id}`} aria-label={`Role for ${u.username}`} value={u.role} onChange={(e) => role(u, e.target.value)} className="!w-auto !py-1.5" options={['user', 'moderator', 'admin']} />
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadState>
    </div>
  );
}

// --------------------------------------------------------------------- posts
export function PostsTab() {
  const [hidden, setHidden] = useState(false);
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const state = useAsync(() => admin.listPostsAdmin({ hidden, q: term }), [hidden, term]);
  const { run, busy } = useAction(state.reload);
  const act = (p, action) => {
    const reason = askReason(action === 'remove' ? 'removing this post' : 'restoring this post', action === 'remove' ? 'Violates the community guidelines' : 'Reviewed and allowed');
    if (reason) run(() => admin.moderateContent('post', p.id, action, reason), action === 'remove' ? 'Post removed' : 'Post restored');
  };
  return (
    <div className="space-y-4">
      <Tabs value={hidden ? 'removed' : 'live'} onChange={(t) => setHidden(t === 'removed')} tabs={[{ id: 'live', label: 'Published' }, { id: 'removed', label: 'Removed' }]} />
      <form onSubmit={(e) => { e.preventDefault(); setTerm(q.trim()); }} className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by title…" aria-label="Filter posts" className="flex-1 mv-surface rounded-xl px-4 py-2.5 text-sm focus:border-brand-purple" />
        <Button type="submit">Filter</Button>
      </form>
      <LoadState state={state} rows={3} isEmpty={(d) => d.length === 0} empty={{ title: hidden ? 'No removed posts' : 'No posts found' }}>
        {(rows) => (
          <ul className="space-y-2">
            {rows.map((p) => (
              <li key={p.id}>
                <Card className="!p-4 flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <Link to={`/post/${p.id}`} className="font-semibold hover:text-brand-purple">{p.title}</Link>
                    <p className="text-xs mv-muted">@{p.author?.username} · {timeAgo(p.created_at)} · {p.type}{p.community_id ? ' · community' : ''}</p>
                    {p.body && <p className="text-sm mv-muted line-clamp-2 mt-1">{p.body}</p>}
                  </div>
                  <Button size="sm" variant={hidden ? 'secondary' : 'danger'} icon={hidden ? Eye : EyeOff} disabled={busy} onClick={() => act(p, hidden ? 'restore' : 'remove')}>
                    {hidden ? 'Restore' : 'Remove'}
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadState>
    </div>
  );
}

// --------------------------------------------------------------- communities
export function CommunitiesTab() {
  const state = useAsync(listCommunitiesAdmin, []);
  const { run, busy } = useAction(state.reload);
  const toggle = (c) => {
    const suspend = c.status === 'active';
    const reason = askReason(suspend ? `suspending ${c.name}` : `restoring ${c.name}`, suspend ? 'Repeated rule violations' : 'Appeal accepted');
    if (reason) run(() => setCommunityStatus(c.id, suspend, reason), suspend ? 'Community suspended' : 'Community restored');
  };
  return (
    <LoadState state={state} rows={3} isEmpty={(d) => d.length === 0} empty={{ icon: Users, title: 'No communities yet' }}>
      {(rows) => (
        <ul className="space-y-2">
          {rows.map((c) => (
            <li key={c.id}>
              <Card className="!p-4 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/communities/${c.slug}`} className="font-semibold hover:text-brand-purple">{c.name}</Link>
                    <Badge tone={c.visibility === 'private' ? 'neutral' : 'emerald'}>{c.visibility}</Badge>
                    {c.status === 'suspended' && <Badge tone="rose">suspended</Badge>}
                  </div>
                  <p className="text-xs mv-muted">{c.member_count} members · created {timeAgo(c.created_at)}{c.suspension_reason ? ` · ${c.suspension_reason}` : ''}</p>
                </div>
                <Button size="sm" variant={c.status === 'active' ? 'danger' : 'secondary'} disabled={busy} onClick={() => toggle(c)}>
                  {c.status === 'active' ? 'Suspend' : 'Restore'}
                </Button>
                <Button as={Link} to={`/communities/${c.slug}`} size="sm" variant="ghost">Moderators & posts</Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </LoadState>
  );
}

// ------------------------------------------------------------------- reports
function ReportTarget({ report }) {
  const state = useAsync(() => admin.getReportTarget(report), [report.id]);
  const t = state.data;
  if (state.loading) return <p className="text-xs mv-muted">Loading content…</p>;
  if (!t) return <p className="text-xs mv-muted">The reported content is no longer available.</p>;
  return (
    <div className="mv-surface-2 rounded-xl p-3 text-sm space-y-1">
      {report.target_type === 'profile' && (
        <p>
          <Link to={`/u/${t.username}`} className="font-semibold text-brand-purple">@{t.username}</Link> {t.is_banned && <Badge tone="rose">suspended</Badge>}
          <span className="block mv-muted">{t.bio || 'No bio'}</span>
        </p>
      )}
      {report.target_type === 'post' && (
        <p>
          <Link to={`/post/${t.id}`} className="font-semibold">{t.title}</Link> by @{t.author?.username} {t.is_hidden && <Badge tone="rose">removed</Badge>}
          <span className="block mv-muted line-clamp-3">{t.body}</span>
        </p>
      )}
      {report.target_type === 'comment' && (
        <p>
          Comment by @{t.author?.username} {t.is_hidden && <Badge tone="rose">removed</Badge>}
          <span className="block mv-muted line-clamp-3">{t.body}</span>
        </p>
      )}
      {report.target_type === 'community' && (
        <p>
          <Link to={`/communities/${t.slug}`} className="font-semibold">{t.name}</Link> {t.status === 'suspended' && <Badge tone="rose">suspended</Badge>}
          <span className="block mv-muted line-clamp-3">{t.description}</span>
        </p>
      )}
      {report.target_type === 'message' && <p className="mv-muted">Reported message: “{t.body || '(image)'}”</p>}
    </div>
  );
}

export function ReportsTab() {
  const [status, setStatus] = useState('open');
  const [type, setType] = useState('');
  const state = useAsync(() => admin.listReports(status, type), [status, type]);
  const { run, busy } = useAction(state.reload);

  const resolve = (r, next) => {
    const note = askReason(next === 'dismissed' ? 'dismissing this report' : 'closing this report', next === 'dismissed' ? 'No violation found' : 'Action taken');
    if (note) run(() => admin.resolveReport(r.id, next, note), next === 'dismissed' ? 'Report dismissed' : 'Report resolved');
  };
  /** Take the action on the content, then close the report with the same reason. */
  const takeAction = (r) => {
    const t = r.target_type;
    const reason = askReason(t === 'profile' ? 'suspending this account' : t === 'community' ? 'suspending this community' : 'removing this content', 'Violates the community guidelines');
    if (!reason) return;
    run(async () => {
      if (t === 'profile') await admin.setSuspension(r.target_id, true, reason);
      else if (t === 'community') await setCommunityStatus(r.target_id, true, reason);
      else if (t === 'post' || t === 'comment' || t === 'theory') await admin.moderateContent(t, r.target_id, 'remove', reason, r.id);
      await admin.resolveReport(r.id, 'resolved', reason);
    }, 'Action taken and report resolved');
  };

  return (
    <div className="space-y-4">
      <Tabs value={status} onChange={setStatus} tabs={[{ id: 'open', label: 'Open' }, { id: 'resolved', label: 'Resolved' }, { id: 'dismissed', label: 'Dismissed' }]} />
      <Tabs value={type} onChange={setType} tabs={admin.REPORT_TYPES.map((t) => ({ id: t.id, label: t.label }))} />
      <LoadState state={state} rows={3} isEmpty={(d) => d.length === 0} empty={{ title: 'Nothing here', text: 'No reports match these filters.' }}>
        {(rows) => (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.id}>
                <Card className="!p-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="amber">{r.target_type}</Badge>
                    <Badge tone="rose">{r.reason}</Badge>
                    {r.status === 'reviewing' && <Badge tone="blue">reviewing</Badge>}
                    <span className="text-xs mv-muted">reported by @{r.reporter?.username} · {timeAgo(r.created_at)}</span>
                  </div>
                  {r.details && <p className="text-sm">“{r.details}”</p>}
                  <ReportTarget report={r} />
                  {r.resolution_note && <p className="text-xs mv-muted">Resolution: {r.resolution_note}</p>}
                  {(r.status === 'open' || r.status === 'reviewing') && (
                    <div className="flex flex-wrap gap-2">
                      {r.target_type !== 'message' && (
                        <Button size="sm" variant="danger" disabled={busy} onClick={() => takeAction(r)}>
                          {r.target_type === 'profile' ? 'Suspend account' : r.target_type === 'community' ? 'Suspend community' : 'Remove content'}
                        </Button>
                      )}
                      <Button size="sm" icon={Check} disabled={busy} onClick={() => resolve(r, 'resolved')}>Resolve</Button>
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => resolve(r, 'dismissed')}>Dismiss</Button>
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadState>
    </div>
  );
}

// ------------------------------------------------------------- announcements
export function AnnouncementsTab() {
  const toast = useToast();
  const state = useAsync(admin.listAnnouncementsAdmin, []);
  const { run, busy } = useAction(state.reload);
  const [form, setForm] = useState({ title: '', body: '', level: 'info' });
  const [error, setError] = useState('');
  const create = async (publish) => {
    setError('');
    try {
      await admin.createAnnouncement({ ...form, publish });
      setForm({ title: '', body: '', level: 'info' });
      toast(publish ? 'Announcement published' : 'Draft saved', 'success');
      state.reload();
    } catch (err) {
      setError(friendlyError(err));
    }
  };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <div className="space-y-5">
      <Card className="space-y-3">
        <h2 className="font-semibold flex items-center gap-2"><Megaphone className="w-4 h-4 text-brand-purple" /> New announcement</h2>
        <Input label="Title" name="title" value={form.title} onChange={set('title')} maxLength={120} />
        <Textarea label="Message" name="body" rows={3} value={form.body} onChange={set('body')} maxLength={2000} />
        <Select label="Level" name="level" value={form.level} onChange={set('level')} options={['info', 'important', 'warning']} />
        {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
        <div className="flex gap-2">
          <Button onClick={() => create(true)} disabled={form.title.trim().length < 3}>Publish now</Button>
          <Button variant="secondary" onClick={() => create(false)} disabled={form.title.trim().length < 3}>Save as draft</Button>
        </div>
      </Card>
      <LoadState state={state} rows={2} isEmpty={(d) => d.length === 0} empty={{ icon: Megaphone, title: 'No announcements yet' }}>
        {(rows) => (
          <ul className="space-y-2">
            {rows.map((a) => (
              <li key={a.id}>
                <Card className="!p-4 flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{a.title}</h3>
                      <Badge tone={a.status === 'active' ? 'emerald' : a.status === 'draft' ? 'neutral' : 'amber'}>{a.status}</Badge>
                      <Badge tone="blue">{a.level}</Badge>
                    </div>
                    {a.body && <p className="text-sm mv-muted whitespace-pre-wrap mt-1">{a.body}</p>}
                    <p className="text-xs mv-muted mt-1">{a.published_at ? `Published ${timeAgo(a.published_at)}` : `Created ${timeAgo(a.created_at)}`}</p>
                  </div>
                  <div className="flex gap-2">
                    {a.status !== 'active' && <Button size="sm" disabled={busy} onClick={() => run(() => admin.setAnnouncementStatus(a.id, 'active'), 'Published')}>Publish</Button>}
                    {a.status === 'active' && <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => admin.setAnnouncementStatus(a.id, 'archived'), 'Archived')}>Archive</Button>}
                    <Button size="sm" variant="ghost" aria-label="Delete announcement" disabled={busy} onClick={() => window.confirm('Delete this announcement?') && run(() => admin.deleteAnnouncement(a.id), 'Deleted')}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadState>
    </div>
  );
}

// ------------------------------------------------------------------- quizzes
function QuizForm({ onClose, onDone }) {
  const { user } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ title: '', kind: 'logic', difficulty: 'Medium', xp: 20 });
  const blank = () => ({ prompt: '', options: ['', '', '', ''], correct: 0, explanation: '' });
  const [qs, setQs] = useState([blank()]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const setQ = (i, patch) => setQs((a) => a.map((q, k) => (k === i ? { ...q, ...patch } : q)));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await admin.createQuiz(user.id, { ...form, questions: qs });
      toast('Quiz saved as a draft. Publish it when ready.', 'success');
      onDone();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="New quiz">
      <form onSubmit={submit} className="space-y-3">
        <Input label="Title" name="title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={150} />
        <div className="grid grid-cols-3 gap-2">
          <Select label="Type" name="kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} options={['daily', 'logic', 'memory', 'battle']} />
          <Select label="Difficulty" name="difficulty" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })} options={['Easy', 'Medium', 'Hard']} />
          <Input label="XP" name="xp" type="number" min={0} max={500} value={form.xp} onChange={(e) => setForm({ ...form, xp: e.target.value })} />
        </div>
        {qs.map((q, i) => (
          <fieldset key={i} className="mv-surface-2 rounded-xl p-3 space-y-2">
            <legend className="text-sm font-medium px-1">Question {i + 1}</legend>
            <Input name={`p${i}`} aria-label={`Question ${i + 1} prompt`} placeholder="Question" value={q.prompt} onChange={(e) => setQ(i, { prompt: e.target.value })} />
            {q.options.map((o, k) => (
              <div key={k} className="flex items-center gap-2">
                <input type="radio" name={`c${i}`} checked={q.correct === k} onChange={() => setQ(i, { correct: k })} aria-label={`Option ${k + 1} is correct`} />
                <Input name={`o${i}-${k}`} aria-label={`Option ${k + 1}`} placeholder={`Option ${k + 1}`} value={o} onChange={(e) => setQ(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} />
              </div>
            ))}
            <Input name={`e${i}`} aria-label="Explanation" placeholder="Explanation shown after answering (optional)" value={q.explanation} onChange={(e) => setQ(i, { explanation: e.target.value })} />
            {qs.length > 1 && <button type="button" onClick={() => setQs((a) => a.filter((_, k) => k !== i))} className="text-xs text-rose-500">Remove question</button>}
          </fieldset>
        ))}
        <Button type="button" size="sm" variant="secondary" icon={Plus} onClick={() => setQs((a) => [...a, blank()])} disabled={qs.length >= 20}>Add question</Button>
        {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save draft'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function QuizEditForm({ quiz, onClose, onDone }) {
  const toast = useToast();
  const load = useAsync(() => admin.getQuizForEdit(quiz.id), [quiz.id]);
  const [qs, setQs] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const list = qs || load.data;
  const blank = () => ({ prompt: '', options: ['', '', '', ''], correct: 0, explanation: '' });
  const setQ = (i, patch) => setQs((list || []).map((q, k) => (k === i ? { ...q, ...patch } : q)));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await admin.updateQuizQuestions(quiz.id, list);
      // The quiz is different now, so old scores no longer apply: players start fresh on it.
      try {
        await admin.resetQuizAttempts(quiz.id);
        toast('Quiz updated. Old scores were cleared.', 'success');
      } catch {
        toast('Quiz updated, but old scores could not be cleared. Run the reset SQL once.', 'error');
      }
      onDone();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Edit questions">
      <div className="mb-3 rounded-xl mv-surface-2 px-3 py-2 text-sm">
        <p className="font-semibold">{quiz.title}</p>
        <p className="text-xs mv-muted">{quiz.kind} · {quiz.difficulty} · {quiz.xp_reward} XP. Title and type stay the same. Saving clears players' old scores for this quiz.</p>
      </div>
      <LoadState state={load} rows={2}>
        {() => (
          <form onSubmit={submit} className="space-y-3">
            {(list || []).map((q, i) => (
              <fieldset key={q.id || i} className="mv-surface-2 rounded-xl p-3 space-y-2">
                <legend className="text-sm font-medium px-1">Question {i + 1}</legend>
                <Input name={`p${i}`} aria-label={`Question ${i + 1} prompt`} placeholder="Question" value={q.prompt} onChange={(e) => setQ(i, { prompt: e.target.value })} />
                {q.options.map((o, k) => (
                  <div key={k} className="flex items-center gap-2">
                    <input type="radio" name={`c${i}`} checked={q.correct === k} onChange={() => setQ(i, { correct: k })} aria-label={`Option ${k + 1} is correct`} />
                    <Input name={`o${i}-${k}`} aria-label={`Option ${k + 1}`} placeholder={`Option ${k + 1}`} value={o} onChange={(e) => setQ(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} />
                  </div>
                ))}
                <Input name={`e${i}`} aria-label="Explanation" placeholder="Explanation (optional)" value={q.explanation} onChange={(e) => setQ(i, { explanation: e.target.value })} />
                {list.length > 1 && <button type="button" onClick={() => setQs(list.filter((_, k) => k !== i))} className="text-xs text-rose-500">Remove question</button>}
              </fieldset>
            ))}
            <Button type="button" size="sm" variant="secondary" icon={Plus} onClick={() => setQs([...(list || []), blank()])} disabled={(list || []).length >= 20}>Add question</Button>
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

export function QuizzesTab() {
  const state = useAsync(admin.listQuizzesAdmin, []);
  const { run, busy } = useAction(state.reload);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  return (
    <div className="space-y-4">
      <Button icon={Plus} onClick={() => setCreating(true)}>New quiz</Button>
      <LoadState state={state} rows={2} isEmpty={(d) => d.length === 0} empty={{ title: 'No quizzes yet' }}>
        {(rows) => (
          <ul className="space-y-2">
            {rows.map((q) => (
              <li key={q.id}>
                <Card className="!p-4 flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{q.title}</p>
                    <p className="text-xs mv-muted">{q.kind} · {q.difficulty} · {q.xp_reward} XP</p>
                  </div>
                  <Badge tone={q.status === 'published' ? 'emerald' : 'neutral'}>{q.status}</Badge>
                  <Button size="sm" variant="secondary" icon={Pencil} disabled={busy} onClick={() => setEditing(q)}>Edit</Button>
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => admin.setQuizStatus(q.id, q.status === 'published' ? 'draft' : 'published'), q.status === 'published' ? 'Moved to draft' : 'Published')}>
                    {q.status === 'published' ? 'Unpublish' : 'Publish'}
                  </Button>
                  <Button size="sm" variant="ghost" aria-label="Delete quiz" disabled={busy} onClick={() => window.confirm('Delete this quiz and its history?') && run(() => admin.deleteQuiz(q.id), 'Quiz deleted')}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadState>
      {editing && <QuizEditForm quiz={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); state.reload(); }} />}
      {creating && <QuizForm onClose={() => setCreating(false)} onDone={() => { setCreating(false); state.reload(); }} />}
    </div>
  );
}

// ----------------------------------------------------------------- audit log
const KIND_LABEL = { bug: 'Bug', idea: 'Idea', problem: 'Problem', compliment: 'Compliment' };
export function FeedbackTab() {
  const [status, setStatus] = useState('new');
  const state = useAsync(() => listFeedbackAdmin(status), [status]);
  const { run, busy } = useAction(state.reload);
  return (
    <div className="space-y-4">
      <Tabs value={status} onChange={setStatus} tabs={[{ id: 'new', label: 'New' }, { id: 'seen', label: 'Seen' }, { id: 'done', label: 'Done' }, { id: '', label: 'All' }]} />
      <LoadState state={state} rows={3} isEmpty={(d) => d.length === 0} empty={{ title: 'No feedback here' }}>
        {(rows) => (
          <ul className="space-y-2">
            {rows.map((f) => (
              <li key={f.id}>
                <Card className="!p-4 space-y-2">
                  <p className="text-xs mv-muted">
                    <Badge>{KIND_LABEL[f.kind] || f.kind}</Badge> @{f.profiles?.username || 'user'} · {timeAgo(f.created_at)} · {f.status}
                  </p>
                  <p className="text-sm whitespace-pre-wrap">{f.message}</p>
                  <div className="flex gap-2">
                    {f.status !== 'seen' && <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => setFeedbackStatus(f.id, 'seen'), 'Marked as seen')}>Mark seen</Button>}
                    {f.status !== 'done' && <Button size="sm" disabled={busy} onClick={() => run(() => setFeedbackStatus(f.id, 'done'), 'Marked as done')}>Mark done</Button>}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadState>
    </div>
  );
}

export function AuditTab() {
  const [which, setWhich] = useState('audit');
  const audit = useAsync(admin.listAuditLog, [], { enabled: which === 'audit' });
  const mod = useAsync(admin.listModerationLog, [], { enabled: which === 'moderation' });
  return (
    <div className="space-y-4">
      <Tabs value={which} onChange={setWhich} tabs={[{ id: 'audit', label: 'Administrator audit log' }, { id: 'moderation', label: 'Moderation actions' }]} />
      <p className="text-xs mv-muted">These records are append-only. Nobody, including administrators, can edit or delete them.</p>
      {which === 'audit' ? (
        <LoadState state={audit} rows={3} skeletonClass="h-12" isEmpty={(d) => d.length === 0} empty={{ title: 'No audit entries yet' }}>
          {(rows) => (
            <ul className="space-y-1.5">
              {rows.map((r) => (
                <li key={r.id} className="mv-surface rounded-xl px-4 py-2.5 text-sm">
                  <span className="font-medium">@{r.actor_name || 'unknown'}</span> · {r.action}
                  {r.details?.summary ? ` · ${r.details.summary}` : ''}
                  {r.details?.reason ? ` · “${r.details.reason}”` : ''}
                  <span className="block text-xs mv-muted">{fmtDateTime(r.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </LoadState>
      ) : (
        <LoadState state={mod} rows={3} skeletonClass="h-12" isEmpty={(d) => d.length === 0} empty={{ title: 'No moderation actions yet' }}>
          {(rows) => (
            <ul className="space-y-1.5">
              {rows.map((r) => (
                <li key={r.id} className="mv-surface rounded-xl px-4 py-2.5 text-sm">
                  <span className="font-medium">@{r.actor_name || 'unknown'}</span> · {String(r.action).replaceAll('_', ' ')} · {r.target_type}
                  <span className="block text-xs mv-muted">“{r.reason}” · {fmtDateTime(r.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </LoadState>
      )}
    </div>
  );
}
