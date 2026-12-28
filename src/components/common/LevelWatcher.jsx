import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { levelFromXp } from '../../lib/constants.js';
import { fx } from '../../lib/feedback.js';
import { fetchXp } from '../../services/profileService.js';

/** Checks my level after each page change. When it went up since last time, celebrate. */
export default function LevelWatcher() {
  const { user } = useAuth();
  const toast = useToast();
  const { pathname } = useLocation();
  const last = useRef(0);
  useEffect(() => {
    if (!user) return undefined;
    const now = Date.now();
    if (now - last.current < 8000) return undefined;
    last.current = now;
    let live = true;
    fetchXp(user.id)
      .then((row) => {
        if (!live || !row) return;
        const level = levelFromXp(row.total_xp ?? row.xp ?? 0);
        const key = `mv_level:${user.id}`;
        let prev = 0;
        try { prev = Number(localStorage.getItem(key)) || 0; } catch { /* ignore */ }
        try { localStorage.setItem(key, String(level)); } catch { /* ignore */ }
        if (prev && level > prev) {
          fx.levelUp();
          toast(`Level up! You reached Level ${level}`, 'success');
        }
      })
      .catch(() => {});
    return () => { live = false; };
  }, [pathname, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
