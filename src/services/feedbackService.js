import { supabase } from '../lib/supabaseClient.js';
import { unwrap } from '../lib/api.js';

export const FEEDBACK_KINDS = [
  { value: 'idea', label: 'Idea or suggestion' },
  { value: 'bug', label: 'Bug: something is broken' },
  { value: 'problem', label: 'Problem or confusion' },
  { value: 'compliment', label: 'Something I like' },
];

export const sendFeedback = (userId, { kind, message }) =>
  unwrap(supabase.from('feedback').insert({ user_id: userId, kind, message: message.trim() }));

export const listMyFeedback = (userId) =>
  unwrap(supabase.from('feedback').select('id, kind, message, status, created_at').eq('user_id', userId)
    .order('created_at', { ascending: false }).limit(20));

// Staff only (enforced by RLS).
export const listFeedbackAdmin = (status = 'new') => {
  let q = supabase.from('feedback').select('id, kind, message, status, created_at, profiles(username)')
    .order('created_at', { ascending: false }).limit(100);
  if (status) q = q.eq('status', status);
  return unwrap(q);
};

export const setFeedbackStatus = (id, status) => unwrap(supabase.from('feedback').update({ status }).eq('id', id));
