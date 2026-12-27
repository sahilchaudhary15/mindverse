import { supabase } from '../lib/supabaseClient.js';
import { AppError } from '../lib/api.js';
import { EXT_BY_TYPE, MAX_VOICE_SECONDS, voiceToken } from '../lib/voice.js';
import { sendMessage } from './messageService.js';

const BUCKET = 'message-audio';

/** Uploads the recording to <me>/<conversation>/<random>.<ext>, then sends it as a message. */
export async function sendVoiceNote(userId, conversationId, { blob, type, secs, replyTo = null }) {
  const ext = EXT_BY_TYPE[type];
  if (!ext) throw new AppError('This phone records an audio format we cannot send yet.');
  if (secs > MAX_VOICE_SECONDS + 1) throw new AppError('Voice notes can be up to 60 seconds.');
  const path = `${userId}/${conversationId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: type, upsert: false });
  if (error) throw error;
  try {
    return await sendMessage(userId, conversationId, { body: voiceToken(path, secs), replyTo });
  } catch (err) {
    await supabase.storage.from(BUCKET).remove([path]).catch(() => {});
    throw err;
  }
}

export async function voiceUrl(path) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}

export const removeVoiceFile = (path) => supabase.storage.from(BUCKET).remove([path]).catch(() => {});
