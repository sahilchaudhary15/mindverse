import { useState } from 'react';
import { Share2 } from 'lucide-react';
import Button from '../ui/Button.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { APP_URL, shareCard } from '../../lib/shareCard.js';

/** "Share" button: makes a card image and opens the phone share sheet. The link carries the person's invite. */
export default function ShareCardButton({ card, text, label = 'Share', variant = 'secondary', size, className }) {
  const { profile } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const url = profile?.username ? `${APP_URL}/?ref=${profile.username}` : APP_URL;
  const go = async () => {
    setBusy(true);
    try {
      const out = await shareCard({ ...card, from: profile?.username ? `@${profile.username}` : undefined, link: url }, { text, url });
      if (out === 'copied') toast('Link copied. Paste it in WhatsApp or anywhere.', 'success');
      if (out === 'none') toast('Sharing is not available on this device.', 'error');
    } catch {
      toast('Could not share right now.', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button type="button" variant={variant} size={size} icon={Share2} onClick={go} disabled={busy} className={className}>
      {busy ? 'Preparing…' : label}
    </Button>
  );
}
