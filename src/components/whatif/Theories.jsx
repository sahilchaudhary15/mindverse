import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FlaskConical, MessageCircle, Pencil, Trash2 } from 'lucide-react';
import Avatar from '../ui/Avatar.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import { Select, Textarea } from '../ui/Input.jsx';
import Discussion from '../common/Discussion.jsx';
import LikeButton from '../common/LikeButton.jsx';
import LoadState from '../common/LoadState.jsx';
import { ContentBadge } from '../common/ContentBadge.jsx';
import useRequireAuth from '../common/useRequireAuth.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { timeAgo } from '../../lib/utils.js';
import { addTheory, deleteTheory, listTheories, updateTheory } from '../../services/whatIfService.js';

const TYPE_OPTIONS = [
  { value: 'hypothesis', label: 'Hypothesis: a reasoned possibility' },
  { value: 'fiction', label: 'Fiction: pure imagination' },
];

function TheoryForm({ initial, onSubmit, onCancel, submitLabel }) {
  const [body, setBody] = useState(initial?.body || '');
  const [type, setType] = useState(initial?.content_type || 'hypothesis');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSubmit({ body, content_type: type });
      if (!initial) setBody('');
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <Textarea
        label={initial ? 'Edit your theory' : 'Your theory'}
        name="theory-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={4}
        maxLength={3000}
        placeholder="What do you think would happen, and why?"
      />
      <Select label="Label it honestly" name="theory-type" value={type} onChange={(e) => setType(e.target.value)} options={TYPE_OPTIONS} />
      {error && (
        <p role="alert" className="text-sm text-rose-500">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy || body.trim().length < 10}>
          {busy ? 'Saving…' : submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

function Theory({ t, isMine, isStaff, onChanged }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);

  const remove = async () => {
    try {
      await deleteTheory(t.id);
      toast('Theory deleted', 'success');
      onChanged();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };

  return (
    <Card className="animate-fade-up">
      <div className="flex items-center gap-3 mb-2">
        <Avatar name={t.author?.username || '?'} src={t.author?.avatar_url} size="sm" />
        <div className="min-w-0 flex-1">
          <Link to={`/u/${t.author?.username}`} className="text-sm font-semibold hover:text-brand-purple">
            @{t.author?.username}
          </Link>
          <span className="text-xs mv-muted"> · {timeAgo(t.created_at)}</span>
        </div>
        <ContentBadge type={t.content_type} />
      </div>
      {editing ? (
        <TheoryForm
          initial={t}
          submitLabel="Save changes"
          onCancel={() => setEditing(false)}
          onSubmit={async (v) => {
            await updateTheory(t.id, v);
            setEditing(false);
            toast('Theory updated', 'success');
            onChanged();
          }}
        />
      ) : (
        <p className="text-sm whitespace-pre-wrap break-words">{t.body}</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <LikeButton type="theory" id={t.id} />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm mv-surface mv-muted hover:border-brand-purple"
        >
          <MessageCircle className="w-4 h-4" /> {open ? 'Hide replies' : 'Replies'}
        </button>
        {isMine && !editing && (
          <button type="button" onClick={() => setEditing(true)} className="mv-muted hover:text-brand-purple" aria-label="Edit theory">
            <Pencil className="w-4 h-4" />
          </button>
        )}
        {(isMine || isStaff) && (
          <button type="button" onClick={remove} className="mv-muted hover:text-rose-500" aria-label="Delete theory">
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
      {open && (
        <div className="mt-4 border-t mv-border pt-4">
          <Discussion targetType="theory" targetId={t.id} title="Replies" compact />
        </div>
      )}
    </Card>
  );
}

/** Community theories for one scenario. Always labelled as unverified community content. */
export default function Theories({ scenarioId }) {
  const { user, isAdmin, profile } = useAuth();
  const toast = useToast();
  const guard = useRequireAuth();
  const state = useAsync(() => listTheories(scenarioId), [scenarioId]);
  const isStaff = isAdmin || profile?.role === 'moderator';

  return (
    <section aria-labelledby="theories-h">
      <h2 id="theories-h" className="text-xl font-bold mb-1 flex items-center gap-2">
        <FlaskConical className="w-5 h-5 text-brand-purple" /> Community theories
      </h2>
      <p className="text-sm mv-muted mb-4">
        Ideas from other explorers. These are <b>not verified</b>: each one is labelled as a hypothesis or as fiction.
      </p>
      <Card className="mb-4">
        <TheoryForm
          submitLabel="Share theory"
          onSubmit={async (v) => {
            if (!guard('share a theory')) return;
            await addTheory(user.id, scenarioId, v);
            toast('Theory shared', 'success');
            state.reload();
          }}
        />
      </Card>
      <LoadState
        state={state}
        rows={2}
        isEmpty={(d) => d.length === 0}
        empty={{ icon: FlaskConical, title: 'No theories yet', text: 'Be the first to share one.' }}
      >
        {(list) => (
          <div className="space-y-3">
            {list.map((t) => (
              <Theory key={t.id} t={t} isMine={t.author_id === user?.id} isStaff={isStaff} onChanged={state.reload} />
            ))}
          </div>
        )}
      </LoadState>
    </section>
  );
}
