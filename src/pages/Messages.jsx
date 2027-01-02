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
import { ArrowLeft, BellOff, Eye, Users, Check, CheckCheck, Copy, CornerUpLeft, Forward, ImagePlus, MessageSquare, MoreVertical, Palette, Pencil, Pin, Search, Send, Smile, SquarePen, Trash2, X } from 'lucide-react';
import { GroupInfoModal, NewGroupModal, SeenByModal } from '../components/chat/GroupModals.jsx';
import ImageViewer from '../components/common/ImageViewer.jsx';
import { fx } from '../lib/feedback.js';
import { useChatTheme } from '../hooks/useChatTheme.js';
import { CHAT_THEMES } from '../lib/chatThemes.js';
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
  REACTIONS, editMessage, deleteMessage, groupMembers, hideConversation, listConversations, listMessages, listReactionAlerts, subscribeToConversation, markConversationRead, reactToMessage, searchMessages, sendMessage, setConversationPref, startConversation,
} from '../services/messageService.js';

const EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;
const SYS_RE = /^\[\[sys:([\s\S]*)\]\]$/;
const parseSys = (t) => { const m = SYS_RE.exec(t || ''); return m ? m[1] : null; };
const plainText = (t) => (parseSys(t) ?? (parseSticker(t) ? '🏷️ Sticker' : parseVoice(t) ? '🎤 Voice message' : t));
const convName = (c) => (c.is_group ? c.group_name : `@${c.other_username}`);
const snippet = (m) => (m.body ? plainText(m.body).slice(0, 80) : m.image_path ? '📷 Photo' : '');

