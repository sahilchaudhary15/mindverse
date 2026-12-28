import LinkifiedText from '../components/common/LinkifiedText.jsx';
import Sticker from '../components/common/Sticker.jsx';
import StickerPicker from '../components/common/StickerPicker.jsx';
import { parseSticker, stickerToken } from '../lib/stickers.js';
import VoiceMessage from '../components/common/VoiceMessage.jsx';
import VoiceRecorder from '../components/common/VoiceRecorder.jsx';
import { parseVoice } from '../lib/voice.js';
import { removeVoiceFile, sendVoiceNote } from '../services/voiceService.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, CheckCheck, CornerUpLeft, ImagePlus, MessageSquare, Pencil, Send, Smile, SquarePen, Trash2, X } from 'lucide-react';
import Avatar from '../components/ui/Avatar.jsx';
import Button from '../components/ui/Button.jsx';
import Modal from '../components/ui/Modal.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { Input } from '../components/ui/Input.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import ReportButton from '../components/common/ReportButton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePresence } from '../context/PresenceContext.jsx';
import { useTyping } from '../hooks/useTyping.js';
import { useBadges, useLiveEvent } from '../context/BadgeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { friendlyError } from '../lib/api.js';
import { cn, timeAgo } from '../lib/utils.js';
import { fetchProfileByUsername } from '../services/profileService.js';
import { globalSearch } from '../services/searchService.js';
import { validateImage } from '../services/storageService.js';
import {
  REACTIONS, editMessage, deleteMessage, hideConversation, listConversations, listMessages, markConversationRead, reactToMessage, sendMessage, startConversation,
} from '../services/messageService.js';

const EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;
const plainText = (t) => (parseSticker(t) ? '🏷️ Sticker' : parseVoice(t) ? '🎤 Voice message' : t);
const snippet = (m) => (m.body ? plainText(m.body).slice(0, 80) : m.image_path ? '📷 Photo' : '');

const clock = (d) => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayLabel = (d) => {
  const x = new Date(d);
  const t = new Date();
  if (x.toDateString() === t.toDateString()) return 'Today';
  const y = new Date(t.getTime() - 86400000);
  if (x.toDateString() === y.toDateString()) return 'Yesterday';
  return x.toLocaleDateString([], { month: 'short', day: 'numeric', year: x.getFullYear() === t.getFullYear() ? undefined : 'numeric' });
};

function NewChat({ open, onClose, onPick }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    if (q.trim().length < 2) {
      setRows([]);
      return undefined;
    }
    let live = true;
    setSearching(true);
    const t = setTimeout(() => {
      globalSearch(q, { scope: 'user', limit: 8 })
        .then((r) => live && setRows(r))
        .catch(() => live && setRows([]))
        .finally(() => live && setSearching(false));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, open]);
  return (
    <Modal open={open} onClose={onClose} title="New message">
      <Input label="Find a person" name="to" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a username…" autoFocus />
      <ul className="mt-3 space-y-1">
        {rows.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onPick(r.slug)} className="w-full flex items-center gap-3 rounded-xl p-2 hover:bg-brand-purple/10 text-left">
              <Avatar name={r.title} src={r.image_url} size="sm" />
              <span className="text-sm font-medium">@{r.title}</span>
            </button>
          </li>
        ))}
        {q.trim().length >= 2 && !searching && rows.length === 0 && <p className="text-sm mv-muted">No one found.</p>}
      </ul>
    </Modal>
  );
}

