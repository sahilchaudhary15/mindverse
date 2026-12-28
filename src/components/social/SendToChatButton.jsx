import { useState } from 'react';
import { Send } from 'lucide-react';
import Modal from '../ui/Modal.jsx';
import Avatar from '../ui/Avatar.jsx';
import Button from '../ui/Button.jsx';
import { Input } from '../ui/Input.jsx';
import LoadState from '../common/LoadState.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { friendlyError } from '../../lib/api.js';
import { cn } from '../../lib/utils.js';
import { listConversations, sendMessage, startConversation } from '../../services/messageService.js';
import { fetchProfileByUsername } from '../../services/profileService.js';

/** "Send" button: shares a link to something inside MINDVERSE as a private chat message. */
export default function SendToChatButton({ title, path, label = false, className }) {
  const { user, isAuthed } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [busyId, setBusyId] = useState('');
  const [sent, setSent] = useState({});
  const convs = useAsync(() => (open ? listConversations() : Promise.resolve([])), [open], { enabled: isAuthed });

  if (!isAuthed) return null;
  const message = `${title}\n${window.location.origin}${path}`;

  const deliver = async (key, getConversationId) => {
    setBusyId(key);
    try {
      const conversationId = await getConversationId();
      await sendMessage(user.id, conversationId, { body: message });
      setSent((s) => ({ ...s, [key]: true }));
      toast('Sent', 'success');
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusyId('');
    }
  };

  const sendToTyped = () =>
    deliver('typed', async () => {
      const name = q.trim().replace(/^@/, '');
      const profile = await fetchProfileByUsername(name);
      if (!profile) throw new Error('That user was not found.');
      if (profile.id === user.id) throw new Error('You cannot send this to yourself.');
      return startConversation(profile.id);
    });

  const typed = q.trim().replace(/^@/, '').toLowerCase();
  const rows = (convs.data || []).filter((c) => !typed || c.other_username.toLowerCase().includes(typed));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Send in a message"
        className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm mv-surface mv-muted hover:border-brand-purple transition-all active:scale-95', className)}
      >
        <Send className="w-4 h-4" />
        {label && <span>Send</span>}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Send in a message">
        <div className="space-y-3">
          <p className="text-sm mv-muted line-clamp-2">{title}</p>
          <Input label="Find a person" name="to" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Username" autoComplete="off" />
          <LoadState state={convs} rows={3} skeletonClass="h-12" isEmpty={() => false}>
            {() => (
              <ul className="space-y-1 max-h-64 overflow-y-auto">
                {rows.map((c) => (
                  <li key={c.conversation_id} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
                    <Avatar name={c.is_group ? c.group_name : c.other_username} src={c.other_avatar} size="sm" />
                    <span className="flex-1 min-w-0 truncate text-sm font-medium">{c.is_group ? c.group_name : `@${c.other_username}`}</span>
                    <Button size="sm" variant={sent[c.conversation_id] ? 'ghost' : 'secondary'} disabled={busyId === c.conversation_id || sent[c.conversation_id]} onClick={() => deliver(c.conversation_id, async () => c.conversation_id)}>
                      {sent[c.conversation_id] ? 'Sent' : 'Send'}
                    </Button>
                  </li>
                ))}
                {rows.length === 0 && <li className="text-sm mv-muted px-2 py-3">No chats match. Type a full username and press the button below.</li>}
              </ul>
            )}
          </LoadState>
          {typed && rows.length === 0 && (
            <Button className="w-full" disabled={busyId === 'typed' || sent.typed} onClick={sendToTyped}>
              {sent.typed ? 'Sent' : `Send to @${typed}`}
            </Button>
          )}
        </div>
      </Modal>
    </>
  );
}
