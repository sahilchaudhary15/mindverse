import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/layout/AuthLayout.jsx';
import Button from '../components/ui/Button.jsx';
import { Input } from '../components/ui/Input.jsx';
import { FullPageLoader } from '../routes/ProtectedRoute.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { friendlyError } from '../lib/api.js';
import { MIN_PASSWORD, updatePassword } from '../services/authService.js';

export default function ResetPassword() {
  const { loading, isAuthed, isRecovery, clearRecovery } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <FullPageLoader />;

  // The page only works when opened from the emailed recovery link.
  if (!isAuthed || !isRecovery) {
    return (
      <AuthLayout line1="Almost there," line2="new password!">
        <div className="text-center">
          <h1 className="text-xl font-bold mb-2">Link invalid or expired</h1>
          <p className="text-sm mv-muted mb-4">Request a new password reset link to continue.</p>
          <Link to="/forgot-password">
            <Button className="w-full">Request a new link</Button>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (password !== confirm) return setError('Passwords do not match.');
    setError('');
    setBusy(true);
    try {
      await updatePassword(password);
      clearRecovery();
      toast('Password updated', 'success');
      navigate('/', { replace: true });
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout line1="Almost there," line2="new password!">
      <div>
        <h1 className="text-xl font-bold mb-1">Choose a new password</h1>
        <p className="text-sm mv-muted mb-5">Pick something you have not used elsewhere.</p>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Input label="New password" name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          <Input label="Confirm password" name="confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={error} autoComplete="new-password" />
          <Button type="submit" className="w-full" size="lg" disabled={busy}>
            {busy ? 'Saving…' : 'Update password'}
          </Button>
        </form>
      </div>
    </AuthLayout>
  );
}
