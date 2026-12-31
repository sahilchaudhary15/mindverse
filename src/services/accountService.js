import { supabase } from '../lib/supabaseClient.js';

// Re-checks the password, then asks the database to delete the signed-in user.
export async function deleteMyAccount({ email, password }) {
  const { error: authErr } = await supabase.auth.signInWithPassword({ email, password });
  if (authErr) throw new Error('Wrong password.');
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await supabase.auth.signOut().catch(() => {});
}

// Asks the database to wipe the signed-in user's XP, level, badges and quiz/mystery progress (once per 30 days).
export async function resetMyProgress() {
  const { error } = await supabase.rpc('reset_my_progress');
  if (error) throw error;
}
