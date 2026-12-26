import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { useAuth } from './AuthContext.jsx';

const PresenceContext = createContext({ isOnline: () => false });
export const usePresence = () => useContext(PresenceContext);

/**
 * Online status via Supabase Realtime Presence. Only people who keep "Show when I'm online"
 * switched on announce themselves, and (like WhatsApp) only they can see others' status.
 */
export function PresenceProvider({ children }) {
  const { user, profile } = useAuth();
  const show = profile ? profile.show_online !== false : false;
  const [ids, setIds] = useState(() => new Set());
  const chRef = useRef(null);
  const userId = user?.id;

  // One shared channel for the signed-in session.
  useEffect(() => {
    if (!userId) return undefined;
    const ch = supabase.channel('mv-presence', { config: { presence: { key: userId } } });
    chRef.current = ch;
    ch.on('presence', { event: 'sync' }, () => setIds(new Set(Object.keys(ch.presenceState()))));
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED' && ch.__show) ch.track({ at: Date.now() }).catch(() => {});
    });
    return () => {
      chRef.current = null;
      supabase.removeChannel(ch);
      setIds(new Set());
    };
  }, [userId]);

  // Start/stop announcing when the setting changes.
  useEffect(() => {
    const ch = chRef.current;
    if (!ch) return;
    ch.__show = show;
    if (ch.state === 'joined') {
      if (show) ch.track({ at: Date.now() }).catch(() => {});
      else ch.untrack().catch(() => {});
    }
  }, [show, userId]);

  const value = useMemo(
    () => ({ isOnline: (id) => show && !!id && id !== userId && ids.has(id), show }),
    [ids, show, userId]
  );
  return <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>;
}
