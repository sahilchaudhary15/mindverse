import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Share2 } from 'lucide-react';
import Button from '../ui/Button.jsx';
import Modal from '../ui/Modal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { APP_URL, renderShareCard, shareCard } from '../../lib/shareCard.js';

/** "Share" button: shows a preview of the card first, then opens the phone share sheet. The link carries the person's invite. */
export default function ShareCardButton({ card, text, label = 'Share', variant = 'secondary', size, className }) {
  const { profile } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [blob, setBlob] = useState(null);
  const [src, setSrc] = useState('');
  const url = profile?.username ? `${APP_URL}/?ref=${profile.username}` : APP_URL;
  const full = { ...card, from: profile?.username ? `@${profile.username}` : undefined, link: url };

  useEffect(() => {
    if (!blob) { setSrc(''); return undefined; }
    const u = URL.createObjectURL(blob);
    setSrc(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  const open = async () => {
    setBusy(true);
    try {
      const b = await renderShareCard(full);
      if (!b) throw new Error('no image');
      setBlob(b);
    } catch {
      toast('Could not share right now.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    setBusy(true);
    try {
      const out = await shareCard(full, { text, url, blob });
      if (out === 'copied') toast('Link copied. Paste it in WhatsApp or anywhere.', 'success');
      if (out === 'none') toast('Sharing is not available on this device.', 'error');
      if (out !== 'none') setBlob(null);
    } catch {
      toast('Could not share right now.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button type="button" variant={variant} size={size} icon={Share2} onClick={open} disabled={busy} className={className}>
        {busy && !blob ? 'Preparing…' : label}
      </Button>
      {createPortal(<Modal open={!!blob} onClose={() => setBlob(null)} title="Your share card">
        {src && <img src={src} alt="Share card preview" draggable={false} onContextMenu={(e) => e.preventDefault()} className="block mx-auto max-w-full max-h-[58vh] w-auto h-auto rounded-2xl select-none" style={{ WebkitTouchCallout: 'none' }} />}
        <Button type="button" icon={Share2} onClick={send} disabled={busy} className="w-full mt-4">{busy ? 'Preparing…' : 'Share'}</Button>
      </Modal>, document.body)}
    </>
  );
}
