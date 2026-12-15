// Shared error handling for every service call.

export class AppError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'AppError';
    this.cause = cause;
  }
}

const MESSAGES = [
  [/invalid login credentials/i, 'Incorrect email or password.'],
  [/email not confirmed/i, 'Please verify your email first. Check your inbox for the confirmation link.'],
  [/user already registered|already been registered/i, 'An account with this email already exists.'],
  [/password should be at least|weak password/i, 'Choose a stronger password (at least 8 characters).'],
  [/rate limit|too many requests|over_email_send_rate_limit/i, 'Too many attempts. Please wait a minute and try again.'],
  [/duplicate key|already exists|23505/i, 'That value is already in use.'],
  [/row-level security|permission denied|42501/i, 'You do not have permission to do that.'],
  [/failed to fetch|networkerror|network request failed/i, 'Network problem. Check your connection and try again.'],
  [/jwt expired|invalid jwt/i, 'Your session expired. Please sign in again.'],
  [/file size|payload too large|exceeded the maximum/i, 'That file is too large.'],
  [/mime type|not supported/i, 'That file type is not allowed.'],
];

export function friendlyError(err) {
  if (!err) return 'Something went wrong.';
  if (err instanceof AppError) return err.message;
  const raw = [err.message, err.code, err.error_description, err.details].filter(Boolean).join(' ');
  for (const [re, msg] of MESSAGES) if (re.test(raw)) return msg;
  return 'Something went wrong. Please try again.';
}

// Await a Supabase query and throw on error, returning only the data.
export async function unwrap(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// Same, but also returns the exact row count for head/count queries.
export async function unwrapCount(query) {
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

// Escape LIKE wildcards so usernames containing "_" match literally.
export const escapeLike = (s) => String(s).replace(/[\\%_]/g, '\\$&');
