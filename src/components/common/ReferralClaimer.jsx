import { useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { clearReferral, pendingReferral } from '../../lib/referral.js';
import { supabase } from '../../lib/supabaseClient.js';

/** After sign-in, tells the server who invited this person. The server checks everything and pays the XP. */
export default function ReferralClaimer() {
  const { user } = useAuth();
  const toast = useToast();
  useEffect(() => {
    const ref = pendingReferral();
    if (!user || !ref) return;
    supabase.rpc('claim_referral', { p_username: ref }).then(({ data, error }) => {
      if (error) return; // keep the code and try again next time (for example before the SQL is installed)
      clearReferral();
      if (Number(data) > 0) toast(`Welcome! You got ${data} bonus XP for joining with an invite.`, 'success');
    });
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
