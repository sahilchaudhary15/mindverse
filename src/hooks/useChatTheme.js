import { useCallback, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { CHAT_THEMES, DEFAULT_CHAT_THEME, getChatTheme } from '../lib/chatThemes.js';

/** The signed-in user's own chat theme. Saved on this device at once and on their profile when possible. */
export function useChatTheme(userId) {
  const { profile } = useAuth();
  const key = `mv_chat_theme:${userId}`;
  const [id, setId] = useState(() => {
    let local = null;
    try { local = localStorage.getItem(key); } catch { /* storage can be unavailable */ }
    const pick = local || profile?.chat_theme || DEFAULT_CHAT_THEME;
    return CHAT_THEMES.some((t) => t.id === pick) ? pick : DEFAULT_CHAT_THEME;
  });
  const setTheme = useCallback((next) => {
    setId(next);
    try { localStorage.setItem(key, next); } catch { /* ignore */ }
    // Best effort: the column exists only after the chat SQL has been run.
    supabase.from('profiles').update({ chat_theme: next }).eq('id', userId).then(() => {}, () => {});
  }, [key, userId]);
  return { themeId: id, theme: getChatTheme(id), setTheme };
}
