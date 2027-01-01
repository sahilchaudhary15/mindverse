import { useRef, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';
import { getUnreadCount, subscribeToNotifications } from '../services/notificationService.js';
import { getUnreadChatCount, subscribeToMessages } from '../services/messageService.js';

const BadgeContext = createContext({ notifications: 0, messages: 0, refresh: () => {} });
export const useBadges = () => useContext(BadgeContext);

/** Keeps the unread notification and message counts live for the whole app (one subscription each). */
export function BadgeProvider({ children }) {
  const { user, isAuthed } = useAuth();
  const toast = useToast();
  const [counts, setCounts] = useState({ notifications: 0, messages: 0 });

  const lastRun = useRef(0);
  const pending = useRef(null);
  const refreshRef = useRef(() => {});
  const refresh = useCallback(async () => {
    if (!user) return;
    // Many events can arrive together: do the work at most once every 2 seconds.
    const now = Date.now();
    if (now - lastRun.current < 2000) {
      if (!pending.current) pending.current = setTimeout(() => { pending.current = null; refreshRef.current(); }, 2000 - (now - lastRun.current));
      return;
    }
    lastRun.current = now;
    try {
      const [n, m] = await Promise.all([getUnreadCount(user.id), getUnreadChatCount()]);
      setCounts({ notifications: n, messages: m });
    } catch {
      /* badges are cosmetic; stay quiet */
    }
  }, [user]);

  refreshRef.current = refresh;

  useEffect(() => {
    if (!isAuthed) {
      setCounts({ notifications: 0, messages: 0 });
      return undefined;
    }
    refresh();
    const offN = subscribeToNotifications(user.id, (payload) => {
      // Message reactions belong to the Messages section: no bell toast for them.
      if (payload.eventType === 'INSERT' && payload.new?.kind !== 'message_reaction') toast('You have a new notification', 'info');
      refresh();
      window.dispatchEvent(new CustomEvent('mv:notifications'));
    });
    const offM = subscribeToMessages(user.id, () => {
      refresh();
      window.dispatchEvent(new CustomEvent('mv:messages'));
    });
    return () => {
      offN();
      offM();
    };
  }, [isAuthed, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo(() => ({ ...counts, refresh }), [counts, refresh]);
  return <BadgeContext.Provider value={value}>{children}</BadgeContext.Provider>;
}

/** Re-run `fn` whenever a realtime event of this kind arrives ('notifications' or 'messages'). */
export function useLiveEvent(kind, fn) {
  useEffect(() => {
    const h = () => fn();
    window.addEventListener(`mv:${kind}`, h);
    return () => window.removeEventListener(`mv:${kind}`, h);
  }, [kind, fn]);
}
