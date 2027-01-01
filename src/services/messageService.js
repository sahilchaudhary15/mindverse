import { supabase } from '../lib/supabaseClient.js';
import { AppError, unwrap } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';
import { IMAGE_EXT, validateImage } from './storageService.js';

const BUCKET = 'message-images';
const SIGNED_SECONDS = 60 * 60;

/** Conversations with my pin and mute settings. Pinned chats come first. */
export async function listConversations() {
  const rows = await unwrap(supabase.rpc('conversation_list'));
  const prefs = new Map();
  // Before the chat SQL has been run these columns do not exist; the list still works without them.
  const { data } = await supabase.from('conversation_participants').select('conversation_id, pinned_at, muted');
  (data || []).forEach((p) => prefs.set(p.conversation_id, p));
  const merged = rows.map((c) => ({ ...c, pinned_at: prefs.get(c.conversation_id)?.pinned_at || null, muted: !!prefs.get(c.conversation_id)?.muted }));
  return merged.sort((a, b) => {
    if (!!a.pinned_at !== !!b.pinned_at) return a.pinned_at ? -1 : 1;
    if (a.pinned_at && b.pinned_at) return new Date(b.pinned_at) - new Date(a.pinned_at);
    return 0;
  });
}

export const setConversationPref = (conversationId, { pinned, muted }) =>
  unwrap(supabase.rpc('set_conversation_pref', { p_conversation: conversationId, p_pinned: !!pinned, p_muted: !!muted }));

/** Finds messages in one chat that contain `q`. */
export async function searchMessages(conversationId, q) {
  const term = String(q || '').trim().replace(/[%_\\]/g, (c) => `\\${c}`);
  if (term.length < 2) return [];
  const run = (withDeleted) => {
    let query = supabase.from('messages').select('id, sender_id, body, created_at').eq('conversation_id', conversationId)
      .ilike('body', `%${term}%`).not('body', 'like', '[[%').order('created_at', { ascending: false }).limit(30);
    if (withDeleted) query = query.is('deleted_at', null);
    return query;
  };
  let res = await run(true);
  if (res.error) res = await run(false);
  return unwrap(Promise.resolve(res));
}

/* ---------- Group chats ---------- */
export const createGroup = (name, memberIds) => unwrap(supabase.rpc('create_group', { p_name: name, p_members: memberIds }));
export const groupAddMembers = (conversationId, memberIds) => unwrap(supabase.rpc('group_add_members', { p_conv: conversationId, p_members: memberIds }));
export const groupRemoveMember = (conversationId, userId) => unwrap(supabase.rpc('group_remove_member', { p_conv: conversationId, p_user: userId }));
export const groupLeave = (conversationId) => unwrap(supabase.rpc('group_leave', { p_conv: conversationId }));
export const groupSetAdmin = (conversationId, userId, isAdmin) => unwrap(supabase.rpc('group_set_admin', { p_conv: conversationId, p_user: userId, p_admin: !!isAdmin }));
export const groupRename = (conversationId, name) => unwrap(supabase.rpc('group_rename', { p_conv: conversationId, p_name: name }));
/** Current members (with role and last-read time) plus past senders, so old messages still show a name. */
export const groupMembers = (conversationId) => unwrap(supabase.rpc('group_members', { p_conv: conversationId }));
/** Who has seen one of my messages in a group. */
export const messageSeenBy = (messageId) => unwrap(supabase.rpc('message_seen_by', { p_message: messageId }));

export async function getUnreadMessageCount() {
  const n = await unwrap(supabase.rpc('unread_message_count'));
  return Number(n || 0);
}

/** Opens (or creates) the one conversation between me and `userId`. Returns the conversation id. */
export const startConversation = (userId) => unwrap(supabase.rpc('start_conversation', { p_other: userId }));

export async function markConversationRead(conversationId) {
  const n = await unwrap(supabase.rpc('mark_conversation_read', { p_conversation: conversationId }));
  // Opening the chat also clears the "someone reacted to your message" alerts for it.
  try {
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('kind', 'message_reaction').eq('target_id', conversationId).is('read_at', null);
  } catch {
    /* not critical */
  }
  return n;
}

