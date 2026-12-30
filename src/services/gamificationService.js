import { supabase } from '../lib/supabaseClient.js';
import { unwrap } from '../lib/api.js';

export const ACHIEVEMENT_CATEGORIES = [
  { id: 'explorer', label: 'Explorer' },
  { id: 'thinker', label: 'Thinker' },
  { id: 'problem_solver', label: 'Problem Solver' },
  { id: 'curious_mind', label: 'Curious Mind' },
  { id: 'creator', label: 'Creator' },
  { id: 'dedicated', label: 'Dedicated' },
];

export const dailyMissions = () => unwrap(supabase.rpc('daily_missions'));

/** XP is granted by the server; the number returned is only for the toast. */
export const claimMission = (slug) => unwrap(supabase.rpc('claim_mission', { p_slug: slug }));

/** Ranked board: scope is weekly, all, creators or thinkers. Falls back to the old board until the new SQL is run. */
export async function leaderboardV2(scope = 'weekly', limit = 20) {
  const { data, error } = await supabase.rpc('leaderboard_v2', { p_scope: scope, p_limit: limit });
  if (!error) return data || [];
  if (scope !== 'weekly' && scope !== 'all') return [];
  const rows = await leaderboard(scope, limit);
  return rows.map((r) => ({ ...r, score: r.xp, badges: 0 }));
}

/** My own rank, score and the score of the person just above me (null when I have no score yet). */
export async function myLeaderboardRank(scope) {
  const { data, error } = await supabase.rpc('leaderboard_me', { p_scope: scope });
  if (error) return null;
  return data?.[0] || null;
}

export const leaderboard = (scope = 'weekly', limit = 20) =>
  unwrap(supabase.rpc('leaderboard', { p_scope: scope, p_limit: limit }));

export const listXpEvents = (userId, limit = 30) =>
  unwrap(
    supabase
      .from('xp_events')
      .select('id, amount, reason, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit)
  );

/** All achievements merged with the user's earned dates and current progress. */
export async function listAchievementProgress(userId) {
  const [all, earned, counts] = await Promise.all([
    unwrap(
      supabase
        .from('achievements')
        .select('id, slug, name, description, icon, xp_reward, category, metric, threshold')
        .order('category')
        .order('threshold')
    ),
    unwrap(supabase.from('user_achievements').select('achievement_id, earned_at').eq('user_id', userId)),
    fetchMetricCounts(userId),
  ]);
  const when = new Map(earned.map((e) => [e.achievement_id, e.earned_at]));
  return all.map((a) => ({
    ...a,
    earnedAt: when.get(a.id) || null,
    progress: Math.min(a.threshold || 0, counts[a.metric] ?? 0),
  }));
}

// Display-only progress that mirrors the server's metric_value(); the server decides what is earned.
async function fetchMetricCounts(uid) {
  const count = async (query) => (await query).count ?? 0;
  const head = (table, col) => supabase.from(table).select('*', { count: 'exact', head: true }).eq(col, uid);
  const [attempts, solved, posts, questions, theories, paths, comments, bookmarks, saved] = await Promise.all([
    unwrap(supabase.from('quiz_attempts').select('quiz_id, score, total, timed_out').eq('user_id', uid)),
    count(head('mystery_progress', 'user_id').not('solved_at', 'is', null)),
    count(head('posts', 'author_id')),
    count(head('what_if_questions', 'author_id')),
    count(head('community_theories', 'author_id')),
    count(head('scenario_visits', 'user_id')),
    count(head('comments', 'author_id')),
    count(head('bookmarks', 'user_id')),
    count(head('saved_posts', 'user_id')),
  ]);
  let streak = 0;
  try { streak = Number(await unwrap(supabase.rpc('my_metric', { p_metric: 'streak_days' }))) || 0; } catch { /* needs the new SQL */ }
  return {
    streak_days: streak,
    quizzes_completed: new Set(attempts.map((r) => r.quiz_id)).size,
    perfect_quizzes: new Set(attempts.filter((r) => r.score === r.total && !r.timed_out).map((r) => r.quiz_id)).size,
    mysteries_solved: solved,
    posts_created: posts,
    questions_submitted: questions,
    theories_submitted: theories,
    paths_explored: paths,
    comments_written: comments,
    bookmarks: bookmarks + saved,
  };
}