const clock = (d) => new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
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
  const isGroup = !!conv.is_group;
  const online = !isGroup && isOnline(conv.other_id);
  const people = useAsync(() => (isGroup ? groupMembers(conv.conversation_id) : Promise.resolve([])), [conv.conversation_id, isGroup]);
  const nameOf = (id) => people.data?.find((x) => x.user_id === id)?.username;
  const [info, setInfo] = useState(false);
  const [seenFor, setSeenFor] = useState(null);
  const groupMembersNow = (people.data || []).filter((x) => x.is_member);
  const [limit, setLimit] = useState(100);
  const olderRef = useRef(false);
  const state = useAsync(() => listMessages(conv.conversation_id, limit), [conv.conversation_id, limit]);
  useEffect(() => { setLimit(100); }, [conv.conversation_id]);
  const { themeId, theme, setTheme } = useChatTheme(me);
  const [panel, setPanel] = useState(null); // 'theme' | 'search' | 'menu' | null
  const [viewer, setViewer] = useState('');
  const [fwd, setFwd] = useState(null);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState(null);
  const [jumpId, setJumpId] = useState(null);
  const [queue, setQueue] = useState([]); // extra photos waiting to be sent
  const [pinned, setPinned] = useState(!!conv.pinned_at);
  const [muted, setMuted] = useState(!!conv.muted);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setHits(null); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      searchMessages(conv.conversation_id, term).then((r) => live && setHits(r)).catch(() => live && setHits([]));
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [q, conv.conversation_id]);
  const savePref = async (next) => {
    const prev = { pinned, muted };
    setPinned(next.pinned); setMuted(next.muted);
    try {
      await setConversationPref(conv.conversation_id, next);
      onActivity();
    } catch (err) {
      setPinned(prev.pinned); setMuted(prev.muted);
      toast(/set_conversation_pref|schema cache/i.test(err?.message || '') ? 'Pin and mute need the chat SQL to be run first.' : friendlyError(err), 'error');
    }
  };
  const [body, setBody] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [sending, setSending] = useState(false);
  const sendLock = useRef(false);
  const lastSent = useRef({ text: '', at: 0 });
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState(null);
  const fileRef = useRef(null);
  const endRef = useRef(null);

  const reload = state.reload;
  const reloadPeople = people.reload;
  const sync = useCallback(async () => {
    await reload();
    if (isGroup) reloadPeople();
    try {
      await markConversationRead(conv.conversation_id);
    } catch {
      /* not critical */
    }
    refresh();
    onActivity();
  }, [reload, reloadPeople, isGroup, conv.conversation_id, refresh, onActivity]);

  // Mark as read when opened, and again whenever a live event arrives.
  useEffect(() => {
    markConversationRead(conv.conversation_id).then(() => {
      refresh();
      onActivity();
    }).catch(() => {});
  }, [conv.conversation_id]); // eslint-disable-line react-hooks/exhaustive-deps
  useLiveEvent('messages', sync);
  // Only the chat that is open listens in real time.
  const syncRef = useRef(sync);
  syncRef.current = sync;
  useEffect(() => subscribeToConversation(conv.conversation_id, () => syncRef.current()), [conv.conversation_id]);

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
    const picked = Array.from(e.target.files || []).slice(0, 6);
    e.target.value = '';
    if (!picked.length) return;
    const ok = [];
    for (const f of picked) {
      try {
        validateImage(f, 'message-images');
        ok.push(f);
      } catch (err) {
        toast(friendlyError(err), 'error');
      }
    }
    if (!ok.length) return;
    const [first, ...rest] = ok;
    setFile(first);
    setPreview(URL.createObjectURL(first));
    setQueue(rest.map((f) => ({ file: f, url: URL.createObjectURL(f) })));
  };
  const clearFile = () => {
    setFile(null);
    setPreview('');
    setQueue([]);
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
    if (sendLock.current || sending || (!body.trim() && !file && !editing)) return;
    // Some Samsung keyboards fire Enter twice or put the last word back: ignore the same text sent again within 4 seconds.
    if (!editing && !file && body.trim() && lastSent.current.text === body.trim() && Date.now() - lastSent.current.at < 4000) { setBody(''); return; }
    if (!editing && !file) lastSent.current = { text: body.trim(), at: Date.now() };
    sendLock.current = true;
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
          fx.tap();
        } catch (err) {
          state.setData((rows) => (rows || []).filter((x) => x.id !== tempId));
          setBody(sentText); setReplyTo(sentReply);
          throw err;
        }
        if (file) {
          const extra = queue;
          setReplyTo(null); clearFile(); setBody(''); notify(false);
          for (const x of extra) {
            try { await sendMessage(me, conv.conversation_id, { body: '', imageFile: x.file }); } catch (err) { toast(friendlyError(err), 'error'); break; }
          }
        }
        reload();
        onActivity();
      }
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setSending(false);
      sendLock.current = false;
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
    if (!window.confirm(isGroup ? 'Delete this chat for you? The group and other members keep their copy.' : 'Delete this conversation for you? The other person keeps their copy.')) return;
    try {
      await hideConversation(conv.conversation_id);
      toast('Conversation deleted for you', 'success');
      onHidden();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };

  const copyText = async (m) => {
    setSelected(null);
    const text = m.body || '';
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied', 'success');
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
        toast('Copied', 'success');
      } catch {
        toast('Could not copy. Press and hold the text instead.', 'error');
      }
    }
  };
  const goTo = (id) => {
    setPanel(null); setQ(''); setHits(null);
    if (document.getElementById(`m-${id}`)) setJumpId(id);
    else { olderRef.current = true; setLimit(1000); setJumpId(id); }
  };
  useEffect(() => {
    if (!jumpId) return undefined;
    const el = document.getElementById(`m-${jumpId}`);
    if (!el) return undefined;
    el.scrollIntoView({ block: 'center' });
    el.classList.add('ring-2', 'ring-brand-purple', 'rounded-2xl');
    const t = setTimeout(() => { el.classList.remove('ring-2', 'ring-brand-purple', 'rounded-2xl'); setJumpId(null); }, 1800);
    return () => clearTimeout(t);
  }, [jumpId, state.data?.length]);

  const list = state.data || [];
  const byId = new Map(list.map((x) => [x.id, x]));
  let lastDay = '';
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 bg-[color:var(--ct-bg)] text-[color:var(--ct-text)]" style={theme.vars}>
      <header className="flex items-center gap-3 border-b border-[color:var(--ct-theirs-border)] px-3 py-3">
        <button type="button" onClick={onBack} aria-label="Back to conversations" className="md:hidden opacity-70">
          <ArrowLeft className="w-5 h-5" />
        </button>
        {isGroup ? (
          <button type="button" onClick={() => setInfo(true)} className="flex items-center gap-3 min-w-0 flex-1 text-left" aria-label="Group info">
            <Avatar name={conv.group_name} size="sm" />
            <span className="min-w-0">
              <span className="block font-semibold truncate">{conv.group_name}</span>
              <span className={cn('block text-xs truncate', otherTyping ? 'text-brand-purple font-medium' : 'opacity-70')}>
                {otherTyping ? 'someone is typing…' : `${conv.member_count || groupMembersNow.length} people · tap for info`}
              </span>
            </span>
          </button>
        ) : (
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
        )}
        {(pinned || muted) && (
          <span className="flex items-center gap-1 opacity-70" aria-hidden="true">
            {pinned && <Pin className="w-3.5 h-3.5" />}
            {muted && <BellOff className="w-3.5 h-3.5" />}
          </span>
        )}
        <button type="button" onClick={() => setPanel(panel === 'search' ? null : 'search')} aria-label="Search in chat" className={cn('p-1.5 rounded-full', panel === 'search' ? 'text-brand-purple' : 'opacity-70')}>
          <Search className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => setPanel(panel === 'theme' ? null : 'theme')} aria-label="Chat theme" className={cn('p-1.5 rounded-full', panel === 'theme' ? 'text-brand-purple' : 'opacity-70')}>
          <Palette className="w-5 h-5" />
        </button>
        <div className="relative">
          <button type="button" onClick={() => setPanel(panel === 'menu' ? null : 'menu')} aria-label="More options" aria-expanded={panel === 'menu'} className="p-1.5 rounded-full opacity-70">
            <MoreVertical className="w-5 h-5" />
          </button>
          {panel === 'menu' && (
            <div className="absolute right-0 top-full mt-1 z-20 w-52 mv-surface rounded-2xl p-1.5 shadow-lg">
              {isGroup && (
                <button type="button" onClick={() => { setPanel(null); setInfo(true); }} className="w-full text-left text-sm px-3 py-2.5 rounded-xl hover:bg-brand-purple/10 inline-flex items-center gap-2">
                  <Users className="w-4 h-4" /> Group info
                </button>
              )}
              <button type="button" onClick={() => { setPanel(null); savePref({ pinned: !pinned, muted }); }} className="w-full text-left text-sm px-3 py-2.5 rounded-xl hover:bg-brand-purple/10 inline-flex items-center gap-2">
                <Pin className="w-4 h-4" /> {pinned ? 'Unpin chat' : 'Pin chat to top'}
              </button>
              <button type="button" onClick={() => { setPanel(null); savePref({ pinned, muted: !muted }); }} className="w-full text-left text-sm px-3 py-2.5 rounded-xl hover:bg-brand-purple/10 inline-flex items-center gap-2">
                <BellOff className="w-4 h-4" /> {muted ? 'Unmute notifications' : 'Mute notifications'}
              </button>
              <button type="button" onClick={() => { setPanel(null); hide(); }} className="w-full text-left text-sm px-3 py-2.5 rounded-xl text-rose-500 hover:bg-rose-500/10 inline-flex items-center gap-2">
                <Trash2 className="w-4 h-4" /> Delete chat
              </button>
            </div>
          )}
        </div>
      </header>

      {panel === 'theme' && (
        <div className="border-b border-[color:var(--ct-theirs-border)] px-3 py-3">
          <p className="text-xs font-bold mb-2">Chat theme <span className="font-normal opacity-70">(only you see this)</span></p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {CHAT_THEMES.map((t) => (
              <button key={t.id} type="button" onClick={() => setTheme(t.id)} aria-pressed={themeId === t.id} aria-label={t.label}
                className={cn('shrink-0 w-[84px] rounded-xl overflow-hidden border-2 text-left', themeId === t.id ? 'border-brand-purple' : 'border-transparent')}>
                <span className="block p-1.5 space-y-1" style={{ background: t.vars['--ct-bg'] }}>
                  <span className="block h-3 w-3/4 rounded-lg" style={{ background: t.vars['--ct-theirs'], border: `1px solid ${t.vars['--ct-theirs-border']}` }} />
                  <span className="block h-3 w-2/3 rounded-lg ml-auto" style={{ background: t.vars['--ct-mine'] }} />
                </span>
                <span className="block text-[11px] font-bold px-1.5 py-1 truncate">{t.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {panel === 'search' && (
        <div className="border-b border-[color:var(--ct-theirs-border)] px-3 py-2">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search in this chat…" aria-label="Search in this chat" maxLength={60}
            className="w-full rounded-full bg-[color:var(--ct-theirs)] text-[color:var(--ct-theirs-text)] border border-[color:var(--ct-theirs-border)] px-4 py-2 text-sm focus:outline-none focus-visible:!ring-0 focus-visible:!ring-offset-0" />
          {hits && (
            <ul className="mt-2 max-h-52 overflow-y-auto space-y-1">
              {hits.length === 0 && <li className="text-xs opacity-70 px-2 py-1">No messages found.</li>}
              {hits.map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => goTo(h.id)} className="w-full text-left rounded-xl px-3 py-2 hover:bg-brand-purple/10">
                    <span className="block text-[11px] opacity-70">{h.sender_id === me ? 'You' : `@${isGroup ? (nameOf(h.sender_id) || 'member') : conv.other_username}`} · {dayLabel(h.created_at)} {clock(h.created_at)}</span>
                    <span className="block text-sm truncate">{h.body}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-1.5 bg-[color:var(--ct-bg)] text-[color:var(--ct-text)]" style={theme.vars} aria-live="polite" onClick={() => panel === 'menu' && setPanel(null)}>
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
        {state.data && list.length === 0 && <p className="text-center text-sm opacity-70 py-10">{isGroup ? 'Say hello to the group.' : `Say hello to @${conv.other_username}.`}</p>}
        {list.map((m, i) => {
          const mine = m.sender_id === me;
          const day = dayLabel(m.created_at);
          const showDay = day !== lastDay;
          lastDay = day;
          const isLastMine = mine && !list.slice(i + 1).some((x) => x.sender_id === me);
          const sys = parseSys(m.body);
          if (sys !== null) {
            return (
              <div key={m.id} id={`m-${m.id}`}>
                {showDay && <p className="text-center text-[11px] opacity-60 my-3">{day}</p>}
                <p className="text-center text-[11px] opacity-70 py-1"><span className="rounded-full border border-[color:var(--ct-theirs-border)] px-3 py-1 inline-block max-w-[90%] break-words">{sys}</span></p>
              </div>
            );
          }
          const prev = list[i - 1];
          const showName = isGroup && !mine && (!prev || prev.sender_id !== m.sender_id || parseSys(prev.body) !== null || showDay);
          const allSeen = isGroup && groupMembersNow.filter((x) => x.user_id !== me).length > 0 && groupMembersNow.filter((x) => x.user_id !== me).every((x) => x.last_read_at && new Date(x.last_read_at) >= new Date(m.created_at));
          return (
            <div key={m.id} id={`m-${m.id}`}>
              {showDay && <p className="text-center text-[11px] opacity-60 my-3">{day}</p>}
              <div className={cn('flex group', mine ? 'justify-end' : 'justify-start')}>
                <div className="max-w-[80%] min-w-0">
                {showName && <p className="text-[11px] font-bold text-brand-purple mb-0.5 ml-1 truncate">@{nameOf(m.sender_id) || 'Former member'}</p>}
                <div
                  onClick={() => !m.deleted_at && setSelected(selected === m.id ? null : m.id)}
                  className={cn('text-sm break-words [overflow-wrap:anywhere] cursor-pointer', parseSticker(m.body) && !m.deleted_at ? 'p-0' : cn('rounded-2xl px-3.5 py-2', mine ? 'bg-[color:var(--ct-mine)] text-[color:var(--ct-mine-text)] rounded-br-md' : 'bg-[color:var(--ct-theirs)] text-[color:var(--ct-theirs-text)] border border-[color:var(--ct-theirs-border)] rounded-bl-md'))}
                >
                  {m.reply_to && !m.deleted_at && (
                    <div className={cn('mb-1.5 rounded-lg border-l-2 px-2 py-1 text-xs', mine ? 'border-white/70 bg-white/15' : 'border-brand-purple bg-brand-purple/10')}>
                      <p className="font-semibold">{byId.get(m.reply_to) ? (byId.get(m.reply_to).sender_id === me ? 'You' : `@${isGroup ? (nameOf(byId.get(m.reply_to).sender_id) || 'Former member') : conv.other_username}`) : 'Earlier message'}</p>
                      {byId.get(m.reply_to) && <p className="truncate opacity-90">{snippet(byId.get(m.reply_to))}</p>}
                    </div>
                  )}
                  {m.image_url && !m.deleted_at && (
                    <button type="button" onClick={(e) => { e.stopPropagation(); setViewer(m.image_url); }} aria-label="Open photo" className="block">
                      <img src={m.image_url} alt="Shared" loading="lazy" draggable={false} onContextMenu={(e) => e.preventDefault()} style={{ WebkitTouchCallout: 'none' }} className="rounded-xl max-h-64 mb-1" />
                    </button>
                  )}
                  {m.image_path && !m.image_url && !m.deleted_at && <p className="text-xs opacity-70">Image unavailable</p>}
                  {m.deleted_at ? <p className="italic opacity-70">🚫 This message was deleted</p> : parseSticker(m.body) ? <Sticker sticker={parseSticker(m.body)} size={130} /> : parseVoice(m.body) ? <VoiceMessage path={parseVoice(m.body).path} secs={parseVoice(m.body).secs} /> : m.body && <LinkifiedText text={m.body} />}
                  <p className={cn('text-[10px] mt-0.5 flex items-center gap-1', mine ? (parseSticker(m.body) && !m.deleted_at ? 'opacity-60 justify-end' : 'opacity-75 justify-end') : 'opacity-60')}>
                    {clock(m.created_at)}
                    {m.edited_at && <span>· Edited</span>}
                    {mine && (m.pending ? <Check className="w-3 h-3 opacity-50" aria-label="Sending" /> : (isGroup ? allSeen : m.read_at) ? <CheckCheck className="w-3.5 h-3.5 text-sky-400" aria-label="Seen" /> : <Check className="w-3 h-3" aria-label="Sent" />)}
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
                    {m.body && !parseVoice(m.body) && !String(m.id).startsWith('tmp-') && (
                      <button type="button" onClick={() => copyText(m)} className="text-xs inline-flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-brand-purple/15">
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </button>
                    )}
                    {m.body && !parseVoice(m.body) && !String(m.id).startsWith('tmp-') && (
                      <button type="button" onClick={() => { setSelected(null); setFwd(m); }} className="text-xs inline-flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-brand-purple/15">
                        <Forward className="w-3.5 h-3.5" /> Forward
                      </button>
                    )}
                    {mine && isGroup && !String(m.id).startsWith('tmp-') && !m.deleted_at && (
                      <button type="button" onClick={() => { setSelected(null); setSeenFor(m); }} className="text-xs inline-flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-brand-purple/15">
                        <Eye className="w-3.5 h-3.5" /> Seen by
                      </button>
                    )}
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
              {isLastMine && !isGroup && m.read_at && <p className="text-[10px] opacity-60 text-right mt-0.5">Seen {timeAgo(m.read_at)}</p>}
              {isLastMine && isGroup && !m.pending && !String(m.id).startsWith('tmp-') && (
                <button type="button" onClick={() => setSeenFor(m)} className="block ml-auto text-[10px] opacity-60 mt-0.5 underline">{allSeen ? 'Seen by everyone' : 'Seen by…'}</button>
              )}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="border-t border-[color:var(--ct-theirs-border)] px-2.5 pt-2 space-y-1.5" style={{ paddingBottom: 'calc(0.5rem + var(--kbpad, 0px))' }}>
        {(replyTo || editing) && (
          <div className="flex items-center gap-2 rounded-xl bg-brand-purple/10 border-l-2 border-brand-purple px-3 py-1.5 text-xs">
            {editing ? <Pencil className="w-3.5 h-3.5 shrink-0" /> : <CornerUpLeft className="w-3.5 h-3.5 shrink-0" />}
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{editing ? 'Editing message' : (replyTo.sender_id === me ? 'Replying to yourself' : `Replying to @${isGroup ? (nameOf(replyTo.sender_id) || 'member') : conv.other_username}`)}</span>
              <span className="block truncate opacity-70">{snippet(editing || replyTo)}</span>
            </span>
            <button type="button" onClick={() => (editing ? cancelEdit() : setReplyTo(null))} aria-label={editing ? 'Cancel edit' : 'Cancel reply'} className="opacity-70">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {preview && (
          <div className="flex items-center gap-2 overflow-x-auto">
            <div className="relative inline-block shrink-0">
              <img src={preview} alt="Attachment preview" className="h-20 rounded-xl" />
              <button type="button" onClick={clearFile} aria-label="Remove all images" className="absolute -top-2 -right-2 rounded-full bg-rose-600 text-white p-1">
                <X className="w-3 h-3" />
              </button>
            </div>
            {queue.map((x, i) => <img key={x.url} src={x.url} alt={`Attachment ${i + 2} preview`} className="h-20 rounded-xl shrink-0" />)}
            {queue.length > 0 && <span className="text-xs opacity-70 shrink-0">{queue.length + 1} photos, sent one by one</span>}
          </div>
        )}
        {showStickers && !editing && <StickerPicker onPick={sendSticker} />}
        <div className="flex items-end gap-1.5">
          <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={pickFile} />
          {!editing && !recording && <Button type="button" variant="ghost" className="!px-2" aria-label="Stickers" icon={Smile} onClick={() => setShowStickers((v) => !v)} />}
          {!editing && !recording && <Button type="button" variant="ghost" className="!px-2" aria-label="Attach image" icon={ImagePlus} onClick={() => fileRef.current?.click()} />}
          {!editing && <VoiceRecorder disabled={sending} onSend={sendVoice} onRecordingChange={setRecording} />}
          {!recording && <textarea
            ref={taRef}
            value={body}
            onChange={(e) => { setBody(e.target.value); notify(e.target.value.length > 0); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 128)}px`; }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.repeat && !e.nativeEvent?.isComposing && e.keyCode !== 229) send(e);
            }}
            rows={1}
            autoCorrect="off"
            autoCapitalize="sentences"
            spellCheck={false}
            maxLength={2000}
            placeholder="Message…"
            aria-label="Message"
            onFocus={() => setTimeout(() => endRef.current?.scrollIntoView({ block: 'end' }), 350)}
            className="flex-1 min-w-0 w-full bg-[color:var(--ct-theirs)] text-[color:var(--ct-theirs-text)] placeholder:opacity-60 border border-[color:var(--ct-theirs-border)] rounded-2xl px-3 py-2.5 text-base leading-snug resize-none min-h-[44px] max-h-32 focus:outline-none focus-visible:!ring-0 focus-visible:!ring-offset-0 focus:border-[color:var(--ct-mine)]"
          />}
          {!recording && <Button type="submit" icon={Send} className="!px-3" disabled={sending || (!body.trim() && !file)} aria-label="Send" />}
        </div>
      </form>
      <ImageViewer src={viewer} onClose={() => setViewer('')} />
      {isGroup && <GroupInfoModal open={info} onClose={() => setInfo(false)} conv={conv} me={me} members={people.data} reload={people.reload} onLeft={() => { setInfo(false); onHidden(); }} onChanged={onActivity} />}
      {isGroup && <SeenByModal message={seenFor} onClose={() => setSeenFor(null)} />}
      <ForwardModal message={fwd} me={me} currentId={conv.conversation_id} onClose={() => setFwd(null)} />
    </div>
  );
}

/** Pick a chat to send a copy of a text message or sticker to. */
function ForwardModal({ message, me, currentId, onClose }) {
  const toast = useToast();
  const convs = useAsync(listConversations, [], { enabled: !!message });
  const [busy, setBusy] = useState('');
  const go = async (c) => {
    setBusy(c.conversation_id);
    try {
      await sendMessage(me, c.conversation_id, { body: message.body });
      toast(`Forwarded to ${convName(c)}`, 'success');
      onClose();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy('');
    }
  };
  return (
    <Modal open={!!message} onClose={onClose} title="Forward to…">
      {!convs.data && <Skeleton className="h-12" />}
      <ul className="space-y-1">
        {(convs.data || []).map((c) => (
          <li key={c.conversation_id}>
            <button type="button" disabled={!!busy} onClick={() => go(c)} className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-brand-purple/10 disabled:opacity-50">
              <Avatar name={c.is_group ? c.group_name : c.other_username} src={c.other_avatar} size="sm" />
              <span className="font-medium text-sm truncate flex-1">{convName(c)}{c.conversation_id === currentId ? ' (this chat)' : ''}</span>
              {busy === c.conversation_id && <span className="text-xs mv-muted">Sending…</span>}
            </button>
          </li>
        ))}
        {convs.data && convs.data.length === 0 && <li className="text-sm mv-muted p-2">No chats to forward to yet.</li>}
      </ul>
    </Modal>
  );
}

/** Keeps a CSS variable equal to the visible height, so the open chat shrinks above the phone keyboard. */
function useVisibleHeight() {
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    const set = () => {
      const h = Math.round(vv ? vv.height : window.innerHeight);
      const top = Math.round(vv ? vv.offsetTop : 0);
      root.style.setProperty('--vvh', `${h}px`);
      // Some phones (Samsung keyboards with the clipboard / suggestion bar) slide the visible area: follow it.
      root.style.setProperty('--vvt', `${top}px`);
      // Samsung can also scroll the page itself up; the chat is fixed, so put the page back.
      if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
    };
    // The clipboard bar can open or close without any resize event, so measure again around focus changes
    // and keep checking while a text box is focused.
    let timers = [];
    let poll = null;
    const burst = () => {
      timers.forEach(clearTimeout);
      timers = [0, 80, 200, 400, 800].map((ms) => setTimeout(set, ms));
    };
    // Samsung keyboards add a clipboard / suggestion bar that the browser does not count in the visible height,
    // so the typing box slid under it. Keep the box clear of that bar while typing.
    // Chrome hides the phone model in its user agent, so ask the browser for it. Only Samsung phones get the extra space.
    let samsung = /SamsungBrowser|Samsung|SM-[A-Z0-9]+/i.test(navigator.userAgent || '');
    try {
      navigator.userAgentData?.getHighEntropyValues?.(['model']).then((v) => {
        if (/^(SM-|GT-|SC-|SCG|SCV)/i.test(v?.model || '')) samsung = true;
      }).catch(() => {});
    } catch { /* keep the user agent guess */ }
    const onFocusIn = (e) => {
      if (!/^(TEXTAREA|INPUT)$/.test(e.target?.tagName || '')) return;
      root.style.setProperty('--kbpad', samsung ? '80px' : '0px');
      burst();
      clearInterval(poll);
      poll = setInterval(set, 350);
    };
    const onFocusOut = () => {
      root.style.setProperty('--kbpad', '0px');
      burst();
      clearInterval(poll);
      poll = null;
    };
    const prevOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overscrollBehavior = 'none';
    set();
    vv?.addEventListener('resize', set);
    vv?.addEventListener('scroll', set);
    window.addEventListener('resize', set);
    window.addEventListener('orientationchange', burst);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      timers.forEach(clearTimeout);
      clearInterval(poll);
      vv?.removeEventListener('resize', set);
      vv?.removeEventListener('scroll', set);
      window.removeEventListener('resize', set);
      window.removeEventListener('orientationchange', burst);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.body.style.overscrollBehavior = prevOverscroll;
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
  const alertsState = useAsync(() => listReactionAlerts().catch(() => ({})), []);
  const alerts = alertsState.data || {};
  const [newChat, setNewChat] = useState(false);
  const [newGroup, setNewGroup] = useState(false);

  const reload = convs.reload;
  const reloadAlerts = alertsState.reload;
  useLiveEvent('messages', useCallback(() => { reload(); reloadAlerts(); }, [reload, reloadAlerts]));
  useLiveEvent('notifications', useCallback(() => reloadAlerts(), [reloadAlerts]));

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
            <span className="flex items-center gap-1.5">
              <Button size="sm" variant="secondary" icon={Users} onClick={() => setNewGroup(true)} aria-label="New group">
                Group
              </Button>
              <Button size="sm" variant="secondary" icon={SquarePen} onClick={() => setNewChat(true)} aria-label="New message">
                New
              </Button>
            </span>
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
                    <OnlineAvatar online={!c.is_group && isOnline(c.other_id)} name={c.is_group ? c.group_name : c.other_username} src={c.other_avatar} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cn('text-sm truncate inline-flex items-center gap-1', c.unread > 0 ? 'font-bold' : 'font-medium')}>
                          {convName(c)}
                          {c.pinned_at && <Pin className="w-3 h-3 mv-muted shrink-0" aria-label="Pinned" />}
                          {c.muted && <BellOff className="w-3 h-3 mv-muted shrink-0" aria-label="Muted" />}
                        </span>
                        <span className="text-[11px] mv-muted shrink-0">{c.last_at ? timeAgo(c.last_at) : ''}</span>
                      </span>
                      {alerts[c.conversation_id] && c.conversation_id !== active ? (
                        <span className="block text-xs truncate font-semibold">
                          {`${alerts[c.conversation_id].emoji} @${alerts[c.conversation_id].who} reacted to your message`.trim()}
                        </span>
                      ) : (
                        <span className={cn('block text-xs truncate', c.unread > 0 ? '' : 'mv-muted')}>
                          {c.last_sender === user.id ? 'You: ' : ''}
                          {c.last_has_image && !c.last_body ? '📷 Photo' : plainText(c.last_body) || 'No messages yet'}
                        </span>
                      )}
                    </span>
                    {c.unread > 0 ? (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-brand-purple text-white text-[11px] font-semibold inline-flex items-center justify-center">
                        {c.unread}
                      </span>
                    ) : alerts[c.conversation_id] && c.conversation_id !== active ? (
                      <span className="w-2.5 h-2.5 rounded-full bg-brand-purple shrink-0" aria-label="New reaction" />
                    ) : null}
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
            <EmptyState icon={MessageSquare} title="Select a conversation" text="Messages are private between the people in the chat." />
          )}
        </section>
      </div>
      <NewGroupModal open={newGroup} onClose={() => setNewGroup(false)} onCreated={async (id) => { setNewGroup(false); await reload(); setParams({ c: id }); }} />
      <NewChat open={newChat} onClose={() => setNewChat(false)} onPick={pickNew} />
    </div>
  );
}
