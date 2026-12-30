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

/** XP for past days where I was on the winning side. The server decides; the number is only for the toast. */
export async function claimChallengeWins() {
  const { data, error } = await supabase.rpc('claim_challenge_wins');
  return error ? 0 : Number(data) || 0;
}
