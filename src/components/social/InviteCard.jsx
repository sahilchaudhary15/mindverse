import { useState } from 'react';
import { Copy, Gift } from 'lucide-react';
import Card from '../ui/Card.jsx';
import Button from '../ui/Button.jsx';
import ShareCardButton from '../common/ShareCardButton.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { APP_URL } from '../../lib/shareCard.js';
import { supabase } from '../../lib/supabaseClient.js';

/** Personal invite link with a share card. Friends who join with it earn XP for both. */
export default function InviteCard() {
  const { user, profile } = useAuth();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const count = useAsync(async () => {
    const { count: n, error } = await supabase.from('referrals').select('*', { count: 'exact', head: true }).eq('referrer_id', user.id);
    return error ? 0 : n || 0;
  }, [user?.id], { enabled: !!user });
  if (!user || !profile?.username) return null;
  const url = `${APP_URL}/?ref=${profile.username}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { toast('Could not copy. Long-press the link to copy it.', 'error'); }
  };
  return (
    <Card className="space-y-3" id="invite">
      <h2 className="font-semibold flex items-center gap-2"><Gift className="w-4 h-4 text-brand-purple" /> Invite friends</h2>
      <p className="text-sm mv-muted">Share your link. When a friend joins with it, you get 30 XP and they get 15 XP.</p>
      <div className="mv-surface-2 rounded-xl px-3 py-2 text-sm break-all allow-select">{url.replace('https://', '')}</div>
      <div className="flex flex-wrap gap-2">
        <ShareCardButton
          variant="primary"
          label="Share invite"
          card={{ emoji: '🧠', kicker: 'Come play with me', big: 'MINDVERSE', title: 'Quizzes, mysteries and what-ifs with friends', sub: 'Join with my link and get bonus XP.' }}
          text="Join me on MINDVERSE! Quizzes, mysteries and friends. Use my link for bonus XP:"
        />
        <Button type="button" variant="secondary" icon={Copy} onClick={copy}>{copied ? 'Copied!' : 'Copy link'}</Button>
      </div>
      <p className="text-xs mv-muted">{`Friends joined: ${count.data ?? 0}`}</p>
    </Card>
  );
}
