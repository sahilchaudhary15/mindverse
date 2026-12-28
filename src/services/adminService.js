import { supabase } from '../lib/supabaseClient.js';
import { AppError, unwrap } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';

const QUESTION_SELECT = '*, author:profiles!what_if_questions_author_id_fkey(id, username)';

export const listQuestions = (status) => {
  let q = supabase.from('what_if_questions').select(QUESTION_SELECT).order('created_at', { ascending: false }).limit(100);
  if (status) q = q.eq('status', status);
  return unwrap(q);
};

export const setQuestionStatus = (id, status, reviewNote = null) =>
  unwrap(
    supabase
      .from('what_if_questions')
      .update({ status, review_note: reviewNote ? sanitize(reviewNote, 1000) : null })
      .eq('id', id)
  );

/** Links a question to an existing scenario and publishes it as an Official Discovery (server-side, admin only). */
export const publishOfficial = (questionId, scenarioId) =>
  unwrap(supabase.rpc('admin_publish_question', { p_question: questionId, p_scenario: scenarioId }));

export const listScenariosAdmin = () =>
  unwrap(
    supabase
      .from('what_if_scenarios')
      .select('id, slug, title, category, status, source_kind, featured, content_type, source_question_id')
      .order('created_at', { ascending: false })
      .limit(200)
  );

const slugify = (t) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);

/**
 * Creates a draft scenario with its top-level exploration paths.
 * Nothing is public until an admin publishes it.
 */
export async function createScenario(adminId, input) {
  const title = sanitize(input.title, 200);
  if (title.length < 5) throw new AppError('Title must be at least 5 characters.');
  const slug = slugify(title);
  if (slug.length < 3) throw new AppError('Title needs letters or numbers.');
  const facts = (input.facts || []).map((f) => sanitize(f, 400)).filter(Boolean);
  const scenario = await unwrap(
    supabase
      .from('what_if_scenarios')
      .insert({
        slug,
        title,
        category: input.category,
        intro: sanitize(input.intro, 3000),
        background: sanitize(input.background, 6000),
        scientific_explanation: sanitize(input.explanation, 10000),
        facts,
        content_type: input.content_type || 'hypothesis',
        source_kind: input.source_kind || 'curated',
        author_id: adminId,
        status: 'draft',
      })
      .select()
      .single()
  );
  const paths = (input.paths || []).filter((p) => sanitize(p.choice_label, 200).length >= 2);
  if (paths.length) {
    const rows = paths.map((p, i) => ({
      scenario_id: scenario.id,
      choice_label: sanitize(p.choice_label, 200),
      outcome: sanitize(p.outcome, 4000),
      detail: sanitize(p.detail, 8000),
      consequences: (p.consequences || []).map((c) => sanitize(c, 300)).filter(Boolean),
      plausibility: p.plausibility || 'hypothesis',
      is_unexpected: !!p.is_unexpected,
      sort_order: i,
    }));
    const { error } = await supabase.from('scenario_branches').insert(rows);
    if (error) {
      await supabase.from('what_if_scenarios').delete().eq('id', scenario.id);
      throw error;
    }
  }
  return scenario;
}

export const setScenarioStatus = (id, status) =>
  unwrap(
    supabase
      .from('what_if_scenarios')
      .update({ status, ...(status === 'published' ? { published_at: new Date().toISOString() } : {}) })
      .eq('id', id)
  );

export const setScenarioFeatured = (id, featured) =>
  unwrap(supabase.from('what_if_scenarios').update({ featured }).eq('id', id));

export const deleteScenario = (id) => unwrap(supabase.from('what_if_scenarios').delete().eq('id', id));

// ---------------------------------------------------------------- mysteries
export const listPendingMysteries = () =>
  unwrap(
    supabase
      .from('mysteries')
      .select('id, title, story, difficulty, category, status, author:profiles!mysteries_author_id_fkey(username)')
      .in('status', ['pending', 'published', 'rejected'])
      .order('created_at', { ascending: false })
      .limit(100)
  );

export const setMysteryStatus = (id, status) => unwrap(supabase.from('mysteries').update({ status }).eq('id', id));

