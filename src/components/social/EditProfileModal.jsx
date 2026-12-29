import { useEffect, useRef, useState } from 'react';
import { Camera, Shuffle } from 'lucide-react';
import Modal from '../ui/Modal.jsx';
import Avatar from '../ui/Avatar.jsx';
import Button from '../ui/Button.jsx';
import { Input, Select, Textarea } from '../ui/Input.jsx';
import { friendlyError } from '../../lib/api.js';
import { USERNAME_RE } from '../../services/authService.js';
import { GENDERS, getGender, saveGender, updateProfile } from '../../services/profileService.js';
import { ANIMALS, COLORS, isPreset, parsePreset, presetCode, randomPreset } from '../../lib/avatars.js';
import { randomUsername } from '../../lib/randomName.js';
import { validateImage } from '../../services/storageService.js';

export default function EditProfileModal({ open, onClose, profile, onSaved }) {
  const fileRef = useRef(null);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio || '');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [preset, setPreset] = useState(undefined);
  const [colorIdx, setColorIdx] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [gender, setGender] = useState('');
  const [showGender, setShowGender] = useState(false);
  const [genderReady, setGenderReady] = useState(false);

  const currentCode = preset || (isPreset(profile.avatar_url) ? profile.avatar_url : presetCode(0, colorIdx));

  // Reset the form each time the dialog opens.
  useEffect(() => {
    if (open) {
      setUsername(profile.username);
      setBio(profile.bio || '');
      setFile(null);
      setPreset(undefined);
      setError('');
      setGenderReady(false);
      getGender(profile.id).then((g) => { setGender(g?.gender || ''); setShowGender(!!g?.show_public); setGenderReady(true); });
      const m = /^preset:\d+-(\d+)$/.exec(profile.avatar_url || '');
      setColorIdx(m ? Number(m[1]) % COLORS.length : 0);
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
      setPreset(undefined);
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
        avatarPreset: preset,
      });
      if (genderReady) await saveGender(profile.id, gender, showGender);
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
          <Avatar name={username || '?'} src={preview || (preset === undefined ? profile.avatar_url : preset)} size="lg" />
          <div>
            <Button type="button" variant="secondary" size="sm" icon={Camera} onClick={() => fileRef.current?.click()}>
              Change photo
            </Button>
            <p className="text-xs mv-muted mt-1.5">JPG, PNG or WebP, up to 2 MB.</p>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pickFile} />
          </div>
        </div>
        <div>
          <p className="text-sm font-medium mb-2">Or pick an avatar</p>
          <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto pr-1">
            {ANIMALS.map((_, i) => {
              const code = presetCode(i, colorIdx);
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setFile(null);
                    setPreset(code);
                  }}
                  aria-label={`Avatar ${i + 1}`}
                  className={preset === code || (preset === undefined && profile.avatar_url === code) ? 'rounded-full ring-2 ring-brand-purple' : 'rounded-full'}
                >
                  <Avatar name="x" src={code} size="sm" />
                </button>
              );
            })}
          </div>
          <p className="text-xs mv-muted mt-3 mb-1.5">Background colour</p>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c, ci) => (
              <button
                key={ci}
                type="button"
                aria-label={`Colour ${ci + 1}`}
                onClick={() => {
                  setFile(null);
                  setColorIdx(ci);
                  const cur = parsePreset(currentCode);
                  const animalIdx = Math.max(0, ANIMALS.indexOf(cur.emoji));
                  setPreset(presetCode(animalIdx, ci));
                }}
                className={colorIdx === ci ? 'w-7 h-7 rounded-full ring-2 ring-brand-purple ring-offset-2' : 'w-7 h-7 rounded-full'}
                style={{ background: `linear-gradient(135deg, ${c[0]}, ${c[1]})` }}
              />
            ))}
          </div>
          <div className="flex gap-3 mt-2">
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setPreset(randomPreset());
              }}
              className="text-xs text-brand-purple font-medium inline-flex items-center gap-1"
            >
              <Shuffle className="w-3.5 h-3.5" /> Random avatar
            </button>
            {(isPreset(profile.avatar_url) || profile.avatar_url || preset || file) && (
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  setPreset(null);
                }}
                className="text-xs mv-muted"
              >
                Use default
              </button>
            )}
          </div>
        </div>
        <div>
          <Input label="Username" name="username" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={20} />
          <button type="button" onClick={() => setUsername(randomUsername())} className="mt-1.5 text-xs text-brand-purple font-medium inline-flex items-center gap-1">
            <Shuffle className="w-3.5 h-3.5" /> Random username
          </button>
        </div>
        <Textarea label="Bio" name="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} rows={3} />
        <div>
          <Select label="Gender (optional)" name="gender" value={gender} onChange={(e) => setGender(e.target.value)} options={GENDERS} />
          {gender && (
            <label className="flex items-center justify-between gap-3 mt-2 text-sm cursor-pointer">
              <span>Show on my profile<span className="block text-xs mv-muted">Off means only you can see it.</span></span>
              <input type="checkbox" role="switch" checked={showGender} onChange={(e) => setShowGender(e.target.checked)} className="w-5 h-5 accent-[rgb(var(--brand-1))]" />
            </label>
          )}
        </div>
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
