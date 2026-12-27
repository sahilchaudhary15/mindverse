import { supabase } from '../lib/supabaseClient.js';
import { AppError, unwrap } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';

// ------------------------------------------------------------------- likes
/** Returns { [id]: { count, liked } } for the given ids of one target type. */
export async function getLikeState(type, ids) {
  const out = Object.fromEntries(ids.map((id) => [id, { count: 0, liked: false }]));
  if (!ids.length) return out;
  const rows = await unwrap(supabase.rpc('like_state', { p_type: type, p_ids: ids }));
  for (const r of rows || []) out[r.target_id] = { count: Number(r.like_count), liked: r.liked };
  return out;
}

export async function setLike(userId, type, id, like) {
  if (like) {
    const { error } = await supabase.from('likes').insert({ user_id: userId, target_type: type, target_id: id });
    if (error && error.code !== '23505') throw error; // already liked is fine
  } else {
    await unwrap(
      supabase.from('likes').delete().eq('user_id', userId).eq('target_type', type).eq('target_id', id)
    );
  }
}

// ---------------------------------------------------------------- comments
const TARGET_COLUMN = { post: 'post_id', scenario: 'scenario_id', mystery: 'mystery_id', theory: 'theory_id' };
const COMMENT_SELECT = '*, author:profiles!comments_author_id_fkey(id, username, avatar_url)';

export const listComments = (targetType, targetId) =>
  unwrap(
    supabase
      .from('comments')
      .select(COMMENT_SELECT)
      .eq(TARGET_COLUMN[targetType], targetId)
      .order('created_at', { ascending: true })
      .limit(200)
  );

export async function addComment(userId, targetType, targetId, body, parentId = null) {
  const col = TARGET_COLUMN[targetType];
  if (!col) throw new AppError('Unknown comment target.');
  const text = sanitize(body, 2000);
  if (!text) throw new AppError('Write something first.');
  return unwrap(
    supabase
      .from('comments')
      .insert({ author_id: userId, [col]: targetId, body: text, parent_id: parentId })
      .select(COMMENT_SELECT)
      .single()
  );
}

export const deleteComment = (id) => unwrap(supabase.from('comments').delete().eq('id', id));

// --------------------------------------------------------------- bookmarks
export async function getBookmarkState(type, ids) {
  if (!ids.length) return new Set();
  const rows = await unwrap(supabase.from('bookmarks').select('target_id').eq('target_type', type).in('target_id', ids));
  return new Set(rows.map((r) => r.target_id));
}

export async function setBookmark(userId, type, id, on) {
  if (on) {
    const { error } = await supabase.from('bookmarks').insert({ user_id: userId, target_type: type, target_id: id });
    if (error && error.code !== '23505') throw error;
  } else {
    await unwrap(
      supabase.from('bookmarks').delete().eq('user_id', userId).eq('target_type', type).eq('target_id', id)
    );
  }
}

export async function getPostSaved(postIds) {
  if (!postIds.length) return new Set();
  const rows = await unwrap(supabase.from('saved_posts').select('post_id').in('post_id', postIds));
  return new Set(rows.map((r) => r.post_id));
}

export async function setPostSaved(userId, postId, on) {
  if (on) {
    const { error } = await supabase.from('saved_posts').insert({ user_id: userId, post_id: postId });
    if (error && error.code !== '23505') throw error;
  } else {
    await unwrap(supabase.from('saved_posts').delete().eq('user_id', userId).eq('post_id', postId));
  }
}

/** Everything the user saved, newest first, grouped for the Saved page. */
export async function listSaved(userId) {
  const [marks, posts] = await Promise.all([
    unwrap(supabase.from('bookmarks').select('target_type, target_id, created_at').eq('user_id', userId)),
    unwrap(
      supabase
        .from('saved_posts')
        .select('created_at, post:posts(*, author:profiles!posts_author_id_fkey(id, username, avatar_url))')
        .eq('user_id', userId)
    ),
  ]);
  const ids = (t) => marks.filter((m) => m.target_type === t).map((m) => m.target_id);
  const [discoveries, scenarios, mysteries] = await Promise.all([
    ids('discovery').length
      ? unwrap(supabase.from('discoveries').select('id, slug, title, summary, category').in('id', ids('discovery')))
      : [],
    ids('scenario').length
      ? unwrap(supabase.from('what_if_scenarios').select('id, slug, title, category, intro').in('id', ids('scenario')))
      : [],
    ids('mystery').length
      ? unwrap(supabase.from('mysteries').select('id, title, difficulty, category').in('id', ids('mystery')))
      : [],
  ]);
  return {
    discoveries,
    scenarios,
    mysteries,
    posts: posts.map((r) => r.post).filter(Boolean),
  };
}

// ----------------------------------------------------------- notifications
export const listNotifications = (userId) =>
  unwrap(
    supabase
      .from('notifications')
      .select('*, actor:profiles!notifications_actor_id_fkey(id, username, avatar_url)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50)
  );

export const markAllRead = (userId) =>
  unwrap(supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null));

export const markRead = (id) =>
  unwrap(supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id));

// ------------------------------------------------------------------ reports
export async function reportContent(userId, targetType, targetId, reason, details = '') {
  const { error } = await supabase
    .from('reports')
    .insert({ reporter_id: userId, target_type: targetType, target_id: targetId, reason, details: sanitize(details, 1000) });
  if (error) {
    if (error.code === '23505') throw new AppError('You already reported this.');
    throw error;
  }
}

/** Where a notification should take the user. May need a lookup to find the slug or parent. */
export async function resolveNotificationLink(n) {
  const slugOf = async (scenarioId) => {
    const s = await unwrap(supabase.from('what_if_scenarios').select('slug').eq('id', scenarioId).maybeSingle());
    return s ? `/what-if/${s.slug}` : '/what-if';
  };
  switch (n.target_type) {
    case 'profile':
      return n.actor?.username ? `/u/${n.actor.username}` : '/';
    case 'post':
      return `/post/${n.target_id}`;
    case 'ask':
      return `/ask/${n.target_id}`;
    case 'question':
      return '/what-if';
    case 'scenario':
      return slugOf(n.target_id);
    case 'comment': {
      const c = await unwrap(
        supabase.from('comments').select('post_id, scenario_id, mystery_id, theory_id').eq('id', n.target_id).maybeSingle()
      );
      if (!c) return '/';
      if (c.post_id) return `/post/${c.post_id}`;
      if (c.mystery_id) return `/mysteries/${c.mystery_id}`;
      if (c.scenario_id) return slugOf(c.scenario_id);
      if (c.theory_id) {
        const t = await unwrap(supabase.from('community_theories').select('scenario_id').eq('id', c.theory_id).maybeSingle());
        return t ? slugOf(t.scenario_id) : '/what-if';
      }
      return '/';
    }
    default:
      return '/';
  }
}
