import { Share2 } from 'lucide-react';
import { useToast } from '../../context/ToastContext.jsx';
import { friendlyError } from '../../lib/api.js';
import { cn } from '../../lib/utils.js';
import { shareLink } from '../../services/discoveryService.js';

/** Uses the native share sheet when available, otherwise copies the link. */
export default function ShareButton({ title, text, path, label = false, className }) {
  const toast = useToast();
  const onClick = async () => {
    try {
      const url = path ? `${window.location.origin}${path}` : window.location.href;
      const result = await shareLink({ title, text, url });
      if (result === 'copied') toast('Link copied to clipboard', 'success');
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  };
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Share"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm mv-surface mv-muted hover:border-brand-purple transition-all active:scale-95',
        className
      )}
    >
      <Share2 className="w-4 h-4" />
      {label && <span>Share</span>}
    </button>
  );
}
