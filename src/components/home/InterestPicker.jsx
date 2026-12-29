import { useEffect, useState } from 'react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import { DISCOVERY_CATEGORIES } from '../../lib/constants.js';
import { getMyInterests, saveMyInterests } from '../../services/postService.js';
import { useAuth } from '../../context/AuthContext.jsx';

/** Pick topics for the For You feed. */
export default function InterestPicker({ open, onClose, onSaved }) {
  const { user } = useAuth();
  const [sel, setSel] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open || !user) return;
    getMyInterests(user.id).then(setSel).catch(() => {});
  }, [open, user]);
  const toggle = (c) => setSel((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));
  const save = async () => {
    setBusy(true); setErr('');
    try { await saveMyInterests(user.id, sel); onSaved?.(); onClose(); } catch (e) { setErr(e.message || 'Could not save.'); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Your interests">
      <p className="text-sm mv-muted mb-4">Pick what you like. For You will show more of it.</p>
      <div className="flex flex-wrap gap-2 mb-4">
        {DISCOVERY_CATEGORIES.map((c) => (
          <button key={c} type="button" onClick={() => toggle(c)} aria-pressed={sel.includes(c)}
            className={`px-3 py-1.5 rounded-full text-sm border transition ${sel.includes(c) ? 'bg-brand-purple text-white border-transparent' : 'mv-surface'}`}>{c}</button>
        ))}
      </div>
      {err && <p className="text-sm text-red-500 mb-3">{err}</p>}
      <Button onClick={save} disabled={busy} className="w-full">Save</Button>
    </Modal>
  );
}
