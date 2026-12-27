import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../ui/Button.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { TOUR } from '../../lib/helpContent.js';

const KEY = 'mv_tour_done';
export const openTour = () => window.dispatchEvent(new Event('mv-open-tour'));

/** First-run walkthrough. Shows once per device (also before login), and can be replayed from Help. */
export default function WelcomeTour() {
  const { isAuthed } = useAuth();
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(KEY) === '1';
    } catch {
      seen = true; // storage unavailable: do not nag
    }
    const t = seen ? null : setTimeout(() => setOpen(true), 2800); // after the splash screen
    const reopen = () => { setI(0); setOpen(true); };
    window.addEventListener('mv-open-tour', reopen);
    return () => {
      clearTimeout(t);
      window.removeEventListener('mv-open-tour', reopen);
    };
  }, []);

  const close = () => {
    setOpen(false);
    try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ }
  };
  if (!open) return null;
  const step = TOUR[i];
  const last = i === TOUR.length - 1;
  return (
    <div className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/60 p-3" role="dialog" aria-modal="true" aria-label="Welcome tour">
      <div className="mv-surface rounded-3xl w-full max-w-md p-6 text-center shadow-2xl">
        <div className="text-5xl mb-3" aria-hidden>{step.emoji}</div>
        <h2 className="text-xl font-bold mb-2">{step.title}</h2>
        <p className="text-sm mv-muted mb-5 leading-relaxed">{step.text}</p>
        <div className="flex justify-center gap-1.5 mb-5" aria-hidden>
          {TOUR.map((_, n) => <span key={n} className={`h-1.5 rounded-full transition-all ${n === i ? 'w-6 bg-brand-purple' : 'w-1.5 bg-brand-purple/30'}`} />)}
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" onClick={close}>Skip</Button>
          <div className="flex gap-2">
            {i > 0 && <Button variant="secondary" onClick={() => setI(i - 1)}>Back</Button>}
            {last ? (
              <Link to={isAuthed ? '/help' : '/signup'} onClick={close}><Button>{isAuthed ? 'See full guide' : 'Create account'}</Button></Link>
            ) : (
              <Button onClick={() => setI(i + 1)}>Next</Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
