import { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import Modal from '../ui/Modal.jsx';
import Avatar from '../ui/Avatar.jsx';
import Button from '../ui/Button.jsx';
import { Input, Textarea } from '../ui/Input.jsx';
import { friendlyError } from '../../lib/api.js';
import { USERNAME_RE } from '../../services/authService.js';
import { updateProfile } from '../../services/profileService.js';
import { validateImage } from '../../services/storageService.js';

export default function EditProfileModal({ open, onClose, profile, onSaved }) {
  const fileRef = useRef(null);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio || '');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Reset the form each time the dialog opens.
  useEffect(() => {
    if (open) {
      setUsername(profile.username);
      setBio(profile.bio || '');
      setFile(null);
      setError('');
    }
  }, [open, profile]);

  useEffect(() => {
    if (!file) {
      setPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pickFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      validateImage(f, 'profile-images');
      setError('');
      setFile(f);
    } catch (err) {
      setError(friendlyError(err));
      e.target.value = '';
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!USERNAME_RE.test(username)) return setError('Username must be 3 to 20 letters, numbers or underscores.');
    setError('');
    setBusy(true);
    try {
      const updated = await updateProfile(profile.id, {
        username,
        bio,
        avatarFile: file,
        currentAvatarUrl: profile.avatar_url,
      });
      onSaved(updated);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Edit profile">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="flex items-center gap-4">
          <Avatar name={username || '?'} src={preview || profile.avatar_url} size="lg" />
          <div>
            <Button type="button" variant="secondary" size="sm" icon={Camera} onClick={() => fileRef.current?.click()}>
              Change photo
            </Button>
            <p className="text-xs mv-muted mt-1.5">JPG, PNG or WebP, up to 2 MB.</p>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pickFile} />
          </div>
        </div>
        <Input label="Username" name="username" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={20} />
        <Textarea label="Bio" name="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} rows={3} />
        {error && (
          <p role="alert" className="text-sm text-rose-500">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
