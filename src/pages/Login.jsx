import { randomUsername } from '../lib/randomName.js';
import { Shuffle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import AuthLayout from '../components/layout/AuthLayout.jsx';
import Button from '../components/ui/Button.jsx';
import { Input } from '../components/ui/Input.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { friendlyError } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';
import { MIN_PASSWORD, USERNAME_RE, resendVerification } from '../services/authService.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// People without an email can use just a username. Behind the scenes it becomes a private made-up address.
const nameEmail = (u) => `${String(u).trim().toLowerCase()}@mindverse.user`;

export default function Login({ mode = 'login' }) {
  const isSignup = mode === 'signup';
  const { isAuthed, loading, signIn, signUp } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const from = useLocation().state?.from || '/';

  const [agree, setAgree] = useState(false);
  const [form, setForm] = useState(() => ({ email: '', username: mode === 'signup' ? randomUsername() : '', password: '' }));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingEmail, setPendingEmail] = useState('');
  const [unverified, setUnverified] = useState(false);
  const [useName, setUseName] = useState(false);

  // Moving from /login to /signup keeps this component, so fill in a suggested name then.
  useEffect(() => {
    if (isSignup) setForm((f) => (f.username ? f : { ...f, username: randomUsername() }));
  }, [isSignup]);

  if (!loading && isAuthed) return <Navigate to={from} replace />;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const validate = () => {
    const err = {};
    if (!useName && !EMAIL_RE.test(sanitize(form.email, 254))) err.email = 'Enter a valid email address.';
    if (useName && !isSignup && !USERNAME_RE.test(form.username.trim())) err.username = '3 to 20 letters, numbers or underscores.';
    if (form.password.length < MIN_PASSWORD) err.password = `Use at least ${MIN_PASSWORD} characters.`;
    if (isSignup && !USERNAME_RE.test(form.username)) err.username = '3 to 20 letters, numbers or underscores.';
    if (isSignup && !agree) err.agree = 'Please accept the Terms and Privacy Policy to continue.';
    setErrors(err);
    return Object.keys(err).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    setUnverified(false);
    if (!validate()) return;
    const email = useName ? nameEmail(form.username) : sanitize(form.email, 254).toLowerCase();
    setBusy(true);
    try {
      if (isSignup) {
        const { needsVerification } = await signUp({ email, password: form.password, username: form.username });
        if (needsVerification && useName) {
          throw new Error('Username signup is not switched on yet. Please sign up with an email.');
        }
        if (needsVerification) {
          setPendingEmail(email);
        } else {
          toast('Welcome to MINDVERSE', 'success');
          navigate(from, { replace: true });
        }
      } else {
        await signIn({ email, password: form.password });
        toast('Signed in', 'success');
        navigate(from, { replace: true });
      }
    } catch (err) {
      setFormError(friendlyError(err));
      if (/email not confirmed/i.test(err?.message || '')) setUnverified(true);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      await resendVerification(sanitize(form.email, 254).toLowerCase());
      toast('Verification email sent', 'success');
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };

  if (pendingEmail) {
    return (
      <AuthLayout line1="Check your" line2="inbox!">
        <div className="text-center">
          <MailCheck className="w-10 h-10 mx-auto mb-3 text-brand-purple" />
          <h1 className="text-xl font-bold mb-2">Verify your email</h1>
          <p className="text-sm mv-muted mb-5">
            We sent a confirmation link to <strong className="text-[color:var(--text)]">{pendingEmail}</strong>. Open it to
            activate your account, then sign in.
          </p>
          <Button
            variant="secondary"
            className="w-full mb-2"
            onClick={async () => {
              try {
                await resendVerification(pendingEmail);
                toast('Verification email sent again', 'success');
              } catch (err) {
                toast(friendlyError(err), 'error');
              }
            }}
          >
            Resend email
          </Button>
          <Link to="/login" onClick={() => setPendingEmail('')} className="text-sm text-brand-purple font-medium">
            Back to sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout line1="Hey," line2={isSignup ? 'join the fun!' : 'welcome back!'}>
      <div>
        <h1 className="text-xl font-bold mb-1">{isSignup ? 'Create your account' : 'Log in'}</h1>
        <p className="text-sm mv-muted mb-5">
          {isSignup ? 'Join the community of curious minds.' : 'Sign in to continue exploring.'}
        </p>
        <div className="flex gap-2 mb-4" role="tablist" aria-label="Sign in method">
          <button type="button" role="tab" aria-selected={!useName} onClick={() => { setUseName(false); setFormError(''); }} className={`flex-1 rounded-full px-3 py-2 text-sm font-bold border ${!useName ? 'bg-brand-purple text-white border-brand-purple' : 'mv-surface mv-muted'}`}>With email</button>
          <button type="button" role="tab" aria-selected={useName} onClick={() => { setUseName(true); setFormError(''); }} className={`flex-1 rounded-full px-3 py-2 text-sm font-bold border ${useName ? 'bg-brand-purple text-white border-brand-purple' : 'mv-surface mv-muted'}`}>With username only</button>
        </div>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {!isSignup && useName && (
            <Input label="Username" name="username" value={form.username} onChange={set('username')} error={errors.username} autoComplete="username" maxLength={20} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          )}
          {isSignup && (
            <div>
              <Input label="Username" name="username" value={form.username} onChange={set('username')} error={errors.username} autoComplete="off" maxLength={20} />
              <div className="flex items-start justify-between gap-3 mt-1.5">
                <p className="text-xs mv-muted">Use a made-up name to stay private. Your email is never shown to others. You can change it later.</p>
                <button type="button" onClick={() => setForm((f) => ({ ...f, username: randomUsername() }))} className="text-xs text-brand-purple font-medium shrink-0 inline-flex items-center gap-1">
                  <Shuffle className="w-3.5 h-3.5" /> Shuffle
                </button>
              </div>
            </div>
          )}
          {!useName && <Input label="Email" name="email" type="email" value={form.email} onChange={set('email')} error={errors.email} autoComplete="email" />}
          {isSignup && !useName && (
            <p className="text-xs mv-muted -mt-2">We only send a verification link to this email. Use any email you can open.</p>
          )}
          <Input label="Password" name="password" type="password" value={form.password} onChange={set('password')} error={errors.password} autoComplete={isSignup ? 'new-password' : 'current-password'} />
          {isSignup && useName && (
            <div className="rounded-2xl border border-amber-400/60 bg-amber-400/10 px-3 py-2.5 text-xs -mt-2">
              <p className="font-bold">No email means no password recovery</p>
              <p className="mv-muted mt-0.5">If you forget this password, the account cannot be opened again. Write it down somewhere safe.</p>
            </div>
          )}
          {isSignup && !useName && (
            <div className="rounded-2xl border border-brand-purple/40 bg-brand-purple/10 px-3 py-2.5 text-xs -mt-2">
              <p className="font-bold">This is NOT your Gmail password</p>
              <p className="mv-muted mt-0.5">Make up a new password just for MINDVERSE and remember it. Never type your email's own password here.</p>
            </div>
          )}
          {!isSignup && !useName && (
            <div className="text-right -mt-2">
              <Link to="/forgot-password" className="text-sm text-brand-blue font-bold">
                Forgot password?
              </Link>
            </div>
          )}
          {formError && (
            <p role="alert" className="text-sm text-rose-500">
              {formError}{' '}
              {unverified && (
                <button type="button" onClick={resend} className="underline font-medium">
                  Resend email
                </button>
              )}
            </p>
          )}
          {isSignup && (
            <div>
              <label className="flex items-start gap-2 text-sm mv-muted">
                <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>
                  I agree to the <Link to="/terms" target="_blank" className="text-brand-purple font-medium">Terms</Link> and{' '}
                  <Link to="/privacy" target="_blank" className="text-brand-purple font-medium">Privacy Policy</Link>.
                </span>
              </label>
              {errors.agree && <p className="text-xs text-red-500 mt-1">{errors.agree}</p>}
            </div>
          )}
          <Button type="submit" className="w-full" size="lg" disabled={busy}>
            {busy ? 'Please wait…' : isSignup ? 'Create account' : 'Let me in'}
          </Button>
        </form>
        <p className="text-sm mv-muted text-center mt-4">
          {isSignup ? 'Already a member? ' : 'New here? '}
          <Link to={isSignup ? '/login' : '/signup'} className="text-brand-purple font-medium">
            {isSignup ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
