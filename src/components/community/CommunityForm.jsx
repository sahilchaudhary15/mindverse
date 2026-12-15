import { useEffect, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import { Input, Select, Textarea } from '../ui/Input.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { friendlyError } from '../../lib/api.js';
import { COMMUNITY_CATEGORIES, createCommunity, slugify, updateCommunity } from '../../services/communityService.js';
import { validateImage } from '../../services/storageService.js';

const EMPTY = { name: '', slug: '', description: '', category: 'general', rules: '', visibility: 'public' };

function ImagePick({ label, current, file, onPick }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) return undefined;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const shown = file ? url : current;
  return (
    <div>
      <span className="block text-sm font-medium mb-1.5">{label}</span>
      <label className="mv-surface rounded-xl h-24 flex items-center justify-center cursor-pointer hover:border-brand-purple overflow-hidden relative">
        {shown ? <img src={shown} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <ImagePlus className="w-6 h-6 mv-muted" />}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(e) => onPick(e.target.files?.[0] || null)} />
      </label>
    </div>
  );
}

/** Create a community (no `community` prop) or edit one you own. */
export default function CommunityForm({ open, onClose, community, onSaved }) {
  const { user } = useAuth();
  const editing = !!community;
  const [form, setForm] = useState(EMPTY);
  const [cover, setCover] = useState(null);
  const [avatar, setAvatar] = useState(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(community ? { name: community.name, slug: community.slug, description: community.description, category: community.category || 'general', rules: community.rules || '', visibility: community.visibility } : EMPTY);
    setCover(null);
    setAvatar(null);
    setSlugTouched(false);
    setError('');
  }, [open, community]);

  const set = (k) => (e) => {
    const v = e.target.value;
    setForm((f) => ({ ...f, [k]: v, ...(k === 'name' && !slugTouched && !editing ? { slug: slugify(v) } : {}) }));
  };
  const pick = (setter) => (file) => {
    if (!file) return setter(null);
    try {
      validateImage(file, 'community-images');
      setError('');
      return setter(file);
    } catch (err) {
      setError(friendlyError(err));
      return undefined;
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const input = { ...form, coverFile: cover, avatarFile: avatar };
      const res = editing ? await updateCommunity(user.id, community, input) : await createCommunity(user.id, input);
      onSaved(editing ? { slug: community.slug } : res);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit community' : 'Create a community'}>
      <form onSubmit={submit} className="space-y-3">
        <Input label="Name" name="name" value={form.name} onChange={set('name')} maxLength={60} required />
        {!editing && (
          <Input
            label="Web address"
            name="slug"
            value={form.slug}
            onChange={(e) => {
              setSlugTouched(true);
              setForm((f) => ({ ...f, slug: slugify(e.target.value) }));
            }}
            placeholder="deep-space-fans"
            maxLength={40}
            required
          />
        )}
        <Textarea label="Description" name="description" rows={3} maxLength={500} value={form.description} onChange={set('description')} />
        <div className="grid sm:grid-cols-2 gap-3">
          <Select label="Category" name="category" value={form.category} onChange={set('category')} options={COMMUNITY_CATEGORIES} />
          <Select
            label="Visibility"
            name="visibility"
            value={form.visibility}
            onChange={set('visibility')}
            options={[
              { value: 'public', label: 'Public: anyone can join' },
              { value: 'private', label: 'Private: members approved by you' },
            ]}
          />
        </div>
        <Textarea label="Community rules" name="rules" rows={4} maxLength={2000} value={form.rules} onChange={set('rules')} placeholder="One rule per line. Be kind. Stay on topic." />
        <div className="grid grid-cols-2 gap-3">
          <ImagePick label="Cover image" current={community?.cover_url} file={cover} onPick={pick(setCover)} />
          <ImagePick label="Profile image" current={community?.avatar_url} file={avatar} onPick={pick(setAvatar)} />
        </div>
        {error && (
          <p role="alert" className="text-sm text-rose-500">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Create community'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
