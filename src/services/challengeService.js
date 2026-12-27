import { supabase } from '../lib/supabaseClient.js';
import { unwrap } from '../lib/api.js';

export async function getMyVote(userId, day) {
  const rows = await unwrap(supabase.from('challenge_votes').select('choice').eq('user_id', userId).eq('day_num', day).limit(1));
  return rows?.[0] ? rows[0].choice : null;
}

export const castVote = (userId, day, choice) =>
  unwrap(supabase.from('challenge_votes').insert({ user_id: userId, day_num: day, choice }));

/** Returns [votesForOption0, votesForOption1]. */
export async function getResults(day) {
  const rows = await unwrap(supabase.rpc('challenge_results', { p_day: day }));
  const out = [0, 0];
  (rows || []).forEach((r) => { out[r.choice] = Number(r.votes); });
  return out;
}
