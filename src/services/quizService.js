import { supabase } from '../lib/supabaseClient.js';
import { AppError, unwrap } from '../lib/api.js';

export const QUIZ_KINDS = [
  { id: 'daily', label: 'Daily' },
  { id: 'general', label: 'General knowledge' },
  { id: 'science', label: 'Science' },
  { id: 'logic', label: 'Logic' },
  { id: 'memory', label: 'Memory' },
];

export const listQuizzes = () =>
  unwrap(
    supabase
      .from('quizzes')
      .select('id, title, kind, difficulty, xp_reward, description, time_limit_seconds, memory_prompt, memory_seconds')
      .eq('status', 'published')
      .order('kind')
      .order('title')
  );

/** Questions never include answers; those stay on the server until you submit. */
export async function getQuiz(id) {
  const quiz = await unwrap(
    supabase
      .from('quizzes')
      .select('id, title, kind, difficulty, xp_reward, description, time_limit_seconds, memory_prompt, memory_seconds')
      .eq('id', id)
      .eq('status', 'published')
      .maybeSingle()
  );
  if (!quiz) return null;
  const questions = await unwrap(
    supabase.from('quiz_questions').select('id, prompt, options, sort_order').eq('quiz_id', id).order('sort_order')
  );
  return { ...quiz, questions };
}

/** Starts the server-side timer for a quiz. Always call before showing the first question. */
export const startQuiz = (id) => unwrap(supabase.rpc('start_quiz', { p_quiz: id }));

/**
 * Instant feedback: locks the choice for this question on the server and returns whether it was right.
 * Returns null when the server function is not installed yet (older database), so the quiz still works.
 */
export async function checkAnswer(quizId, questionId, choice) {
  const { data, error } = await supabase.rpc('check_quiz_answer', { p_quiz: quizId, p_question: questionId, p_choice: choice });
  if (error) {
    if (error.code === 'PGRST202' || /check_quiz_answer/.test(error.message || '')) return null;
    throw new AppError(error.message || 'Could not check this answer.');
  }
  const r = data?.[0];
  if (!r) return null;
  return { choice: r.out_choice, correct: r.out_correct, explanation: r.out_expl || '' };
}

/** answers: one option index per question, -1 for unanswered. */
export async function submitAttempt(quizId, answers) {
  const rows = await unwrap(supabase.rpc('submit_quiz_attempt', { p_quiz: quizId, p_answers: answers }));
  const r = rows?.[0];
  if (!r) throw new AppError('Could not score this attempt.');
  return {
    score: r.score,
    total: r.total,
    xpEarned: r.xp_earned,
    correctIndexes: r.correct_indexes,
    explanations: r.explanations,
    timedOut: r.timed_out,
    timeTaken: r.time_taken,
  };
}

/** The user's past attempts per quiz: { [quizId]: { best, total, count } }. */
export async function listMyAttemptSummary(userId) {
  const rows = await unwrap(supabase.from('quiz_attempts').select('quiz_id, score, total').eq('user_id', userId));
  const out = {};
  for (const r of rows) {
    const cur = out[r.quiz_id] || { best: 0, total: r.total, count: 0 };
    cur.best = Math.max(cur.best, r.score);
    cur.total = r.total;
    cur.count += 1;
    out[r.quiz_id] = cur;
  }
  return out;
}

export const listAttemptHistory = (userId, limit = 30) =>
  unwrap(
    supabase
      .from('quiz_attempts')
      .select('id, score, total, xp_earned, completed_at, timed_out, time_taken_seconds, quiz:quizzes(id, title, kind)')
      .eq('user_id', userId)
      .order('completed_at', { ascending: false })
      .limit(limit)
  );

/** Deterministic "daily" pick that changes at UTC midnight, matching mission/XP day boundaries. */
export function pickDailyQuiz(quizzes, now = new Date()) {
  const dailies = quizzes.filter((q) => q.kind === 'daily');
  if (!dailies.length) return null;
  const day = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86400000);
  return dailies[day % dailies.length];
}
