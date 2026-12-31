import { supabase } from '../lib/supabaseClient.js';
import { unwrap, unwrapCount } from '../lib/api.js';
import { resolveNotificationLink as legacyLink } from './socialService.js';

const SELECT = '*, actor:profiles!notifications_actor_id_fkey(id, username, avatar_url)';

export const listNotifications = (userId, { unreadOnly = false, limit = 60 } = {}) => {
  let q = supabase.from('notifications').select(SELECT).eq('user_id', userId).order('created_at', { ascending: false }).limit(limit);
  // Reactions on chat messages are shown in the Messages section, not here.
  q = q.neq('kind', 'message_reaction');
  if (unreadOnly) q = q.is('read_at', null);
  return unwrap(q);
};

export const getUnreadCount = (userId) =>
  unwrapCount(supabase.from('notifications').select('*', { count: 'exact', head: true }).eq('user_id', userId).neq('kind', 'message_reaction').is('read_at', null));

/** Unread reactions on my chat messages. They count towards the Messages badge, not the bell. */
export const getUnreadReactionCount = (userId) =>
  unwrapCount(supabase.from('notifications').select('*', { count: 'exact', head: true }).eq('user_id', userId).eq('kind', 'message_reaction').is('read_at', null));

export const markRead = (id) =>
  unwrap(supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id));

export const markAllRead = (userId) =>
  unwrap(supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).neq('kind', 'message_reaction').is('read_at', null));

export const deleteNotification = (id) => unwrap(supabase.from('notifications').delete().eq('id', id));

/** Realtime: calls onInsert(row) for each new notification addressed to me (and onChange for edits). */
export function subscribeToNotifications(userId, onChange) {
  // A unique topic per subscription: re-using a topic whose previous channel is still closing makes
  // supabase-js throw when callbacks are added, which would unmount the whole app.
  let channel = null;
  try {
    channel = supabase
      .channel(`notifications:${userId}:${Math.random().toString(36).slice(2, 10)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (payload) => onChange(payload)
      )
      .subscribe();
  } catch {
    /* realtime is an enhancement; the page still works without it */
  }
  return () => {
    try {
      if (channel) supabase.removeChannel(channel);
    } catch {
      /* ignore */
    }
  };
}

// ---------------------------------------------------------------- announcements
export const listAnnouncements = (limit = 5) =>
  unwrap(
    supabase
      .from('announcements')
      .select('id, title, body, level, published_at')
      .eq('status', 'active')
      .order('published_at', { ascending: false })
      .limit(limit)
  );

// ------------------------------------------------------------------ preferences
export const NOTIFICATION_PREF_FIELDS = [
  { key: 'follows', label: 'New followers and follow requests' },
  { key: 'likes', label: 'Likes' },
  { key: 'comments', label: 'Comments and replies' },
  { key: 'posts', label: 'New posts from people I follow' },
  { key: 'discoveries', label: 'New discovery posts' },
  { key: 'mentions', label: 'Mentions' },
  { key: 'messages', label: 'New messages' },
  { key: 'challenges', label: 'Challenges, new quizzes, new mysteries and achievements' },
];

export async function getPreferences(userId) {
  const row = await unwrap(supabase.from('notification_preferences').select('*').eq('user_id', userId).maybeSingle());
  const defaults = Object.fromEntries(NOTIFICATION_PREF_FIELDS.map((f) => [f.key, true]));
  return { ...defaults, ...(row || {}) };
}

export const savePreferences = async (userId, prefs) => {
  const clean = Object.fromEntries(NOTIFICATION_PREF_FIELDS.map((f) => [f.key, !!prefs[f.key]]));
  const { error } = await supabase.from('notification_preferences').upsert({ user_id: userId, ...clean });
  if (!error) return null;
  // The "posts" column only exists after the post-notification SQL has been run: save the rest without it.
  const { posts, discoveries, ...rest } = clean; // eslint-disable-line no-unused-vars
  return unwrap(supabase.from('notification_preferences').upsert({ user_id: userId, ...rest }));
};

// ---------------------------------------------------------------------- routing
/** Where a notification leads. Falls back to the Phase 3 resolver for content types. */
export async function resolveLink(n) {
  switch (n.kind) {
    case 'follow':
    case 'follow_accept':
      return n.actor?.username ? `/u/${n.actor.username}` : '/';
    case 'follow_request':
      return '/notifications?tab=requests';
    case 'message':
    case 'message_reaction':
      return `/messages?c=${n.target_id}`;
    case 'community': {
      const c = await unwrap(supabase.from('communities').select('slug').eq('id', n.target_id).maybeSingle());
      return c ? `/communities/${c.slug}` : '/communities';
    }
    case 'challenge':
    case 'new_quiz':
      return '/brain-arena';
    case 'new_mystery':
      return `/mysteries/${n.target_id}`;
    default:
      return legacyLink(n);
  }
}

export function describe(n) {
  const who = n.actor?.username ? `@${n.actor.username}` : 'MINDVERSE';
  switch (n.kind) {
    case 'follow':
      return `${who} started following you`;
    case 'follow_request':
      return `${who} wants to follow you`;
    case 'follow_accept':
      return `${who} accepted your follow request`;
    case 'like':
      return `${who} liked your ${{ comment: 'comment', theory: 'theory' }[n.target_type] || 'post'}`;
    case 'comment':
      if (n.target_type === 'ask') return String(n.dedupe_key || '').startsWith('askbest') ? `${who} chose your answer as Best answer. +20 XP` : `${who} answered your question`;
      return `${who} commented on your ${n.target_type === 'theory' ? 'theory' : 'content'}`;
    case 'reply':
      return `${who} replied to your comment`;
    case 'post':
      return `${who} shared a new post`;
    case 'discovery':
      return `${who} shared a new discovery`;
    case 'new_quiz':
      return 'A new quiz is live in Brain Arena';
    case 'new_mystery':
      return 'A new mystery is waiting for you';
    case 'mention':
      return `${who} mentioned you`;
    case 'message':
      return `${who} sent you a message`;
    case 'message_reaction':
      return `${who} reacted to your message`;
    case 'challenge':
      return 'You unlocked a new achievement';
    case 'community':
      return String(n.dedupe_key || '').startsWith('caccept')
        ? `${who} approved your request to join a community`
        : `${who} wants to join your community`;
    default:
      if (n.target_type === 'ask') return `${who} asked a question in Just Ask`;
      if (n.target_type === 'question') return 'The status of your What If question changed';
      if (n.target_type === 'scenario') return 'Your question became an Official Discovery. +100 XP';
      return 'Update from MINDVERSE';
  }
}
