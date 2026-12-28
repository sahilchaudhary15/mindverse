import { useEffect, useState } from 'react';
import { Check, Crown, LogOut, Pencil, Shield, UserMinus, UserPlus, X } from 'lucide-react';
import Avatar from '../ui/Avatar.jsx';
import Button from '../ui/Button.jsx';
import Modal from '../ui/Modal.jsx';
import { Input } from '../ui/Input.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { friendlyError } from '../../lib/api.js';
import { timeAgo } from '../../lib/utils.js';
import { globalSearch } from '../../services/searchService.js';
import {
  createGroup, groupAddMembers, groupLeave, groupRemoveMember, groupRename, groupSetAdmin, messageSeenBy,
} from '../../services/messageService.js';

export const MAX_GROUP = 30;

/** Search people and tick the ones to add. `picked` is an array of {id, name, src}. */
function PeoplePicker({ picked, setPicked, exclude = [], limit }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) { setRows([]); return undefined; }
    let live = true;
    setBusy(true);
    const t = setTimeout(() => {
      globalSearch(q, { scope: 'user', limit: 8 })
        .then((r) => live && setRows(r))
        .catch(() => live && setRows([]))
        .finally(() => live && setBusy(false));
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  const isPicked = (id) => picked.some((p) => p.id === id);
  const toggle = (r) => {
    if (isPicked(r.id)) setPicked(picked.filter((p) => p.id !== r.id));
    else if (picked.length < limit) setPicked([...picked, { id: r.id, name: r.title, src: r.image_url }]);
  };
  return (
    <div>
      {picked.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {picked.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1 rounded-full mv-surface pl-1 pr-2 py-0.5 text-xs font-semibold">
              <Avatar name={p.name} src={p.src} size="sm" className="!w-5 !h-5 !text-xs" />
              @{p.name}
              <button type="button" aria-label={`Remove @${p.name}`} onClick={() => setPicked(picked.filter((x) => x.id !== p.id))}><X className="w-3 h-3" /></button>
            </span>
          ))}
        </div>
      )}
      <Input label="Find people" name="gp" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a username…" />
      <ul className="mt-2 space-y-1">
        {rows.filter((r) => !exclude.includes(r.id)).map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => toggle(r)} className="w-full flex items-center gap-3 rounded-xl p-2 hover:bg-brand-purple/10 text-left">
              <Avatar name={r.title} src={r.image_url} size="sm" />
              <span className="text-sm font-medium flex-1 truncate">@{r.title}</span>
              {isPicked(r.id) && <Check className="w-4 h-4 text-brand-purple" />}
            </button>
          </li>
        ))}
        {q.trim().length >= 2 && !busy && rows.length === 0 && <p className="text-sm mv-muted">No one found.</p>}
      </ul>
    </div>
  );
}

export function NewGroupModal({ open, onClose, onCreated }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!open) { setName(''); setPicked([]); } }, [open]);
  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const id = await createGroup(name.trim(), picked.map((p) => p.id));
      toast('Group created', 'success');
      onCreated(id);
    } catch (err) {
      toast(/create_group|schema cache/i.test(err?.message || '') ? 'Group chat needs the group SQL to be run first.' : friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="New group">
      <Input label="Group name" name="gname" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. Study squad" autoFocus />
      <p className="text-xs mv-muted mt-3 mb-2">{`Add people (${picked.length}/${MAX_GROUP - 1}). You are the admin.`}</p>
      <PeoplePicker picked={picked} setPicked={setPicked} limit={MAX_GROUP - 1} />
      <Button className="w-full mt-4" disabled={busy || !name.trim() || picked.length < 1} onClick={create}>{busy ? 'Creating…' : 'Create group'}</Button>
    </Modal>
  );
}

