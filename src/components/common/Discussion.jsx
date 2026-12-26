import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CornerDownRight, MessageCircle, Pencil, Smile, Trash2 } from 'lucide-react';
import Sticker from './Sticker.jsx';
import StickerPicker from './StickerPicker.jsx';
import { parseSticker, stickerToken } from '../../lib/stickers.js';
import Avatar from '../ui/Avatar.jsx';
import Button from '../ui/Button.jsx';
import { Textarea } from '../ui/Input.jsx';
import LoadState from './LoadState.jsx';
import LikeButton from './LikeButton.jsx';
import ReportButton from './ReportButton.jsx';
import RichText from './RichText.jsx';
import useRequireAuth from './useRequireAuth.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { sanitize, timeAgo } from '../../lib/utils.js';
import { addComment, deleteComment, listComments } from '../../services/socialService.js';
import { updateComment } from '../../services/safetyService.js';

function Composer({ placeholder, onSubmit, onCancel, initial = '', submitLabel = 'Post comment', autoFocus = false, allowSticker = false }) {
  const [body, setBody] = useState(initial);
  const [showStickers, setShowStickers] = useState(false);
  const sendSticker = async (s) => {
    setShowStickers(false);
    setError('');
    setBusy(true);
    try {
      await onSubmit(stickerToken(s.id));
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSubmit(body);
      setBody('');
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <Textarea
        name={`composer-${placeholder}`}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={2}
        maxLength={2000}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      {showStickers && <StickerPicker onPick={sendSticker} />}
      {error && (
        <p role="alert" className="text-sm text-rose-500">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy || !body.trim()}>
          {busy ? 'Saving…' : submitLabel}
        </Button>
        {allowSticker && (
          <Button type="button" size="sm" variant="secondary" icon={Smile} onClick={() => setShowStickers((v) => !v)} aria-expanded={showStickers}>
            Sticker
          </Button>
        )}
        {onCancel && (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

function Comment({ c, isReply, user, isStaff, onReply, onEdit, onDelete, editing, setEditing, replying, setReplying, children }) {
  const mine = c.author_id === user?.id;
  return (
    <li className="flex gap-3">
      <Avatar name={c.author?.username || '?'} src={c.author?.avatar_url} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <Link to={`/u/${c.author?.username}`} className="font-semibold hover:text-brand-purple">
            @{c.author?.username}
          </Link>{' '}
          <span className="text-xs mv-muted">
            {timeAgo(c.created_at)}
            {c.updated_at && new Date(c.updated_at) - new Date(c.created_at) > 5000 ? ' · edited' : ''}
          </span>
        </p>
        {editing === c.id ? (
          <Composer
            autoFocus
            initial={c.body}
            placeholder="Edit your comment"
            submitLabel="Save"
            onCancel={() => setEditing(null)}
            onSubmit={async (b) => {
              await onEdit(c, b);
              setEditing(null);
            }}
          />
        ) : (
          parseSticker(c.body) ? (
            <Sticker sticker={parseSticker(c.body)} size={120} />
          ) : (
            <p className="text-sm whitespace-pre-wrap break-words">
              <RichText text={c.body} />
            </p>
          )
        )}
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <LikeButton type="comment" id={c.id} className="!py-0.5 !px-2 text-xs" />
          {user && (
            <button
              type="button"
              onClick={() => setReplying(replying === c.id ? null : c.id)}
              className="inline-flex items-center gap-1 text-xs mv-muted hover:text-brand-purple"
            >
              <CornerDownRight className="w-3.5 h-3.5" /> Reply
            </button>
          )}
          {mine && !parseSticker(c.body) && (
            <button type="button" onClick={() => setEditing(c.id)} aria-label="Edit comment" className="mv-muted hover:text-brand-purple">
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
          {(mine || isStaff) && (
            <button type="button" onClick={() => onDelete(c)} aria-label="Delete comment" className="mv-muted hover:text-rose-500">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          {!mine && <ReportButton targetType="comment" targetId={c.id} className="text-xs" />}
        </div>
        {replying === c.id && (
          <div className="mt-2">
            <Composer
              allowSticker
              autoFocus
              placeholder={`Reply to @${c.author?.username}`}
              submitLabel="Reply"
              onCancel={() => setReplying(null)}
              onSubmit={async (b) => {
                await onReply(c, b);
                setReplying(null);
              }}
            />
          </div>
        )}
        {!isReply && children}
      </div>
    </li>
  );
}

/** Comment thread (with one level of replies) for a post, scenario, mystery or theory. */
export default function Discussion({ targetType, targetId, title = 'Discussion', compact = false }) {
  const { user, isAdmin, profile } = useAuth();
  const toast = useToast();
  const guard = useRequireAuth();
  const state = useAsync(() => listComments(targetType, targetId), [targetType, targetId]);
  const [editing, setEditing] = useState(null);
  const [replying, setReplying] = useState(null);
  const isStaff = isAdmin || profile?.role === 'moderator';

  const { roots, repliesOf } = useMemo(() => {
    const list = state.data || [];
    const byId = new Map(list.map((c) => [c.id, c]));
    const rootOf = (c) => {
      let cur = c;
      while (cur.parent_id && byId.has(cur.parent_id)) cur = byId.get(cur.parent_id);
      return cur.id;
    };
    const map = new Map();
    const top = [];
    for (const c of list) {
      if (!c.parent_id || !byId.has(c.parent_id)) top.push(c);
      else map.set(rootOf(c), [...(map.get(rootOf(c)) || []), c]);
    }
    return { roots: top, repliesOf: map };
  }, [state.data]);

  const post = async (body, parentId = null) => {
    if (!guard('join the discussion')) throw new Error('Sign in first.');
    await addComment(user.id, targetType, targetId, body, parentId);
    await state.reload();
  };
  const edit = async (c, body) => {
    const text = sanitize(body, 2000);
    if (!text) throw new Error('A comment cannot be empty.');
    await updateComment(c.id, text);
    await state.reload();
    toast('Comment updated', 'success');
  };
  const remove = async (c) => {
    if (!window.confirm('Delete this comment?')) return;
    try {
      await deleteComment(c.id);
      toast('Comment deleted', 'success');
      state.reload();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };

  const shared = { user, isStaff, onEdit: edit, onDelete: remove, editing, setEditing, replying, setReplying };

  return (
    <section aria-labelledby={`disc-${targetId}`}>
      <h2 id={`disc-${targetId}`} className={compact ? 'font-semibold mb-3' : 'text-xl font-bold mb-4 flex items-center gap-2'}>
        {!compact && <MessageCircle className="w-5 h-5 text-brand-purple" />}
        {title}
      </h2>
      <div className="mb-5">
        <Composer allowSticker placeholder="Share a thought, a source, or a question… (use @name to mention someone)" onSubmit={(b) => post(b)} />
      </div>
      <LoadState
        state={state}
        rows={2}
        skeletonClass="h-14"
        isEmpty={(d) => d.length === 0}
        empty={{ icon: MessageCircle, title: 'No comments yet', text: 'Start the conversation.' }}
      >
        {() => (
          <ul className="space-y-4">
            {roots.map((c) => (
              <Comment key={c.id} c={c} {...shared} onReply={(x, b) => post(b, x.id)}>
                {(repliesOf.get(c.id) || []).length > 0 && (
                  <ul className="mt-3 space-y-3 border-l mv-border pl-3">
                    {repliesOf.get(c.id).map((r) => (
                      <Comment key={r.id} c={r} isReply {...shared} onReply={(x, b) => post(b, c.id)} />
                    ))}
                  </ul>
                )}
              </Comment>
            ))}
          </ul>
        )}
      </LoadState>
    </section>
  );
}
