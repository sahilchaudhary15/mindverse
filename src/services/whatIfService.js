import { supabase } from '../lib/supabaseClient.js';
import { AppError, escapeLike, unwrap } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';
import { WHATIF_CATEGORIES } from '../lib/constants.js';

const SCENARIO_LIST_COLS =
  'id, slug, title, category, intro, content_type, source_kind, featured, published_at, related_ids';
const AUTHOR = 'author:profiles!community_theories_author_id_fkey(id, username, avatar_url)';

/** Published scenarios, optionally filtered by category and a title search. */
export async function listScenarios({ category, search, featuredOnly = false, limit = 60 } = {}) {
  let q = supabase
    .from('what_if_scenarios')
    .select(SCENARIO_LIST_COLS)
    .eq('status', 'published')
    .order('featured', { ascending: false })
    .order('published_at', { ascending: false })
    .limit(limit);
  if (category) q = q.eq('category', category);
  if (featuredOnly) q = q.eq('featured', true);
  const term = sanitize(search, 80);
  if (term) q = q.ilike('title', `%${escapeLike(term)}%`);
  return unwrap(q);
}

export const getScenario = (slug) =>
  unwrap(supabase.from('what_if_scenarios').select('*').eq('slug', slug).eq('status', 'published').maybeSingle());

export const getScenarioById = (id) =>
  unwrap(supabase.from('what_if_scenarios').select(SCENARIO_LIST_COLS).eq('id', id).maybeSingle());

export const listBranches = (scenarioId) =>
  unwrap(
    supabase
      .from('scenario_branches')
      .select('*')
      .eq('scenario_id', scenarioId)
      .order('sort_order', { ascending: true })
  );

export const listRelated = async (ids) => {
  if (!ids?.length) return [];
  return unwrap(
    supabase.from('what_if_scenarios').select(SCENARIO_LIST_COLS).in('id', ids).eq('status', 'published')
  );
};

/** Marks a path as explored (server-side, idempotent). Failures never block reading. */
export async function recordExploration(scenarioId, branchId = null) {
  const { error } = await supabase.rpc('record_exploration', { p_scenario: scenarioId, p_branch: branchId });
  return !error;
}

/** Minimal node/edge data for the Multiverse Map. Edges are related_ids in either direction. */
export async function fetchMapData() {
  const rows = await unwrap(
    supabase
      .from('what_if_scenarios')
      .select('id, slug, title, category, related_ids, content_type')
      .eq('status', 'published')
  );
  const ids = new Set(rows.map((r) => r.id));
  const seen = new Set();
  const edges = [];
  for (const r of rows) {
    for (const t of r.related_ids || []) {
      if (!ids.has(t) || t === r.id) continue;
      const key = [r.id, t].sort().join(':');
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push([r.id, t]);
    }
  }
  return { nodes: rows, edges };
}

// ---------------------------------------------------------------- questions
export async function submitQuestion(userId, { question, details, category }) {
  const q = sanitize(question, 300);
  if (q.length < 10) throw new AppError('Write your question in at least 10 characters.');
  if (!WHATIF_CATEGORIES.some((c) => c.id === category)) throw new AppError('Choose a category.');
  return unwrap(
    supabase
      .from('what_if_questions')
      .insert({ author_id: userId, question: q, details: sanitize(details, 2000), category })
      .select()
      .single()
  );
}

/** Questions the team approved (or answered), visible to everyone. Uses a function so private review notes stay private. */
export const listCommunityQuestions = (limit = 50) => unwrap(supabase.rpc('community_questions', { p_limit: limit }));

export const listMyQuestions = (userId) =>
  unwrap(
    supabase.from('what_if_questions').select('*').eq('author_id', userId).order('created_at', { ascending: false })
  );

export async function updateQuestion(id, { question, details, category }) {
  const q = sanitize(question, 300);
  if (q.length < 10) throw new AppError('Write your question in at least 10 characters.');
  return unwrap(
    supabase
      .from('what_if_questions')
      .update({ question: q, details: sanitize(details, 2000), category })
      .eq('id', id)
      .select()
      .single()
  );
}

export const deleteQuestion = (id) => unwrap(supabase.from('what_if_questions').delete().eq('id', id));

// ----------------------------------------------------------------- theories
export const listTheories = (scenarioId) =>
  unwrap(
    supabase
      .from('community_theories')
      .select(`*, ${AUTHOR}`)
      .eq('scenario_id', scenarioId)
      .order('created_at', { ascending: false })
      .limit(100)
  );

export const listTheoriesByAuthor = (authorId) =>
  unwrap(
    supabase
      .from('community_theories')
      .select(`*, ${AUTHOR}, scenario:what_if_scenarios(slug, title)`)
      .eq('author_id', authorId)
      .order('created_at', { ascending: false })
      .limit(30)
  );

export async function addTheory(userId, scenarioId, { body, content_type }) {
  const text = sanitize(body, 3000);
  if (text.length < 10) throw new AppError('A theory needs at least 10 characters.');
  if (!['hypothesis', 'fiction'].includes(content_type)) throw new AppError('Label your theory as a hypothesis or fiction.');
  return unwrap(
    supabase
      .from('community_theories')
      .insert({ author_id: userId, scenario_id: scenarioId, body: text, content_type })
      .select(`*, ${AUTHOR}`)
      .single()
  );
}

export async function updateTheory(id, { body, content_type }) {
  const text = sanitize(body, 3000);
  if (text.length < 10) throw new AppError('A theory needs at least 10 characters.');
  return unwrap(
    supabase.from('community_theories').update({ body: text, content_type }).eq('id', id).select(`*, ${AUTHOR}`).single()
  );
}

export const deleteTheory = (id) => unwrap(supabase.from('community_theories').delete().eq('id', id));

/** Build the nested decision tree from a flat branch list. */
export function buildBranchTree(branches) {
  const byParent = new Map();
  for (const b of branches) {
    const k = b.parent_branch_id || 'root';
    if (!byParent.has(k)) byParent.set(k, []);
    byParent.get(k).push(b);
  }
  const attach = (b) => ({ ...b, children: (byParent.get(b.id) || []).map(attach) });
  return (byParent.get('root') || []).map(attach);
}
