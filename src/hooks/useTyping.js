import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';

/** Typing indicator for one conversation using Realtime broadcast (nothing is stored). Never throws. */
export function useTyping(conversationId, me, enabled) {
  const [other, setOther] = useState(false);
  const chRef = useRef(null);
  const lastSent = useRef(0);
  const timer = useRef(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  useEffect(() => {
    if (!conversationId || !me) return undefined;
    let ch = null;
    try {
      // A unique channel object per mount; both people still meet on the same topic name.
      ch = supabase.channel(`typing:${conversationId}`, { config: { broadcast: { self: false } } });
      ch.on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (!enabledRef.current || payload?.user === me) return;
        setOther(!!payload?.on);
        clearTimeout(timer.current);
        if (payload?.on) timer.current = setTimeout(() => setOther(false), 3500);
      }).subscribe();
      chRef.current = ch;
    } catch {
      chRef.current = null; // typing is an extra; the chat works without it
    }
    return () => {
      clearTimeout(timer.current);
      chRef.current = null;
      try {
        if (ch) supabase.removeChannel(ch);
      } catch {
        /* ignore */
      }
      setOther(false);
    };
  }, [conversationId, me]);

  const notify = useCallback((on = true) => {
    if (!enabledRef.current || !chRef.current) return;
    const now = Date.now();
    if (on && now - lastSent.current < 2000) return;
    lastSent.current = on ? now : 0;
    try {
      Promise.resolve(chRef.current.send({ type: 'broadcast', event: 'typing', payload: { user: me, on } })).catch(() => {});
    } catch {
      /* ignore */
    }
  }, [me]);

  return { otherTyping: !!enabled && other, notify };
}