// -------------------------------------------------------------- discoveries
export const listDiscoveriesAdmin = () =>
  unwrap(
    supabase.from('discoveries').select('id, slug, title, category, status, featured').order('created_at', { ascending: false }).limit(200)
  );

export async function createDiscovery(adminId, input) {
  const title = sanitize(input.title, 200);
  const summary = sanitize(input.summary, 400);
  if (title.length < 5) throw new AppError('Title must be at least 5 characters.');
  if (summary.length < 10) throw new AppError('Summary must be at least 10 characters.');
  const slug = slugify(title);
  return unwrap(
    supabase
      .from('discoveries')
      .insert({
        slug,
        title,
        summary,
        body: sanitize(input.body, 8000),
        category: input.category,
        source_note: sanitize(input.source_note, 300) || null,
        tags: (input.tags || []).map((t) => sanitize(t, 30)).filter(Boolean).slice(0, 8),
        featured: !!input.featured,
        author_id: adminId,
        status: input.publish ? 'published' : 'draft',
        published_at: input.publish ? new Date().toISOString() : null,
      })
      .select()
      .single()
  );
}

export const setDiscoveryStatus = (id, status) =>
  unwrap(
    supabase
      .from('discoveries')
      .update({ status, ...(status === 'published' ? { published_at: new Date().toISOString() } : {}) })
      .eq('id', id)
  );

export const setDiscoveryFeatured = (id, featured) => unwrap(supabase.from('discoveries').update({ featured }).eq('id', id));

// ------------------------------------------------------------------ overview
export const getStats = () => unwrap(supabase.rpc('admin_stats'));

// -------------------------------------------------------------------- users
export const searchUsers = (q = '') => unwrap(supabase.rpc('admin_search_users', { p_query: q, p_limit: 40 }));
export const setSuspension = (userId, suspended, reason) =>
  unwrap(supabase.rpc('admin_set_suspension', { p_user: userId, p_suspended: suspended, p_reason: sanitize(reason, 500) }));
export const setRole = (userId, role) => unwrap(supabase.rpc('admin_set_role', { p_user: userId, p_role: role }));

