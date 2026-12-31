import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, RotateCcw, Lock, PartyPopper, Volume2, MessageSquare, Settings as SettingsIcon, ShieldOff } from 'lucide-react';
import { isNewYearEvent, nyThemeWanted, setNyTheme } from '../lib/newYear.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import { Input, Select } from '../components/ui/Input.jsx';
import LanguagePicker from '../components/common/LanguagePicker.jsx';
import LoadState from '../components/common/LoadState.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { friendlyError } from '../lib/api.js';
import { fx, fxSettings } from '../lib/feedback.js';
import { NOTIFICATION_PREF_FIELDS, getPreferences, savePreferences } from '../services/notificationService.js';
import { supabase } from '../lib/supabaseClient.js';
import { deleteMyAccount, resetMyProgress } from '../services/accountService.js';
import { INTERACTION_POLICIES, MESSAGE_POLICIES, listBlocked, savePrivacy, unblockUser } from '../services/safetyService.js';

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex items-start justify-between gap-4 py-2 cursor-pointer">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs mv-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 w-5 h-5 accent-[rgb(var(--brand-1))]" />
    </label>
  );
}

function Privacy() {
  const { user, profile, setProfile } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ is_private: false, message_policy: 'everyone', interaction_policy: 'everyone', show_online: true });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (profile) setForm({ is_private: !!profile.is_private, message_policy: profile.message_policy || 'everyone', interaction_policy: profile.interaction_policy || 'everyone', show_online: profile.show_online !== false });
  }, [profile]);
  const save = async () => {
    setBusy(true);
    try {
      setProfile(await savePrivacy(user.id, form));
      toast('Privacy settings saved', 'success');
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-3" id="privacy">
      <h2 className="font-semibold flex items-center gap-2"><Lock className="w-4 h-4 text-brand-purple" /> Privacy</h2>
      <Toggle
        checked={form.is_private}
        onChange={(v) => setForm((f) => ({ ...f, is_private: v }))}
        label="Private account"
        hint="People must send a follow request. Only followers see your posts and follower lists. Your name, bio and photo stay visible."
      />
      <Toggle
        checked={form.show_online}
        onChange={(v) => setForm((f) => ({ ...f, show_online: v }))}
        label="Show when I'm online and typing"
        hint="Others see a green dot when you are online and 'typing…' in chats. If you turn this off, you also cannot see these for other people."
      />
      <Select
        label="Who can message me"
        name="message_policy"
        value={form.message_policy}
        onChange={(e) => setForm((f) => ({ ...f, message_policy: e.target.value }))}
        options={MESSAGE_POLICIES}
      />
      <Select
        label="Who can comment on and like my content"
        name="interaction_policy"
        value={form.interaction_policy}
        onChange={(e) => setForm((f) => ({ ...f, interaction_policy: e.target.value }))}
        options={INTERACTION_POLICIES}
      />
      <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save privacy settings'}</Button>
    </Card>
  );
}

function NotificationPrefs() {
  const { user } = useAuth();
  const toast = useToast();
  const state = useAsync(() => getPreferences(user.id), [user.id]);
  const [prefs, setPrefs] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (state.data) setPrefs(state.data);
  }, [state.data]);
  const save = async () => {
    setBusy(true);
    try {
      await savePreferences(user.id, prefs);
      toast('Notification preferences saved', 'success');
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-2" id="notifications">
      <h2 className="font-semibold flex items-center gap-2"><Bell className="w-4 h-4 text-brand-purple" /> Notifications</h2>
      <LoadState state={state} rows={3} skeletonClass="h-8">
        {() =>
          prefs && (
            <>
              {NOTIFICATION_PREF_FIELDS.map((f) => (
                <Toggle key={f.key} label={f.label} checked={!!prefs[f.key]} onChange={(v) => setPrefs((p) => ({ ...p, [f.key]: v }))} />
              ))}
              <p className="text-xs mv-muted">Announcements from MINDVERSE and updates to your What If questions are always delivered.</p>
              <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save preferences'}</Button>
            </>
          )
        }
      </LoadState>
    </Card>
  );
}