/** Hides the conversation and clears its history for me only. The other person keeps their copy. */
export const hideConversation = (conversationId) =>
  unwrap(supabase.rpc('hide_conversation', { p_conversation: conversationId }));

/** Message images live in a private bucket, so each one needs a short-lived signed link. */
async function withImageUrls(rows) {
  const paths = rows.filter((m) => m.image_path).map((m) => m.image_path);
  if (!paths.length) return rows;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_SECONDS);
  if (error) return rows;
  const byPath = new Map(data.map((d) => [d.path, d.signedUrl]));
  return rows.map((m) => (m.image_path ? { ...m, image_url: byPath.get(m.image_path) || null } : m));
}

export async function listMessages(conversationId, limit = 100) {
  const query = (cols) =>
    supabase.from('messages').select(cols).eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(limit);
  const BASE = 'id, conversation_id, sender_id, body, image_path, created_at, read_at, reply_to, edited_at';
  // If the deleted_at column has not been added yet, still load the chat.
  let res = await query(`${BASE}, deleted_at`);
  if (res.error) res = await query(BASE);
  const rows = await unwrap(Promise.resolve(res));
  const ordered = rows.reverse();
  // Reactions are read separately; if that fails the chat still works without them.
  let reactions = [];
  if (ordered.length) {
    const { data } = await supabase
      .from('message_reactions')
      .select('message_id, user_id, emoji')
      .in('message_id', ordered.map((m) => m.id));
    reactions = data || [];
  }
  const byMessage = new Map();
  for (const r of reactions) {
    if (!byMessage.has(r.message_id)) byMessage.set(r.message_id, []);
    byMessage.get(r.message_id).push(r);
  }
  return withImageUrls(ordered.map((m) => ({ ...m, reactions: byMessage.get(m.id) || [] })));
}

export async function hydrateMessage(row) {
  const [m] = await withImageUrls([row]);
  return m;
}

