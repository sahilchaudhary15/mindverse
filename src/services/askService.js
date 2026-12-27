import { supabase } from '../lib/supabaseClient.js';
import { AppError, unwrap } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';

const Q_SELECT = '*, author:profiles!ask_questions_author_id_fkey(id, username, avatar_url)';
const A_SELECT = '*, author:profiles!ask_answers_author_id_fkey(id, username, avatar_url)';

export async function createQuestion(userId, { title, body, category }) {
  const t = sanitize(title, 200);
  if (t.length < 10) throw new AppError('Write your question in at least 10 characters.');
  return unwrap(
    supabase.from('ask_questions').insert({ author_id: userId, title: t, body: sanitize(body, 2000) || null, category: category || 'general' }).select(Q_SELECT).single()
  );
}

export function listQuestions({ category = '', unanswered = false, limit = 10 } = {}) {
  let q = supabase.from('ask_questions').select(Q_SELECT).order('created_at', { ascending: false }).limit(limit);
  if (category) q = q.eq('category', category);
  if (unanswered) q = q.eq('answers_count', 0);
  return unwrap(q);
}

export const getQuestion = (id) => unwrap(supabase.from('ask_questions').select(Q_SELECT).eq('id', id).maybeSingle());

/** One preview answer per question: the accepted one, else the most upvoted. Returns { [questionId]: answer }. */
export async function listAnswerPreviews(questions) {
  if (!questions.length) return {};
  const ids = questions.map((q) => q.id);
  const rows = await unwrap(
    supabase.from('ask_answers').select(A_SELECT).in('question_id', ids).order('vote_count', { ascending: false }).order('created_at', { ascending: true })
  );
  const accepted = new Map(questions.map((q) => [q.id, q.accepted_answer_id]));
  const out = {};
  for (const a of rows) {
    const cur = out[a.question_id];
    if (a.id === accepted.get(a.question_id)) out[a.question_id] = a;
    else if (!cur) out[a.question_id] = a;
  }
  return out;
}

export const listAnswers = (questionId) =>
  unwrap(supabase.from('ask_answers').select(A_SELECT).eq('question_id', questionId).order('vote_count', { ascending: false }).order('created_at', { ascending: true }));

export async function myVotes(userId, answerIds) {
  if (!userId || !answerIds.length) return new Set();
  const rows = await unwrap(supabase.from('ask_votes').select('answer_id').eq('user_id', userId).in('answer_id', answerIds));
  return new Set(rows.map((r) => r.answer_id));
}

export async function createAnswer(userId, questionId, body) {
  const b = sanitize(body, 3000);
  if (b.length < 2) throw new AppError('Write your answer first.');
  return unwrap(supabase.from('ask_answers').insert({ author_id: userId, question_id: questionId, body: b }).select(A_SELECT).single());
}

export const deleteQuestion = (id) => unwrap(supabase.from('ask_questions').delete().eq('id', id));
export const deleteAnswer = (id) => unwrap(supabase.from('ask_answers').delete().eq('id', id));
export const voteAnswer = (id) => unwrap(supabase.rpc('vote_answer', { p_answer: id }));
export const acceptAnswer = (id) => unwrap(supabase.rpc('accept_answer', { p_answer: id }));
