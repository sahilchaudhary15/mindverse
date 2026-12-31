import { supabase } from '../lib/supabaseClient.js';
import { AppError, unwrap } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';
import { removeImage, uploadImage } from './storageService.js';

const SELECT = '*, author:profiles!posts_author_id_fkey(id, username, avatar_url)';

export async function createPost(userId, { type = 'post', title, body, category, imageFile, communityId = null, anonymous = false }) {
  const cleanTitle = sanitize(title, 150);
  if (cleanTitle.length < 3) throw new AppError('Title must be at least 3 characters.');
  const cleanBody = sanitize(body, 5000);

  let imageUrl = null;
  if (imageFile) imageUrl = await uploadImage('post-images', userId, imageFile);

  const { data, error } = await supabase
    .from('posts')
    .insert({
      author_id: userId,
      type,
      title: cleanTitle,
      body: cleanBody,
      category: category || null,
      image_url: imageUrl,
      community_id: communityId,
      is_anonymous: !!anonymous,
    })
    .select(SELECT)
    .single();
  if (error) {
    if (imageUrl) await removeImage('post-images', imageUrl);
    throw error;
  }
  return data;
}

export const listPostsByAuthor = (authorId, limit = 30, includeAnonymous = false) =>
  unwrap(
    (() => {
      let q = supabase.from('posts').select(SELECT).eq('author_id', authorId);
      if (!includeAnonymous) q = q.eq('is_anonymous', false);
      return q.order('created_at', { ascending: false }).limit(limit);
    })()
  );

export async function deletePost(post) {
  await unwrap(supabase.from('posts').delete().eq('id', post.id));
  await removeImage('post-images', post.image_url);
}

// ------------------------------------------------------------------ Phase 3
export const getPost = (id) => unwrap(supabase.from('posts').select(SELECT).eq('id', id).maybeSingle());

export const listRecentPosts = (limit = 10) =>
  unwrap(supabase.from('posts').select(SELECT).order('created_at', { ascending: false }).limit(limit));

/** Edit your own post. Type cannot change; a new image replaces the old one. */
export async function updatePost(post, { title, body, category, imageFile, removeImage: dropImage, pollOptions }) {
  const cleanTitle = sanitize(title, 150);
  if (cleanTitle.length < 3) throw new AppError('Title must be at least 3 characters.');
  const patch = { title: cleanTitle, body: sanitize(body, 5000), category: category || null };
  let newUrl = null;
  if (imageFile) {
    newUrl = await uploadImage('post-images', post.author_id, imageFile);
    patch.image_url = newUrl;
  } else if (dropImage) {
    patch.image_url = null;
  }
  if (pollOptions) patch.poll_options = pollOptions;
  const { data, error } = await supabase.from('posts').update(patch).eq('id', post.id).select(SELECT).single();
  if (error) {
    if (newUrl) await removeImage('post-images', newUrl);
    throw error;
  }
  if ((newUrl || dropImage) && post.image_url) await removeImage('post-images', post.image_url);
  return data;
}

/** Create a poll post. Options are validated again by a database trigger. */
export async function createPoll(userId, { title, body, options, category, communityId = null, anonymous = false }) {
  const cleanTitle = sanitize(title, 150);
  if (cleanTitle.length < 3) throw new AppError('Ask your poll question (at least 3 characters).');
  const opts = (options || []).map((o) => sanitize(o, 80)).filter(Boolean);
  if (opts.length < 2) throw new AppError('A poll needs at least 2 options.');
  if (opts.length > 6) throw new AppError('A poll can have at most 6 options.');
  if (new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) throw new AppError('Poll options must be different.');
  return unwrap(
    supabase
      .from('posts')
      .insert({
        author_id: userId,
        type: 'poll',
        title: cleanTitle,
        body: sanitize(body, 5000),
        category: category || null,
        poll_options: opts,
        community_id: communityId,
        is_anonymous: !!anonymous,
      })
      .select(SELECT)
      .single()
  );
}

export const getPollState = (postId) => unwrap(supabase.rpc('poll_state', { p_post: postId }));

export async function votePoll(userId, postId, optionIndex) {
  // One vote per user: replace any previous choice.
  await unwrap(supabase.from('poll_votes').delete().eq('post_id', postId).eq('user_id', userId));
  await unwrap(supabase.from('poll_votes').insert({ post_id: postId, user_id: userId, option_index: optionIndex }));
}

export const trendingPosts = (limit = 5) => unwrap(supabase.rpc('trending_posts', { p_limit: limit }));

/** Full posts for a list of ids, kept in the order given. */
export async function getPostsByIds(ids) {
  if (!ids.length) return [];
  const rows = await unwrap(supabase.from('posts').select(SELECT).in('id', ids));
  const byId = new Map(rows.map((p) => [p.id, p]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

/** Trending posts as full cards (the RPC only returns summaries). */
export async function trendingFeed(limit = 20) {
  const rows = await trendingPosts(limit);
  return getPostsByIds(rows.map((r) => r.id));
}

/** Newest posts from the people `userId` follows. */
export async function followingFeed(userId, limit = 10) {
  const follows = await unwrap(supabase.from('follows').select('following_id').eq('follower_id', userId).limit(1000));
  const ids = follows.map((f) => f.following_id);
  if (!ids.length) return { ids, posts: [] };
  const posts = await unwrap(supabase.from('posts').select(SELECT).in('author_id', ids).eq('is_anonymous', false).order('created_at', { ascending: false }).limit(limit));
  return { ids, posts };
}

/** Personalised feed: ranked on the server from interests, activity and follows. */
export async function forYouFeed(limit = 10) {
  const rows = await unwrap(supabase.rpc('for_you_feed', { p_limit: limit, p_offset: 0 }));
  return getPostsByIds((rows || []).map((r) => r.id));
}

export const getMyInterests = async (userId) => {
  const rows = await unwrap(supabase.from('user_interests').select('category').eq('user_id', userId));
  return rows.map((r) => r.category);
};

export async function saveMyInterests(userId, categories) {
  await unwrap(supabase.from('user_interests').delete().eq('user_id', userId));
  if (categories.length) await unwrap(supabase.from('user_interests').insert(categories.map((category) => ({ user_id: userId, category }))));
}
