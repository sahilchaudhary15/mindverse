import { supabase } from '../lib/supabaseClient.js';
import { AppError } from '../lib/api.js';

export const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
export const MIN_PASSWORD = 8;

const origin = () => window.location.origin;

export async function isUsernameAvailable(username) {
  if (!USERNAME_RE.test(username)) return false;
  const { data, error } = await supabase.rpc('is_username_available', { name: username });
  if (error) throw error;
  return data === true;
}

export async function signUp({ email, password, username }) {
  if (!(await isUsernameAvailable(username))) {
    throw new AppError('That username is taken or invalid.');
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { username }, emailRedirectTo: `${origin()}/login` },
  });
  if (error) throw error;
  // For an already-registered email Supabase returns a user with no identities
  // instead of an error (to avoid revealing which emails exist).
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new AppError('An account with this email already exists.');
  }
  // data.session is null when email confirmation is required.
  return { needsVerification: !data.session };
}

export async function signIn({ email, password }) {
  // Phone keyboards often add a space after autocomplete or a pasted value. Clean the email, and if the
  // password fails only because of leading/trailing spaces, try it once more without them.
  const cleanEmail = String(email || '').trim().toLowerCase();
  let { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
  if (error && /invalid login credentials/i.test(error.message || '') && password !== String(password).trim()) {
    ({ error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password: String(password).trim() }));
  }
  if (error) throw error;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function resendVerification(email) {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: `${origin()}/login` },
  });
  if (error) throw error;
}

export async function sendPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin()}/reset-password`,
  });
  if (error) throw error;
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}
