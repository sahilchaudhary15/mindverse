import { supabase } from '../lib/supabaseClient.js';
import { unwrap } from '../lib/api.js';

// ------------------------------------------------------------------- blocking
export const blockUser = (me, userId) => unwrap(supabase.from('blocks').insert({ blocker_id: me, blocked_id: userId }));
export const unblockUser = (me, userId) =>
  unwrap(supabase.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', userId));

export async function listBlocked(me) {
  const rows = await unwrap(
    supabase
      .from('blocks')
      .select('created_at, profile:profiles!blocks_blocked_id_fkey(id, username, avatar_url)')
      .eq('blocker_id', me)
      .order('created_at', { ascending: false })
  );
  return rows.map((r) => r.profile).filter(Boolean);
}

// -------------------------------------------------------------- privacy settings
export const MESSAGE_POLICIES = [
  { value: 'everyone', label: 'Everyone' },
  { value: 'following', label: 'Only people I follow' },
  { value: 'nobody', label: 'Nobody' },
];
export const INTERACTION_POLICIES = [
  { value: 'everyone', label: 'Everyone' },
  { value: 'followers', label: 'Only my followers' },
  { value: 'nobody', label: 'Nobody (comments and likes off)' },
];

export const savePrivacy = (me, { is_private, message_policy, interaction_policy, show_online }) =>
  unwrap(
    supabase
      .from('profiles')
      .update({ is_private: !!is_private, message_policy, interaction_policy, show_online: show_online !== false })
      .eq('id', me)
      .select('*')
      .single()
  );

// -------------------------------------------------------------------- reactions
export const REACTIONS = [
  { id: 'insightful', label: 'Insightful', emoji: '💡' },
  { id: 'mind_blown', label: 'Mind blown', emoji: '🤯' },
  { id: 'curious', label: 'Curious', emoji: '🤔' },
  { id: 'inspiring', label: 'Inspiring', emoji: '✨' },
  { id: 'love', label: 'Love', emoji: '🩷' },
  { id: 'sad', label: 'Sad', emoji: '😢' },
];

/** { [reaction]: { count, mine } } for one post. */
export async function getReactionState(postId) {
  const rows = await unwrap(supabase.rpc('reaction_state', { p_posts: [postId] }));
  const out = Object.fromEntries(REACTIONS.map((r) => [r.id, { count: 0, mine: false }]));
  for (const r of rows || []) out[r.reaction] = { count: Number(r.n), mine: !!r.mine };
  return out;
}

/** Toggle: choosing your current reaction removes it; choosing another switches it. */
export async function setReaction(me, postId, reaction, current) {
  if (current === reaction) {
    await unwrap(supabase.from('post_reactions').delete().eq('user_id', me).eq('post_id', postId));
    return null;
  }
  if (current) {
    await unwrap(supabase.from('post_reactions').update({ reaction }).eq('user_id', me).eq('post_id', postId));
  } else {
    await unwrap(supabase.from('post_reactions').insert({ user_id: me, post_id: postId, reaction }));
  }
  return reaction;
}

// ------------------------------------------------------------------- own content
export const updateComment = (id, body) =>
  unwrap(supabase.from('comments').update({ body }).eq('id', id).select('id, body').single());
