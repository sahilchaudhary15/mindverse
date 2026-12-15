import { supabase } from '../lib/supabaseClient.js';
import { AppError, escapeLike, unwrap } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';
import { uploadImage } from './storageService.js';

export const COMMUNITY_CATEGORIES = [
  { value: 'space', label: 'Space & Universe' },
  { value: 'science', label: 'Science' },
  { value: 'technology', label: 'Technology' },
  { value: 'history', label: 'History' },
  { value: 'psychology', label: 'Mind & Psychology' },
  { value: 'nature', label: 'Nature' },
  { value: 'future', label: 'Future & Ideas' },
  { value: 'mystery', label: 'Mysteries' },
  { value: 'general', label: 'General' },
];
export const categoryLabel = (v) => COMMUNITY_CATEGORIES.find((c) => c.value === v)?.label || 'General';

const CARD =
  'id, slug, name, description, category, cover_url, avatar_url, visibility, status, member_count, owner_id, created_at';
const POST_SELECT = '*, author:profiles!posts_author_id_fkey(id, username, avatar_url)';

export const slugify = (t) =>
  String(t)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

/** Public communities (and private ones I belong to), filtered and sorted. */
export function listCommunities({ category = '', q = '', sort = 'popular' } = {}) {
  let query = supabase.from('communities').select(CARD).eq('status', 'active').limit(60);
  if (category) query = query.eq('category', category);
  const term = sanitize(q, 60).replace(/[,()"]/g, ' ').trim();
  if (term) query = query.or(`name.ilike.%${escapeLike(term)}%,description.ilike.%${escapeLike(term)}%`);
  query = sort === 'new' ? query.order('created_at', { ascending: false }) : query.order('member_count', { ascending: false });
  return unwrap(query);
}

export async function listMyCommunities(userId) {
  const rows = await unwrap(
    supabase
      .from('community_members')
      .select(`role, status, community:communities(${CARD})`)
      .eq('user_id', userId)
      .order('joined_at', { ascending: false })
  );
  return rows.filter((r) => r.community).map((r) => ({ ...r.community, myRole: r.role, myStatus: r.status }));
}

/** Card for a community page. Works for private communities too (name and description only). */
export async function getCommunityPreview(slug) {
  const rows = await unwrap(supabase.rpc('community_preview', { p_slug: slug }));
  return rows?.[0] || null;
}

/** Full community row; null when the caller may not see it (private and not a member). */
export const getCommunity = (id) => unwrap(supabase.from('communities').select('*').eq('id', id).maybeSingle());

export const listCommunityPosts = (communityId, limit = 40) =>
  unwrap(
    supabase.from('posts').select(POST_SELECT).eq('community_id', communityId).order('created_at', { ascending: false }).limit(limit)
  );

export async function listMembers(communityId, status = 'active') {
  const rows = await unwrap(
    supabase
      .from('community_members')
      .select('role, status, joined_at, profile:profiles!community_members_user_id_fkey(id, username, avatar_url)')
      .eq('community_id', communityId)
      .eq('status', status)
      .order('joined_at', { ascending: true })
      .limit(200)
  );
  const order = { owner: 0, moderator: 1, member: 2 };
  return rows
    .filter((r) => r.profile)
    .map((r) => ({ ...r.profile, role: r.role, joined_at: r.joined_at }))
    .sort((a, b) => order[a.role] - order[b.role]);
}

async function imageIfAny(userId, file, current) {
  return file ? uploadImage('community-images', userId, file) : current || null;
}

export async function createCommunity(userId, input) {
  const name = sanitize(input.name, 60);
  if (name.length < 3) throw new AppError('Community name must be at least 3 characters.');
  const slug = slugify(input.slug || name);
  if (slug.length < 3) throw new AppError('The web address needs at least 3 letters or numbers.');
  const [cover, avatar] = await Promise.all([
    imageIfAny(userId, input.coverFile, null),
    imageIfAny(userId, input.avatarFile, null),
  ]);
  const id = await unwrap(
    supabase.rpc('create_community', {
      p_name: name,
      p_slug: slug,
      p_description: sanitize(input.description, 500),
      p_category: input.category || 'general',
      p_rules: sanitize(input.rules, 2000),
      p_visibility: input.visibility === 'private' ? 'private' : 'public',
      p_cover_url: cover,
      p_avatar_url: avatar,
    })
  );
  return { id, slug };
}

export async function updateCommunity(userId, community, input) {
  const name = sanitize(input.name, 60);
  if (name.length < 3) throw new AppError('Community name must be at least 3 characters.');
  const [cover, avatar] = await Promise.all([
    imageIfAny(userId, input.coverFile, community.cover_url),
    imageIfAny(userId, input.avatarFile, community.avatar_url),
  ]);
  await unwrap(
    supabase.rpc('update_community', {
      p_id: community.id,
      p_name: name,
      p_description: sanitize(input.description, 500),
      p_category: input.category || 'general',
      p_rules: sanitize(input.rules, 2000),
      p_visibility: input.visibility === 'private' ? 'private' : 'public',
      p_cover_url: cover,
      p_avatar_url: avatar,
    })
  );
}

/** 'joined' for public communities, 'requested' for private ones. */
export const joinCommunity = (id) => unwrap(supabase.rpc('join_community', { p_id: id }));
export const leaveCommunity = (id) => unwrap(supabase.rpc('leave_community', { p_id: id }));
export const respondToJoin = (id, userId, accept) =>
  unwrap(supabase.rpc('respond_join_request', { p_id: id, p_user: userId, p_accept: accept }));
export const setMemberRole = (id, userId, role) =>
  unwrap(supabase.rpc('set_member_role', { p_id: id, p_user: userId, p_role: role }));
export const removeMember = (id, userId, reason) =>
  unwrap(supabase.rpc('remove_member', { p_id: id, p_user: userId, p_reason: sanitize(reason, 300) || 'Removed by moderator' }));
export const transferOwnership = (id, userId) => unwrap(supabase.rpc('transfer_ownership', { p_id: id, p_user: userId }));
export const deleteCommunity = (id) => unwrap(supabase.rpc('delete_community', { p_id: id }));
export const moderatePost = (postId, action, reason) =>
  unwrap(supabase.rpc('community_moderate_post', { p_post: postId, p_action: action, p_reason: sanitize(reason, 300) }));

// ------------------------------------------------------------------ admin
export const listCommunitiesAdmin = () =>
  unwrap(supabase.from('communities').select(`${CARD}, suspension_reason`).order('created_at', { ascending: false }).limit(200));
export const setCommunityStatus = (id, suspended, reason) =>
  unwrap(supabase.rpc('admin_set_community_status', { p_id: id, p_suspended: suspended, p_reason: sanitize(reason, 300) }));

export async function getMyMembership(communityId, userId) {
  const row = await unwrap(
    supabase.from('community_members').select('role, status').eq('community_id', communityId).eq('user_id', userId).maybeSingle()
  );
  return row ? { role: row.role, status: row.status } : null;
}
