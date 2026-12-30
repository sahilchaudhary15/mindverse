import { supabase } from '../lib/supabaseClient.js';
import { unwrap } from '../lib/api.js';

const PROFILE_FIELDS = 'id, username, avatar_url, is_private';

/** 'following' or 'requested' (private accounts need approval). */
export const followUser = (targetId) => unwrap(supabase.rpc('follow_user', { p_target: targetId }));

/** Unfollow, or withdraw a pending follow request. */
export async function unfollowUser(me, targetId) {
  await unwrap(supabase.from('follows').delete().eq('follower_id', me).eq('following_id', targetId));
  await unwrap(supabase.from('follow_requests').delete().eq('requester_id', me).eq('target_id', targetId));
}

/** Remove someone who follows me. */
export const removeFollower = (me, followerId) =>
  unwrap(supabase.from('follows').delete().eq('follower_id', followerId).eq('following_id', me));

/** { following, followed_by, requested, blocked, blocked_by } for the signed-in user versus `userId`. */
export async function getFollowStatus(userId) {
  const rows = await unwrap(supabase.rpc('follow_status', { p_user: userId }));
  const r = rows?.[0] || {};
  return {
    following: !!r.following,
    followedBy: !!r.followed_by,
    requested: !!r.requested,
    blocked: !!r.blocked,
    blockedBy: !!r.blocked_by,
  };
}

export const getSuggestions = (limit = 8) => unwrap(supabase.rpc('follow_suggestions', { p_limit: limit }));

/** Suggestions with a reason line (mutual follows, shared communities, similar quizzes). Falls back to the older list. */
export async function getPeopleYouMayLike(limit = 8) {
  const { data, error } = await supabase.rpc('people_you_may_like', { p_limit: limit });
  if (error) {
    const rows = await getSuggestions(limit);
    return rows.map((r) => ({ ...r, reason: `${r.mutual_count} mutual ${Number(r.mutual_count) === 1 ? 'connection' : 'connections'}` }));
  }
  return data || [];
}

/** Pending requests sent to me by people who want to follow my private account. */
export async function listFollowRequests(me) {
  const rows = await unwrap(
    supabase
      .from('follow_requests')
      .select(`created_at, requester:profiles!follow_requests_requester_id_fkey(${PROFILE_FIELDS})`)
      .eq('target_id', me)
      .order('created_at', { ascending: false })
      .limit(50)
  );
  return rows.map((r) => ({ ...r.requester, requested_at: r.created_at })).filter((r) => r.id);
}

export const respondToRequest = (requesterId, accept) =>
  unwrap(supabase.rpc('respond_follow_request', { p_requester: requesterId, p_accept: accept }));

async function myFollowingSet(me) {
  if (!me) return new Set();
  const rows = await unwrap(supabase.from('follows').select('following_id').eq('follower_id', me).limit(1000));
  return new Set(rows.map((r) => r.following_id));
}

/** People who follow `id`. Each row has `mutual` (I follow them too) when I am signed in. */
export async function listFollowers(id, me) {
  const [rows, mine] = await Promise.all([
    unwrap(
      supabase
        .from('follows')
        .select(`created_at, profile:profiles!follows_follower_id_fkey(${PROFILE_FIELDS})`)
        .eq('following_id', id)
        .order('created_at', { ascending: false })
        .limit(100)
    ),
    myFollowingSet(me),
  ]);
  return rows.map((r) => r.profile).filter(Boolean).map((p) => ({ ...p, iFollow: mine.has(p.id) }));
}

export async function listFollowing(id, me) {
  const [rows, mine] = await Promise.all([
    unwrap(
      supabase
        .from('follows')
        .select(`created_at, profile:profiles!follows_following_id_fkey(${PROFILE_FIELDS})`)
        .eq('follower_id', id)
        .order('created_at', { ascending: false })
        .limit(100)
    ),
    myFollowingSet(me),
  ]);
  return rows.map((r) => r.profile).filter(Boolean).map((p) => ({ ...p, iFollow: mine.has(p.id) }));
}

/** Up to 2 recently joined people, shown in the People tab of Search. */
export const getNewPeople = () => unwrap(supabase.rpc('new_people_to_follow', { p_limit: 2 }));