function Blocked() {
  const { user } = useAuth();
  const toast = useToast();
  const state = useAsync(() => listBlocked(user.id), [user.id]);
  const unblock = async (p) => {
    try {
      await unblockUser(user.id, p.id);
      toast(`@${p.username} unblocked`, 'success');
      state.reload();
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };
  return (
    <Card className="space-y-2" id="blocked">
      <h2 className="font-semibold flex items-center gap-2"><ShieldOff className="w-4 h-4 text-brand-purple" /> Blocked people</h2>
      <p className="text-xs mv-muted">Blocked people cannot follow, message or interact with you, and you will not see each other&apos;s content.</p>
      <LoadState state={state} rows={1} skeletonClass="h-12" isEmpty={(d) => d.length === 0} empty={{ title: 'You have not blocked anyone', text: 'Use the menu on a profile to block someone.' }}>
        {(rows) => (
          <ul className="space-y-1">
            {rows.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-1.5">
                <Avatar name={p.username} src={p.avatar_url} size="sm" />
                <Link to={`/u/${p.username}`} className="flex-1 text-sm font-medium truncate">@{p.username}</Link>
                <Button size="sm" variant="secondary" onClick={() => unblock(p)}>Unblock</Button>
              </li>
            ))}
          </ul>
        )}
      </LoadState>
    </Card>
  );
}

