import { Link } from 'react-router-dom';

export default function Logo({ showTagline = false }) {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <img src="/icon-192.png" alt="" width="40" height="40" className="w-10 h-10 rounded-xl" />
      <span className="max-[339px]:hidden min-w-0">
        <span className="block font-display text-[15px] sm:text-lg font-extrabold tracking-[0.06em] sm:tracking-[0.1em] leading-none whitespace-nowrap text-gradient-warm">
          MINDVERSE
        </span>
        {showTagline && <span className="block text-[10px] mv-muted mt-1 tracking-[0.25em]">CONNECT · SHARE · EXPLORE</span>}
      </span>
    </Link>
  );
}
