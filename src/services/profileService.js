import { supabase } from '../lib/supabaseClient.js';
import { AppError, escapeLike, unwrap, unwrapCount } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';
import { USERNAME_RE } from './authService.js';
import { removeImage, uploadImage } from './storageService.js';

export const fetchProfile = (id) =>
  unwrap(supabase.from('profiles').select('*').eq('id', id).maybeSingle());

export const fetchProfileByUsername = (username) =>
  unwrap(supabase.from('profiles').select('*').ilike('username', escapeLike(username)).maybeSingle());

export async function updateProfile(id, { username, bio, avatarFile, currentAvatarUrl, avatarPreset }) {
  const patch = {};
  if (username !== undefined) {
    if (!USERNAME_RE.test(username)) throw new AppError('Username must be 3 to 20 letters, numbers or underscores.');
    patch.username = username;
  }
  if (bio !== undefined) patch.bio = sanitize(bio, 300);

  let newAvatar = null;
  if (avatarFile) {
    newAvatar = await uploadImage('profile-images', id, avatarFile);
    patch.avatar_url = newAvatar;
  }

  // avatarPreset: a "preset:..." code, null to go back to the automatic picture, undefined to leave it alone.
  let presetChanged = false;
  if (!avatarFile && avatarPreset !== undefined) {
    patch.avatar_url = avatarPreset;
    presetChanged = true;
  }

  const { data, error } = await supabase.from('profiles').update(patch).eq('id', id).select().single();
  if (error) {
    if (newAvatar) await removeImage('profile-images', newAvatar);
    if (error.code === '23505') throw new AppError('That username is already taken.');
    throw error;
  }
  if ((newAvatar || presetChanged) && currentAvatarUrl) await removeImage('profile-images', currentAvatarUrl);
  return data;
}

export async function fetchCounts(id) {
  const [rows, posts] = await Promise.all([
    unwrap(supabase.rpc('follow_counts', { p_user: id })),
    unwrapCount(supabase.from('posts').select('*', { count: 'exact', head: true }).eq('author_id', id).eq('is_anonymous', false)),
  ]);
  const c = rows?.[0] || {};
  return { followers: Number(c.followers || 0), following: Number(c.following || 0), posts };
}

// Following, request and block logic lives in followService.js; these remain for older callers.
export async function isFollowing(me, target) {
  const n = await unwrapCount(
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', me).eq('following_id', target)
  );
  return n > 0;
}

export const GENDERS = [
  { value: '', label: 'Prefer not to say' },
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];

/** A person's gender, only when they chose to show it (or it is me). Returns null when unset, hidden or not set up yet. */
export async function getGender(userId) {
  const { data, error } = await supabase.from('user_gender').select('gender, show_public').eq('user_id', userId).maybeSingle();
  return error ? null : data;
}

/** gender '' removes it. Throws a plain error if the gender SQL has not been run yet. */
export async function saveGender(userId, gender, showPublic) {
  if (!gender) {
    const { error } = await supabase.from('user_gender').delete().eq('user_id', userId);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from('user_gender').upsert({ user_id: userId, gender, show_public: !!showPublic, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export const fetchXp = (id) => unwrap(supabase.from('user_xp').select('*').eq('user_id', id).maybeSingle());

export async function fetchAchievements(id) {
  const rows = await unwrap(
    supabase
      .from('user_achievements')
      .select('earned_at, achievement:achievements(id, slug, name, description, icon, xp_reward)')
      .eq('user_id', id)
      .order('earned_at', { ascending: false })
  );
  return rows.filter((r) => r.achievement);
}

export async function fetchAttempts(id) {
  return unwrap(
    supabase
      .from('quiz_attempts')
      .select('id, score, total, xp_earned, completed_at, quiz:quizzes(title, kind)')
      .eq('user_id', id)
      .order('completed_at', { ascending: false })
      .limit(20)
  );
}