function DeleteAccount() {
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await deleteMyAccount({ email: user.email, password });
      window.location.href = '/';
    } catch (e) {
      toast(friendlyError(e), 'error');
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-3" id="delete-account">
      <h2 className="font-semibold text-red-500">Delete account</h2>
      <p className="text-sm mv-muted">
        This permanently deletes your account, profile, messages and progress. It cannot be undone.
        Your public posts and comments are removed with your account.
      </p>
      {isAdmin ? (
        <p className="text-sm mv-muted">Admin accounts must be changed to a normal user first.</p>
      ) : !open ? (
        <Button variant="secondary" onClick={() => setOpen(true)}>Delete my account</Button>
      ) : (
        <div className="space-y-3">
          <Input type="password" placeholder="Your password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Input placeholder="Type DELETE to confirm" value={word} onChange={(e) => setWord(e.target.value)} />
          <div className="flex gap-2">
            <Button variant="danger" onClick={run} disabled={busy || !password || word !== 'DELETE'}>{busy ? 'Deleting…' : 'Delete forever'}</Button>
            <Button variant="secondary" onClick={() => { setOpen(false); setPassword(''); setWord(''); }} disabled={busy}>Cancel</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function SoundAndVibration() {
  const [sound, setSound] = useState(fxSettings.sound());
  const [haptic, setHaptic] = useState(fxSettings.haptic());
  return (
    <Card className="space-y-1" id="effects">
      <h2 className="font-semibold flex items-center gap-2"><Volume2 className="w-4 h-4 text-brand-purple" /> Sound and vibration</h2>
      <Toggle
        checked={sound}
        onChange={(v) => { setSound(v); fxSettings.setSound(v); if (v) fx.correct(); }}
        label="Sound effects"
        hint="Short sounds for right and wrong answers, level ups and taps. Saved on this phone."
      />
      <Toggle
        checked={haptic}
        onChange={(v) => { setHaptic(v); fxSettings.setHaptic(v); if (v) fx.tap(); }}
        label="Vibration"
        hint="A small buzz on answers and taps. Not every phone or browser supports it."
      />
    </Card>
  );
}

function NewYearThemeCard() {
  const [on, setOn] = useState(nyThemeWanted());
  if (!isNewYearEvent()) return null;
  return (
    <Card className="space-y-1" id="newyear-theme">
      <h2 className="font-semibold flex items-center gap-2"><PartyPopper className="w-4 h-4 text-brand-purple" /> New Year theme</h2>
      <Toggle
        checked={on}
        onChange={(v) => { setOn(v); setNyTheme(v); }}
        label="Festive purple and gold colours"
        hint="A limited-time New Year 2027 look. It goes away by itself on 7 January."
      />
    </Card>
  );
}

function ResetSettings() {
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const run = () => {
    ['mv-theme', 'mv_lang', 'mv_fx_sound', 'mv_fx_haptic', 'mv_feed_tab', 'mv_sugg_hidden', 'mv_ny_theme', 'mv_tour_done', 'mv_splash_seen'].forEach((k) => {
      try { localStorage.removeItem(k); } catch { /* ignore */ }
    });
    toast('Settings reset. Reloading…', 'success');
    setTimeout(() => window.location.reload(), 700);
  };
  return (
    <Card className="space-y-3" id="reset">
      <h2 className="font-semibold flex items-center gap-2"><RotateCcw className="w-4 h-4 text-brand-purple" /> Reset</h2>
      <p className="text-sm mv-muted">Put this phone's app settings back to normal: theme, language, sound and vibration, feed tab, hidden suggestions and the welcome tour. You stay logged in, and your account, posts and privacy settings are not changed.</p>
      {!confirm ? (
        <Button variant="secondary" icon={RotateCcw} onClick={() => setConfirm(true)}>Reset app settings</Button>
      ) : (
        <div className="flex gap-2">
          <Button onClick={run}>Yes, reset</Button>
          <Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button>
        </div>
      )}
    </Card>
  );
}

function ResetProgress() {
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const { error: authErr } = await supabase.auth.signInWithPassword({ email: user.email, password });
      if (authErr) throw new Error('Wrong password.');
      await resetMyProgress();
      toast('Progress reset. Starting fresh…', 'success');
      setTimeout(() => { window.location.href = '/'; }, 800);
    } catch (e) {
      toast(friendlyError(e), 'error');
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-3" id="reset-progress">
      <h2 className="font-semibold flex items-center gap-2"><RotateCcw className="w-4 h-4 text-brand-purple" /> Reset progress</h2>
      <p className="text-sm mv-muted">
        Start again from Level 1. This clears your XP, level, badges, streak, quiz scores, solved mysteries, Today Challenge votes and all your posts. Your posts and polls are deleted too. Your comments on other posts, followers and messages stay. You can do this once every 30 days and it cannot be undone.
      </p>
      {!open ? (
        <Button variant="secondary" onClick={() => setOpen(true)}>Reset my progress</Button>
      ) : (
        <div className="space-y-3">
          <Input type="password" placeholder="Your password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Input placeholder="Type RESET to confirm" value={word} onChange={(e) => setWord(e.target.value)} />
          <div className="flex gap-2">
            <Button variant="danger" onClick={run} disabled={busy || !password || word !== 'RESET'}>{busy ? 'Resetting…' : 'Reset forever'}</Button>
            <Button variant="secondary" onClick={() => { setOpen(false); setPassword(''); setWord(''); }} disabled={busy}>Cancel</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

export default function Settings() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
  }, [hash]);
  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader icon={SettingsIcon} title="Privacy & safety" subtitle="Control who can find you, message you and interact with your content." />
      <NewYearThemeCard />
      <Card className="space-y-2" id="language">
        <h2 className="font-display font-semibold">Language</h2>
        <p className="text-sm mv-muted">Choose the language for the whole app. Your choice is remembered on this phone.</p>
        <LanguagePicker />
      </Card>
      <Privacy />
      <SoundAndVibration />
      <NotificationPrefs />
      <Blocked />
      <ResetSettings />
      <ResetProgress />
      <DeleteAccount />
      <Card className="flex items-center gap-3 text-sm">
        <MessageSquare className="w-4 h-4 text-brand-purple shrink-0" />
        <span>
          Read the <Link to="/guidelines" className="text-brand-purple font-medium">community guidelines</Link> to see what is allowed and how reports are handled. Also see our <Link to="/privacy" className="text-brand-purple font-medium">Privacy Policy</Link> and <Link to="/terms" className="text-brand-purple font-medium">Terms</Link>.
        </span>
      </Card>
    </div>
  );
}
