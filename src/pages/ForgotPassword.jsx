import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import AuthLayout from '../components/layout/AuthLayout.jsx';
import Card from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import { Input } from '../components/ui/Input.jsx';
import { friendlyError } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';
import { sendPasswordReset } from '../services/authService.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const clean = sanitize(email, 254).toLowerCase();
    if (!EMAIL_RE.test(clean)) return setError('Enter a valid email address.');
    setError('');
    setBusy(true);
    try {
      await sendPasswordReset(clean);
      setSent(true);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <Card>
        {sent ? (
          <div className="text-center">
            <MailCheck className="w-10 h-10 mx-auto mb-3 text-brand-purple" />
            <h1 className="text-xl font-bold mb-2">Check your email</h1>
            <p className="text-sm mv-muted">
              If an account exists for that address, a reset link is on its way. It expires after a short time.
            </p>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-bold mb-1">Reset your password</h1>
            <p className="text-sm mv-muted mb-5">Enter your email and we will send you a reset link.</p>
            <form onSubmit={submit} className="space-y-4" noValidate>
              <Input label="Email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} autoComplete="email" />
              <Button type="submit" className="w-full" size="lg" disabled={busy}>
                {busy ? 'Sending…' : 'Send reset link'}
              </Button>
            </form>
          </>
        )}
        <p className="text-sm text-center mt-4">
          <Link to="/login" className="text-brand-purple font-medium">
            Back to sign in
          </Link>
        </p>
      </Card>
    </AuthLayout>
  );
}