function OnlineAvatar({ online, ...props }) {
  return (
    <span className="relative inline-flex shrink-0">
      <Avatar {...props} />
      {online && <span aria-label="Online" className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[color:var(--surface)]" />}
    </span>
  );
}

function Thread({ conv, me, onBack, onHidden, onActivity }) {
  const toast = useToast();
  const { refresh } = useBadges();
  const { isOnline, show } = usePresence();
  const { otherTyping, notify } = useTyping(conv.conversation_id, me, show);
  const online = isOnline(conv.other_id);
  const [limit, setLimit] = useState(100);
  const olderRef = useRef(false);
  const state = useAsync(() => listMessages(conv.conversation_id, limit), [conv.conversation_id, limit]);
  useEffect(() => { setLimit(100); }, [conv.conversation_id]);
  const [body, setBody] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState(null);
  const fileRef = useRef(null);
  const endRef = useRef(null);

  const reload = state.reload;
  const sync = useCallback(async () => {
    await reload();
    try {
      await markConversationRead(conv.conversation_id);
    } catch {
      /* not critical */
    }
    refresh();
    onActivity();
  }, [reload, conv.conversation_id, refresh, onActivity]);

  // Mark as read when opened, and again whenever a live event arrives.
  useEffect(() => {
    markConversationRead(conv.conversation_id).then(() => {
      refresh();
      onActivity();
    }).catch(() => {});
  }, [conv.conversation_id]); // eslint-disable-line react-hooks/exhaustive-deps
  useLiveEvent('messages', sync);

  useEffect(() => {
    // Loading older messages must not jump the view to the bottom.
    if (olderRef.current) {
      olderRef.current = false;
      return;
    }
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [state.data?.length, conv.conversation_id]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview]
  );

  const pickFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      validateImage(f, 'message-images');
    } catch (err) {
      toast(friendlyError(err), 'error');
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };
  const clearFile = () => {
    setFile(null);
    setPreview('');
  };

  const [showStickers, setShowStickers] = useState(false);
  const [recording, setRecording] = useState(false);
  const taRef = useRef(null);
  useEffect(() => { if (!body && taRef.current) taRef.current.style.height = 'auto'; }, [body]);
  const sendVoice = async ({ blob, type, secs }) => {
    if (sending) return;
    setSending(true);
    try {
      await sendVoiceNote(me, conv.conversation_id, { blob, type, secs, replyTo: replyTo?.id || null });
      setReplyTo(null);
      await reload();
      onActivity();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setSending(false);
    }
  };
  const sendSticker = async (s) => {
    setShowStickers(false);
    if (sending) return;
    setSending(true);
    try {
      await sendMessage(me, conv.conversation_id, { body: stickerToken(s.id), replyTo: replyTo?.id || null });
      setReplyTo(null);
      notify(false);
      await reload();
      onActivity();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const send = async (e) => {
    e.preventDefault();
    if (sending || (!body.trim() && !file && !editing)) return;
    setSending(true);
    try {
      if (editing) {
        const text = body.trim();
        await editMessage(editing.id, body);
        // Show the new text straight away; the full reload below only confirms it.
        state.setData((rows) => (rows || []).map((x) => (x.id === editing.id ? { ...x, body: text, edited_at: new Date().toISOString() } : x)));
        toast('Message updated', 'success');
        setEditing(null);
        setBody(''); notify(false);
        reload();
        onActivity();
      } else {
        // Text messages appear in the chat at once and are confirmed by the server a moment later.
        const sentText = body;
        const sentReply = replyTo;
        const tempId = `tmp-${Date.now()}`;
        if (!file) {
          state.setData((rows) => [...(rows || []), {
            id: tempId, conversation_id: conv.conversation_id, sender_id: me, body: sentText.trim(),
            created_at: new Date().toISOString(), reactions: [], reply_to: sentReply?.id || null, pending: true,
          }]);
          setBody(''); setReplyTo(null); notify(false);
        }
        try {
          await sendMessage(me, conv.conversation_id, { body: sentText, imageFile: file, replyTo: sentReply?.id || null });
        } catch (err) {
          state.setData((rows) => (rows || []).filter((x) => x.id !== tempId));
          setBody(sentText); setReplyTo(sentReply);
          throw err;
        }
        if (file) { setReplyTo(null); clearFile(); setBody(''); notify(false); }
        reload();
        onActivity();
      }
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const react = async (m, emoji) => {
    setSelected(null);
    if (String(m.id).startsWith('tmp-')) return;
    try {
      await reactToMessage(m.id, emoji);
      await reload();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };
  const removeMsg = async (m) => {
    setSelected(null);
    if (String(m.id).startsWith('tmp-')) return;
    if (!window.confirm('Delete this message for everyone? This cannot be undone.')) return;
    try {
      await deleteMessage(m.id);
      const v = parseVoice(m.body);
      if (v) removeVoiceFile(v.path);
      if (replyTo?.id === m.id) setReplyTo(null);
      if (editing?.id === m.id) cancelEdit();
      await reload();
      onActivity();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };
  const startReply = (m) => {
    setEditing(null);
    setReplyTo(m);
    setSelected(null);
  };
  const startEdit = (m) => {
    setReplyTo(null);
    clearFile();
    setEditing(m);
    setBody(m.body);
    setSelected(null);
  };
  const cancelEdit = () => {
    setEditing(null);
    setBody('');
  };

  const hide = async () => {
    if (!window.confirm('Delete this conversation for you? The other person keeps their copy.')) return;
    try {
      await hideConversation(conv.conversation_id);
      toast('Conversation deleted for you', 'success');
      onHidden();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };

  const list = state.data || [];
  const byId = new Map(list.map((x) => [x.id, x]));
  let lastDay = '';
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0">
      <header className="flex items-center gap-3 border-b mv-border px-3 py-3">
        <button type="button" onClick={onBack} aria-label="Back to conversations" className="md:hidden mv-muted">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <Link to={`/u/${conv.other_username}`} className="flex items-center gap-3 min-w-0 flex-1">
          <OnlineAvatar online={online} name={conv.other_username} src={conv.other_avatar} size="sm" />
          <span className="min-w-0">
            <span className="block font-semibold truncate">@{conv.other_username}</span>
            {(otherTyping || online) && (
              <span className={cn('block text-xs', otherTyping ? 'text-brand-purple font-medium' : 'text-emerald-500')}>
                {otherTyping ? 'typing…' : 'Online'}
              </span>
            )}
          </span>
        </Link>
        <button type="button" onClick={hide} aria-label="Delete conversation" className="mv-muted hover:text-rose-500">
          <Trash2 className="w-4 h-4" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-1.5" aria-live="polite">
        {state.data && state.data.length >= limit && (
          <div className="text-center pb-2">
            <button type="button" disabled={state.loading} onClick={() => { olderRef.current = true; setLimit((n) => n + 100); }}
              className="text-xs font-bold text-brand-purple rounded-full mv-surface px-4 py-1.5 disabled:opacity-50">
              {state.loading ? 'Loading…' : 'Load older messages'}
            </button>
          </div>
        )}
        {state.loading && !state.data && <Skeleton className="h-12" />}
        {state.error && <p className="text-sm text-rose-500">{state.error}</p>}
        {state.data && list.length === 0 && <p className="text-center text-sm mv-muted py-10">Say hello to @{conv.other_username}.</p>}
        {list.map((m, i) => {
          const mine = m.sender_id === me;
          const day = dayLabel(m.created_at);
          const showDay = day !== lastDay;
          lastDay = day;
          const isLastMine = mine && !list.slice(i + 1).some((x) => x.sender_id === me);
          return (
            <div key={m.id}>
              {showDay && <p className="text-center text-[11px] mv-muted my-3">{day}</p>}
              <div className={cn('flex group', mine ? 'justify-end' : 'justify-start')}>
                <div className="max-w-[80%] min-w-0">
                <div
                  onClick={() => !m.deleted_at && setSelected(selected === m.id ? null : m.id)}
                  className={cn('text-sm break-words [overflow-wrap:anywhere] cursor-pointer', parseSticker(m.body) && !m.deleted_at ? 'p-0' : cn('rounded-2xl px-3.5 py-2', mine ? 'bg-brand-gradient text-white rounded-br-md' : 'mv-surface rounded-bl-md'))}
                >
                  {m.reply_to && !m.deleted_at && (
                    <div className={cn('mb-1.5 rounded-lg border-l-2 px-2 py-1 text-xs', mine ? 'border-white/70 bg-white/15' : 'border-brand-purple bg-brand-purple/10')}>
                      <p className="font-semibold">{byId.get(m.reply_to) ? (byId.get(m.reply_to).sender_id === me ? 'You' : `@${conv.other_username}`) : 'Earlier message'}</p>
                      {byId.get(m.reply_to) && <p className="truncate opacity-90">{snippet(byId.get(m.reply_to))}</p>}
                    </div>
                  )}
                  {m.image_url && !m.deleted_at && (
                    <a href={m.image_url} target="_blank" rel="noreferrer noopener">
                      <img src={m.image_url} alt="Shared" loading="lazy" className="rounded-xl max-h-64 mb-1" />
                    </a>
                  )}
                  {m.image_path && !m.image_url && !m.deleted_at && <p className="text-xs opacity-70">Image unavailable</p>}
                  {m.deleted_at ? <p className="italic opacity-70">🚫 This message was deleted</p> : parseSticker(m.body) ? <Sticker sticker={parseSticker(m.body)} size={130} /> : parseVoice(m.body) ? <VoiceMessage path={parseVoice(m.body).path} secs={parseVoice(m.body).secs} /> : m.body && <LinkifiedText text={m.body} />}
                  <p className={cn('text-[10px] mt-0.5 flex items-center gap-1', mine ? (parseSticker(m.body) && !m.deleted_at ? 'mv-muted justify-end' : 'text-white/70 justify-end') : 'mv-muted')}>
                    {clock(m.created_at)}
                    {m.edited_at && <span>· Edited</span>}
                    {mine && (m.read_at ? <CheckCheck className="w-3 h-3" aria-label="Seen" /> : <Check className="w-3 h-3" aria-label="Sent" />)}
                  </p>
                </div>
                {m.reactions?.length > 0 && (
                  <div className={cn('flex flex-wrap gap-1 mt-1', mine ? 'justify-end' : 'justify-start')}>
                    {REACTIONS.filter((em) => m.reactions.some((r) => r.emoji === em)).map((em) => {
                      const n = m.reactions.filter((r) => r.emoji === em).length;
                      const iReacted = m.reactions.some((r) => r.emoji === em && r.user_id === me);
                      return (
                        <button
                          key={em}
                          type="button"
                          onClick={() => react(m, em)}
                          className={cn('mv-surface rounded-full px-2 py-0.5 text-xs inline-flex items-center gap-1', iReacted && 'border-brand-purple bg-brand-purple/15')}
                        >
                          <span>{em}</span>
                          {n > 1 && <span>{n}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
                {selected === m.id && (
                  <div className={cn('mt-1 mv-surface rounded-2xl p-1.5 flex flex-wrap items-center gap-1', mine ? 'justify-end' : 'justify-start')}>
                    {REACTIONS.map((em) => (
                      <button key={em} type="button" onClick={() => react(m, em)} aria-label={`React ${em}`} className="text-lg px-1.5 py-0.5 rounded-lg hover:bg-brand-purple/15">
                        {em}
                      </button>
                    ))}
                    <button type="button" onClick={() => startReply(m)} className="text-xs inline-flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-brand-purple/15">
                      <CornerUpLeft className="w-3.5 h-3.5" /> Reply
                    </button>
                    {mine && (
                      <button type="button" onClick={() => removeMsg(m)} className="text-xs inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10">
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    )}
                    {mine && m.body && !parseSticker(m.body) && !parseVoice(m.body) && Date.now() - new Date(m.created_at).getTime() < EDIT_WINDOW_MS && (
                      <button type="button" onClick={() => startEdit(m)} className="text-xs inline-flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-brand-purple/15">
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                    )}
                  </div>
                )}
                </div>
                {!mine && (
                  <span className="self-center ml-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                    <ReportButton targetType="message" targetId={m.id} />
                  </span>
                )}
              </div>
              {isLastMine && m.read_at && <p className="text-[10px] mv-muted text-right mt-0.5">Seen {timeAgo(m.read_at)}</p>}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="border-t mv-border p-3 space-y-2">
        {(replyTo || editing) && (
          <div className="flex items-center gap-2 rounded-xl bg-brand-purple/10 border-l-2 border-brand-purple px-3 py-1.5 text-xs">
            {editing ? <Pencil className="w-3.5 h-3.5 shrink-0" /> : <CornerUpLeft className="w-3.5 h-3.5 shrink-0" />}
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{editing ? 'Editing message' : (replyTo.sender_id === me ? 'Replying to yourself' : `Replying to @${conv.other_username}`)}</span>
              <span className="block truncate mv-muted">{snippet(editing || replyTo)}</span>
            </span>
            <button type="button" onClick={() => (editing ? cancelEdit() : setReplyTo(null))} aria-label={editing ? 'Cancel edit' : 'Cancel reply'} className="mv-muted">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {preview && (
          <div className="relative inline-block">
            <img src={preview} alt="Attachment preview" className="h-20 rounded-xl" />
            <button type="button" onClick={clearFile} aria-label="Remove image" className="absolute -top-2 -right-2 rounded-full bg-rose-600 text-white p-1">
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
        {showStickers && !editing && <StickerPicker onPick={sendSticker} />}
        <div className="flex items-end gap-1.5">
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={pickFile} />
          {!editing && !recording && <Button type="button" variant="ghost" className="!px-2" aria-label="Stickers" icon={Smile} onClick={() => setShowStickers((v) => !v)} />}
          {!editing && !recording && <Button type="button" variant="ghost" className="!px-2" aria-label="Attach image" icon={ImagePlus} onClick={() => fileRef.current?.click()} />}
          {!editing && <VoiceRecorder disabled={sending} onSend={sendVoice} onRecordingChange={setRecording} />}
          {!recording && <textarea
            ref={taRef}
            value={body}
            onChange={(e) => { setBody(e.target.value); notify(e.target.value.length > 0); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 128)}px`; }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) send(e);
            }}
            rows={1}
            maxLength={2000}
            placeholder="Message…"
            aria-label="Message"
            onFocus={() => setTimeout(() => endRef.current?.scrollIntoView({ block: 'end' }), 350)}
            className="flex-1 min-w-0 w-full mv-surface rounded-xl px-3 py-2.5 text-base leading-snug resize-none min-h-[44px] max-h-32 focus:border-brand-purple"
          />}
          {!recording && <Button type="submit" icon={Send} className="!px-3" disabled={sending || (!body.trim() && !file)} aria-label="Send" />}
        </div>
      </form>
    </div>
  );
}

/** Keeps a CSS variable equal to the visible height, so the open chat shrinks above the phone keyboard. */
function useVisibleHeight() {
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    const set = () => {
      root.style.setProperty('--vvh', `${Math.round(vv ? vv.height : window.innerHeight)}px`);
      // Some phones slide the visible area down when the keyboard's clipboard bar opens: follow it.
      root.style.setProperty('--vvt', `${Math.round(vv ? vv.offsetTop : 0)}px`);
    };
    set();
    vv?.addEventListener('resize', set);
    vv?.addEventListener('scroll', set);
    window.addEventListener('resize', set);
    return () => {
      vv?.removeEventListener('resize', set);
      vv?.removeEventListener('scroll', set);
      window.removeEventListener('resize', set);
      root.style.removeProperty('--vvh');
      root.style.removeProperty('--vvt');
    };
  }, []);
}

export default function Messages() {
  useVisibleHeight();
  const { user } = useAuth();
  const { isOnline } = usePresence();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const active = params.get('c');
  const to = params.get('to');
  const convs = useAsync(listConversations, []);
  const [newChat, setNewChat] = useState(false);

  const reload = convs.reload;
  useLiveEvent('messages', useCallback(() => reload(), [reload]));

  // /messages?to=username opens (or creates) a conversation.
  useEffect(() => {
    if (!to) return;
    let live = true;
    (async () => {
      try {
        const p = await fetchProfileByUsername(to);
        if (!p) throw new Error('not found');
        const id = await startConversation(p.id);
        if (live) {
          await reload();
          setParams({ c: id }, { replace: true });
        }
      } catch (err) {
        if (live) {
          toast(err.message === 'not found' ? 'That user was not found.' : friendlyError(err), 'error');
          setParams({}, { replace: true });
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [to]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = convs.data || [];
  const current = list.find((c) => c.conversation_id === active) || null;
  const pickNew = (username) => {
    setNewChat(false);
    setParams({ to: username });
  };

  return (
    <div className={cn('max-w-5xl w-full min-w-0', current && 'max-md:fixed max-md:inset-x-0 max-md:top-[var(--vvt,0px)] max-md:z-[45] max-md:h-[var(--vvh,100dvh)] max-md:bg-[color:var(--bg)]')}>
      <div className="mv-surface rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-[320px_minmax(0,1fr)] max-md:h-full max-md:rounded-none h-[calc(100vh-11rem)] h-[calc(100dvh-11rem)] lg:h-[calc(100dvh-9rem)] min-h-[420px]">
        <aside className={cn('border-r mv-border flex flex-col min-h-0', current && 'hidden md:flex')} aria-label="Conversations">
          <div className="flex items-center justify-between p-4 border-b mv-border">
            <h1 className="text-lg font-bold">Messages</h1>
            <Button size="sm" variant="secondary" icon={SquarePen} onClick={() => setNewChat(true)} aria-label="New message">
              New
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {convs.loading && !convs.data && (
              <div className="p-3 space-y-2">
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
              </div>
            )}
            {convs.error && <p className="p-4 text-sm text-rose-500">{convs.error}</p>}
            {convs.data && list.length === 0 && (
              <div className="p-6 text-center">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 text-brand-purple" />
                <p className="text-sm font-medium">No conversations yet</p>
                <p className="text-xs mv-muted mb-3">Start one from a profile or with the New button.</p>
              </div>
            )}
            <ul>
              {list.map((c) => (
                <li key={c.conversation_id}>
                  <button
                    type="button"
                    onClick={() => setParams({ c: c.conversation_id })}
                    className={cn('w-full text-left flex items-center gap-3 px-4 py-3 hover:bg-brand-purple/10', c.conversation_id === active && 'bg-brand-purple/15')}
                  >
                    <OnlineAvatar online={isOnline(c.other_id)} name={c.other_username} src={c.other_avatar} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cn('text-sm truncate', c.unread > 0 ? 'font-bold' : 'font-medium')}>@{c.other_username}</span>
                        <span className="text-[11px] mv-muted shrink-0">{c.last_at ? timeAgo(c.last_at) : ''}</span>
                      </span>
                      <span className={cn('block text-xs truncate', c.unread > 0 ? '' : 'mv-muted')}>
                        {c.last_sender === user.id ? 'You: ' : ''}
                        {c.last_has_image && !c.last_body ? '📷 Photo' : plainText(c.last_body) || 'No messages yet'}
                      </span>
                    </span>
                    {c.unread > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-brand-purple text-white text-[11px] font-semibold inline-flex items-center justify-center">
                        {c.unread}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <section className={cn('min-h-0 min-w-0', !current && 'hidden md:flex md:items-center md:justify-center')} aria-label="Conversation">
          {current ? (
            <Thread
              key={current.conversation_id}
              conv={current}
              me={user.id}
              onBack={() => setParams({})}
              onHidden={() => {
                setParams({});
                reload();
              }}
              onActivity={reload}
            />
          ) : (
            <EmptyState icon={MessageSquare} title="Select a conversation" text="Messages are private between you and the other person." />
          )}
        </section>
      </div>
      <NewChat open={newChat} onClose={() => setNewChat(false)} onPick={pickNew} />
    </div>
  );
}