// ------------------------------------------------------------------ content
const POST_SELECT = '*, author:profiles!posts_author_id_fkey(id, username)';
export const listPostsAdmin = ({ hidden = false, q = '' } = {}) => {
  let query = supabase.from('posts').select(POST_SELECT).eq('is_hidden', hidden).order('created_at', { ascending: false }).limit(60);
  const term = sanitize(q, 60).replace(/[,()"%_\\]/g, ' ').trim();
  if (term) query = query.ilike('title', `%${term}%`);
  return unwrap(query);
};
export const moderateContent = (type, id, action, reason, reportId = null) =>
  unwrap(supabase.rpc('moderate_content', { p_type: type, p_id: id, p_action: action, p_reason: sanitize(reason, 500), p_report: reportId }));

// ------------------------------------------------------------------ reports
export const REPORT_TYPES = [
  { id: '', label: 'All' },
  { id: 'post', label: 'Posts' },
  { id: 'comment', label: 'Comments' },
  { id: 'profile', label: 'Users' },
  { id: 'community', label: 'Communities' },
  { id: 'message', label: 'Messages' },
];

export const listReports = (status = 'open', targetType = '') => {
  let q = supabase
    .from('reports')
    .select('*, reporter:profiles!reports_reporter_id_fkey(username)')
    .order('created_at', { ascending: false })
    .limit(100);
  q = status === 'open' ? q.in('status', ['open', 'reviewing']) : q.eq('status', status);
  if (targetType) q = q.eq('target_type', targetType);
  return unwrap(q);
};

/** Fetches a short preview of what was reported so a moderator can judge it. */
export async function getReportTarget(report) {
  const { target_type: t, target_id: id } = report;
  if (t === 'post') return unwrap(supabase.from('posts').select('id, title, body, is_hidden, author:profiles!posts_author_id_fkey(id, username)').eq('id', id).maybeSingle());
  if (t === 'comment') return unwrap(supabase.from('comments').select('id, body, is_hidden, author:profiles!comments_author_id_fkey(id, username)').eq('id', id).maybeSingle());
  if (t === 'profile') return unwrap(supabase.from('profiles').select('id, username, bio, is_banned').eq('id', id).maybeSingle());
  if (t === 'community') return unwrap(supabase.from('communities').select('id, slug, name, description, status').eq('id', id).maybeSingle());
  if (t === 'message') return unwrap(supabase.from('messages').select('id, body, sender_id').eq('id', id).maybeSingle());
  return null;
}

export const resolveReport = (id, status, note) =>
  unwrap(supabase.rpc('resolve_report', { p_report: id, p_status: status, p_note: sanitize(note, 500) }));

// ------------------------------------------------------------ announcements
export const listAnnouncementsAdmin = () =>
  unwrap(supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(50));
export const createAnnouncement = ({ title, body, level, publish }) =>
  unwrap(
    supabase
      .from('announcements')
      .insert({ title: sanitize(title, 120), body: sanitize(body, 2000), level, status: publish ? 'active' : 'draft' })
  );
export const setAnnouncementStatus = (id, status) => unwrap(supabase.from('announcements').update({ status }).eq('id', id));
export const deleteAnnouncement = (id) => unwrap(supabase.from('announcements').delete().eq('id', id));

// -------------------------------------------------------------------- logs
export const listAuditLog = () =>
  unwrap(supabase.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(100));
export const listModerationLog = () =>
  unwrap(supabase.from('moderation_actions').select('*').order('created_at', { ascending: false }).limit(100));

// ------------------------------------------------------------------ quizzes
export const listQuizzesAdmin = () =>
  unwrap(supabase.from('quizzes').select('id, title, kind, difficulty, xp_reward, status, daily_date').order('created_at', { ascending: false }).limit(100));

export const setQuizStatus = (id, status) => unwrap(supabase.from('quizzes').update({ status }).eq('id', id));
export const deleteQuiz = (id) => unwrap(supabase.from('quizzes').delete().eq('id', id));

/** questions: [{ prompt, options: string[], correct: number, explanation }]. Created as a draft. */
export async function createQuiz(adminId, { title, kind, difficulty, xp, questions }) {
  const t = sanitize(title, 150);
  if (t.length < 3) throw new AppError('Quiz title must be at least 3 characters.');
  if (!questions.length) throw new AppError('Add at least one question.');
  for (const [i, q] of questions.entries()) {
    const opts = q.options.map((o) => sanitize(o, 200)).filter(Boolean);
    if (sanitize(q.prompt, 500).length < 3) throw new AppError(`Question ${i + 1} needs a prompt.`);
    if (opts.length < 2) throw new AppError(`Question ${i + 1} needs at least 2 options.`);
    if (q.correct < 0 || q.correct >= q.options.length || !sanitize(q.options[q.correct], 200)) {
      throw new AppError(`Question ${i + 1} needs a valid correct answer.`);
    }
  }
  const quiz = await unwrap(
    supabase.from('quizzes').insert({ title: t, kind, difficulty, xp_reward: Number(xp) || 20, status: 'draft', created_by: adminId }).select('id').single()
  );
  try {
    for (const [i, q] of questions.entries()) {
      const raw = q.options.map((o) => sanitize(o, 200));
      const opts = raw.filter(Boolean);
      const correct = opts.indexOf(raw[q.correct]);
      const row = await unwrap(
        supabase.from('quiz_questions').insert({ quiz_id: quiz.id, prompt: sanitize(q.prompt, 500), options: opts, sort_order: i }).select('id').single()
      );
      await unwrap(supabase.from('quiz_question_keys').insert({ question_id: row.id, correct_index: correct, explanation: sanitize(q.explanation, 1000) }));
    }
  } catch (err) {
    await supabase.from('quizzes').delete().eq('id', quiz.id);
    throw err;
  }
  return quiz;
}

/** Clears every player's old scores for a quiz (used after its questions change). */
export const resetQuizAttempts = (quizId) => unwrap(supabase.rpc('reset_quiz_attempts', { p_quiz: quizId }));

/** Everything needed to edit a quiz's questions: [{ id, prompt, options, correct, explanation }]. */
export async function getQuizForEdit(quizId) {
  const qs = await unwrap(supabase.from('quiz_questions').select('id, prompt, options, sort_order').eq('quiz_id', quizId).order('sort_order'));
  const keys = qs.length ? await unwrap(supabase.from('quiz_question_keys').select('question_id, correct_index, explanation').in('question_id', qs.map((q) => q.id))) : [];
  const byQ = new Map(keys.map((k) => [k.question_id, k]));
  return qs.map((q) => ({
    id: q.id,
    prompt: q.prompt,
    options: [...q.options, '', '', '', ''].slice(0, Math.max(4, q.options.length)),
    correct: byQ.get(q.id)?.correct_index ?? 0,
    explanation: byQ.get(q.id)?.explanation || '',
  }));
}

/**
 * Saves edited questions. The quiz title, type, difficulty and XP are not touched.
 * Existing questions are updated in place (so past attempts stay valid), new ones are added, removed ones are deleted.
 */
export async function updateQuizQuestions(quizId, questions) {
  if (!questions.length) throw new AppError('A quiz needs at least one question.');
  for (const [i, q] of questions.entries()) {
    const opts = q.options.map((o) => sanitize(o, 200)).filter(Boolean);
    if (sanitize(q.prompt, 500).length < 3) throw new AppError(`Question ${i + 1} needs a prompt.`);
    if (opts.length < 2) throw new AppError(`Question ${i + 1} needs at least 2 options.`);
    if (q.correct < 0 || q.correct >= q.options.length || !sanitize(q.options[q.correct], 200)) {
      throw new AppError(`Question ${i + 1} needs a valid correct answer.`);
    }
  }
  const existing = await unwrap(supabase.from('quiz_questions').select('id').eq('quiz_id', quizId));
  const keep = new Set(questions.filter((q) => q.id).map((q) => q.id));
  const removed = existing.map((e) => e.id).filter((id) => !keep.has(id));
  for (const [i, q] of questions.entries()) {
    const raw = q.options.map((o) => sanitize(o, 200));
    const opts = raw.filter(Boolean);
    const correct = opts.indexOf(raw[q.correct]);
    const fields = { prompt: sanitize(q.prompt, 500), options: opts, sort_order: i };
    let id = q.id;
    if (id) {
      await unwrap(supabase.from('quiz_questions').update(fields).eq('id', id).eq('quiz_id', quizId));
    } else {
      const row = await unwrap(supabase.from('quiz_questions').insert({ quiz_id: quizId, ...fields }).select('id').single());
      id = row.id;
    }
    await unwrap(supabase.from('quiz_question_keys').upsert({ question_id: id, correct_index: correct, explanation: sanitize(q.explanation, 1000) }));
  }
  if (removed.length) await unwrap(supabase.from('quiz_questions').delete().in('id', removed));
}

// ---------------------------------------------------------- mystery editing
export async function getMysteryForEdit(id) {
  const m = await unwrap(supabase.from('mysteries').select('id, title, story').eq('id', id).maybeSingle());
  if (!m) throw new AppError('Mystery not found.');
  const hints = await unwrap(supabase.from('mystery_hints').select('idx, body').eq('mystery_id', id).order('idx'));
  const sol = await unwrap(supabase.from('mystery_solutions').select('answer, explanation').eq('mystery_id', id).maybeSingle());
  return { title: m.title, story: m.story, hints: hints.map((h) => h.body), answer: sol?.answer || '', explanation: sol?.explanation || '' };
}

/** Saves story, hints and answer. Title, category and difficulty are left as they are. */
export async function updateMystery(id, { story, hints, answer, explanation }) {
  const s = sanitize(story, 5000);
  if (s.length < 20) throw new AppError('The story needs at least 20 characters.');
  const a = sanitize(answer, 300);
  if (!a) throw new AppError('Add the answer.');
  const hs = hints.map((h) => sanitize(h, 500)).filter(Boolean);
  await unwrap(supabase.from('mysteries').update({ story: s }).eq('id', id));
  await unwrap(supabase.from('mystery_solutions').upsert({ mystery_id: id, answer: a, explanation: sanitize(explanation, 4000) }));
  for (const [i, body] of hs.entries()) {
    await unwrap(supabase.from('mystery_hints').upsert({ mystery_id: id, idx: i, body }));
  }
  await unwrap(supabase.from('mystery_hints').delete().eq('mystery_id', id).gte('idx', hs.length));
}
