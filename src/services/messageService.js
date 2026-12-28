import { supabase } from '../lib/supabaseClient.js';
import { AppError, unwrap } from '../lib/api.js';
import { sanitize } from '../lib/utils.js';
import { IMAGE_EXT, validateImage } from './storageService.js';

const BUCKET = 'message-images';
const SIGNED_SECONDS = 60 * 60;

export const listConversations = () => unwrap(supabase.rpc('conversation_list'));

export async function getUnreadMessageCount() {
  const n = await unwrap(supabase.rpc('unread_message_count'));
  return Number(n || 0);
}

/** Opens (or creates) the one conversation between me and `userId`. Returns the conversation id. */
export const startConversation = (userId) => unwrap(supabase.rpc('start_conversation', { p_other: userId }));

export const markConversationRead = (conversationId) =>
  unwrap(supabase.rpc('mark_conversation_read', { p_conversation: conversationId }));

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
  try {
    return await unwrap(supabase.rpc('send_message', { p_conversation: conversationId, p_body: text, p_image: path, p_reply: replyTo }));
  } catch (err) {
    if (path) await supabase.storage.from(BUCKET).remove([path]).catch(() => {});
    throw err;
  }
}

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
  let channel = null;
  try {
    channel = supabase
      .channel(`messages:${userId}:${Math.random().toString(36).slice(2, 10)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (payload) => onChange(payload))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, (payload) => onChange(payload))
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
