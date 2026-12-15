import { supabase } from '../lib/supabaseClient.js';
import { AppError } from '../lib/api.js';

// Mirrors the limits configured on the buckets in 003_storage_functions.sql.
// The database enforces them too; this check only gives faster feedback.
const RULES = {
  'profile-images': { maxBytes: 2 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] },
  'post-images': { maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] },
  'community-images': { maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] },
  'message-images': { maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] },
};
export const IMAGE_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

export function validateImage(file, bucket) {
  const rule = RULES[bucket];
  if (!rule) throw new AppError('Unknown storage bucket.');
  if (!file) throw new AppError('No file selected.');
  if (!rule.types.includes(file.type)) {
    throw new AppError(`Unsupported file type. Use ${rule.types.map((t) => t.split('/')[1].toUpperCase()).join(', ')}.`);
  }
  if (file.size > rule.maxBytes) {
    throw new AppError(`File is too large. Maximum size is ${rule.maxBytes / 1024 / 1024} MB.`);
  }
}

// Files are stored as "<user-id>/<random>.<ext>". The extension comes from the
// validated MIME type, never from the user-supplied file name.
export async function uploadImage(bucket, userId, file) {
  validateImage(file, bucket);
  const path = `${userId}/${crypto.randomUUID()}.${IMAGE_EXT[file.type]}`;
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { contentType: file.type, cacheControl: '31536000', upsert: false });
  if (error) throw error;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

// Best effort: failing to delete an old file should never block the user.
export async function removeImage(bucket, publicUrl) {
  if (!publicUrl) return;
  const marker = `/object/public/${bucket}/`;
  const i = publicUrl.indexOf(marker);
  if (i === -1) return;
  const path = decodeURIComponent(publicUrl.slice(i + marker.length));
  await supabase.storage.from(bucket).remove([path]).catch(() => {});
}
