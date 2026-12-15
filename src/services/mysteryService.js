import { supabase } from '../lib/supabaseClient.js';
import { AppError, unwrap } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';

export const MYSTERY_TYPES = [
  { id: 'logical', label: 'Logical' },
  { id: 'scientific', label: 'Scientific' },
  { id: 'historical', label: 'Historical' },
  { id: 'detective', label: 'Detective' },
  { id: 'observation', label: 'Observation' },
];

export async function listMysteries({ category, difficulty } = {}) {
  let q = supabase
    .from('mysteries')
    .select('id, title, story, difficulty, category, created_at')
    .eq('status', 'published')
    .order('created_at', { ascending: false });
  if (category) q = q.eq('category', category);
  if (difficulty) q = q.eq('difficulty', difficulty);
  return unwrap(q);
}

export const getMystery = (id) =>
  unwrap(supabase.from('mysteries').select('id, title, story, difficulty, category, clues, author_id, status').eq('id', id).maybeSingle());

/** Completion status for every published mystery the user touched: { [id]: {solved, gave_up, xp} }. */
export async function listMyProgress(userId) {
  const rows = await unwrap(
    supabase.from('mystery_progress').select('mystery_id, solved_at, gave_up_at, xp_earned, attempts').eq('user_id', userId)
  );
  return Object.fromEntries(
    rows.map((r) => [r.mystery_id, { solved: !!r.solved_at, gaveUp: !!r.gave_up_at, xp: r.xp_earned, attempts: r.attempts }])
  );
}

export const getState = (id) => unwrap(supabase.rpc('mystery_state', { p_mystery: id }));

export const revealHint = (id) => unwrap(supabase.rpc('reveal_hint', { p_mystery: id }));

export async function submitAnswer(id, guess) {
  const text = sanitize(guess, 300);
  if (!text) throw new AppError('Type an answer first.');
  const rows = await unwrap(supabase.rpc('check_mystery_answer', { p_mystery: id, p_guess: text }));
  return rows[0];
}

export async function giveUp(id) {
  const rows = await unwrap(supabase.rpc('give_up_mystery', { p_mystery: id }));
  return rows[0];
}

/** A user-created mystery goes to the moderation queue (status "pending"). */
export function submitMystery({ title, story, difficulty, category, clues, hints, answer, explanation }) {
  const t = sanitize(title, 150);
  const s = sanitize(story, 5000);
  const a = sanitize(answer, 300);
  if (t.length < 5) throw new AppError('Title must be at least 5 characters.');
  if (s.length < 20) throw new AppError('The story needs at least 20 characters.');
  if (!a) throw new AppError('Provide the answer.');
  const list = (arr, n) => (arr || []).map((x) => sanitize(x, 500)).filter(Boolean).slice(0, n);
  return unwrap(
    supabase.rpc('submit_mystery', {
      p_title: t,
      p_story: s,
      p_difficulty: difficulty,
      p_category: category,
      p_clues: list(clues, 8),
      p_hints: list(hints, 5),
      p_answer: a,
      p_explanation: sanitize(explanation, 4000),
    })
  );
}
