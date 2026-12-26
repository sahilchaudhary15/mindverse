import { Link } from 'react-router-dom';

const URL_RE = /(https?:\/\/[^\s]+)/g;

/** Shows plain text, turning web addresses into links. Addresses of this app open inside the app. */
export default function LinkifiedText({ text, className = '' }) {
  const parts = String(text || '').split(URL_RE);
  return (
    <p className={`whitespace-pre-wrap ${className}`}>
      {parts.map((part, i) => {
        if (!/^https?:\/\//.test(part)) return part;
        const clean = part.replace(/[.,;:!?)]+$/, '');
        const tail = part.slice(clean.length);
        let inApp = null;
        try {
          const u = new URL(clean);
          if (u.origin === window.location.origin) inApp = u.pathname + u.search + u.hash;
        } catch {
          return part;
        }
        const cls = 'underline underline-offset-2 break-all';
        return (
          <span key={i}>
            {inApp ? (
              <Link to={inApp} className={cls} onClick={(e) => e.stopPropagation()}>
                {clean}
              </Link>
            ) : (
              <a href={clean} target="_blank" rel="noopener noreferrer" className={cls} onClick={(e) => e.stopPropagation()}>
                {clean}
              </a>
            )}
            {tail}
          </span>
        );
      })}
    </p>
  );
}
