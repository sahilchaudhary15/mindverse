import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';

/** Typing indicator for one conversation using Realtime broadcast (nothing is stored). */
export function useTyping(conversationId, me, enabled) {
  const [other, setOther] = useState(false);
  const chRef = useRef(null);
  const lastSent = useRef(0);
  const timer = useRef(null);

  useEffect(() => {
    if (!conversationId || !me) return undefined;
    const ch = supabase.channel(`typing:${conversationId}`, { config: { broadcast: { self: false } } });
    chRef.current = ch;
    ch.on('broadcast', { event: 'typing' }, ({ payload }) => {
      if (!enabled || payload?.user === me) return;
      setOther(!!payload?.on);
      clearTimeout(timer.current);
      if (payload?.on) timer.current = setTimeout(() => setOther(false), 3500);
    }).subscribe();
    return () => {
      clearTimeout(timer.current);
      chRef.current = null;
      supabase.removeChannel(ch);
      setOther(false);
    };
  }, [conversationId, me, enabled]);

  const notify = useCallback((on = true) => {
    if (!enabled || !chRef.current) return;
    const now = Date.now();
    if (on && now - lastSent.current < 2000) return;
    lastSent.current = on ? now : 0;
    chRef.current.send({ type: 'broadcast', event: 'typing', payload: { user: me, on } }).catch(() => {});
  }, [enabled, me]);

  return { otherTyping: enabled && other, notify };
}
