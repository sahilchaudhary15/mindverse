import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { fetchProfile } from '../services/profileService.js';
import * as authService from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);

  const userId = session?.user?.id ?? null;

  // Restore the persisted session, then follow auth changes.
  // (No Supabase calls inside the callback: it can deadlock the auth client.)
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setSessionReady(true);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'PASSWORD_RECOVERY') setIsRecovery(true);
      if (event === 'SIGNED_OUT') setIsRecovery(false);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load the profile row whenever the signed-in user changes.
  useEffect(() => {
    let active = true;
    if (!userId) {
      setProfile(null);
      setProfileLoading(false);
      return undefined;
    }
    setProfileLoading(true);
    fetchProfile(userId)
      .then((p) => active && setProfile(p))
      .catch(() => active && setProfile(null))
      .finally(() => active && setProfileLoading(false));
    return () => {
      active = false;
    };
  }, [userId]);

  const refreshProfile = useCallback(async () => {
    if (!userId) return null;
    const p = await fetchProfile(userId);
    setProfile(p);
    return p;
  }, [userId]);

  const clearRecovery = useCallback(() => setIsRecovery(false), []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading: !sessionReady || (!!userId && profileLoading && !profile),
      isAuthed: !!session,
      // UI convenience only. The database enforces admin rights through RLS.
      isAdmin: profile?.role === 'admin',
      isStaff: profile?.role === 'admin' || profile?.role === 'moderator',
      isBanned: !!profile?.is_banned,
      isRecovery,
      clearRecovery,
      refreshProfile,
      setProfile,
      signUp: authService.signUp,
      signIn: authService.signIn,
      signOut: authService.signOut,
    }),
    [session, profile, sessionReady, userId, profileLoading, isRecovery, clearRecovery, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