/** Members, roles and admin actions for one group. */
export function GroupInfoModal({ open, onClose, conv, me, members, reload, onLeft, onChanged }) {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState([]);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(conv.group_name || '');
  const [busy, setBusy] = useState('');
  useEffect(() => { if (!open) { setAdding(false); setPicked([]); setRenaming(false); } }, [open]);
  useEffect(() => { setName(conv.group_name || ''); }, [conv.group_name]);
  const current = (members || []).filter((m) => m.is_member);
  const mine = current.find((m) => m.user_id === me);
  const amAdmin = mine?.role === 'admin';
  const amCreator = !!mine?.is_creator;

  const run = async (key, fn, okMsg) => {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
      if (okMsg) toast(okMsg, 'success');
      await reload();
      onChanged();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy('');
    }
  };
  const leave = async () => {
    if (!window.confirm('Leave this group? You will not get its messages any more.')) return;
    try {
      await groupLeave(conv.conversation_id);
      toast('You left the group', 'success');
      onLeft();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };
  const remove = (m) => { if (window.confirm(`Remove @${m.username} from the group?`)) run(`rm${m.user_id}`, () => groupRemoveMember(conv.conversation_id, m.user_id), 'Removed'); };

  return (
    <Modal open={open} onClose={onClose} title="Group info">
      <div className="flex items-center gap-3 mb-4">
        <Avatar name={conv.group_name} size="lg" />
        <div className="min-w-0 flex-1">
          {renaming ? (
            <div className="flex gap-2">
              <Input label="" aria-label="Group name" name="rn" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
              <Button size="sm" disabled={!name.trim() || busy === 'rename'} onClick={() => run('rename', () => groupRename(conv.conversation_id, name.trim()), 'Renamed').then(() => setRenaming(false))}>Save</Button>
            </div>
          ) : (
            <>
              <p className="font-bold text-lg truncate">{conv.group_name}</p>
              <p className="text-xs mv-muted">{`${current.length} of ${MAX_GROUP} people`}</p>
            </>
          )}
        </div>
        {amAdmin && !renaming && <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setRenaming(true)} aria-label="Rename group" />}
      </div>

      {amAdmin && !adding && current.length < MAX_GROUP && (
        <Button className="w-full mb-3" variant="secondary" icon={UserPlus} onClick={() => setAdding(true)}>Add people</Button>
      )}
      {adding && (
        <div className="mb-4 rounded-2xl border mv-border p-3">
          <PeoplePicker picked={picked} setPicked={setPicked} exclude={current.map((m) => m.user_id)} limit={MAX_GROUP - current.length} />
          <div className="flex gap-2 mt-3">
            <Button className="flex-1" disabled={!picked.length || busy === 'add'} onClick={() => run('add', () => groupAddMembers(conv.conversation_id, picked.map((p) => p.id)), 'Added').then(() => { setAdding(false); setPicked([]); })}>
              {busy === 'add' ? 'Adding…' : `Add ${picked.length} people`}
            </Button>
            <Button variant="secondary" onClick={() => { setAdding(false); setPicked([]); }}>Cancel</Button>
          </div>
          <p className="text-[11px] mv-muted mt-2">New people see messages from the time they join.</p>
        </div>
      )}

      <ul className="space-y-1">
        {current.map((m) => (
          <li key={m.user_id} className="flex items-center gap-3 rounded-xl p-2">
            <Avatar name={m.username} src={m.avatar_url} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium truncate">@{m.username}{m.user_id === me ? ' (you)' : ''}</span>
              {m.role === 'admin' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-purple">
                  {m.is_creator ? <Crown className="w-3 h-3" /> : <Shield className="w-3 h-3" />}
                  {m.is_creator ? 'Creator · Admin' : 'Admin'}
                </span>
              )}
            </span>
            {m.user_id !== me && amAdmin && (
              <span className="flex items-center gap-1 shrink-0">
                {m.role !== 'admin' && (
                  <button type="button" disabled={!!busy} onClick={() => run(`ad${m.user_id}`, () => groupSetAdmin(conv.conversation_id, m.user_id, true), 'Made admin')} className="text-[11px] font-bold px-2 py-1 rounded-lg hover:bg-brand-purple/10 disabled:opacity-50">Make admin</button>
                )}
                {m.role === 'admin' && amCreator && !m.is_creator && (
                  <button type="button" disabled={!!busy} onClick={() => run(`ad${m.user_id}`, () => groupSetAdmin(conv.conversation_id, m.user_id, false), 'Admin removed')} className="text-[11px] font-bold px-2 py-1 rounded-lg hover:bg-brand-purple/10 disabled:opacity-50">Remove admin</button>
                )}
                {(m.role !== 'admin' || amCreator) && (
                  <button type="button" disabled={!!busy} onClick={() => remove(m)} aria-label={`Remove @${m.username}`} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 disabled:opacity-50"><UserMinus className="w-4 h-4" /></button>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>

      <Button className="w-full mt-4 !text-rose-500" variant="secondary" icon={LogOut} onClick={leave}>Leave group</Button>
    </Modal>
  );
}

/** Who has seen one of my messages in a group. */
export function SeenByModal({ message, onClose }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    if (!message) { setRows(null); return undefined; }
    let live = true;
    messageSeenBy(message.id).then((r) => live && setRows(r)).catch(() => live && setRows([]));
    return () => { live = false; };
  }, [message]);
  return (
    <Modal open={!!message} onClose={onClose} title="Seen by">
      {rows === null && <p className="text-sm mv-muted">Loading…</p>}
      {rows && rows.length === 0 && <p className="text-sm mv-muted">No one has seen this yet.</p>}
      <ul className="space-y-1">
        {(rows || []).map((r) => (
          <li key={r.user_id} className="flex items-center gap-3 p-2">
            <Avatar name={r.username} src={r.avatar_url} size="sm" />
            <span className="text-sm font-medium flex-1 truncate">@{r.username}</span>
            <span className="text-[11px] mv-muted">{timeAgo(r.seen_at)}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