/** Uploads an image to <me>/<conversation>/<random>.<ext> in the private bucket and returns its path. */
export async function uploadMessageImage(userId, conversationId, file) {
  validateImage(file, BUCKET);
  const path = `${userId}/${conversationId}/${crypto.randomUUID()}.${IMAGE_EXT[file.type]}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return path;
}

export async function sendMessage(userId, conversationId, { body = '', imageFile = null, replyTo = null }) {
  const text = sanitize(body, 2000);
  if (!text && !imageFile) throw new AppError('Write a message or attach an image.');
  let path = null;
  if (imageFile) path = await uploadMessageImage(userId, conversationId, imageFile);
  // Same text to the same chat within 3 seconds is a double tap or a keyboard glitch, not a new message.
  const key = `${conversationId}|${replyTo || ''}|${text}`;
  const now = Date.now();
  if (!path && text) {
    const seen = RECENT_SENDS.get(key);
    if (seen && now - seen < 3000) return null;
    RECENT_SENDS.set(key, now);
    if (RECENT_SENDS.size > 50) RECENT_SENDS.clear();
  }
  try {
    return await unwrap(supabase.rpc('send_message', { p_conversation: conversationId, p_body: text, p_image: path, p_reply: replyTo }));
  } catch (err) {
    if (path) await supabase.storage.from(BUCKET).remove([path]).catch(() => {});
    // On a slow network the message can reach the server even though the phone saw an error.
    // If it is already there, treat it as sent so the person does not send it a second time.
    if (!path && text && /fetch|network|timeout|timed out|failed to load/i.test(String(err?.message || err))) {
      try {
        const since = new Date(Date.now() - 60000).toISOString();
        const { data } = await supabase.from('messages').select('id').eq('conversation_id', conversationId).eq('sender_id', userId).eq('body', text).gte('created_at', since).limit(1);
        if (data && data.length) return data[0].id;
      } catch { /* fall through to the original error */ }
    }
    RECENT_SENDS.delete(key);
    throw err;
  }
}
const RECENT_SENDS = new Map();

/** Changes the text of one of my own messages (allowed for 24 hours). */
export const deleteMessage = (messageId) => unwrap(supabase.rpc('delete_message', { p_message: messageId }));

export const editMessage = (messageId, body) => {
  const text = sanitize(body, 2000);
  if (!text) throw new AppError('Write a message or attach an image.');
  return retryOnce(() => unwrap(supabase.rpc('edit_message', { p_message: messageId, p_body: text })));
};

// A dropped connection on a slow phone network is retried once; real errors (not allowed, too long) are not.
async function retryOnce(fn) {
  try {
    return await fn();
  } catch (err) {
    const msg = String(err?.message || err || '');
    if (!/fetch|network|timeout|timed out|failed to load/i.test(msg)) throw err;
    await new Promise((r) => setTimeout(r, 600));
    return fn();
  }
}

export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

/** Adds, changes or removes my emoji reaction on a message. */
export const reactToMessage = (messageId, emoji) =>
  unwrap(supabase.rpc('react_message', { p_message: messageId, p_emoji: emoji }));

/**
 * Live updates. Row Level Security applies to Realtime too, so the browser only
 * receives messages from conversations it belongs to.
 * Returns an unsubscribe function.
 */
export function subscribeToMessages(userId, onChange) {
  // An unfiltered realtime subscription on the whole messages table makes the database check every new
  // message against every signed-in user, which gets slow as users grow. The badge only needs a gentle
  // refresh, so it checks every 30 seconds while the app is visible and again when the app comes back.
  const tick = () => { if (document.visibilityState === 'visible') onChange({ eventType: 'POLL' }); };
  const timer = setInterval(tick, 30000);
  document.addEventListener('visibilitychange', tick);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', tick);
  };
}

/** Live updates for ONE open chat: a filtered realtime channel plus a short check as a safety net. */
export function subscribeToConversation(conversationId, onChange) {
  let channel = null;
  try {
    channel = supabase
      .channel(`conv:${conversationId}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, () => onChange())
      .subscribe();
  } catch {
    /* the timer below still keeps the chat fresh */
  }
  const timer = setInterval(() => { if (document.visibilityState === 'visible') onChange(); }, 8000);
  return () => {
    clearInterval(timer);
    try {
      if (channel) supabase.removeChannel(channel);
    } catch {
      /* ignore */
    }
  };
}

/** Unread "someone reacted to your message" alerts, newest per chat: { [conversationId]: { who, emoji, at } }. */
export async function listReactionAlerts() {
  const { data } = await supabase
    .from('notifications')
    .select('target_id, created_at, dedupe_key, actor:profiles!notifications_actor_id_fkey(username)')
    .eq('kind', 'message_reaction')
    .is('read_at', null)
    .order('created_at', { ascending: false })
    .limit(100);
  const rows = data || [];
  const ids = [...new Set(rows.map((r) => String(r.dedupe_key || '').split(':')[1]).filter(Boolean))];
  let emojiBy = new Map();
  if (ids.length) {
    const { data: rs } = await supabase.from('message_reactions').select('message_id, user_id, emoji').in('message_id', ids);
    emojiBy = new Map((rs || []).map((r) => [`${r.message_id}:${r.user_id}`, r.emoji]));
  }
  const out = {};
  for (const r of rows) {
    if (out[r.target_id]) continue;
    const parts = String(r.dedupe_key || '').split(':');
    out[r.target_id] = { who: r.actor?.username || 'Someone', emoji: emojiBy.get(`${parts[1]}:${parts[2]}`) || '', at: r.created_at };
  }
  return out;
}

/** Number of CHATS that need attention (like Instagram): a chat with 4 new messages counts as 1. Muted chats are left out. */
export async function getUnreadChatCount() {
  const [convs, alerts] = await Promise.all([listConversations().catch(() => []), listReactionAlerts().catch(() => ({}))]);
  const ids = new Set();
  for (const c of convs || []) {
    if (c.muted) continue;
    if (Number(c.unread) > 0 || alerts[c.conversation_id]) ids.add(c.conversation_id);
  }
  return ids.size;
}
